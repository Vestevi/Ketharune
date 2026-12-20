import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLayout3D,
  computePlanetLayout3D,
  DEFAULT_CAMERA_3D,
  DEFAULT_PLANET_CONFIG,
  LAYOUTS_3D,
  PLANET_SHAPES,
  projectPoint3D,
  sanitizeCamera3D,
  sanitizePlanetConfig,
  stepForce3D,
  unprojectDelta3D,
} from './graph3d.ts';
import type { GEdge, GNode, GraphModel } from './graph.ts';

function sampleModel(count = 40): { model: GraphModel; communities: Map<string, number> } {
  const nodes: GNode[] = [];
  const edges: GEdge[] = [];
  const byId = new Map<string, GNode>();
  const communities = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    const n: GNode = {
      id: `n${i}`,
      title: `Node ${i}`,
      kind: i % 9 === 0 ? 'tag' : 'doc',
      docId: i % 9 === 0 ? undefined : `n${i}`,
      tags: [],
      folder: '',
      degree: 2,
      x: 0,
      y: 0,
    };
    nodes.push(n);
    byId.set(n.id, n);
    communities.set(n.id, i % 5);
  }
  for (let i = 0; i < count; i++) {
    const target = `n${(i + 1) % count}`;
    edges.push({ id: `e${i}`, source: `n${i}`, target, kind: 'link' });
  }
  return { model: { nodes, edges, byId }, communities };
}

test('projectPoint3D and unprojectDelta3D roundtrip accurately from any orbit angle', () => {
  const cam = { ...DEFAULT_CAMERA_3D, yaw: 1.12, pitch: -0.47, dist: 820, panX: 35, panY: -20 };
  const p0 = { x: 120, y: -45, z: 78 };
  const proj0 = projectPoint3D(p0, cam, 500, 350);
  assert.equal(proj0.visible, true);

  const dsx = 42;
  const dsy = -29;
  const delta = unprojectDelta3D(dsx, dsy, proj0.scale, cam);
  const p1 = { x: p0.x + delta.x, y: p0.y + delta.y, z: p0.z + delta.z };
  const proj1 = projectPoint3D(p1, cam, 500, 350);

  assert.ok(Math.abs((proj1.sx - proj0.sx) - dsx) < 1e-6, `dx mismatch: ${proj1.sx - proj0.sx}`);
  assert.ok(Math.abs((proj1.sy - proj0.sy) - dsy) < 1e-6, `dy mismatch: ${proj1.sy - proj0.sy}`);
  assert.ok(Math.abs(proj1.depth - proj0.depth) < 1e-6, 'depth must stay invariant on view-plane drag');
});

test('all 3D layouts place every node with finite 3D coordinates', () => {
  const { model, communities } = sampleModel(48);
  for (const kind of LAYOUTS_3D) {
    if (kind === 'custom3d') continue;
    const { positions } = computeLayout3D(model, kind, communities, DEFAULT_PLANET_CONFIG);
    assert.equal(Object.keys(positions).length, model.nodes.length, `layout ${kind} missing nodes`);
    for (const n of model.nodes) {
      const p = positions[n.id];
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z), `non-finite in ${kind}`);
    }
  }
});

test('all planet shapes, rings, and satellites generate valid 3D geometry and visual metadata', () => {
  const { model, communities } = sampleModel(60);
  for (const shape of PLANET_SHAPES) {
    const cfg = {
      ...DEFAULT_PLANET_CONFIG,
      shape,
      hasSatellites: true,
      satelliteCount: 3,
      hasRings: shape === 'ringed' || shape === 'sphere',
    };
    const { positions, meta } = computePlanetLayout3D(model, communities, cfg);
    assert.equal(Object.keys(positions).length, model.nodes.length, `planet ${shape} missing nodes`);
    assert.equal(meta.isPlanet, true);
    assert.equal(meta.shape, shape);
    assert.equal(meta.satellites.length, 3, `planet ${shape} should have 3 satellites`);
    if (shape === 'ringed') assert.equal(meta.hasRings, true);
    if (shape === 'twin') assert.ok((meta.twinOffset ?? 0) > 0);
  }
});

test('planet without satellites creates zero moons', () => {
  const { model, communities } = sampleModel(30);
  const { meta } = computePlanetLayout3D(model, communities, {
    ...DEFAULT_PLANET_CONFIG,
    hasSatellites: false,
    hasRings: false,
    shape: 'sphere',
  });
  assert.equal(meta.satellites.length, 0);
  assert.equal(meta.hasRings, false);
});

test('stepForce3D keeps coordinates finite and respects pinned/dragged nodes', () => {
  const { model, communities } = sampleModel(25);
  const { positions } = computeLayout3D(model, 'force3d', communities, DEFAULT_PLANET_CONFIG);
  const pinnedBefore = { ...positions.n0 };
  const draggedBefore = { ...positions.n1 };
  stepForce3D(
    model.nodes.map((n) => n.id),
    model.edges,
    positions,
    { repulsion: 8000, linkLength: 90, gravity: 0.03, dragId: 'n1', pinnedIds: new Set(['n0']) },
  );
  assert.deepEqual(positions.n0, pinnedBefore);
  assert.deepEqual(positions.n1, draggedBefore);
  for (const n of model.nodes) {
    const p = positions[n.id];
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
  }
});

test('sanitizeCamera3D and sanitizePlanetConfig clamp invalid inputs safely', () => {
  const cam = sanitizeCamera3D({ yaw: 0.2, pitch: 99, dist: 5, panX: 'bad', panY: 12, fov: 99999 });
  assert.ok(cam);
  assert.equal(cam.pitch, 1.48);
  assert.equal(cam.dist, 90);
  assert.equal(cam.panX, 0);
  assert.equal(cam.fov, 1400);

  const cfg = sanitizePlanetConfig({ shape: 'unknown', satelliteCount: 50, hasSatellites: false, surfaceMode: 'layered' });
  assert.equal(cfg.shape, DEFAULT_PLANET_CONFIG.shape);
  assert.equal(cfg.satelliteCount, 6);
  assert.equal(cfg.hasSatellites, false);
  assert.equal(cfg.surfaceMode, 'layered');
});
