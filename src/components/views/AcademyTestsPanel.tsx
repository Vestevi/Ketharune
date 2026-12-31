import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Compass,
  FileSearch,
  GraduationCap,
  HelpCircle,
  Layers,
  Lightbulb,
  RotateCcw,
  Search,
  Target,
  AlertTriangle,
  XCircle,
  CheckCheck,
  ArrowRight,
  BookMarked,
} from 'lucide-react';
import { t, type Language } from '../../i18n';
import type {
  AcademyModule,
  AcademyProgress,
  AssessmentMode,
  AssessmentQuestion,
  AssessmentQuestionKind,
  CompiledCourse,
  GlossaryCategory,
  GlossaryTerm,
} from '../../data/academy/types';
import {
  PASS_THRESHOLD,
  buildDiagnosticAssessment,
  buildFinalCourseAssessment,
  buildModuleAssessment,
  buildRemediationAssessment,
  buildTerminologyAssessment,
  evaluateAssessment,
  type AssessmentEvaluation,
} from '../../data/academy/assessments';

export interface ActiveExamRequest {
  mode: AssessmentMode;
  targetId: string;
  title: string;
  questions: AssessmentQuestion[];
}

interface AcademyTestsPanelProps {
  lang: Language;
  course: CompiledCourse;
  allCatalogModules: AcademyModule[];
  glossary: GlossaryTerm[];
  curatedQuestions: AssessmentQuestion[];
  progress: AcademyProgress;
  initialExam?: ActiveExamRequest | null;
  onClearInitialExam?: () => void;
  onSaveAttempt: (
    mode: AssessmentMode,
    targetId: string,
    title: string,
    evaluation: AssessmentEvaluation,
  ) => void;
  onOpenLesson: (lessonId: string, openDeepDive?: boolean) => void;
  onStartRemediationRoute: (lessonIds: string[]) => void;
}

const KIND_META: Record<AssessmentQuestionKind, { label: string; cls: string }> = {
  term: {
    label: 'Термин',
    cls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
  },
  technique: {
    label: 'Приём',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  diagnosis: {
    label: 'Диагностика текста',
    cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },
  application: {
    label: 'Практика',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
};

export function AcademyTestsPanel({
  lang,
  course,
  allCatalogModules,
  glossary,
  curatedQuestions,
  progress,
  initialExam,
  onClearInitialExam,
  onSaveAttempt,
  onOpenLesson,
  onStartRemediationRoute,
}: AcademyTestsPanelProps) {
  const [activeExam, setActiveExam] = useState<ActiveExamRequest | null>(initialExam ?? null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [questionIdx, setQuestionIdx] = useState(0);
  const [evaluation, setEvaluation] = useState<AssessmentEvaluation | null>(null);
  const [expandedDeepIds, setExpandedDeepIds] = useState<Record<string, boolean>>({});
  const [showAllAnswers, setShowAllAnswers] = useState(false);
  const [attemptSeed, setAttemptSeed] = useState(1);

  // Sync externally triggered exam (e.g., clicking "Тест по разделу" from a module card)
  useEffect(() => {
    if (!initialExam) return;
    setActiveExam(initialExam);
    setAnswers({});
    setQuestionIdx(0);
    setEvaluation(null);
    setExpandedDeepIds({});
    setShowAllAnswers(false);
    onClearInitialExam?.();
  }, [initialExam, onClearInitialExam]);

  const history = useMemo(() => progress.assessmentHistory ?? [], [progress.assessmentHistory]);
  const needsReview = progress.needsReviewLessons ?? [];

  const bestByTarget = useMemo(() => {
    const map = new Map<string, { percent: number; passed: boolean; count: number }>();
    for (const att of history) {
      const prev = map.get(att.targetId);
      if (!prev) {
        map.set(att.targetId, { percent: att.percent, passed: att.passed, count: 1 });
      } else {
        map.set(att.targetId, {
          percent: Math.max(prev.percent, att.percent),
          passed: prev.passed || att.passed,
          count: prev.count + 1,
        });
      }
    }
    return map;
  }, [history]);

  const modulePassedCount = useMemo(
    () => course.modules.filter((m) => bestByTarget.get(m.id)?.passed).length,
    [course.modules, bestByTarget],
  );

  const avgScore = useMemo(() => {
    if (history.length === 0) return null;
    return Math.round(history.reduce((s, a) => s + a.percent, 0) / history.length);
  }, [history]);

  const startExam = (req: ActiveExamRequest) => {
    if (req.questions.length === 0) return;
    setActiveExam(req);
    setAnswers({});
    setQuestionIdx(0);
    setEvaluation(null);
    setExpandedDeepIds({});
    setShowAllAnswers(false);
    onClearInitialExam?.();
  };

  const launchModuleExam = (mod: AcademyModule) => {
    const qs = buildModuleAssessment(course, mod.id, glossary, curatedQuestions, lang);
    startExam({
      mode: 'module',
      targetId: mod.id,
      title: `${t(lang, 'Тест по разделу')}: ${mod.title}`,
      questions: qs,
    });
  };

  const launchTermsExam = () => {
    const seed = String(attemptSeed);
    setAttemptSeed((n) => n + 1);
    const qs = buildTerminologyAssessment(course, glossary, lang, seed);
    startExam({
      mode: 'terms',
      targetId: 'terms',
      title: t(lang, 'Экзамен по терминам и приёмам'),
      questions: qs,
    });
  };

  const launchDiagnosticExam = () => {
    const seed = String(attemptSeed);
    setAttemptSeed((n) => n + 1);
    const qs = buildDiagnosticAssessment(course, curatedQuestions, lang, seed);
    startExam({
      mode: 'diagnostic',
      targetId: 'diagnostic',
      title: t(lang, 'Практика: найди и исправь ошибку'),
      questions: qs,
    });
  };

  const launchFinalExam = () => {
    const seed = String(attemptSeed);
    setAttemptSeed((n) => n + 1);
    const qs = buildFinalCourseAssessment(course, glossary, curatedQuestions, lang, seed);
    startExam({
      mode: 'final',
      targetId: 'final',
      title: t(lang, 'Итоговый экзамен по всему курсу'),
      questions: qs,
    });
  };

  const launchRemediationExam = (lessonIds: string[]) => {
    const qs = buildRemediationAssessment(course, lessonIds, glossary, curatedQuestions, lang);
    startExam({
      mode: 'remediation',
      targetId: 'remediation',
      title: t(lang, 'Работа над ошибками (слабые темы)'),
      questions: qs,
    });
  };

  const handleSubmitExam = () => {
    if (!activeExam) return;
    const res = evaluateAssessment(activeExam.questions, answers, course, allCatalogModules);
    setEvaluation(res);
    // Automatically expand deep explanation on the first missed lesson when the user fails!
    if (!res.passed && res.remediationGroups[0]?.lessons[0]) {
      setExpandedDeepIds({ [res.remediationGroups[0].lessons[0].lessonId]: true });
    }
    onSaveAttempt(activeExam.mode, activeExam.targetId, activeExam.title, res);
  };

  // 1. EXAM RESULTS + SMART FAILURE REMEDIATION & DEEP EXPLANATIONS
  if (activeExam && evaluation) {
    const tierLabel =
      evaluation.tier === 'mastery'
        ? t(lang, 'Отличное мастерство!')
        : evaluation.tier === 'solid'
          ? t(lang, 'Хорошее усвоение материала')
          : evaluation.tier === 'has_gaps'
            ? t(lang, 'Есть пробелы — нужно повторить слабые темы')
            : t(lang, 'Тест не сдан — стоит спокойно разобрать базу заново');

    const activeKinds = (Object.entries(evaluation.byKind) as Array<
      [AssessmentQuestionKind, { correct: number; total: number; percent: number }]
    >).filter(([, v]) => v.total > 0);

    return (
      <div className="flex-1 overflow-y-auto px-4 md:px-10 py-6 md:py-8">
        <div className="max-w-4xl mx-auto space-y-6 pb-12" data-i18n-ignore>
          {/* Back to Tests Hub */}
          <button
            onClick={() => { setActiveExam(null); setEvaluation(null); }}
            className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary dark:text-dark-text-secondary hover:text-accent dark:hover:text-dark-accent"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{t(lang, 'Вернуться в Центр тестов')}</span>
          </button>

          {/* Verdict Banner */}
          <div
            className={`rounded-2xl border-2 p-5 md:p-6 space-y-4 ${
              evaluation.passed
                ? 'border-emerald-500/45 bg-emerald-500/[0.06]'
                : 'border-amber-500/55 bg-amber-500/[0.07]'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2">
                  {evaluation.passed ? (
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0" />
                  )}
                  <span className="text-xs font-bold uppercase tracking-wider text-ink-tertiary dark:text-dark-text-tertiary">
                    {activeExam.title}
                  </span>
                </div>
                <h2 className="text-xl md:text-2xl font-bold">{tierLabel}</h2>
                <p className="text-sm text-ink-secondary dark:text-dark-text-secondary">
                  {evaluation.passed
                    ? t(lang, 'Вы набрали {percent}% ({correct} из {total}). Проходной порог {pass}% успешно взят.', {
                        percent: evaluation.percent,
                        correct: evaluation.correct,
                        total: evaluation.total,
                        pass: PASS_THRESHOLD,
                      })
                    : t(lang, 'Вы набрали {percent}% ({correct} из {total}) при проходном пороге {pass}%. Ниже собраны все разделы и уроки, где возникли ошибки, с усиленным объяснением каждой темы.', {
                        percent: evaluation.percent,
                        correct: evaluation.correct,
                        total: evaluation.total,
                        pass: PASS_THRESHOLD,
                      })}
                </p>
              </div>
              <div className="text-center px-4 py-3 rounded-xl bg-paper/90 dark:bg-dark-bg/80 border border-border-light dark:border-dark-border shrink-0">
                <div
                  className={`text-3xl font-extrabold tabular-nums ${
                    evaluation.passed
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {evaluation.percent}%
                </div>
                <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
                  {evaluation.correct} / {evaluation.total}
                </div>
              </div>
            </div>

            {/* Breakdown by Cognitive Skill */}
            {activeKinds.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-border-light/60 dark:border-dark-border/60">
                {activeKinds.map(([kind, st]) => (
                  <div
                    key={kind}
                    className="p-2.5 rounded-xl bg-paper/80 dark:bg-dark-bg/60 border border-border-light/70 dark:border-dark-border/70"
                  >
                    <div className="text-[11px] font-medium text-ink-tertiary dark:text-dark-text-tertiary">
                      {t(lang, KIND_META[kind].label)}
                    </div>
                    <div className="flex items-baseline justify-between mt-0.5">
                      <span className="text-sm font-bold tabular-nums">{st.percent}%</span>
                      <span className="text-[11px] text-ink-tertiary tabular-nums">
                        {st.correct}/{st.total}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-paper-elevated dark:bg-dark-elevated overflow-hidden mt-1.5">
                      <div
                        className={`h-full ${st.percent >= PASS_THRESHOLD ? 'bg-emerald-500' : 'bg-amber-500'}`}
                        style={{ width: `${st.percent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Primary Action Row */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {evaluation.missedLessonIds.length > 0 && (
                <button
                  onClick={() => onStartRemediationRoute(evaluation.missedLessonIds)}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-amber-600 text-white hover:bg-amber-700 transition-colors shadow-sm"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>
                    {t(lang, 'Пройти заново все слабые уроки ({count})', {
                      count: evaluation.missedLessonIds.length,
                    })}
                  </span>
                </button>
              )}
              {evaluation.missedLessonIds.length > 0 && (
                <button
                  onClick={() => launchRemediationExam(evaluation.missedLessonIds)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90"
                >
                  <Target className="w-3.5 h-3.5" />
                  <span>{t(lang, 'Пересдать тест по слабым темам')}</span>
                </button>
              )}
              <button
                onClick={() => startExam(activeExam)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg hover:bg-paper-elevated dark:hover:bg-dark-elevated"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t(lang, 'Пройти экзамен заново')}</span>
              </button>
            </div>
          </div>

          {/* SMART REMEDIATION PLAN: Weak Modules & Lessons with Inline Deep Explanations */}
          {evaluation.remediationGroups.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold flex items-center gap-2">
                    <Compass className="w-4 h-4 text-amber-500" />
                    <span>
                      {evaluation.passed
                        ? t(lang, 'Темы, где были ошибки (для дошлифовки)')
                        : t(lang, 'Персональный план повторения: что нужно пройти и понять глубже')}
                    </span>
                  </h3>
                  <p className="text-xs text-ink-secondary dark:text-dark-text-secondary mt-0.5">
                    {t(lang, 'Эти уроки были использованы при составлении теста и вызвали затруднения. Раскройте усиленное разъяснение прямо здесь или откройте урок целиком.')}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {evaluation.remediationGroups.map((group) => (
                  <div
                    key={group.moduleId}
                    className="rounded-2xl border border-amber-500/35 bg-paper-surface dark:bg-dark-surface overflow-hidden"
                  >
                    <div className="px-4 py-3 bg-amber-500/[0.08] border-b border-amber-500/20 flex items-center justify-between gap-2">
                      <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                        {group.moduleTitle}
                      </div>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-200 shrink-0">
                        {t(lang, 'Ошибок: {count}', { count: group.missedCount })}
                      </span>
                    </div>

                    <div className="divide-y divide-border-light/70 dark:divide-dark-border/70">
                      {group.lessons.map((item) => {
                        const deepOpen = Boolean(expandedDeepIds[item.lessonId]);
                        const deep = item.lesson?.deepExplanation;
                        const coreIdea = item.lesson?.coreIdea;
                        const firstEx = item.lesson?.examples?.[0];

                        return (
                          <div key={item.lessonId} className="p-4 space-y-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-sm font-semibold">{item.lessonTitle}</div>
                                <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
                                  {t(lang, 'Ошибок по теме: {count}', { count: item.missedQuestions.length })}
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                <button
                                  onClick={() =>
                                    setExpandedDeepIds((prev) => ({
                                      ...prev,
                                      [item.lessonId]: !prev[item.lessonId],
                                    }))
                                  }
                                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                    deepOpen
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25'
                                  }`}
                                >
                                  <Lightbulb className="w-3.5 h-3.5" />
                                  <span>
                                    {deepOpen
                                      ? t(lang, 'Скрыть подробный разбор')
                                      : t(lang, 'Разъяснить сильнее')}
                                  </span>
                                  {deepOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  onClick={() => onOpenLesson(item.lessonId, true)}
                                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90"
                                >
                                  <BookOpen className="w-3.5 h-3.5" />
                                  <span>{t(lang, 'Пройти урок заново')}</span>
                                </button>
                              </div>
                            </div>

                            {/* Missed Questions Recap */}
                            <div className="space-y-2">
                              {item.missedQuestions.map((mq) => {
                                const userPick = answers[mq.id];
                                return (
                                  <div
                                    key={mq.id}
                                    className="p-3 rounded-xl bg-paper dark:bg-dark-bg border border-border-light/80 dark:border-dark-border/80 text-xs space-y-1.5"
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${KIND_META[mq.kind].cls}`}>
                                        {t(lang, KIND_META[mq.kind].label)}
                                      </span>
                                      <span className="font-medium text-ink dark:text-dark-text">{mq.question}</span>
                                    </div>
                                    {mq.excerpt && (
                                      <div className="px-2.5 py-1.5 rounded-lg bg-paper-elevated/70 dark:bg-dark-elevated/70 italic text-ink-secondary dark:text-dark-text-secondary whitespace-pre-line">
                                        {mq.excerpt}
                                      </div>
                                    )}
                                    <div className="text-red-600 dark:text-red-400">
                                      <b>{t(lang, 'Ваш ответ')}:</b>{' '}
                                      {userPick !== undefined ? mq.options[userPick] : t(lang, 'Нет ответа')}
                                    </div>
                                    <div className="text-emerald-700 dark:text-emerald-300">
                                      <b>{t(lang, 'Правильный ответ')}:</b> {mq.options[mq.correctIndex]}
                                    </div>
                                    <div className="text-ink-secondary dark:text-dark-text-secondary pt-0.5">
                                      {mq.explanation}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            {/* INLINE DEEP EXPLANATION ("Разъяснить сильнее") */}
                            {deepOpen && (
                              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/[0.05] p-4 space-y-3.5 text-xs">
                                <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                                  <Lightbulb className="w-3.5 h-3.5" />
                                  <span>{t(lang, 'Усиленное разъяснение темы')}</span>
                                </div>

                                {coreIdea && (
                                  <div className="space-y-2">
                                    <p className="text-sm font-semibold text-ink dark:text-dark-text">{coreIdea.idea}</p>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                      <div className="p-2.5 rounded-lg bg-paper/90 dark:bg-dark-bg/70 border border-emerald-500/25">
                                        <div className="font-bold text-emerald-700 dark:text-emerald-300 mb-1 flex items-center gap-1">
                                          <CheckCheck className="w-3.5 h-3.5" />
                                          {t(lang, 'Почему стоит делать именно так')}
                                        </div>
                                        <p className="leading-relaxed text-ink-secondary dark:text-dark-text-secondary">
                                          {coreIdea.whyThisWay}
                                        </p>
                                      </div>
                                      <div className="p-2.5 rounded-lg bg-paper/90 dark:bg-dark-bg/70 border border-red-500/20">
                                        <div className="font-bold text-red-700 dark:text-red-300 mb-1 flex items-center gap-1">
                                          <XCircle className="w-3.5 h-3.5" />
                                          {t(lang, 'Почему не стоит делать по-другому')}
                                        </div>
                                        <p className="leading-relaxed text-ink-secondary dark:text-dark-text-secondary">
                                          {coreIdea.whyNotOther}
                                        </p>
                                      </div>
                                    </div>
                                  </div>
                                )}

                                {deep && (
                                  <div className="space-y-3">
                                    <div className="p-3 rounded-lg bg-paper/90 dark:bg-dark-bg/75 border border-border-light dark:border-dark-border">
                                      <div className="font-bold text-accent dark:text-dark-accent mb-1">
                                        {t(lang, 'Объяснение «на пальцах» (аналогия)')}
                                      </div>
                                      <p className="leading-relaxed text-[13px]">{deep.simpleAnalogy}</p>
                                    </div>

                                    <div className="p-3 rounded-lg bg-paper/90 dark:bg-dark-bg/75 border border-border-light dark:border-dark-border space-y-1.5">
                                      <div className="font-bold text-ink dark:text-dark-text">
                                        {t(lang, 'Пошаговый алгоритм (бери и делай)')}
                                      </div>
                                      <ol className="list-decimal list-inside space-y-1 leading-relaxed text-ink-secondary dark:text-dark-text-secondary">
                                        {deep.stepByStep.map((st, sIdx) => (
                                          <li key={sIdx}>{st}</li>
                                        ))}
                                      </ol>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                      <div className="p-3 rounded-lg bg-paper/90 dark:bg-dark-bg/75 border border-border-light dark:border-dark-border">
                                        <div className="font-bold mb-1">{t(lang, 'Как проверить свой черновик')}</div>
                                        <p className="leading-relaxed text-ink-secondary dark:text-dark-text-secondary">
                                          {deep.selfDiagnostic}
                                        </p>
                                      </div>
                                      <div className="p-3 rounded-lg bg-paper/90 dark:bg-dark-bg/75 border border-accent/30">
                                        <div className="font-bold text-accent dark:text-dark-accent mb-1">
                                          {t(lang, 'Быстрый тренажёр (5 минут)')}
                                        </div>
                                        <p className="leading-relaxed text-ink-secondary dark:text-dark-text-secondary">
                                          {deep.quickDrill}
                                        </p>
                                      </div>
                                    </div>
                                  </div>
                                )}

                                {firstEx && (
                                  <div className="rounded-lg border border-border-light dark:border-dark-border overflow-hidden">
                                    <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border-light dark:divide-dark-border">
                                      <div className="p-2.5 bg-red-500/[0.04]">
                                        <div className="font-bold text-red-600 dark:text-red-400 mb-0.5">{t(lang, 'До (слабо)')}</div>
                                        <p className="leading-relaxed">{firstEx.before}</p>
                                      </div>
                                      <div className="p-2.5 bg-emerald-500/[0.05]">
                                        <div className="font-bold text-emerald-700 dark:text-emerald-300 mb-0.5">{t(lang, 'После (сильно)')}</div>
                                        <p className="leading-relaxed">{firstEx.after}</p>
                                      </div>
                                    </div>
                                    <div className="px-2.5 py-1.5 bg-paper-elevated/50 dark:bg-dark-elevated/50 text-ink-secondary dark:text-dark-text-secondary">
                                      <b>{t(lang, 'Почему это работает:')}</b> {firstEx.why}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Collapsible Full Answer Key */}
          <div className="rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface overflow-hidden">
            <button
              onClick={() => setShowAllAnswers((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold"
            >
              <span>{t(lang, 'Посмотреть разбор всех вопросов ({count})', { count: activeExam.questions.length })}</span>
              {showAllAnswers ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showAllAnswers && (
              <div className="divide-y divide-border-light/60 dark:divide-dark-border/60 border-t border-border-light dark:border-dark-border">
                {activeExam.questions.map((q, idx) => {
                  const ok = answers[q.id] === q.correctIndex;
                  return (
                    <div key={q.id} className="p-3.5 text-xs space-y-1">
                      <div className="flex items-center gap-2">
                        {ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                        )}
                        <span className="font-semibold">
                          {idx + 1}. {q.question}
                        </span>
                      </div>
                      <div className="pl-5 text-emerald-700 dark:text-emerald-300">
                        {q.options[q.correctIndex]}
                      </div>
                      <div className="pl-5 text-ink-secondary dark:text-dark-text-secondary">
                        {q.explanation}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 2. ACTIVE EXAM RUNNER
  if (activeExam) {
    const q = activeExam.questions[questionIdx];
    const answeredCount = activeExam.questions.filter((x) => answers[x.id] !== undefined).length;
    const allAnswered = answeredCount === activeExam.questions.length;
    const picked = q ? answers[q.id] : undefined;

    return (
      <div className="flex-1 overflow-y-auto px-4 md:px-10 py-6 md:py-8">
        <div className="max-w-3xl mx-auto space-y-5 pb-12" data-i18n-ignore>
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-3">
            <button
              onClick={() => { setActiveExam(null); setEvaluation(null); }}
              className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary dark:text-dark-text-secondary hover:text-accent"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{t(lang, 'Выйти из теста')}</span>
            </button>
            <span className="text-xs font-semibold text-ink-tertiary dark:text-dark-text-tertiary tabular-nums">
              {t(lang, 'Вопрос {cur} из {total}', {
                cur: questionIdx + 1,
                total: activeExam.questions.length,
              })}{' '}
              · {t(lang, 'Отвечено: {done}/{total}', { done: answeredCount, total: activeExam.questions.length })}
            </span>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-lg font-bold">{activeExam.title}</h2>
            <div className="w-full h-2 rounded-full bg-paper-elevated dark:bg-dark-elevated overflow-hidden">
              <div
                className="h-full bg-accent dark:bg-dark-accent transition-all duration-200"
                style={{ width: `${Math.round((answeredCount / Math.max(1, activeExam.questions.length)) * 100)}%` }}
              />
            </div>
          </div>

          {/* Question Dots Navigator */}
          <div className="flex flex-wrap gap-1.5">
            {activeExam.questions.map((item, idx) => {
              const isCurrent = idx === questionIdx;
              const isAnswered = answers[item.id] !== undefined;
              return (
                <button
                  key={item.id}
                  onClick={() => setQuestionIdx(idx)}
                  className={`w-7 h-7 rounded-lg text-[11px] font-semibold transition-colors border ${
                    isCurrent
                      ? 'border-accent bg-accent text-white dark:border-dark-accent dark:bg-dark-accent dark:text-dark-bg'
                      : isAnswered
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface text-ink-tertiary'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          {/* Question Card */}
          {q && (
            <div className="rounded-2xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface p-5 md:p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${KIND_META[q.kind].cls}`}>
                  {t(lang, KIND_META[q.kind].label)}
                </span>
                <span className="text-xs text-ink-tertiary dark:text-dark-text-tertiary truncate">
                  {q.topicLabel}
                </span>
              </div>

              <h3 className="text-base md:text-lg font-semibold leading-snug">{q.question}</h3>

              {q.excerpt && (
                <div className="p-3.5 rounded-xl bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border text-sm leading-relaxed whitespace-pre-line text-ink-secondary dark:text-dark-text-secondary">
                  {q.excerpt}
                </div>
              )}

              <div className="space-y-2 pt-1">
                {q.options.map((opt, oIdx) => {
                  const selected = picked === oIdx;
                  return (
                    <button
                      key={oIdx}
                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                      className={`w-full text-left p-3.5 rounded-xl border text-sm leading-relaxed transition-all flex items-start gap-3 ${
                        selected
                          ? 'border-accent dark:border-dark-accent bg-accent/10 dark:bg-dark-accent/12 ring-1 ring-accent/30 font-medium'
                          : 'border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg hover:border-accent/50'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full border flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5 ${
                          selected
                            ? 'border-accent bg-accent text-white dark:border-dark-accent dark:bg-dark-accent dark:text-dark-bg'
                            : 'border-border-light dark:border-dark-border text-ink-tertiary'
                        }`}
                      >
                        {String.fromCharCode(65 + oIdx)}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Bottom Controls */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              disabled={questionIdx === 0}
              onClick={() => setQuestionIdx((i) => Math.max(0, i - 1))}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-border-light dark:border-dark-border disabled:opacity-40 hover:bg-paper-elevated dark:hover:bg-dark-elevated"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{t(lang, 'Назад')}</span>
            </button>

            <div className="flex items-center gap-2">
              {questionIdx < activeExam.questions.length - 1 ? (
                <button
                  onClick={() => setQuestionIdx((i) => Math.min(activeExam.questions.length - 1, i + 1))}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90"
                >
                  <span>{t(lang, 'Следующий вопрос')}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={handleSubmitExam}
                  disabled={!allAnswered}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-45 shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {allAnswered
                      ? t(lang, 'Завершить и проверить результат')
                      : t(lang, 'Ответьте на все вопросы ({done}/{total})', {
                          done: answeredCount,
                          total: activeExam.questions.length,
                        })}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. TESTS HUB (Module Exams, Terms Exam, Diagnostic Exam, Final Exam, Remediation)
  return (
    <div className="flex-1 overflow-y-auto px-4 md:px-10 py-6 md:py-8">
      <div className="max-w-5xl mx-auto space-y-6 pb-12" data-i18n-ignore>
        {/* Top Mastery Overview */}
        <div className="rounded-2xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg md:text-xl font-bold flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-accent dark:text-dark-accent" />
              <span>{t(lang, 'Центр тестов и проверки знаний')}</span>
            </h2>
            <p className="text-xs md:text-sm text-ink-secondary dark:text-dark-text-secondary">
              {t(lang, 'Проверяйте усвоение каждого раздела, знание терминов и умение видеть ошибки в тексте. При провале ({pass}%) система соберёт персональный план повторения и усиленные разъяснения.', { pass: PASS_THRESHOLD })}
            </p>
          </div>
          <div className="flex items-center gap-4 text-center shrink-0">
            <div>
              <div className="text-lg font-bold text-accent dark:text-dark-accent tabular-nums">
                {modulePassedCount}/{course.modules.length}
              </div>
              <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'Разделов сдано')}</div>
            </div>
            <div className="w-px h-8 bg-border-light dark:border-dark-border" />
            <div>
              <div className="text-lg font-bold tabular-nums">{avgScore !== null ? `${avgScore}%` : '—'}</div>
              <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'Средний балл')}</div>
            </div>
            <div className="w-px h-8 bg-border-light dark:border-dark-border" />
            <div>
              <div className={`text-lg font-bold tabular-nums ${needsReview.length > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                {needsReview.length}
              </div>
              <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'На повторении')}</div>
            </div>
          </div>
        </div>

        {/* Weak Topics Banner (if any) */}
        {needsReview.length > 0 && (
          <div className="rounded-2xl border border-amber-500/45 bg-amber-500/[0.08] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-sm font-bold text-amber-900 dark:text-amber-200">
                  {t(lang, 'Обнаружено слабых тем: {count}', { count: needsReview.length })}
                </div>
                <p className="text-xs text-ink-secondary dark:text-dark-text-secondary">
                  {t(lang, 'Пройдите их повторно с усиленным разъяснением или пересдайте прицельный тест по ошибкам.')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={() => onStartRemediationRoute(needsReview)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 text-white hover:bg-amber-700 flex items-center gap-1.5"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{t(lang, 'Разобрать слабые темы')}</span>
              </button>
              <button
                onClick={() => launchRemediationExam(needsReview)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90 flex items-center gap-1.5"
              >
                <Target className="w-3.5 h-3.5" />
                <span>{t(lang, 'Тест по ошибкам')}</span>
              </button>
            </div>
          </div>
        )}

        {/* 3 Special Cross-Course Exams */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-2xl border border-indigo-500/30 bg-indigo-500/[0.04] p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 flex items-center justify-center">
                  <BookMarked className="w-4 h-4" />
                </span>
                {bestByTarget.get('terms') && (
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${bestByTarget.get('terms')!.passed ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}`}>
                    {bestByTarget.get('terms')!.percent}%
                  </span>
                )}
              </div>
              <h3 className="text-sm font-bold">{t(lang, 'Экзамен по терминам и приёмам')}</h3>
              <p className="text-xs text-ink-secondary dark:text-dark-text-secondary leading-relaxed">
                {t(lang, '16 вопросов на точное понимание понятий ремесла: саспенс, подтекст, фокализация, нут-граф, бит, арка и др.')}
              </p>
            </div>
            <button
              onClick={launchTermsExam}
              className="w-full py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors flex items-center justify-center gap-1.5"
            >
              <span>{t(lang, 'Начать проверку терминов')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/[0.04] p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center">
                  <FileSearch className="w-4 h-4" />
                </span>
                {bestByTarget.get('diagnostic') && (
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${bestByTarget.get('diagnostic')!.passed ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}`}>
                    {bestByTarget.get('diagnostic')!.percent}%
                  </span>
                )}
              </div>
              <h3 className="text-sm font-bold">{t(lang, 'Практика: найди и исправь ошибку')}</h3>
              <p className="text-xs text-ink-secondary dark:text-dark-text-secondary leading-relaxed">
                {t(lang, '12 разборов реальных отрывков текста: найдите канцелярит, скачок POV, инфодамп, фальшивый диалог или слабый ритм.')}
              </p>
            </div>
            <button
              onClick={launchDiagnosticExam}
              className="w-full py-2 rounded-xl text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 transition-colors flex items-center justify-center gap-1.5"
            >
              <span>{t(lang, 'Начать диагностику текста')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/[0.05] p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center">
                  <Award className="w-4 h-4" />
                </span>
                {bestByTarget.get('final') && (
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${bestByTarget.get('final')!.passed ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}`}>
                    {bestByTarget.get('final')!.percent}%
                  </span>
                )}
              </div>
              <h3 className="text-sm font-bold">{t(lang, 'Итоговый экзамен по курсу')}</h3>
              <p className="text-xs text-ink-secondary dark:text-dark-text-secondary leading-relaxed">
                {t(lang, '24 вопроса по всем разделам вашей программы: термины, приёмы, разбор ошибок и практические решения.')}
              </p>
            </div>
            <button
              onClick={launchFinalExam}
              className="w-full py-2 rounded-xl text-xs font-semibold bg-amber-600 text-white hover:bg-amber-700 transition-colors flex items-center justify-center gap-1.5"
            >
              <span>{t(lang, 'Сдать итоговый экзамен')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Module-by-Module Exams Grid */}
        <div className="space-y-3">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Layers className="w-4 h-4 text-accent dark:text-dark-accent" />
            <span>{t(lang, 'Тесты по каждому разделу курса ({count})', { count: course.modules.length })}</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {course.modules.map((mod, idx) => {
              const best = bestByTarget.get(mod.id);
              const weakInMod = mod.lessons.filter((l) => needsReview.includes(l.id)).length;
              return (
                <div
                  key={mod.id}
                  className="rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-ink-tertiary dark:text-dark-text-tertiary">
                        {mod.formatId ? `★ ${t(lang, 'Главный спецкурс')}` : t(lang, 'Раздел {num}', { num: idx + 1 })}
                      </span>
                      {best ? (
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                            best.passed
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {best.passed ? `✓ ${best.percent}%` : `${best.percent}% · ${t(lang, 'Повторить')}`}
                        </span>
                      ) : (
                        <span className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
                          {t(lang, 'Ещё не сдан')}
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-semibold leading-snug">{mod.title}</div>
                    <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
                      {t(lang, '{count} уроков', { count: mod.lessons.length })}
                      {weakInMod > 0 && (
                        <span className="text-amber-600 dark:text-amber-400 font-medium">
                          {' '}· {t(lang, 'слабых тем: {count}', { count: weakInMod })}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => launchModuleExam(mod)}
                    className="w-full py-1.5 rounded-lg text-xs font-semibold border border-accent/40 text-accent dark:border-dark-accent/40 dark:text-dark-accent hover:bg-accent/10 transition-colors"
                  >
                    {best ? t(lang, 'Пересдать тест раздела') : t(lang, 'Пройти тест раздела')}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Attempts History */}
        {history.length > 0 && (
          <div className="space-y-2.5">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-accent dark:text-dark-accent" />
              <span>{t(lang, 'История проверок')}</span>
            </h3>
            <div className="rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface divide-y divide-border-light/60 dark:divide-dark-border/60">
              {history.slice(0, 8).map((att) => (
                <div key={att.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{att.title}</div>
                    <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
                      {att.correct}/{att.total} · {new Date(att.date).toLocaleDateString()}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full font-bold shrink-0 ${
                      att.passed
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {att.percent}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// SEARCHABLE GLOSSARY OF TERMS & TECHNIQUES
const GLOSSARY_CATS: Array<{ id: 'all' | GlossaryCategory; label: string }> = [
  { id: 'all', label: 'Все термины' },
  { id: 'structure', label: 'Структура' },
  { id: 'character', label: 'Персонажи и психология' },
  { id: 'drama', label: 'Драма, саспенс и жанр' },
  { id: 'style', label: 'Стиль, ритм и POV' },
  { id: 'media', label: 'Журналистика и нон-фикшн' },
  { id: 'editing', label: 'Редактура' },
];

export function AcademyGlossaryPanel({
  lang,
  glossary,
  onOpenLesson,
  onStartTermsExam,
}: {
  lang: Language;
  glossary: GlossaryTerm[];
  onOpenLesson: (lessonId: string, openDeepDive?: boolean) => void;
  onStartTermsExam: () => void;
}) {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<'all' | GlossaryCategory>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return glossary.filter((g) => {
      if (cat !== 'all' && g.category !== cat) return false;
      if (!q) return true;
      return (
        g.term.toLowerCase().includes(q) ||
        g.definition.toLowerCase().includes(q) ||
        g.whyItMatters.toLowerCase().includes(q)
      );
    });
  }, [glossary, query, cat]);

  return (
    <div className="flex-1 overflow-y-auto px-4 md:px-10 py-6 md:py-8">
      <div className="max-w-5xl mx-auto space-y-5 pb-12" data-i18n-ignore>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg md:text-xl font-bold flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-accent dark:text-dark-accent" />
              <span>{t(lang, 'Справочник терминов и приёмов ({count})', { count: glossary.length })}</span>
            </h2>
            <p className="text-xs md:text-sm text-ink-secondary dark:text-dark-text-secondary">
              {t(lang, 'Точные определения, зачем нужен каждый приём, живой пример и мгновенный переход к уроку.')}
            </p>
          </div>
          <button
            onClick={onStartTermsExam}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90 flex items-center gap-1.5 shrink-0"
          >
            <ClipboardList className="w-4 h-4" />
            <span>{t(lang, 'Проверить знание терминов')}</span>
          </button>
        </div>

        {/* Search & Category Filters */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-ink-tertiary absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(lang, 'Поиск по терминам, приёмам и определениям...')}
              className="w-full pl-9 pr-3 py-2 rounded-xl text-sm bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border focus:outline-none focus:border-accent"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {GLOSSARY_CATS.map((c) => (
              <button
                key={c.id}
                onClick={() => setCat(c.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  cat === c.id
                    ? 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg'
                    : 'bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
                }`}
              >
                {t(lang, c.label)}
              </button>
            ))}
          </div>
        </div>

        {/* Terms Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold leading-snug">{item.term}</h3>
                </div>
                <p className="text-xs leading-relaxed text-ink dark:text-dark-text/90">{item.definition}</p>
                <div className="text-xs text-ink-secondary dark:text-dark-text-secondary">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">{t(lang, 'Зачем нужен:')} </span>
                  {item.whyItMatters}
                </div>
                <div className="text-xs p-2.5 rounded-lg bg-paper dark:bg-dark-bg border border-border-light/70 dark:border-dark-border/70 italic text-ink-secondary dark:text-dark-text-secondary">
                  {item.example}
                </div>
              </div>
              <button
                onClick={() => onOpenLesson(item.lessonId, true)}
                className="self-start flex items-center gap-1.5 text-xs font-semibold text-accent dark:text-dark-accent hover:underline"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{t(lang, 'Открыть урок и глубокий разбор')}</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
