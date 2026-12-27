import type { Node } from '../types/index.ts';

export type ArtboardExportFormat = 'png' | 'jpeg' | 'webp';

export type ArtboardBlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'soft-light'
  | 'hard-light'
  | 'difference'
  | 'color'
  | 'hue'
  | 'saturation';

export type ArtboardBgMode = 'transparent' | 'white' | 'black' | 'custom';

export interface ArtboardLayer {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  blendMode: ArtboardBlendMode;
  locked?: boolean;
  /** Lock transparent pixels so painting/shading stays strictly inside existing opaque pixels */
  alphaLock?: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Optional layer rotation in degrees (-180..180) */
  rotation?: number;
  /** Binary PNG asset filename stored in `<projectId>_assets/` on desktop (keeps project JSON tiny & zero-freeze!) */
  assetPath?: string;
  /** Monotonic revision counter bumped whenever the deterministic `assetPath` file is updated on disk */
  assetRev?: number;
  /** Lossless PNG data URL of this layer's pixel buffer (used in web mode / legacy projects), or empty string */
  dataUrl: string;
}

export function getLayerSourceKey(layer: Pick<ArtboardLayer, 'assetPath' | 'assetRev' | 'dataUrl'>): string {
  if (layer.assetPath) {
    return `asset:${layer.assetPath}#${layer.assetRev ?? 0}`;
  }
  return layer.dataUrl || '';
}

export function layerHasPixelSource(layer: Pick<ArtboardLayer, 'assetPath' | 'dataUrl'>): boolean {
  return Boolean(layer.assetPath || layer.dataUrl);
}

export interface ArtboardDocument {
  version: 1;
  width: number;
  height: number;
  bgMode: ArtboardBgMode;
  bgColor: string;
  exportFormat: ArtboardExportFormat;
  exportQuality: number;
  activeLayerId: string;
  layers: ArtboardLayer[];
}

export interface ArtboardPreset {
  id: string;
  label: string;
  width: number;
  height: number;
}

export interface ArtboardCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ArtboardCropRatioId = 'free' | '1:1' | '16:9' | '4:3' | '2:3';

export const ARTBOARD_MIN_DIM = 32;
export const ARTBOARD_MAX_DIM = 4096;

export const ARTBOARD_PRESETS: ArtboardPreset[] = [
  { id: 'fhd', label: 'Full HD (16:9)', width: 1920, height: 1080 },
  { id: 'square', label: 'Квадрат (1:1)', width: 1080, height: 1080 },
  { id: 'cover', label: 'Обложка книги', width: 1600, height: 2560 },
  { id: 'hd', label: 'HD (16:9)', width: 1280, height: 720 },
  { id: 'qhd', label: '2K QHD', width: 2560, height: 1440 },
  { id: 'sketch', label: 'Эскиз (4:3)', width: 800, height: 600 },
];

export const ARTBOARD_EXPORT_FORMATS: Array<{
  id: ArtboardExportFormat;
  ext: string;
  label: string;
  mime: string;
  supportsAlpha: boolean;
  supportsQuality: boolean;
}> = [
  { id: 'png', ext: 'png', label: 'PNG', mime: 'image/png', supportsAlpha: true, supportsQuality: false },
  { id: 'jpeg', ext: 'jpg', label: 'JPEG', mime: 'image/jpeg', supportsAlpha: false, supportsQuality: true },
  { id: 'webp', ext: 'webp', label: 'WebP', mime: 'image/webp', supportsAlpha: true, supportsQuality: true },
];

export const ARTBOARD_BLEND_MODES: Array<{ id: ArtboardBlendMode; label: string }> = [
  { id: 'source-over', label: 'Обычный' },
  { id: 'multiply', label: 'Умножение' },
  { id: 'screen', label: 'Экран' },
  { id: 'overlay', label: 'Перекрытие' },
  { id: 'darken', label: 'Затемнение' },
  { id: 'lighten', label: 'Осветление' },
  { id: 'soft-light', label: 'Мягкий свет' },
  { id: 'hard-light', label: 'Жёсткий свет' },
  { id: 'difference', label: 'Разница' },
  { id: 'color', label: 'Цветность' },
  { id: 'hue', label: 'Тон' },
  { id: 'saturation', label: 'Насыщенность' },
];

export const ARTBOARD_CROP_RATIOS: Array<{ id: ArtboardCropRatioId; label: string; ratio: number | null }> = [
  { id: 'free', label: 'Свободно', ratio: null },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '2:3', label: '2:3', ratio: 2 / 3 },
];

const VALID_BLEND_MODES = new Set<string>(ARTBOARD_BLEND_MODES.map((m) => m.id));

export function makeArtboardLayerId(): string {
  return `layer_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function clampArtboardDimension(val: number, fallback = 1280): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(ARTBOARD_MIN_DIM, Math.min(ARTBOARD_MAX_DIM, Math.round(val)));
}

export function clampArtboardQuality(val: number, fallback = 92): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(10, Math.min(100, Math.round(val)));
}

export function normalizeExportFormat(raw: unknown): ArtboardExportFormat {
  if (raw === 'jpeg' || raw === 'jpg') return 'jpeg';
  if (raw === 'webp') return 'webp';
  return 'png';
}

export function normalizeBlendMode(raw: unknown): ArtboardBlendMode {
  if (typeof raw === 'string' && VALID_BLEND_MODES.has(raw)) {
    return raw as ArtboardBlendMode;
  }
  return 'source-over';
}

export function normalizeBgMode(raw: unknown): ArtboardBgMode {
  if (raw === 'white' || raw === 'black' || raw === 'custom') return raw;
  return 'transparent';
}

export function resolveArtboardBgFill(bgMode: ArtboardBgMode, bgColor: string): string | null {
  if (bgMode === 'transparent') return null;
  if (bgMode === 'white') return '#ffffff';
  if (bgMode === 'black') return '#111113';
  return bgColor && /^#[0-9a-fA-F]{3,8}$/.test(bgColor.trim()) ? bgColor.trim() : '#ffffff';
}

export function createEmptyArtboardDocument(opts?: {
  width?: number;
  height?: number;
  bgMode?: ArtboardBgMode;
  bgColor?: string;
  exportFormat?: ArtboardExportFormat;
  exportQuality?: number;
  initialLayerName?: string;
}): ArtboardDocument {
  const width = clampArtboardDimension(opts?.width ?? 1280, 1280);
  const height = clampArtboardDimension(opts?.height ?? 720, 720);
  const bgMode = normalizeBgMode(opts?.bgMode ?? 'white');
  const bgColor = opts?.bgColor ?? '#ffffff';
  const exportFormat = normalizeExportFormat(opts?.exportFormat ?? 'png');
  const exportQuality = clampArtboardQuality(opts?.exportQuality ?? 92, 92);
  const layerId = makeArtboardLayerId();
  return {
    version: 1,
    width,
    height,
    bgMode,
    bgColor,
    exportFormat,
    exportQuality,
    activeLayerId: layerId,
    layers: [
      {
        id: layerId,
        name: opts?.initialLayerName || 'Слой 1',
        visible: true,
        opacity: 1,
        blendMode: 'source-over',
        locked: false,
        alphaLock: false,
        x: 0,
        y: 0,
        width,
        height,
        rotation: 0,
        dataUrl: '',
      },
    ],
  };
}

export function parseArtboardJson(raw: string): ArtboardDocument {
  if (!raw || !raw.trim()) {
    return createEmptyArtboardDocument();
  }
  try {
    const parsed = JSON.parse(raw) as Partial<ArtboardDocument>;
    const width = clampArtboardDimension(Number(parsed.width ?? 1280), 1280);
    const height = clampArtboardDimension(Number(parsed.height ?? 720), 720);
    const bgMode = normalizeBgMode(parsed.bgMode);
    const bgColor = typeof parsed.bgColor === 'string' && parsed.bgColor.trim() ? parsed.bgColor.trim() : '#ffffff';
    const exportFormat = normalizeExportFormat(parsed.exportFormat);
    const exportQuality = clampArtboardQuality(Number(parsed.exportQuality ?? 92), 92);

    const rawLayers: unknown[] = Array.isArray(parsed.layers) ? parsed.layers : [];
    const layers: ArtboardLayer[] = rawLayers
      .filter((l): l is Partial<ArtboardLayer> => Boolean(l && typeof l === 'object'))
      .map((l, idx) => ({
        id: typeof l.id === 'string' && l.id.trim() ? l.id : makeArtboardLayerId(),
        name: typeof l.name === 'string' && l.name.trim() ? l.name : `Слой ${idx + 1}`,
        visible: l.visible !== false,
        opacity: typeof l.opacity === 'number' && Number.isFinite(l.opacity)
          ? Math.max(0, Math.min(1, l.opacity))
          : 1,
        blendMode: normalizeBlendMode(l.blendMode),
        locked: Boolean(l.locked),
        alphaLock: Boolean(l.alphaLock),
        x: typeof l.x === 'number' && Number.isFinite(l.x) ? Math.round(l.x) : 0,
        y: typeof l.y === 'number' && Number.isFinite(l.y) ? Math.round(l.y) : 0,
        width: clampArtboardDimension(Number(l.width ?? width), width),
        height: clampArtboardDimension(Number(l.height ?? height), height),
        rotation: typeof l.rotation === 'number' && Number.isFinite(l.rotation)
          ? Math.max(-180, Math.min(180, Math.round(l.rotation)))
          : 0,
        ...(typeof l.assetPath === 'string' && l.assetPath.trim()
          ? {
              assetPath: l.assetPath.trim(),
              assetRev: typeof l.assetRev === 'number' && Number.isFinite(l.assetRev) ? Math.max(0, Math.round(l.assetRev)) : 1,
            }
          : {}),
        dataUrl: typeof l.dataUrl === 'string' ? l.dataUrl : '',
      }));

    if (layers.length === 0) {
      return createEmptyArtboardDocument({ width, height, bgMode, bgColor, exportFormat, exportQuality });
    }

    const activeLayerId =
      typeof parsed.activeLayerId === 'string' && layers.some((l) => l.id === parsed.activeLayerId)
        ? parsed.activeLayerId
        : layers[layers.length - 1].id;

    return {
      version: 1,
      width,
      height,
      bgMode,
      bgColor,
      exportFormat,
      exportQuality,
      activeLayerId,
      layers,
    };
  } catch {
    return createEmptyArtboardDocument();
  }
}

export function serializeArtboardJson(doc: ArtboardDocument): string {
  return JSON.stringify(doc);
}

export function clampCropRect(rect: ArtboardCropRect, canvasW: number, canvasH: number): ArtboardCropRect {
  const maxW = Math.max(1, Math.round(canvasW));
  const maxH = Math.max(1, Math.round(canvasH));
  const x = Math.max(0, Math.min(maxW - 1, Math.round(rect.x)));
  const y = Math.max(0, Math.min(maxH - 1, Math.round(rect.y)));
  const width = Math.max(16, Math.min(maxW - x, Math.round(rect.width)));
  const height = Math.max(16, Math.min(maxH - y, Math.round(rect.height)));
  return { x, y, width, height };
}

export function constrainCropRectAspect(
  rect: ArtboardCropRect,
  ratio: number | null,
  canvasW: number,
  canvasH: number,
): ArtboardCropRect {
  if (!ratio || !Number.isFinite(ratio) || ratio <= 0) {
    return clampCropRect(rect, canvasW, canvasH);
  }
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  let w = Math.max(16, Math.min(canvasW, rect.width));
  let h = Math.round(w / ratio);
  if (h > canvasH) {
    h = canvasH;
    w = Math.round(h * ratio);
  }
  if (w > canvasW) {
    w = canvasW;
    h = Math.round(w / ratio);
  }
  const x = Math.max(0, Math.min(canvasW - w, Math.round(cx - w / 2)));
  const y = Math.max(0, Math.min(canvasH - h, Math.round(cy - h / 2)));
  return clampCropRect({ x, y, width: w, height: h }, canvasW, canvasH);
}

export function exportMimeForFormat(fmt: ArtboardExportFormat): string {
  if (fmt === 'jpeg') return 'image/jpeg';
  if (fmt === 'webp') return 'image/webp';
  return 'image/png';
}

export function exportExtForFormat(fmt: ArtboardExportFormat): string {
  if (fmt === 'jpeg') return 'jpg';
  if (fmt === 'webp') return 'webp';
  return 'png';
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma === -1) return 0;
  const b64 = dataUrl.slice(comma + 1);
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

export function isArtboardNode(node: Pick<Node, 'kind' | 'mediaKind'> | null | undefined): boolean {
  return Boolean(node && node.kind === 'document' && node.mediaKind === 'artboard');
}
