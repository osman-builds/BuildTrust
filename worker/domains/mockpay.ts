import { hmacSha256Hex, verifyHmacSha256Hex } from '../lib/crypto';
import {
  generateJournalReference,
  postEscrowEntry,
  validateEscrowLines,
  writeAuditLog,
  type PostedEscrowEntry,
} from './escrow';
import type { MilestoneRow } from '../types';

export const MOCKPAY_MAX_DRIFT_SECONDS = 300; // 5 minutes replay defense
export const MOCKPAY_MAX_BODY_BYTES = 64 * 1024; // 64 KB webhook payload cap

export interface MockPayWebhookPayload {
  event: 'payment.succeeded';
  milestone_id: number;
  amount_cents: number;
  currency: string;
  payment_reference: string;
  idempotency_key: string;
  actor_id?: number | null;
  payment_method?: string;
}

/**
 * Produces `t=<unix_seconds>,v1=<hmac_sha256_hex>` signature over `${timestamp}.${rawBody}`.
 */
export async function signMockPayPayload(
  secret: string,
  rawBody: string,
  timestampSec = Math.floor(Date.now() / 1000)
): Promise<{ header: string; timestamp: number; signature: string }> {
  const signature = await hmacSha256Hex(secret, `${timestampSec}.${rawBody}`);
  return {
    header: `t=${timestampSec},v1=${signature}`,
    timestamp: timestampSec,
    signature,
  };
}

export interface VerifyMockPayResult {
  valid: boolean;
  reason?: string;
  timestamp?: number;
}

/**
 * Verifies `X-BuildTrust-Signature` header (`t=<unix>,v1=<hex>`) with constant-time HMAC
 * AND enforces <= 300s timestamp replay window and strict 10-digit epoch timestamp parsing.
 */
export async function verifyMockPaySignature(
  secret: string,
  rawBody: string,
  signatureHeader: string | undefined,
  nowSec = Math.floor(Date.now() / 1000)
): Promise<VerifyMockPayResult> {
  if (!signatureHeader?.trim()) {
    return { valid: false, reason: 'Missing X-BuildTrust-Signature header' };
  }

  let timestampStr = '';
  let sigHex = '';
  for (const part of signatureHeader.split(',')) {
    const trimmed = part.trim();
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const k = trimmed.slice(0, eqIdx).trim();
    const v = trimmed.slice(eqIdx + 1).trim();
    if (k === 't' && v) timestampStr = v;
    if (k === 'v1' && v) sigHex = v;
  }

  if (!timestampStr || !sigHex) {
    return {
      valid: false,
      reason: 'Malformed X-BuildTrust-Signature format (expected t=<unix>,v1=<hex>)',
    };
  }

  if (!/^\d{10}$/.test(timestampStr)) {
    return { valid: false, reason: 'Invalid signature timestamp format' };
  }

  const timestamp = Number.parseInt(timestampStr, 10);
  if (Math.abs(nowSec - timestamp) > MOCKPAY_MAX_DRIFT_SECONDS) {
    return {
      valid: false,
      reason: 'Webhook timestamp expired (> 300 seconds replay window)',
    };
  }

  const ok = await verifyHmacSha256Hex(secret, `${timestamp}.${rawBody}`, sigHex);
  if (!ok) {
    return { valid: false, reason: 'Invalid HMAC-SHA256 webhook signature' };
  }

  return { valid: true, timestamp };
}

export interface MockPayFundingResult {
  milestone: MilestoneRow;
  journalEntry: PostedEscrowEntry;
  paymentReference: string;
  alreadyFunded: boolean;
}

/**
 * Shared atomic funding handler invoked by BOTH `POST /api/v1/webhooks/mockpay`
 * and `POST /api/v1/sandbox/pay/:milestoneId/checkout` (after HMAC verification).
 * Posts balanced `Debit PLATFORM_HOLD / Credit CLIENT_ESCROW` and transitions `draft -> funded`.
 */
export async function processMockPayFunding(
  db: D1Database,
  payload: MockPayWebhookPayload,
  ipAddress: string
): Promise<MockPayFundingResult> {
  if (payload.event !== 'payment.succeeded') {
    throw Object.assign(new Error(`Unsupported webhook event: ${payload.event}`), {
      statusCode: 400,
      code: 'UNSUPPORTED_EVENT',
    });
  }

  const milestone = await db
    .prepare('SELECT * FROM milestones WHERE id = ?')
    .bind(payload.milestone_id)
    .first<MilestoneRow>();

  if (!milestone) {
    throw Object.assign(new Error('Milestone not found'), {
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  }

  if (
    !Number.isSafeInteger(payload.amount_cents) ||
    payload.amount_cents !== milestone.amount_cents
  ) {
    throw Object.assign(
      new Error(
        `Amount mismatch: webhook sent ${payload.amount_cents} cents, milestone requires ${milestone.amount_cents} cents`
      ),
      { statusCode: 422, code: 'AMOUNT_MISMATCH' }
    );
  }

  // SEC-11: Check existing idempotency_key and reject cross-project / cross-milestone collisions with 409
  const existingEntry = await db
    .prepare(
      'SELECT id, project_id, reference, idempotency_key, description, posted_at FROM escrow_journal_entries WHERE idempotency_key = ?'
    )
    .bind(payload.idempotency_key)
    .first<{
      id: number;
      project_id: number;
      reference: string;
      idempotency_key: string;
      description: string;
      posted_at: string;
    }>();

  if (existingEntry) {
    const milestoneMarker = `Milestone ${milestone.sequence_no}:`;
    if (
      existingEntry.project_id !== milestone.project_id ||
      !existingEntry.description.includes(milestoneMarker)
    ) {
      throw Object.assign(
        new Error('Idempotency key already used for a different project or milestone'),
        { statusCode: 409, code: 'IDEMPOTENCY_KEY_REUSE' }
      );
    }
    return {
      milestone,
      journalEntry: {
        ...existingEntry,
        total_debit_cents: milestone.amount_cents,
        total_credit_cents: milestone.amount_cents,
      },
      paymentReference: payload.payment_reference,
      alreadyFunded: true,
    };
  }

  if (milestone.status !== 'draft') {
    throw Object.assign(
      new Error(`Milestone cannot be funded from status '${milestone.status}'`),
      { statusCode: 409, code: 'INVALID_STATE_TRANSITION' }
    );
  }

  const fundingLines = [
    {
      accountCode: 'PLATFORM_HOLD' as const,
      debitCents: milestone.amount_cents,
      creditCents: 0,
    },
    {
      accountCode: 'CLIENT_ESCROW' as const,
      debitCents: 0,
      creditCents: milestone.amount_cents,
    },
  ];
  validateEscrowLines(fundingLines);

  const nowIso = new Date().toISOString();
  const expectedVersion = Number(milestone.version ?? 1);

  // Optimistic concurrency TOCTOU guard: atomically claim draft -> funded BEFORE posting to ledger
  const claimRes = await db
    .prepare(
      "UPDATE milestones SET status = 'funded', version = version + 1, updated_at = ? WHERE id = ? AND status = 'draft' AND version = ?"
    )
    .bind(nowIso, milestone.id, expectedVersion)
    .run();

  if ((claimRes.meta?.changes ?? 0) !== 1) {
    throw Object.assign(
      new Error('Milestone was already funded or transitioned concurrently'),
      { statusCode: 409, code: 'INVALID_STATE_TRANSITION' }
    );
  }

  const journalRef = generateJournalReference('JRN');
  const gatewayMethod = payload.payment_method || 'MockPay-SEPA';

  let journalEntry: PostedEscrowEntry;
  try {
    journalEntry = await postEscrowEntry(db, {
      projectId: milestone.project_id,
      reference: journalRef,
      idempotencyKey: payload.idempotency_key,
      description: `${gatewayMethod} escrow deposit for Milestone ${milestone.sequence_no}: ${milestone.title}`,
      lines: fundingLines,
      postedAt: nowIso,
    });
  } catch (err) {
    // Compensating rollback if ledger posting fails
    await db
      .prepare(
        "UPDATE milestones SET status = 'draft', version = version + 1, updated_at = ? WHERE id = ? AND status = 'funded'"
      )
      .bind(milestone.updated_at, milestone.id)
      .run();
    throw err;
  }

  const updated = await db
    .prepare('SELECT * FROM milestones WHERE id = ?')
    .bind(milestone.id)
    .first<MilestoneRow>();

  await writeAuditLog(db, {
    projectId: milestone.project_id,
    actorId: payload.actor_id ?? null,
    action: 'milestone.funded',
    subjectType: 'milestone',
    subjectId: milestone.id,
    ipAddress,
    meta: {
      from: 'draft',
      to: 'funded',
      amount_cents: milestone.amount_cents,
      payment_reference: payload.payment_reference,
      journal_reference: journalEntry.reference,
      gateway: gatewayMethod,
      hmac_verified: true,
    },
  });

  return {
    milestone: updated || { ...milestone, status: 'funded', updated_at: nowIso },
    journalEntry,
    paymentReference: payload.payment_reference,
    alreadyFunded: false,
  };
}
