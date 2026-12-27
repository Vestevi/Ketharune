import { useEffect, useMemo, useState } from 'react';
import { Minus, Square, Copy, X, Home, GraduationCap, Save, FolderOpen, Trash2 } from 'lucide-react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { invoke } from '@tauri-apps/api/core';
import { useStore } from '../store/useStore';
import { sanitizeNodes } from '../utils/nodes';
import { t } from '../i18n';
import emblem from '../assets/emblem.png';
import { contextMenuManager } from '../core/ContextMenuManager';

export function TitleBar() {
  const lang = useStore((s) => s.language);
  const openProjects = useStore((s) => s.openProjects);
  const currentProjectId = useStore((s) => s.currentProject?.id ?? null);
  const currentProjectTitle = useStore((s) => s.currentProject?.title ?? '');
  const currentIsDirty = useStore((s) => s.isDirty);
  const standaloneAcademyOpen = useStore((s) => s.standaloneAcademyOpen);
  const closeStandaloneAcademy = useStore((s) => s.closeStandaloneAcademy);
  const settingsOpen = useStore((s) => s.settingsOpen);
  const goToMainMenu = useStore((s) => s.goToMainMenu);
  const activateOpenProject = useStore((s) => s.activateOpenProject);
  const closeOpenProject = useStore((s) => s.closeOpenProject);
  const [maximized, setMaximized] = useState(false);
  const onMainMenu = !currentProjectId && !standaloneAcademyOpen && !settingsOpen;

  const appWindow = useMemo(() => {
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      try { return getCurrentWindow(); } catch { return null; }
    }
    return null;
  }, []);

  useEffect(() => {
    if (!appWindow) return;
    appWindow.isMaximized().then(setMaximized).catch(() => {});
    const unlisten = appWindow.onResized(() => {
      appWindow.isMaximized().then(setMaximized).catch(() => {});
    });
    return () => { unlisten.then((f) => f()).catch(() => {}); };
  }, [appWindow]);

  const minimize = () => appWindow?.minimize().catch(() => {});
  const toggleMaximize = () => appWindow?.toggleMaximize().catch(() => {});
  const close = async () => {
    const st = useStore.getState();
    if (st.currentProject && st.isDirty) {
      await st.saveProject().catch(() => {});
    }
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      for (const sess of st.openProjects) {
        if (sess.project.id !== st.currentProject?.id && sess.isDirty) {
          await invoke('save_project_fast', {
            project: { ...sess.project, binder: sanitizeNodes(sess.project.binder) },
          }).catch(() =>
            invoke('save_project', {
              project: { ...sess.project, binder: sanitizeNodes(sess.project.binder) },
            }),
          ).catch(() => {});
        }
      }
    }
    appWindow?.close().catch(() => {});
  };

  const tabs = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ id: string; title: string; active: boolean; dirty: boolean }> = [];
    for (const sess of openProjects) {
      seen.add(sess.project.id);
      const active = sess.project.id === currentProjectId;
      list.push({
        id: sess.project.id,
        title: (active ? currentProjectTitle : sess.project.title) || t(lang, 'Без названия'),
        active,
        dirty: active ? currentIsDirty : sess.isDirty,
      });
    }
    if (currentProjectId && !seen.has(currentProjectId)) {
      list.push({
        id: currentProjectId,
        title: currentProjectTitle || t(lang, 'Без названия'),
        active: true,
        dirty: currentIsDirty,
      });
    }
    return list;
  }, [openProjects, currentProjectId, currentProjectTitle, currentIsDirty, lang]);

  return (
    <div
      data-tauri-drag-region
      onDoubleClick={toggleMaximize}
      className="app-titlebar fixed top-0 left-0 right-0 z-[10050] h-9 bg-paper dark:bg-dark-bg border-b border-border-light dark:border-dark-border flex items-center justify-between px-2 gap-1.5 select-none"
    >
      {/* Left: Universal Main Menu button + Academy tab + Live Open Project Tabs */}
      <div className="keth-fluid-cluster flex items-center gap-1 min-w-0 max-w-[calc(100%-124px)] overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => goToMainMenu()}
          onDoubleClick={(e) => e.stopPropagation()}
          title={currentProjectId ? t(lang, 'Перейти в главное меню (проект останется открытым)') : t(lang, 'Главное меню')}
          className={`keth-fluid-btn flex items-center gap-1.5 px-2.5 h-7 rounded-md text-xs font-medium transition-all shrink-0 ${
            onMainMenu
              ? 'bg-accent/14 text-accent dark:bg-dark-accent/18 dark:text-dark-accent shadow-sm'
              : 'text-ink-secondary dark:text-dark-text-secondary hover:bg-paper-elevated dark:hover:bg-dark-elevated hover:text-ink dark:hover:text-dark-text'
          }`}
        >
          <img src={emblem} alt="Ketharune" className="w-4 h-4 object-contain pointer-events-none" draggable={false} />
          <Home className="w-3 h-3 opacity-85" />
          <span className="hidden sm:inline">{t(lang, 'Главное меню')}</span>
        </button>

        {standaloneAcademyOpen && !currentProjectId && (
          <div className="flex items-center gap-1 pl-1 border-l border-border-light/70 dark:border-dark-border/70 shrink-0">
            <div
              onDoubleClick={(e) => e.stopPropagation()}
              className="keth-fluid-btn flex items-center gap-1.5 pl-2.5 pr-1 h-7 rounded-md text-xs bg-paper-elevated dark:bg-dark-elevated text-ink dark:text-dark-text border border-accent/40 dark:border-dark-accent/40 font-medium shadow-sm shrink-0"
            >
              <GraduationCap className="w-3.5 h-3.5 text-accent dark:text-dark-accent shrink-0" />
              <span>{t(lang, 'Академия письма')}</span>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); closeStandaloneAcademy(); }}
                title={t(lang, 'Закрыть')}
                aria-label={t(lang, 'Закрыть')}
                className="p-0.5 rounded hover:bg-rose-500/15 hover:text-rose-500 text-ink-tertiary transition-colors shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}

        {tabs.length > 0 && (
          <div className="flex items-center gap-1 pl-1 border-l border-border-light/70 dark:border-dark-border/70 min-w-0">
            {tabs.map((tab) => (
              <div
                key={tab.id}
                onDoubleClick={(e) => e.stopPropagation()}
                onContextMenu={(e) => {
                  contextMenuManager.openFromEvent(
                    e,
                    [
                      {
                        id: 'proj-tab-open',
                        label: t(lang, 'Перейти к проекту'),
                        icon: FolderOpen,
                        onSelect: () => activateOpenProject(tab.id),
                      },
                      {
                        id: 'proj-tab-save',
                        label: t(lang, 'Сохранить проект'),
                        icon: Save,
                        shortcut: 'Ctrl+S',
                        onSelect: () => {
                          if (!tab.active) activateOpenProject(tab.id);
                          void useStore.getState().saveProject();
                        },
                      },
                      {
                        id: 'proj-tab-home',
                        label: t(lang, 'Главное меню'),
                        icon: Home,
                        onSelect: () => goToMainMenu(),
                      },
                      { type: 'separator' },
                      {
                        id: 'proj-tab-close',
                        label: t(lang, 'Закрыть проект'),
                        icon: X,
                        danger: true,
                        onSelect: () => { void closeOpenProject(tab.id); },
                      },
                      ...(tabs.length > 1
                        ? [
                            {
                              id: 'proj-tab-close-others',
                              label: t(lang, 'Закрыть остальные проекты'),
                              icon: Trash2,
                              danger: true,
                              onSelect: () => {
                                void (async () => {
                                  for (const other of tabs) {
                                    if (other.id !== tab.id) await closeOpenProject(other.id);
                                  }
                                })();
                              },
                            },
                          ]
                        : []),
                    ],
                    { title: tab.title },
                  );
                }}
                className={`keth-fluid-btn group flex items-center gap-1.5 pl-2.5 pr-1 h-7 rounded-md text-xs transition-all max-w-[200px] shrink-0 border ${
                  tab.active
                    ? 'bg-paper-elevated dark:bg-dark-elevated text-ink dark:text-dark-text border-accent/40 dark:border-dark-accent/40 font-medium shadow-sm'
                    : 'bg-paper-surface/70 dark:bg-dark-surface/70 text-ink-secondary dark:text-dark-text-secondary border-border-light/70 dark:border-dark-border/70 hover:border-accent/35 hover:text-ink dark:hover:text-dark-text'
                }`}
              >
                <button
                  type="button"
                  onClick={() => activateOpenProject(tab.id)}
                  title={`${tab.title} — ${tab.dirty ? t(lang, 'Не сохранено') : t(lang, 'Открыт')}`}
                  className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      tab.dirty ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                  />
                  <span data-i18n-ignore className="truncate">{tab.title}</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); void closeOpenProject(tab.id); }}
                  title={t(lang, 'Закрыть проект')}
                  aria-label={t(lang, 'Закрыть проект')}
                  className="p-0.5 rounded hover:bg-rose-500/15 hover:text-rose-500 text-ink-tertiary transition-colors shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div data-tauri-drag-region className="flex-1 h-full min-w-[24px]" />

      {/* Right: Native Window Controls */}
      <div className="flex items-center gap-0.5 shrink-0">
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
