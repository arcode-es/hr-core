import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type request from 'supertest';
import { bearer, bootApp } from '../../testing/boot';

describe('Doble factor: datos y ajuste de empresa', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  const run = randomUUID().slice(0, 8);
  let token: string;
  let orgId: string;

  beforeAll(async () => {
    ({ app, http } = await bootApp({ DEPLOY_MODE: 'open' }));
    const reg = await http.post('/api/v1/auth/register').send({ email: `mfa-datos.${run}@test.dev`, password: 'secreto-1234', fullName: 'Marta Datos' }).expect(201);
    token = reg.body.accessToken;
    orgId = (await http.post('/api/v1/organizations').set(bearer(token)).send({ name: `MFA datos ${run}` }).expect(201)).body.organizationId;
  });
  afterAll(() => app.close());

  it('un usuario nuevo no tiene el doble factor activo', async () => {
    const me = await http.get('/api/v1/me').set(bearer(token)).expect(200);
    expect(me.body.user.mfaEnabled).toBe(false);
  });

  it('la empresa puede exigirlo a administración y responsables (apagado por defecto)', async () => {
    const as = { ...bearer(token), 'X-Workspace': orgId };
    const org = (await http.get('/api/v1/organization').set(as).expect(200)).body;
    expect(org.requireMfaForManagers).toBe(false);
    const { id: _i, currency: _c, hasLogo: _h, ...dto } = org;
    await http.patch('/api/v1/organization').set(as).send({ ...dto, requireMfaForManagers: true }).expect(200);
    expect((await http.get('/api/v1/organization').set(as).expect(200)).body.requireMfaForManagers).toBe(true);
  });
});
