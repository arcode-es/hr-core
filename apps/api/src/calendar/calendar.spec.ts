import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type request from 'supertest';
import { HolidaysProvider, type OfficialHoliday } from '../absences/holidays.provider';
import { bearer, bootApp } from '../testing/boot';
import { foldLine, icsEscape } from './ical';

/** Sin festivos oficiales: no se depende de internet en los tests. */
class NoHolidays extends HolidaysProvider {
  async fetch(): Promise<OfficialHoliday[]> {
    return [];
  }
}

/** Fecha (YYYY-MM-DD) dentro de `days` días a partir de hoy, en UTC. */
const inDays = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

describe('Calendario iCal de turnos y ausencias', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  const run = randomUUID().slice(0, 8);
  let boss: string;
  let worker: { token: string; email: string; id: string };
  let orgId: string;

  const as = (token: string, ws = orgId) => ({ ...bearer(token), 'X-Workspace': ws });
  const signUp = async (name: string) => {
    const email = `${name}.${run}@calendario.dev`;
    const res = await http.post('/api/v1/auth/register').send({ email, password: 'secreto-1234', fullName: `${name} Calendario` }).expect(201);
    return { token: res.body.accessToken as string, email };
  };
  /** La ruta pública, sin el dominio (los tests llaman directamente a la API). */
  const feedPath = (url: string): string => new URL(url).pathname.replace(/^.*(?=\/api\/v1\/)/, '');

  beforeAll(async () => {
    ({ app, http } = await bootApp({ DEPLOY_MODE: 'open', AUTH_RATE_LIMIT_PER_MINUTE: '1000' }, (b) =>
      b.overrideProvider(HolidaysProvider).useValue(new NoHolidays()),
    ));
    boss = (await signUp('jefa')).token;
    orgId = (await http.post('/api/v1/organizations').set(bearer(boss)).send({ name: `Talleres, López; ${run}` }).expect(201)).body.organizationId;
    const w = await signUp('luis');
    const inv = await http.post('/api/v1/invitations').set(as(boss)).send({ email: w.email, role: 'EMPLOYEE' }).expect(201);
    await http.post(`/api/v1/invite/${inv.body.token}/accept`).set(bearer(w.token)).expect(200);
    worker = { ...w, id: (await http.get('/api/v1/me').set(bearer(w.token))).body.user.id };

    // Un turno publicado mañana, otro en borrador pasado mañana.
    const at = (d: string, hh: string) => `${d}T${hh}:00:00Z`;
    const tomorrow = inDays(1);
    const later = inDays(2);
    await http
      .post('/api/v1/shifts')
      .set(as(boss))
      .send({ shifts: [{ userId: worker.id, start: at(tomorrow, '07'), end: at(tomorrow, '15'), breakMinutes: 30, notes: 'Llevar EPI, casco' }] })
      .expect(201);
    await http.post('/api/v1/shifts/publish').set(as(boss)).send({ from: at(inDays(0), '00'), to: at(inDays(2), '00') }).expect(200);
    await http.post('/api/v1/shifts').set(as(boss)).send({ shifts: [{ userId: worker.id, start: at(later, '07'), end: at(later, '15') }] }).expect(201);

    // Vacaciones aprobadas y unos días propios pendientes, más adelante.
    const ask = (data: object) => http.post('/api/v1/absences').set(as(worker.token)).field('data', JSON.stringify(data)).expect(201);
    const vac = await ask({ type: 'VACATION', startDate: inDays(20), endDate: inDays(22) });
    await http.post(`/api/v1/absences/${vac.body.id}/review`).set(as(boss)).send({ decision: 'APPROVE' }).expect(200);
    await ask({ type: 'PERSONAL', startDate: inDays(30), endDate: inDays(30) });
  });
  afterAll(() => app.close());

  it('sin activarlo no hay URL; al activarlo da una URL privada que se puede volver a ver', async () => {
    expect((await http.get('/api/v1/me/calendar').set(bearer(worker.token)).expect(200)).body).toEqual({ url: null });
    const { url } = (await http.post('/api/v1/me/calendar').set(bearer(worker.token)).expect(200)).body;
    expect(url).toMatch(new RegExp(`^https?://[^/]+(/[^/]+)*/api/v1/calendar/${worker.id}/[A-Za-z0-9_-]{32,}\\.ics$`));
    expect((await http.get('/api/v1/me/calendar').set(bearer(worker.token)).expect(200)).body).toEqual({ url });
    await http.get('/api/v1/me/calendar').expect(401);
  });

  it('el calendario trae los turnos publicados y las ausencias, sin borradores ni datos de otros', async () => {
    const { url } = (await http.get('/api/v1/me/calendar').set(bearer(worker.token)).expect(200)).body;
    const res = await http.get(feedPath(url)).expect(200);
    expect(res.headers['content-type']).toBe('text/calendar; charset=utf-8');
    const ics = res.text;
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.trimEnd().endsWith('END:VCALENDAR')).toBe(true);
    // Cada línea cabe en 75 octetos (las largas se pliegan).
    for (const line of ics.split('\r\n')) expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(75);
    const unfolded = ics.replace(/\r\n /g, '');

    const events = unfolded.split('BEGIN:VEVENT').slice(1);
    expect(events).toHaveLength(3); // un turno publicado, unas vacaciones y unos días propios pendientes
    const shift = events.find((e) => e.includes('UID:shift-'))!;
    expect(shift).toContain(`DTSTART:${inDays(1).replace(/-/g, '')}T070000Z`);
    expect(shift).toContain(`DTEND:${inDays(1).replace(/-/g, '')}T150000Z`);
    expect(shift).toContain(`SUMMARY:Turno · Talleres\\, López\; ${run}`);
    expect(shift).toContain('Llevar EPI\\, casco');
    expect(shift).toContain('30 min');

    const vacation = events.find((e) => e.includes('SUMMARY:Vacaciones'))!;
    expect(vacation).toContain(`DTSTART;VALUE=DATE:${inDays(20).replace(/-/g, '')}`);
    // El final de un evento de día completo es el día siguiente al último.
    expect(vacation).toContain(`DTEND;VALUE=DATE:${inDays(23).replace(/-/g, '')}`);
    expect(vacation).toContain('STATUS:CONFIRMED');
    const personal = events.find((e) => e.includes('Asuntos propios'))!;
    expect(personal).toContain('STATUS:TENTATIVE');
    expect(personal).toContain('pendiente');
  });

  it('en el idioma de la cuenta', async () => {
    await http.patch('/api/v1/me').set(bearer(worker.token)).send({ locale: 'en' }).expect(200);
    try {
      const { url } = (await http.get('/api/v1/me/calendar').set(bearer(worker.token)).expect(200)).body;
      const ics = (await http.get(feedPath(url)).expect(200)).text.replace(/\r\n /g, '');
      expect(ics).toContain('SUMMARY:Shift · ');
      expect(ics).toContain('SUMMARY:Vacation');
      expect(ics).toContain('Personal days (pending)');
    } finally {
      await http.patch('/api/v1/me').set(bearer(worker.token)).send({ locale: 'es' }).expect(200);
    }
  });

  it('una firma alterada, otra persona o un calendario regenerado o desactivado dan 404', async () => {
    const { url } = (await http.get('/api/v1/me/calendar').set(bearer(worker.token)).expect(200)).body;
    const path = feedPath(url);
    const sig = path.split('/').pop()!;
    const tampered = path.replace(sig, `${sig[0] === 'A' ? 'B' : 'A'}${sig.slice(1)}`);
    await http.get(tampered).expect(404);
    await http.get(path.replace(worker.id, randomUUID())).expect(404);
    await http.get(path.replace('.ics', '')).expect(404);

    // Regenerar: la nueva vale y la anterior no.
    const fresh = (await http.post('/api/v1/me/calendar').set(bearer(worker.token)).expect(200)).body.url;
    expect(fresh).not.toBe(url);
    await http.get(path).expect(404);
    await http.get(feedPath(fresh)).expect(200);

    // Desactivar: ninguna vale; al volver a activarlo, tampoco revive la anterior.
    await http.delete('/api/v1/me/calendar').set(bearer(worker.token)).expect(204);
    expect((await http.get('/api/v1/me/calendar').set(bearer(worker.token)).expect(200)).body).toEqual({ url: null });
    await http.get(feedPath(fresh)).expect(404);
    const again = (await http.post('/api/v1/me/calendar').set(bearer(worker.token)).expect(200)).body.url;
    expect(again).not.toBe(fresh);
    await http.get(feedPath(fresh)).expect(404);
  });

  it('quien deja la empresa ya no ve sus turnos en el calendario', async () => {
    const { url } = (await http.get('/api/v1/me/calendar').set(bearer(worker.token)).expect(200)).body;
    const members = (await http.get('/api/v1/members').set(as(boss)).expect(200)).body as { id: string; userId: string }[];
    const memberId = members.find((m) => m.userId === worker.id)!.id;
    await http.patch(`/api/v1/members/${memberId}`).set(as(boss)).send({ active: false }).expect(204);
    const ics = (await http.get(feedPath(url)).expect(200)).text;
    expect(ics).not.toContain('BEGIN:VEVENT');
  });
});

describe('formato iCal', () => {
  it('escapa comas, puntos y coma, barras y saltos de línea', () => {
    expect(icsEscape('a, b; c\\d\ne')).toBe('a\\, b\; c\\\\d\\ne');
  });
  it('pliega las líneas largas en 75 octetos sin partir caracteres', () => {
    const line = `DESCRIPTION:${'ñ'.repeat(60)}`;
    const folded = foldLine(line);
    for (const part of folded.split('\r\n')) expect(Buffer.byteLength(part, 'utf8')).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, '')).toBe(line);
  });
});
