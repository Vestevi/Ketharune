import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import type { ReactElement } from 'react';
import { useStore } from '../../store/useStore';
import type { Node, Status, Label, DocType } from '../../types';
import { flattenWithPath, nodeOwnWordCount, statusMeta, labelColor, displayTitle, safeDocType, safeStatus, uid } from '../../utils/nodes';
import type { DocEntry } from '../../utils/nodes';
import { Search, ArrowUpDown, LayoutGrid, Table as TableIcon, ChevronDown, ChevronRight, Plus, Database, FileText, Download, Columns, BarChart2 } from 'lucide-react';
import { OBJECT_TYPES, inferDefaultObjectType, loadProjectProperties } from '../../utils/customProperties';
import { downloadTextFile } from '../../utils/exportOutline';
import { HelpTip } from '../HelpTip';
import { CrystalTabRail } from '../CrystalTabRail';
import { showConfirm } from '../../utils/dialog';
import { localeOf, t, type Language } from '../../i18n';
import { SqlDatabaseStudio } from './SqlDatabaseStudio';
import { useVirtualWindow } from '../VirtualList';
import { describeNodeFileType, displayFileName } from '../../utils/fileTypes';
import { useCardDrag } from '../useCardDrag';
import { contextMenuManager } from '../../core/ContextMenuManager';
import { buildNodeContextMenu } from '../../utils/contextMenus';
import { getAllProjectLabels, getLabelColorHex, resolveLabel } from '../../utils/customLabels';
import { CustomLabelManager } from '../CustomLabelManager';
import type { CustomLabel } from '../../types';

const statuses: Status[] = ['idea', 'plan', 'draft', 'revision', 'done'];

const docTypeLabels: Record<string, string> = {
  prose: 'Проза', poem: 'Стих', prosePoem: 'Верлибр', screenplay: 'Кино',
  stage: 'Пьеса', comic: 'Комикс', game: 'Игра', podcast: 'Подкаст',
  essay: 'Эссе', letter: 'Письмо', markdown: 'Markdown',
};

type SortKey = 'order' | 'title' | 'status' | 'words' | 'type';
type GroupBy = 'none' | 'status' | 'docType' | 'label' | 'folder';
type Mode = 'table' | 'board' | 'cards' | 'summary';

interface DbDragMeta {
  index: number;
  title: string;
  typeLabel: string;
  badge: string;
  isProseDoc: boolean;
  status: Status;
  label: Label;
  words: number;
  wordTarget: number;
  path: string;
}

const groupOptions: Array<{ id: GroupBy; label: string }> = [
  { id: 'none', label: 'Без группировки' },
  { id: 'status', label: 'По статусу' },
  { id: 'docType', label: 'По типу' },
  { id: 'label', label: 'По метке' },
  { id: 'folder', label: 'По папке' },
];

const sortOptions: Array<{ id: SortKey; label: string }> = [
  { id: 'order', label: 'Порядок в проекте' },
  { id: 'title', label: 'По названию' },
  { id: 'status', label: 'По статусу' },
  { id: 'words', label: 'По словам' },
  { id: 'type', label: 'По типу' },
];

function docTypeDisplayKey(node: Node): string {
  const ft = describeNodeFileType(node);
  return ft.isProseDoc ? node.docType : `file:${ft.badge}`;
}

function docTypeDisplayLabel(node: Node, lang: Language): string {
  const ft = describeNodeFileType(node);
  if (!ft.isProseDoc) {
    return ft.ext ? `${t(lang, ft.badge)} (.${ft.ext})` : t(lang, ft.badge);
  }
  return t(lang, docTypeLabels[node.docType] ?? node.docType);
}

function groupKeyOf(e: DocEntry, by: GroupBy): string {
  if (by === 'status') return e.node.status;
  if (by === 'docType') return docTypeDisplayKey(e.node);
  if (by === 'label') return e.node.label;
  if (by === 'folder') return e.path.length ? e.path.join(' / ') : 'Корень';
  return '';
}

function groupLabelOf(key: string, by: GroupBy, lang: Language, customLabels?: CustomLabel[]): string {
  if (by === 'status') return t(lang, statusMeta[key]?.label ?? key);
  if (by === 'docType') {
    if (key.startsWith('file:')) return t(lang, key.slice(5));
    return t(lang, docTypeLabels[key] ?? key);
  }
  if (by === 'label') {
    if (key === 'none') return t(lang, 'Без метки');
    return resolveLabel(key, customLabels, lang).name;
  }
  return key === 'Корень' ? t(lang, 'Корень') : key;
}

function findFolderIdByPath(binder: Node[], targetPath: string): string | null {
  let found: string | null = null;
  const walk = (nodes: Node[], prefix: string[]) => {
    for (const n of nodes) {
      if (n.kind === 'folder') {
        const nextPath = [...prefix, n.title];
        if (nextPath.join(' / ') === targetPath) {
          found = n.id;
          return;
        }
        walk(n.children, nextPath);
        if (found) return;
      }
    }
  };
  walk(binder, []);
  return found;
}

export function DatabaseView() {
  const currentProject = useStore((s) => s.currentProject);
  const updateNode = useStore((s) => s.updateNode);
  const moveNode = useStore((s) => s.moveNode);
  const reparent = useStore((s) => s.reparent);
  const moveToRoot = useStore((s) => s.moveToRoot);
  const selectNode = useStore((s) => s.selectNode);
  const setView = useStore((s) => s.setView);
  const addChild = useStore((s) => s.addChild);
  const deleteNode = useStore((s) => s.deleteNode);
  const saveProject = useStore((s) => s.saveProject);
  const defaultDocType = useStore((s) => s.defaultDocType);
  const defaultStatus = useStore((s) => s.defaultStatus);
  const lang = useStore((s) => s.language);
  const [q, setQ] = useState('');
  const deferredQ = useDeferredValue(q);
  const [filter, setFilter] = useState<Status | 'All'>('All');
  const [labelFilter, setLabelFilter] = useState<Label | 'All'>('All');
  const [sort, setSort] = useState<SortKey>('order');
  const [asc, setAsc] = useState(true);
  const [mode, setMode] = useState<Mode>('table');
  const [section, setSection] = useState<'sql' | 'docs'>('sql');
  const [groupBy, setGroupBy] = useState<GroupBy>('none');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [addDocOpen, setAddDocOpen] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [cardsLimit, setCardsLimit] = useState(90);

  useEffect(() => {
    setCardsLimit(90);
  }, [deferredQ, filter, labelFilter, sort, asc, groupBy, mode]);

  const entries = useMemo(() => {
    if (!currentProject || section !== 'docs') return [] as DocEntry[];
    let list = flattenWithPath(currentProject.binder);
    if (filter !== 'All') list = list.filter((e) => e.node.status === filter);
    if (labelFilter !== 'All') list = list.filter((e) => e.node.label === labelFilter);
    const query = deferredQ.trim().toLowerCase();
    if (query) {
      list = list.filter((e) =>
        displayFileName(e.node, lang).toLowerCase().includes(query) ||
        displayTitle(e.node, lang).toLowerCase().includes(query) ||
        e.node.tags.some((tag) => tag.toLowerCase().includes(query)),
      );
    }
    if (sort === 'order') {
      return asc ? list : [...list].reverse();
    }
    const dir = asc ? 1 : -1;
    const loc = localeOf(lang);
    return [...list].sort((a, b) => {
      if (sort === 'status') return dir * (statuses.indexOf(a.node.status) - statuses.indexOf(b.node.status));
      if (sort === 'words') return dir * (nodeOwnWordCount(a.node) - nodeOwnWordCount(b.node));
      if (sort === 'type') return dir * docTypeDisplayLabel(a.node, lang).localeCompare(docTypeDisplayLabel(b.node, lang), loc);
      return dir * displayFileName(a.node, lang).localeCompare(displayFileName(b.node, lang), loc);
    });
  }, [currentProject, section, deferredQ, filter, labelFilter, sort, asc, lang]);

  const groups = useMemo(() => {
    if (groupBy === 'none') return [{ key: '', label: '', items: entries }];
    const map = new Map<string, DocEntry[]>();
    for (const e of entries) {
      const k = groupKeyOf(e, groupBy);
      let arr = map.get(k);
      if (!arr) { arr = []; map.set(k, arr); }
      arr.push(e);
    }
    return [...map.entries()].map(([key, items]) => ({ key, label: groupLabelOf(key, groupBy, lang, currentProject?.customLabels), items }));
  }, [entries, groupBy, lang, currentProject?.customLabels]);

  type FlatTableRow =
    | { kind: 'group'; key: string; label: string; count: number; isCollapsed: boolean }
    | { kind: 'doc'; entry: DocEntry };

  const flatTableRows = useMemo<FlatTableRow[]>(() => {
    if (mode !== 'table' || section !== 'docs') return [];
    const out: FlatTableRow[] = [];
    for (const g of groups) {
      const isCollapsed = collapsed.has(g.key);
      if (groupBy !== 'none') {
        out.push({ kind: 'group', key: g.key, label: g.label, count: g.items.length, isCollapsed });
      }
      if (!isCollapsed) {
        for (let i = 0; i < g.items.length; i++) {
          out.push({ kind: 'doc', entry: g.items[i] });
        }
      }
    }
    return out;
  }, [groups, groupBy, collapsed, mode, section]);

  const { containerRef: tableScrollRef, onScroll: onTableScroll, range: tableRange } = useVirtualWindow(
    flatTableRows.length,
    37,
    14,
    mode === 'table' && section === 'docs',
  );

  // Quick lookup for clear destination hint badge during drag
  const cardIndexById = useMemo(() => {
    const map = new Map<string, number>();
    if (mode === 'board') {
      for (const st of statuses) {
        entries.filter((e) => e.node.status === st).forEach((e, i) => map.set(e.node.id, i + 1));
      }
    } else if (mode === 'cards') {
      for (const g of groups) {
        g.items.forEach((e, i) => map.set(e.node.id, i + 1));
      }
    }
    return map;
  }, [entries, groups, mode]);

  const { activeDrag, startCardPointerDown, shouldSuppressClick } = useCardDrag<DbDragMeta>({
    axis: mode === 'board' ? 'vertical' : 'horizontal',
    scrollContainerRef: tableScrollRef,
    onCommit: ({ dragId, meta, sourceZoneId, targetId, targetPlacement, targetZoneId }) => {
      if (mode === 'board') {
        if (targetZoneId?.startsWith('db-board:')) {
          const destStatus = targetZoneId.slice(9) as Status;
          if (destStatus !== meta.status) {
            updateNode(dragId, { status: destStatus });
          }
        }
        if (targetId && targetPlacement && targetId !== dragId) {
          if (sort !== 'order' || !asc) {
            setSort('order');
            setAsc(true);
          }
          moveNode(dragId, targetId, targetPlacement);
        }
        return;
      }

      if (mode === 'cards') {
        if (groupBy !== 'none' && targetZoneId?.startsWith('db-cards:') && targetZoneId !== sourceZoneId) {
          const destGroupKey = targetZoneId.slice(9);
          if (groupBy === 'status' && statuses.includes(destGroupKey as Status)) {
            updateNode(dragId, { status: destGroupKey as Status });
          } else if (groupBy === 'label' && getAllProjectLabels(currentProject?.customLabels, lang, true).some((l) => l.id === destGroupKey)) {
            updateNode(dragId, { label: destGroupKey as Label });
          } else if (groupBy === 'docType' && meta.isProseDoc && !destGroupKey.startsWith('file:') && destGroupKey in docTypeLabels) {
            updateNode(dragId, { docType: destGroupKey as DocType });
          } else if (groupBy === 'folder' && !targetId && currentProject) {
            if (destGroupKey === 'Корень') {
              moveToRoot(dragId);
            } else {
              const folderId = findFolderIdByPath(currentProject.binder, destGroupKey);
              if (folderId) reparent(dragId, folderId);
            }
          }
        }
        if (targetId && targetPlacement && targetId !== dragId) {
          if (sort !== 'order' || !asc) {
            setSort('order');
            setAsc(true);
          }
          moveNode(dragId, targetId, targetPlacement);
        }
      }
    },
  });

  if (!currentProject) return null;

  const openDoc = (n: Node) => { selectNode(n); setView('editor'); };
  const toggleSort = (k: SortKey) => { if (sort === k) setAsc((v) => !v); else { setSort(k); setAsc(true); } };
  const toggleGroup = (key: string) => setCollapsed((prev) => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  const makeDoc = (title: string): Node => ({
    id: uid('doc'),
    title, kind: 'document', docType: safeDocType(defaultDocType), status: safeStatus(defaultStatus), label: 'none',
    synopsis: '', notes: '', content: '', tags: [], comments: [], snapshots: [],
    children: [], wordTarget: 0, include: true, origin: '',
  });

  const createDoc = async () => {
    const title = newDocTitle.trim();
    if (!title || !currentProject) return;
    const doc = makeDoc(title);
    addChild(null, doc);
    void saveProject();
    setAddDocOpen(false);
    setNewDocTitle('');
    selectNode(doc);
    setView('editor');
  };

  const removeDoc = async (id: string) => {
    if (await showConfirm(t(lang, 'Удалить документ из проекта?'), undefined, { danger: true, confirmLabel: t(lang, 'Удалить') })) {
      deleteNode(id);
      void saveProject();
    }
  };

  const sortIcon = (k: SortKey) => (sort === k ? <ArrowUpDown className="w-3 h-3 text-accent dark:text-dark-accent" /> : <ArrowUpDown className="w-3 h-3 opacity-40" />);

  const statusSelect = (d: Node) => (
    <select
      value={d.status}
      onChange={(e) => updateNode(d.id, { status: e.target.value as Status })}
      className="bg-transparent border-none outline-none cursor-pointer"
    >
      {statuses.map((s) => <option key={s} value={s}>{t(lang, statusMeta[s].label)}</option>)}
    </select>
  );

  const allLabels = getAllProjectLabels(currentProject?.customLabels, lang, true);

  const labelSelect = (d: Node) => (
    <select
      value={d.label}
      onChange={(e) => updateNode(d.id, { label: e.target.value as Label })}
      className="bg-transparent border-none outline-none cursor-pointer"
    >
      {allLabels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
    </select>
  );

  const targetInput = (d: Node) => (
    <input
      type="number"
      min={0}
      value={d.wordTarget}
      onChange={(e) => updateNode(d.id, { wordTarget: Math.max(0, parseInt(e.target.value) || 0) })}
      className="w-16 bg-transparent border-none outline-none cursor-pointer"
    />
  );

  const tagChips = (d: Node) => (
    <div className="flex flex-wrap gap-1">
      {d.tags.slice(0, 3).map((tag) => (
        <span key={tag} className="px-1.5 py-0.5 rounded bg-accent/10 text-accent dark:text-dark-accent text-[10px]">#{tag}</span>
      ))}
      {d.tags.length > 3 && <span className="text-[10px] text-ink-tertiary">+{d.tags.length - 3}</span>}
      {d.tags.length === 0 && <span className="text-ink-tertiary">—</span>}
    </div>
  );

  const getDropHintBadge = (): string | null => {
    if (!activeDrag) return null;
    const { targetId, targetPlacement, targetZoneId, sourceZoneId } = activeDrag;
    const isVert = mode === 'board';

    if (targetId && targetPlacement) {
      const targetNum = cardIndexById.get(targetId);
      const numStr = targetNum ? `#${targetNum}` : '';
      let extra = '';
      if (mode === 'board' && targetZoneId?.startsWith('db-board:') && targetZoneId !== sourceZoneId) {
        const destStatus = targetZoneId.slice(9) as Status;
        extra = ` · ${t(lang, statusMeta[destStatus]?.label ?? destStatus)}`;
      }
      if (targetPlacement === 'before') {
        return `${isVert ? '↑' : '←'} ${t(lang, 'Перед')} ${numStr}${extra}`.trim();
      }
      return `${t(lang, 'После')} ${numStr} ${isVert ? '↓' : '→'}${extra}`.trim();
    }

    if (targetZoneId && targetZoneId !== sourceZoneId) {
      if (targetZoneId.startsWith('db-board:')) {
        const destStatus = targetZoneId.slice(9) as Status;
        return `→ ${t(lang, statusMeta[destStatus]?.label ?? destStatus)}`;
      }
      if (targetZoneId.startsWith('db-cards:')) {
        const destKey = targetZoneId.slice(9);
        const grp = groups.find((g) => (g.key || 'all') === destKey);
        if (grp && grp.label) return `→ ${grp.label}`;
      }
    }
    return null;
  };

  const dropHint = getDropHintBadge();

  return (
    <div data-tutorial="database-view" className="h-full flex flex-col bg-paper dark:bg-dark-bg">
      <div className="px-3 py-2 border-b border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface flex items-center gap-2 flex-wrap">
        <span className="text-sm font-semibold mr-2 flex items-center gap-1.5">
          <Database className="w-4 h-4 text-accent dark:text-dark-accent" />
          {t(lang, 'База данных')}
        </span>
        <CrystalTabRail activeKey={section} className="rounded-lg p-0.5 gap-0.5 bg-paper-elevated dark:bg-dark-elevated border border-border-light dark:border-dark-border">
          <button
            data-cg-item="true"
            data-cg-active={section === 'sql' ? 'true' : undefined}
            onClick={() => setSection('sql')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors ${section === 'sql' ? 'text-accent dark:text-dark-accent font-semibold' : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'}`}
          >
            <Database className="w-3.5 h-3.5" /> {t(lang, 'SQL База данных')}
          </button>
          <button
            data-cg-item="true"
            data-cg-active={section === 'docs' ? 'true' : undefined}
            onClick={() => setSection('docs')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors ${section === 'docs' ? 'text-accent dark:text-dark-accent font-semibold' : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'}`}
          >
            <FileText className="w-3.5 h-3.5" /> {t(lang, 'Документы проекта')}
          </button>
        </CrystalTabRail>
      </div>

      {section === 'sql' ? (
        <SqlDatabaseStudio />
      ) : (
      <>
      <div className="p-3 border-b border-border-light dark:border-dark-border flex items-center gap-2 flex-wrap">
        <span className="text-sm font-medium mr-1 flex items-center gap-1">
          {t(lang, 'Документы проекта')}
          <HelpTip text={t(lang, 'Таблица всех документов проекта. Столбцы — свойства (тип, статус, метка, теги, слова, цель). Группируйте по свойству или папке, переключайтесь между таблицей и карточками, редактируйте свойства прямо на месте. Клик по названию открывает документ.')} />
        </span>
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2 top-1.5 text-ink-tertiary" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t(lang, 'Поиск...')} className="input text-xs pl-7 w-40" />
        </div>
        <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)} className="input text-xs w-auto">
          {groupOptions.map((g) => <option key={g.id} value={g.id}>{t(lang, g.label)}</option>)}
        </select>
        {(mode === 'cards' || mode === 'board') && (
          <select
            value={sort}
            onChange={(e) => { setSort(e.target.value as SortKey); setAsc(true); }}
            className="input text-xs w-auto"
            title={t(lang, 'Сортировка')}
          >
            {sortOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>{t(lang, opt.label)}</option>
            ))}
          </select>
        )}
        <CrystalTabRail activeKey={mode} className="p-0.5 gap-0.5 rounded-lg border border-border-light dark:border-dark-border">
          <button data-cg-item="true" data-cg-active={mode === 'table' ? 'true' : undefined} onClick={() => setMode('table')} title={t(lang, 'Таблица')} className={`p-1.5 rounded-md ${mode === 'table' ? 'text-accent dark:text-dark-accent' : ''}`}><TableIcon className="w-4 h-4" /></button>
          <button data-cg-item="true" data-cg-active={mode === 'board' ? 'true' : undefined} onClick={() => setMode('board')} title={t(lang, 'Канбан-доска')} className={`p-1.5 rounded-md ${mode === 'board' ? 'text-accent dark:text-dark-accent' : ''}`}><Columns className="w-4 h-4" /></button>
          <button data-cg-item="true" data-cg-active={mode === 'cards' ? 'true' : undefined} onClick={() => setMode('cards')} title={t(lang, 'Карточки')} className={`p-1.5 rounded-md ${mode === 'cards' ? 'text-accent dark:text-dark-accent' : ''}`}><LayoutGrid className="w-4 h-4" /></button>
          <button data-cg-item="true" data-cg-active={mode === 'summary' ? 'true' : undefined} onClick={() => setMode('summary')} title={t(lang, 'Сводка и аналитика')} className={`p-1.5 rounded-md ${mode === 'summary' ? 'text-accent dark:text-dark-accent' : ''}`}><BarChart2 className="w-4 h-4" /></button>
        </CrystalTabRail>
        <div className="flex items-center gap-2">
          {addDocOpen ? (
            <>
              <input
                value={newDocTitle}
                onChange={(e) => setNewDocTitle(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') createDoc(); }}
                placeholder={t(lang, 'Название документа')}
                className="input text-xs w-44"
                autoFocus
              />
              <button onClick={createDoc} className="btn btn-primary text-xs px-2 py-1">{t(lang, 'Создать')}</button>
              <button onClick={() => { setAddDocOpen(false); setNewDocTitle(''); }} className="text-xs px-2 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">{t(lang, 'Отмена')}</button>
            </>
          ) : (
            <button onClick={() => setAddDocOpen(true)} className="text-xs px-2 py-1 rounded bg-accent/10 text-accent dark:text-dark-accent flex items-center gap-1"><Plus className="w-3 h-3" /> {t(lang, 'Новый документ')}</button>
          )}
        </div>
        <button onClick={() => setFilter('All')} className={`px-2 py-1 rounded text-xs ${filter === 'All' ? 'bg-accent/10 text-accent dark:text-dark-accent' : 'bg-paper-elevated dark:bg-dark-elevated'}`}>{t(lang, 'Все')}</button>
        {statuses.map((s) => (
          <button key={s} onClick={() => setFilter(s)} className={`px-2 py-1 rounded text-xs flex items-center gap-1 ${filter === s ? 'bg-accent/10 text-accent dark:text-dark-accent' : 'bg-paper-elevated dark:bg-dark-elevated'}`}>
            <span className={`w-2 h-2 rounded-full ${statusMeta[s].color}`} />{t(lang, statusMeta[s].label)}
          </button>
        ))}
        <select value={labelFilter} onChange={(e) => setLabelFilter(e.target.value as Label | 'All')} className="input text-xs w-auto">
          <option value="All">{t(lang, 'Любая метка')}</option>
          {allLabels.map((l) => <option key={l.id} value={l.id}>{l.id === 'none' ? t(lang, 'Без метки') : l.name}</option>)}
        </select>
        <CustomLabelManager onCreated={(created) => setLabelFilter(created.id)} />
        <div className="flex-1" />
        <button
          onClick={() => {
            const esc = (v: unknown) => { const s = String(v ?? ''); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
            const csv = [
              'Title,DocType,Status,Label,Words,WordTarget,Include,Tags,Path',
              ...entries.map((e) => [displayFileName(e.node, lang), docTypeDisplayLabel(e.node, lang), e.node.status, e.node.label, nodeOwnWordCount(e.node), e.node.wordTarget, e.node.include, e.node.tags.join('; '), e.path.join('/')].map(esc).join(',')),
            ].join('\n');
            downloadTextFile(`${(currentProject.title || 'docs').replace(/[^\p{L}\p{N}_-]+/gu, '_')}-docs.csv`, csv, 'text/csv;charset=utf-8');
          }}
          className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/15 flex items-center gap-1"
          title={t(lang, 'Экспорт таблицы в CSV')}
        >
          <Download className="w-3 h-3" /> CSV
        </button>
        <button
          onClick={() => {
            const json = JSON.stringify(entries.map((e) => ({
              id: e.node.id,
              title: displayFileName(e.node, lang),
              docType: docTypeDisplayLabel(e.node, lang),
              status: e.node.status,
              label: e.node.label,
              words: nodeOwnWordCount(e.node),
              wordTarget: e.node.wordTarget,
              include: e.node.include,
              tags: e.node.tags,
              path: e.path.join('/'),
            })), null, 2);
            downloadTextFile(`${(currentProject.title || 'docs').replace(/[^\p{L}\p{N}_-]+/gu, '_')}-docs.json`, json, 'application/json;charset=utf-8');
          }}
          className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/15 flex items-center gap-1"
          title={t(lang, 'Экспорт таблицы в JSON')}
        >
          <Download className="w-3 h-3" /> JSON
        </button>
        <span className="text-xs text-ink-tertiary dark:text-dark-text-tertiary">
          {entries.length} {t(lang, 'док.')} · {entries.reduce((s, e) => s + nodeOwnWordCount(e.node), 0)} {t(lang, 'слов')}
        </span>
      </div>

      <div
        ref={tableScrollRef}
        onScroll={(ev) => {
          onTableScroll(ev);
          if (mode === 'cards') {
            const el = ev.currentTarget;
            if (el.scrollTop + el.clientHeight > el.scrollHeight - 400 && cardsLimit < entries.length) {
              setCardsLimit((c) => c + 90);
            }
          }
        }}
        className="flex-1 overflow-auto custom-scrollbar"
      >
        {mode === 'table' ? (
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 bg-paper-surface dark:bg-dark-surface z-10">
              <tr className="text-left text-ink-secondary dark:text-dark-text-secondary">
                <th className="p-2 border-b border-border-light dark:border-dark-border"><button onClick={() => toggleSort('title')} className="flex items-center gap-1">{t(lang, 'Название')} {sortIcon('title')}</button></th>
                <th className="p-2 border-b border-border-light dark:border-dark-border"><button onClick={() => toggleSort('type')} className="flex items-center gap-1">{t(lang, 'Тип')} {sortIcon('type')}</button></th>
                <th className="p-2 border-b border-border-light dark:border-dark-border"><button onClick={() => toggleSort('status')} className="flex items-center gap-1">{t(lang, 'Статус')} {sortIcon('status')}</button></th>
                <th className="p-2 border-b border-border-light dark:border-dark-border">{t(lang, 'Метка')}</th>
                <th className="p-2 border-b border-border-light dark:border-dark-border">{t(lang, 'Теги')}</th>
                <th className="p-2 border-b border-border-light dark:border-dark-border"><button onClick={() => toggleSort('words')} className="flex items-center gap-1">{t(lang, 'Слова')} {sortIcon('words')}</button></th>
                <th className="p-2 border-b border-border-light dark:border-dark-border">{t(lang, 'Цель')}</th>
                <th className="p-2 border-b border-border-light dark:border-dark-border text-center">{t(lang, 'Экспорт')}</th>
                <th className="p-2 border-b border-border-light dark:border-dark-border">{t(lang, 'Действие')}</th>
              </tr>
            </thead>
            <tbody>
              {tableRange.topPad > 0 && <tr><td colSpan={9} style={{ height: tableRange.topPad, padding: 0 }} /></tr>}
              {flatTableRows.slice(tableRange.start, tableRange.end).map((row) =>
                row.kind === 'group' ? (
                  <tr key={`grp-${row.key}`} className="bg-paper-elevated dark:bg-dark-elevated cursor-pointer" onClick={() => toggleGroup(row.key)}>
                    <td colSpan={9} className="p-2 font-medium">
                      <div className="flex items-center gap-1">
                        {row.isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        {row.label} <span className="text-ink-tertiary">({row.count})</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  <tr
                    key={row.entry.node.id}
                    onContextMenu={(e) => {
                      contextMenuManager.openFromEvent(
                        e,
                        buildNodeContextMenu(row.entry.node, lang, { showMoveUpDown: true }),
                        { title: displayFileName(row.entry.node, lang) || t(lang, 'Без названия') },
                      );
                    }}
                    className="hover:bg-paper-elevated dark:hover:bg-dark-elevated h-[37px]"
                  >
                    <td className="p-2 border-b border-border-light dark:border-dark-border">
                      <button onClick={() => openDoc(row.entry.node)} className="text-left hover:text-accent dark:hover:text-dark-accent truncate max-w-[280px] block" data-i18n-ignore>{displayFileName(row.entry.node, lang) || t(lang, 'Без названия')}</button>
                    </td>
                    <td className="p-2 border-b border-border-light dark:border-dark-border text-ink-secondary dark:text-dark-text-secondary">
                      {(() => {
                        const ft = describeNodeFileType(row.entry.node);
                        if (!ft.isProseDoc) {
                          return (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-accent/10 text-accent dark:text-dark-accent text-[11px] font-medium whitespace-nowrap">
                              {t(lang, ft.badge)}
                              {ft.ext && <span className="font-mono opacity-75">.{ft.ext}</span>}
                            </span>
                          );
                        }
                        return (
                          <select
                            value={row.entry.node.docType}
                            onChange={(e) => updateNode(row.entry.node.id, { docType: e.target.value as DocType })}
                            className="bg-transparent border-none outline-none text-xs cursor-pointer"
                          >
                            {Object.entries(docTypeLabels).map(([k, v]) => <option key={k} value={k}>{t(lang, v)}</option>)}
                          </select>
                        );
                      })()}
                    </td>
                    <td className="p-2 border-b border-border-light dark:border-dark-border">{statusSelect(row.entry.node)}</td>
                    <td className="p-2 border-b border-border-light dark:border-dark-border">{labelSelect(row.entry.node)}</td>
                    <td className="p-2 border-b border-border-light dark:border-dark-border">{tagChips(row.entry.node)}</td>
                    <td className="p-2 border-b border-border-light dark:border-dark-border text-ink-tertiary dark:text-dark-text-tertiary tabular-nums">{nodeOwnWordCount(row.entry.node)}</td>
                    <td className="p-2 border-b border-border-light dark:border-dark-border">{targetInput(row.entry.node)}</td>
                    <td className="p-2 border-b border-border-light dark:border-dark-border text-center">
                      <input
                        type="checkbox"
                        checked={row.entry.node.include}
                        onChange={(e) => updateNode(row.entry.node.id, { include: e.target.checked })}
                        className="accent-accent cursor-pointer"
                      />
                    </td>
                    <td className="p-2 border-b border-border-light dark:border-dark-border">
                      <button onClick={() => removeDoc(row.entry.node.id)} className="text-[10px] px-1.5 py-0.5 rounded text-red-500 hover:bg-red-500/10">{t(lang, 'Удалить')}</button>
                    </td>
                  </tr>
                )
              )}
              {tableRange.bottomPad > 0 && <tr><td colSpan={9} style={{ height: tableRange.bottomPad, padding: 0 }} /></tr>}
              {entries.length === 0 && (
                <tr><td colSpan={9} className="p-6 text-center text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'Нет документов, удовлетворяющих условиям.')}</td></tr>
              )}
            </tbody>
          </table>
        ) : mode === 'board' ? (
          <div className="p-3 h-full overflow-x-auto">
            <div className="flex gap-3 min-w-max h-full items-start">
              {statuses.map((st) => {
                const zoneId = `db-board:${st}`;
                const colItems = entries.filter((e) => e.node.status === st);
                const nextStatus = statuses[(statuses.indexOf(st) + 1) % statuses.length];
                const isZoneHover = activeDrag?.targetZoneId === zoneId && activeDrag.sourceZoneId !== zoneId;
                return (
                  <div
                    key={st}
                    data-drag-zone={zoneId}
                    data-drag-axis="vertical"
                    className={`w-64 shrink-0 rounded-xl border bg-paper-surface/70 dark:bg-dark-surface/70 p-2.5 space-y-2 transition-colors ${
                      isZoneHover
                        ? 'border-accent dark:border-dark-accent ring-2 ring-accent/25 bg-accent/[0.04]'
                        : 'border-border-light dark:border-dark-border'
                    }`}
                  >
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs font-bold flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${statusMeta[st].color}`} />
                        {t(lang, statusMeta[st].label)}
                      </span>
                      <span className="text-[11px] text-ink-tertiary tabular-nums">{colItems.length}</span>
                    </div>
                    <div className="space-y-2 max-h-[65vh] overflow-y-auto custom-scrollbar py-1.5 px-1">
                      {colItems.map((e, idx) => {
                        const ft = describeNodeFileType(e.node);
                        const wc = nodeOwnWordCount(e.node);
                        const titleText = displayFileName(e.node, lang) || t(lang, 'Без названия');
                        const isDragged = activeDrag?.dragId === e.node.id;
                        const isTarget = activeDrag?.targetId === e.node.id && activeDrag.targetPlacement !== null;
                        const placement = isTarget ? activeDrag.targetPlacement : null;

                        return (
                          <div
                            key={e.node.id}
                            data-drag-card-id={e.node.id}
                            onPointerDown={(ev) =>
                              startCardPointerDown(ev, e.node.id, zoneId, {
                                index: idx + 1,
                                title: titleText,
                                typeLabel: docTypeDisplayLabel(e.node, lang),
                                badge: ft.isProseDoc ? '' : t(lang, ft.badge),
                                isProseDoc: ft.isProseDoc,
                                status: e.node.status,
                                label: e.node.label,
                                words: wc,
                                wordTarget: e.node.wordTarget,
                                path: e.path.join(' / '),
                              })
                            }
                            onClick={() => {
                              if (shouldSuppressClick()) return;
                              openDoc(e.node);
                            }}
                            className={`relative p-2.5 rounded-lg border bg-paper dark:bg-dark-bg space-y-1.5 cursor-grab active:cursor-grabbing select-none transition-all hover:border-accent/60 ${
                              isDragged
                                ? 'opacity-30 scale-[0.98] border-dashed border-accent/60 dark:border-dark-accent/60'
                                : 'border-border-light dark:border-dark-border'
                            } ${
                              isTarget && placement === 'before'
                                ? 'shadow-[0_-8px_20px_-8px_rgb(var(--accent-rgb)/0.55)]'
                                : isTarget && placement === 'after'
                                  ? 'shadow-[0_8px_20px_-8px_rgb(var(--accent-rgb)/0.55)]'
                                  : ''
                            }`}
                          >
                            {isTarget && placement === 'before' && (
                              <div className="keth-drop-line-h -top-1.5" aria-hidden="true" />
                            )}
                            {isTarget && placement === 'after' && (
                              <div className="keth-drop-line-h -bottom-1.5" aria-hidden="true" />
                            )}

                            <div className="flex items-center justify-between gap-1.5">
                              <button
                                type="button"
                                data-drag-allow="true"
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  if (shouldSuppressClick()) return;
                                  openDoc(e.node);
                                }}
                                className="flex-1 text-left text-xs font-semibold hover:text-accent truncate cursor-grab active:cursor-grabbing"
                              >
                                {titleText}
                              </button>
                              {!ft.isProseDoc && (
                                <span className="text-[9px] px-1 py-0.5 rounded bg-accent/10 text-accent dark:text-dark-accent shrink-0 font-mono">
                                  {t(lang, ft.badge)}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between text-[10px] text-ink-tertiary">
                              <span>{wc} {t(lang, 'слов')}</span>
                              <button
                                type="button"
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  updateNode(e.node.id, { status: nextStatus });
                                }}
                                className="px-1.5 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/15 text-ink-secondary cursor-pointer"
                                title={t(lang, 'Перенести дальше')}
                              >
                                → {t(lang, statusMeta[nextStatus].label)}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                      {colItems.length === 0 && (
                        <div className={`text-center py-6 text-[11px] rounded-lg border border-dashed transition-colors ${
                          isZoneHover
                            ? 'border-accent text-accent dark:border-dark-accent dark:text-dark-accent bg-accent/5'
                            : 'border-transparent text-ink-tertiary'
                        }`}>
                          {t(lang, 'Перетащите карточку сюда')}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : mode === 'summary' ? (
          (() => {
            const propsStore = loadProjectProperties(currentProject.id);
            const totalWords = entries.reduce((sum, e) => sum + nodeOwnWordCount(e.node), 0);
            const totalGoal = entries.reduce((sum, e) => sum + (e.node.wordTarget || 0), 0);
            const doneCount = entries.filter((e) => e.node.status === 'done').length;
            const byType = new Map<string, { count: number; words: number }>();
            for (const e of entries) {
              const ot = propsStore.docs[e.node.id]?.objectType ?? inferDefaultObjectType(e.node);
              const cur = byType.get(ot) ?? { count: 0, words: 0 };
              byType.set(ot, { count: cur.count + 1, words: cur.words + nodeOwnWordCount(e.node) });
            }
            return (
              <div className="p-4 space-y-5 max-w-4xl">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface">
                    <div className="text-[11px] text-ink-tertiary">{t(lang, 'Документов')}</div>
                    <div className="text-2xl font-bold tabular-nums">{entries.length}</div>
                  </div>
                  <div className="p-3.5 rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface">
                    <div className="text-[11px] text-ink-tertiary">{t(lang, 'Всего слов')}</div>
                    <div className="text-2xl font-bold tabular-nums">{totalWords}</div>
                  </div>
                  <div className="p-3.5 rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface">
                    <div className="text-[11px] text-ink-tertiary">{t(lang, 'Готово')}</div>
                    <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {entries.length > 0 ? Math.round((doneCount / entries.length) * 100) : 0}%
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface">
                    <div className="text-[11px] text-ink-tertiary">{t(lang, 'Прогресс цели')}</div>
                    <div className="text-2xl font-bold text-accent dark:text-dark-accent tabular-nums">
                      {totalGoal > 0 ? Math.min(100, Math.round((totalWords / totalGoal) * 100)) : 0}%
                    </div>
                  </div>
                </div>
                <div className="p-4 rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-ink-tertiary">{t(lang, 'По типам объектов')}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                    {OBJECT_TYPES.map((ot) => {
                      const stat = byType.get(ot.id);
                      if (!stat) return null;
                      return (
                        <div key={ot.id} className="p-2.5 rounded-lg border border-border-light/70 dark:border-dark-border/70 bg-paper dark:bg-dark-bg flex items-center justify-between text-xs">
                          <span className="flex items-center gap-1.5 font-medium">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ot.color }} />
                            {t(lang, ot.label)}
                          </span>
                          <span className="text-ink-tertiary tabular-nums">{stat.count} · {stat.words} {t(lang, 'сл.')}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()
        ) : (
          <div className="p-4 space-y-4">
            {(() => {
              let remaining = cardsLimit;
              return groups.map((g) => {
                const slice = remaining > 0 ? g.items.slice(0, remaining) : [];
                if (!collapsed.has(g.key)) remaining -= slice.length;
                const zoneId = `db-cards:${g.key || 'all'}`;
                const isZoneHover = activeDrag?.targetZoneId === zoneId && activeDrag.sourceZoneId !== zoneId;
                return (
                  <div
                    key={g.key || 'all'}
                    data-drag-zone={zoneId}
                    data-drag-axis="horizontal"
                    className={`rounded-xl transition-colors ${isZoneHover ? 'bg-accent/[0.04] ring-1 ring-accent/35 p-2 -m-2' : ''}`}
                  >
                    {groupBy !== 'none' && (
                      <button onClick={() => toggleGroup(g.key)} className="flex items-center gap-1 text-sm font-medium mb-2">
                        {collapsed.has(g.key) ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        {g.label} <span className="text-ink-tertiary">({g.items.length})</span>
                      </button>
                    )}
                    {!collapsed.has(g.key) && slice.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {slice.map((e, idx) => {
                          const ft = describeNodeFileType(e.node);
                          const wc = nodeOwnWordCount(e.node);
                          const titleText = displayFileName(e.node, lang) || t(lang, 'Без названия');
                          const isDragged = activeDrag?.dragId === e.node.id;
                          const isTarget = activeDrag?.targetId === e.node.id && activeDrag.targetPlacement !== null;
                          const placement = isTarget ? activeDrag.targetPlacement : null;
                          const edgeGlow =
                            isTarget && placement === 'before'
                              ? 'shadow-[-8px_0_20px_-8px_rgb(var(--accent-rgb)/0.55)] border-l-accent/70 dark:border-l-dark-accent/70'
                              : isTarget && placement === 'after'
                                ? 'shadow-[8px_0_20px_-8px_rgb(var(--accent-rgb)/0.55)] border-r-accent/70 dark:border-r-dark-accent/70'
                                : '';

                          return (
                            <div
                              key={e.node.id}
                              data-drag-card-id={e.node.id}
                              onPointerDown={(ev) =>
                                startCardPointerDown(ev, e.node.id, zoneId, {
                                  index: idx + 1,
                                  title: titleText,
                                  typeLabel: docTypeDisplayLabel(e.node, lang),
                                  badge: ft.isProseDoc ? '' : t(lang, ft.badge),
                                  isProseDoc: ft.isProseDoc,
                                  status: e.node.status,
                                  label: e.node.label,
                                  words: wc,
                                  wordTarget: e.node.wordTarget,
                                  path: e.path.join(' / '),
                                })
                              }
                              onClick={() => {
                                if (shouldSuppressClick()) return;
                                openDoc(e.node);
                              }}
                              className={`relative card p-3 cursor-grab active:cursor-grabbing select-none flex flex-col items-stretch justify-start gap-2 hover:shadow-md transition-[box-shadow,border-color,opacity] ${
                                isDragged
                                  ? 'opacity-30 scale-[0.98] border-dashed border-accent/60 dark:border-dark-accent/60'
                                  : ''
                              } ${edgeGlow}`}
                            >
                              {isTarget && placement === 'before' && (
                                <div className="keth-drop-line-v -left-2.5" aria-hidden="true" />
                              )}
                              {isTarget && placement === 'after' && (
                                <div className="keth-drop-line-v -right-2.5" aria-hidden="true" />
                              )}

                              <button
                                type="button"
                                data-drag-allow="true"
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  if (shouldSuppressClick()) return;
                                  openDoc(e.node);
                                }}
                                className="w-full text-left font-medium leading-5 h-5 hover:text-accent dark:hover:text-dark-accent truncate cursor-grab active:cursor-grabbing"
                                data-i18n-ignore
                              >
                                {titleText}
                              </button>
                              <div className="flex items-center gap-2 text-[11px] text-ink-secondary dark:text-dark-text-secondary">
                                <span className="px-1.5 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated">{docTypeDisplayLabel(e.node, lang)}</span>
                                <span className="flex items-center gap-1"><span className={`w-2 h-2 rounded-full ${statusMeta[e.node.status].color}`} />{t(lang, statusMeta[e.node.status].label)}</span>
                                <span className="flex items-center gap-1" title={resolveLabel(e.node.label, currentProject.customLabels, lang).name}>
                                  <span
                                    className={`w-2 h-2 rounded-full ${labelColor[e.node.label] ?? ''}`}
                                    style={!labelColor[e.node.label] ? { backgroundColor: getLabelColorHex(e.node.label, currentProject.customLabels) ?? '#71717a' } : undefined}
                                  />
                                </span>
                              </div>
                              {tagChips(e.node)}
                              {e.path.length > 0 && <div className="text-[10px] text-ink-tertiary truncate">{e.path.join(' / ')}</div>}
                              <div className="flex items-center justify-between text-[11px] text-ink-tertiary mt-auto">
                                <span>{wc} {t(lang, 'слов')}</span>
                                <span>{t(lang, 'цель')} {e.node.wordTarget}</span>
                              </div>
                              <button
                                type="button"
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  void removeDoc(e.node.id);
                                }}
                                className="text-[10px] px-1.5 py-0.5 rounded text-red-500 hover:bg-red-500/10 self-start cursor-pointer"
                              >
                                {t(lang, 'Удалить документ')}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              });
            })()}
            {cardsLimit < entries.length && (
              <div className="text-center py-2">
                <button onClick={() => setCardsLimit((c) => c + 120)} className="btn btn-secondary text-xs">
                  {t(lang, 'Показать ещё')} ({entries.length - cardsLimit})
                </button>
              </div>
            )}
            {entries.length === 0 && <div className="p-6 text-center text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'Нет документов, удовлетворяющих условиям.')}</div>}
          </div>
        )}
      </div>

      {/* Floating tactile drag preview under cursor */}
      {activeDrag && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 z-[10080] pointer-events-none"
          style={{
            width: Math.min(activeDrag.cardWidth, 340),
            transform: `translate3d(${Math.round(activeDrag.x - activeDrag.grabOffsetX)}px, ${Math.round(activeDrag.y - activeDrag.grabOffsetY)}px, 0) scale(1.02)`,
            willChange: 'transform',
          }}
        >
          {dropHint && (
            <div className="absolute -top-3 right-2 z-10 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg shadow-lg whitespace-nowrap">
              {dropHint}
            </div>
          )}
          <div className="card p-3 flex flex-col gap-1.5 border-accent/70 dark:border-dark-accent/70 ring-2 ring-accent/45 dark:ring-dark-accent/45 shadow-2xl opacity-95 bg-paper dark:bg-dark-surface">
            <div className="flex items-center justify-between gap-1.5">
              <span className="font-semibold text-xs truncate flex-1">{activeDrag.meta.title}</span>
              {activeDrag.meta.badge && (
                <span className="text-[9px] px-1 py-0.5 rounded bg-accent/10 text-accent dark:text-dark-accent shrink-0 font-mono">
                  {activeDrag.meta.badge}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-ink-secondary dark:text-dark-text-secondary">
              <span className="px-1.5 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated">{activeDrag.meta.typeLabel}</span>
              <span className="flex items-center gap-1">
                <span className={`w-2 h-2 rounded-full ${statusMeta[activeDrag.meta.status].color}`} />
                {t(lang, statusMeta[activeDrag.meta.status].label)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[10px] text-ink-tertiary pt-1 border-t border-border-light/50 dark:border-dark-border/50">
              <span className="tabular-nums">{activeDrag.meta.words} {t(lang, 'слов')}</span>
              {activeDrag.meta.path && <span className="truncate max-w-[140px]">{activeDrag.meta.path}</span>}
            </div>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
}

void (undefined as unknown as ReactElement | DocType | Language);
