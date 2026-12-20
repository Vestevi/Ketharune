import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseImport } from './importGraph.ts';

const valid = JSON.stringify({
  schemaVersion: 1, scope: 'visible',
  nodes: [{ id: 'a', title: 'A', kind: 'doc', tags: ['x'] }, { id: 'b', title: 'B', kind: 'doc', tags: [] }],
  edges: [{ source: 'a', target: 'b', kind: 'link' }],
});

test('valid import parses', () => {
  const r = parseImport(valid, new Set());
  assert.ok(r.ok);
  if (r.ok) { assert.equal(r.plan.nodes, 2); assert.equal(r.plan.edges, 1); }
});

test('invalid json rejected', () => {
  const r = parseImport('{bad', new Set());
  assert.equal(r.ok, false);
});

test('unknown schema version rejected', () => {
  const r = parseImport(JSON.stringify({ schemaVersion: 9, nodes: [], edges: [] }), new Set());
  assert.equal(r.ok, false);
});

test('duplicate ids rejected', () => {
  const r = parseImport(JSON.stringify({ schemaVersion: 1, nodes: [{ id: 'a', title: 'A' }, { id: 'a', title: 'B' }], edges: [] }), new Set());
  assert.equal(r.ok, false);
});

test('edges with missing endpoints are skipped', () => {
  const r = parseImport(JSON.stringify({ schemaVersion: 1, nodes: [{ id: 'a', title: 'A' }], edges: [{ source: 'a', target: 'ghost', kind: 'link' }] }), new Set());
  assert.ok(r.ok);
  if (r.ok) { assert.equal(r.plan.edges, 0); assert.equal(r.plan.skippedEdges, 1); }
});

test('duplicates counted against existing titles', () => {
  const r = parseImport(valid, new Set(['a']));
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.plan.duplicates, 1);
});

test('size limit enforced', () => {
  const big = 'x'.repeat(10);
  const r = parseImport(valid, new Set(), big.length - 1);
  assert.equal(r.ok, false);
});

test('preserves x/y/z coordinates in graph JSON and sets hasPositions', () => {
  const withPos = JSON.stringify({
    schemaVersion: 1,
    nodes: [
      { id: 'a', title: 'Alpha', kind: 'doc', x: 125.5, y: -40.25, z: 18 },
      { id: 'b', title: 'Beta', kind: 'doc', x: 300, y: 210 },
    ],
    edges: [{ source: 'a', target: 'b', kind: 'link' }],
  });
  const r = parseImport(withPos, new Set());
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.plan.hasPositions, true);
    assert.equal(r.data.nodes[0].x, 125.5);
    assert.equal(r.data.nodes[0].y, -40.25);
    assert.equal(r.data.nodes[0].z, 18);
    assert.equal(r.data.nodes[1].x, 300);
    assert.equal(r.data.nodes[1].y, 210);
  }
});

test('imports canvas JSON node positions and edges', () => {
  const canvas = JSON.stringify({
    nodes: [
      { id: 'n1', type: 'file', file: 'Chapters/One.md', x: -120, y: 45 },
      { id: 'n2', type: 'text', text: 'Idea Note', x: 240, y: -90 },
    ],
    edges: [{ fromNode: 'n1', toNode: 'n2' }],
  });
  const r = parseImport(canvas, new Set());
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.plan.hasPositions, true);
    assert.equal(r.plan.nodes, 2);
    assert.equal(r.plan.edges, 1);
    assert.equal(r.data.nodes[0].x, -120);
    assert.equal(r.data.nodes[0].y, 45);
    assert.equal(r.data.nodes[1].x, 240);
    assert.equal(r.data.nodes[1].y, -90);
  }
});