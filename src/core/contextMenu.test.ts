import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ContextMenuManager,
  computeContextMenuPosition,
  computeSubmenuPosition,
  sanitizeContextMenuItems,
} from './ContextMenuManager.ts';

describe('ContextMenuManager & geometry', () => {
  it('clamps primary context menu inside viewport bounds near right and bottom edges', () => {
    const pos = computeContextMenuPosition(1260, 700, 240, 320, 1280, 720);
    assert.ok(pos.left >= 10);
    assert.ok(pos.left + 240 <= 1270);
    assert.ok(pos.top >= 10);
    assert.ok(pos.top + 320 <= 710);
  });

  it('flips submenu to the left when opening near the right viewport edge', () => {
    const rightSide = computeSubmenuPosition(1240, 1020, 120, 210, 180, 1280, 720);
    assert.equal(rightSide.flippedX, true);
    assert.ok(rightSide.left < 1020);
    assert.ok(rightSide.left >= 10);

    const normalSide = computeSubmenuPosition(320, 100, 120, 210, 180, 1280, 720);
    assert.equal(normalSide.flippedX, false);
    assert.equal(normalSide.left, 316);
  });

  it('sanitizes redundant separators and empty submenus', () => {
    const clean = sanitizeContextMenuItems([
      { type: 'separator' },
      { id: 'a', label: 'Copy' },
      { type: 'separator' },
      { type: 'separator' },
      { id: 'emptySub', label: 'Empty', submenu: [{ type: 'separator' }] },
      { id: 'b', label: 'Paste' },
      { type: 'separator' },
    ]);
    assert.deepEqual(
      clean.map((i) => ('id' in i ? i.id : i.type)),
      ['a', 'separator', 'b'],
    );
  });

  it('manages open/close lifecycle and notifies subscribers', () => {
    const mgr = new ContextMenuManager();
    let calls = 0;
    const unsub = mgr.subscribe(() => { calls += 1; });

    mgr.open(150, 200, [{ id: 'open', label: 'Open' }], { title: 'Chapter 1' });
    assert.equal(mgr.getState().open, true);
    assert.equal(mgr.getState().title, 'Chapter 1');
    assert.equal(calls, 1);

    mgr.close();
    assert.equal(mgr.getState().open, false);
    assert.equal(calls, 2);
    unsub();
  });
});
