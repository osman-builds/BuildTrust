import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Globe2,
  MapPin,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  GLOBAL_SITE_MILESTONES,
  GLOBAL_STAKEHOLDERS,
  type GlobalSiteMilestone,
  type MilestoneStageTag,
  type ShowcaseRole,
} from '../data/globalShowcase';
import type { UserRole } from '../types';
import { formatMoney } from '../lib/format';
import { usePreferences } from '../lib/preferences';
import { GlobalProjectMap } from './GlobalProjectMap';

const STAGE_FILTERS: Array<'All' | MilestoneStageTag> = [
  'All',
  'Demolition',
  'Structural & MEP',
  'Tiling & Waterproofing',
  'Joinery & Finishes',
  'Handover',
];

const ROLE_FILTERS: Array<'All' | ShowcaseRole> = [
  'All',
  'Client',
  'Lead Contractor',
  'Independent Mediator',
];

const ROLE_BADGE_CLASS: Record<ShowcaseRole, string> = {
  Client: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  'Lead Contractor': 'bg-sky-50 text-sky-800 ring-sky-200',
  'Independent Mediator': 'bg-amber-50 text-amber-800 ring-amber-200',
};

const ROLE_ACCESS_LABELS: Record<UserRole, { title: string; permissions: string[] }> = {
  client: {
    title: 'Client Access Scope',
    permissions: [
      'Create & fund projects',
      'Release verified milestones',
      'Approve or decline scope changes',
      'Browse global portfolio benchmarks',
    ],
  },
  contractor: {
    title: 'Lead Contractor Access Scope',
    permissions: [
      'Upload on-site milestone photos',
      'Submit completed stages & variations',
      'Offline mobile capture sync',
      'Browse global portfolio benchmarks',
    ],
  },
  mediator: {
    title: 'Independent Mediator Access Scope',
    permissions: [
      'Arbitrate disputed milestones',
      'Inspect complete compliance statements',
      'Read-only verified site photo review',
      'Global governance oversight',
    ],
  },
};

export const GlobalPortfolioTab: React.FC<{
  userRole?: UserRole;
  onSelectRole?: (role: UserRole, hubId?: string) => Promise<void>;
}> = ({ userRole = 'client', onSelectRole }) => {
  // Re-render currency amounts immediately when Preferred Display Currency changes
  usePreferences();
  const accessScope = ROLE_ACCESS_LABELS[userRole];

  const [section, setSection] = useState<'sites' | 'network'>('sites');
  const [stageFilter, setStageFilter] = useState<'All' | MilestoneStageTag>('All');
  const [cityFilter, setCityFilter] = useState<string>('All');
  const [siteQuery, setSiteQuery] = useState('');

  const [roleFilter, setRoleFilter] = useState<'All' | ShowcaseRole>('All');
  const [peopleQuery, setPeopleQuery] = useState('');

  const [lightboxSite, setLightboxSite] = useState<GlobalSiteMilestone | null>(null);

  useEffect(() => {
    if (!lightboxSite) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxSite(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxSite]);

  const uniqueCities = useMemo(
    () =>
      Array.from(new Set(GLOBAL_SITE_MILESTONES.map((s) => s.city))).sort((a, b) =>
        a.localeCompare(b)
      ),
    []
  );

  const filteredSites = useMemo(() => {
    const q = siteQuery.trim().toLowerCase();
    return GLOBAL_SITE_MILESTONES.filter((s) => {
      if (stageFilter !== 'All' && s.stage !== stageFilter) return false;
      if (cityFilter !== 'All' && s.city !== cityFilter) return false;
      if (
        q &&
        !`${s.projectTitle} ${s.milestoneTitle} ${s.city} ${s.projectCode} ${s.currency}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [stageFilter, cityFilter, siteQuery]);

  const filteredPeople = useMemo(() => {
    const q = peopleQuery.trim().toLowerCase();
    return GLOBAL_STAKEHOLDERS.filter((p) => {
      if (roleFilter !== 'All' && p.role !== roleFilter) return false;
      if (
        q &&
        !`${p.name} ${p.title} ${p.city} ${p.projectCode} ${p.currency}`.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [roleFilter, peopleQuery]);

  return (
    <div className="space-y-6">
      {/* Role-Based Access Control Scope Bar */}
      <section className="rounded-xl border border-slate-200/80 bg-white px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" strokeWidth={1.75} />
            <span className="text-xs font-semibold text-slate-900">{accessScope.title}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {accessScope.permissions.map((perm) => (
              <span
                key={perm}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600"
              >
                {perm}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Global Project Map */}
      {onSelectRole && <GlobalProjectMap onSelectRole={onSelectRole} compact />}

      {/* Executive Global Portfolio Header */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-emerald-400">
              <Globe2 className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Global Portfolio &amp; Verified Project Network
              </h2>
              <p className="text-xs text-slate-500">
                Sample renovation milestones and active project stakeholders across major global
                cities and ISO-4217 currencies
              </p>
            </div>
          </div>

          <div className="grid w-full grid-cols-2 rounded-xl bg-slate-100 p-1 sm:inline-flex sm:w-auto">
            <button
              type="button"
              onClick={() => setSection('sites')}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold transition ${
                section === 'sites'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" strokeWidth={1.75} />
              <span className="truncate">Site Milestones ({GLOBAL_SITE_MILESTONES.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('network')}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold transition ${
                section === 'network'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="h-3.5 w-3.5 shrink-0 text-emerald-600" strokeWidth={1.75} />
              <span className="truncate">Global Network ({GLOBAL_STAKEHOLDERS.length})</span>
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 1: 30 International Milestone Site Photos */}
      {section === 'sites' && (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
              {STAGE_FILTERS.map((stage) => (
                <button
                  key={stage}
                  type="button"
                  onClick={() => setStageFilter(stage)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    stageFilter === stage
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {stage === 'All' ? `All Stages (${GLOBAL_SITE_MILESTONES.length})` : stage}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <label htmlFor="portfolio-city-filter" className="sr-only">
                Filter by city
              </label>
              <select
                id="portfolio-city-filter"
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="w-full sm:w-auto rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-emerald-500"
              >
                <option value="All">All Cities ({uniqueCities.length})</option>
                {uniqueCities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <div className="relative flex-1 sm:w-56">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  strokeWidth={1.75}
                />
                <label htmlFor="portfolio-site-search" className="sr-only">
                  Search sample milestones
                </label>
                <input
                  id="portfolio-site-search"
                  type="search"
                  value={siteQuery}
                  onChange={(e) => setSiteQuery(e.target.value)}
                  placeholder="Search city, project, currency..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          </div>

          {filteredSites.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
              No sample site milestones match your current filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredSites.map((site) => (
                <article
                  key={site.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white transition hover:border-slate-300"
                >
                  <div className="aspect-4/3 overflow-hidden bg-slate-100">
                    <button
                      type="button"
                      onClick={() => setLightboxSite(site)}
                      aria-label={`Preview ${site.projectTitle} — ${site.milestoneTitle}`}
                      className="block h-full w-full cursor-zoom-in border-0 bg-transparent p-0"
                    >
                      <img
                        src={site.imageUrl}
                        alt={`${site.projectTitle} — ${site.milestoneTitle}`}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                      />
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                          <MapPin className="h-3 w-3 text-slate-400" strokeWidth={1.75} />
                          {site.city}
                        </span>
                        <span className="font-medium text-emerald-700">{site.stage}</span>
                      </div>
                      <h3 className="mt-1.5 text-sm font-semibold text-slate-900 leading-snug">
                        {site.milestoneTitle}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">{site.projectTitle}</p>
                    </div>

                    <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-3">
                      <span className="tabular-nums text-sm font-bold text-slate-900">
                        {formatMoney(site.amountCents, site.currency)}
                      </span>
                      <span className="tabular-nums text-[11px] text-slate-500">
                        {site.completedDate}
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* SECTION 2: 30 International Stakeholder Profiles */}
      {section === 'network' && (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
              {ROLE_FILTERS.map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setRoleFilter(role)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    roleFilter === role
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {role === 'All' ? `All (${GLOBAL_STAKEHOLDERS.length})` : `${role}s`}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                strokeWidth={1.75}
              />
              <label htmlFor="portfolio-people-search" className="sr-only">
                Search global network stakeholders
              </label>
              <input
                id="portfolio-people-search"
                type="search"
                value={peopleQuery}
                onChange={(e) => setPeopleQuery(e.target.value)}
                placeholder="Search name, city, project..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {filteredPeople.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
              No stakeholders match your current filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredPeople.map((person) => {
                const roleBadge = ROLE_BADGE_CLASS[person.role];
                return (
                  <article
                    key={person.id}
                    className="flex items-center gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs transition hover:border-emerald-300 hover:shadow-sm"
                  >
                    <img
                      src={person.avatarUrl}
                      alt={person.name}
                      loading="lazy"
                      className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-slate-100 shadow-xs"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate text-sm font-bold text-slate-900">{person.name}</h3>
                        <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                          {person.currency}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-xs text-slate-500">{person.title}</div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${roleBadge}`}
                        >
                          {person.role}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-slate-600">
                          <MapPin className="h-3 w-3 text-emerald-600" strokeWidth={1.75} />
                          {person.city}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          • {person.projectCode}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Site Milestone Lightbox */}
      {lightboxSite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close site milestone preview"
            onClick={() => setLightboxSite(null)}
            className="fixed inset-0 cursor-default border-0 bg-slate-950/85 p-0 backdrop-blur-sm"
          />
          <dialog
            open
            aria-modal="true"
            aria-labelledby="portfolio-lightbox-title"
            className="relative z-10 m-0 flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-y-auto rounded-2xl border-0 bg-slate-900 p-0 text-left text-white shadow-2xl ring-1 ring-white/15"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-white shrink-0">
              <div className="min-w-0">
                <div id="portfolio-lightbox-title" className="truncate text-sm font-bold">
                  {lightboxSite.milestoneTitle}
                </div>
                <div className="text-xs text-slate-300">
                  {lightboxSite.projectTitle} • {lightboxSite.city} ({lightboxSite.projectCode})
                </div>
              </div>
              <button
                type="button"
                aria-label="Close site milestone preview"
                onClick={() => setLightboxSite(null)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>
            <div className="flex max-h-[68dvh] items-center justify-center bg-black">
              <img
                src={lightboxSite.imageUrl}
                alt={lightboxSite.milestoneTitle}
                className="max-h-[68dvh] w-auto object-contain"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 px-4 py-3 text-xs text-slate-200 shrink-0">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                {lightboxSite.stage} • {lightboxSite.verifiedLabel}
              </span>
              <span className="tabular-nums font-bold text-white">
                {formatMoney(lightboxSite.amountCents, lightboxSite.currency)}
              </span>
            </div>
          </dialog>
        </div>
      )}
    </div>
  );
};
