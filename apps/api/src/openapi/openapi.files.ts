import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Raíz del repositorio (desde src/openapi o dist/openapi). */
const ROOT = resolve(__dirname, '../../../..');

/** Copias del documento OpenAPI que publica la web de documentación. */
export const OPENAPI_DOC_FILES = ['docs/es/openapi.json', 'docs/en/openapi.json'].map((f) => resolve(ROOT, f));

/** Versión de HR-Core del repositorio, para las copias de la documentación. */
export const repoVersion = (): string => (JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')) as { version: string }).version;

export const serialize = (doc: object): string => `${JSON.stringify(doc, null, 2)}\n`;
