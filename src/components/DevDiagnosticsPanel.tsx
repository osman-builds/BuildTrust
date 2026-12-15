import React, { useCallback, useEffect, useState } from 'react';
import { Activity, CheckCircle2, Gauge, RefreshCw, Search, Smartphone, X, AlertTriangle } from 'lucide-react';

interface DevDiagnosticsPanelProps {
  onClose: () => void;
}

interface SeoCheck {
  label: string;
  ok: boolean;
  detail: string;
}

interface PerfSnapshot {
  ttfbMs: number | null;
  domInteractiveMs: number | null;
  loadMs: number | null;
  fcpMs: number | null;
  lcpMs: number | null;
  cls: number;
  transferKb: number;
  resourceCount: number;
  viewportW: number;
  viewportH: number;
  overflowPx: number;
  seoChecks: SeoCheck[];
}

function collectPublicSnapshot(lcpMs: number | null, cls: number): PerfSnapshot {
  const nav = performance.getEntriesByType('navigation')[0] as
    | PerformanceNavigationTiming
    | undefined;
  const paints = performance.getEntriesByType('paint');
  const fcpEntry = paints.find((p) => p.name === 'first-contentful-paint');
  const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
  const totalTransfer = resources.reduce((sum, r) => sum + (r.transferSize || 0), 0);

  const title = document.title.trim();
  const metaDesc =
    document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content?.trim() || '';
  const canonical =
    document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href?.trim() || '';
  const robots =
    document.querySelector<HTMLMetaElement>('meta[name="robots"]')?.content?.trim() || '';
  const ogTitle =
    document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content?.trim() || '';
  const ogImage =
    document.querySelector<HTMLMetaElement>('meta[property="og:image"]')?.content?.trim() || '';
  const twitterCard =
    document.querySelector<HTMLMetaElement>('meta[name="twitter:card"]')?.content?.trim() || '';
  const jsonLdCount = document.querySelectorAll('script[type="application/ld+json"]').length;
  const h1Count = document.querySelectorAll('h1').length;

  const seoChecks: SeoCheck[] = [
    {
      label: 'Document <title>',
      ok: title.length >= 20 && title.length <= 80,
      detail: `${title.length} chars`,
    },
    {
      label: 'Meta description',
      ok: metaDesc.length >= 70 && metaDesc.length <= 180,
      detail: `${metaDesc.length} chars`,
    },
    {
      label: 'Canonical URL',
      ok: canonical.startsWith('https://'),
      detail: canonical ? 'Valid HTTPS' : 'Missing',
    },
    {
      label: 'Robots indexable',
      ok: robots.includes('index') && !robots.includes('noindex'),
      detail: robots || 'Default',
    },
    {
      label: 'Open Graph & Twitter',
      ok: Boolean(ogTitle && ogImage && twitterCard),
      detail: ogTitle && ogImage && twitterCard ? 'Complete' : 'Incomplete',
    },
    {
      label: 'Schema.org JSON-LD',
      ok: jsonLdCount >= 1,
      detail: `${jsonLdCount} script block(s)`,
    },
    {
      label: 'Single visible <h1>',
      ok: h1Count === 1,
      detail: `${h1Count} heading(s)`,
    },
  ];

  const overflowPx = Math.max(
    0,
    Math.round(document.documentElement.scrollWidth - document.documentElement.clientWidth)
  );

  const loadEnd = nav?.loadEventEnd ?? 0;

  return {
    ttfbMs: nav ? Math.max(0, Math.round(nav.responseStart - nav.requestStart)) : null,
    domInteractiveMs: nav ? Math.max(0, Math.round(nav.domInteractive)) : null,
    loadMs: loadEnd > 0 ? Math.max(0, Math.round(loadEnd)) : null,
    fcpMs: fcpEntry ? Math.round(fcpEntry.startTime) : null,
    lcpMs: lcpMs !== null ? Math.round(lcpMs) : null,
    cls: Number(cls.toFixed(4)),
    transferKb: Math.round((totalTransfer + (nav?.transferSize || 0)) / 1024),
    resourceCount: resources.length,
    viewportW: window.innerWidth,
    viewportH: window.innerHeight,
    overflowPx,
    seoChecks,
  };
}

/**
 * Zero-exposure client-side SEO & Core Web Vitals debugger (?dev=1 or Shift+Alt+D).
 * Reads strictly public DOM & browser Performance API telemetry — never reads or displays
 * cookies, tokens, secrets, headers, or backend internals.
 */
export const DevDiagnosticsPanel: React.FC<DevDiagnosticsPanelProps> = ({ onClose }) => {
  const [lcpMs, setLcpMs] = useState<number | null>(null);
  const [cls, setCls] = useState<number>(0);
  const [snapshot, setSnapshot] = useState<PerfSnapshot>(() => collectPublicSnapshot(null, 0));

  const refresh = useCallback(() => {
    setSnapshot(collectPublicSnapshot(lcpMs, cls));
  }, [lcpMs, cls]);

  useEffect(() => {
    let latestLcp: number | null = null;
    let totalCls = 0;
    const observers: PerformanceObserver[] = [];

    try {
      const lcpObs = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries.at(-1);
        if (last) {
          latestLcp = last.startTime;
          setLcpMs(latestLcp);
          setSnapshot(collectPublicSnapshot(latestLcp, totalCls));
        }
      });
      lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });
      observers.push(lcpObs);
    } catch {
      // Unsupported browser observer
    }

    try {
      const clsObs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as Array<PerformanceEntry & { hadRecentInput?: boolean; value?: number }>) {
          if (!entry.hadRecentInput && typeof entry.value === 'number') {
            totalCls += entry.value;
          }
        }
        setCls(totalCls);
        setSnapshot(collectPublicSnapshot(latestLcp, totalCls));
      });
      clsObs.observe({ type: 'layout-shift', buffered: true });
      observers.push(clsObs);
    } catch {
      // Unsupported browser observer
    }

    const onResize = () => setSnapshot(collectPublicSnapshot(latestLcp, totalCls));
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      for (const obs of observers) obs.disconnect();
    };
  }, []);

  const passedSeo = snapshot.seoChecks.filter((c) => c.ok).length;

  return (
    <aside
      aria-label="Developer SEO and Performance Diagnostics"
      className="fixed right-3 bottom-20 md:right-4 md:bottom-6 z-50 w-[min(22rem,calc(100vw-1.5rem))] max-h-[75dvh] overflow-y-auto rounded-2xl border border-emerald-500/40 bg-slate-950/95 p-4 text-slate-100 shadow-2xl backdrop-blur-md"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Gauge className="h-4 w-4 text-emerald-400 shrink-0" strokeWidth={2} />
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-white">
              Fast SEO &amp; Perf Debug
            </div>
            <div className="text-[10px] text-slate-400">
              Public client telemetry only • Zero secrets
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={refresh}
            aria-label="Re-measure diagnostics"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close developer diagnostics"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
      </div>

      {/* Core Web Vitals & Load Speed */}
      <div className="mt-3 space-y-2">
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
          <Activity className="h-3.5 w-3.5" strokeWidth={2} />
          Load Speed &amp; Core Web Vitals
        </div>
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-2">
            <div className="text-[10px] text-slate-400">TTFB</div>
            <div className="mt-0.5 font-mono text-xs font-bold text-white tabular-nums">
              {snapshot.ttfbMs !== null ? `${snapshot.ttfbMs}ms` : '—'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-2">
            <div className="text-[10px] text-slate-400">FCP</div>
            <div className="mt-0.5 font-mono text-xs font-bold text-white tabular-nums">
              {snapshot.fcpMs !== null ? `${snapshot.fcpMs}ms` : '—'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-2">
            <div className="text-[10px] text-slate-400">LCP</div>
            <div className="mt-0.5 font-mono text-xs font-bold text-emerald-400 tabular-nums">
              {snapshot.lcpMs !== null ? `${snapshot.lcpMs}ms` : '—'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-2">
            <div className="text-[10px] text-slate-400">CLS</div>
            <div className="mt-0.5 font-mono text-xs font-bold text-white tabular-nums">
              {snapshot.cls}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-2">
            <div className="text-[10px] text-slate-400">Load</div>
            <div className="mt-0.5 font-mono text-xs font-bold text-white tabular-nums">
              {snapshot.loadMs !== null ? `${snapshot.loadMs}ms` : `${snapshot.domInteractiveMs ?? 0}ms`}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-2">
            <div className="text-[10px] text-slate-400">Transfer</div>
            <div className="mt-0.5 font-mono text-xs font-bold text-white tabular-nums">
              {snapshot.transferKb} KB
            </div>
          </div>
        </div>
      </div>

      {/* Responsive Surface & Overflow Check */}
      <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2 flex items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1.5 text-slate-300">
          <Smartphone className="h-3.5 w-3.5 text-emerald-400" strokeWidth={2} />
          <span className="font-mono tabular-nums">
            {snapshot.viewportW}×{snapshot.viewportH}
          </span>
        </span>
        <span
          className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold ${
            snapshot.overflowPx <= 1 ? 'text-emerald-400' : 'text-amber-400'
          }`}
        >
          {snapshot.overflowPx <= 1 ? (
            <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5" strokeWidth={2} />
          )}
          Overflow: {snapshot.overflowPx}px
        </span>
      </div>

      {/* SEO Health Checklist */}
      <div className="mt-3 space-y-1.5">
        <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-400">
          <span className="flex items-center gap-1.5">
            <Search className="h-3.5 w-3.5" strokeWidth={2} />
            SEO Checklist
          </span>
          <span className="font-mono text-slate-300">
            {passedSeo}/{snapshot.seoChecks.length}
          </span>
        </div>
        <div className="space-y-1">
          {snapshot.seoChecks.map((check) => (
            <div
              key={check.label}
              className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/70 px-2.5 py-1.5 text-[11px]"
            >
              <span className="flex items-center gap-1.5 min-w-0">
                {check.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" strokeWidth={2} />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" strokeWidth={2} />
                )}
                <span className="truncate text-slate-200">{check.label}</span>
              </span>
              <span className="shrink-0 font-mono text-[10px] text-slate-400">{check.detail}</span>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
};

export default DevDiagnosticsPanel;
