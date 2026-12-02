/** Lo que se saca del texto de un ticket. Lo que no se encuentra con seguridad va a null: mejor nada que algo falso. */
export interface ParsedReceipt {
  amount: number | null;
  taxAmount: number | null;
  date: string | null;
  merchantName: string | null;
  merchantTaxId: string | null;
}

/** Un ticket de gastos de empresa no pasa de aquí: lo que lo supere es una mala lectura. */
const MAX_AMOUNT = 100_000;

/** Importe con dos decimales: 12,50 · 1.089,99 · 7.45 · 1 089,99 (no 1,459 €/l, que tiene tres). */
const AMOUNT = /(?<![\d.,])(\d{1,3}(?:[.\s]\d{3})+|\d+)[.,](\d{2})(?![\d])/g;
const TOTAL_LINE = /\b(total|importe|a\s+pagar)\b/i;
const NOT_TOTAL = /\b(sub\s*total|base)\b|(?:^|[^a-z])i\.?\s?v\.?\s?a(?![a-z])/i;
const TAX_LINE = /(?:^|[^a-z])(i\.?\s?v\.?\s?a|cuota)(?![a-z])/i;
const NOT_MERCHANT = /\b(fecha|hora|ticket|factura|cif|nif|tel|telf|tlf|c\/|calle|avda|plaza|total|importe|www|http)\b/i;

/** El OCR confunde la O con el 0 dentro de los números: «1O,5O» es 10,50. */
function fixDigits(line: string): string {
  return line.replace(/[\dOo]+[.,][\dOo]{2}(?![\dOo])/g, (m) => (/\d/.test(m) ? m.replace(/[Oo]/g, '0') : m));
}

function amounts(line: string): number[] {
  const out: number[] = [];
  for (const m of fixDigits(line).matchAll(AMOUNT)) {
    const n = Number(`${m[1]!.replace(/[.\s]/g, '')}.${m[2]}`);
    if (Number.isFinite(n) && n > 0) out.push(n);
  }
  return out;
}

function findAmount(lines: string[]): number | null {
  const totals = lines.filter((l) => TOTAL_LINE.test(l) && !NOT_TOTAL.test(l)).map(amounts).filter((a) => a.length);
  const pick = totals.length ? totals[totals.length - 1]!.at(-1)! : Math.max(0, ...lines.flatMap(amounts));
  return pick > 0 && pick <= MAX_AMOUNT ? pick : null;
}

function findTax(lines: string[], total: number | null): number | null {
  for (const line of lines) {
    if (!TAX_LINE.test(line)) continue;
    const found = amounts(line).at(-1);
    if (found !== undefined && total !== null && found < total) return found;
  }
  return null;
}

function validDate(y: number, m: number, d: number, today: Date): string | null {
  if (y < 100) y += 2000;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  // Ni del futuro ni de hace más de dos años: un ticket que se sube ahora es reciente.
  if (date.getTime() > today.getTime() || today.getTime() - date.getTime() > 2 * 366 * 86_400_000) return null;
  return date.toISOString().slice(0, 10);
}

function findDate(text: string, today: Date): string | null {
  for (const m of text.matchAll(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)|(?<![\d-])(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?![\d])/g)) {
    const found = m[1] ? validDate(Number(m[1]), Number(m[2]), Number(m[3]), today) : validDate(Number(m[6]), Number(m[5]), Number(m[4]), today);
    if (found) return found;
  }
  return null;
}

const TAX_ID = [
  /(?<![A-Z0-9])([ABCDEFGHJNPQRSUVW])[\s.-]?(\d{7})[\s.-]?([0-9A-J])(?![A-Z0-9])/, // CIF
  /(?<![A-Z0-9])([XYZ])[\s.-]?(\d{7})[\s.-]?([A-Z])(?![A-Z0-9])/, // NIE
  /(?<![A-Z0-9])(\d{8})[\s.-]?([A-Z])(?![A-Z0-9])/, // NIF
];

function findTaxId(lines: string[]): string | null {
  // Primero donde pone CIF o NIF; si no, en la cabecera del ticket.
  const preferred = lines.filter((l) => /c\.?\s?i\.?\s?f|n\.?\s?i\.?\s?f/i.test(l));
  for (const line of [...preferred, ...lines.slice(0, 8)]) {
    const upper = line.toUpperCase();
    for (const re of TAX_ID) {
      const m = upper.match(re);
      if (m) return m.slice(1).join('');
    }
  }
  return null;
}

/** «BAR EL PUERTO» → «Bar El Puerto»; las siglas como S.L. se quedan como están. */
function tidyName(line: string): string {
  const name = line.replace(/\s+/g, ' ').trim();
  if (name !== name.toUpperCase()) return name;
  return name
    .split(' ')
    .map((w) => (/^([A-Z]\.)+[A-Z]?\.?$/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase()))
    .join(' ');
}

function findMerchant(lines: string[]): string | null {
  for (const line of lines.slice(0, 4)) {
    const letters = (line.match(/\p{L}/gu) ?? []).length;
    if (letters < 3 || letters / line.replace(/\s/g, '').length < 0.6 || NOT_MERCHANT.test(line) || amounts(line).length) continue;
    return tidyName(line).slice(0, 120);
  }
  return null;
}

/** Saca importe, IVA, fecha, comercio y CIF del texto que devuelve el OCR. */
export function parseReceipt(text: string, today = new Date()): ParsedReceipt {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const amount = findAmount(lines);
  return {
    amount,
    taxAmount: findTax(lines, amount),
    date: findDate(text, today),
    merchantName: findMerchant(lines),
    merchantTaxId: findTaxId(lines),
  };
}
