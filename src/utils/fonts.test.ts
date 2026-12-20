import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FONT_OPTIONS,
  FONT_CATALOG,
  MONO_FONT_OPTIONS,
  getFontFamilyCss,
  getFontCategory,
} from './fonts.ts';

test('font catalog has at least 250 unique options', () => {
  assert.ok(FONT_OPTIONS.length >= 250, `only ${FONT_OPTIONS.length}`);
  assert.equal(new Set(FONT_OPTIONS).size, FONT_OPTIONS.length);
  assert.ok(FONT_OPTIONS.every((f) => f.length > 0 && !f.includes('?')));
});

test('FONT_CATALOG covers all major writing categories and sources', () => {
  assert.equal(FONT_CATALOG.length, FONT_OPTIONS.length);
  const categories = new Set(FONT_CATALOG.map((m) => m.category));
  for (const cat of ['serif', 'sans', 'slab', 'mono', 'handwriting', 'display'] as const) {
    assert.ok(categories.has(cat), `missing category ${cat}`);
  }
  const sources = new Set(FONT_CATALOG.map((m) => m.source));
  assert.ok(sources.has('bundled'));
  assert.ok(sources.has('system'));
  assert.ok(MONO_FONT_OPTIONS.length >= 15, `only ${MONO_FONT_OPTIONS.length} mono fonts`);
});

test('getFontCategory and getFontFamilyCss return accurate fallbacks', () => {
  assert.equal(getFontCategory('Georgia'), 'serif');
  assert.equal(getFontCategory('JetBrains Mono'), 'mono');
  assert.equal(getFontCategory('Alegreya Sans'), 'sans');
  assert.equal(getFontCategory('Caveat'), 'handwriting');
  assert.ok(getFontFamilyCss('serif').includes('serif'));
  assert.ok(getFontFamilyCss('mono').includes('monospace'));
  assert.ok(getFontFamilyCss('Georgia').includes('Georgia'));
  assert.ok(getFontFamilyCss('JetBrains Mono').includes('monospace'));
  assert.ok(getFontFamilyCss('Caveat').includes('cursive'));
});
