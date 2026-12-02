import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { type CreateSwapInput, resolveSettings, type ReviewSwapInput, type ShiftSwapDto, type ShiftSwapList, type SwapCandidate } from '@hr/shared';
import type { Prisma, ShiftSwap } from '@prisma/client';
import type { WorkspaceContext } from '../common/context';
import { ScopeService } from '../common/scope.service';
import { localDate } from '../common/tz';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { shiftInclude, type ShiftRow, toShiftDto } from '../shifts/shifts.service';

type OrgWorkspace = Extract<WorkspaceContext, { kind: 'organization' }>;
type Tx = Prisma.TransactionClient;

const DAY = 86_400_000;
const PENDING = ['PENDING_PEER', 'PENDING_APPROVAL'] as const;
const person = { select: { id: true, fullName: true } } as const;
const swapInclude = {
  requester: person,
  peer: person,
  reviewer: person,
  shift: { include: shiftInclude },
  peerShift: { include: shiftInclude },
} satisfies Prisma.ShiftSwapInclude;
type SwapRow = ShiftSwap & {
  requester: { id: string; fullName: string };
  peer: { id: string; fullName: string };
  reviewer: { id: string; fullName: string } | null;
  shift: ShiftRow;
  peerShift: ShiftRow | null;
};

const toDto = (s: SwapRow): ShiftSwapDto => ({
  id: s.id,
  status: s.status,
  requester: s.requester,
  peer: s.peer,
  shift: toShiftDto(s.shift),
  peerShift: s.peerShift ? toShiftDto(s.peerShift) : null,
  note: s.note,
  reviewer: s.reviewer,
  reason: s.reason,
  createdAt: s.createdAt.toISOString(),
});

/** El cambio ya no se puede hacer: el turno cambió, se borró, empezó o alguien ya tiene algo a esa hora. */
class NoLongerValid extends Error {}

/**
 * Cambio de turnos entre compañeros: uno propone ceder un turno suyo o intercambiarlo, el otro acepta
 * y quien supervisa lo aprueba; entonces los turnos cambian de persona.
 */
@Injectable()
export class SwapsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly notifications: NotificationsService,
  ) {}

  private org(ws: WorkspaceContext): OrgWorkspace {
    if (ws.kind !== 'organization') throw new ForbiddenException({ code: 'FORBIDDEN_WORKSPACE' });
    if (ws.role === 'INSPECTOR') throw new ForbiddenException({ code: 'FORBIDDEN_ROLE' });
    return ws;
  }

  private async timezone(organizationId: string): Promise<string> {
    const org = await this.prisma.organization.findUnique({ where: { id: organizationId }, select: { settings: true } });
    return resolveSettings(org?.settings).timezone;
  }

  /** Turno publicado y futuro de esa persona en la empresa. */
  private futureShift(tx: Tx, organizationId: string, id: string, userId: string) {
    return tx.shift.findFirst({ where: { id, organizationId, userId, publishedAt: { not: null }, plannedStart: { gt: new Date() } } });
  }

  private async overlaps(tx: Tx, organizationId: string, userId: string, start: Date, end: Date, except: string[]): Promise<boolean> {
    const n = await tx.shift.count({ where: { organizationId, userId, id: { notIn: except }, plannedStart: { lt: end }, plannedEnd: { gt: start } } });
    return n > 0;
  }

  async list(actorId: string, workspace: WorkspaceContext): Promise<ShiftSwapList> {
    const ws = this.org(workspace);
    const since = new Date(Date.now() - 60 * DAY);
    const mine = await this.prisma.shiftSwap.findMany({
      where: { organizationId: ws.organizationId, OR: [{ requesterId: actorId }, { peerId: actorId }], AND: [{ OR: [{ status: { in: [...PENDING] } }, { updatedAt: { gte: since } }] }] },
      include: swapInclude,
      orderBy: { createdAt: 'desc' },
    });
    let toApprove: SwapRow[] = [];
    if (ws.role === 'ADMIN' || ws.role === 'MANAGER') {
      const visible = await this.scope.visibleUserIds(actorId, ws);
      toApprove = await this.prisma.shiftSwap.findMany({
        where: {
          organizationId: ws.organizationId,
          status: 'PENDING_APPROVAL',
          requesterId: { not: actorId, ...(visible ? { in: visible } : {}) },
          peerId: { not: actorId, ...(visible ? { in: visible } : {}) },
        },
        include: swapInclude,
        orderBy: { createdAt: 'asc' },
      });
    }
    return { mine: mine.map(toDto), toApprove: toApprove.map(toDto) };
  }

  /** Compañeros a los que proponer el cambio: si están libres a esa hora y sus turnos de ±7 días. */
  async candidates(actorId: string, workspace: WorkspaceContext, shiftId: string): Promise<SwapCandidate[]> {
    const ws = this.org(workspace);
    const shift = await this.futureShift(this.prisma, ws.organizationId, shiftId, actorId);
    if (!shift) throw new NotFoundException({ code: 'NOT_FOUND' });
    const members = await this.prisma.membership.findMany({
      where: { organizationId: ws.organizationId, active: true, role: { not: 'INSPECTOR' }, userId: { not: actorId } },
      select: { user: person },
      orderBy: { user: { fullName: 'asc' } },
    });
    const ids = members.map((m) => m.user.id);
    const nearby = await this.prisma.shift.findMany({
      where: {
        organizationId: ws.organizationId,
        userId: { in: ids },
        publishedAt: { not: null },
        plannedStart: { gt: new Date(), gte: new Date(shift.plannedStart.getTime() - 7 * DAY), lt: new Date(shift.plannedStart.getTime() + 7 * DAY) },
      },
      include: shiftInclude,
      orderBy: { plannedStart: 'asc' },
    });
    const busy = new Set(
      (await this.prisma.shift.findMany({ where: { organizationId: ws.organizationId, userId: { in: ids }, plannedStart: { lt: shift.plannedEnd }, plannedEnd: { gt: shift.plannedStart } }, select: { userId: true } })).map((s) => s.userId),
    );
    return members.map((m) => ({ person: m.user, free: !busy.has(m.user.id), shifts: nearby.filter((s) => s.userId === m.user.id).map(toShiftDto) }));
  }

  async create(actorId: string, workspace: WorkspaceContext, dto: CreateSwapInput): Promise<ShiftSwapDto> {
    const ws = this.org(workspace);
    if (dto.peerId === actorId) throw new BadRequestException({ code: 'VALIDATION' });
    const row = await this.prisma.$transaction(async (tx) => {
      const shift = await this.futureShift(tx, ws.organizationId, dto.shiftId, actorId);
      if (!shift) throw new NotFoundException({ code: 'NOT_FOUND' });
      const peer = await tx.membership.findFirst({ where: { organizationId: ws.organizationId, userId: dto.peerId, active: true, role: { not: 'INSPECTOR' } }, select: { id: true } });
      if (!peer) throw new NotFoundException({ code: 'NOT_FOUND' });
      const peerShift = dto.peerShiftId ? await this.futureShift(tx, ws.organizationId, dto.peerShiftId, dto.peerId) : null;
      if (dto.peerShiftId && !peerShift) throw new BadRequestException({ code: 'VALIDATION' });

      const involved = [shift.id, ...(peerShift ? [peerShift.id] : [])];
      const pending = await tx.shiftSwap.count({
        where: { status: { in: [...PENDING] }, OR: [{ shiftId: { in: involved } }, { peerShiftId: { in: involved } }] },
      });
      if (pending) throw new ConflictException({ code: 'SWAP_PENDING' });
      if (await this.overlaps(tx, ws.organizationId, dto.peerId, shift.plannedStart, shift.plannedEnd, involved)) throw new ConflictException({ code: 'OVERLAP' });
      if (peerShift && (await this.overlaps(tx, ws.organizationId, actorId, peerShift.plannedStart, peerShift.plannedEnd, involved))) throw new ConflictException({ code: 'OVERLAP' });

      return tx.shiftSwap.create({
        data: {
          organizationId: ws.organizationId,
          requesterId: actorId,
          peerId: dto.peerId,
          shiftId: shift.id,
          peerShiftId: peerShift?.id ?? null,
          note: dto.note || null,
          shiftStart: shift.plannedStart,
          shiftEnd: shift.plannedEnd,
          peerShiftStart: peerShift?.plannedStart ?? null,
          peerShiftEnd: peerShift?.plannedEnd ?? null,
        },
        include: swapInclude,
      });
    });
    const day = localDate(row.shiftStart, await this.timezone(ws.organizationId));
    await this.notifications.notify([row.peerId], ws.organizationId, 'SHIFT_SWAP_REQUESTED', { link: '/schedule', name: row.requester.fullName, dueDate: day });
    return toDto(row);
  }

  private async participantSwap(ws: OrgWorkspace, id: string, where: Prisma.ShiftSwapWhereInput): Promise<SwapRow> {
    const row = await this.prisma.shiftSwap.findFirst({ where: { id, organizationId: ws.organizationId, ...where }, include: swapInclude });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND' });
    return row;
  }

  /** Comprueba que los turnos siguen como al proponerlo, son futuros y nadie queda con dos a la vez. */
  private async assertStillValid(tx: Tx, s: ShiftSwap): Promise<void> {
    const shift = await tx.shift.findUnique({ where: { id: s.shiftId } });
    const ok = (row: { userId: string; plannedStart: Date; plannedEnd: Date; publishedAt: Date | null } | null, userId: string, start: Date | null, end: Date | null) =>
      !!row && row.userId === userId && row.publishedAt !== null && row.plannedStart.getTime() === start?.getTime() && row.plannedEnd.getTime() === end?.getTime() && row.plannedStart > new Date();
    if (!ok(shift, s.requesterId, s.shiftStart, s.shiftEnd)) throw new NoLongerValid();
    const involved = [s.shiftId, ...(s.peerShiftId ? [s.peerShiftId] : [])];
    if (s.peerShiftId) {
      const peerShift = await tx.shift.findUnique({ where: { id: s.peerShiftId } });
      if (!ok(peerShift, s.peerId, s.peerShiftStart, s.peerShiftEnd)) throw new NoLongerValid();
      if (await this.overlaps(tx, s.organizationId, s.requesterId, s.peerShiftStart!, s.peerShiftEnd!, involved)) throw new NoLongerValid();
    }
    if (await this.overlaps(tx, s.organizationId, s.peerId, s.shiftStart, s.shiftEnd, involved)) throw new NoLongerValid();
  }

  private async voidIt(id: string): Promise<never> {
    await this.prisma.shiftSwap.updateMany({ where: { id, status: { in: [...PENDING] } }, data: { status: 'VOIDED' } });
    throw new ConflictException({ code: 'SWAP_NO_LONGER_VALID' });
  }

  /** Solo cambia de estado si sigue en el que se esperaba (dos clics a la vez no hacen dos cosas). */
  private async move(tx: Tx, id: string, from: ShiftSwap['status'], data: Prisma.ShiftSwapUpdateManyMutationInput): Promise<void> {
    const { count } = await tx.shiftSwap.updateMany({ where: { id, status: from }, data });
    if (count !== 1) throw new ConflictException({ code: 'SWAP_WRONG_STATE' });
  }

  private async approvers(s: SwapRow): Promise<string[]> {
    const [a, b] = await Promise.all([this.notifications.supervisors(s.organizationId, s.requesterId), this.notifications.supervisors(s.organizationId, s.peerId)]);
    return [...new Set([...a, ...b])].filter((id) => id !== s.requesterId && id !== s.peerId);
  }

  async accept(actorId: string, workspace: WorkspaceContext, id: string): Promise<ShiftSwapDto> {
    const ws = this.org(workspace);
    const s = await this.participantSwap(ws, id, { peerId: actorId, status: 'PENDING_PEER' });
    try {
      await this.prisma.$transaction(async (tx) => {
        await this.assertStillValid(tx, s);
        await this.move(tx, s.id, 'PENDING_PEER', { status: 'PENDING_APPROVAL' });
      });
    } catch (e) {
      if (e instanceof NoLongerValid) await this.voidIt(s.id);
      throw e;
    }
    await this.notifications.notify(await this.approvers(s), ws.organizationId, 'SHIFT_SWAP_PENDING', { link: '/schedule', name: s.requester.fullName, peer: s.peer.fullName });
    return toDto({ ...s, status: 'PENDING_APPROVAL' });
  }

  async decline(actorId: string, workspace: WorkspaceContext, id: string): Promise<ShiftSwapDto> {
    const ws = this.org(workspace);
    const s = await this.participantSwap(ws, id, { peerId: actorId, status: 'PENDING_PEER' });
    await this.move(this.prisma, s.id, 'PENDING_PEER', { status: 'DECLINED' });
    await this.notifications.notify([s.requesterId], ws.organizationId, 'SHIFT_SWAP_RESULT', { link: '/schedule', name: s.peer.fullName, swapOutcome: 'declined' });
    return toDto({ ...s, status: 'DECLINED' });
  }

  async cancel(actorId: string, workspace: WorkspaceContext, id: string): Promise<ShiftSwapDto> {
    const ws = this.org(workspace);
    const s = await this.participantSwap(ws, id, { requesterId: actorId, status: { in: [...PENDING] } });
    await this.move(this.prisma, s.id, s.status, { status: 'CANCELLED' });
    return toDto({ ...s, status: 'CANCELLED' });
  }

  async review(actorId: string, workspace: WorkspaceContext, id: string, dto: ReviewSwapInput): Promise<ShiftSwapDto> {
    const ws = this.org(workspace);
    if (ws.role !== 'ADMIN' && ws.role !== 'MANAGER') throw new ForbiddenException({ code: 'FORBIDDEN_ROLE' });
    const s = await this.participantSwap(ws, id, {});
    await this.scope.assertVisible(actorId, ws, s.requesterId);
    await this.scope.assertVisible(actorId, ws, s.peerId);
    if (s.requesterId === actorId || s.peerId === actorId) throw new ForbiddenException({ code: 'FORBIDDEN_ROLE' });
    if (s.status !== 'PENDING_APPROVAL') throw new ConflictException({ code: 'SWAP_WRONG_STATE' });
    const reviewed = { reviewerId: actorId, reviewedAt: new Date(), reason: dto.reason || null };

    if (dto.decision === 'REJECT') {
      await this.move(this.prisma, s.id, 'PENDING_APPROVAL', { status: 'REJECTED', ...reviewed });
      await this.notifications.notify([s.requesterId, s.peerId], ws.organizationId, 'SHIFT_SWAP_RESULT', { link: '/schedule', swapOutcome: 'rejected' });
      return toDto({ ...s, status: 'REJECTED', reason: reviewed.reason, reviewer: null });
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        await this.assertStillValid(tx, s);
        // Cambio condicionado a cómo estaban: si otro cambio se adelantó, no se aplica nada.
        const moved = await tx.shift.updateMany({ where: { id: s.shiftId, userId: s.requesterId, plannedStart: s.shiftStart, plannedEnd: s.shiftEnd }, data: { userId: s.peerId } });
        if (moved.count !== 1) throw new NoLongerValid();
        if (s.peerShiftId) {
          const back = await tx.shift.updateMany({ where: { id: s.peerShiftId, userId: s.peerId, plannedStart: s.peerShiftStart!, plannedEnd: s.peerShiftEnd! }, data: { userId: s.requesterId } });
          if (back.count !== 1) throw new NoLongerValid();
        }
        await this.move(tx, s.id, 'PENDING_APPROVAL', { status: 'APPROVED', ...reviewed });
        // Lo demás pendiente sobre estos turnos ya no tiene sentido.
        const involved = [s.shiftId, ...(s.peerShiftId ? [s.peerShiftId] : [])];
        await tx.shiftSwap.updateMany({
          where: { id: { not: s.id }, status: { in: [...PENDING] }, OR: [{ shiftId: { in: involved } }, { peerShiftId: { in: involved } }] },
          data: { status: 'VOIDED' },
        });
      });
    } catch (e) {
      if (e instanceof NoLongerValid) await this.voidIt(s.id);
      throw e;
    }
    await this.notifications.notify([s.requesterId, s.peerId], ws.organizationId, 'SHIFT_SWAP_RESULT', { link: '/schedule', swapOutcome: 'approved' });
    const fresh = await this.prisma.shiftSwap.findUniqueOrThrow({ where: { id: s.id }, include: swapInclude });
    return toDto(fresh);
  }
}
