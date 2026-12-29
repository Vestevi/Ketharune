/**
 * JSON Canvas 1.0 data model, parser, serializer, edge routing, and graph/text extractors.
 * Compatible with open .canvas JSON files (nodes: text | file | link | group, edges).
 */

export type CanvasSide = 'top' | 'right' | 'bottom' | 'left';
export type CanvasEnd = 'none' | 'arrow';
export type CanvasBgStyle = 'cover' | 'ratio' | 'repeat';

export interface CanvasBaseNode {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
  /** Optional custom display title for text, file, or link cards (JSON Canvas extension) */
  title?: string;
}

export interface TextCanvasNode extends CanvasBaseNode {
  type: 'text';
  text: string;
}

export interface FileCanvasNode extends CanvasBaseNode {
  type: 'file';
  file: string;
  subpath?: string;
}

export interface LinkCanvasNode extends CanvasBaseNode {
  type: 'link';
  url: string;
}

export interface GroupCanvasNode extends CanvasBaseNode {
  type: 'group';
  label?: string;
  background?: string;
  backgroundStyle?: CanvasBgStyle;
}

export type CanvasNode = TextCanvasNode | FileCanvasNode | LinkCanvasNode | GroupCanvasNode;

export interface CanvasEdge {
  id: string;
  fromNode: string;
  fromSide?: CanvasSide;
  fromEnd?: CanvasEnd;
  toNode: string;
  toSide?: CanvasSide;
  toEnd?: CanvasEnd;
  color?: string;
  label?: string;
}

export interface CanvasDocument {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

export const CANVAS_PRESET_COLORS: Array<{ id: string; hex: string; name: string }> = [
  { id: '1', hex: '#ef4444', name: 'Красный' },
  { id: '2', hex: '#f97316', name: 'Оранжевый' },
  { id: '3', hex: '#eab308', name: 'Жёлтый' },
  { id: '4', hex: '#22c55e', name: 'Зелёный' },
  { id: '5', hex: '#06b6d4', name: 'Голубой' },
  { id: '6', hex: '#a855f7', name: 'Фиолетовый' },
];

const COLOR_MAP: Record<string, string> = Object.fromEntries(
  CANVAS_PRESET_COLORS.map((c) => [c.id, c.hex]),
);

export function resolveCanvasColor(color?: string): string | null {
  if (!color || typeof color !== 'string') return null;
  const trimmed = color.trim();
  if (!trimmed) return null;
  if (COLOR_MAP[trimmed]) return COLOR_MAP[trimmed];
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) return trimmed;
  return null;
}

function asFinite(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function isSide(v: unknown): v is CanvasSide {
  return v === 'top' || v === 'right' || v === 'bottom' || v === 'left';
}

function isEnd(v: unknown): v is CanvasEnd {
  return v === 'none' || v === 'arrow';
}

export function makeCanvasId(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return (
    Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, '0') +
    Date.now().toString(16).slice(-8)
  );
}

export function parseCanvasJson(raw: string): CanvasDocument {
  if (!raw || !raw.trim()) return { nodes: [], edges: [] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { nodes: [], edges: [] };
  }
  if (!parsed || typeof parsed !== 'object') return { nodes: [], edges: [] };
  const obj = parsed as { nodes?: unknown; edges?: unknown };
  const rawNodes = Array.isArray(obj.nodes) ? obj.nodes : [];
  const rawEdges = Array.isArray(obj.edges) ? obj.edges : [];

  const nodes: CanvasNode[] = [];
  for (let i = 0; i < rawNodes.length; i++) {
    const item = rawNodes[i];
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : makeCanvasId();
    const x = asFinite(r.x, i * 40);
    const y = asFinite(r.y, i * 24);
    const width = Math.max(40, asFinite(r.width, 280));
    const height = Math.max(40, asFinite(r.height, 160));
    const color = typeof r.color === 'string' && r.color.trim() ? r.color.trim() : undefined;
    const title = typeof r.title === 'string' && r.title.trim() ? r.title.trim() : undefined;
    const type = typeof r.type === 'string' ? r.type : 'text';

    if (type === 'file') {
      const node: FileCanvasNode = {
        id,
        type: 'file',
        file: typeof r.file === 'string' ? r.file : '',
        x,
        y,
        width,
        height,
        ...(color ? { color } : {}),
        ...(title ? { title } : {}),
        ...(typeof r.subpath === 'string' && r.subpath ? { subpath: r.subpath } : {}),
      };
      nodes.push(node);
    } else if (type === 'link') {
      nodes.push({
        id,
        type: 'link',
        url: typeof r.url === 'string' ? r.url : '',
        x,
        y,
        width,
        height,
        ...(color ? { color } : {}),
        ...(title ? { title } : {}),
      });
    } else if (type === 'group') {
      const bgStyle = r.backgroundStyle;
      nodes.push({
        id,
        type: 'group',
        x,
        y,
        width: Math.max(120, width),
        height: Math.max(100, height),
        ...(color ? { color } : {}),
        ...(typeof r.label === 'string' ? { label: r.label } : {}),
        ...(typeof r.background === 'string' ? { background: r.background } : {}),
        ...(bgStyle === 'cover' || bgStyle === 'ratio' || bgStyle === 'repeat'
          ? { backgroundStyle: bgStyle }
          : {}),
      });
    } else {
      nodes.push({
        id,
        type: 'text',
        text: typeof r.text === 'string' ? r.text : '',
        x,
        y,
        width,
        height,
        ...(color ? { color } : {}),
        ...(title ? { title } : {}),
      });
    }
  }

  const edges: CanvasEdge[] = [];
  for (let i = 0; i < rawEdges.length; i++) {
    const item = rawEdges[i];
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const fromNode = typeof r.fromNode === 'string' ? r.fromNode : '';
    const toNode = typeof r.toNode === 'string' ? r.toNode : '';
    if (!fromNode || !toNode) continue;
    edges.push({
      id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : makeCanvasId(),
      fromNode,
      ...(isSide(r.fromSide) ? { fromSide: r.fromSide } : {}),
      ...(isEnd(r.fromEnd) ? { fromEnd: r.fromEnd } : {}),
      toNode,
      ...(isSide(r.toSide) ? { toSide: r.toSide } : {}),
      ...(isEnd(r.toEnd) ? { toEnd: r.toEnd } : {}),
      ...(typeof r.color === 'string' && r.color.trim() ? { color: r.color.trim() } : {}),
      ...(typeof r.label === 'string' && r.label ? { label: r.label } : {}),
    });
  }

  return { nodes, edges };
}

export function serializeCanvasJson(doc: CanvasDocument): string {
  const cleanNodes = doc.nodes.map((n) => {
    const base: Record<string, unknown> = {
      id: n.id,
      type: n.type,
      x: Math.round(n.x),
      y: Math.round(n.y),
      width: Math.round(n.width),
      height: Math.round(n.height),
    };
    if (n.color) base.color = n.color;
    if (n.type !== 'group' && n.title && n.title.trim()) base.title = n.title.trim();
    if (n.type === 'text') {
      base.text = n.text;
    } else if (n.type === 'file') {
      base.file = n.file;
      if (n.subpath) base.subpath = n.subpath;
    } else if (n.type === 'link') {
      base.url = n.url;
    } else if (n.type === 'group') {
      if (n.label) base.label = n.label;
      if (n.background) base.background = n.background;
      if (n.backgroundStyle) base.backgroundStyle = n.backgroundStyle;
    }
    return base;
  });

  const cleanEdges = doc.edges.map((e) => {
    const out: Record<string, unknown> = {
      id: e.id,
      fromNode: e.fromNode,
      fromSide: e.fromSide || 'right',
      toNode: e.toNode,
      toSide: e.toSide || 'left',
    };
    if (e.fromEnd) out.fromEnd = e.fromEnd;
    if (e.toEnd) out.toEnd = e.toEnd;
    if (e.color) out.color = e.color;
    if (e.label) out.label = e.label;
    return out;
  });

  return JSON.stringify({ nodes: cleanNodes, edges: cleanEdges }, null, 2);
}

const WIKILINK_RE = /\[\[([^\]]+)\]\]/g;

export interface CanvasGraphLinks {
  /** Every file referenced by a type='file' card inside this canvas */
  fileRefs: string[];
  /** Every edge connecting two type='file' cards inside this canvas */
  filePairs: Array<[string, string]>;
  /** Every [[wikilink]] written inside type='text' cards */
  textWikilinks: string[];
}

export function extractCanvasGraphLinks(raw: string): CanvasGraphLinks {
  const doc = parseCanvasJson(raw);
  const fileRefs: string[] = [];
  const fileById = new Map<string, string>();
  const textWikilinks: string[] = [];

  for (const n of doc.nodes) {
    if (n.type === 'file' && n.file && n.file.trim()) {
      const f = n.file.trim();
      fileRefs.push(f);
      fileById.set(n.id, f);
    } else if (n.type === 'text' && n.text && n.text.indexOf('[[') !== -1) {
      WIKILINK_RE.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = WIKILINK_RE.exec(n.text))) {
        const target = m[1].split('|')[0].split('#')[0].trim();
        if (target) textWikilinks.push(target);
      }
    }
  }

  const filePairs: Array<[string, string]> = [];
  for (const e of doc.edges) {
    const srcFile = fileById.get(e.fromNode);
    const dstFile = fileById.get(e.toNode);
    if (srcFile && dstFile && srcFile !== dstFile) {
      filePairs.push([srcFile, dstFile]);
    }
  }

  return { fileRefs, filePairs, textWikilinks };
}

/**
 * Extracts ONLY human-authored text from a .canvas document (text cards, group labels, edge labels).
 * NEVER includes JSON schema keys like "file", "width", "height", "type", "color", "nodes", "edges".
 */
export function extractCanvasUserText(raw: string): string {
  const doc = parseCanvasJson(raw);
  const parts: string[] = [];
  for (const n of doc.nodes) {
    if (n.type !== 'group' && n.title && n.title.trim()) parts.push(n.title.trim());
    if (n.type === 'text' && n.text.trim()) parts.push(n.text.trim());
    else if (n.type === 'group' && n.label && n.label.trim()) parts.push(n.label.trim());
  }
  for (const e of doc.edges) {
    if (e.label && e.label.trim()) parts.push(e.label.trim());
  }
  return parts.join('\n\n');
}

export function getSideAnchor(node: CanvasBaseNode, side: CanvasSide): { x: number; y: number } {
  switch (side) {
    case 'top': return { x: node.x + node.width / 2, y: node.y };
    case 'right': return { x: node.x + node.width, y: node.y + node.height / 2 };
    case 'bottom': return { x: node.x + node.width / 2, y: node.y + node.height };
    case 'left': return { x: node.x, y: node.y + node.height / 2 };
  }
}

export function pickClosestSide(from: CanvasBaseNode, to: CanvasBaseNode): { fromSide: CanvasSide; toSide: CanvasSide } {
  const fx = from.x + from.width / 2;
  const fy = from.y + from.height / 2;
  const tx = to.x + to.width / 2;
  const ty = to.y + to.height / 2;
  const dx = tx - fx;
  const dy = ty - fy;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? { fromSide: 'right', toSide: 'left' } : { fromSide: 'left', toSide: 'right' };
  }
  return dy >= 0 ? { fromSide: 'bottom', toSide: 'top' } : { fromSide: 'top', toSide: 'bottom' };
}

export interface ComputedEdgePath {
  d: string;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  mx: number;
  my: number;
  fromSide: CanvasSide;
  toSide: CanvasSide;
}

export function computeEdgePath(
  fromNode: CanvasBaseNode,
  toNode: CanvasBaseNode,
  fromSideOpt?: CanvasSide,
  toSideOpt?: CanvasSide,
): ComputedEdgePath {
  const auto = pickClosestSide(fromNode, toNode);
  const fromSide = fromSideOpt ?? auto.fromSide;
  const toSide = toSideOpt ?? auto.toSide;
  const s = getSideAnchor(fromNode, fromSide);
  const t = getSideAnchor(toNode, toSide);
  const dist = Math.hypot(t.x - s.x, t.y - s.y);
  const handle = Math.max(48, Math.min(200, dist * 0.42));

  const dirVec = (side: CanvasSide): [number, number] => {
    switch (side) {
      case 'top': return [0, -1];
      case 'right': return [1, 0];
      case 'bottom': return [0, 1];
      case 'left': return [-1, 0];
    }
  };
  const [vx1, vy1] = dirVec(fromSide);
  const [vx2, vy2] = dirVec(toSide);
  const c1x = s.x + vx1 * handle;
  const c1y = s.y + vy1 * handle;
  const c2x = t.x + vx2 * handle;
  const c2y = t.y + vy2 * handle;

  // Midpoint at t = 0.5 on cubic Bezier
  const mx = 0.125 * s.x + 0.375 * c1x + 0.375 * c2x + 0.125 * t.x;
  const my = 0.125 * s.y + 0.375 * c1y + 0.375 * c2y + 0.125 * t.y;

  return {
    d: `M ${s.x} ${s.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${t.x} ${t.y}`,
    sx: s.x,
    sy: s.y,
    tx: t.x,
    ty: t.y,
    mx,
    my,
    fromSide,
    toSide,
  };
}

export function isNodeInsideGroup(child: CanvasBaseNode, group: CanvasBaseNode): boolean {
  const cx = child.x + child.width / 2;
  const cy = child.y + child.height / 2;
  return cx >= group.x && cx <= group.x + group.width && cy >= group.y && cy <= group.y + group.height;
}

export function getCanvasBounds(nodes: CanvasNode[]): { minX: number; minY: number; maxX: number; maxY: number } | null {
  if (nodes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    if (n.x < minX) minX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.x + n.width > maxX) maxX = n.x + n.width;
    if (n.y + n.height > maxY) maxY = n.y + n.height;
  }
  return { minX, minY, maxX, maxY };
}

export interface CanvasSnapGuide {
  axis: 'x' | 'y';
  coord: number;
  start: number;
  end: number;
}

export interface SmartSnapResult {
  dx: number;
  dy: number;
  guides: CanvasSnapGuide[];
}

/**
 * Computes studio-style soft magnetic alignment guides between a moving box
 * and nearby static cards (checking left/center/right and top/middle/bottom).
 * Returns exact pixel snap deltas (`dx`, `dy`) and visual guide segments.
 */
export function computeSmartAlignSnap(
  moving: { x: number; y: number; width: number; height: number },
  staticNodes: readonly CanvasBaseNode[],
  threshold = 6,
): SmartSnapResult {
  if (staticNodes.length === 0 || threshold <= 0) {
    return { dx: 0, dy: 0, guides: [] };
  }

  const mX = [moving.x, moving.x + moving.width / 2, moving.x + moving.width];
  const mY = [moving.y, moving.y + moving.height / 2, moving.y + moving.height];

  let bestAbsX = threshold + 0.001;
  let bestDx = 0;
  let bestGuideX: CanvasSnapGuide | null = null;

  let bestAbsY = threshold + 0.001;
  let bestDy = 0;
  let bestGuideY: CanvasSnapGuide | null = null;

  for (const st of staticNodes) {
    const sX = [st.x, st.x + st.width / 2, st.x + st.width];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const diff = sX[j] - mX[i];
        const abs = Math.abs(diff);
        if (abs < bestAbsX) {
          bestAbsX = abs;
          bestDx = diff;
          bestGuideX = {
            axis: 'x',
            coord: sX[j],
            start: Math.min(moving.y, st.y) - 24,
            end: Math.max(moving.y + moving.height, st.y + st.height) + 24,
          };
        }
      }
    }

    const sY = [st.y, st.y + st.height / 2, st.y + st.height];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const diff = sY[j] - mY[i];
        const abs = Math.abs(diff);
        if (abs < bestAbsY) {
          bestAbsY = abs;
          bestDy = diff;
          bestGuideY = {
            axis: 'y',
            coord: sY[j],
            start: Math.min(moving.x, st.x) - 24,
            end: Math.max(moving.x + moving.width, st.x + st.width) + 24,
          };
        }
      }
    }
  }

  const guides: CanvasSnapGuide[] = [];
  if (bestGuideX) {
    guides.push({
      ...bestGuideX,
      start: Math.min(moving.y + bestDy, bestGuideX.start + 24) - 24,
      end: Math.max(moving.y + bestDy + moving.height, bestGuideX.end - 24) + 24,
    });
  }
  if (bestGuideY) {
    guides.push({
      ...bestGuideY,
      start: Math.min(moving.x + bestDx, bestGuideY.start + 24) - 24,
      end: Math.max(moving.x + bestDx + moving.width, bestGuideY.end - 24) + 24,
    });
  }

  return { dx: bestDx, dy: bestDy, guides };
}
