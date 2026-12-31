import { rustBridge } from '../core/RustBridge.ts';

export type NonRussianLanguage =
  | 'en'
  | 'ja'
  | 'zh'
  | 'ko'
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

export type ExtendedLanguage = Exclude<NonRussianLanguage, 'en' | 'ja' | 'zh' | 'ko'>;

export interface UiLocaleBundle {
  main: Record<string, string>;
  backend: Record<string, string>;
  templateCards?: Record<string, { name: string; description: string }>;
  templates?: Record<string, string>;
}

export const ALL_NON_RU_UI_LANGUAGES: readonly NonRussianLanguage[] = [
  'en', 'ja', 'zh', 'ko',
  'es', 'fr', 'de', 'pt', 'it', 'ar', 'hi', 'id', 'tr', 'vi',
  'hy', 'kk', 'uk', 'be', 'uz', 'az', 'ky', 'tg', 'tk', 'ro', 'ka',
];

export const EXTENDED_UI_LANGUAGES: readonly ExtendedLanguage[] = [
  'es', 'fr', 'de', 'pt', 'it', 'ar', 'hi', 'id', 'tr', 'vi',
  'hy', 'kk', 'uk', 'be', 'uz', 'az', 'ky', 'tg', 'tk', 'ro', 'ka',
];

const cache = new Map<string, UiLocaleBundle>();
const inflight = new Map<string, Promise<UiLocaleBundle | null>>();
const listeners = new Set<() => void>();

export function isNonRussianLanguage(lang: string): lang is NonRussianLanguage {
  return (ALL_NON_RU_UI_LANGUAGES as readonly string[]).includes(lang);
}

export function isExtendedLanguage(lang: string): lang is ExtendedLanguage {
  return (EXTENDED_UI_LANGUAGES as readonly string[]).includes(lang);
}

/**
 * In pure Node.js unit-test execution (no DOM/window), synchronously hydrates a UI locale JSON
 * from `src/locales/ui/{lang}.json` on first lookup so synchronous `t()`/`translate()` tests stay
 * 100% green while production WebView/browser builds ship ZERO uncompressed JS locale chunks.
 */
function tryHydrateNodeLocaleSync(lang: string): UiLocaleBundle | null {
  if (typeof window !== 'undefined') return null;
  const gProc = (globalThis as { process?: { getBuiltinModule?: (id: string) => unknown } }).process;
  if (typeof gProc?.getBuiltinModule !== 'function') return null;
  try {
    const fsMod = gProc.getBuiltinModule('node:fs') as {
      existsSync: (p: string) => boolean;
      readFileSync: (p: string, enc: string) => string;
    };
    const pathMod = gProc.getBuiltinModule('node:path') as {
      join: (...parts: string[]) => string;
      dirname: (p: string) => string;
    };
    const urlMod = gProc.getBuiltinModule('node:url') as {
      fileURLToPath: (u: string) => string;
    };
    const dir = pathMod.dirname(urlMod.fileURLToPath(import.meta.url));
    const fp = pathMod.join(dir, 'ui', `${lang}.json`);
    if (!fsMod.existsSync(fp)) return null;
    const parsed = JSON.parse(fsMod.readFileSync(fp, 'utf8')) as UiLocaleBundle;
    cache.set(lang, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function getDynamicUiLocale(lang: string): UiLocaleBundle | null {
  if (lang === 'ru' || !isNonRussianLanguage(lang)) return null;
  const hit = cache.get(lang);
  if (hit) return hit;
  return tryHydrateNodeLocaleSync(lang);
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

async function decodeGzipToText(buf: ArrayBuffer): Promise<string> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream unavailable');
  }
  const ds = new DecompressionStream('gzip');
  const stream = new Response(buf).body!.pipeThrough(ds);
  return await new Response(stream).text();
}

/**
 * Loads a single UI locale bundle on demand:
 * 1. Tauri Desktop / Android: native Rust `flate2` gzip decompression (`i18n_store.rs`) in < 1.5 ms.
 * 2. Browser preview (Vite dev/dist): fetches `/ui-locales/{lang}.json.gz` & decodes with DecompressionStream.
 * 3. Node.js tests: synchronous filesystem read via `tryHydrateNodeLocaleSync`.
 */
export async function loadUiLocale(lang: string): Promise<UiLocaleBundle | null> {
  if (lang === 'ru' || !isNonRussianLanguage(lang)) return null;
  const hit = cache.get(lang);
  if (hit) return hit;

  const running = inflight.get(lang);
  if (running) return running;

  const task = (async (): Promise<UiLocaleBundle | null> => {
    try {
      // 1. Primary native path (Windows / Linux / Android): Rust flate2 gzip store
      if (rustBridge.isAvailable()) {
        const rawJson = await rustBridge.getUiLocaleNative(lang);
        if (rawJson && rawJson.length > 2) {
          const parsed = JSON.parse(rawJson) as UiLocaleBundle;
          cache.set(lang, parsed);
          listeners.forEach((fn) => fn());
          return parsed;
        }
      }

      // 2. Browser preview path: fetch level-9 `.json.gz` asset and decode natively
      if (typeof fetch === 'function' && typeof window !== 'undefined') {
        const resp = await fetch(`/ui-locales/${lang}.json.gz`);
        if (resp.ok) {
          const text = await decodeGzipToText(await resp.arrayBuffer());
          const parsed = JSON.parse(text) as UiLocaleBundle;
          cache.set(lang, parsed);
          listeners.forEach((fn) => fn());
          return parsed;
        }
      }

      // 3. Pure Node.js fallback
      const nodeLoaded = tryHydrateNodeLocaleSync(lang);
      if (nodeLoaded) {
        listeners.forEach((fn) => fn());
        return nodeLoaded;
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
