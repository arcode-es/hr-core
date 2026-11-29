import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { MfaEnabledDto, MfaSetupDto } from '@hr/shared';
import * as argon2 from 'argon2';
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
    this.box = new SecretBox(config.get('JWT_ACCESS_SECRET', { infer: true }));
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
    if (!user.totpSecret) throw new BadRequestException({ code: 'MFA_INVALID' });
    const step = verifyTotp(this.box.open(user.totpSecret), code);
    if (step === null) throw new BadRequestException({ code: 'MFA_INVALID' });
    const recoveryCodes = newRecoveryCodes();
    await this.prisma.user.update({
      where: { id: userId },
      data: { totpEnabledAt: new Date(), totpLastStep: step, totpRecoveryHashes: await Promise.all(recoveryCodes.map((c) => argon2.hash(c))) },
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
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { totpSecret: true, totpEnabledAt: true, totpLastStep: true, totpRecoveryHashes: true },
    });
    if (!user.totpEnabledAt || !user.totpSecret) return false;
    const step = verifyTotp(this.box.open(user.totpSecret), code, { lastStep: user.totpLastStep });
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
    for (const hash of user.totpRecoveryHashes) {
      if (await argon2.verify(hash, recovery).catch(() => false)) {
        const { count } = await this.prisma.user.updateMany({
          where: { id: userId, totpRecoveryHashes: { has: hash } },
          data: { totpRecoveryHashes: user.totpRecoveryHashes.filter((h) => h !== hash) },
        });
        return count === 1;
      }
    }
    return false;
  }

  /** Quita el doble factor de una cuenta (lo desactiva la persona o lo reinicia administración). */
  async reset(userId: string): Promise<void> {
    await this.prisma.user.update({ where: { id: userId }, data: { totpSecret: null, totpEnabledAt: null, totpLastStep: null, totpRecoveryHashes: [] } });
  }
}
