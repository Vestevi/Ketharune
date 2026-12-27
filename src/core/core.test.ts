import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AppConfig,
  TypedEventBus,
  WorkspaceViewRegistry,
  DesignRegistry,
  CommandRegistry,
  DocumentTreeManager,
  PerformanceMonitor,
  RustComputeBridge,
  workspaceViewRegistry,
  designRegistry,
} from './index.ts';
import type { Node } from '../types/index.ts';

function makeNode(id: string, kind: 'folder' | 'document', children: Node[] = [], content = ''): Node {
  return {
    id,
    title: id,
    kind,
    docType: 'prose',
    status: 'draft',
    label: 'none',
    synopsis: '',
    notes: '',
    content,
    tags: [],
    comments: [],
    snapshots: [],
    children,
    wordTarget: 0,
    include: true,
    origin: '',
  };
}

test('AppConfig exposes consistent version formatting and metadata', () => {
  const cfg = AppConfig.create('0.2.5');
  assert.equal(cfg.name, 'Ketharune');
  assert.equal(cfg.author, 'Vestevi');
  assert.equal(cfg.license, 'GPL-3.0-only');
  assert.equal(cfg.versionTag, 'v0.2.5');
  assert.equal(cfg.fullTitle, 'Ketharune v0.2.5');
  assert.equal(cfg.cyberBanner, 'KETHARUNE//0.2.5');
  assert.ok(cfg.welcomeFooterKey.includes('0.2.5'));
  assert.equal(cfg.isTauriRuntime(), false);
});

test('TypedEventBus isolates failing listeners and supports once/off', () => {
  const bus = new TypedEventBus<{ ping: number }>();
  const received: number[] = [];
  bus.on('ping', () => {
    throw new Error('intentional listener error');
  });
  const unsub = bus.on('ping', (n) => received.push(n));
  let onceVal = 0;
  bus.once('ping', (n) => {
    onceVal = n;
  });

  const origErr = console.error;
  console.error = () => {};
  try {
    bus.emit('ping', 10);
    bus.emit('ping', 20);
    assert.deepEqual(received, [10, 20]);
    assert.equal(onceVal, 10);
    unsub();
    bus.emit('ping', 30);
    assert.deepEqual(received, [10, 20]);
  } finally {
    console.error = origErr;
  }
});

test('WorkspaceViewRegistry, DesignRegistry & CommandRegistry follow open/closed extensibility', () => {
  const viewsNoAcademy = workspaceViewRegistry.listVisible({ showAcademyInProject: false });
  const viewsWithAcademy = workspaceViewRegistry.listVisible({ showAcademyInProject: true });
  assert.equal(viewsWithAcademy.length, viewsNoAcademy.length + 1);
  assert.ok(!viewsNoAcademy.some((v) => v.id === 'academy'));
  assert.ok(viewsWithAcademy.some((v) => v.id === 'academy'));

  const customViews = new WorkspaceViewRegistry();
  customViews.register({ id: 'editor', labelKey: 'Редактор', shortLabelKey: 'Письмо', group: 'write', order: 1 });
  assert.equal(customViews.listAll().length, 1);

  assert.equal(designRegistry.listAll().length, 5);
  assert.equal(designRegistry.nextDesign('current'), 'new');
  assert.equal(designRegistry.nextDesign('cyber'), 'current');
  const customDesigns = new DesignRegistry([
    { id: 'current', labelKey: 'Classic', subtitleKey: 'Sub', keywords: ['classic'], railPosition: 'top' },
  ]);
  assert.equal(customDesigns.get('current')?.labelKey, 'Classic');

  const reg = new CommandRegistry<{ ready: boolean }>();
  reg.registerProvider({
    id: 'core',
    getCommands: () => [
      { id: 'c1', category: 'Edit', label: 'Save', keywords: ['write'], execute: () => {} },
      { id: 'c2', category: 'Pro', label: 'Hidden', keywords: [], isEnabled: (ctx) => ctx.ready, execute: () => {} },
    ],
  });
  assert.equal(reg.resolve({ ready: false }).length, 1);
  assert.equal(reg.resolve({ ready: true }).length, 2);
  assert.equal(reg.search({ ready: true }, 'write').length, 1);
});

test('DocumentTreeManager performs O(1) lookups and O(depth) surgical immutable updates at 5,000-node scale', () => {
  const mgr = new DocumentTreeManager();
  const binder: Node[] = [];
  for (let f = 0; f < 50; f++) {
    const docs: Node[] = [];
    for (let d = 0; d < 100; d++) {
      docs.push(makeNode(`doc-${f}-${d}`, 'document', [], `content ${f}-${d}`));
    }
    binder.push(makeNode(`folder-${f}`, 'folder', docs));
  }

  const idx = mgr.getIndex(binder);
  assert.equal(idx.docCount, 5000);
  assert.equal(idx.folderCount, 50);
  assert.equal(mgr.findById(binder, 'doc-49-99')?.id, 'doc-49-99');

  // Surgical update preserves untouched sibling folders by reference!
  const updated = mgr.updateById(binder, 'doc-49-99', { content: 'edited' });
  assert.notEqual(updated, binder);
  assert.equal(updated[0], binder[0], 'untouched folder 0 must preserve exact object reference');
  assert.equal(updated[48], binder[48], 'untouched folder 48 must preserve exact object reference');
  assert.notEqual(updated[49], binder[49], 'modified folder 49 must be cloned');
  assert.equal(mgr.findById(updated, 'doc-49-99')?.content, 'edited');

  // Batch update
  const patched = mgr.batchUpdate(
    updated,
    new Map([
      ['doc-0-0', { status: 'done' as const }],
      ['doc-49-99', { status: 'revision' as const }],
    ]),
  );
  assert.equal(mgr.findById(patched, 'doc-0-0')?.status, 'done');
  assert.equal(mgr.findById(patched, 'doc-49-99')?.status, 'revision');

  // Extraction
  const { list: afterDel, removed } = mgr.extractById(patched, 'doc-49-99');
  assert.equal(removed?.id, 'doc-49-99');
  assert.equal(mgr.findById(afterDel, 'doc-49-99'), null);
  assert.equal(mgr.flattenDocuments(afterDel).length, 4999);
});

test('PerformanceMonitor tracks bounded samples and RustComputeBridge gracefully degrades in Node', async () => {
  const pm = new PerformanceMonitor(50);
  for (let i = 0; i < 60; i++) pm.record('op', i + 1);
  const summary = pm.getSummary('op');
  assert.equal(summary.length, 1);
  assert.equal(summary[0].count, 50);
  assert.equal(summary[0].maxMs, 60);

  const bridge = new RustComputeBridge();
  assert.equal(bridge.isAvailable(), false);
  assert.equal(await bridge.analyzeProjectMetrics([{ id: '1', content: 'hello' }]), null);
});
