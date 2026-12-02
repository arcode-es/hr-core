/**
 * Idioma de los manuales: MANUAL_LANG=en para la edición en inglés (español por defecto).
 *
 * `t()` traduce los textos de la interfaz que usan las capturas para encontrar botones y campos. Los saca de
 * los mismos archivos de idioma de la app (apps/web/src/i18n), así que no hay que mantener otra lista. Lo que
 * no está en ellos (nombres y datos ficticios de la demo) se queda igual.
 */
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const LANG = process.env.MANUAL_LANG === 'en' ? 'en' : 'es';

const i18n = join(dirname(fileURLToPath(import.meta.url)), '../../apps/web/src/i18n');
const { es } = await import(pathToFileURL(join(i18n, 'es.ts')).href);
const { en } = await import(pathToFileURL(join(i18n, 'en.ts')).href);

const exact = new Map();
const templates = [];
(function walk(a, b) {
  for (const key of Object.keys(a)) {
    if (typeof a[key] === 'string') {
      if (typeof b?.[key] !== 'string') continue;
      if (a[key].includes('{{')) {
        const names = [];
        const source = a[key].replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{\\\{(\w+)\\\}\\\}/g, (_, n) => (names.push(n), '(.+?)'));
        templates.push({ re: new RegExp(`^${source}$`), names, en: b[key], fixed: a[key].replace(/\{\{\w+\}\}/g, '').length });
      } else if (!exact.has(a[key])) exact.set(a[key], b[key]);
    } else walk(a[key], b?.[key]);
  }
})(es, en);
// Antes las plantillas con más texto fijo: «Enviado a {{n}} persona» gana a «{{n}} persona».
templates.sort((x, y) => y.fixed - x.fixed);

/** Patrones de las capturas que no son un texto exacto de la app. */
const PATTERNS_EN = {
  '/DNI\\/NIE \\w+/': /ID \w+/,
  '/Estás en /': /You're at /,
  '/Sin conexión/': /offline|Offline/,
  '/Comida/': /Meal/,
  '/Nota de relevo/': /Handover note/,
  '/^mar, 10 nov|^lun, 9 nov/': /^Tue, Nov 10|^Mon, Nov 9|^Tue, 10 Nov|^Mon, 9 Nov/,
  '/Libre/': /Off/,
  '/Importe total/': /Total amount/,
  '/^Avisos/': /^Notifications/,
  '/Pendientes/': /Pending/,
  '/Por aprobar/': /To approve/,
  '/Responsables de/': /Managers of/,
  '/Proponer un cambio del turno/': /Propose a swap for the/,
};

/** Textos que la app traduce de dos formas según la pantalla: aquí, la de la pantalla que se captura. */
const EXACT_EN = {
  'Importar plantilla': 'Import staff',
};

/** El texto (o patrón) de la interfaz en el idioma de los manuales. */
export function t(text) {
  if (LANG === 'es') return text;
  if (text instanceof RegExp) return PATTERNS_EN[String(text)] ?? text;
  if (EXACT_EN[text]) return EXACT_EN[text];
  if (exact.has(text)) return exact.get(text);
  for (const { re, names, en: target } of templates) {
    const m = re.exec(text);
    if (m) return names.reduce((out, n, i) => out.replace(`{{${n}}}`, m[i + 1]), target);
  }
  return text;
}
