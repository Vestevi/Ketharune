import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BUILTIN_COLLECTIONS,
  OBJECT_TYPES,
  PROPERTY_PRESET_PACKS,
  addPropertyDef,
  applyPresetPack,
  emptyPropertiesStore,
  generateCreativeNames,
  matchesCollection,
  removePropertyDef,
  setDocObjectType,
  setDocPropertyValue,
} from './customProperties.ts';
import type { Node } from '../types/index.ts';

function makeNode(overrides: Partial<Node> = {}): Node {
  return {
    id: 'd1',
    title: 'Chapter 1',
    kind: 'document',
    docType: 'prose',
    status: 'draft',
    label: 'none',
    synopsis: '',
    notes: '',
    content: 'Some text here for testing.',
    tags: [],
    comments: [],
    snapshots: [],
    children: [],
    wordTarget: 0,
    include: true,
    origin: '',
    ...overrides,
  };
}

test('object types and custom property presets work deterministically', () => {
  assert.ok(OBJECT_TYPES.length >= 8);
  assert.equal(PROPERTY_PRESET_PACKS.length, 3);

  let st = emptyPropertiesStore();
  st = applyPresetPack(st, 'scene_pack');
  assert.equal(st.schema.length, 5);
  // Idempotent on second apply
  st = applyPresetPack(st, 'scene_pack');
  assert.equal(st.schema.length, 5);

  st = setDocObjectType(st, 'd1', 'chapter');
  assert.equal(st.docs.d1.objectType, 'chapter');

  st = setDocPropertyValue(st, 'd1', 'prop-tension', 4);
  assert.equal(st.docs.d1.values['prop-tension'], 4);

  st = addPropertyDef(st, { id: 'p-custom', name: 'Draft Round', kind: 'number' });
  assert.equal(st.schema.length, 6);
  st = setDocPropertyValue(st, 'd1', 'p-custom', 2);

  st = removePropertyDef(st, 'p-custom');
  assert.equal(st.schema.length, 5);
  assert.equal(st.docs.d1.values['p-custom'], undefined);
});

test('smart collections filter nodes accurately', () => {
  const draft = makeNode({ status: 'draft', tags: [] });
  const done = makeNode({ status: 'done', tags: ['final'], comments: [{ id: 'c1', quote: '', body: 'Fix', resolved: false }] });

  const inProg = BUILTIN_COLLECTIONS.find((c) => c.id === 'in_progress')!;
  const withComments = BUILTIN_COLLECTIONS.find((c) => c.id === 'comments')!;
  const untagged = BUILTIN_COLLECTIONS.find((c) => c.id === 'untagged')!;

  assert.equal(matchesCollection(draft, inProg), true);
  assert.equal(matchesCollection(done, inProg), false);
  assert.equal(matchesCollection(draft, withComments), false);
  assert.equal(matchesCollection(done, withComments), true);
  assert.equal(matchesCollection(draft, untagged), true);
  assert.equal(matchesCollection(done, untagged), false);
});

test('generateCreativeNames returns unique non-empty names across styles', () => {
  for (const style of ['slavic', 'european', 'fantasy', 'scifi', 'places'] as const) {
    const names = generateCreativeNames(style, 5);
    assert.equal(names.length, 5);
    assert.equal(new Set(names).size, 5);
    assert.ok(names.every((n) => n.trim().length > 2));
  }
});
