import { Report } from '@/domain/reportBuilder';
import type { CashForecast } from '@/domain/cashflow';
import { compactNumber, FormatPrefs, money, fmtDate } from '@/lib/format';
import { LOGO_TILE_SVG } from './brandLogo';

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
  /** When given, the report ends with a cash forecast section (expected and cautious lines, upcoming money in / out). */
  forecast?: CashForecast | null;
}

export function reportHtml({ report: r, fmt, owner, colorOf, forecast }: ReportHtmlInput): string {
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

  // ---- Forecast section ----
  const forecastChart = (fc: CashForecast): string => {
    const H = 190,
      left = 48,
      bottom = 22,
      top = 10;
    const n = fc.points.length;
    if (n < 2) return '';
    const all = fc.points.flatMap((p) => [p.expected, p.cautious]).concat([fc.buffer, 0]);
    const lo = Math.min(...all),
      hi = Math.max(1, ...all);
    const x = (i: number) => left + ((W - left - 8) * i) / (n - 1);
    const y = (v: number) => top + (H - top - bottom) * (1 - (v - lo) / (hi - lo || 1));
    const line = (sel: (p: CashForecast['points'][number]) => number) =>
      fc.points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(sel(p)).toFixed(1)}`).join(' ');
    const expectedPath = line((p) => p.expected);
    const area = `${expectedPath} L${x(n - 1)},${H - bottom} L${x(0)},${H - bottom} Z`;
    const every = Math.ceil(n / 7);
    const ticks = fc.points
      .map((p, i) =>
        i % every === 0
          ? `<text x="${x(i)}" y="${H - 6}" font-size="9" text-anchor="middle" fill="#7A8699">${esc(fmtDate(p.date).replace(/ \d{4}$/, ''))}</text>`
          : '',
      )
      .join('');
    const grid = [lo, (lo + hi) / 2, hi]
      .map(
        (g) =>
          `<line x1="${left}" x2="${W}" y1="${y(g)}" y2="${y(g)}" stroke="#E4E8F0"/><text x="${left - 6}" y="${y(g) + 3}" font-size="9" text-anchor="end" fill="#7A8699">${esc(compactNumber(g, fmt.lakhCrore))}</text>`,
      )
      .join('');
    const buf =
      fc.buffer > 0
        ? `<line x1="${left}" x2="${W}" y1="${y(fc.buffer)}" y2="${y(fc.buffer)}" stroke="#E5484D" stroke-dasharray="2 3" opacity=".7"/><text x="${W}" y="${y(fc.buffer) - 3}" font-size="8" text-anchor="end" fill="#E5484D">safety buffer</text>`
        : '';
    const zero = lo < 0 ? `<line x1="${left}" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="#98A2B3"/>` : '';
    return `<svg viewBox="0 0 ${W} ${H}" width="100%">${grid}${zero}${buf}<path d="${area}" fill="${BLUE}" opacity="0.10"/><path d="${expectedPath}" fill="none" stroke="${BLUE}" stroke-width="2.2"/><path d="${line((p) => p.cautious)}" fill="none" stroke="#E08A00" stroke-width="1.8" stroke-dasharray="5 3"/>${ticks}</svg>`;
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

  // ======================= Pages =======================
  // The print engine of a phone cannot repeat a header on every page or keep a table from being cut, so the report is built
  // as separate A4 pages: every page has its own header and footer ("Page 2 of 6"), blocks are never split, and long tables
  // continue on the next page with their column titles repeated. Heights are fixed (one-line rows) so the count is exact.
  const PAGE_H = 842;
  const COVER_TOP = 146;
  const SLIM_TOP = 64;
  const FOOT = 46;
  const GAP = 8;
  const H2 = 46; // heading with its margins
  const ROW = 24;
  const THEAD = 28;
  const pages: string[][] = [[]];
  let left = PAGE_H - COVER_TOP - FOOT - GAP;
  const newPage = () => {
    pages.push([]);
    left = PAGE_H - SLIM_TOP - FOOT - GAP;
  };
  const cur = () => pages[pages.length - 1]!;
  const block = (h: number, html: string) => {
    if (h > left && cur().length) newPage();
    cur().push(html);
    left -= h;
  };
  const section = (title: string, h: number, html: string) => block(H2 + h, `<h2>${esc(title)}</h2>${html}`);
  const table = (cols: { label: string; w: number; right?: boolean }[], rows: string[]) =>
    `<table><colgroup>${cols.map((c) => `<col style="width:${c.w}px">`).join('')}</colgroup><thead><tr>${cols.map((c) => `<th${c.right ? ' class="r"' : ''}>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  /** A table that may run over several pages. */
  const flow = (title: string, cols: { label: string; w: number; right?: boolean }[], rows: string[]) => {
    let i = 0;
    let first = true;
    while (i < rows.length) {
      const need = H2 + THEAD + ROW * Math.min(3, rows.length - i);
      if (left < need && cur().length) newPage();
      const fit = Math.max(1, Math.floor((left - H2 - THEAD - 6) / ROW));
      const take = Math.min(fit, rows.length - i);
      block(
        H2 + THEAD + take * ROW + 6,
        `<h2>${esc(title)}${first ? '' : ' <span class="cont">(continued)</span>'}</h2>${table(cols, rows.slice(i, i + take))}`,
      );
      i += take;
      first = false;
      if (i < rows.length) newPage();
    }
  };
  const td = (v: string, right = false, style = '') =>
    `<td${right ? ' class="r"' : ''}${style ? ` style="${style}"` : ''}>${v}</td>`;

  // ---- Summary ----
  section(
    'Summary',
    128,
    `<div class="grid">
  ${card('Income', m(t.income), pt ? `previous ${m(pt.income)} ${cmp(t.income, pt.income)}` : '', INCOME)}
  ${card('Expenses', m(t.expense), pt ? `previous ${m(pt.expense)} ${cmp(t.expense, pt.expense)}` : '', EXPENSE)}
  ${card('Net saved', m(t.net), t.income ? `savings rate ${pct(t.savingsRate)}` : '', t.net < 0 ? EXPENSE : '#101828')}
  ${card('Invested', m(t.invested), pt ? `previous ${m(pt.invested)}` : '')}
  ${card('Cash & bank', m(r.closingBalance), `from ${m(r.openingBalance)} at the start`)}
  ${card('Transactions', String(r.stats.txCount), `${r.stats.days} day${r.stats.days === 1 ? '' : 's'}`)}
</div>`,
  );
  if (r.insights.length) {
    const items = r.insights.slice(0, 6);
    const lines = items.reduce((n, x) => n + Math.ceil(x.length / 88), 0);
    section(
      'Highlights',
      lines * 17 + items.length * 5 + 6,
      `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`,
    );
  }

  if (r.stats.txCount) {
    const grainWord =
      r.grain === 'day'
        ? 'by day'
        : r.grain === 'week'
          ? 'by week'
          : r.grain === 'month'
            ? 'by month'
            : 'by year';
    section(
      `Income and expenses ${grainWord}`,
      226,
      `<div>${barChart()}<div class="legend"><span><i class="sq" style="background:${INCOME}"></i>Income</span><span><i class="sq" style="background:${EXPENSE}"></i>Expenses</span></div></div>`,
    );
    const balanceChart = lineChart(
      r.balance,
      r.buckets.map((b) => b.label),
    );
    if (balanceChart) section('Cash & bank balance', 182, balanceChart);

    section(
      'Where the money went',
      172,
      `<div class="two"><div>${donut(slices)}</div><div style="flex:1">${slices
        .slice(0, 8)
        .map(
          (s2) =>
            `<div class="lg"><i class="dot" style="background:${s2.color}"></i>${esc(s2.label)} <b>${esc(mc(s2.value))}</b> <span class="muted">${pct(t.expense ? s2.value / t.expense : 0)}</span></div>`,
        )
        .join('')}</div></div>`,
    );
    flow(
      'Spending by category',
      pt
        ? [
            { label: 'Category', w: 175 },
            { label: 'Spent', w: 95, right: true },
            { label: 'Share', w: 60, right: true },
            { label: 'Previous', w: 105, right: true },
            { label: 'Change', w: 100, right: true },
          ]
        : [
            { label: 'Category', w: 265 },
            { label: 'Spent', w: 150, right: true },
            { label: 'Share', w: 120, right: true },
          ],
      r.expenseCats.map(
        (c2) =>
          `<tr>${td(esc(c2.category))}${td(m(c2.amount), true)}${td(pct(c2.share), true)}${pt ? td(m(c2.prev), true) + td(change(c2.change), true) : ''}</tr>`,
      ),
    );
    if (r.incomeCats.length)
      flow(
        'Income sources',
        pt
          ? [
              { label: 'Source', w: 215 },
              { label: 'Received', w: 110, right: true },
              { label: 'Share', w: 80, right: true },
              { label: 'Change', w: 130, right: true },
            ]
          : [
              { label: 'Source', w: 275 },
              { label: 'Received', w: 150, right: true },
              { label: 'Share', w: 110, right: true },
            ],
        r.incomeCats.map(
          (c2) =>
            `<tr>${td(esc(c2.category))}${td(m(c2.amount), true)}${td(pct(c2.share), true)}${pt ? td(change(c2.change), true) : ''}</tr>`,
        ),
      );
    flow(
      'Accounts',
      [
        { label: 'Account', w: 175 },
        { label: 'Start', w: 120, right: true },
        { label: 'Change', w: 120, right: true },
        { label: 'End', w: 120, right: true },
      ],
      r.accounts.map(
        (a) =>
          `<tr>${td(esc(a.name))}${td(m(a.opening), true)}${td(`${a.change >= 0 ? '+' : ''}${m(a.change)}`, true, `color:${a.change < 0 ? EXPENSE : INCOME}`)}${td(`<b>${m(a.closing)}</b>`, true)}</tr>`,
      ),
    );
    if (r.biggest.length)
      flow(
        'Biggest expenses',
        [
          { label: 'Date', w: 85 },
          { label: 'Note', w: 230 },
          { label: 'Category', w: 130 },
          { label: 'Amount', w: 90, right: true },
        ],
        r.biggest.map(
          (x) =>
            `<tr>${td(esc(fmtDate(x.date)))}${td(esc(x.note || '-'))}${td(esc(x.category || ''))}${td(m(x.amount), true)}</tr>`,
        ),
      );
    section(
      'Habits',
      176,
      `<div class="two" style="align-items:flex-start">
  <div style="flex:1"><div class="muted sub">Spending by weekday</div>${hBars(
    days.map((d2, i) => ({ label: d2, value: r.weekday[i] ?? 0 })),
    BLUE,
  )}</div>
  <div style="flex:1"><div class="muted sub">Payment method</div>${hBars(r.payments.slice(0, 5), '#FF7A2F')}
  <div class="muted" style="margin-top:6px">Average spend per day: <b style="color:#101828">${m(r.stats.avgDailySpend)}</b><br>No-spend days: <b style="color:#101828">${r.stats.noSpendDays}</b></div></div>
</div>`,
    );
  } else block(40, '<p class="muted">There are no transactions in this period.</p>');

  // ---- Forecast (its own pages) ----
  if (forecast) {
    const fc = forecast;
    if (cur().length) newPage();
    const wx = fc.warningExpected,
      wc = fc.warningCautious;
    const verdict =
      wx.level !== 'none'
        ? `<div class="note bad"><b>Heads up.</b> Even if everything arrives as planned, cash goes ${wx.level === 'negative' ? 'below zero' : `under ${m(fc.buffer)}`} around ${esc(fmtDate(wx.date ?? fc.today))}. Lowest point ${m(fc.lowestExpected.balance)}.</div>`
        : wc.level !== 'none'
          ? `<div class="note warn"><b>Watch out.</b> If spending rises 25% and uncertain payouts are late, cash goes ${wc.level === 'negative' ? 'below zero' : `under ${m(fc.buffer)}`} around ${esc(fmtDate(wc.date ?? fc.today))}.</div>`
          : `<div class="note good"><b>On track.</b> Your lowest expected balance is ${m(fc.lowestExpected.balance)} on ${esc(fmtDate(fc.lowestExpected.date))}, and ${m(fc.lowestCautious.balance)} even in the cautious case.</div>`;
    section(
      `Cash forecast: next ${fc.days} days`,
      200,
      `${verdict}<div class="grid" style="margin-top:10px">
  ${card('Cash today', m(fc.startBalance))}
  ${card(`In ${fc.days} days`, m(fc.endExpected), 'expected', fc.endExpected < fc.startBalance ? EXPENSE : INCOME)}
  ${card('Cautious case', m(fc.endCautious), 'spend 25% more, no FDR payouts', '#E08A00')}
  ${card('Lowest expected', m(fc.lowestExpected.balance), esc(fmtDate(fc.lowestExpected.date)))}
  ${card('Everyday spending', m(fc.dailyFlex), 'per day, outside bills')}
  ${card('Safe daily limit', fc.safeDailySpend === null ? 'No limit needed' : m(fc.safeDailySpend), 'to stay above the buffer')}
</div>`,
    );
    section(
      'Expected and cautious balance',
      226,
      `<div>${forecastChart(fc)}<div class="legend"><span><i class="sq" style="background:${BLUE}"></i>Expected</span><span><i class="sq" style="background:#E08A00"></i>Cautious</span>${fc.buffer > 0 ? `<span><i class="sq" style="background:#E5484D"></i>Safety buffer ${m(fc.buffer)}</span>` : ''}</div></div>`,
    );
    if (fc.monthly.length)
      flow(
        'Money in and out by month',
        [
          { label: 'Month', w: 205 },
          { label: 'In', w: 110, right: true },
          { label: 'Out', w: 110, right: true },
          { label: 'Net', w: 110, right: true },
        ],
        fc.monthly.map(
          (x) =>
            `<tr>${td(esc(x.month))}${td(m(x.income), true, `color:${INCOME}`)}${td(m(x.outflow), true, `color:${EXPENSE}`)}${td(`<b>${m(x.income - x.outflow)}</b>`, true)}</tr>`,
        ),
      );
    if (fc.events.length)
      flow(
        'Coming up',
        [
          { label: 'Date', w: 90 },
          { label: 'What', w: 345 },
          { label: 'Amount', w: 100, right: true },
        ],
        fc.events
          .slice(0, 40)
          .map(
            (e) =>
              `<tr>${td(esc(fmtDate(e.date)))}${td(`${esc(e.label)}${e.certain ? '' : ' <span class="muted">(not certain)</span>'}`)}${td(`${e.amount < 0 ? '-' : '+'}${m(Math.abs(e.amount))}`, true, `color:${e.amount < 0 ? EXPENSE : INCOME}`)}</tr>`,
          ),
      );
    block(
      34,
      '<p class="fine">The forecast uses your salary, bills, loans, DPS and goals plus your usual everyday spending of the last 90 days. It is an estimate for planning, not financial advice.</p>',
    );
  }

  // ---- Notes and signatures (for reports that are handed to someone else) ----
  block(
    138,
    `<h2>Notes and sign-off</h2>
<p class="fine" style="margin:0 0 10px">This report was prepared from the transactions recorded in the owner's FinTrack workbook (Google Sheets). Amounts are shown in ${esc(fmt.currencySymbol)} and are as recorded; they have not been audited.</p>
<div class="sign"><div><span></span>Prepared by${owner ? ` (${esc(owner)})` : ''}</div><div><span></span>Reviewed / approved by</div><div><span></span>Date</div></div>`,
  );

  // ---- Page frames ----
  const ref = (() => {
    let h = 5381;
    for (const ch of `${r.period.from}|${r.period.to}|${owner ?? ''}|${r.stats.txCount}|${r.totals.income}|${r.totals.expense}`)
      h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0;
    return `FT-${h.toString(16).toUpperCase().padStart(8, '0')}`;
  })();
  const generated = fmtDate(new Date().toISOString().slice(0, 10));
  const periodLine = `${esc(r.period.label)} · ${esc(fmtDate(r.period.from))} to ${esc(fmtDate(r.period.to))}`;
  const cover = `<div class="band">
  <div class="row"><div class="brand">${LOGO_TILE_SVG}<span>Fin<b>Track</b></span></div>
  <div class="meta">${owner ? `<b class="who">${esc(owner)}</b><br>` : ''}Reference ${ref}<br>Generated ${esc(generated)}</div></div>
  <h1>Financial report</h1>
  <div class="sub">${periodLine}</div>
</div><div class="accent"></div>`;
  const slim = `<div class="slim"><div class="brand2">${LOGO_TILE_SVG.replace('width="52" height="52"', 'width="22" height="22"').replace('id="lg"', 'id="lg3"').replace('url(#lg)', 'url(#lg3)')}<span>Fin<b>Track</b> · Financial report</span></div><div class="meta2">${owner ? `${esc(owner)} · ` : ''}${esc(r.period.label)}</div></div><div class="accent"></div>`;
  const total = pages.length;
  const html = pages
    .map(
      (items, i) =>
        `<div class="page">${i === 0 ? cover : slim}<div class="body" style="top:${i === 0 ? COVER_TOP : SLIM_TOP}px;bottom:${FOOT}px">${items.join('')}</div>
<div class="footer"><div class="fl"><b>FinTrack</b> · Confidential · ${ref}</div><div class="fc">Generated ${esc(generated)} · Amounts as recorded in your Google Sheet</div><div class="fr">Page ${i + 1} of ${total}</div></div></div>`,
    )
    .join('\n');

  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=595,initial-scale=1">
<title>FinTrack Financial report ${esc(r.period.label)}</title>
<style>
  @page { size: 595px 842px; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { margin: 0; padding: 0; }
  body { font-family: -apple-system, Roboto, 'Segoe UI', Arial, sans-serif; color: #101828; font-size: 11.5px; line-height: 1.45; width: 595px; }
  .page { position: relative; width: 595px; height: ${PAGE_H}px; overflow: hidden; page-break-after: always; break-after: page; background: #fff; }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .body { position: absolute; left: 30px; right: 30px; overflow: hidden; }
  .band { background: linear-gradient(135deg, #070B14 0%, #101C3A 60%, #1E4FD8 140%); color: #fff; height: ${COVER_TOP - 4}px; padding: 20px 30px 0; }
  .band .row { display: flex; align-items: center; justify-content: space-between; }
  .brand { display: flex; align-items: center; gap: 10px; font-size: 20px; font-weight: 800; letter-spacing: -.3px; }
  .brand b, .brand2 b { color: #5B8DFF; }
  .band h1 { font-size: 27px; margin: 14px 0 2px; letter-spacing: -.4px; }
  .band .sub { color: #B9C7EA; font-size: 12px; }
  .meta { text-align: right; font-size: 10.5px; color: #B9C7EA; line-height: 1.5; } .who { color: #fff; font-size: 12px; }
  .accent { height: 4px; background: linear-gradient(90deg, #FF7A2F, #FFB36B); }
  .slim { height: ${SLIM_TOP - 4}px; padding: 0 30px; display: flex; align-items: center; justify-content: space-between; background: #F4F6FB; }
  .brand2 { display: flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 700; color: #101C3A; white-space: nowrap; }
  .meta2 { font-size: 10.5px; color: #475467; max-width: 260px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .footer { position: absolute; left: 30px; right: 30px; bottom: 0; height: ${FOOT}px; border-top: 1px solid #D0D5DD; display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 9px; color: #667085; }
  .footer .fc { flex: 1; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .footer .fr { font-weight: 700; color: #101C3A; font-size: 10px; }
  h2 { font-size: 14px; height: 26px; line-height: 26px; margin: 14px 0 6px; padding-left: 9px; border-left: 4px solid ${BLUE}; letter-spacing: -.1px; white-space: nowrap; overflow: hidden; }
  h2 .cont { font-size: 10px; font-weight: 400; color: #667085; }
  .muted { color: #667085; } .sub { margin-bottom: 4px; }
  .fine { font-size: 10px; color: #667085; margin: 6px 0 0; line-height: 1.4; }
  .grid { display: flex; flex-wrap: wrap; gap: 8px; }
  .card { width: 173px; height: 60px; border: 1px solid #E4E8F0; border-top: 3px solid ${BLUE}; border-radius: 10px; padding: 5px 10px; background: #F7F9FC; overflow: hidden; }
  .cl { font-size: 9.5px; color: #667085; text-transform: uppercase; letter-spacing: .5px; white-space: nowrap; }
  .cv { font-size: 16px; font-weight: 800; margin-top: 1px; white-space: nowrap; }
  .cs { font-size: 9.5px; color: #667085; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  th { height: ${THEAD}px; text-align: left; font-size: 9.5px; color: #475467; text-transform: uppercase; letter-spacing: .4px; padding: 0 6px; border-bottom: 2px solid #D0D5DD; background: #F2F4F8; white-space: nowrap; }
  td { height: ${ROW}px; line-height: ${ROW - 1}px; padding: 0 6px; border-bottom: 1px solid #EEF1F6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  tbody tr:nth-child(even) td { background: #F9FAFC; }
  .r { text-align: right; }
  .dot { display:inline-block; width:9px; height:9px; border-radius:50%; margin-right:6px; }
  .legend { margin-top: 4px; height: 18px; } .legend span { margin-right: 12px; font-size: 10px; } .sq { display:inline-block; width:9px; height:9px; border-radius:2px; margin-right:4px; }
  .two { display: flex; gap: 16px; align-items: center; }
  .lg { height: 19px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .hb { display: flex; align-items: center; gap: 8px; height: 22px; } .hl { width: 62px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; } .ht { flex: 1; height: 9px; background: #EEF1F6; border-radius: 5px; overflow: hidden; } .hf { display:block; height: 100%; border-radius: 5px; } .hv { width: 60px; text-align: right; }
  ul { margin: 4px 0 0 18px; padding: 0; } li { margin: 3px 0; line-height: 17px; }
  .note { border-radius: 10px; padding: 9px 12px; font-size: 11.5px; border: 1px solid; height: 52px; overflow: hidden; }
  .note.good { background: #E8F8F1; border-color: #9FDDC3; color: #0B5C3B; }
  .note.warn { background: #FFF6E5; border-color: #F3D08A; color: #7A4B00; }
  .note.bad { background: #FDECEC; border-color: #F2A8A8; color: #8A1C1C; }
  .sign { display: flex; gap: 22px; margin-top: 30px; } .sign div { flex: 1; font-size: 10px; color: #475467; } .sign span { display: block; border-bottom: 1px solid #101828; height: 26px; margin-bottom: 4px; }
</style></head><body>
${html}
</body></html>`;
}
