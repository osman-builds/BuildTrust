/**
 * Exportable schema & international demo seed helpers for automated Vitest suites and local setup.
 * Mirrors migrations/0001_initial.sql, migrations/0002_seed.sql, and migrations/0003_concurrency_and_scale.sql.
 */

// Test/seed fixture credential must be provided via environment variable (never hardcoded in worker source)
export const DEMO_PASSWORD_PLAIN =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
    ?.DEMO_SEED_PASSWORD ?? '';

export const DEMO_USERS = {
  client: {
    id: 1,
    name: 'Sarah Wojak',
    email: 'amina.hassan@buildtrust.io',
    role: 'client' as const,
    passwordHash:
      'pbkdf2_sha256$100000$a1b2c3d4e5f60718293a4b5c6d7e8f01$74c53b39773ea23edb343c6afec0d2eceac86ef8b171d0dff07ccc926fc69bdc',
    avatarUrl: '/images/avatar-client.jpg',
  },
  contractor: {
    id: 2,
    name: 'Musa Kami',
    email: 'abdi.farah@buildtrust.io',
    role: 'contractor' as const,
    passwordHash:
      'pbkdf2_sha256$100000$b2c3d4e5f60718293a4b5c6d7e8f01a2$a0029c5bf4ce01e0470af66fcd25023fde4c4ed2f62fbb352ad5928be747259e',
    avatarUrl: '/images/avatar-contractor.jpg',
  },
  mediator: {
    id: 3,
    name: 'Eng. David Ochieng, MRICS',
    email: 'david.ochieng@buildtrust.io',
    role: 'mediator' as const,
    passwordHash:
      'pbkdf2_sha256$100000$c3d4e5f60718293a4b5c6d7e8f01a2b3$3e1559e75893e3e2f0e257ebc82c499d5ca7720980c65d038539a643e6aa2797',
    avatarUrl: '/images/avatar-mediator.jpg',
  },
  outsider: {
    id: 4,
    name: 'External Auditor',
    email: 'outsider@external-firm.eu',
    role: 'client' as const,
    passwordHash:
      'pbkdf2_sha256$100000$d4e5f60718293a4b5c6d7e8f01a2b3c4$b7e809c3d973452edceae7951f76b5fd34e92ba235202d68db7d7af58425186e',
    avatarUrl: '/images/avatar-client.jpg',
  },
};

export const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('client', 'contractor', 'mediator')),
    avatar_url TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    site_address TEXT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'EUR' CHECK (currency IN ('USD', 'EUR', 'GBP', 'CHF', 'AED', 'KES', 'UGX', 'TZS', 'RWF', 'ETB', 'ZAR', 'CAD', 'AUD', 'SGD', 'JPY')),
    total_contract_cents INTEGER NOT NULL CHECK (total_contract_cents >= 0),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'completed', 'disputed')),
    cover_image_url TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS project_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('client', 'contractor', 'mediator')),
    joined_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE(project_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS boq_items (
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
  )`,
  `CREATE TABLE IF NOT EXISTS milestones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    sequence_no INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'funded', 'in_progress', 'submitted', 'disputed', 'released')),
    due_date TEXT,
    dispute_reason TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE(project_id, sequence_no)
  )`,
  `CREATE TABLE IF NOT EXISTS evidence_files (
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
  )`,
  `CREATE TABLE IF NOT EXISTS evidence_blobs (
    evidence_id INTEGER PRIMARY KEY REFERENCES evidence_files(id) ON DELETE CASCADE,
    content_base64 TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS evidence_blob_chunks (
    evidence_id INTEGER NOT NULL REFERENCES evidence_files(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
    content_base64 TEXT NOT NULL,
    PRIMARY KEY (evidence_id, chunk_index)
  )`,
  `CREATE TABLE IF NOT EXISTS variation_orders (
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
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    decided_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS ai_scope_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    variation_order_id INTEGER NOT NULL REFERENCES variation_orders(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    risk_level TEXT NOT NULL CHECK (risk_level IN ('low', 'medium', 'high')),
    flags_json TEXT NOT NULL,
    summary TEXT NOT NULL,
    raw_verified INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS escrow_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    code TEXT NOT NULL CHECK (code IN ('CLIENT_ESCROW', 'CONTRACTOR_PAYABLE', 'PLATFORM_HOLD')),
    currency TEXT NOT NULL DEFAULT 'EUR' CHECK (currency IN ('USD', 'EUR', 'GBP', 'CHF', 'AED', 'KES', 'UGX', 'TZS', 'RWF', 'ETB', 'ZAR', 'CAD', 'AUD', 'SGD', 'JPY')),
    UNIQUE(project_id, code)
  )`,
  `CREATE TABLE IF NOT EXISTS escrow_journal_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    reference TEXT NOT NULL UNIQUE,
    idempotency_key TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    posted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS escrow_journal_lines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entry_id INTEGER NOT NULL REFERENCES escrow_journal_entries(id) ON DELETE CASCADE,
    account_id INTEGER NOT NULL REFERENCES escrow_accounts(id) ON DELETE RESTRICT,
    debit_cents INTEGER NOT NULL DEFAULT 0 CHECK (debit_cents >= 0),
    credit_cents INTEGER NOT NULL DEFAULT 0 CHECK (credit_cents >= 0)
  )`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
    actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    subject_type TEXT NOT NULL,
    subject_id TEXT NOT NULL,
    ip_address TEXT NOT NULL DEFAULT '0.0.0.0',
    meta_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS idempotency_cache (
    idempotency_key TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    route TEXT NOT NULL,
    status_code INTEGER NOT NULL,
    response_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
    bucket_key TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 1,
    window_start INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_project_members_user ON project_members(user_id, project_id)`,
  `CREATE INDEX IF NOT EXISTS idx_milestones_project_status ON milestones(project_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_evidence_milestone ON evidence_files(milestone_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_vo_project_status ON variation_orders(project_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_escrow_entries_project ON escrow_journal_entries(project_id, posted_at)`,
  `CREATE INDEX IF NOT EXISTS idx_escrow_lines_account_entry ON escrow_journal_lines(account_id, entry_id)`,
  `CREATE INDEX IF NOT EXISTS idx_audit_logs_project ON audit_logs(project_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_rate_limits_window ON rate_limits(window_start)`,
  `CREATE INDEX IF NOT EXISTS idx_idempotency_user_created ON idempotency_cache(user_id, created_at)`,
];

export const SEED_STATEMENTS: string[] = [
  `INSERT OR IGNORE INTO users (id, name, email, password_hash, role, avatar_url, created_at) VALUES
    (1, 'Amina Hassan', 'amina.hassan@buildtrust.io', 'pbkdf2_sha256$100000$a1b2c3d4e5f60718293a4b5c6d7e8f01$74c53b39773ea23edb343c6afec0d2eceac86ef8b171d0dff07ccc926fc69bdc', 'client', '/images/avatar-client.jpg', '2026-03-01T09:00:00Z'),
    (2, 'Abdi Farah', 'abdi.farah@buildtrust.io', 'pbkdf2_sha256$100000$b2c3d4e5f60718293a4b5c6d7e8f01a2$a0029c5bf4ce01e0470af66fcd25023fde4c4ed2f62fbb352ad5928be747259e', 'contractor', '/images/avatar-contractor.jpg', '2026-03-01T09:05:00Z'),
    (3, 'Eng. David Ochieng, MRICS', 'david.ochieng@buildtrust.io', 'pbkdf2_sha256$100000$c3d4e5f60718293a4b5c6d7e8f01a2b3$3e1559e75893e3e2f0e257ebc82c499d5ca7720980c65d038539a643e6aa2797', 'mediator', '/images/avatar-mediator.jpg', '2026-03-01T09:10:00Z'),
    (4, 'External Auditor', 'outsider@external-firm.eu', 'pbkdf2_sha256$100000$d4e5f60718293a4b5c6d7e8f01a2b3c4$b7e809c3d973452edceae7951f76b5fd34e92ba235202d68db7d7af58425186e', 'client', '/images/avatar-client.jpg', '2026-03-01T09:15:00Z')`,
  `INSERT OR IGNORE INTO projects (id, code, title, site_address, currency, total_contract_cents, status, cover_image_url, created_at) VALUES
    (1, 'BT-2026-01', 'Modern Residence Kitchen & Living Renovation', 'Site Ref: Unit 42, Kilimani District', 'EUR', 4500000, 'active', '/images/hero-renovation.jpg', '2026-03-02T08:30:00Z')`,
  `INSERT OR IGNORE INTO project_members (id, project_id, user_id, role, joined_at) VALUES
    (1, 1, 1, 'client', '2026-03-02T08:30:00Z'),
    (2, 1, 2, 'contractor', '2026-03-02T08:35:00Z'),
    (3, 1, 3, 'mediator', '2026-03-02T08:40:00Z')`,
  `INSERT OR IGNORE INTO boq_items (id, project_id, item_code, category, description, quantity, unit, unit_price_cents, locked_at) VALUES
    (1, 1, 'BOQ-01', 'Demolition & Site Prep', 'Full kitchen wall hacking, existing cabinet dismantling, licensed debris haulage, and corrugated floor protection', 1, 'lump sum', 550000, '2026-03-02T10:00:00Z'),
    (2, 1, 'BOQ-02', 'Waterproofing & Plumbing', 'Two-coat elastomeric waterproofing membrane, wall chasing, and concealed PPR/copper hot-cold plumbing rough-in', 1, 'lump sum', 850000, '2026-03-02T10:00:00Z'),
    (3, 1, 'BOQ-03', 'Flooring & Tiling', 'Architectural leveling screed and 600x600mm matte porcelain floor tiles with laser spacers and epoxy grout', 38, 'sqm', 25000, '2026-03-02T10:00:00Z'),
    (4, 1, 'BOQ-04', 'Electrical & Lighting', 'Concealed electrical rewiring (IEC 60364), dedicated 32A induction circuit, 18 recessed LED downlights, and warm cove strips', 1, 'lump sum', 650000, '2026-03-02T10:00:00Z'),
    (5, 1, 'BOQ-05', 'Kitchen Carpentry & Quartz', 'Custom moisture-resistant birch-oak kitchen cabinetry with soft-close hardware and 20mm honed quartz island top', 1, 'lump sum', 1100000, '2026-03-02T10:00:00Z'),
    (6, 1, 'BOQ-06', 'Feature Wall & Painting', 'Living room fluted oak TV feature wall, skim-coat plastering, 2 coats low-VOC architectural emulsion, and handover deep clean', 1, 'lump sum', 400000, '2026-03-02T10:00:00Z')`,
  `INSERT OR IGNORE INTO milestones (id, project_id, sequence_no, title, description, amount_cents, status, due_date, dispute_reason, version, updated_at) VALUES
    (1, 1, 1, 'Demolition, Site Prep & Wall Hacking', 'Complete wet/dry kitchen hacking, licensed skip disposal, and protective sheeting across the main living hall.', 550000, 'released', '2026-03-10', NULL, 1, '2026-03-09T16:45:00Z'),
    (2, 1, 2, 'Waterproofing, Plumbing & Porcelain Tiling', 'Certified ponding test waterproofing, concealed PPR piping pressure test, and 38sqm porcelain tiling installation.', 1800000, 'submitted', '2026-03-24', NULL, 1, '2026-03-22T14:20:00Z'),
    (3, 1, 3, 'Custom Kitchen Carpentry & Electrical Rough-In', 'Fabrication and installation of birch-oak kitchen cabinets, honed quartz island top, and concealed electrical rough-in.', 1450000, 'in_progress', '2026-04-08', NULL, 1, '2026-03-25T11:10:00Z'),
    (4, 1, 4, 'Living Room Feature Wall, Painting & Handover', 'Fluted oak TV feature wall, matte ceiling paint finish, defect inspection walkthrough, and keys handover.', 700000, 'draft', '2026-04-20', NULL, 1, '2026-03-02T10:00:00Z')`,
  `INSERT OR IGNORE INTO evidence_files (id, milestone_id, uploaded_by, storage_key, original_name, mime_type, size_bytes, sha256_hash, captured_at, gps_note, preview_image_url, created_at) VALUES
    (1, 1, 2, 'seed/project-1/m1-demolition-20260308.jpg', 'site-demolition-hacked-wall.jpg', 'image/jpeg', 184558, '030bd43fc78b0cf8012bf3d80b8b4319523cf362d232227d739faaff2c83fc3b', '2026-03-08T10:15:00Z', 'Site Ref: Unit 42 — Kitchen east wall hacked clean and debris cleared', '/images/site-demolition.jpg', '2026-03-08T10:18:00Z'),
    (2, 2, 2, 'seed/project-1/m2-tiling-plumbing-20260322.jpg', 'site-tiling-waterproofing-proof.jpg', 'image/jpeg', 197741, '2017ee152455f8eda3b9ab7855cdb1b7c4831df41e6dd55f5ca462a4c70e7370', '2026-03-22T14:05:00Z', 'Site Ref: Unit 42 — Waterproofing ponding test & 600mm porcelain tiles', '/images/site-tiling-plumbing.jpg', '2026-03-22T14:12:00Z'),
    (3, 3, 2, 'seed/project-1/m3-carpentry-electrical-20260325.jpg', 'site-carpentry-electrical-roughin.jpg', 'image/jpeg', 136664, 'fdab8588f101c46b7031da3bff6c0dfdd563bb74995bd00afa5492771fa70819', '2026-03-25T10:50:00Z', 'Site Ref: Unit 42 — Birch-oak carcasses fitted & LED conduit rough-in', '/images/site-carpentry-electrical.jpg', '2026-03-25T11:02:00Z')`,
  `INSERT OR IGNORE INTO variation_orders (id, project_id, milestone_id, vo_number, title, line_items_text, requested_cents, pdf_storage_key, status, client_note, version, created_at, decided_at) VALUES
    (1, 1, 2, 'VO-2026-001', 'Additional Concealed Plumbing & Kitchen Hacking Surcharge', '1. Additional kitchen brick wall hacking and debris cartage: EUR 1,800\n2. Concealed hot-cold PPR plumbing wall chasing and pressure testing: EUR 2,200\n3. Express weekend site supervision surcharge (40% urgency markup): EUR 800', 480000, NULL, 'awaiting_client', NULL, 1, '2026-03-23T09:30:00Z', NULL)`,
  `INSERT OR IGNORE INTO ai_scope_reviews (id, variation_order_id, provider, model, risk_level, flags_json, summary, raw_verified, created_at) VALUES
    (1, 1, 'Cloudflare Workers AI', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', 'high', '[{"type":"duplicate_item","severity":"high","boq_item_code":"BOQ-01","title":"Duplicate Kitchen Wall Hacking & Debris Disposal","detail":"Kitchen wall hacking and debris disposal are already fixed as a lump sum under locked item BOQ-01 (EUR 5,500.00). Charging EUR 1,800.00 again appears to double-bill baseline scope."},{"type":"duplicate_item","severity":"high","boq_item_code":"BOQ-02","title":"Overlap with Locked Concealed Plumbing Rough-In","detail":"Wall chasing and concealed PPR hot-cold plumbing rough-in are explicitly covered under locked item BOQ-02 (EUR 8,500.00). Request contractor breakdown proving new pipe runs outside original layout."},{"type":"markup_anomaly","severity":"medium","boq_item_code":null,"title":"Unjustified 40% Weekend Supervision Markup","detail":"The EUR 800.00 express weekend supervision surcharge represents an unapproved 40% urgency markup without prior written acceleration instruction from the client."}]', 'High risk of double-billing: EUR 4,000 of this EUR 4,800 variation overlaps directly with locked baseline items BOQ-01 (Demolition & Hacking) and BOQ-02 (Waterproofing & Concealed Plumbing), alongside an unsubstantiated 40% urgency surcharge. Recommend requesting itemized proof of net-new scope before client approval.', 1, '2026-03-23T09:30:04Z')`,
  `INSERT OR IGNORE INTO escrow_accounts (id, project_id, code, currency) VALUES
    (1, 1, 'PLATFORM_HOLD', 'EUR'),
    (2, 1, 'CLIENT_ESCROW', 'EUR'),
    (3, 1, 'CONTRACTOR_PAYABLE', 'EUR')`,
  `INSERT OR IGNORE INTO escrow_journal_entries (id, project_id, reference, idempotency_key, description, posted_at) VALUES
    (1, 1, 'JRN-2026-0001', 'seed-fund-m1-20260303', 'SEPA Instant escrow deposit for Milestone 1: Demolition, Site Prep & Wall Hacking', '2026-03-03T09:12:00Z'),
    (2, 1, 'JRN-2026-0002', 'seed-release-m1-20260309', 'Client escrow release for Milestone 1: Demolition, Site Prep & Wall Hacking', '2026-03-09T16:45:00Z'),
    (3, 1, 'JRN-2026-0003', 'seed-fund-m2-20260311', 'SEPA Instant escrow deposit for Milestone 2: Waterproofing, Plumbing & Porcelain Tiling', '2026-03-11T10:05:00Z'),
    (4, 1, 'JRN-2026-0004', 'seed-fund-m3-20260320', 'SEPA Instant escrow deposit for Milestone 3: Custom Kitchen Carpentry & Electrical Rough-In', '2026-03-20T15:30:00Z')`,
  `INSERT OR IGNORE INTO escrow_journal_lines (id, entry_id, account_id, debit_cents, credit_cents) VALUES
    (1, 1, 1, 550000, 0),
    (2, 1, 2, 0, 550000),
    (3, 2, 2, 550000, 0),
    (4, 2, 3, 0, 550000),
    (5, 3, 1, 1800000, 0),
    (6, 3, 2, 0, 1800000),
    (7, 4, 1, 1450000, 0),
    (8, 4, 2, 0, 1450000)`,
  `INSERT OR IGNORE INTO audit_logs (id, project_id, actor_id, action, subject_type, subject_id, ip_address, meta_json, created_at) VALUES
    (1, 1, 1, 'milestone.funded', 'milestone', '1', '198.51.100.42', '{"from":"draft","to":"funded","amount_cents":550000,"journal_reference":"JRN-2026-0001","gateway":"MockPay-SEPA"}', '2026-03-03T09:12:00Z'),
    (2, 1, 2, 'evidence.uploaded', 'evidence', '1', '203.0.113.19', '{"milestone_id":1,"sha256_hash":"030bd43fc78b0cf8012bf3d80b8b4319523cf362d232227d739faaff2c83fc3b","mime_type":"image/jpeg"}', '2026-03-08T10:18:00Z'),
    (3, 1, 1, 'milestone.released', 'milestone', '1', '198.51.100.42', '{"from":"submitted","to":"released","amount_cents":550000,"journal_reference":"JRN-2026-0002","latest_evidence_sha256":"030bd43fc78b0cf8012bf3d80b8b4319523cf362d232227d739faaff2c83fc3b"}', '2026-03-09T16:45:00Z'),
    (4, 1, 1, 'milestone.funded', 'milestone', '2', '198.51.100.42', '{"from":"draft","to":"funded","amount_cents":1800000,"journal_reference":"JRN-2026-0003","gateway":"MockPay-SEPA"}', '2026-03-11T10:05:00Z'),
    (5, 1, 2, 'milestone.submitted', 'milestone', '2', '203.0.113.19', '{"from":"in_progress","to":"submitted","latest_evidence_sha256":"2017ee152455f8eda3b9ab7855cdb1b7c4831df41e6dd55f5ca462a4c70e7370"}', '2026-03-22T14:20:00Z'),
    (6, 1, 2, 'variation_order.analyzed', 'variation_order', '1', '203.0.113.19', '{"vo_number":"VO-2026-001","provider":"Cloudflare Workers AI","risk_level":"high","status":"awaiting_client"}', '2026-03-23T09:30:04Z')`,
];

export async function initializeAndSeedDatabase(db: D1Database): Promise<void> {
  for (const sql of SCHEMA_STATEMENTS) {
    await db.prepare(sql).run();
  }
  for (const sql of SEED_STATEMENTS) {
    await db.prepare(sql).run();
  }
}
