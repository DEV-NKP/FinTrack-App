import * as XLSX from 'xlsx';
import { Doc, DocCell, DocTable } from './statements';

/**
 * Builds an Excel workbook (.xlsx) from a `Doc`: one sheet for the summary, one per table section, plus any extra sheets (for
 * example every transaction). Money and percentages get number formats; totals are real SUM formulas so Excel keeps them live.
 */
const MONEY_FMT = '#,##0.00';
const PCT_FMT = '0.0%';

/** Excel sheet names: max 31 characters, none of : \ / ? * [ ] */
const sheetName = (s: string, used: Set<string>): string => {
  let base =
    s
      .replace(/[:\\/?*[\]]/g, ' ')
      .trim()
      .slice(0, 28) || 'Sheet';
  let name = base;
  for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base.slice(0, 26)} ${i}`;
  used.add(name.toLowerCase());
  return name;
};

const colLetter = (i: number): string => {
  let s = '';
  for (let n = i; n >= 0; n = Math.floor(n / 26) - 1) s = String.fromCharCode(65 + (n % 26)) + s;
  return s;
};

function tableToSheet(t: DocTable): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = {};
  const put = (r: number, c: number, v: DocCell, fmt?: string, formula?: string) => {
    if (v === null && !formula) return;
    const cell: XLSX.CellObject = typeof v === 'number' ? { t: 'n', v } : { t: 's', v: String(v ?? '') };
    if (formula) cell.f = formula;
    if (fmt && (typeof v === 'number' || formula)) cell.z = fmt;
    ws[XLSX.utils.encode_cell({ r, c })] = cell;
  };
  t.head.forEach((h, c) => put(0, c, h));
  t.rows.forEach((row, r) =>
    t.head.forEach((_, c) =>
      put(
        r + 1,
        c,
        row[c] ?? null,
        t.moneyCols?.includes(c) ? MONEY_FMT : t.pctCols?.includes(c) ? PCT_FMT : undefined,
      ),
    ),
  );
  let last = t.rows.length;
  if (t.totalCols?.length && t.rows.length) {
    put(last + 1, 0, 'Total');
    for (const c of t.totalCols) {
      const sum = t.rows.reduce((s, row) => s + (typeof row[c] === 'number' ? (row[c] as number) : 0), 0);
      put(last + 1, c, sum, MONEY_FMT, `SUM(${colLetter(c)}2:${colLetter(c)}${t.rows.length + 1})`);
    }
    last += 1;
  }
  ws['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: last, c: Math.max(0, t.head.length - 1) },
  });
  ws['!cols'] = t.head.map((h, c) => ({
    wch: Math.min(
      48,
      Math.max(h.length + 2, ...t.rows.slice(0, 200).map((r) => String(r[c] ?? '').length + 2), 10),
    ),
  }));
  return ws;
}

/** The workbook as base64 text (also used by the tests). */
export function docToWorkbook(doc: Doc): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const used = new Set<string>();

  // Sheet 1: every "facts" block and the section headings, so the first tab reads like the first page of the PDF.
  const summary: DocCell[][] = [[doc.title], [doc.subtitle], []];
  for (const s of doc.sections) {
    if (!s.facts && !s.note) continue;
    summary.push([s.heading]);
    if (s.note) summary.push([s.note]);
    for (const x of s.facts ?? []) summary.push([x.label, x.value]);
    summary.push([]);
  }
  summary.push([doc.footer]);
  const ws = XLSX.utils.aoa_to_sheet(summary);
  // Number formats for the value column.
  let r = 3;
  for (const s of doc.sections) {
    if (!s.facts && !s.note) continue;
    r += 1 + (s.note ? 1 : 0);
    for (const x of s.facts ?? []) {
      const c = ws[XLSX.utils.encode_cell({ r, c: 1 })];
      if (c && typeof x.value === 'number') c.z = x.pct ? PCT_FMT : x.money ? MONEY_FMT : '0';
      r += 1;
    }
    r += 1;
  }
  ws['!cols'] = [{ wch: 42 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, ws, sheetName('Summary', used));

  for (const s of doc.sections)
    if (s.table) XLSX.utils.book_append_sheet(wb, tableToSheet(s.table), sheetName(s.heading, used));
  for (const x of doc.sheets ?? [])
    XLSX.utils.book_append_sheet(wb, tableToSheet(x.table), sheetName(x.name, used));
  return wb;
}

export const docToBase64 = (doc: Doc): string =>
  XLSX.write(docToWorkbook(doc), { bookType: 'xlsx', type: 'base64' }) as string;
