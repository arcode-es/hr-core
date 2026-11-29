/** Utilidades mínimas para escribir iCalendar (RFC 5545) sin dependencias. */

/** Escapa un valor de texto: barra invertida, coma, punto y coma y saltos de línea. */
export const icsEscape = (s: string): string => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Pliega una línea en trozos de 75 octetos como máximo, sin partir un carácter UTF-8. */
export function foldLine(line: string): string {
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = Buffer.byteLength(ch, 'utf8');
    // La primera línea admite 75 octetos; las siguientes empiezan con un espacio, así que 74.
    const limit = parts.length === 0 ? 75 : 74;
    if (bytes + size > limit) {
      parts.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

/** 2026-11-30T07:00:00.000Z → 20261130T070000Z */
export const icsDateTime = (d: Date): string => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** 2026-11-30 → 20261130 */
export const icsDate = (date: string): string => date.replace(/-/g, '');

export interface IcsEvent {
  uid: string;
  stamp: Date;
  summary: string;
  description?: string;
  location?: string;
  status: 'CONFIRMED' | 'TENTATIVE';
  /** Con hora (instantes) o de día completo (fechas, el final es el día siguiente al último). */
  when: { start: Date; end: Date } | { startDate: string; endDateExclusive: string };
}

export function icsCalendar(name: string, events: IcsEvent[]): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HR-Core//Calendario//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsEscape(name)}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${icsDateTime(e.stamp)}`);
    if ('start' in e.when) lines.push(`DTSTART:${icsDateTime(e.when.start)}`, `DTEND:${icsDateTime(e.when.end)}`);
    else lines.push(`DTSTART;VALUE=DATE:${icsDate(e.when.startDate)}`, `DTEND;VALUE=DATE:${icsDate(e.when.endDateExclusive)}`, 'TRANSP:TRANSPARENT');
    lines.push(`SUMMARY:${icsEscape(e.summary)}`);
    if (e.description) lines.push(`DESCRIPTION:${icsEscape(e.description)}`);
    if (e.location) lines.push(`LOCATION:${icsEscape(e.location)}`);
    lines.push(`STATUS:${e.status}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
