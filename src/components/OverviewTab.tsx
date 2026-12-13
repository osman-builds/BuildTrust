import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  MapPin,
} from 'lucide-react';
import type { AppTab, ProjectDetailBundle } from '../types';
import { defaultAvatarForRole, formatDateTime, formatMoney } from '../lib/format';
import { usePreferences } from '../lib/preferences';
import { MilestoneStatusPill, RiskLevelPill } from './StatusPill';

interface OverviewTabProps {
  bundle: ProjectDetailBundle;
  onNavigate: (tab: AppTab) => void;
}

function getAccountCents(bundle: ProjectDetailBundle, code: string): number {
  const acc = bundle.ledger.accounts.find((a) => a.code === code);
  if (!acc) return 0;
  return Math.abs(acc.balance_cents);
}

export const OverviewTab: React.FC<OverviewTabProps> = ({ bundle, onNavigate }) => {
  usePreferences();
  const { project, members, boq_items, milestones, evidence, variation_orders, ledger, audit_logs } =
    bundle;
  const currency = project.currency || 'EUR';

  const clientEscrowHeld = getAccountCents(bundle, 'CLIENT_ESCROW');
  const contractorPayable = getAccountCents(bundle, 'CONTRACTOR_PAYABLE');
  const totalFunded = getAccountCents(bundle, 'PLATFORM_HOLD');

  const releasedTotal = milestones
    .filter((m) => m.status === 'released')
    .reduce((sum, m) => sum + m.amount_cents, 0);
  const progressPct =
    project.total_contract_cents > 0
      ? Math.min(100, Math.round((releasedTotal / project.total_contract_cents) * 100))
      : 0;

  const pendingVos = variation_orders.filter((v) => v.status === 'awaiting_client');
  const boqLockedCount = boq_items.filter((i) => Boolean(i.locked_at)).length;
  const scopeLabel =
    boq_items.length === 0
      ? 'Scope not added yet'
      : boqLockedCount === boq_items.length
      ? `${boqLockedCount} agreed scope items locked`
      : `${boq_items.length} scope items (${boqLockedCount} locked)`;

  return (
    <div className="space-y-6">
      {/* Clean Airbnb Luxe × Mercury Property Header Card */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="relative h-56 lg:h-auto lg:col-span-5 bg-slate-100">
            <img
              src={project.cover_image_url || '/images/hero-renovation.jpg'}
              alt={project.title}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="p-6 lg:col-span-7 flex flex-col justify-between gap-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-mono font-medium">{project.code}</span>
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
                  {ledger.is_balanced ? 'Escrow Balanced' : 'Balance Check Required'}
                </span>
              </div>

              <h2 className="mt-2 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                {project.title}
              </h2>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" strokeWidth={1.75} />
                {project.site_address}
              </p>

              <div className="mt-5 flex flex-wrap items-baseline justify-between gap-4 border-t border-slate-100 pt-4">
                <div>
                  <div className="text-xs font-medium text-slate-500">Contract Budget</div>
                  <div className="mt-0.5 tabular-nums text-2xl font-bold text-slate-900">
                    {formatMoney(project.total_contract_cents, currency)}
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <div className="text-xs font-medium text-slate-500">{scopeLabel}</div>
                  <div className="mt-0.5 tabular-nums text-xs font-semibold text-emerald-700">
                    {progressPct}% completed ({formatMoney(releasedTotal, currency)} released)
                  </div>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Project Team Row */}
            <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4">
              {members.map((m) => (
                <div key={m.user_id} className="flex items-center gap-2">
                  <img
                    src={m.avatar_url || defaultAvatarForRole(m.role)}
                    alt={m.name}
                    className="h-7 w-7 rounded-full object-cover ring-1 ring-slate-200"
                  />
                  <div className="leading-tight">
                    <div className="text-xs font-semibold text-slate-900">{m.name}</div>
                    <div className="text-[11px] capitalize text-slate-500">{m.role}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3 Minimal Financial Summary Cards (Mercury style) */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Protected Escrow Balance</div>
          <div className="mt-2 tabular-nums text-2xl font-bold text-slate-900">
            {formatMoney(clientEscrowHeld, currency)}
          </div>
          <div className="mt-1.5 text-xs text-emerald-700 font-medium">
            Held safely for active milestones
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Released to Contractor</div>
          <div className="mt-2 tabular-nums text-2xl font-bold text-slate-900">
            {formatMoney(contractorPayable, currency)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">Approved &amp; settled stages</div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total Deposited</div>
          <div className="mt-2 tabular-nums text-2xl font-bold text-slate-900">
            {formatMoney(totalFunded, currency)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {milestones.filter((m) => m.status === 'released').length} of {milestones.length}{' '}
            milestones completed
          </div>
        </div>
      </section>

      {/* Two-Column Clean Operational Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Milestones Snapshot */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">Milestone Schedule</h3>
            <button
              type="button"
              onClick={() => onNavigate('milestones')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>

          {milestones.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              No milestones added yet.
            </div>
          ) : (
            <div className="mt-2 divide-y divide-slate-100">
              {milestones.map((m) => (
                <div
                  key={m.id}
                  onClick={() => onNavigate('milestones')}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onNavigate('milestones');
                    }
                  }}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5 transition hover:bg-slate-50/70 -mx-2 px-2 rounded-xl cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      Stage {m.sequence_no} · {m.title}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                      {formatMoney(m.amount_cents, currency)}
                      {m.due_date ? ` · Target ${m.due_date}` : ''}
                    </div>
                  </div>
                  <MilestoneStatusPill status={m.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right Column: Pending Scope Changes & Recent Site Photos */}
        <div className="space-y-6 lg:col-span-5">
          {/* Scope Changes Awaiting Review */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-semibold text-slate-900">Scope &amp; Change Requests</h3>
              <button
                type="button"
                onClick={() => onNavigate('scope-guard')}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
              >
                Review
              </button>
            </div>

            {pendingVos.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                No pending change requests. Your agreed contract scope is on track.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {pendingVos.slice(0, 2).map((vo) => (
                  <div
                    key={vo.id}
                    onClick={() => onNavigate('scope-guard')}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onNavigate('scope-guard');
                      }
                    }}
                    className="rounded-xl border border-slate-200/80 p-3.5 transition hover:border-slate-300 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        {vo.title}
                      </span>
                      {vo.ai_review && <RiskLevelPill level={vo.ai_review.risk_level} />}
                    </div>
                    <div className="mt-1 tabular-nums text-xs font-semibold text-slate-700">
                      {formatMoney(vo.requested_cents, currency)} requested
                    </div>
                    {vo.ai_review?.summary && (
                      <p className="mt-1.5 line-clamp-2 text-xs text-slate-500">
                        {vo.ai_review.summary}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Clean Site Photos Preview */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-semibold text-slate-900">Recent Site Photos</h3>
              <button
                type="button"
                onClick={() => onNavigate('evidence')}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 tabular-nums"
              >
                All photos ({evidence.length})
              </button>
            </div>

            {evidence.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No site photos uploaded yet.</p>
            ) : (
              <div className="mt-3.5 grid grid-cols-3 gap-2.5">
                {evidence.slice(0, 3).map((ev) => {
                  const isPdf = ev.mime_type === 'application/pdf';
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onNavigate('evidence')}
                      className="group aspect-4/3 overflow-hidden rounded-xl bg-slate-100"
                    >
                      {isPdf ? (
                        <div className="flex h-full w-full flex-col items-center justify-center p-2 text-slate-600">
                          <FileText className="h-5 w-5" strokeWidth={1.75} />
                          <span className="mt-1 text-[10px] font-medium">PDF</span>
                        </div>
                      ) : (
                        <img
                          src={ev.signed_url || ev.preview_image_url || '/images/site-demolition.jpg'}
                          alt={ev.original_name}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {audit_logs.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-3.5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-700">Recent Activity</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('ledger')}
                    className="text-[11px] font-medium text-slate-500 hover:text-slate-900"
                  >
                    Statements
                  </button>
                </div>
                <div className="space-y-2">
                  {audit_logs.slice(0, 3).map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                    >
                      <span className="truncate text-slate-700 capitalize">
                        {log.action.replace(/[._]/g, ' ')}
                      </span>
                      <span className="shrink-0 text-[11px] text-slate-500 tabular-nums">
                        {formatDateTime(log.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
