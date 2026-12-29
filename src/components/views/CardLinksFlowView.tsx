import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  GitFork,
  Link2,
  Maximize2,
  Network,
  RotateCcw,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { CardLinkKind, CustomLabel, Node } from '../../types';
import { t as translate, type Language } from '../../i18n';
import { displayTitle, labelColor, nodeOwnWordCount, statusMeta } from '../../utils/nodes';
import { getNodeFileExt } from '../../utils/fileTypes';
import { isArtboardNode } from '../../utils/artboardModel';
import {
  getLabelColorHex,
  hexToRgba,
  isBuiltinLabel,
  resolveLabel,
} from '../../utils/customLabels';
import {
  buildEndpointMarkerPath,
  CARD_LINK_KINDS,
  computeNetworkFlowLayout,
  computeTransitiveHops,
  getCardLinkMeta,
  type CardLinkGraphIndex,
} from '../../utils/cardLinks';

interface CardLinksFlowViewProps {
  projectId: string;
  lang: Language;
  docs: Node[];
  allDocs: Node[];
  docById: Map<string, Node>;
  linksIndex: CardLinkGraphIndex;
  customLabels: CustomLabel[];
  corkShowSynopsis: boolean;
  corkShowStatus: boolean;
  activeKind: CardLinkKind;
  onActiveKindChange: (kind: CardLinkKind) => void;
  onAddLink: (sourceId: string, targetId: string, label?: string, kind?: CardLinkKind) => void;
  onUpdateLink: (
    linkId: string,
    patch: { label?: string; kind?: CardLinkKind; sourceId?: string; targetId?: string },
  ) => void;
  onRemoveLink: (linkId: string) => void;
  onOpenDoc: (node: Node) => void;
  onInspectCardLinks: (docId: string) => void;
}

interface CardCoord {
  x: number;
  y: number;
}

const CARD_W = 240;
const CARD_H = 128;

export function CardLinksFlowView({
  projectId,
  lang,
  docs,
  allDocs,
  docById,
  linksIndex,
  customLabels,
  corkShowSynopsis,
  corkShowStatus,
  activeKind,
  onActiveKindChange,
  onAddLink,
  onUpdateLink,
  onRemoveLink,
  onOpenDoc,
  onInspectCardLinks,
}: CardLinksFlowViewProps) {
  const storageKey = `ketharune.cardlinks.flow.v1.${projectId}`;
  const docIds = useMemo(() => docs.map((d) => d.id), [docs]);
  const visibleDocSet = useMemo(() => new Set(docIds), [docIds]);

  const autoLayout = useMemo(
    () => computeNetworkFlowLayout(docIds, linksIndex, CARD_W, CARD_H),
    [docIds, linksIndex],
  );

  const [customPositions, setCustomPositions] = useState<Record<string, CardCoord>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed as Record<string, CardCoord>;
      }
    } catch {
      // ignore
    }
    return {};
  });

  // Reload stored positions when switching projects
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          setCustomPositions(parsed as Record<string, CardCoord>);
          return;
        }
      }
    } catch {
      // ignore
    }
    setCustomPositions({});
  }, [storageKey]);

  const persistPositions = useCallback(
    (next: Record<string, CardCoord>) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
    },
    [storageKey],
  );

  // Merge custom dragged positions with clean topological defaults
  const positions = useMemo(() => {
    const out: Record<string, CardCoord> = {};
    for (const id of docIds) {
      const custom = customPositions[id];
      const def = autoLayout.positions[id];
      if (custom && Number.isFinite(custom.x) && Number.isFinite(custom.y)) {
        out[id] = { x: Math.max(16, custom.x), y: Math.max(16, custom.y) };
      } else if (def) {
        out[id] = { x: def.x, y: def.y };
      } else {
        out[id] = { x: 40, y: 40 };
      }
    }
    return out;
  }, [docIds, customPositions, autoLayout.positions]);

  const [zoom, setZoom] = useState(1);
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);
  const [focusedNetworkId, setFocusedNetworkId] = useState<string | null>(null);

  // Quick-add link inline bar
  const [quickLinkOpen, setQuickLinkOpen] = useState(false);
  const [quickSourceId, setQuickSourceId] = useState('');
  const [quickTargetId, setQuickTargetId] = useState('');
  const [quickCaption, setQuickCaption] = useState('');

  // Dragging a card to reposition it
  const [draggingCard, setDraggingCard] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  // Dragging a connector cable from any port ○ to another card
  const [connecting, setConnecting] = useState<{
    sourceId: string;
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    hoverTargetId: string | null;
  } | null>(null);

  // Drag-panning the viewport on empty space
  const [panning, setPanning] = useState<{
    startClientX: number;
    startClientY: number;
    origScrollLeft: number;
    origScrollTop: number;
  } | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Escape closes selected link / quick popover / drag cable
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (connecting) setConnecting(null);
        else if (quickLinkOpen) setQuickLinkOpen(false);
        else if (selectedLinkId) setSelectedLinkId(null);
        else if (focusedNetworkId) setFocusedNetworkId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [connecting, quickLinkOpen, selectedLinkId, focusedNetworkId]);

  // Clear selected link if it was deleted
  const visibleLinks = useMemo(
    () =>
      linksIndex.validLinks.filter(
        (l) => visibleDocSet.has(l.sourceId) && visibleDocSet.has(l.targetId),
      ),
    [linksIndex.validLinks, visibleDocSet],
  );

  const selectedLink = useMemo(
    () => (selectedLinkId ? visibleLinks.find((l) => l.id === selectedLinkId) ?? null : null),
    [selectedLinkId, visibleLinks],
  );

  // Dynamically compute bounding frames around every connected network so frames ALWAYS hug dragged cards + right-side loops!
  const dynamicFrames = useMemo(() => {
    const padLeft = 24;
    const padTop = 42;
    const padBottom = 24;
    return linksIndex.networks
      .map((net) => {
        const members = net.nodeIds.filter((id) => visibleDocSet.has(id) && positions[id]);
        if (members.length < 2) return null;
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const id of members) {
          const p = positions[id];
          minX = Math.min(minX, p.x);
          minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x + CARD_W);
          maxY = Math.max(maxY, p.y + CARD_H);
        }
        // Check if any link inside this network loops cleanly out the right side of the rightmost column
        let extraRight = 24;
        const netLinkSet = new Set(net.linkIds);
        for (const l of visibleLinks) {
          if (!netLinkSet.has(l.id)) continue;
          const a = positions[l.sourceId];
          const b = positions[l.targetId];
          if (!a || !b) continue;
          const sameCol = b.x < a.x + CARD_W - 18 && a.x < b.x + CARD_W - 18;
          if (sameCol) {
            const loopOut = Math.max(54, Math.min(115, 48 + Math.abs(b.y - a.y) * 0.18));
            const loopPeak = Math.max(a.x, b.x) + CARD_W + loopOut * 0.78 + 30;
            extraRight = Math.max(extraRight, Math.round(loopPeak - maxX));
          }
        }
        return {
          network: net,
          memberCount: members.length,
          x: Math.max(8, minX - padLeft),
          y: Math.max(8, minY - padTop),
          w: maxX - minX + padLeft + extraRight,
          h: maxY - minY + padTop + padBottom,
        };
      })
      .filter((f): f is NonNullable<typeof f> => f !== null);
  }, [linksIndex.networks, visibleDocSet, positions, visibleLinks]);

  // Compute total stage dimensions (accounting for frames including right-side loop arcs!)
  const stageSize = useMemo(() => {
    let maxW = autoLayout.width;
    let maxH = autoLayout.height;
    for (const id of docIds) {
      const p = positions[id];
      if (!p) continue;
      maxW = Math.max(maxW, p.x + CARD_W + 84);
      maxH = Math.max(maxH, p.y + CARD_H + 72);
    }
    for (const f of dynamicFrames) {
      maxW = Math.max(maxW, f.x + f.w + 48);
      maxH = Math.max(maxH, f.y + f.h + 48);
    }
    return { w: Math.max(860, maxW), h: Math.max(500, maxH) };
  }, [autoLayout.width, autoLayout.height, docIds, positions, dynamicFrames]);

  // Transitive hover hops across the ENTIRE connected network (e.g., all 7 cards in a 1+5+1 chain!)
  const hoveredHops = useMemo(() => {
    if (!hoveredCardId) return null;
    const net = linksIndex.networkByNodeId.get(hoveredCardId);
    if (!net) return null;
    return computeTransitiveHops(linksIndex, hoveredCardId);
  }, [hoveredCardId, linksIndex]);

  const activeNetworkId = useMemo(() => {
    if (hoveredCardId) return linksIndex.networkByNodeId.get(hoveredCardId)?.id ?? null;
    if (selectedLink) return linksIndex.networkByNodeId.get(selectedLink.sourceId)?.id ?? null;
    return focusedNetworkId;
  }, [hoveredCardId, selectedLink, focusedNetworkId, linksIndex.networkByNodeId]);

  // Compute crisp, crossing-minimized cubic Bezier curves with sorted port fanning
  const computedEdges = useMemo(() => {
    // Group edges per card side (left/right) and sort by opposite-end Y to eliminate crossings!
    type SideKey = string; // `${cardId}:left` | `${cardId}:right`
    const sideBuckets = new Map<SideKey, Array<{ linkId: string; otherY: number }>>();
    const sideDecision = new Map<string, { srcSide: 'left' | 'right'; tgtSide: 'left' | 'right'; sameCol: boolean }>();

    for (const link of visibleLinks) {
      const a = positions[link.sourceId];
      const b = positions[link.targetId];
      if (!a || !b) continue;
      let srcSide: 'left' | 'right';
      let tgtSide: 'left' | 'right';
      let sameCol = false;
      if (b.x >= a.x + CARD_W - 18) {
        srcSide = 'right';
        tgtSide = 'left';
      } else if (a.x >= b.x + CARD_W - 18) {
        srcSide = 'left';
        tgtSide = 'right';
      } else {
        // Vertically stacked in same column -> loop cleanly on the right side so curve never cuts cards
        srcSide = 'right';
        tgtSide = 'right';
        sameCol = true;
      }
      sideDecision.set(link.id, { srcSide, tgtSide, sameCol });

      const kSrc = `${link.sourceId}:${srcSide}`;
      const kTgt = `${link.targetId}:${tgtSide}`;
      const arrS = sideBuckets.get(kSrc);
      if (arrS) arrS.push({ linkId: link.id, otherY: b.y + CARD_H / 2 });
      else sideBuckets.set(kSrc, [{ linkId: link.id, otherY: b.y + CARD_H / 2 }]);

      const arrT = sideBuckets.get(kTgt);
      if (arrT) arrT.push({ linkId: link.id, otherY: a.y + CARD_H / 2 });
      else sideBuckets.set(kTgt, [{ linkId: link.id, otherY: a.y + CARD_H / 2 }]);
    }

    const slotLookup = new Map<string, { idx: number; total: number }>();
    for (const [bucketKey, items] of sideBuckets) {
      items.sort((p, q) => p.otherY - q.otherY);
      items.forEach((it, idx) => {
        slotLookup.set(`${bucketKey}:${it.linkId}`, { idx, total: items.length });
      });
    }

    const portY = (cardY: number, slot: { idx: number; total: number } | undefined) => {
      if (!slot || slot.total <= 1) return cardY + CARD_H / 2;
      const pad = 24;
      const span = CARD_H - pad * 2;
      return cardY + pad + (slot.idx / (slot.total - 1)) * span;
    };

    return visibleLinks
      .map((link) => {
        const a = positions[link.sourceId];
        const b = positions[link.targetId];
        const dec = sideDecision.get(link.id);
        if (!a || !b || !dec) return null;

        const srcSlot = slotLookup.get(`${link.sourceId}:${dec.srcSide}:${link.id}`);
        const tgtSlot = slotLookup.get(`${link.targetId}:${dec.tgtSide}:${link.id}`);
        const x1 = dec.srcSide === 'right' ? a.x + CARD_W : a.x;
        const y1 = portY(a.y, srcSlot);
        const x2 = dec.tgtSide === 'right' ? b.x + CARD_W : b.x;
        const y2 = portY(b.y, tgtSlot);

        const outSrcX = dec.srcSide === 'right' ? 1 : -1;
        const outTgtX = dec.tgtSide === 'right' ? 1 : -1;

        let cx1: number;
        let cy1: number;
        let cx2: number;
        let cy2: number;

        if (dec.sameCol) {
          const loopOut = Math.max(54, Math.min(115, 48 + Math.abs(y2 - y1) * 0.18));
          const maxRight = Math.max(x1, x2) + loopOut;
          cx1 = maxRight;
          cy1 = y1;
          cx2 = maxRight;
          cy2 = y2;
        } else {
          const dist = Math.abs(x2 - x1);
          const bend = Math.max(48, Math.min(130, dist * 0.46));
          cx1 = x1 + outSrcX * bend;
          cy1 = y1;
          cx2 = x2 + outTgtX * bend;
          cy2 = y2;
        }

        const mx = 0.125 * x1 + 0.375 * cx1 + 0.375 * cx2 + 0.125 * x2;
        const my = 0.125 * y1 + 0.375 * cy1 + 0.375 * cy2 + 0.125 * y2;
        const meta = getCardLinkMeta(link.kind);

        return {
          link,
          meta,
          x1,
          y1,
          x2,
          y2,
          cx1,
          cy1,
          cx2,
          cy2,
          outSrcX,
          outTgtX,
          mx,
          my,
          pathD: `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${cx1.toFixed(1)} ${cy1.toFixed(1)}, ${cx2.toFixed(1)} ${cy2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`,
          srcMarkerD: buildEndpointMarkerPath(x1, y1, outSrcX, 0, meta.sourceMarker),
          tgtMarkerD: buildEndpointMarkerPath(x2, y2, outTgtX, 0, meta.targetMarker),
        };
      })
      .filter((e): e is NonNullable<typeof e> => e !== null);
  }, [visibleLinks, positions]);

  // Convert client pointer -> unscaled stage coordinates
  const clientToStage = useCallback(
    (clientX: number, clientY: number) => {
      const el = stageRef.current;
      if (!el) return { x: 0, y: 0 };
      const r = el.getBoundingClientRect();
      return {
        x: (clientX - r.left) / zoom,
        y: (clientY - r.top) / zoom,
      };
    },
    [zoom],
  );

  // Hit-test which card (if any) lies under stage coordinates (sx, sy)
  const hitTestCard = useCallback(
    (sx: number, sy: number, excludeId: string): string | null => {
      for (const id of docIds) {
        if (id === excludeId) continue;
        const p = positions[id];
        if (!p) continue;
        if (sx >= p.x - 10 && sx <= p.x + CARD_W + 10 && sy >= p.y - 10 && sy <= p.y + CARD_H + 10) {
          return id;
        }
      }
      return null;
    },
    [docIds, positions],
  );

  // Global pointer tracking for card drag, cable drag, and viewport pan
  useEffect(() => {
    if (!draggingCard && !connecting && !panning) return;

    const onMove = (e: PointerEvent) => {
      if (draggingCard) {
        const dx = (e.clientX - draggingCard.startClientX) / zoom;
        const dy = (e.clientY - draggingCard.startClientY) / zoom;
        const moved = draggingCard.moved || Math.hypot(dx, dy) > 4;
        if (!moved) return;
        const nx = Math.max(16, Math.round(draggingCard.origX + dx));
        const ny = Math.max(16, Math.round(draggingCard.origY + dy));
        setDraggingCard((prev) => (prev ? { ...prev, moved: true } : null));
        setCustomPositions((prev) => ({
          ...prev,
          [draggingCard.id]: { x: nx, y: ny },
        }));
      } else if (connecting) {
        const pt = clientToStage(e.clientX, e.clientY);
        const target = hitTestCard(pt.x, pt.y, connecting.sourceId);
        setConnecting((prev) =>
          prev ? { ...prev, curX: pt.x, curY: pt.y, hoverTargetId: target } : null,
        );
      } else if (panning && viewportRef.current) {
        viewportRef.current.scrollLeft = panning.origScrollLeft - (e.clientX - panning.startClientX);
        viewportRef.current.scrollTop = panning.origScrollTop - (e.clientY - panning.startClientY);
      }
    };

    const onUp = () => {
      if (draggingCard) {
        if (draggingCard.moved) {
          setCustomPositions((prev) => {
            persistPositions(prev);
            return prev;
          });
        }
        setDraggingCard(null);
      }
      if (connecting) {
        if (connecting.hoverTargetId && connecting.hoverTargetId !== connecting.sourceId) {
          onAddLink(connecting.sourceId, connecting.hoverTargetId, '', activeKind);
        }
        setConnecting(null);
      }
      if (panning) {
        setPanning(null);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [draggingCard, connecting, panning, zoom, clientToStage, hitTestCard, persistPositions, onAddLink, activeKind]);

  const handleFitView = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp || docIds.length === 0) return;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const id of docIds) {
      const p = positions[id];
      if (!p) continue;
      minX = Math.min(minX, p.x - 28);
      minY = Math.min(minY, p.y - 44);
      maxX = Math.max(maxX, p.x + CARD_W + 28);
      maxY = Math.max(maxY, p.y + CARD_H + 28);
    }
    if (!Number.isFinite(minX)) return;
    const contentW = Math.max(300, maxX - minX);
    const contentH = Math.max(240, maxY - minY);
    const scaleX = (vp.clientWidth - 32) / contentW;
    const scaleY = (vp.clientHeight - 32) / contentH;
    const nextZoom = Math.max(0.5, Math.min(1.15, Math.floor(Math.min(scaleX, scaleY) * 20) / 20));
    setZoom(nextZoom);
    requestAnimationFrame(() => {
      vp.scrollTo({
        left: Math.max(0, minX * nextZoom - 16),
        top: Math.max(0, minY * nextZoom - 16),
        behavior: 'smooth',
      });
    });
  }, [docIds, positions]);

  const scrollToNetwork = useCallback(
    (netId: string) => {
      setFocusedNetworkId((cur) => (cur === netId ? null : netId));
      const frame = dynamicFrames.find((f) => f.network.id === netId);
      const vp = viewportRef.current;
      if (frame && vp) {
        vp.scrollTo({
          left: Math.max(0, frame.x * zoom - 24),
          top: Math.max(0, frame.y * zoom - 24),
          behavior: 'smooth',
        });
      }
    },
    [dynamicFrames, zoom],
  );

  const resetLayout = () => {
    setCustomPositions({});
    persistPositions({});
  };

  const unlinkedDocs = useMemo(
    () => docs.filter((d) => !linksIndex.networkByNodeId.has(d.id)),
    [docs, linksIndex.networkByNodeId],
  );
  const unlinkedShelfY = useMemo(() => {
    if (unlinkedDocs.length === 0) return null;
    let minY = Infinity;
    for (const d of unlinkedDocs) {
      const p = positions[d.id];
      if (p) minY = Math.min(minY, p.y);
    }
    return Number.isFinite(minY) ? minY - 26 : null;
  }, [unlinkedDocs, positions]);

  const activeKindMeta = getCardLinkMeta(activeKind);

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-paper dark:bg-dark-bg">
      {/* Diagram Studio Controls Bar */}
      <div className="px-3.5 py-2 border-b border-border-light dark:border-dark-border bg-paper-surface/75 dark:bg-dark-surface/75 flex items-center gap-2.5 flex-wrap text-xs">
        {/* Cardinality Picker */}
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-ink-tertiary font-medium">
            {translate(lang, 'Тип связи')}:
          </span>
          <div className="flex items-center rounded-lg border border-border-light dark:border-dark-border p-0.5 bg-paper dark:bg-dark-bg">
            {CARD_LINK_KINDS.map((k) => {
              const selected = activeKind === k.id;
              return (
                <button
                  key={k.id}
                  type="button"
                  data-link-kind-btn={k.id}
                  onClick={() => onActiveKindChange(k.id)}
                  title={`${translate(lang, k.labelRu)} — ${translate(lang, k.shortDescRu)}`}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold flex items-center gap-1 transition-all ${
                    selected
                      ? 'text-white shadow-sm'
                      : 'text-ink-secondary hover:text-ink dark:hover:text-dark-text'
                  }`}
                  style={selected ? { backgroundColor: k.color } : undefined}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: selected ? '#ffffff' : k.color }}
                  />
                  <span>{k.badge}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Transitive Connected Networks Pills */}
        {dynamicFrames.length > 0 && (
          <div className="flex items-center gap-1 flex-wrap">
            {dynamicFrames.map((f) => {
              const isFocused = focusedNetworkId === f.network.id;
              return (
                <button
                  key={f.network.id}
                  type="button"
                  data-flow-network-pill={f.network.index}
                  onClick={() => scrollToNetwork(f.network.id)}
                  title={translate(lang, 'Нажмите, чтобы выделить и перейти к этой сети карточек')}
                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium flex items-center gap-1.5 border transition-all ${
                    isFocused
                      ? 'shadow-sm font-semibold'
                      : 'hover:opacity-90'
                  }`}
                  style={{
                    borderColor: isFocused ? f.network.color : hexToRgba(f.network.color, 0.4),
                    backgroundColor: hexToRgba(f.network.color, isFocused ? 0.22 : 0.1),
                    color: f.network.color,
                  }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: f.network.color }}
                  />
                  <span>
                    {translate(lang, 'Сеть')} #{f.network.index} · {f.memberCount}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex-1" />

        {/* Quick Link Button */}
        {allDocs.length >= 2 && (
          <button
            type="button"
            onClick={() => {
              setQuickLinkOpen((v) => !v);
              if (!quickSourceId && docs[0]) setQuickSourceId(docs[0].id);
              if (!quickTargetId && docs[1]) setQuickTargetId(docs[1].id);
            }}
            className={`px-2.5 py-1 rounded-md text-xs flex items-center gap-1 border transition-colors ${
              quickLinkOpen
                ? 'border-accent bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-medium'
                : 'border-border-light dark:border-dark-border text-ink-secondary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>{translate(lang, 'Создать связь')}</span>
          </button>
        )}

        {/* Auto-layout + Zoom controls */}
        <button
          type="button"
          onClick={resetLayout}
          title={translate(lang, 'Автоматически разложить сети карточек без наложений')}
          className="px-2 py-1 rounded-md border border-border-light dark:border-dark-border text-ink-secondary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden md:inline">{translate(lang, 'Автоукладка')}</span>
        </button>

        <div className="flex items-center rounded-md border border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg overflow-hidden">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.1) * 10) / 10))}
            className="p-1 hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary"
            title={translate(lang, 'Уменьшить масштаб')}
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="px-1.5 text-[11px] font-mono tabular-nums text-ink-secondary hover:text-ink dark:hover:text-dark-text"
            title={translate(lang, 'Сбросить масштаб 100%')}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.5, Math.round((z + 0.1) * 10) / 10))}
            className="p-1 hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary"
            title={translate(lang, 'Увеличить масштаб')}
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFitView}
            className="p-1 border-l border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary"
            title={translate(lang, 'Вместить схему в экран')}
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Quick-Create Link Drawer */}
      {quickLinkOpen && (
        <div className="px-3.5 py-2 border-b border-accent/25 bg-accent/[0.06] flex items-center gap-2 flex-wrap text-xs">
          <span className="font-semibold text-accent dark:text-dark-accent">
            {translate(lang, 'Новая связь')}:
          </span>
          <select
            value={quickSourceId}
            onChange={(e) => setQuickSourceId(e.target.value)}
            className="input text-xs py-1 max-w-[190px]"
          >
            <option value="">{translate(lang, 'От карточки...')}</option>
            {allDocs.map((d) => (
              <option key={d.id} value={d.id}>
                {displayTitle(d, lang) || translate(lang, 'Без названия')}
              </option>
            ))}
          </select>
          <span
            className="px-2 py-0.5 rounded font-mono font-bold text-[11px] text-white"
            style={{ backgroundColor: activeKindMeta.color }}
          >
            {activeKindMeta.badge}
          </span>
          <select
            value={quickTargetId}
            onChange={(e) => setQuickTargetId(e.target.value)}
            className="input text-xs py-1 max-w-[190px]"
          >
            <option value="">{translate(lang, 'К карточке...')}</option>
            {allDocs
              .filter((d) => d.id !== quickSourceId)
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {displayTitle(d, lang) || translate(lang, 'Без названия')}
                </option>
              ))}
          </select>
          <input
            value={quickCaption}
            onChange={(e) => setQuickCaption(e.target.value)}
            placeholder={translate(lang, 'Подпись (опц.)')}
            className="input text-xs py-1 w-40"
          />
          <button
            type="button"
            disabled={!quickSourceId || !quickTargetId || quickSourceId === quickTargetId}
            onClick={() => {
              if (!quickSourceId || !quickTargetId || quickSourceId === quickTargetId) return;
              onAddLink(quickSourceId, quickTargetId, quickCaption, activeKind);
              setQuickCaption('');
            }}
            className="px-2.5 py-1 rounded-md bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-medium disabled:opacity-40"
          >
            {translate(lang, 'Связать')}
          </button>
          <button
            type="button"
            onClick={() => setQuickLinkOpen(false)}
            className="p-1 ml-auto rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-tertiary"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Inline Selected Link Editor Bar (appears when clicking any link curve or pill) */}
      {selectedLink && (() => {
        const srcDoc = docById.get(selectedLink.sourceId);
        const tgtDoc = docById.get(selectedLink.targetId);
        const meta = getCardLinkMeta(selectedLink.kind);
        return (
          <div
            data-flow-link-editor="true"
            className="px-3.5 py-2 border-b border-border-light dark:border-dark-border bg-paper-elevated/90 dark:bg-dark-elevated/90 flex items-center gap-2.5 flex-wrap text-xs"
          >
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: meta.color }}
            />
            <span className="font-semibold truncate max-w-[160px]" data-i18n-ignore>
              {srcDoc ? displayTitle(srcDoc, lang) : selectedLink.sourceId}
            </span>
            <select
              value={selectedLink.kind ?? 'oneToMany'}
              onChange={(e) => onUpdateLink(selectedLink.id, { kind: e.target.value as CardLinkKind })}
              className="input text-xs py-0.5 px-2 font-mono font-semibold w-auto"
              title={translate(lang, 'Тип связи')}
            >
              {CARD_LINK_KINDS.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.badge} · {translate(lang, k.labelRu)}
                </option>
              ))}
            </select>
            <span className="font-semibold truncate max-w-[160px]" data-i18n-ignore>
              {tgtDoc ? displayTitle(tgtDoc, lang) : selectedLink.targetId}
            </span>
            <input
              value={selectedLink.label ?? ''}
              onChange={(e) => onUpdateLink(selectedLink.id, { label: e.target.value })}
              placeholder={translate(lang, 'Подпись связи...')}
              className="input text-xs py-0.5 px-2 w-40"
            />
            <button
              type="button"
              onClick={() =>
                onUpdateLink(selectedLink.id, {
                  sourceId: selectedLink.targetId,
                  targetId: selectedLink.sourceId,
                })
              }
              title={translate(lang, 'Поменять направление связи')}
              className="px-2 py-1 rounded-md border border-border-light dark:border-dark-border hover:border-accent text-ink-secondary hover:text-accent flex items-center gap-1"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>{translate(lang, 'Развернуть')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onRemoveLink(selectedLink.id);
                setSelectedLinkId(null);
              }}
              className="px-2 py-1 rounded-md border border-red-500/35 text-red-500 hover:bg-red-500/10 flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{translate(lang, 'Удалить связь')}</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedLinkId(null)}
              className="p-1 ml-auto rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-tertiary"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })()}

      {/* Main Zoomable / Pannable Network Flow Canvas */}
      {docs.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-ink-secondary dark:text-dark-text-secondary text-sm">
          {translate(lang, 'Нет сцен. Создайте документы в Binder или нажмите «Сцена».')}
        </div>
      ) : (
        <div
          ref={viewportRef}
          data-card-flow-canvas="true"
          className={`flex-1 overflow-auto custom-scrollbar relative select-none ${
            panning ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          style={{
            backgroundImage:
              'radial-gradient(circle, rgb(var(--accent-rgb, 180 140 90) / 0.14) 1px, transparent 1px)',
            backgroundSize: `${Math.round(24 * zoom)}px ${Math.round(24 * zoom)}px`,
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            const target = e.target as HTMLElement;
            if (target.closest('[data-flow-card]') || target.closest('[data-flow-pill]') || target.closest('[data-flow-port]')) {
              return;
            }
            setSelectedLinkId(null);
            if (viewportRef.current) {
              setPanning({
                startClientX: e.clientX,
                startClientY: e.clientY,
                origScrollLeft: viewportRef.current.scrollLeft,
                origScrollTop: viewportRef.current.scrollTop,
              });
            }
          }}
        >
          {/* Hint strip in top-right corner */}
          <div className="sticky top-2.5 float-right mr-3 z-[25] pointer-events-none px-2.5 py-1 rounded-full bg-paper-surface/85 dark:bg-dark-surface/85 border border-border-light/70 dark:border-dark-border/70 text-[10px] text-ink-tertiary backdrop-blur-sm">
            {translate(lang, 'Тяните точку ○ к другой карточке для связи · Клик по линии — изменить тип')}
          </div>

          {/* Vector-Sharp Scaled Stage (native CSS zoom — re-rasterizes DirectWrite/ClearType text cleanly at every zoom!) */}
          <div
            ref={stageRef}
            style={{
              width: stageSize.w,
              height: stageSize.h,
              zoom,
              position: 'relative',
            }}
          >
              {/* LAYER 1: Connected Network Group Frames + Smooth Curves + Endpoint Markers */}
              <svg
                width={stageSize.w}
                height={stageSize.h}
                className="absolute inset-0 overflow-visible pointer-events-none z-[1]"
              >
                {/* Tinted Network Frames (unifying all transitively linked cards — e.g. all 7 cards in 1+5+1!) */}
                {dynamicFrames.map((f) => {
                  const isActiveNet = activeNetworkId === f.network.id;
                  const dimmedNet = Boolean(activeNetworkId) && !isActiveNet;
                  return (
                    <g key={f.network.id} opacity={dimmedNet ? 0.35 : 1}>
                      <rect
                        x={f.x}
                        y={f.y}
                        width={f.w}
                        height={f.h}
                        rx={16}
                        fill={hexToRgba(f.network.color, isActiveNet ? 0.08 : 0.04)}
                        stroke={hexToRgba(f.network.color, isActiveNet ? 0.55 : 0.28)}
                        strokeWidth={isActiveNet ? 1.8 : 1.2}
                        strokeDasharray="6 5"
                      />
                      <rect
                        x={f.x + 12}
                        y={f.y + 10}
                        width={Math.max(150, (`${translate(lang, 'Сеть')} #${f.network.index} · ${f.memberCount} ${translate(lang, 'карточек')}`).length * 6.8 + 26)}
                        height={22}
                        rx={11}
                        fill={hexToRgba(f.network.color, 0.16)}
                        stroke={hexToRgba(f.network.color, 0.45)}
                        strokeWidth={1}
                      />
                      <circle cx={f.x + 24} cy={f.y + 21} r={3.5} fill={f.network.color} />
                      <text
                        x={f.x + 33}
                        y={f.y + 24.5}
                        fontSize={11}
                        fontWeight={600}
                        fill={f.network.color}
                      >
                        {translate(lang, 'Сеть')} #{f.network.index} · {f.memberCount} {translate(lang, 'карточек')}
                      </text>
                    </g>
                  );
                })}

                {/* Connection curves + exact 1/N endpoint markers */}
                {computedEdges.map((edge) => {
                  const edgeNetId = linksIndex.networkByNodeId.get(edge.link.sourceId)?.id ?? null;
                  const isSelected = selectedLinkId === edge.link.id;
                  const isDirectHot =
                    hoveredCardId === edge.link.sourceId || hoveredCardId === edge.link.targetId;
                  const isSameTransitiveNet = Boolean(activeNetworkId && edgeNetId === activeNetworkId);
                  const dimmed = Boolean(activeNetworkId) && !isSameTransitiveNet;

                  const strokeOpacity = isSelected
                    ? 1
                    : isDirectHot
                      ? 0.98
                      : isSameTransitiveNet
                        ? 0.78
                        : dimmed
                          ? 0.14
                          : 0.72;
                  const strokeW = isSelected ? 3 : isDirectHot ? 2.6 : 2;

                  return (
                    <g key={edge.link.id}>
                      {/* Wide invisible click hit target */}
                      <path
                        d={edge.pathD}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={14}
                        className="pointer-events-auto cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedLinkId((cur) => (cur === edge.link.id ? null : edge.link.id));
                        }}
                      />
                      {/* Soft halo on selected / hot */}
                      {(isSelected || isDirectHot) && (
                        <path
                          d={edge.pathD}
                          fill="none"
                          stroke={edge.meta.color}
                          strokeWidth={strokeW + 4}
                          strokeOpacity={0.18}
                          strokeLinecap="round"
                        />
                      )}
                      {/* Main smooth cubic curve */}
                      <path
                        d={edge.pathD}
                        fill="none"
                        stroke={edge.meta.color}
                        strokeWidth={strokeW}
                        strokeOpacity={strokeOpacity}
                        strokeLinecap="round"
                      />
                      {/* Source cardinality marker (|| or ∈) */}
                      <path
                        d={edge.srcMarkerD}
                        fill="none"
                        stroke={edge.meta.color}
                        strokeWidth={strokeW}
                        strokeOpacity={strokeOpacity}
                        strokeLinecap="round"
                      />
                      {/* Target cardinality marker (|| or ∈) */}
                      <path
                        d={edge.tgtMarkerD}
                        fill="none"
                        stroke={edge.meta.color}
                        strokeWidth={strokeW}
                        strokeOpacity={strokeOpacity}
                        strokeLinecap="round"
                      />
                    </g>
                  );
                })}

                {/* Live dashed cable while dragging from a connector port ○ */}
                {connecting && (() => {
                  const dx = connecting.curX - connecting.startX;
                  const bend = Math.max(40, Math.min(120, Math.abs(dx) * 0.45));
                  const dir = dx >= 0 ? 1 : -1;
                  const d = `M ${connecting.startX.toFixed(1)} ${connecting.startY.toFixed(1)} C ${(connecting.startX + dir * bend).toFixed(1)} ${connecting.startY.toFixed(1)}, ${(connecting.curX - dir * bend).toFixed(1)} ${connecting.curY.toFixed(1)}, ${connecting.curX.toFixed(1)} ${connecting.curY.toFixed(1)}`;
                  return (
                    <g>
                      <path
                        d={d}
                        fill="none"
                        stroke={activeKindMeta.color}
                        strokeWidth={2.4}
                        strokeDasharray="6 4"
                        strokeLinecap="round"
                      />
                      <circle
                        cx={connecting.curX}
                        cy={connecting.curY}
                        r={5}
                        fill={activeKindMeta.color}
                      />
                    </g>
                  );
                })()}
              </svg>

              {/* Unlinked Cards Shelf Header */}
              {unlinkedDocs.length > 0 && unlinkedShelfY !== null && (
                <div
                  className="absolute left-9 z-[2] text-[11px] font-medium text-ink-tertiary flex items-center gap-1.5 pointer-events-none"
                  style={{ top: Math.max(10, unlinkedShelfY) }}
                >
                  <Network className="w-3.5 h-3.5 opacity-70" />
                  <span>
                    {translate(lang, 'Без связей')} ({unlinkedDocs.length}) —{' '}
                    {translate(lang, 'перетяните точку ○ к любой карточке, чтобы добавить в сеть')}
                  </span>
                </div>
              )}

              {/* LAYER 2: Interactive Draggable Cards with Left & Right Magnetic Connector Ports */}
              {docs.map((doc, idx) => {
                const pos = positions[doc.id];
                if (!pos) return null;
                const net = linksIndex.networkByNodeId.get(doc.id) ?? null;
                const hop = hoveredHops?.get(doc.id);
                const isOriginHover = hoveredCardId === doc.id;
                const isDirectHover = hop === 1;
                const isTransitiveHover = hop !== undefined && hop >= 2;
                const isDropTarget = connecting?.hoverTargetId === doc.id;
                const isDimmed =
                  Boolean(activeNetworkId) &&
                  net?.id !== activeNetworkId &&
                  !isDropTarget &&
                  connecting?.sourceId !== doc.id;

                const lblHex = getLabelColorHex(doc.label, customLabels);
                const isCustomLbl = doc.label !== 'none' && !isBuiltinLabel(doc.label) && lblHex !== null;
                const outCount = linksIndex.outgoing.get(doc.id)?.length ?? 0;
                const inCount = linksIndex.incoming.get(doc.id)?.length ?? 0;
                const wc = nodeOwnWordCount(doc);
                const isArtboard = doc.mediaKind === 'artboard';
                const ext = isArtboard ? '' : getNodeFileExt(doc);
                const titleStr = displayTitle(doc, lang) || translate(lang, 'Без названия');

                const topStripColor =
                  (isCustomLbl && lblHex) ||
                  (net ? net.color : undefined);

                return (
                  <div
                    key={doc.id}
                    data-flow-card={doc.id}
                    style={{
                      left: Math.round(pos.x),
                      top: Math.round(pos.y),
                      width: CARD_W,
                      height: CARD_H,
                      borderTopColor: topStripColor,
                      boxShadow: isDropTarget
                        ? `0 0 0 2px ${activeKindMeta.color}, 0 8px 24px ${hexToRgba(activeKindMeta.color, 0.25)}`
                        : isOriginHover
                          ? `0 0 0 2px ${net?.color ?? 'var(--accent, #f59e0b)'}, 0 10px 26px rgba(0,0,0,0.22)`
                          : isDirectHover && net
                            ? `0 0 0 2px ${net.color}`
                            : isTransitiveHover && net
                              ? `0 0 0 1.5px ${hexToRgba(net.color, 0.7)}`
                              : undefined,
                    }}
                    onMouseEnter={() => setHoveredCardId(doc.id)}
                    onMouseLeave={() => setHoveredCardId((cur) => (cur === doc.id ? null : cur))}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      const target = e.target as HTMLElement;
                      if (target.closest('button') || target.closest('[data-flow-port]')) return;
                      e.stopPropagation();
                      setDraggingCard({
                        id: doc.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: pos.x,
                        origY: pos.y,
                        moved: false,
                      });
                    }}
                    onDoubleClick={() => onOpenDoc(doc)}
                    className={`group absolute z-[5] rounded-xl border border-t-4 border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface p-2.5 flex flex-col gap-1.5 shadow-sm hover:shadow-md transition-opacity ${
                      draggingCard?.id === doc.id ? 'cursor-grabbing z-[15] shadow-xl' : 'cursor-grab'
                    } ${isDimmed ? 'opacity-30' : 'opacity-100'} ${
                      isTransitiveHover ? 'border-dashed' : ''
                    }`}
                  >
                    {/* Transitive hop pill when hovering another card in the same network */}
                    {hop !== undefined && hop >= 1 && net && (
                      <div
                        className="absolute -top-2.5 right-2.5 px-1.5 py-0.5 rounded-full text-[9px] font-semibold text-white shadow-sm pointer-events-none"
                        style={{ backgroundColor: net.color }}
                      >
                        {hop === 1
                          ? translate(lang, 'Прямая связь')
                          : `${hop} ${translate(lang, 'шага по сети')}`}
                      </div>
                    )}

                    {/* Left Connector Port ○ */}
                    <button
                      type="button"
                      data-flow-port="left"
                      title={translate(lang, 'Потяните к другой карточке, чтобы создать связь')}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setConnecting({
                          sourceId: doc.id,
                          startX: pos.x,
                          startY: pos.y + CARD_H / 2,
                          curX: pos.x,
                          curY: pos.y + CARD_H / 2,
                          hoverTargetId: null,
                        });
                      }}
                      className="absolute -left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 bg-paper-surface dark:bg-dark-surface flex items-center justify-center opacity-70 group-hover:opacity-100 hover:scale-125 transition-all cursor-crosshair z-[8]"
                      style={{ borderColor: activeKindMeta.color }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: activeKindMeta.color }}
                      />
                    </button>

                    {/* Right Connector Port ○ */}
                    <button
                      type="button"
                      data-flow-port="right"
                      title={translate(lang, 'Потяните к другой карточке, чтобы создать связь')}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setConnecting({
                          sourceId: doc.id,
                          startX: pos.x + CARD_W,
                          startY: pos.y + CARD_H / 2,
                          curX: pos.x + CARD_W,
                          curY: pos.y + CARD_H / 2,
                          hoverTargetId: null,
                        });
                      }}
                      className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 bg-paper-surface dark:bg-dark-surface flex items-center justify-center opacity-70 group-hover:opacity-100 hover:scale-125 transition-all cursor-crosshair z-[8]"
                      style={{ borderColor: activeKindMeta.color }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: activeKindMeta.color }}
                      />
                    </button>

                    {/* Card Header */}
                    <div className="flex items-center justify-between gap-1 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[10px] font-mono text-ink-tertiary">#{idx + 1}</span>
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${isCustomLbl ? '' : (labelColor[doc.label] ?? labelColor.none)}`}
                          style={isCustomLbl && lblHex ? { backgroundColor: lblHex } : undefined}
                          title={resolveLabel(doc.label, customLabels, lang).name}
                        />
                        {corkShowStatus && (
                          <span className="text-[10px] uppercase tracking-wide text-ink-tertiary truncate">
                            {translate(lang, statusMeta[doc.status]?.label ?? doc.status)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {isArtboardNode(doc) ? (
                          <span className="text-[9px] font-mono px-1 rounded bg-accent/15 text-accent dark:text-dark-accent">
                            {translate(lang, 'холст')}
                          </span>
                        ) : ext ? (
                          <span className="text-[9px] font-mono px-1 rounded bg-paper-elevated dark:bg-dark-elevated text-ink-tertiary">
                            .{ext}
                          </span>
                        ) : null}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectCardLinks(doc.id);
                          }}
                          title={translate(lang, 'Управление связями и всей сетью карточки')}
                          className="p-0.5 rounded text-ink-tertiary hover:text-accent dark:hover:text-dark-accent hover:bg-paper-elevated dark:hover:bg-dark-elevated"
                        >
                          <GitFork className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Card Title */}
                    <div
                      className="font-semibold text-[13px] leading-snug truncate"
                      title={titleStr}
                      data-i18n-ignore
                    >
                      {titleStr}
                    </div>

                    {/* Synopsis preview */}
                    {corkShowSynopsis && (
                      <div className="text-[11px] text-ink-secondary dark:text-dark-text-secondary line-clamp-2 leading-tight flex-1">
                        {doc.synopsis.trim() || (
                          <span className="text-ink-tertiary/60">
                            {translate(lang, 'Краткое содержание...')}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Footer: Network Badge + Degree + Words */}
                    <div className="flex items-center justify-between gap-1 pt-1 mt-auto border-t border-border-light/50 dark:border-dark-border/50 text-[10px]">
                      <div className="flex items-center gap-1 min-w-0">
                        {net ? (
                          <span
                            className="px-1.5 py-0.2 rounded-full font-semibold truncate"
                            style={{
                              backgroundColor: hexToRgba(net.color, 0.16),
                              color: net.color,
                            }}
                          >
                            {translate(lang, 'Сеть')} #{net.index} · {net.nodeIds.length}
                          </span>
                        ) : (
                          <span className="text-ink-tertiary/70">{translate(lang, 'Без связей')}</span>
                        )}
                        {(outCount > 0 || inCount > 0) && (
                          <span className="font-mono text-ink-tertiary tabular-nums">
                            {outCount > 0 ? `→${outCount}` : ''}
                            {inCount > 0 ? ` ←${inCount}` : ''}
                          </span>
                        )}
                      </div>
                      <span className="text-ink-tertiary tabular-nums shrink-0">
                        {wc} {translate(lang, 'слов')}
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* LAYER 3: Top SVG Midpoint Pills ABOVE cards (always legible, never clipped!) */}
              <svg
                width={stageSize.w}
                height={stageSize.h}
                className="absolute inset-0 overflow-visible pointer-events-none z-[12]"
              >
                {computedEdges.map((edge) => {
                  const edgeNetId = linksIndex.networkByNodeId.get(edge.link.sourceId)?.id ?? null;
                  const isSelected = selectedLinkId === edge.link.id;
                  const isDirectHot =
                    hoveredCardId === edge.link.sourceId || hoveredCardId === edge.link.targetId;
                  const isSameTransitiveNet = Boolean(activeNetworkId && edgeNetId === activeNetworkId);
                  const dimmed = Boolean(activeNetworkId) && !isSameTransitiveNet;

                  const caption = edge.link.label?.trim()
                    ? `${edge.meta.badge} · ${edge.link.label.trim().slice(0, 14)}`
                    : edge.meta.badge;
                  const pillW = Math.max(46, Math.round(caption.length * 6.5 + 16));

                  return (
                    <g
                      key={`pill-${edge.link.id}`}
                      data-flow-pill={edge.link.id}
                      opacity={dimmed ? 0.18 : 1}
                      className="pointer-events-auto cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedLinkId((cur) => (cur === edge.link.id ? null : edge.link.id));
                      }}
                    >
                      <rect
                        x={edge.mx - pillW / 2}
                        y={edge.my - 10}
                        width={pillW}
                        height={20}
                        rx={10}
                        className="fill-paper dark:fill-dark-surface"
                        stroke={edge.meta.color}
                        strokeWidth={isSelected || isDirectHot ? 1.8 : 1.1}
                      />
                      <text
                        x={edge.mx}
                        y={edge.my + 3.5}
                        textAnchor="middle"
                        fontSize={10}
                        fontWeight={700}
                        fill={edge.meta.color}
                      >
                        {caption}
                      </text>
                    </g>
                  );
                })}
              </svg>
          </div>
        </div>
      )}
    </div>
  );
}
