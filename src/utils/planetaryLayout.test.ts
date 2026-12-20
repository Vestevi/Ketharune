import assert from 'node:assert/strict';
import test from 'node:test';
import type { GraphModel, GNode } from './graph.ts';
import {
  PLANET_PRESETS,
  buildPlanetPreset,
  computePlanetarySystem,
  createDefaultPlanetarySystem,
  isNodeOutsidePlanetBounds,
  makeDefaultPlanet,
  makeRingDef,
  sanitizePlanetarySystem,
} from './planetaryLayout.ts';

function makeModel(nodes: Array<Partial<GNode> & { id: string; title: string }>): GraphModel {
  const full: GNode[] = nodes.map((n) => ({
    id: n.id,
    title: n.title,
    kind: n.kind ?? 'doc',
    docId: n.docId,
    folder: n.folder ?? '',
    type: n.type ?? 'prose',
    status: n.status ?? 'draft',
    label: n.label ?? 'none',
    tags: n.tags ?? [],
    words: n.words ?? 100,
    degree: n.degree ?? 1,
  }));
  const byId = new Map(full.map((n) => [n.id, n]));
  return { nodes: full, edges: [], byId, allTags: [], allFolders: [] };
}

test('default planet has zero rings, sphere shape, and no satellites', () => {
  const sys = createDefaultPlanetarySystem();
  assert.equal(sys.planets.length, 1);
  const p = sys.planets[0];
  assert.equal(p.rings.length, 0);
  assert.equal(p.shape, 'sphere');
  assert.equal(p.hasSatellites, false);
  assert.equal(sys.autoRotate, false);
});

test('all 5 presets produce valid planetary configs', () => {
  const model = makeModel([
    { id: 'folder:f1', title: 'World', kind: 'folder', folder: 'World' },
    { id: 'folder:f2', title: 'Chars', kind: 'folder', folder: 'Chars' },
    { id: 'd1', title: 'Note 1', folder: 'World' },
    { id: 'd2', title: 'Note 2', folder: 'World' },
    { id: 'd3', title: 'Note 3', folder: 'Chars' },
    { id: 'd4', title: 'Note 4', folder: 'Chars' },
  ]);
  const comm = new Map([['d1', 0], ['d2', 0], ['d3', 1], ['d4', 1]]);
  assert.equal(PLANET_PRESETS.length, 5);

  const plain = buildPlanetPreset('plain', model, comm);
  assert.equal(plain.planets[0].rings.length, 0);
  assert.equal(plain.planets[0].hasSatellites, false);

  const rings = buildPlanetPreset('rings', model, comm);
  assert.ok(rings.planets[0].rings.length >= 1);
  assert.equal(rings.planets[0].hasSatellites, false);

  const moons = buildPlanetPreset('moons', model, comm);
  assert.equal(moons.planets[0].rings.length, 0);
  assert.equal(moons.planets[0].hasSatellites, true);

  const both = buildPlanetPreset('rings_moons', model, comm);
  assert.ok(both.planets[0].rings.length >= 1);
  assert.equal(both.planets[0].hasSatellites, true);

  const system = buildPlanetPreset('system', model, comm);
  assert.ok(system.planets.length >= 2);
});

test('supports unlimited planets and unlimited rings per planet', () => {
  const model = makeModel(
    Array.from({ length: 24 }, (_, i) => ({ id: `d${i}`, title: `Doc ${i}` })),
  );
  const sys = createDefaultPlanetarySystem();
  sys.planets = Array.from({ length: 5 }, (_, pi) => {
    const p = makeDefaultPlanet(`p${pi}`, `Planet ${pi}`);
    p.orbitDistance = pi === 0 ? 0 : 400 + pi * 300;
    p.rings = Array.from({ length: 4 }, (_, ri) => makeRingDef(ri));
    return p;
  });
  const sanitized = sanitizePlanetarySystem(sys);
  assert.equal(sanitized.planets.length, 5);
  assert.equal(sanitized.planets[0].rings.length, 4);

  const res = computePlanetarySystem(model, new Map(), sanitized);
  assert.equal(res.meta.planets.length, 5);
  assert.equal(res.meta.planets[2].rings.length, 4);
  assert.equal(Object.keys(res.positions3D).length, 24);
  assert.equal(Object.keys(res.positions2D).length, 24);
});

test('folder or document core is placed at exact planet center', () => {
  const model = makeModel([
    { id: 'folder:core', title: 'Main Folder', kind: 'folder', folder: 'Main' },
    { id: 'd1', title: 'Child 1', folder: 'Main' },
    { id: 'd2', title: 'Child 2', folder: 'Main' },
  ]);
  const sys = createDefaultPlanetarySystem();
  sys.planets[0].coreNodeId = 'folder:core';
  const res = computePlanetarySystem(model, new Map(), sys);
  const corePt = res.positions3D['folder:core'];
  const center = res.meta.planets[0].center;
  assert.equal(corePt.x, center.x);
  assert.equal(corePt.y, center.y);
  assert.equal(corePt.z, center.z);
});

test('per-node assignments (core, surface, ring, satellite, free) are respected', () => {
  const model = makeModel([
    { id: 'core', title: 'Core' },
    { id: 'surf', title: 'Surface' },
    { id: 'ring', title: 'Ring' },
    { id: 'sat', title: 'Satellite' },
    { id: 'free', title: 'Free' },
  ]);
  const sys = createDefaultPlanetarySystem();
  const p = sys.planets[0];
  p.rings = [makeRingDef(0, 1.8)];
  p.hasSatellites = true;
  p.satelliteCount = 2;
  sys.assignments = {
    core: { planetId: p.id, zone: 'core' },
    surf: { planetId: p.id, zone: 'surface' },
    ring: { planetId: p.id, zone: 'ring', ringId: p.rings[0].id },
    sat: { planetId: p.id, zone: 'satellite', satelliteIndex: 1 },
    free: { planetId: p.id, zone: 'free' },
  };
  const res = computePlanetarySystem(model, new Map(), sys);
  assert.equal(res.positions3D['core'].x, 0);
  assert.equal(res.positions3D['core'].z, 0);
  assert.ok(res.positions3D['surf']);
  assert.ok(res.positions3D['ring']);
  assert.ok(res.positions3D['sat']);
  // Free node must not be placed by planetary solver
  assert.equal(res.positions3D['free'], undefined);
  // Ring node radius should be around baseRadius * 1.8
  const rDist = Math.hypot(res.positions3D['ring'].x, res.positions3D['ring'].y, res.positions3D['ring'].z);
  assert.ok(rDist > res.meta.planets[0].baseRadius * 1.5);
});

test('isNodeOutsidePlanetBounds detects boundary violations in 2D and 3D', () => {
  const model = makeModel([{ id: 'd1', title: 'One' }, { id: 'd2', title: 'Two' }]);
  const sys = createDefaultPlanetarySystem();
  const res = computePlanetarySystem(model, new Map(), sys);
  const bound = res.meta.planets[0].maxBoundRadius;

  assert.equal(isNodeOutsidePlanetBounds('d1', { x: 0, y: 0, z: 0 }, res.meta, true), false);
  assert.equal(isNodeOutsidePlanetBounds('d1', { x: bound + 50, y: 0, z: 0 }, res.meta, true), true);
  assert.equal(isNodeOutsidePlanetBounds('d1', { x: 10, y: 10 }, res.meta, false), false);
  assert.equal(isNodeOutsidePlanetBounds('d1', { x: 0, y: bound + 25 }, res.meta, false), true);
});
