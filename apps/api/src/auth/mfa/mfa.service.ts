import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { MfaEnabledDto, MfaSetupDto } from '@hr/shared';
import { createHash } from 'node:crypto';
import * as QRCode from 'qrcode';
import type { Env } from '../../config/env';
import { Deployment } from '../../deployment/deployment';
import { PrismaService } from '../../prisma/prisma.service';
import { SecretBox } from './secret-box';
import { newRecoveryCodes, newTotpSecret, normalizeRecoveryCode, otpauthUri, verifyTotp } from './totp';

/** Doble factor de cada cuenta: configurar, activar, comprobar códigos, desactivar y reiniciar. */
@Injectable()
export class MfaService {
  private readonly box: SecretBox;
  private readonly issuer: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly deployment: Deployment,
    config: ConfigService<Env, true>,
  ) {
    // Clave propia si la instalación la define; si no, derivada del secreto de las sesiones.
    this.box = new SecretBox(config.get('MFA_ENCRYPTION_KEY', { infer: true }) || config.get('JWT_ACCESS_SECRET', { infer: true }));
    this.issuer = config.get('APP_NAME', { infer: true }) || 'HR-Core';
  }

  /** Genera y guarda (cifrado) un secreto nuevo, sin activarlo todavía. */
  async setup(userId: string): Promise<MfaSetupDto> {
    this.deployment.assertNotDemo();
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, totpEnabledAt: true } });
    if (user.totpEnabledAt) throw new ConflictException({ code: 'MFA_ALREADY_ENABLED' });
    const secret = newTotpSecret();
    await this.prisma.user.update({ where: { id: userId }, data: { totpSecret: this.box.seal(secret), totpLastStep: null } });
    const uri = otpauthUri({ issuer: this.issuer, account: user.email, secret });
    return { secret, uri, qrSvg: await QRCode.toString(uri, { type: 'svg', margin: 1 }) };
  }

  /** Activa el doble factor si el código corresponde al secreto configurado; devuelve los códigos de recuperación. */
  async enable(userId: string, code: string): Promise<MfaEnabledDto> {
    this.deployment.assertNotDemo();
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { totpSecret: true, totpEnabledAt: true } });
    if (user.totpEnabledAt) throw new ConflictException({ code: 'MFA_ALREADY_ENABLED' });
    const secret = this.openSecret(user.totpSecret);
    if (!secret) throw new BadRequestException({ code: 'MFA_INVALID' });
    const step = verifyTotp(secret, code);
    if (step === null) throw new BadRequestException({ code: 'MFA_INVALID' });
    const recoveryCodes = newRecoveryCodes();
    await this.prisma.user.update({
      where: { id: userId },
      data: { totpEnabledAt: new Date(), totpLastStep: step, totpRecoveryHashes: recoveryCodes.map(hashRecoveryCode) },
    });
    return { recoveryCodes };
  }

  /** Desactiva el doble factor con un código válido (de la app o de recuperación). */
  async disable(userId: string, code: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { totpEnabledAt: true } });
    if (!user.totpEnabledAt) throw new ConflictException({ code: 'MFA_NOT_ENABLED' });
    if (!(await this.check(userId, code))) throw new BadRequestException({ code: 'MFA_INVALID' });
    await this.reset(userId);
  }

  /**
   * ¿Vale este código? Primero como código de la app (y guarda su paso para que no se repita); si no,
   * como código de recuperación, que se gasta al usarlo.
   */
  async check(userId: string, code: string): Promise<boolean> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { totpSecret: true, totpEnabledAt: true, totpLastStep: true } });
    if (!user.totpEnabledAt) return false;
    // Si el secreto no se puede descifrar (se cambió la clave de la instalación), los códigos de recuperación siguen valiendo.
    const secret = this.openSecret(user.totpSecret);
    const step = secret ? verifyTotp(secret, code, { lastStep: user.totpLastStep }) : null;
    if (step !== null) {
      // Solo gana quien guarda primero: dos peticiones con el mismo código no pasan las dos.
      const { count } = await this.prisma.user.updateMany({
        where: { id: userId, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
        data: { totpLastStep: step },
      });
      return count === 1;
    }
    const recovery = normalizeRecoveryCode(code);
    if (!/^[a-z2-7]{5}-[a-z2-7]{5}$/.test(recovery)) return false;
    // Se gasta en una sola operación: dos usos a la vez (del mismo o de distintos códigos) no se pisan.
    const hash = hashRecoveryCode(recovery);
    const spent = await this.prisma.$executeRaw`
      UPDATE users SET totp_recovery_hashes = array_remove(totp_recovery_hashes, ${hash})
      WHERE id = ${userId}::uuid AND ${hash} = ANY(totp_recovery_hashes)`;
    return spent === 1;
  }

  /** El secreto descifrado, o null si no hay o no se puede descifrar con la clave actual. */
  private openSecret(sealed: string | null): string | null {
    if (!sealed) return null;
    try {
      return this.box.open(sealed);
    } catch {
      return null;
    }
  }

  /** Quita el doble factor de una cuenta (lo desactiva la persona o lo reinicia administración). */
  async reset(userId: string): Promise<void> {
    await this.prisma.user.update({ where: { id: userId }, data: { totpSecret: null, totpEnabledAt: null, totpLastStep: null, totpRecoveryHashes: [] } });
  }
}

/** Los códigos de recuperación tienen 50 bits aleatorios: basta un SHA-256 (y permite gastarlos con una sola consulta). */
function hashRecoveryCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}
