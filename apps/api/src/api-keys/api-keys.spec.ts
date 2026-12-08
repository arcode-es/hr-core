import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { OPENAPI_DOC_FILES, repoVersion, serialize } from '../openapi/openapi.files';
import { OpenApiService } from '../openapi/openapi.service';
import type request from 'supertest';
import { PrismaService } from '../prisma/prisma.service';
import { bearer, bootApp } from '../testing/boot';

interface KeyRow {
  id: string;
  name: string;
  access: 'READ' | 'FULL';
  prefix: string;
  createdBy: { id: string; fullName: string };
  lastUsedAt: string | null;
  expiresAt: string | null;
  status: 'ACTIVE' | 'REVOKED' | 'EXPIRED' | 'ORPHANED';
}

describe('API pública: claves por empresa', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let prisma: PrismaService;
  const run = randomUUID().slice(0, 8);
  let boss: string;
  let orgId: string;
  let otherOrg: string;
  const people: Record<'partner' | 'worker', { token: string; id: string; memberId: string }> = {} as never;

  const as = (token: string, ws = orgId) => ({ ...bearer(token), 'X-Workspace': ws });
  const signUp = async (name: string) => {
    const email = `${name}.${run}@claves.dev`;
    const res = await http.post('/api/v1/auth/register').send({ email, password: 'secreto-1234', fullName: `${name} Claves` }).expect(201);
    return { token: res.body.accessToken as string, email };
  };
  const createKey = (token: string, body: object) => http.post('/api/v1/api-keys').set(as(token)).send(body);
  const listKeys = async (token = boss) => (await http.get('/api/v1/api-keys').set(as(token)).expect(200)).body as KeyRow[];

  beforeAll(async () => {
    ({ app, http } = await bootApp({ DEPLOY_MODE: 'open', AUTH_RATE_LIMIT_PER_MINUTE: '1000', API_KEY_RATE_LIMIT_PER_MINUTE: '1000' }));
    prisma = app.get(PrismaService);
    boss = (await signUp('jefa')).token;
    orgId = (await http.post('/api/v1/organizations').set(bearer(boss)).send({ name: `Claves ${run}` }).expect(201)).body.organizationId;
    otherOrg = (await http.post('/api/v1/organizations').set(bearer(boss)).send({ name: `Otra ${run}` }).expect(201)).body.organizationId;
    for (const [name, role] of [['partner', 'ADMIN'], ['worker', 'EMPLOYEE']] as const) {
      const who = await signUp(name);
      const inv = await http.post('/api/v1/invitations').set(as(boss)).send({ email: who.email, role }).expect(201);
      await http.post(`/api/v1/invite/${inv.body.token}/accept`).set(bearer(who.token)).expect(200);
      const id = (await http.get('/api/v1/me').set(bearer(who.token))).body.user.id as string;
      const members = (await http.get('/api/v1/members').set(as(boss)).expect(200)).body as { id: string; userId: string }[];
      people[name] = { token: who.token, id, memberId: members.find((m) => m.userId === id)!.id };
    }
  });
  afterAll(() => app.close());

  it('administración crea una clave; se ve una sola vez y la lista no la enseña', async () => {
    const res = await createKey(boss, { name: 'ERP', access: 'READ' }).expect(201);
    expect(res.body.token).toMatch(/^hrc_[A-Za-z0-9]{8}_[A-Za-z0-9_-]{43}$/);
    expect(res.body.key).toMatchObject({ name: 'ERP', access: 'READ', status: 'ACTIVE', lastUsedAt: null, expiresAt: null });
    expect(res.body.token.startsWith(`hrc_${res.body.key.prefix}_`)).toBe(true);

    const rows = await listKeys();
    const row = rows.find((k) => k.id === res.body.key.id)!;
    expect(row).toMatchObject({ prefix: res.body.key.prefix, access: 'READ' });
    expect(JSON.stringify(rows)).not.toContain(res.body.token);
    expect(JSON.stringify(rows)).not.toMatch(/hash/i);
  });

  it('solo administración gestiona claves, y una clave no puede crear claves', async () => {
    await createKey(people.worker.token, { name: 'Mía', access: 'FULL' }).expect(403);
    await http.get('/api/v1/api-keys').set(as(people.worker.token)).expect(403);
    await createKey(boss, { name: '', access: 'FULL' }).expect(400);
    await createKey(boss, { name: 'Rara', access: 'ROOT' }).expect(400);
    await createKey(boss, { name: 'Rara', access: 'FULL', expiresInDays: 7 }).expect(400);

    const { token } = (await createKey(boss, { name: 'Lista', access: 'FULL' }).expect(201)).body;
    const res = await http.post('/api/v1/api-keys').set(bearer(token)).send({ name: 'Hija', access: 'FULL' }).expect(403);
    expect(res.body.code).toBe('API_KEY_FORBIDDEN_ROUTE');
  });

  it('una clave de lectura lee los datos de su empresa (ignora X-Workspace) y no escribe', async () => {
    const { token } = (await createKey(boss, { name: 'Lectura', access: 'READ' }).expect(201)).body;
    const members = await http.get('/api/v1/members').set(bearer(token)).expect(200);
    expect((members.body as { userId: string }[]).map((m) => m.userId)).toEqual(expect.arrayContaining([people.worker.id, people.partner.id]));
    // Aunque pida otra empresa, la clave solo ve la suya.
    const other = await http.get('/api/v1/members').set({ ...bearer(token), 'X-Workspace': otherOrg }).expect(200);
    expect(other.body).toEqual(members.body);

    const write = await http.post('/api/v1/departments').set(bearer(token)).send({ name: 'Almacén' }).expect(403);
    expect(write.body.code).toBe('API_KEY_READ_ONLY');
  });

  it('una clave completa escribe como administración', async () => {
    const { token } = (await createKey(boss, { name: 'Completa', access: 'FULL' }).expect(201)).body;
    const dep = await http.post('/api/v1/departments').set(bearer(token)).send({ name: `Almacén ${run}` }).expect(201);
    const deps = (await http.get('/api/v1/departments').set(as(boss)).expect(200)).body as { id: string }[];
    expect(deps.map((d) => d.id)).toContain(dep.body.id);
  });

  it('rutas fuera de la API: cuenta, doble factor, privacidad, denuncias y quitar el doble factor a alguien', async () => {
    const { token } = (await createKey(boss, { name: 'Curiosa', access: 'FULL' }).expect(201)).body;
    for (const [method, path] of [
      ['get', '/api/v1/me'],
      ['post', '/api/v1/auth/mfa/setup'],
      ['get', '/api/v1/whistleblowing/reports'],
      ['get', '/api/v1/me/calendar'],
      ['get', '/api/v1/api-keys'],
      ['delete', `/api/v1/members/${people.worker.memberId}/mfa`],
      ['patch', '/api/v1/organization'],
    ] as const) {
      const res = await http[method](path).set(bearer(token));
      expect([path, res.status, res.body.code]).toEqual([path, 403, 'API_KEY_FORBIDDEN_ROUTE']);
    }
  });

  it('clave mal escrita, revocada, caducada o de alguien que ya no administra → 401 sin distinguir', async () => {
    for (const bad of ['hrc_xxxxxxxx_' + 'a'.repeat(43), 'hrc_roto']) {
      const res = await http.get('/api/v1/members').set(bearer(bad)).expect(401);
      expect(res.body.code).toBe('API_KEY_INVALID');
    }
    const created = (await createKey(boss, { name: 'Revocable', access: 'READ' }).expect(201)).body;
    // Con el prefijo bueno y el secreto cambiado tampoco entra.
    await http.get('/api/v1/members').set(bearer(created.token.slice(0, -1) + (created.token.endsWith('A') ? 'B' : 'A'))).expect(401);
    await http.delete(`/api/v1/api-keys/${created.key.id}`).set(as(boss)).expect(204);
    expect((await http.get('/api/v1/members').set(bearer(created.token)).expect(401)).body.code).toBe('API_KEY_INVALID');
    expect((await listKeys()).find((k) => k.id === created.key.id)!.status).toBe('REVOKED');

    const expiring = (await createKey(boss, { name: 'Caduca', access: 'READ', expiresInDays: 30 }).expect(201)).body;
    expect(expiring.key.expiresAt).not.toBeNull();
    await http.get('/api/v1/members').set(bearer(expiring.token)).expect(200);
    await prisma.apiKey.update({ where: { id: expiring.key.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await http.get('/api/v1/members').set(bearer(expiring.token)).expect(401);
    expect((await listKeys()).find((k) => k.id === expiring.key.id)!.status).toBe('EXPIRED');

    const partners = (await createKey(people.partner.token, { name: 'De la socia', access: 'READ' }).expect(201)).body;
    await http.get('/api/v1/members').set(bearer(partners.token)).expect(200);
    await http.patch(`/api/v1/members/${people.partner.memberId}`).set(as(boss)).send({ role: 'EMPLOYEE' }).expect(204);
    await http.get('/api/v1/members').set(bearer(partners.token)).expect(401);
    expect((await listKeys()).find((k) => k.id === partners.key.id)!.status).toBe('ORPHANED');
  });

  it('anota el último uso', async () => {
    const created = (await createKey(boss, { name: 'Uso', access: 'READ' }).expect(201)).body;
    await http.get('/api/v1/members').set(bearer(created.token)).expect(200);
    const row = (await listKeys()).find((k) => k.id === created.key.id)!;
    expect(row.lastUsedAt).not.toBeNull();
  });

  it('una clave de otra empresa no se ve ni se revoca desde esta', async () => {
    const theirs = (await http.post('/api/v1/api-keys').set(as(boss, otherOrg)).send({ name: 'Otra', access: 'READ' }).expect(201)).body;
    expect((await listKeys()).map((k) => k.id)).not.toContain(theirs.key.id);
    await http.delete(`/api/v1/api-keys/${theirs.key.id}`).set(as(boss)).expect(404);
  });

  it('como mucho 20 claves activas por empresa', async () => {
    const active = (await listKeys(boss)).filter((k) => k.status === 'ACTIVE').length;
    for (let i = active; i < 20; i++) await createKey(boss, { name: `Relleno ${i}`, access: 'READ' }).expect(201);
    const res = await createKey(boss, { name: 'Una más', access: 'READ' }).expect(409);
    expect(res.body.code).toBe('API_KEY_LIMIT');
  });

  it('OpenAPI: público, con las rutas de la API y sin las que una clave no puede usar', async () => {
    const res = await http.get('/api/v1/openapi.json').expect(200);
    const doc = res.body as { openapi: string; paths: Record<string, Record<string, { requestBody?: { content: Record<string, { schema: { properties?: Record<string, unknown> } }> }; parameters?: { name: string; in: string }[] }>>; components: { securitySchemes: Record<string, unknown> } };
    expect(doc.openapi).toBe('3.1.0');
    expect(doc.components.securitySchemes.apiKey).toMatchObject({ type: 'http', scheme: 'bearer' });
    expect(Object.keys(doc.paths)).toEqual(expect.arrayContaining(['/members', '/departments', '/absences', '/credentials/{id}']));
    for (const hidden of ['/me', '/api-keys', '/whistleblowing/reports', '/auth/login', '/members/{id}/mfa']) expect(doc.paths[hidden]).toBeUndefined();
    // El cuerpo sale del esquema zod de la ruta.
    expect(doc.paths['/departments']!.post!.requestBody!.content['application/json']!.schema.properties).toHaveProperty('name');
    expect(doc.paths['/credentials/{id}']!.patch!.parameters).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'id', in: 'path' })]));
  });

  it('la copia de la web de documentación está al día (si falla: pnpm --filter @hr/api cli openapi)', () => {
    const expected = serialize(app.get(OpenApiService).document(repoVersion()));
    for (const file of OPENAPI_DOC_FILES) expect([file, readFileSync(file, 'utf8')]).toEqual([file, expected]);
  });
});
