import { useCallback, useDeferredValue, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { PointerEvent as RPointerEvent } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { save } from '@tauri-apps/plugin-dialog';
import {
  Search, ZoomIn, ZoomOut, Maximize, Map as MapIcon, X,
  ExternalLink, Link2, Crosshair, Filter, RotateCcw, MousePointerClick,
  Download, Bookmark, GitBranch, Trash2, Expand, Shrink, LocateFixed, FilePlus2, Unlink, Copy, Upload,
  Eye, EyeOff, ImageDown, Pin, PinOff, Box, Globe2, Orbit, Plus, Command, FileJson, Hand,
} from 'lucide-react';
import { useStore } from '../../store/useStore';
import { HelpTip } from '../HelpTip';
import { CrystalTabRail } from '../CrystalTabRail';
import type { Node } from '../../types';
import { buildGraph, localGraph, localDepths, neighbors, detectCommunities, shortestPath, analyze, computeLayout, computeLayoutWithMeta, computeGraphStructure, degreeStats, betweennessAdaptive, harmonicCloseness, commonNeighbors, normalizeTitle, diagnose } from '../../utils/graph';
import type { GNode, GEdge, GraphModel, LayoutKind, GraphLayoutMeta, NodeStructuralRole } from '../../utils/graph';
import { getAllProjectLabels, getLabelColorHex } from '../../utils/customLabels';
import { stepForceSimulation } from '../../utils/quadtree';
import { SpatialHashGrid } from '../../utils/graphSpatial';
import { createGraphPhysicsWorker, createNativeRustGraphPhysics } from '../../utils/graphWorker';
import type { GraphPhysicsHandle } from '../../utils/graphWorker';
import { rustBridge } from '../../core/RustBridge';
import {
  computeLayout3D,
  computePlanetLayout3D,
  DEFAULT_CAMERA_3D,
  DEFAULT_PLANET_CONFIG,
  sanitizeCamera3D,
  sanitizePlanetConfig,
  stepForce3D,
  unprojectDelta3D,
  type Camera3D,
  type Layout3DKind,
  type PlanetConfig,
  type PlanetShape,
  type PlanetVisualMeta,
  type Pt3D,
} from '../../utils/graph3d';
import {
  createProjected3DBuffer,
  hitTest3DBuffer,
  paintGraph3DCanvas,
  type Projected3DBuffer,
} from '../../utils/graph3dRenderer';
import {
  PLANET_PRESETS,
  buildPlanetPreset,
  computePlanetarySystem,
  createDefaultPlanetarySystem,
  isNodeOutsidePlanetBounds,
  makeDefaultPlanet,
  makeRingDef,
  sanitizePlanetarySystem,
  type NodePlanetAssignment,
  type NodePlanetZone,
  type PlanetDef,
  type PlanetPresetId,
  type PlanetarySystemConfig,
  type PlanetarySystemVisualMeta,
} from '../../utils/planetaryLayout';
import { statusMeta, displayTitleStr, nodeOwnWordCount } from '../../utils/nodes';
import { sanitizeView, serializeView, VIEW_SCHEMA_VERSION } from '../../utils/savedViews';
import { buildSearchIndex, searchIndex, updateSearchIndex } from '../../utils/search';
import type { SearchIndex } from '../../utils/search';
import { parseImport } from '../../utils/importGraph';
import { t } from '../../i18n';
import { showPrompt } from '../../utils/dialog';
import type { ImportData, ImportPlan } from '../../utils/importGraph';
import type { NodeShape, SavedViewState } from '../../utils/savedViews';

type Pt = { x: number; y: number };
type ColorBy = 'folder' | 'status' | 'type' | 'label' | 'community';
type Dir = 'both' | 'in' | 'out';
type RenderMode = 'auto' | 'canvas' | 'svg';

function traceCanvasShape(ctx: CanvasRenderingContext2D, shape: NodeShape, x: number, y: number, r: number) {
  ctx.beginPath();
  if (shape === 'square') {
    ctx.roundRect(x - r, y - r, r * 2, r * 2, 2);
  } else if (shape === 'diamond') {
    const s = r * 1.25;
    ctx.moveTo(x, y - s);
    ctx.lineTo(x + s, y);
    ctx.lineTo(x, y + s);
    ctx.lineTo(x - s, y);
    ctx.closePath();
  } else if (shape === 'hexagon') {
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const px = x + Math.cos(a) * r * 1.15;
      const py = y + Math.sin(a) * r * 1.15;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (shape === 'triangle') {
    ctx.moveTo(x, y - r * 1.3);
    ctx.lineTo(x + r * 1.2, y + r);
    ctx.lineTo(x - r * 1.2, y + r);
    ctx.closePath();
  } else if (shape === 'star') {
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI / 5) * i - Math.PI / 2;
      const rr = i % 2 === 0 ? r * 1.35 : r * 0.55;
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else {
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
}

function shapeEl(shape: NodeShape, r: number, color: string, ghost: boolean) {
  const stroke = ghost ? '#64748b' : 'rgba(255,255,255,0.85)';
  const dash = ghost ? '3 2' : undefined;
  switch (shape) {
    case 'square': return <rect x={-r} y={-r} width={r * 2} height={r * 2} rx={2} fill={color} stroke={stroke} strokeWidth={1.5} strokeDasharray={dash} opacity={ghost ? 0.55 : 1} />;
    case 'diamond': return <polygon points={`0,${-r * 1.25} ${r * 1.25},0 0,${r * 1.25} ${-r * 1.25},0`} fill={color} stroke={stroke} strokeWidth={1.5} strokeDasharray={dash} opacity={ghost ? 0.55 : 1} />;
    case 'hexagon': { const p = Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 3 * i - Math.PI / 6; return `${Math.cos(a) * r * 1.15},${Math.sin(a) * r * 1.15}`; }).join(' '); return <polygon points={p} fill={color} stroke={stroke} strokeWidth={1.5} strokeDasharray={dash} opacity={ghost ? 0.55 : 1} />; }
    case 'triangle': return <polygon points={`0,${-r * 1.3} ${r * 1.2},${r} ${-r * 1.2},${r}`} fill={color} stroke={stroke} strokeWidth={1.5} strokeDasharray={dash} opacity={ghost ? 0.55 : 1} />;
    case 'star': { const p = Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 5 * i - Math.PI / 2; const rr = i % 2 === 0 ? r * 1.35 : r * 0.55; return `${Math.cos(a) * rr},${Math.sin(a) * rr}`; }).join(' '); return <polygon points={p} fill={color} stroke={stroke} strokeWidth={1.5} strokeDasharray={dash} opacity={ghost ? 0.55 : 1} />; }
    default: return <circle r={r} fill={color} stroke={stroke} strokeWidth={1.5} strokeDasharray={dash} opacity={ghost ? 0.55 : 1} />;
  }
}

function shapeOutlineEl(
  shape: NodeShape,
  r: number,
  stroke: string,
  strokeWidth: number,
  opacity = 0.85,
  strokeDasharray?: string,
) {
  switch (shape) {
    case 'square':
      return <rect x={-r} y={-r} width={r * 2} height={r * 2} rx={3} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeDasharray={strokeDasharray} opacity={opacity} />;
    case 'diamond':
      return <polygon points={`0,${-r * 1.25} ${r * 1.25},0 0,${r * 1.25} ${-r * 1.25},0`} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" strokeDasharray={strokeDasharray} opacity={opacity} />;
    case 'hexagon': {
      const p = Array.from({ length: 6 }, (_, i) => {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        return `${Math.cos(a) * r * 1.15},${Math.sin(a) * r * 1.15}`;
      }).join(' ');
      return <polygon points={p} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" strokeDasharray={strokeDasharray} opacity={opacity} />;
    }
    case 'triangle':
      return <polygon points={`0,${-r * 1.3} ${r * 1.2},${r} ${-r * 1.2},${r}`} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" strokeDasharray={strokeDasharray} opacity={opacity} />;
    case 'star': {
      const p = Array.from({ length: 10 }, (_, i) => {
        const a = (Math.PI / 5) * i - Math.PI / 2;
        const rr = i % 2 === 0 ? r * 1.35 : r * 0.55;
        return `${Math.cos(a) * rr},${Math.sin(a) * rr}`;
      }).join(' ');
      return <polygon points={p} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" strokeDasharray={strokeDasharray} opacity={opacity} />;
    }
    default:
      return <circle r={r} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeDasharray={strokeDasharray} opacity={opacity} />;
  }
}

const PALETTE = ['#d97706', '#2563eb', '#059669', '#dc2626', '#7c3aed', '#db2777', '#0891b2', '#ca8a04', '#4f46e5', '#0d9488'];
const TYPE_COLORS: Record<string, string> = {
  prose: '#2563eb', poem: '#7c3aed', prosePoem: '#a855f7', screenplay: '#dc2626',
  stage: '#b45309', comic: '#db2777', game: '#059669', podcast: '#0891b2',
  essay: '#ca8a04', letter: '#4f46e5', markdown: '#64748b',
};
const TYPE_LABELS: Record<string, string> = {
  prose: 'Проза', poem: 'Поэзия', prosePoem: 'Стихи в прозе', screenplay: 'Сценарий',
  stage: 'Пьеса', comic: 'Комикс', game: 'Игра', podcast: 'Подкаст',
  essay: 'Эссе', letter: 'Письмо', markdown: 'Markdown',
};

function hashColor(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return PALETTE[Math.abs(h) % PALETTE.length];
}

interface GraphColorGroup {
  id: string;
  query: string;
  color: string;
}

function matchesColorGroup(n: GNode, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return false;
  if (q.startsWith('tag:') || q.startsWith('#')) {
    const tq = q.replace(/^(tag:|#)/, '').trim();
    return Boolean(tq && n.tags.some((tg) => tg.toLowerCase().includes(tq)));
  }
  if (q.startsWith('path:')) {
    const pq = q.slice(5).trim();
    return Boolean(pq && (n.folder || '').toLowerCase().includes(pq));
  }
  if (q.startsWith('ext:')) {
    const eq = q.slice(4).trim().replace(/^\./, '');
    return Boolean(eq && n.title.toLowerCase().endsWith(`.${eq}`));
  }
  if (q.startsWith('status:')) {
    const sq = q.slice(7).trim();
    return Boolean(sq && (n.status || '').toLowerCase() === sq);
  }
  return (
    n.title.toLowerCase().includes(q) ||
    (n.folder || '').toLowerCase().includes(q) ||
    n.tags.some((tg) => tg.toLowerCase().includes(q))
  );
}

function colorOf(n: GNode, by: ColorBy, community?: number, groups?: GraphColorGroup[]): string {
  if (groups && groups.length > 0 && n.kind === 'doc') {
    for (let i = 0; i < groups.length; i++) {
      if (matchesColorGroup(n, groups[i].query)) return groups[i].color;
    }
  }
  if (n.kind === 'tag') return '#0d9488';
  if (n.kind === 'ghost') return '#94a3b8';
  if (n.kind === 'folder') return hashColor(n.title || 'root');
  if (by === 'status') return statusHex(n.status);
  if (by === 'type') return TYPE_COLORS[n.docType || 'prose'] || '#64748b';
  if (by === 'label') return labelHex(n.label);
  if (by === 'community' && community !== undefined) return PALETTE[community % PALETTE.length];
  return hashColor(n.folder || 'root');
}

function statusHex(s?: string): string {
  switch (s) {
    case 'plan': return '#3b82f6';
    case 'draft': return '#eab308';
    case 'revision': return '#f97316';
    case 'done': return '#22c55e';
    default: return '#9ca3af';
  }
}

function labelHex(l?: string): string {
  return getLabelColorHex(l, useStore.getState().currentProject?.customLabels) ?? '#94a3b8';
}

function radiusOf(n: GNode, sizeByDegree: boolean): number {
  if (n.kind === 'tag') return 5;
  if (n.kind === 'ghost') return 5;
  if (n.kind === 'folder') return 15 + Math.min(10, Math.sqrt(n.degree) * 2.2);
  const base = 7;
  if (!sizeByDegree) return base;
  return base + Math.min(10, Math.sqrt(n.degree) * 2.4);
}

interface Filters {
  query: string;
  tags: string[];
  folders: string[];
  types: string[];
  statuses: string[];
  showIsolated: boolean;
  showLabels: boolean;
  sizeByDegree: boolean;
  colorBy: ColorBy;
  showTags: boolean;
  showGhosts: boolean;
  showFolders: boolean;
  showArrows: boolean;
  straightEdges: boolean;
}

const DEFAULT_FILTERS: Filters = {
  query: '', tags: [], folders: [], types: [], statuses: [],
  showIsolated: true, showLabels: true, sizeByDegree: true,
  colorBy: 'folder', showTags: true, showGhosts: true,
  showFolders: true, showArrows: false, straightEdges: false,
};

export function GraphView() {
  const currentProject = useStore((s) => s.currentProject);
  const currentNode = useStore((s) => s.currentNode);
  const selectNode = useStore((s) => s.selectNode);
  const setView = useStore((s) => s.setView);
  const updateNode = useStore((s) => s.updateNode);
  const addChild = useStore((s) => s.addChild);
  const addChildren = useStore((s) => s.addChildren);
  const deleteNode = useStore((s) => s.deleteNode);
  const updateProject = useStore((s) => s.updateProject);
  const reduceMotion = useStore((s) => s.reduceMotion);
  const saveProject = useStore((s) => s.saveProject);
  const cpuLimit = useStore((s) => s.cpuLimit);
  const ramLimit = useStore((s) => s.ramLimit);
  const theme = useStore((s) => s.theme);
  const lang = useStore((s) => s.language);
  const projectId = currentProject?.id;
  const storeKey = `ketharune.graph2.${projectId || 'none'}`;
  const store3DKey = `ketharune.graph3d.${projectId || 'none'}`;

  // Graph ALWAYS starts in 2D mode; only the user manually switches to 3D mode!
  const [dimMode, setDimMode] = useState<'2d' | '3d'>('2d');
  const dimModeRef = useRef<'2d' | '3d'>('2d');
  useEffect(() => { dimModeRef.current = dimMode; }, [dimMode]);
  const [layout3D, setLayout3D] = useState<Layout3DKind>('custom3d');
  const [customSubLayout3D, setCustomSubLayout3D] = useState<Layout3DKind>('clusters3d');
  const [invertDrag3D, setInvertDrag3D] = useState(false);
  const invertDrag3DRef = useRef(false);
  useEffect(() => { invertDrag3DRef.current = invertDrag3D; }, [invertDrag3D]);
  const [planetConfig, setPlanetConfig] = useState<PlanetConfig>(() => ({ ...DEFAULT_PLANET_CONFIG }));
  const [planetarySystem, setPlanetarySystem] = useState<PlanetarySystemConfig>(() => createDefaultPlanetarySystem());
  const planetarySystemRef = useRef<PlanetarySystemConfig>(planetarySystem);
  useEffect(() => { planetarySystemRef.current = planetarySystem; }, [planetarySystem]);
  const planetaryMetaRef = useRef<PlanetarySystemVisualMeta | null>(null);
  const userModified2DRef = useRef<Set<string>>(new Set());
  const [userModified2DCount, setUserModified2DCount] = useState(0);
  const persist3DTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const needsAutoFitRef = useRef(false);
  const [camera3D, setCamera3D] = useState<Camera3D>(() => ({ ...DEFAULT_CAMERA_3D }));
  const [running3D, setRunning3D] = useState(false);
  const [userMoved3DCount, setUserMoved3DCount] = useState(0);
  const camera3DRef = useRef<Camera3D>({ ...DEFAULT_CAMERA_3D });
  const pos3DRef = useRef<Record<string, Pt3D>>({});
  const userMoved3DRef = useRef<Record<string, Pt3D>>({});
  const customPositions3DRef = useRef<Record<string, Pt3D>>({});
  const planetMetaRef = useRef<PlanetVisualMeta | null>(null);
  const proj3DBufRef = useRef<Projected3DBuffer>(createProjected3DBuffer());
  const drag3DRef = useRef<{ id: string; sx: number; sy: number; ox: number; oy: number; oz: number; scale: number; groupOrigins: Record<string, Pt3D> } | null>(null);
  const orbit3DRef = useRef<{ mode: 'orbit' | 'pan'; sx: number; sy: number; yaw: number; pitch: number; panX: number; panY: number; moved: boolean } | null>(null);
  const alpha3DRef = useRef(1);
  const cam3DRaf = useRef(0);
  const anim3DRaf = useRef(0);
  const cam3DSyncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasSavedCam3DRef = useRef(false);

  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const colorGroupsKey = `ketharune.graphGroups.${currentProject?.id || 'none'}`;
  const [colorGroups, setColorGroups] = useState<GraphColorGroup[]>(() => {
    try {
      const raw = localStorage.getItem(`ketharune.graphGroups.${currentProject?.id || 'none'}`);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter((g) => g && typeof g.id === 'string' && typeof g.query === 'string' && typeof g.color === 'string') : [];
    } catch {
      return [];
    }
  });
  const colorGroupsRef = useRef<GraphColorGroup[]>(colorGroups);
  colorGroupsRef.current = colorGroups;
  useEffect(() => {
    try {
      const raw = localStorage.getItem(colorGroupsKey);
      const arr = raw ? JSON.parse(raw) : [];
      setColorGroups(Array.isArray(arr) ? arr.filter((g) => g && typeof g.id === 'string' && typeof g.query === 'string' && typeof g.color === 'string') : []);
    } catch {
      setColorGroups([]);
    }
  }, [colorGroupsKey]);
  const updateColorGroups = useCallback((next: GraphColorGroup[]) => {
    setColorGroups(next);
    colorGroupsRef.current = next;
    try { localStorage.setItem(colorGroupsKey, JSON.stringify(next)); } catch { /* ignore */ }
    requestAnimationFrame(() => {
      drawCanvasRef.current();
      drawMinimapRef.current();
    });
  }, [colorGroupsKey]);
  const deferredQuery = useDeferredValue(filters.query);
  const [mode, setMode] = useState<'global' | 'local'>('global');
  const [localCenter, setLocalCenter] = useState<string | null>(null);
  const [depth, setDepth] = useState(2);
  const [dir, setDir] = useState<Dir>('both');
  const [selected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [camera, setCamera] = useState({ x: 0, y: 0, k: 1 });
  const [running, setRunning] = useState(false);
  const [simGeneration, setSimGeneration] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [nodeShape, setNodeShape] = useState<NodeShape>('circle');
  const [shapeById, setShapeById] = useState<Record<string, NodeShape>>({});
  const [showMinimap, setShowMinimap] = useState(false);
  const [miniOffset, setMiniOffset] = useState({ rx: 12, ry: 12 });
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const [canvasMenu, setCanvasMenu] = useState<{ x: number; y: number; wx: number; wy: number } | null>(null);
  const marqueeRef = useRef<{ sx: number; sy: number; cx: number; cy: number } | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [physics, setPhysics] = useState({ repulsion: 9000, link: 90, linkStrength: 0.35, gravity: 0.03 });
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [pathMode, setPathMode] = useState(false);
  const [pathStart, setPathStart] = useState<string | null>(null);
  const [pathEnd, setPathEnd] = useState<string | null>(null);
  const [zoomText, setZoomText] = useState('100');
  const [dimOthers, setDimOthers] = useState(true);
  const [layout, setLayout] = useState<LayoutKind>('custom');
  const [customSubLayout, setCustomSubLayout] = useState<LayoutKind>('clustered');
  const [renderMode, setRenderMode] = useState<RenderMode>('auto');
  const [graphLinkMode, setGraphLinkMode] = useState<'vault' | 'full'>(() =>
    currentProject?.graphLinkMode === 'vault' ? 'vault' : 'full',
  );
  const [panTool, setPanTool] = useState(false);
  const spacePanRef = useRef(false);
  const panToolRef = useRef(false);
  useEffect(() => { panToolRef.current = panTool; }, [panTool]);
  const layoutMetaRef = useRef<GraphLayoutMeta | null>(null);
  const rightPanRef = useRef<{ moved: boolean }>({ moved: false });
  const [pinnedNodes, setPinnedNodes] = useState<Set<string>>(() => new Set());
  const pinnedRef = useRef<Set<string>>(pinnedNodes);
  useEffect(() => { pinnedRef.current = pinnedNodes; }, [pinnedNodes]);
  const [rankBy, setRankBy] = useState<'pagerank' | 'degree' | 'betweenness' | 'closeness'>('pagerank');
  const [multi, setMulti] = useState<Set<string>>(new Set());

  useEffect(() => {
    const nextMode: 'vault' | 'full' = currentProject?.graphLinkMode === 'vault' ? 'vault' : 'full';
    setGraphLinkMode(nextMode);
    if (nextMode === 'vault') {
      setFilters((f) => ({ ...f, showFolders: false, showTags: false }));
    }
  }, [projectId, currentProject?.graphLinkMode]);

  const model: GraphModel = useMemo(
    () => buildGraph(currentProject?.binder || [], {
      includeTags: graphLinkMode === 'full',
      includeGhosts: true,
      includeFolders: graphLinkMode === 'full',
      includeNesting: graphLinkMode === 'full',
      cardLinks: currentProject?.cardLinks,
    }),
    [currentProject?.binder, currentProject?.cardLinks, graphLinkMode],
  );

  // Lazy heavy graph analytics: only compute when required for display/layout/settings!
  const needsCommunities = showSettings
    || layout === 'clustered'
    || layout === 'planet'
    || (layout === 'custom' && (customSubLayout === 'clustered' || customSubLayout === 'planet'))
    || filters.colorBy === 'community'
    || dimMode === '3d';
  const communities = useMemo(
    () => (needsCommunities ? detectCommunities(model) : new Map<string, number>()),
    [model, needsCommunities],
  );
  const structureMap = useMemo(
    () => computeGraphStructure(model, selected || localCenter || null, communities.size > 0 ? communities : undefined),
    [model, selected, localCenter, communities],
  );
  const roleLabel = useCallback((role: NodeStructuralRole): string => {
    switch (role) {
      case 'root': return t(lang, 'Корень / Центр');
      case 'hub': return t(lang, 'Хаб');
      case 'bridge': return t(lang, 'Связующий мост');
      case 'branch': return t(lang, 'Ветвь');
      case 'leaf': return t(lang, 'Лист (конец цепи)');
      default: return t(lang, 'Изолированный');
    }
  }, [lang]);
  const roleReason = useCallback((nodeId: string): string => {
    const info = structureMap.get(nodeId);
    if (!info) return '';
    const parentTitle = info.parentId ? model.byId.get(info.parentId)?.title : null;
    switch (info.role) {
      case 'root':
        return t(lang, 'Уровень 0 · центр компонента ({in} вх, {out} исх)', { in: info.inDegree, out: info.outDegree });
      case 'hub':
        return t(lang, 'Уровень {t} · опорный узел ({deg} связей)', { t: info.tier, deg: info.totalDegree });
      case 'bridge':
        return t(lang, 'Уровень {t} · соединяет разные кластеры', { t: info.tier });
      case 'branch':
        return parentTitle
          ? t(lang, 'Уровень {t} · от «{p}» → {c} далее', { t: info.tier, p: parentTitle, c: info.childCount })
          : t(lang, 'Уровень {t} · промежуточное звено', { t: info.tier });
      case 'leaf':
        return parentTitle
          ? t(lang, 'Уровень {t} · конец ветки от «{p}»', { t: info.tier, p: parentTitle })
          : t(lang, 'Уровень {t} · нет исходящих зависимостей', { t: info.tier });
      default:
        return t(lang, 'Нет связей с другими заметками');
    }
  }, [structureMap, model.byId, lang]);
  const analysis = useMemo(
    () => (showSettings ? analyze(model, communities) : { components: [] as string[][], isolated: [] as GNode[], pagerank: new Map<string, number>(), top: [] as GNode[], connectors: [] as GNode[], communitiesCount: 0 }),
    [model, communities, showSettings],
  );
  const diag = useMemo(
    () => (showSettings ? diagnose(model, lang) : { unresolved: 0, duplicateEdges: 0, isolated: 0, duplicateTitles: 0, notes: [] as string[] }),
    [model, lang, showSettings],
  );
  const degree = useMemo(
    () => (showSettings ? degreeStats(model) : new Map<string, { in: number; out: number; total: number }>()),
    [model, showSettings],
  );
  const bc = useMemo(
    () => (showSettings && rankBy === 'betweenness' ? betweennessAdaptive(model) : { scores: new Map<string, number>(), approximate: false }),
    [model, showSettings, rankBy],
  );
  const close = useMemo(
    () => (showSettings && rankBy === 'closeness' ? harmonicCloseness(model) : { scores: new Map<string, number>(), approximate: false }),
    [model, showSettings, rankBy],
  );

  const recommendations = useMemo(() => {
    if (!showSettings || model.nodes.length > 15000) return [];
    const docs = model.nodes.filter((n) => n.kind === 'doc');
    const tagIndex = new Map<string, GNode[]>();
    for (const d of docs) for (const tg of d.tags) { if (!tagIndex.has(tg)) tagIndex.set(tg, []); tagIndex.get(tg)!.push(d); }
    const linked = new Set(model.edges.filter((e) => e.kind === 'link').map((e) => (e.source < e.target ? `${e.source}|${e.target}` : `${e.target}|${e.source}`)));
    const pairCount = new Map<string, { a: GNode; b: GNode; tags: Set<string> }>();
    for (const [tag, arr] of tagIndex) {
      if (arr.length < 2 || arr.length > 12) continue;
      for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) {
        const key = arr[i].id < arr[j].id ? `${arr[i].id}|${arr[j].id}` : `${arr[j].id}|${arr[i].id}`;
        if (linked.has(key)) continue;
        if (!pairCount.has(key)) pairCount.set(key, { a: arr[i], b: arr[j], tags: new Set() });
        pairCount.get(key)!.tags.add(tag);
      }
    }
    return [...pairCount.values()]
      .sort((x, y) => y.tags.size - x.tags.size)
      .slice(0, 6)
      .map((p) => ({ a: p.a, b: p.b, tag: [...p.tags][0], reason: t(lang, 'общие теги: {tags}', { tags: [...p.tags].map((tag) => '#' + tag).join(', ') }) }));
  }, [model, lang, showSettings]);
  const hubs = useMemo(
    () => (showSettings ? [...model.nodes].filter((n) => n.kind === 'doc').sort((a, b) => b.degree - a.degree).slice(0, 8) : []),
    [model, showSettings],
  );

  const path = useMemo(
    () => (pathStart && pathEnd ? shortestPath(model, pathStart, pathEnd) : null),
    [model, pathStart, pathEnd],
  );
  const pathSet = useMemo(() => new Set(path || []), [path]);
  const pathEdgeSet = useMemo(() => {
    const s = new Set<string>();
    if (path) for (let i = 0; i + 1 < path.length; i++) { s.add(`${path[i]}|${path[i + 1]}`); s.add(`${path[i + 1]}|${path[i]}`); }
    return s;
  }, [path]);
  const [savedViews, setSavedViews] = useState<SavedViewState[]>([]);
  const [storageError, setStorageError] = useState(false);
  const [toast, setToast] = useState('');
  const historyRef = useRef<Array<{ undo: () => void; redo: () => void }>>([]);
  const futureRef = useRef<Array<{ undo: () => void; redo: () => void }>>([]);
  const [, setHistVersion] = useState(0);
  const pushHistory = (undo: () => void, redo: () => void) => {
    historyRef.current.push({ undo, redo });
    if (historyRef.current.length > 50) historyRef.current.shift();
    futureRef.current = [];
    setHistVersion((v) => v + 1);
  };
  const undo = () => {
    const h = historyRef.current.pop();
    if (!h) { setToast(t(lang, 'Нечего отменять')); return; }
    h.undo(); futureRef.current.push(h); setHistVersion((v) => v + 1); setToast(t(lang, 'Отменено'));
  };
  const redo = () => {
    const h = futureRef.current.pop();
    if (!h) { setToast(t(lang, 'Нечего повторять')); return; }
    h.redo(); historyRef.current.push(h); setHistVersion((v) => v + 1); setToast(t(lang, 'Повторено'));
  };
  const [pendingImport, setPendingImport] = useState<{ data: ImportData; plan: ImportPlan } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t); }, [toast]);
  const [pointer, setPointer] = useState<Pt>({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);

  const topBy = useMemo(() => {
    if (!showSettings) return [];
    const val = (id: string): number => {
      if (rankBy === 'degree') return degree.get(id)?.total || 0;
      if (rankBy === 'betweenness') return bc.scores.get(id) || 0;
      if (rankBy === 'closeness') return close.scores.get(id) || 0;
      return analysis.pagerank.get(id) || 0;
    };
    return [...model.nodes].filter((n) => n.kind === 'doc').sort((a, b) => val(b.id) - val(a.id)).slice(0, 8);
  }, [model, rankBy, degree, bc, close, analysis, showSettings]);
  const common = useMemo(() => {
    if (multi.size < 2) return [];
    const [a, b] = [...multi];
    return commonNeighbors(model, a, b);
  }, [multi, model]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [paletteIndex, setPaletteIndex] = useState(0);
  const lastFocus = useRef<HTMLElement | null>(null);

  const posRef = useRef<Record<string, Pt>>({});
  const [renderTick, force] = useReducer((x: number) => x + 1, 0);
  const alphaRef = useRef(1);
  const dragRef = useRef<{ id: string; sx: number; sy: number; ox: number; oy: number; groupOrigins: Record<string, Pt> } | null>(null);
  const nodeMoved = useRef(false);
  const suppressNextContextMenuRef = useRef(false);
  const panRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement>(null);
  const drawCanvasRef = useRef<() => void>(() => {});
  const drawMinimapRef = useRef<() => void>(() => {});
  const spatialGridRef = useRef<SpatialHashGrid>(new SpatialHashGrid(64));
  const spatialDirtyRef = useRef(true);
  const workerRef = useRef<GraphPhysicsHandle | null>(null);
  const workerNodeIdsRef = useRef<string[]>([]);
  const workerIdxByIdRef = useRef<Map<string, number>>(new Map());
  const useCanvasRef = useRef(false);
  const loadedRef = useRef(false);
  const rafRef = useRef(0);
  const lastPaint = useRef(0);
  const cameraRef = useRef(camera);
  const animRef = useRef(0);
  const [hoverEdge, setHoverEdge] = useState<string | null>(null);
  const miniDrag = useRef<{ sx: number; sy: number; rx: number; ry: number } | null>(null);
  const miniMoved = useRef(false);
  const camRaf = useRef(0);
  const camSyncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyContainerGridStyle = useCallback((c: { x: number; y: number; k: number }) => {
    const el = containerRef.current;
    if (!el) return;
    const step = 24 * c.k;
    if (step >= 8) {
      el.style.backgroundSize = `${step}px ${step}px`;
      el.style.backgroundPosition = `${c.x}px ${c.y}px`;
    } else {
      el.style.backgroundSize = '0px 0px';
    }
  }, []);

  const queueCamera = useCallback((c: { x: number; y: number; k: number }) => {
    cameraRef.current = c;
    if (useCanvasRef.current) {
      // Zero React re-renders during live Canvas pan/zoom!
      if (!camRaf.current) {
        camRaf.current = requestAnimationFrame(() => {
          camRaf.current = 0;
          applyContainerGridStyle(cameraRef.current);
          drawCanvasRef.current();
          drawMinimapRef.current();
        });
      }
      if (camSyncTimer.current) clearTimeout(camSyncTimer.current);
      camSyncTimer.current = setTimeout(() => {
        camSyncTimer.current = null;
        setCamera(cameraRef.current);
      }, 140);
      return;
    }
    if (camRaf.current) return;
    camRaf.current = requestAnimationFrame(() => { camRaf.current = 0; setCamera(cameraRef.current); });
  }, [applyContainerGridStyle]);

  useEffect(() => () => {
    cancelAnimationFrame(camRaf.current);
    if (camSyncTimer.current) clearTimeout(camSyncTimer.current);
  }, []);

  useEffect(() => {
    cameraRef.current = camera;
    applyContainerGridStyle(camera);
  }, [camera, applyContainerGridStyle]);

  const animateCamera = useCallback((target: { x: number; y: number; k: number }, dur = reduceMotion ? 1 : 280) => {
    cancelAnimationFrame(animRef.current);
    const start = cameraRef.current;
    const t0 = performance.now();
    const step = (ts: number) => {
      const p = Math.min(1, (ts - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      const c = {
        x: start.x + (target.x - start.x) * e,
        y: start.y + (target.y - start.y) * e,
        k: start.k + (target.k - start.k) * e,
      };
      cameraRef.current = c;
      if (useCanvasRef.current) {
        applyContainerGridStyle(c);
        drawCanvasRef.current();
        drawMinimapRef.current();
        if (p >= 1) setCamera(c);
      } else {
        setCamera(c);
      }
      if (p < 1) animRef.current = requestAnimationFrame(step);
    };
    animRef.current = requestAnimationFrame(step);
  }, [reduceMotion, applyContainerGridStyle]);

  const persist3DNow = useCallback((
    nextLayout3D = layout3D,
    nextPlanet = planetConfig,
    nextCam3D = camera3DRef.current,
    nextSubLayout3D = customSubLayout3D,
    nextInvertDrag3D = invertDrag3DRef.current,
    nextPlanetarySystem = planetarySystemRef.current,
  ) => {
    try {
      const nodeCount = Object.keys(pos3DRef.current).length;
      const roundPt = (p: Pt3D): Pt3D => ({
        x: Math.round(p.x * 100) / 100,
        y: Math.round(p.y * 100) / 100,
        z: Math.round(p.z * 100) / 100,
      });
      const packMap = (src: Record<string, Pt3D>, maxEntries: number): Record<string, Pt3D> | undefined => {
        const entries = Object.entries(src);
        if (entries.length === 0 || entries.length > maxEntries) return undefined;
        const out: Record<string, Pt3D> = {};
        for (let i = 0; i < entries.length; i++) out[entries[i][0]] = roundPt(entries[i][1]);
        return out;
      };
      // ALWAYS persist every user-moved 3D node so user placements survive 2D<->3D and app restarts!
      const payload = {
        version: VIEW_SCHEMA_VERSION,
        layout3D: nextLayout3D,
        customSubLayout3D: nextSubLayout3D,
        invertDrag3D: nextInvertDrag3D,
        planetConfig: nextPlanet,
        planetarySystem: nextPlanetarySystem,
        camera3D: nextCam3D,
        positions3D: nodeCount <= 6000 ? packMap(pos3DRef.current, 6000) : undefined,
        customPositions3D: packMap(customPositions3DRef.current, 6000),
        userMoved3D: packMap(userMoved3DRef.current, 25000),
      };
      localStorage.setItem(store3DKey, JSON.stringify(payload));
    } catch { /* ignore storage quota */ }
  }, [store3DKey, layout3D, customSubLayout3D, planetConfig]);

  const schedulePersist3D = useCallback((
    nextLayout3D = layout3D,
    nextPlanet = planetConfig,
    nextCam3D = camera3DRef.current,
    nextSubLayout3D = customSubLayout3D,
    nextInvertDrag3D = invertDrag3DRef.current,
    nextPlanetarySystem = planetarySystemRef.current,
  ) => {
    if (persist3DTimerRef.current) clearTimeout(persist3DTimerRef.current);
    persist3DTimerRef.current = setTimeout(() => {
      persist3DTimerRef.current = null;
      persist3DNow(nextLayout3D, nextPlanet, nextCam3D, nextSubLayout3D, nextInvertDrag3D, nextPlanetarySystem);
    }, 300);
  }, [persist3DNow, layout3D, planetConfig, customSubLayout3D]);

  const queueCamera3D = useCallback((c: Camera3D) => {
    camera3DRef.current = c;
    if (!cam3DRaf.current) {
      cam3DRaf.current = requestAnimationFrame(() => {
        cam3DRaf.current = 0;
        drawCanvasRef.current();
      });
    }
    if (cam3DSyncTimer.current) clearTimeout(cam3DSyncTimer.current);
    cam3DSyncTimer.current = setTimeout(() => {
      cam3DSyncTimer.current = null;
      setCamera3D({ ...camera3DRef.current });
      persist3DNow(layout3D, planetConfig, camera3DRef.current);
    }, 180);
  }, [persist3DNow, layout3D, planetConfig]);

  useEffect(() => () => {
    cancelAnimationFrame(cam3DRaf.current);
    cancelAnimationFrame(anim3DRaf.current);
    if (cam3DSyncTimer.current) clearTimeout(cam3DSyncTimer.current);
    if (persist3DTimerRef.current) clearTimeout(persist3DTimerRef.current);
  }, []);

  useEffect(() => {
    camera3DRef.current = camera3D;
  }, [camera3D]);

  const hydrateFromProjectGraphPositions = useCallback(() => {
    const saved = currentProject?.graphPositions;
    if (!saved || typeof saved !== 'object' || Object.keys(saved).length === 0) return false;
    const byNormTitle = new Map<string, { x: number; y: number; z?: number }>();
    for (const [k, pt] of Object.entries(saved)) {
      if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
      byNormTitle.set(normalizeTitle(k), pt);
    }
    let matched = 0;
    for (let i = 0; i < model.nodes.length; i++) {
      const n = model.nodes[i];
      const pt = saved[n.id] || (n.docId ? saved[n.docId] : undefined) || byNormTitle.get(normalizeTitle(n.title));
      if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
      posRef.current[n.id] = { x: pt.x, y: pt.y };
      customPositionsRef.current[n.id] = { x: pt.x, y: pt.y };
      if (pt.z !== undefined && Number.isFinite(pt.z)) {
        const p3 = { x: pt.x, y: pt.y, z: pt.z };
        pos3DRef.current[n.id] = { ...p3 };
        customPositions3DRef.current[n.id] = { ...p3 };
        userMoved3DRef.current[n.id] = { ...p3 };
      }
      matched++;
    }
    if (matched > 0) {
      spatialDirtyRef.current = true;
      setUserMoved3DCount(Object.keys(userMoved3DRef.current).length);
      return true;
    }
    return false;
  }, [currentProject?.graphPositions, model.nodes]);

  const fitBounds2D = useCallback((posMap: Record<string, Pt>) => {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < model.nodes.length; i++) {
      const p = posMap[model.nodes[i].id];
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    if (isFinite(minX)) {
      const w = Math.max(200, sizeRef.current.w);
      const h = Math.max(200, sizeRef.current.h);
      const bw = Math.max(80, maxX - minX);
      const bh = Math.max(80, maxY - minY);
      const k = Math.min(1.5, Math.max(0.015, Math.min(w / (bw + 140), h / (bh + 140))));
      const nextCam = { k, x: w / 2 - ((minX + maxX) / 2) * k, y: h / 2 - ((minY + maxY) / 2) * k };
      cameraRef.current = nextCam;
      setCamera(nextCam);
    }
  }, [model.nodes]);

  // load saved view (2D + 3D persistence; ALWAYS starts in 2D mode on open!)
  useEffect(() => {
    loadedRef.current = false;
    setDimMode('2d');
    dimModeRef.current = '2d';
    userModified2DRef.current = new Set();
    setUserModified2DCount(0);
    needsAutoFitRef.current = false;
    let loadedPlanetary: PlanetarySystemConfig | null = null;
    try {
      const raw = localStorage.getItem(storeKey);
      if (raw) {
        const d = sanitizeView(JSON.parse(raw));
        posRef.current = d?.positions || {};
        if (d?.customPositions) customPositionsRef.current = d.customPositions;
        setCamera(d?.camera || { x: 0, y: 0, k: 1 });
        if (d?.filters) setFilters({ ...DEFAULT_FILTERS, ...(d.filters as Partial<Filters>) });
        setMode(d?.mode || 'global');
        setLocalCenter(d?.localCenter ?? null);
        setDepth(d?.depth || 2);
        setDir(d?.dir || 'both');
        setShowMinimap(d?.showMinimap ?? false); if (d?.miniOffset) setMiniOffset(d.miniOffset);
        setLayout(d?.layout || 'custom');
        setCustomSubLayout(d?.customSubLayout || 'clustered');
        if (d?.planetarySystem) loadedPlanetary = sanitizePlanetarySystem(d.planetarySystem);
        setNodeShape(d?.nodeShape || 'circle');
        setShapeById(d?.shapeById || {});
        const rawObj = JSON.parse(raw) as { renderMode?: RenderMode; pinnedIds?: string[] };
        if (rawObj.renderMode === 'auto' || rawObj.renderMode === 'canvas' || rawObj.renderMode === 'svg') setRenderMode(rawObj.renderMode);
        if (Array.isArray(rawObj.pinnedIds)) setPinnedNodes(new Set(rawObj.pinnedIds.filter((x) => typeof x === 'string')));
      } else {
        posRef.current = {};
        customPositionsRef.current = {};
        setLayout('custom');
        setCustomSubLayout('clustered');
        setPinnedNodes(new Set());
      }
      // Load saved 3D positions, user manual moves, 3D layout, planet config, and 3D camera
      const raw3D = localStorage.getItem(store3DKey);
      if (raw3D) {
        const parsed3D = sanitizeView(JSON.parse(raw3D));
        pos3DRef.current = parsed3D?.positions3D ? { ...parsed3D.positions3D } : {};
        customPositions3DRef.current = parsed3D?.customPositions3D ? { ...parsed3D.customPositions3D } : {};
        userMoved3DRef.current = parsed3D?.userMoved3D ? { ...parsed3D.userMoved3D } : {};
        // Always ensure user-moved positions override base positions
        for (const [id, pt] of Object.entries(userMoved3DRef.current)) {
          pos3DRef.current[id] = { ...pt };
        }
        setUserMoved3DCount(Object.keys(userMoved3DRef.current).length);
        setLayout3D(parsed3D?.layout3D || 'custom3d');
        setCustomSubLayout3D(parsed3D?.customSubLayout3D || 'clusters3d');
        const inv = Boolean(parsed3D?.invertDrag3D);
        invertDrag3DRef.current = inv;
        setInvertDrag3D(inv);
        if (parsed3D?.planetarySystem) loadedPlanetary = sanitizePlanetarySystem(parsed3D.planetarySystem);
        setPlanetConfig(parsed3D?.planetConfig ? sanitizePlanetConfig(parsed3D.planetConfig) : { ...DEFAULT_PLANET_CONFIG });
        if (parsed3D?.camera3D) {
          const c3 = sanitizeCamera3D(parsed3D.camera3D) || { ...DEFAULT_CAMERA_3D };
          camera3DRef.current = c3;
          setCamera3D(c3);
          hasSavedCam3DRef.current = true;
        } else {
          camera3DRef.current = { ...DEFAULT_CAMERA_3D };
          setCamera3D({ ...DEFAULT_CAMERA_3D });
          hasSavedCam3DRef.current = false;
        }
      } else {
        pos3DRef.current = {};
        customPositions3DRef.current = {};
        userMoved3DRef.current = {};
        setUserMoved3DCount(0);
        setLayout3D('custom3d');
        setCustomSubLayout3D('clusters3d');
        invertDrag3DRef.current = false;
        setInvertDrag3D(false);
        setPlanetConfig({ ...DEFAULT_PLANET_CONFIG });
        camera3DRef.current = { ...DEFAULT_CAMERA_3D };
        setCamera3D({ ...DEFAULT_CAMERA_3D });
        hasSavedCam3DRef.current = false;
      }
      const nextPS = loadedPlanetary || createDefaultPlanetarySystem();
      planetarySystemRef.current = nextPS;
      setPlanetarySystem(nextPS);

      // Preserve exact node positions from imported projects when no local view positions exist
      if (Object.keys(posRef.current).length === 0 && hydrateFromProjectGraphPositions()) {
        setLayout('custom');
        needsAutoFitRef.current = true;
      } else if (Object.keys(posRef.current).length === 0 && currentProject?.graphLinkMode === 'vault') {
        setLayout('force');
      }

      const rawViews = localStorage.getItem(`ketharune.graph.views.${projectId || 'none'}`);
      const ids = new Set(model.byId.keys());
      const parsed = rawViews ? JSON.parse(rawViews) : [];
      setSavedViews(Array.isArray(parsed) ? parsed.map((v: unknown) => sanitizeView(v, ids)).filter((v: SavedViewState | null): v is SavedViewState => !!v) : []);
    } catch {
      posRef.current = {};
      pos3DRef.current = {};
      userMoved3DRef.current = {};
    }
    setSelected(null);
    loadedRef.current = true;
    alphaRef.current = 0;
    force();
  }, [storeKey, store3DKey]);

  // Keep 2D planetary metadata computed whenever planetary layout is active in 2D
  useEffect(() => {
    if (dimMode !== '2d') return;
    const isPlanetary2D = layout === 'planet' || (layout === 'custom' && customSubLayout === 'planet');
    if (isPlanetary2D && model.nodes.length > 0) {
      const res = computePlanetarySystem(model, communities, planetarySystem);
      planetaryMetaRef.current = res.meta;
    } else {
      planetaryMetaRef.current = null;
    }
    drawCanvasRef.current();
  }, [dimMode, layout, customSubLayout, model, communities, planetarySystem]);

  // Ensure all nodes have valid 3D positions when entering 3D mode — NEVER overwriting user-saved positions!
  useEffect(() => {
    if (dimMode !== '3d' || model.nodes.length === 0) return;
    const isPlanetary3D = layout3D === 'planet' || (layout3D === 'custom3d' && customSubLayout3D === 'planet');
    let fallbackPositions: Record<string, Pt3D> = {};

    if (isPlanetary3D) {
      const res = computePlanetarySystem(model, communities, planetarySystem);
      planetaryMetaRef.current = res.meta;
      planetMetaRef.current = null;
      fallbackPositions = res.positions3D;
    } else {
      planetaryMetaRef.current = null;
      const rawSub: Layout3DKind = layout3D === 'custom3d' ? customSubLayout3D : layout3D;
      const baseKind: Layout3DKind = rawSub === 'custom3d' || rawSub === 'planet' ? 'clusters3d' : rawSub;
      const computed = computeLayout3D(model, baseKind, communities, planetConfig);
      planetMetaRef.current = null;
      fallbackPositions = computed.positions;
    }

    let addedMissing = false;
    const existingCount = Object.keys(pos3DRef.current).length;
    for (let i = 0; i < model.nodes.length; i++) {
      const id = model.nodes[i].id;
      const moved = userMoved3DRef.current[id];
      if (moved) {
        pos3DRef.current[id] = { ...moved };
      } else if (!pos3DRef.current[id] || layout3D === 'planet') {
        if (fallbackPositions[id]) {
          pos3DRef.current[id] = { ...fallbackPositions[id] };
          addedMissing = true;
        } else if (!pos3DRef.current[id]) {
          pos3DRef.current[id] = { x: 0, y: 0, z: 0 };
          addedMissing = true;
        }
      }
    }

    // Fit 3D camera automatically on the very first time opening 3D without a saved 3D camera
    if (!hasSavedCam3DRef.current && existingCount === 0) {
      let maxR = 140;
      for (const n of model.nodes) {
        const p = pos3DRef.current[n.id];
        if (!p) continue;
        const r = Math.hypot(p.x, p.y, p.z);
        if (r > maxR) maxR = r;
      }
      const minDim = Math.max(240, Math.min(sizeRef.current.w, sizeRef.current.h));
      const dist = Math.max(260, Math.min(9000, (maxR * DEFAULT_CAMERA_3D.fov) / (minDim * 0.36) + maxR * 0.35));
      const nextCam: Camera3D = { ...DEFAULT_CAMERA_3D, dist };
      camera3DRef.current = nextCam;
      setCamera3D(nextCam);
      hasSavedCam3DRef.current = true;
    }

    if (addedMissing) {
      schedulePersist3D(layout3D, planetConfig, camera3DRef.current, customSubLayout3D, invertDrag3DRef.current, planetarySystem);
    }
    drawCanvasRef.current();
  }, [dimMode, model, layout3D, customSubLayout3D, planetConfig, planetarySystem, communities, schedulePersist3D]);

  // 3D Force simulation & Planet Auto-Rotation animation loop
  useEffect(() => {
    if (dimMode !== '3d') return;
    const shouldSpin = Boolean(planetarySystem.autoRotate || planetConfig.autoRotate);
    if (!running3D && !shouldSpin) return;
    let raf = 0;
    let iter = 0;
    let cancelled = false;
    let native3DInFlight = false;
    const useNative3D = rustBridge.isAvailable();

    const step = () => {
      if (cancelled) return;
      let needsDraw = false;
      if (running3D && layout3D === 'force3d') {
        const m = modelRef.current;
        if (m.nodes.length > 0 && alpha3DRef.current > 0.02 && iter < 320) {
          if (useNative3D && m.nodes.length >= 24) {
            if (!native3DInFlight) {
              native3DInFlight = true;
              const n = m.nodes.length;
              const nodeIds = m.nodes.map((nd) => nd.id);
              const idxById = new Map<string, number>();
              const xs = new Float32Array(n);
              const ys = new Float32Array(n);
              const zs = new Float32Array(n);
              const fixedArr = new Uint8Array(n);
              const dragId = drag3DRef.current?.id;
              for (let i = 0; i < n; i++) {
                const id = nodeIds[i];
                idxById.set(id, i);
                const p = pos3DRef.current[id];
                xs[i] = p && Number.isFinite(p.x) ? p.x : 0;
                ys[i] = p && Number.isFinite(p.y) ? p.y : 0;
                zs[i] = p && Number.isFinite(p.z) ? p.z : 0;
                if (dragId === id || pinnedRef.current.has(id) || userMoved3DRef.current[id]) {
                  fixedArr[i] = 1;
                }
              }
              const edgeSrc = new Int32Array(m.edges.length);
              const edgeDst = new Int32Array(m.edges.length);
              let ec = 0;
              for (let i = 0; i < m.edges.length; i++) {
                const si = idxById.get(m.edges[i].source);
                const ti = idxById.get(m.edges[i].target);
                if (si !== undefined && ti !== undefined && si !== ti) {
                  edgeSrc[ec] = si;
                  edgeDst[ec] = ti;
                  ec++;
                }
              }
              void rustBridge
                .stepGraphForce3DBin({
                  xs,
                  ys,
                  zs,
                  edgeSrc: edgeSrc.subarray(0, ec),
                  edgeDst: edgeDst.subarray(0, ec),
                  fixed: fixedArr,
                  repulsion: physicsRef.current.repulsion,
                  linkLength: physicsRef.current.link,
                  gravity: physicsRef.current.gravity,
                  alpha: alpha3DRef.current,
                  steps: 2,
                })
                .then((res) => {
                  native3DInFlight = false;
                  if (cancelled) return;
                  if (res) {
                    const activeDrag = drag3DRef.current?.id;
                    for (let i = 0; i < nodeIds.length && i < res.xs.length; i++) {
                      const id = nodeIds[i];
                      if (id === activeDrag) continue;
                      const cur = pos3DRef.current[id];
                      if (cur) {
                        cur.x = res.xs[i];
                        cur.y = res.ys[i];
                        cur.z = res.zs[i];
                      } else {
                        pos3DRef.current[id] = { x: res.xs[i], y: res.ys[i], z: res.zs[i] };
                      }
                    }
                    alpha3DRef.current = res.alpha;
                    iter += 2;
                    drawCanvasRef.current();
                  }
                });
            }
          } else {
            iter++;
            const fixedIds = new Set(pinnedRef.current);
            for (const k of Object.keys(userMoved3DRef.current)) fixedIds.add(k);
            stepForce3D(
              m.nodes.map((n) => n.id),
              m.edges,
              pos3DRef.current,
              {
                repulsion: physicsRef.current.repulsion,
                linkLength: physicsRef.current.link,
                gravity: physicsRef.current.gravity,
                dragId: drag3DRef.current?.id,
                pinnedIds: fixedIds,
                alpha: alpha3DRef.current,
              },
            );
            alpha3DRef.current *= 0.985;
            needsDraw = true;
          }
        } else {
          setRunning3D(false);
          persist3DNow(layout3D, planetConfig, camera3DRef.current);
        }
      }
      if (shouldSpin && !orbit3DRef.current && !drag3DRef.current) {
        camera3DRef.current = {
          ...camera3DRef.current,
          yaw: camera3DRef.current.yaw + 0.0045,
        };
        needsDraw = true;
      }
      if (needsDraw) drawCanvasRef.current();
      if (running3D || shouldSpin) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [dimMode, running3D, layout3D, planetConfig, planetarySystem.autoRotate, persist3DNow]);

  // Compute initial layout or frame imported node positions cleanly
  useEffect(() => {
    if (!loadedRef.current || model.nodes.length === 0) return;
    if (needsAutoFitRef.current) {
      needsAutoFitRef.current = false;
      fitBounds2D(posRef.current);
      spatialDirtyRef.current = true;
      alphaRef.current = 0;
      setRunning(false);
      force();
      return;
    }
    if (Object.keys(posRef.current).length === 0) {
      if (hydrateFromProjectGraphPositions()) {
        fitBounds2D(posRef.current);
        alphaRef.current = 0;
        setRunning(false);
        force();
        return;
      }
      let res: Record<string, Pt> = {};
      if (layout === 'planet') {
        const ps = computePlanetarySystem(model, communities, planetarySystemRef.current);
        planetaryMetaRef.current = ps.meta;
        res = ps.positions2D;
      } else if (layout === 'force') {
        // Warm up vault / force graphs instantly so star clusters appear organized right away
        const cx = size.w / 2;
        const cy = size.h / 2;
        const nCount = model.nodes.length;
        const init: Record<string, Pt> = {};
        const golden = 2.399963229728653;
        for (let i = 0; i < nCount; i++) {
          const r = 120 + Math.sqrt(i + 1) * 32;
          const a = i * golden;
          init[model.nodes[i].id] = { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
        }
        const ids = model.nodes.map((n) => n.id);
        const warmSteps = nCount > 1500 ? 0 : nCount > 400 ? 20 : 65;
        for (let s = 0; s < warmSteps; s++) {
          stepForceSimulation(ids, model.edges, init, {
            repulsion: physicsRef.current.repulsion,
            linkLength: physicsRef.current.link,
            gravity: physicsRef.current.gravity,
            centerX: cx,
            centerY: cy,
          });
        }
        posRef.current = init;
        spatialDirtyRef.current = true;
        fitBounds2D(init);
        alphaRef.current = 0.85;
        setRunning(true);
        setSimGeneration((g) => g + 1);
        force();
        return;
      } else if (layout === 'clustered') {
        const lm = computeLayoutWithMeta(model, 'clustered', size.w, size.h, selected || localCenter || currentNode?.id || null, communities);
        res = lm.positions;
        layoutMetaRef.current = lm.meta;
      } else if (layout === 'custom') {
        const sub = customSubLayout === 'custom' ? 'clustered' : customSubLayout;
        if (sub === 'planet') {
          const ps = computePlanetarySystem(model, communities, planetarySystemRef.current);
          planetaryMetaRef.current = ps.meta;
          layoutMetaRef.current = null;
          res = ps.positions2D;
        } else {
          const lm = computeLayoutWithMeta(model, sub === 'force' ? 'clustered' : sub, size.w, size.h, selected || localCenter || currentNode?.id || null, communities);
          res = lm.positions;
          layoutMetaRef.current = lm.meta;
        }
        customPositionsRef.current = { ...res };
      }
      if (Object.keys(res).length > 0) {
        posRef.current = res;
        spatialDirtyRef.current = true;
        alphaRef.current = 0;
        setRunning(false);
        fitBounds2D(res);
        force();
      }
    }
  }, [storeKey, model.nodes.length, layout, customSubLayout, communities, hydrateFromProjectGraphPositions, fitBounds2D]);

  // prune multi-selection when data changes
  useEffect(() => {
    setMulti((prev) => {
      if (prev.size === 0) return prev;
      const next = new Set([...prev].filter((id) => model.byId.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [model]);

  // selecting a document/folder in the left panel selects its graph node
  useEffect(() => {
    if (!currentNode) return;
    const firstDoc = (list: Node[]): Node | undefined => {
      for (const d of list) {
        if (d.kind === 'document') return d;
        const r = firstDoc(d.children);
        if (r) return r;
      }
      return undefined;
    };
    const doc = currentNode.kind === 'document' ? currentNode : firstDoc(currentNode.children);
    if (!doc) return;
    const n = model.nodes.find((x) => x.docId === doc.id);
    if (n) setSelected((prev) => (prev === n.id ? prev : n.id));
  }, [currentNode?.id, model]);

  // clicking empty space (graph background or anywhere outside a node) clears selection
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el) return;
      if (el.closest('[data-graph-node]') || el.closest('[data-graph-canvas]')) return;
      if (el.closest('[data-keep-selection]')) return;
      setSelected(null);
      setMulti(new Set());
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, []);

  // persist (skip dumping > 2500 node positions to localStorage to prevent quota stalls)
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const persistPositions = model.nodes.length <= 2500 ? posRef.current : undefined;
        const persistCustom = Object.keys(customPositionsRef.current).length <= 2500 ? customPositionsRef.current : undefined;
        localStorage.setItem(storeKey, JSON.stringify({ version: VIEW_SCHEMA_VERSION, positions: persistPositions, customPositions: persistCustom, camera, filters: filters as unknown as Record<string, unknown>, mode, localCenter, depth, dir, showMinimap, miniOffset, layout, customSubLayout, planetarySystem, nodeShape, shapeById, renderMode, pinnedIds: [...pinnedNodes] }));
      } catch { /* ignore quota */ }
    }, 600);
    return () => clearTimeout(timer);
  }, [camera, filters, storeKey, model.nodes.length, mode, localCenter, depth, dir, showMinimap, miniOffset, layout, customSubLayout, planetarySystem, nodeShape, shapeById, renderMode, pinnedNodes]);

  // container size
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // ensure positions for all nodes (phyllotaxis spiral avoids overlapping huge graphs)
  useEffect(() => {
    let added = false;
    const visible = model.nodes;
    const cx = size.w / 2;
    const cy = size.h / 2;
    const GOLDEN_ANGLE = 2.399963229728653;
    const spacing = visible.length > 200 ? 22 : 16;
    for (let i = 0; i < visible.length; i++) {
      const n = visible[i];
      if (!posRef.current[n.id]) {
        const r = visible.length > 200 ? spacing * Math.sqrt(i + 1) : 120 + (i % 5) * 40;
        const a = visible.length > 200 ? i * GOLDEN_ANGLE : (i / Math.max(1, visible.length)) * Math.PI * 2;
        posRef.current[n.id] = { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
        added = true;
      }
    }
    if (added) {
      spatialDirtyRef.current = true;
      alphaRef.current = 1;
      force();
    }
  }, [model, size.w, size.h]);

  // simulation — runs off the main thread in a Web Worker using zero-GC flat Barnes-Hut!
  const modelRef = useRef(model);
  const physicsRef = useRef(physics);
  const sizeRef = useRef(size);
  const cpuLimitRef = useRef(cpuLimit);
  useEffect(() => { modelRef.current = model; }, [model]);
  useEffect(() => { physicsRef.current = physics; }, [physics]);
  useEffect(() => { sizeRef.current = size; }, [size]);
  useEffect(() => { cpuLimitRef.current = cpuLimit; }, [cpuLimit]);

  useEffect(() => {
    if (!running) {
      workerRef.current?.stop();
      return;
    }
    const m = modelRef.current;
    const nodes = m.nodes;
    const edges = m.edges;
    if (nodes.length === 0) {
      setRunning(false);
      return;
    }

    const sz = sizeRef.current;
    const n = nodes.length;
    const nodeIds = new Array<string>(n);
    const idxById = new Map<string, number>();
    const xs = new Float32Array(n);
    const ys = new Float32Array(n);
    const fixedArr = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const id = nodes[i].id;
      nodeIds[i] = id;
      idxById.set(id, i);
      const p = posRef.current[id];
      xs[i] = p && Number.isFinite(p.x) ? p.x : sz.w / 2;
      ys[i] = p && Number.isFinite(p.y) ? p.y : sz.h / 2;
      if (dragRef.current?.id === id || pinnedRef.current.has(id)) fixedArr[i] = 1;
    }
    workerNodeIdsRef.current = nodeIds;
    workerIdxByIdRef.current = idxById;

    const edgeSrc = new Int32Array(edges.length);
    const edgeDst = new Int32Array(edges.length);
    let eCount = 0;
    for (let i = 0; i < edges.length; i++) {
      const si = idxById.get(edges[i].source);
      const ti = idxById.get(edges[i].target);
      if (si !== undefined && ti !== undefined && si !== ti) {
        edgeSrc[eCount] = si;
        edgeDst[eCount] = ti;
        eCount++;
      }
    }

    let paintScheduled = false;
    const targetFps = Math.max(10, Math.min(60, Math.round(45 * (cpuLimitRef.current / 100))));

    if (!workerRef.current) {
      const onFrame = (outXs: Float32Array, outYs: Float32Array, nextAlpha: number, done: boolean) => {
        const ids = workerNodeIdsRef.current;
        const count = Math.min(ids.length, outXs.length);
        const map = posRef.current;
        const activeDrag = dragRef.current?.id;
        for (let i = 0; i < count; i++) {
          const id = ids[i];
          if (id === activeDrag) continue;
          const cur = map[id];
          if (cur) { cur.x = outXs[i]; cur.y = outYs[i]; }
          else map[id] = { x: outXs[i], y: outYs[i] };
        }
        alphaRef.current = nextAlpha;
        spatialDirtyRef.current = true;
        if (!paintScheduled) {
          paintScheduled = true;
          requestAnimationFrame(() => {
            paintScheduled = false;
            if (useCanvasRef.current) {
              drawCanvasRef.current();
              drawMinimapRef.current();
            } else {
              force();
            }
          });
        }
        if (done) setRunning(false);
      };
      workerRef.current =
        createNativeRustGraphPhysics(onFrame) ?? createGraphPhysicsWorker(onFrame);
    }

    if (workerRef.current) {
      workerRef.current.start({
        nodeCount: n,
        xs,
        ys,
        edgeSources: edgeSrc.subarray(0, eCount),
        edgeTargets: edgeDst.subarray(0, eCount),
        fixed: fixedArr,
        repulsion: physicsRef.current.repulsion,
        linkLength: physicsRef.current.link,
        linkStrength: physicsRef.current.linkStrength,
        gravity: physicsRef.current.gravity,
        centerX: sz.w / 2,
        centerY: sz.h / 2,
        alpha: Math.max(0.35, alphaRef.current),
        maxIterations: n > 3000 ? 220 : 520,
        targetFps,
      });
      return () => {
        workerRef.current?.stop();
      };
    }

    // Fallback: main-thread Barnes-Hut simulation if Web Worker unavailable
    let iteration = 0;
    const tick = () => {
      if (nodes.length > 0 && alphaRef.current > 0.02 && iteration < 400) {
        iteration++;
        stepForceSimulation(nodeIds, edges, posRef.current, {
          repulsion: physicsRef.current.repulsion,
          linkLength: physicsRef.current.link,
          gravity: physicsRef.current.gravity,
          centerX: sizeRef.current.w / 2,
          centerY: sizeRef.current.h / 2,
          dragId: dragRef.current?.id,
          pinnedIds: pinnedRef.current,
        });
        spatialDirtyRef.current = true;
        alphaRef.current *= 0.985;
        const now = performance.now();
        const throttle = Math.round(32 * (100 / cpuLimitRef.current));
        if (now - lastPaint.current > throttle) {
          lastPaint.current = now;
          if (useCanvasRef.current) { drawCanvasRef.current(); drawMinimapRef.current(); }
          else force();
        }
      }
      if (alphaRef.current > 0.02 && iteration < 400) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        if (useCanvasRef.current) drawCanvasRef.current();
        setRunning(false);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [running, model, simGeneration]);

  // Terminate worker cleanly on unmount
  useEffect(() => () => {
    workerRef.current?.dispose();
    workerRef.current = null;
  }, []);

  // Live-update worker parameters when physics sliders or pins change
  useEffect(() => {
    if (!running || !workerRef.current) return;
    workerRef.current.update({
      repulsion: physics.repulsion,
      linkLength: physics.link,
      linkStrength: physics.linkStrength,
      gravity: physics.gravity,
      centerX: size.w / 2,
      centerY: size.h / 2,
      alpha: 0.9,
    });
  }, [physics, size.w, size.h, running]);

  const reheatForce = useCallback((nextPatch?: Partial<typeof physics>) => {
    const merged = nextPatch ? { ...physicsRef.current, ...nextPatch } : physicsRef.current;
    if (nextPatch) setPhysics(merged);
    alphaRef.current = 1;
    if (workerRef.current && running) {
      workerRef.current.update({
        repulsion: merged.repulsion,
        linkLength: merged.link,
        linkStrength: merged.linkStrength,
        gravity: merged.gravity,
        centerX: sizeRef.current.w / 2,
        centerY: sizeRef.current.h / 2,
        alpha: 1,
      });
    } else {
      setRunning(true);
      setSimGeneration((g) => g + 1);
    }
  }, [running]);

  const visibleModel: GraphModel = useMemo(() => {
    if (mode === 'local' && localCenter && model.byId.has(localCenter)) {
      const sub = localGraph(model, localCenter, depth, dir);
      const byId = new Map(sub.nodes.map((n) => [n.id, n] as const));
      return { nodes: sub.nodes, edges: sub.edges, byId };
    }
    return model;
  }, [mode, localCenter, depth, dir, model]);

  const localDepthMap = useMemo(
    () => (mode === 'local' && localCenter ? localDepths(model, localCenter, depth, dir) : null),
    [mode, localCenter, depth, dir, model],
  );

  const docMetaById = useMemo(() => {
    const map = new Map<string, { synopsis: string; words: number }>();
    const walkMeta = (list: Node[]) => {
      for (const d of list) {
        if (d.kind === 'document') {
          map.set(d.id, { synopsis: (d.synopsis || '').trim(), words: nodeOwnWordCount(d) });
        }
        if (d.children?.length) walkMeta(d.children);
      }
    };
    if (currentProject?.binder) walkMeta(currentProject.binder);
    return map;
  }, [currentProject?.binder]);

  const visibleIds = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const tagSet = new Set(filters.tags);
    const folderSet = new Set(filters.folders);
    const typeSet = new Set(filters.types);
    const statusSet = new Set(filters.statuses);
    const ids = new Set<string>();
    for (const n of visibleModel.nodes) {
      if (n.kind === 'folder' && !filters.showFolders) continue;
      if (n.kind === 'tag' && !filters.showTags) continue;
      if (n.kind === 'ghost' && !filters.showGhosts) continue;
      if (!filters.showIsolated && n.degree === 0 && n.kind === 'doc') continue;
      if (q && !(n.title.toLowerCase().includes(q) || n.tags.some((tg) => tg.toLowerCase().includes(q)))) continue;
      if (tagSet.size && !n.tags.some((tg) => tagSet.has(tg))) continue;
      if (folderSet.size && !folderSet.has(n.folder || 'root')) continue;
      if (typeSet.size && (!n.docType || !typeSet.has(n.docType))) continue;
      if (statusSet.size && (!n.status || !statusSet.has(n.status))) continue;
      ids.add(n.id);
    }
    return ids;
  }, [visibleModel, deferredQuery, filters.tags, filters.folders, filters.types, filters.statuses, filters.showIsolated, filters.showTags, filters.showGhosts, filters.showFolders]);

  const allTags = useMemo(() => {
    const s = new Set<string>();
    for (const n of model.nodes) for (const t of n.tags) s.add(t);
    return [...s].sort();
  }, [model]);

  const allFolders = useMemo(() => {
    const s = new Set<string>();
    for (const n of model.nodes) if (n.kind === 'doc') s.add(n.folder || 'root');
    return [...s].sort();
  }, [model]);

  const allTypes = useMemo(() => {
    const s = new Set<string>();
    for (const n of model.nodes) if (n.docType) s.add(n.docType);
    return [...s].sort();
  }, [model]);

  const legend = useMemo(() => {
    const items: Array<{ label: string; color: string }> = [];
    if (filters.colorBy === 'folder') for (const f of allFolders) items.push({ label: f, color: hashColor(f) });
    else if (filters.colorBy === 'status') for (const k of Object.keys(statusMeta)) items.push({ label: t(lang, statusMeta[k].label), color: statusHex(k) });
    else if (filters.colorBy === 'type') for (const dt of allTypes) items.push({ label: t(lang, TYPE_LABELS[dt] ?? dt), color: TYPE_COLORS[dt] || '#64748b' });
    else if (filters.colorBy === 'label') {
      for (const lbl of getAllProjectLabels(currentProject?.customLabels, lang, false)) {
        items.push({ label: lbl.name, color: lbl.color });
      }
    }
    else if (filters.colorBy === 'community') {
      const count = new Set(communities.values()).size;
      for (let i = 0; i < count; i++) items.push({ label: t(lang, 'Кластер {n}', { n: i + 1 }), color: PALETTE[i % PALETTE.length] });
    }
    return items;
  }, [filters.colorBy, allFolders, allTypes, communities, lang, currentProject?.customLabels]);

  // Lazy search index: only tokenize project documents when user actually types a graph search query!
  const searchIdxRef = useRef<SearchIndex | null>(null);
  const indexedBinderRef = useRef<Node[] | null>(null);
  const [searchVersion, setSearchVersion] = useState(0);
  const hasSearchQuery = deferredQuery.trim().length > 0;
  useEffect(() => {
    if (!hasSearchQuery) return;
    const binder = currentProject?.binder || [];
    if (indexedBinderRef.current === binder) return;
    if (!searchIdxRef.current) searchIdxRef.current = buildSearchIndex([]);
    const docs: Array<{ id: string; title: string; content: string; tags: string[] }> = [];
    const walk = (list: Node[]) => { for (const d of list) { if (d.kind === 'document') docs.push({ id: d.id, title: d.title, content: d.mediaKind === 'artboard' ? '' : d.content, tags: d.tags || [] }); if (d.children.length) walk(d.children); } };
    walk(binder);
    updateSearchIndex(searchIdxRef.current, docs);
    indexedBinderRef.current = binder;
    setSearchVersion((v) => v + 1);
  }, [hasSearchQuery, currentProject?.binder]);
  const hits = useMemo(() => (hasSearchQuery && searchVersion >= 0 && searchIdxRef.current ? searchIndex(searchIdxRef.current, deferredQuery, 60) : []), [searchVersion, hasSearchQuery, deferredQuery]);
  const hitScore = useMemo(() => new Map(hits.map((h) => [h.id, h.score] as const)), [hits]);
  const visibleNodes = useMemo(() => {
    const arr = visibleModel.nodes.filter((n) => visibleIds.has(n.id));
    if (hitScore.size) arr.sort((a, b) => (hitScore.get(b.id) || 0) - (hitScore.get(a.id) || 0));
    return arr;
  }, [visibleModel, visibleIds, hitScore]);
  const visibleEdges = useMemo(() => visibleModel.edges.filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target)), [visibleModel, visibleIds]);

  const viewRect = useMemo(() => ({
    x0: -camera.x / camera.k, y0: -camera.y / camera.k,
    x1: (size.w - camera.x) / camera.k, y1: (size.h - camera.y) / camera.k,
  }), [camera, size.w, size.h]);
  const inView = (p: Pt, m = 140) => p.x >= viewRect.x0 - m && p.x <= viewRect.x1 + m && p.y >= viewRect.y0 - m && p.y <= viewRect.y1 + m;
  const largeGraph = visibleNodes.length > 320;

  const neighborIds = useMemo(() => {
    const focus = selected;
    if (!focus) return null;
    const s = new Set<string>([focus]);
    for (const e of visibleModel.edges) {
      if (e.source === focus) s.add(e.target);
      if (e.target === focus) s.add(e.source);
    }
    return s;
  }, [selected, visibleModel]);

  const edgeById = useMemo(() => new Map(model.edges.map((e) => [e.id, e] as const)), [model.edges]);

  const pos = (id: string): Pt => posRef.current[id] || { x: size.w / 2, y: size.h / 2 };

  const openDoc = useCallback((id: string) => {
    const n = model.byId.get(id);
    if (!n || n.kind !== 'doc' || !n.docId) return;
    const find = (list: Node[]): Node | undefined => {
      for (const d of list) {
        if (d.id === n.docId) return d;
        const r = find(d.children);
        if (r) return r;
      }
      return undefined;
    };
    const doc = find(currentProject!.binder);
    if (doc) { selectNode(doc); setView('editor'); }
  }, [model, currentProject, selectNode, setView]);

  const animateCamera3D = useCallback((target: Camera3D, ms = 260) => {
    cancelAnimationFrame(anim3DRaf.current);
    const from = { ...camera3DRef.current };
    if (reduceMotion || ms <= 0) {
      queueCamera3D(target);
      return;
    }
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      const e = 1 - Math.pow(1 - p, 3);
      const c: Camera3D = {
        yaw: from.yaw + (target.yaw - from.yaw) * e,
        pitch: from.pitch + (target.pitch - from.pitch) * e,
        dist: from.dist + (target.dist - from.dist) * e,
        panX: from.panX + (target.panX - from.panX) * e,
        panY: from.panY + (target.panY - from.panY) * e,
        fov: from.fov + (target.fov - from.fov) * e,
      };
      camera3DRef.current = c;
      drawCanvasRef.current();
      if (p < 1) {
        anim3DRaf.current = requestAnimationFrame(step);
      } else {
        anim3DRaf.current = 0;
        setCamera3D({ ...c });
        schedulePersist3D(layout3D, planetConfig, c, customSubLayout3D, invertDrag3DRef.current, planetarySystemRef.current);
      }
    };
    anim3DRaf.current = requestAnimationFrame(step);
  }, [reduceMotion, queueCamera3D, schedulePersist3D, layout3D, planetConfig, customSubLayout3D]);

  const fit3D = useCallback(() => {
    const ns = visibleNodes;
    if (!ns.length) {
      animateCamera3D({ ...DEFAULT_CAMERA_3D });
      return;
    }
    let maxR = 120;
    for (let i = 0; i < ns.length; i++) {
      const p = pos3DRef.current[ns[i].id];
      if (!p) continue;
      const r = Math.hypot(p.x, p.y, p.z);
      if (r > maxR) maxR = r;
    }
    const minDim = Math.max(240, Math.min(size.w, size.h));
    const dist = Math.max(240, Math.min(12000, (maxR * DEFAULT_CAMERA_3D.fov) / (minDim * 0.36) + maxR * 0.35));
    animateCamera3D({ ...camera3DRef.current, dist, panX: 0, panY: 0 });
  }, [visibleNodes, size.w, size.h, animateCamera3D]);

  const focusNode = useCallback((id: string) => {
    if (dimModeRef.current === '3d') {
      const p = pos3DRef.current[id];
      if (!p) return;
      const yaw = Math.atan2(-p.x, -p.z);
      const horiz = Math.hypot(p.x, p.z);
      const pitch = Math.max(-1.35, Math.min(1.35, Math.atan2(p.y, Math.max(1, horiz))));
      const dist = Math.max(260, Math.min(camera3DRef.current.dist, Math.hypot(p.x, p.y, p.z) + 340));
      animateCamera3D({ ...camera3DRef.current, yaw, pitch, dist, panX: 0, panY: 0 });
      return;
    }
    const p = posRef.current[id];
    if (!p) return;
    const c = cameraRef.current;
    animateCamera({ k: Math.max(c.k, 0.9), x: size.w / 2 - p.x * Math.max(c.k, 0.9), y: size.h / 2 - p.y * Math.max(c.k, 0.9) });
  }, [size.w, size.h, animateCamera, animateCamera3D]);

  const fit = useCallback(() => {
    if (dimModeRef.current === '3d') {
      fit3D();
      return;
    }
    const ns = visibleNodes;
    if (!ns.length) { setCamera({ x: 0, y: 0, k: 1 }); return; }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of ns) {
      const p = posRef.current[n.id];
      if (!p) continue;
      minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
    }
    if (!isFinite(minX)) return;
    const w = Math.max(80, maxX - minX); const h = Math.max(80, maxY - minY);
    const k = Math.min(2, Math.max(0.01, Math.min(size.w / (w + 120), size.h / (h + 120))));
    animateCamera({ k, x: size.w / 2 - ((minX + maxX) / 2) * k, y: size.h / 2 - ((minY + maxY) / 2) * k });
  }, [visibleNodes, size.w, size.h, animateCamera, fit3D]);

  const zoomAt = useCallback((factor: number, mx: number, my: number, animate = true) => {
    if (dimModeRef.current === '3d') {
      const c3 = camera3DRef.current;
      const nextDist = Math.max(100, Math.min(14000, c3.dist / factor));
      queueCamera3D({ ...c3, dist: nextDist });
      return;
    }
    const c = cameraRef.current;
    const k = Math.min(4, Math.max(0.01, c.k * factor));
    if (Math.abs(k - c.k) < 0.0001) return;
    const target = { k, x: mx - (mx - c.x) * (k / c.k), y: my - (my - c.y) * (k / c.k) };
    if (animate) { animateCamera(target, 180); return; }
    cancelAnimationFrame(animRef.current);
    queueCamera(target);
  }, [animateCamera, queueCamera, queueCamera3D]);

  const commitZoom = useCallback(() => {
    const v = Number(zoomText);
    if (dimModeRef.current === '3d') {
      if (!isFinite(v) || zoomText.trim() === '' || v <= 0) {
        setZoomText(String(Math.round((DEFAULT_CAMERA_3D.dist / camera3DRef.current.dist) * 100)));
        return;
      }
      const nextDist = Math.max(100, Math.min(14000, DEFAULT_CAMERA_3D.dist / (v / 100)));
      queueCamera3D({ ...camera3DRef.current, dist: nextDist });
      return;
    }
    if (!isFinite(v) || zoomText.trim() === '') { setZoomText(String(Math.round(cameraRef.current.k * 100))); return; }
    const k = Math.min(4, Math.max(0.01, v / 100));
    const c = cameraRef.current;
    animateCamera({ k, x: size.w / 2 - (size.w / 2 - c.x) * (k / c.k), y: size.h / 2 - (size.h / 2 - c.y) * (k / c.k) }, 120);
    setZoomText(String(Math.round(k * 100)));
  }, [zoomText, size.w, size.h, animateCamera, queueCamera3D]);

  useEffect(() => {
    if (dimMode === '3d') {
      setZoomText(String(Math.max(1, Math.round((DEFAULT_CAMERA_3D.dist / camera3D.dist) * 100))));
    } else {
      setZoomText(String(Math.round(camera.k * 100)));
    }
  }, [camera.k, camera3D.dist, dimMode]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1;
      const dy = e.deltaY * unit;
      const factor = Math.exp(-dy * 0.0015);
      const rect = el.getBoundingClientRect();
      zoomAt(factor, e.clientX - rect.left, e.clientY - rect.top, false);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const useCanvas = dimMode === '3d' || renderMode === 'canvas' || visibleNodes.length > 1500 || (renderMode === 'auto' && visibleNodes.length > 60);
  useEffect(() => { useCanvasRef.current = useCanvas; }, [useCanvas]);

  // Mark spatial grid dirty whenever visible nodes or sizing mode change
  useEffect(() => {
    spatialDirtyRef.current = true;
  }, [visibleNodes, filters.sizeByDegree]);

  const ensureSpatialGrid = useCallback(() => {
    if (!spatialDirtyRef.current) return;
    spatialDirtyRef.current = false;
    const grid = spatialGridRef.current;
    const map = posRef.current;
    const sizeByDeg = filters.sizeByDegree;
    const fallbackX = size.w / 2;
    const fallbackY = size.h / 2;
    grid.rebuild(
      visibleNodes.length,
      (i) => map[visibleNodes[i].id]?.x ?? fallbackX,
      (i) => map[visibleNodes[i].id]?.y ?? fallbackY,
      (i) => radiusOf(visibleNodes[i], sizeByDeg),
    );
  }, [visibleNodes, filters.sizeByDegree, size.w, size.h]);

  const hitTestNode3D = useCallback((clientX: number, clientY: number): { node: GNode; scale: number; depth: number } | null => {
    const el = containerRef.current;
    if (!el || visibleNodes.length === 0) return null;
    const rect = el.getBoundingClientRect();
    return hitTest3DBuffer(proj3DBufRef.current, visibleNodes, clientX - rect.left, clientY - rect.top);
  }, [visibleNodes]);

  const hitTestNode = useCallback((clientX: number, clientY: number): GNode | null => {
    if (dimModeRef.current === '3d') {
      return hitTestNode3D(clientX, clientY)?.node ?? null;
    }
    const el = containerRef.current;
    if (!el || visibleNodes.length === 0) return null;
    const rect = el.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const cam = cameraRef.current;
    const wx = (mx - cam.x) / cam.k;
    const wy = (my - cam.y) / cam.k;
    // Strict screen-space hit-test radius so zooming out NEVER inflates node hitboxes and blocks panning!
    const screenPad = 2.5;
    const worldSearchPad = Math.min(26, Math.max(4, (14 + screenPad) / Math.max(0.25, cam.k)));
    ensureSpatialGrid();
    const idx = spatialGridRef.current.hitTest(wx, wy, worldSearchPad);
    if (idx < 0) return null;
    const candidate = visibleNodes[idx];
    const p = posRef.current[candidate.id];
    if (!p) return null;
    const sx = p.x * cam.k + cam.x;
    const sy = p.y * cam.k + cam.y;
    const sr = Math.max(5, radiusOf(candidate, filters.sizeByDegree) * cam.k) + screenPad;
    return Math.hypot(sx - mx, sy - my) <= sr ? candidate : null;
  }, [visibleNodes, ensureSpatialGrid, hitTestNode3D, filters.sizeByDegree]);

  const hitTestEdge = useCallback((clientX: number, clientY: number): GEdge | null => {
    if (dimModeRef.current === '3d') return null;
    // Skip O(E) edge hit-testing on large graphs to keep pointer movement locked at 60 FPS
    if (visibleEdges.length > 2500) return null;
    const el = containerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const cam = cameraRef.current;
    const wx = (clientX - rect.left - cam.x) / cam.k;
    const wy = (clientY - rect.top - cam.y) / cam.k;
    const tol = 8 / Math.max(0.25, cam.k);
    const tolSq = (tol * 1.6) * (tol * 1.6);
    for (let ei = 0; ei < visibleEdges.length; ei++) {
      const e = visibleEdges[ei];
      const a = posRef.current[e.source];
      const b = posRef.current[e.target];
      if (!a || !b) continue;
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const curve = (ei % 2 === 0 ? 1 : -1) * Math.min(28, len * 0.12);
      const cx = mx - (dy / len) * curve;
      const cy = my + (dx / len) * curve;
      const qx = 0.25 * a.x + 0.5 * cx + 0.25 * b.x;
      const qy = 0.25 * a.y + 0.5 * cy + 0.25 * b.y;
      const ddx = wx - qx;
      const ddy = wy - qy;
      if (ddx * ddx + ddy * ddy <= tolSq) return e;
    }
    return null;
  }, [visibleEdges]);

  const togglePinNode = useCallback((id: string) => {
    setPinnedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const paintGraphCanvas = useCallback((
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dpr: number,
    cam: { x: number; y: number; k: number },
    nodesToDraw: GNode[],
    edgesToDraw: GEdge[],
    withBackground: boolean,
  ) => {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (withBackground) {
      ctx.fillStyle = theme === 'dark' ? '#1a1816' : theme === 'sepia' ? '#f4ecd8' : '#fbf7f0';
      ctx.fillRect(0, 0, w, h);
      const step = 24 * cam.k;
      if (step >= 8) {
        ctx.fillStyle = 'rgba(150,140,120,0.25)';
        const ox = ((cam.x % step) + step) % step;
        const oy = ((cam.y % step) + step) % step;
        for (let gx = ox; gx < w; gx += step) {
          for (let gy = oy; gy < h; gy += step) {
            ctx.fillRect(gx - 0.5, gy - 0.5, 1.2, 1.2);
          }
        }
      }
    } else {
      ctx.clearRect(0, 0, w, h);
    }

    ctx.translate(cam.x, cam.y);
    ctx.scale(cam.k, cam.k);

    const isPlanetary2D = layout === 'planet' || (layout === 'custom' && customSubLayout === 'planet');

    // Draw 2D structural guides (rings / tiers / clusters) so hierarchy & dependencies are unmistakable
    const activeMeta = layoutMetaRef.current;
    const showMetaBackdrop = !isPlanetary2D && activeMeta && activeMeta.kind === (layout === 'custom' ? customSubLayout : layout);
    if (showMetaBackdrop && activeMeta) {
      const isDark = theme === 'dark';
      ctx.save();
      const labelFs = Math.max(10, Math.min(18, 12 / Math.max(0.32, cam.k)));
      if (activeMeta.kind === 'radial' && activeMeta.rings) {
        for (const ring of activeMeta.rings) {
          ctx.setLineDash(ring.isolated ? [2, 6] : [6, 6]);
          ctx.strokeStyle = ring.isolated
            ? (isDark ? 'rgba(148,163,184,0.18)' : 'rgba(100,116,139,0.22)')
            : (isDark ? 'rgba(217,119,6,0.22)' : 'rgba(217,119,6,0.28)');
          ctx.lineWidth = Math.max(0.8, 1.1 / Math.max(0.25, cam.k));
          ctx.beginPath();
          ctx.arc(activeMeta.centerX, activeMeta.centerY, ring.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = `600 ${labelFs}px system-ui, -apple-system, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillStyle = isDark ? 'rgba(226,232,240,0.52)' : 'rgba(71,85,105,0.62)';
          const cap = ring.isolated
            ? t(lang, 'Изолированные ({n})', { n: ring.count })
            : ring.tier === 0
              ? t(lang, 'Уровень 0 · Ядро')
              : t(lang, 'Уровень {t} ({n})', { t: ring.tier, n: ring.count });
          ctx.fillText(cap, activeMeta.centerX, activeMeta.centerY - ring.radius - 8);
        }
      } else if (activeMeta.kind === 'hierarchical' && activeMeta.tiers) {
        for (let ti = 0; ti < activeMeta.tiers.length; ti++) {
          const tier = activeMeta.tiers[ti];
          const bandW = Math.max(260, tier.maxX - tier.minX);
          ctx.fillStyle = tier.isolated
            ? (isDark ? 'rgba(100,116,139,0.06)' : 'rgba(100,116,139,0.05)')
            : (ti % 2 === 0 ? (isDark ? 'rgba(217,119,6,0.05)' : 'rgba(217,119,6,0.04)') : 'rgba(0,0,0,0)');
          ctx.beginPath();
          ctx.roundRect(tier.minX, tier.y - 46, bandW, 92, 14);
          ctx.fill();
          ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.16)' : 'rgba(100,116,139,0.18)';
          ctx.lineWidth = Math.max(0.7, 1 / Math.max(0.25, cam.k));
          ctx.stroke();
          ctx.font = `600 ${labelFs}px system-ui, -apple-system, sans-serif`;
          ctx.textAlign = 'left';
          ctx.fillStyle = isDark ? 'rgba(226,232,240,0.58)' : 'rgba(71,85,105,0.68)';
          const cap = tier.isolated
            ? t(lang, 'Изолированные ({n})', { n: tier.count })
            : tier.tier === 0
              ? t(lang, 'Уровень 0 · Корни')
              : ti === activeMeta.tiers.length - 1
                ? t(lang, 'Уровень {t} · Листья ({n})', { t: tier.tier, n: tier.count })
                : t(lang, 'Уровень {t} ({n})', { t: tier.tier, n: tier.count });
          ctx.fillText(cap, tier.minX + 10, tier.y - 26);
        }
      } else if (activeMeta.kind === 'clustered' && activeMeta.clusters) {
        for (let ci = 0; ci < activeMeta.clusters.length; ci++) {
          const cl = activeMeta.clusters[ci];
          if (cl.count <= 1) continue;
          const baseHex = PALETTE[cl.colorIndex % PALETTE.length];
          ctx.fillStyle = isDark ? `${baseHex}12` : `${baseHex}0d`;
          ctx.strokeStyle = isDark ? `${baseHex}44` : `${baseHex}3d`;
          ctx.lineWidth = Math.max(0.8, 1.2 / Math.max(0.25, cam.k));
          ctx.beginPath();
          ctx.arc(cl.cx, cl.cy, cl.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.font = `600 ${labelFs}px system-ui, -apple-system, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillStyle = isDark ? 'rgba(226,232,240,0.65)' : 'rgba(51,65,85,0.72)';
          const cTitle = cl.label.length > 22 ? `${cl.label.slice(0, 21)}…` : cl.label;
          ctx.fillText(`${cTitle} (${cl.count})`, cl.cx, cl.cy - cl.radius - 8);
        }
      }
      ctx.restore();
    }

    // Draw 2D planetary backdrop (atmospheres, unlimited rings, satellite orbits, planet names)
    if (isPlanetary2D && planetaryMetaRef.current && planetaryMetaRef.current.planets.length > 0) {
      const pMeta = planetaryMetaRef.current;
      const isDark = theme === 'dark';
      const hues = [32, 205, 272, 152, 345, 48];
      const multiP = pMeta.planets.length > 1;
      for (let pi = 0; pi < pMeta.planets.length; pi++) {
        const pl = pMeta.planets[pi];
        const px = pl.center.x;
        const py = pl.center.z;
        const hue = multiP ? hues[pi % hues.length] : 32;
        if (pl.showAtmosphere) {
          const grad = ctx.createRadialGradient(px - pl.baseRadius * 0.2, py - pl.baseRadius * 0.2, pl.baseRadius * 0.1, px, py, pl.baseRadius * 1.24);
          grad.addColorStop(0, `hsla(${hue}, 78%, 55%, ${isDark ? 0.18 : 0.13})`);
          grad.addColorStop(0.65, `hsla(${(hue + 35) % 360}, 70%, 58%, ${isDark ? 0.08 : 0.06})`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, pl.baseRadius * 1.24, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.2)' : 'rgba(100,116,139,0.22)';
          ctx.lineWidth = Math.max(0.8, 1.2 / Math.max(0.2, cam.k));
          ctx.beginPath();
          ctx.arc(px, py, pl.baseRadius, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Rings (0..N)
        for (let ri = 0; ri < pl.rings.length; ri++) {
          const ring = pl.rings[ri];
          const midR = (ring.inner + ring.outer) * 0.5;
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.24)' : 'rgba(100,116,139,0.24)';
          ctx.lineWidth = Math.max(0.6, 0.9 / Math.max(0.2, cam.k));
          ctx.beginPath();
          ctx.arc(px, py, ring.inner, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(px, py, ring.outer, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.strokeStyle = `hsla(${hue}, 82%, 52%, ${isDark ? 0.34 : 0.28})`;
          ctx.lineWidth = Math.max(1, 1.6 / Math.max(0.2, cam.k));
          ctx.beginPath();
          ctx.arc(px, py, midR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        // Satellite orbits & moons
        for (let si = 0; si < pl.satellites.length; si++) {
          const sat = pl.satellites[si];
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.26)' : 'rgba(100,116,139,0.28)';
          ctx.lineWidth = Math.max(0.7, 1 / Math.max(0.2, cam.k));
          ctx.beginPath();
          ctx.arc(px, py, sat.orbitRadius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          if (pl.showAtmosphere) {
            ctx.fillStyle = isDark ? 'rgba(129,140,248,0.16)' : 'rgba(99,102,241,0.12)';
            ctx.beginPath();
            ctx.arc(sat.center.x, sat.center.z, Math.max(10, sat.radius), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
        if (multiP && pl.name) {
          ctx.save();
          ctx.font = `600 ${Math.max(10, 12 / Math.max(0.35, cam.k))}px system-ui, -apple-system, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillStyle = isDark ? 'rgba(226,232,240,0.72)' : 'rgba(51,65,85,0.72)';
          ctx.fillText(pl.name, px, py - pl.baseRadius - 14);
          ctx.restore();
        }
      }
    }

    const posMap = posRef.current;
    const focus = hoverRef.current || selected;
    const isLarge = nodesToDraw.length > 260 || edgesToDraw.length > 500;
    const isHuge = nodesToDraw.length > 2500 || edgesToDraw.length > 8000;
    const labelColor = theme === 'dark' ? '#ede8e0' : '#221e1a';
    const haloColor = theme === 'dark' ? 'rgba(18,16,14,0.82)' : theme === 'sepia' ? 'rgba(244,236,216,0.9)' : 'rgba(251,247,240,0.9)';

    // World-space viewport bounds with small margin for fast AABB culling
    const invK = 1 / Math.max(0.005, cam.k);
    const pad = 80 * invK;
    const vx0 = -cam.x * invK - pad;
    const vy0 = -cam.y * invK - pad;
    const vx1 = (w - cam.x) * invK + pad;
    const vy1 = (h - cam.y) * invK + pad;

    const hasFocusDim = dimOthers && neighborIds !== null;
    const edgeBaseAlpha = hasFocusDim ? 0.1 : isHuge ? 0.28 : 0.42;

    // 1. Draw edges — batched for large graphs, respecting user's straight/curved preference
    if (isLarge) {
      const highlightEdges: Array<[GEdge, number]> = [];
      const pathEdges: Array<[GEdge, number]> = [];
      const linkColor = theme === 'dark' ? '#64748b' : '#94a3b8';
      const maxBgEdges = Math.max(6000, Math.round(45000 * (ramLimit / 100)));
      const stride = edgesToDraw.length > maxBgEdges ? Math.ceil(edgesToDraw.length / maxBgEdges) : 1;
      const batchStraight = filters.straightEdges || edgesToDraw.length > 4000;
      const trace2D = (ax: number, ay: number, bx: number, by: number, ei: number) => {
        ctx.moveTo(ax, ay);
        if (batchStraight) {
          ctx.lineTo(bx, by);
        } else {
          const dx = bx - ax;
          const dy = by - ay;
          const len = Math.hypot(dx, dy) || 1;
          const bend = ((ei & 1) === 0 ? 1 : -1) * Math.min(28, len * 0.12);
          ctx.quadraticCurveTo((ax + bx) * 0.5 - (dy / len) * bend, (ay + by) * 0.5 + (dx / len) * bend, bx, by);
        }
      };

      // Batch normal link/folder/nest edges in ONE path + ONE stroke!
      ctx.beginPath();
      let linkCount = 0;
      for (let ei = 0; ei < edgesToDraw.length; ei++) {
        const e = edgesToDraw[ei];
        const a = posMap[e.source];
        const b = posMap[e.target];
        if (!a || !b) continue;
        // Viewport AABB cull
        if ((a.x < vx0 && b.x < vx0) || (a.x > vx1 && b.x > vx1) || (a.y < vy0 && b.y < vy0) || (a.y > vy1 && b.y > vy1)) continue;
        const onPath = pathEdgeSet.size > 0 && pathEdgeSet.has(`${e.source}|${e.target}`);
        if (onPath) { pathEdges.push([e, ei]); continue; }
        if (focus !== null && (e.source === focus || e.target === focus)) { highlightEdges.push([e, ei]); continue; }
        if (e.kind === 'tag') continue;
        if (stride > 1 && (ei % stride) !== 0) continue;
        trace2D(a.x, a.y, b.x, b.y, ei);
        linkCount++;
      }
      if (linkCount > 0) {
        ctx.globalAlpha = edgeBaseAlpha;
        ctx.strokeStyle = linkColor;
        ctx.lineWidth = Math.max(0.6, Math.min(1.2, 0.9 * invK));
        ctx.stroke();
      }

      // Batch tag edges in ONE path + ONE stroke!
      if (filters.showTags) {
        ctx.beginPath();
        let tagCount = 0;
        for (let ei = 0; ei < edgesToDraw.length; ei += stride) {
          const e = edgesToDraw[ei];
          if (e.kind !== 'tag') continue;
          const a = posMap[e.source];
          const b = posMap[e.target];
          if (!a || !b) continue;
          if ((a.x < vx0 && b.x < vx0) || (a.x > vx1 && b.x > vx1) || (a.y < vy0 && b.y < vy0) || (a.y > vy1 && b.y > vy1)) continue;
          if (focus !== null && (e.source === focus || e.target === focus)) continue;
          trace2D(a.x, a.y, b.x, b.y, ei);
          tagCount++;
        }
        if (tagCount > 0) {
          ctx.globalAlpha = edgeBaseAlpha * 0.9;
          ctx.strokeStyle = '#0d9488';
          ctx.lineWidth = Math.max(0.6, Math.min(1.1, 0.85 * invK));
          ctx.stroke();
        }
      }

      if (highlightEdges.length > 0) {
        ctx.beginPath();
        for (let i = 0; i < highlightEdges.length; i++) {
          const [e, ei] = highlightEdges[i];
          const a = posMap[e.source];
          const b = posMap[e.target];
          if (!a || !b) continue;
          trace2D(a.x, a.y, b.x, b.y, ei);
        }
        ctx.globalAlpha = 0.95;
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = Math.max(1.5, Math.min(3.5, 2.2 * Math.min(1.5, invK)));
        ctx.stroke();
      }

      if (pathEdges.length > 0) {
        ctx.beginPath();
        for (let i = 0; i < pathEdges.length; i++) {
          const [e, ei] = pathEdges[i];
          const a = posMap[e.source];
          const b = posMap[e.target];
          if (!a || !b) continue;
          trace2D(a.x, a.y, b.x, b.y, ei);
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = Math.max(2.2, Math.min(4.5, 3 * Math.min(1.5, invK)));
        ctx.stroke();
      }
    } else {
      // Small/medium graph: rich curved bezier edges + optional arrows
      for (let ei = 0; ei < edgesToDraw.length; ei++) {
        const e = edgesToDraw[ei];
        const a = posMap[e.source];
        const b = posMap[e.target];
        if (!a || !b) continue;
        if ((a.x < vx0 && b.x < vx0) || (a.x > vx1 && b.x > vx1) || (a.y < vy0 && b.y < vy0) || (a.y > vy1 && b.y > vy1)) continue;
        const onPath = pathEdgeSet.size > 0 && pathEdgeSet.has(`${e.source}|${e.target}`);
        const active = onPath || (focus !== null && (e.source === focus || e.target === focus));
        const dim = hasFocusDim && neighborIds ? !(neighborIds.has(e.source) && neighborIds.has(e.target)) : false;

        ctx.globalAlpha = dim && !onPath ? 0.12 : onPath ? 1 : active ? 0.95 : 0.45;
        ctx.strokeStyle = onPath ? '#dc2626' : active ? '#d97706' : e.kind === 'tag' ? '#0d9488' : '#94a3b8';
        ctx.lineWidth = onPath ? 3 : active ? 2.2 : 1;
        if (e.kind === 'tag') ctx.setLineDash([3, 3]);
        else ctx.setLineDash([]);

        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const useStraight = filters.straightEdges;
        const curve = useStraight ? 0 : (ei % 2 === 0 ? 1 : -1) * Math.min(28, len * 0.12);
        const cx = mx - (dy / len) * curve;
        const cy = my + (dx / len) * curve;

        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        if (useStraight) ctx.lineTo(b.x, b.y);
        else ctx.quadraticCurveTo(cx, cy, b.x, b.y);
        ctx.stroke();

        if ((filters.showArrows || (mode === 'local' && dir !== 'both')) && e.kind !== 'tag') {
          const ang = useStraight ? Math.atan2(dy, dx) : Math.atan2(b.y - cy, b.x - cx);
          const targetNode = model.byId.get(e.target);
          const tr = targetNode ? radiusOf(targetNode, filters.sizeByDegree) + 2 : 8;
          const ax = b.x - Math.cos(ang) * tr;
          const ay = b.y - Math.sin(ang) * tr;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(ax - 7 * Math.cos(ang - 0.4), ay - 7 * Math.sin(ang - 0.4));
          ctx.lineTo(ax - 7 * Math.cos(ang + 0.4), ay - 7 * Math.sin(ang + 0.4));
          ctx.closePath();
          ctx.fillStyle = ctx.strokeStyle;
          ctx.fill();
        }
      }
      ctx.setLineDash([]);
    }

    // 2. Draw nodes — color-batched fast path for large circle graphs + detailed pass for special/custom nodes
    const hasCustomShapes = nodeShape !== 'circle' || Object.keys(shapeById).length > 0;
    const drawNodeBorder = !isHuge || cam.k > 0.35;
    const labelCandidates: Array<{ n: GNode; x: number; y: number; r: number; priority: number }> = [];
    const specialNodes: GNode[] = [];
    const pinnedSet = pinnedRef.current;

    if (isLarge && !hasCustomShapes && !localDepthMap) {
      // Group ordinary circle nodes by fill color & alpha bucket for minimal GPU draw calls!
      const normalByColor = new Map<string, Array<{ x: number; y: number; r: number }>>();
      const dimByColor = hasFocusDim ? new Map<string, Array<{ x: number; y: number; r: number }>>() : null;

      for (let i = 0; i < nodesToDraw.length; i++) {
        const n = nodesToDraw[i];
        const p = posMap[n.id];
        if (!p) continue;
        const r = radiusOf(n, filters.sizeByDegree);
        if (p.x + r < vx0 || p.x - r > vx1 || p.y + r < vy0 || p.y - r > vy1) continue;

        const isSel = selected === n.id;
        const isHover = hoverRef.current === n.id;
        const isPath = pathSet.size > 0 && pathSet.has(n.id);
        const isMulti = multi.size > 0 && multi.has(n.id);
        const isPinned = pinnedSet.size > 0 && pinnedSet.has(n.id);
        const isNb = neighborIds !== null && neighborIds.has(n.id) && !isSel;

        if (isSel || isHover || isPath || isMulti || isPinned || isNb || n.kind === 'ghost') {
          specialNodes.push(n);
          continue;
        }

        const color = colorOf(n, filters.colorBy, communities.get(n.id), colorGroupsRef.current);
        const isDim = hasFocusDim && neighborIds !== null && !neighborIds.has(n.id);
        const mapTarget = isDim && dimByColor ? dimByColor : normalByColor;
        let bucket = mapTarget.get(color);
        if (!bucket) { bucket = []; mapTarget.set(color, bucket); }
        bucket.push({ x: p.x, y: p.y, r });

        if (filters.showLabels && (cam.k > 0.55 || n.degree >= (isHuge ? 14 : 8))) {
          labelCandidates.push({ n, x: p.x, y: p.y, r, priority: n.degree });
        }
      }

      const drawBatches = (batches: Map<string, Array<{ x: number; y: number; r: number }>>, alpha: number) => {
        ctx.globalAlpha = alpha;
        const strokeColor = 'rgba(255,255,255,0.75)';
        for (const [color, pts] of batches) {
          ctx.beginPath();
          for (let i = 0; i < pts.length; i++) {
            const pt = pts[i];
            ctx.moveTo(pt.x + pt.r, pt.y);
            ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
          }
          ctx.fillStyle = color;
          ctx.fill();
          if (drawNodeBorder && pts.length <= 2500) {
            ctx.lineWidth = Math.min(1.5, 1.1 * invK);
            ctx.strokeStyle = strokeColor;
            ctx.stroke();
          }
        }
      };

      if (dimByColor && dimByColor.size > 0) drawBatches(dimByColor, 0.22);
      if (normalByColor.size > 0) drawBatches(normalByColor, 1);
    } else {
      for (let i = 0; i < nodesToDraw.length; i++) {
        const n = nodesToDraw[i];
        const p = posMap[n.id];
        if (!p) continue;
        const r = radiusOf(n, filters.sizeByDegree);
        if (p.x + r < vx0 || p.x - r > vx1 || p.y + r < vy0 || p.y - r > vy1) continue;
        specialNodes.push(n);
      }
    }

    // Draw special / highlighted / custom-shape nodes
    for (let i = 0; i < specialNodes.length; i++) {
      const n = specialNodes[i];
      const p = posMap[n.id];
      if (!p) continue;
      const r = radiusOf(n, filters.sizeByDegree);
      const isSel = selected === n.id;
      const isHover = hoverRef.current === n.id;
      const isNb = neighborIds?.has(n.id) && !isSel;
      const dim = hasFocusDim && neighborIds ? !neighborIds.has(n.id) : false;
      const color = colorOf(n, filters.colorBy, communities.get(n.id), colorGroupsRef.current);
      const isPath = pathSet.has(n.id);
      const isMulti = multi.has(n.id);
      const isPinned = pinnedSet.has(n.id);
      const depthVal = localDepthMap?.get(n.id);
      const depthOpacity = depthVal === undefined ? 1 : depthVal === 0 ? 1 : depthVal === 1 ? 0.95 : Math.max(0.3, 1 - (depthVal - 1) * 0.24);

      ctx.globalAlpha = (dim && !isPath ? 0.25 : 1) * depthOpacity;

      const shape = shapeById[n.id] ?? nodeShape;
      ctx.lineJoin = 'round';

      if (isSel || isHover || isNb || isPath || isMulti || isPinned || depthVal === 0) {
        traceCanvasShape(ctx, shape, p.x, p.y, r + 5);
        ctx.strokeStyle = isPath ? '#dc2626' : isMulti ? '#7c3aed' : isPinned ? '#4f46e5' : (isSel || depthVal === 0) ? '#d97706' : color;
        ctx.lineWidth = isSel || isPath || isMulti || isPinned || depthVal === 0 ? 2 : 1;
        ctx.stroke();
      }
      if (depthVal === 0) {
        traceCanvasShape(ctx, shape, p.x, p.y, r + 9);
        ctx.strokeStyle = 'rgba(217,119,6,0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      if (n.kind === 'folder') {
        traceCanvasShape(ctx, shape, p.x, p.y, r + 3.2);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      traceCanvasShape(ctx, shape, p.x, p.y, r);
      if (n.kind === 'ghost') ctx.globalAlpha *= 0.55;
      ctx.fillStyle = color;
      ctx.fill();
      if (drawNodeBorder || isSel || isHover || isPath || isPinned || n.kind === 'ghost') {
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = n.kind === 'ghost' ? '#64748b' : 'rgba(255,255,255,0.85)';
        if (n.kind === 'ghost') ctx.setLineDash([3, 2]);
        ctx.stroke();
        if (n.kind === 'ghost') ctx.setLineDash([]);
      }

      if (isPinned) {
        ctx.beginPath();
        ctx.arc(p.x + r * 0.72, p.y - r * 0.72, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = '#4f46e5';
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }

      if (filters.showLabels && (isSel || isHover || isPinned || isPath || isNb || (!isLarge && (cam.k > 0.55 || n.degree > 6)) || (isLarge && (cam.k > 0.65 || n.degree > 10)))) {
        const prio = (isSel || isHover ? 1_000_000 : isPath || isPinned ? 500_000 : isNb ? 100_000 : 0) + n.degree;
        labelCandidates.push({ n, x: p.x, y: p.y, r, priority: prio });
      }
    }

    // 3. Screen-space collision-free labels (capped to <= 120 labels per frame for razor-sharp 60 FPS!)
    if (filters.showLabels && labelCandidates.length > 0) {
      if (labelCandidates.length > 40) {
        labelCandidates.sort((a, b) => b.priority - a.priority);
      }
      const fontSize = 11 / Math.max(0.7, cam.k);
      ctx.font = `${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3 / Math.max(0.7, cam.k);
      ctx.strokeStyle = haloColor;
      ctx.fillStyle = labelColor;
      ctx.globalAlpha = 1;

      const occupied = new Set<number>();
      const cellW = 84;
      const cellH = 22;
      const maxLabels = isHuge ? 90 : 140;
      let drawn = 0;

      for (let i = 0; i < labelCandidates.length && drawn < maxLabels; i++) {
        const c = labelCandidates[i];
        const sx = c.x * cam.k + cam.x;
        const sy = (c.y + c.r + 13) * cam.k + cam.y;
        const gx = Math.floor(sx / cellW);
        const gy = Math.floor(sy / cellH);
        const key = (gx + 10000) * 20001 + (gy + 10000);
        if (c.priority < 500_000 && occupied.has(key)) continue;
        occupied.add(key);
        const rawTitle = displayTitleStr(c.n.title, lang);
        const label = rawTitle.length > 28 ? `${rawTitle.slice(0, 27)}…` : rawTitle;
        ctx.strokeText(label, c.x, c.y + c.r + 13);
        ctx.fillText(label, c.x, c.y + c.r + 13);
        drawn++;
      }
    }

    ctx.restore();
  }, [theme, selected, dimOthers, neighborIds, pathEdgeSet, pathSet, multi, mode, dir, model.byId, filters, communities, localDepthMap, shapeById, nodeShape, lang, ramLimit, layout, customSubLayout]);

  const canvasCapNodes = visibleNodes.length;

  drawCanvasRef.current = () => {
    const canvas = canvasRef.current;
    if (!canvas || !useCanvasRef.current) return;
    const dpr = Math.min(visibleNodes.length > 3000 ? 1.5 : 2, window.devicePixelRatio || 1);
    const w = Math.max(1, size.w);
    const h = Math.max(1, size.h);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (dimModeRef.current === '3d') {
      paintGraph3DCanvas({
        ctx,
        w,
        h,
        dpr,
        cam: camera3DRef.current,
        nodes: visibleNodes,
        edges: visibleEdges,
        pos3D: pos3DRef.current,
        buf: proj3DBufRef.current,
        theme,
        withBackground: false,
        selected,
        hover: hoverRef.current,
        dimOthers,
        neighborIds,
        pathSet,
        pathEdgeSet,
        multi,
        pinned: pinnedRef.current,
        showLabels: filters.showLabels,
        showTags: filters.showTags,
        showArrows: filters.showArrows,
        straightEdges: filters.straightEdges,
        sizeByDegree: filters.sizeByDegree,
        nodeShape,
        shapeById,
        planetMeta: null,
        planetConfig,
        planetaryMeta: (layout3D === 'planet' || (layout3D === 'custom3d' && customSubLayout3D === 'planet')) ? planetaryMetaRef.current : null,
        ramLimit,
        getNodeColor: (n) => colorOf(n, filters.colorBy, communities.get(n.id), colorGroupsRef.current),
        getNodeRadius: (n) => radiusOf(n, filters.sizeByDegree),
        getNodeTitle: (n) => displayTitleStr(n.title, lang),
        traceShape: traceCanvasShape,
      });
      return;
    }
    paintGraphCanvas(ctx, w, h, dpr, cameraRef.current, visibleNodes, visibleEdges, false);
  };

  // Sub-millisecond Canvas Minimap renderer (handles 50,000+ nodes effortlessly!)
  const minimapBoundsRef = useRef({ minX: 0, minY: 0, sc: 1, ox: 0, oy: 0 });
  drawMinimapRef.current = () => {
    const mc = minimapCanvasRef.current;
    if (!mc || !showMinimap) return;
    const ns = visibleNodes;
    const mw = 190;
    const mh = 130;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (mc.width !== Math.round(mw * dpr) || mc.height !== Math.round(mh * dpr)) {
      mc.width = Math.round(mw * dpr);
      mc.height = Math.round(mh * dpr);
    }
    const ctx = mc.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, mw, mh);
    if (!ns.length) { ctx.restore(); return; }

    const map = posRef.current;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < ns.length; i++) {
      const p = map[ns[i].id];
      if (!p) continue;
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    if (!isFinite(minX)) { ctx.restore(); return; }
    const bw = Math.max(1, maxX - minX);
    const bh = Math.max(1, maxY - minY);
    const pad = 10;
    const sc = Math.min((mw - pad * 2) / bw, (mh - pad * 2) / bh);
    const ox = (mw - bw * sc) * 0.5 - minX * sc;
    const oy = (mh - bh * sc) * 0.5 - minY * sc;
    minimapBoundsRef.current = { minX, minY, sc, ox, oy };

    // Sample edges cleanly so minimap always stays < 1ms
    const edgeStride = Math.max(1, Math.ceil(visibleEdges.length / 2500));
    ctx.beginPath();
    for (let i = 0; i < visibleEdges.length; i += edgeStride) {
      const e = visibleEdges[i];
      const a = map[e.source];
      const b = map[e.target];
      if (!a || !b) continue;
      ctx.moveTo(a.x * sc + ox, a.y * sc + oy);
      ctx.lineTo(b.x * sc + ox, b.y * sc + oy);
    }
    ctx.strokeStyle = 'rgba(148,163,184,0.35)';
    ctx.lineWidth = 0.6;
    ctx.stroke();

    const nodeStride = Math.max(1, Math.ceil(ns.length / 4000));
    const dotR = ns.length > 1000 ? 1.4 : 2.1;
    for (let i = 0; i < ns.length; i += nodeStride) {
      const n = ns[i];
      const p = map[n.id];
      if (!p) continue;
      ctx.fillStyle = colorOf(n, filters.colorBy, communities.get(n.id), colorGroupsRef.current);
      ctx.fillRect(p.x * sc + ox - dotR * 0.5, p.y * sc + oy - dotR * 0.5, dotR, dotR);
    }

    const cam = cameraRef.current;
    const vx = -cam.x / cam.k;
    const vy = -cam.y / cam.k;
    const vw = size.w / cam.k;
    const vh = size.h / cam.k;
    ctx.fillStyle = 'rgba(217,119,6,0.12)';
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 1.2;
    ctx.fillRect(vx * sc + ox, vy * sc + oy, vw * sc, vh * sc);
    ctx.strokeRect(vx * sc + ox, vy * sc + oy, vw * sc, vh * sc);
    ctx.restore();
  };

  useEffect(() => {
    if (useCanvas) drawCanvasRef.current();
    if (showMinimap) drawMinimapRef.current();
  }, [useCanvas, showMinimap, visibleNodes, visibleEdges, size.w, size.h, dimMode, layout, customSubLayout, layout3D, customSubLayout3D, planetConfig, planetarySystem, invertDrag3D, theme, selected, hover, dimOthers, multi, pathSet, pathEdgeSet, filters, nodeShape, shapeById, camera, camera3D, renderTick, ramLimit]);

  const onBgDown = (e: RPointerEvent) => {
    if (dimModeRef.current === '3d') {
      if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
      cancelAnimationFrame(animRef.current);
      cancelAnimationFrame(anim3DRaf.current);
      setMenu(null);
      setCanvasMenu(null);
      if (e.button === 0 && !e.shiftKey) {
        const hit3D = hitTestNode3D(e.clientX, e.clientY);
        if (hit3D) {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          setSelected(hit3D.node.id);
          const p = pos3DRef.current[hit3D.node.id] || { x: 0, y: 0, z: 0 };
          const groupOrigins: Record<string, Pt3D> = {};
          const groupIds = multi.size >= 2 && multi.has(hit3D.node.id) ? [...multi] : [hit3D.node.id];
          for (const gid of groupIds) {
            const gp = pos3DRef.current[gid];
            if (gp) groupOrigins[gid] = { ...gp };
          }
          nodeMoved.current = false;
          drag3DRef.current = {
            id: hit3D.node.id,
            sx: e.clientX,
            sy: e.clientY,
            ox: p.x,
            oy: p.y,
            oz: p.z,
            scale: hit3D.scale,
            groupOrigins,
          };
          return;
        }
        setSelected(null);
        setMulti(new Set());
      }
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      const isPan = e.shiftKey || e.button === 1 || e.button === 2;
      const c3 = camera3DRef.current;
      orbit3DRef.current = {
        mode: isPan ? 'pan' : 'orbit',
        sx: e.clientX,
        sy: e.clientY,
        yaw: c3.yaw,
        pitch: c3.pitch,
        panX: c3.panX,
        panY: c3.panY,
        moved: false,
      };
      return;
    }
    if (e.button === 1 || e.button === 2) {
      e.preventDefault();
      cancelAnimationFrame(animRef.current);
      setMenu(null);
      setCanvasMenu(null);
      rightPanRef.current = { moved: false };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      panRef.current = { sx: e.clientX, sy: e.clientY, ox: cameraRef.current.x, oy: cameraRef.current.y };
      return;
    }
    if (e.button !== 0) return;
    cancelAnimationFrame(animRef.current);
    setMenu(null);
    setCanvasMenu(null);
    if (panToolRef.current || spacePanRef.current || e.altKey) {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      panRef.current = { sx: e.clientX, sy: e.clientY, ox: cameraRef.current.x, oy: cameraRef.current.y };
      return;
    }
    if (e.shiftKey) {
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        marqueeRef.current = { sx, sy, cx: sx, cy: sy };
        setMarqueeRect({ x: sx, y: sy, w: 0, h: 0 });
        return;
      }
    }
    if (useCanvas) {
      const hit = hitTestNode(e.clientX, e.clientY);
      if (hit) {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        setSelected(hit.id);
        const p = posRef.current[hit.id] || { x: 0, y: 0 };
        const groupOrigins: Record<string, Pt> = {};
        const groupIds = multi.size >= 2 && multi.has(hit.id) ? [...multi] : [hit.id];
        for (const gid of groupIds) {
          const gp = posRef.current[gid];
          if (gp) groupOrigins[gid] = { ...gp };
        }
        nodeMoved.current = false;
        dragRef.current = { id: hit.id, sx: e.clientX, sy: e.clientY, ox: p.x, oy: p.y, groupOrigins };
        if (layout === 'force' && physics.gravity > 0 && !pinnedRef.current.has(hit.id)) {
          alphaRef.current = Math.max(alphaRef.current, 0.4);
          setRunning(true);
        }
        return;
      }
      setSelected(null);
      setMulti(new Set());
    }
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    panRef.current = { sx: e.clientX, sy: e.clientY, ox: cameraRef.current.x, oy: cameraRef.current.y };
  };

  const onNodeDown = (e: RPointerEvent, n: GNode) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSelected(n.id);
    const p = posRef.current[n.id] || { x: 0, y: 0 };
    const groupOrigins: Record<string, Pt> = {};
    const groupIds = multi.size >= 2 && multi.has(n.id) ? [...multi] : [n.id];
    for (const gid of groupIds) {
      const gp = posRef.current[gid];
      if (gp) groupOrigins[gid] = { ...gp };
    }
    nodeMoved.current = false;
    dragRef.current = { id: n.id, sx: e.clientX, sy: e.clientY, ox: p.x, oy: p.y, groupOrigins };
    if (layout === 'force' && physics.gravity > 0) {
      alphaRef.current = Math.max(alphaRef.current, 0.4);
      setRunning(true);
    }
  };

  const moveRaf = useRef(0);
  const pointerRaf = useRef(0);
  const hoverRef = useRef<string | null>(null);
  const hoverEdgeRef = useRef<string | null>(null);
  useEffect(() => { hoverRef.current = hover; }, [hover]);
  useEffect(() => { hoverEdgeRef.current = hoverEdge; }, [hoverEdge]);

  useEffect(() => () => {
    if (moveRaf.current) cancelAnimationFrame(moveRaf.current);
    if (pointerRaf.current) cancelAnimationFrame(pointerRaf.current);
  }, []);

  const onMove = (e: RPointerEvent) => {
    if (dimModeRef.current === '3d') {
      if (drag3DRef.current) {
        const d = drag3DRef.current;
        const dxScreen = e.clientX - d.sx;
        const dyScreen = e.clientY - d.sy;
        if (Math.abs(dxScreen) + Math.abs(dyScreen) > 2) nodeMoved.current = true;
        const delta3D = unprojectDelta3D(dxScreen, dyScreen, d.scale, camera3DRef.current);
        for (const [gid, orig] of Object.entries(d.groupOrigins)) {
          const nextPt: Pt3D = { x: orig.x + delta3D.x, y: orig.y + delta3D.y, z: orig.z + delta3D.z };
          pos3DRef.current[gid] = nextPt;
          userMoved3DRef.current[gid] = { ...nextPt };
          customPositions3DRef.current[gid] = { ...nextPt };
        }
        if (!moveRaf.current) {
          moveRaf.current = requestAnimationFrame(() => {
            moveRaf.current = 0;
            drawCanvasRef.current();
          });
        }
        return;
      }
      if (orbit3DRef.current) {
        const o = orbit3DRef.current;
        const dx = e.clientX - o.sx;
        const dy = e.clientY - o.sy;
        if (Math.abs(dx) + Math.abs(dy) > 3) o.moved = true;
        if (o.mode === 'pan') {
          queueCamera3D({ ...camera3DRef.current, panX: o.panX + dx, panY: o.panY + dy });
        } else {
          const yawDir = invertDrag3DRef.current ? 1 : -1;
          const nextYaw = o.yaw + dx * 0.0072 * yawDir;
          const nextPitch = Math.max(-1.48, Math.min(1.48, o.pitch + dy * 0.0072));
          queueCamera3D({ ...camera3DRef.current, yaw: nextYaw, pitch: nextPitch });
        }
        return;
      }
      const hit3 = hitTestNode3D(e.clientX, e.clientY);
      const nextH3 = hit3?.node.id ?? null;
      if (nextH3 !== hoverRef.current) {
        hoverRef.current = nextH3;
        setHover(nextH3);
        drawCanvasRef.current();
      }
      if (nextH3) {
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect && !pointerRaf.current) {
          const px = e.clientX - rect.left;
          const py = e.clientY - rect.top;
          pointerRaf.current = requestAnimationFrame(() => {
            pointerRaf.current = 0;
            setPointer({ x: px, y: py });
          });
        }
      }
      return;
    }
    let nextHover = hoverRef.current;
    let nextHoverEdge = hoverEdgeRef.current;
    if (useCanvas && !dragRef.current && !panRef.current) {
      const hitN = hitTestNode(e.clientX, e.clientY);
      nextHover = hitN?.id ?? null;
      if (nextHover !== hoverRef.current) {
        hoverRef.current = nextHover;
        setHover(nextHover);
        drawCanvasRef.current();
      }
      if (!nextHover) {
        const hitE = hitTestEdge(e.clientX, e.clientY);
        nextHoverEdge = hitE?.id ?? null;
        if (nextHoverEdge !== hoverEdgeRef.current) {
          hoverEdgeRef.current = nextHoverEdge;
          setHoverEdge(nextHoverEdge);
        }
      } else if (hoverEdgeRef.current !== null) {
        hoverEdgeRef.current = null;
        nextHoverEdge = null;
        setHoverEdge(null);
      }
    }
    // Only update pointer React state when a hover tooltip is actually visible!
    if (nextHover || nextHoverEdge) {
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) {
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        if (!pointerRaf.current) {
          pointerRaf.current = requestAnimationFrame(() => {
            pointerRaf.current = 0;
            setPointer({ x: px, y: py });
          });
        }
      }
    }
    if (marqueeRef.current) {
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) {
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        marqueeRef.current.cx = cx;
        marqueeRef.current.cy = cy;
        setMarqueeRect({
          x: Math.min(marqueeRef.current.sx, cx),
          y: Math.min(marqueeRef.current.sy, cy),
          w: Math.abs(cx - marqueeRef.current.sx),
          h: Math.abs(cy - marqueeRef.current.sy),
        });
      }
      return;
    }
    if (dragRef.current) {
      const d = dragRef.current;
      if (Math.abs(e.clientX - d.sx) + Math.abs(e.clientY - d.sy) > 2) nodeMoved.current = true;
      const k = cameraRef.current.k;
      const dxW = (e.clientX - d.sx) / k;
      const dyW = (e.clientY - d.sy) / k;
      for (const [gid, orig] of Object.entries(d.groupOrigins)) {
        const nextPt = { x: orig.x + dxW, y: orig.y + dyW };
        posRef.current[gid] = nextPt;
        if (layout === 'custom' || layout === 'planet') {
          customPositionsRef.current[gid] = nextPt;
        }
      }
      spatialDirtyRef.current = true;
      const wIdx = workerIdxByIdRef.current.get(d.id);
      const forceModeActive = layout === 'force' || (layout === 'custom' && customSubLayout === 'force');
      if (wIdx !== undefined && workerRef.current) {
        const lead = posRef.current[d.id];
        if (lead) {
          workerRef.current.update({
            dragIdx: wIdx,
            dragX: lead.x,
            dragY: lead.y,
            ...(forceModeActive ? { alpha: 0.45 } : {}),
          });
        }
      } else if (forceModeActive && !running) {
        setRunning(true);
        setSimGeneration((g) => g + 1);
      }
      if (!moveRaf.current) {
        moveRaf.current = requestAnimationFrame(() => {
          moveRaf.current = 0;
          if (useCanvasRef.current) { drawCanvasRef.current(); drawMinimapRef.current(); }
          else force();
        });
      }
    } else if (panRef.current) {
      const p = panRef.current;
      if (Math.abs(e.clientX - p.sx) + Math.abs(e.clientY - p.sy) > 5) {
        rightPanRef.current.moved = true;
      }
      const c = { ...cameraRef.current, x: p.ox + (e.clientX - p.sx), y: p.oy + (e.clientY - p.sy) };
      queueCamera(c);
    }
  };

  const onUp = (e: RPointerEvent) => {
    if (marqueeRef.current) {
      try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch {}
      const m = marqueeRef.current;
      marqueeRef.current = null;
      setMarqueeRect(null);
      const x0 = Math.min(m.sx, m.cx);
      const y0 = Math.min(m.sy, m.cy);
      const x1 = Math.max(m.sx, m.cx);
      const y1 = Math.max(m.sy, m.cy);
      if (x1 - x0 > 6 || y1 - y0 > 6) {
        const cam = cameraRef.current;
        const picked = new Set<string>();
        for (let i = 0; i < visibleNodes.length; i++) {
          const n = visibleNodes[i];
          const p = posRef.current[n.id];
          if (!p) continue;
          const sx = p.x * cam.k + cam.x;
          const sy = p.y * cam.k + cam.y;
          if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) picked.add(n.id);
        }
        setMulti(picked);
        if (picked.size > 0) {
          setSelected([...picked][0]);
          setToast(t(lang, 'Выбрано: {n}', { n: picked.size }));
        }
      }
      return;
    }
    if (drag3DRef.current) {
      const movedId = drag3DRef.current.id;
      const beforeMap = drag3DRef.current.groupOrigins;
      try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch {}
      if (nodeMoved.current && pos3DRef.current[movedId]) {
        const afterMap: Record<string, Pt3D> = {};
        for (const gid of Object.keys(beforeMap)) {
          if (pos3DRef.current[gid]) {
            const pt = { ...pos3DRef.current[gid] };
            afterMap[gid] = pt;
            userMoved3DRef.current[gid] = pt;
            customPositions3DRef.current[gid] = pt;
          }
        }
        pushHistory(
          () => {
            for (const [gid, pt] of Object.entries(beforeMap)) {
              pos3DRef.current[gid] = { ...pt };
              userMoved3DRef.current[gid] = { ...pt };
              customPositions3DRef.current[gid] = { ...pt };
            }
            drawCanvasRef.current();
            schedulePersist3D(layout3D, planetConfig, camera3DRef.current);
          },
          () => {
            for (const [gid, pt] of Object.entries(afterMap)) {
              pos3DRef.current[gid] = { ...pt };
              userMoved3DRef.current[gid] = { ...pt };
              customPositions3DRef.current[gid] = { ...pt };
            }
            drawCanvasRef.current();
            schedulePersist3D(layout3D, planetConfig, camera3DRef.current);
          },
        );
        const savedPt = afterMap[movedId] || { ...pos3DRef.current[movedId] };
        setUserMoved3DCount(Object.keys(userMoved3DRef.current).length);
        // Auto-switch to custom3d keeping planetary backdrop if dragged outside planet bounds
        let nextLayout3D = layout3D;
        let nextSub3D = customSubLayout3D;
        if (layout3D === 'planet' && isNodeOutsidePlanetBounds(movedId, savedPt, planetaryMetaRef.current, true)) {
          nextLayout3D = 'custom3d';
          nextSub3D = 'planet';
          customPositions3DRef.current = { ...pos3DRef.current };
          setLayout3D('custom3d');
          setCustomSubLayout3D('planet');
          setToast(t(lang, 'Узел вышел за границы планеты — включена настраиваемая раскладка'));
        }
        // Save immediately so user 3D node placements survive switching to 2D or closing the app!
        persist3DNow(nextLayout3D, planetConfig, camera3DRef.current, nextSub3D, invertDrag3DRef.current, planetarySystemRef.current);
      }
      drag3DRef.current = null;
      return;
    }
    if (orbit3DRef.current) {
      const hadRightDrag = orbit3DRef.current.moved && orbit3DRef.current.mode === 'pan';
      try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch {}
      orbit3DRef.current = null;
      if (hadRightDrag) {
        suppressNextContextMenuRef.current = true;
        setTimeout(() => { suppressNextContextMenuRef.current = false; }, 120);
      }
      persist3DNow(layout3D, planetConfig, camera3DRef.current);
      return;
    }
    if (dragRef.current) {
      const movedId = dragRef.current.id;
      const beforeMap = dragRef.current.groupOrigins;
      try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch {}
      if (workerRef.current) workerRef.current.update({ dragIdx: -1 });
      if (nodeMoved.current && posRef.current[movedId]) {
        const afterMap: Record<string, Pt> = {};
        for (const gid of Object.keys(beforeMap)) {
          if (posRef.current[gid]) {
            const pt = { ...posRef.current[gid] };
            afterMap[gid] = pt;
            userModified2DRef.current.add(gid);
            customPositionsRef.current[gid] = pt;
          }
        }
        setUserModified2DCount(userModified2DRef.current.size);
        pushHistory(
          () => {
            for (const [gid, pt] of Object.entries(beforeMap)) {
              posRef.current[gid] = { ...pt };
              customPositionsRef.current[gid] = { ...pt };
            }
            spatialDirtyRef.current = true;
            if (useCanvasRef.current) { drawCanvasRef.current(); drawMinimapRef.current(); }
            else force();
          },
          () => {
            for (const [gid, pt] of Object.entries(afterMap)) {
              posRef.current[gid] = { ...pt };
              customPositionsRef.current[gid] = { ...pt };
            }
            spatialDirtyRef.current = true;
            if (useCanvasRef.current) { drawCanvasRef.current(); drawMinimapRef.current(); }
            else force();
          },
        );
        if (layout === 'planet' && isNodeOutsidePlanetBounds(movedId, posRef.current[movedId], planetaryMetaRef.current, false)) {
          customPositionsRef.current = { ...posRef.current };
          setLayout('custom');
          setCustomSubLayout('planet');
          setToast(t(lang, 'Узел вышел за границы планеты — включена настраиваемая раскладка'));
        }
      }
      if (layout === 'force' && physics.gravity > 0) {
        alphaRef.current = Math.max(alphaRef.current, 0.3);
        setRunning(true);
      }
    }
    if (panRef.current && rightPanRef.current.moved) {
      suppressNextContextMenuRef.current = true;
      setTimeout(() => { suppressNextContextMenuRef.current = false; }, 120);
    }
    rightPanRef.current.moved = false;
    dragRef.current = null;
    panRef.current = null;
  };

  const addLinkToCurrent = (targetTitle: string) => {
    if (!currentNode) return;
    const link = `[[${targetTitle}]]`;
    if (currentNode.content.includes(link)) return;
    const prev = currentNode.content;
    const next = `${prev}${prev.endsWith('\n') || !prev ? '' : '\n'}${link}\n`;
    updateNode(currentNode.id, { content: next });
    void saveProject();
    pushHistory(() => updateNode(currentNode.id, { content: prev }), () => updateNode(currentNode.id, { content: next }));
    setMenu(null);
  };

  const applyPlanetarySystem = (nextCfg: PlanetarySystemConfig, relayoutNodes = true, is3DTrigger = dimModeRef.current === '3d') => {
    const clean = sanitizePlanetarySystem(nextCfg);
    planetarySystemRef.current = clean;
    setPlanetarySystem(clean);
    const computed = computePlanetarySystem(model, communities, clean);
    planetaryMetaRef.current = computed.meta;

    if (relayoutNodes) {
      const pinned = pinnedRef.current;
      // Update 2D positions for unpinned nodes when in 2D planet mode (or when explicitly relayouting)
      if (!is3DTrigger || layout === 'planet') {
        for (const [id, pt] of Object.entries(computed.positions2D)) {
          if (pinned.has(id)) continue;
          posRef.current[id] = { ...pt };
          customPositionsRef.current[id] = { ...pt };
        }
        spatialDirtyRef.current = true;
      }
      // Update 3D positions for unpinned nodes when in 3D planet mode
      if (is3DTrigger || layout3D === 'planet') {
        for (const [id, pt] of Object.entries(computed.positions3D)) {
          if (pinned.has(id)) continue;
          pos3DRef.current[id] = { ...pt };
          customPositions3DRef.current[id] = { ...pt };
          delete userMoved3DRef.current[id];
        }
        setUserMoved3DCount(Object.keys(userMoved3DRef.current).length);
      }
      if (is3DTrigger) {
        let maxR = 140;
        for (const p of Object.values(pos3DRef.current)) {
          const r = Math.hypot(p.x, p.y, p.z);
          if (r > maxR) maxR = r;
        }
        const minDim = Math.max(240, Math.min(size.w, size.h));
        const dist = Math.max(260, Math.min(12000, (maxR * DEFAULT_CAMERA_3D.fov) / (minDim * 0.36) + maxR * 0.35));
        queueCamera3D({ ...camera3DRef.current, dist, panX: 0, panY: 0 });
      } else {
        fitBounds2D(posRef.current);
      }
    }
    schedulePersist3D(layout3D, planetConfig, camera3DRef.current, customSubLayout3D, invertDrag3DRef.current, clean);
    drawCanvasRef.current();
    force();
  };

  const applyPlanetPreset = (presetId: PlanetPresetId) => {
    const next = buildPlanetPreset(presetId, model, communities);
    applyPlanetarySystem(next, true, dimModeRef.current === '3d');
  };

  const toggleInvertDrag3D = (val: boolean) => {
    invertDrag3DRef.current = val;
    setInvertDrag3D(val);
    persist3DNow(layout3D, planetConfig, camera3DRef.current, customSubLayout3D, val, planetarySystemRef.current);
  };

  const pinModifiedNodes = () => {
    const next = new Set(pinnedRef.current);
    let added = 0;
    for (const id of userModified2DRef.current) {
      if (!next.has(id)) { next.add(id); added++; }
    }
    for (const id of Object.keys(userMoved3DRef.current)) {
      if (!next.has(id)) { next.add(id); added++; }
    }
    pinnedRef.current = next;
    setPinnedNodes(next);
    setToast(t(lang, 'Закреплено изменённых узлов: {n}', { n: added }));
  };

  const rememberCurrentPositions = () => {
    customPositionsRef.current = { ...posRef.current };
    customPositions3DRef.current = { ...pos3DRef.current };
    const graphPositions: Record<string, { x: number; y: number; z?: number }> = {};
    for (const n of model.nodes) {
      const p2 = posRef.current[n.id];
      const p3 = pos3DRef.current[n.id];
      if (p2 && Number.isFinite(p2.x) && Number.isFinite(p2.y)) {
        graphPositions[n.id] = {
          x: Math.round(p2.x * 100) / 100,
          y: Math.round(p2.y * 100) / 100,
          ...(p3 && Number.isFinite(p3.z) ? { z: Math.round(p3.z * 100) / 100 } : {}),
        };
      } else if (p3 && Number.isFinite(p3.x) && Number.isFinite(p3.y)) {
        graphPositions[n.id] = {
          x: Math.round(p3.x * 100) / 100,
          y: Math.round(p3.y * 100) / 100,
          z: Math.round(p3.z * 100) / 100,
        };
      }
    }
    updateProject({ graphPositions });
    void saveProject();
    persist3DNow(layout3D, planetConfig, camera3DRef.current, customSubLayout3D, invertDrag3DRef.current, planetarySystemRef.current);
    setToast(t(lang, 'Расстановка узлов сохранена'));
  };

  const applySubLayoutToUnpinned = (is3DMode: boolean) => {
    const pinned = pinnedRef.current;
    if (is3DMode) {
      if (customSubLayout3D === 'planet') {
        applyPlanetarySystem(planetarySystemRef.current, true, true);
        return;
      }
      if (customSubLayout3D === 'force3d') {
        alpha3DRef.current = 1;
        setRunning3D(true);
        return;
      }
      const targetKind: Layout3DKind = customSubLayout3D === 'custom3d' ? 'clusters3d' : customSubLayout3D;
      const { positions } = computeLayout3D(model, targetKind, communities, planetConfig);
      for (const [id, pt] of Object.entries(positions)) {
        if (pinned.has(id)) continue;
        pos3DRef.current[id] = { ...pt };
        customPositions3DRef.current[id] = { ...pt };
        delete userMoved3DRef.current[id];
      }
      setUserMoved3DCount(Object.keys(userMoved3DRef.current).length);
      persist3DNow(layout3D, planetConfig, camera3DRef.current, customSubLayout3D, invertDrag3DRef.current, planetarySystemRef.current);
      drawCanvasRef.current();
      return;
    }
    if (customSubLayout === 'planet') {
      applyPlanetarySystem(planetarySystemRef.current, true, false);
      return;
    }
    if (customSubLayout === 'force') {
      reheatForce();
      return;
    }
    const targetKind: LayoutKind = customSubLayout === 'custom' ? 'clustered' : customSubLayout;
    const res = computeLayout(model, targetKind, size.w, size.h, selected || localCenter || currentNode?.id || null, communities);
    for (const [id, pt] of Object.entries(res)) {
      if (pinned.has(id)) continue;
      posRef.current[id] = { ...pt };
      customPositionsRef.current[id] = { ...pt };
    }
    spatialDirtyRef.current = true;
    alphaRef.current = 0;
    setRunning(false);
    fitBounds2D(posRef.current);
    force();
  };

  const applyLayout3D = (kind: Layout3DKind, customPlanet?: PlanetConfig) => {
    const activePlanet = customPlanet ?? planetConfig;
    if (layout3D === 'custom3d' && kind !== 'custom3d') {
      customPositions3DRef.current = { ...pos3DRef.current };
    }
    setLayout3D(kind);
    if (kind === 'custom3d') {
      if (customSubLayout3D === 'planet') {
        const ps = computePlanetarySystem(model, communities, planetarySystemRef.current);
        planetaryMetaRef.current = ps.meta;
      } else {
        planetaryMetaRef.current = null;
      }
      planetMetaRef.current = null;
      if (Object.keys(customPositions3DRef.current).length > 0) {
        pos3DRef.current = { ...pos3DRef.current, ...customPositions3DRef.current };
      }
      setRunning3D(false);
      persist3DNow(kind, activePlanet, camera3DRef.current, customSubLayout3D, invertDrag3DRef.current, planetarySystemRef.current);
      drawCanvasRef.current();
      return;
    }
    if (kind === 'planet') {
      const ps = computePlanetarySystem(model, communities, planetarySystemRef.current);
      planetaryMetaRef.current = ps.meta;
      planetMetaRef.current = null;
      pos3DRef.current = { ...ps.positions3D };
      userMoved3DRef.current = {};
      setUserMoved3DCount(0);
      setRunning3D(false);
      persist3DNow(kind, activePlanet, camera3DRef.current, customSubLayout3D, invertDrag3DRef.current, planetarySystemRef.current);
      drawCanvasRef.current();
      let maxR = 140;
      for (const p of Object.values(ps.positions3D)) {
        const r = Math.hypot(p.x, p.y, p.z);
        if (r > maxR) maxR = r;
      }
      const minDim = Math.max(240, Math.min(size.w, size.h));
      const dist = Math.max(260, Math.min(12000, (maxR * DEFAULT_CAMERA_3D.fov) / (minDim * 0.36) + maxR * 0.35));
      queueCamera3D({ ...camera3DRef.current, dist, panX: 0, panY: 0 });
      return;
    }
    const { positions } = computeLayout3D(model, kind, communities, activePlanet);
    planetaryMetaRef.current = null;
    planetMetaRef.current = null;
    pos3DRef.current = { ...positions };
    // Choosing a fresh algorithmic 3D layout resets per-node manual overrides to match the new shape
    userMoved3DRef.current = {};
    setUserMoved3DCount(0);
    if (kind === 'force3d') {
      alpha3DRef.current = 1;
      setRunning3D(true);
    } else {
      setRunning3D(false);
    }
    persist3DNow(kind, activePlanet, camera3DRef.current, customSubLayout3D, invertDrag3DRef.current, planetarySystemRef.current);
    drawCanvasRef.current();
    let maxR = 130;
    for (const p of Object.values(positions)) {
      const r = Math.hypot(p.x, p.y, p.z);
      if (r > maxR) maxR = r;
    }
    const minDim = Math.max(240, Math.min(size.w, size.h));
    const dist = Math.max(240, Math.min(12000, (maxR * DEFAULT_CAMERA_3D.fov) / (minDim * 0.36) + maxR * 0.35));
    queueCamera3D({ ...camera3DRef.current, dist, panX: 0, panY: 0 });
  };

  const updatePlanetConfig = (patch: Partial<PlanetConfig>, relayout = true) => {
    const next: PlanetConfig = { ...planetConfig, ...patch };
    if (patch.shape === 'ringed') next.hasRings = true;
    setPlanetConfig(next);
    if (patch.autoRotate !== undefined) {
      const nextPS = { ...planetarySystemRef.current, autoRotate: patch.autoRotate };
      planetarySystemRef.current = nextPS;
      setPlanetarySystem(nextPS);
    }
    if (relayout && layout3D === 'planet') {
      applyLayout3D('planet', next);
    } else {
      if (layout3D === 'planet') {
        const { meta } = computePlanetLayout3D(model, communities, next);
        planetMetaRef.current = meta;
      }
      persist3DNow(layout3D, next, camera3DRef.current, customSubLayout3D, invertDrag3DRef.current, planetarySystemRef.current);
      drawCanvasRef.current();
    }
  };

  const resetUserMoves3D = () => {
    userMoved3DRef.current = {};
    setUserMoved3DCount(0);
    applyLayout3D(layout3D === 'custom3d' ? customSubLayout3D : layout3D);
    setToast(t(lang, '3D-позиции сброшены к раскладке'));
  };

  const customPositionsRef = useRef<Record<string, Pt>>({});

  const applyLayout = (kind: LayoutKind) => {
    // Save custom positions before switching away
    if (layout === 'custom' && kind !== 'custom') {
      customPositionsRef.current = { ...posRef.current };
    }
    setLayout(kind);
    setMulti(new Set());
    if (kind === 'force') { planetaryMetaRef.current = null; reheatForce(); force(); return; }
    if (kind === 'custom') {
      if (customSubLayout === 'planet') {
        const ps = computePlanetarySystem(model, communities, planetarySystemRef.current);
        planetaryMetaRef.current = ps.meta;
      } else {
        planetaryMetaRef.current = null;
      }
      // Restore saved custom positions
      if (Object.keys(customPositionsRef.current).length > 0) {
        posRef.current = { ...posRef.current, ...customPositionsRef.current };
      }
      alphaRef.current = 0;
      setRunning(false);
      force();
      return;
    }
    if (kind === 'planet') {
      const ps = computePlanetarySystem(model, communities, planetarySystemRef.current);
      planetaryMetaRef.current = ps.meta;
      posRef.current = { ...posRef.current, ...ps.positions2D };
      spatialDirtyRef.current = true;
      alphaRef.current = 0;
      setRunning(false);
      fitBounds2D(posRef.current);
      force();
      return;
    }
    planetaryMetaRef.current = null;
    const centerId = selected || localCenter || currentNode?.id || null;
    // Offload large structural layouts (radial / hierarchical / clustered) to native Rust for 5k-10k node speed!
    if (rustBridge.isAvailable() && model.nodes.length >= 250 && (kind === 'radial' || kind === 'hierarchical' || kind === 'clustered')) {
      const idxMap = new Map<string, number>();
      const nodeKinds = new Array<number>(model.nodes.length);
      const commIds = new Array<number>(model.nodes.length);
      let centerIdx = -1;
      for (let i = 0; i < model.nodes.length; i++) {
        const n = model.nodes[i];
        idxMap.set(n.id, i);
        nodeKinds[i] = n.kind === 'folder' ? 1 : n.kind === 'tag' ? 2 : n.kind === 'ghost' ? 3 : 0;
        commIds[i] = communities.get(n.id) ?? 0;
        if (centerId && n.id === centerId) centerIdx = i;
      }
      const edgeSrc: number[] = [];
      const edgeDst: number[] = [];
      for (let i = 0; i < model.edges.length; i++) {
        const e = model.edges[i];
        const s = idxMap.get(e.source);
        const d = idxMap.get(e.target);
        if (s !== undefined && d !== undefined) {
          edgeSrc.push(s);
          edgeDst.push(d);
        }
      }
      void rustBridge.computeStructuralLayoutNative({
        kind,
        nodeCount: model.nodes.length,
        nodeKinds,
        edgeSrc,
        edgeDst,
        communityIds: commIds,
        centerIdx,
        width: size.w,
        height: size.h,
      }).then((nativeRes) => {
        if (!nativeRes || nativeRes.xs.length !== model.nodes.length) return;
        const nextPos: Record<string, { x: number; y: number }> = { ...posRef.current };
        const structMap = new Map<string, {
          role: 'root' | 'hub' | 'bridge' | 'branch' | 'leaf' | 'isolated';
          tier: number;
          inDegree: number;
          outDegree: number;
          totalDegree: number;
          authorityScore: number;
          parentId: string | null;
          rootId: string | null;
          childCount: number;
        }>();
        for (let i = 0; i < model.nodes.length; i++) {
          const n = model.nodes[i];
          nextPos[n.id] = { x: nativeRes.xs[i], y: nativeRes.ys[i] };
          const tier = nativeRes.tiers[i];
          const childCount = nativeRes.childCounts[i] ?? 0;
          const role: 'root' | 'hub' | 'bridge' | 'branch' | 'leaf' | 'isolated' =
            tier < 0 ? 'isolated' : tier === 0 ? 'root' : n.degree >= 6 ? 'hub' : childCount > 0 ? 'branch' : 'leaf';
          structMap.set(n.id, {
            role,
            tier,
            inDegree: 0,
            outDegree: 0,
            totalDegree: n.degree,
            authorityScore: nativeRes.authority[i] ?? 0,
            parentId: nativeRes.parents[i] >= 0 ? (model.nodes[nativeRes.parents[i]]?.id ?? null) : null,
            rootId: nativeRes.roots[i] >= 0 ? (model.nodes[nativeRes.roots[i]]?.id ?? null) : null,
            childCount,
          });
        }
        layoutMetaRef.current = {
          kind,
          structure: structMap,
          centerX: size.w / 2,
          centerY: size.h / 2,
          rings: nativeRes.rings.length ? nativeRes.rings : undefined,
          tiers: nativeRes.tierBands.length ? nativeRes.tierBands : undefined,
          clusters: nativeRes.clusters.length
            ? nativeRes.clusters.map((c, ci) => ({
                id: c.id,
                cx: c.cx,
                cy: c.cy,
                radius: c.radius,
                label: model.nodes[c.hubIdx]?.title || `Cluster ${ci + 1}`,
                count: c.count,
                colorIndex: c.id,
              }))
            : undefined,
        };
        posRef.current = nextPos;
        spatialDirtyRef.current = true;
        alphaRef.current = 0;
        setRunning(false);
        fitBounds2D(posRef.current);
        force();
      });
      return;
    }
    const lm = computeLayoutWithMeta(model, kind, size.w, size.h, centerId, communities);
    layoutMetaRef.current = lm.meta;
    posRef.current = { ...posRef.current, ...lm.positions };
    spatialDirtyRef.current = true;
    alphaRef.current = 0;
    setRunning(false);
    fitBounds2D(posRef.current);
    force();
  };

  const makeDoc = (title: string): Node => ({
    id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title, kind: 'document', docType: 'prose', status: 'idea', label: 'none',
    synopsis: '', notes: '', content: '', tags: [], comments: [], snapshots: [],
    children: [], wordTarget: 0, include: true, origin: '',
  });

  const onImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const text = await f.text();
    const titles = new Set(model.nodes.filter((n) => n.kind === 'doc').map((n) => normalizeTitle(n.title)));
    const res = parseImport(text, titles, undefined, lang);
    if (res.ok) setPendingImport({ data: res.data, plan: res.plan });
    else setToast(res.error);
  };

  const applyImport = () => {
    if (!pendingImport) return;
    const { data, plan } = pendingImport;
    const used = new Set(model.nodes.filter((n) => n.kind === 'doc').map((n) => normalizeTitle(n.title)));
    const idToIdx = new Map<string, number>();
    const titleMap = new Map<string, string>();
    const stamp = Date.now().toString(36);
    const docs: Node[] = [];
    const nextGraphPos: Record<string, { x: number; y: number; z?: number }> = { ...(currentProject?.graphPositions || {}) };
    let importedPosCount = 0;
    for (let idx = 0; idx < data.nodes.length; idx++) {
      const n = data.nodes[idx];
      if (n.kind !== 'doc' && n.kind !== 'document') continue;
      let title = n.title;
      let i = 2;
      while (used.has(normalizeTitle(title))) title = `${n.title} (${i++})`;
      used.add(normalizeTitle(title));
      const docId = `doc_${stamp}_${idx}`;
      const doc: Node = {
        id: docId,
        title, kind: 'document', docType: 'prose', status: 'idea', label: 'none',
        synopsis: '', notes: '', content: '', tags: Array.isArray(n.tags) && n.tags.length > 0 ? n.tags : [],
        comments: [], snapshots: [], children: [], wordTarget: 0, include: true, origin: '',
      };
      // Preserve exact imported node coordinates (x, y, z) without scrambling!
      if (typeof n.x === 'number' && Number.isFinite(n.x) && typeof n.y === 'number' && Number.isFinite(n.y)) {
        posRef.current[docId] = { x: n.x, y: n.y };
        customPositionsRef.current[docId] = { x: n.x, y: n.y };
        const entry: { x: number; y: number; z?: number } = { x: n.x, y: n.y };
        if (typeof n.z === 'number' && Number.isFinite(n.z)) {
          entry.z = n.z;
          pos3DRef.current[docId] = { x: n.x, y: n.y, z: n.z };
          customPositions3DRef.current[docId] = { x: n.x, y: n.y, z: n.z };
          userMoved3DRef.current[docId] = { x: n.x, y: n.y, z: n.z };
        }
        nextGraphPos[docId] = entry;
        importedPosCount++;
      }
      idToIdx.set(n.id, docs.length);
      titleMap.set(n.id, title);
      docs.push(doc);
    }
    // Populate [[links]] directly on each Node BEFORE a single store update (O(N+E) instead of O(N^2)!)
    const linksByIdx: string[][] = Array.from({ length: docs.length }, () => []);
    let linked = 0;
    for (let i = 0; i < data.edges.length; i++) {
      const e = data.edges[i];
      if (e.kind !== 'link') continue;
      const sIdx = idToIdx.get(e.source);
      const targetTitle = titleMap.get(e.target);
      if (sIdx === undefined || !targetTitle) continue;
      linksByIdx[sIdx].push(`[[${targetTitle}]]`);
      linked++;
    }
    for (let i = 0; i < docs.length; i++) {
      if (linksByIdx[i].length > 0) {
        docs[i].content = linksByIdx[i].join('\n') + '\n';
      }
    }
    addChildren(docs);
    if (importedPosCount > 0) {
      updateProject({ graphPositions: nextGraphPos });
      setUserMoved3DCount(Object.keys(userMoved3DRef.current).length);
      persist3DNow(layout3D, planetConfig, camera3DRef.current, customSubLayout3D, invertDrag3DRef.current, planetarySystemRef.current);
    }
    void saveProject();
    setPendingImport(null);
    setToast(t(lang, 'Импортировано: {imported} заметок, {linked} связей', { imported: docs.length, linked }));
    spatialDirtyRef.current = true;
    if (plan.hasPositions || importedPosCount > 0) {
      setLayout('custom');
      alphaRef.current = 0;
      setRunning(false);
      needsAutoFitRef.current = true;
    } else if (docs.length <= 500) {
      alphaRef.current = 1;
      setRunning(true);
    } else {
      setRunning(false);
    }
    force();
  };

  const createFromGhost = (n: GNode) => {
    const doc = makeDoc(n.title);
    addChild(null, doc);
    void saveProject();
    pushHistory(() => deleteNode(doc.id), () => addChild(null, doc));
    setMenu(null);
  };

  const connectSelected = (targetTitle: string) => {
    const link = `[[${targetTitle}]]`;
    const targets = multi.size >= 2 ? [...multi] : (currentNode ? [currentNode.id] : []);
    let changed = false;
    for (const id of targets) {
      const g = model.byId.get(id);
      if (!g || g.kind !== 'doc' || normalizeTitle(g.title) === normalizeTitle(targetTitle)) continue;
      const content = docContent(id);
      if (!content.includes(link)) {
        updateNode(id, { content: `${content}${content.endsWith('\n') || !content ? '' : '\n'}${link}\n` });
        changed = true;
      }
    }
    if (changed) void saveProject();
    setMenu(null);
  };

  const removeLinkTo = (targetTitle: string) => {
    if (!currentNode) return;
    const re = new RegExp(`\\[\\[${targetTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\|[^\\]]*)?\\]\\]`, 'g');
    const prev = currentNode.content;
    const next = prev.replace(re, '').replace(/\n{3,}/g, '\n\n');
    updateNode(currentNode.id, { content: next });
    void saveProject();
    pushHistory(() => updateNode(currentNode.id, { content: prev }), () => updateNode(currentNode.id, { content: next }));
    setMenu(null);
  };

  const docContent = (id: string): string => {
    const n = model.byId.get(id);
    if (!n?.docId) return '';
    const find = (list: Node[]): string | null => {
      for (const d of list) { if (d.id === n.docId) return d.content; const r = find(d.children); if (r !== null) return r; }
      return null;
    };
    return find(currentProject!.binder) ?? '';
  };

  const connectNodes = (aId: string, bTitle: string) => {
    const content = docContent(aId);
    const link = `[[${bTitle}]]`;
    if (content.includes(link)) return;
    const next = `${content}${content.endsWith('\n') || !content ? '' : '\n'}${link}\n`;
    updateNode(aId, { content: next });
    void saveProject();
    pushHistory(() => updateNode(aId, { content }), () => updateNode(aId, { content: next }));
  };

  const resetLayout = () => {
    if (dimModeRef.current === '3d') {
      userMoved3DRef.current = {};
      setUserMoved3DCount(0);
      applyLayout3D(layout3D === 'custom3d' ? customSubLayout3D : layout3D);
      setToast(t(lang, 'Раскладка пересчитана'));
      return;
    }
    const prevPos: Record<string, Pt> = {};
    for (const n of visibleNodes) {
      if (posRef.current[n.id]) prevPos[n.id] = { ...posRef.current[n.id] };
    }
    const targetKind: LayoutKind = layout === 'custom' ? customSubLayout : layout;
    if (targetKind === 'planet') {
      applyPlanetarySystem(planetarySystemRef.current, true, false);
    } else if (targetKind === 'force') {
      const cx = size.w / 2; const cy = size.h / 2;
      visibleNodes.forEach((n, i) => {
        const a = (i / Math.max(1, visibleNodes.length)) * Math.PI * 2;
        const r = 140 + (i % 6) * 36;
        posRef.current[n.id] = { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
      });
      spatialDirtyRef.current = true;
      alphaRef.current = 1;
      setRunning(true);
      force();
    } else {
      const res = computeLayout(model, targetKind, size.w, size.h, selected || localCenter || currentNode?.id || null, communities);
      for (const [id, pt] of Object.entries(res)) {
        posRef.current[id] = { ...pt };
        customPositionsRef.current[id] = { ...pt };
      }
      spatialDirtyRef.current = true;
      alphaRef.current = 0;
      setRunning(false);
      fitBounds2D(posRef.current);
      force();
    }
    const nextPos: Record<string, Pt> = {};
    for (const n of visibleNodes) {
      if (posRef.current[n.id]) nextPos[n.id] = { ...posRef.current[n.id] };
    }
    pushHistory(
      () => {
        for (const [id, pt] of Object.entries(prevPos)) posRef.current[id] = { ...pt };
        spatialDirtyRef.current = true;
        if (useCanvasRef.current) drawCanvasRef.current(); else force();
      },
      () => {
        for (const [id, pt] of Object.entries(nextPos)) posRef.current[id] = { ...pt };
        spatialDirtyRef.current = true;
        if (useCanvasRef.current) drawCanvasRef.current(); else force();
      },
    );
    setToast(t(lang, 'Раскладка пересчитана'));
  };

  const alignMultiNodes = (shape: 'circle' | 'row') => {
    const ids = [...multi].filter((id) => posRef.current[id]);
    if (ids.length < 2) return;
    const before: Record<string, Pt> = {};
    let cx = 0;
    let cy = 0;
    for (const id of ids) {
      before[id] = { ...posRef.current[id] };
      cx += posRef.current[id].x;
      cy += posRef.current[id].y;
    }
    cx /= ids.length;
    cy /= ids.length;
    const after: Record<string, Pt> = {};
    if (shape === 'circle') {
      const r = Math.max(70, ids.length * 16);
      ids.forEach((id, i) => {
        const a = (i / ids.length) * Math.PI * 2 - Math.PI / 2;
        after[id] = { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
      });
    } else {
      const gap = 82;
      const startX = cx - ((ids.length - 1) * gap) * 0.5;
      ids.forEach((id, i) => {
        after[id] = { x: startX + i * gap, y: cy };
      });
    }
    for (const [id, pt] of Object.entries(after)) {
      posRef.current[id] = { ...pt };
      customPositionsRef.current[id] = { ...pt };
      userModified2DRef.current.add(id);
    }
    setUserModified2DCount(userModified2DRef.current.size);
    spatialDirtyRef.current = true;
    pushHistory(
      () => {
        for (const [id, pt] of Object.entries(before)) { posRef.current[id] = { ...pt }; customPositionsRef.current[id] = { ...pt }; }
        spatialDirtyRef.current = true;
        if (useCanvasRef.current) drawCanvasRef.current(); else force();
      },
      () => {
        for (const [id, pt] of Object.entries(after)) { posRef.current[id] = { ...pt }; customPositionsRef.current[id] = { ...pt }; }
        spatialDirtyRef.current = true;
        if (useCanvasRef.current) drawCanvasRef.current(); else force();
      },
    );
    if (useCanvasRef.current) { drawCanvasRef.current(); drawMinimapRef.current(); } else force();
  };

  const togglePinSelectedGroup = (pin: boolean) => {
    const ids = multi.size >= 2 ? [...multi] : (selected ? [selected] : []);
    if (ids.length === 0) return;
    setPinnedNodes((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (pin) next.add(id);
        else next.delete(id);
      }
      pinnedRef.current = next;
      return next;
    });
    setToast(pin ? t(lang, 'Закреплено изменённых узлов: {n}', { n: ids.length }) : t(lang, 'Узлы откреплены'));
  };

  const selectWithNeighbors = (id: string) => {
    const picked = new Set<string>([id]);
    for (const e of model.edges) {
      if (e.source === id) picked.add(e.target);
      if (e.target === id) picked.add(e.source);
    }
    setMulti(picked);
    setSelected(id);
    setToast(t(lang, 'Выбрано: {n}', { n: picked.size }));
  };

  const createDocAt = async (wx: number, wy: number) => {
    const title = await showPrompt(t(lang, 'Название новой заметки'), '');
    if (!title || !title.trim()) return;
    const doc = makeDoc(title.trim().slice(0, 120));
    posRef.current[doc.id] = { x: wx, y: wy };
    customPositionsRef.current[doc.id] = { x: wx, y: wy };
    userModified2DRef.current.add(doc.id);
    setUserModified2DCount(userModified2DRef.current.size);
    addChild(null, doc);
    void saveProject();
    setSelected(doc.id);
    spatialDirtyRef.current = true;
    pushHistory(() => deleteNode(doc.id), () => addChild(null, doc));
    force();
  };

  const escXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const exportSvg = async () => {
    const grid = containerRef.current?.querySelector('svg[data-export="grid"]');
    const graph = containerRef.current?.querySelector('svg[data-export="graph"]');
    let inner = '';
    if (dimModeRef.current === '3d') {
      drawCanvasRef.current();
      const buf = proj3DBufRef.current;
      const edgeParts = visibleEdges.map((e) => {
        const ai = buf.idToIdx.get(e.source);
        const bi = buf.idToIdx.get(e.target);
        if (ai === undefined || bi === undefined || !buf.vis[ai] || !buf.vis[bi]) return '';
        const stroke = e.kind === 'tag' ? '#0d9488' : '#94a3b8';
        return `<line x1="${buf.sx[ai].toFixed(1)}" y1="${buf.sy[ai].toFixed(1)}" x2="${buf.sx[bi].toFixed(1)}" y2="${buf.sy[bi].toFixed(1)}" stroke="${stroke}" stroke-width="0.9" opacity="0.45" />`;
      }).join('');
      const nodeParts: string[] = [];
      for (let oi = 0; oi < buf.count; oi++) {
        const idx = buf.order[oi];
        if (!buf.vis[idx]) continue;
        const n = visibleNodes[idx];
        if (!n) continue;
        const x = buf.sx[idx];
        const y = buf.sy[idx];
        const r = Math.max(1.5, buf.rad[idx]);
        const fill = colorOf(n, filters.colorBy, communities.get(n.id), colorGroupsRef.current);
        const label = filters.showLabels && buf.count <= 300
          ? `<text x="${x.toFixed(1)}" y="${(y + r + 11).toFixed(1)}" text-anchor="middle" font-size="10" fill="#64748b">${escXml(displayTitleStr(n.title, lang))}</text>`
          : '';
        nodeParts.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${fill}" />${label}`);
      }
      inner = `<g>${edgeParts}${nodeParts.join('')}</g>`;
    } else if (grid && graph) {
      inner = `${grid.innerHTML}${graph.innerHTML.replace(/currentColor/g, '#94a3b8')}`;
    } else {
      const cam = cameraRef.current;
      const edgeParts = visibleEdges.map((e, ei) => {
        const a = posRef.current[e.source];
        const b = posRef.current[e.target];
        if (!a || !b) return '';
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const curve = (ei % 2 === 0 ? 1 : -1) * Math.min(28, len * 0.12);
        const cx = mx - (dy / len) * curve;
        const cy = my + (dx / len) * curve;
        const stroke = e.kind === 'tag' ? '#0d9488' : '#94a3b8';
        return `<path d="M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}" fill="none" stroke="${stroke}" stroke-width="1" opacity="0.55" />`;
      }).join('');
      const nodeParts = visibleNodes.map((n) => {
        const p = posRef.current[n.id];
        if (!p) return '';
        const r = radiusOf(n, filters.sizeByDegree);
        const fill = colorOf(n, filters.colorBy, communities.get(n.id), colorGroupsRef.current);
        const label = filters.showLabels ? `<text x="${p.x}" y="${p.y + r + 13}" text-anchor="middle" font-size="11" fill="#64748b">${escXml(displayTitleStr(n.title, lang))}</text>` : '';
        return `<circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${fill}" />${label}`;
      }).join('');
      inner = `<g transform="translate(${cam.x},${cam.y}) scale(${cam.k})">${edgeParts}${nodeParts}</g>`;
    }
    const data = `<svg xmlns="http://www.w3.org/2000/svg" width="${size.w}" height="${size.h}">${inner}</svg>`;
    try {
      const path = await save({ defaultPath: `${currentProject?.title || 'graph'}.graph.svg`, filters: [{ name: 'SVG', extensions: ['svg'] }] });
      if (!path) return;
      await invoke('write_text_file', { path, content: data });
      setToast(t(lang, 'SVG сохранён'));
    } catch {
      setToast(t(lang, 'Ошибка экспорта SVG'));
    }
  };

  const persistViews = (next: SavedViewState[]) => {
    setSavedViews(next);
    try {
      localStorage.setItem(`ketharune.graph.views.${projectId || 'none'}`, JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  };

  const exportJson = () => {
    const data = {
      schemaVersion: 1,
      scope: 'visible',
      directed: true,
      project: currentProject?.title || '',
      exportedAt: new Date().toISOString(),
      nodes: visibleNodes.map((n) => {
        const p2 = posRef.current[n.id];
        const p3 = pos3DRef.current[n.id];
        return {
          id: n.id,
          title: n.title,
          kind: n.kind,
          tags: n.tags,
          degree: n.degree,
          folder: n.folder,
          ...(p2 && Number.isFinite(p2.x) && Number.isFinite(p2.y)
            ? { x: Math.round(p2.x * 100) / 100, y: Math.round(p2.y * 100) / 100 }
            : {}),
          ...(p3 && Number.isFinite(p3.z) ? { z: Math.round(p3.z * 100) / 100 } : {}),
        };
      }),
      edges: visibleEdges.map((e) => ({ source: e.source, target: e.target, kind: e.kind })),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentProject?.title || 'graph'}.graph.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
  };

  const exportPng = (scale = 2) => {
    const w = Math.max(1, size.w);
    const h = Math.max(1, size.h);
    const s = Math.min(scale, 4096 / Math.max(1, w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * s));
    canvas.height = Math.max(1, Math.round(h * s));
    const ctx = canvas.getContext('2d');
    if (!ctx) { setToast(t(lang, 'Не удалось создать PNG')); return; }
    if (dimModeRef.current === '3d') {
      paintGraph3DCanvas({
        ctx, w, h, dpr: s, cam: camera3DRef.current, nodes: visibleNodes, edges: visibleEdges,
        pos3D: pos3DRef.current, buf: createProjected3DBuffer(), theme, withBackground: true,
        selected, hover: null, dimOthers, neighborIds, pathSet, pathEdgeSet, multi,
        pinned: pinnedRef.current, showLabels: filters.showLabels, showTags: filters.showTags, showArrows: filters.showArrows,
        straightEdges: filters.straightEdges, sizeByDegree: filters.sizeByDegree, nodeShape, shapeById,
        planetMeta: null,
        planetConfig,
        planetaryMeta: (layout3D === 'planet' || (layout3D === 'custom3d' && customSubLayout3D === 'planet')) ? planetaryMetaRef.current : null,
        ramLimit,
        getNodeColor: (n) => colorOf(n, filters.colorBy, communities.get(n.id), colorGroupsRef.current),
        getNodeRadius: (n) => radiusOf(n, filters.sizeByDegree),
        getNodeTitle: (n) => displayTitleStr(n.title, lang),
        traceShape: traceCanvasShape,
      });
    } else {
      paintGraphCanvas(ctx, w, h, s, cameraRef.current, visibleNodes, visibleEdges, true);
    }
    canvas.toBlob((b) => {
      if (b) { downloadBlob(b, `${currentProject?.title || 'graph'}${dimModeRef.current === '3d' ? '.3d' : ''}.graph.png`); setToast(t(lang, 'PNG сохранён')); }
      else setToast(t(lang, 'Ошибка PNG'));
    }, 'image/png');
  };

  const saveView = () => {
    persistViews([...savedViews, serializeView({
      version: VIEW_SCHEMA_VERSION, name: t(lang, 'Вид {n}', { n: savedViews.length + 1 }), camera, filters: filters as unknown as Record<string, unknown>, mode, localCenter, depth, dir, showMinimap, miniOffset, layout, customSubLayout, nodeShape, shapeById,
      positions: posRef.current,
      camera3D: camera3DRef.current,
      layout3D,
      customSubLayout3D,
      invertDrag3D: invertDrag3DRef.current,
      planetConfig,
      planetarySystem: planetarySystemRef.current,
      positions3D: Object.keys(pos3DRef.current).length <= 4000 ? pos3DRef.current : undefined,
      userMoved3D: userMoved3DRef.current,
    })]);
  };

  const applyView = (i: number) => {
    const v = savedViews[i];
    if (!v) return;
    if (v.camera && isFinite(v.camera.k) && v.camera.k > 0) setCamera(v.camera);
    setFilters({ ...DEFAULT_FILTERS, ...((v.filters as Partial<Filters>) || {}) });
    if (v.mode) setMode(v.mode);
    if (v.localCenter !== undefined) setLocalCenter(v.localCenter);
    if (v.depth) setDepth(v.depth);
    if (v.dir) setDir(v.dir);
    if (v.showMinimap !== undefined) setShowMinimap(v.showMinimap); if (v.miniOffset) setMiniOffset(v.miniOffset);
    if (v.layout) setLayout(v.layout);
    if (v.customSubLayout) setCustomSubLayout(v.customSubLayout);
    if (v.nodeShape) setNodeShape(v.nodeShape);
    setShapeById(v.shapeById || {});
    if (v.positions) { posRef.current = { ...posRef.current, ...v.positions }; spatialDirtyRef.current = true; alphaRef.current = 0; setRunning(false); force(); }
    if (v.layout3D) setLayout3D(v.layout3D);
    if (v.customSubLayout3D) setCustomSubLayout3D(v.customSubLayout3D);
    if (typeof v.invertDrag3D === 'boolean') { invertDrag3DRef.current = v.invertDrag3D; setInvertDrag3D(v.invertDrag3D); }
    if (v.planetConfig) setPlanetConfig(sanitizePlanetConfig(v.planetConfig));
    if (v.planetarySystem) {
      const cleanPS = sanitizePlanetarySystem(v.planetarySystem);
      planetarySystemRef.current = cleanPS;
      setPlanetarySystem(cleanPS);
    }
    if (v.camera3D) { camera3DRef.current = v.camera3D; setCamera3D(v.camera3D); }
    if (v.positions3D) pos3DRef.current = { ...pos3DRef.current, ...v.positions3D };
    if (v.userMoved3D) {
      userMoved3DRef.current = { ...v.userMoved3D };
      for (const [id, pt] of Object.entries(v.userMoved3D)) pos3DRef.current[id] = { ...pt };
      setUserMoved3DCount(Object.keys(userMoved3DRef.current).length);
    }
    if (dimModeRef.current === '3d') drawCanvasRef.current();
  };

  const updateView = (i: number) => {
    const next = savedViews.map((v, idx) => (idx === i ? {
      ...v,
      camera,
      filters: filters as unknown as Record<string, unknown>,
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
      positions: posRef.current,
      camera3D: camera3DRef.current,
      layout3D,
      customSubLayout3D,
      invertDrag3D: invertDrag3DRef.current,
      planetConfig,
      planetarySystem: planetarySystemRef.current,
      positions3D: Object.keys(pos3DRef.current).length <= 4000 ? pos3DRef.current : undefined,
      userMoved3D: userMoved3DRef.current,
    } : v));
    persistViews(next);
  };

  const duplicateView = (i: number) => {
    const v = savedViews[i];
    if (!v) return;
    persistViews([...savedViews, serializeView({ ...v, name: t(lang, '{name} (копия)', { name: v.name }) })]);
  };

  const renameView = async (i: number) => {
    const v = savedViews[i];
    if (!v) return;
    const name = await showPrompt(t(lang, 'Название вида'), v.name);
    if (name && name.trim()) persistViews(savedViews.map((x, idx) => (idx === i ? { ...x, name: name.trim() } : x)));
  };

  const deleteView = (i: number) => {
    persistViews(savedViews.filter((_, idx) => idx !== i));
  };

  const onNodeClick = (n: GNode) => {
    if (!pathMode) return;
    if (!pathStart || (pathStart && pathEnd)) { setPathStart(n.id); setPathEnd(null); }
    else if (n.id !== pathStart) setPathEnd(n.id);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === 'Escape') { setMenu(null); setCanvasMenu(null); setShowSettings(false); setHoverEdge(null); if (paletteOpen) { setPaletteOpen(false); lastFocus.current?.focus?.(); } }
      if (typing) return;
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') { e.preventDefault(); redo(); }
      else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyA') {
        e.preventDefault();
        setMulti(new Set(visibleNodes.map((n) => n.id)));
        setToast(t(lang, 'Выбрано: {n}', { n: visibleNodes.length }));
      }
      else if (e.code === 'KeyG' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!paletteOpen) lastFocus.current = document.activeElement as HTMLElement; setPaletteOpen((v) => !v); setPaletteQuery(''); setPaletteIndex(0); }
      else if (e.code === 'KeyF' && (e.ctrlKey || e.metaKey) && !e.shiftKey) { e.preventDefault(); fit(); }
      else if (e.code === 'Space') {
        e.preventDefault();
        if (dimModeRef.current === '3d') {
          if (!e.repeat) {
            updatePlanetConfig({ autoRotate: !(planetarySystemRef.current.autoRotate || planetConfig.autoRotate) }, false);
          }
        } else if (!e.repeat) {
          spacePanRef.current = true;
          setRunning((r) => !r);
        }
      }
      else if (e.code === 'KeyP' && !e.ctrlKey && !e.metaKey) {
        const ids = multi.size >= 2 ? [...multi] : (selected ? [selected] : []);
        if (ids.length > 0) {
          const allPinned = ids.every((id) => pinnedRef.current.has(id));
          togglePinSelectedGroup(!allPinned);
        }
      }
      else if (e.code === 'KeyL' && !e.ctrlKey && !e.metaKey) {
        if (mode === 'local') { setMode('global'); setLocalCenter(null); }
        else if (selected || currentNode?.id) { setLocalCenter(selected || currentNode!.id); setMode('local'); }
      }
      else if (e.code === 'Digit3' && !e.ctrlKey && !e.metaKey) {
        if (dimModeRef.current === '3d') {
          persist3DNow(layout3D, planetConfig, camera3DRef.current);
          setRunning3D(false);
          setDimMode('2d');
        } else {
          setRunning(false);
          setDimMode('3d');
        }
      }
      else if (e.code === 'KeyH' && !e.ctrlKey && !e.metaKey && dimModeRef.current === '2d') {
        setPanTool((v) => !v);
      }
      else if (e.code === 'KeyM' && !e.ctrlKey && !e.metaKey && dimModeRef.current === '2d') {
        setShowMinimap((v) => !v);
      }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const step = e.shiftKey ? 120 : 48;
        if (dimModeRef.current === '3d') {
          const a = e.shiftKey ? 0.24 : 0.1;
          const c3 = camera3DRef.current;
          const dyaw = e.key === 'ArrowLeft' ? a : e.key === 'ArrowRight' ? -a : 0;
          const dpitch = e.key === 'ArrowUp' ? a : e.key === 'ArrowDown' ? -a : 0;
          queueCamera3D({ ...c3, yaw: c3.yaw + dyaw, pitch: Math.max(-1.48, Math.min(1.48, c3.pitch + dpitch)) });
        } else {
          const c = cameraRef.current;
          const dx = e.key === 'ArrowLeft' ? step : e.key === 'ArrowRight' ? -step : 0;
          const dy = e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0;
          queueCamera({ ...c, x: c.x + dx, y: c.y + dy });
        }
      }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomAt(1.22, size.w / 2, size.h / 2); }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomAt(1 / 1.22, size.w / 2, size.h / 2); }
      else if (e.key === '0') { e.preventDefault(); fit(); }
      else if (e.key === '/') { e.preventDefault(); searchInputRef.current?.focus(); }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spacePanRef.current = false;
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [fit, zoomAt, size.w, size.h, paletteOpen, visibleNodes, mode, selected, currentNode?.id, multi, layout3D, planetConfig, persist3DNow, queueCamera, queueCamera3D]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else containerRef.current?.requestFullscreen?.();
  };

  const resetFilters = useCallback(() => {
    setFilters(
      graphLinkMode === 'vault'
        ? { ...DEFAULT_FILTERS, showFolders: false, showTags: false }
        : DEFAULT_FILTERS,
    );
  }, [graphLinkMode]);

  if (!currentProject) return null;

  const selNode = selected ? model.byId.get(selected) || null : null;
  const hoverNode = hover && hover !== selected ? model.byId.get(hover) || null : null;
  const nb = selNode && showSettings ? neighbors(model, selNode.id) : { in: [], out: [] };
  const toggleArr = (key: 'tags' | 'folders' | 'types' | 'statuses', v: string) =>
    setFilters((f) => ({ ...f, [key]: f[key].includes(v) ? f[key].filter((x) => x !== v) : [...f[key], v] }));

  const MAX_RENDER_NODES = Math.round(800 * (ramLimit / 100));
  // Skip SVG culling arrays completely when Canvas renderer is active!
  const allRenderNodes = useCanvas ? [] : visibleNodes.filter((n) => inView(pos(n.id), largeGraph ? 80 : 160));
  const renderNodes = useCanvas ? [] : (allRenderNodes.length > MAX_RENDER_NODES ? allRenderNodes.slice(0, MAX_RENDER_NODES) : allRenderNodes);
  const renderIds = useCanvas ? null : new Set(renderNodes.map((n) => n.id));
  const renderEdges = useCanvas || !renderIds ? [] : visibleEdges.filter((e) => renderIds.has(e.source) || renderIds.has(e.target)).slice(0, MAX_RENDER_NODES * 2);

  const activeFilterCount =
    filters.tags.length + filters.folders.length + filters.types.length + filters.statuses.length +
    (filters.query.trim() ? 1 : 0) +
    (filters.showIsolated ? 0 : 1) +
    (graphLinkMode === 'vault' ? 0 : (filters.showTags ? 0 : 1)) +
    (filters.showGhosts ? 0 : 1) +
    (graphLinkMode === 'vault' ? 0 : (filters.showFolders ? 0 : 1)) +
    (filters.showLabels ? 0 : 1);

  const minimap = () => {
    const ns = visibleNodes;
    if (!ns.length) return null;
    const mw = 190; const mh = 130;
    return (
      <div className="absolute rounded-lg border border-border-light dark:border-dark-border bg-paper-surface/95 dark:bg-dark-surface/95 backdrop-blur p-1 shadow-lg cursor-move touch-none select-none"
        style={{ right: miniOffset.rx, bottom: miniOffset.ry }}
        onPointerDown={(e) => {
          e.stopPropagation();
          (e.currentTarget as Element).setPointerCapture(e.pointerId);
          miniMoved.current = false; miniDrag.current = { sx: e.clientX, sy: e.clientY, rx: miniOffset.rx, ry: miniOffset.ry };
        }}
        onPointerMove={(e) => {
          const d = miniDrag.current; if (!d) return;
          const dx = e.clientX - d.sx; const dy = e.clientY - d.sy;
          if (Math.abs(dx) + Math.abs(dy) > 2) miniMoved.current = true;
          const rect = containerRef.current?.getBoundingClientRect();
          const maxRx = Math.max(8, (rect?.width || 800) - 210);
          const maxRy = Math.max(8, (rect?.height || 600) - 150);
          setMiniOffset({ rx: Math.min(maxRx, Math.max(8, d.rx - dx)), ry: Math.min(maxRy, Math.max(8, d.ry - dy)) });
        }}
        onPointerUp={() => { miniDrag.current = null; }}
        onPointerLeave={() => { miniDrag.current = null; }}>
        <div className="flex items-center justify-between px-1 pb-0.5 text-[10px] text-ink-tertiary dark:text-dark-text-tertiary">
          <span>{t(lang, 'Мини-карта')}</span>
          <button title={t(lang, 'Скрыть мини-карту')} onPointerDown={(e) => e.stopPropagation()} onClick={() => setShowMinimap(false)} className="px-0.5 hover:text-accent dark:hover:text-dark-accent"><X className="w-3 h-3" /></button>
        </div>
        <canvas
          ref={minimapCanvasRef}
          width={mw}
          height={mh}
          style={{ width: mw, height: mh }}
          className="cursor-pointer block touch-none"
          onPointerDown={(e) => { e.stopPropagation(); miniMoved.current = false; }}
          onClick={(e) => {
            if (miniMoved.current) return;
            const rect = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
            const { sc, ox, oy } = minimapBoundsRef.current;
            const k = cameraRef.current.k;
            const wx = (e.clientX - rect.left - ox) / sc;
            const wy = (e.clientY - rect.top - oy) / sc;
            queueCamera({ k, x: size.w / 2 - wx * k, y: size.h / 2 - wy * k });
          }}
        />
      </div>
    );
  };

  const renderPlanetaryEditor = () => {
    const foldersList = model.nodes.filter((n) => n.kind === 'folder');
    const coreCandidates: GNode[] = [];
    const seenCore = new Set<string>();
    const addCand = (n: GNode | undefined) => {
      if (!n || seenCore.has(n.id)) return;
      seenCore.add(n.id);
      coreCandidates.push(n);
    };
    for (const f of foldersList) addCand(f);
    if (selected) addCand(model.byId.get(selected));
    for (const p of planetarySystem.planets) {
      if (p.coreNodeId) addCand(model.byId.get(p.coreNodeId));
    }
    let docAdded = 0;
    for (const n of model.nodes) {
      if (n.kind === 'doc') {
        addCand(n);
        if (++docAdded >= 250) break;
      }
    }

    const selNode = selected ? model.byId.get(selected) : null;
    const selAssign: NodePlanetAssignment = (selNode && planetarySystem.assignments[selNode.id])
      ? planetarySystem.assignments[selNode.id]
      : { planetId: planetarySystem.planets[0]?.id || 'planet-1', zone: 'auto' };
    const selPlanet = planetarySystem.planets.find((p) => p.id === selAssign.planetId) || planetarySystem.planets[0];

    const patchPlanet = (pid: string, patch: Partial<PlanetDef>) => {
      const nextPlanets = planetarySystem.planets.map((p) => (p.id === pid ? { ...p, ...patch } : p));
      applyPlanetarySystem({ ...planetarySystem, planets: nextPlanets }, true, dimModeRef.current === '3d');
    };

    const addPlanet = () => {
      const idx = planetarySystem.planets.length + 1;
      const pid = `planet-${Date.now().toString(36)}-${idx}`;
      const np = makeDefaultPlanet(pid, `${t(lang, 'Планета')} ${idx}`);
      np.orbitDistance = planetarySystem.planets.length === 0 ? 0 : 460 + (planetarySystem.planets.length - 1) * 320;
      np.orbitAngle = (planetarySystem.planets.length / Math.max(1, planetarySystem.planets.length + 1)) * Math.PI * 2;
      applyPlanetarySystem({ ...planetarySystem, planets: [...planetarySystem.planets, np] }, true, dimModeRef.current === '3d');
    };

    const removePlanet = (pid: string) => {
      if (planetarySystem.planets.length <= 1) return;
      const nextPlanets = planetarySystem.planets.filter((p) => p.id !== pid);
      const fallbackPid = nextPlanets[0].id;
      const nextAssign: Record<string, NodePlanetAssignment> = {};
      for (const [nid, a] of Object.entries(planetarySystem.assignments)) {
        nextAssign[nid] = a.planetId === pid ? { ...a, planetId: fallbackPid, ringId: undefined } : a;
      }
      applyPlanetarySystem({ ...planetarySystem, planets: nextPlanets, assignments: nextAssign }, true, dimModeRef.current === '3d');
    };

    const addRing = (pid: string) => {
      const nextPlanets = planetarySystem.planets.map((p) => {
        if (p.id !== pid) return p;
        return { ...p, rings: [...p.rings, makeRingDef(p.rings.length)] };
      });
      applyPlanetarySystem({ ...planetarySystem, planets: nextPlanets }, true, dimModeRef.current === '3d');
    };

    const patchRing = (pid: string, rid: string, patch: { name?: string; radiusMultiplier?: number; tiltX?: number; tiltZ?: number; width?: number }) => {
      const nextPlanets = planetarySystem.planets.map((p) => {
        if (p.id !== pid) return p;
        return { ...p, rings: p.rings.map((r) => (r.id === rid ? { ...r, ...patch } : r)) };
      });
      applyPlanetarySystem({ ...planetarySystem, planets: nextPlanets }, true, dimModeRef.current === '3d');
    };

    const removeRing = (pid: string, rid: string) => {
      const nextPlanets = planetarySystem.planets.map((p) => {
        if (p.id !== pid) return p;
        return { ...p, rings: p.rings.filter((r) => r.id !== rid) };
      });
      applyPlanetarySystem({ ...planetarySystem, planets: nextPlanets }, true, dimModeRef.current === '3d');
    };

    const assignSelected = (patch: Partial<NodePlanetAssignment>) => {
      if (!selNode) return;
      const nextA: NodePlanetAssignment = { ...selAssign, ...patch };
      applyPlanetarySystem({
        ...planetarySystem,
        assignments: { ...planetarySystem.assignments, [selNode.id]: nextA },
      }, true, dimModeRef.current === '3d');
    };

    const assignFolderToPlanet = (folderPath: string, targetPlanetId: string) => {
      const nextAssign = { ...planetarySystem.assignments };
      let count = 0;
      for (const n of model.nodes) {
        if (n.folder && n.folder.startsWith(folderPath)) {
          nextAssign[n.id] = { planetId: targetPlanetId, zone: 'auto' };
          count++;
        }
      }
      applyPlanetarySystem({ ...planetarySystem, assignments: nextAssign }, true, dimModeRef.current === '3d');
      setToast(t(lang, 'Назначено узлов на планету: {n}', { n: count }));
    };

    return (
      <div className="mt-1.5 p-2 rounded border border-border-light dark:border-dark-border bg-paper-elevated/70 dark:bg-dark-elevated/70 space-y-2 text-[11px]">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-accent dark:text-dark-accent">{t(lang, 'Планетарная система')}</span>
          <button
            onClick={addPlanet}
            className="px-1.5 py-0.5 rounded bg-accent/15 text-accent dark:text-dark-accent hover:bg-accent/25 flex items-center gap-0.5 text-[10px]"
          >
            <Plus className="w-3 h-3" /> {t(lang, 'Добавить планету')}
          </button>
        </div>

        <div className="flex flex-wrap gap-1">
          {PLANET_PRESETS.map((pr) => (
            <button
              key={pr.id}
              onClick={() => applyPlanetPreset(pr.id)}
              title={t(lang, pr.hint)}
              className="px-1.5 py-0.5 rounded border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface hover:border-accent text-[10px]"
            >
              {t(lang, pr.label)}
            </button>
          ))}
        </div>

        <div className="space-y-1.5 max-h-64 overflow-y-auto custom-scrollbar pr-0.5">
          {planetarySystem.planets.map((p, idx) => (
            <div key={p.id} className="p-1.5 rounded border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface space-y-1">
              <div className="flex items-center gap-1">
                <input
                  value={p.name}
                  onChange={(e) => patchPlanet(p.id, { name: e.target.value })}
                  className="input text-[11px] py-0.5 px-1 flex-1 min-w-0"
                  placeholder={`${t(lang, 'Планета')} ${idx + 1}`}
                />
                {planetarySystem.planets.length > 1 && (
                  <button
                    onClick={() => removePlanet(p.id)}
                    title={t(lang, 'Удалить планету')}
                    className="p-0.5 text-red-500 hover:bg-red-500/10 rounded"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>

              <label className="block">
                <span className="text-[10px] text-ink-tertiary">{t(lang, 'Форма планеты')}</span>
                <select
                  value={p.shape}
                  onChange={(e) => patchPlanet(p.id, { shape: e.target.value as PlanetShape })}
                  className="input text-[11px] py-0.5 px-1 w-full mt-0.5"
                >
                  <option value="sphere">{t(lang, 'Классическая сфера')}</option>
                  <option value="oblate">{t(lang, 'Сплюснутый гигант')}</option>
                  <option value="ringed">{t(lang, 'Планета с кольцами')}</option>
                  <option value="torus">{t(lang, 'Тор (кольцо)')}</option>
                  <option value="crystal">{t(lang, 'Кристалл')}</option>
                  <option value="cube">{t(lang, 'Куб-планета')}</option>
                  <option value="egg">{t(lang, 'Овоид')}</option>
                  <option value="twin">{t(lang, 'Двойная планета')}</option>
                </select>
              </label>

              <label className="block">
                <span className="text-[10px] text-ink-tertiary">{t(lang, 'Ядро планеты')}</span>
                <select
                  value={p.coreNodeId || ''}
                  onChange={(e) => patchPlanet(p.id, { coreNodeId: e.target.value || null })}
                  className="input text-[11px] py-0.5 px-1 w-full mt-0.5"
                >
                  <option value="">{t(lang, 'Не выбрано (авто)')}</option>
                  {coreCandidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.kind === 'folder' ? '📁 ' : '📄 '}{displayTitleStr(c.title, lang)}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                <label className="flex items-center gap-1 cursor-pointer">
                  <input type="checkbox" checked={p.hasSatellites} onChange={(e) => patchPlanet(p.id, { hasSatellites: e.target.checked })} />
                  <span>{t(lang, 'Спутники')}</span>
                </label>
                {p.hasSatellites && (
                  <select
                    value={p.satelliteCount}
                    onChange={(e) => patchPlanet(p.id, { satelliteCount: parseInt(e.target.value, 10) })}
                    className="input text-[10px] py-0 px-1 w-12"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((cnt) => <option key={cnt} value={cnt}>{cnt}</option>)}
                  </select>
                )}
                <label className="flex items-center gap-1 cursor-pointer">
                  <input type="checkbox" checked={p.showAtmosphere} onChange={(e) => patchPlanet(p.id, { showAtmosphere: e.target.checked })} />
                  <span>{t(lang, 'Атмосфера')}</span>
                </label>
              </div>

              <div className="flex items-center gap-1">
                <select
                  value={p.surfaceMode}
                  onChange={(e) => patchPlanet(p.id, { surfaceMode: e.target.value as 'surface' | 'layered' })}
                  className="input text-[10px] py-0.5 px-1 flex-1"
                >
                  <option value="surface">{t(lang, 'Поверхность')}</option>
                  <option value="layered">{t(lang, 'С ядром')}</option>
                </select>
                {planetarySystem.planets.length > 1 && (
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    step={40}
                    value={p.orbitDistance}
                    onChange={(e) => patchPlanet(p.id, { orbitDistance: Math.max(0, parseInt(e.target.value || '0', 10)) })}
                    title={t(lang, 'Дистанция орбиты')}
                    className="input text-[10px] py-0.5 px-1 w-16"
                  />
                )}
              </div>

              <div className="pt-1 border-t border-border-light/60 dark:border-dark-border/60 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-ink-secondary">{t(lang, 'Кольца')} ({p.rings.length})</span>
                  <button
                    onClick={() => addRing(p.id)}
                    className="px-1.5 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated hover:text-accent flex items-center gap-0.5 text-[10px]"
                  >
                    <Plus className="w-2.5 h-2.5" /> {t(lang, 'Добавить кольцо')}
                  </button>
                </div>
                {p.rings.map((ring) => (
                  <div key={ring.id} className="p-1 rounded bg-paper-elevated/60 dark:bg-dark-elevated/60 space-y-0.5 text-[10px]">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate font-medium">{ring.name}</span>
                      <button onClick={() => removeRing(p.id, ring.id)} className="text-red-500 hover:bg-red-500/10 rounded p-0.5" title={t(lang, 'Удалить кольцо')}>
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                    <label className="flex items-center gap-1">
                      <span className="w-11 text-ink-tertiary">{t(lang, 'Радиус')}</span>
                      <input type="range" min={1.15} max={4.5} step={0.05} value={ring.radiusMultiplier} onChange={(e) => patchRing(p.id, ring.id, { radiusMultiplier: parseFloat(e.target.value) })} className="flex-1" />
                      <span className="w-7 text-right">{ring.radiusMultiplier.toFixed(2)}</span>
                    </label>
                    <label className="flex items-center gap-1">
                      <span className="w-11 text-ink-tertiary">{t(lang, 'Наклон')}</span>
                      <input type="range" min={-1.4} max={1.4} step={0.05} value={ring.tiltX} onChange={(e) => patchRing(p.id, ring.id, { tiltX: parseFloat(e.target.value) })} className="flex-1" />
                      <span className="w-7 text-right">{ring.tiltX.toFixed(2)}</span>
                    </label>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {selNode && selPlanet && (
          <div className="pt-1.5 border-t border-border-light dark:border-dark-border space-y-1">
            <div className="text-[10px] font-medium truncate">
              {t(lang, 'Положение узла')}: <span className="text-accent">{displayTitleStr(selNode.title, lang)}</span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              <select
                value={selAssign.planetId}
                onChange={(e) => assignSelected({ planetId: e.target.value, ringId: undefined, satelliteIndex: 0 })}
                className="input text-[10px] py-0.5 px-1"
              >
                {planetarySystem.planets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <select
                value={selAssign.zone}
                onChange={(e) => assignSelected({ zone: e.target.value as NodePlanetZone })}
                className="input text-[10px] py-0.5 px-1"
              >
                <option value="auto">{t(lang, 'Авто')}</option>
                <option value="core">{t(lang, 'Ядро')}</option>
                <option value="surface">{t(lang, 'Поверхность')}</option>
                <option value="ring" disabled={selPlanet.rings.length === 0}>{t(lang, 'Кольцо')}</option>
                <option value="satellite" disabled={!selPlanet.hasSatellites}>{t(lang, 'Спутник')}</option>
                <option value="free">{t(lang, 'Свободно')}</option>
              </select>
            </div>
            {selAssign.zone === 'ring' && selPlanet.rings.length > 0 && (
              <select
                value={selAssign.ringId || selPlanet.rings[0].id}
                onChange={(e) => assignSelected({ ringId: e.target.value })}
                className="input text-[10px] py-0.5 px-1 w-full"
              >
                {selPlanet.rings.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            )}
            {selAssign.zone === 'satellite' && selPlanet.hasSatellites && (
              <select
                value={selAssign.satelliteIndex ?? 0}
                onChange={(e) => assignSelected({ satelliteIndex: parseInt(e.target.value, 10) })}
                className="input text-[10px] py-0.5 px-1 w-full"
              >
                {Array.from({ length: selPlanet.satelliteCount }, (_, si) => (
                  <option key={si} value={si}>{t(lang, 'Спутник')} {si + 1}</option>
                ))}
              </select>
            )}
            {selNode.folder && (
              <button
                onClick={() => assignFolderToPlanet(selNode.folder, selAssign.planetId)}
                className="w-full py-0.5 px-1.5 rounded bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border hover:border-accent text-[10px]"
              >
                {t(lang, 'Назначить всю папку на планету')}
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div data-tutorial="graph-view" className="h-full flex bg-paper dark:bg-dark-bg">
      <div className="flex-1 flex flex-col min-w-0">
        <div className="p-2 border-b border-border-light dark:border-dark-border flex items-center gap-1 flex-wrap">
          <div className="flex items-center rounded overflow-hidden border border-border-light dark:border-dark-border">
            <button onClick={() => { setMode('global'); setLocalCenter(null); }} title={t(lang, 'Общий граф')} className={`p-1.5 ${mode === 'global' ? 'bg-accent/10 text-accent dark:text-dark-accent' : ''}`}><MapIcon className="w-4 h-4" /></button>
            <button onClick={() => { const c = selected || currentNode?.id || null; setLocalCenter(c); setMode('local'); }} title={t(lang, 'Локальный граф выбранной заметки')} className={`p-1.5 ${mode === 'local' ? 'bg-accent/10 text-accent dark:text-dark-accent' : ''}`}><Crosshair className="w-4 h-4" /></button>
          </div>
          <CrystalTabRail activeKey={graphLinkMode} className="p-0.5 gap-0.5 rounded-lg border border-border-light dark:border-dark-border text-[11px] font-medium">
            <button
              data-cg-item="true"
              data-cg-active={graphLinkMode === 'vault' ? 'true' : undefined}
              onClick={() => {
                setGraphLinkMode('vault');
                setFilters((f) => ({ ...f, showFolders: false, showTags: false }));
                if (currentProject) updateProject({ graphLinkMode: 'vault' });
                setToast(t(lang, 'Режим заметок: только реальные связи [[...]]'));
              }}
              title={t(lang, 'Только заметки и вики-ссылки (без узлов папок и тегов)')}
              className={`px-2 py-1 transition-colors rounded-md ${graphLinkMode === 'vault' ? 'text-accent dark:text-dark-accent font-semibold' : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'}`}
            >
              {t(lang, 'Заметки и ссылки')}
            </button>
            <button
              data-cg-item="true"
              data-cg-active={graphLinkMode === 'full' ? 'true' : undefined}
              onClick={() => {
                setGraphLinkMode('full');
                setFilters((f) => ({ ...f, showFolders: true, showTags: true }));
                if (currentProject) updateProject({ graphLinkMode: 'full' });
                setToast(t(lang, 'Полный граф: заметки, папки и теги'));
              }}
              title={t(lang, 'Полный режим: папки, теги, иерархия и планеты')}
              className={`px-2 py-1 transition-colors rounded-md ${graphLinkMode === 'full' ? 'text-accent dark:text-dark-accent font-semibold' : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'}`}
            >
              {t(lang, 'Полный Ketharune')}
            </button>
          </CrystalTabRail>
          {dimMode === '2d' && (
            <button
              onClick={() => setPanTool((v) => !v)}
              title={t(lang, 'Инструмент «Рука» — перемещать граф не задевая узлы (H или Пробел)')}
              className={`p-1.5 rounded border ${panTool ? 'bg-accent text-white border-accent' : 'border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}
            >
              <Hand className="w-4 h-4" />
            </button>
          )}
          <CrystalTabRail activeKey={dimMode} className="p-0.5 gap-0.5 rounded-lg border border-border-light dark:border-dark-border text-[11px] font-semibold">
            <button
              data-cg-item="true"
              data-cg-active={dimMode === '2d' ? 'true' : undefined}
              onClick={() => {
                if (dimMode === '3d') {
                  persist3DNow(layout3D, planetConfig, camera3DRef.current);
                  setRunning3D(false);
                  setDimMode('2d');
                }
              }}
              title={t(lang, '2D-режим графа')}
              className={`px-2 py-1 transition-colors rounded-md ${dimMode === '2d' ? 'text-accent dark:text-dark-accent' : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'}`}
            >
              2D
            </button>
            <button
              data-cg-item="true"
              data-cg-active={dimMode === '3d' ? 'true' : undefined}
              onClick={() => {
                if (dimMode !== '3d') {
                  setRunning(false);
                  setDimMode('3d');
                }
              }}
              title={t(lang, 'Переключить граф в 3D-режим')}
              className={`px-2 py-1 flex items-center gap-1 transition-colors rounded-md ${dimMode === '3d' ? 'text-accent dark:text-dark-accent' : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'}`}
            >
              <Box className="w-3.5 h-3.5" /> 3D
            </button>
          </CrystalTabRail>
          {currentNode && model.byId.has(currentNode.id) && (
            <button onClick={() => { setSelected(currentNode.id); setMode('global'); setLocalCenter(null); focusNode(currentNode.id); }} title={t(lang, 'К текущей заметке')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated"><LocateFixed className="w-4 h-4" /></button>
          )}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2 top-1.5 text-ink-tertiary" />
            <input ref={searchInputRef} value={filters.query} onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))} onKeyDown={(e) => { if (e.key === 'Enter' && visibleNodes[0]) focusNode(visibleNodes[0].id); }} placeholder={t(lang, 'Поиск заметки...')} className="input text-xs pl-7 w-44" />
            {filters.query.trim() && (
              <div className="absolute z-40 mt-1 left-0 w-64 max-h-72 overflow-auto custom-scrollbar rounded-lg border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface shadow-xl p-1">
                {visibleNodes.length === 0 && <div className="px-2 py-1.5 text-ink-tertiary">{t(lang, 'Ничего не найдено')}</div>}
                {visibleNodes.slice(0, 12).map((n) => (
                  <button key={n.id} onClick={() => { setSelected(n.id); focusNode(n.id); setFilters((f) => ({ ...f, query: '' })); }} className="w-full text-left px-2 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: colorOf(n, filters.colorBy, communities.get(n.id), colorGroupsRef.current) }} />
                    <span className="truncate" data-i18n-ignore>{displayTitleStr(n.title, lang)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button onClick={() => setShowSettings((v) => !v)} title={t(lang, 'Фильтры и настройки')} className={`relative p-1.5 rounded ${showSettings ? 'bg-accent/10 text-accent dark:text-dark-accent' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}><Filter className="w-4 h-4" />{activeFilterCount > 0 && <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-accent text-white text-[9px] leading-[14px] text-center">{activeFilterCount}</span>}</button>
          <button
            onClick={() => {
              if (dimMode === '3d') {
                if (layout3D !== 'force3d') applyLayout3D('force3d');
                else setRunning3D((r) => !r);
              } else if (running) {
                setRunning(false);
              } else {
                reheatForce();
              }
            }}
            title={(dimMode === '3d' ? running3D : running) ? t(lang, 'Остановить раскладку') : t(lang, 'Запустить раскладку')}
            className={`p-1.5 rounded ${(dimMode === '3d' ? running3D : running) ? 'bg-accent/10 text-accent dark:text-dark-accent' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          {dimMode === '2d' && (
            <button onClick={() => setShowMinimap((v) => !v)} title={t(lang, 'Мини-карта')} className={`p-1.5 rounded ${showMinimap ? 'bg-accent/10 text-accent dark:text-dark-accent' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}><MapIcon className="w-4 h-4" /></button>
          )}
          <button onClick={() => { setPathMode((v) => !v); setPathStart(null); setPathEnd(null); }} title={t(lang, 'Кратчайший путь между двумя заметками')} className={`p-1.5 rounded ${pathMode ? 'bg-accent/10 text-accent dark:text-dark-accent' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}><GitBranch className="w-4 h-4" /></button>
          <button onClick={exportSvg} title={t(lang, 'Экспорт графа в SVG')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated"><Download className="w-4 h-4" /></button>
          <button onClick={() => exportPng(2)} title={t(lang, 'Экспорт в PNG')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated"><ImageDown className="w-4 h-4" /></button>
          <button onClick={exportJson} title={t(lang, 'Экспорт в JSON')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated"><FileJson className="w-4 h-4" /></button>
          <button onClick={() => fileRef.current?.click()} title={t(lang, 'Импорт графа из JSON')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated"><Upload className="w-4 h-4" /></button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={onImportFile} />
          <button onClick={saveView} title={t(lang, 'Сохранить текущий вид')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated"><Bookmark className="w-4 h-4" /></button>
          <button onClick={() => { lastFocus.current = document.activeElement as HTMLElement; setPaletteOpen(true); setPaletteQuery(''); setPaletteIndex(0); }} title={t(lang, 'Команды графа (Ctrl+G)')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated"><Command className="w-4 h-4" /></button>
          {dimMode === '2d' && (
            <select
              value={layout}
              onChange={(e) => applyLayout(e.target.value as LayoutKind)}
              title={t(lang, 'Раскладка')}
              className="input text-[11px] py-0.5 px-1.5 w-auto hidden md:block"
            >
              <option value="custom">{t(lang, 'Настраиваемая')}</option>
              <option value="planet">{t(lang, 'Планетарная')}</option>
              <option value="clustered">{t(lang, 'Кластерная')}</option>
              <option value="force">{t(lang, 'Силовая')}</option>
              <option value="radial">{t(lang, 'Радиальная')}</option>
              <option value="hierarchical">{t(lang, 'Иерархическая')}</option>
            </select>
          )}
          <div className="flex-1" />
          {(() => {
            const cap = useCanvas ? canvasCapNodes : MAX_RENDER_NODES;
            const totalVis = useCanvas ? visibleNodes.length : allRenderNodes.length;
            return (
              <span className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary mr-1">
                {visibleNodes.length} {t(lang, 'Узлов')} · {visibleEdges.length} {t(lang, 'Связей')}
                {totalVis > cap && <span className="text-accent dark:text-dark-accent ml-1">({t(lang, 'показано {n}', { n: cap })})</span>}
              </span>
            );
          })()}
          <button onClick={() => zoomAt(1 / 1.22, size.w / 2, size.h / 2)} title={t(lang, 'Отдалить')} className="p-1"><ZoomOut className="w-4 h-4" /></button>
          <input
            type="number"
            min={1}
            max={400}
            step={1}
            value={zoomText}
            onChange={(e) => setZoomText(e.target.value.replace(/[^\d]/g, ''))}
            onBlur={commitZoom}
            onKeyDown={(e) => { if (e.key === 'Enter') { (e.target as HTMLInputElement).blur(); } }}
            className="w-14 text-xs text-center bg-transparent border border-border-light dark:border-dark-border rounded px-1 py-0.5"
          />
          <button onClick={() => setDimOthers((v) => !v)} title={dimOthers ? t(lang, 'Не затемнять остальной граф') : t(lang, 'Затемнять остальной граф')} className={`p-1.5 rounded ${!dimOthers ? 'bg-accent/10 text-accent dark:text-dark-accent' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}>{dimOthers ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}</button>
          <button onClick={() => zoomAt(1.22, size.w / 2, size.h / 2)} title={t(lang, 'Приблизить')} className="p-1"><ZoomIn className="w-4 h-4" /></button>
          <button onClick={fit} title={t(lang, 'Показать всё (Ctrl+F)')} className="p-1"><Maximize className="w-4 h-4" /></button>
          <button onClick={toggleFullscreen} title={isFullscreen ? t(lang, 'Выйти из полноэкранного режима') : t(lang, 'На весь экран')} className="p-1">{isFullscreen ? <Shrink className="w-4 h-4" /> : <Expand className="w-4 h-4" />}</button>
        </div>

        {dimMode === '3d' && (
          <div className="px-2.5 py-1.5 border-b border-border-light dark:border-dark-border bg-paper-surface/90 dark:bg-dark-surface/90 flex items-center gap-2 flex-wrap text-[11px]">
            <span className="font-semibold text-accent dark:text-dark-accent flex items-center gap-1">
              <Globe2 className="w-3.5 h-3.5" /> {t(lang, '3D-раскладка')}:
            </span>
            <select
              value={layout3D}
              onChange={(e) => applyLayout3D(e.target.value as Layout3DKind)}
              className="input text-[11px] py-0.5 px-1.5 w-auto"
            >
              <option value="custom3d">{t(lang, 'Настраиваемая 3D')}</option>
              <option value="planet">{t(lang, 'Планетарная')}</option>
              <option value="clusters3d">{t(lang, '3D-кластеры')}</option>
              <option value="sphere">{t(lang, 'Сфера')}</option>
              <option value="galaxy">{t(lang, 'Галактика')}</option>
              <option value="helix">{t(lang, 'Двойная спираль')}</option>
              <option value="cube">{t(lang, '3D-куб')}</option>
              <option value="force3d">{t(lang, '3D-силовая')}</option>
            </select>

            <label className="flex items-center gap-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={invertDrag3D}
                onChange={(e) => toggleInvertDrag3D(e.target.checked)}
              />
              <span>{t(lang, 'Инвертировать управление мышкой (3D)')}</span>
            </label>

            <button
              onClick={() => {
                const nextSpin = !(planetarySystem.autoRotate || planetConfig.autoRotate);
                updatePlanetConfig({ autoRotate: nextSpin }, false);
              }}
              className={`px-2 py-0.5 rounded flex items-center gap-1 border border-border-light dark:border-dark-border ${(planetarySystem.autoRotate || planetConfig.autoRotate) ? 'bg-accent/15 text-accent dark:text-dark-accent border-accent/40' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}
              title={t(lang, 'Автовращение 3D-графа')}
            >
              <Orbit className="w-3 h-3" /> {t(lang, 'Вращение')}
            </button>

            {userMoved3DCount > 0 && (
              <button
                onClick={resetUserMoves3D}
                className="px-2 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated hover:text-accent text-ink-secondary"
                title={t(lang, 'Сбросить ручные 3D-позиции')}
              >
                {t(lang, 'Сбросить позиции')} ({userMoved3DCount})
              </button>
            )}

            <span className="ml-auto text-[10px] text-ink-tertiary dark:text-dark-text-tertiary hidden xl:inline">
              {t(lang, 'ЛКМ — вращение · Shift/ПКМ — сдвиг · Узел — переместить в 3D')}
            </span>
          </div>
        )}

        {mode === 'local' && (
          <div className="px-3 py-1 text-[11px] bg-accent/10 text-accent dark:text-dark-accent flex items-center gap-2 flex-wrap">
            <span>{t(lang, 'Локальный граф')}: <b>{displayTitleStr(model.byId.get(localCenter || '')?.title || '', lang) || '—'}</b></span>
            <label className="flex items-center gap-1">{t(lang, 'Глубина')}
              <select value={depth} onChange={(e) => setDepth(parseInt(e.target.value))} className="bg-transparent border-none outline-none">
                {[1, 2, 3, 4].map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-1">{t(lang, 'Направление')}
              <select value={dir} onChange={(e) => setDir(e.target.value as Dir)} className="bg-transparent border-none outline-none">
                <option value="both">{t(lang, 'Оба')}</option>
                <option value="in">{t(lang, 'Входящие')}</option>
                <option value="out">{t(lang, 'Исходящие')}</option>
              </select>
            </label>
            <button onClick={() => setMode('global')} className="ml-auto text-[11px] px-2 py-0.5 rounded bg-accent text-white">{t(lang, 'К общему графу')}</button>
          </div>
        )}

        {pathMode && (
          <div className="px-3 py-1 text-[11px] bg-accent/10 text-accent dark:text-dark-accent flex items-center gap-2 flex-wrap">
            <span>{t(lang, 'Кратчайший путь: нажмите первую заметку, затем вторую.')}</span>
            {path && <span className="font-medium">{t(lang, 'Путь найден: {n} узлов', { n: path.length })}</span>}
            {!path && pathStart && pathEnd && <span>{t(lang, 'Путь не найден')}</span>}
            {pathEnd && model.byId.get(pathEnd)?.kind === 'doc' && <button onClick={() => openDoc(pathEnd)} className="text-[11px] px-2 py-0.5 rounded bg-accent text-white">{t(lang, 'Открыть документ')}</button>}
            <button onClick={() => { setPathStart(null); setPathEnd(null); }} className="ml-auto text-[11px] px-2 py-0.5 rounded bg-accent text-white">{t(lang, 'Сброс')}</button>
          </div>
        )}

        {multi.size >= 2 && (
          <div className="px-3 py-1 text-[11px] bg-violet-500/10 text-violet-700 dark:text-violet-400 flex items-center gap-1.5 flex-wrap">
            <span>{t(lang, 'Выбрано: {n}', { n: multi.size })}</span>
            <span>· {t(lang, 'Общих соседей: {n}', { n: common.length })}</span>
            {common[0] && <button onClick={() => { setSelected(common[0].id); focusNode(common[0].id); }} className="px-2 py-0.5 rounded bg-violet-500 text-white">{t(lang, 'К общему соседу')}</button>}
            <button onClick={() => togglePinSelectedGroup(true)} className="px-1.5 py-0.5 rounded border border-violet-500/40 hover:bg-violet-500/20">{t(lang, 'Закрепить выбранные')}</button>
            <button onClick={() => togglePinSelectedGroup(false)} className="px-1.5 py-0.5 rounded border border-violet-500/40 hover:bg-violet-500/20">{t(lang, 'Открепить выбранные')}</button>
            {dimMode === '2d' && (
              <>
                <button onClick={() => alignMultiNodes('circle')} className="px-1.5 py-0.5 rounded border border-violet-500/40 hover:bg-violet-500/20">{t(lang, 'В круг')}</button>
                <button onClick={() => alignMultiNodes('row')} className="px-1.5 py-0.5 rounded border border-violet-500/40 hover:bg-violet-500/20">{t(lang, 'В ряд')}</button>
              </>
            )}
            {(layout === 'planet' || layout3D === 'planet' || (layout === 'custom' && customSubLayout === 'planet') || (layout3D === 'custom3d' && customSubLayout3D === 'planet')) && planetarySystem.planets.length > 1 && (
              <select
                defaultValue=""
                onChange={(e) => {
                  const pid = e.target.value;
                  if (!pid) return;
                  const nextAssign = { ...planetarySystem.assignments };
                  for (const id of multi) nextAssign[id] = { planetId: pid, zone: 'auto' };
                  applyPlanetarySystem({ ...planetarySystem, assignments: nextAssign }, true, dimModeRef.current === '3d');
                  setToast(t(lang, 'Назначено узлов на планету: {n}', { n: multi.size }));
                  e.target.value = '';
                }}
                className="input text-[10px] py-0 px-1 w-auto"
              >
                <option value="">{t(lang, 'На планету…')}</option>
                {planetarySystem.planets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            )}
            <button onClick={() => setMulti(new Set())} className="ml-auto text-[11px] px-2 py-0.5 rounded bg-violet-500 text-white">{t(lang, 'Снять выбор')}</button>
          </div>
        )}

        {activeFilterCount > 0 && (
          <div className="px-3 py-1 text-[11px] bg-amber-500/10 text-amber-700 dark:text-amber-400 flex items-center gap-2 flex-wrap">
            <span className="font-medium">{t(lang, 'Активных фильтров: {n}', { n: activeFilterCount })}</span>
            {filters.query.trim() && <span className="px-1 rounded bg-amber-500/20">{t(lang, 'поиск: «{q}»', { q: filters.query.trim() })}</span>}
            {filters.tags.length > 0 && <span className="px-1 rounded bg-amber-500/20">{t(lang, 'теги: {n}', { n: filters.tags.length })}</span>}
            {filters.folders.length > 0 && <span className="px-1 rounded bg-amber-500/20">{t(lang, 'папки: {n}', { n: filters.folders.length })}</span>}
            {filters.types.length > 0 && <span className="px-1 rounded bg-amber-500/20">{t(lang, 'типы: {n}', { n: filters.types.length })}</span>}
            {filters.statuses.length > 0 && <span className="px-1 rounded bg-amber-500/20">{t(lang, 'статусы: {n}', { n: filters.statuses.length })}</span>}
            <button onClick={resetFilters} className="ml-auto text-[11px] px-2 py-0.5 rounded bg-amber-500 text-white">{t(lang, 'Сбросить всё')}</button>
          </div>
        )}

        <div
          ref={containerRef}
          className="relative flex-1 overflow-hidden"
          onPointerDown={onBgDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerLeave={onUp}
          style={
            dimMode === '3d'
              ? {
                  background: theme === 'dark'
                    ? 'radial-gradient(circle at 50% 45%, #1d1b24 0%, #111015 100%)'
                    : theme === 'sepia'
                      ? 'radial-gradient(circle at 50% 45%, #f7f0de 0%, #ebe0c8 100%)'
                      : 'radial-gradient(circle at 50% 45%, #fdfaf3 0%, #f1ece0 100%)',
                  cursor: orbit3DRef.current || drag3DRef.current ? 'grabbing' : hover ? 'pointer' : 'grab',
                }
              : {
                  backgroundImage: 'radial-gradient(circle, rgba(150,140,120,0.22) 1px, transparent 1px)',
                  backgroundSize: `${24 * camera.k}px ${24 * camera.k}px`,
                  backgroundPosition: `${camera.x}px ${camera.y}px`,
                  cursor: panRef.current ? 'grabbing' : panTool || spacePanRef.current ? 'grab' : hover ? 'pointer' : hoverEdge ? 'help' : 'grab',
                }
          }
        >
          {useCanvas ? (
            <canvas
              ref={canvasRef}
              data-graph-canvas="1"
              className="absolute inset-0 w-full h-full block"
              onClick={(e) => {
                if (nodeMoved.current) return;
                const hit = hitTestNode(e.clientX, e.clientY);
                if (!hit) return;
                if (e.ctrlKey || e.metaKey) {
                  setMulti((prev) => { const next = new Set(prev); if (next.has(hit.id)) next.delete(hit.id); else next.add(hit.id); return next; });
                  setSelected(hit.id);
                } else {
                  setMulti(new Set());
                  onNodeClick(hit);
                }
              }}
              onDoubleClick={(e) => {
                const hit = hitTestNode(e.clientX, e.clientY);
                if (hit) openDoc(hit.id);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                if (suppressNextContextMenuRef.current || orbit3DRef.current?.moved) {
                  suppressNextContextMenuRef.current = false;
                  return;
                }
                const hit = hitTestNode(e.clientX, e.clientY);
                if (hit) {
                  setCanvasMenu(null);
                  setMenu({ x: e.clientX, y: e.clientY, id: hit.id });
                } else if (dimModeRef.current === '2d') {
                  const rect = containerRef.current?.getBoundingClientRect();
                  if (rect) {
                    const cam = cameraRef.current;
                    const wx = (e.clientX - rect.left - cam.x) / cam.k;
                    const wy = (e.clientY - rect.top - cam.y) / cam.k;
                    setMenu(null);
                    setCanvasMenu({ x: e.clientX, y: e.clientY, wx, wy });
                  }
                }
              }}
            />
          ) : (
            <>
              <svg data-export="grid" className="absolute inset-0 w-full h-full">
                <defs>
                  <marker id="g-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="#94a3b8" />
                  </marker>
                </defs>
                <g transform={`translate(${camera.x},${camera.y}) scale(${camera.k})`}>
                  {renderEdges.map((e: GEdge, ei: number) => {
                    const a = pos(e.source); const b = pos(e.target);
                    const focus = hover || selected;
                    const onPath = pathEdgeSet.has(`${e.source}|${e.target}`);
                    const active = onPath || (focus && (e.source === focus || e.target === focus));
                    const dim = dimOthers && neighborIds ? !(neighborIds.has(e.source) && neighborIds.has(e.target)) : false;
                    const stroke = onPath ? '#dc2626' : active ? '#d97706' : e.kind === 'tag' ? '#0d9488' : '#94a3b8';
                    const mx = (a.x + b.x) / 2; const my = (a.y + b.y) / 2;
                    const dx = b.x - a.x; const dy = b.y - a.y;
                    const len = Math.hypot(dx, dy) || 1;
                    const curve = filters.straightEdges ? 0 : (ei % 2 === 0 ? 1 : -1) * Math.min(28, len * 0.12);
                    const cx = mx - (dy / len) * curve; const cy = my + (dx / len) * curve;
                    const d = filters.straightEdges ? `M ${a.x} ${a.y} L ${b.x} ${b.y}` : `M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`;
                    return (
                      <g key={e.id}>
                        <path d={d} fill="none" stroke="transparent" strokeWidth={12}
                          onPointerEnter={() => setHoverEdge(e.id)} onPointerLeave={() => setHoverEdge((h) => (h === e.id ? null : h))} style={{ cursor: 'help' }} />
                        <path d={d} fill="none"
                          stroke={stroke}
                          strokeWidth={onPath ? 3 : active ? 2.2 : 1}
                          opacity={dim && !onPath ? 0.12 : onPath ? 1 : active ? 0.95 : 0.45}
                          strokeDasharray={e.kind === 'tag' ? '3 3' : undefined}
                          markerEnd={(filters.showArrows || (mode === 'local' && dir !== 'both')) && e.kind !== 'tag' ? 'url(#g-arrow)' : undefined}
                          style={{ pointerEvents: 'none' }} />
                      </g>
                    );
                  })}
                </g>
              </svg>

              <svg data-export="graph" className="absolute inset-0 w-full h-full">
                <g transform={`translate(${camera.x},${camera.y}) scale(${camera.k})`}>
              {renderNodes.map((n) => {
                const p = pos(n.id);
                const r = radiusOf(n, filters.sizeByDegree);
                const isSel = selected === n.id;
                const isHover = hover === n.id;
                const isNb = neighborIds?.has(n.id) && !isSel;
                const dim = dimOthers && neighborIds ? !neighborIds.has(n.id) : false;
                const color = colorOf(n, filters.colorBy, communities.get(n.id), colorGroupsRef.current);
                const isPath = pathSet.has(n.id);
                const isMulti = multi.has(n.id);
                const isPinned = pinnedNodes.has(n.id);
                const depth = localDepthMap?.get(n.id);
                const depthOpacity = depth === undefined ? 1 : depth === 0 ? 1 : depth === 1 ? 0.95 : Math.max(0.3, 1 - (depth - 1) * 0.24);
                const showLabel = filters.showLabels && (largeGraph
                  ? (isSel || isHover || n.degree > 10)
                  : (camera.k > 0.55 || isSel || isHover || n.degree > 6));
                return (
                  <g key={n.id} data-graph-node={n.id} transform={`translate(${p.x},${p.y})`} opacity={(dim && !isPath ? 0.25 : 1) * depthOpacity}
                    onPointerDown={(e) => onNodeDown(e, n)}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (nodeMoved.current) return;
                      if (e.ctrlKey || e.metaKey) {
                        setMulti((prev) => { const next = new Set(prev); if (next.has(n.id)) next.delete(n.id); else next.add(n.id); return next; });
                        setSelected(n.id);
                      } else {
                        setMulti(new Set());
                        onNodeClick(n);
                      }
                    }}
                    onPointerEnter={() => setHover(n.id)}
                    onPointerLeave={() => setHover((h) => (h === n.id ? null : h))}
                    onDoubleClick={(e) => { e.stopPropagation(); openDoc(n.id); }}
                    onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setMenu({ x: e.clientX, y: e.clientY, id: n.id }); }}
                    style={{ cursor: 'pointer' }}>
                    <title>{displayTitleStr(n.title, lang)}</title>
                    {(() => {
                      const sh = shapeById[n.id] ?? nodeShape;
                      return (
                        <>
                          {(isSel || isHover || isNb || isPath || isMulti || depth === 0) && shapeOutlineEl(sh, r + 5, isPath ? '#dc2626' : isMulti ? '#7c3aed' : (isSel || depth === 0) ? '#d97706' : color, isSel || isPath || isMulti || depth === 0 ? 2 : 1, 0.85)}
                          {isPinned && shapeOutlineEl(sh, r + 3, '#0d9488', 1.5, 0.9, '3 2')}
                          {n.kind === 'folder' && shapeOutlineEl(sh, r + 3.2, color, 1.5, 0.85)}
                          {depth === 0 && shapeOutlineEl(sh, r + 9, '#d97706', 1, 0.5)}
                          {shapeEl(sh, r, color, n.kind === 'ghost')}
                        </>
                      );
                    })()}
                    {showLabel && (
                      <text x={0} y={r + 13} textAnchor="middle" fontSize={11 / Math.max(0.7, camera.k)} fill="currentColor" className="text-ink dark:text-dark-text pointer-events-none select-none" style={{ paintOrder: 'stroke', stroke: theme === 'dark' ? 'rgba(18,16,14,0.8)' : theme === 'sepia' ? 'rgba(244,236,216,0.88)' : 'rgba(251,247,240,0.88)', strokeWidth: 3 / Math.max(0.7, camera.k), strokeLinejoin: 'round' }}>
                        {displayTitleStr(n.title, lang).length > 28 ? displayTitleStr(n.title, lang).slice(0, 27) + '…' : displayTitleStr(n.title, lang)}
                      </text>
                    )}
                  </g>
                );
              })}
                </g>
              </svg>
            </>
          )}

          {marqueeRect && (
            <div
              className="absolute z-20 pointer-events-none rounded border border-dashed border-accent bg-accent/15"
              style={{ left: marqueeRect.x, top: marqueeRect.y, width: marqueeRect.w, height: marqueeRect.h }}
            />
          )}

          {dimMode === '3d' && (
            <div className="absolute left-3 bottom-3 z-20 flex items-center gap-1 rounded-lg border border-border-light dark:border-dark-border bg-paper-surface/90 dark:bg-dark-surface/90 backdrop-blur px-1.5 py-1 shadow-md text-[10px]">
              <button onClick={() => animateCamera3D({ ...camera3DRef.current, yaw: 0.55, pitch: 0.34, panX: 0, panY: 0 })} className="px-1.5 py-0.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">{t(lang, 'Изометрия')}</button>
              <button onClick={() => animateCamera3D({ ...camera3DRef.current, yaw: 0, pitch: 1.46, panX: 0, panY: 0 })} className="px-1.5 py-0.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">{t(lang, 'Сверху')}</button>
              <button onClick={() => animateCamera3D({ ...camera3DRef.current, yaw: 0, pitch: 0, panX: 0, panY: 0 })} className="px-1.5 py-0.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">{t(lang, 'Спереди')}</button>
              <button onClick={() => animateCamera3D({ ...camera3DRef.current, yaw: Math.PI / 2, pitch: 0, panX: 0, panY: 0 })} className="px-1.5 py-0.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">{t(lang, 'Сбоку')}</button>
              <span className="w-px h-3 bg-border-light dark:bg-dark-border mx-0.5" />
              <button
                onClick={() => {
                  const pts = Object.values(pos3DRef.current);
                  let maxR = 160;
                  for (const p of pts) {
                    const r = Math.hypot(p.x, p.y, p.z);
                    if (r > maxR) maxR = r;
                  }
                  const minDim = Math.max(240, Math.min(size.w, size.h));
                  const fitDist = Math.max(260, Math.min(12000, (maxR * DEFAULT_CAMERA_3D.fov) / (minDim * 0.36) + maxR * 0.35));
                  animateCamera3D({ ...DEFAULT_CAMERA_3D, dist: fitDist });
                }}
                className="px-1.5 py-0.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-accent dark:text-dark-accent"
              >
                {t(lang, 'Сброс вида')}
              </button>
            </div>
          )}

          {hoverNode && !pathMode && !menu && !canvasMenu && (() => {
            const color = colorOf(hoverNode, filters.colorBy, communities.get(hoverNode.id), colorGroupsRef.current);
            const cardW = 224;
            const left = Math.max(8, Math.min(pointer.x + 14, size.w - cardW - 8));
            const top = Math.max(8, Math.min(pointer.y + 14, size.h - 150));
            const docMeta = hoverNode.docId ? docMetaById.get(hoverNode.docId) : undefined;
            const kindLabel = hoverNode.kind === 'doc'
              ? (hoverNode.folder || t(lang, 'Корень'))
              : hoverNode.kind === 'folder'
                ? t(lang, 'Папка')
                : hoverNode.kind === 'tag'
                  ? t(lang, 'Тег')
                  : t(lang, 'Неразрешённая ссылка');
            const pAssign = planetarySystem.assignments[hoverNode.id];
            const pObj = pAssign ? planetarySystem.planets.find((p) => p.id === pAssign.planetId) : null;
            return (
              <div className="absolute z-30 rounded-lg border border-border-light dark:border-dark-border bg-paper-surface/95 dark:bg-dark-surface/95 backdrop-blur shadow-xl p-2 text-[11px] pointer-events-none" style={{ left, top, width: cardW }}>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: color }} />
                  <span className="font-medium truncate flex-1" data-i18n-ignore>{displayTitleStr(hoverNode.title, lang)}</span>
                  {pinnedNodes.has(hoverNode.id) && <Pin className="w-3 h-3 text-indigo-500 shrink-0" />}
                </div>
                <div className="text-ink-tertiary dark:text-dark-text-tertiary mb-1">
                  {kindLabel}
                  {' · '}{hoverNode.degree} {t(lang, 'Связей')}
                  {docMeta ? ` · ${docMeta.words} ${t(lang, 'слов')}` : ''}
                </div>
                {(() => {
                  const sInfo = structureMap.get(hoverNode.id);
                  if (!sInfo) return null;
                  return (
                    <div className="mb-1 px-1.5 py-1 rounded bg-paper-elevated/80 dark:bg-dark-elevated/80 border border-border-light/60 dark:border-dark-border/60 text-[10px]">
                      <div className="font-semibold text-accent dark:text-dark-accent">{roleLabel(sInfo.role)}</div>
                      <div className="text-ink-secondary dark:text-dark-text-secondary leading-snug">{roleReason(hoverNode.id)}</div>
                    </div>
                  );
                })()}
                {pObj && (layout === 'planet' || layout3D === 'planet' || (layout === 'custom' && customSubLayout === 'planet') || (layout3D === 'custom3d' && customSubLayout3D === 'planet')) && (
                  <div className="text-[10px] text-accent dark:text-dark-accent mb-1 truncate">
                    {pObj.name} · {pAssign.zone}
                  </div>
                )}
                {docMeta?.synopsis && (
                  <div className="text-[10px] text-ink-secondary dark:text-dark-text-secondary line-clamp-2 mb-1">
                    {docMeta.synopsis}
                  </div>
                )}
                {hoverNode.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {hoverNode.tags.slice(0, 6).map((tg) => <span key={tg} className="px-1 rounded bg-paper-elevated dark:bg-dark-elevated">#{tg}</span>)}
                  </div>
                )}
              </div>
            );
          })()}

          {hoverEdge && (() => {
            const e = edgeById.get(hoverEdge);
            if (!e) return null;
            const s = model.byId.get(e.source); const target = model.byId.get(e.target);
            const left = Math.max(8, Math.min(pointer.x + 14, size.w - 228));
            const top = Math.max(8, Math.min(pointer.y + 14, size.h - 60));
            return (
              <div className="absolute z-30 rounded-md border border-border-light dark:border-dark-border bg-paper-surface/95 dark:bg-dark-surface/95 backdrop-blur shadow-lg px-2 py-1 text-[11px] pointer-events-none max-w-[260px]" style={{ left, top }}>
                <span className="text-ink-tertiary">
                  {e.kind === 'tag' ? t(lang, 'общий тег') : e.kind === 'folder' ? t(lang, 'входит в папку') : e.kind === 'nest' ? t(lang, 'вложен в документ') : t(lang, 'вики-ссылка')}
                </span>
                {' '}<span className="font-medium">{s?.title}</span>
                <span className="text-ink-tertiary"> → </span>
                <span className="font-medium">{target?.title}</span>
              </div>
            );
          })()}

          {visibleNodes.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-ink-tertiary dark:text-dark-text-tertiary text-sm pointer-events-none">
              {model.nodes.filter((n) => n.kind === 'doc').length === 0 ? (
                <span>{t(lang, 'В проекте пока нет заметок — создайте первую, и она появится здесь.')}</span>
              ) : (
                <>
                  <span>{t(lang, 'Нет заметок, удовлетворяющих фильтрам.')}</span>
                  {activeFilterCount > 0 && <button onClick={resetFilters} className="pointer-events-auto text-xs px-2 py-1 rounded bg-accent text-white">{t(lang, 'Сбросить фильтры')}</button>}
                </>
              )}
            </div>
          )}
        </div>

        {showMinimap && dimMode === '2d' && minimap()}

        {menu && <div className="fixed inset-0 z-40" onPointerDown={() => setMenu(null)} />}
        {menu && (() => {
          const n = model.byId.get(menu.id);
          if (!n) return null;
          return (
            <div className="keth-context-menu keth-popover fixed z-[10090] w-60 rounded-xl border border-border-light dark:border-dark-border bg-paper/96 dark:bg-dark-surface/96 backdrop-blur-xl shadow-[0_18px_48px_-12px_rgba(0,0,0,0.45)] p-1.5 text-xs" onPointerDown={(e) => e.stopPropagation()} style={{ left: Math.max(10, Math.min(menu.x, window.innerWidth - 252)), top: Math.max(10, Math.min(menu.y, window.innerHeight - 360)) }}>
              <div className="px-2.5 pt-1 pb-1.5 mb-1 border-b border-border-light/70 dark:border-white/10 font-semibold text-[11px] truncate text-ink dark:text-dark-text">{displayTitleStr(n.title, lang)}</div>
              {n.kind === 'doc' && <button onClick={() => { openDoc(n.id); setMenu(null); }} className="w-full text-left px-2 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-2"><ExternalLink className="w-3.5 h-3.5" /> {t(lang, 'Открыть заметку')}</button>}
              {n.kind === 'doc' && <button onClick={async () => { const next = await showPrompt(t(lang, 'Новое название'), n.title); if (next && next.trim()) { updateNode(n.id, { title: next.trim().slice(0, 120) }); void saveProject(); } setMenu(null); }} className="w-full text-left px-2 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-2"><Copy className="w-3.5 h-3.5" /> {t(lang, 'Переименовать')}</button>}
              <button onClick={() => { focusNode(n.id); setMenu(null); }} className="w-full text-left px-2 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-2"><Crosshair className="w-3.5 h-3.5" /> {t(lang, 'Фокус')}</button>
              <button onClick={() => { togglePinNode(n.id); setMenu(null); }} className="w-full text-left px-2 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-2">
                {pinnedNodes.has(n.id) ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                {pinnedNodes.has(n.id) ? t(lang, 'Открепить узел') : t(lang, 'Закрепить узел')}
              </button>
              <button onClick={() => { setLocalCenter(n.id); setMode('local'); setMenu(null); }} className="w-full text-left px-2 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-2"><MapIcon className="w-3.5 h-3.5" /> {t(lang, 'Локальный граф')}</button>
              <button onClick={() => { selectWithNeighbors(n.id); setMenu(null); }} className="w-full text-left px-2 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-2"><MousePointerClick className="w-3.5 h-3.5" /> {t(lang, 'Выбрать соседей')}</button>
              {(layout === 'planet' || layout3D === 'planet' || (layout === 'custom' && customSubLayout === 'planet') || (layout3D === 'custom3d' && customSubLayout3D === 'planet')) && planetarySystem.planets[0] && (
                <button
                  onClick={() => {
                    const targetPid = planetarySystem.assignments[n.id]?.planetId || planetarySystem.planets[0].id;
                    const nextPlanets = planetarySystem.planets.map((p) => (p.id === targetPid ? { ...p, coreNodeId: n.id } : p));
                    applyPlanetarySystem({ ...planetarySystem, planets: nextPlanets }, true, dimModeRef.current === '3d');
                    setMenu(null);
                  }}
                  className="w-full text-left px-2 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-2"
                >
                  <Globe2 className="w-3.5 h-3.5" /> {t(lang, 'Сделать ядром планеты')}
                </button>
              )}
              {n.kind === 'ghost' && <button onClick={() => createFromGhost(n)} className="w-full text-left px-2 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-2"><FilePlus2 className="w-3.5 h-3.5" /> {t(lang, 'Создать заметку «{title}»', { title: n.title })}</button>}
              {multi.size >= 2 && n.kind === 'doc' && <button onClick={() => connectSelected(n.title)} className="w-full text-left px-2 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-2"><Link2 className="w-3.5 h-3.5" /> {t(lang, 'Связать выбранные с этой')}</button>}
              {currentNode && n.kind === 'doc' && <button onClick={() => addLinkToCurrent(n.title)} className="w-full text-left px-2 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-2"><Link2 className="w-3.5 h-3.5" /> {t(lang, 'Сослаться из текущей')}</button>}
              {currentNode && n.kind === 'doc' && currentNode.content.includes(`[[${n.title}]]`) && <button onClick={() => removeLinkTo(n.title)} className="w-full text-left px-2 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-2 text-red-500"><Unlink className="w-3.5 h-3.5" /> {t(lang, 'Удалить связь из текущей')}</button>}
              <button onClick={() => { navigator.clipboard?.writeText(`[[${n.title}]]`); setMenu(null); }} className="w-full text-left px-2 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-2"><Link2 className="w-3.5 h-3.5" /> {t(lang, 'Копировать [[ссылку]]')}</button>
              {n.kind === 'doc' && <button onClick={() => { deleteNode(n.id); void saveProject(); setMenu(null); }} className="w-full text-left px-2 py-1.5 rounded hover:bg-red-500/10 text-red-500 flex items-center gap-2"><Trash2 className="w-3.5 h-3.5" /> {t(lang, 'Удалить в корзину')}</button>}
            </div>
          );
        })()}

        {canvasMenu && <div className="fixed inset-0 z-40" onPointerDown={() => setCanvasMenu(null)} />}
        {canvasMenu && (
          <div className="keth-context-menu keth-popover fixed z-[10090] w-56 rounded-xl border border-border-light dark:border-dark-border bg-paper/96 dark:bg-dark-surface/96 backdrop-blur-xl shadow-[0_18px_48px_-12px_rgba(0,0,0,0.45)] p-1.5 text-xs" onPointerDown={(e) => e.stopPropagation()} style={{ left: Math.max(10, Math.min(canvasMenu.x, window.innerWidth - 236)), top: Math.max(10, Math.min(canvasMenu.y, window.innerHeight - 240)) }}>
            <div className="px-2.5 pt-1 pb-1.5 mb-1 border-b border-border-light/70 dark:border-white/10 font-semibold text-[11px] truncate text-ink dark:text-dark-text">{t(lang, 'Граф связей')}</div>
            <button onClick={() => { const { wx, wy } = canvasMenu; setCanvasMenu(null); void createDocAt(wx, wy); }} className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-accent/12 hover:text-accent dark:hover:text-amber-300 flex items-center gap-2"><FilePlus2 className="w-3.5 h-3.5" /> {t(lang, 'Создать заметку здесь')}</button>
            <button onClick={() => { fit(); setCanvasMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-accent/12 hover:text-accent dark:hover:text-amber-300 flex items-center gap-2"><Maximize className="w-3.5 h-3.5" /> {t(lang, 'Показать весь граф')}</button>
            <button onClick={() => { rememberCurrentPositions(); setCanvasMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-accent/12 hover:text-accent dark:hover:text-amber-300 flex items-center gap-2"><Bookmark className="w-3.5 h-3.5" /> {t(lang, 'Запомнить расстановку')}</button>
            <div className="my-1 mx-2 h-px bg-border-light/80 dark:bg-white/10" />
            <button onClick={() => { setFilters((f) => ({ ...f, straightEdges: !f.straightEdges })); setCanvasMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-accent/12 hover:text-accent dark:hover:text-amber-300 flex items-center gap-2"><Link2 className="w-3.5 h-3.5" /> {filters.straightEdges ? t(lang, 'Изогнутые') : t(lang, 'Ровные')}</button>
            <button onClick={() => { setFilters((f) => ({ ...f, showLabels: !f.showLabels })); setCanvasMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-accent/12 hover:text-accent dark:hover:text-amber-300 flex items-center gap-2"><Eye className="w-3.5 h-3.5" /> {t(lang, 'Подписи узлов')}</button>
          </div>
        )}
      </div>

      {showSettings && <div className="w-72 border-l border-border-light dark:border-dark-border flex flex-col graph-settings-panel">
        <div className="p-2 border-b border-border-light dark:border-dark-border flex items-center justify-between">
          <span className="text-sm font-medium">{t(lang, 'Настройки графа')}</span>
          <button onClick={() => { resetFilters(); setNodeShape('circle'); setRenderMode('auto'); reheatForce({ repulsion: 9000, link: 90, linkStrength: 0.35, gravity: 0.03 }); }} title={t(lang, 'Сбросить')} className="p-1"><RotateCcw className="w-4 h-4" /></button>
        </div>
        <div className="flex-1 overflow-auto custom-scrollbar p-3 space-y-4 text-xs">
          <div>
            <div className="font-medium mb-1">{t(lang, 'Отображение')}</div>
            <label className="flex items-center gap-2 py-0.5"><input type="checkbox" checked={filters.showLabels} onChange={(e) => setFilters((f) => ({ ...f, showLabels: e.target.checked }))} /> {t(lang, 'Подписи узлов')}</label>
            <label className="flex items-center gap-2 py-0.5"><input type="checkbox" checked={showMinimap} onChange={(e) => setShowMinimap(e.target.checked)} /> {t(lang, 'Мини-карта')}</label>
            <label className="flex items-center gap-2 py-0.5"><input type="checkbox" checked={filters.sizeByDegree} onChange={(e) => setFilters((f) => ({ ...f, sizeByDegree: e.target.checked }))} /> {t(lang, 'Размер по связям')}</label>
            <label className="flex items-center gap-2 py-0.5"><input type="checkbox" checked={filters.showIsolated} onChange={(e) => setFilters((f) => ({ ...f, showIsolated: e.target.checked }))} /> {t(lang, 'Изолированные')}</label>
            <label className="flex items-center gap-2 py-0.5"><input type="checkbox" checked={filters.showTags} onChange={(e) => setFilters((f) => ({ ...f, showTags: e.target.checked }))} /> {t(lang, 'Узлы-теги')}</label>
            <label className="flex items-center gap-2 py-0.5"><input type="checkbox" checked={filters.showFolders} onChange={(e) => setFilters((f) => ({ ...f, showFolders: e.target.checked }))} /> {t(lang, 'Узлы-папки')}</label>
            <label className="flex items-center gap-2 py-0.5"><input type="checkbox" checked={filters.showGhosts} onChange={(e) => setFilters((f) => ({ ...f, showGhosts: e.target.checked }))} /> {t(lang, 'Неразрешённые ссылки')}</label>
            <label className="flex items-center gap-2 py-0.5"><input type="checkbox" checked={filters.showArrows} onChange={(e) => setFilters((f) => ({ ...f, showArrows: e.target.checked }))} /> {t(lang, 'Стрелки связей')}</label>
            <div className="flex items-center justify-between gap-2 py-1">
              <span className="text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Линии связей')}</span>
              <div className="inline-flex rounded-md border border-border-light dark:border-dark-border p-0.5 bg-paper dark:bg-dark-bg">
                <button
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, straightEdges: false }))}
                  className={`px-2 py-0.5 rounded text-[11px] transition-colors ${!filters.straightEdges ? 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-medium' : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'}`}
                >
                  {t(lang, 'Изогнутые')}
                </button>
                <button
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, straightEdges: true }))}
                  className={`px-2 py-0.5 rounded text-[11px] transition-colors ${filters.straightEdges ? 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-medium' : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'}`}
                >
                  {t(lang, 'Ровные')}
                </button>
              </div>
            </div>
            <label className="flex items-center gap-2 py-0.5 mt-1">{t(lang, 'Цвет по')}
              <select value={filters.colorBy} onChange={(e) => setFilters((f) => ({ ...f, colorBy: e.target.value as ColorBy }))} className="input text-xs w-auto">
                <option value="folder">{t(lang, 'Папке')}</option>
                <option value="status">{t(lang, 'Статусу')}</option>
                <option value="type">{t(lang, 'Типу')}</option>
                <option value="label">{t(lang, 'Метке')}</option>
                <option value="community">{t(lang, 'Сообществу')}</option>
              </select>
            </label>
            <div className="mt-1.5 p-2 rounded border border-border-light dark:border-dark-border bg-paper-elevated/60 dark:bg-dark-elevated/60 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Цветовые группы')}</span>
                <button
                  type="button"
                  onClick={() => updateColorGroups([...colorGroups, { id: `cg-${Date.now().toString(36)}`, query: '', color: PALETTE[colorGroups.length % PALETTE.length] }])}
                  className="text-[10px] px-1.5 py-0.5 rounded bg-accent/15 text-accent dark:text-dark-accent hover:bg-accent/25 flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" /> {t(lang, 'Группа')}
                </button>
              </div>
              {colorGroups.length === 0 ? (
                <div className="text-[10px] text-ink-tertiary">{t(lang, 'Правила: tag:герой, path:Папка, ext:canvas, status:done')}</div>
              ) : (
                <div className="space-y-1">
                  {colorGroups.map((cg) => (
                    <div key={cg.id} className="flex items-center gap-1">
                      <input
                        type="color"
                        value={cg.color}
                        onChange={(e) => updateColorGroups(colorGroups.map((x) => (x.id === cg.id ? { ...x, color: e.target.value } : x)))}
                        className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent shrink-0"
                      />
                      <input
                        value={cg.query}
                        onChange={(e) => updateColorGroups(colorGroups.map((x) => (x.id === cg.id ? { ...x, query: e.target.value } : x)))}
                        placeholder="tag: / path: / ext:"
                        className="input text-[11px] py-0.5 px-1.5 flex-1 min-w-0 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => updateColorGroups(colorGroups.filter((x) => x.id !== cg.id))}
                        className="p-0.5 text-rose-500 hover:bg-rose-500/10 rounded"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <label className="flex items-center gap-2 py-0.5 mt-1">{t(lang, 'Раскладка')} <HelpTip text={t(lang, 'Настраиваемая — сохраняет позиции, расставленные пользователем, и позволяет применять под-раскладки (включая планетарную). Планетарная — отдельные планеты, кольца и спутники. Кластерная — группы по сообществам графа. Силовая — физическая модель. Радиальная — кольца вокруг центра. Иерархическая — уровни от корня.')} /></label>
            <label className="flex items-center gap-2 py-0.5 mt-1">
              <select
                value={layout}
                onChange={(e) => applyLayout(e.target.value as LayoutKind)}
                className="input text-xs w-full"
              >
                <option value="custom">{t(lang, 'Настраиваемая')}</option>
                <option value="planet">{t(lang, 'Планетарная')}</option>
                <option value="clustered">{t(lang, 'Кластерная')}</option>
                <option value="force">{t(lang, 'Силовая')}</option>
                <option value="radial">{t(lang, 'Радиальная')}</option>
                <option value="hierarchical">{t(lang, 'Иерархическая')}</option>
              </select>
            </label>
            {layout === 'custom' && (
              <div className="mt-1 p-2 rounded border border-border-light dark:border-dark-border bg-paper-elevated dark:bg-dark-elevated space-y-1.5">
                <div className="text-xs font-medium text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Настраиваемая раскладка')}</div>
                <label className="block text-[11px]">{t(lang, 'Под-раскладка')}
                  <select
                    value={customSubLayout}
                    onChange={(e) => setCustomSubLayout(e.target.value as LayoutKind)}
                    className="input text-[11px] w-full mt-0.5 py-0.5"
                  >
                    <option value="clustered">{t(lang, 'Кластерная')}</option>
                    <option value="planet">{t(lang, 'Планетарная')}</option>
                    <option value="force">{t(lang, 'Силовая')}</option>
                    <option value="radial">{t(lang, 'Радиальная')}</option>
                    <option value="hierarchical">{t(lang, 'Иерархическая')}</option>
                  </select>
                </label>
                <button
                  onClick={() => applySubLayoutToUnpinned(false)}
                  className="w-full py-1 px-2 rounded bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border hover:border-accent text-[10px]"
                >
                  {t(lang, 'Применить к незакреплённым')}
                </button>
                <button
                  onClick={pinModifiedNodes}
                  className="w-full py-1 px-2 rounded bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border hover:border-accent text-[10px]"
                >
                  {t(lang, 'Закрепить изменённые узлы')} ({userModified2DCount + userMoved3DCount})
                </button>
                <button
                  onClick={rememberCurrentPositions}
                  className="w-full py-1 px-2 rounded bg-accent/15 text-accent dark:text-dark-accent hover:bg-accent/25 text-[10px] font-medium"
                >
                  {t(lang, 'Запомнить расстановку')}
                </button>
              </div>
            )}
            {(layout === 'planet' || (layout === 'custom' && customSubLayout === 'planet')) && renderPlanetaryEditor()}
            {(layout === 'force' || (layout === 'custom' && customSubLayout === 'force')) && (
              <div className="mt-1 p-2 rounded border border-border-light dark:border-dark-border bg-paper-elevated dark:bg-dark-elevated space-y-1.5">
                <div className="text-xs font-medium text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Силовая раскладка')}</div>
                <div className="text-[10px] text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'Физическая модель: узлы отталкиваются, связи притягивают, центр притягивает.')}</div>
                <label className="block py-0.5">{t(lang, 'Отталкивание')} <span className="text-ink-tertiary">{physics.repulsion}</span>
                  <input type="range" min={2000} max={25000} step={500} value={physics.repulsion} onChange={(e) => reheatForce({ repulsion: parseInt(e.target.value, 10) })} className="w-full" />
                </label>
                <label className="block py-0.5">{t(lang, 'Длина связей')} <span className="text-ink-tertiary">{physics.link}</span>
                  <input type="range" min={35} max={240} step={5} value={physics.link} onChange={(e) => reheatForce({ link: parseInt(e.target.value, 10) })} className="w-full" />
                </label>
                <label className="block py-0.5">{t(lang, 'Сила связей')} <span className="text-ink-tertiary">{physics.linkStrength.toFixed(2)}</span>
                  <input type="range" min={0.05} max={1} step={0.05} value={physics.linkStrength} onChange={(e) => reheatForce({ linkStrength: parseFloat(e.target.value) })} className="w-full" />
                </label>
                <label className="block py-0.5">{t(lang, 'Притяжение к центру')} <span className="text-ink-tertiary">{physics.gravity.toFixed(3)}</span>
                  <input type="range" min={0} max={0.14} step={0.005} value={physics.gravity} onChange={(e) => reheatForce({ gravity: parseFloat(e.target.value) })} className="w-full" />
                </label>
                <button
                  type="button"
                  onClick={() => reheatForce()}
                  className="w-full py-1 px-2 rounded bg-accent/15 text-accent dark:text-dark-accent hover:bg-accent/25 text-[10px] font-medium"
                >
                  {t(lang, 'Перезапустить физику')}
                </button>
              </div>
            )}
            {layout === 'radial' && (
              <div className="mt-1 p-2 rounded border border-border-light dark:border-dark-border bg-paper-elevated dark:bg-dark-elevated space-y-1">
                <div className="text-xs font-medium text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Радиальная раскладка')}</div>
                <div className="text-[10px] text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'Узлы располагаются кольцами вокруг центральной заметки по расстоянию (BFS).')}</div>
              </div>
            )}
            {layout === 'hierarchical' && (
              <div className="mt-1 p-2 rounded border border-border-light dark:border-dark-border bg-paper-elevated dark:bg-dark-elevated space-y-1">
                <div className="text-xs font-medium text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Иерархическая раскладка')}</div>
                <div className="text-[10px] text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'Узлы располагаются уровнями по расстоянию от корневой/центральной заметки.')}</div>
              </div>
            )}
            {layout === 'clustered' && (
              <div className="mt-1 p-2 rounded border border-border-light dark:border-dark-border bg-paper-elevated dark:bg-dark-elevated space-y-1">
                <div className="text-xs font-medium text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Кластерная раскладка')}</div>
                <div className="text-[10px] text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'Узлы группируются по сообществам (алгоритм Лувена).')}</div>
              </div>
            )}
            <label className="flex items-center gap-2 py-0.5 text-xs">
              <input type="checkbox" checked={physics.gravity === 0} onChange={(e) => { setPhysics((p) => ({ ...p, gravity: e.target.checked ? 0 : 0.03 })); alphaRef.current = e.target.checked ? 0 : 1; }} />
              {t(lang, 'Закрепить узлы (отключить физику)')}
              <HelpTip text={t(lang, 'Отключает физическую симуляцию: узлы остаются на месте и не сдвигаются при перетаскивании соседних. Включайте, чтобы зафиксировать ручную расстановку.')} />
            </label>
            {pinnedNodes.size > 0 && (
              <button onClick={() => { const empty = new Set<string>(); setPinnedNodes(empty); pinnedRef.current = empty; if (layout === 'force' && physics.gravity > 0) { alphaRef.current = 0.5; setRunning(true); } }} className="mt-1 mb-1 text-[11px] px-2 py-0.5 rounded bg-teal-500/10 text-teal-600 dark:text-teal-400 hover:bg-teal-500/20">
                {t(lang, 'Открепить все ({n})', { n: pinnedNodes.size })}
              </button>
            )}
            <label className="flex items-center gap-2 py-0.5">{t(lang, 'Рендеринг')}
              <select value={renderMode} onChange={(e) => setRenderMode(e.target.value as RenderMode)} className="input text-xs w-auto">
                <option value="auto">{t(lang, 'Авто')}</option>
                <option value="canvas">Canvas</option>
                <option value="svg">SVG</option>
              </select>
            </label>
            <label className="flex items-center gap-2 py-0.5">{t(lang, 'Форма узлов')}
              <select value={nodeShape} onChange={(e) => setNodeShape(e.target.value as NodeShape)} className="input text-xs w-auto">
                <option value="circle">{t(lang, 'Круги')}</option>
                <option value="square">{t(lang, 'Квадраты')}</option>
                <option value="diamond">{t(lang, 'Ромбы')}</option>
                <option value="hexagon">{t(lang, 'Шестиугольники')}</option>
                <option value="triangle">{t(lang, 'Треугольники')}</option>
                <option value="star">{t(lang, 'Звёзды')}</option>
              </select>
            </label>
            <div className="mt-2 pt-2 border-t border-border-light dark:border-dark-border space-y-1.5">
              <div className="font-medium flex items-center justify-between">
                <span>{t(lang, '3D-режим и Планета')}</span>
                <div className="flex rounded overflow-hidden border border-border-light dark:border-dark-border text-[10px]">
                  <button onClick={() => { if (dimMode === '3d') { persist3DNow(layout3D, planetConfig, camera3DRef.current); setRunning3D(false); setDimMode('2d'); } }} className={`px-1.5 py-0.5 ${dimMode === '2d' ? 'bg-accent text-white' : ''}`}>2D</button>
                  <button onClick={() => { if (dimMode !== '3d') { setRunning(false); setDimMode('3d'); } }} className={`px-1.5 py-0.5 ${dimMode === '3d' ? 'bg-accent text-white' : ''}`}>3D</button>
                </div>
              </div>
              {dimMode === '3d' && (
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2">{t(lang, '3D-раскладка')}
                    <select value={layout3D} onChange={(e) => applyLayout3D(e.target.value as Layout3DKind)} className="input text-xs w-auto flex-1">
                      <option value="custom3d">{t(lang, 'Настраиваемая 3D')}</option>
                      <option value="planet">{t(lang, 'Планетарная')}</option>
                      <option value="clusters3d">{t(lang, '3D-кластеры')}</option>
                      <option value="sphere">{t(lang, 'Сфера')}</option>
                      <option value="galaxy">{t(lang, 'Галактика')}</option>
                      <option value="helix">{t(lang, 'Двойная спираль')}</option>
                      <option value="cube">{t(lang, '3D-куб')}</option>
                      <option value="force3d">{t(lang, '3D-силовая')}</option>
                    </select>
                  </label>
                  {layout3D === 'custom3d' && (
                    <div className="p-2 rounded border border-border-light dark:border-dark-border bg-paper-elevated dark:bg-dark-elevated space-y-1.5">
                      <label className="block text-[11px]">{t(lang, 'Под-раскладка')}
                        <select
                          value={customSubLayout3D}
                          onChange={(e) => setCustomSubLayout3D(e.target.value as Layout3DKind)}
                          className="input text-[11px] w-full mt-0.5 py-0.5"
                        >
                          <option value="clusters3d">{t(lang, '3D-кластеры')}</option>
                          <option value="planet">{t(lang, 'Планетарная')}</option>
                          <option value="sphere">{t(lang, 'Сфера')}</option>
                          <option value="galaxy">{t(lang, 'Галактика')}</option>
                          <option value="helix">{t(lang, 'Двойная спираль')}</option>
                          <option value="cube">{t(lang, '3D-куб')}</option>
                          <option value="force3d">{t(lang, '3D-силовая')}</option>
                        </select>
                      </label>
                      <button
                        onClick={() => applySubLayoutToUnpinned(true)}
                        className="w-full py-1 px-2 rounded bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border hover:border-accent text-[10px]"
                      >
                        {t(lang, 'Применить к незакреплённым')}
                      </button>
                      <button
                        onClick={pinModifiedNodes}
                        className="w-full py-1 px-2 rounded bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border hover:border-accent text-[10px]"
                      >
                        {t(lang, 'Закрепить изменённые узлы')} ({userModified2DCount + userMoved3DCount})
                      </button>
                      <button
                        onClick={rememberCurrentPositions}
                        className="w-full py-1 px-2 rounded bg-accent/15 text-accent dark:text-dark-accent hover:bg-accent/25 text-[10px] font-medium"
                      >
                        {t(lang, 'Запомнить расстановку')}
                      </button>
                    </div>
                  )}
                  {(layout3D === 'planet' || (layout3D === 'custom3d' && customSubLayout3D === 'planet')) && renderPlanetaryEditor()}
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={invertDrag3D} onChange={(e) => toggleInvertDrag3D(e.target.checked)} />
                    <span>{t(lang, 'Инвертировать управление мышкой (3D)')}</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={Boolean(planetarySystem.autoRotate || planetConfig.autoRotate)} onChange={(e) => updatePlanetConfig({ autoRotate: e.target.checked }, false)} />
                    <span>{t(lang, 'Автовращение 3D-графа')}</span>
                  </label>
                  {userMoved3DCount > 0 && (
                    <button onClick={resetUserMoves3D} className="w-full py-1 px-2 rounded bg-paper-elevated dark:bg-dark-elevated hover:text-accent text-[11px]">
                      {t(lang, 'Сбросить ручные 3D-позиции')} ({userMoved3DCount})
                    </button>
                  )}
                </div>
              )}
            </div>
            {legend.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1.5">
                {legend.map((it) => (
                  <span key={it.label} className="flex items-center gap-1 px-1 rounded bg-paper-elevated dark:bg-dark-elevated">
                    <span className="w-2 h-2 rounded-full" style={{ background: it.color }} />
                    <span className="truncate max-w-[72px]">{it.label}</span>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="font-medium mb-1">{t(lang, 'Аналитика (весь граф)')}</div>
            <div className="grid grid-cols-2 gap-1 mb-2">
              {[
                [t(lang, 'Узлов'), model.nodes.length],
                [t(lang, 'Связей'), model.edges.length],
                [t(lang, 'Компонент'), analysis.components.length],
                [t(lang, 'Кластеров'), analysis.communitiesCount],
              ].map(([l, v]) => (
                <div key={l as string} className="rounded bg-paper-elevated dark:bg-dark-elevated px-1.5 py-1">
                  <div className="text-ink-tertiary text-[10px]">{l}</div>
                  <div className="font-medium">{v}</div>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Топ заметок')}</span>
              <select value={rankBy} onChange={(e) => setRankBy(e.target.value as typeof rankBy)} className="bg-transparent border-none outline-none text-[10px]">
                <option value="pagerank">{t(lang, 'PageRank')}</option>
                <option value="degree">{t(lang, 'Степень')}</option>
                <option value="betweenness">{t(lang, 'Мост')}</option>
                <option value="closeness">{t(lang, 'Близость')}</option>
              </select>
            </div>
            {topBy.slice(0, 6).map((n) => (
              <button key={n.id} onClick={() => { setSelected(n.id); focusNode(n.id); }} title={t(lang, '{in} вх / {out} исх', { in: degree.get(n.id)?.in || 0, out: degree.get(n.id)?.out || 0 })} className="flex items-center justify-between w-full text-left truncate hover:text-accent dark:hover:text-dark-accent">
                <span className="truncate" data-i18n-ignore>{displayTitleStr(n.title, lang)}</span>
                <span className="text-ink-tertiary ml-2">{rankBy === 'degree' ? degree.get(n.id)?.total : rankBy === 'betweenness' ? (bc.approximate ? '≈' : '') + (bc.scores.get(n.id) || 0).toFixed(1) : rankBy === 'closeness' ? (close.approximate ? '≈' : '') + (close.scores.get(n.id) || 0).toFixed(2) : ((analysis.pagerank.get(n.id) || 0) * 100).toFixed(1)}</span>
              </button>
            ))}
            {(bc.approximate || close.approximate) && <div className="text-ink-tertiary text-[10px] mt-0.5">{t(lang, '≈ — приближённая оценка (большой граф)')}</div>}
            {analysis.connectors.length > 0 && (
              <>
                <div className="text-ink-secondary dark:text-dark-text-secondary mt-2 mb-0.5">{t(lang, 'Связующие между темами')}</div>
                {analysis.connectors.slice(0, 4).map((n) => (
                  <button key={n.id} onClick={() => { setSelected(n.id); focusNode(n.id); }} className="block w-full text-left truncate hover:text-accent dark:hover:text-dark-accent">{displayTitleStr(n.title, lang)}</button>
                ))}
              </>
            )}
            {analysis.isolated.length > 0 && (
              <div className="mt-2 text-ink-tertiary">{t(lang, 'Изолированных заметок: {n}', { n: analysis.isolated.length })}</div>
            )}
          </div>

          <div>
            <div className="font-medium mb-1">{t(lang, 'Целостность')}</div>
            {diag.notes.map((t, i) => <div key={i} className="text-[11px] text-ink-tertiary flex items-start gap-1"><span className="mt-1 w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" /><span>{t}</span></div>)}
          </div>

          {recommendations.length > 0 && (
            <div>
              <div className="font-medium mb-1">{t(lang, 'Возможно связать')}</div>
              {recommendations.map((r, i) => (
                <div key={i} className="flex items-center gap-1 text-[11px]">
                  <span className="truncate flex-1" title={`${displayTitleStr(r.a.title, lang)} ↔ ${displayTitleStr(r.b.title, lang)}`}>{displayTitleStr(r.a.title, lang)} ↔ {displayTitleStr(r.b.title, lang)}</span>
                  <button onClick={() => connectNodes(r.a.id, r.b.title)} title={t(lang, 'Связать ({reason})', { reason: r.reason })} className="text-accent px-1"><Link2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
          )}

          {allTags.length > 0 && (
            <div>
              <div className="font-medium mb-1">{t(lang, 'Теги')}</div>
              <div className="flex flex-wrap gap-1">
                {allTags.map((t) => <button key={t} onClick={() => toggleArr('tags', t)} className={`px-1.5 py-0.5 rounded ${filters.tags.includes(t) ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'bg-paper-elevated dark:bg-dark-elevated'}`}>#{t}</button>)}
              </div>
            </div>
          )}

          {allFolders.length > 0 && (
            <div>
              <div className="font-medium mb-1">{t(lang, 'Папки')}</div>
              <div className="flex flex-wrap gap-1">
                {allFolders.map((f) => <button key={f} onClick={() => toggleArr('folders', f)} className={`px-1.5 py-0.5 rounded ${filters.folders.includes(f) ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'bg-paper-elevated dark:bg-dark-elevated'}`}>{f}</button>)}
              </div>
            </div>
          )}

          {allTypes.length > 0 && (
            <div>
              <div className="font-medium mb-1">{t(lang, 'Типы')}</div>
              <div className="flex flex-wrap gap-1">
                {allTypes.map((dt) => <button key={dt} onClick={() => toggleArr('types', dt)} className={`px-1.5 py-0.5 rounded ${filters.types.includes(dt) ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'bg-paper-elevated dark:bg-dark-elevated'}`}>{t(lang, TYPE_LABELS[dt] ?? dt)}</button>)}
              </div>
            </div>
          )}

          <div>
            <div className="font-medium mb-1">{t(lang, 'Статусы')}</div>
            <div className="flex flex-wrap gap-1">
              {Object.entries(statusMeta).map(([k, v]) => <button key={k} onClick={() => toggleArr('statuses', k)} className={`px-1.5 py-0.5 rounded flex items-center gap-1 ${filters.statuses.includes(k) ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'bg-paper-elevated dark:bg-dark-elevated'}`}><span className={`w-2 h-2 rounded-full ${v.color}`} />{t(lang, v.label)}</button>)}
            </div>
          </div>

          <div>
            <div className="font-medium mb-1 flex items-center justify-between">
              <span>{t(lang, 'Самые связанные')}</span>
              <button onClick={resetLayout} title={t(lang, 'Пересчитать раскладку')} className="text-ink-tertiary hover:text-accent"><RotateCcw className="w-3.5 h-3.5" /></button>
            </div>
            {hubs.map((h) => (
              <button key={h.id} onClick={() => { setSelected(h.id); focusNode(h.id); }} className="flex items-center justify-between w-full text-left hover:text-accent dark:hover:text-dark-accent">
                <span className="truncate" data-i18n-ignore>{displayTitleStr(h.title, lang)}</span>
                <span className="text-ink-tertiary ml-2">{h.degree}</span>
              </button>
            ))}
          </div>

          {savedViews.length > 0 && (
            <div>
              <div className="font-medium mb-1">{t(lang, 'Сохранённые виды')}</div>
              {storageError && <div className="text-red-500 text-[10px] mb-1">{t(lang, 'Не удалось сохранить: хранилище недоступно или переполнено.')}</div>}
              {savedViews.map((v, i) => (
                <div key={i} className="flex items-center gap-0.5">
                  <button onClick={() => applyView(i)} onDoubleClick={() => renameView(i)} title={t(lang, 'Применить (двойной клик — переименовать)')} className="flex-1 text-left truncate hover:text-accent dark:hover:text-dark-accent">{v.name}</button>
                  <button onClick={() => updateView(i)} title={t(lang, 'Обновить текущим видом')} className="text-ink-tertiary hover:text-accent px-0.5"><Bookmark className="w-3.5 h-3.5" /></button>
                  <button onClick={() => duplicateView(i)} title={t(lang, 'Дублировать')} className="text-ink-tertiary hover:text-accent px-0.5"><Copy className="w-3.5 h-3.5" /></button>
                  <button onClick={() => deleteView(i)} title={t(lang, 'Удалить')} className="text-red-500 px-0.5"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-border-light dark:border-dark-border pt-3" data-keep-selection>
            <div className="font-medium mb-1 flex items-center justify-between">
              <span>{t(lang, 'Выбранная заметка')}</span>
              {selNode && <button onClick={() => setSelected(null)} className="text-ink-tertiary"><X className="w-3.5 h-3.5" /></button>}
            </div>
            {!selNode ? (
              <p className="text-ink-tertiary flex items-center gap-1"><MousePointerClick className="w-3 h-3" /> {t(lang, 'Нажмите узел')}</p>
            ) : (
              <div className="space-y-2">
                <div className="font-medium truncate" data-i18n-ignore>{displayTitleStr(selNode.title, lang)}</div>
                <div className="text-ink-tertiary">{selNode.kind === 'doc' ? selNode.folder || t(lang, 'Корень') : selNode.kind === 'folder' ? t(lang, 'Папка') : selNode.kind === 'tag' ? t(lang, 'Тег') : t(lang, 'Неразрешённая ссылка')}</div>
                <label className="flex items-center gap-2 text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Форма узла')}
                  <select
                    value={shapeById[selNode.id] ?? nodeShape}
                    onChange={(e) => setShapeById((prev) => ({ ...prev, [selNode.id]: e.target.value as NodeShape }))}
                    className="input text-xs w-auto">
                    <option value="circle">{t(lang, 'Круг')}</option>
                    <option value="square">{t(lang, 'Квадрат')}</option>
                    <option value="diamond">{t(lang, 'Ромб')}</option>
                    <option value="hexagon">{t(lang, 'Шестиугольник')}</option>
                    <option value="triangle">{t(lang, 'Треугольник')}</option>
                    <option value="star">{t(lang, 'Звезда')}</option>
                  </select>
                </label>
                {shapeById[selNode.id] && (
                  <button onClick={() => setShapeById((prev) => { const next = { ...prev }; delete next[selNode.id]; return next; })} className="text-[11px] text-ink-tertiary hover:text-accent">{t(lang, 'Сбросить к базовой форме')}</button>
                )}
                {selNode.kind === 'doc' && <div className="text-ink-tertiary text-[11px]">{t(lang, 'Связей: {in} вх · {out} исх', { in: degree.get(selNode.id)?.in || 0, out: degree.get(selNode.id)?.out || 0 })}</div>}
                {(() => {
                  const sInfo = structureMap.get(selNode.id);
                  if (!sInfo) return null;
                  return (
                    <div className="p-2 rounded-lg bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border text-[11px]">
                      <div className="font-semibold text-accent dark:text-dark-accent">{roleLabel(sInfo.role)}</div>
                      <div className="text-ink-secondary dark:text-dark-text-secondary mt-0.5 leading-snug">{roleReason(selNode.id)}</div>
                    </div>
                  );
                })()}
                {selNode.kind === 'doc' && (
                  <>
                    <div>
                      <div className="text-ink-secondary dark:text-dark-text-secondary mb-0.5">{t(lang, 'Входящие ({n})', { n: nb.in.length })}</div>
                      {nb.in.length === 0 && <div className="text-ink-tertiary">{t(lang, 'Нет')}</div>}
                      {nb.in.map((x) => <button key={x.id} onClick={() => { setSelected(x.id); focusNode(x.id); }} className="block w-full text-left truncate hover:text-accent dark:hover:text-dark-accent">{displayTitleStr(x.title, lang)}</button>)}
                    </div>
                    <div>
                      <div className="text-ink-secondary dark:text-dark-text-secondary mb-0.5">{t(lang, 'Исходящие ({n})', { n: nb.out.length })}</div>
                      {nb.out.length === 0 && <div className="text-ink-tertiary">{t(lang, 'Нет')}</div>}
                      {nb.out.map((x) => <button key={x.id} onClick={() => { setSelected(x.id); focusNode(x.id); }} className="block w-full text-left truncate hover:text-accent dark:hover:text-dark-accent">{displayTitleStr(x.title, lang)}</button>)}
                    </div>
                    <button onClick={() => openDoc(selNode.id)} className="text-xs px-2 py-1 rounded bg-accent/10 text-accent dark:text-dark-accent flex items-center gap-1"><ExternalLink className="w-3 h-3" /> {t(lang, 'Открыть')}</button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>}

      {pendingImport && (
        <div className="fixed inset-0 z-[65] bg-black/30 flex items-center justify-center" onPointerDown={() => setPendingImport(null)}>
          <div className="w-[380px] max-w-[92vw] rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface shadow-2xl p-4 text-sm" onPointerDown={(e) => e.stopPropagation()}>
            <div className="font-medium mb-2">{t(lang, 'Импорт графа')}</div>
            <div className="text-ink-tertiary text-xs space-y-0.5 mb-3">
              <div>{t(lang, 'Будет создано заметок: {n}', { n: pendingImport.plan.nodes })}</div>
              <div>{t(lang, 'Связей: {n}', { n: pendingImport.plan.edges })}</div>
              <div>{t(lang, 'Совпадающих по названию: {n}', { n: pendingImport.plan.duplicates })}</div>
              {pendingImport.plan.skippedEdges > 0 && <div>{t(lang, 'Пропущено некорректных связей: {n}', { n: pendingImport.plan.skippedEdges })}</div>}
              <div>{t(lang, 'Существующие заметки не изменяется.')}</div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setPendingImport(null)} className="px-2 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">{t(lang, 'Отмена')}</button>
              <button onClick={applyImport} className="px-2 py-1 rounded bg-accent text-white">{t(lang, 'Импортировать')}</button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[70] px-3 py-1.5 rounded-lg bg-ink dark:bg-dark-text text-paper dark:text-dark-bg text-xs shadow-lg">{toast}</div>}

      {paletteOpen && (() => {
        const cmds = [
          { label: t(lang, 'Показать весь граф'), hint: '0', run: fit },
          { label: t(lang, 'Отменить действие'), hint: 'Ctrl+Z', run: undo },
          { label: t(lang, 'Повторить действие'), hint: 'Ctrl+Shift+Z', run: redo },
          ...(selected ? [{ label: t(lang, 'Фокус на выбранной: {title}', { title: displayTitleStr(model.byId.get(selected)?.title || '', lang) }), run: () => focusNode(selected) }] : []),
          { label: mode === 'local' ? t(lang, 'Перейти к общему графу') : t(lang, 'Локальный граф выбранной'), run: () => { if (mode === 'local') { setMode('global'); setLocalCenter(null); } else { const c = selected || currentNode?.id || null; setLocalCenter(c); setMode('local'); } } },
          { label: t(lang, 'Силовая раскладка'), run: () => applyLayout('force') },
          { label: t(lang, 'Радиальная раскладка'), run: () => applyLayout('radial') },
          { label: t(lang, 'Иерархическая раскладка'), run: () => applyLayout('hierarchical') },
          { label: t(lang, 'Кластерная раскладка'), run: () => applyLayout('clustered') },
          { label: t(lang, 'Планетарная раскладка'), run: () => applyLayout('planet') },
          { label: t(lang, 'Настраиваемая раскладка'), run: () => applyLayout('custom') },
          { label: t(lang, 'Закрепить изменённые узлы'), run: pinModifiedNodes },
          { label: t(lang, 'Запомнить расстановку'), run: rememberCurrentPositions },
          { label: dimMode === '3d' ? t(lang, 'Переключить в 2D-режим') : t(lang, 'Переключить в 3D-режим'), run: () => { if (dimMode === '3d') { persist3DNow(layout3D, planetConfig, camera3DRef.current); setRunning3D(false); setDimMode('2d'); } else { setRunning(false); setDimMode('3d'); } } },
          { label: t(lang, '3D-планета из графа'), run: () => { setRunning(false); setDimMode('3d'); applyLayout3D('planet'); } },
          { label: t(lang, 'Сохранить текущий вид'), run: saveView },
          { label: t(lang, 'Экспорт в SVG'), run: exportSvg },
          { label: t(lang, 'Экспорт в PNG'), run: () => exportPng(2) },
          { label: t(lang, 'Экспорт в JSON'), run: exportJson },
          { label: t(lang, 'Импорт JSON…'), run: () => fileRef.current?.click() },
          { label: t(lang, 'Сбросить фильтры'), run: resetFilters },
          { label: t(lang, 'Общий граф'), run: () => { setMode('global'); setLocalCenter(null); } },
          ...(currentNode ? [{ label: t(lang, 'К текущей заметке: {title}', { title: displayTitleStr(currentNode.title, lang) }), run: () => focusNode(currentNode.id) }] : []),
        ];
        const q = paletteQuery.trim().toLowerCase();
        const filtered = q ? cmds.filter((c) => c.label.toLowerCase().includes(q)) : cmds;
        return (
          <div className="fixed inset-0 z-[60] bg-black/30 flex items-start justify-center pt-24" onPointerDown={() => setPaletteOpen(false)}>
            <div className="w-[420px] max-w-[92vw] rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface shadow-2xl overflow-hidden" onPointerDown={(e) => e.stopPropagation()}>
              <input autoFocus value={paletteQuery}
                onChange={(e) => { setPaletteQuery(e.target.value); setPaletteIndex(0); }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') { e.preventDefault(); setPaletteIndex((i) => Math.min(filtered.length - 1, i + 1)); }
                  else if (e.key === 'ArrowUp') { e.preventDefault(); setPaletteIndex((i) => Math.max(0, i - 1)); }
                  else if (e.key === 'Enter') { e.preventDefault(); const c = filtered[paletteIndex]; if (c) { c.run(); setPaletteOpen(false); setPaletteQuery(''); lastFocus.current?.focus?.(); } }
                }}
                placeholder={t(lang, 'Команда...')} className="w-full px-3 py-2.5 text-sm bg-transparent outline-none border-b border-border-light dark:border-dark-border" />
              <div className="max-h-80 overflow-auto custom-scrollbar p-1">
                {filtered.length === 0 && <div className="px-2 py-2 text-ink-tertiary text-xs">{t(lang, 'Нет команд')}</div>}
                {filtered.map((c, i) => (
                  <button key={i} onMouseEnter={() => setPaletteIndex(i)} onClick={() => { c.run(); setPaletteOpen(false); setPaletteQuery(''); lastFocus.current?.focus?.(); }} className={`w-full text-left px-2 py-1.5 rounded text-sm flex items-center justify-between ${i === paletteIndex ? 'bg-paper-elevated dark:bg-dark-elevated' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}>
                    <span className="truncate">{c.label}</span>
                    {c.hint && <span className="text-ink-tertiary text-[10px] ml-2">{c.hint}</span>}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
