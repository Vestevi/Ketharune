import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_VECTOR_ASSETS,
  BOOK_ORNAMENTS,
  MAP_STAMPS,
  buildVectorDataUrl,
  buildVectorSvgString,
  findVectorAsset,
} from './bookOrnaments.ts';

test('book ornaments and map stamps catalog has unique valid SVG assets', () => {
  assert.equal(BOOK_ORNAMENTS.length, 12);
  assert.equal(MAP_STAMPS.length, 14);
  const ids = new Set(ALL_VECTOR_ASSETS.map((a) => a.id));
  assert.equal(ids.size, ALL_VECTOR_ASSETS.length);
  for (const asset of ALL_VECTOR_ASSETS) {
    assert.ok(asset.label.trim().length > 0);
    assert.ok(asset.aspect > 0);
    const svg = buildVectorSvgString(asset, '#d97706', 240);
    assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
    assert.ok(svg.includes('#d97706'));
    assert.ok(!svg.includes('currentColor'));
    const dataUrl = buildVectorDataUrl(asset, '#14b8a6', 300);
    assert.ok(dataUrl.startsWith('data:image/svg+xml;charset=utf-8,'));
  }
  assert.equal(findVectorAsset('aldus')?.unicode, '❦');
  assert.equal(findVectorAsset('map_castle')?.category, 'map');
});
