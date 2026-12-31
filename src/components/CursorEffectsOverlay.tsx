import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store/useStore';
import { hexToRgb } from '../utils/theme';

interface TrailPoint {
  x: number;
  y: number;
  life: number;
}

interface SparkleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
}

interface ClickRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
}

/**
 * Lightweight, zero-idle-CPU canvas overlay for Ketharune cursor effects:
 * - Supports adjustable intensity 0%..100% (0% = fully off).
 * - 7 selectable visual effects: glow, ring, spotlight, comet, sparkles, ripple, aura.
 * - Also renders validated animated GIF custom cursors smoothly at native dimensions (<= 64×64).
 * - Automatically suspends over `[data-artboard-stage="true"]` so drawing stays pixel-pure.
 * - Stops `requestAnimationFrame` automatically once the cursor rests and particles settle.
 */
export function CursorEffectsOverlay() {
  const accent = useStore((s) => s.accent);
  const theme = useStore((s) => s.theme);
  const reduceMotion = useStore((s) => s.reduceMotion);
  const cursorGlow = useStore((s) => s.cursorGlow);
  const cursorGlowIntensity = useStore((s) => s.cursorGlowIntensity);
  const cursorEffect = useStore((s) => s.cursorEffect);
  const cursorSkin = useStore((s) => s.cursorSkin);
  const customCursorDataUrl = useStore((s) => s.customCursorDataUrl);
  const customCursorHotspotX = useStore((s) => s.customCursorHotspotX);
  const customCursorHotspotY = useStore((s) => s.customCursorHotspotY);
  const customCursorWidth = useStore((s) => s.customCursorWidth);
  const customCursorHeight = useStore((s) => s.customCursorHeight);
  const customCursorAnimated = useStore((s) => s.customCursorAnimated);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gifCursorRef = useRef<HTMLImageElement>(null);
  const [gifVisible, setGifVisible] = useState(false);

  const clampedIntensity = Math.max(0, Math.min(100, Number.isFinite(cursorGlowIntensity) ? cursorGlowIntensity : 28));
  const effectActive = !reduceMotion && cursorGlow && clampedIntensity > 0 && cursorEffect !== 'none';
  const showAnimatedGifCursor = Boolean(
    cursorSkin === 'custom' && customCursorAnimated && customCursorDataUrl && customCursorWidth > 0 && customCursorHeight > 0,
  );

  // Sync specular hover CSS variables on Crystal Glass cards/buttons + animated GIF cursor transform
  useEffect(() => {
    if (!effectActive && !showAnimatedGifCursor) {
      setGifVisible(false);
      return;
    }

    const canvas = canvasRef.current;
    const ctx = effectActive && canvas ? canvas.getContext('2d') : null;
    const [ar, ag, ab] = hexToRgb(accent || '#d97706');
    const isDark = theme === 'dark';
    const power = clampedIntensity / 100; // 0.01..1.0

    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      vw = window.innerWidth;
      vh = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas) {
        canvas.width = Math.max(1, Math.round(vw * dpr));
        canvas.height = Math.max(1, Math.round(vh * dpr));
        canvas.style.width = `${vw}px`;
        canvas.style.height = `${vh}px`;
      }
    };
    resize();

    let px = vw * 0.5;
    let py = vh * 0.5;
    let smoothX = px;
    let smoothY = py;
    let insideWindow = false;
    let overArtboard = false;
    let isPointerDown = false;
    let lastMoveTs = 0;
    let lastSparkleX = px;
    let lastSparkleY = py;
    let hoveredCard: HTMLElement | null = null;

    const trail: TrailPoint[] = [];
    const sparkles: SparkleParticle[] = [];
    const ripples: ClickRipple[] = [];

    let raf = 0;
    let lastFrameTs = 0;

    const ensureLoop = () => {
      if (!raf && effectActive && ctx) {
        lastFrameTs = performance.now();
        raf = window.requestAnimationFrame(tick);
      }
    };

    const tick = (now: number) => {
      raf = 0;
      if (!ctx || !canvas) return;
      const dt = Math.min(0.05, Math.max(0.008, (now - lastFrameTs) / 1000));
      lastFrameTs = now;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);

      // Update hovered card specular coordinates for Crystal Glass cards/buttons
      if (hoveredCard && !overArtboard) {
        const r = hoveredCard.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          hoveredCard.style.setProperty('--keth-mx', `${Math.round(px - r.left)}px`);
          hoveredCard.style.setProperty('--keth-my', `${Math.round(py - r.top)}px`);
        }
      }

      // Smooth spring follower for ring/aura
      const lerp = 1 - Math.exp(-16 * dt);
      smoothX += (px - smoothX) * lerp;
      smoothY += (py - smoothY) * lerp;

      const visibleNow = insideWindow && !overArtboard;

      if (visibleNow) {
        if (cursorEffect === 'glow') {
          // Compact refined glow scaling from 90px@1% to 320px@100%
          const radius = 85 + power * 235;
          const alpha = (isDark ? 0.05 : 0.04) + power * (isDark ? 0.24 : 0.20);
          const grad = ctx.createRadialGradient(px, py, 0, px, py, radius);
          grad.addColorStop(0, `rgba(${ar},${ag},${ab},${alpha.toFixed(3)})`);
          grad.addColorStop(0.45, `rgba(${ar},${ag},${ab},${(alpha * 0.36).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${ar},${ag},${ab},0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, Math.PI * 2);
          ctx.fill();
        } else if (cursorEffect === 'spotlight') {
          const radius = 65 + power * 155;
          const alpha = (isDark ? 0.07 : 0.05) + power * (isDark ? 0.24 : 0.18);
          const grad = ctx.createRadialGradient(px, py, 2, px, py, radius);
          grad.addColorStop(0, `rgba(255,255,255,${(alpha * 0.55).toFixed(3)})`);
          grad.addColorStop(0.35, `rgba(${ar},${ag},${ab},${alpha.toFixed(3)})`);
          grad.addColorStop(0.82, `rgba(${ar},${ag},${ab},${(alpha * 0.16).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${ar},${ag},${ab},0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = `rgba(${ar},${ag},${ab},${(0.14 + power * 0.28).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(px, py, radius * 0.72, 0, Math.PI * 2);
          ctx.stroke();
        } else if (cursorEffect === 'ring') {
          const baseR = (isPointerDown ? 11 : 16) + power * 12;
          ctx.strokeStyle = `rgba(${ar},${ag},${ab},${(0.28 + power * 0.52).toFixed(3)})`;
          ctx.lineWidth = 1.4 + power * 1.1;
          ctx.beginPath();
          ctx.arc(smoothX, smoothY, baseR, 0, Math.PI * 2);
          ctx.stroke();
          // Subtle inner core dot
          ctx.fillStyle = `rgba(${ar},${ag},${ab},${(0.22 + power * 0.35).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(smoothX, smoothY, 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (cursorEffect === 'aura') {
          const pulse = 1 + Math.sin(now * 0.0045) * 0.08;
          const outerR = (20 + power * 24) * pulse;
          const glowR = 55 + power * 125;
          const grad = ctx.createRadialGradient(smoothX, smoothY, 0, smoothX, smoothY, glowR);
          grad.addColorStop(0, `rgba(${ar},${ag},${ab},${(0.08 + power * 0.22).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${ar},${ag},${ab},0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(smoothX, smoothY, glowR, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = `rgba(${ar},${ag},${ab},${(0.24 + power * 0.45).toFixed(3)})`;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(smoothX, smoothY, outerR, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Comet trail update & render
      if (cursorEffect === 'comet' && trail.length > 1) {
        for (let i = trail.length - 1; i >= 0; i--) {
          trail[i].life -= dt * 3.4;
          if (trail[i].life <= 0) trail.splice(i, 1);
        }
        if (trail.length > 1) {
          ctx.lineCap = 'round';
          for (let i = 1; i < trail.length; i++) {
            const a = trail[i - 1];
            const b = trail[i];
            const tLife = Math.max(0, Math.min(1, b.life));
            ctx.strokeStyle = `rgba(${ar},${ag},${ab},${(tLife * (0.25 + power * 0.60)).toFixed(3)})`;
            ctx.lineWidth = Math.max(1, tLife * (2.5 + power * 6.5));
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      // Sparkles update & render
      if (cursorEffect === 'sparkles' && sparkles.length > 0) {
        for (let i = sparkles.length - 1; i >= 0; i--) {
          const sp = sparkles[i];
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.vy += 18 * dt;
          sp.life -= dt * 1.9;
          if (sp.life <= 0) {
            sparkles.splice(i, 1);
            continue;
          }
          const alpha = sp.life * (0.35 + power * 0.60);
          ctx.fillStyle = `rgba(${ar},${ag},${ab},${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size * sp.life, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Click ripples update & render (always active on 'ripple', plus subtle click accent on 'ring')
      if ((cursorEffect === 'ripple' || cursorEffect === 'ring') && ripples.length > 0) {
        for (let i = ripples.length - 1; i >= 0; i--) {
          const rp = ripples[i];
          rp.life -= dt * 2.2;
          rp.radius = rp.maxRadius * (1 - Math.max(0, rp.life));
          if (rp.life <= 0) {
            ripples.splice(i, 1);
            continue;
          }
          ctx.strokeStyle = `rgba(${ar},${ag},${ab},${(rp.life * (0.3 + power * 0.55)).toFixed(3)})`;
          ctx.lineWidth = 1.2 + rp.life * 1.6;
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Smart idle sleep: keep animating ONLY while spring is catching up, aura pulses on active hover,
      // or particles/trails/ripples are still alive.
      const distSq = (px - smoothX) * (px - smoothX) + (py - smoothY) * (py - smoothY);
      const recentlyMoved = now - lastMoveTs < 320;
      const needsKeepAlive =
        trail.length > 0 ||
        sparkles.length > 0 ||
        ripples.length > 0 ||
        (visibleNow && distSq > 0.25) ||
        (visibleNow && cursorEffect === 'aura' && now - lastMoveTs < 2500) ||
        recentlyMoved;

      if (needsKeepAlive) {
        raf = window.requestAnimationFrame(tick);
      }
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        insideWindow = false;
        setGifVisible(false);
        return;
      }
      const target = e.target as HTMLElement | null;
      overArtboard = Boolean(target?.closest('[data-artboard-stage="true"]'));
      insideWindow = true;
      px = e.clientX;
      py = e.clientY;
      lastMoveTs = performance.now();
      hoveredCard = overArtboard
        ? null
        : (target?.closest<HTMLElement>('.card, .nd-sheet, .keth-fluid-btn') ?? null);

      // Update animated custom GIF cursor smoothly on GPU without triggering React renders
      if (showAnimatedGifCursor && gifCursorRef.current) {
        if (overArtboard) {
          gifCursorRef.current.style.opacity = '0';
        } else {
          gifCursorRef.current.style.opacity = '1';
          gifCursorRef.current.style.transform = `translate3d(${Math.round(px - customCursorHotspotX)}px, ${Math.round(py - customCursorHotspotY)}px, 0)`;
        }
        setGifVisible(true);
      }

      if (effectActive && !overArtboard) {
        if (cursorEffect === 'comet') {
          trail.push({ x: px, y: py, life: 1 });
          if (trail.length > 26) trail.shift();
        } else if (cursorEffect === 'sparkles') {
          const dx = px - lastSparkleX;
          const dy = py - lastSparkleY;
          if (dx * dx + dy * dy >= 100 && sparkles.length < 40) {
            lastSparkleX = px;
            lastSparkleY = py;
            const angle = Math.random() * Math.PI * 2;
            const speed = 14 + Math.random() * 34;
            sparkles.push({
              x: px + (Math.random() - 0.5) * 8,
              y: py + (Math.random() - 0.5) * 8,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - 12,
              life: 1,
              size: 1.6 + power * 2.8,
            });
          }
        }
        ensureLoop();
      }
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      isPointerDown = true;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-artboard-stage="true"]')) return;
      if (effectActive && (cursorEffect === 'ripple' || cursorEffect === 'ring')) {
        ripples.push({
          x: e.clientX,
          y: e.clientY,
          radius: 4,
          maxRadius: 24 + power * 42,
          life: 1,
        });
        if (ripples.length > 8) ripples.shift();
        ensureLoop();
      }
    };

    const onUp = () => {
      isPointerDown = false;
      if (effectActive) ensureLoop();
    };

    const onLeave = () => {
      insideWindow = false;
      hoveredCard = null;
      if (gifCursorRef.current) gifCursorRef.current.style.opacity = '0';
      if (ctx && canvas) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, vw, vh);
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('pointerleave', onLeave, { passive: true });

    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', resize);
      document.removeEventListener('pointerleave', onLeave);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [
    effectActive,
    showAnimatedGifCursor,
    accent,
    theme,
    clampedIntensity,
    cursorEffect,
    customCursorHotspotX,
    customCursorHotspotY,
  ]);

  return (
    <>
      {effectActive && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          data-cursor-effects-canvas="true"
          className="pointer-events-none fixed inset-0 z-[10090]"
        />
      )}
      {showAnimatedGifCursor && (
        <img
          ref={gifCursorRef}
          src={customCursorDataUrl}
          alt=""
          aria-hidden="true"
          data-custom-gif-cursor="true"
          width={customCursorWidth}
          height={customCursorHeight}
          className="pointer-events-none fixed top-0 left-0 z-[10120] select-none"
          style={{
            width: `${customCursorWidth}px`,
            height: `${customCursorHeight}px`,
            opacity: gifVisible ? 1 : 0,
            willChange: 'transform',
            imageRendering: 'auto',
          }}
        />
      )}
    </>
  );
}
