import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { type ApiKeyDto, type CreateApiKeyInput, type CreatedApiKeyDto, createApiKeySchema } from '@hr/shared';
import { AuthUser, CurrentUser, CurrentWorkspace, Roles, WorkspaceContext } from '../common/context';
import { ZodPipe } from '../common/zod.pipe';
import { ApiKeysService } from './api-keys.service';

type OrgWorkspace = Extract<WorkspaceContext, { kind: 'organization' }>;

/** Claves de la API pública de la empresa: solo administración, y siempre con sesión (una clave no crea claves). */
@Controller('api-keys')
@Roles('ADMIN')
export class ApiKeysController {
  constructor(private readonly keys: ApiKeysService) {}

  @Get()
  list(@CurrentWorkspace() ws: OrgWorkspace): Promise<ApiKeyDto[]> {
    return this.keys.list(ws.organizationId);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: OrgWorkspace, @Body(new ZodPipe(createApiKeySchema)) dto: CreateApiKeyInput): Promise<CreatedApiKeyDto> {
    return this.keys.create(user.id, ws.organizationId, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  revoke(@CurrentWorkspace() ws: OrgWorkspace, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.keys.revoke(ws.organizationId, id);
  }
}
