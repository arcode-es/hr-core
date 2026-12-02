import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type request from 'supertest';
import { bearer, bootApp } from '../testing/boot';

const DAY = 86_400_000;
/** Instante UTC de dentro de `days` días a la hora `hh`. */
const at = (days: number, hh: number): string => {
  const d = new Date(Date.now() + days * DAY);
  d.setUTCHours(hh, 0, 0, 0);
  return d.toISOString();
};

interface Swap {
  id: string;
  status: string;
  shift: { id: string; user: { id: string } };
  peerShift: { id: string } | null;
}

describe('Cambio de turnos y disponibilidad', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  const run = randomUUID().slice(0, 8);
  let boss: string;
  let orgId: string;
  const p: Record<'ana' | 'luis' | 'eva' | 'jefe', { token: string; id: string }> = {} as never;

  const as = (token: string) => ({ ...bearer(token), 'X-Workspace': orgId });
  const signUp = async (name: string) => {
    const email = `${name}.${run}@cambios.dev`;
    const res = await http.post('/api/v1/auth/register').send({ email, password: 'secreto-1234', fullName: `${name} Cambios` }).expect(201);
    return { token: res.body.accessToken as string, email };
  };
  /** Turno publicado de `who` dentro de `days` días, de hh a hh+8. */
  const shift = async (who: keyof typeof p, days: number, hh = 7): Promise<string> => {
    const res = await http.post('/api/v1/shifts').set(as(boss)).send({ shifts: [{ userId: p[who].id, start: at(days, hh), end: at(days, hh + 8) }] }).expect(201);
    await http.post('/api/v1/shifts/publish').set(as(boss)).send({ from: at(days, 0), to: at(days + 1, 0) }).expect(200);
    return res.body[0].id as string;
  };
  const owner = async (shiftId: string): Promise<string> => {
    const list = (await http.get('/api/v1/shifts').query({ from: at(-1, 0), to: at(60, 0) }).set(as(boss)).expect(200)).body as { id: string; user: { id: string } }[];
    return list.find((s) => s.id === shiftId)!.user.id;
  };
  const types = async (who: keyof typeof p) =>
    ((await http.get('/api/v1/notifications').set(bearer(p[who].token)).expect(200)).body.items as { type: string }[]).map((n) => n.type).filter((t) => t.startsWith('SHIFT_SWAP'));

  beforeAll(async () => {
    ({ app, http } = await bootApp({ DEPLOY_MODE: 'open', AUTH_RATE_LIMIT_PER_MINUTE: '1000' }));
    boss = (await signUp('jefa')).token;
    orgId = (await http.post('/api/v1/organizations').set(bearer(boss)).send({ name: `Cambios ${run}` }).expect(201)).body.organizationId;
    for (const [name, role] of [['ana', 'EMPLOYEE'], ['luis', 'EMPLOYEE'], ['eva', 'EMPLOYEE'], ['jefe', 'MANAGER']] as const) {
      const who = await signUp(name);
      const inv = await http.post('/api/v1/invitations').set(as(boss)).send({ email: who.email, role }).expect(201);
      await http.post(`/api/v1/invite/${inv.body.token}/accept`).set(bearer(who.token)).expect(200);
      p[name] = { token: who.token, id: (await http.get('/api/v1/me').set(bearer(who.token))).body.user.id };
    }
  });
  afterAll(() => app.close());

  it('intercambio completo: propone, el compañero acepta, se aprueba y el cuadrante cambia solo', async () => {
    const anaShift = await shift('ana', 3);
    const luisShift = await shift('luis', 4);

    // Ana ve a sus compañeros, si están libres y sus turnos cercanos.
    const candidates = (await http.get('/api/v1/shift-swaps/candidates').query({ shiftId: anaShift }).set(as(p.ana.token)).expect(200)).body as {
      person: { id: string };
      free: boolean;
      shifts: { id: string }[];
    }[];
    const luis = candidates.find((c) => c.person.id === p.luis.id)!;
    expect(luis.free).toBe(true);
    expect(luis.shifts.map((s) => s.id)).toContain(luisShift);
    expect(candidates.some((c) => c.person.id === p.ana.id)).toBe(false);

    const swap = (await http.post('/api/v1/shift-swaps').set(as(p.ana.token)).send({ shiftId: anaShift, peerId: p.luis.id, peerShiftId: luisShift, note: 'Tengo médico' }).expect(201)).body as Swap;
    expect(swap.status).toBe('PENDING_PEER');
    expect(await types('luis')).toContain('SHIFT_SWAP_REQUESTED');

    // Solo el compañero acepta; la jefa aún no puede aprobar.
    await http.post(`/api/v1/shift-swaps/${swap.id}/accept`).set(as(p.eva.token)).expect(404);
    await http.post(`/api/v1/shift-swaps/${swap.id}/review`).set(as(boss)).send({ decision: 'APPROVE' }).expect(409);
    expect((await http.post(`/api/v1/shift-swaps/${swap.id}/accept`).set(as(p.luis.token)).expect(200)).body.status).toBe('PENDING_APPROVAL');
    expect(await types('jefe')).toContain('SHIFT_SWAP_PENDING');

    // Quien participa no aprueba su propio cambio; la plantilla tampoco.
    await http.post(`/api/v1/shift-swaps/${swap.id}/review`).set(as(p.ana.token)).send({ decision: 'APPROVE' }).expect(403);
    const toApprove = (await http.get('/api/v1/shift-swaps').set(as(p.jefe.token)).expect(200)).body.toApprove as Swap[];
    expect(toApprove.map((s) => s.id)).toContain(swap.id);

    expect((await http.post(`/api/v1/shift-swaps/${swap.id}/review`).set(as(p.jefe.token)).send({ decision: 'APPROVE' }).expect(200)).body.status).toBe('APPROVED');
    expect(await owner(anaShift)).toBe(p.luis.id);
    expect(await owner(luisShift)).toBe(p.ana.id);
    expect(await types('ana')).toContain('SHIFT_SWAP_RESULT');
    expect(await types('luis')).toContain('SHIFT_SWAP_RESULT');
  });

  it('ceder un turno: el compañero se lo queda; no si tiene otro a la misma hora', async () => {
    const evaShift = await shift('eva', 6);
    const swap = (await http.post('/api/v1/shift-swaps').set(as(p.eva.token)).send({ shiftId: evaShift, peerId: p.ana.id }).expect(201)).body as Swap;
    expect(swap.peerShift).toBeNull();
    await http.post(`/api/v1/shift-swaps/${swap.id}/accept`).set(as(p.ana.token)).expect(200);
    await http.post(`/api/v1/shift-swaps/${swap.id}/review`).set(as(boss)).send({ decision: 'APPROVE' }).expect(200);
    expect(await owner(evaShift)).toBe(p.ana.id);

    // Luis ya trabaja a esa hora: no se le puede ceder.
    const another = await shift('eva', 8);
    await shift('luis', 8);
    const clash = await http.post('/api/v1/shift-swaps').set(as(p.eva.token)).send({ shiftId: another, peerId: p.luis.id }).expect(409);
    expect(clash.body.code).toBe('OVERLAP');
  });

  it('solo turnos propios, publicados y futuros; ni consigo mismo ni dos veces el mismo', async () => {
    const anaShift = await shift('ana', 10);
    const luisShift = await shift('luis', 11);
    await http.post('/api/v1/shift-swaps').set(as(p.luis.token)).send({ shiftId: anaShift, peerId: p.eva.id }).expect(404);
    await http.post('/api/v1/shift-swaps').set(as(p.ana.token)).send({ shiftId: anaShift, peerId: p.ana.id }).expect(400);
    await http.post('/api/v1/shift-swaps').set(as(p.ana.token)).send({ shiftId: anaShift, peerId: p.eva.id, peerShiftId: luisShift }).expect(400);
    // Un borrador no se puede cambiar.
    const draft = (await http.post('/api/v1/shifts').set(as(boss)).send({ shifts: [{ userId: p.ana.id, start: at(12, 7), end: at(12, 15) }] }).expect(201)).body[0].id;
    await http.post('/api/v1/shift-swaps').set(as(p.ana.token)).send({ shiftId: draft, peerId: p.eva.id }).expect(404);
    await http.post('/api/v1/shift-swaps').set(as(p.ana.token)).send({ shiftId: anaShift, peerId: p.eva.id }).expect(201);
    expect((await http.post('/api/v1/shift-swaps').set(as(p.ana.token)).send({ shiftId: anaShift, peerId: p.luis.id }).expect(409)).body.code).toBe('SWAP_PENDING');
  });

  it('rechazar, retirar y cambios que dejan de ser posibles', async () => {
    const a = await shift('ana', 14);
    const declined = (await http.post('/api/v1/shift-swaps').set(as(p.ana.token)).send({ shiftId: a, peerId: p.eva.id }).expect(201)).body as Swap;
    expect((await http.post(`/api/v1/shift-swaps/${declined.id}/decline`).set(as(p.eva.token)).expect(200)).body.status).toBe('DECLINED');
    expect(await types('ana')).toContain('SHIFT_SWAP_RESULT');

    const cancelled = (await http.post('/api/v1/shift-swaps').set(as(p.ana.token)).send({ shiftId: a, peerId: p.eva.id }).expect(201)).body as Swap;
    await http.post(`/api/v1/shift-swaps/${cancelled.id}/cancel`).set(as(p.eva.token)).expect(404);
    expect((await http.post(`/api/v1/shift-swaps/${cancelled.id}/cancel`).set(as(p.ana.token)).expect(200)).body.status).toBe('CANCELLED');

    const rejected = (await http.post('/api/v1/shift-swaps').set(as(p.ana.token)).send({ shiftId: a, peerId: p.eva.id }).expect(201)).body as Swap;
    await http.post(`/api/v1/shift-swaps/${rejected.id}/accept`).set(as(p.eva.token)).expect(200);
    expect((await http.post(`/api/v1/shift-swaps/${rejected.id}/review`).set(as(boss)).send({ decision: 'REJECT', reason: 'Faltaría gente' }).expect(200)).body.status).toBe('REJECTED');
    expect(await owner(a)).toBe(p.ana.id);

    // El turno cambia de hora mientras espera: al aprobar ya no vale.
    const changed = (await http.post('/api/v1/shift-swaps').set(as(p.ana.token)).send({ shiftId: a, peerId: p.eva.id }).expect(201)).body as Swap;
    await http.post(`/api/v1/shift-swaps/${changed.id}/accept`).set(as(p.eva.token)).expect(200);
    await http.patch(`/api/v1/shifts/${a}`).set(as(boss)).send({ start: at(14, 8), end: at(14, 16) }).expect(200);
    const voided = await http.post(`/api/v1/shift-swaps/${changed.id}/review`).set(as(boss)).send({ decision: 'APPROVE' }).expect(409);
    expect(voided.body.code).toBe('SWAP_NO_LONGER_VALID');
    expect((await http.get('/api/v1/shift-swaps').set(as(p.ana.token)).expect(200)).body.mine.find((s: Swap) => s.id === changed.id).status).toBe('VOIDED');
    expect(await owner(a)).toBe(p.ana.id);
  });

  it('disponibilidad: cada persona marca cuándo no puede y quien planifica lo ve', async () => {
    const day = at(20, 0).slice(0, 10);
    const allDay = (await http.post('/api/v1/availability').set(as(p.eva.token)).send({ date: day, note: 'Examen' }).expect(201)).body;
    expect(allDay).toMatchObject({ date: day, startTime: null, endTime: null, note: 'Examen', person: { id: p.eva.id } });
    const hours = (await http.post('/api/v1/availability').set(as(p.eva.token)).send({ date: at(21, 0).slice(0, 10), startTime: '16:00', endTime: '20:00' }).expect(201)).body;
    await http.post('/api/v1/availability').set(as(p.eva.token)).send({ date: day, startTime: '20:00', endTime: '16:00' }).expect(400);

    const range = { from: at(19, 0).slice(0, 10), to: at(25, 0).slice(0, 10) };
    const mine = (await http.get('/api/v1/availability').query(range).set(as(p.eva.token)).expect(200)).body as { id: string }[];
    expect(mine.map((u) => u.id).sort()).toEqual([allDay.id, hours.id].sort());
    // Quien planifica ve la de su gente; un compañero no.
    const team = (await http.get('/api/v1/availability').query(range).set(as(boss)).expect(200)).body as { id: string }[];
    expect(team.map((u) => u.id)).toEqual(expect.arrayContaining([allDay.id, hours.id]));
    expect((await http.get('/api/v1/availability').query(range).set(as(p.luis.token)).expect(200)).body).toEqual([]);

    // Solo la propia persona la borra.
    await http.delete(`/api/v1/availability/${hours.id}`).set(as(p.luis.token)).expect(404);
    await http.delete(`/api/v1/availability/${hours.id}`).set(as(p.eva.token)).expect(204);
    expect(((await http.get('/api/v1/availability').query(range).set(as(p.eva.token)).expect(200)).body as unknown[]).length).toBe(1);
  });
});
