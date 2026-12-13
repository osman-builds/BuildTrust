-- BuildTrust Concurrency, Scale & Chunked Private Storage Migration
-- 1. Chunked private binary storage (384KB raw -> ~512KB base64 per row, well under D1 1MB ceiling)
-- 2. Optimistic concurrency control version columns on milestones and variation_orders
-- 3. Composite B-tree indexes across all high-traffic query paths

CREATE TABLE IF NOT EXISTS evidence_blob_chunks (
  evidence_id INTEGER NOT NULL REFERENCES evidence_files(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
  content_base64 TEXT NOT NULL,
  PRIMARY KEY (evidence_id, chunk_index)
);

ALTER TABLE milestones ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE variation_orders ADD COLUMN version INTEGER NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_milestones_project_status ON milestones(project_id, status);
CREATE INDEX IF NOT EXISTS idx_vo_project_status ON variation_orders(project_id, status);
CREATE INDEX IF NOT EXISTS idx_escrow_lines_account_entry ON escrow_journal_lines(account_id, entry_id);
CREATE INDEX IF NOT EXISTS idx_rate_limits_window ON rate_limits(window_start);
CREATE INDEX IF NOT EXISTS idx_idempotency_user_created ON idempotency_cache(user_id, created_at);
