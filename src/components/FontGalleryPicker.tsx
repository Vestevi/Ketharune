import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Star, Check, Plus, X } from 'lucide-react';
import {
  FONT_CATALOG,
  FONT_OPTIONS,
  getFontFamilyCss,
  type FontCategory,
} from '../utils/fonts';
import { t, type Language } from '../i18n';

const FAV_FONTS_KEY = 'ketharune.favFonts.v1';
const PAGE_SIZE = 24;

function loadFavFonts(): string[] {
  try {
    const raw = localStorage.getItem(FAV_FONTS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveFavFonts(list: string[]): void {
  try {
    localStorage.setItem(FAV_FONTS_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
}

type FilterId = 'all' | 'favorites' | FontCategory | 'system';

const FILTERS: Array<{ id: FilterId; label: string }> = [
  { id: 'all', label: 'Все' },
  { id: 'favorites', label: 'Избранные' },
  { id: 'serif', label: 'Книжные' },
  { id: 'sans', label: 'Без засечек' },
  { id: 'slab', label: 'Брусковые' },
  { id: 'mono', label: 'Печатная машинка' },
  { id: 'handwriting', label: 'Рукописные' },
  { id: 'display', label: 'Фэнтези и декор' },
  { id: 'system', label: 'Системные' },
];

interface Props {
  lang: Language;
  value: string;
  onChange: (font: string) => void;
}

export function FontGalleryPicker({ lang, value, onChange }: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterId>('all');
  const [favs, setFavs] = useState<string[]>(() => loadFavFonts());
  const [customFont, setCustomFont] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const listRef = useRef<HTMLDivElement>(null);

  const favSet = useMemo(() => new Set(favs), [favs]);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [query, filter]);

  const toggleFav = (name: string) => {
    setFavs((prev) => {
      const next = prev.includes(name) ? prev.filter((x) => x !== name) : [name, ...prev];
      saveFavFonts(next);
      return next;
    });
  };

  const sampleText =
    lang === 'ja' ? '吾輩は猫である' : lang === 'zh' ? '天地玄黄' : lang === 'ko' ? '가나다라마바' : lang === 'ar' ? 'أبجد هوز' : lang === 'hi' ? 'अ आ इ ई' : lang === 'ru' || lang === 'uk' || lang === 'be' || lang === 'kk' || lang === 'ky' || lang === 'tg' ? 'Аа Бб · Рукопись' : 'Aa Bb · Story';

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FONT_CATALOG.filter((meta) => {
      if (q && !meta.name.toLowerCase().includes(q)) return false;
      if (filter === 'favorites') return favSet.has(meta.name);
      if (filter === 'system') return meta.source === 'system';
      if (filter !== 'all') return meta.category === filter;
      return true;
    }).sort((a, b) => {
      const aFav = favSet.has(a.name) ? 0 : 1;
      const bFav = favSet.has(b.name) ? 0 : 1;
      if (aFav !== bFav) return aFav - bFav;
      if (a.name === value) return -1;
      if (b.name === value) return 1;
      return 0;
    });
  }, [query, filter, favSet, value]);

  const visibleItems = useMemo(() => items.slice(0, visibleLimit), [items, visibleLimit]);
  const hasMore = visibleItems.length < items.length;

  const handleScroll = () => {
    const el = listRef.current;
    if (!el || !hasMore) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 120) {
      setVisibleLimit((prev) => Math.min(items.length, prev + PAGE_SIZE));
    }
  };

  const applyCustom = () => {
    const clean = customFont.trim();
    if (!clean) return;
    onChange(clean);
    setCustomFont('');
  };

  return (
    <div className="space-y-2.5 mt-3">
      {/* Search + Count */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-ink-tertiary absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(lang, 'Поиск шрифта...')}
            className="input text-xs py-1.5 pl-8 pr-7 w-full"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-tertiary hover:text-ink dark:hover:text-dark-text"
              title={t(lang, 'Очистить')}
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
        <span className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary tabular-nums whitespace-nowrap">
          {items.length} / {FONT_OPTIONS.length}
        </span>
      </div>

      {/* Category Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-1">
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap border transition-colors shrink-0 ${
                active
                  ? 'bg-accent text-white border-accent dark:bg-dark-accent dark:text-dark-bg dark:border-dark-accent'
                  : 'border-border-light dark:border-dark-border text-ink-secondary dark:text-dark-text-secondary hover:border-accent/50'
              }`}
            >
              {f.id === 'favorites' ? `★ ${t(lang, f.label)} (${favs.length})` : t(lang, f.label)}
            </button>
          );
        })}
      </div>

      {/* Paginated Visual Font Cards Grid (loads 24 at a time to prevent WebView2 font-decode freezes) */}
      <div
        ref={listRef}
        onScroll={handleScroll}
        style={{ contain: 'content' }}
        className="max-h-64 overflow-y-auto custom-scrollbar pr-1 border border-border-light dark:border-dark-border rounded-xl p-2 bg-paper-surface/40 dark:bg-dark-surface/40"
      >
        {visibleItems.length === 0 ? (
          <div className="py-6 text-center text-xs text-ink-tertiary dark:text-dark-text-tertiary">
            {filter === 'favorites'
              ? t(lang, 'Нет избранных шрифтов. Нажмите звёздочку на карточке шрифта.')
              : t(lang, 'Ничего не найдено')}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {visibleItems.map((meta) => {
                const selected = value === meta.name;
                const isFav = favSet.has(meta.name);
                return (
                  <div
                    key={meta.name}
                    className={`font-preview-sample group flex items-center gap-2 px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                      selected
                        ? 'border-accent bg-accent/10 dark:border-dark-accent dark:bg-dark-accent/15'
                        : 'border-border-light/80 dark:border-dark-border/80 bg-paper dark:bg-dark-bg hover:border-accent/50'
                    }`}
                    onClick={() => onChange(meta.name)}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          data-i18n-ignore
                          className="text-xs font-semibold truncate text-ink dark:text-dark-text"
                          style={{ fontFamily: getFontFamilyCss(meta.name) }}
                        >
                          {meta.name}
                        </span>
                        {selected && <Check className="w-3 h-3 text-accent dark:text-dark-accent shrink-0" />}
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <span
                          data-i18n-ignore
                          className="text-[11px] text-ink-secondary dark:text-dark-text-secondary truncate"
                          style={{ fontFamily: getFontFamilyCss(meta.name) }}
                        >
                          {sampleText}
                        </span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated text-ink-tertiary shrink-0">
                          {meta.source === 'system' ? t(lang, 'Сист.') : t(lang, 'Встр.')}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFav(meta.name);
                      }}
                      className={`p-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated shrink-0 transition-colors ${
                        isFav ? 'text-amber-500' : 'text-ink-tertiary/50 group-hover:text-ink-tertiary'
                      }`}
                      title={isFav ? t(lang, 'Убрать из избранного') : t(lang, 'В избранное')}
                    >
                      <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                );
              })}
            </div>
            {hasMore && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => Math.min(items.length, prev + PAGE_SIZE * 2))}
                  className="text-[11px] px-3 py-1 rounded-lg border border-border-light dark:border-dark-border hover:border-accent text-ink-secondary"
                >
                  {t(lang, 'Показать ещё')} ({items.length - visibleItems.length})
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Custom System Font Input */}
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={customFont}
          onChange={(e) => setCustomFont(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') applyCustom(); }}
          placeholder={t(lang, 'Или введите название любого шрифта из системы...')}
          className="input text-xs py-1.5 flex-1"
        />
        <button
          type="button"
          onClick={applyCustom}
          disabled={!customFont.trim()}
          className="btn btn-secondary text-xs px-2.5 py-1.5 flex items-center gap-1 disabled:opacity-40"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{t(lang, 'Применить')}</span>
        </button>
      </div>
      <p className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
        {t(lang, 'Доступно шрифтов: {count} (встроенные офлайн + системные классические).', { count: FONT_OPTIONS.length })}
      </p>
    </div>
  );
}
