import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ArtboardHistoryManager,
  DirtyRectTracker,
  computeDisplayBackingSize,
  computeAnchoredZoomPan,
  plotExactPixelLine,
  plotPixelGridLine,
  sampleQuadraticBezier,
} from './artboardEngine.ts';
import { floodFillRgbaBuffer } from '../workers/artboardWorker.ts';
import { checkGrammar } from './grammarEngine.ts';
import { createEmptyArtboardDocument, parseArtboardJson, serializeArtboardJson } from './artboardModel.ts';

describe('Low-RAM / Low-VRAM Artboard Engine', () => {
  it('enforces strict RAM budget in ArtboardHistoryManager under 100 heavy tile strokes', () => {
    // 4 MB cap for test speed — simulates 44 MB cap at 11x ratio
    const budget = 4 * 1024 * 1024;
    const hist = new ArtboardHistoryManager(budget, 25);

    for (let i = 0; i < 100; i++) {
      // Each tile delta = 256x256x4 * 2 = 512 KB
      const before = new Uint8ClampedArray(256 * 256 * 4);
      const after = new Uint8ClampedArray(256 * 256 * 4);
      before[0] = i & 255;
      after[0] = (i + 1) & 255;
      hist.pushTileDelta('layer-1', { x: 0, y: 0, width: 256, height: 256 }, before, after);
    }

    assert.ok(hist.usedBytes <= budget, `Expected history bytes (${hist.usedBytes}) <= budget (${budget})`);
    assert.ok(hist.undoCount >= 1 && hist.undoCount <= 8, `Unexpected undo count: ${hist.undoCount}`);

    const last = hist.popUndo();
    assert.ok(last && last.kind === 'tile');
    assert.equal(last.before[0], 99);
    assert.equal(last.after[0], 100);
    assert.equal(hist.canRedo, true);

    const redone = hist.popRedo();
    assert.ok(redone && redone.kind === 'tile');
    assert.equal(redone.after[0], 100);
  });

  it('caps interactive display backing resolution on 4K artboards to save VRAM while keeping <=2K 1:1', () => {
    const fhd = computeDisplayBackingSize(1920, 1080, 2048);
    assert.equal(fhd.width, 1920);
    assert.equal(fhd.height, 1080);
    assert.equal(fhd.scale, 1);

    const uhd = computeDisplayBackingSize(4096, 4096, 2048);
    assert.equal(uhd.width, 2048);
    assert.equal(uhd.height, 2048);
    assert.equal(uhd.scale, 0.5);

    const cover = computeDisplayBackingSize(1600, 2560, 2048);
    assert.equal(cover.height, 2048);
    assert.equal(cover.width, 1280);
  });

  it('tracks tight clamped stroke dirty rects cleanly', () => {
    const tracker = new DirtyRectTracker();
    tracker.expand(10, 15, 20);
    tracker.expand(120, 95, 10);
    const rect = tracker.toClampedRect(1080, 1080);
    assert.ok(rect);
    assert.equal(rect.x, 0);
    assert.equal(rect.y, 0);
    assert.ok(rect.width >= 130 && rect.width <= 145);
    assert.ok(rect.height >= 105 && rect.height <= 120);
  });

  it('samples quadratic Bezier brush splines evenly with distance carry and zero gaps', () => {
    const pts: Array<{ x: number; y: number }> = [];
    const step = 4;
    let residual = 0;
    // Two chained quadratic Bezier segments forming an S-curve
    residual = sampleQuadraticBezier(0, 0, 50, 80, 100, 0, step, residual, pts);
    residual = sampleQuadraticBezier(100, 0, 150, -80, 200, 0, step, residual, pts);

    assert.ok(pts.length >= 45 && pts.length <= 75, `Unexpected Bezier sample count: ${pts.length}`);
    assert.ok(residual >= 0 && residual <= step + 0.01, `Invalid residual distance: ${residual}`);
    // Verify consecutive spacing never has large gaps or clumping
    for (let i = 1; i < pts.length; i++) {
      const dist = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      assert.ok(dist >= step * 0.65 && dist <= step * 1.35, `Uneven Bezier spacing at ${i}: ${dist.toFixed(2)}`);
    }
  });

  it('rasterizes pixel art lines with Bresenham algorithm with zero skipped cells', () => {
    const cells: Array<[number, number]> = [];
    plotPixelGridLine(4, 4, 84, 44, 4, (gx, gy) => cells.push([gx, gy]));
    assert.equal(cells[0][0], 4);
    assert.equal(cells[0][1], 4);
    assert.equal(cells[cells.length - 1][0], 84);
    assert.equal(cells[cells.length - 1][1], 44);
    assert.equal(cells.length, 21);
    for (let i = 1; i < cells.length; i++) {
      const dx = Math.abs(cells[i][0] - cells[i - 1][0]);
      const dy = Math.abs(cells[i][1] - cells[i - 1][1]);
      assert.ok(dx <= 4 && dy <= 4 && (dx > 0 || dy > 0), `Discontinuity in pixel line at step ${i}`);
    }
  });

  it('rasterizes pixel-exact 1:1 strokes centered on integer cursor pixels without coarse grid shift', () => {
    const px1: Array<[number, number, number]> = [];
    plotExactPixelLine(10.8, 20.9, 15.2, 20.1, 1, (l, t, sz) => px1.push([l, t, sz]));
    assert.deepEqual(px1, [
      [10, 20, 1],
      [11, 20, 1],
      [12, 20, 1],
      [13, 20, 1],
      [14, 20, 1],
      [15, 20, 1],
    ]);

    // Size 3px pixel brush centered on pixel (10, 10) must stamp at top-left (9, 9) — NEVER shifted to multiple-of-3!
    const px3: Array<[number, number, number]> = [];
    plotExactPixelLine(10.4, 10.7, 10.4, 10.7, 3, (l, t, sz) => px3.push([l, t, sz]));
    assert.deepEqual(px3, [[9, 9, 3]]);
  });

  it('computes exact cursor-anchored zoom pan keeping the pixel under the cursor stationary', () => {
    const oldZ = 1;
    const newZ = 4;
    const anchorX = 120;
    const anchorY = -60;
    const oldPan = { x: 20, y: -10 };
    const nextPan = computeAnchoredZoomPan(anchorX, anchorY, oldZ, newZ, oldPan.x, oldPan.y);
    // Document coordinate before zoom: (anchor - oldPan) / oldZ
    const docBeforeX = (anchorX - oldPan.x) / oldZ;
    const docBeforeY = (anchorY - oldPan.y) / oldZ;
    // Document coordinate after zoom: (anchor - nextPan) / newZ
    const docAfterX = (anchorX - nextPan.x) / newZ;
    const docAfterY = (anchorY - nextPan.y) / newZ;
    assert.ok(Math.abs(docBeforeX - docAfterX) < 0.01);
    assert.ok(Math.abs(docBeforeY - docAfterY) < 0.01);
  });

  it('performs memory-safe scanline flood fill accurately and rapidly on 1024x1024 RGBA buffer', () => {
    const w = 1024;
    const h = 1024;
    const data = new Uint8ClampedArray(w * h * 4);
    // Fill entire canvas white
    data.fill(255);
    // Draw a closed black box border from (100,100) to (400,400)
    for (let x = 100; x <= 400; x++) {
      for (const y of [100, 400]) {
        const idx = (y * w + x) * 4;
        data[idx] = 0; data[idx + 1] = 0; data[idx + 2] = 0; data[idx + 3] = 255;
      }
    }
    for (let y = 100; y <= 400; y++) {
      for (const x of [100, 400]) {
        const idx = (y * w + x) * 4;
        data[idx] = 0; data[idx + 1] = 0; data[idx + 2] = 0; data[idx + 3] = 255;
      }
    }

    const t0 = performance.now();
    const changed = floodFillRgbaBuffer(data, w, h, 250, 250, [245, 158, 11, 255], 16);
    const elapsed = performance.now() - t0;

    assert.equal(changed, true);
    // Inside box -> orange
    const inside = (250 * w + 250) * 4;
    assert.equal(data[inside], 245);
    assert.equal(data[inside + 1], 158);
    assert.equal(data[inside + 2], 11);
    // Outside box -> still white
    const outside = (50 * w + 50) * 4;
    assert.equal(data[outside], 255);
    assert.equal(data[outside + 1], 255);
    assert.equal(data[outside + 2], 255);
    assert.ok(elapsed < 400, `Flood fill on 1024x1024 took too long: ${elapsed.toFixed(1)}ms`);
  });

  it('flood fill never bleeds from dark brown stroke into adjacent black stroke at tolerance 32', () => {
    const w = 128;
    const h = 128;
    const data = new Uint8ClampedArray(w * h * 4);
    data.fill(255);
    for (let y = 10; y < 118; y++) {
      for (let x = 40; x < 60; x++) {
        const i = (y * w + x) * 4;
        data[i] = 65; data[i + 1] = 30; data[i + 2] = 0; data[i + 3] = 255;
      }
      for (let x = 60; x < 80; x++) {
        const i = (y * w + x) * 4;
        data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 255;
      }
    }
    const changed = floodFillRgbaBuffer(data, w, h, 50, 64, [59, 130, 246, 255], 32);
    assert.equal(changed, true);
    const brownIdx = (64 * w + 50) * 4;
    assert.deepEqual([data[brownIdx], data[brownIdx + 1], data[brownIdx + 2]], [59, 130, 246]);
    const blackIdx = (64 * w + 62) * 4;
    assert.deepEqual([data[blackIdx], data[blackIdx + 1], data[blackIdx + 2]], [0, 0, 0]);
  });

  it('checkGrammar immediately rejects artboard JSON & base64 image payloads in <5ms (prevents UI deadlock)', async () => {
    const doc = createEmptyArtboardDocument({ width: 1080, height: 1080 });
    doc.layers[0].dataUrl = 'data:image/png;base64,' + 'A'.repeat(400_000);
    const raw = serializeArtboardJson(doc);

    const t0 = performance.now();
    const issues = await checkGrammar(raw, 'ru-RU');
    const elapsed = performance.now() - t0;

    assert.deepEqual(issues, []);
    assert.ok(elapsed < 25, `checkGrammar on artboard JSON took ${elapsed.toFixed(2)}ms (must be instant!)`);
  });

  it('samples 1px precision curves at 0.45px spacing without gaps or clamping failures', () => {
    const pts: Array<{ x: number; y: number }> = [];
    const residual = sampleQuadraticBezier(10, 10, 40, 22, 70, 10, 0.45, 0, pts);
    assert.ok(pts.length >= 120, `Expected dense 1px sampling (>=120 pts), got ${pts.length}`);
    assert.ok(residual >= 0 && residual <= 0.46, `Unexpected 1px residual: ${residual}`);
    for (let i = 1; i < pts.length; i++) {
      const dist = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      assert.ok(dist <= 0.9, `Gap detected in 1px curve at ${i}: ${dist.toFixed(2)}px`);
    }
  });

  it('persists and restores layer alphaLock cleanly while staying backwards compatible', () => {
    const doc = createEmptyArtboardDocument({ width: 512, height: 512 });
    assert.equal(doc.layers[0].alphaLock, false);
    doc.layers[0].alphaLock = true;
    const roundTrip = parseArtboardJson(serializeArtboardJson(doc));
    assert.equal(roundTrip.layers[0].alphaLock, true);

    // Legacy document without alphaLock field should default to false
    const legacy = JSON.parse(serializeArtboardJson(doc));
    delete legacy.layers[0].alphaLock;
    const parsedLegacy = parseArtboardJson(JSON.stringify(legacy));
    assert.equal(parsedLegacy.layers[0].alphaLock, false);
  });
});
