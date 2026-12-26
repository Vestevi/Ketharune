import { startTransition } from 'react';
import { useStore } from '../store/useStore';
import type { ViewMode } from '../types';

let prefetched = false;

/**
 * Gently warms up the most common workspace views ONE chunk per idle slice
 * so opening a project stays 0ms snappy with zero main-thread parse spikes.
 */
export function prefetchAllViews(): void {
  if (prefetched || typeof window === 'undefined') return;
  prefetched = true;
  const queue: Array<() => Promise<unknown>> = [
    () => import('../components/CommandPalette'),
    () => import('../components/SearchPanel'),
    () => import('../components/views/CorkboardView'),
    () => import('../components/views/OutlineView'),
    () => import('../components/views/GraphView'),
    () => import('../components/views/DatabaseView'),
    () => import('../components/views/ResearchView'),
    () => import('../components/views/TimelineView'),
    () => import('../components/views/MindMapView'),
    () => import('../components/views/AnalyticsView'),
    () => import('../components/views/AIView'),
  ];
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
  let idx = 0;
  const pump = () => {
    if (idx >= queue.length) return;
    const job = queue[idx++];
    void job().catch(() => {});
    if (idx < queue.length) {
      if (typeof ric === 'function') ric(pump, { timeout: 2500 });
      else setTimeout(pump, 350);
    }
  };
  if (typeof ric === 'function') ric(pump, { timeout: 1800 });
  else setTimeout(pump, 700);
}

/**
 * Transitions to another workspace view without blocking button feedback or animations.
 */
export function switchViewSmooth(view: ViewMode): void {
  startTransition(() => {
    useStore.getState().setView(view);
  });
}
