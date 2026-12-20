import { startTransition } from 'react';
import { useStore } from '../store/useStore';
import type { ViewMode } from '../types';

let prefetched = false;

/**
 * Warms up lazy-loaded view chunks during browser idle time so switching
 * between Editor, Graph, Database, Corkboard, Outline, etc. has 0ms chunk-load delay.
 */
export function prefetchAllViews(): void {
  if (prefetched || typeof window === 'undefined') return;
  prefetched = true;
  const load = () => {
    void import('../components/views/GraphView');
    void import('../components/views/DatabaseView');
    void import('../components/views/CorkboardView');
    void import('../components/views/OutlineView');
    void import('../components/views/TimelineView');
    void import('../components/views/ResearchView');
    void import('../components/views/MindMapView');
    void import('../components/views/AnalyticsView');
    void import('../components/views/AIView');
    void import('../components/views/AcademyView');
    void import('../components/SearchPanel');
    void import('../components/CommandPalette');
  };
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
  if (typeof ric === 'function') {
    ric(load, { timeout: 1500 });
  } else {
    setTimeout(load, 400);
  }
}

/**
 * Transitions to another workspace view without blocking button feedback or animations.
 */
export function switchViewSmooth(view: ViewMode): void {
  startTransition(() => {
    useStore.getState().setView(view);
  });
}
