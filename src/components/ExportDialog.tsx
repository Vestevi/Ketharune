import { useMemo, useState } from 'react';
import { X, Download, FileText, FileCode, BookText, Eye, SlidersHorizontal } from 'lucide-react';
import { useStore } from '../store/useStore';
import { t, trBackend } from '../i18n';
import { showAlert } from '../utils/dialog';
import { invoke } from '@tauri-apps/api/core';
import { FONT_OPTIONS } from '../utils/fonts';
import { BOOK_ORNAMENTS } from '../utils/bookOrnaments';
import type { Project, Node } from '../types';
import { displayTitle, flattenDocuments, countWords } from '../utils/nodes';

interface ExportDialogProps {
  onClose: () => void;
  project?: Project | null;
  node?: Node | null;
}

type Fmt = 'txt' | 'md' | 'html' | 'fountain' | 'pdf' | 'epub' | 'docx' | 'odt' | 'rtf' | 'tex' | 'fdx';

const formatInfo: Record<Fmt, { name: string; ext: string; icon: React.ElementType; binary?: boolean }> = {
  txt: { name: 'Простой текст', ext: '.txt', icon: FileText },
  md: { name: 'Markdown', ext: '.md', icon: FileCode },
  html: { name: 'HTML', ext: '.html', icon: FileCode },
  fountain: { name: 'Fountain (сценарий)', ext: '.fountain', icon: FileText },
  pdf: { name: 'PDF', ext: '.pdf', icon: FileText, binary: true },
  epub: { name: 'EPUB (книга)', ext: '.epub', icon: BookText, binary: true },
  docx: { name: 'DOCX (Word)', ext: '.docx', icon: FileText, binary: true },
  odt: { name: 'ODT (LibreOffice)', ext: '.odt', icon: FileText, binary: true },
  rtf: { name: 'RTF', ext: '.rtf', icon: FileText },
  tex: { name: 'LaTeX', ext: '.tex', icon: FileCode },
  fdx: { name: 'Сценарий FDX', ext: '.fdx', icon: FileText },
};

const PRESETS: Array<{
  id: string;
  label: string;
  format: Fmt;
  pageSize: string;
  fontSize: number;
  lineSpacing: number;
  margin: number;
  indent: boolean;
  toc: boolean;
  newPage: boolean;
  sep: string;
}> = [
  { id: 'manuscript', label: 'Рукопись (издательство)', format: 'docx', pageSize: 'a4', fontSize: 12, lineSpacing: 2.0, margin: 25, indent: true, toc: false, newPage: true, sep: '#' },
  { id: 'book_a5', label: 'Книга A5 (печать)', format: 'pdf', pageSize: 'a5', fontSize: 11, lineSpacing: 1.4, margin: 18, indent: true, toc: true, newPage: true, sep: '* * *' },
  { id: 'ebook', label: 'Электронная книга (EPUB)', format: 'epub', pageSize: 'a5', fontSize: 12, lineSpacing: 1.5, margin: 15, indent: true, toc: true, newPage: true, sep: '◆ ◆ ◆' },
  { id: 'screenplay', label: 'Киносценарий', format: 'fountain', pageSize: 'letter', fontSize: 12, lineSpacing: 1.0, margin: 25, indent: false, toc: false, newPage: false, sep: '' },
  { id: 'article', label: 'Статья / Веб', format: 'md', pageSize: 'a4', fontSize: 12, lineSpacing: 1.5, margin: 20, indent: false, toc: false, newPage: false, sep: '---' },
];

export function ExportDialog({ onClose, project, node }: ExportDialogProps) {
  const currentProject = useStore((s) => s.currentProject);
  const exportFormat = useStore((s) => s.exportFormat);
  const exportFont = useStore((s) => s.exportFont);
  const exportPageSize = useStore((s) => s.exportPageSize);
  const exportLineSpacing = useStore((s) => s.exportLineSpacing);
  const exportMargin = useStore((s) => s.exportMargin);
  const expToc = useStore((s) => s.expToc);
  const expChapterNewPage = useStore((s) => s.expChapterNewPage);
  const expPageNumbers = useStore((s) => s.expPageNumbers);
  const expIndent = useStore((s) => s.expIndent);
  const expSceneSeparator = useStore((s) => s.expSceneSeparator);
  const updateSettings = useStore((s) => s.updateSettings);
  const lang = useStore((s) => s.language);

  const base = project ?? currentProject;
  const target = useMemo(
    () => (node && base ? { ...base, title: displayTitle(node, lang).trim() || base.title, binder: [node] } : base),
    [node, base, lang],
  );

  const [activeTab, setActiveTab] = useState<'settings' | 'preview'>('settings');
  const [format, setFormat] = useState<Fmt>((exportFormat as Fmt) || 'pdf');
  const [fontSize, setFontSize] = useState(12);
  const [headerText, setHeaderText] = useState('');
  const [footerText, setFooterText] = useState('');
  const [includeTitles, setIncludeTitles] = useState(true);
  const [includeSynopses, setIncludeSynopses] = useState(false);
  const [includeNotes, setIncludeNotes] = useState(false);
  const [includeComments, setIncludeComments] = useState(false);
  const [frontMatter, setFrontMatter] = useState(true);
  const [exporting, setExporting] = useState(false);

  const includedDocs = useMemo(
    () => (target ? flattenDocuments(target.binder).filter((d) => d.include !== false && d.mediaKind !== 'artboard') : []),
    [target],
  );
  const totalWords = useMemo(() => includedDocs.reduce((s, d) => s + countWords(d.content), 0), [includedDocs]);
  const estimatedPages = Math.max(1, Math.ceil(totalWords / 250));

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    setFormat(p.format);
    setFontSize(p.fontSize);
    updateSettings({
      exportFormat: p.format,
      exportPageSize: p.pageSize,
      exportLineSpacing: p.lineSpacing,
      exportMargin: p.margin,
      expIndent: p.indent,
      expToc: p.toc,
      expChapterNewPage: p.newPage,
      expSceneSeparator: p.sep,
    });
  };

  const handleExport = async () => {
    if (!target) return;
    setExporting(true);
    updateSettings({ exportFormat: format });
    try {
      const info = formatInfo[format];
      const enumFormat: Record<string, string> = {
        epub: 'epub', docx: 'docx', odt: 'odt', rtf: 'rtf', tex: 'laTeX', fdx: 'fdx', html: 'html',
      };
      const fullOptions = {
        format: enumFormat[format] ?? 'markdown',
        includeMetadata: frontMatter,
        includeTitles,
        includeSynopses,
        includeNotes,
        includeComments,
        pageSize: exportPageSize,
        fontFamily: exportFont,
        fontSize,
        lineSpacing: exportLineSpacing,
        marginMm: exportMargin,
        pageNumbers: expPageNumbers,
        header: headerText,
        footer: footerText,
        toc: expToc,
        chapterStartsNewPage: expChapterNewPage,
        indentFirstLine: expIndent,
        indentSizeMm: 12,
        sceneSeparator: expSceneSeparator,
      };

      if (format === 'pdf') {
        const filePath = await invoke<string | null>('pick_save_path', { defaultName: `${target.title}.pdf` });
        if (!filePath) return;
        await invoke('export_project_pdf', { project: target, path: filePath, options: fullOptions });
        void showAlert(t(lang, 'Сохранено: {path}', { path: filePath }));
        onClose();
      } else if (info.binary || format === 'fdx' || format === 'tex' || format === 'rtf' || format === 'html') {
        const filePath = await invoke<string | null>('pick_save_path', { defaultName: `${target.title}${info.ext}` });
        if (!filePath) return;
        await invoke('export_project_to', { path: filePath, project: target, format: enumFormat[format] ?? 'markdown', options: fullOptions });
        void showAlert(t(lang, 'Сохранено: {path}', { path: filePath }));
        onClose();
      } else {
        const content = await invoke<string>('compile_manuscript', {
          request: { project: target, format, includeTitles, includeSynopses, includeNotes, frontMatter },
        });
        const filePath = await invoke<string | null>('pick_save_path', { defaultName: `${target.title}${info.ext}` });
        if (!filePath) return;
        await invoke('write_text_file', { path: filePath, content });
        void showAlert(t(lang, 'Сохранено: {path}', { path: filePath }));
        onClose();
      }
    } catch (error) {
      console.error(error);
      void showAlert(t(lang, 'Ошибка экспорта: {error}', { error: trBackend(lang, String(error)) }));
    } finally {
      setExporting(false);
    }
  };

  const exportManuscriptArchive = async () => {
    if (!target) return;
    try {
      const path = await invoke<string | null>('pick_save_path', { defaultName: `${target.title}.scriv` });
      if (!path) return;
      await invoke('export_manuscript_archive_to', { path, project: target });
      void showAlert(t(lang, 'Сохранено: {path}', { path }));
      onClose();
    } catch (e) {
      void showAlert(t(lang, 'Ошибка экспорта архива рукописи: {error}', { error: trBackend(lang, String(e)) }));
    }
  };

  const exportPlainText = async () => {
    if (!target) return;
    try {
      const content = await invoke<string>('compile_manuscript', {
        request: { project: target, format: 'txt', includeTitles, includeSynopses, includeNotes, frontMatter },
      });
      const path = await invoke<string | null>('pick_save_path', { defaultName: `${target.title}.txt` });
      if (!path) return;
      await invoke('write_text_file', { path, content });
      void showAlert(t(lang, 'Сохранено: {path}', { path }));
      onClose();
    } catch (e) {
      void showAlert(t(lang, 'Ошибка экспорта текста: {error}', { error: trBackend(lang, String(e)) }));
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !exporting) onClose(); }}
    >
      <div className="keth-modal bg-paper dark:bg-dark-bg w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border-light dark:border-dark-border flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Download className="w-5 h-5 text-accent dark:text-dark-accent" />
            <div>
              <h2 className="text-base font-semibold">{t(lang, 'Экспорт проекта')}</h2>
              <div className="text-[11px] text-ink-tertiary">
                {includedDocs.length} {t(lang, 'док.')} · {totalWords} {t(lang, 'слов')} · ~{estimatedPages} {t(lang, 'стр.')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-paper-elevated dark:bg-dark-elevated p-0.5 text-xs">
            <button onClick={() => setActiveTab('settings')} className={`px-2.5 py-1 rounded-md flex items-center gap-1 ${activeTab === 'settings' ? 'bg-paper dark:bg-dark-bg shadow-sm font-medium text-accent dark:text-dark-accent' : 'text-ink-secondary'}`}>
              <SlidersHorizontal className="w-3.5 h-3.5" /> {t(lang, 'Параметры')}
            </button>
            <button onClick={() => setActiveTab('preview')} className={`px-2.5 py-1 rounded-md flex items-center gap-1 ${activeTab === 'preview' ? 'bg-paper dark:bg-dark-bg shadow-sm font-medium text-accent dark:text-dark-accent' : 'text-ink-secondary'}`}>
              <Eye className="w-3.5 h-3.5" /> {t(lang, 'Предпросмотр')}
            </button>
          </div>

          <button onClick={onClose} className="p-1.5 hover:bg-paper-elevated dark:hover:bg-dark-elevated rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {activeTab === 'preview' ? (
          <div className="flex-1 overflow-auto p-6 bg-paper-elevated/50 dark:bg-dark-surface/50">
            <div
              className="mx-auto bg-white text-[#1c1917] shadow-xl rounded-sm border border-black/10 p-10 max-w-2xl"
              style={{ fontFamily: `"${exportFont}", Georgia, serif`, fontSize: `${fontSize + 2}px`, lineHeight: exportLineSpacing }}
            >
              {frontMatter && target && (
                <div className="text-center mb-10 pb-8 border-b border-black/10">
                  <h1 className="text-2xl font-bold mb-2">{target.title}</h1>
                  {target.subtitle && <div className="text-base italic opacity-75 mb-2">{target.subtitle}</div>}
                  {target.author && <div className="text-sm opacity-70">{target.author}</div>}
                </div>
              )}
              {expToc && includedDocs.length > 1 && (
                <div className="mb-8 pb-6 border-b border-black/10 text-sm">
                  <div className="font-bold mb-2">{t(lang, 'Оглавление')}</div>
                  <ol className="list-decimal pl-5 space-y-0.5">
                    {includedDocs.slice(0, 15).map((d) => (
                      <li key={d.id}>{displayTitle(d, lang)}</li>
                    ))}
                  </ol>
                </div>
              )}
              {includedDocs.slice(0, 3).map((d, idx) => (
                <div key={d.id} className="mb-8">
                  {includeTitles && <h2 className="text-lg font-bold mb-3">{displayTitle(d, lang)}</h2>}
                  {includeSynopses && d.synopsis && <p className="text-xs italic opacity-70 mb-3">{d.synopsis}</p>}
                  {d.content.split(/\n+/).slice(0, 8).map((para, pi) => (
                    <p key={pi} style={{ textIndent: expIndent ? '1.5em' : undefined }} className="mb-2">
                      {para}
                    </p>
                  ))}
                  {idx < Math.min(2, includedDocs.length - 1) && expSceneSeparator && (() => {
                    const matchedOrn = BOOK_ORNAMENTS.find((o) => o.unicode && o.unicode === expSceneSeparator.trim());
                    if (matchedOrn) {
                      return (
                        <div className="flex justify-center my-6 opacity-75 text-[#1c1917]">
                          <svg
                            viewBox={matchedOrn.viewBox}
                            className="w-44 h-7"
                            aria-hidden="true"
                            dangerouslySetInnerHTML={{ __html: matchedOrn.svgInner }}
                          />
                        </div>
                      );
                    }
                    return <div className="text-center my-6 opacity-60">{expSceneSeparator}</div>;
                  })()}
                </div>
              ))}
              {includedDocs.length > 3 && (
                <div className="text-center text-xs opacity-50 pt-4">
                  … (+{includedDocs.length - 3} {t(lang, 'док.')})
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-5 overflow-y-auto custom-scrollbar">
            {/* Publishing Presets */}
            <div className="space-y-2">
              <div className="text-xs font-semibold flex items-center gap-1.5 text-ink-secondary">
                <BookText className="w-3.5 h-3.5 text-accent dark:text-dark-accent" />
                <span>{t(lang, 'Быстрые пресеты публикации')}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => applyPreset(p)}
                    className="text-xs px-2.5 py-1.5 rounded-lg border border-border-light dark:border-dark-border hover:border-accent bg-paper-surface dark:bg-dark-surface transition-colors"
                  >
                    {t(lang, p.label)}
                  </button>
                ))}
              </div>
            </div>

            {/* Format Grid */}
            <div>
              <label className="block text-xs font-semibold mb-2 text-ink-secondary">{t(lang, 'Формат экспорта')}</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {(Object.keys(formatInfo) as Fmt[]).map((key) => {
                  const info = formatInfo[key];
                  const Icon = info.icon;
                  return (
                    <button
                      key={key}
                      onClick={() => setFormat(key)}
                      className={`p-2.5 rounded-lg border-2 transition-all text-left flex items-center gap-2 ${format === key ? 'border-accent dark:border-dark-accent bg-accent/8' : 'border-border-light dark:border-dark-border hover:border-accent/50'}`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-medium text-xs truncate">{t(lang, info.name)}</div>
                        <div className="text-[10px] text-ink-tertiary">{info.ext}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Typography & Page Layout */}
            <div className={`grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border text-xs ${format === 'txt' || format === 'md' || format === 'fountain' ? 'opacity-50 pointer-events-none' : ''}`}>
              <div className="col-span-2">
                <label className="block text-[11px] font-medium mb-1 text-ink-secondary">{t(lang, 'Шрифт экспорта')}</label>
                <select value={exportFont} onChange={(e) => updateSettings({ exportFont: e.target.value })} className="input text-xs w-full py-1.5">
                  {FONT_OPTIONS.map((f, i) => <option key={`${f}-${i}`} value={f}>{f}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1 text-ink-secondary">{t(lang, 'Размер страницы')}</label>
                <select value={exportPageSize} onChange={(e) => updateSettings({ exportPageSize: e.target.value })} className="input text-xs w-full py-1.5">
                  <option value="a4">A4</option>
                  <option value="a5">A5</option>
                  <option value="letter">Letter</option>
                  <option value="legal">Legal</option>
                  <option value="b5">B5</option>
                  <option value="6x9">6×9&quot; Book</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1 text-ink-secondary">{t(lang, 'Кегль (pt)')}</label>
                <input type="number" min={8} max={24} value={fontSize} onChange={(e) => setFontSize(Math.max(8, Math.min(24, Number(e.target.value) || 12)))} className="input text-xs w-full py-1.5" />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1 text-ink-secondary">{t(lang, 'Интервал')}</label>
                <input type="number" step={0.1} min={1} max={2.5} value={exportLineSpacing} onChange={(e) => updateSettings({ exportLineSpacing: Math.max(1, Number(e.target.value) || 1.5) })} className="input text-xs w-full py-1.5" />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1 text-ink-secondary">{t(lang, 'Поля (мм)')}</label>
                <input type="number" min={5} max={50} value={exportMargin} onChange={(e) => updateSettings({ exportMargin: Math.max(5, Number(e.target.value) || 20) })} className="input text-xs w-full py-1.5" />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1 text-ink-secondary">{t(lang, 'Разделитель сцен')}</label>
                <input value={expSceneSeparator} onChange={(e) => updateSettings({ expSceneSeparator: e.target.value })} className="input text-xs w-full py-1.5" placeholder="* * *" />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1 text-ink-secondary">{t(lang, 'Колонтитул')}</label>
                <input value={headerText} onChange={(e) => setHeaderText(e.target.value)} className="input text-xs w-full py-1.5" placeholder={target?.title || ''} />
              </div>
              <div className="col-span-2 sm:col-span-4">
                <label className="block text-[11px] font-medium mb-1 text-ink-secondary">{t(lang, 'Книжные орнаменты-разделители')}</label>
                <div className="flex flex-wrap gap-1.5">
                  {BOOK_ORNAMENTS.slice(0, 8).map((orn) => {
                    const active = expSceneSeparator.trim() === (orn.unicode || '');
                    return (
                      <button
                        key={orn.id}
                        type="button"
                        onClick={() => updateSettings({ expSceneSeparator: orn.unicode || '* * *' })}
                        title={t(lang, orn.label)}
                        className={`px-2 py-1 rounded-md border text-xs transition-colors flex items-center gap-1.5 ${
                          active
                            ? 'border-accent dark:border-dark-accent bg-accent/15 text-accent dark:text-dark-accent font-semibold'
                            : 'border-border-light dark:border-dark-border hover:border-accent/50 bg-paper dark:bg-dark-bg'
                        }`}
                      >
                        <svg viewBox={orn.viewBox} className="w-12 h-3 shrink-0" aria-hidden="true" dangerouslySetInnerHTML={{ __html: orn.svgInner }} />
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-4">
                <label className="block text-[11px] font-medium mb-1 text-ink-secondary">{t(lang, 'Нижний колонтитул / копирайт')}</label>
                <input value={footerText} onChange={(e) => setFooterText(e.target.value)} className="input text-xs w-full py-1.5" placeholder="© 2026" />
              </div>
            </div>

            {/* Content & Structure Toggles */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={frontMatter} onChange={(e) => setFrontMatter(e.target.checked)} className="accent-accent" /> {t(lang, 'Титул и метаданные')}</label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={includeTitles} onChange={(e) => setIncludeTitles(e.target.checked)} className="accent-accent" /> {t(lang, 'Заголовки сцен')}</label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={includeSynopses} onChange={(e) => setIncludeSynopses(e.target.checked)} className="accent-accent" /> {t(lang, 'Синопсисы')}</label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={includeNotes} onChange={(e) => setIncludeNotes(e.target.checked)} className="accent-accent" /> {t(lang, 'Заметки')}</label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={includeComments} onChange={(e) => setIncludeComments(e.target.checked)} className="accent-accent" /> {t(lang, 'Комментарии')}</label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={expToc} onChange={(e) => updateSettings({ expToc: e.target.checked })} className="accent-accent" /> {t(lang, 'Оглавление')}</label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={expChapterNewPage} onChange={(e) => updateSettings({ expChapterNewPage: e.target.checked })} className="accent-accent" /> {t(lang, 'Главы с новой стр.')}</label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={expPageNumbers} onChange={(e) => updateSettings({ expPageNumbers: e.target.checked })} className="accent-accent" /> {t(lang, 'Нумерация страниц')}</label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={expIndent} onChange={(e) => updateSettings({ expIndent: e.target.checked })} className="accent-accent" /> {t(lang, 'Красная строка')}</label>
            </div>
          </div>
        )}

        <div className="px-5 py-3.5 border-t border-border-light dark:border-dark-border flex flex-wrap items-center justify-end gap-2">
          <button onClick={exportPlainText} disabled={exporting} className="btn btn-secondary text-xs mr-auto whitespace-nowrap disabled:opacity-50">{t(lang, 'Только текст (.txt)')}</button>
          <button onClick={exportManuscriptArchive} disabled={exporting} className="btn btn-secondary text-xs whitespace-nowrap disabled:opacity-50">{t(lang, 'Архив рукописи (.scriv)')}</button>
          <button onClick={onClose} disabled={exporting} className="btn btn-secondary text-xs whitespace-nowrap disabled:opacity-50">{t(lang, 'Отмена')}</button>
          <button onClick={handleExport} disabled={exporting} className="btn btn-primary text-xs flex items-center gap-2 whitespace-nowrap">
            <Download className="w-4 h-4" />
            {exporting ? t(lang, 'Экспорт...') : t(lang, 'Экспортировать')}
          </button>
        </div>
      </div>
    </div>
  );
}
