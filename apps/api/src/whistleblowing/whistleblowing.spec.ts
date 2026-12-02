import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type request from 'supertest';
import { PrismaService } from '../prisma/prisma.service';
import { bearer, bootApp } from '../testing/boot';
import { WhistleblowingService } from './whistleblowing.service';

const DAY = 86_400_000;

describe('Canal de denuncias (Ley 2/2023)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let prisma: PrismaService;
  const run = randomUUID().slice(0, 8);
  let boss: string;
  let orgId: string;
  const p: Record<'gestora' | 'luis', { token: string; id: string }> = {} as never;
  let code: string;
  let reportId: string;

  const as = (token: string) => ({ ...bearer(token), 'X-Workspace': orgId });
  const signUp = async (name: string) => {
    const email = `${name}.${run}@canal.dev`;
    const res = await http.post('/api/v1/auth/register').send({ email, password: 'secreto-1234', fullName: `${name} Canal` }).expect(201);
    return { token: res.body.accessToken as string, email };
  };
  const lookup = (c: string) => http.post('/api/v1/whistleblowing/lookup').send({ code: c });
  const notices = async (token: string) =>
    ((await http.get('/api/v1/notifications').set(bearer(token)).expect(200)).body.items as { type: string; payload: Record<string, unknown> }[]).filter((n) => n.type.startsWith('WHISTLEBLOWING'));

  beforeAll(async () => {
    ({ app, http } = await bootApp({ DEPLOY_MODE: 'open', AUTH_RATE_LIMIT_PER_MINUTE: '1000' }));
    prisma = app.get(PrismaService);
    boss = (await signUp('jefa')).token;
    orgId = (await http.post('/api/v1/organizations').set(bearer(boss)).send({ name: `Canal ${run}` }).expect(201)).body.organizationId;
    for (const [name, role] of [['gestora', 'MANAGER'], ['luis', 'EMPLOYEE']] as const) {
      const who = await signUp(name);
      const inv = await http.post('/api/v1/invitations').set(as(boss)).send({ email: who.email, role }).expect(201);
      await http.post(`/api/v1/invite/${inv.body.token}/accept`).set(bearer(who.token)).expect(200);
      p[name] = { token: who.token, id: (await http.get('/api/v1/me').set(bearer(who.token))).body.user.id };
    }
  });
  afterAll(() => app.close());

  it('administración lo activa designando a la persona responsable; sin responsable no se puede', async () => {
    await http.get(`/api/v1/whistleblowing/channel/${orgId}`).expect(404);
    const none = await http.put('/api/v1/whistleblowing/settings').set(as(boss)).send({ enabled: true, managerIds: [] }).expect(400);
    expect(none.body.code).toBe('WHISTLEBLOWING_NO_MANAGER');
    await http.put('/api/v1/whistleblowing/settings').set(as(p.gestora.token)).send({ enabled: true, managerIds: [p.gestora.id] }).expect(403);
    const saved = await http.put('/api/v1/whistleblowing/settings').set(as(boss)).send({ enabled: true, managerIds: [p.gestora.id], info: 'También puedes escribir a cumplimiento@ejemplo.es' }).expect(200);
    expect(saved.body).toMatchObject({ enabled: true, managers: [{ id: p.gestora.id }] });

    const channel = (await http.get(`/api/v1/whistleblowing/channel/${orgId}`).expect(200)).body;
    expect(channel).toMatchObject({ organization: `Canal ${run}`, info: 'También puedes escribir a cumplimiento@ejemplo.es' });
    // La plantilla sabe que existe (para enlazarlo desde el menú) y quién lo gestiona no se publica.
    const me = (await http.get('/api/v1/me').set(bearer(p.luis.token)).expect(200)).body;
    expect(me.workspaces.find((w: { organizationId?: string }) => w.organizationId === orgId)).toMatchObject({ whistleblowing: { channel: true, manager: false } });
    const gestora = (await http.get('/api/v1/me').set(bearer(p.gestora.token)).expect(200)).body;
    expect(gestora.workspaces.find((w: { organizationId?: string }) => w.organizationId === orgId)).toMatchObject({ whistleblowing: { channel: true, manager: true } });
  });

  it('una comunicación anónima, sin sesión: da un código y el contenido se guarda cifrado', async () => {
    const res = await http
      .post(`/api/v1/whistleblowing/channel/${orgId}/reports`)
      .send({ category: 'HARASSMENT', description: 'El encargado de la obra de Paterna insulta a los peones a diario.', anonymous: true })
      .expect(201);
    code = res.body.code;
    expect(code).toMatch(/^[A-Z2-7]{5}-[A-Z2-7]{5}-[A-Z2-7]{5}-[A-Z2-7]{5}$/);
    const row = await prisma.whistleblowingReport.findFirstOrThrow({ where: { organizationId: orgId } });
    reportId = row.id;
    expect(JSON.stringify(row)).not.toContain('Paterna');
    expect(JSON.stringify(row)).not.toContain(code);

    // A la responsable le llega un aviso sin contenido; a administración, nada.
    const [n] = await notices(p.gestora.token);
    expect(n).toMatchObject({ type: 'WHISTLEBLOWING_RECEIVED', payload: { link: '/whistleblowing' } });
    expect(JSON.stringify(n)).not.toContain('Paterna');
    expect(await notices(boss)).toEqual([]);
  });

  it('solo las personas responsables leen las comunicaciones; administración tampoco', async () => {
    await http.get('/api/v1/whistleblowing/reports').set(as(boss)).expect(403);
    await http.get(`/api/v1/whistleblowing/reports/${reportId}`).set(as(p.luis.token)).expect(403);
    const list = (await http.get('/api/v1/whistleblowing/reports').set(as(p.gestora.token)).expect(200)).body;
    expect(list).toHaveLength(1);
    const detail = (await http.get(`/api/v1/whistleblowing/reports/${reportId}`).set(as(p.gestora.token)).expect(200)).body;
    expect(detail).toMatchObject({ category: 'HARASSMENT', anonymous: true, status: 'RECEIVED', description: expect.stringContaining('Paterna'), reporter: null });
  });

  it('la persona informante sigue su comunicación con el código: plazos, acuse y mensajes', async () => {
    await lookup('AAAAA-BBBBB-CCCCC-DDDDD').expect(404);
    const before = (await lookup(code).expect(200)).body;
    expect(before.status).toBe('RECEIVED');
    const received = Date.parse(before.receivedAt);
    expect(Date.parse(before.acknowledgeBy) - received).toBe(7 * DAY);
    expect(new Date(before.respondBy).getUTCMonth()).toBe((new Date(received).getUTCMonth() + 3) % 12);
    // El código se acepta escrito de cualquier forma.
    await lookup(code.toLowerCase().replace(/-/g, ' ')).expect(200);

    await http.post(`/api/v1/whistleblowing/reports/${reportId}/acknowledge`).set(as(p.gestora.token)).expect(200);
    await http.post(`/api/v1/whistleblowing/reports/${reportId}/messages`).set(as(p.gestora.token)).send({ text: '¿Desde cuándo ocurre?' }).expect(204);
    const after = (await lookup(code).expect(200)).body;
    expect(after.status).toBe('ACKNOWLEDGED');
    expect(after.messages.map((m: { author: string }) => m.author)).toEqual(['MANAGER', 'MANAGER']); // acuse automático + pregunta
    expect(after.messages[1].text).toBe('¿Desde cuándo ocurre?');

    await http.post('/api/v1/whistleblowing/lookup/messages').send({ code, text: 'Desde septiembre.' }).expect(204);
    expect((await notices(p.gestora.token)).some((n) => n.type === 'WHISTLEBLOWING_MESSAGE')).toBe(true);
    const detail = (await http.get(`/api/v1/whistleblowing/reports/${reportId}`).set(as(p.gestora.token)).expect(200)).body;
    expect(detail.messages.at(-1)).toMatchObject({ author: 'INFORMANT', text: 'Desde septiembre.' });
  });

  it('investigar, ampliar el plazo una sola vez con motivo y cerrar con resultado', async () => {
    const respondBy = (await lookup(code).expect(200)).body.respondBy;
    await http.post(`/api/v1/whistleblowing/reports/${reportId}/status`).set(as(p.gestora.token)).send({ status: 'IN_PROGRESS' }).expect(200);
    await http.post(`/api/v1/whistleblowing/reports/${reportId}/extend`).set(as(p.gestora.token)).send({ reason: '' }).expect(400);
    await http.post(`/api/v1/whistleblowing/reports/${reportId}/extend`).set(as(p.gestora.token)).send({ reason: 'Hay que oír a doce personas de tres obras.' }).expect(200);
    const extended = (await lookup(code).expect(200)).body.respondBy;
    expect(new Date(extended).getUTCMonth()).toBe((new Date(respondBy).getUTCMonth() + 3) % 12);
    expect((await http.post(`/api/v1/whistleblowing/reports/${reportId}/extend`).set(as(p.gestora.token)).send({ reason: 'Otra vez, por si acaso' }).expect(409)).body.code).toBe('WHISTLEBLOWING_ALREADY_EXTENDED');

    await http.post(`/api/v1/whistleblowing/reports/${reportId}/status`).set(as(p.gestora.token)).send({ status: 'CLOSED' }).expect(400);
    await http.post(`/api/v1/whistleblowing/reports/${reportId}/status`).set(as(p.gestora.token)).send({ status: 'CLOSED', outcome: 'FOUNDED', note: 'Se han adoptado medidas.' }).expect(200);
    const closed = (await lookup(code).expect(200)).body;
    expect(closed).toMatchObject({ status: 'CLOSED', outcome: 'FOUNDED' });
    expect(closed.messages.at(-1).text).toBe('Se han adoptado medidas.');
    expect((await http.post('/api/v1/whistleblowing/lookup/messages').send({ code, text: 'Gracias' }).expect(409)).body.code).toBe('WHISTLEBLOWING_CLOSED');
  });

  it('libro-registro: lo hecho con cada comunicación, sin su contenido', async () => {
    await http.get('/api/v1/whistleblowing/log').set(as(boss)).expect(403);
    const log = (await http.get('/api/v1/whistleblowing/log').set(as(p.gestora.token)).expect(200)).body as { kind: string; reportRef: string | null }[];
    const kinds = log.map((e) => e.kind);
    expect(kinds).toEqual(expect.arrayContaining(['SETTINGS_CHANGED', 'RECEIVED', 'ACKNOWLEDGED', 'MESSAGE_SENT', 'MESSAGE_RECEIVED', 'IN_PROGRESS', 'EXTENDED', 'CLOSED']));
    expect(JSON.stringify(log)).not.toContain('Paterna');
    expect(JSON.stringify(log)).not.toContain('septiembre');
  });

  it('con identificación: se ve quién la envía; y una comunicación sin actuaciones se suprime a los 3 meses', async () => {
    const named = await http
      .post(`/api/v1/whistleblowing/channel/${orgId}/reports`)
      .send({ category: 'SAFETY', description: 'Faltan arneses en la obra de Sagunto.', anonymous: false, name: 'Luis', contact: '600 000 000' })
      .expect(201);
    const row = await prisma.whistleblowingReport.findFirstOrThrow({ where: { organizationId: orgId, id: { not: reportId } } });
    const detail = (await http.get(`/api/v1/whistleblowing/reports/${row.id}`).set(as(p.gestora.token)).expect(200)).body;
    expect(detail.reporter).toEqual({ name: 'Luis', contact: '600 000 000' });

    // Pasan tres meses sin iniciar actuaciones: se suprime el contenido y queda la entrada del registro.
    await app.get(WhistleblowingService).retention(new Date(Date.now() + 95 * DAY), { organizationId: orgId });
    const purged = (await http.get(`/api/v1/whistleblowing/reports/${row.id}`).set(as(p.gestora.token)).expect(200)).body;
    expect(purged).toMatchObject({ purged: true, description: null, reporter: null, messages: [] });
    expect((await lookup(named.body.code).expect(200)).body).toMatchObject({ purged: true, messages: [] });
    // La que sí se investigó se conserva.
    expect((await http.get(`/api/v1/whistleblowing/reports/${reportId}`).set(as(p.gestora.token)).expect(200)).body.purged).toBe(false);
    const log = (await http.get('/api/v1/whistleblowing/log').set(as(p.gestora.token)).expect(200)).body as { kind: string }[];
    expect(log.some((e) => e.kind === 'PURGED')).toBe(true);
  });

  it('avisa a la responsable antes de que venzan el acuse y la respuesta', async () => {
    await http.post(`/api/v1/whistleblowing/channel/${orgId}/reports`).send({ category: 'OTHER', description: 'Uso de la furgoneta para fines personales.', anonymous: true }).expect(201);
    const before = (await notices(p.gestora.token)).filter((n) => n.type === 'WHISTLEBLOWING_DEADLINE').length;
    await app.get(WhistleblowingService).reminders(new Date(Date.now() + 5.5 * DAY), { organizationId: orgId });
    await app.get(WhistleblowingService).reminders(new Date(Date.now() + 5.5 * DAY), { organizationId: orgId });
    const deadlines = (await notices(p.gestora.token)).filter((n) => n.type === 'WHISTLEBLOWING_DEADLINE');
    expect(deadlines.length).toBe(before + 1);
    expect(deadlines[0]!.payload).toMatchObject({ stage: '7' });
  });

  it('valida la comunicación y no acepta nada si el canal está desactivado', async () => {
    await http.post(`/api/v1/whistleblowing/channel/${orgId}/reports`).send({ category: 'OTHER', description: 'corto', anonymous: true }).expect(400);
    await http.post(`/api/v1/whistleblowing/channel/${orgId}/reports`).send({ category: 'OTHER', description: 'Texto suficiente para entenderlo', anonymous: false }).expect(400);
    await http.put('/api/v1/whistleblowing/settings').set(as(boss)).send({ enabled: false, managerIds: [p.gestora.id] }).expect(200);
    await http.post(`/api/v1/whistleblowing/channel/${orgId}/reports`).send({ category: 'OTHER', description: 'Texto suficiente para entenderlo', anonymous: true }).expect(404);
    await http.post(`/api/v1/whistleblowing/channel/${randomUUID()}/reports`).send({ category: 'OTHER', description: 'Texto suficiente para entenderlo', anonymous: true }).expect(404);
    // Lo ya recibido se sigue pudiendo consultar y gestionar.
    await lookup(code).expect(200);
  });
});
