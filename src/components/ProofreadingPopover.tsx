import { useMemo, useState } from 'react';
import {
  BookPlus,
  Check,
  CheckCheck,
  EyeOff,
  Loader2,
  RefreshCw,
  Replace,
  Settings2,
  SpellCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { GrammarIssue } from '../utils/grammarEngine';
import type { ProofIssueCategory, SpellProfile } from '../utils/spellcheckPro';
import { t, type Language } from '../i18n';

interface ProofreadingPopoverProps {
  lang: Language;
  issues: GrammarIssue[];
  busy: boolean;
  profile: SpellProfile;
  restoreYo: boolean;
  personalDict: string[];
  projectTermsCount: number;
  onChangeProfile: (p: SpellProfile) => void;
  onToggleRestoreYo: (v: boolean) => void;
  onRecheck: () => void;
  onGotoIssue: (issue: GrammarIssue) => void;
  onApplyVariant: (issue: GrammarIssue, replacement: string) => void;
  onApplyAllOccurrences: (word: string, replacement: string) => void;
  onApplyAllSafe: () => void;
  onAddToDictionary: (word: string) => void;
  onRemoveFromDictionary: (word: string) => void;
  onIgnoreWord: (word: string) => void;
  onClose: () => void;
}

const PROFILES: Array<{ id: SpellProfile; label: string }> = [
  { id: 'strict', label: 'Строгий' },
  { id: 'standard', label: 'Стандарт' },
  { id: 'literary', label: 'Худож.' },
  { id: 'orthography', label: 'Орфогр.' },
];

const CAT_META: Record<ProofIssueCategory, { label: string; cls: string }> = {
  spelling: {
    label: 'Орфография',
    cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/25',
  },
  grammar: {
    label: 'Грамматика',
    cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/25',
  },
  punctuation: {
    label: 'Пунктуация',
    cls: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/25',
  },
  typography: {
    label: 'Типографика',
    cls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/25',
  },
  style: {
    label: 'Стиль',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  },
};

export function ProofreadingPopover({
  lang,
  issues,
  busy,
  profile,
  restoreYo,
  personalDict,
  projectTermsCount,
  onChangeProfile,
  onToggleRestoreYo,
  onRecheck,
  onGotoIssue,
  onApplyVariant,
  onApplyAllOccurrences,
  onApplyAllSafe,
  onAddToDictionary,
  onRemoveFromDictionary,
  onIgnoreWord,
  onClose,
}: ProofreadingPopoverProps) {
  const [catFilter, setCatFilter] = useState<'all' | ProofIssueCategory>('all');
  const [dictOpen, setDictOpen] = useState(false);
  const [newWord, setNewWord] = useState('');

  const counts = useMemo(() => {
    const map: Record<ProofIssueCategory, number> = {
      spelling: 0,
      grammar: 0,
      punctuation: 0,
      typography: 0,
      style: 0,
    };
    for (const it of issues) {
      map[it.normalizedCategory] = (map[it.normalizedCategory] ?? 0) + 1;
    }
    return map;
  }, [issues]);

  const filtered = useMemo(
    () => (catFilter === 'all' ? issues : issues.filter((i) => i.normalizedCategory === catFilter)),
    [issues, catFilter],
  );

  const safeFixCount = useMemo(
    () => issues.filter((i) => i.replacements.length > 0 && (i.autoFixSafe || i.confidence >= 0.95)).length,
    [issues],
  );

  const handleManualAdd = () => {
    const w = newWord.trim();
    if (w.length < 2) return;
    onAddToDictionary(w);
    setNewWord('');
  };

  return (
    <div className="keth-popover w-[380px] max-w-[92vw] bg-paper dark:bg-dark-bg flex flex-col max-h-[72vh] overflow-hidden text-ink dark:text-dark-text">
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-border-light dark:border-dark-border flex items-center justify-between gap-2 bg-paper-surface/70 dark:bg-dark-surface/70">
        <div className="flex items-center gap-2 min-w-0">
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin text-accent dark:text-dark-accent shrink-0" />
          ) : (
            <SpellCheck className="w-4 h-4 text-accent dark:text-dark-accent shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-xs font-bold truncate">
              {busy
                ? t(lang, 'Проверка орфографии…')
                : t(lang, 'Орфография и стиль: {count}', { count: issues.length })}
            </div>
            {projectTermsCount > 0 && (
              <div className="text-[10px] text-ink-tertiary dark:text-dark-text-tertiary truncate">
                {t(lang, 'Словарь проекта: {count} слов защищено', { count: projectTermsCount })}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={onRecheck}
            className="p-1.5 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary transition-colors"
            title={t(lang, 'Проверить повторно')}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={() => setDictOpen((v) => !v)}
            className={`p-1.5 rounded-lg transition-colors ${
              dictOpen
                ? 'bg-accent/15 text-accent dark:bg-dark-accent/20 dark:text-dark-accent'
                : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary'
            }`}
            title={t(lang, 'Личный словарь ({count})', { count: personalDict.length })}
          >
            <Settings2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Profile Selector + Yo Toggle + Safe Auto-Fix */}
      <div className="px-3.5 py-2 border-b border-border-light/80 dark:border-dark-border/80 space-y-2 bg-paper-surface/40 dark:bg-dark-surface/40">
        <div className="grid grid-cols-4 gap-1">
          {PROFILES.map((p) => (
            <button
              key={p.id}
              onClick={() => onChangeProfile(p.id)}
              className={`py-1 px-1.5 rounded-md text-[11px] font-semibold transition-colors truncate ${
                profile === p.id
                  ? 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg shadow-sm'
                  : 'bg-paper-elevated/70 dark:bg-dark-elevated/70 text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
              }`}
            >
              {t(lang, p.label)}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <label className="flex items-center gap-1.5 cursor-pointer select-none text-ink-secondary dark:text-dark-text-secondary">
            <input
              type="checkbox"
              checked={restoreYo}
              onChange={(e) => onToggleRestoreYo(e.target.checked)}
              className="accent-accent"
            />
            <span>{t(lang, 'Подсказывать букву «ё»')}</span>
          </label>
          {safeFixCount > 0 && (
            <button
              onClick={onApplyAllSafe}
              className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-accent/15 text-accent dark:bg-dark-accent/20 dark:text-dark-accent font-semibold hover:bg-accent/25 transition-colors"
            >
              <CheckCheck className="w-3 h-3" />
              <span>{t(lang, 'Исправить уверенные ({count})', { count: safeFixCount })}</span>
            </button>
          )}
        </div>
      </div>

      {/* Personal Dictionary Manager Sub-Panel */}
      {dictOpen && (
        <div className="px-3.5 py-2.5 border-b border-border-light dark:border-dark-border bg-paper-elevated/40 dark:bg-dark-elevated/40 space-y-2">
          <div className="text-[11px] font-bold">
            {t(lang, 'Личный словарь ({count})', { count: personalDict.length })}
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={newWord}
              onChange={(e) => setNewWord(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleManualAdd();
              }}
              placeholder={t(lang, 'Добавить слово в словарь...')}
              className="flex-1 px-2 py-1 rounded-lg text-xs bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border focus:outline-none focus:border-accent"
            />
            <button
              onClick={handleManualAdd}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90"
            >
              {t(lang, 'Добавить')}
            </button>
          </div>
          {personalDict.length > 0 && (
            <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto custom-scrollbar">
              {personalDict.map((w) => (
                <span
                  key={w}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border"
                >
                  <span>{w}</span>
                  <button
                    onClick={() => onRemoveFromDictionary(w)}
                    className="text-ink-tertiary hover:text-red-500"
                    title={t(lang, 'Удалить')}
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Category Filter Bar */}
      {issues.length > 0 && (
        <div className="px-3 py-1.5 border-b border-border-light/60 dark:border-dark-border/60 flex items-center gap-1 overflow-x-auto">
          <button
            onClick={() => setCatFilter('all')}
            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${
              catFilter === 'all'
                ? 'bg-accent/15 text-accent dark:bg-dark-accent/20 dark:text-dark-accent'
                : 'text-ink-secondary hover:bg-paper-elevated dark:hover:bg-dark-elevated'
            }`}
          >
            {t(lang, 'Все')} ({issues.length})
          </button>
          {(Object.keys(CAT_META) as ProofIssueCategory[]).map((cat) =>
            counts[cat] > 0 ? (
              <button
                key={cat}
                onClick={() => setCatFilter(cat)}
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${
                  catFilter === cat
                    ? 'bg-accent/15 text-accent dark:bg-dark-accent/20 dark:text-dark-accent'
                    : 'text-ink-secondary hover:bg-paper-elevated dark:hover:bg-dark-elevated'
                }`}
              >
                {t(lang, CAT_META[cat].label)} ({counts[cat]})
              </button>
            ) : null,
          )}
        </div>
      )}

      {/* Issues List */}
      <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-border-light/60 dark:divide-dark-border/60">
        {filtered.length === 0 ? (
          <div className="p-6 text-center space-y-1.5">
            <div className="w-8 h-8 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
              <Check className="w-4 h-4" />
            </div>
            <div className="text-xs font-semibold">{t(lang, 'Ошибок не найдено')}</div>
            <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
              {t(lang, 'Текст выглядит чисто по выбранному профилю проверки.')}
            </div>
          </div>
        ) : (
          filtered.slice(0, 60).map((it, idx) => {
            const meta = CAT_META[it.normalizedCategory] ?? CAT_META.grammar;
            return (
              <div key={`${it.ruleId}-${it.charOffset}-${idx}`} className="p-3 space-y-2 hover:bg-paper-surface/50 dark:hover:bg-dark-surface/50">
                <div className="flex items-start justify-between gap-2">
                  <button
                    onClick={() => onGotoIssue(it)}
                    className="text-left min-w-0 flex-1 space-y-0.5 group"
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-semibold border ${meta.cls}`}>
                        {t(lang, meta.label)}
                      </span>
                      {it.word && (
                        <code className="px-1.5 py-0.2 rounded bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[11px] font-semibold group-hover:underline">
                          {it.word}
                        </code>
                      )}
                    </div>
                    <div className="text-[11px] text-ink-secondary dark:text-dark-text-secondary leading-snug">
                      {it.message}
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    {it.word && it.word.length >= 2 && (
                      <button
                        onClick={() => onAddToDictionary(it.word)}
                        className="p-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-tertiary hover:text-accent"
                        title={t(lang, 'Добавить в словарь')}
                      >
                        <BookPlus className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {it.word && (
                      <button
                        onClick={() => onIgnoreWord(it.word)}
                        className="p-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-tertiary hover:text-ink dark:hover:text-dark-text"
                        title={t(lang, 'Пропустить в этом документе')}
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Multi-Variant Clickable Replacement Chips */}
                {it.replacements.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {it.replacements.slice(0, 6).map((variant, vIdx) => (
                      <button
                        key={`${variant}-${vIdx}`}
                        onClick={() => onApplyVariant(it, variant)}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors ${
                          vIdx === 0
                            ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/20'
                            : 'border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface hover:border-accent/60 hover:text-accent dark:hover:text-dark-accent'
                        }`}
                      >
                        → {variant}
                      </button>
                    ))}
                    {it.word && it.replacements[0] && it.word.trim().length >= 3 && !/\s/.test(it.word) && (
                      <button
                        onClick={() => onApplyAllOccurrences(it.word, it.replacements[0])}
                        className="ml-auto px-1.5 py-0.5 rounded text-[10px] text-ink-tertiary hover:text-accent hover:bg-accent/10 flex items-center gap-1 transition-colors"
                        title={t(lang, 'Заменить все вхождения этого слова')}
                      >
                        <Replace className="w-3 h-3" />
                        <span>{t(lang, 'Все')}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
