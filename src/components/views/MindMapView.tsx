import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../../store/useStore';
import type { MindNode, Node } from '../../types';
import { displayTitle, safeDocType, safeStatus, uid } from '../../utils/nodes';
import { downloadTextFile, exportMindMapToOpml, exportMindMapToSvg } from '../../utils/exportOutline';
import {
  Plus,
  Trash2,
  ChevronDown,
  ChevronRight,
  Download,
  Maximize,
  ZoomIn,
  ZoomOut,
  Search,
  Palette,
  Undo2,
  Redo2,
  FolderOutput,
  Link2,
} from 'lucide-react';
import { t } from '../../i18n';
import { showConfirm } from '../../utils/dialog';
import { contextMenuManager, copyTextToClipboard } from '../../core/ContextMenuManager';

const PALETTE = ['#d97706', '#2563eb', '#059669', '#dc2626', '#7c3aed', '#db2777', '#0891b2', '#ca8a04'];

function textOn(hex: string): string {
  let h = (hex || '#000000').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const num = parseInt(h || '000000', 16);
  const r = (num >> 16) & 255, g = (num >> 8) & 255, b = num & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#111827' : '#ffffff';
}

type LayoutKind = 'right' | 'down' | 'radial';
interface CrossLink {
  id: string;
  from: string;
  to: string;
  label: string;
}

export function MindMapView() {
  const currentProject = useStore((s) => s.currentProject);
  const updateProject = useStore((s) => s.updateProject);
  const addChild = useStore((s) => s.addChild);
  const mindGrid = useStore((s) => s.mindGrid);
  const mindColor = useStore((s) => s.mindColor);
  const mindNodeWidth = useStore((s) => s.mindNodeWidth);
  const defaultDocType = useStore((s) => s.defaultDocType);
  const defaultStatus = useStore((s) => s.defaultStatus);
  const currentNode = useStore((s) => s.currentNode);
  const setView = useStore((s) => s.setView);
  const selectNode = useStore((s) => s.selectNode);
  const lang = useStore((s) => s.language);

  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const [dragPos, setDragPos] = useState<{ id: string; x: number; y: number } | null>(null);
  const [reparentHoverId, setReparentHoverId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [crossLinks, setCrossLinks] = useState<CrossLink[]>([]);
  const [linkingFrom, setLinkingFrom] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<MindNode[][]>([]);
  const [redoStack, setRedoStack] = useState<MindNode[][]>([]);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [convertedNotice, setConvertedNotice] = useState(false);
  const [q, setQ] = useState('');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const panRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const loadedMetaKeyRef = useRef<string | null>(null);
  const noteTextareaRef = useRef<HTMLTextAreaElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const viewTransformRef = useRef({ zoom, pan });
  viewTransformRef.current = { zoom, pan };

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const cur = viewTransformRef.current;
      const factor = e.deltaY < 0 ? 1.1 : 0.91;
      const nextZoom = Math.max(0.25, Math.min(2.2, cur.zoom * factor));
      const wx = (mx - cur.pan.x) / cur.zoom;
      const wy = (my - cur.pan.y) / cur.zoom;
      setZoom(nextZoom);
      setPan({ x: mx - wx * nextZoom, y: my - wy * nextZoom });
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  useEffect(() => {
    if (!showExportMenu) return;
    const onDown = (e: PointerEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as globalThis.Node)) {
        setShowExportMenu(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowExportMenu(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [showExportMenu]);

  const pid = currentProject?.id;
  const seededKey = currentProject ? `ketharune.mind.seeded.${currentProject.id}` : '';
  const metaKey = `ketharune.mind.meta.${pid || 'none'}`;

  const nodes = useMemo(() => currentProject?.mind || [], [currentProject?.mind]);
  const commitNodes = (next: MindNode[], recordHistory = true) => {
    if (!currentProject) return;
    if (recordHistory) {
      setUndoStack((s) => [...s.slice(-24), nodes]);
      setRedoStack([]);
    }
    updateProject({ mind: next });
  };

  const undo = () => {
    if (undoStack.length === 0 || !currentProject) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s.slice(-24), nodes]);
    updateProject({ mind: prev });
  };

  const redo = () => {
    if (redoStack.length === 0 || !currentProject) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s.slice(-24), nodes]);
    updateProject({ mind: next });
  };

  useEffect(() => {
    loadedMetaKeyRef.current = null;
    try {
      const raw = localStorage.getItem(metaKey);
      if (raw) {
        const m = JSON.parse(raw) as { collapsed?: string[]; notes?: Record<string, string>; crossLinks?: CrossLink[] };
        setCollapsed(new Set(m.collapsed || []));
        setNotes(m.notes || {});
        setCrossLinks(m.crossLinks || []);
      } else {
        setCollapsed(new Set());
        setNotes({});
        setCrossLinks([]);
      }
    } catch {
      setCollapsed(new Set());
      setNotes({});
      setCrossLinks([]);
    }
    loadedMetaKeyRef.current = metaKey;
  }, [metaKey]);

  useEffect(() => {
    if (loadedMetaKeyRef.current !== metaKey) return;
    const timer = setTimeout(() => {
      try { localStorage.setItem(metaKey, JSON.stringify({ collapsed: [...collapsed], notes, crossLinks })); } catch { /* ignore */ }
    }, 300);
    return () => clearTimeout(timer);
  }, [collapsed, notes, crossLinks, metaKey]);

  useEffect(() => {
    const el = noteTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [selected, notes]);

  // One-time auto-seeding for an empty project map
  useEffect(() => {
    if (!currentProject) return;
    if (currentProject.mind.length > 0) return;
    try { if (localStorage.getItem(seededKey)) return; } catch { /* ignore */ }
    const p = currentProject;
    const init: MindNode[] = [];
    const rootId = uid('mn');
    init.push({ id: rootId, parentId: '', text: p.title || t(lang, 'Идея'), x: 80, y: 120, color: mindColor });
    let idx = 0;
    const addBranch = (text: string, color: string) => {
      if (!text.trim()) return;
      init.push({ id: uid('mn'), parentId: rootId, text, x: 360, y: 60 + idx * 84, color });
      idx++;
    };
    if (p.theme.trim()) addBranch(t(lang, 'Тема: {theme}', { theme: p.theme }), '#2563eb');
    if (p.premise.trim()) addBranch(t(lang, 'Завязка: {premise}', { premise: p.premise }), '#059669');
    if (p.conflict.trim()) addBranch(t(lang, 'Конфликт: {conflict}', { conflict: p.conflict }), '#dc2626');
    p.characters.slice(0, 5).forEach((c) => addBranch(c.name, c.color || '#7c3aed'));
    p.places.slice(0, 3).forEach((pl) => addBranch(pl.name, '#0891b2'));
    if (init.length === 1) addBranch(t(lang, 'Первая идея'), mindColor);
    updateProject({ mind: init });
    try { localStorage.setItem(seededKey, '1'); } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProject?.id]);

  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n] as const)), [nodes]);
  const childrenOf = useMemo(() => {
    const map = new Map<string, MindNode[]>();
    for (const n of nodes) {
      if (!map.has(n.parentId)) map.set(n.parentId, []);
      map.get(n.parentId)!.push(n);
    }
    return (id: string) => map.get(id) || [];
  }, [nodes]);
  const roots = useMemo(() => nodes.filter((n) => !n.parentId || !nodeById.has(n.parentId)), [nodes, nodeById]);

  const projectBinder = currentProject?.binder;
  const findDoc = useMemo(() => {
    const walk = (list: Node[], id: string): Node | null => {
      for (const n of list) {
        if (n.id === id) return n;
        if (n.children.length) { const r = walk(n.children, id); if (r) return r; }
      }
      return null;
    };
    return (id: string): Node | null => (projectBinder ? walk(projectBinder, id) : null);
  }, [projectBinder]);

  const visibleIds = useMemo(() => {
    const vis = new Set<string>();
    const walk = (id: string, seen = new Set<string>()) => {
      if (seen.has(id)) return;
      seen.add(id);
      vis.add(id);
      if (collapsed.has(id)) return;
      childrenOf(id).forEach((c) => walk(c.id, seen));
    };
    roots.forEach((r) => walk(r.id));
    return vis;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, collapsed]);

  // Compute dynamic SVG bounds so canvas never clips large maps
  const bounds = useMemo(() => {
    let minX = 0, minY = 0, maxX = 2200, maxY = 1500;
    for (const n of nodes) {
      minX = Math.min(minX, n.x - 100);
      minY = Math.min(minY, n.y - 100);
      maxX = Math.max(maxX, n.x + mindNodeWidth + 200);
      maxY = Math.max(maxY, n.y + 200);
    }
    return { minX, minY, w: maxX - minX, h: maxY - minY };
  }, [nodes, mindNodeWidth]);

  if (!currentProject) return null;

  const isDescendant = (ancestorId: string, maybeChildId: string): boolean => {
    if (ancestorId === maybeChildId) return true;
    return childrenOf(ancestorId).some((c) => isDescendant(c.id, maybeChildId));
  };

  const addNodeFromDoc = (sourceId: string) => {
    const src = findDoc(sourceId);
    if (!src) return;
    const parent = nodes.find((n) => n.id === selected);
    const parentId = parent?.id ?? '';
    const siblings = nodes.filter((n) => n.parentId === parentId).length;
    const node: MindNode = {
      id: uid('mn'),
      parentId,
      text: displayTitle(src, lang),
      x: parent ? parent.x + 250 : 80,
      y: parent ? parent.y + 40 + siblings * 30 : 80 + siblings * 84,
      color: parent?.color ?? mindColor,
      docId: sourceId,
    };
    commitNodes([...nodes, node]);
    setSelected(node.id);
    if (parentId) setCollapsed((s) => { const n = new Set(s); n.delete(parentId); return n; });
  };

  const addNode = (parentId: string | null) => {
    const parent = nodes.find((n) => n.id === parentId);
    const siblings = nodes.filter((n) => n.parentId === (parentId ?? '')).length;
    const node: MindNode = {
      id: uid('mn'),
      parentId: parentId ?? '',
      text: t(lang, 'Новая идея'),
      x: parent ? parent.x + 250 : 80,
      y: parent ? parent.y + 40 + siblings * 30 : 80 + siblings * 84,
      color: parent?.color ?? mindColor,
    };
    commitNodes([...nodes, node]);
    setSelected(node.id);
    if (parentId) setCollapsed((s) => { const n = new Set(s); n.delete(parentId); return n; });
  };

  const addSibling = (id: string) => {
    const node = nodes.find((n) => n.id === id);
    addNode(node?.parentId || null);
  };

  const updateNode = (id: string, updates: Partial<MindNode>, recordHistory = false) =>
    commitNodes(nodes.map((n) => (n.id === id ? { ...n, ...updates } : n)), recordHistory);

  const removeNode = async (id: string) => {
    const collect = (nid: string): string[] => [nid, ...childrenOf(nid).flatMap((c) => collect(c.id))];
    const ids = new Set(collect(id));
    if (ids.size > 1) {
      const ok = await showConfirm(
        t(lang, 'Удалить этот узел вместе с {count} дочерними?', { count: ids.size - 1 }),
        undefined,
        { danger: true, confirmLabel: t(lang, 'Удалить') },
      );
      if (!ok) return;
    }
    commitNodes(nodes.filter((n) => !ids.has(n.id)));
    setCrossLinks((cl) => cl.filter((l) => !ids.has(l.from) && !ids.has(l.to)));
    if (selected && ids.has(selected)) setSelected(null);
  };

  const toggleCollapse = (id: string) =>
    setCollapsed((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const fitToContent = (list: MindNode[] = nodes) => {
    const el = canvasRef.current;
    if (!el || list.length === 0) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of list) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + mindNodeWidth);
      maxY = Math.max(maxY, n.y + 72);
    }
    const pad = 60;
    const bw = Math.max(200, maxX - minX + pad * 2);
    const bh = Math.max(160, maxY - minY + pad * 2);
    const z = Math.max(0.35, Math.min(1.4, Math.min(el.clientWidth / bw, el.clientHeight / bh)));
    setZoom(z);
    setPan({
      x: Math.round((el.clientWidth - (maxX - minX) * z) / 2 - minX * z),
      y: Math.round((el.clientHeight - (maxY - minY) * z) / 2 - minY * z),
    });
  };

  const applyLayout = (kind: LayoutKind) => {
    const pos: Record<string, { x: number; y: number }> = {};
    if (kind === 'right') {
      let leafY = 80;
      const place = (id: string, depth: number): number => {
        const kids = childrenOf(id);
        let y: number;
        if (kids.length === 0) { y = leafY; leafY += 92; }
        else { const ys = kids.map((k) => place(k.id, depth + 1)); y = (ys[0] + ys[ys.length - 1]) / 2; }
        pos[id] = { x: 80 + depth * (mindNodeWidth + 90), y };
        return y;
      };
      roots.forEach((r) => place(r.id, 0));
    } else if (kind === 'down') {
      let leafX = 80;
      const place = (id: string, depth: number): number => {
        const kids = childrenOf(id);
        let x: number;
        if (kids.length === 0) { x = leafX; leafX += mindNodeWidth + 44; }
        else { const xs = kids.map((k) => place(k.id, depth + 1)); x = (xs[0] + xs[xs.length - 1]) / 2; }
        pos[id] = { x, y: 80 + depth * 120 };
        return x;
      };
      roots.forEach((r) => place(r.id, 0));
    } else {
      // Radial star layout around first root (or grouped roots)
      const cx = 820, cy = 560;
      const placeRadial = (id: string, depth: number, a0: number, a1: number) => {
        const angle = (a0 + a1) / 2;
        const radius = depth === 0 ? 0 : depth * 260;
        pos[id] = { x: Math.round(cx + Math.cos(angle) * radius), y: Math.round(cy + Math.sin(angle) * radius) };
        const kids = childrenOf(id);
        if (kids.length === 0) return;
        const step = (a1 - a0) / kids.length;
        kids.forEach((k, idx) => placeRadial(k.id, depth + 1, a0 + idx * step, a0 + (idx + 1) * step));
      };
      const rStep = (Math.PI * 2) / Math.max(1, roots.length);
      roots.forEach((r, idx) => placeRadial(r.id, 0, idx * rStep, (idx + 1) * rStep));
    }
    const next = nodes.map((n) => ({ ...n, ...(pos[n.id] || {}) }));
    commitNodes(next);
    setTimeout(() => fitToContent(next), 30);
  };

  // Convert branch or whole map to real Binder Folders & Documents!
  const convertToBinder = (rootNodeId?: string) => {
    const startNodes = rootNodeId ? nodes.filter((n) => n.id === rootNodeId) : roots;
    if (startNodes.length === 0) return;
    const buildBinderNode = (mn: MindNode): Node => {
      const kids = childrenOf(mn.id);
      const isFolder = kids.length > 0;
      return {
        id: uid(isFolder ? 'folder' : 'doc'),
        title: mn.text || t(lang, 'Идея'),
        kind: isFolder ? 'folder' : 'document',
        docType: safeDocType(defaultDocType),
        status: safeStatus(defaultStatus),
        label: 'none',
        synopsis: notes[mn.id] || '',
        notes: notes[mn.id] || '',
        content: isFolder ? '' : (notes[mn.id] ? `${notes[mn.id]}\n\n` : ''),
        tags: ['mindmap'],
        comments: [],
        snapshots: [],
        children: kids.map(buildBinderNode),
        wordTarget: 0,
        include: true,
        origin: 'mindmap',
      };
    };
    const created = startNodes.map(buildBinderNode);
    created.forEach((bn) => addChild(null, bn));
    setConvertedNotice(true);
    setTimeout(() => setConvertedNotice(false), 2400);
  };

  const slug = (currentProject.title || 'mindmap').replace(/[^\p{L}\p{N}_-]+/gu, '_');

  const exportText = (fmt: 'md' | 'txt' | 'opml' | 'svg') => {
    setShowExportMenu(false);
    if (fmt === 'svg') {
      downloadTextFile(`${slug}.svg`, exportMindMapToSvg(nodes), 'image/svg+xml;charset=utf-8');
      return;
    }
    if (fmt === 'opml') {
      downloadTextFile(`${slug}.opml`, exportMindMapToOpml(nodes, currentProject.title), 'application/xml;charset=utf-8');
      return;
    }
    const lines: string[] = [];
    const walk = (id: string, depth: number) => {
      const n = nodeById.get(id);
      if (!n) return;
      lines.push(`${'  '.repeat(depth)}${fmt === 'md' ? (depth === 0 ? '# ' : '- ') : (depth === 0 ? '# ' : '· ')}${n.text}`);
      if (notes[id]) lines.push(`${'  '.repeat(depth + 1)}> ${notes[id].replace(/\n+/g, ' ')}`);
      childrenOf(id).forEach((c) => walk(c.id, depth + 1));
    };
    roots.forEach((r) => walk(r.id, 0));
    downloadTextFile(`${slug}.${fmt}`, lines.join('\n'), fmt === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8');
  };

  const duplicateNode = (source: MindNode) => {
    const clone: MindNode = { ...source, id: uid('mn'), text: `${source.text} (${t(lang, 'копия')})`, x: source.x + 40, y: source.y + 40 };
    commitNodes([...nodes, clone]);
    setSelected(clone.id);
  };

  const onPointerDown = (e: React.PointerEvent, node: MindNode) => {
    e.stopPropagation();
    if (linkingFrom) {
      if (linkingFrom !== node.id) {
        setCrossLinks((cl) => [...cl, { id: uid('cl'), from: linkingFrom, to: node.id, label: '' }]);
      }
      setLinkingFrom(null);
      return;
    }
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { id: node.id, dx: e.clientX - node.x * zoom - pan.x, dy: e.clientY - node.y * zoom - pan.y };
    setSelected(node.id);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (d) {
      const x = (e.clientX - pan.x) / zoom - d.dx / zoom;
      const y = (e.clientY - pan.y) / zoom - d.dy / zoom;
      setDragPos({ id: d.id, x, y });
      // Detect hover over another node center for drag-to-reparent
      const hit = nodes.find(
        (other) =>
          other.id !== d.id &&
          visibleIds.has(other.id) &&
          !isDescendant(d.id, other.id) &&
          Math.abs(other.x - x) < mindNodeWidth * 0.55 &&
          Math.abs(other.y - y) < 34,
      );
      setReparentHoverId(hit ? hit.id : null);
    } else if (panRef.current) {
      setPan({ x: panRef.current.px + (e.clientX - panRef.current.x), y: panRef.current.py + (e.clientY - panRef.current.y) });
    }
  };

  const onPointerUp = () => {
    if (dragRef.current && dragPos && dragPos.id === dragRef.current.id) {
      if (reparentHoverId && reparentHoverId !== dragPos.id && !isDescendant(dragPos.id, reparentHoverId)) {
        const parent = nodeById.get(reparentHoverId);
        updateNode(dragPos.id, {
          parentId: reparentHoverId,
          x: parent ? parent.x + mindNodeWidth + 70 : dragPos.x,
          y: parent ? parent.y + childrenOf(reparentHoverId).length * 60 : dragPos.y,
        }, true);
      } else {
        updateNode(dragPos.id, { x: dragPos.x, y: dragPos.y }, true);
      }
    }
    dragRef.current = null;
    panRef.current = null;
    setDragPos(null);
    setReparentHoverId(null);
  };

  const onKey = (e: React.KeyboardEvent) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') {
      e.preventDefault();
      redo();
      return;
    }
    if (!selected) return;
    if (e.key === 'Tab') { e.preventDefault(); addNode(selected); }
    else if (e.key === 'Enter') { e.preventDefault(); addSibling(selected); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeNode(selected); }
  };

  const sel = nodes.find((n) => n.id === selected) || null;
  const maxDepth = (() => { let m = 0; const walk = (id: string, d: number, seen = new Set<string>()) => { if (seen.has(id)) return; seen.add(id); m = Math.max(m, d); childrenOf(id).forEach((c) => walk(c.id, d + 1, seen)); }; roots.forEach((r) => walk(r.id, 0)); return m; })();

  return (
    <div data-tutorial="mindmap-view" className="h-full flex flex-col bg-paper dark:bg-dark-bg" tabIndex={0} onKeyDown={onKey}>
      {/* Toolbar */}
      <div className="p-2.5 border-b border-border-light dark:border-dark-border flex items-center gap-1.5 flex-wrap bg-paper-surface/60 dark:bg-dark-surface/60">
        <button onClick={() => addNode(null)} title={t(lang, 'Корневая идея')} className="text-xs px-2 py-1 rounded bg-accent/15 text-accent dark:text-dark-accent flex items-center gap-1 font-medium"><Plus className="w-3 h-3" /> {t(lang, 'Корень')}</button>
        <button onClick={() => selected ? addNode(selected) : addNode(null)} title="Tab" className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated">+ {t(lang, 'Потомок')}</button>
        <button onClick={() => selected ? addSibling(selected) : addNode(null)} title="Enter" className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated">+ {t(lang, 'Сосед')}</button>
        {currentNode && (
          <button onClick={() => addNodeFromDoc(currentNode.id)} title={t(lang, 'Создать узел из текущей заметки')} className="text-xs px-2 py-1 rounded bg-accent/10 text-accent dark:text-dark-accent">{t(lang, 'Из заметки')}</button>
        )}

        <div className="w-px h-4 bg-border-light dark:bg-dark-border mx-0.5" />

        <button onClick={undo} disabled={undoStack.length === 0} title="Ctrl+Z" className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated disabled:opacity-35"><Undo2 className="w-3.5 h-3.5" /></button>
        <button onClick={redo} disabled={redoStack.length === 0} title="Ctrl+Y" className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated disabled:opacity-35"><Redo2 className="w-3.5 h-3.5" /></button>

        <div className="w-px h-4 bg-border-light dark:bg-dark-border mx-0.5" />

        <select
          defaultValue=""
          onChange={(e) => { if (e.target.value) applyLayout(e.target.value as LayoutKind); e.target.value = ''; }}
          className="input text-xs py-1 w-auto"
          title={t(lang, 'Авто-раскладка')}
        >
          <option value="">{t(lang, 'Раскладка...')}</option>
          <option value="right">{t(lang, 'Дерево вправо')}</option>
          <option value="down">{t(lang, 'Сверху вниз')}</option>
          <option value="radial">{t(lang, 'Радиальная звезда')}</option>
        </select>

        <button
          onClick={() => convertToBinder(selected || undefined)}
          className="text-xs px-2 py-1 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 flex items-center gap-1 font-medium"
          title={t(lang, 'Преобразовать ветку (или всю карту) в папки и документы рукописи')}
        >
          <FolderOutput className="w-3.5 h-3.5" /> {convertedNotice ? t(lang, 'Создано в Дереве!') : t(lang, 'В рукопись')}
        </button>

        <div ref={exportMenuRef} className="relative">
          <button onClick={() => setShowExportMenu((v) => !v)} className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated flex items-center gap-1">
            <Download className="w-3 h-3" /> {t(lang, 'Экспорт')}
          </button>
          {showExportMenu && (
            <div className="absolute left-0 mt-1 w-40 rounded-lg border border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg shadow-xl z-30 p-1 text-xs">
              <button onClick={() => exportText('svg')} className="w-full text-left px-2.5 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">SVG ({t(lang, 'вектор')})</button>
              <button onClick={() => exportText('md')} className="w-full text-left px-2.5 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">Markdown (.md)</button>
              <button onClick={() => exportText('opml')} className="w-full text-left px-2.5 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">OPML 2.0 (.opml)</button>
              <button onClick={() => exportText('txt')} className="w-full text-left px-2.5 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">{t(lang, 'Текст')} (.txt)</button>
            </div>
          )}
        </div>

        <div className="flex-1" />

        <div className="relative">
          <Search className="w-3 h-3 absolute left-2 top-2 text-ink-tertiary" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t(lang, 'Поиск идеи...')} className="input text-xs pl-6 py-1 w-32" />
        </div>
        <button onClick={() => setZoom((z) => Math.max(0.25, z - 0.12))} className="p-1"><ZoomOut className="w-4 h-4" /></button>
        <span className="text-xs w-9 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
        <button onClick={() => setZoom((z) => Math.min(2.2, z + 0.12))} className="p-1"><ZoomIn className="w-4 h-4" /></button>
        <button onClick={() => fitToContent()} title={t(lang, 'Вместить карту')} className="p-1"><Maximize className="w-4 h-4" /></button>
      </div>

      {linkingFrom && (
        <div className="px-4 py-1.5 bg-accent/15 text-accent dark:text-dark-accent text-xs flex items-center justify-between">
          <span>{t(lang, 'Кликните по второму узлу, чтобы соединить кросс-связью')}</span>
          <button onClick={() => setLinkingFrom(null)} className="underline">{t(lang, 'Отмена')}</button>
        </div>
      )}

      <div className="flex-1 flex min-h-0">
        {/* Infinite Canvas */}
        <div
          ref={canvasRef}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('[data-mind-node]')) return;
            panRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
            setSelected(null);
            setLinkingFrom(null);
          }}
          onDoubleClick={(e) => {
            if ((e.target as HTMLElement).closest('[data-mind-node]')) return;
            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
            const node: MindNode = {
              id: uid('mn'),
              parentId: '',
              text: t(lang, 'Новая идея'),
              x: (e.clientX - rect.left - pan.x) / zoom,
              y: (e.clientY - rect.top - pan.y) / zoom,
              color: mindColor,
            };
            commitNodes([...nodes, node]);
            setSelected(node.id);
          }}
          onContextMenu={(e) => {
            if ((e.target as HTMLElement).closest('[data-mind-node]')) return;
            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
            const wx = (e.clientX - rect.left - pan.x) / zoom;
            const wy = (e.clientY - rect.top - pan.y) / zoom;
            contextMenuManager.openFromEvent(
              e,
              [
                {
                  id: 'mm-new-here',
                  label: t(lang, 'Добавить идею сюда'),
                  icon: Plus,
                  onSelect: () => {
                    const node: MindNode = {
                      id: uid('mn'),
                      parentId: '',
                      text: t(lang, 'Новая идея'),
                      x: wx,
                      y: wy,
                      color: mindColor,
                    };
                    commitNodes([...nodes, node]);
                    setSelected(node.id);
                  },
                },
                { type: 'separator' },
                { id: 'mm-fit', label: t(lang, 'Поместить всё в экран'), icon: Maximize, onSelect: () => fitToContent() },
                { id: 'mm-zin', label: t(lang, 'Приблизить'), icon: ZoomIn, onSelect: () => setZoom((z) => Math.min(2, Number((z * 1.2).toFixed(2)))) },
                { id: 'mm-zout', label: t(lang, 'Отдалить'), icon: ZoomOut, onSelect: () => setZoom((z) => Math.max(0.3, Number((z / 1.2).toFixed(2)))) },
                { type: 'separator' },
                { id: 'mm-lay-right', label: t(lang, 'Раскладка: дерево'), onSelect: () => applyLayout('right') },
                { id: 'mm-lay-radial', label: t(lang, 'Раскладка: радиальная'), onSelect: () => applyLayout('radial') },
              ],
              { title: t(lang, 'Интеллект-карта') },
            );
          }}
          className="relative flex-1 overflow-hidden select-none"
          style={{
            backgroundImage: mindGrid ? 'radial-gradient(circle, rgba(150,140,120,0.25) 1px, transparent 1px)' : 'none',
            backgroundSize: `${Math.round(24 * zoom)}px ${Math.round(24 * zoom)}px`,
            backgroundPosition: `${Math.round(pan.x)}px ${Math.round(pan.y)}px`,
            cursor: linkingFrom ? 'crosshair' : panRef.current ? 'grabbing' : 'default',
          }}
        >
          <div style={{ position: 'absolute', left: Math.round(pan.x), top: Math.round(pan.y), width: 0, height: 0 }}>
            <div style={{ position: 'absolute', left: 0, top: 0, zoom, width: 0, height: 0 }}>
            <svg
              className="pointer-events-none"
              style={{ position: 'absolute', left: bounds.minX, top: bounds.minY, overflow: 'visible' }}
              width={bounds.w}
              height={bounds.h}
              viewBox={`${bounds.minX} ${bounds.minY} ${bounds.w} ${bounds.h}`}
            >
              {/* Curved Bézier parent-child branches */}
              {nodes.map((n) => {
                if (!visibleIds.has(n.id)) return null;
                const parent = nodeById.get(n.parentId);
                if (!parent) return null;
                const half = mindNodeWidth / 2;
                const px = (dragPos?.id === parent.id ? dragPos.x : parent.x) + half;
                const py = (dragPos?.id === parent.id ? dragPos.y : parent.y) + 24;
                const nx = (dragPos?.id === n.id ? dragPos.x : n.x) + half;
                const ny = (dragPos?.id === n.id ? dragPos.y : n.y) + 24;
                const dx = (nx - px) * 0.5;
                return (
                  <path
                    key={n.id}
                    d={`M ${px} ${py} C ${px + dx} ${py}, ${nx - dx} ${ny}, ${nx} ${ny}`}
                    fill="none"
                    stroke={n.color}
                    strokeWidth={2.2}
                    opacity={0.62}
                  />
                );
              })}

              {/* Cross-branch dashed association links */}
              {crossLinks.map((cl) => {
                const a = nodeById.get(cl.from);
                const b = nodeById.get(cl.to);
                if (!a || !b || !visibleIds.has(a.id) || !visibleIds.has(b.id)) return null;
                const half = mindNodeWidth / 2;
                const ax = (dragPos?.id === a.id ? dragPos.x : a.x) + half;
                const ay = (dragPos?.id === a.id ? dragPos.y : a.y) + 24;
                const bx = (dragPos?.id === b.id ? dragPos.x : b.x) + half;
                const by = (dragPos?.id === b.id ? dragPos.y : b.y) + 24;
                return (
                  <g key={cl.id}>
                    <line x1={ax} y1={ay} x2={bx} y2={by} stroke="#a855f7" strokeWidth={1.8} strokeDasharray="6 4" opacity={0.8} />
                    {cl.label && (
                      <text x={(ax + bx) / 2} y={(ay + by) / 2 - 5} textAnchor="middle" fontSize={11} fill="#a855f7">{cl.label}</text>
                    )}
                  </g>
                );
              })}
            </svg>

            {nodes.filter((n) => visibleIds.has(n.id)).map((n) => {
              const kids = childrenOf(n.id);
              const isSel = selected === n.id;
              const isReparentTarget = reparentHoverId === n.id;
              const isHit = q.trim() && n.text.toLowerCase().includes(q.trim().toLowerCase());
              const isCollapsed = collapsed.has(n.id);
              const fg = textOn(n.color);
              const posX = dragPos?.id === n.id ? dragPos.x : n.x;
              const posY = dragPos?.id === n.id ? dragPos.y : n.y;
              return (
                <div
                  key={n.id}
                  data-mind-node
                  onPointerDown={(e) => onPointerDown(e, n)}
                  onDoubleClick={(e) => { e.stopPropagation(); addNode(n.id); }}
                  onContextMenu={(e) => {
                    setSelected(n.id);
                    contextMenuManager.openFromEvent(
                      e,
                      [
                        { id: 'mmn-child', label: t(lang, 'Добавить потомка'), icon: Plus, shortcut: 'Tab', onSelect: () => addNode(n.id) },
                        { id: 'mmn-sibling', label: t(lang, 'Добавить соседа'), icon: Plus, shortcut: 'Enter', onSelect: () => addSibling(n.id) },
                        { id: 'mmn-link', label: t(lang, 'Связать с другим узлом'), icon: Link2, onSelect: () => setLinkingFrom(n.id) },
                        {
                          id: 'mmn-color-sub',
                          label: t(lang, 'Цвет узла'),
                          icon: Palette,
                          submenu: PALETTE.map((col, idx) => ({
                            id: `mmn-col-${idx}`,
                            label: col.toUpperCase(),
                            colorDot: col,
                            checked: n.color === col,
                            onSelect: () => updateNode(n.id, { color: col }, true),
                          })),
                        },
                        {
                          id: 'mmn-copy',
                          label: t(lang, 'Копировать текст'),
                          onSelect: () => { void copyTextToClipboard(n.text); },
                        },
                        { type: 'separator' },
                        {
                          id: 'mmn-delete',
                          label: t(lang, 'Удалить узел'),
                          icon: Trash2,
                          danger: true,
                          onSelect: () => { void removeNode(n.id); },
                        },
                      ],
                      { title: n.text || t(lang, 'Идея') },
                    );
                  }}
                  className="absolute rounded-xl shadow-md px-3 py-2 cursor-move select-none transition-shadow"
                  style={{
                    left: posX,
                    top: posY,
                    width: mindNodeWidth,
                    background: n.color,
                    color: fg,
                    outline: isReparentTarget ? '3px dashed #10b981' : isSel ? '3px solid rgb(var(--accent-rgb, 217 119 6))' : isHit ? '3px solid #fde047' : 'none',
                    outlineOffset: 3,
                    boxShadow: isSel ? '0 0 0 5px rgba(217, 119, 6, 0.22)' : undefined,
                  }}
                >
                  <div className="flex items-center gap-1">
                    {kids.length > 0 && (
                      <button onPointerDown={(e) => e.stopPropagation()} onClick={() => toggleCollapse(n.id)} className="opacity-90">
                        {isCollapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      </button>
                    )}
                    <input
                      value={n.text}
                      onPointerDown={(e) => e.stopPropagation()}
                      onChange={(e) => updateNode(n.id, { text: e.target.value })}
                      className="w-full bg-transparent border-none outline-none text-xs font-semibold"
                      style={{ color: fg }}
                    />
                  </div>
                  {notes[n.id] && <div className="text-[10px] opacity-85 mt-1 line-clamp-2">{notes[n.id]}</div>}
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-[10px] opacity-80">{kids.length > 0 ? (isCollapsed ? t(lang, '{count} скрыто', { count: kids.length }) : `${kids.length} ▼`) : ''}</span>
                    <div className="flex gap-1">
                      <button onPointerDown={(e) => e.stopPropagation()} onClick={() => addNode(n.id)} title={t(lang, 'Добавить потомка')} className="text-[10px] px-1 rounded bg-black/25 hover:bg-black/40">+</button>
                      <button onPointerDown={(e) => e.stopPropagation()} onClick={() => removeNode(n.id)} title={t(lang, 'Удалить')} className="text-[10px] px-1 rounded bg-black/25 hover:bg-black/40">✕</button>
                    </div>
                  </div>
                </div>
              );
            })}
            </div>
          </div>

          {/* Minimap */}
          {nodes.length > 1 && (
            <div
              onClick={() => fitToContent()}
              title={t(lang, 'Нажмите, чтобы вместить всю карту')}
              className="absolute right-3 bottom-3 w-36 h-24 rounded-lg border border-border-light dark:border-dark-border bg-paper-surface/90 dark:bg-dark-surface/90 backdrop-blur-sm shadow-lg p-1.5 cursor-pointer"
            >
              <svg viewBox={`${bounds.minX} ${bounds.minY} ${bounds.w} ${bounds.h}`} className="w-full h-full">
                {nodes.map((n) => (
                  <rect key={`mm-${n.id}`} x={n.x} y={n.y} width={mindNodeWidth} height={42} rx={10} fill={n.color} opacity={selected === n.id ? 1 : 0.75} />
                ))}
              </svg>
            </div>
          )}
        </div>

        {/* Right Node Inspector */}
        <div className="w-72 border-l border-border-light dark:border-dark-border flex flex-col bg-paper-surface/50 dark:bg-dark-surface/50">
          <div className="p-3 text-[11px] text-ink-tertiary dark:text-dark-text-tertiary border-b border-border-light dark:border-dark-border">
            {t(lang, 'Узлов:')} {nodes.length} · {t(lang, 'Уровней:')} {maxDepth + 1} · {t(lang, 'Колесо — масштаб · Перетащите узел на другой для вложения')}
          </div>
          <div className="flex-1 overflow-auto custom-scrollbar p-3">
            {!sel ? (
              <p className="text-xs text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'Выберите узел для заметок, связей и цвета.')}</p>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-medium mb-1">{t(lang, 'Текст')}</label>
                  <input value={sel.text} onChange={(e) => updateNode(sel.id, { text: e.target.value })} className="input text-sm" />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">{t(lang, 'Заметка')}</label>
                  <textarea
                    ref={noteTextareaRef}
                    value={notes[sel.id] || ''}
                    onChange={(e) => setNotes({ ...notes, [sel.id]: e.target.value })}
                    rows={3}
                    className="textarea text-sm"
                    placeholder={t(lang, 'Подробность, пример, ссылка...')}
                    style={{ overflow: 'hidden' }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1 flex items-center gap-1"><Palette className="w-3 h-3" /> {t(lang, 'Цвет')}</label>
                  <div className="flex flex-wrap gap-1">
                    {PALETTE.map((c) => (
                      <button key={c} onClick={() => updateNode(sel.id, { color: c }, true)} className={`w-6 h-6 rounded-full border-2 ${sel.color === c ? 'border-ink dark:border-dark-text' : 'border-transparent'}`} style={{ background: c }} />
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {sel.docId && (
                    <button
                      onClick={() => {
                        const doc = findDoc(sel.docId!);
                        if (doc) { selectNode(doc); setView('editor'); }
                      }}
                      className="text-xs px-2 py-1 rounded bg-accent/15 text-accent dark:text-dark-accent"
                    >
                      {t(lang, 'Открыть документ')}
                    </button>
                  )}
                  <button
                    onClick={() => setLinkingFrom(sel.id)}
                    className="text-xs px-2 py-1 rounded bg-purple-500/12 text-purple-700 dark:text-purple-300 flex items-center gap-1"
                  >
                    <Link2 className="w-3 h-3" /> {t(lang, 'Кросс-связь')}
                  </button>
                  <button onClick={() => convertToBinder(sel.id)} className="text-xs px-2 py-1 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                    <FolderOutput className="w-3 h-3" /> {t(lang, 'Ветку в Дерево')}
                  </button>
                  <button onClick={() => duplicateNode(sel)} className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated">{t(lang, 'Дублировать')}</button>
                  <button onClick={() => updateNode(sel.id, { parentId: '' }, true)} className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated">{t(lang, 'Сделать корнем')}</button>
                  <button onClick={() => removeNode(sel.id)} className="text-xs px-2 py-1 rounded bg-red-500/10 text-red-500 flex items-center gap-1"><Trash2 className="w-3 h-3" /> {t(lang, 'Удалить')}</button>
                </div>

                {/* Cross links attached to this node */}
                {crossLinks.filter((l) => l.from === sel.id || l.to === sel.id).length > 0 && (
                  <div className="pt-2 border-t border-border-light dark:border-dark-border space-y-1.5">
                    <div className="text-[11px] font-semibold">{t(lang, 'Кросс-связи узла')}</div>
                    {crossLinks.filter((l) => l.from === sel.id || l.to === sel.id).map((cl) => {
                      const other = nodeById.get(cl.from === sel.id ? cl.to : cl.from);
                      return (
                        <div key={cl.id} className="flex items-center gap-1 text-xs">
                          <span className="truncate flex-1">↔ {other?.text || '?'}</span>
                          <input
                            value={cl.label}
                            onChange={(e) => setCrossLinks(crossLinks.map((x) => (x.id === cl.id ? { ...x, label: e.target.value } : x)))}
                            placeholder={t(lang, 'Подпись')}
                            className="input text-[10px] py-0.5 w-20"
                          />
                          <button onClick={() => setCrossLinks(crossLinks.filter((x) => x.id !== cl.id))} className="text-red-500 px-1">✕</button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
