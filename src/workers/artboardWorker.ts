import { applyPixelFiltersToBuffer, type ArtboardFilterParams } from '../utils/artboardFilters.ts';

export type ArtboardWorkerRequest =
  | {
      id: number;
      kind: 'filterPixels';
      buffer: ArrayBuffer;
      width: number;
      height: number;
      params: ArtboardFilterParams;
    }
  | {
      id: number;
      kind: 'floodFill';
      buffer: ArrayBuffer;
      width: number;
      height: number;
      startX: number;
      startY: number;
      fillRgba: [number, number, number, number];
      tolerance: number;
    };

export type ArtboardWorkerResponse =
  | {
      id: number;
      ok: true;
      changed: boolean;
      buffer: ArrayBuffer;
    }
  | {
      id: number;
      ok: false;
      error: string;
    };

/**
 * Memory-safe scanline flood fill operating in-place on an RGBA buffer.
 * Uses a compact dynamically-grown Int32Array stack (starting at 4 KB) instead of
 * allocating w * h * 8 bytes (128 MB on 4K) up front.
 */
export function floodFillRgbaBuffer(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  startX: number,
  startY: number,
  fillRgba: [number, number, number, number],
  tolerance = 32,
): boolean {
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (width <= 0 || height <= 0 || sx < 0 || sy < 0 || sx >= width || sy >= height) {
    return false;
  }

  const startIdx = (sy * width + sx) * 4;
  const sr = data[startIdx];
  const sg = data[startIdx + 1];
  const sb = data[startIdx + 2];
  const sa = data[startIdx + 3];
  const [fr, fg, fb, fa] = fillRgba;

  if (
    fa === 255 &&
    Math.abs(sr - fr) <= 1 &&
    Math.abs(sg - fg) <= 1 &&
    Math.abs(sb - fb) <= 1 &&
    Math.abs(sa - fa) <= 1
  ) {
    return false;
  }

  const tol = Math.max(0, Math.min(255, Math.round(tolerance)));
  const tolSq = tol * tol;
  const seedTransparent = sa <= 12;
  const minOpaqueAlpha = Math.max(64, 255 - tol);
  const maxTransparentAlpha = Math.min(64, tol);
  const seedChroma = Math.max(sr, sg, sb) - Math.min(sr, sg, sb);

  const matches = (p4: number) => {
    const a = data[p4 + 3];
    if (seedTransparent) return a <= maxTransparentAlpha;
    if (Math.abs(a - sa) > tol) return false;
    if (sa >= 200 && a < minOpaqueAlpha) return false;
    const r = data[p4];
    const g = data[p4 + 1];
    const b = data[p4 + 2];
    const dr = r - sr;
    const dg = g - sg;
    const db = b - sb;
    if (Math.abs(dr) > tol || Math.abs(dg) > tol || Math.abs(db) > tol) return false;
    if (dr * dr + dg * dg + db * db > tolSq) return false;
    if (seedChroma >= 18 && tol <= 64) {
      const pChroma = Math.max(r, g, b) - Math.min(r, g, b);
      if (pChroma <= 4 && Math.max(r, g, b) <= 24) return false;
    }
    return true;
  };

  // Compact 1-bit-per-pixel visited bitset (2 MB for 4096x4096 instead of 16 MB!)
  const totalPixels = width * height;
  const visited = new Uint8Array((totalPixels + 7) >> 3);
  const isVisited = (pos: number) => (visited[pos >> 3] & (1 << (pos & 7))) !== 0;
  const markVisited = (pos: number) => {
    visited[pos >> 3] |= 1 << (pos & 7);
  };

  let stackCap = Math.min(Math.max(2048, width * 4), totalPixels * 2);
  let stack = new Int32Array(stackCap);
  let sp = 0;

  const push = (x: number, y: number) => {
    if (sp + 2 > stackCap) {
      const nextCap = Math.min(totalPixels * 2 + 4, stackCap * 2);
      const next = new Int32Array(nextCap);
      next.set(stack.subarray(0, sp));
      stack = next;
      stackCap = nextCap;
    }
    stack[sp++] = x;
    stack[sp++] = y;
  };

  push(sx, sy);

  while (sp > 0) {
    const cy = stack[--sp];
    const cx = stack[--sp];
    if (cx < 0 || cx >= width || cy < 0 || cy >= height) continue;

    const rowOff = cy * width;
    if (isVisited(rowOff + cx) || !matches((rowOff + cx) * 4)) continue;

    let lx = cx;
    while (lx > 0 && !isVisited(rowOff + lx - 1) && matches((rowOff + lx - 1) * 4)) {
      lx--;
    }
    let rx = cx;
    while (rx + 1 < width && !isVisited(rowOff + rx + 1) && matches((rowOff + rx + 1) * 4)) {
      rx++;
    }

    let spanUp = false;
    let spanDown = false;
    for (let x = lx; x <= rx; x++) {
      const pos = rowOff + x;
      markVisited(pos);
      const p4 = pos * 4;
      if (fa === 255) {
        data[p4] = fr;
        data[p4 + 1] = fg;
        data[p4 + 2] = fb;
        data[p4 + 3] = 255;
      } else if (fa > 0) {
        const srcA = fa / 255;
        const invSrcA = 1 - srcA;
        const dstA = data[p4 + 3] / 255;
        const outA = srcA + dstA * invSrcA;
        if (outA > 0.0001) {
          data[p4] = Math.round((fr * srcA + data[p4] * dstA * invSrcA) / outA);
          data[p4 + 1] = Math.round((fg * srcA + data[p4 + 1] * dstA * invSrcA) / outA);
          data[p4 + 2] = Math.round((fb * srcA + data[p4 + 2] * dstA * invSrcA) / outA);
          data[p4 + 3] = Math.round(outA * 255);
        }
      }

      if (cy > 0) {
        const upPos = pos - width;
        const upMatch = !isVisited(upPos) && matches(upPos * 4);
        if (!spanUp && upMatch) {
          push(x, cy - 1);
          spanUp = true;
        } else if (spanUp && !upMatch) {
          spanUp = false;
        }
      }
      if (cy + 1 < height) {
        const dnPos = pos + width;
        const dnMatch = !isVisited(dnPos) && matches(dnPos * 4);
        if (!spanDown && dnMatch) {
          push(x, cy + 1);
          spanDown = true;
        } else if (spanDown && !dnMatch) {
          spanDown = false;
        }
      }
    }
  }

  return true;
}

interface WorkerScopeLike {
  onmessage: ((event: MessageEvent<ArtboardWorkerRequest>) => void) | null;
  postMessage(message: ArtboardWorkerResponse, transfer?: Transferable[]): void;
}

const workerScope = typeof self !== 'undefined' && typeof (self as unknown as WorkerScopeLike).postMessage === 'function'
  ? (self as unknown as WorkerScopeLike)
  : null;

if (workerScope && typeof window === 'undefined') {
  workerScope.onmessage = (event: MessageEvent<ArtboardWorkerRequest>) => {
    const msg = event.data;
    try {
      if (msg.kind === 'filterPixels') {
        const src = new Uint8ClampedArray(msg.buffer);
        const out = applyPixelFiltersToBuffer(src, msg.width, msg.height, msg.params);
        const outBuf = out.buffer as ArrayBuffer;
        const reply: ArtboardWorkerResponse = { id: msg.id, ok: true, changed: true, buffer: outBuf };
        workerScope.postMessage(reply, [outBuf]);
        return;
      }
      if (msg.kind === 'floodFill') {
        const data = new Uint8ClampedArray(msg.buffer);
        const changed = floodFillRgbaBuffer(
          data,
          msg.width,
          msg.height,
          msg.startX,
          msg.startY,
          msg.fillRgba,
          msg.tolerance,
        );
        const outBuf = data.buffer as ArrayBuffer;
        const reply: ArtboardWorkerResponse = { id: msg.id, ok: true, changed, buffer: outBuf };
        workerScope.postMessage(reply, [outBuf]);
      }
    } catch (err) {
      const reply: ArtboardWorkerResponse = {
        id: msg.id,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
      workerScope.postMessage(reply);
    }
  };
}
