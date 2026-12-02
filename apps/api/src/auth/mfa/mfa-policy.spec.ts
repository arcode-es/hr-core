import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type request from 'supertest';
import { LogMailer, Mailer } from '../../mail/mailer';
import { bearer, bootApp } from '../../testing/boot';
import { currentStep, totpCode } from './totp';

/** La empresa exige el doble factor a administración y responsables; administración lo reinicia si se pierde el móvil. */
describe('Doble factor: exigencia de la empresa y reinicio', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  const run = randomUUID().slice(0, 8);
  let boss: string;
  let orgId: string;
  const people: Record<string, { token: string; email: string; memberId: string }> = {};

  const as = (token: string, ws = orgId) => ({ ...bearer(token), 'X-Workspace': ws });
  const signUp = async (name: string) => {
    const email = `${name}.${run}@mfa-politica.dev`;
    const res = await http.post('/api/v1/auth/register').send({ email, password: 'secreto-1234', fullName: `${name} Política` }).expect(201);
    return { token: res.body.accessToken as string, email };
  };
  const join = async (adminToken: string, ws: string, who: { token: string; email: string }, role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE') => {
    const inv = await http.post('/api/v1/invitations').set(as(adminToken, ws)).send({ email: who.email, role }).expect(201);
    await http.post(`/api/v1/invite/${inv.body.token}/accept`).set(bearer(who.token)).expect(200);
  };
  const requireMfa = async (value: boolean) => {
    const org = (await http.get('/api/v1/organization').set(as(boss)).expect(200)).body;
    const { id: _i, currency: _c, hasLogo: _h, ...dto } = org;
    await http.patch('/api/v1/organization').set(as(boss)).send({ ...dto, requireMfaForManagers: value }).expect(200);
  };
  const enableMfa = async (token: string) => {
    const setup = (await http.post('/api/v1/auth/mfa/setup').set(bearer(token)).expect(200)).body;
    await http.post('/api/v1/auth/mfa/enable').set(bearer(token)).send({ code: totpCode(setup.secret, currentStep()) }).expect(200);
  };

  beforeAll(async () => {
    ({ app, http } = await bootApp({ DEPLOY_MODE: 'open', AUTH_RATE_LIMIT_PER_MINUTE: '1000' }));
    boss = (await signUp('jefa')).token;
    orgId = (await http.post('/api/v1/organizations').set(bearer(boss)).send({ name: `Exige MFA ${run}` }).expect(201)).body.organizationId;
    for (const [name, role] of [['resp', 'MANAGER'], ['emple', 'EMPLOYEE']] as const) {
      const who = await signUp(name);
      await join(boss, orgId, who, role);
      people[name] = { ...who, memberId: '' };
    }
    const members = (await http.get('/api/v1/members').set(as(boss)).expect(200)).body as { id: string; email: string }[];
    for (const p of Object.values(people)) p.memberId = members.find((m) => m.email === p.email)!.id;
    // La jefa tiene doble factor: si no, la exigencia la dejaría a ella fuera del resto de las pruebas.
    await enableMfa(boss);
    await requireMfa(true);
  });
  afterAll(() => app.close());

  it('un responsable sin doble factor solo puede configurarlo; con él, entra con normalidad', async () => {
    const resp = people.resp!;
    expect((await http.get('/api/v1/dashboard').set(as(resp.token)).expect(403)).body.code).toBe('MFA_SETUP_REQUIRED');
    await http.get('/api/v1/me').set(as(resp.token)).expect(200);
    await http.get('/api/v1/organization').set(as(resp.token)).expect(200);
    // Al entrar se le avisa de que tiene que configurarlo.
    const login = await http.post('/api/v1/auth/login').send({ email: resp.email, password: 'secreto-1234' }).expect(200);
    expect(login.body.mfaSetupRequired).toBe(true);

    await enableMfa(resp.token);
    await http.get('/api/v1/dashboard').set(as(resp.token)).expect(200);
  });

  it('a la plantilla no se le exige', async () => {
    await http.get('/api/v1/time/status').set(as(people.emple!.token)).expect(200);
  });

  it('en una empresa que no lo exige, la misma persona entra sin él', async () => {
    const fresh = await signUp('dos-empresas');
    await join(boss, orgId, fresh, 'MANAGER');
    const owner = await signUp('duena');
    const ws = (await http.post('/api/v1/organizations').set(bearer(owner.token)).send({ name: `Libre ${run}` }).expect(201)).body.organizationId;
    await join(owner.token, ws, fresh, 'MANAGER');
    expect((await http.get('/api/v1/dashboard').set(as(fresh.token)).expect(403)).body.code).toBe('MFA_SETUP_REQUIRED');
    await http.get('/api/v1/dashboard').set(as(fresh.token, ws)).expect(200);
  });

  it('administración quita el doble factor a quien ha perdido el móvil, y se le avisa por correo', async () => {
    const resp = people.resp!;
    expect((await http.get('/api/v1/me').set(bearer(resp.token))).body.user.mfaEnabled).toBe(true);
    const denied = await http.delete(`/api/v1/members/${resp.memberId}/mfa`).set(as(resp.token)).expect(403);
    expect(denied.body.code).toBe('FORBIDDEN_ROLE');
    await http.delete(`/api/v1/members/${resp.memberId}/mfa`).set(as(boss)).expect(204);
    expect((await http.get('/api/v1/me').set(bearer(resp.token))).body.user.mfaEnabled).toBe(false);
    const outbox = (app.get(Mailer) as LogMailer).outbox;
    for (let i = 0; i < 50 && !outbox.some((m) => m.to === resp.email && m.tag === 'mfa-reset'); i++) await new Promise((r) => setTimeout(r, 100));
    expect(outbox.some((m) => m.to === resp.email && m.tag === 'mfa-reset')).toBe(true);
    // Una persona de otra empresa no se puede tocar.
    await http.delete(`/api/v1/members/${randomUUID()}/mfa`).set(as(boss)).expect(404);
  });

  it('[revisión] /me dice qué empresa exige configurarlo, para que la web no bloquee las demás', async () => {
    const fresh = await signUp('por-empresa');
    await join(boss, orgId, fresh, 'MANAGER');
    const owner = await signUp('duena-dos');
    const ws = (await http.post('/api/v1/organizations').set(bearer(owner.token)).send({ name: `Libre dos ${run}` }).expect(201)).body.organizationId;
    await join(owner.token, ws, fresh, 'MANAGER');
    const me = (await http.get('/api/v1/me').set(bearer(fresh.token)).expect(200)).body;
    const byId = Object.fromEntries(me.workspaces.map((w: { organizationId?: string; mfaRequired?: boolean }) => [w.organizationId, w.mfaRequired]));
    expect(byId[orgId]).toBe(true);
    expect(byId[ws]).toBe(false);
  });

  it('[revisión] administración no puede quitar el doble factor de quien está en otra empresa, ni de quien ya no es miembro, ni si no lo tiene', async () => {
    // Persona con doble factor que también es miembro activo de otra empresa.
    const shared = await signUp('compartida');
    await join(boss, orgId, shared, 'EMPLOYEE');
    const owner = await signUp('duena-tres');
    const ws = (await http.post('/api/v1/organizations').set(bearer(owner.token)).send({ name: `Otra ${run}` }).expect(201)).body.organizationId;
    await join(owner.token, ws, shared, 'ADMIN');
    await enableMfa(shared.token);
    const members = (await http.get('/api/v1/members').set(as(boss)).expect(200)).body as { id: string; email: string }[];
    const sharedId = members.find((m) => m.email === shared.email)!.id;
    expect((await http.delete(`/api/v1/members/${sharedId}/mfa`).set(as(boss)).expect(403)).body.code).toBe('MFA_RESET_ELSEWHERE');
    expect((await http.get('/api/v1/me').set(bearer(shared.token))).body.user.mfaEnabled).toBe(true);

    // Sin doble factor: no hay nada que quitar (y no se manda un correo engañoso).
    const plain = await signUp('sin-factor');
    await join(boss, orgId, plain, 'EMPLOYEE');
    const plainId = ((await http.get('/api/v1/members').set(as(boss)).expect(200)).body as { id: string; email: string }[]).find((m) => m.email === plain.email)!.id;
    expect((await http.delete(`/api/v1/members/${plainId}/mfa`).set(as(boss)).expect(409)).body.code).toBe('MFA_NOT_ENABLED');

    // Antiguo miembro (desactivado): ya no le corresponde a esta empresa.
    await enableMfa(plain.token);
    await http.patch(`/api/v1/members/${plainId}`).set(as(boss)).send({ active: false }).expect(204);
    await http.delete(`/api/v1/members/${plainId}/mfa`).set(as(boss)).expect(404);
  });
});
