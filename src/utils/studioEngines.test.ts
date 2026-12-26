import assert from 'node:assert/strict';
import test from 'node:test';
import { BUILTIN_WORKSPACES } from './workspaces.ts';
import { BUILTIN_NOTE_TEMPLATES, renderTemplateVariables } from './noteTemplates.ts';
import { buildTagTree, computeTagRenamePatches } from './tagExplorer.ts';
import type { Node } from '../types/index.ts';

function mkDoc(id: string, title: string, tags: string[]): Node {
  return {
    id,
    title,
    kind: 'document',
    docType: 'prose',
    content: '',
    synopsis: '',
    notes: '',
    status: 'draft',
    label: 'none',
    tags,
    comments: [],
    snapshots: [],
    children: [],
    wordTarget: 0,
    include: true,
    origin: '',
  };
}

test('BUILTIN_WORKSPACES provides valid distinct presets', () => {
  assert.ok(BUILTIN_WORKSPACES.length >= 4);
  const ids = new Set(BUILTIN_WORKSPACES.map((w) => w.id));
  assert.equal(ids.size, BUILTIN_WORKSPACES.length);
});

test('renderTemplateVariables expands date, time, title, and project cleanly', () => {
  assert.ok(BUILTIN_NOTE_TEMPLATES.length >= 4);
  const fixed = new Date(2026, 11, 25, 9, 5);
  const out = renderTemplateVariables('# {{title}}\nДата: {{date}} {{time}} — {{project}}', {
    title: 'Глава 1',
    project: 'Звёздный Путь',
    now: fixed,
    locale: 'ru-RU',
  });
  assert.equal(out, '# Глава 1\nДата: 2026-12-25 09:05 — Звёздный Путь');
});

test('buildTagTree constructs hierarchical tag tree and computeTagRenamePatches renames nested tags', () => {
  const binder: Node[] = [
    mkDoc('d1', 'A', ['мир/магия', 'герой']),
    mkDoc('d2', 'B', ['мир/политика', 'мир/магия']),
    mkDoc('d3', 'C', ['герой']),
  ];
  const tree = buildTagTree(binder);
  const world = tree.find((t) => t.segment === 'мир');
  assert.ok(world);
  assert.equal(world!.totalCount, 3);
  assert.equal(world!.children.length, 2);

  const patches = computeTagRenamePatches(binder, 'мир', 'вселенная');
  assert.equal(patches.length, 2);
  assert.deepEqual(patches[0].tags, ['вселенная/магия', 'герой']);
  assert.deepEqual(patches[1].tags, ['вселенная/политика', 'вселенная/магия']);
});
