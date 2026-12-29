import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';
import { useStore } from '../store/useStore';
import {
  Plus, FolderOpen, Search, Brain, Copy, Settings, Trash2, Download,
  GraduationCap, Sun, Moon, BookMarked, ArrowRight, FileText, Layers, X,
} from 'lucide-react';
import type { Project } from '../types';
import { isAiConfigured } from '../utils/ai';
import { t as tr, trBackend, formatNumber } from '../i18n';
import { workKindLabels } from './ProjectSettingsDialog';
import { trTemplate } from '../templateContent';
import { showAlert } from '../utils/dialog';
import { LanguageSwitcher } from './LanguageSwitcher';
import { CrystalTabRail } from './CrystalTabRail';
import { appConfig } from '../core/AppConfig';
import { contextMenuManager, copyTextToClipboard } from '../core/ContextMenuManager';
import emblem from '../assets/emblem.png';

const ExportDialog = lazy(() => import('./ExportDialog').then((m) => ({ default: m.ExportDialog })));
const TemplateDialog = lazy(() => import('./TemplateDialog').then((m) => ({ default: m.TemplateDialog })));
const AcademyView = lazy(() => import('./views/AcademyView').then((m) => ({ default: m.AcademyView })));

interface Template {
  id: string;
  name: string;
  description: string;
  workKind: string;
}

export function WelcomeScreen({ onStartTutorial }: { onStartTutorial?: () => void }) {
  const projects = useStore((s) => s.projects);
  const openProjects = useStore((s) => s.openProjects);
  const closeOpenProject = useStore((s) => s.closeOpenProject);
  const createProject = useStore((s) => s.createProject);
  const createProjectFromTemplate = useStore((s) => s.createProjectFromTemplate);
  const importMarkdownVault = useStore((s) => s.importMarkdownVault);
  const importManuscriptArchive = useStore((s) => s.importManuscriptArchive);
  const loadProject = useStore((s) => s.loadProject);
  const loadProjects = useStore((s) => s.loadProjects);
  const deleteProject = useStore((s) => s.deleteProject);
  const homeBlockOrder = useStore((s) => s.homeBlockOrder);
  const design = useStore((s) => s.design);
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const lang = useStore((s) => s.language);
  const showTutorialButton = useStore((s) => s.showTutorialButton);
  const aiBaseUrl = useStore((s) => s.aiBaseUrl);
  const aiApiKey = useStore((s) => s.aiApiKey);
  const aiModel = useStore((s) => s.aiModel);
  const aiConnection = useStore((s) => s.aiConnection);
  const isImporting = useStore((s) => s.isImporting);
  const [busy, setBusy] = useState(false);
  const isBusy = busy || isImporting;
  const [query, setQuery] = useState('');
  const [tplQuery, setTplQuery] = useState('');
  const [ndTab, setNdTab] = useState<'all' | 'projects' | 'templates'>('all');
  const [templates, setTemplates] = useState<Template[]>([]);
  const openSettings = useStore((s) => s.openSettings);
  const setShowSettings = (v: boolean) => { if (v) openSettings(); else useStore.getState().closeSettings(); };
  const [showTemplateDialog, setShowTemplateDialog] = useState(false);
  const showAcademy = useStore((s) => s.standaloneAcademyOpen);
  const openStandaloneAcademy = useStore((s) => s.openStandaloneAcademy);
  const closeStandaloneAcademy = useStore((s) => s.closeStandaloneAcademy);
  const setShowAcademy = (v: boolean) => { if (v) openStandaloneAcademy(); else closeStandaloneAcademy(); };
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [deleteStage, setDeleteStage] = useState(0);
  const [pendingTemplateDelete, setPendingTemplateDelete] = useState<string | null>(null);
  const [templateDeleteStage, setTemplateDeleteStage] = useState(0);
  const [exportTarget, setExportTarget] = useState<Project | null>(null);

  const exportProject = async (id: string) => {
    try {
      const full = await invoke<Project>('load_project', { id });
      setExportTarget(full);
    } catch (e) {
      console.error(e);
      void showAlert(tr(lang, 'Не удалось загрузить проект для экспорта: {error}', { error: trBackend(lang, String(e)) }));
    }
  };

  const deleteTemplate = async (id: string) => {
    try {
      await invoke('delete_project_template', { id });
      setPendingTemplateDelete(null);
      setTemplateDeleteStage(0);
      await refreshTemplates();
    } catch (e) {
      void showAlert(tr(lang, 'Не удалось удалить шаблон: {error}', { error: trBackend(lang, String(e)) }));
    }
  };

  const exportTemplate = async (id: string) => {
    const template = templates.find((item) => item.id === id);
    if (!template) return;
    try {
      const path = await save({
        defaultPath: `${template.name || 'template'}.json`,
        filters: [{ name: 'Ketharune template', extensions: ['json'] }],
      });
      if (!path) return;
      await invoke('write_text_file', { path, content: JSON.stringify(template, null, 2) });
      void showAlert(tr(lang, 'Сохранено: {path}', { path }));
    } catch (e) {
      void showAlert(tr(lang, 'Ошибка экспорта шаблона: {error}', { error: trBackend(lang, String(e)) }));
    }
  };

  const exportAllTemplates = async () => {
    if (templates.length === 0) return;
    try {
      const path = await save({
        defaultPath: 'templates.json',
        filters: [{ name: 'Ketharune templates', extensions: ['json'] }],
      });
      if (!path) return;
      await invoke('write_text_file', { path, content: JSON.stringify(templates, null, 2) });
      void showAlert(tr(lang, 'Сохранено: {path}', { path }));
    } catch (e) {
      void showAlert(tr(lang, 'Ошибка экспорта шаблонов: {error}', { error: trBackend(lang, String(e)) }));
    }
  };

  const refreshTemplates = async () => {
    try {
      setTemplates(await invoke<Template[]>('list_project_templates'));
    } catch {
      setTemplates([]);
    }
  };

  useEffect(() => {
    refreshTemplates();
  }, []);

  const isLocalAi = /localhost|127\.0\.0\.1/.test(aiBaseUrl);
  const aiReady = aiConnection.status === 'connected'
    || (aiConnection.status === 'idle' && isAiConfigured({ aiBaseUrl, aiApiKey, aiModel }) && (!isLocalAi || aiConnection.localRunning));

  const openProject = async () => {
    setBusy(true);
    try {
      const selected = await open({ multiple: false, filters: [{ name: 'Ketharune / Graph', extensions: ['json', 'scrip', 'txt', 'md'] }] });
      if (typeof selected === 'string') {
        const project = await invoke<Project>('import_project_file', { path: selected });
        await loadProjects();
        await loadProject(project.id);
      } else {
        await loadProjects();
      }
    } catch (e) {
      console.error(e);
      void showAlert(tr(lang, 'Ошибка: {error}', { error: trBackend(lang, String(e)) }));
      await loadProjects();
    } finally {
      setBusy(false);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => !q || p.title.toLowerCase().includes(q) || (p.author || '').toLowerCase().includes(q));
  }, [projects, query]);

  const effectiveTplQuery = design !== 'current' ? query : tplQuery;
  const filteredTemplates = useMemo(() => {
    const q = effectiveTplQuery.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter((t) => {
      const name = trTemplate(lang, t.id, 'name', t.name).toLowerCase();
      const desc = trTemplate(lang, t.id, 'description', t.description).toLowerCase();
      const kind = (workKindLabels[t.workKind as keyof typeof workKindLabels] ?? t.workKind).toLowerCase();
      return name.includes(q) || desc.includes(q) || kind.includes(q);
    });
  }, [templates, effectiveTplQuery, lang]);

  const totalWords = projects.reduce((s, p) => s + (p.words || 0), 0);
  const openProjectIds = useMemo(() => new Set(openProjects.map((s) => s.project.id)), [openProjects]);
  const ThemeIcon = theme === 'dark' ? Moon : theme === 'sepia' ? BookMarked : Sun;
  const cycleTheme = () => setTheme(theme === 'light' ? 'dark' : theme === 'dark' ? 'sepia' : 'light');

  const modals = (
    <Suspense fallback={null}>
      {showTemplateDialog && <TemplateDialog onClose={() => setShowTemplateDialog(false)} onSaved={refreshTemplates} />}
      {exportTarget && <ExportDialog project={exportTarget} onClose={() => setExportTarget(null)} />}
      {showAcademy && (
        <div
          className="keth-page-enter fixed inset-x-0 bottom-0 z-50 bg-paper dark:bg-dark-bg"
          style={{ top: 'var(--titlebar-h, 0px)' }}
        >
          <AcademyView onClose={closeStandaloneAcademy} />
        </div>
      )}
    </Suspense>
  );

  const openProjectCardMenu = (
    e: React.MouseEvent,
    project: { id: string; title: string },
  ) => {
    const isOpen = openProjectIds.has(project.id);
    contextMenuManager.openFromEvent(
      e,
      [
        {
          id: 'wp-open',
          label: tr(lang, 'Открыть проект'),
          icon: FolderOpen,
          onSelect: () => { void loadProject(project.id); },
        },
        ...(isOpen
          ? [
              {
                id: 'wp-close-tab',
                label: tr(lang, 'Закрыть проект'),
                icon: X,
                onSelect: () => { void closeOpenProject(project.id); },
              },
            ]
          : []),
        {
          id: 'wp-export',
          label: tr(lang, 'Экспорт проекта'),
          icon: Download,
          onSelect: () => { void exportProject(project.id); },
        },
        {
          id: 'wp-copy-title',
          label: tr(lang, 'Копировать название'),
          icon: Copy,
          onSelect: () => { void copyTextToClipboard(project.title); },
        },
        { type: 'separator' },
        {
          id: 'wp-delete',
          label: tr(lang, 'Удалить проект'),
          icon: Trash2,
          danger: true,
          onSelect: () => {
            setPendingDelete(project.id);
            setDeleteStage(1);
          },
        },
      ],
      { title: project.title },
    );
  };

  // BOOK STUDIO WELCOME SCREEN — Publishing Atelier Magazine Hero
  if (design === 'studio') {
    const studioProjects = (
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-wide uppercase flex items-center gap-2" style={{ color: 'var(--nd-ink-2)' }}>
            <FileText className="w-4 h-4 text-accent dark:text-dark-accent" />
            {tr(lang, 'Недавние проекты')} <span className="opacity-55 font-normal">({filtered.length})</span>
          </h2>
        </div>
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed nd-border py-10 text-center text-sm" style={{ color: 'var(--nd-ink-3)' }}>
            {tr(lang, 'Проектов пока нет. Создайте первый.')}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filtered.map((project) => {
              const pct = project.wordGoal > 0 ? Math.min(100, Math.round((project.words / project.wordGoal) * 100)) : 0;
              return (
                <div key={project.id} onContextMenu={(e) => openProjectCardMenu(e, project)} className="group rounded-xl nd-sheet p-4 border-l-4 border-l-accent/70 hover:border-l-accent transition-all flex flex-col justify-between gap-3">
                  <button onClick={() => loadProject(project.id)} className="w-full flex flex-col items-start justify-start text-left gap-1 min-w-0">
                    <span className="text-[10px] leading-4 h-4 truncate uppercase tracking-wider text-accent dark:text-dark-accent font-medium w-full">
                      {tr(lang, workKindLabels[project.workKind as keyof typeof workKindLabels] ?? project.workKind)}
                    </span>
                    <h3 data-i18n-ignore className="text-[15px] leading-5 h-5 font-semibold truncate w-full group-hover:text-accent dark:group-hover:text-dark-accent transition-colors flex items-center gap-1.5">
                      <span className="truncate">{project.title}</span>
                      {openProjectIds.has(project.id) && (
                        <span className="inline-flex items-center gap-1 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          {tr(lang, 'Открыт')}
                        </span>
                      )}
                    </h3>
                    <p data-i18n-ignore className="text-xs leading-4 truncate w-full" style={{ color: 'var(--nd-ink-3)' }}>
                      {project.author || tr(lang, 'Без автора')}
                    </p>
                  </button>
                  <div className="space-y-2 mt-auto pt-2 border-t" style={{ borderColor: 'var(--nd-border)' }}>
                    {project.wordGoal > 0 && (
                      <div className="h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--nd-border)' }}>
                        <div className="h-full bg-accent dark:bg-dark-accent" style={{ width: `${pct}%` }} />
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                      <span style={{ color: 'var(--nd-ink-2)' }}>
                        <strong style={{ color: 'var(--nd-ink)' }}>{formatNumber(lang, project.words)}</strong>{' '}
                        {project.wordGoal > 0 ? tr(lang, 'из {goal}', { goal: formatNumber(lang, project.wordGoal) }) : tr(lang, 'слов')}
                      </span>
                      {pendingDelete === project.id ? (
                        <div className="flex items-center gap-1">
                          {deleteStage === 1 && <button onClick={() => setDeleteStage(2)} className="text-[11px] px-2 py-0.5 rounded bg-red-500 text-white">{tr(lang, 'Удалить навсегда')}</button>}
                          {deleteStage === 2 && <button onClick={async () => { await deleteProject(project.id); setPendingDelete(null); setDeleteStage(0); }} className="text-[11px] px-2 py-0.5 rounded bg-red-600 text-white animate-pulse">{tr(lang, 'Да, удалить безвозвратно')}</button>}
                          <button onClick={() => { setPendingDelete(null); setDeleteStage(0); }} className="text-[11px] px-2 py-0.5 rounded nd-elevated">{tr(lang, 'Отмена')}</button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-0.5">
                          <button onClick={() => exportProject(project.id)} title={tr(lang, 'Экспорт проекта')} className="p-1.5 rounded-lg nd-hover text-accent dark:text-dark-accent"><Download className="w-3.5 h-3.5" /></button>
                          <button onClick={() => { setPendingDelete(project.id); setDeleteStage(1); }} title={tr(lang, 'Удалить проект')} className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );

    const studioTemplates = (
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-sm font-semibold tracking-wide uppercase flex items-center gap-2" style={{ color: 'var(--nd-ink-2)' }}>
            <Layers className="w-4 h-4 text-accent dark:text-dark-accent" />
            {tr(lang, 'Начать с шаблона')} <span className="opacity-55 font-normal">({filteredTemplates.length})</span>
          </h2>
          <div className="flex items-center gap-1.5">
            <button onClick={exportAllTemplates} disabled={templates.length === 0} className="btn-secondary text-xs px-2.5 py-1 flex items-center gap-1 disabled:opacity-40"><Download className="w-3.5 h-3.5" /> {tr(lang, 'Экспорт всех')}</button>
            <button onClick={() => setShowTemplateDialog(true)} className="btn-secondary text-xs px-2.5 py-1 flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> {tr(lang, 'Создать шаблон')}</button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {filteredTemplates.map((tpl) => (
            <div key={tpl.id} className="group rounded-xl nd-sheet p-3.5 flex flex-col hover:border-accent/60 transition-all">
              <button onClick={() => createProjectFromTemplate(tpl.id)} className="flex flex-col items-start justify-start w-full text-left flex-1 pb-2">
                <span className="w-full truncate text-[10px] leading-4 h-4 uppercase tracking-wider text-accent/80 dark:text-dark-accent/80 mb-1">
                  {tr(lang, workKindLabels[tpl.workKind as keyof typeof workKindLabels] ?? tpl.workKind)}
                </span>
                <div data-i18n-ignore title={trTemplate(lang, tpl.id, 'name', tpl.name)} className="w-full font-semibold text-sm leading-5 h-5 truncate mb-1 group-hover:text-accent dark:group-hover:text-dark-accent">
                  {trTemplate(lang, tpl.id, 'name', tpl.name)}
                </div>
                <div data-i18n-ignore title={trTemplate(lang, tpl.id, 'description', tpl.description)} className="w-full text-xs leading-4 line-clamp-2" style={{ color: 'var(--nd-ink-2)' }}>
                  {trTemplate(lang, tpl.id, 'description', tpl.description)}
                </div>
              </button>
              <div className="flex justify-end gap-0.5 mt-auto pt-2 border-t" style={{ borderColor: 'var(--nd-border)' }}>
                {pendingTemplateDelete === tpl.id ? (
                  <div className="flex items-center gap-1 flex-wrap">
                    {templateDeleteStage === 1 && <button onClick={() => setTemplateDeleteStage(2)} className="text-[11px] px-2 py-0.5 rounded bg-red-500 text-white">{tr(lang, 'Удалить шаблон')}</button>}
                    {templateDeleteStage === 2 && <button onClick={() => deleteTemplate(tpl.id)} className="text-[11px] px-2 py-0.5 rounded bg-red-600 text-white animate-pulse">{tr(lang, 'Да, удалить безвозвратно')}</button>}
                    <button onClick={() => { setPendingTemplateDelete(null); setTemplateDeleteStage(0); }} className="text-[11px] px-2 py-0.5 rounded nd-elevated">{tr(lang, 'Отмена')}</button>
                  </div>
                ) : (
                  <>
                    <button onClick={() => exportTemplate(tpl.id)} title={tr(lang, 'Экспорт шаблона')} className="p-1 rounded-md nd-hover text-accent dark:text-dark-accent"><Download className="w-3.5 h-3.5" /></button>
                    <button onClick={() => { setPendingTemplateDelete(tpl.id); setTemplateDeleteStage(1); }} title={tr(lang, 'Удалить шаблон')} className="p-1 rounded-md hover:bg-red-500/10 text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    );

    return (
      <div className="h-full overflow-auto custom-scrollbar nd-chrome">
        <div className="max-w-6xl mx-auto px-5 py-7 space-y-7">
          {/* Editorial Top Strip */}
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl nd-sheet flex items-center justify-center">
                <img src={emblem} alt="Ketharune" className="w-7 h-7 object-contain" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Ketharune</h1>
                <p className="text-xs tabular-nums" style={{ color: 'var(--nd-ink-2)' }}>
                  {tr(lang, 'Мастерская писателя ·')} {projects.length} {tr(lang, 'проектов')} · {formatNumber(lang, totalWords)} {tr(lang, 'слов')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--nd-ink-3)' }} />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr(lang, 'Поиск...')} className="input text-xs pl-8 py-1.5 w-48" />
              </div>
              <LanguageSwitcher />
              {showTutorialButton && onStartTutorial && (
                <button onClick={onStartTutorial} className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5"><GraduationCap className="w-3.5 h-3.5 text-accent" /> {tr(lang, 'Пройти обучение')}</button>
              )}
              <button onClick={cycleTheme} title={tr(lang, 'Сменить тему')} className="p-2 rounded-xl nd-sheet nd-hover"><ThemeIcon className="w-4 h-4" /></button>
              <button onClick={() => setShowSettings(true)} title={tr(lang, 'Настройки')} className="p-2 rounded-xl nd-sheet nd-hover"><Settings className="w-4 h-4" /></button>
            </div>
          </div>

          {/* Magazine Two-Hero Feature Banner */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button onClick={createProject} className="md:col-span-2 p-6 rounded-2xl bg-accent text-white text-left flex items-center justify-between gap-4 shadow-md hover:opacity-95 transition-all group">
              <div className="space-y-1">
                <div className="text-xs uppercase tracking-wider opacity-80">{tr(lang, 'Чистый лист')}</div>
                <div className="text-2xl font-bold tracking-tight">{tr(lang, 'Новый проект')}</div>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <Plus className="w-6 h-6" />
              </div>
            </button>
            <button onClick={() => setShowAcademy(true)} className="p-6 rounded-2xl nd-sheet border-accent/40 text-left flex flex-col justify-between gap-3 hover:border-accent transition-all group">
              <div className="flex items-center justify-between w-full">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent dark:text-dark-accent"><GraduationCap className="w-4 h-4" /> {tr(lang, 'Академия письма')}</span>
                <ArrowRight className="w-4 h-4 text-accent group-hover:translate-x-0.5 transition-transform" />
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--nd-ink-2)' }}>
                {tr(lang, 'Персональные курсы от рассказов до статей в журналы: выберите роль, формат и объём')}
              </p>
            </button>
          </div>

          {/* Horizontal Import Strip */}
          <div className="keth-fluid-cluster flex items-center gap-2 flex-wrap">
            <button onClick={openProject} disabled={isBusy} className="keth-fluid-btn px-3.5 py-2 rounded-full nd-sheet nd-hover text-xs font-medium flex items-center gap-2 disabled:opacity-50">
              <FolderOpen className="w-3.5 h-3.5 text-accent" /> {isBusy ? tr(lang, 'Открытие...') : tr(lang, 'Открыть проект')}
            </button>
            <button onClick={() => importMarkdownVault()} disabled={isBusy} className="keth-fluid-btn px-3.5 py-2 rounded-full nd-sheet nd-hover text-xs font-medium flex items-center gap-2 disabled:opacity-50">
              <Download className="w-3.5 h-3.5 text-accent" /> {isImporting ? tr(lang, 'Импорт...') : tr(lang, 'Импорт папки Markdown (.md)')}
            </button>
            <button onClick={() => importManuscriptArchive()} disabled={isBusy} className="keth-fluid-btn px-3.5 py-2 rounded-full nd-sheet nd-hover text-xs font-medium flex items-center gap-2 disabled:opacity-50">
              <Download className="w-3.5 h-3.5 text-accent" /> {tr(lang, 'Импорт архива рукописи')}
            </button>
            <span className={`ml-auto text-[11px] px-3 py-1 rounded-full flex items-center gap-1.5 ${aiReady ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'nd-elevated'}`} style={aiReady ? undefined : { color: 'var(--nd-ink-2)' }}>
              <Brain className="w-3.5 h-3.5" /> {aiReady ? (isLocalAi ? tr(lang, 'Локальный ИИ готов') : tr(lang, 'ИИ-соавтор')) : tr(lang, 'ИИ не подключён')}
            </span>
          </div>

          {homeBlockOrder === 'templates-first' ? <>{studioTemplates}{studioProjects}</> : <>{studioProjects}{studioTemplates}</>}
          <div className="text-center pt-4 text-xs" style={{ color: 'var(--nd-ink-3)' }}>
            {tr(lang, appConfig.welcomeFooterKey)}
          </div>
        </div>
        {modals}
      </div>
    );
  }

  // ZEN FOCUS WELCOME SCREEN — Tranquil Centered Sanctuary
  if (design === 'zen') {
    const zenProjects = (
      <section className="space-y-2.5">
        <div className="text-xs font-medium text-center uppercase tracking-widest" style={{ color: 'var(--nd-ink-3)' }}>
          {tr(lang, 'Недавние проекты')} ({filtered.length})
        </div>
        {filtered.length === 0 ? (
          <p className="text-sm text-center py-6" style={{ color: 'var(--nd-ink-3)' }}>{tr(lang, 'Проектов пока нет. Создайте первый.')}</p>
        ) : (
          <div className="space-y-2">
            {filtered.map((project) => (
              <div key={project.id} onContextMenu={(e) => openProjectCardMenu(e, project)} className="rounded-2xl nd-sheet px-5 py-3.5 flex items-center justify-between gap-4 hover:border-accent/50 transition-all">
                <button onClick={() => loadProject(project.id)} className="flex-1 min-w-0 text-left flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <div data-i18n-ignore className="font-semibold text-sm truncate">{project.title}</div>
                      {openProjectIds.has(project.id) && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-medium shrink-0">
                          {tr(lang, 'Открыт')}
                        </span>
                      )}
                    </div>
                    <div data-i18n-ignore className="text-xs truncate" style={{ color: 'var(--nd-ink-3)' }}>
                      {project.author || tr(lang, 'Без автора')} · {tr(lang, workKindLabels[project.workKind as keyof typeof workKindLabels] ?? project.workKind)}
                    </div>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <div className="text-sm font-semibold text-accent dark:text-dark-accent">{formatNumber(lang, project.words)}</div>
                    <div className="text-[11px]" style={{ color: 'var(--nd-ink-3)' }}>{project.wordGoal > 0 ? tr(lang, 'из {goal}', { goal: formatNumber(lang, project.wordGoal) }) : tr(lang, 'слов')}</div>
                  </div>
                </button>
                {pendingDelete === project.id ? (
                  <div className="flex items-center gap-1.5">
                    {deleteStage === 1 && <button onClick={() => setDeleteStage(2)} className="text-xs px-2 py-0.5 rounded-full bg-red-500 text-white">{tr(lang, 'Удалить навсегда')}</button>}
                    {deleteStage === 2 && <button onClick={async () => { await deleteProject(project.id); setPendingDelete(null); setDeleteStage(0); }} className="text-xs px-2 py-0.5 rounded-full bg-red-600 text-white animate-pulse">{tr(lang, 'Да, удалить безвозвратно')}</button>}
                    <button onClick={() => { setPendingDelete(null); setDeleteStage(0); }} className="text-xs px-2 py-0.5 rounded-full nd-elevated">{tr(lang, 'Отмена')}</button>
                  </div>
                ) : (
                  <div className="flex items-center gap-0.5">
                    {openProjectIds.has(project.id) && (
                      <button onClick={() => void closeOpenProject(project.id)} title={tr(lang, 'Закрыть проект')} className="p-1.5 rounded-full hover:bg-amber-500/15 text-amber-600 dark:text-amber-400"><X className="w-3.5 h-3.5" /></button>
                    )}
                    <button onClick={() => exportProject(project.id)} title={tr(lang, 'Экспорт проекта')} className="p-1.5 rounded-full nd-hover text-accent"><Download className="w-3.5 h-3.5" /></button>
                    <button onClick={() => { setPendingDelete(project.id); setDeleteStage(1); }} title={tr(lang, 'Удалить проект')} className="p-1.5 rounded-full hover:bg-red-500/10 text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    );

    const zenTemplates = (
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs font-medium uppercase tracking-widest" style={{ color: 'var(--nd-ink-3)' }}>
            {tr(lang, 'Начать с шаблона')} ({filteredTemplates.length})
          </span>
          <div className="flex items-center gap-1.5">
            <button onClick={exportAllTemplates} disabled={templates.length === 0} className="text-xs px-3 py-1 rounded-full nd-sheet nd-hover disabled:opacity-40">{tr(lang, 'Экспорт всех')}</button>
            <button onClick={() => setShowTemplateDialog(true)} className="text-xs px-3 py-1 rounded-full nd-sheet nd-hover">+ {tr(lang, 'Создать шаблон')}</button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
          {filteredTemplates.map((tpl) => (
            <div key={tpl.id} className="rounded-2xl nd-sheet p-3.5 flex flex-col hover:border-accent/50 transition-all">
              <button onClick={() => createProjectFromTemplate(tpl.id)} className="flex flex-col items-start justify-start w-full text-left flex-1 pb-2">
                <div data-i18n-ignore title={trTemplate(lang, tpl.id, 'name', tpl.name)} className="w-full font-semibold text-sm leading-5 h-5 truncate mb-1">
                  {trTemplate(lang, tpl.id, 'name', tpl.name)}
                </div>
                <div data-i18n-ignore title={trTemplate(lang, tpl.id, 'description', tpl.description)} className="w-full text-xs leading-4 line-clamp-2" style={{ color: 'var(--nd-ink-2)' }}>
                  {trTemplate(lang, tpl.id, 'description', tpl.description)}
                </div>
              </button>
              <div className="flex items-center justify-between mt-auto pt-2 border-t" style={{ borderColor: 'var(--nd-border)' }}>
                <span className="text-[10px] truncate" style={{ color: 'var(--nd-ink-3)' }}>{tr(lang, workKindLabels[tpl.workKind as keyof typeof workKindLabels] ?? tpl.workKind)}</span>
                <div className="flex items-center gap-0.5">
                  <button onClick={() => exportTemplate(tpl.id)} title={tr(lang, 'Экспорт шаблона')} className="p-1 rounded-full nd-hover text-accent"><Download className="w-3.5 h-3.5" /></button>
                  <button onClick={() => { setPendingTemplateDelete(tpl.id); setTemplateDeleteStage(1); }} title={tr(lang, 'Удалить шаблон')} className="p-1 rounded-full hover:bg-red-500/10 text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              {pendingTemplateDelete === tpl.id && (
                <div className="flex items-center gap-1 mt-2 flex-wrap">
                  {templateDeleteStage === 1 && <button onClick={() => setTemplateDeleteStage(2)} className="text-[11px] px-2 py-0.5 rounded-full bg-red-500 text-white">{tr(lang, 'Удалить шаблон')}</button>}
                  {templateDeleteStage === 2 && <button onClick={() => deleteTemplate(tpl.id)} className="text-[11px] px-2 py-0.5 rounded-full bg-red-600 text-white animate-pulse">{tr(lang, 'Да, удалить безвозвратно')}</button>}
                  <button onClick={() => { setPendingTemplateDelete(null); setTemplateDeleteStage(0); }} className="text-[11px] px-2 py-0.5 rounded-full nd-elevated">{tr(lang, 'Отмена')}</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    );

    return (
      <div className="h-full overflow-auto custom-scrollbar nd-chrome">
        <div className="max-w-3xl mx-auto px-5 py-8 space-y-7">
          {/* Calm Top Utility Row */}
          <div className="flex items-center justify-between gap-2">
            <span className={`text-[11px] px-3 py-1 rounded-full flex items-center gap-1.5 ${aiReady ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'nd-sheet'}`} style={aiReady ? undefined : { color: 'var(--nd-ink-3)' }}>
              <Brain className="w-3.5 h-3.5" /> {aiReady ? (isLocalAi ? tr(lang, 'Локальный ИИ готов') : tr(lang, 'ИИ-соавтор')) : tr(lang, 'ИИ не подключён')}
            </span>
            <div className="flex items-center gap-1.5">
              <LanguageSwitcher />
              {showTutorialButton && onStartTutorial && (
                <button onClick={onStartTutorial} title={tr(lang, 'Пройти обучение')} className="p-2 rounded-full nd-sheet nd-hover"><GraduationCap className="w-4 h-4 text-accent" /></button>
              )}
              <button onClick={cycleTheme} title={tr(lang, 'Сменить тему')} className="p-2 rounded-full nd-sheet nd-hover"><ThemeIcon className="w-4 h-4" /></button>
              <button onClick={() => setShowSettings(true)} title={tr(lang, 'Настройки')} className="p-2 rounded-full nd-sheet nd-hover"><Settings className="w-4 h-4" /></button>
            </div>
          </div>

          {/* Centered Zen Greeting & Pill Action Bar */}
          <div className="text-center space-y-4 py-2">
            <div className="w-14 h-14 rounded-full nd-sheet mx-auto flex items-center justify-center shadow-sm">
              <img src={emblem} alt="Ketharune" className="w-9 h-9 object-contain" />
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Ketharune</h1>
              <p className="text-xs mt-1 tabular-nums" style={{ color: 'var(--nd-ink-2)' }}>
                {projects.length} {tr(lang, 'проектов')} · {formatNumber(lang, totalWords)} {tr(lang, 'слов')}
              </p>
            </div>
            <div className="keth-fluid-cluster flex items-center justify-center gap-2 flex-wrap pt-1">
              <button onClick={createProject} className="keth-fluid-btn btn-primary px-4 py-2 rounded-full text-xs font-medium flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5" /> {tr(lang, 'Новый проект')}
              </button>
              <button onClick={openProject} disabled={isBusy} className="keth-fluid-btn px-3.5 py-2 rounded-full nd-sheet nd-hover text-xs font-medium flex items-center gap-1.5 disabled:opacity-50">
                <FolderOpen className="w-3.5 h-3.5 text-accent" /> {tr(lang, 'Открыть проект')}
              </button>
              <button onClick={() => importMarkdownVault()} disabled={isBusy} className="keth-fluid-btn px-3.5 py-2 rounded-full nd-sheet nd-hover text-xs font-medium disabled:opacity-50">
                Markdown (.md)
              </button>
              <button onClick={() => importManuscriptArchive()} disabled={isBusy} className="keth-fluid-btn px-3.5 py-2 rounded-full nd-sheet nd-hover text-xs font-medium disabled:opacity-50">
                .scriv
              </button>
              <button onClick={() => setShowAcademy(true)} className="keth-fluid-btn px-3.5 py-2 rounded-full border border-accent/40 bg-accent/10 text-accent dark:text-dark-accent text-xs font-medium flex items-center gap-1.5 hover:bg-accent/15">
                <GraduationCap className="w-3.5 h-3.5" /> {tr(lang, 'Академия письма')}
              </button>
            </div>
            <div className="relative max-w-md mx-auto">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--nd-ink-3)' }} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr(lang, 'Поиск...')} className="input rounded-full text-xs pl-10 py-2" />
            </div>
          </div>

          {homeBlockOrder === 'templates-first' ? <>{zenTemplates}{zenProjects}</> : <>{zenProjects}{zenTemplates}</>}
          <div className="text-center pt-4 text-[11px]" style={{ color: 'var(--nd-ink-3)' }}>
            {tr(lang, appConfig.welcomeFooterKey)}
          </div>
        </div>
        {modals}
      </div>
    );
  }

  // CYBER / NEON STUDIO WELCOME SCREEN — Pro Cockpit Command Center
  if (design === 'cyber') {
    return (
      <div className="h-full flex flex-col nd-chrome overflow-hidden">
        {/* Top Monospace Telemetry Bar */}
        <header className="h-12 px-4 border-b nd-border flex items-center justify-between gap-3 flex-shrink-0" style={{ backgroundColor: 'var(--nd-surface)' }}>
          <div className="flex items-center gap-3 min-w-0">
            <img src={emblem} alt="Ketharune" className="w-6 h-6 object-contain shrink-0" />
            <span className="font-mono font-bold text-sm tracking-wider">KETHARUNE</span>
            <span className="hidden sm:inline-flex items-center gap-3 font-mono text-[11px] pl-3 border-l nd-border tabular-nums" style={{ color: 'var(--nd-ink-2)' }}>
              <span>{tr(lang, 'Проекты')}: <strong style={{ color: 'var(--nd-ink)' }}>{projects.length}</strong></span>
              <span>{tr(lang, 'слов')}: <strong className="text-accent dark:text-dark-accent">{formatNumber(lang, totalWords)}</strong></span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative hidden md:block">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--nd-ink-3)' }} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr(lang, 'Поиск...')} className="input text-xs pl-8 py-1 w-48 font-mono" />
            </div>
            <span className={`hidden lg:inline-flex items-center gap-1.5 font-mono text-[10px] px-2.5 py-1 rounded border ${aiReady ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500' : 'nd-border'}`} style={aiReady ? undefined : { color: 'var(--nd-ink-3)' }}>
              <Brain className="w-3 h-3" /> {aiReady ? 'AI:ON' : 'AI:OFF'}
            </span>
            <LanguageSwitcher />
            {showTutorialButton && onStartTutorial && (
              <button onClick={onStartTutorial} title={tr(lang, 'Пройти обучение')} className="p-1.5 rounded border nd-border nd-hover"><GraduationCap className="w-4 h-4 text-accent" /></button>
            )}
            <button onClick={cycleTheme} title={tr(lang, 'Сменить тему')} className="p-1.5 rounded border nd-border nd-hover"><ThemeIcon className="w-4 h-4" /></button>
            <button onClick={() => setShowSettings(true)} title={tr(lang, 'Настройки')} className="p-1.5 rounded border nd-border nd-hover"><Settings className="w-4 h-4" /></button>
          </div>
        </header>

        {/* Horizontal 5-Command Strip */}
        <div className="px-4 py-2.5 border-b nd-border grid grid-cols-2 sm:grid-cols-5 gap-2 flex-shrink-0" style={{ backgroundColor: 'var(--nd-chrome)' }}>
          <button onClick={createProject} className="btn-primary py-2 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cyber-glow">
            <Plus className="w-3.5 h-3.5" /> {tr(lang, 'Новый проект')}
          </button>
          <button onClick={openProject} disabled={isBusy} className="cyber-pane py-2 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 nd-hover disabled:opacity-50">
            <FolderOpen className="w-3.5 h-3.5 text-accent" /> {tr(lang, 'Открыть проект')}
          </button>
          <button onClick={() => importMarkdownVault()} disabled={isBusy} className="cyber-pane py-2 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 nd-hover disabled:opacity-50">
            <Download className="w-3.5 h-3.5 text-accent" /> Markdown (.md)
          </button>
          <button onClick={() => importManuscriptArchive()} disabled={isBusy} className="cyber-pane py-2 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 nd-hover disabled:opacity-50">
            <Download className="w-3.5 h-3.5 text-accent" /> .scriv
          </button>
          <button onClick={() => setShowAcademy(true)} className="col-span-2 sm:col-span-1 py-2 px-3 rounded-lg border border-accent/50 bg-accent/12 text-accent dark:text-dark-accent text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-accent/20">
            <GraduationCap className="w-3.5 h-3.5" /> {tr(lang, 'Академия письма')}
          </button>
        </div>

        {/* Dual-Column Side-by-Side Pro Cockpit (Projects 60% | Templates 40%) */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 p-3 overflow-auto lg:overflow-hidden">
          <section className={`cyber-pane rounded-lg flex flex-col min-h-0 overflow-hidden ${homeBlockOrder === 'templates-first' ? 'lg:order-2 lg:col-span-7' : 'lg:col-span-7'}`}>
            <div className="px-3.5 py-2 border-b nd-border flex items-center justify-between font-mono text-[11px] uppercase tracking-wider shrink-0" style={{ backgroundColor: 'var(--nd-surface)', color: 'var(--nd-ink-2)' }}>
              <span>{tr(lang, 'Недавние проекты')} [{filtered.length}]</span>
            </div>
            <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-2">
              {filtered.length === 0 ? (
                <div className="py-12 text-center text-xs font-mono" style={{ color: 'var(--nd-ink-3)' }}>{tr(lang, 'Проектов пока нет. Создайте первый.')}</div>
              ) : (
                filtered.map((project) => (
                  <div key={project.id} onContextMenu={(e) => openProjectCardMenu(e, project)} className="rounded-lg border nd-border px-3.5 py-2.5 flex items-center justify-between gap-3 hover:border-accent/60 transition-all" style={{ backgroundColor: 'var(--nd-surface)' }}>
                    <button onClick={() => loadProject(project.id)} className="flex-1 min-w-0 text-left flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <div data-i18n-ignore className="text-sm font-semibold truncate">{project.title}</div>
                          {openProjectIds.has(project.id) && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-medium shrink-0">
                              {tr(lang, 'Открыт')}
                            </span>
                          )}
                        </div>
                        <div data-i18n-ignore className="text-[11px] font-mono truncate" style={{ color: 'var(--nd-ink-3)' }}>
                          {project.author || tr(lang, 'Без автора')} // {tr(lang, workKindLabels[project.workKind as keyof typeof workKindLabels] ?? project.workKind)}
                        </div>
                      </div>
                      <div className="text-right font-mono text-xs tabular-nums shrink-0">
                        <div className="font-bold text-accent dark:text-dark-accent">{formatNumber(lang, project.words)}</div>
                        <div className="text-[10px]" style={{ color: 'var(--nd-ink-3)' }}>{project.wordGoal > 0 ? `/ ${formatNumber(lang, project.wordGoal)}` : tr(lang, 'слов')}</div>
                      </div>
                    </button>
                    {pendingDelete === project.id ? (
                      <div className="flex items-center gap-1">
                        {deleteStage === 1 && <button onClick={() => setDeleteStage(2)} className="text-[10px] px-2 py-0.5 rounded bg-red-500 text-white">{tr(lang, 'Удалить навсегда')}</button>}
                        {deleteStage === 2 && <button onClick={async () => { await deleteProject(project.id); setPendingDelete(null); setDeleteStage(0); }} className="text-[10px] px-2 py-0.5 rounded bg-red-600 text-white animate-pulse">{tr(lang, 'Да, удалить безвозвратно')}</button>}
                        <button onClick={() => { setPendingDelete(null); setDeleteStage(0); }} className="text-[10px] px-2 py-0.5 rounded nd-elevated">{tr(lang, 'Отмена')}</button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-0.5 shrink-0">
                        {openProjectIds.has(project.id) && (
                          <button onClick={() => void closeOpenProject(project.id)} title={tr(lang, 'Закрыть проект')} className="p-1.5 rounded hover:bg-amber-500/15 text-amber-600 dark:text-amber-400"><X className="w-3.5 h-3.5" /></button>
                        )}
                        <button onClick={() => exportProject(project.id)} title={tr(lang, 'Экспорт проекта')} className="p-1.5 rounded nd-hover text-accent"><Download className="w-3.5 h-3.5" /></button>
                        <button onClick={() => { setPendingDelete(project.id); setDeleteStage(1); }} title={tr(lang, 'Удалить проект')} className="p-1.5 rounded hover:bg-red-500/10 text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>

          <section className={`cyber-pane rounded-lg flex flex-col min-h-0 overflow-hidden ${homeBlockOrder === 'templates-first' ? 'lg:order-1 lg:col-span-5' : 'lg:col-span-5'}`}>
            <div className="px-3.5 py-2 border-b nd-border flex items-center justify-between gap-2 font-mono text-[11px] uppercase tracking-wider shrink-0" style={{ backgroundColor: 'var(--nd-surface)', color: 'var(--nd-ink-2)' }}>
              <span>{tr(lang, 'Шаблоны')} [{filteredTemplates.length}]</span>
              <div className="flex items-center gap-1">
                <button onClick={exportAllTemplates} disabled={templates.length === 0} title={tr(lang, 'Экспорт всех шаблонов')} className="p-1 rounded nd-hover disabled:opacity-40"><Download className="w-3 h-3" /></button>
                <button onClick={() => setShowTemplateDialog(true)} title={tr(lang, 'Создать шаблон')} className="p-1 rounded nd-hover text-accent"><Plus className="w-3.5 h-3.5" /></button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto custom-scrollbar p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 content-start">
              {filteredTemplates.map((tpl) => (
                <div key={tpl.id} className="rounded-lg border nd-border p-3 flex flex-col hover:border-accent/60 transition-all" style={{ backgroundColor: 'var(--nd-surface)' }}>
                  <button onClick={() => createProjectFromTemplate(tpl.id)} className="flex flex-col items-start justify-start w-full text-left flex-1 pb-2">
                    <div data-i18n-ignore title={trTemplate(lang, tpl.id, 'name', tpl.name)} className="w-full font-semibold text-xs leading-4 h-4 truncate mb-1">
                      {trTemplate(lang, tpl.id, 'name', tpl.name)}
                    </div>
                    <div data-i18n-ignore title={trTemplate(lang, tpl.id, 'description', tpl.description)} className="w-full text-[11px] leading-4 line-clamp-2" style={{ color: 'var(--nd-ink-2)' }}>
                      {trTemplate(lang, tpl.id, 'description', tpl.description)}
                    </div>
                  </button>
                  <div className="flex items-center justify-between mt-auto pt-1.5 border-t" style={{ borderColor: 'var(--nd-border)' }}>
                    <span className="text-[10px] font-mono truncate" style={{ color: 'var(--nd-ink-3)' }}>{tr(lang, workKindLabels[tpl.workKind as keyof typeof workKindLabels] ?? tpl.workKind)}</span>
                    <div className="flex items-center gap-0.5">
                      <button onClick={() => exportTemplate(tpl.id)} title={tr(lang, 'Экспорт шаблона')} className="p-1 rounded nd-hover text-accent"><Download className="w-3 h-3" /></button>
                      <button onClick={() => { setPendingTemplateDelete(tpl.id); setTemplateDeleteStage(1); }} title={tr(lang, 'Удалить шаблон')} className="p-1 rounded hover:bg-red-500/10 text-red-500"><Trash2 className="w-3 h-3" /></button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
        {modals}
      </div>
    );
  }

  // MINIMALIST WELCOME SCREEN — Architectural Split-Sidebar Dashboard
  if (design === 'new') {
    const ndProjectsSection = (
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider flex items-center gap-2" style={{ color: 'var(--nd-ink-2)' }}>
            <FileText className="w-3.5 h-3.5 text-accent dark:text-dark-accent" />
            {tr(lang, 'Недавние проекты')}
            <span className="font-normal opacity-60">({filtered.length})</span>
          </h2>
        </div>
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed nd-border py-10 px-4 text-center text-sm" style={{ color: 'var(--nd-ink-3)' }}>
            {tr(lang, 'Проектов пока нет. Создайте первый.')}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {filtered.map((project) => {
              const pct = project.wordGoal > 0 ? Math.min(100, Math.round((project.words / project.wordGoal) * 100)) : 0;
              return (
                <div
                  key={project.id}
                  onContextMenu={(e) => openProjectCardMenu(e, project)}
                  className="group rounded-xl border nd-border p-4 transition-all hover:border-accent/60 dark:hover:border-dark-accent/60 flex flex-col justify-between gap-3"
                  style={{ backgroundColor: 'var(--nd-surface)' }}
                >
                  <button onClick={() => loadProject(project.id)} className="w-full flex flex-col items-stretch justify-start text-left gap-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 w-full">
                      <div className="flex items-center gap-2 min-w-0">
                        <h3 data-i18n-ignore className="text-[15px] leading-5 font-semibold truncate group-hover:text-accent dark:group-hover:text-dark-accent transition-colors">
                          {project.title}
                        </h3>
                        {openProjectIds.has(project.id) && (
                          <span className="text-[10px] leading-4 px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-medium shrink-0">
                            {tr(lang, 'Открыт')}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] leading-4 font-medium px-2 py-0.5 rounded-full border nd-border shrink-0" style={{ color: 'var(--nd-ink-2)', backgroundColor: 'var(--nd-sheet)' }}>
                        {tr(lang, workKindLabels[project.workKind as keyof typeof workKindLabels] ?? project.workKind)}
                      </span>
                    </div>
                    <p data-i18n-ignore className="text-xs leading-4 truncate w-full" style={{ color: 'var(--nd-ink-3)' }}>
                      {project.author || tr(lang, 'Без автора')}
                    </p>
                  </button>

                  <div className="space-y-2 mt-auto">
                    {project.wordGoal > 0 && (
                      <div className="h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--nd-border)' }}>
                        <div className="h-full bg-accent dark:bg-dark-accent rounded-full transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="text-xs tabular-nums" style={{ color: 'var(--nd-ink-2)' }}>
                        <span className="font-semibold" style={{ color: 'var(--nd-ink)' }}>{formatNumber(lang, project.words)}</span>{' '}
                        {project.wordGoal > 0 ? tr(lang, 'из {goal}', { goal: formatNumber(lang, project.wordGoal) }) : tr(lang, 'слов')}
                      </div>

                      {pendingDelete === project.id ? (
                        <div className="flex items-center gap-1.5">
                          {deleteStage === 1 && (
                            <button onClick={() => setDeleteStage(2)} className="text-[11px] px-2 py-0.5 rounded-md bg-red-500 text-white">
                              {tr(lang, 'Удалить навсегда')}
                            </button>
                          )}
                          {deleteStage === 2 && (
                            <button
                              onClick={async () => { await deleteProject(project.id); setPendingDelete(null); setDeleteStage(0); }}
                              className="text-[11px] px-2 py-0.5 rounded-md bg-red-600 text-white animate-pulse"
                            >
                              {tr(lang, 'Да, удалить безвозвратно')}
                            </button>
                          )}
                          <button onClick={() => { setPendingDelete(null); setDeleteStage(0); }} className="text-[11px] px-2 py-0.5 rounded-md nd-elevated">
                            {tr(lang, 'Отмена')}
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1">
                          {openProjectIds.has(project.id) && (
                            <button
                              onClick={() => void closeOpenProject(project.id)}
                              title={tr(lang, 'Закрыть проект')}
                              className="p-1.5 rounded-lg hover:bg-amber-500/15 text-amber-600 dark:text-amber-400 transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => exportProject(project.id)}
                            title={tr(lang, 'Экспорт проекта')}
                            className="p-1.5 rounded-lg nd-hover text-accent dark:text-dark-accent transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => { setPendingDelete(project.id); setDeleteStage(1); }}
                            title={tr(lang, 'Удалить проект')}
                            className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-500 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );

    const ndTemplatesSection = (
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-xs font-semibold uppercase tracking-wider flex items-center gap-2" style={{ color: 'var(--nd-ink-2)' }}>
            <Layers className="w-3.5 h-3.5 text-accent dark:text-dark-accent" />
            {tr(lang, 'Начать с шаблона')}
            <span className="font-normal opacity-60">({filteredTemplates.length})</span>
          </h2>
          <div className="flex items-center gap-1.5">
            <button onClick={exportAllTemplates} disabled={templates.length === 0} className="btn-secondary text-xs px-2.5 py-1 flex items-center gap-1 disabled:opacity-40">
              <Download className="w-3.5 h-3.5" /> {tr(lang, 'Экспорт всех')}
            </button>
            <button onClick={() => setShowTemplateDialog(true)} className="btn-secondary text-xs px-2.5 py-1 flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> {tr(lang, 'Создать шаблон')}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filteredTemplates.map((tpl) => (
            <div
              key={tpl.id}
              className="group rounded-xl border nd-border p-3.5 transition-all hover:border-accent/60 dark:hover:border-dark-accent/60 flex flex-col"
              style={{ backgroundColor: 'var(--nd-surface)' }}
            >
              <button onClick={() => createProjectFromTemplate(tpl.id)} className="flex flex-col items-start justify-start w-full text-left flex-1 pb-2.5">
                <div
                  data-i18n-ignore
                  title={trTemplate(lang, tpl.id, 'name', tpl.name)}
                  className="w-full font-semibold text-[13px] leading-5 h-5 truncate mb-1 group-hover:text-accent dark:group-hover:text-dark-accent transition-colors"
                >
                  {trTemplate(lang, tpl.id, 'name', tpl.name)}
                </div>
                <div
                  data-i18n-ignore
                  title={trTemplate(lang, tpl.id, 'description', tpl.description)}
                  className="w-full text-xs leading-4 line-clamp-2"
                  style={{ color: 'var(--nd-ink-2)' }}
                >
                  {trTemplate(lang, tpl.id, 'description', tpl.description)}
                </div>
              </button>
              {pendingTemplateDelete === tpl.id ? (
                <div className="flex items-center gap-1.5 mt-auto pt-2.5 flex-wrap border-t" style={{ borderColor: 'var(--nd-border)' }}>
                  {templateDeleteStage === 1 && (
                    <button onClick={() => setTemplateDeleteStage(2)} className="text-[11px] px-2 py-0.5 rounded-md bg-red-500 text-white">
                      {tr(lang, 'Удалить шаблон')}
                    </button>
                  )}
                  {templateDeleteStage === 2 && (
                    <button onClick={() => deleteTemplate(tpl.id)} className="text-[11px] px-2 py-0.5 rounded-md bg-red-600 text-white animate-pulse">
                      {tr(lang, 'Да, удалить безвозвратно')}
                    </button>
                  )}
                  <button onClick={() => { setPendingTemplateDelete(null); setTemplateDeleteStage(0); }} className="text-[11px] px-2 py-0.5 rounded-md nd-elevated">
                    {tr(lang, 'Отмена')}
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between mt-auto pt-2 border-t" style={{ borderColor: 'var(--nd-border)' }}>
                  <span className="text-[10px] truncate" style={{ color: 'var(--nd-ink-3)' }}>
                    {tr(lang, workKindLabels[tpl.workKind as keyof typeof workKindLabels] ?? tpl.workKind)}
                  </span>
                  <div className="flex items-center gap-0.5">
                    <button onClick={() => exportTemplate(tpl.id)} title={tr(lang, 'Экспорт шаблона')} className="p-1 rounded-md nd-hover text-accent dark:text-dark-accent">
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => { setPendingTemplateDelete(tpl.id); setTemplateDeleteStage(1); }} title={tr(lang, 'Удалить шаблон')} className="p-1 rounded-md hover:bg-red-500/10 text-red-500">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
          {filteredTemplates.length === 0 && (
            <div className="text-sm py-4 col-span-full" style={{ color: 'var(--nd-ink-3)' }}>{tr(lang, 'Шаблоны не найдены.')}</div>
          )}
        </div>
      </section>
    );

    return (
      <div className="h-full nd-chrome flex flex-col md:flex-row overflow-auto md:overflow-hidden p-3 gap-3">
        {/* Left Architectural Sidebar */}
        <aside className="w-full md:w-72 flex-shrink-0 flex flex-col justify-between gap-4 p-4 rounded-2xl nd-surface border">
          <div className="space-y-5">
            {/* Brand */}
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-accent/12 dark:bg-dark-accent/15 flex items-center justify-center shrink-0">
                <img src={emblem} alt="Ketharune" className="w-7 h-7 object-contain" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl font-bold tracking-tight">Ketharune</h1>
                <p className="text-[11px] tabular-nums truncate" style={{ color: 'var(--nd-ink-3)' }}>
                  {projects.length} {tr(lang, 'проектов')} · {formatNumber(lang, totalWords)} {tr(lang, 'слов')}
                </p>
              </div>
            </div>

            {/* Primary CTA */}
            <button
              onClick={createProject}
              className="w-full btn btn-primary py-2.5 text-sm font-medium flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>{tr(lang, 'Новый проект')}</span>
            </button>

            {/* Compact Import Actions */}
            <div className="space-y-1">
              <button
                onClick={openProject}
                disabled={isBusy}
                className="w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs font-medium nd-hover transition-colors disabled:opacity-50"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <FolderOpen className="w-4 h-4 text-accent dark:text-dark-accent shrink-0" />
                  <span className="truncate">{isBusy ? tr(lang, 'Открытие...') : tr(lang, 'Открыть проект')}</span>
                </span>
                <span className="text-[10px] shrink-0" style={{ color: 'var(--nd-ink-3)' }}>.json</span>
              </button>
              <button
                onClick={() => importMarkdownVault()}
                disabled={isBusy}
                className="w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs font-medium nd-hover transition-colors disabled:opacity-50"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Download className="w-4 h-4 text-accent dark:text-dark-accent shrink-0" />
                  <span className="truncate">{isImporting ? tr(lang, 'Импорт...') : tr(lang, 'Импорт папки Markdown (.md)')}</span>
                </span>
                <span className="text-[10px] shrink-0" style={{ color: 'var(--nd-ink-3)' }}>.md</span>
              </button>
              <button
                onClick={() => importManuscriptArchive()}
                disabled={isBusy}
                className="w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs font-medium nd-hover transition-colors disabled:opacity-50"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Download className="w-4 h-4 text-accent dark:text-dark-accent shrink-0" />
                  <span className="truncate">{tr(lang, 'Импорт архива рукописи')}</span>
                </span>
                <span className="text-[10px] shrink-0" style={{ color: 'var(--nd-ink-3)' }}>.scriv</span>
              </button>
            </div>

            {/* Writing Academy Card */}
            <button
              onClick={() => setShowAcademy(true)}
              className="w-full p-3.5 rounded-xl border border-accent/35 dark:border-dark-accent/35 bg-accent/8 dark:bg-dark-accent/10 hover:border-accent dark:hover:border-dark-accent transition-all text-left group"
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="flex items-center gap-2 text-sm font-semibold text-accent dark:text-dark-accent">
                  <GraduationCap className="w-4 h-4" />
                  {tr(lang, 'Академия письма')}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-accent dark:text-dark-accent group-hover:translate-x-0.5 transition-transform" />
              </div>
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--nd-ink-2)' }}>
                {tr(lang, 'Персональные курсы от рассказов до статей в журналы: выберите роль, формат и объём')}
              </p>
            </button>
          </div>

          {/* Bottom Sidebar Utilities */}
          <div className="space-y-3 pt-3 border-t" style={{ borderColor: 'var(--nd-border)' }}>
            <div className={`flex items-center gap-2 text-[11px] px-2.5 py-1.5 rounded-lg ${aiReady ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'nd-elevated'}`} style={aiReady ? undefined : { color: 'var(--nd-ink-2)' }}>
              <Brain className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{aiReady ? (isLocalAi ? tr(lang, 'Локальный ИИ готов') : tr(lang, 'ИИ-соавтор')) : tr(lang, 'ИИ не подключён')}</span>
            </div>

            {showTutorialButton && onStartTutorial && (
              <button
                onClick={onStartTutorial}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border nd-border nd-hover text-xs font-medium transition-colors"
              >
                <GraduationCap className="w-3.5 h-3.5 text-accent dark:text-dark-accent" />
                <span>{tr(lang, 'Пройти обучение')}</span>
              </button>
            )}

            <div className="flex items-center justify-between gap-1.5">
              <LanguageSwitcher />
              <div className="flex items-center gap-1">
                <button
                  onClick={cycleTheme}
                  title={tr(lang, 'Сменить тему')}
                  className="p-2 rounded-lg nd-hover transition-colors"
                  style={{ color: 'var(--nd-ink-2)' }}
                >
                  <ThemeIcon className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setShowSettings(true)}
                  title={tr(lang, 'Настройки')}
                  className="p-2 rounded-lg nd-hover transition-colors"
                  style={{ color: 'var(--nd-ink-2)' }}
                >
                  <Settings className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* Right Floating Content Sheet */}
        <main className="flex-1 min-w-0 rounded-2xl nd-sheet flex flex-col overflow-hidden">
          {/* Top Segmented Tabs + Unified Search */}
          <div className="px-5 py-3.5 border-b flex items-center justify-between gap-3 flex-wrap shrink-0" style={{ borderColor: 'var(--nd-border)' }}>
            <CrystalTabRail
              activeKey={ndTab}
              className="p-1 gap-0.5 rounded-xl border nd-border nd-surface"
            >
              {([
                { id: 'all', label: tr(lang, 'Все') },
                { id: 'projects', label: `${tr(lang, 'Проекты')} (${projects.length})` },
                { id: 'templates', label: `${tr(lang, 'Шаблоны')} (${templates.length})` },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  data-cg-item="true"
                  data-cg-active={ndTab === tab.id ? 'true' : undefined}
                  onClick={() => setNdTab(tab.id)}
                  className={`keth-fluid-btn px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                    ndTab === tab.id
                      ? 'text-accent dark:text-dark-accent font-semibold'
                      : 'nd-hover'
                  }`}
                  style={ndTab === tab.id ? undefined : { color: 'var(--nd-ink-2)' }}
                >
                  {tab.label}
                </button>
              ))}
            </CrystalTabRail>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--nd-ink-3)' }} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr(lang, 'Поиск...')}
                className="input text-xs pl-8 py-1.5"
              />
            </div>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-7">
            {ndTab === 'projects' && ndProjectsSection}
            {ndTab === 'templates' && ndTemplatesSection}
            {ndTab === 'all' && (
              homeBlockOrder === 'templates-first'
                ? <>{ndTemplatesSection}{ndProjectsSection}</>
                : <>{ndProjectsSection}{ndTemplatesSection}</>
            )}
            <div className="text-center pt-4 text-[11px]" style={{ color: 'var(--nd-ink-3)' }}>
              {tr(lang, appConfig.welcomeFooterKey)}
            </div>
          </div>
        </main>

        {modals}
      </div>
    );
  }

  // CLASSIC WELCOME SCREEN — Warm Literary Workshop
  const templatesBlock = (
    <div className="mb-8">
      <div className="flex items-center justify-between mb-3.5 gap-3 flex-wrap">
        <h2 className="text-xl font-bold tracking-tight flex items-center gap-2">
          <Copy className="w-5 h-5 text-accent dark:text-dark-accent" />
          {tr(lang, 'Начать с шаблона')}
          <span className="text-sm font-normal text-ink-tertiary">({filteredTemplates.length})</span>
        </h2>
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={exportAllTemplates} disabled={templates.length === 0} title={tr(lang, 'Экспорт всех шаблонов')} className="btn btn-secondary text-sm py-1.5 flex items-center gap-1.5 disabled:opacity-50">
            <Download className="w-4 h-4" /> {tr(lang, 'Экспорт всех')}
          </button>
          <button onClick={() => setShowTemplateDialog(true)} className="btn btn-secondary text-sm py-1.5 flex items-center gap-1.5">
            <Plus className="w-4 h-4" /> {tr(lang, 'Создать шаблон')}
          </button>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-ink-tertiary" />
            <input value={tplQuery} onChange={(e) => setTplQuery(e.target.value)} placeholder={tr(lang, 'Поиск шаблона...')} className="input text-sm pl-9 py-1.5 w-52" />
          </div>
        </div>
      </div>
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))' }}>
        {filteredTemplates.map((t) => (
          <div key={t.id} className="card text-left hover:shadow-md hover:border-accent/50 dark:hover:border-dark-accent/50 transition-all p-4 flex flex-col">
            <button onClick={() => createProjectFromTemplate(t.id)} className="flex flex-col items-start justify-start w-full text-left flex-1 pb-2">
              <div className="w-full truncate text-[10px] leading-4 h-4 font-medium uppercase tracking-wider text-accent/80 dark:text-dark-accent/80 mb-1">
                {tr(lang, workKindLabels[t.workKind as keyof typeof workKindLabels] ?? t.workKind)}
              </div>
              <div
                data-i18n-ignore
                title={trTemplate(lang, t.id, 'name', t.name)}
                className="w-full font-semibold text-sm leading-5 h-5 truncate mb-1"
              >
                {trTemplate(lang, t.id, 'name', t.name)}
              </div>
              <div
                data-i18n-ignore
                title={trTemplate(lang, t.id, 'description', t.description)}
                className="w-full text-xs leading-4 text-ink-secondary dark:text-dark-text-secondary line-clamp-3"
              >
                {trTemplate(lang, t.id, 'description', t.description)}
              </div>
            </button>
            {pendingTemplateDelete === t.id ? (
              <div className="flex items-center gap-2 mt-auto pt-3 flex-wrap">
                {templateDeleteStage === 1 && (
                  <button onClick={() => setTemplateDeleteStage(2)} className="text-xs px-2 py-1 rounded bg-red-500 text-white">
                    {tr(lang, 'Удалить шаблон')}
                  </button>
                )}
                {templateDeleteStage === 2 && (
                  <button onClick={() => deleteTemplate(t.id)} className="text-xs px-2 py-1 rounded bg-red-600 text-white animate-pulse">
                    {tr(lang, 'Да, удалить безвозвратно')}
                  </button>
                )}
                <button onClick={() => { setPendingTemplateDelete(null); setTemplateDeleteStage(0); }} className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated">
                  {tr(lang, 'Отмена')}
                </button>
              </div>
            ) : (
              <div className="flex justify-end gap-1 mt-auto pt-2">
                <button
                  onClick={() => exportTemplate(t.id)}
                  title={tr(lang, 'Экспорт шаблона')}
                  className="p-2 rounded-lg hover:bg-accent/10 text-accent dark:text-dark-accent">
                  <Download className="w-4 h-4" />
                </button>
                <button
                  onClick={() => { setPendingTemplateDelete(t.id); setTemplateDeleteStage(1); }}
                  title={tr(lang, 'Удалить шаблон')}
                  className="p-2 rounded-lg hover:bg-red-500/10 text-red-500">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        ))}
        {filteredTemplates.length === 0 && (
          <div className="text-sm text-ink-tertiary py-4">{tr(lang, 'Шаблоны не найдены.')}</div>
        )}
      </div>
    </div>
  );

  const projectsBlock = (
    <div className="mb-8">
      <div className="flex items-center justify-between mb-3.5 gap-3 flex-wrap">
        <h2 className="text-xl font-bold tracking-tight flex items-center gap-2">
          <FolderOpen className="w-5 h-5 text-accent dark:text-dark-accent" />
          {tr(lang, 'Недавние проекты')}
        </h2>
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-ink-tertiary" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr(lang, 'Поиск...')} className="input text-sm pl-9 py-1.5 w-56" />
        </div>
      </div>
      {filtered.length === 0 ? (
        <p className="text-sm text-ink-tertiary dark:text-dark-text-tertiary py-6 text-center">{tr(lang, 'Проектов пока нет. Создайте первый.')}</p>
      ) : (
        <div className="grid gap-3">
          {filtered.map((project) => {
            const pct = project.wordGoal > 0 ? Math.min(100, Math.round((project.words / project.wordGoal) * 100)) : 0;
            return (
              <div key={project.id} onContextMenu={(e) => openProjectCardMenu(e, project)} className="card flex items-center justify-between p-5 hover:shadow-md hover:border-accent/50 dark:hover:border-dark-accent/50 transition-all">
                <button onClick={() => loadProject(project.id)} className="flex-1 min-w-0 text-left flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-0.5 min-w-0">
                      <h3 data-i18n-ignore className="text-lg font-semibold tracking-tight truncate">{project.title}</h3>
                      {openProjectIds.has(project.id) && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          {tr(lang, 'Открыт')}
                        </span>
                      )}
                    </div>
                    <p data-i18n-ignore className="text-sm text-ink-secondary dark:text-dark-text-secondary">
                      {project.author || tr(lang, 'Без автора')} · {tr(lang, workKindLabels[project.workKind as keyof typeof workKindLabels] ?? project.workKind)}
                    </p>
                    {project.wordGoal > 0 && (
                      <div className="mt-2 max-w-xs h-1.5 bg-border-light dark:bg-dark-border rounded-full overflow-hidden">
                        <div className="h-full bg-accent dark:bg-dark-accent rounded-full transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </div>
                  <div className="text-right ml-4 tabular-nums">
                    <div className="text-lg font-semibold text-accent dark:text-dark-accent">{formatNumber(lang, project.words)}</div>
                    <div className="text-xs text-ink-tertiary dark:text-dark-text-tertiary">{project.wordGoal > 0 ? tr(lang, 'из {goal}', { goal: formatNumber(lang, project.wordGoal) }) : tr(lang, 'слов')}</div>
                  </div>
                </button>
                {pendingDelete === project.id ? (
                  <div className="flex items-center gap-2 ml-4">
                    {deleteStage === 1 && (
                      <button onClick={() => setDeleteStage(2)} className="text-xs px-2 py-1 rounded bg-red-500 text-white">
                        {tr(lang, 'Удалить навсегда')}
                      </button>
                    )}
                    {deleteStage === 2 && (
                      <button
                        onClick={async () => { await deleteProject(project.id); setPendingDelete(null); setDeleteStage(0); }}
                        className="text-xs px-2 py-1 rounded bg-red-600 text-white animate-pulse">
                        {tr(lang, 'Да, удалить безвозвратно')}
                      </button>
                    )}
                    <button onClick={() => { setPendingDelete(null); setDeleteStage(0); }} className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated">
                      {tr(lang, 'Отмена')}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 ml-4">
                    {openProjectIds.has(project.id) && (
                      <button
                        onClick={() => void closeOpenProject(project.id)}
                        title={tr(lang, 'Закрыть проект')}
                        className="px-2 py-1.5 rounded-lg border border-border-light dark:border-dark-border hover:border-rose-500/40 hover:bg-rose-500/10 text-xs text-ink-secondary hover:text-rose-500 flex items-center gap-1 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{tr(lang, 'Закрыть')}</span>
                      </button>
                    )}
                    <button
                      onClick={() => exportProject(project.id)}
                      title={tr(lang, 'Экспорт проекта')}
                      className="p-2 rounded-lg hover:bg-accent/10 text-accent dark:text-dark-accent">
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => { setPendingDelete(project.id); setDeleteStage(1); }}
                      title={tr(lang, 'Удалить проект')}
                      className="p-2 rounded-lg hover:bg-red-500/10 text-red-500">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="h-full overflow-auto custom-scrollbar bg-gradient-to-br from-paper via-paper to-paper-elevated dark:from-dark-bg dark:via-dark-bg dark:to-dark-surface">
      <div className="max-w-5xl w-full mx-auto px-4 py-6 md:px-8 md:py-10">
        {/* Literary Header */}
        <div className="flex items-center justify-between mb-8 flex-wrap gap-3">
          <div className="flex items-center gap-3.5">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-accent/10 border border-accent/20 shadow-sm overflow-hidden">
              <img src={emblem} alt="Ketharune" className="w-10 h-10 object-contain" />
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-accent to-accent-hover bg-clip-text text-transparent">Ketharune</h1>
              <p className="text-sm text-ink-secondary dark:text-dark-text-secondary tabular-nums">{tr(lang, 'Мастерская писателя ·')} {projects.length} {tr(lang, 'проектов')} · {formatNumber(lang, totalWords)} {tr(lang, 'слов')}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className={`flex items-center gap-2 text-xs px-3 py-1.5 rounded-full border ${aiReady ? 'bg-green-500/10 border-green-500/25 text-green-600 dark:text-green-400' : 'bg-paper-surface dark:bg-dark-surface border-border-light dark:border-dark-border text-ink-secondary'}`}>
              <Brain className="w-3.5 h-3.5" /> {aiReady ? (isLocalAi ? tr(lang, 'Локальный ИИ готов') : tr(lang, 'ИИ-соавтор')) : tr(lang, 'ИИ не подключён')}
            </div>
            <LanguageSwitcher />
            {showTutorialButton && onStartTutorial && (
              <button
                onClick={onStartTutorial}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface hover:border-accent dark:hover:border-dark-accent text-xs font-medium transition-colors"
                title={tr(lang, 'Пройти обучение')}
              >
                <GraduationCap className="w-4 h-4 text-accent dark:text-dark-accent" />
                <span>{tr(lang, 'Пройти обучение')}</span>
              </button>
            )}
            <button onClick={cycleTheme} title={tr(lang, 'Сменить тему')} className="p-2 rounded-lg border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface hover:border-accent dark:hover:border-dark-accent transition-colors">
              <ThemeIcon className="w-4 h-4" />
            </button>
            <button onClick={() => setShowSettings(true)} title={tr(lang, 'Настройки')} className="p-2 rounded-lg border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface hover:border-accent dark:hover:border-dark-accent transition-colors">
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tactile Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mb-8">
          <button onClick={createProject} className="group p-5 rounded-2xl bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border hover:border-accent dark:hover:border-dark-accent transition-all shadow-sm hover:shadow-md flex items-center text-left w-full">
            <div className="flex items-center gap-4 w-full min-w-0">
              <div className="w-12 h-12 rounded-xl bg-accent/12 dark:bg-dark-accent/15 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
                <Plus className="w-6 h-6 text-accent dark:text-dark-accent" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base leading-5 font-semibold group-hover:text-accent dark:group-hover:text-dark-accent transition-colors">{tr(lang, 'Новый проект')}</h3>
                <p className="text-xs leading-4 mt-0.5 text-ink-secondary dark:text-dark-text-secondary">{tr(lang, 'Чистый лист')}</p>
              </div>
            </div>
          </button>
          <button onClick={openProject} disabled={isBusy} className="group p-5 rounded-2xl bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border hover:border-accent dark:hover:border-dark-accent transition-all shadow-sm hover:shadow-md flex items-center text-left w-full disabled:opacity-50">
            <div className="flex items-center gap-4 w-full min-w-0">
              <div className="w-12 h-12 rounded-xl bg-accent/12 dark:bg-dark-accent/15 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
                <FolderOpen className="w-6 h-6 text-accent dark:text-dark-accent" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base leading-5 font-semibold group-hover:text-accent dark:group-hover:text-dark-accent transition-colors">{isBusy ? tr(lang, 'Открытие...') : tr(lang, 'Открыть проект')}</h3>
                <p className="text-xs leading-4 mt-0.5 text-ink-secondary dark:text-dark-text-secondary">{tr(lang, 'Импорт файла .json / .scrip')}</p>
              </div>
            </div>
          </button>
          <button onClick={() => importMarkdownVault()} disabled={isBusy} className="group p-5 rounded-2xl bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border hover:border-accent dark:hover:border-dark-accent transition-all shadow-sm hover:shadow-md flex items-center text-left w-full disabled:opacity-50">
            <div className="flex items-center gap-4 w-full min-w-0">
              <div className="w-12 h-12 rounded-xl bg-accent/12 dark:bg-dark-accent/15 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
                <Download className="w-6 h-6 text-accent dark:text-dark-accent" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base leading-5 font-semibold group-hover:text-accent dark:group-hover:text-dark-accent transition-colors">{isImporting ? tr(lang, 'Импорт...') : tr(lang, 'Импорт папки Markdown (.md)')}</h3>
                <p className="text-xs leading-4 mt-0.5 text-ink-secondary dark:text-dark-text-secondary">{tr(lang, 'Папка-хранилище (.md с frontmatter)')}</p>
              </div>
            </div>
          </button>
          <button onClick={() => importManuscriptArchive()} disabled={isBusy} className="group p-5 rounded-2xl bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border hover:border-accent dark:hover:border-dark-accent transition-all shadow-sm hover:shadow-md flex items-center text-left w-full disabled:opacity-50">
            <div className="flex items-center gap-4 w-full min-w-0">
              <div className="w-12 h-12 rounded-xl bg-accent/12 dark:bg-dark-accent/15 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
                <Download className="w-6 h-6 text-accent dark:text-dark-accent" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base leading-5 font-semibold group-hover:text-accent dark:group-hover:text-dark-accent transition-colors">{tr(lang, 'Импорт архива рукописи')}</h3>
                <p className="text-xs leading-4 mt-0.5 text-ink-secondary dark:text-dark-text-secondary">{tr(lang, 'Файл .scriv')}</p>
              </div>
            </div>
          </button>
          <button
            onClick={() => setShowAcademy(true)}
            className="md:col-span-2 group p-5 rounded-2xl border-2 border-accent/35 dark:border-dark-accent/35 bg-accent/5 dark:bg-dark-accent/10 hover:border-accent dark:hover:border-dark-accent transition-all shadow-sm hover:shadow-md text-left"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-accent/15 dark:bg-dark-accent/15 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
                  <GraduationCap className="w-6 h-6 text-accent dark:text-dark-accent" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-semibold tracking-tight text-accent dark:text-dark-accent">{tr(lang, 'Академия письма')}</h3>
                  <p className="text-sm text-ink-secondary dark:text-dark-text-secondary">
                    {tr(lang, 'Персональные курсы от рассказов до статей в журналы: выберите роль, формат и объём')}
                  </p>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-accent dark:text-dark-accent shrink-0 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>
        </div>

        {/* Blocks in user-selected order */}
        {homeBlockOrder === 'templates-first' ? <>{templatesBlock}{projectsBlock}</> : <>{projectsBlock}{templatesBlock}</>}

        <div className="text-center mt-10 text-xs text-ink-tertiary dark:text-dark-text-tertiary">
          {tr(lang, appConfig.welcomeFooterKey)}
        </div>
      </div>
      {modals}
    </div>
  );
}
