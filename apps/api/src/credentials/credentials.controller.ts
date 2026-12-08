import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { createCredentialSchema, type CredentialDto, credentialQuerySchema, MAX_DOCUMENT_BYTES, type UpdateCredentialInput, updateCredentialSchema } from '@hr/shared';
import type { Response } from 'express';
import { AuthUser, CurrentUser, CurrentWorkspace, WorkspaceContext, ApiKeyAllowed } from '../common/context';
import { ZodPipe } from '../common/zod.pipe';
import { CredentialsService } from './credentials.service';

/** Formación y certificados de cada persona, con su caducidad. */
@ApiKeyAllowed()
@Controller('credentials')
export class CredentialsController {
  constructor(private readonly credentials: CredentialsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Query(new ZodPipe(credentialQuerySchema)) q: { userId?: string; history?: 'true' | 'false' }): Promise<CredentialDto[]> {
    return this.credentials.list(user.id, ws, { userId: q.userId, history: q.history === 'true' });
  }

  /** multipart/form-data: `data` con el JSON y `file` (opcional) con el justificante en PDF o imagen. */
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_DOCUMENT_BYTES, files: 1 } }))
  create(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Body('data') data: string, @UploadedFile() file?: Express.Multer.File): Promise<CredentialDto> {
    let json: unknown;
    try {
      json = JSON.parse(data);
    } catch {
      throw new BadRequestException({ code: 'VALIDATION' });
    }
    const dto = new ZodPipe(createCredentialSchema).transform(json);
    // multer entrega el nombre en latin1; se recupera el UTF-8 original (acentos, eñes).
    const upload = file ? { buffer: file.buffer, originalName: Buffer.from(file.originalname, 'latin1').toString('utf8') } : undefined;
    return this.credentials.create(user.id, ws, dto, upload);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(updateCredentialSchema)) dto: UpdateCredentialInput): Promise<CredentialDto> {
    return this.credentials.update(user.id, ws, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.credentials.remove(user.id, ws, id);
  }

  /** El justificante viaja por la API con la sesión: no hace falta exponer el almacenamiento al navegador. */
  @Get(':id/file')
  async file(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response): Promise<void> {
    const f = await this.credentials.file(user.id, ws, id);
    res
      .set({
        'Content-Type': f.mimeType,
        'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(f.fileName)}`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      .send(f.body);
  }
}
