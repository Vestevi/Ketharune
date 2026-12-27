import { rustBridge } from '../core/RustBridge';

/**
 * Off-main-thread Force-Directed Layout Worker using a zero-GC flat-array
 * Barnes-Hut quadtree. On Tauri desktop, automatically accelerates large graphs
 * via the multi-core Rust + x86_64 AVX2 Assembly engine over raw binary IPC!
 */

export interface WorkerSimInit {
  nodeCount: number;
  xs: Float32Array;
  ys: Float32Array;
  edgeSources: Int32Array;
  edgeTargets: Int32Array;
  fixed: Uint8Array;
  repulsion: number;
  linkLength: number;
  linkStrength?: number;
  gravity: number;
  centerX: number;
  centerY: number;
  alpha: number;
  maxIterations: number;
  targetFps: number;
}

export interface WorkerSimUpdate {
  repulsion?: number;
  linkLength?: number;
  linkStrength?: number;
  gravity?: number;
  centerX?: number;
  centerY?: number;
  alpha?: number;
  targetFps?: number;
  dragIdx?: number;
  dragX?: number;
  dragY?: number;
  fixed?: Uint8Array;
}

export interface GraphPhysicsHandle {
  start(init: WorkerSimInit): void;
  update(patch: WorkerSimUpdate): void;
  stop(): void;
  dispose(): void;
}

const WORKER_SOURCE = `
'use strict';
let N = 0;
let xs = new Float32Array(0);
let ys = new Float32Array(0);
let vx = new Float32Array(0);
let vy = new Float32Array(0);
let fx = new Float32Array(0);
let fy = new Float32Array(0);
let deg = new Int32Array(0);
let edgeSrc = new Int32Array(0);
let edgeDst = new Int32Array(0);
let fixed = new Uint8Array(0);

// Flat Barnes-Hut quadtree pools (reused across ticks -> zero GC!)
let qtCap = 0;
let qtX = new Float32Array(0);
let qtY = new Float32Array(0);
let qtHalf = new Float32Array(0);
let qtMass = new Float32Array(0);
let qtCx = new Float32Array(0);
let qtCy = new Float32Array(0);
let qtBody = new Int32Array(0);
let qtChild = new Int32Array(0); // 4 children per cell
let qtLen = 0;
let qtStack = new Int32Array(128);

function ensureQtCap(needed) {
  if (needed <= qtCap) return;
  const next = Math.max(needed, Math.max(2048, qtCap * 2));
  const growF = (old) => { const a = new Float32Array(next); a.set(old); return a; };
  const growI = (old) => { const a = new Int32Array(next); a.set(old); return a; };
  qtX = growF(qtX);
  qtY = growF(qtY);
  qtHalf = growF(qtHalf);
  qtMass = growF(qtMass);
  qtCx = growF(qtCx);
  qtCy = growF(qtCy);
  qtBody = growI(qtBody);
  const nextChild = new Int32Array(next * 4);
  nextChild.set(qtChild);
  qtChild = nextChild;
  qtCap = next;
}

function allocCell(x, y, half) {
  if (qtLen >= qtCap) ensureQtCap(qtLen + 1);
  const id = qtLen++;
  qtX[id] = x;
  qtY[id] = y;
  qtHalf[id] = half;
  qtMass[id] = 0;
  qtCx[id] = 0;
  qtCy[id] = 0;
  qtBody[id] = -1;
  const base = id * 4;
  qtChild[base] = -1;
  qtChild[base + 1] = -1;
  qtChild[base + 2] = -1;
  qtChild[base + 3] = -1;
  return id;
}

const MAX_DEPTH = 20;

function insertBody(rootId, idx, bx, by) {
  let cur = rootId;
  let depth = 0;
  while (true) {
    const m = qtMass[cur];
    if (m === 0 && qtChild[cur * 4] === -1 && qtChild[cur * 4 + 1] === -1 && qtChild[cur * 4 + 2] === -1 && qtChild[cur * 4 + 3] === -1) {
      qtMass[cur] = 1;
      qtCx[cur] = bx;
      qtCy[cur] = by;
      qtBody[cur] = idx;
      return;
    }
    const nextMass = m + 1;
    const oldCx = qtCx[cur];
    const oldCy = qtCy[cur];
    qtCx[cur] = (oldCx * m + bx) / nextMass;
    qtCy[cur] = (oldCy * m + by) / nextMass;
    qtMass[cur] = nextMass;

    if (depth >= MAX_DEPTH) {
      qtBody[cur] = -1;
      return;
    }

    const oldBody = qtBody[cur];
    if (oldBody >= 0) {
      qtBody[cur] = -1;
      const half = qtHalf[cur] * 0.5;
      const oEast = oldCx >= qtX[cur] ? 1 : 0;
      const oSouth = oldCy >= qtY[cur] ? 2 : 0;
      const oQuad = oSouth + oEast;
      let oChild = qtChild[cur * 4 + oQuad];
      if (oChild < 0) {
        oChild = allocCell(qtX[cur] + (oEast ? half : -half), qtY[cur] + (oSouth ? half : -half), half);
        qtChild[cur * 4 + oQuad] = oChild;
      }
      qtMass[oChild] = 1;
      qtCx[oChild] = oldCx;
      qtCy[oChild] = oldCy;
      qtBody[oChild] = oldBody;
    }

    const half = qtHalf[cur] * 0.5;
    const east = bx >= qtX[cur] ? 1 : 0;
    const south = by >= qtY[cur] ? 2 : 0;
    const quad = south + east;
    let nextCell = qtChild[cur * 4 + quad];
    if (nextCell < 0) {
      nextCell = allocCell(qtX[cur] + (east ? half : -half), qtY[cur] + (south ? half : -half), half);
      qtChild[cur * 4 + quad] = nextCell;
    }
    cur = nextCell;
    depth++;
  }
}

let repulsion = 9000;
let linkLength = 90;
let linkStrength = 0.35;
let gravity = 0.03;
let centerX = 400;
let centerY = 300;
let alpha = 1;
let iteration = 0;
let maxIterations = 480;
let dragIdx = -1;
let targetIntervalMs = 16;
let running = false;
let timer = 0;

function stepOnce() {
  if (N === 0) return;
  fx.fill(0);
  fy.fill(0);

  // Build quadtree
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < N; i++) {
    const x = xs[i], y = ys[i];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  const span = Math.max(100, maxX - minX, maxY - minY);
  const rcx = isFinite(minX) ? (minX + maxX) * 0.5 : centerX;
  const rcy = isFinite(minY) ? (minY + maxY) * 0.5 : centerY;

  qtLen = 0;
  ensureQtCap(N * 3 + 64);
  const rootId = allocCell(rcx, rcy, span * 0.55);
  for (let i = 0; i < N; i++) {
    insertBody(rootId, i, xs[i], ys[i]);
  }

  // Adaptive theta: higher theta on huge graphs keeps Barnes-Hut blazingly fast
  const theta = N > 4000 ? 1.15 : N > 1200 ? 0.95 : 0.78;
  const thetaSq = theta * theta;

  for (let i = 0; i < N; i++) {
    if (fixed[i] || i === dragIdx) continue;
    const bx = xs[i];
    const by = ys[i];
    let sp = 0;
    qtStack[sp++] = rootId;
    let afx = 0;
    let afy = 0;

    while (sp > 0) {
      const cell = qtStack[--sp];
      const mass = qtMass[cell];
      if (mass === 0) continue;
      const body = qtBody[cell];
      const base = cell * 4;
      const isLeaf = qtChild[base] < 0 && qtChild[base + 1] < 0 && qtChild[base + 2] < 0 && qtChild[base + 3] < 0;
      if (isLeaf && body === i) continue;

      let dx = bx - qtCx[cell];
      let dy = by - qtCy[cell];
      let d2 = dx * dx + dy * dy;

      if (isLeaf) {
        if (d2 < 0.04) {
          const angle = ((i % 12) / 12) * 6.283185307179586;
          dx = Math.cos(angle);
          dy = Math.sin(angle);
          d2 = 1;
        }
        const dist = Math.sqrt(d2);
        const f = (repulsion * mass) / (d2 + 80);
        afx += (dx / dist) * f;
        afy += (dy / dist) * f;
        // Soft collision push prevents overlapping nodes at close range
        if (dist < 28) {
          const push = (28 - dist) * 0.45;
          afx += (dx / dist) * push;
          afy += (dy / dist) * push;
        }
        continue;
      }

      const w = qtHalf[cell] * 2;
      if (w * w < thetaSq * d2) {
        if (d2 < 0.04) d2 = 1;
        const dist = Math.sqrt(d2);
        const f = (repulsion * mass) / (d2 + 80);
        afx += (dx / dist) * f;
        afy += (dy / dist) * f;
      } else {
        if (sp + 4 >= qtStack.length) {
          const nextStack = new Int32Array(qtStack.length * 2);
          nextStack.set(qtStack);
          qtStack = nextStack;
        }
        for (let q = 0; q < 4; q++) {
          const ch = qtChild[base + q];
          if (ch >= 0 && qtMass[ch] > 0) qtStack[sp++] = ch;
        }
      }
    }
    fx[i] = afx;
    fy[i] = afy;
  }

  // Degree-weighted link springs (crisp symmetrical star clusters & stable chains)
  const E = edgeSrc.length;
  for (let i = 0; i < E; i++) {
    const si = edgeSrc[i];
    const ti = edgeDst[i];
    if (si === ti || si < 0 || ti < 0 || si >= N || ti >= N) continue;
    const dx = xs[ti] - xs[si];
    const dy = ys[ti] - ys[si];
    const d = Math.hypot(dx, dy) || 0.01;
    const minDeg = Math.max(1, Math.min(deg[si] || 1, deg[ti] || 1));
    const k = (linkStrength * 0.14) / Math.sqrt(minDeg);
    const force = (d - linkLength) * k;
    const sfx = (dx / d) * force;
    const sfy = (dy / d) * force;
    if (!fixed[si] && si !== dragIdx) { fx[si] += sfx; fy[si] += sfy; }
    if (!fixed[ti] && ti !== dragIdx) { fx[ti] -= sfx; fy[ti] -= sfy; }
  }

  // Velocity-damped D3-style integration (smooth motion, zero dead-point jitter)
  const stepAlpha = Math.max(0.08, Math.min(1, alpha));
  const maxStep = 36 * Math.max(0.2, stepAlpha);
  for (let i = 0; i < N; i++) {
    if (fixed[i] || i === dragIdx) { vx[i] = 0; vy[i] = 0; continue; }
    const cxForce = (centerX - xs[i]) * gravity;
    const cyForce = (centerY - ys[i]) * gravity;
    let nvx = (vx[i] + (fx[i] + cxForce) * stepAlpha) * 0.62;
    let nvy = (vy[i] + (fy[i] + cyForce) * stepAlpha) * 0.62;
    const mag = Math.hypot(nvx, nvy);
    if (mag > maxStep) {
      const s = maxStep / mag;
      nvx *= s;
      nvy *= s;
    }
    vx[i] = nvx;
    vy[i] = nvy;
    xs[i] += nvx;
    ys[i] += nvy;
  }
}

function scheduleNext() {
  if (!running) return;
  const t0 = performance.now();
  stepOnce();
  iteration++;
  alpha *= (N > 3000 ? 0.972 : 0.986);

  const outX = new Float32Array(xs);
  const outY = new Float32Array(ys);
  const done = alpha <= 0.008 || iteration >= maxIterations;
  self.postMessage({ type: 'frame', xs: outX, ys: outY, alpha, done }, [outX.buffer, outY.buffer]);

  if (done) {
    running = false;
    return;
  }
  const elapsed = performance.now() - t0;
  const delay = Math.max(4, Math.round(targetIntervalMs - elapsed));
  timer = setTimeout(scheduleNext, delay);
}

self.onmessage = function(ev) {
  const msg = ev.data;
  if (!msg) return;
  if (msg.type === 'start') {
    clearTimeout(timer);
    N = msg.nodeCount | 0;
    xs = new Float32Array(msg.xs);
    ys = new Float32Array(msg.ys);
    vx = new Float32Array(N);
    vy = new Float32Array(N);
    fx = new Float32Array(N);
    fy = new Float32Array(N);
    deg = new Int32Array(N);
    edgeSrc = new Int32Array(msg.edgeSources);
    edgeDst = new Int32Array(msg.edgeTargets);
    for (let i = 0; i < edgeSrc.length; i++) {
      const s = edgeSrc[i], t = edgeDst[i];
      if (s >= 0 && s < N) deg[s]++;
      if (t >= 0 && t < N) deg[t]++;
    }
    fixed = new Uint8Array(msg.fixed);
    repulsion = msg.repulsion;
    linkLength = msg.linkLength;
    linkStrength = msg.linkStrength !== undefined ? msg.linkStrength : 0.35;
    gravity = msg.gravity;
    centerX = msg.centerX;
    centerY = msg.centerY;
    alpha = msg.alpha;
    maxIterations = msg.maxIterations || 480;
    targetIntervalMs = Math.max(16, Math.round(1000 / Math.max(10, msg.targetFps || 45)));
    iteration = 0;
    dragIdx = -1;
    running = true;
    scheduleNext();
  } else if (msg.type === 'update') {
    if (msg.repulsion !== undefined) repulsion = msg.repulsion;
    if (msg.linkLength !== undefined) linkLength = msg.linkLength;
    if (msg.linkStrength !== undefined) linkStrength = msg.linkStrength;
    if (msg.gravity !== undefined) gravity = msg.gravity;
    if (msg.centerX !== undefined) centerX = msg.centerX;
    if (msg.centerY !== undefined) centerY = msg.centerY;
    if (msg.alpha !== undefined) { alpha = Math.max(0.15, msg.alpha); iteration = 0; }
    if (msg.targetFps !== undefined) targetIntervalMs = Math.max(16, Math.round(1000 / Math.max(10, msg.targetFps)));
    if (msg.fixed) fixed = new Uint8Array(msg.fixed);
    if (msg.dragIdx !== undefined) {
      dragIdx = msg.dragIdx;
      if (dragIdx >= 0 && dragIdx < N && msg.dragX !== undefined && msg.dragY !== undefined) {
        xs[dragIdx] = msg.dragX;
        ys[dragIdx] = msg.dragY;
        vx[dragIdx] = 0;
        vy[dragIdx] = 0;
      }
    }
    if (!running && msg.alpha !== undefined && msg.alpha > 0.008 && N > 0) {
      running = true;
      scheduleNext();
    }
  } else if (msg.type === 'stop') {
    running = false;
    clearTimeout(timer);
  }
};
`;

export function createNativeRustGraphPhysics(
  onFrame: (xs: Float32Array, ys: Float32Array, alpha: number, done: boolean) => void,
): GraphPhysicsHandle | null {
  if (!rustBridge.isAvailable()) return null;

  let running = false;
  let disposed = false;
  let inFlight = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let n = 0;
  let xs: Float32Array = new Float32Array(0);
  let ys: Float32Array = new Float32Array(0);
  let vx: Float32Array = new Float32Array(0);
  let vy: Float32Array = new Float32Array(0);
  let edgeSrc: Int32Array = new Int32Array(0);
  let edgeDst: Int32Array = new Int32Array(0);
  let fixed: Uint8Array = new Uint8Array(0);
  let repulsion = 9000;
  let linkLength = 90;
  let linkStrength = 0.35;
  let gravity = 0.03;
  let centerX = 400;
  let centerY = 300;
  let alpha = 1;
  let iteration = 0;
  let maxIterations = 480;
  let dragIdx = -1;
  let dragX = 0;
  let dragY = 0;
  let targetIntervalMs = 16;

  const scheduleTick = () => {
    if (!running || disposed || inFlight || n === 0) return;
    inFlight = true;
    const t0 = performance.now();
    const stepsPerBatch = n > 1200 ? 2 : 1;
    const activeFixed = new Uint8Array(fixed);
    if (dragIdx >= 0 && dragIdx < n) {
      activeFixed[dragIdx] = 1;
      xs[dragIdx] = dragX;
      ys[dragIdx] = dragY;
      vx[dragIdx] = 0;
      vy[dragIdx] = 0;
    }

    void rustBridge
      .stepGraphForce2DBin({
        xs,
        ys,
        vx,
        vy,
        edgeSrc,
        edgeDst,
        fixed: activeFixed,
        repulsion,
        linkLength,
        linkStrength,
        gravity,
        centerX,
        centerY,
        alpha,
        steps: stepsPerBatch,
      })
      .then((res) => {
        inFlight = false;
        if (!running || disposed) return;
        if (!res) {
          running = false;
          return;
        }
        xs = res.xs;
        ys = res.ys;
        vx = res.vx;
        vy = res.vy;
        alpha = res.alpha;
        iteration += stepsPerBatch;
        const done = alpha <= 0.008 || iteration >= maxIterations;
        onFrame(xs, ys, alpha, done);
        if (done) {
          running = false;
          return;
        }
        const elapsed = performance.now() - t0;
        const delay = Math.max(4, Math.round(targetIntervalMs - elapsed));
        timer = setTimeout(scheduleTick, delay);
      });
  };

  return {
    start(init: WorkerSimInit) {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      n = init.nodeCount | 0;
      xs = new Float32Array(init.xs);
      ys = new Float32Array(init.ys);
      vx = new Float32Array(n);
      vy = new Float32Array(n);
      edgeSrc = new Int32Array(init.edgeSources);
      edgeDst = new Int32Array(init.edgeTargets);
      fixed = new Uint8Array(init.fixed);
      repulsion = init.repulsion;
      linkLength = init.linkLength;
      linkStrength = init.linkStrength ?? 0.35;
      gravity = init.gravity;
      centerX = init.centerX;
      centerY = init.centerY;
      alpha = init.alpha;
      maxIterations = init.maxIterations || 480;
      targetIntervalMs = Math.max(16, Math.round(1000 / Math.max(10, init.targetFps || 45)));
      iteration = 0;
      dragIdx = -1;
      running = true;
      scheduleTick();
    },
    update(patch: WorkerSimUpdate) {
      if (patch.repulsion !== undefined) repulsion = patch.repulsion;
      if (patch.linkLength !== undefined) linkLength = patch.linkLength;
      if (patch.linkStrength !== undefined) linkStrength = patch.linkStrength;
      if (patch.gravity !== undefined) gravity = patch.gravity;
      if (patch.centerX !== undefined) centerX = patch.centerX;
      if (patch.centerY !== undefined) centerY = patch.centerY;
      if (patch.alpha !== undefined) {
        alpha = Math.max(0.15, patch.alpha);
        iteration = 0;
      }
      if (patch.targetFps !== undefined) {
        targetIntervalMs = Math.max(16, Math.round(1000 / Math.max(10, patch.targetFps)));
      }
      if (patch.fixed) fixed = new Uint8Array(patch.fixed);
      if (patch.dragIdx !== undefined) {
        dragIdx = patch.dragIdx;
        if (dragIdx >= 0 && dragIdx < n && patch.dragX !== undefined && patch.dragY !== undefined) {
          dragX = patch.dragX;
          dragY = patch.dragY;
          xs[dragIdx] = dragX;
          ys[dragIdx] = dragY;
          vx[dragIdx] = 0;
          vy[dragIdx] = 0;
        }
      }
      if (!running && patch.alpha !== undefined && patch.alpha > 0.008 && n > 0 && !disposed) {
        running = true;
        scheduleTick();
      }
    },
    stop() {
      running = false;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    },
    dispose() {
      disposed = true;
      running = false;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    },
  };
}

export function createGraphPhysicsWorker(
  onFrame: (xs: Float32Array, ys: Float32Array, alpha: number, done: boolean) => void,
): GraphPhysicsHandle | null {
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return null;
  }
  let url: string | null = null;
  let worker: Worker | null = null;
  try {
    const blob = new Blob([WORKER_SOURCE], { type: 'application/javascript' });
    url = URL.createObjectURL(blob);
    worker = new Worker(url);
    worker.onmessage = (ev: MessageEvent) => {
      const msg = ev.data;
      if (msg && msg.type === 'frame') {
        onFrame(msg.xs as Float32Array, msg.ys as Float32Array, msg.alpha as number, !!msg.done);
      }
    };
  } catch {
    if (url) URL.revokeObjectURL(url);
    return null;
  }

  return {
    start(init: WorkerSimInit) {
      if (!worker) return;
      const xsCopy = new Float32Array(init.xs);
      const ysCopy = new Float32Array(init.ys);
      const srcCopy = new Int32Array(init.edgeSources);
      const dstCopy = new Int32Array(init.edgeTargets);
      const fixCopy = new Uint8Array(init.fixed);
      worker.postMessage(
        {
          type: 'start',
          nodeCount: init.nodeCount,
          xs: xsCopy,
          ys: ysCopy,
          edgeSources: srcCopy,
          edgeTargets: dstCopy,
          fixed: fixCopy,
          repulsion: init.repulsion,
          linkLength: init.linkLength,
          linkStrength: init.linkStrength ?? 0.35,
          gravity: init.gravity,
          centerX: init.centerX,
          centerY: init.centerY,
          alpha: init.alpha,
          maxIterations: init.maxIterations,
          targetFps: init.targetFps,
        },
        [xsCopy.buffer, ysCopy.buffer, srcCopy.buffer, dstCopy.buffer, fixCopy.buffer],
      );
    },
    update(patch: WorkerSimUpdate) {
      if (!worker) return;
      if (patch.fixed) {
        const fixCopy = new Uint8Array(patch.fixed);
        worker.postMessage({ type: 'update', ...patch, fixed: fixCopy }, [fixCopy.buffer]);
      } else {
        worker.postMessage({ type: 'update', ...patch });
      }
    },
    stop() {
      worker?.postMessage({ type: 'stop' });
    },
    dispose() {
      worker?.terminate();
      worker = null;
      if (url) {
        URL.revokeObjectURL(url);
        url = null;
      }
    },
  };
}
