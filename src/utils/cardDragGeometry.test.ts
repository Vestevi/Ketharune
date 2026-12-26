import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCardDropTarget, type CardRectInfo } from './cardDragGeometry.ts';

function rect(left: number, top: number, width = 200, height = 140) {
  return { left, top, right: left + width, bottom: top + height, width, height };
}

test('horizontal grid resolves before/after accurately on non-adjacent cards', () => {
  const cards: CardRectInfo[] = [
    { id: 'c1', rect: rect(0, 0) },
    { id: 'c2', rect: rect(216, 0) },
    { id: 'c3', rect: rect(432, 0) },
    { id: 'c4', rect: rect(648, 0) },
  ];
  // Dragging c4 onto left half of c1 -> before c1
  assert.deepEqual(resolveCardDropTarget(40, 70, cards, 'c4', 'horizontal'), { targetId: 'c1', placement: 'before' });
  // Dragging c4 onto right half of c1 -> after c1
  assert.deepEqual(resolveCardDropTarget(160, 70, cards, 'c4', 'horizontal'), { targetId: 'c1', placement: 'after' });
  // Hovering own card slot returns null (no confusing drop bar)
  assert.equal(resolveCardDropTarget(720, 70, cards, 'c4', 'horizontal'), null);
});

test('horizontal grid snaps neighbor swaps with zero deadzone', () => {
  const cards: CardRectInfo[] = [
    { id: 'c1', rect: rect(0, 0) },
    { id: 'c2', rect: rect(216, 0) },
    { id: 'c3', rect: rect(432, 0) },
  ];
  // Dragging c2 onto right half of c1 still snaps to 'before' c1 (not no-op 'after' c1)
  assert.deepEqual(resolveCardDropTarget(180, 70, cards, 'c2', 'horizontal'), { targetId: 'c1', placement: 'before' });
  // Dragging c2 onto left half of c3 still snaps to 'after' c3 (not no-op 'before' c3)
  assert.deepEqual(resolveCardDropTarget(450, 70, cards, 'c2', 'horizontal'), { targetId: 'c3', placement: 'after' });
});

test('horizontal grid handles gaps between cards and row trailing empty space', () => {
  const cards: CardRectInfo[] = [
    { id: 'c1', rect: rect(0, 0) },
    { id: 'c2', rect: rect(216, 0) },
    { id: 'c3', rect: rect(432, 0) },
    { id: 'c4', rect: rect(0, 156) },
  ];
  // In the 16px gap between c1 and c2 while dragging c4
  assert.deepEqual(resolveCardDropTarget(204, 70, cards, 'c4', 'horizontal'), { targetId: 'c1', placement: 'after' });
  assert.deepEqual(resolveCardDropTarget(214, 70, cards, 'c4', 'horizontal'), { targetId: 'c2', placement: 'before' });
  // Past the last card on row 1 while dragging non-adjacent c1 -> inserts after c3
  assert.deepEqual(resolveCardDropTarget(700, 70, cards, 'c1', 'horizontal'), { targetId: 'c3', placement: 'after' });
  // Past c3 while dragging c4 (already right after c3) -> neutral no-op; hovering c3 itself swaps before c3
  assert.equal(resolveCardDropTarget(700, 70, cards, 'c4', 'horizontal'), null);
  assert.deepEqual(resolveCardDropTarget(550, 70, cards, 'c4', 'horizontal'), { targetId: 'c3', placement: 'before' });
});

test('vertical Kanban column resolves top/bottom, gaps, and cross-column drops', () => {
  const colCards: CardRectInfo[] = [
    { id: 'a', rect: rect(10, 100, 240, 90) },
    { id: 'b', rect: rect(10, 200, 240, 90) },
    { id: 'c', rect: rect(10, 300, 240, 90) },
  ];
  // Dragging external card 'x' into column (sameContainer = false)
  assert.deepEqual(resolveCardDropTarget(100, 120, colCards, 'x', 'vertical', false), { targetId: 'a', placement: 'before' });
  assert.deepEqual(resolveCardDropTarget(100, 175, colCards, 'x', 'vertical', false), { targetId: 'a', placement: 'after' });
  assert.deepEqual(resolveCardDropTarget(100, 60, colCards, 'x', 'vertical', false), { targetId: 'a', placement: 'before' });
  assert.deepEqual(resolveCardDropTarget(100, 440, colCards, 'x', 'vertical', false), { targetId: 'c', placement: 'after' });
  // Same-column swap of adjacent cards
  assert.deepEqual(resolveCardDropTarget(100, 175, colCards, 'b', 'vertical', true), { targetId: 'a', placement: 'before' });
});
