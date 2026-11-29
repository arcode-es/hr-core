import type { PayrollColumn, SiteCostReport } from '@hr/shared';
import ExcelJS from 'exceljs';
import { csv, hoursDecimal, monthLabel } from './format';
import type { PayrollRow } from './management.service';
import { type ReportLang, TEXT } from './text';

const TEXT_COLUMNS: PayrollColumn[] = ['dni', 'name', 'department', 'jobTitle'];

export async function payrollXlsx(p: { organization: string; month: string; columns: PayrollColumn[]; rows: PayrollRow[] }, lang: ReportLang = 'es'): Promise<Buffer> {
  const t = TEXT[lang];
  const wb = new ExcelJS.Workbook();
  wb.creator = 'HR-Core';
  const ws = wb.addWorksheet(t.payrollSheet);
  ws.addRow([p.organization]).font = { bold: true, size: 14 };
  ws.addRow([t.payrollOf(monthLabel(p.month, lang))]);
  ws.addRow([]);
  const head = ws.addRow(p.columns.map((c) => t.payroll_[c]));
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F1524' } }));
  for (const r of p.rows) ws.addRow(p.columns.map((c) => r[c]));
  p.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = c === 'name' ? 30 : TEXT_COLUMNS.includes(c) ? 18 : 14;
    if (!TEXT_COLUMNS.includes(c)) col.numFmt = c.endsWith('Days') || c === 'lateCount' ? '0.##' : '0.00';
  });
  ws.views = [{ state: 'frozen', ySplit: 4 }];
  ws.addRow([]);
  ws.addRow([t.payrollNote]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** CSV con protección contra fórmulas: «;» en español (Excel en español), «,» en inglés. */
export function payrollCsv(p: { columns: PayrollColumn[]; rows: PayrollRow[] }, lang: ReportLang = 'es'): Buffer {
  const t = TEXT[lang];
  return csv([p.columns.map((c) => t.payroll_[c]), ...p.rows.map((r) => p.columns.map((c) => r[c]))], lang);
}

export async function sitesXlsx(r: SiteCostReport, organization: string, lang: ReportLang = 'es'): Promise<Buffer> {
  const t = TEXT[lang];
  const wb = new ExcelJS.Workbook();
  wb.creator = 'HR-Core';
  const ws = wb.addWorksheet(t.sitesSheet);
  ws.addRow([organization]).font = { bold: true, size: 14 };
  ws.addRow([t.sitesOf(monthLabel(r.month, lang))]);
  ws.addRow([]);
  const cats = [...new Set(r.rows.flatMap((x) => Object.keys(x.expenses)))].sort();
  const head = ws.addRow([
    t.location,
    t.hours,
    t.people,
    t.laborCost(r.currency),
    ...cats.map((c) => t.inCurrency(t.category_[c] ?? c, r.currency)),
    t.inCurrency(t.expensesTotal, r.currency),
    t.inCurrency(t.total, r.currency),
  ]);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F1524' } }));
  for (const x of r.rows) {
    ws.addRow([
      x.location?.name ?? t.noLocation,
      hoursDecimal(x.workedSeconds),
      x.people,
      x.laborCost,
      ...cats.map((c) => x.expenses[c as keyof typeof x.expenses] ?? 0),
      x.expensesTotal,
      Math.round((x.laborCost + x.expensesTotal) * 100) / 100,
    ]);
  }
  const total = ws.addRow([t.total, hoursDecimal(r.total.workedSeconds), '', r.total.laborCost, ...cats.map(() => ''), r.total.expensesTotal, Math.round((r.total.laborCost + r.total.expensesTotal) * 100) / 100]);
  total.font = { bold: true };
  ws.getColumn(1).width = 32;
  for (let c = 2; c <= 6 + cats.length; c++) {
    ws.getColumn(c).width = 18;
    ws.getColumn(c).numFmt = c === 3 ? '0' : '#,##0.00';
  }
  if (r.missingRates.length) {
    ws.addRow([]);
    ws.addRow([t.missingRates(r.missingRates.map((p) => p.fullName).join(', '))]);
  }
  ws.addRow([]);
  ws.addRow([t.sitesNote]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
