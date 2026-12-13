import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { initializeAndSeedDatabase } from '../worker/seed';
import type { Env } from '../worker/types';

function normalizeParam(value: unknown): SQLInputValue {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'bigint' ||
    value instanceof Uint8Array
  ) {
    return value;
  }
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

class SqliteD1PreparedStatement {
  private readonly db: DatabaseSync;
  private readonly sql: string;
  private readonly params: SQLInputValue[];

  constructor(db: DatabaseSync, sql: string, params: SQLInputValue[] = []) {
    this.db = db;
    this.sql = sql;
    this.params = params;
  }

  bind(...values: unknown[]): SqliteD1PreparedStatement {
    return new SqliteD1PreparedStatement(
      this.db,
      this.sql,
      values.map(normalizeParam)
    );
  }

  first<T = unknown>(colName?: string): Promise<T | null> {
    const stmt = this.db.prepare(this.sql);
    const row = stmt.get(...this.params) as Record<string, unknown> | undefined;
    if (!row) return Promise.resolve(null);
    if (colName !== undefined) {
      return Promise.resolve((row[colName] as T) ?? null);
    }
    return Promise.resolve({ ...row } as T);
  }

  all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const stmt = this.db.prepare(this.sql);
    const rows = stmt.all(...this.params) as Record<string, unknown>[];
    const results = rows.map((r) => ({ ...r })) as T[];
    return Promise.resolve({
      results,
      success: true,
      meta: {
        duration: 0,
        size_after: 0,
        rows_read: results.length,
        rows_written: 0,
        last_row_id: 0,
        changed_db: false,
        changes: 0,
      },
    });
  }

  run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const trimmed = this.sql.trim().toUpperCase();
    if (trimmed.startsWith('SELECT') || trimmed.startsWith('PRAGMA')) {
      return this.all<T>();
    }
    const stmt = this.db.prepare(this.sql);
    const info = stmt.run(...this.params);
    return Promise.resolve({
      results: [] as T[],
      success: true,
      meta: {
        duration: 0,
        size_after: 0,
        rows_read: 0,
        rows_written: Number(info.changes ?? 0),
        last_row_id: Number(info.lastInsertRowid ?? 0),
        changed_db: Number(info.changes ?? 0) > 0,
        changes: Number(info.changes ?? 0),
      },
    });
  }

  raw<T = unknown[]>(): Promise<T[]> {
    const stmt = this.db.prepare(this.sql);
    const rows = stmt.all(...this.params) as Record<string, unknown>[];
    return Promise.resolve(rows.map((r) => Object.values(r)) as T[]);
  }
}

export class SqliteD1Database {
  public readonly sqlite: DatabaseSync;

  constructor() {
    this.sqlite = new DatabaseSync(':memory:');
    this.sqlite.exec('PRAGMA foreign_keys = ON;');
  }

  prepare(query: string): D1PreparedStatement {
    return new SqliteD1PreparedStatement(
      this.sqlite,
      query
    ) as unknown as D1PreparedStatement;
  }

  async batch<T = unknown>(
    statements: D1PreparedStatement[]
  ): Promise<D1Result<T>[]> {
    const results: D1Result<T>[] = [];
    this.sqlite.exec('BEGIN IMMEDIATE');
    try {
      for (const stmt of statements) {
        const res = await stmt.run<T>();
        results.push(res);
      }
      this.sqlite.exec('COMMIT');
      return results;
    } catch (err) {
      try {
        this.sqlite.exec('ROLLBACK');
      } catch {
        // ignore rollback error if transaction already closed
      }
      throw err;
    }
  }

  exec(query: string): Promise<D1ExecResult> {
    this.sqlite.exec(query);
    return Promise.resolve({ count: 1, duration: 0 });
  }

  dump(): Promise<ArrayBuffer> {
    return Promise.resolve(new ArrayBuffer(0));
  }

  close(): void {
    this.sqlite.close();
  }
}

export interface TestHarness {
  rawDb: SqliteD1Database;
  db: D1Database;
  env: Env;
  close: () => void;
}

export const TEST_SECRETS = {
  SESSION_SECRET: 'test-buildtrust-session-secret-0123456789abcdef',
  MOCKPAY_WEBHOOK_SECRET: 'test-buildtrust-mockpay-secret-0123456789abcdef',
  EVIDENCE_SIGNING_SECRET: 'test-buildtrust-evidence-secret-0123456789abcdef',
};

export async function createSeededTestEnv(
  overrides: Partial<Env> = {}
): Promise<TestHarness> {
  const rawDb = new SqliteD1Database();
  const db = rawDb as unknown as D1Database;
  await initializeAndSeedDatabase(db);

  const env: Env = {
    DB: db,
    APP_ENV: 'test',
    APP_URL: 'https://buildtrust.mysubshield.me',
    AI_MODEL: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    ...TEST_SECRETS,
    ...overrides,
  };

  return {
    rawDb,
    db,
    env,
    close: () => rawDb.close(),
  };
}
