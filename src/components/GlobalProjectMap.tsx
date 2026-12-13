import React, { useState } from 'react';
import { ArrowUpRight, Building2, Globe2, Loader2, MapPin, Users } from 'lucide-react';
import { formatMoney } from '../lib/format';
import { usePreferences } from '../lib/preferences';
import type { UserRole } from '../types';

interface HubPerson {
  name: string;
  title: string;
  role: UserRole;
  avatarUrl: string;
}

interface GlobalHubProject {
  id: string;
  code: string;
  city: string;
  projectTitle: string;
  stage: string;
  currency: string;
  budgetCents: number;
  imageUrl: string;
  /** Percentage coordinates on the 1000x460 world map projection */
  x: number;
  y: number;
  peopleInCharge: HubPerson[];
}

const GLOBAL_HUB_PROJECTS: GlobalHubProject[] = [
  {
    id: 'zurich',
    code: 'BT-2026-ZH01',
    city: 'Zurich',
    projectTitle: 'Lakefront Penthouse Fit-Out',
    stage: 'Joinery & Finishes',
    currency: 'CHF',
    budgetCents: 12800000,
    imageUrl: '/images/sites/site-02.jpg',
    x: 51.5,
    y: 28,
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
    x: 47.5,
    y: 24.5,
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
    x: 49.2,
    y: 28.5,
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
    x: 59.5,
    y: 21.5,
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
    x: 80.5,
    y: 37.5,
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
    x: 77,
    y: 59,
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
    x: 63.5,
    y: 43,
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
    x: 58.2,
    y: 62.5,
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
    x: 24.5,
    y: 30,
    peopleInCharge: [
      { name: 'Maya Patel', title: 'Property Owner', role: 'client', avatarUrl: '/images/avatars/char-28.jpg' },
      { name: 'Liam O’Connor', title: 'Lead Contractor', role: 'contractor', avatarUrl: '/images/avatars/char-29.jpg' },
      { name: 'Hannah Brooks', title: 'Independent Mediator', role: 'mediator', avatarUrl: '/images/avatars/char-30.jpg' },
    ],
  },
];

interface GlobalProjectMapProps {
  onSelectRole: (role: UserRole, hubId?: string) => Promise<void>;
  compact?: boolean;
}

export const GlobalProjectMap: React.FC<GlobalProjectMapProps> = ({
  onSelectRole,
  compact = false,
}) => {
  usePreferences();
  const [selectedId, setSelectedId] = useState<string>('nairobi');
  const [busyRole, setBusyRole] = useState<string | null>(null);

  const selectedHub =
    GLOBAL_HUB_PROJECTS.find((h) => h.id === selectedId) ?? GLOBAL_HUB_PROJECTS[0];

  const handleOpenAs = async (person: HubPerson) => {
    setBusyRole(`${selectedHub.id}-${person.role}`);
    try {
      await onSelectRole(person.role, selectedHub.id);
    } finally {
      setBusyRole(null);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400">
            <Globe2 className="h-4.5 w-4.5" strokeWidth={1.75} />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              Interactive International Project Map
            </h2>
            <p className="text-xs text-slate-500">
              Click any city hub to inspect the project and open the live workspace as its Client,
              Lead Contractor, or Mediator
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-400">
          <MapPin className="h-3 w-3" strokeWidth={2} />
          {GLOBAL_HUB_PROJECTS.length} Global Hubs Active
        </span>
      </div>

      {/* Quick City Selector Pills */}
      <div className="mb-4 flex flex-wrap gap-1.5">
        {GLOBAL_HUB_PROJECTS.map((hub) => {
          const active = hub.id === selectedHub.id;
          return (
            <button
              key={hub.id}
              type="button"
              onClick={() => setSelectedId(hub.id)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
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

      <div className={`grid gap-5 ${compact ? 'lg:grid-cols-12' : 'lg:grid-cols-12'}`}>
        {/* Interactive World Map Canvas */}
        <div className="lg:col-span-7 relative overflow-hidden rounded-xl border border-slate-200/80 bg-[#0B1120] p-3">
          <div className="relative aspect-[16/9] w-full">
            <svg
              viewBox="0 0 1000 460"
              className="h-full w-full"
              role="img"
              aria-label="Global project locations map"
            >
              {/* Subtle architectural latitude/longitude grid */}
              {[92, 184, 276, 368].map((y) => (
                <line
                  key={`lat-${y}`}
                  x1="0"
                  y1={y}
                  x2="1000"
                  y2={y}
                  stroke="#1E293B"
                  strokeWidth="0.75"
                  strokeDasharray="4 6"
                />
              ))}
              {[200, 400, 600, 800].map((x) => (
                <line
                  key={`lon-${x}`}
                  x1={x}
                  y1="0"
                  x2={x}
                  y2="460"
                  stroke="#1E293B"
                  strokeWidth="0.75"
                  strokeDasharray="4 6"
                />
              ))}

              {/* Simplified stylized continent silhouettes */}
              <g fill="#1E293B" stroke="#334155" strokeWidth="1">
                {/* North America */}
                <path d="M90,75 L255,60 L300,120 L265,185 L210,215 L155,195 L125,145 Z" />
                {/* South America */}
                <path d="M235,235 L310,245 L340,315 L295,405 L255,390 L230,305 Z" />
                {/* Europe */}
                <path d="M445,80 L575,65 L615,120 L565,165 L475,165 L445,130 Z" />
                {/* Africa */}
                <path d="M460,185 L575,180 L620,255 L585,375 L520,385 L470,295 L445,230 Z" />
                {/* Middle East & Asia */}
                <path d="M590,105 L825,85 L895,155 L845,240 L745,260 L665,220 L595,185 Z" />
                {/* Oceania */}
                <path d="M775,305 L890,305 L905,375 L815,385 L770,350 Z" />
              </g>

              {/* Connecting settlement arcs to selected hub */}
              {GLOBAL_HUB_PROJECTS.filter((h) => h.id !== selectedHub.id).map((hub) => (
                <line
                  key={`arc-${hub.id}`}
                  x1={(selectedHub.x / 100) * 1000}
                  y1={(selectedHub.y / 100) * 460}
                  x2={(hub.x / 100) * 1000}
                  y2={(hub.y / 100) * 460}
                  stroke="#10B981"
                  strokeOpacity="0.18"
                  strokeWidth="1"
                />
              ))}
            </svg>

            {/* Interactive Location Pins */}
            {GLOBAL_HUB_PROJECTS.map((hub) => {
              const active = hub.id === selectedHub.id;
              return (
                <button
                  key={hub.id}
                  type="button"
                  onClick={() => setSelectedId(hub.id)}
                  aria-label={`Select ${hub.city} project: ${hub.projectTitle}`}
                  style={{ left: `${hub.x}%`, top: `${hub.y}%` }}
                  className="group absolute -translate-x-1/2 -translate-y-1/2 focus:outline-none"
                >
                  <span
                    className={`flex h-3.5 w-3.5 items-center justify-center rounded-full transition ${
                      active
                        ? 'scale-125 bg-emerald-400 ring-4 ring-emerald-400/35'
                        : 'bg-slate-300 hover:scale-125 hover:bg-emerald-300 ring-2 ring-slate-900'
                    }`}
                  />
                  <span
                    className={`pointer-events-none absolute left-1/2 top-5 -translate-x-1/2 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
                      active
                        ? 'bg-emerald-600 text-white shadow'
                        : 'bg-slate-900/90 text-slate-300 opacity-85 group-hover:opacity-100'
                    }`}
                  >
                    {hub.city}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Hub Project & People In Charge */}
        <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50 p-4">
          <div>
            <div className="flex items-start gap-3">
              <img
                src={selectedHub.imageUrl}
                alt={`${selectedHub.city} — ${selectedHub.projectTitle}`}
                className="h-16 w-22 shrink-0 rounded-lg object-cover border border-slate-200/80"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
                  <Building2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {selectedHub.city} • {selectedHub.code}
                </div>
                <h3 className="mt-0.5 truncate text-sm font-bold text-slate-900">
                  {selectedHub.projectTitle}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatMoney(selectedHub.budgetCents, selectedHub.currency)}
                  </span>
                  <span>•</span>
                  <span>{selectedHub.stage}</span>
                </div>
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <Users className="h-3.5 w-3.5 text-emerald-400" strokeWidth={1.75} />
                People In Charge — Click to Open Workspace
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
                      className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-left transition hover:border-emerald-500/60 disabled:opacity-60"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={person.avatarUrl}
                          alt={person.name}
                          className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-slate-700"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-slate-900">
                            {person.name}
                          </div>
                          <div className="truncate text-[11px] text-slate-500">
                            {person.title}
                          </div>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600/15 px-2 py-1 text-[11px] font-semibold text-emerald-400">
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
