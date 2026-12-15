import React, { useState } from 'react';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Globe2,
  Hammer,
  Loader2,
  Play,
  Scale,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { GlobalProjectMap } from './GlobalProjectMap';
import { GLOBAL_SITE_MILESTONES, GLOBAL_STAKEHOLDERS } from '../data/globalShowcase';
import { usePreferences } from '../lib/preferences';
import type { UserRole } from '../types';

interface SplashScreenProps {
  onEnter: () => void;
  onDemoLogin: (role: UserRole, hubId?: string) => Promise<void>;
}

const CLIENT_PILLARS = [
  {
    icon: ShieldCheck,
    title: 'Protected Milestone Payments',
    detail:
      'Milestone funds stay protected and are released only when you approve completed work.',
  },
  {
    icon: Camera,
    title: 'Real-Time Site Progress',
    detail:
      'Follow dated, photo-documented updates from your property at every renovation stage.',
  },
  {
    icon: ClipboardCheck,
    title: 'Clear Scope & Cost Control',
    detail:
      'Review proposed extras alongside your agreed scope so there are no surprise charges.',
  },
  {
    icon: Globe2,
    title: 'Global Multi-Currency Settlement',
    detail:
      'Manage your renovation budget and close milestones in your preferred international currency.',
  },
];

const QUICK_ROLES: Array<{
  role: UserRole;
  label: string;
  sub: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { role: 'client', label: 'Owner', sub: 'Fund & release', icon: UserIcon },
  { role: 'contractor', label: 'Contractor', sub: 'Photos & changes', icon: Hammer },
  { role: 'mediator', label: 'Mediator', sub: 'Dispute review', icon: Scale },
];

export const SplashScreen: React.FC<SplashScreenProps> = ({ onEnter, onDemoLogin }) => {
  const { prefs } = usePreferences();
  const [tilt, setTilt] = useState({ rx: 4, ry: -6 });
  const [launchingKey, setLaunchingKey] = useState<string | null>(null);
  const isDark = prefs.theme === 'dark';

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefs.reduceMotion || window.innerWidth < 1024) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-y * 12).toFixed(2)),
      ry: Number((x * 14).toFixed(2)),
    });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 4, ry: -6 });
  };

  const handleInstantLaunch = async (role: UserRole, hubId = 'zurich', key?: string) => {
    const busyKey = key ?? `${hubId}-${role}`;
    setLaunchingKey(busyKey);
    try {
      await onDemoLogin(role, hubId);
    } finally {
      setLaunchingKey(null);
    }
  };

  return (
    <div className="relative min-h-dvh w-full max-w-full overflow-x-clip bg-[#F8FAFC] text-slate-900 flex flex-col justify-between transition-colors">
      {/* Subtle Architectural Ambient Glow */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(16,185,129,0.10),transparent_50%),radial-gradient(ellipse_at_bottom_left,rgba(15,23,42,0.05),transparent_55%)]"
        aria-hidden="true"
      />

      {/* Minimal Editorial Header — locked alignment on narrow mobile */}
      <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-8 sm:py-6">
        <div className="min-w-0">
          <BrandLogo variant={isDark ? 'light' : 'dark'} />
        </div>
        <button
          type="button"
          disabled={launchingKey !== null}
          onClick={() => void handleInstantLaunch('client', 'zurich', 'header')}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60 sm:px-5"
        >
          {launchingKey === 'header' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3.5 w-3.5 fill-current" strokeWidth={2} />
          )}
          <span>Launch Demo</span>
        </button>
      </header>

      {/* Main Split Editorial & Architectural Stage */}
      <main className="relative z-10 mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-8 px-4 py-4 sm:px-8 sm:py-6 lg:grid-cols-12 lg:gap-12 lg:py-10">
        {/* Left: Client Property Value Proposition & 1-Click Portfolio Demo Controls */}
        <div className="min-w-0 lg:col-span-6 space-y-5 sm:space-y-6">
          <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] sm:text-xs font-semibold text-emerald-800">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" strokeWidth={1.75} />
            <span className="truncate">Interactive Showcase • Property Renovation Escrow</span>
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl xl:text-[3.4rem] xl:leading-[1.08]">
            Renovate your property with complete{' '}
            <span className="text-emerald-600">peace of mind</span>.
          </h1>

          <p className="max-w-xl text-sm sm:text-base leading-relaxed text-slate-600">
            Explore the full live workflow with zero sign-up: track real site progress, review scope
            changes with automated checks, and release milestone funds across 9 global cities.
          </p>

          {/* Primary CTAs — clean full-width stack on mobile, inline on sm+ */}
          <div className="grid grid-cols-1 gap-2.5 pt-1 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
            <button
              type="button"
              disabled={launchingKey !== null}
              onClick={() => void handleInstantLaunch('client', 'zurich', 'hero-launch')}
              className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-950/20 transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {launchingKey === 'hero-launch' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4 fill-current" strokeWidth={2} />
              )}
              Start Interactive Demo
            </button>
            <button
              type="button"
              disabled={launchingKey !== null}
              onClick={onEnter}
              className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50 disabled:opacity-60"
            >
              Browse All 9 City Hubs
              <ArrowRight className="h-4 w-4 text-emerald-500" strokeWidth={2} />
            </button>
          </div>

          {/* 1-Click Role Quick-Jump Strip — equal 3-column grid so buttons never drift on small screens */}
          <div className="pt-1">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Instant 1-Click Role Preview (No Login Required)
            </div>
            <div className="grid grid-cols-3 gap-2">
              {QUICK_ROLES.map((item) => {
                const Icon = item.icon;
                const key = `quick-${item.role}`;
                const busy = launchingKey === key;
                return (
                  <button
                    key={item.role}
                    type="button"
                    disabled={launchingKey !== null}
                    onClick={() => void handleInstantLaunch(item.role, 'nairobi', key)}
                    className="flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl border border-slate-200/90 bg-white px-2 py-2 text-center transition hover:border-emerald-500/60 hover:bg-emerald-50/40 disabled:opacity-60 sm:flex-row sm:justify-start sm:gap-2.5 sm:px-3 sm:text-left"
                  >
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Icon className="h-3.5 w-3.5" strokeWidth={1.9} />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-slate-900">{item.label}</div>
                      <div className="hidden truncate text-[10px] text-slate-500 sm:block">
                        {item.sub}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Architectural Property Showcase (flat & locked on mobile, subtle 3D on desktop lg+) */}
        <div
          className="bt-stage-3d min-w-0 lg:col-span-6 flex items-center justify-center py-2 lg:py-6"
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
        >
          <div
            className={`bt-preserve-3d relative w-full max-w-lg transition-transform duration-300 ease-out ${
              prefs.reduceMotion ? '' : 'lg:bt-animate-float'
            }`}
            style={{
              transform: prefs.reduceMotion
                ? 'none'
                : `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
            }}
          >
            {/* Subtle 3D Architectural Orbital Rings — desktop only so mobile never clips or shifts */}
            <div
              className="hidden lg:block bt-orbit-ring pointer-events-none absolute -inset-6 rounded-full border border-emerald-500/20"
              aria-hidden="true"
            />
            <div
              className="hidden lg:block bt-orbit-ring-rev pointer-events-none absolute -inset-12 rounded-full border border-dashed border-slate-400/20"
              aria-hidden="true"
            />

            {/* Main Property Hero Card — Full-Brightness Photography */}
            <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-slate-200/80 bg-white shadow-2xl shadow-slate-900/15">
              <div className="relative h-60 sm:h-80 w-full overflow-hidden">
                <img
                  src="/images/hero-renovation.jpg"
                  alt="Renovated luxury kitchen and open-plan living room"
                  width={1200}
                  height={800}
                  fetchPriority="high"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
                {/* Clean Editorial Bottom-Only Scrim */}
                <div
                  className="absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent"
                  aria-hidden="true"
                />

                {/* Top Floating Status Pill — clamped so it never overflows on 320px */}
                <div className="absolute top-3 left-3 sm:top-4 sm:left-4 inline-flex max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 sm:px-3 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-slate-900 shadow-md backdrop-blur-md">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" strokeWidth={2} />
                  <span className="truncate">Stage 3 Completed • Ready for Review</span>
                </div>

                {/* Bottom Property Summary — stacks cleanly on very narrow phones */}
                <div className="absolute inset-x-3.5 bottom-3 sm:inset-x-5 sm:bottom-4 flex flex-col items-start justify-between gap-1.5 text-white sm:flex-row sm:items-end sm:gap-3">
                  <div className="min-w-0">
                    <div className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-emerald-300">
                      Protected Renovation
                    </div>
                    <div className="text-sm sm:text-base font-bold leading-snug">
                      Modern Residence Kitchen &amp; Living
                    </div>
                  </div>
                  <div className="shrink-0 sm:text-right">
                    <div className="text-[10px] uppercase tracking-wider text-slate-200">
                      Escrow Budget
                    </div>
                    <div className="tabular-nums text-base sm:text-lg font-bold text-white">
                      €45,000.00
                    </div>
                  </div>
                </div>
              </div>

              {/* Crisp Bottom Milestone Progress Strip */}
              <div className="grid grid-cols-3 divide-x divide-slate-100 bg-white px-2 py-3 sm:px-4 sm:py-3.5 text-center">
                <div className="px-1">
                  <div className="text-[10px] sm:text-[11px] font-medium text-slate-500">
                    Milestones
                  </div>
                  <div className="mt-0.5 text-[11px] sm:text-xs font-bold text-slate-900 tabular-nums">
                    4 Stages
                  </div>
                </div>
                <div className="px-1">
                  <div className="text-[10px] sm:text-[11px] font-medium text-slate-500">
                    Site Updates
                  </div>
                  <div className="mt-0.5 text-[11px] sm:text-xs font-bold text-emerald-700">
                    Photo Verified
                  </div>
                </div>
                <div className="px-1">
                  <div className="text-[10px] sm:text-[11px] font-medium text-slate-500">
                    Scope Changes
                  </div>
                  <div className="mt-0.5 text-[11px] sm:text-xs font-bold text-slate-900">
                    Client Controlled
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Client-Focused Value Pillars + Interactive Map + Global Cities Strip */}
      <footer className="relative z-10 mx-auto w-full max-w-7xl px-4 pb-10 pt-4 sm:px-8 space-y-5 sm:space-y-6">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
          {CLIENT_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                  </div>
                  <h2 className="text-xs font-bold text-slate-900">{pillar.title}</h2>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">{pillar.detail}</p>
              </div>
            );
          })}
        </div>

        {/* Interactive International Project Map — Click Any City Hub & Person In Charge */}
        <GlobalProjectMap onSelectRole={onDemoLogin} />

        {/* Sleek Compact "Trusted Across Global Cities" Avatar Stack & Site Preview Strip */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-xs space-y-4 overflow-hidden">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Trusted Across Global Cities
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Zurich • London • Paris • Milan • Shanghai • Dubai • Singapore • Nairobi • Toronto
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex -space-x-2 overflow-hidden">
                {GLOBAL_STAKEHOLDERS.slice(0, 12).map((person, idx) => (
                  <img
                    key={person.id}
                    src={person.avatarUrl}
                    alt={`${person.name} — ${person.city}`}
                    loading="lazy"
                    width={32}
                    height={32}
                    className={`h-8 w-8 rounded-full object-cover ring-2 ring-white ${
                      idx >= 8 ? 'hidden sm:inline-block' : 'inline-block'
                    }`}
                  />
                ))}
              </div>
              <span className="text-xs font-semibold text-slate-700 tabular-nums">
                +18 more active members
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {GLOBAL_SITE_MILESTONES.slice(0, 6).map((site) => (
              <div
                key={site.id}
                className="group relative aspect-4/3 overflow-hidden rounded-xl border border-slate-200/80 bg-slate-100"
              >
                <img
                  src={site.imageUrl}
                  alt={`${site.city} — ${site.stage}`}
                  loading="lazy"
                  width={320}
                  height={240}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent p-2">
                  <div className="truncate text-[10px] font-bold text-white">{site.city}</div>
                  <div className="truncate text-[9px] text-emerald-300">{site.stage}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
};
