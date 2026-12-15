import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  CreditCard,
  FileDown,
  Hammer,
  Plus,
  Scale,
  Send,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { Milestone, ProjectDetailBundle, UserRole } from '../types';
import { api } from '../lib/api';
import { formatDateTime, formatMoney, majorToMinorUnits, newIdempotencyKey } from '../lib/format';
import { usePreferences } from '../lib/preferences';
import { MilestoneStatusPill } from './StatusPill';

interface MilestonesTabProps {
  bundle: ProjectDetailBundle;
  userRole: UserRole;
  onRefresh: () => Promise<void>;
  onJumpToEvidence: (milestoneId: number) => void;
  onNotify: (type: 'success' | 'error' | 'info' | 'warning', title: string, detail?: string) => void;
}

const STAGE_IMAGES: Record<number, string> = {
  1: '/images/site-demolition.jpg',
  2: '/images/site-tiling-plumbing.jpg',
  3: '/images/site-carpentry-electrical.jpg',
  4: '/images/site-handover-living.jpg',
};

const PAYMENT_CHANNELS = [
  {
    id: 'SEPA_INSTANT',
    label: 'Instant Bank Transfer',
    sub: 'Immediate escrow clearing',
  },
  {
    id: 'SWIFT_WIRE',
    label: 'International Wire Transfer',
    sub: 'Multi-currency bank settlement',
  },
  {
    id: 'MOBILE_ESCROW',
    label: 'Mobile Business Escrow',
    sub: 'Instant mobile clearing',
  },
  {
    id: 'CARD_VISA',
    label: 'Corporate Card (Visa / Mastercard)',
    sub: 'Instant card authorization',
  },
];

export const MilestonesTab: React.FC<MilestonesTabProps> = ({
  bundle,
  userRole,
  onRefresh,
  onJumpToEvidence,
  onNotify,
}) => {
  usePreferences();
  const currency = bundle.project.currency || 'EUR';
  const [busyId, setBusyId] = useState<number | null>(null);

  // Add Milestone form
  const [showAddMilestone, setShowAddMilestone] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newAmount, setNewAmount] = useState('5000');
  const [newDueDate, setNewDueDate] = useState('');
  const [creatingMilestone, setCreatingMilestone] = useState(false);

  // Escrow Funding Modal
  const [fundingMilestone, setFundingMilestone] = useState<Milestone | null>(null);
  const [paymentChannel, setPaymentChannel] = useState('SEPA_INSTANT');
  const [fundingIdemKey, setFundingIdemKey] = useState('');

  // Release Confirmation Modal
  const [releasingMilestone, setReleasingMilestone] = useState<Milestone | null>(null);
  const [releaseIdemKey, setReleaseIdemKey] = useState('');

  // Dispute Modal
  const [disputeMilestone, setDisputeMilestone] = useState<Milestone | null>(null);
  const [disputeReason, setDisputeReason] = useState('');

  // Mediator Resolution Modal
  const [resolvingMilestone, setResolvingMilestone] = useState<Milestone | null>(null);
  const [resolveDecision, setResolveDecision] = useState<'release' | 'refund'>('release');
  const [resolveNote, setResolveNote] = useState('');

  useEffect(() => {
    const anyModalOpen =
      Boolean(fundingMilestone) ||
      Boolean(releasingMilestone) ||
      Boolean(disputeMilestone) ||
      Boolean(resolvingMilestone);
    if (!anyModalOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFundingMilestone(null);
        setReleasingMilestone(null);
        setDisputeMilestone(null);
        setResolvingMilestone(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fundingMilestone, releasingMilestone, disputeMilestone, resolvingMilestone]);

  const openEscrowTransfer = (m: Milestone) => {
    setFundingMilestone(m);
    setFundingIdemKey(newIdempotencyKey());
  };

  const openRelease = (m: Milestone) => {
    setReleasingMilestone(m);
    setReleaseIdemKey(newIdempotencyKey());
  };

  const handleCreateMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number.parseFloat(newAmount);
    if (newTitle.trim().length < 3 || !Number.isFinite(num) || num <= 0) {
      onNotify('warning', 'Invalid Milestone', `Enter a title and a positive ${currency} amount.`);
      return;
    }
    setCreatingMilestone(true);
    try {
      await api.addMilestone(bundle.project.id, {
        title: newTitle.trim(),
        description: newDesc.trim() || newTitle.trim(),
        amount_cents: majorToMinorUnits(num, currency),
        due_date: newDueDate || null,
      });
      onNotify('success', 'Milestone Added', 'New milestone is ready for escrow funding.');
      setNewTitle('');
      setNewDesc('');
      setNewAmount('5000');
      setNewDueDate('');
      setShowAddMilestone(false);
      await onRefresh();
    } catch (err) {
      onNotify(
        'error',
        'Could Not Add Milestone',
        err instanceof Error ? err.message : 'Unable to create milestone.'
      );
    } finally {
      setCreatingMilestone(false);
    }
  };

  const handleConfirmFunding = async () => {
    if (!fundingMilestone) return;
    setBusyId(fundingMilestone.id);
    try {
      await api.fundMilestoneMockPay(fundingMilestone.id, {
        paymentMethod: paymentChannel,
        idempotencyKey: fundingIdemKey,
      });
      onNotify(
        'success',
        `Stage ${fundingMilestone.sequence_no} Funded`,
        `${formatMoney(fundingMilestone.amount_cents, currency)} is now held safely in escrow.`
      );
      setFundingMilestone(null);
      await onRefresh();
    } catch (err) {
      onNotify(
        'error',
        'Escrow Funding Failed',
        err instanceof Error ? err.message : 'Unable to fund milestone.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleStartWork = async (m: Milestone) => {
    setBusyId(m.id);
    try {
      await api.startMilestone(m.id);
      onNotify('success', `Started Stage ${m.sequence_no}`, 'Status updated to Work In Progress.');
      await onRefresh();
    } catch (err) {
      onNotify(
        'error',
        'Action Failed',
        err instanceof Error ? err.message : 'Unable to start milestone.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitWork = async (m: Milestone) => {
    setBusyId(m.id);
    try {
      await api.submitMilestone(
        m.id,
        'Site photos uploaded and ready for client sign-off.'
      );
      onNotify(
        'success',
        `Submitted Stage ${m.sequence_no} for Approval`,
        'The client can now review site photos and release milestone funds.'
      );
      await onRefresh();
    } catch (err) {
      onNotify(
        'error',
        'Submission Failed',
        err instanceof Error ? err.message : 'Unable to submit milestone.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmRelease = async () => {
    if (!releasingMilestone) return;
    setBusyId(releasingMilestone.id);
    try {
      await api.releaseMilestone(releasingMilestone.id, releaseIdemKey);
      onNotify(
        'success',
        `Payment Released for Stage ${releasingMilestone.sequence_no}`,
        `${formatMoney(releasingMilestone.amount_cents, currency)} has been settled to the contractor.`
      );
      setReleasingMilestone(null);
      await onRefresh();
    } catch (err) {
      onNotify(
        'error',
        'Payment Release Failed',
        err instanceof Error ? err.message : 'Unable to release funds.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeMilestone) return;
    const trimmed = disputeReason.trim();
    if (trimmed.length < 5) {
      onNotify('warning', 'Details Required', 'Enter at least 5 characters describing the concern.');
      return;
    }
    setBusyId(disputeMilestone.id);
    try {
      await api.disputeMilestone(disputeMilestone.id, trimmed);
      onNotify(
        'warning',
        `Dispute Opened on Stage ${disputeMilestone.sequence_no}`,
        'Funds remain protected while the independent mediator reviews the stage.'
      );
      setDisputeMilestone(null);
      setDisputeReason('');
      await onRefresh();
    } catch (err) {
      onNotify(
        'error',
        'Could Not Open Dispute',
        err instanceof Error ? err.message : 'Unable to flag dispute.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingMilestone) return;
    const trimmed = resolveNote.trim();
    if (trimmed.length < 5) {
      onNotify(
        'warning',
        'Resolution Note Required',
        'Provide at least 5 characters summarizing your determination.'
      );
      return;
    }
    setBusyId(resolvingMilestone.id);
    try {
      await api.resolveDispute(resolvingMilestone.id, resolveDecision, trimmed);
      onNotify(
        'success',
        `Resolution Recorded for Stage ${resolvingMilestone.sequence_no}`,
        resolveDecision === 'release'
          ? 'Escrow payment has been released to the contractor.'
          : 'Stage returned to funded status for remedial work.'
      );
      setResolvingMilestone(null);
      setResolveNote('');
      await onRefresh();
    } catch (err) {
      onNotify(
        'error',
        'Resolution Failed',
        err instanceof Error ? err.message : 'Unable to resolve dispute.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const disputedMilestones = bundle.milestones.filter((m) => m.status === 'disputed');

  return (
    <div className="space-y-6">
      {/* Clean Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900">
            Milestone Schedule &amp; Payments
          </h2>
          <p className="text-xs text-slate-500">
            {userRole === 'client' &&
              'Fund stages in advance, review site photos, release approved payments, or download receipts.'}
            {userRole === 'contractor' &&
              'Start funded stages, upload site photos, and submit completed work for client approval.'}
            {userRole === 'mediator' &&
              'Review disputed stages, inspect site photos, and record fair arbitration outcomes.'}
          </p>
        </div>

        {userRole === 'client' && (
          <button
            type="button"
            onClick={() => setShowAddMilestone((s) => !s)}
            className="inline-flex min-h-[38px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            Add Milestone
          </button>
        )}
      </div>

      {/* Add Milestone Inline Form */}
      {showAddMilestone && userRole === 'client' && (
        <form
          onSubmit={handleCreateMilestone}
          className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">New Milestone Stage</h3>
            <button
              type="button"
              onClick={() => setShowAddMilestone(false)}
              aria-label="Close add milestone form"
              className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label htmlFor="add-ms-title" className="block text-xs font-semibold text-slate-700">
                Stage Title
              </label>
              <input
                id="add-ms-title"
                type="text"
                required
                minLength={3}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Exterior Terrace & Lighting"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-emerald-500"
              />
            </div>
            <div className="sm:col-span-4">
              <label htmlFor="add-ms-amount" className="block text-xs font-semibold text-slate-700">
                Budget ({currency})
              </label>
              <input
                id="add-ms-amount"
                type="number"
                required
                min="1"
                step="0.01"
                value={newAmount}
                onChange={(e) => setNewAmount(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs tabular-nums text-slate-900 outline-none focus:border-emerald-500"
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="add-ms-due" className="block text-xs font-semibold text-slate-700">
                Target Date
              </label>
              <input
                id="add-ms-due"
                type="date"
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs tabular-nums text-slate-900 outline-none focus:border-emerald-500"
              />
            </div>
            <div className="sm:col-span-12">
              <label htmlFor="add-ms-desc" className="block text-xs font-semibold text-slate-700">
                Work Summary
              </label>
              <input
                id="add-ms-desc"
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Deliverables expected before releasing funds..."
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-emerald-500"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddMilestone(false)}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingMilestone}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {creatingMilestone && (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
              )}
              Add Milestone
            </button>
          </div>
        </form>
      )}

      {/* Active Disputes Banner */}
      {(userRole === 'mediator' || disputedMilestones.length > 0) && (
        <section className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Scale className="h-5 w-5 text-amber-700" strokeWidth={1.75} />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Dispute Resolution Queue</h3>
                <p className="text-xs text-slate-600">
                  {disputedMilestones.length > 0
                    ? `${disputedMilestones.length} stage(s) held in escrow awaiting mediator determination.`
                    : 'No active disputes.'}
                </p>
              </div>
            </div>
          </div>

          {disputedMilestones.length > 0 && (
            <div className="mt-4 space-y-3">
              {disputedMilestones.map((dm) => (
                <div
                  key={dm.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-red-200/80 bg-white p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        Stage {dm.sequence_no} · {dm.title}
                      </span>
                      <span className="tabular-nums text-xs font-semibold text-slate-600">
                        {formatMoney(dm.amount_cents, currency)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-red-700">
                      {dm.dispute_reason || 'Submitted for independent review.'}
                    </p>
                  </div>
                  {userRole === 'mediator' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setResolvingMilestone(dm);
                        setResolveDecision('release');
                        setResolveNote('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                    >
                      <Scale className="h-4 w-4 text-amber-400" strokeWidth={1.75} />
                      Resolve Dispute
                    </button>
                  ) : (
                    <span className="text-xs text-slate-500">
                      Awaiting{' '}
                      {bundle.members.find((member) => member.role === 'mediator')?.name ??
                        'Independent Mediator'}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Milestone Cards Grid */}
      {bundle.milestones.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <h3 className="text-sm font-semibold text-slate-900">No milestones yet</h3>
          <p className="mt-1 text-xs text-slate-500">
            Add your first milestone stage to start managing renovation payments.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {bundle.milestones.map((m) => {
            const milestoneEvidence = bundle.evidence.filter((e) => e.milestone_id === m.id);
            const firstImageEvidence = milestoneEvidence.find((e) =>
              e.mime_type.startsWith('image/')
            );
            const previewImg =
              firstImageEvidence?.signed_url ||
              firstImageEvidence?.preview_image_url ||
              STAGE_IMAGES[m.sequence_no] ||
              '/images/hero-renovation.jpg';
            const isBusy = busyId === m.id;
            const hasEvidence = milestoneEvidence.length > 0;

            return (
              <article
                key={m.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white transition hover:border-slate-300"
              >
                {/* Clean Borderless Photo — Zero Overlapping Badges */}
                <div className="h-44 w-full overflow-hidden bg-slate-100">
                  <img
                    src={previewImg}
                    alt={m.title}
                    className="h-full w-full object-cover"
                  />
                </div>

                {/* Crisp Editorial Body */}
                <div className="flex flex-1 min-w-0 flex-col justify-between p-4 sm:p-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-500 tabular-nums">
                        Stage {m.sequence_no}
                        {m.due_date ? ` · Due ${m.due_date}` : ''}
                      </span>
                      <MilestoneStatusPill status={m.status} />
                    </div>

                    <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <h3 className="min-w-0 text-base font-bold text-slate-900 leading-snug">
                        {m.title}
                      </h3>
                      <span className="shrink-0 tabular-nums text-base font-bold text-slate-900">
                        {formatMoney(m.amount_cents, currency)}
                      </span>
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-slate-600">{m.description}</p>

                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500 tabular-nums">
                      <span>
                        {milestoneEvidence.length} verified photo
                        {milestoneEvidence.length === 1 ? '' : 's'}
                      </span>
                      {m.updated_at && <span>· Updated {formatDateTime(m.updated_at)}</span>}
                    </div>

                    {m.status === 'disputed' && m.dispute_reason && (
                      <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                        <span className="font-semibold">Dispute note:</span> {m.dispute_reason}
                      </div>
                    )}
                  </div>

                  {/* Role-Gated Action Bar */}
                  <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                    {userRole === 'client' && m.status === 'draft' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openEscrowTransfer(m)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                      >
                        <CreditCard className="h-4 w-4" strokeWidth={1.75} />
                        Fund Milestone
                      </button>
                    )}

                    {userRole === 'client' && m.status === 'submitted' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openRelease(m)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                        Release Payment
                      </button>
                    )}

                    {userRole === 'contractor' && m.status === 'funded' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStartWork(m)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                      >
                        {isBusy ? (
                          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        ) : (
                          <Hammer className="h-4 w-4" strokeWidth={1.75} />
                        )}
                        Start Stage
                      </button>
                    )}

                    {userRole === 'contractor' &&
                      (m.status === 'in_progress' || m.status === 'funded') && (
                        <button
                          type="button"
                          onClick={() => onJumpToEvidence(m.id)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          <Camera className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
                          Add Site Photo
                        </button>
                      )}

                    {userRole === 'contractor' && m.status === 'in_progress' && (
                      <button
                        type="button"
                        disabled={isBusy || !hasEvidence}
                        title={
                          !hasEvidence
                            ? 'Upload at least 1 site photo before submitting for approval'
                            : 'Submit completed stage for client approval'
                        }
                        onClick={() => handleSubmitWork(m)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        ) : (
                          <Send className="h-4 w-4" strokeWidth={1.75} />
                        )}
                        {hasEvidence ? 'Submit for Approval' : 'Add Photo to Submit'}
                      </button>
                    )}

                    {(userRole === 'client' || userRole === 'contractor') &&
                      (m.status === 'funded' ||
                        m.status === 'in_progress' ||
                        m.status === 'submitted') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setDisputeMilestone(m);
                            setDisputeReason('');
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-60"
                        >
                          <ShieldAlert className="h-4 w-4" strokeWidth={1.75} />
                          Flag Dispute
                        </button>
                      )}

                    {userRole === 'mediator' && m.status === 'disputed' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setResolvingMilestone(m);
                          setResolveDecision('release');
                          setResolveNote('');
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                      >
                        <Scale className="h-4 w-4 text-amber-400" strokeWidth={1.75} />
                        Resolve Dispute
                      </button>
                    )}

                    {m.status === 'released' && (
                      <a
                        href={api.certificateUrl(m.id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
                      >
                        <FileDown className="h-4 w-4 text-emerald-600" strokeWidth={1.75} />
                        Download Receipt
                      </a>
                    )}

                    {milestoneEvidence.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onJumpToEvidence(m.id)}
                        className="inline-flex min-h-[38px] items-center rounded-xl px-2 text-xs font-semibold text-slate-600 hover:text-slate-900 sm:ml-auto"
                      >
                        View Photos →
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Clean Stripe-Style Escrow Transfer Modal */}
      {fundingMilestone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close escrow funding dialog"
            onClick={() => setFundingMilestone(null)}
            className="fixed inset-0 cursor-default border-0 bg-slate-950/60 p-0 backdrop-blur-xs"
          />
          <dialog
            open
            aria-modal="true"
            aria-labelledby="mockpay-modal-title"
            className="relative z-10 m-0 flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border-0 bg-white p-0 text-left text-inherit shadow-2xl ring-1 ring-slate-900/10"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 shrink-0">
              <div>
                <h3 id="mockpay-modal-title" className="text-sm font-bold text-slate-900">
                  Instant Escrow Funding
                </h3>
                <p className="text-xs text-slate-500">
                  Funds are protected until you approve stage completion
                </p>
              </div>
              <button
                type="button"
                aria-label="Close escrow funding dialog"
                onClick={() => setFundingMilestone(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-500">
                    Stage {fundingMilestone.sequence_no}
                  </div>
                  <div className="text-sm font-bold text-slate-900">{fundingMilestone.title}</div>
                </div>
                <div className="shrink-0 tabular-nums text-lg font-bold text-slate-900">
                  {formatMoney(fundingMilestone.amount_cents, currency)}
                </div>
              </div>

              <fieldset>
                <legend className="block text-xs font-semibold text-slate-700 mb-2">
                  Payment Method
                </legend>
                <div className="space-y-2">
                  {PAYMENT_CHANNELS.map((ch) => (
                    <label
                      key={ch.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-3 cursor-pointer transition ${
                        paymentChannel === ch.id
                          ? 'border-emerald-600 bg-emerald-50/30'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="radio"
                          name="paymentChannel"
                          checked={paymentChannel === ch.id}
                          onChange={() => setPaymentChannel(ch.id)}
                          className="accent-emerald-600"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900">{ch.label}</div>
                          <div className="text-[11px] text-slate-500">{ch.sub}</div>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] font-semibold text-slate-500">
                        {currency}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 text-[11px] text-slate-600 flex items-center justify-between gap-2">
                <span>Transfer Reference</span>
                <span className="font-mono text-slate-800 tabular-nums">
                  {fundingIdemKey.slice(0, 14).toUpperCase()}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFundingMilestone(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyId === fundingMilestone.id}
                  onClick={handleConfirmFunding}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {busyId === fundingMilestone.id ? (
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
                  )}
                  Confirm Escrow Transfer
                </button>
              </div>
            </div>
          </dialog>
        </div>
      )}

      {/* Release Payment Confirmation Modal */}
      {releasingMilestone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close release payment modal"
            onClick={() => setReleasingMilestone(null)}
            className="fixed inset-0 cursor-default border-0 bg-slate-950/60 p-0 backdrop-blur-xs"
          />
          <dialog
            open
            aria-modal="true"
            aria-labelledby="release-modal-title"
            className="relative z-10 m-0 max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border-0 bg-white p-5 text-left text-inherit shadow-2xl ring-1 ring-slate-900/10"
          >
            <h3 id="release-modal-title" className="text-base font-bold text-slate-900">
              Release Milestone Payment
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Confirm that you have reviewed the completed stage and approve releasing funds to the
              contractor.
            </p>

            <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs space-y-2">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Stage</span>
                <span className="font-semibold text-slate-900 text-right">
                  Stage {releasingMilestone.sequence_no} · {releasingMilestone.title}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Amount to Release</span>
                <span className="tabular-nums font-bold text-emerald-700">
                  {formatMoney(releasingMilestone.amount_cents, currency)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Transfer Reference</span>
                <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                  {releaseIdemKey.slice(0, 14).toUpperCase()}
                </span>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReleasingMilestone(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === releasingMilestone.id}
                onClick={handleConfirmRelease}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {busyId === releasingMilestone.id ? (
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                )}
                Release {formatMoney(releasingMilestone.amount_cents, currency)}
              </button>
            </div>
          </dialog>
        </div>
      )}

      {/* Flag Dispute Modal */}
      {disputeMilestone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close flag dispute modal"
            onClick={() => setDisputeMilestone(null)}
            className="fixed inset-0 cursor-default border-0 bg-slate-950/60 p-0 backdrop-blur-xs"
          />
          <dialog
            open
            aria-modal="true"
            aria-labelledby="dispute-modal-title"
            className="relative z-10 m-0 max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border-0 bg-white p-5 text-left text-inherit shadow-2xl ring-1 ring-slate-900/10"
          >
            <form onSubmit={handleConfirmDispute}>
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 text-red-600 shrink-0" strokeWidth={1.75} />
              <h3 id="dispute-modal-title" className="text-sm font-bold text-slate-900">
                Flag Dispute on Stage {disputeMilestone.sequence_no}
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Funds stay protected while an independent mediator reviews the stage.
            </p>

            <div className="mt-4">
              <label
                htmlFor="dispute-reason-input"
                className="block text-xs font-semibold text-slate-700"
              >
                Issue Details (minimum 5 characters)
              </label>
              <textarea
                id="dispute-reason-input"
                required
                minLength={5}
                rows={3}
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="Describe what needs attention or deviates from the agreed scope..."
                className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-xs text-slate-900 outline-none focus:border-red-500"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDisputeMilestone(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === disputeMilestone.id}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {busyId === disputeMilestone.id && (
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                )}
                Hold Funds &amp; Flag Dispute
              </button>
            </div>
            </form>
          </dialog>
        </div>
      )}

      {/* Mediator Resolution Modal */}
      {resolvingMilestone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close mediator decision modal"
            onClick={() => setResolvingMilestone(null)}
            className="fixed inset-0 cursor-default border-0 bg-slate-950/60 p-0 backdrop-blur-xs"
          />
          <dialog
            open
            aria-modal="true"
            aria-labelledby="mediator-modal-title"
            className="relative z-10 m-0 max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border-0 bg-white p-5 text-left text-inherit shadow-2xl ring-1 ring-slate-900/10"
          >
            <form onSubmit={handleConfirmResolve}>
            <h3 id="mediator-modal-title" className="text-sm font-bold text-slate-900">
              Mediator Decision — Stage {resolvingMilestone.sequence_no}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Select the outcome and record your determination notes.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setResolveDecision('release')}
                className={`rounded-xl border p-3 text-left text-xs transition ${
                  resolveDecision === 'release'
                    ? 'border-emerald-600 bg-emerald-50/40 text-emerald-900 font-semibold'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                Release to Contractor
                <div className="mt-0.5 text-[11px] font-normal text-slate-500 tabular-nums">
                  {formatMoney(resolvingMilestone.amount_cents, currency)}
                </div>
              </button>
              <button
                type="button"
                onClick={() => setResolveDecision('refund')}
                className={`rounded-xl border p-3 text-left text-xs transition ${
                  resolveDecision === 'refund'
                    ? 'border-amber-500 bg-amber-50/50 text-amber-900 font-semibold'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                Return to Escrow
                <div className="mt-0.5 text-[11px] font-normal text-slate-500">
                  Hold for remedial work
                </div>
              </button>
            </div>

            <div className="mt-4">
              <label
                htmlFor="mediator-note-input"
                className="block text-xs font-semibold text-slate-700"
              >
                Determination Notes (minimum 5 characters)
              </label>
              <textarea
                id="mediator-note-input"
                required
                minLength={5}
                rows={3}
                value={resolveNote}
                onChange={(e) => setResolveNote(e.target.value)}
                placeholder="Summarize site findings and basis for your decision..."
                className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-xs text-slate-900 outline-none focus:border-slate-900"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResolvingMilestone(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === resolvingMilestone.id}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {busyId === resolvingMilestone.id && (
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                )}
                Confirm Decision
              </button>
            </div>
            </form>
          </dialog>
        </div>
      )}
    </div>
  );
};
