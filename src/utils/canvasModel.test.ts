import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeEdgePath,
  computeSmartAlignSnap,
  extractCanvasGraphLinks,
  extractCanvasUserText,
  parseCanvasJson,
  resolveCanvasColor,
  serializeCanvasJson,
} from './canvasModel.ts';

test('parseCanvasJson and serializeCanvasJson roundtrip all 4 node types and edges', () => {
  const sample = {
    nodes: [
      { id: 'g1', type: 'group', x: 0, y: 0, width: 800, height: 500, label: 'Акт I', color: '4' },
      { id: 't1', type: 'text', x: 20, y: 40, width: 260, height: 140, title: 'Ключевая заметка', text: 'См. [[Герой]]', color: '1' },
      { id: 'f1', type: 'file', x: 320, y: 40, width: 320, height: 220, title: 'Сцена кометы', file: 'Предистория/Комета.md' },
      { id: 'l1', type: 'link', x: 20, y: 220, width: 260, height: 100, title: 'Источник фактов', url: 'https://example.com' },
    ],
    edges: [
      { id: 'e1', fromNode: 't1', fromSide: 'right', toNode: 'f1', toSide: 'left', toEnd: 'arrow', label: 'ведет к' },
    ],
  };

  const doc = parseCanvasJson(JSON.stringify(sample));
  assert.equal(doc.nodes.length, 4);
  assert.equal(doc.edges.length, 1);

  const re = parseCanvasJson(serializeCanvasJson(doc));
  assert.equal(re.nodes.length, 4);
  assert.equal(re.edges[0].label, 'ведет к');
  assert.equal(re.nodes[1].title, 'Ключевая заметка');
  assert.equal(re.nodes[2].type, 'file');
  assert.equal(re.nodes[2].title, 'Сцена кометы');
  assert.equal(re.nodes[3].title, 'Источник фактов');
  if (re.nodes[2].type === 'file') {
    assert.equal(re.nodes[2].file, 'Предистория/Комета.md');
  }
});

test('extractCanvasGraphLinks pulls file refs, file-to-file pairs, and wikilinks', () => {
  const raw = JSON.stringify({
    nodes: [
      { id: 'a', type: 'file', file: 'Глава 1.md', x: 0, y: 0, width: 300, height: 200 },
      { id: 'b', type: 'file', file: 'Папка/Глава 2.md', x: 400, y: 0, width: 300, height: 200 },
      { id: 'c', type: 'text', text: 'Связь с [[Тайна|тайной]]', x: 0, y: 260, width: 280, height: 120 },
    ],
    edges: [
      { id: 'e1', fromNode: 'a', toNode: 'b' },
    ],
  });

  const links = extractCanvasGraphLinks(raw);
  assert.deepEqual(links.fileRefs, ['Глава 1.md', 'Папка/Глава 2.md']);
  assert.deepEqual(links.filePairs, [['Глава 1.md', 'Папка/Глава 2.md']]);
  assert.deepEqual(links.textWikilinks, ['Тайна']);
});

test('extractCanvasUserText excludes JSON schema keys and file paths', () => {
  const raw = JSON.stringify({
    nodes: [
      { id: '1', type: 'file', file: 'Предистория/Астероид.md', x: -300, y: -70, width: 400, height: 400, color: '5' },
      { id: '2', type: 'text', text: 'Тихая ночь над океаном', x: 100, y: 100, width: 300, height: 200 },
      { id: '3', type: 'group', label: 'Завязка', x: 0, y: 0, width: 600, height: 400 },
    ],
    edges: [
      { id: 'e1', fromNode: '1', toNode: '2', label: 'причина' },
    ],
  });
  const text = extractCanvasUserText(raw);
  assert.equal(text.includes('Тихая ночь над океаном'), true);
  assert.equal(text.includes('Завязка'), true);
  assert.equal(text.includes('причина'), true);
  assert.equal(text.includes('width'), false);
  assert.equal(text.includes('height'), false);
  assert.equal(text.includes('color'), false);
  assert.equal(text.includes('file'), false);
});

test('resolveCanvasColor and computeEdgePath return valid outputs', () => {
  assert.equal(resolveCanvasColor('5'), '#06b6d4');
  assert.equal(resolveCanvasColor('#123456'), '#123456');
  assert.equal(resolveCanvasColor('invalid'), null);

  const path = computeEdgePath(
    { id: 'a', x: 0, y: 0, width: 200, height: 100 },
    { id: 'b', x: 400, y: 0, width: 200, height: 100 },
  );
  assert.equal(path.fromSide, 'right');
  assert.equal(path.toSide, 'left');
  assert.equal(path.d.startsWith('M '), true);
});

test('computeSmartAlignSnap snaps smoothly within threshold and stays free outside', () => {
  const staticCards = [
    { id: 's1', x: 100, y: 200, width: 280, height: 160 },
  ];
  // Near left edge (104 vs 100 -> delta -4) and top edge (197 vs 200 -> delta +3)
  const hit = computeSmartAlignSnap({ x: 104, y: 197, width: 280, height: 160 }, staticCards, 6);
  assert.equal(hit.dx, -4);
  assert.equal(hit.dy, 3);
  assert.equal(hit.guides.length, 2);

  // Far away -> completely free 1:1 movement (zero snap, zero guides)
  const free = computeSmartAlignSnap({ x: 137, y: 253, width: 280, height: 160 }, staticCards, 6);
  assert.equal(free.dx, 0);
  assert.equal(free.dy, 0);
  assert.equal(free.guides.length, 0);
});
