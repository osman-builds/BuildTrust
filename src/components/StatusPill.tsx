import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Hammer,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import type { MilestoneStatus, RiskLevel, UserRole, VariationOrderStatus } from '../types';

export const MilestoneStatusPill: React.FC<{ status: MilestoneStatus }> = ({ status }) => {
  const configs: Record<
    MilestoneStatus,
    { label: string; classes: string; icon: React.ReactNode }
  > = {
    draft: {
      label: 'Awaiting Funding',
      classes: 'bg-slate-100 text-slate-700 ring-slate-200',
      icon: <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />,
    },
    funded: {
      label: 'Escrow Funded',
      classes: 'bg-sky-50 text-sky-800 ring-sky-200',
      icon: <Wallet className="h-3.5 w-3.5" strokeWidth={1.75} />,
    },
    in_progress: {
      label: 'Work In Progress',
      classes: 'bg-indigo-50 text-indigo-800 ring-indigo-200',
      icon: <Hammer className="h-3.5 w-3.5" strokeWidth={1.75} />,
    },
    submitted: {
      label: 'Pending Approval',
      classes: 'bg-amber-50 text-amber-800 ring-amber-200',
      icon: <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} />,
    },
    disputed: {
      label: 'Disputed (Arbitration)',
      classes: 'bg-red-50 text-red-800 ring-red-200',
      icon: <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.75} />,
    },
    released: {
      label: 'Escrow Released',
      classes: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
      icon: <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />,
    },
  };

  const cfg = configs[status] ?? configs.draft;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${cfg.classes}`}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
};

export const RolePill: React.FC<{ role: UserRole; dark?: boolean }> = ({ role, dark = false }) => {
  const map: Record<UserRole, { label: string; light: string; dark: string }> = {
    client: {
      label: 'Client / Property Owner',
      light: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
      dark: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
    },
    contractor: {
      label: 'Contractor / Builder',
      light: 'bg-sky-50 text-sky-800 ring-sky-200',
      dark: 'bg-sky-500/15 text-sky-300 ring-sky-500/30',
    },
    mediator: {
      label: 'Chartered QS Mediator',
      light: 'bg-amber-50 text-amber-800 ring-amber-200',
      dark: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
    },
  };
  const cfg = map[role] ?? map.client;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
        dark ? cfg.dark : cfg.light
      }`}
    >
      {role === 'mediator' && <Scale className="h-3 w-3" strokeWidth={1.75} />}
      {cfg.label}
    </span>
  );
};

export const RiskLevelPill: React.FC<{ level: RiskLevel }> = ({ level }) => {
  const styles: Record<RiskLevel, { label: string; cls: string; icon: React.ReactNode }> = {
    low: {
      label: 'LOW RISK',
      cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
      icon: <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />,
    },
    medium: {
      label: 'MEDIUM RISK',
      cls: 'bg-amber-50 text-amber-800 ring-amber-200',
      icon: <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} />,
    },
    high: {
      label: 'HIGH RISK',
      cls: 'bg-red-50 text-red-800 ring-red-200',
      icon: <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.75} />,
    },
  };
  const cfg = styles[level] ?? styles.medium;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide ring-1 ring-inset ${cfg.cls}`}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
};

export const VoStatusPill: React.FC<{ status: VariationOrderStatus }> = ({ status }) => {
  const map: Record<VariationOrderStatus, { label: string; cls: string }> = {
    pending_ai: { label: 'AI Reviewing', cls: 'bg-indigo-50 text-indigo-800 ring-indigo-200' },
    awaiting_client: {
      label: 'Awaiting Client Decision',
      cls: 'bg-amber-50 text-amber-800 ring-amber-200',
    },
    approved: { label: 'Approved by Client', cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
    rejected: { label: 'Rejected by Client', cls: 'bg-red-50 text-red-800 ring-red-200' },
  };
  const cfg = map[status] ?? map.awaiting_client;
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
};
