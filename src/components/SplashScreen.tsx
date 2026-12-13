import React, { useState } from 'react';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Globe2,
  ShieldCheck,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { GlobalProjectMap } from './GlobalProjectMap';
import { GLOBAL_SITE_MILESTONES, GLOBAL_STAKEHOLDERS } from '../data/globalShowcase';
import { usePreferences } from '../lib/preferences';
import type { UserRole } from '../types';

interface SplashScreenProps {
  onEnter: () => void;
  onDemoLogin?: (role: UserRole, hubId?: string) => Promise<void>;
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

export const SplashScreen: React.FC<SplashScreenProps> = ({ onEnter, onDemoLogin }) => {
  const { prefs } = usePreferences();
  const [tilt, setTilt] = useState({ rx: 4, ry: -6 });
  const isDark = prefs.theme === 'dark';

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefs.reduceMotion) return;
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

  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#F8FAFC] text-slate-900 flex flex-col justify-between transition-colors">
      {/* Subtle Architectural Ambient Glow */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(16,185,129,0.10),transparent_50%),radial-gradient(ellipse_at_bottom_left,rgba(15,23,42,0.05),transparent_55%)]"
        aria-hidden="true"
      />

      {/* Minimal Editorial Header */}
      <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-6 sm:px-8">
        <BrandLogo variant={isDark ? 'light' : 'dark'} />
        <button
          type="button"
          onClick={onEnter}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#0F172A] px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800"
        >
          Sign In
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      </header>

      {/* Main Split Editorial & 3D Architectural Stage */}
      <main className="relative z-10 mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-12 px-5 py-6 sm:px-8 lg:grid-cols-12 lg:py-10">
        {/* Left: Client Property Value Proposition */}
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" strokeWidth={1.75} />
            Property Renovation Escrow
          </div>

          <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl xl:text-[3.4rem] xl:leading-[1.08]">
            Renovate your property with complete{' '}
            <span className="text-emerald-600">peace of mind</span>.
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-slate-600">
            Track real site progress, review scope changes with clarity, and release milestone funds
            only when each stage is completed to standard.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onEnter}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#0F172A] px-7 py-3 text-sm font-semibold text-white shadow-lg shadow-slate-900/15 transition hover:bg-slate-800"
            >
              Enter Platform
              <ArrowRight className="h-4 w-4 text-emerald-400" strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={onEnter}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50"
            >
              Sign In to Your Property
            </button>
          </div>
        </div>

        {/* Right: Interactive Pure-CSS 3D Layered Property Showcase */}
        <div
          className="bt-stage-3d lg:col-span-6 flex items-center justify-center py-6"
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
        >
          <div
            className={`bt-preserve-3d relative w-full max-w-lg transition-transform duration-300 ease-out ${
              prefs.reduceMotion ? '' : 'bt-animate-float'
            }`}
            style={{
              transform: prefs.reduceMotion
                ? 'none'
                : `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
            }}
          >
            {/* Subtle 3D Architectural Orbital Rings */}
            <div
              className="bt-orbit-ring pointer-events-none absolute -inset-6 rounded-full border border-emerald-500/20"
              aria-hidden="true"
            />
            <div
              className="bt-orbit-ring-rev pointer-events-none absolute -inset-12 rounded-full border border-dashed border-slate-400/20"
              aria-hidden="true"
            />

            {/* Main 3D Property Hero Card — Full-Brightness Photography */}
            <div
              className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xl shadow-slate-900/15"
              style={{ transform: 'translateZ(26px)' }}
            >
              <div className="relative h-72 sm:h-80 w-full overflow-hidden">
                <img
                  src="/images/hero-renovation.jpg"
                  alt="Renovated luxury kitchen and open-plan living room"
                  className="h-full w-full object-cover"
                />
                {/* Clean Editorial Bottom-Only Scrim */}
                <div
                  className="absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-slate-950/80 via-slate-950/30 to-transparent"
                  aria-hidden="true"
                />

                {/* Top Floating Status Pill */}
                <div
                  className="absolute top-4 left-4 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-md backdrop-blur-md"
                  style={{ transform: 'translateZ(18px)' }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2} />
                  Stage 3 Completed • Ready for Review
                </div>

                {/* Bottom Property Summary */}
                <div className="absolute inset-x-5 bottom-4 flex items-end justify-between gap-3 text-white">
                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wider text-emerald-300">
                      Protected Renovation
                    </div>
                    <div className="text-base font-bold leading-snug">
                      Modern Residence Kitchen &amp; Living
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-[10px] uppercase tracking-wider text-slate-200">
                      Escrow Budget
                    </div>
                    <div className="tabular-nums text-lg font-bold text-white">€45,000.00</div>
                  </div>
                </div>
              </div>

              {/* Crisp Bottom Milestone Progress Strip */}
              <div className="grid grid-cols-3 divide-x divide-slate-100 bg-white px-4 py-3.5 text-center">
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Milestones</div>
                  <div className="mt-0.5 text-xs font-bold text-slate-900 tabular-nums">
                    4 Stages
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Site Updates</div>
                  <div className="mt-0.5 text-xs font-bold text-emerald-700">Photo Verified</div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Scope Changes</div>
                  <div className="mt-0.5 text-xs font-bold text-slate-900">Client Controlled</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Client-Focused Value Pillars + Trusted Across Global Cities Strip */}
      <footer className="relative z-10 mx-auto w-full max-w-7xl px-5 pb-10 pt-4 sm:px-8 space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
        {onDemoLogin && <GlobalProjectMap onSelectRole={onDemoLogin} />}

        {/* Sleek Compact "Trusted Across Global Cities" Avatar Stack & Site Preview Strip */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Trusted Across Global Cities
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Zurich • London • Paris • Milan • Shanghai • Dubai • Singapore • Nairobi • Toronto
              </p>
            </div>
            <div className="flex items-center">
              <div className="flex -space-x-2.5 overflow-hidden">
                {GLOBAL_STAKEHOLDERS.slice(0, 12).map((person) => (
                  <img
                    key={person.id}
                    src={person.avatarUrl}
                    alt={`${person.name} — ${person.city}`}
                    loading="lazy"
                    className="inline-block h-8 w-8 rounded-full object-cover ring-2 ring-white"
                  />
                ))}
              </div>
              <span className="ml-3 text-xs font-semibold text-slate-700 tabular-nums">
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
