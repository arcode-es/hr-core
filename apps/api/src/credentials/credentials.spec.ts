import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type request from 'supertest';
import { textPdf } from '../demo/assets';
import { bearer, bootApp } from '../testing/boot';
import { CredentialsService } from './credentials.service';

const DAY = 86_400_000;
/** Fecha local de Madrid (YYYY-MM-DD) dentro de `days` días. */
const inDays = (days: number, from = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(from.getTime() + days * DAY));

describe('Formación y certificados: caducidades', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  const run = randomUUID().slice(0, 8);
  let boss: string;
  let orgId: string;
  const people: Record<'worker' | 'mate', { token: string; id: string }> = {} as never;

  const as = (token: string, ws = orgId) => ({ ...bearer(token), 'X-Workspace': ws });
  const signUp = async (name: string) => {
    const email = `${name}.${run}@caducidades.dev`;
    const res = await http.post('/api/v1/auth/register').send({ email, password: 'secreto-1234', fullName: `${name} Caducidades` }).expect(201);
    return { token: res.body.accessToken as string, email };
  };
  const register = (token: string, data: object, file?: Buffer) => {
    const req = http.post('/api/v1/credentials').set(as(token)).field('data', JSON.stringify(data));
    return file ? req.attach('file', file, { filename: 'certificado.pdf', contentType: 'application/pdf' }) : req;
  };
  const list = async (token: string, query: Record<string, string> = {}) => (await http.get('/api/v1/credentials').query(query).set(as(token)).expect(200)).body as {
    id: string;
    name: string;
    status: string;
    expiresOn: string | null;
    hasFile: boolean;
    person: { id: string };
    replacedById: string | null;
  }[];
  const notices = async (token: string) =>
    ((await http.get('/api/v1/notifications').set(bearer(token)).expect(200)).body.items as { type: string; payload: Record<string, unknown> }[]).filter((n) => n.type === 'CREDENTIAL_EXPIRING');

  beforeAll(async () => {
    ({ app, http } = await bootApp({ DEPLOY_MODE: 'open', AUTH_RATE_LIMIT_PER_MINUTE: '1000' }));
    boss = (await signUp('jefa')).token;
    orgId = (await http.post('/api/v1/organizations').set(bearer(boss)).send({ name: `Obras ${run}` }).expect(201)).body.organizationId;
    for (const name of ['worker', 'mate'] as const) {
      const who = await signUp(name);
      const inv = await http.post('/api/v1/invitations').set(as(boss)).send({ email: who.email, role: 'EMPLOYEE' }).expect(201);
      await http.post(`/api/v1/invite/${inv.body.token}/accept`).set(bearer(who.token)).expect(200);
      people[name] = { token: who.token, id: (await http.get('/api/v1/me').set(bearer(who.token))).body.user.id };
    }
  });
  afterAll(() => app.close());

  it('la empresa registra un certificado con justificante; la persona lo ve y nadie más de la plantilla', async () => {
    const pdf = await textPdf('Certificado', 'PRL', ['Formación de 20 horas']);
    const res = await register(boss, { userId: people.worker.id, kind: 'SAFETY_TRAINING', name: 'PRL 20 h construcción', issuedOn: inDays(-300), expiresOn: inDays(400) }, pdf).expect(201);
    expect(res.body).toMatchObject({ name: 'PRL 20 h construcción', kind: 'SAFETY_TRAINING', status: 'VALID', hasFile: true, person: { id: people.worker.id } });

    const mine = await list(people.worker.token);
    expect(mine.map((c) => c.id)).toEqual([res.body.id]);
    const file = await http.get(`/api/v1/credentials/${res.body.id}/file`).set(as(people.worker.token)).expect(200);
    expect(file.headers['content-type']).toBe('application/pdf');

    // Un compañero no ve los certificados de los demás ni su justificante.
    expect(await list(people.mate.token)).toEqual([]);
    await http.get(`/api/v1/credentials/${res.body.id}/file`).set(as(people.mate.token)).expect(404);
    await http.get('/api/v1/credentials').query({ userId: people.worker.id }).set(as(people.mate.token)).expect(403);
    // La plantilla no los registra: los valida la empresa.
    await register(people.worker.token, { userId: people.worker.id, kind: 'OTHER', name: 'Mío', expiresOn: inDays(10) }).expect(403);
  });

  it('valida los datos y no deja registrar a alguien de fuera', async () => {
    await register(boss, { userId: people.worker.id, kind: 'OTHER', name: 'Al revés', issuedOn: inDays(10), expiresOn: inDays(5) }).expect(400);
    await register(boss, { userId: people.worker.id, kind: 'NOPE', name: 'Tipo raro' }).expect(400);
    await register(boss, { userId: randomUUID(), kind: 'OTHER', name: 'Nadie' }).expect(404);
  });

  it('estado de cada uno: caducado, caduca pronto, al día o sin caducidad', async () => {
    const ids: Record<string, string> = {};
    for (const [name, expiresOn] of [
      ['Reconocimiento médico', inDays(-1)],
      ['Carretilla elevadora', inDays(20)],
      ['Plataforma elevadora', inDays(5)],
      ['Carné de conducir B', null],
    ] as const) {
      ids[name] = (await register(boss, { userId: people.mate.id, kind: 'OTHER', name, expiresOn }).expect(201)).body.id;
    }
    const byName = Object.fromEntries((await list(boss, { userId: people.mate.id })).map((c) => [c.name, c.status]));
    expect(byName).toEqual({ 'Reconocimiento médico': 'EXPIRED', 'Carretilla elevadora': 'EXPIRING', 'Plataforma elevadora': 'EXPIRING', 'Carné de conducir B': 'NO_EXPIRY' });
  });

  it('avisa una sola vez por etapa (30 días, 7 días, caducado) a la persona y a quien la supervisa', async () => {
    const jobs = app.get(CredentialsService);
    await jobs.notifyExpiring(new Date());
    const mate = await notices(people.mate.token);
    const titles = mate.map((n) => `${n.payload.title}:${n.payload.stage}`).sort();
    expect(titles).toEqual(['Carretilla elevadora:30', 'Plataforma elevadora:7', 'Reconocimiento médico:expired']);
    const bossNotices = (await notices(boss)).filter((n) => n.payload.name === 'mate Caducidades');
    expect(bossNotices).toHaveLength(3);
    expect(bossNotices.every((n) => n.payload.link === '/credentials')).toBe(true);

    // El mismo día no se repite.
    await jobs.notifyExpiring(new Date());
    expect(await notices(people.mate.token)).toHaveLength(3);

    // Al pasar a menos de 7 días, toca el siguiente aviso.
    await jobs.notifyExpiring(new Date(Date.now() + 14 * DAY));
    const after = (await notices(people.mate.token)).map((n) => `${n.payload.title}:${n.payload.stage}`);
    expect(after.filter((x) => x === 'Carretilla elevadora:7')).toHaveLength(1);
  });

  it('renovar sustituye al anterior: deja de contar y de avisar; el historial lo conserva', async () => {
    const current = await list(boss, { userId: people.mate.id });
    const old = current.find((c) => c.name === 'Reconocimiento médico')!;
    const renewed = await register(boss, { userId: people.mate.id, kind: 'MEDICAL_CHECK', name: 'Reconocimiento médico', issuedOn: inDays(0), expiresOn: inDays(365), replaces: old.id }).expect(201);
    const now = await list(boss, { userId: people.mate.id });
    expect(now.find((c) => c.id === old.id)).toBeUndefined();
    expect(now.find((c) => c.id === renewed.body.id)?.status).toBe('VALID');
    const history = await list(boss, { userId: people.mate.id, history: 'true' });
    expect(history.find((c) => c.id === old.id)?.replacedById).toBe(renewed.body.id);
    // No se puede renovar dos veces el mismo ni con otra persona.
    await register(boss, { userId: people.mate.id, kind: 'MEDICAL_CHECK', name: 'Otra vez', replaces: old.id }).expect(409);
    await register(boss, { userId: people.worker.id, kind: 'MEDICAL_CHECK', name: 'Cruzado', replaces: renewed.body.id }).expect(400);
  });

  it('cambiar la fecha reinicia los avisos; borrar lo quita de la lista', async () => {
    const c = (await list(boss, { userId: people.mate.id })).find((x) => x.name === 'Plataforma elevadora')!;
    await http.patch(`/api/v1/credentials/${c.id}`).set(as(boss)).send({ expiresOn: inDays(3) }).expect(200);
    const before = (await notices(people.mate.token)).length;
    await app.get(CredentialsService).notifyExpiring(new Date());
    expect((await notices(people.mate.token)).length).toBe(before + 1);

    await http.patch(`/api/v1/credentials/${c.id}`).set(as(people.mate.token)).send({ expiresOn: inDays(300) }).expect(403);
    await http.delete(`/api/v1/credentials/${c.id}`).set(as(people.mate.token)).expect(403);
    await http.delete(`/api/v1/credentials/${c.id}`).set(as(boss)).expect(204);
    expect((await list(boss, { userId: people.mate.id })).find((x) => x.id === c.id)).toBeUndefined();
  });

  it('quien deja la empresa no recibe avisos', async () => {
    const members = (await http.get('/api/v1/members').set(as(boss)).expect(200)).body as { id: string; userId: string }[];
    await http.patch(`/api/v1/members/${members.find((m) => m.userId === people.worker.id)!.id}`).set(as(boss)).send({ active: false }).expect(204);
    await register(boss, { userId: people.mate.id, kind: 'OTHER', name: 'Control', expiresOn: inDays(2) }).expect(201);
    const c = await register(boss, { userId: people.mate.id, kind: 'OTHER', name: 'Para el que se va', expiresOn: inDays(2) }).expect(201);
    void c;
    const before = (await notices(people.worker.token)).length;
    // Un certificado del que se fue, a punto de caducar: no se avisa.
    const { PrismaService } = await import('../prisma/prisma.service');
    await app.get(PrismaService).credential.create({ data: { organizationId: orgId, userId: people.worker.id, kind: 'OTHER', name: 'Ya no está', expiresOn: new Date(`${inDays(2)}T00:00:00Z`), createdById: people.worker.id } });
    await app.get(CredentialsService).notifyExpiring(new Date());
    expect((await notices(people.worker.token)).length).toBe(before);
  });
});
