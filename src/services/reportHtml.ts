import { Report } from '@/domain/reportBuilder';
import { compactNumber, FormatPrefs, money, fmtDate } from '@/lib/format';

/**
 * The printable report: one self-contained HTML page with charts drawn as inline SVG, turned into a PDF by expo-print.
 * No scripts and no network, so it renders the same on every phone.
 */
const COLORS = ['#2F6BFF', '#FF7A2F', '#22C08A', '#A06BFF', '#E5484D', '#00A2C7', '#E5B800', '#7A8699'];
const INCOME = '#22C08A';
const EXPENSE = '#E5484D';
const BLUE = '#2F6BFF';

const esc = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface ReportHtmlInput {
  report: Report;
  fmt: FormatPrefs;
  /** Name shown in the header (the profile). */
  owner?: string;
  /** Category -> colour; falls back to a palette. */
  colorOf?: (category: string) => string;
}

export function reportHtml({ report: r, fmt, owner, colorOf }: ReportHtmlInput): string {
  const f = { ...fmt, hideAmounts: false };
  const m = (n: number) => money(n, { ...f, decimals: 0 });
  const mc = (n: number) => `${fmt.currencySymbol}${compactNumber(n, fmt.lakhCrore)}`;
  const pct = (v: number) => `${(v * 100).toFixed(0)}%`;
  const change = (v: number | null) =>
    v === null
      ? '-'
      : `<span style="color:${v > 0 ? EXPENSE : INCOME}">${v > 0 ? '▲' : '▼'} ${Math.abs(v * 100).toFixed(0)}%</span>`;

  // ---- Charts (inline SVG) ----
  const W = 520;
  const barChart = (): string => {
    const H = 190,
      left = 44,
      bottom = 22,
      top = 8;
    const n = r.buckets.length;
    const max = Math.max(1, ...r.buckets.flatMap((b) => [b.income, b.expense]));
    const slot = (W - left) / Math.max(1, n);
    const bw = Math.max(2, Math.min(14, slot / 2.6));
    const y = (v: number) => top + (H - top - bottom) * (1 - v / max);
    const every = Math.ceil(n / 14);
    const grid = [0, 0.5, 1]
      .map(
        (g) =>
          `<line x1="${left}" x2="${W}" y1="${y(max * g)}" y2="${y(max * g)}" stroke="#E4E8F0"/><text x="${left - 6}" y="${y(max * g) + 3}" font-size="9" text-anchor="end" fill="#7A8699">${esc(compactNumber(max * g, fmt.lakhCrore))}</text>`,
      )
      .join('');
    const bars = r.buckets
      .map((b, i) => {
        const x = left + i * slot + slot / 2;
        return `<rect x="${x - bw}" y="${y(b.income)}" width="${bw}" height="${H - bottom - y(b.income)}" fill="${INCOME}" rx="1.5"/><rect x="${x}" y="${y(b.expense)}" width="${bw}" height="${H - bottom - y(b.expense)}" fill="${EXPENSE}" rx="1.5"/>${i % every === 0 ? `<text x="${x}" y="${H - 6}" font-size="9" text-anchor="middle" fill="#7A8699">${esc(b.label)}</text>` : ''}`;
      })
      .join('');
    return `<svg viewBox="0 0 ${W} ${H}" width="100%">${grid}${bars}</svg>`;
  };

  const lineChart = (values: number[], labels: string[]): string => {
    const H = 170,
      left = 44,
      bottom = 22,
      top = 10;
    if (values.length < 2) return '';
    const lo = Math.min(0, ...values),
      hi = Math.max(1, ...values);
    const x = (i: number) => left + ((W - left - 8) * i) / (values.length - 1);
    const y = (v: number) => top + (H - top - bottom) * (1 - (v - lo) / (hi - lo || 1));
    const path = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const area = `${path} L${x(values.length - 1)},${H - bottom} L${x(0)},${H - bottom} Z`;
    const every = Math.ceil(values.length / 12);
    const ticks = labels
      .map((l, i) =>
        i % every === 0
          ? `<text x="${x(i)}" y="${H - 6}" font-size="9" text-anchor="middle" fill="#7A8699">${esc(l)}</text>`
          : '',
      )
      .join('');
    const grid = [lo, (lo + hi) / 2, hi]
      .map(
        (g) =>
          `<line x1="${left}" x2="${W}" y1="${y(g)}" y2="${y(g)}" stroke="#E4E8F0"/><text x="${left - 6}" y="${y(g) + 3}" font-size="9" text-anchor="end" fill="#7A8699">${esc(compactNumber(g, fmt.lakhCrore))}</text>`,
      )
      .join('');
    return `<svg viewBox="0 0 ${W} ${H}" width="100%">${grid}<path d="${area}" fill="${BLUE}" opacity="0.12"/><path d="${path}" fill="none" stroke="${BLUE}" stroke-width="2"/>${ticks}</svg>`;
  };

  const donut = (slices: { label: string; value: number; color: string }[]): string => {
    const total = slices.reduce((s, x) => s + x.value, 0);
    if (!total) return '';
    const R = 62,
      C = 2 * Math.PI * R;
    let offset = 0;
    const arcs = slices
      .map((s) => {
        const len = (s.value / total) * C;
        const el = `<circle cx="80" cy="80" r="${R}" fill="none" stroke="${s.color}" stroke-width="26" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 80 80)"/>`;
        offset += len;
        return el;
      })
      .join('');
    return `<svg viewBox="0 0 160 160" width="150" height="150">${arcs}<text x="80" y="76" text-anchor="middle" font-size="10" fill="#7A8699">Spent</text><text x="80" y="94" text-anchor="middle" font-size="14" font-weight="700" fill="#101828">${esc(mc(total))}</text></svg>`;
  };

  const hBars = (rows: { label: string; value: number }[], color: string): string => {
    const max = Math.max(1, ...rows.map((x) => x.value));
    return rows
      .map(
        (x) =>
          `<div class="hb"><span class="hl">${esc(x.label)}</span><span class="ht"><span class="hf" style="width:${(x.value / max) * 100}%;background:${color}"></span></span><span class="hv">${esc(mc(x.value))}</span></div>`,
      )
      .join('');
  };

  // ---- Data for the sections ----
  const topCats = r.expenseCats.slice(0, 7);
  const rest = r.expenseCats.slice(7).reduce((s, c) => s + c.amount, 0);
  const slices = topCats.map((c, i) => ({
    label: c.category,
    value: c.amount,
    color: colorOf?.(c.category) ?? COLORS[i % COLORS.length]!,
  }));
  if (rest > 0) slices.push({ label: 'Others', value: rest, color: '#B8C0CC' });
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const t = r.totals;
  const cmp = (cur: number, prev: number | undefined) => (prev ? change((cur - prev) / prev) : '-');
  const pt = r.prevTotals;

  const card = (label: string, value: string, sub = '', color = '#101828') =>
    `<div class="card"><div class="cl">${label}</div><div class="cv" style="color:${color}">${value}</div>${sub ? `<div class="cs">${sub}</div>` : ''}</div>`;

  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  @page { margin: 22px 26px; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, Roboto, 'Segoe UI', Arial, sans-serif; color: #101828; font-size: 11.5px; line-height: 1.45; margin: 0; }
  h1 { font-size: 22px; margin: 0; }
  h2 { font-size: 14px; margin: 20px 0 8px; padding-bottom: 4px; border-bottom: 2px solid ${BLUE}; page-break-after: avoid; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid ${BLUE}; padding-bottom: 8px; }
  .muted { color: #667085; }
  .grid { display: flex; flex-wrap: wrap; gap: 8px; }
  .card { flex: 1 1 30%; min-width: 30%; border: 1px solid #E4E8F0; border-radius: 10px; padding: 8px 10px; background: #F7F9FC; }
  .cl { font-size: 10px; color: #667085; text-transform: uppercase; letter-spacing: .4px; }
  .cv { font-size: 17px; font-weight: 700; margin-top: 2px; }
  .cs { font-size: 10px; color: #667085; margin-top: 1px; }
  table { width: 100%; border-collapse: collapse; page-break-inside: auto; }
  tr { page-break-inside: avoid; }
  th { text-align: left; font-size: 10px; color: #667085; text-transform: uppercase; padding: 5px 6px; border-bottom: 1px solid #D0D5DD; }
  td { padding: 5px 6px; border-bottom: 1px solid #EEF1F6; }
  .r { text-align: right; } .dot { display:inline-block; width:9px; height:9px; border-radius:50%; margin-right:6px; }
  .legend span { margin-right: 12px; font-size: 10px; } .sq { display:inline-block; width:9px; height:9px; border-radius:2px; margin-right:4px; }
  .two { display: flex; gap: 16px; align-items: center; page-break-inside: avoid; }
  .hb { display: flex; align-items: center; gap: 8px; margin: 4px 0; } .hl { width: 62px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; } .ht { flex: 1; height: 9px; background: #EEF1F6; border-radius: 5px; overflow: hidden; } .hf { display:block; height: 100%; border-radius: 5px; } .hv { width: 60px; text-align: right; }
  ul { margin: 4px 0 0 18px; padding: 0; } li { margin: 3px 0; }
  .section { page-break-inside: avoid; }
  .foot { margin-top: 22px; font-size: 9.5px; color: #98A2B3; text-align: center; }
</style></head><body>
<div class="head"><div><h1>Financial report</h1><div class="muted">${esc(r.period.label)} · ${esc(fmtDate(r.period.from))} to ${esc(fmtDate(r.period.to))}</div></div><div class="muted" style="text-align:right">${owner ? esc(owner) + '<br>' : ''}FinTrack</div></div>

<h2>Summary</h2>
<div class="grid">
  ${card('Income', m(t.income), pt ? `previous ${m(pt.income)} ${cmp(t.income, pt.income)}` : '', INCOME)}
  ${card('Expenses', m(t.expense), pt ? `previous ${m(pt.expense)} ${cmp(t.expense, pt.expense)}` : '', EXPENSE)}
  ${card('Net saved', m(t.net), t.income ? `savings rate ${pct(t.savingsRate)}` : '', t.net < 0 ? EXPENSE : '#101828')}
  ${card('Invested', m(t.invested), pt ? `previous ${m(pt.invested)}` : '')}
  ${card('Cash & bank', m(r.closingBalance), `from ${m(r.openingBalance)} at the start`)}
  ${card('Transactions', String(r.stats.txCount), `${r.stats.days} day${r.stats.days === 1 ? '' : 's'}`)}
</div>

${r.insights.length ? `<h2>Highlights</h2><ul>${r.insights.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}

${
  r.stats.txCount
    ? `
<h2>Income and expenses${r.grain === 'day' ? ' by day' : r.grain === 'week' ? ' by week' : r.grain === 'month' ? ' by month' : ' by year'}</h2>
<div class="section">${barChart()}<div class="legend"><span><i class="sq" style="background:${INCOME}"></i>Income</span><span><i class="sq" style="background:${EXPENSE}"></i>Expenses</span></div></div>

<h2>Cash & bank balance</h2>
<div class="section">${lineChart(
        r.balance,
        r.buckets.map((b) => b.label),
      )}</div>

<h2 style="page-break-before: always">Where the money went</h2>
<div class="two">
  <div>${donut(slices)}</div>
  <div style="flex:1">${slices.map((s) => `<div><i class="dot" style="background:${s.color}"></i>${esc(s.label)} <b>${esc(mc(s.value))}</b> <span class="muted">${pct(t.expense ? s.value / t.expense : 0)}</span></div>`).join('')}</div>
</div>
<table style="margin-top:10px"><tr><th>Category</th><th class="r">Spent</th><th class="r">Share</th>${pt ? '<th class="r">Previous</th><th class="r">Change</th>' : ''}</tr>
${r.expenseCats.map((c) => `<tr><td>${esc(c.category)}</td><td class="r">${m(c.amount)}</td><td class="r">${pct(c.share)}</td>${pt ? `<td class="r">${m(c.prev)}</td><td class="r">${change(c.change)}</td>` : ''}</tr>`).join('')}</table>

${r.incomeCats.length ? `<h2>Income sources</h2><table><tr><th>Source</th><th class="r">Received</th><th class="r">Share</th>${pt ? '<th class="r">Change</th>' : ''}</tr>${r.incomeCats.map((c) => `<tr><td>${esc(c.category)}</td><td class="r">${m(c.amount)}</td><td class="r">${pct(c.share)}</td>${pt ? `<td class="r">${change(c.change)}</td>` : ''}</tr>`).join('')}</table>` : ''}

<h2>Accounts</h2>
<table><tr><th>Account</th><th class="r">Start</th><th class="r">Change</th><th class="r">End</th></tr>
${r.accounts.map((a) => `<tr><td>${esc(a.name)}</td><td class="r">${m(a.opening)}</td><td class="r" style="color:${a.change < 0 ? EXPENSE : INCOME}">${a.change >= 0 ? '+' : ''}${m(a.change)}</td><td class="r"><b>${m(a.closing)}</b></td></tr>`).join('')}</table>

<h2>Biggest expenses</h2>
<table><tr><th>Date</th><th>Note</th><th>Category</th><th class="r">Amount</th></tr>
${r.biggest.map((x) => `<tr><td>${esc(x.date)}</td><td>${esc(x.note || '-')}</td><td>${esc(x.category || '')}</td><td class="r">${m(x.amount)}</td></tr>`).join('')}</table>

<h2>Habits</h2>
<div class="two" style="align-items:flex-start">
  <div style="flex:1"><div class="muted" style="margin-bottom:4px">Spending by weekday</div>${hBars(
    days.map((d, i) => ({ label: d, value: r.weekday[i] ?? 0 })),
    BLUE,
  )}</div>
  <div style="flex:1"><div class="muted" style="margin-bottom:4px">Payment method</div>${hBars(r.payments.slice(0, 6), '#FF7A2F')}
  <div style="margin-top:8px" class="muted">Average spend per day: <b style="color:#101828">${m(r.stats.avgDailySpend)}</b><br>No-spend days: <b style="color:#101828">${r.stats.noSpendDays}</b></div></div>
</div>`
    : '<p class="muted">There are no transactions in this period.</p>'
}

<div class="foot">Made with FinTrack · ${esc(new Date().toISOString().slice(0, 10))} · Amounts are as recorded in your Google Sheet.</div>
</body></html>`;
}
