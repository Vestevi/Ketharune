import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Filter,
  FlaskConical,
  HelpCircle,
  Layers,
  ListOrdered,
  PenTool,
  RotateCcw,
  Search,
  Target,
  XCircle,
} from 'lucide-react';
import { t, type Language } from '../../i18n';
import type {
  AcademyModule,
  AcademyPractice,
  AcademyProgress,
  ClassifyMatchPractice,
  PracticeKind,
  RewriteSlotsPractice,
  SequenceOrderPractice,
  SpotErrorsPractice,
} from '../../data/academy/types';
import {
  evaluatePractice,
  getInitialShuffledOrder,
  type PracticeEvaluation,
  type PracticeSubmission,
} from '../../data/academy/practices';

interface AcademyPracticePanelProps {
  lang: Language;
  practices: AcademyPractice[];
  allCatalogModules: AcademyModule[];
  progress: AcademyProgress;
  initialPracticeId?: string | null;
  onClearInitialPractice?: () => void;
  onSaveAttempt: (evaluation: PracticeEvaluation) => void;
  onOpenLesson: (lessonId: string, openDeepDive?: boolean) => void;
}

const KIND_META: Record<PracticeKind, { label: string; shortLabel: string; icon: typeof Target; badgeCls: string }> = {
  spot_errors: {
    label: 'Найти ошибки',
    shortLabel: 'Ошибки',
    icon: Target,
    badgeCls: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
  },
  sequence_order: {
    label: 'Собрать порядок',
    shortLabel: 'Порядок',
    icon: ListOrdered,
    badgeCls: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
  },
  classify_match: {
    label: 'Распределить по группам',
    shortLabel: 'Категории',
    icon: Layers,
    badgeCls: 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25',
  },
  rewrite_slots: {
    label: 'Точная правка',
    shortLabel: 'Правка',
    icon: PenTool,
    badgeCls: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  },
};

const DIFF_META: Record<AcademyPractice['difficulty'], { label: string; cls: string }> = {
  base: { label: 'Базовый', cls: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25' },
  core: { label: 'Основной', cls: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25' },
  deep: { label: 'Глубокий', cls: 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25' },
};

function buildCorrectedPassage(sp: SpotErrorsPractice): string {
  const parts: string[] = [];
  for (let i = 0; i < sp.segments.length; i++) {
    const seg = sp.segments[i];
    if (seg.isError && seg.fix) {
      parts.push(seg.fix.trim());
      // Skip the next non-error tail fragment when the replacement fix already ends as a complete sentence
      // and the following segment starts lowercase (continuation of the replaced sentence, e.g. "на щиколотках.")
      const next = sp.segments[i + 1];
      if (
        next &&
        !next.isError &&
        /[.!?…]$/.test(seg.fix.trim()) &&
        /^[a-zа-яё]/u.test(next.text.trim())
      ) {
        i++;
      }
    } else {
      parts.push(seg.text.trim());
    }
  }
  return parts
    .join(' ')
    .replace(/\s+([,.;:!?…])/g, '$1')
    .replace(/\.\s*\./g, '.')
    .trim();
}

export function AcademyPracticePanel({
  lang,
  practices,
  allCatalogModules,
  progress,
  initialPracticeId,
  onClearInitialPractice,
  onSaveAttempt,
  onOpenLesson,
}: AcademyPracticePanelProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<'all' | PracticeKind>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'todo' | 'passed' | 'retry'>('all');
  const [query, setQuery] = useState('');

  // Active workspace inputs
  const [selectedErrorIds, setSelectedErrorIds] = useState<string[]>([]);
  const [sequenceOrder, setSequenceOrder] = useState<string[]>([]);
  const [classifyMap, setClassifyMap] = useState<Record<string, string>>({});
  const [rewriteChoices, setRewriteChoices] = useState<Record<string, number>>({});
  const [evaluation, setEvaluation] = useState<PracticeEvaluation | null>(null);

  const results = useMemo(() => progress.practiceResults ?? {}, [progress.practiceResults]);

  const moduleTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of allCatalogModules) {
      map.set(m.id, m.title);
    }
    return map;
  }, [allCatalogModules]);

  const activePractice = useMemo(
    () => (selectedId ? practices.find((p) => p.id === selectedId) ?? null : null),
    [practices, selectedId],
  );

  const resetInputsForPractice = useCallback((p: AcademyPractice) => {
    setSelectedErrorIds([]);
    setClassifyMap({});
    setRewriteChoices({});
    setEvaluation(null);
    if (p.kind === 'sequence_order') {
      setSequenceOrder(getInitialShuffledOrder(p as SequenceOrderPractice));
    } else {
      setSequenceOrder([]);
    }
  }, []);

  const openPractice = useCallback((p: AcademyPractice) => {
    setSelectedId(p.id);
    resetInputsForPractice(p);
  }, [resetInputsForPractice]);

  useEffect(() => {
    if (!initialPracticeId) return;
    const found = practices.find((p) => p.id === initialPracticeId);
    if (found) {
      openPractice(found);
    }
    onClearInitialPractice?.();
  }, [initialPracticeId, practices, openPractice, onClearInitialPractice]);

  const stats = useMemo(() => {
    let passed = 0;
    let attempted = 0;
    let failed = 0;
    for (const p of practices) {
      const r = results[p.id];
      if (!r) continue;
      attempted += 1;
      if (r.passed) passed += 1;
      else failed += 1;
    }
    const percent = practices.length > 0 ? Math.round((passed / practices.length) * 100) : 0;
    return { total: practices.length, passed, attempted, failed, percent };
  }, [practices, results]);

  const filteredPractices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return practices.filter((p) => {
      if (kindFilter !== 'all' && p.kind !== kindFilter) return false;
      const r = results[p.id];
      if (statusFilter === 'todo' && r) return false;
      if (statusFilter === 'passed' && !r?.passed) return false;
      if (statusFilter === 'retry' && (!r || r.passed)) return false;
      if (!q) return true;
      const modTitle = moduleTitleMap.get(p.moduleId) ?? '';
      return (
        p.title.toLowerCase().includes(q) ||
        p.skillLabel.toLowerCase().includes(q) ||
        p.instruction.toLowerCase().includes(q) ||
        modTitle.toLowerCase().includes(q)
      );
    });
  }, [practices, kindFilter, statusFilter, query, results, moduleTitleMap]);

  const handleToggleErrorSeg = (segId: string) => {
    if (evaluation) return;
    setSelectedErrorIds((prev) =>
      prev.includes(segId) ? prev.filter((id) => id !== segId) : [...prev, segId],
    );
  };

  const handleMoveSequence = (idx: number, dir: -1 | 1) => {
    if (evaluation) return;
    setSequenceOrder((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      const tmp = next[idx];
      next[idx] = next[target];
      next[target] = tmp;
      return next;
    });
  };

  const handleAssignCategory = (itemId: string, categoryId: string) => {
    if (evaluation) return;
    setClassifyMap((prev) => ({ ...prev, [itemId]: categoryId }));
  };

  const handlePickSlot = (slotId: string, optionIdx: number) => {
    if (evaluation) return;
    setRewriteChoices((prev) => ({ ...prev, [slotId]: optionIdx }));
  };

  const canSubmit = useMemo(() => {
    if (!activePractice || evaluation) return false;
    if (activePractice.kind === 'spot_errors') return true;
    if (activePractice.kind === 'sequence_order') return sequenceOrder.length === activePractice.items.length;
    if (activePractice.kind === 'classify_match') {
      return activePractice.items.every((it) => Boolean(classifyMap[it.id]));
    }
    if (activePractice.kind === 'rewrite_slots') {
      return activePractice.slots.every((sl) => typeof rewriteChoices[sl.id] === 'number');
    }
    return false;
  }, [activePractice, evaluation, sequenceOrder, classifyMap, rewriteChoices]);

  const handleSubmit = () => {
    if (!activePractice) return;
    let submission: PracticeSubmission;
    if (activePractice.kind === 'spot_errors') {
      submission = { kind: 'spot_errors', selectedIds: selectedErrorIds };
    } else if (activePractice.kind === 'sequence_order') {
      submission = { kind: 'sequence_order', order: sequenceOrder };
    } else if (activePractice.kind === 'classify_match') {
      submission = { kind: 'classify_match', assignments: classifyMap };
    } else {
      submission = { kind: 'rewrite_slots', choices: rewriteChoices };
    }
    const result = evaluatePractice(activePractice, submission);
    setEvaluation(result);
    onSaveAttempt(result);
  };

  const handleNextPractice = () => {
    if (!activePractice) return;
    const idx = practices.findIndex((p) => p.id === activePractice.id);
    const next = practices[idx + 1] ?? practices[0];
    if (next) openPractice(next);
  };

  // ACTIVE PRACTICE WORKSPACE
  if (activePractice) {
    const kindMeta = KIND_META[activePractice.kind];
    const KindIcon = kindMeta.icon;
    const diffMeta = DIFF_META[activePractice.difficulty];
    const prevResult = results[activePractice.id];

    const verdictById = new Map(evaluation?.items.map((it) => [it.id, it]) ?? []);

    return (
      <div className="flex-1 overflow-y-auto bg-paper dark:bg-dark-bg p-4 md:p-6">
        <div className="max-w-4xl mx-auto space-y-5">
          {/* Top navigation */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              onClick={() => {
                setSelectedId(null);
                setEvaluation(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t(lang, 'Ко всем практикам')}</span>
            </button>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-medium ${kindMeta.badgeCls}`}>
                <KindIcon className="w-3 h-3" />
                {t(lang, kindMeta.label)}
              </span>
              <span className={`px-2 py-0.5 rounded-full border font-medium ${diffMeta.cls}`}>
                {t(lang, diffMeta.label)}
              </span>
              <span className="px-2 py-0.5 rounded-full border border-border-light dark:border-dark-border text-ink-secondary dark:text-dark-text-secondary">
                {t(lang, 'Порог зачёта')}: {activePractice.passPercent}%
              </span>
            </div>
          </div>

          {/* Header card */}
          <div className="p-5 rounded-2xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface space-y-2.5">
            <div className="text-[11px] font-medium text-ink-tertiary dark:text-dark-text-tertiary">
              {moduleTitleMap.get(activePractice.moduleId) ?? activePractice.skillLabel}
              {prevResult ? ` · ${t(lang, 'Лучший результат')}: ${prevResult.bestPercent}%` : ''}
            </div>
            <h2 className="text-xl font-bold text-ink dark:text-dark-text leading-tight">
              {activePractice.title}
            </h2>
            <p className="text-sm text-ink-secondary dark:text-dark-text-secondary leading-relaxed">
              {activePractice.instruction}
            </p>
            <div className="inline-flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-2.5 py-1">
              <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{t(lang, 'Точная локальная проверка без ИИ — ответ по каждому пункту сразу после нажатия «Подвести итоги»')}</span>
            </div>
          </div>

          {/* Interactive Exercise Body */}
          <div className="p-5 rounded-2xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface space-y-4">
            {activePractice.kind === 'spot_errors' && (() => {
              const sp = activePractice as SpotErrorsPractice;
              return (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl border border-sky-500/30 bg-sky-500/10 text-xs text-sky-900 dark:text-sky-200 leading-relaxed">
                    <strong>{t(lang, 'Это единый связный текст')}:</strong>{' '}
                    {t(lang, 'читайте все фрагменты подряд как один общий абзац и нажимайте только на те части, где допущена ошибка.')}
                  </div>
                  <div className="text-xs text-ink-tertiary dark:text-dark-text-tertiary flex items-center justify-between gap-2">
                    <span>{t(lang, 'Нажимайте на проблемные фрагменты текста, чтобы выделить их')}</span>
                    <span className="font-semibold text-ink-secondary dark:text-dark-text-secondary tabular-nums">
                      {t(lang, 'Выделено')}: {selectedErrorIds.length}
                    </span>
                  </div>
                  <div className="p-4 rounded-xl bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border leading-[2.05] text-sm md:text-[15px]">
                    {sp.segments.map((seg, idx) => {
                      const picked = selectedErrorIds.includes(seg.id);
                      const verdict = verdictById.get(seg.id);
                      let cls =
                        'border-transparent bg-paper-elevated/55 dark:bg-dark-elevated/55 hover:border-accent/60 hover:bg-accent/10 text-ink dark:text-dark-text';
                      if (!evaluation && picked) {
                        cls =
                          'border-rose-500 bg-rose-500/18 text-rose-800 dark:text-rose-200 ring-1 ring-rose-500/40 font-medium';
                      } else if (evaluation && verdict) {
                        if (verdict.status === 'correct' && seg.isError) {
                          cls = 'border-emerald-500 bg-emerald-500/18 text-emerald-800 dark:text-emerald-200 font-medium';
                        } else if (verdict.status === 'missed') {
                          cls = 'border-amber-500 bg-amber-500/18 text-amber-800 dark:text-amber-200 font-medium';
                        } else if (verdict.status === 'wrong') {
                          cls = 'border-rose-500 bg-rose-500/18 text-rose-800 dark:text-rose-200 font-medium';
                        } else {
                          cls = 'border-transparent bg-transparent text-ink-secondary dark:text-dark-text-secondary';
                        }
                      }
                      return (
                        <span key={seg.id}>
                          <button
                            type="button"
                            onClick={() => handleToggleErrorSeg(seg.id)}
                            disabled={Boolean(evaluation)}
                            className={`inline text-left px-1.5 py-0.5 rounded-lg border transition-all align-baseline ${cls} ${evaluation ? 'cursor-default' : 'cursor-pointer'}`}
                          >
                            {seg.text}
                          </button>
                          {idx < sp.segments.length - 1 ? ' ' : ''}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {activePractice.kind === 'sequence_order' && (() => {
              const sq = activePractice as SequenceOrderPractice;
              const itemMap = new Map(sq.items.map((it) => [it.id, it]));
              return (
                <div className="space-y-2.5">
                  <div className="text-xs text-ink-tertiary dark:text-dark-text-tertiary">
                    {t(lang, 'Переставляйте карточки стрелками вверх и вниз, чтобы восстановить точный порядок')}
                  </div>
                  {sequenceOrder.map((id, idx) => {
                    const item = itemMap.get(id);
                    if (!item) return null;
                    const expectedId = sq.correctOrder[idx];
                    const isExact = evaluation ? id === expectedId : null;
                    return (
                      <div
                        key={id}
                        className={`flex items-center gap-3 p-3 rounded-xl border transition-colors ${
                          isExact === true
                            ? 'border-emerald-500/60 bg-emerald-500/10'
                            : isExact === false
                              ? 'border-rose-500/60 bg-rose-500/10'
                              : 'border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg'
                        }`}
                      >
                        <div className="w-7 h-7 rounded-lg bg-paper-elevated dark:bg-dark-elevated text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                          {idx + 1}
                        </div>
                        <div className="flex-1 min-w-0 text-sm text-ink dark:text-dark-text">
                          {item.text}
                          {evaluation && isExact === false && (
                            <div className="text-[11px] text-rose-700 dark:text-rose-300 mt-0.5">
                              {t(lang, 'На этой позиции должно быть')}: {itemMap.get(expectedId)?.text}
                            </div>
                          )}
                        </div>
                        {!evaluation && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleMoveSequence(idx, -1)}
                              disabled={idx === 0}
                              className="p-1.5 rounded-lg border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated disabled:opacity-30 transition-colors"
                              aria-label={t(lang, 'Поднять выше')}
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveSequence(idx, 1)}
                              disabled={idx === sequenceOrder.length - 1}
                              className="p-1.5 rounded-lg border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated disabled:opacity-30 transition-colors"
                              aria-label={t(lang, 'Опустить ниже')}
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {activePractice.kind === 'classify_match' && (() => {
              const cl = activePractice as ClassifyMatchPractice;
              return (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {cl.categories.map((cat) => (
                      <div
                        key={cat.id}
                        className="p-2.5 rounded-xl bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border"
                      >
                        <div className="text-xs font-bold text-ink dark:text-dark-text">{cat.label}</div>
                        <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary mt-0.5">{cat.description}</div>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2.5">
                    {cl.items.map((item) => {
                      const picked = classifyMap[item.id];
                      const verdict = verdictById.get(item.id);
                      return (
                        <div
                          key={item.id}
                          className={`p-3.5 rounded-xl border space-y-2.5 ${
                            evaluation && verdict
                              ? verdict.status === 'correct'
                                ? 'border-emerald-500/60 bg-emerald-500/8'
                                : 'border-rose-500/60 bg-rose-500/8'
                              : 'border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg'
                          }`}
                        >
                          <div className="text-sm font-medium text-ink dark:text-dark-text">{item.text}</div>
                          <div className="flex flex-wrap gap-1.5">
                            {cl.categories.map((cat) => {
                              const active = picked === cat.id;
                              const isCorrectCat = evaluation && cat.id === item.correctCategoryId;
                              const isWrongPicked = evaluation && active && !isCorrectCat;
                              let btnCls =
                                'border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface text-ink-secondary dark:text-dark-text-secondary hover:border-accent dark:hover:border-dark-accent';
                              if (!evaluation && active) {
                                btnCls = 'border-accent dark:border-dark-accent bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-semibold';
                              } else if (isCorrectCat) {
                                btnCls = 'border-emerald-500 bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 font-semibold';
                              } else if (isWrongPicked) {
                                btnCls = 'border-rose-500 bg-rose-500/20 text-rose-800 dark:text-rose-200 font-semibold';
                              }
                              return (
                                <button
                                  key={cat.id}
                                  type="button"
                                  disabled={Boolean(evaluation)}
                                  onClick={() => handleAssignCategory(item.id, cat.id)}
                                  className={`px-3 py-1.5 rounded-lg border text-xs transition-colors ${btnCls} ${evaluation ? 'cursor-default' : 'cursor-pointer'}`}
                                >
                                  {cat.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {activePractice.kind === 'rewrite_slots' && (() => {
              const rw = activePractice as RewriteSlotsPractice;
              return (
                <div className="space-y-4">
                  {rw.slots.map((slot, sIdx) => {
                    const chosen = rewriteChoices[slot.id];
                    const verdict = verdictById.get(slot.id);
                    return (
                      <div
                        key={slot.id}
                        className={`p-4 rounded-xl border space-y-3 ${
                          evaluation && verdict
                            ? verdict.status === 'correct'
                              ? 'border-emerald-500/60 bg-emerald-500/8'
                              : 'border-rose-500/60 bg-rose-500/8'
                            : 'border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg'
                        }`}
                      >
                        <div className="text-sm text-ink dark:text-dark-text leading-relaxed">
                          <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-paper-elevated dark:bg-dark-elevated text-[11px] font-bold mr-2 tabular-nums">
                            {sIdx + 1}
                          </span>
                          <span>{slot.before} </span>
                          <span className="inline-block px-2 py-0.5 rounded bg-accent/15 dark:bg-dark-accent/20 text-accent dark:text-dark-accent font-medium text-xs mx-0.5">
                            {typeof chosen === 'number' ? slot.options[chosen] : '______'}
                          </span>
                          {slot.after && <span> {slot.after}</span>}
                        </div>
                        <div className="grid grid-cols-1 gap-1.5">
                          {slot.options.map((opt, oIdx) => {
                            const active = chosen === oIdx;
                            const isCorrectOpt = evaluation && oIdx === slot.correctIndex;
                            const isWrongPick = evaluation && active && !isCorrectOpt;
                            let btnCls =
                              'border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface text-ink-secondary dark:text-dark-text-secondary hover:border-accent dark:hover:border-dark-accent';
                            if (!evaluation && active) {
                              btnCls = 'border-accent dark:border-dark-accent bg-accent/15 dark:bg-dark-accent/20 text-ink dark:text-dark-text font-semibold';
                            } else if (isCorrectOpt) {
                              btnCls = 'border-emerald-500 bg-emerald-500/18 text-emerald-900 dark:text-emerald-100 font-semibold';
                            } else if (isWrongPick) {
                              btnCls = 'border-rose-500 bg-rose-500/18 text-rose-900 dark:text-rose-100';
                            }
                            return (
                              <button
                                key={oIdx}
                                type="button"
                                disabled={Boolean(evaluation)}
                                onClick={() => handlePickSlot(slot.id, oIdx)}
                                className={`text-left px-3 py-2 rounded-lg border text-xs md:text-sm transition-colors ${btnCls} ${evaluation ? 'cursor-default' : 'cursor-pointer'}`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {/* Primary Grading Action */}
            {!evaluation && (
              <div className="pt-2 border-t border-border-light dark:border-dark-border flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-ink-tertiary dark:text-dark-text-tertiary">
                  {activePractice.kind === 'classify_match'
                    ? `${t(lang, 'Распределено')}: ${Object.keys(classifyMap).length} / ${activePractice.items.length}`
                    : activePractice.kind === 'rewrite_slots'
                      ? `${t(lang, 'Выбрано')}: ${Object.keys(rewriteChoices).length} / ${activePractice.slots.length}`
                      : activePractice.kind === 'spot_errors'
                        ? t(lang, 'Когда отметите все ошибочные фрагменты, нажмите кнопку справа')
                        : t(lang, 'Когда порядок готов, нажмите кнопку справа')}
                </span>
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={!canSubmit}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90 disabled:opacity-40 transition-opacity shadow-sm"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  <span>{t(lang, 'Подвести итоги')}</span>
                </button>
              </div>
            )}
          </div>

          {/* Instant Objective Verdict */}
          {evaluation && (
            <div className="space-y-4">
              <div
                className={`p-5 rounded-2xl border space-y-3 ${
                  evaluation.passed
                    ? 'border-emerald-500/45 bg-emerald-500/10'
                    : 'border-amber-500/45 bg-amber-500/10'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {evaluation.passed ? (
                      <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <XCircle className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                    <div>
                      <div className="text-base font-bold text-ink dark:text-dark-text">
                        {evaluation.passed ? t(lang, 'Практика выполнена верно!') : t(lang, 'Есть ошибки — разберите их ниже')}
                      </div>
                      <div className="text-xs text-ink-secondary dark:text-dark-text-secondary">
                        {t(lang, 'Точный результат')}: <strong>{evaluation.correct} / {evaluation.total}</strong> ({evaluation.percent}%) · {t(lang, 'Порог зачёта')}: {activePractice.passPercent}%
                      </div>
                    </div>
                  </div>
                  <div className="text-2xl font-extrabold tabular-nums text-ink dark:text-dark-text">
                    {evaluation.percent}%
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-paper/80 dark:bg-dark-bg/80 border border-border-light/70 dark:border-dark-border/70 text-xs md:text-sm text-ink dark:text-dark-text">
                  <span className="font-bold text-accent dark:text-dark-accent">{t(lang, 'Главное правило')}: </span>
                  {evaluation.summaryRule}
                </div>

                {activePractice.kind === 'spot_errors' && (() => {
                  const sp = activePractice as SpotErrorsPractice;
                  const corrected = buildCorrectedPassage(sp);
                  return (
                    <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/35 space-y-2 text-xs md:text-sm">
                      <div className="font-bold text-emerald-800 dark:text-emerald-200">
                        {t(lang, 'Как написать весь этот текст правильно и почему')}
                      </div>
                      <p className="leading-relaxed text-ink dark:text-dark-text bg-paper/85 dark:bg-dark-bg/85 p-3 rounded-lg border border-border-light/60 dark:border-dark-border/60">
                        {corrected}
                      </p>
                      <p className="text-xs leading-relaxed text-ink-secondary dark:text-dark-text-secondary">
                        <strong>{t(lang, 'Почему именно так')}:</strong> {sp.summaryRule}{' '}
                        {sp.segments
                          .filter((s) => s.isError && s.reason)
                          .map((s) => s.reason)
                          .join(' ')}
                      </p>
                    </div>
                  );
                })()}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => resetInputsForPractice(activePractice)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t(lang, 'Пройти заново')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenLesson(activePractice.lessonId, !evaluation.passed)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{evaluation.passed ? t(lang, 'Открыть урок') : t(lang, 'Повторить урок с подробным разбором')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleNextPractice}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90 transition-opacity ml-auto"
                  >
                    <span>{t(lang, 'Следующая практика')}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Exact item-by-item breakdown */}
              <div className="p-5 rounded-2xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface space-y-2.5">
                <h3 className="text-sm font-bold text-ink dark:text-dark-text">
                  {t(lang, 'Точный разбор по каждому пункту')}
                </h3>
                <div className="space-y-2">
                  {evaluation.items.map((it) => (
                    <div
                      key={it.id}
                      className={`p-3 rounded-xl border text-xs md:text-sm space-y-1 ${
                        it.status === 'correct'
                          ? 'border-emerald-500/35 bg-emerald-500/8'
                          : it.status === 'missed'
                            ? 'border-amber-500/35 bg-amber-500/8'
                            : 'border-rose-500/35 bg-rose-500/8'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        {it.status === 'correct' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        ) : it.status === 'missed' ? (
                          <HelpCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                        )}
                        <div className="flex-1 min-w-0 space-y-0.5">
                          <div className="font-semibold text-ink dark:text-dark-text">
                            {it.label}
                          </div>
                          {it.status !== 'correct' && it.userValue && (
                            <div className="text-xs text-rose-700 dark:text-rose-300">
                              {t(lang, 'Ваш ответ')}: {it.userValue}
                            </div>
                          )}
                          {it.status !== 'correct' && it.expectedValue && (
                            <div className="text-xs text-emerald-700 dark:text-emerald-300">
                              {t(lang, 'Верно')}: {it.expectedValue}
                            </div>
                          )}
                          <div className="text-xs text-ink-secondary dark:text-dark-text-secondary">
                            {it.explanation}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // PRACTICE LAB HUB & CATALOG
  return (
    <div className="flex-1 overflow-y-auto bg-paper dark:bg-dark-bg p-4 md:p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Hero Summary */}
        <div className="p-5 md:p-6 rounded-2xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-accent dark:text-dark-accent">
              <FlaskConical className="w-3.5 h-3.5" />
              <span>{t(lang, 'Практикум без ИИ')}</span>
            </div>
            <h2 className="text-xl md:text-2xl font-bold text-ink dark:text-dark-text">
              {t(lang, 'Объективные практики с мгновенным точным разбором')}
            </h2>
            <p className="text-xs md:text-sm text-ink-secondary dark:text-dark-text-secondary leading-relaxed">
              {t(lang, 'Четыре типа тренажёров: поиск ошибок, сборка структуры, классификация приёмов и точная правка. Нажмите «Подвести итоги» — проверка проходит мгновенно, локально и без нейросетей.')}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border min-w-[200px] shrink-0 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Пройдено практик')}</span>
              <span className="font-bold tabular-nums text-accent dark:text-dark-accent">{stats.passed} / {stats.total}</span>
            </div>
            <div className="w-full h-2 rounded-full bg-paper-elevated dark:bg-dark-elevated overflow-hidden">
              <div
                className="h-full bg-accent dark:bg-dark-accent transition-all duration-300"
                style={{ width: `${stats.percent}%` }}
              />
            </div>
            <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary flex items-center justify-between">
              <span>{t(lang, 'Зачтено')}: {stats.percent}%</span>
              {stats.failed > 0 && (
                <span className="text-amber-600 dark:text-amber-400 font-medium">
                  {t(lang, 'Повторить')}: {stats.failed}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary dark:text-dark-text-tertiary" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(lang, 'Поиск практики по теме или навыку...')}
              className="w-full pl-8 pr-3 py-2 rounded-xl text-xs bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border focus:outline-none focus:border-accent dark:focus:border-dark-accent"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'spot_errors', 'sequence_order', 'classify_match', 'rewrite_slots'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKindFilter(k)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                  kindFilter === k
                    ? 'border-accent dark:border-dark-accent bg-accent text-white dark:bg-dark-accent dark:text-dark-bg'
                    : 'border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
                }`}
              >
                {k === 'all' ? t(lang, 'Все типы') : t(lang, KIND_META[k].shortLabel)}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <Filter className="w-3.5 h-3.5 text-ink-tertiary dark:text-dark-text-tertiary mr-0.5 hidden sm:block" />
            {(['all', 'todo', 'retry', 'passed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                  statusFilter === st
                    ? 'border-accent/60 bg-accent/15 text-accent dark:text-dark-accent'
                    : 'border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface text-ink-tertiary dark:text-dark-text-tertiary'
                }`}
              >
                {st === 'all'
                  ? t(lang, 'Все')
                  : st === 'todo'
                    ? t(lang, 'Новые')
                    : st === 'retry'
                      ? t(lang, 'Повторить')
                      : t(lang, 'Зачтено')}
              </button>
            ))}
          </div>
        </div>

        {/* Cards Grid */}
        {filteredPractices.length === 0 ? (
          <div className="p-10 rounded-2xl border border-dashed border-border-light dark:border-dark-border text-center text-sm text-ink-tertiary dark:text-dark-text-tertiary">
            {t(lang, 'По выбранным фильтрам практики не найдены.')}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredPractices.map((p) => {
              const meta = KIND_META[p.kind];
              const Icon = meta.icon;
              const diff = DIFF_META[p.difficulty];
              const res = results[p.id];
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => openPractice(p)}
                  className="text-left p-4 rounded-2xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface hover:border-accent dark:hover:border-dark-accent transition-all flex flex-col gap-2.5 h-full group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-medium ${meta.badgeCls}`}>
                        <Icon className="w-3 h-3" />
                        {t(lang, meta.shortLabel)}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full border font-medium ${diff.cls}`}>
                        {t(lang, diff.label)}
                      </span>
                    </div>
                    {res ? (
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full tabular-nums shrink-0 ${
                          res.passed
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {res.passed ? '✓ ' : '! '}
                        {res.bestPercent}%
                      </span>
                    ) : (
                      <PenTool className="w-3.5 h-3.5 text-ink-tertiary/50 group-hover:text-accent shrink-0" />
                    )}
                  </div>
                  <div className="space-y-1 flex-1">
                    <div className="text-sm font-bold text-ink dark:text-dark-text leading-snug">
                      {p.title}
                    </div>
                    <div className="text-xs text-ink-secondary dark:text-dark-text-secondary line-clamp-2 leading-relaxed">
                      {p.instruction}
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-ink-tertiary dark:text-dark-text-tertiary pt-1 border-t border-border-light/60 dark:border-dark-border/60">
                    <span className="truncate">{p.skillLabel}</span>
                    <span className="font-semibold text-accent dark:text-dark-accent shrink-0">
                      {res ? t(lang, 'Повторить') : t(lang, 'Начать')} →
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
