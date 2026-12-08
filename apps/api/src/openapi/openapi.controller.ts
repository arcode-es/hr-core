import { Controller, Get } from '@nestjs/common';
import { Public } from '../common/context';
import { OpenApiService } from './openapi.service';

const VERSION = process.env.APP_VERSION || process.env.npm_package_version || 'dev';

/** Documento OpenAPI de la API pública (público: describe rutas, no datos). */
@Controller()
export class OpenApiController {
  constructor(private readonly openapi: OpenApiService) {}

  @Public()
  @Get('openapi.json')
  document(): Record<string, unknown> {
    return this.openapi.document(VERSION);
  }
}
