import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  GitFork,
  KeyRound,
  Link2,
  Maximize2,
  Move,
  RotateCcw,
  Table as TableIcon,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { t, type Language } from '../../i18n';

export interface ErColumnInfo {
  cid: number;
  name: string;
  colType: string;
  notNull: boolean;
  defaultValue: string | null;
  pk: boolean;
}

export interface ErIndexInfo {
  name: string;
  unique: boolean;
  columns: string[];
}

export interface ErForeignKeyInfo {
  id: number;
  seq: number;
  table: string; // referenced parent (1) table
  from: string;  // local child (N) column
  to: string;    // referenced parent (1) column
  onUpdate: string;
  onDelete: string;
}

export interface ErTableSchema {
  name: string;
  kind: string;
  rowCount: number;
  sql: string;
  columns: ErColumnInfo[];
  indexes: ErIndexInfo[];
  foreignKeys?: ErForeignKeyInfo[];
}

export interface AddForeignKeyPayload {
  table: string;
  fromColumn: string;
  refTable: string;
  refColumn: string;
  onDelete: string;
  onUpdate: string;
  createColumn: boolean;
  columnType?: string;
  uniqueFk: boolean;
}

export interface DropForeignKeyPayload {
  table: string;
  fromColumn: string;
  refTable: string;
  refColumn: string;
}

interface ErDiagramStudioProps {
  projectId: string;
  activeDb: string;
  lang: Language;
  tables: ErTableSchema[];
  selectedTable: string;
  onSelectTable: (table: string) => void;
  onOpenTableData: (table: string) => void;
  onAddForeignKey: (payload: AddForeignKeyPayload) => Promise<void>;
  onDropForeignKey: (payload: DropForeignKeyPayload) => Promise<void>;
}

interface TablePos {
  x: number;
  y: number;
}

interface ResolvedRelation {
  key: string;
  childTable: string;
  childCol: string;
  parentTable: string;
  parentCol: string;
  onDelete: string;
  onUpdate: string;
  isOneToOne: boolean;
  isRealFk: boolean;
}

const CARD_W = 248;
const HEADER_H = 34;
const ROW_H = 22;
const PAD_BOTTOM = 10;
const FK_ACTIONS = ['SET NULL', 'CASCADE', 'RESTRICT', 'NO ACTION'] as const;

function cardHeight(tb: ErTableSchema): number {
  return HEADER_H + Math.max(1, tb.columns.length) * ROW_H + PAD_BOTTOM;
}

function defaultGridLayout(tables: ErTableSchema[]): Record<string, TablePos> {
  const colsPerRow = Math.max(2, Math.min(4, Math.ceil(Math.sqrt(tables.length || 1))));
  const gapX = 156;
  const gapY = 68;
  const rowHeights: number[] = [];
  tables.forEach((tb, idx) => {
    const r = Math.floor(idx / colsPerRow);
    rowHeights[r] = Math.max(rowHeights[r] ?? 0, cardHeight(tb));
  });
  const out: Record<string, TablePos> = {};
  tables.forEach((tb, idx) => {
    const r = Math.floor(idx / colsPerRow);
    const c = idx % colsPerRow;
    let y = 32;
    for (let k = 0; k < r; k++) y += rowHeights[k] + gapY;
    out[tb.name] = { x: 32 + c * (CARD_W + gapX), y };
  });
  return out;
}

function suggestFkColName(parentTable: string, existingChildCols: ErColumnInfo[]): string {
  const clean = parentTable.replace(/[^\p{L}\p{N}_]/gu, '_').toLowerCase() || 'ref';
  const base = `${clean}_id`;
  const taken = new Set(existingChildCols.map((c) => c.name.toLowerCase()));
  if (!taken.has(base)) return base;
  for (let i = 2; i < 50; i++) {
    const cand = `${clean}_${i}_id`;
    if (!taken.has(cand)) return cand;
  }
  return `${clean}_ref_id`;
}

function defaultPkColumn(tb: ErTableSchema | undefined): string {
  if (!tb || tb.columns.length === 0) return 'id';
  return tb.columns.find((c) => c.pk)?.name ?? tb.columns[0].name;
}

export function ErDiagramStudio({
  projectId,
  activeDb,
  lang,
  tables,
  selectedTable,
  onSelectTable,
  onOpenTableData,
  onAddForeignKey,
  onDropForeignKey,
}: ErDiagramStudioProps) {
  const realTables = useMemo(() => tables.filter((tb) => tb.kind === 'table'), [tables]);
  const storageKey = `ketharune.er.positions.v1.${projectId}.${activeDb}`;

  const [positions, setPositions] = useState<Record<string, TablePos>>({});
  const [draggingTable, setDraggingTable] = useState<{
    name: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [connecting, setConnecting] = useState<{
    sourceTable: string;
    sourceCol: string;
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    hoverTable: string | null;
    hoverCol: string | null;
  } | null>(null);

  // Create Relation Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [parentTable, setParentTable] = useState('');
  const [parentCol, setParentCol] = useState('');
  const [childTable, setChildTable] = useState('');
  const [colMode, setColMode] = useState<'create' | 'existing'>('create');
  const [childCol, setChildCol] = useState('');
  const [cardinality, setCardinality] = useState<'1:N' | '1:1'>('1:N');
  const [onDelete, setOnDelete] = useState<string>('SET NULL');
  const [onUpdate, setOnUpdate] = useState<string>('CASCADE');
  const [modalBusy, setModalBusy] = useState(false);
  const [modalErr, setModalErr] = useState<string | null>(null);

  // Selected relation for inspection / deletion
  const [selectedRelKey, setSelectedRelKey] = useState<string | null>(null);
  const [dropBusy, setDropBusy] = useState(false);
  const [erZoom, setErZoom] = useState<number>(1);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const scrollWrapRef = useRef<HTMLDivElement | null>(null);
  const prevStorageKeyRef = useRef<string>(storageKey);

  // Hydrate / merge positions cleanly whenever table list or active DB changes
  useEffect(() => {
    const dbSwitched = prevStorageKeyRef.current !== storageKey;
    prevStorageKeyRef.current = storageKey;
    if (dbSwitched) {
      setSelectedRelKey(null);
    }
    const defaults = defaultGridLayout(tables);
    let saved: Record<string, TablePos> = {};
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') saved = parsed;
      }
    } catch {
      // ignore
    }
    setPositions((prev) => {
      const next: Record<string, TablePos> = {};
      for (const tb of tables) {
        const cur = (dbSwitched ? undefined : prev[tb.name]) ?? saved[tb.name] ?? defaults[tb.name];
        next[tb.name] = {
          x: Number.isFinite(cur?.x) ? Math.max(12, cur.x) : defaults[tb.name].x,
          y: Number.isFinite(cur?.y) ? Math.max(12, cur.y) : defaults[tb.name].y,
        };
      }
      return next;
    });
  }, [tables, storageKey]);

  const persistPositions = useCallback(
    (next: Record<string, TablePos>) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
    },
    [storageKey],
  );

  // Resolve real SQLite foreign keys (with cardinality 1:N vs 1:1 from unique indexes)
  const relations = useMemo<ResolvedRelation[]>(() => {
    const byLower = new Map(tables.map((tb) => [tb.name.toLowerCase(), tb]));
    const list: ResolvedRelation[] = [];
    const seen = new Set<string>();

    for (const tb of tables) {
      const fks = tb.foreignKeys ?? [];
      for (const fk of fks) {
        const targetTb = byLower.get(fk.table.toLowerCase());
        if (!targetTb) continue;
        const key = `${tb.name}.${fk.from}->${targetTb.name}.${fk.to}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const isUniqueFk =
          (tb.columns.filter((c) => c.pk).length === 1 &&
            tb.columns.some((c) => c.pk && c.name.toLowerCase() === fk.from.toLowerCase())) ||
          tb.indexes.some(
            (ix) => ix.unique && ix.columns.length === 1 && ix.columns[0].toLowerCase() === fk.from.toLowerCase(),
          );
        list.push({
          key,
          childTable: tb.name,
          childCol: fk.from,
          parentTable: targetTb.name,
          parentCol: fk.to || defaultPkColumn(targetTb),
          onDelete: fk.onDelete || 'NO ACTION',
          onUpdate: fk.onUpdate || 'NO ACTION',
          isOneToOne: isUniqueFk,
          isRealFk: true,
        });
      }
    }
    return list;
  }, [tables]);

  const fkColSetByTable = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const r of relations) {
      const s = map.get(r.childTable) ?? new Set<string>();
      s.add(r.childCol.toLowerCase());
      map.set(r.childTable, s);
    }
    return map;
  }, [relations]);

  const openCreateModal = useCallback(
    (prefillParent?: string, prefillParentCol?: string, prefillChild?: string, prefillChildCol?: string) => {
      if (realTables.length === 0) return;
      const pName = prefillParent && realTables.some((tb) => tb.name === prefillParent)
        ? prefillParent
        : (selectedTable && realTables.some((tb) => tb.name === selectedTable) ? selectedTable : realTables[0].name);
      const pTb = realTables.find((tb) => tb.name === pName) ?? realTables[0];
      const pCol = prefillParentCol && pTb.columns.some((c) => c.name === prefillParentCol)
        ? prefillParentCol
        : defaultPkColumn(pTb);

      const cTb =
        (prefillChild && realTables.find((tb) => tb.name === prefillChild)) ||
        realTables.find((tb) => tb.name !== pTb.name) ||
        pTb;

      setParentTable(pTb.name);
      setParentCol(pCol);
      setChildTable(cTb.name);
      if (prefillChildCol && cTb.columns.some((c) => c.name === prefillChildCol) && !(cTb.name === pTb.name && prefillChildCol === pCol)) {
        setColMode('existing');
        setChildCol(prefillChildCol);
      } else {
        setColMode('create');
        setChildCol(suggestFkColName(pTb.name, cTb.columns));
      }
      setCardinality('1:N');
      setOnDelete('SET NULL');
      setOnUpdate('CASCADE');
      setModalErr(null);
      setModalOpen(true);
    },
    [realTables, selectedTable],
  );

  // Global mouse move/up handlers for table dragging & visual port connection dragging
  useEffect(() => {
    if (!draggingTable) return;
    let raf = 0;
    let lastX = draggingTable.startClientX;
    let lastY = draggingTable.startClientY;
    const onMove = (e: PointerEvent) => {
      lastX = e.clientX;
      lastY = e.clientY;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const dx = (lastX - draggingTable.startClientX) / erZoom;
        const dy = (lastY - draggingTable.startClientY) / erZoom;
        setPositions((prev) => ({
          ...prev,
          [draggingTable.name]: {
            x: Math.max(12, Math.round(draggingTable.origX + dx)),
            y: Math.max(12, Math.round(draggingTable.origY + dy)),
          },
        }));
      });
    };
    const onUp = () => {
      if (raf) cancelAnimationFrame(raf);
      setPositions((prev) => {
        persistPositions(prev);
        return prev;
      });
      setDraggingTable(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingTable, persistPositions, erZoom]);

  useEffect(() => {
    if (!connecting) return;
    const toSvgPoint = (clientX: number, clientY: number) => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return { x: connecting.curX, y: connecting.curY };
      return { x: (clientX - rect.left) / erZoom, y: (clientY - rect.top) / erZoom };
    };
    const findHitTarget = (x: number, y: number): { table: string | null; col: string | null } => {
      for (const tb of realTables) {
        const p = positions[tb.name];
        if (!p) continue;
        const h = cardHeight(tb);
        if (x >= p.x - 10 && x <= p.x + CARD_W + 10 && y >= p.y && y <= p.y + h) {
          const rowIdx = Math.floor((y - p.y - HEADER_H) / ROW_H);
          const col = rowIdx >= 0 && rowIdx < tb.columns.length ? tb.columns[rowIdx].name : null;
          return { table: tb.name, col };
        }
      }
      return { table: null, col: null };
    };

    const onMove = (e: PointerEvent) => {
      const pt = toSvgPoint(e.clientX, e.clientY);
      const hit = findHitTarget(pt.x, pt.y);
      setConnecting((cur) =>
        cur ? { ...cur, curX: pt.x, curY: pt.y, hoverTable: hit.table, hoverCol: hit.col } : null,
      );
    };
    const onUp = (e: PointerEvent) => {
      const pt = toSvgPoint(e.clientX, e.clientY);
      const hit = findHitTarget(pt.x, pt.y);
      const srcTable = connecting.sourceTable;
      const srcCol = connecting.sourceCol;
      setConnecting(null);
      if (hit.table && !(hit.table === srcTable && hit.col === srcCol)) {
        // If user dragged FROM a PK/parent column TO another table -> src is Parent (1), hit is Child (N)
        // If user dragged onto an existing PK column on target while source is non-PK -> target is Parent (1), src is Child (N)
        const srcTbObj = realTables.find((tb) => tb.name === srcTable);
        const dstTbObj = realTables.find((tb) => tb.name === hit.table);
        const srcIsPk = Boolean(srcTbObj?.columns.find((c) => c.name === srcCol)?.pk);
        const dstIsPk = Boolean(hit.col && dstTbObj?.columns.find((c) => c.name === hit.col)?.pk);
        if (!srcIsPk && dstIsPk && hit.col) {
          openCreateModal(hit.table, hit.col, srcTable, srcCol);
        } else {
          openCreateModal(srcTable, srcCol, hit.table, hit.col && !dstIsPk ? hit.col : undefined);
        }
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [connecting, realTables, positions, openCreateModal]);

  const canvasDims = useMemo(() => {
    let maxX = 760;
    let maxY = 440;
    for (const tb of tables) {
      const p = positions[tb.name];
      if (!p) continue;
      maxX = Math.max(maxX, p.x + CARD_W + 72);
      maxY = Math.max(maxY, p.y + cardHeight(tb) + 72);
    }
    return { w: maxX, h: maxY };
  }, [tables, positions]);

  const handleSubmitRelation = async () => {
    if (!parentTable || !parentCol || !childTable || !childCol.trim()) return;
    setModalBusy(true);
    setModalErr(null);
    try {
      const pTb = realTables.find((tb) => tb.name === parentTable);
      const pColObj = pTb?.columns.find((c) => c.name === parentCol);
      await onAddForeignKey({
        table: childTable,
        fromColumn: childCol.trim(),
        refTable: parentTable,
        refColumn: parentCol,
        onDelete,
        onUpdate,
        createColumn: colMode === 'create',
        columnType: pColObj?.colType || 'INTEGER',
        uniqueFk: cardinality === '1:1',
      });
      setModalOpen(false);
    } catch (e) {
      setModalErr(String(e));
    } finally {
      setModalBusy(false);
    }
  };

  const handleDeleteRelation = async (rel: ResolvedRelation) => {
    setDropBusy(true);
    try {
      await onDropForeignKey({
        table: rel.childTable,
        fromColumn: rel.childCol,
        refTable: rel.parentTable,
        refColumn: rel.parentCol,
      });
      setSelectedRelKey(null);
    } finally {
      setDropBusy(false);
    }
  };

  const selectedRel = selectedRelKey ? relations.find((r) => r.key === selectedRelKey) ?? null : null;
  const parentTbObj = realTables.find((tb) => tb.name === parentTable);
  const childTbObj = realTables.find((tb) => tb.name === childTable);

  if (tables.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-sm text-ink-tertiary p-6">
        {t(lang, 'В этой базе пока нет таблиц для построения ER-диаграммы.')}
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 p-4 gap-3">
      {/* ER Toolbar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 text-xs text-ink-secondary flex-wrap">
          <span>
            {t(lang, 'ER-диаграмма базы')} <b className="font-mono text-ink dark:text-dark-text">{activeDb}.db</b>:{' '}
            {tables.length} {t(lang, 'табл.')} · {relations.length} {t(lang, 'связей')}
          </span>
          <span className="hidden md:inline text-[11px] text-ink-tertiary">
            · {t(lang, 'Тяните от точки столбца к другой таблице, чтобы создать связь 1:N')}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="inline-flex items-center rounded-md border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface overflow-hidden">
            <button
              type="button"
              onClick={() => setErZoom((z) => Math.max(0.5, Math.round((z - 0.1) * 100) / 100))}
              className="p-1.5 hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary"
              title={t(lang, 'Уменьшить')}
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setErZoom(1)}
              className="px-1.5 text-[11px] font-mono tabular-nums text-ink-secondary hover:text-ink dark:hover:text-dark-text"
              title="100%"
            >
              {Math.round(erZoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setErZoom((z) => Math.min(1.6, Math.round((z + 0.1) * 100) / 100))}
              className="p-1.5 hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary"
              title={t(lang, 'Увеличить')}
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                const wrap = scrollWrapRef.current;
                if (!wrap || canvasDims.w <= 0 || canvasDims.h <= 0) {
                  setErZoom(1);
                  return;
                }
                const fit = Math.min(1, (wrap.clientWidth - 24) / canvasDims.w, (wrap.clientHeight - 24) / canvasDims.h);
                setErZoom(Math.max(0.5, Math.round(fit * 20) / 20));
              }}
              className="p-1.5 hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary border-l border-border-light/70 dark:border-dark-border/70"
              title={t(lang, 'Вписать всё')}
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            disabled={realTables.length === 0}
            onClick={() => openCreateModal()}
            className="btn btn-primary text-xs px-2.5 py-1 flex items-center gap-1.5 disabled:opacity-40"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>{t(lang, 'Связать таблицы')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const reset = defaultGridLayout(tables);
              setPositions(reset);
              persistPositions(reset);
            }}
            className="px-2.5 py-1 rounded-md border border-border-light dark:border-dark-border hover:border-accent text-xs text-ink-secondary hover:text-ink dark:hover:text-dark-text flex items-center gap-1 transition-colors"
            title={t(lang, 'Сбросить расположение таблиц')}
          >
            <RotateCcw className="w-3 h-3" />
            <span>{t(lang, 'Авторасстановка')}</span>
          </button>
        </div>
      </div>

      {/* Selected Relation Inspector Bar */}
      {selectedRel && (
        <div className="px-3 py-2 rounded-lg border border-accent/40 bg-accent/10 flex items-center justify-between gap-2 flex-wrap text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <GitFork className="w-4 h-4 text-accent dark:text-dark-accent shrink-0" />
            <span className="px-1.5 py-0.5 rounded bg-accent/20 text-accent dark:text-dark-accent font-mono font-semibold text-[11px]">
              {selectedRel.isOneToOne ? '1 : 1' : '1 : N'}
            </span>
            <span className="font-mono" data-i18n-ignore>
              <b>{selectedRel.parentTable}</b>.{selectedRel.parentCol}
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-ink-tertiary" />
            <span className="font-mono" data-i18n-ignore>
              <b>{selectedRel.childTable}</b>.{selectedRel.childCol}
            </span>
            <span className="text-[11px] text-ink-tertiary font-mono">
              ON DELETE {selectedRel.onDelete} · ON UPDATE {selectedRel.onUpdate}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={dropBusy}
              onClick={() => void handleDeleteRelation(selectedRel)}
              className="px-2.5 py-1 rounded-md bg-red-500/15 text-red-500 hover:bg-red-500/25 font-medium flex items-center gap-1 disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t(lang, 'Удалить связь')}</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedRelKey(null)}
              className="p-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-tertiary"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Interactive ER Canvas */}
      <div
        ref={scrollWrapRef}
        className="flex-1 overflow-auto custom-scrollbar rounded-xl border border-border-light dark:border-dark-border bg-paper-surface/60 dark:bg-dark-surface/60 relative"
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            const delta = e.deltaY < 0 ? 0.1 : -0.1;
            setErZoom((z) => Math.max(0.5, Math.min(1.6, Math.round((z + delta) * 100) / 100)));
          }
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget || e.target === svgRef.current) {
            setSelectedRelKey(null);
          }
        }}
      >
        <svg
          ref={svgRef}
          width={canvasDims.w}
          height={canvasDims.h}
          style={erZoom === 1 ? undefined : { zoom: erZoom }}
          textRendering="geometricPrecision"
          className="block select-none"
        >
          {/* Subtle dot grid background */}
          <defs>
            <pattern id="keth-er-dots" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1" fill="currentColor" opacity="0.1" />
            </pattern>
          </defs>
          <rect
            width={canvasDims.w}
            height={canvasDims.h}
            fill="url(#keth-er-dots)"
            onClick={() => setSelectedRelKey(null)}
          />

          {/* Crow's-Foot Relationship Curves (Parent 1 -> Child N) */}
          {relations.map((rel) => {
            const pPos = positions[rel.parentTable];
            const cPos = positions[rel.childTable];
            const pTb = tables.find((tb) => tb.name === rel.parentTable);
            const cTb = tables.find((tb) => tb.name === rel.childTable);
            if (!pPos || !cPos || !pTb || !cTb) return null;

            const pColIdx = Math.max(0, pTb.columns.findIndex((c) => c.name.toLowerCase() === rel.parentCol.toLowerCase()));
            const cColIdx = Math.max(0, cTb.columns.findIndex((c) => c.name.toLowerCase() === rel.childCol.toLowerCase()));
            const py = pPos.y + HEADER_H + pColIdx * ROW_H + ROW_H / 2;
            const cy = cPos.y + HEADER_H + cColIdx * ROW_H + ROW_H / 2;

            const isSelf = rel.parentTable === rel.childTable;
            let pathD: string;
            let x1: number, y1: number, x2: number, y2: number;
            let pSide: 1 | -1 = 1;
            let cSide: 1 | -1 = -1;

            if (isSelf) {
              x1 = pPos.x + CARD_W;
              y1 = py;
              x2 = cPos.x + CARD_W;
              y2 = cy;
              const loopX = x1 + 64;
              pathD = `M ${x1} ${y1} C ${loopX} ${y1}, ${loopX} ${y2}, ${x2} ${y2}`;
              pSide = 1;
              cSide = 1;
            } else {
              const pCx = pPos.x + CARD_W / 2;
              const cCx = cPos.x + CARD_W / 2;
              if (cCx >= pCx) {
                x1 = pPos.x + CARD_W;
                x2 = cPos.x;
                pSide = 1;
                cSide = -1;
              } else {
                x1 = pPos.x;
                x2 = cPos.x + CARD_W;
                pSide = -1;
                cSide = 1;
              }
              y1 = py;
              y2 = cy;
              const span = Math.max(46, Math.min(140, Math.abs(x2 - x1) * 0.45));
              const cx1 = x1 + pSide * span;
              const cx2 = x2 + cSide * span;
              pathD = `M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}`;
            }

            const isSel = selectedRelKey === rel.key;
            const stroke = isSel ? '#f59e0b' : 'var(--accent, #d97706)';
            const sw = isSel ? 2.8 : 2;

            return (
              <g
                key={rel.key}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedRelKey((cur) => (cur === rel.key ? null : rel.key));
                }}
              >
                {/* Wide invisible hit target */}
                <path d={pathD} fill="none" stroke="transparent" strokeWidth={14} />
                {/* Visible ER curve */}
                <path d={pathD} fill="none" stroke={stroke} strokeWidth={sw} strokeOpacity={isSel ? 1 : 0.82} />

                {/* Parent "1" side perpendicular double bar */}
                <line
                  x1={x1 + pSide * 8}
                  y1={y1 - 6}
                  x2={x1 + pSide * 8}
                  y2={y1 + 6}
                  stroke={stroke}
                  strokeWidth={sw}
                />
                <line
                  x1={x1 + pSide * 13}
                  y1={y1 - 6}
                  x2={x1 + pSide * 13}
                  y2={y1 + 6}
                  stroke={stroke}
                  strokeWidth={sw}
                />

                {/* Child side: Crow's-Foot ("N") OR single bar ("1:1") */}
                {rel.isOneToOne ? (
                  <>
                    <line x1={x2 + cSide * 8} y1={y2 - 6} x2={x2 + cSide * 8} y2={y2 + 6} stroke={stroke} strokeWidth={sw} />
                    <line x1={x2 + cSide * 13} y1={y2 - 6} x2={x2 + cSide * 13} y2={y2 + 6} stroke={stroke} strokeWidth={sw} />
                  </>
                ) : (
                  <>
                    <path
                      d={`M ${x2 + cSide * 13} ${y2} L ${x2} ${y2 - 7} M ${x2 + cSide * 13} ${y2} L ${x2} ${y2 + 7}`}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={sw}
                      strokeLinecap="round"
                    />
                    <circle cx={x2 + cSide * 16} cy={y2} r={2.5} className="fill-paper dark:fill-dark-bg" stroke={stroke} strokeWidth={1.6} />
                  </>
                )}

                {/* Crow's-Foot line ends here; pill rendered above table cards below */}
              </g>
            );
          })}

          {/* Live animated connection preview line while dragging from a column port */}
          {connecting && (() => {
            const dx = connecting.curX - connecting.startX;
            const bend = Math.max(40, Math.min(130, Math.abs(dx) * 0.45));
            const dir = dx >= 0 ? 1 : -1;
            const d = `M ${connecting.startX} ${connecting.startY} C ${connecting.startX + dir * bend} ${connecting.startY}, ${connecting.curX - dir * bend} ${connecting.curY}, ${connecting.curX} ${connecting.curY}`;
            return (
              <g className="pointer-events-none">
                <path d={d} fill="none" stroke="var(--accent, #d97706)" strokeWidth={2.4} strokeDasharray="6 4" />
                <circle cx={connecting.curX} cy={connecting.curY} r={4.5} fill="var(--accent, #d97706)" />
              </g>
            );
          })()}

          {/* Draggable Table Cards with Column Connector Ports */}
          {tables.map((tb) => {
            const p = positions[tb.name];
            if (!p) return null;
            const h = cardHeight(tb);
            const isSelected = selectedTable === tb.name;
            const isDropHover = connecting?.hoverTable === tb.name;
            const isRealTable = tb.kind === 'table';
            const fkSet = fkColSetByTable.get(tb.name);

            return (
              <g key={tb.name} transform={`translate(${Math.round(p.x)}, ${Math.round(p.y)})`}>
                {/* Card Body */}
                <rect
                  width={CARD_W}
                  height={h}
                  rx={10}
                  className="fill-paper dark:fill-dark-bg"
                  stroke={isDropHover ? '#10b981' : isSelected ? 'var(--accent, #d97706)' : '#64748b'}
                  strokeWidth={isDropHover ? 2.4 : isSelected ? 2 : 1.1}
                />

                {/* Draggable Header */}
                <g
                  className="cursor-grab active:cursor-grabbing"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelectTable(tb.name);
                    setDraggingTable({
                      name: tb.name,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origX: p.x,
                      origY: p.y,
                    });
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onOpenTableData(tb.name);
                  }}
                >
                  <rect
                    width={CARD_W}
                    height={HEADER_H}
                    rx={10}
                    fill={isDropHover ? '#10b981' : isSelected ? 'var(--accent, #d97706)' : '#64748b'}
                    fillOpacity={isDropHover ? 0.24 : isSelected ? 0.2 : 0.16}
                  />
                  <text
                    x={12}
                    y={21}
                    fontSize={12}
                    fontWeight="bold"
                    className="fill-ink dark:fill-dark-text"
                  >
                    {tb.name.slice(0, 22)}
                  </text>
                  <text
                    x={CARD_W - 34}
                    y={21}
                    textAnchor="end"
                    fontSize={10}
                    className="fill-ink-tertiary"
                  >
                    {tb.rowCount}
                  </text>
                </g>

                {/* Open table data button in header */}
                <g
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenTableData(tb.name);
                  }}
                >
                  <rect
                    x={CARD_W - 26}
                    y={7}
                    width={20}
                    height={20}
                    rx={5}
                    fill="transparent"
                  />
                  <title>{t(lang, 'Открыть данные таблицы')}</title>
                  <text
                    x={CARD_W - 16}
                    y={21}
                    textAnchor="middle"
                    fontSize={11}
                    className="fill-ink-secondary hover:fill-accent"
                  >
                    ↗
                  </text>
                </g>

                {/* Columns with Left & Right Drag-to-Connect Ports */}
                {tb.columns.map((col, ci) => {
                  const rowTop = HEADER_H + ci * ROW_H;
                  const rowMidY = rowTop + ROW_H / 2;
                  const isFk = Boolean(fkSet?.has(col.name.toLowerCase()));
                  const isHoverRow = isDropHover && connecting?.hoverCol === col.name;

                  const beginConnect = (side: 'left' | 'right', e: React.PointerEvent) => {
                    if (!isRealTable) return;
                    e.stopPropagation();
                    const sx = p.x + (side === 'right' ? CARD_W : 0);
                    const sy = p.y + rowMidY;
                    setConnecting({
                      sourceTable: tb.name,
                      sourceCol: col.name,
                      startX: sx,
                      startY: sy,
                      curX: sx,
                      curY: sy,
                      hoverTable: null,
                      hoverCol: null,
                    });
                  };

                  return (
                    <g key={col.name}>
                      {isHoverRow && (
                        <rect
                          x={2}
                          y={rowTop}
                          width={CARD_W - 4}
                          height={ROW_H}
                          rx={4}
                          fill="#10b981"
                          fillOpacity={0.16}
                        />
                      )}
                      <text
                        x={14}
                        y={rowTop + 15}
                        fontSize={11}
                        className="fill-ink-secondary dark:fill-dark-text-secondary"
                      >
                        {col.pk ? '🔑 ' : isFk ? '🔗 ' : ''}
                        {col.name.slice(0, 19)}
                      </text>
                      <text
                        x={CARD_W - 14}
                        y={rowTop + 15}
                        textAnchor="end"
                        fontSize={10}
                        fontFamily="monospace"
                        className="fill-ink-tertiary"
                      >
                        {(col.colType || 'ANY').slice(0, 9)}
                      </text>

                      {/* Left & Right interactive connector ports */}
                      {isRealTable && (
                        <>
                          <circle
                            cx={0}
                            cy={rowMidY}
                            r={5}
                            className="fill-paper dark:fill-dark-bg cursor-crosshair hover:fill-accent transition-colors"
                            stroke={col.pk || isFk ? 'var(--accent, #d97706)' : '#64748b'}
                            strokeWidth={1.6}
                            onPointerDown={(e) => beginConnect('left', e)}
                          >
                            <title>{t(lang, 'Потяните к другой таблице, чтобы создать связь')}</title>
                          </circle>
                          <circle
                            cx={CARD_W}
                            cy={rowMidY}
                            r={5}
                            className="fill-paper dark:fill-dark-bg cursor-crosshair hover:fill-accent transition-colors"
                            stroke={col.pk || isFk ? 'var(--accent, #d97706)' : '#64748b'}
                            strokeWidth={1.6}
                            onPointerDown={(e) => beginConnect('right', e)}
                          >
                            <title>{t(lang, 'Потяните к другой таблице, чтобы создать связь')}</title>
                          </circle>
                        </>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Relation Midpoint Pills rendered ABOVE cards so labels are always 100% legible */}
          {relations.map((rel) => {
            const pPos = positions[rel.parentTable];
            const cPos = positions[rel.childTable];
            const pTb = tables.find((tb) => tb.name === rel.parentTable);
            const cTb = tables.find((tb) => tb.name === rel.childTable);
            if (!pPos || !cPos || !pTb || !cTb) return null;
            const pColIdx = Math.max(0, pTb.columns.findIndex((c) => c.name.toLowerCase() === rel.parentCol.toLowerCase()));
            const cColIdx = Math.max(0, cTb.columns.findIndex((c) => c.name.toLowerCase() === rel.childCol.toLowerCase()));
            const py = pPos.y + HEADER_H + pColIdx * ROW_H + ROW_H / 2;
            const cy = cPos.y + HEADER_H + cColIdx * ROW_H + ROW_H / 2;
            const isSelf = rel.parentTable === rel.childTable;
            let mx: number, my: number;
            if (isSelf) {
              mx = pPos.x + CARD_W + 48;
              my = (py + cy) / 2;
            } else {
              const pCx = pPos.x + CARD_W / 2;
              const cCx = cPos.x + CARD_W / 2;
              const x1 = cCx >= pCx ? pPos.x + CARD_W : pPos.x;
              const x2 = cCx >= pCx ? cPos.x : cPos.x + CARD_W;
              const pSide = cCx >= pCx ? 1 : -1;
              const cSide = -pSide;
              const span = Math.max(46, Math.min(140, Math.abs(x2 - x1) * 0.45));
              const cx1 = x1 + pSide * span;
              const cx2 = x2 + cSide * span;
              mx = 0.125 * x1 + 0.375 * cx1 + 0.375 * cx2 + 0.125 * x2;
              my = 0.125 * py + 0.375 * py + 0.375 * cy + 0.125 * cy;
            }
            const isSel = selectedRelKey === rel.key;
            const stroke = isSel ? '#f59e0b' : 'var(--accent, #d97706)';
            const badgeText = `${rel.isOneToOne ? '1:1' : '1:N'} · ${rel.childCol}`;
            const pillW = Math.max(58, Math.round(badgeText.length * 6.1 + 16));
            return (
              <g
                key={`pill-${rel.key}`}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedRelKey((cur) => (cur === rel.key ? null : rel.key));
                }}
              >
                <rect
                  x={mx - pillW / 2}
                  y={my - 10}
                  width={pillW}
                  height={20}
                  rx={10}
                  className="fill-paper dark:fill-dark-bg"
                  stroke={stroke}
                  strokeWidth={isSel ? 1.8 : 1.1}
                />
                <text
                  x={mx}
                  y={my + 3.5}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight={600}
                  fontFamily="monospace"
                  fill={stroke}
                >
                  {badgeText.slice(0, 22)}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Bottom-left subtle legend */}
        <div className="sticky left-3 bottom-3 inline-flex items-center gap-3 px-2.5 py-1 rounded-lg bg-paper/90 dark:bg-dark-bg/90 border border-border-light/70 dark:border-dark-border/70 text-[10px] text-ink-tertiary backdrop-blur-sm pointer-events-none">
          <span className="flex items-center gap-1"><Move className="w-3 h-3" /> {t(lang, 'Заголовок — перетащить')}</span>
          <span className="flex items-center gap-1"><KeyRound className="w-3 h-3 text-amber-500" /> PK</span>
          <span className="flex items-center gap-1"><Link2 className="w-3 h-3 text-accent" /> FK</span>
          <span className="flex items-center gap-1"><TableIcon className="w-3 h-3" /> {t(lang, 'Клик по линии — удалить связь')}</span>
        </div>
      </div>

      {/* Create Foreign-Key Relation Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !modalBusy) setModalOpen(false);
          }}
        >
          <div className="w-full max-w-lg rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-border-light dark:border-dark-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GitFork className="w-4 h-4 text-accent dark:text-dark-accent" />
                <h3 className="text-sm font-semibold">{t(lang, 'Связать таблицы (FOREIGN KEY)')}</h3>
              </div>
              <button
                type="button"
                disabled={modalBusy}
                onClick={() => setModalOpen(false)}
                className="p-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-tertiary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5 text-xs">
              {/* Parent Table (1) */}
              <div className="p-3 rounded-lg bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border space-y-2">
                <div className="font-semibold flex items-center gap-1.5">
                  <span className="px-1.5 py-0.5 rounded bg-accent/15 text-accent dark:text-dark-accent font-mono text-[10px]">1</span>
                  <span>{t(lang, 'Родительская таблица (главная)')}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-ink-tertiary mb-1">{t(lang, 'Таблица')}</label>
                    <select
                      value={parentTable}
                      onChange={(e) => {
                        const nextP = e.target.value;
                        const nextPTb = realTables.find((tb) => tb.name === nextP);
                        setParentTable(nextP);
                        setParentCol(defaultPkColumn(nextPTb));
                        if (colMode === 'create' && childTbObj) {
                          setChildCol(suggestFkColName(nextP, childTbObj.columns));
                        }
                      }}
                      className="input text-xs py-1 font-mono"
                    >
                      {realTables.map((tb) => (
                        <option key={tb.name} value={tb.name}>{tb.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-ink-tertiary mb-1">{t(lang, 'Ключевой столбец')}</label>
                    <select
                      value={parentCol}
                      onChange={(e) => setParentCol(e.target.value)}
                      className="input text-xs py-1 font-mono"
                    >
                      {(parentTbObj?.columns ?? []).map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name} ({c.colType || 'ANY'}{c.pk ? ' · PK' : ''})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Child Table (N) */}
              <div className="p-3 rounded-lg bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border space-y-2">
                <div className="font-semibold flex items-center gap-1.5">
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-mono text-[10px]">
                    {cardinality === '1:1' ? '1' : 'N'}
                  </span>
                  <span>{t(lang, 'Дочерняя таблица (внешний ключ FK)')}</span>
                </div>
                <div className="space-y-2">
                  <div>
                    <label className="block text-[11px] text-ink-tertiary mb-1">{t(lang, 'Таблица')}</label>
                    <select
                      value={childTable}
                      onChange={(e) => {
                        const nextC = e.target.value;
                        const nextCTb = realTables.find((tb) => tb.name === nextC);
                        setChildTable(nextC);
                        if (colMode === 'create' && nextCTb) {
                          setChildCol(suggestFkColName(parentTable, nextCTb.columns));
                        } else if (nextCTb) {
                          const candidate = nextCTb.columns.find((c) => !(nextC === parentTable && c.name === parentCol));
                          setChildCol(candidate?.name ?? '');
                        }
                      }}
                      className="input text-xs py-1 font-mono"
                    >
                      {realTables.map((tb) => (
                        <option key={tb.name} value={tb.name}>{tb.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="er-col-mode"
                        checked={colMode === 'create'}
                        onChange={() => {
                          setColMode('create');
                          if (childTbObj) setChildCol(suggestFkColName(parentTable, childTbObj.columns));
                        }}
                      />
                      <span>{t(lang, 'Создать новый FK-столбец')}</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="er-col-mode"
                        checked={colMode === 'existing'}
                        onChange={() => {
                          setColMode('existing');
                          const candidate = (childTbObj?.columns ?? []).find(
                            (c) => !(childTable === parentTable && c.name === parentCol),
                          );
                          setChildCol(candidate?.name ?? '');
                        }}
                      />
                      <span>{t(lang, 'Существующий столбец')}</span>
                    </label>
                  </div>

                  {colMode === 'create' ? (
                    <input
                      value={childCol}
                      onChange={(e) => setChildCol(e.target.value)}
                      placeholder="parent_id"
                      className="input text-xs py-1 font-mono"
                    />
                  ) : (
                    <select
                      value={childCol}
                      onChange={(e) => setChildCol(e.target.value)}
                      className="input text-xs py-1 font-mono"
                    >
                      {(childTbObj?.columns ?? [])
                        .filter((c) => !(childTable === parentTable && c.name === parentCol))
                        .map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name} ({c.colType || 'ANY'})
                          </option>
                        ))}
                    </select>
                  )}
                </div>
              </div>

              {/* Cardinality + Referential Actions */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-ink-tertiary mb-1">{t(lang, 'Тип связи')}</label>
                  <select
                    value={cardinality}
                    onChange={(e) => setCardinality(e.target.value as '1:N' | '1:1')}
                    className="input text-xs py-1"
                  >
                    <option value="1:N">1 : N ({t(lang, 'Один ко многим')})</option>
                    <option value="1:1">1 : 1 ({t(lang, 'Один к одному')})</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-ink-tertiary mb-1">ON DELETE</label>
                  <select value={onDelete} onChange={(e) => setOnDelete(e.target.value)} className="input text-xs py-1 font-mono">
                    {FK_ACTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-ink-tertiary mb-1">ON UPDATE</label>
                  <select value={onUpdate} onChange={(e) => setOnUpdate(e.target.value)} className="input text-xs py-1 font-mono">
                    {FK_ACTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
                  </select>
                </div>
              </div>

              {/* Live SQL Preview */}
              <div className="p-2.5 rounded-lg bg-paper dark:bg-dark-bg border border-border-light/70 dark:border-dark-border/70 font-mono text-[11px] text-ink-secondary overflow-x-auto">
                FOREIGN KEY (&quot;{childCol.trim() || '...'}&quot;) REFERENCES &quot;{parentTable}&quot;(&quot;{parentCol}&quot;) ON DELETE {onDelete} ON UPDATE {onUpdate}
              </div>

              {modalErr && (
                <div className="p-2.5 rounded-lg border border-red-500/30 bg-red-500/10 text-red-500 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{modalErr}</span>
                </div>
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-border-light dark:border-dark-border flex justify-end gap-2">
              <button
                type="button"
                disabled={modalBusy}
                onClick={() => setModalOpen(false)}
                className="px-3 py-1.5 rounded text-xs hover:bg-paper-elevated dark:hover:bg-dark-elevated"
              >
                {t(lang, 'Отмена')}
              </button>
              <button
                type="button"
                disabled={modalBusy || !parentTable || !parentCol || !childTable || !childCol.trim()}
                onClick={() => void handleSubmitRelation()}
                className="btn btn-primary text-xs px-4 py-1.5 disabled:opacity-40"
              >
                {modalBusy ? t(lang, 'Сохранение...') : t(lang, 'Создать связь')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
