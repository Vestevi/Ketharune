import { useCallback, useState, useEffect, useMemo, useRef } from 'react';
import {
  X, Command, FileText, Folder, Save, Download, Search, Settings, SunMoon,
  Maximize2, LayoutGrid, ListTree, GitBranch, Library, Network, BarChart3,
  Brain, LogOut, Database, StickyNote, Copy, GraduationCap, Palette, Keyboard,
  Columns, AlignVerticalJustifyCenter, CalendarPlus, Scissors, Wand2, Sparkles,
  FilePlus2, Layers, LayoutTemplate, ShieldCheck, Brush, MousePointer2,
} from 'lucide-react';
import { generateCreativeNames } from '../utils/customProperties';
import { smartTypograph } from '../utils/markdown';
import { showAlert, showPrompt } from '../utils/dialog';
import { useStore } from '../store/useStore';
import { flattenDocuments, displayTitle, uid, safeDocType, safeStatus } from '../utils/nodes';
import { BUILTIN_WORKSPACES, loadSavedWorkspaces, saveCustomWorkspaces, type WorkspaceSnapshot } from '../utils/workspaces';
import { BUILTIN_NOTE_TEMPLATES, loadCustomNoteTemplates, renderTemplateVariables } from '../utils/noteTemplates';
import { localeOf, t } from '../i18n';
import { designRegistry } from '../core/FeatureRegistry';
import { rustBridge, RustComputeBridge, type NativeQuickSwitchHit } from '../core/RustBridge';

interface CommandPaletteProps {
  onClose: () => void;
  onOpenSearch: () => void;
  onOpenExport: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts?: () => void;
  initialMode?: 'commands' | 'files';
}

interface CommandItem {
  id: string;
  label: string;
  icon: React.ElementType;
  action: () => void;
  keywords: string[];
}

export function CommandPalette({
  onClose,
  onOpenSearch,
  onOpenExport,
  onOpenSettings,
  onOpenShortcuts,
  initialMode = 'commands',
}: CommandPaletteProps) {
  const [mode, setMode] = useState<'commands' | 'files'>(initialMode);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  useEffect(() => { setMode(initialMode); setSelectedIndex(0); }, [initialMode]);
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);
  const lang = useStore((s) => s.language);
  const projectId = useStore((s) => s.currentProject?.id ?? null);
  const projectTitle = useStore((s) => s.currentProject?.title ?? '');
  const saveProject = useStore((s) => s.saveProject);
  const toggleFocusMode = useStore((s) => s.toggleFocusMode);
  const toggleSidebar = useStore((s) => s.toggleSidebar);
  const toggleInspector = useStore((s) => s.toggleInspector);
  const toggleTypewriter = useStore((s) => s.toggleTypewriter);
  const splitDocId = useStore((s) => s.splitDocId);
  const setSplitDocId = useStore((s) => s.setSplitDocId);
  const setTheme = useStore((s) => s.setTheme);
  const setView = useStore((s) => s.setView);
  const closeProject = useStore((s) => s.closeProject);
  const hideToMainMenu = useStore((s) => s.hideToMainMenu);
  const importMarkdownVault = useStore((s) => s.importMarkdownVault);
  const binder = useStore((s) => s.currentProject?.binder);
  const currentNode = useStore((s) => s.currentNode);
  const selectNode = useStore((s) => s.selectNode);
  const addChild = useStore((s) => s.addChild);
  const defaultDocType = useStore((s) => s.defaultDocType);
  const defaultStatus = useStore((s) => s.defaultStatus);
  const toggleScratchpad = useStore((s) => s.toggleScratchpad);
  const duplicateNode = useStore((s) => s.duplicateNode);
  const openOrCreateDailyNote = useStore((s) => s.openOrCreateDailyNote);
  const splitNodeAtOffset = useStore((s) => s.splitNodeAtOffset);
  const updateNode = useStore((s) => s.updateNode);
  const startTutorial = useStore((s) => s.startTutorial);
  const showAcademyInProject = useStore((s) => s.showAcademyInProject);
  const design = useStore((s) => s.design);
  const setDesign = useStore((s) => s.setDesign);
  const crystalGlass = useStore((s) => s.crystalGlass);
  const cursorGlow = useStore((s) => s.cursorGlow);
  const updateSettings = useStore((s) => s.updateSettings);
  const createArtboardInBinder = useStore((s) => s.createArtboardInBinder);

  const allDocs = useMemo(() => (binder ? flattenDocuments(binder) : []), [binder]);
  const docById = useMemo(() => {
    const map = new Map<string, (typeof allDocs)[number]>();
    for (let i = 0; i < allDocs.length; i++) map.set(allDocs[i].id, allDocs[i]);
    return map;
  }, [allDocs]);
  const [nativeDocHits, setNativeDocHits] = useState<NativeQuickSwitchHit[] | null>(null);

  // Keep the incremental hardware-CRC32C Rust Project Index warm & query it natively on keystrokes!
  useEffect(() => {
    if (!projectId || !rustBridge.isAvailable() || allDocs.length === 0) {
      setNativeDocHits(null);
      return;
    }
    let cancelled = false;
    const payload = RustComputeBridge.serializeDocsForIndex(allDocs);
    void rustBridge.syncProjectIndex(projectId, payload).then(() => {
      if (cancelled) return;
      return rustBridge.quickSwitchNative(projectId, query, mode === 'files' ? 24 : 8);
    }).then((res) => {
      if (!cancelled && res) setNativeDocHits(res.hits);
    });
    return () => { cancelled = true; };
  }, [projectId, allDocs, query, mode]);

  const [savedWorkspaces, setSavedWorkspaces] = useState<WorkspaceSnapshot[]>(() => loadSavedWorkspaces(projectId));
  const noteTemplates = useMemo(() => [...BUILTIN_NOTE_TEMPLATES, ...loadCustomNoteTemplates()], []);

  const applyWorkspace = useCallback((ws: WorkspaceSnapshot) => {
    const st = useStore.getState();
    st.setView(ws.view);
    if (st.sidebarVisible !== ws.sidebarVisible) st.toggleSidebar();
    if (st.inspectorVisible !== ws.inspectorVisible) st.toggleInspector();
    if (st.focusMode !== ws.focusMode) st.toggleFocusMode();
    if (ws.splitDocId !== undefined) st.setSplitDocId(ws.splitDocId);
    onClose();
  }, [onClose]);

  const saveCurrentWorkspace = useCallback(async () => {
    const name = await showPrompt(t(lang, 'Название рабочего пространства'), t(lang, 'Моё пространство'));
    if (!name || !name.trim()) return;
    const st = useStore.getState();
    const snap: WorkspaceSnapshot = {
      id: uid('ws'),
      name: name.trim().slice(0, 48),
      view: st.view,
      sidebarVisible: st.sidebarVisible,
      inspectorVisible: st.inspectorVisible,
      focusMode: st.focusMode,
      splitDocId: st.splitDocId,
      createdAt: Date.now(),
    };
    const next = [snap, ...savedWorkspaces.filter((w) => w.name.toLowerCase() !== snap.name.toLowerCase())];
    setSavedWorkspaces(next);
    saveCustomWorkspaces(projectId, next);
    onClose();
  }, [lang, savedWorkspaces, projectId, onClose]);

  const insertNoteTemplate = useCallback((tplBody: string, tplName: string) => {
    const title = currentNode ? displayTitle(currentNode, lang) : tplName;
    const rendered = renderTemplateVariables(tplBody, {
      title,
      project: projectTitle,
      locale: localeOf(lang),
    });
    if (currentNode && currentNode.kind === 'document') {
      const sep = currentNode.content.trim() ? '\n\n' : '';
      updateNode(currentNode.id, { content: `${currentNode.content}${sep}${rendered}` });
      setView('editor');
    } else {
      const created = {
        id: uid('doc'),
        title: tplName,
        kind: 'document' as const,
        docType: safeDocType(defaultDocType),
        fileExt: 'md',
        status: safeStatus(defaultStatus),
        label: 'none' as const,
        synopsis: '',
        notes: '',
        content: rendered,
        tags: [],
        comments: [],
        snapshots: [],
        children: [],
        wordTarget: 0,
        include: true,
        origin: 'template',
      };
      addChild(null, created);
      selectNode(created);
      setView('editor');
    }
    onClose();
  }, [currentNode, lang, projectTitle, updateNode, setView, defaultDocType, defaultStatus, addChild, selectNode, onClose]);

  const commands: CommandItem[] = useMemo(() => [
    {
      id: 'search',
      label: t(lang, 'Поиск в проекте'),
      icon: Search,
      action: () => { onClose(); onOpenSearch(); },
      keywords: ['search', 'find', 'поиск', 'найти'],
    },
    {
      id: 'save',
      label: t(lang, 'Сохранить проект'),
      icon: Save,
      action: () => { saveProject(); onClose(); },
      keywords: ['save', 'сохранить'],
    },
    {
      id: 'export',
      label: t(lang, 'Экспортировать проект'),
      icon: Download,
      action: () => { onClose(); onOpenExport(); },
      keywords: ['export', 'экспорт', 'download'],
    },
    {
      id: 'focus',
      label: t(lang, 'Режим фокусировки'),
      icon: Maximize2,
      action: () => { toggleFocusMode(); onClose(); },
      keywords: ['focus', 'фокус', 'zen'],
    },
    {
      id: 'sidebar',
      label: t(lang, 'Переключить боковую панель'),
      icon: Folder,
      action: () => { toggleSidebar(); onClose(); },
      keywords: ['sidebar', 'binder', 'боковая', 'панель'],
    },
    {
      id: 'inspector',
      label: t(lang, 'Переключить инспектор'),
      icon: FileText,
      action: () => { toggleInspector(); onClose(); },
      keywords: ['inspector', 'инспектор', 'properties', 'свойства'],
    },
    {
      id: 'theme-light',
      label: t(lang, 'Светлая тема'),
      icon: SunMoon,
      action: () => { setTheme('light'); onClose(); },
      keywords: ['theme', 'light', 'тема', 'светлая'],
    },
    {
      id: 'theme-dark',
      label: t(lang, 'Тёмная тема'),
      icon: SunMoon,
      action: () => { setTheme('dark'); onClose(); },
      keywords: ['theme', 'dark', 'тема', 'тёмная'],
    },
    {
      id: 'theme-sepia',
      label: t(lang, 'Сепия тема'),
      icon: SunMoon,
      action: () => { setTheme('sepia'); onClose(); },
      keywords: ['theme', 'sepia', 'тема', 'сепия'],
    },
    {
      id: 'settings',
      label: t(lang, 'Настройки'),
      icon: Settings,
      action: () => { onClose(); onOpenSettings(); },
      keywords: ['settings', 'preferences', 'настройки'],
    },
    { id: 'view-editor', label: t(lang, 'Редактор'), icon: FileText, action: () => { setView('editor'); onClose(); }, keywords: ['editor', 'редактор', 'писать'] },
    { id: 'view-corkboard', label: t(lang, 'Доска карточек'), icon: LayoutGrid, action: () => { setView('corkboard'); onClose(); }, keywords: ['corkboard', 'карточки', 'доска'] },
    { id: 'view-outline', label: t(lang, 'Структура и линии'), icon: ListTree, action: () => { setView('outline'); onClose(); }, keywords: ['outline', 'структура', 'план'] },
    { id: 'view-timeline', label: t(lang, 'Таймлайн'), icon: GitBranch, action: () => { setView('timeline'); onClose(); }, keywords: ['timeline', 'таймлайн', 'хронология'] },
    { id: 'view-research', label: t(lang, 'Исследования'), icon: Library, action: () => { setView('research'); onClose(); }, keywords: ['research', 'исследования', 'персонажи'] },
    { id: 'view-mindmap', label: t(lang, 'Интеллект-карта'), icon: Network, action: () => { setView('mindmap'); onClose(); }, keywords: ['mindmap', 'карта', 'ассоциации'] },
    { id: 'view-graph', label: t(lang, 'Граф фрагментов'), icon: Network, action: () => { setView('graph'); onClose(); }, keywords: ['graph', 'граф', 'связи'] },
    { id: 'view-analytics', label: t(lang, 'Аналитика текста'), icon: BarChart3, action: () => { setView('analytics'); onClose(); }, keywords: ['analytics', 'аналитика', 'анализ', 'стиль'] },
    { id: 'view-continuity', label: t(lang, 'Непрерывность и канон сюжета'), icon: ShieldCheck, action: () => { setView('analytics'); onClose(); }, keywords: ['continuity', 'canon', 'канон', 'непрерывность', 'противоречия', 'ошибки', 'персонажи'] },
    {
      id: 'create-artboard',
      label: t(lang, 'Новый графический холст'),
      icon: Brush,
      action: () => {
        const created = createArtboardInBinder(null, t(lang, 'Новый графический холст'));
        if (created) {
          selectNode(created);
          setView('editor');
        }
        onClose();
      },
      keywords: ['artboard', 'canvas', 'draw', 'paint', 'cover', 'map', 'холст', 'рисование', 'обложка', 'карта'],
    },
    { id: 'view-ai', label: t(lang, 'ИИ-соавтор'), icon: Brain, action: () => { setView('ai'); onClose(); }, keywords: ['ai', 'ии', 'нейросеть', 'соавтор', 'ollama', 'chat'] },
    { id: 'view-database', label: t(lang, 'База данных'), icon: Database, action: () => { setView('database'); onClose(); }, keywords: ['database', 'база', 'данных', 'таблица', 'baza'] },
    ...(showAcademyInProject ? [{ id: 'view-academy', label: t(lang, 'Академия письма'), icon: GraduationCap, action: () => { setView('academy'); onClose(); }, keywords: ['academy', 'writing', 'course', 'академия', 'курс', 'письмо', 'учиться'] }] : []),
    { id: 'scratchpad', label: t(lang, 'Быстрый блокнот'), icon: StickyNote, action: () => { toggleScratchpad(); onClose(); }, keywords: ['scratchpad', 'notes', 'блокнот', 'заметки'] },
    { id: 'daily-note', label: t(lang, 'Заметка дня (Daily Note)'), icon: CalendarPlus, action: () => { openOrCreateDailyNote(); onClose(); }, keywords: ['daily', 'journal', 'дневник', 'сегодня', 'заметка дня'] },
    ...(currentNode && currentNode.kind === 'document' && currentNode.mediaKind !== 'artboard' && !currentNode.assetPath ? [
      { id: 'split-cursor', label: t(lang, 'Разделить документ пополам'), icon: Scissors, action: () => { splitNodeAtOffset(currentNode.id, Math.floor(currentNode.content.length / 2)); onClose(); }, keywords: ['split', 'cut', 'разделить', 'разрезать'] },
      { id: 'smart-typo', label: t(lang, 'Умная типографика документа'), icon: Wand2, action: () => { updateNode(currentNode.id, { content: smartTypograph(currentNode.content, lang) }); onClose(); }, keywords: ['typography', 'quotes', 'типографика', 'кавычки', 'тире'] },
    ] : []),
    {
      id: 'name-gen',
      label: t(lang, 'Генератор имён и названий'),
      icon: Sparkles,
      action: () => {
        const list = [
          ...generateCreativeNames('slavic', 3),
          ...generateCreativeNames('fantasy', 3),
          ...generateCreativeNames('places', 3),
        ];
        void navigator.clipboard?.writeText(list.join('\n'));
        void showAlert(`${t(lang, 'Сгенерированные имена (скопированы):')}\n\n${list.join('\n')}`);
        onClose();
      },
      keywords: ['name', 'generator', 'имя', 'персонаж', 'генератор', 'название'],
    },
    {
      id: 'split-editor',
      label: splitDocId ? t(lang, 'Закрыть второй экран редактора') : t(lang, 'Разделить экран (второй документ)'),
      icon: Columns,
      action: () => {
        if (splitDocId) {
          setSplitDocId(null);
        } else {
          const other = allDocs.find((d) => d.id !== currentNode?.id) ?? allDocs[0];
          if (other) {
            setSplitDocId(other.id);
            setView('editor');
          }
        }
        onClose();
      },
      keywords: ['split', 'dual', 'разделить', 'экран', 'второй'],
    },
    { id: 'typewriter', label: t(lang, 'Режим печатной машинки'), icon: AlignVerticalJustifyCenter, action: () => { toggleTypewriter(); onClose(); }, keywords: ['typewriter', 'машинка', 'печатная', 'центр'] },
    ...(onOpenShortcuts ? [{ id: 'shortcuts', label: t(lang, 'Горячие клавиши'), icon: Keyboard, action: () => { onClose(); onOpenShortcuts(); }, keywords: ['shortcuts', 'hotkeys', 'keys', 'клавиши', 'горячие', 'справка'] }] : []),
    ...(currentNode ? [{ id: 'duplicate-doc', label: t(lang, 'Дублировать текущий документ'), icon: Copy, action: () => { duplicateNode(currentNode.id); onClose(); }, keywords: ['duplicate', 'copy', 'дублировать', 'копия'] }] : []),
    { id: 'design-toggle', label: t(lang, 'Переключить дизайн интерфейса'), icon: Palette, action: () => { setDesign(designRegistry.nextDesign(design)); onClose(); }, keywords: ['design', 'ui', 'layout', 'дизайн', 'интерфейс'] },
    {
      id: 'toggle-crystal-glass',
      label: crystalGlass ? t(lang, 'Выключить Crystal Glass') : t(lang, 'Включить Crystal Glass'),
      icon: Sparkles,
      action: () => { updateSettings({ crystalGlass: !crystalGlass }); onClose(); },
      keywords: ['crystal', 'glass', 'стекло', 'хрусталь', 'эффект'],
    },
    {
      id: 'toggle-cursor-glow',
      label: cursorGlow ? t(lang, 'Выключить подсветку вокруг курсора') : t(lang, 'Включить подсветку вокруг курсора'),
      icon: MousePointer2,
      action: () => { updateSettings({ cursorGlow: !cursorGlow }); onClose(); },
      keywords: ['cursor', 'glow', 'курсор', 'подсветка', 'свечение'],
    },
    ...designRegistry.listAll().map((d) => ({
      id: `design-${d.id}`,
      label: `${t(lang, 'Дизайн')}: ${t(lang, d.labelKey)}`,
      icon: Palette,
      action: () => { setDesign(d.id); onClose(); },
      keywords: ['design', 'ui', 'дизайн', ...d.keywords],
    })),
    { id: 'ws-save', label: t(lang, 'Сохранить текущее рабочее пространство...'), icon: Layers, action: () => { void saveCurrentWorkspace(); }, keywords: ['workspace', 'layout', 'save', 'рабочее пространство', 'макет'] },
    ...[...savedWorkspaces, ...BUILTIN_WORKSPACES].map((ws) => ({
      id: `ws-${ws.id}`,
      label: `${t(lang, 'Рабочее пространство')}: ${ws.builtin ? t(lang, ws.name) : ws.name}`,
      icon: Layers,
      action: () => applyWorkspace(ws),
      keywords: ['workspace', 'layout', 'пространство', ws.name.toLowerCase()],
    })),
    ...noteTemplates.map((tpl) => ({
      id: `ntpl-${tpl.id}`,
      label: `${t(lang, 'Вставить шаблон')}: ${tpl.builtin ? t(lang, tpl.name) : tpl.name}`,
      icon: LayoutTemplate,
      action: () => insertNoteTemplate(tpl.body, tpl.builtin ? t(lang, tpl.name) : tpl.name),
      keywords: ['template', 'snippet', 'шаблон', 'вставить', tpl.name.toLowerCase()],
    })),
    { id: 'tutorial', label: t(lang, 'Пройти обучение'), icon: GraduationCap, action: () => { startTutorial(); onClose(); }, keywords: ['tutorial', 'guide', 'обучение', 'гид'] },
    { id: 'import-markdown', label: t(lang, 'Импорт папки Markdown (.md)'), icon: Download, action: () => { onClose(); importMarkdownVault(); }, keywords: ['import', 'markdown', 'md', 'импорт', 'папка', 'заметки'] },
    { id: 'home-hide', label: t(lang, 'Перейти в главное меню (проект останется открытым)'), icon: LogOut, action: () => { hideToMainMenu(); onClose(); }, keywords: ['home', 'menu', 'главное', 'меню', 'скрыть'] },
    { id: 'exit', label: t(lang, 'Закрыть проект'), icon: X, action: () => { void closeProject(); onClose(); }, keywords: ['exit', 'close', 'закрыть', 'проект', 'выход'] },
  ], [lang, onClose, onOpenSearch, saveProject, onOpenExport, toggleFocusMode, toggleSidebar, toggleInspector, setTheme, onOpenSettings, setView, showAcademyInProject, createArtboardInBinder, selectNode, toggleScratchpad, openOrCreateDailyNote, splitNodeAtOffset, updateNode, splitDocId, setSplitDocId, allDocs, currentNode, toggleTypewriter, onOpenShortcuts, duplicateNode, design, setDesign, crystalGlass, cursorGlow, updateSettings, savedWorkspaces, noteTemplates, applyWorkspace, saveCurrentWorkspace, insertNoteTemplate, startTutorial, importMarkdownVault, closeProject, hideToMainMenu]);

  const filteredCommands = useMemo(() => {
    const q = query.trim().toLowerCase();
    const docMatches: CommandItem[] =
      nativeDocHits && (q.length > 0 || mode === 'files')
        ? nativeDocHits
            .map((h) => docById.get(h.docId))
            .filter((d): d is (typeof allDocs)[number] => Boolean(d))
            .slice(0, mode === 'files' ? 24 : 8)
            .map((d) => ({
              id: `doc-${d.id}`,
              label: displayTitle(d, lang),
              icon: FileText,
              action: () => { selectNode(d); setView('editor'); onClose(); },
              keywords: [],
            }))
        : allDocs
            .filter((d) => {
              if (!q) return mode === 'files';
              const title = displayTitle(d, lang).toLowerCase();
              return title.includes(q) || d.tags.some((tg) => tg.toLowerCase().includes(q));
            })
            .slice(0, mode === 'files' ? 24 : 8)
            .map((d) => ({
              id: `doc-${d.id}`,
              label: displayTitle(d, lang),
              icon: FileText,
              action: () => { selectNode(d); setView('editor'); onClose(); },
              keywords: [],
            }));

    const exactExists = q.length > 0 && allDocs.some((d) => displayTitle(d, lang).toLowerCase() === q);
    const createQuickItem: CommandItem[] =
      q.length > 0 && !exactExists
        ? [
            {
              id: 'quick-create-doc',
              label: t(lang, 'Создать заметку «{title}»', { title: query.trim() }),
              icon: FilePlus2,
              action: () => {
                const created = {
                  id: uid('doc'),
                  title: query.trim(),
                  kind: 'document' as const,
                  docType: safeDocType(defaultDocType),
                  fileExt: 'md',
                  status: safeStatus(defaultStatus),
                  label: 'none' as const,
                  synopsis: '',
                  notes: '',
                  content: '',
                  tags: [],
                  comments: [],
                  snapshots: [],
                  children: [],
                  wordTarget: 0,
                  include: true,
                  origin: 'quick-switcher',
                };
                addChild(null, created);
                selectNode(created);
                setView('editor');
                onClose();
              },
              keywords: [],
            },
          ]
        : [];

    if (mode === 'files') {
      return [...docMatches, ...createQuickItem];
    }
    if (!q) return commands;
    const cmdMatches = commands.filter(
      (cmd) => cmd.label.toLowerCase().includes(q) || cmd.keywords.some((kw) => kw.includes(q)),
    );
    return [...cmdMatches, ...docMatches, ...createQuickItem];
  }, [query, commands, allDocs, docById, nativeDocHits, lang, mode, selectNode, setView, onClose, addChild, defaultDocType, defaultStatus]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    itemRefs.current[selectedIndex]?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(i + 1, filteredCommands.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === 'Enter' && filteredCommands[selectedIndex]) {
        e.preventDefault();
        filteredCommands[selectedIndex].action();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedIndex, filteredCommands]);

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-start justify-center pt-20 z-50"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className={`keth-modal bg-paper dark:bg-dark-bg w-full max-w-2xl overflow-hidden ${design === 'cyber' ? 'font-mono' : ''}`}>
        {/* Header */}
        <div className="keth-modal-header p-4 border-b border-border-light dark:border-dark-border flex items-center gap-3">
          {design === 'cyber' ? (
            <span className="text-accent dark:text-dark-accent font-bold text-sm">&gt;_</span>
          ) : (
            <Command className="w-5 h-5 text-accent dark:text-dark-accent" />
          )}
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={mode === 'files' ? t(lang, 'Быстрый переход к заметке или создание новой...') : t(lang, 'Введите команду...')}
            className="flex-1 bg-transparent border-none outline-none text-lg"
            autoFocus
          />
          <div className="flex items-center rounded-lg border border-border-light dark:border-dark-border p-0.5 text-xs shrink-0">
            <button
              type="button"
              onClick={() => { setMode('commands'); setSelectedIndex(0); }}
              className={`px-2 py-0.5 rounded-md transition-colors ${mode === 'commands' ? 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-medium' : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'}`}
            >
              {t(lang, 'Команды')}
            </button>
            <button
              type="button"
              onClick={() => { setMode('files'); setSelectedIndex(0); }}
              className={`px-2 py-0.5 rounded-md transition-colors ${mode === 'files' ? 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-medium' : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'}`}
            >
              {t(lang, 'Заметки')}
            </button>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-paper-elevated dark:hover:bg-dark-elevated rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Commands */}
        <div className="max-h-96 overflow-y-auto custom-scrollbar">
          {filteredCommands.length === 0 ? (
            <div className="p-8 text-center text-ink-secondary dark:text-dark-text-secondary">
              <p>{t(lang, 'Команда не найдена')}</p>
            </div>
          ) : (
            <div className="p-2">
              {filteredCommands.map((cmd, index) => {
                const Icon = cmd.icon;
                return (
                  <div
                    key={cmd.id}
                    ref={(el) => { itemRefs.current[index] = el; }}
                    onClick={cmd.action}
                    className={`
                      p-3 rounded-lg cursor-pointer flex items-center gap-3 transition-colors
                      ${index === selectedIndex
                        ? 'bg-accent/10 dark:bg-dark-accent/10'
                        : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'
                      }
                    `}
                  >
                    <Icon className="w-5 h-5 text-accent dark:text-dark-accent" />
                    <span className="flex-1">{cmd.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-border-light dark:border-dark-border flex items-center justify-between text-xs text-ink-tertiary dark:text-dark-text-tertiary">
          <div className="flex items-center gap-4">
            <span>{t(lang, '↑↓ навигация')}</span>
            <span>{t(lang, 'Enter выбрать')}</span>
            <span>{t(lang, 'Esc закрыть')}</span>
          </div>
          <span>{mode === 'files' ? 'Ctrl+O' : 'Ctrl+K'}</span>
        </div>
      </div>
    </div>
  );
}
