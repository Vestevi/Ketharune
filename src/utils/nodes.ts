import type { Node } from '../types/index.ts';
import { t as translate, type Language } from '../i18n.ts';
import { extractCanvasUserText } from './canvasModel.ts';

/** Zero-width space prefix marks a default title that should be translated until user interacts */
const DEFAULT_PREFIX = '\u200B';

/** Mark a title as default (translatable until user interacts) */
export function markDefaultTitle(title: string): string {
  return DEFAULT_PREFIX + title;
}

/** Check if a title has the default prefix */
export function isDefaultTitle(title: string): boolean {
  return title.startsWith(DEFAULT_PREFIX);
}

/** Strip the default prefix from a title */
export function stripDefaultPrefix(title: string): string {
  return title.startsWith(DEFAULT_PREFIX) ? title.slice(DEFAULT_PREFIX.length) : title;
}

/**
 * Возвращает отображаемый заголовок узла.
 * Если заголовок имеет префикс \u200B — переводит на текущий язык.
 * После любого взаимодействия updateNode удаляет префикс.
 */
export function displayTitle(node: Node, lang: Language): string {
  if (isDefaultTitle(node.title)) {
    return translate(lang, stripDefaultPrefix(node.title));
  }
  return node.title;
}

/** Translate a raw title string for display (strips default prefix if present) */
export function displayTitleStr(title: string, lang: Language): string {
  if (isDefaultTitle(title)) {
    return translate(lang, stripDefaultPrefix(title));
  }
  return title;
}

const flatDocsCache = new WeakMap<readonly Node[], Node[]>();
const flatWithPathCache = new WeakMap<readonly Node[], DocEntry[]>();
const nodeOwnWordsCache = new WeakMap<Node, number>();
const nodeSubtreeWordsCache = new WeakMap<Node, number>();
const projectWordsCache = new WeakMap<readonly Node[], number>();

export function flattenDocuments(nodes: Node[]): Node[] {
  const cached = flatDocsCache.get(nodes);
  if (cached) return cached;
  const out: Node[] = [];
  const walk = (list: Node[]) => {
    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      if (n.kind === 'document') out.push(n);
      if (n.children.length) walk(n.children);
    }
  };
  walk(nodes);
  flatDocsCache.set(nodes, out);
  return out;
}

export function findNodeInTree(nodes: Node[], id: string): Node | null {
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.id === id) return n;
    if (n.children.length > 0) {
      const hit = findNodeInTree(n.children, id);
      if (hit) return hit;
    }
  }
  return null;
}

export interface DocEntry {
  node: Node;
  path: string[];
}

export function flattenWithPath(nodes: Node[]): DocEntry[] {
  const cached = flatWithPathCache.get(nodes);
  if (cached) return cached;
  const out: DocEntry[] = [];
  const walk = (list: Node[], trail: string[]) => {
    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      if (n.kind === 'document') out.push({ node: n, path: trail });
      if (n.children.length) walk(n.children, [...trail, n.title || 'Без названия']);
    }
  };
  walk(nodes, []);
  flatWithPathCache.set(nodes, out);
  return out;
}

export function countWords(text: string): number {
  if (!text) return 0;
  let count = 0;
  let inWord = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    const isSpace =
      c === 32 || c === 10 || c === 13 || c === 9 || c === 160 || c === 11 || c === 12 || c === 0x200b || c === 0xfeff || (c >= 0x2000 && c <= 0x200a) || c === 0x3000;
    if (isSpace) {
      inWord = false;
    } else if (!inWord) {
      inWord = true;
      count++;
    }
  }
  return count;
}

const NON_PROSE_EXTS = new Set([
  'canvas', 'json', 'geojson', 'csv', 'tsv', 'xml', 'opml', 'html', 'htm', 'xhtml',
  'css', 'scss', 'sass', 'less', 'js', 'mjs', 'cjs', 'jsx', 'ts', 'mts', 'tsx',
  'py', 'rs', 'c', 'h', 'cc', 'cpp', 'cxx', 'hpp', 'java', 'kt', 'kts', 'go',
  'rb', 'php', 'cs', 'swift', 'lua', 'sql', 'yaml', 'yml', 'toml', 'ini', 'cfg',
  'conf', 'env', 'properties', 'gradle', 'sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd',
  'svg', 'proto', 'graphql', 'gql', 'diff', 'patch', 'bib',
]);

/**
 * Strips leading YAML frontmatter (`--- ... ---`) and fenced code blocks so analytics
 * and word counts reflect ONLY human-written prose rather than schema/code parameters.
 */
export function stripFrontmatterAndCode(text: string): string {
  if (!text) return '';
  let out = text.replace(/^\uFEFF/, '');
  out = out.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '');
  out = out.replace(/```[\s\S]*?```/g, ' ');
  return out;
}

/**
 * Extracts ONLY user-authored prose text from any project node.
 * - For `.canvas` files: extracts text cards, group labels, and edge labels (zero JSON keys).
 * - For binary / code / data / config files: returns empty string for prose analytics.
 * - For Markdown/text documents: strips YAML frontmatter and fenced code blocks.
 */
export function extractNodeProseText(node: Node): string {
  if (node.kind !== 'document') return '';
  if (node.mediaKind === 'artboard') return '';
  if (node.assetPath && !node.content) return '';
  const rawExt = (node.fileExt || '').trim().replace(/^\.+/, '').toLowerCase();
  if (rawExt === 'canvas') {
    return extractCanvasUserText(node.content || '');
  }
  if (rawExt && NON_PROSE_EXTS.has(rawExt)) {
    return '';
  }
  return stripFrontmatterAndCode(node.content || '');
}

export function nodeOwnWordCount(node: Node): number {
  const cached = nodeOwnWordsCache.get(node);
  if (cached !== undefined) return cached;
  const count = node.kind === 'document' ? countWords(extractNodeProseText(node)) : 0;
  nodeOwnWordsCache.set(node, count);
  return count;
}

export function nodeWordCount(node: Node): number {
  const cached = nodeSubtreeWordsCache.get(node);
  if (cached !== undefined) return cached;
  let total = node.kind === 'document' ? nodeOwnWordCount(node) : 0;
  for (let i = 0; i < node.children.length; i++) {
    total += nodeWordCount(node.children[i]);
  }
  nodeSubtreeWordsCache.set(node, total);
  return total;
}

export function projectWordCount(nodes: Node[]): number {
  const cached = projectWordsCache.get(nodes);
  if (cached !== undefined) return cached;
  let total = 0;
  for (let i = 0; i < nodes.length; i++) {
    total += nodeWordCount(nodes[i]);
  }
  projectWordsCache.set(nodes, total);
  return total;
}

export const DOC_TYPES = ['prose', 'poem', 'prosePoem', 'screenplay', 'stage', 'comic', 'game', 'podcast', 'essay', 'letter', 'markdown'] as const;
export function safeDocType(t: string): Node['docType'] {
  return (DOC_TYPES as readonly string[]).includes(t) ? (t as Node['docType']) : 'prose';
}

export const STATUSES = ['idea', 'plan', 'draft', 'revision', 'done'] as const;
export function safeStatus(s: string): Node['status'] {
  return (STATUSES as readonly string[]).includes(s) ? (s as Node['status']) : 'idea';
}

export const LABELS = ['none', 'red', 'orange', 'gold', 'green', 'blue', 'violet'] as const;
export function safeLabel(l: string): Node['label'] {
  return (LABELS as readonly string[]).includes(l) ? (l as Node['label']) : 'none';
}

export function sanitizeNodes(nodes: Node[]): Node[] {
  let changed = false;
  const next = nodes.map((n) => {
    const dt = safeDocType(n.docType);
    const st = safeStatus(n.status);
    const lb = safeLabel(n.label);
    const ch = n.children.length > 0 ? sanitizeNodes(n.children) : n.children;
    if (dt === n.docType && st === n.status && lb === n.label && ch === n.children) {
      return n;
    }
    changed = true;
    return { ...n, docType: dt, status: st, label: lb, children: ch };
  });
  return changed ? next : nodes;
}

export const statusMeta: Record<string, { label: string; color: string }> = {
  idea: { label: 'Идея', color: 'bg-gray-400' },
  plan: { label: 'План', color: 'bg-blue-500' },
  draft: { label: 'Черновик', color: 'bg-yellow-500' },
  revision: { label: 'Правка', color: 'bg-orange-500' },
  done: { label: 'Готово', color: 'bg-green-500' },
};

export const labelColor: Record<string, string> = {
  none: 'bg-gray-300 dark:bg-gray-600',
  red: 'bg-red-500',
  orange: 'bg-orange-500',
  gold: 'bg-yellow-500',
  green: 'bg-green-500',
  blue: 'bg-blue-500',
  violet: 'bg-purple-500',
};

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}