import type { LayoutKind } from './graph';
import {
  LAYOUTS_3D,
  sanitizeCamera3D,
  sanitizePlanetConfig,
  type Camera3D,
  type Layout3DKind,
  type PlanetConfig,
  type Pt3D,
} from './graph3d.ts';

import {
  sanitizePlanetarySystem,
  type PlanetarySystemConfig,
} from './planetaryLayout.ts';

export const VIEW_SCHEMA_VERSION = 3;

export type ViewMode = 'global' | 'local';
export type ViewDir = 'both' | 'in' | 'out';
export type NodeShape = 'circle' | 'square' | 'diamond' | 'hexagon' | 'triangle' | 'star';

export interface SavedViewState {
  version: number;
  name: string;
  camera: { x: number; y: number; k: number };
  filters?: Record<string, unknown>;
  mode?: ViewMode;
  localCenter?: string | null;
  depth?: number;
  dir?: ViewDir;
  showMinimap?: boolean;
  miniOffset?: { rx: number; ry: number };
  layout?: LayoutKind;
  customSubLayout?: LayoutKind;
  nodeShape?: NodeShape;
  shapeById?: Record<string, NodeShape>;
  positions?: Record<string, { x: number; y: number }>;
  customPositions?: Record<string, { x: number; y: number }>;
  camera3D?: Camera3D;
  layout3D?: Layout3DKind;
  customSubLayout3D?: Layout3DKind;
  invertDrag3D?: boolean;
  planetConfig?: PlanetConfig;
  planetarySystem?: PlanetarySystemConfig;
  positions3D?: Record<string, Pt3D>;
  customPositions3D?: Record<string, Pt3D>;
  userMoved3D?: Record<string, Pt3D>;
}

const LAYOUTS: LayoutKind[] = ['custom', 'planet', 'clustered', 'force', 'radial', 'hierarchical'];
const DIRS: ViewDir[] = ['both', 'in', 'out'];
const SHAPES: NodeShape[] = ['circle', 'square', 'diamond', 'hexagon', 'triangle', 'star'];

function finite(n: unknown): n is number {
  return typeof n === 'number' && isFinite(n);
}

function sanitizePos3DMap(raw: unknown, validNodeIds?: Set<string>): Record<string, Pt3D> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, Pt3D> = {};
  for (const [id, p] of Object.entries(raw as Record<string, unknown>)) {
    if (validNodeIds && !validNodeIds.has(id)) continue;
    const pt = p as Record<string, unknown>;
    if (pt && finite(pt.x) && finite(pt.y) && finite(pt.z)) {
      out[id] = { x: pt.x, y: pt.y, z: pt.z };
    }
  }
  return out;
}

export function sanitizeCamera(c: unknown): { x: number; y: number; k: number } | null {
  if (!c || typeof c !== 'object') return null;
  const o = c as Record<string, unknown>;
  if (!finite(o.x) || !finite(o.y) || !finite(o.k)) return null;
  const k = Math.min(10, Math.max(0.01, o.k));
  return { x: o.x, y: o.y, k };
}

export function sanitizeView(raw: unknown, validNodeIds?: Set<string>): SavedViewState | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const name = typeof o.name === 'string' && o.name.trim() ? o.name.trim().slice(0, 80) : 'Вид';
  const camera = sanitizeCamera(o.camera) || { x: 0, y: 0, k: 1 };
  const mode: ViewMode = o.mode === 'local' ? 'local' : 'global';
  const layout = LAYOUTS.includes(o.layout as LayoutKind) ? (o.layout as LayoutKind) : 'custom';
  const customSubLayout = LAYOUTS.includes(o.customSubLayout as LayoutKind) ? (o.customSubLayout as LayoutKind) : undefined;
  const nodeShape = SHAPES.includes(o.nodeShape as NodeShape) ? (o.nodeShape as NodeShape) : 'circle';
  const dir = DIRS.includes(o.dir as ViewDir) ? (o.dir as ViewDir) : 'both';
  const depth = finite(o.depth) ? Math.min(4, Math.max(1, Math.round(o.depth))) : 2;
  const localCenter = typeof o.localCenter === 'string' && (!validNodeIds || validNodeIds.has(o.localCenter)) ? o.localCenter : null;
  const showMinimap = typeof o.showMinimap === 'boolean' ? o.showMinimap : false;
  let miniOffset: { rx: number; ry: number } | undefined;
  if (o.miniOffset && typeof o.miniOffset === 'object') {
    const mo = o.miniOffset as Record<string, unknown>;
    if (finite(mo.rx) && finite(mo.ry)) miniOffset = { rx: Math.min(400, Math.max(8, mo.rx)), ry: Math.min(400, Math.max(8, mo.ry)) };
  }
  let positions: Record<string, { x: number; y: number }> | undefined;
  if (o.positions && typeof o.positions === 'object') {
    positions = {};
    for (const [id, p] of Object.entries(o.positions as Record<string, unknown>)) {
      if (validNodeIds && !validNodeIds.has(id)) continue;
      const pt = p as Record<string, unknown>;
      if (pt && finite(pt.x) && finite(pt.y)) positions[id] = { x: pt.x, y: pt.y };
    }
  }
  let customPositions: Record<string, { x: number; y: number }> | undefined;
  if (o.customPositions && typeof o.customPositions === 'object') {
    customPositions = {};
    for (const [id, p] of Object.entries(o.customPositions as Record<string, unknown>)) {
      if (validNodeIds && !validNodeIds.has(id)) continue;
      const pt = p as Record<string, unknown>;
      if (pt && finite(pt.x) && finite(pt.y)) customPositions[id] = { x: pt.x, y: pt.y };
    }
  }
  const filters = o.filters && typeof o.filters === 'object' ? (o.filters as Record<string, unknown>) : undefined;
  let shapeById: Record<string, NodeShape> | undefined;
  if (o.shapeById && typeof o.shapeById === 'object') {
    shapeById = {};
    for (const [id, sh] of Object.entries(o.shapeById as Record<string, unknown>)) {
      if (validNodeIds && !validNodeIds.has(id)) continue;
      if (SHAPES.includes(sh as NodeShape)) shapeById[id] = sh as NodeShape;
    }
  }
  const camera3D = sanitizeCamera3D(o.camera3D) ?? undefined;
  const layout3D = LAYOUTS_3D.includes(o.layout3D as Layout3DKind) ? (o.layout3D as Layout3DKind) : undefined;
  const customSubLayout3D = LAYOUTS_3D.includes(o.customSubLayout3D as Layout3DKind) ? (o.customSubLayout3D as Layout3DKind) : undefined;
  const invertDrag3D = typeof o.invertDrag3D === 'boolean' ? o.invertDrag3D : false;
  const planetConfig = o.planetConfig && typeof o.planetConfig === 'object' ? sanitizePlanetConfig(o.planetConfig) : undefined;
  const planetarySystem = o.planetarySystem && typeof o.planetarySystem === 'object' ? sanitizePlanetarySystem(o.planetarySystem) : undefined;
  const positions3D = sanitizePos3DMap(o.positions3D, validNodeIds);
  const customPositions3D = sanitizePos3DMap(o.customPositions3D, validNodeIds);
  const userMoved3D = sanitizePos3DMap(o.userMoved3D, validNodeIds);
  const version = finite(o.version) ? Math.max(1, Math.round(o.version)) : 1;
  void version;
  return {
    version: VIEW_SCHEMA_VERSION,
    name,
    camera,
    filters,
    mode,
    localCenter,
    depth,
    dir,
    showMinimap,
    miniOffset,
    layout,
    customSubLayout,
    nodeShape,
    shapeById,
    positions,
    customPositions,
    camera3D,
    layout3D,
    customSubLayout3D,
    invertDrag3D,
    planetConfig,
    planetarySystem,
    positions3D,
    customPositions3D,
    userMoved3D,
  };
}

export function serializeView(v: SavedViewState): SavedViewState {
  return { ...v, version: VIEW_SCHEMA_VERSION };
}
