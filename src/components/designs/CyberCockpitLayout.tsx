import {
  ArrowLeft, ArrowRight, PanelLeft, PanelRight, FilePlus, FolderPlus,
  Search, Settings2, StickyNote, Headphones, Timer, Download, Maximize2,
  Sun, Moon, BookMarked, Keyboard, GraduationCap, Settings, Sparkles,
  AlignVerticalJustifyCenter, Target, Terminal, ChevronRight,
} from 'lucide-react';
import emblem from '../../assets/emblem.png';
import { Binder } from '../Binder';
import { Editor } from '../Editor';
import { Inspector } from '../Inspector';
import { AmbientSoundControls } from '../AmbientSoundPopover';
import { displayTitleStr } from '../../utils/nodes';
import { switchViewSmooth } from '../../utils/prefetchViews';
import { formatNumber, t } from '../../i18n';
import { CrystalTabRail } from '../CrystalTabRail';
import { appConfig } from '../../core/AppConfig';
import { useStudioShell } from './useStudioShell';

/**
 * Design 5: Cyber / Neon Studio (Pro Cockpit IDE)
 * - Mirrored RIGHT-SIDE vertical activity rail with glowing accent indicators
 * - Pro IDE monospace command & telemetry header
 * - Sharp structured luminous grid panes + telemetry footer
 */
export function CyberCockpitLayout() {
  const s = useStudioShell();

  if (s.focusMode) return <div className="focus-mode"><Editor /></div>;
  if (s.isMobile) return s.mobileLayout;

  const ThemeIcon = s.theme === 'dark' ? Moon : s.theme === 'sepia' ? BookMarked : Sun;

  const binderPane = s.sidebarVisible && s.projectId ? (
    <div
      className="sidebar-panel cyber-pane flex-shrink-0 flex flex-col relative overflow-hidden"
      style={{ width: s.sbWidth, borderRadius: 'var(--ui-radius-sm, 6px)' }}
    >
      <div className="h-7 px-2.5 border-b nd-border flex items-center justify-between text-[10px] font-mono uppercase tracking-wider shrink-0" style={{ backgroundColor: 'var(--nd-surface)', color: 'var(--nd-ink-3)' }}>
        <span>{t(s.lang, 'Дерево')}</span>
        <span>{s.docCount} {t(s.lang, 'док.')}</span>
      </div>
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
      className="cyber-pane flex-shrink-0 flex flex-col relative overflow-hidden"
      style={{ width: s.inspWidth, borderRadius: 'var(--ui-radius-sm, 6px)' }}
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
    <div className={`h-full flex nd-chrome ${s.densityClass} overflow-hidden`}>
      {/* Left Main Cockpit Area */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Pro IDE Monospace Telemetry Header */}
        <header className="h-10 px-2.5 border-b nd-border flex items-center justify-between gap-2 flex-shrink-0 no-select" style={{ backgroundColor: 'var(--nd-surface)' }}>
          {/* Left: Brand, Binder, Breadcrumb, Save LED */}
          <div data-tutorial="quick-controls" className="flex items-center gap-1.5 min-w-0 flex-1">
            <div className="flex items-center gap-1.5 px-1.5 py-1 rounded shrink-0 select-none">
              <img src={emblem} alt="Ketharune" className="w-4 h-4 object-contain" draggable={false} />
            </div>

            <button
              onClick={s.toggleSidebar}
              title={s.sidebarVisible ? t(s.lang, 'Скрыть левую панель') : t(s.lang, 'Показать левую панель')}
              className={`p-1.5 rounded transition-colors ${s.sidebarVisible ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'nd-hover'}`}
            >
              <PanelLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-0.5 shrink-0">
              <button onClick={s.goBackNode} disabled={!s.canGoBack} title={t(s.lang, 'Назад по истории (Alt+←)')} className="p-1 rounded nd-hover disabled:opacity-30">
                <ArrowLeft className="w-3 h-3" />
              </button>
              <button onClick={s.goForwardNode} disabled={!s.canGoForward} title={t(s.lang, 'Вперёд по истории (Alt+→)')} className="p-1 rounded nd-hover disabled:opacity-30">
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {s.showBreadcrumbs && (
              <div className="flex items-center gap-1 min-w-0 overflow-hidden font-mono text-[11px]">
                <button
                  onClick={() => s.setShowProjectSettings(true)}
                  data-i18n-ignore
                  className="truncate max-w-[140px] hover:text-accent dark:hover:text-dark-accent"
                  style={{ color: 'var(--nd-ink-2)' }}
                >
                  {s.projectTitle || t(s.lang, 'Без названия')}
                </button>
                {s.currentNodeId && (
                  <>
                    <ChevronRight className="w-3 h-3 opacity-40 shrink-0" />
                    <button
                      onClick={() => s.setView('editor')}
                      data-i18n-ignore
                      className="truncate max-w-[160px] font-semibold hover:text-accent dark:hover:text-dark-accent"
                    >
                      {displayTitleStr(s.currentNodeTitle, s.lang)}
                    </button>
                  </>
                )}
              </div>
            )}

            <button
              onClick={() => void s.saveProject()}
              title={t(s.lang, 'Сохранить (Ctrl+S)')}
              className={`ml-1 px-1.5 py-0.5 rounded font-mono text-[10px] border transition-colors shrink-0 ${
                s.isDirty ? 'border-accent/60 bg-accent/15 text-accent dark:text-dark-accent' : 'nd-border'
              }`}
              style={s.isDirty ? undefined : { color: 'var(--nd-ink-3)' }}
            >
              {s.isSaving ? 'SYNC...' : s.isDirty ? 'MOD' : 'OK'}
            </button>
          </div>

          {/* Center: Monospace Command Terminal Trigger */}
          <div className="flex items-center border nd-border rounded h-7 w-full max-w-[260px] lg:max-w-[320px] px-1 cyber-glow" style={{ backgroundColor: 'var(--nd-chrome)' }}>
            <button
              data-tutorial="command-palette"
              onClick={() => s.setShowCommandPalette(true)}
              className="flex-1 flex items-center justify-between gap-2 px-1.5 h-full font-mono text-[11px] min-w-0"
              style={{ color: 'var(--nd-ink-2)' }}
            >
              <span className="flex items-center gap-1.5 truncate">
                <Terminal className="w-3 h-3 text-accent dark:text-dark-accent shrink-0" />
                <span className="truncate">{t(s.lang, 'Поиск и команды...')}</span>
              </span>
              <span className="text-[10px] opacity-60 shrink-0">^K</span>
            </button>
            <button data-tutorial="search" onClick={() => s.setShowSearch(true)} title={t(s.lang, 'Поиск (Ctrl+Shift+F)')} className="p-1 rounded nd-hover shrink-0">
              <Search className="w-3 h-3" />
            </button>
          </div>

          {/* Right: Cockpit Tool Cluster */}
          <div className="keth-fluid-cluster flex items-center gap-1 flex-shrink-0">
            {s.showQuickActions && (
              <>
                <button onClick={s.createDoc} title={t(s.lang, 'Новый документ')} className="p-1.5 rounded text-accent dark:text-dark-accent hover:bg-accent/15">
                  <FilePlus className="w-3.5 h-3.5" />
                </button>
                <button onClick={s.createFolder} title={t(s.lang, 'Новая папка')} className="p-1.5 rounded nd-hover">
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
                <div className="w-px h-4 mx-0.5" style={{ backgroundColor: 'var(--nd-border)' }} />
              </>
            )}
            {s.aiReady && s.view === 'editor' && s.hasDocContent && (
              <button onClick={() => s.setView('ai')} title={t(s.lang, 'ИИ-соавтор')} className="p-1.5 rounded text-accent dark:text-dark-accent hover:bg-accent/15">
                <Sparkles className="w-3.5 h-3.5" />
              </button>
            )}
            <button data-tutorial="project-settings" onClick={() => s.setShowProjectSettings(true)} title={t(s.lang, 'Настройки проекта')} className="p-1.5 rounded nd-hover">
              <Settings2 className="w-3.5 h-3.5" />
            </button>
            <button data-tutorial="scratchpad" onClick={s.toggleScratchpad} title={t(s.lang, 'Быстрый блокнот (Ctrl+Shift+N)')} className={`p-1.5 rounded ${s.scratchpadOpen ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'nd-hover'}`}>
              <StickyNote className="w-3.5 h-3.5" />
            </button>
            <div ref={s.ambientRef} className="relative">
              <button onClick={() => s.setAmbientOpen((v) => !v)} title={t(s.lang, 'Атмосферные звуки')} className={`relative p-1.5 rounded ${s.ambientActive || s.ambientOpen ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'nd-hover'}`}>
                <Headphones className="w-3.5 h-3.5" />
                {s.ambientActive && <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-400" />}
              </button>
              {s.ambientOpen && (
                <div className="keth-popover keth-player-shell absolute right-0 top-9 p-3.5 nd-sheet z-50">
                  <AmbientSoundControls compact onClose={() => s.setAmbientOpen(false)} />
                </div>
              )}
            </div>
            <button data-tutorial="focus-timer" onClick={() => s.setShowFocusTimer((v) => !v)} title={t(s.lang, 'Фокус-таймер')} className="p-1.5 rounded nd-hover">
              <Timer className="w-3.5 h-3.5" />
            </button>
            <button data-tutorial="export" onClick={() => { s.setExportNode(null); s.setShowExport(true); }} title={t(s.lang, 'Экспорт')} className="p-1.5 rounded nd-hover">
              <Download className="w-3.5 h-3.5" />
            </button>
            <button onClick={s.toggleFocusMode} title={t(s.lang, 'Режим фокусировки (F11)')} className="p-1.5 rounded nd-hover">
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            {s.view === 'editor' && (
              <button
                onClick={s.toggleInspector}
                title={s.inspectorVisible ? t(s.lang, 'Скрыть инспектор') : t(s.lang, 'Показать инспектор')}
                className={`p-1.5 rounded ${s.inspectorVisible ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'nd-hover'}`}
              >
                <PanelRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </header>

        {/* Structured Grid Panes */}
        <div className="flex-1 min-h-0 flex p-1.5 gap-1.5 overflow-hidden">
          {s.sidebarPosition === 'left' ? binderPane : inspectorPane}

          <main
            className="flex-1 min-w-0 flex flex-col cyber-pane overflow-hidden"
            style={{ borderRadius: 'var(--ui-radius-sm, 6px)' }}
          >
            {s.renderView()}
          </main>

          {s.sidebarPosition === 'left' ? inspectorPane : binderPane}
        </div>

        {/* Monospace Telemetry Status Bar */}
        {s.showStatusBar && (
          <footer
            ref={s.goalRef}
            data-tutorial="statusbar"
            className="relative h-7 px-3 border-t nd-border flex items-center justify-between gap-3 font-mono text-[11px] tabular-nums flex-shrink-0 no-select"
            style={{ backgroundColor: 'var(--nd-surface)', color: 'var(--nd-ink-2)' }}
          >
            <div className="flex items-center gap-3 min-w-0 overflow-hidden">
              <button onClick={s.openGoalPopover} className="flex items-center gap-2 hover:text-accent dark:hover:text-dark-accent transition-colors shrink-0">
                <Target className="w-3 h-3 text-accent dark:text-dark-accent" />
                <span style={{ color: 'var(--nd-ink)' }}>{formatNumber(s.lang, s.totalWords)}</span>
                {s.showWordGoalInBar && s.projectWordGoal > 0 && (
                  <>
                    <span className="opacity-50">/ {formatNumber(s.lang, s.projectWordGoal)}</span>
                    <div className="w-16 h-1 rounded-sm overflow-hidden" style={{ backgroundColor: 'var(--nd-border)' }}>
                      <div className="h-full bg-accent dark:bg-dark-accent" style={{ width: `${s.progress}%` }} />
                    </div>
                  </>
                )}
                {s.sessionDelta > 0 && <span className="text-emerald-500">+{formatNumber(s.lang, s.sessionDelta)}</span>}
              </button>
              {s.activeDocWords !== null && (
                <span className="hidden lg:inline opacity-70">DOC:{formatNumber(s.lang, s.activeDocWords)} · ~{s.activeDocMinutes}m</span>
              )}
              {s.editorSelection && s.editorSelection.chars > 0 && (
                <span className="text-accent dark:text-dark-accent">SEL:{formatNumber(s.lang, s.editorSelection.words)}w/{formatNumber(s.lang, s.editorSelection.chars)}c</span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0" style={{ color: 'var(--nd-ink-3)' }}>
              <button
                onClick={s.toggleTypewriter}
                title={t(s.lang, 'Режим печатной машинки')}
                className={`p-1 rounded ${s.typewriter ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'nd-hover'}`}
              >
                <AlignVerticalJustifyCenter className="w-3 h-3" />
              </button>
              <span className="text-[10px]">{appConfig.cyberBanner}</span>
            </div>

            {s.goalPopover}
          </footer>
        )}
      </div>

      {/* Signature Mirrored RIGHT-SIDE Activity Rail */}
      <aside
        data-tutorial="view-nav"
        className="w-12 border-l nd-border flex-shrink-0 flex flex-col items-center justify-between py-2 select-none"
        style={{ backgroundColor: 'var(--nd-surface)' }}
      >
        <div className="flex-1 overflow-y-auto custom-scrollbar w-full px-1">
          <CrystalTabRail seamless activeKey={`${s.view}:${s.visibleViews.length}`} className="flex-col items-center gap-1 w-full">
            {s.visibleViews.map((v, idx) => {
              const Icon = v.icon;
              const active = s.view === v.id;
              const prevGroup = idx > 0 ? s.visibleViews[idx - 1].group : v.group;
              return (
                <div key={v.id} className="w-full flex flex-col items-center">
                  {idx > 0 && prevGroup !== v.group && (
                    <div className="w-5 h-px my-1" style={{ backgroundColor: 'var(--nd-border)' }} />
                  )}
                  <button
                    data-cg-item="true"
                    data-cg-active={active ? 'true' : undefined}
                    onClick={() => switchViewSmooth(v.id)}
                    title={t(s.lang, v.label)}
                    className={`keth-fluid-btn relative w-9 h-9 rounded-lg flex items-center justify-center transition-all ${
                      active ? 'bg-accent/15 text-accent dark:text-dark-accent cyber-glow' : 'nd-hover'
                    }`}
                    style={active ? undefined : { color: 'var(--nd-ink-2)' }}
                  >
                    {active && <span className="absolute right-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-l-full bg-accent dark:bg-dark-accent" />}
                    <Icon className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </CrystalTabRail>
        </div>

        {/* Bottom Right Rail Utilities */}
        <div className="flex flex-col items-center gap-1 pt-2 border-t nd-border w-full px-1">
          <button onClick={s.cycleTheme} title={t(s.lang, 'Сменить тему')} className="w-8 h-8 rounded-lg flex items-center justify-center nd-hover" style={{ color: 'var(--nd-ink-2)' }}>
            <ThemeIcon className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => s.setShowShortcuts(true)} title={t(s.lang, 'Горячие клавиши (Ctrl+/)')} className="w-8 h-8 rounded-lg flex items-center justify-center nd-hover" style={{ color: 'var(--nd-ink-2)' }}>
            <Keyboard className="w-3.5 h-3.5" />
          </button>
          {s.showTutorialButton && (
            <button onClick={s.startTutorial} title={t(s.lang, 'Обучение')} className="w-8 h-8 rounded-lg flex items-center justify-center nd-hover" style={{ color: 'var(--nd-ink-2)' }}>
              <GraduationCap className="w-3.5 h-3.5" />
            </button>
          )}
          <button data-tutorial="settings" onClick={() => s.setShowSettings(true)} title={t(s.lang, 'Настройки')} className="w-8 h-8 rounded-lg flex items-center justify-center nd-hover" style={{ color: 'var(--nd-ink-2)' }}>
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>

      {s.dialogs}
    </div>
  );
}
