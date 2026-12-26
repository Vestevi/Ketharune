import {
  ArrowLeft, ArrowRight, PanelLeft, PanelRight, FilePlus, FolderPlus,
  Search, Command, Settings2, StickyNote, Headphones, Timer, Download, Maximize2,
  Sun, Moon, BookMarked, Keyboard, GraduationCap, Settings, Sparkles,
  AlignVerticalJustifyCenter, Target, CheckCircle2, FileText, Clock,
} from 'lucide-react';
import emblem from '../../assets/emblem.png';
import { CrystalTabRail } from '../CrystalTabRail';
import { Binder } from '../Binder';
import { Editor } from '../Editor';
import { Inspector } from '../Inspector';
import { AmbientSoundControls } from '../AmbientSoundPopover';
import { displayTitleStr } from '../../utils/nodes';
import { switchViewSmooth } from '../../utils/prefetchViews';
import { formatNumber, t } from '../../i18n';
import { useStudioShell } from './useStudioShell';

/**
 * Design 3: Book Studio (Publishing Atelier)
 * - Centered literary running header (book & chapter title)
 * - Elevated book-page workspace canvas
 * - Signature floating frosted-glass bottom dock for all 11 views
 */
export function StudioDockLayout() {
  const s = useStudioShell();

  if (s.focusMode) return <div className="focus-mode"><Editor /></div>;
  if (s.isMobile) return s.mobileLayout;

  const ThemeIcon = s.theme === 'dark' ? Moon : s.theme === 'sepia' ? BookMarked : Sun;

  const binderPane = s.sidebarVisible && s.projectId ? (
    <div
      className="sidebar-panel nd-surface border flex-shrink-0 flex flex-col relative overflow-hidden"
      style={{ width: s.sbWidth, borderRadius: 'var(--ui-radius-lg, 14px)' }}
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
      style={{ width: s.inspWidth, borderRadius: 'var(--ui-radius-lg, 14px)' }}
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
      {/* Literary Running Header */}
      <header className="h-11 px-3 flex items-center justify-between gap-3 border-b nd-border flex-shrink-0 no-select" style={{ backgroundColor: 'var(--nd-surface)' }}>
        {/* Left: Brand, Binder, History, Quick Create */}
        <div data-tutorial="quick-controls" className="flex items-center gap-1 min-w-0 flex-1">
          <div className="flex items-center gap-1.5 px-1.5 py-1 rounded-lg shrink-0 select-none">
            <img src={emblem} alt="Ketharune" className="w-4 h-4 object-contain" draggable={false} />
          </div>

          <button
            onClick={s.toggleSidebar}
            title={s.sidebarVisible ? t(s.lang, 'Скрыть левую панель') : t(s.lang, 'Показать левую панель')}
            className={`p-1.5 rounded-lg transition-colors ${s.sidebarVisible ? 'bg-accent/12 text-accent dark:bg-dark-accent/15 dark:text-dark-accent' : 'nd-hover'}`}
          >
            <PanelLeft className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-0.5">
            <button onClick={s.goBackNode} disabled={!s.canGoBack} title={t(s.lang, 'Назад по истории (Alt+←)')} className="p-1.5 rounded-lg nd-hover disabled:opacity-30">
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button onClick={s.goForwardNode} disabled={!s.canGoForward} title={t(s.lang, 'Вперёд по истории (Alt+→)')} className="p-1.5 rounded-lg nd-hover disabled:opacity-30">
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {s.showQuickActions && (
            <div className="flex items-center gap-0.5 ml-1 pl-1.5 border-l nd-border">
              <button onClick={s.createDoc} title={t(s.lang, 'Новый документ')} className="p-1.5 rounded-lg text-accent dark:text-dark-accent hover:bg-accent/10">
                <FilePlus className="w-3.5 h-3.5" />
              </button>
              <button onClick={s.createFolder} title={t(s.lang, 'Новая папка')} className="p-1.5 rounded-lg nd-hover">
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Center: Book & Chapter Running Title */}
        {s.showBreadcrumbs && (
          <div className="flex items-center justify-center gap-2 min-w-0 max-w-[38%]">
            <button
              onClick={() => s.setShowProjectSettings(true)}
              data-i18n-ignore
              className="text-xs font-medium truncate hover:text-accent dark:hover:text-dark-accent transition-colors"
              style={{ color: 'var(--nd-ink-2)' }}
              title={t(s.lang, 'Настройки проекта')}
            >
              {s.projectTitle || t(s.lang, 'Без названия')}
            </button>
            {s.currentNodeId && (
              <>
                <span className="opacity-35 text-xs">—</span>
                <button
                  onClick={() => s.setView('editor')}
                  data-i18n-ignore
                  className="text-xs font-semibold truncate hover:text-accent dark:hover:text-dark-accent transition-colors"
                  title={displayTitleStr(s.currentNodeTitle, s.lang)}
                >
                  {displayTitleStr(s.currentNodeTitle, s.lang)}
                </button>
              </>
            )}
            <button
              onClick={() => void s.saveProject()}
              title={t(s.lang, 'Сохранить (Ctrl+S)')}
              className={`w-2 h-2 rounded-full shrink-0 transition-colors ${s.isSaving ? 'bg-amber-400 animate-pulse' : s.isDirty ? 'bg-accent dark:bg-dark-accent' : 'bg-emerald-500/70'}`}
            />
          </div>
        )}

        {/* Right: Clean Atelier Controls */}
        <div className="flex items-center justify-end gap-0.5 flex-1">
          {s.aiReady && s.view === 'editor' && s.hasDocContent && (
            <button onClick={() => s.setView('ai')} title={t(s.lang, 'ИИ-соавтор')} className="p-1.5 rounded-lg text-accent dark:text-dark-accent hover:bg-accent/10">
              <Sparkles className="w-3.5 h-3.5" />
            </button>
          )}
          <button data-tutorial="command-palette" onClick={() => s.setShowCommandPalette(true)} title={t(s.lang, 'Палитра команд (Ctrl+K)')} className="p-1.5 rounded-lg nd-hover">
            <Command className="w-3.5 h-3.5" />
          </button>
          <button data-tutorial="search" onClick={() => s.setShowSearch(true)} title={t(s.lang, 'Поиск (Ctrl+Shift+F)')} className="p-1.5 rounded-lg nd-hover">
            <Search className="w-3.5 h-3.5" />
          </button>
          <button data-tutorial="project-settings" onClick={() => s.setShowProjectSettings(true)} title={t(s.lang, 'Настройки проекта')} className="p-1.5 rounded-lg nd-hover">
            <Settings2 className="w-3.5 h-3.5" />
          </button>
          <button data-tutorial="scratchpad" onClick={s.toggleScratchpad} title={t(s.lang, 'Быстрый блокнот (Ctrl+Shift+N)')} className={`p-1.5 rounded-lg ${s.scratchpadOpen ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'nd-hover'}`}>
            <StickyNote className="w-3.5 h-3.5" />
          </button>
          <div ref={s.ambientRef} className="relative">
            <button onClick={() => s.setAmbientOpen((v) => !v)} title={t(s.lang, 'Атмосферные звуки')} className={`relative p-1.5 rounded-lg ${s.ambientActive || s.ambientOpen ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'nd-hover'}`}>
              <Headphones className="w-3.5 h-3.5" />
              {s.ambientActive && <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-500" />}
            </button>
            {s.ambientOpen && (
              <div className="keth-popover keth-player-shell absolute right-0 top-10 p-3.5 nd-sheet z-50">
                <AmbientSoundControls compact onClose={() => s.setAmbientOpen(false)} />
              </div>
            )}
          </div>
          <button data-tutorial="focus-timer" onClick={() => s.setShowFocusTimer((v) => !v)} title={t(s.lang, 'Фокус-таймер')} className="p-1.5 rounded-lg nd-hover">
            <Timer className="w-3.5 h-3.5" />
          </button>
          <button data-tutorial="export" onClick={() => { s.setExportNode(null); s.setShowExport(true); }} title={t(s.lang, 'Экспорт')} className="p-1.5 rounded-lg nd-hover">
            <Download className="w-3.5 h-3.5" />
          </button>
          <button onClick={s.toggleFocusMode} title={t(s.lang, 'Режим фокусировки (F11)')} className="p-1.5 rounded-lg nd-hover">
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 mx-1" style={{ backgroundColor: 'var(--nd-border)' }} />
          <button onClick={s.cycleTheme} title={t(s.lang, 'Сменить тему')} className="p-1.5 rounded-lg nd-hover">
            <ThemeIcon className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => s.setShowShortcuts(true)} title={t(s.lang, 'Горячие клавиши (Ctrl+/)')} className="p-1.5 rounded-lg nd-hover">
            <Keyboard className="w-3.5 h-3.5" />
          </button>
          {s.showTutorialButton && (
            <button onClick={s.startTutorial} title={t(s.lang, 'Обучение')} className="p-1.5 rounded-lg nd-hover">
              <GraduationCap className="w-3.5 h-3.5" />
            </button>
          )}
          <button data-tutorial="settings" onClick={() => s.setShowSettings(true)} title={t(s.lang, 'Настройки')} className="p-1.5 rounded-lg nd-hover">
            <Settings className="w-3.5 h-3.5" />
          </button>
          {s.view === 'editor' && (
            <button
              onClick={s.toggleInspector}
              title={s.inspectorVisible ? t(s.lang, 'Скрыть инспектор') : t(s.lang, 'Показать инспектор')}
              className={`p-1.5 rounded-lg ml-0.5 ${s.inspectorVisible ? 'bg-accent/12 text-accent dark:bg-dark-accent/15 dark:text-dark-accent' : 'nd-hover'}`}
            >
              <PanelRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* Main Book-Atelier Workspace */}
      <div className="flex-1 min-h-0 flex p-2.5 pb-1.5 gap-2.5 overflow-hidden">
        {s.sidebarPosition === 'left' ? binderPane : inspectorPane}

        <main
          className="flex-1 min-w-0 flex flex-col nd-sheet overflow-hidden"
          style={{ borderRadius: 'var(--ui-radius-lg, 14px)' }}
        >
          {s.renderView()}
        </main>

        {s.sidebarPosition === 'left' ? inspectorPane : binderPane}
      </div>

      {/* Signature Floating Bottom Dock + Compact Status */}
      <footer className="px-3 pb-2.5 pt-1 flex items-center justify-between gap-3 flex-shrink-0 no-select relative" ref={s.goalRef}>
        {/* Left: Compact Goal & Words */}
        <div className="flex items-center gap-2 min-w-0 flex-1 text-[11px] tabular-nums" style={{ color: 'var(--nd-ink-2)' }}>
          {s.showStatusBar && (
            <div data-tutorial="statusbar" className="flex items-center gap-2 min-w-0">
              <button onClick={s.openGoalPopover} title={t(s.lang, 'Настроить цели проекта')} className="flex items-center gap-1.5 px-2 py-1 rounded-full border nd-border nd-hover" style={{ backgroundColor: 'var(--nd-surface)' }}>
                <span className="font-medium" style={{ color: 'var(--nd-ink)' }}>{formatNumber(s.lang, s.totalWords)}</span>
                {s.showWordGoalInBar && s.projectWordGoal > 0 && (
                  <>
                    <span className="opacity-50">/ {formatNumber(s.lang, s.projectWordGoal)}</span>
                    <div className="w-12 h-1 rounded-full overflow-hidden hidden sm:block" style={{ backgroundColor: 'var(--nd-border)' }}>
                      <div className="h-full bg-accent dark:bg-dark-accent" style={{ width: `${s.progress}%` }} />
                    </div>
                  </>
                )}
                {s.sessionDelta > 0 && <span className="text-emerald-600 dark:text-emerald-400 font-medium">+{formatNumber(s.lang, s.sessionDelta)}</span>}
              </button>
              {s.showWordGoalInBar && s.projectDailyGoal > 0 && (
                <span className={`hidden xl:flex items-center gap-1 ${s.liveTodayWords >= s.projectDailyGoal ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
                  {s.liveTodayWords >= s.projectDailyGoal ? <CheckCircle2 className="w-3 h-3" /> : <Target className="w-3 h-3" />}
                  {formatNumber(s.lang, s.liveTodayWords)}/{formatNumber(s.lang, s.projectDailyGoal)}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Center: Single Sleek Floating Glassmorphic Pill Dock (ZERO double borders!) */}
        <nav
          data-tutorial="view-nav"
          className="flex items-center overflow-x-auto max-w-[70vw] no-scrollbar py-0.5"
        >
          <CrystalTabRail
            activeKey={`${s.view}:${s.visibleViews.length}:${s.showViewLabels}`}
            className="studio-dock nd-sheet shadow-lg p-1 gap-0.5 rounded-full"
          >
            {s.visibleViews.map((v, idx) => {
              const Icon = v.icon;
              const active = s.view === v.id;
              const prevGroup = idx > 0 ? s.visibleViews[idx - 1].group : v.group;
              return (
                <div key={v.id} className="flex items-center shrink-0">
                  {idx > 0 && prevGroup !== v.group && (
                    <div className="w-px h-4 mx-1" style={{ backgroundColor: 'var(--nd-border)' }} />
                  )}
                  <button
                    data-cg-item="true"
                    data-cg-active={active ? 'true' : undefined}
                    onClick={() => switchViewSmooth(v.id)}
                    title={t(s.lang, v.label)}
                    className={`studio-dock-btn relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
                      active
                        ? 'text-accent dark:text-dark-accent font-semibold'
                        : 'nd-hover'
                    }`}
                    style={active ? undefined : { color: 'var(--nd-ink-2)' }}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {s.showViewLabels && active && <span className="hidden md:inline whitespace-nowrap">{t(s.lang, v.label)}</span>}
                  </button>
                </div>
              );
            })}
          </CrystalTabRail>
        </nav>

        {/* Right: Doc Stats + Typewriter */}
        <div className="flex items-center justify-end gap-2 flex-1 text-[11px] tabular-nums" style={{ color: 'var(--nd-ink-3)' }}>
          {s.showStatusBar && (
            <>
              {s.activeDocWords !== null && (
                <span className="hidden xl:flex items-center gap-2">
                  <span className="flex items-center gap-1"><FileText className="w-3 h-3" /> {formatNumber(s.lang, s.activeDocWords)}</span>
                  <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> ~{s.activeDocMinutes}{t(s.lang, 'мин')}</span>
                </span>
              )}
              <button
                onClick={s.toggleTypewriter}
                title={t(s.lang, 'Режим печатной машинки')}
                className={`p-1.5 rounded-full border nd-border transition-colors ${s.typewriter ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'nd-hover'}`}
                style={s.typewriter ? undefined : { backgroundColor: 'var(--nd-surface)' }}
              >
                <AlignVerticalJustifyCenter className="w-3 h-3" />
              </button>
            </>
          )}
        </div>

        {s.goalPopover}
      </footer>

      {s.dialogs}
    </div>
  );
}
