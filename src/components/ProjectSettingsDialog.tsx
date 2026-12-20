import { X, BookOpen } from 'lucide-react';
import { useStore } from '../store/useStore';
import type { WorkKind, CiteStyle } from '../types';
import { t } from '../i18n';

interface Props {
  onClose: () => void;
}

const workKinds: WorkKind[] = [
  'novel', 'novella', 'shortStory', 'miniature', 'drabble', 'flash',
  'essay', 'poem', 'prosePoem', 'graphicNovel', 'comic',
  'stagePlay', 'screenplay', 'series', 'gameScript', 'visualNovel',
  'nonfiction', 'biography', 'memoir', 'travel',
  'podcast', 'longread', 'newsletter', 'other',
];

export const workKindLabels: Record<WorkKind, string> = {
  novel: 'Роман', novella: 'Повесть', shortStory: 'Рассказ', miniature: 'Миниатюра',
  drabble: 'Драббл', flash: 'Флеш-фикшн', essay: 'Эссе', poem: 'Стихотворение',
  prosePoem: 'Стихотворение в прозе', graphicNovel: 'Графический роман', comic: 'Комикс',
  stagePlay: 'Пьеса', screenplay: 'Киносценарий', series: 'Сценарий сериала',
  gameScript: 'Сценарий игры', visualNovel: 'Визуальная новелла', nonfiction: 'Нон-фикшн',
  biography: 'Биография', memoir: 'Мемуары', travel: 'Путевые заметки',
  podcast: 'Подкаст-сценарий', longread: 'Лонгрид', newsletter: 'Рассылка', other: 'Другое',
};

export function ProjectSettingsDialog({ onClose }: Props) {
  const currentProject = useStore((s) => s.currentProject);
  const updateProject = useStore((s) => s.updateProject);
  const lang = useStore((s) => s.language);
  if (!currentProject) return null;
  const p = currentProject;

  const set = (updates: Parameters<typeof updateProject>[0]) => updateProject(updates);

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="keth-modal bg-paper dark:bg-dark-bg w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="p-6 border-b border-border-light dark:border-dark-border flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BookOpen className="w-6 h-6 text-accent dark:text-dark-accent" />
            <h2 className="text-xl font-semibold">{t(lang, 'Настройки проекта')}</h2>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-paper-elevated dark:hover:bg-dark-elevated rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1.5 text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Название')}</label>
              <input value={p.title} onChange={(e) => set({ title: e.target.value })} className="input text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5 text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Автор')}</label>
              <input value={p.author} onChange={(e) => set({ author: e.target.value })} className="input text-sm" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5 text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Подзаголовок')}</label>
            <input value={p.subtitle} onChange={(e) => set({ subtitle: e.target.value })} className="input text-sm" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1.5 text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Тип произведения')}</label>
              <select value={p.workKind} onChange={(e) => set({ workKind: e.target.value as WorkKind })} className="input text-sm">
                {workKinds.map((k) => (
                  <option key={k} value={k}>{t(lang, workKindLabels[k])}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5 text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Стиль цитирования')}</label>
              <select value={p.citeStyle} onChange={(e) => set({ citeStyle: e.target.value as CiteStyle })} className="input text-sm">
                <option value="authorYear">{t(lang, 'Автор-год (APA)')}</option>
                <option value="numeric">{t(lang, 'Числовой (IEEE)')}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5 text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Логлайн / премиса')}</label>
            <textarea value={p.premise} onChange={(e) => set({ premise: e.target.value })} rows={2} className="textarea text-sm" placeholder={t(lang, 'Одно предложение о сути произведения')} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1.5 text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Цель по словам')}</label>
              <input type="number" value={p.wordGoal || ''} onChange={(e) => set({ wordGoal: parseInt(e.target.value) || 0 })} className="input text-sm" min={0} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5 text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Дневная цель')}</label>
              <input type="number" value={p.dailyGoal || ''} onChange={(e) => set({ dailyGoal: parseInt(e.target.value) || 0 })} className="input text-sm" min={0} />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5 text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Конфликт')}</label>
            <textarea value={p.conflict} onChange={(e) => set({ conflict: e.target.value })} rows={2} className="textarea text-sm" />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5 text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Тема')}</label>
            <input value={p.theme} onChange={(e) => set({ theme: e.target.value })} className="input text-sm" />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5 text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Эпиграф')}</label>
            <textarea value={p.epigraph} onChange={(e) => set({ epigraph: e.target.value })} rows={2} className="textarea text-sm" />
          </div>
        </div>

        <div className="p-6 border-t border-border-light dark:border-dark-border flex justify-end">
          <button onClick={onClose} className="btn btn-primary">{t(lang, 'Готово')}</button>
        </div>
      </div>
    </div>
  );
}