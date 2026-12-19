import { parseIso, toIso } from '@/lib/dates';
import { AccountDef, CategoryDef, KeywordRule, PaymentMethod, TxType } from '@/types';
import { evalExpr } from '@/lib/expr';

/**
 * Turns a sentence such as "lunch 250 bKash", "yesterday salary 85k city bank" or "রিকশা ৫০ ক্যাশ" into transactions.
 * Runs fully on the phone (no internet, no AI service). Understands English and Bangla (words and digits), several entries in
 * one message ("tea 20, lunch 250"), dates ("yesterday", "3 days ago", "last friday", "5 dec"), amounts ("1.5k", "2 lakh", "100+50")
 * and your own accounts, payment methods and categories. The user always sees the result and confirms it.
 */
export interface NlContext {
  today: string;
  accounts: AccountDef[];
  payments: PaymentMethod[];
  categories: CategoryDef[];
  rules: KeywordRule[];
  defaultAccount: string;
  defaultPayment: string;
}
export interface NlDraft {
  raw: string;
  type: TxType;
  amount: number;
  date: string;
  account: string;
  toAccount: string;
  category: string;
  payment: string;
  note: string;
  /** Things the user should double check. */
  warnings: string[];
  /** false when no amount was found: the entry cannot be saved yet. */
  complete: boolean;
}

const addDays = (iso: string, n: number): string => toIso(new Date(parseIso(iso).getTime() + n * 86_400_000));

/**
 * Spoken Bangla amounts: "পাঁচশো" = 500, "দুই হাজার পাঁচশো" = 2500, "দেড় হাজার" = 1500, "এক লাখ" = 100000.
 * Covers 1-20, the round tens and the multipliers (শ / হাজার / লাখ / কোটি). Other numbers are normally written as digits by
 * the speech recogniser. Everything else in the sentence is left untouched.
 */
const BN_SMALL: Record<string, number> = {
  এক: 1,
  দুই: 2,
  দুটি: 2,
  দুটো: 2,
  তিন: 3,
  চার: 4,
  পাঁচ: 5,
  ছয়: 6,
  সাত: 7,
  আট: 8,
  নয়: 9,
  দশ: 10,
  এগারো: 11,
  বারো: 12,
  তেরো: 13,
  চৌদ্দ: 14,
  পনেরো: 15,
  ষোলো: 16,
  সতেরো: 17,
  আঠারো: 18,
  উনিশ: 19,
  ঊনিশ: 19,
  বিশ: 20,
  ত্রিশ: 30,
  চল্লিশ: 40,
  পঞ্চাশ: 50,
  ষাট: 60,
  সত্তর: 70,
  আশি: 80,
  নব্বই: 90,
};
const BN_MULT: Record<string, number> = { হাজার: 1000, লাখ: 100000, লক্ষ: 100000, কোটি: 10000000 };
const BN_HUNDRED = /^(শো|শ|শত)$/;
export function bnWordsToDigits(input: string): string {
  const small = Object.keys(BN_SMALL)
    .sort((a, b) => b.length - a.length)
    .join('|');
  const mult = Object.keys(BN_MULT).join('|');
  // one number phrase: words / glued forms like পাঁচশো, separated by spaces
  const tok = `(?:দেড়|আড়াই|${small}|${mult}|শো|শত|শ)`;
  const phrase = new RegExp(
    `(?:^|(?<=[\\s,;]))((?:${small}|দেড়|আড়াই)(?:শো|শত|শ)?(?:\\s*(?:${tok}))*|(?:${mult}))(?=$|[\\s,;])`,
    'gu',
  );
  return input.replace(phrase, (m) => {
    const words = m.match(new RegExp(`দেড়|আড়াই|${small}|${mult}|শো|শত|শ`, 'gu')) ?? [];
    let total = 0;
    let cur = 0;
    let any = false;
    for (const w of words) {
      if (w === 'দেড়') cur = 1.5;
      else if (w === 'আড়াই') cur = 2.5;
      else if (w in BN_SMALL) {
        cur += BN_SMALL[w]!;
        any = true;
      } else if (BN_HUNDRED.test(w)) cur = (cur || 1) * 100;
      else if (w in BN_MULT) {
        total += (cur || 1) * BN_MULT[w]!;
        cur = 0;
        any = true;
      }
    }
    if (!any && !cur) return m;
    return ` ${Math.round(total + cur)} `;
  });
}

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
export const toAsciiDigits = (s: string): string => s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
  জানুয়ারি: 1,
  জানুয়ারী: 1,
  ফেব্রুয়ারি: 2,
  ফেব্রুয়ারী: 2,
  মার্চ: 3,
  এপ্রিল: 4,
  মে: 5,
  জুন: 6,
  জুলাই: 7,
  আগস্ট: 8,
  সেপ্টেম্বর: 9,
  অক্টোবর: 10,
  নভেম্বর: 11,
  ডিসেম্বর: 12,
};
const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
  রবিবার: 0,
  সোমবার: 1,
  মঙ্গলবার: 2,
  বুধবার: 3,
  বৃহস্পতিবার: 4,
  শুক্রবার: 5,
  শনিবার: 6,
};

/** Words that decide the type of the entry. */
const INCOME_WORDS =
  /\b(salary|income|received|receive|earned|earning|bonus|refund|interest|profit|commission|cashback|got paid|payout|dividend|rent received|freelance|payment received|credited|credit received|allowance|pocket money|pension|stipend)\b|বেতন|সেলারি|পেলাম|পেয়েছি|পাইলাম|পাইছি|পেয়ে|আয়|ইনকাম|বোনাস|সুদ|মুনাফা|লাভ|রিফান্ড|কমিশন|ক্যাশব্যাক|এসেছে|এসেছে|আসছে|জমা পেয়েছি|রিসিভ|ভাতা|পেনশন|উপার্জন|রোজগার/i;
const TRANSFER_WORDS =
  /\b(transfer|transferred|moved|move|top ?up|cash ?in|cash ?out|withdraw|withdrew|deposit|deposited|atm)\b|ট্রান্সফার|ক্যাশ ?আউট|ক্যাশ ?ইন|উত্তোলন|জমা দিলাম|জমা করলাম|জমা|তুলেছি|তুললাম|এটিএম|সরিয়েছি|পাঠিয়েছি নিজের/i;
const INVEST_WORDS =
  /\b(fdr|dps|invest|invested|investment|sanchayapatra|sanchaypatra|savings certificate|mutual fund|stock|stocks|shares?|bond|bonds|gold|sip)\b|বিনিয়োগ|ইনভেস্ট|ডিপিএস|এফডিআর|সঞ্চয়পত্র|সঞ্চয়|শেয়ার|স্টক|মিউচুয়াল ফান্ড|বন্ড|স্বর্ণ|সোনা কিনলাম/i;

/** Built-in word -> category-name hints. The first category whose name contains one of the `names` is used. */
const CATEGORY_HINTS: { words: RegExp; names: string[]; type: 'Expense' | 'Income' }[] = [
  {
    words:
      /\b(lunch|dinner|breakfast|snacks?|tea|coffee|biryani|restaurant|cafe|food|meal|pizza|burger|fuchka|iftar|sehri)\b|খাবার|দুপুরের|রাতের|নাস্তা|চা\b|কফি|রেস্টুরেন্ট/i,
    names: ['food', 'dining', 'eating'],
    type: 'Expense',
  },
  {
    words:
      /\b(grocery|groceries|bazar|bazaar|market|vegetables?|fish|meat|rice|dal|oil|fruits?)\b|বাজার|সবজি|মাছ|মাংস|চাল|ডাল/i,
    names: ['grocer', 'bazar', 'food'],
    type: 'Expense',
  },
  {
    words:
      /\b(rickshaw|rickshow|cng|uber|pathao|bus|train|taxi|fare|ride|metro|fuel|petrol|octane|diesel|parking|launch|ticket)\b|রিকশা|রিক্সা|বাস|ভাড়া|সিএনজি|পেট্রোল|অকটেন|ট্রেন/i,
    names: ['transport', 'travel', 'fuel', 'commut'],
    type: 'Expense',
  },
  {
    words: /\b(rent|house rent|flat)\b|বাসা ভাড়া|ভাড়া বাসা/i,
    names: ['rent', 'housing', 'home'],
    type: 'Expense',
  },
  {
    words:
      /\b(electricity|current bill|gas bill|water bill|wasa|desco|dpdc|internet|wifi|broadband|utility|utilities)\b|বিদ্যুৎ|গ্যাস বিল|পানির বিল|ইন্টারনেট|বিল\b/i,
    names: ['utilit', 'bill'],
    type: 'Expense',
  },
  {
    words:
      /\b(recharge|mobile data|data pack|top ?up|sim|minutes|gp|grameenphone|robi|banglalink|airtel)\b|রিচার্জ|ডাটা|মোবাইল/i,
    names: ['mobile', 'data', 'phone', 'utilit'],
    type: 'Expense',
  },
  {
    words:
      /\b(doctor|medicine|pharmacy|hospital|clinic|test|dental|health|vaccine)\b|ডাক্তার|ওষুধ|হাসপাতাল|ঔষধ/i,
    names: ['health', 'medical'],
    type: 'Expense',
  },
  {
    words:
      /\b(school|tuition|fee|fees|course|book|books|exam|college|university|class)\b|টিউশন|স্কুল|কোচিং|বই|ফি\b/i,
    names: ['education', 'school'],
    type: 'Expense',
  },
  {
    words: /\b(shopping|clothes|shirt|dress|shoes|bag|mall|amazon|daraz|gadget)\b|কেনাকাটা|জামা|জুতা|শার্ট/i,
    names: ['shopping', 'cloth'],
    type: 'Expense',
  },
  {
    words: /\b(movie|cinema|netflix|game|games|concert|party|outing|hangout|fun)\b|সিনেমা|ঘুরতে/i,
    names: ['entertain', 'fun', 'leisure'],
    type: 'Expense',
  },
  {
    words: /\b(gift|donation|charity|zakat|sadaqah|fitra|eid|wedding)\b|দান|যাকাত|সদকা|উপহার|ফিতরা/i,
    names: ['gift', 'donat', 'charity', 'family'],
    type: 'Expense',
  },
  {
    words: /\b(salon|haircut|barber|parlour|parlor|beauty)\b|সেলুন|পার্লার/i,
    names: ['personal', 'care'],
    type: 'Expense',
  },
  {
    words: /\b(bank charge|fee charged|vat|excise|service charge)\b|চার্জ/i,
    names: ['bank', 'charge', 'fee'],
    type: 'Expense',
  },
  { words: /\b(salary|wage|pay ?day)\b|বেতন/i, names: ['salary', 'job', 'wage'], type: 'Income' },
  {
    words: /\b(interest|profit|dividend|fdr|dps)\b|সুদ|মুনাফা/i,
    names: ['return', 'interest', 'invest', 'profit'],
    type: 'Income',
  },
  {
    words: /\b(freelance|client|project|upwork|fiverr|business|sales?)\b|ফ্রিল্যান্স/i,
    names: ['freelance', 'business', 'side', 'other income'],
    type: 'Income',
  },
];

/** Words that carry no information for the note. */
const FILLER = new Set([
  'for',
  'at',
  'on',
  'from',
  'to',
  'paid',
  'pay',
  'spent',
  'spend',
  'via',
  'using',
  'by',
  'with',
  'in',
  'the',
  'a',
  'an',
  'my',
  'of',
  'tk',
  'taka',
  'bdt',
  'was',
  'is',
  'got',
  'received',
  'transfer',
  'transferred',
  'টাকা',
  'দিয়ে',
  'খরচ',
  'দিলাম',
  'থেকে',
  'এ',
  'তে',
  'জন্য',
  'ধরো',
  'এর',
  'ও',
]);

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Splits a message into separate entries: new lines, ";" and "," (a comma only splits when both sides have a number). */
export function splitEntries(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split(/[\n;]+/)) {
    let carry = '';
    // Do not split inside amounts such as 1,200.
    for (const piece of line.split(/,(?!\d{3}(?!\d))/)) {
      carry = carry ? `${carry},${piece}` : piece;
      if (/[\d০-৯]/.test(piece)) {
        out.push(carry.trim());
        carry = '';
      }
    }
    // Words after the last number (for example "tea 20, bkash") belong to the previous entry.
    if (carry.trim()) {
      if (out.length) out[out.length - 1] = `${out[out.length - 1]} ${carry.trim()}`;
      else out.push(carry.trim());
    }
  }
  return out.filter(Boolean);
}

/** Finds and removes a date phrase. Returns the date (or null) and the text without it. */
export function extractDate(input: string, today: string): { date: string | null; rest: string } {
  let text = toAsciiDigits(input);
  const take = (re: RegExp, make: (m: RegExpMatchArray) => string | null): string | null => {
    const m = text.match(re);
    if (!m) return null;
    const date = make(m);
    if (!date) return null;
    text = text.replace(m[0], ' ');
    return date;
  };
  const iso = (y: number, mo: number, d: number): string | null => {
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? toIso(dt) : null;
  };
  const year = Number(today.slice(0, 4));
  /** A day-of-month without a year means the most recent such date (not in the future). */
  const recent = (mo: number, d: number): string | null => {
    let c = iso(year, mo, d);
    if (c && c > today) c = iso(year - 1, mo, d);
    return c;
  };
  let date: string | null = null;
  date =
    take(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/, (m) => iso(+m[1]!, +m[2]!, +m[3]!)) ??
    take(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/, (m) =>
      iso(m[3]!.length === 2 ? 2000 + +m[3]! : +m[3]!, +m[2]!, +m[1]!),
    ) ??
    take(/\b(\d{1,2})[/](\d{1,2})\b/, (m) => recent(+m[2]!, +m[1]!)) ??
    take(
      new RegExp(
        `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${Object.keys(MONTHS)
          .filter((k) => /^[a-z]/.test(k))
          .join('|')})\\b`,
        'i',
      ),
      (m) => recent(MONTHS[m[2]!.toLowerCase()]!, +m[1]!),
    ) ??
    take(
      new RegExp(
        `\\b(${Object.keys(MONTHS)
          .filter((k) => /^[a-z]/.test(k))
          .join('|')})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`,
        'i',
      ),
      (m) => recent(MONTHS[m[1]!.toLowerCase()]!, +m[2]!),
    ) ??
    take(
      new RegExp(
        `(\\d{1,2})\\s+(${Object.keys(MONTHS)
          .filter((k) => /^[^a-z]/.test(k))
          .join('|')})`,
      ),
      (m) => recent(MONTHS[m[2]!]!, +m[1]!),
    );
  if (date) return { date, rest: text };

  date =
    take(/\bday before yesterday\b|পরশু(?:দিন)? আগে|গত পরশু/i, () => addDays(today, -2)) ??
    take(/\b(\d{1,3})\s*days?\s*ago\b|(\d{1,3})\s*দিন আগে/i, (m) => addDays(today, -+(m[1] ?? m[2]!))) ??
    take(/\byesterday\b|গতকাল|গত কাল|কালকে রাতে|\bgestern\b/i, () => addDays(today, -1)) ??
    take(/\btoday\b|\bআজ\b|আজকে|\bnow\b/i, () => today) ??
    take(
      /\b(?:last|on|this)?\s*(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues?|wed|thur?s?|fri|sat)\b/i,
      (m) => {
        const target = WEEKDAYS[m[1]!.toLowerCase()]!;
        const dow = parseIso(today).getUTCDay();
        const back = (dow - target + 7) % 7;
        return addDays(today, -(back === 0 ? 7 : back));
      },
    ) ??
    take(/(রবিবার|সোমবার|মঙ্গলবার|বুধবার|বৃহস্পতিবার|শুক্রবার|শনিবার)/, (m) => {
      const target = WEEKDAYS[m[1]!]!;
      const back = (parseIso(today).getUTCDay() - target + 7) % 7;
      return addDays(today, -(back === 0 ? 7 : back));
    });
  return { date, rest: text };
}

const MULTIPLIER: Record<string, number> = {
  k: 1e3,
  thousand: 1e3,
  হাজার: 1e3,
  l: 1e5,
  lac: 1e5,
  lakh: 1e5,
  lakhs: 1e5,
  লাখ: 1e5,
  lacs: 1e5,
  m: 1e6,
  cr: 1e7,
  crore: 1e7,
  কোটি: 1e7,
};

/** Finds the amount. Returns it with the text that remains. A number next to ৳ / tk / taka wins; otherwise the last number. */
export function extractAmount(input: string): { amount: number | null; rest: string } {
  const text = toAsciiDigits(input).replace(/৳/g, ' ৳ ');
  type Cand = { value: number; start: number; end: number; marked: boolean };
  const cands: Cand[] = [];
  const units = Object.keys(MULTIPLIER).join('|');
  // A calculation such as 100+50 or 250*2.
  for (const m of text.matchAll(
    /(?<![\w.])\(?\d[\d,]*(?:\.\d+)?(?:\s*[+\-*/x×]\s*\(?\d[\d,]*(?:\.\d+)?\)?)+(?![\w.])/g,
  )) {
    const v = evalExpr(m[0]!.replace(/x/g, '*'));
    if (v !== null) cands.push({ value: v, start: m.index!, end: m.index! + m[0]!.length, marked: false });
  }
  const re = new RegExp(`(?<![\\w.])(\\d[\\d,]*(?:\\.\\d+)?|\\.\\d+)\\s*(${units})?(?![\\w])`, 'gi');
  for (const m of text.matchAll(re)) {
    const start = m.index!;
    const end = start + m[0]!.length;
    if (cands.some((c) => start >= c.start && start < c.end)) continue;
    const base = Number(m[1]!.replace(/,/g, ''));
    if (!Number.isFinite(base)) continue;
    const mult = m[2] ? (MULTIPLIER[m[2].toLowerCase()] ?? 1) : 1;
    cands.push({ value: base * mult, start, end, marked: false });
  }
  if (!cands.length) return { amount: null, rest: input };
  for (const c of cands) {
    const before = text.slice(Math.max(0, c.start - 6), c.start);
    const after = text.slice(c.end, c.end + 8);
    c.marked =
      /(৳|tk\.?|bdt|taka|টাকা)\s*$/i.test(before) || /^\s*(৳|\/-|tk\b|bdt\b|taka\b|টাকা)/i.test(after);
  }
  const chosen = cands.find((c) => c.marked) ?? cands[cands.length - 1]!;
  let tail = text.slice(chosen.end).replace(/^\s*(\/-|tk\b\.?|bdt\b|taka\b|টাকা)/i, '');
  let head = text.slice(0, chosen.start).replace(/(৳|tk\.?|bdt|taka|টাকা)\s*$/i, '');
  head = head.replace(/৳/g, ' ');
  tail = tail.replace(/৳/g, ' ');
  return { amount: Math.round(chosen.value * 100) / 100, rest: `${head} ${tail}` };
}

const wordRe = (w: string) =>
  new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}\\p{N}])`, 'iu');

/** Alias words people type for payment methods and wallets. */
const PAYMENT_ALIASES: [RegExp, string][] = [
  [/bkash|বিকাশ/i, 'bkash'],
  [/nagad|নগদ/i, 'nagad'],
  [/rocket|রকেট/i, 'rocket'],
  [/upay|উপায়/i, 'upay'],
  [/\bcash\b|ক্যাশ|হাতে/i, 'cash'],
  [/debit|ডেবিট/i, 'debit'],
  [/credit|ক্রেডিট/i, 'credit'],
  [/\bcard\b|কার্ড/i, 'card'],
];

export function parseEntry(raw: string, ctx: NlContext): NlDraft {
  const warnings: string[] = [];
  const { date, rest: afterDate } = extractDate(bnWordsToDigits(toAsciiDigits(raw)), ctx.today);
  const { amount, rest: afterAmount } = extractAmount(afterDate);
  let text = ` ${afterAmount} `;
  const lower = text.toLowerCase();

  // ---- Type
  let type: TxType = 'Expense';
  if (INCOME_WORDS.test(lower)) type = 'Income';
  if (INVEST_WORDS.test(lower)) type = 'Investment';
  if (TRANSFER_WORDS.test(lower)) type = 'Transfer';
  // "rent received" is income, "received" with a payment word like "salary" too; a bare "transfer" without two accounts stays a transfer only if two accounts are named.

  // ---- Accounts (longest names first so "City Bank Savings" wins over "City Bank")
  const accounts = [...ctx.accounts].sort((a, b) => b.name.length - a.name.length);
  const accountHits: { name: string; index: number }[] = [];
  for (const a of accounts) {
    const m = wordRe(a.name).exec(text);
    if (m) {
      accountHits.push({ name: a.name, index: m.index });
      text = text.replace(wordRe(a.name), ' ');
    }
  }
  accountHits.sort((a, b) => a.index - b.index);
  let account = '';
  let toAccount = '';
  if (accountHits.length) {
    const t0 = ` ${afterAmount.toLowerCase()} `;
    const idxTo = t0.search(/\s(to|into|এ|তে|এর|কে)\s/);
    if (type === 'Transfer' && accountHits.length >= 2) {
      const first = accountHits[0]!;
      const second = accountHits[1]!;
      const nameIdx = (n: string) => t0.indexOf(n.toLowerCase());
      const fromFirst = idxTo < 0 || nameIdx(first.name) < idxTo;
      account = fromFirst ? first.name : second.name;
      toAccount = fromFirst ? second.name : first.name;
    } else account = accountHits[0]!.name;
  }
  if (type === 'Transfer' && !toAccount) {
    type = INCOME_WORDS.test(lower)
      ? 'Income'
      : INVEST_WORDS.test(lower)
        ? 'Investment'
        : /\b(deposit|cash ?in)\b/.test(lower)
          ? 'Income'
          : 'Expense';
    if (type === 'Expense' && /\b(withdraw|cash ?out)\b/.test(lower))
      warnings.push(
        'Looks like a withdrawal. Name both accounts to record a transfer, e.g. "withdraw 2000 from city bank to cash".',
      );
  }

  // ---- Payment method
  let payment = '';
  const methods = ctx.payments.map((p) => p.name);
  const exact = methods.find((m) => wordRe(m).test(text));
  if (exact) {
    payment = exact;
    text = text.replace(wordRe(exact), ' ');
  } else {
    for (const [re, key] of PAYMENT_ALIASES) {
      if (!re.test(text)) continue;
      const found = methods.find((m) => m.toLowerCase().includes(key));
      if (found) {
        payment = found;
        text = text.replace(re, ' ');
        if (/নগদ/.test(raw) && key === 'nagad')
          warnings.push('"নগদ" can mean Cash or Nagad. Check the payment method.');
        break;
      }
    }
  }
  if (!payment && type !== 'Transfer') {
    // An account that is also a payment method (bKash, Cash) already says how it was paid.
    const same = methods.find((m) => accountHits.some((h) => norm(h.name) === norm(m)));
    if (same) payment = same;
  }
  if (payment && !account) {
    // A wallet such as bKash is usually also an account of the same name.
    const wallet = ctx.accounts.find((a) => norm(a.name) === norm(payment));
    if (wallet) account = wallet.name;
  }
  if (!account) account = ctx.defaultAccount || ctx.accounts[0]?.name || '';
  if (!payment && type !== 'Transfer') payment = ctx.defaultPayment;

  // ---- Note and category
  const words = text
    .replace(/[(){}\[\]"“”'’]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .filter((w) => !FILLER.has(w.toLowerCase()) && !/^[+\-*/=:.,]+$/.test(w));
  const note = words.join(' ').replace(/^\p{L}/u, (c) => c.toUpperCase());

  let category = '';
  const typedCats = ctx.categories.filter((c) => c.type === (type === 'Income' ? 'Income' : 'Expense'));
  if (type === 'Income' || type === 'Expense') {
    // 1) a category named in the text, 2) the Sheet's keyword rules, 3) built-in hints
    const named = [...typedCats]
      .sort((a, b) => b.name.length - a.name.length)
      .find((c) => wordRe(c.name).test(` ${afterAmount} `));
    if (named) category = named.name;
    if (!category && note) {
      const n = note.toLowerCase();
      let hit: KeywordRule | undefined;
      for (const r of ctx.rules) if (r.keyword && n.includes(r.keyword.toLowerCase())) hit = r;
      if (hit && typedCats.some((c) => c.name === hit!.category)) category = hit.category;
    }
    if (!category) {
      for (const h of CATEGORY_HINTS) {
        if (h.type !== (type === 'Income' ? 'Income' : 'Expense') || !h.words.test(lower)) continue;
        const match = typedCats.find((c) => h.names.some((n) => c.name.toLowerCase().includes(n)));
        if (match) {
          category = match.name;
          break;
        }
      }
    }
  }

  const complete = amount !== null && amount !== 0;
  if (!complete) warnings.push('No amount found. Type the amount, for example "lunch 250".');
  if (type === 'Income' && amount && amount > 0 && !category)
    warnings.push('Pick an income category if you want it in reports.');
  return {
    raw,
    type,
    amount: amount ?? 0,
    date: date ?? ctx.today,
    account,
    toAccount,
    category,
    payment,
    note: note || (type === 'Transfer' ? 'Transfer' : category || (type === 'Income' ? 'Income' : '')),
    warnings,
    complete,
  };
}

/** All entries in a message. */
export function parseEntries(text: string, ctx: NlContext): NlDraft[] {
  return splitEntries(text).map((part) => parseEntry(part, ctx));
}
