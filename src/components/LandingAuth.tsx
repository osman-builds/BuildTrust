import React, { useState } from 'react';
import {
  ArrowRight,
  Camera,
  ClipboardCheck,
  Eye,
  EyeOff,
  Globe2,
  KeyRound,
  Mail,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { GLOBAL_HUB_PROJECTS } from './GlobalProjectMap';
import type { UserRole } from '../types';

interface LandingAuthProps {
  onLogin: (email: string, password: string) => Promise<void>;
  onDemoLogin: (role: UserRole, hubId?: string) => Promise<void>;
  onRegister: (params: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
  }) => Promise<void>;
  onBackToSplash?: () => void;
}

const ROLE_PILL_STYLE: Record<UserRole, { label: string; pillClass: string }> = {
  client: { label: 'Client', pillClass: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  contractor: { label: 'Contractor', pillClass: 'bg-sky-50 text-sky-700 ring-sky-200' },
  mediator: { label: 'Mediator', pillClass: 'bg-amber-50 text-amber-700 ring-amber-200' },
};

const CLIENT_HIGHLIGHTS = [
  {
    icon: ShieldCheck,
    label: 'Protected Milestone Payments',
  },
  {
    icon: Camera,
    label: 'Real-Time Site Progress',
  },
  {
    icon: ClipboardCheck,
    label: 'Clear Scope & Cost Control',
  },
  {
    icon: Globe2,
    label: 'Global Multi-Currency Settlement',
  },
];

export const LandingAuth: React.FC<LandingAuthProps> = ({
  onLogin,
  onDemoLogin,
  onRegister,
  onBackToSplash,
}) => {
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('client');
  const [selectedHubId, setSelectedHubId] = useState<string>('zurich');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedHub =
    GLOBAL_HUB_PROJECTS.find((h) => h.id === selectedHubId) ?? GLOBAL_HUB_PROJECTS[0];

  const switchMode = (nextMode: 'signin' | 'register') => {
    setMode(nextMode);
    setError(null);
    setEmail('');
    setPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading('form');
    try {
      if (mode === 'signin') {
        await onLogin(email.trim(), password);
      } else {
        await onRegister({
          name: name.trim(),
          email: email.trim(),
          password,
          role,
        });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to sign in. Please check your details.'
      );
    } finally {
      setLoading(null);
    }
  };

  const handleQuickPreview = async (personaRole: UserRole, hubId: string) => {
    setError(null);
    const key = `${hubId}-${personaRole}`;
    setLoading(key);
    try {
      await onDemoLogin(personaRole, hubId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Quick preview sign-in failed.');
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="min-h-dvh bg-[#F8FAFC] lg:grid lg:grid-cols-12">
      {/* Left Split-Screen Architectural Photography Showcase */}
      <div className="relative flex min-h-[380px] flex-col justify-between overflow-hidden bg-slate-900 px-6 py-7 text-white sm:px-10 lg:col-span-7 lg:min-h-dvh lg:px-12 lg:py-10">
        {/* Bright, Crisp Full-Bleed Architectural Photo */}
        <img
          src="/images/hero-renovation.jpg"
          alt="Renovated luxury kitchen and open-plan living room"
          className="absolute inset-0 h-full w-full object-cover"
        />
        {/* Clean Editorial Top-Edge & Bottom-Only Gradient Scrim (photo shines clearly in center) */}
        <div
          className="absolute inset-0 bg-gradient-to-b from-slate-950/45 via-transparent to-slate-950/90"
          aria-hidden="true"
        />

        {/* Top Brand Row */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="inline-flex items-center gap-3 rounded-2xl bg-slate-950/45 px-3.5 py-2 ring-1 ring-white/15 backdrop-blur-md">
            <BrandLogo variant="light" />
          </div>
          {onBackToSplash && (
            <button
              type="button"
              onClick={onBackToSplash}
              className="rounded-full bg-slate-950/45 px-3.5 py-1.5 text-xs font-medium text-white ring-1 ring-white/20 backdrop-blur-md transition hover:bg-slate-950/65"
            >
              Overview
            </button>
          )}
        </div>

        {/* Bottom Editorial Property & Outcome Overlay */}
        <div className="relative z-10 mt-auto pt-24 max-w-2xl">
          <h1 className="text-3xl font-bold tracking-tight text-white drop-shadow-xs sm:text-4xl xl:text-[2.75rem] xl:leading-[1.12]">
            Protect your property investment at every milestone.
          </h1>

          <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-100/95 sm:text-base">
            Track real site progress, review scope changes with clarity, and release milestone funds
            only when each stage is completed to standard.
          </p>

          {/* 4 Clean Client Outcome Highlights */}
          <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {CLIENT_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="flex items-center gap-2.5 rounded-xl bg-slate-950/55 px-3.5 py-2.5 ring-1 ring-white/15 backdrop-blur-md"
                >
                  <Icon className="h-4 w-4 text-emerald-400 shrink-0" strokeWidth={1.75} />
                  <span className="text-xs font-semibold text-white">{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right High-Craft Sign In / Create Account Column */}
      <div className="flex flex-col justify-center bg-[#F8FAFC] px-5 py-10 sm:px-10 lg:col-span-5 lg:px-12 xl:px-16">
        <div className="mx-auto w-full max-w-[440px] space-y-6">
          {/* Primary Sign-In / Create Account Card */}
          <div className="rounded-3xl border border-slate-200/90 bg-white p-7 shadow-sm">
            <div className="mb-5">
              <h2 className="text-xl font-bold tracking-tight text-slate-900">
                {mode === 'signin' ? 'Welcome back' : 'Create your account'}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {mode === 'signin'
                  ? 'Sign in to view your renovation milestones, site photos, and payments.'
                  : 'Set up your property workspace to manage milestones and budgets with clarity.'}
              </p>
            </div>

            <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className={`min-h-[38px] rounded-lg py-2 text-xs font-semibold transition ${
                  mode === 'signin'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`min-h-[38px] rounded-lg py-2 text-xs font-semibold transition ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Create Account
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === 'register' && (
                <>
                  <div>
                    <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-700">
                      Full Name
                    </label>
                    <div className="relative mt-1.5">
                      <UserIcon
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                        strokeWidth={1.75}
                      />
                      <input
                        id="auth-name"
                        type="text"
                        required
                        minLength={2}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Alex Morgan"
                        className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="auth-role" className="block text-xs font-semibold text-slate-700">
                      I am joining as
                    </label>
                    <select
                      id="auth-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                    >
                      <option value="client">Property Owner / Client</option>
                      <option value="contractor">Contractor / Builder</option>
                    </select>
                  </div>
                </>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700">
                  Email Address
                </label>
                <div className="relative mt-1.5">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    strokeWidth={1.75}
                  />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <div className="relative mt-1.5">
                  <KeyRound
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    strokeWidth={1.75}
                  />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter password'}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-11 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                    ) : (
                      <Eye className="h-4 w-4" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading !== null}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
              >
                {loading === 'form' ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                ) : (
                  <ArrowRight className="h-4 w-4 text-emerald-400" strokeWidth={2} />
                )}
                {mode === 'signin' ? 'Sign In' : 'Create Account'}
              </button>
            </form>

            <p className="mt-4 text-center text-[11px] text-slate-500">
              Private &amp; confidential client portal.
            </p>
          </div>

          {/* Global Hub Quick Preview — Pick Any City & Person In Charge */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2.5">
              <div>
                <h3 className="text-xs font-bold text-slate-900">Global Hub Preview</h3>
                <p className="text-[11px] text-slate-500">
                  Choose any city hub and open as its Client, Contractor, or Mediator
                </p>
              </div>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                {selectedHub.currency}
              </span>
            </div>

            <div className="mb-3 flex flex-wrap gap-1">
              {GLOBAL_HUB_PROJECTS.map((hub) => {
                const active = hub.id === selectedHub.id;
                return (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => setSelectedHubId(hub.id)}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                      active
                        ? 'border-emerald-500 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-emerald-500/50 hover:text-slate-900'
                    }`}
                  >
                    {hub.city}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2">
              {selectedHub.peopleInCharge.map((persona) => {
                const key = `${selectedHub.id}-${persona.role}`;
                const isBusy = loading === key;
                const pill = ROLE_PILL_STYLE[persona.role];
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={loading !== null}
                    onClick={() => handleQuickPreview(persona.role, selectedHub.id)}
                    className="group flex w-full items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-left transition hover:border-emerald-300 hover:bg-emerald-50/40 disabled:opacity-60"
                  >
                    <img
                      src={persona.avatarUrl}
                      alt={persona.name}
                      className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-white shadow-xs"
                    />
                    <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-slate-900">
                        {persona.name}
                      </span>
                      <span
                        className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${pill.pillClass}`}
                      >
                        {pill.label}
                      </span>
                    </div>
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200 transition group-hover:bg-emerald-600 group-hover:text-white group-hover:ring-emerald-600">
                      {isBusy ? (
                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                      ) : (
                        <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
