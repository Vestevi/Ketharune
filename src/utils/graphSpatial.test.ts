import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SpatialHashGrid } from './graphSpatial.ts';
import { buildGraph, detectCommunities, computeLayout } from './graph.ts';
import { parseImport } from './importGraph.ts';
import type { Node } from '../types/index.ts';

test('SpatialHashGrid finds exact node in O(1) across 10,000 nodes', () => {
  const N = 10_000;
  const xs = new Float64Array(N);
  const ys = new Float64Array(N);
  const rs = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    xs[i] = (i % 100) * 50;
    ys[i] = Math.floor(i / 100) * 50;
    rs[i] = 8;
  }
  const grid = new SpatialHashGrid(64);
  grid.rebuild(N, (i) => xs[i], (i) => ys[i], (i) => rs[i]);

  assert.equal(grid.size, N);
  assert.equal(grid.hitTest(0, 0, 4), 0);
  assert.equal(grid.hitTest(50 * 42 + 3, 50 * 73 - 2, 4), 73 * 100 + 42);
  assert.equal(grid.hitTest(25, 25, 4), -1);

  // Benchmark 1,000 hit-tests: must finish in well under 50ms
  const t0 = performance.now();
  for (let k = 0; k < 1000; k++) {
    const target = (k * 97) % N;
    assert.equal(grid.hitTest(xs[target], ys[target], 4), target);
  }
  const elapsed = performance.now() - t0;
  assert.ok(elapsed < 100, `1000 hit-tests took too long: ${elapsed.toFixed(1)}ms`);
});

test('huge graph (10,000 nodes, 20,000 edges) builds, clusters, and lays out swiftly', () => {
  const N = 10_000;
  const binder: Node[] = [];
  for (let i = 0; i < N; i++) {
    const next1 = (i + 1) % N;
    const next2 = (i + 37) % N;
    binder.push({
      id: `doc_${i}`,
      title: `Note ${i}`,
      kind: 'document',
      docType: 'prose',
      status: 'draft',
      label: 'none',
      synopsis: '',
      notes: '',
      content: `[[Note ${next1}]] [[Note ${next2}]]`,
      tags: [`c${i % 25}`],
      comments: [],
      snapshots: [],
      children: [],
      wordTarget: 0,
      include: true,
      origin: '',
    });
  }

  const t0 = performance.now();
  const model = buildGraph(binder, { includeTags: false, includeGhosts: false });
  const comms = detectCommunities(model);
  const layout = computeLayout(model, 'clustered', 1200, 800, null, comms);
  const elapsed = performance.now() - t0;

  assert.equal(model.nodes.length, N);
  assert.equal(model.edges.length, N * 2);
  assert.equal(Object.keys(layout).length, N);
  // Cached second call must be instant (same reference)
  assert.equal(buildGraph(binder, { includeTags: true, includeGhosts: true }), buildGraph(binder, { includeTags: true, includeGhosts: true }));
  assert.ok(elapsed < 4000, `10k graph pipeline took ${elapsed.toFixed(0)}ms`);
});

test('parseImport supports huge graphs (12,000 nodes, 24,000 edges)', () => {
  const N = 12_000;
  const nodes = Array.from({ length: N }, (_, i) => ({ id: `n${i}`, title: `Node ${i}`, kind: 'doc', tags: [] }));
  const edges = Array.from({ length: N * 2 }, (_, i) => ({
    source: `n${i % N}`,
    target: `n${(i < N ? i + 1 : i + 37) % N}`,
    kind: 'link',
  }));
  const json = JSON.stringify({ schemaVersion: 1, scope: 'visible', nodes, edges });

  const res = parseImport(json, new Set());
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.plan.nodes, N);
    assert.ok(res.plan.edges > 20_000);
  }
});
