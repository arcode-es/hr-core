import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { MfaCodeInput, mfaCodeSchema, MfaEnabledDto, MfaSetupDto } from '@hr/shared';
import { AllowReadOnly, AllowWithoutMfa, AuthUser, CurrentUser } from '../../common/context';
import { ZodPipe } from '../../common/zod.pipe';
import { MfaService } from './mfa.service';

/** El doble factor de la propia cuenta. Disponible aunque la empresa lo exija y aún no esté configurado. */
@AllowReadOnly()
@AllowWithoutMfa()
@Controller('auth/mfa')
export class MfaController {
  constructor(private readonly mfa: MfaService) {}

  @Post('setup')
  @HttpCode(200)
  setup(@CurrentUser() user: AuthUser): Promise<MfaSetupDto> {
    return this.mfa.setup(user.id);
  }

  @Post('enable')
  @HttpCode(200)
  enable(@CurrentUser() user: AuthUser, @Body(new ZodPipe(mfaCodeSchema)) dto: MfaCodeInput): Promise<MfaEnabledDto> {
    return this.mfa.enable(user.id, dto.code);
  }

  @Post('disable')
  @HttpCode(204)
  disable(@CurrentUser() user: AuthUser, @Body(new ZodPipe(mfaCodeSchema)) dto: MfaCodeInput): Promise<void> {
    return this.mfa.disable(user.id, dto.code);
  }
}
