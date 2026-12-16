import { Doc, DocCell, DocTable } from '@/domain/statements';
import { FormatPrefs, money } from '@/lib/format';

/** Turns a `Doc` (tax report, Zakat report, period report) into one printable HTML page for expo-print. No scripts, no network. */
const esc = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function statementHtml(doc: Doc, fmt: FormatPrefs): string {
  const f = { ...fmt, hideAmounts: false };
  const m = (n: number) => money(n, { ...f, decimals: 0 });
  const cell = (v: DocCell, kind: 'money' | 'pct' | 'text'): string => {
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'number')
      return kind === 'money' ? m(v) : kind === 'pct' ? `${(v * 100).toFixed(1)}%` : String(v);
    return esc(v);
  };

  const table = (t: DocTable): string => {
    const money = new Set(t.moneyCols ?? []);
    const pct = new Set(t.pctCols ?? []);
    const kind = (i: number) => (money.has(i) ? 'money' : pct.has(i) ? 'pct' : 'text');
    const right = (i: number) => (money.has(i) || pct.has(i) ? ' class="r"' : '');
    const total = t.totalCols?.length
      ? `<tr class="tot">${t.head
          .map((_, i) =>
            i === 0
              ? '<td>Total</td>'
              : t.totalCols!.includes(i)
                ? `<td class="r">${m(t.rows.reduce((s, r) => s + (typeof r[i] === 'number' ? (r[i] as number) : 0), 0))}</td>`
                : '<td></td>',
          )
          .join('')}</tr>`
      : '';
    return `<table><tr>${t.head.map((h, i) => `<th${right(i)}>${esc(h)}</th>`).join('')}</tr>${t.rows
      .map(
        (r) =>
          `<tr>${t.head.map((_, i) => `<td${right(i)}>${cell(r[i] ?? null, kind(i))}</td>`).join('')}</tr>`,
      )
      .join('')}${total}</table>`;
  };

  const facts = (list: NonNullable<Doc['sections'][number]['facts']>): string =>
    `<div class="facts">${list
      .map((x) => {
        const v =
          typeof x.value === 'number'
            ? x.pct
              ? `${(x.value * 100).toFixed(1)}%`
              : x.money
                ? m(x.value)
                : String(x.value)
            : esc(String(x.value ?? ''));
        return `<div class="fact${x.strong ? ' strong' : ''}"><span>${esc(x.label)}</span><b>${v}</b></div>`;
      })
      .join('')}</div>`;

  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  @page { margin: 22px 26px; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, Roboto, 'Segoe UI', Arial, sans-serif; color: #101828; font-size: 11.5px; line-height: 1.45; margin: 0; }
  h1 { font-size: 22px; margin: 0; } h2 { font-size: 14px; margin: 18px 0 6px; padding-bottom: 4px; border-bottom: 2px solid #2F6BFF; page-break-after: avoid; }
  .head { border-bottom: 3px solid #2F6BFF; padding-bottom: 8px; } .muted { color: #667085; } .note { color: #667085; font-size: 10.5px; margin: 4px 0 6px; }
  .facts { border: 1px solid #E4E8F0; border-radius: 10px; overflow: hidden; margin: 6px 0; }
  .fact { display: flex; justify-content: space-between; gap: 12px; padding: 6px 10px; border-bottom: 1px solid #EEF1F6; } .fact:last-child { border-bottom: 0; }
  .fact b { text-align: right; } .strong { background: #EEF3FF; font-size: 12.5px; }
  table { width: 100%; border-collapse: collapse; margin: 6px 0; } tr { page-break-inside: avoid; }
  th { text-align: left; font-size: 10px; color: #667085; text-transform: uppercase; padding: 5px 6px; border-bottom: 1px solid #D0D5DD; }
  td { padding: 5px 6px; border-bottom: 1px solid #EEF1F6; } .r { text-align: right; } .tot td { font-weight: 700; border-top: 2px solid #D0D5DD; }
  .section { page-break-inside: avoid; } .foot { margin-top: 22px; font-size: 9.5px; color: #98A2B3; }
</style></head><body>
<div class="head"><h1>${esc(doc.title)}</h1><div class="muted">${esc(doc.subtitle)}</div></div>
${doc.sections
  .map(
    (s) =>
      `<div class="section"><h2>${esc(s.heading)}</h2>${s.note ? `<div class="note">${esc(s.note)}</div>` : ''}${s.facts ? facts(s.facts) : ''}${s.table ? table(s.table) : ''}</div>`,
  )
  .join('')}
<div class="foot">${esc(doc.footer)}</div>
</body></html>`;
}
