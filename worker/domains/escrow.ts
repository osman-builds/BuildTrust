import type { EscrowAccountCode, SupportedCurrency } from '../types';

export const MAX_SAFE_MONEY_CENTS = 1_000_000_000; // 10,000,000.00 currency units cap

export class EscrowBalanceError extends Error {
  public readonly code: string;
  public readonly statusCode: 409 | 422;
  constructor(
    message: string,
    code = 'ESCROW_UNBALANCED',
    statusCode: 409 | 422 = 422
  ) {
    super(message);
    this.name = 'EscrowBalanceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface EscrowLineInput {
  accountCode: EscrowAccountCode;
  debitCents: number;
  creditCents: number;
}

export interface PostEscrowEntryInput {
  projectId: number;
  reference: string;
  idempotencyKey: string;
  description: string;
  lines: EscrowLineInput[];
  postedAt?: string;
}

export interface PostedEscrowEntry {
  id: number;
  project_id: number;
  reference: string;
  idempotency_key: string;
  description: string;
  posted_at: string;
  total_debit_cents: number;
  total_credit_cents: number;
}

export function validateEscrowLines(lines: EscrowLineInput[]): {
  totalDebit: number;
  totalCredit: number;
} {
  if (!lines || lines.length < 2) {
    throw new EscrowBalanceError(
      'Double-entry journal requires at least 2 lines.',
      'ESCROW_MIN_LINES',
      422
    );
  }

  let totalDebit = 0;
  let totalCredit = 0;

  for (const line of lines) {
    if (
      !Number.isSafeInteger(line.debitCents) ||
      !Number.isSafeInteger(line.creditCents) ||
      line.debitCents < 0 ||
      line.creditCents < 0 ||
      line.debitCents > MAX_SAFE_MONEY_CENTS ||
      line.creditCents > MAX_SAFE_MONEY_CENTS
    ) {
      throw new EscrowBalanceError(
        'Debit and credit amounts must be non-negative safe integers within contract limits.',
        'ESCROW_INVALID_AMOUNT',
        422
      );
    }
    if (line.debitCents > 0 && line.creditCents > 0) {
      throw new EscrowBalanceError(
        'A journal line cannot carry both debit and credit simultaneously.',
        'ESCROW_DUAL_SIDED_LINE',
        422
      );
    }
    if (line.debitCents === 0 && line.creditCents === 0) {
      throw new EscrowBalanceError(
        'A journal line must have a positive debit or credit amount.',
        'ESCROW_ZERO_LINE',
        422
      );
    }
    totalDebit += line.debitCents;
    totalCredit += line.creditCents;
  }

  if (
    !Number.isSafeInteger(totalDebit) ||
    !Number.isSafeInteger(totalCredit) ||
    totalDebit <= 0 ||
    totalDebit !== totalCredit
  ) {
    throw new EscrowBalanceError(
      `Unbalanced double-entry journal: debits (${totalDebit}) !== credits (${totalCredit}).`,
      'ESCROW_UNBALANCED',
      422
    );
  }

  return { totalDebit, totalCredit };
}

export async function ensureProjectEscrowAccounts(
  db: D1Database,
  projectId: number,
  currency: SupportedCurrency | string = 'EUR'
): Promise<Map<EscrowAccountCode, number>> {
  const codes: EscrowAccountCode[] = [
    'PLATFORM_HOLD',
    'CLIENT_ESCROW',
    'CONTRACTOR_PAYABLE',
  ];

  await db.batch(
    codes.map((code) =>
      db
        .prepare(
          'INSERT OR IGNORE INTO escrow_accounts (project_id, code, currency) VALUES (?, ?, ?)'
        )
        .bind(projectId, code, currency)
    )
  );

  const { results } = await db
    .prepare('SELECT id, code FROM escrow_accounts WHERE project_id = ?')
    .bind(projectId)
    .all<{ id: number; code: EscrowAccountCode }>();

  const map = new Map<EscrowAccountCode, number>();
  for (const row of results) {
    map.set(row.code, row.id);
  }
  return map;
}

export async function getClientEscrowBalanceCents(
  db: D1Database,
  projectId: number
): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COALESCE(SUM(l.credit_cents), 0) - COALESCE(SUM(l.debit_cents), 0) AS balance_cents
       FROM escrow_journal_lines l
       INNER JOIN escrow_accounts a ON a.id = l.account_id
       WHERE a.project_id = ? AND a.code = 'CLIENT_ESCROW'`
    )
    .bind(projectId)
    .first<{ balance_cents: number }>();

  return Number(row?.balance_cents ?? 0);
}

/**
 * Validates and atomically posts a balanced double-entry journal entry.
 * Invariant: lines.length >= 2, all amounts safe integers in [0, MAX_SAFE_MONEY_CENTS],
 * SUM(debit_cents) === SUM(credit_cents) > 0.
 * Safely handles concurrent UNIQUE(idempotency_key) races without throwing 500.
 */
export async function postEscrowEntry(
  db: D1Database,
  input: PostEscrowEntryInput
): Promise<PostedEscrowEntry> {
  const { totalDebit, totalCredit } = validateEscrowLines(input.lines);

  const existing = await db
    .prepare(
      'SELECT id, project_id, reference, idempotency_key, description, posted_at FROM escrow_journal_entries WHERE idempotency_key = ?'
    )
    .bind(input.idempotencyKey)
    .first<{
      id: number;
      project_id: number;
      reference: string;
      idempotency_key: string;
      description: string;
      posted_at: string;
    }>();

  if (existing) {
    if (existing.project_id !== input.projectId) {
      throw new EscrowBalanceError(
        'Idempotency key already belongs to another project.',
        'IDEMPOTENCY_KEY_REUSE',
        409
      );
    }
    return {
      ...existing,
      total_debit_cents: totalDebit,
      total_credit_cents: totalCredit,
    };
  }

  const projectRow = await db
    .prepare('SELECT currency FROM projects WHERE id = ?')
    .bind(input.projectId)
    .first<{ currency: string }>();

  const accountMap = await ensureProjectEscrowAccounts(
    db,
    input.projectId,
    projectRow?.currency || 'EUR'
  );
  const postedAt = input.postedAt || new Date().toISOString();

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        'INSERT INTO escrow_journal_entries (project_id, reference, idempotency_key, description, posted_at) VALUES (?, ?, ?, ?, ?)'
      )
      .bind(
        input.projectId,
        input.reference,
        input.idempotencyKey,
        input.description,
        postedAt
      ),
  ];

  for (const line of input.lines) {
    const accountId = accountMap.get(line.accountCode);
    if (!accountId) {
      throw new EscrowBalanceError(
        `Unknown escrow account code: ${line.accountCode}`,
        'ESCROW_UNKNOWN_ACCOUNT',
        422
      );
    }
    statements.push(
      db
        .prepare(
          'INSERT INTO escrow_journal_lines (entry_id, account_id, debit_cents, credit_cents) VALUES ((SELECT id FROM escrow_journal_entries WHERE reference = ?), ?, ?, ?)'
        )
        .bind(input.reference, accountId, line.debitCents, line.creditCents)
    );
  }

  try {
    await db.batch(statements);
  } catch (err) {
    // Handle concurrent UNIQUE constraint race on idempotency_key gracefully
    const winner = await db
      .prepare(
        'SELECT id, project_id, reference, idempotency_key, description, posted_at FROM escrow_journal_entries WHERE idempotency_key = ?'
      )
      .bind(input.idempotencyKey)
      .first<{
        id: number;
        project_id: number;
        reference: string;
        idempotency_key: string;
        description: string;
        posted_at: string;
      }>();
    if (winner) {
      if (winner.project_id !== input.projectId) {
        throw new EscrowBalanceError(
          'Idempotency key already belongs to another project.',
          'IDEMPOTENCY_KEY_REUSE',
          409
        );
      }
      return {
        ...winner,
        total_debit_cents: totalDebit,
        total_credit_cents: totalCredit,
      };
    }
    throw err;
  }

  const created = await db
    .prepare(
      'SELECT id, project_id, reference, idempotency_key, description, posted_at FROM escrow_journal_entries WHERE reference = ?'
    )
    .bind(input.reference)
    .first<{
      id: number;
      project_id: number;
      reference: string;
      idempotency_key: string;
      description: string;
      posted_at: string;
    }>();

  if (!created) {
    throw new Error('Failed to persist escrow journal entry');
  }

  return {
    ...created,
    total_debit_cents: totalDebit,
    total_credit_cents: totalCredit,
  };
}

export interface LedgerEntryWithLines {
  id: number;
  project_id: number;
  reference: string;
  idempotency_key: string;
  description: string;
  posted_at: string;
  total_debit_cents: number;
  total_credit_cents: number;
  lines: Array<{
    id: number;
    account_id: number;
    account_code: EscrowAccountCode;
    debit_cents: number;
    credit_cents: number;
  }>;
}

export interface EscrowAccountBalanceRow {
  id: number;
  code: EscrowAccountCode;
  currency: string;
  debit_cents: number;
  credit_cents: number;
  balance_cents: number;
}

export interface ProjectEscrowSummary {
  currency: string;
  accounts: EscrowAccountBalanceRow[];
  balances: {
    PLATFORM_HOLD: number;
    CLIENT_ESCROW: number;
    CONTRACTOR_PAYABLE: number;
  };
  total_debits_cents: number;
  total_credits_cents: number;
  is_balanced: boolean;
  totals: {
    total_debit_cents: number;
    total_credit_cents: number;
    is_balanced: boolean;
  };
  entries: LedgerEntryWithLines[];
}

export async function getProjectEscrowSummary(
  db: D1Database,
  projectId: number
): Promise<ProjectEscrowSummary> {
  const projectRow = await db
    .prepare('SELECT currency FROM projects WHERE id = ?')
    .bind(projectId)
    .first<{ currency: string }>();
  const currency = projectRow?.currency || 'EUR';

  const accountMap = await ensureProjectEscrowAccounts(db, projectId, currency);

  const { results: entries } = await db
    .prepare(
      'SELECT id, project_id, reference, idempotency_key, description, posted_at FROM escrow_journal_entries WHERE project_id = ? ORDER BY posted_at DESC, id DESC'
    )
    .bind(projectId)
    .all<{
      id: number;
      project_id: number;
      reference: string;
      idempotency_key: string;
      description: string;
      posted_at: string;
    }>();

  const { results: lines } = await db
    .prepare(
      `SELECT l.id, l.entry_id, l.account_id, a.code AS account_code, l.debit_cents, l.credit_cents
       FROM escrow_journal_lines l
       INNER JOIN escrow_accounts a ON a.id = l.account_id
       INNER JOIN escrow_journal_entries e ON e.id = l.entry_id
       WHERE e.project_id = ?
       ORDER BY l.id ASC`
    )
    .bind(projectId)
    .all<{
      id: number;
      entry_id: number;
      account_id: number;
      account_code: EscrowAccountCode;
      debit_cents: number;
      credit_cents: number;
    }>();

  let totalDebit = 0;
  let totalCredit = 0;
  let platformHoldDebit = 0;
  let platformHoldCredit = 0;
  let clientEscrowDebit = 0;
  let clientEscrowCredit = 0;
  let contractorPayableDebit = 0;
  let contractorPayableCredit = 0;

  const linesByEntry = new Map<
    number,
    Array<{
      id: number;
      account_id: number;
      account_code: EscrowAccountCode;
      debit_cents: number;
      credit_cents: number;
    }>
  >();

  for (const line of lines) {
    totalDebit += line.debit_cents;
    totalCredit += line.credit_cents;

    if (line.account_code === 'PLATFORM_HOLD') {
      platformHoldDebit += line.debit_cents;
      platformHoldCredit += line.credit_cents;
    } else if (line.account_code === 'CLIENT_ESCROW') {
      clientEscrowDebit += line.debit_cents;
      clientEscrowCredit += line.credit_cents;
    } else if (line.account_code === 'CONTRACTOR_PAYABLE') {
      contractorPayableDebit += line.debit_cents;
      contractorPayableCredit += line.credit_cents;
    }

    const arr = linesByEntry.get(line.entry_id) || [];
    arr.push({
      id: line.id,
      account_id: line.account_id,
      account_code: line.account_code,
      debit_cents: line.debit_cents,
      credit_cents: line.credit_cents,
    });
    linesByEntry.set(line.entry_id, arr);
  }

  const enrichedEntries: LedgerEntryWithLines[] = entries.map((entry) => {
    const entryLines = linesByEntry.get(entry.id) || [];
    const entryDebit = entryLines.reduce((acc, l) => acc + l.debit_cents, 0);
    const entryCredit = entryLines.reduce((acc, l) => acc + l.credit_cents, 0);
    return {
      ...entry,
      total_debit_cents: entryDebit,
      total_credit_cents: entryCredit,
      lines: entryLines,
    };
  });

  const platformHoldBalance = platformHoldDebit - platformHoldCredit;
  const clientEscrowBalance = clientEscrowCredit - clientEscrowDebit;
  const contractorPayableBalance = contractorPayableCredit - contractorPayableDebit;
  const isBalanced = totalDebit === totalCredit;

  const accounts: EscrowAccountBalanceRow[] = [
    {
      id: accountMap.get('CLIENT_ESCROW') ?? 0,
      code: 'CLIENT_ESCROW',
      currency,
      debit_cents: clientEscrowDebit,
      credit_cents: clientEscrowCredit,
      balance_cents: clientEscrowBalance,
    },
    {
      id: accountMap.get('CONTRACTOR_PAYABLE') ?? 0,
      code: 'CONTRACTOR_PAYABLE',
      currency,
      debit_cents: contractorPayableDebit,
      credit_cents: contractorPayableCredit,
      balance_cents: contractorPayableBalance,
    },
    {
      id: accountMap.get('PLATFORM_HOLD') ?? 0,
      code: 'PLATFORM_HOLD',
      currency,
      debit_cents: platformHoldDebit,
      credit_cents: platformHoldCredit,
      balance_cents: platformHoldBalance,
    },
  ];

  return {
    currency,
    accounts,
    balances: {
      PLATFORM_HOLD: platformHoldBalance,
      CLIENT_ESCROW: clientEscrowBalance,
      CONTRACTOR_PAYABLE: contractorPayableBalance,
    },
    total_debits_cents: totalDebit,
    total_credits_cents: totalCredit,
    is_balanced: isBalanced,
    totals: {
      total_debit_cents: totalDebit,
      total_credit_cents: totalCredit,
      is_balanced: isBalanced,
    },
    entries: enrichedEntries,
  };
}

export interface IdempotencyCheckResult {
  hit: boolean;
  conflict?: boolean;
  statusCode?: number;
  body?: unknown;
}

export async function checkIdempotency(
  db: D1Database,
  key: string,
  userId: number,
  route: string
): Promise<IdempotencyCheckResult> {
  const row = await db
    .prepare(
      'SELECT idempotency_key, user_id, route, status_code, response_json FROM idempotency_cache WHERE idempotency_key = ?'
    )
    .bind(key)
    .first<{
      idempotency_key: string;
      user_id: number;
      route: string;
      status_code: number;
      response_json: string;
    }>();

  if (!row) {
    return { hit: false };
  }

  if (row.user_id !== userId || row.route !== route) {
    return { hit: true, conflict: true };
  }

  return {
    hit: true,
    statusCode: row.status_code,
    body: JSON.parse(row.response_json),
  };
}

export async function saveIdempotency(
  db: D1Database,
  key: string,
  userId: number,
  route: string,
  statusCode: number,
  body: unknown
): Promise<void> {
  try {
    await db
      .prepare(
        'INSERT OR IGNORE INTO idempotency_cache (idempotency_key, user_id, route, status_code, response_json, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .bind(
        key,
        userId,
        route,
        statusCode,
        JSON.stringify(body),
        new Date().toISOString()
      )
      .run();
  } catch {
    // Safe ignore if concurrent writer won the INSERT race
  }
}

export async function writeAuditLog(
  db: D1Database,
  input: {
    projectId: number | null;
    actorId: number | null;
    action: string;
    subjectType: string;
    subjectId: string | number;
    ipAddress: string;
    meta?: Record<string, unknown>;
  }
): Promise<void> {
  await db
    .prepare(
      'INSERT INTO audit_logs (project_id, actor_id, action, subject_type, subject_id, ip_address, meta_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(
      input.projectId,
      input.actorId,
      input.action,
      input.subjectType,
      String(input.subjectId),
      input.ipAddress || '0.0.0.0',
      JSON.stringify(input.meta || {}),
      new Date().toISOString()
    )
    .run();
}

export function generateJournalReference(prefix = 'JRN'): string {
  const now = new Date();
  const ymd = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}`;
  const rand = crypto.randomUUID().slice(0, 6).toUpperCase();
  return `${prefix}-${ymd}-${rand}`;
}
