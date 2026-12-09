import { PDFDocument } from 'pdf-lib';
import ExcelJS from 'exceljs';
import { csv, dateTime, dayLabel, esDate, hhmm, hhmmss, hm, hoursDecimal, monthLabel } from './format';
import { PdfReport } from './pdf-kit';
import type { ReportSegment, TimesheetDay, TimesheetReport } from './reports.service';
import { dayOffText, type ReportLang, type ReportText, segmentText, TEXT } from './text';

const work = (d: TimesheetDay): ReportSegment[] => d.segments.filter((s) => s.entryType === 'WORK');

/** Entrada y salida de cada tramo de trabajo: "08:00–13:00 · 14:00–17:30". */
function intervals(d: TimesheetDay, tz: string, t: ReportText): string {
  return work(d)
    .map((s) => `${hhmm(s.startTime, tz)}–${s.endTime ? hhmm(s.endTime, tz) : t.inProgress}`)
    .join(' · ');
}

/**
 * M = introducido a mano · F = fichado fuera del perímetro · S = sin posición GPS.
 * Un tramo cuya posición se borró por plazo no se marca con S: se fichó con ella.
 */
export function marks(d: TimesheetDay): string {
  const m: string[] = [];
  if (d.segments.some((s) => s.origin === 'MANUAL')) m.push('M');
  if (d.segments.some((s) => s.isWithinGeofence === false)) m.push('F');
  if (d.segments.some((s) => s.origin === 'REALTIME' && s.startLat === null && s.positionPurgedAt === null)) m.push('S');
  return m.join(' ');
}

const coords = (t: ReportText, purged: Date | null, lat: number | null, lng: number | null, accuracy: number | null): string =>
  lat === null || lng === null ? (purged ? t.positionPurged : t.noPosition) : `${lat.toFixed(6)}, ${lng.toFixed(6)}${accuracy !== null ? ` (±${Math.round(accuracy)} m)` : ''}`;

const headerFacts = (r: TimesheetReport, lang: ReportLang): [string, string][] => {
  const t = TEXT[lang];
  return [
    [t.company, r.organization?.name ?? t.personalRecord],
    [t.taxId, r.organization?.taxId ?? '—'],
    [t.employee, r.person.fullName],
    [t.idNumber, r.person.dniNie ?? '—'],
    [t.period, monthLabel(r.month, lang)],
    [t.generated, `${dateTime(r.generatedAt, r.timezone, lang)} (${r.timezone})`],
    ...(r.annual ? ([[t.annualHours, t.annualHoursValue(hm(r.annual.workedSeconds, false), r.annual.agreedHours)]] as [string, string][]) : []),
  ];
};

const footer = (r: TimesheetReport, lang: ReportLang): string =>
  TEXT[lang].footer(r.person.fullName, monthLabel(r.month, lang), dateTime(r.generatedAt, r.timezone, lang));

/** Informe oficial de registro de jornada mensual: una página, listo para firmar y archivar. */
export async function timesheetPdf(r: TimesheetReport, lang: ReportLang = 'es'): Promise<Buffer> {
  const t = TEXT[lang];
  const doc = await PdfReport.create({ title: `${t.timesheetTitle} ${r.month} - ${r.person.fullName}`, footer: footer(r, lang), imageMissing: t.imageMissing });
  await doc.brand(r.brand);
  doc.text(t.timesheetTitle, { size: 18, bold: true });
  doc.text(monthLabel(r.month, lang), { size: 11, color: undefined });
  doc.gap(6);
  doc.facts(headerFacts(r, lang));

  const rows = r.days.map((d) => [
    dayLabel(d.date, lang),
    intervals(d, r.timezone, t) || dayOffText(t, d.off),
    hm(d.breakSeconds),
    hm(d.travelSeconds),
    hm(d.ordinarySeconds),
    hm(d.overtimeSeconds),
    hm(d.nightSeconds),
    hm(d.workedSeconds),
    marks(d),
  ]);
  rows.push([
    t.total,
    '',
    hm(r.total.breakSeconds, false),
    hm(r.total.travelSeconds, false),
    hm(r.total.ordinarySeconds, false),
    hm(r.total.overtimeSeconds, false),
    hm(r.total.nightSeconds, false),
    hm(r.total.workedSeconds, false),
    '',
  ]);
  doc.table(
    [
      { header: t.day, width: 9 },
      { header: t.inOut, width: 34 },
      { header: t.breaks, width: 9, align: 'right' },
      { header: t.travelShort, width: 9, align: 'right' },
      { header: t.ordinary, width: 10, align: 'right' },
      { header: t.overtimeShort, width: 8, align: 'right' },
      { header: t.night, width: 10, align: 'right' },
      { header: t.total, width: 9, align: 'right' },
      { header: t.notes, width: 8, align: 'center' },
    ],
    rows,
    { size: 7.5, rowPad: 3.5, emphasizeLast: true, shade: (i) => [0, 6].includes(new Date(`${r.days[i]?.date}T12:00:00Z`).getUTCDay()) },
  );

  doc.text(t.timesheetLegend + (r.hasPlan ? '' : t.noPlan), { size: 7, color: undefined });
  doc.gap(4);
  doc.signatures(t.signCompany, t.signEmployee);
  doc.text(t.legal, { size: 7 });
  return doc.finish();
}

/**
 * Informe detallado: cada tramo con su hora exacta, origen, coordenadas,
 * dirección y resultado de geocerca, y las fotos de evidencia en anexo.
 * Pensado para contrastar con los registros de la empresa.
 */
export async function timesheetDetailPdf(r: TimesheetReport, photo: (key: string | null) => Promise<Buffer | null>, lang: ReportLang = 'es'): Promise<Buffer> {
  const t = TEXT[lang];
  const doc = await PdfReport.create({ title: `${t.detailTitle} ${r.month} - ${r.person.fullName}`, footer: footer(r, lang), landscape: true, imageMissing: t.imageMissing });
  await doc.brand(r.brand);
  doc.text(t.detailTitle, { size: 18, bold: true });
  doc.text(t.detailSubtitle(monthLabel(r.month, lang)), { size: 11 });
  doc.gap(6);
  doc.facts(headerFacts(r, lang), 3);

  const photos: { image: Buffer; caption: string }[] = [];
  const rows: string[][] = [];
  for (const d of r.days) {
    for (const s of d.segments) {
      const refs: string[] = [];
      for (const [key, label, at] of [
        [s.startPhotoKey, t.photoIn, s.startTime],
        [s.endPhotoKey, t.photoOut, s.endTime],
      ] as const) {
        const image = await photo(key);
        if (image && at) {
          photos.push({ image, caption: `${t.photo} ${photos.length + 1} · ${esDate(d.date)} ${hhmmss(at, r.timezone)} · ${label} · ${segmentText(t, s.entryType, s.breakKind)}` });
          refs.push(`${t.photo} ${photos.length}`);
        }
      }
      const geofence =
        s.isWithinGeofence === null ? '—' : s.isWithinGeofence ? t.inside(s.location?.name ?? '') : t.outside(String(s.geofenceDistanceMeters ?? '?'), s.location?.name ?? '');
      rows.push([
        esDate(d.date),
        segmentText(t, s.entryType, s.breakKind),
        hhmmss(s.startTime, r.timezone),
        s.endTime ? hhmmss(s.endTime, r.timezone) : t.inProgress,
        hm((((s.endTime ?? r.generatedAt).getTime() - s.startTime.getTime()) / 1000) | 0, false),
        s.origin === 'MANUAL' ? t.manual : s.syncedOffline ? t.stopwatchOffline : t.stopwatch,
        s.origin === 'MANUAL' ? '—' : `${coords(t, s.positionPurgedAt, s.startLat, s.startLng, s.startAccuracy)}\n${s.startAddress ?? ''}`.trim(),
        s.origin === 'MANUAL' || !s.endTime ? '—' : `${coords(t, s.positionPurgedAt, s.endLat, s.endLng, s.endAccuracy)}\n${s.endAddress ?? ''}`.trim(),
        geofence,
        refs.join(', '),
      ]);
    }
  }
  if (rows.length === 0) doc.text(t.noEntries, { size: 10 });
  else
    doc.table(
      [
        { header: t.date, width: 8 },
        { header: t.type, width: 10 },
        { header: t.start, width: 7 },
        { header: t.end, width: 7 },
        { header: t.duration, width: 7, align: 'right' },
        { header: t.origin, width: 9 },
        { header: t.startPosition, width: 20 },
        { header: t.endPosition, width: 20 },
        { header: t.geofence, width: 13 },
        { header: t.evidence, width: 7 },
      ],
      rows,
      { size: 7 },
    );
  doc.text(
    t.detailTotals(hm(r.total.workedSeconds, false), hm(r.total.breakSeconds, false), hm(r.total.travelSeconds, false), hm(r.total.overtimeSeconds, false), hm(r.total.nightSeconds, false)),
    { size: 9, bold: true },
  );
  doc.text(t.detailNote, { size: 7 });

  if (photos.length) {
    doc.addPage();
    doc.text(t.photosAnnex, { size: 14, bold: true });
    doc.gap(6);
    await doc.gallery(photos, 3, 300);
  }
  return doc.finish();
}

export async function timesheetXlsx(r: TimesheetReport, lang: ReportLang = 'es'): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'HR-Core';
  addTimesheetSheet(wb, r, TEXT[lang].timesheetTitle, lang);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Hoja con el registro de una persona: cabecera, un día por fila y totales. */
function addTimesheetSheet(wb: ExcelJS.Workbook, r: TimesheetReport, name: string, lang: ReportLang): void {
  const t = TEXT[lang];
  const ws = wb.addWorksheet(name);
  for (const [label, value] of headerFacts(r, lang)) ws.addRow([label, value]).getCell(1).font = { bold: true };
  ws.addRow([]);
  const head = ws.addRow([
    t.date,
    t.inOut,
    t.hoursCol(t.breaks),
    t.hoursCol(t.travel),
    t.hoursCol(t.ordinary),
    t.hoursCol(t.overtime),
    t.hoursCol(t.night),
    t.hoursCol(t.total),
    t.hoursCol(t.planned),
    t.notes,
  ]);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F1524' } }));
  for (const d of r.days) {
    ws.addRow([
      new Date(`${d.date}T00:00:00Z`),
      intervals(d, r.timezone, t) || dayOffText(t, d.off),
      hoursDecimal(d.breakSeconds),
      hoursDecimal(d.travelSeconds),
      hoursDecimal(d.ordinarySeconds),
      hoursDecimal(d.overtimeSeconds),
      hoursDecimal(d.nightSeconds),
      hoursDecimal(d.workedSeconds),
      hoursDecimal(d.plannedSeconds),
      marks(d),
    ]);
  }
  const first = head.number + 1;
  const last = head.number + r.days.length;
  const total = ws.addRow([t.total, '', ...['C', 'D', 'E', 'F', 'G', 'H', 'I'].map((c) => ({ formula: `SUM(${c}${first}:${c}${last})` }))]);
  total.font = { bold: true };
  ws.getColumn(1).numFmt = 'ddd dd/mm/yyyy';
  ws.getColumn(1).width = 16;
  ws.getColumn(2).width = 38;
  for (let c = 3; c <= 9; c++) {
    ws.getColumn(c).width = 16;
    ws.getColumn(c).numFmt = '0.00';
  }
  ws.addRow([]);
  ws.addRow([t.marksShort]);
  ws.addRow([t.legal]);
}

/** Nombre de hoja válido en Excel (31 caracteres, sin []:*?/\, sin comillas en los extremos) y distinto de los anteriores. */
function sheetName(name: string, used: Set<string>, fallback: string): string {
  // Excel tampoco admite comillas simples en los extremos ni el nombre reservado «History».
  const clean = name.replace(/[[\]:*?/\\]/g, ' ').replace(/^['\s]+|['\s]+$/g, '').slice(0, 28).replace(/['\s]+$/g, '');
  const base = !clean || clean.toLowerCase() === 'history' ? fallback : clean;
  let candidate = base;
  for (let i = 2; used.has(candidate.toLowerCase()); i++) candidate = `${base.slice(0, 26)} ${i}`;
  used.add(candidate.toLowerCase());
  return candidate;
}

/** Registro de toda la plantilla: una hoja de resumen (una fila por persona) y una hoja por persona. */
export async function teamTimesheetXlsx(reports: TimesheetReport[], month: string, organization: string, lang: ReportLang = 'es'): Promise<Buffer> {
  const t = TEXT[lang];
  const wb = new ExcelJS.Workbook();
  wb.creator = 'HR-Core';
  const summary = wb.addWorksheet(t.summary);
  summary.addRow([organization]).font = { bold: true, size: 14 };
  summary.addRow([t.timesheetOf(monthLabel(month, lang))]);
  summary.addRow([]);
  const head = summary.addRow([
    t.employee,
    t.idNumberShort,
    t.workedDays,
    t.hoursCol(t.total),
    t.hoursCol(t.ordinary),
    t.hoursCol(t.overtime),
    t.hoursCol(t.night),
    t.hoursCol(t.travel),
    t.hoursCol(t.planned),
    t.hoursCol(t.justifiedAbsence),
  ]);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F1524' } }));
  for (const r of reports) {
    summary.addRow([
      r.person.fullName,
      r.person.dniNie ?? '',
      r.days.filter((d) => d.workedSeconds > 0).length,
      hoursDecimal(r.total.workedSeconds),
      hoursDecimal(r.total.ordinarySeconds),
      hoursDecimal(r.total.overtimeSeconds),
      hoursDecimal(r.total.nightSeconds),
      hoursDecimal(r.total.travelSeconds),
      hoursDecimal(r.total.plannedSeconds),
      hoursDecimal(r.total.absenceSeconds),
    ]);
  }
  summary.getColumn(1).width = 30;
  summary.getColumn(2).width = 14;
  for (let c = 3; c <= 10; c++) {
    summary.getColumn(c).width = 16;
    if (c > 3) summary.getColumn(c).numFmt = '0.00';
  }
  summary.addRow([]);
  summary.addRow([t.legal]);
  const used = new Set([t.summary.toLowerCase()]);
  for (const r of reports) addTimesheetSheet(wb, r, sheetName(r.person.fullName, used, t.personSheet), lang);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Un solo PDF con el registro de cada persona, uno detrás de otro. */
export async function teamTimesheetPdf(reports: TimesheetReport[], lang: ReportLang = 'es'): Promise<Buffer> {
  const out = await PDFDocument.create();
  out.setTitle(`${TEXT[lang].timesheetTitle} ${reports[0]?.month ?? ''}`);
  out.setProducer('HR-Core');
  for (const r of reports) {
    const one = await PDFDocument.load(await timesheetPdf(r, lang));
    for (const page of await out.copyPages(one, one.getPageIndices())) out.addPage(page);
  }
  return Buffer.from(await out.save());
}

export function timesheetCsv(r: TimesheetReport, lang: ReportLang = 'es'): Buffer {
  const t = TEXT[lang];
  const rows: (string | number)[][] = [
    [t.company, r.organization?.name ?? t.personalRecordShort],
    [t.employee, r.person.fullName, t.idNumberShort, r.person.dniNie ?? ''],
    [t.period, monthLabel(r.month, lang)],
    [],
    [t.date, t.type, t.start, t.end, t.hours, t.origin, t.location, t.insideGeofence, t.startLat, t.startLng, t.accuracy, t.address],
  ];
  for (const d of r.days) {
    for (const s of d.segments) {
      rows.push([
        esDate(d.date),
        segmentText(t, s.entryType, s.breakKind),
        hhmmss(s.startTime, r.timezone),
        s.endTime ? hhmmss(s.endTime, r.timezone) : '',
        hoursDecimal(((s.endTime ?? r.generatedAt).getTime() - s.startTime.getTime()) / 1000),
        s.origin === 'MANUAL' ? t.manual : t.stopwatch,
        s.location?.name ?? '',
        s.isWithinGeofence === null ? '' : s.isWithinGeofence ? t.yes : t.no,
        s.startLat ?? '',
        s.startLng ?? '',
        s.startAccuracy === null ? '' : Math.round(s.startAccuracy),
        s.startAddress ?? '',
      ]);
    }
  }
  return csv(rows, lang);
}
