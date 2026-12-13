export type SupportedCurrency =
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'CHF'
  | 'AED'
  | 'KES'
  | 'UGX'
  | 'TZS'
  | 'RWF'
  | 'ETB'
  | 'ZAR'
  | 'CAD'
  | 'AUD'
  | 'SGD'
  | 'JPY';

export type DisplayCurrencyPreference = 'deal' | 'auto' | SupportedCurrency;

export interface CurrencyMeta {
  code: SupportedCurrency;
  label: string;
  symbol: string;
  minorDigits: 0 | 2;
  /** Indicative reference units per 1 EUR for display-only conversion */
  perEur: number;
}

export const SUPPORTED_CURRENCIES: CurrencyMeta[] = [
  { code: 'EUR', label: 'EUR (€) — Euro', symbol: '€', minorDigits: 2, perEur: 1.0 },
  { code: 'USD', label: 'USD ($) — US Dollar', symbol: '$', minorDigits: 2, perEur: 1.08 },
  { code: 'GBP', label: 'GBP (£) — British Pound', symbol: '£', minorDigits: 2, perEur: 0.85 },
  { code: 'CHF', label: 'CHF — Swiss Franc', symbol: 'CHF', minorDigits: 2, perEur: 0.95 },
  { code: 'AED', label: 'AED — UAE Dirham', symbol: 'AED', minorDigits: 2, perEur: 3.97 },
  { code: 'KES', label: 'KES — Kenyan Shilling', symbol: 'KES', minorDigits: 2, perEur: 140.0 },
  { code: 'UGX', label: 'UGX — Ugandan Shilling', symbol: 'UGX', minorDigits: 0, perEur: 4000.0 },
  { code: 'TZS', label: 'TZS — Tanzanian Shilling', symbol: 'TZS', minorDigits: 2, perEur: 2850.0 },
  { code: 'RWF', label: 'RWF — Rwandan Franc', symbol: 'RWF', minorDigits: 0, perEur: 1460.0 },
  { code: 'ETB', label: 'ETB — Ethiopian Birr', symbol: 'ETB', minorDigits: 2, perEur: 136.0 },
  { code: 'ZAR', label: 'ZAR — South African Rand', symbol: 'ZAR', minorDigits: 2, perEur: 19.8 },
  { code: 'CAD', label: 'CAD ($) — Canadian Dollar', symbol: 'CA$', minorDigits: 2, perEur: 1.49 },
  { code: 'AUD', label: 'AUD ($) — Australian Dollar', symbol: 'A$', minorDigits: 2, perEur: 1.66 },
  { code: 'SGD', label: 'SGD ($) — Singapore Dollar', symbol: 'S$', minorDigits: 2, perEur: 1.45 },
  { code: 'JPY', label: 'JPY (¥) — Japanese Yen', symbol: '¥', minorDigits: 0, perEur: 164.0 },
];

const CURRENCY_MAP = new Map<SupportedCurrency, CurrencyMeta>(
  SUPPORTED_CURRENCIES.map((c) => [c.code, c])
);

export function normalizeCurrency(currency?: string | null): SupportedCurrency {
  const upper = (currency || 'EUR').toUpperCase() as SupportedCurrency;
  return CURRENCY_MAP.has(upper) ? upper : 'EUR';
}

export function getCurrencyMeta(currency?: string | null): CurrencyMeta {
  return CURRENCY_MAP.get(normalizeCurrency(currency))!;
}

export function detectAutoLocalCurrency(): SupportedCurrency {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const lang = (navigator.language || '').toUpperCase();
    if (tz.includes('Nairobi')) return 'KES';
    if (tz.includes('Kampala')) return 'UGX';
    if (tz.includes('Dar_es_Salaam')) return 'TZS';
    if (tz.includes('Kigali')) return 'RWF';
    if (tz.includes('Addis_Ababa')) return 'ETB';
    if (tz.includes('Johannesburg')) return 'ZAR';
    if (tz.includes('Dubai')) return 'AED';
    if (tz.includes('London') || lang.endsWith('-GB')) return 'GBP';
    if (tz.includes('Zurich') || lang.endsWith('-CH')) return 'CHF';
    if (tz.includes('Tokyo') || lang.endsWith('-JP')) return 'JPY';
    if (tz.includes('Singapore') || lang.endsWith('-SG')) return 'SGD';
    if (tz.includes('Sydney') || tz.includes('Melbourne') || lang.endsWith('-AU')) return 'AUD';
    if (tz.includes('Toronto') || tz.includes('Vancouver') || lang.endsWith('-CA')) return 'CAD';
    if (tz.startsWith('America/') || lang.endsWith('-US')) return 'USD';
    return 'EUR';
  } catch {
    return 'EUR';
  }
}

export function majorToMinorUnits(majorAmount: number, currency?: string | null): number {
  const meta = getCurrencyMeta(currency);
  return Math.round(majorAmount * Math.pow(10, meta.minorDigits));
}

export function minorToMajorUnits(minorAmount: number, currency?: string | null): number {
  const meta = getCurrencyMeta(currency);
  return minorAmount / Math.pow(10, meta.minorDigits);
}

/**
 * Formats an exact minor-unit amount in its settlement ISO-4217 currency.
 */
export function formatExactCurrency(minorAmount: number | null | undefined, currency?: string | null): string {
  const safe = typeof minorAmount === 'number' && Number.isFinite(minorAmount) ? minorAmount : 0;
  const meta = getCurrencyMeta(currency);
  const major = minorToMajorUnits(safe, meta.code);
  try {
    return new Intl.NumberFormat('en-IE', {
      style: 'currency',
      currency: meta.code,
      minimumFractionDigits: meta.minorDigits,
      maximumFractionDigits: meta.minorDigits,
    }).format(major);
  } catch {
    const formatted = new Intl.NumberFormat('en-IE', {
      minimumFractionDigits: meta.minorDigits,
      maximumFractionDigits: meta.minorDigits,
    }).format(Math.abs(major));
    return `${major < 0 ? '-' : ''}${meta.code} ${formatted}`;
  }
}

// Active global display currency preference synchronized by PreferencesProvider
let activeDisplayPref: DisplayCurrencyPreference = 'deal';

export function setActiveDisplayCurrencyPref(pref: DisplayCurrencyPreference): void {
  activeDisplayPref = pref;
}

export function resolveDisplayCurrency(
  dealCurrency: string | null | undefined,
  pref: DisplayCurrencyPreference = activeDisplayPref
): SupportedCurrency {
  if (pref === 'deal') return normalizeCurrency(dealCurrency);
  if (pref === 'auto') return detectAutoLocalCurrency();
  return normalizeCurrency(pref);
}

/**
 * Formats an escrow amount respecting the user's Display Currency Opt-Out preference.
 * When display currency differs from the deal's settlement currency, displays an indicative
 * conversion while preserving the exact settlement amount in parentheses for ledger clarity.
 */
export function formatMoney(
  minorAmount: number | null | undefined,
  dealCurrency?: string | null,
  overridePref?: DisplayCurrencyPreference
): string {
  const dealCode = normalizeCurrency(dealCurrency);
  const exact = formatExactCurrency(minorAmount, dealCode);
  const targetCode = resolveDisplayCurrency(dealCode, overridePref ?? activeDisplayPref);

  if (targetCode === dealCode) {
    return exact;
  }

  const safe = typeof minorAmount === 'number' && Number.isFinite(minorAmount) ? minorAmount : 0;
  const dealMeta = getCurrencyMeta(dealCode);
  const targetMeta = getCurrencyMeta(targetCode);
  const dealMajor = minorToMajorUnits(safe, dealCode);
  const convertedMajor = (dealMajor / dealMeta.perEur) * targetMeta.perEur;
  const convertedMinor = majorToMinorUnits(convertedMajor, targetCode);
  const convertedStr = formatExactCurrency(convertedMinor, targetCode);

  return `≈ ${convertedStr} (${exact})`;
}

export function formatBytes(bytes: number | null | undefined): string {
  const b = typeof bytes === 'number' && Number.isFinite(bytes) ? bytes : 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  let normalized = iso;
  if (!iso.includes('T')) {
    const suffix = iso.endsWith('Z') ? '' : 'Z';
    normalized = `${iso.replace(' ', 'T')}${suffix}`;
  }
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso.includes('T') ? iso : `${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function shortHash(hash: string | null | undefined, head = 12, tail = 8): string {
  if (!hash) return '—';
  if (hash.length <= head + tail + 3) return hash;
  return `${hash.slice(0, head)}…${hash.slice(-tail)}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const el = document.createElement('textarea');
      el.value = text;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.focus();
      el.select();
      const ok = document.execCommand('copy');
      el.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `bt-${Date.now()}-${hex}`;
}

export function defaultAvatarForRole(role?: string | null): string {
  if (role === 'contractor') return '/images/avatar-contractor.jpg';
  if (role === 'mediator') return '/images/avatar-mediator.jpg';
  return '/images/avatar-client.jpg';
}
