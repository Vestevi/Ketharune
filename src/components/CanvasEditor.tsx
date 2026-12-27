import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  StickyNote,
  Link2,
  BoxSelect,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Grid,
  Undo2,
  Redo2,
  Trash2,
  Copy,
  ExternalLink,
  Search,
  LayoutGrid,
  ArrowRight,
  ArrowLeftRight,
  Download,
  Plus,
  X,
  Check,
  Magnet,
  AlignLeft,
  AlignCenter,
  Columns,
  GripHorizontal,
  Pencil,
} from 'lucide-react';
import type { Node } from '../types';
import { useStore } from '../store/useStore';
import { displayTitle, flattenWithPath, type DocEntry } from '../utils/nodes';
import { normalizeTitle } from '../utils/graph';
import { displayFileName, getNodeFileExt } from '../utils/fileTypes';
import { contextMenuManager, copyTextToClipboard } from '../core/ContextMenuManager';
import { renderMarkdownBlocks, type InlineToken, type MarkdownBlock } from '../utils/markdown';
import { handleTextareaProShortcut } from '../utils/textHotkeys';
import {
  CANVAS_PRESET_COLORS,
  computeEdgePath,
  getCanvasBounds,
  getSideAnchor,
  isNodeInsideGroup,
  makeCanvasId,
  parseCanvasJson,
  resolveCanvasColor,
  serializeCanvasJson,
  type CanvasDocument,
  type CanvasEdge,
  type CanvasNode,
  type CanvasSide,
  type FileCanvasNode,
  type GroupCanvasNode,
  type LinkCanvasNode,
  type TextCanvasNode,
} from '../utils/canvasModel';
import { downloadTextFile } from '../utils/exportOutline';
import { t } from '../i18n';

interface Props {
  node: Node;
}

type ResizeHandle = 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';

type CanvasNodeDraft =
  | Omit<TextCanvasNode, 'id' | 'x' | 'y'>
  | Omit<FileCanvasNode, 'id' | 'x' | 'y'>
  | Omit<LinkCanvasNode, 'id' | 'x' | 'y'>
  | Omit<GroupCanvasNode, 'id' | 'x' | 'y'>;

const SIDES: CanvasSide[] = ['top', 'right', 'bottom', 'left'];

function CanvasInlineTokens({
  tokens,
  onOpenWiki,
}: {
  tokens: InlineToken[];
  onOpenWiki: (target: string) => void;
}) {
  return (
    <>
      {tokens.map((tok, i) => {
        if (tok.type === 'bold') return <strong key={i} className="font-semibold">{tok.value}</strong>;
        if (tok.type === 'italic') return <em key={i} className="italic">{tok.value}</em>;
        if (tok.type === 'strike') return <del key={i} className="opacity-70">{tok.value}</del>;
        if (tok.type === 'highlight') return <mark key={i} className="px-0.5 rounded bg-amber-400/25 text-inherit">{tok.value}</mark>;
        if (tok.type === 'code') return <code key={i} className="px-1 py-0.5 rounded bg-black/10 dark:bg-white/10 font-mono text-[11px]">{tok.value}</code>;
        if (tok.type === 'footnoteRef') return <sup key={i} className="text-[10px] text-accent dark:text-amber-400">[{tok.id}]</sup>;
        if (tok.type === 'wikink' || tok.type === 'embed') {
          const label = tok.type === 'wikink' ? tok.label : tok.target;
          return (
            <button
              key={i}
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onOpenWiki(tok.target);
              }}
              className="text-accent dark:text-amber-400 hover:underline font-medium"
            >
              {label}
            </button>
          );
        }
        return <span key={i}>{tok.value}</span>;
      })}
    </>
  );
}

const CanvasMarkdownView = memo(function CanvasMarkdownView({
  text,
  onOpenWiki,
}: {
  text: string;
  onOpenWiki: (target: string) => void;
}) {
  const blocks = useMemo<MarkdownBlock[]>(() => {
    const cleaned = text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
    return renderMarkdownBlocks(cleaned);
  }, [text]);

  return (
    <div className="space-y-1.5 text-[12.5px] leading-relaxed break-words text-ink/90 dark:text-zinc-200">
      {blocks.map((blk, i) => {
        if (blk.type === 'heading') {
          const cls =
            blk.level === 1
              ? 'text-[15px] font-bold text-ink dark:text-zinc-100 mt-1'
              : blk.level === 2
                ? 'text-[14px] font-bold text-ink dark:text-zinc-100 mt-1'
                : 'text-[13px] font-semibold text-ink dark:text-zinc-100';
          return (
            <div key={i} className={cls}>
              <CanvasInlineTokens tokens={blk.tokens} onOpenWiki={onOpenWiki} />
            </div>
          );
        }
        if (blk.type === 'quote') {
          return (
            <blockquote key={i} className="pl-2.5 border-l-2 border-accent/60 dark:border-amber-400/60 italic opacity-85">
              <CanvasInlineTokens tokens={blk.tokens} onOpenWiki={onOpenWiki} />
            </blockquote>
          );
        }
        if (blk.type === 'callout') {
          return (
            <div key={i} className="p-2 rounded-lg bg-accent/10 border border-accent/25 text-[11.5px] space-y-0.5">
              <div className="font-semibold">{blk.title}</div>
              {blk.body.map((row, rIdx) => (
                <div key={rIdx}><CanvasInlineTokens tokens={row} onOpenWiki={onOpenWiki} /></div>
              ))}
            </div>
          );
        }
        if (blk.type === 'checkbox') {
          return (
            <div key={i} className="flex items-start gap-1.5">
              <span className={`mt-0.5 inline-block w-3 h-3 rounded border shrink-0 text-center text-[9px] leading-3 ${blk.checked ? 'bg-accent border-accent text-white' : 'border-ink-tertiary/60 dark:border-zinc-500'}`}>
                {blk.checked ? '✓' : ''}
              </span>
              <span className={blk.checked ? 'line-through opacity-60' : ''}>
                <CanvasInlineTokens tokens={blk.tokens} onOpenWiki={onOpenWiki} />
              </span>
            </div>
          );
        }
        if (blk.type === 'list') {
          return (
            <div key={i} className="flex items-start gap-1.5 pl-1">
              <span className="opacity-60 shrink-0">{blk.ordered ? '•' : '•'}</span>
              <div><CanvasInlineTokens tokens={blk.tokens} onOpenWiki={onOpenWiki} /></div>
            </div>
          );
        }
        if (blk.type === 'codeblock') {
          return (
            <pre key={i} className="p-2 rounded-lg bg-black/10 dark:bg-black/35 font-mono text-[11px] overflow-x-auto">
              <code>{blk.code}</code>
            </pre>
          );
        }
        if (blk.type === 'hr') {
          return <hr key={i} className="border-border-light dark:border-white/15 my-2" />;
        }
        if (blk.type === 'table') {
          return (
            <div key={i} className="overflow-x-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr>
                    {blk.headers.map((h, hi) => (
                      <th key={hi} className="text-left px-1.5 py-1 border-b border-border-light dark:border-white/15 font-semibold">
                        <CanvasInlineTokens tokens={h} onOpenWiki={onOpenWiki} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {blk.rows.map((r, ri) => (
                    <tr key={ri}>
                      {r.map((cell, ci) => (
                        <td key={ci} className="px-1.5 py-1 border-b border-border-light/50 dark:border-white/10">
                          <CanvasInlineTokens tokens={cell} onOpenWiki={onOpenWiki} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (blk.type === 'toggle') {
          return (
            <div key={i} className="text-[12px]">
              <div className="font-semibold">▸ {blk.title}</div>
            </div>
          );
        }
        if (blk.type === 'footnoteDef') {
          return (
            <div key={i} className="text-[11px] opacity-75">
              [{blk.id}] <CanvasInlineTokens tokens={blk.tokens} onOpenWiki={onOpenWiki} />
            </div>
          );
        }
        return (
          <p key={i}>
            <CanvasInlineTokens tokens={blk.tokens} onOpenWiki={onOpenWiki} />
          </p>
        );
      })}
    </div>
  );
});

function countCardWords(raw: string): number {
  const cleaned = raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`[\]()]/g, ' ')
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

function getCardHeaderTitle(text: string, fallback: string): string {
  const firstLine = text
    .split(/\r?\n/)
    .map((l) => l.replace(/^#+\s*/, '').replace(/^[-*+]\s+/, '').trim())
    .find(Boolean);
  if (!firstLine) return fallback;
  return firstLine.length > 36 ? `${firstLine.slice(0, 35)}…` : firstLine;
}

function getLinkHost(rawUrl: string, fallback: string): string {
  if (!rawUrl.trim()) return fallback;
  try {
    const parsed = new URL(rawUrl.includes('://') ? rawUrl : `https://${rawUrl}`);
    return parsed.hostname.replace(/^www\./i, '') || fallback;
  } catch {
    return rawUrl.slice(0, 32);
  }
}

export function CanvasEditor({ node }: Props) {
  const currentProject = useStore((s) => s.currentProject);
  const updateNode = useStore((s) => s.updateNode);
  const selectNode = useStore((s) => s.selectNode);
  const setView = useStore((s) => s.setView);
  const lang = useStore((s) => s.language);
  const theme = useStore((s) => s.theme);
  const isDarkTheme = theme === 'dark';
  const [binderDragOver, setBinderDragOver] = useState(false);

  const [doc, setDoc] = useState<CanvasDocument>(() => parseCanvasJson(node.content || ''));
  const docRef = useRef<CanvasDocument>(doc);
  docRef.current = doc;

  // Track last serialized content we wrote so external JSON edits sync back cleanly
  const lastWrittenRef = useRef<string>(node.content || '');
  const persistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const historyRef = useRef<CanvasDocument[]>([]);
  const futureRef = useRef<CanvasDocument[]>([]);
  const [histTick, setHistTick] = useState(0);

  useEffect(() => {
    const incoming = node.content || '';
    if (incoming !== lastWrittenRef.current) {
      lastWrittenRef.current = incoming;
      const parsed = parseCanvasJson(incoming);
      setDoc(parsed);
      historyRef.current = [];
      futureRef.current = [];
      setHistTick((v) => v + 1);
      setSelectedIds(new Set());
      setSelectedEdgeId(null);
      setEditingId(null);
    }
  }, [node.id, node.content]);

  useEffect(() => () => {
    if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
  }, []);

  const commitDoc = useCallback(
    (next: CanvasDocument, recordHistory = true) => {
      if (recordHistory) {
        historyRef.current.push(docRef.current);
        if (historyRef.current.length > 60) historyRef.current.shift();
        futureRef.current = [];
        setHistTick((v) => v + 1);
      }
      setDoc(next);
      docRef.current = next;
      if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
      persistTimerRef.current = setTimeout(() => {
        const serialized = serializeCanvasJson(docRef.current);
        lastWrittenRef.current = serialized;
        updateNode(node.id, { content: serialized });
      }, 120);
    },
    [node.id, updateNode],
  );

  const flushPersist = useCallback(() => {
    if (persistTimerRef.current) {
      clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    const serialized = serializeCanvasJson(docRef.current);
    if (serialized !== lastWrittenRef.current) {
      lastWrittenRef.current = serialized;
      updateNode(node.id, { content: serialized });
    }
  }, [node.id, updateNode]);

  useEffect(() => flushPersist, [flushPersist]);

  const undo = useCallback(() => {
    const prev = historyRef.current.pop();
    if (!prev) return;
    futureRef.current.push(docRef.current);
    setHistTick((v) => v + 1);
    setDoc(prev);
    docRef.current = prev;
    const serialized = serializeCanvasJson(prev);
    lastWrittenRef.current = serialized;
    updateNode(node.id, { content: serialized });
  }, [node.id, updateNode]);

  const redo = useCallback(() => {
    const next = futureRef.current.pop();
    if (!next) return;
    historyRef.current.push(docRef.current);
    setHistTick((v) => v + 1);
    setDoc(next);
    docRef.current = next;
    const serialized = serializeCanvasJson(next);
    lastWrittenRef.current = serialized;
    updateNode(node.id, { content: serialized });
  }, [node.id, updateNode]);

  // Camera & viewport
  const containerRef = useRef<HTMLDivElement>(null);
  const [cam, setCam] = useState({ x: 80, y: 80, k: 0.9 });
  const camRef = useRef(cam);
  camRef.current = cam;
  const [showGrid, setShowGrid] = useState(true);
  const [snapGrid, setSnapGrid] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingEdgeLabelId, setEditingEdgeLabelId] = useState<string | null>(null);
  const [filePickerOpen, setFilePickerOpen] = useState(false);
  const [filePickerQuery, setFilePickerQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [draggingIds, setDraggingIds] = useState<Set<string> | null>(null);
  const [marquee, setMarquee] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [connectDraft, setConnectDraft] = useState<{
    fromId: string;
    fromSide: CanvasSide;
    sx: number;
    sy: number;
    tx: number;
    ty: number;
  } | null>(null);
  const connectDraftRef = useRef(connectDraft);
  connectDraftRef.current = connectDraft;
  const dragRafRef = useRef<number>(0);
  const pendingPointerRef = useRef<{ x: number; y: number } | null>(null);

  const dragStateRef = useRef<
    | { kind: 'pan'; sx: number; sy: number; ox: number; oy: number }
    | { kind: 'move'; sx: number; sy: number; origins: Map<string, { x: number; y: number }>; snapshot: CanvasDocument; moved: boolean }
    | { kind: 'resize'; id: string; handle: ResizeHandle; sx: number; sy: number; orig: { x: number; y: number; w: number; h: number }; snapshot: CanvasDocument }
    | { kind: 'marquee'; sx: number; sy: number; wx0: number; wy0: number }
    | null
  >(null);

  // Project document lookup (supports full relative path, folder/title, title.ext, and bare title!)
  const projectBinder = currentProject?.binder;
  const docEntries = useMemo<DocEntry[]>(
    () => (projectBinder ? flattenWithPath(projectBinder) : []),
    [projectBinder],
  );

  const docLookup = useMemo(() => {
    const map = new Map<string, Node>();
    for (const e of docEntries) {
      const n = e.node;
      const ext = getNodeFileExt(n);
      const rawTitle = n.title.replace(/\u200B/g, '');
      const fullPath = [...e.path, rawTitle].join('/').replace(/\\/g, '/');
      const add = (key: string) => {
        const k = normalizeTitle(key.replace(/\\/g, '/').replace(/^\.\//, ''));
        if (k && !map.has(k)) map.set(k, n);
      };
      add(fullPath);
      if (ext) {
        add(`${fullPath}.${ext}`);
        add(`${rawTitle}.${ext}`);
      }
      add(rawTitle);
      if (ext && rawTitle.toLowerCase().endsWith(`.${ext}`)) {
        add(rawTitle.slice(0, -(ext.length + 1)));
      }
    }
    return map;
  }, [docEntries]);

  const resolveLinkedDoc = useCallback(
    (fileRef: string): Node | null => {
      if (!fileRef) return null;
      const cleaned = fileRef.replace(/\\/g, '/').replace(/^\.\//, '').split('#')[0].trim();
      const norm = normalizeTitle(cleaned);
      if (docLookup.has(norm)) return docLookup.get(norm)!;
      const noMd = norm.replace(/\.(md|markdown|txt)$/i, '');
      if (docLookup.has(noMd)) return docLookup.get(noMd)!;
      const base = cleaned.split('/').pop() || '';
      const baseNorm = normalizeTitle(base);
      if (docLookup.has(baseNorm)) return docLookup.get(baseNorm)!;
      const baseNoExt = baseNorm.replace(/\.[^.]+$/, '');
      if (docLookup.has(baseNoExt)) return docLookup.get(baseNoExt)!;
      return null;
    },
    [docLookup],
  );

  const fitView = useCallback((targetDoc: CanvasDocument = docRef.current) => {
    const el = containerRef.current;
    if (!el) return;
    const w = Math.max(200, el.clientWidth);
    const h = Math.max(200, el.clientHeight);
    const b = getCanvasBounds(targetDoc.nodes);
    if (!b) {
      setCam({ x: w / 2, y: h / 2, k: 1 });
      return;
    }
    const bw = Math.max(160, b.maxX - b.minX);
    const bh = Math.max(120, b.maxY - b.minY);
    const k = Math.max(0.15, Math.min(1.2, Math.min((w - 140) / bw, (h - 160) / bh)));
    const cx = (b.minX + b.maxX) / 2;
    const cy = (b.minY + b.maxY) / 2;
    setCam({ x: w / 2 - cx * k, y: h / 2 - cy * k, k });
  }, []);

  // Auto-fit once on initial open of a canvas file
  const fittedForIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (fittedForIdRef.current === node.id) return;
    fittedForIdRef.current = node.id;
    requestAnimationFrame(() => fitView(docRef.current));
  }, [node.id, fitView]);

  const snap = useCallback((v: number) => (snapGrid ? Math.round(v / 20) * 20 : Math.round(v)), [snapGrid]);

  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return { x: 0, y: 0 };
    const r = el.getBoundingClientRect();
    return {
      x: (clientX - r.left - camRef.current.x) / camRef.current.k,
      y: (clientY - r.top - camRef.current.y) / camRef.current.k,
    };
  }, []);

  const zoomAt = useCallback((factor: number, clientX?: number, clientY?: number) => {
    const el = containerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const mx = clientX !== undefined ? clientX - r.left : r.width / 2;
    const my = clientY !== undefined ? clientY - r.top : r.height / 2;
    const prev = camRef.current;
    const nextK = Math.max(0.12, Math.min(3.0, prev.k * factor));
    const wx = (mx - prev.x) / prev.k;
    const wy = (my - prev.y) / prev.k;
    setCam({ x: mx - wx * nextK, y: my - wy * nextK, k: nextK });
  }, []);

  // Wheel zoom (non-passive so browser never scrolls)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      // Allow scrolling inside an active editing/focused card textarea
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.closest('[data-canvas-scroll="true"]'))) {
        if (!e.ctrlKey && !e.metaKey) return;
      }
      e.preventDefault();
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        zoomAt(factor, e.clientX, e.clientY);
      } else {
        setCam((prev) => ({ ...prev, x: prev.x - e.deltaX, y: prev.y - e.deltaY }));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  // Global pointer move / up coalesced via requestAnimationFrame for locked 60/120 FPS zero-lag dragging
  useEffect(() => {
    const applyPointerMove = () => {
      dragRafRef.current = 0;
      const pt = pendingPointerRef.current;
      if (!pt) return;
      pendingPointerRef.current = null;

      if (connectDraftRef.current) {
        const wp = screenToWorld(pt.x, pt.y);
        setConnectDraft((prev) => (prev ? { ...prev, tx: wp.x, ty: wp.y } : null));
        return;
      }
      const st = dragStateRef.current;
      if (!st) return;
      if (st.kind === 'pan') {
        const nextCam = { ...camRef.current, x: st.ox + (pt.x - st.sx), y: st.oy + (pt.y - st.sy) };
        camRef.current = nextCam;
        setCam(nextCam);
      } else if (st.kind === 'move') {
        const dx = (pt.x - st.sx) / camRef.current.k;
        const dy = (pt.y - st.sy) / camRef.current.k;
        if (Math.hypot(dx, dy) > 2) st.moved = true;
        const nextNodes = st.snapshot.nodes.map((n) => {
          const orig = st.origins.get(n.id);
          if (!orig) return n;
          return { ...n, x: snap(orig.x + dx), y: snap(orig.y + dy) };
        });
        const nextDoc: CanvasDocument = { ...st.snapshot, nodes: nextNodes };
        docRef.current = nextDoc;
        setDoc(nextDoc);
      } else if (st.kind === 'resize') {
        const dx = (pt.x - st.sx) / camRef.current.k;
        const dy = (pt.y - st.sy) / camRef.current.k;
        const { x, y, w, h } = st.orig;
        let nx = x, ny = y, nw = w, nh = h;
        if (st.handle.includes('e')) nw = Math.max(160, snap(w + dx));
        if (st.handle.includes('s')) nh = Math.max(96, snap(h + dy));
        if (st.handle.includes('w')) {
          const candW = Math.max(160, snap(w - dx));
          nx = x + (w - candW);
          nw = candW;
        }
        if (st.handle.includes('n')) {
          const candH = Math.max(96, snap(h - dy));
          ny = y + (h - candH);
          nh = candH;
        }
        const nextNodes = st.snapshot.nodes.map((n) =>
          n.id === st.id ? { ...n, x: nx, y: ny, width: nw, height: nh } : n,
        );
        const nextDoc: CanvasDocument = { ...st.snapshot, nodes: nextNodes };
        docRef.current = nextDoc;
        setDoc(nextDoc);
      } else if (st.kind === 'marquee') {
        const wp = screenToWorld(pt.x, pt.y);
        setMarquee({ x0: st.wx0, y0: st.wy0, x1: wp.x, y1: wp.y });
      }
    };

    const onMove = (e: PointerEvent) => {
      if (!connectDraftRef.current && !dragStateRef.current) return;
      pendingPointerRef.current = { x: e.clientX, y: e.clientY };
      if (!dragRafRef.current) {
        dragRafRef.current = window.requestAnimationFrame(applyPointerMove);
      }
    };

    const onUp = (e: PointerEvent) => {
      if (dragRafRef.current) {
        window.cancelAnimationFrame(dragRafRef.current);
        applyPointerMove();
      }
      setDraggingIds(null);
      const draft = connectDraftRef.current;
      if (draft) {
        const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
        const portEl = el?.closest<HTMLElement>('[data-canvas-port]');
        const cardEl = el?.closest<HTMLElement>('[data-canvas-card]');
        const targetId = portEl?.dataset.canvasNode || cardEl?.dataset.canvasCard;
        const targetSide = (portEl?.dataset.canvasPort as CanvasSide | undefined) || 'left';
        if (targetId && targetId !== draft.fromId) {
          const exists = docRef.current.edges.some(
            (ed) => ed.fromNode === draft.fromId && ed.toNode === targetId,
          );
          if (!exists) {
            const newEdge: CanvasEdge = {
              id: makeCanvasId(),
              fromNode: draft.fromId,
              fromSide: draft.fromSide,
              toNode: targetId,
              toSide: targetSide,
              toEnd: 'arrow',
            };
            commitDoc({ ...docRef.current, edges: [...docRef.current.edges, newEdge] });
            setSelectedEdgeId(newEdge.id);
            setSelectedIds(new Set());
          }
        }
        setConnectDraft(null);
        return;
      }

      const st = dragStateRef.current;
      dragStateRef.current = null;
      if (!st) return;

      if (st.kind === 'move' && st.moved) {
        historyRef.current.push(st.snapshot);
        if (historyRef.current.length > 60) historyRef.current.shift();
        futureRef.current = [];
        setHistTick((v) => v + 1);
        flushPersist();
      } else if (st.kind === 'resize') {
        historyRef.current.push(st.snapshot);
        if (historyRef.current.length > 60) historyRef.current.shift();
        futureRef.current = [];
        setHistTick((v) => v + 1);
        flushPersist();
      } else if (st.kind === 'marquee') {
        const wp = screenToWorld(e.clientX, e.clientY);
        const minX = Math.min(st.wx0, wp.x);
        const maxX = Math.max(st.wx0, wp.x);
        const minY = Math.min(st.wy0, wp.y);
        const maxY = Math.max(st.wy0, wp.y);
        const nextSel = new Set<string>();
        for (const n of docRef.current.nodes) {
          const overlap = n.x + n.width >= minX && n.x <= maxX && n.y + n.height >= minY && n.y <= maxY;
          if (overlap) nextSel.add(n.id);
        }
        setSelectedIds(nextSel);
        setSelectedEdgeId(null);
        setMarquee(null);
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    return () => {
      if (dragRafRef.current) window.cancelAnimationFrame(dragRafRef.current);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [screenToWorld, snap, commitDoc, flushPersist]);

  const deleteSelected = useCallback(() => {
    if (selectedEdgeId) {
      commitDoc({
        ...docRef.current,
        edges: docRef.current.edges.filter((ed) => ed.id !== selectedEdgeId),
      });
      setSelectedEdgeId(null);
      return;
    }
    if (selectedIds.size === 0) return;
    commitDoc({
      nodes: docRef.current.nodes.filter((n) => !selectedIds.has(n.id)),
      edges: docRef.current.edges.filter((ed) => !selectedIds.has(ed.fromNode) && !selectedIds.has(ed.toNode)),
    });
    setSelectedIds(new Set());
  }, [selectedEdgeId, selectedIds, commitDoc]);

  const duplicateSelected = useCallback(() => {
    if (selectedIds.size === 0) return;
    const copies: CanvasNode[] = [];
    const nextSel = new Set<string>();
    for (const n of docRef.current.nodes) {
      if (!selectedIds.has(n.id)) continue;
      const cid = makeCanvasId();
      copies.push({ ...n, id: cid, x: n.x + 36, y: n.y + 36 });
      nextSel.add(cid);
    }
    commitDoc({ ...docRef.current, nodes: [...docRef.current.nodes, ...copies] });
    setSelectedIds(nextSel);
  }, [selectedIds, commitDoc]);

  const spawnAtPoint = useCallback(
    (partial: CanvasNodeDraft, worldX: number, worldY: number) => {
      const newNode = {
        ...partial,
        id: makeCanvasId(),
        x: snap(worldX - partial.width / 2),
        y: snap(worldY - partial.height / 2),
      } as CanvasNode;
      commitDoc({ ...docRef.current, nodes: [...docRef.current.nodes, newNode] });
      setSelectedIds(new Set([newNode.id]));
      setSelectedEdgeId(null);
      if (newNode.type === 'text' || newNode.type === 'group') {
        setEditingId(newNode.id);
      }
      return newNode;
    },
    [commitDoc, snap],
  );

  const spawnAtCenter = useCallback(
    (partial: CanvasNodeDraft) => {
      const el = containerRef.current;
      const w = el ? el.clientWidth : 800;
      const h = el ? el.clientHeight : 600;
      const cx = (w / 2 - camRef.current.x) / camRef.current.k;
      const cy = (h / 2 - camRef.current.y) / camRef.current.k;
      const jitter = (docRef.current.nodes.length % 5) * 18;
      return spawnAtPoint(partial, cx + jitter, cy + jitter);
    },
    [spawnAtPoint],
  );

  const addFileCard = useCallback(
    (entry: DocEntry, atWorld?: { x: number; y: number }) => {
      const ext = getNodeFileExt(entry.node);
      const rawTitle = entry.node.title.replace(/\u200B/g, '');
      const fullPath = [...entry.path, ext && !rawTitle.toLowerCase().endsWith(`.${ext}`) ? `${rawTitle}.${ext}` : rawTitle].join('/');
      const draft: CanvasNodeDraft = {
        type: 'file',
        file: fullPath,
        width: 340,
        height: 280,
      };
      if (atWorld) spawnAtPoint(draft, atWorld.x, atWorld.y);
      else spawnAtCenter(draft);
      setFilePickerOpen(false);
      setFilePickerQuery('');
    },
    [spawnAtCenter, spawnAtPoint],
  );

  const alignSelected = useCallback(
    (mode: 'left' | 'top' | 'distributeH') => {
      const picked = docRef.current.nodes.filter((n) => selectedIds.has(n.id));
      if (picked.length < 2) return;
      const posMap = new Map<string, { x: number; y: number }>();
      if (mode === 'left') {
        const minX = Math.min(...picked.map((n) => n.x));
        for (const n of picked) posMap.set(n.id, { x: minX, y: n.y });
      } else if (mode === 'top') {
        const minY = Math.min(...picked.map((n) => n.y));
        for (const n of picked) posMap.set(n.id, { x: n.x, y: minY });
      } else {
        const ordered = [...picked].sort((a, b) => a.x - b.x);
        let cursorX = ordered[0].x;
        for (const n of ordered) {
          posMap.set(n.id, { x: snap(cursorX), y: n.y });
          cursorX += n.width + 40;
        }
      }
      commitDoc({
        ...docRef.current,
        nodes: docRef.current.nodes.map((n) => {
          const p = posMap.get(n.id);
          return p ? { ...n, x: p.x, y: p.y } : n;
        }),
      });
    },
    [selectedIds, commitDoc, snap],
  );

  const openWikiTarget = useCallback(
    (target: string) => {
      const found = resolveLinkedDoc(target);
      if (found) {
        selectNode(found);
        setView('editor');
      }
    },
    [resolveLinkedDoc, selectNode, setView],
  );

  const autoArrange = useCallback(() => {
    const regulars = docRef.current.nodes.filter((n) => n.type !== 'group');
    if (regulars.length === 0) return;
    const cols = Math.max(1, Math.ceil(Math.sqrt(regulars.length)));
    const gapX = 60;
    const gapY = 60;
    const posMap = new Map<string, { x: number; y: number }>();
    let maxW = 320;
    let maxH = 260;
    for (const n of regulars) {
      if (n.width > maxW) maxW = n.width;
      if (n.height > maxH) maxH = n.height;
    }
    regulars.forEach((n, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      posMap.set(n.id, { x: c * (maxW + gapX), y: r * (maxH + gapY) });
    });
    const nextNodes = docRef.current.nodes.map((n) => {
      const p = posMap.get(n.id);
      return p ? { ...n, x: p.x, y: p.y } : n;
    });
    const nextDoc = { ...docRef.current, nodes: nextNodes };
    commitDoc(nextDoc);
    requestAnimationFrame(() => fitView(nextDoc));
  }, [commitDoc, fitView]);

  const exportSvg = useCallback(() => {
    const b = getCanvasBounds(docRef.current.nodes);
    if (!b) return;
    const pad = 40;
    const minX = b.minX - pad;
    const minY = b.minY - pad;
    const width = Math.max(200, b.maxX - b.minX + pad * 2);
    const height = Math.max(200, b.maxY - b.minY + pad * 2);
    const nodeMap = new Map(docRef.current.nodes.map((n) => [n.id, n]));
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const parts: string[] = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${width} ${height}" width="${width}" height="${height}">`,
      `<rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="#18181b"/>`,
    ];
    for (const e of docRef.current.edges) {
      const fn = nodeMap.get(e.fromNode);
      const tn = nodeMap.get(e.toNode);
      if (!fn || !tn) continue;
      const p = computeEdgePath(fn, tn, e.fromSide, e.toSide);
      const col = resolveCanvasColor(e.color) || '#94a3b8';
      parts.push(`<path d="${p.d}" fill="none" stroke="${col}" stroke-width="2"/>`);
    }
    for (const n of docRef.current.nodes) {
      const col = resolveCanvasColor(n.color) || '#52525b';
      parts.push(`<rect x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}" rx="12" fill="${n.type === 'group' ? 'rgba(255,255,255,0.04)' : '#27272a'}" stroke="${col}" stroke-width="2"/>`);
      const label = n.type === 'text' ? n.text.slice(0, 80) : n.type === 'file' ? n.file : n.type === 'link' ? n.url : n.label || '';
      parts.push(`<text x="${n.x + 14}" y="${n.y + 26}" fill="#f4f4f5" font-family="sans-serif" font-size="13">${esc(label)}</text>`);
    }
    parts.push('</svg>');
    downloadTextFile(`${displayTitle(node, lang) || 'canvas'}.svg`, parts.join('\n'), 'image/svg+xml;charset=utf-8');
  }, [node, lang]);

  // Keyboard shortcuts when canvas container has focus
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const ae = document.activeElement as HTMLElement | null;
    if (ae && (ae.tagName === 'TEXTAREA' || ae.tagName === 'INPUT')) {
      if (e.key === 'Escape') setEditingId(null);
      return;
    }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.code === 'KeyZ' && !e.shiftKey) {
      e.preventDefault();
      undo();
    } else if ((mod && e.shiftKey && e.code === 'KeyZ') || (mod && e.code === 'KeyY')) {
      e.preventDefault();
      redo();
    } else if (mod && e.code === 'KeyD') {
      e.preventDefault();
      duplicateSelected();
    } else if (mod && e.code === 'KeyF') {
      e.preventDefault();
      setSearchOpen(true);
    } else if (mod && e.code === 'KeyA') {
      e.preventDefault();
      setSelectedIds(new Set(docRef.current.nodes.map((n) => n.id)));
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      deleteSelected();
    } else if (e.key === 'Escape') {
      setSelectedIds(new Set());
      setSelectedEdgeId(null);
      setEditingId(null);
      setSearchOpen(false);
    }
  };

  const nodeMap = useMemo(() => new Map(doc.nodes.map((n) => [n.id, n])), [doc.nodes]);
  const sortedNodes = useMemo(
    () => [
      ...doc.nodes.filter((n) => n.type === 'group'),
      ...doc.nodes.filter((n) => n.type !== 'group'),
    ],
    [doc.nodes],
  );

  const selectedSingleNode = useMemo(
    () => (selectedIds.size === 1 ? nodeMap.get([...selectedIds][0]) ?? null : null),
    [selectedIds, nodeMap],
  );
  const selectedEdge = useMemo(
    () => (selectedEdgeId ? doc.edges.find((e) => e.id === selectedEdgeId) ?? null : null),
    [selectedEdgeId, doc.edges],
  );

  const filteredPickerDocs = useMemo(() => {
    const q = filePickerQuery.trim().toLowerCase();
    return docEntries
      .filter((e) => {
        if (e.node.id === node.id) return false;
        if (!q) return true;
        return (
          displayFileName(e.node, lang).toLowerCase().includes(q) ||
          e.path.join('/').toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [docEntries, filePickerQuery, lang, node.id]);

  const searchHits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return doc.nodes.filter((n) => {
      if (n.type === 'text') return n.text.toLowerCase().includes(q);
      if (n.type === 'file') return n.file.toLowerCase().includes(q);
      if (n.type === 'link') return n.url.toLowerCase().includes(q);
      return (n.label || '').toLowerCase().includes(q);
    });
  }, [doc.nodes, searchQuery]);

  const focusCanvasNode = (cn: CanvasNode) => {
    const el = containerRef.current;
    if (!el) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    const k = Math.max(0.75, camRef.current.k);
    setCam({ x: w / 2 - (cn.x + cn.width / 2) * k, y: h / 2 - (cn.y + cn.height / 2) * k, k });
    setSelectedIds(new Set([cn.id]));
    setSelectedEdgeId(null);
  };

  const setColorOnSelection = (color?: string) => {
    if (selectedEdgeId) {
      commitDoc({
        ...docRef.current,
        edges: docRef.current.edges.map((ed) =>
          ed.id === selectedEdgeId ? { ...ed, color } : ed,
        ),
      });
      return;
    }
    if (selectedIds.size === 0) return;
    commitDoc({
      ...docRef.current,
      nodes: docRef.current.nodes.map((n) =>
        selectedIds.has(n.id) ? { ...n, color } : n,
      ),
    });
  };

  const dotStep = Math.max(12, 24 * cam.k);

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onContextMenu={(e) => {
        const wp = screenToWorld(e.clientX, e.clientY);
        contextMenuManager.openFromEvent(
          e,
          [
            {
              id: 'cv-add-text',
              label: t(lang, 'Добавить заметку сюда'),
              icon: StickyNote,
              onSelect: () => { spawnAtPoint({ type: 'text', text: '', width: 260, height: 150 }, wp.x, wp.y); },
            },
            {
              id: 'cv-add-file',
              label: t(lang, 'Добавить файл из проекта'),
              icon: FileText,
              onSelect: () => { setFilePickerOpen(true); },
            },
            {
              id: 'cv-add-group',
              label: t(lang, 'Добавить группу сюда'),
              icon: BoxSelect,
              onSelect: () => { spawnAtPoint({ type: 'group', label: t(lang, 'Группа'), width: 420, height: 300 }, wp.x, wp.y); },
            },
            {
              id: 'cv-add-link',
              label: t(lang, 'Добавить веб-ссылку сюда'),
              icon: Link2,
              onSelect: () => { spawnAtPoint({ type: 'link', url: 'https://', width: 320, height: 160 }, wp.x, wp.y); },
            },
            { type: 'separator' },
            { id: 'cv-fit', label: t(lang, 'Поместить всё в экран'), icon: Maximize2, onSelect: () => fitView() },
            { id: 'cv-grid', label: t(lang, 'Сетка'), icon: Grid, checked: showGrid, onSelect: () => setShowGrid((v) => !v) },
            { id: 'cv-arrange', label: t(lang, 'Упорядочить карточки'), icon: LayoutGrid, onSelect: () => autoArrange() },
          ],
          { title: displayTitle(node, lang) || t(lang, 'Бесконечный холст') },
        );
      }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.canvasBg === 'true') {
          setEditingId(null);
          setEditingEdgeLabelId(null);
          if (e.shiftKey) {
            const wp = screenToWorld(e.clientX, e.clientY);
            dragStateRef.current = { kind: 'marquee', sx: e.clientX, sy: e.clientY, wx0: wp.x, wy0: wp.y };
            setMarquee({ x0: wp.x, y0: wp.y, x1: wp.x, y1: wp.y });
          } else {
            setSelectedIds(new Set());
            setSelectedEdgeId(null);
            dragStateRef.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, ox: camRef.current.x, oy: camRef.current.y };
          }
        }
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('application/x-ketharune-node')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          if (!binderDragOver) setBinderDragOver(true);
        }
      }}
      onDragLeave={() => {
        if (binderDragOver) setBinderDragOver(false);
      }}
      onDrop={(e) => {
        const droppedId = e.dataTransfer.getData('application/x-ketharune-node');
        setBinderDragOver(false);
        if (!droppedId || droppedId === node.id) return;
        e.preventDefault();
        const entry = docEntries.find((en) => en.node.id === droppedId);
        if (entry && entry.node.kind === 'document') {
          const wp = screenToWorld(e.clientX, e.clientY);
          addFileCard(entry, wp);
        }
      }}
      className={`relative w-full h-full overflow-hidden select-none bg-paper-surface dark:bg-[#171615] text-ink dark:text-zinc-100 outline-none cursor-grab active:cursor-grabbing ${binderDragOver ? 'ring-2 ring-inset ring-accent dark:ring-amber-400' : ''}`}
      style={
        showGrid
          ? {
              backgroundImage: isDarkTheme
                ? 'radial-gradient(rgba(255,255,255,0.13) 1px, transparent 1px)'
                : 'radial-gradient(rgba(24,24,27,0.16) 1px, transparent 1px)',
              backgroundSize: `${dotStep}px ${dotStep}px`,
              backgroundPosition: `${cam.x}px ${cam.y}px`,
            }
          : undefined
      }
    >
      {/* World transform layer */}
      <div
        data-canvas-bg="true"
        className="absolute inset-0 origin-top-left"
        style={{ transform: `translate3d(${cam.x}px, ${cam.y}px, 0) scale(${cam.k})` }}
      >
        {/* Edges SVG layer */}
        <svg className="absolute overflow-visible pointer-events-none" style={{ left: 0, top: 0, width: 1, height: 1 }}>
          <defs>
            <marker id="keth-canvas-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" />
            </marker>
          </defs>
          {doc.edges.map((ed) => {
            const fn = nodeMap.get(ed.fromNode);
            const tn = nodeMap.get(ed.toNode);
            if (!fn || !tn) return null;
            const p = computeEdgePath(fn, tn, ed.fromSide, ed.toSide);
            const isSel = selectedEdgeId === ed.id;
            const strokeColor = resolveCanvasColor(ed.color) || (isSel ? '#f59e0b' : 'rgba(203, 213, 225, 0.55)');
            return (
              <g key={ed.id} style={{ color: strokeColor }}>
                <path
                  d={p.d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={18}
                  style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedEdgeId(ed.id);
                    setSelectedIds(new Set());
                  }}
                />
                <path
                  d={p.d}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isSel ? 3 : 2}
                  markerEnd={ed.toEnd !== 'none' ? 'url(#keth-canvas-arrow)' : undefined}
                  markerStart={ed.fromEnd === 'arrow' ? 'url(#keth-canvas-arrow)' : undefined}
                />
              </g>
            );
          })}
          {connectDraft && (
            <path
              d={`M ${connectDraft.sx} ${connectDraft.sy} L ${connectDraft.tx} ${connectDraft.ty}`}
              fill="none"
              stroke="#f59e0b"
              strokeWidth={2.5}
              strokeDasharray="6 4"
            />
          )}
        </svg>

        {/* Edge labels */}
        {doc.edges.map((ed) => {
          if (!ed.label && editingEdgeLabelId !== ed.id) return null;
          const fn = nodeMap.get(ed.fromNode);
          const tn = nodeMap.get(ed.toNode);
          if (!fn || !tn) return null;
          const p = computeEdgePath(fn, tn, ed.fromSide, ed.toSide);
          return (
            <div
              key={`lbl-${ed.id}`}
              style={{ left: p.mx, top: p.my }}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-20"
              onPointerDown={(e) => e.stopPropagation()}
            >
              {editingEdgeLabelId === ed.id ? (
                <input
                  autoFocus
                  defaultValue={ed.label || ''}
                  onBlur={(e) => {
                    const val = e.target.value.trim();
                    commitDoc({
                      ...docRef.current,
                      edges: docRef.current.edges.map((x) =>
                        x.id === ed.id ? { ...x, label: val || undefined } : x,
                      ),
                    });
                    setEditingEdgeLabelId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    if (e.key === 'Escape') setEditingEdgeLabelId(null);
                  }}
                  className="px-2 py-0.5 rounded bg-zinc-900 border border-amber-400 text-xs text-white outline-none"
                />
              ) : (
                <button
                  type="button"
                  onDoubleClick={() => setEditingEdgeLabelId(ed.id)}
                  onClick={() => { setSelectedEdgeId(ed.id); setSelectedIds(new Set()); }}
                  className="px-2 py-0.5 rounded-full bg-zinc-900/95 border border-zinc-600 text-[11px] text-zinc-200 shadow-md"
                >
                  {ed.label}
                </button>
              )}
            </div>
          );
        })}

        {/* Cards */}
        {sortedNodes.map((cn) => {
          const isSel = selectedIds.has(cn.id);
          const isEdit = editingId === cn.id;
          const isHover = hoveredNodeId === cn.id;
          const accentHex = resolveCanvasColor(cn.color);
          const linked = cn.type === 'file' ? resolveLinkedDoc(cn.file) : null;
          const borderColor = isSel
            ? '#f59e0b'
            : accentHex ||
              (cn.type === 'group'
                ? isDarkTheme ? 'rgba(255,255,255,0.22)' : 'rgba(24,24,27,0.20)'
                : isDarkTheme ? 'rgba(255,255,255,0.16)' : 'rgba(24,24,27,0.14)');

          const startMove = (e: React.PointerEvent) => {
            if (isEdit) return;
            e.stopPropagation();
            const nextSel = e.shiftKey
              ? (() => {
                  const s = new Set(selectedIds);
                  if (s.has(cn.id)) s.delete(cn.id);
                  else s.add(cn.id);
                  return s;
                })()
              : isSel
                ? selectedIds
                : new Set([cn.id]);
            setSelectedIds(nextSel);
            setSelectedEdgeId(null);

            const origins = new Map<string, { x: number; y: number }>();
            for (const item of docRef.current.nodes) {
              if (nextSel.has(item.id)) {
                origins.set(item.id, { x: item.x, y: item.y });
                // Moving a group also drags all cards contained inside it!
                if (item.type === 'group') {
                  for (const child of docRef.current.nodes) {
                    if (child.id !== item.id && child.type !== 'group' && isNodeInsideGroup(child, item)) {
                      origins.set(child.id, { x: child.x, y: child.y });
                    }
                  }
                }
              }
            }
            setDraggingIds(new Set(origins.keys()));
            dragStateRef.current = {
              kind: 'move',
              sx: e.clientX,
              sy: e.clientY,
              origins,
              snapshot: docRef.current,
              moved: false,
            };
          };

          const startResize = (handle: ResizeHandle) => (e: React.PointerEvent) => {
            e.stopPropagation();
            setDraggingIds(new Set([cn.id]));
            dragStateRef.current = {
              kind: 'resize',
              id: cn.id,
              handle,
              sx: e.clientX,
              sy: e.clientY,
              orig: { x: cn.x, y: cn.y, w: cn.width, h: cn.height },
              snapshot: docRef.current,
            };
          };

          const startConnect = (side: CanvasSide) => (e: React.PointerEvent) => {
            e.stopPropagation();
            const pt = getSideAnchor(cn, side);
            setConnectDraft({
              fromId: cn.id,
              fromSide: side,
              sx: pt.x,
              sy: pt.y,
              tx: pt.x,
              ty: pt.y,
            });
          };

          const duplicateSingle = (e: React.MouseEvent) => {
            e.stopPropagation();
            const cloned: CanvasNode = { ...cn, id: makeCanvasId(), x: cn.x + 28, y: cn.y + 28 };
            commitDoc({ ...docRef.current, nodes: [...docRef.current.nodes, cloned] });
            setSelectedIds(new Set([cloned.id]));
            setSelectedEdgeId(null);
          };

          const deleteSingle = (e: React.MouseEvent) => {
            e.stopPropagation();
            commitDoc({
              nodes: docRef.current.nodes.filter((x) => x.id !== cn.id),
              edges: docRef.current.edges.filter((ed) => ed.fromNode !== cn.id && ed.toNode !== cn.id),
            });
            setSelectedIds((prev) => {
              const next = new Set(prev);
              next.delete(cn.id);
              return next;
            });
          };

          const isDraggingThis = Boolean(draggingIds?.has(cn.id));
          const isAnyDragging = draggingIds !== null;
          const groupChildCount =
            cn.type === 'group'
              ? doc.nodes.filter((child) => child.id !== cn.id && child.type !== 'group' && isNodeInsideGroup(child, cn)).length
              : 0;
          const cardWordCount =
            cn.type === 'text'
              ? countCardWords(cn.text)
              : cn.type === 'file' && linked
                ? countCardWords(linked.content)
                : 0;
          const linkedExt = linked ? getNodeFileExt(linked) : '';

          const cardBg =
            cn.type === 'group'
              ? accentHex
                ? `${accentHex}12`
                : isDarkTheme
                  ? 'rgba(255, 255, 255, 0.028)'
                  : 'rgba(24, 24, 27, 0.028)'
              : accentHex
                ? isDarkTheme
                  ? `linear-gradient(180deg, ${accentHex}24 0%, rgba(28, 27, 25, 0.96) 52%)`
                  : `linear-gradient(180deg, ${accentHex}1c 0%, rgba(255, 255, 255, 0.98) 52%)`
                : isDarkTheme
                  ? 'linear-gradient(180deg, rgba(39, 37, 35, 0.98) 0%, rgba(29, 28, 26, 0.98) 100%)'
                  : 'linear-gradient(180deg, rgba(255, 255, 255, 0.99) 0%, rgba(250, 249, 246, 0.98) 100%)';

          const cardShadow = isSel
            ? isDarkTheme
              ? `0 0 0 1.5px ${borderColor}, 0 18px 44px -14px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(255, 255, 255, 0.08)`
              : `0 0 0 1.5px ${borderColor}, 0 18px 40px -14px rgba(15, 23, 42, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.9)`
            : cn.type === 'group'
              ? 'none'
              : isHover
                ? isDarkTheme
                  ? '0 14px 34px -12px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(255, 255, 255, 0.07)'
                  : '0 14px 30px -12px rgba(15, 23, 42, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.95)'
                : isDarkTheme
                  ? '0 8px 24px -10px rgba(0, 0, 0, 0.50), inset 0 1px 0 rgba(255, 255, 255, 0.05)'
                  : '0 8px 22px -12px rgba(15, 23, 42, 0.13), inset 0 1px 0 rgba(255, 255, 255, 0.9)';

          return (
            <div
              key={cn.id}
              data-canvas-card={cn.id}
              onPointerEnter={() => { if (!isAnyDragging) setHoveredNodeId(cn.id); }}
              onPointerLeave={() => { if (!isAnyDragging) setHoveredNodeId((prev) => (prev === cn.id ? null : prev)); }}
              onPointerDown={startMove}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (cn.type === 'text' || cn.type === 'group' || cn.type === 'link') {
                  setEditingId(cn.id);
                } else if (cn.type === 'file' && linked) {
                  setEditingId(cn.id);
                }
              }}
              onContextMenu={(e) => {
                setSelectedIds(new Set([cn.id]));
                contextMenuManager.openFromEvent(
                  e,
                  [
                    {
                      id: 'cvn-edit',
                      label: t(lang, 'Редактировать'),
                      icon: Pencil,
                      onSelect: () => setEditingId(cn.id),
                    },
                    ...(cn.type === 'file' && linked
                      ? [
                          {
                            id: 'cvn-open-file',
                            label: t(lang, 'Открыть документ'),
                            icon: ExternalLink,
                            onSelect: () => {
                              useStore.getState().selectNode(linked);
                              useStore.getState().setView('editor');
                            },
                          },
                        ]
                      : []),
                    {
                      id: 'cvn-dup',
                      label: t(lang, 'Дублировать'),
                      icon: Copy,
                      onSelect: () => {
                        const copy: CanvasNode = {
                          ...cn,
                          id: makeCanvasId(),
                          x: snap(cn.x + 32),
                          y: snap(cn.y + 32),
                        };
                        commitDoc({ ...docRef.current, nodes: [...docRef.current.nodes, copy] });
                        setSelectedIds(new Set([copy.id]));
                      },
                    },
                    {
                      id: 'cvn-color-sub',
                      label: t(lang, 'Цвет карточки'),
                      submenu: [
                        { id: 'cvc-none', label: t(lang, 'По умолчанию'), colorDot: '#71717a', checked: !cn.color, onSelect: () => commitDoc({ ...docRef.current, nodes: docRef.current.nodes.map((x) => (x.id === cn.id ? { ...x, color: undefined } : x)) }) },
                        { id: 'cvc-1', label: t(lang, 'Красный'), colorDot: '#ef4444', checked: cn.color === '1', onSelect: () => commitDoc({ ...docRef.current, nodes: docRef.current.nodes.map((x) => (x.id === cn.id ? { ...x, color: '1' } : x)) }) },
                        { id: 'cvc-2', label: t(lang, 'Оранжевый'), colorDot: '#f97316', checked: cn.color === '2', onSelect: () => commitDoc({ ...docRef.current, nodes: docRef.current.nodes.map((x) => (x.id === cn.id ? { ...x, color: '2' } : x)) }) },
                        { id: 'cvc-3', label: t(lang, 'Золотой'), colorDot: '#eab308', checked: cn.color === '3', onSelect: () => commitDoc({ ...docRef.current, nodes: docRef.current.nodes.map((x) => (x.id === cn.id ? { ...x, color: '3' } : x)) }) },
                        { id: 'cvc-4', label: t(lang, 'Зелёный'), colorDot: '#22c55e', checked: cn.color === '4', onSelect: () => commitDoc({ ...docRef.current, nodes: docRef.current.nodes.map((x) => (x.id === cn.id ? { ...x, color: '4' } : x)) }) },
                        { id: 'cvc-5', label: t(lang, 'Синий'), colorDot: '#06b6d4', checked: cn.color === '5', onSelect: () => commitDoc({ ...docRef.current, nodes: docRef.current.nodes.map((x) => (x.id === cn.id ? { ...x, color: '5' } : x)) }) },
                        { id: 'cvc-6', label: t(lang, 'Фиолетовый'), colorDot: '#a855f7', checked: cn.color === '6', onSelect: () => commitDoc({ ...docRef.current, nodes: docRef.current.nodes.map((x) => (x.id === cn.id ? { ...x, color: '6' } : x)) }) },
                      ],
                    },
                    ...(cn.type === 'text' && cn.text
                      ? [
                          {
                            id: 'cvn-copy-text',
                            label: t(lang, 'Копировать текст'),
                            icon: Copy,
                            onSelect: () => { void copyTextToClipboard(cn.text); },
                          },
                        ]
                      : []),
                    { type: 'separator' },
                    {
                      id: 'cvn-delete',
                      label: t(lang, 'Удалить карточку'),
                      icon: Trash2,
                      danger: true,
                      onSelect: () => {
                        commitDoc({
                          ...docRef.current,
                          nodes: docRef.current.nodes.filter((x) => x.id !== cn.id),
                          edges: docRef.current.edges.filter((ed) => ed.fromNode !== cn.id && ed.toNode !== cn.id),
                        });
                        setSelectedIds(new Set());
                      },
                    },
                  ],
                  { title: cn.type === 'group' ? (cn.label || t(lang, 'Группа')) : cn.type === 'file' ? cn.file : t(lang, 'Карточка холста') },
                );
              }}
              style={{
                left: 0,
                top: 0,
                transform: `translate3d(${cn.x}px, ${cn.y}px, 0)`,
                willChange: isDraggingThis ? 'transform' : undefined,
                width: cn.width,
                height: cn.height,
                borderColor,
                background: cardBg,
                boxShadow: cardShadow,
                zIndex: cn.type === 'group' ? 1 : isDraggingThis ? 25 : isSel ? 15 : isHover ? 10 : 5,
              }}
              className={`absolute rounded-2xl flex flex-col cursor-default ${
                cn.type === 'group'
                  ? `border-[1.5px] ${isSel ? 'border-solid' : 'border-dashed'}`
                  : 'border'
              } ${isAnyDragging ? 'transition-none' : 'transition-shadow duration-150'}`}
            >
              {/* Sleek top color accent stripe for non-group cards */}
              {cn.type !== 'group' && (
                <div
                  className="h-[3px] w-full rounded-t-2xl shrink-0"
                  style={{
                    backgroundColor:
                      accentHex ||
                      (isSel
                        ? '#f59e0b'
                        : cn.type === 'file'
                          ? 'rgba(59, 130, 246, 0.45)'
                          : cn.type === 'link'
                            ? 'rgba(14, 165, 233, 0.55)'
                            : isDarkTheme
                              ? 'rgba(255, 255, 255, 0.08)'
                              : 'rgba(24, 24, 27, 0.08)'),
                  }}
                />
              )}

              {/* Group header floats cleanly above group frame with child count pill */}
              {cn.type === 'group' && (
                <div className="absolute -top-8 left-1.5 flex items-center gap-1.5">
                  {isEdit ? (
                    <input
                      autoFocus
                      value={cn.label || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        const nextDoc = {
                          ...docRef.current,
                          nodes: docRef.current.nodes.map((x) =>
                            x.id === cn.id && x.type === 'group' ? { ...x, label: val } : x,
                          ),
                        };
                        setDoc(nextDoc);
                        docRef.current = nextDoc;
                      }}
                      onBlur={() => { setEditingId(null); flushPersist(); }}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') { setEditingId(null); flushPersist(); } }}
                      onPointerDown={(e) => e.stopPropagation()}
                      className="px-2.5 py-0.5 rounded-lg bg-zinc-900 border border-amber-400 text-xs font-semibold text-zinc-100 outline-none shadow-lg"
                    />
                  ) : (
                    <div
                      style={{
                        backgroundColor: accentHex
                          ? `${accentHex}30`
                          : isDarkTheme
                            ? 'rgba(39, 39, 42, 0.88)'
                            : 'rgba(255, 255, 255, 0.92)',
                        borderColor: accentHex ? `${accentHex}66` : undefined,
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border-light dark:border-white/10 text-xs font-semibold text-ink dark:text-zinc-100 shadow-sm backdrop-blur-md"
                    >
                      <BoxSelect className="w-3.5 h-3.5 opacity-70" />
                      <span>{cn.label || t(lang, 'Группа')}</span>
                      <span className="px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/10 text-[10px] font-medium tabular-nums">
                        {groupChildCount}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Refined internal header bar for Text, File, and Link cards */}
              {cn.type !== 'group' && (
                <div
                  className={`h-8 px-2.5 flex items-center justify-between gap-2 border-b shrink-0 ${
                    isDarkTheme ? 'border-white/[0.06] bg-white/[0.02]' : 'border-black/[0.06] bg-black/[0.015]'
                  } ${isDraggingThis ? 'cursor-grabbing' : 'cursor-grab'}`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <GripHorizontal className="w-3.5 h-3.5 shrink-0 text-ink-tertiary dark:text-zinc-500 opacity-70" />
                    {cn.type === 'text' && (
                      <StickyNote
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: accentHex || (isDarkTheme ? '#fbbf24' : '#d97706') }}
                      />
                    )}
                    {cn.type === 'file' && (
                      <FileText
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: accentHex || '#60a5fa' }}
                      />
                    )}
                    {cn.type === 'link' && (
                      <Link2
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: accentHex || '#38bdf8' }}
                      />
                    )}
                    <span className="truncate text-[11px] font-semibold text-ink-secondary dark:text-zinc-200 tracking-tight">
                      {cn.type === 'text'
                        ? getCardHeaderTitle(cn.text, t(lang, 'Заметка'))
                        : cn.type === 'file'
                          ? linked
                            ? displayTitle(linked, lang)
                            : cn.file.split('/').pop() || t(lang, 'Документ')
                          : getLinkHost(cn.url, t(lang, 'Веб-ссылка'))}
                    </span>
                    {cn.type === 'file' && linkedExt && (
                      <span className="px-1.5 py-0.2 rounded bg-black/5 dark:bg-white/10 text-[9px] font-mono uppercase text-ink-tertiary dark:text-zinc-400 shrink-0">
                        .{linkedExt}
                      </span>
                    )}
                  </div>

                  {/* Subtle quick actions shown on hover or selection */}
                  <div
                    className={`flex items-center gap-0.5 shrink-0 transition-opacity duration-150 ${
                      isHover || isSel || isEdit ? 'opacity-100' : 'opacity-0 pointer-events-none'
                    }`}
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    {(cn.type === 'text' || cn.type === 'link' || (cn.type === 'file' && linked)) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingId(isEdit ? null : cn.id);
                        }}
                        title={t(lang, 'Редактировать')}
                        className={`p-1 rounded-md transition-colors ${
                          isEdit
                            ? 'bg-amber-500/20 text-amber-500 dark:text-amber-300'
                            : 'text-ink-tertiary dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-ink dark:hover:text-zinc-100'
                        }`}
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    )}
                    {cn.type === 'file' && linked && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          selectNode(linked);
                          setView('editor');
                        }}
                        title={t(lang, 'Открыть документ в редакторе')}
                        className="p-1 rounded-md text-ink-tertiary dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-amber-500 dark:hover:text-amber-400 transition-colors"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={duplicateSingle}
                      title={t(lang, 'Дублировать')}
                      className="p-1 rounded-md text-ink-tertiary dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-ink dark:hover:text-zinc-100 transition-colors"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={deleteSingle}
                      title={t(lang, 'Удалить')}
                      className="p-1 rounded-md text-ink-tertiary dark:text-zinc-400 hover:bg-rose-500/15 hover:text-rose-500 transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              )}

              {/* Card Body */}
              {cn.type === 'file' && (
                <div
                  data-canvas-scroll={isSel || isEdit ? 'true' : undefined}
                  className="flex-1 overflow-auto custom-scrollbar px-3.5 py-3 text-[13px] leading-relaxed"
                >
                  {linked ? (
                    isEdit ? (
                      <textarea
                        autoFocus
                        value={linked.content}
                        onChange={(e) => updateNode(linked.id, { content: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setEditingId(null);
                            return;
                          }
                          handleTextareaProShortcut(e, linked.content, (nextVal) =>
                            updateNode(linked.id, { content: nextVal }),
                          );
                        }}
                        onPointerDown={(e) => e.stopPropagation()}
                        onBlur={() => setEditingId(null)}
                        className="w-full h-full resize-none bg-transparent outline-none text-[13px] leading-relaxed text-ink dark:text-zinc-100 font-sans"
                      />
                    ) : (
                      <div className="space-y-2">
                        {linked.content.trim() ? (
                          <CanvasMarkdownView text={linked.content} onOpenWiki={openWikiTarget} />
                        ) : (
                          <span className="text-ink-tertiary dark:text-zinc-500 italic text-xs">{t(lang, 'Пустой документ')}</span>
                        )}
                      </div>
                    )
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-center gap-1.5 text-ink-secondary dark:text-zinc-400">
                      <FileText className="w-6 h-6 opacity-50" />
                      <div className="text-xs font-medium text-ink dark:text-zinc-300 break-all">{cn.file}</div>
                      <div className="text-[10px] opacity-70">{t(lang, 'Файл не найден в проекте')}</div>
                    </div>
                  )}
                </div>
              )}

              {cn.type === 'text' && (
                <div
                  data-canvas-scroll={isSel || isEdit ? 'true' : undefined}
                  className="flex-1 overflow-auto custom-scrollbar px-3.5 py-3"
                >
                  {isEdit ? (
                    <textarea
                      autoFocus
                      value={cn.text}
                      onChange={(e) => {
                        const val = e.target.value;
                        const nextDoc = {
                          ...docRef.current,
                          nodes: docRef.current.nodes.map((x) =>
                            x.id === cn.id && x.type === 'text' ? { ...x, text: val } : x,
                          ),
                        };
                        setDoc(nextDoc);
                        docRef.current = nextDoc;
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setEditingId(null);
                          flushPersist();
                          return;
                        }
                        handleTextareaProShortcut(e, cn.text, (val) => {
                          const nextDoc = {
                            ...docRef.current,
                            nodes: docRef.current.nodes.map((x) =>
                              x.id === cn.id && x.type === 'text' ? { ...x, text: val } : x,
                            ),
                          };
                          setDoc(nextDoc);
                          docRef.current = nextDoc;
                        });
                      }}
                      onPointerDown={(e) => e.stopPropagation()}
                      onBlur={() => { setEditingId(null); flushPersist(); }}
                      placeholder={t(lang, 'Введите текст карточки...')}
                      className="w-full h-full resize-none bg-transparent outline-none text-[13px] leading-relaxed text-ink dark:text-zinc-100"
                    />
                  ) : (
                    cn.text.trim() ? (
                      <CanvasMarkdownView text={cn.text} onOpenWiki={openWikiTarget} />
                    ) : (
                      <div className="h-full flex items-center justify-center text-center">
                        <span className="text-ink-tertiary dark:text-zinc-500 italic text-xs">
                          {t(lang, 'Двойной клик для редактирования...')}
                        </span>
                      </div>
                    )
                  )}
                </div>
              )}

              {cn.type === 'link' && (
                <div className="flex-1 flex flex-col justify-center gap-2 px-3.5 py-3">
                  {isEdit ? (
                    <input
                      autoFocus
                      type="url"
                      value={cn.url}
                      onChange={(e) => {
                        const val = e.target.value;
                        const nextDoc = {
                          ...docRef.current,
                          nodes: docRef.current.nodes.map((x) =>
                            x.id === cn.id && x.type === 'link' ? { ...x, url: val } : x,
                          ),
                        };
                        setDoc(nextDoc);
                        docRef.current = nextDoc;
                      }}
                      onPointerDown={(e) => e.stopPropagation()}
                      onBlur={() => { setEditingId(null); flushPersist(); }}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') { setEditingId(null); flushPersist(); } }}
                      placeholder="https://..."
                      className="px-2.5 py-1.5 rounded-lg bg-black/5 dark:bg-zinc-900 border border-amber-400 text-xs text-ink dark:text-white outline-none"
                    />
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      <div className="text-xs font-medium text-ink dark:text-zinc-200 truncate">
                        {getLinkHost(cn.url, t(lang, 'Веб-ссылка'))}
                      </div>
                      {cn.url ? (
                        <a
                          href={cn.url}
                          target="_blank"
                          rel="noreferrer"
                          onPointerDown={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-[11px] text-sky-500 dark:text-sky-400 hover:underline truncate"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">{cn.url}</span>
                        </a>
                      ) : (
                        <span className="text-[11px] text-ink-tertiary dark:text-zinc-500 italic">
                          {t(lang, 'Двойной клик для редактирования...')}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Subtle polished footer bar for text & file cards */}
              {(cn.type === 'text' || cn.type === 'file') && (
                <div
                  className={`px-3 py-1 flex items-center justify-between text-[10px] shrink-0 border-t ${
                    isDarkTheme
                      ? 'border-white/[0.05] text-zinc-500'
                      : 'border-black/[0.05] text-ink-tertiary'
                  }`}
                >
                  <span className="tabular-nums">
                    {cardWordCount} {t(lang, 'слов')}
                  </span>
                  <span className={`transition-opacity duration-150 ${isHover && !isEdit ? 'opacity-80' : 'opacity-0'}`}>
                    {t(lang, '2× клик — править')}
                  </span>
                </div>
              )}

              {/* 4 Refined Connection Ports (shown cleanly on hover or active connect drag) */}
              {(isHover || Boolean(connectDraft)) &&
                !isDraggingThis &&
                SIDES.map((side) => {
                  const posCls =
                    side === 'top' ? '-top-1.5 left-1/2 -translate-x-1/2'
                      : side === 'bottom' ? '-bottom-1.5 left-1/2 -translate-x-1/2'
                        : side === 'left' ? 'top-1/2 -left-1.5 -translate-y-1/2'
                          : 'top-1/2 -right-1.5 -translate-y-1/2';
                  return (
                    <div
                      key={side}
                      data-canvas-port={side}
                      data-canvas-node={cn.id}
                      onPointerDown={startConnect(side)}
                      title={t(lang, 'Потяните, чтобы создать связь')}
                      className={`absolute ${posCls} w-3 h-3 rounded-full bg-paper dark:bg-zinc-900 border-2 border-amber-400/90 shadow-md hover:bg-amber-400 hover:scale-125 transition-transform cursor-crosshair z-30`}
                    />
                  );
                })}

              {/* 4 Sleek Circular Corner Resize Handles when selected */}
              {isSel &&
                (['nw', 'ne', 'sw', 'se'] as ResizeHandle[]).map((h) => {
                  const posCls =
                    h === 'nw' ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                      : h === 'ne' ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                        : h === 'sw' ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                          : '-bottom-1.5 -right-1.5 cursor-nwse-resize';
                  return (
                    <div
                      key={h}
                      onPointerDown={startResize(h)}
                      className={`absolute ${posCls} w-2.5 h-2.5 rounded-full bg-paper dark:bg-zinc-900 border-2 border-amber-400 shadow-sm hover:bg-amber-400 hover:scale-125 transition-transform z-30`}
                    />
                  );
                })}
            </div>
          );
        })}

        {/* Marquee selection box */}
        {marquee && (
          <div
            style={{
              left: Math.min(marquee.x0, marquee.x1),
              top: Math.min(marquee.y0, marquee.y1),
              width: Math.abs(marquee.x1 - marquee.x0),
              height: Math.abs(marquee.y1 - marquee.y0),
            }}
            className="absolute border border-amber-400 bg-amber-400/15 rounded-sm pointer-events-none z-40"
          />
        )}
      </div>

      {/* Empty canvas hint */}
      {doc.nodes.length === 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-zinc-500 gap-2 px-6 text-center">
          <LayoutGrid className="w-10 h-10 opacity-40" />
          <div className="text-sm font-medium">{t(lang, 'Пустой холст')}</div>
          <div className="text-xs opacity-75 max-w-xs">{t(lang, 'Добавьте карточку, документ или группу через панель снизу')}</div>
        </div>
      )}

      {/* Selection floating toolbar (Card(s) or Edge) */}
      {(selectedIds.size > 0 || selectedEdge) && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="keth-popover absolute top-3 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-paper/95 dark:bg-zinc-900/90 border border-border-light dark:border-white/15 shadow-2xl backdrop-blur-xl"
        >
          {CANVAS_PRESET_COLORS.map((c) => {
            const activeColor = selectedEdge ? selectedEdge.color : selectedSingleNode?.color;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setColorOnSelection(activeColor === c.id ? undefined : c.id)}
                className={`w-4 h-4 rounded-full transition-transform hover:scale-125 ${activeColor === c.id ? 'ring-2 ring-ink dark:ring-white' : ''}`}
                style={{ backgroundColor: c.hex }}
                title={t(lang, c.name)}
              />
            );
          })}
          <label
            title={t(lang, 'Свой цвет')}
            className="w-4 h-4 rounded-full border border-border-light dark:border-white/30 overflow-hidden cursor-pointer shrink-0"
            style={{
              background: 'conic-gradient(from 0deg, #ef4444, #f59e0b, #22c55e, #3b82f6, #a855f7, #ef4444)',
            }}
          >
            <input
              type="color"
              value={resolveCanvasColor(selectedEdge ? selectedEdge.color : selectedSingleNode?.color) || '#f59e0b'}
              onChange={(e) => setColorOnSelection(e.target.value)}
              className="opacity-0 w-full h-full cursor-pointer"
            />
          </label>
          <div className="w-px h-4 bg-border-light dark:bg-white/15 mx-0.5" />
          {selectedIds.size >= 2 && (
            <>
              <button
                type="button"
                onClick={() => alignSelected('left')}
                className="p-1.5 rounded-full hover:bg-paper-elevated dark:hover:bg-white/10 text-ink dark:text-zinc-200"
                title={t(lang, 'Выровнять по левому краю')}
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => alignSelected('top')}
                className="p-1.5 rounded-full hover:bg-paper-elevated dark:hover:bg-white/10 text-ink dark:text-zinc-200"
                title={t(lang, 'Выровнять по верхнему краю')}
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => alignSelected('distributeH')}
                className="p-1.5 rounded-full hover:bg-paper-elevated dark:hover:bg-white/10 text-ink dark:text-zinc-200"
                title={t(lang, 'Распределить в ряд')}
              >
                <Columns className="w-3.5 h-3.5" />
              </button>
              <div className="w-px h-4 bg-border-light dark:bg-white/15 mx-0.5" />
            </>
          )}
          {selectedEdge && (
            <>
              <button
                type="button"
                onClick={() => {
                  const next = selectedEdge.toEnd === 'none' ? 'arrow' : 'none';
                  commitDoc({
                    ...docRef.current,
                    edges: docRef.current.edges.map((ed) =>
                      ed.id === selectedEdge.id ? { ...ed, toEnd: next } : ed,
                    ),
                  });
                }}
                className="p-1.5 rounded-full hover:bg-paper-elevated dark:hover:bg-white/10 text-ink dark:text-zinc-200"
                title={t(lang, 'Стрелка')}
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = selectedEdge.fromEnd === 'arrow' ? 'none' : 'arrow';
                  commitDoc({
                    ...docRef.current,
                    edges: docRef.current.edges.map((ed) =>
                      ed.id === selectedEdge.id ? { ...ed, fromEnd: next } : ed,
                    ),
                  });
                }}
                className="p-1.5 rounded-full hover:bg-paper-elevated dark:hover:bg-white/10 text-ink dark:text-zinc-200"
                title={t(lang, 'Двусторонняя стрелка')}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setEditingEdgeLabelId(selectedEdge.id)}
                className="px-2 py-1 rounded-full hover:bg-paper-elevated dark:hover:bg-white/10 text-[11px] text-ink dark:text-zinc-200"
              >
                {t(lang, 'Подпись')}
              </button>
            </>
          )}
          {selectedIds.size > 0 && (
            <button
              type="button"
              onClick={duplicateSelected}
              className="p-1.5 rounded-full hover:bg-paper-elevated dark:hover:bg-white/10 text-ink dark:text-zinc-200"
              title={t(lang, 'Дублировать (Ctrl+D)')}
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={deleteSelected}
            className="p-1.5 rounded-full hover:bg-rose-500/20 text-rose-500 dark:text-rose-400"
            title={t(lang, 'Удалить (Del)')}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search overlay */}
      {searchOpen && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="keth-popover absolute top-3 left-3 z-40 w-72 max-w-[calc(100vw-32px)] rounded-xl bg-zinc-900/95 border border-white/15 shadow-2xl p-2 space-y-2 backdrop-blur-xl"
        >
          <div className="flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <input
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(lang, 'Поиск карточек на холсте...')}
              className="flex-1 bg-transparent text-xs text-white outline-none"
            />
            <button type="button" onClick={() => setSearchOpen(false)} className="p-0.5 hover:bg-white/10 rounded">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {searchHits.length > 0 && (
            <div className="max-h-48 overflow-auto custom-scrollbar space-y-0.5">
              {searchHits.map((cn) => (
                <button
                  key={cn.id}
                  type="button"
                  onClick={() => focusCanvasNode(cn)}
                  className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-white/10 text-xs truncate text-zinc-200"
                >
                  {cn.type === 'text' ? cn.text.slice(0, 60) : cn.type === 'file' ? cn.file : cn.type === 'link' ? cn.url : cn.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Right Floating Vertical Tool Rail (matching Screenshot 11!) */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="keth-popover keth-cg-toolbar-group absolute right-3 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-1 p-1.5 rounded-2xl bg-paper/90 dark:bg-zinc-900/85 border border-border-light dark:border-white/12 shadow-2xl backdrop-blur-xl"
      >
        <button type="button" onClick={() => zoomAt(1.2)} className="p-2 rounded-xl hover:bg-paper-elevated dark:hover:bg-white/10 text-ink dark:text-zinc-200" title={t(lang, 'Увеличить')}><ZoomIn className="w-4 h-4" /></button>
        <span className="text-[10px] font-mono tabular-nums text-ink-tertiary dark:text-zinc-400">{Math.round(cam.k * 100)}%</span>
        <button type="button" onClick={() => zoomAt(1 / 1.2)} className="p-2 rounded-xl hover:bg-paper-elevated dark:hover:bg-white/10 text-ink dark:text-zinc-200" title={t(lang, 'Уменьшить')}><ZoomOut className="w-4 h-4" /></button>
        <button type="button" onClick={() => fitView()} className="p-2 rounded-xl hover:bg-paper-elevated dark:hover:bg-white/10 text-ink dark:text-zinc-200" title={t(lang, 'Вписать всё')}><Maximize2 className="w-4 h-4" /></button>
        <div className="w-5 h-px bg-border-light dark:bg-white/12 my-0.5" />
        <button type="button" onClick={() => setShowGrid((v) => !v)} className={`p-2 rounded-xl ${showGrid ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400' : 'hover:bg-paper-elevated dark:hover:bg-white/10 text-ink-secondary dark:text-zinc-300'}`} title={t(lang, 'Сетка')}><Grid className="w-4 h-4" /></button>
        <button type="button" onClick={() => setSnapGrid((v) => !v)} className={`p-2 rounded-xl ${snapGrid ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400' : 'hover:bg-paper-elevated dark:hover:bg-white/10 text-ink-secondary dark:text-zinc-300'}`} title={t(lang, 'Привязка к сетке')}><Magnet className="w-4 h-4" /></button>
        <button type="button" onClick={autoArrange} className="p-2 rounded-xl hover:bg-paper-elevated dark:hover:bg-white/10 text-ink dark:text-zinc-200" title={t(lang, 'Упорядочить карточки')}><LayoutGrid className="w-4 h-4" /></button>
        <div className="w-5 h-px bg-border-light dark:bg-white/12 my-0.5" />
        <button type="button" onClick={undo} disabled={historyRef.current.length === 0 && histTick >= 0} className="p-2 rounded-xl hover:bg-paper-elevated dark:hover:bg-white/10 text-ink dark:text-zinc-200 disabled:opacity-30" title={t(lang, 'Отменить (Ctrl+Z)')}><Undo2 className="w-4 h-4" /></button>
        <button type="button" onClick={redo} disabled={futureRef.current.length === 0 && histTick >= 0} className="p-2 rounded-xl hover:bg-paper-elevated dark:hover:bg-white/10 text-ink dark:text-zinc-200 disabled:opacity-30" title={t(lang, 'Повторить (Ctrl+Shift+Z)')}><Redo2 className="w-4 h-4" /></button>
        <div className="w-5 h-px bg-border-light dark:bg-white/12 my-0.5" />
        <button type="button" onClick={() => setSearchOpen((v) => !v)} className="p-2 rounded-xl hover:bg-paper-elevated dark:hover:bg-white/10 text-ink dark:text-zinc-200" title={t(lang, 'Поиск (Ctrl+F)')}><Search className="w-4 h-4" /></button>
        <button type="button" onClick={exportSvg} className="p-2 rounded-xl hover:bg-paper-elevated dark:hover:bg-white/10 text-ink dark:text-zinc-200" title={t(lang, 'Экспорт SVG')}><Download className="w-4 h-4" /></button>
      </div>

      {/* Bottom Floating Dock (matching Screenshot 11!) */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="keth-popover keth-cg-toolbar-group absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-3 py-2 max-w-[calc(100%-24px)] rounded-full bg-paper/92 dark:bg-zinc-900/88 border border-border-light dark:border-white/15 shadow-2xl backdrop-blur-xl"
      >
        <button
          type="button"
          onClick={() => spawnAtCenter({ type: 'text', text: '', width: 280, height: 160 })}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-paper-elevated dark:hover:bg-white/12 text-xs font-medium text-ink dark:text-zinc-100 transition-colors"
          title={t(lang, 'Добавить текстовую карточку')}
        >
          <StickyNote className="w-4 h-4 text-amber-500 dark:text-amber-400" />
          <span className="hidden sm:inline">{t(lang, 'Карточка')}</span>
        </button>
        <button
          type="button"
          onClick={() => setFilePickerOpen(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-paper-elevated dark:hover:bg-white/12 text-xs font-medium text-ink dark:text-zinc-100 transition-colors"
          title={t(lang, 'Добавить документ из проекта')}
        >
          <FileText className="w-4 h-4 text-sky-500 dark:text-sky-400" />
          <span className="hidden sm:inline">{t(lang, 'Файл')}</span>
        </button>
        <button
          type="button"
          onClick={() => spawnAtCenter({ type: 'link', url: 'https://', width: 280, height: 110 })}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-paper-elevated dark:hover:bg-white/12 text-xs font-medium text-ink dark:text-zinc-100 transition-colors"
          title={t(lang, 'Добавить веб-ссылку')}
        >
          <Link2 className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
          <span className="hidden sm:inline">{t(lang, 'Ссылка')}</span>
        </button>
        <button
          type="button"
          onClick={() => spawnAtCenter({ type: 'group', label: t(lang, 'Группа'), width: 520, height: 340 })}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-paper-elevated dark:hover:bg-white/12 text-xs font-medium text-ink dark:text-zinc-100 transition-colors"
          title={t(lang, 'Добавить группу')}
        >
          <BoxSelect className="w-4 h-4 text-violet-500 dark:text-violet-400" />
          <span className="hidden sm:inline">{t(lang, 'Группа')}</span>
        </button>
      </div>

      {/* Document Picker Modal for adding File cards */}
      {filePickerOpen && (
        <div
          onPointerDown={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget) setFilePickerOpen(false);
          }}
          className="absolute inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="keth-modal w-full max-w-md max-h-[70vh] rounded-2xl bg-zinc-900 border border-white/15 shadow-2xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-white/10 flex items-center gap-2">
              <Search className="w-4 h-4 text-zinc-400" />
              <input
                autoFocus
                value={filePickerQuery}
                onChange={(e) => setFilePickerQuery(e.target.value)}
                placeholder={t(lang, 'Выберите документ проекта...')}
                className="flex-1 bg-transparent text-sm text-white outline-none"
              />
              <button type="button" onClick={() => setFilePickerOpen(false)} className="p-1 rounded-lg hover:bg-white/10">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto custom-scrollbar p-2 space-y-0.5">
              {filteredPickerDocs.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-400">{t(lang, 'Документы не найдены')}</div>
              ) : (
                filteredPickerDocs.map((e) => (
                  <button
                    key={e.node.id}
                    type="button"
                    onClick={() => addFileCard(e)}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/10 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-zinc-100 truncate">{displayFileName(e.node, lang)}</div>
                      {e.path.length > 0 && (
                        <div className="text-[10px] text-zinc-400 truncate">{e.path.join(' / ')}</div>
                      )}
                    </div>
                    <Plus className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Subtle status badge */}
      {!searchOpen && (
        <div className="absolute top-3 left-3 text-[10px] px-2.5 py-1 rounded-full bg-paper/85 dark:bg-black/45 border border-border-light dark:border-white/10 text-ink-secondary dark:text-zinc-400 pointer-events-none tabular-nums backdrop-blur-md">
          {doc.nodes.length} · {doc.edges.length} <Check className="w-2.5 h-2.5 inline ml-1 text-emerald-500 dark:text-emerald-400" />
        </div>
      )}
    </div>
  );
}
