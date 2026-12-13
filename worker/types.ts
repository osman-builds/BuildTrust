export type UserRole = 'client' | 'contractor' | 'mediator';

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

export const SUPPORTED_CURRENCIES: readonly SupportedCurrency[] = [
  'USD',
  'EUR',
  'GBP',
  'CHF',
  'AED',
  'KES',
  'UGX',
  'TZS',
  'RWF',
  'ETB',
  'ZAR',
  'CAD',
  'AUD',
  'SGD',
  'JPY',
] as const;

export const ZERO_DECIMAL_CURRENCIES = new Set<string>(['UGX', 'RWF', 'JPY']);

export function getCurrencyMinorDecimals(currency: string): 0 | 2 {
  return ZERO_DECIMAL_CURRENCIES.has(currency.toUpperCase()) ? 0 : 2;
}

export function formatIsoCurrencyAscii(amountMinor: number, currency = 'EUR'): string {
  const code = currency.toUpperCase();
  const decimals = getCurrencyMinorDecimals(code);
  const major = decimals === 0 ? amountMinor : amountMinor / 100;
  const formatted = major.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${code} ${formatted}`;
}

export type MilestoneStatus =
  | 'draft'
  | 'funded'
  | 'in_progress'
  | 'submitted'
  | 'disputed'
  | 'released';

export type VariationOrderStatus =
  | 'pending_ai'
  | 'awaiting_client'
  | 'approved'
  | 'rejected';

export type RiskLevel = 'low' | 'medium' | 'high';

export type EscrowAccountCode =
  | 'CLIENT_ESCROW'
  | 'CONTRACTOR_PAYABLE'
  | 'PLATFORM_HOLD';

export interface Env {
  DB: D1Database;
  AI?: Ai;
  ASSETS?: Fetcher;
  EVIDENCE_BUCKET?: R2Bucket;
  APP_ENV?: string;
  APP_URL?: string;
  AI_MODEL?: string;
  SESSION_SECRET?: string;
  MOCKPAY_WEBHOOK_SECRET?: string;
  EVIDENCE_SIGNING_SECRET?: string;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  avatar_url: string | null;
}

export interface SessionPayload {
  sub: number;
  email: string;
  role: UserRole;
  jti: string;
  iat: number;
  exp: number;
}

export interface AppVariables {
  user: AuthUser | null;
  session: SessionPayload | null;
  csrfToken: string | null;
  requestIp: string;
}

export interface AppBindings {
  Bindings: Env;
  Variables: AppVariables;
}

export interface ProjectRow {
  id: number;
  code: string;
  title: string;
  site_address: string;
  currency: string;
  total_contract_cents: number;
  status: string;
  cover_image_url: string | null;
  created_at: string;
}

export interface BoqItemRow {
  id: number;
  project_id: number;
  item_code: string;
  category: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price_cents: number;
  locked_at: string;
}

export interface MilestoneRow {
  id: number;
  project_id: number;
  sequence_no: number;
  title: string;
  description: string;
  amount_cents: number;
  status: MilestoneStatus;
  due_date: string | null;
  dispute_reason: string | null;
  version: number;
  updated_at: string;
}

export interface EvidenceFileRow {
  id: number;
  milestone_id: number;
  uploaded_by: number;
  storage_key: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  sha256_hash: string;
  captured_at: string;
  gps_note: string | null;
  preview_image_url: string | null;
  created_at: string;
}

export interface ScopeGuardFlag {
  type: 'duplicate_item' | 'markup_anomaly' | 'out_of_scope';
  severity: RiskLevel;
  boq_item_code: string | null;
  title: string;
  detail: string;
}

export interface AiScopeReviewRow {
  id: number;
  variation_order_id: number;
  provider: string;
  model: string;
  risk_level: RiskLevel;
  flags_json: string;
  summary: string;
  raw_verified: number;
  created_at: string;
}

export interface VariationOrderRow {
  id: number;
  project_id: number;
  milestone_id: number | null;
  vo_number: string;
  title: string;
  line_items_text: string;
  requested_cents: number;
  pdf_storage_key: string | null;
  status: VariationOrderStatus;
  client_note: string | null;
  version: number;
  created_at: string;
  decided_at: string | null;
}

function validateSecret(name: string, value: string | undefined): string {
  if (!value || value.length < 32 || value.startsWith('replace-with-')) {
    throw new Error(
      `FATAL: Cryptographic secret '${name}' is missing, too short (<32 chars), or uses a template placeholder.`
    );
  }
  return value;
}

// Ephemeral per-process random secrets generated ONLY for isolated test runs when env vars are omitted.
// Zero hardcoded secret literals exist anywhere in source code.
let ephemeralTestSecrets: {
  sessionSecret: string;
  mockPaySecret: string;
  evidenceSecret: string;
} | null = null;

function generateEphemeralHex(bytes = 32): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getSecrets(env: Env): {
  sessionSecret: string;
  mockPaySecret: string;
  evidenceSecret: string;
} {
  if (env.APP_ENV === 'test') {
    ephemeralTestSecrets ??= {
      sessionSecret: generateEphemeralHex(32),
      mockPaySecret: generateEphemeralHex(32),
      evidenceSecret: generateEphemeralHex(32),
    };
    return {
      sessionSecret: env.SESSION_SECRET || ephemeralTestSecrets.sessionSecret,
      mockPaySecret: env.MOCKPAY_WEBHOOK_SECRET || ephemeralTestSecrets.mockPaySecret,
      evidenceSecret: env.EVIDENCE_SIGNING_SECRET || ephemeralTestSecrets.evidenceSecret,
    };
  }

  return {
    sessionSecret: validateSecret('SESSION_SECRET', env.SESSION_SECRET),
    mockPaySecret: validateSecret('MOCKPAY_WEBHOOK_SECRET', env.MOCKPAY_WEBHOOK_SECRET),
    evidenceSecret: validateSecret('EVIDENCE_SIGNING_SECRET', env.EVIDENCE_SIGNING_SECRET),
  };
}
