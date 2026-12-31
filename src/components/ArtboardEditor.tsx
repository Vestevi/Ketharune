import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { invoke } from '@tauri-apps/api/core';
import {
  Move,
  BoxSelect,
  Paintbrush,
  Eraser,
  PaintBucket,
  Contrast,
  Shapes,
  Type as TypeIcon,
  Pipette,
  Crop,
  ImagePlus,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Download,
  SlidersHorizontal,
  Layers,
  Plus,
  Copy,
  Trash2,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  ArrowUp,
  ArrowDown,
  Merge,
  Combine,
  RotateCw,
  FlipHorizontal2,
  FlipVertical2,
  Check,
  X,
  Sparkles,
  PanelRightClose,
  PanelRightOpen,
  Square,
  RectangleHorizontal,
  Circle,
  Triangle,
  Star,
  Minus,
  ArrowUpRight,
  AlignCenter,
  Expand,
  FolderInput,
  Wand2,
  Scaling,
  Grid3x3,
  ArrowLeftRight,
  Scissors,
  ClipboardPaste,
  Italic,
  Bold,
  Hand,
  Search,
} from 'lucide-react';
import { contextMenuManager } from '../core/ContextMenuManager';
import type { Node } from '../types';
import { useStore } from '../store/useStore';
import { displayTitle } from '../utils/nodes';
import { formatFileSize } from '../utils/fileTypes';
import { t } from '../i18n';
import { showAlert } from '../utils/dialog';
import {
  ARTBOARD_BLEND_MODES,
  ARTBOARD_CROP_RATIOS,
  ARTBOARD_EXPORT_FORMATS,
  ARTBOARD_PRESETS,
  clampArtboardDimension,
  clampArtboardQuality,
  clampCropRect,
  constrainCropRectAspect,
  estimateDataUrlBytes,
  exportExtForFormat,
  exportMimeForFormat,
  getLayerSourceKey,
  layerHasPixelSource,
  makeArtboardLayerId,
  parseArtboardJson,
  resolveArtboardBgFill,
  serializeArtboardJson,
  type ArtboardBgMode,
  type ArtboardBlendMode,
  type ArtboardCropRatioId,
  type ArtboardCropRect,
  type ArtboardDocument,
  type ArtboardExportFormat,
  type ArtboardLayer,
} from '../utils/artboardModel';
import {
  ARTBOARD_FILTER_PRESETS,
  DEFAULT_ARTBOARD_FILTERS,
  applyFiltersToCanvas,
  applyFiltersToCanvasAsync,
  hasActiveFilters,
  type ArtboardFilterParams,
} from '../utils/artboardFilters';
import {
  ArtboardBrushRenderer,
  ArtboardCanvasPool,
  ArtboardHistoryManager,
  ArtboardThumbnailCache,
  ArtboardWorkerClient,
  DirtyRectTracker,
  canvasToBlobAsync,
  computeDisplayBackingSize,
  drawBlobToCanvasRect,
  drawLayerSourceToCanvas,
  encodeCanvasAsync,
  enqueueArtboardUnmountPersist,
  getNativeBridgeInfo,
  loadImageAsync,
  persistLayerCanvasSmart,
  plotExactPixelLine,
  computeAnchoredZoomPan,
  queryArtboardMemoryProfile,
  readCanvasPixelsWithoutDemotion,
  releaseCanvas,
  sampleQuadraticBezier,
  type DirtyRect,
  type NativeSimdInfo,
  type StampBrushKind,
} from '../utils/artboardEngine';
import {
  BOOK_ORNAMENTS,
  MAP_STAMPS,
  buildVectorDataUrl,
  type VectorAsset,
} from '../utils/bookOrnaments';

type ArtboardTool =
  | 'move'
  | 'hand'
  | 'zoom'
  | 'marquee'
  | 'brush'
  | 'eraser'
  | 'fill'
  | 'gradient'
  | 'shape'
  | 'text'
  | 'eyedropper'
  | 'crop';

type BrushPreset =
  | 'soft'
  | 'hard'
  | 'pencil'
  | 'airbrush'
  | 'calligraphy'
  | 'watercolor'
  | 'pixel'
  | 'smudge';

type SymmetryMode = 'none' | 'x' | 'y' | 'quad' | 'radial6' | 'radial8';
type GradientMode = 'linear' | 'radial';
type ShapeKind = 'rect' | 'roundrect' | 'ellipse' | 'triangle' | 'star' | 'line' | 'arrow';
type ShapeFillMode = 'stroke' | 'fill' | 'both';
type CropHandle = 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
type TransformHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se';
type ResizeMode = 'rescale' | 'bounds';

const QUICK_BRUSH_SIZES = [1, 3, 8, 16, 36] as const;

const QUICK_SWATCHES = [
  '#111113', '#ffffff', '#ef4444', '#f97316', '#f59e0b', '#eab308',
  '#22c55e', '#14b8a6', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899',
];

const BRUSH_PRESETS: Array<{ id: BrushPreset; label: string }> = [
  { id: 'soft', label: 'Мягкая' },
  { id: 'hard', label: 'Маркер' },
  { id: 'pencil', label: 'Карандаш' },
  { id: 'airbrush', label: 'Аэрограф' },
  { id: 'calligraphy', label: 'Каллиграфия' },
  { id: 'watercolor', label: 'Акварель' },
  { id: 'pixel', label: 'Пиксель' },
  { id: 'smudge', label: 'Размытие' },
];

const SYMMETRY_MODES: Array<{ id: SymmetryMode; label: string }> = [
  { id: 'none', label: 'Выкл' },
  { id: 'x', label: 'Зеркало X' },
  { id: 'y', label: 'Зеркало Y' },
  { id: 'quad', label: '4 оси' },
  { id: 'radial6', label: 'Мандала ×6' },
  { id: 'radial8', label: 'Мандала ×8' },
];

const TEXT_FONTS: Array<{ id: string; label: string }> = [
  { id: 'Inter, system-ui, sans-serif', label: 'Sans' },
  { id: 'Georgia, "Times New Roman", serif', label: 'Serif' },
  { id: '"JetBrains Mono", "Courier New", monospace', label: 'Mono' },
  { id: 'Impact, "Arial Black", sans-serif', label: 'Display' },
  { id: '"Segoe Script", cursive', label: 'Script' },
];

const VRAM_BUDGET_BYTES = 128 * 1024 * 1024;
const HISTORY_RAM_BUDGET_BYTES = 44 * 1024 * 1024;
const MAX_HISTORY_STEPS = 25;
const PERSIST_IDLE_MS = 4500;

function hexToRgba(hex: string, alpha = 255): [number, number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r || 0, g || 0, b || 0, alpha];
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [Number.isFinite(r) ? r : 0, Number.isFinite(g) ? g : 0, Number.isFinite(b) ? b : 0, alpha];
}

function rgbaToHex(r: number, g: number, b: number): string {
  const h = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

function drawLayerTransformed(ctx: CanvasRenderingContext2D, lc: HTMLCanvasElement, layer: ArtboardLayer) {
  ctx.save();
  ctx.globalAlpha = layer.opacity;
  ctx.globalCompositeOperation = layer.blendMode;
  const rot = layer.rotation || 0;
  if (rot !== 0) {
    const cx = layer.x + layer.width / 2;
    const cy = layer.y + layer.height / 2;
    ctx.translate(cx, cy);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(lc, -layer.width / 2, -layer.height / 2, layer.width, layer.height);
  } else {
    ctx.drawImage(lc, layer.x, layer.y, layer.width, layer.height);
  }
  ctx.restore();
}

function canvasToLayerLocal(px: number, py: number, layer: ArtboardLayer): { x: number; y: number } {
  const rot = layer.rotation || 0;
  if (!rot) return { x: px - layer.x, y: py - layer.y };
  const cx = layer.x + layer.width / 2;
  const cy = layer.y + layer.height / 2;
  const rad = (-rot * Math.PI) / 180;
  const dx = px - cx;
  const dy = py - cy;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: dx * cos - dy * sin + layer.width / 2,
    y: dx * sin + dy * cos + layer.height / 2,
  };
}

function toCssMixBlendMode(mode?: ArtboardBlendMode): React.CSSProperties['mixBlendMode'] {
  if (!mode || mode === 'source-over') return 'normal';
  return mode as React.CSSProperties['mixBlendMode'];
}

function applyDocLayerAndSelectionClip(
  ctx: CanvasRenderingContext2D,
  layer: ArtboardLayer,
  sel: ArtboardCropRect | null,
) {
  const rot = layer.rotation || 0;
  ctx.beginPath();
  if (rot !== 0) {
    const cx = layer.x + layer.width / 2;
    const cy = layer.y + layer.height / 2;
    const rad = (rot * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const hw = layer.width / 2;
    const hh = layer.height / 2;
    const c0x = cx - hw * cos + hh * sin;
    const c0y = cy - hw * sin - hh * cos;
    const c1x = cx + hw * cos + hh * sin;
    const c1y = cy + hw * sin - hh * cos;
    const c2x = cx + hw * cos - hh * sin;
    const c2y = cy + hw * sin + hh * cos;
    const c3x = cx - hw * cos - hh * sin;
    const c3y = cy - hw * sin + hh * cos;
    ctx.moveTo(c0x, c0y);
    ctx.lineTo(c1x, c1y);
    ctx.lineTo(c2x, c2y);
    ctx.lineTo(c3x, c3y);
    ctx.closePath();
  } else {
    ctx.rect(layer.x, layer.y, layer.width, layer.height);
  }
  ctx.clip();

  if (sel) {
    ctx.beginPath();
    ctx.rect(sel.x, sel.y, sel.width, sel.height);
    ctx.clip();
  }
}

function applySelectionClipToLayer(
  lctx: CanvasRenderingContext2D,
  sel: ArtboardCropRect | null,
  layer: ArtboardLayer,
) {
  if (!sel) return;
  const rot = layer.rotation || 0;
  lctx.beginPath();
  if (!rot) {
    lctx.rect(sel.x - layer.x, sel.y - layer.y, sel.width, sel.height);
  } else {
    const corners = [
      canvasToLayerLocal(sel.x, sel.y, layer),
      canvasToLayerLocal(sel.x + sel.width, sel.y, layer),
      canvasToLayerLocal(sel.x + sel.width, sel.y + sel.height, layer),
      canvasToLayerLocal(sel.x, sel.y + sel.height, layer),
    ];
    lctx.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < corners.length; i++) lctx.lineTo(corners[i].x, corners[i].y);
    lctx.closePath();
  }
  lctx.clip();
}

function getSymmetryPoints(
  px: number,
  py: number,
  mode: SymmetryMode,
  canvasW: number,
  canvasH: number,
): Array<{ x: number; y: number }> {
  if (mode === 'none') return [{ x: px, y: py }];
  if (mode === 'x') return [{ x: px, y: py }, { x: canvasW - px, y: py }];
  if (mode === 'y') return [{ x: px, y: py }, { x: px, y: canvasH - py }];
  if (mode === 'radial6' || mode === 'radial8') {
    const count = mode === 'radial6' ? 6 : 8;
    const cx = canvasW / 2;
    const cy = canvasH / 2;
    const dx = px - cx;
    const dy = py - cy;
    const pts: Array<{ x: number; y: number }> = [{ x: px, y: py }];
    for (let i = 1; i < count; i++) {
      const ang = (i * Math.PI * 2) / count;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      pts.push({ x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos });
    }
    return pts;
  }
  return [
    { x: px, y: py },
    { x: canvasW - px, y: py },
    { x: px, y: canvasH - py },
    { x: canvasW - px, y: canvasH - py },
  ];
}

function paintBrushDab(
  ctx: CanvasRenderingContext2D,
  brushEngine: ArtboardBrushRenderer,
  preset: BrushPreset,
  x: number,
  y: number,
  size: number,
  color: string,
  opacity: number,
  hardness = 40,
) {
  const safeSize = Math.max(1, size);
  if (preset === 'pixel') {
    const step = Math.max(1, Math.round(safeSize));
    const half = Math.floor((step - 1) / 2);
    const gx = Math.floor(x) - half;
    const gy = Math.floor(y) - half;
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.fillRect(gx, gy, step, step);
    ctx.globalAlpha = prevAlpha;
    return;
  }
  if (preset === 'smudge') return;
  if (safeSize <= 2 && (preset === 'soft' || preset === 'hard' || preset === 'calligraphy' || preset === 'pencil')) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    if (safeSize <= 1.25) {
      ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
    } else {
      const s = Math.round(safeSize);
      const half = Math.floor((s - 1) / 2);
      ctx.fillRect(Math.floor(x) - half, Math.floor(y) - half, s, s);
    }
    ctx.restore();
    return;
  }
  const stamp = brushEngine.getStamp(preset as StampBrushKind, safeSize, color, hardness);
  if (!stamp) return;
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = opacity;
  ctx.drawImage(stamp, x - stamp.width / 2, y - stamp.height / 2);
  ctx.globalAlpha = prevAlpha;
}

function getBrushStepSpacing(preset: BrushPreset, size: number): number {
  const safeSize = Math.max(1, size);
  if (preset === 'pixel') return Math.max(0.5, safeSize * 0.5);
  if (safeSize <= 3) return Math.max(0.45, safeSize * 0.25);
  if (preset === 'airbrush' || preset === 'watercolor') return Math.max(1.5, safeSize * 0.28);
  if (preset === 'pencil') return Math.max(1.2, safeSize * 0.22);
  if (preset === 'soft') return Math.max(1.25, safeSize * 0.18);
  return Math.max(1.0, safeSize * 0.14);
}

/**
 * Draws a smooth quadratic Bezier brush curve (x0,y0 -> cx,cy -> x1,y1) onto a GPU canvas.
 * - For 'hard' (Marker) OR ultra-fine 1-2px precision brushes ('soft', 'calligraphy', 'pencil'):
 *   native GPU round-cap quadraticCurveTo path (crisp 1px visibility, 1 single GPU draw call!).
 * - For 'pixel': exact integer Bresenham grid rasterization (zero gaps!).
 * - For all other presets ('soft' > 2px, 'pencil' > 2px, 'airbrush', 'calligraphy' > 2px, 'watercolor'):
 *   distance-carried GPU stamp blitting along the Bezier curve (zero clumping, zero gaps!).
 */
function paintBrushBezier(
  ctx: CanvasRenderingContext2D,
  brushEngine: ArtboardBrushRenderer,
  preset: BrushPreset,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  size: number,
  color: string,
  opacity: number,
  hardness: number,
  residualDist: number,
  scratchPoints: Array<{ x: number; y: number }>,
): number {
  const safeSize = Math.max(1, size);
  if (
    preset === 'pixel' ||
    (safeSize <= 1.25 && (preset === 'soft' || preset === 'hard' || preset === 'calligraphy' || preset === 'pencil'))
  ) {
    const step = preset === 'pixel' ? Math.max(1, Math.round(safeSize)) : 1;
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    plotExactPixelLine(x0, y0, x1, y1, step, (gx, gy, sz) => {
      ctx.fillRect(gx, gy, sz, sz);
    });
    ctx.globalAlpha = prevAlpha;
    return 0;
  }

  if (
    preset === 'hard' ||
    (safeSize <= 2 && (preset === 'soft' || preset === 'calligraphy' || preset === 'pencil'))
  ) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = color;
    ctx.lineWidth = safeSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
    ctx.restore();
    return 0;
  }

  scratchPoints.length = 0;
  const spacing = getBrushStepSpacing(preset, safeSize);
  const nextResidual = sampleQuadraticBezier(x0, y0, cx, cy, x1, y1, spacing, residualDist, scratchPoints);
  if (scratchPoints.length === 0) return nextResidual;

  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = opacity;
  for (let i = 0; i < scratchPoints.length; i++) {
    const p = scratchPoints[i];
    const stamp = brushEngine.getStamp(preset as StampBrushKind, safeSize, color, hardness);
    if (stamp) {
      ctx.drawImage(stamp, p.x - stamp.width / 2, p.y - stamp.height / 2);
    }
  }
  ctx.globalAlpha = prevAlpha;
  return nextResidual;
}

function smudgeSegment(
  ctx: CanvasRenderingContext2D,
  brushEngine: ArtboardBrushRenderer,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  size: number,
  opacity: number,
) {
  const d = Math.max(4, Math.round(size));
  const r = d / 2;
  const dist = Math.hypot(x1 - x0, y1 - y0);
  if (dist < 0.5) return;
  const stamp = brushEngine.getSmudgeScratch(d);
  const sctx = stamp.getContext('2d');
  if (!sctx) return;

  const step = Math.max(2, size * 0.25);
  const steps = Math.max(1, Math.min(120, Math.ceil(dist / step)));
  let prevX = x0;
  let prevY = y0;
  for (let i = 1; i <= steps; i++) {
    const f = i / steps;
    const cx = x0 + (x1 - x0) * f;
    const cy = y0 + (y1 - y0) * f;

    sctx.clearRect(0, 0, d, d);
    sctx.save();
    sctx.beginPath();
    sctx.arc(r, r, r, 0, Math.PI * 2);
    sctx.clip();
    sctx.drawImage(ctx.canvas, prevX - r, prevY - r, d, d, 0, 0, d, d);
    sctx.restore();

    ctx.save();
    ctx.globalAlpha = Math.max(0.15, Math.min(0.85, opacity * 0.62));
    ctx.drawImage(stamp, cx - r, cy - r);
    ctx.restore();

    prevX = cx;
    prevY = cy;
  }
}

function captureGpuRectCanvas(
  source: HTMLCanvasElement,
  rect: DirtyRect,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = rect.width;
  c.height = rect.height;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, rect.width, rect.height);
  }
  return c;
}

function drawGradientOnContext(
  ctx: CanvasRenderingContext2D,
  mode: GradientMode,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  fgColor: string,
  bgColor: string,
  toTransparent: boolean,
  opacity: number,
  width: number,
  height: number,
) {
  ctx.save();
  ctx.globalAlpha = opacity;
  const [br, bg, bb] = hexToRgba(bgColor);
  const endColor = toTransparent ? `rgba(${br},${bg},${bb},0)` : bgColor;
  let grad: CanvasGradient;
  if (mode === 'radial') {
    const radius = Math.max(2, Math.hypot(x1 - x0, y1 - y0));
    grad = ctx.createRadialGradient(x0, y0, 0, x0, y0, radius);
  } else {
    grad = ctx.createLinearGradient(x0, y0, x1 === x0 && y1 === y0 ? x0 + 1 : x1, y1);
  }
  grad.addColorStop(0, fgColor);
  grad.addColorStop(1, endColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function drawShapeOnContext(
  ctx: CanvasRenderingContext2D,
  kind: ShapeKind,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  bgColor: string,
  strokeWidth: number,
  opacity: number,
  fillMode: ShapeFillMode,
) {
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = color;
  ctx.fillStyle = fillMode === 'both' ? bgColor : color;
  ctx.lineWidth = Math.max(1, strokeWidth);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const rx = Math.min(x0, x1);
  const ry = Math.min(y0, y1);
  const rw = Math.abs(x1 - x0);
  const rh = Math.abs(y1 - y0);

  const finishClosed = () => {
    if (fillMode === 'fill' || fillMode === 'both') ctx.fill();
    if (fillMode === 'stroke' || fillMode === 'both') ctx.stroke();
  };

  if (kind === 'rect') {
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    finishClosed();
  } else if (kind === 'roundrect') {
    const rad = Math.min(28, rw * 0.22, rh * 0.22);
    ctx.beginPath();
    ctx.moveTo(rx + rad, ry);
    ctx.lineTo(rx + rw - rad, ry);
    ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
    ctx.lineTo(rx + rw, ry + rh - rad);
    ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
    ctx.lineTo(rx + rad, ry + rh);
    ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
    ctx.lineTo(rx, ry + rad);
    ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
    ctx.closePath();
    finishClosed();
  } else if (kind === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(rx + rw / 2, ry + rh / 2, Math.max(0.5, rw / 2), Math.max(0.5, rh / 2), 0, 0, Math.PI * 2);
    finishClosed();
  } else if (kind === 'triangle') {
    ctx.beginPath();
    ctx.moveTo(rx + rw / 2, ry);
    ctx.lineTo(rx + rw, ry + rh);
    ctx.lineTo(rx, ry + rh);
    ctx.closePath();
    finishClosed();
  } else if (kind === 'star') {
    const cx = rx + rw / 2;
    const cy = ry + rh / 2;
    const outerRx = Math.max(1, rw / 2);
    const outerRy = Math.max(1, rh / 2);
    const innerRx = outerRx * 0.42;
    const innerRy = outerRy * 0.42;
    const points = 5;
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const ang = (i * Math.PI) / points - Math.PI / 2;
      const px = cx + Math.cos(ang) * (i % 2 === 0 ? outerRx : innerRx);
      const py = cy + Math.sin(ang) * (i % 2 === 0 ? outerRy : innerRy);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    finishClosed();
  } else if (kind === 'line') {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  } else if (kind === 'arrow') {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    const angle = Math.atan2(y1 - y0, x1 - x0);
    const head = Math.max(10, strokeWidth * 3.4);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - head * Math.cos(angle - Math.PI / 6), y1 - head * Math.sin(angle - Math.PI / 6));
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - head * Math.cos(angle + Math.PI / 6), y1 - head * Math.sin(angle + Math.PI / 6));
    ctx.stroke();
  }
  ctx.restore();
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, b64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+)/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const bin = atob(b64 || '');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

interface Props {
  node: Node;
}

export function ArtboardEditor({ node }: Props) {
  const lang = useStore((s) => s.language);
  const updateNode = useStore((s) => s.updateNode);
  const importFilesToBinder = useStore((s) => s.importFilesToBinder);
  const currentProject = useStore((s) => s.currentProject);

  const [doc, setDoc] = useState<ArtboardDocument>(() => parseArtboardJson(node.content || ''));
  const docRef = useRef<ArtboardDocument>(doc);
  docRef.current = doc;
  const nodeIdRef = useRef<string>(node.id);
  nodeIdRef.current = node.id;
  const projectIdRef = useRef<string | null>(currentProject?.id ?? null);
  projectIdRef.current = currentProject?.id ?? null;
  const maxDisplaySideRef = useRef<number>(2048);

  const lastWrittenRef = useRef<string>(node.content || '');
  const persistTimerRef = useRef<number | null>(null);
  const persistInFlightRef = useRef<boolean>(false);
  const persistAgainRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);

  // OOP Low-RAM / Low-VRAM Graphics Subsystems
  const poolRef = useRef<ArtboardCanvasPool | null>(null);
  if (!poolRef.current) poolRef.current = new ArtboardCanvasPool(VRAM_BUDGET_BYTES);
  const historyRef = useRef<ArtboardHistoryManager | null>(null);
  if (!historyRef.current) historyRef.current = new ArtboardHistoryManager(HISTORY_RAM_BUDGET_BYTES, MAX_HISTORY_STEPS);
  const brushEngineRef = useRef<ArtboardBrushRenderer | null>(null);
  if (!brushEngineRef.current) brushEngineRef.current = new ArtboardBrushRenderer();
  const thumbCacheRef = useRef<ArtboardThumbnailCache | null>(null);
  if (!thumbCacheRef.current) thumbCacheRef.current = new ArtboardThumbnailCache();
  const workerClientRef = useRef<ArtboardWorkerClient | null>(null);
  if (!workerClientRef.current) workerClientRef.current = new ArtboardWorkerClient();
  const historyQueueRef = useRef<Promise<void>>(Promise.resolve());

  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [workerBusy, setWorkerBusy] = useState(false);
  const [simdInfo, setSimdInfo] = useState<NativeSimdInfo | null>(null);
  const thumbCanvasRefs = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const thumbRefCallbacksRef = useRef<Map<string, (el: HTMLCanvasElement | null) => void>>(new Map());
  const thumbLastDrawRef = useRef<Map<string, number>>(new Map());

  const syncHistoryFlags = useCallback(() => {
    const u = Boolean(historyRef.current?.canUndo);
    const r = Boolean(historyRef.current?.canRedo);
    setCanUndo((prev) => (prev === u ? prev : u));
    setCanRedo((prev) => (prev === r ? prev : r));
  }, []);

  useEffect(() => {
    let alive = true;
    // Warm up the zero-freeze loopback Rust binary bridge + auto-tune VRAM/RAM caps for <= 2 GB RAM machines!
    void getNativeBridgeInfo();
    void queryArtboardMemoryProfile().then((prof) => {
      if (!alive) return;
      maxDisplaySideRef.current = prof.maxDisplaySide;
      poolRef.current?.setMaxVramBytes(prof.vramBudgetBytes);
      historyRef.current?.setBudgets(prof.historyRamBytes, prof.liveTileVramBytes);
    });
    void workerClientRef.current?.queryNativeSimd().then((info) => {
      if (alive && info) setSimdInfo(info);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Sync when switching to another artboard node
  useEffect(() => {
    const raw = node.content || '';
    if (raw === lastWrittenRef.current) return;
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    lastWrittenRef.current = raw;
    lastBrushPointRef.current = null;
    poolRef.current?.disposeAll();
    thumbCacheRef.current?.dispose();
    historyRef.current?.clear();
    const parsed = parseArtboardJson(raw);
    docRef.current = parsed;
    setDoc(parsed);
    syncHistoryFlags();
  }, [node.id, node.content, syncHistoryFlags]);

  // Zero-freeze asynchronous unmount flush: detaches dirty GPU canvases so tab switching is 0 ms instant,
  // encodes via background libpng + writes binary asset files off-thread, then frees detached GPU textures!
  const enqueueUnmountPersist = useCallback(() => {
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    const pool = poolRef.current;
    const captureNodeId = nodeIdRef.current;
    const captureProjectId = projectIdRef.current;
    const baseDoc = docRef.current;

    const detached: Array<{ layerId: string; prevRev: number; canvas: HTMLCanvasElement }> = [];
    if (pool) {
      for (const lid of pool.getDirtyLayerIds()) {
        const layerObj = baseDoc.layers.find((l) => l.id === lid);
        const c = pool.detachCanvas(lid);
        if (c && c.width > 0 && c.height > 0) {
          detached.push({ layerId: lid, prevRev: layerObj?.assetRev ?? 0, canvas: c });
        } else if (c) {
          releaseCanvas(c);
        }
      }
    }

    if (detached.length === 0) {
      const serialized = serializeArtboardJson(baseDoc);
      if (serialized !== lastWrittenRef.current) {
        lastWrittenRef.current = serialized;
        updateNode(captureNodeId, { content: serialized });
      }
      return;
    }

    enqueueArtboardUnmountPersist(async () => {
      const persisted = new Map<string, { assetPath?: string; assetRev?: number; dataUrl: string }>();
      try {
        for (const item of detached) {
          try {
            const res = await persistLayerCanvasSmart(captureProjectId, item.layerId, item.canvas, item.prevRev);
            persisted.set(item.layerId, {
              assetPath: res.assetPath,
              assetRev: res.assetRev,
              dataUrl: res.dataUrl,
            });
          } finally {
            releaseCanvas(item.canvas);
          }
        }
      } catch {
        for (const item of detached) releaseCanvas(item.canvas);
      }
      if (persisted.size === 0) return;
      const updatedDoc: ArtboardDocument = {
        ...baseDoc,
        layers: baseDoc.layers.map((l) => {
          const hit = persisted.get(l.id);
          if (!hit) return l;
          return { ...l, assetPath: hit.assetPath, assetRev: hit.assetRev, dataUrl: hit.dataUrl };
        }),
      };
      const serialized = serializeArtboardJson(updatedDoc);
      if (serialized !== lastWrittenRef.current) {
        lastWrittenRef.current = serialized;
        useStore.getState().updateNode(captureNodeId, { content: serialized });
      }
    });
  }, [updateNode]);

  // Non-blocking asynchronous persist using Chromium's background libpng encoder + loopback binary disk write!
  // NEVER blocks the Win32 UI thread and NEVER runs mid-stroke!
  const flushPersistAsync = useCallback(async () => {
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    // Never interrupt an active brush stroke or drag gesture!
    if (pointerStateRef.current !== null) {
      persistTimerRef.current = window.setTimeout(() => {
        persistTimerRef.current = null;
        void flushPersistAsync();
      }, PERSIST_IDLE_MS);
      return;
    }
    if (persistInFlightRef.current) {
      persistAgainRef.current = true;
      return;
    }
    persistInFlightRef.current = true;
    const captureNodeId = nodeIdRef.current;
    const captureProjectId = projectIdRef.current;
    try {
      do {
        persistAgainRef.current = false;
        if (pointerStateRef.current !== null) {
          persistTimerRef.current = window.setTimeout(() => {
            persistTimerRef.current = null;
            void flushPersistAsync();
          }, PERSIST_IDLE_MS);
          return;
        }
        const pool = poolRef.current;
        if (pool) {
          const dirtyIds = pool.getDirtyLayerIds();
          if (dirtyIds.length > 0) {
            const persisted = new Map<string, { assetPath?: string; assetRev?: number; dataUrl: string }>();
            for (const lid of dirtyIds) {
              if (pointerStateRef.current !== null) {
                persistTimerRef.current = window.setTimeout(() => {
                  persistTimerRef.current = null;
                  void flushPersistAsync();
                }, PERSIST_IDLE_MS);
                return;
              }
              const lc = pool.get(lid);
              if (!lc || lc.width === 0 || lc.height === 0) continue;
              const prevLayer = docRef.current.layers.find((l) => l.id === lid);
              const res = await persistLayerCanvasSmart(captureProjectId, lid, lc, prevLayer?.assetRev ?? 0);
              if (!mountedRef.current || nodeIdRef.current !== captureNodeId) return;
              // If user started painting while async encode ran, discard stale snapshot & wait for idle
              if (pointerStateRef.current !== null) {
                persistTimerRef.current = window.setTimeout(() => {
                  persistTimerRef.current = null;
                  void flushPersistAsync();
                }, PERSIST_IDLE_MS);
                return;
              }
              persisted.set(lid, {
                assetPath: res.assetPath,
                assetRev: res.assetRev,
                dataUrl: res.dataUrl,
              });
              pool.markSynced(lid, res.sourceKey);
            }
            if (persisted.size > 0) {
              const nextDoc: ArtboardDocument = {
                ...docRef.current,
                layers: docRef.current.layers.map((l) => {
                  const hit = persisted.get(l.id);
                  return hit
                    ? { ...l, assetPath: hit.assetPath, assetRev: hit.assetRev, dataUrl: hit.dataUrl }
                    : l;
                }),
              };
              docRef.current = nextDoc;
            }
          }
        }
        const serialized = serializeArtboardJson(docRef.current);
        if (serialized !== lastWrittenRef.current && nodeIdRef.current === captureNodeId) {
          lastWrittenRef.current = serialized;
          updateNode(captureNodeId, { content: serialized });
        }
      } while (persistAgainRef.current && mountedRef.current && nodeIdRef.current === captureNodeId);
    } finally {
      persistInFlightRef.current = false;
    }
  }, [updateNode]);

  const schedulePersist = useCallback(
    (_targetDoc?: ArtboardDocument) => {
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current);
      }
      persistTimerRef.current = window.setTimeout(() => {
        persistTimerRef.current = null;
        void flushPersistAsync();
      }, PERSIST_IDLE_MS);
    },
    [flushPersistAsync],
  );

  // Clean up all GPU VRAM textures, timers, and Web Worker when Artboard unmounts (React.StrictMode-safe!)
  useEffect(() => {
    mountedRef.current = true;
    if (!poolRef.current) poolRef.current = new ArtboardCanvasPool(VRAM_BUDGET_BYTES);
    if (!historyRef.current) historyRef.current = new ArtboardHistoryManager(HISTORY_RAM_BUDGET_BYTES, MAX_HISTORY_STEPS);
    if (!brushEngineRef.current) brushEngineRef.current = new ArtboardBrushRenderer();
    if (!thumbCacheRef.current) thumbCacheRef.current = new ArtboardThumbnailCache();
    if (!workerClientRef.current) workerClientRef.current = new ArtboardWorkerClient();

    const belowEl = belowCanvasRef;
    const activeEl = activeDisplayCanvasRef;
    const liveEl = liveStrokeCanvasRef;
    const aboveEl = aboveCanvasRef;
    const thumbMap = thumbCanvasRefs.current;
    const thumbCbs = thumbRefCallbacksRef.current;
    const thumbTimes = thumbLastDrawRef.current;
    return () => {
      mountedRef.current = false;
      enqueueUnmountPersist();
      if (compositeRafRef.current !== null) {
        window.cancelAnimationFrame(compositeRafRef.current);
        compositeRafRef.current = null;
      }
      if (cursorRafRef.current !== null) {
        window.cancelAnimationFrame(cursorRafRef.current);
        cursorRafRef.current = null;
      }
      poolRef.current?.disposeAll();
      historyRef.current?.clear();
      brushEngineRef.current?.dispose();
      thumbCacheRef.current?.dispose();
      thumbMap.clear();
      thumbCbs.clear();
      thumbTimes.clear();
      workerClientRef.current?.dispose();
      releaseCanvas(filterSourceThumbRef.current);
      filterSourceThumbRef.current = null;
      releaseCanvas(belowEl.current);
      releaseCanvas(activeEl.current);
      releaseCanvas(liveEl.current);
      releaseCanvas(aboveEl.current);
    };
  }, [enqueueUnmountPersist]);

  const commitDoc = useCallback(
    (next: ArtboardDocument, pushHistory = true) => {
      if (pushHistory) {
        historyRef.current?.pushDocDelta(docRef.current, next);
        syncHistoryFlags();
      }
      docRef.current = next;
      setDoc(next);
      schedulePersist(next);
    },
    [schedulePersist, syncHistoryFlags],
  );

  // Tool & studio state
  const [tool, setTool] = useState<ArtboardTool>('brush');
  const [brushPreset, setBrushPreset] = useState<BrushPreset>('soft');
  const [brushSize, setBrushSize] = useState(14);
  const [brushHardness, setBrushHardness] = useState(45);
  const [brushSmoothing, setBrushSmoothing] = useState(0);
  const [wheelZoomMode, setWheelZoomMode] = useState(true);
  const [showPixelGrid, setShowPixelGrid] = useState(true);
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);
  const wheelZoomModeRef = useRef(true);
  wheelZoomModeRef.current = wheelZoomMode;
  const [isPanningUi, setIsPanningUi] = useState(false);
  const [brushOpacity, setBrushOpacity] = useState(100);
  const [symmetryMode, setSymmetryMode] = useState<SymmetryMode>('none');
  const [color, setColor] = useState('#f59e0b');
  const [bgColorSwatch, setBgColorSwatch] = useState('#3b82f6');
  const [recentColors, setRecentColors] = useState<string[]>([]);
  const [fillTolerance, setFillTolerance] = useState(24);
  const [gradientMode, setGradientMode] = useState<GradientMode>('linear');
  const [gradientToTransparent, setGradientToTransparent] = useState(false);
  const [shapeKind, setShapeKind] = useState<ShapeKind>('rect');
  const [shapeFillMode, setShapeFillMode] = useState<ShapeFillMode>('stroke');
  const [textSize, setTextSize] = useState(48);
  const [textFont, setTextFont] = useState(TEXT_FONTS[0].id);
  const [textBold, setTextBold] = useState(true);
  const [textItalic, setTextItalic] = useState(false);
  const [textShadow, setTextShadow] = useState(false);
  const [textDraft, setTextDraft] = useState<{ x: number; y: number; value: string } | null>(null);

  // Selection (marquee) state + internal clipboard
  const [selectionRect, setSelectionRect] = useState<ArtboardCropRect | null>(null);
  const selectionRectRef = useRef<ArtboardCropRect | null>(null);
  selectionRectRef.current = selectionRect;
  const selectionClipRef = useRef<{ dataUrl: string; width: number; height: number; x: number; y: number } | null>(null);
  const [hasSelectionClip, setHasSelectionClip] = useState(false);

  // Viewport, 4-Canvas Hardware Compositor Stack & panels
  const viewportRef = useRef<HTMLDivElement>(null);
  const stageWrapRef = useRef<HTMLDivElement>(null);
  const belowCanvasRef = useRef<HTMLCanvasElement>(null);
  const activeDisplayCanvasRef = useRef<HTMLCanvasElement>(null);
  const liveStrokeCanvasRef = useRef<HTMLCanvasElement>(null);
  const aboveCanvasRef = useRef<HTMLCanvasElement>(null);
  const inputSurfaceRef = useRef<HTMLDivElement>(null);
  const cursorRingRef = useRef<HTMLDivElement>(null);
  const cursorCoordsElRef = useRef<HTMLSpanElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const compositeRafRef = useRef<number | null>(null);
  const cursorRafRef = useRef<number | null>(null);
  const pendingCursorRef = useRef<{ x: number; y: number; stageX: number; stageY: number; visible: boolean } | null>(null);
  const bezierScratchRef = useRef<Array<{ x: number; y: number }>>([]);
  const panRef = useRef({ x: 0, y: 0 });
  const zoomRef = useRef(0.75);
  const [stampsOpen, setStampsOpen] = useState(false);
  const [stampCategory, setStampCategory] = useState<'map' | 'ornament'>('map');
  const [zoom, setZoom] = useState(0.75);
  zoomRef.current = zoom;
  const [pan, setPan] = useState({ x: 0, y: 0 });
  panRef.current = pan;
  const [showGrid, setShowGrid] = useState(false);
  const [flippedH, setFlippedH] = useState(false);
  const flippedHRef = useRef(false);
  flippedHRef.current = flippedH;
  const [spacePressed, setSpacePressed] = useState(false);
  const [altPressed, setAltPressed] = useState(false);
  const lastBrushPointRef = useRef<{ layerId: string; x: number; y: number } | null>(null);
  const [showLayersPanel, setShowLayersPanel] = useState(true);
  const [renamingLayerId, setRenamingLayerId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [dragDropActive, setDragDropActive] = useState(false);

  // Crop state
  const [cropRect, setCropRect] = useState<ArtboardCropRect | null>(null);
  const [cropRatioId, setCropRatioId] = useState<ArtboardCropRatioId>('free');

  // Filters & Color Adjustments modal state
  const [filtersModalOpen, setFiltersModalOpen] = useState(false);
  const [filterParams, setFilterParams] = useState<ArtboardFilterParams>(DEFAULT_ARTBOARD_FILTERS);
  const [filterPreviewUrl, setFilterPreviewUrl] = useState<string>('');
  const filterSourceThumbRef = useRef<HTMLCanvasElement | null>(null);

  // Canvas Resize modal state
  const [resizeModalOpen, setResizeModalOpen] = useState(false);
  const [resizeW, setResizeW] = useState(doc.width);
  const [resizeH, setResizeH] = useState(doc.height);
  const [resizeKeepAspect, setResizeKeepAspect] = useState(true);
  const [resizeMode, setResizeMode] = useState<ResizeMode>('rescale');

  // Export As modal state
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<ArtboardExportFormat>(doc.exportFormat);
  const [exportQuality, setExportQuality] = useState<number>(doc.exportQuality);
  const [exportScale, setExportScale] = useState<number>(1);
  const [exportMatte, setExportMatte] = useState('#ffffff');
  const [exportRememberDefault, setExportRememberDefault] = useState(false);
  const [exportPreview, setExportPreview] = useState<{ dataUrl: string; bytes: number; w: number; h: number } | null>(null);
  const [exportBusy, setExportBusy] = useState(false);

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => {
      setStatusToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  const pushRecentColor = useCallback((hex: string) => {
    const clean = hex.trim().toLowerCase();
    if (!/^#[0-9a-f]{6}$/i.test(clean)) return;
    setRecentColors((prev) => {
      if (prev[0] === clean) return prev;
      return [clean, ...prev.filter((c) => c !== clean)].slice(0, 6);
    });
  }, []);

  const sampleCompositeColorAt = useCallback((docX: number, docY: number, d: ArtboardDocument, layer: ArtboardLayer): string => {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const pctx = probe.getContext('2d');
    let picked = '#111113';
    if (pctx) {
      const bgFill = resolveArtboardBgFill(d.bgMode, d.bgColor);
      pctx.fillStyle = bgFill ?? '#e4e4e7';
      pctx.fillRect(0, 0, 1, 1);
      const stack: Array<{ el: HTMLCanvasElement | null; blend?: ArtboardBlendMode }> = [
        { el: belowCanvasRef.current },
        { el: activeDisplayCanvasRef.current, blend: layer.blendMode },
        { el: aboveCanvasRef.current },
      ];
      for (const item of stack) {
        const c = item.el;
        if (!c || c.width === 0 || c.height === 0 || c.style.display === 'none') continue;
        const px = Math.max(0, Math.min(c.width - 1, Math.floor((docX / Math.max(1, d.width)) * c.width)));
        const py = Math.max(0, Math.min(c.height - 1, Math.floor((docY / Math.max(1, d.height)) * c.height)));
        pctx.globalCompositeOperation = item.blend ?? 'source-over';
        pctx.drawImage(c, px, py, 1, 1, 0, 0, 1, 1);
      }
      const p = pctx.getImageData(0, 0, 1, 1).data;
      picked = rgbaToHex(p[0], p[1], p[2]);
    }
    releaseCanvas(probe);
    return picked;
  }, []);

  // Live tool settings ref so pointermove/pointerup listeners never rebind when sliders change
  const toolRef = useRef({
    tool,
    brushPreset,
    brushSize,
    brushHardness,
    brushSmoothing,
    brushOpacity,
    symmetryMode,
    color,
    bgColorSwatch,
    fillTolerance,
    gradientMode,
    gradientToTransparent,
    shapeKind,
    shapeFillMode,
    cropRatioId,
  });
  toolRef.current = {
    tool,
    brushPreset,
    brushSize,
    brushHardness,
    brushSmoothing,
    brushOpacity,
    symmetryMode,
    color,
    bgColorSwatch,
    fillTolerance,
    gradientMode,
    gradientToTransparent,
    shapeKind,
    shapeFillMode,
    cropRatioId,
  };

  // Offscreen per-layer pixel canvases (managed by VRAM-budgeted ArtboardCanvasPool)
  const shapePreviewRef = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const gradientPreviewRef = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

  const ensureLayerCanvas = useCallback((layer: ArtboardLayer): HTMLCanvasElement => {
    const pool = poolRef.current!;
    const protectedIds = new Set<string>([layer.id, docRef.current.activeLayerId]);
    return pool.ensure(layer, protectedIds);
  }, []);

  // Pure GPU-to-GPU 48x36 thumbnail blit (0.02 ms, ZERO toDataURL(), ZERO GPU flush, ZERO React re-render!)
  const refreshLayerThumb = useCallback((layerId: string, canvas?: HTMLCanvasElement, force = false) => {
    const lc = canvas ?? poolRef.current?.get(layerId);
    const thumbEl = thumbCanvasRefs.current.get(layerId);
    if (!thumbEl) return;
    const tctx = thumbEl.getContext('2d');
    if (!tctx) return;
    if (!lc || lc.width === 0 || lc.height === 0) {
      tctx.clearRect(0, 0, thumbEl.width, thumbEl.height);
      return;
    }
    const now = performance.now();
    const last = thumbLastDrawRef.current.get(layerId) ?? 0;
    if (!force && now - last < 180) return;
    thumbLastDrawRef.current.set(layerId, now);
    const maxW = thumbEl.width;
    const maxH = thumbEl.height;
    tctx.clearRect(0, 0, maxW, maxH);
    const scale = Math.min(maxW / Math.max(1, lc.width), maxH / Math.max(1, lc.height));
    const dw = Math.max(1, Math.round(lc.width * scale));
    const dh = Math.max(1, Math.round(lc.height * scale));
    const dx = Math.floor((maxW - dw) / 2);
    const dy = Math.floor((maxH - dh) / 2);
    tctx.drawImage(lc, dx, dy, dw, dh);
  }, []);

  // =========================================================================
  // 4-Canvas Hardware Compositor Stack:
  //   1. stageWrapRef CSS background (0 MB VRAM, 0 ms draw)
  //   2. belowCanvasRef  -> layers below active (0x0 if none, NEVER redrawn while painting)
  //   3. activeDisplayCanvasRef -> active layer (scissor-updated for eraser/smudge, 0 ms while brushing!)
  //   4. liveStrokeCanvasRef -> GPU live brush/shape/gradient overlay (0.05 ms incremental draw!)
  //   5. aboveCanvasRef  -> layers above active (0x0 if none, NEVER redrawn while painting)
  // =========================================================================

  const syncBackingCanvasSize = useCallback(
    (el: HTMLCanvasElement | null, targetDoc: ArtboardDocument) => {
      if (!el) return { bw: 0, bh: 0, scale: 1 };
      const { width: bw, height: bh, scale } = computeDisplayBackingSize(
        targetDoc.width,
        targetDoc.height,
        maxDisplaySideRef.current,
      );
      if (el.width !== bw || el.height !== bh) {
        el.width = bw;
        el.height = bh;
      }
      return { bw, bh, scale };
    },
    [],
  );

  const renderActiveLayerDisplay = useCallback(
    (targetDoc: ArtboardDocument = docRef.current, scissorDocRect?: DirtyRect) => {
      const activeEl = activeDisplayCanvasRef.current;
      const pool = poolRef.current;
      if (!activeEl || !pool) return;
      const { bw, bh, scale } = syncBackingCanvasSize(activeEl, targetDoc);
      const ctx = activeEl.getContext('2d');
      if (!ctx) return;

      const activeLayerObj =
        targetDoc.layers.find((l) => l.id === targetDoc.activeLayerId) ??
        targetDoc.layers[targetDoc.layers.length - 1];

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (scissorDocRect) {
        const sx = Math.max(0, Math.floor(scissorDocRect.x * scale) - 2);
        const sy = Math.max(0, Math.floor(scissorDocRect.y * scale) - 2);
        const sw = Math.min(bw - sx, Math.ceil(scissorDocRect.width * scale) + 4);
        const sh = Math.min(bh - sy, Math.ceil(scissorDocRect.height * scale) + 4);
        if (sw <= 0 || sh <= 0) {
          ctx.restore();
          return;
        }
        ctx.beginPath();
        ctx.rect(sx, sy, sw, sh);
        ctx.clip();
        ctx.clearRect(sx, sy, sw, sh);
      } else {
        ctx.clearRect(0, 0, bw, bh);
      }

      if (activeLayerObj && activeLayerObj.visible) {
        const lc = pool.get(activeLayerObj.id);
        if (lc && lc.width > 0 && lc.height > 0) {
          ctx.imageSmoothingEnabled = zoomRef.current < 2 && toolRef.current.brushPreset !== 'pixel';
          if (scale !== 1) ctx.scale(scale, scale);
          drawLayerTransformed(ctx, lc, { ...activeLayerObj, blendMode: 'source-over' });
        }
      }
      ctx.restore();
    },
    [syncBackingCanvasSize],
  );

  const renderLiveOverlayPreview = useCallback(
    (targetDoc: ArtboardDocument = docRef.current) => {
      const liveEl = liveStrokeCanvasRef.current;
      if (!liveEl) return;
      const gp = gradientPreviewRef.current;
      const sp = shapePreviewRef.current;
      if (!gp && !sp) {
        if (liveEl.width > 0 && liveEl.height > 0) {
          const ctx = liveEl.getContext('2d');
          ctx?.clearRect(0, 0, liveEl.width, liveEl.height);
        }
        liveEl.style.opacity = '1';
        return;
      }

      const { bw, bh, scale } = syncBackingCanvasSize(liveEl, targetDoc);
      liveEl.style.opacity = '1';
      const ctx = liveEl.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, bw, bh);
      if (scale !== 1) ctx.scale(scale, scale);

      const ts = toolRef.current;
      if (gp) {
        ctx.save();
        const sel = selectionRectRef.current;
        if (sel) {
          ctx.beginPath();
          ctx.rect(sel.x, sel.y, sel.width, sel.height);
          ctx.clip();
        }
        drawGradientOnContext(
          ctx,
          ts.gradientMode,
          gp.x0,
          gp.y0,
          gp.x1,
          gp.y1,
          ts.color,
          ts.bgColorSwatch,
          ts.gradientToTransparent,
          ts.brushOpacity / 100,
          targetDoc.width,
          targetDoc.height,
        );
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2 / Math.max(0.25, scale);
        ctx.setLineDash([6 / Math.max(0.25, scale), 4 / Math.max(0.25, scale)]);
        ctx.beginPath();
        ctx.moveTo(gp.x0, gp.y0);
        ctx.lineTo(gp.x1, gp.y1);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = ts.color;
        ctx.beginPath();
        ctx.arc(gp.x0, gp.y0, 5 / Math.max(0.25, scale), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = ts.bgColorSwatch;
        ctx.beginPath();
        ctx.arc(gp.x1, gp.y1, 5 / Math.max(0.25, scale), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (sp) {
        ctx.save();
        const sel = selectionRectRef.current;
        if (sel) {
          ctx.beginPath();
          ctx.rect(sel.x, sel.y, sel.width, sel.height);
          ctx.clip();
        }
        drawShapeOnContext(
          ctx,
          ts.shapeKind,
          sp.x0,
          sp.y0,
          sp.x1,
          sp.y1,
          ts.color,
          ts.bgColorSwatch,
          ts.brushSize,
          ts.brushOpacity / 100,
          ts.shapeFillMode,
        );
        ctx.restore();
      }
      ctx.restore();
    },
    [syncBackingCanvasSize],
  );

  const renderComposite = useCallback(
    (targetDoc: ArtboardDocument = docRef.current) => {
      const pool = poolRef.current;
      if (!pool) return;

      const activeIdxRaw = targetDoc.layers.findIndex((l) => l.id === targetDoc.activeLayerId);
      const activeIdx = activeIdxRaw >= 0 ? activeIdxRaw : targetDoc.layers.length - 1;

      // 1. Below stack (keep 0x0 = 0 MB VRAM if no visible layers below!)
      const belowEl = belowCanvasRef.current;
      if (belowEl) {
        let hasBelow = false;
        for (let i = 0; i < activeIdx; i++) {
          if (targetDoc.layers[i].visible) {
            hasBelow = true;
            break;
          }
        }
        if (!hasBelow) {
          if (belowEl.width !== 0 || belowEl.height !== 0) {
            belowEl.width = 0;
            belowEl.height = 0;
          }
          belowEl.style.display = 'none';
        } else {
          belowEl.style.display = 'block';
          const { bw, bh, scale } = syncBackingCanvasSize(belowEl, targetDoc);
          const bctx = belowEl.getContext('2d');
          if (bctx) {
            bctx.save();
            bctx.setTransform(1, 0, 0, 1, 0, 0);
            bctx.clearRect(0, 0, bw, bh);
            if (scale !== 1) bctx.scale(scale, scale);
            for (let i = 0; i < activeIdx; i++) {
              const layer = targetDoc.layers[i];
              if (!layer.visible) continue;
              const lc = pool.get(layer.id);
              if (lc && lc.width > 0 && lc.height > 0) drawLayerTransformed(bctx, lc, layer);
            }
            bctx.restore();
          }
        }
      }

      // 2. Active layer display
      renderActiveLayerDisplay(targetDoc);

      // 3. Above stack (keep 0x0 = 0 MB VRAM if no visible layers above!)
      const aboveEl = aboveCanvasRef.current;
      if (aboveEl) {
        const visibleAbove: ArtboardLayer[] = [];
        for (let i = activeIdx + 1; i < targetDoc.layers.length; i++) {
          if (targetDoc.layers[i].visible) visibleAbove.push(targetDoc.layers[i]);
        }
        if (visibleAbove.length === 0) {
          if (aboveEl.width !== 0 || aboveEl.height !== 0) {
            aboveEl.width = 0;
            aboveEl.height = 0;
          }
          aboveEl.style.display = 'none';
          aboveEl.style.mixBlendMode = 'normal';
        } else {
          aboveEl.style.display = 'block';
          const singleBlended =
            visibleAbove.length === 1 && visibleAbove[0].blendMode !== 'source-over';
          aboveEl.style.mixBlendMode = singleBlended
            ? (toCssMixBlendMode(visibleAbove[0].blendMode) ?? 'normal')
            : 'normal';
          const { bw, bh, scale } = syncBackingCanvasSize(aboveEl, targetDoc);
          const actx = aboveEl.getContext('2d');
          if (actx) {
            actx.save();
            actx.setTransform(1, 0, 0, 1, 0, 0);
            actx.clearRect(0, 0, bw, bh);
            if (scale !== 1) actx.scale(scale, scale);
            for (let i = 0; i < visibleAbove.length; i++) {
              const layer = visibleAbove[i];
              const lc = pool.get(layer.id);
              if (lc && lc.width > 0 && lc.height > 0) {
                drawLayerTransformed(
                  actx,
                  lc,
                  singleBlended ? { ...layer, blendMode: 'source-over' } : layer,
                );
              }
            }
            actx.restore();
          }
        }
      }

      // 4. Shape / gradient preview overlay if active
      if (gradientPreviewRef.current || shapePreviewRef.current) {
        renderLiveOverlayPreview(targetDoc);
      }
    },
    [renderActiveLayerDisplay, renderLiveOverlayPreview, syncBackingCanvasSize],
  );

  const scheduleComposite = useCallback(() => {
    if (compositeRafRef.current !== null) return;
    compositeRafRef.current = window.requestAnimationFrame(() => {
      compositeRafRef.current = null;
      renderComposite(docRef.current);
    });
  }, [renderComposite]);

  const scheduleLiveOverlay = useCallback(() => {
    if (compositeRafRef.current !== null) return;
    compositeRafRef.current = window.requestAnimationFrame(() => {
      compositeRafRef.current = null;
      renderLiveOverlayPreview(docRef.current);
    });
  }, [renderLiveOverlayPreview]);

  // Synchronize layer canvases from document dataUrls whenever doc updates (VRAM-budgeted!)
  useEffect(() => {
    let cancelled = false;
    const pool = poolRef.current;
    const thumbCache = thumbCacheRef.current;
    if (!pool || !thumbCache) return;

    const activeIds = new Set(doc.layers.map((l) => l.id));
    pool.pruneMissing(activeIds);
    thumbCache.pruneMissing(activeIds);

    const protectedIds = new Set<string>([doc.activeLayerId]);
    for (const l of doc.layers) {
      if (l.visible) protectedIds.add(l.id);
    }

    const pending: Promise<void>[] = [];
    for (const layer of doc.layers) {
      // Skip allocating VRAM for hidden untouched layers until they become visible or active!
      if (!layer.visible && layer.id !== doc.activeLayerId && !pool.get(layer.id)) {
        continue;
      }
      const lc = pool.ensure(layer, protectedIds);
      if (pool.isDirty(layer.id)) continue;
      const sourceKey = getLayerSourceKey(layer);
      const synced = pool.getSyncedUrl(layer.id);
      if (synced === sourceKey) continue;
      const lctx = lc.getContext('2d');
      if (!lctx) continue;
      if (!layerHasPixelSource(layer)) {
        lctx.clearRect(0, 0, lc.width, lc.height);
        pool.markSynced(layer.id, '');
        thumbCache.delete(layer.id);
      } else {
        const expectedKey = sourceKey;
        const projId = projectIdRef.current;
        pending.push(
          drawLayerSourceToCanvas(lctx, lc.width, lc.height, projId, layer)
            .then((loaded) => {
              if (cancelled || !loaded) return;
              pool.markSynced(layer.id, expectedKey);
              refreshLayerThumb(layer.id, lc, true);
            })
            .catch(() => {
              // ignore broken image data
            }),
        );
      }
    }

    if (pending.length === 0) {
      scheduleComposite();
      for (const layer of doc.layers) {
        const lc = pool.get(layer.id);
        if (lc) refreshLayerThumb(layer.id, lc, true);
      }
    } else {
      void Promise.all(pending).then(() => {
        if (!cancelled) {
          scheduleComposite();
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [doc, refreshLayerThumb, scheduleComposite]);

  const applyHistoryEntry = useCallback(
    async (entry: ReturnType<ArtboardHistoryManager['popUndo']>, direction: 'undo' | 'redo') => {
      if (!entry) return;
      const pool = poolRef.current;
      if (!pool) return;

      if (entry.kind === 'blobTile') {
        const layer = docRef.current.layers.find((l) => l.id === entry.layerId);
        if (!layer) return;
        const lc = ensureLayerCanvas(layer);
        const lctx = lc.getContext('2d');
        if (!lctx) return;

        const { x, y, width, height } = entry.rect;
        const liveTile = direction === 'undo' ? entry.beforeCanvas : entry.afterCanvas;
        const blob = direction === 'undo' ? entry.beforeBlob : entry.afterBlob;

        if (liveTile && liveTile.width > 0 && liveTile.height > 0) {
          lctx.clearRect(x, y, width, height);
          lctx.drawImage(liveTile, x, y, width, height);
        } else if (blob) {
          await drawBlobToCanvasRect(lctx, blob, x, y, width, height);
        }
        if (!mountedRef.current) return;
        pool.markDirty(layer.id);
        refreshLayerThumb(layer.id, lc, true);
        renderActiveLayerDisplay(docRef.current);
        schedulePersist();
        syncHistoryFlags();
        return;
      }

      if (entry.kind === 'tile') {
        const layer = docRef.current.layers.find((l) => l.id === entry.layerId);
        if (!layer) return;
        const lc = ensureLayerCanvas(layer);
        const lctx = lc.getContext('2d');
        if (!lctx) return;

        const pixels = direction === 'undo' ? entry.before : entry.after;
        lctx.putImageData(
          new ImageData(new Uint8ClampedArray(pixels), entry.rect.width, entry.rect.height),
          entry.rect.x,
          entry.rect.y,
        );
        pool.markDirty(layer.id);
        refreshLayerThumb(layer.id, lc, true);
        renderActiveLayerDisplay(docRef.current);
        schedulePersist();
        syncHistoryFlags();
        return;
      }

      if (entry.kind === 'layerPixels') {
        const targetBlob = direction === 'undo' ? entry.beforeBlob : entry.afterBlob;
        const targetUrl = direction === 'undo' ? entry.beforeDataUrl : entry.afterDataUrl;
        const targetW = direction === 'undo' ? entry.beforeWidth : entry.afterWidth;
        const targetH = direction === 'undo' ? entry.beforeHeight : entry.afterHeight;
        if (targetBlob) {
          const layer = docRef.current.layers.find((l) => l.id === entry.layerId);
          if (!layer) return;
          const nextCanvas = document.createElement('canvas');
          nextCanvas.width = targetW;
          nextCanvas.height = targetH;
          const nctx = nextCanvas.getContext('2d');
          if (nctx) {
            await drawBlobToCanvasRect(nctx, targetBlob, 0, 0, targetW, targetH);
          }
          if (!mountedRef.current) {
            releaseCanvas(nextCanvas);
            return;
          }
          pool.replaceCanvas(entry.layerId, nextCanvas, '', true);
          refreshLayerThumb(entry.layerId, nextCanvas, true);
          const nextDoc: ArtboardDocument = {
            ...docRef.current,
            layers: docRef.current.layers.map((l) =>
              l.id === entry.layerId ? { ...l, width: targetW, height: targetH } : l,
            ),
          };
          docRef.current = nextDoc;
          setDoc(nextDoc);
          renderActiveLayerDisplay(nextDoc);
          syncHistoryFlags();
          schedulePersist(nextDoc);
          return;
        }
        pool.delete(entry.layerId);
        const nextDoc: ArtboardDocument = {
          ...docRef.current,
          layers: docRef.current.layers.map((l) =>
            l.id === entry.layerId
              ? { ...l, width: targetW, height: targetH, assetPath: undefined, assetRev: 0, dataUrl: targetUrl }
              : l,
          ),
        };
        docRef.current = nextDoc;
        setDoc(nextDoc);
        syncHistoryFlags();
        schedulePersist(nextDoc);
        return;
      }

      const targetDoc = direction === 'undo' ? entry.before : entry.after;
      for (const id of pool.getDirtyLayerIds()) {
        pool.delete(id);
      }
      docRef.current = targetDoc;
      setDoc(targetDoc);
      syncHistoryFlags();
      schedulePersist(targetDoc);
    },
    [ensureLayerCanvas, refreshLayerThumb, renderActiveLayerDisplay, schedulePersist, syncHistoryFlags],
  );

  const undo = useCallback(() => {
    const entry = historyRef.current?.popUndo() ?? null;
    if (!entry) return;
    historyQueueRef.current = historyQueueRef.current
      .then(() => applyHistoryEntry(entry, 'undo'))
      .catch(() => {
        // never break the serialized history queue
      });
  }, [applyHistoryEntry]);

  const redo = useCallback(() => {
    const entry = historyRef.current?.popRedo() ?? null;
    if (!entry) return;
    historyQueueRef.current = historyQueueRef.current
      .then(() => applyHistoryEntry(entry, 'redo'))
      .catch(() => {
        // never break the serialized history queue
      });
  }, [applyHistoryEntry]);

  // Flush dirty layers asynchronously right before global Ctrl+S saves the project to disk (ZERO main-thread freeze!)
  useEffect(() => {
    const onSaveKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') {
        e.preventDefault();
        e.stopImmediatePropagation();
        void flushPersistAsync().then(() => useStore.getState().saveProject());
      }
    };
    window.addEventListener('keydown', onSaveKey, true);
    return () => window.removeEventListener('keydown', onSaveKey, true);
  }, [flushPersistAsync]);

  const zoomAtViewportOffset = useCallback(
    (nextZoomRaw: number, mx = 0, my = 0) => {
      const oldZ = zoomRef.current;
      const newZ = Math.max(0.05, Math.min(32, Number(nextZoomRaw.toFixed(4))));
      if (Math.abs(newZ - oldZ) < 0.0001) return;
      const curPan = panRef.current;
      const nextPan = computeAnchoredZoomPan(mx, my, oldZ, newZ, curPan.x, curPan.y);
      zoomRef.current = newZ;
      panRef.current = nextPan;
      setZoom(newZ);
      setPan(nextPan);
    },
    [],
  );

  const fitViewport = useCallback((w = docRef.current.width, h = docRef.current.height) => {
    const vp = viewportRef.current;
    if (!vp) return;
    const pad = 56;
    const availW = Math.max(200, vp.clientWidth - pad);
    const availH = Math.max(200, vp.clientHeight - pad);
    const fit = Math.min(availW / w, availH / h, 1);
    const nextZ = Math.max(0.05, Math.min(32, Number(fit.toFixed(3))));
    zoomRef.current = nextZ;
    panRef.current = { x: 0, y: 0 };
    setZoom(nextZ);
    setPan({ x: 0, y: 0 });
  }, []);

  const fittedIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (fittedIdRef.current === node.id) return;
    fittedIdRef.current = node.id;
    requestAnimationFrame(() => fitViewport(docRef.current.width, docRef.current.height));
  }, [node.id, fitViewport]);

  // Initialize crop box when entering Crop tool
  useEffect(() => {
    if (tool === 'crop') {
      const d = docRef.current;
      const mx = Math.round(d.width * 0.08);
      const my = Math.round(d.height * 0.08);
      const base = clampCropRect(
        { x: mx, y: my, width: d.width - mx * 2, height: d.height - my * 2 },
        d.width,
        d.height,
      );
      const ratioEntry = ARTBOARD_CROP_RATIOS.find((r) => r.id === cropRatioId);
      setCropRect(constrainCropRectAspect(base, ratioEntry?.ratio ?? null, d.width, d.height));
    } else {
      setCropRect(null);
    }
  }, [tool, cropRatioId]);

  const activeLayer = useMemo(
    () => doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[doc.layers.length - 1],
    [doc.layers, doc.activeLayerId],
  );

  const clientToCanvas = useCallback((clientX: number, clientY: number) => {
    const el = stageWrapRef.current;
    if (!el) return { x: 0, y: 0, stageX: 0, stageY: 0 };
    const r = el.getBoundingClientRect();
    const scaleX = docRef.current.width / Math.max(1, r.width);
    const scaleY = docRef.current.height / Math.max(1, r.height);
    const stageX = flippedHRef.current ? r.right - clientX : clientX - r.left;
    const stageY = clientY - r.top;
    return {
      x: stageX * scaleX,
      y: stageY * scaleY,
      stageX,
      stageY,
    };
  }, []);

  const commitLayerFullAsync = useCallback(
    async (
      layerId: string,
      beforeWidth: number,
      beforeHeight: number,
      beforeUrl: string,
      beforeBlob?: Blob | null,
    ) => {
      const pool = poolRef.current;
      const lc = pool?.get(layerId);
      if (!pool || !lc) return;
      const prevLayer = docRef.current.layers.find((l) => l.id === layerId);
      const res = await persistLayerCanvasSmart(projectIdRef.current, layerId, lc, prevLayer?.assetRev ?? 0);
      if (!mountedRef.current) return;
      pool.markSynced(layerId, res.sourceKey);
      refreshLayerThumb(layerId, lc, true);
      historyRef.current?.pushLayerPixelSwap(
        layerId,
        beforeWidth,
        beforeHeight,
        beforeUrl,
        lc.width,
        lc.height,
        res.dataUrl,
        beforeBlob ?? null,
        res.blob,
      );
      const nextDoc: ArtboardDocument = {
        ...docRef.current,
        layers: docRef.current.layers.map((l) =>
          l.id === layerId
            ? {
                ...l,
                width: lc.width,
                height: lc.height,
                assetPath: res.assetPath,
                assetRev: res.assetRev,
                dataUrl: res.dataUrl,
              }
            : l,
        ),
      };
      docRef.current = nextDoc;
      setDoc(nextDoc);
      syncHistoryFlags();
      schedulePersist(nextDoc);
    },
    [refreshLayerThumb, schedulePersist, syncHistoryFlags],
  );

  const swapColors = useCallback(() => {
    setColor((prevFg) => {
      const prevBg = bgColorSwatch;
      setBgColorSwatch(prevFg);
      return prevBg;
    });
  }, [bgColorSwatch]);

  // Insert an external image File/Blob as a brand-new centered layer
  const insertImageFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('image/')) {
        showToast(t(lang, 'Выберите файл изображения'));
        return;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      const img = await loadImageAsync(dataUrl);
      const d = docRef.current;
      let targetW = img.naturalWidth || img.width || 400;
      let targetH = img.naturalHeight || img.height || 300;
      const maxFitW = d.width * 0.9;
      const maxFitH = d.height * 0.9;
      if (targetW > maxFitW || targetH > maxFitH) {
        const scale = Math.min(maxFitW / targetW, maxFitH / targetH);
        targetW = Math.max(16, Math.round(targetW * scale));
        targetH = Math.max(16, Math.round(targetH * scale));
      }

      const off = document.createElement('canvas');
      off.width = targetW;
      off.height = targetH;
      const octx = off.getContext('2d');
      if (!octx) {
        releaseCanvas(off);
        return;
      }
      octx.drawImage(img, 0, 0, targetW, targetH);
      const newId = makeArtboardLayerId();
      const persisted = await persistLayerCanvasSmart(projectIdRef.current, newId, off, 0);
      if (!mountedRef.current) {
        releaseCanvas(off);
        return;
      }

      const baseName = file.name.replace(/\.[^.]+$/, '') || `${t(lang, 'Изображение')} ${d.layers.length + 1}`;
      const newLayer: ArtboardLayer = {
        id: newId,
        name: baseName,
        visible: true,
        opacity: 1,
        blendMode: 'source-over',
        locked: false,
        x: Math.round((d.width - targetW) / 2),
        y: Math.round((d.height - targetH) / 2),
        width: targetW,
        height: targetH,
        rotation: 0,
        assetPath: persisted.assetPath,
        assetRev: persisted.assetRev,
        dataUrl: persisted.dataUrl,
      };
      poolRef.current?.replaceCanvas(newId, off, persisted.sourceKey, false);
      refreshLayerThumb(newId, off);

      commitDoc({
        ...d,
        activeLayerId: newId,
        layers: [...d.layers, newLayer],
      });
      setTool('move');
      showToast(t(lang, 'Изображение добавлено на новый слой'));
    },
    [commitDoc, lang, refreshLayerThumb, showToast],
  );

  // Stamp a crisp scalable vector map symbol or book ornament onto a new centered layer
  const insertVectorStamp = useCallback(
    async (asset: VectorAsset) => {
      const d = docRef.current;
      const maxW = Math.max(96, Math.round(Math.min(d.width * 0.55, asset.category === 'ornament' ? 520 : 320)));
      const targetW = maxW;
      const targetH = Math.max(36, Math.round(targetW / asset.aspect));
      const svgUrl = buildVectorDataUrl(asset, color, targetW, targetH);
      const img = await loadImageAsync(svgUrl);

      const off = document.createElement('canvas');
      off.width = targetW;
      off.height = targetH;
      const octx = off.getContext('2d');
      if (!octx) {
        releaseCanvas(off);
        return;
      }
      octx.drawImage(img, 0, 0, targetW, targetH);
      const newId = makeArtboardLayerId();
      const persisted = await persistLayerCanvasSmart(projectIdRef.current, newId, off, 0);
      if (!mountedRef.current) {
        releaseCanvas(off);
        return;
      }

      const newLayer: ArtboardLayer = {
        id: newId,
        name: t(lang, asset.label),
        visible: true,
        opacity: 1,
        blendMode: 'source-over',
        locked: false,
        x: Math.round((d.width - targetW) / 2),
        y: Math.round((d.height - targetH) / 2),
        width: targetW,
        height: targetH,
        rotation: 0,
        assetPath: persisted.assetPath,
        assetRev: persisted.assetRev,
        dataUrl: persisted.dataUrl,
      };
      poolRef.current?.replaceCanvas(newId, off, persisted.sourceKey, false);
      refreshLayerThumb(newId, off);

      commitDoc({
        ...d,
        activeLayerId: newId,
        layers: [...d.layers, newLayer],
      });
      setStampsOpen(false);
      setTool('move');
      showToast(t(lang, 'Штамп добавлен на новый слой'));
    },
    [color, commitDoc, lang, refreshLayerThumb, showToast],
  );

  // Marquee Selection operations (Copy, Cut, Paste, Delete, Fill, Crop)
  const copySelection = useCallback(
    (cutAfter = false) => {
      const sel = selectionRectRef.current;
      const layer = docRef.current.layers.find((l) => l.id === docRef.current.activeLayerId);
      if (!sel || !layer) return;
      const lc = ensureLayerCanvas(layer);
      const out = document.createElement('canvas');
      out.width = sel.width;
      out.height = sel.height;
      const octx = out.getContext('2d');
      if (!octx) {
        releaseCanvas(out);
        return;
      }
      octx.save();
      octx.translate(-sel.x, -sel.y);
      drawLayerTransformed(octx, lc, { ...layer, opacity: 1, blendMode: 'source-over' });
      octx.restore();
      const clipUrl = out.toDataURL('image/png');
      releaseCanvas(out);
      selectionClipRef.current = { dataUrl: clipUrl, width: sel.width, height: sel.height, x: sel.x, y: sel.y };
      setHasSelectionClip(true);

      if (cutAfter && !layer.locked) {
        const lctx = lc.getContext('2d');
        if (lctx) {
          const tracker = new DirtyRectTracker();
          tracker.expandRect(sel.x - layer.x, sel.y - layer.y, sel.width, sel.height, 4);
          const rect = tracker.toClampedRect(lc.width, lc.height);
          const beforeTile = rect ? captureGpuRectCanvas(lc, rect) : null;
          lctx.save();
          applySelectionClipToLayer(lctx, sel, layer);
          lctx.clearRect(0, 0, lc.width, lc.height);
          lctx.restore();
          if (rect && beforeTile) {
            const afterTile = captureGpuRectCanvas(lc, rect);
            historyRef.current?.pushGpuTileDelta(layer.id, rect, beforeTile, afterTile);
          }
          poolRef.current?.markDirty(layer.id);
          refreshLayerThumb(layer.id, lc, true);
          syncHistoryFlags();
          renderActiveLayerDisplay(docRef.current, sel);
          schedulePersist();
        }
        showToast(t(lang, 'Выделенная область вырезана'));
      } else {
        showToast(t(lang, 'Выделенная область скопирована'));
      }
    },
    [ensureLayerCanvas, lang, refreshLayerThumb, renderActiveLayerDisplay, schedulePersist, showToast, syncHistoryFlags],
  );

  const pasteSelectionClip = useCallback(() => {
    const clip = selectionClipRef.current;
    if (!clip) return;
    const d = docRef.current;
    const newId = makeArtboardLayerId();
    const newLayer: ArtboardLayer = {
      id: newId,
      name: `${t(lang, 'Фрагмент')} ${d.layers.length + 1}`,
      visible: true,
      opacity: 1,
      blendMode: 'source-over',
      locked: false,
      x: Math.min(d.width - 16, clip.x + 12),
      y: Math.min(d.height - 16, clip.y + 12),
      width: clip.width,
      height: clip.height,
      rotation: 0,
      dataUrl: clip.dataUrl,
    };
    commitDoc({
      ...d,
      activeLayerId: newId,
      layers: [...d.layers, newLayer],
    });
    setSelectionRect(null);
    setTool('move');
    showToast(t(lang, 'Фрагмент вставлен на новый слой'));
  }, [commitDoc, lang, showToast]);

  const clearSelectionPixels = useCallback(() => {
    const sel = selectionRectRef.current;
    const layer = docRef.current.layers.find((l) => l.id === docRef.current.activeLayerId);
    if (!sel || !layer || layer.locked) return;
    const lc = ensureLayerCanvas(layer);
    const lctx = lc.getContext('2d');
    if (!lctx) return;
    const tracker = new DirtyRectTracker();
    tracker.expandRect(sel.x - layer.x, sel.y - layer.y, sel.width, sel.height, 4);
    const rect = tracker.toClampedRect(lc.width, lc.height);
    const beforeTile = rect ? captureGpuRectCanvas(lc, rect) : null;
    lctx.save();
    applySelectionClipToLayer(lctx, sel, layer);
    lctx.clearRect(0, 0, lc.width, lc.height);
    lctx.restore();
    if (rect && beforeTile) {
      const afterTile = captureGpuRectCanvas(lc, rect);
      historyRef.current?.pushGpuTileDelta(layer.id, rect, beforeTile, afterTile);
    }
    poolRef.current?.markDirty(layer.id);
    refreshLayerThumb(layer.id, lc, true);
    syncHistoryFlags();
    renderActiveLayerDisplay(docRef.current, sel);
    schedulePersist();
    showToast(t(lang, 'Выделение очищено'));
  }, [ensureLayerCanvas, lang, refreshLayerThumb, renderActiveLayerDisplay, schedulePersist, showToast, syncHistoryFlags]);

  const fillSelectionPixels = useCallback(() => {
    const sel = selectionRectRef.current;
    const layer = docRef.current.layers.find((l) => l.id === docRef.current.activeLayerId);
    if (!sel || !layer || layer.locked) return;
    const lc = ensureLayerCanvas(layer);
    const lctx = lc.getContext('2d');
    if (!lctx) return;
    const tracker = new DirtyRectTracker();
    tracker.expandRect(sel.x - layer.x, sel.y - layer.y, sel.width, sel.height, 4);
    const rect = tracker.toClampedRect(lc.width, lc.height);
    const beforeTile = rect ? captureGpuRectCanvas(lc, rect) : null;
    lctx.save();
    applySelectionClipToLayer(lctx, sel, layer);
    if (layer.alphaLock) lctx.globalCompositeOperation = 'source-atop';
    lctx.globalAlpha = brushOpacity / 100;
    lctx.fillStyle = color;
    lctx.fillRect(0, 0, lc.width, lc.height);
    lctx.restore();
    if (rect && beforeTile) {
      const afterTile = captureGpuRectCanvas(lc, rect);
      historyRef.current?.pushGpuTileDelta(layer.id, rect, beforeTile, afterTile);
    }
    poolRef.current?.markDirty(layer.id);
    refreshLayerThumb(layer.id, lc, true);
    syncHistoryFlags();
    renderActiveLayerDisplay(docRef.current, sel);
    schedulePersist();
  }, [brushOpacity, color, ensureLayerCanvas, refreshLayerThumb, renderActiveLayerDisplay, schedulePersist, syncHistoryFlags]);

  // Paste image from OS clipboard OR internal selection clipboard (Ctrl+V)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const items = e.clipboardData?.items;
      if (items) {
        for (const item of Array.from(items)) {
          if (item.type.startsWith('image/')) {
            const f = item.getAsFile();
            if (f) {
              e.preventDefault();
              void insertImageFile(f);
              return;
            }
          }
        }
      }
      if (selectionClipRef.current) {
        e.preventDefault();
        pasteSelectionClip();
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [insertImageFile, pasteSelectionClip]);

  // Pointer interaction refs (GPU-accelerated 4-canvas stack + Pointer Capture + Cached Stage Rect)
  const pointerStateRef = useRef<
    | null
    | { kind: 'pan'; pointerId?: number; sx: number; sy: number; ox: number; oy: number; liveX: number; liveY: number }
    | { kind: 'scrubZoom'; pointerId: number; sx: number; sy: number; anchorMx: number; anchorMy: number; startZoom: number; startPanX: number; startPanY: number; moved: boolean; altKey: boolean }
    | {
        kind: 'draw';
        pointerId: number;
        layerId: string;
        mode: 'liveOverlay' | 'directPixel' | 'directErase' | 'directSmudge' | 'directAlphaLock';
        displayScale: number;
        stageLeft: number;
        stageRight: number;
        stageTop: number;
        flippedH: boolean;
        scaleX: number;
        scaleY: number;
        needsClip: boolean;
        startX: number;
        startY: number;
        axisLock: null | 'h' | 'v';
        prevX: number;
        prevY: number;
        midX: number;
        midY: number;
        rawX: number;
        rawY: number;
        residualDist: number;
        dirtyDoc: DirtyRectTracker;
        dirtyLayer: DirtyRectTracker;
        moved: boolean;
      }
    | { kind: 'shape'; pointerId: number; layerId: string; x0: number; y0: number; stageLeft: number; stageRight: number; stageTop: number; flippedH: boolean; scaleX: number; scaleY: number }
    | { kind: 'gradient'; pointerId: number; layerId: string; x0: number; y0: number; stageLeft: number; stageRight: number; stageTop: number; flippedH: boolean; scaleX: number; scaleY: number }
    | { kind: 'marquee'; pointerId: number; x0: number; y0: number; stageLeft: number; stageRight: number; stageTop: number; flippedH: boolean; scaleX: number; scaleY: number }
    | {
        kind: 'transform';
        handle: TransformHandle;
        layerId: string;
        sx: number;
        sy: number;
        orig: { x: number; y: number; w: number; h: number };
        snapshot: ArtboardDocument;
      }
    | {
        kind: 'crop';
        handle: CropHandle;
        sx: number;
        sy: number;
        orig: ArtboardCropRect;
      }
  >(null);

  const cursorRingDiamRef = useRef<number>(14);
  const cursorHudTsRef = useRef<number>(0);

  const scheduleCursorHudUpdate = useCallback(
    (docX: number, docY: number, stageX: number, stageY: number, visible: boolean) => {
      pendingCursorRef.current = { x: Math.floor(docX), y: Math.floor(docY), stageX, stageY, visible };
      if (cursorRafRef.current !== null) return;
      cursorRafRef.current = window.requestAnimationFrame(() => {
        cursorRafRef.current = null;
        const c = pendingCursorRef.current;
        if (!c) return;
        const drawing = pointerStateRef.current?.kind === 'draw';
        if (!drawing) {
          const now = performance.now();
          if (now - cursorHudTsRef.current >= 60) {
            cursorHudTsRef.current = now;
            const el = cursorCoordsElRef.current;
            if (el) {
              el.textContent = `X: ${c.x}  Y: ${c.y}`;
            }
          }
        }
        const ring = cursorRingRef.current;
        if (ring) {
          const ts = toolRef.current;
          const showRing = c.visible && (ts.tool === 'brush' || ts.tool === 'eraser');
          if (!showRing) {
            if (ring.style.display !== 'none') ring.style.display = 'none';
          } else {
            const z = zoomRef.current;
            const isPixelSnap =
              ts.tool === 'brush' &&
              (ts.brushPreset === 'pixel' || (ts.brushSize <= 1.25 && z >= 2));
            if (ring.style.display !== 'block') ring.style.display = 'block';
            if (isPixelSnap) {
              const step = Math.max(1, Math.round(ts.brushSize));
              const half = Math.floor((step - 1) / 2);
              const pxLeft = (c.x - half) * z;
              const pxTop = (c.y - half) * z;
              ring.style.transform = `translate3d(${pxLeft}px, ${pxTop}px, 0)`;
            } else {
              const diam = cursorRingDiamRef.current;
              ring.style.transform = `translate3d(${c.stageX - diam / 2}px, ${c.stageY - diam / 2}px, 0)`;
            }
          }
        }
      });
    },
    [],
  );

  // Sync GPU brush cursor ring size & shape (square pixel-snapped reticle for Pixel/1px, circle for round brushes)
  useEffect(() => {
    const isPixelSnap = tool === 'brush' && (brushPreset === 'pixel' || (brushSize <= 1.25 && zoom >= 2));
    const diam = isPixelSnap ? Math.max(4, Math.round(brushSize) * zoom) : Math.max(4, brushSize * zoom);
    cursorRingDiamRef.current = diam;
    const ring = cursorRingRef.current;
    if (!ring) return;
    ring.style.width = `${diam}px`;
    ring.style.height = `${diam}px`;
    ring.style.borderRadius = isPixelSnap ? '0px' : '9999px';
    const c = pendingCursorRef.current;
    if (!c || !c.visible || spacePressed || altPressed || (tool !== 'brush' && tool !== 'eraser')) {
      ring.style.display = 'none';
      return;
    }
    ring.style.display = 'block';
    if (isPixelSnap) {
      const step = Math.max(1, Math.round(brushSize));
      const half = Math.floor((step - 1) / 2);
      ring.style.transform = `translate3d(${(c.x - half) * zoom}px, ${(c.y - half) * zoom}px, 0)`;
    } else {
      ring.style.transform = `translate3d(${c.stageX - diam / 2}px, ${c.stageY - diam / 2}px, 0)`;
    }
  }, [altPressed, brushPreset, brushSize, spacePressed, tool, zoom]);

  const paintStrokeSegmentOnOpenCtx = useCallback(
    (
      st: Extract<NonNullable<typeof pointerStateRef.current>, { kind: 'draw' }>,
      d: ArtboardDocument,
      layer: ArtboardLayer,
      ts: typeof toolRef.current,
      brushEngine: ArtboardBrushRenderer,
      targetCtx: CanvasRenderingContext2D,
      segDocTracker: DirtyRectTracker | null,
      x0: number,
      y0: number,
      cx: number,
      cy: number,
      x1: number,
      y1: number,
      effSize: number,
    ) => {
      const s0 = getSymmetryPoints(x0, y0, ts.symmetryMode, d.width, d.height);
      const sc = getSymmetryPoints(cx, cy, ts.symmetryMode, d.width, d.height);
      const s1 = getSymmetryPoints(x1, y1, ts.symmetryMode, d.width, d.height);
      const padRadius = effSize * 0.8 + 8;
      const simpleLayer = !layer.rotation && layer.x === 0 && layer.y === 0;

      for (let i = 0; i < s0.length; i++) {
        st.dirtyDoc.expand(s0[i].x, s0[i].y, padRadius);
        st.dirtyDoc.expand(sc[i].x, sc[i].y, padRadius);
        st.dirtyDoc.expand(s1[i].x, s1[i].y, padRadius);
        if (simpleLayer) {
          st.dirtyLayer.expand(s0[i].x, s0[i].y, padRadius);
          st.dirtyLayer.expand(sc[i].x, sc[i].y, padRadius);
          st.dirtyLayer.expand(s1[i].x, s1[i].y, padRadius);
        } else {
          const lp0 = canvasToLayerLocal(s0[i].x, s0[i].y, layer);
          const lpc = canvasToLayerLocal(sc[i].x, sc[i].y, layer);
          const lp1 = canvasToLayerLocal(s1[i].x, s1[i].y, layer);
          st.dirtyLayer.expand(lp0.x, lp0.y, padRadius);
          st.dirtyLayer.expand(lpc.x, lpc.y, padRadius);
          st.dirtyLayer.expand(lp1.x, lp1.y, padRadius);
        }
      }

      const prevResidual = st.residualDist;
      let nextResidual = prevResidual;

      if (st.mode === 'liveOverlay') {
        for (let i = 0; i < s0.length; i++) {
          const r = paintBrushBezier(
            targetCtx,
            brushEngine,
            ts.brushPreset,
            s0[i].x,
            s0[i].y,
            sc[i].x,
            sc[i].y,
            s1[i].x,
            s1[i].y,
            effSize,
            ts.color,
            1,
            ts.brushHardness,
            prevResidual,
            bezierScratchRef.current,
          );
          if (i === 0) nextResidual = r;
        }
        st.residualDist = nextResidual;
        return;
      }

      for (let i = 0; i < s0.length; i++) {
        if (segDocTracker) {
          segDocTracker.expand(s0[i].x, s0[i].y, padRadius);
          segDocTracker.expand(sc[i].x, sc[i].y, padRadius);
          segDocTracker.expand(s1[i].x, s1[i].y, padRadius);
        }
        const lp0 = simpleLayer ? s0[i] : canvasToLayerLocal(s0[i].x, s0[i].y, layer);
        const lpc = simpleLayer ? sc[i] : canvasToLayerLocal(sc[i].x, sc[i].y, layer);
        const lp1 = simpleLayer ? s1[i] : canvasToLayerLocal(s1[i].x, s1[i].y, layer);
        if (st.mode === 'directErase') {
          const eraseSize = effSize <= 1.25 ? 1.85 : effSize;
          const r = paintBrushBezier(
            targetCtx,
            brushEngine,
            'soft',
            lp0.x,
            lp0.y,
            lpc.x,
            lpc.y,
            lp1.x,
            lp1.y,
            eraseSize,
            '#000000',
            ts.brushOpacity / 100,
            ts.brushHardness,
            prevResidual,
            bezierScratchRef.current,
          );
          if (i === 0) nextResidual = r;
        } else if (st.mode === 'directAlphaLock' || st.mode === 'directPixel') {
          const r = paintBrushBezier(
            targetCtx,
            brushEngine,
            ts.brushPreset,
            lp0.x,
            lp0.y,
            lpc.x,
            lpc.y,
            lp1.x,
            lp1.y,
            effSize,
            ts.color,
            ts.brushOpacity / 100,
            ts.brushHardness,
            prevResidual,
            bezierScratchRef.current,
          );
          if (i === 0) nextResidual = r;
        } else {
          smudgeSegment(targetCtx, brushEngine, lp0.x, lp0.y, lp1.x, lp1.y, effSize, ts.brushOpacity / 100);
        }
      }
      st.residualDist = nextResidual;
    },
    [],
  );

  const applyStrokeSegment = useCallback(
    (
      st: Extract<NonNullable<typeof pointerStateRef.current>, { kind: 'draw' }>,
      d: ArtboardDocument,
      layer: ArtboardLayer,
      ts: typeof toolRef.current,
      brushEngine: ArtboardBrushRenderer,
      x0: number,
      y0: number,
      cx: number,
      cy: number,
      x1: number,
      y1: number,
      effSize: number,
    ) => {
      if (st.mode === 'liveOverlay') {
        const liveCtx = liveStrokeCanvasRef.current?.getContext('2d');
        if (!liveCtx) return;
        liveCtx.save();
        liveCtx.setTransform(st.displayScale, 0, 0, st.displayScale, 0, 0);
        if (st.needsClip) applyDocLayerAndSelectionClip(liveCtx, layer, selectionRectRef.current);
        paintStrokeSegmentOnOpenCtx(st, d, layer, ts, brushEngine, liveCtx, null, x0, y0, cx, cy, x1, y1, effSize);
        liveCtx.restore();
        return;
      }

      const lc = poolRef.current?.get(st.layerId);
      const lctx = lc?.getContext('2d');
      if (!lc || !lctx) return;
      const segDocTracker = new DirtyRectTracker();
      lctx.save();
      if (selectionRectRef.current) applySelectionClipToLayer(lctx, selectionRectRef.current, layer);
      if (st.mode === 'directErase') lctx.globalCompositeOperation = 'destination-out';
      else if (st.mode === 'directAlphaLock') lctx.globalCompositeOperation = 'source-atop';
      paintStrokeSegmentOnOpenCtx(st, d, layer, ts, brushEngine, lctx, segDocTracker, x0, y0, cx, cy, x1, y1, effSize);
      lctx.restore();
      const segDocRect = segDocTracker.toClampedRect(d.width, d.height);
      if (segDocRect) renderActiveLayerDisplay(d, segDocRect);
    },
    [paintStrokeSegmentOnOpenCtx, renderActiveLayerDisplay],
  );

  const finalizePointerInteraction = useCallback(
    (pointerId?: number) => {
      const st = pointerStateRef.current;
      if (!st) return;
      if (
        pointerId !== undefined &&
        'pointerId' in st &&
        st.pointerId !== undefined &&
        st.pointerId !== pointerId
      ) {
        return;
      }
      pointerStateRef.current = null;

      if ('pointerId' in st && st.pointerId !== undefined && inputSurfaceRef.current) {
        try {
          if (inputSurfaceRef.current.hasPointerCapture(st.pointerId)) {
            inputSurfaceRef.current.releasePointerCapture(st.pointerId);
          }
        } catch {
          // ignore if capture was already lost
        }
      }

      const ts = toolRef.current;

      if (st.kind === 'pan') {
        setIsPanningUi(false);
        panRef.current = { x: st.liveX, y: st.liveY };
        setPan({ x: st.liveX, y: st.liveY });
        return;
      }

      if (st.kind === 'scrubZoom') {
        if (!st.moved) {
          const factor = st.altKey ? 1 / 1.5 : 1.5;
          zoomAtViewportOffset(st.startZoom * factor, st.anchorMx, st.anchorMy);
        }
        return;
      }

      if (st.kind === 'draw') {
        const d = docRef.current;
        const layer = d.layers.find((l) => l.id === st.layerId);
        const lc = poolRef.current?.get(st.layerId);
        const lctx = lc?.getContext('2d');
        const brushEngine = brushEngineRef.current;

        if (layer && lc && lctx && brushEngine) {
          // Flush final curve tail to the exact release point so smoothing NEVER cuts strokes short!
          if (Math.hypot(st.rawX - st.midX, st.rawY - st.midY) >= 0.5) {
            applyStrokeSegment(
              st,
              d,
              layer,
              ts,
              brushEngine,
              st.midX,
              st.midY,
              st.prevX,
              st.prevY,
              st.rawX,
              st.rawY,
              ts.brushSize,
            );
          }

          const dirtyLayerRect = st.dirtyLayer.toClampedRect(lc.width, lc.height);
          const dirtyDocRect = st.dirtyDoc.toClampedRect(d.width, d.height);

          if (st.mode === 'liveOverlay') {
            const liveEl = liveStrokeCanvasRef.current;
            if (liveEl && liveEl.width > 0 && liveEl.height > 0 && dirtyLayerRect && dirtyDocRect) {
              const beforeTile = captureGpuRectCanvas(lc, dirtyLayerRect);
              lctx.save();
              applySelectionClipToLayer(lctx, selectionRectRef.current, layer);
              lctx.globalAlpha = ts.brushOpacity / 100;
              lctx.imageSmoothingEnabled = ts.brushPreset !== 'pixel';
              const rot = layer.rotation || 0;
              if (rot !== 0) {
                lctx.translate(layer.width / 2, layer.height / 2);
                lctx.rotate((-rot * Math.PI) / 180);
                lctx.translate(-(layer.x + layer.width / 2), -(layer.y + layer.height / 2));
              } else {
                lctx.translate(-layer.x, -layer.y);
              }
              const sx = Math.max(0, Math.floor(dirtyDocRect.x * st.displayScale) - 1);
              const sy = Math.max(0, Math.floor(dirtyDocRect.y * st.displayScale) - 1);
              const sw = Math.min(liveEl.width - sx, Math.ceil(dirtyDocRect.width * st.displayScale) + 2);
              const sh = Math.min(liveEl.height - sy, Math.ceil(dirtyDocRect.height * st.displayScale) + 2);
              if (sw > 0 && sh > 0) {
                lctx.drawImage(
                  liveEl,
                  sx,
                  sy,
                  sw,
                  sh,
                  sx / st.displayScale,
                  sy / st.displayScale,
                  sw / st.displayScale,
                  sh / st.displayScale,
                );
              }
              lctx.restore();

              const afterTile = captureGpuRectCanvas(lc, dirtyLayerRect);
              const liveCtx = liveEl.getContext('2d');
              liveCtx?.clearRect(0, 0, liveEl.width, liveEl.height);
              liveEl.style.opacity = '1';
              renderActiveLayerDisplay(d, dirtyDocRect);
              historyRef.current?.pushGpuTileDelta(layer.id, dirtyLayerRect, beforeTile, afterTile);
            } else if (liveEl) {
              liveEl.getContext('2d')?.clearRect(0, 0, liveEl.width, liveEl.height);
              liveEl.style.opacity = '1';
            }
          } else {
            if (dirtyLayerRect) {
              const backupCanvas = brushEngine.getPreStrokeBackup(lc.width, lc.height);
              const beforeTile = captureGpuRectCanvas(backupCanvas, dirtyLayerRect);
              const afterTile = captureGpuRectCanvas(lc, dirtyLayerRect);
              historyRef.current?.pushGpuTileDelta(layer.id, dirtyLayerRect, beforeTile, afterTile);
            }
            // Immediately release large 4K backup canvas from VRAM after stroke finishes
            if (lc.width * lc.height > 2048 * 2048) {
              brushEngine.releasePreStrokeBackup();
            }
          }

          poolRef.current?.markDirty(st.layerId);
          lastBrushPointRef.current = { layerId: st.layerId, x: st.rawX, y: st.rawY };
          if (ts.tool === 'brush' && ts.brushPreset !== 'smudge') {
            pushRecentColor(ts.color);
          }
          refreshLayerThumb(st.layerId, lc);
          historyRef.current?.setPaintingActive(false);
          syncHistoryFlags();
          schedulePersist();
        } else {
          historyRef.current?.setPaintingActive(false);
          const liveEl = liveStrokeCanvasRef.current;
          if (liveEl) {
            liveEl.getContext('2d')?.clearRect(0, 0, liveEl.width, liveEl.height);
            liveEl.style.opacity = '1';
          }
        }
        return;
      }

      if (st.kind === 'gradient') {
        const gp = gradientPreviewRef.current;
        gradientPreviewRef.current = null;
        renderLiveOverlayPreview(docRef.current);
        if (gp) {
          const layer = docRef.current.layers.find((l) => l.id === st.layerId);
          const lc = poolRef.current?.get(st.layerId);
          const lctx = lc?.getContext('2d');
          if (layer && lc && lctx) {
            const beforeUrl = layer.dataUrl;
            const beforeW = lc.width;
            const beforeH = lc.height;
            const p0 = canvasToLayerLocal(gp.x0, gp.y0, layer);
            const p1 = canvasToLayerLocal(gp.x1, gp.y1, layer);
            const selSnap = selectionRectRef.current;
            void canvasToBlobAsync(lc).then((beforeBlob) => {
              if (!mountedRef.current) return;
              const liveCanvas = poolRef.current?.get(st.layerId);
              const liveCtx = liveCanvas?.getContext('2d');
              if (!liveCanvas || !liveCtx) return;
              liveCtx.save();
              applySelectionClipToLayer(liveCtx, selSnap, layer);
              if (layer.alphaLock) liveCtx.globalCompositeOperation = 'source-atop';
              drawGradientOnContext(
                liveCtx,
                ts.gradientMode,
                p0.x,
                p0.y,
                p1.x,
                p1.y,
                ts.color,
                ts.bgColorSwatch,
                ts.gradientToTransparent,
                ts.brushOpacity / 100,
                liveCanvas.width,
                liveCanvas.height,
              );
              liveCtx.restore();
              poolRef.current?.markDirty(st.layerId);
              renderActiveLayerDisplay(docRef.current);
              void commitLayerFullAsync(st.layerId, beforeW, beforeH, beforeUrl, beforeBlob);
            });
          }
        }
        return;
      }

      if (st.kind === 'shape') {
        const sp = shapePreviewRef.current;
        shapePreviewRef.current = null;
        renderLiveOverlayPreview(docRef.current);
        if (sp) {
          const layer = docRef.current.layers.find((l) => l.id === st.layerId);
          const lc = poolRef.current?.get(st.layerId);
          const lctx = lc?.getContext('2d');
          if (layer && lc && lctx) {
            const p0 = canvasToLayerLocal(sp.x0, sp.y0, layer);
            const p1 = canvasToLayerLocal(sp.x1, sp.y1, layer);
            const pad = Math.max(8, ts.brushSize * 2);
            const tracker = new DirtyRectTracker();
            tracker.expandRect(
              Math.min(p0.x, p1.x),
              Math.min(p0.y, p1.y),
              Math.abs(p1.x - p0.x),
              Math.abs(p1.y - p0.y),
              pad,
            );
            const rect = tracker.toClampedRect(lc.width, lc.height);
            const beforeTile = rect ? captureGpuRectCanvas(lc, rect) : null;
            lctx.save();
            applySelectionClipToLayer(lctx, selectionRectRef.current, layer);
            if (layer.alphaLock) lctx.globalCompositeOperation = 'source-atop';
            drawShapeOnContext(
              lctx,
              ts.shapeKind,
              p0.x,
              p0.y,
              p1.x,
              p1.y,
              ts.color,
              ts.bgColorSwatch,
              ts.brushSize,
              ts.brushOpacity / 100,
              ts.shapeFillMode,
            );
            lctx.restore();
            if (rect && beforeTile) {
              const afterTile = captureGpuRectCanvas(lc, rect);
              historyRef.current?.pushGpuTileDelta(layer.id, rect, beforeTile, afterTile);
            }
            poolRef.current?.markDirty(st.layerId);
            refreshLayerThumb(st.layerId, lc, true);
            syncHistoryFlags();
            renderActiveLayerDisplay(docRef.current);
            schedulePersist();
          }
        }
        return;
      }

      if (st.kind === 'transform') {
        const updatedLayer = docRef.current.layers.find((l) => l.id === st.layerId);
        const origLayer = st.snapshot.layers.find((l) => l.id === st.layerId);
        if (
          updatedLayer &&
          origLayer &&
          (updatedLayer.x !== origLayer.x ||
            updatedLayer.y !== origLayer.y ||
            updatedLayer.width !== origLayer.width ||
            updatedLayer.height !== origLayer.height)
        ) {
          if (updatedLayer.width !== origLayer.width || updatedLayer.height !== origLayer.height) {
            const prevCanvas = poolRef.current?.get(st.layerId);
            if (prevCanvas) {
              const resized = document.createElement('canvas');
              resized.width = updatedLayer.width;
              resized.height = updatedLayer.height;
              const rctx = resized.getContext('2d');
              if (rctx) {
                rctx.imageSmoothingEnabled = true;
                rctx.imageSmoothingQuality = 'high';
                rctx.drawImage(prevCanvas, 0, 0, updatedLayer.width, updatedLayer.height);
              }
              poolRef.current?.replaceCanvas(st.layerId, resized, '', true);
              refreshLayerThumb(st.layerId, resized, true);
              renderActiveLayerDisplay(docRef.current);
              void persistLayerCanvasSmart(
                projectIdRef.current,
                st.layerId,
                resized,
                updatedLayer.assetRev ?? 0,
              ).then((res) => {
                if (!mountedRef.current) return;
                poolRef.current?.markSynced(st.layerId, res.sourceKey);
                const bakedDoc: ArtboardDocument = {
                  ...docRef.current,
                  layers: docRef.current.layers.map((l) =>
                    l.id === st.layerId
                      ? { ...l, assetPath: res.assetPath, assetRev: res.assetRev, dataUrl: res.dataUrl }
                      : l,
                  ),
                };
                historyRef.current?.pushDocDelta(st.snapshot, bakedDoc);
                docRef.current = bakedDoc;
                setDoc(bakedDoc);
                syncHistoryFlags();
                schedulePersist(bakedDoc);
              });
              return;
            }
          }
          historyRef.current?.pushDocDelta(st.snapshot, docRef.current);
          syncHistoryFlags();
          schedulePersist(docRef.current);
        }
      }
    },
    [
      applyStrokeSegment,
      commitLayerFullAsync,
      pushRecentColor,
      refreshLayerThumb,
      renderActiveLayerDisplay,
      renderLiveOverlayPreview,
      schedulePersist,
      syncHistoryFlags,
      zoomAtViewportOffset,
    ],
  );

  const handleSurfacePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Prevent native HTML drag, text selection, or touch scrolling from hijacking brush strokes!
    e.preventDefault();

    // Cancel any scheduled background persistence so encoding NEVER collides with an active stroke!
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }

      const prevPan = panRef.current;
      if (e.button === 1 || spacePressed || (e.button === 0 && tool === 'hand')) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        setIsPanningUi(true);
        pointerStateRef.current = {
          kind: 'pan',
          pointerId: e.pointerId,
          sx: e.clientX,
          sy: e.clientY,
          ox: prevPan.x,
          oy: prevPan.y,
          liveX: prevPan.x,
          liveY: prevPan.y,
        };
        return;
      }
      if (e.button === 0 && tool === 'zoom') {
        const vp = viewportRef.current;
        const vpRect = vp?.getBoundingClientRect();
        const anchorMx = vpRect ? e.clientX - (vpRect.left + vpRect.width / 2) : 0;
        const anchorMy = vpRect ? e.clientY - (vpRect.top + vpRect.height / 2) : 0;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        pointerStateRef.current = {
          kind: 'scrubZoom',
          pointerId: e.pointerId,
          sx: e.clientX,
          sy: e.clientY,
          anchorMx,
          anchorMy,
          startZoom: zoomRef.current,
          startPanX: prevPan.x,
          startPanY: prevPan.y,
          moved: false,
          altKey: e.altKey,
        };
        return;
      }
      if (e.button !== 0) return;

    const stageEl = stageWrapRef.current;
    const stageRect = stageEl?.getBoundingClientRect();
    const d = docRef.current;
    const stageLeft = stageRect ? stageRect.left : 0;
    const stageRight = stageRect ? stageRect.right : d.width;
    const stageTop = stageRect ? stageRect.top : 0;
    const isFlipped = flippedHRef.current;
    const scaleX = d.width / Math.max(1, stageRect ? stageRect.width : d.width);
    const scaleY = d.height / Math.max(1, stageRect ? stageRect.height : d.height);
    const stageX = isFlipped ? stageRight - e.clientX : e.clientX - stageLeft;
    const stageY = e.clientY - stageTop;
    const pt = {
      stageX,
      stageY,
      x: stageX * scaleX,
      y: stageY * scaleY,
    };
    scheduleCursorHudUpdate(pt.x, pt.y, pt.stageX, pt.stageY, true);

    const layer = d.layers.find((l) => l.id === d.activeLayerId) ?? d.layers[0];
    if (!layer) return;

    // Eyedropper tool OR instant Alt+Click color picker while painting/filling/drawing shapes!
    if (
      tool === 'eyedropper' ||
      (e.altKey && (tool === 'brush' || tool === 'fill' || tool === 'gradient' || tool === 'shape'))
    ) {
      const picked = sampleCompositeColorAt(pt.x, pt.y, d, layer);
      const setSecondary = (tool === 'eyedropper' && e.altKey) || (tool !== 'eyedropper' && e.shiftKey);
      if (setSecondary) {
        setBgColorSwatch(picked);
      } else {
        setColor(picked);
        pushRecentColor(picked);
      }
      showToast(`${t(lang, 'Цвет выбран')}: ${picked}`);
      return;
    }

    if (tool === 'crop') return;

    if (tool === 'marquee') {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      setSelectionRect(null);
      pointerStateRef.current = {
        kind: 'marquee',
        pointerId: e.pointerId,
        x0: pt.x,
        y0: pt.y,
        stageLeft,
        stageRight,
        stageTop,
        flippedH: isFlipped,
        scaleX,
        scaleY,
      };
      return;
    }

    if (tool === 'text') {
      setTextDraft({ x: Math.round(pt.x), y: Math.round(pt.y), value: '' });
      return;
    }

    if (layer.locked || !layer.visible) {
      showToast(layer.locked ? t(lang, 'Активный слой заблокирован') : t(lang, 'Активный слой скрыт'));
      return;
    }

    if (tool === 'move') {
      pointerStateRef.current = {
        kind: 'transform',
        handle: 'move',
        layerId: layer.id,
        sx: pt.x,
        sy: pt.y,
        orig: { x: layer.x, y: layer.y, w: layer.width, h: layer.height },
        snapshot: d,
      };
      return;
    }

    const lc = ensureLayerCanvas(layer);
    const lctx = lc.getContext('2d');
    const brushEngine = brushEngineRef.current;
    if (!lctx || !brushEngine) return;

    if (tool === 'fill') {
      if (workerBusy) return;
      const local = canvasToLayerLocal(pt.x, pt.y, layer);
      const sx = Math.floor(local.x);
      const sy = Math.floor(local.y);
      if (sx < 0 || sy < 0 || sx >= lc.width || sy >= lc.height) return;
      const beforeUrl = layer.dataUrl;
      const beforeW = lc.width;
      const beforeH = lc.height;
      // Extract pixels via disposable { willReadFrequently: true } staging canvas so `lc` NEVER loses GPU acceleration!
      const img = readCanvasPixelsWithoutDemotion(lc);
      if (!img) return;
      const [fr, fg, fb] = hexToRgba(color);
      const fa = Math.round(Math.max(0, Math.min(1, brushOpacity / 100)) * 255);
      setWorkerBusy(true);
      void Promise.all([
        canvasToBlobAsync(lc),
        workerClientRef.current!.floodFill(img.data, beforeW, beforeH, sx, sy, [fr, fg, fb, fa], fillTolerance),
      ])
        .then(async ([beforeBlob, res]) => {
          if (!mountedRef.current || !res.changed) return;
          const liveCanvas = poolRef.current?.get(layer.id);
          const liveCtx = liveCanvas?.getContext('2d');
          if (!liveCanvas || !liveCtx || liveCanvas.width !== beforeW || liveCanvas.height !== beforeH) return;
          liveCtx.putImageData(new ImageData(new Uint8ClampedArray(res.data), beforeW, beforeH), 0, 0);
          poolRef.current?.markDirty(layer.id);
          renderActiveLayerDisplay(docRef.current);
          await commitLayerFullAsync(layer.id, beforeW, beforeH, beforeUrl, beforeBlob);
        })
        .finally(() => {
          if (mountedRef.current) setWorkerBusy(false);
        });
      return;
    }

    if (tool === 'gradient') {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      gradientPreviewRef.current = { x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y };
      pointerStateRef.current = {
        kind: 'gradient',
        pointerId: e.pointerId,
        layerId: layer.id,
        x0: pt.x,
        y0: pt.y,
        stageLeft,
        stageRight,
        stageTop,
        flippedH: isFlipped,
        scaleX,
        scaleY,
      };
      scheduleLiveOverlay();
      return;
    }

    if (tool === 'brush' || tool === 'eraser') {
      // Pause background history tile compression immediately while user paints!
      historyRef.current?.setPaintingActive(true);
      // Lock pointer capture onto inputSurfaceRef so strokes NEVER break off on fast drags or border exits!
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }

      const mode: 'liveOverlay' | 'directPixel' | 'directErase' | 'directSmudge' | 'directAlphaLock' =
        tool === 'eraser'
          ? 'directErase'
          : brushPreset === 'smudge'
            ? 'directSmudge'
            : layer.alphaLock
              ? 'directAlphaLock'
              : brushPreset === 'pixel' || brushSize <= 2
                ? 'directPixel'
                : 'liveOverlay';

      const needsClip =
        Boolean(selectionRectRef.current) ||
        Boolean(layer.rotation) ||
        layer.x !== 0 ||
        layer.y !== 0 ||
        layer.width !== d.width ||
        layer.height !== d.height;

      const dirtyDoc = new DirtyRectTracker();
      const dirtyLayer = new DirtyRectTracker();
      const symPts = getSymmetryPoints(pt.x, pt.y, symmetryMode, d.width, d.height);
      const effSize =
        e.pointerType === 'pen' && e.pressure > 0
          ? Math.max(1, brushSize * (0.25 + e.pressure * 0.9))
          : brushSize;
      const padRadius = effSize * 0.8 + 8;

      for (const sp of symPts) {
        dirtyDoc.expand(sp.x, sp.y, padRadius);
        const lp = canvasToLayerLocal(sp.x, sp.y, layer);
        dirtyLayer.expand(lp.x, lp.y, padRadius);
      }

      let displayScale = 1;

      if (mode === 'liveOverlay') {
        const liveEl = liveStrokeCanvasRef.current;
        if (liveEl) {
          const sized = syncBackingCanvasSize(liveEl, d);
          displayScale = sized.scale;
          liveEl.style.opacity = String(Math.max(0, Math.min(1, layer.opacity * (brushOpacity / 100))));
          const liveCtx = liveEl.getContext('2d');
          if (liveCtx) {
            liveCtx.save();
            liveCtx.setTransform(1, 0, 0, 1, 0, 0);
            liveCtx.clearRect(0, 0, sized.bw, sized.bh);
            liveCtx.setTransform(displayScale, 0, 0, displayScale, 0, 0);
            if (needsClip) applyDocLayerAndSelectionClip(liveCtx, layer, selectionRectRef.current);
            for (const sp of symPts) {
              paintBrushDab(liveCtx, brushEngine, brushPreset, sp.x, sp.y, effSize, color, 1, brushHardness);
            }
            liveCtx.restore();
          }
        }
      } else {
        // Instant 0.2ms GPU-to-GPU pre-stroke snapshot for eraser/smudge/alphaLock undo (0 readback stalls!)
        const backupCanvas = brushEngine.getPreStrokeBackup(lc.width, lc.height);
        const bctx = backupCanvas.getContext('2d');
        if (bctx) {
          bctx.clearRect(0, 0, backupCanvas.width, backupCanvas.height);
          bctx.drawImage(lc, 0, 0);
        }
        if (mode === 'directErase' || mode === 'directAlphaLock' || mode === 'directPixel') {
          lctx.save();
          if (selectionRectRef.current) applySelectionClipToLayer(lctx, selectionRectRef.current, layer);
          if (mode === 'directErase') lctx.globalCompositeOperation = 'destination-out';
          else if (mode === 'directAlphaLock') lctx.globalCompositeOperation = 'source-atop';
          for (const sp of symPts) {
            const lp = canvasToLayerLocal(sp.x, sp.y, layer);
            paintBrushDab(
              lctx,
              brushEngine,
              mode === 'directErase' ? 'soft' : brushPreset,
              lp.x,
              lp.y,
              effSize,
              mode === 'directErase' ? '#000000' : color,
              brushOpacity / 100,
              brushHardness,
            );
          }
          lctx.restore();
          const initialDocRect = dirtyDoc.toClampedRect(d.width, d.height);
          if (initialDocRect) renderActiveLayerDisplay(d, initialDocRect);
        }
      }

      const nextDrawState: Extract<NonNullable<typeof pointerStateRef.current>, { kind: 'draw' }> = {
        kind: 'draw',
        pointerId: e.pointerId,
        layerId: layer.id,
        mode,
        displayScale,
        stageLeft,
        stageRight,
        stageTop,
        flippedH: isFlipped,
        scaleX,
        scaleY,
        needsClip,
        startX: pt.x,
        startY: pt.y,
        axisLock: null,
        prevX: pt.x,
        prevY: pt.y,
        midX: pt.x,
        midY: pt.y,
        rawX: pt.x,
        rawY: pt.y,
        residualDist: 0,
        dirtyDoc,
        dirtyLayer,
        moved: false,
      };
      pointerStateRef.current = nextDrawState;

      // Shift+Click: straight line continuation from the previous stroke endpoint!
      const prevEndpoint = lastBrushPointRef.current;
      if (e.shiftKey && prevEndpoint && prevEndpoint.layerId === layer.id) {
        const mx = (prevEndpoint.x + pt.x) * 0.5;
        const my = (prevEndpoint.y + pt.y) * 0.5;
        applyStrokeSegment(
          nextDrawState,
          d,
          layer,
          toolRef.current,
          brushEngine,
          prevEndpoint.x,
          prevEndpoint.y,
          mx,
          my,
          pt.x,
          pt.y,
          effSize,
        );
        nextDrawState.moved = true;
      }
      return;
    }

    if (tool === 'shape') {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      shapePreviewRef.current = { x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y };
      pointerStateRef.current = {
        kind: 'shape',
        pointerId: e.pointerId,
        layerId: layer.id,
        x0: pt.x,
        y0: pt.y,
        stageLeft,
        stageRight,
        stageTop,
        flippedH: isFlipped,
        scaleX,
        scaleY,
      };
      scheduleLiveOverlay();
    }
  };

  const handleSurfacePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = pointerStateRef.current;
    const d = docRef.current;

    // Fast path: ZERO getBoundingClientRect() DOM layout reads during active stroke / shape / gradient / marquee!
    if (st && st.kind === 'draw') {
      if (e.pointerId !== st.pointerId) return;
      if (e.pointerType === 'mouse' && e.nativeEvent.isTrusted && (e.buttons & 1) === 0) {
        finalizePointerInteraction(e.pointerId);
        return;
      }

      const stageX = st.flippedH ? st.stageRight - e.clientX : e.clientX - st.stageLeft;
      const stageY = e.clientY - st.stageTop;
      scheduleCursorHudUpdate(stageX * st.scaleX, stageY * st.scaleY, stageX, stageY, !spacePressed && !altPressed);

      const layer = d.layers.find((l) => l.id === st.layerId);
      const brushEngine = brushEngineRef.current;
      if (!layer || !brushEngine) return;

      const ts = toolRef.current;
      const nativeEv = e.nativeEvent;
      const coalesced =
        typeof nativeEv.getCoalescedEvents === 'function' ? nativeEv.getCoalescedEvents() : null;
      const samples = coalesced && coalesced.length > 0 ? coalesced : [nativeEv];
      const exactDirect = ts.brushSmoothing <= 0 || ts.brushPreset === 'pixel' || st.mode === 'directPixel';
      const smoothAlpha = !exactDirect ? Math.max(0.18, 1 - (ts.brushSmoothing / 100) * 0.72) : 1;
      const constrainAxis = e.shiftKey;
      if (!constrainAxis && st.axisLock !== null) st.axisLock = null;

      // Hoist save() / setTransform() / clip() ONCE outside the coalesced loop (huge win for 1000Hz mice!)
      if (st.mode === 'liveOverlay') {
        const liveCtx = liveStrokeCanvasRef.current?.getContext('2d');
        if (!liveCtx) return;
        liveCtx.save();
        liveCtx.setTransform(st.displayScale, 0, 0, st.displayScale, 0, 0);
        if (st.needsClip) applyDocLayerAndSelectionClip(liveCtx, layer, selectionRectRef.current);

        for (let sIdx = 0; sIdx < samples.length; sIdx++) {
          const ev = samples[sIdx];
          let rx = (st.flippedH ? st.stageRight - ev.clientX : ev.clientX - st.stageLeft) * st.scaleX;
          let ry = (ev.clientY - st.stageTop) * st.scaleY;
          if (constrainAxis) {
            if (!st.axisLock && Math.hypot(rx - st.startX, ry - st.startY) >= 4) {
              st.axisLock = Math.abs(rx - st.startX) >= Math.abs(ry - st.startY) ? 'h' : 'v';
            }
            if (st.axisLock === 'h') ry = st.startY;
            else if (st.axisLock === 'v') rx = st.startX;
          }
          st.rawX = rx;
          st.rawY = ry;
          if (Math.hypot(rx - st.prevX, ry - st.prevY) < (exactDirect ? 0.1 : 0.35)) continue;

          const effSize =
            ev.pointerType === 'pen' && ev.pressure > 0
              ? Math.max(1, ts.brushSize * (0.25 + ev.pressure * 0.9))
              : ts.brushSize;

          if (exactDirect) {
            const mx = (st.prevX + rx) * 0.5;
            const my = (st.prevY + ry) * 0.5;
            paintStrokeSegmentOnOpenCtx(
              st, d, layer, ts, brushEngine, liveCtx, null,
              st.prevX, st.prevY, mx, my, rx, ry, effSize,
            );
            st.midX = rx;
            st.midY = ry;
            st.prevX = rx;
            st.prevY = ry;
          } else {
            const nx = st.prevX + (rx - st.prevX) * smoothAlpha;
            const ny = st.prevY + (ry - st.prevY) * smoothAlpha;
            const newMidX = (st.prevX + nx) * 0.5;
            const newMidY = (st.prevY + ny) * 0.5;
            paintStrokeSegmentOnOpenCtx(
              st, d, layer, ts, brushEngine, liveCtx, null,
              st.midX, st.midY, st.prevX, st.prevY, newMidX, newMidY, effSize,
            );
            st.midX = newMidX;
            st.midY = newMidY;
            st.prevX = nx;
            st.prevY = ny;
          }
          st.moved = true;
        }
        liveCtx.restore();
        return;
      }

      const lc = poolRef.current?.get(st.layerId);
      const lctx = lc?.getContext('2d');
      if (!lc || !lctx) return;
      const segDocTracker = new DirtyRectTracker();
      lctx.save();
      if (selectionRectRef.current) applySelectionClipToLayer(lctx, selectionRectRef.current, layer);
      if (st.mode === 'directErase') lctx.globalCompositeOperation = 'destination-out';
      else if (st.mode === 'directAlphaLock') lctx.globalCompositeOperation = 'source-atop';

      for (let sIdx = 0; sIdx < samples.length; sIdx++) {
        const ev = samples[sIdx];
        let rx = (st.flippedH ? st.stageRight - ev.clientX : ev.clientX - st.stageLeft) * st.scaleX;
        let ry = (ev.clientY - st.stageTop) * st.scaleY;
        if (constrainAxis) {
          if (!st.axisLock && Math.hypot(rx - st.startX, ry - st.startY) >= 4) {
            st.axisLock = Math.abs(rx - st.startX) >= Math.abs(ry - st.startY) ? 'h' : 'v';
          }
          if (st.axisLock === 'h') ry = st.startY;
          else if (st.axisLock === 'v') rx = st.startX;
        }
        st.rawX = rx;
        st.rawY = ry;
        if (Math.hypot(rx - st.prevX, ry - st.prevY) < (exactDirect ? 0.1 : 0.35)) continue;

        const effSize =
          ev.pointerType === 'pen' && ev.pressure > 0
            ? Math.max(1, ts.brushSize * (0.25 + ev.pressure * 0.9))
            : ts.brushSize;

        if (exactDirect) {
          const mx = (st.prevX + rx) * 0.5;
          const my = (st.prevY + ry) * 0.5;
          paintStrokeSegmentOnOpenCtx(
            st, d, layer, ts, brushEngine, lctx, segDocTracker,
            st.prevX, st.prevY, mx, my, rx, ry, effSize,
          );
          st.midX = rx;
          st.midY = ry;
          st.prevX = rx;
          st.prevY = ry;
        } else {
          const nx = st.prevX + (rx - st.prevX) * smoothAlpha;
          const ny = st.prevY + (ry - st.prevY) * smoothAlpha;
          const newMidX = (st.prevX + nx) * 0.5;
          const newMidY = (st.prevY + ny) * 0.5;
          paintStrokeSegmentOnOpenCtx(
            st, d, layer, ts, brushEngine, lctx, segDocTracker,
            st.midX, st.midY, st.prevX, st.prevY, newMidX, newMidY, effSize,
          );
          st.midX = newMidX;
          st.midY = newMidY;
          st.prevX = nx;
          st.prevY = ny;
        }
        st.moved = true;
      }
      lctx.restore();
      const segDocRect = segDocTracker.toClampedRect(d.width, d.height);
      if (segDocRect) renderActiveLayerDisplay(d, segDocRect);
      return;
    }

    if (st && st.kind === 'pan' && st.pointerId === e.pointerId) {
      st.liveX = st.ox + (e.clientX - st.sx);
      st.liveY = st.oy + (e.clientY - st.sy);
      panRef.current = { x: st.liveX, y: st.liveY };
      if (stageWrapRef.current) {
        stageWrapRef.current.style.transform = `translate3d(${st.liveX}px, ${st.liveY}px, 0)${flippedHRef.current ? ' scaleX(-1)' : ''}`;
      }
      return;
    }

    if (st && st.kind === 'scrubZoom' && st.pointerId === e.pointerId) {
      const dx = e.clientX - st.sx;
      if (Math.abs(dx) >= 4) st.moved = true;
      if (st.moved) {
        const nextZ = Math.max(0.05, Math.min(32, Number((st.startZoom * Math.pow(2, dx / 180)).toFixed(4))));
        const nextPan = computeAnchoredZoomPan(st.anchorMx, st.anchorMy, st.startZoom, nextZ, st.startPanX, st.startPanY);
        zoomRef.current = nextZ;
        panRef.current = nextPan;
        setZoom(nextZ);
        setPan(nextPan);
      }
      return;
    }

    if (st && (st.kind === 'marquee' || st.kind === 'gradient' || st.kind === 'shape') && st.pointerId === e.pointerId) {
      const stageX = st.flippedH ? st.stageRight - e.clientX : e.clientX - st.stageLeft;
      const stageY = e.clientY - st.stageTop;
      const docX = stageX * st.scaleX;
      const docY = stageY * st.scaleY;
      scheduleCursorHudUpdate(docX, docY, stageX, stageY, !spacePressed && !altPressed);

      if (st.kind === 'marquee') {
        const x = Math.min(st.x0, docX);
        const y = Math.min(st.y0, docY);
        const w = Math.abs(docX - st.x0);
        const h = Math.abs(docY - st.y0);
        if (w >= 4 && h >= 4) {
          setSelectionRect(clampCropRect({ x, y, width: w, height: h }, d.width, d.height));
        }
      } else if (st.kind === 'gradient') {
        gradientPreviewRef.current = { x0: st.x0, y0: st.y0, x1: docX, y1: docY };
        scheduleLiveOverlay();
      } else {
        let x1 = docX;
        let y1 = docY;
        if (e.shiftKey) {
          const dx = x1 - st.x0;
          const dy = y1 - st.y0;
          const side = Math.max(Math.abs(dx), Math.abs(dy));
          x1 = st.x0 + Math.sign(dx || 1) * side;
          y1 = st.y0 + Math.sign(dy || 1) * side;
        }
        shapePreviewRef.current = { x0: st.x0, y0: st.y0, x1, y1 };
        scheduleLiveOverlay();
      }
      return;
    }

    // Idle hover (not dragging)
    const stageEl = stageWrapRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const stageX = flippedHRef.current ? rect.right - e.clientX : e.clientX - rect.left;
    const stageY = e.clientY - rect.top;
    const docX = stageX * (d.width / Math.max(1, rect.width));
    const docY = stageY * (d.height / Math.max(1, rect.height));
    scheduleCursorHudUpdate(docX, docY, stageX, stageY, !spacePressed && !altPressed);
  };

  const handleSurfacePointerLeave = () => {
    if (pointerStateRef.current?.kind === 'draw') return;
    if (cursorRingRef.current) {
      cursorRingRef.current.style.display = 'none';
    }
    if (pendingCursorRef.current) {
      pendingCursorRef.current.visible = false;
    }
  };

  // Lightweight global listener ONLY for outer-viewport pan, transform/crop handles, and window blur safety!
  useEffect(() => {
    const onWindowMove = (e: PointerEvent) => {
      const st = pointerStateRef.current;
      if (!st) return;
      if (
        st.kind === 'draw' ||
        st.kind === 'shape' ||
        st.kind === 'gradient' ||
        st.kind === 'marquee' ||
        st.kind === 'scrubZoom' ||
        (st.kind === 'pan' && st.pointerId !== undefined)
      ) {
        return;
      }

      const ts = toolRef.current;

      if (st.kind === 'pan') {
        st.liveX = st.ox + (e.clientX - st.sx);
        st.liveY = st.oy + (e.clientY - st.sy);
        panRef.current = { x: st.liveX, y: st.liveY };
        if (stageWrapRef.current) {
          stageWrapRef.current.style.transform = `translate3d(${st.liveX}px, ${st.liveY}px, 0)${flippedHRef.current ? ' scaleX(-1)' : ''}`;
        }
        return;
      }

      const pt = clientToCanvas(e.clientX, e.clientY);

      if (st.kind === 'transform') {
        const dx = pt.x - st.sx;
        const dy = pt.y - st.sy;
        let { x, y, w, h } = st.orig;
        if (st.handle === 'move') {
          x = Math.round(st.orig.x + dx);
          y = Math.round(st.orig.y + dy);
        } else {
          const aspect = st.orig.w / Math.max(1, st.orig.h);
          if (st.handle.includes('e')) w = Math.max(16, Math.round(st.orig.w + dx));
          if (st.handle.includes('s')) h = Math.max(16, Math.round(st.orig.h + dy));
          if (st.handle.includes('w')) {
            const nw = Math.max(16, Math.round(st.orig.w - dx));
            x = Math.round(st.orig.x + (st.orig.w - nw));
            w = nw;
          }
          if (st.handle.includes('n')) {
            const nh = Math.max(16, Math.round(st.orig.h - dy));
            y = Math.round(st.orig.y + (st.orig.h - nh));
            h = nh;
          }
          if (e.shiftKey) {
            h = Math.max(16, Math.round(w / aspect));
          }
        }
        const nextDoc: ArtboardDocument = {
          ...st.snapshot,
          layers: st.snapshot.layers.map((l) =>
            l.id === st.layerId ? { ...l, x, y, width: w, height: h } : l,
          ),
        };
        docRef.current = nextDoc;
        setDoc(nextDoc);
        renderActiveLayerDisplay(nextDoc);
        return;
      }

      if (st.kind === 'crop') {
        const dx = pt.x - st.sx;
        const dy = pt.y - st.sy;
        const d = docRef.current;
        let { x, y, width, height } = st.orig;
        if (st.handle === 'move') {
          x = Math.max(0, Math.min(d.width - width, Math.round(st.orig.x + dx)));
          y = Math.max(0, Math.min(d.height - height, Math.round(st.orig.y + dy)));
        } else {
          if (st.handle.includes('e')) width = Math.round(st.orig.width + dx);
          if (st.handle.includes('s')) height = Math.round(st.orig.height + dy);
          if (st.handle.includes('w')) {
            const nx = Math.max(0, Math.min(st.orig.x + st.orig.width - 16, Math.round(st.orig.x + dx)));
            width = st.orig.x + st.orig.width - nx;
            x = nx;
          }
          if (st.handle.includes('n')) {
            const ny = Math.max(0, Math.min(st.orig.y + st.orig.height - 16, Math.round(st.orig.y + dy)));
            height = st.orig.y + st.orig.height - ny;
            y = ny;
          }
          const ratioEntry = ARTBOARD_CROP_RATIOS.find((r) => r.id === ts.cropRatioId);
          if (ratioEntry?.ratio) {
            const constrained = constrainCropRectAspect({ x, y, width, height }, ratioEntry.ratio, d.width, d.height);
            setCropRect(constrained);
            return;
          }
        }
        setCropRect(clampCropRect({ x, y, width, height }, d.width, d.height));
      }
    };

    const onWindowUp = (e: PointerEvent) => {
      const st = pointerStateRef.current;
      if (!st) return;
      if ('pointerId' in st && st.pointerId !== undefined && st.pointerId !== e.pointerId) return;
      finalizePointerInteraction();
    };

    const onWindowBlur = () => {
      setSpacePressed(false);
      setAltPressed(false);
      if (pointerStateRef.current) {
        finalizePointerInteraction();
      }
    };

    window.addEventListener('pointermove', onWindowMove, { passive: true });
    window.addEventListener('pointerup', onWindowUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('pointermove', onWindowMove);
      window.removeEventListener('pointerup', onWindowUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [clientToCanvas, finalizePointerInteraction, renderActiveLayerDisplay]);

  // Smooth cursor-anchored wheel zoom (5%..3200%) + Shift/Scroll panning for studio canvas navigation
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const shouldZoom = e.ctrlKey || e.metaKey || e.altKey || (wheelZoomModeRef.current && !e.shiftKey);
      if (shouldZoom) {
        const vpRect = vp.getBoundingClientRect();
        const mx = e.clientX - (vpRect.left + vpRect.width / 2);
        const my = e.clientY - (vpRect.top + vpRect.height / 2);
        const oldZ = zoomRef.current;
        // Proportional trackpad/wheel step (smooth on both notched mice and high-res trackpads)
        const clampedDelta = Math.max(-180, Math.min(180, e.deltaY));
        const factor = Math.pow(1.16, -clampedDelta / 100);
        const newZ = Math.max(0.05, Math.min(32, Number((oldZ * factor).toFixed(4))));
        if (Math.abs(newZ - oldZ) > 0.0001) {
          const curPan = panRef.current;
          const nextPan = computeAnchoredZoomPan(mx, my, oldZ, newZ, curPan.x, curPan.y);
          zoomRef.current = newZ;
          panRef.current = nextPan;
          setZoom(newZ);
          setPan(nextPan);
        }
        return;
      }
      // Smooth 2D pan via Wheel (Shift+Wheel = horizontal, plain Wheel when wheelZoomMode is off = vertical/2D)
      const curPan = panRef.current;
      const dx = e.shiftKey ? -(e.deltaY || e.deltaX) : -e.deltaX;
      const dy = e.shiftKey ? 0 : -e.deltaY;
      const nextPan = { x: Math.round(curPan.x + dx), y: Math.round(curPan.y + dy) };
      panRef.current = nextPan;
      setPan(nextPan);
    };
    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => vp.removeEventListener('wheel', onWheel);
  }, []);

  // Layer operations (hoisted before keyboard shortcuts so Ctrl+J works)
  const duplicateActiveLayer = useCallback(() => {
    const d = docRef.current;
    const cur = d.layers.find((l) => l.id === d.activeLayerId);
    if (!cur) return;
    const idx = d.layers.findIndex((l) => l.id === cur.id);
    const id = makeArtboardLayerId();
    const srcCanvas = poolRef.current?.get(cur.id);
    if (srcCanvas && srcCanvas.width > 0 && srcCanvas.height > 0) {
      const clone = document.createElement('canvas');
      clone.width = srcCanvas.width;
      clone.height = srcCanvas.height;
      const cctx = clone.getContext('2d');
      if (cctx) cctx.drawImage(srcCanvas, 0, 0);
      // Mark duplicated layer dirty with fresh independent asset slot so it never overwrites the original layer's PNG!
      poolRef.current?.replaceCanvas(id, clone, '', true);
      refreshLayerThumb(id, clone, true);
    }
    const copy: ArtboardLayer = {
      ...cur,
      id,
      name: `${cur.name} (${t(lang, 'копия')})`,
      assetPath: undefined,
      assetRev: 0,
      dataUrl: srcCanvas ? '' : cur.dataUrl,
    };
    const nextLayers = [...d.layers];
    nextLayers.splice(idx + 1, 0, copy);
    commitDoc({ ...d, activeLayerId: id, layers: nextLayers });
    showToast(t(lang, 'Слой продублирован'));
  }, [commitDoc, lang, refreshLayerThumb, showToast]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.code === 'Space') {
        setSpacePressed(true);
        return;
      }
      if (e.key === 'Alt') {
        setAltPressed(true);
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.code === 'Digit0') {
        e.preventDefault();
        fitViewport();
        return;
      }
      if (mod && e.code === 'Digit1') {
        e.preventDefault();
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }
      if (mod && e.code === 'KeyZ' && !e.shiftKey) {
        e.preventDefault();
        undo();
        return;
      }
      if ((mod && e.shiftKey && e.code === 'KeyZ') || (mod && e.code === 'KeyY')) {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && e.code === 'KeyJ') {
        e.preventDefault();
        duplicateActiveLayer();
        return;
      }
      if (mod && e.code === 'KeyA') {
        e.preventDefault();
        setSelectionRect({ x: 0, y: 0, width: docRef.current.width, height: docRef.current.height });
        return;
      }
      if (mod && e.code === 'KeyD') {
        e.preventDefault();
        setSelectionRect(null);
        return;
      }
      if (mod && e.code === 'KeyC' && selectionRectRef.current) {
        e.preventDefault();
        copySelection(false);
        return;
      }
      if (mod && e.code === 'KeyX' && selectionRectRef.current) {
        e.preventDefault();
        copySelection(true);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectionRectRef.current) {
        e.preventDefault();
        clearSelectionPixels();
        return;
      }
      if (!mod && !e.altKey) {
        if (e.code === 'KeyV') setTool('move');
        else if (e.code === 'KeyH' && e.shiftKey) {
          setFlippedH((v) => {
            const next = !v;
            showToast(next ? t(lang, 'Зеркальный просмотр включён') : t(lang, 'Зеркальный просмотр выключен'));
            return next;
          });
        } else if (e.code === 'KeyH') setTool('hand');
        else if (e.code === 'KeyZ') setTool('zoom');
        else if (e.code === 'KeyM') setTool('marquee');
        else if (e.code === 'KeyB') setTool('brush');
        else if (e.code === 'KeyE') setTool('eraser');
        else if (e.code === 'KeyG') setTool('fill');
        else if (e.code === 'KeyL') setTool('gradient');
        else if (e.code === 'KeyU') setTool('shape');
        else if (e.code === 'KeyT') setTool('text');
        else if (e.code === 'KeyI') setTool('eyedropper');
        else if (e.code === 'KeyC') setTool('crop');
        else if (e.code === 'KeyX') swapColors();
        else if (e.code === 'KeyD') {
          setColor('#111113');
          setBgColorSwatch('#ffffff');
        } else if (e.code === 'Digit0') fitViewport();
        else if (e.code === 'Digit1') {
          zoomRef.current = 1;
          panRef.current = { x: 0, y: 0 };
          setZoom(1);
          setPan({ x: 0, y: 0 });
        } else if (e.code === 'Equal' || e.code === 'NumpadAdd') {
          zoomAtViewportOffset(zoomRef.current * 1.25, 0, 0);
        } else if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
          zoomAtViewportOffset(zoomRef.current / 1.25, 0, 0);
        } else if (e.code === 'BracketLeft') {
          setBrushSize((s) => Math.max(1, s <= 10 ? s - 1 : s <= 40 ? s - 2 : s - 5));
        } else if (e.code === 'BracketRight') {
          setBrushSize((s) => Math.min(180, s < 10 ? s + 1 : s < 40 ? s + 2 : s + 5));
        } else if (e.key === 'Escape') {
          if (tool === 'crop') setTool('move');
          setSelectionRect(null);
          setTextDraft(null);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
      if (e.key === 'Alt') setAltPressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [clearSelectionPixels, copySelection, duplicateActiveLayer, fitViewport, lang, redo, showToast, swapColors, tool, undo, zoomAtViewportOffset]);

  // Stamp text onto a brand-new dedicated movable text layer!
  const commitTextStamp = () => {
    if (!textDraft || !textDraft.value.trim()) {
      setTextDraft(null);
      return;
    }
    const lines = textDraft.value.split('\n');
    const fontStr = `${textItalic ? 'italic ' : ''}${textBold ? '700 ' : '400 '}${textSize}px ${textFont}`;
    const measureCanvas = document.createElement('canvas');
    const mctx = measureCanvas.getContext('2d');
    if (!mctx) {
      setTextDraft(null);
      return;
    }
    mctx.font = fontStr;
    const pad = Math.max(16, Math.round(textSize * 0.35));
    const lineHeight = Math.round(textSize * 1.24);
    let maxW = 32;
    for (const ln of lines) {
      maxW = Math.max(maxW, Math.ceil(mctx.measureText(ln || ' ').width));
    }
    const boxW = clampArtboardDimension(maxW + pad * 2, 128);
    const boxH = clampArtboardDimension(lines.length * lineHeight + pad * 2, 64);

    const out = document.createElement('canvas');
    out.width = boxW;
    out.height = boxH;
    const octx = out.getContext('2d');
    if (!octx) {
      setTextDraft(null);
      return;
    }
    octx.save();
    octx.globalAlpha = brushOpacity / 100;
    octx.font = fontStr;
    octx.fillStyle = color;
    octx.textBaseline = 'top';
    if (textShadow) {
      octx.shadowColor = 'rgba(0,0,0,0.55)';
      octx.shadowBlur = Math.max(4, Math.round(textSize * 0.14));
      octx.shadowOffsetX = Math.max(2, Math.round(textSize * 0.05));
      octx.shadowOffsetY = Math.max(2, Math.round(textSize * 0.07));
    }
    lines.forEach((line, idx) => {
      octx.fillText(line, pad, pad + idx * lineHeight);
    });
    octx.restore();

    const pngUrl = out.toDataURL('image/png');
    const d = docRef.current;
    const newId = makeArtboardLayerId();
    const shortText = textDraft.value.trim().slice(0, 20);
    const newLayer: ArtboardLayer = {
      id: newId,
      name: `${t(lang, 'Текст')}: ${shortText}`,
      visible: true,
      opacity: 1,
      blendMode: 'source-over',
      locked: false,
      x: Math.round(textDraft.x - pad),
      y: Math.round(textDraft.y - pad),
      width: boxW,
      height: boxH,
      rotation: 0,
      dataUrl: pngUrl,
    };
    poolRef.current?.replaceCanvas(newId, out, pngUrl, false);
    refreshLayerThumb(newId, out);
    releaseCanvas(measureCanvas);
    commitDoc({
      ...d,
      activeLayerId: newId,
      layers: [...d.layers, newLayer],
    });
    setTextDraft(null);
    setTool('move');
    showToast(t(lang, 'Текстовый слой создан'));
  };

  // Crop whole artboard OR crop active layer
  const applyCrop = (scope: 'canvas' | 'layer', customRect?: ArtboardCropRect) => {
    const rawRect = customRect ?? cropRect;
    if (!rawRect) return;
    const d = docRef.current;
    const rect = clampCropRect(rawRect, d.width, d.height);

    if (scope === 'layer' && activeLayer) {
      const lc = ensureLayerCanvas(activeLayer);
      const out = document.createElement('canvas');
      out.width = rect.width;
      out.height = rect.height;
      const octx = out.getContext('2d');
      if (!octx) return;
      octx.save();
      octx.translate(-rect.x, -rect.y);
      drawLayerTransformed(octx, lc, { ...activeLayer, opacity: 1, blendMode: 'source-over' });
      octx.restore();
      poolRef.current?.replaceCanvas(activeLayer.id, out, '', true);
      refreshLayerThumb(activeLayer.id, out, true);
      commitDoc({
        ...d,
        layers: d.layers.map((l) =>
          l.id === activeLayer.id
            ? { ...l, x: rect.x, y: rect.y, width: rect.width, height: rect.height, rotation: 0, dataUrl: '' }
            : l,
        ),
      });
      setTool('move');
      setSelectionRect(null);
      showToast(t(lang, 'Слой обрезан'));
      return;
    }

    const nextLayers: ArtboardLayer[] = d.layers.map((layer) => {
      const lc = ensureLayerCanvas(layer);
      const out = document.createElement('canvas');
      out.width = rect.width;
      out.height = rect.height;
      const octx = out.getContext('2d');
      if (octx) {
        octx.save();
        octx.translate(-rect.x, -rect.y);
        drawLayerTransformed(octx, lc, { ...layer, opacity: 1, blendMode: 'source-over' });
        octx.restore();
      }
      poolRef.current?.replaceCanvas(layer.id, out, '', true);
      refreshLayerThumb(layer.id, out, true);
      return {
        ...layer,
        x: 0,
        y: 0,
        width: rect.width,
        height: rect.height,
        rotation: 0,
        dataUrl: '',
      };
    });

    commitDoc({
      ...d,
      width: rect.width,
      height: rect.height,
      layers: nextLayers,
    });
    if (/^\d+\s*[×x]\s*\d+\s*px$/i.test((node.synopsis || '').trim())) {
      updateNode(node.id, { synopsis: `${rect.width} × ${rect.height} px` });
    }
    setTool('move');
    setSelectionRect(null);
    requestAnimationFrame(() => fitViewport(rect.width, rect.height));
    showToast(`${t(lang, 'Холст обрезан')}: ${rect.width} × ${rect.height} px`);
  };

  // Layer management
  const addNewLayer = () => {
    const d = docRef.current;
    const id = makeArtboardLayerId();
    const nl: ArtboardLayer = {
      id,
      name: `${t(lang, 'Слой')} ${d.layers.length + 1}`,
      visible: true,
      opacity: 1,
      blendMode: 'source-over',
      locked: false,
      x: 0,
      y: 0,
      width: d.width,
      height: d.height,
      rotation: 0,
      dataUrl: '',
    };
    commitDoc({ ...d, activeLayerId: id, layers: [...d.layers, nl] });
  };

  const deleteLayer = (id: string) => {
    const d = docRef.current;
    if (d.layers.length <= 1) return;
    const idx = d.layers.findIndex((l) => l.id === id);
    const nextLayers = d.layers.filter((l) => l.id !== id);
    const nextActive = d.activeLayerId === id
      ? nextLayers[Math.max(0, Math.min(idx, nextLayers.length - 1))].id
      : d.activeLayerId;
    commitDoc({ ...d, activeLayerId: nextActive, layers: nextLayers });
  };

  const moveLayerOrder = (id: string, delta: 1 | -1) => {
    const d = docRef.current;
    const idx = d.layers.findIndex((l) => l.id === id);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= d.layers.length) return;
    const nextLayers = [...d.layers];
    const [item] = nextLayers.splice(idx, 1);
    nextLayers.splice(targetIdx, 0, item);
    commitDoc({ ...d, layers: nextLayers });
  };

  const mergeLayerDown = () => {
    if (!activeLayer) return;
    const d = docRef.current;
    const idx = d.layers.findIndex((l) => l.id === activeLayer.id);
    if (idx <= 0) return;
    const lower = d.layers[idx - 1];
    const upper = activeLayer;
    const out = document.createElement('canvas');
    out.width = d.width;
    out.height = d.height;
    const octx = out.getContext('2d');
    if (!octx) return;

    drawLayerTransformed(octx, ensureLayerCanvas(lower), lower);
    drawLayerTransformed(octx, ensureLayerCanvas(upper), upper);

    poolRef.current?.replaceCanvas(lower.id, out, '', true);
    poolRef.current?.delete(upper.id);
    refreshLayerThumb(lower.id, out, true);
    const mergedLayer: ArtboardLayer = {
      ...lower,
      x: 0,
      y: 0,
      width: d.width,
      height: d.height,
      rotation: 0,
      opacity: 1,
      blendMode: 'source-over',
      dataUrl: '',
    };
    const nextLayers = d.layers
      .filter((l) => l.id !== upper.id)
      .map((l) => (l.id === lower.id ? mergedLayer : l));
    commitDoc({ ...d, activeLayerId: lower.id, layers: nextLayers });
    showToast(t(lang, 'Слои объединены'));
  };

  const flattenAllLayers = () => {
    const d = docRef.current;
    if (d.layers.length <= 1) return;
    const out = document.createElement('canvas');
    out.width = d.width;
    out.height = d.height;
    const octx = out.getContext('2d');
    if (!octx) return;

    for (const layer of d.layers) {
      if (!layer.visible) continue;
      drawLayerTransformed(octx, ensureLayerCanvas(layer), layer);
    }

    const newId = makeArtboardLayerId();
    poolRef.current?.disposeAll();
    thumbCacheRef.current?.dispose();
    poolRef.current?.replaceCanvas(newId, out, '', true);
    refreshLayerThumb(newId, out, true);
    const flatLayer: ArtboardLayer = {
      id: newId,
      name: t(lang, 'Сведённый слой'),
      visible: true,
      opacity: 1,
      blendMode: 'source-over',
      locked: false,
      x: 0,
      y: 0,
      width: d.width,
      height: d.height,
      rotation: 0,
      dataUrl: '',
    };
    commitDoc({ ...d, activeLayerId: newId, layers: [flatLayer] });
    showToast(t(lang, 'Все слои сведены'));
  };

  const clearActiveLayer = () => {
    if (!activeLayer || activeLayer.locked) return;
    const lc = ensureLayerCanvas(activeLayer);
    const lctx = lc.getContext('2d');
    if (!lctx) return;
    lctx.clearRect(0, 0, lc.width, lc.height);
    poolRef.current?.markSynced(activeLayer.id, '');
    thumbCacheRef.current?.delete(activeLayer.id);
    refreshLayerThumb(activeLayer.id, lc, true);
    commitDoc({
      ...docRef.current,
      layers: docRef.current.layers.map((l) =>
        l.id === activeLayer.id ? { ...l, assetPath: undefined, assetRev: 0, dataUrl: '' } : l,
      ),
    });
  };

  const transformActiveLayer = (op: 'center' | 'fit' | 'flipH' | 'flipV' | 'rot90') => {
    if (!activeLayer || activeLayer.locked) return;
    const d = docRef.current;
    if (op === 'center') {
      commitDoc({
        ...d,
        layers: d.layers.map((l) =>
          l.id === activeLayer.id
            ? { ...l, x: Math.round((d.width - l.width) / 2), y: Math.round((d.height - l.height) / 2) }
            : l,
        ),
      });
      return;
    }
    if (op === 'fit') {
      const scale = Math.min(d.width / Math.max(1, activeLayer.width), d.height / Math.max(1, activeLayer.height));
      const nw = Math.max(16, Math.round(activeLayer.width * scale));
      const nh = Math.max(16, Math.round(activeLayer.height * scale));
      const src = ensureLayerCanvas(activeLayer);
      const out = document.createElement('canvas');
      out.width = nw;
      out.height = nh;
      const octx = out.getContext('2d');
      if (octx) octx.drawImage(src, 0, 0, nw, nh);
      poolRef.current?.replaceCanvas(activeLayer.id, out, '', true);
      refreshLayerThumb(activeLayer.id, out, true);
      commitDoc({
        ...d,
        layers: d.layers.map((l) =>
          l.id === activeLayer.id
            ? {
                ...l,
                x: Math.round((d.width - nw) / 2),
                y: Math.round((d.height - nh) / 2),
                width: nw,
                height: nh,
                rotation: 0,
                dataUrl: '',
              }
            : l,
        ),
      });
      return;
    }
    const src = ensureLayerCanvas(activeLayer);
    const layerId = activeLayer.id;
    const sw = src.width;
    const sh = src.height;

    // On large layers in Tauri desktop, run geometric transforms via multi-core Rust + AVX2 ASM (zero-freeze loopback bridge!)
    if (sw * sh >= 512 * 512 && workerClientRef.current) {
      const img = readCanvasPixelsWithoutDemotion(src);
      if (img) {
        const beforeUrl = activeLayer.dataUrl;
        void Promise.all([
          canvasToBlobAsync(src),
          workerClientRef.current.transformRgbaNative(img.data, sw, sh, op),
        ]).then(async ([beforeBlob, res]) => {
          if (!mountedRef.current) return;
          if (res) {
            const out = document.createElement('canvas');
            out.width = res.width;
            out.height = res.height;
            const octx = out.getContext('2d');
            if (octx) {
              octx.putImageData(new ImageData(new Uint8ClampedArray(res.data), res.width, res.height), 0, 0);
            }
            poolRef.current?.replaceCanvas(layerId, out, '', true);
            refreshLayerThumb(layerId, out, true);
            scheduleComposite();
            await commitLayerFullAsync(layerId, sw, sh, beforeUrl, beforeBlob);
            return;
          }
          // Fallback to Canvas when running in web mode
          const out = document.createElement('canvas');
          out.width = op === 'rot90' ? sh : sw;
          out.height = op === 'rot90' ? sw : sh;
          const octx = out.getContext('2d');
          if (!octx) {
            releaseCanvas(out);
            return;
          }
          octx.save();
          if (op === 'flipH') {
            octx.translate(out.width, 0);
            octx.scale(-1, 1);
            octx.drawImage(src, 0, 0);
          } else if (op === 'flipV') {
            octx.translate(0, out.height);
            octx.scale(1, -1);
            octx.drawImage(src, 0, 0);
          } else if (op === 'rot90') {
            octx.translate(out.width / 2, out.height / 2);
            octx.rotate(Math.PI / 2);
            octx.drawImage(src, -sw / 2, -sh / 2);
          }
          octx.restore();
          poolRef.current?.replaceCanvas(layerId, out, '', true);
          refreshLayerThumb(layerId, out, true);
          scheduleComposite();
          await commitLayerFullAsync(layerId, sw, sh, beforeUrl, beforeBlob);
        });
        return;
      }
    }

    const out = document.createElement('canvas');
    out.width = op === 'rot90' ? src.height : src.width;
    out.height = op === 'rot90' ? src.width : src.height;
    const octx = out.getContext('2d');
    if (!octx) {
      releaseCanvas(out);
      return;
    }
    octx.save();
    if (op === 'flipH') {
      octx.translate(out.width, 0);
      octx.scale(-1, 1);
      octx.drawImage(src, 0, 0);
    } else if (op === 'flipV') {
      octx.translate(0, out.height);
      octx.scale(1, -1);
      octx.drawImage(src, 0, 0);
    } else if (op === 'rot90') {
      octx.translate(out.width / 2, out.height / 2);
      octx.rotate(Math.PI / 2);
      octx.drawImage(src, -src.width / 2, -src.height / 2);
    }
    octx.restore();
    poolRef.current?.replaceCanvas(activeLayer.id, out, '', true);
    refreshLayerThumb(activeLayer.id, out, true);
    commitDoc({
      ...d,
      layers: d.layers.map((l) =>
        l.id === activeLayer.id ? { ...l, width: out.width, height: out.height, dataUrl: '' } : l,
      ),
    });
  };

  // Filters & Color Adjustments modal lifecycle (preview on 340px thumb; full layer runs off-main-thread!)
  const openFiltersModal = () => {
    if (!activeLayer || activeLayer.locked) {
      showToast(t(lang, 'Активный слой заблокирован'));
      return;
    }
    const src = ensureLayerCanvas(activeLayer);
    const maxSide = 340;
    const scale = Math.min(1, maxSide / Math.max(src.width, src.height, 1));
    const tw = Math.max(16, Math.round(src.width * scale));
    const th = Math.max(16, Math.round(src.height * scale));
    releaseCanvas(filterSourceThumbRef.current);
    const thumb = document.createElement('canvas');
    thumb.width = tw;
    thumb.height = th;
    const tctx = thumb.getContext('2d');
    if (tctx) tctx.drawImage(src, 0, 0, tw, th);
    filterSourceThumbRef.current = thumb;
    setFilterParams(DEFAULT_ARTBOARD_FILTERS);
    setFilterPreviewUrl(thumb.toDataURL('image/png'));
    setFiltersModalOpen(true);
  };

  useEffect(() => {
    if (!filtersModalOpen || !filterSourceThumbRef.current) return;
    const handle = window.requestAnimationFrame(() => {
      const thumb = filterSourceThumbRef.current;
      if (!thumb) return;
      const filtered = applyFiltersToCanvas(thumb, filterParams);
      setFilterPreviewUrl(filtered.toDataURL('image/png'));
      releaseCanvas(filtered);
    });
    return () => window.cancelAnimationFrame(handle);
  }, [filtersModalOpen, filterParams]);

  const applyFiltersToActiveLayer = async () => {
    if (!activeLayer || activeLayer.locked || workerBusy) return;
    if (!hasActiveFilters(filterParams)) {
      setFiltersModalOpen(false);
      return;
    }
    const layerId = activeLayer.id;
    const beforeUrl = activeLayer.dataUrl;
    const src = ensureLayerCanvas(activeLayer);
    const beforeW = src.width;
    const beforeH = src.height;
    setWorkerBusy(true);
    setFiltersModalOpen(false);
    try {
      const [beforeBlob, filtered] = await Promise.all([
        canvasToBlobAsync(src),
        applyFiltersToCanvasAsync(
          src,
          filterParams,
          (buf, w, h, p) => workerClientRef.current!.applyPixelFilters(buf, w, h, p),
          (buf, w, h, p) => workerClientRef.current!.applyFullFiltersNative(buf, w, h, p),
        ),
      ]);
      if (!mountedRef.current) {
        releaseCanvas(filtered);
        return;
      }
      poolRef.current?.replaceCanvas(layerId, filtered, '', true);
      scheduleComposite();
      await commitLayerFullAsync(layerId, beforeW, beforeH, beforeUrl, beforeBlob);
      showToast(t(lang, 'Фильтры применены к слою'));
    } finally {
      if (mountedRef.current) setWorkerBusy(false);
    }
  };

  // Canvas Resize / Rescale modal lifecycle
  const openResizeModal = () => {
    setResizeW(docRef.current.width);
    setResizeH(docRef.current.height);
    setResizeKeepAspect(true);
    setResizeMode('rescale');
    setResizeModalOpen(true);
  };

  const applyCanvasResize = () => {
    const d = docRef.current;
    const targetW = clampArtboardDimension(resizeW, d.width);
    const targetH = clampArtboardDimension(resizeH, d.height);
    if (targetW === d.width && targetH === d.height) {
      setResizeModalOpen(false);
      return;
    }

    if (resizeMode === 'bounds') {
      const offX = Math.round((targetW - d.width) / 2);
      const offY = Math.round((targetH - d.height) / 2);
      commitDoc({
        ...d,
        width: targetW,
        height: targetH,
        layers: d.layers.map((l) => ({
          ...l,
          x: l.x + offX,
          y: l.y + offY,
        })),
      });
    } else {
      const sx = targetW / Math.max(1, d.width);
      const sy = targetH / Math.max(1, d.height);
      const nextLayers = d.layers.map((layer) => {
        const nw = clampArtboardDimension(Math.round(layer.width * sx), targetW);
        const nh = clampArtboardDimension(Math.round(layer.height * sy), targetH);
        const src = ensureLayerCanvas(layer);
        const out = document.createElement('canvas');
        out.width = nw;
        out.height = nh;
        const octx = out.getContext('2d');
        if (octx) {
          octx.imageSmoothingEnabled = true;
          octx.imageSmoothingQuality = 'high';
          octx.drawImage(src, 0, 0, nw, nh);
        }
        const hadPixels = layerHasPixelSource(layer) || Boolean(poolRef.current?.isDirty(layer.id));
        poolRef.current?.replaceCanvas(layer.id, out, '', hadPixels);
        refreshLayerThumb(layer.id, out, true);
        return {
          ...layer,
          x: Math.round(layer.x * sx),
          y: Math.round(layer.y * sy),
          width: nw,
          height: nh,
          dataUrl: '',
        };
      });
      commitDoc({
        ...d,
        width: targetW,
        height: targetH,
        layers: nextLayers,
      });
    }
    if (/^\d+\s*[×x]\s*\d+\s*px$/i.test((node.synopsis || '').trim())) {
      updateNode(node.id, { synopsis: `${targetW} × ${targetH} px` });
    }
    setSelectionRect(null);
    setResizeModalOpen(false);
    requestAnimationFrame(() => fitViewport(targetW, targetH));
    showToast(`${t(lang, 'Размер холста')}: ${targetW} × ${targetH} px`);
  };

  // Render flat export asynchronously (background encoder + immediate VRAM release!)
  const renderExportDataUrlAsync = useCallback(
    async (fmt: ArtboardExportFormat, qualityPct: number, scale = 1, matte = '#ffffff') => {
      const d = docRef.current;
      const pool = poolRef.current;
      const outW = Math.max(16, Math.round(d.width * scale));
      const outH = Math.max(16, Math.round(d.height * scale));
      const out = document.createElement('canvas');
      out.width = outW;
      out.height = outH;
      const octx = out.getContext('2d');
      if (!octx) {
        releaseCanvas(out);
        return { dataUrl: '', bytes: 0, w: outW, h: outH };
      }

      try {
        const bgFill = resolveArtboardBgFill(d.bgMode, d.bgColor);
        if (bgFill) {
          octx.fillStyle = bgFill;
          octx.fillRect(0, 0, outW, outH);
        } else if (fmt === 'jpeg') {
          octx.fillStyle = matte || '#ffffff';
          octx.fillRect(0, 0, outW, outH);
        }

        octx.save();
        octx.scale(scale, scale);
        for (const layer of d.layers) {
          if (!layer.visible) continue;
          const lc = pool?.get(layer.id);
          if (lc) {
            drawLayerTransformed(octx, lc, layer);
          } else if (layerHasPixelSource(layer)) {
            try {
              const tmp = document.createElement('canvas');
              tmp.width = layer.width;
              tmp.height = layer.height;
              const tctx = tmp.getContext('2d');
              if (tctx) {
                const ok = await drawLayerSourceToCanvas(tctx, layer.width, layer.height, projectIdRef.current, layer);
                if (ok) drawLayerTransformed(octx, tmp, layer);
              }
              releaseCanvas(tmp);
            } catch {
              // ignore broken image
            }
          }
        }
        octx.restore();

        const mime = exportMimeForFormat(fmt);
        const q = clampArtboardQuality(qualityPct) / 100;
        const { dataUrl, blob } = await encodeCanvasAsync(out, mime, fmt === 'png' ? undefined : q);
        return { dataUrl, bytes: blob.size || estimateDataUrlBytes(dataUrl), w: outW, h: outH };
      } finally {
        releaseCanvas(out);
      }
    },
    [],
  );

  useEffect(() => {
    if (!exportModalOpen) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void renderExportDataUrlAsync(exportFormat, exportQuality, exportScale, exportMatte).then((res) => {
        if (!cancelled) setExportPreview(res);
      });
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [exportModalOpen, exportFormat, exportQuality, exportScale, exportMatte, renderExportDataUrlAsync, doc]);

  const performDiskExport = async (fmt: ArtboardExportFormat, qualityPct: number, scale = 1, matte = '#ffffff') => {
    setExportBusy(true);
    try {
      const res = await renderExportDataUrlAsync(fmt, qualityPct, scale, matte);
      if (!res.dataUrl) return;
      const stem = (displayTitle(node, lang) || 'artboard').replace(/[<>:"/\\|?*]+/g, '_').trim() || 'artboard';
      const defaultName = `${stem}.${exportExtForFormat(fmt)}`;

      try {
        const dest = await invoke<string | null>('pick_save_path', { defaultName });
        if (!dest) return;
        await invoke('write_binary_file', { path: dest, base64Data: res.dataUrl });
        showToast(`${t(lang, 'Экспортировано')}: ${defaultName}`);
      } catch {
        const a = document.createElement('a');
        a.href = res.dataUrl;
        a.download = defaultName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        showToast(`${t(lang, 'Экспортировано')}: ${defaultName}`);
      }
    } catch (err) {
      void showAlert(String(err));
    } finally {
      setExportBusy(false);
    }
  };

  const performSaveToProject = async (fmt: ArtboardExportFormat, qualityPct: number, scale = 1, matte = '#ffffff') => {
    setExportBusy(true);
    try {
      const res = await renderExportDataUrlAsync(fmt, qualityPct, scale, matte);
      if (!res.dataUrl) return;
      const stem = (displayTitle(node, lang) || 'artboard').replace(/[<>:"/\\|?*]+/g, '_').trim() || 'artboard';
      const fileName = `${stem}.${exportExtForFormat(fmt)}`;
      const blob = dataUrlToBlob(res.dataUrl);
      const file = new File([blob], fileName, { type: exportMimeForFormat(fmt) });
      const findParent = (list: Node[], parentId: string | null): string | null => {
        for (const n of list) {
          if (n.id === node.id) return parentId;
          if (n.children.length) {
            const hit = findParent(n.children, n.id);
            if (hit !== undefined && hit !== null) return hit;
          }
        }
        return null;
      };
      const parentId = currentProject ? findParent(currentProject.binder, null) : null;
      const count = await importFilesToBinder(parentId, [file]);
      if (count > 0) {
        showToast(`${t(lang, 'Сохранено в проект')}: ${fileName}`);
        setExportModalOpen(false);
      }
    } finally {
      setExportBusy(false);
    }
  };

  const openExportAsModal = () => {
    setExportFormat(doc.exportFormat);
    setExportQuality(doc.exportQuality);
    setExportScale(1);
    setExportRememberDefault(false);
    setExportModalOpen(true);
  };

  const toolButtons: Array<{ id: ArtboardTool; icon: typeof Move; label: string; key: string }> = [
    { id: 'move', icon: Move, label: 'Перемещение и трансформация', key: 'V' },
    { id: 'hand', icon: Hand, label: 'Рука (панорамирование холста)', key: 'H' },
    { id: 'zoom', icon: Search, label: 'Лупа (масштаб)', key: 'Z' },
    { id: 'marquee', icon: BoxSelect, label: 'Выделение области', key: 'M' },
    { id: 'brush', icon: Paintbrush, label: 'Кисть', key: 'B' },
    { id: 'eraser', icon: Eraser, label: 'Ластик', key: 'E' },
    { id: 'fill', icon: PaintBucket, label: 'Заливка', key: 'G' },
    { id: 'gradient', icon: Contrast, label: 'Градиент', key: 'L' },
    { id: 'shape', icon: Shapes, label: 'Фигуры', key: 'U' },
    { id: 'text', icon: TypeIcon, label: 'Текст', key: 'T' },
    { id: 'eyedropper', icon: Pipette, label: 'Пипетка', key: 'I' },
    { id: 'crop', icon: Crop, label: 'Обрезка', key: 'C' },
  ];

  const startTransformHandle = (handle: TransformHandle) => (e: React.PointerEvent) => {
    e.stopPropagation();
    if (!activeLayer || activeLayer.locked) return;
    const pt = clientToCanvas(e.clientX, e.clientY);
    pointerStateRef.current = {
      kind: 'transform',
      handle,
      layerId: activeLayer.id,
      sx: pt.x,
      sy: pt.y,
      orig: { x: activeLayer.x, y: activeLayer.y, w: activeLayer.width, h: activeLayer.height },
      snapshot: docRef.current,
    };
  };

  const startCropHandle = (handle: CropHandle) => (e: React.PointerEvent) => {
    e.stopPropagation();
    if (!cropRect) return;
    const pt = clientToCanvas(e.clientX, e.clientY);
    pointerStateRef.current = {
      kind: 'crop',
      handle,
      sx: pt.x,
      sy: pt.y,
      orig: { ...cropRect },
    };
  };

  const gridCellPx = Math.max(16, Math.round(doc.width / 16));
  const stageBgFill = resolveArtboardBgFill(doc.bgMode, doc.bgColor);
  const stageBgStyle: React.CSSProperties = stageBgFill
    ? { backgroundColor: stageBgFill }
    : {
        backgroundColor: '#e4e4e7',
        backgroundImage:
          'linear-gradient(45deg, #c4c4cc 25%, transparent 25%), linear-gradient(-45deg, #c4c4cc 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #c4c4cc 75%), linear-gradient(-45deg, transparent 75%, #c4c4cc 75%)',
        backgroundSize: '16px 16px',
        backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
      };
  const activeCssBlend = toCssMixBlendMode(activeLayer?.blendMode);

  const getThumbRef = useCallback(
    (layerId: string) => {
      let cb = thumbRefCallbacksRef.current.get(layerId);
      if (!cb) {
        cb = (el: HTMLCanvasElement | null) => {
          if (el) {
            thumbCanvasRefs.current.set(layerId, el);
            const lc = poolRef.current?.get(layerId);
            if (lc && lc.width > 0 && lc.height > 0) {
              refreshLayerThumb(layerId, lc, true);
            }
          } else {
            thumbCanvasRefs.current.delete(layerId);
          }
        };
        thumbRefCallbacksRef.current.set(layerId, cb);
      }
      return cb;
    },
    [refreshLayerThumb],
  );

  return (
    <div
      data-artboard-root="true"
      className="h-full flex flex-col bg-paper-surface dark:bg-[#141413] text-ink dark:text-zinc-100 select-none overflow-hidden"
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer.types).includes('Files')) {
          e.preventDefault();
          setDragDropActive(true);
        }
      }}
      onDragLeave={() => setDragDropActive(false)}
      onDrop={(e) => {
        setDragDropActive(false);
        const files = e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
        const imgFile = files.find((f) => f.type.startsWith('image/'));
        if (imgFile) {
          e.preventDefault();
          void insertImageFile(imgFile);
        }
      }}
    >
      {/* Top Studio Header Bar */}
      <div className="px-2.5 py-1.5 border-b border-border-light dark:border-white/10 bg-paper/95 dark:bg-[#1c1b1a]/95 flex items-center justify-between gap-1.5 flex-wrap shrink-0 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-accent dark:text-amber-400 shrink-0" />
          <span className="text-xs font-bold truncate max-w-[160px]" title={displayTitle(node, lang)}>
            {displayTitle(node, lang)}
          </span>
          <button
            type="button"
            onClick={openResizeModal}
            title={t(lang, 'Изменить размер холста')}
            className="px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 hover:bg-accent/15 hover:text-accent text-[10px] font-mono tabular-nums text-ink-secondary dark:text-zinc-300 shrink-0 transition-colors"
          >
            {doc.width} × {doc.height} px
          </button>
        </div>

        {/* Studio Actions: History + Filters + Resize + Grid + Insert Photo + Zoom + Export */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="flex items-center gap-0.5 bg-paper-surface dark:bg-white/5 p-0.5 rounded-lg border border-border-light dark:border-white/10">
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              title={`${t(lang, 'Отменить')} (Ctrl+Z)`}
              className="p-1.5 rounded-md hover:bg-paper-elevated dark:hover:bg-white/10 disabled:opacity-35"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              title={`${t(lang, 'Повторить')} (Ctrl+Shift+Z)`}
              className="p-1.5 rounded-md hover:bg-paper-elevated dark:hover:bg-white/10 disabled:opacity-35"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={openFiltersModal}
            className="px-2 py-1.5 rounded-lg border border-border-light dark:border-white/15 bg-paper-surface dark:bg-white/5 hover:border-accent/60 text-xs font-medium flex items-center gap-1.5 transition-colors"
            title={t(lang, 'Фильтры и цветокоррекция активного слоя')}
          >
            <Wand2 className="w-3.5 h-3.5 text-accent dark:text-amber-400" />
            <span className="hidden lg:inline">{t(lang, 'Фильтры и цвет')}</span>
          </button>

          <button
            type="button"
            onClick={openResizeModal}
            className="px-2 py-1.5 rounded-lg border border-border-light dark:border-white/15 bg-paper-surface dark:bg-white/5 hover:border-accent/60 text-xs font-medium flex items-center gap-1.5 transition-colors"
            title={t(lang, 'Размер холста и масштабирование')}
          >
            <Scaling className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{t(lang, 'Размер холста')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`p-1.5 rounded-lg border transition-colors ${
              showGrid
                ? 'border-accent bg-accent/15 text-accent dark:border-amber-500 dark:text-amber-400'
                : 'border-border-light dark:border-white/15 bg-paper-surface dark:bg-white/5 hover:border-accent/60'
            }`}
            title={t(lang, 'Сетка направляющих')}
          >
            <Grid3x3 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-artboard-mirror-btn="true"
            onClick={() => setFlippedH((v) => !v)}
            className={`p-1.5 rounded-lg border transition-colors ${
              flippedH
                ? 'border-accent bg-accent/15 text-accent dark:border-amber-500 dark:text-amber-400'
                : 'border-border-light dark:border-white/15 bg-paper-surface dark:bg-white/5 hover:border-accent/60'
            }`}
            title={`${t(lang, 'Зеркальный просмотр холста')} (H)`}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-2 py-1.5 rounded-lg border border-border-light dark:border-white/15 bg-paper-surface dark:bg-white/5 hover:border-accent/60 text-xs font-medium flex items-center gap-1.5 transition-colors"
            title={t(lang, 'Вставить изображение (или Ctrl+V / перетащите файл)')}
          >
            <ImagePlus className="w-3.5 h-3.5 text-accent dark:text-amber-400" />
            <span className="hidden md:inline">{t(lang, 'Вставить фото')}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void insertImageFile(f);
              e.target.value = '';
            }}
          />

          <div className="relative">
            <button
              type="button"
              onClick={() => setStampsOpen((v) => !v)}
              className={`px-2 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                stampsOpen
                  ? 'border-accent bg-accent/15 text-accent dark:text-amber-300'
                  : 'border-border-light dark:border-white/15 bg-paper-surface dark:bg-white/5 hover:border-accent/60'
              }`}
              title={t(lang, 'Векторные штампы карт и книжные орнаменты')}
            >
              <Sparkles className="w-3.5 h-3.5 text-accent dark:text-amber-400" />
              <span className="hidden lg:inline">{t(lang, 'Штампы')}</span>
            </button>
            {stampsOpen && (
              <div className="keth-popover absolute right-0 top-10 z-50 w-80 p-3 rounded-xl border border-border-light dark:border-white/15 bg-paper dark:bg-zinc-900 shadow-2xl space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 bg-paper-elevated dark:bg-white/5 p-0.5 rounded-lg text-[11px]">
                    <button
                      type="button"
                      onClick={() => setStampCategory('map')}
                      className={`px-2 py-1 rounded-md font-medium ${stampCategory === 'map' ? 'bg-accent text-white' : 'text-ink-secondary'}`}
                    >
                      {t(lang, 'Карта мира')} ({MAP_STAMPS.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setStampCategory('ornament')}
                      className={`px-2 py-1 rounded-md font-medium ${stampCategory === 'ornament' ? 'bg-accent text-white' : 'text-ink-secondary'}`}
                    >
                      {t(lang, 'Орнаменты')} ({BOOK_ORNAMENTS.length})
                    </button>
                  </div>
                  <button type="button" aria-label={t(lang, 'Закрыть')} onClick={() => setStampsOpen(false)} className="p-1 rounded hover:bg-paper-elevated dark:hover:bg-white/10">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className={`grid gap-1.5 max-h-64 overflow-y-auto custom-scrollbar pr-0.5 ${stampCategory === 'map' ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  {(stampCategory === 'map' ? MAP_STAMPS : BOOK_ORNAMENTS).map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => void insertVectorStamp(asset)}
                      className="p-2 rounded-lg border border-border-light/80 dark:border-white/10 hover:border-accent bg-paper-surface dark:bg-white/5 flex flex-col items-center gap-1 text-center transition-colors"
                      title={t(lang, asset.label)}
                    >
                      <svg
                        viewBox={asset.viewBox}
                        className={stampCategory === 'map' ? 'w-10 h-10' : 'w-28 h-6'}
                        style={{ color }}
                        aria-hidden="true"
                        dangerouslySetInnerHTML={{ __html: asset.svgInner }}
                      />
                      <span className="text-[10px] text-ink-secondary dark:text-zinc-300 truncate w-full">{t(lang, asset.label)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Zoom */}
          <div className="relative flex items-center gap-0.5 bg-paper-surface dark:bg-white/5 p-0.5 rounded-lg border border-border-light dark:border-white/10">
            <button
              type="button"
              onClick={() => zoomAtViewportOffset(zoomRef.current / 1.25, 0, 0)}
              className="p-1.5 rounded-md hover:bg-paper-elevated dark:hover:bg-white/10"
              title={`${t(lang, 'Отдалить')} (-)`}
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoomMenuOpen((v) => !v)}
              className="px-1.5 text-[11px] font-mono tabular-nums hover:text-accent min-w-[44px]"
              title={t(lang, 'Выбрать масштаб')}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => zoomAtViewportOffset(zoomRef.current * 1.25, 0, 0)}
              className="p-1.5 rounded-md hover:bg-paper-elevated dark:hover:bg-white/10"
              title={`${t(lang, 'Приблизить')} (+)`}
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => fitViewport()}
              className="p-1.5 rounded-md hover:bg-paper-elevated dark:hover:bg-white/10"
              title={`${t(lang, 'По размеру окна')} (Ctrl+0)`}
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            {zoomMenuOpen && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="keth-popover absolute right-0 top-9 z-50 w-36 p-1 rounded-xl border border-border-light dark:border-white/15 bg-paper dark:bg-zinc-900 shadow-2xl text-xs"
              >
                {[0.25, 0.5, 1, 2, 4, 8, 16, 32].map((zv) => (
                  <button
                    key={zv}
                    type="button"
                    onClick={() => {
                      zoomAtViewportOffset(zv, 0, 0);
                      setZoomMenuOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1 rounded-lg font-mono flex items-center justify-between hover:bg-accent/12 hover:text-accent ${
                      Math.abs(zoom - zv) < 0.02 ? 'bg-accent/15 text-accent font-semibold' : ''
                    }`}
                  >
                    <span>{Math.round(zv * 100)}%</span>
                    {zv === 1 && <span className="text-[10px] opacity-60">1:1</span>}
                  </button>
                ))}
                <div className="my-1 h-px bg-border-light dark:bg-white/10" />
                <button
                  type="button"
                  onClick={() => {
                    fitViewport();
                    setZoomMenuOpen(false);
                  }}
                  className="w-full text-left px-2.5 py-1 rounded-lg hover:bg-accent/12 hover:text-accent"
                >
                  {t(lang, 'По размеру окна')}
                </button>
              </div>
            )}
          </div>

          {/* Quick Export */}
          <button
            type="button"
            disabled={exportBusy}
            onClick={() => void performDiskExport(doc.exportFormat, doc.exportQuality, 1)}
            className="px-2.5 py-1.5 rounded-lg bg-accent text-white dark:bg-amber-500 dark:text-zinc-950 hover:opacity-90 text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-opacity disabled:opacity-50"
            title={t(lang, 'Мгновенный экспорт с базовыми настройками холста')}
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {t(lang, 'Быстрый экспорт')} ({doc.exportFormat.toUpperCase()}
              {doc.exportFormat !== 'png' ? ` · ${doc.exportQuality}%` : ''})
            </span>
          </button>

          {/* Export As... */}
          <button
            type="button"
            onClick={openExportAsModal}
            className="px-2.5 py-1.5 rounded-lg border border-border-light dark:border-white/15 bg-paper-surface dark:bg-white/5 hover:border-accent/60 text-xs font-medium flex items-center gap-1.5 transition-colors"
            title={t(lang, 'Выбрать расширение, качество и масштаб при экспорте')}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{t(lang, 'Экспорт как...')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLayersPanel((v) => !v)}
            className="p-1.5 rounded-lg hover:bg-paper-elevated dark:hover:bg-white/10 text-ink-secondary dark:text-zinc-300"
            title={t(lang, 'Панель слоёв')}
          >
            {showLayersPanel ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Contextual Tool Properties Sub-Bar */}
      <div className="px-2.5 py-1 border-b border-border-light dark:border-white/10 bg-paper-surface/90 dark:bg-[#191817] flex items-center gap-2 flex-wrap text-xs shrink-0 z-10">
        {tool === 'brush' && (
          <>
            <div className="flex items-center gap-0.5 bg-black/5 dark:bg-white/5 p-0.5 rounded-lg flex-wrap">
              {BRUSH_PRESETS.map((bp) => (
                <button
                  key={bp.id}
                  type="button"
                  onClick={() => setBrushPreset(bp.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    brushPreset === bp.id
                      ? 'bg-accent text-white dark:bg-amber-500 dark:text-zinc-950 shadow-sm'
                      : 'text-ink-secondary dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  {t(lang, bp.label)}
                </button>
              ))}
            </div>
            {brushPreset === 'soft' && (
              <label className="flex items-center gap-1.5">
                <span className="text-[11px] text-ink-tertiary dark:text-zinc-400">{t(lang, 'Жёсткость')}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={brushHardness}
                  onChange={(e) => setBrushHardness(Number(e.target.value))}
                  className="w-16 accent-amber-500"
                />
                <span className="text-[10px] font-mono tabular-nums w-7">{brushHardness}%</span>
              </label>
            )}
            <label className="flex items-center gap-1.5">
              <span className="text-[11px] text-ink-tertiary dark:text-zinc-400">{t(lang, 'Сглаживание')}</span>
              <input
                type="range"
                min={0}
                max={90}
                value={brushSmoothing}
                onChange={(e) => setBrushSmoothing(Number(e.target.value))}
                className="w-16 accent-amber-500"
              />
              <span className="text-[10px] font-mono tabular-nums w-7">{brushSmoothing}%</span>
            </label>
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-ink-tertiary dark:text-zinc-400">{t(lang, 'Симметрия')}</span>
              <select
                value={symmetryMode}
                onChange={(e) => setSymmetryMode(e.target.value as SymmetryMode)}
                className="input text-[11px] py-0.5 px-1.5"
              >
                {SYMMETRY_MODES.map((sm) => (
                  <option key={sm.id} value={sm.id}>
                    {t(lang, sm.label)}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        {tool === 'marquee' && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {selectionRect ? (
              <>
                <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 font-mono text-[11px] tabular-nums">
                  {selectionRect.width} × {selectionRect.height} px
                </span>
                <button
                  type="button"
                  onClick={() => copySelection(false)}
                  className="px-2 py-1 rounded-md border border-border-light dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 text-[11px] flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" /> {t(lang, 'Копировать')}
                </button>
                <button
                  type="button"
                  onClick={() => copySelection(true)}
                  className="px-2 py-1 rounded-md border border-border-light dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 text-[11px] flex items-center gap-1"
                >
                  <Scissors className="w-3 h-3" /> {t(lang, 'Вырезать')}
                </button>
                <button
                  type="button"
                  onClick={fillSelectionPixels}
                  className="px-2 py-1 rounded-md border border-border-light dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 text-[11px] flex items-center gap-1"
                >
                  <PaintBucket className="w-3 h-3" /> {t(lang, 'Залить')}
                </button>
                <button
                  type="button"
                  onClick={clearSelectionPixels}
                  className="px-2 py-1 rounded-md border border-border-light dark:border-white/15 hover:bg-rose-500/15 hover:text-rose-500 text-[11px] flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" /> {t(lang, 'Очистить')}
                </button>
                <button
                  type="button"
                  onClick={() => applyCrop('canvas', selectionRect)}
                  className="px-2 py-1 rounded-md border border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 text-[11px] flex items-center gap-1"
                >
                  <Crop className="w-3 h-3" /> {t(lang, 'Обрезать холст')}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectionRect(null)}
                  className="px-2 py-1 rounded-md border border-border-light dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 text-[11px]"
                >
                  {t(lang, 'Снять')}
                </button>
              </>
            ) : (
              <span className="text-[11px] text-ink-tertiary dark:text-zinc-400">
                {t(lang, 'Выделите прямоугольную область на холсте (Ctrl+A — всё, Ctrl+D — снять)')}
              </span>
            )}
            {hasSelectionClip && (
              <button
                type="button"
                onClick={pasteSelectionClip}
                className="px-2 py-1 rounded-md border border-accent/50 bg-accent/10 text-accent dark:text-amber-400 text-[11px] flex items-center gap-1"
              >
                <ClipboardPaste className="w-3 h-3" /> {t(lang, 'Вставить')}
              </button>
            )}
          </div>
        )}

        {tool === 'gradient' && (
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-0.5 bg-black/5 dark:bg-white/5 p-0.5 rounded-lg">
              {(
                [
                  { id: 'linear', label: 'Линейный' },
                  { id: 'radial', label: 'Радиальный' },
                ] as const
              ).map((gm) => (
                <button
                  key={gm.id}
                  type="button"
                  onClick={() => setGradientMode(gm.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium ${
                    gradientMode === gm.id
                      ? 'bg-accent text-white dark:bg-amber-500 dark:text-zinc-950'
                      : 'text-ink-secondary dark:text-zinc-300'
                  }`}
                >
                  {t(lang, gm.label)}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
              <input
                type="checkbox"
                checked={gradientToTransparent}
                onChange={(e) => setGradientToTransparent(e.target.checked)}
                className="accent-amber-500"
              />
              <span>{t(lang, 'В прозрачность')}</span>
            </label>
          </div>
        )}

        {tool === 'shape' && (
          <>
            <div className="flex items-center gap-0.5 bg-black/5 dark:bg-white/5 p-0.5 rounded-lg">
              {(
                [
                  { id: 'rect', icon: Square, label: 'Прямоугольник' },
                  { id: 'roundrect', icon: RectangleHorizontal, label: 'Скруглённый' },
                  { id: 'ellipse', icon: Circle, label: 'Эллипс' },
                  { id: 'triangle', icon: Triangle, label: 'Треугольник' },
                  { id: 'star', icon: Star, label: 'Звезда' },
                  { id: 'line', icon: Minus, label: 'Линия' },
                  { id: 'arrow', icon: ArrowUpRight, label: 'Стрелка' },
                ] as const
              ).map((sh) => {
                const Icon = sh.icon;
                return (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => setShapeKind(sh.id)}
                    title={t(lang, sh.label)}
                    className={`p-1.5 rounded-md transition-colors ${
                      shapeKind === sh.id
                        ? 'bg-accent text-white dark:bg-amber-500 dark:text-zinc-950'
                        : 'text-ink-secondary dark:text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>
            {shapeKind !== 'line' && shapeKind !== 'arrow' && (
              <div className="flex items-center gap-0.5 bg-black/5 dark:bg-white/5 p-0.5 rounded-lg">
                {(
                  [
                    { id: 'stroke', label: 'Контур' },
                    { id: 'fill', label: 'Заливка' },
                    { id: 'both', label: 'Оба' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setShapeFillMode(m.id)}
                    className={`px-2 py-0.5 rounded text-[11px] ${
                      shapeFillMode === m.id
                        ? 'bg-accent text-white dark:bg-amber-500 dark:text-zinc-950 font-semibold'
                        : 'text-ink-secondary dark:text-zinc-300'
                    }`}
                  >
                    {t(lang, m.label)}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {(tool === 'brush' || tool === 'eraser' || tool === 'shape') && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-ink-tertiary dark:text-zinc-400">{t(lang, 'Размер')}</span>
            <input
              type="range"
              min={1}
              max={180}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-20 accent-amber-500"
            />
            <div className="flex items-center gap-0.5">
              <input
                type="number"
                data-artboard-size-input="true"
                min={1}
                max={180}
                value={brushSize}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) setBrushSize(Math.max(1, Math.min(180, Math.round(v))));
                }}
                aria-label={t(lang, 'Размер кисти (px)')}
                className="w-11 px-1 py-0.5 rounded border border-border-light dark:border-white/15 bg-paper dark:bg-white/5 text-[10px] font-mono tabular-nums text-center outline-none focus:border-accent"
              />
              <span className="text-[10px] text-ink-tertiary dark:text-zinc-400 font-mono">px</span>
            </div>
            <div className="hidden xl:flex items-center gap-0.5 bg-black/5 dark:bg-white/5 p-0.5 rounded-md">
              {QUICK_BRUSH_SIZES.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setBrushSize(sz)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums transition-colors ${
                    brushSize === sz
                      ? 'bg-accent text-white dark:bg-amber-500 dark:text-zinc-950 font-semibold'
                      : 'text-ink-secondary dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                  title={`${sz}px`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>
        )}

        {(tool === 'brush' || tool === 'eraser' || tool === 'shape' || tool === 'fill' || tool === 'gradient' || tool === 'text') && (
          <label className="flex items-center gap-1.5">
            <span className="text-[11px] text-ink-tertiary dark:text-zinc-400">{t(lang, 'Непрозрачность')}</span>
            <input
              type="range"
              min={5}
              max={100}
              value={brushOpacity}
              onChange={(e) => setBrushOpacity(Number(e.target.value))}
              className="w-16 accent-amber-500"
            />
            <span className="text-[10px] font-mono tabular-nums w-7">{brushOpacity}%</span>
          </label>
        )}

        {tool === 'fill' && (
          <label className="flex items-center gap-1.5">
            <span className="text-[11px] text-ink-tertiary dark:text-zinc-400">{t(lang, 'Допуск')}</span>
            <input
              type="range"
              min={0}
              max={120}
              value={fillTolerance}
              onChange={(e) => setFillTolerance(Number(e.target.value))}
              className="w-20 accent-amber-500"
            />
            <span className="text-[11px] font-mono tabular-nums w-7">{fillTolerance}</span>
          </label>
        )}

        {tool === 'text' && (
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={textFont}
              onChange={(e) => setTextFont(e.target.value)}
              className="input text-[11px] py-0.5 px-1.5"
            >
              {TEXT_FONTS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5">
              <span className="text-[11px] text-ink-tertiary dark:text-zinc-400">{t(lang, 'Кегль')}</span>
              <input
                type="range"
                min={12}
                max={180}
                value={textSize}
                onChange={(e) => setTextSize(Number(e.target.value))}
                className="w-20 accent-amber-500"
              />
              <span className="text-[11px] font-mono tabular-nums w-9">{textSize}px</span>
            </label>
            <button
              type="button"
              onClick={() => setTextBold((v) => !v)}
              title={t(lang, 'Жирный')}
              className={`p-1 rounded border ${
                textBold
                  ? 'border-accent bg-accent/15 text-accent dark:text-amber-400'
                  : 'border-border-light dark:border-white/15'
              }`}
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTextItalic((v) => !v)}
              title={t(lang, 'Курсив')}
              className={`p-1 rounded border ${
                textItalic
                  ? 'border-accent bg-accent/15 text-accent dark:text-amber-400'
                  : 'border-border-light dark:border-white/15'
              }`}
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <label className="flex items-center gap-1 cursor-pointer text-[11px]">
              <input
                type="checkbox"
                checked={textShadow}
                onChange={(e) => setTextShadow(e.target.checked)}
                className="accent-amber-500"
              />
              <span>{t(lang, 'Тень')}</span>
            </label>
          </div>
        )}

        {(tool === 'hand' || tool === 'zoom') && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-medium text-ink-secondary dark:text-zinc-300">
              {tool === 'hand' ? t(lang, 'Рука (панорамирование холста)') : t(lang, 'Лупа (масштаб)')}
            </span>
            <button
              type="button"
              onClick={() => fitViewport()}
              className="px-2 py-1 rounded-md border border-border-light dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 text-[11px] flex items-center gap-1"
            >
              <Maximize2 className="w-3 h-3" /> {t(lang, 'По размеру окна')}
            </button>
            <button
              type="button"
              onClick={() => {
                zoomRef.current = 1;
                panRef.current = { x: 0, y: 0 };
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="px-2 py-1 rounded-md border border-border-light dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 text-[11px] font-mono"
            >
              100%
            </button>
            {[2, 4, 8].map((zv) => (
              <button
                key={`hz-${zv}`}
                type="button"
                onClick={() => zoomAtViewportOffset(zv, 0, 0)}
                className={`px-1.5 py-1 rounded-md border text-[11px] font-mono ${
                  Math.abs(zoom - zv) < 0.05
                    ? 'border-accent bg-accent/15 text-accent dark:text-amber-300'
                    : 'border-border-light dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                {zv * 100}%
              </button>
            ))}
            <label className="flex items-center gap-1 cursor-pointer text-[11px] ml-1">
              <input
                type="checkbox"
                checked={wheelZoomMode}
                onChange={(e) => setWheelZoomMode(e.target.checked)}
                className="accent-amber-500"
              />
              <span>{t(lang, 'Колесо мыши: масштаб')}</span>
            </label>
            <label className="flex items-center gap-1 cursor-pointer text-[11px]">
              <input
                type="checkbox"
                checked={showPixelGrid}
                onChange={(e) => setShowPixelGrid(e.target.checked)}
                className="accent-amber-500"
              />
              <span>{t(lang, 'Пиксельная сетка при зуме')}</span>
            </label>
          </div>
        )}

        {tool === 'move' && activeLayer && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] text-ink-tertiary dark:text-zinc-400">
              {t(lang, 'Слой')}: <strong className="text-ink dark:text-zinc-100">{activeLayer.name}</strong> ({activeLayer.width}×{activeLayer.height})
            </span>
            <label className="flex items-center gap-1.5 px-1.5 py-0.5 rounded-md bg-black/5 dark:bg-white/5">
              <span className="text-[10px] text-ink-tertiary dark:text-zinc-400">{t(lang, 'Поворот')}</span>
              <input
                type="range"
                min={-180}
                max={180}
                value={activeLayer.rotation || 0}
                onChange={(e) => {
                  const rot = Number(e.target.value);
                  const nextDoc: ArtboardDocument = {
                    ...docRef.current,
                    layers: docRef.current.layers.map((l) =>
                      l.id === activeLayer.id ? { ...l, rotation: rot } : l,
                    ),
                  };
                  docRef.current = nextDoc;
                  setDoc(nextDoc);
                  scheduleComposite();
                  schedulePersist(nextDoc);
                }}
                className="w-20 accent-amber-500"
              />
              <button
                type="button"
                onClick={() => {
                  commitDoc({
                    ...docRef.current,
                    layers: docRef.current.layers.map((l) =>
                      l.id === activeLayer.id ? { ...l, rotation: 0 } : l,
                    ),
                  });
                }}
                title={t(lang, 'Сбросить поворот')}
                className="text-[10px] font-mono tabular-nums w-8 text-right hover:text-accent"
              >
                {activeLayer.rotation || 0}°
              </button>
            </label>
            <button
              type="button"
              onClick={() => transformActiveLayer('center')}
              className="px-2 py-1 rounded-md border border-border-light dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 text-[11px] flex items-center gap-1"
            >
              <AlignCenter className="w-3 h-3" /> {t(lang, 'По центру')}
            </button>
            <button
              type="button"
              onClick={() => transformActiveLayer('fit')}
              className="px-2 py-1 rounded-md border border-border-light dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 text-[11px] flex items-center gap-1"
            >
              <Expand className="w-3 h-3" /> {t(lang, 'По холсту')}
            </button>
            <button
              type="button"
              onClick={() => transformActiveLayer('flipH')}
              title={t(lang, 'Отразить по горизонтали')}
              className="p-1 rounded-md border border-border-light dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => transformActiveLayer('flipV')}
              title={t(lang, 'Отразить по вертикали')}
              className="p-1 rounded-md border border-border-light dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <FlipVertical2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => transformActiveLayer('rot90')}
              title={t(lang, 'Повернуть на 90°')}
              className="p-1 rounded-md border border-border-light dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {tool === 'crop' && cropRect && (
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-0.5 bg-black/5 dark:bg-white/5 p-0.5 rounded-lg">
              {ARTBOARD_CROP_RATIOS.map((cr) => (
                <button
                  key={cr.id}
                  type="button"
                  onClick={() => {
                    setCropRatioId(cr.id);
                    setCropRect((prev) =>
                      prev ? constrainCropRectAspect(prev, cr.ratio, docRef.current.width, docRef.current.height) : prev,
                    );
                  }}
                  className={`px-2 py-0.5 rounded text-[11px] ${
                    cropRatioId === cr.id
                      ? 'bg-accent text-white dark:bg-amber-500 dark:text-zinc-950 font-semibold'
                      : 'text-ink-secondary dark:text-zinc-300'
                  }`}
                >
                  {t(lang, cr.label)}
                </button>
              ))}
            </div>
            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 font-mono text-[11px] font-semibold tabular-nums">
              {cropRect.width} × {cropRect.height} px
            </span>
            <button
              type="button"
              onClick={() => applyCrop('canvas')}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" /> {t(lang, 'Обрезать холст')}
            </button>
            <button
              type="button"
              onClick={() => applyCrop('layer')}
              className="px-2.5 py-1 rounded-lg border border-amber-500/50 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[11px] font-semibold flex items-center gap-1"
            >
              <Crop className="w-3.5 h-3.5" /> {t(lang, 'Обрезать активный слой')}
            </button>
            <button
              type="button"
              onClick={() => setTool('move')}
              className="px-2 py-1 rounded-lg border border-border-light dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 text-[11px] flex items-center gap-1"
            >
              <X className="w-3 h-3" /> {t(lang, 'Отмена')}
            </button>
          </div>
        )}

        {/* Dual FG/BG color picker + Swap (X) + quick swatches */}
        {tool !== 'move' && tool !== 'hand' && tool !== 'zoom' && tool !== 'crop' && tool !== 'eraser' && (
          <div className="flex items-center gap-1.5 ml-auto">
            <div className="flex items-center gap-1">
              <label
                className="w-6 h-6 rounded-md border-2 border-white/90 dark:border-zinc-700 shadow-sm cursor-pointer overflow-hidden shrink-0"
                style={{ backgroundColor: color }}
                title={t(lang, 'Основной цвет')}
              >
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="opacity-0 w-full h-full cursor-pointer"
                />
              </label>
              <button
                type="button"
                onClick={swapColors}
                title={`${t(lang, 'Поменять цвета')} (X)`}
                className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 text-ink-tertiary dark:text-zinc-400"
              >
                <ArrowLeftRight className="w-3 h-3" />
              </button>
              <label
                className="w-5 h-5 rounded-md border border-white/80 dark:border-zinc-700 shadow-sm cursor-pointer overflow-hidden shrink-0"
                style={{ backgroundColor: bgColorSwatch }}
                title={t(lang, 'Второй цвет')}
              >
                <input
                  type="color"
                  value={bgColorSwatch}
                  onChange={(e) => setBgColorSwatch(e.target.value)}
                  className="opacity-0 w-full h-full cursor-pointer"
                />
              </label>
            </div>
            <div className="hidden lg:flex items-center gap-1">
              {recentColors.length > 0 && (
                <>
                  {recentColors.slice(0, 4).map((rc) => (
                    <button
                      key={`rc-${rc}`}
                      type="button"
                      onClick={() => setColor(rc)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setBgColorSwatch(rc);
                      }}
                      title={`${t(lang, 'Недавний цвет')}: ${rc}`}
                      className={`w-3.5 h-3.5 rounded-sm border transition-transform hover:scale-125 ${
                        color.toLowerCase() === rc.toLowerCase()
                          ? 'ring-2 ring-amber-400 border-white'
                          : 'border-black/25 dark:border-white/25'
                      }`}
                      style={{ backgroundColor: rc }}
                    />
                  ))}
                  <span className="w-px h-3.5 bg-border-light dark:bg-white/15 mx-0.5" />
                </>
              )}
              {QUICK_SWATCHES.map((sw) => (
                <button
                  key={sw}
                  type="button"
                  onClick={() => setColor(sw)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setBgColorSwatch(sw);
                  }}
                  className={`w-4 h-4 rounded-full border transition-transform hover:scale-125 ${
                    color.toLowerCase() === sw.toLowerCase()
                      ? 'ring-2 ring-amber-400 border-white'
                      : 'border-black/20 dark:border-white/20'
                  }`}
                  style={{ backgroundColor: sw }}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Main Studio Area: Left Tool Rail + Center Viewport + Right Layers Panel */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* Left Tool Rail (12 pro tools: Move, Hand/Pan, Zoom, Marquee, Brush, Eraser, Fill, Gradient, Shape, Text, Eyedropper, Crop) */}
        <div className="w-11 border-r border-border-light dark:border-white/10 bg-paper dark:bg-[#1a1918] flex flex-col items-center py-1.5 gap-0.5 shrink-0 z-10 overflow-y-auto no-scrollbar">
          {toolButtons.map((tb) => {
            const Icon = tb.icon;
            const active = tool === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => setTool(tb.id)}
                onDoubleClick={() => {
                  if (tb.id === 'hand') fitViewport();
                  else if (tb.id === 'zoom') {
                    zoomRef.current = 1;
                    panRef.current = { x: 0, y: 0 };
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }
                }}
                title={`${t(lang, tb.label)} (${tb.key})`}
                className={`relative w-8 h-8 rounded-lg flex items-center justify-center transition-all shrink-0 ${
                  active
                    ? 'bg-accent text-white dark:bg-amber-500 dark:text-zinc-950 shadow-md scale-[1.03]'
                    : 'text-ink-secondary dark:text-zinc-400 hover:bg-paper-elevated dark:hover:bg-white/10 hover:text-ink dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="absolute bottom-0 right-0.5 text-[7.5px] font-mono opacity-60">{tb.key}</span>
              </button>
            );
          })}
        </div>

        {/* Center Interactive Viewport */}
        <div
          ref={viewportRef}
          className={`flex-1 min-w-0 relative overflow-hidden flex items-center justify-center bg-[#e5e4df] dark:bg-[#111110] ${
            dragDropActive ? 'ring-2 ring-inset ring-amber-400' : ''
          }`}
          style={{
            cursor:
              isPanningUi
                ? 'grabbing'
                : spacePressed || tool === 'hand'
                  ? 'grab'
                  : tool === 'zoom'
                    ? altPressed
                      ? 'zoom-out'
                      : 'zoom-in'
                    : undefined,
          }}
          onContextMenu={(e) => {
            const vp = viewportRef.current;
            const vpRect = vp?.getBoundingClientRect();
            const mx = vpRect ? e.clientX - (vpRect.left + vpRect.width / 2) : 0;
            const my = vpRect ? e.clientY - (vpRect.top + vpRect.height / 2) : 0;
            contextMenuManager.openFromEvent(
              e,
              [
                {
                  id: 'ab-tools-sub',
                  label: t(lang, 'Инструменты'),
                  icon: Paintbrush,
                  submenu: [
                    { id: 'abt-hand', label: t(lang, 'Рука (панорамирование холста)'), icon: Hand, shortcut: 'H', checked: tool === 'hand', onSelect: () => setTool('hand') },
                    { id: 'abt-zoom', label: t(lang, 'Лупа (масштаб)'), icon: Search, shortcut: 'Z', checked: tool === 'zoom', onSelect: () => setTool('zoom') },
                    { id: 'abt-brush', label: t(lang, 'Кисть'), icon: Paintbrush, shortcut: 'B', checked: tool === 'brush', onSelect: () => setTool('brush') },
                    { id: 'abt-eraser', label: t(lang, 'Ластик'), icon: Eraser, shortcut: 'E', checked: tool === 'eraser', onSelect: () => setTool('eraser') },
                    { id: 'abt-eyedropper', label: t(lang, 'Пипетка'), icon: Pipette, shortcut: 'I', checked: tool === 'eyedropper', onSelect: () => setTool('eyedropper') },
                    { id: 'abt-move', label: t(lang, 'Перемещение и трансформация'), icon: Move, shortcut: 'V', checked: tool === 'move', onSelect: () => setTool('move') },
                    { id: 'abt-crop', label: t(lang, 'Обрезка'), icon: Crop, shortcut: 'C', checked: tool === 'crop', onSelect: () => setTool('crop') },
                  ],
                },
                {
                  id: 'ab-zoom-sub',
                  label: `${t(lang, 'Масштаб')} (${Math.round(zoom * 100)}%)`,
                  icon: ZoomIn,
                  submenu: [
                    { id: 'abz-in', label: t(lang, 'Приблизить'), icon: ZoomIn, shortcut: '+', onSelect: () => zoomAtViewportOffset(zoomRef.current * 1.35, mx, my) },
                    { id: 'abz-out', label: t(lang, 'Отдалить'), icon: ZoomOut, shortcut: '-', onSelect: () => zoomAtViewportOffset(zoomRef.current / 1.35, mx, my) },
                    { id: 'abz-100', label: '100% (1:1)', shortcut: 'Ctrl+1', onSelect: () => { zoomRef.current = 1; panRef.current = { x: 0, y: 0 }; setZoom(1); setPan({ x: 0, y: 0 }); } },
                    { id: 'abz-400', label: '400% (Пиксели)', onSelect: () => zoomAtViewportOffset(4, mx, my) },
                    { id: 'abz-800', label: '800% (Пиксели)', onSelect: () => zoomAtViewportOffset(8, mx, my) },
                    { id: 'abz-fit', label: t(lang, 'По размеру окна'), icon: Maximize2, shortcut: 'Ctrl+0', onSelect: () => fitViewport() },
                    { type: 'separator' },
                    { id: 'abz-wheel', label: t(lang, 'Колесо мыши: масштаб'), checked: wheelZoomMode, onSelect: () => setWheelZoomMode((v) => !v) },
                    { id: 'abz-pxgrid', label: t(lang, 'Пиксельная сетка при зуме'), icon: Grid3x3, checked: showPixelGrid, onSelect: () => setShowPixelGrid((v) => !v) },
                  ],
                },
                { type: 'separator' },
                { id: 'ab-undo', label: t(lang, 'Отменить'), icon: Undo2, shortcut: 'Ctrl+Z', disabled: !canUndo, onSelect: () => undo() },
                { id: 'ab-redo', label: t(lang, 'Повторить'), icon: Redo2, shortcut: 'Ctrl+Shift+Z', disabled: !canRedo, onSelect: () => redo() },
                { type: 'separator' },
                {
                  id: 'ab-layer-sub',
                  label: t(lang, 'Активный слой'),
                  icon: Layers,
                  submenu: [
                    { id: 'abl-new', label: t(lang, 'Новый слой'), icon: Plus, onSelect: () => addNewLayer() },
                    { id: 'abl-dup', label: t(lang, 'Дублировать слой'), icon: Copy, shortcut: 'Ctrl+J', onSelect: () => duplicateActiveLayer() },
                    { id: 'abl-fliph', label: t(lang, 'Отразить по горизонтали'), icon: FlipHorizontal2, onSelect: () => transformActiveLayer('flipH') },
                    { id: 'abl-flipv', label: t(lang, 'Отразить по вертикали'), icon: FlipVertical2, onSelect: () => transformActiveLayer('flipV') },
                    { id: 'abl-rot90', label: t(lang, 'Повернуть на 90°'), icon: RotateCw, onSelect: () => transformActiveLayer('rot90') },
                    { type: 'separator' },
                    { id: 'abl-merge', label: t(lang, 'Объединить с нижним'), icon: Merge, disabled: !activeLayer || doc.layers.findIndex((l) => l.id === activeLayer.id) <= 0, onSelect: () => mergeLayerDown() },
                    { id: 'abl-flatten', label: t(lang, 'Свести все слои'), icon: Combine, disabled: doc.layers.length <= 1, onSelect: () => flattenAllLayers() },
                    { id: 'abl-clear', label: t(lang, 'Очистить слой'), icon: Trash2, danger: true, onSelect: () => clearActiveLayer() },
                  ],
                },
                { id: 'ab-filters', label: t(lang, 'Фильтры и цвет'), icon: Wand2, onSelect: () => openFiltersModal() },
                { id: 'ab-resize', label: t(lang, 'Размер холста'), icon: Scaling, onSelect: () => openResizeModal() },
                { id: 'ab-mirror', label: t(lang, 'Зеркальный просмотр'), icon: FlipHorizontal2, shortcut: 'Shift+H', checked: flippedH, onSelect: () => setFlippedH((v) => !v) },
                { type: 'separator' },
                { id: 'ab-quick-exp', label: `${t(lang, 'Быстрый экспорт')} (${doc.exportFormat.toUpperCase()})`, icon: Download, onSelect: () => { void performDiskExport(doc.exportFormat, doc.exportQuality, 1); } },
                { id: 'ab-exp-as', label: t(lang, 'Экспорт как...'), icon: SlidersHorizontal, onSelect: () => openExportAsModal() },
              ],
              { title: displayTitle(node, lang) || t(lang, 'Графический холст'), subtitle: `${doc.width} × ${doc.height} px · ${Math.round(zoom * 100)}%` },
            );
          }}
          onPointerDown={(e) => {
            if (zoomMenuOpen) setZoomMenuOpen(false);
            if (e.target === e.currentTarget && (e.button === 1 || spacePressed || tool === 'hand' || tool === 'move')) {
              e.preventDefault();
              setIsPanningUi(true);
              pointerStateRef.current = {
                kind: 'pan',
                sx: e.clientX,
                sy: e.clientY,
                ox: panRef.current.x,
                oy: panRef.current.y,
                liveX: panRef.current.x,
                liveY: panRef.current.y,
              };
            } else if (e.target === e.currentTarget && e.button === 0 && tool === 'zoom') {
              e.preventDefault();
              const vpRect = e.currentTarget.getBoundingClientRect();
              const anchorMx = e.clientX - (vpRect.left + vpRect.width / 2);
              const anchorMy = e.clientY - (vpRect.top + vpRect.height / 2);
              const factor = e.altKey ? 1 / 1.5 : 1.5;
              zoomAtViewportOffset(zoomRef.current * factor, anchorMx, anchorMy);
            }
          }}
        >
          <div
            ref={stageWrapRef}
            data-artboard-stage="true"
            draggable={false}
            onDragStart={(e) => e.preventDefault()}
            className="relative shrink-0 shadow-[0_24px_70px_-16px_rgba(0,0,0,0.65)] ring-1 ring-black/15 dark:ring-white/15 select-none"
            style={{
              ...stageBgStyle,
              width: doc.width * zoom,
              height: doc.height * zoom,
              flexShrink: 0,
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0)${flippedH ? ' scaleX(-1)' : ''}`,
              isolation: 'isolate',
              willChange: 'transform',
            }}
          >
            {/* 4-Canvas Hardware Compositor Stack */}
            <canvas
              ref={belowCanvasRef}
              aria-hidden="true"
              style={{ imageRendering: zoom >= 2 ? 'pixelated' : 'auto' }}
              className="absolute inset-0 w-full h-full pointer-events-none block z-[1]"
            />
            <canvas
              ref={activeDisplayCanvasRef}
              aria-hidden="true"
              style={{
                imageRendering: zoom >= 2 ? 'pixelated' : 'auto',
                mixBlendMode: activeCssBlend,
              }}
              className="absolute inset-0 w-full h-full pointer-events-none block z-[2]"
            />
            <canvas
              ref={liveStrokeCanvasRef}
              aria-hidden="true"
              style={{
                imageRendering: zoom >= 2 ? 'pixelated' : 'auto',
                mixBlendMode: activeCssBlend,
              }}
              className="absolute inset-0 w-full h-full pointer-events-none block z-[3]"
            />
            <canvas
              ref={aboveCanvasRef}
              aria-hidden="true"
              style={{ imageRendering: zoom >= 2 ? 'pixelated' : 'auto' }}
              className="absolute inset-0 w-full h-full pointer-events-none block z-[4]"
            />

            {/* Dedicated Pointer-Capture Input Surface (prevents native drag/selection/border stroke breaks) */}
            <div
              ref={inputSurfaceRef}
              data-artboard-input="true"
              draggable={false}
              onDragStart={(e) => e.preventDefault()}
              onPointerDown={handleSurfacePointerDown}
              onPointerMove={handleSurfacePointerMove}
              onPointerUp={(e) => finalizePointerInteraction(e.pointerId)}
              onPointerCancel={(e) => finalizePointerInteraction(e.pointerId)}
              onLostPointerCapture={(e) => finalizePointerInteraction(e.pointerId)}
              onPointerLeave={handleSurfacePointerLeave}
              className="absolute inset-0 z-[15] touch-none select-none"
              style={{
                cursor: isPanningUi
                  ? 'grabbing'
                  : spacePressed || tool === 'hand'
                    ? 'grab'
                    : tool === 'zoom'
                      ? altPressed
                        ? 'zoom-out'
                        : 'zoom-in'
                      : altPressed && (tool === 'brush' || tool === 'fill' || tool === 'gradient' || tool === 'shape')
                        ? 'copy'
                        : tool === 'move'
                          ? 'move'
                          : tool === 'eyedropper' ||
                              tool === 'brush' ||
                              tool === 'eraser' ||
                              tool === 'shape' ||
                              tool === 'gradient' ||
                              tool === 'marquee'
                            ? 'crosshair'
                            : tool === 'text'
                              ? 'text'
                              : 'default',
              }}
            />

            {/* Automatic Crisp 1px Pixel Grid when zoomed in >= 500% */}
            {showPixelGrid && zoom >= 5 && (
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none z-[9]"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(128,128,128,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(128,128,128,0.28) 1px, transparent 1px)',
                  backgroundSize: `${zoom}px ${zoom}px`,
                }}
              />
            )}

            {/* GPU-composited Real-Time Brush Size Cursor Ring (0 React re-renders!) */}
            <div
              ref={cursorRingRef}
              aria-hidden="true"
              className="absolute top-0 left-0 pointer-events-none z-[25] rounded-full border border-white/90 shadow-[0_0_0_1px_rgba(0,0,0,0.75)] hidden"
              style={{ willChange: 'transform' }}
            />

            {/* Visual Grid Overlay */}
            {showGrid && (
              <div
                className="absolute inset-0 pointer-events-none z-10"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(99,102,241,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(99,102,241,0.22) 1px, transparent 1px)',
                  backgroundSize: `${gridCellPx * zoom}px ${gridCellPx * zoom}px`,
                }}
              />
            )}

            {/* Symmetry Guide Axes (including Radial Mandala ×6 / ×8!) */}
            {(tool === 'brush' || tool === 'eraser') && symmetryMode !== 'none' && (
              <div className="absolute inset-0 pointer-events-none z-10 overflow-hidden">
                {(symmetryMode === 'x' || symmetryMode === 'quad') && (
                  <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px border-l border-dashed border-cyan-400/80 shadow-[0_0_6px_rgba(34,211,238,0.6)]" />
                )}
                {(symmetryMode === 'y' || symmetryMode === 'quad') && (
                  <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-px border-t border-dashed border-cyan-400/80 shadow-[0_0_6px_rgba(34,211,238,0.6)]" />
                )}
                {(symmetryMode === 'radial6' || symmetryMode === 'radial8') &&
                  Array.from({ length: symmetryMode === 'radial6' ? 3 : 4 }).map((_, idx) => {
                    const deg = (idx * 180) / (symmetryMode === 'radial6' ? 3 : 4);
                    return (
                      <div
                        key={deg}
                        style={{ transform: `translate(-50%, -50%) rotate(${deg}deg)` }}
                        className="absolute left-1/2 top-1/2 w-[150%] h-px border-t border-dashed border-cyan-400/70"
                      />
                    );
                  })}
              </div>
            )}

            {/* Active Marquee Selection Box */}
            {selectionRect && (
              <div
                style={{
                  left: selectionRect.x * zoom,
                  top: selectionRect.y * zoom,
                  width: selectionRect.width * zoom,
                  height: selectionRect.height * zoom,
                }}
                className="absolute pointer-events-none z-20 border-[1.5px] border-dashed border-sky-400 shadow-[0_0_0_1px_rgba(0,0,0,0.55)] bg-sky-400/5"
              />
            )}

            {/* Active Layer Transform Bounding Box (supports rotation!) */}
            {tool === 'move' && activeLayer && activeLayer.visible && (
              <div
                style={{
                  left: activeLayer.x * zoom,
                  top: activeLayer.y * zoom,
                  width: activeLayer.width * zoom,
                  height: activeLayer.height * zoom,
                  transform: activeLayer.rotation ? `rotate(${activeLayer.rotation}deg)` : undefined,
                  transformOrigin: 'center center',
                }}
                onPointerDown={startTransformHandle('move')}
                className={`absolute border-[1.5px] border-dashed border-amber-400 shadow-[0_0_0_1px_rgba(0,0,0,0.45)] cursor-move z-20 ${
                  spacePressed ? 'pointer-events-none' : ''
                }`}
              >
                {(['nw', 'ne', 'sw', 'se'] as const).map((h) => {
                  const pos =
                    h === 'nw' ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                      : h === 'ne' ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                        : h === 'sw' ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                          : '-bottom-1.5 -right-1.5 cursor-nwse-resize';
                  return (
                    <div
                      key={h}
                      onPointerDown={startTransformHandle(h)}
                      className={`absolute ${pos} w-3 h-3 rounded-full bg-white border-2 border-amber-500 shadow`}
                    />
                  );
                })}
              </div>
            )}

            {/* Interactive Visual Crop Overlay */}
            {tool === 'crop' && cropRect && (
              <div className="absolute inset-0 z-30 pointer-events-none">
                <div className="absolute inset-x-0 top-0 bg-black/55" style={{ height: cropRect.y * zoom }} />
                <div
                  className="absolute inset-x-0 bottom-0 bg-black/55"
                  style={{ top: (cropRect.y + cropRect.height) * zoom }}
                />
                <div
                  className="absolute left-0 bg-black/55"
                  style={{
                    top: cropRect.y * zoom,
                    height: cropRect.height * zoom,
                    width: cropRect.x * zoom,
                  }}
                />
                <div
                  className="absolute right-0 bg-black/55"
                  style={{
                    top: cropRect.y * zoom,
                    height: cropRect.height * zoom,
                    left: (cropRect.x + cropRect.width) * zoom,
                  }}
                />

                <div
                  onPointerDown={startCropHandle('move')}
                  style={{
                    left: cropRect.x * zoom,
                    top: cropRect.y * zoom,
                    width: cropRect.width * zoom,
                    height: cropRect.height * zoom,
                  }}
                  className="absolute border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.6)] pointer-events-auto cursor-move"
                >
                  <div className="absolute inset-0 pointer-events-none">
                    <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/35" />
                    <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/35" />
                    <div className="absolute top-1/3 left-0 right-0 h-px bg-white/35" />
                    <div className="absolute top-2/3 left-0 right-0 h-px bg-white/35" />
                  </div>
                  <div className="absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-zinc-900/90 text-white text-[10px] font-mono whitespace-nowrap shadow">
                    {cropRect.width} × {cropRect.height}
                  </div>
                  {(
                    [
                      { id: 'nw', cls: '-top-1.5 -left-1.5 cursor-nwse-resize' },
                      { id: 'n', cls: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
                      { id: 'ne', cls: '-top-1.5 -right-1.5 cursor-nesw-resize' },
                      { id: 'e', cls: 'top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize' },
                      { id: 'se', cls: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
                      { id: 's', cls: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
                      { id: 'sw', cls: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
                      { id: 'w', cls: 'top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize' },
                    ] as const
                  ).map((h) => (
                    <div
                      key={h.id}
                      onPointerDown={startCropHandle(h.id)}
                      className={`absolute ${h.cls} w-3 h-3 rounded-full bg-amber-400 border-2 border-zinc-900 shadow`}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Inline Floating Text Input */}
            {textDraft && (
              <div
                style={{
                  left: Math.max(4, Math.min(doc.width * zoom - 200, textDraft.x * zoom)),
                  top: Math.max(4, Math.min(doc.height * zoom - 60, textDraft.y * zoom)),
                }}
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute z-40 flex items-center gap-1 p-1.5 rounded-xl bg-zinc-900/95 border border-amber-400 shadow-2xl"
              >
                <input
                  autoFocus
                  type="text"
                  value={textDraft.value}
                  onChange={(e) => setTextDraft({ ...textDraft, value: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitTextStamp();
                    }
                    if (e.key === 'Escape') {
                      setTextDraft(null);
                    }
                  }}
                  placeholder={t(lang, 'Введите текст...')}
                  className="bg-transparent text-white text-xs outline-none px-1.5 w-48"
                />
                <button
                  type="button"
                  onClick={commitTextStamp}
                  className="p-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white"
                  title={t(lang, 'Применить')}
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setTextDraft(null)}
                  className="p-1 rounded-md hover:bg-white/10 text-zinc-300"
                  title={t(lang, 'Отмена')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {dragDropActive && (
            <div className="absolute inset-0 bg-amber-500/15 backdrop-blur-[2px] flex items-center justify-center pointer-events-none z-40">
              <div className="px-5 py-3 rounded-2xl bg-zinc-900/90 border border-amber-400 text-amber-300 text-sm font-semibold shadow-2xl flex items-center gap-2">
                <ImagePlus className="w-5 h-5" />
                <span>{t(lang, 'Отпустите изображение, чтобы вставить его на новый слой')}</span>
              </div>
            </div>
          )}

          {statusToast && (
            <div className="absolute bottom-9 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-zinc-900/92 text-zinc-100 border border-white/15 text-xs shadow-xl z-40">
              {statusToast}
            </div>
          )}

          {flippedH && (
            <div className="absolute top-2.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-amber-500/90 text-zinc-950 text-[10px] font-bold shadow-md z-30 pointer-events-none">
              {t(lang, 'Зеркальный просмотр')} (H)
            </div>
          )}

          <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between gap-3 text-[10px] text-ink-tertiary dark:text-zinc-500 pointer-events-none z-30">
            <span className="truncate min-w-0">
              {t(lang, 'H — рука · Z — лупа · Колесо — зум · Пробел/СКМ — панорама · Alt+клик — пипетка · [ / ] — размер · ПКМ — меню')}
            </span>
            <div className="flex items-center gap-2 shrink-0 pointer-events-auto">
              {/* Studio Interactive Zoom Slider */}
              <div className="hidden md:flex items-center gap-1 px-2 py-0.5 rounded-full bg-paper/90 dark:bg-zinc-900/90 border border-border-light dark:border-white/12 shadow-sm">
                <button
                  type="button"
                  onClick={() => zoomAtViewportOffset(zoomRef.current / 1.25, 0, 0)}
                  className="hover:text-accent px-0.5"
                  title={t(lang, 'Отдалить')}
                >
                  −
                </button>
                <input
                  type="range"
                  aria-label={t(lang, 'Масштаб')}
                  min={Math.log2(0.1)}
                  max={Math.log2(32)}
                  step={0.05}
                  value={Math.log2(Math.max(0.1, Math.min(32, zoom)))}
                  onChange={(e) => zoomAtViewportOffset(Math.pow(2, Number(e.target.value)), 0, 0)}
                  className="w-20 h-1 accent-amber-500 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => zoomAtViewportOffset(zoomRef.current * 1.25, 0, 0)}
                  className="hover:text-accent px-0.5"
                  title={t(lang, 'Приблизить')}
                >
                  +
                </button>
                <span className="font-mono tabular-nums text-[9.5px] min-w-[36px] text-right text-ink dark:text-zinc-200">
                  {Math.round(zoom * 100)}%
                </span>
              </div>
              {simdInfo && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-500 dark:text-emerald-400 font-mono text-[9px] tracking-tight">
                  {simdInfo.avx2Asm
                    ? simdInfo.sse42Asm
                      ? 'Rust + AVX2/SSE4.2 ASM'
                      : 'Rust + AVX2 ASM'
                    : simdInfo.sse2Asm
                      ? 'Rust + SSE2 ASM'
                      : 'Rust Native'}
                  {simdInfo.kernelCount ? ` · ${simdInfo.kernelCount}K` : ''} · {simdInfo.threads}T
                </span>
              )}
              <span
                ref={cursorCoordsElRef}
                className="font-mono tabular-nums whitespace-nowrap inline-block text-right w-[114px] h-[14px] overflow-hidden"
                style={{ contain: 'strict' }}
              >
                {`${doc.width} × ${doc.height}`}
              </span>
            </div>
          </div>
        </div>

        {/* Right Layers & Canvas Panel */}
        {showLayersPanel && (
          <div className="w-64 border-l border-border-light dark:border-white/10 bg-paper dark:bg-[#1a1918] flex flex-col shrink-0 z-10">
            <div className="px-3 py-2.5 border-b border-border-light dark:border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <Layers className="w-3.5 h-3.5 text-accent dark:text-amber-400" />
                <span>{t(lang, 'Слои')}</span>
                <span className="text-[10px] opacity-60 tabular-nums">({doc.layers.length})</span>
              </div>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={addNewLayer}
                  title={t(lang, 'Новый слой')}
                  className="p-1 rounded-md hover:bg-paper-elevated dark:hover:bg-white/10 text-accent dark:text-amber-400"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={duplicateActiveLayer}
                  title={`${t(lang, 'Дублировать слой')} (Ctrl+J)`}
                  className="p-1 rounded-md hover:bg-paper-elevated dark:hover:bg-white/10"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={mergeLayerDown}
                  disabled={!activeLayer || doc.layers.findIndex((l) => l.id === activeLayer.id) <= 0}
                  title={t(lang, 'Объединить с нижним')}
                  className="p-1 rounded-md hover:bg-paper-elevated dark:hover:bg-white/10 disabled:opacity-30"
                >
                  <Merge className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={flattenAllLayers}
                  disabled={doc.layers.length <= 1}
                  title={t(lang, 'Свести все слои')}
                  className="p-1 rounded-md hover:bg-paper-elevated dark:hover:bg-white/10 disabled:opacity-30"
                >
                  <Combine className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={clearActiveLayer}
                  title={t(lang, 'Очистить слой')}
                  className="p-1 rounded-md hover:bg-rose-500/15 hover:text-rose-500"
                >
                  <Eraser className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {activeLayer && (
              <div className="px-3 py-2.5 border-b border-border-light dark:border-white/10 space-y-2 bg-paper-surface/50 dark:bg-white/[0.02]">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-ink-tertiary dark:text-zinc-400 shrink-0">{t(lang, 'Наложение')}</span>
                  <select
                    value={activeLayer.blendMode}
                    onChange={(e) => {
                      const bm = e.target.value as ArtboardBlendMode;
                      commitDoc({
                        ...docRef.current,
                        layers: docRef.current.layers.map((l) =>
                          l.id === activeLayer.id ? { ...l, blendMode: bm } : l,
                        ),
                      });
                    }}
                    className="input text-[11px] py-1 flex-1"
                  >
                    {ARTBOARD_BLEND_MODES.map((m) => (
                      <option key={m.id} value={m.id}>
                        {t(lang, m.label)}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="flex items-center gap-2 min-w-0">
                  <span className="text-[10px] text-ink-tertiary dark:text-zinc-400 shrink-0">{t(lang, 'Непрозрачность')}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(activeLayer.opacity * 100)}
                    onChange={(e) => {
                      const op = Number(e.target.value) / 100;
                      const nextDoc: ArtboardDocument = {
                        ...docRef.current,
                        layers: docRef.current.layers.map((l) =>
                          l.id === activeLayer.id ? { ...l, opacity: op } : l,
                        ),
                      };
                      docRef.current = nextDoc;
                      setDoc(nextDoc);
                      scheduleComposite();
                      schedulePersist(nextDoc);
                    }}
                    className="flex-1 min-w-0 accent-amber-500"
                  />
                  <span className="text-[10px] font-mono tabular-nums w-9 text-right shrink-0">
                    {Math.round(activeLayer.opacity * 100)}%
                  </span>
                </label>
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    data-artboard-alphalock-btn="true"
                    onClick={() => {
                      const nextLock = !activeLayer.alphaLock;
                      commitDoc({
                        ...docRef.current,
                        layers: docRef.current.layers.map((l) =>
                          l.id === activeLayer.id ? { ...l, alphaLock: nextLock } : l,
                        ),
                      });
                    }}
                    className={`flex-1 px-2 py-1 rounded-md border text-[10px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
                      activeLayer.alphaLock
                        ? 'border-amber-500/70 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                        : 'border-border-light dark:border-white/10 text-ink-secondary dark:text-zinc-400 hover:border-accent/50'
                    }`}
                    title={t(lang, 'Рисовать только поверх уже закрашенных пикселей этого слоя')}
                  >
                    <span className="font-mono font-bold text-[11px] leading-none">α</span>
                    <span>{t(lang, 'Защита альфы')}</span>
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1">
              {[...doc.layers].reverse().map((layer, revIdx) => {
                const realIdx = doc.layers.length - 1 - revIdx;
                const isActive = layer.id === doc.activeLayerId;
                return (
                  <div
                    key={layer.id}
                    onClick={() => setDoc((prev) => ({ ...prev, activeLayerId: layer.id }))}
                    onContextMenu={(e) => {
                      setDoc((prev) => ({ ...prev, activeLayerId: layer.id }));
                      contextMenuManager.openFromEvent(
                        e,
                        [
                          {
                            id: 'lyr-rename',
                            label: t(lang, 'Переименовать'),
                            onSelect: () => {
                              setRenamingLayerId(layer.id);
                              setRenameDraft(layer.name);
                            },
                          },
                          {
                            id: 'lyr-dup',
                            label: t(lang, 'Дублировать слой'),
                            icon: Copy,
                            shortcut: 'Ctrl+J',
                            onSelect: () => duplicateActiveLayer(),
                          },
                          { type: 'separator' },
                          {
                            id: 'lyr-vis',
                            label: layer.visible ? t(lang, 'Скрыть слой') : t(lang, 'Показать слой'),
                            icon: layer.visible ? EyeOff : Eye,
                            onSelect: () =>
                              commitDoc({
                                ...docRef.current,
                                layers: docRef.current.layers.map((l) =>
                                  l.id === layer.id ? { ...l, visible: !l.visible } : l,
                                ),
                              }),
                          },
                          {
                            id: 'lyr-lock',
                            label: layer.locked ? t(lang, 'Разблокировать слой') : t(lang, 'Заблокировать слой'),
                            icon: layer.locked ? Unlock : Lock,
                            onSelect: () =>
                              commitDoc({
                                ...docRef.current,
                                layers: docRef.current.layers.map((l) =>
                                  l.id === layer.id ? { ...l, locked: !l.locked } : l,
                                ),
                              }),
                          },
                          {
                            id: 'lyr-alpha',
                            label: t(lang, 'Защита альфы'),
                            checked: Boolean(layer.alphaLock),
                            onSelect: () =>
                              commitDoc({
                                ...docRef.current,
                                layers: docRef.current.layers.map((l) =>
                                  l.id === layer.id ? { ...l, alphaLock: !l.alphaLock } : l,
                                ),
                              }),
                          },
                          { type: 'separator' },
                          {
                            id: 'lyr-up',
                            label: t(lang, 'Переместить выше'),
                            icon: ArrowUp,
                            disabled: realIdx === doc.layers.length - 1,
                            onSelect: () => moveLayerOrder(layer.id, 1),
                          },
                          {
                            id: 'lyr-down',
                            label: t(lang, 'Переместить ниже'),
                            icon: ArrowDown,
                            disabled: realIdx === 0,
                            onSelect: () => moveLayerOrder(layer.id, -1),
                          },
                          {
                            id: 'lyr-merge',
                            label: t(lang, 'Объединить с нижним'),
                            icon: Merge,
                            disabled: realIdx <= 0,
                            onSelect: () => mergeLayerDown(),
                          },
                          { type: 'separator' },
                          {
                            id: 'lyr-clear',
                            label: t(lang, 'Очистить слой'),
                            icon: Eraser,
                            onSelect: () => clearActiveLayer(),
                          },
                          {
                            id: 'lyr-delete',
                            label: t(lang, 'Удалить слой'),
                            icon: Trash2,
                            danger: true,
                            disabled: doc.layers.length <= 1,
                            onSelect: () => deleteLayer(layer.id),
                          },
                        ],
                        { title: layer.name, subtitle: `${Math.round(layer.opacity * 100)}%` },
                      );
                    }}
                    className={`group flex items-center gap-2 p-1.5 rounded-xl border transition-colors cursor-pointer ${
                      isActive
                        ? 'border-accent/60 bg-accent/10 dark:border-amber-500/60 dark:bg-amber-500/12'
                        : 'border-transparent hover:bg-paper-elevated/70 dark:hover:bg-white/5'
                    }`}
                  >
                    <div
                      className="w-9 h-7 rounded-md border border-black/15 dark:border-white/15 shrink-0 overflow-hidden flex items-center justify-center"
                      style={{
                        backgroundImage:
                          'linear-gradient(45deg, #bbb 25%, transparent 25%), linear-gradient(-45deg, #bbb 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #bbb 75%), linear-gradient(-45deg, transparent 75%, #bbb 75%)',
                        backgroundSize: '8px 8px',
                        backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0',
                        backgroundColor: '#e4e4e7',
                      }}
                    >
                      <canvas
                        width={48}
                        height={36}
                        ref={getThumbRef(layer.id)}
                        className="w-full h-full block pointer-events-none"
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      {renamingLayerId === layer.id ? (
                        <input
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onBlur={() => {
                            const clean = renameDraft.trim();
                            if (clean) {
                              commitDoc({
                                ...docRef.current,
                                layers: docRef.current.layers.map((l) =>
                                  l.id === layer.id ? { ...l, name: clean } : l,
                                ),
                              });
                            }
                            setRenamingLayerId(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                            if (e.key === 'Escape') setRenamingLayerId(null);
                          }}
                          onClick={(e) => e.stopPropagation()}
                          className="w-full px-1.5 py-0.5 rounded bg-zinc-900 border border-amber-400 text-[11px] text-white outline-none"
                        />
                      ) : (
                        <div
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setRenamingLayerId(layer.id);
                            setRenameDraft(layer.name);
                          }}
                          className={`text-[11px] font-medium truncate ${!layer.visible ? 'opacity-45 line-through' : ''}`}
                        >
                          {layer.name}
                        </div>
                      )}
                      <div className="text-[9px] text-ink-tertiary dark:text-zinc-500 tabular-nums">
                        {Math.round(layer.opacity * 100)}%
                        {layer.rotation ? ` · ${layer.rotation}°` : ''}
                        {layer.alphaLock ? ' · α' : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          moveLayerOrder(layer.id, 1);
                        }}
                        disabled={realIdx === doc.layers.length - 1}
                        className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 opacity-0 group-hover:opacity-100 disabled:opacity-0"
                        title={t(lang, 'Выше')}
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          moveLayerOrder(layer.id, -1);
                        }}
                        disabled={realIdx === 0}
                        className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 opacity-0 group-hover:opacity-100 disabled:opacity-0"
                        title={t(lang, 'Ниже')}
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          commitDoc({
                            ...docRef.current,
                            layers: docRef.current.layers.map((l) =>
                              l.id === layer.id ? { ...l, locked: !l.locked } : l,
                            ),
                          });
                        }}
                        className={`p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 ${
                          layer.locked ? 'text-amber-500' : 'opacity-45 hover:opacity-100'
                        }`}
                        title={layer.locked ? t(lang, 'Разблокировать слой') : t(lang, 'Заблокировать слой')}
                      >
                        {layer.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          commitDoc({
                            ...docRef.current,
                            layers: docRef.current.layers.map((l) =>
                              l.id === layer.id ? { ...l, visible: !l.visible } : l,
                            ),
                          });
                        }}
                        className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
                        title={layer.visible ? t(lang, 'Скрыть слой') : t(lang, 'Показать слой')}
                      >
                        {layer.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 opacity-45" />}
                      </button>
                      {doc.layers.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteLayer(layer.id);
                          }}
                          className="p-1 rounded hover:bg-rose-500/15 hover:text-rose-500 opacity-0 group-hover:opacity-100"
                          title={t(lang, 'Удалить слой')}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="px-3 py-2.5 border-t border-border-light dark:border-white/10 space-y-1.5 bg-paper-surface/40 dark:bg-white/[0.02]">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-ink-tertiary dark:text-zinc-400">
                {t(lang, 'Фон холста')}
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: 'transparent', label: 'Прозр.' },
                    { id: 'white', label: 'Белый' },
                    { id: 'black', label: 'Чёрный' },
                    { id: 'custom', label: 'Цвет' },
                  ] as Array<{ id: ArtboardBgMode; label: string }>
                ).map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => commitDoc({ ...docRef.current, bgMode: bg.id })}
                    className={`px-1.5 py-1 rounded-md text-[10px] border transition-colors ${
                      doc.bgMode === bg.id
                        ? 'border-accent bg-accent/15 text-accent dark:border-amber-500 dark:text-amber-400 font-semibold'
                        : 'border-border-light dark:border-white/10 hover:border-accent/40'
                    }`}
                  >
                    {t(lang, bg.label)}
                  </button>
                ))}
              </div>
              {doc.bgMode === 'custom' && (
                <label className="flex items-center gap-2 pt-1">
                  <input
                    type="color"
                    value={doc.bgColor}
                    onChange={(e) => commitDoc({ ...docRef.current, bgColor: e.target.value })}
                    className="w-6 h-5 rounded cursor-pointer"
                  />
                  <span className="text-[11px] font-mono">{doc.bgColor}</span>
                </label>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Filters & Color Adjustments Modal */}
      {filtersModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-x-0 bottom-0 bg-black/55 backdrop-blur-[2px] flex items-center justify-center z-[10070] p-4"
            style={{ top: 'var(--titlebar-h, 0px)' }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setFiltersModalOpen(false);
            }}
          >
            <div className="keth-modal bg-paper dark:bg-dark-bg w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 border-b border-border-light dark:border-dark-border flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wand2 className="w-4 h-4 text-accent dark:text-amber-400" />
                  <div>
                    <h2 className="text-base font-bold">{t(lang, 'Фильтры и цветокоррекция')}</h2>
                    <p className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
                      {t(lang, 'Слой')}: {activeLayer?.name}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFiltersModalOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar p-5 grid grid-cols-1 md:grid-cols-[1fr_290px] gap-5">
                <div className="flex flex-col gap-3">
                  {/* Live Filtered Preview */}
                  <div
                    className="rounded-xl border border-border-light dark:border-dark-border p-3 flex items-center justify-center min-h-[260px]"
                    style={{
                      backgroundImage:
                        'linear-gradient(45deg, #999 25%, transparent 25%), linear-gradient(-45deg, #999 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #999 75%), linear-gradient(-45deg, transparent 75%, #999 75%)',
                      backgroundSize: '14px 14px',
                      backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0',
                      backgroundColor: '#d4d4d8',
                    }}
                  >
                    {filterPreviewUrl && (
                      <img
                        src={filterPreviewUrl}
                        alt=""
                        className="max-h-72 max-w-full object-contain rounded shadow-lg"
                      />
                    )}
                  </div>

                  {/* 1-Click Presets */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-ink-secondary dark:text-dark-text-secondary">
                      {t(lang, 'Пресеты')}
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                      {ARTBOARD_FILTER_PRESETS.map((pr) => (
                        <button
                          key={pr.id}
                          type="button"
                          onClick={() => setFilterParams({ ...DEFAULT_ARTBOARD_FILTERS, ...pr.params })}
                          className="px-2 py-1.5 rounded-lg border border-border-light dark:border-dark-border hover:border-accent text-[11px] font-medium transition-colors"
                        >
                          {t(lang, pr.label)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Sliders + Toggles */}
                <div className="space-y-2.5 text-xs">
                  {(
                    [
                      { key: 'brightness', label: 'Яркость', min: -100, max: 100, unit: '' },
                      { key: 'contrast', label: 'Контраст', min: -100, max: 100, unit: '' },
                      { key: 'saturation', label: 'Насыщенность', min: -100, max: 100, unit: '' },
                      { key: 'hue', label: 'Оттенок', min: -180, max: 180, unit: '°' },
                      { key: 'blur', label: 'Размытие', min: 0, max: 24, unit: 'px' },
                      { key: 'sharpen', label: 'Резкость', min: 0, max: 100, unit: '%' },
                      { key: 'sepia', label: 'Сепия', min: 0, max: 100, unit: '%' },
                      { key: 'vignette', label: 'Виньетка', min: 0, max: 100, unit: '%' },
                      { key: 'pixelate', label: 'Пикселизация', min: 1, max: 32, unit: 'px' },
                      { key: 'posterize', label: 'Постеризация', min: 0, max: 16, unit: '' },
                    ] as const
                  ).map((sl) => (
                    <label key={sl.key} className="block space-y-0.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-ink-secondary dark:text-zinc-300">{t(lang, sl.label)}</span>
                        <span className="font-mono tabular-nums text-ink-tertiary dark:text-zinc-400">
                          {filterParams[sl.key]}
                          {sl.unit}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={sl.min}
                        max={sl.max}
                        value={filterParams[sl.key]}
                        onChange={(e) =>
                          setFilterParams((prev) => ({
                            ...prev,
                            [sl.key]: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-amber-500"
                      />
                    </label>
                  ))}

                  <div className="flex items-center gap-4 pt-2 border-t border-border-light dark:border-dark-border">
                    <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                      <input
                        type="checkbox"
                        checked={filterParams.grayscale}
                        onChange={(e) => setFilterParams((p) => ({ ...p, grayscale: e.target.checked }))}
                        className="accent-amber-500"
                      />
                      <span>{t(lang, 'Чёрно-белый')}</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                      <input
                        type="checkbox"
                        checked={filterParams.invert}
                        onChange={(e) => setFilterParams((p) => ({ ...p, invert: e.target.checked }))}
                        className="accent-amber-500"
                      />
                      <span>{t(lang, 'Инверсия')}</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="px-5 py-3 border-t border-border-light dark:border-dark-border flex items-center justify-between gap-2 bg-paper-surface/40 dark:bg-dark-surface/40">
                <button
                  type="button"
                  onClick={() => setFilterParams(DEFAULT_ARTBOARD_FILTERS)}
                  className="btn btn-secondary text-xs"
                >
                  {t(lang, 'Сбросить')}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFiltersModalOpen(false)}
                    className="btn btn-secondary text-xs"
                  >
                    {t(lang, 'Отмена')}
                  </button>
                  <button
                    type="button"
                    disabled={workerBusy}
                    onClick={() => void applyFiltersToActiveLayer()}
                    className="btn btn-primary text-xs flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{t(lang, 'Применить к слою')}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Canvas Resize / Rescale Modal */}
      {resizeModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-x-0 bottom-0 bg-black/55 backdrop-blur-[2px] flex items-center justify-center z-[10070] p-4"
            style={{ top: 'var(--titlebar-h, 0px)' }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setResizeModalOpen(false);
            }}
          >
            <div className="keth-modal bg-paper dark:bg-dark-bg w-full max-w-md flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 border-b border-border-light dark:border-dark-border flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Scaling className="w-4 h-4 text-accent dark:text-amber-400" />
                  <h2 className="text-base font-bold">{t(lang, 'Размер холста')}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setResizeModalOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-semibold text-ink-secondary dark:text-zinc-300">{t(lang, 'Ширина (px)')}</span>
                    <input
                      type="number"
                      min={32}
                      max={4096}
                      value={resizeW}
                      onChange={(e) => {
                        const nw = Number(e.target.value) || 32;
                        setResizeW(nw);
                        if (resizeKeepAspect && doc.width > 0) {
                          setResizeH(Math.max(32, Math.round((nw * doc.height) / doc.width)));
                        }
                      }}
                      className="input w-full font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-ink-secondary dark:text-zinc-300">{t(lang, 'Высота (px)')}</span>
                    <input
                      type="number"
                      min={32}
                      max={4096}
                      value={resizeH}
                      onChange={(e) => {
                        const nh = Number(e.target.value) || 32;
                        setResizeH(nh);
                        if (resizeKeepAspect && doc.height > 0) {
                          setResizeW(Math.max(32, Math.round((nh * doc.width) / doc.height)));
                        }
                      }}
                      className="input w-full font-mono"
                    />
                  </label>
                </div>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resizeKeepAspect}
                    onChange={(e) => setResizeKeepAspect(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <span>{t(lang, 'Сохранять пропорции')}</span>
                </label>

                <div className="space-y-1.5">
                  <div className="font-semibold text-ink-secondary dark:text-zinc-300">{t(lang, 'Режим изменения')}</div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setResizeMode('rescale')}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        resizeMode === 'rescale'
                          ? 'border-accent bg-accent/12 text-accent dark:border-amber-500 dark:text-amber-300 font-semibold'
                          : 'border-border-light dark:border-dark-border'
                      }`}
                    >
                      <div>{t(lang, 'Масштабировать всё')}</div>
                      <div className="text-[10px] opacity-70 font-normal mt-0.5">
                        {t(lang, 'Пропорционально изменит слои')}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setResizeMode('bounds')}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        resizeMode === 'bounds'
                          ? 'border-accent bg-accent/12 text-accent dark:border-amber-500 dark:text-amber-300 font-semibold'
                          : 'border-border-light dark:border-dark-border'
                      }`}
                    >
                      <div>{t(lang, 'Изменить границы холста')}</div>
                      <div className="text-[10px] opacity-70 font-normal mt-0.5">
                        {t(lang, 'Без растягивания слоёв')}
                      </div>
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="font-semibold text-ink-secondary dark:text-zinc-300">{t(lang, 'Быстрые пресеты')}</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ARTBOARD_PRESETS.slice(0, 4).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setResizeKeepAspect(false);
                          setResizeW(p.width);
                          setResizeH(p.height);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-border-light dark:border-dark-border hover:border-accent text-left flex items-center justify-between"
                      >
                        <span className="truncate">{t(lang, p.label)}</span>
                        <span className="font-mono text-[10px] opacity-65 ml-1">
                          {p.width}×{p.height}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-5 py-3 border-t border-border-light dark:border-dark-border flex items-center justify-end gap-2 bg-paper-surface/40 dark:bg-dark-surface/40">
                <button type="button" onClick={() => setResizeModalOpen(false)} className="btn btn-secondary text-xs">
                  {t(lang, 'Отмена')}
                </button>
                <button type="button" onClick={applyCanvasResize} className="btn btn-primary text-xs">
                  {t(lang, 'Применить')}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Export As... Modal */}
      {exportModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-x-0 bottom-0 bg-black/55 backdrop-blur-[2px] flex items-center justify-center z-[10070] p-4"
            style={{ top: 'var(--titlebar-h, 0px)' }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setExportModalOpen(false);
            }}
          >
            <div className="keth-modal bg-paper dark:bg-dark-bg w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
              <div className="px-5 py-4 border-b border-border-light dark:border-dark-border flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold">{t(lang, 'Экспорт графического холста')}</h2>
                  <p className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
                    {t(lang, 'Выберите формат, расширение, качество и масштаб итогового изображения')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setExportModalOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar p-5 grid grid-cols-1 md:grid-cols-[1fr_240px] gap-4">
                <div className="rounded-xl border border-border-light dark:border-dark-border p-3 flex flex-col items-center justify-center gap-2 min-h-[220px] bg-paper-surface dark:bg-zinc-900">
                  {exportPreview?.dataUrl && (
                    <img
                      src={exportPreview.dataUrl}
                      alt=""
                      className="max-h-56 max-w-full object-contain rounded shadow"
                    />
                  )}
                  {exportPreview && (
                    <div className="text-[11px] text-ink-secondary dark:text-zinc-400 font-mono tabular-nums">
                      {exportPreview.w} × {exportPreview.h} px · .{exportExtForFormat(exportFormat)} · ~{formatFileSize(exportPreview.bytes)}
                    </div>
                  )}
                </div>

                <div className="space-y-3.5 text-xs">
                  <div className="space-y-1.5">
                    <div className="font-semibold text-ink-secondary dark:text-dark-text-secondary">
                      {t(lang, 'Формат и расширение')}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {ARTBOARD_EXPORT_FORMATS.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setExportFormat(f.id)}
                          className={`py-2 rounded-lg border text-center transition-colors ${
                            exportFormat === f.id
                              ? 'border-accent bg-accent/15 text-accent dark:border-amber-500 dark:text-amber-400 font-bold'
                              : 'border-border-light dark:border-dark-border hover:border-accent/40'
                          }`}
                        >
                          <div>{f.label}</div>
                          <div className="text-[10px] font-mono opacity-65">.{f.ext}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {exportFormat !== 'png' && (
                    <label className="block space-y-1">
                      <div className="flex items-center justify-between font-semibold text-ink-secondary dark:text-dark-text-secondary">
                        <span>{t(lang, 'Качество')}</span>
                        <span className="font-mono">{exportQuality}%</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={exportQuality}
                        onChange={(e) => setExportQuality(Number(e.target.value))}
                        className="w-full accent-amber-500"
                      />
                    </label>
                  )}

                  {exportFormat === 'jpeg' && doc.bgMode === 'transparent' && (
                    <label className="flex items-center justify-between">
                      <span className="font-semibold text-ink-secondary dark:text-dark-text-secondary">
                        {t(lang, 'Фон для JPEG')}
                      </span>
                      <input
                        type="color"
                        value={exportMatte}
                        onChange={(e) => setExportMatte(e.target.value)}
                        className="w-8 h-6 rounded cursor-pointer"
                      />
                    </label>
                  )}

                  <div className="space-y-1.5">
                    <div className="font-semibold text-ink-secondary dark:text-dark-text-secondary">
                      {t(lang, 'Масштаб')}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[0.5, 1, 2, 3].map((sc) => (
                        <button
                          key={sc}
                          type="button"
                          onClick={() => setExportScale(sc)}
                          className={`py-1.5 rounded-lg border font-mono text-xs ${
                            exportScale === sc
                              ? 'border-accent bg-accent/15 text-accent dark:border-amber-500 dark:text-amber-400 font-bold'
                              : 'border-border-light dark:border-dark-border'
                          }`}
                        >
                          {sc}×
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-start gap-2 pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={exportRememberDefault}
                      onChange={(e) => setExportRememberDefault(e.target.checked)}
                      className="mt-0.5 accent-amber-500"
                    />
                    <span className="text-[11px] text-ink-secondary dark:text-dark-text-secondary leading-snug">
                      {t(lang, 'Запомнить формат и качество для быстрого экспорта')}
                    </span>
                  </label>
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-border-light dark:border-dark-border flex items-center justify-between gap-2 flex-wrap bg-paper-surface/40 dark:bg-dark-surface/40">
                <button
                  type="button"
                  onClick={() => setExportModalOpen(false)}
                  className="btn btn-secondary text-xs"
                >
                  {t(lang, 'Отмена')}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={exportBusy}
                    onClick={() => {
                      if (exportRememberDefault) {
                        commitDoc({ ...docRef.current, exportFormat, exportQuality }, false);
                      }
                      void performSaveToProject(exportFormat, exportQuality, exportScale, exportMatte);
                    }}
                    className="btn btn-secondary text-xs flex items-center gap-1.5"
                  >
                    <FolderInput className="w-3.5 h-3.5" />
                    <span>{t(lang, 'Сохранить в проект')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportBusy}
                    onClick={() => {
                      if (exportRememberDefault) {
                        commitDoc({ ...docRef.current, exportFormat, exportQuality }, false);
                      }
                      void performDiskExport(exportFormat, exportQuality, exportScale, exportMatte).then(() => {
                        setExportModalOpen(false);
                      });
                    }}
                    className="btn btn-primary text-xs flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t(lang, 'Экспортировать на диск')}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
