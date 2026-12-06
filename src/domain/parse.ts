import { AccountDef, PaymentMethod, TxType } from '@/types';

export interface Draft {
  type: TxType;
  amount?: number;
  account?: string;
  toAccount?: string;
  payment?: string;
  note: string;
  date?: string;
  hint?: string;
}
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const parseAmount = (s: string): number | undefined => {
  const m = s.match(/(\d[\d,]*(?:\.\d+)?)\s*(k|l|lac|lakh)?\b/i);
  if (!m) return undefined;
  const v = Number(m[1]!.replace(/,/g, ''));
  const u = (m[2] ?? '').toLowerCase();
  return u === 'k' ? v * 1e3 : u ? v * 1e5 : v;
};

/** "bkash 450 pathao" / "salary 85k bank" / "transfer 5000 bank to bkash" / "yesterday 300 lunch cash". Runs fully on-device. */
export function parseQuickEntry(
  text: string,
  accounts: AccountDef[],
  methods: PaymentMethod[],
  todayIso: string,
): Draft {
  const raw = text.trim();
  const lower = raw.toLowerCase();
  const draft: Draft = { type: 'Expense', note: '' };
  const hit = (n: string) => norm(lower).includes(norm(n));
  if (/\b(salary|received|got|income|earned|payout|bonus)\b/.test(lower)) draft.type = 'Income';
  if (/\b(transfer|moved|top ?up|send to own)\b/.test(lower)) draft.type = 'Transfer';
  if (/\b(dps|fdr|sanchay|invest)/.test(lower)) draft.type = 'Investment';
  draft.amount = parseAmount(raw.replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, ''));
  const found = accounts.filter((a) => hit(a.name));
  if (draft.type === 'Transfer') {
    const m = lower.match(/(.+?)\s+to\s+(.+)/);
    const from = m && accounts.find((a) => norm(m[1]!).includes(norm(a.name)));
    const to = m && accounts.find((a) => norm(m[2]!).includes(norm(a.name)));
    draft.account = (from ?? found[0])?.name;
    draft.toAccount = (to ?? found[1])?.name;
  } else draft.account = found[0]?.name;
  const pm = methods.find((p) => hit(p.name));
  if (pm) draft.payment = pm.name;
  if (/\byesterday\b/.test(lower))
    draft.date = new Date(Date.parse(todayIso + 'T00:00:00Z') - 86_400_000).toISOString().slice(0, 10);
  const stop = new Set(['yesterday', 'today', 'to', 'from', 'paid', 'spent', 'transfer', 'got', 'received']);
  const nameTokens = [...accounts.map((a) => a.name), ...methods.map((p) => p.name)].map(norm);
  draft.note = raw
    .split(/\s+/)
    .filter(
      (w) =>
        !/^\d[\d,.]*(k|l|lac|lakh)?$/i.test(w) && !stop.has(w.toLowerCase()) && !nameTokens.includes(norm(w)),
    )
    .join(' ')
    .replace(/^./, (c) => c.toUpperCase());
  return draft;
}

const OUT =
  /(sent|send money|paid|payment|cash ?out|purchase|debited|withdraw|bill pay|recharge|mobile recharge)/i;
const IN = /(received|credited|cash ?in|deposit|salary|refund|add money)/i;
/** Heuristic parser for bKash / Nagad / Rocket / bank SMS. The user always confirms the draft. */
export function parseSms(sms: string, accounts: AccountDef[], todayIso: string): Draft | null {
  const amt =
    sms.match(/(?:tk|bdt|৳)\.?\s*([\d,]+(?:\.\d+)?)/i) ??
    sms.match(/amount[:\s]+(?:tk|bdt|৳)?\.?\s*([\d,]+(?:\.\d+)?)/i);
  if (!amt) return null;
  const amount = Number(amt[1]!.replace(/,/g, ''));
  const type: TxType =
    IN.test(sms) && !OUT.test(sms.split(/received/i)[0] ?? '')
      ? 'Income'
      : OUT.test(sms)
        ? 'Expense'
        : IN.test(sms)
          ? 'Income'
          : 'Expense';
  const acct =
    accounts.find(
      (a) =>
        /bkash|nagad|rocket/.test(norm(a.name)) &&
        sms.toLowerCase().includes(
          norm(a.name)
            .replace(/[^a-z]/g, '')
            .slice(0, 5),
        ),
    ) ??
    accounts.find((a) =>
      ['bkash', 'nagad', 'rocket'].some((k) => sms.toLowerCase().includes(k) && norm(a.name).includes(k)),
    );
  const d = sms.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  const date = d ? `${d[3]}-${d[2]!.padStart(2, '0')}-${d[1]!.padStart(2, '0')}` : todayIso;
  const trx = sms.match(/trx\s*id[:\s]*([A-Z0-9]+)/i)?.[1];
  const party = sms.match(
    /(?:from|to)\s+([0-9]{11}|[A-Za-z][A-Za-z0-9 &.-]{2,30}?)(?=[.,]| Fee| Balance| at |$)/i,
  )?.[1];
  const verb = /cash ?out/i.test(sms)
    ? 'Cash out'
    : /recharge/i.test(sms)
      ? 'Recharge'
      : type === 'Income'
        ? 'Received'
        : 'Paid';
  return {
    type,
    amount,
    account: acct?.name,
    payment: acct?.name,
    date,
    note: [verb, party, trx ? `(${trx})` : ''].filter(Boolean).join(' '),
    hint: 'Parsed from SMS - please check',
  };
}
