import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { type ApiKeyDto, type ApiKeyStatus, type CreateApiKeyInput, type CreatedApiKeyDto, MAX_API_KEYS } from '@hr/shared';
import type { ApiKey, Membership } from '@prisma/client';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { ApiKeyContext } from '../common/context';
import { Deployment } from '../deployment/deployment';
import { PrismaService } from '../prisma/prisma.service';

/** hrc_<prefijo de 8 alfanuméricos>_<32 bytes en base64url>. */
const TOKEN = /^hrc_([A-Za-z0-9]{8})_([A-Za-z0-9_-]{43})$/;
const ALPHANUMERIC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const DAY = 86_400_000;
/** Como mucho se anota el uso una vez por minuto y clave. */
const USE_RESOLUTION = 60_000;

const sha256 = (value: string): Buffer => createHash('sha256').update(value).digest();

/** ¿Parece una clave de la API? (para distinguirla de un token de sesión). */
export const looksLikeApiKey = (token: string): boolean => token.startsWith('hrc_');

/** Prefijo de una clave bien formada (para contar peticiones por clave), o null. */
export const apiKeyPrefix = (token: string): string | null => TOKEN.exec(token)?.[1] ?? null;

type KeyWithCreator = ApiKey & { createdBy: { id: string; fullName: string; memberships: Pick<Membership, 'role' | 'active'>[] } };

@Injectable()
export class ApiKeysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly deployment: Deployment,
  ) {}

  async list(organizationId: string): Promise<ApiKeyDto[]> {
    const keys = await this.prisma.apiKey.findMany({ where: { organizationId }, include: this.creator(organizationId), orderBy: { createdAt: 'desc' } });
    return keys.map((k) => this.toDto(k));
  }

  async create(userId: string, organizationId: string, dto: CreateApiKeyInput): Promise<CreatedApiKeyDto> {
    this.deployment.assertNotDemo();
    const keys = await this.prisma.apiKey.findMany({ where: { organizationId, revokedAt: null }, include: this.creator(organizationId) });
    if (keys.filter((k) => this.status(k) === 'ACTIVE').length >= MAX_API_KEYS) throw new ConflictException({ code: 'API_KEY_LIMIT' });

    const prefix = Array.from(randomBytes(8), (b) => ALPHANUMERIC[b % ALPHANUMERIC.length]).join('');
    const token = `hrc_${prefix}_${randomBytes(32).toString('base64url')}`;
    const key = await this.prisma.apiKey.create({
      data: {
        organizationId,
        createdById: userId,
        name: dto.name,
        access: dto.access,
        prefix,
        hash: sha256(token).toString('hex'),
        expiresAt: dto.expiresInDays ? new Date(Date.now() + dto.expiresInDays * DAY) : null,
      },
      include: this.creator(organizationId),
    });
    return { key: this.toDto(key), token };
  }

  async revoke(organizationId: string, id: string): Promise<void> {
    const { count } = await this.prisma.apiKey.updateMany({ where: { id, organizationId, revokedAt: null }, data: { revokedAt: new Date() } });
    if (count) return;
    // Ya revocada: no es un error. De otra empresa o inexistente: 404.
    if (!(await this.prisma.apiKey.findFirst({ where: { id, organizationId }, select: { id: true } }))) throw new NotFoundException({ code: 'NOT_FOUND' });
  }

  /** Comprueba la clave de una petición. Cualquier fallo es el mismo 401: no se dice por qué. */
  async authenticate(token: string, ip: string | null): Promise<{ userId: string; key: ApiKeyContext }> {
    const invalid = new UnauthorizedException({ code: 'API_KEY_INVALID' });
    const prefix = apiKeyPrefix(token);
    if (!prefix) throw invalid;
    const key = await this.prisma.apiKey.findUnique({ where: { prefix } });
    if (!key || !timingSafeEqual(sha256(token), Buffer.from(key.hash, 'hex'))) throw invalid;
    const membership = await this.prisma.membership.findUnique({
      where: { userId_organizationId: { userId: key.createdById, organizationId: key.organizationId } },
      select: { id: true, role: true, active: true },
    });
    const status = this.status({ ...key, createdBy: { memberships: membership ? [membership] : [] } });
    if (status !== 'ACTIVE' || !membership) throw invalid;

    const now = Date.now();
    if (!key.lastUsedAt || now - key.lastUsedAt.getTime() > USE_RESOLUTION) {
      await this.prisma.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date(now), lastUsedIp: ip } });
    }
    return { userId: key.createdById, key: { id: key.id, organizationId: key.organizationId, membershipId: membership.id, access: key.access } };
  }

  private creator(organizationId: string) {
    return {
      createdBy: { select: { id: true, fullName: true, memberships: { where: { organizationId }, select: { role: true, active: true } } } },
    } as const;
  }

  private status(k: Pick<ApiKey, 'revokedAt' | 'expiresAt'> & { createdBy: { memberships: Pick<Membership, 'role' | 'active'>[] } }): ApiKeyStatus {
    if (k.revokedAt) return 'REVOKED';
    if (k.expiresAt && k.expiresAt.getTime() <= Date.now()) return 'EXPIRED';
    const m = k.createdBy.memberships[0];
    if (!m?.active || m.role !== 'ADMIN') return 'ORPHANED';
    return 'ACTIVE';
  }

  private toDto(k: KeyWithCreator): ApiKeyDto {
    return {
      id: k.id,
      name: k.name,
      access: k.access,
      prefix: k.prefix,
      createdBy: { id: k.createdBy.id, fullName: k.createdBy.fullName },
      createdAt: k.createdAt.toISOString(),
      lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
      expiresAt: k.expiresAt?.toISOString() ?? null,
      revokedAt: k.revokedAt?.toISOString() ?? null,
      status: this.status(k),
    };
  }
}
