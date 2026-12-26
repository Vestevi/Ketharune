import { Suspense, lazy, useState, useEffect, useCallback, useRef } from 'react';
import { useStore } from '../store/useStore';
import { MenuBar } from './MenuBar';
import { ViewBar } from './ViewBar';
import { Binder } from './Binder';
import { Editor } from './Editor';
import { Inspector } from './Inspector';
import { StatusBar } from './StatusBar';
import { useIsMobile } from '../utils/useIsMobile';
import { MobileTopBar, MobileBottomNav, MobileMoreSheet, MobileDrawer, MobileSheet, MobileFAB } from './MobileChrome';
import { safeDocType, safeStatus, markDefaultTitle, uid } from '../utils/nodes';
import { prefetchAllViews, switchViewSmooth } from '../utils/prefetchViews';
import { t } from '../i18n';
import type { Node } from '../types';

const SearchPanel = lazy(() => import('./SearchPanel').then((m) => ({ default: m.SearchPanel })));
const ExportDialog = lazy(() => import('./ExportDialog').then((m) => ({ default: m.ExportDialog })));
const CommandPalette = lazy(() => import('./CommandPalette').then((m) => ({ default: m.CommandPalette })));
const ProjectSettingsDialog = lazy(() => import('./ProjectSettingsDialog').then((m) => ({ default: m.ProjectSettingsDialog })));
const FocusTimer = lazy(() => import('./FocusTimer').then((m) => ({ default: m.FocusTimer })));
const ScratchpadModal = lazy(() => import('./ScratchpadModal').then((m) => ({ default: m.ScratchpadModal })));
const ShortcutsModal = lazy(() => import('./ShortcutsModal').then((m) => ({ default: m.ShortcutsModal })));

const CorkboardView = lazy(() => import('./views/CorkboardView').then((m) => ({ default: m.CorkboardView })));
const OutlineView = lazy(() => import('./views/OutlineView').then((m) => ({ default: m.OutlineView })));
const TimelineView = lazy(() => import('./views/TimelineView').then((m) => ({ default: m.TimelineView })));
const ResearchView = lazy(() => import('./views/ResearchView').then((m) => ({ default: m.ResearchView })));
const MindMapView = lazy(() => import('./views/MindMapView').then((m) => ({ default: m.MindMapView })));
const AnalyticsView = lazy(() => import('./views/AnalyticsView').then((m) => ({ default: m.AnalyticsView })));
const AIView = lazy(() => import('./views/AIView').then((m) => ({ default: m.AIView })));
const GraphView = lazy(() => import('./views/GraphView').then((m) => ({ default: m.GraphView })));
const DatabaseView = lazy(() => import('./views/DatabaseView').then((m) => ({ default: m.DatabaseView })));
const AcademyView = lazy(() => import('./views/AcademyView').then((m) => ({ default: m.AcademyView })));

export function MainLayout() {
  const sidebarVisible = useStore((s) => s.sidebarVisible);
  const inspectorVisible = useStore((s) => s.inspectorVisible);
  const focusMode = useStore((s) => s.focusMode);
  const saveProject = useStore((s) => s.saveProject);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const autosave = useStore((s) => s.autosave);
  const autosaveSeconds = useStore((s) => s.autosaveSeconds);
  const projectId = useStore((s) => s.currentProject?.id ?? null);
  const projectTitle = useStore((s) => s.currentProject?.title ?? '');
  const currentNodeId = useStore((s) => s.currentNode?.id ?? null);
  const currentNodeKind = useStore((s) => s.currentNode?.kind ?? null);
  const sidebarWidth = useStore((s) => s.sidebarWidth);
  const inspectorWidth = useStore((s) => s.inspectorWidth);
  const sidebarPosition = useStore((s) => s.sidebarPosition);
  const showStatusBar = useStore((s) => s.showStatusBar);
  const updateSettings = useStore((s) => s.updateSettings);
  const density = useStore((s) => s.density);
  const addChild = useStore((s) => s.addChild);
  const selectNode = useStore((s) => s.selectNode);
  const defaultDocType = useStore((s) => s.defaultDocType);
  const defaultStatus = useStore((s) => s.defaultStatus);
  const lang = useStore((s) => s.language);
  const isMobile = useIsMobile();
  const [showSearch, setShowSearch] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [exportNode, setExportNode] = useState<Node | null>(null);
  const openSettings = useStore((s) => s.openSettings);
  const closeSettings = useStore((s) => s.closeSettings);
  const setShowSettings = useCallback((v: boolean) => { if (v) openSettings(); else closeSettings(); }, [openSettings, closeSettings]);
  const [showProjectSettings, setShowProjectSettings] = useState(false);
  const [showFocusTimer, setShowFocusTimer] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [commandPaletteMode, setCommandPaletteMode] = useState<'commands' | 'files'>('commands');
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [more, setMore] = useState(false);
  const [sbWidth, setSbWidth] = useState(sidebarWidth);
  const [inspWidth, setInspWidth] = useState(inspectorWidth);
  const sbWidthRef = useRef(sidebarWidth);
  const inspWidthRef = useRef(inspectorWidth);

  useEffect(() => {
    setSbWidth(sidebarWidth);
    sbWidthRef.current = sidebarWidth;
  }, [sidebarWidth]);

  useEffect(() => {
    setInspWidth(inspectorWidth);
    inspWidthRef.current = inspectorWidth;
  }, [inspectorWidth]);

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

  useEffect(() => {
    setDrawer(false);
  }, [currentNodeId]);

  useEffect(() => {
    if (projectId) prefetchAllViews();
  }, [projectId]);

  const createDoc = useCallback(() => {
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
    setDrawer(false);
    setView('editor');
  }, [currentNodeId, currentNodeKind, defaultDocType, defaultStatus, addChild, selectNode, setView]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.code === 'KeyK') {
        e.preventDefault();
        setCommandPaletteMode('commands');
        setShowCommandPalette((v) => !v);
      }
      if (mod && !e.shiftKey && e.code === 'KeyO') {
        e.preventDefault();
        setCommandPaletteMode('files');
        setShowCommandPalette(true);
      }
      if (mod && e.code === 'KeyS') {
        e.preventDefault();
        saveProject();
      }
      if (mod && e.shiftKey && e.code === 'KeyF') {
        e.preventDefault();
        setShowSearch(true);
      }
      if (mod && e.shiftKey && e.code === 'KeyN') {
        e.preventDefault();
        useStore.getState().toggleScratchpad();
      }
      if (mod && e.code === 'Slash') {
        e.preventDefault();
        setShowShortcuts((v) => !v);
      }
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
        setShowSearch(false);
        setShowExport(false);
        setShowSettings(false);
        setShowProjectSettings(false);
        setShowFocusTimer(false);
        setShowCommandPalette(false);
        setShowShortcuts(false);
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
      if (useStore.getState().isDirty) {
        saveProject();
      }
    }, ms);
    return () => clearInterval(id);
  }, [autosave, autosaveSeconds, projectId, saveProject]);

  if (focusMode) {
    return (
      <div className="focus-mode">
        <Editor />
      </div>
    );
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
      <div className="mobile-root h-full flex flex-col bg-paper dark:bg-dark-bg">
        <MobileTopBar
          title={projectTitle}
          onMenu={() => setDrawer(true)}
          onSearch={() => setShowSearch(true)}
          onSettings={() => setShowSettings(true)}
          onInspector={() => setSheet(true)}
          canInspector={view === 'editor'}
          onNewDoc={createDoc}
        />
        <div className="flex-1 min-h-0 overflow-hidden">{renderView()}</div>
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
            onCommand={() => { setCommandPaletteMode('commands'); setShowCommandPalette(true); }}
          />
        )}
        <MobileFAB onClick={createDoc} />
        {dialogs}
      </div>
    );
  }

  const binderPane = sidebarVisible ? (
    <div
      className={`sidebar-panel relative ${sidebarPosition === 'right' ? 'border-l' : 'border-r'} border-border-light dark:border-dark-border bg-paper-surface/70 dark:bg-dark-surface/70 flex-shrink-0`}
      style={{ width: sbWidth }}
    >
      <Binder onExportNode={(n) => { setExportNode(n); setShowExport(true); }} />
      <div className={`pane-resizer ${sidebarPosition === 'right' ? '-left-0.5' : '-right-0.5'}`} onMouseDown={startSidebarResize} />
    </div>
  ) : null;

  const inspectorPane = inspectorVisible && view === 'editor' ? (
    <div
      className={`relative ${sidebarPosition === 'right' ? 'border-r' : 'border-l'} border-border-light dark:border-dark-border bg-paper-surface/70 dark:bg-dark-surface/70 flex-shrink-0`}
      style={{ width: inspWidth }}
    >
      <div className={`pane-resizer ${sidebarPosition === 'right' ? '-right-0.5' : '-left-0.5'}`} onMouseDown={startInspectorResize} />
      <Inspector />
    </div>
  ) : null;

  return (
    <div className={`h-full flex flex-col bg-paper dark:bg-dark-bg ${density === 'compact' ? 'text-[13px]' : density === 'spacious' ? 'text-[15px]' : ''}`}>
      <MenuBar
        onOpenSearch={() => setShowSearch(true)}
        onOpenExport={() => { setExportNode(null); setShowExport(true); }}
        onOpenSettings={() => setShowSettings(true)}
        onOpenCommandPalette={() => { setCommandPaletteMode('commands'); setShowCommandPalette(true); }}
        onOpenProjectSettings={() => setShowProjectSettings(true)}
        onToggleFocusTimer={() => setShowFocusTimer((v) => !v)}
        onOpenShortcuts={() => setShowShortcuts(true)}
      />
      <ViewBar />

      <div className="flex-1 flex overflow-hidden">
        {sidebarPosition === 'left' ? binderPane : inspectorPane}
        <div className="flex-1 min-w-0">{renderView()}</div>
        {sidebarPosition === 'left' ? inspectorPane : binderPane}
      </div>

      {showStatusBar && <StatusBar />}
      {dialogs}
    </div>
  );
}