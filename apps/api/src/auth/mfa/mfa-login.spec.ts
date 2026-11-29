import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import type request from 'supertest';
import { bearer, bootApp } from '../../testing/boot';
import { currentStep, totpCode } from './totp';

/** Entrar con contraseña y, si la cuenta lo tiene activo, el código del doble factor. */
describe('Doble factor: entrar', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  const run = randomUUID().slice(0, 8);
  const password = 'secreto-1234';
  let n = 0;

  /** Cuenta nueva con el doble factor activo: devuelve su correo, su secreto y sus códigos de recuperación. */
  async function withMfa(): Promise<{ email: string; secret: string; recovery: string[] }> {
    const email = `mfa-login.${run}.${++n}@test.dev`;
    const token = (await http.post('/api/v1/auth/register').send({ email, password, fullName: 'Luis Factor' }).expect(201)).body.accessToken;
    const setup = (await http.post('/api/v1/auth/mfa/setup').set(bearer(token)).expect(200)).body;
    // El paso anterior: así el código «actual» sigue libre para la prueba de entrada.
    const enabled = (await http.post('/api/v1/auth/mfa/enable').set(bearer(token)).send({ code: totpCode(setup.secret, currentStep() - 1) }).expect(200)).body;
    return { email, secret: setup.secret, recovery: enabled.recoveryCodes };
  }
  const login = (email: string) => http.post('/api/v1/auth/login').send({ email, password });
  const verify = (challenge: string, code: string) => http.post('/api/v1/auth/mfa/verify').send({ challenge, code });

  beforeAll(async () => {
    ({ app, http } = await bootApp({ DEPLOY_MODE: 'open', LOGIN_MAX_ATTEMPTS: '3', AUTH_RATE_LIMIT_PER_MINUTE: '1000' }));
  });
  afterAll(() => app.close());

  it('sin doble factor, la contraseña basta', async () => {
    const email = `sin-mfa.${run}@test.dev`;
    await http.post('/api/v1/auth/register').send({ email, password, fullName: 'Sin Factor' }).expect(201);
    const res = await login(email).expect(200);
    expect(res.body.accessToken).toBeTruthy();
  });

  it('con doble factor, pide el código y no da sesión hasta recibirlo; el mismo código no vale dos veces', async () => {
    const { email, secret } = await withMfa();
    const first = await login(email).expect(200);
    expect(first.body).toEqual({ mfaRequired: true, challenge: expect.any(String) });
    expect(first.get('Set-Cookie')).toBeUndefined();

    const code = totpCode(secret, currentStep());
    const ok = await verify(first.body.challenge, code).expect(200);
    expect(ok.body.accessToken).toBeTruthy();
    expect(ok.get('Set-Cookie')?.[0]).toMatch(/^hr_rt=/);

    const second = await login(email).expect(200);
    const replay = await verify(second.body.challenge, code).expect(400);
    expect(replay.body.code).toBe('MFA_INVALID');
  });

  it('un desafío caducado o firmado con otro secreto no sirve', async () => {
    const { email, secret } = await withMfa();
    const user = (await login(email).expect(200)).body;
    const jwt = app.get(JwtService);
    const sub = JSON.parse(Buffer.from(user.challenge.split('.')[1], 'base64url').toString()).sub;
    const expired = await jwt.signAsync({ sub, mfa: true }, { secret: `${process.env.JWT_ACCESS_SECRET}:mfa-challenge`, expiresIn: '-1s' });
    expect((await verify(expired, totpCode(secret, currentStep())).expect(401)).body.code).toBe('MFA_REQUIRED');
    const forged = await jwt.signAsync({ sub, mfa: true }, { secret: 'otro-secreto-que-no-es-el-de-la-instalacion', expiresIn: '5m' });
    expect((await verify(forged, totpCode(secret, currentStep())).expect(401)).body.code).toBe('MFA_REQUIRED');
    // Un token de sesión normal tampoco hace de desafío.
    const session = await jwt.signAsync({ sub }, { secret: process.env.JWT_ACCESS_SECRET, expiresIn: '5m' });
    expect((await verify(session, totpCode(secret, currentStep())).expect(401)).body.code).toBe('MFA_REQUIRED');
  });

  it('un código de recuperación vale una sola vez, escrito como sea', async () => {
    const { email, recovery } = await withMfa();
    const messy = ` ${recovery[0]!.toUpperCase().replace('-', ' ')} `;
    expect((await verify((await login(email).expect(200)).body.challenge, messy).expect(200)).body.accessToken).toBeTruthy();
    expect((await verify((await login(email).expect(200)).body.challenge, recovery[0]!).expect(400)).body.code).toBe('MFA_INVALID');
  });

  it('los códigos erróneos cuentan para el bloqueo de la cuenta', async () => {
    const { email, secret } = await withMfa();
    const { challenge } = (await login(email).expect(200)).body;
    await verify(challenge, '000000').expect(400);
    await verify(challenge, '111111').expect(400);
    expect((await verify(challenge, '222222').expect(403)).body.code).toBe('ACCOUNT_LOCKED');
    // Bloqueada: ni el código bueno ni la contraseña sirven hasta que pase el tiempo.
    expect((await verify(challenge, totpCode(secret, currentStep())).expect(403)).body.code).toBe('ACCOUNT_LOCKED');
    expect((await login(email).expect(403)).body.code).toBe('ACCOUNT_LOCKED');
  });

  it('[revisión] varios códigos a la vez no esquivan el bloqueo de la cuenta', async () => {
    const { email } = await withMfa();
    const { challenge } = (await login(email).expect(200)).body;
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => verify(challenge, String(100000 + i))));
    const evaluated = results.filter((r) => r.status !== 403);
    // Con LOGIN_MAX_ATTEMPTS=3, como mucho se prueban 3 códigos: el resto se rechaza por bloqueo.
    expect(evaluated.length).toBeLessThanOrEqual(3);
    expect(results.filter((r) => r.status === 400).length).toBeLessThanOrEqual(2);
  });

  it('[revisión] códigos de recuperación distintos usados a la vez no resucitan ninguno', async () => {
    const { email, recovery } = await withMfa();
    // Tantos como intentos permite el bloqueo (LOGIN_MAX_ATTEMPTS=3): los intentos simultáneos también cuentan.
    const used = recovery.slice(0, 3);
    const challenges: string[] = [];
    for (const _ of used) challenges.push((await login(email).expect(200)).body.challenge as string);
    const results = await Promise.all(used.map((code, i) => verify(challenges[i]!, code)));
    expect(results.map((r) => r.status)).toEqual(used.map(() => 200));
    const { PrismaService } = await import('../../prisma/prisma.service');
    const left = await app.get(PrismaService).user.findUniqueOrThrow({ where: { email }, select: { totpRecoveryHashes: true } });
    expect(left.totpRecoveryHashes).toHaveLength(7);
    expect((await verify((await login(email).expect(200)).body.challenge, used[0]!).expect(400)).body.code).toBe('MFA_INVALID');
  });

  it('[revisión] si el secreto ya no se puede descifrar (secreto de la instalación cambiado), los códigos de recuperación siguen valiendo', async () => {
    const { email, recovery } = await withMfa();
    const { PrismaService } = await import('../../prisma/prisma.service');
    const { SecretBox } = await import('./secret-box');
    // El secreto quedó cifrado con otra clave: como si se hubiera cambiado JWT_ACCESS_SECRET.
    await app.get(PrismaService).user.update({ where: { email }, data: { totpSecret: new SecretBox('otra-clave-de-otra-instalacion-0123456789').seal('JBSWY3DPEHPK3PXP') } });
    const totp = await verify((await login(email).expect(200)).body.challenge, '123456');
    expect(totp.status).toBe(400);
    expect(totp.body.code).toBe('MFA_INVALID');
    await verify((await login(email).expect(200)).body.challenge, recovery[0]!).expect(200);
  });
});
