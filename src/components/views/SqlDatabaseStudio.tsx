import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import {
  Database,
  Plus,
  Trash2,
  Pencil,
  RefreshCw,
  Table as TableIcon,
  Columns,
  Terminal,
  Play,
  Download,
  Upload,
  KeyRound,
  Search,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  FolderSync,
  History,
  X,
  Check,
  AlertCircle,
  Eye,
  Network,
  Bookmark,
  FileSpreadsheet,
} from 'lucide-react';
import { useStore } from '../../store/useStore';
import { t } from '../../i18n';
import { showConfirm, showPrompt } from '../../utils/dialog';
import { buildCreateTableSql, parseTypedInput, rowsToCsv, type SqlColumnDraft } from '../../utils/sqlExport';

interface DbInfo {
  name: string;
  sizeBytes: number;
  tableCount: number;
  modified: string;
}

interface ColumnInfo {
  cid: number;
  name: string;
  colType: string;
  notNull: boolean;
  defaultValue: string | null;
  pk: boolean;
}

interface IndexInfo {
  name: string;
  unique: boolean;
  columns: string[];
}

interface TableSchema {
  name: string;
  kind: string;
  rowCount: number;
  sql: string;
  columns: ColumnInfo[];
  indexes: IndexInfo[];
}

interface TableRowsResult {
  columns: string[];
  rowids: Array<number | null>;
  rows: unknown[][];
  total: number;
  hasRowid: boolean;
}

interface SqlStatementResult {
  sql: string;
  kind: 'rows' | 'exec' | string;
  columns: string[];
  rows: unknown[][];
  rowsAffected: number;
  elapsedMs: number;
  truncated: boolean;
}

interface SqlExecResult {
  statements: SqlStatementResult[];
  totalMs: number;
  schemaChanged: boolean;
}

type StudioTab = 'data' | 'schema' | 'sql' | 'er';

function detectCsvDelimiter(firstLine: string): string {
  let inQ = false;
  let commas = 0;
  let semis = 0;
  let tabs = 0;
  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine[i];
    if (ch === '"') {
      if (inQ && firstLine[i + 1] === '"') i++;
      else inQ = !inQ;
    } else if (!inQ) {
      if (ch === ',') commas++;
      else if (ch === ';') semis++;
      else if (ch === '\t') tabs++;
    }
  }
  if (tabs >= commas && tabs >= semis && tabs > 0) return '\t';
  if (semis > commas) return ';';
  return ',';
}

function parseCsvRows(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const firstNl = text.search(/\r?\n/);
  const delim = detectCsvDelimiter(firstNl >= 0 ? text.slice(0, firstNl) : text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

const COL_TYPES = ['INTEGER', 'TEXT', 'REAL', 'BOOLEAN', 'DATE', 'BLOB'] as const;
const PAGE_SIZE = 100;
const HISTORY_KEY = 'ketharune.sqlHistory.v1';

function loadSqlHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, 30) : [];
  } catch {
    return [];
  }
}

function saveSqlHistory(list: string[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 30)));
  } catch {
    /* ignore */
  }
}

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SqlDatabaseStudio() {
  const currentProject = useStore((s) => s.currentProject);
  const lang = useStore((s) => s.language);
  const projectId = currentProject?.id ?? '';

  const [databases, setDatabases] = useState<DbInfo[]>([]);
  const [activeDb, setActiveDb] = useState<string>('main');
  const [tables, setTables] = useState<TableSchema[]>([]);
  const [selectedTable, setSelectedTable] = useState<string>('');
  const [tab, setTab] = useState<StudioTab>('data');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Data Grid state
  const [rowResult, setRowResult] = useState<TableRowsResult | null>(null);
  const [search, setSearch] = useState('');
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(0);
  const [selectedRowids, setSelectedRowids] = useState<Set<number>>(new Set());
  const [editingCell, setEditingCell] = useState<{ rowIdx: number; colIdx: number; draft: string; isNull: boolean } | null>(null);
  const [addRowOpen, setAddRowOpen] = useState(false);
  const [newRowValues, setNewRowValues] = useState<Record<string, { value: string; isNull: boolean }>>({});
  const csvFileInputRef = useRef<HTMLInputElement>(null);
  const [savedQueries, setSavedQueries] = useState<Array<{ name: string; sql: string }>>(() => {
    try {
      const raw = localStorage.getItem('ketharune.sqlBookmarks.v1');
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  });
  const [bookmarksOpen, setBookmarksOpen] = useState(false);

  // Create Table Modal state
  const [createTableOpen, setCreateTableOpen] = useState(false);
  const [newTableName, setNewTableName] = useState('');
  const [newTableCols, setNewTableCols] = useState<SqlColumnDraft[]>([
    { name: 'id', colType: 'INTEGER', notNull: true, primaryKey: true, autoIncrement: true, unique: false, defaultValue: '' },
    { name: 'name', colType: 'TEXT', notNull: true, primaryKey: false, autoIncrement: false, unique: false, defaultValue: '' },
    { name: 'notes', colType: 'TEXT', notNull: false, primaryKey: false, autoIncrement: false, unique: false, defaultValue: '' },
  ]);

  // Schema Editor inline forms
  const [addColName, setAddColName] = useState('');
  const [addColType, setAddColType] = useState('TEXT');
  const [addColNotNull, setAddColNotNull] = useState(false);
  const [addColDefault, setAddColDefault] = useState('');
  const [idxName, setIdxName] = useState('');
  const [idxCol, setIdxCol] = useState('');
  const [idxUnique, setIdxUnique] = useState(false);

  // SQL Console state
  const [sqlText, setSqlText] = useState(
    "-- SQLite 3\nSELECT name, type FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' ORDER BY name;",
  );
  const [sqlResult, setSqlResult] = useState<SqlExecResult | null>(null);
  const [sqlError, setSqlError] = useState<string | null>(null);
  const [sqlHistory, setSqlHistory] = useState<string[]>(() => loadSqlHistory());
  const [historyOpen, setHistoryOpen] = useState(false);
  const sqlFileInputRef = useRef<HTMLInputElement>(null);
  const bookmarksRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!bookmarksOpen && !historyOpen) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as globalThis.Node | null;
      if (bookmarksOpen && bookmarksRef.current && target && !bookmarksRef.current.contains(target)) {
        setBookmarksOpen(false);
      }
      if (historyOpen && historyRef.current && target && !historyRef.current.contains(target)) {
        setHistoryOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBookmarksOpen(false);
        setHistoryOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [bookmarksOpen, historyOpen]);

  const notify = useCallback((kind: 'ok' | 'err', text: string) => {
    setStatusMsg({ kind, text });
  }, []);

  useEffect(() => {
    if (!statusMsg) return;
    const id = setTimeout(() => setStatusMsg(null), 4500);
    return () => clearTimeout(id);
  }, [statusMsg]);

  const activeTableSchema = useMemo(
    () => tables.find((tb) => tb.name === selectedTable) ?? null,
    [tables, selectedTable],
  );

  const loadDatabases = useCallback(async (preferred?: string) => {
    if (!projectId) return;
    try {
      const list = await invoke<DbInfo[]>('db_list', { projectId });
      setDatabases(list);
      const target = preferred && list.some((d) => d.name === preferred)
        ? preferred
        : list.some((d) => d.name === activeDb)
          ? activeDb
          : (list[0]?.name ?? 'main');
      setActiveDb(target);
    } catch (e) {
      notify('err', String(e));
    }
  }, [projectId, activeDb, notify]);

  const loadTables = useCallback(async (dbName: string, preferredTable?: string) => {
    if (!projectId || !dbName) return;
    try {
      const list = await invoke<TableSchema[]>('db_list_tables', { projectId, dbName });
      setTables(list);
      setSelectedTable((prev) => {
        if (preferredTable && list.some((tb) => tb.name === preferredTable)) return preferredTable;
        if (prev && list.some((tb) => tb.name === prev)) return prev;
        return list[0]?.name ?? '';
      });
    } catch (e) {
      notify('err', String(e));
    }
  }, [projectId, notify]);

  const loadRows = useCallback(async () => {
    if (!projectId || !activeDb || !selectedTable) {
      setRowResult(null);
      return;
    }
    try {
      const res = await invoke<TableRowsResult>('db_query_rows', {
        projectId,
        dbName: activeDb,
        request: {
          table: selectedTable,
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE,
          search,
          sortCol,
          sortAsc,
        },
      });
      setRowResult(res);
      setSelectedRowids(new Set());
      setEditingCell(null);
    } catch (e) {
      notify('err', String(e));
    }
  }, [projectId, activeDb, selectedTable, page, search, sortCol, sortAsc, notify]);

  useEffect(() => {
    void loadDatabases();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  useEffect(() => {
    if (projectId && activeDb) {
      setPage(0);
      setSortCol(null);
      setSearch('');
      void loadTables(activeDb);
    }
  }, [projectId, activeDb, loadTables]);

  useEffect(() => {
    if (tab === 'data') {
      void loadRows();
    }
  }, [tab, loadRows]);

  useEffect(() => {
    setPage(0);
    setSortCol(null);
    setSelectedRowids(new Set());
    setEditingCell(null);
    setAddRowOpen(false);
    if (activeTableSchema?.columns[0]) {
      setIdxCol(activeTableSchema.columns[0].name);
    }
  }, [selectedTable, activeTableSchema?.columns]);

  if (!currentProject) return null;

  // Database actions
  const handleCreateDb = async () => {
    const raw = await showPrompt(t(lang, 'Имя новой базы данных (латиница, цифры, _ или -):'), 'world_db');
    if (!raw || !raw.trim()) return;
    try {
      const created = await invoke<DbInfo>('db_create', { projectId, name: raw.trim() });
      await loadDatabases(created.name);
      notify('ok', t(lang, 'База данных «{name}» создана', { name: created.name }));
    } catch (e) {
      notify('err', String(e));
    }
  };

  const handleRenameDb = async () => {
    if (!activeDb) return;
    const raw = await showPrompt(t(lang, 'Новое имя базы данных:'), activeDb);
    if (!raw || !raw.trim() || raw.trim() === activeDb) return;
    try {
      const renamed = await invoke<DbInfo>('db_rename', { projectId, oldName: activeDb, newName: raw.trim() });
      await loadDatabases(renamed.name);
      notify('ok', t(lang, 'База данных переименована в «{name}»', { name: renamed.name }));
    } catch (e) {
      notify('err', String(e));
    }
  };

  const handleDeleteDb = async () => {
    if (!activeDb) return;
    if (!(await showConfirm(
      t(lang, 'Удалить базу данных «{name}» со всеми таблицами и данными?', { name: activeDb }),
      undefined,
      { danger: true, confirmLabel: t(lang, 'Удалить') },
    ))) return;
    try {
      await invoke('db_delete', { projectId, name: activeDb });
      await loadDatabases();
      notify('ok', t(lang, 'База данных удалена'));
    } catch (e) {
      notify('err', String(e));
    }
  };

  const handleSyncProject = async () => {
    if (!activeDb || !currentProject) return;
    const syncNames = new Set(['documents', 'characters', 'places', 'artifacts', 'sources']);
    const hasExisting = tables.some((tb) => syncNames.has(tb.name.toLowerCase()));
    if (hasExisting) {
      const ok = await showConfirm(
        t(lang, 'Синхронизация перезапишет системные таблицы проекта (documents, characters, places, artifacts, sources) в этой БД. Продолжить?'),
        undefined,
        { danger: true, confirmLabel: t(lang, 'Синхронизировать') },
      );
      if (!ok) return;
    }
    setBusy(true);
    try {
      const synced = await invoke<number>('db_sync_project', {
        projectId,
        dbName: activeDb,
        project: currentProject,
      });
      await loadTables(activeDb, 'documents');
      await loadDatabases(activeDb);
      if (tab === 'data') await loadRows();
      notify('ok', t(lang, 'Синхронизировано записей проекта: {n}', { n: synced }));
    } catch (e) {
      notify('err', String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleExportSql = async () => {
    if (!activeDb) return;
    try {
      const dump = await invoke<string>('db_export_sql', { projectId, dbName: activeDb });
      downloadTextFile(`${activeDb}.sql`, dump, 'application/sql;charset=utf-8');
      notify('ok', t(lang, 'SQL-дамп сохранён'));
    } catch (e) {
      notify('err', String(e));
    }
  };

  const handleImportSqlFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (content) {
        setSqlText(content);
        setTab('sql');
        notify('ok', t(lang, 'SQL-файл загружен в редактор. Нажмите «Выполнить SQL» для запуска.'));
      }
    };
    reader.readAsText(file);
  };

  // Table DDL actions
  const handleCreateTable = async () => {
    const tName = newTableName.trim();
    const validCols = newTableCols.filter((c) => c.name.trim().length > 0);
    if (!tName || validCols.length === 0) {
      notify('err', t(lang, 'Укажите имя таблицы и хотя бы один столбец'));
      return;
    }
    try {
      await invoke('db_create_table', {
        projectId,
        dbName: activeDb,
        tableName: tName,
        columns: validCols.map((c) => ({
          name: c.name.trim(),
          colType: c.colType,
          notNull: c.notNull,
          primaryKey: c.primaryKey,
          autoIncrement: c.autoIncrement,
          unique: c.unique,
          defaultValue: c.defaultValue.trim() || null,
        })),
      });
      setCreateTableOpen(false);
      setNewTableName('');
      await loadTables(activeDb, tName);
      await loadDatabases(activeDb);
      setTab('data');
      notify('ok', t(lang, 'Таблица «{name}» создана', { name: tName }));
    } catch (e) {
      notify('err', String(e));
    }
  };

  const handleRenameTable = async (name: string) => {
    const next = await showPrompt(t(lang, 'Новое имя таблицы:'), name);
    if (!next || !next.trim() || next.trim() === name) return;
    try {
      await invoke('db_alter_table', {
        projectId,
        dbName: activeDb,
        action: { action: 'renameTable', table: name, newName: next.trim() },
      });
      await loadTables(activeDb, next.trim());
      notify('ok', t(lang, 'Таблица переименована'));
    } catch (e) {
      notify('err', String(e));
    }
  };

  const handleDropTable = async (name: string) => {
    if (!(await showConfirm(
      t(lang, 'Удалить таблицу «{name}» со всеми записями?', { name }),
      undefined,
      { danger: true, confirmLabel: t(lang, 'Удалить') },
    ))) return;
    try {
      await invoke('db_alter_table', {
        projectId,
        dbName: activeDb,
        action: { action: 'dropTable', table: name },
      });
      await loadTables(activeDb);
      await loadDatabases(activeDb);
      notify('ok', t(lang, 'Таблица удалена'));
    } catch (e) {
      notify('err', String(e));
    }
  };

  const handleAddColumn = async () => {
    if (!selectedTable || !addColName.trim()) return;
    try {
      await invoke('db_alter_table', {
        projectId,
        dbName: activeDb,
        action: {
          action: 'addColumn',
          table: selectedTable,
          column: {
            name: addColName.trim(),
            colType: addColType,
            notNull: addColNotNull,
            primaryKey: false,
            autoIncrement: false,
            unique: false,
            defaultValue: addColDefault.trim() || (addColNotNull ? '' : null),
          },
        },
      });
      setAddColName('');
      setAddColDefault('');
      setAddColNotNull(false);
      await loadTables(activeDb, selectedTable);
      notify('ok', t(lang, 'Столбец добавлен'));
    } catch (e) {
      notify('err', String(e));
    }
  };

  const handleRenameColumn = async (oldName: string) => {
    if (!selectedTable) return;
    const next = await showPrompt(t(lang, 'Новое имя столбца:'), oldName);
    if (!next || !next.trim() || next.trim() === oldName) return;
    try {
      await invoke('db_alter_table', {
        projectId,
        dbName: activeDb,
        action: { action: 'renameColumn', table: selectedTable, oldName, newName: next.trim() },
      });
      await loadTables(activeDb, selectedTable);
      notify('ok', t(lang, 'Столбец переименован'));
    } catch (e) {
      notify('err', String(e));
    }
  };

  const handleDropColumn = async (columnName: string) => {
    if (!selectedTable) return;
    if (!(await showConfirm(
      t(lang, 'Удалить столбец «{name}»?', { name: columnName }),
      undefined,
      { danger: true, confirmLabel: t(lang, 'Удалить') },
    ))) return;
    try {
      await invoke('db_alter_table', {
        projectId,
        dbName: activeDb,
        action: { action: 'dropColumn', table: selectedTable, columnName },
      });
      await loadTables(activeDb, selectedTable);
      notify('ok', t(lang, 'Столбец удалён'));
    } catch (e) {
      notify('err', String(e));
    }
  };

  const handleCreateIndex = async () => {
    if (!selectedTable || !idxName.trim() || !idxCol) return;
    try {
      await invoke('db_alter_table', {
        projectId,
        dbName: activeDb,
        action: {
          action: 'createIndex',
          table: selectedTable,
          indexName: idxName.trim(),
          columns: [idxCol],
          unique: idxUnique,
        },
      });
      setIdxName('');
      setIdxUnique(false);
      await loadTables(activeDb, selectedTable);
      notify('ok', t(lang, 'Индекс создан'));
    } catch (e) {
      notify('err', String(e));
    }
  };

  const handleDropIndex = async (indexName: string) => {
    try {
      await invoke('db_alter_table', {
        projectId,
        dbName: activeDb,
        action: { action: 'dropIndex', indexName },
      });
      await loadTables(activeDb, selectedTable);
      notify('ok', t(lang, 'Индекс удалён'));
    } catch (e) {
      notify('err', String(e));
    }
  };

  // Row CRUD actions
  const openAddRow = () => {
    if (!activeTableSchema) return;
    const init: Record<string, { value: string; isNull: boolean }> = {};
    for (const c of activeTableSchema.columns) {
      init[c.name] = { value: '', isNull: false };
    }
    setNewRowValues(init);
    setAddRowOpen(true);
  };

  const handleInsertRow = async () => {
    if (!selectedTable || !activeTableSchema) return;
    const payload: Record<string, unknown> = {};
    for (const c of activeTableSchema.columns) {
      const entry = newRowValues[c.name];
      if (!entry) continue;
      if (entry.isNull) {
        payload[c.name] = null;
      } else if (entry.value.trim() !== '') {
        payload[c.name] = parseTypedInput(entry.value, c.colType);
      } else if (!c.pk && c.defaultValue === null && c.notNull) {
        payload[c.name] = '';
      }
    }
    try {
      await invoke<number>('db_insert_row', {
        projectId,
        dbName: activeDb,
        table: selectedTable,
        values: payload,
      });
      setAddRowOpen(false);
      await loadTables(activeDb, selectedTable);
      await loadRows();
      notify('ok', t(lang, 'Запись добавлена'));
    } catch (e) {
      notify('err', String(e));
    }
  };

  const commitCellEdit = async () => {
    if (!editingCell || !rowResult || !selectedTable || !activeTableSchema) return;
    const rid = rowResult.rowids[editingCell.rowIdx];
    const colName = rowResult.columns[editingCell.colIdx];
    if (rid === null || rid === undefined || !colName) {
      setEditingCell(null);
      return;
    }
    const colMeta = activeTableSchema.columns.find((c) => c.name === colName);
    const val = editingCell.isNull ? null : parseTypedInput(editingCell.draft, colMeta?.colType || 'TEXT');
    try {
      await invoke('db_update_cell', {
        projectId,
        dbName: activeDb,
        table: selectedTable,
        rowid: rid,
        column: colName,
        value: val,
      });
      setEditingCell(null);
      await loadRows();
    } catch (e) {
      notify('err', String(e));
    }
  };

  const handleDeleteSelectedRows = async () => {
    if (!selectedTable || selectedRowids.size === 0) return;
    if (!(await showConfirm(
      t(lang, 'Удалить выбранные записи ({n})?', { n: selectedRowids.size }),
      undefined,
      { danger: true, confirmLabel: t(lang, 'Удалить') },
    ))) return;
    try {
      await invoke<number>('db_delete_rows', {
        projectId,
        dbName: activeDb,
        table: selectedTable,
        rowids: [...selectedRowids],
      });
      await loadTables(activeDb, selectedTable);
      await loadRows();
      notify('ok', t(lang, 'Удалено записей: {n}', { n: selectedRowids.size }));
    } catch (e) {
      notify('err', String(e));
    }
  };

  // SQL execution
  const runSql = async (overrideSql?: string) => {
    const code = (overrideSql ?? sqlText).trim();
    if (!code || !activeDb) return;
    setBusy(true);
    setSqlError(null);
    try {
      const res = await invoke<SqlExecResult>('db_execute_sql', {
        projectId,
        dbName: activeDb,
        sql: code,
      });
      setSqlResult(res);
      const nextHist = [code, ...sqlHistory.filter((x) => x !== code)].slice(0, 30);
      setSqlHistory(nextHist);
      saveSqlHistory(nextHist);
      if (res.schemaChanged) {
        await loadTables(activeDb);
        await loadDatabases(activeDb);
      } else {
        await loadTables(activeDb, selectedTable);
      }
    } catch (e) {
      setSqlError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleImportCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeDb) return;
    try {
      const raw = await file.text();
      const parsed = parseCsvRows(raw);
      if (parsed.length < 2) {
        notify('err', t(lang, 'CSV-файл должен содержать строку заголовков и минимум одну строку данных.'));
        return;
      }
      const baseName = file.name.replace(/\.csv$/i, '').replace(/[^\w]+/g, '_').replace(/^(\d)/, 't_$1') || 'imported_csv';
      const tableName = (await showPrompt(t(lang, 'Имя новой таблицы для импорта CSV'), baseName))?.trim();
      if (!tableName) return;
      const seenCols = new Map<string, number>();
      const headers = parsed[0].map((h, i) => {
        const base = h.trim().replace(/[^\p{L}\p{N}_]+/gu, '_').replace(/^_+|_+$/g, '') || `col_${i + 1}`;
        const key = base.toLowerCase();
        const cnt = (seenCols.get(key) ?? 0) + 1;
        seenCols.set(key, cnt);
        return cnt === 1 ? base : `${base}_${cnt}`;
      });
      const MAX_CSV_ROWS = 10000;
      const totalCsvRows = parsed.length - 1;
      const dataRows = parsed.slice(1, MAX_CSV_ROWS + 1);
      const colTypes = headers.map((_, ci) => {
        const vals = dataRows.map((r) => (r[ci] ?? '').trim()).filter(Boolean);
        if (vals.length === 0) return 'TEXT';
        if (vals.every((v) => /^-?\d+$/.test(v))) return 'INTEGER';
        if (vals.every((v) => /^-?\d+(?:\.\d+)?$/.test(v))) return 'REAL';
        return 'TEXT';
      });
      const qId = (s: string) => `"${s.replace(/"/g, '""')}"`;
      const qVal = (v: string, tp: string) => {
        const trimmed = v.trim();
        if (!trimmed) return 'NULL';
        if (tp === 'INTEGER' || tp === 'REAL') return Number.isFinite(Number(trimmed)) ? trimmed : 'NULL';
        return `'${trimmed.replace(/'/g, "''")}'`;
      };
      const createSql = `CREATE TABLE ${qId(tableName)} (\n  ${headers.map((h, i) => `${qId(h)} ${colTypes[i]}`).join(',\n  ')}\n);`;
      const inserts = dataRows
        .map((r) => `INSERT INTO ${qId(tableName)} (${headers.map(qId).join(', ')}) VALUES (${headers.map((_, i) => qVal(r[i] ?? '', colTypes[i])).join(', ')});`)
        .join('\n');
      setBusy(true);
      await invoke<SqlExecResult>('db_execute_sql', {
        projectId,
        dbName: activeDb,
        sql: `BEGIN TRANSACTION;\n${createSql}\n${inserts}\nCOMMIT;`,
      });
      await loadTables(activeDb, tableName);
      setSelectedTable(tableName);
      setTab('data');
      notify(
        'ok',
        totalCsvRows > MAX_CSV_ROWS
          ? t(lang, 'Импортировано CSV: {n} строк в «{table}» (обрезано из {total})', { n: dataRows.length, table: tableName, total: totalCsvRows })
          : t(lang, 'Импортировано CSV: {n} строк в «{table}»', { n: dataRows.length, table: tableName }),
      );
    } catch (err) {
      notify('err', String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveQueryBookmark = async () => {
    const code = sqlText.trim();
    if (!code) return;
    const name = (await showPrompt(t(lang, 'Название закладки SQL'), code.slice(0, 32)))?.trim();
    if (!name) return;
    const next = [{ name, sql: code }, ...savedQueries.filter((q) => q.name !== name)].slice(0, 30);
    setSavedQueries(next);
    try { localStorage.setItem('ketharune.sqlBookmarks.v1', JSON.stringify(next)); } catch { /* ignore */ }
  };

  const insertSnippet = (kind: string) => {
    const tbl = selectedTable || 'notes';
    const map: Record<string, string> = {
      select: `SELECT * FROM "${tbl}" LIMIT 50;`,
      create: `CREATE TABLE items (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  name TEXT NOT NULL,\n  category TEXT DEFAULT 'general',\n  power INTEGER DEFAULT 0\n);`,
      alter: `ALTER TABLE "${tbl}" ADD COLUMN extra_note TEXT DEFAULT '';`,
      insert: `INSERT INTO "${tbl}" DEFAULT VALUES;`,
      update: `UPDATE "${tbl}" SET column_name = 'value' WHERE rowid = 1;`,
      join: `SELECT d.title, d.status, d.words\nFROM documents d\nWHERE d.words > 0\nORDER BY d.words DESC;`,
      group: `SELECT status, COUNT(*) AS scenes, SUM(words) AS total_words\nFROM documents\nGROUP BY status\nORDER BY total_words DESC;`,
    };
    if (map[kind]) {
      setSqlText(map[kind]);
      setTab('sql');
    }
  };

  const totalPages = rowResult ? Math.max(1, Math.ceil(rowResult.total / PAGE_SIZE)) : 1;
  const isView = activeTableSchema?.kind === 'view';

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-paper dark:bg-dark-bg">
      {/* Top Studio Bar */}
      <div className="px-3 py-2 border-b border-border-light dark:border-dark-border bg-paper-surface/60 dark:bg-dark-surface/60 flex items-center gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          <Database className="w-4 h-4 text-accent dark:text-dark-accent" />
          <select
            value={activeDb}
            onChange={(e) => setActiveDb(e.target.value)}
            className="input text-xs w-auto py-1 font-medium"
            title={t(lang, 'Выбор базы данных')}
          >
            {databases.map((db) => (
              <option key={db.name} value={db.name}>
                {db.name}.db ({db.tableCount} · {formatBytes(db.sizeBytes)})
              </option>
            ))}
          </select>
        </div>

        <button onClick={handleCreateDb} className="text-xs px-2 py-1 rounded bg-accent/10 text-accent dark:text-dark-accent hover:bg-accent/20 flex items-center gap-1">
          <Plus className="w-3.5 h-3.5" /> {t(lang, 'Новая БД')}
        </button>
        <button onClick={handleRenameDb} title={t(lang, 'Переименовать БД')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary">
          <Pencil className="w-3.5 h-3.5" />
        </button>
        {databases.length > 1 && (
          <button onClick={handleDeleteDb} title={t(lang, 'Удалить БД')} className="p-1.5 rounded hover:bg-red-500/10 text-red-500">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}

        <div className="w-px h-5 bg-border-light dark:bg-dark-border mx-0.5" />

        <button
          onClick={handleSyncProject}
          disabled={busy}
          title={t(lang, 'Загрузить документы, персонажей, локации, артефакты и источники проекта в SQL-таблицы')}
          className="text-xs px-2.5 py-1 rounded border border-border-light dark:border-dark-border hover:border-accent flex items-center gap-1.5 disabled:opacity-50"
        >
          <FolderSync className="w-3.5 h-3.5 text-accent dark:text-dark-accent" />
          <span>{t(lang, 'Синхронизировать проект')}</span>
        </button>

        <button onClick={handleExportSql} title={t(lang, 'Экспорт SQL-дампа')} className="text-xs px-2 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-1">
          <Download className="w-3.5 h-3.5" /> {t(lang, 'Экспорт SQL')}
        </button>
        <button onClick={() => sqlFileInputRef.current?.click()} title={t(lang, 'Импорт SQL-скрипта')} className="text-xs px-2 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-1">
          <Upload className="w-3.5 h-3.5" /> {t(lang, 'Импорт SQL')}
        </button>
        <input ref={sqlFileInputRef} type="file" accept=".sql,.txt" className="hidden" onChange={handleImportSqlFile} />
        <button onClick={() => csvFileInputRef.current?.click()} title={t(lang, 'Импорт таблицы из CSV')} className="text-xs px-2 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-1">
          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> {t(lang, 'Импорт CSV')}
        </button>
        <input ref={csvFileInputRef} type="file" accept=".csv" className="hidden" onChange={handleImportCsvFile} />

        <button
          onClick={() => { void loadDatabases(activeDb); void loadTables(activeDb, selectedTable); if (tab === 'data') void loadRows(); }}
          title={t(lang, 'Обновить')}
          className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary ml-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {statusMsg && (
        <div className={`px-3 py-1.5 text-xs flex items-center justify-between border-b ${statusMsg.kind === 'err' ? 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'}`}>
          <span className="truncate">{statusMsg.text}</span>
          <button onClick={() => setStatusMsg(null)} className="ml-2"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* Main Split Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Schema Explorer */}
        <div className="w-60 shrink-0 border-r border-border-light dark:border-dark-border bg-paper-surface/40 dark:bg-dark-surface/40 flex flex-col min-h-0">
          <div className="p-2.5 border-b border-border-light dark:border-dark-border flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-tertiary">{t(lang, 'Таблицы')} ({tables.length})</span>
            <button
              onClick={() => setCreateTableOpen(true)}
              className="text-xs px-2 py-0.5 rounded bg-accent text-white hover:opacity-90 flex items-center gap-1"
            >
              <Plus className="w-3 h-3" /> {t(lang, 'Таблица')}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar p-1.5 space-y-1">
            {tables.length === 0 ? (
              <div className="p-4 text-center text-xs text-ink-tertiary space-y-2">
                <p>{t(lang, 'В этой базе пока нет таблиц.')}</p>
                <p>{t(lang, 'Создайте таблицу вручную, выполните SQL или синхронизируйте проект.')}</p>
              </div>
            ) : (
              tables.map((tb) => {
                const active = tb.name === selectedTable;
                return (
                  <div key={tb.name}>
                    <div
                      onClick={() => setSelectedTable(tb.name)}
                      className={`group flex items-center gap-1.5 px-2 py-1.5 rounded-lg cursor-pointer text-xs transition-colors ${active ? 'bg-accent/15 text-accent dark:text-dark-accent font-medium' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}
                    >
                      {tb.kind === 'view' ? <Eye className="w-3.5 h-3.5 shrink-0 opacity-75" /> : <TableIcon className="w-3.5 h-3.5 shrink-0 opacity-75" />}
                      <span className="flex-1 truncate" data-i18n-ignore>{tb.name}</span>
                      <span className="text-[10px] text-ink-tertiary tabular-nums">{tb.rowCount}</span>
                      {tb.kind === 'table' && (
                        <button
                          onClick={(e) => { e.stopPropagation(); void handleRenameTable(tb.name); }}
                          title={t(lang, 'Переименовать')}
                          className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-paper dark:hover:bg-dark-bg text-ink-secondary"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        onClick={(e) => { e.stopPropagation(); void handleDropTable(tb.name); }}
                        title={t(lang, 'Удалить')}
                        className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-red-500/10 text-red-500"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    {active && tb.columns.length > 0 && (
                      <div className="pl-5 pr-2 py-1 space-y-0.5 border-l border-border-light dark:border-dark-border ml-3 mt-0.5">
                        {tb.columns.map((c) => (
                          <div key={c.name} className="flex items-center justify-between gap-1 text-[11px] text-ink-secondary dark:text-dark-text-secondary">
                            <span className="flex items-center gap-1 truncate" data-i18n-ignore>
                              {c.pk && <KeyRound className="w-2.5 h-2.5 text-amber-500 shrink-0" />}
                              <span className="truncate">{c.name}</span>
                            </span>
                            <span className="text-[10px] font-mono text-ink-tertiary uppercase shrink-0">{c.colType || 'ANY'}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Workspace */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Sub-tabs */}
          <div className="px-3 pt-2 border-b border-border-light dark:border-dark-border flex items-center gap-1 bg-paper-surface/30 dark:bg-dark-surface/30">
            <button
              onClick={() => setTab('data')}
              className={`px-3 py-1.5 text-xs font-medium rounded-t-lg flex items-center gap-1.5 border-b-2 transition-colors ${tab === 'data' ? 'border-accent text-accent dark:text-dark-accent bg-paper dark:bg-dark-bg' : 'border-transparent text-ink-secondary hover:text-ink'}`}
            >
              <TableIcon className="w-3.5 h-3.5" /> {t(lang, 'Данные')}
            </button>
            <button
              onClick={() => setTab('schema')}
              className={`px-3 py-1.5 text-xs font-medium rounded-t-lg flex items-center gap-1.5 border-b-2 transition-colors ${tab === 'schema' ? 'border-accent text-accent dark:text-dark-accent bg-paper dark:bg-dark-bg' : 'border-transparent text-ink-secondary hover:text-ink'}`}
            >
              <Columns className="w-3.5 h-3.5" /> {t(lang, 'Структура')}
            </button>
            <button
              onClick={() => setTab('sql')}
              className={`px-3 py-1.5 text-xs font-medium rounded-t-lg flex items-center gap-1.5 border-b-2 transition-colors ${tab === 'sql' ? 'border-accent text-accent dark:text-dark-accent bg-paper dark:bg-dark-bg' : 'border-transparent text-ink-secondary hover:text-ink'}`}
            >
              <Terminal className="w-3.5 h-3.5" /> {t(lang, 'SQL-редактор')}
            </button>
            <button
              onClick={() => setTab('er')}
              className={`px-3 py-1.5 text-xs font-medium rounded-t-lg flex items-center gap-1.5 border-b-2 transition-colors ${tab === 'er' ? 'border-accent text-accent dark:text-dark-accent bg-paper dark:bg-dark-bg' : 'border-transparent text-ink-secondary hover:text-ink'}`}
            >
              <Network className="w-3.5 h-3.5" /> {t(lang, 'ER-схема')}
            </button>
            {selectedTable && (
              <span className="ml-auto text-[11px] text-ink-tertiary pb-1 font-mono" data-i18n-ignore>
                {activeDb}.db / {selectedTable}
              </span>
            )}
          </div>

          {/* TAB 1: DATA GRID */}
          {tab === 'data' && (
            <div className="flex-1 flex flex-col min-h-0">
              {!activeTableSchema ? (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-ink-secondary space-y-3">
                  <Database className="w-10 h-10 opacity-40" />
                  <div className="text-sm font-medium">{t(lang, 'Выберите или создайте таблицу')}</div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setCreateTableOpen(true)} className="btn btn-primary text-xs px-3 py-1.5">
                      {t(lang, 'Создать таблицу')}
                    </button>
                    <button onClick={handleSyncProject} className="btn btn-secondary text-xs px-3 py-1.5">
                      {t(lang, 'Синхронизировать проект')}
                    </button>
                    <button onClick={() => setTab('sql')} className="btn btn-secondary text-xs px-3 py-1.5">
                      {t(lang, 'Открыть SQL-редактор')}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="p-2.5 border-b border-border-light dark:border-dark-border flex items-center gap-2 flex-wrap">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-2 top-2 text-ink-tertiary" />
                      <input
                        value={search}
                        onChange={(e) => { setSearch(e.target.value); setPage(0); }}
                        placeholder={t(lang, 'Фильтр по всем полям...')}
                        className="input text-xs pl-7 w-52"
                      />
                    </div>
                    {!isView && (
                      <button onClick={openAddRow} className="text-xs px-2.5 py-1.5 rounded bg-accent text-white hover:opacity-90 flex items-center gap-1">
                        <Plus className="w-3.5 h-3.5" /> {t(lang, 'Добавить запись')}
                      </button>
                    )}
                    {selectedRowids.size > 0 && !isView && (
                      <button onClick={handleDeleteSelectedRows} className="text-xs px-2.5 py-1.5 rounded bg-red-500/10 text-red-500 hover:bg-red-500/20 flex items-center gap-1">
                        <Trash2 className="w-3.5 h-3.5" /> {t(lang, 'Удалить ({n})', { n: selectedRowids.size })}
                      </button>
                    )}
                    {rowResult && rowResult.rows.length > 0 && (
                      <button
                        onClick={() => downloadTextFile(`${selectedTable}.csv`, rowsToCsv(rowResult.columns, rowResult.rows), 'text/csv;charset=utf-8')}
                        className="text-xs px-2 py-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" /> CSV
                      </button>
                    )}
                    <div className="flex-1" />
                    {rowResult && (
                      <div className="flex items-center gap-2 text-xs text-ink-tertiary">
                        <span>{t(lang, 'Записей: {n}', { n: rowResult.total })}</span>
                        <button disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} className="p-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated disabled:opacity-30">
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="tabular-nums">{page + 1} / {totalPages}</span>
                        <button disabled={page + 1 >= totalPages} onClick={() => setPage((p) => p + 1)} className="p-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated disabled:opacity-30">
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Inline Add Row Bar */}
                  {addRowOpen && (
                    <div className="p-3 border-b border-border-light dark:border-dark-border bg-accent/5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">{t(lang, 'Новая запись в «{table}»', { table: selectedTable })}</span>
                        <button onClick={() => setAddRowOpen(false)}><X className="w-3.5 h-3.5" /></button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {activeTableSchema.columns.map((c) => {
                          const st = newRowValues[c.name] ?? { value: '', isNull: false };
                          return (
                            <div key={c.name} className="space-y-0.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-medium truncate" data-i18n-ignore>
                                  {c.name} <span className="text-ink-tertiary font-mono text-[10px]">{c.colType}</span>
                                </span>
                                <label className="flex items-center gap-1 text-[10px] text-ink-tertiary cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={st.isNull}
                                    onChange={(e) => setNewRowValues((prev) => ({ ...prev, [c.name]: { ...st, isNull: e.target.checked } }))}
                                  />
                                  NULL
                                </label>
                              </div>
                              <input
                                value={st.value}
                                disabled={st.isNull}
                                onChange={(e) => setNewRowValues((prev) => ({ ...prev, [c.name]: { ...st, value: e.target.value } }))}
                                placeholder={c.pk ? 'AUTO / PK' : c.defaultValue !== null ? `DEFAULT ${c.defaultValue}` : ''}
                                className="input text-xs py-1 disabled:opacity-40"
                              />
                            </div>
                          );
                        })}
                      </div>
                      <div className="flex justify-end gap-2">
                        <button onClick={() => setAddRowOpen(false)} className="text-xs px-2.5 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">{t(lang, 'Отмена')}</button>
                        <button onClick={handleInsertRow} className="btn btn-primary text-xs px-3 py-1">{t(lang, 'Сохранить запись')}</button>
                      </div>
                    </div>
                  )}

                  {/* Data Table */}
                  <div className="flex-1 overflow-auto custom-scrollbar">
                    {rowResult && (
                      <table className="w-full text-xs border-collapse">
                        <thead className="sticky top-0 bg-paper-surface dark:bg-dark-surface z-10">
                          <tr className="text-left text-ink-secondary dark:text-dark-text-secondary">
                            {rowResult.hasRowid && !isView && (
                              <th className="p-2 w-8 border-b border-border-light dark:border-dark-border">
                                <input
                                  type="checkbox"
                                  checked={rowResult.rows.length > 0 && selectedRowids.size === rowResult.rowids.filter((r): r is number => r !== null).length}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedRowids(new Set(rowResult.rowids.filter((r): r is number => r !== null)));
                                    } else {
                                      setSelectedRowids(new Set());
                                    }
                                  }}
                                />
                              </th>
                            )}
                            {rowResult.columns.map((col) => (
                              <th key={col} className="p-2 border-b border-border-light dark:border-dark-border whitespace-nowrap">
                                <button
                                  onClick={() => {
                                    if (sortCol === col) setSortAsc((v) => !v);
                                    else { setSortCol(col); setSortAsc(true); }
                                  }}
                                  className="flex items-center gap-1 hover:text-ink dark:hover:text-dark-text font-medium"
                                  data-i18n-ignore
                                >
                                  <span>{col}</span>
                                  <ArrowUpDown className={`w-3 h-3 ${sortCol === col ? 'text-accent dark:text-dark-accent' : 'opacity-40'}`} />
                                </button>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {rowResult.rows.map((row, rIdx) => {
                            const rid = rowResult.rowids[rIdx];
                            const checked = rid !== null && rid !== undefined && selectedRowids.has(rid);
                            return (
                              <tr key={rid ?? rIdx} className={`hover:bg-paper-elevated/60 dark:hover:bg-dark-elevated/60 ${checked ? 'bg-accent/5' : ''}`}>
                                {rowResult.hasRowid && !isView && (
                                  <td className="p-2 border-b border-border-light/60 dark:border-dark-border/60">
                                    {rid !== null && rid !== undefined && (
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => setSelectedRowids((prev) => {
                                          const next = new Set(prev);
                                          if (next.has(rid)) next.delete(rid);
                                          else next.add(rid);
                                          return next;
                                        })}
                                      />
                                    )}
                                  </td>
                                )}
                                {row.map((cell, cIdx) => {
                                  const isEditing = editingCell?.rowIdx === rIdx && editingCell?.colIdx === cIdx;
                                  const canEdit = rowResult.hasRowid && !isView && rid !== null && rid !== undefined;
                                  return (
                                    <td
                                      key={cIdx}
                                      onDoubleClick={() => {
                                        if (!canEdit) return;
                                        setEditingCell({
                                          rowIdx: rIdx,
                                          colIdx: cIdx,
                                          draft: cell === null || cell === undefined ? '' : String(cell),
                                          isNull: cell === null || cell === undefined,
                                        });
                                      }}
                                      title={canEdit ? t(lang, 'Двойной клик для редактирования') : undefined}
                                      className="p-2 border-b border-border-light/60 dark:border-dark-border/60 max-w-[320px]"
                                    >
                                      {isEditing ? (
                                        <div className="flex items-center gap-1">
                                          <input
                                            autoFocus
                                            disabled={editingCell.isNull}
                                            value={editingCell.draft}
                                            onChange={(e) => setEditingCell({ ...editingCell, draft: e.target.value })}
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter') { e.preventDefault(); void commitCellEdit(); }
                                              if (e.key === 'Escape') setEditingCell(null);
                                            }}
                                            className="input text-xs py-0.5 px-1.5 flex-1 min-w-[80px] disabled:opacity-40"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => setEditingCell({ ...editingCell, isNull: !editingCell.isNull })}
                                            className={`px-1 py-0.5 rounded text-[10px] font-mono ${editingCell.isNull ? 'bg-accent text-white' : 'bg-paper-elevated dark:bg-dark-elevated'}`}
                                          >
                                            NULL
                                          </button>
                                          <button type="button" onClick={() => void commitCellEdit()} className="p-0.5 text-emerald-600"><Check className="w-3.5 h-3.5" /></button>
                                          <button type="button" onClick={() => setEditingCell(null)} className="p-0.5 text-ink-tertiary"><X className="w-3.5 h-3.5" /></button>
                                        </div>
                                      ) : cell === null || cell === undefined ? (
                                        <span className="italic text-ink-tertiary font-mono text-[11px]">NULL</span>
                                      ) : (
                                        <span className="block truncate" data-i18n-ignore>{String(cell)}</span>
                                      )}
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                          {rowResult.rows.length === 0 && (
                            <tr>
                              <td colSpan={rowResult.columns.length + 1} className="p-8 text-center text-ink-tertiary">
                                {t(lang, 'Таблица пуста. Добавьте первую запись или выполните INSERT в SQL-редакторе.')}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 2: SCHEMA EDITOR */}
          {tab === 'schema' && (
            <div className="flex-1 overflow-auto custom-scrollbar p-4 space-y-5">
              {!activeTableSchema ? (
                <div className="text-center text-xs text-ink-tertiary p-8">{t(lang, 'Выберите таблицу слева, чтобы настроить её структуру.')}</div>
              ) : (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-sm font-semibold">{t(lang, 'Столбцы таблицы')} <span className="font-mono text-accent dark:text-dark-accent" data-i18n-ignore>{activeTableSchema.name}</span></h3>
                      {!isView && (
                        <button onClick={() => void handleRenameTable(activeTableSchema.name)} className="text-xs px-2 py-1 rounded border border-border-light dark:border-dark-border hover:border-accent">
                          {t(lang, 'Переименовать таблицу')}
                        </button>
                      )}
                    </div>

                    <table className="w-full text-xs border border-border-light dark:border-dark-border rounded-lg overflow-hidden">
                      <thead className="bg-paper-surface dark:bg-dark-surface text-left text-ink-secondary">
                        <tr>
                          <th className="p-2">{t(lang, 'Имя')}</th>
                          <th className="p-2">{t(lang, 'Тип')}</th>
                          <th className="p-2">PK</th>
                          <th className="p-2">NOT NULL</th>
                          <th className="p-2">{t(lang, 'По умолчанию')}</th>
                          {!isView && <th className="p-2">{t(lang, 'Действие')}</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {activeTableSchema.columns.map((c) => (
                          <tr key={c.name} className="border-t border-border-light dark:border-dark-border">
                            <td className="p-2 font-mono font-medium" data-i18n-ignore>{c.name}</td>
                            <td className="p-2 font-mono text-ink-secondary">{c.colType || 'ANY'}</td>
                            <td className="p-2">{c.pk ? <KeyRound className="w-3.5 h-3.5 text-amber-500" /> : '—'}</td>
                            <td className="p-2">{c.notNull ? '✓' : '—'}</td>
                            <td className="p-2 font-mono text-ink-tertiary">{c.defaultValue ?? 'NULL'}</td>
                            {!isView && (
                              <td className="p-2">
                                <div className="flex items-center gap-2">
                                  <button onClick={() => void handleRenameColumn(c.name)} className="text-accent dark:text-dark-accent hover:underline">{t(lang, 'Переименовать')}</button>
                                  <button onClick={() => void handleDropColumn(c.name)} className="text-red-500 hover:underline">{t(lang, 'Удалить')}</button>
                                </div>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {!isView && (
                      <div className="mt-3 p-3 rounded-lg bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border flex items-center gap-2 flex-wrap">
                        <input
                          value={addColName}
                          onChange={(e) => setAddColName(e.target.value)}
                          placeholder={t(lang, 'Имя нового столбца')}
                          className="input text-xs w-44"
                        />
                        <select value={addColType} onChange={(e) => setAddColType(e.target.value)} className="input text-xs w-auto font-mono">
                          {COL_TYPES.map((ct) => <option key={ct} value={ct}>{ct}</option>)}
                        </select>
                        <input
                          value={addColDefault}
                          onChange={(e) => setAddColDefault(e.target.value)}
                          placeholder={t(lang, 'Значение по умолчанию')}
                          className="input text-xs w-40"
                        />
                        <label className="flex items-center gap-1 text-xs">
                          <input type="checkbox" checked={addColNotNull} onChange={(e) => setAddColNotNull(e.target.checked)} />
                          NOT NULL
                        </label>
                        <button onClick={handleAddColumn} disabled={!addColName.trim()} className="btn btn-primary text-xs px-3 py-1 disabled:opacity-40">
                          + {t(lang, 'Добавить столбец')}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Indexes */}
                  {!isView && (
                    <div>
                      <h3 className="text-sm font-semibold mb-2">{t(lang, 'Индексы')}</h3>
                      {activeTableSchema.indexes.length === 0 ? (
                        <div className="text-xs text-ink-tertiary mb-2">{t(lang, 'Индексы не созданы')}</div>
                      ) : (
                        <div className="space-y-1 mb-2">
                          {activeTableSchema.indexes.map((ix) => (
                            <div key={ix.name} className="flex items-center justify-between px-3 py-1.5 rounded bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border text-xs">
                              <span className="font-mono" data-i18n-ignore>
                                {ix.name} ({ix.columns.join(', ')}) {ix.unique && <span className="text-accent ml-1">UNIQUE</span>}
                              </span>
                              {!ix.name.startsWith('sqlite_autoindex') && (
                                <button onClick={() => void handleDropIndex(ix.name)} className="text-red-500 text-[11px] hover:underline">{t(lang, 'Удалить')}</button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="flex items-center gap-2 flex-wrap">
                        <input value={idxName} onChange={(e) => setIdxName(e.target.value)} placeholder="idx_name" className="input text-xs w-40 font-mono" />
                        <select value={idxCol} onChange={(e) => setIdxCol(e.target.value)} className="input text-xs w-auto font-mono">
                          {activeTableSchema.columns.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                        </select>
                        <label className="flex items-center gap-1 text-xs">
                          <input type="checkbox" checked={idxUnique} onChange={(e) => setIdxUnique(e.target.checked)} />
                          UNIQUE
                        </label>
                        <button onClick={handleCreateIndex} disabled={!idxName.trim() || !idxCol} className="btn btn-secondary text-xs px-2.5 py-1 disabled:opacity-40">
                          + {t(lang, 'Создать индекс')}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Raw DDL */}
                  <div>
                    <h3 className="text-sm font-semibold mb-1.5">SQL DDL</h3>
                    <pre className="p-3 rounded-lg bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border text-xs font-mono overflow-x-auto whitespace-pre-wrap">
                      {activeTableSchema.sql || '—'}
                    </pre>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 3: SQL CONSOLE */}
          {tab === 'sql' && (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="p-2.5 border-b border-border-light dark:border-dark-border flex items-center gap-1.5 flex-wrap">
                <button
                  onClick={() => void runSql()}
                  disabled={busy}
                  className="btn btn-primary text-xs px-3 py-1.5 flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" /> {t(lang, 'Выполнить SQL')} (Ctrl+Enter)
                </button>
                <div className="w-px h-5 bg-border-light dark:bg-dark-border mx-1" />
                {(['select', 'create', 'alter', 'insert', 'update', 'join', 'group'] as const).map((k) => (
                  <button
                    key={k}
                    onClick={() => insertSnippet(k)}
                    className="px-2 py-1 rounded text-[11px] font-mono bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/15 hover:text-accent dark:hover:text-dark-accent uppercase"
                  >
                    {k}
                  </button>
                ))}
                <button onClick={() => setSqlText('')} className="px-2 py-1 rounded text-xs text-ink-tertiary hover:text-red-500">
                  {t(lang, 'Очистить')}
                </button>
                <button onClick={() => void handleSaveQueryBookmark()} className="px-2 py-1 rounded text-xs hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-1" title={t(lang, 'Сохранить запрос в закладки')}>
                  <Bookmark className="w-3.5 h-3.5 text-amber-500" /> {t(lang, 'Сохранить')}
                </button>
                <div ref={bookmarksRef} className="relative">
                  <button
                    onClick={() => { setHistoryOpen(false); setBookmarksOpen((v) => !v); }}
                    className="px-2 py-1 rounded text-xs hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-1"
                  >
                    {t(lang, 'Закладки')} ({savedQueries.length})
                  </button>
                  {bookmarksOpen && (
                    <div className="keth-popover absolute right-0 mt-1 w-80 max-w-[calc(100vw-16px)] max-h-64 overflow-auto custom-scrollbar rounded-lg border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface shadow-xl z-20 p-1 space-y-1">
                      {savedQueries.length === 0 ? (
                        <div className="p-2 text-xs text-ink-tertiary">{t(lang, 'Закладок пока нет')}</div>
                      ) : (
                        savedQueries.map((bm, i) => (
                          <div key={i} className="flex items-start gap-1 p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">
                            <button
                              onClick={() => { setSqlText(bm.sql); setBookmarksOpen(false); }}
                              className="flex-1 text-left min-w-0"
                            >
                              <div className="text-xs font-medium truncate">{bm.name}</div>
                              <div className="font-mono text-[10px] text-ink-tertiary truncate">{bm.sql}</div>
                            </button>
                            <button
                              onClick={() => {
                                const next = savedQueries.filter((_, idx) => idx !== i);
                                setSavedQueries(next);
                                try { localStorage.setItem('ketharune.sqlBookmarks.v1', JSON.stringify(next)); } catch { /* ignore */ }
                              }}
                              className="text-red-500 px-1 text-xs"
                            >
                              ✕
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
                <div ref={historyRef} className="relative ml-auto">
                  <button
                    onClick={() => { setBookmarksOpen(false); setHistoryOpen((v) => !v); }}
                    className="px-2 py-1 rounded text-xs hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-1"
                  >
                    <History className="w-3.5 h-3.5" /> {t(lang, 'История')} ({sqlHistory.length})
                  </button>
                  {historyOpen && (
                    <div className="keth-popover absolute right-0 mt-1 w-80 max-w-[calc(100vw-16px)] max-h-64 overflow-auto custom-scrollbar rounded-lg border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface shadow-xl z-20 p-1 space-y-1">
                      {sqlHistory.length === 0 ? (
                        <div className="p-2 text-xs text-ink-tertiary">{t(lang, 'История пуста')}</div>
                      ) : (
                        sqlHistory.map((h, i) => (
                          <button
                            key={i}
                            onClick={() => { setSqlText(h); setHistoryOpen(false); }}
                            className="w-full text-left p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated font-mono text-[11px] line-clamp-2"
                          >
                            {h}
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="p-3 border-b border-border-light dark:border-dark-border bg-paper-surface/30 dark:bg-dark-surface/30">
                <textarea
                  value={sqlText}
                  onChange={(e) => setSqlText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault();
                      void runSql();
                    }
                  }}
                  rows={7}
                  spellCheck={false}
                  placeholder={t(lang, 'Введите один или несколько SQL-запросов (CREATE TABLE, SELECT, INSERT, UPDATE, DELETE, JOIN...)')}
                  className="w-full rounded-lg border border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg p-3 font-mono text-xs leading-relaxed outline-none focus:border-accent resize-y custom-scrollbar"
                />
              </div>

              <div className="flex-1 overflow-auto custom-scrollbar p-3 space-y-4">
                {sqlError && (
                  <div className="p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <pre className="font-mono whitespace-pre-wrap flex-1">{sqlError}</pre>
                  </div>
                )}

                {sqlResult && (
                  <div className="space-y-4">
                    <div className="text-[11px] text-ink-tertiary">
                      {t(lang, 'Выполнено запросов: {n}', { n: sqlResult.statements.length })} · {sqlResult.totalMs.toFixed(1)} ms
                    </div>
                    {sqlResult.statements.map((st, idx) => (
                      <div key={idx} className="rounded-lg border border-border-light dark:border-dark-border overflow-hidden">
                        <div className="px-3 py-1.5 bg-paper-surface dark:bg-dark-surface border-b border-border-light dark:border-dark-border flex items-center justify-between gap-2 text-[11px]">
                          <code className="truncate text-ink-secondary">{st.sql}</code>
                          <div className="flex items-center gap-2 shrink-0 text-ink-tertiary">
                            {st.kind === 'rows' ? (
                              <>
                                <span>{t(lang, 'Строк: {n}', { n: st.rows.length })}{st.truncated ? '+' : ''}</span>
                                {st.rows.length > 0 && (
                                  <button
                                    onClick={() => downloadTextFile(`query_${idx + 1}.csv`, rowsToCsv(st.columns, st.rows), 'text/csv;charset=utf-8')}
                                    className="text-accent dark:text-dark-accent hover:underline"
                                  >
                                    CSV
                                  </button>
                                )}
                              </>
                            ) : (
                              <span className="text-emerald-600 dark:text-emerald-400">{t(lang, 'Затронуто строк: {n}', { n: st.rowsAffected })}</span>
                            )}
                            <span>{st.elapsedMs.toFixed(1)} ms</span>
                          </div>
                        </div>

                        {st.kind === 'rows' && (
                          <div className="overflow-x-auto max-h-80 custom-scrollbar">
                            <table className="w-full text-xs border-collapse">
                              <thead className="bg-paper-elevated/50 dark:bg-dark-elevated/50 sticky top-0">
                                <tr className="text-left">
                                  {st.columns.map((c, ci) => (
                                    <th key={ci} className="p-2 border-b border-border-light dark:border-dark-border font-mono font-medium whitespace-nowrap" data-i18n-ignore>{c}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {st.rows.map((row, ri) => (
                                  <tr key={ri} className="hover:bg-paper-elevated/40 dark:hover:bg-dark-elevated/40">
                                    {row.map((val, ci) => (
                                      <td key={ci} className="p-2 border-b border-border-light/50 dark:border-dark-border/50 max-w-[320px] truncate" data-i18n-ignore>
                                        {val === null || val === undefined ? <span className="italic text-ink-tertiary font-mono text-[11px]">NULL</span> : String(val)}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                                {st.rows.length === 0 && (
                                  <tr><td colSpan={Math.max(1, st.columns.length)} className="p-4 text-center text-ink-tertiary">{t(lang, 'Нет результатов')}</td></tr>
                                )}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: VISUAL ER SCHEMA DIAGRAM */}
          {tab === 'er' && (
            <div className="flex-1 overflow-auto custom-scrollbar p-4">
              {tables.length === 0 ? (
                <div className="h-full flex items-center justify-center text-sm text-ink-tertiary">
                  {t(lang, 'В этой базе пока нет таблиц для построения ER-диаграммы.')}
                </div>
              ) : (() => {
                const colsPerRow = Math.max(2, Math.min(4, Math.ceil(Math.sqrt(tables.length))));
                const cardW = 240;
                const gapX = 56;
                const gapY = 44;
                const positions = new Map<string, { x: number; y: number; h: number }>();
                const rowHeights: number[] = [];
                tables.forEach((tb, idx) => {
                  const r = Math.floor(idx / colsPerRow);
                  const h = 42 + Math.min(10, tb.columns.length) * 20 + 12;
                  rowHeights[r] = Math.max(rowHeights[r] ?? 0, h);
                });
                tables.forEach((tb, idx) => {
                  const r = Math.floor(idx / colsPerRow);
                  const c = idx % colsPerRow;
                  let y = 24;
                  for (let k = 0; k < r; k++) y += rowHeights[k] + gapY;
                  const h = 42 + Math.min(10, tb.columns.length) * 20 + 12;
                  positions.set(tb.name, { x: 24 + c * (cardW + gapX), y, h });
                });
                const totalW = Math.max(600, colsPerRow * (cardW + gapX) + 40);
                const totalH = Math.max(360, rowHeights.reduce((a, b) => a + b + gapY, 40));

                const tableNamesLower = new Map(tables.map((tb) => [tb.name.toLowerCase(), tb.name]));
                const edges: Array<{ from: string; to: string; label: string }> = [];
                for (const tb of tables) {
                  const refMatches = Array.from((tb.sql || '').matchAll(/REFERENCES\s+["`\[]?([\p{L}\p{N}_-]+)["`\]]?/giu));
                  for (const m of refMatches) {
                    const target = tableNamesLower.get(m[1].toLowerCase());
                    if (target && target !== tb.name) edges.push({ from: tb.name, to: target, label: 'FK' });
                  }
                  for (const col of tb.columns) {
                    const m = col.name.toLowerCase().match(/^(.+)_id$/);
                    if (!m) continue;
                    const base = m[1];
                    const target = tableNamesLower.get(base) || tableNamesLower.get(`${base}s`) || tableNamesLower.get(`${base}es`);
                    if (target && target !== tb.name && !edges.some((e) => e.from === tb.name && e.to === target)) {
                      edges.push({ from: tb.name, to: target, label: col.name });
                    }
                  }
                }

                return (
                  <div className="space-y-2">
                    <div className="text-xs text-ink-secondary">
                      {t(lang, 'ER-диаграмма базы')} <b className="font-mono">{activeDb}.db</b>: {tables.length} {t(lang, 'табл.')} · {edges.length} {t(lang, 'связей')}
                    </div>
                    <div className="overflow-auto rounded-xl border border-border-light dark:border-dark-border bg-paper-surface/60 dark:bg-dark-surface/60">
                      <svg width={totalW} height={totalH} className="block">
                        {edges.map((e, i) => {
                          const a = positions.get(e.from);
                          const b = positions.get(e.to);
                          if (!a || !b) return null;
                          const x1 = a.x + cardW / 2, y1 = a.y + a.h / 2;
                          const x2 = b.x + cardW / 2, y2 = b.y + b.h / 2;
                          const mx = (x1 + x2) / 2;
                          return (
                            <g key={i}>
                              <path d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`} fill="none" stroke="#d97706" strokeWidth={2} strokeDasharray="5 3" opacity={0.75} />
                              <text x={mx} y={(y1 + y2) / 2 - 4} textAnchor="middle" fontSize={10} fill="#d97706">{e.label}</text>
                            </g>
                          );
                        })}
                        {tables.map((tb) => {
                          const p = positions.get(tb.name)!;
                          const active = selectedTable === tb.name;
                          return (
                            <g key={tb.name} transform={`translate(${p.x}, ${p.y})`} className="cursor-pointer" onClick={() => { setSelectedTable(tb.name); setTab('data'); }}>
                              <rect width={cardW} height={p.h} rx={10} className="fill-paper dark:fill-dark-bg" stroke={active ? '#d97706' : '#94a3b8'} strokeWidth={active ? 2 : 1} />
                              <rect width={cardW} height={32} rx={10} fill={active ? '#d97706' : '#64748b'} fillOpacity={0.18} />
                              <text x={12} y={20} fontSize={12} fontWeight="bold" className="fill-ink dark:fill-dark-text">{tb.name}</text>
                              <text x={cardW - 10} y={20} textAnchor="end" fontSize={10} className="fill-ink-tertiary">{tb.rowCount}</text>
                              {tb.columns.slice(0, 10).map((col, ci) => (
                                <g key={col.name} transform={`translate(12, ${48 + ci * 20})`}>
                                  <text fontSize={11} className="fill-ink-secondary dark:fill-dark-text-secondary">
                                    {col.pk ? '🔑 ' : ''}{col.name.slice(0, 20)}
                                  </text>
                                  <text x={cardW - 24} textAnchor="end" fontSize={10} fontFamily="monospace" className="fill-ink-tertiary">
                                    {(col.colType || 'ANY').slice(0, 9)}
                                  </text>
                                </g>
                              ))}
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>

      {/* Create Table Modal */}
      {createTableOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setCreateTableOpen(false); }}>
          <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-border-light dark:border-dark-border flex items-center justify-between">
              <h3 className="text-sm font-semibold">{t(lang, 'Новая таблица')}</h3>
              <button onClick={() => setCreateTableOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="flex-1 overflow-auto custom-scrollbar p-4 space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">{t(lang, 'Имя таблицы')}</label>
                <input
                  autoFocus
                  value={newTableName}
                  onChange={(e) => setNewTableName(e.target.value)}
                  placeholder="characters_extra"
                  className="input text-sm font-mono"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium">{t(lang, 'Столбцы')}</span>
                  <button
                    onClick={() => setNewTableCols((prev) => [...prev, { name: '', colType: 'TEXT', notNull: false, primaryKey: false, autoIncrement: false, unique: false, defaultValue: '' }])}
                    className="text-xs px-2 py-0.5 rounded bg-accent/10 text-accent dark:text-dark-accent"
                  >
                    + {t(lang, 'Добавить столбец')}
                  </button>
                </div>

                {newTableCols.map((col, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center text-xs">
                    <input
                      value={col.name}
                      onChange={(e) => setNewTableCols((prev) => prev.map((c, i) => (i === idx ? { ...c, name: e.target.value } : c)))}
                      placeholder={t(lang, 'Имя')}
                      className="input text-xs py-1 col-span-3 font-mono"
                    />
                    <select
                      value={col.colType}
                      onChange={(e) => setNewTableCols((prev) => prev.map((c, i) => (i === idx ? { ...c, colType: e.target.value } : c)))}
                      className="input text-xs py-1 col-span-2 font-mono"
                    >
                      {COL_TYPES.map((ct) => <option key={ct} value={ct}>{ct}</option>)}
                    </select>
                    <input
                      value={col.defaultValue}
                      onChange={(e) => setNewTableCols((prev) => prev.map((c, i) => (i === idx ? { ...c, defaultValue: e.target.value } : c)))}
                      placeholder="DEFAULT"
                      className="input text-xs py-1 col-span-2 font-mono"
                    />
                    <label className="col-span-1 flex items-center gap-0.5 justify-center" title="PRIMARY KEY">
                      <input type="checkbox" checked={col.primaryKey} onChange={(e) => setNewTableCols((prev) => prev.map((c, i) => (i === idx ? { ...c, primaryKey: e.target.checked } : c)))} />
                      <span className="text-[10px]">PK</span>
                    </label>
                    <label className="col-span-1 flex items-center gap-0.5 justify-center" title="AUTOINCREMENT">
                      <input type="checkbox" checked={col.autoIncrement} disabled={!col.primaryKey || col.colType !== 'INTEGER'} onChange={(e) => setNewTableCols((prev) => prev.map((c, i) => (i === idx ? { ...c, autoIncrement: e.target.checked } : c)))} />
                      <span className="text-[10px]">AI</span>
                    </label>
                    <label className="col-span-1 flex items-center gap-0.5 justify-center" title="NOT NULL">
                      <input type="checkbox" checked={col.notNull} onChange={(e) => setNewTableCols((prev) => prev.map((c, i) => (i === idx ? { ...c, notNull: e.target.checked } : c)))} />
                      <span className="text-[10px]">NN</span>
                    </label>
                    <label className="col-span-1 flex items-center gap-0.5 justify-center" title="UNIQUE">
                      <input type="checkbox" checked={col.unique} onChange={(e) => setNewTableCols((prev) => prev.map((c, i) => (i === idx ? { ...c, unique: e.target.checked } : c)))} />
                      <span className="text-[10px]">UQ</span>
                    </label>
                    <button
                      onClick={() => setNewTableCols((prev) => prev.filter((_, i) => i !== idx))}
                      disabled={newTableCols.length <= 1}
                      className="col-span-1 p-1 text-red-500 hover:bg-red-500/10 rounded disabled:opacity-30 justify-self-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <div className="text-[11px] font-medium text-ink-tertiary mb-1">{t(lang, 'Предпросмотр SQL')}</div>
                <pre className="p-2.5 rounded-lg bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border text-[11px] font-mono overflow-x-auto whitespace-pre-wrap">
                  {buildCreateTableSql(newTableName, newTableCols)}
                </pre>
              </div>
            </div>
            <div className="px-4 py-2.5 border-t border-border-light dark:border-dark-border flex justify-end gap-2">
              <button onClick={() => setCreateTableOpen(false)} className="px-3 py-1.5 rounded text-xs hover:bg-paper-elevated dark:hover:bg-dark-elevated">{t(lang, 'Отмена')}</button>
              <button onClick={handleCreateTable} className="btn btn-primary text-xs px-4 py-1.5">{t(lang, 'Создать таблицу')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
