import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../../store/useStore';
import type { Node, Status, Label } from '../../types';
import {
  flattenDocuments,
  nodeOwnWordCount,
  statusMeta,
  labelColor,
  safeDocType,
  safeStatus,
  displayTitle,
  markDefaultTitle,
  uid,
} from '../../utils/nodes';
import { t as translate } from '../../i18n';
import { Plus, LayoutGrid, Columns, Rows, Search, Copy, Eye, EyeOff } from 'lucide-react';
import { ConfirmDeleteButton } from '../ConfirmDeleteButton';
import { getNodeFileExt } from '../../utils/fileTypes';

const statuses: Status[] = ['idea', 'plan', 'draft', 'revision', 'done'];
const labels: Label[] = ['none', 'red', 'orange', 'gold', 'green', 'blue', 'violet'];
const labelNames: Record<Label, string> = {
  none: '—',
  red: 'Красный',
  orange: 'Оранжевый',
  gold: 'Жёлтый',
  green: 'Зелёный',
  blue: 'Синий',
  violet: 'Фиолетовый',
};

const LABEL_TOP_BORDER: Record<Label, string> = {
  none: 'border-t-border-light dark:border-t-dark-border',
  red: 'border-t-red-500',
  orange: 'border-t-orange-500',
  gold: 'border-t-yellow-500',
  green: 'border-t-emerald-500',
  blue: 'border-t-blue-500',
  violet: 'border-t-purple-500',
};

const LABEL_TINT: Record<Label, string> = {
  none: '',
  red: 'bg-red-500/[0.03]',
  orange: 'bg-orange-500/[0.03]',
  gold: 'bg-yellow-500/[0.04]',
  green: 'bg-emerald-500/[0.03]',
  blue: 'bg-blue-500/[0.03]',
  violet: 'bg-purple-500/[0.03]',
};

type BoardMode = 'grid' | 'kanban' | 'swimlanes';

export function CorkboardView() {
  const currentProject = useStore((s) => s.currentProject);
  const updateNode = useStore((s) => s.updateNode);
  const selectNode = useStore((s) => s.selectNode);
  const setView = useStore((s) => s.setView);
  const moveNode = useStore((s) => s.moveNode);
  const addChild = useStore((s) => s.addChild);
  const duplicateNode = useStore((s) => s.duplicateNode);
  const deleteNode = useStore((s) => s.deleteNode);
  const updateSettings = useStore((s) => s.updateSettings);
  const defaultDocType = useStore((s) => s.defaultDocType);
  const defaultStatus = useStore((s) => s.defaultStatus);
  const corkColumns = useStore((s) => s.corkColumns);
  const corkShowSynopsis = useStore((s) => s.corkShowSynopsis);
  const corkShowStatus = useStore((s) => s.corkShowStatus);
  const corkCardSize = useStore((s) => s.corkCardSize);
  const lang = useStore((s) => s.language);

  const [boardMode, setBoardMode] = useState<BoardMode>('grid');
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [dropColumn, setDropColumn] = useState<Status | null>(null);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Status | 'All'>('All');
  const [labelFilter, setLabelFilter] = useState<Label | 'All'>('All');
  const [query, setQuery] = useState('');
  const [targetFolderId, setTargetFolderId] = useState<string>('');
  const [visibleLimit, setVisibleLimit] = useState(60);

  useEffect(() => {
    setVisibleLimit(60);
  }, [filter, labelFilter, query, boardMode, currentProject?.id]);

  const minW = corkCardSize === 'sm' ? 175 : corkCardSize === 'lg' ? 305 : 230;
  const gridStyle = corkColumns > 0
    ? { gridTemplateColumns: `repeat(${corkColumns}, minmax(0, 1fr))` }
    : { gridTemplateColumns: `repeat(auto-fill, minmax(${minW}px, 1fr))` };

  const folders = useMemo(() => {
    if (!currentProject) return [] as Node[];
    const list: Node[] = [];
    const walk = (nodes: Node[]) => {
      for (const n of nodes) {
        if (n.kind === 'folder') {
          list.push(n);
          walk(n.children);
        }
      }
    };
    walk(currentProject.binder);
    return list;
  }, [currentProject]);

  const allDocs = useMemo(
    () => (currentProject ? flattenDocuments(currentProject.binder) : []),
    [currentProject],
  );

  const docs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allDocs.filter((d) => {
      if (filter !== 'All' && d.status !== filter) return false;
      if (labelFilter !== 'All' && d.label !== labelFilter) return false;
      if (q) {
        const hay = `${displayTitle(d, lang)} ${d.synopsis} ${d.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allDocs, filter, labelFilter, query, lang]);

  const swimlanes = useMemo(() => {
    if (!currentProject || boardMode !== 'swimlanes') return [] as Array<{ id: string; title: string; docs: Node[] }>;
    const allowed = new Set(docs.map((d) => d.id));
    const lanes: Array<{ id: string; title: string; docs: Node[] }> = [];
    const rootDocs: Node[] = [];

    for (const top of currentProject.binder) {
      if (top.kind === 'folder') {
        const childDocs = flattenDocuments(top.children).filter((d) => allowed.has(d.id));
        if (childDocs.length > 0 || !query.trim()) {
          lanes.push({ id: top.id, title: displayTitle(top, lang) || translate(lang, 'Без названия'), docs: childDocs });
        }
      } else if (allowed.has(top.id)) {
        rootDocs.push(top);
      }
    }
    if (rootDocs.length > 0) {
      lanes.unshift({ id: '__root__', title: translate(lang, 'Корень рукописи'), docs: rootDocs });
    }
    return lanes;
  }, [currentProject, boardMode, docs, query, lang]);

  if (!currentProject) return null;

  const openInEditor = (node: Node) => {
    selectNode(node);
    setView('editor');
  };

  const onDropCard = (targetId: string, kanbanStatus?: Status) => {
    if (dragId) {
      if (boardMode === 'kanban' && kanbanStatus) {
        updateNode(dragId, { status: kanbanStatus });
      }
      if (dragId !== targetId) moveNode(dragId, targetId);
    }
    setDragId(null);
    setDropTargetId(null);
    setDropColumn(null);
  };

  const onDropKanbanColumn = (st: Status) => {
    if (dragId) {
      updateNode(dragId, { status: st });
    }
    setDragId(null);
    setDropTargetId(null);
    setDropColumn(null);
  };

  const addScene = (statusOverride?: Status, folderIdOverride?: string | null) => {
    const node: Node = {
      id: uid('doc'),
      title: markDefaultTitle('Новая сцена'),
      kind: 'document',
      docType: safeDocType(defaultDocType),
      content: '',
      synopsis: '',
      notes: '',
      status: statusOverride ?? safeStatus(defaultStatus),
      label: 'none',
      include: true,
      wordTarget: 0,
      tags: [],
      comments: [],
      snapshots: [],
      children: [],
      origin: '',
    };
    const parentId =
      folderIdOverride !== undefined
        ? folderIdOverride
        : targetFolderId || null;
    addChild(parentId, node);
  };

  const renderCard = (doc: Node, idx: number, compact = false, kanbanStatus?: Status) => {
    const wc = nodeOwnWordCount(doc);
    const pct = doc.wordTarget > 0 ? Math.min(100, Math.round((wc / doc.wordTarget) * 100)) : 0;

    return (
      <div
        key={doc.id}
        draggable={editingCardId !== doc.id}
        onDragStart={() => setDragId(doc.id)}
        onDragEnd={() => { setDragId(null); setDropTargetId(null); setDropColumn(null); }}
        onDragOver={(e) => {
          e.preventDefault();
          if (dragId && dragId !== doc.id) setDropTargetId(doc.id);
        }}
        onDragLeave={() => setDropTargetId((cur) => (cur === doc.id ? null : cur))}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onDropCard(doc.id, kanbanStatus);
        }}
        onClick={() => openInEditor(doc)}
        className={`card cursor-pointer flex flex-col gap-2 transition-all hover:shadow-md border-t-4 ${LABEL_TOP_BORDER[doc.label]} ${LABEL_TINT[doc.label]} ${
          dragId === doc.id ? 'opacity-40' : ''
        } ${dropTargetId === doc.id ? 'ring-2 ring-accent dark:ring-dark-accent' : ''}`}
      >
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[10px] font-mono text-ink-tertiary">#{idx + 1}</span>
            <span className={`w-2 h-2 rounded-full shrink-0 ${labelColor[doc.label]}`} />
            {corkShowStatus && (
              <span className="text-[10px] uppercase tracking-wide text-ink-tertiary dark:text-dark-text-tertiary truncate">
                {statusMeta[doc.status]?.label}
              </span>
            )}
          </div>
          <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => duplicateNode(doc.id)}
              title={translate(lang, 'Дублировать')}
              className="p-1 rounded text-ink-tertiary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated"
            >
              <Copy className="w-3 h-3" />
            </button>
            <ConfirmDeleteButton onConfirm={() => deleteNode(doc.id)} />
          </div>
        </div>

        <div className="flex items-center gap-1 min-w-0">
          <input
            value={displayTitle(doc, lang)}
            onClick={(e) => e.stopPropagation()}
            onFocus={() => setEditingCardId(doc.id)}
            onBlur={() => setEditingCardId((cur) => (cur === doc.id ? null : cur))}
            onChange={(e) => updateNode(doc.id, { title: e.target.value })}
            placeholder={translate(lang, 'Без названия')}
            className="font-semibold text-sm leading-snug bg-transparent border-none outline-none flex-1 min-w-0"
          />
          <span className="text-[10px] font-mono px-1 py-0.2 rounded bg-paper-elevated/80 dark:bg-dark-elevated/80 text-ink-tertiary shrink-0">
            .{getNodeFileExt(doc)}
          </span>
        </div>

        {corkShowSynopsis && (
          <textarea
            value={doc.synopsis}
            onClick={(e) => e.stopPropagation()}
            onFocus={() => setEditingCardId(doc.id)}
            onBlur={() => setEditingCardId((cur) => (cur === doc.id ? null : cur))}
            onChange={(e) => updateNode(doc.id, { synopsis: e.target.value })}
            placeholder={translate(lang, 'Синопсис сцены...')}
            rows={compact ? 2 : 3}
            className="text-xs text-ink-secondary dark:text-dark-text-secondary bg-transparent border-none outline-none resize-none w-full"
          />
        )}

        {doc.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {doc.tags.slice(0, 4).map((tg) => (
              <span key={tg} className="text-[10px] px-1.5 py-0.5 rounded-full bg-paper-elevated dark:bg-dark-elevated text-ink-secondary dark:text-dark-text-secondary">
                #{tg}
              </span>
            ))}
          </div>
        )}

        {doc.wordTarget > 0 && (
          <div className="h-1 rounded-full bg-paper-elevated dark:bg-dark-elevated overflow-hidden" title={`${wc} / ${doc.wordTarget}`}>
            <div className="h-full bg-accent dark:bg-dark-accent" style={{ width: `${pct}%` }} />
          </div>
        )}

        <div className="flex items-center justify-between mt-auto pt-1.5 gap-1 border-t border-border-light/50 dark:border-dark-border/50">
          <select
            value={doc.status}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => updateNode(doc.id, { status: e.target.value as Status })}
            className="text-[11px] bg-transparent border-none outline-none cursor-pointer"
          >
            {statuses.map((s) => (
              <option key={s} value={s}>
                {statusMeta[s].label}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            <select
              value={doc.label}
              onChange={(e) => updateNode(doc.id, { label: e.target.value as Label })}
              title={translate(lang, 'Метка')}
              className="text-[11px] bg-transparent border-none outline-none cursor-pointer"
            >
              {labels.map((l) => (
                <option key={l} value={l}>
                  {l === 'none' ? '—' : translate(lang, labelNames[l])}
                </option>
              ))}
            </select>
            <span className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary whitespace-nowrap tabular-nums">
              {wc} {translate(lang, 'слов')}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div data-tutorial="corkboard-view" className="h-full flex flex-col bg-paper dark:bg-dark-bg">
      {/* Toolbar */}
      <div className="p-3 border-b border-border-light dark:border-dark-border flex items-center gap-2 flex-wrap bg-paper-surface/60 dark:bg-dark-surface/60">
        {/* View mode toggle */}
        <div className="flex items-center rounded-lg border border-border-light dark:border-dark-border p-0.5 bg-paper dark:bg-dark-bg">
          {(
            [
              { id: 'grid' as const, label: 'Сетка', icon: LayoutGrid },
              { id: 'kanban' as const, label: 'Канбан', icon: Columns },
              { id: 'swimlanes' as const, label: 'По главам', icon: Rows },
            ]
          ).map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                onClick={() => setBoardMode(m.id)}
                className={`px-2 py-1 rounded-md text-xs flex items-center gap-1 transition-colors ${
                  boardMode === m.id
                    ? 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-medium'
                    : 'text-ink-secondary hover:text-ink dark:hover:text-dark-text'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{translate(lang, m.label)}</span>
              </button>
            );
          })}
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-ink-tertiary absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={translate(lang, 'Поиск сцен...')}
            className="input text-xs pl-7 py-1 w-40"
          />
        </div>

        {/* Status filters (hidden in Kanban where all columns are shown) */}
        {boardMode !== 'kanban' && (
          <div className="flex items-center gap-1 flex-wrap">
            <button
              onClick={() => setFilter('All')}
              className={`px-2 py-1 rounded-md text-xs ${filter === 'All' ? 'bg-accent/15 text-accent dark:text-dark-accent font-medium' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}
            >
              {translate(lang, 'Все')}
            </button>
            {statuses.map((s) => (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className={`px-2 py-1 rounded-md text-xs flex items-center gap-1 ${filter === s ? 'bg-accent/15 text-accent dark:text-dark-accent font-medium' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}
              >
                <span className={`w-2 h-2 rounded-full ${statusMeta[s].color}`} />
                <span className="hidden lg:inline">{statusMeta[s].label}</span>
              </button>
            ))}
          </div>
        )}

        {/* Label filter */}
        <select
          value={labelFilter}
          onChange={(e) => setLabelFilter(e.target.value as Label | 'All')}
          className="input text-xs py-1 w-auto"
          title={translate(lang, 'Фильтр по метке')}
        >
          <option value="All">{translate(lang, 'Все метки')}</option>
          {labels.filter((l) => l !== 'none').map((l) => (
            <option key={l} value={l}>{translate(lang, labelNames[l])}</option>
          ))}
        </select>

        <div className="flex-1" />

        {/* Card size & synopsis toggle */}
        {boardMode !== 'kanban' && (
          <div className="flex items-center gap-1">
            {(['sm', 'md', 'lg'] as const).map((sz) => (
              <button
                key={sz}
                onClick={() => updateSettings({ corkCardSize: sz })}
                className={`px-1.5 py-0.5 rounded text-[11px] uppercase ${corkCardSize === sz ? 'bg-accent/15 text-accent dark:text-dark-accent font-semibold' : 'text-ink-tertiary hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}
              >
                {sz}
              </button>
            ))}
          </div>
        )}
        <button
          onClick={() => updateSettings({ corkShowSynopsis: !corkShowSynopsis })}
          className="p-1.5 rounded-md hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary"
          title={translate(lang, 'Показать / скрыть синопсис')}
        >
          {corkShowSynopsis ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
        </button>

        {folders.length > 0 && (
          <select
            value={targetFolderId}
            onChange={(e) => setTargetFolderId(e.target.value)}
            className="input text-xs py-1 max-w-[140px]"
            title={translate(lang, 'Папка для новой сцены')}
          >
            <option value="">{translate(lang, 'В корень')}</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>{displayTitle(f, lang)}</option>
            ))}
          </select>
        )}

        <button onClick={() => addScene()} className="text-xs px-2.5 py-1.5 rounded-md bg-accent text-white dark:bg-dark-accent dark:text-dark-bg flex items-center gap-1 font-medium">
          <Plus className="w-3.5 h-3.5" /> {translate(lang, 'Сцена')}
        </button>
      </div>

      {/* Main Content */}
      {boardMode === 'kanban' ? (
        <div className="flex-1 overflow-x-auto overflow-y-hidden p-4 flex gap-3">
          {statuses.map((st) => {
            const colDocs = docs.filter((d) => d.status === st);
            const colWords = colDocs.reduce((acc, d) => acc + nodeOwnWordCount(d), 0);
            return (
              <div
                key={st}
                onDragOver={(e) => { e.preventDefault(); setDropColumn(st); }}
                onDragLeave={() => setDropColumn((c) => (c === st ? null : c))}
                onDrop={(e) => { e.preventDefault(); onDropKanbanColumn(st); }}
                className={`w-72 shrink-0 flex flex-col rounded-xl border bg-paper-surface/70 dark:bg-dark-surface/70 transition-colors ${
                  dropColumn === st
                    ? 'border-accent dark:border-dark-accent ring-2 ring-accent/25'
                    : 'border-border-light dark:border-dark-border'
                }`}
              >
                <div className="px-3 py-2.5 border-b border-border-light dark:border-dark-border flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full ${statusMeta[st].color}`} />
                    <span className="text-xs font-semibold truncate">{statusMeta[st].label}</span>
                    <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-paper-elevated dark:bg-dark-elevated text-ink-tertiary">
                      {colDocs.length}
                    </span>
                  </div>
                  <button
                    onClick={() => addScene(st)}
                    className="p-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary"
                    title={translate(lang, 'Добавить сцену в колонку')}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 space-y-2.5">
                  {colDocs.map((doc, idx) => renderCard(doc, idx, true, st))}
                  {colDocs.length === 0 && (
                    <div className="text-center py-8 text-xs text-ink-tertiary">
                      {translate(lang, 'Перетащите карточку сюда')}
                    </div>
                  )}
                </div>
                <div className="px-3 py-1.5 border-t border-border-light/60 dark:border-dark-border/60 text-[11px] text-ink-tertiary text-right">
                  {colWords} {translate(lang, 'слов')}
                </div>
              </div>
            );
          })}
        </div>
      ) : boardMode === 'swimlanes' ? (
        <div className="flex-1 overflow-auto custom-scrollbar p-4 space-y-6">
          {swimlanes.map((lane) => (
            <div key={lane.id} className="space-y-2.5">
              <div className="flex items-center justify-between border-b border-border-light dark:border-dark-border pb-1.5">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold">{lane.title}</h3>
                  <span className="text-xs text-ink-tertiary">
                    ({lane.docs.length} · {lane.docs.reduce((s, d) => s + nodeOwnWordCount(d), 0)} {translate(lang, 'слов')})
                  </span>
                </div>
                <button
                  onClick={() => addScene(undefined, lane.id === '__root__' ? null : lane.id)}
                  className="text-xs px-2 py-0.5 rounded bg-accent/10 text-accent dark:text-dark-accent flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> {translate(lang, 'Сцена')}
                </button>
              </div>
              {lane.docs.length === 0 ? (
                <div className="text-xs text-ink-tertiary py-2">{translate(lang, 'В этой главе пока нет сцен.')}</div>
              ) : (
                <div className="grid gap-3" style={gridStyle}>
                  {lane.docs.map((doc, idx) => renderCard(doc, idx))}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div
          className="flex-1 overflow-auto custom-scrollbar p-4"
          onScroll={(e) => {
            const el = e.currentTarget;
            if (el.scrollTop + el.clientHeight > el.scrollHeight - 400 && visibleLimit < docs.length) {
              setVisibleLimit((v) => v + 60);
            }
          }}
        >
          {docs.length === 0 ? (
            <div className="h-full flex items-center justify-center text-ink-secondary dark:text-dark-text-secondary text-sm">
              {translate(lang, 'Нет сцен. Создайте документы в Binder или нажмите «Сцена».')}
            </div>
          ) : (
            <>
              <div className="grid gap-4" style={gridStyle}>
                {docs.slice(0, visibleLimit).map((doc, idx) => renderCard(doc, idx))}
              </div>
              {visibleLimit < docs.length && (
                <div className="text-center mt-4">
                  <button onClick={() => setVisibleLimit((v) => v + 90)} className="btn btn-secondary text-xs">
                    {translate(lang, 'Показать ещё')} ({docs.length - visibleLimit})
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
