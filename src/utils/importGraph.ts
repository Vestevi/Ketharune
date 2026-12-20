import { t, type Language } from '../i18n.ts';

export interface ImportNode {
  id: string;
  title: string;
  kind: string;
  tags: string[];
  x?: number;
  y?: number;
  z?: number;
}
export interface ImportEdge { source: string; target: string; kind: string }
export interface ImportData { schemaVersion: number; scope: string; nodes: ImportNode[]; edges: ImportEdge[] }
export interface ImportPlan {
  nodes: number;
  edges: number;
  duplicates: number;
  skippedEdges: number;
  kinds: Record<string, number>;
  hasPositions: boolean;
}
export type ParseResult = { ok: true; data: ImportData; plan: ImportPlan } | { ok: false; error: string };

export const IMPORT_MAX_BYTES = 100 * 1024 * 1024;
export const IMPORT_MAX_NODES = 100_000;
export const IMPORT_MAX_EDGES = 500_000;

export function normalizeTitle(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

function utf8ByteLength(s: string, limit: number): number {
  if (s.length * 3 <= limit) return s.length;
  let bytes = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      bytes += 4;
      i++;
    } else bytes += 3;
    if (bytes > limit) return bytes;
  }
  return bytes;
}

function asFinite(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

export function parseImport(text: string, existingTitles: Set<string>, maxBytes = IMPORT_MAX_BYTES, lang: Language = 'ru'): ParseResult {
  if (text.length > maxBytes || utf8ByteLength(text, maxBytes) > maxBytes) {
    return { ok: false, error: t(lang, 'Файл слишком большой') };
  }
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false, error: t(lang, 'Некорректный JSON') }; }
  if (!raw || typeof raw !== 'object') return { ok: false, error: t(lang, 'Ожидался объект') };
  const o = raw as Record<string, unknown>;
  const schemaVersion = typeof o.schemaVersion === 'number' ? o.schemaVersion : 0;
  if (schemaVersion > 1) return { ok: false, error: t(lang, 'Неподдерживаемая версия схемы') };
  if (!Array.isArray(o.nodes) || !Array.isArray(o.edges)) return { ok: false, error: t(lang, 'Отсутствуют nodes/edges') };
  if (o.nodes.length > IMPORT_MAX_NODES) return { ok: false, error: t(lang, 'Слишком много узлов') };
  if (o.edges.length > IMPORT_MAX_EDGES) return { ok: false, error: t(lang, 'Слишком много связей') };

  const nodes: ImportNode[] = [];
  const ids = new Set<string>();
  const kinds: Record<string, number> = {};
  let duplicates = 0;
  let positionedCount = 0;
  for (const n of o.nodes) {
    if (!n || typeof n !== 'object') return { ok: false, error: t(lang, 'Некорректный узел') };
    const no = n as Record<string, unknown>;
    if (typeof no.id !== 'string' || !no.id) return { ok: false, error: t(lang, 'Узел без id/title') };
    // Support both Ketharune Graph JSON (title) and Canvas JSON (file / text)
    const rawTitle = typeof no.title === 'string'
      ? no.title
      : typeof no.file === 'string'
        ? no.file.replace(/\.md$/i, '').split('/').pop() || no.file
        : typeof no.text === 'string'
          ? no.text.split('\n')[0]
          : undefined;
    if (typeof rawTitle !== 'string') return { ok: false, error: t(lang, 'Узел без id/title') };
    if (ids.has(no.id)) return { ok: false, error: t(lang, 'Дубликат id: {id}', { id: no.id }) };
    ids.add(no.id);
    const kind = typeof no.kind === 'string' ? no.kind : 'doc';
    kinds[kind] = (kinds[kind] || 0) + 1;
    const tags = Array.isArray(no.tags) ? no.tags.filter((t): t is string => typeof t === 'string') : [];
    const x = asFinite(no.x);
    const y = asFinite(no.y);
    const z = asFinite(no.z);
    if (x !== undefined && y !== undefined) positionedCount++;
    nodes.push({ id: no.id, title: rawTitle.slice(0, 200), kind, tags, x, y, z });
    if (existingTitles.has(normalizeTitle(rawTitle))) duplicates++;
  }
  const edges: ImportEdge[] = [];
  let skippedEdges = 0;
  const seen = new Set<string>();
  for (const e of o.edges) {
    if (!e || typeof e !== 'object') { skippedEdges++; continue; }
    const eo = e as Record<string, unknown>;
    const src = typeof eo.source === 'string' ? eo.source : typeof eo.fromNode === 'string' ? eo.fromNode : null;
    const tgt = typeof eo.target === 'string' ? eo.target : typeof eo.toNode === 'string' ? eo.toNode : null;
    if (!src || !tgt || !ids.has(src) || !ids.has(tgt)) { skippedEdges++; continue; }
    const kind = eo.kind === 'tag' ? 'tag' : 'link';
    const key = `${kind}:${src}->${tgt}`;
    if (seen.has(key)) { skippedEdges++; continue; }
    seen.add(key);
    edges.push({ source: src, target: tgt, kind });
  }
  return {
    ok: true,
    data: { schemaVersion, scope: typeof o.scope === 'string' ? o.scope : 'unknown', nodes, edges },
    plan: { nodes: nodes.length, edges: edges.length, duplicates, skippedEdges, kinds, hasPositions: positionedCount > 0 },
  };
}
