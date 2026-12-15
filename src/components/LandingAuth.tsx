import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  ClipboardCheck,
  Globe2,
  Loader2,
  Play,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { GLOBAL_HUB_PROJECTS } from './GlobalProjectMap';
import { formatMoney } from '../lib/format';
import type { UserRole } from '../types';

interface LandingAuthProps {
  onDemoLogin: (role: UserRole, hubId?: string) => Promise<void>;
  onBackToSplash?: () => void;
}

const ROLE_PILL_STYLE: Record<UserRole, { label: string; hint: string; pillClass: string }> = {
  client: {
    label: 'Property Owner',
    hint: 'Fund milestones, review scope changes & release escrow',
    pillClass: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  contractor: {
    label: 'Lead Contractor',
    hint: 'Upload offline site photos, submit stages & change requests',
    pillClass: 'bg-sky-50 text-sky-700 ring-sky-200',
  },
  mediator: {
    label: 'Independent Mediator',
    hint: 'Inspect full compliance logs & arbitrate disputed milestones',
    pillClass: 'bg-amber-50 text-amber-700 ring-amber-200',
  },
};

const CLIENT_HIGHLIGHTS = [
  { icon: ShieldCheck, label: 'Protected Milestone Payments' },
  { icon: Camera, label: 'Real-Time Site Progress' },
  { icon: ClipboardCheck, label: 'Clear Scope & Cost Control' },
  { icon: Globe2, label: 'Global Multi-Currency Settlement' },
];

/**
 * Frictionless Portfolio Demo Hub & Role Chooser — zero email/password login wall.
 * Visitors pick any of the 9 global city hubs and enter directly as Owner, Contractor, or Mediator.
 */
export const LandingAuth: React.FC<LandingAuthProps> = ({ onDemoLogin, onBackToSplash }) => {
  const [selectedHubId, setSelectedHubId] = useState<string>('zurich');
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedHub =
    GLOBAL_HUB_PROJECTS.find((h) => h.id === selectedHubId) ?? GLOBAL_HUB_PROJECTS[0];

  const handleQuickPreview = async (personaRole: UserRole, hubId: string) => {
    setError(null);
    const key = `${hubId}-${personaRole}`;
    setLoadingKey(key);
    try {
      await onDemoLogin(personaRole, hubId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to launch interactive preview.');
    } finally {
      setLoadingKey(null);
    }
  };

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-clip bg-[#F8FAFC] lg:grid lg:grid-cols-12">
      {/* Left Split-Screen Architectural Photography Showcase */}
      <div className="relative flex min-h-[300px] sm:min-h-[360px] flex-col justify-between overflow-hidden bg-slate-900 px-4 py-5 text-white sm:px-10 sm:py-7 lg:col-span-6 lg:min-h-dvh lg:px-12 lg:py-10">
        <img
          src={selectedHub.imageUrl || '/images/hero-renovation.jpg'}
          alt={`${selectedHub.city} — ${selectedHub.projectTitle}`}
          width={1200}
          height={800}
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover transition-opacity duration-300"
        />
        <div
          className="absolute inset-0 bg-gradient-to-b from-slate-950/60 via-slate-950/25 to-slate-950/92"
          aria-hidden="true"
        />

        {/* Top Brand Row */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="inline-flex min-w-0 items-center gap-3 rounded-2xl bg-slate-950/50 px-3 py-1.5 sm:px-3.5 sm:py-2 ring-1 ring-white/15 backdrop-blur-md">
            <BrandLogo variant="light" />
          </div>
          {onBackToSplash && (
            <button
              type="button"
              onClick={onBackToSplash}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-slate-950/50 px-3.5 py-2 text-xs font-medium text-white ring-1 ring-white/20 backdrop-blur-md transition hover:bg-slate-950/75"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
              Overview
            </button>
          )}
        </div>

        {/* Bottom Editorial Property & Outcome Overlay */}
        <div className="relative z-10 mt-auto pt-12 sm:pt-20 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-400/30 backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2} />
            Zero Sign-Up Interactive Portfolio Demo
          </div>

          <h1 className="mt-3 text-2xl font-bold tracking-tight text-white drop-shadow-xs sm:text-4xl xl:text-[2.6rem] xl:leading-[1.12]">
            Explore any global hub in one click.
          </h1>

          <p className="mt-2.5 max-w-xl text-xs sm:text-base leading-relaxed text-slate-100/95">
            Switch effortlessly between Property Owner, Lead Contractor, and Independent Mediator to
            experience live escrow funding, site photo proofs, and automated scope reviews.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-2.5">
            {CLIENT_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="flex items-center gap-2.5 rounded-xl bg-slate-950/60 px-3 py-2 ring-1 ring-white/15 backdrop-blur-md"
                >
                  <Icon className="h-4 w-4 text-emerald-400 shrink-0" strokeWidth={1.75} />
                  <span className="text-xs font-semibold text-white">{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right Click-Through Hub & Role Chooser (No Login Form!) */}
      <div className="flex flex-col justify-center bg-[#F8FAFC] px-4 py-6 sm:px-10 sm:py-10 lg:col-span-6 lg:px-12 xl:px-16">
        <div className="mx-auto w-full max-w-lg space-y-5">
          <div className="rounded-2xl sm:rounded-3xl border border-slate-200/90 bg-white p-4 sm:p-7 shadow-sm space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                  Choose a Global City &amp; Role
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  No password or registration needed — jump directly into a live project workspace.
                </p>
              </div>
              <span className="shrink-0 rounded-lg bg-emerald-50 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-700">
                {selectedHub.currency}
              </span>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
              >
                {error}
              </div>
            )}

            {/* City Hub Selector — crisp single-row scroll on mobile, wrapped pills on sm+ */}
            <div
              className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
              role="tablist"
              aria-label="Choose city hub"
            >
              {GLOBAL_HUB_PROJECTS.map((hub) => {
                const active = hub.id === selectedHub.id;
                return (
                  <button
                    key={hub.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedHubId(hub.id)}
                    className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-emerald-500 bg-emerald-600 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-emerald-500/50 hover:text-slate-900'
                    }`}
                  >
                    {hub.city}
                  </button>
                );
              })}
            </div>

            {/* Active Hub Summary Strip */}
            <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
              <img
                src={selectedHub.imageUrl}
                alt={selectedHub.projectTitle}
                width={64}
                height={48}
                className="h-12 w-16 shrink-0 rounded-lg object-cover border border-slate-200/80"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-bold text-slate-900">
                  {selectedHub.projectTitle}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                  <span className="font-mono font-semibold text-emerald-700">
                    {selectedHub.code}
                  </span>
                  <span aria-hidden="true">•</span>
                  <span className="font-semibold text-slate-800 tabular-nums">
                    {formatMoney(selectedHub.budgetCents, selectedHub.currency)}
                  </span>
                  <span aria-hidden="true">•</span>
                  <span>{selectedHub.stage}</span>
                </div>
              </div>
            </div>

            {/* 3 Role Launch Cards */}
            <div className="space-y-2.5">
              {selectedHub.peopleInCharge.map((persona) => {
                const key = `${selectedHub.id}-${persona.role}`;
                const isBusy = loadingKey === key;
                const pill = ROLE_PILL_STYLE[persona.role];
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={loadingKey !== null}
                    onClick={() => handleQuickPreview(persona.role, selectedHub.id)}
                    className="group flex min-h-[64px] w-full items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-left transition hover:border-emerald-400 hover:bg-emerald-50/40 disabled:opacity-60"
                  >
                    <img
                      src={persona.avatarUrl}
                      alt={persona.name}
                      width={40}
                      height={40}
                      className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-white shadow-xs"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs sm:text-sm font-semibold text-slate-900">
                          {persona.name}
                        </span>
                        <span
                          className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${pill.pillClass}`}
                        >
                          {pill.label}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">{pill.hint}</p>
                    </div>
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200 transition group-hover:bg-emerald-600 group-hover:text-white group-hover:ring-emerald-600">
                      {isBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ArrowRight className="h-4 w-4" strokeWidth={2} />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Instant Recommended Walkthrough Launch Button */}
            <button
              type="button"
              disabled={loadingKey !== null}
              onClick={() => handleQuickPreview('client', selectedHub.id)}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {loadingKey === `${selectedHub.id}-client` ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4 fill-current" strokeWidth={2} />
              )}
              Open {selectedHub.city} Demo Now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
