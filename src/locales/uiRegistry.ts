export type ExtendedLanguage =
  | 'es'
  | 'fr'
  | 'de'
  | 'pt'
  | 'it'
  | 'ar'
  | 'hi'
  | 'id'
  | 'tr'
  | 'vi'
  | 'hy'
  | 'kk'
  | 'uk'
  | 'be'
  | 'uz'
  | 'az'
  | 'ky'
  | 'tg'
  | 'tk'
  | 'ro'
  | 'ka';

export interface UiLocaleBundle {
  main: Record<string, string>;
  backend: Record<string, string>;
  templateCards?: Record<string, { name: string; description: string }>;
  templates?: Record<string, string>;
}

export const EXTENDED_UI_LANGUAGES: readonly ExtendedLanguage[] = [
  'es', 'fr', 'de', 'pt', 'it', 'ar', 'hi', 'id', 'tr', 'vi',
  'hy', 'kk', 'uk', 'be', 'uz', 'az', 'ky', 'tg', 'tk', 'ro', 'ka',
];

const cache = new Map<string, UiLocaleBundle>();
const inflight = new Map<string, Promise<UiLocaleBundle | null>>();
const listeners = new Set<() => void>();

export function isExtendedLanguage(lang: string): lang is ExtendedLanguage {
  return (EXTENDED_UI_LANGUAGES as readonly string[]).includes(lang);
}

export function getDynamicUiLocale(lang: string): UiLocaleBundle | null {
  return cache.get(lang) ?? null;
}

export function registerUiLocale(lang: string, bundle: UiLocaleBundle): void {
  cache.set(lang, bundle);
  listeners.forEach((fn) => fn());
}

export function subscribeUiLocale(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export async function loadUiLocale(lang: string): Promise<UiLocaleBundle | null> {
  if (!isExtendedLanguage(lang)) return null;
  const hit = cache.get(lang);
  if (hit) return hit;

  const running = inflight.get(lang);
  if (running) return running;

  const task = (async (): Promise<UiLocaleBundle | null> => {
    try {
      let mod: { default: UiLocaleBundle };
      switch (lang) {
        case 'es': mod = (await import('./ui/es.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'fr': mod = (await import('./ui/fr.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'de': mod = (await import('./ui/de.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'pt': mod = (await import('./ui/pt.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'it': mod = (await import('./ui/it.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'ar': mod = (await import('./ui/ar.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'hi': mod = (await import('./ui/hi.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'id': mod = (await import('./ui/id.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'tr': mod = (await import('./ui/tr.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'vi': mod = (await import('./ui/vi.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'hy': mod = (await import('./ui/hy.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'kk': mod = (await import('./ui/kk.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'uk': mod = (await import('./ui/uk.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'be': mod = (await import('./ui/be.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'uz': mod = (await import('./ui/uz.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'az': mod = (await import('./ui/az.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'ky': mod = (await import('./ui/ky.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'tg': mod = (await import('./ui/tg.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'tk': mod = (await import('./ui/tk.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'ro': mod = (await import('./ui/ro.json')) as unknown as { default: UiLocaleBundle }; break;
        case 'ka': mod = (await import('./ui/ka.json')) as unknown as { default: UiLocaleBundle }; break;
        default: return null;
      }
      if (mod?.default) {
        cache.set(lang, mod.default);
        listeners.forEach((fn) => fn());
        return mod.default;
      }
      return null;
    } catch {
      return null;
    } finally {
      inflight.delete(lang);
    }
  })();

  inflight.set(lang, task);
  return task;
}
