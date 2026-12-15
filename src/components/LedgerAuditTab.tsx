import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ShieldAlert,
} from 'lucide-react';
import type { ProjectDetailBundle } from '../types';
import { formatDateTime, formatMoney, shortHash } from '../lib/format';
import { usePreferences } from '../lib/preferences';

interface LedgerAuditTabProps {
  bundle: ProjectDetailBundle;
}

const ACCOUNT_LABELS: Record<string, string> = {
  CLIENT_ESCROW: 'Protected Escrow Held',
  CONTRACTOR_PAYABLE: 'Contractor Payouts',
  PLATFORM_HOLD: 'Escrow Clearing',
};

const EXCLUDED_META_KEYS = new Set([
  'sha256_hash',
  'latest_evidence_sha256',
  'evidence_sha256',
  'from',
  'to',
  'from_status',
  'to_status',
]);

function formatMetaValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return `${value}`;
  }
  return JSON.stringify(value) ?? '';
}

function formatStateTransition(fromState: unknown, toState: unknown): string | null {
  if (fromState === null || fromState === undefined || toState === null || toState === undefined) {
    return null;
  }
  const fromStr = formatMetaValue(fromState);
  const toStr = formatMetaValue(toState);
  return fromStr && toStr ? `${fromStr} → ${toStr}` : null;
}

export const LedgerAuditTab: React.FC<LedgerAuditTabProps> = ({ bundle }) => {
  usePreferences();
  const { ledger, audit_logs, project } = bundle;
  const currency = project.currency || 'EUR';
  const [expandedEntryIds, setExpandedEntryIds] = useState<Record<number, boolean>>({});
  const [auditFilter, setAuditFilter] = useState<string>('all');

  const toggleEntry = (id: number) => {
    setExpandedEntryIds((prev) => ({
      ...prev,
      [id]: prev[id] === false,
    }));
  };

  const uniqueActions = Array.from(new Set(audit_logs.map((l) => l.action.split('.')[0])));
  const filteredLogs =
    auditFilter === 'all'
      ? audit_logs
      : audit_logs.filter((l) => l.action.startsWith(auditFilter));

  return (
    <div className="space-y-6">
      {/* Clean Mercury-Style Statement Summary */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold tracking-tight text-slate-900">Escrow Statements</h2>
              <span
                className={`inline-flex items-center gap-1 text-xs font-semibold ${
                  ledger.is_balanced ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {ledger.is_balanced ? (
                  <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5" strokeWidth={2} />
                )}
                {ledger.is_balanced ? 'Escrow Balanced' : 'Check Required'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Complete record of escrow deposits, milestone releases, and account balances
            </p>
          </div>

          <div className="flex w-full sm:w-auto items-center justify-around sm:justify-start gap-4 sm:gap-5 rounded-xl border border-slate-200/80 bg-slate-50/60 px-4 py-2.5">
            <div>
              <div className="text-[11px] text-slate-500">Total Debits</div>
              <div className="tabular-nums text-sm font-bold text-slate-900">
                {formatMoney(ledger.total_debits_cents, currency)}
              </div>
            </div>
            <div className="h-7 w-px bg-slate-200" />
            <div>
              <div className="text-[11px] text-slate-500">Total Credits</div>
              <div className="tabular-nums text-sm font-bold text-emerald-700">
                {formatMoney(ledger.total_credits_cents, currency)}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {ledger.accounts.map((acc) => (
            <div
              key={acc.code}
              className="rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800">
                  {ACCOUNT_LABELS[acc.code] ?? acc.code}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  In {formatMoney(acc.credit_cents, currency)} · Out{' '}
                  {formatMoney(acc.debit_cents, currency)}
                </div>
              </div>
              <div className="shrink-0 tabular-nums text-sm font-bold text-slate-900">
                {formatMoney(Math.abs(acc.balance_cents), currency)}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Transaction Entries */}
      <section className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900 tabular-nums">
            Transactions ({ledger.entries.length})
          </h3>
        </div>

        <div className="divide-y divide-slate-100">
          {ledger.entries.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No escrow transactions recorded yet.
            </div>
          ) : (
            ledger.entries.map((entry) => {
              const entryDebit = entry.lines.reduce((s, l) => s + l.debit_cents, 0);
              const collapsed = expandedEntryIds[entry.id] === false;

              return (
                <div key={entry.id} className="p-4 sm:px-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 max-w-full">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-800">
                          {entry.reference}
                        </span>
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          · {formatDateTime(entry.posted_at)}
                        </span>
                      </div>
                      <div className="mt-1 text-sm font-medium text-slate-900 break-words">
                        {entry.description}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500 truncate tabular-nums">
                        Transfer Reference: {entry.idempotency_key}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right tabular-nums text-sm font-bold text-slate-900">
                        {formatMoney(entryDebit, currency)}
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleEntry(entry.id)}
                        aria-expanded={!collapsed}
                        aria-label={`${collapsed ? 'Expand' : 'Collapse'} details for ${entry.reference}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                      >
                        {collapsed ? (
                          <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
                        ) : (
                          <ChevronUp className="h-4 w-4" strokeWidth={1.75} />
                        )}
                      </button>
                    </div>
                  </div>

                  {!collapsed && entry.lines.length > 0 && (
                    <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200/80 bg-slate-50/50">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
                          <tr>
                            <th className="px-3.5 py-2">Account</th>
                            <th className="px-3.5 py-2 text-right">Debit</th>
                            <th className="px-3.5 py-2 text-right">Credit</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/50">
                          {entry.lines.map((line, idx) => (
                            <tr key={line.id ?? idx}>
                              <td className="px-3.5 py-2 font-medium text-slate-800 whitespace-nowrap">
                                {ACCOUNT_LABELS[line.account_code] ?? line.account_code}
                              </td>
                              <td className="px-3.5 py-2 text-right tabular-nums text-slate-900 whitespace-nowrap">
                                {line.debit_cents > 0 ? formatMoney(line.debit_cents, currency) : '—'}
                              </td>
                              <td className="px-3.5 py-2 text-right tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                                {line.credit_cents > 0
                                  ? formatMoney(line.credit_cents, currency)
                                  : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Clean Activity History */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900 tabular-nums">
            Activity History ({filteredLogs.length})
          </h3>

          <div className="no-scrollbar flex w-full sm:w-auto items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
            <button
              type="button"
              onClick={() => setAuditFilter('all')}
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition ${
                auditFilter === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              All
            </button>
            {uniqueActions.map((prefix) => (
              <button
                key={prefix}
                type="button"
                onClick={() => setAuditFilter(prefix)}
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium capitalize transition ${
                  auditFilter === prefix
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {prefix.replaceAll('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 divide-y divide-slate-100">
          {filteredLogs.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">No activity recorded yet.</div>
          ) : (
            filteredLogs.map((log) => {
              const shaHashRaw =
                log.meta?.sha256_hash ??
                log.meta?.latest_evidence_sha256 ??
                log.meta?.evidence_sha256;
              const shaHash = typeof shaHashRaw === 'string' && shaHashRaw ? shaHashRaw : null;

              const fromTo = formatStateTransition(
                log.meta?.from ?? log.meta?.from_status,
                log.meta?.to ?? log.meta?.to_status
              );

              return (
                <div
                  key={log.id}
                  className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 py-3.5"
                >
                  <div className="min-w-0 flex-1 max-w-full space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-900 capitalize">
                        {log.action.replaceAll(/[._]/g, ' ')}
                      </span>
                      {fromTo && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {fromTo}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>
                        {log.actor_name || (log.actor_id ? `Member #${log.actor_id}` : 'System')}
                      </span>
                      {log.actor_role && <span className="capitalize">· {log.actor_role}</span>}
                      {log.ip_address && <span>· {log.ip_address}</span>}
                    </div>

                    {shaHash && (
                      <div className="font-mono text-[11px] text-slate-500 max-w-full break-all tabular-nums">
                        Certificate ID: {shortHash(shaHash, 14, 10)}
                      </div>
                    )}

                    {Object.keys(log.meta).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {Object.entries(log.meta)
                          .filter(
                            ([k, v]) => !EXCLUDED_META_KEYS.has(k) && v !== null && v !== undefined
                          )
                          .slice(0, 3)
                          .map(([k, v]) => (
                            <span
                              key={k}
                              className="max-w-full break-all rounded-md bg-slate-50 px-2 py-0.5 text-[10px] text-slate-600 border border-slate-200/70"
                            >
                              {k.replaceAll('_', ' ')}: {formatMetaValue(v)}
                            </span>
                          ))}
                      </div>
                    )}
                  </div>

                  <div className="shrink-0 text-left sm:text-right text-[11px] text-slate-500 tabular-nums">
                    {formatDateTime(log.created_at)}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
