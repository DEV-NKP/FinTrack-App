/**
 * Tiny, safe calculator for amount fields ("100+120" -> 220). No eval().
 * Supports + - * / x ÷ × − , parentheses, decimals, thousands commas, unary +/- and %.
 * Percent works like a phone calculator: "50%" = 0.5, and "200+10%" = 220 (10% OF 200).
 */
type Node = { v: number; pct: boolean };

const normalise = (s: string): string =>
  s
    .replace(/[\s,\u00A0]/g, '')
    .replace(/[×✕]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/[−–—]/g, '-');

/** Evaluates `input`. `lenient` ignores a trailing operator while the user is still typing ("100+" -> 100). Returns null when invalid. */
export function evalExpr(input: string, lenient = false): number | null {
  let s = normalise(input);
  if (!s) return null;
  if (lenient) s = s.replace(/[+\-*/.(]+$/, '');
  if (!s) return null;
  if (!/^[0-9.+\-*/()%]+$/.test(s)) return null;
  let i = 0;
  const peek = () => s[i];

  const number = (): number | null => {
    const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i));
    if (!m) return null;
    i += m[0].length;
    const n = Number(m[0]);
    return Number.isFinite(n) ? n : null;
  };
  const primary = (): Node | null => {
    let v: number | null;
    if (peek() === '(') {
      i++;
      const e = expr();
      if (!e || peek() !== ')') return null;
      i++;
      v = e.v;
    } else v = number();
    if (v === null) return null;
    let pct = false;
    while (peek() === '%') {
      i++;
      v = v / 100;
      pct = true;
    }
    return { v, pct };
  };
  const factor = (): Node | null => {
    if (peek() === '-') {
      i++;
      const f = factor();
      return f ? { v: -f.v, pct: f.pct } : null;
    }
    if (peek() === '+') {
      i++;
      return factor();
    }
    return primary();
  };
  const term = (): Node | null => {
    let a = factor();
    if (!a) return null;
    while (peek() === '*' || peek() === '/') {
      const op = s[i++];
      const b = factor();
      if (!b) return null;
      if (op === '/' && b.v === 0) return null;
      a = { v: op === '*' ? a.v * b.v : a.v / b.v, pct: false };
    }
    return a;
  };
  const expr = (): Node | null => {
    let a = term();
    if (!a) return null;
    while (peek() === '+' || peek() === '-') {
      const op = s[i++];
      const b = term();
      if (!b) return null;
      const delta: number = b.pct ? a.v * b.v : b.v; // "200+10%" -> 200 + 10% of 200
      a = { v: op === '+' ? a.v + delta : a.v - delta, pct: false };
    }
    return a;
  };

  const r = expr();
  if (!r || i !== s.length || !Number.isFinite(r.v)) return null;
  return Math.round(r.v * 1e6) / 1e6;
}

/** True when the text is more than a plain number (has an operator after the first character). */
export const isExpression = (text: string): boolean =>
  /[+\-*/×÷−()%]/.test(normalise(text).replace(/^[+-]/, ''));
