import { useEffect, useMemo, useState } from 'react';
import { Minus, Square, Copy, X } from 'lucide-react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { useStore } from '../store/useStore';
import { t } from '../i18n';
import emblem from '../assets/emblem.png';

export function TitleBar() {
  const lang = useStore((s) => s.language);
  const [maximized, setMaximized] = useState(false);
  const appWindow = useMemo(() => getCurrentWindow(), []);

  useEffect(() => {
    appWindow.isMaximized().then(setMaximized).catch(() => {});
    const unlisten = appWindow.onResized(() => {
      appWindow.isMaximized().then(setMaximized).catch(() => {});
    });
    return () => { unlisten.then((f) => f()).catch(() => {}); };
  }, [appWindow]);

  const minimize = () => appWindow.minimize().catch(() => {});
  const toggleMaximize = () => appWindow.toggleMaximize().catch(() => {});
  const close = async () => {
    const st = useStore.getState();
    if (st.currentProject && st.isDirty) {
      await st.saveProject().catch(() => {});
    }
    appWindow.close().catch(() => {});
  };

  return (
    <div
      data-tauri-drag-region
      onDoubleClick={toggleMaximize}
      className="app-titlebar fixed top-0 left-0 right-0 z-[10050] h-9 bg-paper dark:bg-dark-bg border-b border-border-light dark:border-dark-border flex items-center justify-between px-2 select-none"
    >
      <div data-tauri-drag-region className="flex items-center gap-2 px-1">
        <img src={emblem} alt="Ketharune" className="w-4 h-4 object-contain pointer-events-none" draggable={false} />
        <span data-tauri-drag-region className="text-xs font-medium text-ink-secondary dark:text-dark-text-secondary">
          Ketharune
        </span>
      </div>
      <div data-tauri-drag-region className="flex-1 h-full" />
      <div className="flex items-center gap-0.5">
        <button
          onClick={minimize}
          onDoubleClick={(e) => e.stopPropagation()}
          className="w-8 h-7 flex items-center justify-center rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text transition-colors"
          title={t(lang, 'Свернуть')}
          aria-label={t(lang, 'Свернуть')}
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={toggleMaximize}
          onDoubleClick={(e) => e.stopPropagation()}
          className="w-8 h-7 flex items-center justify-center rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text transition-colors"
          title={maximized ? t(lang, 'Восстановить') : t(lang, 'Развернуть')}
          aria-label={maximized ? t(lang, 'Восстановить') : t(lang, 'Развернуть')}
        >
          {maximized ? <Copy className="w-3 h-3 -scale-x-100" /> : <Square className="w-3 h-3" />}
        </button>
        <button
          onClick={close}
          onDoubleClick={(e) => e.stopPropagation()}
          className="w-8 h-7 flex items-center justify-center rounded hover:bg-red-500 text-ink-secondary dark:text-dark-text-secondary hover:text-white transition-colors"
          title={t(lang, 'Закрыть')}
          aria-label={t(lang, 'Закрыть')}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
