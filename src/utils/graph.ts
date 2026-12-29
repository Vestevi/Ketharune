import type { CardLink, Node } from '../types';
import { t, type Language } from '../i18n.ts';
import { extractCanvasGraphLinks } from './canvasModel.ts';

export type GKind = 'doc' | 'tag' | 'ghost' | 'folder';

export interface GNode {
  id: string;
  title: string;
  kind: GKind;
  docId?: string;
  tags: string[];
  folder: string;
  docType?: string;
  status?: string;
  label?: string;
  degree: number;
  x: number;
  y: number;
}

export interface GEdge {
  id: string;
  source: string;
  target: string;
  kind: 'link' | 'tag' | 'folder' | 'nest';
}

export interface GraphModel {
  nodes: GNode[];
  edges: GEdge[];
  byId: Map<string, GNode>;
}

export interface BuildOptions {
  includeTags: boolean;
  includeGhosts: boolean;
  includeFolders?: boolean;
  includeNesting?: boolean;
  cardLinks?: CardLink[];
}

const LINK_RE = /!?\[\[([^\]]+)\]\]/g;
const MD_LINK_RE = /!?\[[^\]]*\]\(([^)]+)\)/g;
const TAG_RE = /(^|[\s(])#([^\s#.,;:!?()[\]{}]+)/g;

export function extractMarkdownLinks(content: string): string[] {
  const out: string[] = [];
  if (!content || content.indexOf('](') === -1) return out;
  let m: RegExpExecArray | null;
  MD_LINK_RE.lastIndex = 0;
  while ((m = MD_LINK_RE.exec(content))) {
    let raw = m[1].trim().replace(/^<|>$/g, '');
    if (!raw || raw.startsWith('#') || /^(https?:|mailto:|tel:|data:|file:)/i.test(raw)) continue;
    raw = raw.split('#')[0].split('?')[0].trim();
    try { raw = decodeURIComponent(raw); } catch { /* keep raw */ }
    if (raw) out.push(raw);
  }
  return out;
}

function normVaultPath(s: string): string {
  return normalizeTitle(s.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\s*\/\s*/g, '/'));
}

function extractNoteAliases(notes?: string): string[] {
  if (!notes) return [];
  const out: string[] = [];
  const lines = notes.split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*aliases\s*:\s*(.+)$/i);
    if (!m) continue;
    const raw = m[1].trim().replace(/^\[|\]$/g, '');
    for (const part of raw.split(',')) {
      const cleaned = part.trim().replace(/^["']|["']$/g, '');
      if (cleaned) out.push(cleaned);
    }
  }
  return out;
}

export function normalizeTitle(s: string): string {
  return s.replace(/\u200B/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function extractLinks(content: string): string[] {
  const out: string[] = [];
  if (!content) return out;
  let m: RegExpExecArray | null;
  LINK_RE.lastIndex = 0;
  while ((m = LINK_RE.exec(content))) {
    const raw = m[1].split('|')[0].split('#')[0].trim();
    if (raw) out.push(raw);
  }
  return out;
}

export function extractTags(content: string): string[] {
  const out: string[] = [];
  if (!content) return out;
  let m: RegExpExecArray | null;
  TAG_RE.lastIndex = 0;
  while ((m = TAG_RE.exec(content))) {
    const t = m[2].trim();
    if (t && !t.startsWith('#')) out.push(t);
  }
  return out;
}

interface DocEntry {
  node: Node;
  folder: string;
  folderId: string | null;
  parentDoc: string | null;
}

function walk(nodes: Node[], trail: string[], folderId: string | null, parentDoc: string | null, docs: DocEntry[], folders: Array<{ id: string; title: string; folder: string }>) {
  for (const n of nodes) {
    if (n.kind === 'folder') {
      const fid = `folder:${n.id}`;
      const path = [...trail, n.title || 'Без названия'].join(' / ');
      folders.push({ id: fid, title: n.title || 'Без названия', folder: path });
      if (n.children.length) walk(n.children, [...trail, n.title || 'Без названия'], fid, parentDoc, docs, folders);
      continue;
    }
    if (n.kind === 'document') {
      docs.push({ node: n, folder: trail.join(' / '), folderId, parentDoc });
      if (n.children.length) walk(n.children, trail, folderId, n.id, docs, folders);
      continue;
    }
    if (n.children.length) walk(n.children, trail, folderId, parentDoc, docs, folders);
  }
}

const graphCacheAll = new WeakMap<readonly Node[], GraphModel>();
const graphCacheVault = new WeakMap<readonly Node[], GraphModel>();

export function buildGraph(binder: Node[], opts: BuildOptions): GraphModel {
  const includeFolders = opts.includeFolders !== false;
  const includeNesting = opts.includeNesting !== false;
  const hasCardLinks = Array.isArray(opts.cardLinks) && opts.cardLinks.length > 0;
  const isFullAll = !hasCardLinks && opts.includeTags && opts.includeGhosts && includeFolders && includeNesting;
  const isVaultOnly = !hasCardLinks && !opts.includeTags && opts.includeGhosts && !includeFolders && !includeNesting;
  if (isFullAll) {
    const cached = graphCacheAll.get(binder);
    if (cached) return cached;
  } else if (isVaultOnly) {
    const cached = graphCacheVault.get(binder);
    if (cached) return cached;
  }
  const docs: DocEntry[] = [];
  const folders: Array<{ id: string; title: string; folder: string }> = [];
  walk(binder, [], null, null, docs, folders);

  const nodes: GNode[] = [];
  const edges: GEdge[] = [];
  const byId = new Map<string, GNode>();
  const titleMap = new Map<string, string[]>();

  const pushNode = (n: GNode) => {
    nodes.push(n);
    byId.set(n.id, n);
  };

  if (includeFolders) {
    for (let i = 0; i < folders.length; i++) {
      const f = folders[i];
      pushNode({ id: f.id, title: f.title, kind: 'folder', tags: [], folder: f.folder, degree: 0, x: 0, y: 0 });
    }
  }

  for (let i = 0; i < docs.length; i++) {
    const { node, folder } = docs[i];
    const isArtboard = node.mediaKind === 'artboard';
    const inlineTags = !isArtboard && node.content && node.content.indexOf('#') !== -1 ? extractTags(node.content) : [];
    let tags: string[];
    if (inlineTags.length === 0) {
      tags = node.tags && node.tags.length > 0 ? node.tags : [];
    } else if (!node.tags || node.tags.length === 0) {
      tags = inlineTags.length === 1 ? inlineTags : Array.from(new Set(inlineTags));
    } else {
      tags = Array.from(new Set([...node.tags, ...inlineTags]));
    }
    const rawExt = (node.fileExt || '').trim().replace(/^\.+/, '').toLowerCase();
    const rawBase = node.title || 'Без названия';
    const displayBase =
      rawExt === 'canvas' && !rawBase.toLowerCase().endsWith('.canvas')
        ? `${rawBase}.canvas`
        : rawBase;
    const gn: GNode = {
      id: node.id,
      title: displayBase,
      kind: 'doc',
      docId: node.id,
      tags,
      folder,
      docType: node.docType,
      status: node.status,
      label: node.label,
      degree: 0,
      x: 0,
      y: 0,
    };
    pushNode(gn);
    const registerTitleKey = (rawKey: string) => {
      const k = normVaultPath(rawKey);
      if (!k) return;
      let bucket = titleMap.get(k);
      if (!bucket) {
        bucket = [];
        titleMap.set(k, bucket);
      }
      if (!bucket.includes(node.id)) bucket.push(node.id);
    };
    const relFolder = folder ? folder.replace(/\s*\/\s*/g, '/') : '';
    const stemBase = rawExt && rawBase.toLowerCase().endsWith(`.${rawExt}`)
      ? rawBase.slice(0, rawBase.length - rawExt.length - 1)
      : rawBase;
    registerTitleKey(gn.title);
    registerTitleKey(rawBase);
    registerTitleKey(stemBase);
    if (rawExt) {
      registerTitleKey(`${stemBase}.${rawExt}`);
    }
    if (relFolder) {
      registerTitleKey(`${relFolder}/${stemBase}`);
      registerTitleKey(`${relFolder}/${rawBase}`);
      if (rawExt) registerTitleKey(`${relFolder}/${stemBase}.${rawExt}`);
    }
    const aliases = extractNoteAliases(node.notes);
    for (const alias of aliases) registerTitleKey(alias);
  }

  const resolveTargetIds = (rawTarget: string): string[] | undefined => {
    let cleaned = rawTarget.replace(/\\/g, '/').replace(/^\.\//, '').split('#')[0].split('^')[0].trim();
    try { cleaned = decodeURIComponent(cleaned); } catch { /* keep raw */ }
    if (!cleaned) return undefined;
    const normFull = normVaultPath(cleaned);
    const hitFull = titleMap.get(normFull);
    if (hitFull && hitFull.length) return hitFull;
    const noExtFull = normFull.replace(/\.(md|markdown|txt|canvas)$/i, '');
    const hitNoExtFull = titleMap.get(noExtFull);
    if (hitNoExtFull && hitNoExtFull.length) return hitNoExtFull;
    const baseName = cleaned.split('/').pop() || cleaned;
    const normBase = normVaultPath(baseName);
    const hitBase = titleMap.get(normBase);
    if (hitBase && hitBase.length) return hitBase;
    const noExtBase = normBase.replace(/\.(md|markdown|txt|canvas)$/i, '');
    const hitNoExtBase = titleMap.get(noExtBase);
    if (hitNoExtBase && hitNoExtBase.length) return hitNoExtBase;
    return undefined;
  };

  const edgeSeen = new Set<string>();
  const addEdge = (source: string, target: string, kind: 'link' | 'tag' | 'folder' | 'nest') => {
    if (source === target) return;
    const id = `${kind}:${source}->${target}`;
    if (edgeSeen.has(id)) return;
    edgeSeen.add(id);
    edges.push({ id, source, target, kind });
    const a = byId.get(source);
    const b = byId.get(target);
    if (a) a.degree++;
    if (b) b.degree++;
  };

  for (let i = 0; i < docs.length; i++) {
    const { node, folderId, parentDoc } = docs[i];
    if (includeNesting && parentDoc) addEdge(node.id, parentDoc, 'nest');
    else if (includeFolders && folderId) addEdge(node.id, folderId, 'folder');
    const gn = byId.get(node.id)!;
    const linkTarget = (target: string, allowGhost = opts.includeGhosts) => {
      const normTarget = normVaultPath(target);
      const ids = resolveTargetIds(target);
      if (ids && ids.length) {
        for (let j = 0; j < ids.length; j++) addEdge(node.id, ids[j], 'link');
      } else if (allowGhost && normTarget) {
        const gid = `ghost:${normTarget}`;
        if (!byId.has(gid)) {
          pushNode({ id: gid, title: target.split('/').pop() || target, kind: 'ghost', tags: [], folder: '', degree: 0, x: 0, y: 0 });
        }
        addEdge(node.id, gid, 'link');
      }
    };
    const nodeExt = (node.fileExt || '').trim().replace(/^\.+/, '').toLowerCase();
    if (node.mediaKind === 'artboard') {
      // Artboard JSON contains base64 PNG payloads — never parse it as prose links
    } else if (nodeExt === 'canvas' && node.content) {
      const canvasLinks = extractCanvasGraphLinks(node.content);
      for (const fRef of canvasLinks.fileRefs) {
        linkTarget(fRef, opts.includeGhosts);
      }
      for (const [srcFile, dstFile] of canvasLinks.filePairs) {
        const sIds = resolveTargetIds(srcFile);
        const dIds = resolveTargetIds(dstFile);
        if (sIds && dIds) {
          for (const sid of sIds) for (const did of dIds) addEdge(sid, did, 'link');
        }
      }
      for (const wl of canvasLinks.textWikilinks) {
        linkTarget(wl, opts.includeGhosts);
      }
    } else {
      if (node.content && node.content.indexOf('[[') !== -1) {
        const links = extractLinks(node.content);
        for (let li = 0; li < links.length; li++) linkTarget(links[li], opts.includeGhosts);
      }
      if (node.content && node.content.indexOf('](') !== -1) {
        const mdLinks = extractMarkdownLinks(node.content);
        for (let li = 0; li < mdLinks.length; li++) linkTarget(mdLinks[li], false);
      }
    }
    if (opts.includeTags && gn.tags.length > 0) {
      for (let ti = 0; ti < gn.tags.length; ti++) {
        const tag = gn.tags[ti];
        const tid = `tag:${tag}`;
        if (!byId.has(tid)) {
          pushNode({ id: tid, title: tag, kind: 'tag', tags: [tag], folder: '', degree: 0, x: 0, y: 0 });
        }
        addEdge(node.id, tid, 'tag');
      }
    }
  }

  // Reflect explicit 1:N Corkboard card links as real graph edges
  if (hasCardLinks && opts.cardLinks) {
    for (let i = 0; i < opts.cardLinks.length; i++) {
      const cl = opts.cardLinks[i];
      if (byId.has(cl.sourceId) && byId.has(cl.targetId)) {
        addEdge(cl.sourceId, cl.targetId, 'link');
      }
    }
  }

  const result: GraphModel = { nodes, edges, byId };
  if (isFullAll) {
    graphCacheAll.set(binder, result);
  } else if (isVaultOnly) {
    graphCacheVault.set(binder, result);
  }
  return result;
}

export interface Subgraph {
  nodes: GNode[];
  edges: GEdge[];
}

export function localGraph(model: GraphModel, startId: string, depth: number, dir: 'both' | 'in' | 'out'): Subgraph {
  const adj = new Map<string, Array<{ id: string; dir: 'in' | 'out' }>>();
  for (const e of model.edges) {
    if (!adj.has(e.source)) adj.set(e.source, []);
    if (!adj.has(e.target)) adj.set(e.target, []);
    adj.get(e.source)!.push({ id: e.target, dir: 'out' });
    adj.get(e.target)!.push({ id: e.source, dir: 'in' });
  }
  const seen = new Set<string>([startId]);
  let frontier = [startId];
  for (let d = 0; d < depth; d++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const nb of adj.get(id) || []) {
        if (dir !== 'both' && nb.dir !== dir) continue;
        if (!seen.has(nb.id)) {
          seen.add(nb.id);
          next.push(nb.id);
        }
      }
    }
    frontier = next;
    if (!frontier.length) break;
  }
  const nodes = [...seen].map((id) => model.byId.get(id)).filter((n): n is GNode => !!n);
  const edges = model.edges.filter((e) => seen.has(e.source) && seen.has(e.target));
  return { nodes, edges };
}

export function localDepths(model: GraphModel, startId: string, depth: number, dir: 'both' | 'in' | 'out'): Map<string, number> {
  const adj = new Map<string, Array<{ id: string; dir: 'in' | 'out' }>>();
  for (const e of model.edges) {
    if (!adj.has(e.source)) adj.set(e.source, []);
    if (!adj.has(e.target)) adj.set(e.target, []);
    adj.get(e.source)!.push({ id: e.target, dir: 'out' });
    adj.get(e.target)!.push({ id: e.source, dir: 'in' });
  }
  const dist = new Map<string, number>([[startId, 0]]);
  let frontier = [startId];
  for (let d = 0; d < depth; d++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const nb of adj.get(id) || []) {
        if (dir !== 'both' && nb.dir !== dir) continue;
        if (!dist.has(nb.id)) { dist.set(nb.id, d + 1); next.push(nb.id); }
      }
    }
    frontier = next;
    if (!frontier.length) break;
  }
  return dist;
}

export function neighbors(model: GraphModel, id: string): { in: GNode[]; out: GNode[] } {
  const inN: GNode[] = [];
  const outN: GNode[] = [];
  for (const e of model.edges) {
    if (e.target === id) {
      const n = model.byId.get(e.source);
      if (n) inN.push(n);
    }
    if (e.source === id) {
      const n = model.byId.get(e.target);
      if (n) outN.push(n);
    }
  }
  return { in: inN, out: outN };
}

export function detectCommunities(model: GraphModel): Map<string, number> {
  const n = model.nodes.length;
  const out = new Map<string, number>();
  if (n === 0) return out;
  const idToIdx = new Map<string, number>();
  const labels = new Int32Array(n);
  const deg = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    idToIdx.set(model.nodes[i].id, i);
    labels[i] = i;
  }
  const edgeSrc = new Int32Array(model.edges.length);
  const edgeDst = new Int32Array(model.edges.length);
  let validEdges = 0;
  for (let i = 0; i < model.edges.length; i++) {
    const e = model.edges[i];
    const si = idToIdx.get(e.source);
    const ti = idToIdx.get(e.target);
    if (si === undefined || ti === undefined || si === ti) continue;
    edgeSrc[validEdges] = si;
    edgeDst[validEdges] = ti;
    deg[si]++;
    deg[ti]++;
    validEdges++;
  }
  // Build CSR (Compressed Sparse Row) adjacency array -> zero per-node array allocations
  const offsets = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) offsets[i + 1] = offsets[i] + deg[i];
  const adj = new Int32Array(offsets[n]);
  const cursor = new Int32Array(offsets);
  for (let i = 0; i < validEdges; i++) {
    const u = edgeSrc[i];
    const v = edgeDst[i];
    adj[cursor[u]++] = v;
    adj[cursor[v]++] = u;
  }

  const maxIter = n > 5000 ? 6 : 12;
  const counts = new Map<number, number>();
  for (let iter = 0; iter < maxIter; iter++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      const start = offsets[i];
      const end = offsets[i + 1];
      if (start === end) continue;
      counts.clear();
      let best = labels[i];
      let bestCount = -1;
      for (let p = start; p < end; p++) {
        const l = labels[adj[p]];
        const c = (counts.get(l) || 0) + 1;
        counts.set(l, c);
        if (c > bestCount || (c === bestCount && l < best)) {
          best = l;
          bestCount = c;
        }
      }
      if (best !== labels[i]) {
        labels[i] = best;
        changed = true;
      }
    }
    if (!changed) break;
  }

  const remap = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const l = labels[i];
    let mapped = remap.get(l);
    if (mapped === undefined) {
      mapped = remap.size;
      remap.set(l, mapped);
    }
    out.set(model.nodes[i].id, mapped);
  }
  return out;
}

export interface Analysis {
  components: string[][];
  isolated: GNode[];
  pagerank: Map<string, number>;
  top: GNode[];
  connectors: GNode[];
  communitiesCount: number;
}

export function connectedComponents(model: GraphModel): string[][] {
  const adj = new Map<string, string[]>();
  for (const n of model.nodes) adj.set(n.id, []);
  for (const e of model.edges) { adj.get(e.source)?.push(e.target); adj.get(e.target)?.push(e.source); }
  const seen = new Set<string>();
  const comps: string[][] = [];
  for (const n of model.nodes) {
    if (seen.has(n.id)) continue;
    const stack = [n.id]; const comp: string[] = [];
    seen.add(n.id);
    while (stack.length) {
      const cur = stack.pop()!; comp.push(cur);
      for (const nb of adj.get(cur) || []) if (!seen.has(nb)) { seen.add(nb); stack.push(nb); }
    }
    comps.push(comp);
  }
  return comps.sort((a, b) => b.length - a.length);
}

/**
 * Directed PageRank over `[[link]]` edges (source -> target).
 * Dangling nodes (no outgoing links) distribute their rank uniformly.
 * This measures structural prominence, not content importance.
 */
export function pageRank(model: GraphModel, iterations = 24, damping = 0.85): Map<string, number> {
  const ids = model.nodes.map((n) => n.id);
  const rank = new Map<string, number>();
  const out = new Map<string, string[]>();
  for (const id of ids) { rank.set(id, 1 / Math.max(1, ids.length)); out.set(id, []); }
  for (const e of model.edges) { out.get(e.source)?.push(e.target); }
  for (let it = 0; it < iterations; it++) {
    const next = new Map<string, number>();
    let dangling = 0;
    for (const id of ids) if ((out.get(id) || []).length === 0) dangling += rank.get(id)!;
    const base = (1 - damping) / Math.max(1, ids.length) + (damping * dangling) / Math.max(1, ids.length);
    for (const id of ids) next.set(id, base);
    for (const id of ids) {
      const outs = out.get(id) || [];
      if (!outs.length) continue;
      const share = (damping * rank.get(id)!) / outs.length;
      for (const t of outs) next.set(t, (next.get(t) || 0) + share);
    }
    for (const id of ids) rank.set(id, next.get(id)!);
  }
  return rank;
}

export function analyze(model: GraphModel, communities: Map<string, number>): Analysis {
  const components = connectedComponents(model);
  const isolated = model.nodes.filter((n) => n.kind === 'doc' && n.degree === 0);
  const pagerank = pageRank(model);
  const top = [...model.nodes]
    .filter((n) => n.kind === 'doc')
    .sort((a, b) => (pagerank.get(b.id) || 0) - (pagerank.get(a.id) || 0))
    .slice(0, 8);
  const adj = new Map<string, string[]>();
  for (const n of model.nodes) adj.set(n.id, []);
  for (const e of model.edges) { adj.get(e.source)?.push(e.target); adj.get(e.target)?.push(e.source); }
  const connectors = model.nodes
    .filter((n) => n.kind === 'doc')
    .map((n) => {
      const comm = new Set<number>();
      for (const other of adj.get(n.id) || []) { const c = communities.get(other); if (c !== undefined) comm.add(c); }
      return { n, c: comm.size };
    })
    .filter((x) => x.c > 1)
    .sort((a, b) => b.c - a.c)
    .slice(0, 8)
    .map((x) => x.n);
  const communitiesCount = new Set(communities.values()).size;
  return { components, isolated, pagerank, top, connectors, communitiesCount };
}

export type LayoutKind = 'custom' | 'planet' | 'clustered' | 'force' | 'radial' | 'hierarchical';
export type LayoutResult = Record<string, { x: number; y: number }>;

export type NodeStructuralRole = 'root' | 'hub' | 'bridge' | 'branch' | 'leaf' | 'isolated';

export interface NodeStructureInfo {
  role: NodeStructuralRole;
  tier: number;
  inDegree: number;
  outDegree: number;
  totalDegree: number;
  authorityScore: number;
  parentId: string | null;
  rootId: string | null;
  childCount: number;
}

export interface GraphLayoutMeta {
  kind: LayoutKind;
  structure: Map<string, NodeStructureInfo>;
  centerX: number;
  centerY: number;
  rings?: Array<{ tier: number; radius: number; count: number; isolated?: boolean }>;
  tiers?: Array<{ tier: number; y: number; count: number; minX: number; maxX: number; isolated?: boolean }>;
  clusters?: Array<{ id: number; cx: number; cy: number; radius: number; label: string; count: number; colorIndex: number }>;
}

/**
 * Computes structural hierarchy & dependency roles for every node so users can immediately
 * understand WHY a node sits at the center (root/hub), middle (bridge/branch), or end (leaf).
 */
export function computeGraphStructure(
  model: GraphModel,
  centerId: string | null = null,
  communities?: Map<string, number>,
): Map<string, NodeStructureInfo> {
  const out = new Map<string, NodeStructureInfo>();
  if (model.nodes.length === 0) return out;

  const inDeg = new Map<string, number>();
  const outDeg = new Map<string, number>();
  const outAdj = new Map<string, string[]>();
  const biAdj = new Map<string, string[]>();
  for (const n of model.nodes) {
    inDeg.set(n.id, 0);
    outDeg.set(n.id, 0);
    outAdj.set(n.id, []);
    biAdj.set(n.id, []);
  }
  for (const e of model.edges) {
    outDeg.set(e.source, (outDeg.get(e.source) ?? 0) + 1);
    inDeg.set(e.target, (inDeg.get(e.target) ?? 0) + 1);
    outAdj.get(e.source)?.push(e.target);
    biAdj.get(e.source)?.push(e.target);
    biAdj.get(e.target)?.push(e.source);
  }

  const authority = (n: GNode) => {
    const id = n.id;
    const ind = inDeg.get(id) ?? 0;
    const outd = outDeg.get(id) ?? 0;
    const total = ind + outd;
    return ind * 2 + total + (n.kind === 'folder' ? 4 : 0);
  };

  const visited = new Set<string>();
  const tierMap = new Map<string, number>();
  const parentMap = new Map<string, string | null>();
  const rootMap = new Map<string, string | null>();
  const childCount = new Map<string, number>();

  // First determine connected components so each component gets its own logical root
  const comps: GNode[][] = [];
  for (const n of model.nodes) {
    if (visited.has(n.id)) continue;
    const comp: GNode[] = [];
    const q: string[] = [n.id];
    visited.add(n.id);
    for (let h = 0; h < q.length; h++) {
      const cur = q[h];
      const gn = model.byId.get(cur);
      if (gn) comp.push(gn);
      for (const nb of biAdj.get(cur) || []) {
        if (!visited.has(nb)) {
          visited.add(nb);
          q.push(nb);
        }
      }
    }
    comps.push(comp);
  }

  for (const comp of comps) {
    if (comp.length === 1) {
      const sole = comp[0];
      tierMap.set(sole.id, -1);
      parentMap.set(sole.id, null);
      rootMap.set(sole.id, sole.id);
      continue;
    }
    let rootNode: GNode | undefined;
    if (centerId) rootNode = comp.find((n) => n.id === centerId);
    if (!rootNode) {
      // Prefer real docs/folders with highest structural authority (incoming links + degree)
      const candidates = [...comp].sort((a, b) => {
        const scoreDiff = authority(b) - authority(a);
        if (scoreDiff !== 0) return scoreDiff;
        const docDiff = (b.kind === 'doc' || b.kind === 'folder' ? 1 : 0) - (a.kind === 'doc' || a.kind === 'folder' ? 1 : 0);
        if (docDiff !== 0) return docDiff;
        return a.title.localeCompare(b.title);
      });
      // For pure directed chains (e.g. a->b->c with max degree 2 and a clear zero-in-degree source), start at source!
      const maxDeg = Math.max(...comp.map((x) => (inDeg.get(x.id) ?? 0) + (outDeg.get(x.id) ?? 0)));
      if (maxDeg <= 2) {
        const source = candidates.find((x) => (inDeg.get(x.id) ?? 0) === 0 && (outDeg.get(x.id) ?? 0) > 0);
        if (source) rootNode = source;
      }
      if (!rootNode) rootNode = candidates[0];
    }

    const compSeen = new Set<string>([rootNode.id]);
    const queue: string[] = [rootNode.id];
    tierMap.set(rootNode.id, 0);
    parentMap.set(rootNode.id, null);
    rootMap.set(rootNode.id, rootNode.id);

    for (let h = 0; h < queue.length; h++) {
      const cur = queue[h];
      const curTier = tierMap.get(cur) ?? 0;
      // Traverse outgoing dependencies first, then undirected neighbors so every connected node gets a tier
      const orderedNbs = [...(outAdj.get(cur) || []), ...(biAdj.get(cur) || [])];
      orderedNbs.sort((a, b) => (model.byId.get(b)?.degree ?? 0) - (model.byId.get(a)?.degree ?? 0));
      for (const nb of orderedNbs) {
        if (compSeen.has(nb)) continue;
        compSeen.add(nb);
        tierMap.set(nb, curTier + 1);
        parentMap.set(nb, cur);
        rootMap.set(nb, rootNode.id);
        childCount.set(cur, (childCount.get(cur) ?? 0) + 1);
        queue.push(nb);
      }
    }
  }

  for (const n of model.nodes) {
    const ind = inDeg.get(n.id) ?? 0;
    const outd = outDeg.get(n.id) ?? 0;
    const total = ind + outd;
    const auth = authority(n);
    const tier = tierMap.get(n.id) ?? -1;
    const children = childCount.get(n.id) ?? 0;
    const myComm = communities?.get(n.id);
    let touchesOtherComm = false;
    if (communities && myComm !== undefined) {
      for (const nb of biAdj.get(n.id) || []) {
        const oc = communities.get(nb);
        if (oc !== undefined && oc !== myComm) {
          touchesOtherComm = true;
          break;
        }
      }
    }
    let role: NodeStructuralRole;
    if (total === 0) role = 'isolated';
    else if (tier === 0) role = 'root';
    else if (total >= 4 && (ind >= 2 || children >= 2)) role = 'hub';
    else if (touchesOtherComm && total >= 2) role = 'bridge';
    else if (children === 0 && (total === 1 || outd === 0)) role = 'leaf';
    else role = 'branch';

    out.set(n.id, {
      role,
      tier,
      inDegree: ind,
      outDegree: outd,
      totalDegree: total,
      authorityScore: auth,
      parentId: parentMap.get(n.id) ?? null,
      rootId: rootMap.get(n.id) ?? null,
      childCount: children,
    });
  }
  return out;
}

/**
 * Fast O(N) spatial-grid collision relaxation pass so 2D nodes never overlap each other or their labels.
 */
export function resolveOverlaps2D(
  nodes: GNode[],
  pos: LayoutResult,
  minGap = 46,
  iterations = 10,
): void {
  const n = nodes.length;
  if (n < 2) return;
  const maxIter = n > 4000 ? 3 : n > 1200 ? 6 : iterations;
  const cellSize = 110;
  const radiusOfLocal = (g: GNode) => (g.kind === 'folder' ? 18 : g.kind === 'tag' || g.kind === 'ghost' ? 7 : 10) + Math.min(8, Math.sqrt(g.degree) * 1.8);

  const radii = new Float32Array(n);
  for (let i = 0; i < n; i++) radii[i] = radiusOfLocal(nodes[i]);

  for (let iter = 0; iter < maxIter; iter++) {
    const grid = new Map<number, number[]>();
    for (let i = 0; i < n; i++) {
      const p = pos[nodes[i].id];
      if (!p) continue;
      const gx = Math.floor(p.x / cellSize);
      const gy = Math.floor(p.y / cellSize);
      const key = (gx + 32768) * 65536 + (gy + 32768);
      let bucket = grid.get(key);
      if (!bucket) { bucket = []; grid.set(key, bucket); }
      bucket.push(i);
    }

    let movedAny = false;
    for (let i = 0; i < n; i++) {
      const ni = nodes[i];
      const pi = pos[ni.id];
      if (!pi) continue;
      const gx = Math.floor(pi.x / cellSize);
      const gy = Math.floor(pi.y / cellSize);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const key = (gx + dx + 32768) * 65536 + (gy + dy + 32768);
          const bucket = grid.get(key);
          if (!bucket) continue;
          for (let bi = 0; bi < bucket.length; bi++) {
            const j = bucket[bi];
            if (j <= i) continue;
            const pj = pos[nodes[j].id];
            if (!pj) continue;
            const vx = pj.x - pi.x;
            const vy = pj.y - pi.y;
            const distSq = vx * vx + vy * vy;
            const minDist = radii[i] + radii[j] + minGap;
            if (distSq < minDist * minDist) {
              const dist = Math.sqrt(distSq) || 0.001;
              const push = (minDist - dist) * 0.52;
              const ux = vx / dist || ((i % 2 === 0 ? 1 : -1) * 0.7);
              const uy = vy / dist || ((j % 2 === 0 ? 1 : -1) * 0.7);
              pi.x -= ux * push;
              pi.y -= uy * push;
              pj.x += ux * push;
              pj.y += uy * push;
              movedAny = true;
            }
          }
        }
      }
    }
    if (!movedAny) break;
  }
}

export function computeLayoutWithMeta(
  model: GraphModel,
  kind: LayoutKind,
  w: number,
  h: number,
  centerId: string | null,
  communities: Map<string, number>,
): { positions: LayoutResult; meta: GraphLayoutMeta } {
  const out: LayoutResult = {};
  const cx = w / 2;
  const cy = h / 2;
  const structure = computeGraphStructure(model, centerId, communities);
  const meta: GraphLayoutMeta = { kind, structure, centerX: cx, centerY: cy };
  if (kind === 'force' || kind === 'custom' || kind === 'planet' || model.nodes.length === 0) {
    return { positions: out, meta };
  }

  const GOLDEN_ANGLE = 2.399963229728653;

  if (kind === 'radial') {
    const groups = new Map<number, GNode[]>();
    const isolated: GNode[] = [];
    let maxTier = 0;
    for (const n of model.nodes) {
      const info = structure.get(n.id);
      if (!info || info.tier < 0) {
        isolated.push(n);
        continue;
      }
      if (info.tier > maxTier) maxTier = info.tier;
      let bucket = groups.get(info.tier);
      if (!bucket) { bucket = []; groups.set(info.tier, bucket); }
      bucket.push(n);
    }

    const angleOf = new Map<string, number>();
    const rings: Array<{ tier: number; radius: number; count: number; isolated?: boolean }> = [];
    let prevR = 0;

    // Tier 0 (root/core hubs)
    const roots = groups.get(0) || [];
    roots.sort((a, b) => (structure.get(b.id)?.authorityScore ?? 0) - (structure.get(a.id)?.authorityScore ?? 0));
    if (roots.length === 1) {
      out[roots[0].id] = { x: cx, y: cy };
      angleOf.set(roots[0].id, 0);
      rings.push({ tier: 0, radius: 52, count: 1 });
      prevR = 52;
    } else if (roots.length > 1) {
      const r0 = Math.max(95, (roots.length * 105) / (2 * Math.PI));
      roots.forEach((n, i) => {
        const a = (i / roots.length) * Math.PI * 2 - Math.PI / 2;
        out[n.id] = { x: cx + Math.cos(a) * r0, y: cy + Math.sin(a) * r0 };
        angleOf.set(n.id, a);
      });
      rings.push({ tier: 0, radius: r0, count: roots.length });
      prevR = r0;
    }

    for (let tIdx = 1; tIdx <= maxTier; tIdx++) {
      const arr = groups.get(tIdx);
      if (!arr || arr.length === 0) continue;
      // Order children by their parent's angle on the previous ring so branches stay untangled!
      arr.sort((a, b) => {
        const pa = structure.get(a.id)?.parentId;
        const pb = structure.get(b.id)?.parentId;
        const aa = pa ? (angleOf.get(pa) ?? 0) : 0;
        const ab = pb ? (angleOf.get(pb) ?? 0) : 0;
        if (Math.abs(aa - ab) > 1e-4) return aa - ab;
        return (structure.get(b.id)?.authorityScore ?? 0) - (structure.get(a.id)?.authorityScore ?? 0);
      });
      const r = Math.max(prevR + 145, (arr.length * 100) / (2 * Math.PI));
      arr.forEach((n, i) => {
        const a = (i / arr.length) * Math.PI * 2;
        out[n.id] = { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
        angleOf.set(n.id, a);
      });
      rings.push({ tier: tIdx, radius: r, count: arr.length });
      prevR = r;
    }

    if (isolated.length > 0) {
      const rIso = Math.max(prevR + 165, (isolated.length * 90) / (2 * Math.PI));
      isolated.forEach((n, i) => {
        const a = (i / isolated.length) * Math.PI * 2 - Math.PI / 2;
        out[n.id] = { x: cx + Math.cos(a) * rIso, y: cy + Math.sin(a) * rIso };
      });
      rings.push({ tier: maxTier + 1, radius: rIso, count: isolated.length, isolated: true });
    }

    meta.rings = rings;
    return { positions: out, meta };
  }

  if (kind === 'hierarchical') {
    const groups = new Map<number, GNode[]>();
    const isolated: GNode[] = [];
    let maxTier = 0;
    for (const n of model.nodes) {
      const info = structure.get(n.id);
      if (!info || info.tier < 0) {
        isolated.push(n);
        continue;
      }
      if (info.tier > maxTier) maxTier = info.tier;
      let bucket = groups.get(info.tier);
      if (!bucket) { bucket = []; groups.set(info.tier, bucket); }
      bucket.push(n);
    }

    const colGap = 135;
    const rowGap = 165;
    const adj = new Map<string, string[]>();
    for (const n of model.nodes) adj.set(n.id, []);
    for (const e of model.edges) { adj.get(e.source)?.push(e.target); adj.get(e.target)?.push(e.source); }

    const activeLevels = [...groups.keys()].sort((a, b) => a - b);
    const totalRows = activeLevels.length + (isolated.length > 0 ? 1 : 0);
    const startY = cy - ((Math.max(1, totalRows) - 1) * rowGap) / 2;
    const xPos = new Map<string, number>();

    // Initial ordering by authority, then place evenly around center
    activeLevels.forEach((tier, rowIdx) => {
      const arr = groups.get(tier)!;
      arr.sort((a, b) => (structure.get(b.id)?.authorityScore ?? 0) - (structure.get(a.id)?.authorityScore ?? 0));
      const rowW = (arr.length - 1) * colGap;
      const y = startY + rowIdx * rowGap;
      arr.forEach((n, i) => {
        const x = cx - rowW / 2 + i * colGap;
        out[n.id] = { x, y };
        xPos.set(n.id, x);
      });
    });

    // Two-pass barycenter sweep to minimize crossing edges and keep dependent children under their parents!
    for (let pass = 0; pass < 2; pass++) {
      for (let r = 1; r < activeLevels.length; r++) {
        const arr = groups.get(activeLevels[r])!;
        const y = startY + r * rowGap;
        arr.sort((a, b) => {
          const avg = (node: GNode) => {
            const p = structure.get(node.id)?.parentId;
            if (p && xPos.has(p)) return xPos.get(p)!;
            const nbs = (adj.get(node.id) || []).filter((id) => xPos.has(id));
            if (nbs.length === 0) return xPos.get(node.id) ?? cx;
            return nbs.reduce((s, id) => s + (xPos.get(id) ?? cx), 0) / nbs.length;
          };
          return avg(a) - avg(b);
        });
        const rowW = (arr.length - 1) * colGap;
        arr.forEach((n, i) => {
          const x = cx - rowW / 2 + i * colGap;
          out[n.id] = { x, y };
          xPos.set(n.id, x);
        });
      }
    }

    const tiersMeta: Array<{ tier: number; y: number; count: number; minX: number; maxX: number; isolated?: boolean }> = [];
    activeLevels.forEach((tier, rowIdx) => {
      const arr = groups.get(tier)!;
      const y = startY + rowIdx * rowGap;
      let minX = Infinity;
      let maxX = -Infinity;
      for (const n of arr) {
        const px = out[n.id]?.x ?? cx;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
      }
      tiersMeta.push({ tier, y, count: arr.length, minX: minX - 70, maxX: maxX + 70 });
    });

    if (isolated.length > 0) {
      const cols = Math.max(4, Math.min(12, Math.ceil(Math.sqrt(isolated.length * 2))));
      const isoStartY = startY + activeLevels.length * rowGap + 30;
      const gridW = (Math.min(isolated.length, cols) - 1) * colGap;
      isolated.forEach((n, i) => {
        const row = Math.floor(i / cols);
        const col = i % cols;
        out[n.id] = { x: cx - gridW / 2 + col * colGap, y: isoStartY + row * 105 };
      });
      tiersMeta.push({
        tier: maxTier + 1,
        y: isoStartY,
        count: isolated.length,
        minX: cx - gridW / 2 - 70,
        maxX: cx + gridW / 2 + 70,
        isolated: true,
      });
    }

    meta.tiers = tiersMeta;
    return { positions: out, meta };
  }

  // 'clustered' — structural community islands with hub at center, branches mid-ring, leaves on perimeter!
  const clusters = new Map<number, GNode[]>();
  for (const n of model.nodes) {
    const c = communities.get(n.id) ?? 0;
    let bucket = clusters.get(c);
    if (!bucket) { bucket = []; clusters.set(c, bucket); }
    bucket.push(n);
  }
  const entries = [...clusters.entries()].sort((a, b) => b[1].length - a[1].length);
  const clusterRadii = entries.map(([, arr]) => (arr.length === 1 ? 58 : Math.max(105, 62 + Math.sqrt(arr.length) * 52)));
  const clusterCenters: Array<{ x: number; y: number; r: number }> = [];

  for (let ci = 0; ci < entries.length; ci++) {
    const r = clusterRadii[ci];
    if (ci === 0) {
      clusterCenters.push({ x: cx, y: cy, r });
      continue;
    }
    let bestX = cx;
    let bestY = cy;
    const step = r + 140;
    let found = false;
    for (let k = 0; k < 280; k++) {
      const a = k * GOLDEN_ANGLE + ci * 0.5;
      const dist = step + Math.sqrt(k) * 58;
      const tx = cx + Math.cos(a) * dist;
      const ty = cy + Math.sin(a) * dist;
      let ok = true;
      for (let j = 0; j < clusterCenters.length; j++) {
        const other = clusterCenters[j];
        const minD = r + other.r + 140;
        if ((tx - other.x) ** 2 + (ty - other.y) ** 2 < minD * minD) {
          ok = false;
          break;
        }
      }
      if (ok) {
        bestX = tx;
        bestY = ty;
        found = true;
        break;
      }
    }
    if (!found) {
      const a = ci * GOLDEN_ANGLE;
      const dist = (clusterCenters[0].r + r + 160) * Math.sqrt(ci + 1);
      bestX = cx + Math.cos(a) * dist;
      bestY = cy + Math.sin(a) * dist;
    }
    clusterCenters.push({ x: bestX, y: bestY, r });
  }

  const clusterMetas: Array<{ id: number; cx: number; cy: number; radius: number; label: string; count: number; colorIndex: number }> = [];
  entries.forEach(([cid, arr], ci) => {
    const cc = clusterCenters[ci];
    // Sort highest structural authority to center -> leaves toward outer perimeter!
    arr.sort((a, b) => (structure.get(b.id)?.authorityScore ?? 0) - (structure.get(a.id)?.authorityScore ?? 0));
    const hub = arr[0];
    if (arr.length === 1) {
      out[hub.id] = { x: cc.x, y: cc.y };
    } else if (arr.length <= 7) {
      out[hub.id] = { x: cc.x, y: cc.y };
      const ringR = Math.max(92, Math.min(135, 68 + arr.length * 11));
      for (let i = 1; i < arr.length; i++) {
        const a = ((i - 1) / (arr.length - 1)) * Math.PI * 2 - Math.PI / 2;
        out[arr[i].id] = { x: cc.x + Math.cos(a) * ringR, y: cc.y + Math.sin(a) * ringR };
      }
    } else {
      out[hub.id] = { x: cc.x, y: cc.y };
      const innerSpacing = 54;
      for (let i = 1; i < arr.length; i++) {
        const rr = Math.max(82, innerSpacing * Math.sqrt(i + 0.8));
        const a = i * GOLDEN_ANGLE;
        out[arr[i].id] = { x: cc.x + Math.cos(a) * rr, y: cc.y + Math.sin(a) * rr };
      }
    }
    clusterMetas.push({
      id: cid,
      cx: cc.x,
      cy: cc.y,
      radius: cc.r,
      label: hub?.title || `Cluster ${ci + 1}`,
      count: arr.length,
      colorIndex: cid,
    });
  });

  resolveOverlaps2D(model.nodes, out, 46, 8);
  meta.clusters = clusterMetas;
  return { positions: out, meta };
}

export function computeLayout(
  model: GraphModel,
  kind: LayoutKind,
  w: number,
  h: number,
  centerId: string | null,
  communities: Map<string, number>,
): LayoutResult {
  return computeLayoutWithMeta(model, kind, w, h, centerId, communities).positions;
}

export interface DegreeInfo { in: number; out: number; total: number }

export function degreeStats(model: GraphModel): Map<string, DegreeInfo> {
  const m = new Map<string, DegreeInfo>();
  for (const n of model.nodes) m.set(n.id, { in: 0, out: 0, total: 0 });
  for (const e of model.edges) {
    const a = m.get(e.source); const b = m.get(e.target);
    if (a) { a.out++; a.total++; }
    if (b) { b.in++; b.total++; }
  }
  return m;
}

/** Brandes betweenness (unweighted, undirected). Returns empty map above maxNodes. */
export function betweenness(model: GraphModel, maxNodes = 400): Map<string, number> {
  const ids = model.nodes.map((n) => n.id);
  const bc = new Map<string, number>();
  if (ids.length > maxNodes) return bc;
  for (const id of ids) bc.set(id, 0);
  const adj = new Map<string, string[]>();
  for (const id of ids) adj.set(id, []);
  for (const e of model.edges) { adj.get(e.source)?.push(e.target); adj.get(e.target)?.push(e.source); }
  for (const s of ids) {
    const stack: string[] = [];
    const pred = new Map<string, string[]>();
    const sigma = new Map<string, number>();
    const dist = new Map<string, number>();
    for (const id of ids) { pred.set(id, []); sigma.set(id, 0); dist.set(id, -1); }
    sigma.set(s, 1); dist.set(s, 0);
    const queue = [s];
    for (let head = 0; head < queue.length; head++) {
      const v = queue[head];
      stack.push(v);
      for (const w of adj.get(v) || []) {
        if (dist.get(w)! < 0) { dist.set(w, dist.get(v)! + 1); queue.push(w); }
        if (dist.get(w) === dist.get(v)! + 1) { sigma.set(w, sigma.get(w)! + sigma.get(v)!); pred.get(w)!.push(v); }
      }
    }
    const delta = new Map<string, number>();
    for (const id of ids) delta.set(id, 0);
    while (stack.length) {
      const w = stack.pop()!;
      for (const v of pred.get(w) || []) delta.set(v, delta.get(v)! + (sigma.get(v)! / sigma.get(w)!) * (1 + delta.get(w)!));
      if (w !== s) bc.set(w, bc.get(w)! + delta.get(w)!);
    }
  }
  for (const [k, v] of bc) bc.set(k, v / 2);
  return bc;
}

/** Closeness centrality within each connected component. Empty above maxNodes. */
export function closeness(model: GraphModel, maxNodes = 400): Map<string, number> {
  const ids = model.nodes.map((n) => n.id);
  const out = new Map<string, number>();
  if (ids.length > maxNodes) return out;
  const adj = new Map<string, string[]>();
  for (const id of ids) adj.set(id, []);
  for (const e of model.edges) { adj.get(e.source)?.push(e.target); adj.get(e.target)?.push(e.source); }
  for (const s of ids) {
    const dist = new Map<string, number>([[s, 0]]);
    const q = [s];
    for (let head = 0; head < q.length; head++) {
      const v = q[head];
      for (const w of adj.get(v) || []) if (!dist.has(w)) { dist.set(w, dist.get(v)! + 1); q.push(w); }
    }
    let sum = 0; let reach = 0;
    for (const d of dist.values()) if (d > 0) { sum += d; reach++; }
    out.set(s, reach ? reach / sum : 0);
  }
  return out;
}

export interface AdaptiveResult { scores: Map<string, number>; approximate: boolean }

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Adaptive betweenness: exact Brandes up to maxExact nodes, deterministic source sampling above. */
export function betweennessAdaptive(model: GraphModel, maxExact = 800, samples = 200, seed = 42): AdaptiveResult {
  const ids = model.nodes.map((n) => n.id);
  if (ids.length <= maxExact) return { scores: betweenness(model, maxExact), approximate: false };
  const adj = new Map<string, string[]>();
  for (const id of ids) adj.set(id, []);
  for (const e of model.edges) { adj.get(e.source)?.push(e.target); adj.get(e.target)?.push(e.source); }
  const rnd = mulberry32(seed);
    const k = Math.min(ids.length, Math.max(60, Math.min(samples, Math.round(300000 / ids.length))));
  const sources: string[] = [];
  const used = new Set<number>();
  while (sources.length < k) { const idx = Math.floor(rnd() * ids.length); if (!used.has(idx)) { used.add(idx); sources.push(ids[idx]); } }
  const bc = new Map<string, number>();
  for (const id of ids) bc.set(id, 0);
  for (const s of sources) {
    const stack: string[] = [];
    const pred = new Map<string, string[]>();
    const sigma = new Map<string, number>();
    const dist = new Map<string, number>();
    for (const id of ids) { pred.set(id, []); sigma.set(id, 0); dist.set(id, -1); }
    sigma.set(s, 1); dist.set(s, 0);
    const queue = [s];
    for (let head = 0; head < queue.length; head++) {
      const v = queue[head]; stack.push(v);
      for (const w of adj.get(v) || []) {
        if (dist.get(w)! < 0) { dist.set(w, dist.get(v)! + 1); queue.push(w); }
        if (dist.get(w) === dist.get(v)! + 1) { sigma.set(w, sigma.get(w)! + sigma.get(v)!); pred.get(w)!.push(v); }
      }
    }
    const delta = new Map<string, number>();
    for (const id of ids) delta.set(id, 0);
    while (stack.length) {
      const w = stack.pop()!;
      for (const v of pred.get(w) || []) delta.set(v, delta.get(v)! + (sigma.get(v)! / sigma.get(w)!) * (1 + delta.get(w)!));
      if (w !== s) bc.set(w, bc.get(w)! + delta.get(w)!);
    }
  }
  const scale = ids.length / k / 2;
  for (const [id, v] of bc) bc.set(id, v * scale);
  return { scores: bc, approximate: true };
}

/** Harmonic closeness (handles disconnected graphs). Deterministic sampling above maxExact. */
export function harmonicCloseness(model: GraphModel, maxExact = 1500, samples = 300, seed = 7): AdaptiveResult {
  const ids = model.nodes.map((n) => n.id);
  const rev = new Map<string, string[]>();
  for (const id of ids) rev.set(id, []);
  for (const e of model.edges) {
    rev.get(e.target)?.push(e.source);
    rev.get(e.source)?.push(e.target);
  }
  const exact = ids.length <= maxExact;
  let targets = ids;
  if (!exact) {
  const k = Math.min(ids.length, Math.max(40, Math.min(samples, Math.round(200000 / ids.length))));
    const rnd = mulberry32(seed);
    targets = [];
    const used = new Set<number>();
    while (targets.length < k) { const idx = Math.floor(rnd() * ids.length); if (!used.has(idx)) { used.add(idx); targets.push(ids[idx]); } }
  }
  const acc = new Map<string, number>();
  for (const id of ids) acc.set(id, 0);
  for (const t of targets) {
    const dist = new Map<string, number>([[t, 0]]);
    const q = [t];
    for (let head = 0; head < q.length; head++) {
      const v = q[head];
      for (const w of rev.get(v) || []) if (!dist.has(w)) { dist.set(w, dist.get(v)! + 1); q.push(w); }
    }
    for (const [id, d] of dist) if (d > 0) acc.set(id, acc.get(id)! + 1 / d);
  }
  if (!exact) { const scale = ids.length / targets.length; for (const [id, v] of acc) acc.set(id, v * scale); }
  return { scores: acc, approximate: !exact };
}

export function commonNeighbors(model: GraphModel, a: string, b: string): GNode[] {
  const adj = new Map<string, Set<string>>();
  for (const n of model.nodes) adj.set(n.id, new Set());
  for (const e of model.edges) { adj.get(e.source)?.add(e.target); adj.get(e.target)?.add(e.source); }
  const A = adj.get(a); const B = adj.get(b);
  if (!A || !B) return [];
  const common = [...A].filter((x) => B.has(x) && x !== a && x !== b);
  return common.map((id) => model.byId.get(id)).filter((n): n is GNode => !!n);
}

export interface Diagnosis {
  unresolved: number;
  duplicateEdges: number;
  isolated: number;
  duplicateTitles: number;
  notes: string[];
}

export function diagnose(model: GraphModel, lang: Language = 'ru'): Diagnosis {
  const unresolved = model.nodes.filter((n) => n.kind === 'ghost').length;
  const seen = new Set<string>();
  let duplicateEdges = 0;
  for (const e of model.edges) {
    const key = `${e.kind}:${e.source}->${e.target}`;
    if (seen.has(key)) duplicateEdges++;
    else seen.add(key);
  }
  const isolated = model.nodes.filter((n) => n.kind === 'doc' && n.degree === 0).length;
  const titles = new Map<string, number>();
  for (const n of model.nodes) if (n.kind === 'doc') { const k = normalizeTitle(n.title); titles.set(k, (titles.get(k) || 0) + 1); }
  let duplicateTitles = 0;
  for (const c of titles.values()) if (c > 1) duplicateTitles += c - 1;
  const notes: string[] = [];
  if (unresolved) notes.push(t(lang, 'Неразрешённых ссылок: {unresolved} (создайте заметки или исправьте ссылки)', { unresolved }));
  if (duplicateEdges) notes.push(t(lang, 'Дублирующихся связей: {duplicateEdges}', { duplicateEdges }));
  if (isolated) notes.push(t(lang, 'Изолированных заметок: {isolated} (может быть нормой)', { isolated }));
  if (duplicateTitles) notes.push(t(lang, 'Заметок с одинаковыми названиями: {duplicateTitles}', { duplicateTitles }));
  if (!notes.length) notes.push(t(lang, 'Структурных проблем не обнаружено.'));
  return { unresolved, duplicateEdges, isolated, duplicateTitles, notes };
}

export function shortestPath(model: GraphModel, start: string, end: string): string[] | null {
  if (start === end) return [start];
  const adj = new Map<string, string[]>();
  for (const n of model.nodes) adj.set(n.id, []);
  for (const e of model.edges) {
    adj.get(e.source)?.push(e.target);
    adj.get(e.target)?.push(e.source);
  }
  const prev = new Map<string, string | null>([[start, null]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur === end) break;
    for (const nb of adj.get(cur) || []) {
      if (!prev.has(nb)) { prev.set(nb, cur); queue.push(nb); }
    }
  }
  if (!prev.has(end)) return null;
  const path: string[] = [];
  let cur: string | null = end;
  while (cur) { path.push(cur); cur = prev.get(cur) ?? null; }
  path.reverse();
  return path;
}

export interface UnlinkedMention {
  sourceId: string;
  sourceTitle: string;
  snippet: string;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Finds documents mentioning `targetNode`'s title in plain text without `[[wiki-link]]` brackets.
 */
export function findUnlinkedMentions(
  binder: Node[],
  targetNode: Node,
  limit = 15,
): UnlinkedMention[] {
  const cleanTitle = targetNode.title.replace(/\u200B/g, '').trim();
  if (cleanTitle.length < 3) return [];

  const escaped = escapeRegExp(cleanTitle);
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${escaped})(?=$|[^\\p{L}\\p{N}])`, 'iu');
  const out: UnlinkedMention[] = [];

  const walkDocs = (list: Node[]) => {
    for (const d of list) {
      if (out.length >= limit) return;
      if (d.kind === 'document' && d.id !== targetNode.id && d.mediaKind !== 'artboard' && d.content) {
        const stripped = d.content.replace(/\[\[[^\]\n]+\]\]/g, (m) => ' '.repeat(m.length));
        const match = re.exec(stripped);
        if (match) {
          const hitIdx = match.index + match[1].length;
          const start = Math.max(0, hitIdx - 28);
          const end = Math.min(d.content.length, hitIdx + cleanTitle.length + 32);
          const snippet = (start > 0 ? '…' : '') + d.content.slice(start, end).replace(/\s+/g, ' ').trim() + (end < d.content.length ? '…' : '');
          out.push({
            sourceId: d.id,
            sourceTitle: d.title.replace(/\u200B/g, '').trim(),
            snippet,
          });
        }
      }
      if (d.children.length > 0) walkDocs(d.children);
    }
  };

  walkDocs(binder);
  return out;
}