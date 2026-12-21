import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Search, FileText, FileCode, FileImage, FileAudio, FileVideo, FileSpreadsheet,
  FileArchive, Database, Presentation, BookOpen, Type, Box, Globe, Braces, Film, File,
  Sparkles, Check, Plus,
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
import { normalizeExt } from '../utils/fileTypes';
import { t } from '../i18n';

interface CreateFileModalProps {
  parentId: string | null;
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
      return <File className={className} />;
  }
}

const STARTER_TEXT_FORMATS = new Set<FileFormatId>([
  'markdown', 'text', 'document', 'ebook', 'screenplay', 'code', 'web', 'data',
]);

export function CreateFileModal({ parentId, onClose, onCreated }: CreateFileModalProps) {
  const lang = useStore((s) => s.language);
  const createTypedFileInBinder = useStore((s) => s.createTypedFileInBinder);

  const [name, setName] = useState('');
  const [selectedFormat, setSelectedFormat] = useState<FileFormatId>('markdown');
  const [selectedExt, setSelectedExt] = useState<string>('md');
  const [extQuery, setExtQuery] = useState('');
  const [autoReason, setAutoReason] = useState<'format' | 'extension' | null>('format');
  const [initialText, setInitialText] = useState('');
  const [creating, setCreating] = useState(false);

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

  const activeFormatSpec = useMemo(() => getFormatSpec(selectedFormat), [selectedFormat]);
  const activeExtSpec = useMemo(() => getExtensionSpec(selectedExt), [selectedExt]);
  const normalizedQuery = normalizeExt(extQuery);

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

  // User picks a format -> auto-select the optimal extension (quality + popularity + compatibility)
  const handleSelectFormat = (fmt: FileFormatId) => {
    const optExt = getOptimalExtensionForFormat(fmt);
    setSelectedFormat(fmt);
    setSelectedExt(optExt);
    setExtQuery('');
    setAutoReason('format');
  };

  // User picks an extension (or custom extension) -> auto-detect its format category
  const handleSelectExt = (rawExt: string) => {
    const ext = normalizeExt(rawExt);
    if (!ext) return;
    const fmt = getFormatForExtension(ext);
    setSelectedExt(ext);
    setSelectedFormat(fmt);
    setAutoReason('extension');
  };

  // Typing a dot + extension right inside the filename box auto-syncs extension & format too
  const handleNameChange = (val: string) => {
    setName(val);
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

  const finalStem = useMemo(() => {
    const trimmed = name.trim();
    if (!trimmed) return t(lang, 'Новый файл');
    const suffix = `.${selectedExt}`;
    if (selectedExt && trimmed.toLowerCase().endsWith(suffix)) {
      return trimmed.slice(0, -suffix.length) || t(lang, 'Новый файл');
    }
    return trimmed;
  }, [name, selectedExt, lang]);

  const finalFileName = selectedExt ? `${finalStem}.${selectedExt}` : finalStem;

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (creating) return;
    setCreating(true);
    try {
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

  const showInitialText = STARTER_TEXT_FORMATS.has(selectedFormat) || Boolean(activeExtSpec?.isText) || !activeExtSpec;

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
        <div className="keth-modal-header px-5 py-4 border-b border-border-light dark:border-dark-border flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-5 h-5 text-accent dark:text-dark-accent shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">{t(lang, 'Создать файл любого формата')}</h2>
              <p className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary truncate">
                {FILE_EXTENSION_CATALOG.length}+ {t(lang, 'расширений и автоопределение оптимального формата')}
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

        <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-4">
          {/* File name + live full filename preview */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-secondary dark:text-dark-text-secondary block">
              {t(lang, 'Имя файла')}
            </label>
            <div className="flex items-center gap-2">
              <input
                ref={nameRef}
                type="text"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder={t(lang, 'Например: Глава 1, Обложка, Таблица бюджета...')}
                className="input flex-1 text-sm"
              />
              <div className="px-3 py-2 rounded-lg border border-accent/35 bg-accent/10 text-accent dark:text-dark-accent font-mono text-xs font-semibold whitespace-nowrap shrink-0">
                .{selectedExt || 'bin'}
              </div>
            </div>
            <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary flex items-center gap-2 flex-wrap">
              <span>{t(lang, 'Будет создан файл:')}</span>
              <code className="px-1.5 py-0.5 rounded bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border font-mono text-[11px] text-ink dark:text-dark-text">
                {finalFileName}
              </code>
              {activeExtSpec && (
                <span className="opacity-80">({activeExtSpec.mime})</span>
              )}
            </div>
          </div>

          {/* Format Picker (20 categories) */}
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

          {/* Extension Search & Picker (320+ + any custom) */}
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
        </div>

        <div className="px-5 py-3.5 border-t border-border-light dark:border-dark-border flex items-center justify-end gap-2 shrink-0 bg-paper-surface/40 dark:bg-dark-surface/40">
          <button type="button" onClick={onClose} className="btn btn-secondary text-xs">
            {t(lang, 'Отмена')}
          </button>
          <button type="submit" disabled={creating} className="btn btn-primary text-xs flex items-center gap-1.5 disabled:opacity-50">
            <Plus className="w-3.5 h-3.5" />
            <span>{creating ? t(lang, 'Создание...') : `${t(lang, 'Создать')} ${finalFileName}`}</span>
          </button>
        </div>
      </form>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
