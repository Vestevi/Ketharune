import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../../store/useStore';
import type { CardLinkKind, Node, Status, Label } from '../../types';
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
import {
  Plus,
  LayoutGrid,
  Columns,
  Rows,
  Search,
  Copy,
  Eye,
  EyeOff,
  Link2,
  GitFork,
  Unlink,
  X,
  Check,
  ArrowRight,
  ArrowLeftRight,
  Filter,
  Network,
} from 'lucide-react';
import { ConfirmDeleteButton } from '../ConfirmDeleteButton';
import { getNodeFileExt } from '../../utils/fileTypes';
import { useCardDrag } from '../useCardDrag';
import { contextMenuManager } from '../../core/ContextMenuManager';
import { buildNodeContextMenu } from '../../utils/contextMenus';
import {
  getAllProjectLabels,
  getLabelColorHex,
  hexToRgba,
  isBuiltinLabel,
  resolveLabel,
} from '../../utils/customLabels';
import { CustomLabelManager } from '../CustomLabelManager';
import {
  buildCardLinkIndex,
  buildEndpointMarkerPath,
  CARD_LINK_KINDS,
  computeTransitiveHops,
  getCardLinkMeta,
  routeOrthogonalGridLinks,
  type CardBox,
  type RoutedGutterEdge,
} from '../../utils/cardLinks';
import { CardLinksFlowView } from './CardLinksFlowView';

const statuses: Status[] = ['idea', 'plan', 'draft', 'revision', 'done'];

const LABEL_TOP_BORDER: Record<string, string> = {
  none: 'border-t-border-light dark:border-t-dark-border',
  red: 'border-t-red-500',
  orange: 'border-t-orange-500',
  gold: 'border-t-yellow-500',
  green: 'border-t-emerald-500',
  blue: 'border-t-blue-500',
  violet: 'border-t-purple-500',
};

const LABEL_TINT: Record<string, string> = {
  none: '',
  red: 'bg-red-500/[0.03]',
  orange: 'bg-orange-500/[0.03]',
  gold: 'bg-yellow-500/[0.04]',
  green: 'bg-emerald-500/[0.03]',
  blue: 'bg-blue-500/[0.03]',
  violet: 'bg-purple-500/[0.03]',
};

type BoardMode = 'grid' | 'kanban' | 'swimlanes' | 'flow';
type LinkLineMode = 'hover' | 'all' | 'off';

interface CorkDragMeta {
  index: number;
  title: string;
  synopsis: string;
  status: Status;
  label: Label;
  words: number;
  ext: string;
  isArtboard: boolean;
}

export function CorkboardView() {
  const currentProject = useStore((s) => s.currentProject);
  const updateNode = useStore((s) => s.updateNode);
  const selectNode = useStore((s) => s.selectNode);
  const setView = useStore((s) => s.setView);
  const moveNode = useStore((s) => s.moveNode);
  const reparent = useStore((s) => s.reparent);
  const moveToRoot = useStore((s) => s.moveToRoot);
  const addChild = useStore((s) => s.addChild);
  const duplicateNode = useStore((s) => s.duplicateNode);
  const deleteNode = useStore((s) => s.deleteNode);
  const addCardLink = useStore((s) => s.addCardLink);
  const updateCardLink = useStore((s) => s.updateCardLink);
  const removeCardLink = useStore((s) => s.removeCardLink);
  const updateSettings = useStore((s) => s.updateSettings);
  const defaultDocType = useStore((s) => s.defaultDocType);
  const defaultStatus = useStore((s) => s.defaultStatus);
  const corkColumns = useStore((s) => s.corkColumns);
  const corkShowSynopsis = useStore((s) => s.corkShowSynopsis);
  const corkShowStatus = useStore((s) => s.corkShowStatus);
  const corkCardSize = useStore((s) => s.corkCardSize);
  const lang = useStore((s) => s.language);

  const [boardMode, setBoardMode] = useState<BoardMode>('grid');
  const [filter, setFilter] = useState<Status | 'All'>('All');
  const [labelFilter, setLabelFilter] = useState<Label | 'All'>('All');
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [targetFolderId, setTargetFolderId] = useState<string>('');
  const [visibleLimit, setVisibleLimit] = useState(60);

  // Card Relationship State (1:N, 1:1, N:1, N:M + Transitive Networks)
  // Default 'hover' keeps the card grid 100% uncluttered while reading/editing/dragging;
  // hovering any linked card cleanly reveals its orthogonal gutter-routed network!
  const [linkLineMode, setLinkLineMode] = useState<LinkLineMode>('hover');
  const [activeLinkKind, setActiveLinkKind] = useState<CardLinkKind>('oneToMany');
  const [linkingSourceId, setLinkingSourceId] = useState<string | null>(null);
  const [linkingCaption, setLinkingCaption] = useState('');
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const [inspectedLinksCardId, setInspectedLinksCardId] = useState<string | null>(null);
  const [linkNetworkFocusId, setLinkNetworkFocusId] = useState<string | null>(null);
  const [addLinkTargetId, setAddLinkTargetId] = useState<string>('');
  const [addLinkCaption, setAddLinkCaption] = useState<string>('');
  const [addLinkKind, setAddLinkKind] = useState<CardLinkKind>('oneToMany');

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const boardCanvasRef = useRef<HTMLDivElement | null>(null);
  const [svgSize, setSvgSize] = useState({ w: 0, h: 0 });
  const [routedEdges, setRoutedEdges] = useState<RoutedGutterEdge[]>([]);

  const customLabels = useMemo(
    () => currentProject?.customLabels ?? [],
    [currentProject?.customLabels],
  );
  const allProjectLabels = useMemo(
    () => getAllProjectLabels(customLabels, lang, true),
    [customLabels, lang],
  );
  const cardLinks = useMemo(
    () => currentProject?.cardLinks ?? [],
    [currentProject?.cardLinks],
  );

  // Escape exits linking mode or link inspector modal
  useEffect(() => {
    if (!linkingSourceId && !inspectedLinksCardId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (inspectedLinksCardId) setInspectedLinksCardId(null);
        else if (linkingSourceId) setLinkingSourceId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [linkingSourceId, inspectedLinksCardId]);

  useEffect(() => {
    setVisibleLimit(60);
  }, [filter, labelFilter, deferredQuery, boardMode, currentProject?.id]);

  // Reset labelFilter if a deleted custom label was selected
  useEffect(() => {
    if (labelFilter === 'All') return;
    if (!allProjectLabels.some((l) => l.id === labelFilter)) {
      setLabelFilter('All');
    }
  }, [labelFilter, allProjectLabels]);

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

  const docById = useMemo(() => {
    const map = new Map<string, Node>();
    for (const d of allDocs) map.set(d.id, d);
    return map;
  }, [allDocs]);

  // Build full direct + transitive connected-component index (1+5+1 -> ALL 7 share ONE network!)
  const linksIndex = useMemo(
    () => buildCardLinkIndex(allDocs.map((d) => d.id), cardLinks),
    [allDocs, cardLinks],
  );

  // If filtering by a connected network, keep ALL transitively connected cards in that network!
  const focusedNetwork = useMemo(() => {
    if (!linkNetworkFocusId) return null;
    return linksIndex.networks.find((n) => n.id === linkNetworkFocusId) ?? null;
  }, [linkNetworkFocusId, linksIndex.networks]);

  const focusedNetworkNodeSet = useMemo(() => {
    if (!focusedNetwork) return null;
    return new Set(focusedNetwork.nodeIds);
  }, [focusedNetwork]);

  // Clear stale network focus if network dissolved
  useEffect(() => {
    if (linkNetworkFocusId && !focusedNetwork) {
      setLinkNetworkFocusId(null);
    }
  }, [linkNetworkFocusId, focusedNetwork]);

  const docs = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return allDocs.filter((d) => {
      if (filter !== 'All' && d.status !== filter) return false;
      if (labelFilter !== 'All' && d.label !== labelFilter) return false;
      if (focusedNetworkNodeSet && !focusedNetworkNodeSet.has(d.id)) return false;
      if (q) {
        const hay = `${displayTitle(d, lang)} ${d.synopsis} ${d.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allDocs, filter, labelFilter, focusedNetworkNodeSet, deferredQuery, lang]);

  const swimlanes = useMemo(() => {
    if (!currentProject || boardMode !== 'swimlanes') return [] as Array<{ id: string; title: string; docs: Node[] }>;
    const allowed = new Set(docs.map((d) => d.id));
    const lanes: Array<{ id: string; title: string; docs: Node[] }> = [];
    const rootDocs: Node[] = [];

    for (const top of currentProject.binder) {
      if (top.kind === 'folder') {
        const childDocs = flattenDocuments(top.children).filter((d) => allowed.has(d.id));
        if (childDocs.length > 0 || !deferredQuery.trim()) {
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
  }, [currentProject, boardMode, docs, deferredQuery, lang]);

  const cardIndexById = useMemo(() => {
    const map = new Map<string, number>();
    if (boardMode === 'kanban') {
      for (const st of statuses) {
        const col = docs.filter((d) => d.status === st);
        col.forEach((d, i) => map.set(d.id, i + 1));
      }
    } else if (boardMode === 'swimlanes') {
      for (const lane of swimlanes) {
        lane.docs.forEach((d, i) => map.set(d.id, i + 1));
      }
    } else {
      docs.forEach((d, i) => map.set(d.id, i + 1));
    }
    return map;
  }, [boardMode, docs, swimlanes]);

  const { activeDrag, startCardPointerDown, shouldSuppressClick } = useCardDrag<CorkDragMeta>({
    axis: boardMode === 'kanban' ? 'vertical' : 'horizontal',
    scrollContainerRef,
    onCommit: ({ dragId, meta, sourceZoneId, targetId, targetPlacement, targetZoneId }) => {
      if (boardMode === 'kanban') {
        if (targetZoneId?.startsWith('kanban:')) {
          const destStatus = targetZoneId.slice(7) as Status;
          if (destStatus !== meta.status) {
            updateNode(dragId, { status: destStatus });
          }
        }
        if (targetId && targetPlacement && targetId !== dragId) {
          moveNode(dragId, targetId, targetPlacement);
        }
        return;
      }

      if (boardMode === 'swimlanes') {
        if (targetId && targetPlacement && targetId !== dragId) {
          moveNode(dragId, targetId, targetPlacement);
          return;
        }
        if (targetZoneId?.startsWith('lane:') && targetZoneId !== sourceZoneId) {
          const destLaneId = targetZoneId.slice(5);
          if (destLaneId === '__root__') moveToRoot(dragId);
          else reparent(dragId, destLaneId);
        }
        return;
      }

      if (targetId && targetPlacement && targetId !== dragId) {
        moveNode(dragId, targetId, targetPlacement);
      }
    },
  });

  // Transitive hover hops across the ENTIRE connected network (1+5+1 = ALL 7 cards!)
  const activeFocusId = linkingSourceId || hoveredCardId;
  const activeFocusNetwork = useMemo(() => {
    if (!activeFocusId) return null;
    return linksIndex.networkByNodeId.get(activeFocusId) ?? null;
  }, [activeFocusId, linksIndex.networkByNodeId]);

  const activeFocusHops = useMemo(() => {
    if (!activeFocusId || !activeFocusNetwork) return null;
    return computeTransitiveHops(linksIndex, activeFocusId);
  }, [activeFocusId, activeFocusNetwork, linksIndex]);

  // Decide which links should be routed in the orthogonal gutter SVG overlay on Grid/Kanban/Swimlanes
  const linksToRenderOnBoard = useMemo(() => {
    if (boardMode === 'flow') return [];
    if (linksIndex.validLinks.length === 0) return [];
    if (linkingSourceId) {
      const net = linksIndex.networkByNodeId.get(linkingSourceId);
      if (net) {
        const netLinkSet = new Set(net.linkIds);
        return linksIndex.validLinks.filter((l) => netLinkSet.has(l.id));
      }
      return [];
    }
    if (linkLineMode === 'off') return [];
    if (linkLineMode === 'all') return linksIndex.validLinks;
    // linkLineMode === 'hover': show ONLY the hovered card's full transitive network!
    if (!hoveredCardId) return [];
    const net = linksIndex.networkByNodeId.get(hoveredCardId);
    if (!net) return [];
    const netLinkSet = new Set(net.linkIds);
    return linksIndex.validLinks.filter((l) => netLinkSet.has(l.id));
  }, [boardMode, linksIndex, linkingSourceId, linkLineMode, hoveredCardId]);

  // Compute crisp orthogonal gutter-routed SVG edges (NEVER cutting across card text!)
  const recomputeSvgEdges = useCallback(() => {
    const host = boardCanvasRef.current;
    if (!host || linksToRenderOnBoard.length === 0) {
      setRoutedEdges((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    const hostRect = host.getBoundingClientRect();
    const w = Math.max(host.scrollWidth, hostRect.width);
    const h = Math.max(host.scrollHeight, hostRect.height);
    setSvgSize((prev) => (Math.abs(prev.w - w) < 1 && Math.abs(prev.h - h) < 1 ? prev : { w, h }));

    const rects = new Map<string, CardBox>();
    host.querySelectorAll<HTMLElement>('[data-drag-card-id]').forEach((el) => {
      const id = el.dataset.dragCardId;
      if (!id) return;
      const r = el.getBoundingClientRect();
      const left = r.left - hostRect.left;
      const top = r.top - hostRect.top;
      rects.set(id, {
        id,
        left,
        top,
        right: left + r.width,
        bottom: top + r.height,
        cx: left + r.width / 2,
        cy: top + r.height / 2,
        w: r.width,
        h: r.height,
      });
    });

    const edges = routeOrthogonalGridLinks(linksToRenderOnBoard, rects, 26);
    setRoutedEdges(edges);
  }, [linksToRenderOnBoard]);

  useLayoutEffect(() => {
    const raf = requestAnimationFrame(recomputeSvgEdges);
    return () => cancelAnimationFrame(raf);
  }, [recomputeSvgEdges, docs, boardMode, corkCardSize, corkColumns, corkShowSynopsis, visibleLimit, activeDrag?.targetId]);

  useEffect(() => {
    const host = boardCanvasRef.current;
    if (!host) return;
    const ro = new ResizeObserver(() => requestAnimationFrame(recomputeSvgEdges));
    ro.observe(host);
    window.addEventListener('resize', recomputeSvgEdges);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', recomputeSvgEdges);
    };
  }, [recomputeSvgEdges]);

  const inspectedNetwork = inspectedLinksCardId
    ? (linksIndex.networkByNodeId.get(inspectedLinksCardId) ?? null)
    : null;
  const inspectedHops = useMemo(() => {
    if (!inspectedLinksCardId || !inspectedNetwork) return null;
    return computeTransitiveHops(linksIndex, inspectedLinksCardId);
  }, [inspectedLinksCardId, inspectedNetwork, linksIndex]);

  if (!currentProject) return null;

  const openInEditor = (node: Node) => {
    selectNode(node);
    setView('editor');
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

  const handleCardLinkClick = (targetDocId: string) => {
    if (!linkingSourceId) return;
    if (targetDocId === linkingSourceId) {
      setLinkingSourceId(null);
      return;
    }
    const existing = cardLinks.find(
      (l) => l.sourceId === linkingSourceId && l.targetId === targetDocId,
    );
    if (existing) {
      if ((existing.kind ?? 'oneToMany') === activeLinkKind) {
        removeCardLink(existing.id);
      } else {
        updateCardLink(existing.id, { kind: activeLinkKind, label: linkingCaption || existing.label });
      }
    } else {
      addCardLink(linkingSourceId, targetDocId, linkingCaption, activeLinkKind);
    }
  };

  const cycleLinkLineMode = () => {
    setLinkLineMode((cur) => (cur === 'hover' ? 'all' : cur === 'all' ? 'off' : 'hover'));
  };

  const linkLineModeLabel =
    linkLineMode === 'hover'
      ? translate(lang, 'При наведении')
      : linkLineMode === 'all'
        ? translate(lang, 'Все линии')
        : translate(lang, 'Скрыты');

  const getDropHintBadge = (): string | null => {
    if (!activeDrag) return null;
    const { targetId, targetPlacement, targetZoneId, sourceZoneId } = activeDrag;
    const isVert = boardMode === 'kanban';

    if (targetId && targetPlacement) {
      const targetNum = cardIndexById.get(targetId);
      const numStr = targetNum ? `#${targetNum}` : '';
      let extra = '';
      if (boardMode === 'kanban' && targetZoneId?.startsWith('kanban:') && targetZoneId !== sourceZoneId) {
        const destStatus = targetZoneId.slice(7) as Status;
        extra = ` · ${translate(lang, statusMeta[destStatus]?.label ?? destStatus)}`;
      }
      if (targetPlacement === 'before') {
        return `${isVert ? '↑' : '←'} ${translate(lang, 'Перед')} ${numStr}${extra}`.trim();
      }
      return `${translate(lang, 'После')} ${numStr} ${isVert ? '↓' : '→'}${extra}`.trim();
    }

    if (targetZoneId && targetZoneId !== sourceZoneId) {
      if (targetZoneId.startsWith('kanban:')) {
        const destStatus = targetZoneId.slice(7) as Status;
        return `→ ${translate(lang, statusMeta[destStatus]?.label ?? destStatus)}`;
      }
      if (targetZoneId.startsWith('lane:')) {
        const destLaneId = targetZoneId.slice(5);
        const lane = swimlanes.find((l) => l.id === destLaneId);
        if (lane) return `→ ${lane.title}`;
      }
    }
    return null;
  };

  const hasGutterBreathing = linkLineMode !== 'off' && linksIndex.validLinks.length > 0;
  const activeKindMeta = getCardLinkMeta(activeLinkKind);

  const renderCard = (doc: Node, idx: number, zoneId: string, compact = false) => {
    const wc = nodeOwnWordCount(doc);
    const pct = doc.wordTarget > 0 ? Math.min(100, Math.round((wc / doc.wordTarget) * 100)) : 0;
    const isDragged = activeDrag?.dragId === doc.id;
    const isTarget = activeDrag?.targetId === doc.id && activeDrag.targetPlacement !== null;
    const placement = isTarget ? activeDrag.targetPlacement : null;
    const isVert = boardMode === 'kanban';
    const isArtboard = doc.mediaKind === 'artboard';
    const ext = isArtboard ? '' : getNodeFileExt(doc);
    const titleStr = displayTitle(doc, lang);

    const lblHex = getLabelColorHex(doc.label, customLabels);
    const isCustomLbl = doc.label !== 'none' && !isBuiltinLabel(doc.label) && lblHex !== null;
    const topBorderCls = isCustomLbl ? '' : (LABEL_TOP_BORDER[doc.label] ?? LABEL_TOP_BORDER.none);
    const tintCls = isCustomLbl ? '' : (LABEL_TINT[doc.label] ?? '');

    const outgoingLinks = linksIndex.outgoing.get(doc.id) ?? [];
    const incomingLinks = linksIndex.incoming.get(doc.id) ?? [];
    const totalDirectLinks = outgoingLinks.length + incomingLinks.length;
    const net = linksIndex.networkByNodeId.get(doc.id) ?? null;

    const isLinkSource = linkingSourceId === doc.id;
    const existingLinkFromSource =
      linkingSourceId && linkingSourceId !== doc.id
        ? cardLinks.find((l) => l.sourceId === linkingSourceId && l.targetId === doc.id) ?? null
        : null;

    // Transitive hover feedback across ALL connected cards in the network (e.g. all 7 cards!)
    const hoverHop = !linkingSourceId ? activeFocusHops?.get(doc.id) : undefined;
    const isTransitiveMemberHover = hoverHop !== undefined && hoverHop >= 1;
    const isDimmedByHover =
      !linkingSourceId &&
      Boolean(activeFocusNetwork) &&
      hoverHop === undefined;

    const cardInlineStyle: React.CSSProperties = {
      ...(isCustomLbl && lblHex
        ? { borderTopColor: lblHex, backgroundColor: hexToRgba(lblHex, 0.06) }
        : {}),
      ...(hoverHop === 0 && net
        ? { boxShadow: `0 0 0 2px ${net.color}, 0 8px 22px ${hexToRgba(net.color, 0.22)}` }
        : hoverHop === 1 && net
          ? { boxShadow: `0 0 0 2px ${net.color}` }
          : hoverHop !== undefined && hoverHop >= 2 && net
            ? {
                boxShadow: `0 0 0 1.5px ${hexToRgba(net.color, 0.78)}`,
                borderStyle: 'dashed',
              }
            : {}),
    };

    const edgeGlow =
      isTarget && !isVert
        ? placement === 'before'
          ? 'shadow-[-8px_0_20px_-8px_rgb(var(--accent-rgb)/0.55)] border-l-accent/70 dark:border-l-dark-accent/70'
          : 'shadow-[8px_0_20px_-8px_rgb(var(--accent-rgb)/0.55)] border-r-accent/70 dark:border-r-dark-accent/70'
        : isTarget && isVert
          ? placement === 'before'
            ? 'shadow-[0_-8px_20px_-8px_rgb(var(--accent-rgb)/0.55)]'
            : 'shadow-[0_8px_20px_-8px_rgb(var(--accent-rgb)/0.55)]'
          : '';

    return (
      <div
        key={doc.id}
        data-drag-card-id={doc.id}
        data-network-id={net?.id ?? ''}
        data-hover-hop={hoverHop !== undefined ? String(hoverHop) : ''}
        style={cardInlineStyle}
        onMouseEnter={() => setHoveredCardId(doc.id)}
        onMouseLeave={() => setHoveredCardId((cur) => (cur === doc.id ? null : cur))}
        onPointerDown={(e) => {
          if (linkingSourceId) return;
          startCardPointerDown(e, doc.id, zoneId, {
            index: idx + 1,
            title: titleStr || translate(lang, 'Без названия'),
            synopsis: doc.synopsis,
            status: doc.status,
            label: doc.label,
            words: wc,
            ext,
            isArtboard,
          });
        }}
        onClick={() => {
          if (linkingSourceId) {
            handleCardLinkClick(doc.id);
            return;
          }
          if (shouldSuppressClick()) return;
          openInEditor(doc);
        }}
        onContextMenu={(e) => {
          contextMenuManager.openFromEvent(
            e,
            [
              {
                id: 'card-link-start',
                label: translate(lang, 'Связать с карточками...'),
                icon: GitFork,
                onSelect: () => {
                  setLinkingSourceId(doc.id);
                },
              },
              {
                id: 'card-manage-links',
                label: `${translate(lang, 'Связи и сеть карточки')} (${totalDirectLinks})`,
                icon: Link2,
                onSelect: () => {
                  setInspectedLinksCardId(doc.id);
                  setAddLinkTargetId('');
                  setAddLinkCaption('');
                  setAddLinkKind(activeLinkKind);
                },
              },
              ...(net
                ? [
                    {
                      id: 'card-open-flow',
                      label: `${translate(lang, 'Открыть схему связей')} (${translate(lang, 'Сеть')} #${net.index} · ${net.nodeIds.length})`,
                      icon: Network,
                      onSelect: () => setBoardMode('flow'),
                    },
                  ]
                : []),
              { type: 'separator' },
              ...buildNodeContextMenu(doc, lang, { showMoveUpDown: true }),
            ],
            { title: titleStr || translate(lang, 'Без названия') },
          );
        }}
        className={`relative z-[2] card flex flex-col gap-2 transition-[box-shadow,border-color,opacity] hover:shadow-md border-t-4 select-none ${topBorderCls} ${tintCls} ${
          linkingSourceId
            ? isLinkSource
              ? 'cursor-pointer ring-2 ring-accent dark:ring-dark-accent shadow-lg'
              : existingLinkFromSource
                ? 'cursor-pointer ring-2 ring-emerald-500/80 bg-emerald-500/[0.06]'
                : 'cursor-crosshair hover:ring-2 hover:ring-accent/60'
            : 'cursor-grab active:cursor-grabbing'
        } ${
          isDragged
            ? 'opacity-30 scale-[0.98] border-dashed border-accent/60 dark:border-dark-accent/60'
            : isDimmedByHover
              ? 'opacity-35'
              : ''
        } ${edgeGlow}`}
      >
        {/* Exact glowing insertion indicator bar */}
        {isTarget && !isVert && placement === 'before' && (
          <div className="keth-drop-line-v -left-3" aria-hidden="true" />
        )}
        {isTarget && !isVert && placement === 'after' && (
          <div className="keth-drop-line-v -right-3" aria-hidden="true" />
        )}
        {isTarget && isVert && placement === 'before' && (
          <div className="keth-drop-line-h -top-1.5" aria-hidden="true" />
        )}
        {isTarget && isVert && placement === 'after' && (
          <div className="keth-drop-line-h -bottom-1.5" aria-hidden="true" />
        )}

        {/* Active linking role badges */}
        {isLinkSource && (
          <div
            className="absolute -top-2.5 left-2.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold text-white shadow"
            style={{ backgroundColor: activeKindMeta.color }}
          >
            {activeKindMeta.badge} · {translate(lang, 'Источник')}
          </div>
        )}
        {existingLinkFromSource && (() => {
          const exMeta = getCardLinkMeta(existingLinkFromSource.kind);
          return (
            <div
              className="absolute -top-2.5 right-2.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold text-white shadow flex items-center gap-0.5"
              style={{ backgroundColor: exMeta.color }}
            >
              <Check className="w-2.5 h-2.5" /> {exMeta.badge}
            </div>
          );
        })()}

        {/* Transitive network hop badge while hovering another card in the same 7-card network */}
        {isTransitiveMemberHover && net && !linkingSourceId && (
          <div
            className="absolute -top-2.5 right-2.5 px-1.5 py-0.5 rounded-full text-[9px] font-semibold text-white shadow-sm pointer-events-none"
            style={{ backgroundColor: net.color }}
          >
            {hoverHop === 1
              ? translate(lang, 'Прямая связь')
              : `${hoverHop} ${translate(lang, 'шага по сети')}`}
          </div>
        )}

        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[10px] font-mono text-ink-tertiary">#{idx + 1}</span>
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${isCustomLbl ? '' : (labelColor[doc.label] ?? labelColor.none)}`}
              style={isCustomLbl && lblHex ? { backgroundColor: lblHex } : undefined}
              title={resolveLabel(doc.label, customLabels, lang).name}
            />
            {corkShowStatus && (
              <span className="text-[10px] uppercase tracking-wide text-ink-tertiary dark:text-dark-text-tertiary truncate">
                {translate(lang, statusMeta[doc.status]?.label ?? doc.status)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => {
                if (linkingSourceId === doc.id) {
                  setLinkingSourceId(null);
                } else {
                  setLinkingSourceId(doc.id);
                }
              }}
              title={translate(lang, 'Связать с другими карточками (1:N, 1:1, N:1, N:M)')}
              className={`p-1 rounded transition-colors ${
                isLinkSource
                  ? 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg'
                  : totalDirectLinks > 0
                    ? 'text-accent dark:text-dark-accent hover:bg-accent/15'
                    : 'text-ink-tertiary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated'
              }`}
            >
              <GitFork className="w-3 h-3" />
            </button>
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
            value={titleStr}
            onClick={(e) => {
              if (linkingSourceId) return;
              e.stopPropagation();
              if (shouldSuppressClick()) {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            readOnly={Boolean(linkingSourceId)}
            onChange={(e) => updateNode(doc.id, { title: e.target.value })}
            placeholder={translate(lang, 'Без названия')}
            className="font-semibold text-sm leading-snug bg-transparent border-none outline-none flex-1 min-w-0 cursor-grab focus:cursor-text"
          />
          {ext ? (
            <span className="text-[10px] font-mono px-1 py-0.2 rounded bg-paper-elevated/80 dark:bg-dark-elevated/80 text-ink-tertiary shrink-0">
              .{ext}
            </span>
          ) : isArtboard ? (
            <span className="text-[10px] font-mono px-1 py-0.2 rounded bg-accent/10 text-accent dark:text-dark-accent shrink-0">
              artboard
            </span>
          ) : null}
        </div>

        {corkShowSynopsis && (
          <textarea
            value={doc.synopsis}
            onClick={(e) => {
              if (linkingSourceId) return;
              e.stopPropagation();
              if (shouldSuppressClick()) {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            readOnly={Boolean(linkingSourceId)}
            onChange={(e) => updateNode(doc.id, { synopsis: e.target.value })}
            placeholder={translate(lang, 'Краткое содержание...')}
            rows={compact ? 2 : 3}
            className="text-xs text-ink-secondary dark:text-dark-text-secondary bg-transparent border-none outline-none resize-none w-full cursor-grab focus:cursor-text"
          />
        )}

        {/* Compact Transitive Network + Cardinality Chips (clean, never bloats cards!) */}
        {net && (
          <div className="flex flex-wrap items-center gap-1" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              data-card-network-badge={net.index}
              onClick={() => {
                setInspectedLinksCardId(doc.id);
                setAddLinkTargetId('');
                setAddLinkCaption('');
                setAddLinkKind(activeLinkKind);
              }}
              title={`${translate(lang, 'Единая сеть связей')}: ${net.nodeIds.length} ${translate(lang, 'карточек')} — ${translate(lang, 'нажмите для управления')}`}
              className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold flex items-center gap-1 transition-opacity hover:opacity-85"
              style={{
                backgroundColor: hexToRgba(net.color, 0.16),
                color: net.color,
              }}
            >
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: net.color }} />
              <span>
                {translate(lang, 'Сеть')} #{net.index} · {net.nodeIds.length}
              </span>
            </button>

            {outgoingLinks.length > 0 && (() => {
              const primaryKind = getCardLinkMeta(outgoingLinks[0].kind);
              return (
                <button
                  type="button"
                  onClick={() => {
                    setInspectedLinksCardId(doc.id);
                    setAddLinkTargetId('');
                    setAddLinkCaption('');
                    setAddLinkKind(activeLinkKind);
                  }}
                  title={translate(lang, 'Исходящие связи — нажмите для управления')}
                  className="text-[10px] px-1.5 py-0.5 rounded-full font-mono font-medium flex items-center gap-0.5 transition-opacity hover:opacity-85"
                  style={{
                    backgroundColor: hexToRgba(primaryKind.color, 0.14),
                    color: primaryKind.color,
                  }}
                >
                  <span>{primaryKind.badge}</span>
                  <span>→ {outgoingLinks.length}</span>
                </button>
              );
            })()}

            {incomingLinks.length > 0 && (() => {
              const firstInc = incomingLinks[0];
              const incMeta = getCardLinkMeta(firstInc.kind);
              const parentDoc = docById.get(firstInc.sourceId);
              const parentName = parentDoc ? displayTitle(parentDoc, lang) : '';
              return (
                <button
                  type="button"
                  onClick={() => {
                    setInspectedLinksCardId(doc.id);
                    setAddLinkTargetId('');
                    setAddLinkCaption('');
                    setAddLinkKind(activeLinkKind);
                  }}
                  title={`${translate(lang, 'Входящие связи')}: ${incomingLinks.length}${parentName ? ` (${parentName})` : ''}`}
                  className="text-[10px] px-1.5 py-0.5 rounded-full bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/15 text-ink-secondary dark:text-dark-text-secondary max-w-[130px] truncate transition-colors"
                >
                  <span className="font-mono mr-1" style={{ color: incMeta.color }}>
                    {incMeta.badge}
                  </span>
                  ← {incomingLinks.length === 1 ? (parentName || `#${cardIndexById.get(firstInc.sourceId) ?? ''}`) : incomingLinks.length}
                </button>
              );
            })()}
          </div>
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
                {translate(lang, statusMeta[s].label)}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            <select
              value={doc.label}
              onChange={(e) => updateNode(doc.id, { label: e.target.value as Label })}
              title={translate(lang, 'Метка')}
              className="text-[11px] bg-transparent border-none outline-none cursor-pointer max-w-[110px]"
            >
              {allProjectLabels.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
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

  // Orthogonal gutter-channel SVG overlay (strictly in gutters BETWEEN cards — zero text overlap!)
  const renderSvgOverlay = () => {
    if (routedEdges.length === 0 || svgSize.w <= 0 || svgSize.h <= 0) return null;
    return (
      <svg
        width={svgSize.w}
        height={svgSize.h}
        data-corkboard-links-svg="true"
        className="absolute inset-0 pointer-events-none z-[4] overflow-visible"
        aria-hidden="true"
      >
        {routedEdges.map((edge) => {
          const meta = getCardLinkMeta(edge.link.kind);
          const isDirectHot =
            activeFocusId === edge.link.sourceId ||
            activeFocusId === edge.link.targetId;
          const strokeOpacity = isDirectHot ? 0.96 : linkLineMode === 'hover' ? 0.65 : 0.72;
          const strokeW = isDirectHot ? 2.4 : 1.75;

          // Outward unit vector from source card = (ux1, uy1);
          // Outward unit vector from target card = (-ux2, -uy2) (since ux2/uy2 enters the target card)
          const srcMarkerD = buildEndpointMarkerPath(edge.x1, edge.y1, edge.ux1, edge.uy1, meta.sourceMarker);
          const tgtMarkerD = buildEndpointMarkerPath(edge.x2, edge.y2, -edge.ux2, -edge.uy2, meta.targetMarker);
          const badgeText = edge.link.label?.trim()
            ? `${meta.badge} · ${edge.link.label.trim().slice(0, 14)}`
            : meta.badge;
          const pillW = Math.max(40, Math.round(badgeText.length * 6.2 + 14));

          return (
            <g key={edge.link.id}>
              {/* Subtle contrast halo so gutter rails stay crisp in both dark & light themes */}
              <path
                d={edge.pathD}
                fill="none"
                stroke="var(--bg-primary, #121214)"
                strokeWidth={strokeW + 2.4}
                strokeOpacity={0.55}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={edge.pathD}
                fill="none"
                stroke={edge.color}
                strokeWidth={strokeW}
                strokeOpacity={strokeOpacity}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={srcMarkerD}
                fill="none"
                stroke={edge.color}
                strokeWidth={strokeW}
                strokeOpacity={strokeOpacity}
                strokeLinecap="round"
              />
              <path
                d={tgtMarkerD}
                fill="none"
                stroke={edge.color}
                strokeWidth={strokeW}
                strokeOpacity={strokeOpacity}
                strokeLinecap="round"
              />
              {(isDirectHot || Boolean(edge.link.label?.trim())) && (
                <g
                  className="pointer-events-auto cursor-pointer"
                  onClick={() => {
                    setInspectedLinksCardId(edge.link.sourceId);
                    setAddLinkTargetId('');
                    setAddLinkCaption('');
                    setAddLinkKind(activeLinkKind);
                  }}
                >
                  <rect
                    x={edge.mx - pillW / 2}
                    y={edge.my - 9}
                    width={pillW}
                    height={18}
                    rx={9}
                    className="fill-paper dark:fill-dark-surface"
                    stroke={edge.color}
                    strokeOpacity={Math.min(1, strokeOpacity + 0.15)}
                    strokeWidth={1.1}
                  />
                  <text
                    x={edge.mx}
                    y={edge.my + 3}
                    textAnchor="middle"
                    fontSize={9.5}
                    fontWeight={700}
                    fill={edge.color}
                  >
                    {badgeText}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    );
  };

  const dropHint = getDropHintBadge();
  const linkingSourceDoc = linkingSourceId ? docById.get(linkingSourceId) ?? null : null;
  const inspectedDoc = inspectedLinksCardId ? docById.get(inspectedLinksCardId) ?? null : null;
  const inspectedOut = inspectedLinksCardId ? (linksIndex.outgoing.get(inspectedLinksCardId) ?? []) : [];
  const inspectedIn = inspectedLinksCardId ? (linksIndex.incoming.get(inspectedLinksCardId) ?? []) : [];

  return (
    <div
      data-tutorial="corkboard-view"
      className="h-full flex flex-col bg-paper dark:bg-dark-bg"
      onContextMenu={(e) => {
        contextMenuManager.openFromEvent(
          e,
          [
            { id: 'cb-new-scene', label: translate(lang, 'Новая сцена'), icon: Plus, onSelect: () => addScene() },
            {
              id: 'cb-open-flow',
              label: translate(lang, 'Схема связей'),
              icon: Network,
              checked: boardMode === 'flow',
              onSelect: () => setBoardMode('flow'),
            },
            {
              id: 'cb-cycle-lines',
              label: `${translate(lang, 'Линии связей')}: ${linkLineModeLabel}`,
              icon: GitFork,
              onSelect: cycleLinkLineMode,
            },
            { type: 'separator' },
            { id: 'cb-mode-grid', label: translate(lang, 'Сетка'), icon: LayoutGrid, checked: boardMode === 'grid', onSelect: () => setBoardMode('grid') },
            { id: 'cb-mode-kanban', label: translate(lang, 'Канбан'), icon: Columns, checked: boardMode === 'kanban', onSelect: () => setBoardMode('kanban') },
            { id: 'cb-mode-lanes', label: translate(lang, 'По главам'), icon: Rows, checked: boardMode === 'swimlanes', onSelect: () => setBoardMode('swimlanes') },
            { type: 'separator' },
            { id: 'cb-size-sm', label: `${translate(lang, 'Размер карточек')}: SM`, checked: corkCardSize === 'sm', onSelect: () => updateSettings({ corkCardSize: 'sm' }) },
            { id: 'cb-size-md', label: `${translate(lang, 'Размер карточек')}: MD`, checked: corkCardSize === 'md', onSelect: () => updateSettings({ corkCardSize: 'md' }) },
            { id: 'cb-size-lg', label: `${translate(lang, 'Размер карточек')}: LG`, checked: corkCardSize === 'lg', onSelect: () => updateSettings({ corkCardSize: 'lg' }) },
            { type: 'separator' },
            {
              id: 'cb-reset-filters',
              label: translate(lang, 'Сбросить фильтры'),
              onSelect: () => {
                setQuery('');
                setFilter('All');
                setLabelFilter('All');
                setLinkNetworkFocusId(null);
              },
            },
          ],
          { title: translate(lang, 'Карточки') },
        );
      }}
    >
      {/* Toolbar */}
      <div className="p-3 border-b border-border-light dark:border-dark-border flex items-center gap-2 flex-wrap bg-paper-surface/60 dark:bg-dark-surface/60">
        {/* View mode toggle (now includes 4th mode: Схема связей!) */}
        <div className="flex items-center rounded-lg border border-border-light dark:border-dark-border p-0.5 bg-paper dark:bg-dark-bg">
          {(
            [
              { id: 'grid' as const, label: 'Сетка', icon: LayoutGrid },
              { id: 'kanban' as const, label: 'Канбан', icon: Columns },
              { id: 'swimlanes' as const, label: 'По главам', icon: Rows },
              { id: 'flow' as const, label: 'Схема связей', icon: Network },
            ]
          ).map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                data-corkboard-mode={m.id}
                onClick={() => {
                  setBoardMode(m.id);
                  if (m.id === 'flow') setLinkingSourceId(null);
                }}
                className={`px-2 py-1 rounded-md text-xs flex items-center gap-1 transition-colors ${
                  boardMode === m.id
                    ? 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-medium'
                    : 'text-ink-secondary hover:text-ink dark:hover:text-dark-text'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{translate(lang, m.label)}</span>
                {m.id === 'flow' && linksIndex.validLinks.length > 0 && (
                  <span
                    className={`px-1 rounded-full text-[10px] tabular-nums ${
                      boardMode === 'flow'
                        ? 'bg-white/20 text-white'
                        : 'bg-accent/15 text-accent dark:text-dark-accent'
                    }`}
                  >
                    {linksIndex.validLinks.length}
                  </span>
                )}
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
            className="input text-xs pl-7 py-1 w-36"
          />
        </div>

        {/* Status filters */}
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
                <span className="hidden xl:inline">{translate(lang, statusMeta[s].label)}</span>
              </button>
            ))}
          </div>
        )}

        {/* Label filter + Custom Label Creator */}
        <div className="flex items-center gap-1.5">
          <select
            value={labelFilter}
            onChange={(e) => setLabelFilter(e.target.value as Label | 'All')}
            className="input text-xs py-1 w-auto"
            title={translate(lang, 'Фильтр по метке')}
          >
            <option value="All">{translate(lang, 'Все метки')}</option>
            {allProjectLabels.filter((l) => l.id !== 'none').map((l) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </select>
          <CustomLabelManager onCreated={(created) => setLabelFilter(created.id)} />
        </div>

        {/* Card Links Controls (for Grid / Kanban / Swimlanes) */}
        {boardMode !== 'flow' && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-link-line-mode-btn={linkLineMode}
              onClick={cycleLinkLineMode}
              title={translate(lang, 'Режим отображения линий связей: при наведении, все линии или скрыты')}
              className={`px-2 py-1 rounded-md text-xs flex items-center gap-1 border transition-colors ${
                linkLineMode !== 'off'
                  ? 'border-accent/40 bg-accent/10 text-accent dark:text-dark-accent font-medium'
                  : 'border-border-light dark:border-dark-border text-ink-secondary hover:bg-paper-elevated dark:hover:bg-dark-elevated'
              }`}
            >
              <GitFork className="w-3.5 h-3.5" />
              <span>{linkLineModeLabel}</span>
              {linksIndex.validLinks.length > 0 && (
                <span className="px-1 rounded-full bg-accent/20 text-[10px] tabular-nums">
                  {linksIndex.validLinks.length}
                </span>
              )}
            </button>

            {allDocs.length >= 2 && (
              <button
                type="button"
                onClick={() => {
                  if (linkingSourceId) {
                    setLinkingSourceId(null);
                  } else {
                    setLinkingSourceId(docs[0]?.id ?? allDocs[0]?.id ?? null);
                  }
                }}
                title={translate(lang, 'Связать карточки между собой (1:N, 1:1, N:1, N:M)')}
                className={`px-2 py-1 rounded-md text-xs flex items-center gap-1 border transition-colors ${
                  linkingSourceId
                    ? 'border-accent bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-medium'
                    : 'border-border-light dark:border-dark-border text-ink-secondary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{linkingSourceId ? translate(lang, 'Готово') : translate(lang, 'Связать')}</span>
              </button>
            )}
          </div>
        )}

        {/* Active Transitive Network Filter Pill */}
        {focusedNetwork && (
          <button
            type="button"
            onClick={() => setLinkNetworkFocusId(null)}
            className="px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 border"
            style={{
              borderColor: hexToRgba(focusedNetwork.color, 0.5),
              backgroundColor: hexToRgba(focusedNetwork.color, 0.14),
              color: focusedNetwork.color,
            }}
          >
            <Filter className="w-3 h-3" />
            <span>
              {translate(lang, 'Сеть')} #{focusedNetwork.index} · {focusedNetwork.nodeIds.length}
            </span>
            <X className="w-3 h-3" />
          </button>
        )}

        <div className="flex-1" />

        {/* Card size & synopsis toggle */}
        {boardMode !== 'kanban' && boardMode !== 'flow' && (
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

      {/* Live Multi-Type Linking Mode Banner */}
      {linkingSourceDoc && boardMode !== 'flow' && (
        <div className="px-3.5 py-2 border-b border-accent/30 bg-accent/10 flex items-center gap-2.5 flex-wrap text-xs">
          <GitFork className="w-4 h-4 text-accent dark:text-dark-accent shrink-0" />
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-accent dark:text-dark-accent">
              {translate(lang, 'Режим связей')}:
            </span>
            <span>
              {translate(lang, 'От')}:{' '}
              <b data-i18n-ignore>«{displayTitle(linkingSourceDoc, lang) || translate(lang, 'Без названия')}»</b>
            </span>
          </div>

          {/* Cardinality Pills */}
          <div className="flex items-center rounded-lg border border-border-light dark:border-dark-border p-0.5 bg-paper dark:bg-dark-bg">
            {CARD_LINK_KINDS.map((k) => {
              const selected = activeLinkKind === k.id;
              return (
                <button
                  key={k.id}
                  type="button"
                  data-banner-kind={k.id}
                  onClick={() => setActiveLinkKind(k.id)}
                  title={`${translate(lang, k.labelRu)} — ${translate(lang, k.shortDescRu)}`}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold flex items-center gap-1 transition-all ${
                    selected ? 'text-white shadow-sm' : 'text-ink-secondary hover:text-ink dark:hover:text-dark-text'
                  }`}
                  style={selected ? { backgroundColor: k.color } : undefined}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: selected ? '#fff' : k.color }}
                  />
                  <span>{k.badge}</span>
                </button>
              );
            })}
          </div>

          <span className="text-ink-secondary dark:text-dark-text-secondary hidden lg:inline">
            — {translate(lang, 'нажимайте на карточки, чтобы связать или снять связь')}
          </span>

          <input
            value={linkingCaption}
            onChange={(e) => setLinkingCaption(e.target.value)}
            placeholder={translate(lang, 'Подпись связи (необязательно)...')}
            className="input text-xs py-1 w-44 ml-auto"
          />
          <button
            type="button"
            data-link-mode-done="true"
            onClick={() => setLinkingSourceId(null)}
            className="px-2.5 py-1 rounded-md bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-medium flex items-center gap-1"
          >
            <Check className="w-3.5 h-3.5" /> {translate(lang, 'Готово')}
          </button>
        </div>
      )}

      {/* Main Content */}
      {boardMode === 'flow' ? (
        <CardLinksFlowView
          projectId={currentProject.id}
          lang={lang}
          docs={docs}
          allDocs={allDocs}
          docById={docById}
          linksIndex={linksIndex}
          customLabels={customLabels}
          corkShowSynopsis={corkShowSynopsis}
          corkShowStatus={corkShowStatus}
          activeKind={activeLinkKind}
          onActiveKindChange={setActiveLinkKind}
          onAddLink={addCardLink}
          onUpdateLink={updateCardLink}
          onRemoveLink={removeCardLink}
          onOpenDoc={openInEditor}
          onInspectCardLinks={(docId) => {
            setInspectedLinksCardId(docId);
            setAddLinkTargetId('');
            setAddLinkCaption('');
            setAddLinkKind(activeLinkKind);
          }}
        />
      ) : boardMode === 'kanban' ? (
        <div ref={scrollContainerRef} className="flex-1 overflow-x-auto overflow-y-hidden p-4">
          <div ref={boardCanvasRef} className={`relative flex min-h-full w-max min-w-full ${hasGutterBreathing ? 'gap-6 pt-5' : 'gap-3'}`}>
            {renderSvgOverlay()}
            {statuses.map((st) => {
              const zoneId = `kanban:${st}`;
              const colDocs = docs.filter((d) => d.status === st);
              const colWords = colDocs.reduce((acc, d) => acc + nodeOwnWordCount(d), 0);
              const isZoneHover = activeDrag?.targetZoneId === zoneId && activeDrag.sourceZoneId !== zoneId;
              return (
                <div
                  key={st}
                  data-drag-zone={zoneId}
                  data-drag-axis="vertical"
                  className={`w-72 shrink-0 flex flex-col rounded-xl border bg-paper-surface/70 dark:bg-dark-surface/70 transition-colors ${
                    isZoneHover
                      ? 'border-accent dark:border-dark-accent ring-2 ring-accent/25 bg-accent/[0.04]'
                      : 'border-border-light dark:border-dark-border'
                  }`}
                >
                  <div className="px-3 py-2.5 border-b border-border-light dark:border-dark-border flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-2.5 h-2.5 rounded-full ${statusMeta[st].color}`} />
                      <span className="text-xs font-semibold truncate">{translate(lang, statusMeta[st].label)}</span>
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
                  <div
                    className="flex-1 overflow-y-auto custom-scrollbar p-2.5 space-y-3"
                    onScroll={recomputeSvgEdges}
                  >
                    {colDocs.slice(0, Math.max(20, Math.floor(visibleLimit * 0.4))).map((doc, idx) => renderCard(doc, idx, zoneId, true))}
                    {colDocs.length > Math.max(20, Math.floor(visibleLimit * 0.4)) && (
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((v) => v + 60)}
                        className="w-full py-1.5 rounded-lg text-[11px] bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/15 text-ink-secondary hover:text-accent transition-colors"
                      >
                        {translate(lang, 'Показать ещё')} ({colDocs.length - Math.max(20, Math.floor(visibleLimit * 0.4))})
                      </button>
                    )}
                    {colDocs.length === 0 && (
                      <div className={`text-center py-8 text-xs rounded-lg border border-dashed transition-colors ${
                        isZoneHover
                          ? 'border-accent text-accent dark:border-dark-accent dark:text-dark-accent bg-accent/5'
                          : 'border-transparent text-ink-tertiary'
                      }`}>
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
        </div>
      ) : boardMode === 'swimlanes' ? (
        <div ref={scrollContainerRef} className="flex-1 overflow-auto custom-scrollbar p-4">
          <div ref={boardCanvasRef} className={`relative space-y-6 ${hasGutterBreathing ? 'pt-4' : ''}`}>
            {renderSvgOverlay()}
            {swimlanes.map((lane) => {
              const zoneId = `lane:${lane.id}`;
              const isZoneHover = activeDrag?.targetZoneId === zoneId && activeDrag.sourceZoneId !== zoneId;
              return (
                <div
                  key={lane.id}
                  data-drag-zone={zoneId}
                  data-drag-axis="horizontal"
                  className={`space-y-2.5 rounded-xl p-2 -mx-2 transition-colors ${
                    isZoneHover ? 'bg-accent/[0.04] ring-1 ring-accent/35' : ''
                  }`}
                >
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
                    <div className={`text-xs py-3 px-3 rounded-lg border border-dashed transition-colors ${
                      isZoneHover
                        ? 'border-accent text-accent dark:border-dark-accent dark:text-dark-accent bg-accent/5'
                        : 'border-border-light/50 dark:border-dark-border/50 text-ink-tertiary'
                    }`}>
                      {isZoneHover ? translate(lang, 'Перетащите карточку сюда') : translate(lang, 'В этой главе пока нет сцен.')}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className={`grid ${hasGutterBreathing ? 'gap-6 pt-3' : 'gap-4'}`} style={gridStyle}>
                        {lane.docs.slice(0, visibleLimit).map((doc, idx) => renderCard(doc, idx, zoneId))}
                      </div>
                      {lane.docs.length > visibleLimit && (
                        <button
                          type="button"
                          onClick={() => setVisibleLimit((v) => v + 60)}
                          className="btn btn-secondary text-xs"
                        >
                          {translate(lang, 'Показать ещё')} ({lane.docs.length - visibleLimit})
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div
          ref={scrollContainerRef}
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
            <div ref={boardCanvasRef} className={`relative ${hasGutterBreathing ? 'pt-7 px-3 pb-4' : ''}`}>
              {renderSvgOverlay()}
              <div
                data-drag-zone="grid"
                data-drag-axis="horizontal"
                className={`grid ${hasGutterBreathing ? 'gap-7' : 'gap-4'}`}
                style={gridStyle}
              >
                {docs.slice(0, visibleLimit).map((doc, idx) => renderCard(doc, idx, 'grid'))}
              </div>
              {visibleLimit < docs.length && (
                <div className="text-center mt-4">
                  <button onClick={() => setVisibleLimit((v) => v + 90)} className="btn btn-secondary text-xs">
                    {translate(lang, 'Показать ещё')} ({docs.length - visibleLimit})
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Upgraded Card Links & Transitive Network Manager Modal */}
      {inspectedDoc && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setInspectedLinksCardId(null);
          }}
        >
          <div className="w-full max-w-xl max-h-[85vh] flex flex-col rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-border-light dark:border-dark-border flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <GitFork className="w-4 h-4 text-accent dark:text-dark-accent shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold truncate">
                      {translate(lang, 'Связи и сеть карточки')}
                    </h3>
                    {inspectedNetwork && (
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold shrink-0"
                        style={{
                          backgroundColor: hexToRgba(inspectedNetwork.color, 0.16),
                          color: inspectedNetwork.color,
                        }}
                      >
                        {translate(lang, 'Сеть')} #{inspectedNetwork.index} · {inspectedNetwork.nodeIds.length}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-ink-tertiary truncate" data-i18n-ignore>
                    {displayTitle(inspectedDoc, lang) || translate(lang, 'Без названия')}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {inspectedNetwork && (
                  <button
                    type="button"
                    onClick={() => {
                      setLinkNetworkFocusId((cur) =>
                        cur === inspectedNetwork.id ? null : inspectedNetwork.id,
                      );
                      setInspectedLinksCardId(null);
                    }}
                    className="text-[11px] px-2 py-1 rounded border border-border-light dark:border-dark-border hover:border-accent text-ink-secondary hover:text-accent transition-colors"
                  >
                    {linkNetworkFocusId === inspectedNetwork.id
                      ? translate(lang, 'Показать все карточки')
                      : `${translate(lang, 'Показать всю сеть')} (${inspectedNetwork.nodeIds.length})`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setInspectedLinksCardId(null);
                    setBoardMode('flow');
                  }}
                  className="text-[11px] px-2 py-1 rounded bg-accent/15 text-accent dark:text-dark-accent hover:bg-accent/25 font-medium flex items-center gap-1"
                >
                  <Network className="w-3 h-3" />
                  <span>{translate(lang, 'Схема связей')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectedLinksCardId(null)}
                  className="p-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-tertiary"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4">
              {/* Add new link with full cardinality selector */}
              <div className="p-3 rounded-lg bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-xs font-medium">
                    {translate(lang, 'Добавить связь с карточкой')}
                  </div>
                  <div className="flex items-center rounded-md border border-border-light dark:border-dark-border p-0.5 bg-paper-surface dark:bg-dark-surface">
                    {CARD_LINK_KINDS.map((k) => {
                      const sel = addLinkKind === k.id;
                      return (
                        <button
                          key={k.id}
                          type="button"
                          onClick={() => setAddLinkKind(k.id)}
                          title={`${translate(lang, k.labelRu)} — ${translate(lang, k.shortDescRu)}`}
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold transition-all ${
                            sel ? 'text-white shadow-sm' : 'text-ink-secondary hover:text-ink dark:hover:text-dark-text'
                          }`}
                          style={sel ? { backgroundColor: k.color } : undefined}
                        >
                          {k.badge}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="text-[11px] text-ink-tertiary">
                  {translate(lang, getCardLinkMeta(addLinkKind).labelRu)} — {translate(lang, getCardLinkMeta(addLinkKind).shortDescRu)}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={addLinkTargetId}
                    onChange={(e) => setAddLinkTargetId(e.target.value)}
                    className="input text-xs py-1 flex-1 min-w-[160px]"
                  >
                    <option value="">{translate(lang, 'Выберите карточку...')}</option>
                    {allDocs
                      .filter(
                        (d) =>
                          d.id !== inspectedDoc.id &&
                          !inspectedOut.some((l) => l.targetId === d.id),
                      )
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {displayTitle(d, lang) || translate(lang, 'Без названия')}
                        </option>
                      ))}
                  </select>
                  <input
                    value={addLinkCaption}
                    onChange={(e) => setAddLinkCaption(e.target.value)}
                    placeholder={translate(lang, 'Подпись (опц.)')}
                    className="input text-xs py-1 w-32"
                  />
                  <button
                    type="button"
                    disabled={!addLinkTargetId}
                    onClick={() => {
                      if (!addLinkTargetId) return;
                      addCardLink(inspectedDoc.id, addLinkTargetId, addLinkCaption, addLinkKind);
                      setAddLinkTargetId('');
                      setAddLinkCaption('');
                    }}
                    className="px-2.5 py-1 rounded-md text-xs font-medium bg-accent text-white dark:bg-dark-accent dark:text-dark-bg disabled:opacity-40"
                  >
                    {translate(lang, 'Связать')}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const sid = inspectedDoc.id;
                    setActiveLinkKind(addLinkKind);
                    setInspectedLinksCardId(null);
                    if (boardMode === 'flow') setBoardMode('grid');
                    setLinkingSourceId(sid);
                  }}
                  className="text-[11px] text-accent dark:text-dark-accent hover:underline flex items-center gap-1"
                >
                  <GitFork className="w-3 h-3" />
                  <span>{translate(lang, 'Или выбрать несколько карточек кликом на доске...')}</span>
                </button>
              </div>

              {/* Direct Outgoing Links */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-ink-secondary dark:text-dark-text-secondary">
                  {translate(lang, 'Прямые исходящие связи')} ({inspectedOut.length})
                </div>
                {inspectedOut.length === 0 ? (
                  <div className="text-xs text-ink-tertiary py-1.5">
                    {translate(lang, 'Пока нет связанных дочерних карточек.')}
                  </div>
                ) : (
                  inspectedOut.map((lnk) => {
                    const targetDoc = docById.get(lnk.targetId);
                    const meta = getCardLinkMeta(lnk.kind);
                    return (
                      <div
                        key={lnk.id}
                        className="flex items-center gap-1.5 p-2 rounded-lg bg-paper dark:bg-dark-bg border border-border-light/70 dark:border-dark-border/70 text-xs"
                      >
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: meta.color }} />
                        <select
                          value={lnk.kind ?? 'oneToMany'}
                          onChange={(e) => updateCardLink(lnk.id, { kind: e.target.value as CardLinkKind })}
                          className="input text-[10px] font-mono font-semibold py-0.5 px-1 w-auto"
                          style={{ color: meta.color }}
                          title={translate(lang, 'Тип связи')}
                        >
                          {CARD_LINK_KINDS.map((k) => (
                            <option key={k.id} value={k.id}>{k.badge}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            if (targetDoc) {
                              setInspectedLinksCardId(null);
                              openInEditor(targetDoc);
                            }
                          }}
                          className="font-medium hover:text-accent dark:hover:text-dark-accent truncate flex-1 text-left"
                          data-i18n-ignore
                        >
                          {targetDoc ? displayTitle(targetDoc, lang) : lnk.targetId}
                        </button>
                        <input
                          value={lnk.label ?? ''}
                          onChange={(e) => updateCardLink(lnk.id, { label: e.target.value })}
                          placeholder={translate(lang, 'Подпись...')}
                          className="input text-[11px] py-0.5 px-1.5 w-24"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateCardLink(lnk.id, { sourceId: lnk.targetId, targetId: lnk.sourceId })
                          }
                          title={translate(lang, 'Поменять направление связи')}
                          className="p-1 rounded text-ink-tertiary hover:text-accent hover:bg-accent/10"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeCardLink(lnk.id)}
                          title={translate(lang, 'Удалить связь')}
                          className="p-1 rounded text-ink-tertiary hover:text-red-500 hover:bg-red-500/10"
                        >
                          <Unlink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Direct Incoming Links */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-ink-secondary dark:text-dark-text-secondary">
                  {translate(lang, 'Прямые входящие связи')} ({inspectedIn.length})
                </div>
                {inspectedIn.length === 0 ? (
                  <div className="text-xs text-ink-tertiary py-1.5">
                    {translate(lang, 'Ни одна карточка пока не ссылается на эту.')}
                  </div>
                ) : (
                  inspectedIn.map((lnk) => {
                    const srcDoc = docById.get(lnk.sourceId);
                    const meta = getCardLinkMeta(lnk.kind);
                    return (
                      <div
                        key={lnk.id}
                        className="flex items-center gap-1.5 p-2 rounded-lg bg-paper dark:bg-dark-bg border border-border-light/70 dark:border-dark-border/70 text-xs"
                      >
                        <select
                          value={lnk.kind ?? 'oneToMany'}
                          onChange={(e) => updateCardLink(lnk.id, { kind: e.target.value as CardLinkKind })}
                          className="input text-[10px] font-mono font-semibold py-0.5 px-1 w-auto"
                          style={{ color: meta.color }}
                          title={translate(lang, 'Тип связи')}
                        >
                          {CARD_LINK_KINDS.map((k) => (
                            <option key={k.id} value={k.id}>{k.badge}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            if (srcDoc) {
                              setInspectedLinksCardId(null);
                              openInEditor(srcDoc);
                            }
                          }}
                          className="font-medium hover:text-accent dark:hover:text-dark-accent truncate flex-1 text-left"
                          data-i18n-ignore
                        >
                          {srcDoc ? displayTitle(srcDoc, lang) : lnk.sourceId}
                        </button>
                        <input
                          value={lnk.label ?? ''}
                          onChange={(e) => updateCardLink(lnk.id, { label: e.target.value })}
                          placeholder={translate(lang, 'Подпись...')}
                          className="input text-[11px] py-0.5 px-1.5 w-24"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateCardLink(lnk.id, { sourceId: lnk.targetId, targetId: lnk.sourceId })
                          }
                          title={translate(lang, 'Поменять направление связи')}
                          className="p-1 rounded text-ink-tertiary hover:text-accent hover:bg-accent/10"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeCardLink(lnk.id)}
                          title={translate(lang, 'Удалить связь')}
                          className="p-1 rounded text-ink-tertiary hover:text-red-500 hover:bg-red-500/10"
                        >
                          <Unlink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Full Transitive Connected Chain (e.g. ALL 7 cards in a 1+5+1 network!) */}
              {inspectedNetwork && inspectedHops && inspectedNetwork.nodeIds.length >= 2 && (
                <div className="space-y-1.5 pt-2 border-t border-border-light/60 dark:border-dark-border/60">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: inspectedNetwork.color }}
                      />
                      <span>
                        {translate(lang, 'Вся связанная сеть')} ({translate(lang, 'Сеть')} #{inspectedNetwork.index} · {inspectedNetwork.nodeIds.length} {translate(lang, 'карточек')})
                      </span>
                    </div>
                  </div>
                  <div className="text-[11px] text-ink-tertiary">
                    {translate(lang, 'Все карточки, объединённые прямой или сквозной цепочкой связей в единую сеть.')}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                    {[...inspectedNetwork.nodeIds]
                      .sort((a, b) => (inspectedHops.get(a) ?? 99) - (inspectedHops.get(b) ?? 99))
                      .map((nid) => {
                        const memberDoc = docById.get(nid);
                        if (!memberDoc) return null;
                        const hop = inspectedHops.get(nid) ?? 0;
                        return (
                          <button
                            key={nid}
                            type="button"
                            onClick={() => setInspectedLinksCardId(nid)}
                            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs text-left transition-colors ${
                              nid === inspectedDoc.id
                                ? 'border-accent/50 bg-accent/10 font-semibold'
                                : 'border-border-light/70 dark:border-dark-border/70 bg-paper dark:bg-dark-bg hover:border-accent/50'
                            }`}
                          >
                            <span className="truncate" data-i18n-ignore>
                              {displayTitle(memberDoc, lang) || translate(lang, 'Без названия')}
                            </span>
                            <span
                              className="text-[10px] px-1.5 py-0.2 rounded-full shrink-0 font-medium"
                              style={{
                                backgroundColor: hexToRgba(inspectedNetwork.color, hop === 0 ? 0.25 : 0.12),
                                color: inspectedNetwork.color,
                              }}
                            >
                              {hop === 0
                                ? translate(lang, 'Текущая')
                                : hop === 1
                                  ? translate(lang, '1 шаг')
                                  : `${hop} ${translate(lang, 'шага')}`}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Floating tactile drag preview under cursor */}
      {activeDrag && (() => {
        const dragHex = getLabelColorHex(activeDrag.meta.label, customLabels);
        const dragCustom = activeDrag.meta.label !== 'none' && !isBuiltinLabel(activeDrag.meta.label) && dragHex !== null;
        return (
          <div
            aria-hidden="true"
            className="fixed top-0 left-0 z-[10080] pointer-events-none"
            style={{
              width: Math.min(activeDrag.cardWidth, 360),
              transform: `translate3d(${Math.round(activeDrag.x - activeDrag.grabOffsetX)}px, ${Math.round(activeDrag.y - activeDrag.grabOffsetY)}px, 0) scale(1.02)`,
              willChange: 'transform',
            }}
          >
            {dropHint && (
              <div className="absolute -top-3 right-2 z-10 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg shadow-lg whitespace-nowrap">
                {dropHint}
              </div>
            )}
            <div
              className={`card flex flex-col gap-1.5 border-t-4 border-accent/70 dark:border-dark-accent/70 ring-2 ring-accent/45 dark:ring-dark-accent/45 shadow-2xl opacity-95 bg-paper dark:bg-dark-surface ${
                dragCustom ? '' : (LABEL_TOP_BORDER[activeDrag.meta.label] ?? LABEL_TOP_BORDER.none)
              }`}
              style={dragCustom && dragHex ? { borderTopColor: dragHex } : undefined}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[10px] font-mono text-ink-tertiary">#{activeDrag.meta.index}</span>
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${dragCustom ? '' : (labelColor[activeDrag.meta.label] ?? labelColor.none)}`}
                  style={dragCustom && dragHex ? { backgroundColor: dragHex } : undefined}
                />
                {corkShowStatus && (
                  <span className="text-[10px] uppercase tracking-wide text-ink-tertiary dark:text-dark-text-tertiary truncate">
                    {translate(lang, statusMeta[activeDrag.meta.status]?.label ?? activeDrag.meta.status)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 min-w-0">
                <span className="font-semibold text-sm leading-snug truncate flex-1">{activeDrag.meta.title}</span>
                {activeDrag.meta.ext && (
                  <span className="text-[10px] font-mono px-1 rounded bg-paper-elevated/80 dark:bg-dark-elevated/80 text-ink-tertiary shrink-0">
                    .{activeDrag.meta.ext}
                  </span>
                )}
              </div>
              {corkShowSynopsis && activeDrag.meta.synopsis.trim() && (
                <div className="text-xs text-ink-secondary dark:text-dark-text-secondary line-clamp-2">
                  {activeDrag.meta.synopsis}
                </div>
              )}
              <div className="flex items-center justify-between pt-1 border-t border-border-light/50 dark:border-dark-border/50 text-[11px] text-ink-tertiary">
                <span>{translate(lang, statusMeta[activeDrag.meta.status]?.label ?? activeDrag.meta.status)}</span>
                <span className="tabular-nums">{activeDrag.meta.words} {translate(lang, 'слов')}</span>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
