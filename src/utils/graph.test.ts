import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGraph, extractLinks, extractTags, normalizeTitle,
  connectedComponents, pageRank, analyze, computeLayout, computeLayoutWithMeta, computeGraphStructure,
  localGraph, localDepths, shortestPath, detectCommunities,
  degreeStats, betweenness, closeness, commonNeighbors,
  betweennessAdaptive, harmonicCloseness, diagnose, findUnlinkedMentions,
} from './graph.ts';
import type { GraphModel, GNode, GEdge } from './graph.ts';
import type { Node } from '../types/index.ts';

function n(id: string, extra: Partial<GNode> = {}): GNode {
  return { id, title: id, kind: 'doc', docId: id, tags: [], folder: '', degree: 0, x: 0, y: 0, ...extra };
}
function model(nodes: GNode[], edges: Array<[string, string, 'link' | 'tag']>): GraphModel {
  const byId = new Map(nodes.map((x) => [x.id, x]));
  const es: GEdge[] = edges.map(([s, t, k], i) => ({ id: `${k}:${s}->${t}:${i}`, source: s, target: t, kind: k }));
  for (const e of es) { byId.get(e.source)!.degree++; byId.get(e.target)!.degree++; }
  return { nodes, edges: es, byId };
}

test('empty graph', () => {
  const m = model([], []);
  assert.deepEqual(connectedComponents(m), []);
  assert.equal(pageRank(m).size, 0);
  const a = analyze(m, detectCommunities(m));
  assert.equal(a.components.length, 0);
  assert.equal(a.top.length, 0);
  assert.equal(a.isolated.length, 0);
});

test('single node', () => {
  const m = model([n('a')], []);
  assert.deepEqual(connectedComponents(m), [['a']]);
  assert.equal(pageRank(m).get('a'), 1);
  assert.equal(analyze(m, detectCommunities(m)).isolated.length, 1);
});

test('two disconnected components', () => {
  const m = model([n('a'), n('b'), n('c'), n('d')], [['a', 'b', 'link'], ['c', 'd', 'link']]);
  const comps = connectedComponents(m);
  assert.equal(comps.length, 2);
  assert.deepEqual(comps.map((c) => c.length).sort(), [2, 2]);
});

test('isolated detection ignores tags/ghosts', () => {
  const m = model([n('a'), n('b'), n('t', { kind: 'tag' }), n('g', { kind: 'ghost' })], [['a', 't', 'tag']]);
  const iso = analyze(m, detectCommunities(m)).isolated.map((x) => x.id);
  assert.deepEqual(iso.sort(), ['b']);
});

test('directed pagerank flows to targets and sums to 1', () => {
  const m = model([n('a'), n('b'), n('c')], [['a', 'b', 'link'], ['a', 'c', 'link']]);
  const r = pageRank(m);
  const sum = [...r.values()].reduce((x, y) => x + y, 0);
  assert.ok(Math.abs(sum - 1) < 1e-6, `sum=${sum}`);
  assert.ok(r.get('b')! > r.get('a')!, 'targets outrank source');
  assert.ok(r.get('c')! > r.get('a')!);
});

test('pagerank handles dangling nodes', () => {
  const m = model([n('a'), n('b')], [['a', 'b', 'link']]);
  const r = pageRank(m);
  assert.ok(Math.abs([...r.values()].reduce((x, y) => x + y, 0) - 1) < 1e-6);
});

test('extract links and tags', () => {
  assert.deepEqual(extractLinks('see [[A]] and [[B|alias]] and [[C#sec]]'), ['A', 'B', 'C']);
  assert.deepEqual(extractTags('text #one #two, #three.'), ['one', 'two', 'three']);
  assert.equal(normalizeTitle('  Hello   World '), 'hello world');
  assert.equal(normalizeTitle('\u200BГлава 1'), 'глава 1');
});

test('buildGraph dedups duplicate links and creates ghosts', () => {
  const binder = [
    { id: 'd1', title: 'Alpha', kind: 'document', content: '[[Beta]] [[Beta]] [[Missing]] #tag1', children: [], tags: [] },
    { id: 'd2', title: 'Beta', kind: 'document', content: '', children: [], tags: [] },
  ] as any;
  const m = buildGraph(binder, { includeTags: true, includeGhosts: true });
  const linkEdges = m.edges.filter((e) => e.kind === 'link');
  assert.equal(linkEdges.filter((e) => e.source === 'd1' && e.target === 'd2').length, 1);
  assert.ok(m.byId.has('ghost:missing'));
  assert.ok(m.byId.has('tag:tag1'));
});

test('buildGraph without ghosts omits unresolved', () => {
  const binder = [{ id: 'd1', title: 'A', kind: 'document', content: '[[Nope]]', children: [], tags: [] }] as any;
  const m = buildGraph(binder, { includeTags: false, includeGhosts: false });
  assert.equal(m.nodes.length, 1);
});

test('buildGraph vault link mode omits synthetic folder and tag hubs and resolves extensions', () => {
  const binder = [
    {
      id: 'f1',
      title: 'Chapters',
      kind: 'folder',
      children: [
        { id: 'd1', title: 'Intro', fileExt: 'md', kind: 'document', content: '[[Hero.md]] [[map.png]] #secret', children: [], tags: ['meta'] },
        { id: 'd2', title: 'Hero', fileExt: 'md', kind: 'document', content: '', children: [], tags: [] },
        { id: 'd3', title: 'map', fileExt: 'png', kind: 'document', content: '', children: [], tags: [] },
      ],
    },
  ] as any;
  const vault = buildGraph(binder, { includeTags: false, includeGhosts: true, includeFolders: false, includeNesting: false });
  assert.equal(vault.nodes.filter((x) => x.kind === 'folder').length, 0);
  assert.equal(vault.nodes.filter((x) => x.kind === 'tag').length, 0);
  assert.equal(vault.edges.filter((e) => e.kind === 'link').length, 2);
  assert.equal(vault.byId.get('d1')!.degree, 2);
  assert.equal(vault.byId.get('d2')!.degree, 1);
  assert.equal(vault.byId.get('d3')!.degree, 1);
});

test('computeLayout keeps all 40 nodes cleanly separated with zero overlaps', () => {
  const nodes: GNode[] = [];
  const edges: Array<[string, string, 'link']> = [];
  for (let i = 0; i < 40; i++) nodes.push(n(`n${i}`));
  for (let i = 1; i < 14; i++) edges.push(['n0', `n${i}`, 'link']);
  for (let i = 14; i < 28; i++) edges.push([`n${(i % 13) + 1}`, `n${i}`, 'link']);
  for (let i = 28; i < 36; i++) edges.push(['n14', `n${i}`, 'link']);
  // n36..n39 are isolated
  const m = model(nodes, edges);
  const comms = detectCommunities(m);
  for (const kind of ['radial', 'hierarchical', 'clustered'] as const) {
    const res = computeLayoutWithMeta(m, kind, 800, 600, null, comms);
    let minDist = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = res.positions[nodes[i].id];
        const b = res.positions[nodes[j].id];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < minDist) minDist = d;
      }
    }
    assert.ok(minDist >= 32, `${kind} layout had overlapping nodes: minDist=${minDist.toFixed(1)}`);
  }
  const st = computeGraphStructure(m, null, comms);
  assert.equal(st.get('n0')!.role, 'root');
  assert.equal(st.get('n0')!.tier, 0);
  assert.equal(st.get('n39')!.role, 'isolated');
  assert.equal(st.get('n35')!.role, 'leaf');
});

test('shortest path and no path', () => {
  const m = model([n('a'), n('b'), n('c'), n('x')], [['a', 'b', 'link'], ['b', 'c', 'link']]);
  assert.deepEqual(shortestPath(m, 'a', 'c'), ['a', 'b', 'c']);
  assert.equal(shortestPath(m, 'a', 'x'), null);
  assert.deepEqual(shortestPath(m, 'a', 'a'), ['a']);
});

test('local graph depth and direction', () => {
  const m = model([n('a'), n('b'), n('c'), n('d')], [['a', 'b', 'link'], ['b', 'c', 'link'], ['c', 'd', 'link']]);
  const sub = localGraph(m, 'a', 2, 'out');
  assert.deepEqual(sub.nodes.map((x) => x.id).sort(), ['a', 'b', 'c']);
  const dep = localDepths(m, 'a', 3, 'out');
  assert.equal(dep.get('a'), 0);
  assert.equal(dep.get('b'), 1);
  assert.equal(dep.get('c'), 2);
  assert.equal(dep.get('d'), 3);
});

test('communities separate two cliques', () => {
  const m = model([n('a'), n('b'), n('c'), n('x'), n('y'), n('z')], [
    ['a', 'b', 'link'], ['b', 'c', 'link'], ['a', 'c', 'link'],
    ['x', 'y', 'link'], ['y', 'z', 'link'], ['x', 'z', 'link'],
  ]);
  const c = detectCommunities(m);
  assert.equal(c.get('a'), c.get('b'));
  assert.equal(c.get('b'), c.get('c'));
  assert.equal(c.get('x'), c.get('y'));
  assert.notEqual(c.get('a'), c.get('x'));
});

test('radial layout centers the root and is deterministic', () => {
  const m = model([n('a'), n('b'), n('c')], [['a', 'b', 'link'], ['a', 'c', 'link']]);
  const l1 = computeLayout(m, 'radial', 800, 600, 'a', detectCommunities(m));
  const l2 = computeLayout(m, 'radial', 800, 600, 'a', detectCommunities(m));
  assert.deepEqual(l1, l2);
  assert.equal(l1.a.x, 400);
  assert.equal(l1.a.y, 300);
  assert.notEqual(l1.b.x, l1.c.x);
});

test('hierarchical layout assigns distinct levels', () => {
  const m = model([n('a'), n('b'), n('c')], [['a', 'b', 'link'], ['b', 'c', 'link']]);
  const l = computeLayout(m, 'hierarchical', 800, 600, 'a', detectCommunities(m));
  assert.ok(l.a.y < l.b.y && l.b.y < l.c.y);
});

test('clustered layout places every node', () => {
  const m = model([n('a'), n('b'), n('x'), n('y')], [['a', 'b', 'link'], ['x', 'y', 'link']]);
  const l = computeLayout(m, 'clustered', 800, 600, null, detectCommunities(m));
  for (const id of ['a', 'b', 'x', 'y']) assert.ok(l[id]);
  assert.ok(Math.hypot(l.a.x - l.b.x, l.a.y - l.b.y) < Math.hypot(l.a.x - l.x.x, l.a.y - l.x.y));
});

test('force layout returns empty (handled by simulation)', () => {
  const m = model([n('a')], []);
  assert.deepEqual(computeLayout(m, 'force', 800, 600, null, detectCommunities(m)), {});
});

test('degree stats in/out', () => {
  const m = model([n('a'), n('b'), n('c')], [['a', 'b', 'link'], ['a', 'c', 'link']]);
  const d = degreeStats(m);
  assert.equal(d.get('a')!.out, 2);
  assert.equal(d.get('a')!.in, 0);
  assert.equal(d.get('b')!.in, 1);
  assert.equal(d.get('b')!.out, 0);
});

test('betweenness ranks the star center highest', () => {
  const m = model([n('c'), n('a'), n('b'), n('d')], [['c', 'a', 'link'], ['c', 'b', 'link'], ['c', 'd', 'link']]);
  const bc = betweenness(m);
  const vals = [...bc.entries()].sort((x, y) => y[1] - x[1]);
  assert.equal(vals[0][0], 'c');
  assert.ok(vals[0][1] > 0);
});

test('betweenness is skipped above the node cap', () => {
  const nodes = Array.from({ length: 30 }, (_, i) => n('n' + i));
  const m = model(nodes, []);
  assert.equal(betweenness(m, 10).size, 0);
});

test('closeness is higher for central nodes', () => {
  const m = model([n('c'), n('a'), n('b')], [['c', 'a', 'link'], ['c', 'b', 'link']]);
  const cl = closeness(m);
  assert.ok(cl.get('c')! > cl.get('a')!);
});

test('common neighbors', () => {
  const m = model([n('a'), n('b'), n('x'), n('y')], [['a', 'x', 'link'], ['b', 'x', 'link'], ['a', 'y', 'link']]);
  const c = commonNeighbors(m, 'a', 'b').map((x) => x.id);
  assert.deepEqual(c, ['x']);
});

test('layout after adding a node includes it', () => {
  const m = model([n('a'), n('b')], [['a', 'b', 'link']]);
  const l1 = computeLayout(m, 'radial', 800, 600, 'a', detectCommunities(m));
  const m2 = model([n('a'), n('b'), n('c')], [['a', 'b', 'link'], ['a', 'c', 'link']]);
  const l2 = computeLayout(m2, 'radial', 800, 600, 'a', detectCommunities(m2));
  assert.ok(l1.c === undefined);
  assert.ok(l2.c);
});
test('adaptive betweenness is exact on small graphs', () => {
  const m = model([n('a'), n('b'), n('c')], [['a', 'b', 'link'], ['a', 'c', 'link']]);
  const r = betweennessAdaptive(m);
  assert.equal(r.approximate, false);
  assert.ok(r.scores.get('a')! > 0);
});

test('adaptive betweenness samples deterministically on large graphs', () => {
  const nodes = Array.from({ length: 900 }, (_, i) => n('n' + i));
  const edges: Array<[string, string, 'link']> = [];
  for (let i = 1; i < 900; i++) edges.push(['n' + (i - 1), 'n' + i, 'link']);
  const m = model(nodes, edges);
  const a = betweennessAdaptive(m, 100, 50);
  const b = betweennessAdaptive(m, 100, 50);
  assert.equal(a.approximate, true);
  assert.deepEqual([...a.scores], [...b.scores]);
});

test('harmonic closeness works across disconnected components', () => {
  const m = model([n('a'), n('b'), n('x'), n('y')], [['a', 'b', 'link'], ['x', 'y', 'link']]);
  const r = harmonicCloseness(m);
  assert.equal(r.approximate, false);
  assert.ok(r.scores.get('a')! > 0);
  assert.ok(r.scores.get('x')! > 0);
});

test('diagnose reports structural facts', () => {
  const m = model([n('a'), n('b'), n('g', { kind: 'ghost' })], [['a', 'b', 'link'], ['a', 'b', 'link']]);
  const d = diagnose(m);
  assert.equal(d.unresolved, 1);
  assert.equal(d.duplicateEdges, 1);
  assert.equal(d.isolated, 0);
  const clean = diagnose(model([n('a'), n('b')], [['a', 'b', 'link']]), 'en');
  assert.equal(clean.notes[0], 'No structural problems found.');
});

test('approximate harmonic closeness covers all nodes and tracks exact ordering', () => {
  const m = model([n('a'), n('b'), n('c'), n('d'), n('e'), n('f')], [['a','b','link'],['b','c','link'],['c','d','link'],['d','e','link'],['e','f','link']]);
  const approx = harmonicCloseness(m, 2, 3);
  const exact = harmonicCloseness(m, 100, 3);
  assert.equal(approx.approximate, true);
  for (const id of ['a','b','c','d','e','f']) assert.ok(approx.scores.get(id)! > 0, id);
  assert.ok(approx.scores.get('c')! > approx.scores.get('a')!);
  assert.ok(exact.scores.get('c')! > exact.scores.get('a')!);
});

test('findUnlinkedMentions finds plain mentions and skips existing wiki-links', () => {
  const mk = (id: string, title: string, content: string): Node => ({
    id, title, kind: 'document', docType: 'prose', content, synopsis: '', notes: '',
    status: 'draft', label: 'none', tags: [], comments: [], snapshots: [], children: [],
    wordTarget: 0, include: true, origin: '',
  });
  const target = mk('t1', 'Северный маяк', '');
  const dLinked = mk('d1', 'Глава 1', 'Мы видели [[Северный маяк]] в тумане.');
  const dPlain = mk('d2', 'Глава 2', 'Вдалеке виднелся Северный маяк на мысу.');
  const mentions = findUnlinkedMentions([target, dLinked, dPlain], target);
  assert.equal(mentions.length, 1);
  assert.equal(mentions[0].sourceId, 'd2');
});

test('buildGraph connects .canvas files to referenced vault notes, edges, markdown links, and aliases', () => {
  const canvasContent = JSON.stringify({
    nodes: [
      { id: 'c1', type: 'file', file: 'Предистория/Койперский бильярд/Второй астероид.md', x: -300, y: -70, width: 400, height: 400 },
      { id: 'c2', type: 'file', file: 'Предистория/Политика/ООН.md', x: 1035, y: -1080, width: 400, height: 400 },
      { id: 'c3', type: 'text', text: 'См. [договор](Предистория/Политика/ООН.md) и [[Старое имя]]', x: 0, y: 0, width: 200, height: 100 },
    ],
    edges: [
      { id: 'e1', fromNode: 'c1', toNode: 'c2' },
    ],
  });
  const binder = [
    {
      id: 'fld_pre',
      title: 'Предистория',
      kind: 'folder',
      children: [
        {
          id: 'fld_kb',
          title: 'Койперский бильярд',
          kind: 'folder',
          children: [
            { id: 'ast', title: 'Второй астероид', fileExt: 'md', kind: 'document', content: 'Текст', tags: [], children: [] },
          ],
        },
        {
          id: 'fld_pol',
          title: 'Политика',
          kind: 'folder',
          children: [
            { id: 'un', title: 'ООН', fileExt: 'md', kind: 'document', notes: 'aliases: Старое имя, UN', content: 'См. [астероид](Второй%20астероид.md)', tags: [], children: [] },
          ],
        },
      ],
    },
    { id: 'cv', title: 'Кали-Юга', fileExt: 'canvas', kind: 'document', content: canvasContent, tags: [], children: [] },
  ] as any;
  const g = buildGraph(binder, { includeTags: false, includeGhosts: false, includeFolders: false, includeNesting: false });
  assert.equal(g.byId.get('cv')?.title, 'Кали-Юга.canvas');
  const edges = g.edges.map((e) => `${e.source}->${e.target}`);
  assert.ok(edges.includes('cv->ast'), 'canvas connects to asteroid file');
  assert.ok(edges.includes('cv->un'), 'canvas connects to UN file');
  assert.ok(edges.includes('ast->un'), 'canvas card edge links asteroid to UN');
  assert.ok(edges.includes('un->ast'), 'markdown link connects UN to asteroid');
});

test('buildGraph connects same-stem .canvas to .md file cleanly without self-loop', () => {
  const canvasContent = JSON.stringify({
    nodes: [
      { id: 'c1', type: 'file', file: 'Предистория/Кали-Юга.md', x: 0, y: 0, width: 320, height: 240 },
    ],
    edges: [],
  });
  const binder = [
    {
      id: 'fld',
      title: 'Предистория',
      kind: 'folder',
      children: [
        { id: 'ky_md', title: 'Кали-Юга', fileExt: 'md', kind: 'document', content: 'Статья о Кали-Юге', tags: [], children: [] },
      ],
    },
    { id: 'ky_cv', title: 'Кали-Юга', fileExt: 'canvas', kind: 'document', content: canvasContent, tags: [], children: [] },
  ] as any;
  const g = buildGraph(binder, { includeTags: false, includeGhosts: false, includeFolders: false, includeNesting: false });
  const edges = g.edges.map((e) => `${e.source}->${e.target}`);
  assert.ok(edges.includes('ky_cv->ky_md'), 'canvas links to same-stem markdown file');
  assert.ok(!edges.includes('ky_cv->ky_cv'), 'canvas must not self-loop');
});

test('buildGraph reflects explicit 1:N Corkboard cardLinks as real graph edges', () => {
  const binder = [
    { id: 'c1', title: 'Главная карточка', fileExt: 'md', kind: 'document', content: '', tags: [], children: [] },
    { id: 'c2', title: 'Сцена А', fileExt: 'md', kind: 'document', content: '', tags: [], children: [] },
    { id: 'c3', title: 'Сцена Б', fileExt: 'md', kind: 'document', content: '', tags: [], children: [] },
  ] as any;
  const g = buildGraph(binder, {
    includeTags: false,
    includeGhosts: false,
    includeFolders: false,
    includeNesting: false,
    cardLinks: [
      { id: 'l1', sourceId: 'c1', targetId: 'c2', label: 'ведёт к', kind: 'oneToMany' },
      { id: 'l2', sourceId: 'c1', targetId: 'c3', label: 'ведёт к', kind: 'oneToMany' },
    ],
  });
  const edges = g.edges.map((e) => `${e.source}->${e.target}`);
  assert.ok(edges.includes('c1->c2'));
  assert.ok(edges.includes('c1->c3'));
  assert.equal(g.byId.get('c1')?.degree, 2);
});
