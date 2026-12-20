import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore } from '../store/useStore';
import { t } from '../i18n';

export function HelpTip({ text, label = '?' }: { text: string; label?: string }) {
  const lang = useStore((s) => s.language);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    if (!open) { setReady(false); return; }
    const place = () => {
      const b = btnRef.current?.getBoundingClientRect();
      if (!b) return;
      const p = popRef.current?.getBoundingClientRect();
      const margin = 8;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pw = p?.width || 256;
      const ph = p?.height || 96;
      let left = b.left;
      if (left + pw > vw - margin) left = vw - pw - margin;
      if (left < margin) left = margin;
      let top = b.bottom + 6;
      if (top + ph > vh - margin) {
        const above = b.top - ph - 6;
        if (above >= margin) top = above;
        else top = Math.max(margin, vh - ph - margin);
      }
      setPos({ left, top });
      setReady(true);
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const h = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!btnRef.current?.contains(t) && !popRef.current?.contains(t)) setOpen(false);
    };
    document.addEventListener('pointerdown', h, true);
    return () => document.removeEventListener('pointerdown', h, true);
  }, [open]);

  return (
    <span className="relative inline-flex items-center align-middle">
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        title={t(lang, 'Пояснение')}
        className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-accent/15 text-accent dark:text-dark-accent text-[10px] font-bold hover:bg-accent/25 focus:outline-none"
      >
        {label}
      </button>
      {open && (
        <span
          ref={popRef}
          style={{ position: 'fixed', left: pos.left, top: pos.top, visibility: ready ? 'visible' : 'hidden' }}
          className="z-[9999] w-64 max-h-64 overflow-auto text-xs font-normal text-left bg-paper-surface dark:bg-dark-elevated sepia:bg-sepia-surface text-ink dark:text-dark-text sepia:text-sepia-text border border-border-light dark:border-dark-border rounded-lg shadow-2xl ring-1 ring-accent/30 p-2 leading-snug whitespace-normal break-words"
        >
          {text}
        </span>
      )}
    </span>
  );
}