import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '../store/useStore';
import { countWords, displayTitle, displayTitleStr, DOC_TYPES, findNodeInTree, flattenDocuments, nodeOwnWordCount, projectWordCount, uid } from '../utils/nodes';
import { extractLinks, findUnlinkedMentions, normalizeTitle } from '../utils/graph';
import { computeWordDiff } from '../utils/wordDiff';
import { ChevronDown, ChevronRight, Camera, RotateCcw, GitCompare, Trash2, Link2, ArrowDownLeft, ArrowUpRight, Check, Plus, X, FilePlus2, AlertCircle, Star, Layers } from 'lucide-react';
import {
  OBJECT_TYPES,
  PROPERTY_PRESET_PACKS,
  addPropertyDef,
  applyPresetPack,
  inferDefaultObjectType,
  loadProjectProperties,
  removePropertyDef,
  saveProjectProperties,
  setDocObjectType,
  setDocPropertyValue,
  type ObjectTypeId,
  type ProjectPropertiesStore,
  type PropertyKind,
} from '../utils/customProperties';
import type { DocType, Status, Snapshot } from '../types';
import { t, formatDateTime } from '../i18n';
import { showConfirm } from '../utils/dialog';
import { COMMON_DOC_EXTENSIONS, classifyExtension, describeNodeFileType, formatFileSize, getNodeFileExt } from '../utils/fileTypes';
import { contextMenuManager, copyTextToClipboard } from '../core/ContextMenuManager';
import { getAllProjectLabels } from '../utils/customLabels';
import { CustomLabelManager } from './CustomLabelManager';

const DOC_TYPE_LABELS: Record<DocType, string> = {
  prose: 'Проза',
  poem: 'Стихи',
  prosePoem: 'Верлибр',
  screenplay: 'Сценарий',
  stage: 'Пьеса',
  comic: 'Комикс',
  game: 'Игровой сценарий',
  podcast: 'Подкаст',
  essay: 'Эссе',
  letter: 'Письмо',
  markdown: 'Markdown',
};

function Section({ id, title, open, onToggle, children }: {
  id: string;
  title: string;
  open: boolean;
  onToggle: (id: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-border-light dark:border-dark-border last:border-b-0">
      <button
        onClick={() => onToggle(id)}
        className="w-full px-4 py-3 flex items-center justify-between hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
      >
        <span className="font-medium text-sm">{title}</span>
        {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
      </button>
      {open && <div className="px-4 pb-4">{children}</div>}
    </div>
  );
}

export function Inspector() {
  const currentNode = useStore((s) => s.currentNode);
  const projectId = useStore((s) => s.currentProject?.id ?? null);
  const customLabels = useStore((s) => s.currentProject?.customLabels);
  const binderStructureVersion = useStore((s) => s.binderStructureVersion);
  const dirtyVersion = useStore((s) => s.dirtyVersion);
  const updateNode = useStore((s) => s.updateNode);
  const addChild = useStore((s) => s.addChild);
  const selectNode = useStore((s) => s.selectNode);
  const jumpTo = useStore((s) => s.jumpTo);
  const lang = useStore((s) => s.language);
  const [openSections, setOpenSections] = useState<Set<string>>(
    new Set(['general', 'properties', 'synopsis', 'comments', 'notes', 'links'])
  );
  const [propsStore, setPropsStore] = useState<ProjectPropertiesStore>(() =>
    loadProjectProperties(useStore.getState().currentProject?.id),
  );
  const [newPropName, setNewPropName] = useState('');
  const [newPropKind, setNewPropKind] = useState<PropertyKind>('text');

  useEffect(() => {
    setPropsStore(loadProjectProperties(projectId));
  }, [projectId]);

  const commitProps = (next: ProjectPropertiesStore) => {
    setPropsStore(next);
    saveProjectProperties(projectId, next);
  };
  const [diffModal, setDiffModal] = useState<{ snapA: Snapshot; snapB: Snapshot | null; mode: 'inline' | 'side' } | null>(null);

  useEffect(() => {
    if (!diffModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDiffModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [diffModal]);
  const [snapLabel, setSnapLabel] = useState('');
  const [commentFilter, setCommentFilter] = useState<'all' | 'open'>('all');
  const [newCommentText, setNewCommentText] = useState('');
  const [tagsDraft, setTagsDraft] = useState('');
  const [tagsFocused, setTagsFocused] = useState(false);

  const joinedTags = currentNode ? currentNode.tags.join(', ') : '';

  const allDocs = useMemo(() => {
    void binderStructureVersion;
    void projectId;
    const b = useStore.getState().currentProject?.binder;
    return b ? flattenDocuments(b) : [];
  }, [binderStructureVersion, projectId]);
  const docById = useMemo(() => new Map(allDocs.map((d) => [d.id, d])), [allDocs]);

  const projectTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of allDocs) {
      for (const tg of d.tags) counts.set(tg, (counts.get(tg) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 16)
      .map(([tg]) => tg);
  }, [allDocs]);

  const linksOpen = openSections.has('links');
  const [linkStats, setLinkStats] = useState<{
    outgoing: typeof allDocs;
    unresolved: string[];
    backlinks: typeof allDocs;
    unlinked: ReturnType<typeof findUnlinkedMentions>;
  }>({ outgoing: [], unresolved: [], backlinks: [], unlinked: [] });

  // Debounced & deferred link/backlink scan so selecting or typing in a 20,000-doc project has 0ms lag!
  useEffect(() => {
    const binder = useStore.getState().currentProject?.binder;
    if (!linksOpen || !currentNode || currentNode.kind !== 'document' || currentNode.mediaKind === 'artboard' || !binder) {
      setLinkStats({ outgoing: [], unresolved: [], backlinks: [], unlinked: [] });
      return;
    }
    let cancelled = false;
    const delay = allDocs.length > 500 ? 420 : 220;
    const timer = setTimeout(() => {
      if (cancelled) return;
      const latestBinder = useStore.getState().currentProject?.binder;
      if (!latestBinder) return;
      const liveDocs = flattenDocuments(latestBinder);
      const byNorm = new Map<string, (typeof liveDocs)[number]>();
      for (let i = 0; i < liveDocs.length; i++) {
        const d = liveDocs[i];
        byNorm.set(normalizeTitle(displayTitleStr(d.title, lang)), d);
        byNorm.set(normalizeTitle(d.title), d);
      }
      const curNorm = normalizeTitle(displayTitleStr(currentNode.title, lang));
      const curRawNorm = normalizeTitle(currentNode.title);

      const outSeen = new Set<string>();
      const unresolvedSeen = new Set<string>();
      const outgoing: typeof liveDocs = [];
      const unresolved: string[] = [];
      for (const rawTarget of extractLinks(currentNode.content)) {
        const norm = normalizeTitle(rawTarget);
        const targetDoc = byNorm.get(norm);
        if (targetDoc && targetDoc.id !== currentNode.id && !outSeen.has(targetDoc.id)) {
          outSeen.add(targetDoc.id);
          outgoing.push(targetDoc);
        } else if (!targetDoc && rawTarget.trim() && !unresolvedSeen.has(norm)) {
          unresolvedSeen.add(norm);
          unresolved.push(rawTarget.trim());
        }
      }

      const backlinks: typeof liveDocs = [];
      for (let i = 0; i < liveDocs.length; i++) {
        const d = liveDocs[i];
        if (d.id === currentNode.id || d.mediaKind === 'artboard' || !d.content || d.content.indexOf('[[') === -1) continue;
        const targets = extractLinks(d.content);
        for (let j = 0; j < targets.length; j++) {
          const tn = normalizeTitle(targets[j]);
          if (tn === curNorm || tn === curRawNorm) {
            backlinks.push(d);
            break;
          }
        }
      }

      const localizedNode = { ...currentNode, title: displayTitleStr(currentNode.title, lang) };
      // Skip expensive whole-vault regex scan on massive projects (> 1500 docs) to preserve 0ms responsiveness
      const unlinked = liveDocs.length <= 1500 ? findUnlinkedMentions(latestBinder, localizedNode, 15) : [];
      if (!cancelled) setLinkStats({ outgoing, unresolved, backlinks, unlinked });
    }, delay);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [linksOpen, currentNode?.id, currentNode?.title, currentNode?.content, currentNode?.kind, allDocs.length, dirtyVersion, lang]);

  useEffect(() => {
    setDiffModal(null);
  }, [currentNode?.id]);

  useEffect(() => {
    if (!tagsFocused) {
      setTagsDraft(joinedTags);
    }
  }, [currentNode?.id, joinedTags, tagsFocused]);

  if (!currentNode) {
    return (
      <div className="h-full flex items-center justify-center p-8 text-center text-ink-secondary dark:text-dark-text-secondary" data-tutorial="inspector">
        <p className="text-sm">{t(lang, 'Выберите документ чтобы увидеть его свойства')}</p>
      </div>
    );
  }

  const toggleSection = (section: string) => {
    const newSections = new Set(openSections);
    if (newSections.has(section)) {
      newSections.delete(section);
    } else {
      newSections.add(section);
    }
    setOpenSections(newSections);
  };

  const commitTags = (raw: string) => {
    const parsed = Array.from(new Set(raw.split(',').map((item) => item.trim()).filter(Boolean)));
    updateNode(currentNode.id, { tags: parsed });
  };

  const statuses: Status[] = ['idea', 'plan', 'draft', 'revision', 'done'];
  const statusLabels: Record<Status, string> = {
    idea: t(lang, '💡 Идея'),
    plan: t(lang, '📋 План'),
    draft: t(lang, '✍️ Черновик'),
    revision: t(lang, '🔄 Правка'),
    done: t(lang, '✅ Готово')
  };

  const labelColors: Record<string, string> = {
    none: 'bg-gray-200 dark:bg-gray-700',
    red: 'bg-red-500',
    orange: 'bg-orange-500',
    gold: 'bg-yellow-500',
    green: 'bg-green-500',
    blue: 'bg-blue-500',
    violet: 'bg-purple-500'
  };

  const isFolder = currentNode.kind === 'folder';
  const isArtboard = currentNode.mediaKind === 'artboard';
  const folderChildrenDocs = isFolder ? flattenDocuments(currentNode.children) : [];
  const words = isFolder ? projectWordCount(currentNode.children) : nodeOwnWordCount(currentNode);
  const folderTargetSum = isFolder ? folderChildrenDocs.reduce((s, d) => s + (d.wordTarget || 0), 0) : currentNode.wordTarget;
  const readingMinutes = words === 0 ? 0 : Math.ceil(words / 200);
  const linesCount = isArtboard || currentNode.content.length === 0 ? 0 : currentNode.content.split('\n').length;
  const visibleComments = currentNode.comments.filter((c) => (commentFilter === 'open' ? !c.resolved : true));

  const addQuickTag = (tg: string) => {
    if (currentNode.tags.includes(tg)) return;
    const next = [...currentNode.tags, tg];
    updateNode(currentNode.id, { tags: next });
    setTagsDraft(next.join(', '));
  };

  const removeTag = (tg: string) => {
    const next = currentNode.tags.filter((x) => x !== tg);
    updateNode(currentNode.id, { tags: next });
    setTagsDraft(next.join(', '));
  };

  const createLinkedDoc = (title: string) => {
    const newDoc = {
      id: uid('doc'),
      title,
      kind: 'document' as const,
      docType: 'prose' as const,
      status: 'idea' as const,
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
      origin: 'wikilink',
    };
    addChild(null, newDoc);
    selectNode(newDoc);
  };

  const linkAllMentions = () => {
    const targetLabel = displayTitle(currentNode, lang);
    if (!targetLabel.trim()) return;
    const escaped = targetLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu');
    for (const m of linkStats.unlinked) {
      const liveBinder = useStore.getState().currentProject?.binder;
      const sourceDoc = liveBinder ? findNodeInTree(liveBinder, m.sourceId) : null;
      if (!sourceDoc) continue;
      const parts = sourceDoc.content.split(/(\[\[[^\]\n]*\]\])/g);
      let replaced = false;
      for (let i = 0; i < parts.length; i += 2) {
        if (re.test(parts[i])) {
          parts[i] = parts[i].replace(re, `[[${targetLabel}]]`);
          replaced = true;
          break;
        }
      }
      if (replaced) updateNode(sourceDoc.id, { content: parts.join('') });
    }
  };

  return (
    <div className="h-full overflow-y-auto custom-scrollbar bg-paper-surface dark:bg-dark-surface" data-tutorial="inspector">
      {/* Header */}
      <div className="p-4 border-b border-border-light dark:border-dark-border">
        <h2 className="font-semibold">{t(lang, 'Свойства')}</h2>
      </div>

      {/* General */}
      <Section id="general" open={openSections.has('general')} onToggle={toggleSection} title={t(lang, 'Основное')}>
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1.5 text-ink-secondary dark:text-dark-text-secondary">
              {t(lang, 'Заголовок')}
            </label>
            <input
              type="text"
              value={displayTitle(currentNode, lang)}
              onChange={(e) => updateNode(currentNode.id, { title: e.target.value })}
              className="input text-sm"
              placeholder={t(lang, 'Заголовок документа')}
            />
          </div>

          {currentNode.kind === 'document' && (() => {
            if (currentNode.mediaKind === 'artboard') {
              return (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-ink-secondary dark:text-dark-text-secondary">
                    {t(lang, 'Формат файла')}
                  </label>
                  <div className="input text-xs flex items-center justify-between gap-2 bg-paper-surface/70 dark:bg-dark-surface/70 text-amber-600 dark:text-amber-400 font-medium">
                    <span className="truncate">{t(lang, 'Графический холст')}</span>
                    <span className="text-[10px] opacity-80 shrink-0">{t(lang, 'Без расширения до экспорта')}</span>
                  </div>
                </div>
              );
            }
            const ft = describeNodeFileType(currentNode);
            return (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <label className="block text-xs font-medium mb-1.5 text-ink-secondary dark:text-dark-text-secondary">
                    {ft.isProseDoc ? t(lang, 'Тип') : t(lang, 'Формат файла')}
                  </label>
                  {ft.isProseDoc ? (
                    <select
                      aria-label={t(lang, 'Тип')}
                      value={currentNode.docType}
                      onChange={(e) => updateNode(currentNode.id, { docType: e.target.value as DocType })}
                      className="input text-sm"
                    >
                      {DOC_TYPES.map((dt) => (
                        <option key={dt} value={dt}>
                          {t(lang, DOC_TYPE_LABELS[dt])}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="input text-sm flex items-center gap-1.5 bg-paper-surface/70 dark:bg-dark-surface/70 text-accent dark:text-dark-accent font-medium truncate">
                      <span>{t(lang, ft.badge)}</span>
                      {ft.ext && <span className="font-mono text-xs opacity-75">(.{ft.ext})</span>}
                    </div>
                  )}
                </div>
                <div className="w-32 shrink-0">
                  <label className="block text-xs font-medium mb-1.5 text-ink-secondary dark:text-dark-text-secondary">
                    {t(lang, 'Расширение')}
                  </label>
                  <select
                    aria-label={t(lang, 'Расширение')}
                    value={getNodeFileExt(currentNode)}
                    onChange={(e) => {
                      const nextExt = e.target.value;
                      const info = classifyExtension(nextExt);
                      if (!currentNode.assetPath) {
                        updateNode(currentNode.id, { fileExt: nextExt, mimeType: info.mimeType, mediaKind: info.mediaKind });
                      } else {
                        updateNode(currentNode.id, { fileExt: nextExt, mimeType: info.mimeType });
                      }
                    }}
                    className="input text-sm font-mono"
                  >
                    {!COMMON_DOC_EXTENSIONS.includes(getNodeFileExt(currentNode) as typeof COMMON_DOC_EXTENSIONS[number]) && getNodeFileExt(currentNode) && (
                      <option value={getNodeFileExt(currentNode)}>.{getNodeFileExt(currentNode)}</option>
                    )}
                    {COMMON_DOC_EXTENSIONS.map((ex) => (
                      <option key={ex} value={ex}>.{ex}</option>
                    ))}
                  </select>
                </div>
              </div>
              {currentNode.assetPath && (
                <div className="text-[11px] px-2.5 py-1.5 rounded-lg bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border text-ink-tertiary flex items-center justify-between gap-2">
                  <span className="truncate font-mono">{currentNode.mimeType || classifyExtension(getNodeFileExt(currentNode)).mimeType}</span>
                  <span className="tabular-nums shrink-0">{formatFileSize(currentNode.fileSize)}</span>
                </div>
              )}
            </div>
            );
          })()}

          <div>
            <label className="block text-xs font-medium mb-1.5 text-ink-secondary dark:text-dark-text-secondary">
              {t(lang, 'Статус')}
            </label>
            <select
              aria-label={t(lang, 'Статус')}
              value={currentNode.status}
              onChange={(e) => updateNode(currentNode.id, { status: e.target.value as Status })}
              className="input text-sm"
            >
              {statuses.map(status => (
                <option key={status} value={status}>
                  {statusLabels[status]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-medium text-ink-secondary dark:text-dark-text-secondary">
                {t(lang, 'Метка')}
              </label>
              <span className="text-[11px] text-ink-tertiary truncate max-w-[140px]" data-i18n-ignore>
                {getAllProjectLabels(customLabels, lang, true).find((l) => l.id === currentNode.label)?.name ?? '—'}
              </span>
            </div>
            <div className="flex gap-2 flex-wrap items-center">
              {getAllProjectLabels(customLabels, lang, true).map((lbl) => {
                const isSelected = currentNode.label === lbl.id;
                const builtinCls = lbl.builtin ? labelColors[lbl.id as keyof typeof labelColors] : '';
                return (
                  <button
                    key={lbl.id}
                    type="button"
                    onClick={() => updateNode(currentNode.id, { label: lbl.id })}
                    className={`w-8 h-8 rounded-lg transition-all ${builtinCls ?? ''} ${
                      isSelected
                        ? 'ring-2 ring-offset-2 ring-accent dark:ring-dark-accent'
                        : 'opacity-55 hover:opacity-100'
                    }`}
                    style={!lbl.builtin ? { backgroundColor: lbl.color } : undefined}
                    title={lbl.id === 'none' ? t(lang, 'Без метки') : lbl.name}
                  />
                );
              })}
              <CustomLabelManager
                compact
                align="right"
                onCreated={(created) => updateNode(currentNode.id, { label: created.id })}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-ink-secondary dark:text-dark-text-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={currentNode.include}
              onChange={(e) => updateNode(currentNode.id, { include: e.target.checked })}
              className="rounded"
            />
            <span>{t(lang, 'Включить при экспорте')}</span>
          </label>

          {currentNode.kind === 'document' && !isArtboard && (
            <div>
              <label className="block text-xs font-medium mb-1.5 text-ink-secondary dark:text-dark-text-secondary">
                {t(lang, 'Цель по словам')}
              </label>
              <input
                type="number"
                value={currentNode.wordTarget || ''}
                onChange={(e) => updateNode(currentNode.id, { wordTarget: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                className="input text-sm"
                placeholder="1000"
                min="0"
              />
              {currentNode.wordTarget > 0 && (() => {
                const pct = Math.min(100, Math.round((words / currentNode.wordTarget) * 100));
                return (
                  <div className="mt-2">
                    <div className="flex justify-between text-[11px] text-ink-secondary dark:text-dark-text-secondary mb-1">
                      <span>{t(lang, 'Прогресс')}</span>
                      <span>{words} / {currentNode.wordTarget} ({pct}%)</span>
                    </div>
                    <div className="h-2 rounded-full bg-paper-elevated dark:bg-dark-elevated overflow-hidden">
                      <div className="h-full bg-accent dark:bg-dark-accent transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium mb-1.5 text-ink-secondary dark:text-dark-text-secondary">
              {t(lang, 'Теги')}
            </label>
            {currentNode.tags.length > 0 && (
              <div className="flex flex-wrap gap-1 mb-2">
                {currentNode.tags.map((tg) => (
                  <span
                    key={tg}
                    onContextMenu={(e) => {
                      contextMenuManager.openFromEvent(
                        e,
                        [
                          { id: 'tag-copy', label: t(lang, 'Копировать тег'), onSelect: () => { void copyTextToClipboard(`#${tg}`); } },
                          { id: 'tag-del', label: t(lang, 'Удалить тег'), icon: Trash2, danger: true, onSelect: () => removeTag(tg) },
                        ],
                        { title: `#${tg}` },
                      );
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-accent/12 text-accent dark:bg-dark-accent/15 dark:text-dark-accent"
                  >
                    #{tg}
                    <button type="button" aria-label={t(lang, 'Удалить')} onClick={() => removeTag(tg)} className="hover:text-red-500"><X className="w-2.5 h-2.5" /></button>
                  </span>
                ))}
              </div>
            )}
            <input
              type="text"
              value={tagsDraft}
              onFocus={() => setTagsFocused(true)}
              onChange={(e) => {
                setTagsDraft(e.target.value);
                commitTags(e.target.value);
              }}
              onBlur={() => {
                setTagsFocused(false);
                commitTags(tagsDraft);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitTags(tagsDraft);
                  (e.target as HTMLInputElement).blur();
                }
              }}
              className="input text-sm"
              placeholder={t(lang, 'тег1, тег2, тег3')}
            />
            {projectTags.filter((tg) => !currentNode.tags.includes(tg)).length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1.5">
                {projectTags.filter((tg) => !currentNode.tags.includes(tg)).slice(0, 8).map((tg) => (
                  <button
                    key={`sug-${tg}`}
                    type="button"
                    onClick={() => addQuickTag(tg)}
                    className="text-[10px] px-1.5 py-0.5 rounded border border-border-light dark:border-dark-border hover:border-accent text-ink-secondary dark:text-dark-text-secondary"
                  >
                    + #{tg}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </Section>

      {/* Synopsis */}
      <Section id="synopsis" open={openSections.has('synopsis')} onToggle={toggleSection} title={t(lang, 'Краткое содержание')}>
        <textarea
          value={currentNode.synopsis}
          onChange={(e) => updateNode(currentNode.id, { synopsis: e.target.value })}
          className="textarea text-sm"
          rows={4}
          placeholder={t(lang, 'Краткое описание этой сцены или главы...')}
        />
      </Section>

      {/* Margin Comments */}
      {!isFolder && (
        <Section
          id="comments"
          open={openSections.has('comments')}
          onToggle={toggleSection}
          title={`${t(lang, 'Комментарии')} (${currentNode.comments.filter((c) => !c.resolved).length})`}
        >
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCommentFilter('all')}
                className={`px-2 py-0.5 rounded ${commentFilter === 'all' ? 'bg-accent/15 text-accent dark:text-dark-accent font-medium' : 'text-ink-secondary'}`}
              >
                {t(lang, 'Все')} ({currentNode.comments.length})
              </button>
              <button
                type="button"
                onClick={() => setCommentFilter('open')}
                className={`px-2 py-0.5 rounded ${commentFilter === 'open' ? 'bg-accent/15 text-accent dark:text-dark-accent font-medium' : 'text-ink-secondary'}`}
              >
                {t(lang, 'Открытые')} ({currentNode.comments.filter((c) => !c.resolved).length})
              </button>
            </div>

            {visibleComments.length === 0 ? (
              <div className="text-ink-tertiary">{t(lang, 'Нет комментариев на полях')}</div>
            ) : (
              <div className="space-y-2">
                {visibleComments.map((c) => (
                  <div
                    key={c.id}
                    onContextMenu={(e) => {
                      contextMenuManager.openFromEvent(
                        e,
                        [
                          {
                            id: 'cm-copy',
                            label: t(lang, 'Копировать комментарий'),
                            onSelect: () => { void copyTextToClipboard(c.body || c.quote); },
                          },
                          {
                            id: 'cm-resolve',
                            label: c.resolved ? t(lang, 'Открыть снова') : t(lang, 'Отметить решённым'),
                            icon: Check,
                            onSelect: () =>
                              updateNode(currentNode.id, {
                                comments: currentNode.comments.map((x) => (x.id === c.id ? { ...x, resolved: !x.resolved } : x)),
                              }),
                          },
                          { type: 'separator' },
                          {
                            id: 'cm-delete',
                            label: t(lang, 'Удалить комментарий'),
                            icon: Trash2,
                            danger: true,
                            onSelect: () =>
                              updateNode(currentNode.id, {
                                comments: currentNode.comments.filter((x) => x.id !== c.id),
                              }),
                          },
                        ],
                        { title: t(lang, 'Комментарий') },
                      );
                    }}
                    className={`p-2.5 rounded-lg border border-border-light/70 dark:border-dark-border/70 bg-paper dark:bg-dark-bg space-y-1.5 ${c.resolved ? 'opacity-60' : ''}`}
                  >
                    {c.quote && (
                      <button
                        type="button"
                        onClick={() => {
                          const idx = currentNode.content.indexOf(c.quote);
                          if (idx >= 0) jumpTo(currentNode.id, idx, idx + c.quote.length);
                        }}
                        className="block w-full text-left italic text-[11px] text-accent dark:text-dark-accent border-l-2 border-accent pl-2 line-clamp-2 hover:underline"
                      >
                        «{c.quote}»
                      </button>
                    )}
                    <div className={`leading-relaxed ${c.resolved ? 'line-through' : ''}`}>{c.body}</div>
                    <div className="flex items-center justify-end gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateNode(currentNode.id, {
                            comments: currentNode.comments.map((x) => (x.id === c.id ? { ...x, resolved: !x.resolved } : x)),
                          })
                        }
                        className="px-1.5 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated hover:text-emerald-600 flex items-center gap-1"
                        title={c.resolved ? t(lang, 'Открыть снова') : t(lang, 'Решено')}
                      >
                        <Check className="w-3 h-3" />
                        <span>{c.resolved ? t(lang, 'Открыть') : t(lang, 'Готово')}</span>
                      </button>
                      <button
                        type="button"
                        aria-label={t(lang, 'Удалить')}
                        onClick={() =>
                          updateNode(currentNode.id, {
                            comments: currentNode.comments.filter((x) => x.id !== c.id),
                          })
                        }
                        className="p-1 text-ink-tertiary hover:text-red-500"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-1.5 pt-1">
              <input
                value={newCommentText}
                onChange={(e) => setNewCommentText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newCommentText.trim()) {
                    updateNode(currentNode.id, {
                      comments: [...currentNode.comments, { id: uid('note'), quote: '', body: newCommentText.trim(), resolved: false }],
                    });
                    setNewCommentText('');
                  }
                }}
                placeholder={t(lang, 'Новая заметка правки...')}
                className="input text-xs flex-1 py-1"
              />
              <button
                type="button"
                disabled={!newCommentText.trim()}
                onClick={() => {
                  if (!newCommentText.trim()) return;
                  updateNode(currentNode.id, {
                    comments: [...currentNode.comments, { id: uid('note'), quote: '', body: newCommentText.trim(), resolved: false }],
                  });
                  setNewCommentText('');
                }}
                className="p-1.5 rounded-lg bg-accent/15 text-accent dark:text-dark-accent disabled:opacity-40"
                title={t(lang, 'Добавить комментарий')}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </Section>
      )}

      {/* Object Type & Custom Properties */}
      {!isFolder && (
        <Section id="properties" open={openSections.has('properties')} onToggle={toggleSection} title={t(lang, 'Тип объекта и свойства')}>
          {(() => {
            const docMeta = propsStore.docs[currentNode.id];
            const objType = docMeta?.objectType ?? inferDefaultObjectType(currentNode);
            const curProject = useStore.getState().currentProject;
            const relTargets = [
              ...(curProject?.characters ?? []).map((c) => ({ id: `char:${c.id}`, label: c.name })),
              ...(curProject?.places ?? []).map((p) => ({ id: `place:${p.id}`, label: p.name })),
              ...(curProject?.artifacts ?? []).map((a) => ({ id: `art:${a.id}`, label: a.name })),
            ];
            return (
              <div className="space-y-2.5 text-xs">
                <div className="flex flex-wrap gap-1">
                  {OBJECT_TYPES.map((ot) => {
                    const active = objType === ot.id;
                    return (
                      <button
                        key={ot.id}
                        type="button"
                        onClick={() => commitProps(setDocObjectType(propsStore, currentNode.id, ot.id as ObjectTypeId))}
                        className={`px-2 py-0.5 rounded-full border text-[11px] flex items-center gap-1 transition-colors ${
                          active
                            ? 'border-accent dark:border-dark-accent bg-accent/15 text-accent dark:text-dark-accent font-semibold'
                            : 'border-border-light dark:border-dark-border text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
                        }`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: ot.color }} />
                        <span>{t(lang, ot.label)}</span>
                      </button>
                    );
                  })}
                </div>

                {propsStore.schema.length === 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] text-ink-tertiary">{t(lang, 'Быстрые наборы свойств:')}</div>
                    <div className="flex flex-wrap gap-1">
                      {PROPERTY_PRESET_PACKS.map((pk) => (
                        <button
                          key={pk.id}
                          type="button"
                          onClick={() => commitProps(applyPresetPack(propsStore, pk.id))}
                          className="px-2 py-1 rounded-lg bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/15 text-[11px] flex items-center gap-1"
                        >
                          <Layers className="w-3 h-3 text-accent dark:text-dark-accent" />
                          <span>{t(lang, pk.label)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {propsStore.schema.map((def) => {
                  const val = docMeta?.values?.[def.id];
                  return (
                    <div key={def.id} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-ink-secondary">
                        <span className="font-medium truncate">{def.name}</span>
                        <button
                          type="button"
                          onClick={() => commitProps(removePropertyDef(propsStore, def.id))}
                          className="text-ink-tertiary hover:text-red-500 p-0.5"
                          title={t(lang, 'Удалить свойство')}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                      {def.kind === 'checkbox' ? (
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) => commitProps(setDocPropertyValue(propsStore, currentNode.id, def.id, e.target.checked))}
                            className="accent-accent"
                          />
                          <span>{val ? t(lang, 'Да') : t(lang, 'Нет')}</span>
                        </label>
                      ) : def.kind === 'rating' ? (
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => commitProps(setDocPropertyValue(propsStore, currentNode.id, def.id, val === n ? 0 : n))}
                              className="p-0.5"
                            >
                              <Star className={`w-4 h-4 ${(typeof val === 'number' && val >= n) ? 'fill-amber-400 text-amber-400' : 'text-ink-tertiary'}`} />
                            </button>
                          ))}
                        </div>
                      ) : def.kind === 'select' ? (
                        <select
                          value={typeof val === 'string' ? val : ''}
                          onChange={(e) => commitProps(setDocPropertyValue(propsStore, currentNode.id, def.id, e.target.value))}
                          className="input text-xs py-1"
                        >
                          <option value="">—</option>
                          {(def.options ?? []).map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      ) : def.kind === 'relation' ? (
                        <select
                          value={typeof val === 'string' ? val : ''}
                          onChange={(e) => commitProps(setDocPropertyValue(propsStore, currentNode.id, def.id, e.target.value))}
                          className="input text-xs py-1"
                        >
                          <option value="">—</option>
                          {relTargets.map((rt) => (
                            <option key={rt.id} value={rt.id}>{rt.label}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type={def.kind === 'number' ? 'number' : def.kind === 'date' ? 'date' : 'text'}
                          value={val === null || val === undefined ? '' : String(val)}
                          onChange={(e) =>
                            commitProps(
                              setDocPropertyValue(
                                propsStore,
                                currentNode.id,
                                def.id,
                                def.kind === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value,
                              ),
                            )
                          }
                          className="input text-xs py-1"
                        />
                      )}
                    </div>
                  );
                })}

                <div className="flex items-center gap-1 pt-1 border-t border-border-light/60 dark:border-dark-border/60">
                  <input
                    value={newPropName}
                    onChange={(e) => setNewPropName(e.target.value)}
                    placeholder={t(lang, 'Новое свойство...')}
                    className="input text-[11px] py-1 flex-1 min-w-0"
                  />
                  <select
                    aria-label={t(lang, 'Тип свойства')}
                    value={newPropKind}
                    onChange={(e) => setNewPropKind(e.target.value as PropertyKind)}
                    className="input text-[11px] py-1 w-20"
                  >
                    <option value="text">{t(lang, 'Текст')}</option>
                    <option value="number">{t(lang, 'Число')}</option>
                    <option value="date">{t(lang, 'Дата')}</option>
                    <option value="checkbox">{t(lang, 'Флаг')}</option>
                    <option value="rating">{t(lang, 'Оценка')}</option>
                    <option value="relation">{t(lang, 'Связь')}</option>
                  </select>
                  <button
                    type="button"
                    disabled={!newPropName.trim()}
                    onClick={() => {
                      const clean = newPropName.trim();
                      if (!clean) return;
                      commitProps(addPropertyDef(propsStore, { id: uid('prop'), name: clean, kind: newPropKind }));
                      setNewPropName('');
                    }}
                    className="p-1.5 rounded-lg bg-accent/15 text-accent dark:text-dark-accent disabled:opacity-40"
                    title={t(lang, 'Добавить свойство')}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })()}
        </Section>
      )}

      {/* Notes */}
      <Section id="notes" open={openSections.has('notes')} onToggle={toggleSection} title={t(lang, 'Заметки')}>
        <textarea
          value={currentNode.notes}
          onChange={(e) => updateNode(currentNode.id, { notes: e.target.value })}
          className="textarea text-sm"
          rows={6}
          placeholder={t(lang, 'Ваши заметки к этому документу...')}
        />
      </Section>

      {/* Statistics */}
      <Section id="statistics" open={openSections.has('statistics')} onToggle={toggleSection} title={t(lang, 'Статистика')}>
        <div className="space-y-2.5 text-sm">
          {isFolder && (
            <div className="flex justify-between">
              <span className="text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Документов в папке:')}</span>
              <span className="font-medium">{folderChildrenDocs.length}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Слов:')}</span>
            <span className="font-medium">{words}</span>
          </div>
          {folderTargetSum > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Прогресс цели:')}</span>
                <span className="font-medium">{Math.min(100, Math.round((words / folderTargetSum) * 100))}% ({words}/{folderTargetSum})</span>
              </div>
              <div className="h-1.5 rounded-full bg-paper-elevated dark:bg-dark-elevated overflow-hidden">
                <div className="h-full bg-accent dark:bg-dark-accent" style={{ width: `${Math.min(100, Math.round((words / folderTargetSum) * 100))}%` }} />
              </div>
            </div>
          )}
          {!isFolder && !isArtboard && (
            <>
              <div className="flex justify-between">
                <span className="text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Символов:')}</span>
                <span className="font-medium">{currentNode.content.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Строк:')}</span>
                <span className="font-medium">{linesCount}</span>
              </div>
            </>
          )}
          <div className="flex justify-between">
            <span className="text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Время чтения:')}</span>
            <span className="font-medium">~{readingMinutes} {t(lang, 'мин')}</span>
          </div>
        </div>
      </Section>

      {/* Links & Mentions */}
      {currentNode.kind === 'document' && (
        <Section id="links" open={openSections.has('links')} onToggle={toggleSection} title={t(lang, 'Связи и упоминания')}>
          <div className="space-y-3 text-xs">
            <div>
              <div className="flex items-center gap-1 text-ink-secondary dark:text-dark-text-secondary font-medium mb-1">
                <ArrowDownLeft className="w-3.5 h-3.5" />
                <span>{t(lang, 'Входящие ({n})', { n: linkStats.backlinks.length })}</span>
              </div>
              {linkStats.backlinks.length === 0 ? (
                <div className="text-ink-tertiary">{t(lang, 'Нет')}</div>
              ) : (
                <div className="space-y-0.5">
                  {linkStats.backlinks.map((doc) => (
                    <button
                      key={`in-${doc.id}`}
                      onClick={() => selectNode(doc)}
                      className="block w-full text-left truncate px-1.5 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-accent dark:text-dark-accent"
                    >
                      {displayTitle(doc, lang)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center gap-1 text-ink-secondary dark:text-dark-text-secondary font-medium mb-1">
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>{t(lang, 'Исходящие ({n})', { n: linkStats.outgoing.length })}</span>
              </div>
              {linkStats.outgoing.length === 0 ? (
                <div className="text-ink-tertiary">{t(lang, 'Нет')}</div>
              ) : (
                <div className="space-y-0.5">
                  {linkStats.outgoing.map((doc) => (
                    <button
                      key={`out-${doc.id}`}
                      onClick={() => selectNode(doc)}
                      className="block w-full text-left truncate px-1.5 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-accent dark:text-dark-accent"
                    >
                      {displayTitle(doc, lang)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {linkStats.unresolved.length > 0 && (
              <div>
                <div className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium mb-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>{t(lang, 'Несозданные ссылки ({n})', { n: linkStats.unresolved.length })}</span>
                </div>
                <div className="space-y-1">
                  {linkStats.unresolved.map((target) => (
                    <div key={`unres-${target}`} className="flex items-center justify-between gap-1 px-1.5 py-1 rounded bg-amber-500/8">
                      <span className="truncate">[[{target}]]</span>
                      <button
                        type="button"
                        onClick={() => createLinkedDoc(target)}
                        className="px-1.5 py-0.5 rounded bg-accent/15 text-accent dark:text-dark-accent hover:bg-accent/25 flex items-center gap-0.5 shrink-0"
                        title={t(lang, 'Создать документ')}
                      >
                        <FilePlus2 className="w-3 h-3" />
                        <span>{t(lang, 'Создать')}</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between gap-1 mb-1">
                <div className="flex items-center gap-1 text-ink-secondary dark:text-dark-text-secondary font-medium">
                  <Link2 className="w-3.5 h-3.5" />
                  <span>{t(lang, 'Несвязанные упоминания ({n})', { n: linkStats.unlinked.length })}</span>
                </div>
                {linkStats.unlinked.length > 1 && (
                  <button
                    type="button"
                    onClick={linkAllMentions}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-accent/12 text-accent dark:text-dark-accent hover:bg-accent/20"
                  >
                    {t(lang, 'Связать все')}
                  </button>
                )}
              </div>
              {linkStats.unlinked.length === 0 ? (
                <div className="text-ink-tertiary">{t(lang, 'Нет')}</div>
              ) : (
                <div className="space-y-1.5">
                  {linkStats.unlinked.map((m) => {
                    const sourceDoc = docById.get(m.sourceId);
                    const targetLabel = displayTitle(currentNode, lang);
                    const linkMention = () => {
                      const liveBinder = useStore.getState().currentProject?.binder;
                      const freshDoc = liveBinder ? findNodeInTree(liveBinder, m.sourceId) : null;
                      if (!freshDoc || !targetLabel.trim()) return;
                      const escaped = targetLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                      const re = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu');
                      const parts = freshDoc.content.split(/(\[\[[^\]\n]*\]\])/g);
                      let replaced = false;
                      for (let i = 0; i < parts.length; i += 2) {
                        if (re.test(parts[i])) {
                          parts[i] = parts[i].replace(re, `[[${targetLabel}]]`);
                          replaced = true;
                          break;
                        }
                      }
                      if (replaced) {
                        updateNode(freshDoc.id, { content: parts.join('') });
                      }
                    };
                    return (
                      <div key={`un-${m.sourceId}`} className="p-2 rounded bg-paper dark:bg-dark-bg border border-border-light/60 dark:border-dark-border/60">
                        <div className="flex items-center justify-between gap-1 mb-0.5">
                          <button
                            onClick={() => { if (sourceDoc) selectNode(sourceDoc); }}
                            className="font-medium truncate hover:text-accent dark:hover:text-dark-accent text-left"
                          >
                            {m.sourceTitle}
                          </button>
                          <button
                            onClick={linkMention}
                            className="px-1.5 py-0.5 rounded bg-accent/10 text-accent dark:text-dark-accent hover:bg-accent/20 shrink-0"
                          >
                            {t(lang, 'Связать')}
                          </button>
                        </div>
                        <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary line-clamp-2">{m.snippet}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Local Mini-Graph */}
            {(linkStats.outgoing.length > 0 || linkStats.backlinks.length > 0) && (() => {
              const neighbors = Array.from(
                new Map([...linkStats.outgoing, ...linkStats.backlinks].map((d) => [d.id, d])).values(),
              ).slice(0, 8);
              const cx = 120;
              const cy = 64;
              const rx = 86;
              const ry = 42;
              return (
                <div className="pt-2 border-t border-border-light/60 dark:border-dark-border/60">
                  <div className="text-[11px] font-medium text-ink-secondary mb-1">{t(lang, 'Локальный граф')}</div>
                  <svg viewBox="0 0 240 128" className="w-full h-32 rounded-lg bg-paper dark:bg-dark-bg border border-border-light/60 dark:border-dark-border/60">
                    {neighbors.map((nb, idx) => {
                      const ang = (idx / neighbors.length) * Math.PI * 2 - Math.PI / 2;
                      const nx = cx + Math.cos(ang) * rx;
                      const ny = cy + Math.sin(ang) * ry;
                      const isOut = linkStats.outgoing.some((o) => o.id === nb.id);
                      return (
                        <g key={nb.id} className="cursor-pointer" onClick={() => selectNode(nb)}>
                          <line x1={cx} y1={cy} x2={nx} y2={ny} stroke={isOut ? 'var(--color-accent, #7c5c3e)' : '#64748b'} strokeOpacity="0.45" strokeWidth="1.2" />
                          <circle cx={nx} cy={ny} r="6" fill={isOut ? 'var(--color-accent, #7c5c3e)' : '#64748b'} />
                          <text x={nx} y={ny + 14} fontSize="8" textAnchor="middle" fill="currentColor" opacity="0.8">
                            {displayTitle(nb, lang).slice(0, 12)}
                          </text>
                        </g>
                      );
                    })}
                    <circle cx={cx} cy={cy} r="9" fill="var(--color-accent, #7c5c3e)" />
                    <circle cx={cx} cy={cy} r="12" fill="none" stroke="var(--color-accent, #7c5c3e)" strokeOpacity="0.35" strokeWidth="2" />
                  </svg>
                </div>
              );
            })()}
          </div>
        </Section>
      )}

      {/* Snapshots */}
      {!isFolder && !isArtboard && (
      <Section id="snapshots" open={openSections.has('snapshots')} onToggle={toggleSection} title={t(lang, 'Снимки')}>
        <div className="space-y-3">
          {currentNode.snapshots.length === 0 ? (
            <p className="text-sm text-ink-tertiary dark:text-dark-text-tertiary">
              {t(lang, 'Нет сохранённых снимков')}
            </p>
          ) : (
            <div className="space-y-2">
              {currentNode.snapshots.map((snapshot) => {
                const snapWords = countWords(snapshot.content);
                const delta = words - snapWords;
                return (
                  <div key={snapshot.id} className="p-3 rounded-lg bg-paper dark:bg-dark-bg">
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <div className="font-medium text-sm truncate">{snapshot.label}</div>
                      <button
                        onClick={() => updateNode(currentNode.id, {
                          snapshots: currentNode.snapshots.filter((s) => s.id !== snapshot.id),
                        })}
                        className="p-1 text-ink-tertiary hover:text-red-500 rounded"
                        title={t(lang, 'Удалить снимок')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-xs text-ink-tertiary dark:text-dark-text-tertiary mb-2 flex items-center justify-between">
                      <span>{formatDateTime(lang, snapshot.created)}</span>
                      <span className={`font-mono ${delta > 0 ? 'text-emerald-600 dark:text-emerald-400' : delta < 0 ? 'text-red-500' : ''}`}>
                        {snapWords} {t(lang, 'слов')} ({delta >= 0 ? `+${delta}` : delta})
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setDiffModal({ snapA: snapshot, snapB: null, mode: 'inline' })}
                        className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated flex items-center gap-1 hover:bg-accent/10"
                      >
                        <GitCompare className="w-3 h-3" /> {t(lang, 'Сравнить')}
                      </button>
                      <button
                        onClick={async () => {
                          if (await showConfirm(t(lang, 'Восстановить этот снимок? Текущий текст будет заменён.'), undefined, { danger: true, confirmLabel: t(lang, 'Подтвердить') })) {
                            updateNode(currentNode.id, { content: snapshot.content });
                            setDiffModal(null);
                          }
                        }}
                        className="text-xs px-2 py-1 rounded bg-accent/10 text-accent dark:text-dark-accent flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" /> {t(lang, 'Восстановить')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex gap-1.5">
            <input
              value={snapLabel}
              onChange={(e) => setSnapLabel(e.target.value)}
              placeholder={t(lang, 'Название снимка (необязательно)...')}
              className="input text-xs flex-1 py-1.5"
            />
          </div>
          <button
            onClick={() => {
              const snap = {
                id: uid('snap'),
                label: snapLabel.trim() || t(lang, 'Снимок {date}', { date: formatDateTime(lang, new Date()) }),
                content: currentNode.content,
                created: new Date().toISOString(),
              };
              updateNode(currentNode.id, { snapshots: [...currentNode.snapshots, snap] });
              setSnapLabel('');
            }}
            className="btn btn-secondary w-full text-sm flex items-center justify-center gap-2"
          >
            <Camera className="w-4 h-4" />
            {t(lang, 'Создать снимок')}
          </button>
        </div>
      </Section>
      )}

      {/* Word-Level Snapshot Diff Modal */}
      {diffModal && (() => {
        const beforeText = diffModal.snapA.content;
        const afterText = diffModal.snapB ? diffModal.snapB.content : currentNode.content;
        const wordDiff = computeWordDiff(beforeText, afterText);
        const modal = (
          <div
            className="fixed inset-x-0 bottom-0 z-[10065] bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
            style={{ top: 'var(--titlebar-h, 0px)' }}
            onMouseDown={(e) => { if (e.target === e.currentTarget) setDiffModal(null); }}
          >
            <div className="bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border rounded-2xl shadow-2xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden">
              <div className="px-5 py-3 border-b border-border-light dark:border-dark-border flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <GitCompare className="w-4 h-4 text-accent dark:text-dark-accent" />
                  <span>{diffModal.snapA.label} → {diffModal.snapB ? diffModal.snapB.label : t(lang, 'Текущая версия')}</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">+{wordDiff.addedWords}</span>
                  <span className="px-2 py-0.5 rounded bg-red-500/15 text-red-700 dark:text-red-300">−{wordDiff.removedWords}</span>
                  {currentNode.snapshots.length > 1 && (
                    <select
                      value={diffModal.snapB?.id ?? '__current__'}
                      onChange={(e) => {
                        const target = e.target.value === '__current__' ? null : currentNode.snapshots.find((s) => s.id === e.target.value) ?? null;
                        setDiffModal((m) => (m ? { ...m, snapB: target } : m));
                      }}
                      className="input text-xs py-1"
                    >
                      <option value="__current__">{t(lang, 'Текущая версия')}</option>
                      {currentNode.snapshots.filter((s) => s.id !== diffModal.snapA.id).map((s) => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                  )}
                  <button
                    onClick={() => setDiffModal((m) => (m ? { ...m, mode: m.mode === 'inline' ? 'side' : 'inline' } : m))}
                    className="px-2.5 py-1 rounded bg-paper-elevated dark:bg-dark-elevated text-xs font-medium"
                  >
                    {diffModal.mode === 'inline' ? t(lang, 'Рядом') : t(lang, 'В одну колонку')}
                  </button>
                  <button onClick={() => setDiffModal(null)} className="p-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto p-5 text-sm leading-relaxed">
                {diffModal.mode === 'inline' ? (
                  <div className="whitespace-pre-wrap font-serif">
                    {wordDiff.segments.length === 0 ? (
                      <div className="text-ink-tertiary">{t(lang, 'Нет различий')}</div>
                    ) : (
                      wordDiff.segments.map((seg, i) => (
                        <span
                          key={i}
                          className={
                            seg.type === 'add'
                              ? 'bg-emerald-500/20 text-emerald-900 dark:text-emerald-200 rounded px-0.5'
                              : seg.type === 'del'
                                ? 'bg-red-500/20 text-red-900 dark:text-red-200 line-through rounded px-0.5'
                                : ''
                          }
                        >
                          {seg.text}
                        </span>
                      ))
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-serif">
                    <div className="p-3 rounded-xl bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border whitespace-pre-wrap">
                      <div className="text-xs font-sans font-semibold mb-2 text-ink-secondary">{diffModal.snapA.label}</div>
                      {wordDiff.segments.filter((s) => s.type !== 'add').map((seg, i) => (
                        <span key={i} className={seg.type === 'del' ? 'bg-red-500/20 text-red-800 dark:text-red-200 rounded px-0.5' : ''}>{seg.text}</span>
                      ))}
                    </div>
                    <div className="p-3 rounded-xl bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border whitespace-pre-wrap">
                      <div className="text-xs font-sans font-semibold mb-2 text-ink-secondary">{diffModal.snapB ? diffModal.snapB.label : t(lang, 'Текущая версия')}</div>
                      {wordDiff.segments.filter((s) => s.type !== 'del').map((seg, i) => (
                        <span key={i} className={seg.type === 'add' ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 rounded px-0.5' : ''}>{seg.text}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
        return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
      })()}
    </div>
  );
}
