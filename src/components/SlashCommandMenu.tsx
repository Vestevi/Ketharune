import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckSquare,
  ChevronRight,
  Code2,
  FileCode2,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Info,
  Lightbulb,
  Minus,
  Quote,
  Sparkles,
  Table,
  type LucideIcon,
} from 'lucide-react';
import { t, type Language } from '../i18n';

export interface SlashCommandItem {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  keywords: string[];
  snippet: string;
  cursorOffset?: number; // offset from end of inserted snippet (negative moves caret inside)
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    id: 'h1',
    label: 'Заголовок 1',
    description: 'Крупный заголовок раздела',
    icon: Heading1,
    keywords: ['h1', 'heading', 'заголовок', 'глава'],
    snippet: '# ',
  },
  {
    id: 'h2',
    label: 'Заголовок 2',
    description: 'Подзаголовок сцены или части',
    icon: Heading2,
    keywords: ['h2', 'sub', 'подзаголовок', 'раздел'],
    snippet: '## ',
  },
  {
    id: 'h3',
    label: 'Заголовок 3',
    description: 'Малый подзаголовок',
    icon: Heading3,
    keywords: ['h3', 'подзаголовок', 'пункт'],
    snippet: '### ',
  },
  {
    id: 'checkbox',
    label: 'Чек-лист',
    description: 'Интерактивная задача - [ ]',
    icon: CheckSquare,
    keywords: ['todo', 'task', 'check', 'задача', 'чек', 'список'],
    snippet: '- [ ] ',
  },
  {
    id: 'callout-note',
    label: 'Коллоут: заметка',
    description: 'Выделенный блок заметки',
    icon: Info,
    keywords: ['callout', 'note', 'info', 'заметка', 'блок', 'коллоут'],
    snippet: '> [!note] Заметка\n> ',
  },
  {
    id: 'callout-tip',
    label: 'Коллоут: совет',
    description: 'Блок идеи или подсказки',
    icon: Lightbulb,
    keywords: ['tip', 'idea', 'совет', 'идея'],
    snippet: '> [!tip] Совет\n> ',
  },
  {
    id: 'callout-warning',
    label: 'Коллоут: важно',
    description: 'Предупреждение или акцент',
    icon: AlertTriangle,
    keywords: ['warning', 'warn', 'важно', 'внимание', 'осторожно'],
    snippet: '> [!warning] Важно\n> ',
  },
  {
    id: 'toggle',
    label: 'Спойлер (Toggle)',
    description: 'Сворачиваемый блок заметок',
    icon: ChevronRight,
    keywords: ['toggle', 'spoiler', 'collapse', 'спойлер', 'скрытый'],
    snippet: '>>> Заголовок блока\nСкрытый текст\n<<<',
  },
  {
    id: 'table',
    label: 'Таблица',
    description: 'Таблица Markdown 3×2',
    icon: Table,
    keywords: ['table', 'grid', 'таблица'],
    snippet: '| Столбец 1 | Столбец 2 | Столбец 3 |\n| --- | --- | --- |\n| Данные | Данные | Данные |\n',
  },
  {
    id: 'codeblock',
    label: 'Блок кода',
    description: 'Фрагмент кода или лога',
    icon: Code2,
    keywords: ['code', 'код', 'блок'],
    snippet: '```\n\n```',
    cursorOffset: -4,
  },
  {
    id: 'footnote',
    label: 'Сноска',
    description: 'Ссылка и пояснение [^1]',
    icon: FileCode2,
    keywords: ['footnote', 'note', 'сноска', 'ссылка'],
    snippet: '[^1]\n\n[^1]: Текст сноски',
  },
  {
    id: 'embed',
    label: 'Вставка документа',
    description: 'Живая трансклюзия ![[Название]]',
    icon: BookOpen,
    keywords: ['embed', 'transclude', 'вставка', 'ссылка'],
    snippet: '![[Название документа]]',
    cursorOffset: -2,
  },
  {
    id: 'quote',
    label: 'Цитата',
    description: 'Эпиграф или прямая цитата',
    icon: Quote,
    keywords: ['quote', 'цитата', 'эпиграф'],
    snippet: '> ',
  },
  {
    id: 'highlight',
    label: 'Выделение маркером',
    description: 'Подсветка ==текст==',
    icon: Highlighter,
    keywords: ['highlight', 'mark', 'выделение', 'маркер'],
    snippet: '==текст==',
    cursorOffset: -2,
  },
  {
    id: 'hr',
    label: 'Разделитель сцены',
    description: 'Горизонтальный разрыв ∗ ∗ ∗',
    icon: Minus,
    keywords: ['hr', 'divider', 'scene', 'разделитель', 'сцена'],
    snippet: '\n∗ ∗ ∗\n\n',
  },
  {
    id: 'ornament',
    label: 'Книжный орнамент (❦)',
    description: 'Классический разделитель Лист Альда',
    icon: Sparkles,
    keywords: ['ornament', 'fleuron', 'aldus', 'орнамент', 'вензель', 'разделитель'],
    snippet: '\n❦\n\n',
  },
  {
    id: 'asterism',
    label: 'Астеризм (⁂)',
    description: 'Издательский тройной звёздный разделитель',
    icon: Sparkles,
    keywords: ['asterism', 'stars', 'астеризм', 'звёзды', 'разделитель'],
    snippet: '\n⁂\n\n',
  },
  {
    id: 'epigraph',
    label: 'Эпиграф главы',
    description: 'Оформленная цитата перед началом главы',
    icon: Quote,
    keywords: ['epigraph', 'quote', 'эпиграф', 'цитата', 'глава'],
    snippet: '> *«Текст эпиграфа...»*\n> — Автор\n\n',
    cursorOffset: -13,
  },
  {
    id: 'date',
    label: 'Дата сегодня',
    description: 'Вставить текущую дату YYYY-MM-DD',
    icon: Calendar,
    keywords: ['date', 'today', 'дата', 'сегодня'],
    snippet: '__TODAY__',
  },
];

export function filterSlashCommands(query: string, lang: Language): SlashCommandItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return SLASH_COMMANDS;
  return SLASH_COMMANDS.filter(
    (cmd) =>
      cmd.id.includes(q) ||
      t(lang, cmd.label).toLowerCase().includes(q) ||
      cmd.label.toLowerCase().includes(q) ||
      cmd.keywords.some((kw) => kw.includes(q)),
  );
}

interface SlashCommandMenuProps {
  lang: Language;
  items: SlashCommandItem[];
  activeIndex: number;
  onSelect: (item: SlashCommandItem) => void;
  onHover: (idx: number) => void;
}

export function SlashCommandMenu({ lang, items, activeIndex, onSelect, onHover }: SlashCommandMenuProps) {
  if (items.length === 0) return null;
  return (
    <div
      className="w-72 max-w-[90vw] max-h-72 overflow-y-auto rounded-xl border border-border-light dark:border-dark-border bg-paper dark:bg-dark-surface shadow-2xl p-1.5 z-50"
      role="listbox"
    >
      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-ink-tertiary dark:text-dark-text-tertiary">
        {t(lang, 'Команды блока (/)')}
      </div>
      {items.map((item, idx) => {
        const Icon = item.icon;
        const active = idx === activeIndex;
        return (
          <button
            key={item.id}
            type="button"
            onMouseEnter={() => onHover(idx)}
            onMouseDown={(e) => {
              e.preventDefault();
              onSelect(item);
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${
              active
                ? 'bg-accent/15 text-accent dark:bg-dark-accent/20 dark:text-dark-accent'
                : 'text-ink dark:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0 opacity-80" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold truncate">{t(lang, item.label)}</div>
              <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary truncate">
                {t(lang, item.description)}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
