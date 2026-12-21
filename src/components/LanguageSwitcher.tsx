import { useEffect, useRef, useState } from 'react';
import { Check, Globe } from 'lucide-react';
import { useStore } from '../store/useStore';
import { LANGUAGES, loadUiLocale, t } from '../i18n';

export function LanguageSwitcher() {
  const lang = useStore((s) => s.language);
  const updateSettings = useStore((s) => s.updateSettings);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const current = LANGUAGES.find((l) => l.id === lang) ?? LANGUAGES[0];

  return (
    <div ref={ref} className="relative">
      <button
        key={lang}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t(lang, 'Язык')}
        className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border border-border-light dark:border-dark-border text-ink-secondary dark:text-dark-text-secondary hover:border-accent hover:text-accent dark:hover:text-dark-accent hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
      >
        <Globe className="w-4 h-4" />
        <span data-i18n-ignore className="font-medium">{current.label}</span>
      </button>
      {open && (
        <div
          role="menu"
          className="keth-popover absolute right-0 top-full mt-2 w-52 max-w-[calc(100vw-16px)] max-h-72 overflow-y-auto custom-scrollbar rounded-xl border border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg p-1 shadow-xl z-50"
        >
          {LANGUAGES.map((item) => {
            const active = item.id === lang;
            return (
              <button
                key={item.id}
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  void loadUiLocale(item.id);
                  updateSettings({ language: item.id });
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm transition-colors ${
                  active
                    ? 'bg-accent/10 text-accent dark:text-dark-accent font-medium'
                    : 'text-ink dark:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated'
                }`}
              >
                <span>{item.label}</span>
                {active && <Check className="w-4 h-4 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
