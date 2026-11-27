import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { translate, type Lang, type StringKey } from '../i18n/strings';
import { readJSON, writeJSON } from './storage';

export type Graphics = 'low' | 'medium' | 'high' | '2d';

export interface Settings {
  lang: Lang;
  theme: 'dark' | 'light';
  graphics: Graphics;
  sound: boolean;
  autoCamera: boolean;
  reducedMotion: boolean;
  animSpeed: 0.5 | 1 | 2;
  voice: boolean;
}

const prefersReduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const DEFAULT_SETTINGS: Settings = {
  lang: 'kk',
  theme: 'dark',
  graphics: 'medium',
  sound: true,
  autoCamera: false,
  reducedMotion: !!prefersReduced,
  animSpeed: 1,
  voice: false,
};

interface Ctx {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  t: (key: StringKey, vars?: Record<string, string | number>) => string;
}

const SettingsContext = createContext<Ctx | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => ({ ...DEFAULT_SETTINGS, ...readJSON('tq.settings', {}) }));
  useEffect(() => {
    writeJSON('tq.settings', settings);
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.lang = settings.lang;
    document.documentElement.classList.toggle('reduced-motion', settings.reducedMotion);
  }, [settings]);
  const value = useMemo<Ctx>(
    () => ({
      settings,
      update: (patch) => setSettings((s) => ({ ...s, ...patch })),
      t: (key, vars) => translate(settings.lang, key, vars),
    }),
    [settings],
  );
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('SettingsProvider missing');
  return ctx;
}
