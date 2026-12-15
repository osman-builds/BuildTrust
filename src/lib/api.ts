import type {
  AiScopeReview,
  AuditLog,
  AuthSession,
  BoqItem,
  CreateBoqItemInput,
  CreateMilestoneInput,
  CreateProjectInput,
  EscrowAccountBalance,
  EvidenceFile,
  JournalEntry,
  LedgerSummary,
  Milestone,
  ProjectDetailBundle,
  ProjectMember,
  ProjectSummary,
  ScopeReviewFlag,
  User,
  UserRole,
  VariationOrder,
} from '../types';
import { defaultAvatarForRole, newIdempotencyKey } from './format';

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let csrfToken: string | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

export function getCsrfToken(): string | null {
  return csrfToken;
}

export function setOnUnauthorized(handler: (() => void) | null): void {
  onUnauthorizedHandler = handler;
}

export async function clearApiCache(): Promise<void> {
  try {
    if (typeof caches !== 'undefined') {
      await caches.delete('buildtrust-api-cache');
    }
  } catch {
    // Ignore cache API errors in private/restricted browsing contexts
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  formData?: FormData;
  idempotencyKey?: string;
  skipCsrf?: boolean;
  suppressUnauthorizedHook?: boolean;
}

function buildRequestHeaders(method: string, opts: RequestOptions): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (!opts.formData && opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (method !== 'GET' && !opts.skipCsrf && csrfToken) {
    headers['X-CSRF-Token'] = csrfToken;
  }
  if (opts.idempotencyKey) {
    headers['Idempotency-Key'] = opts.idempotencyKey;
  }
  return headers;
}

function buildRequestBody(opts: RequestOptions): BodyInit | undefined {
  if (opts.formData) return opts.formData;
  if (opts.body !== undefined) return JSON.stringify(opts.body);
  return undefined;
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  if (!text) return null;
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function shouldTriggerUnauthorized(status: number, path: string, suppress?: boolean): boolean {
  return (
    status === 401 &&
    !suppress &&
    !path.startsWith('/api/v1/auth/login') &&
    !path.startsWith('/api/v1/auth/register')
  );
}

function extractApiErrorMessage(
  res: Response,
  data: Record<string, unknown> | null
): string {
  let errMsg = `Request failed with status ${res.status}`;
  if (typeof data?.error === 'string' && data.error) {
    errMsg = data.error;
  } else if (typeof data?.message === 'string' && data.message) {
    errMsg = data.message;
  }
  if (res.status === 429) {
    const retryAfter = res.headers.get('Retry-After');
    if (retryAfter && !errMsg.toLowerCase().includes('retry')) {
      errMsg = `${errMsg} Please wait ${retryAfter}s before retrying.`;
    }
  }
  return errMsg;
}

async function apiRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const method = opts.method ?? 'GET';
  const res = await fetch(path, {
    method,
    credentials: 'include',
    headers: buildRequestHeaders(method, opts),
    body: buildRequestBody(opts),
  });

  const text = await res.text();
  const data = parseJsonObject(text);

  if (!res.ok) {
    if (shouldTriggerUnauthorized(res.status, path, opts.suppressUnauthorizedHook)) {
      setCsrfToken(null);
      onUnauthorizedHandler?.();
    }
    throw new ApiError(
      extractApiErrorMessage(res, data),
      res.status,
      typeof data?.code === 'string' ? data.code : undefined,
      data ?? text
    );
  }

  return (data ?? {}) as T;
}

function parseJsonSafe<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return val as T;
}

/**
 * Defense-in-depth URL sanitizer (SEC-17):
 * Allows only relative same-origin paths starting with a single '/' (blocks javascript:, data:, //evil.tld).
 */
export function sanitizeAppUrl(url: unknown, fallback: string): string {
  if (typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (/^\/(?!\/)[^\s"'<>\\]*$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function toStr(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean' || typeof val === 'bigint') {
    return `${val}`;
  }
  return fallback;
}

function toOptionalStr(val: unknown): string | undefined {
  const str = toStr(val);
  return str || undefined;
}

function toNullableStr(val: unknown): string | null {
  return toOptionalStr(val) ?? null;
}

function sanitizeUser(raw: Record<string, unknown>): User {
  const role = toStr(raw.role, 'client') as UserRole;
  const fallbackAvatar = defaultAvatarForRole(role);
  return {
    id: Number(raw.id),
    name: toStr(raw.name),
    email: toStr(raw.email),
    role,
    avatar_url: sanitizeAppUrl(raw.avatar_url, fallbackAvatar),
  };
}

function normalizeScopeReview(raw: Record<string, unknown> | null | undefined): AiScopeReview | null {
  if (!raw) return null;
  const flags = parseJsonSafe<ScopeReviewFlag[]>(raw.flags ?? raw.flags_json, []);
  return {
    id: Number(raw.id ?? 0),
    variation_order_id: Number(raw.variation_order_id ?? 0),
    provider: toStr(raw.provider, 'Cloudflare Workers AI'),
    model: toStr(raw.model, '@cf/meta/llama-3.3-70b-instruct-fp8-fast'),
    risk_level: toStr(raw.risk_level, 'medium').toLowerCase() as AiScopeReview['risk_level'],
    flags: Array.isArray(flags) ? flags : [],
    summary: toStr(raw.summary),
    raw_verified: raw.raw_verified !== undefined ? Boolean(raw.raw_verified) : true,
    created_at: toStr(raw.created_at, new Date().toISOString()),
  };
}

function normalizeVariationOrder(raw: Record<string, unknown>): VariationOrder {
  const reviewRaw = (raw.ai_review ?? raw.review ?? raw.latest_review) as
    | Record<string, unknown>
    | null
    | undefined;
  return {
    id: Number(raw.id),
    project_id: Number(raw.project_id),
    milestone_id:
      raw.milestone_id !== null && raw.milestone_id !== undefined ? Number(raw.milestone_id) : null,
    vo_number: toStr(raw.vo_number, `VO-${toStr(raw.id)}`),
    title: toStr(raw.title),
    line_items_text: toStr(raw.line_items_text),
    requested_cents: Number(raw.requested_cents ?? 0),
    status: toStr(raw.status, 'awaiting_client') as VariationOrder['status'],
    client_note: toNullableStr(raw.client_note),
    created_at: toStr(raw.created_at),
    decided_at: toNullableStr(raw.decided_at),
    ai_review: normalizeScopeReview(reviewRaw),
  };
}

function normalizeEvidence(raw: Record<string, unknown>): EvidenceFile {
  const id = Number(raw.id);
  const fallbackUrl = `/api/v1/evidence/${id}/file`;
  return {
    id,
    milestone_id: Number(raw.milestone_id),
    milestone_title: toOptionalStr(raw.milestone_title),
    milestone_sequence_no:
      raw.milestone_sequence_no !== undefined && raw.milestone_sequence_no !== null
        ? Number(raw.milestone_sequence_no)
        : undefined,
    uploaded_by: Number(raw.uploaded_by ?? 0),
    uploader_name: toOptionalStr(raw.uploader_name),
    uploader_role: toOptionalStr(raw.uploader_role) as UserRole | undefined,
    uploader_avatar: raw.uploader_avatar
      ? sanitizeAppUrl(raw.uploader_avatar, '/images/avatar-contractor.jpg')
      : null,
    original_name: toStr(raw.original_name, 'site-evidence.jpg'),
    mime_type: toStr(raw.mime_type, 'image/jpeg'),
    size_bytes: Number(raw.size_bytes ?? 0),
    sha256_hash: toStr(raw.sha256_hash),
    captured_at: toNullableStr(raw.captured_at),
    gps_note: toNullableStr(raw.gps_note),
    signed_url: sanitizeAppUrl(raw.signed_url ?? raw.preview_image_url, fallbackUrl),
    preview_image_url: raw.preview_image_url
      ? sanitizeAppUrl(raw.preview_image_url, '/images/site-demolition.jpg')
      : null,
    created_at: toStr(raw.created_at),
  };
}

function resolveNumericField(primary: unknown, secondary: unknown, fallback: number): number {
  if (primary !== undefined) return Number(primary);
  if (secondary !== undefined) return Number(secondary);
  return fallback;
}

function resolveBooleanField(primary: unknown, secondary: unknown, fallback: boolean): boolean {
  if (primary !== undefined) return Boolean(primary);
  if (secondary !== undefined) return Boolean(secondary);
  return fallback;
}

function normalizeLedgerAccounts(
  raw: Record<string, unknown> | null | undefined,
  accTotals: Map<string, { debit: number; credit: number }>
): EscrowAccountBalance[] {
  const balancesObj = raw?.balances as Record<string, number> | undefined;
  if (balancesObj && typeof balancesObj === 'object') {
    const orderedCodes: Array<'CLIENT_ESCROW' | 'CONTRACTOR_PAYABLE' | 'PLATFORM_HOLD'> = [
      'CLIENT_ESCROW',
      'CONTRACTOR_PAYABLE',
      'PLATFORM_HOLD',
    ];
    return orderedCodes.map((code) => {
      const sums = accTotals.get(code) ?? { debit: 0, credit: 0 };
      return {
        code,
        currency: toStr(raw?.currency, 'EUR'),
        debit_cents: sums.debit,
        credit_cents: sums.credit,
        balance_cents: Number(balancesObj[code] ?? 0),
      };
    });
  }
  if (Array.isArray(raw?.accounts)) {
    return (raw.accounts as Record<string, unknown>[]).map((a) => ({
      id: a.id !== undefined ? Number(a.id) : undefined,
      code: toStr(a.code, 'CLIENT_ESCROW') as EscrowAccountBalance['code'],
      currency: toStr(a.currency, 'EUR'),
      debit_cents: Number(a.debit_cents ?? a.total_debit_cents ?? 0),
      credit_cents: Number(a.credit_cents ?? a.total_credit_cents ?? 0),
      balance_cents: Number(a.balance_cents ?? 0),
    }));
  }
  return [];
}

function normalizeLedger(raw: Record<string, unknown> | null | undefined): LedgerSummary {
  const entriesRaw = Array.isArray(raw?.entries) ? (raw.entries as Record<string, unknown>[]) : [];

  const entries: JournalEntry[] = entriesRaw.map((e) => {
    const linesRaw = Array.isArray(e.lines) ? (e.lines as Record<string, unknown>[]) : [];
    return {
      id: Number(e.id),
      project_id: Number(e.project_id ?? 0),
      reference: toStr(e.reference),
      idempotency_key: toStr(e.idempotency_key),
      description: toStr(e.description),
      posted_at: toStr(e.posted_at),
      lines: linesRaw.map((l) => ({
        id: l.id !== undefined ? Number(l.id) : undefined,
        account_id: l.account_id !== undefined ? Number(l.account_id) : undefined,
        account_code: toStr(l.account_code ?? l.code),
        debit_cents: Number(l.debit_cents ?? 0),
        credit_cents: Number(l.credit_cents ?? 0),
      })),
    };
  });

  const accTotals = new Map<string, { debit: number; credit: number }>();
  for (const entry of entries) {
    for (const line of entry.lines) {
      const curr = accTotals.get(line.account_code) ?? { debit: 0, credit: 0 };
      curr.debit += line.debit_cents;
      curr.credit += line.credit_cents;
      accTotals.set(line.account_code, curr);
    }
  }

  const accounts = normalizeLedgerAccounts(raw, accTotals);
  const computedDebits = entries.reduce(
    (sum, entry) => sum + entry.lines.reduce((s, l) => s + l.debit_cents, 0),
    0
  );
  const computedCredits = entries.reduce(
    (sum, entry) => sum + entry.lines.reduce((s, l) => s + l.credit_cents, 0),
    0
  );

  const totalsObj = raw?.totals as Record<string, unknown> | undefined;
  const totalDebits = resolveNumericField(
    totalsObj?.total_debit_cents,
    raw?.total_debits_cents,
    computedDebits
  );
  const totalCredits = resolveNumericField(
    totalsObj?.total_credit_cents,
    raw?.total_credits_cents,
    computedCredits
  );
  const isBalanced = resolveBooleanField(
    totalsObj?.is_balanced,
    raw?.is_balanced,
    totalDebits === totalCredits
  );

  return {
    accounts,
    entries,
    total_debits_cents: totalDebits,
    total_credits_cents: totalCredits,
    is_balanced: isBalanced,
  };
}

function normalizeAuditLogs(rawList: unknown): AuditLog[] {
  if (!Array.isArray(rawList)) return [];
  return (rawList as Record<string, unknown>[]).map((a) => ({
    id: Number(a.id),
    project_id: a.project_id !== null && a.project_id !== undefined ? Number(a.project_id) : null,
    actor_id: a.actor_id !== null && a.actor_id !== undefined ? Number(a.actor_id) : null,
    actor_name: toNullableStr(a.actor_name),
    actor_role: toNullableStr(a.actor_role) as UserRole | null,
    actor_avatar: toNullableStr(a.actor_avatar),
    action: toStr(a.action),
    subject_type: toStr(a.subject_type),
    subject_id: a.subject_id !== null && a.subject_id !== undefined ? toStr(a.subject_id) : null,
    ip_address: toNullableStr(a.ip_address),
    meta: parseJsonSafe<Record<string, unknown>>(a.meta ?? a.meta_json, {}),
    created_at: toStr(a.created_at),
  }));
}

export const api = {
  async me(): Promise<AuthSession | null> {
    try {
      const res = await apiRequest<Record<string, unknown>>('/api/v1/auth/me', {
        suppressUnauthorizedHook: true,
      });
      const rawUser = res.user as Record<string, unknown> | undefined;
      if (!rawUser) return null;
      const token = toStr(res.csrf_token ?? res.csrfToken);
      setCsrfToken(token || null);
      return { user: sanitizeUser(rawUser), csrf_token: token };
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setCsrfToken(null);
        return null;
      }
      throw err;
    }
  },

  async login(email: string, password: string): Promise<AuthSession> {
    await clearApiCache();
    const res = await apiRequest<Record<string, unknown>>('/api/v1/auth/login', {
      method: 'POST',
      body: { email, password },
      skipCsrf: true,
    });
    const token = toStr(res.csrf_token ?? res.csrfToken);
    setCsrfToken(token || null);
    return {
      user: sanitizeUser((res.user ?? {}) as Record<string, unknown>),
      csrf_token: token,
    };
  },

  async demoLogin(
    role: UserRole,
    hubId?: string,
    projectId?: number
  ): Promise<AuthSession & { active_project_id?: number; hub_id?: string }> {
    await clearApiCache();
    const payload: Record<string, unknown> = { role };
    if (hubId) payload.hubId = hubId;
    if (projectId) payload.projectId = projectId;
    const res = await apiRequest<Record<string, unknown>>('/api/v1/auth/demo', {
      method: 'POST',
      body: payload,
      skipCsrf: true,
    });
    const token = toStr(res.csrf_token ?? res.csrfToken);
    setCsrfToken(token || null);
    const activeProjectId =
      typeof res.active_project_id === 'number' ? res.active_project_id : undefined;
    const resolvedHubId = typeof res.hub_id === 'string' ? res.hub_id : undefined;
    return {
      user: sanitizeUser((res.user ?? {}) as Record<string, unknown>),
      csrf_token: token,
      active_project_id: activeProjectId,
      hub_id: resolvedHubId,
    };
  },

  async register(params: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
  }): Promise<AuthSession> {
    await clearApiCache();
    const res = await apiRequest<Record<string, unknown>>('/api/v1/auth/register', {
      method: 'POST',
      body: params,
      skipCsrf: true,
    });
    const token = toStr(res.csrf_token ?? res.csrfToken);
    setCsrfToken(token || null);
    return {
      user: sanitizeUser((res.user ?? {}) as Record<string, unknown>),
      csrf_token: token,
    };
  },

  async logout(): Promise<void> {
    try {
      await apiRequest('/api/v1/auth/logout', {
        method: 'POST',
        suppressUnauthorizedHook: true,
      });
    } finally {
      setCsrfToken(null);
      await clearApiCache();
    }
  },

  async listProjects(): Promise<ProjectSummary[]> {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/projects');
    const items = (res.projects ?? res.data ?? []) as ProjectSummary[];
    return Array.isArray(items) ? items : [];
  },

  async createProject(payload: CreateProjectInput): Promise<ProjectSummary> {
    const res = await apiRequest<Record<string, unknown>>('/api/v1/projects', {
      method: 'POST',
      idempotencyKey: newIdempotencyKey(),
      body: payload,
    });
    return (res.project ?? res) as ProjectSummary;
  },

  async addBoqItem(projectId: number, payload: CreateBoqItemInput): Promise<BoqItem> {
    const res = await apiRequest<Record<string, unknown>>(`/api/v1/projects/${projectId}/boq`, {
      method: 'POST',
      idempotencyKey: newIdempotencyKey(),
      body: payload,
    });
    return (res.boq_item ?? res) as BoqItem;
  },

  async lockBoq(projectId: number): Promise<Record<string, unknown>> {
    return apiRequest<Record<string, unknown>>(`/api/v1/projects/${projectId}/boq/lock`, {
      method: 'POST',
      idempotencyKey: newIdempotencyKey(),
      body: {},
    });
  },

  async addMilestone(projectId: number, payload: CreateMilestoneInput): Promise<Milestone> {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/v1/projects/${projectId}/milestones`,
      {
        method: 'POST',
        idempotencyKey: newIdempotencyKey(),
        body: payload,
      }
    );
    return (res.milestone ?? res) as Milestone;
  },

  async getProjectBundle(projectId: number): Promise<ProjectDetailBundle> {
    const detailRes = await apiRequest<Record<string, unknown>>(`/api/v1/projects/${projectId}`);

    const rawProject = (detailRes.project ?? detailRes) as Record<string, unknown>;
    const project: ProjectSummary = {
      ...(rawProject as unknown as ProjectSummary),
      currency: toStr(rawProject.currency, 'EUR'),
      cover_image_url: sanitizeAppUrl(rawProject.cover_image_url, '/images/hero-renovation.jpg'),
    };
    const myRole = (detailRes.my_role ?? project.my_role ?? 'client') as UserRole;
    const rawMembers = (detailRes.members ?? []) as Array<Record<string, unknown>>;
    const members: ProjectMember[] = rawMembers.map((m) => {
      const mRole = toStr(m.role, 'client') as UserRole;
      const fallbackAvatar = defaultAvatarForRole(mRole);
      return {
        id: Number(m.id ?? m.user_id ?? 0),
        user_id: Number(m.user_id ?? m.id ?? 0),
        name: toStr(m.name),
        email: toStr(m.email),
        role: mRole,
        avatar_url: sanitizeAppUrl(m.avatar_url, fallbackAvatar),
        joined_at: toOptionalStr(m.joined_at),
      };
    });
    const boqItems = (detailRes.boq_items ?? detailRes.boq ?? []) as BoqItem[];
    const milestones = (detailRes.milestones ?? []) as Milestone[];

    const rawEvidence = (detailRes.evidence_files ?? detailRes.evidence ?? []) as Record<
      string,
      unknown
    >[];
    const evidence = Array.isArray(rawEvidence) ? rawEvidence.map(normalizeEvidence) : [];

    const rawVos = (detailRes.variation_orders ?? []) as Record<string, unknown>[];
    const variationOrders = Array.isArray(rawVos) ? rawVos.map(normalizeVariationOrder) : [];

    const ledgerSource = (detailRes.escrow ?? detailRes.ledger ?? null) as Record<
      string,
      unknown
    > | null;
    const ledger = normalizeLedger(ledgerSource);

    const auditLogs = normalizeAuditLogs(detailRes.audit_logs ?? []);

    return {
      project,
      my_role: myRole,
      members,
      boq_items: boqItems,
      milestones,
      evidence,
      variation_orders: variationOrders,
      ledger,
      audit_logs: auditLogs,
    };
  },

  async fundMilestoneMockPay(
    milestoneId: number,
    options?: { paymentMethod?: string; idempotencyKey?: string }
  ): Promise<Record<string, unknown>> {
    return apiRequest<Record<string, unknown>>(`/api/v1/sandbox/pay/${milestoneId}/checkout`, {
      method: 'POST',
      idempotencyKey: options?.idempotencyKey || newIdempotencyKey(),
      body: {
        payment_method: options?.paymentMethod || 'SEPA_INSTANT',
      },
    });
  },

  async startMilestone(milestoneId: number): Promise<Record<string, unknown>> {
    return apiRequest<Record<string, unknown>>(`/api/v1/milestones/${milestoneId}/start`, {
      method: 'POST',
      idempotencyKey: newIdempotencyKey(),
      body: {},
    });
  },

  async submitMilestone(milestoneId: number, note?: string): Promise<Record<string, unknown>> {
    return apiRequest<Record<string, unknown>>(`/api/v1/milestones/${milestoneId}/submit`, {
      method: 'POST',
      idempotencyKey: newIdempotencyKey(),
      body: { note: note || '' },
    });
  },

  async releaseMilestone(
    milestoneId: number,
    idempotencyKey?: string
  ): Promise<Record<string, unknown>> {
    return apiRequest<Record<string, unknown>>(`/api/v1/milestones/${milestoneId}/release`, {
      method: 'POST',
      idempotencyKey: idempotencyKey || newIdempotencyKey(),
      body: {},
    });
  },

  async disputeMilestone(milestoneId: number, reason: string): Promise<Record<string, unknown>> {
    return apiRequest<Record<string, unknown>>(`/api/v1/milestones/${milestoneId}/dispute`, {
      method: 'POST',
      idempotencyKey: newIdempotencyKey(),
      body: { reason },
    });
  },

  async resolveDispute(
    milestoneId: number,
    decision: 'release' | 'refund',
    note: string
  ): Promise<Record<string, unknown>> {
    return apiRequest<Record<string, unknown>>(`/api/v1/milestones/${milestoneId}/resolve`, {
      method: 'POST',
      idempotencyKey: newIdempotencyKey(),
      body: {
        decision: decision === 'release' ? 'release' : 'refund_to_escrow',
        note,
      },
    });
  },

  async uploadEvidence(params: {
    milestoneId: number;
    file: File | Blob;
    fileName?: string;
    gpsNote: string;
    capturedAt?: string;
    idempotencyKey?: string;
  }): Promise<EvidenceFile> {
    const fd = new FormData();
    if (params.file instanceof File) {
      fd.append('file', params.file);
    } else {
      fd.append('file', params.file, params.fileName || 'site-proof.jpg');
    }
    fd.append('gps_note', params.gpsNote);
    fd.append('captured_at', params.capturedAt || new Date().toISOString());

    const res = await apiRequest<Record<string, unknown>>(
      `/api/v1/milestones/${params.milestoneId}/evidence`,
      {
        method: 'POST',
        formData: fd,
        idempotencyKey: params.idempotencyKey || newIdempotencyKey(),
      }
    );
    const raw = (res.evidence ?? res) as Record<string, unknown>;
    return normalizeEvidence(raw);
  },

  async createVariationOrder(
    projectId: number,
    payload: {
      milestone_id?: number | null;
      title: string;
      line_items_text: string;
      requested_cents: number;
    }
  ): Promise<VariationOrder> {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/v1/projects/${projectId}/variation-orders`,
      {
        method: 'POST',
        idempotencyKey: newIdempotencyKey(),
        body: payload,
      }
    );
    const raw = (res.variation_order ?? res) as Record<string, unknown>;
    if (res.ai_review && !raw.ai_review) {
      raw.ai_review = res.ai_review;
    }
    return normalizeVariationOrder(raw);
  },

  async reanalyzeVariationOrder(voId: number): Promise<VariationOrder> {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/v1/variation-orders/${voId}/reanalyze`,
      {
        method: 'POST',
        idempotencyKey: newIdempotencyKey(),
        body: {},
      }
    );
    const raw = (res.variation_order ?? res) as Record<string, unknown>;
    if (res.ai_review && !raw.ai_review) {
      raw.ai_review = res.ai_review;
    }
    return normalizeVariationOrder(raw);
  },

  async decideVariationOrder(
    voId: number,
    decision: 'approved' | 'rejected',
    clientNote: string
  ): Promise<VariationOrder> {
    const res = await apiRequest<Record<string, unknown>>(
      `/api/v1/variation-orders/${voId}/decision`,
      {
        method: 'POST',
        idempotencyKey: newIdempotencyKey(),
        body: { decision, client_note: clientNote },
      }
    );
    const raw = (res.variation_order ?? res) as Record<string, unknown>;
    return normalizeVariationOrder(raw);
  },

  certificateUrl(milestoneId: number): string {
    return `/api/v1/milestones/${milestoneId}/certificate`;
  },
};
