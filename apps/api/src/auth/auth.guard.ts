import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ApiKeysService, looksLikeApiKey } from '../api-keys/api-keys.service';
import { API_KEY_ALLOWED, AppRequest, IS_PUBLIC, NO_API_KEY } from '../common/context';

/**
 * Guard global: exige un token de acceso válido salvo en rutas @Public. Acepta también una clave de la API
 * pública (`hrc_…`), pero solo en controladores marcados con @ApiKeyAllowed y sin @NoApiKey; una clave de
 * solo lectura no puede escribir.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly apiKeys: ApiKeysService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException({ code: 'SESSION_EXPIRED' });
    if (looksLikeApiKey(token)) {
      const { userId, key } = await this.apiKeys.authenticate(token, req.ip ?? null);
      const allowed =
        this.reflector.get<boolean | undefined>(API_KEY_ALLOWED, ctx.getClass()) &&
        !this.reflector.getAllAndOverride<boolean | undefined>(NO_API_KEY, [ctx.getHandler(), ctx.getClass()]);
      if (!allowed) throw new ForbiddenException({ code: 'API_KEY_FORBIDDEN_ROUTE' });
      if (key.access === 'READ' && !['GET', 'HEAD'].includes(req.method)) throw new ForbiddenException({ code: 'API_KEY_READ_ONLY' });
      req.user = { id: userId };
      req.apiKey = key;
      return true;
    }
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string }>(token);
      req.user = { id: payload.sub };
      return true;
    } catch {
      throw new UnauthorizedException({ code: 'SESSION_EXPIRED' });
    }
  }
}
