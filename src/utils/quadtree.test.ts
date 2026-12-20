import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepForceSimulation } from './quadtree.ts';
import type { SimPt } from './quadtree.ts';

test('stepForceSimulation handles coincident points safely with finite coordinates', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const pos: Record<string, SimPt> = {
    a: { x: 100, y: 100 },
    b: { x: 100, y: 100 },
    c: { x: 100, y: 100 },
    d: { x: 100, y: 100 },
  };
  stepForceSimulation(ids, [], pos, {
    repulsion: 9000,
    linkLength: 90,
    gravity: 0.03,
    centerX: 400,
    centerY: 300,
  });
  for (const id of ids) {
    assert.ok(Number.isFinite(pos[id].x));
    assert.ok(Number.isFinite(pos[id].y));
  }
  const uniqueCoords = new Set(ids.map((id) => `${pos[id].x.toFixed(2)},${pos[id].y.toFixed(2)}`));
  assert.ok(uniqueCoords.size > 1, 'overlapping nodes should separate cleanly');
});

test('stepForceSimulation respects pinnedIds and dragId', () => {
  const ids = ['pinned', 'free', 'dragged'];
  const pos: Record<string, SimPt> = {
    pinned: { x: 200, y: 200 },
    free: { x: 205, y: 205 },
    dragged: { x: 500, y: 500 },
  };
  stepForceSimulation(
    ids,
    [{ source: 'pinned', target: 'free' }],
    pos,
    {
      repulsion: 5000,
      linkLength: 90,
      gravity: 0.03,
      centerX: 400,
      centerY: 300,
      dragId: 'dragged',
      pinnedIds: new Set(['pinned']),
    },
  );
  assert.deepEqual(pos.pinned, { x: 200, y: 200 });
  assert.deepEqual(pos.dragged, { x: 500, y: 500 });
  assert.ok(pos.free.x !== 205 || pos.free.y !== 205);
});

test('stepForceSimulation handles 600 nodes smoothly without overflow', () => {
  const ids = Array.from({ length: 600 }, (_, i) => `n${i}`);
  const edges = Array.from({ length: 599 }, (_, i) => ({ source: `n${i}`, target: `n${i + 1}` }));
  const pos: Record<string, SimPt> = {};
  ids.forEach((id, i) => {
    pos[id] = { x: (i % 25) * 35, y: Math.floor(i / 25) * 35 };
  });
  const start = Date.now();
  for (let step = 0; step < 5; step++) {
    stepForceSimulation(ids, edges, pos, {
      repulsion: 9000,
      linkLength: 90,
      gravity: 0.03,
      centerX: 400,
      centerY: 300,
    });
  }
  assert.ok(Date.now() - start < 2000);
  for (const id of ids) {
    assert.ok(Number.isFinite(pos[id].x) && Number.isFinite(pos[id].y));
  }
});
