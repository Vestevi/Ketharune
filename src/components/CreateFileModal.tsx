import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Search, FileText, FileCode, FileImage, FileAudio, FileVideo, FileSpreadsheet,
  FileArchive, Database, Presentation, BookOpen, Type, Box, Globe, Braces, Film, File as FileIcon,
  Sparkles, Check, Plus, Upload, Palette, ArrowLeftRight, AlertCircle, Trash2,
} from 'lucide-react';
import { useStore } from '../store/useStore';
import {
  FILE_EXTENSION_CATALOG,
  FILE_FORMATS,
  buildFallbackTextStarter,
  getExtensionSpec,
  getFormatForExtension,
  getFormatSpec,
  getOptimalExtensionForFormat,
  searchExtensions,
  type FileFormatId,
} from '../utils/fileCatalog';
import { extractExtFromFileName, formatFileSize, normalizeExt } from '../utils/fileTypes';
import {
  ARTBOARD_EXPORT_FORMATS,
  ARTBOARD_PRESETS,
  clampArtboardDimension,
  clampArtboardQuality,
  type ArtboardBgMode,
  type ArtboardExportFormat,
} from '../utils/artboardModel';
import { t } from '../i18n';

interface CreateFileModalProps {
  parentId: string | null;
  initialMode?: 'file' | 'artboard';
  onClose: () => void;
  onCreated?: () => void;
}

function FormatIcon({ id, className }: { id: FileFormatId; className?: string }) {
  switch (id) {
    case 'markdown':
    case 'text':
    case 'document':
    case 'pdf':
      return <FileText className={className} />;
    case 'spreadsheet':
      return <FileSpreadsheet className={className} />;
    case 'presentation':
      return <Presentation className={className} />;
    case 'ebook':
      return <BookOpen className={className} />;
    case 'image':
    case 'vector':
      return <FileImage className={className} />;
    case 'audio':
      return <FileAudio className={className} />;
    case 'video':
      return <FileVideo className={className} />;
    case 'code':
      return <FileCode className={className} />;
    case 'web':
      return <Globe className={className} />;
    case 'data':
      return <Braces className={className} />;
    case 'database':
      return <Database className={className} />;
    case 'archive':
      return <FileArchive className={className} />;
    case 'model3d':
      return <Box className={className} />;
    case 'font':
      return <Type className={className} />;
    case 'screenplay':
      return <Film className={className} />;
    default:
      return <FileIcon className={className} />;
  }
}

const STARTER_TEXT_FORMATS = new Set<FileFormatId>([
  'markdown', 'text', 'document', 'ebook', 'screenplay', 'code', 'web', 'data',
]);

async function convertImageFileIfNeeded(file: File, targetExt: string, desiredStem: string): Promise<File> {
  const sourceExt = extractExtFromFileName(file.name);
  const normTarget = normalizeExt(targetExt);
  const convertibleMime: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
  };
  if (!normTarget || normTarget === sourceExt || !(normTarget in convertibleMime)) {
    const ext = sourceExt || normTarget || 'png';
    return new File([file], `${desiredStem}.${ext}`, { type: file.type || 'image/png' });
  }
  try {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = (e) => reject(e);
        el.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('no ctx');
      if (normTarget === 'jpg' || normTarget === 'jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0);
      const mime = convertibleMime[normTarget];
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, mime, normTarget === 'png' ? undefined : 0.92),
      );
      if (!blob) throw new Error('no blob');
      return new File([blob], `${desiredStem}.${normTarget}`, { type: mime });
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    const ext = sourceExt || normTarget;
    return new File([file], `${desiredStem}.${ext}`, { type: file.type || 'image/png' });
  }
}

export function CreateFileModal({ parentId, initialMode = 'file', onClose, onCreated }: CreateFileModalProps) {
  const lang = useStore((s) => s.language);
  const createTypedFileInBinder = useStore((s) => s.createTypedFileInBinder);
  const importFilesToBinder = useStore((s) => s.importFilesToBinder);
  const createArtboardInBinder = useStore((s) => s.createArtboardInBinder);

  const [mode, setMode] = useState<'file' | 'artboard'>(initialMode);
  const [name, setName] = useState('');
  const [selectedFormat, setSelectedFormat] = useState<FileFormatId>('markdown');
  const [selectedExt, setSelectedExt] = useState<string>('md');
  const [extQuery, setExtQuery] = useState('');
  const [autoReason, setAutoReason] = useState<'format' | 'extension' | null>('format');
  const [initialText, setInitialText] = useState('');
  const [creating, setCreating] = useState(false);

  // Mandatory image upload state when creating a raster image file
  const [uploadedImage, setUploadedImage] = useState<{
    file: File;
    previewUrl: string;
    width: number;
    height: number;
  } | null>(null);
  const [imgDragOver, setImgDragOver] = useState(false);
  const imgInputRef = useRef<HTMLInputElement>(null);

  // Artboard creation settings (no forced extension until export; quick-export defaults configurable!)
  const [artWidth, setArtWidth] = useState(1280);
  const [artHeight, setArtHeight] = useState(720);
  const [artBgMode, setArtBgMode] = useState<ArtboardBgMode>('white');
  const [artBgColor, setArtBgColor] = useState('#ffffff');
  const [artExportFormat, setArtExportFormat] = useState<ArtboardExportFormat>('png');
  const [artExportQuality, setArtExportQuality] = useState(92);

  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (uploadedImage?.previewUrl) URL.revokeObjectURL(uploadedImage.previewUrl);
    };
  }, [uploadedImage?.previewUrl]);

  const activeFormatSpec = useMemo(() => getFormatSpec(selectedFormat), [selectedFormat]);
  const activeExtSpec = useMemo(() => getExtensionSpec(selectedExt), [selectedExt]);
  const normalizedQuery = normalizeExt(extQuery);
  const isImageFormat = mode === 'file' && selectedFormat === 'image';

  const filteredExtensions = useMemo(() => {
    if (normalizedQuery) {
      return searchExtensions(normalizedQuery, 'all').slice(0, 60);
    }
    return searchExtensions('', selectedFormat).slice(0, 48);
  }, [normalizedQuery, selectedFormat]);

  const exactCatalogMatch = useMemo(
    () => (normalizedQuery ? Boolean(getExtensionSpec(normalizedQuery)) : true),
    [normalizedQuery],
  );

  const isCustomValidExt = useMemo(
    () => Boolean(normalizedQuery && /^[a-z0-9_+-]{1,16}$/.test(normalizedQuery) && !exactCatalogMatch),
    [normalizedQuery, exactCatalogMatch],
  );

  const handleSelectFormat = (fmt: FileFormatId) => {
    const optExt = getOptimalExtensionForFormat(fmt);
    setSelectedFormat(fmt);
    setSelectedExt(optExt);
    setExtQuery('');
    setAutoReason('format');
  };

  const handleSelectExt = (rawExt: string) => {
    const ext = normalizeExt(rawExt);
    if (!ext) return;
    const fmt = getFormatForExtension(ext);
    setSelectedExt(ext);
    setSelectedFormat(fmt);
    setAutoReason('extension');
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (mode !== 'file') return;
    const dot = val.lastIndexOf('.');
    if (dot > 0 && dot < val.length - 1) {
      const candidate = val.slice(dot + 1).toLowerCase();
      if (/^[a-z0-9_+-]{1,16}$/.test(candidate)) {
        const spec = getExtensionSpec(candidate);
        if (spec) {
          setSelectedExt(spec.ext);
          setSelectedFormat(spec.format);
          setAutoReason('extension');
        }
      }
    }
  };

  const handlePickImageFile = (file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    const previewUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setUploadedImage((prev) => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return {
          file,
          previewUrl,
          width: img.naturalWidth || img.width,
          height: img.naturalHeight || img.height,
        };
      });
    };
    img.onerror = () => {
      setUploadedImage((prev) => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return { file, previewUrl, width: 0, height: 0 };
      });
    };
    img.src = previewUrl;

    const ext = extractExtFromFileName(file.name);
    if (ext) {
      setSelectedExt(ext);
      setSelectedFormat('image');
      setAutoReason('extension');
    }
    if (!name.trim()) {
      const stem = file.name.replace(/\.[^.]+$/, '');
      if (stem) setName(stem);
    }
  };

  const finalStem = useMemo(() => {
    const trimmed = name.trim();
    if (!trimmed) {
      return mode === 'artboard' ? t(lang, 'Новый графический холст') : t(lang, 'Новый файл');
    }
    if (mode === 'file' && selectedExt) {
      const suffix = `.${selectedExt}`;
      if (trimmed.toLowerCase().endsWith(suffix)) {
        return trimmed.slice(0, -suffix.length) || t(lang, 'Новый файл');
      }
    }
    return trimmed;
  }, [name, selectedExt, mode, lang]);

  const finalFileName = mode === 'artboard' ? finalStem : selectedExt ? `${finalStem}.${selectedExt}` : finalStem;
  const submitDisabled = creating || (isImageFormat && !uploadedImage);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (submitDisabled) return;
    setCreating(true);
    try {
      if (mode === 'artboard') {
        const created = createArtboardInBinder(parentId, finalStem, {
          width: clampArtboardDimension(artWidth, 1280),
          height: clampArtboardDimension(artHeight, 720),
          bgMode: artBgMode,
          bgColor: artBgColor,
          exportFormat: artExportFormat,
          exportQuality: clampArtboardQuality(artExportQuality, 92),
        });
        if (created) {
          onCreated?.();
          onClose();
        }
        return;
      }

      if (isImageFormat) {
        if (!uploadedImage) return;
        const readyFile = await convertImageFileIfNeeded(uploadedImage.file, selectedExt, finalStem);
        const count = await importFilesToBinder(parentId, [readyFile]);
        if (count > 0) {
          onCreated?.();
          onClose();
        }
        return;
      }

      const textPayload = initialText.length > 0
        ? initialText
        : buildFallbackTextStarter(selectedExt, finalStem);
      const created = await createTypedFileInBinder(parentId, finalFileName, textPayload);
      if (created) {
        onCreated?.();
        onClose();
      }
    } finally {
      setCreating(false);
    }
  };

  const showInitialText =
    mode === 'file' &&
    !isImageFormat &&
    (STARTER_TEXT_FORMATS.has(selectedFormat) || Boolean(activeExtSpec?.isText) || !activeExtSpec);

  const modal = (
    <div
      className="fixed inset-x-0 bottom-0 bg-black/50 backdrop-blur-[2px] flex items-center justify-center z-[10065] p-4"
      style={{ top: 'var(--titlebar-h, 0px)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="keth-modal bg-paper dark:bg-dark-bg w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="keth-modal-header px-5 py-4 border-b border-border-light dark:border-dark-border flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {mode === 'artboard' ? (
              <Palette className="w-5 h-5 text-amber-500 shrink-0" />
            ) : (
              <Sparkles className="w-5 h-5 text-accent dark:text-dark-accent shrink-0" />
            )}
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">
                {mode === 'artboard'
                  ? t(lang, 'Создать графический холст')
                  : t(lang, 'Создать файл любого формата')}
              </h2>
              <p className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary truncate">
                {mode === 'artboard'
                  ? t(lang, 'Интерактивный холст со слоями, кистями и обрезкой — формат выбирается при экспорте')
                  : `${FILE_EXTENSION_CATALOG.length}+ ${t(lang, 'расширений и автоопределение оптимального формата')}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated shrink-0"
            aria-label={t(lang, 'Закрыть')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher: File vs Interactive Graphic Artboard */}
        <div className="px-5 pt-3.5 pb-1 shrink-0">
          <div className="inline-flex items-center p-1 rounded-xl bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border gap-1">
            <button
              type="button"
              onClick={() => setMode('file')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                mode === 'file'
                  ? 'bg-paper dark:bg-dark-bg text-ink dark:text-dark-text shadow-sm'
                  : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-accent dark:text-dark-accent" />
              <span>{t(lang, 'Файл по формату')}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('artboard')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                mode === 'artboard'
                  ? 'bg-paper dark:bg-dark-bg text-ink dark:text-dark-text shadow-sm'
                  : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
              }`}
            >
              <Palette className="w-3.5 h-3.5 text-amber-500" />
              <span>{t(lang, 'Графический холст')}</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-4">
          {/* Name Input */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-secondary dark:text-dark-text-secondary block">
              {mode === 'artboard' ? t(lang, 'Название холста') : t(lang, 'Имя файла')}
            </label>
            <div className="flex items-center gap-2">
              <input
                ref={nameRef}
                type="text"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder={
                  mode === 'artboard'
                    ? t(lang, 'Например: Обложка книги, Карта мира, Схема сцены...')
                    : t(lang, 'Например: Глава 1, Обложка, Таблица бюджета...')
                }
                className="input flex-1 text-sm"
              />
              {mode === 'artboard' ? (
                <div className="px-2.5 py-2 rounded-lg border border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-300 text-[11px] font-medium whitespace-nowrap shrink-0">
                  {t(lang, 'Без расширения до экспорта')}
                </div>
              ) : (
                <div className="px-3 py-2 rounded-lg border border-accent/35 bg-accent/10 text-accent dark:text-dark-accent font-mono text-xs font-semibold whitespace-nowrap shrink-0">
                  .{selectedExt || 'bin'}
                </div>
              )}
            </div>
            {mode === 'file' && (
              <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary flex items-center gap-2 flex-wrap">
                <span>{t(lang, 'Будет создан файл:')}</span>
                <code className="px-1.5 py-0.5 rounded bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border font-mono text-[11px] text-ink dark:text-dark-text">
                  {finalFileName}
                </code>
                {activeExtSpec && <span className="opacity-80">({activeExtSpec.mime})</span>}
              </div>
            )}
          </div>

          {/* ============================================================== */}
          {/* ARTBOARD CREATION MODE                                         */}
          {/* ============================================================== */}
          {mode === 'artboard' ? (
            <div className="space-y-4">
              {/* Resolution Presets + Custom W x H */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-ink-secondary dark:text-dark-text-secondary">
                  {t(lang, '1. Базовое разрешение холста (пиксели)')}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {ARTBOARD_PRESETS.map((pr) => {
                    const active = artWidth === pr.width && artHeight === pr.height;
                    return (
                      <button
                        key={pr.id}
                        type="button"
                        onClick={() => {
                          setArtWidth(pr.width);
                          setArtHeight(pr.height);
                        }}
                        className={`px-3 py-2 rounded-xl border text-left transition-all ${
                          active
                            ? 'border-amber-500 bg-amber-500/12 text-amber-700 dark:text-amber-300 font-semibold shadow-sm'
                            : 'border-border-light dark:border-dark-border bg-paper-surface/70 dark:bg-dark-surface/70 hover:border-amber-500/45'
                        }`}
                      >
                        <div className="text-xs truncate">{t(lang, pr.label)}</div>
                        <div className="text-[10px] font-mono opacity-70 tabular-nums">
                          {pr.width} × {pr.height} px
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-end gap-2 pt-1 flex-wrap">
                  <label className="flex-1 min-w-[110px] space-y-1">
                    <span className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary block">
                      {t(lang, 'Ширина (px)')}
                    </span>
                    <input
                      type="number"
                      min={32}
                      max={4096}
                      value={artWidth}
                      onChange={(e) => setArtWidth(Number(e.target.value) || 0)}
                      className="input w-full text-xs font-mono"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setArtWidth(artHeight);
                      setArtHeight(artWidth);
                    }}
                    title={t(lang, 'Поменять ширину и высоту местами')}
                    className="p-2 rounded-lg border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated mb-0.5"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                  </button>
                  <label className="flex-1 min-w-[110px] space-y-1">
                    <span className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary block">
                      {t(lang, 'Высота (px)')}
                    </span>
                    <input
                      type="number"
                      min={32}
                      max={4096}
                      value={artHeight}
                      onChange={(e) => setArtHeight(Number(e.target.value) || 0)}
                      className="input w-full text-xs font-mono"
                    />
                  </label>
                </div>
              </div>

              {/* Background */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-ink-secondary dark:text-dark-text-secondary">
                  {t(lang, '2. Фон холста')}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {(
                    [
                      { id: 'transparent', label: 'Прозрачный' },
                      { id: 'white', label: 'Белый' },
                      { id: 'black', label: 'Чёрный' },
                      { id: 'custom', label: 'Свой цвет' },
                    ] as Array<{ id: ArtboardBgMode; label: string }>
                  ).map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => setArtBgMode(bg.id)}
                      className={`px-3 py-1.5 rounded-lg border text-xs transition-colors ${
                        artBgMode === bg.id
                          ? 'border-amber-500 bg-amber-500/12 text-amber-700 dark:text-amber-300 font-semibold'
                          : 'border-border-light dark:border-dark-border hover:border-amber-500/40'
                      }`}
                    >
                      {t(lang, bg.label)}
                    </button>
                  ))}
                  {artBgMode === 'custom' && (
                    <input
                      type="color"
                      value={artBgColor}
                      onChange={(e) => setArtBgColor(e.target.value)}
                      className="w-8 h-8 rounded cursor-pointer"
                    />
                  )}
                </div>
              </div>

              {/* Default Quick Export Settings */}
              <div className="p-3.5 rounded-xl border border-border-light dark:border-dark-border bg-paper-surface/70 dark:bg-dark-surface/60 space-y-3">
                <div>
                  <div className="text-xs font-semibold text-ink dark:text-dark-text">
                    {t(lang, '3. Базовые настройки для быстрого экспорта')}
                  </div>
                  <p className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary mt-0.5">
                    {t(lang, 'Сам холст хранится со всеми слоями без привязки к расширению. Эти параметры используются для «Быстрого экспорта» в 1 клик, а через «Экспорт как...» их всегда можно поменять.')}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div className="space-y-1">
                    <div className="text-[11px] text-ink-secondary dark:text-dark-text-secondary font-medium">
                      {t(lang, 'Расширение быстрого экспорта')}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {ARTBOARD_EXPORT_FORMATS.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setArtExportFormat(f.id)}
                          className={`py-1.5 rounded-lg border text-xs transition-colors ${
                            artExportFormat === f.id
                              ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold'
                              : 'border-border-light dark:border-dark-border'
                          }`}
                        >
                          {f.label} <span className="opacity-60 font-mono text-[10px]">.{f.ext}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="space-y-1 block">
                    <div className="flex items-center justify-between text-[11px] text-ink-secondary dark:text-dark-text-secondary font-medium">
                      <span>{t(lang, 'Качество быстрого экспорта')}</span>
                      <span className="font-mono font-semibold">{artExportQuality}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={artExportQuality}
                      onChange={(e) => setArtExportQuality(Number(e.target.value))}
                      className="w-full accent-amber-500"
                    />
                  </label>
                </div>
              </div>
            </div>
          ) : (
            /* ============================================================== */
            /* REGULAR FILE CREATION MODE                                     */
            /* ============================================================== */
            <>
              {/* Mandatory Image Upload Section placed prominently right at the top when Image format is selected */}
              {isImageFormat && (
                <div className="p-3.5 rounded-xl border border-amber-500/45 bg-amber-500/[0.07] space-y-2.5">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-bold text-ink dark:text-dark-text">
                          {t(lang, 'Загрузите изображение для создания файла')}
                        </div>
                        <p className="text-[11px] text-ink-secondary dark:text-dark-text-secondary mt-0.5">
                          {t(lang, 'Пустой файл изображения создавать нельзя. Загрузите готовое фото или перейдите к созданию интерактивного графического холста.')}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMode('artboard')}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 text-[11px] font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                      <Palette className="w-3.5 h-3.5" />
                      <span>{t(lang, 'Создать графический холст')}</span>
                    </button>
                  </div>

                  <input
                    ref={imgInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      handlePickImageFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />

                  {uploadedImage ? (
                    <div className="flex items-center gap-3 p-2.5 rounded-xl bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border">
                      <img
                        src={uploadedImage.previewUrl}
                        alt=""
                        className="w-20 h-16 object-contain rounded-lg bg-black/5 dark:bg-white/5 shrink-0"
                      />
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="text-xs font-semibold truncate">{uploadedImage.file.name}</div>
                        <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary font-mono tabular-nums">
                          {uploadedImage.width > 0 ? `${uploadedImage.width} × ${uploadedImage.height} px · ` : ''}
                          {formatFileSize(uploadedImage.file.size)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => imgInputRef.current?.click()}
                          className="px-2.5 py-1.5 rounded-lg border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated text-xs"
                        >
                          {t(lang, 'Заменить')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setUploadedImage(null)}
                          className="p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-500"
                          title={t(lang, 'Убрать')}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      onClick={() => imgInputRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setImgDragOver(true);
                      }}
                      onDragLeave={() => setImgDragOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setImgDragOver(false);
                        handlePickImageFile(e.dataTransfer.files?.[0]);
                      }}
                      className={`p-4 rounded-xl border-2 border-dashed text-center cursor-pointer transition-colors flex flex-col items-center justify-center gap-1 ${
                        imgDragOver
                          ? 'border-amber-500 bg-amber-500/15'
                          : 'border-border-light dark:border-dark-border hover:border-amber-500/60 bg-paper/70 dark:bg-dark-bg/50'
                      }`}
                    >
                      <Upload className="w-5 h-5 text-amber-500" />
                      <div className="text-xs font-semibold">{t(lang, 'Нажмите или перетащите изображение сюда')}</div>
                      <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
                        PNG, JPEG, WebP, GIF, BMP, AVIF
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Format Picker */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-ink-secondary dark:text-dark-text-secondary">
                    {t(lang, '1. Формат (автовыбор оптимального расширения)')}
                  </span>
                  {autoReason === 'format' && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-medium">
                      {t(lang, 'Оптимально:')} .{activeFormatSpec.defaultExt}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {FILE_FORMATS.map((fmt) => {
                    const active = selectedFormat === fmt.id;
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => handleSelectFormat(fmt.id)}
                        className={`px-2.5 py-2 rounded-lg border text-left transition-all flex items-center gap-2 ${
                          active
                            ? 'border-accent bg-accent/12 text-accent dark:border-dark-accent dark:text-dark-accent font-semibold shadow-sm'
                            : 'border-border-light dark:border-dark-border bg-paper-surface/70 dark:bg-dark-surface/70 hover:border-accent/45'
                        }`}
                      >
                        <FormatIcon id={fmt.id} className="w-3.5 h-3.5 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs truncate">{t(lang, fmt.label)}</div>
                          <div className="text-[10px] font-mono opacity-65 truncate">.{fmt.defaultExt}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="text-[11px] px-3 py-2 rounded-lg bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border text-ink-secondary dark:text-dark-text-secondary">
                  <strong className="text-ink dark:text-dark-text">.{activeFormatSpec.defaultExt}</strong> — {t(lang, activeFormatSpec.defaultExtReason)}
                </div>
              </div>

              {/* Extension Search & Picker */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-ink-secondary dark:text-dark-text-secondary">
                    {t(lang, '2. Расширение (автоопределение формата)')}
                  </span>
                  {autoReason === 'extension' && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-accent/12 text-accent dark:text-dark-accent font-medium">
                      {t(lang, 'Определён формат:')} {t(lang, activeFormatSpec.label)}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary" />
                  <input
                    type="text"
                    value={extQuery}
                    onChange={(e) => setExtQuery(e.target.value)}
                    placeholder={t(lang, 'Поиск или любое своё расширение (например: png, docx, mp4, rs, glb, myext)...')}
                    className="input text-xs pl-8 py-2"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto custom-scrollbar p-1">
                  {isCustomValidExt && (
                    <button
                      type="button"
                      onClick={() => handleSelectExt(normalizedQuery)}
                      className="px-2.5 py-1.5 rounded-lg border border-dashed border-accent bg-accent/10 text-accent dark:text-dark-accent text-xs font-mono flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{t(lang, 'Использовать')} .{normalizedQuery}</span>
                    </button>
                  )}
                  {filteredExtensions.map((item) => {
                    const active = selectedExt === item.ext;
                    return (
                      <button
                        key={item.ext}
                        type="button"
                        onClick={() => handleSelectExt(item.ext)}
                        title={`${item.label} · ${item.mime}`}
                        className={`px-2 py-1 rounded-md border text-xs font-mono transition-colors flex items-center gap-1 ${
                          active
                            ? 'bg-accent text-white border-accent dark:bg-dark-accent dark:text-dark-bg font-semibold'
                            : 'border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface hover:border-accent/50'
                        }`}
                      >
                        {active && <Check className="w-3 h-3" />}
                        <span>.{item.ext}</span>
                        {item.popular && !active && <span className="w-1 h-1 rounded-full bg-accent/60" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional initial text content */}
              {showInitialText && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ink-secondary dark:text-dark-text-secondary block">
                    {t(lang, 'Начальное содержимое (необязательно)')}
                  </label>
                  <textarea
                    value={initialText}
                    onChange={(e) => setInitialText(e.target.value)}
                    rows={3}
                    placeholder={t(lang, 'Оставьте пустым для создания стандартного шаблона этого формата...')}
                    className="textarea text-xs font-mono w-full"
                  />
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-border-light dark:border-dark-border flex items-center justify-between gap-2 shrink-0 bg-paper-surface/40 dark:bg-dark-surface/40">
          <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary truncate">
            {isImageFormat && !uploadedImage
              ? t(lang, 'Сначала загрузите изображение')
              : mode === 'artboard'
                ? `${clampArtboardDimension(artWidth, 1280)} × ${clampArtboardDimension(artHeight, 720)} px · ${t(lang, 'Быстрый экспорт')}: ${artExportFormat.toUpperCase()}`
                : ''}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={onClose} className="btn btn-secondary text-xs">
              {t(lang, 'Отмена')}
            </button>
            <button
              type="submit"
              disabled={submitDisabled}
              className="btn btn-primary text-xs flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {mode === 'artboard' ? <Palette className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>
                {creating
                  ? t(lang, 'Создание...')
                  : mode === 'artboard'
                    ? t(lang, 'Создать холст')
                    : `${t(lang, 'Создать')} ${finalFileName}`}
              </span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
