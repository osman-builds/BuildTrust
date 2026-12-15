import React, { useState } from 'react';
import { ArrowUpRight, Building2, Globe2, Loader2, MapPin, Users } from 'lucide-react';
import { formatMoney } from '../lib/format';
import { usePreferences } from '../lib/preferences';
import {
  projectLatLonToPercent,
  WORLD_LANDMASS_PATHS,
  WORLD_MAP_VIEWBOX,
} from '../data/worldMapPaths';
import type { UserRole } from '../types';

export interface HubPerson {
  name: string;
  title: string;
  role: UserRole;
  avatarUrl: string;
}

export interface GlobalHubProject {
  id: string;
  code: string;
  city: string;
  projectTitle: string;
  stage: string;
  currency: string;
  budgetCents: number;
  imageUrl: string;
  /** True WGS-84 geographic coordinates */
  lat: number;
  lon: number;
  /** Label placement to avoid overlaps in dense European hubs */
  labelPos?: 'top' | 'bottom' | 'left' | 'right';
  peopleInCharge: HubPerson[];
}

export const GLOBAL_HUB_PROJECTS: GlobalHubProject[] = [
  {
    id: 'zurich',
    code: 'BT-2026-ZH01',
    city: 'Zurich',
    projectTitle: 'Lakefront Penthouse Fit-Out',
    stage: 'Joinery & Finishes',
    currency: 'CHF',
    budgetCents: 12800000,
    imageUrl: '/images/sites/site-02.jpg',
    lat: 47.3769,
    lon: 8.5417,
    labelPos: 'right',
    peopleInCharge: [
      { name: 'Lukas Meier', title: 'Property Owner', role: 'client', avatarUrl: '/images/avatars/char-04.jpg' },
      { name: 'Jonas Keller', title: 'Lead Contractor', role: 'contractor', avatarUrl: '/images/avatars/char-05.jpg' },
      { name: 'Clara Weber', title: 'Independent Mediator', role: 'mediator', avatarUrl: '/images/avatars/char-06.jpg' },
    ],
  },
  {
    id: 'london',
    code: 'BT-2026-LDN2',
    city: 'London',
    projectTitle: 'Kensington Townhouse Restoration',
    stage: 'Structural & MEP',
    currency: 'GBP',
    budgetCents: 11500000,
    imageUrl: '/images/sites/site-03.jpg',
    lat: 51.5074,
    lon: -0.1278,
    labelPos: 'top',
    peopleInCharge: [
      { name: 'Charlotte Davies', title: 'Property Owner', role: 'client', avatarUrl: '/images/avatars/char-07.jpg' },
      { name: 'Oliver Brooks', title: 'Lead Contractor', role: 'contractor', avatarUrl: '/images/avatars/char-08.jpg' },
      { name: 'Eleanor Grant', title: 'Independent Mediator', role: 'mediator', avatarUrl: '/images/avatars/char-09.jpg' },
    ],
  },
  {
    id: 'paris',
    code: 'BT-2026-PAR3',
    city: 'Paris',
    projectTitle: 'Marais Heritage Apartment',
    stage: 'Tiling & Waterproofing',
    currency: 'EUR',
    budgetCents: 8400000,
    imageUrl: '/images/sites/site-04.jpg',
    lat: 48.8566,
    lon: 2.3522,
    labelPos: 'left',
    peopleInCharge: [
      { name: 'Camille Laurent', title: 'Property Owner', role: 'client', avatarUrl: '/images/avatars/char-10.jpg' },
      { name: 'Antoine Moreau', title: 'Lead Contractor', role: 'contractor', avatarUrl: '/images/avatars/char-11.jpg' },
      { name: 'Sophie Bernard', title: 'Independent Mediator', role: 'mediator', avatarUrl: '/images/avatars/char-12.jpg' },
    ],
  },
  {
    id: 'moscow',
    code: 'BT-2026-MOW4',
    city: 'Moscow',
    projectTitle: 'Khamovniki Architectural Residence',
    stage: 'Tiling & Waterproofing',
    currency: 'EUR',
    budgetCents: 9200000,
    imageUrl: '/images/sites/site-15.jpg',
    lat: 55.7558,
    lon: 37.6173,
    labelPos: 'top',
    peopleInCharge: [
      { name: 'Elena Sokolova', title: 'Property Owner', role: 'client', avatarUrl: '/images/avatars/char-22.jpg' },
      { name: 'Dmitry Volkov', title: 'Lead Contractor', role: 'contractor', avatarUrl: '/images/avatars/char-23.jpg' },
      { name: 'Sergei Petrov', title: 'Independent Mediator', role: 'mediator', avatarUrl: '/images/avatars/char-24.jpg' },
    ],
  },
  {
    id: 'shanghai',
    code: 'BT-2026-SHA5',
    city: 'Shanghai',
    projectTitle: "Jing'an Contemporary Loft",
    stage: 'Demolition',
    currency: 'USD',
    budgetCents: 8600000,
    imageUrl: '/images/sites/site-12.jpg',
    lat: 31.2304,
    lon: 121.4737,
    labelPos: 'right',
    peopleInCharge: [
      { name: 'Mei-Ling Chen', title: 'Property Owner', role: 'client', avatarUrl: '/images/avatars/char-13.jpg' },
      { name: 'Wei Zhang', title: 'Lead Contractor', role: 'contractor', avatarUrl: '/images/avatars/char-14.jpg' },
      { name: 'Hao Lin', title: 'Independent Mediator', role: 'mediator', avatarUrl: '/images/avatars/char-15.jpg' },
    ],
  },
  {
    id: 'singapore',
    code: 'BT-2026-SIN6',
    city: 'Singapore',
    projectTitle: 'Sentosa Villa Structural Framing',
    stage: 'Structural & MEP',
    currency: 'SGD',
    budgetCents: 14200000,
    imageUrl: '/images/sites/site-19.jpg',
    lat: 1.3521,
    lon: 103.8198,
    labelPos: 'bottom',
    peopleInCharge: [
      { name: 'Grace Tan', title: 'Property Owner', role: 'client', avatarUrl: '/images/avatars/char-16.jpg' },
      { name: 'Daniel Lim', title: 'Lead Contractor', role: 'contractor', avatarUrl: '/images/avatars/char-17.jpg' },
      { name: 'Rachel Ng', title: 'Independent Mediator', role: 'mediator', avatarUrl: '/images/avatars/char-18.jpg' },
    ],
  },
  {
    id: 'dubai',
    code: 'BT-2026-DXB7',
    city: 'Dubai',
    projectTitle: 'Marina Sky-Villa Interior',
    stage: 'Handover',
    currency: 'AED',
    budgetCents: 34000000,
    imageUrl: '/images/sites/site-21.jpg',
    lat: 25.2048,
    lon: 55.2708,
    labelPos: 'bottom',
    peopleInCharge: [
      { name: 'Layla Al-Mansoor', title: 'Property Owner', role: 'client', avatarUrl: '/images/avatars/char-25.jpg' },
      { name: 'Tariq Haddad', title: 'Lead Contractor', role: 'contractor', avatarUrl: '/images/avatars/char-26.jpg' },
      { name: 'Nadia Karim', title: 'Independent Mediator', role: 'mediator', avatarUrl: '/images/avatars/char-27.jpg' },
    ],
  },
  {
    id: 'nairobi',
    code: 'BT-2026-01',
    city: 'Nairobi',
    projectTitle: 'Modern Residence Kitchen & Living',
    stage: 'Joinery & Finishes',
    currency: 'EUR',
    budgetCents: 4500000,
    imageUrl: '/images/hero-renovation.jpg',
    lat: -1.2921,
    lon: 36.8219,
    labelPos: 'bottom',
    peopleInCharge: [
      { name: 'Amina Hassan', title: 'Property Owner', role: 'client', avatarUrl: '/images/avatar-client.jpg' },
      { name: 'Abdi Farah', title: 'Lead Contractor', role: 'contractor', avatarUrl: '/images/avatar-contractor.jpg' },
      { name: 'Eng. David Ochieng, MRICS', title: 'Independent Mediator', role: 'mediator', avatarUrl: '/images/avatar-mediator.jpg' },
    ],
  },
  {
    id: 'toronto',
    code: 'BT-2026-YYZ9',
    city: 'Toronto',
    projectTitle: 'King West Open-Plan Loft',
    stage: 'Structural & MEP',
    currency: 'CAD',
    budgetCents: 9800000,
    imageUrl: '/images/sites/site-26.jpg',
    lat: 43.6532,
    lon: -79.3832,
    labelPos: 'bottom',
    peopleInCharge: [
      { name: 'Maya Patel', title: 'Property Owner', role: 'client', avatarUrl: '/images/avatars/char-28.jpg' },
      { name: "Liam O'Connor", title: 'Lead Contractor', role: 'contractor', avatarUrl: '/images/avatars/char-29.jpg' },
      { name: 'Hannah Brooks', title: 'Independent Mediator', role: 'mediator', avatarUrl: '/images/avatars/char-30.jpg' },
    ],
  },
];

const LABEL_POSITION_CLASSES: Record<'top' | 'bottom' | 'left' | 'right', string> = {
  top: 'left-1/2 bottom-4 -translate-x-1/2',
  bottom: 'left-1/2 top-4 -translate-x-1/2',
  left: 'right-4 top-1/2 -translate-y-1/2',
  right: 'left-4 top-1/2 -translate-y-1/2',
};

/**
 * Prevents edge pins (Toronto on far west, Shanghai on far east, Moscow on far north)
 * from clipping outside the SVG diagram container on narrow mobile screens.
 */
function getResponsiveLabelPosition(hub: GlobalHubProject): string {
  if (hub.id === 'shanghai') return 'right-4 top-1/2 -translate-y-1/2 sm:left-4 sm:right-auto';
  if (hub.id === 'toronto') return 'left-4 top-1/2 -translate-y-1/2 sm:left-1/2 sm:top-4 sm:-translate-x-1/2 sm:translate-y-0';
  if (hub.id === 'moscow') return 'right-4 top-1/2 -translate-y-1/2 sm:right-auto sm:left-1/2 sm:bottom-4 sm:top-auto sm:-translate-x-1/2 sm:translate-y-0';
  return LABEL_POSITION_CLASSES[hub.labelPos ?? 'bottom'];
}

function buildCurvedArcPath(x1: number, y1: number, x2: number, y2: number): string {
  const midX = (x1 + x2) / 2;
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const lift = Math.min(60, dist * 0.18);
  const midY = (y1 + y2) / 2 - lift;
  return `M ${x1} ${y1} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${x2} ${y2}`;
}

export function getHubIdByProjectCode(code: string | null | undefined): string | undefined {
  if (!code) return undefined;
  return GLOBAL_HUB_PROJECTS.find((h) => h.code === code)?.id;
}

interface GlobalProjectMapProps {
  onSelectRole: (role: UserRole, hubId?: string) => Promise<void>;
  compact?: boolean;
}

export const GlobalProjectMap: React.FC<GlobalProjectMapProps> = ({
  onSelectRole,
  compact = false,
}) => {
  usePreferences();
  const [selectedId, setSelectedId] = useState<string>('zurich');
  const [busyRole, setBusyRole] = useState<string | null>(null);

  const selectedHub =
    GLOBAL_HUB_PROJECTS.find((h) => h.id === selectedId) ?? GLOBAL_HUB_PROJECTS[0];
  const selectedCoords = projectLatLonToPercent(selectedHub.lat, selectedHub.lon);

  const handleOpenAs = async (person: HubPerson) => {
    setBusyRole(`${selectedHub.id}-${person.role}`);
    try {
      await onSelectRole(person.role, selectedHub.id);
    } finally {
      setBusyRole(null);
    }
  };

  return (
    <section
      id="global-hub-map"
      className="w-full max-w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-3.5 sm:p-6"
    >
      <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400">
            <Globe2 className="h-4.5 w-4.5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
              Interactive International Project Map
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Pick any city hub and click a role to open the live workspace immediately
            </p>
          </div>
        </div>
        <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-400">
          <MapPin className="h-3 w-3" strokeWidth={2} />
          {GLOBAL_HUB_PROJECTS.length} Global Hubs Active
        </span>
      </div>

      {/* Quick City Selector Pills — smooth single-row scroll on narrow mobile, wrapped on desktop */}
      <div
        className="no-scrollbar mb-4 flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
        role="tablist"
        aria-label="Select global city hub"
      >
        {GLOBAL_HUB_PROJECTS.map((hub) => {
          const active = hub.id === selectedHub.id;
          return (
            <button
              key={hub.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedId(hub.id)}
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

      <div className={`grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12 ${compact ? 'items-start' : ''}`}>
        {/* Interactive Real-Geography World Map Canvas — strictly contained with min-w-0 */}
        <div className="min-w-0 lg:col-span-7 relative overflow-hidden rounded-xl border border-slate-200/80 bg-[radial-gradient(ellipse_at_center,#111d32_0%,#080f1d_100%)] p-2 sm:p-3">
          <div className="relative aspect-[1000/460] sm:aspect-[1000/410] w-full overflow-hidden">
            <svg
              viewBox={`${WORLD_MAP_VIEWBOX.x} ${WORLD_MAP_VIEWBOX.y} ${WORLD_MAP_VIEWBOX.width} ${WORLD_MAP_VIEWBOX.height}`}
              preserveAspectRatio="none"
              className="block h-full w-full"
              role="img"
              aria-label="Global project locations world geography map"
            >
              {/* Subtle geographic latitude/longitude graticule (Equator, Tropics, Meridians) */}
              {[83.3, 166.7, 250, 333.3].map((y) => (
                <line
                  key={`lat-${y}`}
                  x1="0"
                  y1={y}
                  x2="1000"
                  y2={y}
                  stroke={y === 250 ? '#334155' : '#1E293B'}
                  strokeWidth={y === 250 ? '0.9' : '0.65'}
                  strokeDasharray={y === 250 ? '6 4' : '3 6'}
                />
              ))}
              {[166.7, 333.3, 500, 666.7, 833.3].map((x) => (
                <line
                  key={`lon-${x}`}
                  x1={x}
                  y1="0"
                  x2={x}
                  y2="500"
                  stroke="#1E293B"
                  strokeWidth="0.65"
                  strokeDasharray="3 6"
                />
              ))}

              {/* Real Natural Earth 110m world continent & island landmasses */}
              <g fill="#1c2a3e" stroke="#334b68" strokeWidth="0.7" strokeLinejoin="round">
                {WORLD_LANDMASS_PATHS.map((d) => (
                  <path key={d.slice(0, 40)} d={d} />
                ))}
              </g>

              {/* Curved settlement arcs connecting the active hub to global partner cities */}
              {GLOBAL_HUB_PROJECTS.filter((h) => h.id !== selectedHub.id).map((hub) => {
                const target = projectLatLonToPercent(hub.lat, hub.lon);
                return (
                  <path
                    key={`arc-${hub.id}`}
                    d={buildCurvedArcPath(
                      selectedCoords.svgX,
                      selectedCoords.svgY,
                      target.svgX,
                      target.svgY
                    )}
                    fill="none"
                    stroke="#10B981"
                    strokeOpacity="0.28"
                    strokeWidth="1.15"
                    strokeDasharray="3 3"
                  />
                );
              })}
            </svg>

            {/* Interactive GPS-Aligned City Pins (active label only on < sm to avoid overlaps) */}
            {GLOBAL_HUB_PROJECTS.map((hub) => {
              const active = hub.id === selectedHub.id;
              const pos = projectLatLonToPercent(hub.lat, hub.lon);
              const labelClass = getResponsiveLabelPosition(hub);
              return (
                <button
                  key={hub.id}
                  type="button"
                  onClick={() => setSelectedId(hub.id)}
                  aria-label={`Select ${hub.city} project: ${hub.projectTitle}`}
                  style={{ left: `${pos.xPct}%`, top: `${pos.yPct}%` }}
                  className={`group absolute -translate-x-1/2 -translate-y-1/2 p-2 -m-2 focus:outline-none ${
                    active ? 'z-20' : 'z-10 hover:z-20'
                  }`}
                >
                  {active && (
                    <span
                      className="pointer-events-none absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full bg-emerald-400/40"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={`relative flex h-2.5 w-2.5 sm:h-3 sm:w-3 items-center justify-center rounded-full transition ${
                      active
                        ? 'scale-125 bg-emerald-400 ring-4 ring-emerald-400/35'
                        : 'bg-slate-200 hover:scale-125 hover:bg-emerald-300 ring-2 ring-slate-950'
                    }`}
                  />
                  <span
                    className={`pointer-events-none absolute ${labelClass} whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold leading-none transition ${
                      active
                        ? 'block bg-emerald-600 text-white shadow-md'
                        : 'hidden sm:block bg-slate-950/90 text-slate-200 opacity-90 group-hover:opacity-100'
                    }`}
                  >
                    {hub.city}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1 text-[10px] text-slate-400">
            <span>Global Escrow Network • 9 Active Hubs</span>
            <span className="font-mono text-emerald-400 tabular-nums">
              {selectedHub.city} ({selectedHub.lat.toFixed(2)}°, {selectedHub.lon.toFixed(2)}°)
            </span>
          </div>
        </div>

        {/* Selected Hub Project & People In Charge */}
        <div className="min-w-0 lg:col-span-5 flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 sm:p-4">
          <div className="min-w-0">
            <div className="flex items-start gap-3">
              <img
                src={selectedHub.imageUrl}
                alt={`${selectedHub.city} — ${selectedHub.projectTitle}`}
                loading="lazy"
                width={88}
                height={64}
                className="h-14 w-20 sm:h-16 sm:w-22 shrink-0 rounded-lg object-cover border border-slate-200/80"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400 truncate">
                  <Building2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span className="truncate">
                    {selectedHub.city} • {selectedHub.code}
                  </span>
                </div>
                <h3 className="mt-0.5 truncate text-sm font-bold text-slate-900">
                  {selectedHub.projectTitle}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatMoney(selectedHub.budgetCents, selectedHub.currency)}
                  </span>
                  <span aria-hidden="true">•</span>
                  <span className="truncate">{selectedHub.stage}</span>
                </div>
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <Users className="h-3.5 w-3.5 shrink-0 text-emerald-400" strokeWidth={1.75} />
                <span className="truncate">Click Any Role to Launch Demo</span>
              </div>
              <div className="space-y-2">
                {selectedHub.peopleInCharge.map((person) => {
                  const isBusy = busyRole === `${selectedHub.id}-${person.role}`;
                  return (
                    <button
                      key={`${selectedHub.id}-${person.role}`}
                      type="button"
                      disabled={busyRole !== null}
                      onClick={() => handleOpenAs(person)}
                      className="flex min-h-[48px] w-full items-center justify-between gap-2.5 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-left transition hover:border-emerald-500/60 disabled:opacity-60"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <img
                          src={person.avatarUrl}
                          alt={person.name}
                          loading="lazy"
                          width={32}
                          height={32}
                          className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-slate-700"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-slate-900">
                            {person.name}
                          </div>
                          <div className="truncate text-[11px] text-slate-500">
                            {person.title}
                          </div>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-400">
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <>
                            Open
                            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
                          </>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
