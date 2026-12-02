import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  resolveSettings,
  WHISTLEBLOWING_CATEGORIES,
  type WhistleblowingCategory,
  type WhistleblowingChannelDto,
  type WhistleblowingEventDto,
  type WhistleblowingLookupDto,
  type WhistleblowingMessageDto,
  type WhistleblowingOutcome,
  type WhistleblowingReportDetail,
  type WhistleblowingReportInput,
  type WhistleblowingReportSummary,
  type WhistleblowingSettingsDto,
  type WhistleblowingSettingsInput,
} from '@hr/shared';
import type { Prisma, WhistleblowingMessage, WhistleblowingReport } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import { SecretBox } from '../auth/mfa/secret-box';
import { base32Encode } from '../auth/mfa/totp';
import type { WorkspaceContext } from '../common/context';
import type { Env } from '../config/env';
import { Deployment } from '../deployment/deployment';
import { JobsService } from '../jobs/jobs.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

type OrgWorkspace = Extract<WorkspaceContext, { kind: 'organization' }>;
type Tx = Prisma.TransactionClient;
type Sealed = { description: string; name?: string; contact?: string };

const DAY = 86_400_000;
/** Días antes del vencimiento en que se avisa: acuse (7 días) y respuesta (3 meses). */
const ACK_WARN_DAYS = 2;
const RESPONSE_WARN_DAYS = 14;

/** Suma meses de calendario sin desbordar (29 nov + 3 meses = 28 feb). */
export function addMonths(d: Date, months: number): Date {
  const out = new Date(d.getTime());
  const day = out.getUTCDate();
  out.setUTCDate(1);
  out.setUTCMonth(out.getUTCMonth() + months);
  const last = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
  out.setUTCDate(Math.min(day, last));
  return out;
}

/** Código de seguimiento: 20 caracteres base32 (100 bits) en cuatro grupos. */
const newCode = (): string => base32Encode(randomBytes(13)).slice(0, 20).replace(/(.{5})(?=.)/g, '$1-');
const normalizeCode = (code: string): string => code.toUpperCase().replace(/[^A-Z2-7]/g, '');
const hashCode = (code: string): string => createHash('sha256').update(normalizeCode(code)).digest('hex');

/**
 * Canal de denuncias (Ley 2/2023): comunicaciones anónimas o identificadas, código de seguimiento, acuse en 7 días,
 * respuesta en 3 meses, gestión solo por las personas responsables, libro-registro y supresión a los 3 meses si no
 * se inician actuaciones. El contenido y los mensajes se guardan cifrados con una clave propia.
 */
@Injectable()
export class WhistleblowingService implements OnModuleInit {
  private readonly log = new Logger('Canal de denuncias');
  private readonly box: SecretBox;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly jobs: JobsService,
    private readonly deployment: Deployment,
    config: ConfigService<Env, true>,
  ) {
    const secret = config.get('MFA_ENCRYPTION_KEY', { infer: true }) || config.get('JWT_ACCESS_SECRET', { infer: true });
    if (!secret) throw new Error('Falta JWT_ACCESS_SECRET para cifrar el canal de denuncias');
    this.box = new SecretBox(secret, 'whistleblowing');
  }

  onModuleInit(): void {
    this.jobs.register({ name: 'canal-plazos', schedule: { dailyAt: '08:00' }, run: (now) => this.reminders(now) });
    this.jobs.register({ name: 'canal-conservacion', schedule: { dailyAt: '03:30' }, run: (now) => this.retention(now) });
  }

  // ── Cifrado ────────────────────────────────────────────────────────────

  private seal(value: unknown): string {
    return this.box.seal(JSON.stringify(value));
  }

  private open<T>(sealed: string | null): T | null {
    if (!sealed) return null;
    try {
      return JSON.parse(this.box.open(sealed)) as T;
    } catch {
      this.log.error('No se puede descifrar una comunicación: ¿ha cambiado MFA_ENCRYPTION_KEY o JWT_ACCESS_SECRET?');
      return null;
    }
  }

  private messages(rows: WhistleblowingMessage[]): WhistleblowingMessageDto[] {
    return rows.map((m) => ({ author: m.author, text: this.open<string>(m.sealed) ?? '', createdAt: m.createdAt.toISOString() }));
  }

  // ── Libro-registro ─────────────────────────────────────────────────────

  private async event(tx: Tx, organizationId: string, kind: string, opts: { reportId?: string; actorId?: string; detail?: Record<string, unknown> } = {}): Promise<void> {
    const actor = opts.actorId ? await tx.user.findUnique({ where: { id: opts.actorId }, select: { fullName: true } }) : null;
    await tx.whistleblowingEvent.create({
      data: { organizationId, kind, reportId: opts.reportId ?? null, actorId: opts.actorId ?? null, actorName: actor?.fullName ?? null, detail: (opts.detail ?? {}) as Prisma.InputJsonValue },
    });
  }

  // ── Configuración (administración) ─────────────────────────────────────

  private admin(ws: WorkspaceContext): OrgWorkspace {
    if (ws.kind !== 'organization') throw new ForbiddenException({ code: 'FORBIDDEN_WORKSPACE' });
    if (ws.role !== 'ADMIN') throw new ForbiddenException({ code: 'FORBIDDEN_ROLE' });
    return ws;
  }

  async settings(workspace: WorkspaceContext): Promise<WhistleblowingSettingsDto> {
    const ws = this.admin(workspace);
    return this.settingsOf(ws.organizationId);
  }

  private async settingsOf(organizationId: string): Promise<WhistleblowingSettingsDto> {
    const [org, managers] = await Promise.all([
      this.prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { settings: true } }),
      this.prisma.membership.findMany({ where: { organizationId, active: true, whistleblowingManager: true }, select: { user: { select: { id: true, fullName: true } } }, orderBy: { user: { fullName: 'asc' } } }),
    ]);
    const s = resolveSettings(org.settings);
    return { enabled: s.whistleblowingEnabled, info: s.whistleblowingInfo, managers: managers.map((m) => m.user) };
  }

  async saveSettings(actorId: string, workspace: WorkspaceContext, dto: WhistleblowingSettingsInput): Promise<WhistleblowingSettingsDto> {
    const ws = this.admin(workspace);
    const members = await this.prisma.membership.findMany({ where: { organizationId: ws.organizationId, active: true, userId: { in: dto.managerIds }, role: { not: 'INSPECTOR' } }, select: { userId: true } });
    if (members.length !== new Set(dto.managerIds).size) throw new NotFoundException({ code: 'NOT_FOUND' });
    if (dto.enabled && members.length === 0) throw new BadRequestException({ code: 'WHISTLEBLOWING_NO_MANAGER' });
    await this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.findUniqueOrThrow({ where: { id: ws.organizationId }, select: { settings: true } });
      const current = resolveSettings(org.settings);
      await tx.organization.update({
        where: { id: ws.organizationId },
        data: { settings: { ...current, whistleblowingEnabled: dto.enabled, whistleblowingInfo: dto.info ?? current.whistleblowingInfo } as Prisma.InputJsonValue },
      });
      await tx.membership.updateMany({ where: { organizationId: ws.organizationId, whistleblowingManager: true, userId: { notIn: dto.managerIds } }, data: { whistleblowingManager: false } });
      await tx.membership.updateMany({ where: { organizationId: ws.organizationId, userId: { in: dto.managerIds } }, data: { whistleblowingManager: true } });
      const names = await tx.user.findMany({ where: { id: { in: dto.managerIds } }, select: { fullName: true } });
      await this.event(tx, ws.organizationId, 'SETTINGS_CHANGED', { actorId, detail: { enabled: dto.enabled, managers: names.map((n) => n.fullName) } });
    });
    return this.settingsOf(ws.organizationId);
  }

  // ── Página pública y persona informante (sin sesión) ───────────────────

  private async openChannel(organizationId: string): Promise<{ name: string; info: string }> {
    const org = /^[0-9a-f-]{36}$/i.test(organizationId) ? await this.prisma.organization.findUnique({ where: { id: organizationId }, select: { name: true, settings: true } }) : null;
    const s = org ? resolveSettings(org.settings) : null;
    if (!org || !s?.whistleblowingEnabled) throw new NotFoundException({ code: 'NOT_FOUND' });
    return { name: org.name, info: s.whistleblowingInfo };
  }

  async channel(organizationId: string): Promise<WhistleblowingChannelDto> {
    const org = await this.openChannel(organizationId);
    return { organization: org.name, info: org.info, categories: [...WHISTLEBLOWING_CATEGORIES] };
  }

  private async managers(organizationId: string): Promise<string[]> {
    return (await this.prisma.membership.findMany({ where: { organizationId, active: true, whistleblowingManager: true }, select: { userId: true } })).map((m) => m.userId);
  }

  /** Recibe una comunicación. No se guarda la IP ni el navegador; el código solo se devuelve aquí. */
  async submit(organizationId: string, dto: WhistleblowingReportInput): Promise<{ code: string; reference: string }> {
    await this.openChannel(organizationId);
    // En la demo cualquiera podría leer lo que se escriba: no se aceptan comunicaciones nuevas.
    if (this.deployment.mode === 'demo') throw new ForbiddenException({ code: 'DEMO_READ_ONLY' });
    return this.receive(organizationId, dto, new Date());
  }

  /** Comunicación de ejemplo de la demo (allí no se aceptan nuevas). */
  async seedDemo(organizationId: string, dto: WhistleblowingReportInput, receivedAt: Date, reply: string): Promise<void> {
    const { code } = await this.receive(organizationId, dto, receivedAt, false);
    const r = await this.byCode(code);
    await this.prisma.$transaction(async (tx) => {
      await tx.whistleblowingReport.update({ where: { id: r.id }, data: { status: 'ACKNOWLEDGED', acknowledgedAt: new Date(receivedAt.getTime() + DAY) } });
      await this.addManagerMessage(tx, r.id, reply);
      await this.event(tx, organizationId, 'ACKNOWLEDGED', { reportId: r.id });
    });
  }

  private async receive(organizationId: string, dto: WhistleblowingReportInput, now: Date, notify = true): Promise<{ code: string; reference: string }> {
    const code = newCode();
    const sealed: Sealed = { description: dto.description, ...(dto.anonymous ? {} : { name: dto.name, contact: dto.contact || undefined }) };
    const report = await this.prisma.$transaction(async (tx) => {
      const year = now.getUTCFullYear();
      const count = await tx.whistleblowingReport.count({ where: { organizationId, reference: { startsWith: `CD-${year}-` } } });
      const row = await tx.whistleblowingReport.create({
        data: {
          organizationId,
          reference: `CD-${year}-${String(count + 1).padStart(4, '0')}`,
          codeHash: hashCode(code),
          category: dto.category,
          anonymous: dto.anonymous,
          sealed: this.seal(sealed),
          receivedAt: now,
          acknowledgeBy: new Date(now.getTime() + 7 * DAY),
          respondBy: addMonths(now, 3),
        },
      });
      await this.event(tx, organizationId, 'RECEIVED', { reportId: row.id, detail: { category: dto.category, anonymous: dto.anonymous } });
      return row;
    });
    if (notify) await this.notifications.notify(await this.managers(organizationId), organizationId, 'WHISTLEBLOWING_RECEIVED', { link: '/whistleblowing' });
    return { code, reference: report.reference };
  }

  private async byCode(code: string): Promise<WhistleblowingReport & { messages: WhistleblowingMessage[] }> {
    const row = await this.prisma.whistleblowingReport.findUnique({ where: { codeHash: hashCode(code) }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND' });
    return row;
  }

  async lookup(code: string): Promise<WhistleblowingLookupDto> {
    const r = await this.byCode(code);
    return {
      reference: r.reference,
      status: r.status,
      outcome: r.outcome,
      receivedAt: r.receivedAt.toISOString(),
      acknowledgeBy: r.acknowledgeBy.toISOString(),
      respondBy: r.respondBy.toISOString(),
      closedAt: r.closedAt?.toISOString() ?? null,
      purged: r.purgedAt !== null,
      messages: this.messages(r.messages),
    };
  }

  async informantMessage(code: string, text: string): Promise<void> {
    const r = await this.byCode(code);
    if (r.status === 'CLOSED' || r.purgedAt) throw new ConflictException({ code: 'WHISTLEBLOWING_CLOSED' });
    await this.prisma.$transaction(async (tx) => {
      await tx.whistleblowingMessage.create({ data: { reportId: r.id, author: 'INFORMANT', sealed: this.box.seal(JSON.stringify(text)) } });
      await this.event(tx, r.organizationId, 'MESSAGE_RECEIVED', { reportId: r.id });
    });
    await this.notifications.notify(await this.managers(r.organizationId), r.organizationId, 'WHISTLEBLOWING_MESSAGE', { link: '/whistleblowing' });
  }

  // ── Gestión (solo personas responsables) ───────────────────────────────

  private async manager(actorId: string, ws: WorkspaceContext): Promise<OrgWorkspace> {
    if (ws.kind !== 'organization') throw new ForbiddenException({ code: 'FORBIDDEN_WORKSPACE' });
    const m = await this.prisma.membership.findUnique({ where: { id: ws.membershipId }, select: { whistleblowingManager: true, active: true } });
    if (!m?.active || !m.whistleblowingManager) throw new ForbiddenException({ code: 'FORBIDDEN_ROLE' });
    return ws;
  }

  private summary(r: WhistleblowingReport & { messages: WhistleblowingMessage[] }): WhistleblowingReportSummary {
    const last = r.messages.at(-1);
    return {
      id: r.id,
      reference: r.reference,
      category: r.category as WhistleblowingCategory,
      anonymous: r.anonymous,
      status: r.status,
      outcome: r.outcome,
      receivedAt: r.receivedAt.toISOString(),
      acknowledgeBy: r.acknowledgeBy.toISOString(),
      respondBy: r.respondBy.toISOString(),
      extended: r.extendedAt !== null,
      closedAt: r.closedAt?.toISOString() ?? null,
      purged: r.purgedAt !== null,
      awaitingReply: last?.author === 'INFORMANT' && r.status !== 'CLOSED',
    };
  }

  async list(actorId: string, workspace: WorkspaceContext): Promise<WhistleblowingReportSummary[]> {
    const ws = await this.manager(actorId, workspace);
    const rows = await this.prisma.whistleblowingReport.findMany({
      where: { organizationId: ws.organizationId },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
      orderBy: { receivedAt: 'desc' },
    });
    return rows.map((r) => this.summary(r));
  }

  private async report(ws: OrgWorkspace, id: string) {
    const r = await this.prisma.whistleblowingReport.findFirst({ where: { id, organizationId: ws.organizationId }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
    if (!r) throw new NotFoundException({ code: 'NOT_FOUND' });
    return r;
  }

  async detail(actorId: string, workspace: WorkspaceContext, id: string): Promise<WhistleblowingReportDetail> {
    const ws = await this.manager(actorId, workspace);
    const r = await this.report(ws, id);
    const content = this.open<Sealed>(r.sealed);
    return {
      ...this.summary(r),
      description: content?.description ?? null,
      reporter: content?.name ? { name: content.name, contact: content.contact ?? null } : null,
      messages: this.messages(r.messages),
    };
  }

  private async addManagerMessage(tx: Tx, reportId: string, text: string): Promise<void> {
    await tx.whistleblowingMessage.create({ data: { reportId, author: 'MANAGER', sealed: this.box.seal(JSON.stringify(text)) } });
  }

  async acknowledge(actorId: string, workspace: WorkspaceContext, id: string, ackText: string): Promise<WhistleblowingReportDetail> {
    const ws = await this.manager(actorId, workspace);
    const r = await this.report(ws, id);
    if (r.status !== 'RECEIVED' || r.purgedAt) throw new ConflictException({ code: 'WHISTLEBLOWING_CLOSED' });
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.whistleblowingReport.updateMany({ where: { id: r.id, status: 'RECEIVED' }, data: { status: 'ACKNOWLEDGED', acknowledgedAt: new Date() } });
      if (count !== 1) throw new ConflictException({ code: 'WHISTLEBLOWING_CLOSED' });
      await this.addManagerMessage(tx, r.id, ackText);
      await this.event(tx, ws.organizationId, 'ACKNOWLEDGED', { reportId: r.id, actorId });
    });
    return this.detail(actorId, ws, id);
  }

  async message(actorId: string, workspace: WorkspaceContext, id: string, text: string): Promise<void> {
    const ws = await this.manager(actorId, workspace);
    const r = await this.report(ws, id);
    if (r.status === 'CLOSED' || r.purgedAt) throw new ConflictException({ code: 'WHISTLEBLOWING_CLOSED' });
    await this.prisma.$transaction(async (tx) => {
      await this.addManagerMessage(tx, r.id, text);
      await this.event(tx, ws.organizationId, 'MESSAGE_SENT', { reportId: r.id, actorId });
    });
  }

  async status(actorId: string, workspace: WorkspaceContext, id: string, dto: { status: 'IN_PROGRESS' | 'CLOSED'; outcome?: WhistleblowingOutcome; note?: string }): Promise<WhistleblowingReportDetail> {
    const ws = await this.manager(actorId, workspace);
    const r = await this.report(ws, id);
    if (r.status === 'CLOSED' || r.purgedAt) throw new ConflictException({ code: 'WHISTLEBLOWING_CLOSED' });
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      if (dto.status === 'IN_PROGRESS') {
        // Iniciar la investigación implica haber acusado recibo.
        await tx.whistleblowingReport.update({ where: { id: r.id }, data: { status: 'IN_PROGRESS', investigationStartedAt: r.investigationStartedAt ?? now, acknowledgedAt: r.acknowledgedAt ?? now } });
        await this.event(tx, ws.organizationId, 'IN_PROGRESS', { reportId: r.id, actorId });
      } else {
        await tx.whistleblowingReport.update({ where: { id: r.id }, data: { status: 'CLOSED', outcome: dto.outcome!, closedAt: now, acknowledgedAt: r.acknowledgedAt ?? now } });
        if (dto.note) await this.addManagerMessage(tx, r.id, dto.note);
        await this.event(tx, ws.organizationId, 'CLOSED', { reportId: r.id, actorId, detail: { outcome: dto.outcome } });
      }
    });
    return this.detail(actorId, ws, id);
  }

  /** Amplía otros 3 meses el plazo de respuesta, una sola vez y con motivo (casos de especial complejidad). */
  async extend(actorId: string, workspace: WorkspaceContext, id: string, reason: string): Promise<WhistleblowingReportDetail> {
    const ws = await this.manager(actorId, workspace);
    const r = await this.report(ws, id);
    if (r.status === 'CLOSED' || r.purgedAt) throw new ConflictException({ code: 'WHISTLEBLOWING_CLOSED' });
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.whistleblowingReport.updateMany({ where: { id: r.id, extendedAt: null }, data: { extendedAt: new Date(), respondBy: addMonths(r.respondBy, 3), responseReminded: false } });
      if (count !== 1) throw new ConflictException({ code: 'WHISTLEBLOWING_ALREADY_EXTENDED' });
      await this.event(tx, ws.organizationId, 'EXTENDED', { reportId: r.id, actorId, detail: { reason } });
    });
    return this.detail(actorId, ws, id);
  }

  async events(actorId: string, workspace: WorkspaceContext): Promise<WhistleblowingEventDto[]> {
    const ws = await this.manager(actorId, workspace);
    const rows = await this.prisma.whistleblowingEvent.findMany({ where: { organizationId: ws.organizationId }, include: { report: { select: { reference: true } } }, orderBy: { createdAt: 'desc' }, take: 500 });
    return rows.map((e) => ({ id: e.id, kind: e.kind, reportRef: e.report?.reference ?? null, actor: e.actorName, detail: e.detail as Record<string, unknown>, createdAt: e.createdAt.toISOString() }));
  }

  // ── Tareas diarias ─────────────────────────────────────────────────────

  /** Avisa a las personas responsables cuando el acuse vence en 2 días o la respuesta en 14. Una vez por plazo. */
  async reminders(now: Date, only?: { organizationId: string }): Promise<void> {
    const ack = await this.prisma.whistleblowingReport.findMany({
      where: { ...only, status: 'RECEIVED', purgedAt: null, ackReminded: false, acknowledgeBy: { lte: new Date(now.getTime() + ACK_WARN_DAYS * DAY) } },
      select: { id: true, organizationId: true, acknowledgeBy: true },
    });
    for (const r of ack) {
      const { count } = await this.prisma.whistleblowingReport.updateMany({ where: { id: r.id, ackReminded: false }, data: { ackReminded: true } });
      if (count === 1) await this.notifications.notify(await this.managers(r.organizationId), r.organizationId, 'WHISTLEBLOWING_DEADLINE', { link: '/whistleblowing', stage: '7', dueDate: r.acknowledgeBy.toISOString().slice(0, 10) });
    }
    const response = await this.prisma.whistleblowingReport.findMany({
      where: { ...only, status: { not: 'CLOSED' }, purgedAt: null, responseReminded: false, respondBy: { lte: new Date(now.getTime() + RESPONSE_WARN_DAYS * DAY) } },
      select: { id: true, organizationId: true, respondBy: true },
    });
    for (const r of response) {
      const { count } = await this.prisma.whistleblowingReport.updateMany({ where: { id: r.id, responseReminded: false }, data: { responseReminded: true } });
      if (count === 1) await this.notifications.notify(await this.managers(r.organizationId), r.organizationId, 'WHISTLEBLOWING_DEADLINE', { link: '/whistleblowing', stage: '14', dueDate: r.respondBy.toISOString().slice(0, 10) });
    }
  }

  /**
   * Conservación (art. 32 Ley 2/2023): a los 3 meses de recibirla, si no se iniciaron actuaciones (nunca se investigó
   * o se inadmitió), se suprimen el contenido, la identidad y los mensajes; queda la entrada del libro-registro. Nada
   * se guarda más de 10 años desde el cierre.
   */
  async retention(now: Date, only?: { organizationId: string }): Promise<void> {
    const threeMonthsAgo = addMonths(now, -3);
    const tenYearsAgo = addMonths(now, -120);
    const due = await this.prisma.whistleblowingReport.findMany({
      where: {
        ...only,
        purgedAt: null,
        OR: [
          { receivedAt: { lte: threeMonthsAgo }, OR: [{ investigationStartedAt: null }, { outcome: 'DISMISSED' }] },
          { closedAt: { lte: tenYearsAgo } },
        ],
      },
      select: { id: true, organizationId: true, investigationStartedAt: true, outcome: true, closedAt: true },
    });
    for (const r of due) {
      await this.prisma.$transaction(async (tx) => {
        await tx.whistleblowingMessage.deleteMany({ where: { reportId: r.id } });
        await tx.whistleblowingReport.update({ where: { id: r.id }, data: { sealed: null, purgedAt: now } });
        const reason = r.closedAt && r.closedAt <= tenYearsAgo ? 'ten-years' : 'no-investigation';
        await this.event(tx, r.organizationId, 'PURGED', { reportId: r.id, detail: { reason } });
      });
    }
    if (due.length) this.log.log(`Suprimido el contenido de ${due.length} comunicaciones (conservación de la Ley 2/2023)`);
  }
}
