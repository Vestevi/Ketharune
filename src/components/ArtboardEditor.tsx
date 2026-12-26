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
} from 'lucide-react';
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
  hasActiveFilters,
  type ArtboardFilterParams,
} from '../utils/artboardFilters';
import {
  BOOK_ORNAMENTS,
  MAP_STAMPS,
  buildVectorDataUrl,
  type VectorAsset,
} from '../utils/bookOrnaments';

type ArtboardTool =
  | 'move'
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

type SymmetryMode = 'none' | 'x' | 'y' | 'quad';
type GradientMode = 'linear' | 'radial';
type ShapeKind = 'rect' | 'roundrect' | 'ellipse' | 'triangle' | 'star' | 'line' | 'arrow';
type ShapeFillMode = 'stroke' | 'fill' | 'both';
type CropHandle = 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
type TransformHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se';
type ResizeMode = 'rescale' | 'bounds';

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
];

const TEXT_FONTS: Array<{ id: string; label: string }> = [
  { id: 'Inter, system-ui, sans-serif', label: 'Sans' },
  { id: 'Georgia, "Times New Roman", serif', label: 'Serif' },
  { id: '"JetBrains Mono", "Courier New", monospace', label: 'Mono' },
  { id: 'Impact, "Arial Black", sans-serif', label: 'Display' },
  { id: '"Segoe Script", cursive', label: 'Script' },
];

const MAX_HISTORY = 30;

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

function drawCheckerboard(ctx: CanvasRenderingContext2D, w: number, h: number, cell = 14) {
  ctx.fillStyle = '#d4d4d8';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#a1a1aa';
  for (let y = 0; y < h; y += cell) {
    for (let x = 0; x < w; x += cell) {
      if (((Math.floor(x / cell) + Math.floor(y / cell)) & 1) === 1) {
        ctx.fillRect(x, y, Math.min(cell, w - x), Math.min(cell, h - y));
      }
    }
  }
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
  return [
    { x: px, y: py },
    { x: canvasW - px, y: py },
    { x: px, y: canvasH - py },
    { x: canvasW - px, y: canvasH - py },
  ];
}

function paintBrushDab(
  ctx: CanvasRenderingContext2D,
  preset: BrushPreset,
  x: number,
  y: number,
  size: number,
  color: string,
  opacity: number,
  hardness = 40,
) {
  const r = Math.max(0.6, size / 2);
  ctx.save();
  if (preset === 'soft') {
    const [cr, cg, cb] = hexToRgba(color);
    const innerRatio = Math.max(0.05, Math.min(0.92, (hardness / 100) * 0.9));
    const grad = ctx.createRadialGradient(x, y, r * innerRatio * 0.5, x, y, r);
    const coreA = Math.min(1, opacity * (0.48 + (hardness / 100) * 0.45));
    grad.addColorStop(0, `rgba(${cr},${cg},${cb},${coreA})`);
    grad.addColorStop(innerRatio, `rgba(${cr},${cg},${cb},${coreA * 0.72})`);
    grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  } else if (preset === 'hard') {
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  } else if (preset === 'pencil') {
    ctx.fillStyle = color;
    const grains = Math.max(4, Math.min(28, Math.round(size * 1.15)));
    for (let i = 0; i < grains; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * r;
      const gx = x + Math.cos(ang) * dist;
      const gy = y + Math.sin(ang) * dist;
      const gs = Math.max(0.7, Math.min(2.2, size * 0.14));
      ctx.globalAlpha = opacity * (0.35 + Math.random() * 0.45);
      ctx.fillRect(gx - gs / 2, gy - gs / 2, gs, gs);
    }
  } else if (preset === 'airbrush') {
    ctx.fillStyle = color;
    const dots = Math.max(12, Math.min(60, Math.round(size * 1.4)));
    for (let i = 0; i < dots; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.pow(Math.random(), 0.72) * r * 1.35;
      ctx.globalAlpha = opacity * 0.12 * (1 - dist / (r * 1.45));
      ctx.beginPath();
      ctx.arc(x + Math.cos(ang) * dist, y + Math.sin(ang) * dist, Math.max(0.8, size * 0.06), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (preset === 'calligraphy') {
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.translate(x, y);
    ctx.rotate(-0.62);
    ctx.beginPath();
    ctx.ellipse(0, 0, r, Math.max(1, r * 0.28), 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (preset === 'watercolor') {
    const [cr, cg, cb] = hexToRgba(color);
    const lobes = 3;
    for (let i = 0; i < lobes; i++) {
      const jitterX = (Math.random() - 0.5) * r * 0.45;
      const jitterY = (Math.random() - 0.5) * r * 0.45;
      const lr = r * (0.78 + Math.random() * 0.34);
      const grad = ctx.createRadialGradient(x + jitterX, y + jitterY, lr * 0.12, x + jitterX, y + jitterY, lr);
      grad.addColorStop(0, `rgba(${cr},${cg},${cb},${(opacity * 0.12).toFixed(3)})`);
      grad.addColorStop(0.76, `rgba(${cr},${cg},${cb},${(opacity * 0.16).toFixed(3)})`);
      grad.addColorStop(0.92, `rgba(${cr},${cg},${cb},${(opacity * 0.24).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x + jitterX, y + jitterY, lr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (preset === 'pixel') {
    const step = Math.max(1, Math.round(size));
    const gx = Math.floor(x / step) * step;
    const gy = Math.floor(y / step) * step;
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.fillRect(gx, gy, step, step);
  }
  ctx.restore();
}

function paintBrushSegment(
  ctx: CanvasRenderingContext2D,
  preset: BrushPreset,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  size: number,
  color: string,
  opacity: number,
  hardness = 40,
) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const step = Math.max(
    1,
    preset === 'pixel'
      ? Math.max(1, size * 0.45)
      : preset === 'airbrush' || preset === 'watercolor'
        ? size * 0.24
        : preset === 'soft'
          ? size * 0.16
          : size * 0.12,
  );
  const steps = Math.max(1, Math.ceil(dist / step));
  for (let i = 0; i <= steps; i++) {
    const f = steps === 0 ? 1 : i / steps;
    paintBrushDab(ctx, preset, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, size, color, opacity, hardness);
  }
}

function smudgeSegment(
  ctx: CanvasRenderingContext2D,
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
  const stamp = document.createElement('canvas');
  stamp.width = d;
  stamp.height = d;
  const sctx = stamp.getContext('2d');
  if (!sctx) return;

  const step = Math.max(1.5, size * 0.18);
  const steps = Math.max(1, Math.ceil(dist / step));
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

function floodFillCanvas(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  fillHex: string,
  fillAlpha: number,
  tolerance = 32,
): boolean {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return false;

  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const startIdx = (sy * w + sx) * 4;
  const sr = data[startIdx];
  const sg = data[startIdx + 1];
  const sb = data[startIdx + 2];
  const sa = data[startIdx + 3];

  const [fr, fg, fb] = hexToRgba(fillHex);
  const fa = Math.round(Math.max(0, Math.min(1, fillAlpha)) * 255);
  if (Math.abs(sr - fr) <= 2 && Math.abs(sg - fg) <= 2 && Math.abs(sb - fb) <= 2 && Math.abs(sa - fa) <= 2) {
    return false;
  }

  const tol = Math.max(0, Math.min(255, tolerance));
  const matches = (idx: number) =>
    Math.abs(data[idx] - sr) <= tol &&
    Math.abs(data[idx + 1] - sg) <= tol &&
    Math.abs(data[idx + 2] - sb) <= tol &&
    Math.abs(data[idx + 3] - sa) <= tol;

  const visited = new Uint8Array(w * h);
  const stack = new Int32Array(w * h * 2);
  let sp = 0;
  stack[sp++] = sx;
  stack[sp++] = sy;

  while (sp > 0) {
    const cy = stack[--sp];
    const cx = stack[--sp];
    if (cx < 0 || cx >= w || cy < 0 || cy >= h) continue;
    let lx = cx;
    while (lx >= 0 && !visited[cy * w + lx] && matches((cy * w + lx) * 4)) {
      lx--;
    }
    lx++;
    let rx = cx;
    while (rx < w && !visited[cy * w + rx] && matches((cy * w + rx) * 4)) {
      rx++;
    }
    rx--;

    let spanUp = false;
    let spanDown = false;
    for (let x = lx; x <= rx; x++) {
      const pos = cy * w + x;
      visited[pos] = 1;
      const p4 = pos * 4;
      data[p4] = fr;
      data[p4 + 1] = fg;
      data[p4 + 2] = fb;
      data[p4 + 3] = fa;

      if (cy > 0) {
        const upPos = (cy - 1) * w + x;
        const upMatch = !visited[upPos] && matches(upPos * 4);
        if (!spanUp && upMatch) {
          stack[sp++] = x;
          stack[sp++] = cy - 1;
          spanUp = true;
        } else if (spanUp && !upMatch) {
          spanUp = false;
        }
      }
      if (cy < h - 1) {
        const dnPos = (cy + 1) * w + x;
        const dnMatch = !visited[dnPos] && matches(dnPos * 4);
        if (!spanDown && dnMatch) {
          stack[sp++] = x;
          stack[sp++] = cy + 1;
          spanDown = true;
        } else if (spanDown && !dnMatch) {
          spanDown = false;
        }
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  return true;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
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

  const lastWrittenRef = useRef<string>(node.content || '');
  const persistTimerRef = useRef<number | null>(null);
  const historyRef = useRef<ArtboardDocument[]>([]);
  const futureRef = useRef<ArtboardDocument[]>([]);
  const [histTick, setHistTick] = useState(0);

  // Sync when switching to another artboard node
  useEffect(() => {
    const raw = node.content || '';
    if (raw === lastWrittenRef.current) return;
    lastWrittenRef.current = raw;
    const parsed = parseArtboardJson(raw);
    docRef.current = parsed;
    setDoc(parsed);
    historyRef.current = [];
    futureRef.current = [];
    setHistTick((v) => v + 1);
  }, [node.id, node.content]);

  const flushPersist = useCallback(
    (targetDoc: ArtboardDocument = docRef.current) => {
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
      const serialized = serializeArtboardJson(targetDoc);
      if (serialized === lastWrittenRef.current) return;
      lastWrittenRef.current = serialized;
      updateNode(node.id, { content: serialized });
    },
    [node.id, updateNode],
  );

  const schedulePersist = useCallback(
    (targetDoc: ArtboardDocument) => {
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current);
      }
      persistTimerRef.current = window.setTimeout(() => {
        persistTimerRef.current = null;
        flushPersist(targetDoc);
      }, 280);
    },
    [flushPersist],
  );

  useEffect(() => {
    return () => {
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current);
        flushPersist(docRef.current);
      }
    };
  }, [flushPersist]);

  const commitDoc = useCallback(
    (next: ArtboardDocument, pushHistory = true) => {
      if (pushHistory) {
        historyRef.current.push(docRef.current);
        if (historyRef.current.length > MAX_HISTORY) historyRef.current.shift();
        futureRef.current = [];
        setHistTick((v) => v + 1);
      }
      docRef.current = next;
      setDoc(next);
      schedulePersist(next);
    },
    [schedulePersist],
  );

  const undo = useCallback(() => {
    const prev = historyRef.current.pop();
    if (!prev) return;
    futureRef.current.push(docRef.current);
    docRef.current = prev;
    setDoc(prev);
    setHistTick((v) => v + 1);
    schedulePersist(prev);
  }, [schedulePersist]);

  const redo = useCallback(() => {
    const next = futureRef.current.pop();
    if (!next) return;
    historyRef.current.push(docRef.current);
    docRef.current = next;
    setDoc(next);
    setHistTick((v) => v + 1);
    schedulePersist(next);
  }, [schedulePersist]);

  // Tool & studio state
  const [tool, setTool] = useState<ArtboardTool>('brush');
  const [brushPreset, setBrushPreset] = useState<BrushPreset>('soft');
  const [brushSize, setBrushSize] = useState(14);
  const [brushHardness, setBrushHardness] = useState(45);
  const [brushSmoothing, setBrushSmoothing] = useState(25);
  const [brushOpacity, setBrushOpacity] = useState(100);
  const [symmetryMode, setSymmetryMode] = useState<SymmetryMode>('none');
  const [color, setColor] = useState('#f59e0b');
  const [bgColorSwatch, setBgColorSwatch] = useState('#3b82f6');
  const [fillTolerance, setFillTolerance] = useState(32);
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

  // Viewport, grid & panels
  const viewportRef = useRef<HTMLDivElement>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [stampsOpen, setStampsOpen] = useState(false);
  const [stampCategory, setStampCategory] = useState<'map' | 'ornament'>('map');
  const [zoom, setZoom] = useState(0.75);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showGrid, setShowGrid] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const [showLayersPanel, setShowLayersPanel] = useState(true);
  const [renamingLayerId, setRenamingLayerId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [cursorCoords, setCursorCoords] = useState<{ x: number; y: number } | null>(null);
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

  // Offscreen per-layer pixel canvases
  const layerCanvasesRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const layerSyncedUrlsRef = useRef<Map<string, string>>(new Map());
  const shapePreviewRef = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const gradientPreviewRef = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

  const ensureLayerCanvas = useCallback((layer: ArtboardLayer): HTMLCanvasElement => {
    let canvas = layerCanvasesRef.current.get(layer.id);
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = layer.width;
      canvas.height = layer.height;
      layerCanvasesRef.current.set(layer.id, canvas);
    } else if (canvas.width !== layer.width || canvas.height !== layer.height) {
      canvas.width = layer.width;
      canvas.height = layer.height;
      layerSyncedUrlsRef.current.delete(layer.id);
    }
    return canvas;
  }, []);

  const renderComposite = useCallback(
    (targetDoc: ArtboardDocument = docRef.current) => {
      const display = displayCanvasRef.current;
      if (!display) return;
      if (display.width !== targetDoc.width || display.height !== targetDoc.height) {
        display.width = targetDoc.width;
        display.height = targetDoc.height;
      }
      const ctx = display.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, targetDoc.width, targetDoc.height);
      const bgFill = resolveArtboardBgFill(targetDoc.bgMode, targetDoc.bgColor);
      if (bgFill) {
        ctx.fillStyle = bgFill;
        ctx.fillRect(0, 0, targetDoc.width, targetDoc.height);
      } else {
        drawCheckerboard(ctx, targetDoc.width, targetDoc.height, 16);
      }

      for (const layer of targetDoc.layers) {
        if (!layer.visible) continue;
        const lc = layerCanvasesRef.current.get(layer.id);
        if (!lc) continue;
        drawLayerTransformed(ctx, lc, layer);
      }

      // Live gradient preview while dragging
      const gp = gradientPreviewRef.current;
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
          gradientMode,
          gp.x0,
          gp.y0,
          gp.x1,
          gp.y1,
          color,
          bgColorSwatch,
          gradientToTransparent,
          brushOpacity / 100,
          targetDoc.width,
          targetDoc.height,
        );
        ctx.restore();
        // Direction line indicator
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(gp.x0, gp.y0);
        ctx.lineTo(gp.x1, gp.y1);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(gp.x0, gp.y0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = bgColorSwatch;
        ctx.beginPath();
        ctx.arc(gp.x1, gp.y1, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Live shape preview while dragging
      const sp = shapePreviewRef.current;
      if (sp) {
        ctx.save();
        const sel = selectionRectRef.current;
        if (sel) {
          ctx.beginPath();
          ctx.rect(sel.x, sel.y, sel.width, sel.height);
          ctx.clip();
        }
        drawShapeOnContext(
          ctx,
          shapeKind,
          sp.x0,
          sp.y0,
          sp.x1,
          sp.y1,
          color,
          bgColorSwatch,
          brushSize,
          brushOpacity / 100,
          shapeFillMode,
        );
        ctx.restore();
      }
    },
    [bgColorSwatch, brushOpacity, brushSize, color, gradientMode, gradientToTransparent, shapeFillMode, shapeKind],
  );

  // Synchronize layer canvases from document dataUrls whenever doc updates
  useEffect(() => {
    let cancelled = false;
    const activeIds = new Set(doc.layers.map((l) => l.id));
    for (const key of Array.from(layerCanvasesRef.current.keys())) {
      if (!activeIds.has(key)) {
        layerCanvasesRef.current.delete(key);
        layerSyncedUrlsRef.current.delete(key);
      }
    }

    const pending: Promise<void>[] = [];
    for (const layer of doc.layers) {
      const lc = ensureLayerCanvas(layer);
      const synced = layerSyncedUrlsRef.current.get(layer.id);
      if (synced === layer.dataUrl) continue;
      const lctx = lc.getContext('2d');
      if (!lctx) continue;
      if (!layer.dataUrl) {
        lctx.clearRect(0, 0, lc.width, lc.height);
        layerSyncedUrlsRef.current.set(layer.id, '');
      } else {
        const expectedUrl = layer.dataUrl;
        pending.push(
          loadImageElement(expectedUrl)
            .then((img) => {
              if (cancelled) return;
              lctx.clearRect(0, 0, lc.width, lc.height);
              lctx.drawImage(img, 0, 0, lc.width, lc.height);
              layerSyncedUrlsRef.current.set(layer.id, expectedUrl);
            })
            .catch(() => {
              // ignore broken image data
            }),
        );
      }
    }

    if (pending.length === 0) {
      renderComposite(doc);
    } else {
      void Promise.all(pending).then(() => {
        if (!cancelled) renderComposite(docRef.current);
      });
    }

    return () => {
      cancelled = true;
    };
  }, [doc, ensureLayerCanvas, renderComposite]);

  const fitViewport = useCallback((w = docRef.current.width, h = docRef.current.height) => {
    const vp = viewportRef.current;
    if (!vp) return;
    const pad = 56;
    const availW = Math.max(200, vp.clientWidth - pad);
    const availH = Math.max(200, vp.clientHeight - pad);
    const fit = Math.min(availW / w, availH / h, 1);
    setZoom(Math.max(0.1, Math.min(4, Number(fit.toFixed(2)))));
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
    const el = displayCanvasRef.current;
    if (!el) return { x: 0, y: 0 };
    const r = el.getBoundingClientRect();
    const scaleX = docRef.current.width / Math.max(1, r.width);
    const scaleY = docRef.current.height / Math.max(1, r.height);
    return {
      x: (clientX - r.left) * scaleX,
      y: (clientY - r.top) * scaleY,
    };
  }, []);

  const commitActiveLayerPixels = useCallback(
    (layerId: string, snapshotBefore: ArtboardDocument) => {
      const lc = layerCanvasesRef.current.get(layerId);
      if (!lc) return;
      const nextUrl = lc.toDataURL('image/png');
      layerSyncedUrlsRef.current.set(layerId, nextUrl);
      const nextDoc: ArtboardDocument = {
        ...docRef.current,
        layers: docRef.current.layers.map((l) =>
          l.id === layerId ? { ...l, dataUrl: nextUrl } : l,
        ),
      };
      historyRef.current.push(snapshotBefore);
      if (historyRef.current.length > MAX_HISTORY) historyRef.current.shift();
      futureRef.current = [];
      setHistTick((v) => v + 1);
      docRef.current = nextDoc;
      setDoc(nextDoc);
      schedulePersist(nextDoc);
    },
    [schedulePersist],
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
      const img = await loadImageElement(dataUrl);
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
      if (!octx) return;
      octx.drawImage(img, 0, 0, targetW, targetH);
      const pngUrl = off.toDataURL('image/png');

      const newId = makeArtboardLayerId();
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
        dataUrl: pngUrl,
      };
      layerCanvasesRef.current.set(newId, off);
      layerSyncedUrlsRef.current.set(newId, pngUrl);

      commitDoc({
        ...d,
        activeLayerId: newId,
        layers: [...d.layers, newLayer],
      });
      setTool('move');
      showToast(t(lang, 'Изображение добавлено на новый слой'));
    },
    [commitDoc, lang, showToast],
  );

  // Stamp a crisp scalable vector map symbol or book ornament onto a new centered layer
  const insertVectorStamp = useCallback(
    async (asset: VectorAsset) => {
      const d = docRef.current;
      const maxW = Math.max(96, Math.round(Math.min(d.width * 0.55, asset.category === 'ornament' ? 520 : 320)));
      const targetW = maxW;
      const targetH = Math.max(36, Math.round(targetW / asset.aspect));
      const svgUrl = buildVectorDataUrl(asset, color, targetW, targetH);
      const img = await loadImageElement(svgUrl);

      const off = document.createElement('canvas');
      off.width = targetW;
      off.height = targetH;
      const octx = off.getContext('2d');
      if (!octx) return;
      octx.drawImage(img, 0, 0, targetW, targetH);
      const pngUrl = off.toDataURL('image/png');

      const newId = makeArtboardLayerId();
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
        dataUrl: pngUrl,
      };
      layerCanvasesRef.current.set(newId, off);
      layerSyncedUrlsRef.current.set(newId, pngUrl);

      commitDoc({
        ...d,
        activeLayerId: newId,
        layers: [...d.layers, newLayer],
      });
      setStampsOpen(false);
      setTool('move');
      showToast(t(lang, 'Штамп добавлен на новый слой'));
    },
    [color, commitDoc, lang, showToast],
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
      if (!octx) return;
      octx.save();
      octx.translate(-sel.x, -sel.y);
      drawLayerTransformed(octx, lc, { ...layer, opacity: 1, blendMode: 'source-over' });
      octx.restore();
      const clipUrl = out.toDataURL('image/png');
      selectionClipRef.current = { dataUrl: clipUrl, width: sel.width, height: sel.height, x: sel.x, y: sel.y };
      setHasSelectionClip(true);

      if (cutAfter && !layer.locked) {
        const lctx = lc.getContext('2d');
        if (lctx) {
          const snapshot = docRef.current;
          lctx.save();
          applySelectionClipToLayer(lctx, sel, layer);
          lctx.clearRect(0, 0, lc.width, lc.height);
          lctx.restore();
          renderComposite(docRef.current);
          commitActiveLayerPixels(layer.id, snapshot);
        }
        showToast(t(lang, 'Выделенная область вырезана'));
      } else {
        showToast(t(lang, 'Выделенная область скопирована'));
      }
    },
    [commitActiveLayerPixels, ensureLayerCanvas, lang, renderComposite, showToast],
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
    const snapshot = docRef.current;
    lctx.save();
    applySelectionClipToLayer(lctx, sel, layer);
    lctx.clearRect(0, 0, lc.width, lc.height);
    lctx.restore();
    renderComposite(docRef.current);
    commitActiveLayerPixels(layer.id, snapshot);
    showToast(t(lang, 'Выделение очищено'));
  }, [commitActiveLayerPixels, ensureLayerCanvas, lang, renderComposite, showToast]);

  const fillSelectionPixels = useCallback(() => {
    const sel = selectionRectRef.current;
    const layer = docRef.current.layers.find((l) => l.id === docRef.current.activeLayerId);
    if (!sel || !layer || layer.locked) return;
    const lc = ensureLayerCanvas(layer);
    const lctx = lc.getContext('2d');
    if (!lctx) return;
    const snapshot = docRef.current;
    lctx.save();
    applySelectionClipToLayer(lctx, sel, layer);
    lctx.globalAlpha = brushOpacity / 100;
    lctx.fillStyle = color;
    lctx.fillRect(0, 0, lc.width, lc.height);
    lctx.restore();
    renderComposite(docRef.current);
    commitActiveLayerPixels(layer.id, snapshot);
  }, [brushOpacity, color, commitActiveLayerPixels, ensureLayerCanvas, renderComposite]);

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

  // Pointer interaction refs
  const pointerStateRef = useRef<
    | null
    | { kind: 'pan'; sx: number; sy: number; ox: number; oy: number }
    | { kind: 'draw'; layerId: string; lastCanvasX: number; lastCanvasY: number; snapshot: ArtboardDocument }
    | { kind: 'shape'; layerId: string; x0: number; y0: number; snapshot: ArtboardDocument }
    | { kind: 'gradient'; layerId: string; x0: number; y0: number; snapshot: ArtboardDocument }
    | { kind: 'marquee'; x0: number; y0: number }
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

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 1 || spacePressed) {
      e.preventDefault();
      pointerStateRef.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y };
      return;
    }
    if (e.button !== 0) return;

    const pt = clientToCanvas(e.clientX, e.clientY);
    const layer = docRef.current.layers.find((l) => l.id === docRef.current.activeLayerId) ?? docRef.current.layers[0];
    if (!layer) return;

    if (tool === 'eyedropper') {
      const display = displayCanvasRef.current;
      const dctx = display?.getContext('2d');
      if (dctx) {
        const px = Math.max(0, Math.min(docRef.current.width - 1, Math.floor(pt.x)));
        const py = Math.max(0, Math.min(docRef.current.height - 1, Math.floor(pt.y)));
        const p = dctx.getImageData(px, py, 1, 1).data;
        const picked = rgbaToHex(p[0], p[1], p[2]);
        if (e.altKey) {
          setBgColorSwatch(picked);
        } else {
          setColor(picked);
        }
        showToast(`${t(lang, 'Цвет выбран')}: ${picked}`);
      }
      return;
    }

    if (tool === 'crop') return;

    if (tool === 'marquee') {
      setSelectionRect(null);
      pointerStateRef.current = { kind: 'marquee', x0: pt.x, y0: pt.y };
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
        snapshot: docRef.current,
      };
      return;
    }

    const lc = ensureLayerCanvas(layer);
    const lctx = lc.getContext('2d');
    if (!lctx) return;

    if (tool === 'fill') {
      const local = canvasToLayerLocal(pt.x, pt.y, layer);
      const snapshot = docRef.current;
      if (floodFillCanvas(lctx, local.x, local.y, color, brushOpacity / 100, fillTolerance)) {
        renderComposite(docRef.current);
        commitActiveLayerPixels(layer.id, snapshot);
      }
      return;
    }

    if (tool === 'gradient') {
      gradientPreviewRef.current = { x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y };
      pointerStateRef.current = {
        kind: 'gradient',
        layerId: layer.id,
        x0: pt.x,
        y0: pt.y,
        snapshot: docRef.current,
      };
      renderComposite(docRef.current);
      return;
    }

    if (tool === 'brush' || tool === 'eraser') {
      const snapshot = docRef.current;
      const d = docRef.current;
      const symPts = getSymmetryPoints(pt.x, pt.y, symmetryMode, d.width, d.height);
      lctx.save();
      applySelectionClipToLayer(lctx, selectionRectRef.current, layer);
      if (tool === 'eraser') {
        lctx.globalCompositeOperation = 'destination-out';
        for (const sp of symPts) {
          const lp = canvasToLayerLocal(sp.x, sp.y, layer);
          paintBrushDab(lctx, 'soft', lp.x, lp.y, brushSize, '#000000', brushOpacity / 100, brushHardness);
        }
      } else if (brushPreset !== 'smudge') {
        for (const sp of symPts) {
          const lp = canvasToLayerLocal(sp.x, sp.y, layer);
          paintBrushDab(lctx, brushPreset, lp.x, lp.y, brushSize, color, brushOpacity / 100, brushHardness);
        }
      }
      lctx.restore();
      renderComposite(docRef.current);
      pointerStateRef.current = {
        kind: 'draw',
        layerId: layer.id,
        lastCanvasX: pt.x,
        lastCanvasY: pt.y,
        snapshot,
      };
      return;
    }

    if (tool === 'shape') {
      shapePreviewRef.current = { x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y };
      pointerStateRef.current = {
        kind: 'shape',
        layerId: layer.id,
        x0: pt.x,
        y0: pt.y,
        snapshot: docRef.current,
      };
    }
  };

  // Global pointer move / up
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const pt = clientToCanvas(e.clientX, e.clientY);
      setCursorCoords({ x: Math.round(pt.x), y: Math.round(pt.y) });
      const st = pointerStateRef.current;
      if (!st) return;

      if (st.kind === 'pan') {
        setPan({ x: st.ox + (e.clientX - st.sx), y: st.oy + (e.clientY - st.sy) });
        return;
      }

      if (st.kind === 'marquee') {
        const d = docRef.current;
        const x = Math.min(st.x0, pt.x);
        const y = Math.min(st.y0, pt.y);
        const w = Math.abs(pt.x - st.x0);
        const h = Math.abs(pt.y - st.y0);
        if (w >= 4 && h >= 4) {
          setSelectionRect(clampCropRect({ x, y, width: w, height: h }, d.width, d.height));
        }
        return;
      }

      if (st.kind === 'draw') {
        const d = docRef.current;
        const layer = d.layers.find((l) => l.id === st.layerId);
        const lc = layerCanvasesRef.current.get(st.layerId);
        const lctx = lc?.getContext('2d');
        if (!layer || !lctx) return;

        // Smooth stabilizer
        const smoothFactor = brushSmoothing > 0 ? 1 - (brushSmoothing / 100) * 0.85 : 1;
        const nextX = st.lastCanvasX + (pt.x - st.lastCanvasX) * smoothFactor;
        const nextY = st.lastCanvasY + (pt.y - st.lastCanvasY) * smoothFactor;

        const prevSyms = getSymmetryPoints(st.lastCanvasX, st.lastCanvasY, symmetryMode, d.width, d.height);
        const nextSyms = getSymmetryPoints(nextX, nextY, symmetryMode, d.width, d.height);

        lctx.save();
        applySelectionClipToLayer(lctx, selectionRectRef.current, layer);
        for (let i = 0; i < prevSyms.length; i++) {
          const lp0 = canvasToLayerLocal(prevSyms[i].x, prevSyms[i].y, layer);
          const lp1 = canvasToLayerLocal(nextSyms[i].x, nextSyms[i].y, layer);
          if (tool === 'eraser') {
            lctx.globalCompositeOperation = 'destination-out';
            paintBrushSegment(lctx, 'soft', lp0.x, lp0.y, lp1.x, lp1.y, brushSize, '#000000', brushOpacity / 100, brushHardness);
          } else if (brushPreset === 'smudge') {
            smudgeSegment(lctx, lp0.x, lp0.y, lp1.x, lp1.y, brushSize, brushOpacity / 100);
          } else {
            paintBrushSegment(lctx, brushPreset, lp0.x, lp0.y, lp1.x, lp1.y, brushSize, color, brushOpacity / 100, brushHardness);
          }
        }
        lctx.restore();
        st.lastCanvasX = nextX;
        st.lastCanvasY = nextY;
        renderComposite(docRef.current);
        return;
      }

      if (st.kind === 'gradient') {
        gradientPreviewRef.current = { x0: st.x0, y0: st.y0, x1: pt.x, y1: pt.y };
        renderComposite(docRef.current);
        return;
      }

      if (st.kind === 'shape') {
        let x1 = pt.x;
        let y1 = pt.y;
        if (e.shiftKey) {
          const dx = x1 - st.x0;
          const dy = y1 - st.y0;
          const side = Math.max(Math.abs(dx), Math.abs(dy));
          x1 = st.x0 + Math.sign(dx || 1) * side;
          y1 = st.y0 + Math.sign(dy || 1) * side;
        }
        shapePreviewRef.current = { x0: st.x0, y0: st.y0, x1, y1 };
        renderComposite(docRef.current);
        return;
      }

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
        renderComposite(nextDoc);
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
          const ratioEntry = ARTBOARD_CROP_RATIOS.find((r) => r.id === cropRatioId);
          if (ratioEntry?.ratio) {
            const constrained = constrainCropRectAspect({ x, y, width, height }, ratioEntry.ratio, d.width, d.height);
            setCropRect(constrained);
            return;
          }
        }
        setCropRect(clampCropRect({ x, y, width, height }, d.width, d.height));
      }
    };

    const onUp = () => {
      const st = pointerStateRef.current;
      pointerStateRef.current = null;
      if (!st) return;

      if (st.kind === 'draw') {
        commitActiveLayerPixels(st.layerId, st.snapshot);
      } else if (st.kind === 'gradient') {
        const gp = gradientPreviewRef.current;
        gradientPreviewRef.current = null;
        if (gp) {
          const layer = docRef.current.layers.find((l) => l.id === st.layerId);
          const lc = layerCanvasesRef.current.get(st.layerId);
          const lctx = lc?.getContext('2d');
          if (layer && lc && lctx) {
            const p0 = canvasToLayerLocal(gp.x0, gp.y0, layer);
            const p1 = canvasToLayerLocal(gp.x1, gp.y1, layer);
            lctx.save();
            applySelectionClipToLayer(lctx, selectionRectRef.current, layer);
            drawGradientOnContext(
              lctx,
              gradientMode,
              p0.x,
              p0.y,
              p1.x,
              p1.y,
              color,
              bgColorSwatch,
              gradientToTransparent,
              brushOpacity / 100,
              lc.width,
              lc.height,
            );
            lctx.restore();
            renderComposite(docRef.current);
            commitActiveLayerPixels(st.layerId, st.snapshot);
          }
        }
      } else if (st.kind === 'shape') {
        const sp = shapePreviewRef.current;
        shapePreviewRef.current = null;
        if (sp) {
          const layer = docRef.current.layers.find((l) => l.id === st.layerId);
          const lc = layerCanvasesRef.current.get(st.layerId);
          const lctx = lc?.getContext('2d');
          if (layer && lctx) {
            const p0 = canvasToLayerLocal(sp.x0, sp.y0, layer);
            const p1 = canvasToLayerLocal(sp.x1, sp.y1, layer);
            lctx.save();
            applySelectionClipToLayer(lctx, selectionRectRef.current, layer);
            drawShapeOnContext(
              lctx,
              shapeKind,
              p0.x,
              p0.y,
              p1.x,
              p1.y,
              color,
              bgColorSwatch,
              brushSize,
              brushOpacity / 100,
              shapeFillMode,
            );
            lctx.restore();
            renderComposite(docRef.current);
            commitActiveLayerPixels(st.layerId, st.snapshot);
          }
        }
      } else if (st.kind === 'transform') {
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
            const prevCanvas = layerCanvasesRef.current.get(st.layerId);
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
              layerCanvasesRef.current.set(st.layerId, resized);
              const nextUrl = resized.toDataURL('image/png');
              layerSyncedUrlsRef.current.set(st.layerId, nextUrl);
              const bakedDoc: ArtboardDocument = {
                ...docRef.current,
                layers: docRef.current.layers.map((l) =>
                  l.id === st.layerId ? { ...l, dataUrl: nextUrl } : l,
                ),
              };
              docRef.current = bakedDoc;
              setDoc(bakedDoc);
            }
          }
          historyRef.current.push(st.snapshot);
          if (historyRef.current.length > MAX_HISTORY) historyRef.current.shift();
          futureRef.current = [];
          setHistTick((v) => v + 1);
          schedulePersist(docRef.current);
        }
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [
    bgColorSwatch,
    brushHardness,
    brushOpacity,
    brushPreset,
    brushSize,
    brushSmoothing,
    clientToCanvas,
    color,
    commitActiveLayerPixels,
    cropRatioId,
    gradientMode,
    gradientToTransparent,
    renderComposite,
    schedulePersist,
    shapeFillMode,
    shapeKind,
    symmetryMode,
    tool,
  ]);

  // Wheel zoom (Ctrl + Wheel)
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        setZoom((z) => Math.max(0.1, Math.min(6, Number((z * factor).toFixed(3)))));
      }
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
    const copy: ArtboardLayer = {
      ...cur,
      id,
      name: `${cur.name} (${t(lang, 'копия')})`,
    };
    const nextLayers = [...d.layers];
    nextLayers.splice(idx + 1, 0, copy);
    commitDoc({ ...d, activeLayerId: id, layers: nextLayers });
    showToast(t(lang, 'Слой продублирован'));
  }, [commitDoc, lang, showToast]);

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
      const mod = e.ctrlKey || e.metaKey;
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
        else if (e.code === 'BracketLeft') setBrushSize((s) => Math.max(1, s - 4));
        else if (e.code === 'BracketRight') setBrushSize((s) => Math.min(180, s + 4));
        else if (e.key === 'Escape') {
          if (tool === 'crop') setTool('move');
          setSelectionRect(null);
          setTextDraft(null);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [clearSelectionPixels, copySelection, duplicateActiveLayer, redo, swapColors, tool, undo]);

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
    layerCanvasesRef.current.set(newId, out);
    layerSyncedUrlsRef.current.set(newId, pngUrl);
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
      const pngUrl = out.toDataURL('image/png');
      layerCanvasesRef.current.set(activeLayer.id, out);
      layerSyncedUrlsRef.current.set(activeLayer.id, pngUrl);
      commitDoc({
        ...d,
        layers: d.layers.map((l) =>
          l.id === activeLayer.id
            ? { ...l, x: rect.x, y: rect.y, width: rect.width, height: rect.height, rotation: 0, dataUrl: pngUrl }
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
      const pngUrl = out.toDataURL('image/png');
      layerCanvasesRef.current.set(layer.id, out);
      layerSyncedUrlsRef.current.set(layer.id, pngUrl);
      return {
        ...layer,
        x: 0,
        y: 0,
        width: rect.width,
        height: rect.height,
        rotation: 0,
        dataUrl: pngUrl,
      };
    });

    commitDoc({
      ...d,
      width: rect.width,
      height: rect.height,
      layers: nextLayers,
    });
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

    const mergedUrl = out.toDataURL('image/png');
    layerCanvasesRef.current.set(lower.id, out);
    layerSyncedUrlsRef.current.set(lower.id, mergedUrl);
    const mergedLayer: ArtboardLayer = {
      ...lower,
      x: 0,
      y: 0,
      width: d.width,
      height: d.height,
      rotation: 0,
      opacity: 1,
      blendMode: 'source-over',
      dataUrl: mergedUrl,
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

    const flatUrl = out.toDataURL('image/png');
    const newId = makeArtboardLayerId();
    layerCanvasesRef.current.set(newId, out);
    layerSyncedUrlsRef.current.set(newId, flatUrl);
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
      dataUrl: flatUrl,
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
    layerSyncedUrlsRef.current.set(activeLayer.id, '');
    commitDoc({
      ...docRef.current,
      layers: docRef.current.layers.map((l) =>
        l.id === activeLayer.id ? { ...l, dataUrl: '' } : l,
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
      const url = out.toDataURL('image/png');
      layerCanvasesRef.current.set(activeLayer.id, out);
      layerSyncedUrlsRef.current.set(activeLayer.id, url);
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
                dataUrl: url,
              }
            : l,
        ),
      });
      return;
    }
    const src = ensureLayerCanvas(activeLayer);
    const out = document.createElement('canvas');
    out.width = op === 'rot90' ? src.height : src.width;
    out.height = op === 'rot90' ? src.width : src.height;
    const octx = out.getContext('2d');
    if (!octx) return;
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
    const url = out.toDataURL('image/png');
    layerCanvasesRef.current.set(activeLayer.id, out);
    layerSyncedUrlsRef.current.set(activeLayer.id, url);
    commitDoc({
      ...d,
      layers: d.layers.map((l) =>
        l.id === activeLayer.id ? { ...l, width: out.width, height: out.height, dataUrl: url } : l,
      ),
    });
  };

  // Filters & Color Adjustments modal lifecycle
  const openFiltersModal = () => {
    if (!activeLayer || activeLayer.locked) {
      showToast(t(lang, 'Активный слой заблокирован'));
      return;
    }
    const src = ensureLayerCanvas(activeLayer);
    // Build fast thumbnail canvas (max 440px side) for 60fps real-time preview
    const maxSide = 440;
    const scale = Math.min(1, maxSide / Math.max(src.width, src.height, 1));
    const tw = Math.max(16, Math.round(src.width * scale));
    const th = Math.max(16, Math.round(src.height * scale));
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
    });
    return () => window.cancelAnimationFrame(handle);
  }, [filtersModalOpen, filterParams]);

  const applyFiltersToActiveLayer = () => {
    if (!activeLayer || activeLayer.locked) return;
    if (!hasActiveFilters(filterParams)) {
      setFiltersModalOpen(false);
      return;
    }
    const src = ensureLayerCanvas(activeLayer);
    const filtered = applyFiltersToCanvas(src, filterParams);
    const nextUrl = filtered.toDataURL('image/png');
    layerCanvasesRef.current.set(activeLayer.id, filtered);
    layerSyncedUrlsRef.current.set(activeLayer.id, nextUrl);
    commitDoc({
      ...docRef.current,
      layers: docRef.current.layers.map((l) =>
        l.id === activeLayer.id ? { ...l, dataUrl: nextUrl } : l,
      ),
    });
    setFiltersModalOpen(false);
    showToast(t(lang, 'Фильтры применены к слою'));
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
        const url = layer.dataUrl ? out.toDataURL('image/png') : '';
        layerCanvasesRef.current.set(layer.id, out);
        layerSyncedUrlsRef.current.set(layer.id, url);
        return {
          ...layer,
          x: Math.round(layer.x * sx),
          y: Math.round(layer.y * sy),
          width: nw,
          height: nh,
          dataUrl: url,
        };
      });
      commitDoc({
        ...d,
        width: targetW,
        height: targetH,
        layers: nextLayers,
      });
    }
    setSelectionRect(null);
    setResizeModalOpen(false);
    requestAnimationFrame(() => fitViewport(targetW, targetH));
    showToast(`${t(lang, 'Размер холста')}: ${targetW} × ${targetH} px`);
  };

  // Render flat export dataUrl with chosen format, quality, scale & matte
  const renderExportDataUrl = useCallback(
    (fmt: ArtboardExportFormat, qualityPct: number, scale = 1, matte = '#ffffff') => {
      const d = docRef.current;
      const outW = Math.max(16, Math.round(d.width * scale));
      const outH = Math.max(16, Math.round(d.height * scale));
      const out = document.createElement('canvas');
      out.width = outW;
      out.height = outH;
      const octx = out.getContext('2d');
      if (!octx) return { dataUrl: '', bytes: 0, w: outW, h: outH };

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
        const lc = layerCanvasesRef.current.get(layer.id);
        if (!lc) continue;
        drawLayerTransformed(octx, lc, layer);
      }
      octx.restore();

      const mime = exportMimeForFormat(fmt);
      const q = clampArtboardQuality(qualityPct) / 100;
      const dataUrl = fmt === 'png' ? out.toDataURL(mime) : out.toDataURL(mime, q);
      return { dataUrl, bytes: estimateDataUrlBytes(dataUrl), w: outW, h: outH };
    },
    [],
  );

  useEffect(() => {
    if (!exportModalOpen) return;
    const res = renderExportDataUrl(exportFormat, exportQuality, exportScale, exportMatte);
    setExportPreview(res);
  }, [exportModalOpen, exportFormat, exportQuality, exportScale, exportMatte, renderExportDataUrl, doc]);

  const performDiskExport = async (fmt: ArtboardExportFormat, qualityPct: number, scale = 1, matte = '#ffffff') => {
    setExportBusy(true);
    try {
      const res = renderExportDataUrl(fmt, qualityPct, scale, matte);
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
      const res = renderExportDataUrl(fmt, qualityPct, scale, matte);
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

  const canUndo = historyRef.current.length > 0;
  const canRedo = futureRef.current.length > 0;
  void histTick;

  const toolButtons: Array<{ id: ArtboardTool; icon: typeof Move; label: string; key: string }> = [
    { id: 'move', icon: Move, label: 'Перемещение и трансформация', key: 'V' },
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

  return (
    <div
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
          <div className="flex items-center gap-0.5 bg-paper-surface dark:bg-white/5 p-0.5 rounded-lg border border-border-light dark:border-white/10">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.1, Number((z / 1.2).toFixed(2))))}
              className="p-1.5 rounded-md hover:bg-paper-elevated dark:hover:bg-white/10"
              title={t(lang, 'Отдалить')}
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="px-1.5 text-[11px] font-mono tabular-nums hover:text-accent"
              title="100%"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(6, Number((z * 1.2).toFixed(2))))}
              className="p-1.5 rounded-md hover:bg-paper-elevated dark:hover:bg-white/10"
              title={t(lang, 'Приблизить')}
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => fitViewport()}
              className="p-1.5 rounded-md hover:bg-paper-elevated dark:hover:bg-white/10"
              title={t(lang, 'По размеру окна')}
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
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
          <label className="flex items-center gap-1.5">
            <span className="text-[11px] text-ink-tertiary dark:text-zinc-400">{t(lang, 'Размер')}</span>
            <input
              type="range"
              min={1}
              max={180}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-20 accent-amber-500"
            />
            <span className="text-[10px] font-mono tabular-nums w-8">{brushSize}px</span>
          </label>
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
                  renderComposite(nextDoc);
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
        {tool !== 'move' && tool !== 'crop' && tool !== 'eraser' && (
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
        {/* Left Tool Rail (10 pro tools — compact so all 10 fit on standard 1366x768+ screens without scroll) */}
        <div className="w-11 border-r border-border-light dark:border-white/10 bg-paper dark:bg-[#1a1918] flex flex-col items-center py-1.5 gap-0.5 shrink-0 z-10 overflow-y-auto no-scrollbar">
          {toolButtons.map((tb) => {
            const Icon = tb.icon;
            const active = tool === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => setTool(tb.id)}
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
          onPointerDown={(e) => {
            if (e.target === e.currentTarget && (e.button === 1 || spacePressed || tool === 'move')) {
              pointerStateRef.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y };
            }
          }}
        >
          <div
            className="relative shadow-[0_24px_70px_-16px_rgba(0,0,0,0.65)] ring-1 ring-black/15 dark:ring-white/15"
            style={{
              width: doc.width * zoom,
              height: doc.height * zoom,
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0)`,
            }}
          >
            <canvas
              ref={displayCanvasRef}
              onPointerDown={handleCanvasPointerDown}
              style={{
                width: doc.width * zoom,
                height: doc.height * zoom,
                imageRendering: zoom >= 2.5 ? 'pixelated' : 'auto',
                cursor: spacePressed
                  ? 'grab'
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
              className="block touch-none"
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

            {/* Symmetry Guide Axes */}
            {(tool === 'brush' || tool === 'eraser') && symmetryMode !== 'none' && (
              <div className="absolute inset-0 pointer-events-none z-10">
                {(symmetryMode === 'x' || symmetryMode === 'quad') && (
                  <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px border-l border-dashed border-cyan-400/80 shadow-[0_0_6px_rgba(34,211,238,0.6)]" />
                )}
                {(symmetryMode === 'y' || symmetryMode === 'quad') && (
                  <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-px border-t border-dashed border-cyan-400/80 shadow-[0_0_6px_rgba(34,211,238,0.6)]" />
                )}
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
                className="absolute border-[1.5px] border-dashed border-amber-400 shadow-[0_0_0_1px_rgba(0,0,0,0.45)] cursor-move z-20"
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

          <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between gap-3 text-[10px] text-ink-tertiary dark:text-zinc-500 pointer-events-none">
            <span className="truncate min-w-0">
              {t(lang, 'Колесо + Ctrl — масштаб · Пробел + мышь — панорама · X — цвета · Ctrl+J — дубль слоя · Ctrl+V — фото')}
            </span>
            <span className="font-mono tabular-nums shrink-0 whitespace-nowrap">
              {cursorCoords ? `X: ${cursorCoords.x}  Y: ${cursorCoords.y}` : `${doc.width} × ${doc.height}`}
            </span>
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
                      renderComposite(nextDoc);
                      schedulePersist(nextDoc);
                    }}
                    className="flex-1 min-w-0 accent-amber-500"
                  />
                  <span className="text-[10px] font-mono tabular-nums w-9 text-right shrink-0">
                    {Math.round(activeLayer.opacity * 100)}%
                  </span>
                </label>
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
                      {layer.dataUrl && (
                        <img
                          src={layer.dataUrl}
                          alt=""
                          className="max-w-full max-h-full object-contain"
                          draggable={false}
                        />
                      )}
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
                    onClick={applyFiltersToActiveLayer}
                    className="btn btn-primary text-xs flex items-center gap-1.5"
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
