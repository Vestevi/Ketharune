export interface SimPt {
  x: number;
  y: number;
}

export interface SimEdge {
  source: string;
  target: string;
}

export interface ForceOptions {
  repulsion: number;
  linkLength: number;
  linkStrength?: number;
  gravity: number;
  centerX: number;
  centerY: number;
  dragId?: string | null;
  pinnedIds?: ReadonlySet<string>;
  theta?: number;
}

interface QTNode {
  x: number;
  y: number;
  half: number;
  mass: number;
  cx: number;
  cy: number;
  bodyIdx: number;
  children: (QTNode | null)[] | null;
}

const MAX_QT_DEPTH = 24;
const MAX_STEP = 40;

function createCell(x: number, y: number, half: number): QTNode {
  return { x, y, half, mass: 0, cx: 0, cy: 0, bodyIdx: -1, children: null };
}

function insertBody(root: QTNode, idx: number, bx: number, by: number, depth = 0): void {
  if (root.mass === 0 && !root.children) {
    root.mass = 1;
    root.cx = bx;
    root.cy = by;
    root.bodyIdx = idx;
    return;
  }

  // Update center of mass
  const totalMass = root.mass + 1;
  root.cx = (root.cx * root.mass + bx) / totalMass;
  root.cy = (root.cy * root.mass + by) / totalMass;
  root.mass = totalMass;

  // At max depth (coincident points), aggregate without subdividing further
  if (depth >= MAX_QT_DEPTH) {
    root.bodyIdx = -1;
    return;
  }

  if (!root.children) {
    root.children = [null, null, null, null];
    const oldIdx = root.bodyIdx;
    root.bodyIdx = -1;
    if (oldIdx >= 0) {
      // Old single-body coordinates were saved in cx/cy before the update? Compute from old weighted sum:
      const oldX = (root.cx * totalMass - bx) / (totalMass - 1);
      const oldY = (root.cy * totalMass - by) / (totalMass - 1);
      putIntoChild(root, oldIdx, oldX, oldY, depth + 1);
    }
  }

  putIntoChild(root, idx, bx, by, depth + 1);
}

function putIntoChild(parent: QTNode, idx: number, bx: number, by: number, depth: number): void {
  const half = parent.half * 0.5;
  const east = bx >= parent.x;
  const south = by >= parent.y;
  const quad = (south ? 2 : 0) + (east ? 1 : 0);
  if (!parent.children![quad]) {
    parent.children![quad] = createCell(
      parent.x + (east ? half : -half),
      parent.y + (south ? half : -half),
      half,
    );
  }
  insertBody(parent.children![quad]!, idx, bx, by, depth);
}

export class BarnesHutTree {
  readonly root: QTNode;

  constructor(xs: Float64Array, ys: Float64Array, count: number) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < count; i++) {
      const x = xs[i];
      const y = ys[i];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    const span = Math.max(100, maxX - minX, maxY - minY);
    const cx = Number.isFinite(minX) ? (minX + maxX) * 0.5 : 0;
    const cy = Number.isFinite(minY) ? (minY + maxY) * 0.5 : 0;
    this.root = createCell(cx, cy, span * 0.55);
    for (let i = 0; i < count; i++) {
      insertBody(this.root, i, xs[i], ys[i], 0);
    }
  }

  applyRepulsion(
    idx: number,
    bx: number,
    by: number,
    repulsion: number,
    theta: number,
    fx: Float64Array,
    fy: Float64Array,
  ): void {
    const stack: QTNode[] = [this.root];
    const thetaSq = theta * theta;
    while (stack.length > 0) {
      const node = stack.pop()!;
      if (node.mass === 0) continue;
      if (!node.children && node.bodyIdx === idx) continue;

      let dx = bx - node.cx;
      let dy = by - node.cy;
      let d2 = dx * dx + dy * dy;

      if (!node.children) {
        // Coincident or leaf cell: nudge apart deterministically when overlapping exactly
        if (d2 < 0.01) {
          const angle = ((idx % 12) / 12) * Math.PI * 2;
          dx = Math.cos(angle);
          dy = Math.sin(angle);
          d2 = 1;
        }
        const dist = Math.sqrt(d2);
        const invD = 1 / dist;
        // Softened Coulomb repulsion + short-range collision push so nodes never stick or explode
        const f = (repulsion * node.mass) / (d2 + 80);
        const collide = dist < 28 ? ((28 - dist) / 28) * 18 : 0;
        fx[idx] += dx * invD * (f + collide);
        fy[idx] += dy * invD * (f + collide);
        continue;
      }

      const width = node.half * 2;
      if ((width * width) < thetaSq * d2) {
        if (d2 < 0.01) d2 = 1;
        const invD = 1 / Math.sqrt(d2);
        const f = (repulsion * node.mass) / (d2 + 80);
        fx[idx] += dx * invD * f;
        fy[idx] += dy * invD * f;
      } else {
        for (let q = 0; q < 4; q++) {
          const child = node.children[q];
          if (child && child.mass > 0) stack.push(child);
        }
      }
    }
  }
}

/**
 * Advances one force-directed layout tick using O(N log N) Barnes-Hut repulsion,
 * Hooke spring edges, central gravity, and clamped step displacements.
 */
export function stepForceSimulation(
  nodeIds: readonly string[],
  edges: readonly SimEdge[],
  posMap: Record<string, SimPt>,
  opts: ForceOptions,
): void {
  const n = nodeIds.length;
  if (n === 0) return;

  const indexOf = new Map<string, number>();
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  const fx = new Float64Array(n);
  const fy = new Float64Array(n);
  const fixed = new Uint8Array(n);

  for (let i = 0; i < n; i++) {
    const id = nodeIds[i];
    indexOf.set(id, i);
    const p = posMap[id];
    xs[i] = p && Number.isFinite(p.x) ? p.x : opts.centerX;
    ys[i] = p && Number.isFinite(p.y) ? p.y : opts.centerY;
    if (opts.dragId === id || opts.pinnedIds?.has(id)) {
      fixed[i] = 1;
    }
  }

  const tree = new BarnesHutTree(xs, ys, n);
  const theta = opts.theta ?? 0.75;
  for (let i = 0; i < n; i++) {
    if (fixed[i]) continue;
    tree.applyRepulsion(i, xs[i], ys[i], opts.repulsion, theta, fx, fy);
  }

  // Degree-weighted edge springs matching graphWorker
  const degree = new Uint32Array(n);
  for (let i = 0; i < edges.length; i++) {
    const si = indexOf.get(edges[i].source);
    const ti = indexOf.get(edges[i].target);
    if (si === undefined || ti === undefined || si === ti) continue;
    degree[si]++;
    degree[ti]++;
  }
  const strength = Math.max(0.05, Math.min(1.5, opts.linkStrength ?? 0.35));
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    const si = indexOf.get(e.source);
    const ti = indexOf.get(e.target);
    if (si === undefined || ti === undefined || si === ti) continue;
    const dx = xs[ti] - xs[si];
    const dy = ys[ti] - ys[si];
    const d = Math.hypot(dx, dy) || 0.01;
    const minDeg = Math.max(1, Math.min(degree[si], degree[ti]));
    const weight = 1 / Math.sqrt(minDeg);
    const force = (d - opts.linkLength) * 0.08 * strength * weight;
    const sfx = (dx / d) * force;
    const sfy = (dy / d) * force;
    if (!fixed[si]) {
      fx[si] += sfx;
      fy[si] += sfy;
    }
    if (!fixed[ti]) {
      fx[ti] -= sfx;
      fy[ti] -= sfy;
    }
  }

  // Central gravity & damped integration with displacement clamp
  for (let i = 0; i < n; i++) {
    if (fixed[i]) continue;
    const vx = (fx[i] + (opts.centerX - xs[i]) * opts.gravity) * 0.82;
    const vy = (fy[i] + (opts.centerY - ys[i]) * opts.gravity) * 0.82;
    const mag = Math.hypot(vx, vy);
    const scale = mag > MAX_STEP ? MAX_STEP / mag : 1;
    posMap[nodeIds[i]] = {
      x: xs[i] + vx * scale,
      y: ys[i] + vy * scale,
    };
  }
}
