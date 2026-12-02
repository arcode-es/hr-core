import type { ReportLang } from './text';

/** Configuración regional de cada idioma: inglés británico (fechas día/mes/año, como en España). */
const LOCALE: Record<ReportLang, string> = { es: 'es-ES', en: 'en-GB' };

const cache = new Map<string, Intl.DateTimeFormat>();

function fmt(lang: ReportLang, tz: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = lang + tz + JSON.stringify(options);
  let f = cache.get(key);
  if (!f) cache.set(key, (f = new Intl.DateTimeFormat(LOCALE[lang], { timeZone: tz, ...options })));
  return f;
}

export const hhmm = (d: Date, tz: string): string => fmt('es', tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
export const hhmmss = (d: Date, tz: string): string => fmt('es', tz, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(d);
export const dateTime = (d: Date, tz: string, lang: ReportLang = 'es'): string =>
  fmt(lang, tz, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);

/** "2026-11-10" → "mar 10" / "Tue 10". */
export function dayLabel(date: string, lang: ReportLang = 'es'): string {
  const d = new Date(`${date}T12:00:00Z`);
  const weekday = new Intl.DateTimeFormat(LOCALE[lang], { weekday: 'short', timeZone: 'UTC' }).format(d).replace('.', '');
  return `${weekday} ${d.getUTCDate()}`;
}

/** "2026-11" → "noviembre de 2026" / "November 2026". */
export const monthLabel = (month: string, lang: ReportLang = 'es'): string =>
  new Intl.DateTimeFormat(LOCALE[lang], { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-15T12:00:00Z`));

/** "2026-03-02" → "02/03/2026" (igual en los dos idiomas). */
export const esDate = (date: string): string => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;

/** 27000 → "7:30". Vacío si es cero, para que la tabla respire. */
export function hm(seconds: number, blankZero = true): string {
  if (seconds <= 0) return blankZero ? '' : '0:00';
  const m = Math.round(seconds / 60);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}

/** Horas decimales para hojas de cálculo. */
export const hoursDecimal = (seconds: number): number => Math.round((seconds / 3600) * 100) / 100;

export const money = (n: number, currency: string, lang: ReportLang = 'es'): string => new Intl.NumberFormat(LOCALE[lang], { style: 'currency', currency }).format(n);

/**
 * CSV con BOM. En español, «;» y coma decimal (lo que abre bien un Excel en español);
 * en inglés, «,» y punto decimal.
 */
export function csv(rows: (string | number)[][], lang: ReportLang = 'es'): Buffer {
  const sep = lang === 'en' ? ',' : ';';
  const cell = (v: string | number): string => {
    const s = typeof v === 'number' ? (lang === 'en' ? String(v) : String(v).replace('.', ',')) : v;
    // Neutraliza fórmulas: una celda que empieza por = + - @ no debe ejecutarse al abrir el archivo.
    const safe = /^[=+\-@\t\r]/.test(s) && typeof v !== 'number' ? `'${s}` : s;
    return safe.includes(sep) || /["\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return Buffer.from('﻿' + rows.map((r) => r.map(cell).join(sep)).join('\r\n') + '\r\n', 'utf8');
}
