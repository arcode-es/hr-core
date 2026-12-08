import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { createHash } from 'node:crypto';
import { apiKeyPrefix } from '../api-keys/api-keys.service';

const keyOf = (req: { headers?: Record<string, unknown> }): string | null => {
  const auth = req.headers?.authorization;
  if (typeof auth !== 'string' || !auth.startsWith('Bearer ')) return null;
  return apiKeyPrefix(auth.slice(7));
};

/**
 * Límite de peticiones. Con sesión, por IP y ruta (lo de siempre). Con una clave de la API, por clave y para todas
 * las rutas juntas: así no se reparte el cupo de una empresa con otras detrás de la misma IP.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, any>): Promise<string> {
    const prefix = keyOf(req);
    return prefix ? `apikey:${prefix}` : super.getTracker(req);
  }

  protected override generateKey(context: ExecutionContext, suffix: string, name: string): string {
    if (suffix.startsWith('apikey:')) return createHash('sha256').update(`${name}-${suffix}`).digest('hex');
    return super.generateKey(context, suffix, name);
  }
}

/** Para el límite configurable: ¿llega la petición con una clave de la API? */
export const isApiKeyRequest = (ctx: ExecutionContext): boolean => keyOf(ctx.switchToHttp().getRequest()) !== null;
