import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeView, sanitizeCamera, serializeView, VIEW_SCHEMA_VERSION } from './savedViews.ts';

test('sanitize rejects non-objects', () => {
  assert.equal(sanitizeView(null), null);
  assert.equal(sanitizeView(42), null);
});

test('sanitize camera defaults on invalid input', () => {
  assert.deepEqual(sanitizeCamera({ x: 1, y: 2, k: 3 }), { x: 1, y: 2, k: 3 });
  assert.equal(sanitizeCamera({ x: 'a', y: 2, k: 1 }), null);
  const v = sanitizeView({ name: 'X', camera: { x: 0, y: 0, k: 999 } })!;
  assert.equal(v.camera.k, 10);
});

test('sanitize clamps enums and depth', () => {
  const v = sanitizeView({ name: 'X', mode: 'weird', layout: 'nope', dir: 'sideways', depth: 99 })!;
  assert.equal(v.mode, 'global');
  assert.equal(v.layout, 'custom');
  assert.equal(v.dir, 'both');
  assert.equal(v.depth, 4);
});

test('sanitize filters positions by valid ids and finite coords', () => {
  const ids = new Set(['a', 'b']);
  const v = sanitizeView({ name: 'X', positions: { a: { x: 1, y: 2 }, b: { x: 'x', y: 2 }, c: { x: 3, y: 4 } } }, ids)!;
  assert.deepEqual(Object.keys(v.positions || {}), ['a']);
});

test('sanitize assigns current schema version and default name', () => {
  const v = sanitizeView({ camera: { x: 0, y: 0, k: 1 } })!;
  assert.equal(v.version, VIEW_SCHEMA_VERSION);
  assert.equal(v.name, 'Вид');
});

test('serialize stamps version', () => {
  const v = serializeView({ version: 1, name: 'A', camera: { x: 0, y: 0, k: 1 } });
  assert.equal(v.version, VIEW_SCHEMA_VERSION);
});

test('minimap is off by default and offset is sanitized', () => {
  const v = sanitizeView({ camera: { x: 0, y: 0, k: 1 } })!;
  assert.equal(v.showMinimap, false);
  assert.equal(v.miniOffset, undefined);
  const v2 = sanitizeView({ camera: { x: 0, y: 0, k: 1 }, showMinimap: true, miniOffset: { rx: 999, ry: -5 } })!;
  assert.equal(v2.showMinimap, true);
  assert.deepEqual(v2.miniOffset, { rx: 400, ry: 8 });
});

test('sanitize keeps a valid node shape and defaults to circle', () => {
  const a = sanitizeView({ name: 'A', camera: { x: 0, y: 0, k: 1 }, nodeShape: 'star' });
  const b = sanitizeView({ name: 'B', camera: { x: 0, y: 0, k: 1 }, nodeShape: 'nope' });
  assert.equal(a?.nodeShape, 'star');
  assert.equal(b?.nodeShape, 'circle');
});

test('sanitize preserves customSubLayout, invertDrag3D, and planetarySystem', () => {
  const v = sanitizeView({
    name: 'Planetary',
    camera: { x: 0, y: 0, k: 1 },
    layout: 'custom',
    customSubLayout: 'planet',
    layout3D: 'custom3d',
    customSubLayout3D: 'planet',
    invertDrag3D: true,
    planetarySystem: { planets: [{ id: 'p1', name: 'Mars', shape: 'sphere', rings: [] }], assignments: {}, autoRotate: false },
  })!;
  assert.equal(v.version, 3);
  assert.equal(v.layout, 'custom');
  assert.equal(v.customSubLayout, 'planet');
  assert.equal(v.layout3D, 'custom3d');
  assert.equal(v.customSubLayout3D, 'planet');
  assert.equal(v.invertDrag3D, true);
  assert.equal(v.planetarySystem?.planets[0].name, 'Mars');
  assert.equal(v.planetarySystem?.planets[0].rings.length, 0);
});
