import type { GEdge, GNode } from './graph';
import {
  projectPoint3D,
  type Camera3D,
  type PlanetConfig,
  type PlanetVisualMeta,
  type Pt3D,
} from './graph3d';
import type { NodeShape } from './savedViews';
import type { PlanetarySystemVisualMeta, SinglePlanetVisualMeta } from './planetaryLayout';

export interface Projected3DBuffer {
  count: number;
  sx: Float32Array;
  sy: Float32Array;
  depth: Float32Array;
  scale: Float32Array;
  rad: Float32Array;
  vis: Uint8Array;
  order: Int32Array;
  idToIdx: Map<string, number>;
}

export function createProjected3DBuffer(): Projected3DBuffer {
  return {
    count: 0,
    sx: new Float32Array(0),
    sy: new Float32Array(0),
    depth: new Float32Array(0),
    scale: new Float32Array(0),
    rad: new Float32Array(0),
    vis: new Uint8Array(0),
    order: new Int32Array(0),
    idToIdx: new Map(),
  };
}

function ensureBuffer(buf: Projected3DBuffer, n: number): void {
  if (buf.sx.length >= n) return;
  const cap = Math.max(n, Math.max(256, buf.sx.length * 2));
  buf.sx = new Float32Array(cap);
  buf.sy = new Float32Array(cap);
  buf.depth = new Float32Array(cap);
  buf.scale = new Float32Array(cap);
  buf.rad = new Float32Array(cap);
  buf.vis = new Uint8Array(cap);
  buf.order = new Int32Array(cap);
}

export interface Render3DOptions {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  dpr: number;
  cam: Camera3D;
  nodes: GNode[];
  edges: GEdge[];
  pos3D: Record<string, Pt3D>;
  buf: Projected3DBuffer;
  theme: 'light' | 'dark' | 'sepia';
  withBackground: boolean;
  selected: string | null;
  hover: string | null;
  dimOthers: boolean;
  neighborIds: Set<string> | null;
  pathSet: Set<string>;
  pathEdgeSet: Set<string>;
  multi: Set<string>;
  pinned: Set<string>;
  showLabels: boolean;
  showTags: boolean;
  showArrows?: boolean;
  straightEdges?: boolean;
  sizeByDegree: boolean;
  nodeShape: NodeShape;
  shapeById: Record<string, NodeShape>;
  planetMeta: PlanetVisualMeta | null;
  planetConfig: PlanetConfig;
  planetaryMeta?: PlanetarySystemVisualMeta | null;
  ramLimit: number;
  getNodeColor: (n: GNode) => string;
  getNodeRadius: (n: GNode) => number;
  getNodeTitle: (n: GNode) => string;
  traceShape: (ctx: CanvasRenderingContext2D, shape: NodeShape, x: number, y: number, r: number) => void;
}

function drawProjectedLoop(
  ctx: CanvasRenderingContext2D,
  pts: Pt3D[],
  cam: Camera3D,
  cx: number,
  cy: number,
  closed = true,
): void {
  let started = false;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const pr = projectPoint3D(pts[i], cam, cx, cy);
    if (!pr.visible) {
      started = false;
      continue;
    }
    if (!started) {
      ctx.moveTo(pr.sx, pr.sy);
      started = true;
    } else {
      ctx.lineTo(pr.sx, pr.sy);
    }
  }
  if (closed && started && pts.length > 2) {
    const pr0 = projectPoint3D(pts[0], cam, cx, cy);
    if (pr0.visible) ctx.lineTo(pr0.sx, pr0.sy);
  }
  ctx.stroke();
}

function tiltRingVec(x: number, y: number, z: number, tiltX: number, tiltZ: number): Pt3D {
  const cosX = Math.cos(tiltX);
  const sinX = Math.sin(tiltX);
  const y1 = y * cosX - z * sinX;
  const z1 = y * sinX + z * cosX;
  const cosZ = Math.cos(tiltZ);
  const sinZ = Math.sin(tiltZ);
  return {
    x: x * cosZ - y1 * sinZ,
    y: x * sinZ + y1 * cosZ,
    z: z1,
  };
}

function drawStarfield(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isDark: boolean,
): void {
  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(120,105,85,0.14)';
  for (let i = 0; i < 64; i++) {
    const sx = (((i * 2654435761) >>> 0) % 10000) / 10000 * w;
    const sy = (((i * 1597334677) >>> 0) % 10000) / 10000 * h;
    const sz = (i % 3 === 0) ? 1.8 : 1.1;
    ctx.fillRect(sx, sy, sz, sz);
  }
  ctx.restore();
}

function drawSingleGlobeWireframe(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cx: number,
  cy: number,
  cam: Camera3D,
  center: Pt3D,
  shape: SinglePlanetVisualMeta['shape'],
  baseRadius: number,
  rx: number,
  ry: number,
  rz: number,
  isDark: boolean,
  accentHue?: number,
): void {
  const cProj = projectPoint3D(center, cam, cx, cy);
  if (!cProj.visible) return;
  const avgR = ((rx + ry + rz) / 3) * cProj.scale;
  if (avgR < 4 || avgR > Math.max(w, h) * 4) return;

  const grad = ctx.createRadialGradient(
    cProj.sx - avgR * 0.22,
    cProj.sy - avgR * 0.22,
    avgR * 0.12,
    cProj.sx,
    cProj.sy,
    avgR * 1.24,
  );
  if (accentHue !== undefined) {
    grad.addColorStop(0, `hsla(${accentHue}, 75%, 56%, ${isDark ? 0.19 : 0.14})`);
    grad.addColorStop(0.55, `hsla(${(accentHue + 35) % 360}, 70%, 58%, ${isDark ? 0.1 : 0.08})`);
    grad.addColorStop(0.86, `hsla(${(accentHue + 70) % 360}, 65%, 52%, ${isDark ? 0.07 : 0.04})`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else if (isDark) {
    grad.addColorStop(0, 'rgba(217, 119, 6, 0.18)');
    grad.addColorStop(0.55, 'rgba(56, 189, 248, 0.10)');
    grad.addColorStop(0.84, 'rgba(99, 102, 241, 0.08)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else {
    grad.addColorStop(0, 'rgba(217, 119, 6, 0.14)');
    grad.addColorStop(0.58, 'rgba(37, 99, 235, 0.08)');
    grad.addColorStop(0.86, 'rgba(124, 58, 237, 0.05)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cProj.sx, cProj.sy, avgR * 1.24, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(100, 116, 139, 0.16)';
  ctx.lineWidth = 1;

  if (shape === 'cube') {
    const s = rx;
    const corners: Pt3D[] = [
      { x: center.x - s, y: center.y - s, z: center.z - s },
      { x: center.x + s, y: center.y - s, z: center.z - s },
      { x: center.x + s, y: center.y + s, z: center.z - s },
      { x: center.x - s, y: center.y + s, z: center.z - s },
      { x: center.x - s, y: center.y - s, z: center.z + s },
      { x: center.x + s, y: center.y - s, z: center.z + s },
      { x: center.x + s, y: center.y + s, z: center.z + s },
      { x: center.x - s, y: center.y + s, z: center.z + s },
    ];
    const edgesIdx: Array<[number, number]> = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    ctx.beginPath();
    for (const [a, b] of edgesIdx) {
      const pa = projectPoint3D(corners[a], cam, cx, cy);
      const pb = projectPoint3D(corners[b], cam, cx, cy);
      if (pa.visible && pb.visible) {
        ctx.moveTo(pa.sx, pa.sy);
        ctx.lineTo(pb.sx, pb.sy);
      }
    }
    ctx.stroke();
  } else if (shape === 'crystal') {
    const R = baseRadius * 1.18;
    const verts: Pt3D[] = [
      { x: center.x, y: center.y - R * 1.35, z: center.z },
      { x: center.x, y: center.y + R * 1.35, z: center.z },
      { x: center.x + R, y: center.y, z: center.z },
      { x: center.x - R, y: center.y, z: center.z },
      { x: center.x, y: center.y, z: center.z + R },
      { x: center.x, y: center.y, z: center.z - R },
    ];
    const eq = [2, 4, 3, 5];
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = verts[eq[i]];
      const b = verts[eq[(i + 1) % 4]];
      for (const [p1, p2] of [[verts[0], a], [verts[1], a], [a, b]]) {
        const pa = projectPoint3D(p1, cam, cx, cy);
        const pb = projectPoint3D(p2, cam, cx, cy);
        if (pa.visible && pb.visible) {
          ctx.moveTo(pa.sx, pa.sy);
          ctx.lineTo(pb.sx, pb.sy);
        }
      }
    }
    ctx.stroke();
  } else if (shape === 'torus') {
    const majorR = baseRadius * 0.96;
    const tilt = 0.35;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);
    const loop: Pt3D[] = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const x = Math.cos(a) * majorR;
      const z = Math.sin(a) * majorR;
      loop.push({ x: center.x + x, y: center.y - z * sinT, z: center.z + z * cosT });
    }
    drawProjectedLoop(ctx, loop, cam, cx, cy, true);
  } else {
    const segs = 40;
    for (const lat of [-0.55, 0, 0.55]) {
      const pts: Pt3D[] = [];
      const cosL = Math.cos(lat);
      const sinL = Math.sin(lat);
      const taper = shape === 'egg' ? (1 + 0.24 * sinL) : 1;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pts.push({
          x: center.x + Math.cos(a) * cosL * rx * taper,
          y: center.y + sinL * ry,
          z: center.z + Math.sin(a) * cosL * rz * taper,
        });
      }
      drawProjectedLoop(ctx, pts, cam, cx, cy, true);
    }
    for (const lon of [0, Math.PI / 2]) {
      const pts: Pt3D[] = [];
      const cosM = Math.cos(lon);
      const sinM = Math.sin(lon);
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const sinA = Math.sin(a);
        const cosA = Math.cos(a);
        const taper = shape === 'egg' ? (1 + 0.24 * sinA) : 1;
        pts.push({
          x: center.x + cosA * cosM * rx * taper,
          y: center.y + sinA * ry,
          z: center.z + cosA * sinM * rz * taper,
        });
      }
      drawProjectedLoop(ctx, pts, cam, cx, cy, true);
    }
  }
  ctx.restore();
}

function drawMultiPlanetBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cx: number,
  cy: number,
  cam: Camera3D,
  meta: PlanetarySystemVisualMeta,
  theme: 'light' | 'dark' | 'sepia',
): void {
  const isDark = theme === 'dark';
  drawStarfield(ctx, w, h, isDark);

  const planetHues = [32, 205, 272, 152, 345, 48];
  const multi = meta.planets.length > 1;

  for (let pi = 0; pi < meta.planets.length; pi++) {
    const p = meta.planets[pi];
    const hue = multi ? planetHues[pi % planetHues.length] : undefined;

    if (p.showAtmosphere) {
      if (p.shape === 'twin' && p.twinOffset) {
        drawSingleGlobeWireframe(ctx, w, h, cx, cy, cam, { x: p.center.x - p.twinOffset, y: p.center.y, z: p.center.z }, p.shape, p.baseRadius, p.rx, p.ry, p.rz, isDark, hue);
        drawSingleGlobeWireframe(ctx, w, h, cx, cy, cam, { x: p.center.x + p.twinOffset, y: p.center.y, z: p.center.z }, p.shape, p.baseRadius, p.rx, p.ry, p.rz, isDark, hue);
      } else {
        drawSingleGlobeWireframe(ctx, w, h, cx, cy, cam, p.center, p.shape, p.baseRadius, p.rx, p.ry, p.rz, isDark, hue);
      }
    }

    // Draw unlimited custom rings (0..N)
    if (p.rings.length > 0) {
      ctx.save();
      const segs = 64;
      const bandFracs = [0, 0.5, 1];
      for (let ri = 0; ri < p.rings.length; ri++) {
        const ring = p.rings[ri];
        for (let b = 0; b < bandFracs.length; b++) {
          const r = ring.inner + (ring.outer - ring.inner) * bandFracs[b];
          const pts: Pt3D[] = [];
          for (let i = 0; i < segs; i++) {
            const a = (i / segs) * Math.PI * 2;
            const tilted = tiltRingVec(Math.cos(a) * r, 0, Math.sin(a) * r, ring.tiltX, ring.tiltZ);
            pts.push({
              x: p.center.x + tilted.x,
              y: p.center.y + tilted.y,
              z: p.center.z + tilted.z,
            });
          }
          const ringHue = hue ?? 32;
          ctx.strokeStyle = b === 1
            ? `hsla(${ringHue}, 82%, 52%, ${isDark ? 0.36 : 0.28})`
            : (isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(100, 116, 139, 0.22)');
          ctx.lineWidth = b === 1 ? 1.8 : 1;
          drawProjectedLoop(ctx, pts, cam, cx, cy, true);
        }
      }
      ctx.restore();
    }

    // Draw satellites & orbital trajectories centered at this planet
    if (p.satellites.length > 0) {
      ctx.save();
      const segs = 56;
      for (let m = 0; m < p.satellites.length; m++) {
        const sat = p.satellites[m];
        const cosI = Math.cos(sat.inclination);
        const sinI = Math.sin(sat.inclination);
        const orbitPts: Pt3D[] = [];
        for (let i = 0; i < segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          const ox = Math.cos(a) * sat.orbitRadius;
          const ozBase = Math.sin(a) * sat.orbitRadius;
          orbitPts.push({
            x: p.center.x + ox,
            y: p.center.y - ozBase * sinI,
            z: p.center.z + ozBase * cosI,
          });
        }
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.26)' : 'rgba(100, 116, 139, 0.28)';
        ctx.lineWidth = 1;
        drawProjectedLoop(ctx, orbitPts, cam, cx, cy, true);
        ctx.setLineDash([]);

        if (p.showAtmosphere) {
          const sProj = projectPoint3D(sat.center, cam, cx, cy);
          if (sProj.visible) {
            const sr = Math.max(8, sat.radius * sProj.scale * 1.15);
            const sg = ctx.createRadialGradient(sProj.sx, sProj.sy, sr * 0.1, sProj.sx, sProj.sy, sr);
            sg.addColorStop(0, isDark ? 'rgba(129, 140, 248, 0.22)' : 'rgba(99, 102, 241, 0.15)');
            sg.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = sg;
            ctx.beginPath();
            ctx.arc(sProj.sx, sProj.sy, sr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }

    // Subtle planet title label in multi-planet systems
    if (multi && p.name) {
      const topProj = projectPoint3D({ x: p.center.x, y: p.center.y - p.ry - 24, z: p.center.z }, cam, cx, cy);
      if (topProj.visible && topProj.sx > -80 && topProj.sx < w + 80 && topProj.sy > -40 && topProj.sy < h + 40) {
        ctx.save();
        ctx.font = '600 11px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = isDark ? 'rgba(226, 232, 240, 0.72)' : 'rgba(51, 65, 85, 0.72)';
        ctx.fillText(p.name, topProj.sx, topProj.sy);
        ctx.restore();
      }
    }
  }
}

function drawPlanetBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cx: number,
  cy: number,
  cam: Camera3D,
  meta: PlanetVisualMeta,
  cfg: PlanetConfig,
  theme: 'light' | 'dark' | 'sepia',
): void {
  const isDark = theme === 'dark';

  // Subtle deterministic starfield for planet presentation
  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(120,105,85,0.14)';
  for (let i = 0; i < 64; i++) {
    const sx = (((i * 2654435761) >>> 0) % 10000) / 10000 * w;
    const sy = (((i * 1597334677) >>> 0) % 10000) / 10000 * h;
    const sz = (i % 3 === 0) ? 1.8 : 1.1;
    ctx.fillRect(sx, sy, sz, sz);
  }
  ctx.restore();

  // Draw planetary atmosphere core glow & translucent meridian wireframe
  if (cfg.showAtmosphere) {
    const drawGlobeGlow = (center: Pt3D, rx: number, ry: number, rz: number) => {
      const cProj = projectPoint3D(center, cam, cx, cy);
      if (!cProj.visible) return;
      const avgR = ((rx + ry + rz) / 3) * cProj.scale;
      if (avgR < 4 || avgR > Math.max(w, h) * 4) return;

      const grad = ctx.createRadialGradient(
        cProj.sx - avgR * 0.22,
        cProj.sy - avgR * 0.22,
        avgR * 0.12,
        cProj.sx,
        cProj.sy,
        avgR * 1.24,
      );
      if (isDark) {
        grad.addColorStop(0, 'rgba(217, 119, 6, 0.18)');
        grad.addColorStop(0.55, 'rgba(56, 189, 248, 0.10)');
        grad.addColorStop(0.84, 'rgba(99, 102, 241, 0.08)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        grad.addColorStop(0, 'rgba(217, 119, 6, 0.14)');
        grad.addColorStop(0.58, 'rgba(37, 99, 235, 0.08)');
        grad.addColorStop(0.86, 'rgba(124, 58, 237, 0.05)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cProj.sx, cProj.sy, avgR * 1.24, 0, Math.PI * 2);
      ctx.fill();

      // Subtle wireframe meridians / parallels matching planet shape
      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(100, 116, 139, 0.14)';
      ctx.lineWidth = 1;

      if (meta.shape === 'cube') {
        const s = rx;
        const corners: Pt3D[] = [
          { x: center.x - s, y: center.y - s, z: center.z - s },
          { x: center.x + s, y: center.y - s, z: center.z - s },
          { x: center.x + s, y: center.y + s, z: center.z - s },
          { x: center.x - s, y: center.y + s, z: center.z - s },
          { x: center.x - s, y: center.y - s, z: center.z + s },
          { x: center.x + s, y: center.y - s, z: center.z + s },
          { x: center.x + s, y: center.y + s, z: center.z + s },
          { x: center.x - s, y: center.y + s, z: center.z + s },
        ];
        const edgesIdx: Array<[number, number]> = [
          [0, 1], [1, 2], [2, 3], [3, 0],
          [4, 5], [5, 6], [6, 7], [7, 4],
          [0, 4], [1, 5], [2, 6], [3, 7],
        ];
        ctx.beginPath();
        for (const [a, b] of edgesIdx) {
          const pa = projectPoint3D(corners[a], cam, cx, cy);
          const pb = projectPoint3D(corners[b], cam, cx, cy);
          if (pa.visible && pb.visible) {
            ctx.moveTo(pa.sx, pa.sy);
            ctx.lineTo(pb.sx, pb.sy);
          }
        }
        ctx.stroke();
      } else if (meta.shape === 'crystal') {
        const R = meta.baseRadius * 1.18;
        const verts: Pt3D[] = [
          { x: center.x, y: center.y - R * 1.35, z: center.z },
          { x: center.x, y: center.y + R * 1.35, z: center.z },
          { x: center.x + R, y: center.y, z: center.z },
          { x: center.x - R, y: center.y, z: center.z },
          { x: center.x, y: center.y, z: center.z + R },
          { x: center.x, y: center.y, z: center.z - R },
        ];
        const eq = [2, 4, 3, 5];
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = verts[eq[i]];
          const b = verts[eq[(i + 1) % 4]];
          for (const [p1, p2] of [[verts[0], a], [verts[1], a], [a, b]]) {
            const pa = projectPoint3D(p1, cam, cx, cy);
            const pb = projectPoint3D(p2, cam, cx, cy);
            if (pa.visible && pb.visible) {
              ctx.moveTo(pa.sx, pa.sy);
              ctx.lineTo(pb.sx, pb.sy);
            }
          }
        }
        ctx.stroke();
      } else if (meta.shape === 'torus') {
        const majorR = meta.baseRadius * 0.96;
        const tilt = 0.35;
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);
        const loop: Pt3D[] = [];
        for (let i = 0; i < 48; i++) {
          const a = (i / 48) * Math.PI * 2;
          const x = Math.cos(a) * majorR;
          const z = Math.sin(a) * majorR;
          loop.push({ x, y: -z * sinT, z: z * cosT });
        }
        drawProjectedLoop(ctx, loop, cam, cx, cy, true);
      } else {
        // Equator + 2 latitude rings + 2 meridians for sphere/oblate/ringed/egg/twin
        const segs = 40;
        for (const lat of [-0.55, 0, 0.55]) {
          const pts: Pt3D[] = [];
          const cosL = Math.cos(lat);
          const sinL = Math.sin(lat);
          const taper = meta.shape === 'egg' ? (1 + 0.24 * sinL) : 1;
          for (let i = 0; i < segs; i++) {
            const a = (i / segs) * Math.PI * 2;
            pts.push({
              x: center.x + Math.cos(a) * cosL * rx * taper,
              y: center.y + sinL * ry,
              z: center.z + Math.sin(a) * cosL * rz * taper,
            });
          }
          drawProjectedLoop(ctx, pts, cam, cx, cy, true);
        }
        for (const lon of [0, Math.PI / 2]) {
          const pts: Pt3D[] = [];
          const cosM = Math.cos(lon);
          const sinM = Math.sin(lon);
          for (let i = 0; i < segs; i++) {
            const a = (i / segs) * Math.PI * 2;
            const sinA = Math.sin(a);
            const cosA = Math.cos(a);
            const taper = meta.shape === 'egg' ? (1 + 0.24 * sinA) : 1;
            pts.push({
              x: center.x + cosA * cosM * rx * taper,
              y: center.y + sinA * ry,
              z: center.z + cosA * sinM * rz * taper,
            });
          }
          drawProjectedLoop(ctx, pts, cam, cx, cy, true);
        }
      }
      ctx.restore();
    };

    if (meta.shape === 'twin' && meta.twinOffset) {
      drawGlobeGlow({ x: -meta.twinOffset, y: 0, z: 0 }, meta.rx, meta.ry, meta.rz);
      drawGlobeGlow({ x: meta.twinOffset, y: 0, z: 0 }, meta.rx, meta.ry, meta.rz);
    } else {
      drawGlobeGlow({ x: 0, y: 0, z: 0 }, meta.rx, meta.ry, meta.rz);
    }
  }

  // Draw planetary ring bands (3 concentric tilted ellipses)
  if (meta.hasRings) {
    ctx.save();
    const cosT = Math.cos(meta.ringTilt);
    const sinT = Math.sin(meta.ringTilt);
    const segs = 64;
    const bandFracs = [0, 0.5, 1];
    for (let b = 0; b < bandFracs.length; b++) {
      const r = meta.ringInner + (meta.ringOuter - meta.ringInner) * bandFracs[b];
      const pts: Pt3D[] = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        pts.push({ x, y: -z * sinT, z: z * cosT });
      }
      ctx.strokeStyle = b === 1
        ? (isDark ? 'rgba(217, 119, 6, 0.34)' : 'rgba(217, 119, 6, 0.28)')
        : (isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(100, 116, 139, 0.22)');
      ctx.lineWidth = b === 1 ? 1.8 : 1;
      drawProjectedLoop(ctx, pts, cam, cx, cy, true);
    }
    ctx.restore();
  }

  // Draw satellite orbital trajectories & moon halos
  if (meta.satellites.length > 0) {
    ctx.save();
    const segs = 56;
    for (let m = 0; m < meta.satellites.length; m++) {
      const sat = meta.satellites[m];
      const cosI = Math.cos(sat.inclination);
      const sinI = Math.sin(sat.inclination);
      const orbitPts: Pt3D[] = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const ox = Math.cos(a) * sat.orbitRadius;
        const ozBase = Math.sin(a) * sat.orbitRadius;
        orbitPts.push({ x: ox, y: -ozBase * sinI, z: ozBase * cosI });
      }
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.26)' : 'rgba(100, 116, 139, 0.28)';
      ctx.lineWidth = 1;
      drawProjectedLoop(ctx, orbitPts, cam, cx, cy, true);
      ctx.setLineDash([]);

      if (cfg.showAtmosphere) {
        const sProj = projectPoint3D(sat.center, cam, cx, cy);
        if (sProj.visible) {
          const sr = Math.max(8, sat.radius * sProj.scale * 1.15);
          const sg = ctx.createRadialGradient(sProj.sx, sProj.sy, sr * 0.1, sProj.sx, sProj.sy, sr);
          sg.addColorStop(0, isDark ? 'rgba(129, 140, 248, 0.20)' : 'rgba(99, 102, 241, 0.14)');
          sg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(sProj.sx, sProj.sy, sr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }
}

/**
 * Renders the complete 3D graph onto a 2D Canvas with perspective projection,
 * painter's depth sorting, planet visuals, batched edge drawing, and collision-free labels.
 */
export function paintGraph3DCanvas(opts: Render3DOptions): void {
  const {
    ctx, w, h, dpr, cam, nodes, edges, pos3D, buf, theme, withBackground,
    selected, hover, dimOthers, neighborIds, pathSet, pathEdgeSet, multi, pinned,
    showLabels, showTags, showArrows, straightEdges, nodeShape, shapeById, planetMeta, planetConfig, planetaryMeta, ramLimit,
    getNodeColor, getNodeRadius, getNodeTitle, traceShape,
  } = opts;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (withBackground) {
    ctx.fillStyle = theme === 'dark' ? '#121114' : theme === 'sepia' ? '#f4ecd8' : '#fbf7f0';
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.clearRect(0, 0, w, h);
  }

  const cx = w * 0.5;
  const cy = h * 0.5;
  const n = nodes.length;
  ensureBuffer(buf, n);
  buf.count = n;
  buf.idToIdx.clear();

  // 1. Project all visible 3D nodes into flat typed arrays
  const cosY = Math.cos(cam.yaw);
  const sinY = Math.sin(cam.yaw);
  const cosP = Math.cos(cam.pitch);
  const sinP = Math.sin(cam.pitch);
  const dist = cam.dist;
  const fov = cam.fov;
  const panX = cam.panX;
  const panY = cam.panY;

  let minDepth = Infinity;
  let maxDepth = -Infinity;
  let visCount = 0;

  for (let i = 0; i < n; i++) {
    const node = nodes[i];
    buf.idToIdx.set(node.id, i);
    const p = pos3D[node.id];
    const px = p ? p.x : 0;
    const py = p ? p.y : 0;
    const pz = p ? p.z : 0;

    const x1 = px * cosY + pz * sinY;
    const z1 = -px * sinY + pz * cosY;
    const yc = py * cosP - z1 * sinP;
    const zc = py * sinP + z1 * cosP;
    const depth = dist + zc;

    if (depth <= 12) {
      buf.vis[i] = 0;
      buf.depth[i] = depth;
      buf.scale[i] = 0;
      continue;
    }

    const scale = fov / depth;
    const sx = cx + panX + x1 * scale;
    const sy = cy + panY + yc * scale;
    const baseR = getNodeRadius(node);
    const r = Math.max(1.8, Math.min(34, baseR * scale));

    buf.sx[i] = sx;
    buf.sy[i] = sy;
    buf.depth[i] = depth;
    buf.scale[i] = scale;
    buf.rad[i] = r;
    buf.vis[i] = 1;
    buf.order[visCount++] = i;

    if (depth < minDepth) minDepth = depth;
    if (depth > maxDepth) maxDepth = depth;
  }

  // 2. Draw 3D planet atmosphere, wireframe, rings & satellite orbits behind the graph
  if (planetaryMeta && planetaryMeta.planets.length > 0) {
    drawMultiPlanetBackdrop(ctx, w, h, cx, cy, cam, planetaryMeta, theme);
  } else if (planetMeta && planetMeta.isPlanet) {
    drawPlanetBackdrop(ctx, w, h, cx, cy, cam, planetMeta, planetConfig, theme);
  }

  // 3. Draw 3D edges (batched for 60 FPS on huge graphs; supports both straight and curved quadratic arcs!)
  const focus = hover || selected;
  const hasFocusDim = dimOthers && neighborIds !== null;
  const isHuge = n > 2000 || edges.length > 6000;
  const useStraight = Boolean(straightEdges) || isHuge;
  const maxBgEdges = Math.max(6000, Math.round(40000 * (ramLimit / 100)));
  const stride = edges.length > maxBgEdges ? Math.ceil(edges.length / maxBgEdges) : 1;
  const linkColor = theme === 'dark' ? '#64748b' : '#94a3b8';
  const highlightEdges: Array<[number, number, number]> = [];
  const pathEdges: Array<[number, number, number]> = [];

  const curveControl3D = (ax: number, ay: number, bx: number, by: number, ei: number): [number, number] => {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const bend = ((ei & 1) === 0 ? 1 : -1) * Math.min(36, len * 0.15);
    return [(ax + bx) * 0.5 - (dy / len) * bend, (ay + by) * 0.5 + (dx / len) * bend];
  };

  const traceEdge3D = (ax: number, ay: number, bx: number, by: number, ei: number) => {
    ctx.moveTo(ax, ay);
    if (useStraight) {
      ctx.lineTo(bx, by);
    } else {
      const [cpx, cpy] = curveControl3D(ax, ay, bx, by, ei);
      ctx.quadraticCurveTo(cpx, cpy, bx, by);
    }
  };

  ctx.beginPath();
  let bgEdgeCount = 0;
  for (let ei = 0; ei < edges.length; ei++) {
    const e = edges[ei];
    const si = buf.idToIdx.get(e.source);
    const ti = buf.idToIdx.get(e.target);
    if (si === undefined || ti === undefined || !buf.vis[si] || !buf.vis[ti]) continue;
    const ax = buf.sx[si], ay = buf.sy[si];
    const bx = buf.sx[ti], by = buf.sy[ti];
    if ((ax < -60 && bx < -60) || (ax > w + 60 && bx > w + 60) || (ay < -60 && by < -60) || (ay > h + 60 && by > h + 60)) continue;

    const onPath = pathEdgeSet.size > 0 && pathEdgeSet.has(`${e.source}|${e.target}`);
    if (onPath) { pathEdges.push([si, ti, ei]); continue; }
    if (focus !== null && (e.source === focus || e.target === focus)) { highlightEdges.push([si, ti, ei]); continue; }
    if (e.kind === 'tag') continue;
    if (stride > 1 && (ei % stride) !== 0) continue;

    traceEdge3D(ax, ay, bx, by, ei);
    bgEdgeCount++;
  }
  if (bgEdgeCount > 0) {
    ctx.globalAlpha = hasFocusDim ? 0.08 : isHuge ? 0.2 : 0.34;
    ctx.strokeStyle = linkColor;
    ctx.lineWidth = isHuge ? 0.8 : 1;
    ctx.stroke();
  }

  if (showTags) {
    ctx.beginPath();
    let tagEdges = 0;
    for (let ei = 0; ei < edges.length; ei += stride) {
      const e = edges[ei];
      if (e.kind !== 'tag') continue;
      const si = buf.idToIdx.get(e.source);
      const ti = buf.idToIdx.get(e.target);
      if (si === undefined || ti === undefined || !buf.vis[si] || !buf.vis[ti]) continue;
      if (focus !== null && (e.source === focus || e.target === focus)) continue;
      traceEdge3D(buf.sx[si], buf.sy[si], buf.sx[ti], buf.sy[ti], ei);
      tagEdges++;
    }
    if (tagEdges > 0) {
      ctx.globalAlpha = hasFocusDim ? 0.08 : 0.28;
      ctx.strokeStyle = '#0d9488';
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }
  }

  if (highlightEdges.length > 0) {
    ctx.beginPath();
    for (let i = 0; i < highlightEdges.length; i++) {
      const [si, ti, ei] = highlightEdges[i];
      traceEdge3D(buf.sx[si], buf.sy[si], buf.sx[ti], buf.sy[ti], ei);
    }
    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  if (pathEdges.length > 0) {
    ctx.beginPath();
    for (let i = 0; i < pathEdges.length; i++) {
      const [si, ti, ei] = pathEdges[i];
      traceEdge3D(buf.sx[si], buf.sy[si], buf.sx[ti], buf.sy[ti], ei);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.8;
    ctx.stroke();
  }

  // Optional directional arrowheads on 3D edges
  if (showArrows) {
    const drawArrow3D = (si: number, ti: number, ei: number, color: string, alpha: number, sz: number) => {
      const ax = buf.sx[si], ay = buf.sy[si];
      const bx = buf.sx[ti], by = buf.sy[ti];
      const straightLen = Math.hypot(bx - ax, by - ay);
      if (straightLen < buf.rad[ti] + 8) return;
      let tx = bx - ax;
      let ty = by - ay;
      if (!useStraight) {
        const [cpx, cpy] = curveControl3D(ax, ay, bx, by, ei);
        tx = bx - cpx;
        ty = by - cpy;
      }
      const tLen = Math.hypot(tx, ty) || 1;
      const ux = tx / tLen;
      const uy = ty / tLen;
      const tipX = bx - ux * (buf.rad[ti] + 2);
      const tipY = by - uy * (buf.rad[ti] + 2);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - ux * sz - uy * sz * 0.52, tipY - uy * sz + ux * sz * 0.52);
      ctx.lineTo(tipX - ux * sz + uy * sz * 0.52, tipY - uy * sz - ux * sz * 0.52);
      ctx.closePath();
      ctx.fill();
    };
    if (edges.length <= 800) {
      for (let ei = 0; ei < edges.length; ei++) {
        const e = edges[ei];
        if (e.kind === 'tag') continue;
        const si = buf.idToIdx.get(e.source);
        const ti = buf.idToIdx.get(e.target);
        if (si === undefined || ti === undefined || !buf.vis[si] || !buf.vis[ti]) continue;
        if (pathEdgeSet.size > 0 && pathEdgeSet.has(`${e.source}|${e.target}`)) continue;
        if (focus !== null && (e.source === focus || e.target === focus)) continue;
        drawArrow3D(si, ti, ei, linkColor, hasFocusDim ? 0.1 : 0.42, 6);
      }
    }
    for (let i = 0; i < highlightEdges.length; i++) {
      drawArrow3D(highlightEdges[i][0], highlightEdges[i][1], highlightEdges[i][2], '#d97706', 0.95, 7.5);
    }
    for (let i = 0; i < pathEdges.length; i++) {
      drawArrow3D(pathEdges[i][0], pathEdges[i][1], pathEdges[i][2], '#dc2626', 1, 8.5);
    }
  }

  // 4. Painter's sort back-to-front by depth (farthest drawn first, closest on top!)
  const orderSlice = buf.order.subarray(0, visCount);
  const depthArr = buf.depth;
  orderSlice.sort((a, b) => depthArr[b] - depthArr[a]);

  const depthSpan = Math.max(1, maxDepth - minDepth);
  const labelColor = theme === 'dark' ? '#ede8e0' : '#221e1a';
  const haloColor = theme === 'dark' ? 'rgba(18,16,14,0.84)' : theme === 'sepia' ? 'rgba(244,236,216,0.9)' : 'rgba(251,247,240,0.9)';
  const labelCandidates: Array<{ idx: number; n: GNode; sx: number; sy: number; r: number; prio: number }> = [];

  // 5. Draw all visible 3D nodes with depth-cueing atmospheric fog & specular lighting
  for (let k = 0; k < visCount; k++) {
    const i = orderSlice[k];
    const sx = buf.sx[i];
    const sy = buf.sy[i];
    const r = buf.rad[i];
    if (sx + r < -40 || sx - r > w + 40 || sy + r < -40 || sy - r > h + 40) continue;

    const node = nodes[i];
    const isSel = selected === node.id;
    const isHover = hover === node.id;
    const isPath = pathSet.size > 0 && pathSet.has(node.id);
    const isMulti = multi.size > 0 && multi.has(node.id);
    const isPinned = pinned.size > 0 && pinned.has(node.id);
    const isNb = neighborIds !== null && neighborIds.has(node.id) && !isSel;
    const isDim = hasFocusDim && neighborIds !== null && !neighborIds.has(node.id);

    // Depth factor: 1.0 = closest to camera, 0.35 = farthest side of the 3D volume/planet
    const nearT = 1 - Math.max(0, Math.min(1, (depthArr[i] - minDepth) / depthSpan));
    const depthAlpha = 0.36 + 0.64 * nearT;
    const color = getNodeColor(node);

    ctx.globalAlpha = (isDim && !isPath ? 0.18 : 1) * (isSel || isHover || isPath ? 1 : depthAlpha);

    // Subtle radial glow halo behind focused/hovered 3D node
    if (isSel || isHover || isPath) {
      const glowR = r * 2.4 + 8;
      const g = ctx.createRadialGradient(sx, sy, r * 0.4, sx, sy, glowR);
      const glowCol = isPath ? 'rgba(220,38,38,0.34)' : isSel ? 'rgba(217,119,6,0.36)' : 'rgba(255,255,255,0.22)';
      g.addColorStop(0, glowCol);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, glowR, 0, Math.PI * 2);
      ctx.fill();
    }

    const shape = shapeById[node.id] ?? nodeShape;

    // Outer highlight / selection / hover / path / pinned outline matches the exact node shape!
    if (isSel || isHover || isNb || isPath || isMulti || isPinned) {
      ctx.lineJoin = 'round';
      traceShape(ctx, shape, sx, sy, r + 4.5);
      ctx.strokeStyle = isPath ? '#dc2626' : isMulti ? '#7c3aed' : isPinned ? '#4f46e5' : isSel ? '#d97706' : color;
      ctx.lineWidth = isSel || isPath || isMulti || isPinned ? 2 : 1.1;
      ctx.stroke();
    }

    // Crisp outer double-border for folder hubs matching the exact node shape
    if (node.kind === 'folder') {
      ctx.lineJoin = 'round';
      traceShape(ctx, shape, sx, sy, r + 3.2);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, Math.min(2, r * 0.14));
      ctx.stroke();
    }

    traceShape(ctx, shape, sx, sy, r);
    if (node.kind === 'ghost') ctx.globalAlpha *= 0.55;
    ctx.fillStyle = color;
    ctx.fill();

    // Smooth 3D spherical lighting gradient (no hard dot artifact!)
    if (r >= 5 && nearT > 0.25 && shape === 'circle' && node.kind !== 'ghost') {
      const shadeGrad = ctx.createRadialGradient(
        sx - r * 0.34,
        sy - r * 0.34,
        r * 0.08,
        sx,
        sy,
        r * 1.05,
      );
      shadeGrad.addColorStop(0, 'rgba(255,255,255,0.34)');
      shadeGrad.addColorStop(0.45, 'rgba(255,255,255,0.06)');
      shadeGrad.addColorStop(0.78, 'rgba(0,0,0,0.06)');
      shadeGrad.addColorStop(1, 'rgba(0,0,0,0.26)');
      ctx.fillStyle = shadeGrad;
      ctx.fill();
    }

    // Re-trace the actual outer node perimeter cleanly before stroking
    if (r >= 3.2 || isSel || isHover || isPath || isPinned || node.kind === 'ghost') {
      traceShape(ctx, shape, sx, sy, r);
      ctx.lineWidth = Math.max(0.8, Math.min(1.6, r * 0.16));
      ctx.strokeStyle = node.kind === 'ghost' ? '#64748b' : 'rgba(255,255,255,0.45)';
      if (node.kind === 'ghost') ctx.setLineDash([3, 2]);
      ctx.stroke();
      if (node.kind === 'ghost') ctx.setLineDash([]);
    }

    if (isPinned) {
      ctx.beginPath();
      ctx.arc(sx + r * 0.72, sy - r * 0.72, Math.max(2.2, r * 0.34), 0, Math.PI * 2);
      ctx.fillStyle = '#4f46e5';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }

    if (showLabels && (isSel || isHover || isPinned || isPath || isNb || (!isHuge && nearT > 0.42 && r >= 4.2) || (isHuge && nearT > 0.65 && node.degree > 8))) {
      const prio = (isSel || isHover ? 1_000_000 : isPath || isPinned ? 500_000 : isNb ? 100_000 : 0) + Math.round(nearT * 500) + node.degree * 8;
      labelCandidates.push({ idx: i, n: node, sx, sy, r, prio });
    }
  }

  // 6. Collision-free 3D labels (closest & highest priority first)
  if (showLabels && labelCandidates.length > 0) {
    if (labelCandidates.length > 36) {
      labelCandidates.sort((a, b) => b.prio - a.prio);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = haloColor;
    ctx.fillStyle = labelColor;
    ctx.globalAlpha = 1;

    const occupied = new Set<number>();
    const cellW = 86;
    const cellH = 22;
    const maxLabels = isHuge ? 75 : 120;
    let drawn = 0;

    for (let i = 0; i < labelCandidates.length && drawn < maxLabels; i++) {
      const c = labelCandidates[i];
      const gx = Math.floor(c.sx / cellW);
      const gy = Math.floor((c.sy + c.r + 12) / cellH);
      const key = (gx + 10000) * 20001 + (gy + 10000);
      if (c.prio < 500_000 && occupied.has(key)) continue;
      occupied.add(key);

      const fontSize = Math.max(9.5, Math.min(13.5, 10.5 * Math.sqrt(Math.max(0.65, buf.scale[c.idx]))));
      ctx.font = `${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.lineWidth = 3;
      const rawTitle = getNodeTitle(c.n);
      const label = rawTitle.length > 26 ? `${rawTitle.slice(0, 25)}…` : rawTitle;
      ctx.strokeText(label, c.sx, c.sy + c.r + 12);
      ctx.fillText(label, c.sx, c.sy + c.r + 12);
      drawn++;
    }
  }

  ctx.restore();
}

/**
 * Picks the frontmost visible 3D node under canvas coordinates (mx, my).
 */
export function hitTest3DBuffer(
  buf: Projected3DBuffer,
  nodes: GNode[],
  mx: number,
  my: number,
): { node: GNode; scale: number; depth: number } | null {
  let bestIdx = -1;
  let bestDepth = Infinity;
  const count = Math.min(buf.count, nodes.length);
  for (let i = 0; i < count; i++) {
    if (!buf.vis[i]) continue;
    const dx = mx - buf.sx[i];
    const dy = my - buf.sy[i];
    const hitR = buf.rad[i] + 6;
    if (dx * dx + dy * dy <= hitR * hitR) {
      if (buf.depth[i] < bestDepth) {
        bestDepth = buf.depth[i];
        bestIdx = i;
      }
    }
  }
  if (bestIdx < 0) return null;
  return { node: nodes[bestIdx], scale: buf.scale[bestIdx], depth: bestDepth };
}
