import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { UnavailabilityDto, UnavailabilityInput } from '@hr/shared';
import type { WorkspaceContext } from '../common/context';
import { ScopeService } from '../common/scope.service';
import { PrismaService } from '../prisma/prisma.service';

type OrgWorkspace = Extract<WorkspaceContext, { kind: 'organization' }>;

/** Cuándo no está disponible cada persona: lo marca ella y quien planifica lo ve en el cuadrante. */
@Injectable()
export class AvailabilityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
  ) {}

  private org(ws: WorkspaceContext): OrgWorkspace {
    if (ws.kind !== 'organization') throw new ForbiddenException({ code: 'FORBIDDEN_WORKSPACE' });
    return ws;
  }

  async list(actorId: string, workspace: WorkspaceContext, from: string, to: string): Promise<UnavailabilityDto[]> {
    const ws = this.org(workspace);
    const who = ws.role === 'EMPLOYEE' ? { userId: actorId } : await this.scope.userWhere(actorId, ws);
    const rows = await this.prisma.unavailability.findMany({
      where: { organizationId: ws.organizationId, ...who, date: { gte: new Date(`${from}T00:00:00Z`), lte: new Date(`${to}T00:00:00Z`) } },
      include: { user: { select: { id: true, fullName: true } } },
      orderBy: [{ date: 'asc' }, { startTime: { sort: 'asc', nulls: 'first' } }],
    });
    return rows.map((r) => ({ id: r.id, person: r.user, date: r.date.toISOString().slice(0, 10), startTime: r.startTime, endTime: r.endTime, note: r.note }));
  }

  async create(actorId: string, workspace: WorkspaceContext, dto: UnavailabilityInput): Promise<UnavailabilityDto> {
    const ws = this.org(workspace);
    if (ws.role === 'INSPECTOR') throw new ForbiddenException({ code: 'FORBIDDEN_ROLE' });
    const r = await this.prisma.unavailability.create({
      data: { organizationId: ws.organizationId, userId: actorId, date: new Date(`${dto.date}T00:00:00Z`), startTime: dto.startTime ?? null, endTime: dto.endTime ?? null, note: dto.note || null },
      include: { user: { select: { id: true, fullName: true } } },
    });
    return { id: r.id, person: r.user, date: dto.date, startTime: r.startTime, endTime: r.endTime, note: r.note };
  }

  async remove(actorId: string, workspace: WorkspaceContext, id: string): Promise<void> {
    const ws = this.org(workspace);
    const { count } = await this.prisma.unavailability.deleteMany({ where: { id, organizationId: ws.organizationId, userId: actorId } });
    if (count === 0) throw new NotFoundException({ code: 'NOT_FOUND' });
  }
}
