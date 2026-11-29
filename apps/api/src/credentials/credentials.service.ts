import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { type CreateCredentialInput, type CredentialDto, type CredentialStatus, CREDENTIAL_SOON_DAYS, resolveSettings, type UpdateCredentialInput } from '@hr/shared';
import type { Credential, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { WorkspaceContext } from '../common/context';
import { ScopeService } from '../common/scope.service';
import { localDate } from '../common/tz';
import { documentKind, KIND_MIME } from '../documents/signing';
import { JobsService } from '../jobs/jobs.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { Storage } from '../storage/storage';

type OrgWorkspace = Extract<WorkspaceContext, { kind: 'organization' }>;
type Row = Credential & { user: { id: string; fullName: string } };

const DAY = 86_400_000;
const dayNumber = (date: string): number => Date.parse(`${date}T00:00:00Z`) / DAY;
const iso = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null);
const asDate = (s: string | null | undefined): Date | null | undefined => (s === undefined ? undefined : s === null ? null : new Date(`${s}T00:00:00Z`));

/** Etapas de aviso: 1 = faltan 30 días o menos, 2 = 7 días o menos, 3 = caducado. */
export function noticeStage(daysLeft: number): 0 | 1 | 2 | 3 {
  if (daysLeft < 0) return 3;
  if (daysLeft <= 7) return 2;
  if (daysLeft <= CREDENTIAL_SOON_DAYS) return 1;
  return 0;
}

export function credentialStatus(daysLeft: number | null): CredentialStatus {
  if (daysLeft === null) return 'NO_EXPIRY';
  if (daysLeft < 0) return 'EXPIRED';
  return daysLeft <= CREDENTIAL_SOON_DAYS ? 'EXPIRING' : 'VALID';
}

const STAGE_LABEL = { 0: '30', 1: '30', 2: '7', 3: 'expired' } as const;

/**
 * Formación y certificados de cada persona (reconocimiento médico, PRL, carnés…) con su caducidad,
 * y los avisos antes de que venzan a la persona y a quien la supervisa.
 */
@Injectable()
export class CredentialsService implements OnModuleInit {
  private readonly log = new Logger('Certificados');

  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly storage: Storage,
    private readonly notifications: NotificationsService,
    private readonly jobs: JobsService,
  ) {}

  onModuleInit(): void {
    this.jobs.register({ name: 'caducidades', schedule: { dailyAt: '08:30' }, run: (now) => this.notifyExpiring(now) });
  }

  private org(ws: WorkspaceContext): OrgWorkspace {
    if (ws.kind !== 'organization') throw new ForbiddenException({ code: 'FORBIDDEN_WORKSPACE' });
    return ws;
  }

  private async timezone(organizationId: string): Promise<string> {
    const org = await this.prisma.organization.findUnique({ where: { id: organizationId }, select: { settings: true } });
    return resolveSettings(org?.settings).timezone;
  }

  private dto(c: Row, today: string): CredentialDto {
    const expires = iso(c.expiresOn);
    const daysLeft = expires ? dayNumber(expires) - dayNumber(today) : null;
    return {
      id: c.id,
      person: { id: c.user.id, fullName: c.user.fullName },
      kind: c.kind,
      name: c.name,
      issuedOn: iso(c.issuedOn),
      expiresOn: expires,
      notes: c.notes,
      hasFile: c.fileKey !== null,
      fileName: c.fileName,
      status: credentialStatus(daysLeft),
      daysLeft,
      replacedById: c.replacedById,
      createdAt: c.createdAt.toISOString(),
    };
  }

  /** Quién supervisa ve a su gente (o a toda la empresa); la inspección, todo; la plantilla, lo suyo. */
  private async visible(actorId: string, ws: OrgWorkspace, userId?: string): Promise<Prisma.CredentialWhereInput> {
    if (ws.role === 'EMPLOYEE') {
      if (userId && userId !== actorId) throw new ForbiddenException({ code: 'FORBIDDEN_ROLE' });
      return { userId: actorId };
    }
    if (userId) {
      await this.scope.assertVisible(actorId, ws, userId);
      return { userId };
    }
    return this.scope.userWhere(actorId, ws);
  }

  private assertManages(ws: OrgWorkspace): void {
    if (ws.role !== 'ADMIN' && ws.role !== 'MANAGER') throw new ForbiddenException({ code: 'FORBIDDEN_ROLE' });
  }

  async list(actorId: string, workspace: WorkspaceContext, q: { userId?: string; history?: boolean }): Promise<CredentialDto[]> {
    const ws = this.org(workspace);
    const where = await this.visible(actorId, ws, q.userId);
    const rows = await this.prisma.credential.findMany({
      where: { organizationId: ws.organizationId, ...where, ...(q.history ? {} : { replacedById: null }) },
      include: { user: { select: { id: true, fullName: true } } },
      orderBy: [{ expiresOn: { sort: 'asc', nulls: 'last' } }, { name: 'asc' }],
    });
    const today = localDate(new Date(), await this.timezone(ws.organizationId));
    return rows.map((r) => this.dto(r, today));
  }

  private async findVisible(actorId: string, ws: OrgWorkspace, id: string): Promise<Row> {
    const row = await this.prisma.credential.findFirst({ where: { id, organizationId: ws.organizationId }, include: { user: { select: { id: true, fullName: true } } } });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND' });
    if (ws.role === 'EMPLOYEE') {
      if (row.userId !== actorId) throw new NotFoundException({ code: 'NOT_FOUND' });
    } else await this.scope.assertVisible(actorId, ws, row.userId);
    return row;
  }

  async create(actorId: string, workspace: WorkspaceContext, dto: CreateCredentialInput, file?: { buffer: Buffer; originalName: string }): Promise<CredentialDto> {
    const ws = this.org(workspace);
    this.assertManages(ws);
    const member = await this.prisma.membership.findFirst({ where: { organizationId: ws.organizationId, userId: dto.userId, active: true } });
    if (!member) throw new NotFoundException({ code: 'NOT_FOUND' });
    await this.scope.assertVisible(actorId, ws, dto.userId);

    if (dto.replaces) {
      const old = await this.findVisible(actorId, ws, dto.replaces);
      if (old.userId !== dto.userId) throw new BadRequestException({ code: 'VALIDATION' });
      if (old.replacedById) throw new ConflictException({ code: 'CREDENTIAL_ALREADY_RENEWED' });
    }

    let stored: { fileKey: string; fileName: string; mimeType: string } | null = null;
    if (file) {
      const kind = documentKind(file.buffer);
      if (!kind) throw new BadRequestException({ code: 'INVALID_DOCUMENT' });
      const fileKey = `credentials/${ws.organizationId}/${randomUUID()}.${kind}`;
      await this.storage.put(fileKey, file.buffer, KIND_MIME[kind]);
      stored = { fileKey, fileName: file.originalName.slice(0, 200), mimeType: KIND_MIME[kind] };
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.credential.create({
        data: {
          organizationId: ws.organizationId,
          userId: dto.userId,
          kind: dto.kind,
          name: dto.name,
          issuedOn: asDate(dto.issuedOn) ?? null,
          expiresOn: asDate(dto.expiresOn) ?? null,
          notes: dto.notes ?? null,
          ...stored,
          createdById: actorId,
        },
        include: { user: { select: { id: true, fullName: true } } },
      });
      if (dto.replaces) {
        // Solo si nadie lo ha renovado a la vez: si no, se deshace todo.
        const { count } = await tx.credential.updateMany({ where: { id: dto.replaces, replacedById: null }, data: { replacedById: row.id } });
        if (count !== 1) throw new ConflictException({ code: 'CREDENTIAL_ALREADY_RENEWED' });
      }
      return row;
    });
    const today = localDate(new Date(), await this.timezone(ws.organizationId));
    return this.dto(created, today);
  }

  async update(actorId: string, workspace: WorkspaceContext, id: string, dto: UpdateCredentialInput): Promise<CredentialDto> {
    const ws = this.org(workspace);
    this.assertManages(ws);
    const row = await this.findVisible(actorId, ws, id);
    const issued = dto.issuedOn === undefined ? iso(row.issuedOn) : dto.issuedOn;
    const expires = dto.expiresOn === undefined ? iso(row.expiresOn) : dto.expiresOn;
    if (issued && expires && issued > expires) throw new BadRequestException({ code: 'VALIDATION' });
    const updated = await this.prisma.credential.update({
      where: { id: row.id },
      data: {
        kind: dto.kind,
        name: dto.name,
        issuedOn: asDate(dto.issuedOn),
        expiresOn: asDate(dto.expiresOn),
        notes: dto.notes,
        // Con otra fecha, los avisos empiezan de nuevo.
        ...(dto.expiresOn !== undefined && dto.expiresOn !== iso(row.expiresOn) ? { noticeStage: 0 } : {}),
      },
      include: { user: { select: { id: true, fullName: true } } },
    });
    return this.dto(updated, localDate(new Date(), await this.timezone(ws.organizationId)));
  }

  async remove(actorId: string, workspace: WorkspaceContext, id: string): Promise<void> {
    const ws = this.org(workspace);
    this.assertManages(ws);
    const row = await this.findVisible(actorId, ws, id);
    await this.prisma.credential.delete({ where: { id: row.id } });
    if (row.fileKey) await this.storage.delete([row.fileKey]).catch((e: unknown) => this.log.warn(`No se pudo borrar ${row.fileKey}: ${String(e)}`));
  }

  async file(actorId: string, workspace: WorkspaceContext, id: string): Promise<{ body: Buffer; fileName: string; mimeType: string }> {
    const ws = this.org(workspace);
    const row = await this.findVisible(actorId, ws, id);
    if (!row.fileKey || !row.mimeType) throw new NotFoundException({ code: 'NOT_FOUND' });
    return { body: await this.storage.get(row.fileKey), fileName: row.fileName ?? 'certificado', mimeType: row.mimeType };
  }

  /**
   * Avisos de caducidad: a cada certificado vigente con fecha se le manda solo la etapa más alta que
   * aún no se avisó (30 días, 7 días, caducado), a la persona y a quien la supervisa.
   */
  async notifyExpiring(now: Date): Promise<void> {
    const rows = await this.prisma.credential.findMany({
      where: {
        replacedById: null,
        expiresOn: { not: null, lte: new Date(now.getTime() + (CREDENTIAL_SOON_DAYS + 2) * DAY) },
        noticeStage: { lt: 3 },
        user: { active: true },
      },
      include: { user: { select: { id: true, fullName: true } }, organization: { select: { settings: true } } },
    });
    for (const c of rows) {
      // Solo si sigue en la empresa.
      const member = await this.prisma.membership.findFirst({ where: { organizationId: c.organizationId, userId: c.userId, active: true }, select: { id: true } });
      if (!member) continue;
      const today = localDate(now, resolveSettings(c.organization.settings).timezone);
      const daysLeft = dayNumber(iso(c.expiresOn)!) - dayNumber(today);
      const stage = noticeStage(daysLeft);
      if (stage <= c.noticeStage) continue;
      // Se marca antes de avisar y solo si nadie lo hizo a la vez: un aviso por etapa.
      const { count } = await this.prisma.credential.updateMany({ where: { id: c.id, noticeStage: c.noticeStage }, data: { noticeStage: stage } });
      if (count !== 1) continue;
      const base = { link: '/credentials', title: c.name, dueDate: iso(c.expiresOn)!, stage: STAGE_LABEL[stage] };
      await this.notifications.notify([c.userId], c.organizationId, 'CREDENTIAL_EXPIRING', base);
      await this.notifications.notify(await this.notifications.supervisors(c.organizationId, c.userId), c.organizationId, 'CREDENTIAL_EXPIRING', { ...base, name: c.user.fullName });
    }
  }
}
