import { Hono, type Context } from 'hono';
import {
  attachAuthContext,
  buildClearSessionCookie,
  buildSessionCookie,
  createSessionForUser,
  requireAuth,
  requireCsrf,
  requireProjectMember,
  shouldUseSecureCookie,
} from './lib/auth';
import { hashPassword, verifyCsrfToken, verifyPassword } from './lib/crypto';
import { rateLimit, securityHeaders } from './middleware/security';
import {
  checkIdempotency,
  ensureProjectEscrowAccounts,
  EscrowBalanceError,
  getProjectEscrowSummary,
  MAX_SAFE_MONEY_CENTS,
  saveIdempotency,
  writeAuditLog,
} from './domains/escrow';
import {
  MilestoneTransitionError,
  transitionMilestone,
} from './domains/milestones';
import {
  ensureHubProjectAndPersonaInDb,
  getHubIdByProjectCode,
} from './domains/hubProjects';
import { recordSecurityIncident } from './domains/incidentResponse';
import {
  MOCKPAY_MAX_BODY_BYTES,
  processMockPayFunding,
  signMockPayPayload,
  verifyMockPaySignature,
  type MockPayWebhookPayload,
} from './domains/mockpay';
import {
  computeEvidenceSha256,
  createSignedEvidenceUrl,
  EvidenceValidationError,
  MAX_D1_EVIDENCE_BYTES,
  MAX_EVIDENCE_BYTES,
  readEvidenceBytes,
  sanitizeFilename,
  storeEvidenceBytes,
  validateEvidenceUpload,
  verifySignedEvidenceParams,
} from './domains/evidence';
import { analyzeVariationOrderScope } from './domains/scopeGuard';
import { generateMilestoneCertificatePdf } from './domains/pdf';
import {
  buildOpenApiSpec,
  renderApiDocsHtml,
  renderApiDocsScript,
} from './domains/openapi';
import {
  getSecrets,
  SUPPORTED_CURRENCIES,
  type AiScopeReviewRow,
  type AppBindings,
  type AuthUser,
  type BoqItemRow,
  type Env,
  type EvidenceFileRow,
  type MilestoneRow,
  type ProjectRow,
  type ScopeGuardFlag,
  type SupportedCurrency,
  type UserRole,
  type VariationOrderRow,
} from './types';

const MAX_MONEY_CENTS = MAX_SAFE_MONEY_CENTS;
const MAX_BOQ_QUANTITY = 1_000_000;
const IDEMPOTENCY_KEY_REGEX = /^[\x21-\x7E]{1,128}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_PAYMENT_METHODS = new Set([
  'SEPA_INSTANT',
  'SWIFT_WIRE',
  'MOBILE_ESCROW',
  'CARD_VISA',
  'MockPay-SEPA',
  'MockPay-SWIFT',
]);

function readString(raw: unknown, fallback = ''): string {
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'number' || typeof raw === 'boolean') return `${raw}`;
  return fallback;
}

function normalizeDueDate(raw: unknown): string | null {
  if (!raw) return null;
  const str = readString(raw).trim().slice(0, 32);
  return ISO_DATE_REGEX.test(str) ? str : null;
}

function normalizePaymentMethod(raw: unknown): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  return ALLOWED_PAYMENT_METHODS.has(str) ? str : 'SEPA_INSTANT';
}

/**
 * Privacy-preserving IP anonymizer for public portfolio production deployments:
 * preserves RFC-5737 documentation fixtures (198.51.100.x, 203.0.113.x, 192.0.2.x)
 * and masks real public visitor IPs to /24 (IPv4) or /48 (IPv6) so visitors switching
 * to the Mediator demo role never see another visitor's exact IP address.
 */
function sanitizeAuditIp(ip: string, appEnv?: string): string {
  const trimmed = (ip || '0.0.0.0').trim();
  if (appEnv !== 'production') return trimmed;
  if (
    trimmed.startsWith('198.51.100.') ||
    trimmed.startsWith('203.0.113.') ||
    trimmed.startsWith('192.0.2.') ||
    trimmed === '127.0.0.1'
  ) {
    return trimmed;
  }
  const v4 = trimmed.split('.');
  if (v4.length === 4 && v4.every((part) => /^\d{1,3}$/.test(part))) {
    return `${v4[0]}.${v4[1]}.${v4[2]}.0`;
  }
  if (trimmed.includes(':')) {
    const groups = trimmed.split(':').slice(0, 3).join(':');
    return `${groups}::`;
  }
  return '0.0.0.0';
}
const ALLOWED_SEED_PREVIEW_IMAGES: Record<string, string> = {
  '/images/hero-renovation.jpg': '/images/hero-renovation.jpg',
  '/images/site-demolition.jpg': '/images/site-demolition.jpg',
  '/images/site-tiling-plumbing.jpg': '/images/site-tiling-plumbing.jpg',
  '/images/site-carpentry-electrical.jpg': '/images/site-carpentry-electrical.jpg',
  '/images/site-handover-living.jpg': '/images/site-handover-living.jpg',
  '/images/sites/site-01.jpg': '/images/sites/site-01.jpg',
  '/images/sites/site-02.jpg': '/images/sites/site-02.jpg',
  '/images/sites/site-03.jpg': '/images/sites/site-03.jpg',
  '/images/sites/site-04.jpg': '/images/sites/site-04.jpg',
  '/images/sites/site-06.jpg': '/images/sites/site-06.jpg',
  '/images/sites/site-07.jpg': '/images/sites/site-07.jpg',
  '/images/sites/site-08.jpg': '/images/sites/site-08.jpg',
  '/images/sites/site-09.jpg': '/images/sites/site-09.jpg',
  '/images/sites/site-12.jpg': '/images/sites/site-12.jpg',
  '/images/sites/site-13.jpg': '/images/sites/site-13.jpg',
  '/images/sites/site-14.jpg': '/images/sites/site-14.jpg',
  '/images/sites/site-15.jpg': '/images/sites/site-15.jpg',
  '/images/sites/site-16.jpg': '/images/sites/site-16.jpg',
  '/images/sites/site-17.jpg': '/images/sites/site-17.jpg',
  '/images/sites/site-18.jpg': '/images/sites/site-18.jpg',
  '/images/sites/site-19.jpg': '/images/sites/site-19.jpg',
  '/images/sites/site-20.jpg': '/images/sites/site-20.jpg',
  '/images/sites/site-21.jpg': '/images/sites/site-21.jpg',
  '/images/sites/site-22.jpg': '/images/sites/site-22.jpg',
  '/images/sites/site-24.jpg': '/images/sites/site-24.jpg',
  '/images/sites/site-25.jpg': '/images/sites/site-25.jpg',
  '/images/sites/site-26.jpg': '/images/sites/site-26.jpg',
  '/images/sites/site-29.jpg': '/images/sites/site-29.jpg',
};
const SAFE_PREVIEW_IMAGE_REGEX = /^\/images\/(?:sites\/)?[a-zA-Z0-9._-]+$/;

function isValidEmail(email: string): boolean {
  if (email.length < 5 || email.length > 254 || /\s/.test(email)) return false;
  const atIdx = email.indexOf('@');
  if (atIdx <= 0 || atIdx !== email.lastIndexOf('@')) return false;
  const domain = email.slice(atIdx + 1);
  const dotIdx = domain.indexOf('.');
  return dotIdx > 0 && dotIdx < domain.length - 1;
}
const DUMMY_PASSWORD_HASH =
  'pbkdf2_sha256$100000$00112233445566778899aabbccddeeff$00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff';

function isValidIdempotencyKey(key: string | undefined): key is string {
  return typeof key === 'string' && IDEMPOTENCY_KEY_REGEX.test(key);
}

function maskEmailForConfidentiality(email: string): string {
  const atIdx = email.indexOf('@');
  if (atIdx <= 0) return '***';
  const local = email.slice(0, atIdx);
  const domain = email.slice(atIdx + 1);
  return `${local[0]}***@${domain}`;
}

function parsePositiveInt(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : -1;
}

function getRolePermissions(role: UserRole): string[] {
  switch (role) {
    case 'client':
      return [
        'project:create',
        'boq:author',
        'boq:lock',
        'milestone:create',
        'milestone:fund',
        'milestone:release',
        'vo:decide',
        'dispute:open',
        'evidence:upload',
        'directory:read',
      ];
    case 'contractor':
      return [
        'boq:author',
        'milestone:start',
        'milestone:submit',
        'evidence:upload',
        'vo:submit',
        'dispute:open',
        'directory:read',
      ];
    case 'mediator':
      return [
        'dispute:arbitrate',
        'audit:full_compliance',
        'evidence:inspect',
        'directory:compliance',
      ];
  }
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface ValidatedBoqDraft {
  item_code: string;
  category: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price_cents: number;
}

interface ValidatedMilestoneDraft {
  title: string;
  description: string;
  amount_cents: number;
  due_date: string | null;
}

function validateProjectBoqItems(
  rawInput: unknown
): { ok: true; items: ValidatedBoqDraft[] } | { ok: false; error: string } {
  const rawBoq = Array.isArray(rawInput) ? rawInput.slice(0, 50) : [];
  const validatedBoq: ValidatedBoqDraft[] = [];
  const seenBoqCodes = new Set<string>();

  for (let i = 0; i < rawBoq.length; i++) {
    const item = rawBoq[i] as Record<string, unknown>;
    const itemCode = (readString(item.item_code) || `BOQ-${String(i + 1).padStart(2, '0')}`)
      .trim()
      .toUpperCase()
      .slice(0, 32);
    const category = readString(item.category).trim().slice(0, 100);
    const description = readString(item.description).trim().slice(0, 400);
    const quantity = Number(item.quantity);
    const unit = (readString(item.unit) || 'lump sum').trim().slice(0, 40);
    const unitPriceCents = Number(item.unit_price_cents);
    const lineTotal = Math.round(quantity * unitPriceCents);

    const invalid =
      !itemCode ||
      seenBoqCodes.has(itemCode) ||
      category.length < 2 ||
      description.length < 3 ||
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      quantity > MAX_BOQ_QUANTITY ||
      !Number.isSafeInteger(unitPriceCents) ||
      unitPriceCents < 0 ||
      unitPriceCents > MAX_MONEY_CENTS ||
      !Number.isSafeInteger(lineTotal) ||
      lineTotal > MAX_MONEY_CENTS;

    if (invalid) {
      return { ok: false, error: `Invalid BOQ item at index ${i}` };
    }
    seenBoqCodes.add(itemCode);
    validatedBoq.push({
      item_code: itemCode,
      category,
      description,
      quantity,
      unit,
      unit_price_cents: unitPriceCents,
    });
  }
  return { ok: true, items: validatedBoq };
}

function validateProjectMilestones(
  rawInput: unknown
): { ok: true; items: ValidatedMilestoneDraft[] } | { ok: false; error: string } {
  const rawMilestones = Array.isArray(rawInput) ? rawInput.slice(0, 30) : [];
  const validatedMilestones: ValidatedMilestoneDraft[] = [];

  for (let i = 0; i < rawMilestones.length; i++) {
    const ms = rawMilestones[i] as Record<string, unknown>;
    const msTitle = readString(ms.title).trim().slice(0, 160);
    const msDesc = readString(ms.description).trim().slice(0, 500);
    const amountCents = Number(ms.amount_cents);
    const dueDate = normalizeDueDate(ms.due_date);

    if (
      msTitle.length < 3 ||
      msDesc.length < 3 ||
      !Number.isSafeInteger(amountCents) ||
      amountCents <= 0 ||
      amountCents > MAX_MONEY_CENTS
    ) {
      return { ok: false, error: `Invalid milestone at index ${i}` };
    }
    validatedMilestones.push({
      title: msTitle,
      description: msDesc,
      amount_cents: amountCents,
      due_date: dueDate,
    });
  }
  return { ok: true, items: validatedMilestones };
}

async function resolveEvidenceIdempotency(
  c: Context<AppBindings>,
  userId: number,
  routeKey: string
): Promise<
  | { ok: true; idempotencyKey?: string }
  | { ok: false; response: Response }
> {
  const idempotencyKey = c.req.header('idempotency-key')?.trim();
  if (idempotencyKey !== undefined && idempotencyKey !== '' && !isValidIdempotencyKey(idempotencyKey)) {
    return {
      ok: false,
      response: c.json(
        { error: 'Invalid Idempotency-Key header format', code: 'INVALID_IDEMPOTENCY_KEY' },
        400
      ),
    };
  }
  if (!idempotencyKey) return { ok: true };

  const cached = await checkIdempotency(c.env.DB, idempotencyKey, userId, routeKey);
  if (cached.conflict) {
    return {
      ok: false,
      response: c.json(
        { error: 'Idempotency-Key already used on another request', code: 'IDEMPOTENCY_KEY_REUSE' },
        409
      ),
    };
  }
  if (cached.hit && cached.statusCode) {
    c.header('X-Idempotency-Replayed', 'true');
    return {
      ok: false,
      response: c.json(cached.body as Record<string, unknown>, cached.statusCode as 201),
    };
  }
  return { ok: true, idempotencyKey };
}

function readOptionalFormText(
  formData: FormData,
  key: string,
  maxLen: number
): string | null {
  const raw = formData.get(key);
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

async function parseMultipartEvidenceUpload(
  c: Context<AppBindings>,
  maxAllowedBytes: number
): Promise<
  | {
      ok: true;
      bytes: Uint8Array;
      validated: ReturnType<typeof validateEvidenceUpload>;
      capturedAt: string;
      gpsNote: string | null;
    }
  | { ok: false; response: Response }
> {
  const contentLength = Number(c.req.header('content-length') || '0');
  const maxMb = (maxAllowedBytes / (1024 * 1024)).toFixed(0);
  if (Number.isFinite(contentLength) && contentLength > maxAllowedBytes + 128 * 1024) {
    return {
      ok: false,
      response: c.json(
        { error: `File exceeds maximum allowed size of ${maxMb} MB.`, code: 'FILE_TOO_LARGE' },
        413
      ),
    };
  }

  const formData = await c.req.formData().catch(() => null);
  if (!formData) {
    return {
      ok: false,
      response: c.json({ error: 'Expected multipart/form-data upload', code: 'BAD_REQUEST' }, 400),
    };
  }

  const fileEntry = formData.get('file');
  if (!fileEntry || typeof fileEntry === 'string') {
    return {
      ok: false,
      response: c.json(
        { error: 'Missing file field in multipart upload', code: 'VALIDATION_ERROR' },
        422
      ),
    };
  }

  const uploadedFile = fileEntry as File;
  if (typeof uploadedFile.size === 'number' && uploadedFile.size > maxAllowedBytes) {
    return {
      ok: false,
      response: c.json(
        { error: `File exceeds maximum allowed size of ${maxMb} MB.`, code: 'FILE_TOO_LARGE' },
        413
      ),
    };
  }

  const bytes = new Uint8Array(await uploadedFile.arrayBuffer());
  let validated: ReturnType<typeof validateEvidenceUpload>;
  try {
    validated = validateEvidenceUpload(bytes, uploadedFile.name || 'upload.bin', maxAllowedBytes);
  } catch (err) {
    if (err instanceof EvidenceValidationError) {
      return { ok: false, response: c.json({ error: err.message, code: err.code }, err.statusCode) };
    }
    throw err;
  }

  const capturedAt = readOptionalFormText(formData, 'captured_at', 64) ?? new Date().toISOString();
  const gpsNote = readOptionalFormText(formData, 'gps_note', 240);

  return { ok: true, bytes, validated, capturedAt, gpsNote };
}

function validateVariationOrderPayload(body: {
  title?: string;
  line_items_text?: string;
  requested_cents?: number;
  milestone_id?: number | null;
}):
  | { ok: true; title: string; lineItemsText: string; requestedCents: number; milestoneId: number | null }
  | { ok: false; error: string; code: string } {
  const title = String(body.title || '').trim().slice(0, 180);
  const lineItemsText = String(body.line_items_text || '').trim().slice(0, 5000);
  const requestedCents = Number(body.requested_cents);
  const hasMilestoneId =
    body.milestone_id !== undefined &&
    body.milestone_id !== null &&
    String(body.milestone_id).trim() !== '';
  const milestoneId = hasMilestoneId ? parsePositiveInt(String(body.milestone_id)) : null;

  if (hasMilestoneId && milestoneId === -1) {
    return {
      ok: false,
      error: 'milestone_id must be a valid positive integer or null',
      code: 'INVALID_MILESTONE_ID',
    };
  }
  if (title.length < 3 || lineItemsText.length < 5) {
    return {
      ok: false,
      error: 'Variation title and line_items_text are required',
      code: 'VALIDATION_ERROR',
    };
  }
  if (
    !Number.isSafeInteger(requestedCents) ||
    requestedCents <= 0 ||
    requestedCents > MAX_MONEY_CENTS
  ) {
    return {
      ok: false,
      error: 'requested_cents must be a positive safe integer within contract limits',
      code: 'VALIDATION_ERROR',
    };
  }
  return { ok: true, title, lineItemsText, requestedCents, milestoneId };
}

export function createApp() {
  const app = new Hono<AppBindings>();

  // Global error handler — always return clean JSON for /api/* routes (never leak stack traces)
  app.onError((err, c) => {
    console.error('[BuildTrust Worker Error]', err);
    if (c.req.path.startsWith('/api/')) {
      return c.json(
        { error: 'Internal server error', code: 'INTERNAL_ERROR' },
        500
      );
    }
    return c.text('Internal Server Error', 500);
  });

  // Global security headers & auth session extraction
  app.use('*', securityHeaders);
  app.use('*', attachAuthContext);

  // ---------------------------------------------------------------------------
  // System & OpenAPI Documentation
  // ---------------------------------------------------------------------------
  // Minimal public health endpoint — never expose internal storage topology or runtime bindings
  app.get('/api/v1/health', (c) => {
    return c.json({
      status: 'ok',
      service: 'buildtrust-api',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/openapi.json', (c) => {
    const baseUrl = c.env.APP_URL || new URL(c.req.url).origin;
    return c.json(buildOpenApiSpec(baseUrl));
  });

  app.get('/docs/api', (c) => {
    return c.html(renderApiDocsHtml());
  });

  app.get('/docs/api.js', (c) => {
    return c.body(renderApiDocsScript(), 200, {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    });
  });

  // ---------------------------------------------------------------------------
  // Authentication (PBKDF2-SHA256 + HS256 HttpOnly JWT + CSRF)
  // ---------------------------------------------------------------------------
  app.use('/api/v1/auth/*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'private, no-store');
  });

  app.post(
    '/api/v1/auth/register',
    rateLimit({ bucket: 'auth_register', maxRequests: 15, windowSeconds: 60 }),
    async (c) => {
      const body = await c.req.json<{
        name?: string;
        email?: string;
        password?: string;
        role?: string;
      }>().catch(() => null);

      if (!body) {
        return c.json({ error: 'Invalid JSON request body', code: 'BAD_REQUEST' }, 400);
      }

      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const role = (body.role || 'client') as UserRole;

      if (name.length < 2 || name.length > 100) {
        return c.json({ error: 'Name must be between 2 and 100 characters', code: 'VALIDATION_ERROR' }, 422);
      }
      if (!isValidEmail(email)) {
        return c.json({ error: 'Valid email address is required', code: 'VALIDATION_ERROR' }, 422);
      }
      if (password.length < 8 || password.length > 128) {
        return c.json({ error: 'Password must be at least 8 characters', code: 'VALIDATION_ERROR' }, 422);
      }
      // SEC-08: Prevent self-registration privilege escalation into mediator role
      if (!['client', 'contractor'].includes(role)) {
        return c.json(
          {
            error: 'Self-registration is restricted to client or contractor roles',
            code: 'VALIDATION_ERROR',
          },
          422
        );
      }

      const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?')
        .bind(email)
        .first<{ id: number }>();
      if (existing) {
        return c.json({ error: 'Email is already registered', code: 'EMAIL_EXISTS' }, 409);
      }

      const passwordHash = await hashPassword(password);
      const avatarMap: Record<UserRole, string> = {
        client: '/images/avatar-client.jpg',
        contractor: '/images/avatar-contractor.jpg',
        mediator: '/images/avatar-mediator.jpg',
      };

      await c.env.DB.prepare(
        'INSERT INTO users (name, email, password_hash, role, avatar_url) VALUES (?, ?, ?, ?, ?)'
      )
        .bind(name, email, passwordHash, role, avatarMap[role])
        .run();

      const created = await c.env.DB.prepare(
        'SELECT id, name, email, role, avatar_url FROM users WHERE email = ?'
      )
        .bind(email)
        .first<AuthUser>();

      if (!created) {
        return c.json({ error: 'Failed to create user', code: 'INTERNAL_ERROR' }, 500);
      }

      const { sessionSecret } = getSecrets(c.env);
      const { token, csrfToken } = await createSessionForUser(created, sessionSecret);

      await writeAuditLog(c.env.DB, {
        projectId: null,
        actorId: created.id,
        action: 'auth.registered',
        subjectType: 'user',
        subjectId: created.id,
        ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
        meta: { role: created.role },
      });

      c.header(
        'Set-Cookie',
        buildSessionCookie(token, shouldUseSecureCookie(c.env, c.req.raw))
      );
      return c.json({ user: created, csrf_token: csrfToken }, 201);
    }
  );

  app.post(
    '/api/v1/auth/login',
    rateLimit({ bucket: 'auth_login', maxRequests: 15, windowSeconds: 60 }),
    async (c) => {
      const body = await c.req.json<{ email?: string; password?: string }>().catch(() => null);
      if (!body?.email || !body.password) {
        return c.json({ error: 'Email and password are required', code: 'BAD_REQUEST' }, 400);
      }

      const email = String(body.email).trim().toLowerCase();
      const password = String(body.password);

      const userRow = await c.env.DB.prepare(
        'SELECT id, name, email, password_hash, role, avatar_url FROM users WHERE email = ?'
      )
        .bind(email)
        .first<AuthUser & { password_hash: string }>();

      if (!userRow) {
        // Uniform timing mitigation to reduce email enumeration via PBKDF2 timing
        await verifyPassword(password, DUMMY_PASSWORD_HASH);
        await recordSecurityIncident(c.env.DB, {
          type: 'security.auth_failed',
          severity: 'medium',
          ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
          route: '/api/v1/auth/login',
          details: { reason: 'unknown_account' },
        });
        return c.json({ error: 'Invalid email or password', code: 'INVALID_CREDENTIALS' }, 401);
      }

      const verified = await verifyPassword(password, userRow.password_hash);
      if (!verified) {
        await recordSecurityIncident(c.env.DB, {
          type: 'security.auth_failed',
          severity: 'medium',
          actorId: userRow.id,
          ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
          route: '/api/v1/auth/login',
          details: { reason: 'bad_password' },
        });
        return c.json({ error: 'Invalid email or password', code: 'INVALID_CREDENTIALS' }, 401);
      }

      const safeUser: AuthUser = {
        id: userRow.id,
        name: userRow.name,
        email: userRow.email,
        role: userRow.role,
        avatar_url: userRow.avatar_url,
      };

      const { sessionSecret } = getSecrets(c.env);
      const { token, csrfToken } = await createSessionForUser(safeUser, sessionSecret);

      c.header(
        'Set-Cookie',
        buildSessionCookie(token, shouldUseSecureCookie(c.env, c.req.raw))
      );
      return c.json({
        user: safeUser,
        csrf_token: csrfToken,
        permissions: getRolePermissions(safeUser.role),
      });
    }
  );

  // Rate-limited sandbox demo role switch (avoids hardcoding credentials in client bundles)
  app.post(
    '/api/v1/auth/demo',
    rateLimit({ bucket: 'auth_demo', maxRequests: 20, windowSeconds: 60 }),
    async (c) => {
      let body: Record<string, unknown>;
      try {
        body = (await c.req.json()) as Record<string, unknown>;
      } catch {
        return c.json({ error: 'Invalid JSON body', code: 'BAD_REQUEST' }, 400);
      }

      const roleRaw = typeof body.role === 'string' ? body.role.trim() : '';
      if (roleRaw !== 'client' && roleRaw !== 'contractor' && roleRaw !== 'mediator') {
        return c.json({ error: 'Invalid preview role', code: 'VALIDATION_ERROR' }, 422);
      }
      const role: UserRole = roleRaw;

      let hubId = typeof body.hubId === 'string' ? body.hubId.trim().toLowerCase() : undefined;
      if (!hubId && typeof body.projectId === 'number' && Number.isInteger(body.projectId) && body.projectId > 0) {
        const proj = await c.env.DB.prepare('SELECT code FROM projects WHERE id = ?')
          .bind(body.projectId)
          .first<{ code: string }>();
        if (proj) {
          hubId = getHubIdByProjectCode(proj.code);
        }
      }

      const { projectId: activeProjectId, hubId: resolvedHubId, user: userRow } =
        await ensureHubProjectAndPersonaInDb(c.env.DB, hubId, role);

      if (!userRow) {
        return c.json({ error: 'Preview persona not available', code: 'NOT_FOUND' }, 404);
      }

      const { sessionSecret } = getSecrets(c.env);
      const { token, csrfToken } = await createSessionForUser(userRow, sessionSecret);

      c.header(
        'Set-Cookie',
        buildSessionCookie(token, shouldUseSecureCookie(c.env, c.req.raw))
      );
      return c.json({
        user: userRow,
        csrf_token: csrfToken,
        permissions: getRolePermissions(userRow.role),
        active_project_id: activeProjectId,
        hub_id: resolvedHubId,
      });
    }
  );

  // RBAC-protected Global Directory & Portfolio access scope
  app.get('/api/v1/directory/global', requireAuth, (c) => {
    const user = c.get('user')!;
    const permissions = getRolePermissions(user.role);
    return c.json({
      role: user.role,
      permissions,
      total_stakeholders: 30,
      total_global_sites: 30,
      privacy_mode: user.role === 'mediator' ? 'compliance_full' : 'need_to_know',
    });
  });

  app.post('/api/v1/auth/logout', async (c) => {
    const session = c.get('session');
    if (session) {
      const provided = c.req.header('x-csrf-token') || '';
      const { sessionSecret } = getSecrets(c.env);
      const valid = await verifyCsrfToken(session.jti, provided, sessionSecret);
      if (!valid) {
        return c.json(
          { error: 'Invalid or missing CSRF token', code: 'CSRF_INVALID' },
          403
        );
      }
    }
    c.header(
      'Set-Cookie',
      buildClearSessionCookie(shouldUseSecureCookie(c.env, c.req.raw))
    );
    return c.json({ ok: true });
  });

  app.get('/api/v1/auth/me', requireAuth, (c) => {
    return c.json({
      user: c.get('user'),
      csrf_token: c.get('csrfToken'),
    });
  });

  // ---------------------------------------------------------------------------
  // MockPay Webhook (HMAC-SHA256 + 5-min Replay Defense — Exempt from CSRF)
  // ---------------------------------------------------------------------------
  app.post('/api/v1/webhooks/mockpay', async (c) => {
    const contentLength = Number(c.req.header('content-length') || '0');
    if (Number.isFinite(contentLength) && contentLength > MOCKPAY_MAX_BODY_BYTES) {
      return c.json(
        { error: 'Webhook payload exceeds 64 KB size limit', code: 'PAYLOAD_TOO_LARGE' },
        413
      );
    }

    const rawBody = await c.req.text();
    if (rawBody.length > MOCKPAY_MAX_BODY_BYTES) {
      return c.json(
        { error: 'Webhook payload exceeds 64 KB size limit', code: 'PAYLOAD_TOO_LARGE' },
        413
      );
    }

    const signatureHeader = c.req.header('x-buildtrust-signature');
    const { mockPaySecret } = getSecrets(c.env);

    const verification = await verifyMockPaySignature(
      mockPaySecret,
      rawBody,
      signatureHeader
    );

    if (!verification.valid) {
      await recordSecurityIncident(c.env.DB, {
        type: 'security.webhook_forgery_blocked',
        severity: 'high',
        ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
        route: '/api/v1/webhooks/mockpay',
        details: { reason: verification.reason || 'invalid_signature' },
      });
      return c.json(
        {
          error: verification.reason || 'Unauthorized webhook signature',
          code: 'WEBHOOK_SIGNATURE_INVALID',
        },
        401
      );
    }

    let payload: MockPayWebhookPayload;
    try {
      payload = JSON.parse(rawBody) as MockPayWebhookPayload;
    } catch {
      return c.json({ error: 'Malformed webhook JSON payload', code: 'BAD_REQUEST' }, 400);
    }

    if (
      !payload.milestone_id ||
      !payload.amount_cents ||
      !isValidIdempotencyKey(payload.idempotency_key) ||
      !payload.payment_reference
    ) {
      return c.json(
        {
          error:
            'Webhook payload must include milestone_id, amount_cents, payment_reference, and valid idempotency_key',
          code: 'VALIDATION_ERROR',
        },
        422
      );
    }

    try {
      const result = await processMockPayFunding(
        c.env.DB,
        payload,
        sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV)
      );
      return c.json({
        ok: true,
        milestone: result.milestone,
        journal_entry: result.journalEntry,
        payment_reference: result.paymentReference,
        already_funded: result.alreadyFunded,
      });
    } catch (err) {
      const e = err as { statusCode?: number; code?: string; message?: string };
      const status = (e.statusCode || 500) as 400 | 404 | 409 | 422 | 500;
      return c.json(
        { error: e.message || 'Webhook processing error', code: e.code || 'WEBHOOK_ERROR' },
        status
      );
    }
  });

  // ---------------------------------------------------------------------------
  // Signed Evidence File Download (HMAC-Verified Temporary URL)
  // ---------------------------------------------------------------------------
  app.get('/api/v1/evidence/:id/file', async (c) => {
    const evidenceId = parsePositiveInt(c.req.param('id'));
    if (evidenceId === -1) {
      return c.json({ error: 'Invalid evidence ID', code: 'BAD_REQUEST' }, 400);
    }

    const exp = c.req.query('exp');
    const sig = c.req.query('sig');
    const { evidenceSecret } = getSecrets(c.env);

    const check = await verifySignedEvidenceParams(
      evidenceId,
      exp,
      sig,
      evidenceSecret
    );
    if (!check.valid) {
      return c.json(
        { error: check.reason || 'Unauthorized evidence access', code: 'INVALID_SIGNED_URL' },
        401
      );
    }

    const evidence = await c.env.DB.prepare('SELECT * FROM evidence_files WHERE id = ?')
      .bind(evidenceId)
      .first<EvidenceFileRow>();
    if (!evidence) {
      return c.json({ error: 'Evidence file not found', code: 'NOT_FOUND' }, 404);
    }

    const bytes = await readEvidenceBytes(c.env, evidence);
    const safeDispositionName = sanitizeFilename(evidence.original_name).replace(
      /["\\\x00-\x1f]/g,
      ''
    );
    // SEC-04: Serve PDFs strictly as attachment; inline only for raster images
    const disposition =
      evidence.mime_type === 'application/pdf' ? 'attachment' : 'inline';

    if (bytes) {
      const safeBytes = new Uint8Array(bytes.byteLength);
      safeBytes.set(bytes);
      return new Response(safeBytes.buffer, {
        status: 200,
        headers: {
          'Content-Type': evidence.mime_type,
          'Content-Length': String(safeBytes.byteLength),
          'Content-Disposition': `${disposition}; filename="${safeDispositionName}"`,
          'Cache-Control': 'private, no-store',
          'Content-Security-Policy': "default-src 'none'; sandbox",
          'X-Content-Type-Options': 'nosniff',
          'X-Frame-Options': 'DENY',
          'X-Evidence-SHA256': evidence.sha256_hash,
        },
      });
    }

    // Seeded demo evidence backed by static demo renovation photography (SEC-14: strict path + dotdot guard)
    const allowedSeedPreview = evidence.preview_image_url
      ? ALLOWED_SEED_PREVIEW_IMAGES[evidence.preview_image_url]
      : undefined;
    if (
      allowedSeedPreview &&
      SAFE_PREVIEW_IMAGE_REGEX.test(allowedSeedPreview) &&
      !allowedSeedPreview.includes('..')
    ) {
      if (c.env.ASSETS) {
        const assetUrl = new URL(allowedSeedPreview, 'https://assets.local');
        const assetResp = await c.env.ASSETS.fetch(new Request(assetUrl.toString()));
        if (assetResp.ok) {
          const buf = await assetResp.arrayBuffer();
          return new Response(buf, {
            status: 200,
            headers: {
              'Content-Type': evidence.mime_type,
              'Content-Disposition': `${disposition}; filename="${safeDispositionName}"`,
              'Cache-Control': 'private, max-age=300',
              'Content-Security-Policy': "default-src 'none'; sandbox",
              'X-Content-Type-Options': 'nosniff',
              'X-Frame-Options': 'DENY',
              'X-Evidence-SHA256': evidence.sha256_hash,
            },
          });
        }
      }
      return c.redirect(allowedSeedPreview, 302);
    }

    return c.json({ error: 'Evidence binary payload unavailable', code: 'NOT_FOUND' }, 404);
  });

  // ---------------------------------------------------------------------------
  // Authenticated Projects & Tenant-Isolated Workspace Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/v1/projects', requireAuth, async (c) => {
    const user = c.get('user')!;
    const { results } = await c.env.DB.prepare(
      `SELECT p.*, pm.role AS my_role
       FROM projects p
       INNER JOIN project_members pm ON pm.project_id = p.id
       WHERE pm.user_id = ?
       ORDER BY p.id ASC`
    )
      .bind(user.id)
      .all<ProjectRow & { my_role: UserRole }>();

    return c.json({ projects: results });
  });

  app.post(
    '/api/v1/projects',
    requireAuth,
    requireCsrf,
    rateLimit({ bucket: 'project_create', maxRequests: 30, windowSeconds: 60, keyByUser: true }),
    async (c) => {
    const user = c.get('user')!;
    const body = await c.req
      .json<{
        title?: string;
        site_address?: string;
        currency?: string;
        boq_items?: Array<{
          item_code?: string;
          category?: string;
          description?: string;
          quantity?: number;
          unit?: string;
          unit_price_cents?: number;
        }>;
        milestones?: Array<{
          title?: string;
          description?: string;
          amount_cents?: number;
          due_date?: string | null;
        }>;
      }>()
      .catch(() => null);

    if (!body) {
      return c.json({ error: 'Invalid JSON request body', code: 'BAD_REQUEST' }, 400);
    }

    const title = String(body.title || '').trim().slice(0, 180);
    const siteAddress = String(body.site_address || '').trim().slice(0, 240);
    const currency = String(body.currency || 'EUR').trim().toUpperCase() as SupportedCurrency;

    if (!SUPPORTED_CURRENCIES.includes(currency)) {
      return c.json(
        {
          error: `Unsupported currency '${currency}'. Supported: ${SUPPORTED_CURRENCIES.join(', ')}`,
          code: 'VALIDATION_ERROR',
        },
        422
      );
    }

    if (title.length < 3 || siteAddress.length < 5) {
      return c.json(
        {
          error: 'Project title (min 3 chars) and site_address (min 5 chars) are required',
          code: 'VALIDATION_ERROR',
        },
        422
      );
    }

    const boqResult = validateProjectBoqItems(body.boq_items);
    if (!boqResult.ok) {
      return c.json({ error: boqResult.error, code: 'VALIDATION_ERROR' }, 422);
    }
    const validatedBoq = boqResult.items;

    const milestoneResult = validateProjectMilestones(body.milestones);
    if (!milestoneResult.ok) {
      return c.json({ error: milestoneResult.error, code: 'VALIDATION_ERROR' }, 422);
    }
    const validatedMilestones = milestoneResult.items;

    const milestoneSum = validatedMilestones.reduce((s, m) => s + m.amount_cents, 0);
    const boqSum = validatedBoq.reduce(
      (s, b) => s + Math.round(b.quantity * b.unit_price_cents),
      0
    );
    const totalContractCents = milestoneSum > 0 ? milestoneSum : boqSum;
    if (!Number.isSafeInteger(totalContractCents) || totalContractCents > MAX_MONEY_CENTS) {
      return c.json(
        { error: 'Total contract value exceeds maximum allowed limit', code: 'VALIDATION_ERROR' },
        422
      );
    }

    const nowIso = new Date().toISOString();
    const projectCode = `BT-2026-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;

    await c.env.DB.prepare(
      `INSERT INTO projects (code, title, site_address, currency, total_contract_cents, status, cover_image_url, created_at)
       VALUES (?, ?, ?, ?, ?, 'active', '/images/hero-renovation.jpg', ?)`
    )
      .bind(projectCode, title, siteAddress, currency, totalContractCents, nowIso)
      .run();

    const created = await c.env.DB.prepare('SELECT * FROM projects WHERE code = ?')
      .bind(projectCode)
      .first<ProjectRow>();

    if (!created) {
      return c.json({ error: 'Failed to create project', code: 'INTERNAL_ERROR' }, 500);
    }

    await c.env.DB.prepare(
      'INSERT INTO project_members (project_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)'
    )
      .bind(created.id, user.id, user.role, nowIso)
      .run();

    await ensureProjectEscrowAccounts(c.env.DB, created.id, created.currency);

    const childStmts: D1PreparedStatement[] = [];
    for (const item of validatedBoq) {
      childStmts.push(
        c.env.DB.prepare(
          `INSERT INTO boq_items (project_id, item_code, category, description, quantity, unit, unit_price_cents, locked_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          created.id,
          item.item_code,
          item.category,
          item.description,
          item.quantity,
          item.unit,
          item.unit_price_cents,
          nowIso
        )
      );
    }

    for (let i = 0; i < validatedMilestones.length; i++) {
      const ms = validatedMilestones[i];
      childStmts.push(
        c.env.DB.prepare(
          `INSERT INTO milestones (project_id, sequence_no, title, description, amount_cents, status, due_date, dispute_reason, updated_at)
           VALUES (?, ?, ?, ?, ?, 'draft', ?, NULL, ?)`
        ).bind(
          created.id,
          i + 1,
          ms.title,
          ms.description,
          ms.amount_cents,
          ms.due_date,
          nowIso
        )
      );
    }

    if (childStmts.length > 0) {
      await c.env.DB.batch(childStmts);
    }

    await writeAuditLog(c.env.DB, {
      projectId: created.id,
      actorId: user.id,
      action: 'project.created',
      subjectType: 'project',
      subjectId: created.id,
      ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
      meta: {
        code: created.code,
        total_contract_cents: created.total_contract_cents,
        boq_count: validatedBoq.length,
        milestone_count: validatedMilestones.length,
      },
    });

    return c.json(
      {
        ok: true,
        project: {
          ...created,
          my_role: user.role,
        },
      },
      201
    );
  });

  app.post(
    '/api/v1/projects/:id/boq',
    requireAuth,
    requireCsrf,
    rateLimit({ bucket: 'boq_write', maxRequests: 30, windowSeconds: 60, keyByUser: true }),
    async (c) => {
    const projectId = parsePositiveInt(c.req.param('id'));
    const guard = await requireProjectMember(c, projectId, ['client', 'contractor']);
    if (!guard.ok) return guard.response;

    const body = await c.req
      .json<{
        item_code?: string;
        category?: string;
        description?: string;
        quantity?: number;
        unit?: string;
        unit_price_cents?: number;
      }>()
      .catch(() => null);

    if (!body) {
      return c.json({ error: 'Invalid JSON request body', code: 'BAD_REQUEST' }, 400);
    }

    const itemCode = String(body.item_code || '').trim().toUpperCase().slice(0, 32);
    const category = String(body.category || '').trim().slice(0, 100);
    const description = String(body.description || '').trim().slice(0, 400);
    const quantity = Number(body.quantity);
    const unit = String(body.unit || 'lump sum').trim().slice(0, 40);
    const unitPriceCents = Number(body.unit_price_cents);

    const lineTotal = Math.round(quantity * unitPriceCents);
    if (
      itemCode.length < 2 ||
      category.length < 2 ||
      description.length < 3 ||
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      quantity > MAX_BOQ_QUANTITY ||
      !Number.isSafeInteger(unitPriceCents) ||
      unitPriceCents < 0 ||
      unitPriceCents > MAX_MONEY_CENTS ||
      !Number.isSafeInteger(lineTotal) ||
      lineTotal > MAX_MONEY_CENTS
    ) {
      return c.json(
        { error: 'Valid item_code, category, description, quantity (>0), unit, and unit_price_cents are required', code: 'VALIDATION_ERROR' },
        422
      );
    }

    const existingCode = await c.env.DB.prepare(
      'SELECT id FROM boq_items WHERE project_id = ? AND item_code = ?'
    )
      .bind(projectId, itemCode)
      .first<{ id: number }>();
    if (existingCode) {
      return c.json(
        { error: `BOQ item code '${itemCode}' already exists in this project`, code: 'BOQ_CODE_EXISTS' },
        409
      );
    }

    const nowIso = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO boq_items (project_id, item_code, category, description, quantity, unit, unit_price_cents, locked_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(projectId, itemCode, category, description, quantity, unit, unitPriceCents, nowIso)
      .run();

    const inserted = await c.env.DB.prepare(
      'SELECT * FROM boq_items WHERE project_id = ? AND item_code = ?'
    )
      .bind(projectId, itemCode)
      .first<BoqItemRow>();

    if (!inserted) {
      return c.json({ error: 'Failed to create BOQ item', code: 'INTERNAL_ERROR' }, 500);
    }

    await writeAuditLog(c.env.DB, {
      projectId,
      actorId: guard.user.id,
      action: 'boq.item_added',
      subjectType: 'boq_item',
      subjectId: inserted.id,
      ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
      meta: {
        item_code: inserted.item_code,
        category: inserted.category,
        total_cents: Math.round(inserted.quantity * inserted.unit_price_cents),
      },
    });

    return c.json(
      {
        ok: true,
        boq_item: {
          ...inserted,
          total_cents: Math.round(inserted.quantity * inserted.unit_price_cents),
        },
      },
      201
    );
  });

  app.post('/api/v1/projects/:id/boq/lock', requireAuth, requireCsrf, async (c) => {
    const projectId = parsePositiveInt(c.req.param('id'));
    const guard = await requireProjectMember(c, projectId, ['client', 'contractor']);
    if (!guard.ok) return guard.response;

    const { results: items } = await c.env.DB.prepare(
      'SELECT id, quantity, unit_price_cents FROM boq_items WHERE project_id = ?'
    )
      .bind(projectId)
      .all<{ id: number; quantity: number; unit_price_cents: number }>();

    if (items.length === 0) {
      return c.json(
        { error: 'Add at least one BOQ item before locking the baseline', code: 'VALIDATION_ERROR' },
        422
      );
    }

    const nowIso = new Date().toISOString();
    await c.env.DB.prepare('UPDATE boq_items SET locked_at = ? WHERE project_id = ?')
      .bind(nowIso, projectId)
      .run();

    const totalBoqCents = items.reduce(
      (sum, i) => sum + Math.round(i.quantity * i.unit_price_cents),
      0
    );

    await writeAuditLog(c.env.DB, {
      projectId,
      actorId: guard.user.id,
      action: 'boq.locked',
      subjectType: 'project',
      subjectId: projectId,
      ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
      meta: {
        item_count: items.length,
        total_boq_cents: totalBoqCents,
        locked_at: nowIso,
      },
    });

    return c.json({
      ok: true,
      locked_at: nowIso,
      item_count: items.length,
      total_boq_cents: totalBoqCents,
    });
  });

  app.post(
    '/api/v1/projects/:id/milestones',
    requireAuth,
    requireCsrf,
    rateLimit({ bucket: 'milestone_create', maxRequests: 30, windowSeconds: 60, keyByUser: true }),
    async (c) => {
    const projectId = parsePositiveInt(c.req.param('id'));
    const guard = await requireProjectMember(c, projectId, ['client']);
    if (!guard.ok) return guard.response;

    const body = await c.req
      .json<{
        title?: string;
        description?: string;
        amount_cents?: number;
        due_date?: string | null;
      }>()
      .catch(() => null);

    if (!body) {
      return c.json({ error: 'Invalid JSON request body', code: 'BAD_REQUEST' }, 400);
    }

    const title = String(body.title || '').trim().slice(0, 160);
    const description = String(body.description || '').trim().slice(0, 500);
    const amountCents = Number(body.amount_cents);
    const dueDate = normalizeDueDate(body.due_date);

    if (
      title.length < 3 ||
      description.length < 3 ||
      !Number.isSafeInteger(amountCents) ||
      amountCents <= 0 ||
      amountCents > MAX_MONEY_CENTS
    ) {
      return c.json(
        { error: 'Valid title, description, and positive amount_cents are required', code: 'VALIDATION_ERROR' },
        422
      );
    }

    const maxRow = await c.env.DB.prepare(
      'SELECT COALESCE(MAX(sequence_no), 0) AS max_seq FROM milestones WHERE project_id = ?'
    )
      .bind(projectId)
      .first<{ max_seq: number }>();
    const nextSeq = (maxRow?.max_seq ?? 0) + 1;
    const nowIso = new Date().toISOString();

    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO milestones (project_id, sequence_no, title, description, amount_cents, status, due_date, dispute_reason, updated_at)
         VALUES (?, ?, ?, ?, ?, 'draft', ?, NULL, ?)`
      ).bind(projectId, nextSeq, title, description, amountCents, dueDate, nowIso),
      c.env.DB.prepare(
        'UPDATE projects SET total_contract_cents = (SELECT COALESCE(SUM(amount_cents), 0) FROM milestones WHERE project_id = ?) WHERE id = ?'
      ).bind(projectId, projectId),
    ]);

    const created = await c.env.DB.prepare(
      'SELECT * FROM milestones WHERE project_id = ? AND sequence_no = ?'
    )
      .bind(projectId, nextSeq)
      .first<MilestoneRow>();

    if (!created) {
      return c.json({ error: 'Failed to create milestone', code: 'INTERNAL_ERROR' }, 500);
    }

    await writeAuditLog(c.env.DB, {
      projectId,
      actorId: guard.user.id,
      action: 'milestone.created',
      subjectType: 'milestone',
      subjectId: created.id,
      ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
      meta: {
        sequence_no: created.sequence_no,
        title: created.title,
        amount_cents: created.amount_cents,
      },
    });

    return c.json({ ok: true, milestone: { ...created, evidence_count: 0 } }, 201);
  });

  app.get('/api/v1/projects/:id', requireAuth, async (c) => {
    const projectId = parsePositiveInt(c.req.param('id'));
    const guard = await requireProjectMember(c, projectId);
    if (!guard.ok) return guard.response;

    const project = await c.env.DB.prepare('SELECT * FROM projects WHERE id = ?')
      .bind(projectId)
      .first<ProjectRow>();
    if (!project) {
      return c.json({ error: 'Project not found', code: 'NOT_FOUND' }, 404);
    }

    const { results: rawMembers } = await c.env.DB.prepare(
      `SELECT pm.id, u.id AS user_id, u.name, u.email, pm.role, u.avatar_url, pm.joined_at
       FROM project_members pm
       INNER JOIN users u ON u.id = pm.user_id
       WHERE pm.project_id = ?
       ORDER BY pm.id ASC`
    )
      .bind(projectId)
      .all<{
        id: number;
        user_id: number;
        name: string;
        email: string;
        role: UserRole;
        avatar_url: string | null;
        joined_at: string;
      }>();

    // Need-to-know PII minimization: mask non-self member emails unless viewer is Independent Mediator
    const isMediatorViewer = guard.membership.role === 'mediator';
    const members = rawMembers.map((m) => ({
      ...m,
      email:
        isMediatorViewer || m.user_id === guard.user.id
          ? m.email
          : maskEmailForConfidentiality(m.email),
    }));

    const { results: rawBoqItems } = await c.env.DB.prepare(
      'SELECT * FROM boq_items WHERE project_id = ? ORDER BY item_code ASC'
    )
      .bind(projectId)
      .all<BoqItemRow>();

    const boqItems = rawBoqItems.map((item) => ({
      ...item,
      total_cents: Math.round(item.quantity * item.unit_price_cents),
    }));

    const { results: milestones } = await c.env.DB.prepare(
      'SELECT * FROM milestones WHERE project_id = ? ORDER BY sequence_no ASC'
    )
      .bind(projectId)
      .all<MilestoneRow>();

    const { results: rawEvidence } = await c.env.DB.prepare(
      `SELECT e.*, u.name AS uploader_name, u.role AS uploader_role, u.avatar_url AS uploader_avatar,
              m.title AS milestone_title, m.sequence_no AS milestone_sequence_no
       FROM evidence_files e
       INNER JOIN milestones m ON m.id = e.milestone_id
       INNER JOIN users u ON u.id = e.uploaded_by
       WHERE m.project_id = ?
       ORDER BY e.created_at DESC, e.id DESC`
    )
      .bind(projectId)
      .all<
        EvidenceFileRow & {
          uploader_name: string;
          uploader_role: UserRole;
          uploader_avatar: string | null;
          milestone_title: string;
          milestone_sequence_no: number;
        }
      >();

    const { evidenceSecret } = getSecrets(c.env);
    const evidenceFiles = await Promise.all(
      rawEvidence.map(async (ev) => {
        const signed = await createSignedEvidenceUrl(ev.id, evidenceSecret);
        return {
          ...ev,
          signed_url: signed.url,
          signed_url_expires_at: signed.expiresAt,
        };
      })
    );

    const evidenceByMilestone = new Map<number, typeof evidenceFiles>();
    for (const ev of evidenceFiles) {
      const list = evidenceByMilestone.get(ev.milestone_id) || [];
      list.push(ev);
      evidenceByMilestone.set(ev.milestone_id, list);
    }

    const enrichedMilestones = milestones.map((m) => {
      const list = evidenceByMilestone.get(m.id) || [];
      return {
        ...m,
        evidence_count: list.length,
        latest_evidence_sha256: list[0]?.sha256_hash ?? null,
      };
    });

    const { results: vos } = await c.env.DB.prepare(
      'SELECT * FROM variation_orders WHERE project_id = ? ORDER BY created_at DESC, id DESC'
    )
      .bind(projectId)
      .all<VariationOrderRow>();

    const { results: reviews } = await c.env.DB.prepare(
      `SELECT r.*
       FROM ai_scope_reviews r
       INNER JOIN variation_orders v ON v.id = r.variation_order_id
       WHERE v.project_id = ?
       ORDER BY r.created_at DESC, r.id DESC`
    )
      .bind(projectId)
      .all<AiScopeReviewRow>();

    const latestReviewByVo = new Map<number, AiScopeReviewRow>();
    for (const rev of reviews) {
      if (!latestReviewByVo.has(rev.variation_order_id)) {
        latestReviewByVo.set(rev.variation_order_id, rev);
      }
    }

    const variationOrders = vos.map((vo) => {
      const rev = latestReviewByVo.get(vo.id);
      return {
        ...vo,
        latest_review: rev
          ? {
              ...rev,
              flags: safeJsonParse<ScopeGuardFlag[]>(rev.flags_json, []),
            }
          : null,
      };
    });

    const escrow = await getProjectEscrowSummary(c.env.DB, projectId);

    const { results: auditRows } = await c.env.DB.prepare(
      `SELECT a.*, u.name AS actor_name, u.role AS actor_role, u.avatar_url AS actor_avatar
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.actor_id
       WHERE a.project_id = ?
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT 100`
    )
      .bind(projectId)
      .all<{
        id: number;
        project_id: number | null;
        actor_id: number | null;
        actor_name: string | null;
        actor_role: UserRole | null;
        actor_avatar: string | null;
        action: string;
        subject_type: string;
        subject_id: string;
        ip_address: string;
        meta_json: string;
        created_at: string;
      }>();

    const auditLogs = auditRows.map((row) => ({
      ...row,
      ip_address: isMediatorViewer
        ? sanitizeAuditIp(row.ip_address, c.env.APP_ENV)
        : 'Redacted (Confidential)',
      meta: safeJsonParse<Record<string, unknown>>(row.meta_json, {}),
    }));

    return c.json({
      project,
      my_role: guard.membership.role,
      members,
      boq_items: boqItems,
      milestones: enrichedMilestones,
      evidence: evidenceFiles,
      evidence_files: evidenceFiles,
      variation_orders: variationOrders,
      ledger: escrow,
      escrow,
      audit_logs: auditLogs,
    });
  });

  app.get('/api/v1/projects/:id/ledger', requireAuth, async (c) => {
    const projectId = parsePositiveInt(c.req.param('id'));
    const guard = await requireProjectMember(c, projectId);
    if (!guard.ok) return guard.response;

    const escrow = await getProjectEscrowSummary(c.env.DB, projectId);
    return c.json({ project_id: projectId, ...escrow });
  });

  app.get('/api/v1/projects/:id/audit-logs', requireAuth, async (c) => {
    const projectId = parsePositiveInt(c.req.param('id'));
    const guard = await requireProjectMember(c, projectId);
    if (!guard.ok) return guard.response;

    const { results } = await c.env.DB.prepare(
      `SELECT a.*, u.name AS actor_name, u.role AS actor_role, u.avatar_url AS actor_avatar
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.actor_id
       WHERE a.project_id = ?
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT 150`
    )
      .bind(projectId)
      .all<{
        id: number;
        project_id: number | null;
        actor_id: number | null;
        actor_name: string | null;
        actor_role: UserRole | null;
        actor_avatar: string | null;
        action: string;
        subject_type: string;
        subject_id: string;
        ip_address: string;
        meta_json: string;
        created_at: string;
      }>();

    const isMediatorViewer = guard.membership.role === 'mediator';
    return c.json({
      audit_logs: results.map((r) => ({
        ...r,
        ip_address: isMediatorViewer
          ? sanitizeAuditIp(r.ip_address, c.env.APP_ENV)
          : 'Redacted (Confidential)',
        meta: safeJsonParse<Record<string, unknown>>(r.meta_json, {}),
      })),
    });
  });

  // ---------------------------------------------------------------------------
  // MockPay Sandbox Checkout (Client-only, Idempotency-Key + HMAC-SHA256)
  // ---------------------------------------------------------------------------
  app.post(
    '/api/v1/sandbox/pay/:milestoneId/checkout',
    requireAuth,
    requireCsrf,
    async (c) => {
      const milestoneId = parsePositiveInt(c.req.param('milestoneId'));
      if (milestoneId === -1) {
        return c.json({ error: 'Invalid milestone ID', code: 'BAD_REQUEST' }, 400);
      }

      const idempotencyKey = c.req.header('idempotency-key')?.trim();
      if (!isValidIdempotencyKey(idempotencyKey)) {
        return c.json(
          { error: 'Valid Idempotency-Key header (1-128 printable ASCII chars) is required for escrow funding', code: 'MISSING_IDEMPOTENCY_KEY' },
          400
        );
      }

      const milestone = await c.env.DB.prepare('SELECT * FROM milestones WHERE id = ?')
        .bind(milestoneId)
        .first<MilestoneRow>();
      if (!milestone) {
        return c.json({ error: 'Milestone not found', code: 'NOT_FOUND' }, 404);
      }

      const guard = await requireProjectMember(c, milestone.project_id, ['client']);
      if (!guard.ok) return guard.response;

      const projectRow = await c.env.DB.prepare('SELECT currency FROM projects WHERE id = ?')
        .bind(milestone.project_id)
        .first<{ currency: string }>();
      const currency = projectRow?.currency || 'EUR';

      const routeKey = `POST:/api/v1/sandbox/pay/${milestoneId}/checkout`;
      const cached = await checkIdempotency(
        c.env.DB,
        idempotencyKey,
        guard.user.id,
        routeKey
      );
      if (cached.conflict) {
        return c.json(
          { error: 'Idempotency-Key already used on another request', code: 'IDEMPOTENCY_KEY_REUSE' },
          409
        );
      }
      if (cached.hit && cached.statusCode) {
        c.header('X-Idempotency-Replayed', 'true');
        return c.json(cached.body as Record<string, unknown>, cached.statusCode as 200);
      }

      const body = await c.req
        .json<{ payment_method?: string }>()
        .catch(() => ({ payment_method: 'SEPA_INSTANT' }));

      const paymentRef = `MPAY-${Date.now()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
      const webhookPayload: MockPayWebhookPayload = {
        event: 'payment.succeeded',
        milestone_id: milestone.id,
        amount_cents: milestone.amount_cents,
        currency,
        payment_reference: paymentRef,
        idempotency_key: idempotencyKey,
        actor_id: guard.user.id,
        payment_method: normalizePaymentMethod(body?.payment_method),
      };

      const rawBody = JSON.stringify(webhookPayload);
      const { mockPaySecret } = getSecrets(c.env);
      const signed = await signMockPayPayload(mockPaySecret, rawBody);

      // Route through the exact same HMAC verification + funding handler
      const verified = await verifyMockPaySignature(
        mockPaySecret,
        rawBody,
        signed.header
      );
      if (!verified.valid) {
        return c.json({ error: 'Internal HMAC verification failed', code: 'INTERNAL_ERROR' }, 500);
      }

      try {
        const result = await processMockPayFunding(
          c.env.DB,
          webhookPayload,
          sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV)
        );

        const responseBody = {
          ok: true,
          milestone: result.milestone,
          journal_entry: result.journalEntry,
          payment_reference: result.paymentReference,
          hmac_verified: true,
        };

        await saveIdempotency(
          c.env.DB,
          idempotencyKey,
          guard.user.id,
          routeKey,
          200,
          responseBody
        );

        return c.json(responseBody, 200);
      } catch (err) {
        const e = err as { statusCode?: number; code?: string; message?: string };
        const status = (e.statusCode || 500) as 400 | 404 | 409 | 422 | 500;
        return c.json(
          { error: e.message || 'Funding error', code: e.code || 'FUNDING_ERROR' },
          status
        );
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Milestone State Machine Endpoints & PDF Certificate
  // ---------------------------------------------------------------------------
  app.post('/api/v1/milestones/:id/start', requireAuth, requireCsrf, async (c) => {
    const milestoneId = parsePositiveInt(c.req.param('id'));
    if (milestoneId === -1) {
      return c.json({ error: 'Invalid milestone ID', code: 'BAD_REQUEST' }, 400);
    }
    const milestone = await c.env.DB.prepare('SELECT * FROM milestones WHERE id = ?')
      .bind(milestoneId)
      .first<MilestoneRow>();
    if (!milestone) {
      return c.json({ error: 'Milestone not found', code: 'NOT_FOUND' }, 404);
    }

    const guard = await requireProjectMember(c, milestone.project_id, ['contractor']);
    if (!guard.ok) return guard.response;

    try {
      const result = await transitionMilestone({
        db: c.env.DB,
        milestone,
        action: 'start',
        actorRole: guard.membership.role,
        actorId: guard.user.id,
        ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
      });
      return c.json({ ok: true, milestone: result.milestone });
    } catch (err) {
      if (err instanceof MilestoneTransitionError) {
        return c.json({ error: err.message, code: err.code }, err.statusCode);
      }
      throw err;
    }
  });

  app.post('/api/v1/milestones/:id/submit', requireAuth, requireCsrf, async (c) => {
    const milestoneId = parsePositiveInt(c.req.param('id'));
    if (milestoneId === -1) {
      return c.json({ error: 'Invalid milestone ID', code: 'BAD_REQUEST' }, 400);
    }
    const milestone = await c.env.DB.prepare('SELECT * FROM milestones WHERE id = ?')
      .bind(milestoneId)
      .first<MilestoneRow>();
    if (!milestone) {
      return c.json({ error: 'Milestone not found', code: 'NOT_FOUND' }, 404);
    }

    const guard = await requireProjectMember(c, milestone.project_id, ['contractor']);
    if (!guard.ok) return guard.response;

    const body = await c.req
      .json<{ note?: string }>()
      .catch(() => ({ note: undefined }));
    const submitNote = body?.note ? String(body.note).trim().slice(0, 500) : undefined;

    try {
      const result = await transitionMilestone({
        db: c.env.DB,
        milestone,
        action: 'submit',
        actorRole: guard.membership.role,
        actorId: guard.user.id,
        ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
        note: submitNote,
      });
      return c.json({
        ok: true,
        milestone: result.milestone,
        latest_evidence_sha256: result.latestEvidenceSha256,
      });
    } catch (err) {
      if (err instanceof MilestoneTransitionError) {
        return c.json({ error: err.message, code: err.code }, err.statusCode);
      }
      throw err;
    }
  });

  app.post('/api/v1/milestones/:id/release', requireAuth, requireCsrf, async (c) => {
    const milestoneId = parsePositiveInt(c.req.param('id'));
    if (milestoneId === -1) {
      return c.json({ error: 'Invalid milestone ID', code: 'BAD_REQUEST' }, 400);
    }

    const idempotencyKey = c.req.header('idempotency-key')?.trim();
    if (!isValidIdempotencyKey(idempotencyKey)) {
      return c.json(
        { error: 'Valid Idempotency-Key header (1-128 printable ASCII chars) is required for escrow release', code: 'MISSING_IDEMPOTENCY_KEY' },
        400
      );
    }

    const milestone = await c.env.DB.prepare('SELECT * FROM milestones WHERE id = ?')
      .bind(milestoneId)
      .first<MilestoneRow>();
    if (!milestone) {
      return c.json({ error: 'Milestone not found', code: 'NOT_FOUND' }, 404);
    }

    const guard = await requireProjectMember(c, milestone.project_id, ['client']);
    if (!guard.ok) return guard.response;

    const routeKey = `POST:/api/v1/milestones/${milestoneId}/release`;
    const cached = await checkIdempotency(
      c.env.DB,
      idempotencyKey,
      guard.user.id,
      routeKey
    );
    if (cached.conflict) {
      return c.json(
        { error: 'Idempotency-Key already used on another request', code: 'IDEMPOTENCY_KEY_REUSE' },
        409
      );
    }
    if (cached.hit && cached.statusCode) {
      c.header('X-Idempotency-Replayed', 'true');
      return c.json(cached.body as Record<string, unknown>, cached.statusCode as 200);
    }

    try {
      const result = await transitionMilestone({
        db: c.env.DB,
        milestone,
        action: 'release',
        actorRole: guard.membership.role,
        actorId: guard.user.id,
        ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
        idempotencyKey,
      });

      const responseBody = {
        ok: true,
        milestone: result.milestone,
        journal_entry: result.journalEntry,
        latest_evidence_sha256: result.latestEvidenceSha256,
      };

      await saveIdempotency(
        c.env.DB,
        idempotencyKey,
        guard.user.id,
        routeKey,
        200,
        responseBody
      );

      return c.json(responseBody, 200);
    } catch (err) {
      if (err instanceof MilestoneTransitionError) {
        return c.json({ error: err.message, code: err.code }, err.statusCode);
      }
      if (err instanceof EscrowBalanceError) {
        return c.json({ error: err.message, code: err.code }, err.statusCode);
      }
      throw err;
    }
  });

  app.post(
    '/api/v1/milestones/:id/dispute',
    requireAuth,
    requireCsrf,
    rateLimit({ bucket: 'milestone_dispute', maxRequests: 20, windowSeconds: 60, keyByUser: true }),
    async (c) => {
    const milestoneId = parsePositiveInt(c.req.param('id'));
    if (milestoneId === -1) {
      return c.json({ error: 'Invalid milestone ID', code: 'BAD_REQUEST' }, 400);
    }
    const milestone = await c.env.DB.prepare('SELECT * FROM milestones WHERE id = ?')
      .bind(milestoneId)
      .first<MilestoneRow>();
    if (!milestone) {
      return c.json({ error: 'Milestone not found', code: 'NOT_FOUND' }, 404);
    }

    const guard = await requireProjectMember(c, milestone.project_id, [
      'client',
      'contractor',
    ]);
    if (!guard.ok) return guard.response;

    const body = await c.req
      .json<{ reason?: string }>()
      .catch(() => ({ reason: '' }));
    const reason = String(body?.reason || '').trim();
    if (reason.length < 5) {
      return c.json(
        { error: 'Please provide a dispute reason (at least 5 characters)', code: 'VALIDATION_ERROR' },
        422
      );
    }

    try {
      const result = await transitionMilestone({
        db: c.env.DB,
        milestone,
        action: 'dispute',
        actorRole: guard.membership.role,
        actorId: guard.user.id,
        ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
        reason,
      });
      return c.json({ ok: true, milestone: result.milestone });
    } catch (err) {
      if (err instanceof MilestoneTransitionError) {
        return c.json({ error: err.message, code: err.code }, err.statusCode);
      }
      throw err;
    }
  });

  app.post('/api/v1/milestones/:id/resolve', requireAuth, requireCsrf, async (c) => {
    const milestoneId = parsePositiveInt(c.req.param('id'));
    if (milestoneId === -1) {
      return c.json({ error: 'Invalid milestone ID', code: 'BAD_REQUEST' }, 400);
    }

    const idempotencyKey = c.req.header('idempotency-key')?.trim();
    if (!isValidIdempotencyKey(idempotencyKey)) {
      return c.json(
        { error: 'Valid Idempotency-Key header (1-128 printable ASCII chars) is required for mediator resolution', code: 'MISSING_IDEMPOTENCY_KEY' },
        400
      );
    }

    const milestone = await c.env.DB.prepare('SELECT * FROM milestones WHERE id = ?')
      .bind(milestoneId)
      .first<MilestoneRow>();
    if (!milestone) {
      return c.json({ error: 'Milestone not found', code: 'NOT_FOUND' }, 404);
    }

    const guard = await requireProjectMember(c, milestone.project_id, ['mediator']);
    if (!guard.ok) return guard.response;

    const routeKey = `POST:/api/v1/milestones/${milestoneId}/resolve`;
    const cached = await checkIdempotency(
      c.env.DB,
      idempotencyKey,
      guard.user.id,
      routeKey
    );
    if (cached.conflict) {
      return c.json(
        { error: 'Idempotency-Key already used on another request', code: 'IDEMPOTENCY_KEY_REUSE' },
        409
      );
    }
    if (cached.hit && cached.statusCode) {
      c.header('X-Idempotency-Replayed', 'true');
      return c.json(cached.body as Record<string, unknown>, cached.statusCode as 200);
    }

    const body = await c.req
      .json<{ decision?: string; resolution?: string; note?: string }>()
      .catch(() => null);
    const rawDecision = (body?.decision || body?.resolution || '').toLowerCase();
    const isRelease = rawDecision === 'release' || rawDecision === 'released';
    const isRefund =
      rawDecision === 'refund' ||
      rawDecision === 'refund_to_escrow' ||
      rawDecision === 'funded';

    if (!isRelease && !isRefund) {
      return c.json(
        {
          error: "Mediator decision must be 'release' or 'refund' / 'refund_to_escrow'",
          code: 'VALIDATION_ERROR',
        },
        422
      );
    }

    const normalizedDecision = isRelease ? 'release' : 'refund_to_escrow';

    try {
      const result = await transitionMilestone({
        db: c.env.DB,
        milestone,
        action: isRelease ? 'resolve_release' : 'resolve_refund_to_escrow',
        actorRole: guard.membership.role,
        actorId: guard.user.id,
        ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
        idempotencyKey,
        note: body?.note?.slice(0, 500),
      });

      const responseBody = {
        ok: true,
        milestone: result.milestone,
        journal_entry: result.journalEntry,
        decision: normalizedDecision,
      };

      await saveIdempotency(
        c.env.DB,
        idempotencyKey,
        guard.user.id,
        routeKey,
        200,
        responseBody
      );

      return c.json(responseBody, 200);
    } catch (err) {
      if (err instanceof MilestoneTransitionError) {
        return c.json({ error: err.message, code: err.code }, err.statusCode);
      }
      throw err;
    }
  });

  app.get('/api/v1/milestones/:id/certificate', requireAuth, async (c) => {
    const milestoneId = parsePositiveInt(c.req.param('id'));
    if (milestoneId === -1) {
      return c.json({ error: 'Invalid milestone ID', code: 'BAD_REQUEST' }, 400);
    }
    const milestone = await c.env.DB.prepare('SELECT * FROM milestones WHERE id = ?')
      .bind(milestoneId)
      .first<MilestoneRow>();
    if (!milestone) {
      return c.json({ error: 'Milestone not found', code: 'NOT_FOUND' }, 404);
    }

    const guard = await requireProjectMember(c, milestone.project_id);
    if (!guard.ok) return guard.response;

    const project = await c.env.DB.prepare('SELECT * FROM projects WHERE id = ?')
      .bind(milestone.project_id)
      .first<ProjectRow>();
    if (!project) {
      return c.json({ error: 'Project not found', code: 'NOT_FOUND' }, 404);
    }

    const { results: evidenceFiles } = await c.env.DB.prepare(
      'SELECT * FROM evidence_files WHERE milestone_id = ? ORDER BY created_at DESC'
    )
      .bind(milestoneId)
      .all<EvidenceFileRow>();

    const { results: members } = await c.env.DB.prepare(
      `SELECT u.name, pm.role
       FROM project_members pm
       INNER JOIN users u ON u.id = pm.user_id
       WHERE pm.project_id = ?`
    )
      .bind(milestone.project_id)
      .all<{ name: string; role: UserRole }>();

    const clientName =
      members.find((m) => m.role === 'client')?.name || 'Homeowner Client';
    const contractorName =
      members.find((m) => m.role === 'contractor')?.name || 'Site Contractor';

    const releaseEntry =
      milestone.status === 'released'
        ? await c.env.DB.prepare(
            `SELECT reference, posted_at
             FROM escrow_journal_entries
             WHERE project_id = ?
               AND LOWER(description) LIKE '%release%'
               AND description LIKE ?
             ORDER BY id DESC LIMIT 1`
          )
            .bind(milestone.project_id, `%Milestone ${milestone.sequence_no}:%`)
            .first<{ reference: string; posted_at: string }>()
        : null;

    const pdfBytes = await generateMilestoneCertificatePdf({
      project,
      milestone,
      journalReference: releaseEntry?.reference ?? null,
      journalPostedAt: releaseEntry?.posted_at ?? null,
      evidenceFiles,
      clientName,
      contractorName,
    });

    const outBuf = new Uint8Array(pdfBytes.byteLength);
    outBuf.set(pdfBytes);

    return new Response(outBuf.buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="BuildTrust-${project.code}-M${milestone.sequence_no}-Receipt.pdf"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Evidence Vault Upload (Magic-Byte Hardened + SHA-256 + Private Storage)
  // ---------------------------------------------------------------------------
  app.post(
    '/api/v1/milestones/:id/evidence',
    requireAuth,
    requireCsrf,
    rateLimit({ bucket: 'evidence_upload', maxRequests: 15, windowSeconds: 60, keyByUser: true }),
    async (c) => {
      const milestoneId = parsePositiveInt(c.req.param('id'));
      if (milestoneId === -1) {
        return c.json({ error: 'Invalid milestone ID', code: 'BAD_REQUEST' }, 400);
      }
      const milestone = await c.env.DB.prepare('SELECT * FROM milestones WHERE id = ?')
        .bind(milestoneId)
        .first<MilestoneRow>();
      if (!milestone) {
        return c.json({ error: 'Milestone not found', code: 'NOT_FOUND' }, 404);
      }

      const guard = await requireProjectMember(c, milestone.project_id, [
        'contractor',
        'client',
      ]);
      if (!guard.ok) return guard.response;

      if (milestone.status === 'released') {
        return c.json(
          {
            error: 'Cannot upload new evidence to an already released milestone',
            code: 'MILESTONE_ALREADY_RELEASED',
          },
          409
        );
      }

      const routeKey = `POST:/api/v1/milestones/${milestoneId}/evidence`;
      const idempCheck = await resolveEvidenceIdempotency(c, guard.user.id, routeKey);
      if (!idempCheck.ok) return idempCheck.response;
      const { idempotencyKey } = idempCheck;

      const maxAllowedBytes = c.env.EVIDENCE_BUCKET
        ? MAX_EVIDENCE_BYTES
        : MAX_D1_EVIDENCE_BYTES;

      // SEC-05: Guard isolate memory BEFORE reading multipart body / arrayBuffer
      const parsedUpload = await parseMultipartEvidenceUpload(c, maxAllowedBytes);
      if (!parsedUpload.ok) return parsedUpload.response;

      const { bytes, validated, capturedAt, gpsNote } = parsedUpload;
      const sha256Hash = await computeEvidenceSha256(bytes);
      const nowIso = new Date().toISOString();

      const storageKey = `vault/p${milestone.project_id}/m${milestone.id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${validated.detected.canonicalExt}`;

      await c.env.DB.prepare(
        `INSERT INTO evidence_files
         (milestone_id, uploaded_by, storage_key, original_name, mime_type, size_bytes, sha256_hash, captured_at, gps_note, preview_image_url, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
      )
        .bind(
          milestone.id,
          guard.user.id,
          storageKey,
          validated.sanitizedName,
          validated.detected.mimeType,
          bytes.byteLength,
          sha256Hash,
          capturedAt,
          gpsNote,
          nowIso
        )
        .run();

      const inserted = await c.env.DB.prepare(
        'SELECT * FROM evidence_files WHERE storage_key = ?'
      )
        .bind(storageKey)
        .first<EvidenceFileRow>();

      if (!inserted) {
        return c.json({ error: 'Failed to store evidence metadata', code: 'INTERNAL_ERROR' }, 500);
      }

      try {
        await storeEvidenceBytes(
          c.env,
          inserted.id,
          storageKey,
          bytes,
          validated.detected.mimeType
        );
      } catch (storageErr) {
        // Prevent orphaned evidence_files metadata rows if binary persistence fails
        await c.env.DB.prepare('DELETE FROM evidence_files WHERE id = ?')
          .bind(inserted.id)
          .run()
          .catch(() => {});
        throw storageErr;
      }

      const { evidenceSecret } = getSecrets(c.env);
      const signed = await createSignedEvidenceUrl(inserted.id, evidenceSecret);

      await writeAuditLog(c.env.DB, {
        projectId: milestone.project_id,
        actorId: guard.user.id,
        action: 'evidence.uploaded',
        subjectType: 'evidence',
        subjectId: inserted.id,
        ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
        meta: {
          milestone_id: milestone.id,
          original_name: inserted.original_name,
          mime_type: inserted.mime_type,
          size_bytes: inserted.size_bytes,
          sha256_hash: inserted.sha256_hash,
        },
      });

      const responseBody = {
        ok: true,
        evidence: {
          ...inserted,
          uploader_name: guard.user.name,
          uploader_role: guard.membership.role,
          uploader_avatar: guard.user.avatar_url,
          milestone_title: milestone.title,
          milestone_sequence_no: milestone.sequence_no,
          signed_url: signed.url,
          signed_url_expires_at: signed.expiresAt,
        },
      };

      if (idempotencyKey) {
        await saveIdempotency(
          c.env.DB,
          idempotencyKey,
          guard.user.id,
          routeKey,
          201,
          responseBody
        );
      }

      return c.json(responseBody, 201);
    }
  );

  // ---------------------------------------------------------------------------
  // Variation Orders & Cloudflare Workers AI Scope Guard
  // ---------------------------------------------------------------------------
  app.get('/api/v1/projects/:id/variation-orders', requireAuth, async (c) => {
    const projectId = parsePositiveInt(c.req.param('id'));
    const guard = await requireProjectMember(c, projectId);
    if (!guard.ok) return guard.response;

    const { results: vos } = await c.env.DB.prepare(
      'SELECT * FROM variation_orders WHERE project_id = ? ORDER BY created_at DESC, id DESC'
    )
      .bind(projectId)
      .all<VariationOrderRow>();

    const { results: reviews } = await c.env.DB.prepare(
      `SELECT r.*
       FROM ai_scope_reviews r
       INNER JOIN variation_orders v ON v.id = r.variation_order_id
       WHERE v.project_id = ?
       ORDER BY r.created_at DESC, r.id DESC`
    )
      .bind(projectId)
      .all<AiScopeReviewRow>();

    const latestReviewByVo = new Map<number, AiScopeReviewRow>();
    for (const r of reviews) {
      if (!latestReviewByVo.has(r.variation_order_id)) {
        latestReviewByVo.set(r.variation_order_id, r);
      }
    }

    return c.json({
      variation_orders: vos.map((vo) => {
        const rev = latestReviewByVo.get(vo.id);
        return {
          ...vo,
          latest_review: rev
            ? {
                ...rev,
                flags: safeJsonParse<ScopeGuardFlag[]>(rev.flags_json, []),
              }
            : null,
        };
      }),
    });
  });

  app.post(
    '/api/v1/projects/:id/variation-orders',
    requireAuth,
    requireCsrf,
    rateLimit({ bucket: 'ai_scope_guard', maxRequests: 10, windowSeconds: 60, keyByUser: true }),
    async (c) => {
      const projectId = parsePositiveInt(c.req.param('id'));
      const guard = await requireProjectMember(c, projectId, [
        'contractor',
        'client',
      ]);
      if (!guard.ok) return guard.response;

      const body = await c.req
        .json<{
          title?: string;
          line_items_text?: string;
          requested_cents?: number;
          milestone_id?: number | null;
        }>()
        .catch(() => null);

      if (!body) {
        return c.json({ error: 'Invalid JSON request body', code: 'BAD_REQUEST' }, 400);
      }

      const validatedVo = validateVariationOrderPayload(body);
      if (!validatedVo.ok) {
        return c.json({ error: validatedVo.error, code: validatedVo.code }, 422);
      }
      const { title, lineItemsText, requestedCents, milestoneId } = validatedVo;

      // If milestone_id supplied, ensure it belongs to THIS project (anti-IDOR)
      if (milestoneId && milestoneId > 0) {
        const ms = await c.env.DB.prepare(
          'SELECT id FROM milestones WHERE id = ? AND project_id = ?'
        )
          .bind(milestoneId, projectId)
          .first<{ id: number }>();
        if (!ms) {
          return c.json(
            { error: 'Milestone does not belong to this project', code: 'FORBIDDEN_TENANT' },
            403
          );
        }
      }

      const countRow = await c.env.DB.prepare(
        'SELECT COUNT(*) AS cnt FROM variation_orders WHERE project_id = ?'
      )
        .bind(projectId)
        .first<{ cnt: number }>();
      const seq = (countRow?.cnt ?? 0) + 1;
      const voNumber = `VO-2026-${String(seq).padStart(3, '0')}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
      const nowIso = new Date().toISOString();

      await c.env.DB.prepare(
        `INSERT INTO variation_orders
         (project_id, milestone_id, vo_number, title, line_items_text, requested_cents, pdf_storage_key, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, NULL, 'pending_ai', ?)`
      )
        .bind(
          projectId,
          milestoneId && milestoneId > 0 ? milestoneId : null,
          voNumber,
          title,
          lineItemsText,
          requestedCents,
          nowIso
        )
        .run();

      const vo = await c.env.DB.prepare(
        'SELECT * FROM variation_orders WHERE vo_number = ?'
      )
        .bind(voNumber)
        .first<VariationOrderRow>();

      if (!vo) {
        return c.json({ error: 'Failed to create variation order', code: 'INTERNAL_ERROR' }, 500);
      }

      const projectRow = await c.env.DB.prepare('SELECT currency FROM projects WHERE id = ?')
        .bind(projectId)
        .first<{ currency: string }>();

      const { results: boqItems } = await c.env.DB.prepare(
        'SELECT * FROM boq_items WHERE project_id = ? ORDER BY item_code ASC'
      )
        .bind(projectId)
        .all<BoqItemRow>();

      const analysis = await analyzeVariationOrderScope(
        c.env,
        boqItems,
        title,
        lineItemsText,
        requestedCents,
        projectRow?.currency || 'EUR'
      );

      const reviewedAt = new Date().toISOString();
      await c.env.DB.prepare(
        `INSERT INTO ai_scope_reviews
         (variation_order_id, provider, model, risk_level, flags_json, summary, raw_verified, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          vo.id,
          analysis.provider,
          analysis.model,
          analysis.risk_level,
          JSON.stringify(analysis.flags),
          analysis.summary,
          analysis.raw_verified,
          reviewedAt
        )
        .run();

      // CRITICAL SECURITY INVARIANT: AI NEVER approves VOs — status ALWAYS becomes 'awaiting_client'
      await c.env.DB.prepare(
        "UPDATE variation_orders SET status = 'awaiting_client' WHERE id = ?"
      )
        .bind(vo.id)
        .run();

      const updatedVo = await c.env.DB.prepare(
        'SELECT * FROM variation_orders WHERE id = ?'
      )
        .bind(vo.id)
        .first<VariationOrderRow>();

      const savedReview = await c.env.DB.prepare(
        'SELECT * FROM ai_scope_reviews WHERE variation_order_id = ? ORDER BY id DESC LIMIT 1'
      )
        .bind(vo.id)
        .first<AiScopeReviewRow>();

      await writeAuditLog(c.env.DB, {
        projectId,
        actorId: guard.user.id,
        action: 'variation_order.analyzed',
        subjectType: 'variation_order',
        subjectId: vo.id,
        ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
        meta: {
          vo_number: vo.vo_number,
          requested_cents: vo.requested_cents,
          provider: analysis.provider,
          model: analysis.model,
          risk_level: analysis.risk_level,
          prompt_injection_detected: analysis.prompt_injection_detected,
          status: 'awaiting_client',
        },
      });

      if (analysis.prompt_injection_detected) {
        await recordSecurityIncident(c.env.DB, {
          type: 'security.prompt_injection_detected',
          severity: 'high',
          actorId: guard.user.id,
          projectId: vo.project_id,
          subjectType: 'variation_order',
          subjectId: vo.id,
          ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
          route: `/api/v1/projects/${projectId}/variation-orders`,
          details: { vo_number: vo.vo_number, risk_level: analysis.risk_level },
        });
      }

      const formattedReview = savedReview
        ? {
            ...savedReview,
            flags: analysis.flags,
          }
        : null;

      return c.json(
        {
          ok: true,
          variation_order: {
            ...(updatedVo || { ...vo, status: 'awaiting_client' }),
            latest_review: formattedReview,
          },
          ai_review: formattedReview,
        },
        201
      );
    }
  );

  app.post(
    '/api/v1/variation-orders/:id/reanalyze',
    requireAuth,
    requireCsrf,
    rateLimit({ bucket: 'ai_scope_guard', maxRequests: 10, windowSeconds: 60, keyByUser: true }),
    async (c) => {
      const voId = parsePositiveInt(c.req.param('id'));
      if (voId === -1) {
        return c.json({ error: 'Invalid variation order ID', code: 'BAD_REQUEST' }, 400);
      }
      const vo = await c.env.DB.prepare('SELECT * FROM variation_orders WHERE id = ?')
        .bind(voId)
        .first<VariationOrderRow>();
      if (!vo) {
        return c.json({ error: 'Variation order not found', code: 'NOT_FOUND' }, 404);
      }

      const guard = await requireProjectMember(c, vo.project_id, [
        'client',
        'contractor',
      ]);
      if (!guard.ok) return guard.response;

      if (vo.status === 'approved' || vo.status === 'rejected') {
        return c.json(
          {
            error: `Variation order is already ${vo.status} and cannot be re-analyzed`,
            code: 'VO_ALREADY_DECIDED',
          },
          409
        );
      }

      const projectRow = await c.env.DB.prepare('SELECT currency FROM projects WHERE id = ?')
        .bind(vo.project_id)
        .first<{ currency: string }>();

      const { results: boqItems } = await c.env.DB.prepare(
        'SELECT * FROM boq_items WHERE project_id = ? ORDER BY item_code ASC'
      )
        .bind(vo.project_id)
        .all<BoqItemRow>();

      const analysis = await analyzeVariationOrderScope(
        c.env,
        boqItems,
        vo.title,
        vo.line_items_text,
        vo.requested_cents,
        projectRow?.currency || 'EUR'
      );

      const reviewedAt = new Date().toISOString();
      await c.env.DB.prepare(
        `INSERT INTO ai_scope_reviews
         (variation_order_id, provider, model, risk_level, flags_json, summary, raw_verified, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          vo.id,
          analysis.provider,
          analysis.model,
          analysis.risk_level,
          JSON.stringify(analysis.flags),
          analysis.summary,
          analysis.raw_verified,
          reviewedAt
        )
        .run();

      if (vo.status === 'pending_ai') {
        await c.env.DB.prepare(
          "UPDATE variation_orders SET status = 'awaiting_client' WHERE id = ?"
        )
          .bind(vo.id)
          .run();
      }

      const savedReview = await c.env.DB.prepare(
        'SELECT * FROM ai_scope_reviews WHERE variation_order_id = ? ORDER BY id DESC LIMIT 1'
      )
        .bind(vo.id)
        .first<AiScopeReviewRow>();

      const updatedVo = await c.env.DB.prepare(
        'SELECT * FROM variation_orders WHERE id = ?'
      )
        .bind(vo.id)
        .first<VariationOrderRow>();

      await writeAuditLog(c.env.DB, {
        projectId: vo.project_id,
        actorId: guard.user.id,
        action: 'variation_order.reanalyzed',
        subjectType: 'variation_order',
        subjectId: vo.id,
        ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
        meta: {
          vo_number: vo.vo_number,
          provider: analysis.provider,
          model: analysis.model,
          risk_level: analysis.risk_level,
        },
      });

      if (analysis.prompt_injection_detected) {
        await recordSecurityIncident(c.env.DB, {
          type: 'security.prompt_injection_detected',
          severity: 'high',
          actorId: guard.user.id,
          projectId: vo.project_id,
          subjectType: 'variation_order',
          subjectId: vo.id,
          ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
          route: `/api/v1/variation-orders/${vo.id}/reanalyze`,
          details: { vo_number: vo.vo_number, risk_level: analysis.risk_level },
        });
      }

      const formattedReview = savedReview
        ? {
            ...savedReview,
            flags: analysis.flags,
          }
        : null;

      return c.json({
        ok: true,
        variation_order: {
          ...(updatedVo || vo),
          latest_review: formattedReview,
        },
        ai_review: formattedReview,
      });
    }
  );

  app.post(
    '/api/v1/variation-orders/:id/decision',
    requireAuth,
    requireCsrf,
    async (c) => {
      const voId = parsePositiveInt(c.req.param('id'));
      if (voId === -1) {
        return c.json({ error: 'Invalid variation order ID', code: 'BAD_REQUEST' }, 400);
      }
      const vo = await c.env.DB.prepare('SELECT * FROM variation_orders WHERE id = ?')
        .bind(voId)
        .first<VariationOrderRow>();
      if (!vo) {
        return c.json({ error: 'Variation order not found', code: 'NOT_FOUND' }, 404);
      }

      // Strictly client-only human governance decision
      const guard = await requireProjectMember(c, vo.project_id, ['client']);
      if (!guard.ok) return guard.response;

      const body = await c.req
        .json<{ decision?: string; client_note?: string }>()
        .catch(() => null);

      const decision = body?.decision;
      if (decision !== 'approved' && decision !== 'rejected') {
        return c.json(
          { error: "Decision must be 'approved' or 'rejected'", code: 'VALIDATION_ERROR' },
          422
        );
      }

      const clientNote = body?.client_note
        ? String(body.client_note).trim().slice(0, 500)
        : null;
      const decidedAt = new Date().toISOString();

      const expectedVersion = Number(vo.version ?? 1);
      const updateRes = await c.env.DB.prepare(
        "UPDATE variation_orders SET status = ?, client_note = ?, version = version + 1, decided_at = ? WHERE id = ? AND status = 'awaiting_client' AND version = ?"
      )
        .bind(decision, clientNote, decidedAt, vo.id, expectedVersion)
        .run();

      if ((updateRes.meta?.changes ?? 0) !== 1) {
        return c.json(
          {
            error: `Variation order is already ${vo.status} and cannot be modified`,
            code: 'VO_ALREADY_DECIDED',
          },
          409
        );
      }

      const updated = await c.env.DB.prepare(
        'SELECT * FROM variation_orders WHERE id = ?'
      )
        .bind(vo.id)
        .first<VariationOrderRow>();

      const latestRev = await c.env.DB.prepare(
        'SELECT * FROM ai_scope_reviews WHERE variation_order_id = ? ORDER BY id DESC LIMIT 1'
      )
        .bind(vo.id)
        .first<AiScopeReviewRow>();

      await writeAuditLog(c.env.DB, {
        projectId: vo.project_id,
        actorId: guard.user.id,
        action: `variation_order.${decision}`,
        subjectType: 'variation_order',
        subjectId: vo.id,
        ipAddress: sanitizeAuditIp(c.get('requestIp'), c.env.APP_ENV),
        meta: {
          vo_number: vo.vo_number,
          requested_cents: vo.requested_cents,
          decision,
          client_note: clientNote,
        },
      });

      return c.json({
        ok: true,
        variation_order: {
          ...(updated || vo),
          latest_review: latestRev
            ? {
                ...latestRev,
                flags: safeJsonParse<ScopeGuardFlag[]>(latestRev.flags_json, []),
              }
            : null,
        },
      });
    }
  );

  // Fallback for unknown /api/* routes (clean JSON 404)
  app.all('/api/*', (c) => {
    return c.json({ error: 'API route not found', code: 'NOT_FOUND' }, 404);
  });

  // Fallback for SPA / static assets when served through Worker
  app.all('*', async (c) => {
    if (c.req.path.endsWith('.map')) {
      return c.text('Not Found', 404);
    }
    if (c.env.ASSETS) {
      const resp = await c.env.ASSETS.fetch(c.req.raw);
      // Clone headers so Hono securityHeaders middleware can attach CSP/HSTS/etc. cleanly
      const mutable = new Response(resp.body, resp);
      return mutable;
    }
    return c.text('Not Found', 404);
  });

  return app;
}

export const app = createApp();

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    return app.fetch(request, env, ctx);
  },
};
