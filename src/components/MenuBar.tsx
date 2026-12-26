import { useEffect, useRef, useState } from 'react';
import {
  Save, Download, Settings, Sun, Moon, BookMarked,
  PanelLeftClose, PanelRightClose, Maximize2, Search, Command,
  BookOpen, Coffee, GraduationCap, StickyNote, ArrowLeft, ArrowRight,
  FilePlus, Headphones, Keyboard, ChevronRight,
} from 'lucide-react';
import emblem from '../assets/emblem.png';
import { useStore } from '../store/useStore';
import { displayTitleStr, markDefaultTitle, safeDocType, safeStatus, uid } from '../utils/nodes';
import { AmbientSoundControls, useAmbientState, useMusicPlayerState } from './AmbientSoundPopover';
import { t } from '../i18n';
import type { Node } from '../types';

interface MenuBarProps {
  onOpenSearch: () => void;
  onOpenExport: () => void;
  onOpenSettings: () => void;
  onOpenCommandPalette: () => void;
  onOpenProjectSettings: () => void;
  onToggleFocusTimer: () => void;
  onOpenShortcuts?: () => void;
}

const STATUS_BADGE: Record<string, string> = {
  idea: 'bg-slate-500/15 text-slate-600 dark:text-slate-300',
  plan: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  draft: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  revision: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  done: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
};

const STATUS_LABEL: Record<string, string> = {
  idea: 'Идея',
  plan: 'План',
  draft: 'Черновик',
  revision: 'Правка',
  done: 'Готово',
};

export function MenuBar({
  onOpenSearch,
  onOpenExport,
  onOpenSettings,
  onOpenCommandPalette,
  onOpenProjectSettings,
  onToggleFocusTimer,
  onOpenShortcuts,
}: MenuBarProps) {
  const startTutorial = useStore((s) => s.startTutorial);
  const projectTitle = useStore((s) => s.currentProject?.title ?? '');
  const currentNodeId = useStore((s) => s.currentNode?.id ?? null);
  const currentNodeTitle = useStore((s) => s.currentNode?.title ?? '');
  const currentNodeKind = useStore((s) => s.currentNode?.kind ?? null);
  const currentNodeStatus = useStore((s) => s.currentNode?.status ?? 'draft');
  const isDirty = useStore((s) => s.isDirty);
  const theme = useStore((s) => s.theme);
  const sidebarVisible = useStore((s) => s.sidebarVisible);
  const inspectorVisible = useStore((s) => s.inspectorVisible);
  const saveProject = useStore((s) => s.saveProject);
  const setTheme = useStore((s) => s.setTheme);
  const toggleSidebar = useStore((s) => s.toggleSidebar);
  const toggleInspector = useStore((s) => s.toggleInspector);
  const toggleFocusMode = useStore((s) => s.toggleFocusMode);
  const lang = useStore((s) => s.language);
  const showTutorialButton = useStore((s) => s.showTutorialButton);
  const showBreadcrumbs = useStore((s) => s.showBreadcrumbs);
  const showQuickActions = useStore((s) => s.showQuickActions);
  const scratchpadOpen = useStore((s) => s.scratchpadOpen);
  const toggleScratchpad = useStore((s) => s.toggleScratchpad);
  const navHistory = useStore((s) => s.navHistory);
  const navHistoryIndex = useStore((s) => s.navHistoryIndex);
  const goBackNode = useStore((s) => s.goBackNode);
  const goForwardNode = useStore((s) => s.goForwardNode);
  const addChild = useStore((s) => s.addChild);
  const selectNode = useStore((s) => s.selectNode);
  const setView = useStore((s) => s.setView);
  const defaultDocType = useStore((s) => s.defaultDocType);
  const defaultStatus = useStore((s) => s.defaultStatus);

  const [ambientOpen, setAmbientOpen] = useState(false);
  const ambientRef = useRef<HTMLDivElement>(null);
  const ambient = useAmbientState();
  const musicState = useMusicPlayerState();
  const ambientActive = !ambient.muted && (Object.values(ambient.volumes).some((v) => v > 0.01) || ambient.typewriterClicks) || musicState.playing;

  useEffect(() => {
    if (!ambientOpen) return;
    const onDown = (e: PointerEvent) => {
      if (ambientRef.current && !ambientRef.current.contains(e.target as globalThis.Node)) {
        setAmbientOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAmbientOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [ambientOpen]);

  const canGoBack = navHistoryIndex > 0;
  const canGoForward = navHistoryIndex >= 0 && navHistoryIndex < navHistory.length - 1;

  const createQuickDoc = () => {
    const node: Node = {
      id: uid('doc'),
      title: markDefaultTitle('Новый документ'),
      kind: 'document',
      docType: safeDocType(defaultDocType),
      content: '',
      synopsis: '',
      notes: '',
      status: safeStatus(defaultStatus),
      label: 'none',
      include: true,
      wordTarget: 0,
      tags: [],
      comments: [],
      snapshots: [],
      children: [],
      origin: '',
    };
    const parent = currentNodeKind === 'folder' ? currentNodeId : null;
    addChild(parent, node);
    selectNode(node);
    setView('editor');
  };

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'sepia' ? BookMarked : Sun;

  return (
    <div className="classic-menubar relative z-[45] h-12 border-b border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface flex items-center px-3 gap-2 no-select">
      {/* Subtle non-duplicate Ketharune brand emblem (Main Menu lives exclusively in the top bar) */}
      <div className="flex items-center gap-2 px-2 py-1 rounded-lg shrink-0 select-none">
        <img src={emblem} alt="Ketharune" className="w-4 h-4 object-contain" draggable={false} />
        <span className="text-[14px] font-semibold tracking-tight hidden sm:inline">Ketharune</span>
      </div>

      {/* Back / Forward Navigation History */}
      <div data-tutorial="quick-controls" className="classic-tool-group keth-fluid-cluster shrink-0">
        <button
          onClick={goBackNode}
          disabled={!canGoBack}
          title={t(lang, 'Назад по истории (Alt+←)')}
          aria-label={t(lang, 'Назад по истории (Alt+←)')}
          className="p-1 rounded-md hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors disabled:opacity-30 disabled:pointer-events-none"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={goForwardNode}
          disabled={!canGoForward}
          title={t(lang, 'Вперёд по истории (Alt+→)')}
          aria-label={t(lang, 'Вперёд по истории (Alt+→)')}
          className="p-1 rounded-md hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors disabled:opacity-30 disabled:pointer-events-none"
        >
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Breadcrumb: Project > Active Document + Status */}
      <div className="flex-1 min-w-0 flex items-center gap-1 overflow-hidden px-1">
        {showBreadcrumbs && (
          <>
            <button
              onClick={onOpenProjectSettings}
              title={t(lang, 'Настройки проекта')}
              data-i18n-ignore
              className="text-sm text-ink-secondary dark:text-dark-text-secondary truncate hover:text-accent dark:hover:text-dark-accent px-1.5 py-0.5 rounded-md transition-colors max-w-[38%]"
            >
              {projectTitle || t(lang, 'Без названия')}
            </button>
            {currentNodeId && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-ink-tertiary shrink-0" />
                <button
                  onClick={() => setView('editor')}
                  title={displayTitleStr(currentNodeTitle, lang)}
                  data-i18n-ignore
                  className="text-sm font-medium text-ink dark:text-dark-text truncate hover:text-accent dark:hover:text-dark-accent px-1.5 py-0.5 rounded-md transition-colors"
                >
                  {displayTitleStr(currentNodeTitle, lang)}
                </button>
                {currentNodeKind === 'document' && (
                  <span
                    className={`hidden md:inline-block shrink-0 text-[10px] font-medium px-2 py-0.5 rounded-full ${
                      STATUS_BADGE[currentNodeStatus] ?? STATUS_BADGE.draft
                    }`}
                  >
                    {t(lang, STATUS_LABEL[currentNodeStatus] ?? 'Черновик')}
                  </span>
                )}
              </>
            )}
          </>
        )}
      </div>

      {/* Grouped Actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Create & Project Tools */}
        <div className="classic-tool-group keth-fluid-cluster">
          {showQuickActions && (
            <button
              onClick={createQuickDoc}
              className="p-1.5 rounded-md bg-accent/10 hover:bg-accent/20 dark:bg-dark-accent/15 dark:hover:bg-dark-accent/25 transition-colors text-accent dark:text-dark-accent"
              title={t(lang, 'Новый документ')}
              aria-label={t(lang, 'Новый документ')}
            >
              <FilePlus className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={onOpenProjectSettings}
            data-tutorial="project-settings"
            className="p-1.5 rounded-md hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text"
            title={t(lang, 'Настройки проекта')}
            aria-label={t(lang, 'Настройки проекта')}
          >
            <BookOpen className="w-4 h-4" />
          </button>

          <button
            onClick={toggleScratchpad}
            data-tutorial="scratchpad"
            className={`p-1.5 rounded-md transition-colors ${scratchpadOpen ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}
            title={t(lang, 'Быстрый блокнот (Ctrl+Shift+N)')}
            aria-label={t(lang, 'Быстрый блокнот (Ctrl+Shift+N)')}
          >
            <StickyNote className="w-4 h-4" />
          </button>
        </div>

        {/* Atmosphere & Focus */}
        <div className="classic-tool-group keth-fluid-cluster">
          <div ref={ambientRef} className="relative">
            <button
              onClick={() => setAmbientOpen((v) => !v)}
              className={`relative p-1.5 rounded-md transition-colors ${
                ambientActive || ambientOpen
                  ? 'bg-accent/15 text-accent dark:text-dark-accent'
                  : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated'
              }`}
              title={t(lang, 'Плеер и атмосферные звуки')}
              aria-label={t(lang, 'Плеер и атмосферные звуки')}
            >
              <Headphones className="w-4 h-4" />
              {ambientActive && <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-500" />}
            </button>
            {ambientOpen && (
              <div className="keth-popover keth-player-shell absolute right-0 top-10 p-3.5 bg-paper dark:bg-dark-bg z-50 max-h-[calc(100vh-84px)] overflow-y-auto custom-scrollbar">
                <AmbientSoundControls compact onClose={() => setAmbientOpen(false)} />
              </div>
            )}
          </div>

          <button
            onClick={onToggleFocusTimer}
            data-tutorial="focus-timer"
            className="p-1.5 rounded-md text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
            title={t(lang, 'Фокус-сессия')}
            aria-label={t(lang, 'Фокус-сессия')}
          >
            <Coffee className="w-4 h-4" />
          </button>

          <button
            onClick={onOpenCommandPalette}
            data-tutorial="command-palette"
            className="p-1.5 rounded-md text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
            title={t(lang, 'Палитра команд (Ctrl+K)')}
            aria-label={t(lang, 'Палитра команд (Ctrl+K)')}
          >
            <Command className="w-4 h-4" />
          </button>
        </div>

        {/* Panels & File */}
        <div className="classic-tool-group keth-fluid-cluster">
          <button
            onClick={toggleSidebar}
            className={`p-1.5 rounded-md transition-colors ${sidebarVisible ? 'text-ink dark:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated' : 'text-ink-tertiary hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}
            title={t(lang, 'Показать/скрыть Binder')}
            aria-label={t(lang, 'Показать/скрыть Binder')}
          >
            <PanelLeftClose className={`w-4 h-4 ${sidebarVisible ? '' : 'rotate-180'}`} />
          </button>

          <button
            onClick={toggleInspector}
            className={`p-1.5 rounded-md transition-colors ${inspectorVisible ? 'text-ink dark:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated' : 'text-ink-tertiary hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}
            title={t(lang, 'Показать/скрыть Inspector')}
            aria-label={t(lang, 'Показать/скрыть Inspector')}
          >
            <PanelRightClose className={`w-4 h-4 ${inspectorVisible ? '' : 'rotate-180'}`} />
          </button>

          <div className="w-px h-4 bg-border-light dark:bg-dark-border mx-0.5" />

          <button
            onClick={onOpenSearch}
            className="p-1.5 rounded-md text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
            title={t(lang, 'Поиск (Ctrl+Shift+F)')}
            aria-label={t(lang, 'Поиск (Ctrl+Shift+F)')}
            data-tutorial="search"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            onClick={saveProject}
            className={`relative p-1.5 rounded-md hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors ${isDirty ? 'text-accent dark:text-dark-accent' : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'}`}
            title={t(lang, 'Сохранить (Ctrl+S)')}
            aria-label={t(lang, 'Сохранить (Ctrl+S)')}
          >
            <Save className="w-4 h-4" />
            {isDirty && <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-accent dark:bg-dark-accent" />}
          </button>

          <button
            onClick={onOpenExport}
            className="p-1.5 rounded-md text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
            title={t(lang, 'Экспорт')}
            aria-label={t(lang, 'Экспорт')}
            data-tutorial="export"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>

        {/* View & App Settings */}
        <div className="classic-tool-group keth-fluid-cluster">
          <button
            onClick={toggleFocusMode}
            className="p-1.5 rounded-md text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
            title={t(lang, 'Режим фокусировки (F11)')}
            aria-label={t(lang, 'Режим фокусировки (F11)')}
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              const themes: Array<'light' | 'dark' | 'sepia'> = ['light', 'dark', 'sepia'];
              const current = themes.indexOf(theme);
              const next = themes[(current + 1) % themes.length];
              setTheme(next);
            }}
            className="p-1.5 rounded-md text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
            title={`${t(lang, 'Сменить тему')} (${theme === 'light' ? t(lang, 'Светлая') : theme === 'dark' ? t(lang, 'Тёмная') : t(lang, 'Сепия')})`}
            aria-label={t(lang, 'Сменить тему')}
          >
            <ThemeIcon className="w-4 h-4" />
          </button>

          {onOpenShortcuts && (
            <button
              onClick={onOpenShortcuts}
              className="p-1.5 rounded-md text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
              title={t(lang, 'Горячие клавиши (Ctrl+/)')}
              aria-label={t(lang, 'Горячие клавиши (Ctrl+/)')}
            >
              <Keyboard className="w-4 h-4" />
            </button>
          )}

          {showTutorialButton && (
            <button
              onClick={startTutorial}
              className="p-1.5 rounded-md text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
              title={t(lang, 'Обучение')}
              aria-label={t(lang, 'Обучение')}
            >
              <GraduationCap className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={onOpenSettings}
            className="p-1.5 rounded-md text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
            title={t(lang, 'Настройки')}
            aria-label={t(lang, 'Настройки')}
            data-tutorial="settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
