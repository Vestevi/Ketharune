import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { open } from '@tauri-apps/plugin-dialog';
import { useStore } from '../store/useStore';
import {
  ChevronRight, ChevronDown, FileText, Folder, Plus, Trash2, FilePlus, FolderPlus, Download, Pin, Copy, ChevronsUpDown, CheckSquare, Merge, X, CalendarPlus, BookmarkPlus,
  Upload, FileImage, FileAudio, FileVideo, FileCode, FileSpreadsheet, FileArchive, File, Sparkles, LayoutGrid, Hash, Pencil, Palette,
} from 'lucide-react';
import { buildTagTree, computeTagRenamePatches, type TagTreeNode } from '../utils/tagExplorer';
import { CreateFileModal } from './CreateFileModal';
import {
  BUILTIN_COLLECTIONS,
  loadSmartCollections,
  matchesCollection,
  saveSmartCollections,
  type SmartCollection,
} from '../utils/customProperties';
import type { Label, Node, Status } from '../types';
import { nodeOwnWordCount, labelColor, projectWordCount, safeDocType, safeStatus, statusMeta, displayTitle, markDefaultTitle, uid, flattenDocuments } from '../utils/nodes';
import { getAllProjectLabels, getLabelColorHex, resolveLabel } from '../utils/customLabels';
import {
  ARCHIVE_EXTS,
  SPREADSHEET_EXTS,
  classifyExtension,
  displayFileName,
  getNodeFileExt,
  getNodeMediaKind,
  splitDisplayFileNameParts,
  splitTitleAndExt,
} from '../utils/fileTypes';
import { formatNumber, t } from '../i18n';
import { showConfirm, showPrompt } from '../utils/dialog';
import { useVirtualWindow } from './VirtualList';
import { contextMenuManager } from '../core/ContextMenuManager';
import { buildNodeContextMenu } from '../utils/contextMenus';

const STATUS_DOT: Record<Status, string> = {
  idea: 'bg-yellow-400',
  plan: 'bg-blue-400',
  draft: 'bg-orange-400',
  revision: 'bg-purple-400',
  done: 'bg-emerald-500',
};

export function Binder({ onExportNode }: { onExportNode?: (node: Node) => void }) {
  const currentProject = useStore((s) => s.currentProject);
  const currentNode = useStore((s) => s.currentNode);
  const selectNode = useStore((s) => s.selectNode);
  const updateNode = useStore((s) => s.updateNode);
  const addChild = useStore((s) => s.addChild);
  const deleteNodeFromStore = useStore((s) => s.deleteNode);
  const togglePin = useStore((s) => s.togglePin);
  const duplicateNode = useStore((s) => s.duplicateNode);
  const emptyTrash = useStore((s) => s.emptyTrash);
  const moveNode = useStore((s) => s.moveNode);
  const reparent = useStore((s) => s.reparent);
  const moveToRoot = useStore((s) => s.moveToRoot);
  const importFilesToBinder = useStore((s) => s.importFilesToBinder);
  const openOrCreateDailyNote = useStore((s) => s.openOrCreateDailyNote);
  const defaultDocType = useStore((s) => s.defaultDocType);
  const defaultStatus = useStore((s) => s.defaultStatus);
  const lang = useStore((s) => s.language);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMenuWrapRef = useRef<HTMLDivElement>(null);
  const addMenuElRef = useRef<HTMLDivElement>(null);
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [addMenuPos, setAddMenuPos] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  const [showCreateFileModal, setShowCreateFileModal] = useState(false);
  const [createFileInitialMode, setCreateFileInitialMode] = useState<'file' | 'artboard'>('file');

  const updateAddMenuPosition = useCallback(() => {
    const wrap = addMenuWrapRef.current;
    if (!wrap) return;
    const btnRect = wrap.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rawTb = getComputedStyle(document.documentElement).getPropertyValue('--titlebar-h');
    const titlebarH = Number.isFinite(parseFloat(rawTb)) ? parseFloat(rawTb) : 0;
    const menuEl = addMenuElRef.current;
    const menuW = Math.min(menuEl?.offsetWidth || 232, vw - 16);
    const menuH = menuEl?.offsetHeight || 196;
    const maxHeight = Math.max(120, vh - titlebarH - 16);
    const effectiveH = Math.min(menuH, maxHeight);

    const desiredLeft = btnRect.right - menuW;
    const left = Math.max(8, Math.min(desiredLeft, vw - menuW - 8));

    const spaceBelow = vh - btnRect.bottom - 14;
    const spaceAbove = btnRect.top - titlebarH - 14;
    let top = btnRect.bottom + 6;
    if (effectiveH > spaceBelow && spaceAbove > spaceBelow) {
      top = btnRect.top - effectiveH - 6;
    }
    top = Math.max(titlebarH + 8, Math.min(top, vh - effectiveH - 8));

    setAddMenuPos({ top, left, maxHeight });
  }, []);

  useLayoutEffect(() => {
    if (!showAddMenu) {
      setAddMenuPos(null);
      return;
    }
    updateAddMenuPosition();
    const raf = requestAnimationFrame(updateAddMenuPosition);
    window.addEventListener('resize', updateAddMenuPosition);
    window.addEventListener('scroll', updateAddMenuPosition, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateAddMenuPosition);
      window.removeEventListener('scroll', updateAddMenuPosition, true);
    };
  }, [showAddMenu, updateAddMenuPosition]);

  // Close the "+" menu when clicking anywhere outside (including editor textarea, tabs, inspector, titlebar), pressing Escape, or losing window focus.
  useEffect(() => {
    if (!showAddMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as globalThis.Node;
      const inWrap = addMenuWrapRef.current?.contains(target) ?? false;
      const inMenu = addMenuElRef.current?.contains(target) ?? false;
      if (!inWrap && !inMenu) {
        setShowAddMenu(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAddMenu(false);
    };
    const onBlur = () => setShowAddMenu(false);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('blur', onBlur);
    };
  }, [showAddMenu]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<Status | 'all'>('all');
  const [activeCollectionId, setActiveCollectionId] = useState<string>('all');
  const [customCollections, setCustomCollections] = useState<SmartCollection[]>(() =>
    loadSmartCollections(useStore.getState().currentProject?.id),
  );
  useEffect(() => {
    setCustomCollections(loadSmartCollections(currentProject?.id));
    setActiveCollectionId('all');
  }, [currentProject?.id]);
  const deferredQuery = useDeferredValue(query);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [showTrash, setShowTrash] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [batchMode, setBatchMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showTagExplorer, setShowTagExplorer] = useState(false);
  const [tagFilter, setTagFilter] = useState<string | null>(null);

  const tagTree = useMemo<TagTreeNode[]>(
    () => (currentProject?.binder ? buildTagTree(currentProject.binder) : []),
    [currentProject?.binder],
  );

  const handleRenameTagGlobally = async (oldTag: string) => {
    if (!currentProject) return;
    const nextName = await showPrompt(t(lang, 'Переименовать тег во всём проекте'), oldTag);
    if (!nextName || !nextName.trim()) return;
    const patches = computeTagRenamePatches(currentProject.binder, oldTag, nextName.trim());
    for (const p of patches) {
      updateNode(p.id, { tags: p.tags });
    }
    if (tagFilter === oldTag) setTagFilter(nextName.trim().replace(/^#/, ''));
  };

  const projectBinder = currentProject?.binder;
  const deferredBinder = useDeferredValue(projectBinder);
  const totalWordCount = useMemo(
    () => (deferredBinder ? projectWordCount(deferredBinder) : 0),
    [deferredBinder],
  );

  // O(N) bottom-up subtree word rollup for folders (deferred so rapid typing never blocks on 2,000+ nodes!)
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
    if (deferredBinder) walk(deferredBinder);
    return map;
  }, [deferredBinder]);

  const pinSet = useMemo(() => new Set(currentProject?.pins || []), [currentProject?.pins]);
  const pinnedNodes = useMemo(() => {
    const pins = currentProject?.pins;
    if (!pins || pins.length === 0 || !currentProject?.binder) return [] as Node[];
    const needed = new Set(pins);
    const found = new Map<string, Node>();
    const walk = (list: Node[]) => {
      for (let i = 0; i < list.length && found.size < needed.size; i++) {
        const n = list[i];
        if (needed.has(n.id)) found.set(n.id, n);
        if (n.children.length) walk(n.children);
      }
    };
    walk(currentProject.binder);
    return pins.map((id) => found.get(id)).filter((n): n is Node => !!n);
  }, [currentProject?.pins, currentProject?.binder]);

  // Flatten visible tree nodes into a virtualizable list so 20,000+ docs render only ~35 DOM rows!
  const flatRows = useMemo(() => {
    const binder = currentProject?.binder;
    if (!binder) return [] as Array<{ node: Node; depth: number; hasChildren: boolean; isExpanded: boolean }>;
    const q = deferredQuery.trim().toLowerCase();
    const out: Array<{ node: Node; depth: number; hasChildren: boolean; isExpanded: boolean }> = [];

    if (!q && statusFilter === 'all' && activeCollectionId === 'all' && !tagFilter) {
      const walk = (list: Node[], depth: number) => {
        for (let i = 0; i < list.length; i++) {
          const n = list[i];
          const hasChildren = n.children.length > 0;
          const isExpanded = hasChildren && expandedNodes.has(n.id);
          out.push({ node: n, depth, hasChildren, isExpanded });
          if (isExpanded) walk(n.children, depth + 1);
        }
      };
      walk(binder, 0);
      return out;
    }

    const activeCollection =
      [...BUILTIN_COLLECTIONS, ...customCollections].find((c) => c.id === activeCollectionId) ?? BUILTIN_COLLECTIONS[0];

    // Filtered search mode (compute match memoized bottom-up in O(N))
    const matchMemo = new Map<string, boolean>();
    const doesMatch = (n: Node): boolean => {
      const cached = matchMemo.get(n.id);
      if (cached !== undefined) return cached;
      const statusOk = statusFilter === 'all' || (n.kind === 'document' && n.status === statusFilter);
      const tagOk = !tagFilter || (n.kind === 'document' && n.tags.some((tg) => tg === tagFilter || tg.startsWith(`${tagFilter}/`)));
      const colOk = activeCollection.id === 'all' || matchesCollection(n, activeCollection, displayTitle(n, lang));
      let ok = statusOk && tagOk && colOk && (!q || displayTitle(n, lang).toLowerCase().includes(q) || (q.length >= 2 && n.mediaKind !== 'artboard' && Boolean(n.content && n.content.toLowerCase().includes(q))));
      if (!ok && n.children.length > 0) {
        for (let i = 0; i < n.children.length; i++) {
          if (doesMatch(n.children[i])) { ok = true; break; }
        }
      }
      matchMemo.set(n.id, ok);
      return ok;
    };
    const walkFiltered = (list: Node[], depth: number) => {
      for (let i = 0; i < list.length; i++) {
        const n = list[i];
        if (!doesMatch(n)) continue;
        const hasChildren = n.children.length > 0;
        out.push({ node: n, depth, hasChildren, isExpanded: hasChildren });
        if (hasChildren) walkFiltered(n.children, depth + 1);
      }
    };
    walkFiltered(binder, 0);
    return out;
  }, [currentProject?.binder, expandedNodes, deferredQuery, statusFilter, activeCollectionId, customCollections, tagFilter, lang]);

  const { containerRef: listRef, onScroll: onListScroll, range: vRange } = useVirtualWindow(flatRows.length, 36, 12);

  if (!currentProject) return null;

  const toggleExpand = (nodeId: string) => {
    const next = new Set(expandedNodes);
    if (next.has(nodeId)) next.delete(nodeId);
    else next.add(nodeId);
    setExpandedNodes(next);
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

  const parentForNew = currentNode?.kind === 'folder' ? currentNode.id : null;

  const createNewDocument = () => {
    const node = makeNode('document');
    addChild(parentForNew, node);
    selectNode(node);
    setShowAddMenu(false);
    if (parentForNew) setExpandedNodes((s) => new Set(s).add(parentForNew));
  };

  const createNewCanvas = () => {
    const node: Node = {
      ...makeNode('document'),
      title: markDefaultTitle('Новый холст'),
      fileExt: 'canvas',
      mimeType: 'application/json',
      mediaKind: 'code',
      include: false,
      content: '{\n  "nodes": [],\n  "edges": []\n}',
    };
    addChild(parentForNew, node);
    selectNode(node);
    setShowAddMenu(false);
    if (parentForNew) setExpandedNodes((s) => new Set(s).add(parentForNew));
  };

  const createNewFolder = () => {
    const node = makeNode('folder');
    addChild(parentForNew, node);
    selectNode(node);
    setShowAddMenu(false);
    if (parentForNew) setExpandedNodes((s) => new Set(s).add(parentForNew));
  };

  const handleImportFiles = async () => {
    setShowAddMenu(false);
    try {
      const picked = await open({ multiple: true, directory: false });
      if (Array.isArray(picked) && picked.length > 0) {
        await importFilesToBinder(parentForNew, picked);
        if (parentForNew) setExpandedNodes((s) => new Set(s).add(parentForNew));
      } else if (typeof picked === 'string' && picked) {
        await importFilesToBinder(parentForNew, [picked]);
        if (parentForNew) setExpandedNodes((s) => new Set(s).add(parentForNew));
      }
    } catch {
      fileInputRef.current?.click();
    }
  };

  const renderNodeIcon = (n: Node, sizeClass = 'w-4 h-4') => {
    if (n.kind === 'folder') return <Folder className={`${sizeClass} text-accent dark:text-dark-accent flex-shrink-0`} />;
    const mk = getNodeMediaKind(n);
    const ext = getNodeFileExt(n);
    if (mk === 'artboard') return <Palette className={`${sizeClass} flex-shrink-0 text-amber-500 dark:text-amber-400`} />;
    if (mk === 'image') return <FileImage className={`${sizeClass} flex-shrink-0 text-emerald-600 dark:text-emerald-400`} />;
    if (mk === 'audio') return <FileAudio className={`${sizeClass} flex-shrink-0 text-violet-600 dark:text-violet-400`} />;
    if (mk === 'video') return <FileVideo className={`${sizeClass} flex-shrink-0 text-rose-600 dark:text-rose-400`} />;
    if (mk === 'pdf') return <FileText className={`${sizeClass} flex-shrink-0 text-red-600 dark:text-red-400`} />;
    if (SPREADSHEET_EXTS.has(ext)) return <FileSpreadsheet className={`${sizeClass} flex-shrink-0 text-teal-600 dark:text-teal-400`} />;
    if (ARCHIVE_EXTS.has(ext)) return <FileArchive className={`${sizeClass} flex-shrink-0 text-amber-600 dark:text-amber-400`} />;
    if (mk === 'code') return <FileCode className={`${sizeClass} flex-shrink-0 text-sky-600 dark:text-sky-400`} />;
    if (mk === 'binary') return <File className={`${sizeClass} flex-shrink-0 text-ink-tertiary dark:text-dark-text-tertiary`} />;
    return <FileText className={`${sizeClass} flex-shrink-0 text-ink-secondary dark:text-dark-text-secondary`} />;
  };

  const deleteNode = async (nodeId: string) => {
    if (!(await showConfirm(t(lang, 'Удалить элемент? Он будет перемещён в корзину проекта.'), undefined, { danger: true, confirmLabel: t(lang, 'Подтвердить') }))) return;
    deleteNodeFromStore(nodeId);
  };

  const toggleExpandAll = () => {
    const allFolders: string[] = [];
    const collect = (list: Node[]) => {
      for (const n of list) {
        if (n.children.length > 0) {
          allFolders.push(n.id);
          collect(n.children);
        }
      }
    };
    collect(currentProject.binder);
    if (expandedNodes.size >= allFolders.length && allFolders.length > 0) {
      setExpandedNodes(new Set());
    } else {
      setExpandedNodes(new Set(allFolders));
    }
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const batchApplyStatus = (st: Status) => {
    selectedIds.forEach((id) => updateNode(id, { status: st }));
  };

  const batchApplyLabel = (lbl: Label) => {
    selectedIds.forEach((id) => updateNode(id, { label: lbl }));
  };

  const mergeSelectedDocs = () => {
    const docs = flattenDocuments(currentProject.binder).filter((d) => selectedIds.has(d.id));
    if (docs.length < 2) return;
    const merged: Node = {
      ...makeNode('document'),
      title: `${displayTitle(docs[0], lang)} (+${docs.length - 1})`,
      content: docs.map((d) => `## ${displayTitle(d, lang)}\n\n${d.content}`).join('\n\n* * *\n\n'),
      synopsis: docs.map((d) => d.synopsis).filter(Boolean).join(' · ').slice(0, 260),
      tags: Array.from(new Set(docs.flatMap((d) => d.tags))),
    };
    addChild(null, merged);
    selectNode(merged);
    setSelectedIds(new Set());
    setBatchMode(false);
  };

  const commitRename = () => {
    if (renamingId && renameText.trim()) {
      const target = currentProject ? (() => {
        const find = (list: Node[]): Node | null => {
          for (const item of list) {
            if (item.id === renamingId) return item;
            const r = find(item.children);
            if (r) return r;
          }
          return null;
        };
        return find(currentProject.binder);
      })() : null;
      if (target && target.kind === 'document' && target.mediaKind === 'artboard') {
        updateNode(renamingId, { title: renameText.trim(), fileExt: '', mediaKind: 'artboard' });
      } else if (target && target.kind === 'document') {
        const parsed = splitTitleAndExt(renameText, getNodeFileExt(target));
        const info = classifyExtension(parsed.fileExt);
        if (!target.assetPath) {
          updateNode(renamingId, {
            title: parsed.title,
            fileExt: parsed.fileExt,
            mimeType: info.mimeType,
            mediaKind: info.mediaKind,
          });
        } else {
          updateNode(renamingId, {
            title: parsed.title,
            fileExt: parsed.fileExt,
            mimeType: info.mimeType,
          });
        }
      } else {
        updateNode(renamingId, { title: renameText.trim() });
      }
    }
    setRenamingId(null);
  };

  const renderFlatRow = (row: { node: Node; depth: number; hasChildren: boolean; isExpanded: boolean }) => {
    const { node, depth, hasChildren, isExpanded } = row;
    const isSelected = currentNode?.id === node.id;
    const isFolder = node.kind === 'folder';
    const wc = subtreeWords.get(node.id) ?? 0;
    const isPinned = pinSet.has(node.id);
    const isBatchChecked = selectedIds.has(node.id);

    return (
      <div
        key={node.id}
        draggable={!renamingId}
        onDragStart={(e) => {
          setDragId(node.id);
          e.dataTransfer.effectAllowed = 'copyMove';
          e.dataTransfer.setData('application/x-ketharune-node', node.id);
          e.dataTransfer.setData('text/plain', displayFileName(node, lang));
        }}
        onDragEnd={() => { setDragId(null); setDropTarget(null); }}
        onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); if (dragId && dragId !== node.id) setDropTarget(node.id); }}
        onDragLeave={() => setDropTarget((t) => (t === node.id ? null : t))}
        onDrop={(e) => {
          e.preventDefault(); e.stopPropagation();
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0 && !dragId) {
            const targetFolder = node.kind === 'folder' ? node.id : parentForNew;
            void importFilesToBinder(targetFolder, Array.from(e.dataTransfer.files));
            if (targetFolder) setExpandedNodes((s) => new Set(s).add(targetFolder));
            setDropTarget(null);
            return;
          }
          if (dragId && dragId !== node.id) {
            const nest = node.kind === 'folder';
            if (nest) reparent(dragId, node.id);
            else moveNode(dragId, node.id);
            setExpandedNodes((s) => new Set(s).add(node.id));
          }
          setDragId(null); setDropTarget(null);
        }}
        className={`flex items-center gap-1.5 pl-2.5 pr-2.5 h-9 cursor-pointer transition-colors group hover:bg-paper-elevated dark:hover:bg-dark-elevated ${isSelected ? 'bg-accent/10 dark:bg-dark-accent/10' : ''} ${!node.include && !isFolder ? 'opacity-55' : ''} ${dragId === node.id ? 'opacity-40' : ''} ${dropTarget === node.id ? 'ring-2 ring-accent ring-inset' : ''}`}
        style={{ paddingLeft: depth * 16 + 10 }}
        onClick={(e) => {
          if (batchMode || e.ctrlKey || e.metaKey) {
            e.preventDefault();
            if (!batchMode) setBatchMode(true);
            toggleSelectId(node.id);
            return;
          }
          selectNode(node);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          setRenamingId(node.id);
          setRenameText(displayFileName(node, lang));
        }}
        onContextMenu={(e) => {
          const allFolderIds: string[] = [];
          const collectFolders = (list: Node[]) => {
            for (const item of list) {
              if (item.children.length > 0) {
                allFolderIds.push(item.id);
                collectFolders(item.children);
              }
            }
          };
          collectFolders(currentProject.binder);
          contextMenuManager.openFromEvent(
            e,
            buildNodeContextMenu(node, lang, {
              onRename: (n) => {
                setRenamingId(n.id);
                setRenameText(displayFileName(n, lang));
              },
              onExport: onExportNode,
              onCreateDocInside: (pid) => {
                const doc = makeNode('document');
                addChild(pid, doc);
                selectNode(doc);
                setExpandedNodes((s) => new Set(s).add(pid));
              },
              onCreateFolderInside: (pid) => {
                const fld = makeNode('folder');
                addChild(pid, fld);
                selectNode(fld);
                setExpandedNodes((s) => new Set(s).add(pid));
              },
              onCreateArtboardInside: (pid) => {
                useStore.getState().createArtboardInBinder(pid, t(lang, 'Новый графический холст'), { width: 1280, height: 720, bgMode: 'white', bgColor: '#ffffff', exportFormat: 'png', exportQuality: 92 });
                setExpandedNodes((s) => new Set(s).add(pid));
              },
              onCreateCanvasInside: (pid) => {
                const cv: Node = {
                  ...makeNode('document'),
                  title: markDefaultTitle('Новый холст'),
                  fileExt: 'canvas',
                  mimeType: 'application/json',
                  mediaKind: 'code',
                  include: false,
                  content: '{\n  "nodes": [],\n  "edges": []\n}',
                };
                addChild(pid, cv);
                selectNode(cv);
                setExpandedNodes((s) => new Set(s).add(pid));
              },
              onExpandAll: () => setExpandedNodes(new Set(allFolderIds)),
              onCollapseAll: () => setExpandedNodes(new Set()),
            }),
            { title: displayFileName(node, lang) || t(lang, 'Без названия') },
          );
        }}
      >
        {batchMode && (
          <input
            type="checkbox"
            checked={isBatchChecked}
            onChange={() => toggleSelectId(node.id)}
            onClick={(e) => e.stopPropagation()}
            className="accent-accent shrink-0"
          />
        )}
        {hasChildren ? (
          <button
            type="button"
            aria-label={isExpanded ? t(lang, 'Свернуть') : t(lang, 'Развернуть')}
            onClick={(e) => { e.stopPropagation(); toggleExpand(node.id); }}
            className="p-0.5 hover:bg-paper dark:hover:bg-dark-bg rounded"
          >
            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        ) : <div className="w-4" />}

        {renderNodeIcon(node)}

        {renamingId === node.id ? (
          <input
            autoFocus
            value={renameText}
            onChange={(e) => setRenameText(e.target.value)}
            onBlur={commitRename}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename();
              if (e.key === 'Escape') setRenamingId(null);
            }}
            className="flex-1 text-sm bg-paper dark:bg-dark-bg border border-accent rounded px-1.5 py-0.5 outline-none min-w-0"
          />
        ) : (
          <span className="flex-1 min-w-0 text-sm truncate pr-1" data-i18n-ignore title={displayFileName(node, lang)}>
            {(() => {
              const parts = splitDisplayFileNameParts(node, lang);
              return (
                <>
                  <span>{parts.stem || t(lang, 'Без названия')}</span>
                  {parts.ext && (
                    <span className="text-[11px] font-mono text-ink-tertiary/85 dark:text-dark-text-tertiary/85">.{parts.ext}</span>
                  )}
                </>
              );
            })()}
          </span>
        )}

        <div className="flex items-center gap-1 shrink-0 group-hover:hidden group-focus-within:hidden">
          {!isFolder && (
            <div
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${STATUS_DOT[node.status]}`}
              title={t(lang, statusMeta[node.status]?.label ?? node.status)}
            />
          )}
          {node.label !== 'none' && (() => {
            const customHex = getLabelColorHex(node.label, currentProject?.customLabels);
            const lblInfo = resolveLabel(node.label, currentProject?.customLabels, lang);
            return (
              <div
                className={`w-2 h-2 rounded-full shrink-0 ${labelColor[node.label] ?? ''}`}
                style={!labelColor[node.label] && customHex ? { backgroundColor: customHex } : undefined}
                title={lblInfo.name}
              />
            );
          })()}
          {isPinned && <Pin className="w-3 h-3 text-accent dark:text-dark-accent shrink-0" />}
          {wc > 0 && <span className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary tabular-nums">{wc}</span>}
        </div>

        <div className="hidden group-hover:flex group-focus-within:flex items-center gap-0.5 shrink-0">
          <button
            onClick={(e) => { e.stopPropagation(); togglePin(node.id); }}
            className={`${isPinned ? 'text-accent dark:text-dark-accent' : 'text-ink-tertiary hover:text-accent'} p-1 hover:bg-accent/10 rounded transition-colors`}
            title={isPinned ? t(lang, 'Открепить') : t(lang, 'Закрепить')}
          >
            <Pin className="w-3 h-3" />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); duplicateNode(node.id); }}
            className="p-1 hover:bg-paper dark:hover:bg-dark-bg rounded transition-colors"
            title={t(lang, 'Дублировать')}
          >
            <Copy className="w-3 h-3 text-ink-secondary dark:text-dark-text-secondary" />
          </button>
          {onExportNode && (
            <button
              onClick={(e) => { e.stopPropagation(); onExportNode(node); }}
              className="p-1 hover:bg-accent/10 rounded transition-colors"
              title={t(lang, 'Экспорт элемента')}
            >
              <Download className="w-3 h-3 text-accent dark:text-dark-accent" />
            </button>
          )}
          <button
            onClick={(e) => { e.stopPropagation(); deleteNode(node.id); }}
            className="p-1 hover:bg-red-500/10 rounded transition-colors"
            title={t(lang, 'Удалить в корзину')}
          >
            <Trash2 className="w-3 h-3 text-red-500" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div
      className="h-full flex flex-col bg-paper-surface dark:bg-dark-surface"
      data-tutorial="binder"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'F2' && currentNode && !renamingId) {
          e.preventDefault();
          setRenamingId(currentNode.id);
          setRenameText(displayFileName(currentNode, lang));
        }
      }}
    >
      <div className="p-3 border-b border-border-light dark:border-dark-border space-y-2">
        <div className="flex items-center justify-between gap-1">
          <h2 className="font-semibold text-sm">{t(lang, 'Рукопись')}</h2>
          <div className="flex items-center gap-0.5 relative">
            <button
              onClick={() => setShowTagExplorer((v) => !v)}
              className={`p-1.5 rounded-lg transition-colors ${showTagExplorer || tagFilter ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary hover:text-accent dark:hover:text-dark-accent'}`}
              title={t(lang, 'Обозреватель тегов')}
            >
              <Hash className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => openOrCreateDailyNote()}
              className="p-1.5 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary hover:text-accent dark:hover:text-dark-accent"
              title={t(lang, 'Заметка дня (Daily Note)')}
            >
              <CalendarPlus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={toggleExpandAll}
              className="p-1.5 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary"
              title={t(lang, 'Развернуть / свернуть всё')}
            >
              <ChevronsUpDown className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => { setBatchMode((v) => !v); setSelectedIds(new Set()); }}
              className={`p-1.5 rounded-lg transition-colors ${batchMode ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary'}`}
              title={t(lang, 'Пакетный выбор')}
            >
              <CheckSquare className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleImportFiles}
              className="p-1.5 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary hover:text-accent dark:hover:text-dark-accent"
              title={t(lang, 'Добавить файлы...')}
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
            <div ref={addMenuWrapRef} className="relative">
              <button
                type="button"
                onClick={() => setShowAddMenu((v) => !v)}
                className={`p-1.5 rounded-lg transition-colors ${showAddMenu ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}
                title={t(lang, 'Добавить')}
                aria-expanded={showAddMenu}
                aria-haspopup="menu"
              >
                <Plus className="w-4 h-4" />
              </button>
              {showAddMenu && addMenuPos && typeof document !== 'undefined' && createPortal(
                <div
                  ref={addMenuElRef}
                  role="menu"
                  style={{ top: addMenuPos.top, left: addMenuPos.left, maxHeight: addMenuPos.maxHeight }}
                  className="keth-popover fixed w-[232px] max-w-[calc(100vw-16px)] bg-paper dark:bg-dark-bg rounded-xl shadow-xl border border-border-light dark:border-dark-border z-[10060] overflow-y-auto overflow-x-hidden custom-scrollbar"
                >
                  <button type="button" onClick={createNewDocument} className="w-full px-3.5 py-2.5 text-left hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-2.5 transition-colors">
                    <FilePlus className="w-4 h-4 shrink-0" /><span className="text-sm leading-snug">{t(lang, 'Новый документ')}</span>
                  </button>
                  <button type="button" onClick={createNewCanvas} className="w-full px-3.5 py-2.5 text-left hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-2.5 transition-colors">
                    <LayoutGrid className="w-4 h-4 shrink-0 text-violet-500" /><span className="text-sm leading-snug">{t(lang, 'Новый холст (.canvas)')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowAddMenu(false); setCreateFileInitialMode('artboard'); setShowCreateFileModal(true); }}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-2.5 transition-colors"
                  >
                    <Palette className="w-4 h-4 shrink-0 text-amber-500" />
                    <span className="text-sm leading-snug">{t(lang, 'Графический холст')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowAddMenu(false); setCreateFileInitialMode('file'); setShowCreateFileModal(true); }}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-2.5 transition-colors"
                  >
                    <Sparkles className="w-4 h-4 shrink-0 text-accent dark:text-dark-accent" />
                    <span className="text-sm leading-snug">{t(lang, 'Создать файл (любой формат)...')}</span>
                  </button>
                  <button type="button" onClick={createNewFolder} className="w-full px-3.5 py-2.5 text-left hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-2.5 transition-colors">
                    <FolderPlus className="w-4 h-4 shrink-0" /><span className="text-sm leading-snug">{t(lang, 'Новая папка')}</span>
                  </button>
                  <button type="button" onClick={handleImportFiles} className="w-full px-3.5 py-2.5 text-left hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-2.5 border-t border-border-light dark:border-dark-border transition-colors">
                    <Upload className="w-4 h-4 shrink-0 text-accent dark:text-dark-accent" /><span className="text-sm leading-snug">{t(lang, 'Добавить файлы...')}</span>
                  </button>
                </div>,
                document.body,
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                const list = e.target.files ? Array.from(e.target.files) : [];
                if (list.length > 0) {
                  void importFilesToBinder(parentForNew, list);
                  if (parentForNew) setExpandedNodes((s) => new Set(s).add(parentForNew));
                }
                e.target.value = '';
              }}
            />
          </div>
        </div>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t(lang, 'Поиск по рукописи...')} className="input text-xs py-1.5" />
        <div className="flex items-center gap-1 flex-wrap">
          {([...BUILTIN_COLLECTIONS, ...customCollections]).map((col) => (
            <button
              key={col.id}
              onClick={() => setActiveCollectionId(col.id)}
              className={`px-1.5 py-0.5 rounded text-[10px] transition-colors flex items-center gap-0.5 ${
                activeCollectionId === col.id
                  ? 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-medium'
                  : 'bg-paper-elevated/70 dark:bg-dark-elevated/70 text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
              }`}
            >
              <span>{col.builtin ? t(lang, col.name) : col.name}</span>
              {!col.builtin && (
                <X
                  className="w-2.5 h-2.5 opacity-70 hover:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation();
                    const next = customCollections.filter((c) => c.id !== col.id);
                    setCustomCollections(next);
                    saveSmartCollections(currentProject.id, next);
                    if (activeCollectionId === col.id) setActiveCollectionId('all');
                  }}
                />
              )}
            </button>
          ))}
          {(query.trim() || statusFilter !== 'all') && (
            <button
              onClick={() => {
                const name = query.trim() || t(lang, statusFilter);
                const next: SmartCollection[] = [
                  ...customCollections,
                  {
                    id: uid('col'),
                    name,
                    query: query.trim() || undefined,
                    statuses: statusFilter !== 'all' ? [statusFilter] : undefined,
                  },
                ];
                setCustomCollections(next);
                saveSmartCollections(currentProject.id, next);
              }}
              className="px-1.5 py-0.5 rounded text-[10px] border border-dashed border-accent/50 text-accent dark:text-dark-accent hover:bg-accent/10 flex items-center gap-0.5"
              title={t(lang, 'Сохранить коллекцию')}
            >
              <BookmarkPlus className="w-2.5 h-2.5" />
              <span>{t(lang, 'Коллекция')}</span>
            </button>
          )}
        </div>
        {showTagExplorer && (
          <div className="p-2 rounded-lg border border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg space-y-1.5 max-h-44 overflow-y-auto custom-scrollbar">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-ink-tertiary">
              <span>{t(lang, 'Обозреватель тегов')} ({tagTree.length})</span>
              {tagFilter && (
                <button
                  type="button"
                  onClick={() => setTagFilter(null)}
                  className="text-accent hover:underline normal-case"
                >
                  {t(lang, 'Сбросить')}
                </button>
              )}
            </div>
            {tagTree.length === 0 ? (
              <div className="text-[11px] text-ink-tertiary py-1">{t(lang, 'В проекте пока нет тегов')}</div>
            ) : (
              <div className="space-y-0.5">
                {(() => {
                  const renderTagBranch = (items: TagTreeNode[], depth = 0): React.ReactNode =>
                    items.map((tg) => (
                      <div key={tg.fullTag}>
                        <div
                          style={{ paddingLeft: depth * 12 }}
                          className={`group flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] ${
                            tagFilter === tg.fullTag
                              ? 'bg-accent/15 text-accent dark:text-dark-accent font-medium'
                              : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary dark:text-dark-text-secondary'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setTagFilter((cur) => (cur === tg.fullTag ? null : tg.fullTag))}
                            className="flex-1 text-left truncate"
                          >
                            #{tg.segment}
                          </button>
                          <span className="text-[10px] opacity-65 tabular-nums">{tg.totalCount}</span>
                          <button
                            type="button"
                            onClick={() => void handleRenameTagGlobally(tg.fullTag)}
                            className="hidden group-hover:inline-flex p-0.5 rounded hover:bg-paper dark:hover:bg-dark-bg text-ink-tertiary hover:text-accent shrink-0"
                            title={t(lang, 'Переименовать тег во всём проекте')}
                          >
                            <Pencil className="w-2.5 h-2.5" />
                          </button>
                        </div>
                        {tg.children.length > 0 && renderTagBranch(tg.children, depth + 1)}
                      </div>
                    ));
                  return renderTagBranch(tagTree);
                })()}
              </div>
            )}
          </div>
        )}
        <div className="flex items-center gap-1 flex-wrap">
          {(['all', 'idea', 'plan', 'draft', 'revision', 'done'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-1.5 py-0.5 rounded text-[10px] flex items-center gap-1 transition-colors ${
                statusFilter === st
                  ? 'bg-accent/15 text-accent dark:text-dark-accent font-medium'
                  : 'text-ink-tertiary hover:bg-paper-elevated dark:hover:bg-dark-elevated'
              }`}
            >
              {st !== 'all' && <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[st]}`} />}
              <span>{st === 'all' ? t(lang, 'Все') : st === 'idea' ? t(lang, 'Идея') : st === 'plan' ? t(lang, 'План') : st === 'draft' ? t(lang, 'Черновик') : st === 'revision' ? t(lang, 'Правка') : t(lang, 'Готово')}</span>
            </button>
          ))}
        </div>
        {batchMode && selectedIds.size > 0 && (
          <div className="p-2 rounded-lg bg-accent/8 border border-accent/25 space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="font-semibold">{t(lang, 'Выбрано:')} {selectedIds.size}</span>
              <button onClick={() => { setSelectedIds(new Set()); setBatchMode(false); }} className="p-0.5"><X className="w-3 h-3" /></button>
            </div>
            <div className="flex flex-wrap gap-1">
              <select
                defaultValue=""
                onChange={(e) => { if (e.target.value) batchApplyStatus(e.target.value as Status); e.target.value = ''; }}
                className="input text-[11px] py-0.5 px-1.5 w-auto"
              >
                <option value="">{t(lang, 'Статус...')}</option>
                <option value="idea">{t(lang, 'Идея')}</option>
                <option value="plan">{t(lang, 'План')}</option>
                <option value="draft">{t(lang, 'Черновик')}</option>
                <option value="revision">{t(lang, 'Правка')}</option>
                <option value="done">{t(lang, 'Готово')}</option>
              </select>
              <select
                defaultValue=""
                onChange={(e) => { if (e.target.value) batchApplyLabel(e.target.value as Label); e.target.value = ''; }}
                className="input text-[11px] py-0.5 px-1.5 w-auto"
              >
                <option value="">{t(lang, 'Метка...')}</option>
                {getAllProjectLabels(currentProject?.customLabels, lang, true).map((lbl) => (
                  <option key={lbl.id} value={lbl.id}>{lbl.name}</option>
                ))}
              </select>
              {selectedIds.size >= 2 && (
                <button
                  onClick={mergeSelectedDocs}
                  className="px-2 py-0.5 rounded bg-accent text-white flex items-center gap-1"
                  title={t(lang, 'Объединить документы')}
                >
                  <Merge className="w-3 h-3" />
                  <span>{t(lang, 'Слить')}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div
        ref={listRef}
        onScroll={onListScroll}
        className="flex-1 overflow-y-auto custom-scrollbar py-1"
        onDragOver={(e) => e.preventDefault()}
        onContextMenu={(e) => {
          const allFolderIds: string[] = [];
          const collectFolders = (list: Node[]) => {
            for (const item of list) {
              if (item.children.length > 0) {
                allFolderIds.push(item.id);
                collectFolders(item.children);
              }
            }
          };
          collectFolders(currentProject.binder);
          contextMenuManager.openFromEvent(
            e,
            [
              { id: 'binder-new-doc', label: t(lang, 'Новый документ'), icon: FilePlus, onSelect: createNewDocument },
              { id: 'binder-new-folder', label: t(lang, 'Новая папка'), icon: FolderPlus, onSelect: createNewFolder },
              {
                id: 'binder-new-artboard',
                label: t(lang, 'Новый графический холст'),
                icon: Palette,
                onSelect: () => {
                  useStore.getState().createArtboardInBinder(parentForNew, t(lang, 'Новый графический холст'), { width: 1280, height: 720, bgMode: 'white', bgColor: '#ffffff', exportFormat: 'png', exportQuality: 92 });
                },
              },
              { id: 'binder-new-canvas', label: t(lang, 'Новый бесконечный холст'), icon: LayoutGrid, onSelect: createNewCanvas },
              {
                id: 'binder-create-any',
                label: t(lang, 'Создать файл любого формата...'),
                icon: Plus,
                onSelect: () => {
                  setCreateFileInitialMode('file');
                  setShowCreateFileModal(true);
                },
              },
              { type: 'separator' },
              { id: 'binder-import', label: t(lang, 'Импортировать файлы...'), icon: Upload, onSelect: () => { void handleImportFiles(); } },
              { id: 'binder-daily', label: t(lang, 'Заметка дня (Daily Note)'), icon: CalendarPlus, onSelect: () => openOrCreateDailyNote() },
              { type: 'separator' },
              { id: 'binder-expand-all', label: t(lang, 'Развернуть все папки'), icon: ChevronsUpDown, onSelect: () => setExpandedNodes(new Set(allFolderIds)) },
              { id: 'binder-collapse-all', label: t(lang, 'Свернуть все папки'), icon: ChevronsUpDown, onSelect: () => setExpandedNodes(new Set()) },
              ...(currentProject.trash.length > 0
                ? [
                    { type: 'separator' as const },
                    {
                      id: 'binder-empty-trash',
                      label: `${t(lang, 'Очистить корзину')} (${currentProject.trash.length})`,
                      icon: Trash2,
                      danger: true,
                      onSelect: () => emptyTrash(),
                    },
                  ]
                : []),
            ],
            { title: t(lang, 'Рукопись') },
          );
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0 && !dragId) {
            void importFilesToBinder(null, Array.from(e.dataTransfer.files));
            setDropTarget(null);
            return;
          }
          if (dragId) moveToRoot(dragId);
          setDragId(null);
          setDropTarget(null);
        }}
      >
        {pinnedNodes.length > 0 && !query.trim() && (
          <div className="mb-2 pb-2 border-b border-border-light/70 dark:border-dark-border/70">
            <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-ink-tertiary dark:text-dark-text-tertiary flex items-center gap-1">
              <Pin className="w-3 h-3 text-accent dark:text-dark-accent" />
              <span>{t(lang, 'Закреплённые')}</span>
            </div>
            {pinnedNodes.map((pn) => {
              const isSel = currentNode?.id === pn.id;
              return (
                <div
                  key={`pin-${pn.id}`}
                  onClick={() => selectNode(pn)}
                  className={`flex items-center gap-2 px-3 py-1.5 cursor-pointer text-xs group hover:bg-paper-elevated dark:hover:bg-dark-elevated ${isSel ? 'bg-accent/10 text-accent dark:text-dark-accent' : ''}`}
                >
                  {renderNodeIcon(pn, 'w-3.5 h-3.5')}
                  <span className="flex-1 min-w-0 truncate pr-1" data-i18n-ignore title={displayFileName(pn, lang)}>{displayFileName(pn, lang) || t(lang, 'Без названия')}</span>
                  <button
                    onClick={(e) => { e.stopPropagation(); togglePin(pn.id); }}
                    className="hidden group-hover:inline-flex text-ink-tertiary hover:text-red-500 shrink-0"
                    title={t(lang, 'Открепить')}
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        )}
        {vRange.topPad > 0 && <div style={{ height: vRange.topPad }} />}
        {flatRows.slice(vRange.start, vRange.end).map((row) => renderFlatRow(row))}
        {vRange.bottomPad > 0 && <div style={{ height: vRange.bottomPad }} />}
        {currentProject.binder.length === 0 && (
          <div className="p-8 text-center text-ink-secondary dark:text-dark-text-secondary">
            <FileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p className="text-sm mb-2">{t(lang, 'Нет документов')}</p>
            <p className="text-xs">{t(lang, 'Нажмите + чтобы создать')}</p>
          </div>
        )}
      </div>

      <div className="p-4 border-t border-border-light dark:border-dark-border text-xs text-ink-secondary dark:text-dark-text-secondary">
        <div className="flex justify-between mb-2">
          <span>{t(lang, 'Всего:')}</span>
          <span className="font-medium">
            {formatNumber(lang, totalWordCount)} {t(lang, 'слов')}
          </span>
        </div>
        {currentProject.trash.length > 0 && (
          <div>
            <button
              onClick={() => setShowTrash((v) => !v)}
              className="w-full text-left text-xs px-2 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated"
            >
              {t(lang, 'Корзина')} ({currentProject.trash.length}) {showTrash ? '▾' : '▸'}
            </button>
            {showTrash && (
              <div className="mt-1 space-y-1">
                <div className="max-h-40 overflow-auto custom-scrollbar space-y-1">
                  {currentProject.trash.map((item) => (
                    <div key={item.id} className="flex items-center gap-1 px-2 py-1 rounded bg-paper dark:bg-dark-bg">
                      <span className="flex-1 truncate" data-i18n-ignore>{displayFileName(item, lang) || t(lang, 'Без названия')}</span>
                      <button
                        onClick={() => {
                          const trash = currentProject.trash.filter((x) => x.id !== item.id);
                          const binder = [...currentProject.binder, item];
                          useStore.getState().updateProject({ trash, binder });
                        }}
                        className="text-accent dark:text-dark-accent text-[11px]"
                        title={t(lang, 'Восстановить')}
                      >
                        ↩
                      </button>
                      <button
                        onClick={() => useStore.getState().updateProject({ trash: currentProject.trash.filter((x) => x.id !== item.id) })}
                        className="text-red-500 text-[11px]"
                        title={t(lang, 'Удалить навсегда')}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  onClick={async () => {
                    if (await showConfirm(t(lang, 'Очистить корзину навсегда? Это действие нельзя отменить.'), undefined, { danger: true, confirmLabel: t(lang, 'Подтвердить') })) {
                      emptyTrash();
                    }
                  }}
                  className="w-full text-[11px] py-1 px-2 rounded bg-red-500/10 text-red-500 hover:bg-red-500/20"
                >
                  {t(lang, 'Очистить корзину')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {showCreateFileModal && (
        <CreateFileModal
          parentId={parentForNew}
          initialMode={createFileInitialMode}
          onClose={() => setShowCreateFileModal(false)}
          onCreated={() => {
            if (parentForNew) setExpandedNodes((s) => new Set(s).add(parentForNew));
          }}
        />
      )}
    </div>
  );
}