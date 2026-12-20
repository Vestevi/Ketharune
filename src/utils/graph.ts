import type { Node } from '../types';
import { t, type Language } from '../i18n.ts';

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
}

const LINK_RE = /\[\[([^\]]+)\]\]/g;
const TAG_RE = /(^|[\s(])#([^\s#.,;:!?()[\]{}]+)/g;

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

export function buildGraph(binder: Node[], opts: BuildOptions): GraphModel {
  if (opts.includeTags && opts.includeGhosts) {
    const cached = graphCacheAll.get(binder);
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

  for (let i = 0; i < folders.length; i++) {
    const f = folders[i];
    pushNode({ id: f.id, title: f.title, kind: 'folder', tags: [], folder: f.folder, degree: 0, x: 0, y: 0 });
  }

  for (let i = 0; i < docs.length; i++) {
    const { node, folder } = docs[i];
    const inlineTags = node.content && node.content.indexOf('#') !== -1 ? extractTags(node.content) : [];
    let tags: string[];
    if (inlineTags.length === 0) {
      tags = node.tags && node.tags.length > 0 ? node.tags : [];
    } else if (!node.tags || node.tags.length === 0) {
      tags = inlineTags.length === 1 ? inlineTags : Array.from(new Set(inlineTags));
    } else {
      tags = Array.from(new Set([...node.tags, ...inlineTags]));
    }
    const gn: GNode = {
      id: node.id,
      title: node.title || 'Без названия',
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
    const key = normalizeTitle(gn.title);
    let bucket = titleMap.get(key);
    if (!bucket) {
      bucket = [];
      titleMap.set(key, bucket);
    }
    bucket.push(node.id);
  }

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
    if (parentDoc) addEdge(node.id, parentDoc, 'nest');
    else if (folderId) addEdge(node.id, folderId, 'folder');
    const gn = byId.get(node.id)!;
    if (node.content && node.content.indexOf('[[') !== -1) {
      const links = extractLinks(node.content);
      for (let li = 0; li < links.length; li++) {
        const target = links[li];
        const normTarget = normalizeTitle(target);
        const ids = titleMap.get(normTarget);
        if (ids && ids.length) {
          for (let j = 0; j < ids.length; j++) addEdge(node.id, ids[j], 'link');
        } else if (opts.includeGhosts) {
          const gid = `ghost:${normTarget}`;
          if (!byId.has(gid)) {
            pushNode({ id: gid, title: target, kind: 'ghost', tags: [], folder: '', degree: 0, x: 0, y: 0 });
          }
          addEdge(node.id, gid, 'link');
        }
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

  const result: GraphModel = { nodes, edges, byId };
  if (opts.includeTags && opts.includeGhosts) {
    graphCacheAll.set(binder, result);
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

function bfsDepth(model: GraphModel, start: string): Map<string, number> {
  const adj = new Map<string, string[]>();
  for (const n of model.nodes) adj.set(n.id, []);
  for (const e of model.edges) { adj.get(e.source)?.push(e.target); adj.get(e.target)?.push(e.source); }
  const dist = new Map<string, number>([[start, 0]]);
  const q = [start];
  for (let head = 0; head < q.length; head++) {
    const cur = q[head];
    for (const nb of adj.get(cur) || []) if (!dist.has(nb)) { dist.set(nb, dist.get(cur)! + 1); q.push(nb); }
  }
  return dist;
}

export function computeLayout(model: GraphModel, kind: LayoutKind, w: number, h: number, centerId: string | null, communities: Map<string, number>): LayoutResult {
  const out: LayoutResult = {};
  const cx = w / 2; const cy = h / 2;
  const total = model.nodes.length;
  const scaleFactor = total > 80 ? Math.max(1, Math.sqrt(total / 60)) : 1;
  const sw = w * scaleFactor;
  const sh = h * scaleFactor;
  const docs = model.nodes.filter((n) => n.kind === 'doc');
  if (kind === 'force' || kind === 'custom' || kind === 'planet') return out;
  if (kind === 'radial' || kind === 'hierarchical') {
    const start = centerId && model.byId.has(centerId) ? centerId : docs[0]?.id;
    const dist = start ? bfsDepth(model, start) : new Map<string, number>();
    let maxD = 1;
    for (const v of dist.values()) if (v > maxD) maxD = v;
    const groups = new Map<number, GNode[]>();
    for (const n of model.nodes) {
      const d = dist.get(n.id) ?? maxD + 1;
      let bucket = groups.get(d);
      if (!bucket) { bucket = []; groups.set(d, bucket); }
      bucket.push(n);
    }
    if (kind === 'radial') {
      const maxR = Math.min(sw, sh) * 0.44;
      for (const [d, arr] of groups) {
        const baseR = (d / (maxD + 1)) * maxR;
        const ringCap = Math.max(12, Math.floor((2 * Math.PI * Math.max(40, baseR)) / 28));
        arr.forEach((n, i) => {
          const ringOffset = Math.floor(i / ringCap) * 26;
          const r = baseR + ringOffset;
          const a = ((i % ringCap) / Math.max(1, Math.min(arr.length, ringCap))) * Math.PI * 2 + (ringOffset * 0.02);
          out[n.id] = { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
        });
      }
    } else {
      const levels = [...groups.keys()].sort((a, b) => a - b);
      const y0 = cy - sh * 0.45;
      const x0 = cx - sw * 0.45;
      for (const d of levels) {
        const arr = groups.get(d)!;
        const y = y0 + (d / Math.max(1, maxD + 1)) * (sh * 0.9);
        arr.forEach((n, i) => {
          out[n.id] = { x: x0 + ((i + 0.5) / arr.length) * (sw * 0.9), y };
        });
      }
    }
    return out;
  }
  // clustered — golden-angle phyllotaxis inside each cluster & spiral packing for many clusters
  const clusters = new Map<number, GNode[]>();
  for (const n of model.nodes) {
    const c = communities.get(n.id) ?? 0;
    let bucket = clusters.get(c);
    if (!bucket) { bucket = []; clusters.set(c, bucket); }
    bucket.push(n);
  }
  const entries = [...clusters.entries()].sort((a, b) => b[1].length - a[1].length);
  const GOLDEN_ANGLE = 2.399963229728653;
  if (entries.length <= 16) {
    const R = Math.min(sw, sh) * 0.34;
    entries.forEach(([, arr], ci) => {
      const ca = (ci / Math.max(1, entries.length)) * Math.PI * 2;
      const ccx = entries.length === 1 ? cx : cx + Math.cos(ca) * R;
      const ccy = entries.length === 1 ? cy : cy + Math.sin(ca) * R;
      if (arr.length <= 24) {
        const rr = Math.max(30, Math.min(110, 26 + arr.length * 3));
        arr.forEach((n, i) => {
          const a = (i / Math.max(1, arr.length)) * Math.PI * 2;
          out[n.id] = { x: ccx + Math.cos(a) * rr, y: ccy + Math.sin(a) * rr };
        });
      } else {
        const spacing = 22;
        arr.forEach((n, i) => {
          const r = spacing * Math.sqrt(i + 1);
          const a = i * GOLDEN_ANGLE;
          out[n.id] = { x: ccx + Math.cos(a) * r, y: ccy + Math.sin(a) * r };
        });
      }
    });
  } else {
    // Pack many communities cleanly on a spiral grid without overlap
    const clusterSpacing = Math.max(90, Math.min(260, 42 * Math.sqrt(total / entries.length + 1)));
    entries.forEach(([, arr], ci) => {
      const cr = clusterSpacing * Math.sqrt(ci + 0.5);
      const ca = ci * GOLDEN_ANGLE;
      const ccx = cx + Math.cos(ca) * cr;
      const ccy = cy + Math.sin(ca) * cr;
      const spacing = 18;
      arr.forEach((n, i) => {
        if (arr.length === 1) {
          out[n.id] = { x: ccx, y: ccy };
        } else {
          const r = spacing * Math.sqrt(i + 0.5);
          const a = i * GOLDEN_ANGLE;
          out[n.id] = { x: ccx + Math.cos(a) * r, y: ccy + Math.sin(a) * r };
        }
      });
    });
  }
  return out;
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
      if (d.kind === 'document' && d.id !== targetNode.id && d.content) {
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