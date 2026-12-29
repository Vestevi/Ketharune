import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../../store/useStore';
import type { Node, Plotline, Beat, Status } from '../../types';
import {
  nodeOwnWordCount,
  statusMeta,
  labelColor,
  uid,
  safeDocType,
  safeStatus,
  displayTitle,
  markDefaultTitle,
  flattenDocuments,
} from '../../utils/nodes';
import {
  downloadTextFile,
  exportBinderToCsv,
  exportBinderToMarkdown,
  exportBinderToOpml,
} from '../../utils/exportOutline';
import {
  Plus,
  FolderPlus,
  ChevronUp,
  ChevronDown,
  CornerDownRight,
  CornerDownLeft,
  ChevronsUpDown,
  Download,
  ExternalLink,
  Search,
  Folder,
  FileText,
} from 'lucide-react';
import { ConfirmDeleteButton } from '../ConfirmDeleteButton';
import { getNodeFileExt } from '../../utils/fileTypes';
import { t } from '../../i18n';
import { useVirtualWindow } from '../VirtualList';
import { contextMenuManager } from '../../core/ContextMenuManager';
import { buildNodeContextMenu } from '../../utils/contextMenus';
import { getAllProjectLabels, getLabelColorHex, resolveLabel } from '../../utils/customLabels';

const STATUSES: Status[] = ['idea', 'plan', 'draft', 'revision', 'done'];

export function OutlineView() {
  const currentProject = useStore((s) => s.currentProject);
  const updateNode = useStore((s) => s.updateNode);
  const updateProject = useStore((s) => s.updateProject);
  const selectNode = useStore((s) => s.selectNode);
  const setView = useStore((s) => s.setView);
  const outlineShowWords = useStore((s) => s.outlineShowWords);
  const outlineShowSynopsis = useStore((s) => s.outlineShowSynopsis);
  const addChild = useStore((s) => s.addChild);
  const reparent = useStore((s) => s.reparent);
  const moveToRoot = useStore((s) => s.moveToRoot);
  const deleteNode = useStore((s) => s.deleteNode);
  const swapSibling = useStore((s) => s.swapSibling);
  const defaultDocType = useStore((s) => s.defaultDocType);
  const defaultStatus = useStore((s) => s.defaultStatus);
  const lang = useStore((s) => s.language);

  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<Status | 'all'>('all');
  const [actFilter, setActFilter] = useState<number>(0);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showExportMenu) return;
    const onDown = (e: PointerEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as globalThis.Node)) {
        setShowExportMenu(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowExportMenu(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [showExportMenu]);

  const allDocs = useMemo(
    () => (currentProject ? flattenDocuments(currentProject.binder) : []),
    [currentProject],
  );
  const docById = useMemo(() => new Map(allDocs.map((d) => [d.id, d])), [allDocs]);

  // Bottom-up subtree word rollup so folders show total words of their scenes
  const subtreeWords = useMemo(() => {
    const map = new Map<string, number>();
    const walk = (list: Node[]): number => {
      let sum = 0;
      for (const n of list) {
        const w = n.kind === 'folder' ? walk(n.children) : nodeOwnWordCount(n);
        map.set(n.id, w);
        sum += w;
      }
      return sum;
    };
    if (currentProject?.binder) walk(currentProject.binder);
    return map;
  }, [currentProject?.binder]);

  const flatRows = useMemo(() => {
    if (!currentProject) return [] as Array<{ node: Node; depth: number; siblings: Node[]; index: number; hasChildren: boolean; isCollapsed: boolean }>;
    const q = query.trim().toLowerCase();
    const out: Array<{ node: Node; depth: number; siblings: Node[]; index: number; hasChildren: boolean; isCollapsed: boolean }> = [];

    const matches = (n: Node): boolean => {
      const okStatus = statusFilter === 'all' || (n.kind === 'document' && n.status === statusFilter);
      const okQuery = !q || displayTitle(n, lang).toLowerCase().includes(q) || n.synopsis.toLowerCase().includes(q);
      if (okStatus && okQuery) return true;
      return n.children.some((c) => matches(c));
    };

    const walk = (list: Node[], depth: number) => {
      for (let i = 0; i < list.length; i++) {
        const node = list[i];
        if ((q || statusFilter !== 'all') && !matches(node)) continue;
        const hasChildren = node.children.length > 0;
        const isCollapsed = collapsed.has(node.id) && !q && statusFilter === 'all';
        out.push({ node, depth, siblings: list, index: i, hasChildren, isCollapsed });
        if (hasChildren && !isCollapsed) walk(node.children, depth + 1);
      }
    };
    walk(currentProject.binder, 0);
    return out;
  }, [currentProject, collapsed, query, statusFilter, lang]);

  const rowHeight = outlineShowSynopsis ? 58 : 38;
  const { containerRef: outlineRef, onScroll: onOutlineScroll, range: outlineRange } = useVirtualWindow(flatRows.length, rowHeight, 12);

  if (!currentProject) return null;

  const toggle = (id: string) => {
    const next = new Set(collapsed);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setCollapsed(next);
  };

  const toggleAll = () => {
    const allFolderIds: string[] = [];
    const walk = (list: Node[]) => {
      for (const n of list) {
        if (n.children.length > 0) {
          allFolderIds.push(n.id);
          walk(n.children);
        }
      }
    };
    walk(currentProject.binder);
    if (collapsed.size > 0) setCollapsed(new Set());
    else setCollapsed(new Set(allFolderIds));
  };

  const open = (n: Node) => {
    selectNode(n);
    setView('editor');
  };

  const makeNode = (kind: 'document' | 'folder'): Node => ({
    id: uid(kind === 'folder' ? 'folder' : 'doc'),
    title: markDefaultTitle(kind === 'folder' ? 'Новая папка' : 'Новый документ'),
    kind,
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
  });

  const removeNode = (id: string) => {
    deleteNode(id);
    if (collapsed.has(id)) {
      const next = new Set(collapsed); next.delete(id); setCollapsed(next);
    }
  };

  const renderFlatRow = (row: { node: Node; depth: number; siblings: Node[]; index: number; hasChildren: boolean; isCollapsed: boolean }) => {
    const { node, depth, siblings, index, hasChildren, isCollapsed } = row;
    const prev = siblings[index - 1];
    const isRoot = depth === 0;
    const isFolder = node.kind === 'folder';
    const wc = subtreeWords.get(node.id) ?? 0;
    const pct = node.wordTarget > 0 ? Math.min(100, Math.round((wc / node.wordTarget) * 100)) : 0;

    return (
      <div
        key={node.id}
        onContextMenu={(e) => {
          contextMenuManager.openFromEvent(
            e,
            buildNodeContextMenu(node, lang, {
              onCreateDocInside: (pid) => addChild(pid, makeNode('document')),
              onCreateFolderInside: (pid) => addChild(pid, makeNode('folder')),
              showMoveUpDown: true,
            }),
            { title: displayTitle(node, lang) || t(lang, 'Без названия') },
          );
        }}
        className={`flex items-start gap-2 px-2 py-1.5 hover:bg-paper-elevated dark:hover:bg-dark-elevated rounded-md group border-b border-border-light/40 dark:border-dark-border/40 ${!node.include && !isFolder ? 'opacity-55' : ''}`}
        style={{ paddingLeft: depth * 16 + 6 }}
      >
        <button
          onClick={() => hasChildren && toggle(node.id)}
          className={`w-4 text-xs mt-1 shrink-0 ${hasChildren ? '' : 'invisible'}`}
        >
          {isCollapsed ? '▸' : '▾'}
        </button>

        {isFolder ? (
          <Folder className="w-3.5 h-3.5 mt-1 text-accent dark:text-dark-accent shrink-0" />
        ) : (
          <FileText className="w-3.5 h-3.5 mt-1 text-ink-tertiary shrink-0" />
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <input
              value={displayTitle(node, lang)}
              onChange={(e) => updateNode(node.id, { title: e.target.value })}
              placeholder={t(lang, 'Без названия')}
              className="text-sm font-medium bg-transparent border-none outline-none flex-1 min-w-0 focus:text-accent dark:focus:text-dark-accent"
            />
            {!isFolder && (
              <span className="text-[10px] font-mono px-1 py-0.2 rounded bg-paper-elevated dark:bg-dark-elevated text-ink-tertiary shrink-0">
                .{getNodeFileExt(node)}
              </span>
            )}
            {!isFolder && (
              <button
                onClick={() => open(node)}
                title={t(lang, 'Открыть в редакторе')}
                className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-accent/15 text-accent dark:text-dark-accent transition-opacity"
              >
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
          </div>
          {!isFolder && outlineShowSynopsis && (
            <input
              value={node.synopsis}
              onChange={(e) => updateNode(node.id, { synopsis: e.target.value })}
              placeholder={t(lang, 'Краткое содержание...')}
              className="w-full text-xs bg-transparent border-none outline-none text-ink-secondary dark:text-dark-text-secondary mt-0.5"
            />
          )}
        </div>

        {/* Tabular inline controls */}
        <div className="flex items-center gap-2 shrink-0 pt-0.5 text-[11px]">
          {!isFolder && (
            <>
              <select
                value={node.status}
                onChange={(e) => updateNode(node.id, { status: e.target.value as Status })}
                className="bg-transparent border border-transparent hover:border-border-light dark:hover:border-dark-border rounded px-1 py-0.5 text-[11px] cursor-pointer outline-none"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{t(lang, statusMeta[s].label)}</option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  const allIds = getAllProjectLabels(currentProject?.customLabels, lang, true).map((l) => l.id);
                  const nextIdx = (allIds.indexOf(node.label) + 1) % allIds.length;
                  updateNode(node.id, { label: allIds[nextIdx] });
                }}
                title={`${t(lang, 'Сменить метку')}: ${resolveLabel(node.label, currentProject?.customLabels, lang).name}`}
                className="p-1 rounded hover:bg-paper dark:hover:bg-dark-bg"
              >
                <span
                  className={`block w-2.5 h-2.5 rounded-full ${labelColor[node.label] ?? ''}`}
                  style={
                    !labelColor[node.label]
                      ? { backgroundColor: getLabelColorHex(node.label, currentProject?.customLabels) ?? '#71717a' }
                      : undefined
                  }
                />
              </button>

              <input
                type="number"
                min={0}
                step={100}
                value={node.wordTarget || ''}
                onChange={(e) => updateNode(node.id, { wordTarget: Math.max(0, Number(e.target.value) || 0) })}
                placeholder={t(lang, 'Цель')}
                title={t(lang, 'Целевое число слов')}
                className="w-16 text-right bg-transparent border border-transparent hover:border-border-light dark:hover:border-dark-border rounded px-1 py-0.5 text-[11px] tabular-nums outline-none"
              />

              <input
                type="checkbox"
                checked={node.include}
                onChange={(e) => updateNode(node.id, { include: e.target.checked })}
                title={t(lang, 'Включить в экспорт')}
                className="accent-accent cursor-pointer"
              />
            </>
          )}

          {outlineShowWords && (
            <div className="w-20 text-right">
              <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary tabular-nums">
                {wc} {t(lang, 'слов')}
              </div>
              {node.wordTarget > 0 && !isFolder && (
                <div className="h-1 mt-0.5 rounded-full bg-paper-elevated dark:bg-dark-elevated overflow-hidden">
                  <div className="h-full bg-accent dark:bg-dark-accent" style={{ width: `${pct}%` }} />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Structural row actions */}
        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity pt-0.5">
          {isFolder && (
            <button onClick={() => addChild(node.id, makeNode('document'))} title={t(lang, 'Добавить дочерний')} className="p-0.5 rounded hover:bg-paper dark:hover:bg-dark-bg"><Plus className="w-3.5 h-3.5" /></button>
          )}
          <button onClick={() => swapSibling(node.id, -1)} disabled={index === 0} title={t(lang, 'Выше')} className="p-0.5 rounded hover:bg-paper dark:hover:bg-dark-bg disabled:opacity-30"><ChevronUp className="w-3.5 h-3.5" /></button>
          <button onClick={() => swapSibling(node.id, 1)} disabled={index === siblings.length - 1} title={t(lang, 'Ниже')} className="p-0.5 rounded hover:bg-paper dark:hover:bg-dark-bg disabled:opacity-30"><ChevronDown className="w-3.5 h-3.5" /></button>
          <button onClick={() => prev && prev.kind === 'folder' && reparent(node.id, prev.id)} disabled={!prev || prev.kind !== 'folder'} title={t(lang, 'Сделать вложенным')} className="p-0.5 rounded hover:bg-paper dark:hover:bg-dark-bg disabled:opacity-30"><CornerDownRight className="w-3.5 h-3.5" /></button>
          <button onClick={() => moveToRoot(node.id)} disabled={isRoot} title={t(lang, 'На верхний уровень')} className="p-0.5 rounded hover:bg-paper dark:hover:bg-dark-bg disabled:opacity-30"><CornerDownLeft className="w-3.5 h-3.5" /></button>
          <div className="hover:bg-red-500/10 rounded">
            <ConfirmDeleteButton onConfirm={() => removeNode(node.id)} />
          </div>
        </div>
      </div>
    );
  };

  const addBeat = (plot: Plotline) => {
    const beat: Beat = { id: uid('beat'), title: t(lang, 'Новый бит'), summary: '', act: actFilter || 1, storyDate: '', linkedId: '' };
    updateProject({ plotlines: currentProject.plotlines.map((p) => (p.id === plot.id ? { ...p, beats: [...p.beats, beat] } : p)) });
  };

  const updateBeat = (plotId: string, beatId: string, updates: Partial<Beat>) => {
    updateProject({
      plotlines: currentProject.plotlines.map((p) =>
        p.id === plotId ? { ...p, beats: p.beats.map((b) => (b.id === beatId ? { ...b, ...updates } : b)) } : p
      ),
    });
  };

  const moveBeat = (plot: Plotline, fromIdx: number, toIdx: number) => {
    if (fromIdx < 0 || toIdx < 0 || fromIdx >= plot.beats.length || toIdx >= plot.beats.length || fromIdx === toIdx) return;
    const beats = [...plot.beats];
    [beats[fromIdx], beats[toIdx]] = [beats[toIdx], beats[fromIdx]];
    updateProject({ plotlines: currentProject.plotlines.map((p) => (p.id === plot.id ? { ...p, beats } : p)) });
  };

  const removeBeat = (plot: Plotline, beatId: string) => {
    updateProject({ plotlines: currentProject.plotlines.map((p) => (p.id === plot.id ? { ...p, beats: p.beats.filter((b) => b.id !== beatId) } : p)) });
  };

  const addPlotline = () => {
    updateProject({ plotlines: [...currentProject.plotlines, { id: uid('plot'), title: t(lang, 'Новая линия'), color: '#d97706', beats: [] }] });
  };

  const removePlotline = (id: string) => {
    updateProject({ plotlines: currentProject.plotlines.filter((p) => p.id !== id) });
  };

  const slug = (currentProject.title || 'outline').replace(/[^\p{L}\p{N}_-]+/gu, '_');

  return (
    <div data-tutorial="outline-view" className="h-full flex flex-col lg:flex-row bg-paper dark:bg-dark-bg overflow-hidden">
      {/* Left: Tabular Manuscript Outline */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 border-b lg:border-b-0 lg:border-r border-border-light dark:border-dark-border">
        <div className="p-3 border-b border-border-light dark:border-dark-border flex items-center gap-2 flex-wrap bg-paper-surface/60 dark:bg-dark-surface/60">
          <div className="text-sm font-semibold">{t(lang, 'Структура рукописи')}</div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-ink-tertiary absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(lang, 'Фильтр...')}
              className="input text-xs pl-7 py-1 w-36"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as Status | 'all')}
            className="input text-xs py-1 w-auto"
          >
            <option value="all">{t(lang, 'Все статусы')}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{t(lang, statusMeta[s].label)}</option>
            ))}
          </select>
          <div className="flex-1" />
          <button onClick={toggleAll} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary" title={t(lang, 'Развернуть / свернуть всё')}>
            <ChevronsUpDown className="w-3.5 h-3.5" />
          </button>
          <div ref={exportMenuRef} className="relative">
            <button
              onClick={() => setShowExportMenu((v) => !v)}
              className="text-xs px-2 py-1 rounded border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-1"
            >
              <Download className="w-3 h-3" /> {t(lang, 'Экспорт')}
            </button>
            {showExportMenu && (
              <div className="absolute right-0 mt-1 w-44 rounded-lg border border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg shadow-xl z-20 p-1 text-xs">
                <button
                  onClick={() => {
                    downloadTextFile(`${slug}-outline.md`, exportBinderToMarkdown(currentProject.binder, currentProject.title), 'text/markdown;charset=utf-8');
                    setShowExportMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated"
                >
                  Markdown (.md)
                </button>
                <button
                  onClick={() => {
                    downloadTextFile(`${slug}-outline.csv`, exportBinderToCsv(currentProject.binder), 'text/csv;charset=utf-8');
                    setShowExportMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated"
                >
                  CSV (.csv)
                </button>
                <button
                  onClick={() => {
                    downloadTextFile(`${slug}-outline.opml`, exportBinderToOpml(currentProject.binder, currentProject.title), 'application/xml;charset=utf-8');
                    setShowExportMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated"
                >
                  OPML 2.0 (.opml)
                </button>
              </div>
            )}
          </div>
          <button onClick={() => addChild(null, makeNode('folder'))} className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated flex items-center gap-1">
            <FolderPlus className="w-3 h-3" /> {t(lang, 'Папка')}
          </button>
          <button onClick={() => addChild(null, makeNode('document'))} className="text-xs px-2 py-1 rounded bg-accent/15 text-accent dark:text-dark-accent flex items-center gap-1 font-medium">
            <Plus className="w-3 h-3" /> {t(lang, 'Документ')}
          </button>
        </div>

        <div ref={outlineRef} onScroll={onOutlineScroll} className="flex-1 overflow-auto custom-scrollbar p-2">
          {outlineRange.topPad > 0 && <div style={{ height: outlineRange.topPad }} />}
          {flatRows.slice(outlineRange.start, outlineRange.end).map((row) => renderFlatRow(row))}
          {outlineRange.bottomPad > 0 && <div style={{ height: outlineRange.bottomPad }} />}
        </div>
      </div>

      {/* Right: Plotlines & Linked Beats */}
      <div className="w-full lg:w-[400px] shrink-0 overflow-auto custom-scrollbar p-3 space-y-3 bg-paper-surface/40 dark:bg-dark-surface/40">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold">{t(lang, 'Сюжетные линии')}</div>
          <div className="flex items-center gap-1.5">
            <select
              value={actFilter}
              onChange={(e) => setActFilter(Number(e.target.value))}
              className="input text-[11px] py-0.5 w-auto"
            >
              <option value={0}>{t(lang, 'Все акты')}</option>
              <option value={1}>{t(lang, 'Акт 1')}</option>
              <option value={2}>{t(lang, 'Акт 2')}</option>
              <option value={3}>{t(lang, 'Акт 3')}</option>
              <option value={4}>{t(lang, 'Акт 4')}</option>
            </select>
            <button onClick={addPlotline} className="text-xs px-2 py-1 rounded bg-accent/15 text-accent dark:text-dark-accent font-medium">
              + {t(lang, 'Линия')}
            </button>
          </div>
        </div>

        {currentProject.plotlines.length === 0 && (
          <p className="text-xs text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'Нет сюжетных линий. Добавьте первую.')}</p>
        )}

        <div className="space-y-4">
          {currentProject.plotlines.map((plot) => {
            const visibleBeats = plot.beats
              .map((b, bi) => ({ b, bi }))
              .filter(({ b }) => actFilter === 0 || (b.act || 1) === actFilter);
            return (
              <div key={plot.id} className="card space-y-2.5">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={plot.color}
                    onChange={(e) => updateProject({ plotlines: currentProject.plotlines.map((p) => (p.id === plot.id ? { ...p, color: e.target.value } : p)) })}
                    title={t(lang, 'Цвет линии')}
                    className="w-4 h-4 rounded cursor-pointer bg-transparent border-none p-0"
                  />
                  <input
                    value={plot.title}
                    onChange={(e) => updateProject({ plotlines: currentProject.plotlines.map((p) => (p.id === plot.id ? { ...p, title: e.target.value } : p)) })}
                    className="flex-1 text-sm font-medium bg-transparent border-none outline-none"
                  />
                  <button onClick={() => addBeat(plot)} className="text-xs px-2 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated">
                    + {t(lang, 'Бит')}
                  </button>
                  <div className="hover:bg-red-500/10 rounded">
                    <ConfirmDeleteButton onConfirm={() => removePlotline(plot.id)} />
                  </div>
                </div>

                <div className="space-y-2.5">
                  {visibleBeats.map(({ b: beat, bi }, visIdx) => {
                    const linkedDoc = beat.linkedId ? docById.get(beat.linkedId) : undefined;
                    const prevBi = visIdx > 0 ? visibleBeats[visIdx - 1].bi : -1;
                    const nextBi = visIdx < visibleBeats.length - 1 ? visibleBeats[visIdx + 1].bi : -1;
                    return (
                      <div key={beat.id} className="pl-3 border-l-2 group/beat space-y-1" style={{ borderColor: plot.color }}>
                        <div className="flex items-start gap-1">
                          <div className="flex-1 min-w-0">
                            <input
                              value={beat.title}
                              onChange={(e) => updateBeat(plot.id, beat.id, { title: e.target.value })}
                              className="w-full text-xs font-semibold bg-transparent border-none outline-none"
                            />
                            <input
                              value={beat.summary}
                              onChange={(e) => updateBeat(plot.id, beat.id, { summary: e.target.value })}
                              placeholder={t(lang, 'Описание бита...')}
                              className="w-full text-[11px] bg-transparent border-none outline-none text-ink-secondary dark:text-dark-text-secondary"
                            />
                          </div>
                          <div className="flex items-center gap-0.5 opacity-0 group-hover/beat:opacity-100 transition-opacity">
                            <button onClick={() => moveBeat(plot, bi, prevBi)} disabled={prevBi < 0} title={t(lang, 'Выше')} className="p-0.5 rounded hover:bg-paper dark:hover:bg-dark-bg disabled:opacity-30"><ChevronUp className="w-3 h-3" /></button>
                            <button onClick={() => moveBeat(plot, bi, nextBi)} disabled={nextBi < 0} title={t(lang, 'Ниже')} className="p-0.5 rounded hover:bg-paper dark:hover:bg-dark-bg disabled:opacity-30"><ChevronDown className="w-3 h-3" /></button>
                            <div className="hover:bg-red-500/10 rounded"><ConfirmDeleteButton onConfirm={() => removeBeat(plot, beat.id)} /></div>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <select
                            value={beat.act || 1}
                            onChange={(e) => updateBeat(plot.id, beat.id, { act: Number(e.target.value) })}
                            className="bg-paper-elevated dark:bg-dark-elevated rounded px-1.5 py-0.5 outline-none"
                          >
                            <option value={1}>{t(lang, 'Акт 1')}</option>
                            <option value={2}>{t(lang, 'Акт 2')}</option>
                            <option value={3}>{t(lang, 'Акт 3')}</option>
                            <option value={4}>{t(lang, 'Акт 4')}</option>
                          </select>
                          <input
                            value={beat.storyDate || ''}
                            onChange={(e) => updateBeat(plot.id, beat.id, { storyDate: e.target.value })}
                            placeholder={t(lang, 'Дата...')}
                            className="w-20 bg-paper-elevated dark:bg-dark-elevated rounded px-1.5 py-0.5 outline-none"
                          />
                          <select
                            value={beat.linkedId || ''}
                            onChange={(e) => updateBeat(plot.id, beat.id, { linkedId: e.target.value })}
                            className="flex-1 min-w-[110px] bg-paper-elevated dark:bg-dark-elevated rounded px-1.5 py-0.5 outline-none truncate"
                          >
                            <option value="">{t(lang, 'Связать со сценой...')}</option>
                            {linkedDoc && !allDocs.slice(0, 250).some((d) => d.id === linkedDoc.id) && (
                              <option key={linkedDoc.id} value={linkedDoc.id}>{displayTitle(linkedDoc, lang)}</option>
                            )}
                            {allDocs.slice(0, 250).map((d) => (
                              <option key={d.id} value={d.id}>{displayTitle(d, lang)}</option>
                            ))}
                          </select>
                          {linkedDoc && (
                            <button
                              type="button"
                              onClick={() => open(linkedDoc)}
                              className="p-0.5 rounded text-accent dark:text-dark-accent hover:bg-accent/15"
                              title={t(lang, 'Открыть связанную сцену')}
                            >
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
