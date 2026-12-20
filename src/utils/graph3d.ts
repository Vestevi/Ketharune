import type { GEdge, GNode, GraphModel } from './graph';

export interface Pt3D {
  x: number;
  y: number;
  z: number;
}

export interface Camera3D {
  yaw: number;
  pitch: number;
  dist: number;
  panX: number;
  panY: number;
  fov: number;
}

export type Layout3DKind =
  | 'planet'
  | 'sphere'
  | 'galaxy'
  | 'helix'
  | 'cube'
  | 'clusters3d'
  | 'force3d'
  | 'custom3d';

export type PlanetShape =
  | 'sphere'
  | 'oblate'
  | 'ringed'
  | 'torus'
  | 'crystal'
  | 'cube'
  | 'egg'
  | 'twin';

export interface PlanetConfig {
  shape: PlanetShape;
  hasSatellites: boolean;
  satelliteCount: number;
  hasRings: boolean;
  showAtmosphere: boolean;
  surfaceMode: 'surface' | 'layered';
  autoRotate: boolean;
}

export const DEFAULT_CAMERA_3D: Camera3D = {
  yaw: 0.55,
  pitch: 0.34,
  dist: 760,
  panX: 0,
  panY: 0,
  fov: 680,
};

export const DEFAULT_PLANET_CONFIG: PlanetConfig = {
  shape: 'sphere',
  hasSatellites: false,
  satelliteCount: 2,
  hasRings: false,
  showAtmosphere: true,
  surfaceMode: 'surface',
  autoRotate: false,
};

export const LAYOUTS_3D: Layout3DKind[] = [
  'planet',
  'sphere',
  'galaxy',
  'helix',
  'cube',
  'clusters3d',
  'force3d',
  'custom3d',
];

export const PLANET_SHAPES: PlanetShape[] = [
  'sphere',
  'oblate',
  'ringed',
  'torus',
  'crystal',
  'cube',
  'egg',
  'twin',
];

export interface PlanetSatelliteMeta {
  center: Pt3D;
  radius: number;
  orbitRadius: number;
  inclination: number;
  azimuth: number;
  nodeCount: number;
}

export interface PlanetVisualMeta {
  isPlanet: boolean;
  shape: PlanetShape;
  baseRadius: number;
  rx: number;
  ry: number;
  rz: number;
  twinOffset?: number;
  hasRings: boolean;
  ringInner: number;
  ringOuter: number;
  ringTilt: number;
  satellites: PlanetSatelliteMeta[];
}

export interface ProjectedPt {
  sx: number;
  sy: number;
  depth: number;
  scale: number;
  visible: boolean;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export function sanitizeCamera3D(raw: unknown): Camera3D | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const fin = (v: unknown, fb: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
  return {
    yaw: fin(o.yaw, DEFAULT_CAMERA_3D.yaw),
    pitch: Math.max(-1.48, Math.min(1.48, fin(o.pitch, DEFAULT_CAMERA_3D.pitch))),
    dist: Math.max(90, Math.min(16000, fin(o.dist, DEFAULT_CAMERA_3D.dist))),
    panX: fin(o.panX, 0),
    panY: fin(o.panY, 0),
    fov: Math.max(300, Math.min(1400, fin(o.fov, DEFAULT_CAMERA_3D.fov))),
  };
}

export function sanitizePlanetConfig(raw: unknown): PlanetConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PLANET_CONFIG };
  const o = raw as Record<string, unknown>;
  const shape = PLANET_SHAPES.includes(o.shape as PlanetShape)
    ? (o.shape as PlanetShape)
    : DEFAULT_PLANET_CONFIG.shape;
  const satelliteCount =
    typeof o.satelliteCount === 'number' && Number.isFinite(o.satelliteCount)
      ? Math.max(1, Math.min(6, Math.round(o.satelliteCount)))
      : DEFAULT_PLANET_CONFIG.satelliteCount;
  return {
    shape,
    hasSatellites: typeof o.hasSatellites === 'boolean' ? o.hasSatellites : DEFAULT_PLANET_CONFIG.hasSatellites,
    satelliteCount,
    hasRings: typeof o.hasRings === 'boolean' ? o.hasRings : DEFAULT_PLANET_CONFIG.hasRings,
    showAtmosphere: typeof o.showAtmosphere === 'boolean' ? o.showAtmosphere : DEFAULT_PLANET_CONFIG.showAtmosphere,
    surfaceMode: o.surfaceMode === 'layered' ? 'layered' : 'surface',
    autoRotate: typeof o.autoRotate === 'boolean' ? o.autoRotate : DEFAULT_PLANET_CONFIG.autoRotate,
  };
}

/**
 * Projects a 3D world point into 2D canvas coordinates using perspective projection.
 */
export function projectPoint3D(
  p: Pt3D,
  cam: Camera3D,
  cx: number,
  cy: number,
): ProjectedPt {
  const cosY = Math.cos(cam.yaw);
  const sinY = Math.sin(cam.yaw);
  const cosP = Math.cos(cam.pitch);
  const sinP = Math.sin(cam.pitch);

  const x1 = p.x * cosY + p.z * sinY;
  const y1 = p.y;
  const z1 = -p.x * sinY + p.z * cosY;

  const xc = x1;
  const yc = y1 * cosP - z1 * sinP;
  const zc = y1 * sinP + z1 * cosP;

  const depth = cam.dist + zc;
  if (depth <= 12) {
    return { sx: cx + cam.panX, sy: cy + cam.panY, depth, scale: 0, visible: false };
  }
  const scale = cam.fov / depth;
  return {
    sx: cx + cam.panX + xc * scale,
    sy: cy + cam.panY + yc * scale,
    depth,
    scale,
    visible: true,
  };
}

/**
 * Converts a 2D screen drag delta (dsx, dsy) into an exact 3D world-space delta
 * moving on the plane parallel to the camera at the given projection `scale`.
 */
export function unprojectDelta3D(
  dsx: number,
  dsy: number,
  scale: number,
  cam: Camera3D,
): Pt3D {
  const safeScale = Math.max(0.02, scale);
  const dxc = dsx / safeScale;
  const dyc = dsy / safeScale;

  const cosP = Math.cos(cam.pitch);
  const sinP = Math.sin(cam.pitch);
  const cosY = Math.cos(cam.yaw);
  const sinY = Math.sin(cam.yaw);

  // Inverse of Rx(pitch): (dxc, dyc, 0) -> (dx1, dy1, dz1)
  const dx1 = dxc;
  const dy1 = dyc * cosP;
  const dz1 = -dyc * sinP;

  // Inverse of Ry(yaw): (dx1, dy1, dz1) -> (dx, dy, dz)
  return {
    x: dx1 * cosY - dz1 * sinY,
    y: dy1,
    z: dx1 * sinY + dz1 * cosY,
  };
}

function fibonacciSphereUnit(i: number, n: number): Pt3D {
  if (n <= 1) return { x: 0, y: 0, z: 0 };
  const y = 1 - ((i + 0.5) / n) * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const theta = i * GOLDEN_ANGLE;
  return { x: Math.cos(theta) * r, y, z: Math.sin(theta) * r };
}

function placeOnCubeSurface(i: number, n: number, half: number): Pt3D {
  const face = i % 6;
  const perFace = Math.max(1, Math.ceil(n / 6));
  const localIdx = Math.floor(i / 6);
  const side = Math.max(1, Math.ceil(Math.sqrt(perFace)));
  const gx = localIdx % side;
  const gy = Math.floor(localIdx / side);
  const u = side === 1 ? 0 : ((gx + 0.5) / side) * 2 - 1;
  const v = side === 1 ? 0 : ((gy + 0.5) / side) * 2 - 1;
  const a = u * half;
  const b = v * half;
  switch (face) {
    case 0: return { x: half, y: a, z: b };
    case 1: return { x: -half, y: a, z: b };
    case 2: return { x: a, y: half, z: b };
    case 3: return { x: a, y: -half, z: b };
    case 4: return { x: a, y: b, z: half };
    default: return { x: a, y: b, z: -half };
  }
}

function placeOnCrystal(i: number, n: number, R: number): Pt3D {
  // Project Fibonacci sphere points onto an octahedron L1 surface (|x| + |y|/1.35 + |z| = 1)
  const u = fibonacciSphereUnit(i, n);
  const l1 = Math.abs(u.x) + Math.abs(u.y) / 1.35 + Math.abs(u.z) || 1;
  return {
    x: (u.x / l1) * R * 1.18,
    y: (u.y / l1) * R * 1.18,
    z: (u.z / l1) * R * 1.18,
  };
}

function placeOnTorus(i: number, n: number, majorR: number, minorR: number): Pt3D {
  // Golden-ratio quasi-uniform coverage of torus surface
  const u = ((i + 0.5) / Math.max(1, n)) * Math.PI * 2;
  const v = (i * GOLDEN_ANGLE * 3.1) % (Math.PI * 2);
  const ring = majorR + minorR * Math.cos(v);
  const x = ring * Math.cos(u);
  const y = minorR * Math.sin(v);
  const z = ring * Math.sin(u);
  // Slight axial tilt so torus silhouette reads unmistakably in 3D
  const tilt = 0.35;
  return {
    x,
    y: y * Math.cos(tilt) - z * Math.sin(tilt),
    z: y * Math.sin(tilt) + z * Math.cos(tilt),
  };
}

function placeOnEgg(i: number, n: number, R: number): Pt3D {
  const u = fibonacciSphereUnit(i, n);
  // Narrower at the top (y < 0 in canvas coordinates is up), fuller at the bottom
  const taper = 1 + 0.24 * u.y;
  return {
    x: u.x * R * 0.88 * taper,
    y: u.y * R * 1.32,
    z: u.z * R * 0.88 * taper,
  };
}

export function computePlanetLayout3D(
  model: GraphModel,
  communities: Map<string, number>,
  config: PlanetConfig,
): { positions: Record<string, Pt3D>; meta: PlanetVisualMeta } {
  const positions: Record<string, Pt3D> = {};
  const allNodes = model.nodes;
  const total = allNodes.length;
  const useRings = config.hasRings || config.shape === 'ringed';
  const baseR = Math.max(135, Math.min(680, 105 + Math.sqrt(Math.max(1, total)) * 17));

  const emptyMeta: PlanetVisualMeta = {
    isPlanet: true,
    shape: config.shape,
    baseRadius: baseR,
    rx: baseR,
    ry: baseR,
    rz: baseR,
    hasRings: useRings,
    ringInner: baseR * 1.38,
    ringOuter: baseR * 1.94,
    ringTilt: 0.28,
    satellites: [],
  };

  if (total === 0) return { positions, meta: emptyMeta };

  // Sort nodes by community then descending degree so clusters stay spatially coherent on the planet
  const sorted = [...allNodes].sort((a, b) => {
    const ca = communities.get(a.id) ?? 0;
    const cb = communities.get(b.id) ?? 0;
    if (ca !== cb) return ca - cb;
    return b.degree - a.degree;
  });

  // 1. Partition satellite nodes if satellites are enabled and we have enough nodes
  const satelliteBuckets: GNode[][] = [];
  const usedForSat = new Set<string>();
  const satCount = config.hasSatellites ? Math.max(1, Math.min(6, config.satelliteCount)) : 0;

  if (satCount > 0 && total >= satCount + 2) {
    // Group by community and pick smaller communities first for natural satellite moons
    const byComm = new Map<number, GNode[]>();
    for (const n of sorted) {
      const c = communities.get(n.id) ?? 0;
      let arr = byComm.get(c);
      if (!arr) { arr = []; byComm.set(c, arr); }
      arr.push(n);
    }
    const commList = [...byComm.values()].sort((a, b) => a.length - b.length);
    const maxSatNodes = Math.max(satCount, Math.floor(total * 0.24));
    let taken = 0;

    for (const group of commList) {
      if (satelliteBuckets.length >= satCount) break;
      if (group.length <= Math.max(2, Math.floor(maxSatNodes / satCount) + 4) && taken + group.length <= maxSatNodes) {
        satelliteBuckets.push(group);
        for (const n of group) usedForSat.add(n.id);
        taken += group.length;
      }
    }

    // If fewer small communities than requested satellites, slice peripheral/low-degree nodes into moons
    if (satelliteBuckets.length < satCount) {
      const remaining = sorted.filter((n) => !usedForSat.has(n.id));
      const lowDeg = [...remaining].sort((a, b) => a.degree - b.degree);
      const neededMoons = satCount - satelliteBuckets.length;
      const perMoon = Math.max(1, Math.min(Math.floor((remaining.length * 0.22) / neededMoons), Math.ceil(total * 0.08)));
      let cursor = 0;
      for (let m = 0; m < neededMoons && cursor < lowDeg.length; m++) {
        const chunk = lowDeg.slice(cursor, cursor + perMoon);
        if (chunk.length === 0) break;
        cursor += chunk.length;
        satelliteBuckets.push(chunk);
        for (const n of chunk) usedForSat.add(n.id);
      }
    }
  }

  // 2. Partition planetary ring nodes if rings are enabled
  const remainingAfterSat = sorted.filter((n) => !usedForSat.has(n.id));
  const ringNodes: GNode[] = [];
  const planetNodes: GNode[] = [];

  if (useRings && remainingAfterSat.length >= 6) {
    // Prefer tags, ghosts, and lower-degree peripheral nodes for the planetary ring
    const candidates = [...remainingAfterSat].sort((a, b) => {
      const pa = a.kind === 'tag' || a.kind === 'ghost' ? 0 : 1;
      const pb = b.kind === 'tag' || b.kind === 'ghost' ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return a.degree - b.degree;
    });
    const ringTarget = Math.max(3, Math.min(Math.floor(remainingAfterSat.length * 0.28), remainingAfterSat.length - 3));
    const ringSet = new Set(candidates.slice(0, ringTarget).map((n) => n.id));
    for (const n of remainingAfterSat) {
      if (ringSet.has(n.id)) ringNodes.push(n);
      else planetNodes.push(n);
    }
  } else {
    planetNodes.push(...remainingAfterSat);
  }

  // 3. Place main planet body nodes according to chosen PlanetShape
  const pCount = planetNodes.length;
  const bodyR = Math.max(120, Math.min(620, 95 + Math.sqrt(Math.max(1, pCount)) * 17));
  let rx = bodyR;
  let ry = bodyR;
  let rz = bodyR;
  let twinOffset: number | undefined;

  let maxDeg = 1;
  for (const n of planetNodes) if (n.degree > maxDeg) maxDeg = n.degree;

  const layerScale = (n: GNode): number => {
    if (config.surfaceMode !== 'layered') return 1;
    const norm = n.degree / maxDeg;
    return 0.42 + (1 - norm) * 0.58;
  };

  if (config.shape === 'twin') {
    const subR = bodyR * 0.64;
    twinOffset = bodyR * 0.94;
    rx = subR;
    ry = subR;
    rz = subR;
    const halfCount = Math.ceil(pCount / 2);
    for (let i = 0; i < pCount; i++) {
      const n = planetNodes[i];
      const isLeft = i < halfCount;
      const localIdx = isLeft ? i : i - halfCount;
      const localTotal = isLeft ? halfCount : pCount - halfCount;
      const u = fibonacciSphereUnit(localIdx, localTotal);
      const ls = layerScale(n);
      const ox = isLeft ? -twinOffset : twinOffset;
      positions[n.id] = {
        x: ox + u.x * subR * ls,
        y: u.y * subR * ls,
        z: u.z * subR * ls,
      };
    }
  } else if (config.shape === 'oblate') {
    rx = bodyR * 1.24;
    ry = bodyR * 0.72;
    rz = bodyR * 1.24;
    for (let i = 0; i < pCount; i++) {
      const u = fibonacciSphereUnit(i, pCount);
      const ls = layerScale(planetNodes[i]);
      positions[planetNodes[i].id] = { x: u.x * rx * ls, y: u.y * ry * ls, z: u.z * rz * ls };
    }
  } else if (config.shape === 'ringed') {
    rx = bodyR * 1.06;
    ry = bodyR * 0.92;
    rz = bodyR * 1.06;
    for (let i = 0; i < pCount; i++) {
      const u = fibonacciSphereUnit(i, pCount);
      const ls = layerScale(planetNodes[i]);
      positions[planetNodes[i].id] = { x: u.x * rx * ls, y: u.y * ry * ls, z: u.z * rz * ls };
    }
  } else if (config.shape === 'torus') {
    const majorR = bodyR * 0.96;
    const minorR = bodyR * 0.36;
    rx = majorR + minorR;
    ry = minorR;
    rz = majorR + minorR;
    for (let i = 0; i < pCount; i++) {
      const ls = layerScale(planetNodes[i]);
      const pt = placeOnTorus(i, pCount, majorR, minorR * ls);
      positions[planetNodes[i].id] = pt;
    }
  } else if (config.shape === 'crystal') {
    rx = bodyR * 1.18;
    ry = bodyR * 1.18;
    rz = bodyR * 1.18;
    for (let i = 0; i < pCount; i++) {
      const ls = layerScale(planetNodes[i]);
      const pt = placeOnCrystal(i, pCount, bodyR * ls);
      positions[planetNodes[i].id] = pt;
    }
  } else if (config.shape === 'cube') {
    const half = bodyR * 0.78;
    rx = half;
    ry = half;
    rz = half;
    for (let i = 0; i < pCount; i++) {
      const ls = layerScale(planetNodes[i]);
      const pt = placeOnCubeSurface(i, pCount, half * ls);
      positions[planetNodes[i].id] = pt;
    }
  } else if (config.shape === 'egg') {
    rx = bodyR * 0.92;
    ry = bodyR * 1.32;
    rz = bodyR * 0.92;
    for (let i = 0; i < pCount; i++) {
      const ls = layerScale(planetNodes[i]);
      const pt = placeOnEgg(i, pCount, bodyR * ls);
      positions[planetNodes[i].id] = pt;
    }
  } else {
    // Classic sphere
    for (let i = 0; i < pCount; i++) {
      const u = fibonacciSphereUnit(i, pCount);
      const ls = layerScale(planetNodes[i]);
      positions[planetNodes[i].id] = { x: u.x * bodyR * ls, y: u.y * bodyR * ls, z: u.z * bodyR * ls };
    }
  }

  // 4. Place planetary ring nodes in tilted equatorial annulus
  const ringSpanBase = config.shape === 'twin' ? (twinOffset! + rx) : Math.max(rx, rz);
  const ringInner = ringSpanBase * 1.32;
  const ringOuter = ringSpanBase * 1.88;
  const ringTilt = 0.28;
  const cosT = Math.cos(ringTilt);
  const sinT = Math.sin(ringTilt);

  for (let i = 0; i < ringNodes.length; i++) {
    const tFrac = ringNodes.length <= 1 ? 0.5 : (i % 7) / 6;
    const r = ringInner + tFrac * (ringOuter - ringInner);
    const angle = (i / Math.max(1, ringNodes.length)) * Math.PI * 2 + (i % 3) * 0.17;
    const lx = Math.cos(angle) * r;
    const ly = (((i % 5) - 2) / 2) * bodyR * 0.03;
    const lz = Math.sin(angle) * r;
    positions[ringNodes[i].id] = {
      x: lx,
      y: ly * cosT - lz * sinT,
      z: ly * sinT + lz * cosT,
    };
  }

  // 5. Place satellite moons on distinct inclined 3D orbits
  const satellites: PlanetSatelliteMeta[] = [];
  const orbitStart = (useRings ? ringOuter : ringSpanBase) + Math.max(70, bodyR * 0.42);
  for (let m = 0; m < satelliteBuckets.length; m++) {
    const bucket = satelliteBuckets[m];
    const orbitR = orbitStart + m * Math.max(68, bodyR * 0.36);
    const azimuth = (m / Math.max(1, satelliteBuckets.length)) * Math.PI * 2 + 0.45;
    const inclination = ((m % 2 === 0 ? 1 : -1) * (0.24 + (m % 3) * 0.16));
    const cx = Math.cos(azimuth) * orbitR;
    const czBase = Math.sin(azimuth) * orbitR;
    const cy = -czBase * Math.sin(inclination);
    const cz = czBase * Math.cos(inclination);
    const moonR = Math.max(20, Math.min(68, 16 + Math.sqrt(bucket.length) * 8.5));

    satellites.push({
      center: { x: cx, y: cy, z: cz },
      radius: moonR,
      orbitRadius: orbitR,
      inclination,
      azimuth,
      nodeCount: bucket.length,
    });

    for (let i = 0; i < bucket.length; i++) {
      if (bucket.length === 1) {
        positions[bucket[i].id] = { x: cx, y: cy, z: cz };
      } else {
        const u = fibonacciSphereUnit(i, bucket.length);
        positions[bucket[i].id] = {
          x: cx + u.x * moonR,
          y: cy + u.y * moonR,
          z: cz + u.z * moonR,
        };
      }
    }
  }

  return {
    positions,
    meta: {
      isPlanet: true,
      shape: config.shape,
      baseRadius: bodyR,
      rx,
      ry,
      rz,
      twinOffset,
      hasRings: useRings,
      ringInner,
      ringOuter,
      ringTilt,
      satellites,
    },
  };
}

export function computeLayout3D(
  model: GraphModel,
  kind: Layout3DKind,
  communities: Map<string, number>,
  planetConfig: PlanetConfig,
): { positions: Record<string, Pt3D>; meta: PlanetVisualMeta | null } {
  if (kind === 'planet') {
    return computePlanetLayout3D(model, communities, planetConfig);
  }
  const positions: Record<string, Pt3D> = {};
  const nodes = model.nodes;
  const n = nodes.length;
  if (n === 0 || kind === 'custom3d') {
    return { positions, meta: null };
  }

  const R = Math.max(150, Math.min(900, 110 + Math.sqrt(n) * 20));

  if (kind === 'sphere' || kind === 'force3d') {
    // For force3d we seed on a Fibonacci shell with slight radial jitter by community so 3D physics converges fast
    for (let i = 0; i < n; i++) {
      const u = fibonacciSphereUnit(i, n);
      const radial = kind === 'force3d' ? 0.65 + ((i % 7) / 6) * 0.45 : 1;
      positions[nodes[i].id] = {
        x: u.x * R * radial,
        y: u.y * R * radial,
        z: u.z * R * radial,
      };
    }
    return { positions, meta: null };
  }

  if (kind === 'galaxy') {
    // 3D logarithmic spiral galaxy with 4 arms + dense luminous core
    const arms = 4;
    const sorted = [...nodes].sort((a, b) => b.degree - a.degree);
    for (let i = 0; i < n; i++) {
      const frac = (i + 0.5) / n;
      const arm = i % arms;
      const radius = Math.pow(frac, 0.72) * R * 1.45;
      const spin = frac * Math.PI * 5.2 + (arm / arms) * Math.PI * 2;
      const spread = (1 - frac * 0.35) * 0.45;
      const jitterAngle = (((i * 2654435761) >>> 0) % 1000 / 1000 - 0.5) * spread;
      const angle = spin + jitterAngle;
      const diskThickness = R * (0.28 * Math.exp(-frac * 2.4) + 0.05);
      const yRand = ((((i * 1597334677) >>> 0) % 1000) / 1000 - 0.5) * 2;
      positions[sorted[i].id] = {
        x: Math.cos(angle) * radius,
        y: yRand * diskThickness,
        z: Math.sin(angle) * radius,
      };
    }
    return { positions, meta: null };
  }

  if (kind === 'helix') {
    // 3D double-helix DNA spiral
    const turns = Math.max(2.5, Math.min(12, n / 22));
    const height = Math.max(320, Math.min(1800, n * 7.5));
    const helixR = Math.max(110, Math.min(340, 110 + Math.sqrt(n) * 7));
    for (let i = 0; i < n; i++) {
      const strand = i % 2;
      const t = i / Math.max(1, n - 1);
      const angle = t * turns * Math.PI * 2 + strand * Math.PI;
      positions[nodes[i].id] = {
        x: Math.cos(angle) * helixR,
        y: (t - 0.5) * height,
        z: Math.sin(angle) * helixR,
      };
    }
    return { positions, meta: null };
  }

  if (kind === 'cube') {
    // Structured 3D cubic grid grouped by community
    const sorted = [...nodes].sort((a, b) => (communities.get(a.id) ?? 0) - (communities.get(b.id) ?? 0));
    const side = Math.max(1, Math.ceil(Math.cbrt(n)));
    const spacing = Math.max(46, Math.min(96, (R * 1.7) / Math.max(1, side - 1 || 1)));
    const offset = ((side - 1) * spacing) * 0.5;
    for (let i = 0; i < n; i++) {
      const gx = i % side;
      const gy = Math.floor(i / side) % side;
      const gz = Math.floor(i / (side * side));
      positions[sorted[i].id] = {
        x: gx * spacing - offset,
        y: gy * spacing - offset,
        z: gz * spacing - offset,
      };
    }
    return { positions, meta: null };
  }

  // clusters3d: communities arranged in 3D spherical constellations
  const groups = new Map<number, GNode[]>();
  for (const node of nodes) {
    const c = communities.get(node.id) ?? 0;
    let arr = groups.get(c);
    if (!arr) { arr = []; groups.set(c, arr); }
    arr.push(node);
  }
  const entries = [...groups.values()].sort((a, b) => b.length - a.length);
  const k = entries.length;
  const macroR = k <= 1 ? 0 : Math.max(160, R * 1.12);
  for (let ci = 0; ci < k; ci++) {
    const arr = entries[ci];
    const center = k <= 1 ? { x: 0, y: 0, z: 0 } : fibonacciSphereUnit(ci, k);
    const ccx = center.x * macroR;
    const ccy = center.y * macroR;
    const ccz = center.z * macroR;
    const localR = arr.length <= 1 ? 0 : Math.max(36, Math.min(180, 26 + Math.sqrt(arr.length) * 14));
    for (let i = 0; i < arr.length; i++) {
      const u = fibonacciSphereUnit(i, arr.length);
      positions[arr[i].id] = {
        x: ccx + u.x * localR,
        y: ccy + u.y * localR,
        z: ccz + u.z * localR,
      };
    }
  }
  return { positions, meta: null };
}

/**
 * Advances one 3D force-directed simulation tick (sampled repulsion above 450 nodes to stay 60 FPS).
 */
export function stepForce3D(
  nodeIds: readonly string[],
  edges: readonly GEdge[],
  pos3D: Record<string, Pt3D>,
  opts: {
    repulsion: number;
    linkLength: number;
    gravity: number;
    dragId?: string | null;
    pinnedIds?: ReadonlySet<string>;
    alpha?: number;
  },
): void {
  const n = nodeIds.length;
  if (n === 0) return;

  const idxById = new Map<string, number>();
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  const zs = new Float64Array(n);
  const fx = new Float64Array(n);
  const fy = new Float64Array(n);
  const fz = new Float64Array(n);
  const fixed = new Uint8Array(n);

  for (let i = 0; i < n; i++) {
    const id = nodeIds[i];
    idxById.set(id, i);
    const p = pos3D[id];
    xs[i] = p && Number.isFinite(p.x) ? p.x : 0;
    ys[i] = p && Number.isFinite(p.y) ? p.y : 0;
    zs[i] = p && Number.isFinite(p.z) ? p.z : 0;
    if (opts.dragId === id || opts.pinnedIds?.has(id)) fixed[i] = 1;
  }

  // Exact O(N^2) repulsion up to 350 nodes; deterministic strided sampling above to keep 60 FPS
  const rep = opts.repulsion * 0.55;
  const stride = n > 350 ? Math.ceil(n / 180) : 1;
  const repScale = stride;

  for (let i = 0; i < n; i++) {
    if (fixed[i]) continue;
    const xi = xs[i], yi = ys[i], zi = zs[i];
    let ax = 0, ay = 0, az = 0;
    const startJ = stride > 1 ? i % stride : 0;
    for (let j = startJ; j < n; j += stride) {
      if (i === j) continue;
      let dx = xi - xs[j];
      let dy = yi - ys[j];
      let dz = zi - zs[j];
      let d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 1) {
        const a = ((i + j) % 12) * 0.5236;
        dx = Math.cos(a);
        dy = Math.sin(a);
        dz = ((i % 3) - 1) * 0.5;
        d2 = 1.25;
      }
      const invD = 1 / Math.sqrt(d2);
      const f = (rep * repScale) / (d2 + 80);
      ax += dx * invD * f;
      ay += dy * invD * f;
      az += dz * invD * f;
    }
    fx[i] += ax;
    fy[i] += ay;
    fz[i] += az;
  }

  // 3D spring edges
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    const si = idxById.get(e.source);
    const ti = idxById.get(e.target);
    if (si === undefined || ti === undefined || si === ti) continue;
    const dx = xs[ti] - xs[si];
    const dy = ys[ti] - ys[si];
    const dz = zs[ti] - zs[si];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.01;
    const force = (d - opts.linkLength) * 0.024;
    const sfx = (dx / d) * force;
    const sfy = (dy / d) * force;
    const sfz = (dz / d) * force;
    if (!fixed[si]) { fx[si] += sfx; fy[si] += sfy; fz[si] += sfz; }
    if (!fixed[ti]) { fx[ti] -= sfx; fy[ti] -= sfy; fz[ti] -= sfz; }
  }

  const maxStep = 28 * Math.max(0.15, Math.min(1, opts.alpha ?? 1));
  const grav = opts.gravity;
  for (let i = 0; i < n; i++) {
    if (fixed[i]) continue;
    const vx = (fx[i] - xs[i] * grav) * 0.78;
    const vy = (fy[i] - ys[i] * grav) * 0.78;
    const vz = (fz[i] - zs[i] * grav) * 0.78;
    const mag = Math.sqrt(vx * vx + vy * vy + vz * vz);
    const sc = mag > maxStep ? maxStep / mag : 1;
    const cur = pos3D[nodeIds[i]];
    if (cur) {
      cur.x = xs[i] + vx * sc;
      cur.y = ys[i] + vy * sc;
      cur.z = zs[i] + vz * sc;
    } else {
      pos3D[nodeIds[i]] = { x: xs[i] + vx * sc, y: ys[i] + vy * sc, z: zs[i] + vz * sc };
    }
  }
}
