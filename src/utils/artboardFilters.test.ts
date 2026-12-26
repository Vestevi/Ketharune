import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ARTBOARD_FILTERS,
  applyPixelFiltersToBuffer,
  hasActiveFilters,
} from './artboardFilters.ts';

test('hasActiveFilters returns false for defaults and true when any control changes', () => {
  assert.equal(hasActiveFilters(DEFAULT_ARTBOARD_FILTERS), false);
  assert.equal(hasActiveFilters({ ...DEFAULT_ARTBOARD_FILTERS, brightness: 15 }), true);
  assert.equal(hasActiveFilters({ ...DEFAULT_ARTBOARD_FILTERS, grayscale: true }), true);
  assert.equal(hasActiveFilters({ ...DEFAULT_ARTBOARD_FILTERS, blur: 4 }), true);
});

test('applyPixelFiltersToBuffer handles invert, grayscale, brightness, and transparent pixels', () => {
  // 2x1 buffer: [pure red opaque, transparent pixel]
  const src = new Uint8ClampedArray([200, 40, 20, 255, 120, 120, 120, 0]);

  const inverted = applyPixelFiltersToBuffer(src, 2, 1, { ...DEFAULT_ARTBOARD_FILTERS, invert: true });
  assert.equal(inverted[0], 55);
  assert.equal(inverted[1], 215);
  assert.equal(inverted[2], 235);
  assert.equal(inverted[3], 255);
  assert.equal(inverted[7], 0); // transparent stays transparent

  const gray = applyPixelFiltersToBuffer(src, 2, 1, { ...DEFAULT_ARTBOARD_FILTERS, grayscale: true });
  assert.equal(gray[0], gray[1]);
  assert.equal(gray[1], gray[2]);
  assert.ok(gray[0] > 60 && gray[0] < 120);

  const bright = applyPixelFiltersToBuffer(src, 2, 1, { ...DEFAULT_ARTBOARD_FILTERS, brightness: 50 });
  assert.ok(bright[0] > src[0]);
  assert.ok(bright[1] > src[1]);
});

test('applyPixelFiltersToBuffer posterize and sharpen work cleanly on 3x3 grid', () => {
  const src = new Uint8ClampedArray(3 * 3 * 4);
  for (let i = 0; i < 9; i++) {
    src[i * 4] = i === 4 ? 200 : 100;
    src[i * 4 + 1] = i === 4 ? 150 : 100;
    src[i * 4 + 2] = 90;
    src[i * 4 + 3] = 255;
  }
  const sharp = applyPixelFiltersToBuffer(src, 3, 3, { ...DEFAULT_ARTBOARD_FILTERS, sharpen: 60 });
  assert.ok(sharp[4 * 4] > 200, 'Center brighter pixel should be accentuated by sharpen');

  const post = applyPixelFiltersToBuffer(src, 3, 3, { ...DEFAULT_ARTBOARD_FILTERS, posterize: 2 });
  assert.ok(post[4 * 4] === 255 || post[4 * 4] === 0);
});
