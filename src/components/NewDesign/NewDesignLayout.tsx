import { Suspense, lazy, useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useStore } from '../../store/useStore';
import {
  Save, Download, Search, PanelLeft, PanelRight, Sparkles, Maximize2, Timer,
  FolderPlus, FilePlus, Settings2, StickyNote, ArrowLeft, ArrowRight,
  Headphones, Target, CheckCircle2, AlignVerticalJustifyCenter, Clock, FileText,
  Calendar, X, ChevronRight, Command,
} from 'lucide-react';
import { useIsMobile } from '../../utils/useIsMobile';
import { MobileTopBar, MobileBottomNav, MobileMoreSheet, MobileDrawer, MobileSheet, MobileFAB } from '../MobileChrome';
import { NewDesignNavRail } from './NewDesignNavRail';
import { Binder } from '../Binder';
import { Editor } from '../Editor';
import { Inspector } from '../Inspector';
import { isAiConfigured } from '../../utils/ai';
import {
  flattenDocuments, projectWordCount, nodeOwnWordCount,
  displayTitleStr, safeDocType, safeStatus, markDefaultTitle, uid,
} from '../../utils/nodes';
import { AmbientSoundControls, useAmbientState } from '../AmbientSoundPopover';
import { prefetchAllViews, switchViewSmooth } from '../../utils/prefetchViews';
import { t, formatNumber } from '../../i18n';
import type { FocusSession, Node } from '../../types';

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

function isToday(iso: string): boolean {
  const d = new Date(iso);
  const n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
}

export function NewDesignLayout() {
  const focusMode = useStore((s) => s.focusMode);
  const toggleFocusMode = useStore((s) => s.toggleFocusMode);
  const saveProject = useStore((s) => s.saveProject);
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
  const binderVisible = useStore((s) => s.sidebarVisible);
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
  const [railExpanded, setRailExpanded] = useState(() => {
    try { return localStorage.getItem('ketharune.ndRailExpanded') === '1'; } catch { return false; }
  });
  const [showSearch, setShowSearch] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [exportNode, setExportNode] = useState<Node | null | undefined>(null);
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

  const toggleRailExpanded = useCallback(() => {
    setRailExpanded((prev) => {
      const next = !prev;
      try { localStorage.setItem('ketharune.ndRailExpanded', next ? '1' : '0'); } catch {}
      return next;
    });
  }, []);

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

  const canGoBack = navHistoryIndex > 0;
  const canGoForward = navHistoryIndex >= 0 && navHistoryIndex < navHistory.length - 1;
  const aiReady = isAiConfigured({ aiBaseUrl, aiApiKey, aiModel });

  const docCount = useMemo(() => {
    void binderStructureVersion;
    void projectId;
    const b = useStore.getState().currentProject?.binder;
    return b ? flattenDocuments(b).length : 0;
  }, [binderStructureVersion, projectId]);

  const openGoalPopover = () => {
    setDraftWordGoal(projectWordGoal);
    setDraftDailyGoal(projectDailyGoal);
    setGoalOpen((v) => !v);
  };

  const applyGoals = () => {
    updateProject({
      wordGoal: Math.max(0, Math.round(draftWordGoal)),
      dailyGoal: Math.max(0, Math.round(draftDailyGoal)),
    });
    setGoalOpen(false);
  };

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

  if (focusMode) {
    return <div className="focus-mode"><Editor /></div>;
  }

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

  if (isMobile) {
    return (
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
  }

  const ndBinderPane = binderVisible && projectId ? (
    <div
      className="sidebar-panel nd-surface border rounded-2xl flex-shrink-0 flex flex-col relative overflow-hidden"
      style={{ width: sbWidth }}
    >
      <div className="flex-1 min-h-0 overflow-hidden">
        <Binder onExportNode={(n) => { setExportNode(n); setShowExport(true); }} />
      </div>
      <div className={`pane-resizer ${sidebarPosition === 'right' ? '-left-0.5' : '-right-0.5'}`} onMouseDown={startSidebarResize} />
    </div>
  ) : null;

  const ndInspectorPane = view === 'editor' && inspectorVisible ? (
    <div
      className="nd-surface border rounded-2xl flex-shrink-0 flex flex-col relative overflow-hidden"
      style={{ width: inspWidth }}
    >
      <div className={`pane-resizer ${sidebarPosition === 'right' ? '-right-0.5' : '-left-0.5'}`} onMouseDown={startInspectorResize} />
      <div className="flex-1 min-h-0 overflow-hidden">
        <Inspector />
      </div>
    </div>
  ) : null;

  return (
    <div className={`h-full flex nd-chrome ${density === 'compact' ? 'text-[13px]' : density === 'spacious' ? 'text-[15px]' : ''}`}>
      {/* Full-Height Left Architectural Rail (Primary Navigation + App Utilities) */}
      <NewDesignNavRail
        expanded={railExpanded}
        onToggleExpand={toggleRailExpanded}
        onOpenSettings={() => setShowSettings(true)}
        onOpenShortcuts={() => setShowShortcuts(true)}
      />

      {/* Right Workspace Column (Airy Top Bar + Floating Rounded Sheets) */}
      <div className="flex-1 min-w-0 flex flex-col p-2 pl-0 gap-2 overflow-hidden">
        {/* Airy Editorial Top Strip */}
        <header className="h-9 flex items-center justify-between gap-3 px-1 flex-shrink-0 no-select">
          {/* Left: Binder Toggle, History & Clean Breadcrumb */}
          <div data-tutorial="quick-controls" className="flex items-center gap-1.5 min-w-0 flex-1">
            <button
              onClick={toggleSidebar}
              className={`h-8 px-2 rounded-lg flex items-center gap-1.5 text-xs transition-colors ${
                binderVisible
                  ? 'bg-accent/12 text-accent dark:bg-dark-accent/15 dark:text-dark-accent font-medium'
                  : 'nd-hover'
              }`}
              style={binderVisible ? undefined : { color: 'var(--nd-ink-2)' }}
              title={binderVisible ? t(lang, 'Скрыть левую панель') : t(lang, 'Показать левую панель')}
            >
              <PanelLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center rounded-lg border nd-border p-0.5 shrink-0" style={{ backgroundColor: 'var(--nd-surface)' }}>
              <button
                onClick={goBackNode}
                disabled={!canGoBack}
                className="p-1 rounded-md nd-hover disabled:opacity-30 transition-colors"
                style={{ color: 'var(--nd-ink-2)' }}
                title={t(lang, 'Назад по истории (Alt+←)')}
              >
                <ArrowLeft className="w-3 h-3" />
              </button>
              <button
                onClick={goForwardNode}
                disabled={!canGoForward}
                className="p-1 rounded-md nd-hover disabled:opacity-30 transition-colors"
                style={{ color: 'var(--nd-ink-2)' }}
                title={t(lang, 'Вперёд по истории (Alt+→)')}
              >
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            <div className="flex items-center gap-1 min-w-0 overflow-hidden pl-1">
              {showBreadcrumbs && (
                <>
                  <button
                    onClick={() => setShowProjectSettings(true)}
                    data-i18n-ignore
                    className="text-xs font-medium truncate hover:text-accent dark:hover:text-dark-accent transition-colors max-w-[160px]"
                    style={{ color: 'var(--nd-ink-2)' }}
                    title={t(lang, 'Настройки проекта')}
                  >
                    {projectTitle || t(lang, 'Без названия')}
                  </button>
                  {currentNodeId && (
                    <>
                      <ChevronRight className="w-3 h-3 opacity-40 shrink-0" />
                      <button
                        onClick={() => setView('editor')}
                        data-i18n-ignore
                        className="text-xs font-semibold truncate hover:text-accent dark:hover:text-dark-accent transition-colors max-w-[200px]"
                        title={displayTitleStr(currentNodeTitle, lang)}
                      >
                        {displayTitleStr(currentNodeTitle, lang)}
                      </button>
                    </>
                  )}
                </>
              )}
              <button
                onClick={() => void saveProject()}
                title={t(lang, 'Сохранить (Ctrl+S)')}
                className={`ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium flex items-center gap-1 transition-colors shrink-0 ${
                  isDirty
                    ? 'bg-accent/15 text-accent dark:bg-dark-accent/20 dark:text-dark-accent'
                    : 'nd-hover'
                }`}
                style={isDirty ? undefined : { color: 'var(--nd-ink-3)' }}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isSaving ? 'bg-amber-400 animate-pulse' : isDirty ? 'bg-accent dark:bg-dark-accent' : 'bg-emerald-500/80'}`} />
                <span className="hidden xl:inline">
                  {isSaving ? t(lang, 'Сохранение...') : isDirty ? t(lang, 'Сохранить') : t(lang, 'Сохранено')}
                </span>
              </button>
            </div>
          </div>

          {/* Center: Signature Minimalist Command & Search Capsule */}
          <div className="flex items-center rounded-xl border nd-border px-1 h-8 w-full max-w-[240px] lg:max-w-[340px] transition-colors focus-within:border-accent" style={{ backgroundColor: 'var(--nd-sheet)' }}>
            <button
              data-tutorial="command-palette"
              onClick={() => setShowCommandPalette(true)}
              className="flex-1 flex items-center justify-between gap-2 px-2 h-full text-left min-w-0"
              title={t(lang, 'Палитра команд (Ctrl+K)')}
            >
              <span className="flex items-center gap-1.5 text-xs truncate" style={{ color: 'var(--nd-ink-3)' }}>
                <Command className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t(lang, 'Поиск и команды...')}</span>
              </span>
              <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded border nd-border shrink-0" style={{ color: 'var(--nd-ink-3)', backgroundColor: 'var(--nd-surface)' }}>
                Ctrl+K
              </kbd>
            </button>
            <div className="w-px h-4 mx-0.5" style={{ backgroundColor: 'var(--nd-border)' }} />
            <button
              data-tutorial="search"
              onClick={() => setShowSearch(true)}
              className="p-1.5 rounded-lg nd-hover transition-colors shrink-0"
              style={{ color: 'var(--nd-ink-2)' }}
              title={t(lang, 'Поиск (Ctrl+Shift+F)')}
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Right: Clean Purposeful Studio Actions */}
          <div className="flex items-center gap-1.5 flex-shrink-0">
            {/* Compact Create Pair */}
            {showQuickActions && (
              <div className="flex items-center rounded-lg border nd-border p-0.5" style={{ backgroundColor: 'var(--nd-sheet)' }}>
                <button
                  onClick={createDoc}
                  className="p-1.5 rounded-md text-accent dark:text-dark-accent hover:bg-accent/10 transition-colors"
                  title={t(lang, 'Новый документ')}
                >
                  <FilePlus className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={createFolder}
                  className="p-1.5 rounded-md nd-hover transition-colors"
                  style={{ color: 'var(--nd-ink-2)' }}
                  title={t(lang, 'Новая папка')}
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Studio Utilities */}
            <div className="flex items-center rounded-lg border nd-border p-0.5 gap-0.5" style={{ backgroundColor: 'var(--nd-sheet)' }}>
              {aiReady && view === 'editor' && hasDocContent && (
                <button
                  onClick={() => setView('ai')}
                  className="p-1.5 rounded-md text-accent dark:text-dark-accent hover:bg-accent/10 transition-colors"
                  title={t(lang, 'ИИ-соавтор')}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                data-tutorial="project-settings"
                onClick={() => setShowProjectSettings(true)}
                className="p-1.5 rounded-md nd-hover transition-colors"
                style={{ color: 'var(--nd-ink-2)' }}
                title={t(lang, 'Настройки проекта')}
              >
                <Settings2 className="w-3.5 h-3.5" />
              </button>
              <button
                data-tutorial="scratchpad"
                onClick={toggleScratchpad}
                className={`p-1.5 rounded-md transition-colors ${scratchpadOpen ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'nd-hover'}`}
                style={scratchpadOpen ? undefined : { color: 'var(--nd-ink-2)' }}
                title={t(lang, 'Быстрый блокнот (Ctrl+Shift+N)')}
              >
                <StickyNote className="w-3.5 h-3.5" />
              </button>
              <div ref={ambientRef} className="relative">
                <button
                  onClick={() => setAmbientOpen((v) => !v)}
                  className={`relative p-1.5 rounded-md transition-colors ${ambientActive || ambientOpen ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'nd-hover'}`}
                  style={ambientActive || ambientOpen ? undefined : { color: 'var(--nd-ink-2)' }}
                  title={t(lang, 'Атмосферные звуки')}
                >
                  <Headphones className="w-3.5 h-3.5" />
                  {ambientActive && <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                </button>
                {ambientOpen && (
                  <div className="keth-popover keth-player-shell absolute right-0 top-9 p-3.5 nd-sheet z-50">
                    <AmbientSoundControls compact onClose={() => setAmbientOpen(false)} />
                  </div>
                )}
              </div>
              <button
                data-tutorial="focus-timer"
                onClick={() => setShowFocusTimer((v) => !v)}
                className="p-1.5 rounded-md nd-hover transition-colors"
                style={{ color: 'var(--nd-ink-2)' }}
                title={t(lang, 'Фокус-таймер')}
              >
                <Timer className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => void saveProject()}
                className="p-1.5 rounded-md nd-hover transition-colors md:hidden"
                style={{ color: 'var(--nd-ink-2)' }}
                title={t(lang, 'Сохранить (Ctrl+S)')}
              >
                <Save className="w-3.5 h-3.5" />
              </button>
              <button
                data-tutorial="export"
                onClick={() => { setExportNode(null); setShowExport(true); }}
                className="p-1.5 rounded-md nd-hover transition-colors"
                style={{ color: 'var(--nd-ink-2)' }}
                title={t(lang, 'Экспорт')}
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={toggleFocusMode}
                className="p-1.5 rounded-md nd-hover transition-colors"
                style={{ color: 'var(--nd-ink-2)' }}
                title={t(lang, 'Режим фокусировки (F11)')}
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Inspector Toggle (Editor only) */}
            {view === 'editor' && (
              <button
                onClick={toggleInspector}
                className={`h-8 px-2 rounded-lg flex items-center justify-center transition-colors ${
                  inspectorVisible
                    ? 'bg-accent/12 text-accent dark:bg-dark-accent/15 dark:text-dark-accent'
                    : 'nd-hover'
                }`}
                style={inspectorVisible ? undefined : { color: 'var(--nd-ink-2)' }}
                title={inspectorVisible ? t(lang, 'Скрыть инспектор') : t(lang, 'Показать инспектор')}
              >
                <PanelRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </header>

        {/* Floating Rounded Workspace Sheets */}
        <div className="flex-1 flex min-h-0 gap-2 overflow-hidden">
          {sidebarPosition === 'left' ? ndBinderPane : ndInspectorPane}

          {/* Main Elevated Floating Workspace Sheet */}
          <div className="flex-1 min-w-0 flex flex-col rounded-2xl nd-sheet overflow-hidden relative">
            <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
              {renderView()}
            </div>

            {/* Ultra-Slim Minimalist Editorial Footer */}
            {showStatusBar && (
            <div
              ref={goalRef}
              data-tutorial="statusbar"
              className="relative h-7 border-t px-3.5 flex items-center justify-between gap-3 text-[11px] tabular-nums flex-shrink-0 no-select"
              style={{ borderColor: 'var(--nd-border)', backgroundColor: 'var(--nd-surface)', color: 'var(--nd-ink-2)' }}
            >
              <div className="flex items-center gap-3 min-w-0 overflow-hidden">
                <button
                  onClick={openGoalPopover}
                  title={t(lang, 'Настроить цели проекта')}
                  className="flex items-center gap-2 px-1.5 py-0.5 rounded-md nd-hover transition-colors shrink-0"
                >
                  <span className="font-medium" style={{ color: 'var(--nd-ink)' }}>
                    {formatNumber(lang, totalWords)}
                    {showWordGoalInBar && projectWordGoal > 0 ? ` / ${formatNumber(lang, projectWordGoal)}` : ''} {t(lang, 'слов')}
                  </span>
                  {sessionDelta > 0 && (
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium" title={t(lang, 'Написано за сессию')}>
                      +{formatNumber(lang, sessionDelta)}
                    </span>
                  )}
                  {showWordGoalInBar && projectWordGoal > 0 && (
                    <div className="w-16 h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--nd-border)' }}>
                      <div className="h-full bg-accent dark:bg-dark-accent transition-all duration-300" style={{ width: `${progress}%` }} />
                    </div>
                  )}
                </button>

                {showWordGoalInBar && projectDailyGoal > 0 && (
                  <button
                    onClick={openGoalPopover}
                    className={`hidden md:flex items-center gap-1 px-1.5 py-0.5 rounded-md nd-hover transition-colors shrink-0 ${
                      liveTodayWords >= projectDailyGoal ? 'text-emerald-600 dark:text-emerald-400 font-medium' : ''
                    }`}
                  >
                    {liveTodayWords >= projectDailyGoal ? <CheckCircle2 className="w-3 h-3" /> : <Target className="w-3 h-3" />}
                    <span>{formatNumber(lang, liveTodayWords)} / {formatNumber(lang, projectDailyGoal)}</span>
                  </button>
                )}

                {activeDocWords !== null && (
                  <div className="hidden lg:flex items-center gap-2.5 pl-2.5 border-l shrink-0" style={{ borderColor: 'var(--nd-border)', color: 'var(--nd-ink-3)' }}>
                    <span className="flex items-center gap-1" title={t(lang, 'Слов в текущем документе')}>
                      <FileText className="w-3 h-3" />
                      {formatNumber(lang, activeDocWords)} {t(lang, 'сл.')}
                    </span>
                    <span className="flex items-center gap-1" title={t(lang, 'Время чтения')}>
                      <Clock className="w-3 h-3" />
                      ~{activeDocMinutes} {t(lang, 'мин')}
                    </span>
                  </div>
                )}

                {editorSelection && editorSelection.chars > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-accent/12 text-accent dark:bg-dark-accent/15 dark:text-dark-accent font-medium shrink-0">
                    {t(lang, 'Выделено')}: {formatNumber(lang, editorSelection.words)} {t(lang, 'сл.')}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0" style={{ color: 'var(--nd-ink-3)' }}>
                <span className="hidden sm:inline">{docCount} {t(lang, 'док.')}</span>
                <button
                  onClick={toggleTypewriter}
                  title={t(lang, 'Режим печатной машинки')}
                  className={`p-1 rounded-md transition-colors ${
                    typewriter ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'nd-hover'
                  }`}
                >
                  <AlignVerticalJustifyCenter className="w-3 h-3" />
                </button>
              </div>

              {/* Goal Editor Popover */}
              {goalOpen && (
                <div className="absolute bottom-9 left-3 w-72 max-w-[calc(100vw-16px)] p-3.5 rounded-2xl nd-sheet shadow-2xl z-50 space-y-3" style={{ color: 'var(--nd-ink)' }}>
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
              )}
            </div>
            )}
          </div>

          {sidebarPosition === 'left' ? ndInspectorPane : ndBinderPane}
        </div>
      </div>

      {dialogs}
    </div>
  );
}
