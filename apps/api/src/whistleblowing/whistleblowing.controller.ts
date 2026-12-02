import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import {
  type WhistleblowingChannelDto,
  whistleblowingCodeSchema,
  type WhistleblowingEventDto,
  whistleblowingExtendSchema,
  whistleblowingInformantMessageSchema,
  type WhistleblowingLookupDto,
  whistleblowingMessageSchema,
  type WhistleblowingReportDetail,
  type WhistleblowingReportInput,
  whistleblowingReportSchema,
  type WhistleblowingReportSummary,
  type WhistleblowingSettingsDto,
  type WhistleblowingSettingsInput,
  whistleblowingSettingsSchema,
  whistleblowingStatusSchema,
} from '@hr/shared';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { AuthUser, CurrentUser, CurrentWorkspace, Public, WorkspaceContext } from '../common/context';
import { strictLimit } from '../common/throttle';
import { ZodPipe } from '../common/zod.pipe';
import { WhistleblowingService } from './whistleblowing.service';

/** Texto del acuse de recibo que recibe la persona informante (se puede cambiar al acusar). */
const ACK_TEXT =
  'Hemos recibido tu comunicación. La persona responsable del canal la revisará con confidencialidad y te responderá aquí en un plazo máximo de tres meses. ' +
  '/ We have received your report. The person in charge of the channel will review it confidentially and reply here within three months at most.';

/**
 * Canal de denuncias (Ley 2/2023). Las rutas de la persona informante son públicas y no usan la sesión: así
 * enviar o consultar una comunicación no queda ligado a ninguna cuenta. El código viaja siempre en el cuerpo.
 */
@Controller('whistleblowing')
export class WhistleblowingController {
  constructor(private readonly channel: WhistleblowingService) {}

  // ── Persona informante (sin sesión) ──

  @Public()
  @Get('channel/:orgId')
  info(@Param('orgId') orgId: string): Promise<WhistleblowingChannelDto> {
    return this.channel.channel(orgId);
  }

  @Public()
  @Post('channel/:orgId/reports')
  @Throttle({ default: { limit: strictLimit(10), ttl: 60_000 } })
  submit(@Param('orgId') orgId: string, @Body(new ZodPipe(whistleblowingReportSchema)) dto: WhistleblowingReportInput): Promise<{ code: string; reference: string }> {
    return this.channel.submit(orgId, dto);
  }

  @Public()
  @Post('lookup')
  @HttpCode(200)
  @Throttle({ default: { limit: strictLimit(30), ttl: 60_000 } })
  lookup(@Body(new ZodPipe(whistleblowingCodeSchema)) dto: { code: string }): Promise<WhistleblowingLookupDto> {
    return this.channel.lookup(dto.code);
  }

  @Public()
  @Post('lookup/messages')
  @HttpCode(204)
  @Throttle({ default: { limit: strictLimit(10), ttl: 60_000 } })
  informantMessage(@Body(new ZodPipe(whistleblowingInformantMessageSchema)) dto: { code: string; text: string }): Promise<void> {
    return this.channel.informantMessage(dto.code, dto.text);
  }

  // ── Administración: activar y designar responsables ──

  @Get('settings')
  settings(@CurrentWorkspace() ws: WorkspaceContext): Promise<WhistleblowingSettingsDto> {
    return this.channel.settings(ws);
  }

  @Put('settings')
  saveSettings(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Body(new ZodPipe(whistleblowingSettingsSchema)) dto: WhistleblowingSettingsInput): Promise<WhistleblowingSettingsDto> {
    return this.channel.saveSettings(user.id, ws, dto);
  }

  // ── Personas responsables del canal ──

  @Get('reports')
  list(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext): Promise<WhistleblowingReportSummary[]> {
    return this.channel.list(user.id, ws);
  }

  @Get('log')
  log(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext): Promise<WhistleblowingEventDto[]> {
    return this.channel.events(user.id, ws);
  }

  @Get('reports/:id')
  detail(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string): Promise<WhistleblowingReportDetail> {
    return this.channel.detail(user.id, ws, id);
  }

  @Post('reports/:id/acknowledge')
  @HttpCode(200)
  acknowledge(
    @CurrentUser() user: AuthUser,
    @CurrentWorkspace() ws: WorkspaceContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(z.object({ text: z.string().trim().min(1).max(5000).optional() }).optional())) dto: { text?: string } | undefined,
  ): Promise<WhistleblowingReportDetail> {
    return this.channel.acknowledge(user.id, ws, id, dto?.text ?? ACK_TEXT);
  }

  @Post('reports/:id/messages')
  @HttpCode(204)
  message(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(whistleblowingMessageSchema)) dto: { text: string }): Promise<void> {
    return this.channel.message(user.id, ws, id, dto.text);
  }

  @Post('reports/:id/status')
  @HttpCode(200)
  status(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(whistleblowingStatusSchema)) dto: z.infer<typeof whistleblowingStatusSchema>): Promise<WhistleblowingReportDetail> {
    return this.channel.status(user.id, ws, id, dto);
  }

  @Post('reports/:id/extend')
  @HttpCode(200)
  extend(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(whistleblowingExtendSchema)) dto: { reason: string }): Promise<WhistleblowingReportDetail> {
    return this.channel.extend(user.id, ws, id, dto.reason);
  }
}
