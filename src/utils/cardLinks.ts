import type { CardLink, CardLinkKind } from '../types/index.ts';

export interface CardLinkKindMeta {
  id: CardLinkKind;
  badge: string;
  labelRu: string;
  shortDescRu: string;
  color: string;
  sourceMarker: 'one' | 'many';
  targetMarker: 'one' | 'many';
}

export const CARD_LINK_KINDS: CardLinkKindMeta[] = [
  {
    id: 'oneToMany',
    badge: '1 : N',
    labelRu: 'Один ко многим',
    shortDescRu: 'Главная карточка (1) ведёт к нескольким связанным (N)',
    color: '#f59e0b', // amber
    sourceMarker: 'one',
    targetMarker: 'many',
  },
  {
    id: 'oneToOne',
    badge: '1 : 1',
    labelRu: 'Один к одному',
    shortDescRu: 'Точная парная связь между двумя карточками',
    color: '#10b981', // emerald
    sourceMarker: 'one',
    targetMarker: 'one',
  },
  {
    id: 'manyToOne',
    badge: 'N : 1',
    labelRu: 'Многие к одному',
    shortDescRu: 'Несколько карточек (N) сходятся к одной целевой (1)',
    color: '#0ea5e9', // sky
    sourceMarker: 'many',
    targetMarker: 'one',
  },
  {
    id: 'manyToMany',
    badge: 'N : M',
    labelRu: 'Многие ко многим',
    shortDescRu: 'Взаимная перекрёстная связь (равные узлы сети)',
    color: '#a855f7', // violet
    sourceMarker: 'many',
    targetMarker: 'many',
  },
];

const KIND_META_MAP = new Map<CardLinkKind, CardLinkKindMeta>(
  CARD_LINK_KINDS.map((k) => [k.id, k]),
);

export function normalizeCardLinkKind(raw?: string): CardLinkKind {
  if (raw === 'oneToOne' || raw === 'oneToMany' || raw === 'manyToOne' || raw === 'manyToMany') {
    return raw;
  }
  return 'oneToMany';
}

export function getCardLinkMeta(kind?: CardLinkKind | string): CardLinkKindMeta {
  return KIND_META_MAP.get(normalizeCardLinkKind(kind)) ?? CARD_LINK_KINDS[0];
}

export const NETWORK_PALETTE: string[] = [
  '#f59e0b', // amber
  '#06b6d4', // cyan
  '#a855f7', // violet
  '#10b981', // emerald
  '#ec4899', // pink
  '#3b82f6', // blue
  '#f97316', // orange
  '#84cc16', // lime
];

export interface ConnectedNetwork {
  /** 1-based human-readable network index (Сеть #1, Сеть #2...) */
  index: number;
  id: string;
  color: string;
  nodeIds: string[];
  linkIds: string[];
  rootIds: string[];
}

export interface CardLinkGraphIndex {
  validLinks: CardLink[];
  outgoing: Map<string, CardLink[]>;
  incoming: Map<string, CardLink[]>;
  /** Undirected adjacency list for transitive network discovery */
  neighbors: Map<string, Set<string>>;
  /** All connected components (size >= 2), ordered by size desc then first appearance */
  networks: ConnectedNetwork[];
  /** Maps any linked card ID -> its full ConnectedNetwork (so 1+5+1 = all 7 share one network!) */
  networkByNodeId: Map<string, ConnectedNetwork>;
}

/**
 * Builds direct + transitive connected-component index for all project card links.
 * If Card A links to 5 cards and A (or any of the 5) links to Card G,
 * ALL 7 cards belong to the exact same ConnectedNetwork.
 */
export function buildCardLinkIndex(
  validDocIds: Iterable<string>,
  rawLinks: CardLink[] | undefined,
): CardLinkGraphIndex {
  const docSet = new Set<string>(validDocIds);
  const docOrder = new Map<string, number>();
  let ord = 0;
  for (const id of docSet) docOrder.set(id, ord++);

  const validLinks: CardLink[] = [];
  const outgoing = new Map<string, CardLink[]>();
  const incoming = new Map<string, CardLink[]>();
  const neighbors = new Map<string, Set<string>>();

  const addNeighbor = (a: string, b: string) => {
    let sa = neighbors.get(a);
    if (!sa) {
      sa = new Set<string>();
      neighbors.set(a, sa);
    }
    sa.add(b);
  };

  for (const raw of rawLinks ?? []) {
    if (!raw || !raw.sourceId || !raw.targetId || raw.sourceId === raw.targetId) continue;
    if (!docSet.has(raw.sourceId) || !docSet.has(raw.targetId)) continue;
    const lnk: CardLink = {
      ...raw,
      kind: normalizeCardLinkKind(raw.kind),
    };
    validLinks.push(lnk);

    const outArr = outgoing.get(lnk.sourceId);
    if (outArr) outArr.push(lnk);
    else outgoing.set(lnk.sourceId, [lnk]);

    const inArr = incoming.get(lnk.targetId);
    if (inArr) inArr.push(lnk);
    else incoming.set(lnk.targetId, [lnk]);

    addNeighbor(lnk.sourceId, lnk.targetId);
    addNeighbor(lnk.targetId, lnk.sourceId);
  }

  // BFS to find every transitive connected component (size >= 2)
  const visited = new Set<string>();
  const rawComponents: Array<{ nodeIds: string[]; linkIds: string[]; rootIds: string[]; firstOrd: number }> = [];

  for (const startId of neighbors.keys()) {
    if (visited.has(startId)) continue;
    const queue = [startId];
    visited.add(startId);
    const compNodes: string[] = [];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      compNodes.push(cur);
      for (const nb of neighbors.get(cur) ?? []) {
        if (!visited.has(nb)) {
          visited.add(nb);
          queue.push(nb);
        }
      }
    }
    if (compNodes.length < 2) continue;
    compNodes.sort((a, b) => (docOrder.get(a) ?? 0) - (docOrder.get(b) ?? 0));
    const compSet = new Set(compNodes);
    const compLinks = validLinks.filter((l) => compSet.has(l.sourceId) && compSet.has(l.targetId));

    // Identify natural roots (nodes with outgoing links and zero incoming links; fallback to highest out-degree)
    let roots = compNodes.filter(
      (id) => (incoming.get(id)?.length ?? 0) === 0 && (outgoing.get(id)?.length ?? 0) > 0,
    );
    if (roots.length === 0) {
      const sortedByDeg = [...compNodes].sort(
        (a, b) =>
          (outgoing.get(b)?.length ?? 0) - (outgoing.get(a)?.length ?? 0) ||
          (docOrder.get(a) ?? 0) - (docOrder.get(b) ?? 0),
      );
      roots = [sortedByDeg[0]];
    }

    rawComponents.push({
      nodeIds: compNodes,
      linkIds: compLinks.map((l) => l.id),
      rootIds: roots,
      firstOrd: docOrder.get(compNodes[0]) ?? 0,
    });
  }

  rawComponents.sort((a, b) => b.nodeIds.length - a.nodeIds.length || a.firstOrd - b.firstOrd);

  const networks: ConnectedNetwork[] = [];
  const networkByNodeId = new Map<string, ConnectedNetwork>();

  rawComponents.forEach((c, idx) => {
    const net: ConnectedNetwork = {
      index: idx + 1,
      id: `net_${idx + 1}`,
      color: NETWORK_PALETTE[idx % NETWORK_PALETTE.length],
      nodeIds: c.nodeIds,
      linkIds: c.linkIds,
      rootIds: c.rootIds,
    };
    networks.push(net);
    for (const nid of c.nodeIds) networkByNodeId.set(nid, net);
  });

  return { validLinks, outgoing, incoming, neighbors, networks, networkByNodeId };
}

/**
 * Computes shortest undirected hop distance from `originId` to EVERY card in its
 * transitive network (0 = self, 1 = direct link, 2+ = transitive chain member).
 */
export function computeTransitiveHops(
  index: CardLinkGraphIndex,
  originId: string,
): Map<string, number> {
  const hops = new Map<string, number>();
  hops.set(originId, 0);
  const queue: string[] = [originId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const dist = hops.get(cur)!;
    for (const nb of index.neighbors.get(cur) ?? []) {
      if (!hops.has(nb)) {
        hops.set(nb, dist + 1);
        queue.push(nb);
      }
    }
  }
  return hops;
}

export interface CardBox {
  id: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
}

export interface RoutedGutterEdge {
  link: CardLink;
  color: string;
  pathD: string;
  /** Exact start anchor + unit outward tangent (from card border into gutter) */
  x1: number;
  y1: number;
  ux1: number;
  uy1: number;
  /** Exact end anchor + unit inward tangent (from gutter into target card border) */
  x2: number;
  y2: number;
  ux2: number;
  uy2: number;
  /** Midpoint along the gutter path for placing an optional badge */
  mx: number;
  my: number;
}

/**
 * Builds a clean rounded-corner SVG path through a polyline of orthogonal points.
 */
function roundedOrthogonalPath(pts: Array<[number, number]>, radius = 8): string {
  // Collapse redundant collinear or zero-length points
  const clean: Array<[number, number]> = [];
  for (const p of pts) {
    if (clean.length === 0) {
      clean.push(p);
      continue;
    }
    const prev = clean[clean.length - 1];
    if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) < 0.5) continue;
    if (clean.length >= 2) {
      const pprev = clean[clean.length - 2];
      const sameX = Math.abs(pprev[0] - prev[0]) < 0.5 && Math.abs(prev[0] - p[0]) < 0.5;
      const sameY = Math.abs(pprev[1] - prev[1]) < 0.5 && Math.abs(prev[1] - p[1]) < 0.5;
      if (sameX || sameY) {
        clean[clean.length - 1] = p;
        continue;
      }
    }
    clean.push(p);
  }
  if (clean.length < 2) return '';
  if (clean.length === 2) {
    return `M ${clean[0][0].toFixed(1)} ${clean[0][1].toFixed(1)} L ${clean[1][0].toFixed(1)} ${clean[1][1].toFixed(1)}`;
  }

  let d = `M ${clean[0][0].toFixed(1)} ${clean[0][1].toFixed(1)}`;
  for (let i = 1; i < clean.length - 1; i++) {
    const [x0, y0] = clean[i - 1];
    const [x1, y1] = clean[i];
    const [x2, y2] = clean[i + 1];
    const d1 = Math.hypot(x1 - x0, y1 - y0);
    const d2 = Math.hypot(x2 - x1, y2 - y1);
    const r = Math.min(radius, d1 * 0.45, d2 * 0.45);
    const ax = x1 - ((x1 - x0) / (d1 || 1)) * r;
    const ay = y1 - ((y1 - y0) / (d1 || 1)) * r;
    const bx = x1 + ((x2 - x1) / (d2 || 1)) * r;
    const by = y1 + ((y2 - y1) / (d2 || 1)) * r;
    d += ` L ${ax.toFixed(1)} ${ay.toFixed(1)} Q ${x1.toFixed(1)} ${y1.toFixed(1)}, ${bx.toFixed(1)} ${by.toFixed(1)}`;
  }
  const last = clean[clean.length - 1];
  d += ` L ${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
  return d;
}

/**
 * Routes SVG link paths strictly through the horizontal & vertical gutters BETWEEN
 * grid cards (never slicing diagonally across card text!), with staggered parallel
 * bus lanes when a card connects to 3, 5, or 10 targets.
 */
export function routeOrthogonalGridLinks(
  links: CardLink[],
  rects: Map<string, CardBox>,
  padTop = 18,
): RoutedGutterEdge[] {
  // Cluster cards into horizontal rows to locate true horizontal gutters between rows
  const boxes = [...rects.values()];
  if (boxes.length === 0 || links.length === 0) return [];

  const sortedByTop = [...boxes].sort((a, b) => a.top - b.top);
  const rows: Array<{ top: number; bottom: number; items: CardBox[] }> = [];
  for (const b of sortedByTop) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(b.top - last.top) < Math.min(b.h, 60) * 0.6) {
      last.top = Math.min(last.top, b.top);
      last.bottom = Math.max(last.bottom, b.bottom);
      last.items.push(b);
    } else {
      rows.push({ top: b.top, bottom: b.bottom, items: [b] });
    }
  }
  const rowIdxOf = new Map<string, number>();
  rows.forEach((r, ri) => {
    for (const it of r.items) rowIdxOf.set(it.id, ri);
  });

  // Count per-card-side exits/entries so anchors on each side spread cleanly without touching
  const sideBuckets = new Map<string, string[]>();
  const linkSides = new Map<string, { srcSide: string; tgtSide: string }>();

  for (const l of links) {
    const a = rects.get(l.sourceId);
    const b = rects.get(l.targetId);
    if (!a || !b) continue;
    const ra = rowIdxOf.get(a.id) ?? 0;
    const rb = rowIdxOf.get(b.id) ?? 0;
    let srcSide: string;
    let tgtSide: string;
    if (ra === rb) {
      const leftCard = a.cx <= b.cx ? a : b;
      const rightCard = a.cx <= b.cx ? b : a;
      const blocked = rows[ra].items.some(
        (mid) => mid.id !== a.id && mid.id !== b.id && mid.cx > leftCard.cx && mid.cx < rightCard.cx,
      );
      if (!blocked) {
        srcSide = a.cx <= b.cx ? 'right' : 'left';
        tgtSide = a.cx <= b.cx ? 'left' : 'right';
      } else {
        srcSide = 'top';
        tgtSide = 'top';
      }
    } else if (rb > ra) {
      srcSide = 'bottom';
      tgtSide = 'top';
    } else {
      srcSide = 'top';
      tgtSide = 'bottom';
    }
    linkSides.set(l.id, { srcSide, tgtSide });
    const sk = `${l.sourceId}:${srcSide}`;
    const tk = `${l.targetId}:${tgtSide}`;
    const sa = sideBuckets.get(sk);
    if (sa) sa.push(l.id);
    else sideBuckets.set(sk, [l.id]);
    const ta = sideBuckets.get(tk);
    if (ta) ta.push(l.id);
    else sideBuckets.set(tk, [l.id]);
  }

  const slotOf = (cardId: string, side: string, linkId: string) => {
    const arr = sideBuckets.get(`${cardId}:${side}`);
    if (!arr || arr.length <= 1) return { idx: 0, total: 1 };
    return { idx: Math.max(0, arr.indexOf(linkId)), total: arr.length };
  };

  const result: RoutedGutterEdge[] = [];

  for (const link of links) {
    const a = rects.get(link.sourceId);
    const b = rects.get(link.targetId);
    const sides = linkSides.get(link.id);
    if (!a || !b || !sides) continue;

    const meta = getCardLinkMeta(link.kind);
    const srcSlot = slotOf(link.sourceId, sides.srcSide, link.id);
    const tgtSlot = slotOf(link.targetId, sides.tgtSide, link.id);
    const outTotal = srcSlot.total;
    const outIdx = srcSlot.idx;
    const inTotal = tgtSlot.total;
    const inIdx = tgtSlot.idx;

    const spreadOut = outTotal > 1 ? ((outIdx / (outTotal - 1)) - 0.5) * 0.64 : 0;
    const spreadIn = inTotal > 1 ? ((inIdx / (inTotal - 1)) - 0.5) * 0.64 : 0;
    const laneShift = (outIdx - (outTotal - 1) / 2) * 5.5;

    const ra = rowIdxOf.get(a.id) ?? 0;
    const rb = rowIdxOf.get(b.id) ?? 0;

    let pts: Array<[number, number]>;
    let ux1 = 0, uy1 = 0, ux2 = 0, uy2 = 0;
    let mx = 0, my = 0;

    if (ra === rb) {
      // Same row! Check if immediately adjacent horizontally (no card in between)
      const leftCard = a.cx <= b.cx ? a : b;
      const rightCard = a.cx <= b.cx ? b : a;
      const blocked = rows[ra].items.some(
        (mid) => mid.id !== a.id && mid.id !== b.id && mid.cx > leftCard.cx && mid.cx < rightCard.cx,
      );
      if (!blocked) {
        // Adjacent horizontally — short crisp horizontal bridge right across the vertical gutter!
        const dir = a.cx <= b.cx ? 1 : -1;
        const x1 = dir > 0 ? a.right : a.left;
        const x2 = dir > 0 ? b.left : b.right;
        const y1 = a.cy + spreadOut * a.h * 0.5;
        const y2 = b.cy + spreadIn * b.h * 0.5;
        const midX = (x1 + x2) / 2 + laneShift * 0.4;
        pts = [[x1, y1], [midX, y1], [midX, y2], [x2, y2]];
        ux1 = dir; uy1 = 0;
        ux2 = dir; uy2 = 0;
        mx = midX;
        my = (y1 + y2) / 2;
      } else {
        // Non-adjacent in same row — route strictly inside the horizontal gutter ABOVE the row!
        const x1 = a.cx + spreadOut * a.w * 0.55;
        const x2 = b.cx + spreadIn * b.w * 0.55;
        const y1 = a.top;
        const y2 = b.top;
        const prevRowBottom = ra > 0 ? rows[ra - 1].bottom : Math.max(2, rows[0].top - padTop);
        const gutterMid = (prevRowBottom + rows[ra].top) / 2;
        const busY = Math.max(5, Math.min(rows[ra].top - 7, gutterMid + laneShift * 0.7));
        pts = [[x1, y1], [x1, busY], [x2, busY], [x2, y2]];
        ux1 = 0; uy1 = -1;
        ux2 = 0; uy2 = 1;
        mx = (x1 + x2) / 2;
        my = busY;
      }
    } else if (rb > ra) {
      // Source row ABOVE target row — exit bottom of source into horizontal gutter below source row,
      // then travel cleanly into target's top!
      const x1 = a.cx + spreadOut * a.w * 0.55;
      const x2 = b.cx + spreadIn * b.w * 0.55;
      const y1 = a.bottom;
      const y2 = b.top;
      if (rb === ra + 1) {
        // Adjacent rows — route purely inside the horizontal gutter between row ra and row rb!
        const gutterMid = (rows[ra].bottom + rows[rb].top) / 2;
        const busY = Math.max(rows[ra].bottom + 6, Math.min(rows[rb].top - 6, gutterMid + laneShift * 0.7));
        pts = [[x1, y1], [x1, busY], [x2, busY], [x2, y2]];
        ux1 = 0; uy1 = 1;
        ux2 = 0; uy2 = 1;
        mx = (x1 + x2) / 2;
        my = busY;
      } else {
        // Multi-row jump (e.g. Row 0 -> Row 2) — route via gutter below ra, then along the
        // nearest clean vertical gutter between columns, then into gutter above rb!
        const gutterTop = (rows[ra].bottom + rows[ra + 1].top) / 2;
        const gutterBot = (rows[rb - 1].bottom + rows[rb].top) / 2;
        // Find vertical gutter closest to target x2 that avoids all intermediate rows
        const colEdges: number[] = [];
        const refRow = rows[ra + 1].items.slice().sort((p, q) => p.left - q.left);
        if (refRow.length > 0) {
          colEdges.push(Math.max(6, refRow[0].left - 10));
          for (let ci = 0; ci < refRow.length - 1; ci++) {
            colEdges.push((refRow[ci].right + refRow[ci + 1].left) / 2);
          }
          colEdges.push(refRow[refRow.length - 1].right + 10);
        }
        const bestV = colEdges.reduce(
          (best, cand) => (Math.abs(cand - x2) < Math.abs(best - x2) ? cand : best),
          colEdges[0] ?? Math.max(6, a.left - 10),
        );
        const vx = bestV + laneShift * 0.45;
        pts = [[x1, y1], [x1, gutterTop], [vx, gutterTop], [vx, gutterBot], [x2, gutterBot], [x2, y2]];
        ux1 = 0; uy1 = 1;
        ux2 = 0; uy2 = 1;
        mx = vx;
        my = (gutterTop + gutterBot) / 2;
      }
    } else {
      // Source row BELOW target row (rb < ra) — exit top of source into gutter above ra, route to bottom of target!
      const x1 = a.cx + spreadOut * a.w * 0.55;
      const x2 = b.cx + spreadIn * b.w * 0.55;
      const y1 = a.top;
      const y2 = b.bottom;
      if (ra === rb + 1) {
        const gutterMid = (rows[rb].bottom + rows[ra].top) / 2;
        const busY = Math.max(rows[rb].bottom + 6, Math.min(rows[ra].top - 6, gutterMid + laneShift * 0.7));
        pts = [[x1, y1], [x1, busY], [x2, busY], [x2, y2]];
        ux1 = 0; uy1 = -1;
        ux2 = 0; uy2 = -1;
        mx = (x1 + x2) / 2;
        my = busY;
      } else {
        const gutterSrc = (rows[ra - 1].bottom + rows[ra].top) / 2;
        const gutterDst = (rows[rb].bottom + rows[rb + 1].top) / 2;
        const refRow = rows[rb + 1].items.slice().sort((p, q) => p.left - q.left);
        const colEdges: number[] = [];
        if (refRow.length > 0) {
          colEdges.push(Math.max(6, refRow[0].left - 10));
          for (let ci = 0; ci < refRow.length - 1; ci++) {
            colEdges.push((refRow[ci].right + refRow[ci + 1].left) / 2);
          }
          colEdges.push(refRow[refRow.length - 1].right + 10);
        }
        const bestV = colEdges.reduce(
          (best, cand) => (Math.abs(cand - x2) < Math.abs(best - x2) ? cand : best),
          colEdges[0] ?? Math.max(6, a.left - 10),
        );
        const vx = bestV + laneShift * 0.45;
        pts = [[x1, y1], [x1, gutterSrc], [vx, gutterSrc], [vx, gutterDst], [x2, gutterDst], [x2, y2]];
        ux1 = 0; uy1 = -1;
        ux2 = 0; uy2 = -1;
        mx = vx;
        my = (gutterSrc + gutterDst) / 2;
      }
    }

    const startPt = pts[0];
    const endPt = pts[pts.length - 1];
    result.push({
      link,
      color: meta.color,
      pathD: roundedOrthogonalPath(pts, 8),
      x1: startPt[0],
      y1: startPt[1],
      ux1,
      uy1,
      x2: endPt[0],
      y2: endPt[1],
      ux2,
      uy2,
      mx,
      my,
    });
  }

  return result;
}

export interface FlowNodePos {
  x: number;
  y: number;
  tier: number;
  networkId: string | null;
}

export interface FlowGroupFrame {
  network: ConnectedNetwork;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface NetworkFlowLayout {
  positions: Record<string, FlowNodePos>;
  frames: FlowGroupFrame[];
  width: number;
  height: number;
}

/**
 * Computes a clean, spacious left-to-right topological tier layout for every connected
 * network (with zero overlapping cards and generous 140px horizontal channels for curves),
 * placing unlinked cards neatly in a compact row below.
 */
export function computeNetworkFlowLayout(
  docIds: string[],
  index: CardLinkGraphIndex,
  cardW = 236,
  cardH = 128,
): NetworkFlowLayout {
  const positions: Record<string, FlowNodePos> = {};
  const frames: FlowGroupFrame[] = [];
  const colGap = 172;
  const rowGap = 34;
  const groupPadX = 28;
  const groupPadTop = 44;
  const groupPadBottom = 26;
  const groupGapY = 44;

  let cursorY = 32;
  let maxW = 860;

  for (const net of index.networks) {
    // Assign topological tiers by BFS starting from net.rootIds (respecting directed outgoing first, then undirected fallback)
    const tierOf = new Map<string, number>();
    const queue: string[] = [];
    for (const r of net.rootIds) {
      tierOf.set(r, 0);
      queue.push(r);
    }
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const curT = tierOf.get(cur)!;
      // Prefer directed outgoing edges first so Parent -> Children flows cleanly Left -> Right
      for (const l of index.outgoing.get(cur) ?? []) {
        if (!tierOf.has(l.targetId)) {
          tierOf.set(l.targetId, curT + 1);
          queue.push(l.targetId);
        }
      }
      // Also reach any parent/incoming nodes attached to this component (e.g. G -> A where A -> 5 children!)
      for (const l of index.incoming.get(cur) ?? []) {
        if (!tierOf.has(l.sourceId)) {
          tierOf.set(l.sourceId, Math.max(0, curT - 1));
          queue.push(l.sourceId);
        }
      }
    }
    // Safety net for any remaining node in net
    for (const nid of net.nodeIds) {
      if (!tierOf.has(nid)) tierOf.set(nid, 0);
    }

    // Group by tier
    const byTier = new Map<number, string[]>();
    for (const nid of net.nodeIds) {
      const tr = tierOf.get(nid) ?? 0;
      const list = byTier.get(tr);
      if (list) list.push(nid);
      else byTier.set(tr, [nid]);
    }
    const sortedTiers = [...byTier.keys()].sort((a, b) => a - b);
    const maxRowsInTier = Math.max(1, ...sortedTiers.map((tr) => byTier.get(tr)!.length));
    const innerH = maxRowsInTier * cardH + (maxRowsInTier - 1) * rowGap;
    const innerW = sortedTiers.length * cardW + Math.max(0, sortedTiers.length - 1) * colGap;

    const frameX = 28;
    const frameY = cursorY;
    const frameW = innerW + groupPadX * 2;
    const frameH = innerH + groupPadTop + groupPadBottom;
    frames.push({ network: net, x: frameX, y: frameY, w: frameW, h: frameH });

    sortedTiers.forEach((tr, colIdx) => {
      const ids = byTier.get(tr)!;
      const colH = ids.length * cardH + (ids.length - 1) * rowGap;
      const startY = frameY + groupPadTop + (innerH - colH) / 2;
      const x = frameX + groupPadX + colIdx * (cardW + colGap);
      ids.forEach((nid, rIdx) => {
        positions[nid] = {
          x: Math.round(x),
          y: Math.round(startY + rIdx * (cardH + rowGap)),
          tier: colIdx,
          networkId: net.id,
        };
      });
    });

    maxW = Math.max(maxW, frameX + frameW + 48);
    cursorY = frameY + frameH + groupGapY;
  }

  // Place unlinked cards neatly in a multi-column shelf below connected networks
  const unlinked = docIds.filter((id) => !positions[id]);
  if (unlinked.length > 0) {
    const cols = Math.max(3, Math.min(5, Math.floor((maxW - 56) / (cardW + 28))));
    const startY = cursorY + 24;
    unlinked.forEach((id, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      positions[id] = {
        x: 36 + c * (cardW + 28),
        y: startY + r * (cardH + 24),
        tier: 0,
        networkId: null,
      };
    });
    const totalRows = Math.ceil(unlinked.length / cols);
    cursorY = startY + totalRows * (cardH + 24) + 32;
    maxW = Math.max(maxW, 36 + cols * (cardW + 28) + 36);
  }

  return {
    positions,
    frames,
    width: Math.max(860, maxW),
    height: Math.max(480, cursorY + 24),
  };
}

/**
 * Generates crisp ER-style SVG path strings for a card-border endpoint marker:
 * - `'one'`  -> double perpendicular bar (`||`) outside the card border
 * - `'many'` -> 3-prong crow's foot (`∈`) fanning cleanly onto the card border
 * `(outX, outY)` MUST be the unit vector pointing OUTWARD from the card border along the edge.
 */
export function buildEndpointMarkerPath(
  x: number,
  y: number,
  outX: number,
  outY: number,
  marker: 'one' | 'many',
): string {
  const len = Math.hypot(outX, outY) || 1;
  const ux = outX / len;
  const uy = outY / len;
  const px = -uy;
  const py = ux;

  if (marker === 'one') {
    const d1 = 7;
    const d2 = 11;
    const half = 5.5;
    const c1x = x + ux * d1;
    const c1y = y + uy * d1;
    const c2x = x + ux * d2;
    const c2y = y + uy * d2;
    return [
      `M ${(c1x - px * half).toFixed(1)} ${(c1y - py * half).toFixed(1)} L ${(c1x + px * half).toFixed(1)} ${(c1y + py * half).toFixed(1)}`,
      `M ${(c2x - px * half).toFixed(1)} ${(c2y - py * half).toFixed(1)} L ${(c2x + px * half).toFixed(1)} ${(c2y + py * half).toFixed(1)}`,
    ].join(' ');
  }

  // 'many' -> crow's foot fanning from base at d=13 onto card edge at d=1.5
  const baseX = x + ux * 13;
  const baseY = y + uy * 13;
  const tipX = x + ux * 1.5;
  const tipY = y + uy * 1.5;
  const spread = 6.5;
  const f1x = tipX + px * spread;
  const f1y = tipY + py * spread;
  const f2x = tipX - px * spread;
  const f2y = tipY - py * spread;
  return [
    `M ${baseX.toFixed(1)} ${baseY.toFixed(1)} L ${f1x.toFixed(1)} ${f1y.toFixed(1)}`,
    `M ${baseX.toFixed(1)} ${baseY.toFixed(1)} L ${f2x.toFixed(1)} ${f2y.toFixed(1)}`,
    `M ${baseX.toFixed(1)} ${baseY.toFixed(1)} L ${tipX.toFixed(1)} ${tipY.toFixed(1)}`,
  ].join(' ');
}
