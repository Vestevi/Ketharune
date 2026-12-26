import { useEffect, useMemo, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import {
  ZoomIn, ZoomOut, RotateCw, Maximize2, ExternalLink, Download, Code2, Eye,
  File, FileArchive, FileAudio, FileCode, FileImage, FileSpreadsheet, FileText, FileVideo,
  Grid, AlertCircle, CheckCircle2, WrapText, Loader2, Database, Type, Binary, Search,
} from 'lucide-react';
import type { Node } from '../types';
import { useStore } from '../store/useStore';
import {
  ARCHIVE_EXTS,
  FONT_EXTS,
  SPREADSHEET_EXTS,
  base64ToUint8Array,
  classifyExtension,
  displayFileName,
  formatFileSize,
  getNodeFileExt,
  getNodeMediaKind,
  isBinaryMediaNode,
  splitTitleAndExt,
} from '../utils/fileTypes';
import { displayTitle } from '../utils/nodes';
import { t } from '../i18n';
import { showAlert } from '../utils/dialog';
import { CanvasEditor } from './CanvasEditor';
import { CrystalTabRail } from './CrystalTabRail';

interface Props {
  node: Node;
}

interface SheetPreview {
  name: string;
  rows: string[][];
}

interface ArchiveEntryInfo {
  name: string;
  size: number;
  compressedSize: number;
  isDir: boolean;
}

interface DbTablePreview {
  name: string;
  columns: string[];
  rowCount: number;
  rows: string[][];
}

interface HexRow {
  offset: string;
  hex: string;
  ascii: string;
}

interface AssetInspection {
  fileSize: number;
  detectedFormat: string;
  isMostlyText: boolean;
  extractedKind: string;
  extractedText: string;
  tableSheets: SheetPreview[];
  archiveEntries: ArchiveEntryInfo[];
  dbTables: DbTablePreview[];
  hexPreview: HexRow[];
  printableStrings: string[];
}

type InspectTab = 'content' | 'archive' | 'hex' | 'strings';

function parseCsvRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      if (rows.length >= 250) break;
    } else if (ch !== '\r') {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export function UniversalFileViewer({ node }: Props) {
  const projectId = useStore((s) => s.currentProject?.id ?? null);
  const updateNode = useStore((s) => s.updateNode);
  const lang = useStore((s) => s.language);

  const ext = getNodeFileExt(node);
  const mediaKind = getNodeMediaKind(node);
  const isBinary = isBinaryMediaNode(node);
  const isFont = isBinary && FONT_EXTS.has(ext);
  const mime = node.mimeType || classifyExtension(ext).mimeType;
  const fullName = displayFileName(node, lang);

  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [fontFamily, setFontFamily] = useState<string | null>(null);
  const [fontSample, setFontSample] = useState('Съешь ещё этих мягких французских булок — The quick brown fox jumps over the lazy dog 0123456789');
  const [inspection, setInspection] = useState<AssetInspection | null>(null);
  const [inspectTab, setInspectTab] = useState<InspectTab>('content');
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [activeDbIdx, setActiveDbIdx] = useState(0);
  const [archiveQuery, setArchiveQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const audioElRef = useRef<HTMLAudioElement>(null);
  const videoElRef = useRef<HTMLVideoElement>(null);
  const [checker, setChecker] = useState(true);
  const [imgDims, setImgDims] = useState<{ w: number; h: number } | null>(null);
  const [mediaSpeed, setMediaSpeed] = useState(1);
  const [mode, setMode] = useState<'source' | 'preview'>(() => {
    if (ext === 'canvas' || ext === 'svg' || ext === 'csv' || ext === 'tsv' || ext === 'html' || ext === 'htm') return 'preview';
    return 'source';
  });
  const [wordWrap, setWordWrap] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(fullName);

  useEffect(() => {
    setNameDraft(fullName);
    setEditingName(false);
    setZoom(1);
    setRotation(0);
    setImgDims(null);
    setLoadError('');
    setActiveSheetIdx(0);
    setActiveDbIdx(0);
    setArchiveQuery('');
    setInspectTab('content');
    if (ext === 'canvas' || ext === 'svg' || ext === 'csv' || ext === 'tsv' || ext === 'html' || ext === 'htm') {
      setMode('preview');
    } else {
      setMode('source');
    }
  }, [node.id, ext, fullName]);

  // Load binary media blob (for images, audio, video, pdf, fonts)
  useEffect(() => {
    let cancelled = false;
    let activeUrl: string | null = null;
    let loadedFont: FontFace | null = null;

    if (!isBinary || !node.assetPath || !projectId) {
      setBlobUrl(null);
      setFontFamily(null);
      setLoading(false);
      return;
    }

    if (node.assetPath.startsWith('data:')) {
      setBlobUrl(node.assetPath);
      setLoading(false);
      setLoadError('');
      return;
    }

    const needsBlob = mediaKind !== 'binary' || isFont;
    if (!needsBlob) {
      setBlobUrl(null);
      setFontFamily(null);
      return;
    }

    setLoading(true);
    setLoadError('');
    invoke<string>('read_project_asset_base64', { projectId, assetPath: node.assetPath })
      .then(async (b64) => {
        if (cancelled) return;
        const bytes = base64ToUint8Array(b64);
        const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mime || 'application/octet-stream' });
        activeUrl = URL.createObjectURL(blob);
        setBlobUrl(activeUrl);
        if (isFont && typeof FontFace !== 'undefined') {
          try {
            const fam = `keth-preview-${node.id.replace(/[^a-zA-Z0-9]/g, '')}`;
            const ff = new FontFace(fam, bytes.buffer as ArrayBuffer);
            await ff.load();
            if (!cancelled) {
              document.fonts.add(ff);
              loadedFont = ff;
              setFontFamily(fam);
            }
          } catch {
            // Fallback to hex/strings view if font decoding fails
          }
        }
      })
      .catch((err) => {
        if (!cancelled) setLoadError(String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
      if (loadedFont) {
        try {
          document.fonts.delete(loadedFont);
        } catch {
          // ignore
        }
      }
    };
  }, [isBinary, isFont, node.id, node.assetPath, projectId, mediaKind, mime]);

  // Run universal inspector for any non-image/audio/video/pdf binary file (Office, E-Book, XLSX, SQLite, Archive, Font, Unknown)
  useEffect(() => {
    let cancelled = false;
    if (!isBinary || !node.assetPath || !projectId) {
      setInspection(null);
      return;
    }
    if (mediaKind === 'image' || mediaKind === 'audio' || mediaKind === 'video' || mediaKind === 'pdf') {
      setInspection(null);
      return;
    }
    setLoading(true);
    setLoadError('');
    invoke<AssetInspection>('inspect_project_asset', {
      projectId,
      assetPath: node.assetPath,
      fileExt: ext,
    })
      .then((res) => {
        if (cancelled) return;
        setInspection(res);
        if (isFont) {
          setInspectTab('content');
        } else if (
          res.extractedKind === 'document' ||
          res.extractedKind === 'spreadsheet' ||
          res.extractedKind === 'database' ||
          (res.extractedKind === 'text' && res.extractedText.length > 0)
        ) {
          setInspectTab('content');
        } else if (res.archiveEntries.length > 0) {
          setInspectTab('archive');
        } else {
          setInspectTab('hex');
        }
      })
      .catch((err) => {
        if (!cancelled) setLoadError(String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isBinary, isFont, node.assetPath, projectId, mediaKind, ext]);

  const svgDataUrl = useMemo(() => {
    if (ext !== 'svg' || isBinary) return null;
    try {
      const encoded = encodeURIComponent(node.content || '');
      return `data:image/svg+xml;charset=utf-8,${encoded}`;
    } catch {
      return null;
    }
  }, [ext, isBinary, node.content]);

  const jsonCheck = useMemo(() => {
    if (ext !== 'json' && ext !== 'canvas' && ext !== 'geojson') return null;
    try {
      const parsed = JSON.parse(node.content || '{}');
      return { valid: true, pretty: JSON.stringify(parsed, null, 2), error: '' };
    } catch (e) {
      return { valid: false, pretty: '', error: e instanceof Error ? e.message : String(e) };
    }
  }, [ext, node.content]);

  const csvRows = useMemo(() => {
    if (ext !== 'csv' && ext !== 'tsv') return null;
    return parseCsvRows(node.content || '', ext === 'tsv' ? '\t' : ',');
  }, [ext, node.content]);

  const textStats = useMemo(() => {
    if (isBinary) return null;
    const text = node.content || '';
    const lines = text.length === 0 ? 1 : text.split(/\r\n|\r|\n/).length;
    const bytes = new TextEncoder().encode(text).byteLength;
    return { lines, bytes };
  }, [isBinary, node.content]);

  const filteredArchiveEntries = useMemo(() => {
    if (!inspection) return [];
    const q = archiveQuery.trim().toLowerCase();
    if (!q) return inspection.archiveEntries;
    return inspection.archiveEntries.filter((e) => e.name.toLowerCase().includes(q));
  }, [inspection, archiveQuery]);

  const commitRename = () => {
    const clean = nameDraft.trim();
    if (clean) {
      const parsed = splitTitleAndExt(clean, ext);
      const info = classifyExtension(parsed.fileExt);
      if (!node.assetPath) {
        updateNode(node.id, {
          title: parsed.title,
          fileExt: parsed.fileExt,
          mimeType: info.mimeType,
          mediaKind: info.mediaKind,
        });
      } else {
        updateNode(node.id, {
          title: parsed.title,
          fileExt: parsed.fileExt,
          mimeType: info.mimeType,
        });
      }
    } else {
      setNameDraft(fullName);
    }
    setEditingName(false);
  };

  const handleOpenExternal = async () => {
    if (!projectId || !node.assetPath) return;
    try {
      await invoke('open_project_asset_external', { projectId, assetPath: node.assetPath });
    } catch (e) {
      void showAlert(String(e));
    }
  };

  const handleExportCopy = async () => {
    try {
      const dest = await invoke<string | null>('pick_save_path', { defaultName: fullName });
      if (!dest) return;
      if (isBinary && projectId && node.assetPath) {
        await invoke('export_project_asset', { projectId, assetPath: node.assetPath, destPath: dest });
      } else {
        await invoke('write_text_file', { path: dest, content: node.content || '' });
      }
    } catch (e) {
      void showAlert(String(e));
    }
  };

  const canPreviewCode = ext === 'svg' || ext === 'csv' || ext === 'tsv' || ext === 'json' || ext === 'canvas' || ext === 'geojson' || ext === 'html' || ext === 'htm';
  const sizeLabel = isBinary ? formatFileSize(inspection?.fileSize ?? node.fileSize) : formatFileSize(textStats?.bytes ?? node.fileSize ?? 0);

  const HeaderIcon = mediaKind === 'image' ? FileImage
    : mediaKind === 'audio' ? FileAudio
      : mediaKind === 'video' ? FileVideo
        : isFont ? Type
          : inspection?.extractedKind === 'database' ? Database
            : mediaKind === 'code' ? FileCode
              : ARCHIVE_EXTS.has(ext) ? FileArchive
                : SPREADSHEET_EXTS.has(ext) ? FileSpreadsheet
                  : mediaKind === 'text' ? FileText
                    : File;

  const hasStructuredContent = Boolean(
    isFont ||
    inspection?.extractedKind === 'document' ||
    inspection?.extractedKind === 'spreadsheet' ||
    inspection?.extractedKind === 'database' ||
    (inspection?.isMostlyText && inspection.extractedText.length > 0),
  );

  return (
    <div className="h-full flex flex-col min-h-0 bg-paper dark:bg-dark-bg">
      {/* Header toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-border-light dark:border-dark-border bg-paper-surface/70 dark:bg-dark-surface/70 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <HeaderIcon className="w-4 h-4 text-accent dark:text-dark-accent shrink-0" />
          {editingName ? (
            <input
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') {
                  setNameDraft(fullName);
                  setEditingName(false);
                }
              }}
              className="input py-0.5 px-2 text-sm font-semibold w-60 max-w-full"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setNameDraft(fullName);
                setEditingName(true);
              }}
              className="text-sm font-semibold truncate hover:text-accent dark:hover:text-dark-accent transition-colors text-left"
              title={t(lang, 'Нажмите, чтобы переименовать файл или изменить расширение')}
            >
              <span>{displayTitle(node, lang)}</span>
              {ext && !displayTitle(node, lang).toLowerCase().endsWith(`.${ext}`) && (
                <span className="text-ink-tertiary dark:text-dark-text-tertiary font-mono">.{ext}</span>
              )}
            </button>
          )}
          <span className="px-1.5 py-0.5 rounded bg-accent/12 text-accent dark:text-dark-accent font-mono text-[10px] uppercase shrink-0">
            {ext ? `.${ext}` : 'BIN'}
          </span>
          <span className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary tabular-nums shrink-0">
            {sizeLabel}
          </span>
          {inspection && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated border border-border-light dark:border-dark-border text-ink-secondary dark:text-dark-text-secondary hidden sm:inline truncate max-w-[200px]">
              {inspection.detectedFormat}
            </span>
          )}
          {imgDims && (
            <span className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary tabular-nums hidden sm:inline shrink-0">
              {imgDims.w}×{imgDims.h} px
            </span>
          )}
          {!isBinary && textStats && (
            <span className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary tabular-nums hidden md:inline shrink-0">
              {textStats.lines} {t(lang, 'строк')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {!isBinary && canPreviewCode && (
            <CrystalTabRail
              activeKey={mode}
              className="flex p-0.5 gap-0.5 rounded-lg border border-border-light dark:border-dark-border text-xs"
            >
              <button
                type="button"
                data-cg-item="true"
                data-cg-active={mode === 'source' ? 'true' : undefined}
                onClick={() => setMode('source')}
                className={`px-2 py-1 rounded-md flex items-center gap-1 transition-colors ${mode === 'source' ? 'text-accent dark:text-dark-accent font-semibold' : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'}`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>{ext === 'canvas' ? 'JSON' : t(lang, 'Исходник')}</span>
              </button>
              <button
                type="button"
                data-cg-item="true"
                data-cg-active={mode === 'preview' ? 'true' : undefined}
                onClick={() => setMode('preview')}
                className={`px-2 py-1 rounded-md flex items-center gap-1 transition-colors ${mode === 'preview' ? 'text-accent dark:text-dark-accent font-semibold' : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'}`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{ext === 'canvas' ? t(lang, 'Холст') : t(lang, 'Просмотр')}</span>
              </button>
            </CrystalTabRail>
          )}

          {!isBinary && mode === 'source' && (
            <button
              type="button"
              onClick={() => setWordWrap((v) => !v)}
              className={`p-1.5 rounded-lg border border-border-light dark:border-dark-border ${wordWrap ? 'bg-accent/15 text-accent dark:text-dark-accent border-accent/40' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}
              title={t(lang, 'Перенос строк')}
            >
              <WrapText className="w-3.5 h-3.5" />
            </button>
          )}

          {(mediaKind === 'image' || ext === 'svg') && (mode === 'preview' || isBinary) && (
            <>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.25).toFixed(2))))}
                className="p-1.5 rounded-lg border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated"
                title={t(lang, 'Уменьшить')}
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono tabular-nums w-10 text-center">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
                className="p-1.5 rounded-lg border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated"
                title={t(lang, 'Увеличить')}
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => { setZoom(1); setRotation(0); }}
                className="p-1.5 rounded-lg border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated"
                title={t(lang, 'Сбросить масштаб')}
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="p-1.5 rounded-lg border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated"
                title={t(lang, 'Повернуть на 90°')}
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setChecker((c) => !c)}
                className={`p-1.5 rounded-lg border border-border-light dark:border-dark-border ${checker ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}
                title={t(lang, 'Фон прозрачности')}
              >
                <Grid className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {isBinary && node.assetPath && (
            <button
              type="button"
              onClick={handleOpenExternal}
              className="px-2.5 py-1 rounded-lg border border-border-light dark:border-dark-border hover:border-accent/50 text-xs flex items-center gap-1"
              title={t(lang, 'Открыть в системе')}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t(lang, 'Открыть в системе')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCopy}
            className="px-2.5 py-1 rounded-lg bg-accent/12 text-accent dark:text-dark-accent hover:bg-accent/20 text-xs flex items-center gap-1"
            title={t(lang, 'Сохранить копию')}
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t(lang, 'Сохранить копию')}</span>
          </button>
        </div>
      </div>

      {/* Universal inspection tab bar for Office, Spreadsheets, DB, Archives, Fonts, & Unknown binaries */}
      {isBinary && mediaKind === 'binary' && inspection && (
        <div className="px-4 py-1.5 border-b border-border-light dark:border-dark-border bg-paper-surface/40 dark:bg-dark-surface/40 flex items-center gap-1.5 overflow-x-auto custom-scrollbar shrink-0">
          {hasStructuredContent && (
            <button
              type="button"
              onClick={() => setInspectTab('content')}
              className={`px-2.5 py-1 rounded-md text-xs flex items-center gap-1.5 whitespace-nowrap ${inspectTab === 'content' ? 'bg-accent text-white font-semibold' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary'}`}
            >
              {isFont ? <Type className="w-3.5 h-3.5" />
                : inspection.extractedKind === 'database' ? <Database className="w-3.5 h-3.5" />
                  : inspection.extractedKind === 'spreadsheet' ? <FileSpreadsheet className="w-3.5 h-3.5" />
                    : <Eye className="w-3.5 h-3.5" />}
              <span>
                {isFont ? t(lang, 'Образец шрифта')
                  : inspection.extractedKind === 'database' ? t(lang, 'Таблицы БД')
                    : inspection.extractedKind === 'spreadsheet' ? t(lang, 'Листы таблицы')
                      : t(lang, 'Содержимое')}
              </span>
            </button>
          )}
          {inspection.archiveEntries.length > 0 && (
            <button
              type="button"
              onClick={() => setInspectTab('archive')}
              className={`px-2.5 py-1 rounded-md text-xs flex items-center gap-1.5 whitespace-nowrap ${inspectTab === 'archive' ? 'bg-accent text-white font-semibold' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary'}`}
            >
              <FileArchive className="w-3.5 h-3.5" />
              <span>{t(lang, 'Архив')} ({inspection.archiveEntries.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setInspectTab('hex')}
            className={`px-2.5 py-1 rounded-md text-xs flex items-center gap-1.5 whitespace-nowrap ${inspectTab === 'hex' ? 'bg-accent text-white font-semibold' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary'}`}
          >
            <Binary className="w-3.5 h-3.5" />
            <span>{t(lang, 'Hex / Байты')}</span>
          </button>
          {inspection.printableStrings.length > 0 && (
            <button
              type="button"
              onClick={() => setInspectTab('strings')}
              className={`px-2.5 py-1 rounded-md text-xs flex items-center gap-1.5 whitespace-nowrap ${inspectTab === 'strings' ? 'bg-accent text-white font-semibold' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary'}`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>{t(lang, 'Строки')} ({inspection.printableStrings.length})</span>
            </button>
          )}
        </div>
      )}

      {/* Main body */}
      <div className="flex-1 min-h-0 overflow-auto custom-scrollbar">
        {loading && (
          <div className="h-full flex items-center justify-center gap-2 text-sm text-ink-secondary">
            <Loader2 className="w-5 h-5 animate-spin text-accent" />
            <span>{t(lang, 'Загрузка файла...')}</span>
          </div>
        )}

        {!loading && loadError && (
          <div className="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
            <AlertCircle className="w-10 h-10 text-amber-500" />
            <p className="text-sm font-medium">{t(lang, 'Не удалось загрузить встроенный предпросмотр')}</p>
            <p className="text-xs text-ink-tertiary max-w-md">{loadError}</p>
            {isBinary && node.assetPath && (
              <button type="button" onClick={handleOpenExternal} className="btn btn-primary text-xs">
                <ExternalLink className="w-3.5 h-3.5 mr-1 inline" />
                {t(lang, 'Открыть в системе')}
              </button>
            )}
          </div>
        )}

        {/* Image viewer */}
        {!loading && !loadError && (isBinary && mediaKind === 'image' && blobUrl || (!isBinary && ext === 'svg' && mode === 'preview' && svgDataUrl)) && (
          <div
            className="min-h-full w-full flex items-center justify-center p-6 overflow-auto"
            style={
              checker
                ? {
                  backgroundImage:
                    'linear-gradient(45deg, rgba(128,128,128,0.12) 25%, transparent 25%), linear-gradient(-45deg, rgba(128,128,128,0.12) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(128,128,128,0.12) 75%), linear-gradient(-45deg, transparent 75%, rgba(128,128,128,0.12) 75%)',
                  backgroundSize: '20px 20px',
                  backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
                }
                : undefined
            }
          >
            <img
              src={(isBinary ? blobUrl : svgDataUrl) || ''}
              alt={fullName}
              onLoad={(e) => setImgDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
              className="max-w-none shadow-lg rounded-md transition-transform duration-150 select-none"
              style={{
                transform: `scale(${zoom}) rotate(${rotation}deg)`,
                transformOrigin: 'center center',
              }}
            />
          </div>
        )}

        {/* Audio viewer */}
        {!loading && !loadError && isBinary && mediaKind === 'audio' && blobUrl && (
          <div className="h-full flex flex-col items-center justify-center p-8 gap-5">
            <div className="w-24 h-24 rounded-3xl bg-accent/12 flex items-center justify-center border border-accent/25">
              <FileAudio className="w-12 h-12 text-accent dark:text-dark-accent" />
            </div>
            <div className="text-center">
              <div className="text-lg font-bold">{fullName}</div>
              <div className="text-xs text-ink-tertiary mt-1">{mime} · {sizeLabel}</div>
            </div>
            <audio
              ref={audioElRef}
              controls
              src={blobUrl}
              className="w-full max-w-lg"
              onLoadedMetadata={(e) => { e.currentTarget.playbackRate = mediaSpeed; }}
            />
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-ink-tertiary">{t(lang, 'Скорость')}:</span>
              {[0.5, 0.75, 1, 1.25, 1.5, 2].map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => {
                    setMediaSpeed(sp);
                    if (audioElRef.current) audioElRef.current.playbackRate = sp;
                  }}
                  className={`px-2 py-0.5 rounded border text-[11px] tabular-nums ${mediaSpeed === sp ? 'bg-accent text-white border-accent' : 'border-border-light dark:border-dark-border hover:border-accent/50'}`}
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Video viewer */}
        {!loading && !loadError && isBinary && mediaKind === 'video' && blobUrl && (
          <div className="h-full flex flex-col items-center justify-center p-6 gap-4 bg-black/85">
            <video
              ref={videoElRef}
              controls
              src={blobUrl}
              className="max-h-[75vh] max-w-full rounded-xl shadow-2xl bg-black"
              onLoadedMetadata={(e) => { e.currentTarget.playbackRate = mediaSpeed; }}
            />
            <div className="flex items-center gap-2 text-xs text-white/80">
              <span>{t(lang, 'Скорость')}:</span>
              {[0.5, 0.75, 1, 1.25, 1.5, 2].map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => {
                    setMediaSpeed(sp);
                    if (videoElRef.current) videoElRef.current.playbackRate = sp;
                  }}
                  className={`px-2 py-0.5 rounded border text-[11px] tabular-nums ${mediaSpeed === sp ? 'bg-accent text-white border-accent' : 'border-white/25 hover:border-white/60'}`}
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>
        )}

        {/* PDF viewer */}
        {!loading && !loadError && isBinary && mediaKind === 'pdf' && blobUrl && (
          <iframe
            src={blobUrl}
            title={fullName}
            className="w-full h-full min-h-[600px] border-0 bg-white"
          />
        )}

        {/* Universal Inspector views (Office / E-Books / Spreadsheets / SQLite / Archives / Fonts / Unknown binaries) */}
        {!loading && !loadError && isBinary && mediaKind === 'binary' && inspection && (
          <>
            {inspectTab === 'content' && isFont && (
              <div className="p-6 max-w-4xl mx-auto space-y-5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ink-secondary">{t(lang, 'Текст для проверки шрифта')}</label>
                  <input
                    type="text"
                    value={fontSample}
                    onChange={(e) => setFontSample(e.target.value)}
                    className="input text-sm w-full"
                  />
                </div>
                {fontFamily ? (
                  <div className="space-y-4">
                    {[40, 28, 20, 14].map((px) => (
                      <div key={px} className="p-4 rounded-xl bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border">
                        <div className="text-[10px] font-mono text-ink-tertiary mb-1">{px}px</div>
                        <div className="font-preview-sample break-words leading-snug" style={{ fontFamily: `"${fontFamily}", sans-serif`, fontSize: `${px}px` }}>
                          {fontSample}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-6 text-center text-xs text-ink-tertiary">
                    {t(lang, 'Не удалось отрендерить шрифт в WebView. Проверьте вкладку Hex / Байты или откройте файл в системе.')}
                  </div>
                )}
              </div>
            )}

            {inspectTab === 'content' && !isFont && inspection.extractedKind === 'spreadsheet' && inspection.tableSheets.length > 0 && (
              <div className="p-4 space-y-3">
                {inspection.tableSheets.length > 1 && (
                  <div className="flex gap-1.5 flex-wrap">
                    {inspection.tableSheets.map((sh, idx) => (
                      <button
                        key={sh.name}
                        type="button"
                        onClick={() => setActiveSheetIdx(idx)}
                        className={`px-2.5 py-1 rounded-md text-xs border ${idx === activeSheetIdx ? 'bg-accent text-white border-accent' : 'border-border-light dark:border-dark-border hover:border-accent/50'}`}
                      >
                        {sh.name}
                      </button>
                    ))}
                  </div>
                )}
                <div className="overflow-auto rounded-xl border border-border-light dark:border-dark-border">
                  <table className="w-full border-collapse text-xs">
                    <tbody>
                      {(inspection.tableSheets[activeSheetIdx]?.rows || []).map((row, ri) => (
                        <tr key={ri} className={ri === 0 ? 'bg-paper-surface dark:bg-dark-surface font-semibold' : 'hover:bg-paper-surface/50 dark:hover:bg-dark-surface/50'}>
                          <td className="border border-border-light dark:border-dark-border px-2 py-1 text-[10px] font-mono text-ink-tertiary bg-paper-surface/40 dark:bg-dark-surface/40 w-8 text-center">
                            {ri + 1}
                          </td>
                          {row.map((cell, ci) => (
                            <td key={ci} className="border border-border-light dark:border-dark-border px-2.5 py-1.5 whitespace-pre-wrap">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {inspectTab === 'content' && !isFont && inspection.extractedKind === 'database' && (
              <div className="p-4 space-y-3">
                {inspection.dbTables.length === 0 ? (
                  <div className="p-8 text-center text-xs text-ink-tertiary">
                    {t(lang, 'В базе данных нет пользовательских таблиц.')}
                  </div>
                ) : (
                  <>
                    <div className="flex gap-1.5 flex-wrap">
                      {inspection.dbTables.map((tb, idx) => (
                        <button
                          key={tb.name}
                          type="button"
                          onClick={() => setActiveDbIdx(idx)}
                          className={`px-2.5 py-1 rounded-md text-xs border flex items-center gap-1.5 ${idx === activeDbIdx ? 'bg-accent text-white border-accent' : 'border-border-light dark:border-dark-border hover:border-accent/50'}`}
                        >
                          <Database className="w-3 h-3" />
                          <span>{tb.name}</span>
                          <span className="opacity-70 text-[10px]">({tb.rowCount})</span>
                        </button>
                      ))}
                    </div>
                    {(() => {
                      const active = inspection.dbTables[activeDbIdx] ?? inspection.dbTables[0];
                      return (
                        <div className="overflow-auto rounded-xl border border-border-light dark:border-dark-border">
                          <table className="w-full border-collapse text-xs">
                            <thead className="bg-paper-surface dark:bg-dark-surface">
                              <tr>
                                {active.columns.map((col) => (
                                  <th key={col} className="border border-border-light dark:border-dark-border px-2.5 py-1.5 text-left font-semibold whitespace-nowrap">
                                    {col}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {active.rows.length === 0 ? (
                                <tr>
                                  <td colSpan={active.columns.length} className="px-3 py-6 text-center text-ink-tertiary">
                                    {t(lang, 'Таблица пуста')}
                                  </td>
                                </tr>
                              ) : (
                                active.rows.map((row, ri) => (
                                  <tr key={ri} className="hover:bg-paper-surface/50 dark:hover:bg-dark-surface/50">
                                    {row.map((cell, ci) => (
                                      <td key={ci} className="border border-border-light dark:border-dark-border px-2.5 py-1.5 whitespace-pre-wrap font-mono text-[11px]">
                                        {cell}
                                      </td>
                                    ))}
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>
            )}

            {inspectTab === 'content' && !isFont && (inspection.extractedKind === 'document' || inspection.extractedKind === 'text') && (
              <div className="p-6 max-w-4xl mx-auto">
                <div className="p-6 rounded-xl bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border shadow-sm whitespace-pre-wrap leading-relaxed text-sm font-sans select-text">
                  {inspection.extractedText || t(lang, 'Файл не содержит извлекаемого текста.')}
                </div>
              </div>
            )}

            {inspectTab === 'archive' && (
              <div className="p-4 space-y-3">
                <div className="relative max-w-sm">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-tertiary" />
                  <input
                    type="text"
                    value={archiveQuery}
                    onChange={(e) => setArchiveQuery(e.target.value)}
                    placeholder={t(lang, 'Фильтр файлов в архиве...')}
                    className="input text-xs py-1.5 pl-8"
                  />
                </div>
                <div className="overflow-auto rounded-xl border border-border-light dark:border-dark-border">
                  <table className="w-full border-collapse text-xs">
                    <thead className="bg-paper-surface dark:bg-dark-surface">
                      <tr>
                        <th className="border-b border-border-light dark:border-dark-border px-3 py-2 text-left">{t(lang, 'Имя файла')}</th>
                        <th className="border-b border-border-light dark:border-dark-border px-3 py-2 text-right">{t(lang, 'Размер')}</th>
                        <th className="border-b border-border-light dark:border-dark-border px-3 py-2 text-right">{t(lang, 'Сжато')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredArchiveEntries.map((entry, idx) => (
                        <tr key={`${entry.name}-${idx}`} className="hover:bg-paper-surface/50 dark:hover:bg-dark-surface/50">
                          <td className="border-b border-border-light/60 dark:border-dark-border/60 px-3 py-1.5 font-mono text-[11px]">{entry.name}</td>
                          <td className="border-b border-border-light/60 dark:border-dark-border/60 px-3 py-1.5 text-right tabular-nums text-ink-secondary">{entry.isDir ? '—' : formatFileSize(entry.size)}</td>
                          <td className="border-b border-border-light/60 dark:border-dark-border/60 px-3 py-1.5 text-right tabular-nums text-ink-tertiary">{entry.isDir ? '—' : formatFileSize(entry.compressedSize)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {inspectTab === 'hex' && (
              <div className="p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                  <span className="px-2 py-1 rounded bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border">
                    {t(lang, 'Сигнатура')}: <strong className="text-ink dark:text-dark-text">{inspection.detectedFormat}</strong>
                  </span>
                  <span className="px-2 py-1 rounded bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border tabular-nums">
                    {sizeLabel} ({inspection.fileSize.toLocaleString()} B)
                  </span>
                  {inspection.fileSize > 4096 && (
                    <span className="text-[11px] text-ink-tertiary">{t(lang, 'Показаны первые 4 КБ')}</span>
                  )}
                </div>
                {inspection.hexPreview.length === 0 ? (
                  <div className="p-6 rounded-xl bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border text-xs text-ink-tertiary text-center">
                    {t(lang, 'Файл пуст (0 байт).')}
                  </div>
                ) : (
                  <pre className="p-4 rounded-xl bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border font-mono text-[11px] leading-relaxed overflow-auto select-text">
                    {inspection.hexPreview.map((r) => `${r.offset}  ${r.hex.padEnd(48, ' ')}  |${r.ascii}|`).join('\n')}
                  </pre>
                )}
              </div>
            )}

            {inspectTab === 'strings' && (
              <div className="p-4 space-y-1.5">
                <div className="text-[11px] text-ink-tertiary mb-2">
                  {t(lang, 'Извлечённые читаемые строки из файла:')}
                </div>
                <pre className="p-4 rounded-xl bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border font-mono text-[11px] leading-relaxed overflow-auto select-text">
                  {inspection.printableStrings.join('\n')}
                </pre>
              </div>
            )}
          </>
        )}

        {/* Raw lossless code/data source editor */}
        {!isBinary && mode === 'source' && (
          <div className="h-full flex flex-col">
            {jsonCheck && (
              <div className={`px-4 py-1.5 text-[11px] flex items-center gap-2 border-b border-border-light dark:border-dark-border ${jsonCheck.valid ? 'bg-emerald-500/8 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/8 text-rose-700 dark:text-rose-300'}`}>
                {jsonCheck.valid ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                <span>{jsonCheck.valid ? t(lang, 'JSON корректен') : jsonCheck.error}</span>
                {jsonCheck.valid && (
                  <button
                    type="button"
                    onClick={() => updateNode(node.id, { content: jsonCheck.pretty })}
                    className="ml-auto px-2 py-0.5 rounded border border-emerald-500/40 hover:bg-emerald-500/15"
                  >
                    {t(lang, 'Форматировать')}
                  </button>
                )}
              </div>
            )}
            <textarea
              value={node.content || ''}
              onChange={(e) => updateNode(node.id, { content: e.target.value })}
              spellCheck={false}
              wrap={wordWrap ? 'soft' : 'off'}
              className="flex-1 w-full h-full resize-none bg-transparent outline-none p-4 font-mono text-[13px] leading-relaxed text-ink dark:text-dark-text"
              placeholder={t(lang, 'Содержимое файла...')}
            />
          </div>
        )}

        {/* CSV / TSV table preview */}
        {!isBinary && mode === 'preview' && csvRows && (
          <div className="p-4 overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                {csvRows[0] && (
                  <tr className="bg-paper-surface dark:bg-dark-surface">
                    {csvRows[0].map((cell, ci) => (
                      <th key={ci} className="border border-border-light dark:border-dark-border px-2.5 py-1.5 text-left font-semibold whitespace-nowrap">
                        {cell}
                      </th>
                    ))}
                  </tr>
                )}
              </thead>
              <tbody>
                {csvRows.slice(1).map((row, ri) => (
                  <tr key={ri} className="hover:bg-paper-surface/60 dark:hover:bg-dark-surface/60">
                    {row.map((cell, ci) => (
                      <td key={ci} className="border border-border-light dark:border-dark-border px-2.5 py-1 whitespace-pre-wrap">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Interactive JSON Canvas 1.0 visual board */}
        {!isBinary && mode === 'preview' && ext === 'canvas' && (
          <CanvasEditor node={node} />
        )}

        {/* JSON formatted preview */}
        {!isBinary && mode === 'preview' && ext !== 'canvas' && jsonCheck && (
          <div className="p-4">
            {jsonCheck.valid ? (
              <pre className="p-4 rounded-xl bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border font-mono text-xs overflow-auto leading-relaxed">
                {jsonCheck.pretty}
              </pre>
            ) : (
              <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
                {jsonCheck.error}
              </div>
            )}
          </div>
        )}

        {/* HTML sandboxed preview */}
        {!isBinary && mode === 'preview' && (ext === 'html' || ext === 'htm') && (
          <iframe
            sandbox=""
            srcDoc={node.content || ''}
            title={fullName}
            className="w-full h-full min-h-[600px] border-0 bg-white"
          />
        )}
      </div>
    </div>
  );
}
