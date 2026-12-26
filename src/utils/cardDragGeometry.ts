export type DropPlacement = 'before' | 'after';
export type DragAxis = 'horizontal' | 'vertical';

export interface SimpleRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface CardRectInfo {
  id: string;
  rect: SimpleRect;
}

export interface CardDropHit {
  targetId: string;
  placement: DropPlacement;
}

function pointInRect(px: number, py: number, r: SimpleRect): boolean {
  return px >= r.left && px <= r.right && py >= r.top && py <= r.bottom;
}

function isNoOpDrop(
  targetId: string,
  placement: DropPlacement,
  orderedIds: string[],
  dragId: string,
  sameContainer: boolean,
): boolean {
  if (!sameContainer) return false;
  const dragIdx = orderedIds.indexOf(dragId);
  const targetIdx = orderedIds.indexOf(targetId);
  if (dragIdx < 0 || targetIdx < 0) return false;
  return (placement === 'after' && targetIdx === dragIdx - 1) || (placement === 'before' && targetIdx === dragIdx + 1);
}

function finalizeGapHit(
  targetId: string,
  placement: DropPlacement,
  orderedIds: string[],
  dragId: string,
  sameContainer: boolean,
): CardDropHit | null {
  if (isNoOpDrop(targetId, placement, orderedIds, dragId, sameContainer)) return null;
  return { targetId, placement };
}

function smartPlacement(
  candidateId: string,
  rawPlacement: DropPlacement,
  orderedIds: string[],
  dragId: string,
  sameContainer: boolean,
): DropPlacement {
  if (!sameContainer) return rawPlacement;
  const dragIdx = orderedIds.indexOf(dragId);
  const targetIdx = orderedIds.indexOf(candidateId);
  if (dragIdx < 0 || targetIdx < 0) return rawPlacement;
  // Dragging directly onto the immediately preceding card: 'after' would be a no-op (own current slot),
  // so snap directly to 'before' for an effortless, exact swap.
  if (targetIdx === dragIdx - 1) return 'before';
  // Dragging directly onto the immediately following card: 'before' would be a no-op,
  // so snap directly to 'after' for an effortless, exact swap.
  if (targetIdx === dragIdx + 1) return 'after';
  return rawPlacement;
}

/**
 * Resolves the exact target card and insertion side ('before' | 'after') from
 * pointer coordinates and card DOM rects. Supports direct hits, gap snapping,
 * multi-row grids, vertical Kanban columns, and zero-deadzone neighbor swaps.
 */
export function resolveCardDropTarget(
  px: number,
  py: number,
  cards: CardRectInfo[],
  dragId: string,
  axis: DragAxis,
  sameContainer = true,
): CardDropHit | null {
  if (cards.length === 0) return null;

  // If pointer is still inside the dragged card's own slot, keep drop neutral (no misleading line).
  const ownCard = cards.find((c) => c.id === dragId);
  if (ownCard && pointInRect(px, py, ownCard.rect)) {
    return null;
  }

  const orderedIds = cards.map((c) => c.id);
  const others = cards.filter((c) => c.id !== dragId);
  if (others.length === 0) return null;

  if (axis === 'vertical') {
    const sorted = [...others].sort((a, b) => a.rect.top - b.rect.top);
    // Direct vertical hit
    for (const c of sorted) {
      if (py >= c.rect.top && py <= c.rect.bottom) {
        const midY = c.rect.top + c.rect.height / 2;
        const raw: DropPlacement = py < midY ? 'before' : 'after';
        return {
          targetId: c.id,
          placement: smartPlacement(c.id, raw, orderedIds, dragId, sameContainer),
        };
      }
    }
    // Above first card
    if (py < sorted[0].rect.top) {
      return finalizeGapHit(sorted[0].id, 'before', orderedIds, dragId, sameContainer);
    }
    // Below last card
    const last = sorted[sorted.length - 1];
    if (py > last.rect.bottom) {
      return finalizeGapHit(last.id, 'after', orderedIds, dragId, sameContainer);
    }
    // Inside vertical gap between two cards
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i];
      const b = sorted[i + 1];
      if (py > a.rect.bottom && py < b.rect.top) {
        const nearA = py - a.rect.bottom <= b.rect.top - py;
        const chosen = nearA ? a : b;
        const raw: DropPlacement = nearA ? 'after' : 'before';
        return finalizeGapHit(chosen.id, raw, orderedIds, dragId, sameContainer);
      }
    }
    return null;
  }

  // Horizontal multi-row grid ('horizontal')
  for (const c of others) {
    if (pointInRect(px, py, c.rect)) {
      const midX = c.rect.left + c.rect.width / 2;
      const raw: DropPlacement = px < midX ? 'before' : 'after';
      return {
        targetId: c.id,
        placement: smartPlacement(c.id, raw, orderedIds, dragId, sameContainer),
      };
    }
  }

  // Pointer is in a gap between cards or trailing space on a row: find the closest visual row.
  const vertDist = (r: SimpleRect) => (py < r.top ? r.top - py : py > r.bottom ? py - r.bottom : 0);
  let minDy = Infinity;
  for (const c of others) {
    const dy = vertDist(c.rect);
    if (dy < minDy) minDy = dy;
  }
  if (minDy > 110) return null;

  const rowCards = others
    .filter((c) => vertDist(c.rect) <= minDy + 18)
    .sort((a, b) => a.rect.left - b.rect.left);
  if (rowCards.length === 0) return null;

  if (px < rowCards[0].rect.left) {
    return finalizeGapHit(rowCards[0].id, 'before', orderedIds, dragId, sameContainer);
  }
  const lastInRow = rowCards[rowCards.length - 1];
  if (px > lastInRow.rect.right) {
    return finalizeGapHit(lastInRow.id, 'after', orderedIds, dragId, sameContainer);
  }

  // Between two cards horizontally on the same row
  for (let i = 0; i < rowCards.length - 1; i++) {
    const a = rowCards[i];
    const b = rowCards[i + 1];
    if (px >= a.rect.right && px <= b.rect.left) {
      const nearA = px - a.rect.right <= b.rect.left - px;
      const chosen = nearA ? a : b;
      const raw: DropPlacement = nearA ? 'after' : 'before';
      return finalizeGapHit(chosen.id, raw, orderedIds, dragId, sameContainer);
    }
  }

  // Closest card horizontally as fallback
  let best = rowCards[0];
  let bestDx = Infinity;
  for (const c of rowCards) {
    const cx = c.rect.left + c.rect.width / 2;
    const dx = Math.abs(px - cx);
    if (dx < bestDx) {
      bestDx = dx;
      best = c;
    }
  }
  const raw: DropPlacement = px < best.rect.left + best.rect.width / 2 ? 'before' : 'after';
  return finalizeGapHit(best.id, raw, orderedIds, dragId, sameContainer);
}
