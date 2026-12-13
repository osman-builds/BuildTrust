import {
  generateJournalReference,
  getClientEscrowBalanceCents,
  postEscrowEntry,
  validateEscrowLines,
  writeAuditLog,
  type PostedEscrowEntry,
} from './escrow';
import type { MilestoneRow, MilestoneStatus, UserRole } from '../types';

export class MilestoneTransitionError extends Error {
  public readonly statusCode: 400 | 403 | 409 | 422;
  public readonly code: string;

  constructor(message: string, statusCode: 400 | 403 | 409 | 422, code: string) {
    super(message);
    this.name = 'MilestoneTransitionError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface TransitionRule {
  from: MilestoneStatus[];
  to: MilestoneStatus;
  allowedRoles: Array<UserRole | 'webhook'>;
}

export const MILESTONE_TRANSITIONS: Record<string, TransitionRule> = {
  fund: {
    from: ['draft'],
    to: 'funded',
    allowedRoles: ['webhook'],
  },
  start: {
    from: ['funded'],
    to: 'in_progress',
    allowedRoles: ['contractor'],
  },
  submit: {
    from: ['in_progress'],
    to: 'submitted',
    allowedRoles: ['contractor'],
  },
  release: {
    from: ['submitted'],
    to: 'released',
    allowedRoles: ['client'],
  },
  dispute: {
    from: ['funded', 'in_progress', 'submitted'],
    to: 'disputed',
    allowedRoles: ['client', 'contractor'],
  },
  resolve_release: {
    from: ['disputed'],
    to: 'released',
    allowedRoles: ['mediator'],
  },
  resolve_refund_to_escrow: {
    from: ['disputed'],
    to: 'funded',
    allowedRoles: ['mediator'],
  },
};

export async function getLatestMilestoneEvidenceHash(
  db: D1Database,
  milestoneId: number
): Promise<string | null> {
  const row = await db
    .prepare(
      'SELECT sha256_hash FROM evidence_files WHERE milestone_id = ? ORDER BY created_at DESC, id DESC LIMIT 1'
    )
    .bind(milestoneId)
    .first<{ sha256_hash: string }>();
  return row ? row.sha256_hash : null;
}

export interface TransitionMilestoneInput {
  db: D1Database;
  milestone: MilestoneRow;
  action: keyof typeof MILESTONE_TRANSITIONS;
  actorRole: UserRole | 'webhook';
  actorId: number | null;
  ipAddress: string;
  idempotencyKey?: string;
  reason?: string;
  note?: string;
}

export interface TransitionMilestoneResult {
  milestone: MilestoneRow;
  journalEntry: PostedEscrowEntry | null;
  latestEvidenceSha256: string | null;
}

export async function transitionMilestone(
  input: TransitionMilestoneInput
): Promise<TransitionMilestoneResult> {
  const rule = MILESTONE_TRANSITIONS[input.action];
  if (!rule) {
    throw new MilestoneTransitionError(
      `Unsupported milestone action: ${String(input.action)}`,
      400,
      'INVALID_ACTION'
    );
  }

  if (!rule.allowedRoles.includes(input.actorRole)) {
    throw new MilestoneTransitionError(
      `Forbidden: role '${input.actorRole}' cannot perform '${String(input.action)}' on a milestone.`,
      403,
      'FORBIDDEN_ROLE'
    );
  }

  if (!rule.from.includes(input.milestone.status)) {
    throw new MilestoneTransitionError(
      `Invalid milestone state transition from '${input.milestone.status}' to '${rule.to}'.`,
      409,
      'INVALID_STATE_TRANSITION'
    );
  }

  const latestEvidenceSha256 = await getLatestMilestoneEvidenceHash(
    input.db,
    input.milestone.id
  );

  // Enforce verified site proof before contractor submits a milestone for release
  if (input.action === 'submit' && !latestEvidenceSha256) {
    throw new MilestoneTransitionError(
      'Upload at least one verified SHA-256 site evidence file before submitting for client approval.',
      422,
      'EVIDENCE_REQUIRED'
    );
  }

  const releaseLines =
    rule.to === 'released'
      ? [
          {
            accountCode: 'CLIENT_ESCROW' as const,
            debitCents: input.milestone.amount_cents,
            creditCents: 0,
          },
          {
            accountCode: 'CONTRACTOR_PAYABLE' as const,
            debitCents: 0,
            creditCents: input.milestone.amount_cents,
          },
        ]
      : null;

  // SEC-02: Validate ledger lines and verify sufficient CLIENT_ESCROW balance BEFORE claiming state
  if (releaseLines) {
    validateEscrowLines(releaseLines);
    const clientEscrowBalance = await getClientEscrowBalanceCents(
      input.db,
      input.milestone.project_id
    );
    if (clientEscrowBalance < input.milestone.amount_cents) {
      throw new MilestoneTransitionError(
        `Insufficient CLIENT_ESCROW balance (${clientEscrowBalance}) to release milestone (${input.milestone.amount_cents}).`,
        409,
        'INSUFFICIENT_ESCROW_BALANCE'
      );
    }
  }

  const nowIso = new Date().toISOString();
  const nextDisputeReason =
    rule.to === 'disputed'
      ? (input.reason || 'Dispute flagged for mediator review').slice(0, 500)
      : rule.to === 'funded' || rule.to === 'released'
        ? null
        : input.milestone.dispute_reason;

  const expectedVersion = Number(input.milestone.version ?? 1);

  // Optimistic concurrency TOCTOU guard: atomically claim transition via status + version
  const updateRes = await input.db
    .prepare(
      'UPDATE milestones SET status = ?, dispute_reason = ?, version = version + 1, updated_at = ? WHERE id = ? AND status = ? AND version = ?'
    )
    .bind(
      rule.to,
      nextDisputeReason,
      nowIso,
      input.milestone.id,
      input.milestone.status,
      expectedVersion
    )
    .run();

  if ((updateRes.meta?.changes ?? 0) !== 1) {
    throw new MilestoneTransitionError(
      `Milestone state changed concurrently; cannot transition from '${input.milestone.status}' to '${rule.to}'.`,
      409,
      'INVALID_STATE_TRANSITION'
    );
  }

  let journalEntry: PostedEscrowEntry | null = null;

  if (releaseLines) {
    const idempKey =
      input.idempotencyKey ||
      `release-m${input.milestone.id}-${crypto.randomUUID()}`;
    const ref = generateJournalReference('JRN');
    const actorLabel =
      input.actorRole === 'mediator'
        ? 'Mediator arbitration release'
        : 'Client escrow release';

    try {
      journalEntry = await postEscrowEntry(input.db, {
        projectId: input.milestone.project_id,
        reference: ref,
        idempotencyKey: idempKey,
        description: `${actorLabel} for Milestone ${input.milestone.sequence_no}: ${input.milestone.title}`,
        lines: releaseLines,
        postedAt: nowIso,
      });
    } catch (err) {
      // Compensating rollback if ledger posting fails
      await input.db
        .prepare(
          'UPDATE milestones SET status = ?, dispute_reason = ?, version = version + 1, updated_at = ? WHERE id = ? AND status = ?'
        )
        .bind(
          input.milestone.status,
          input.milestone.dispute_reason,
          input.milestone.updated_at,
          input.milestone.id,
          rule.to
        )
        .run();
      throw err;
    }
  }

  const updated = await input.db
    .prepare('SELECT * FROM milestones WHERE id = ?')
    .bind(input.milestone.id)
    .first<MilestoneRow>();

  if (!updated) {
    throw new Error('Milestone vanished after update');
  }

  const auditAction =
    input.action === 'resolve_release' || input.action === 'resolve_refund_to_escrow'
      ? `milestone.mediator_${input.action === 'resolve_release' ? 'released' : 'returned_to_escrow'}`
      : `milestone.${rule.to}`;

  await writeAuditLog(input.db, {
    projectId: input.milestone.project_id,
    actorId: input.actorId,
    action: auditAction,
    subjectType: 'milestone',
    subjectId: input.milestone.id,
    ipAddress: input.ipAddress,
    meta: {
      from: input.milestone.status,
      to: rule.to,
      amount_cents: input.milestone.amount_cents,
      journal_reference: journalEntry?.reference ?? null,
      latest_evidence_sha256: latestEvidenceSha256,
      reason: input.reason ?? null,
      note: input.note ?? null,
    },
  });

  return {
    milestone: updated,
    journalEntry,
    latestEvidenceSha256,
  };
}
