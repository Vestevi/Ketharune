import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { resolveCardDropTarget, type CardRectInfo, type DragAxis, type DropPlacement } from '../utils/cardDragGeometry';

export interface ActiveCardDrag<Meta = unknown> {
  dragId: string;
  meta: Meta;
  sourceZoneId: string;
  x: number;
  y: number;
  grabOffsetX: number;
  grabOffsetY: number;
  cardWidth: number;
  cardHeight: number;
  targetId: string | null;
  targetPlacement: DropPlacement | null;
  targetZoneId: string | null;
}

export interface CardDropCommit<Meta = unknown> {
  dragId: string;
  meta: Meta;
  sourceZoneId: string;
  targetId: string | null;
  targetPlacement: DropPlacement | null;
  targetZoneId: string | null;
}

interface UseCardDragOptions<Meta> {
  /** Axis used to determine before/after split within drop zones. */
  axis: DragAxis;
  /** Optional scrollable container ref for edge auto-scrolling while dragging. */
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  /** Called once when the user drops a card after exceeding the drag threshold. */
  onCommit: (commit: CardDropCommit<Meta>) => void;
  /** Threshold in pixels before a pointer press turns into a drag (default 6px). */
  thresholdPx?: number;
}

function isInteractiveControl(target: HTMLElement | null): boolean {
  if (!target) return false;
  // Explicit drag opt-in (e.g. card title button that should both click to open AND drag on hold)
  if (target.closest('[data-drag-allow="true"]')) return false;
  // Never steal clicks from buttons, selects, links, checkboxes, or explicit opt-outs.
  if (target.closest('button, select, option, a, [data-no-drag="true"]')) return true;
  const input = target.closest('input, textarea') as HTMLInputElement | HTMLTextAreaElement | null;
  if (input) {
    // Allow range/checkbox/radio controls natively
    if (input.tagName === 'INPUT' && ['checkbox', 'radio', 'range', 'file', 'color'].includes((input as HTMLInputElement).type)) {
      return true;
    }
    // If the user is ALREADY focused inside this input/textarea, allow native text selection!
    // If NOT focused yet, holding LMB and dragging >= 6px picks up the card cleanly from anywhere!
    if (document.activeElement === input) {
      return true;
    }
  }
  return false;
}

function hitTestZones(
  px: number,
  py: number,
  dragId: string,
  sourceZoneId: string,
  axis: DragAxis,
): { targetZoneId: string | null; targetId: string | null; targetPlacement: DropPlacement | null } {
  const zones = Array.from(document.querySelectorAll<HTMLElement>('[data-drag-zone]'));
  if (zones.length === 0) return { targetZoneId: null, targetId: null, targetPlacement: null };

  // Find zone directly under pointer; if multiple nested, prefer the deepest matching one.
  let activeZone: HTMLElement | null = null;
  const elements = document.elementsFromPoint(px, py);
  for (const el of elements) {
    const z = (el as HTMLElement).closest?.<HTMLElement>('[data-drag-zone]');
    if (z) {
      activeZone = z;
      break;
    }
  }

  // Fallback: if pointer is slightly outside/between zones, pick nearest zone within 56px.
  if (!activeZone) {
    let bestDist = 56;
    for (const z of zones) {
      const r = z.getBoundingClientRect();
      const dx = px < r.left ? r.left - px : px > r.right ? px - r.right : 0;
      const dy = py < r.top ? r.top - py : py > r.bottom ? py - r.bottom : 0;
      const dist = Math.hypot(dx, dy);
      if (dist < bestDist) {
        bestDist = dist;
        activeZone = z;
      }
    }
  }

  if (!activeZone) return { targetZoneId: null, targetId: null, targetPlacement: null };

  const targetZoneId = activeZone.dataset.dragZone ?? '';
  const zoneAxis = (activeZone.dataset.dragAxis as DragAxis | undefined) ?? axis;

  const cardEls = Array.from(activeZone.querySelectorAll<HTMLElement>('[data-drag-card-id]'));
  const cardRects: CardRectInfo[] = cardEls.map((el) => {
    const r = el.getBoundingClientRect();
    return {
      id: el.dataset.dragCardId || '',
      rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
    };
  }).filter((c) => c.id.length > 0 && c.rect.width > 0 && c.rect.height > 0);

  const hit = resolveCardDropTarget(px, py, cardRects, dragId, zoneAxis, targetZoneId === sourceZoneId);
  return {
    targetZoneId,
    targetId: hit?.targetId ?? null,
    targetPlacement: hit?.placement ?? null,
  };
}

/**
 * Full-card Pointer-Events drag-and-drop hook:
 * - Hold LMB anywhere on a card (including unfocused title/synopsis) and move >= 6px to drag.
 * - Normal clicks (< 6px) still focus inputs/textareas or open the card cleanly with zero regressions.
 * - Gap-snapping & smart neighbor swaps make reordering exact and unmistakable.
 */
export function useCardDrag<Meta = unknown>({
  axis,
  scrollContainerRef,
  onCommit,
  thresholdPx = 6,
}: UseCardDragOptions<Meta>) {
  const [activeDrag, setActiveDrag] = useState<ActiveCardDrag<Meta> | null>(null);

  const pendingRef = useRef<{
    dragId: string;
    meta: Meta;
    sourceZoneId: string;
    startX: number;
    startY: number;
    grabOffsetX: number;
    grabOffsetY: number;
    cardWidth: number;
    cardHeight: number;
    started: boolean;
  } | null>(null);

  const activeRef = useRef<ActiveCardDrag<Meta> | null>(null);
  const pointerPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const justDraggedUntilRef = useRef<number>(0);
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;
  const axisRef = useRef(axis);
  axisRef.current = axis;

  const cleanupGlobalDrag = useCallback(() => {
    pendingRef.current = null;
    activeRef.current = null;
    setActiveDrag(null);
    delete document.documentElement.dataset.kethDragging;
    document.body.style.userSelect = '';
  }, []);

  useEffect(() => {
    let scrollRaf = 0;

    const autoScrollStep = () => {
      if (!activeRef.current) {
        scrollRaf = 0;
        return;
      }
      const scroller = scrollContainerRef?.current;
      if (scroller) {
        const r = scroller.getBoundingClientRect();
        const { x, y } = pointerPosRef.current;
        const edge = 56;
        let dx = 0;
        let dy = 0;
        if (y < r.top + edge) dy = -Math.ceil(((r.top + edge - y) / edge) * 14);
        else if (y > r.bottom - edge) dy = Math.ceil(((y - (r.bottom - edge)) / edge) * 14);
        if (x < r.left + edge) dx = -Math.ceil(((r.left + edge - x) / edge) * 14);
        else if (x > r.right - edge) dx = Math.ceil(((x - (r.right - edge)) / edge) * 14);
        if (dx !== 0 || dy !== 0) {
          scroller.scrollBy(dx, dy);
        }
      }
      scrollRaf = window.requestAnimationFrame(autoScrollStep);
    };

    const onPointerMove = (e: PointerEvent) => {
      const p = pendingRef.current;
      if (!p) return;
      pointerPosRef.current = { x: e.clientX, y: e.clientY };

      if (!p.started) {
        const dist = Math.hypot(e.clientX - p.startX, e.clientY - p.startY);
        if (dist < thresholdPx) return;
        p.started = true;
        // Blur any accidental focus & clear browser text selection immediately when drag engages
        const ae = document.activeElement as HTMLElement | null;
        if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) {
          ae.blur();
        }
        window.getSelection()?.removeAllRanges();
        document.documentElement.dataset.kethDragging = '1';
        document.body.style.userSelect = 'none';
        if (!scrollRaf) {
          scrollRaf = window.requestAnimationFrame(autoScrollStep);
        }
      }

      const hit = hitTestZones(e.clientX, e.clientY, p.dragId, p.sourceZoneId, axisRef.current);
      const next: ActiveCardDrag<Meta> = {
        dragId: p.dragId,
        meta: p.meta,
        sourceZoneId: p.sourceZoneId,
        x: e.clientX,
        y: e.clientY,
        grabOffsetX: p.grabOffsetX,
        grabOffsetY: p.grabOffsetY,
        cardWidth: p.cardWidth,
        cardHeight: p.cardHeight,
        targetId: hit.targetId,
        targetPlacement: hit.targetPlacement,
        targetZoneId: hit.targetZoneId,
      };
      activeRef.current = next;
      setActiveDrag(next);
    };

    const onPointerUp = (e: PointerEvent) => {
      const p = pendingRef.current;
      if (!p) return;
      if (scrollRaf) {
        window.cancelAnimationFrame(scrollRaf);
        scrollRaf = 0;
      }
      if (p.started) {
        const hit = hitTestZones(e.clientX, e.clientY, p.dragId, p.sourceZoneId, axisRef.current);
        justDraggedUntilRef.current = performance.now() + 180;
        const commitPayload: CardDropCommit<Meta> = {
          dragId: p.dragId,
          meta: p.meta,
          sourceZoneId: p.sourceZoneId,
          targetId: hit.targetId,
          targetPlacement: hit.targetPlacement,
          targetZoneId: hit.targetZoneId,
        };
        cleanupGlobalDrag();
        onCommitRef.current(commitPayload);
      } else {
        cleanupGlobalDrag();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && pendingRef.current?.started) {
        e.preventDefault();
        e.stopPropagation();
        if (scrollRaf) {
          window.cancelAnimationFrame(scrollRaf);
          scrollRaf = 0;
        }
        justDraggedUntilRef.current = performance.now() + 180;
        cleanupGlobalDrag();
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, true);
    window.addEventListener('pointercancel', onPointerUp, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      if (scrollRaf) window.cancelAnimationFrame(scrollRaf);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp, true);
      window.removeEventListener('pointercancel', onPointerUp, true);
      window.removeEventListener('keydown', onKeyDown, true);
      cleanupGlobalDrag();
    };
  }, [cleanupGlobalDrag, scrollContainerRef, thresholdPx]);

  const startCardPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>, dragId: string, sourceZoneId: string, meta: Meta) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (isInteractiveControl(target)) return;

      const cardEl = e.currentTarget;
      const r = cardEl.getBoundingClientRect();
      pointerPosRef.current = { x: e.clientX, y: e.clientY };
      pendingRef.current = {
        dragId,
        meta,
        sourceZoneId,
        startX: e.clientX,
        startY: e.clientY,
        grabOffsetX: Math.max(12, Math.min(r.width - 12, e.clientX - r.left)),
        grabOffsetY: Math.max(12, Math.min(r.height - 12, e.clientY - r.top)),
        cardWidth: r.width,
        cardHeight: r.height,
        started: false,
      };
    },
    [],
  );

  const shouldSuppressClick = useCallback(() => performance.now() < justDraggedUntilRef.current, []);

  return {
    activeDrag,
    startCardPointerDown,
    shouldSuppressClick,
  };
}
