import { memo } from 'react';
import {
  PenLine,
  LayoutGrid,
  ListTree,
  GitBranch,
  Library,
  Network,
  BarChart3,
  Brain,
  Share2,
  Database,
  GraduationCap,
} from 'lucide-react';
import { useStore } from '../store/useStore';
import { t } from '../i18n';
import type { ViewMode } from '../types';
import { switchViewSmooth } from '../utils/prefetchViews';
import { CrystalTabRail } from './CrystalTabRail';

const views: Array<{ id: ViewMode; label: string; icon: React.ElementType; hint: string; group: number }> = [
  { id: 'editor', label: 'Редактор', icon: PenLine, hint: 'Письмо', group: 0 },
  { id: 'corkboard', label: 'Карточки', icon: LayoutGrid, hint: 'Доска сцен', group: 0 },
  { id: 'outline', label: 'Структура', icon: ListTree, hint: 'План и линии', group: 0 },
  { id: 'timeline', label: 'Таймлайн', icon: GitBranch, hint: 'Хронология', group: 0 },
  { id: 'research', label: 'Исследования', icon: Library, hint: 'Персонажи и мир', group: 1 },
  { id: 'mindmap', label: 'Интеллект-карта', icon: Network, hint: 'Ассоциации', group: 1 },
  { id: 'graph', label: 'Граф', icon: Share2, hint: 'Граф фрагментов', group: 1 },
  { id: 'analytics', label: 'Аналитика', icon: BarChart3, hint: 'Стиль и метрики', group: 2 },
  { id: 'ai', label: 'ИИ-соавтор', icon: Brain, hint: 'Нейросеть', group: 2 },
  { id: 'database', label: 'База данных', icon: Database, hint: 'Таблица свойств документов', group: 2 },
  { id: 'academy', label: 'Академия', icon: GraduationCap, hint: 'Академия письма', group: 2 },
];

export const ViewBar = memo(function ViewBar() {
  const view = useStore((s) => s.view);
  const showViewLabels = useStore((s) => s.showViewLabels);
  const showAcademyInProject = useStore((s) => s.showAcademyInProject);
  const lang = useStore((s) => s.language);
  const visibleViews = showAcademyInProject ? views : views.filter((v) => v.id !== 'academy');

  return (
    <div className="h-11 border-b border-border-light dark:border-dark-border bg-paper-surface/95 dark:bg-dark-surface/95 flex items-center px-2.5 gap-0.5 no-select overflow-x-auto no-scrollbar" data-tutorial="view-nav">
      <CrystalTabRail
        activeKey={`${view}:${visibleViews.length}:${showViewLabels}`}
        className="p-0.5 gap-0.5 rounded-full border border-border-light/60 dark:border-dark-border/60 bg-paper/60 dark:bg-dark-bg/40"
      >
        {visibleViews.map((v, idx) => {
          const Icon = v.icon;
          const active = view === v.id;
          const prevGroup = idx > 0 ? visibleViews[idx - 1].group : v.group;
          return (
            <div key={v.id} className="flex items-center h-full shrink-0">
              {idx > 0 && prevGroup !== v.group && (
                <div className="w-px h-4 bg-border-light dark:bg-dark-border mx-1" />
              )}
              <button
                data-cg-item="true"
                data-cg-active={active ? 'true' : undefined}
                onClick={() => switchViewSmooth(v.id)}
                title={t(lang, v.hint)}
                className={`
                  relative h-7 flex items-center gap-2 px-3 text-[13px] font-medium whitespace-nowrap transition-colors rounded-full
                  ${active
                    ? 'text-accent dark:text-dark-accent font-semibold'
                    : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
                  }
                `}
              >
                <Icon className={`w-4 h-4 ${active ? 'stroke-[2.25]' : ''}`} />
                {showViewLabels && <span className="hidden md:inline">{t(lang, v.label)}</span>}
              </button>
            </div>
          );
        })}
      </CrystalTabRail>
    </div>
  );
});