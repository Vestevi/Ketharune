import {
  PanelLeft, PanelRight, FilePlus, Save, Search, Command, Settings2,
  StickyNote, Headphones, Timer, Download, Maximize2, Sun, Moon, BookMarked,
  Keyboard, GraduationCap, Settings, AlignVerticalJustifyCenter,
  ArrowLeft, ArrowRight, Sparkles,
} from 'lucide-react';
import { CrystalTabRail } from '../CrystalTabRail';
import { Binder } from '../Binder';
import { Editor } from '../Editor';
import { Inspector } from '../Inspector';
import { AmbientSoundControls } from '../AmbientSoundPopover';
import { switchViewSmooth } from '../../utils/prefetchViews';
import { formatNumber, t } from '../../i18n';
import { useStore } from '../../store/useStore';
import { useStudioShell } from './useStudioShell';

/**
 * Design 4: Zen Focus (Botanical Sanctuary)
 * - Floating translucent top pill bar for navigation & quick capsules
 * - Maximum serene canvas with floating rounded panels
 * - Minimal floating bottom-right status pill
 */
export function ZenCanvasLayout() {
  const s = useStudioShell();
  const currentNode = useStore((st) => st.currentNode);
  const hideFloatingPill =
    s.view === 'editor' &&
    Boolean(
      currentNode &&
        (currentNode.mediaKind === 'artboard' ||
          currentNode.fileExt?.toLowerCase() === 'canvas'),
    );

  if (s.focusMode) return <div className="focus-mode"><Editor /></div>;
  if (s.isMobile) return s.mobileLayout;

  const ThemeIcon = s.theme === 'dark' ? Moon : s.theme === 'sepia' ? BookMarked : Sun;

  const binderPane = s.sidebarVisible && s.projectId ? (
    <div
      className="sidebar-panel nd-surface border flex-shrink-0 flex flex-col relative overflow-hidden"
      style={{ width: s.sbWidth, borderRadius: 'var(--ui-radius-lg, 18px)' }}
    >
      <div className="flex-1 min-h-0 overflow-hidden">
        <Binder onExportNode={(n) => { s.setExportNode(n); s.setShowExport(true); }} />
      </div>
      <div
        className={`pane-resizer ${s.sidebarPosition === 'right' ? '-left-0.5' : '-right-0.5'}`}
        onMouseDown={s.startSidebarResize}
      />
    </div>
  ) : null;

  const inspectorPane = s.view === 'editor' && s.inspectorVisible ? (
    <div
      className="nd-surface border flex-shrink-0 flex flex-col relative overflow-hidden"
      style={{ width: s.inspWidth, borderRadius: 'var(--ui-radius-lg, 18px)' }}
    >
      <div
        className={`pane-resizer ${s.sidebarPosition === 'right' ? '-right-0.5' : '-left-0.5'}`}
        onMouseDown={s.startInspectorResize}
      />
      <div className="flex-1 min-h-0 overflow-hidden">
        <Inspector />
      </div>
    </div>
  ) : null;

  return (
    <div className={`h-full flex flex-col nd-chrome ${s.densityClass} overflow-hidden`}>
      {/* Floating Top Pill Bar */}
      <header className="px-3 pt-2.5 pb-1 flex items-center justify-between gap-2 flex-shrink-0 no-select">
        {/* Left Floating Capsule */}
        <div
          data-tutorial="quick-controls"
          className="keth-fluid-cluster flex items-center gap-0.5 px-1.5 py-1 rounded-full nd-sheet shrink-0"
        >
          <button
            onClick={s.toggleSidebar}
            title={s.sidebarVisible ? t(s.lang, 'Скрыть левую панель') : t(s.lang, 'Показать левую панель')}
            className={`p-1.5 rounded-full transition-colors ${s.sidebarVisible ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'nd-hover'}`}
          >
            <PanelLeft className="w-3.5 h-3.5" />
          </button>
          <button onClick={s.goBackNode} disabled={!s.canGoBack} title={t(s.lang, 'Назад по истории (Alt+←)')} className="p-1.5 rounded-full nd-hover disabled:opacity-30 hidden xl:inline-flex">
            <ArrowLeft className="w-3 h-3" />
          </button>
          <button onClick={s.goForwardNode} disabled={!s.canGoForward} title={t(s.lang, 'Вперёд по истории (Alt+→)')} className="p-1.5 rounded-full nd-hover disabled:opacity-30 hidden xl:inline-flex">
            <ArrowRight className="w-3 h-3" />
          </button>
          {s.showQuickActions && (
            <button onClick={s.createDoc} title={t(s.lang, 'Новый документ')} className="p-1.5 rounded-full text-accent dark:text-dark-accent hover:bg-accent/10">
              <FilePlus className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={() => void s.saveProject()}
            title={s.isDirty ? t(s.lang, 'Сохранить (Ctrl+S)') : `${t(s.lang, 'Сохранено')} (Ctrl+S)`}
            className={`relative p-1.5 rounded-full text-[10px] font-medium flex items-center gap-1.5 transition-colors ${
              s.isDirty ? 'text-accent dark:text-dark-accent hover:bg-accent/10' : 'nd-hover'
            }`}
            style={s.isDirty ? undefined : { color: 'var(--nd-ink-2)' }}
          >
            <Save className="w-3.5 h-3.5 shrink-0" />
            <span
              className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${
                s.isSaving ? 'bg-amber-400 animate-pulse' : s.isDirty ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
            />
            {s.showBreadcrumbs && (
              <span data-i18n-ignore className="max-w-[90px] truncate hidden 2xl:inline pr-1">
                {s.projectTitle || t(s.lang, 'Без названия')}
              </span>
            )}
          </button>
        </div>

        {/* Center: Single Sleek Floating View Pill Switcher (ZERO double borders!) */}
        <nav
          data-tutorial="view-nav"
          className="flex items-center overflow-x-auto no-scrollbar min-w-0 max-w-full py-0.5"
        >
          <CrystalTabRail
            activeKey={`${s.view}:${s.visibleViews.length}:${s.showViewLabels}`}
            className="zen-pill-bar nd-sheet p-1 gap-0.5 rounded-full"
          >
            {s.visibleViews.map((v) => {
              const Icon = v.icon;
              const active = s.view === v.id;
              return (
                <button
                  key={v.id}
                  data-cg-item="true"
                  data-cg-active={active ? 'true' : undefined}
                  onClick={() => switchViewSmooth(v.id)}
                  title={t(s.lang, v.label)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active ? 'text-accent dark:text-dark-accent font-semibold' : 'nd-hover'
                  }`}
                  style={active ? undefined : { color: 'var(--nd-ink-2)' }}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {s.showViewLabels && (
                    <span className={active ? 'inline' : 'hidden 2xl:inline'}>{t(s.lang, v.label)}</span>
                  )}
                </button>
              );
            })}
          </CrystalTabRail>
        </nav>

        {/* Right Floating Capsule */}
        <div className="flex items-center gap-0.5 px-1.5 py-1 rounded-full nd-sheet shrink-0">
          {s.aiReady && s.view === 'editor' && s.hasDocContent && (
            <button onClick={() => s.setView('ai')} title={t(s.lang, 'ИИ-соавтор')} className="p-1.5 rounded-full text-accent dark:text-dark-accent hover:bg-accent/10">
              <Sparkles className="w-3.5 h-3.5" />
            </button>
          )}
          <button data-tutorial="command-palette" onClick={() => s.setShowCommandPalette(true)} title={t(s.lang, 'Палитра команд (Ctrl+K)')} className="p-1.5 rounded-full nd-hover">
            <Command className="w-3.5 h-3.5" />
          </button>
          <button data-tutorial="search" onClick={() => s.setShowSearch(true)} title={t(s.lang, 'Поиск (Ctrl+Shift+F)')} className="p-1.5 rounded-full nd-hover">
            <Search className="w-3.5 h-3.5" />
          </button>
          <button data-tutorial="project-settings" onClick={() => s.setShowProjectSettings(true)} title={t(s.lang, 'Настройки проекта')} className="p-1.5 rounded-full nd-hover">
            <Settings2 className="w-3.5 h-3.5" />
          </button>
          <button data-tutorial="scratchpad" onClick={s.toggleScratchpad} title={t(s.lang, 'Быстрый блокнот (Ctrl+Shift+N)')} className={`p-1.5 rounded-full ${s.scratchpadOpen ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'nd-hover'}`}>
            <StickyNote className="w-3.5 h-3.5" />
          </button>
          <div ref={s.ambientRef} className="relative">
            <button onClick={() => s.setAmbientOpen((v) => !v)} title={t(s.lang, 'Атмосферные звуки')} className={`relative p-1.5 rounded-full ${s.ambientActive || s.ambientOpen ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'nd-hover'}`}>
              <Headphones className="w-3.5 h-3.5" />
              {s.ambientActive && <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-500" />}
            </button>
            {s.ambientOpen && (
              <div className="keth-popover keth-player-shell absolute right-0 top-10 p-3.5 nd-sheet z-50">
                <AmbientSoundControls compact onClose={() => s.setAmbientOpen(false)} />
              </div>
            )}
          </div>
          <button data-tutorial="focus-timer" onClick={() => s.setShowFocusTimer((v) => !v)} title={t(s.lang, 'Фокус-таймер')} className="p-1.5 rounded-full nd-hover">
            <Timer className="w-3.5 h-3.5" />
          </button>
          <button data-tutorial="export" onClick={() => { s.setExportNode(null); s.setShowExport(true); }} title={t(s.lang, 'Экспорт')} className="p-1.5 rounded-full nd-hover">
            <Download className="w-3.5 h-3.5" />
          </button>
          <button onClick={s.toggleFocusMode} title={t(s.lang, 'Режим фокусировки (F11)')} className="p-1.5 rounded-full nd-hover">
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button onClick={s.cycleTheme} title={t(s.lang, 'Сменить тему')} className="p-1.5 rounded-full nd-hover">
            <ThemeIcon className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => s.setShowShortcuts(true)} title={t(s.lang, 'Горячие клавиши (Ctrl+/)')} className="p-1.5 rounded-full nd-hover hidden xl:inline-flex">
            <Keyboard className="w-3.5 h-3.5" />
          </button>
          {s.showTutorialButton && (
            <button onClick={s.startTutorial} title={t(s.lang, 'Обучение')} className="p-1.5 rounded-full nd-hover">
              <GraduationCap className="w-3.5 h-3.5" />
            </button>
          )}
          <button data-tutorial="settings" onClick={() => s.setShowSettings(true)} title={t(s.lang, 'Настройки')} className="p-1.5 rounded-full nd-hover">
            <Settings className="w-3.5 h-3.5" />
          </button>
          {s.view === 'editor' && (
            <button
              onClick={s.toggleInspector}
              title={s.inspectorVisible ? t(s.lang, 'Скрыть инспектор') : t(s.lang, 'Показать инспектор')}
              className={`p-1.5 rounded-full ${s.inspectorVisible ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'nd-hover'}`}
            >
              <PanelRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* Serene Full-Height Sanctuary Workspace */}
      <div className="flex-1 min-h-0 flex p-3 pt-2 gap-3 overflow-hidden relative">
        {s.sidebarPosition === 'left' ? binderPane : inspectorPane}

        <main
          className="flex-1 min-w-0 flex flex-col nd-sheet overflow-hidden relative"
          style={{ borderRadius: 'var(--ui-radius-lg, 18px)' }}
        >
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            {s.renderView()}
          </div>

          {/* Floating Bottom-Right Zen Status Pill (hidden on interactive Artboard/Canvas studio views so it never overlaps studio controls) */}
          {s.showStatusBar && !hideFloatingPill && (
            <div ref={s.goalRef} className="absolute bottom-3 right-4 z-30">
              <div
                data-tutorial="statusbar"
                className="flex items-center gap-2 px-3 py-1 rounded-full nd-sheet shadow-md text-[11px] tabular-nums no-select"
                style={{ color: 'var(--nd-ink-2)' }}
              >
                <button onClick={s.openGoalPopover} className="flex items-center gap-1.5 hover:text-accent dark:hover:text-dark-accent transition-colors" title={t(s.lang, 'Настроить цели проекта')}>
                  <span className="font-semibold" style={{ color: 'var(--nd-ink)' }}>{formatNumber(s.lang, s.totalWords)}</span>
                  <span>{t(s.lang, 'слов')}</span>
                  {s.showWordGoalInBar && s.projectWordGoal > 0 && (
                    <span className="text-[10px] opacity-65">({Math.round(s.progress)}%)</span>
                  )}
                  {s.sessionDelta > 0 && <span className="text-emerald-600 dark:text-emerald-400 font-medium">+{formatNumber(s.lang, s.sessionDelta)}</span>}
                </button>
                {s.activeDocWords !== null && (
                  <span className="hidden md:inline opacity-60">· ~{s.activeDocMinutes} {t(s.lang, 'мин')}</span>
                )}
                {s.editorSelection && s.editorSelection.chars > 0 && (
                  <span className="text-accent dark:text-dark-accent font-medium">· {formatNumber(s.lang, s.editorSelection.words)} {t(s.lang, 'сл.')}</span>
                )}
                <button
                  onClick={s.toggleTypewriter}
                  title={t(s.lang, 'Режим печатной машинки')}
                  className={`p-1 rounded-full transition-colors ${s.typewriter ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'nd-hover'}`}
                >
                  <AlignVerticalJustifyCenter className="w-3 h-3" />
                </button>
              </div>
              {s.goalPopover}
            </div>
          )}
        </main>

        {s.sidebarPosition === 'left' ? inspectorPane : binderPane}
      </div>

      {s.dialogs}
    </div>
  );
}
