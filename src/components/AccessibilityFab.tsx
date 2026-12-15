import React, { useEffect, useState } from 'react';
import {
  Accessibility,
  Contrast,
  Globe2,
  RotateCcw,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import {
  detectAutoLocalCurrency,
  SUPPORTED_CURRENCIES,
  type DisplayCurrencyPreference,
} from '../lib/format';
import { usePreferences, type TextScale } from '../lib/preferences';

export const AccessibilityFab: React.FC = () => {
  const { prefs, updatePrefs, resetPrefs } = usePreferences();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const autoLocalCode = detectAutoLocalCurrency();

  return (
    <>
      {/* Backdrop */}
      {open && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Dismiss accessibility settings backdrop"
          className="fixed inset-0 z-40 cursor-default border-0 bg-slate-950/25 p-0 backdrop-blur-[1px]"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Floating Left-Side Circular Accessibility & Display Trigger */}
      <div className="fixed left-3 bottom-20 md:left-4 md:bottom-6 z-50">
        {open && (
          <dialog
            open
            aria-modal="false"
            aria-labelledby="a11y-panel-title"
            className="relative m-0 mb-3 w-[calc(100vw-1.5rem)] max-w-xs rounded-2xl border border-slate-200 bg-white p-4 text-left text-inherit shadow-2xl ring-1 ring-slate-900/10"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Accessibility className="h-4.5 w-4.5" strokeWidth={1.75} />
                </div>
                <div>
                  <h2 id="a11y-panel-title" className="text-xs font-bold text-slate-900">
                    Accessibility &amp; Display
                  </h2>
                  <p className="text-[11px] text-slate-500">Saved locally on this device</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close accessibility and display settings"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="mt-3.5 space-y-4">
              {/* 1. Text Size */}
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 mb-1.5">
                  <Type className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
                  Text Size
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'standard', label: '100%' },
                      { id: 'large', label: '112%' },
                      { id: 'xlarge', label: '125%' },
                    ] as Array<{ id: TextScale; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={prefs.textScale === opt.id}
                      onClick={() => updatePrefs({ textScale: opt.id })}
                      className={`min-h-[34px] rounded-xl border text-xs font-semibold tabular-nums transition ${
                        prefs.textScale === opt.id
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. High Contrast & 4. Reduce Motion */}
              <div className="space-y-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.highContrast}
                  onClick={() => updatePrefs({ highContrast: !prefs.highContrast })}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <span className="flex items-center gap-2">
                    <Contrast className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
                    High Contrast Mode
                  </span>
                  <span
                    className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition ${
                      prefs.highContrast ? 'bg-emerald-600 justify-end' : 'bg-slate-300 justify-start'
                    }`}
                  >
                    <span className="h-4 w-4 rounded-full bg-white shadow-xs" />
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.reduceMotion}
                  onClick={() => updatePrefs({ reduceMotion: !prefs.reduceMotion })}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <span className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
                    Reduce Motion
                  </span>
                  <span
                    className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition ${
                      prefs.reduceMotion ? 'bg-emerald-600 justify-end' : 'bg-slate-300 justify-start'
                    }`}
                  >
                    <span className="h-4 w-4 rounded-full bg-white shadow-xs" />
                  </span>
                </button>
              </div>

              {/* 5. Preferred Display Currency (Opt-Out Base Currency) */}
              <div>
                <label
                  htmlFor="a11y-currency-select"
                  className="flex items-center gap-2 text-xs font-semibold text-slate-800 mb-1.5"
                >
                  <Globe2 className="h-4 w-4 text-emerald-600" strokeWidth={1.75} />
                  Preferred Display Currency
                </label>
                <select
                  id="a11y-currency-select"
                  value={prefs.displayCurrency}
                  onChange={(e) =>
                    updatePrefs({
                      displayCurrency: e.target.value as DisplayCurrencyPreference,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 outline-none focus:border-emerald-500"
                >
                  <option value="deal">Deal Currency (Exact Settlement)</option>
                  <option value="auto">Auto Local Currency ({autoLocalCode})</option>
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[10px] text-slate-500">
                  Opt out of deal currency for indicative viewing; exact settlement figures always
                  stay visible.
                </p>
              </div>

              <div className="flex justify-end border-t border-slate-100 pt-2.5">
                <button
                  type="button"
                  onClick={resetPrefs}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Reset Defaults
                </button>
              </div>
            </div>
          </dialog>
        )}

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label="Accessibility and display settings"
          title="Accessibility & Currency settings"
          className="flex h-11 w-11 md:h-12 md:w-12 items-center justify-center rounded-full bg-[#0F172A] text-emerald-400 shadow-xl shadow-slate-950/35 ring-2 ring-emerald-400/50 transition hover:scale-105 hover:bg-slate-800 active:scale-95"
        >
          {open ? (
            <X className="h-5 w-5 text-white" strokeWidth={2} />
          ) : (
            <Accessibility className="h-5 w-5" strokeWidth={2} />
          )}
        </button>
      </div>
    </>
  );
};
