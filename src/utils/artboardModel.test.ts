import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARTBOARD_BLEND_MODES,
  ARTBOARD_MAX_DIM,
  ARTBOARD_MIN_DIM,
  clampArtboardDimension,
  clampArtboardQuality,
  clampCropRect,
  constrainCropRectAspect,
  createEmptyArtboardDocument,
  estimateDataUrlBytes,
  exportExtForFormat,
  exportMimeForFormat,
  getLayerSourceKey,
  isArtboardNode,
  layerHasPixelSource,
  parseArtboardJson,
  resolveArtboardBgFill,
  serializeArtboardJson,
} from './artboardModel.ts';

test('createEmptyArtboardDocument builds valid document with default quick export settings', () => {
  const doc = createEmptyArtboardDocument({
    width: 1920,
    height: 1080,
    bgMode: 'transparent',
    exportFormat: 'webp',
    exportQuality: 85,
  });
  assert.equal(doc.version, 1);
  assert.equal(doc.width, 1920);
  assert.equal(doc.height, 1080);
  assert.equal(doc.bgMode, 'transparent');
  assert.equal(doc.exportFormat, 'webp');
  assert.equal(doc.exportQuality, 85);
  assert.equal(doc.layers.length, 1);
  assert.equal(doc.activeLayerId, doc.layers[0].id);
});

test('artboard JSON serialization roundtrips cleanly and recovers from corrupt JSON', () => {
  const doc = createEmptyArtboardDocument({
    width: 1600,
    height: 2560,
    bgMode: 'custom',
    bgColor: '#1e293b',
    exportFormat: 'jpeg',
    exportQuality: 90,
  });
  const json = serializeArtboardJson(doc);
  const restored = parseArtboardJson(json);
  assert.deepEqual(restored, doc);

  const fallback = parseArtboardJson('{invalid-json');
  assert.equal(fallback.width, 1280);
  assert.equal(fallback.height, 720);
  assert.equal(fallback.layers.length, 1);
});

test('dimension, quality, and crop clamping enforce safe bounds', () => {
  assert.equal(clampArtboardDimension(5), ARTBOARD_MIN_DIM);
  assert.equal(clampArtboardDimension(99999), ARTBOARD_MAX_DIM);
  assert.equal(clampArtboardQuality(1), 10);
  assert.equal(clampArtboardQuality(150), 100);

  const cropped = clampCropRect({ x: -20, y: 100, width: 2000, height: 5 }, 800, 600);
  assert.equal(cropped.x, 0);
  assert.equal(cropped.y, 100);
  assert.equal(cropped.width, 800);
  assert.equal(cropped.height, 16);
});

test('export helpers and node classification behave accurately', () => {
  assert.equal(exportMimeForFormat('png'), 'image/png');
  assert.equal(exportMimeForFormat('jpeg'), 'image/jpeg');
  assert.equal(exportMimeForFormat('webp'), 'image/webp');
  assert.equal(exportExtForFormat('jpeg'), 'jpg');
  assert.equal(resolveArtboardBgFill('transparent', '#fff'), null);
  assert.equal(resolveArtboardBgFill('white', '#000'), '#ffffff');
  assert.equal(resolveArtboardBgFill('custom', '#abcdef'), '#abcdef');
  assert.equal(estimateDataUrlBytes('data:image/png;base64,AAAA'), 3);
  assert.equal(isArtboardNode({ kind: 'document', mediaKind: 'artboard' }), true);
  assert.equal(isArtboardNode({ kind: 'document', mediaKind: 'image' }), false);
  assert.equal(isArtboardNode({ kind: 'folder', mediaKind: 'artboard' }), false);
});

test('12 blend modes, layer rotation roundtrip, and aspect crop constraints work cleanly', () => {
  assert.equal(ARTBOARD_BLEND_MODES.length, 12);

  const doc = createEmptyArtboardDocument({ width: 1000, height: 800 });
  doc.layers[0].rotation = 35;
  doc.layers[0].blendMode = 'soft-light';
  const restored = parseArtboardJson(serializeArtboardJson(doc));
  assert.equal(restored.layers[0].rotation, 35);
  assert.equal(restored.layers[0].blendMode, 'soft-light');

  const sq = constrainCropRectAspect({ x: 100, y: 100, width: 500, height: 300 }, 1, 1000, 800);
  assert.equal(sq.width, sq.height);
  assert.ok(sq.x >= 0 && sq.y >= 0 && sq.x + sq.width <= 1000 && sq.y + sq.height <= 800);

  const wide = constrainCropRectAspect({ x: 0, y: 0, width: 900, height: 700 }, 16 / 9, 1000, 800);
  assert.ok(Math.abs(wide.width / wide.height - 16 / 9) < 0.03);

  const free = constrainCropRectAspect({ x: 50, y: 40, width: 320, height: 210 }, null, 1000, 800);
  assert.deepEqual(free, { x: 50, y: 40, width: 320, height: 210 });
});

test('asset-backed artboard layers roundtrip assetPath and assetRev cleanly', () => {
  const doc = createEmptyArtboardDocument({ width: 1920, height: 1080 });
  assert.equal(layerHasPixelSource(doc.layers[0]), false);
  assert.equal(getLayerSourceKey(doc.layers[0]), '');

  doc.layers[0].assetPath = 'art_layer_1_r3.png';
  doc.layers[0].assetRev = 3;
  doc.layers[0].dataUrl = '';
  const restored = parseArtboardJson(serializeArtboardJson(doc));
  assert.equal(restored.layers[0].assetPath, 'art_layer_1_r3.png');
  assert.equal(restored.layers[0].assetRev, 3);
  assert.equal(layerHasPixelSource(restored.layers[0]), true);
  assert.equal(getLayerSourceKey(restored.layers[0]), 'asset:art_layer_1_r3.png#3');
});
