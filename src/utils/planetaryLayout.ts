import type { GNode, GraphModel } from './graph.ts';
import type { PlanetShape, Pt3D } from './graph3d.ts';

export type PlanetPresetId = 'plain' | 'rings' | 'moons' | 'rings_moons' | 'system';

export type NodePlanetZone = 'auto' | 'core' | 'surface' | 'ring' | 'satellite' | 'free';

export interface PlanetRingDef {
  id: string;
  name: string;
  radiusMultiplier: number; // relative to planet radius, e.g. 1.55
  tiltX: number;            // radians
  tiltZ: number;            // radians
  width: number;            // radial band spread
}

export interface PlanetDef {
  id: string;
  name: string;
  shape: PlanetShape;
  coreNodeId: string | null; // folder:... or doc id
  radius: number;            // 0 = auto based on assigned node count
  orbitDistance: number;     // 0 for primary planet at origin
  orbitAngle: number;        // radians
  rings: PlanetRingDef[];    // default [] (no rings!)
  hasSatellites: boolean;
  satelliteCount: number;    // 1..8
  showAtmosphere: boolean;
  surfaceMode: 'surface' | 'layered';
}

export interface NodePlanetAssignment {
  planetId: string;
  zone: NodePlanetZone;
  ringId?: string;
  satelliteIndex?: number;
}

export interface PlanetarySystemConfig {
  planets: PlanetDef[];
  assignments: Record<string, NodePlanetAssignment>;
  autoRotate: boolean;
}

export interface PlanetRingVisualMeta {
  id: string;
  name: string;
  inner: number;
  outer: number;
  tiltX: number;
  tiltZ: number;
}

export interface PlanetSatelliteVisualMeta {
  index: number;
  center: Pt3D;
  radius: number;
  orbitRadius: number;
  inclination: number;
  azimuth: number;
  nodeCount: number;
}

export interface SinglePlanetVisualMeta {
  id: string;
  name: string;
  center: Pt3D;
  shape: PlanetShape;
  baseRadius: number;
  rx: number;
  ry: number;
  rz: number;
  twinOffset?: number;
  showAtmosphere: boolean;
  rings: PlanetRingVisualMeta[];
  satellites: PlanetSatelliteVisualMeta[];
  maxBoundRadius: number;
}

export interface PlanetarySystemVisualMeta {
  planets: SinglePlanetVisualMeta[];
  nodePlanetMap: Map<string, string>;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export const PLANET_PRESETS: Array<{ id: PlanetPresetId; label: string; hint: string }> = [
  { id: 'plain', label: 'Без колец', hint: 'Чистая сфера без колец и спутников' },
  { id: 'rings', label: 'С кольцами', hint: 'Планета с кольцами без спутников' },
  { id: 'moons', label: 'Со спутниками', hint: 'Планета со спутниками без колец' },
  { id: 'rings_moons', label: 'Кольца + спутники', hint: 'Планета с кольцами и спутниками' },
  { id: 'system', label: 'Система планет', hint: 'Несколько планет по папкам или кластерам' },
];

export function makeDefaultPlanet(id = 'planet-1', name = 'Планета 1'): PlanetDef {
  return {
    id,
    name,
    shape: 'sphere',
    coreNodeId: null,
    radius: 0,
    orbitDistance: 0,
    orbitAngle: 0,
    rings: [], // NO rings by default!
    hasSatellites: false,
    satelliteCount: 2,
    showAtmosphere: true,
    surfaceMode: 'surface',
  };
}

export function createDefaultPlanetarySystem(): PlanetarySystemConfig {
  return {
    planets: [makeDefaultPlanet()],
    assignments: {},
    autoRotate: false,
  };
}

export function makeRingDef(index: number, baseMultiplier?: number): PlanetRingDef {
  const mult = baseMultiplier ?? Number((1.55 + index * 0.42).toFixed(2));
  return {
    id: `ring-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}-${index}`,
    name: `Кольцо ${index + 1}`,
    radiusMultiplier: Math.max(1.15, Math.min(5, mult)),
    tiltX: 0.36 + (index % 3) * 0.14,
    tiltZ: (index % 2 === 0 ? 1 : -1) * 0.12 * (index % 2),
    width: 0.16,
  };
}

const VALID_SHAPES = new Set<PlanetShape>([
  'sphere', 'oblate', 'ringed', 'torus', 'crystal', 'cube', 'egg', 'twin',
]);
const VALID_ZONES = new Set<NodePlanetZone>([
  'auto', 'core', 'surface', 'ring', 'satellite', 'free',
]);

export function sanitizePlanetarySystem(raw: unknown): PlanetarySystemConfig {
  if (!raw || typeof raw !== 'object') return createDefaultPlanetarySystem();
  const o = raw as Record<string, unknown>;
  const rawPlanets = Array.isArray(o.planets) ? o.planets : [];
  const planets: PlanetDef[] = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < rawPlanets.length; i++) {
    const rp = rawPlanets[i];
    if (!rp || typeof rp !== 'object') continue;
    const p = rp as Record<string, unknown>;
    const id = typeof p.id === 'string' && p.id.trim() ? p.id.trim() : `planet-${i + 1}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    const rings: PlanetRingDef[] = [];
    if (Array.isArray(p.rings)) {
      const rSeen = new Set<string>();
      for (let ri = 0; ri < p.rings.length; ri++) {
        const rr = p.rings[ri];
        if (!rr || typeof rr !== 'object') continue;
        const r = rr as Record<string, unknown>;
        const rid = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `ring-${ri + 1}`;
        if (rSeen.has(rid)) continue;
        rSeen.add(rid);
        rings.push({
          id: rid,
          name: typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 40) : `Кольцо ${ri + 1}`,
          radiusMultiplier: typeof r.radiusMultiplier === 'number' && Number.isFinite(r.radiusMultiplier)
            ? Math.max(1.15, Math.min(6, r.radiusMultiplier))
            : 1.55 + ri * 0.4,
          tiltX: typeof r.tiltX === 'number' && Number.isFinite(r.tiltX) ? r.tiltX : 0.36,
          tiltZ: typeof r.tiltZ === 'number' && Number.isFinite(r.tiltZ) ? r.tiltZ : 0,
          width: typeof r.width === 'number' && Number.isFinite(r.width) ? Math.max(0.05, Math.min(0.6, r.width)) : 0.16,
        });
      }
    }
    const shape = VALID_SHAPES.has(p.shape as PlanetShape) ? (p.shape as PlanetShape) : 'sphere';
    planets.push({
      id,
      name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 48) : `Планета ${i + 1}`,
      shape,
      coreNodeId: typeof p.coreNodeId === 'string' && p.coreNodeId.trim() ? p.coreNodeId.trim() : null,
      radius: typeof p.radius === 'number' && Number.isFinite(p.radius) ? Math.max(0, Math.min(1200, p.radius)) : 0,
      orbitDistance: typeof p.orbitDistance === 'number' && Number.isFinite(p.orbitDistance) ? Math.max(0, Math.min(6000, p.orbitDistance)) : 0,
      orbitAngle: typeof p.orbitAngle === 'number' && Number.isFinite(p.orbitAngle) ? p.orbitAngle : 0,
      rings,
      hasSatellites: Boolean(p.hasSatellites),
      satelliteCount: typeof p.satelliteCount === 'number' && Number.isFinite(p.satelliteCount)
        ? Math.max(1, Math.min(8, Math.round(p.satelliteCount)))
        : 2,
      showAtmosphere: typeof p.showAtmosphere === 'boolean' ? p.showAtmosphere : true,
      surfaceMode: p.surfaceMode === 'layered' ? 'layered' : 'surface',
    });
  }
  if (planets.length === 0) planets.push(makeDefaultPlanet());

  const assignments: Record<string, NodePlanetAssignment> = {};
  if (o.assignments && typeof o.assignments === 'object') {
    for (const [nid, rv] of Object.entries(o.assignments as Record<string, unknown>)) {
      if (!rv || typeof rv !== 'object') continue;
      const a = rv as Record<string, unknown>;
      const pid = typeof a.planetId === 'string' && seenIds.has(a.planetId) ? a.planetId : planets[0].id;
      const zone = VALID_ZONES.has(a.zone as NodePlanetZone) ? (a.zone as NodePlanetZone) : 'auto';
      assignments[nid] = {
        planetId: pid,
        zone,
        ringId: typeof a.ringId === 'string' ? a.ringId : undefined,
        satelliteIndex: typeof a.satelliteIndex === 'number' && Number.isFinite(a.satelliteIndex)
          ? Math.max(0, Math.round(a.satelliteIndex))
          : undefined,
      };
    }
  }

  return {
    planets,
    assignments,
    autoRotate: Boolean(o.autoRotate),
  };
}

export function buildPlanetPreset(
  presetId: PlanetPresetId,
  model: GraphModel,
  communities: Map<string, number>,
): PlanetarySystemConfig {
  const autoRotate = false;
  if (presetId === 'plain') {
    return { planets: [makeDefaultPlanet('planet-1', 'Планета 1')], assignments: {}, autoRotate };
  }
  if (presetId === 'rings') {
    const p = makeDefaultPlanet('planet-1', 'Планета 1');
    p.rings = [
      { id: 'ring-1', name: 'Кольцо 1', radiusMultiplier: 1.55, tiltX: 0.36, tiltZ: 0.08, width: 0.18 },
      { id: 'ring-2', name: 'Кольцо 2', radiusMultiplier: 1.98, tiltX: 0.36, tiltZ: 0.08, width: 0.14 },
    ];
    return { planets: [p], assignments: {}, autoRotate };
  }
  if (presetId === 'moons') {
    const p = makeDefaultPlanet('planet-1', 'Планета 1');
    p.hasSatellites = true;
    p.satelliteCount = 2;
    return { planets: [p], assignments: {}, autoRotate };
  }
  if (presetId === 'rings_moons') {
    const p = makeDefaultPlanet('planet-1', 'Планета 1');
    p.rings = [
      { id: 'ring-1', name: 'Кольцо 1', radiusMultiplier: 1.58, tiltX: 0.38, tiltZ: 0.06, width: 0.18 },
    ];
    p.hasSatellites = true;
    p.satelliteCount = 2;
    return { planets: [p], assignments: {}, autoRotate };
  }
  // 'system': derive multiple planets from folders first, or top communities
  const folders = model.nodes.filter((n) => n.kind === 'folder').slice(0, 6);
  const planets: PlanetDef[] = [];
  const assignments: Record<string, NodePlanetAssignment> = {};
  if (folders.length >= 2) {
    folders.forEach((f, idx) => {
      const pid = `planet-${idx + 1}`;
      const orbitDist = idx === 0 ? 0 : 420 + (idx - 1) * 290;
      planets.push({
        id: pid,
        name: f.title || `Планета ${idx + 1}`,
        shape: idx === 0 ? 'sphere' : 'oblate',
        coreNodeId: f.id,
        radius: 0,
        orbitDistance: orbitDist,
        orbitAngle: (idx / Math.max(1, folders.length)) * Math.PI * 2,
        rings: [],
        hasSatellites: false,
        satelliteCount: 2,
        showAtmosphere: true,
        surfaceMode: 'surface',
      });
    });
    for (const n of model.nodes) {
      if (n.kind === 'folder') continue;
      const folderMatch = folders.find((f) => n.folder && n.folder.startsWith(f.folder));
      if (folderMatch) {
        const fi = folders.indexOf(folderMatch);
        assignments[n.id] = { planetId: `planet-${fi + 1}`, zone: 'auto' };
      }
    }
  } else {
    const commIds = Array.from(new Set(communities.values())).slice(0, 4);
    const count = Math.max(2, commIds.length);
    for (let i = 0; i < count; i++) {
      planets.push({
        id: `planet-${i + 1}`,
        name: `Планета ${i + 1}`,
        shape: 'sphere',
        coreNodeId: null,
        radius: 0,
        orbitDistance: i === 0 ? 0 : 420 + (i - 1) * 280,
        orbitAngle: (i / count) * Math.PI * 2,
        rings: [],
        hasSatellites: false,
        satelliteCount: 2,
        showAtmosphere: true,
        surfaceMode: 'surface',
      });
    }
    for (const n of model.nodes) {
      const c = communities.get(n.id) ?? 0;
      const pi = Math.max(0, commIds.indexOf(c)) % count;
      assignments[n.id] = { planetId: `planet-${pi + 1}`, zone: 'auto' };
    }
  }
  return { planets, assignments, autoRotate };
}

function fibonacciSphereUnit(i: number, n: number): Pt3D {
  if (n <= 1) return { x: 0, y: 0, z: 0 };
  const y = 1 - ((i + 0.5) / n) * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const theta = i * GOLDEN_ANGLE;
  return { x: Math.cos(theta) * r, y, z: Math.sin(theta) * r };
}

function shapeRadii(shape: PlanetShape, baseR: number): { rx: number; ry: number; rz: number; twinOffset?: number } {
  if (shape === 'oblate') return { rx: baseR * 1.18, ry: baseR * 0.72, rz: baseR * 1.18 };
  if (shape === 'egg') return { rx: baseR * 0.88, ry: baseR * 1.24, rz: baseR * 0.88 };
  if (shape === 'twin') return { rx: baseR * 0.72, ry: baseR * 0.72, rz: baseR * 0.72, twinOffset: baseR * 0.86 };
  return { rx: baseR, ry: baseR, rz: baseR };
}

function placeOnShape(shape: PlanetShape, rx: number, ry: number, rz: number, baseR: number, i: number, total: number, twinOffset?: number): Pt3D {
  if (shape === 'twin' && twinOffset) {
    const side = i % 2 === 0 ? -1 : 1;
    const localIdx = Math.floor(i / 2);
    const localTot = Math.ceil(total / 2);
    const u = fibonacciSphereUnit(localIdx, localTot);
    return { x: side * twinOffset + u.x * rx, y: u.y * ry, z: u.z * rz };
  }
  if (shape === 'cube') {
    const face = i % 6;
    const fi = Math.floor(i / 6);
    const ft = Math.max(1, Math.ceil(total / 6));
    const side = Math.max(1, Math.ceil(Math.sqrt(ft)));
    const u = ((fi % side) + 0.5) / side * 2 - 1;
    const v = (Math.floor(fi / side) + 0.5) / side * 2 - 1;
    if (face === 0) return { x: rx, y: u * ry, z: v * rz };
    if (face === 1) return { x: -rx, y: u * ry, z: v * rz };
    if (face === 2) return { x: u * rx, y: ry, z: v * rz };
    if (face === 3) return { x: u * rx, y: -ry, z: v * rz };
    if (face === 4) return { x: u * rx, y: v * ry, z: rz };
    return { x: u * rx, y: v * ry, z: -rz };
  }
  if (shape === 'torus') {
    const major = baseR * 0.96;
    const minor = baseR * 0.36;
    const theta = (i / Math.max(1, total)) * Math.PI * 2;
    const phi = i * GOLDEN_ANGLE * 2.5;
    const rr = major + Math.cos(phi) * minor;
    return { x: Math.cos(theta) * rr, y: Math.sin(phi) * minor, z: Math.sin(theta) * rr };
  }
  if (shape === 'crystal') {
    const u = fibonacciSphereUnit(i, total);
    const h = Math.abs(u.y);
    const taper = Math.max(0.18, 1 - h * 0.85);
    const qAngle = Math.round(Math.atan2(u.z, u.x) / (Math.PI / 2)) * (Math.PI / 2);
    const blend = 0.6;
    const ang = Math.atan2(u.z, u.x) * (1 - blend) + qAngle * blend;
    return {
      x: Math.cos(ang) * taper * baseR * 1.1,
      y: u.y * baseR * 1.32,
      z: Math.sin(ang) * taper * baseR * 1.1,
    };
  }
  const u = fibonacciSphereUnit(i, total);
  const taper = shape === 'egg' ? (1 + 0.24 * u.y) : 1;
  return { x: u.x * rx * taper, y: u.y * ry, z: u.z * rz * taper };
}

function tiltRingPoint(x: number, y: number, z: number, tiltX: number, tiltZ: number): Pt3D {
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

export function computePlanetarySystem(
  model: GraphModel,
  communities: Map<string, number>,
  config: PlanetarySystemConfig,
): {
  positions3D: Record<string, Pt3D>;
  positions2D: Record<string, { x: number; y: number }>;
  meta: PlanetarySystemVisualMeta;
} {
  const positions3D: Record<string, Pt3D> = {};
  const positions2D: Record<string, { x: number; y: number }> = {};
  const nodePlanetMap = new Map<string, string>();
  const planets = config.planets.length > 0 ? config.planets : [makeDefaultPlanet()];
  const planetById = new Map<string, PlanetDef>(planets.map((p) => [p.id, p]));

  // Group nodes by planet
  const buckets = new Map<string, GNode[]>();
  for (const p of planets) buckets.set(p.id, []);

  for (let i = 0; i < model.nodes.length; i++) {
    const node = model.nodes[i];
    const assign = config.assignments[node.id];
    if (assign?.zone === 'free') continue;
    // If this node IS a planet's chosen core, bind it to that planet
    const coreOf = planets.find((p) => p.coreNodeId === node.id);
    if (coreOf) {
      buckets.get(coreOf.id)!.push(node);
      nodePlanetMap.set(node.id, coreOf.id);
      continue;
    }
    let targetPid = assign && planetById.has(assign.planetId) ? assign.planetId : null;
    if (!targetPid) {
      if (planets.length === 1) {
        targetPid = planets[0].id;
      } else {
        const comm = communities.get(node.id) ?? i;
        targetPid = planets[Math.abs(comm) % planets.length].id;
      }
    }
    buckets.get(targetPid)!.push(node);
    nodePlanetMap.set(node.id, targetPid);
  }

  const planetMetas: SinglePlanetVisualMeta[] = [];

  for (let pi = 0; pi < planets.length; pi++) {
    const p = planets[pi];
    const members = buckets.get(p.id) || [];
    const orbitR = p.orbitDistance > 0
      ? p.orbitDistance
      : pi === 0
        ? 0
        : 460 + (pi - 1) * 320;
    const angle = pi === 0 && p.orbitDistance === 0 ? 0 : (p.orbitAngle || (pi / Math.max(1, planets.length)) * Math.PI * 2);
    const center: Pt3D = {
      x: Math.cos(angle) * orbitR,
      y: 0,
      z: Math.sin(angle) * orbitR,
    };

    const coreNodes: GNode[] = [];
    const surfaceNodes: GNode[] = [];
    const ringBuckets = new Map<string, GNode[]>();
    for (const r of p.rings) ringBuckets.set(r.id, []);
    const satCount = p.hasSatellites ? Math.max(1, p.satelliteCount) : 0;
    const satBuckets: GNode[][] = Array.from({ length: satCount }, () => []);

    const autoPool: GNode[] = [];
    for (const node of members) {
      const assign = config.assignments[node.id];
      if (p.coreNodeId === node.id || (assign && assign.planetId === p.id && assign.zone === 'core')) {
        coreNodes.push(node);
      } else if (assign && assign.planetId === p.id && assign.zone === 'surface') {
        surfaceNodes.push(node);
      } else if (assign && assign.planetId === p.id && assign.zone === 'ring' && p.rings.length > 0) {
        const rid = assign.ringId && ringBuckets.has(assign.ringId) ? assign.ringId : p.rings[0].id;
        ringBuckets.get(rid)!.push(node);
      } else if (assign && assign.planetId === p.id && assign.zone === 'satellite' && satCount > 0) {
        const si = Math.max(0, Math.min(satCount - 1, assign.satelliteIndex ?? 0));
        satBuckets[si].push(node);
      } else {
        autoPool.push(node);
      }
    }

    // Distribute remaining auto nodes cleanly across rings / satellites / surface
    if (autoPool.length > 0) {
      const sortedAuto = [...autoPool].sort((a, b) => b.degree - a.degree);
      const total = sortedAuto.length;
      if (p.rings.length > 0 && satCount > 0 && total >= 6) {
        const satShare = Math.max(satCount, Math.floor(total * 0.24));
        const ringShare = Math.max(p.rings.length, Math.floor(total * 0.28));
        const surfEnd = Math.max(1, total - satShare - ringShare);
        for (let i = 0; i < total; i++) {
          if (i < surfEnd) surfaceNodes.push(sortedAuto[i]);
          else if (i < surfEnd + ringShare) {
            const r = p.rings[(i - surfEnd) % p.rings.length];
            ringBuckets.get(r.id)!.push(sortedAuto[i]);
          } else {
            satBuckets[(i - surfEnd - ringShare) % satCount].push(sortedAuto[i]);
          }
        }
      } else if (p.rings.length > 0 && total >= 4) {
        const ringShare = Math.max(p.rings.length, Math.floor(total * 0.34));
        const surfEnd = Math.max(1, total - ringShare);
        for (let i = 0; i < total; i++) {
          if (i < surfEnd) surfaceNodes.push(sortedAuto[i]);
          else ringBuckets.get(p.rings[(i - surfEnd) % p.rings.length].id)!.push(sortedAuto[i]);
        }
      } else if (satCount > 0 && total >= 4) {
        const satShare = Math.max(satCount, Math.floor(total * 0.32));
        const surfEnd = Math.max(1, total - satShare);
        for (let i = 0; i < total; i++) {
          if (i < surfEnd) surfaceNodes.push(sortedAuto[i]);
          else satBuckets[(i - surfEnd) % satCount].push(sortedAuto[i]);
        }
      } else {
        surfaceNodes.push(...sortedAuto);
      }
    }

    const baseR = p.radius > 0
      ? p.radius
      : Math.max(135, Math.min(460, 90 + Math.sqrt(Math.max(1, surfaceNodes.length + coreNodes.length)) * 34));
    const { rx, ry, rz, twinOffset } = shapeRadii(p.shape, baseR);

    // Core nodes at exact planet center (with tiny spiral if multiple)
    coreNodes.forEach((n, ci) => {
      const cr = coreNodes.length === 1 ? 0 : Math.min(baseR * 0.28, 18 + Math.sqrt(ci) * 14);
      const ca = ci * GOLDEN_ANGLE;
      const pt = { x: center.x + Math.cos(ca) * cr, y: center.y, z: center.z + Math.sin(ca) * cr };
      positions3D[n.id] = pt;
      positions2D[n.id] = { x: pt.x, y: pt.z };
    });

    // Surface nodes
    surfaceNodes.forEach((n, i) => {
      const layerScale = p.surfaceMode === 'layered'
        ? (0.58 + (i % 3) * 0.21)
        : 1;
      const local = placeOnShape(p.shape, rx * layerScale, ry * layerScale, rz * layerScale, baseR * layerScale, i, surfaceNodes.length, twinOffset);
      const pt = { x: center.x + local.x, y: center.y + local.y, z: center.z + local.z };
      positions3D[n.id] = pt;
      // Clean concentric 2D disk projection
      if (surfaceNodes.length === 1 && coreNodes.length === 0) {
        positions2D[n.id] = { x: center.x, y: center.z };
      } else {
        const coreSafeR = coreNodes.length > 0 ? Math.max(58, baseR * 0.34) : 26;
        const t = (i + 0.6) / Math.max(1, surfaceNodes.length);
        const r2 = coreSafeR + (Math.max(coreSafeR + 30, baseR * 0.92) - coreSafeR) * Math.sqrt(t);
        const a2 = i * GOLDEN_ANGLE;
        positions2D[n.id] = { x: center.x + Math.cos(a2) * r2, y: center.z + Math.sin(a2) * r2 };
      }
    });

    // Unlimited rings!
    const ringMetas: PlanetRingVisualMeta[] = [];
    let maxRingOuter = Math.max(rx, ry, rz) + (twinOffset || 0);
    for (let ri = 0; ri < p.rings.length; ri++) {
      const ring = p.rings[ri];
      const rMid = baseR * ring.radiusMultiplier;
      const halfW = Math.max(10, baseR * ring.width * 0.5);
      const inner = rMid - halfW;
      const outer = rMid + halfW;
      if (outer > maxRingOuter) maxRingOuter = outer;
      ringMetas.push({
        id: ring.id,
        name: ring.name,
        inner,
        outer,
        tiltX: ring.tiltX,
        tiltZ: ring.tiltZ,
      });
      const rNodes = ringBuckets.get(ring.id) || [];
      rNodes.forEach((n, i) => {
        const a = (i / Math.max(1, rNodes.length)) * Math.PI * 2;
        const rr = rMid + (((i % 3) - 1) * halfW * 0.55);
        const rawX = Math.cos(a) * rr;
        const rawZ = Math.sin(a) * rr;
        const tilted = tiltRingPoint(rawX, 0, rawZ, ring.tiltX, ring.tiltZ);
        positions3D[n.id] = { x: center.x + tilted.x, y: center.y + tilted.y, z: center.z + tilted.z };
        positions2D[n.id] = { x: center.x + Math.cos(a) * rr, y: center.z + Math.sin(a) * rr };
      });
    }

    // Satellites
    const satMetas: PlanetSatelliteVisualMeta[] = [];
    let maxBoundRadius = maxRingOuter;
    const satOrbitStart = maxRingOuter + Math.max(105, baseR * 0.55);
    for (let si = 0; si < satCount; si++) {
      const bucket = satBuckets[si];
      const sOrbitR = satOrbitStart + si * Math.max(92, baseR * 0.44);
      const az = (si / Math.max(1, satCount)) * Math.PI * 2 + 0.45;
      const inc = (si % 2 === 0 ? 1 : -1) * (0.22 + (si % 3) * 0.14);
      const lx = Math.cos(az) * sOrbitR;
      const lzBase = Math.sin(az) * sOrbitR;
      const ly = -lzBase * Math.sin(inc);
      const lz = lzBase * Math.cos(inc);
      const moonR = Math.max(30, Math.min(92, 22 + Math.sqrt(bucket.length) * 18));
      const moonCenter: Pt3D = { x: center.x + lx, y: center.y + ly, z: center.z + lz };
      if (sOrbitR + moonR > maxBoundRadius) maxBoundRadius = sOrbitR + moonR;
      satMetas.push({
        index: si,
        center: moonCenter,
        radius: moonR,
        orbitRadius: sOrbitR,
        inclination: inc,
        azimuth: az,
        nodeCount: bucket.length,
      });
      bucket.forEach((n, i) => {
        if (bucket.length === 1) {
          positions3D[n.id] = { ...moonCenter };
          positions2D[n.id] = { x: moonCenter.x, y: moonCenter.z };
        } else {
          const u = fibonacciSphereUnit(i, bucket.length);
          positions3D[n.id] = { x: moonCenter.x + u.x * moonR, y: moonCenter.y + u.y * moonR, z: moonCenter.z + u.z * moonR };
          const a2 = i * GOLDEN_ANGLE;
          const r2 = moonR * Math.sqrt((i + 0.5) / bucket.length);
          positions2D[n.id] = { x: moonCenter.x + Math.cos(a2) * r2, y: moonCenter.z + Math.sin(a2) * r2 };
        }
      });
    }

    planetMetas.push({
      id: p.id,
      name: p.name,
      center,
      shape: p.shape,
      baseRadius: baseR,
      rx,
      ry,
      rz,
      twinOffset,
      showAtmosphere: p.showAtmosphere,
      rings: ringMetas,
      satellites: satMetas,
      maxBoundRadius: maxBoundRadius * 1.18 + 38,
    });
  }

  return {
    positions3D,
    positions2D,
    meta: {
      planets: planetMetas,
      nodePlanetMap,
    },
  };
}

/**
 * Returns true if the dragged node has moved outside its planet system's outer boundary.
 */
export function isNodeOutsidePlanetBounds(
  nodeId: string,
  pt: { x: number; y: number; z?: number },
  meta: PlanetarySystemVisualMeta | null,
  is3D: boolean,
): boolean {
  if (!meta || meta.planets.length === 0) return false;
  const pid = meta.nodePlanetMap.get(nodeId);
  const planet = pid ? meta.planets.find((p) => p.id === pid) : meta.planets[0];
  if (!planet) return false;
  if (is3D) {
    const dist = Math.hypot(
      pt.x - planet.center.x,
      pt.y - planet.center.y,
      (pt.z ?? 0) - planet.center.z,
    );
    return dist > planet.maxBoundRadius;
  }
  const dist2D = Math.hypot(pt.x - planet.center.x, pt.y - planet.center.z);
  return dist2D > planet.maxBoundRadius;
}
