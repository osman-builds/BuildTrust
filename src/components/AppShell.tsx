import React, { useEffect, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ClipboardCheck,
  CloudOff,
  Download,
  ExternalLink,
  FileText,
  Globe2,
  Images,
  Landmark,
  LayoutDashboard,
  LogOut,
  Plus,
  RefreshCw,
  Users,
  WifiOff,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { RolePill } from './StatusPill';
import {
  defaultAvatarForRole,
  detectAutoLocalCurrency,
  SUPPORTED_CURRENCIES,
  type DisplayCurrencyPreference,
} from '../lib/format';
import { usePreferences } from '../lib/preferences';
import type { AppTab, ProjectSummary, User } from '../types';

interface AppShellProps {
  user: User;
  projects: ProjectSummary[];
  project: ProjectSummary | null;
  onSelectProject: (projectId: number) => void;
  onOpenCreateProject: () => void;
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  isOnline: boolean;
  simulatedOffline: boolean;
  onToggleSimulatedOffline: () => void;
  pendingSyncCount: number;
  isSyncing: boolean;
  onTriggerSync: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  onSwitchPersona: (email: string) => void;
  onLogout: () => void;
  onQuickCameraCapture: () => void;
  badges?: {
    milestonesAttention?: number;
    pendingVos?: number;
  };
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard },
  { id: 'milestones', label: 'Milestones', shortLabel: 'Milestones', icon: Landmark },
  { id: 'evidence', label: 'Site Photos', shortLabel: 'Photos', icon: Images },
  { id: 'scope-guard', label: 'Scope & Changes', shortLabel: 'Scope', icon: ClipboardCheck },
  { id: 'ledger', label: 'Statements', shortLabel: 'Statements', icon: FileText },
  { id: 'portfolio', label: 'Global Projects', shortLabel: 'Global', icon: Globe2 },
];

const QUICK_ROLES = [
  {
    name: 'Amina Hassan',
    role: 'Client',
    email: 'amina.hassan@buildtrust.io',
    avatar: '/images/avatar-client.jpg',
  },
  {
    name: 'Abdi Farah',
    role: 'Contractor',
    email: 'abdi.farah@buildtrust.io',
    avatar: '/images/avatar-contractor.jpg',
  },
  {
    name: 'Eng. David Ochieng, MRICS',
    role: 'Mediator',
    email: 'david.ochieng@buildtrust.io',
    avatar: '/images/avatar-mediator.jpg',
  },
];

export const AppShell: React.FC<AppShellProps> = ({
  user,
  projects,
  project,
  onSelectProject,
  onOpenCreateProject,
  activeTab,
  onSelectTab,
  isOnline,
  simulatedOffline,
  onToggleSimulatedOffline,
  pendingSyncCount,
  isSyncing,
  onTriggerSync,
  canInstallPwa,
  onInstallPwa,
  onSwitchPersona,
  onLogout,
  onQuickCameraCapture,
  badges,
  children,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const { prefs, updatePrefs } = usePreferences();
  const effectiveOnline = isOnline && !simulatedOffline;
  const userAvatar = user.avatar_url || defaultAvatarForRole(user.role);
  const isContractor = user.role === 'contractor';
  const autoLocalCode = detectAutoLocalCurrency();
  const isDark = prefs.theme === 'dark';

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  return (
    <div className="min-h-dvh bg-[#F8F9FA] text-slate-900 flex">
      {/* Desktop Clean Monochrome Sidebar (Mercury / Linear style) */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200/80 z-30">
        <div className="flex h-16 items-center px-5 border-b border-slate-100">
          <BrandLogo variant={isDark ? 'light' : 'dark'} />
        </div>

        {/* Active Project Selector + New Project */}
        <div className="mx-3.5 mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-500">
              {project ? project.code : 'Workspace'}
            </span>
            <button
              type="button"
              onClick={onOpenCreateProject}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-50"
            >
              <Plus className="h-3 w-3" strokeWidth={2} />
              New
            </button>
          </div>

          {projects.length > 1 ? (
            <div>
              <label htmlFor="sidebar-project-select" className="sr-only">
                Select active project
              </label>
              <select
                id="sidebar-project-select"
                value={project?.id ?? ''}
                onChange={(e) => onSelectProject(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 outline-none focus:border-emerald-500"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          ) : project ? (
            <div>
              <div className="line-clamp-2 text-xs font-semibold text-slate-900 leading-snug">
                {project.title}
              </div>
              <div className="mt-0.5 truncate text-[11px] text-slate-500">{project.site_address}</div>
            </div>
          ) : (
            <div className="text-[11px] text-slate-500">No project yet.</div>
          )}
        </div>

        {/* Primary Navigation */}
        <nav className="mt-4 flex-1 space-y-0.5 px-3 overflow-y-auto" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badgeVal =
              item.id === 'milestones'
                ? badges?.milestonesAttention
                : item.id === 'scope-guard'
                ? badges?.pendingVos
                : item.id === 'evidence' && pendingSyncCount > 0
                ? pendingSyncCount
                : undefined;

            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium transition ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 ${active ? 'text-emerald-400' : 'text-slate-400'}`}
                    strokeWidth={1.75}
                  />
                  {item.label}
                </span>
                {badgeVal !== undefined && badgeVal > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                      active
                        ? 'bg-white/15 text-white'
                        : item.id === 'evidence'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {badgeVal}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Quiet Sidebar Footer */}
        <div className="border-t border-slate-100 p-3.5">
          <div className="flex items-center gap-2.5">
            <img
              src={userAvatar}
              alt={user.name}
              className="h-8 w-8 rounded-full object-cover ring-1 ring-slate-200"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-slate-900">{user.name}</div>
              <div className="text-[11px] capitalize text-slate-500">{user.role}</div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 md:pl-64">
        {/* Whisper-Quiet Slim Top Header */}
        <header className="sticky top-0 z-20 flex h-15 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="md:hidden shrink-0">
              <BrandLogo compact variant={isDark ? 'light' : 'dark'} />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold text-slate-900 sm:text-[15px]">
                {NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'BuildTrust'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Only show offline / pending upload badge when offline or N > 0 */}
            {(!effectiveOnline || pendingSyncCount > 0) && (
              <button
                type="button"
                onClick={() => {
                  if (pendingSyncCount > 0 && effectiveOnline) {
                    onTriggerSync();
                  } else {
                    onSelectTab('evidence');
                  }
                }}
                aria-label={
                  pendingSyncCount > 0
                    ? `Ready to upload: ${pendingSyncCount} items saved on device`
                    : 'Offline mode active'
                }
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900 transition hover:bg-amber-100"
              >
                {isSyncing ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                ) : !effectiveOnline ? (
                  <WifiOff className="h-3.5 w-3.5" strokeWidth={1.75} />
                ) : (
                  <CloudOff className="h-3.5 w-3.5" strokeWidth={1.75} />
                )}
                <span className="tabular-nums whitespace-nowrap">
                  {pendingSyncCount > 0
                    ? `Ready to Upload (${pendingSyncCount})`
                    : 'Offline Mode'}
                </span>
              </button>
            )}

            {/* Compact Currency Display Preference */}
            <div className="hidden sm:flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-2.5 py-1.5 text-xs text-slate-700">
              <Globe2 className="h-3.5 w-3.5 text-slate-400 shrink-0" strokeWidth={1.75} />
              <label htmlFor="topbar-currency-select" className="sr-only">
                Display currency
              </label>
              <select
                id="topbar-currency-select"
                value={prefs.displayCurrency}
                onChange={(e) =>
                  updatePrefs({
                    displayCurrency: e.target.value as DisplayCurrencyPreference,
                  })
                }
                className="bg-transparent text-xs font-medium text-slate-800 outline-none cursor-pointer"
              >
                <option value="deal">Deal ({project?.currency || 'EUR'})</option>
                <option value="auto">Local ({autoLocalCode})</option>
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>
            </div>

            {canInstallPwa && (
              <button
                type="button"
                onClick={onInstallPwa}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                Install App
              </button>
            )}

            {/* Profile & Quick Switch Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label={`Account menu for ${user.name}`}
                className="flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-200/80 bg-white py-1 pl-1.5 pr-2.5 text-left transition hover:bg-slate-50"
              >
                <img
                  src={userAvatar}
                  alt={user.name}
                  className="h-7 w-7 rounded-full object-cover"
                />
                <span className="hidden lg:inline text-xs font-semibold text-slate-800">
                  {user.name}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
              </button>

              {menuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-68 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl ring-1 ring-slate-900/5 z-40"
                  >
                    <div className="px-2.5 py-2 border-b border-slate-100">
                      <div className="text-xs font-semibold text-slate-900">{user.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
                      <div className="mt-1.5">
                        <RolePill role={user.role} />
                      </div>
                    </div>

                    {/* Mobile Project Switcher & New Project */}
                    <div className="md:hidden px-2.5 py-2 border-b border-slate-100 space-y-2">
                      {projects.length > 1 && (
                        <div>
                          <label
                            htmlFor="mobile-project-select"
                            className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
                          >
                            Active Project
                          </label>
                          <select
                            id="mobile-project-select"
                            value={project?.id ?? ''}
                            onChange={(e) => {
                              setMenuOpen(false);
                              onSelectProject(Number(e.target.value));
                            }}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-900"
                          >
                            {projects.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.title}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onOpenCreateProject();
                        }}
                        className="flex w-full items-center gap-2 rounded-xl bg-emerald-50 px-2.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <Plus className="h-4 w-4" strokeWidth={1.75} />
                        New Renovation Project
                      </button>
                    </div>

                    <div className="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                      <Users className="h-3 w-3" strokeWidth={1.75} />
                      Switch Preview Role
                    </div>
                    <div className="space-y-0.5">
                      {QUICK_ROLES.map((r) => {
                        const isCurrent = user.email.toLowerCase() === r.email.toLowerCase();
                        return (
                          <button
                            key={r.email}
                            type="button"
                            role="menuitem"
                            disabled={isCurrent}
                            onClick={() => {
                              setMenuOpen(false);
                              onSwitchPersona(r.email);
                            }}
                            className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition ${
                              isCurrent
                                ? 'bg-emerald-50 text-emerald-800 font-semibold'
                                : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <img
                              src={r.avatar}
                              alt={r.name}
                              className="h-6 w-6 rounded-full object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="truncate">{r.name}</div>
                              <div className="text-[10px] text-slate-500">{r.role}</div>
                            </div>
                            {isCurrent && (
                              <span className="text-[10px] font-semibold text-emerald-700">
                                Active
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-2 border-t border-slate-100 pt-1.5 flex flex-col gap-0.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onToggleSimulatedOffline();
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                      >
                        <span className="flex items-center gap-2">
                          <WifiOff className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Offline Site Mode
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500">
                          {simulatedOffline ? 'On' : 'Off'}
                        </span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onSelectTab('portfolio');
                        }}
                        className="flex md:hidden w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Globe2 className="h-3.5 w-3.5 text-emerald-600" strokeWidth={1.75} />
                        Global Projects
                      </button>
                      {canInstallPwa && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            onInstallPwa();
                          }}
                          className="flex sm:hidden w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                        >
                          <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Install App
                        </button>
                      )}
                      <a
                        href="/docs/api"
                        target="_blank"
                        rel="noopener noreferrer"
                        role="menuitem"
                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <span>Developer API</span>
                        <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </a>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onLogout();
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Sign Out
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Main Scrollable Content */}
        <main className="flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 md:pb-10 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (< 768px) */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 border-t border-slate-200/90 bg-white/95 backdrop-blur-md md:hidden pb-safe"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-5 items-end px-1 pt-1">
          {[NAV_ITEMS[0], NAV_ITEMS[1]].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-semibold ${
                  active ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={1.75} />
                {item.shortLabel}
              </button>
            );
          })}

          <div className="flex flex-col items-center -mt-3.5">
            <button
              type="button"
              aria-current={activeTab === 'evidence' ? 'page' : undefined}
              onClick={isContractor ? onQuickCameraCapture : () => onSelectTab('evidence')}
              className={`flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-md ring-4 ring-white active:scale-95 transition ${
                activeTab === 'evidence' ? 'bg-slate-900' : 'bg-emerald-600'
              }`}
              aria-label={isContractor ? 'Add site photo' : 'Open site photos'}
            >
              {isContractor ? (
                <Camera className="h-5 w-5" strokeWidth={1.9} />
              ) : (
                <Images className="h-5 w-5" strokeWidth={1.9} />
              )}
            </button>
            <span
              className={`mt-1 text-[10px] font-semibold ${
                activeTab === 'evidence' ? 'text-slate-900' : 'text-emerald-700'
              }`}
            >
              {pendingSyncCount > 0 ? `Upload (${pendingSyncCount})` : isContractor ? 'Add Photo' : 'Photos'}
            </span>
          </div>

          {[NAV_ITEMS[3], NAV_ITEMS[4]].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-semibold ${
                  active ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={1.75} />
                {item.shortLabel}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
