import { Injectable, RequestMethod } from '@nestjs/common';
import { HTTP_CODE_METADATA, METHOD_METADATA, PATH_METADATA, ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum';
import { DiscoveryService, MetadataScanner } from '@nestjs/core';
import type { Role } from '@hr/shared';
import type { ZodTypeAny } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { API_KEY_ALLOWED, IS_PUBLIC, NO_API_KEY, ROLES } from '../common/context';
import { ZodPipe } from '../common/zod.pipe';

type Json = Record<string, unknown>;
interface RouteArg {
  index: number;
  data?: unknown;
  pipes?: unknown[];
}

const VERBS: Partial<Record<RequestMethod, string>> = {
  [RequestMethod.GET]: 'get',
  [RequestMethod.POST]: 'post',
  [RequestMethod.PUT]: 'put',
  [RequestMethod.PATCH]: 'patch',
  [RequestMethod.DELETE]: 'delete',
};

const ERRORS: Record<string, string> = {
  '400': 'Datos no válidos (`code: VALIDATION`, con `issues`). / Invalid data.',
  '401': 'Clave no válida, revocada, caducada o de alguien que ya no administra la empresa (`API_KEY_INVALID`). / Invalid key.',
  '403': 'Ruta fuera de la API (`API_KEY_FORBIDDEN_ROUTE`), escritura con clave de lectura (`API_KEY_READ_ONLY`) u otra regla. / Forbidden.',
  '404': 'No existe o no es de esta empresa. / Not found.',
  '429': 'Demasiadas peticiones con esta clave en el último minuto. / Too many requests.',
};

const schemaOf = (pipes: unknown[] | undefined): ZodTypeAny | null => {
  const pipe = pipes?.find((p): p is ZodPipe<ZodTypeAny> => p instanceof ZodPipe);
  return pipe ? pipe.schema : null;
};

const jsonSchema = (schema: ZodTypeAny): Json => {
  // El tipo de zodToJsonSchema es demasiado profundo para TypeScript con esquemas grandes: se llama sin tipos.
  const convert = zodToJsonSchema as unknown as (s: unknown, o: object) => Json;
  const { $schema: _ignored, ...rest } = convert(schema, { $refStrategy: 'none', target: 'jsonSchema7' });
  return rest;
};

const joinPath = (...parts: string[]): string =>
  '/' +
  parts
    .flatMap((p) => p.split('/'))
    .filter(Boolean)
    .map((seg) => (seg.startsWith(':') ? `{${seg.slice(1)}}` : seg))
    .join('/');

/**
 * Documento OpenAPI de la API pública, sacado de las propias rutas: los controladores con @ApiKeyAllowed, sin las
 * rutas públicas, las marcadas con @NoApiKey y las que administración no puede usar. Los cuerpos y las consultas
 * salen de los esquemas zod de ZodPipe. Las respuestas aún no llevan esquema.
 */
@Injectable()
export class OpenApiService {
  constructor(
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
  ) {}

  document(version: string): Json {
    const paths: Record<string, Record<string, Json>> = {};
    const tags = new Set<string>();
    for (const wrapper of this.discovery.getControllers()) {
      const controller = wrapper.metatype as (new (...args: never[]) => object) | undefined;
      if (!controller || !Reflect.getMetadata(API_KEY_ALLOWED, controller)) continue;
      const tag = controller.name.replace(/Controller$/, '');
      const base = [Reflect.getMetadata(PATH_METADATA, controller) as string | string[] | undefined].flat()[0] ?? '';
      const classRoles = Reflect.getMetadata(ROLES, controller) as Role[] | undefined;

      for (const name of this.scanner.getAllMethodNames(controller.prototype)) {
        const handler = (controller.prototype as Record<string, unknown>)[name] as object;
        const verb = VERBS[Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod];
        const sub = Reflect.getMetadata(PATH_METADATA, handler) as string | string[] | undefined;
        if (!verb || sub === undefined) continue;
        if (Reflect.getMetadata(IS_PUBLIC, handler) || Reflect.getMetadata(NO_API_KEY, handler)) continue;
        const roles = (Reflect.getMetadata(ROLES, handler) as Role[] | undefined) ?? classRoles;
        if (roles?.length && !roles.includes('ADMIN')) continue;

        const path = joinPath(base, [sub].flat()[0] ?? '');
        const args = Object.entries((Reflect.getMetadata(ROUTE_ARGS_METADATA, controller, name) ?? {}) as Record<string, RouteArg>);
        const ofType = (t: RouteParamtypes) => args.filter(([k]) => k.split(':')[0] === String(t)).map(([, v]) => v);

        const parameters: Json[] = [...path.matchAll(/\{(\w+)\}/g)].map((m) => ({ name: m[1], in: 'path', required: true, schema: { type: 'string' } }));
        for (const q of ofType(RouteParamtypes.QUERY)) {
          const schema = schemaOf(q.pipes);
          if (!schema) continue;
          const js = jsonSchema(schema);
          const required = new Set((js.required as string[] | undefined) ?? []);
          for (const [prop, s] of Object.entries((js.properties as Record<string, Json> | undefined) ?? {})) {
            parameters.push({ name: prop, in: 'query', required: required.has(prop), schema: s });
          }
        }

        const op: Json = { operationId: `${tag}_${name}`, tags: [tag] };
        if (parameters.length) op.parameters = parameters;
        const body = ofType(RouteParamtypes.BODY);
        const files = ofType(RouteParamtypes.FILE).length + ofType(RouteParamtypes.FILES).length;
        const bodySchema = body.map((b) => schemaOf(b.pipes)).find(Boolean);
        if (files) {
          op.requestBody = {
            required: true,
            content: { 'multipart/form-data': { schema: { type: 'object', properties: { data: { type: 'string', description: 'JSON' }, file: { type: 'string', format: 'binary' } } } } },
          };
        } else if (bodySchema) {
          op.requestBody = { required: true, content: { 'application/json': { schema: jsonSchema(bodySchema) } } };
        }
        const status = String((Reflect.getMetadata(HTTP_CODE_METADATA, handler) as number | undefined) ?? (verb === 'post' ? 201 : 200));
        op.responses = {
          [status]: { description: status === '204' ? 'Hecho, sin contenido. / Done.' : 'OK' },
          ...Object.fromEntries(Object.keys(ERRORS).map((code) => [code, { $ref: `#/components/responses/E${code}` }])),
        };
        tags.add(tag);
        (paths[path] ??= {})[verb] = op;
      }
    }

    const sorted = Object.fromEntries(Object.keys(paths).sort().map((p) => [p, Object.fromEntries(Object.entries(paths[p]!).sort(([a], [b]) => a.localeCompare(b)))]));
    return {
      openapi: '3.1.0',
      info: {
        title: 'HR-Core API',
        version,
        description:
          'API pública de HR-Core. Autenticación: `Authorization: Bearer hrc_…` con una clave creada en Empresa → API. ' +
          'La clave fija la empresa y actúa como administración. / HR-Core public API. Authenticate with an API key created in Company → API.',
        license: { name: 'AGPL-3.0-only', identifier: 'AGPL-3.0-only' },
      },
      servers: [{ url: '/api/v1' }],
      security: [{ apiKey: [] }],
      tags: [...tags].sort().map((name) => ({ name })),
      paths: sorted,
      components: {
        securitySchemes: { apiKey: { type: 'http', scheme: 'bearer', bearerFormat: 'hrc_<prefijo>_<secreto>' } },
        responses: Object.fromEntries(
          Object.entries(ERRORS).map(([code, description]) => [
            `E${code}`,
            { description, content: { 'application/json': { schema: { type: 'object', properties: { code: { type: 'string' } } } } } },
          ]),
        ),
      },
    };
  }
}
