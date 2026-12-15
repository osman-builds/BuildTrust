export type UserRole = 'client' | 'contractor' | 'mediator';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  avatar_url?: string | null;
}

export interface AuthSession {
  user: User;
  csrf_token: string;
}

export interface ProjectSummary {
  id: number;
  code: string;
  title: string;
  site_address: string;
  currency: string;
  total_contract_cents: number;
  status: string;
  cover_image_url?: string | null;
  created_at: string;
  my_role?: UserRole;
}

export interface ProjectMember {
  id: number;
  user_id: number;
  name: string;
  email: string;
  role: UserRole;
  avatar_url?: string | null;
  joined_at?: string;
}

export interface BoqItem {
  id: number;
  project_id: number;
  item_code: string;
  category: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price_cents: number;
  total_cents?: number;
  locked_at?: string | null;
}

export type MilestoneStatus =
  | 'draft'
  | 'funded'
  | 'in_progress'
  | 'submitted'
  | 'disputed'
  | 'released';

export interface Milestone {
  id: number;
  project_id: number;
  sequence_no: number;
  title: string;
  description: string;
  amount_cents: number;
  status: MilestoneStatus;
  due_date?: string | null;
  dispute_reason?: string | null;
  updated_at?: string | null;
  evidence_count?: number;
}

export interface EvidenceFile {
  id: number;
  milestone_id: number;
  milestone_title?: string;
  milestone_sequence_no?: number;
  uploaded_by: number;
  uploader_name?: string;
  uploader_role?: UserRole;
  uploader_avatar?: string | null;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  sha256_hash: string;
  captured_at?: string | null;
  gps_note?: string | null;
  signed_url: string;
  preview_image_url?: string | null;
  created_at: string;
}

export type RiskLevel = 'low' | 'medium' | 'high';

export type ScopeFlagType = 'duplicate_item' | 'markup_anomaly' | 'out_of_scope';

export interface ScopeReviewFlag {
  type: ScopeFlagType;
  severity: RiskLevel;
  boq_item_code?: string | null;
  title: string;
  detail: string;
}

export interface AiScopeReview {
  id: number;
  variation_order_id: number;
  provider: string;
  model: string;
  risk_level: RiskLevel;
  flags: ScopeReviewFlag[];
  summary: string;
  raw_verified?: boolean | number;
  created_at: string;
}

export type VariationOrderStatus = 'pending_ai' | 'awaiting_client' | 'approved' | 'rejected';

export interface VariationOrder {
  id: number;
  project_id: number;
  milestone_id?: number | null;
  vo_number: string;
  title: string;
  line_items_text: string;
  requested_cents: number;
  status: VariationOrderStatus;
  client_note?: string | null;
  created_at: string;
  decided_at?: string | null;
  ai_review?: AiScopeReview | null;
}

export type EscrowAccountCode = 'CLIENT_ESCROW' | 'CONTRACTOR_PAYABLE' | 'PLATFORM_HOLD';

export interface EscrowAccountBalance {
  id?: number;
  code: EscrowAccountCode;
  currency?: string;
  debit_cents: number;
  credit_cents: number;
  balance_cents: number;
}

export interface JournalLine {
  id?: number;
  account_id?: number;
  account_code: string;
  debit_cents: number;
  credit_cents: number;
}

export interface JournalEntry {
  id: number;
  project_id: number;
  reference: string;
  idempotency_key: string;
  description: string;
  posted_at: string;
  lines: JournalLine[];
}

export interface LedgerSummary {
  accounts: EscrowAccountBalance[];
  entries: JournalEntry[];
  total_debits_cents: number;
  total_credits_cents: number;
  is_balanced: boolean;
}

export interface AuditLog {
  id: number;
  project_id?: number | null;
  actor_id?: number | null;
  actor_name?: string | null;
  actor_role?: UserRole | null;
  actor_avatar?: string | null;
  action: string;
  subject_type: string;
  subject_id?: number | string | null;
  ip_address?: string | null;
  meta: Record<string, unknown>;
  created_at: string;
}

export interface ProjectDetailBundle {
  project: ProjectSummary;
  my_role: UserRole;
  members: ProjectMember[];
  boq_items: BoqItem[];
  milestones: Milestone[];
  evidence: EvidenceFile[];
  variation_orders: VariationOrder[];
  ledger: LedgerSummary;
  audit_logs: AuditLog[];
}

export interface OfflineEvidenceItem {
  id: string;
  userId: number;
  projectId: number;
  milestoneId: number;
  milestoneTitle: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  gpsNote: string;
  capturedAt: string;
  idempotencyKey: string;
  createdAt: string;
  lastError?: string;
}

export interface CreateBoqItemInput {
  item_code: string;
  category: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price_cents: number;
}

export interface CreateMilestoneInput {
  title: string;
  description: string;
  amount_cents: number;
  due_date?: string | null;
}

export interface CreateProjectInput {
  title: string;
  site_address: string;
  currency?: string;
  boq_items?: CreateBoqItemInput[];
  milestones?: CreateMilestoneInput[];
}

export type AppTab = 'overview' | 'milestones' | 'evidence' | 'scope-guard' | 'ledger' | 'portfolio';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  detail?: string;
}
