import ExcelJS from 'exceljs';
import { csv, dateTime, esDate, money, monthLabel } from './format';
import { PdfReport } from './pdf-kit';
import type { ExpenseReport, ReportExpense } from './reports.service';
import { type ReportLang, type ReportText, TEXT } from './text';

const day = (e: ReportExpense): string => e.date.toISOString().slice(0, 10);
const category = (e: ReportExpense, t: ReportText): string => e.customCategory?.name ?? t.category_[e.category] ?? e.category;

interface Totals {
  total: number;
  toReimburse: number;
  reimbursed: number;
  companyCard: number;
  pending: number;
  rejected: number;
}

function totals(expenses: ReportExpense[]): Totals {
  const t: Totals = { total: 0, toReimburse: 0, reimbursed: 0, companyCard: 0, pending: 0, rejected: 0 };
  for (const e of expenses) {
    const amount = Number(e.amount);
    if (e.status === 'REJECTED') t.rejected += amount;
    else {
      t.total += amount;
      if (e.status === 'PENDING') t.pending += amount;
      else if (e.status === 'REIMBURSED') t.reimbursed += amount;
      else if (e.paymentMethod === 'EMPLOYEE_PAID') t.toReimburse += amount;
      else t.companyCard += amount;
    }
  }
  // Sumar importes en coma flotante arrastra decimales espurios (55,099999…).
  for (const k of Object.keys(t) as (keyof Totals)[]) t[k] = Math.round(t[k] * 100) / 100;
  return t;
}

const headerFacts = (r: ExpenseReport, lang: ReportLang): [string, string][] => {
  const t = TEXT[lang];
  return [
    [t.company, r.organization?.name ?? t.personalRecordShort],
    [t.taxId, r.organization?.taxId ?? '—'],
    [t.employee, r.person.fullName],
    [t.idNumber, r.person.dniNie ?? '—'],
    [t.period, monthLabel(r.month, lang)],
    [t.generated, `${dateTime(r.generatedAt, r.timezone, lang)} (${r.timezone})`],
  ];
};

/** Liquidación de gastos y dietas del mes, con los tickets en anexo. */
export async function expensesPdf(r: ExpenseReport, photo: (key: string | null) => Promise<Buffer | null>, lang: ReportLang = 'es'): Promise<Buffer> {
  const t = TEXT[lang];
  const doc = await PdfReport.create({
    title: `${t.expensesDocTitle} ${r.month} - ${r.person.fullName}`,
    footer: t.footer(r.person.fullName, monthLabel(r.month, lang), dateTime(r.generatedAt, r.timezone, lang)),
    imageMissing: t.imageMissing,
  });
  await doc.brand(r.brand);
  doc.text(t.expensesTitle, { size: 18, bold: true });
  doc.text(monthLabel(r.month, lang), { size: 11 });
  doc.gap(6);
  doc.facts(headerFacts(r, lang));

  const m = (n: number): string => money(n, r.currency, lang);
  const sum = totals(r.expenses);
  const receipts: { image: Buffer; caption: string }[] = [];
  const rows: string[][] = [];
  for (const [i, e] of r.expenses.entries()) {
    const image = await photo(e.receiptPhotoKey);
    if (image) receipts.push({ image, caption: `${t.receipt} ${i + 1} · ${esDate(day(e))} · ${e.merchantName ?? category(e, t)} · ${m(Number(e.amount))}` });
    rows.push([
      String(i + 1),
      esDate(day(e)),
      category(e, t) + (e.distanceKm ? ` (${Number(e.distanceKm)} km)` : ''),
      [e.merchantName, e.location?.name, e.notes].filter(Boolean).join(' · '),
      t.payment_[e.paymentMethod] ?? '',
      (t.status_[e.status] ?? '') + (e.status === 'REJECTED' && e.rejectionReason ? `: ${e.rejectionReason}` : ''),
      e.taxAmount === null ? '' : m(Number(e.taxAmount)),
      m(Number(e.amount)),
      image ? t.yes : e.receiptPhotoKey ? t.notAvailable : '—',
    ]);
  }
  if (rows.length === 0) doc.text(t.noExpenses, { size: 10 });
  else
    doc.table(
      [
        { header: t.number, width: 4, align: 'right' },
        { header: t.date, width: 10 },
        { header: t.category, width: 18 },
        { header: t.merchantProjectNotes, width: 25 },
        { header: t.payment, width: 11 },
        { header: t.status, width: 13 },
        { header: t.tax, width: 8, align: 'right' },
        { header: t.amount, width: 10, align: 'right' },
        { header: t.receipt, width: 6, align: 'center' },
      ],
      rows,
      { size: 7.5 },
    );

  doc.table(
    [
      { header: t.summary, width: 70 },
      { header: t.amount, width: 30, align: 'right' },
    ],
    [
      [t.sumToReimburseLong, m(sum.toReimburse)],
      [t.sumReimbursed, m(sum.reimbursed)],
      [t.sumCompanyCardLong, m(sum.companyCard)],
      [t.sumPending, m(sum.pending)],
      [t.sumRejectedLong, m(sum.rejected)],
      [t.sumTotalLong, m(sum.total)],
    ],
    { size: 8.5, emphasizeLast: true },
  );
  doc.signatures(t.signCompanyExpenses, t.signEmployeeExpenses);

  if (receipts.length) {
    doc.addPage();
    doc.text(t.receiptsAnnex, { size: 14, bold: true });
    doc.gap(6);
    await doc.gallery(receipts, 2, 340);
  }
  return doc.finish();
}

const row = (e: ReportExpense, i: number, t: ReportText): (string | number)[] => [
  i + 1,
  esDate(day(e)),
  category(e, t),
  e.merchantName ?? '',
  e.merchantTaxId ?? '',
  e.location?.name ?? '',
  t.payment_[e.paymentMethod] ?? '',
  t.status_[e.status] ?? '',
  e.rejectionReason ?? '',
  e.distanceKm === null ? '' : Number(e.distanceKm),
  e.taxAmount === null ? '' : Number(e.taxAmount),
  Number(e.amount),
  e.currency,
  e.receiptPhotoKey ? t.yes : t.no,
  e.notes ?? '',
];

export async function expensesXlsx(r: ExpenseReport, lang: ReportLang = 'es'): Promise<Buffer> {
  const t = TEXT[lang];
  const wb = new ExcelJS.Workbook();
  wb.creator = 'HR-Core';
  const ws = wb.addWorksheet(t.expensesSheet);
  for (const [label, value] of headerFacts(r, lang)) ws.addRow([label, value]).getCell(1).font = { bold: true };
  ws.addRow([]);
  const head = ws.addRow(t.expenseHead);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F1524' } }));
  r.expenses.forEach((e, i) => ws.addRow(row(e, i, t)));
  const sum = totals(r.expenses);
  ws.addRow([]);
  for (const [label, value] of [
    [t.sumToReimburse, sum.toReimburse],
    [t.sumReimbursed, sum.reimbursed],
    [t.sumCompanyCard, sum.companyCard],
    [t.sumPending, sum.pending],
    [t.sumRejected, sum.rejected],
    [t.sumTotal, sum.total],
  ] as const) {
    const added = ws.addRow([label, '', '', '', '', '', '', '', '', '', '', value]);
    added.font = { bold: true };
  }
  [6, 12, 20, 26, 14, 24, 16, 13, 28, 8, 10, 12, 9, 14, 40].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  ws.getColumn(11).numFmt = '#,##0.00';
  ws.getColumn(12).numFmt = '#,##0.00';
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function expensesCsv(r: ExpenseReport, lang: ReportLang = 'es'): Buffer {
  const t = TEXT[lang];
  return csv([[t.employee, r.person.fullName, t.period, monthLabel(r.month, lang)], [], t.expenseHead, ...r.expenses.map((e, i) => row(e, i, t))], lang);
}
