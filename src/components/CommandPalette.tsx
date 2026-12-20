import { useState, useEffect, useMemo, useRef } from 'react';
import {
  X, Command, FileText, Folder, Save, Download, Search, Settings, SunMoon,
  Maximize2, LayoutGrid, ListTree, GitBranch, Library, Network, BarChart3,
  Brain, LogOut, Database, StickyNote, Copy, GraduationCap, Palette, Keyboard,
  Columns, AlignVerticalJustifyCenter, CalendarPlus, Scissors, Wand2, Sparkles,
} from 'lucide-react';
import { generateCreativeNames } from '../utils/customProperties';
import { smartTypograph } from '../utils/markdown';
import { showAlert } from '../utils/dialog';
import { useStore } from '../store/useStore';
import { flattenDocuments, displayTitle } from '../utils/nodes';
import { t } from '../i18n';
import { UI_DESIGNS } from '../utils/theme';

interface CommandPaletteProps {
  onClose: () => void;
  onOpenSearch: () => void;
  onOpenExport: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts?: () => void;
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
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);
  const lang = useStore((s) => s.language);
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
  const importMarkdownVault = useStore((s) => s.importMarkdownVault);
  const binder = useStore((s) => s.currentProject?.binder);
  const currentNode = useStore((s) => s.currentNode);
  const selectNode = useStore((s) => s.selectNode);
  const toggleScratchpad = useStore((s) => s.toggleScratchpad);
  const duplicateNode = useStore((s) => s.duplicateNode);
  const openOrCreateDailyNote = useStore((s) => s.openOrCreateDailyNote);
  const splitNodeAtOffset = useStore((s) => s.splitNodeAtOffset);
  const updateNode = useStore((s) => s.updateNode);
  const startTutorial = useStore((s) => s.startTutorial);
  const showAcademyInProject = useStore((s) => s.showAcademyInProject);
  const design = useStore((s) => s.design);
  const setDesign = useStore((s) => s.setDesign);

  const allDocs = useMemo(() => (binder ? flattenDocuments(binder) : []), [binder]);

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
    { id: 'view-ai', label: t(lang, 'ИИ-соавтор'), icon: Brain, action: () => { setView('ai'); onClose(); }, keywords: ['ai', 'ии', 'нейросеть', 'соавтор', 'ollama', 'chat'] },
    { id: 'view-database', label: t(lang, 'База данных'), icon: Database, action: () => { setView('database'); onClose(); }, keywords: ['database', 'база', 'данных', 'таблица', 'baza'] },
    ...(showAcademyInProject ? [{ id: 'view-academy', label: t(lang, 'Академия письма'), icon: GraduationCap, action: () => { setView('academy'); onClose(); }, keywords: ['academy', 'writing', 'course', 'академия', 'курс', 'письмо', 'учиться'] }] : []),
    { id: 'scratchpad', label: t(lang, 'Быстрый блокнот'), icon: StickyNote, action: () => { toggleScratchpad(); onClose(); }, keywords: ['scratchpad', 'notes', 'блокнот', 'заметки'] },
    { id: 'daily-note', label: t(lang, 'Заметка дня (Daily Note)'), icon: CalendarPlus, action: () => { openOrCreateDailyNote(); onClose(); }, keywords: ['daily', 'journal', 'дневник', 'сегодня', 'заметка дня'] },
    ...(currentNode && currentNode.kind === 'document' ? [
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
    { id: 'design-toggle', label: t(lang, 'Переключить дизайн интерфейса'), icon: Palette, action: () => { const idx = UI_DESIGNS.indexOf(design); setDesign(UI_DESIGNS[(idx + 1) % UI_DESIGNS.length]); onClose(); }, keywords: ['design', 'ui', 'layout', 'дизайн', 'интерфейс'] },
    { id: 'tutorial', label: t(lang, 'Пройти обучение'), icon: GraduationCap, action: () => { startTutorial(); onClose(); }, keywords: ['tutorial', 'guide', 'обучение', 'гид'] },
    { id: 'import-markdown', label: t(lang, 'Импорт папки Markdown (.md)'), icon: Download, action: () => { onClose(); importMarkdownVault(); }, keywords: ['import', 'markdown', 'md', 'импорт', 'папка', 'заметки'] },
    { id: 'exit', label: t(lang, 'Выйти в главное меню'), icon: LogOut, action: () => { closeProject(); onClose(); }, keywords: ['exit', 'выход', 'меню', 'главная', 'close'] },
  ], [lang, onClose, onOpenSearch, saveProject, onOpenExport, toggleFocusMode, toggleSidebar, toggleInspector, setTheme, onOpenSettings, setView, toggleScratchpad, openOrCreateDailyNote, splitNodeAtOffset, updateNode, splitDocId, setSplitDocId, allDocs, currentNode, toggleTypewriter, onOpenShortcuts, duplicateNode, design, setDesign, startTutorial, importMarkdownVault, closeProject]);

  const filteredCommands = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    const cmdMatches = commands.filter(
      (cmd) => cmd.label.toLowerCase().includes(q) || cmd.keywords.some((kw) => kw.includes(q)),
    );
    const docMatches: CommandItem[] = allDocs
      .filter((d) => {
        const title = displayTitle(d, lang).toLowerCase();
        return title.includes(q) || d.tags.some((tg) => tg.toLowerCase().includes(q));
      })
      .slice(0, 8)
      .map((d) => ({
        id: `doc-${d.id}`,
        label: displayTitle(d, lang),
        icon: FileText,
        action: () => { selectNode(d); setView('editor'); onClose(); },
        keywords: [],
      }));
    return [...cmdMatches, ...docMatches];
  }, [query, commands, allDocs, lang, selectNode, setView, onClose]);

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
            placeholder={t(lang, 'Введите команду...')}
            className="flex-1 bg-transparent border-none outline-none text-lg"
            autoFocus
          />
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
          <span>Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
