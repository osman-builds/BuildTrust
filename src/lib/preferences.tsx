import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  setActiveDisplayCurrencyPref,
  type DisplayCurrencyPreference,
} from './format';

export type ThemeMode = 'dark';
export type TextScale = 'standard' | 'large' | 'xlarge';

export interface AccessibilityPreferences {
  theme: ThemeMode;
  textScale: TextScale;
  highContrast: boolean;
  reduceMotion: boolean;
  displayCurrency: DisplayCurrencyPreference;
}

const STORAGE_KEY = 'buildtrust_a11y_prefs';

function getDefaultPrefs(): AccessibilityPreferences {
  const prefersReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    theme: 'dark',
    textScale: 'standard',
    highContrast: false,
    reduceMotion: prefersReduced,
    displayCurrency: 'deal',
  };
}

function loadStoredPrefs(): AccessibilityPreferences {
  const defaults = getDefaultPrefs();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AccessibilityPreferences>;
    return {
      theme: 'dark',
      textScale:
        parsed.textScale === 'large' || parsed.textScale === 'xlarge'
          ? parsed.textScale
          : 'standard',
      highContrast: Boolean(parsed.highContrast),
      reduceMotion: Boolean(parsed.reduceMotion),
      displayCurrency: parsed.displayCurrency || 'deal',
    };
  } catch {
    return defaults;
  }
}

interface PreferencesContextValue {
  prefs: AccessibilityPreferences;
  updatePrefs: (patch: Partial<AccessibilityPreferences>) => void;
  resetPrefs: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export const PreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefs] = useState<AccessibilityPreferences>(() => {
    const initial = loadStoredPrefs();
    setActiveDisplayCurrencyPref(initial.displayCurrency);
    return initial;
  });

  // Synchronize global display currency immediately on render so formatMoney() reflects state
  setActiveDisplayCurrencyPref(prefs.displayCurrency);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('dark');
    root.classList.toggle('high-contrast', prefs.highContrast);
    root.classList.toggle('reduce-motion', prefs.reduceMotion);
    root.dataset.textScale = prefs.textScale;
    setActiveDisplayCurrencyPref(prefs.displayCurrency);

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [prefs]);

  const updatePrefs = useCallback((patch: Partial<AccessibilityPreferences>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetPrefs = useCallback(() => {
    setPrefs(getDefaultPrefs());
  }, []);

  const contextValue = useMemo(
    () => ({ prefs, updatePrefs, resetPrefs }),
    [prefs, updatePrefs, resetPrefs]
  );

  return (
    <PreferencesContext.Provider value={contextValue}>
      {children}
    </PreferencesContext.Provider>
  );
};

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used within PreferencesProvider');
  }
  return ctx;
}
