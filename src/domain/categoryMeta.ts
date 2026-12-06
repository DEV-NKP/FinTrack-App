/** Icons / groups for categories. Purely presentational: stored on the phone, never changes the Sheet. */
export type CategoryGroup =
  'Essentials' | 'Lifestyle' | 'Family & giving' | 'Money & debt' | 'Income' | 'Other';
const RULES: { test: RegExp; icon: string; group: CategoryGroup }[] = [
  { test: /grocer|food & g|supermarket/i, icon: 'cart-outline', group: 'Essentials' },
  { test: /dining|restaurant|eat|cafe/i, icon: 'silverware-fork-knife', group: 'Lifestyle' },
  { test: /fuel|vehicle|petrol|car\b/i, icon: 'gas-station-outline', group: 'Essentials' },
  { test: /commute|metro|bus/i, icon: 'train', group: 'Essentials' },
  { test: /transport|taxi|ride|uber/i, icon: 'car-outline', group: 'Essentials' },
  { test: /housing|rent|home & m|maintenance/i, icon: 'home-outline', group: 'Essentials' },
  { test: /utilit|electric|water|gas bill|internet/i, icon: 'flash-outline', group: 'Essentials' },
  { test: /mobile|phone|data/i, icon: 'cellphone', group: 'Essentials' },
  { test: /health|medic|doctor|pharm/i, icon: 'heart-pulse', group: 'Essentials' },
  { test: /kids|school|child/i, icon: 'human-child', group: 'Family & giving' },
  { test: /educat|tuition|course|book/i, icon: 'school-outline', group: 'Essentials' },
  { test: /pet/i, icon: 'paw', group: 'Lifestyle' },
  { test: /shopping|clothes|daraz/i, icon: 'shopping-outline', group: 'Lifestyle' },
  { test: /entertain|movie|game|cinema/i, icon: 'movie-open-outline', group: 'Lifestyle' },
  { test: /subscri|netflix|spotify/i, icon: 'television-play', group: 'Lifestyle' },
  { test: /personal care|salon|beauty/i, icon: 'content-cut', group: 'Lifestyle' },
  { test: /travel|trip|hotel|flight/i, icon: 'airplane', group: 'Lifestyle' },
  { test: /gift|family/i, icon: 'gift-outline', group: 'Family & giving' },
  { test: /donat|zakat|charity|religio/i, icon: 'hand-heart-outline', group: 'Family & giving' },
  { test: /emi|loan/i, icon: 'bank-outline', group: 'Money & debt' },
  { test: /insurance/i, icon: 'shield-check-outline', group: 'Money & debt' },
  { test: /bank charge|fee/i, icon: 'percent-outline', group: 'Money & debt' },
  { test: /salary|wage/i, icon: 'briefcase-outline', group: 'Income' },
  { test: /freelance/i, icon: 'laptop', group: 'Income' },
  { test: /business/i, icon: 'storefront-outline', group: 'Income' },
  { test: /bonus/i, icon: 'star-circle-outline', group: 'Income' },
  { test: /pocket|allowance/i, icon: 'piggy-bank-outline', group: 'Income' },
  { test: /pension|retire/i, icon: 'account-clock-outline', group: 'Income' },
  { test: /rental/i, icon: 'key-outline', group: 'Income' },
  { test: /invest|interest|dividend|return/i, icon: 'trending-up', group: 'Income' },
  { test: /gift received/i, icon: 'gift-open-outline', group: 'Income' },
  { test: /uncateg/i, icon: 'help-circle-outline', group: 'Other' },
  { test: /misc|other/i, icon: 'dots-horizontal-circle-outline', group: 'Other' },
];
export const categoryIcon = (name: string, override?: string): string =>
  override ?? RULES.find((r) => r.test.test(name))?.icon ?? 'tag-outline';
export const categoryGroup = (name: string): CategoryGroup =>
  RULES.find((r) => r.test.test(name))?.group ?? 'Other';
export const GROUP_ORDER: CategoryGroup[] = [
  'Essentials',
  'Lifestyle',
  'Family & giving',
  'Money & debt',
  'Income',
  'Other',
];

export const ICON_CHOICES = [
  'cart-outline',
  'silverware-fork-knife',
  'coffee-outline',
  'gas-station-outline',
  'car-outline',
  'train',
  'bus',
  'bike',
  'home-outline',
  'flash-outline',
  'water-outline',
  'wifi',
  'cellphone',
  'heart-pulse',
  'pill',
  'school-outline',
  'human-child',
  'paw',
  'shopping-outline',
  'tshirt-crew-outline',
  'movie-open-outline',
  'gamepad-variant-outline',
  'television-play',
  'music',
  'content-cut',
  'airplane',
  'gift-outline',
  'hand-heart-outline',
  'bank-outline',
  'shield-check-outline',
  'percent-outline',
  'briefcase-outline',
  'laptop',
  'storefront-outline',
  'piggy-bank-outline',
  'trending-up',
  'key-outline',
  'tools',
  'dumbbell',
  'baby-carriage',
  'tag-outline',
  'star-outline',
];
export const COLOR_CHOICES = [
  '#2F6BFF',
  '#7C5CFF',
  '#12B5A6',
  '#20B26B',
  '#F5A524',
  '#FF7A2F',
  '#F0508B',
  '#E5484D',
  '#00A2C7',
  '#8E4EC6',
];

export const accountIcon = (type: string, name = ''): string =>
  /bkash|nagad|rocket|upay/i.test(name)
    ? 'cellphone-nfc'
    : type === 'Cash'
      ? 'cash'
      : type === 'Bank'
        ? 'bank-outline'
        : 'wallet-outline';
export const paymentIcon = (name: string): string =>
  /cash/i.test(name)
    ? 'cash'
    : /credit/i.test(name)
      ? 'credit-card'
      : /debit|card/i.test(name)
        ? 'credit-card-outline'
        : /transfer|bank/i.test(name)
          ? 'bank-transfer'
          : /cheque/i.test(name)
            ? 'checkbook'
            : /bkash|nagad|rocket|upay/i.test(name)
              ? 'cellphone-nfc'
              : 'wallet-outline';
export const typeIcon = (t: string): string =>
  t === 'Income'
    ? 'arrow-down-circle-outline'
    : t === 'Expense'
      ? 'arrow-up-circle-outline'
      : t === 'Transfer'
        ? 'swap-horizontal-circle-outline'
        : 'sprout-outline';
