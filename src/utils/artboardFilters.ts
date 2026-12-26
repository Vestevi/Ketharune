export interface ArtboardFilterParams {
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  hue: number; // -180..180 degrees
  blur: number; // 0..24 px
  sharpen: number; // 0..100
  sepia: number; // 0..100
  vignette: number; // 0..100
  pixelate: number; // 1..32
  posterize: number; // 0 (off) or 2..16 levels
  grayscale: boolean;
  invert: boolean;
}

export const DEFAULT_ARTBOARD_FILTERS: ArtboardFilterParams = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  hue: 0,
  blur: 0,
  sharpen: 0,
  sepia: 0,
  vignette: 0,
  pixelate: 1,
  posterize: 0,
  grayscale: false,
  invert: false,
};

export interface ArtboardFilterPreset {
  id: string;
  label: string;
  params: Partial<ArtboardFilterParams>;
}

export const ARTBOARD_FILTER_PRESETS: ArtboardFilterPreset[] = [
  { id: 'none', label: 'Сброс', params: {} },
  { id: 'cinema', label: 'Кино', params: { contrast: 18, saturation: -14, vignette: 35 } },
  { id: 'vintage', label: 'Винтаж', params: { sepia: 48, contrast: 8, brightness: 6, vignette: 40 } },
  { id: 'noir', label: 'Нуар', params: { grayscale: true, contrast: 36, brightness: -6, vignette: 55 } },
  { id: 'vivid', label: 'Яркий', params: { saturation: 34, contrast: 14, sharpen: 25 } },
  { id: 'dream', label: 'Сон', params: { blur: 2, brightness: 12, saturation: 18, vignette: 24 } },
];

export function hasActiveFilters(p: ArtboardFilterParams): boolean {
  return (
    p.brightness !== 0 ||
    p.contrast !== 0 ||
    p.saturation !== 0 ||
    p.hue !== 0 ||
    p.blur > 0 ||
    p.sharpen > 0 ||
    p.sepia > 0 ||
    p.vignette > 0 ||
    p.pixelate > 1 ||
    p.posterize >= 2 ||
    p.grayscale ||
    p.invert
  );
}

function clampByte(n: number): number {
  return n <= 0 ? 0 : n >= 255 ? 255 : Math.round(n);
}

function rotateHue(r: number, g: number, b: number, deg: number): [number, number, number] {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const lumR = 0.213;
  const lumG = 0.715;
  const lumB = 0.072;
  const m00 = lumR + cos * (1 - lumR) + sin * -lumR;
  const m01 = lumG + cos * -lumG + sin * -lumG;
  const m02 = lumB + cos * -lumB + sin * (1 - lumB);
  const m10 = lumR + cos * -lumR + sin * 0.143;
  const m11 = lumG + cos * (1 - lumG) + sin * 0.14;
  const m12 = lumB + cos * -lumB + sin * -0.283;
  const m20 = lumR + cos * -lumR + sin * -(1 - lumR);
  const m21 = lumG + cos * -lumG + sin * lumG;
  const m22 = lumB + cos * (1 - lumB) + sin * lumB;
  return [
    clampByte(r * m00 + g * m01 + b * m02),
    clampByte(r * m10 + g * m11 + b * m12),
    clampByte(r * m20 + g * m21 + b * m22),
  ];
}

/**
 * Pure deterministic pixel filter pipeline (works in both browser Canvas and Node tests).
 */
export function applyPixelFiltersToBuffer(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  params: ArtboardFilterParams,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const bOff = (params.brightness / 100) * 165;
  const cVal = (params.contrast / 100) * 255;
  const cFactor = (259 * (cVal + 255)) / (255 * (259 - cVal));
  const satFactor = 1 + params.saturation / 100;
  const sepiaAmt = Math.max(0, Math.min(1, params.sepia / 100));
  const postLevels = params.posterize >= 2 ? Math.max(2, Math.min(16, Math.round(params.posterize))) : 0;

  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3];
    if (a === 0) {
      out[i] = 0;
      out[i + 1] = 0;
      out[i + 2] = 0;
      out[i + 3] = 0;
      continue;
    }
    let r = src[i];
    let g = src[i + 1];
    let b = src[i + 2];

    if (params.brightness !== 0) {
      r = clampByte(r + bOff);
      g = clampByte(g + bOff);
      b = clampByte(b + bOff);
    }
    if (params.contrast !== 0) {
      r = clampByte(cFactor * (r - 128) + 128);
      g = clampByte(cFactor * (g - 128) + 128);
      b = clampByte(cFactor * (b - 128) + 128);
    }
    if (params.hue !== 0) {
      [r, g, b] = rotateHue(r, g, b, params.hue);
    }
    if (params.saturation !== 0) {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      r = clampByte(lum + (r - lum) * satFactor);
      g = clampByte(lum + (g - lum) * satFactor);
      b = clampByte(lum + (b - lum) * satFactor);
    }
    if (params.grayscale) {
      const lum = clampByte(0.299 * r + 0.587 * g + 0.114 * b);
      r = lum;
      g = lum;
      b = lum;
    }
    if (sepiaAmt > 0) {
      const sr = Math.min(255, r * 0.393 + g * 0.769 + b * 0.189);
      const sg = Math.min(255, r * 0.349 + g * 0.686 + b * 0.168);
      const sb = Math.min(255, r * 0.272 + g * 0.534 + b * 0.131);
      r = clampByte(r + (sr - r) * sepiaAmt);
      g = clampByte(g + (sg - g) * sepiaAmt);
      b = clampByte(b + (sb - b) * sepiaAmt);
    }
    if (postLevels >= 2) {
      const step = 255 / (postLevels - 1);
      r = clampByte(Math.round(r / step) * step);
      g = clampByte(Math.round(g / step) * step);
      b = clampByte(Math.round(b / step) * step);
    }
    if (params.invert) {
      r = 255 - r;
      g = 255 - g;
      b = 255 - b;
    }

    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
    out[i + 3] = a;
  }

  // Optional 3x3 sharpen convolution
  if (params.sharpen > 0 && width >= 3 && height >= 3) {
    const amt = Math.min(1, params.sharpen / 100) * 1.15;
    const copy = new Uint8ClampedArray(out);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        if (copy[idx + 3] === 0) continue;
        for (let c = 0; c < 3; c++) {
          const center = copy[idx + c];
          const neighbors =
            copy[((y - 1) * width + x) * 4 + c] +
            copy[((y + 1) * width + x) * 4 + c] +
            copy[(y * width + (x - 1)) * 4 + c] +
            copy[(y * width + (x + 1)) * 4 + c];
          const sharp = center * (1 + 4 * amt) - neighbors * amt;
          out[idx + c] = clampByte(sharp);
        }
      }
    }
  }

  return out;
}

/**
 * Applies full non-destructive filter chain (blur, pixelate, color/tone adjustments, sharpen, vignette)
 * to an HTMLCanvasElement and returns a fresh filtered canvas.
 */
export function applyFiltersToCanvas(
  source: HTMLCanvasElement,
  params: ArtboardFilterParams,
): HTMLCanvasElement {
  const w = source.width;
  const h = source.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  // Step 1: Pixelation (if > 1) or direct/blurred draw
  const pxSize = Math.max(1, Math.min(32, Math.round(params.pixelate || 1)));
  if (pxSize > 1) {
    const sw = Math.max(1, Math.round(w / pxSize));
    const sh = Math.max(1, Math.round(h / pxSize));
    const tiny = document.createElement('canvas');
    tiny.width = sw;
    tiny.height = sh;
    const tctx = tiny.getContext('2d');
    if (tctx) {
      tctx.drawImage(source, 0, 0, sw, sh);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tiny, 0, 0, sw, sh, 0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
    }
  } else {
    if (params.blur > 0) {
      ctx.filter = `blur(${params.blur}px)`;
    }
    ctx.drawImage(source, 0, 0);
    ctx.filter = 'none';
  }

  // Step 2: Pixel-level color/tone/sharpen filters
  const needsPixelPass =
    params.brightness !== 0 ||
    params.contrast !== 0 ||
    params.saturation !== 0 ||
    params.hue !== 0 ||
    params.sharpen > 0 ||
    params.sepia > 0 ||
    params.posterize >= 2 ||
    params.grayscale ||
    params.invert;

  if (needsPixelPass && w > 0 && h > 0) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const processed = applyPixelFiltersToBuffer(imgData.data, w, h, params);
    imgData.data.set(processed);
    ctx.putImageData(imgData, 0, 0);
  }

  // Step 3: Radial Vignette (preserving layer alpha via source-atop)
  if (params.vignette > 0) {
    const strength = Math.max(0, Math.min(1, params.vignette / 100));
    const cx = w / 2;
    const cy = h / 2;
    const outerR = Math.hypot(cx, cy);
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const grad = ctx.createRadialGradient(cx, cy, outerR * 0.35, cx, cy, outerR);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${(strength * 0.78).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  return out;
}
