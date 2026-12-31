import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

interface CrystalTabRailProps {
  children: ReactNode;
  className?: string;
  activeKey?: string | number | boolean;
  role?: string;
  /** When true, renders no outer rail chrome/border (for rails inside an already-bordered sidebar). */
  seamless?: boolean;
  'data-tutorial'?: string;
}

interface PillRect {
  x: number;
  y: number;
  w: number;
  h: number;
  r: string;
  visible: boolean;
}

const EMPTY_RECT: PillRect = { x: 0, y: 0, w: 0, h: 0, r: '8px', visible: false };

/**
 * Precision Fluid Tab Rail:
 * - Active pill (.keth-cg-facet + .keth-cg-glow) locks pixel-perfectly onto the active
 *   tab and ONLY glides when the user actually switches tabs (NEVER jumps on hover!).
 * - Hovering any inactive button illuminates strictly in place on that button itself,
 *   matching its exact box and border-radius with zero flying/rebounding outlines.
 * - Hovering the already-active tab subtly enriches the single active facet in place.
 */
export function CrystalTabRail({
  children,
  className = '',
  activeKey,
  role,
  seamless = false,
  'data-tutorial': dataTutorial,
}: CrystalTabRailProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const hoveredElRef = useRef<HTMLElement | null>(null);
  const [activeRect, setActiveRect] = useState<PillRect>(EMPTY_RECT);
  const [hoveringActive, setHoveringActive] = useState(false);

  const measureElement = useCallback((el: HTMLElement | null): PillRect => {
    const root = containerRef.current;
    if (!root || !el || !root.contains(el)) return EMPTY_RECT;
    const rRoot = root.getBoundingClientRect();
    const rBtn = el.getBoundingClientRect();
    // Compensate for any active ancestor CSS transform/scale animation (e.g. modal reveal 0.96 -> 1)
    // so measured dimensions are ALWAYS exact untransformed CSS layout pixels.
    const scaleX = root.offsetWidth > 0 && rRoot.width > 0 ? rRoot.width / root.offsetWidth : 1;
    const scaleY = root.offsetHeight > 0 && rRoot.height > 0 ? rRoot.height / root.offsetHeight : 1;
    const x = Math.round((rBtn.left - rRoot.left) / scaleX - root.clientLeft + root.scrollLeft);
    const y = Math.round((rBtn.top - rRoot.top) / scaleY - root.clientTop + root.scrollTop);
    const w = Math.round(rBtn.width / scaleX);
    const h = Math.round(rBtn.height / scaleY);
    const computed = typeof window !== 'undefined' ? window.getComputedStyle(el) : null;
    const computedRadius = computed?.borderRadius;
    const r = computedRadius && computedRadius !== '0px' ? computedRadius : '8px';
    return { x, y, w, h, r, visible: w > 0 && h > 0 };
  }, []);

  const measureActive = useCallback(() => {
    const root = containerRef.current;
    if (!root) return;
    const activeEl = root.querySelector<HTMLElement>('[data-cg-active="true"]');
    const next = measureElement(activeEl);
    setActiveRect(next);
    setHoveringActive(Boolean(activeEl && hoveredElRef.current === activeEl));
  }, [measureElement]);

  useLayoutEffect(() => {
    measureActive();
    const raf = window.requestAnimationFrame(measureActive);
    const root = containerRef.current;
    if (!root) return () => window.cancelAnimationFrame(raf);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measureActive);
      ro.observe(root);
      root.querySelectorAll<HTMLElement>('[data-cg-item="true"], button').forEach((btn) => {
        ro?.observe(btn);
      });
    }
    window.addEventListener('resize', measureActive);
    return () => {
      window.cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', measureActive);
    };
  }, [activeKey, measureActive]);

  const handlePointerOver = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const btn = target?.closest<HTMLElement>('[data-cg-item="true"], button');
    if (!btn || !containerRef.current?.contains(btn)) {
      hoveredElRef.current = null;
      setHoveringActive(false);
      return;
    }
    hoveredElRef.current = btn;
    const activeEl = containerRef.current.querySelector<HTMLElement>('[data-cg-active="true"]');
    setHoveringActive(Boolean(activeEl && btn === activeEl));
  }, []);

  const handlePointerLeave = useCallback(() => {
    hoveredElRef.current = null;
    setHoveringActive(false);
  }, []);

  // Mouse clicks should never trap stale DOM focus on tab buttons (which otherwise triggers
  // a focus ring later when pressing keys). Keyboard Tab / Enter / Space keeps native focus.
  const handleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (e.detail > 0) {
      const target = e.target as HTMLElement | null;
      const btn = target?.closest<HTMLElement>('[data-cg-item="true"], button');
      if (btn && containerRef.current?.contains(btn)) {
        btn.blur();
      }
    }
  }, []);

  return (
    <div
      ref={containerRef}
      role={role}
      data-tutorial={dataTutorial}
      data-cg-seamless={seamless ? 'true' : undefined}
      onPointerOver={handlePointerOver}
      onPointerLeave={handlePointerLeave}
      onClick={handleClick}
      className={`keth-cg-rail ${className}`}
    >
      {/* Soft ambient glow halo behind the active pill (Crystal Glass mode only) */}
      <span
        aria-hidden="true"
        className="keth-cg-glow"
        style={{
          width: activeRect.visible ? `${activeRect.w}px` : '0px',
          height: activeRect.visible ? `${activeRect.h}px` : '0px',
          borderRadius: activeRect.r,
          transform: activeRect.visible
            ? `translate3d(${activeRect.x}px, ${activeRect.y}px, 0)`
            : 'translate3d(0, 0, 0)',
          opacity: activeRect.visible ? 1 : 0,
        }}
      />

      {/* Exact pixel-aligned active glass facet matching button radius (moves ONLY on active tab change) */}
      <span
        aria-hidden="true"
        className="keth-cg-facet"
        data-cg-hovered={hoveringActive ? 'true' : undefined}
        style={{
          width: activeRect.visible ? `${activeRect.w}px` : '0px',
          height: activeRect.visible ? `${activeRect.h}px` : '0px',
          borderRadius: activeRect.r,
          transform: activeRect.visible
            ? `translate3d(${activeRect.x}px, ${activeRect.y}px, 0)`
            : 'translate3d(0, 0, 0)',
          opacity: activeRect.visible ? 1 : 0,
        }}
      />
      {children}
    </div>
  );
}
