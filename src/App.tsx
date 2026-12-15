import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Building2, Plus, Sparkles } from 'lucide-react';
import type {
  AppTab,
  OfflineEvidenceItem,
  ProjectDetailBundle,
  ProjectSummary,
  ToastMessage,
  User,
  UserRole,
} from './types';
import { api, ApiError, clearApiCache, setCsrfToken, setOnUnauthorized } from './lib/api';
import { listQueuedEvidence, syncPendingEvidence } from './lib/offlineQueue';
import { SplashScreen } from './components/SplashScreen';
import { AccessibilityFab } from './components/AccessibilityFab';
import { AppShell } from './components/AppShell';
import { OverviewTab } from './components/OverviewTab';
import { getHubIdByProjectCode } from './components/GlobalProjectMap';
import { ToastContainer } from './components/ToastContainer';

// Code-split heavy views and modals so initial landing/LCP bundle stays fast
const LandingAuth = lazy(() =>
  import('./components/LandingAuth').then((m) => ({ default: m.LandingAuth }))
);
const MilestonesTab = lazy(() =>
  import('./components/MilestonesTab').then((m) => ({ default: m.MilestonesTab }))
);
const EvidenceVaultTab = lazy(() =>
  import('./components/EvidenceVaultTab').then((m) => ({ default: m.EvidenceVaultTab }))
);
const ScopeGuardTab = lazy(() =>
  import('./components/ScopeGuardTab').then((m) => ({ default: m.ScopeGuardTab }))
);
const LedgerAuditTab = lazy(() =>
  import('./components/LedgerAuditTab').then((m) => ({ default: m.LedgerAuditTab }))
);
const GlobalPortfolioTab = lazy(() =>
  import('./components/GlobalPortfolioTab').then((m) => ({ default: m.GlobalPortfolioTab }))
);
const CreateProjectModal = lazy(() =>
  import('./components/CreateProjectModal').then((m) => ({ default: m.CreateProjectModal }))
);
const DevDiagnosticsPanel = lazy(() => import('./components/DevDiagnosticsPanel'));

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const WorkspaceSkeleton: React.FC = () => (
  <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading escrow workspace">
    <div className="h-52 rounded-2xl bg-slate-200/80" />
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <div className="h-32 rounded-2xl bg-slate-200/70" />
      <div className="h-32 rounded-2xl bg-slate-200/70" />
      <div className="h-32 rounded-2xl bg-slate-200/70" />
    </div>
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="h-72 rounded-2xl bg-slate-200/70 lg:col-span-7" />
      <div className="h-72 rounded-2xl bg-slate-200/70 lg:col-span-5" />
    </div>
  </div>
);

function parseInitialDevFlag(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('dev') === '1' || params.get('debug') === 'perf';
  } catch {
    return false;
  }
}

function parseInitialDemoLink(): { role: UserRole; hubId?: string } | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const rawRole = params.get('demo')?.toLowerCase();
    if (rawRole === 'client' || rawRole === 'contractor' || rawRole === 'mediator') {
      const hubId = params.get('hub')?.toLowerCase() || 'zurich';
      return { role: rawRole, hubId };
    }
  } catch {
    // ignore URL parse errors
  }
  return null;
}

export const App: React.FC = () => {
  const [bootstrapping, setBootstrapping] = useState(true);
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem('buildtrust_splash_seen') !== '1';
    } catch {
      return true;
    }
  });
  const [devDebugOpen, setDevDebugOpen] = useState<boolean>(parseInitialDevFlag);
  const [user, setUser] = useState<User | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [bundle, setBundle] = useState<ProjectDetailBundle | null>(null);
  const [loadingProject, setLoadingProject] = useState(false);
  const [projectError, setProjectError] = useState<string | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [evidenceFocusMilestoneId, setEvidenceFocusMilestoneId] = useState<number | null>(null);
  const [autoFocusCamera, setAutoFocusCamera] = useState(false);

  // Offline PWA & Queue state
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [queuedItems, setQueuedItems] = useState<OfflineEvidenceItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  // Installable PWA prompt
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const syncingRef = useRef(false);
  const userRef = useRef<User | null>(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  // Keyboard shortcut Shift+Alt+D toggles zero-exposure SEO & Performance diagnostics
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.shiftKey && e.altKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setDevDebugOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const notify = useCallback(
    (type: ToastMessage['type'], title: string, detail?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, detail }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshQueue = useCallback(async (targetUserId?: number) => {
    const uid = targetUserId ?? userRef.current?.id;
    if (!uid) {
      setQueuedItems([]);
      return;
    }
    const items = await listQueuedEvidence(uid);
    setQueuedItems(items);
  }, []);

  // Global 401 session-expiry recovery
  useEffect(() => {
    setOnUnauthorized(() => {
      setCsrfToken(null);
      setUser(null);
      setProjects([]);
      setBundle(null);
      setQueuedItems([]);
      setActiveTab('overview');
      setSimulatedOffline(false);
      setEvidenceFocusMilestoneId(null);
      setAutoFocusCamera(false);
      setCreateModalOpen(false);
      void clearApiCache();
      notify('warning', 'Demo Session Reset', 'Pick any city hub or role to reopen the workspace.');
    });
    return () => setOnUnauthorized(null);
  }, [notify]);

  const loadActiveProject = useCallback(async (preferredId?: number) => {
    setLoadingProject(true);
    setProjectError(null);
    try {
      const list = await api.listProjects();
      setProjects(list);
      if (list.length === 0) {
        setBundle(null);
        return;
      }
      const targetId =
        preferredId && list.some((p) => p.id === preferredId) ? preferredId : list[0].id;
      const detail = await api.getProjectBundle(targetId);
      setBundle(detail);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
        setProjects([]);
        setBundle(null);
      } else {
        setProjectError(
          err instanceof Error ? err.message : 'Unable to load project escrow workspace.'
        );
      }
    } finally {
      setLoadingProject(false);
    }
  }, []);

  // Bootstrap active session or deep-link (?demo=client&hub=zurich)
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const deepLink = parseInitialDemoLink();
        if (deepLink) {
          const session = await api.demoLogin(deepLink.role, deepLink.hubId);
          if (!active) return;
          setShowSplash(false);
          setUser(session.user);
          userRef.current = session.user;
          await Promise.all([
            refreshQueue(session.user.id),
            loadActiveProject(session.active_project_id),
          ]);
          return;
        }

        const session = await api.me();
        if (!active) return;
        if (session?.user) {
          setUser(session.user);
          userRef.current = session.user;
          await Promise.all([refreshQueue(session.user.id), loadActiveProject()]);
        }
      } catch {
        // Fresh visitor or offline
      } finally {
        if (active) setBootstrapping(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadActiveProject, refreshQueue]);

  // Listen for PWA beforeinstallprompt
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const triggerSync = useCallback(async () => {
    const activeUser = userRef.current;
    if (syncingRef.current || !activeUser) return;
    const current = await listQueuedEvidence(activeUser.id);
    if (current.length === 0) return;

    syncingRef.current = true;
    setIsSyncing(true);
    try {
      const result = await syncPendingEvidence(activeUser.id, async (item) => {
        await api.uploadEvidence({
          milestoneId: item.milestoneId,
          file: item.blob,
          fileName: item.fileName,
          gpsNote: item.gpsNote,
          capturedAt: item.capturedAt,
          idempotencyKey: item.idempotencyKey,
        });
      });
      if (result.abortedAuth) return;

      await refreshQueue(activeUser.id);
      if (result.syncedCount > 0) {
        notify(
          'success',
          `Uploaded ${result.syncedCount} Saved Photo${result.syncedCount === 1 ? '' : 's'}`,
          'Your offline site photos are now live in the project gallery.'
        );
        await loadActiveProject(bundle?.project.id);
      }
      if (result.failedCount > 0) {
        notify(
          'warning',
          `${result.failedCount} Queued Item(s) Need Attention`,
          result.errors[0]
        );
      }
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
    }
  }, [bundle?.project.id, loadActiveProject, notify, refreshQueue]);

  // Network online / offline listeners + automatic sync on reconnect
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (!simulatedOffline) {
        void triggerSync();
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      notify(
        'warning',
        'Offline Mode',
        'Photos taken now will be saved on your device and uploaded automatically.'
      );
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [notify, simulatedOffline, triggerSync]);

  const handleToggleSimulatedOffline = () => {
    const next = !simulatedOffline;
    setSimulatedOffline(next);
    if (!next && navigator.onLine) {
      notify('info', 'Back Online', 'Checking for saved site photos to upload…');
      setTimeout(() => void triggerSync(), 200);
    } else if (next) {
      notify(
        'warning',
        'Offline Site Mode Active',
        'Photos will be saved on this device until you reconnect.'
      );
    }
  };

  const handleInstallPwa = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      notify('success', 'BuildTrust Installed', 'Launch directly from your home screen or desktop.');
    }
    setDeferredPrompt(null);
  };

  const resetUserWorkspaceState = () => {
    setBundle(null);
    setProjects([]);
    setProjectError(null);
    setActiveTab('overview');
    setEvidenceFocusMilestoneId(null);
    setAutoFocusCamera(false);
    setSimulatedOffline(false);
    setQueuedItems([]);
    setCreateModalOpen(false);
  };

  const handleEnterFromSplash = () => {
    setShowSplash(false);
    try {
      window.sessionStorage.setItem('buildtrust_splash_seen', '1');
    } catch {
      // Ignore storage errors
    }
  };

  const handleBackToSplash = () => {
    setShowSplash(true);
    try {
      window.sessionStorage.removeItem('buildtrust_splash_seen');
    } catch {
      // Ignore storage errors
    }
  };

  const handleDemoLogin = async (role: UserRole, hubId?: string, projectId?: number) => {
    const session = await api.demoLogin(role, hubId, projectId);
    resetUserWorkspaceState();
    setShowSplash(false);
    setUser(session.user);
    userRef.current = session.user;
    await Promise.all([
      refreshQueue(session.user.id),
      loadActiveProject(session.active_project_id),
    ]);
    const hubLabel = (session.hub_id || hubId)?.toUpperCase();
    notify(
      'success',
      `Exploring as ${session.user.name}`,
      hubLabel ? `Opened ${hubLabel} project workspace` : `Viewing as ${session.user.role}`
    );
  };

  const handleSwitchRole = async (role: UserRole) => {
    try {
      const currentHubId = getHubIdByProjectCode(bundle?.project.code);
      await handleDemoLogin(role, currentHubId, bundle?.project.id);
    } catch (err) {
      notify(
        'error',
        'Role Switch Failed',
        err instanceof Error ? err.message : 'Unable to switch role.'
      );
    }
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
    userRef.current = null;
    resetUserWorkspaceState();
    notify('info', 'Returned to Hub Picker', 'Choose any global city or role to explore.');
  };

  const handleSelectProject = (projectId: number) => {
    setEvidenceFocusMilestoneId(null);
    void loadActiveProject(projectId);
  };

  const handleProjectCreated = async (created: ProjectSummary) => {
    setActiveTab('overview');
    await loadActiveProject(created.id);
  };

  const handleJumpToEvidence = (milestoneId: number) => {
    setEvidenceFocusMilestoneId(milestoneId);
    setActiveTab('evidence');
  };

  const handleQuickCameraCapture = () => {
    setActiveTab('evidence');
    setAutoFocusCamera(true);
  };

  // Keep browser document.title in sync with active workspace & project for tab UX and SPA indexing
  useEffect(() => {
    if (!user) {
      document.title = 'BuildTrust — Global Renovation Milestone Escrow & Site Progress Platform';
      return;
    }
    const tabTitleMap: Record<AppTab, string> = {
      overview: 'Overview',
      milestones: 'Milestones',
      evidence: 'Site Photos',
      'scope-guard': 'Scope & Changes',
      ledger: 'Statements',
      portfolio: 'Global Projects Map',
    };
    const tabLabel = tabTitleMap[activeTab] ?? 'Workspace';
    if (bundle?.project && activeTab !== 'portfolio') {
      document.title = `${bundle.project.title} · ${tabLabel} | BuildTrust`;
    } else {
      document.title = `${tabLabel} | BuildTrust`;
    }
  }, [user, activeTab, bundle?.project]);

  const devPanel = devDebugOpen ? (
    <Suspense fallback={null}>
      <DevDiagnosticsPanel onClose={() => setDevDebugOpen(false)} />
    </Suspense>
  ) : null;

  if (bootstrapping) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-[#0F172A] text-white gap-3">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
        <div className="text-xs font-semibold tracking-wider uppercase text-slate-300">
          Loading BuildTrust…
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        {showSplash ? (
          <SplashScreen onEnter={handleEnterFromSplash} onDemoLogin={handleDemoLogin} />
        ) : (
          <Suspense fallback={<WorkspaceSkeleton />}>
            <LandingAuth onDemoLogin={handleDemoLogin} onBackToSplash={handleBackToSplash} />
          </Suspense>
        )}
        <AccessibilityFab />
        {devPanel}
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const effectiveOnline = isOnline && !simulatedOffline;
  const effectiveRole: UserRole = bundle?.my_role ?? user.role;

  const milestonesAttention =
    bundle?.milestones.filter(
      (m) =>
        m.status === 'disputed' ||
        (effectiveRole === 'client' && (m.status === 'submitted' || m.status === 'draft')) ||
        (effectiveRole === 'contractor' && (m.status === 'funded' || m.status === 'in_progress'))
    ).length ?? 0;

  const pendingVos =
    bundle?.variation_orders.filter((v) => v.status === 'awaiting_client').length ?? 0;

  let workspaceContent: React.ReactNode;
  if (activeTab === 'portfolio') {
    workspaceContent = (
      <Suspense fallback={<WorkspaceSkeleton />}>
        <GlobalPortfolioTab userRole={user.role} onSelectRole={handleDemoLogin} />
      </Suspense>
    );
  } else if (loadingProject && !bundle) {
    workspaceContent = <WorkspaceSkeleton />;
  } else if (!bundle) {
    workspaceContent = (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
          <Building2 className="h-6 w-6" strokeWidth={1.75} />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900">
          {projectError || `Welcome to BuildTrust, ${user.name}`}
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-slate-600">
          Create your first renovation project to organize milestones, track site progress, and
          manage payments in your preferred currency — or explore a live sample residence.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="inline-flex min-h-[42px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            Create Renovation Project
          </button>
          <button
            type="button"
            onClick={() => void handleDemoLogin('client', 'zurich')}
            className="inline-flex min-h-[42px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Sparkles className="h-4 w-4 text-amber-500" strokeWidth={1.75} />
            Explore Sample Global Project
          </button>
        </div>
      </div>
    );
  } else {
    workspaceContent = (
      <Suspense fallback={<WorkspaceSkeleton />}>
        {activeTab === 'overview' && <OverviewTab bundle={bundle} onNavigate={setActiveTab} />}
        {activeTab === 'milestones' && (
          <MilestonesTab
            bundle={bundle}
            userRole={effectiveRole}
            onRefresh={() => loadActiveProject(bundle.project.id)}
            onJumpToEvidence={handleJumpToEvidence}
            onNotify={notify}
          />
        )}
        {activeTab === 'evidence' && (
          <EvidenceVaultTab
            bundle={bundle}
            userId={user.id}
            userRole={effectiveRole}
            initialMilestoneId={evidenceFocusMilestoneId}
            autoFocusCamera={autoFocusCamera}
            onCameraFocused={() => setAutoFocusCamera(false)}
            effectiveOnline={effectiveOnline}
            simulatedOffline={simulatedOffline}
            onToggleSimulatedOffline={handleToggleSimulatedOffline}
            queuedItems={queuedItems}
            isSyncing={isSyncing}
            onRefreshQueue={() => refreshQueue(user.id)}
            onTriggerSync={triggerSync}
            onRefreshProject={() => loadActiveProject(bundle.project.id)}
            onNotify={notify}
          />
        )}
        {activeTab === 'scope-guard' && (
          <ScopeGuardTab
            bundle={bundle}
            userRole={effectiveRole}
            onRefresh={() => loadActiveProject(bundle.project.id)}
            onNotify={notify}
          />
        )}
        {activeTab === 'ledger' && <LedgerAuditTab bundle={bundle} />}
      </Suspense>
    );
  }

  return (
    <>
      <AppShell
        user={user}
        projects={projects}
        project={bundle?.project ?? null}
        members={bundle?.members ?? []}
        onSelectProject={handleSelectProject}
        onOpenCreateProject={() => setCreateModalOpen(true)}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isOnline={isOnline}
        simulatedOffline={simulatedOffline}
        onToggleSimulatedOffline={handleToggleSimulatedOffline}
        pendingSyncCount={queuedItems.length}
        isSyncing={isSyncing}
        onTriggerSync={() => void triggerSync()}
        canInstallPwa={Boolean(deferredPrompt)}
        onInstallPwa={() => void handleInstallPwa()}
        onSwitchRole={(role) => void handleSwitchRole(role)}
        onLogout={() => void handleLogout()}
        onQuickCameraCapture={handleQuickCameraCapture}
        badges={{ milestonesAttention, pendingVos }}
      >
        {workspaceContent}
      </AppShell>

      {createModalOpen && (
        <Suspense fallback={null}>
          <CreateProjectModal
            open={createModalOpen}
            onClose={() => setCreateModalOpen(false)}
            onCreated={handleProjectCreated}
            onNotify={notify}
          />
        </Suspense>
      )}

      <AccessibilityFab />
      {devPanel}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
};

export default App;
