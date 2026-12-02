import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import type { Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { icsCalendar, type IcsEvent } from './ical';

const DAY = 86_400_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TEXT = {
  es: {
    shift: (org: string) => `Turno · ${org}`,
    breakMinutes: (n: number) => `Pausa: ${n} min`,
    pending: (s: string) => `${s} (pendiente)`,
    halfDay: 'Medio día',
    absence: { VACATION: 'Vacaciones', PERSONAL: 'Asuntos propios', SICK_LEAVE: 'Baja médica', PAID_LEAVE: 'Permiso retribuido', UNPAID: 'Permiso no retribuido', OTHER: 'Ausencia' },
    personal: 'Personal',
  },
  en: {
    shift: (org: string) => `Shift · ${org}`,
    breakMinutes: (n: number) => `Break: ${n} min`,
    pending: (s: string) => `${s} (pending)`,
    halfDay: 'Half day',
    absence: { VACATION: 'Vacation', PERSONAL: 'Personal days', SICK_LEAVE: 'Sick leave', PAID_LEAVE: 'Paid leave', UNPAID: 'Unpaid leave', OTHER: 'Absence' },
    personal: 'Personal',
  },
} as const;

/**
 * Calendario iCal de cada persona: sus turnos publicados y sus ausencias. La URL va firmada (HMAC) con la
 * versión guardada en la cuenta, así que no se guarda ningún secreto y regenerarla anula las anteriores.
 */
@Injectable()
export class CalendarService {
  private readonly key: Buffer;
  private readonly base: string;
  private readonly appName: string;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<Env, true>,
  ) {
    const secret = config.get('MFA_ENCRYPTION_KEY', { infer: true }) || config.get('JWT_ACCESS_SECRET', { infer: true });
    if (!secret) throw new Error('Falta JWT_ACCESS_SECRET para firmar las URL del calendario');
    this.key = Buffer.from(hkdfSync('sha256', secret, 'hr-core', 'calendar-feed', 32));
    this.base = config.get('API_PUBLIC_URL', { infer: true }).replace(/\/+$/, '');
    this.appName = config.get('APP_NAME', { infer: true }) || 'HR-Core';
  }

  private sign(userId: string, version: number): string {
    return createHmac('sha256', this.key).update(`${userId}:${version}`).digest('base64url');
  }

  private url(userId: string, version: number): string {
    return `${this.base}/api/v1/calendar/${userId}/${this.sign(userId, version)}.ics`;
  }

  async status(userId: string): Promise<{ url: string | null }> {
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { calendarFeedEnabled: true, calendarFeedVersion: true } });
    return { url: u.calendarFeedEnabled ? this.url(userId, u.calendarFeedVersion) : null };
  }

  /** Activa el calendario o, si ya lo estaba, da una URL nueva (la anterior deja de valer). */
  async enable(userId: string): Promise<{ url: string }> {
    const u = await this.prisma.user.update({ where: { id: userId }, data: { calendarFeedEnabled: true, calendarFeedVersion: { increment: 1 } }, select: { calendarFeedVersion: true } });
    return { url: this.url(userId, u.calendarFeedVersion) };
  }

  /** Lo desactiva; la versión también sube, para que al reactivarlo no vuelva a valer la URL anterior. */
  async disable(userId: string): Promise<void> {
    await this.prisma.user.update({ where: { id: userId }, data: { calendarFeedEnabled: false, calendarFeedVersion: { increment: 1 } } });
  }

  /** El archivo .ics, o null si la URL no vale (firma, versión, cuenta o calendario desactivado). */
  async feed(userId: string, file: string): Promise<string | null> {
    if (!UUID.test(userId) || !file.endsWith('.ics')) return null;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { fullName: true, locale: true, active: true, calendarFeedEnabled: true, calendarFeedVersion: true },
    });
    if (!user || !user.active || !user.calendarFeedEnabled) return null;
    const given = Buffer.from(file.slice(0, -'.ics'.length));
    const expected = Buffer.from(this.sign(userId, user.calendarFeedVersion));
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

    const t = TEXT[user.locale === 'en' ? 'en' : 'es'];
    const now = Date.now();
    const from = new Date(now - 90 * DAY);
    const to = new Date(now + 365 * DAY);
    // Solo lo de las empresas donde sigue siendo miembro activo (y lo de su espacio personal).
    const orgs = (await this.prisma.membership.findMany({ where: { userId, active: true }, select: { organizationId: true } })).map((m) => m.organizationId);

    const [shifts, absences] = await Promise.all([
      this.prisma.shift.findMany({
        where: { userId, publishedAt: { not: null }, plannedEnd: { gte: from }, plannedStart: { lt: to }, OR: [{ organizationId: null }, { organizationId: { in: orgs } }] },
        include: { organization: { select: { name: true } }, location: { select: { name: true } } },
        orderBy: { plannedStart: 'asc' },
      }),
      this.prisma.absence.findMany({
        where: { userId, organizationId: { in: orgs }, status: { in: ['APPROVED', 'PENDING'] }, endDate: { gte: from }, startDate: { lt: to } },
        include: { organization: { select: { name: true } } },
        orderBy: { startDate: 'asc' },
      }),
    ]);

    const events: IcsEvent[] = [
      ...shifts.map(
        (s): IcsEvent => ({
          uid: `shift-${s.id}@hr-core`,
          stamp: s.updatedAt,
          summary: t.shift(s.organization?.name ?? t.personal),
          description: [s.breakMinutes ? t.breakMinutes(s.breakMinutes) : null, s.notes].filter(Boolean).join('\n') || undefined,
          location: s.location?.name,
          status: 'CONFIRMED',
          when: { start: s.plannedStart, end: s.plannedEnd },
        }),
      ),
      ...absences.map((a): IcsEvent => {
        const label = t.absence[a.type];
        const end = new Date(a.endDate.getTime() + DAY).toISOString().slice(0, 10);
        return {
          uid: `absence-${a.id}@hr-core`,
          stamp: a.updatedAt,
          summary: a.status === 'PENDING' ? t.pending(label) : label,
          description: [a.organization.name, a.halfDay ? t.halfDay : null].filter(Boolean).join('\n'),
          status: a.status === 'PENDING' ? 'TENTATIVE' : 'CONFIRMED',
          when: { startDate: a.startDate.toISOString().slice(0, 10), endDateExclusive: end },
        };
      }),
    ];
    return icsCalendar(`${this.appName} · ${user.fullName}`, events);
  }
}
