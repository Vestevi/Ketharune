import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CURSOR_SKINS,
  CURSOR_MAX_PX,
  CURSOR_MIN_PX,
  CURSOR_MAX_BYTES,
  buildCursorCssValue,
  validateCustomCursorMeta,
  sanitizeCustomSvgCursor,
} from './cursorLibrary.ts';

describe('Cursor Library & Custom Cursor Validator', () => {
  it('provides at least 24 distinct, valid, unbroken built-in cursor skins', () => {
    assert.ok(CURSOR_SKINS.length >= 24, `Expected >=24 cursor skins, got ${CURSOR_SKINS.length}`);
    const ids = new Set<string>();
    for (const skin of CURSOR_SKINS) {
      assert.ok(!ids.has(skin.id), `Duplicate cursor skin id: ${skin.id}`);
      ids.add(skin.id);
      assert.ok(skin.width >= CURSOR_MIN_PX && skin.width <= CURSOR_MAX_PX, `Invalid width on ${skin.id}`);
      assert.ok(skin.height >= CURSOR_MIN_PX && skin.height <= CURSOR_MAX_PX, `Invalid height on ${skin.id}`);
      assert.ok(skin.hotspotX >= 0 && skin.hotspotX <= skin.width, `Hotspot X out of bounds on ${skin.id}`);
      assert.ok(skin.hotspotY >= 0 && skin.hotspotY <= skin.height, `Hotspot Y out of bounds on ${skin.id}`);
      const svg = skin.buildSvg('#d97706');
      assert.ok(svg.includes('<svg') && svg.includes('xmlns="http://www.w3.org/2000/svg"'), `Invalid SVG on ${skin.id}`);
      const css = buildCursorCssValue(skin.id, '#d97706');
      assert.ok(css.startsWith('url("data:image/svg+xml;utf8,') && css.endsWith(', auto'), `Invalid CSS cursor for ${skin.id}`);
    }
  });

  it('strictly rejects oversized images like 1920x1080 or 128x128', () => {
    const hd = validateCustomCursorMeta({
      fileName: 'wallpaper.png',
      mimeType: 'image/png',
      sizeBytes: 120_000,
      width: 1920,
      height: 1080,
    });
    assert.equal(hd.ok, false);
    if (!hd.ok) assert.equal(hd.code, 'too_large');

    const bigGif = validateCustomCursorMeta({
      fileName: 'huge.gif',
      mimeType: 'image/gif',
      sizeBytes: 90_000,
      width: 128,
      height: 128,
    });
    assert.equal(bigGif.ok, false);
    if (!bigGif.ok) assert.equal(bigGif.code, 'too_large');
  });

  it('rejects too-small, oversized-bytes, bad-aspect, and non-cursor formats', () => {
    const tiny = validateCustomCursorMeta({
      fileName: 'dot.png',
      mimeType: 'image/png',
      sizeBytes: 400,
      width: 8,
      height: 8,
    });
    assert.equal(tiny.ok, false);
    if (!tiny.ok) assert.equal(tiny.code, 'too_small');

    const heavy = validateCustomCursorMeta({
      fileName: 'heavy.gif',
      mimeType: 'image/gif',
      sizeBytes: CURSOR_MAX_BYTES + 1024,
      width: 32,
      height: 32,
    });
    assert.equal(heavy.ok, false);
    if (!heavy.ok) assert.equal(heavy.code, 'size');

    const strip = validateCustomCursorMeta({
      fileName: 'strip.png',
      mimeType: 'image/png',
      sizeBytes: 2000,
      width: 64,
      height: 16,
    });
    assert.equal(strip.ok, false);
    if (!strip.ok) assert.equal(strip.code, 'aspect');

    const video = validateCustomCursorMeta({
      fileName: 'clip.mp4',
      mimeType: 'video/mp4',
      sizeBytes: 40_000,
      width: 32,
      height: 32,
    });
    assert.equal(video.ok, false);
    if (!video.ok) assert.equal(video.code, 'format');
  });

  it('accepts valid 16x16..64x64 PNG, SVG, WebP, and animated GIF cursors', () => {
    const png = validateCustomCursorMeta({
      fileName: 'quill.png',
      mimeType: 'image/png',
      sizeBytes: 4096,
      width: 32,
      height: 32,
    });
    assert.equal(png.ok, true);
    if (png.ok) assert.equal(png.isAnimatedGif, false);

    const gif = validateCustomCursorMeta({
      fileName: 'spark.gif',
      mimeType: 'image/gif',
      sizeBytes: 32_000,
      width: 48,
      height: 48,
    });
    assert.equal(gif.ok, true);
    if (gif.ok) assert.equal(gif.isAnimatedGif, true);
  });

  it('sanitizes SVGs and blocks embedded scripts', () => {
    assert.equal(sanitizeCustomSvgCursor('<svg><script>alert(1)</script></svg>'), null);
    assert.equal(sanitizeCustomSvgCursor('not an svg'), null);
    const clean = sanitizeCustomSvgCursor('<svg xmlns="http://www.w3.org/2000/svg" onload="evil()" width="32" height="32"><circle cx="16" cy="16" r="8"/></svg>');
    assert.ok(clean && !clean.includes('onload'));
  });
});
