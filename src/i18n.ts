import { trTemplateNode } from './templateNodeContent.ts';
import { trTemplateName } from './templateContent.ts';
import { trTemplateSynopsis } from './templateData.ts';
import { trTemplateCharacter } from './templateChars.ts';
import { trTemplatePlace } from './templatePlaces.ts';
import {
  getDynamicUiLocale,
  loadUiLocale,
  registerUiLocale,
  subscribeUiLocale,
  type UiLocaleBundle,
} from './locales/uiRegistry.ts';

export { loadUiLocale, registerUiLocale, subscribeUiLocale, type UiLocaleBundle };

export type CoreLanguage = 'ru' | 'en' | 'ja' | 'zh' | 'ko';
export type Language =
  | CoreLanguage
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

export function isRtlLanguage(lang: Language): boolean {
  return lang === 'ar';
}

export const LANGUAGES: Array<{ id: Language; label: string }> = [
  { id: 'ru', label: 'Русский' },
  { id: 'en', label: 'English' },
  { id: 'es', label: 'Español' },
  { id: 'fr', label: 'Français' },
  { id: 'de', label: 'Deutsch' },
  { id: 'pt', label: 'Português' },
  { id: 'it', label: 'Italiano' },
  { id: 'ar', label: 'العربية' },
  { id: 'hi', label: 'हिन्दी' },
  { id: 'id', label: 'Bahasa Indonesia' },
  { id: 'tr', label: 'Türkçe' },
  { id: 'vi', label: 'Tiếng Việt' },
  { id: 'ja', label: '日本語' },
  { id: 'zh', label: '中文' },
  { id: 'ko', label: '한국어' },
  { id: 'hy', label: 'Հայերեն' },
  { id: 'kk', label: 'Қазақша' },
  { id: 'uk', label: 'Українська' },
  { id: 'be', label: 'Беларуская' },
  { id: 'uz', label: 'Oʻzbekcha' },
  { id: 'az', label: 'Azərbaycanca' },
  { id: 'ky', label: 'Кыргызча' },
  { id: 'tg', label: 'Тоҷикӣ' },
  { id: 'tk', label: 'Türkmençe' },
  { id: 'ro', label: 'Română' },
  { id: 'ka', label: 'ქართული' },
];

const LOCALES: Record<Language, string> = {
  ru: 'ru-RU',
  en: 'en-US',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
  pt: 'pt-BR',
  it: 'it-IT',
  ar: 'ar-SA',
  hi: 'hi-IN',
  id: 'id-ID',
  tr: 'tr-TR',
  vi: 'vi-VN',
  ja: 'ja-JP',
  zh: 'zh-CN',
  ko: 'ko-KR',
  hy: 'hy-AM',
  kk: 'kk-KZ',
  uk: 'uk-UA',
  be: 'be-BY',
  uz: 'uz-UZ',
  az: 'az-AZ',
  ky: 'ky-KG',
  tg: 'tg-TJ',
  tk: 'tk-TM',
  ro: 'ro-RO',
  ka: 'ka-GE',
};

export function localeOf(lang: Language): string {
  return LOCALES[lang] || 'ru-RU';
}

export function formatNumber(lang: Language, value: number): string {
  return value.toLocaleString(localeOf(lang));
}

export function formatDateTime(lang: Language, value: Date | string): string {
  return new Date(value).toLocaleString(localeOf(lang));
}

export function formatTime(lang: Language, value: Date | string): string {
  return new Date(value).toLocaleTimeString(localeOf(lang), { hour: '2-digit', minute: '2-digit' });
}

export function trBackend(lang: Language, text: string): string {
  if (lang === 'ru' || !text) return text;
  const dyn = getDynamicUiLocale(lang)?.backend;
  const enFallback = lang === 'en' ? dyn : getDynamicUiLocale('en')?.backend;
  const dict = dyn || enFallback;
  if (!dict) return text;
  const exact = dict[text] ?? enFallback?.[text];
  if (exact) return exact;
  for (const key of Object.keys(dict)) {
    if (key.endsWith(': ') && text.startsWith(key)) return dict[key] + text.slice(key.length);
  }
  if (enFallback && dict !== enFallback) {
    for (const key of Object.keys(enFallback)) {
      if (key.endsWith(': ') && text.startsWith(key)) return enFallback[key] + text.slice(key.length);
    }
  }
  return text;
}

export function translate(lang: Language, text: string): string {
  if (lang === 'ru' || !text) return text;
  const lead = text.match(/^\s*/)?.[0] ?? '';
  const trail = text.match(/\s*$/)?.[0] ?? '';
  const key = text.trim();
  if (!key) return text;
  const dyn = getDynamicUiLocale(lang);
  const enBundle = lang === 'en' ? dyn : getDynamicUiLocale('en');
  const hit = dyn?.main?.[key] || enBundle?.main?.[key];
  if (hit) return lead + hit + trail;
  if (dyn?.templates?.[key]) return lead + dyn.templates[key] + trail;
  const nodeHit = trTemplateNode(lang, key);
  if (nodeHit !== key) return lead + nodeHit + trail;
  const nameHit = trTemplateName(lang, key);
  if (nameHit !== key) return lead + nameHit + trail;
  const synHit = trTemplateSynopsis(lang, key);
  if (synHit !== key) return lead + synHit + trail;
  const charHit = trTemplateCharacter(lang, key);
  if (charHit !== key) return lead + charHit + trail;
  const placeHit = trTemplatePlace(lang, key);
  if (placeHit !== key) return lead + placeHit + trail;
  return text;
}

export function t(lang: Language, key: string, params?: Record<string, string | number>): string {
  const base = translate(lang, key);
  if (!params) return base;
  return base.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

const originalText = new WeakMap<Text, string>();
const lastTranslatedText = new WeakMap<Text, string>();
const originalAttr = new WeakMap<Element, Map<string, string>>();
const lastTranslatedAttr = new WeakMap<Element, Map<string, string>>();
const textSkipSelector = '[data-i18n-ignore], [contenteditable="true"], textarea, script, style, code, pre, svg, canvas';
const attrSkipSelector = '[data-i18n-ignore], script, style, code, pre, svg, canvas';
const TRANSLATED_ATTRS = ['title', 'placeholder', 'aria-label', 'alt'] as const;

function restoreAll() {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
  let node: Text | null;
  while ((node = walker.nextNode() as Text | null)) {
    const original = originalText.get(node);
    if (original !== undefined && node.data === lastTranslatedText.get(node) && node.data !== original) {
      node.data = original;
    }
    lastTranslatedText.delete(node);
  }
  document.querySelectorAll('*').forEach((el) => {
    const attrs = originalAttr.get(el);
    const prev = lastTranslatedAttr.get(el);
    if (!attrs) return;
    attrs.forEach((value, name) => {
      if (el.getAttribute(name) === prev?.get(name) && el.getAttribute(name) !== value) {
        el.setAttribute(name, value);
      }
    });
    lastTranslatedAttr.delete(el);
  });
}

function translateNode(node: Node, lang: Language) {
  if (node.nodeType !== Node.TEXT_NODE) return;
  const text = node as Text;
  const parent = text.parentElement;
  if (!parent || parent.closest(textSkipSelector)) return;
  const current = text.data;
  if (lastTranslatedText.get(text) === current) return;
  const original = originalText.has(text) && current === lastTranslatedText.get(text)
    ? originalText.get(text)!
    : current;
  originalText.set(text, original);
  const next = translate(lang, original);
  lastTranslatedText.set(text, next);
  if (current !== next) text.data = next;
}

function translateAttrs(el: Element, lang: Language) {
  if (el.closest(attrSkipSelector)) return;
  let attrs = originalAttr.get(el);
  let prev = lastTranslatedAttr.get(el);
  for (const name of TRANSLATED_ATTRS) {
    const value = el.getAttribute(name);
    if (value === null) continue;
    if (prev?.get(name) === value) continue;
    if (!attrs) {
      attrs = new Map();
      originalAttr.set(el, attrs);
    }
    if (!prev) {
      prev = new Map();
      lastTranslatedAttr.set(el, prev);
    }
    attrs.set(name, value);
    const next = translate(lang, value);
    prev.set(name, next);
    if (value !== next) el.setAttribute(name, next);
  }
}

function walk(root: Node, lang: Language) {
  if (root.nodeType === Node.ELEMENT_NODE) translateAttrs(root as Element, lang);
  root.childNodes.forEach((child) => {
    translateNode(child, lang);
    if (child.nodeType === Node.ELEMENT_NODE) walk(child, lang);
  });
}

let currentLang: Language = 'ru';
let observer: MutationObserver | null = null;

export function installLanguageObserver(getLang: () => Language) {
  if (observer) {
    observer.disconnect();
    observer = null;
  }
  restoreAll();
  currentLang = getLang();
  document.documentElement.lang = currentLang;
  // Zero DOM observation overhead for native Russian UI
  if (currentLang === 'ru') {
    return () => {};
  }
  walk(document.body, currentLang);
  const pendingAdded = new Set<Node>();
  const pendingText = new Set<Node>();
  const pendingAttr = new Set<Element>();
  let flushRaf = 0;

  const flushMutations = () => {
    flushRaf = 0;
    const deadline = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 6;
    const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const lang = getLang();
    if (lang !== currentLang) {
      currentLang = lang;
      document.documentElement.lang = lang;
      pendingAdded.clear();
      pendingText.clear();
      pendingAttr.clear();
      restoreAll();
      if (lang === 'ru') {
        observer?.disconnect();
        observer = null;
        return;
      }
      walk(document.body, lang);
      return;
    }
    for (const node of pendingText) {
      pendingText.delete(node);
      if (node.isConnected) translateNode(node, currentLang);
      if (now() >= deadline) break;
    }
    for (const el of pendingAttr) {
      pendingAttr.delete(el);
      if (el.isConnected) translateAttrs(el, currentLang);
      if (now() >= deadline) break;
    }
    for (const n of pendingAdded) {
      pendingAdded.delete(n);
      if (n.isConnected) walk(n, currentLang);
      if (now() >= deadline) break;
    }
    if (pendingAdded.size > 0 || pendingText.size > 0 || pendingAttr.size > 0) {
      flushRaf = requestAnimationFrame(flushMutations);
    }
  };

  observer = new MutationObserver((records) => {
    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      if (record.type === 'characterData') {
        pendingText.add(record.target);
      } else if (record.type === 'attributes') {
        pendingAttr.add(record.target as Element);
      } else {
        record.addedNodes.forEach((n) => pendingAdded.add(n));
      }
    }
    if (!flushRaf) flushRaf = requestAnimationFrame(flushMutations);
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...TRANSLATED_ATTRS],
  });
  return () => {
    if (flushRaf) cancelAnimationFrame(flushRaf);
    observer?.disconnect();
    observer = null;
  };
}
