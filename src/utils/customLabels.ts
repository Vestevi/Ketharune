import type { BuiltinLabel, CustomLabel, Label } from '../types/index.ts';
import { t, type Language } from '../i18n.ts';

export interface ResolvedLabel {
  id: Label;
  name: string;
  color: string;
  builtin: boolean;
}

export const BUILTIN_LABEL_DEFS: Array<{ id: BuiltinLabel; nameRu: string; color: string; dotClass: string }> = [
  { id: 'none', nameRu: 'Без метки', color: '#71717a', dotClass: 'bg-gray-300 dark:bg-gray-600' },
  { id: 'red', nameRu: 'Красный', color: '#ef4444', dotClass: 'bg-red-500' },
  { id: 'orange', nameRu: 'Оранжевый', color: '#f97316', dotClass: 'bg-orange-500' },
  { id: 'gold', nameRu: 'Жёлтый', color: '#eab308', dotClass: 'bg-yellow-500' },
  { id: 'green', nameRu: 'Зелёный', color: '#22c55e', dotClass: 'bg-emerald-500' },
  { id: 'blue', nameRu: 'Синий', color: '#3b82f6', dotClass: 'bg-blue-500' },
  { id: 'violet', nameRu: 'Фиолетовый', color: '#a855f7', dotClass: 'bg-purple-500' },
];

export const CUSTOM_LABEL_PALETTE: string[] = [
  '#ec4899', // pink
  '#f43f5e', // rose
  '#06b6d4', // cyan
  '#14b8a6', // teal
  '#84cc16', // lime
  '#f59e0b', // amber
  '#6366f1', // indigo
  '#8b5cf6', // violet
  '#d946ef', // fuchsia
  '#0ea5e9', // sky
  '#10b981', // emerald
  '#78716c', // stone
];

const BUILTIN_BY_ID = new Map<string, (typeof BUILTIN_LABEL_DEFS)[number]>(
  BUILTIN_LABEL_DEFS.map((d) => [d.id, d]),
);

export function sanitizeHexColor(raw: string, fallback = '#ec4899'): string {
  const s = (raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    const r = s[1], g = s[2], b = s[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = sanitizeHexColor(hex);
  const r = parseInt(clean.slice(1, 3), 16);
  const g = parseInt(clean.slice(3, 5), 16);
  const b = parseInt(clean.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getAllProjectLabels(
  customLabels: CustomLabel[] | undefined,
  lang: Language,
  includeNone = true,
): ResolvedLabel[] {
  const out: ResolvedLabel[] = [];
  for (const b of BUILTIN_LABEL_DEFS) {
    if (!includeNone && b.id === 'none') continue;
    out.push({
      id: b.id,
      name: b.id === 'none' ? '—' : t(lang, b.nameRu),
      color: b.color,
      builtin: true,
    });
  }
  if (Array.isArray(customLabels)) {
    for (const c of customLabels) {
      if (!c || !c.id || !c.name.trim()) continue;
      out.push({
        id: c.id,
        name: c.name.trim(),
        color: sanitizeHexColor(c.color),
        builtin: false,
      });
    }
  }
  return out;
}

export function resolveLabel(
  labelId: Label | undefined,
  customLabels: CustomLabel[] | undefined,
  lang: Language,
): ResolvedLabel {
  const id = (labelId || 'none').trim() || 'none';
  const b = BUILTIN_BY_ID.get(id);
  if (b) {
    return {
      id: b.id,
      name: b.id === 'none' ? '—' : t(lang, b.nameRu),
      color: b.color,
      builtin: true,
    };
  }
  const found = (customLabels || []).find((c) => c.id === id);
  if (found) {
    return {
      id: found.id,
      name: found.name.trim() || id,
      color: sanitizeHexColor(found.color),
      builtin: false,
    };
  }
  return {
    id: 'none',
    name: '—',
    color: '#71717a',
    builtin: true,
  };
}

export function getLabelColorHex(labelId: Label | undefined, customLabels?: CustomLabel[]): string | null {
  const id = (labelId || 'none').trim();
  if (!id || id === 'none') return null;
  const b = BUILTIN_BY_ID.get(id);
  if (b) return b.color;
  const found = (customLabels || []).find((c) => c.id === id);
  return found ? sanitizeHexColor(found.color) : null;
}

export function isBuiltinLabel(labelId: string): labelId is BuiltinLabel {
  return BUILTIN_BY_ID.has(labelId);
}
