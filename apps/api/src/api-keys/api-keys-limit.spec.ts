import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type request from 'supertest';
import { bearer, bootApp } from '../testing/boot';

// En su propio archivo: la configuración (el límite) se lee al cargar la app una vez por archivo de pruebas.
describe('API pública: límite de peticiones por clave', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    ({ app, http } = await bootApp({ DEPLOY_MODE: 'open', AUTH_RATE_LIMIT_PER_MINUTE: '1000', API_KEY_RATE_LIMIT_PER_MINUTE: '3' }));
  });
  afterAll(() => app.close());

  it('cuenta por clave, no por IP', async () => {
    const run = randomUUID().slice(0, 8);
    const token = (await http.post('/api/v1/auth/register').send({ email: `limite.${run}@claves.dev`, password: 'secreto-1234', fullName: 'Límite' }).expect(201)).body.accessToken as string;
    const orgId = (await http.post('/api/v1/organizations').set(bearer(token)).send({ name: `Límite ${run}` }).expect(201)).body.organizationId as string;
    const mk = async () => (await http.post('/api/v1/api-keys').set({ ...bearer(token), 'X-Workspace': orgId }).send({ name: 'L', access: 'READ' }).expect(201)).body.token as string;
    const [a, b] = [await mk(), await mk()];
    for (let i = 0; i < 3; i++) await http.get('/api/v1/members').set(bearer(a)).expect(200);
    await http.get('/api/v1/members').set(bearer(a)).expect(429);
    await http.get('/api/v1/members').set(bearer(b)).expect(200);
    // La sesión normal no comparte el contador de las claves.
    await http.get('/api/v1/members').set({ ...bearer(token), 'X-Workspace': orgId }).expect(200);
  });
});
