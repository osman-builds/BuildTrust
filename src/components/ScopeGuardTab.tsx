import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import type { ProjectDetailBundle, UserRole, VariationOrder } from '../types';
import { api } from '../lib/api';
import { formatDateTime, formatMoney, majorToMinorUnits } from '../lib/format';
import { usePreferences } from '../lib/preferences';
import { RiskLevelPill, VoStatusPill } from './StatusPill';

interface ScopeGuardTabProps {
  bundle: ProjectDetailBundle;
  userRole: UserRole;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info' | 'warning', title: string, detail?: string) => void;
}

const FLAG_TYPE_LABEL: Record<string, string> = {
  duplicate_item: 'Already in Contract',
  markup_anomaly: 'Pricing Variance',
  out_of_scope: 'New Addition',
};

export const ScopeGuardTab: React.FC<ScopeGuardTabProps> = ({
  bundle,
  userRole,
  onRefresh,
  onNotify,
}) => {
  usePreferences();
  const currency = bundle.project.currency || 'EUR';
  const [submittingVo, setSubmittingVo] = useState(false);
  const [reanalyzingId, setReanalyzingId] = useState<number | null>(null);
  const [decidingId, setDecidingId] = useState<number | null>(null);
  const [clientNotes, setClientNotes] = useState<Record<number, string>>({});

  // Add Scope Item & Lock Scope state
  const [showAddBoq, setShowAddBoq] = useState(false);
  const [boqCode, setBoqCode] = useState('');
  const [boqCategory, setBoqCategory] = useState('Renovation Works');
  const [boqDesc, setBoqDesc] = useState('');
  const [boqQty, setBoqQty] = useState('1');
  const [boqUnit] = useState('lot');
  const [boqUnitPrice, setBoqUnitPrice] = useState('2500');
  const [savingBoq, setSavingBoq] = useState(false);
  const [lockingBoq, setLockingBoq] = useState(false);

  // New Change Request Form state
  const [voTitle, setVoTitle] = useState('');
  const [voAmount, setVoAmount] = useState('3200');
  const [voMilestoneId, setVoMilestoneId] = useState<number | null>(
    bundle.milestones[1]?.id ?? bundle.milestones[0]?.id ?? null
  );
  const [voLineItems, setVoLineItems] = useState('');

  useEffect(() => {
    setVoMilestoneId((prev) => {
      if (prev && bundle.milestones.some((m) => m.id === prev)) return prev;
      return bundle.milestones[1]?.id ?? bundle.milestones[0]?.id ?? null;
    });
    setBoqCode(`BOQ-${String(bundle.boq_items.length + 1).padStart(2, '0')}`);
  }, [bundle.project.id, bundle.milestones, bundle.boq_items.length]);

  const boqTotalCents = bundle.boq_items.reduce(
    (sum, item) => sum + (item.total_cents ?? Math.round(item.quantity * item.unit_price_cents)),
    0
  );
  const unlockedBoqCount = bundle.boq_items.filter((i) => !i.locked_at).length;

  const handleAddBoqItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number.parseFloat(boqQty);
    const price = Number.parseFloat(boqUnitPrice);
    if (
      !boqCode.trim() ||
      !boqDesc.trim() ||
      !Number.isFinite(qty) ||
      qty <= 0 ||
      !Number.isFinite(price) ||
      price <= 0
    ) {
      onNotify('warning', 'Incomplete Scope Item', 'Enter code, description, quantity, and price.');
      return;
    }
    setSavingBoq(true);
    try {
      await api.addBoqItem(bundle.project.id, {
        item_code: boqCode.trim().toUpperCase(),
        category: boqCategory.trim() || 'General Works',
        description: boqDesc.trim(),
        quantity: qty,
        unit: boqUnit.trim() || 'lot',
        unit_price_cents: majorToMinorUnits(price, currency),
      });
      onNotify('success', `Added ${boqCode.trim().toUpperCase()}`, 'Agreed scope updated.');
      setBoqDesc('');
      setShowAddBoq(false);
      await onRefresh();
    } catch (err) {
      onNotify(
        'error',
        'Could Not Add Scope Item',
        err instanceof Error ? err.message : 'Unable to save item.'
      );
    } finally {
      setSavingBoq(false);
    }
  };

  const handleLockBoq = async () => {
    setLockingBoq(true);
    try {
      await api.lockBoq(bundle.project.id);
      onNotify(
        'success',
        'Contract Scope Locked',
        'Your agreed scope is now locked for automated cost comparison.'
      );
      await onRefresh();
    } catch (err) {
      onNotify('error', 'Could Not Lock Scope', err instanceof Error ? err.message : 'Unable to lock scope.');
    } finally {
      setLockingBoq(false);
    }
  };

  const handleLoadSampleVo = (preset: 'duplicate' | 'legit') => {
    if (preset === 'duplicate') {
      setVoTitle('Additional Kitchen Wall Hacking & Waterproofing Re-Coat');
      setVoAmount('4200');
      setVoLineItems(
        `1. Hack remaining kitchen wall ceramic tiles and debris disposal (1 lot) — ${currency} 2,200\n2. Apply additional cementitious waterproofing membrane & concealed hot/cold piping pressure test — ${currency} 2,000`
      );
    } else {
      setVoTitle('Biometric Smart Entry Lock & Low-Iron Glass Backsplash Upgrade');
      setVoAmount('1850');
      setVoLineItems(
        `1. Supply & install biometric smart mortise lock at main entrance (1 unit) — ${currency} 1,150\n2. Upgrade kitchen backsplash to tempered low-iron frosted glass panel (3.5 sqm) — ${currency} 700`
      );
    }
  };

  const handleCreateVo = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericVal = Number.parseFloat(voAmount);
    if (!voTitle.trim() || !voLineItems.trim() || !Number.isFinite(numericVal) || numericVal <= 0) {
      onNotify(
        'warning',
        'Incomplete Change Request',
        `Provide a title, valid ${currency} amount, and itemized breakdown.`
      );
      return;
    }

    setSubmittingVo(true);
    try {
      const created = await api.createVariationOrder(bundle.project.id, {
        milestone_id: voMilestoneId,
        title: voTitle.trim(),
        line_items_text: voLineItems.trim(),
        requested_cents: majorToMinorUnits(numericVal, currency),
      });
      onNotify(
        'success',
        `${created.vo_number} Reviewed`,
        'Automated cost review complete. Ready for client decision.'
      );
      setVoTitle('');
      setVoLineItems('');
      await onRefresh();
    } catch (err) {
      onNotify(
        'error',
        'Submission Failed',
        err instanceof Error ? err.message : 'Unable to submit change request.'
      );
    } finally {
      setSubmittingVo(false);
    }
  };

  const handleReanalyze = async (vo: VariationOrder) => {
    setReanalyzingId(vo.id);
    try {
      await api.reanalyzeVariationOrder(vo.id);
      onNotify('success', `Re-checked ${vo.vo_number}`, 'Updated cost comparison is ready.');
      await onRefresh();
    } catch (err) {
      onNotify(
        'error',
        'Review Failed',
        err instanceof Error ? err.message : 'Unable to refresh cost review.'
      );
    } finally {
      setReanalyzingId(null);
    }
  };

  const handleDecision = async (vo: VariationOrder, decision: 'approved' | 'rejected') => {
    setDecidingId(vo.id);
    try {
      const note =
        clientNotes[vo.id]?.trim() ||
        (decision === 'approved'
          ? 'Approved after reviewing contract comparison.'
          : 'Declined: overlaps with items already included in contract scope.');
      await api.decideVariationOrder(vo.id, decision, note);
      onNotify(
        decision === 'approved' ? 'success' : 'info',
        `${vo.vo_number} ${decision === 'approved' ? 'Approved' : 'Declined'}`,
        'Your decision has been recorded.'
      );
      await onRefresh();
    } catch (err) {
      onNotify(
        'error',
        'Decision Failed',
        err instanceof Error ? err.message : 'Unable to record decision.'
      );
    } finally {
      setDecidingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Clean Header */}
      <div>
        <h2 className="text-lg font-bold tracking-tight text-slate-900">Scope &amp; Changes</h2>
        <p className="text-xs text-slate-500">
          Automated Cost Review checks every change request against your agreed contract scope. You
          always control final approval.
        </p>
      </div>

      {/* Agreed Contract Scope Table */}
      <section className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Agreed Contract Scope</h3>
            <p className="text-xs text-slate-500 tabular-nums">
              Total agreed budget: {formatMoney(boqTotalCents, currency)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {userRole !== 'mediator' && (
              <button
                type="button"
                onClick={() => setShowAddBoq((s) => !s)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                Add Scope Item
              </button>
            )}
            {userRole !== 'mediator' && unlockedBoqCount > 0 && (
              <button
                type="button"
                disabled={lockingBoq}
                onClick={handleLockBoq}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
                {lockingBoq ? 'Locking…' : 'Lock Agreed Scope'}
              </button>
            )}
          </div>
        </div>

        {showAddBoq && userRole !== 'mediator' && (
          <form
            onSubmit={handleAddBoqItem}
            className="border-b border-slate-200 bg-slate-50/60 px-5 py-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">New Contract Scope Line</span>
              <button
                type="button"
                onClick={() => setShowAddBoq(false)}
                aria-label="Close add scope form"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-200/70"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <div className="sm:col-span-2">
                <label htmlFor="boq-code-in" className="block text-[11px] font-semibold text-slate-700">
                  Item Code
                </label>
                <input
                  id="boq-code-in"
                  required
                  value={boqCode}
                  onChange={(e) => setBoqCode(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
                />
              </div>
              <div className="sm:col-span-3">
                <label htmlFor="boq-cat-in" className="block text-[11px] font-semibold text-slate-700">
                  Category
                </label>
                <input
                  id="boq-cat-in"
                  required
                  value={boqCategory}
                  onChange={(e) => setBoqCategory(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="sm:col-span-4">
                <label htmlFor="boq-desc-in" className="block text-[11px] font-semibold text-slate-700">
                  Description
                </label>
                <input
                  id="boq-desc-in"
                  required
                  value={boqDesc}
                  onChange={(e) => setBoqDesc(e.target.value)}
                  placeholder="Contracted work description..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="sm:col-span-1">
                <label htmlFor="boq-qty-in" className="block text-[11px] font-semibold text-slate-700">
                  Qty
                </label>
                <input
                  id="boq-qty-in"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={boqQty}
                  onChange={(e) => setBoqQty(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="boq-price-in" className="block text-[11px] font-semibold text-slate-700">
                  Price ({currency})
                </label>
                <input
                  id="boq-price-in"
                  type="number"
                  step="0.01"
                  min="1"
                  value={boqUnitPrice}
                  onChange={(e) => setBoqUnitPrice(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddBoq(false)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingBoq}
                className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {savingBoq ? 'Saving…' : 'Save Item'}
              </button>
            </div>
          </form>
        )}

        {bundle.boq_items.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No contract scope items added yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/70 text-[11px] font-semibold text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bundle.boq_items.map((item) => {
                  const lineTotal =
                    item.total_cents ?? Math.round(item.quantity * item.unit_price_cents);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/50">
                      <td className="px-4 py-3 font-mono text-[11px] font-semibold text-slate-700 whitespace-nowrap">
                        {item.item_code}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{item.category}</td>
                      <td className="px-4 py-3 text-slate-900">{item.description}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-500 whitespace-nowrap">
                        {item.quantity} {item.unit}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatMoney(lineTotal, currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Two-Column: Change Requests + Submit Request */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="min-w-0 space-y-4 lg:col-span-7">
          <h3 className="text-sm font-semibold text-slate-900 tabular-nums">
            Change Requests ({bundle.variation_orders.length})
          </h3>

          {(submittingVo || reanalyzingId !== null) && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5"
            >
              <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-800">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent shrink-0" />
                <span>Comparing change request against your agreed contract scope…</span>
              </div>
              <div className="space-y-2 animate-pulse">
                <div className="h-3 w-3/4 rounded bg-slate-100" />
                <div className="h-3 w-1/2 rounded bg-slate-100" />
              </div>
            </div>
          )}

          {bundle.variation_orders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
              No change requests submitted yet.
            </div>
          ) : (
            bundle.variation_orders.map((vo) => {
              const review = vo.ai_review;
              const isDeciding = decidingId === vo.id;
              const isReanalyzing = reanalyzingId === vo.id;
              const canRescan = vo.status === 'awaiting_client' && userRole !== 'mediator';

              return (
                <article
                  key={vo.id}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-500">
                          {vo.vo_number}
                        </span>
                        <VoStatusPill status={vo.status} />
                      </div>
                      <h4 className="mt-1.5 text-base font-bold text-slate-900">{vo.title}</h4>
                      <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        {formatDateTime(vo.created_at)}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-500">Requested Extra</div>
                      <div className="tabular-nums text-lg font-bold text-slate-900">
                        {formatMoney(vo.requested_cents, currency)}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-50/70 p-3.5 text-xs text-slate-700 whitespace-pre-line border border-slate-100">
                    {vo.line_items_text}
                  </div>

                  {review && (
                    <div className="rounded-xl border border-slate-200/80 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                            <Sparkles className="h-3.5 w-3.5 text-emerald-600" strokeWidth={1.75} />
                            Automated Cost Review
                          </span>
                          <RiskLevelPill level={review.risk_level} />
                        </div>
                        {canRescan && (
                          <button
                            type="button"
                            disabled={isReanalyzing}
                            onClick={() => handleReanalyze(vo)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${isReanalyzing ? 'animate-spin' : ''}`}
                              strokeWidth={1.75}
                            />
                            Re-check
                          </button>
                        )}
                      </div>

                      <p className="text-xs leading-relaxed text-slate-600">{review.summary}</p>

                      {review.flags.length > 0 && (
                        <div className="space-y-2">
                          {review.flags.map((flag, idx) => {
                            const isHigh = flag.severity === 'high';
                            let flagContainerClass = 'border-slate-200 bg-slate-50';
                            if (isHigh) {
                              flagContainerClass = 'border-red-200/80 bg-red-50/50';
                            } else if (flag.severity === 'medium') {
                              flagContainerClass = 'border-amber-200/80 bg-amber-50/50';
                            }
                            return (
                              <div
                                key={`${flag.type}-${idx}`}
                                className={`rounded-xl border p-3 text-xs ${flagContainerClass}`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                                    {isHigh ? (
                                      <ShieldAlert
                                        className="h-3.5 w-3.5 text-red-600 shrink-0"
                                        strokeWidth={1.75}
                                      />
                                    ) : (
                                      <AlertTriangle
                                        className="h-3.5 w-3.5 text-amber-600 shrink-0"
                                        strokeWidth={1.75}
                                      />
                                    )}
                                    <span>{flag.title}</span>
                                  </div>
                                  <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                                    <span>{FLAG_TYPE_LABEL[flag.type] ?? flag.type}</span>
                                    {flag.boq_item_code && (
                                      <span className="font-mono font-semibold text-slate-900">
                                        · {flag.boq_item_code}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <p className="mt-1 text-slate-600 leading-relaxed">{flag.detail}</p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {vo.status === 'awaiting_client' && (
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-2.5">
                      {userRole === 'client' ? (
                        <>
                          <label
                            htmlFor={`vo-note-${vo.id}`}
                            className="block text-[11px] font-semibold text-slate-700"
                          >
                            Decision Note (optional)
                          </label>
                          <input
                            id={`vo-note-${vo.id}`}
                            type="text"
                            value={clientNotes[vo.id] ?? ''}
                            onChange={(e) =>
                              setClientNotes((prev) => ({ ...prev, [vo.id]: e.target.value }))
                            }
                            placeholder="Add a note for your contractor..."
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-emerald-500"
                          />
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              disabled={isDeciding}
                              onClick={() => handleDecision(vo, 'approved')}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                              Approve Change
                            </button>
                            <button
                              type="button"
                              disabled={isDeciding}
                              onClick={() => handleDecision(vo, 'rejected')}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                            >
                              <XCircle className="h-4 w-4" strokeWidth={1.75} />
                              Decline
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="text-xs text-slate-500">
                          Awaiting Client decision from{' '}
                          {bundle.members.find((member) => member.role === 'client')?.name ??
                            'Property Owner'}
                          .
                        </div>
                      )}
                    </div>
                  )}

                  {vo.client_note && vo.status !== 'awaiting_client' && (
                    <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                      <span className="font-semibold">Client note:</span> {vo.client_note}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>

        {/* Submit New Change Request */}
        <section className="min-w-0 lg:col-span-5">
          <div className="lg:sticky lg:top-20 rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-slate-900">Submit Change Request</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Automatically compared against your agreed contract scope
            </p>

            {userRole === 'mediator' ? (
              <div className="mt-4 rounded-xl bg-slate-50 p-4 text-xs text-slate-600">
                Mediators review change requests in read-only mode.
              </div>
            ) : (
              <form onSubmit={handleCreateVo} className="mt-4 space-y-3.5">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleLoadSampleVo('duplicate')}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Try Overlap Sample
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLoadSampleVo('legit')}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Try Upgrade Sample
                  </button>
                </div>

                <div>
                  <label htmlFor="vo-title" className="block text-xs font-semibold text-slate-700">
                    Request Title
                  </label>
                  <input
                    id="vo-title"
                    type="text"
                    required
                    value={voTitle}
                    onChange={(e) => setVoTitle(e.target.value)}
                    placeholder="e.g. Glass Backsplash Upgrade"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="vo-amount" className="block text-xs font-semibold text-slate-700">
                      Amount ({currency})
                    </label>
                    <input
                      id="vo-amount"
                      type="number"
                      required
                      min="1"
                      step="0.01"
                      value={voAmount}
                      onChange={(e) => setVoAmount(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs tabular-nums text-slate-900 outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="vo-milestone"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Related Stage
                    </label>
                    <select
                      id="vo-milestone"
                      value={voMilestoneId ?? ''}
                      onChange={(e) =>
                        setVoMilestoneId(e.target.value ? Number(e.target.value) : null)
                      }
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 outline-none focus:border-emerald-500"
                    >
                      <option value="">General Project Scope</option>
                      {bundle.milestones.map((m) => (
                        <option key={m.id} value={m.id}>
                          Stage {m.sequence_no} · {m.title.slice(0, 20)}
                          {m.title.length > 20 ? '…' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="vo-lines" className="block text-xs font-semibold text-slate-700">
                    Itemized Breakdown
                  </label>
                  <textarea
                    id="vo-lines"
                    required
                    rows={5}
                    value={voLineItems}
                    onChange={(e) => setVoLineItems(e.target.value)}
                    placeholder="Describe extra works, materials, quantities, and unit costs..."
                    className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-xs text-slate-900 outline-none focus:border-emerald-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingVo}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  {submittingVo ? (
                    <>
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      <span>Running Cost Review…</span>
                    </>
                  ) : (
                    'Submit for Cost Review'
                  )}
                </button>
              </form>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
