import { useStore } from '../../store/useStore';
import { t } from '../../i18n';
import emblem from '../../assets/emblem.png';
import {
  PenLine, LayoutGrid, ListTree, GitBranch, Library, Network, Share2,
  BarChart3, Brain, Database, GraduationCap, Sun, Moon, BookMarked,
  Keyboard, Settings, PanelLeftOpen, PanelLeftClose,
} from 'lucide-react';
import type { ViewMode } from '../../types';
import { switchViewSmooth } from '../../utils/prefetchViews';
import { CrystalTabRail } from '../CrystalTabRail';

interface RailSection {
  title: string;
  items: Array<{ id: ViewMode; label: string; icon: React.ElementType }>;
}

const RAIL_SECTIONS: RailSection[] = [
  {
    title: 'Рукопись',
    items: [
      { id: 'editor', label: 'Письмо', icon: PenLine },
      { id: 'corkboard', label: 'Карточки', icon: LayoutGrid },
      { id: 'outline', label: 'Структура', icon: ListTree },
      { id: 'timeline', label: 'Таймлайн', icon: GitBranch },
    ],
  },
  {
    title: 'Мир',
    items: [
      { id: 'research', label: 'Исследования', icon: Library },
      { id: 'mindmap', label: 'Интеллект-карта', icon: Network },
      { id: 'graph', label: 'Граф', icon: Share2 },
    ],
  },
  {
    title: 'Студия',
    items: [
      { id: 'analytics', label: 'Аналитика', icon: BarChart3 },
      { id: 'ai', label: 'ИИ-соавтор', icon: Brain },
      { id: 'database', label: 'База данных', icon: Database },
      { id: 'academy', label: 'Академия', icon: GraduationCap },
    ],
  },
];

interface NewDesignNavRailProps {
  expanded: boolean;
  onToggleExpand: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
}

export function NewDesignNavRail({
  expanded,
  onToggleExpand,
  onOpenSettings,
  onOpenShortcuts,
}: NewDesignNavRailProps) {
  const view = useStore((s) => s.view);
  const hasProject = useStore((s) => s.currentProject !== null);
  const lang = useStore((s) => s.language);
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const showTutorialButton = useStore((s) => s.showTutorialButton);
  const showAcademyInProject = useStore((s) => s.showAcademyInProject);
  const startTutorial = useStore((s) => s.startTutorial);

  if (!hasProject) return null;

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'sepia' ? BookMarked : Sun;
  const themeName = theme === 'light' ? t(lang, 'Светлая') : theme === 'dark' ? t(lang, 'Тёмная') : t(lang, 'Сепия');

  return (
    <aside
      data-tutorial="view-nav"
      className={`sidebar-panel nd-chrome flex-shrink-0 flex flex-col justify-between py-2.5 px-2 select-none transition-[width] duration-150 ${
        expanded ? 'w-48' : 'w-[54px]'
      }`}
    >
      {/* Top: Brand & Rail Expand/Collapse */}
      <div className="flex flex-col gap-3 min-h-0 flex-1">
        <button
          onClick={onToggleExpand}
          title={expanded ? t(lang, 'Свернуть панель') : t(lang, 'Развернуть панель')}
          className={`h-9 rounded-xl border border-border-light/60 dark:border-dark-border/60 flex items-center gap-2 transition-all hover:border-accent/50 hover:bg-accent/10 ${
            expanded ? 'px-2.5 justify-start' : 'justify-center'
          }`}
        >
          <div className="w-6 h-6 rounded-lg bg-accent/12 dark:bg-dark-accent/15 flex items-center justify-center shrink-0">
            <img src={emblem} alt="Ketharune" className="w-4 h-4 object-contain" draggable={false} />
          </div>
          {expanded ? (
            <div className="flex items-center justify-between flex-1 min-w-0">
              <span className="text-xs font-semibold leading-tight tracking-tight truncate">Ketharune</span>
              <PanelLeftClose className="w-3.5 h-3.5 text-ink-secondary dark:text-dark-text-secondary shrink-0" />
            </div>
          ) : null}
        </button>

        {/* Grouped Views */}
        <nav className="flex-1 overflow-y-auto custom-scrollbar pr-0.5">
          <CrystalTabRail seamless activeKey={`${view}:${expanded}:${showAcademyInProject}`} className="flex-col items-stretch gap-2.5 w-full">
            {RAIL_SECTIONS.map((section, sIdx) => (
              <div key={section.title} className="flex flex-col gap-0.5 w-full">
                {sIdx > 0 && !expanded && (
                  <div className="h-px mx-2 my-1" style={{ backgroundColor: 'var(--nd-border)' }} />
                )}
                {expanded && (
                  <div
                    className="px-2.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--nd-ink-3)' }}
                  >
                    {t(lang, section.title)}
                  </div>
                )}
                {section.items
                  .filter((v) => showAcademyInProject || v.id !== 'academy')
                  .map((v) => {
                  const Icon = v.icon;
                  const active = view === v.id;
                  return (
                    <button
                      key={v.id}
                      data-cg-item="true"
                      data-cg-active={active ? 'true' : undefined}
                      onClick={() => switchViewSmooth(v.id)}
                      title={expanded ? undefined : t(lang, v.label)}
                      aria-label={t(lang, v.label)}
                      className={`keth-fluid-btn relative h-9 rounded-xl flex items-center gap-2.5 transition-all w-full ${
                        expanded ? 'px-2.5 justify-start' : 'justify-center'
                      } ${
                        active
                          ? 'bg-accent/12 dark:bg-dark-accent/15 text-accent dark:text-dark-accent font-medium'
                          : 'hover:text-ink dark:hover:text-dark-text nd-hover'
                      }`}
                      style={active ? undefined : { color: 'var(--nd-ink-2)' }}
                    >
                      {active && (
                        <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full bg-accent dark:bg-dark-accent" />
                      )}
                      <Icon className={`w-[17px] h-[17px] shrink-0 ${active ? 'stroke-[2.2]' : 'stroke-[1.75]'}`} />
                      {expanded && (
                        <span className="text-[12.5px] truncate">{t(lang, v.label)}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </CrystalTabRail>
        </nav>
      </div>

      {/* Bottom Utility Dock */}
      <div
        className="pt-2 mt-2 border-t flex flex-col gap-0.5"
        style={{ borderColor: 'var(--nd-border)' }}
      >
        <button
          onClick={() => setTheme(theme === 'light' ? 'dark' : theme === 'dark' ? 'sepia' : 'light')}
          title={`${t(lang, 'Сменить тему')} (${themeName})`}
          aria-label={t(lang, 'Сменить тему')}
          className={`h-8 rounded-lg flex items-center gap-2.5 transition-colors nd-hover ${
            expanded ? 'px-2.5 justify-start' : 'justify-center'
          }`}
          style={{ color: 'var(--nd-ink-2)' }}
        >
          <ThemeIcon className="w-4 h-4 shrink-0" />
          {expanded && <span className="text-xs truncate">{themeName}</span>}
        </button>

        <button
          onClick={onOpenShortcuts}
          title={t(lang, 'Горячие клавиши (Ctrl+/)')}
          aria-label={t(lang, 'Горячие клавиши (Ctrl+/)')}
          className={`h-8 rounded-lg flex items-center gap-2.5 transition-colors nd-hover ${
            expanded ? 'px-2.5 justify-start' : 'justify-center'
          }`}
          style={{ color: 'var(--nd-ink-2)' }}
        >
          <Keyboard className="w-4 h-4 shrink-0" />
          {expanded && <span className="text-xs truncate">{t(lang, 'Горячие клавиши')}</span>}
        </button>

        {showTutorialButton && (
          <button
            onClick={startTutorial}
            title={t(lang, 'Обучение')}
            aria-label={t(lang, 'Обучение')}
            className={`h-8 rounded-lg flex items-center gap-2.5 transition-colors nd-hover ${
              expanded ? 'px-2.5 justify-start' : 'justify-center'
            }`}
            style={{ color: 'var(--nd-ink-2)' }}
          >
            <GraduationCap className="w-4 h-4 shrink-0" />
            {expanded && <span className="text-xs truncate">{t(lang, 'Обучение')}</span>}
          </button>
        )}

        <button
          data-tutorial="settings"
          onClick={onOpenSettings}
          title={t(lang, 'Настройки')}
          aria-label={t(lang, 'Настройки')}
          className={`h-8 rounded-lg flex items-center gap-2.5 transition-colors nd-hover ${
            expanded ? 'px-2.5 justify-start' : 'justify-center'
          }`}
          style={{ color: 'var(--nd-ink-2)' }}
        >
          <Settings className="w-4 h-4 shrink-0" />
          {expanded && <span className="text-xs truncate">{t(lang, 'Настройки')}</span>}
        </button>

        <button
          onClick={onToggleExpand}
          title={expanded ? t(lang, 'Свернуть панель') : t(lang, 'Развернуть панель')}
          aria-label={expanded ? t(lang, 'Свернуть панель') : t(lang, 'Развернуть панель')}
          className={`h-8 rounded-lg flex items-center gap-2.5 transition-colors nd-hover mt-0.5 ${
            expanded ? 'px-2.5 justify-start' : 'justify-center'
          }`}
          style={{ color: 'var(--nd-ink-3)' }}
        >
          {expanded ? <PanelLeftClose className="w-4 h-4 shrink-0" /> : <PanelLeftOpen className="w-4 h-4 shrink-0" />}
          {expanded && <span className="text-[11px] truncate">{t(lang, 'Свернуть панель')}</span>}
        </button>
      </div>
    </aside>
  );
}
