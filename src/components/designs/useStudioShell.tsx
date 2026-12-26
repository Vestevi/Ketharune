import { Suspense, lazy, useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { invoke } from '@tauri-apps/api/core';
import {
  PenLine, LayoutGrid, ListTree, GitBranch, Library, Network, Share2,
  BarChart3, Brain, Database, GraduationCap, Target, Calendar, X,
} from 'lucide-react';
import { useStore } from '../../store/useStore';
import { useIsMobile } from '../../utils/useIsMobile';
import { MobileTopBar, MobileBottomNav, MobileMoreSheet, MobileDrawer, MobileSheet, MobileFAB } from '../MobileChrome';
import { Binder } from '../Binder';
import { Editor } from '../Editor';
import { Inspector } from '../Inspector';
import { isAiConfigured } from '../../utils/ai';
import {
  flattenDocuments, projectWordCount, nodeOwnWordCount,
  safeDocType, safeStatus, markDefaultTitle, uid,
} from '../../utils/nodes';
import { useAmbientState } from '../AmbientSoundPopover';
import { prefetchAllViews, switchViewSmooth } from '../../utils/prefetchViews';
import { t } from '../../i18n';
import type { FocusSession, Node, ViewMode } from '../../types';

const SearchPanel = lazy(() => import('../SearchPanel').then((m) => ({ default: m.SearchPanel })));
const ExportDialog = lazy(() => import('../ExportDialog').then((m) => ({ default: m.ExportDialog })));
const ProjectSettingsDialog = lazy(() => import('../ProjectSettingsDialog').then((m) => ({ default: m.ProjectSettingsDialog })));
const FocusTimer = lazy(() => import('../FocusTimer').then((m) => ({ default: m.FocusTimer })));
const CommandPalette = lazy(() => import('../CommandPalette').then((m) => ({ default: m.CommandPalette })));
const ScratchpadModal = lazy(() => import('../ScratchpadModal').then((m) => ({ default: m.ScratchpadModal })));
const ShortcutsModal = lazy(() => import('../ShortcutsModal').then((m) => ({ default: m.ShortcutsModal })));

const CorkboardView = lazy(() => import('../views/CorkboardView').then((m) => ({ default: m.CorkboardView })));
const OutlineView = lazy(() => import('../views/OutlineView').then((m) => ({ default: m.OutlineView })));
const TimelineView = lazy(() => import('../views/TimelineView').then((m) => ({ default: m.TimelineView })));
const ResearchView = lazy(() => import('../views/ResearchView').then((m) => ({ default: m.ResearchView })));
const MindMapView = lazy(() => import('../views/MindMapView').then((m) => ({ default: m.MindMapView })));
const AnalyticsView = lazy(() => import('../views/AnalyticsView').then((m) => ({ default: m.AnalyticsView })));
const AIView = lazy(() => import('../views/AIView').then((m) => ({ default: m.AIView })));
const GraphView = lazy(() => import('../views/GraphView').then((m) => ({ default: m.GraphView })));
const DatabaseView = lazy(() => import('../views/DatabaseView').then((m) => ({ default: m.DatabaseView })));
const AcademyView = lazy(() => import('../views/AcademyView').then((m) => ({ default: m.AcademyView })));

export const STUDIO_VIEWS: Array<{ id: ViewMode; label: string; icon: React.ElementType; group: number }> = [
  { id: 'editor', label: 'Письмо', icon: PenLine, group: 0 },
  { id: 'corkboard', label: 'Карточки', icon: LayoutGrid, group: 0 },
  { id: 'outline', label: 'Структура', icon: ListTree, group: 0 },
  { id: 'timeline', label: 'Таймлайн', icon: GitBranch, group: 0 },
  { id: 'research', label: 'Исследования', icon: Library, group: 1 },
  { id: 'mindmap', label: 'Интеллект-карта', icon: Network, group: 1 },
  { id: 'graph', label: 'Граф', icon: Share2, group: 1 },
  { id: 'analytics', label: 'Аналитика', icon: BarChart3, group: 2 },
  { id: 'ai', label: 'ИИ-соавтор', icon: Brain, group: 2 },
  { id: 'database', label: 'База данных', icon: Database, group: 2 },
  { id: 'academy', label: 'Академия', icon: GraduationCap, group: 2 },
];

function isToday(iso: string): boolean {
  const d = new Date(iso);
  const n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
}

export function useStudioShell() {
  const focusMode = useStore((s) => s.focusMode);
  const toggleFocusMode = useStore((s) => s.toggleFocusMode);
  const saveProject = useStore((s) => s.saveProject);
  const closeProject = useStore((s) => s.closeProject);
  const hideToMainMenu = useStore((s) => s.hideToMainMenu);
  const updateProject = useStore((s) => s.updateProject);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const autosave = useStore((s) => s.autosave);
  const autosaveSeconds = useStore((s) => s.autosaveSeconds);
  const projectId = useStore((s) => s.currentProject?.id ?? null);
  const projectTitle = useStore((s) => s.currentProject?.title ?? '');
  const projectWordGoal = useStore((s) => s.currentProject?.wordGoal ?? 0);
  const projectDailyGoal = useStore((s) => s.currentProject?.dailyGoal ?? 0);
  const binderStructureVersion = useStore((s) => s.binderStructureVersion);
  const isDirty = useStore((s) => s.isDirty);
  const isSaving = useStore((s) => s.isSaving);
  const currentNode = useStore((s) => s.currentNode);
  const currentNodeId = currentNode?.id ?? null;
  const currentNodeKind = currentNode?.kind ?? null;
  const currentNodeTitle = currentNode?.title ?? '';
  const hasDocContent = currentNode?.kind === 'document' && currentNode.content.length > 0;
  const addChild = useStore((s) => s.addChild);
  const selectNode = useStore((s) => s.selectNode);
  const defaultDocType = useStore((s) => s.defaultDocType);
  const defaultStatus = useStore((s) => s.defaultStatus);
  const aiBaseUrl = useStore((s) => s.aiBaseUrl);
  const aiApiKey = useStore((s) => s.aiApiKey);
  const aiModel = useStore((s) => s.aiModel);
  const lang = useStore((s) => s.language);
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const showTutorialButton = useStore((s) => s.showTutorialButton);
  const showAcademyInProject = useStore((s) => s.showAcademyInProject);
  const visibleViews = useMemo(
    () => (showAcademyInProject ? STUDIO_VIEWS : STUDIO_VIEWS.filter((v) => v.id !== 'academy')),
    [showAcademyInProject],
  );
  const startTutorial = useStore((s) => s.startTutorial);
  const sidebarVisible = useStore((s) => s.sidebarVisible);
  const inspectorVisible = useStore((s) => s.inspectorVisible);
  const toggleSidebar = useStore((s) => s.toggleSidebar);
  const toggleInspector = useStore((s) => s.toggleInspector);
  const sidebarWidth = useStore((s) => s.sidebarWidth);
  const inspectorWidth = useStore((s) => s.inspectorWidth);
  const sidebarPosition = useStore((s) => s.sidebarPosition);
  const showStatusBar = useStore((s) => s.showStatusBar);
  const showBreadcrumbs = useStore((s) => s.showBreadcrumbs);
  const showQuickActions = useStore((s) => s.showQuickActions);
  const showWordGoalInBar = useStore((s) => s.showWordGoalInBar);
  const showViewLabels = useStore((s) => s.showViewLabels);
  const density = useStore((s) => s.density);
  const updateSettings = useStore((s) => s.updateSettings);
  const scratchpadOpen = useStore((s) => s.scratchpadOpen);
  const toggleScratchpad = useStore((s) => s.toggleScratchpad);
  const typewriter = useStore((s) => s.typewriter);
  const toggleTypewriter = useStore((s) => s.toggleTypewriter);
  const navHistory = useStore((s) => s.navHistory);
  const navHistoryIndex = useStore((s) => s.navHistoryIndex);
  const goBackNode = useStore((s) => s.goBackNode);
  const goForwardNode = useStore((s) => s.goForwardNode);
  const editorSelection = useStore((s) => s.editorSelection);
  const sessionStartWords = useStore((s) => s.sessionStartWords);
  const focusSessionVersion = useStore((s) => s.focusSessionVersion);
  const currentProjectBinder = useStore((s) => s.currentProject?.binder);

  const isMobile = useIsMobile();
  const [showSearch, setShowSearch] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [exportNode, setExportNode] = useState<Node | null | undefined>(null);
  const showSettings = useStore((s) => s.settingsOpen);
  const openSettings = useStore((s) => s.openSettings);
  const closeSettings = useStore((s) => s.closeSettings);
  const setShowSettings = useCallback((v: boolean) => { if (v) openSettings(); else closeSettings(); }, [openSettings, closeSettings]);
  const [showProjectSettings, setShowProjectSettings] = useState(false);
  const [showFocusTimer, setShowFocusTimer] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [commandPaletteMode, setCommandPaletteMode] = useState<'commands' | 'files'>('commands');
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [ambientOpen, setAmbientOpen] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const [todayWords, setTodayWords] = useState(0);
  const [draftWordGoal, setDraftWordGoal] = useState(0);
  const [draftDailyGoal, setDraftDailyGoal] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [more, setMore] = useState(false);

  const ambientRef = useRef<HTMLDivElement>(null);
  const goalRef = useRef<HTMLDivElement>(null);
  const ambient = useAmbientState();
  const ambientActive = !ambient.muted && (Object.values(ambient.volumes).some((v) => v > 0.01) || ambient.typewriterClicks);

  const [sbWidth, setSbWidth] = useState(sidebarWidth);
  const [inspWidth, setInspWidth] = useState(inspectorWidth);
  const sbWidthRef = useRef(sidebarWidth);
  const inspWidthRef = useRef(inspectorWidth);

  useEffect(() => { setDrawer(false); }, [currentNodeId]);
  useEffect(() => { setSbWidth(sidebarWidth); sbWidthRef.current = sidebarWidth; }, [sidebarWidth]);
  useEffect(() => { setInspWidth(inspectorWidth); inspWidthRef.current = inspectorWidth; }, [inspectorWidth]);
  useEffect(() => { if (projectId) prefetchAllViews(); }, [projectId]);

  useEffect(() => {
    if (!projectId) { setTodayWords(0); return; }
    let cancelled = false;
    invoke<FocusSession[]>('load_focus_sessions', { projectId })
      .then((list) => {
        if (!cancelled) {
          setTodayWords(
            list
              .filter((s) => isToday(s.started))
              .reduce((sum, s) => sum + Math.max(0, s.wordsEnd - s.wordsStart), 0),
          );
        }
      })
      .catch(() => { if (!cancelled) setTodayWords(0); });
    return () => { cancelled = true; };
  }, [projectId, focusSessionVersion]);

  useEffect(() => {
    if (!ambientOpen && !goalOpen) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as globalThis.Node;
      if (ambientOpen && ambientRef.current && !ambientRef.current.contains(target)) setAmbientOpen(false);
      if (goalOpen && goalRef.current && !goalRef.current.contains(target)) setGoalOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAmbientOpen(false);
        setGoalOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [ambientOpen, goalOpen]);

  const totalWords = useMemo(
    () => (currentProjectBinder ? projectWordCount(currentProjectBinder) : 0),
    [currentProjectBinder],
  );
  const activeDocWords = useMemo(
    () => (currentNode && currentNode.kind === 'document' ? nodeOwnWordCount(currentNode) : null),
    [currentNode],
  );
  const activeDocMinutes = activeDocWords !== null ? Math.max(1, Math.round(activeDocWords / 200)) : 0;
  const sessionDelta = projectId ? Math.max(0, totalWords - sessionStartWords) : 0;
  const liveTodayWords = todayWords + sessionDelta;
  const progress = projectWordGoal > 0 ? Math.min(100, (totalWords / projectWordGoal) * 100) : 0;

  const projectedFinish = useMemo(() => {
    if (!projectId || projectWordGoal <= totalWords || projectDailyGoal <= 0) return null;
    const remaining = projectWordGoal - totalWords;
    const days = Math.ceil(remaining / projectDailyGoal);
    const finishDate = new Date(Date.now() + days * 86_400_000);
    return {
      days,
      dateStr: finishDate.toLocaleDateString(lang === 'ru' ? 'ru-RU' : lang, { day: 'numeric', month: 'short', year: 'numeric' }),
    };
  }, [projectId, projectWordGoal, projectDailyGoal, totalWords, lang]);

  const docCount = useMemo(() => {
    void binderStructureVersion;
    void projectId;
    const b = useStore.getState().currentProject?.binder;
    return b ? flattenDocuments(b).length : 0;
  }, [binderStructureVersion, projectId]);

  const canGoBack = navHistoryIndex > 0;
  const canGoForward = navHistoryIndex >= 0 && navHistoryIndex < navHistory.length - 1;
  const aiReady = isAiConfigured({ aiBaseUrl, aiApiKey, aiModel });

  const openGoalPopover = useCallback(() => {
    setDraftWordGoal(projectWordGoal);
    setDraftDailyGoal(projectDailyGoal);
    setGoalOpen((v) => !v);
  }, [projectWordGoal, projectDailyGoal]);

  const applyGoals = useCallback(() => {
    updateProject({
      wordGoal: Math.max(0, Math.round(draftWordGoal)),
      dailyGoal: Math.max(0, Math.round(draftDailyGoal)),
    });
    setGoalOpen(false);
  }, [draftWordGoal, draftDailyGoal, updateProject]);

  const createDoc = useCallback(() => {
    const node: Node = {
      id: uid('doc'),
      title: markDefaultTitle('Новый документ'),
      kind: 'document',
      docType: safeDocType(defaultDocType),
      content: '', synopsis: '', notes: '',
      status: safeStatus(defaultStatus), label: 'none',
      include: true, wordTarget: 0,
      tags: [], comments: [], snapshots: [], children: [], origin: '',
    };
    const parent = currentNodeKind === 'folder' ? currentNodeId : null;
    addChild(parent, node);
    selectNode(node);
    setDrawer(false);
    setView('editor');
  }, [currentNodeId, currentNodeKind, defaultDocType, defaultStatus, addChild, selectNode, setView]);

  const createFolder = useCallback(() => {
    const node: Node = {
      id: uid('folder'),
      title: markDefaultTitle('Новая папка'),
      kind: 'folder',
      docType: 'prose',
      content: '', synopsis: '', notes: '',
      status: 'idea', label: 'none',
      include: true, wordTarget: 0,
      tags: [], comments: [], snapshots: [], children: [], origin: '',
    };
    const parent = currentNodeKind === 'folder' ? currentNodeId : null;
    addChild(parent, node);
    selectNode(node);
  }, [currentNodeId, currentNodeKind, addChild, selectNode]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.code === 'KeyK') { e.preventDefault(); setCommandPaletteMode('commands'); setShowCommandPalette((v) => !v); }
      if (mod && !e.shiftKey && e.code === 'KeyO') { e.preventDefault(); setCommandPaletteMode('files'); setShowCommandPalette(true); }
      if (mod && e.code === 'KeyS') { e.preventDefault(); saveProject(); }
      if (mod && e.shiftKey && e.code === 'KeyF') { e.preventDefault(); setShowSearch(true); }
      if (mod && e.shiftKey && e.code === 'KeyN') { e.preventDefault(); useStore.getState().toggleScratchpad(); }
      if (mod && e.code === 'Slash') { e.preventDefault(); setShowShortcuts((v) => !v); }
      if (e.altKey && !mod && !e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const st = useStore.getState();
        if (st.view !== 'academy') {
          e.preventDefault();
          if (e.key === 'ArrowLeft') st.goBackNode();
          else st.goForwardNode();
        }
      }
      if (e.key === 'F11') {
        e.preventDefault();
        useStore.getState().toggleFocusMode();
        return;
      }
      if (e.key === 'Escape') {
        setShowSearch(false); setShowExport(false); setShowSettings(false);
        setShowProjectSettings(false); setShowFocusTimer(false); setShowCommandPalette(false);
        setShowShortcuts(false); setAmbientOpen(false); setGoalOpen(false);
        if (useStore.getState().scratchpadOpen) useStore.getState().toggleScratchpad();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [saveProject, setShowSettings]);

  useEffect(() => {
    if (!autosave || !projectId) return;
    const ms = Math.max(5, autosaveSeconds) * 1000;
    const id = setInterval(() => {
      if (useStore.getState().isDirty) saveProject();
    }, ms);
    return () => clearInterval(id);
  }, [autosave, autosaveSeconds, projectId, saveProject]);

  const startSidebarResize = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sbWidthRef.current;
    const dir = sidebarPosition === 'right' ? -1 : 1;
    const onMove = (ev: MouseEvent) => {
      const w = Math.min(460, Math.max(180, startW + (ev.clientX - startX) * dir));
      sbWidthRef.current = w;
      setSbWidth(w);
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      updateSettings({ sidebarWidth: sbWidthRef.current });
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, [sidebarPosition, updateSettings]);

  const startInspectorResize = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = inspWidthRef.current;
    const dir = sidebarPosition === 'right' ? 1 : -1;
    const onMove = (ev: MouseEvent) => {
      const w = Math.min(480, Math.max(240, startW + (ev.clientX - startX) * dir));
      inspWidthRef.current = w;
      setInspWidth(w);
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      updateSettings({ inspectorWidth: inspWidthRef.current });
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, [sidebarPosition, updateSettings]);

  const cycleTheme = useCallback(() => {
    setTheme(theme === 'light' ? 'dark' : theme === 'dark' ? 'sepia' : 'light');
  }, [theme, setTheme]);

  const viewFallback = (
    <div className="h-full flex items-center justify-center text-sm text-ink-tertiary dark:text-dark-text-tertiary">
      {t(lang, 'Загрузка...')}
    </div>
  );

  const renderView = () => (
    <div key={view} className="h-full min-h-0 keth-view-enter">
      {view === 'editor' ? (
        <Editor />
      ) : (
        <Suspense fallback={viewFallback}>
          {view === 'corkboard' && <CorkboardView />}
          {view === 'outline' && <OutlineView />}
          {view === 'timeline' && <TimelineView />}
          {view === 'research' && <ResearchView />}
          {view === 'mindmap' && <MindMapView />}
          {view === 'graph' && <GraphView />}
          {view === 'analytics' && <AnalyticsView />}
          {view === 'ai' && <AIView />}
          {view === 'database' && <DatabaseView />}
          {view === 'academy' && <AcademyView />}
        </Suspense>
      )}
    </div>
  );

  const dialogs = (
    <Suspense fallback={null}>
      {showSearch && <SearchPanel onClose={() => setShowSearch(false)} />}
      {showExport && <ExportDialog node={exportNode} onClose={() => { setShowExport(false); setExportNode(null); }} />}
      {showProjectSettings && <ProjectSettingsDialog onClose={() => setShowProjectSettings(false)} />}
      {showFocusTimer && <FocusTimer onClose={() => setShowFocusTimer(false)} />}
      {showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} />}
      <ScratchpadModal />
      {showCommandPalette && (
        <CommandPalette
          initialMode={commandPaletteMode}
          onClose={() => setShowCommandPalette(false)}
          onOpenSearch={() => { setShowCommandPalette(false); setShowSearch(true); }}
          onOpenExport={() => { setShowCommandPalette(false); setExportNode(null); setShowExport(true); }}
          onOpenSettings={() => { setShowCommandPalette(false); setShowSettings(true); }}
          onOpenShortcuts={() => { setShowCommandPalette(false); setShowShortcuts(true); }}
        />
      )}
    </Suspense>
  );

  const goalPopover = goalOpen ? (
    <div className="absolute bottom-10 left-3 w-72 max-w-[calc(100vw-16px)] p-3.5 rounded-2xl nd-sheet shadow-2xl z-50 space-y-3" style={{ color: 'var(--nd-ink)' }}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-semibold text-xs">
          <Target className="w-3.5 h-3.5 text-accent dark:text-dark-accent" />
          <span>{t(lang, 'Цели рукописи')}</span>
        </div>
        <button onClick={() => setGoalOpen(false)} className="p-0.5 rounded-md nd-hover">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="space-y-2 text-xs">
        <label className="block space-y-1">
          <span style={{ color: 'var(--nd-ink-2)' }}>{t(lang, 'Общая цель (слов)')}</span>
          <input type="number" min={0} step={500} value={draftWordGoal} onChange={(e) => setDraftWordGoal(Number(e.target.value))} className="input text-xs py-1.5" />
        </label>
        <label className="block space-y-1">
          <span style={{ color: 'var(--nd-ink-2)' }}>{t(lang, 'Дневная цель (слов)')}</span>
          <input type="number" min={0} step={100} value={draftDailyGoal} onChange={(e) => setDraftDailyGoal(Number(e.target.value))} className="input text-xs py-1.5" />
        </label>
      </div>
      {projectedFinish && (
        <div className="p-2 rounded-xl border nd-border flex items-center gap-2 text-[11px]" style={{ backgroundColor: 'var(--nd-surface)', color: 'var(--nd-ink-2)' }}>
          <Calendar className="w-3.5 h-3.5 text-accent dark:text-dark-accent shrink-0" />
          <span>
            {t(lang, 'Прогноз завершения')}: <strong style={{ color: 'var(--nd-ink)' }}>{projectedFinish.dateStr}</strong> (~{projectedFinish.days} {t(lang, 'дн.')})
          </span>
        </div>
      )}
      <div className="flex justify-end gap-2">
        <button onClick={() => setGoalOpen(false)} className="px-2.5 py-1 rounded-lg text-xs nd-hover">{t(lang, 'Отмена')}</button>
        <button onClick={applyGoals} className="btn-primary px-3 py-1 rounded-lg text-xs font-medium">{t(lang, 'Применить')}</button>
      </div>
    </div>
  ) : null;

  const mobileLayout = (
    <div className="mobile-root h-full flex flex-col nd-chrome">
      <MobileTopBar
        title={projectTitle}
        onMenu={() => setDrawer(true)}
        onSearch={() => setShowSearch(true)}
        onSettings={() => setShowSettings(true)}
        onInspector={() => setSheet(true)}
        canInspector={view === 'editor'}
        onNewDoc={createDoc}
      />
      <div className="flex-1 min-h-0 overflow-hidden p-1.5">
        <div className="h-full rounded-2xl nd-sheet overflow-hidden">{renderView()}</div>
      </div>
      <MobileBottomNav view={view} onChange={switchViewSmooth} onMore={() => setMore(true)} />
      {drawer && (
        <MobileDrawer title={t(lang, 'Проект')} onClose={() => setDrawer(false)}>
          <Binder onExportNode={(n) => { setExportNode(n); setShowExport(true); }} />
        </MobileDrawer>
      )}
      {sheet && (
        <MobileSheet title={t(lang, 'Свойства')} onClose={() => setSheet(false)}>
          <Inspector />
        </MobileSheet>
      )}
      {more && (
        <MobileMoreSheet
          onClose={() => setMore(false)}
          onView={switchViewSmooth}
          onSearch={() => setShowSearch(true)}
          onExport={() => { setExportNode(null); setShowExport(true); }}
          onSettings={() => setShowSettings(true)}
          onProjectSettings={() => setShowProjectSettings(true)}
          onFocusTimer={() => setShowFocusTimer(true)}
          onCommand={() => setShowCommandPalette(true)}
        />
      )}
      <MobileFAB onClick={createDoc} />
      {dialogs}
    </div>
  );

  const densityClass = density === 'compact' ? 'text-[13px]' : density === 'spacious' ? 'text-[15px]' : '';

  return {
    focusMode, toggleFocusMode, saveProject, closeProject, hideToMainMenu, view, setView,
    projectId, projectTitle, projectWordGoal, projectDailyGoal, isDirty, isSaving,
    currentNode, currentNodeId, currentNodeKind, currentNodeTitle, hasDocContent,
    lang, theme, cycleTheme, showTutorialButton, startTutorial,
    sidebarVisible, inspectorVisible, toggleSidebar, toggleInspector,
    sidebarPosition, showStatusBar, showBreadcrumbs, showQuickActions, showWordGoalInBar, showViewLabels,
    visibleViews,
    densityClass, scratchpadOpen, toggleScratchpad, typewriter, toggleTypewriter,
    canGoBack, canGoForward, goBackNode, goForwardNode, editorSelection, aiReady,
    totalWords, activeDocWords, activeDocMinutes, sessionDelta, liveTodayWords, progress, docCount,
    isMobile, sbWidth, inspWidth, startSidebarResize, startInspectorResize,
    showSearch, setShowSearch, showExport, setShowExport, setExportNode,
    showSettings, setShowSettings, showProjectSettings, setShowProjectSettings,
    showFocusTimer, setShowFocusTimer, showCommandPalette, setShowCommandPalette,
    showShortcuts, setShowShortcuts, ambientOpen, setAmbientOpen, ambientRef, ambientActive,
    goalRef, openGoalPopover, goalPopover,
    createDoc, createFolder, renderView, dialogs, mobileLayout,
  };
}
