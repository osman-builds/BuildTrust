-- BuildTrust Confidential Global Renovation Demo Seed (EUR)
-- All demo users share password: BuildTrust!2026 (PBKDF2-SHA256, 100000 iterations)

-- 1. Users (3 project members + 1 isolated outsider for anti-IDOR verification)
INSERT OR IGNORE INTO users (id, name, email, password_hash, role, avatar_url, created_at) VALUES
  (1, 'Amina Hassan', 'amina.hassan@buildtrust.io', 'pbkdf2_sha256$100000$a1b2c3d4e5f60718293a4b5c6d7e8f01$74c53b39773ea23edb343c6afec0d2eceac86ef8b171d0dff07ccc926fc69bdc', 'client', '/images/avatar-client.jpg', '2026-03-01T09:00:00Z'),
  (2, 'Abdi Farah', 'abdi.farah@buildtrust.io', 'pbkdf2_sha256$100000$b2c3d4e5f60718293a4b5c6d7e8f01a2$a0029c5bf4ce01e0470af66fcd25023fde4c4ed2f62fbb352ad5928be747259e', 'contractor', '/images/avatar-contractor.jpg', '2026-03-01T09:05:00Z'),
  (3, 'Eng. David Ochieng, MRICS', 'david.ochieng@buildtrust.io', 'pbkdf2_sha256$100000$c3d4e5f60718293a4b5c6d7e8f01a2b3$3e1559e75893e3e2f0e257ebc82c499d5ca7720980c65d038539a643e6aa2797', 'mediator', '/images/avatar-mediator.jpg', '2026-03-01T09:10:00Z'),
  (4, 'External Auditor', 'outsider@external-firm.eu', 'pbkdf2_sha256$100000$d4e5f60718293a4b5c6d7e8f01a2b3c4$b7e809c3d973452edceae7951f76b5fd34e92ba235202d68db7d7af58425186e', 'client', '/images/avatar-client.jpg', '2026-03-01T09:15:00Z');

-- 2. Project 1: Modern Residence Kitchen & Living Renovation (EUR 45,000.00)
INSERT OR IGNORE INTO projects (id, code, title, site_address, currency, total_contract_cents, status, cover_image_url, created_at) VALUES
  (1, 'BT-2026-01', 'Modern Residence Kitchen & Living Renovation', 'Site Ref: Unit 42, Kilimani District', 'EUR', 4500000, 'active', '/images/hero-renovation.jpg', '2026-03-02T08:30:00Z');

-- 3. Project Members (Outsider user_id=4 intentionally excluded!)
INSERT OR IGNORE INTO project_members (id, project_id, user_id, role, joined_at) VALUES
  (1, 1, 1, 'client', '2026-03-02T08:30:00Z'),
  (2, 1, 2, 'contractor', '2026-03-02T08:35:00Z'),
  (3, 1, 3, 'mediator', '2026-03-02T08:40:00Z');

-- 4. 6 Locked BOQ Baseline Items totaling EUR 45,000.00 (4,500,000 minor units)
INSERT OR IGNORE INTO boq_items (id, project_id, item_code, category, description, quantity, unit, unit_price_cents, locked_at) VALUES
  (1, 1, 'BOQ-01', 'Demolition & Site Prep', 'Full kitchen wall hacking, existing cabinet dismantling, licensed debris haulage, and corrugated floor protection', 1, 'lump sum', 550000, '2026-03-02T10:00:00Z'),
  (2, 1, 'BOQ-02', 'Waterproofing & Plumbing', 'Two-coat elastomeric waterproofing membrane, wall chasing, and concealed PPR/copper hot-cold plumbing rough-in', 1, 'lump sum', 850000, '2026-03-02T10:00:00Z'),
  (3, 1, 'BOQ-03', 'Flooring & Tiling', 'Architectural leveling screed and 600x600mm matte porcelain floor tiles with laser spacers and epoxy grout', 38, 'sqm', 25000, '2026-03-02T10:00:00Z'),
  (4, 1, 'BOQ-04', 'Electrical & Lighting', 'Concealed electrical rewiring (IEC 60364), dedicated 32A induction circuit, 18 recessed LED downlights, and warm cove strips', 1, 'lump sum', 650000, '2026-03-02T10:00:00Z'),
  (5, 1, 'BOQ-05', 'Kitchen Carpentry & Quartz', 'Custom moisture-resistant birch-oak kitchen cabinetry with soft-close hardware and 20mm honed quartz island top', 1, 'lump sum', 1100000, '2026-03-02T10:00:00Z'),
  (6, 1, 'BOQ-06', 'Feature Wall & Painting', 'Living room fluted oak TV feature wall, skim-coat plastering, 2 coats low-VOC architectural emulsion, and handover deep clean', 1, 'lump sum', 400000, '2026-03-02T10:00:00Z');

-- 5. 4 Milestones totaling EUR 45,000.00 (4,500,000 minor units)
INSERT OR IGNORE INTO milestones (id, project_id, sequence_no, title, description, amount_cents, status, due_date, dispute_reason, updated_at) VALUES
  (1, 1, 1, 'Demolition, Site Prep & Wall Hacking', 'Complete wet/dry kitchen hacking, licensed skip disposal, and protective sheeting across the main living hall.', 550000, 'released', '2026-03-10', NULL, '2026-03-09T16:45:00Z'),
  (2, 1, 2, 'Waterproofing, Plumbing & Porcelain Tiling', 'Certified ponding test waterproofing, concealed PPR piping pressure test, and 38sqm porcelain tiling installation.', 1800000, 'submitted', '2026-03-24', NULL, '2026-03-22T14:20:00Z'),
  (3, 1, 3, 'Custom Kitchen Carpentry & Electrical Rough-In', 'Fabrication and installation of birch-oak kitchen cabinets, honed quartz island top, and concealed electrical rough-in.', 1450000, 'in_progress', '2026-04-08', NULL, '2026-03-25T11:10:00Z'),
  (4, 1, 4, 'Living Room Feature Wall, Painting & Handover', 'Fluted oak TV feature wall, matte ceiling paint finish, defect inspection walkthrough, and keys handover.', 700000, 'draft', '2026-04-20', NULL, '2026-03-02T10:00:00Z');

-- 6. Seeded Tamper-Evident Site Evidence Records (Real SHA-256 digests of site photos)
INSERT OR IGNORE INTO evidence_files (id, milestone_id, uploaded_by, storage_key, original_name, mime_type, size_bytes, sha256_hash, captured_at, gps_note, preview_image_url, created_at) VALUES
  (1, 1, 2, 'seed/project-1/m1-demolition-20260308.jpg', 'site-demolition-hacked-wall.jpg', 'image/jpeg', 184558, '030bd43fc78b0cf8012bf3d80b8b4319523cf362d232227d739faaff2c83fc3b', '2026-03-08T10:15:00Z', 'Site Ref: Unit 42 — Kitchen east wall hacked clean and debris cleared', '/images/site-demolition.jpg', '2026-03-08T10:18:00Z'),
  (2, 2, 2, 'seed/project-1/m2-tiling-plumbing-20260322.jpg', 'site-tiling-waterproofing-proof.jpg', 'image/jpeg', 197741, '2017ee152455f8eda3b9ab7855cdb1b7c4831df41e6dd55f5ca462a4c70e7370', '2026-03-22T14:05:00Z', 'Site Ref: Unit 42 — Waterproofing ponding test & 600mm porcelain tiles', '/images/site-tiling-plumbing.jpg', '2026-03-22T14:12:00Z'),
  (3, 3, 2, 'seed/project-1/m3-carpentry-electrical-20260325.jpg', 'site-carpentry-electrical-roughin.jpg', 'image/jpeg', 136664, 'fdab8588f101c46b7031da3bff6c0dfdd563bb74995bd00afa5492771fa70819', '2026-03-25T10:50:00Z', 'Site Ref: Unit 42 — Birch-oak carcasses fitted & LED conduit rough-in', '/images/site-carpentry-electrical.jpg', '2026-03-25T11:02:00Z');

-- 7. Seeded Variation Order + AI Scope Guard Review (High Risk: Duplicate BOQ-01/BOQ-02 & Markup Anomaly)
INSERT OR IGNORE INTO variation_orders (id, project_id, milestone_id, vo_number, title, line_items_text, requested_cents, pdf_storage_key, status, client_note, created_at, decided_at) VALUES
  (1, 1, 2, 'VO-2026-001', 'Additional Concealed Plumbing & Kitchen Hacking Surcharge', '1. Additional kitchen brick wall hacking and debris cartage: EUR 1,800\n2. Concealed hot-cold PPR plumbing wall chasing and pressure testing: EUR 2,200\n3. Express weekend site supervision surcharge (40% urgency markup): EUR 800', 480000, NULL, 'awaiting_client', NULL, '2026-03-23T09:30:00Z', NULL);

INSERT OR IGNORE INTO ai_scope_reviews (id, variation_order_id, provider, model, risk_level, flags_json, summary, raw_verified, created_at) VALUES
  (1, 1, 'Cloudflare Workers AI', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', 'high', '[{"type":"duplicate_item","severity":"high","boq_item_code":"BOQ-01","title":"Duplicate Kitchen Wall Hacking & Debris Disposal","detail":"Kitchen wall hacking and debris disposal are already fixed as a lump sum under locked item BOQ-01 (EUR 5,500.00). Charging EUR 1,800.00 again appears to double-bill baseline scope."},{"type":"duplicate_item","severity":"high","boq_item_code":"BOQ-02","title":"Overlap with Locked Concealed Plumbing Rough-In","detail":"Wall chasing and concealed PPR hot-cold plumbing rough-in are explicitly covered under locked item BOQ-02 (EUR 8,500.00). Request contractor breakdown proving new pipe runs outside original layout."},{"type":"markup_anomaly","severity":"medium","boq_item_code":null,"title":"Unjustified 40% Weekend Supervision Markup","detail":"The EUR 800.00 express weekend supervision surcharge represents an unapproved 40% urgency markup without prior written acceleration instruction from the client."}]', 'High risk of double-billing: EUR 4,000 of this EUR 4,800 variation overlaps directly with locked baseline items BOQ-01 (Demolition & Hacking) and BOQ-02 (Waterproofing & Concealed Plumbing), alongside an unsubstantiated 40% urgency surcharge. Recommend requesting itemized proof of net-new scope before client approval.', 1, '2026-03-23T09:30:04Z');

-- 8. Escrow Accounts for Project 1 (EUR)
INSERT OR IGNORE INTO escrow_accounts (id, project_id, code, currency) VALUES
  (1, 1, 'PLATFORM_HOLD', 'EUR'),
  (2, 1, 'CLIENT_ESCROW', 'EUR'),
  (3, 1, 'CONTRACTOR_PAYABLE', 'EUR');

-- 9. Balanced Double-Entry Escrow Journal Entries & Lines
-- Total Debits = 4,350,000 minor units === Total Credits = 4,350,000 minor units
INSERT OR IGNORE INTO escrow_journal_entries (id, project_id, reference, idempotency_key, description, posted_at) VALUES
  (1, 1, 'JRN-2026-0001', 'seed-fund-m1-20260303', 'SEPA Instant escrow deposit for Milestone 1: Demolition, Site Prep & Wall Hacking', '2026-03-03T09:12:00Z'),
  (2, 1, 'JRN-2026-0002', 'seed-release-m1-20260309', 'Client escrow release for Milestone 1: Demolition, Site Prep & Wall Hacking', '2026-03-09T16:45:00Z'),
  (3, 1, 'JRN-2026-0003', 'seed-fund-m2-20260311', 'SEPA Instant escrow deposit for Milestone 2: Waterproofing, Plumbing & Porcelain Tiling', '2026-03-11T10:05:00Z'),
  (4, 1, 'JRN-2026-0004', 'seed-fund-m3-20260320', 'SEPA Instant escrow deposit for Milestone 3: Custom Kitchen Carpentry & Electrical Rough-In', '2026-03-20T15:30:00Z');

INSERT OR IGNORE INTO escrow_journal_lines (id, entry_id, account_id, debit_cents, credit_cents) VALUES
  (1, 1, 1, 550000, 0),
  (2, 1, 2, 0, 550000),
  (3, 2, 2, 550000, 0),
  (4, 2, 3, 0, 550000),
  (5, 3, 1, 1800000, 0),
  (6, 3, 2, 0, 1800000),
  (7, 4, 1, 1450000, 0),
  (8, 4, 2, 0, 1450000);

-- 10. Immutable Audit Logs
INSERT OR IGNORE INTO audit_logs (id, project_id, actor_id, action, subject_type, subject_id, ip_address, meta_json, created_at) VALUES
  (1, 1, 1, 'milestone.funded', 'milestone', '1', '198.51.100.42', '{"from":"draft","to":"funded","amount_cents":550000,"journal_reference":"JRN-2026-0001","gateway":"MockPay-SEPA"}', '2026-03-03T09:12:00Z'),
  (2, 1, 2, 'evidence.uploaded', 'evidence', '1', '203.0.113.19', '{"milestone_id":1,"sha256_hash":"030bd43fc78b0cf8012bf3d80b8b4319523cf362d232227d739faaff2c83fc3b","mime_type":"image/jpeg"}', '2026-03-08T10:18:00Z'),
  (3, 1, 1, 'milestone.released', 'milestone', '1', '198.51.100.42', '{"from":"submitted","to":"released","amount_cents":550000,"journal_reference":"JRN-2026-0002","latest_evidence_sha256":"030bd43fc78b0cf8012bf3d80b8b4319523cf362d232227d739faaff2c83fc3b"}', '2026-03-09T16:45:00Z'),
  (4, 1, 1, 'milestone.funded', 'milestone', '2', '198.51.100.42', '{"from":"draft","to":"funded","amount_cents":1800000,"journal_reference":"JRN-2026-0003","gateway":"MockPay-SEPA"}', '2026-03-11T10:05:00Z'),
  (5, 1, 2, 'milestone.submitted', 'milestone', '2', '203.0.113.19', '{"from":"in_progress","to":"submitted","latest_evidence_sha256":"2017ee152455f8eda3b9ab7855cdb1b7c4831df41e6dd55f5ca462a4c70e7370"}', '2026-03-22T14:20:00Z'),
  (6, 1, 2, 'variation_order.analyzed', 'variation_order', '1', '203.0.113.19', '{"vo_number":"VO-2026-001","provider":"Cloudflare Workers AI","risk_level":"high","status":"awaiting_client"}', '2026-03-23T09:30:04Z');
