export interface FormatPrefs {
  currencySymbol: string;
  lakhCrore: boolean;
  hideAmounts: boolean;
  bnDigits: boolean;
  decimals?: 0 | 2;
}
export const DEFAULT_FORMAT: FormatPrefs = {
  currencySymbol: '৳',
  lakhCrore: true,
  hideAmounts: false,
  bnDigits: false,
  decimals: 0,
};

const BN = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
export const toBn = (s: string): string => s.replace(/\d/g, (d) => BN[+d] ?? d);

/** 1234567 -> "12,34,567" (lakh/crore) or "1,234,567". */
export function groupDigits(n: number, lakh: boolean, decimals = 0): string {
  const neg = n < 0;
  const [int = '0', dec] = Math.abs(n).toFixed(decimals).split('.');
  let out: string;
  if (lakh && int.length > 3) {
    const last3 = int.slice(-3);
    out = int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3;
  } else out = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (neg ? '-' : '') + out + (dec ? '.' + dec : '');
}

export function compactNumber(n: number, lakh: boolean): string {
  const a = Math.abs(n),
    s = n < 0 ? '-' : '';
  const f = (v: number, u: string) => s + (v >= 100 ? v.toFixed(0) : v.toFixed(1).replace(/\.0$/, '')) + u;
  if (lakh) {
    if (a >= 1e7) return f(a / 1e7, 'Cr');
    if (a >= 1e5) return f(a / 1e5, 'L');
    if (a >= 1e3) return f(a / 1e3, 'K');
  } else {
    if (a >= 1e9) return f(a / 1e9, 'B');
    if (a >= 1e6) return f(a / 1e6, 'M');
    if (a >= 1e3) return f(a / 1e3, 'K');
  }
  return s + Math.round(a);
}

export interface MoneyOpts {
  compact?: boolean;
  decimals?: number;
  sign?: boolean;
  noSymbol?: boolean;
}
export function money(n: number, p: FormatPrefs, o: MoneyOpts = {}): string {
  if (p.hideAmounts) return `${o.noSymbol ? '' : p.currencySymbol}••••`;
  const body = o.compact
    ? compactNumber(Math.abs(n), p.lakhCrore)
    : groupDigits(Math.abs(n), p.lakhCrore, o.decimals ?? p.decimals ?? 0);
  const sign = n < 0 ? '-' : o.sign && n > 0 ? '+' : '';
  const s = `${sign}${o.noSymbol ? '' : p.currencySymbol}${body}`;
  return p.bnDigits ? toBn(s) : s;
}
export const pct = (n: number, digits = 0): string => `${(n * 100).toFixed(digits)}%`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthShort = (m: number): string => MONTHS[m] ?? '';
export const monthLabel = (ym: string): string => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
export const fmtDate = (iso: string): string =>
  iso ? `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}` : '';
export const fmtDay = (iso: string): string => {
  const d = new Date(iso + 'T00:00:00Z');
  return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]}, ${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
};
/** "today", "tomorrow", "3d ago", "in 5d"; long gaps read as weeks, months or years ("2y 3m ago") so they never overflow a row. */
export const relativeDays = (n: number): string => {
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  const a = Math.abs(n);
  const span =
    a < 14
      ? `${a}d`
      : a < 60
        ? `${Math.round(a / 7)}w`
        : a < 365
          ? `${Math.round(a / 30.4)}m`
          : `${Math.floor(a / 365)}y ${Math.round((a % 365) / 30.4) % 12}m`.replace(/ 0m$/, '');
  return n < 0 ? `${span} ago` : `in ${span}`;
};

/** Fiscal year helpers. startMonth: 1-12 (Bangladesh = 7, July). Returns the fiscal year label start year. */
export function fiscalRange(
  startYear: number,
  startMonth: number,
): { from: string; to: string; label: string } {
  const p = (n: number) => String(n).padStart(2, '0');
  if (startMonth === 1)
    return { from: `${startYear}-01-01`, to: `${startYear}-12-31`, label: `${startYear}` };
  const endY = startYear + 1,
    endM = startMonth - 1;
  const lastDay = new Date(Date.UTC(endY, endM, 0)).getUTCDate();
  return {
    from: `${startYear}-${p(startMonth)}-01`,
    to: `${endY}-${p(endM)}-${p(lastDay)}`,
    label: `FY ${startYear}-${String(endY).slice(2)}`,
  };
}
export const fiscalStartYearOf = (iso: string, startMonth: number): number => {
  const y = Number(iso.slice(0, 4)),
    m = Number(iso.slice(5, 7));
  return m >= startMonth ? y : y - 1;
};
