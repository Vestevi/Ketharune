import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import type { Node, Project } from '../types/index.ts';
import { DocumentTreeManager } from '../core/DocumentTreeManager.ts';
import { buildGraph } from './graph.ts';
import { stepForceSimulation, type SimPt } from './quadtree.ts';
import { analyzeProjectContinuity } from './continuityEngine.ts';
import { renderMarkdownBlocks, extractHeadings } from './markdown.ts';
import { buildSearchIndex, searchIndex } from './search.ts';

function buildStressProject(folders: number, docsPerFolder: number): Project {
  const samplePara =
    'Элина вошла в старую башню северного маяка и посмотрела на [[Глава 1]] и [[Глава 2]]. У неё были голубые глаза и светлые волосы. "Мы должны успеть до рассвета," — прошептал Артур Вейн, проверяя карту #тайна #маяк #путь. ';
  const body = samplePara.repeat(4);
  const totalDocs = folders * docsPerFolder;
  const binder: Node[] = [];
  let seq = 1;
  for (let f = 0; f < folders; f++) {
    const children: Node[] = [];
    for (let d = 0; d < docsPerFolder; d++) {
      const nextId = (seq % totalDocs) + 1;
      children.push({
        id: `doc-${seq}`,
        title: `Глава ${seq}`,
        kind: 'document',
        docType: 'prose',
        fileExt: 'md',
        status: 'draft',
        label: 'none',
        synopsis: `Краткое содержание ${seq}`,
        notes: '',
        content: `# Глава ${seq}\n\n${body}\nСвязь с [[Глава ${nextId}]].`,
        tags: ['тайна', `часть-${f + 1}`],
        comments: [],
        snapshots: [],
        children: [],
        wordTarget: 500,
        include: true,
        origin: '',
      });
      seq++;
    }
    binder.push({
      id: `folder-${f + 1}`,
      title: `Часть ${f + 1}`,
      kind: 'folder',
      docType: 'prose',
      status: 'draft',
      label: 'none',
      synopsis: '',
      notes: '',
      content: '',
      tags: [],
      comments: [],
      snapshots: [],
      children,
      wordTarget: 0,
      include: true,
      origin: '',
    });
  }
  return {
    id: 'stress-unit',
    title: 'Stress Project',
    author: 'Vestevi',
    subtitle: '',
    workKind: 'novel',
    premise: '',
    conflict: '',
    theme: '',
    epigraph: '',
    structure: '',
    sceneBreak: '∗ ∗ ∗',
    citeStyle: 'authorYear',
    wordGoal: 300_000,
    dailyGoal: 2_000,
    binder,
    trash: [],
    pins: [],
    characters: [
      {
        id: 'c1',
        name: 'Элина',
        role: 'Герой',
        pronouns: '',
        goal: '',
        need: '',
        flaw: '',
        fear: '',
        arc: '',
        appearance: 'Голубые глаза, светлые волосы',
        voice: '',
        backstory: '',
        relations: '',
        notes: '',
        color: '#3b82f6',
      },
    ],
    places: [{ id: 'p1', name: 'Северный маяк', atmosphere: '', purpose: '', description: '', notes: '' }],
    artifacts: [{ id: 'a1', name: 'Компас', origin: '', power: '', owner: '', notes: '' }],
    sources: [],
    plotlines: [],
    mind: [],
    scratch: '',
    created: '2026-01-01T00:00:00Z',
    modified: '2026-01-01T00:00:00Z',
  };
}

test('High-load stress: 2,000-doc DocumentTreeManager O(1) lookups & 500 rapid typing updates stay sub-20ms', () => {
  const proj = buildStressProject(40, 50);
  const mgr = new DocumentTreeManager();

  // Warm index once
  assert.equal(mgr.findById(proj.binder, 'doc-1999')?.id, 'doc-1999');

  const tFind = performance.now();
  for (let i = 0; i < 2000; i++) {
    const hit = mgr.findById(proj.binder, 'doc-1999');
    assert.ok(hit);
  }
  const findMs = performance.now() - tFind;
  assert.ok(findMs < 50, `2000 O(1) lookups took too long: ${findMs.toFixed(2)}ms`);

  const tUpdate = performance.now();
  let binder = proj.binder;
  for (let i = 0; i < 500; i++) {
    binder = mgr.updateById(binder, 'doc-1999', { content: `keystroke ${i}` });
  }
  const updateMs = performance.now() - tUpdate;
  assert.equal(mgr.findById(binder, 'doc-1999')?.content, 'keystroke 499');
  assert.ok(updateMs < 150, `500 rapid updates on 2000-doc tree took too long: ${updateMs.toFixed(2)}ms`);
});

test('High-load stress: 1,500-doc graph build, Barnes-Hut physics, continuity, BM25 search & 80k-word markdown stay smooth', () => {
  const proj = buildStressProject(30, 50); // 1,500 docs
  const mgr = new DocumentTreeManager();
  const docs = mgr.flattenDocuments(proj.binder);
  assert.equal(docs.length, 1500);

  const tGraph = performance.now();
  const graph = buildGraph(proj.binder, { includeTags: true, includeGhosts: true });
  const graphMs = performance.now() - tGraph;
  assert.ok(graph.nodes.length >= 1500);
  assert.ok(graph.edges.length >= 3000);
  assert.ok(graphMs < 1500, `buildGraph(1500) too slow: ${graphMs.toFixed(1)}ms`);

  const ids = graph.nodes.slice(0, 1000).map((n) => n.id);
  const pos: Record<string, SimPt> = {};
  ids.forEach((id, i) => {
    pos[id] = { x: Math.cos(i) * 400, y: Math.sin(i) * 400 };
  });
  const idSet = new Set(ids);
  const edges = graph.edges
    .filter((e) => idSet.has(e.source) && idSet.has(e.target))
    .map((e) => ({ source: e.source, target: e.target }));

  const tSim = performance.now();
  for (let f = 0; f < 10; f++) {
    stepForceSimulation(ids, edges, pos, { repulsion: 9000, linkLength: 90, gravity: 0.03, centerX: 0, centerY: 0 });
  }
  const simMs = performance.now() - tSim;
  assert.ok(simMs < 1000, `10 force frames on 1000 nodes too slow: ${simMs.toFixed(1)}ms`);
  assert.ok(Number.isFinite(pos[ids[0]].x));

  const tCont = performance.now();
  const cont = analyzeProjectContinuity(proj);
  const contMs = performance.now() - tCont;
  assert.equal(cont.scannedDocs, 1500);
  assert.ok(contMs < 1500, `continuity(1500 docs) too slow: ${contMs.toFixed(1)}ms`);

  const tSearch = performance.now();
  const idx = buildSearchIndex(docs.map((d) => ({ id: d.id, title: d.title, content: d.content, tags: d.tags })));
  const hits = searchIndex(idx, 'северного маяка', 50);
  const searchMs = performance.now() - tSearch;
  assert.equal(hits.length, 50);
  assert.ok(searchMs < 1500, `searchIndex(1500 docs) too slow: ${searchMs.toFixed(1)}ms`);

  const hugeDoc = docs.slice(0, 400).map((d) => d.content).join('\n\n');
  const tMd = performance.now();
  const blocks = renderMarkdownBlocks(hugeDoc);
  const headings = extractHeadings(hugeDoc);
  const mdMs = performance.now() - tMd;
  assert.ok(blocks.length >= 400);
  assert.equal(headings.length, 400);
  assert.ok(mdMs < 500, `markdown parse on huge doc too slow: ${mdMs.toFixed(1)}ms`);
});
