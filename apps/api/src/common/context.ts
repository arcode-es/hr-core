import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Role } from '@hr/shared';
import type { Request } from 'express';

export interface AuthUser {
  id: string;
}

/** Espacio activo de la petición, resuelto a partir de la cabecera X-Workspace. */
export type WorkspaceContext =
  | { kind: 'personal'; organizationId: null }
  | { kind: 'organization'; organizationId: string; role: Role; membershipId: string };

/** Clave de la API pública con la que llega la petición (si no llega con sesión). */
export interface ApiKeyContext {
  id: string;
  organizationId: string;
  membershipId: string;
  access: 'READ' | 'FULL';
}

export interface AppRequest extends Request {
  user?: AuthUser;
  workspace?: WorkspaceContext;
  apiKey?: ApiKeyContext;
}

export const IS_PUBLIC = 'isPublic';
/** Ruta accesible sin sesión. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const ROLES = 'roles';
/** Exige un espacio de organización y uno de estos roles en ella. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

export const ALLOW_READ_ONLY = 'allowReadOnly';
/**
 * Ruta que cambia datos fuera de una empresa y debe funcionar aunque no haya espacio personal:
 * lo propio de la cuenta (perfil, avisos, sesiones, aceptar una invitación).
 */
export const AllowReadOnly = () => SetMetadata(ALLOW_READ_ONLY, true);

export const ALLOW_WITHOUT_MFA = 'allowWithoutMfa';
/** Ruta disponible aunque la empresa exija el doble factor y la persona aún no lo tenga (para poder configurarlo). */
export const AllowWithoutMfa = () => SetMetadata(ALLOW_WITHOUT_MFA, true);

export const API_KEY_ALLOWED = 'apiKeyAllowed';
/** Controlador que forma parte de la API pública: acepta claves de API además de la sesión. */
export const ApiKeyAllowed = () => SetMetadata(API_KEY_ALLOWED, true);

export const NO_API_KEY = 'noApiKey';
/** Ruta de un controlador de la API pública que, aun así, solo acepta la sesión de una persona. */
export const NoApiKey = () => SetMetadata(NO_API_KEY, true);

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AppRequest>().user!,
);

export const CurrentWorkspace = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AppRequest>().workspace!,
);

export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

export const Meta = createParamDecorator((_: unknown, ctx: ExecutionContext): RequestMeta => {
  const req = ctx.switchToHttp().getRequest<AppRequest>();
  return { ip: req.ip ?? null, userAgent: req.get('user-agent')?.slice(0, 400) ?? null };
});
