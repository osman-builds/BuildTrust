import React, { useEffect, useState } from 'react';
import { Building2, Plus, Sparkles, Trash2, X } from 'lucide-react';
import type { CreateProjectInput, ProjectSummary } from '../types';
import { api } from '../lib/api';
import {
  formatExactCurrency,
  majorToMinorUnits,
  SUPPORTED_CURRENCIES,
  type SupportedCurrency,
} from '../lib/format';

interface CreateProjectModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (project: ProjectSummary) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info' | 'warning', title: string, detail?: string) => void;
}

interface BoqDraftRow {
  id: string;
  item_code: string;
  category: string;
  description: string;
  quantity: string;
  unit: string;
  unit_price: string;
}

interface MilestoneDraftRow {
  id: string;
  title: string;
  description: string;
  amount: string;
  due_date: string;
}

let draftRowCounter = 10;
function nextDraftId(prefix: string): string {
  draftRowCounter += 1;
  return `${prefix}-${draftRowCounter}`;
}

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({
  open,
  onClose,
  onCreated,
  onNotify,
}) => {
  const [title, setTitle] = useState('');
  const [siteAddress, setSiteAddress] = useState('');
  const [currency, setCurrency] = useState<SupportedCurrency>('EUR');
  const [boqRows, setBoqRows] = useState<BoqDraftRow[]>([
    {
      id: 'boq-init-1',
      item_code: 'BOQ-01',
      category: 'Demolition & Prep',
      description: 'Tile hacking, floor protection sheets, and debris removal',
      quantity: '1',
      unit: 'lot',
      unit_price: '4500',
    },
  ]);
  const [milestoneRows, setMilestoneRows] = useState<MilestoneDraftRow[]>([
    {
      id: 'ms-init-1',
      title: 'Site Prep & Demolition Works',
      description: 'Initial hacking, protection sheets, and waste clearance',
      amount: '4500',
      due_date: '2026-06-15',
    },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const fillTemplate = () => {
    setError(null);
    setCurrency('EUR');
    setTitle('Modern Apartment Kitchen & Master Suite Remodel');
    setSiteAddress('Site Ref: Unit 14B, Central District');
    setBoqRows([
      {
        id: 'boq-tpl-1',
        item_code: 'BOQ-01',
        category: 'Demolition',
        description: 'Hack existing ceramic tiles, floor protection, and licensed haulage',
        quantity: '1',
        unit: 'lot',
        unit_price: '5000',
      },
      {
        id: 'boq-tpl-2',
        item_code: 'BOQ-02',
        category: 'Waterproofing & Plumbing',
        description: 'Certified waterproofing membrane + concealed PPR hot/cold piping',
        quantity: '1',
        unit: 'lot',
        unit_price: '8000',
      },
      {
        id: 'boq-tpl-3',
        item_code: 'BOQ-03',
        category: 'Joinery & Finishes',
        description: 'Quartz island countertop, oak cabinetry, and low-VOC handover paint',
        quantity: '1',
        unit: 'lot',
        unit_price: '12000',
      },
    ]);
    setMilestoneRows([
      {
        id: 'ms-tpl-1',
        title: 'Demolition & Site Protection',
        description: 'Wall/floor tile hacking with site protection verified',
        amount: '5000',
        due_date: '2026-06-15',
      },
      {
        id: 'ms-tpl-2',
        title: 'Waterproofing & Concealed Plumbing',
        description: '48-hour flood test and PPR pipe pressure check',
        amount: '8000',
        due_date: '2026-07-05',
      },
      {
        id: 'ms-tpl-3',
        title: 'Joinery Installation & Handover',
        description: 'Custom cabinetry install, final touch-up, and defect clearance',
        amount: '12000',
        due_date: '2026-07-30',
      },
    ]);
  };

  const totalMilestoneCents = milestoneRows.reduce((sum, r) => {
    const val = Number.parseFloat(r.amount);
    return sum + (Number.isFinite(val) && val > 0 ? majorToMinorUnits(val, currency) : 0);
  }, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (title.trim().length < 3 || siteAddress.trim().length < 5) {
      setError('Please enter a valid project title and site address.');
      return;
    }

    const boqItems = boqRows
      .filter((r) => r.item_code.trim() && r.description.trim())
      .map((r) => ({
        item_code: r.item_code.trim().toUpperCase(),
        category: r.category.trim() || 'General Works',
        description: r.description.trim(),
        quantity: Math.max(0.01, Number.parseFloat(r.quantity) || 1),
        unit: r.unit.trim() || 'lot',
        unit_price_cents: majorToMinorUnits(Number.parseFloat(r.unit_price) || 0, currency),
      }))
      .filter((i) => i.unit_price_cents > 0);

    const milestones = milestoneRows
      .filter((m) => m.title.trim())
      .map((m) => ({
        title: m.title.trim(),
        description: m.description.trim() || m.title.trim(),
        amount_cents: majorToMinorUnits(Number.parseFloat(m.amount) || 0, currency),
        due_date: m.due_date || null,
      }))
      .filter((m) => m.amount_cents > 0);

    if (milestones.length === 0) {
      setError(`Add at least one milestone with a positive ${currency} amount.`);
      return;
    }

    const payload: CreateProjectInput = {
      title: title.trim(),
      site_address: siteAddress.trim(),
      currency,
      boq_items: boqItems,
      milestones,
    };

    setSubmitting(true);
    try {
      const created = await api.createProject(payload);
      onNotify(
        'success',
        `Created Project ${created.code}`,
        'Your renovation scope, budget, and milestone payment schedule are ready.'
      );
      await onCreated(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create project.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4">
      <button
        type="button"
        aria-label="Close create project modal"
        onClick={onClose}
        className="fixed inset-0 cursor-default border-0 bg-slate-950/65 p-0 backdrop-blur-xs"
      />
      <dialog
        open
        aria-modal="true"
        aria-labelledby="create-project-title"
        className="relative z-10 m-0 flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border-0 bg-white p-0 text-left text-inherit shadow-2xl ring-1 ring-slate-900/10"
      >
        <div className="flex items-center justify-between bg-[#0F172A] px-5 py-4 text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-emerald-400" strokeWidth={1.75} />
            <div>
              <h2 id="create-project-title" className="text-sm font-bold">
                Create New Renovation Project
              </h2>
              <p className="text-[11px] text-slate-300">
                Set up your agreed scope, budget currency, and milestone schedule
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create project modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-4 sm:p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
            <span className="text-xs font-medium text-slate-700">
              Start faster with a sample residential renovation schedule.
            </span>
            <button
              type="button"
              onClick={fillTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
              Load Sample Schedule
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label htmlFor="new-proj-title" className="block text-xs font-semibold text-slate-700">
                Project Title
              </label>
              <input
                id="new-proj-title"
                type="text"
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Modern Residence Kitchen Remodel"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-emerald-500"
              />
            </div>
            <div className="sm:col-span-4">
              <label htmlFor="new-proj-addr" className="block text-xs font-semibold text-slate-700">
                Site Reference / Address
              </label>
              <input
                id="new-proj-addr"
                type="text"
                required
                minLength={5}
                value={siteAddress}
                onChange={(e) => setSiteAddress(e.target.value)}
                placeholder="e.g. Site Ref: Unit 14B, Central District"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-emerald-500"
              />
            </div>
            <div className="sm:col-span-3">
              <label
                htmlFor="new-proj-currency"
                className="block text-xs font-semibold text-slate-700"
              >
                Deal Currency (ISO-4217)
              </label>
              <select
                id="new-proj-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-emerald-500"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Starter BOQ Items */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 tabular-nums">
                Agreed Scope Items ({boqRows.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  setBoqRows((prev) => [
                    ...prev,
                    {
                      id: nextDraftId('boq'),
                      item_code: `BOQ-0${prev.length + 1}`,
                      category: 'Renovation Works',
                      description: '',
                      quantity: '1',
                      unit: 'lot',
                      unit_price: '3000',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                Add BOQ Row
              </button>
            </div>
            <div className="space-y-2">
              {boqRows.map((row, idx) => (
                <div
                  key={row.id}
                  className="grid grid-cols-12 gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-2.5"
                >
                  <input
                    aria-label={`BOQ code ${idx + 1}`}
                    value={row.item_code}
                    onChange={(e) =>
                      setBoqRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, item_code: e.target.value } : r))
                      )
                    }
                    placeholder="BOQ-01"
                    className="col-span-3 sm:col-span-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs"
                  />
                  <input
                    aria-label={`BOQ description ${idx + 1}`}
                    value={row.description}
                    onChange={(e) =>
                      setBoqRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r))
                      )
                    }
                    placeholder="Scope description"
                    className="col-span-9 sm:col-span-6 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                  />
                  <input
                    aria-label={`BOQ price ${currency} ${idx + 1}`}
                    type="number"
                    min="1"
                    step="0.01"
                    value={row.unit_price}
                    onChange={(e) =>
                      setBoqRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, unit_price: e.target.value } : r))
                      )
                    }
                    placeholder={currency}
                    className="col-span-9 sm:col-span-3 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs tabular-nums"
                  />
                  <button
                    type="button"
                    aria-label={`Remove BOQ row ${idx + 1}`}
                    onClick={() => setBoqRows((prev) => prev.filter((_, i) => i !== idx))}
                    className="col-span-3 sm:col-span-1 flex items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Starter Milestones */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 tabular-nums">
                Escrow Milestones ({milestoneRows.length}) — Total:{' '}
                <span className="text-emerald-700">
                  {formatExactCurrency(totalMilestoneCents, currency)}
                </span>
              </h3>
              <button
                type="button"
                onClick={() =>
                  setMilestoneRows((prev) => [
                    ...prev,
                    {
                      id: nextDraftId('ms'),
                      title: `Phase ${prev.length + 1} Works`,
                      description: 'Verified completion deliverable',
                      amount: '5000',
                      due_date: '2026-08-15',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                Add Milestone
              </button>
            </div>
            <div className="space-y-2">
              {milestoneRows.map((m, idx) => (
                <div
                  key={m.id}
                  className="grid grid-cols-12 gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-2.5"
                >
                  <input
                    aria-label={`Milestone title ${idx + 1}`}
                    value={m.title}
                    onChange={(e) =>
                      setMilestoneRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, title: e.target.value } : r))
                      )
                    }
                    placeholder="Milestone title"
                    className="col-span-12 sm:col-span-5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                  />
                  <input
                    aria-label={`Milestone amount ${currency} ${idx + 1}`}
                    type="number"
                    min="1"
                    step="0.01"
                    value={m.amount}
                    onChange={(e) =>
                      setMilestoneRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, amount: e.target.value } : r))
                      )
                    }
                    placeholder={`Amount (${currency})`}
                    className="col-span-5 sm:col-span-3 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs tabular-nums"
                  />
                  <input
                    aria-label={`Milestone due date ${idx + 1}`}
                    type="date"
                    value={m.due_date}
                    onChange={(e) =>
                      setMilestoneRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, due_date: e.target.value } : r))
                      )
                    }
                    className="col-span-5 sm:col-span-3 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs tabular-nums"
                  />
                  <button
                    type="button"
                    aria-label={`Remove milestone ${idx + 1}`}
                    disabled={milestoneRows.length <= 1}
                    onClick={() => setMilestoneRows((prev) => prev.filter((_, i) => i !== idx))}
                    className="col-span-2 sm:col-span-1 flex items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting && (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
              )}
              Create Escrow Project
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
};
