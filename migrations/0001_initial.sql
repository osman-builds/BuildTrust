-- BuildTrust D1 Initial Schema
-- 15 tables: 12 core domain tables + private evidence_blobs + idempotency_cache + rate_limits
-- Multi-currency ISO-4217 international escrow ledger

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('client', 'contractor', 'mediator')),
  avatar_url TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  site_address TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'EUR' CHECK (currency IN ('USD', 'EUR', 'GBP', 'CHF', 'AED', 'KES', 'UGX', 'TZS', 'RWF', 'ETB', 'ZAR', 'CAD', 'AUD', 'SGD', 'JPY')),
  total_contract_cents INTEGER NOT NULL CHECK (total_contract_cents >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'completed', 'disputed')),
  cover_image_url TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS project_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('client', 'contractor', 'mediator')),
  joined_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE(project_id, user_id)
);

CREATE TABLE IF NOT EXISTS boq_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  item_code TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  quantity REAL NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL,
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  locked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE(project_id, item_code)
);

CREATE TABLE IF NOT EXISTS milestones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  sequence_no INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'funded', 'in_progress', 'submitted', 'disputed', 'released')),
  due_date TEXT,
  dispute_reason TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE(project_id, sequence_no)
);

CREATE TABLE IF NOT EXISTS evidence_files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  milestone_id INTEGER NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
  uploaded_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  storage_key TEXT NOT NULL UNIQUE,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  sha256_hash TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  gps_note TEXT,
  preview_image_url TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS evidence_blobs (
  evidence_id INTEGER PRIMARY KEY REFERENCES evidence_files(id) ON DELETE CASCADE,
  content_base64 TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS variation_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  milestone_id INTEGER REFERENCES milestones(id) ON DELETE SET NULL,
  vo_number TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  line_items_text TEXT NOT NULL,
  requested_cents INTEGER NOT NULL CHECK (requested_cents > 0),
  pdf_storage_key TEXT,
  status TEXT NOT NULL DEFAULT 'pending_ai' CHECK (status IN ('pending_ai', 'awaiting_client', 'approved', 'rejected')),
  client_note TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  decided_at TEXT
);

CREATE TABLE IF NOT EXISTS ai_scope_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  variation_order_id INTEGER NOT NULL REFERENCES variation_orders(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('low', 'medium', 'high')),
  flags_json TEXT NOT NULL,
  summary TEXT NOT NULL,
  raw_verified INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS escrow_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  code TEXT NOT NULL CHECK (code IN ('CLIENT_ESCROW', 'CONTRACTOR_PAYABLE', 'PLATFORM_HOLD')),
  currency TEXT NOT NULL DEFAULT 'EUR' CHECK (currency IN ('USD', 'EUR', 'GBP', 'CHF', 'AED', 'KES', 'UGX', 'TZS', 'RWF', 'ETB', 'ZAR', 'CAD', 'AUD', 'SGD', 'JPY')),
  UNIQUE(project_id, code)
);

CREATE TABLE IF NOT EXISTS escrow_journal_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  reference TEXT NOT NULL UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  posted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS escrow_journal_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_id INTEGER NOT NULL REFERENCES escrow_journal_entries(id) ON DELETE CASCADE,
  account_id INTEGER NOT NULL REFERENCES escrow_accounts(id) ON DELETE RESTRICT,
  debit_cents INTEGER NOT NULL DEFAULT 0 CHECK (debit_cents >= 0),
  credit_cents INTEGER NOT NULL DEFAULT 0 CHECK (credit_cents >= 0)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  ip_address TEXT NOT NULL DEFAULT '0.0.0.0',
  meta_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS idempotency_cache (
  idempotency_key TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  route TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  response_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 1,
  window_start INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_project_members_user ON project_members(user_id, project_id);
CREATE INDEX IF NOT EXISTS idx_boq_items_project ON boq_items(project_id);
CREATE INDEX IF NOT EXISTS idx_milestones_project ON milestones(project_id, sequence_no);
CREATE INDEX IF NOT EXISTS idx_evidence_milestone ON evidence_files(milestone_id, created_at);
CREATE INDEX IF NOT EXISTS idx_vo_project ON variation_orders(project_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ai_reviews_vo ON ai_scope_reviews(variation_order_id, created_at);
CREATE INDEX IF NOT EXISTS idx_escrow_entries_project ON escrow_journal_entries(project_id, posted_at);
CREATE INDEX IF NOT EXISTS idx_escrow_lines_entry ON escrow_journal_lines(entry_id);
CREATE INDEX IF NOT EXISTS idx_escrow_lines_account ON escrow_journal_lines(account_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_project ON audit_logs(project_id, created_at);
