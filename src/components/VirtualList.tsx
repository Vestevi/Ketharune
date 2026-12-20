import { useCallback, useEffect, useRef, useState } from 'react';

export interface VirtualRange {
  start: number;
  end: number;
  topPad: number;
  bottomPad: number;
  totalHeight: number;
}

/**
 * Lightweight, zero-dependency fixed-row virtual scroll window hook.
 * Only renders rows visible inside the scroll viewport (+ overscan),
 * keeping DOM size O(1) (~30-50 rows) even for 50,000+ item lists/trees/tables.
 */
export function useVirtualWindow(
  itemCount: number,
  rowHeight: number,
  overscan = 8,
  enabled = true,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(600);
  const rafRef = useRef(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const h = el.clientHeight;
      if (h > 0) setViewportH(h);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

  const onScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const top = e.currentTarget.scrollTop;
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      setScrollTop(top);
    });
  }, []);

  const totalHeight = itemCount * rowHeight;

  if (!enabled || itemCount <= 80) {
    return {
      containerRef,
      onScroll,
      range: {
        start: 0,
        end: itemCount,
        topPad: 0,
        bottomPad: 0,
        totalHeight,
      } as VirtualRange,
    };
  }

  const start = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const visibleCount = Math.ceil(viewportH / rowHeight) + overscan * 2;
  const end = Math.min(itemCount, start + visibleCount);
  const topPad = start * rowHeight;
  const bottomPad = Math.max(0, totalHeight - end * rowHeight);

  return {
    containerRef,
    onScroll,
    range: { start, end, topPad, bottomPad, totalHeight } as VirtualRange,
  };
}
