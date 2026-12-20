import {
  Menu, Search, Settings, SlidersHorizontal, Plus, X, MoreVertical,
  PenLine, LayoutGrid, ListTree, Share2, GitBranch, Library, Network,
  BarChart3, Brain, Database, Download, Palette, Timer, Command, GraduationCap,
} from 'lucide-react';
import type { ViewMode } from '../types';
import { useStore } from '../store/useStore';
import { t } from '../i18n';

const VIEWS: Array<{ id: ViewMode; label: string; icon: React.ElementType }> = [
  { id: 'editor', label: 'Редактор', icon: PenLine },
  { id: 'corkboard', label: 'Карточки', icon: LayoutGrid },
  { id: 'outline', label: 'Структура', icon: ListTree },
  { id: 'timeline', label: 'Таймлайн', icon: GitBranch },
  { id: 'research', label: 'Исследования', icon: Library },
  { id: 'mindmap', label: 'Интеллект-карта', icon: Network },
  { id: 'graph', label: 'Граф', icon: Share2 },
  { id: 'analytics', label: 'Аналитика', icon: BarChart3 },
  { id: 'ai', label: 'ИИ-соавтор', icon: Brain },
  { id: 'database', label: 'База данных', icon: Database },
  { id: 'academy', label: 'Академия', icon: GraduationCap },
];

const PRIMARY: ViewMode[] = ['editor', 'corkboard', 'outline', 'graph'];

/**
 * Material Design 3 — Top App Bar
 * Safe area inset + 48dp touch targets
 */
export function MobileTopBar({ title, onMenu, onSearch, onSettings, onInspector, canInspector, onNewDoc }: {
  title: string;
  onMenu: () => void;
  onSearch: () => void;
  onSettings: () => void;
  onInspector: () => void;
  canInspector: boolean;
  onNewDoc: () => void;
}) {
  const lang = useStore((s) => s.language);
  return (
    <div
      className="flex items-center gap-0.5 px-1 border-b border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface no-select"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      <button onClick={onMenu} title={t(lang, 'Менеджер проекта')} className="p-3 rounded-xl active:bg-paper-elevated dark:active:bg-dark-elevated">
        <Menu className="w-5 h-5" />
      </button>
      <div className="flex-1 min-w-0 text-center">
        <div data-i18n-ignore className="text-sm font-semibold truncate px-1">{title || 'Ketharune'}</div>
      </div>
      <button onClick={onNewDoc} title={t(lang, 'Новый документ')} className="p-3 rounded-xl active:bg-paper-elevated dark:active:bg-dark-elevated">
        <Plus className="w-5 h-5" />
      </button>
      <button onClick={onSearch} title={t(lang, 'Поиск')} className="p-3 rounded-xl active:bg-paper-elevated dark:active:bg-dark-elevated">
        <Search className="w-5 h-5" />
      </button>
      {canInspector && (
        <button onClick={onInspector} title={t(lang, 'Свойства')} className="p-3 rounded-xl active:bg-paper-elevated dark:active:bg-dark-elevated">
          <SlidersHorizontal className="w-5 h-5" />
        </button>
      )}
      <button onClick={onSettings} title={t(lang, 'Настройки')} className="p-3 rounded-xl active:bg-paper-elevated dark:active:bg-dark-elevated">
        <Settings className="w-5 h-5" />
      </button>
    </div>
  );
}

/**
 * Material Design 3 — Bottom Navigation Bar
 * Active indicator pill + safe area inset + 48dp touch targets
 */
export function MobileBottomNav({ view, onChange, onMore }: {
  view: ViewMode;
  onChange: (v: ViewMode) => void;
  onMore: () => void;
}) {
  const lang = useStore((s) => s.language);
  return (
    <div
      className="flex items-stretch border-t border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface no-select"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {PRIMARY.map((id) => {
        const item = VIEWS.find((v) => v.id === id)!;
        const Icon = item.icon;
        const active = view === id;
        return (
          <button
            key={id}
            onClick={() => onChange(id)}
            className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[48px] transition-colors ${
              active ? 'text-accent dark:text-dark-accent' : 'text-ink-secondary dark:text-dark-text-secondary'
            }`}
          >
            <span className={`px-3 py-0.5 rounded-full transition-colors ${active ? 'bg-accent/20 dark:bg-dark-accent/20' : ''}`}>
              <Icon className="w-5 h-5" />
            </span>
            <span className="text-[10px] truncate max-w-full px-0.5 leading-tight">{t(lang, item.label)}</span>
          </button>
        );
      })}
      <button onClick={onMore} className="flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[48px] text-ink-secondary dark:text-dark-text-secondary">
        <span className="px-3 py-0.5 rounded-full">
          <MoreVertical className="w-5 h-5" />
        </span>
        <span className="text-[10px] leading-tight">{t(lang, 'Ещё')}</span>
      </button>
    </div>
  );
}

/**
 * Material Design 3 — More Sheet (bottom sheet with drag handle)
 */
export function MobileMoreSheet({ onClose, onView, onSearch, onExport, onSettings, onProjectSettings, onFocusTimer, onCommand }: {
  onClose: () => void;
  onView: (v: ViewMode) => void;
  onSearch: () => void;
  onExport: () => void;
  onSettings: () => void;
  onProjectSettings: () => void;
  onFocusTimer: () => void;
  onCommand: () => void;
}) {
  const view = useStore((s) => s.view);
  const showAcademyInProject = useStore((s) => s.showAcademyInProject);
  const lang = useStore((s) => s.language);
  const visibleViews = showAcademyInProject ? VIEWS : VIEWS.filter((v) => v.id !== 'academy');
  return (
    <div className="fixed inset-0 z-[60] flex flex-col justify-end" onPointerDown={onClose}>
      <div className="absolute inset-0 bg-black/40" />
      <div
        className="relative bg-paper-surface dark:bg-dark-surface rounded-t-3xl max-h-[80vh] overflow-auto custom-scrollbar"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 8px)' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-center py-2 sticky top-0 bg-paper-surface dark:bg-dark-surface z-10">
          <div className="w-10 h-1 rounded-full bg-ink-tertiary/40" />
        </div>
        <div className="px-3 pb-2 grid grid-cols-4 gap-1">
          {visibleViews.map((v) => {
            const Icon = v.icon;
            const active = view === v.id;
            return (
              <button
                key={v.id}
                onClick={() => { onView(v.id); onClose(); }}
                className={`flex flex-col items-center gap-1 py-3 rounded-2xl text-[10px] min-h-[56px] transition-colors ${
                  active
                    ? 'bg-accent/10 text-accent dark:bg-dark-accent/10 dark:text-dark-accent'
                    : 'active:bg-paper-elevated dark:active:bg-dark-elevated text-ink-secondary dark:text-dark-text-secondary'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-center leading-tight">{t(lang, v.label)}</span>
              </button>
            );
          })}
        </div>
        <div className="border-t border-border-light dark:border-dark-border px-2 py-1.5">
          {[
            { label: 'Поиск', icon: Search, run: onSearch },
            { label: 'Экспорт', icon: Download, run: onExport },
            { label: 'Настройки', icon: Palette, run: onSettings },
            { label: 'Параметры проекта', icon: Settings, run: onProjectSettings },
            { label: 'Таймер фокуса', icon: Timer, run: onFocusTimer },
            { label: 'Команды', icon: Command, run: onCommand },
          ].map((a) => {
            const Icon = a.icon;
            return (
              <button
                key={a.label}
                onClick={() => { onClose(); a.run(); }}
                className="w-full flex items-center gap-3 px-3 py-3.5 rounded-xl active:bg-paper-elevated dark:active:bg-dark-elevated text-sm min-h-[48px]"
              >
                <Icon className="w-5 h-5 text-ink-secondary dark:text-dark-text-secondary" />
                {t(lang, a.label)}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * Material Design 3 — Navigation Drawer (left slide-out)
 */
export function MobileDrawer({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[60]" onPointerDown={onClose}>
      <div className="absolute inset-0 bg-black/40" />
      <div
        className="absolute left-0 top-0 bottom-0 w-[86vw] max-w-[340px] bg-paper dark:bg-dark-bg shadow-2xl flex flex-col rounded-r-3xl"
        style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-border-light dark:border-dark-border">
          <span className="text-sm font-semibold">{title}</span>
          <button onClick={onClose} className="p-2.5 rounded-xl active:bg-paper-elevated dark:active:bg-dark-elevated">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-hidden">{children}</div>
      </div>
    </div>
  );
}

/**
 * Material Design 3 — Modal Sheet (bottom sheet for properties)
 */
export function MobileSheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[60] flex flex-col justify-end" onPointerDown={onClose}>
      <div className="absolute inset-0 bg-black/40" />
      <div
        className="relative bg-paper dark:bg-dark-bg rounded-t-3xl h-[72vh] flex flex-col overflow-hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-center pt-2">
          <div className="w-10 h-1 rounded-full bg-ink-tertiary/40" />
        </div>
        <div className="flex items-center justify-between px-4 py-2 border-b border-border-light dark:border-dark-border">
          <span className="text-sm font-semibold">{title}</span>
          <button onClick={onClose} className="p-2.5 rounded-xl active:bg-paper-elevated dark:active:bg-dark-elevated">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-auto custom-scrollbar">{children}</div>
      </div>
    </div>
  );
}

/**
 * Material Design 3 — Floating Action Button (FAB)
 */
export function MobileFAB({ onClick, icon: Icon = Plus }: { onClick: () => void; icon?: React.ElementType }) {
  return (
    <button
      onClick={onClick}
      className="fixed z-40 w-14 h-14 rounded-2xl bg-accent text-white shadow-lg flex items-center justify-center active:scale-95 transition-transform"
      style={{ right: 'calc(16px + env(safe-area-inset-right))', bottom: 'calc(72px + env(safe-area-inset-bottom))' }}
    >
      <Icon className="w-6 h-6" />
    </button>
  );
}