import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useStore } from '../store/useStore';
import { t } from '../i18n';

export function ConfirmDeleteButton({ onConfirm, className, idle, confirmText, cancelText }: {
  onConfirm: () => void;
  className?: string;
  idle?: ReactNode;
  confirmText?: string;
  cancelText?: string;
}) {
  const lang = useStore((s) => s.language);
  const [armed, setArmed] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!armed) return;
    const h = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setArmed(false);
    };
    document.addEventListener('pointerdown', h, true);
    return () => document.removeEventListener('pointerdown', h, true);
  }, [armed]);
  if (!armed) {
    return (
      <button
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => setArmed(true)}
        title={t(lang, 'Удалить')}
        className={className || 'text-red-500 hover:bg-red-500/10 rounded px-1'}>
        {idle ?? '✕'}
      </button>
    );
  }
  return (
    <div ref={ref} className="flex items-center gap-1" onPointerDown={(e) => e.stopPropagation()}>
      <button onClick={() => { setArmed(false); onConfirm(); }} className="text-[11px] px-2 py-0.5 rounded bg-red-500 text-white">{confirmText ?? t(lang, 'Удалить?')}</button>
      <button onClick={() => setArmed(false)} className="text-[11px] px-2 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated">{cancelText ?? t(lang, 'Отмена')}</button>
    </div>
  );
}