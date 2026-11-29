import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type request from 'supertest';
import { bearer, bootApp } from '../../testing/boot';
import { currentStep, totpCode } from './totp';

/** Activar y desactivar el doble factor desde la propia cuenta. */
describe('Doble factor: activar y desactivar', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  const run = randomUUID().slice(0, 8);
  let token: string;

  const me = async () => (await http.get('/api/v1/me').set(bearer(token)).expect(200)).body.user;

  beforeAll(async () => {
    ({ app, http } = await bootApp({ DEPLOY_MODE: 'open', APP_NAME: 'Talleres López' }));
    token = (await http.post('/api/v1/auth/register').send({ email: `mfa.${run}@test.dev`, password: 'secreto-1234', fullName: 'Ana Factor' }).expect(201)).body.accessToken;
  });
  afterAll(() => app.close());

  it('se configura con un QR, se activa con un código y da 10 códigos de recuperación', async () => {
    const setup = await http.post('/api/v1/auth/mfa/setup').set(bearer(token)).expect(200);
    expect(setup.body.uri).toMatch(/^otpauth:\/\/totp\/Talleres%20L%C3%B3pez:mfa\./);
    expect(setup.body.qrSvg.startsWith('<svg')).toBe(true);
    expect(setup.body.secret).toMatch(/^[A-Z2-7]{32}$/);
    // Configurado no es activado: hasta confirmar un código, todo sigue igual.
    expect((await me()).mfaEnabled).toBe(false);

    const wrong = await http.post('/api/v1/auth/mfa/enable').set(bearer(token)).send({ code: '000000' }).expect(400);
    expect(wrong.body.code).toBe('MFA_INVALID');

    const ok = await http.post('/api/v1/auth/mfa/enable').set(bearer(token)).send({ code: totpCode(setup.body.secret, currentStep()) }).expect(200);
    expect(ok.body.recoveryCodes).toHaveLength(10);
    expect((await me()).mfaEnabled).toBe(true);

    const again = await http.post('/api/v1/auth/mfa/setup').set(bearer(token)).expect(409);
    expect(again.body.code).toBe('MFA_ALREADY_ENABLED');

    // Se desactiva con un código de recuperación (por ejemplo, con el móvil perdido).
    await http.post('/api/v1/auth/mfa/disable').set(bearer(token)).send({ code: ok.body.recoveryCodes[0].toUpperCase() }).expect(204);
    expect((await me()).mfaEnabled).toBe(false);
    const notEnabled = await http.post('/api/v1/auth/mfa/disable').set(bearer(token)).send({ code: '123456' }).expect(409);
    expect(notEnabled.body.code).toBe('MFA_NOT_ENABLED');
  });

  it('sin sesión no se puede configurar', async () => {
    await http.post('/api/v1/auth/mfa/setup').expect(401);
  });
});

