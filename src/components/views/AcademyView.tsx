import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { appConfig } from '../../core/AppConfig';
import { GraduationCap,
  CheckCircle2,
  Circle,
  Bookmark,
  BookmarkCheck,
  Search,
  SlidersHorizontal,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  ChevronUp,
  ArrowLeft,
  ArrowRight,
  AlertTriangle,
  Lightbulb,
  ClipboardCheck,
  ClipboardList,
  PenTool,
  HelpCircle,
  Copy,
  Check,
  FilePlus2,
  Clock,
  BookOpen,
  BookMarked,
  RotateCcw,
  PanelLeftOpen,
  PanelLeftClose,
  Download,
  Award,
  Compass,
  CheckCheck,
  XCircle,
  Layers,
  ListChecks,
  Target,
  FlaskConical,
  Settings,
  X,
  Brain,
  Loader2,
  Play,
  Wifi,
} from 'lucide-react';
import { useStore } from '../../store/useStore';
import { aiChat, aiDownloadOllama, aiStartOllama, buildConfig, friendlyAiError } from '../../utils/ai';
import { CrystalTabRail } from '../CrystalTabRail';
import { handleTextareaProShortcut } from '../../utils/textHotkeys';
import { t, type Language } from '../../i18n';
import { isNativeMobilePlatform } from '../../utils/useIsMobile';
import { showConfirm } from '../../utils/dialog';
import { downloadTextFile } from '../../utils/exportOutline';
import type { Node } from '../../types';
import {
  ALL_CORE_MODULE_IDS,
  AUTHOR_ROLES,
  WRITING_FORMATS,
  type AcademyConfig,
  type AcademyLesson,
  type AcademyProgress,
  type AuthorRoleId,
  type CoreModuleId,
  type CourseScopeId,
  type FormatProfile,
  type WritingFormatId,
} from '../../data/academy/types';
import {
  ALL_CORE_MODULES,
  COURSE_SCOPES,
  FORMAT_MODULES,
  compileCourse,
  computeRecommendedModules,
  createDefaultConfig,
  createEmptyProgress,
  ensureAcademyRuBaseLoaded,
  getAllCatalogTotals,
  getCourseStats,
  getNextUncompletedLesson,
  isAcademyRuBaseLoaded,
  loadAcademyState,
  saveAcademyState,
} from '../../data/academy/builder';
import {
  getCachedAcademyLocale,
  loadAcademyLocale,
  localizeAssessmentQuestions,
  localizeCompiledCourse,
  localizeFormat,
  localizeGlossary,
  localizeModule,
  localizePractices,
  localizeRole,
  localizeScope,
  type AcademyLocaleBundle,
} from '../../data/academy/localize';
import {
  ACADEMY_PRACTICES,
  evaluateLessonDraftLocally,
  type LocalDraftEvaluation,
  type PracticeEvaluation,
} from '../../data/academy/practices';
import { AcademyPracticePanel } from './AcademyPracticePanel';
import { ACADEMY_GLOSSARY } from '../../data/academy/glossary';
import {
  CURATED_ASSESSMENT_QUESTIONS,
  applyAssessmentToProgress,
  buildModuleAssessment,
  buildRemediationAssessment,
  buildTerminologyAssessment,
  type AssessmentEvaluation,
} from '../../data/academy/assessments';
import {
  AcademyGlossaryPanel,
  AcademyTestsPanel,
  type ActiveExamRequest,
} from './AcademyTestsPanel';
import type { AssessmentMode } from '../../data/academy/types';

interface AcademyViewProps {
  onClose?: () => void;
}

type LessonTabId = 'theory' | 'examples' | 'reference' | 'practice' | 'quiz';

const FORMAT_CATEGORIES: Array<{ id: 'all' | FormatProfile['category']; label: string }> = [
  { id: 'all', label: 'Все форматы' },
  { id: 'fiction', label: 'Проза и поэзия' },
  { id: 'media', label: 'Журналистика и медиа' },
  { id: 'drama', label: 'Кино, театр и игры' },
  { id: 'nonfiction', label: 'Нон-фикшн и бизнес' },
];

const LEVEL_META: Record<AcademyLesson['level'], { label: string; cls: string }> = {
  base: {
    label: 'Базовый',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  },
  core: {
    label: 'Основной',
    cls: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/25',
  },
  deep: {
    label: 'Продвинутый',
    cls: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/25',
  },
};

function formatDuration(minutes: number, lang: Language): string {
  if (minutes < 60) return t(lang, '{m} мин', { m: minutes });
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? t(lang, '{h} ч {m} мин', { h, m }) : t(lang, '{h} ч', { h });
}

const DATE_LOCALES: Record<Language, string> = {
  ru: 'ru-RU',
  en: 'en-US',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
  pt: 'pt-BR',
  it: 'it-IT',
  ar: 'ar-SA',
  hi: 'hi-IN',
  id: 'id-ID',
  tr: 'tr-TR',
  vi: 'vi-VN',
  ja: 'ja-JP',
  zh: 'zh-CN',
  ko: 'ko-KR',
  hy: 'hy-AM',
  kk: 'kk-KZ',
  uk: 'uk-UA',
  be: 'be-BY',
  uz: 'uz-UZ',
  az: 'az-AZ',
  ky: 'ky-KG',
  tg: 'tg-TJ',
  tk: 'tk-TM',
  ro: 'ro-RO',
  ka: 'ka-GE',
};

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function AcademyView({ onClose }: AcademyViewProps) {
  const lang = useStore((s) => s.language);
  const currentProject = useStore((s) => s.currentProject);
  const addChild = useStore((s) => s.addChild);
  const selectNode = useStore((s) => s.selectNode);
  const setView = useStore((s) => s.setView);
  const openSettings = useStore((s) => s.openSettings);

  const initial = useMemo(() => loadAcademyState(), []);
  const catalogTotals = useMemo(() => getAllCatalogTotals(), []);

  const [savedConfig, setSavedConfig] = useState<AcademyConfig | null>(initial.config);
  const [progress, setProgress] = useState<AcademyProgress>(initial.progress);
  const [mode, setMode] = useState<'wizard' | 'course'>(initial.config ? 'course' : 'wizard');

  // Wizard draft state
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [formatCat, setFormatCat] = useState<'all' | FormatProfile['category']>('all');
  const [draftConfig, setDraftConfig] = useState<AcademyConfig>(
    () => initial.config ?? createDefaultConfig('beginner', 'short_story', 'standard'),
  );
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(
    () => initial.config?.scope === 'partial' || initial.config?.scope === 'custom',
  );

  // Course workspace state
  const [workspaceTab, setWorkspaceTab] = useState<'lessons' | 'practice' | 'tests' | 'glossary'>('lessons');
  const [pendingExam, setPendingExam] = useState<ActiveExamRequest | null>(null);
  const [pendingPracticeId, setPendingPracticeId] = useState<string | null>(null);
  const [draftEvaluations, setDraftEvaluations] = useState<Record<string, LocalDraftEvaluation>>({});
  const [aiDraftReviews, setAiDraftReviews] = useState<Record<string, string>>({});
  const [aiReviewBusy, setAiReviewBusy] = useState<Record<string, boolean>>({});
  const [aiReviewErrors, setAiReviewErrors] = useState<Record<string, string>>({});
  const [aiPromptModalOpen, setAiPromptModalOpen] = useState(false);
  const [aiSetupModalOpen, setAiSetupModalOpen] = useState(false);
  const [aiSetupBusy, setAiSetupBusy] = useState<string | null>(null);
  const [aiSetupNotice, setAiSetupNotice] = useState('');
  const [draftBaseUrl, setDraftBaseUrl] = useState(() => useStore.getState().aiBaseUrl);
  const [draftApiKey, setDraftApiKey] = useState(() => useStore.getState().aiApiKey);
  const [draftModel, setDraftModel] = useState(() => useStore.getState().aiModel);
  const [deepDiveOpen, setDeepDiveOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [syllabusFilter, setSyllabusFilter] = useState<'all' | 'todo' | 'review' | 'bookmarked'>('all');
  const [collapsedModules, setCollapsedModules] = useState<Record<string, boolean>>({});
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [readingMode, setReadingMode] = useState<'scroll' | 'steps'>('scroll');
  const [activeTab, setActiveTab] = useState<LessonTabId>('theory');
  const [copiedCheat, setCopiedCheat] = useState(false);
  const [createdDocNotice, setCreatedDocNotice] = useState(false);
  const [showCertificate, setShowCertificate] = useState(false);

  const readerScrollRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Partial<Record<LessonTabId, HTMLDivElement | null>>>({});

  const [ruBaseReady, setRuBaseReady] = useState<boolean>(() => isAcademyRuBaseLoaded());
  const [academyLocale, setAcademyLocale] = useState<AcademyLocaleBundle | null>(() =>
    getCachedAcademyLocale(lang),
  );

  useEffect(() => {
    if (ruBaseReady) return;
    let active = true;
    void ensureAcademyRuBaseLoaded().then((ok) => {
      if (active && ok) setRuBaseReady(true);
    });
    return () => {
      active = false;
    };
  }, [ruBaseReady]);

  useEffect(() => {
    let active = true;
    if (lang === 'ru') {
      setAcademyLocale(null);
      return;
    }
    const cached = getCachedAcademyLocale(lang);
    if (cached) {
      setAcademyLocale(cached);
      return;
    }
    void loadAcademyLocale(lang).then((bundle) => {
      if (active) setAcademyLocale(bundle);
    });
    return () => {
      active = false;
    };
  }, [lang]);

  const localizedRoles = useMemo(
    () => AUTHOR_ROLES.map((r) => localizeRole(r, academyLocale)),
    [academyLocale],
  );
  const localizedFormats = useMemo(
    () => WRITING_FORMATS.map((f) => localizeFormat(f, academyLocale)),
    [academyLocale],
  );
  const localizedScopes = useMemo(
    () => COURSE_SCOPES.map((s) => localizeScope(s, academyLocale)),
    [academyLocale],
  );
  const localizedCoreModules = useMemo(
    () => (ruBaseReady ? ALL_CORE_MODULES.map((m) => localizeModule(m, academyLocale)) : []),
    [academyLocale, ruBaseReady],
  );
  const localizedAllCatalogModules = useMemo(
    () =>
      ruBaseReady
        ? [...ALL_CORE_MODULES, ...Object.values(FORMAT_MODULES)].map((m) =>
            localizeModule(m, academyLocale),
          )
        : [],
    [academyLocale, ruBaseReady],
  );
  const localizedGlossary = useMemo(
    () => localizeGlossary(ACADEMY_GLOSSARY, academyLocale),
    [academyLocale],
  );
  const localizedCuratedQuestions = useMemo(
    () => localizeAssessmentQuestions(CURATED_ASSESSMENT_QUESTIONS, academyLocale),
    [academyLocale],
  );
  const localizedPractices = useMemo(
    () => localizePractices(ACADEMY_PRACTICES, academyLocale),
    [academyLocale],
  );
  const practicesPassedCount = useMemo(() => {
    const res = progress.practiceResults ?? {};
    return localizedPractices.filter((p) => res[p.id]?.passed).length;
  }, [localizedPractices, progress.practiceResults]);

  const activeConfig = mode === 'course' && savedConfig ? savedConfig : draftConfig;
  const compiledCourse = useMemo(
    () => localizeCompiledCourse(compileCourse(activeConfig), academyLocale),
    [activeConfig, academyLocale, ruBaseReady],
  );
  const draftPreviewCourse = useMemo(
    () => localizeCompiledCourse(compileCourse(draftConfig), academyLocale),
    [draftConfig, academyLocale, ruBaseReady],
  );

  const flatLessons = useMemo(() => {
    const list: Array<{
      moduleIndex: number;
      moduleId: string;
      moduleTitle: string;
      moduleBadge: string;
      isFormatModule: boolean;
      lesson: AcademyLesson;
    }> = [];
    compiledCourse.modules.forEach((mod, idx) => {
      for (const lesson of mod.lessons) {
        list.push({
          moduleIndex: idx,
          moduleId: mod.id,
          moduleTitle: mod.title,
          moduleBadge: mod.badge,
          isFormatModule: Boolean(mod.formatId),
          lesson,
        });
      }
    });
    return list;
  }, [compiledCourse]);

  const [selectedLessonId, setSelectedLessonId] = useState<string>(() => {
    if (initial.progress.lastLessonId) return initial.progress.lastLessonId;
    return flatLessons[0]?.lesson.id ?? '';
  });

  const currentEntry = useMemo(() => {
    const exact = flatLessons.find((e) => e.lesson.id === selectedLessonId);
    return exact ?? flatLessons[0] ?? null;
  }, [flatLessons, selectedLessonId]);

  const currentIdx = useMemo(
    () => (currentEntry ? flatLessons.findIndex((e) => e.lesson.id === currentEntry.lesson.id) : -1),
    [flatLessons, currentEntry],
  );

  // Persist changes (debounced 300ms so note typing doesn't hammer localStorage synchronously)
  const latestAcademyStateRef = useRef({ config: savedConfig, progress });
  latestAcademyStateRef.current = { config: savedConfig, progress };
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveAcademyState(latestAcademyStateRef.current);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [savedConfig, progress]);
  useEffect(() => {
    return () => saveAcademyState(latestAcademyStateRef.current);
  }, []);

  // Reset reader scroll & step tab when changing lessons
  const forceDeepDiveNextRef = useRef(false);
  useEffect(() => {
    if (mode === 'course' && readerScrollRef.current) {
      readerScrollRef.current.scrollTop = 0;
    }
    setActiveTab('theory');
    setCopiedCheat(false);
    setCreatedDocNotice(false);
    if (forceDeepDiveNextRef.current) {
      forceDeepDiveNextRef.current = false;
      setDeepDiveOpen(true);
    } else {
      const lid = currentEntry?.lesson.id;
      const isWeak = Boolean(lid && progress.needsReviewLessons?.includes(lid));
      setDeepDiveOpen(isWeak);
    }
  }, [currentEntry?.lesson.id, mode]);

  const stats = useMemo(
    () => getCourseStats(compiledCourse, progress),
    [compiledCourse, progress],
  );

  const completedSet = useMemo(() => new Set(progress.completedLessons), [progress.completedLessons]);
  const bookmarkedSet = useMemo(() => new Set(progress.bookmarkedLessons), [progress.bookmarkedLessons]);
  const needsReviewSet = useMemo(
    () => new Set(progress.needsReviewLessons ?? []),
    [progress.needsReviewLessons],
  );
  const bestModuleScores = useMemo(() => {
    const map = new Map<string, { percent: number; passed: boolean }>();
    for (const att of progress.assessmentHistory ?? []) {
      const prev = map.get(att.targetId);
      if (!prev) {
        map.set(att.targetId, { percent: att.percent, passed: att.passed });
      } else {
        map.set(att.targetId, {
          percent: Math.max(prev.percent, att.percent),
          passed: prev.passed || att.passed,
        });
      }
    }
    return map;
  }, [progress.assessmentHistory]);

  const clearPendingExam = useCallback(() => setPendingExam(null), []);

  const ensureLessonsInConfig = useCallback(
    (lessonIds: string[]) => {
      if (lessonIds.length === 0) return;
      setSavedConfig((prev) => {
        if (!prev) return prev;
        const nextCore = new Set<CoreModuleId>(prev.selectedCoreModules);
        let nextDepth = prev.depth;
        let changed = false;

        for (const lid of lessonIds) {
          for (const mod of ALL_CORE_MODULES) {
            const found = mod.lessons.find((l) => l.id === lid);
            if (found) {
              if (mod.coreId && !nextCore.has(mod.coreId)) {
                nextCore.add(mod.coreId);
                changed = true;
              }
              if (found.level === 'deep' && nextDepth !== 'maximum') {
                nextDepth = 'maximum';
                changed = true;
              } else if (found.level === 'core' && nextDepth === 'essential') {
                nextDepth = 'standard';
                changed = true;
              }
              break;
            }
          }
          for (const fMod of Object.values(FORMAT_MODULES)) {
            const found = fMod.lessons.find((l) => l.id === lid);
            if (found) {
              if (found.level === 'deep' && nextDepth !== 'maximum') {
                nextDepth = 'maximum';
                changed = true;
              } else if (found.level === 'core' && nextDepth === 'essential') {
                nextDepth = 'standard';
                changed = true;
              }
              break;
            }
          }
        }

        if (!changed) return prev;
        return {
          ...prev,
          scope: prev.scope === 'full_massive' ? 'full_massive' : 'custom',
          depth: nextDepth,
          selectedCoreModules: Array.from(nextCore),
        };
      });
    },
    [],
  );

  const handleOpenLesson = useCallback(
    (lessonId: string, openDeepDive = false) => {
      ensureLessonsInConfig([lessonId]);
      if (openDeepDive) {
        forceDeepDiveNextRef.current = true;
        setDeepDiveOpen(true);
      }
      setWorkspaceTab('lessons');
      setSelectedLessonId(lessonId);
      setProgress((p) => ({ ...p, lastLessonId: lessonId }));
      if (window.innerWidth < 900) {
        setSidebarOpen(false);
      }
    },
    [ensureLessonsInConfig],
  );

  const handleStartRemediationRoute = useCallback(
    (lessonIds: string[]) => {
      if (lessonIds.length === 0) return;
      ensureLessonsInConfig(lessonIds);
      forceDeepDiveNextRef.current = true;
      setDeepDiveOpen(true);
      setWorkspaceTab('lessons');
      setSelectedLessonId(lessonIds[0]);
      setProgress((p) => ({
        ...p,
        lastLessonId: lessonIds[0],
        remediationQueue: lessonIds,
      }));
      if (window.innerWidth < 900) {
        setSidebarOpen(false);
      }
    },
    [ensureLessonsInConfig],
  );

  const handleSaveAssessmentAttempt = useCallback(
    (
      examMode: AssessmentMode,
      targetId: string,
      title: string,
      evaluation: AssessmentEvaluation,
    ) => {
      setProgress((prev) =>
        applyAssessmentToProgress(prev, examMode, targetId, title, evaluation),
      );
    },
    [],
  );

  const handleSavePracticeAttempt = useCallback((evaluation: PracticeEvaluation) => {
    setProgress((prev) => {
      const prevMap = prev.practiceResults ?? {};
      const existing = prevMap[evaluation.practiceId];
      const nextEntry = {
        practiceId: evaluation.practiceId,
        date: new Date().toISOString(),
        correct: evaluation.correct,
        total: evaluation.total,
        percent: evaluation.percent,
        passed: evaluation.passed || Boolean(existing?.passed),
        attempts: (existing?.attempts ?? 0) + 1,
        bestPercent: Math.max(existing?.bestPercent ?? 0, evaluation.percent),
      };
      const reviewSet = new Set(prev.needsReviewLessons ?? []);
      if (!evaluation.passed) {
        reviewSet.add(evaluation.lessonId);
      } else {
        reviewSet.delete(evaluation.lessonId);
      }
      return {
        ...prev,
        practiceResults: {
          ...prevMap,
          [evaluation.practiceId]: nextEntry,
        },
        needsReviewLessons: Array.from(reviewSet),
      };
    });
  }, []);

  const clearPendingPractice = useCallback(() => setPendingPracticeId(null), []);

  const handleEvaluateLessonDraft = useCallback(
    (lessonItem: AcademyLesson) => {
      const text = progress.notes[lessonItem.id] ?? '';
      const checklistTotal = lessonItem.checklist?.length ?? 0;
      let checklistDone = 0;
      if (checklistTotal > 0) {
        for (let i = 0; i < checklistTotal; i++) {
          if (progress.checkedItems[`${lessonItem.id}:${i}`]) checklistDone += 1;
        }
      }
      const ev = evaluateLessonDraftLocally(text, {
        goalWords: lessonItem.exercise?.goalWords,
        checklistDone,
        checklistTotal,
        language: lang === 'ru' ? 'ru' : lang === 'en' ? 'en' : 'auto',
        prompt: lessonItem.exercise?.prompt,
        lessonTitle: lessonItem.title,
      });
      setDraftEvaluations((prev) => ({ ...prev, [lessonItem.id]: ev }));
    },
    [progress.notes, progress.checkedItems, lang],
  );

  const handleAiEvaluateLessonDraft = useCallback(
    async (lessonItem: AcademyLesson) => {
      let st = useStore.getState();
      if (st.aiConnection.status === 'idle') {
        try {
          await st.checkAiConnection({ autoConnectOllama: true, silent: true });
        } catch {
          // treat failed probe as disconnected
        }
        st = useStore.getState();
      }
      if (st.aiConnection.status !== 'connected') {
        setDraftBaseUrl(st.aiBaseUrl);
        setDraftApiKey(st.aiApiKey);
        setDraftModel(st.aiModel);
        setAiSetupNotice('');
        setAiPromptModalOpen(true);
        return;
      }
      const text = (progress.notes[lessonItem.id] ?? '').trim();
      if (!text) {
        setAiReviewErrors((prev) => ({ ...prev, [lessonItem.id]: t(lang, 'Сначала напишите черновик для проверки.') }));
        return;
      }
      setAiReviewBusy((prev) => ({ ...prev, [lessonItem.id]: true }));
      setAiReviewErrors((prev) => ({ ...prev, [lessonItem.id]: '' }));
      try {
        const cfg = buildConfig({
          aiBaseUrl: st.aiBaseUrl,
          aiApiKey: st.aiApiKey,
          aiModel: st.aiModel,
          aiTemperature: 0.35,
          aiMaxTokens: Math.min(st.aiMaxTokens || 1200, 1400),
          aiSystem:
            lang === 'ru'
              ? 'Ты опытный и строгий редактор и преподаватель писательского мастерства. Оценивай строго по смыслу: отвергай спам, повторы и текст не по теме. Отвечай структурированно на русском языке.'
              : 'You are a rigorous writing instructor and editor. Evaluate strictly by meaning, reject spam/repetitions/off-topic text, and answer concisely in the user language.',
        });
        const userMsg =
          lang === 'ru'
            ? `Урок: ${lessonItem.title}\nЗадание: ${lessonItem.exercise?.prompt ?? ''}\nЦелевой объём: ~${lessonItem.exercise?.goalWords ?? 100} слов.\n\nТекст ученика:\n"""\n${text}\n"""\n\nРазбери строго по пунктам:\n1. Оценка по смыслу (0–100%) и зачёт/незачёт.\n2. Насколько точно раскрыт каждый пункт задания.\n3. Сильные стороны.\n4. Конкретные ошибки и слабые места.\n5. Как улучшить текст.`
            : `Lesson: ${lessonItem.title}\nPrompt: ${lessonItem.exercise?.prompt ?? ''}\nTarget length: ~${lessonItem.exercise?.goalWords ?? 100} words.\n\nStudent draft:\n"""\n${text}\n"""\n\nGive a structured review:\n1. Semantic score (0-100%) and pass/fail.\n2. Prompt coverage for each point.\n3. Strengths.\n4. Weaknesses/errors.\n5. Concrete ways to improve.`;
        const reply = await aiChat(cfg, [{ role: 'user', content: userMsg }]);
        setAiDraftReviews((prev) => ({ ...prev, [lessonItem.id]: reply }));
      } catch (err) {
        setAiReviewErrors((prev) => ({ ...prev, [lessonItem.id]: friendlyAiError(err, lang) }));
      } finally {
        setAiReviewBusy((prev) => ({ ...prev, [lessonItem.id]: false }));
      }
    },
    [progress.notes, lang],
  );

  const handleLaunchModuleTest = useCallback(
    (moduleId: string, moduleTitle: string) => {
      const qs = buildModuleAssessment(
        compiledCourse,
        moduleId,
        localizedGlossary,
        localizedCuratedQuestions,
        lang,
      );
      if (qs.length === 0) return;
      setPendingExam({
        mode: 'module',
        targetId: moduleId,
        title: `${t(lang, 'Тест по разделу')}: ${moduleTitle}`,
        questions: qs,
      });
      setWorkspaceTab('tests');
    },
    [compiledCourse, localizedGlossary, localizedCuratedQuestions, lang],
  );

  const handleLaunchRemediationTest = useCallback(
    (lessonIds: string[]) => {
      const qs = buildRemediationAssessment(
        compiledCourse,
        lessonIds,
        localizedGlossary,
        localizedCuratedQuestions,
        lang,
      );
      if (qs.length === 0) return;
      setPendingExam({
        mode: 'remediation',
        targetId: 'remediation',
        title: t(lang, 'Работа над ошибками: контрольная пересдача'),
        questions: qs,
      });
      setWorkspaceTab('tests');
    },
    [compiledCourse, localizedGlossary, localizedCuratedQuestions, lang],
  );

  const handleLaunchTermsTest = useCallback(() => {
    const qs = buildTerminologyAssessment(compiledCourse, localizedGlossary, lang, String(Date.now()));
    if (qs.length === 0) return;
    setPendingExam({
      mode: 'terms',
      targetId: 'terms',
      title: t(lang, 'Экзамен по терминам и приёмам'),
      questions: qs,
    });
    setWorkspaceTab('tests');
  }, [compiledCourse, localizedGlossary, lang]);

  const handleExitAcademy = () => {
    if (onClose) {
      onClose();
    } else {
      setView('editor');
    }
  };

  const showInnerExitBtn = !onClose || isNativeMobilePlatform();
  const exitLabel = onClose ? t(lang, 'На главную') : t(lang, 'В редактор');
  const exitTooltip = onClose ? t(lang, 'Вернуться на главный экран') : t(lang, 'Вернуться в редактор');

  const selectLesson = (lessonId: string) => {
    setSelectedLessonId(lessonId);
    setProgress((p) => ({ ...p, lastLessonId: lessonId }));
    if (window.innerWidth < 900) {
      setSidebarOpen(false);
    }
  };

  const toggleCompleted = (lessonId: string) => {
    setProgress((p) => {
      const exists = p.completedLessons.includes(lessonId);
      const nextCompleted = exists
        ? p.completedLessons.filter((id) => id !== lessonId)
        : [...p.completedLessons, lessonId];
      if (!exists && flatLessons.length > 0) {
        const nextSet = new Set(nextCompleted);
        if (flatLessons.every((e) => nextSet.has(e.lesson.id))) {
          setTimeout(() => setShowCertificate(true), 120);
        }
      }
      return {
        ...p,
        completedLessons: nextCompleted,
      };
    });
  };

  const toggleBookmarked = (lessonId: string) => {
    setProgress((p) => {
      const exists = p.bookmarkedLessons.includes(lessonId);
      return {
        ...p,
        bookmarkedLessons: exists
          ? p.bookmarkedLessons.filter((id) => id !== lessonId)
          : [...p.bookmarkedLessons, lessonId],
      };
    });
  };

  const toggleChecklistItem = (key: string) => {
    setProgress((p) => ({
      ...p,
      checkedItems: {
        ...p.checkedItems,
        [key]: !p.checkedItems[key],
      },
    }));
  };

  const setQuizAnswer = (lessonId: string, optionIdx: number) => {
    setProgress((p) => ({
      ...p,
      quizAnswers: {
        ...p.quizAnswers,
        [lessonId]: optionIdx,
      },
    }));
  };

  const setLessonNote = (lessonId: string, text: string) => {
    setProgress((p) => ({
      ...p,
      notes: {
        ...p.notes,
        [lessonId]: text,
      },
    }));
  };

  // Wizard handlers
  const handleSelectRole = (role: AuthorRoleId) => {
    const rec = computeRecommendedModules(role, draftConfig.format, draftConfig.scope);
    setDraftConfig((c) => ({
      ...c,
      role,
      selectedCoreModules: c.scope === 'custom' ? c.selectedCoreModules : rec,
    }));
  };

  const handleSelectFormat = (format: WritingFormatId) => {
    const rec = computeRecommendedModules(draftConfig.role, format, draftConfig.scope);
    setDraftConfig((c) => ({
      ...c,
      format,
      selectedCoreModules: c.scope === 'custom' ? c.selectedCoreModules : rec,
    }));
  };

  const handleSelectScope = (scope: CourseScopeId) => {
    const rec = computeRecommendedModules(draftConfig.role, draftConfig.format, scope);
    const nextDepth: AcademyConfig['depth'] =
      scope === 'express'
        ? 'essential'
        : scope === 'full_massive'
          ? 'maximum'
          : scope === 'custom'
            ? draftConfig.depth
            : 'standard';

    setDraftConfig((c) => ({
      ...c,
      scope,
      depth: nextDepth,
      selectedCoreModules: rec,
      showChecklist: scope === 'express' ? false : true,
    }));
    setAdvancedOpen(scope === 'partial' || scope === 'custom');
  };

  const toggleDraftModule = (coreId: CoreModuleId) => {
    setDraftConfig((c) => {
      const exists = c.selectedCoreModules.includes(coreId);
      const nextModules = exists
        ? c.selectedCoreModules.filter((id) => id !== coreId)
        : [...c.selectedCoreModules, coreId];
      const nextScope: CourseScopeId =
        c.scope === 'partial' || c.scope === 'custom' ? c.scope : 'custom';
      return {
        ...c,
        scope: nextScope,
        selectedCoreModules: nextModules,
      };
    });
  };

  const handleLaunchCourse = () => {
    const nextCourse = compileCourse(draftConfig);
    setSavedConfig(draftConfig);
    setMode('course');
    const nextLesson = getNextUncompletedLesson(nextCourse, progress);
    if (nextLesson) {
      setSelectedLessonId(nextLesson.id);
      setProgress((p) => ({ ...p, lastLessonId: nextLesson.id }));
    }
  };

  const handleOpenWizard = (step: 1 | 2 | 3 = 1) => {
    if (savedConfig) {
      setDraftConfig(savedConfig);
      setAdvancedOpen(savedConfig.scope === 'partial' || savedConfig.scope === 'custom');
    }
    setWizardStep(step);
    setMode('wizard');
  };

  const handleCreatePracticeDoc = (lesson: AcademyLesson) => {
    if (!currentProject || !lesson.exercise) return;
    const draftNote = progress.notes[lesson.id]?.trim() || '';
    const contentLines = [
      `# ${t(lang, 'Практика')}: ${lesson.exercise.title}`,
      ``,
      `> ${t(lang, 'Урок')}: ${lesson.title}`,
      `> ${t(lang, 'Задание')}: ${lesson.exercise.prompt}`,
      lesson.exercise.goalWords ? `> ${t(lang, 'Ориентир объёма: ~{words} слов', { words: lesson.exercise.goalWords })}` : '',
      ``,
      `---`,
      ``,
      draftNote,
    ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''));

    const docId = `academy-practice-${Date.now().toString(36)}`;
    const newNode: Node = {
      id: docId,
      title: `${t(lang, 'Практика')}: ${lesson.exercise.title}`,
      kind: 'document',
      docType: 'prose',
      status: 'draft',
      label: 'blue',
      synopsis: lesson.exercise.prompt.slice(0, 180),
      notes: `${t(lang, 'Академия письма')} · ${lesson.title}`,
      content: contentLines.join('\n'),
      tags: [t(lang, 'академия'), t(lang, 'практика')],
      comments: [],
      snapshots: [],
      children: [],
      wordTarget: lesson.exercise.goalWords ?? 200,
      include: false,
      origin: 'academy',
    };
    addChild(null, newNode);
    selectNode(newNode);
    setCreatedDocNotice(true);
    setView('editor');
  };

  const handleCopyCheatsheet = async (items: string[]) => {
    try {
      await navigator.clipboard.writeText(items.map((x) => `• ${x}`).join('\n'));
      setCopiedCheat(true);
      setTimeout(() => setCopiedCheat(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleExportSyllabus = () => {
    const scopeName = localizedScopes.find((s) => s.id === compiledCourse.config.scope)?.title ?? compiledCourse.config.scope;
    const lines: string[] = [
      `# ${t(lang, 'Академия письма')} Ketharune — ${compiledCourse.format.title}`,
      '',
      `- **${t(lang, 'Роль автора')}:** ${compiledCourse.role.title}`,
      `- **${t(lang, 'Формат')}:** ${compiledCourse.format.title}`,
      `- **${t(lang, 'Объём программы')}:** ${scopeName} (${t(lang, '{modules} модулей, {lessons} уроков', { modules: compiledCourse.modules.length, lessons: compiledCourse.totalLessons })}, ~${formatDuration(compiledCourse.totalMinutes, lang)})`,
      `- **${t(lang, 'Прогресс')}:** ${stats.completedCount}/${stats.totalCount} (${stats.percent}%)`,
      '',
    ];
    for (const mod of compiledCourse.modules) {
      lines.push(`## ${mod.title} _(${mod.badge})_`, '');
      for (const l of mod.lessons) {
        const mark = completedSet.has(l.id) ? 'x' : ' ';
        lines.push(`- [${mark}] **${l.title}** _(${t(lang, '{m} мин', { m: l.minutes })} · ${t(lang, LEVEL_META[l.level].label)})_`);
        if (l.coreIdea) {
          lines.push(`  - *${t(lang, 'В чём главная идея')}:* ${l.coreIdea.idea}`);
        }
        if (l.cheatsheet && l.cheatsheet.length > 0) {
          lines.push(`  - *${t(lang, 'Шпаргалка')}:* ${l.cheatsheet.join(' · ')}`);
        }
      }
      lines.push('');
    }
    downloadTextFile(`ketharune-academy-${compiledCourse.format.id}.md`, lines.join('\n'), 'text/markdown;charset=utf-8');
  };

  const handleDownloadCertificateSvg = () => {
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const dateStr = new Date().toLocaleDateString(DATE_LOCALES[lang] ?? 'en-US', { day: 'numeric', month: 'long', year: 'numeric' });
    const scopeName = localizedScopes.find((s) => s.id === compiledCourse.config.scope)?.title ?? t(lang, 'Полный курс');
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="620" viewBox="0 0 960 620">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#18161a"/>
      <stop offset="100%" stop-color="#27202b"/>
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#f59e0b"/>
      <stop offset="50%" stop-color="#fcd34d"/>
      <stop offset="100%" stop-color="#d97706"/>
    </linearGradient>
  </defs>
  <rect width="960" height="620" rx="24" fill="url(#bg)"/>
  <rect x="24" y="24" width="912" height="572" rx="16" fill="none" stroke="url(#gold)" stroke-width="2.5"/>
  <rect x="36" y="36" width="888" height="548" rx="12" fill="none" stroke="url(#gold)" stroke-width="0.8" stroke-opacity="0.45"/>
  <text x="480" y="106" text-anchor="middle" fill="#fcd34d" font-family="Georgia, serif" font-size="16" letter-spacing="6">KETHARUNE WRITING ACADEMY</text>
  <text x="480" y="168" text-anchor="middle" fill="#ffffff" font-family="Georgia, serif" font-size="40" font-weight="bold">${esc(t(lang, 'СЕРТИФИКАТ О ЗАВЕРШЕНИИ'))}</text>
  <line x1="260" y1="196" x2="700" y2="196" stroke="url(#gold)" stroke-width="1.5"/>
  <text x="480" y="246" text-anchor="middle" fill="#d4d4d8" font-family="system-ui, sans-serif" font-size="18">${esc(t(lang, 'Подтверждает успешное прохождение авторского курса:'))}</text>
  <text x="480" y="302" text-anchor="middle" fill="#fcd34d" font-family="Georgia, serif" font-size="32" font-weight="bold">${esc(compiledCourse.format.title)}</text>
  <text x="480" y="346" text-anchor="middle" fill="#e4e4e7" font-family="system-ui, sans-serif" font-size="18">${esc(t(lang, 'Профиль автора: {role} · Программа: {scope}', { role: compiledCourse.role.title, scope: scopeName }))}</text>
  <text x="480" y="392" text-anchor="middle" fill="#a1a1aa" font-family="system-ui, sans-serif" font-size="16">${esc(t(lang, 'Пройдено модулей: {modules} · Уроков: {done}/{total} (100%) · Объём: ~{dur}', { modules: compiledCourse.modules.length, done: stats.totalCount, total: stats.totalCount, dur: formatDuration(compiledCourse.totalMinutes, lang) }))}</text>
  <text x="480" y="510" text-anchor="middle" fill="#d4d4d8" font-family="system-ui, sans-serif" font-size="15">${esc(t(lang, 'Дата выдачи: {date}', { date: dateStr }))}</text>
  <text x="480" y="546" text-anchor="middle" fill="#71717a" font-family="system-ui, sans-serif" font-size="12">${appConfig.fullTitle} · ${esc(t(lang, 'Персональная Академия письма'))}</text>
</svg>`;
    downloadTextFile(`ketharune-certificate-${compiledCourse.format.id}.svg`, svg, 'image/svg+xml;charset=utf-8');
  };

  // Escape closes AI modals
  useEffect(() => {
    if (!aiPromptModalOpen && !aiSetupModalOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (aiSetupModalOpen) setAiSetupModalOpen(false);
      else if (aiPromptModalOpen) setAiPromptModalOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [aiPromptModalOpen, aiSetupModalOpen]);

  // Alt+Left / Alt+Right lesson navigation inside course workspace
  useEffect(() => {
    if (mode !== 'course') return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key === 'ArrowLeft' && currentIdx > 0) {
        e.preventDefault();
        selectLesson(flatLessons[currentIdx - 1].lesson.id);
      } else if (e.key === 'ArrowRight' && currentIdx >= 0 && currentIdx < flatLessons.length - 1) {
        e.preventDefault();
        selectLesson(flatLessons[currentIdx + 1].lesson.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, currentIdx, flatLessons]);

  const filteredFormats = useMemo(() => {
    if (formatCat === 'all') return localizedFormats;
    return localizedFormats.filter((f) => f.category === formatCat);
  }, [formatCat, localizedFormats]);

  const filteredSyllabus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return compiledCourse.modules
      .map((mod, originalIndex) => {
        const lessons = mod.lessons.filter((l) => {
          if (syllabusFilter === 'todo' && completedSet.has(l.id)) return false;
          if (syllabusFilter === 'review' && !needsReviewSet.has(l.id)) return false;
          if (syllabusFilter === 'bookmarked' && !bookmarkedSet.has(l.id)) return false;
          if (!q) return true;
          return (
            l.title.toLowerCase().includes(q) ||
            l.summary.toLowerCase().includes(q) ||
            mod.title.toLowerCase().includes(q)
          );
        });
        return { ...mod, originalIndex, lessons };
      })
      .filter((mod) => mod.lessons.length > 0);
  }, [compiledCourse.modules, searchQuery, syllabusFilter, completedSet, bookmarkedSet, needsReviewSet]);

  const allCollapsed = useMemo(() => {
    const others = compiledCourse.modules.filter((m) => m.id !== currentEntry?.moduleId);
    const list = others.length > 0 ? others : compiledCourse.modules;
    return list.length > 0 && list.every((m) => Boolean(collapsedModules[m.id]));
  }, [compiledCourse.modules, collapsedModules, currentEntry?.moduleId]);

  const toggleAllModules = () => {
    if (allCollapsed) {
      setCollapsedModules({});
    } else {
      const next: Record<string, boolean> = {};
      const others = compiledCourse.modules.filter((m) => m.id !== currentEntry?.moduleId);
      const list = others.length > 0 ? others : compiledCourse.modules;
      for (const m of list) {
        next[m.id] = true;
      }
      setCollapsedModules(next);
    }
  };

  // WIZARD VIEW (3-step personalization & custom course builder)
  if (mode === 'wizard') {
    return (
      <div className="h-full w-full flex flex-col bg-paper dark:bg-dark-bg text-ink dark:text-dark-text overflow-hidden">
        {/* Wizard Top Bar — clear Back Arrow on the FAR LEFT, never an X */}
        <div className="shrink-0 border-b border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface px-4 md:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {showInnerExitBtn && (
              <>
                <button
                  onClick={handleExitAcademy}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg hover:border-accent dark:hover:border-dark-accent hover:text-accent dark:hover:text-dark-accent transition-colors shrink-0"
                  title={exitTooltip}
                  aria-label={exitTooltip}
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{exitLabel}</span>
                </button>
                <div className="w-px h-6 bg-border-light dark:bg-dark-border shrink-0" />
              </>
            )}

            <div className="w-8 h-8 rounded-xl bg-accent/15 text-accent dark:bg-dark-accent/15 dark:text-dark-accent flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm md:text-base font-semibold truncate">
                {t(lang, 'Академия письма')}
              </h1>
              <p className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary truncate" data-i18n-ignore>
                {t(lang, 'Соберите персональный курс за 3 шага ({modules} модулей · {lessons} уроков)', { modules: catalogTotals.totalModules, lessons: catalogTotals.totalLessons })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {savedConfig && (
              <button
                onClick={() => setMode('course')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-accent/12 text-accent dark:bg-dark-accent/15 dark:text-dark-accent hover:bg-accent/20 transition-colors shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{t(lang, 'Вернуться к курсу')}</span>
              </button>
            )}
            {Boolean(onClose) && (
              <button
                onClick={openSettings}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary dark:text-dark-text-secondary transition-colors shrink-0"
                title={t(lang, 'Настройки (Ctrl+,)')}
                aria-label={t(lang, 'Настройки')}
              >
                <Settings className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t(lang, 'Настройки')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Clean 3-step Stepper */}
        <div className="shrink-0 border-b border-border-light dark:border-dark-border bg-paper-surface/60 dark:bg-dark-surface/60 px-4 md:px-6 py-2.5 flex items-center justify-center gap-2 md:gap-4 overflow-x-auto">
          {[
            { num: 1 as const, label: '1. Кто вы' },
            { num: 2 as const, label: '2. Что вы пишете' },
            { num: 3 as const, label: '3. Объём и сборка курса' },
          ].map((s, idx) => {
            const active = wizardStep === s.num;
            const done = wizardStep > s.num;
            return (
              <div key={s.num} className="flex items-center gap-2 md:gap-4">
                <button
                  onClick={() => setWizardStep(s.num)}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg shadow-sm'
                      : done
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'text-ink-secondary dark:text-dark-text-secondary hover:bg-paper-elevated dark:hover:bg-dark-elevated'
                  }`}
                >
                  {done && <Check className="w-3.5 h-3.5" />}
                  <span>{t(lang, s.label)}</span>
                </button>
                {idx < 2 && <ChevronRight className="w-3.5 h-3.5 text-ink-tertiary shrink-0 hidden sm:block" />}
              </div>
            );
          })}
        </div>

        {/* Wizard Main Content */}
        <div className="flex-1 overflow-y-auto px-4 md:px-8 py-6" data-i18n-ignore>
          <div className="max-w-5xl mx-auto space-y-6">
            {/* STEP 1: AUTHOR ROLE */}
            {wizardStep === 1 && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-accent dark:text-dark-accent">
                    {t(lang, 'Шаг 1 из 3')}
                  </div>
                  <h2 className="text-xl font-bold">{t(lang, 'Кто вы сейчас как автор?')}</h2>
                  <p className="text-sm text-ink-secondary dark:text-dark-text-secondary">
                    {t(lang, 'Выберите самый близкий вариант — от этого зависят стартовые модули и персональные акценты внутри уроков. Изменить выбор можно в любой момент.')}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {localizedRoles.map((role) => {
                    const selected = draftConfig.role === role.id;
                    return (
                      <button
                        key={role.id}
                        onClick={() => handleSelectRole(role.id)}
                        className={`text-left p-4 rounded-xl border transition-all flex flex-col items-stretch justify-start gap-2 ${
                          selected
                            ? 'border-accent dark:border-dark-accent bg-accent/8 dark:bg-dark-accent/10 ring-1 ring-accent/30 dark:ring-dark-accent/30 shadow-sm'
                            : 'border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface hover:border-accent/50 dark:hover:border-dark-accent/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 w-full">
                          <span className="font-semibold text-sm leading-5">{role.title}</span>
                          {selected && (
                            <CheckCircle2 className="w-4 h-4 text-accent dark:text-dark-accent shrink-0 mt-0.5" />
                          )}
                        </div>
                        <p className="text-xs text-ink-secondary dark:text-dark-text-secondary leading-relaxed w-full">
                          {role.subtitle}
                        </p>
                        <p className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary mt-auto pt-2 w-full border-t border-border-light/60 dark:border-dark-border/60">
                          {role.emphasis}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 2: WRITING FORMAT */}
            {wizardStep === 2 && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-accent dark:text-dark-accent">
                    {t(lang, 'Шаг 2 из 3')}
                  </div>
                  <h2 className="text-xl font-bold">{t(lang, 'Что именно вы хотите написать?')}</h2>
                  <p className="text-sm text-ink-secondary dark:text-dark-text-secondary">
                    {t(lang, 'Для выбранного формата в начало программы автоматически добавится отдельный спецкурс с примерами, структурами и стандартами жанра.')}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {FORMAT_CATEGORIES.map((cat) => {
                    const active = formatCat === cat.id;
                    return (
                      <button
                        key={cat.id}
                        onClick={() => setFormatCat(cat.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                          active
                            ? 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg'
                            : 'bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
                        }`}
                      >
                        {t(lang, cat.label)}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredFormats.map((fmt) => {
                    const selected = draftConfig.format === fmt.id;
                    return (
                      <button
                        key={fmt.id}
                        onClick={() => handleSelectFormat(fmt.id)}
                        className={`text-left p-4 rounded-xl border transition-all flex flex-col items-stretch justify-start gap-2 ${
                          selected
                            ? 'border-accent dark:border-dark-accent bg-accent/8 dark:bg-dark-accent/10 ring-1 ring-accent/30 dark:ring-dark-accent/30 shadow-sm'
                            : 'border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface hover:border-accent/50 dark:hover:border-dark-accent/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 w-full">
                          <span className="font-semibold text-sm leading-5">{fmt.title}</span>
                          {selected && (
                            <CheckCircle2 className="w-4 h-4 text-accent dark:text-dark-accent shrink-0 mt-0.5" />
                          )}
                        </div>
                        <p className="text-xs text-ink-secondary dark:text-dark-text-secondary leading-relaxed w-full">
                          {fmt.subtitle}
                        </p>
                        <div className="mt-auto pt-2 w-full flex items-center justify-between text-[11px] text-ink-tertiary dark:text-dark-text-tertiary border-t border-border-light/60 dark:border-dark-border/60">
                          <span>{t(lang, 'Типичный объём: {volume}', { volume: fmt.typicalVolume })}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 3: SCOPE & PROGRESSIVE CUSTOMIZATION */}
            {wizardStep === 3 && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-accent dark:text-dark-accent">
                    {t(lang, 'Шаг 3 из 3')}
                  </div>
                  <h2 className="text-xl font-bold">{t(lang, 'Выберите объём курса')}</h2>
                  <p className="text-sm text-ink-secondary dark:text-dark-text-secondary">
                    {t(lang, 'Выберите готовый вариант — курс соберётся сам. Если хотите вручную отметить нужные модули и блоки урока, раскройте тонкую настройку ниже.')}
                  </p>
                </div>

                {/* Scope cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {localizedScopes.map((sc) => {
                    const selected = draftConfig.scope === sc.id;
                    return (
                      <button
                        key={sc.id}
                        onClick={() => handleSelectScope(sc.id)}
                        className={`text-left p-4 rounded-xl border transition-all flex flex-col items-stretch justify-start gap-1.5 ${
                          selected
                            ? 'border-accent dark:border-dark-accent bg-accent/8 dark:bg-dark-accent/10 ring-1 ring-accent/30 dark:ring-dark-accent/30 shadow-sm'
                            : 'border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface hover:border-accent/50 dark:hover:border-dark-accent/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 w-full">
                          <span className="font-semibold text-sm leading-5">{sc.title}</span>
                          <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-accent/15 text-accent dark:bg-dark-accent/15 dark:text-dark-accent shrink-0">
                            {sc.badge}
                          </span>
                        </div>
                        <p className="text-xs text-ink-secondary dark:text-dark-text-secondary leading-relaxed w-full">
                          {sc.subtitle}
                        </p>
                        <p className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary mt-auto pt-1.5 w-full">
                          {sc.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Collapsible Advanced Fine-Tuning */}
                <div className="rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface overflow-hidden">
                  <button
                    onClick={() => setAdvancedOpen((v) => !v)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-paper-elevated/60 dark:hover:bg-dark-elevated/60 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SlidersHorizontal className="w-4 h-4 text-accent dark:text-dark-accent shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold">
                          {t(lang, 'Тонкая настройка программы (по желанию)')}
                        </div>
                        <div className="text-xs text-ink-tertiary dark:text-dark-text-tertiary truncate">
                          {t(lang, 'Выбрано {modules} модулей · {lessons} уроков · глубина: {depth}', {
                            modules: draftPreviewCourse.modules.length,
                            lessons: draftPreviewCourse.totalLessons,
                            depth: draftConfig.depth === 'essential' ? t(lang, 'Базовая') : draftConfig.depth === 'maximum' ? t(lang, 'Максимальная') : t(lang, 'Стандартная'),
                          })}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-medium text-accent dark:text-dark-accent shrink-0">
                      <span>{advancedOpen ? t(lang, 'Свернуть') : t(lang, 'Настроить вручную')}</span>
                      {advancedOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </div>
                  </button>

                  {advancedOpen && (
                    <div className="p-4 pt-3 border-t border-border-light dark:border-dark-border space-y-4">
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* Depth */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-secondary dark:text-dark-text-secondary">
                              {t(lang, 'Глубина уроков')}
                            </h3>
                            {draftConfig.scope === 'full_massive' && (
                              <span className="text-[11px] text-accent dark:text-dark-accent font-medium">
                                {t(lang, 'Максимум включён автоматически')}
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            {(
                              [
                                { id: 'essential', title: 'База', desc: 'Главный каркас' },
                                { id: 'standard', title: 'Стандарт', desc: 'База + Основа' },
                                { id: 'maximum', title: 'Максимум', desc: 'Всё до мелочей' },
                              ] as const
                            ).map((d) => {
                              const active =
                                (draftConfig.scope === 'full_massive' ? 'maximum' : draftConfig.depth) === d.id;
                              return (
                                <button
                                  key={d.id}
                                  disabled={draftConfig.scope === 'full_massive'}
                                  onClick={() =>
                                    setDraftConfig((c) => ({
                                      ...c,
                                      depth: d.id,
                                      scope: c.scope === 'express' && d.id !== 'essential' ? 'custom' : c.scope,
                                    }))
                                  }
                                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                                    active
                                      ? 'border-accent dark:border-dark-accent bg-accent/10 dark:bg-dark-accent/10'
                                      : 'border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated'
                                  } disabled:opacity-75`}
                                >
                                  <div className="text-xs font-semibold">{t(lang, d.title)}</div>
                                  <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, d.desc)}</div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Interactive blocks */}
                        <div className="space-y-2">
                          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-secondary dark:text-dark-text-secondary">
                            {t(lang, 'Какие разделы показывать в уроке')}
                          </h3>
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            {(
                              [
                                ['showExamples', 'Примеры «До → После»'],
                                ['showMistakes', 'Разбор частых ошибок'],
                                ['showCheatsheet', 'Шпаргалки и формулы'],
                                ['showChecklist', 'Чек-листы проверки'],
                                ['showExercises', 'Практика и черновик'],
                                ['showQuiz', 'Тесты самопроверки'],
                              ] as const
                            ).map(([key, label]) => (
                              <label
                                key={key}
                                className="flex items-center gap-2 p-2 rounded-lg border border-border-light/70 dark:border-dark-border/70 cursor-pointer hover:bg-paper-elevated dark:hover:bg-dark-elevated"
                              >
                                <input
                                  type="checkbox"
                                  checked={draftConfig[key]}
                                  onChange={(e) =>
                                    setDraftConfig((c) => ({ ...c, [key]: e.target.checked }))
                                  }
                                  className="accent-accent"
                                />
                                <span>{t(lang, label)}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Module Picker */}
                      <div className="space-y-2.5 pt-2 border-t border-border-light/70 dark:border-dark-border/70">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-secondary dark:text-dark-text-secondary">
                              {t(lang, 'Модули курса ({count})', { count: draftPreviewCourse.modules.length })}
                            </h3>
                            <p className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
                              {t(lang, 'Спецкурс «{title}» включён автоматически. Отметьте нужные базовые модули:', { title: draftPreviewCourse.format.title })}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() =>
                                setDraftConfig((c) => ({
                                  ...c,
                                  scope: 'full_massive',
                                  depth: 'maximum',
                                  selectedCoreModules: [...ALL_CORE_MODULE_IDS],
                                }))
                              }
                              className="px-2.5 py-1 rounded-md text-xs font-medium bg-accent/10 text-accent dark:bg-dark-accent/15 dark:text-dark-accent hover:bg-accent/20"
                            >
                              {t(lang, 'Выбрать все')}
                            </button>
                            <button
                              onClick={() =>
                                setDraftConfig((c) => ({
                                  ...c,
                                  scope: 'custom',
                                  selectedCoreModules: computeRecommendedModules(c.role, c.format, 'standard'),
                                }))
                              }
                              className="px-2.5 py-1 rounded-md text-xs font-medium border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated"
                            >
                              {t(lang, 'Рекомендованные')}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {localizedCoreModules.map((mod) => {
                            if (!mod.coreId) return null;
                            const checked =
                              draftConfig.scope === 'full_massive' ||
                              draftConfig.selectedCoreModules.includes(mod.coreId);
                            return (
                              <label
                                key={mod.id}
                                className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                                  checked
                                    ? 'border-accent/40 dark:border-dark-accent/40 bg-accent/5 dark:bg-dark-accent/5'
                                    : 'border-border-light/70 dark:border-dark-border/70 opacity-65 hover:opacity-100'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleDraftModule(mod.coreId!)}
                                  className="mt-0.5 accent-accent"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-medium leading-snug">{mod.title}</div>
                                  <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
                                    {t(lang, '{count} уроков', { count: mod.lessons.length })} · {mod.badge}
                                  </div>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Wizard Sticky Footer with Live Course Preview */}
        <div className="shrink-0 border-t border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface px-4 md:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs" data-i18n-ignore>
            <span className="text-ink-tertiary dark:text-dark-text-tertiary font-medium">{t(lang, 'Ваш курс:')}</span>
            <span className="px-2.5 py-1 rounded-full bg-paper-elevated dark:bg-dark-elevated font-medium">
              {draftPreviewCourse.role.title}
            </span>
            <span className="text-ink-tertiary dark:text-dark-text-tertiary">·</span>
            <span className="px-2.5 py-1 rounded-full bg-paper-elevated dark:bg-dark-elevated font-medium">
              {draftPreviewCourse.format.title}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-accent/15 text-accent dark:bg-dark-accent/15 dark:text-dark-accent font-semibold">
              {t(lang, '{modules} модулей · {lessons} уроков', { modules: draftPreviewCourse.modules.length, lessons: draftPreviewCourse.totalLessons })} · ~
              {formatDuration(draftPreviewCourse.totalMinutes, lang)}
            </span>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {wizardStep > 1 && (
              <button
                onClick={() => setWizardStep((s) => (s === 3 ? 2 : 1))}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                {t(lang, 'Назад')}
              </button>
            )}

            {wizardStep < 3 ? (
              <button
                onClick={() => setWizardStep((s) => (s === 1 ? 2 : 3))}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90 transition-opacity"
              >
                <span>{t(lang, 'Далее')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={handleLaunchCourse}
                className="flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-semibold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90 transition-opacity shadow-sm"
              >
                <BookOpen className="w-4 h-4" />
                <span>{t(lang, 'Открыть курс обучения')}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // COURSE WORKSPACE VIEW (Clear, Guided Syllabus + Structured Lesson Reader)
  const lesson = currentEntry?.lesson ?? null;
  const isLessonDone = lesson ? completedSet.has(lesson.id) : false;
  const isLessonBookmarked = lesson ? bookmarkedSet.has(lesson.id) : false;
  const prevEntry = currentIdx > 0 ? flatLessons[currentIdx - 1] : null;
  const nextEntry = currentIdx >= 0 && currentIdx < flatLessons.length - 1 ? flatLessons[currentIdx + 1] : null;
  const roleSpecificTip =
    (lesson && lesson.roleNotes?.[compiledCourse.config.role]) ||
    (currentIdx === 0 ? compiledCourse.role.emphasis : undefined);

  const hasExamples = Boolean(
    lesson && compiledCourse.config.showExamples && lesson.examples && lesson.examples.length > 0,
  );
  const hasMistakes = Boolean(
    lesson && compiledCourse.config.showMistakes && lesson.mistakes && lesson.mistakes.length > 0,
  );
  const hasCheatsheet = Boolean(
    lesson && compiledCourse.config.showCheatsheet && lesson.cheatsheet && lesson.cheatsheet.length > 0,
  );
  const hasReference = hasMistakes || hasCheatsheet;
  const hasChecklist = Boolean(
    lesson && compiledCourse.config.showChecklist && lesson.checklist && lesson.checklist.length > 0,
  );
  const hasExercise = Boolean(lesson && compiledCourse.config.showExercises && lesson.exercise);
  const hasPractice = hasChecklist || hasExercise;
  const hasQuiz = Boolean(lesson && compiledCourse.config.showQuiz && lesson.quiz);

  const lessonTabs: Array<{ id: LessonTabId; num: number; label: string }> = [];
  if (lesson) {
    lessonTabs.push({ id: 'theory', num: 1, label: t(lang, 'Идея и теория') });
    if (hasExamples) lessonTabs.push({ id: 'examples', num: lessonTabs.length + 1, label: t(lang, 'Примеры') });
    if (hasReference) lessonTabs.push({ id: 'reference', num: lessonTabs.length + 1, label: t(lang, 'Ошибки и шпаргалка') });
    if (hasPractice) lessonTabs.push({ id: 'practice', num: lessonTabs.length + 1, label: t(lang, 'Практика') });
    if (hasQuiz) lessonTabs.push({ id: 'quiz', num: lessonTabs.length + 1, label: t(lang, 'Проверка') });
  }

  const effectiveTab: LessonTabId = lessonTabs.some((tb) => tb.id === activeTab) ? activeTab : 'theory';
  const effectiveTabIndex = lessonTabs.findIndex((tb) => tb.id === effectiveTab);
  const showBlock = (id: LessonTabId) => readingMode === 'scroll' || effectiveTab === id;

  const handleTabClick = (id: LessonTabId) => {
    setActiveTab(id);
    if (readingMode === 'scroll') {
      const target = sectionRefs.current[id];
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } else if (readerScrollRef.current) {
      readerScrollRef.current.scrollTop = 0;
    }
  };

  const scopeTitle = localizedScopes.find((s) => s.id === compiledCourse.config.scope)?.title ?? t(lang, 'Курс');

  return (
    <div className="h-full w-full flex flex-col bg-paper dark:bg-dark-bg text-ink dark:text-dark-text overflow-hidden">
      {/* Clean 2-Zone Top Course Header — Back Arrow on FAR LEFT, NO X button */}
      <div className="shrink-0 border-b border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface px-3 md:px-5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {showInnerExitBtn && (
            <>
              <button
                onClick={handleExitAcademy}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg hover:border-accent dark:hover:border-dark-accent hover:text-accent dark:hover:text-dark-accent transition-colors shrink-0"
                title={exitTooltip}
                aria-label={exitTooltip}
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{exitLabel}</span>
              </button>
              <div className="w-px h-5 bg-border-light dark:bg-dark-border shrink-0" />
            </>
          )}

          {/* Clear Syllabus Toggle (only in Lessons tab) */}
          {workspaceTab === 'lessons' && (
            <button
              onClick={() => setSidebarOpen((v) => !v)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors shrink-0 ${
                sidebarOpen
                  ? 'bg-accent/12 text-accent dark:bg-dark-accent/15 dark:text-dark-accent'
                  : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary dark:text-dark-text-secondary'
              }`}
              title={t(lang, 'Содержание курса')}
            >
              {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
              <span className="hidden lg:inline">{t(lang, 'Программа')}</span>
            </button>
          )}

          {/* Course Title + Clear Subtitle */}
          <div className="min-w-0 pl-1" data-i18n-ignore>
            <div className="flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-accent dark:text-dark-accent shrink-0 hidden sm:block" />
              <span className="font-semibold text-sm truncate">{compiledCourse.format.title}</span>
            </div>
            <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary truncate hidden md:block">
              {compiledCourse.role.title} · {t(lang, '{done} из {total} уроков', { done: stats.completedCount, total: stats.totalCount })} ({stats.percent}%)
            </div>
          </div>
        </div>

        {/* Center Workspace Mode Switcher: Lessons / Practice / Tests / Glossary */}
        <CrystalTabRail
          activeKey={workspaceTab}
          className="inline-flex items-center gap-0.5 p-1 rounded-full border border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg shrink-0"
        >
          <button
            data-cg-item="true"
            data-cg-active={workspaceTab === 'lessons' ? 'true' : undefined}
            onClick={() => setWorkspaceTab('lessons')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
              workspaceTab === 'lessons'
                ? 'text-accent dark:text-dark-accent font-semibold'
                : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{t(lang, 'Уроки')}</span>
          </button>
          <button
            data-cg-item="true"
            data-cg-active={workspaceTab === 'practice' ? 'true' : undefined}
            onClick={() => setWorkspaceTab('practice')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
              workspaceTab === 'practice'
                ? 'text-accent dark:text-dark-accent font-semibold'
                : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>{t(lang, 'Практикум')}</span>
            <span className="hidden sm:inline px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
              {practicesPassedCount}/{localizedPractices.length}
            </span>
          </button>
          <button
            data-cg-item="true"
            data-cg-active={workspaceTab === 'tests' ? 'true' : undefined}
            onClick={() => setWorkspaceTab('tests')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
              workspaceTab === 'tests'
                ? 'text-accent dark:text-dark-accent font-semibold'
                : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>{t(lang, 'Тесты')}</span>
            {needsReviewSet.size > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300">
                {needsReviewSet.size}
              </span>
            )}
          </button>
          <button
            data-cg-item="true"
            data-cg-active={workspaceTab === 'glossary' ? 'true' : undefined}
            onClick={() => setWorkspaceTab('glossary')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
              workspaceTab === 'glossary'
                ? 'text-accent dark:text-dark-accent font-semibold'
                : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
            }`}
          >
            <BookMarked className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t(lang, 'Справочник')}</span>
          </button>
        </CrystalTabRail>

        {/* Right Actions: Focused, Self-Explanatory */}
        <div className="flex items-center gap-2 shrink-0">
          {stats.percent === 100 ? (
            <button
              onClick={() => setShowCertificate(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 text-white hover:bg-amber-600 transition-colors shadow-sm"
              title={t(lang, 'Сертификат курса')}
            >
              <Award className="w-3.5 h-3.5" />
              <span>{t(lang, 'Сертификат')}</span>
            </button>
          ) : (
            <button
              onClick={() => {
                setWorkspaceTab('lessons');
                const next = getNextUncompletedLesson(compiledCourse, progress);
                if (next) selectLesson(next.id);
              }}
              className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90 transition-opacity"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{t(lang, 'Продолжить')}</span>
            </button>
          )}

          <button
            onClick={() => handleOpenWizard(3)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
            title={t(lang, 'Настроить курс')}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{t(lang, 'Настроить курс')}</span>
          </button>

          <button
            onClick={handleExportSyllabus}
            className="p-1.5 rounded-lg border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary dark:text-dark-text-secondary transition-colors"
            title={t(lang, 'Экспорт плана курса (.md)')}
            aria-label={t(lang, 'Экспорт плана курса (.md)')}
          >
            <Download className="w-4 h-4" />
          </button>

          {Boolean(onClose) && (
            <button
              onClick={openSettings}
              className="p-1.5 rounded-lg border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary dark:text-dark-text-secondary transition-colors"
              title={t(lang, 'Настройки (Ctrl+,)')}
              aria-label={t(lang, 'Настройки')}
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Split Area */}
      {workspaceTab === 'practice' ? (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <AcademyPracticePanel
            lang={lang}
            practices={localizedPractices}
            allCatalogModules={localizedAllCatalogModules}
            progress={progress}
            initialPracticeId={pendingPracticeId}
            onClearInitialPractice={clearPendingPractice}
            onSaveAttempt={handleSavePracticeAttempt}
            onOpenLesson={handleOpenLesson}
          />
        </div>
      ) : workspaceTab === 'tests' ? (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <AcademyTestsPanel
            lang={lang}
            course={compiledCourse}
            allCatalogModules={localizedAllCatalogModules}
            glossary={localizedGlossary}
            curatedQuestions={localizedCuratedQuestions}
            progress={progress}
            initialExam={pendingExam}
            onClearInitialExam={clearPendingExam}
            onSaveAttempt={handleSaveAssessmentAttempt}
            onOpenLesson={handleOpenLesson}
            onStartRemediationRoute={handleStartRemediationRoute}
          />
        </div>
      ) : workspaceTab === 'glossary' ? (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <AcademyGlossaryPanel
            lang={lang}
            glossary={localizedGlossary}
            onOpenLesson={handleOpenLesson}
            onStartTermsExam={handleLaunchTermsTest}
          />
        </div>
      ) : (
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Left Syllabus Sidebar («Программа курса») */}
        {sidebarOpen && (
          <aside className="w-80 max-w-[85vw] shrink-0 border-r border-border-light dark:border-dark-border bg-paper-surface/70 dark:bg-dark-surface/70 flex flex-col min-h-0 z-10">
            {/* Course Progress Summary Card */}
            <div className="p-3 border-b border-border-light dark:border-dark-border space-y-2.5">
              <div className="p-2.5 rounded-xl bg-paper dark:bg-dark-bg border border-border-light/80 dark:border-dark-border/80 space-y-1.5" data-i18n-ignore>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">{t(lang, 'Ваш прогресс')}</span>
                  <span className="font-bold text-accent dark:text-dark-accent tabular-nums">{stats.percent}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-paper-elevated dark:bg-dark-elevated overflow-hidden">
                  <div
                    className="h-full bg-accent dark:bg-dark-accent transition-all duration-300"
                    style={{ width: `${stats.percent}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
                  <span>{t(lang, '{done} из {total} уроков', { done: stats.completedCount, total: stats.totalCount })}</span>
                  <span>{stats.remainingMinutes > 0 ? t(lang, 'осталось ~{dur}', { dur: formatDuration(stats.remainingMinutes, lang) }) : t(lang, 'всё пройдено!')}</span>
                </div>
                <div className="text-[10px] text-ink-tertiary dark:text-dark-text-tertiary pt-1 border-t border-border-light/60 dark:border-dark-border/60 truncate">
                  {scopeTitle} · {t(lang, '{count} модулей', { count: compiledCourse.modules.length })}
                </div>
              </div>

              {/* Search */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-ink-tertiary dark:text-dark-text-tertiary absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t(lang, 'Поиск по урокам курса...')}
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border focus:outline-none focus:border-accent dark:focus:border-dark-accent"
                />
              </div>

              {/* Filter Tabs + Collapse All */}
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'all', label: 'Все' },
                    { id: 'todo', label: 'Осталось' },
                    ...(needsReviewSet.size > 0
                      ? ([{ id: 'review', label: 'Повторить' }] as const)
                      : ([] as const)),
                    { id: 'bookmarked', label: 'Избранное' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setSyllabusFilter(f.id)}
                    className={`flex-1 py-1 px-1 rounded-md text-[11px] font-medium transition-colors truncate ${
                      syllabusFilter === f.id
                        ? f.id === 'review'
                          ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                          : 'bg-accent/15 text-accent dark:bg-dark-accent/15 dark:text-dark-accent'
                        : f.id === 'review'
                          ? 'text-amber-700 dark:text-amber-300 hover:bg-amber-500/10'
                          : 'text-ink-secondary dark:text-dark-text-secondary hover:bg-paper-elevated dark:hover:bg-dark-elevated'
                    }`}
                  >
                    {t(lang, f.label)}
                    {f.id === 'review' ? ` (${needsReviewSet.size})` : ''}
                  </button>
                ))}
                <button
                  onClick={toggleAllModules}
                  title={allCollapsed ? t(lang, 'Раскрыть все модули') : t(lang, 'Свернуть остальные модули')}
                  className="px-1.5 py-1 rounded-md text-[11px] text-ink-tertiary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated shrink-0"
                >
                  <Layers className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Numbered Modules Accordion List */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-2" data-i18n-ignore>
              {filteredSyllabus.length === 0 ? (
                <div className="p-6 text-center text-xs text-ink-tertiary dark:text-dark-text-tertiary">
                  {t(lang, 'По текущему фильтру уроков не найдено.')}
                </div>
              ) : (
                filteredSyllabus.map((mod) => {
                  const collapsed = Boolean(collapsedModules[mod.id]);
                  const modDone = mod.lessons.filter((l) => completedSet.has(l.id)).length;
                  const modAllDone = modDone === mod.lessons.length && mod.lessons.length > 0;
                  const isFormatMod = Boolean(mod.formatId);

                  return (
                    <div
                      key={mod.id}
                      className={`rounded-xl border overflow-hidden ${
                        isFormatMod
                          ? 'border-accent/40 dark:border-dark-accent/40 bg-accent/5 dark:bg-dark-accent/6'
                          : 'border-border-light/80 dark:border-dark-border/80 bg-paper dark:bg-dark-bg/60'
                      }`}
                    >
                      <button
                        onClick={() =>
                          setCollapsedModules((m) => ({ ...m, [mod.id]: !m[mod.id] }))
                        }
                        className="w-full px-3 py-2.5 flex items-start gap-2 text-left hover:bg-paper-elevated/70 dark:hover:bg-dark-elevated/70 transition-colors"
                      >
                        {collapsed ? (
                          <ChevronRight className="w-3.5 h-3.5 mt-0.5 shrink-0 text-ink-tertiary dark:text-dark-text-tertiary" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 mt-0.5 shrink-0 text-ink-tertiary dark:text-dark-text-tertiary" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className={`text-[10px] font-bold uppercase tracking-wide ${
                              isFormatMod ? 'text-accent dark:text-dark-accent' : 'text-ink-tertiary dark:text-dark-text-tertiary'
                            }`}>
                              {isFormatMod ? `★ ${t(lang, 'Главный спецкурс')}` : t(lang, 'Раздел {num}', { num: mod.originalIndex + 1 })}
                            </span>
                            <span className={`text-[10px] font-semibold tabular-nums ${
                              modAllDone ? 'text-emerald-600 dark:text-emerald-400' : 'text-ink-tertiary dark:text-dark-text-tertiary'
                            }`}>
                              {modDone}/{mod.lessons.length}
                            </span>
                          </div>
                          <div className="text-xs font-semibold leading-snug">{mod.title}</div>
                        </div>
                      </button>

                      {!collapsed && (
                        <div className="border-t border-border-light/50 dark:border-dark-border/50 divide-y divide-border-light/40 dark:divide-dark-border/40">
                          {mod.lessons.map((l, lIdx) => {
                            const active = lesson?.id === l.id;
                            const done = completedSet.has(l.id);
                            const saved = bookmarkedSet.has(l.id);
                            const needsReview = needsReviewSet.has(l.id);
                            return (
                              <button
                                key={l.id}
                                onClick={() => selectLesson(l.id)}
                                className={`w-full px-3 py-2 text-left flex items-start gap-2 transition-colors border-l-2 ${
                                  active
                                    ? 'border-l-accent dark:border-l-dark-accent bg-accent/12 dark:bg-dark-accent/15 text-accent dark:text-dark-accent'
                                    : 'border-l-transparent hover:bg-paper-elevated/60 dark:hover:bg-dark-elevated/60'
                                }`}
                              >
                                {done ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <Circle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-ink-tertiary dark:text-dark-text-tertiary" />
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs leading-snug font-medium line-clamp-2">
                                    <span className="opacity-60 mr-1">{lIdx + 1}.</span>
                                    {l.title}
                                  </div>
                                  <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-ink-tertiary dark:text-dark-text-tertiary flex-wrap">
                                    <span>{t(lang, '{m} мин', { m: l.minutes })}</span>
                                    <span>·</span>
                                    <span>{t(lang, LEVEL_META[l.level].label)}</span>
                                    {needsReview && (
                                      <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300 font-semibold">
                                        {t(lang, 'Повторить')}
                                      </span>
                                    )}
                                    {saved && (
                                      <BookmarkCheck className="w-3 h-3 text-amber-500 ml-auto" />
                                    )}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                          {/* Quick Module Exam CTA */}
                          {(() => {
                            const best = bestModuleScores.get(mod.id);
                            return (
                              <button
                                onClick={() => handleLaunchModuleTest(mod.id, mod.title)}
                                className="w-full px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-semibold bg-paper-elevated/40 dark:bg-dark-elevated/40 hover:bg-accent/10 dark:hover:bg-dark-accent/10 text-ink-secondary dark:text-dark-text-secondary hover:text-accent dark:hover:text-dark-accent transition-colors"
                              >
                                <span className="flex items-center gap-1.5">
                                  <ClipboardList className="w-3.5 h-3.5" />
                                  <span>{t(lang, 'Тест по разделу')}</span>
                                </span>
                                {best ? (
                                  <span
                                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                                      best.passed
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    }`}
                                  >
                                    {best.percent}%
                                  </span>
                                ) : (
                                  <ArrowRight className="w-3 h-3 opacity-60" />
                                )}
                              </button>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Sidebar Footer */}
            <div className="p-2.5 border-t border-border-light dark:border-dark-border flex items-center justify-between text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
              <button
                onClick={() => handleOpenWizard(1)}
                className="hover:text-ink dark:hover:text-dark-text transition-colors"
              >
                {t(lang, 'Сменить роль / формат')}
              </button>
              <button
                onClick={async () => {
                  const ok = await showConfirm(
                    t(lang, 'Сбросить прогресс прохождения уроков и тесты?'),
                    t(lang, 'Сбросить прогресс'),
                    { danger: true, confirmLabel: t(lang, 'Сброс') },
                  );
                  if (ok) {
                    setProgress(createEmptyProgress());
                  }
                }}
                className="flex items-center gap-1 hover:text-red-500 transition-colors"
                title={t(lang, 'Сбросить прогресс')}
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t(lang, 'Сброс')}</span>
              </button>
            </div>
          </aside>
        )}

        {/* Right Interactive Lesson Reader */}
        <main
          ref={readerScrollRef}
          className="flex-1 overflow-y-auto px-4 md:px-10 py-6 md:py-8 min-w-0"
        >
          {!lesson || !currentEntry ? (
            <div className="max-w-2xl mx-auto text-center py-20 space-y-3">
              <p className="text-sm text-ink-secondary dark:text-dark-text-secondary">
                {t(lang, 'Выберите урок в программе слева или настройте состав курса.')}
              </p>
              <button
                onClick={() => handleOpenWizard(3)}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg"
              >
                {t(lang, 'Настроить курс')}
              </button>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-6 pb-12" data-i18n-ignore>
              {/* Guided Remediation Queue Banner (after failed test) */}
              {(progress.remediationQueue?.length ?? 0) > 0 && (() => {
                const queue = progress.remediationQueue!;
                const qPos = queue.indexOf(lesson.id);
                const nextInQueue =
                  qPos >= 0 && qPos < queue.length - 1
                    ? queue[qPos + 1]
                    : queue.find((id) => id !== lesson.id);
                return (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/[0.08] p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Target className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                          {qPos >= 0
                            ? t(lang, 'Повторение слабых тем: урок {num} из {total}', {
                                num: qPos + 1,
                                total: queue.length,
                              })
                            : t(lang, 'Маршрут повторения: {count} слабых уроков', {
                                count: queue.length,
                              })}
                        </div>
                        <p className="text-[11px] text-ink-secondary dark:text-dark-text-secondary">
                          {t(lang, 'Изучите усиленное разъяснение ниже и затем пересдайте тест по ошибкам.')}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {nextInQueue && (
                        <button
                          onClick={() => handleOpenLesson(nextInQueue, true)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 text-white hover:bg-amber-700 transition-colors flex items-center gap-1"
                        >
                          <span>{t(lang, 'Следующий слабый урок')}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => handleLaunchRemediationTest(queue)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-amber-500/40 bg-paper/80 dark:bg-dark-bg/70 hover:bg-paper dark:hover:bg-dark-bg text-amber-900 dark:text-amber-200 transition-colors"
                      >
                        {t(lang, 'Пересдать тест')}
                      </button>
                      <button
                        onClick={() => setProgress((p) => ({ ...p, remediationQueue: [] }))}
                        className="p-1 rounded-lg text-ink-tertiary hover:text-ink dark:hover:text-dark-text hover:bg-paper/60 dark:hover:bg-dark-bg/60"
                        title={t(lang, 'Закрыть')}
                        aria-label={t(lang, 'Закрыть')}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Lesson Header + Clear Location Breadcrumb */}
              <div className="space-y-3 pb-4 border-b border-border-light dark:border-dark-border">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`px-2.5 py-0.5 rounded-full font-medium ${
                    currentEntry.isFormatModule
                      ? 'bg-accent/15 text-accent dark:bg-dark-accent/15 dark:text-dark-accent'
                      : 'bg-paper-elevated dark:bg-dark-elevated text-ink-secondary dark:text-dark-text-secondary'
                  }`}>
                    {currentEntry.isFormatModule
                      ? `★ ${currentEntry.moduleTitle}`
                      : `${t(lang, 'Раздел {num} из {total}', { num: currentEntry.moduleIndex + 1, total: compiledCourse.modules.length })} · ${currentEntry.moduleTitle}`}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${LEVEL_META[lesson.level].cls}`}>
                    {t(lang, LEVEL_META[lesson.level].label)}
                  </span>
                  <span className="flex items-center gap-1 text-ink-tertiary dark:text-dark-text-tertiary">
                    <Clock className="w-3.5 h-3.5" />
                    ~{t(lang, '{m} мин', { m: lesson.minutes })}
                  </span>
                  <span className="text-ink-tertiary dark:text-dark-text-tertiary ml-auto font-medium tabular-nums">
                    {t(lang, 'Урок {num} из {total}', { num: currentIdx + 1, total: flatLessons.length })}
                  </span>
                </div>

                <h2 className="text-2xl md:text-3xl font-bold leading-tight tracking-tight">
                  {lesson.title}
                </h2>
                <p className="text-[15px] text-ink-secondary dark:text-dark-text-secondary leading-relaxed">
                  {lesson.summary}
                </p>

                {/* Primary Lesson Actions + Reading Mode Switch */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => toggleCompleted(lesson.id)}
                      className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        isLessonDone
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isLessonDone ? t(lang, 'Урок пройден') : t(lang, 'Отметить пройденным')}</span>
                    </button>

                    <button
                      onClick={() => toggleBookmarked(lesson.id)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        isLessonBookmarked
                          ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          : 'border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated'
                      }`}
                    >
                      {isLessonBookmarked ? (
                        <BookmarkCheck className="w-4 h-4" />
                      ) : (
                        <Bookmark className="w-4 h-4" />
                      )}
                      <span>{isLessonBookmarked ? t(lang, 'В избранном') : t(lang, 'В избранное')}</span>
                    </button>

                    {lesson.deepExplanation && (
                      <button
                        onClick={() => setDeepDiveOpen((v) => !v)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          deepDiveOpen
                            ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-800 dark:text-indigo-200'
                            : 'border-indigo-500/30 bg-indigo-500/[0.06] text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/12'
                        }`}
                      >
                        <Lightbulb className="w-3.5 h-3.5" />
                        <span>{deepDiveOpen ? t(lang, 'Скрыть разъяснение') : t(lang, 'Разъяснить сильнее')}</span>
                      </button>
                    )}
                  </div>

                  {/* Reading View Toggle: All at once vs Step-by-step */}
                  {lessonTabs.length > 1 && (
                    <div className="inline-flex items-center p-0.5 rounded-lg border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface text-[11px]">
                      <button
                        onClick={() => setReadingMode('scroll')}
                        className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                          readingMode === 'scroll'
                            ? 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg'
                            : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
                        }`}
                      >
                        {t(lang, 'Всё на странице')}
                      </button>
                      <button
                        onClick={() => setReadingMode('steps')}
                        className={`px-2.5 py-1 rounded-md font-medium transition-colors flex items-center gap-1 ${
                          readingMode === 'steps'
                            ? 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg'
                            : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
                        }`}
                      >
                        <ListChecks className="w-3 h-3" />
                        <span>{t(lang, 'По шагам')}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Clear Lesson Structure Navigation Bar (Shows what's inside this lesson!) */}
                {lessonTabs.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-2">
                    <span className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary mr-1">
                      {t(lang, 'В этом уроке:')}
                    </span>
                    {lessonTabs.map((tb) => {
                      const active = readingMode === 'steps' && effectiveTab === tb.id;
                      return (
                        <button
                          key={tb.id}
                          onClick={() => handleTabClick(tb.id)}
                          className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors border ${
                            active
                              ? 'border-accent bg-accent/15 text-accent dark:border-dark-accent dark:bg-dark-accent/15 dark:text-dark-accent'
                              : 'border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface text-ink-secondary dark:text-dark-text-secondary hover:border-accent/50 hover:text-ink dark:hover:text-dark-text'
                          }`}
                        >
                          <span className="opacity-65 mr-1">{tb.num}.</span>
                          {tb.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* BLOCK 1: CORE IDEA («В чём идея: почему именно так, а не иначе») + THEORY */}
              {showBlock('theory') && (
                <div
                  ref={(el) => { sectionRefs.current.theory = el; }}
                  className="space-y-6 scroll-mt-4"
                >
                  {/* Prominent Core Idea & Rationale Card */}
                  {lesson.coreIdea && (
                    <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.05] dark:bg-emerald-500/[0.07] p-4 md:p-5 space-y-3.5">
                      <div className="flex items-start gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0 mt-0.5">
                          <Compass className="w-4 h-4" />
                        </div>
                        <div className="space-y-1">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                            {t(lang, 'В чём главная идея')}
                          </div>
                          <p className="text-[15px] font-semibold leading-snug text-ink dark:text-dark-text">
                            {lesson.coreIdea.idea}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        <div className="p-3.5 rounded-xl bg-paper/90 dark:bg-dark-bg/70 border border-emerald-500/25 space-y-1.5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                            <CheckCheck className="w-3.5 h-3.5 shrink-0" />
                            <span>{t(lang, 'Почему стоит делать именно так')}</span>
                          </div>
                          <p className="text-xs md:text-[13px] leading-relaxed text-ink-secondary dark:text-dark-text-secondary">
                            {lesson.coreIdea.whyThisWay}
                          </p>
                        </div>

                        <div className="p-3.5 rounded-xl bg-paper/90 dark:bg-dark-bg/70 border border-red-500/20 space-y-1.5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-red-700 dark:text-red-300">
                            <XCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{t(lang, 'Почему не стоит делать по-другому')}</span>
                          </div>
                          <p className="text-xs md:text-[13px] leading-relaxed text-ink-secondary dark:text-dark-text-secondary">
                            {lesson.coreIdea.whyNotOther}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Deep Explanation («Объяснить проще и глубже») */}
                  {lesson.deepExplanation && (
                    <div className="rounded-2xl border border-indigo-500/35 bg-indigo-500/[0.05] dark:bg-indigo-500/[0.08] overflow-hidden">
                      <button
                        onClick={() => setDeepDiveOpen((v) => !v)}
                        className="w-full px-4 md:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-indigo-500/[0.06] transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
                            <Lightbulb className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-indigo-800 dark:text-indigo-200 flex items-center gap-2">
                              <span>{t(lang, 'Усиленное разъяснение темы')}</span>
                              {needsReviewSet.has(lesson.id) && (
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-500/20 text-amber-800 dark:text-amber-300 font-semibold">
                                  {t(lang, 'Рекомендуем разобрать')}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-ink-secondary dark:text-dark-text-secondary truncate">
                              {t(lang, 'Простая аналогия, пошаговый алгоритм, самопроверка и 2-минутная тренировка')}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300 shrink-0">
                          <span>{deepDiveOpen ? t(lang, 'Свернуть') : t(lang, 'Разъяснить сильнее')}</span>
                          {deepDiveOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </div>
                      </button>

                      {deepDiveOpen && (
                        <div className="px-4 md:px-5 pb-5 pt-2 border-t border-indigo-500/20 space-y-4">
                          <div className="p-3.5 rounded-xl bg-paper/90 dark:bg-dark-bg/70 border border-indigo-500/20 space-y-1">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                              {t(lang, 'Простая аналогия')}
                            </div>
                            <p className="text-sm leading-relaxed">
                              {lesson.deepExplanation.simpleAnalogy}
                            </p>
                          </div>

                          <div className="space-y-2">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                              {t(lang, 'Пошаговый алгоритм на практике')}
                            </div>
                            <ol className="space-y-1.5">
                              {lesson.deepExplanation.stepByStep.map((step, sIdx) => (
                                <li
                                  key={sIdx}
                                  className="flex items-start gap-2.5 text-sm leading-relaxed p-2.5 rounded-xl bg-paper/85 dark:bg-dark-bg/60 border border-border-light/60 dark:border-dark-border/60"
                                >
                                  <span className="w-5 h-5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                                    {sIdx + 1}
                                  </span>
                                  <span>{step}</span>
                                </li>
                              ))}
                            </ol>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div className="p-3.5 rounded-xl bg-paper/90 dark:bg-dark-bg/70 border border-emerald-500/25 space-y-1">
                              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                                {t(lang, 'Как проверить себя за 10 секунд')}
                              </div>
                              <p className="text-xs md:text-[13px] leading-relaxed text-ink-secondary dark:text-dark-text-secondary">
                                {lesson.deepExplanation.selfDiagnostic}
                              </p>
                            </div>
                            <div className="p-3.5 rounded-xl bg-paper/90 dark:bg-dark-bg/70 border border-amber-500/25 space-y-1">
                              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                                {t(lang, 'Мини-тренировка (2 минуты)')}
                              </div>
                              <p className="text-xs md:text-[13px] leading-relaxed text-ink-secondary dark:text-dark-text-secondary">
                                {lesson.deepExplanation.quickDrill}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Role-specific focus banner */}
                  {roleSpecificTip && (
                    <div className="p-4 rounded-xl border border-accent/30 dark:border-dark-accent/30 bg-accent/6 dark:bg-dark-accent/8 flex items-start gap-3">
                      <Target className="w-4 h-4 text-accent dark:text-dark-accent shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-accent dark:text-dark-accent">
                          {t(lang, 'Подсказка для вашей роли ({role})', { role: compiledCourse.role.title })}
                        </div>
                        <p className="text-sm leading-relaxed">{roleSpecificTip}</p>
                      </div>
                    </div>
                  )}

                  {/* Theory Sections */}
                  <div className="space-y-6">
                    {lesson.sections.map((sec, idx) => (
                      <section key={idx} className="space-y-3">
                        <h3 className="text-lg font-bold tracking-tight">{sec.heading}</h3>
                        {sec.body.map((paragraph, pIdx) => (
                          <p key={pIdx} className="text-[15px] leading-7 text-ink dark:text-dark-text/95">
                            {paragraph}
                          </p>
                        ))}
                        {sec.bullets && sec.bullets.length > 0 && (
                          <ul className="space-y-2 pl-1">
                            {sec.bullets.map((b, bIdx) => (
                              <li
                                key={bIdx}
                                className="flex items-start gap-2.5 text-[14.5px] leading-relaxed p-3 rounded-xl bg-paper-surface dark:bg-dark-surface border border-border-light/60 dark:border-dark-border/60"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-accent dark:bg-dark-accent shrink-0 mt-2" />
                                <span>{b}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>
                    ))}
                  </div>
                </div>
              )}

              {/* BLOCK 2: BEFORE → AFTER EXAMPLES */}
              {hasExamples && showBlock('examples') && (
                <div
                  ref={(el) => { sectionRefs.current.examples = el; }}
                  className="space-y-3 scroll-mt-4"
                >
                  <div>
                    <h3 className="text-base font-bold flex items-center gap-2">
                      <Lightbulb className="w-4 h-4 text-amber-500" />
                      <span>{t(lang, 'Разбор на примерах: До → После')}</span>
                    </h3>
                    <p className="text-xs text-ink-tertiary dark:text-dark-text-tertiary mt-0.5">
                      {t(lang, 'Посмотрите разницу между привычным и сильным вариантом и почему второй работает лучше.')}
                    </p>
                  </div>
                  <div className="space-y-4">
                    {lesson.examples!.map((ex, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface overflow-hidden"
                      >
                        <div className="px-4 py-2 text-xs font-semibold bg-paper-elevated/70 dark:bg-dark-elevated/70 border-b border-border-light dark:border-dark-border">
                          {ex.label}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border-light dark:divide-dark-border">
                          <div className="p-4 bg-red-500/[0.04] space-y-1.5">
                            <div className="text-[11px] font-bold uppercase tracking-wide text-red-600 dark:text-red-400">
                              {t(lang, 'До (слабо)')}
                            </div>
                            <p className="text-sm leading-relaxed whitespace-pre-line">{ex.before}</p>
                          </div>
                          <div className="p-4 bg-emerald-500/[0.05] space-y-1.5">
                            <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                              {t(lang, 'После (сильно)')}
                            </div>
                            <p className="text-sm leading-relaxed whitespace-pre-line">{ex.after}</p>
                          </div>
                        </div>
                        <div className="px-4 py-2.5 text-xs text-ink-secondary dark:text-dark-text-secondary bg-paper-elevated/40 dark:bg-dark-elevated/40 border-t border-border-light dark:border-dark-border">
                          <span className="font-semibold text-ink dark:text-dark-text">{t(lang, 'Почему это работает:')} </span>
                          {ex.why}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* BLOCK 3: COMMON MISTAKES + CHEATSHEET */}
              {hasReference && showBlock('reference') && (
                <div
                  ref={(el) => { sectionRefs.current.reference = el; }}
                  className="space-y-4 scroll-mt-4"
                >
                  {hasMistakes && (
                    <div className="p-4 md:p-5 rounded-xl border border-red-500/25 bg-red-500/[0.04] space-y-2.5">
                      <h3 className="text-sm font-bold text-red-700 dark:text-red-300 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4" />
                        <span>{t(lang, 'Типичные ошибки, которых стоит избегать')}</span>
                      </h3>
                      <ul className="space-y-1.5 text-sm leading-relaxed">
                        {lesson.mistakes!.map((m, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="text-red-500 font-bold">×</span>
                            <span>{m}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {hasCheatsheet && (
                    <div className="p-4 md:p-5 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-amber-800 dark:text-amber-300 flex items-center gap-2">
                          <Bookmark className="w-4 h-4" />
                          <span>{t(lang, 'Шпаргалка урока (главное за 10 секунд)')}</span>
                        </h3>
                        <button
                          onClick={() => handleCopyCheatsheet(lesson.cheatsheet!)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-paper/80 dark:bg-dark-bg/60 border border-amber-500/30 hover:bg-paper dark:hover:bg-dark-bg transition-colors"
                        >
                          {copiedCheat ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedCheat ? t(lang, 'Скопировано') : t(lang, 'Копировать')}</span>
                        </button>
                      </div>
                      <ul className="space-y-1.5 text-sm leading-relaxed">
                        {lesson.cheatsheet!.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="text-amber-600 dark:text-amber-400 font-bold">→</span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* BLOCK 4: CHECKLIST + PRACTICAL EXERCISE */}
              {hasPractice && showBlock('practice') && (
                <div
                  ref={(el) => { sectionRefs.current.practice = el; }}
                  className="space-y-4 scroll-mt-4"
                >
                  {hasChecklist && (
                    <div className="p-4 md:p-5 rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface space-y-3">
                      <div>
                        <h3 className="text-sm font-bold flex items-center gap-2">
                          <ClipboardCheck className="w-4 h-4 text-accent dark:text-dark-accent" />
                          <span>{t(lang, 'Чек-лист проверки вашего текста')}</span>
                        </h3>
                        <p className="text-xs text-ink-tertiary dark:text-dark-text-tertiary mt-0.5">
                          {t(lang, 'Отмечайте пункты, когда проверяете собственный черновик.')}
                        </p>
                      </div>
                      <div className="space-y-2">
                        {lesson.checklist!.map((item, idx) => {
                          const key = `${lesson.id}:chk:${idx}`;
                          const checked = Boolean(progress.checkedItems[key]);
                          return (
                            <label
                              key={key}
                              className="flex items-start gap-2.5 text-sm cursor-pointer select-none"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleChecklistItem(key)}
                                className="mt-1 accent-accent"
                              />
                              <span className={checked ? 'line-through text-ink-tertiary dark:text-dark-text-tertiary' : ''}>
                                {item}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {hasExercise && (
                    <div className="p-4 md:p-5 rounded-xl border border-accent/35 dark:border-dark-accent/35 bg-paper-surface dark:bg-dark-surface space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold flex items-center gap-2">
                          <PenTool className="w-4 h-4 text-accent dark:text-dark-accent" />
                          <span>{t(lang, 'Практика')}: {lesson.exercise!.title}</span>
                        </h3>
                        {lesson.exercise!.goalWords && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-accent/12 text-accent dark:bg-dark-accent/15 dark:text-dark-accent font-medium">
                            {t(lang, 'Цель: ~{words} слов', { words: lesson.exercise!.goalWords })}
                          </span>
                        )}
                      </div>

                      <p className="text-sm leading-relaxed text-ink-secondary dark:text-dark-text-secondary">
                        {lesson.exercise!.prompt}
                      </p>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
                          <span>{t(lang, 'Черновик для выполнения (сохраняется автоматически)')}</span>
                          <span>
                            {t(lang, 'Слов')}: <strong>{countWords(progress.notes[lesson.id] ?? '')}</strong>
                            {lesson.exercise!.goalWords ? ` / ${lesson.exercise!.goalWords}` : ''}
                          </span>
                        </div>
                        <textarea
                          value={progress.notes[lesson.id] ?? ''}
                          onChange={(e) => setLessonNote(lesson.id, e.target.value)}
                          onKeyDown={(e) => {
                            handleTextareaProShortcut(e, progress.notes[lesson.id] ?? '', (nextVal) =>
                              setLessonNote(lesson.id, nextVal),
                            );
                          }}
                          rows={5}
                          placeholder={t(lang, 'Выполните упражнение прямо здесь или перенесите его в документ вашего проекта...')}
                          className="w-full p-3 rounded-lg text-sm leading-relaxed bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border focus:outline-none focus:border-accent dark:focus:border-dark-accent resize-y"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleEvaluateLessonDraft(lesson)}
                          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                        >
                          <ClipboardCheck className="w-4 h-4" />
                          <span>{t(lang, 'Подвести итоги')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleAiEvaluateLessonDraft(lesson)}
                          disabled={Boolean(aiReviewBusy[lesson.id])}
                          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-violet-500/45 bg-violet-500/12 text-violet-700 dark:text-violet-300 hover:bg-violet-500/20 disabled:opacity-50 transition-colors"
                        >
                          {aiReviewBusy[lesson.id] ? <Loader2 className="w-4 h-4 animate-spin" /> : <Brain className="w-4 h-4" />}
                          <span>{t(lang, 'Проверить нейросетью')}</span>
                        </button>
                        {(() => {
                          const linkedPractice = localizedPractices.find((p) => p.lessonId === lesson.id);
                          if (!linkedPractice) return null;
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                setPendingPracticeId(linkedPractice.id);
                                setWorkspaceTab('practice');
                              }}
                              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-accent/40 dark:border-dark-accent/40 text-accent dark:text-dark-accent hover:bg-accent/10 dark:hover:bg-dark-accent/15 transition-colors"
                            >
                              <FlaskConical className="w-4 h-4" />
                              <span>{t(lang, 'Интерактивный тренажёр по уроку')}</span>
                            </button>
                          );
                        })()}
                        {currentProject ? (
                          <button
                            onClick={() => handleCreatePracticeDoc(lesson)}
                            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90 transition-opacity"
                          >
                            <FilePlus2 className="w-4 h-4" />
                            <span>{t(lang, 'Создать документ-практику в проекте')}</span>
                          </button>
                        ) : (
                          <span className="text-xs text-ink-tertiary dark:text-dark-text-tertiary">
                            {t(lang, 'Откройте любой проект, чтобы переносить упражнения в Дерево документов одним кликом.')}
                          </span>
                        )}
                        {createdDocNotice && (
                          <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                            {t(lang, 'Документ создан и открыт в Редакторе!')}
                          </span>
                        )}
                      </div>

                      {(() => {
                        const draftEv = draftEvaluations[lesson.id];
                        if (!draftEv) return null;
                        return (
                          <div
                            className={`p-3.5 rounded-xl border space-y-2.5 text-xs ${
                              draftEv.overallPassed
                                ? 'border-emerald-500/45 bg-emerald-500/10'
                                : 'border-amber-500/45 bg-amber-500/10'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="font-bold text-ink dark:text-dark-text flex items-center gap-1.5">
                                {draftEv.overallPassed ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                                )}
                                <span>
                                  {draftEv.isSpamOrRepetitive
                                    ? t(lang, 'Обнаружены бессмысленные повторы — практика не зачтена')
                                    : draftEv.overallPassed
                                      ? t(lang, 'Черновик прошёл локальную проверку!')
                                      : t(lang, 'Локальная проверка нашла зоны для улучшения')}
                                </span>
                              </div>
                              <span className="font-semibold tabular-nums">
                                {t(lang, 'Критериев')}: {draftEv.criteriaPassed}/{draftEv.criteriaTotal} ({draftEv.scorePercent}%)
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {draftEv.criteria.map((cr) => (
                                <div
                                  key={cr.id}
                                  className={`p-2 rounded-lg border flex items-start gap-2 ${
                                    cr.passed
                                      ? 'bg-paper/80 dark:bg-dark-bg/80 border-emerald-500/35'
                                      : 'bg-paper/80 dark:bg-dark-bg/80 border-rose-500/35'
                                  }`}
                                >
                                  {cr.passed ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                                  ) : (
                                    <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                                  )}
                                  <div className="min-w-0">
                                    <div className="font-semibold text-[11px] text-ink dark:text-dark-text">{t(lang, cr.label)}</div>
                                    <div className="text-[10.5px] text-ink-secondary dark:text-dark-text-secondary leading-snug">{cr.detail}</div>
                                  </div>
                                </div>
                              ))}
                            </div>

                            <div className="text-[11px] text-ink-secondary dark:text-dark-text-secondary">
                              {t(lang, draftEv.rhythmNote)}
                            </div>

                            {draftEv.issues.length > 0 && (
                              <ul className="space-y-1 pt-1 border-t border-border-light/60 dark:border-dark-border/60">
                                {draftEv.issues.slice(0, 6).map((iss, idx) => (
                                  <li key={idx} className="text-[11px] text-ink-secondary dark:text-dark-text-secondary">
                                    <span className="font-semibold text-rose-700 dark:text-rose-300">«{iss.word}»</span> — {iss.shortMessage || iss.message}
                                    {iss.replacements.length > 0 && (
                                      <span className="text-emerald-700 dark:text-emerald-300"> ({iss.replacements.slice(0, 3).join(', ')})</span>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        );
                      })()}

                      {aiReviewErrors[lesson.id] && (
                        <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300">
                          {aiReviewErrors[lesson.id]}
                        </div>
                      )}

                      {aiDraftReviews[lesson.id] && (
                        <div className="p-4 rounded-xl border border-violet-500/40 bg-violet-500/10 space-y-2 text-xs leading-relaxed">
                          <div className="font-bold text-violet-800 dark:text-violet-200 flex items-center gap-1.5">
                            <Brain className="w-4 h-4" />
                            <span>{t(lang, 'Разбор от нейросети')}</span>
                          </div>
                          <div className="whitespace-pre-wrap text-ink dark:text-dark-text">
                            {aiDraftReviews[lesson.id]}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* BLOCK 5: INTERACTIVE QUIZ */}
              {hasQuiz && showBlock('quiz') && (
                <div
                  ref={(el) => { sectionRefs.current.quiz = el; }}
                  className="p-4 md:p-5 rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface space-y-3 scroll-mt-4"
                >
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <HelpCircle className="w-4 h-4 text-accent dark:text-dark-accent" />
                      <span>{t(lang, 'Мини-проверка понимания')}</span>
                    </h3>
                    <p className="text-xs text-ink-tertiary dark:text-dark-text-tertiary mt-0.5">
                      {t(lang, 'Один быстрый вопрос, чтобы убедиться, что главная идея урока отложилась.')}
                    </p>
                  </div>
                  <p className="text-sm font-medium">{lesson.quiz!.question}</p>
                  <div className="space-y-2">
                    {lesson.quiz!.options.map((opt, idx) => {
                      const picked = progress.quizAnswers[lesson.id];
                      const answered = picked !== undefined;
                      const isCorrect = idx === lesson.quiz!.correctIndex;
                      const isPicked = picked === idx;

                      let cls =
                        'border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated';
                      if (answered) {
                        if (isCorrect) {
                          cls =
                            'border-emerald-500/60 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200';
                        } else if (isPicked) {
                          cls = 'border-red-500/60 bg-red-500/12 text-red-800 dark:text-red-200';
                        } else {
                          cls = 'border-border-light/50 dark:border-dark-border/50 opacity-65';
                        }
                      }

                      return (
                        <button
                          key={idx}
                          onClick={() => setQuizAnswer(lesson.id, idx)}
                          className={`w-full text-left p-3 rounded-lg border text-sm transition-colors ${cls}`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {progress.quizAnswers[lesson.id] !== undefined && (
                    <div className="p-3 rounded-lg bg-paper-elevated/70 dark:bg-dark-elevated/70 text-xs leading-relaxed">
                      <span className="font-semibold">
                        {progress.quizAnswers[lesson.id] === lesson.quiz!.correctIndex
                          ? `${t(lang, 'Верно!')} `
                          : `${t(lang, 'Не совсем.')} `}
                      </span>
                      {lesson.quiz!.explanation}
                    </div>
                  )}
                </div>
              )}

              {/* Step-by-Step Intra-Lesson Stepper (only when readingMode === 'steps') */}
              {readingMode === 'steps' && lessonTabs.length > 1 && (
                <div className="flex items-center justify-between gap-2 pt-2">
                  {effectiveTabIndex > 0 ? (
                    <button
                      onClick={() => handleTabClick(lessonTabs[effectiveTabIndex - 1].id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>{t(lang, 'Назад')}: {lessonTabs[effectiveTabIndex - 1].label}</span>
                    </button>
                  ) : (
                    <div />
                  )}
                  {effectiveTabIndex < lessonTabs.length - 1 && (
                    <button
                      onClick={() => handleTabClick(lessonTabs[effectiveTabIndex + 1].id)}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-accent/15 text-accent dark:bg-dark-accent/15 dark:text-dark-accent hover:bg-accent/25"
                    >
                      <span>{t(lang, 'Дальше')}: {lessonTabs[effectiveTabIndex + 1].label}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Module Exam Prompt Banner (especially on last lesson of module) */}
              {currentEntry && (
                <div className="p-4 rounded-xl border border-accent/30 dark:border-dark-accent/30 bg-accent/[0.05] dark:bg-dark-accent/[0.06] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <ClipboardList className="w-4 h-4 text-accent dark:text-dark-accent shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">
                        {nextEntry && nextEntry.moduleId !== currentEntry.moduleId
                          ? t(lang, 'Вы завершили раздел — проверьте усвоение знаний!')
                          : t(lang, 'Готовы проверить себя по разделу «{title}»?', {
                              title: currentEntry.moduleTitle,
                            })}
                      </div>
                      <p className="text-[11px] text-ink-secondary dark:text-dark-text-secondary">
                        {t(lang, 'Тест проверит термины, приёмы и диагностику текста. При ошибках откроется персональный план повторения.')}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleLaunchModuleTest(currentEntry.moduleId, currentEntry.moduleTitle)}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90 transition-opacity shrink-0 flex items-center gap-1.5"
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    <span>{t(lang, 'Пройти тест по разделу')}</span>
                  </button>
                </div>
              )}

              {/* Prev / Next Lesson Navigation Footer */}
              <div className="pt-5 border-t border-border-light dark:border-dark-border flex flex-wrap items-center justify-between gap-3">
                {prevEntry ? (
                  <button
                    onClick={() => selectLesson(prevEntry.lesson.id)}
                    className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors max-w-[45%]"
                  >
                    <ChevronLeft className="w-4 h-4 shrink-0" />
                    <span className="truncate">{prevEntry.lesson.title}</span>
                  </button>
                ) : (
                  <div />
                )}

                {nextEntry ? (
                  <button
                    onClick={() => {
                      if (!isLessonDone) toggleCompleted(lesson.id);
                      selectLesson(nextEntry.lesson.id);
                    }}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90 transition-opacity max-w-[55%]"
                  >
                    <span className="truncate">
                      {isLessonDone ? t(lang, 'Следующий урок') : t(lang, 'Завершить и перейти дальше')}
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      if (!isLessonDone) toggleCompleted(lesson.id);
                      else if (stats.percent === 100) setShowCertificate(true);
                    }}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                  >
                    {stats.percent === 100 ? <Award className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                    <span>{stats.percent === 100 ? t(lang, 'Открыть сертификат курса') : isLessonDone ? t(lang, 'Курс полностью завершён!') : t(lang, 'Завершить финальный урок')}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
      )}

      {/* Course Completion Certificate Modal */}
      {showCertificate && (
        <div
          className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setShowCertificate(false); }}
        >
          <div className="bg-paper dark:bg-dark-bg border-2 border-amber-500/60 rounded-2xl shadow-2xl w-full max-w-xl p-6 text-center space-y-4 relative overflow-hidden">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-500 mx-auto flex items-center justify-center">
              <Award className="w-8 h-8" />
            </div>

            <div className="space-y-1" data-i18n-ignore>
              <div className="text-[11px] uppercase tracking-[0.2em] font-semibold text-amber-600 dark:text-amber-400">
                Ketharune Writing Academy
              </div>
              <h3 className="text-2xl font-bold">{t(lang, 'Курс успешно завершён!')}</h3>
              <p className="text-sm text-ink-secondary dark:text-dark-text-secondary">
                {compiledCourse.format.title} · {compiledCourse.role.title}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 py-3 border-y border-border-light dark:border-dark-border text-xs" data-i18n-ignore>
              <div>
                <div className="text-lg font-bold text-accent dark:text-dark-accent">{compiledCourse.modules.length}</div>
                <div className="text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'Модулей')}</div>
              </div>
              <div>
                <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{stats.totalCount}/{stats.totalCount}</div>
                <div className="text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'Уроков')}</div>
              </div>
              <div>
                <div className="text-lg font-bold">{formatDuration(compiledCourse.totalMinutes, lang)}</div>
                <div className="text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'Объём')}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                onClick={handleDownloadCertificateSvg}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-amber-500 text-white hover:bg-amber-600 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>{t(lang, 'Скачать сертификат (.svg)')}</span>
              </button>
              <button
                onClick={handleExportSyllabus}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>{t(lang, 'Скачать программу (.md)')}</span>
              </button>
              <button
                onClick={() => setShowCertificate(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
              >
                {t(lang, 'Закрыть')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI Connection Proposal Modal — EXACTLY 3 controls: top-left X, «Подключить», «Отмена» */}
      {aiPromptModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-x-0 bottom-0 z-[10070] bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
          style={{ top: 'var(--titlebar-h, 0px)' }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) setAiPromptModalOpen(false); }}
        >
          <div className="keth-modal bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-4 py-3 border-b border-border-light dark:border-dark-border flex items-center gap-3">
              <button
                type="button"
                onClick={() => setAiPromptModalOpen(false)}
                aria-label={t(lang, 'Закрыть')}
                title={t(lang, 'Закрыть')}
                className="p-1.5 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2 font-bold text-sm min-w-0">
                <Brain className="w-4 h-4 text-violet-500 shrink-0" />
                <span className="truncate">{t(lang, 'Подключите нейросеть для проверки')}</span>
              </div>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm leading-relaxed text-ink-secondary dark:text-dark-text-secondary">
                {t(lang, 'Нейросеть сейчас не подключена. Подключите локальную Ollama или облачную модель, чтобы получать глубокий разбор смысла, логики и стиля ваших практик.')}
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAiPromptModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
                >
                  {t(lang, 'Отмена')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAiPromptModalOpen(false);
                    setAiSetupModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90 transition-opacity"
                >
                  {t(lang, 'Подключить')}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* Step-by-step AI Connection Guide Modal */}
      {aiSetupModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-x-0 bottom-0 z-[10075] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          style={{ top: 'var(--titlebar-h, 0px)' }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) setAiSetupModalOpen(false); }}
        >
          <div className="keth-modal bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border rounded-2xl shadow-2xl w-full max-w-xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-border-light dark:border-dark-border flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setAiSetupModalOpen(false)}
                aria-label={t(lang, 'Закрыть')}
                className="p-1.5 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2 font-bold text-sm">
                <Wifi className="w-4 h-4 text-accent dark:text-dark-accent" />
                <span>{t(lang, 'Пошаговое подключение нейросети')}</span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-4 text-xs">
              <div className="p-3.5 rounded-xl bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border space-y-2">
                <div className="font-bold text-sm">{t(lang, 'Шаг 1. Бесплатный локальный вариант (Ollama)')}</div>
                <p className="text-ink-secondary dark:text-dark-text-secondary leading-relaxed">
                  {t(lang, 'Модель работает прямо на вашем компьютере без интернета и API-ключей. Нажмите кнопку ниже, чтобы скачать или запустить Ollama — Ketharune найдёт её автоматически.')}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={Boolean(aiSetupBusy)}
                    onClick={async () => {
                      setAiSetupBusy('download');
                      setAiSetupNotice('');
                      try {
                        await aiDownloadOllama();
                        setAiSetupNotice(t(lang, 'Загрузка/установка Ollama запущена. После установки нажмите «Запустить Ollama».'));
                      } catch (e) {
                        setAiSetupNotice(String(e));
                      } finally {
                        setAiSetupBusy(null);
                      }
                    }}
                    className="btn btn-secondary text-xs flex items-center gap-1.5"
                  >
                    {aiSetupBusy === 'download' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                    <span>{t(lang, 'Скачать Ollama')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(aiSetupBusy)}
                    onClick={async () => {
                      setAiSetupBusy('start');
                      setAiSetupNotice('');
                      try {
                        await aiStartOllama();
                        const st = useStore.getState();
                        await st.checkAiConnection({ autoConnectOllama: true });
                        setAiSetupNotice(t(lang, 'Ollama запущена — проверка подключения выполнена.'));
                      } catch (e) {
                        setAiSetupNotice(String(e));
                      } finally {
                        setAiSetupBusy(null);
                      }
                    }}
                    className="btn btn-secondary text-xs flex items-center gap-1.5"
                  >
                    {aiSetupBusy === 'start' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{t(lang, 'Запустить Ollama')}</span>
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border space-y-2.5">
                <div className="font-bold text-sm">{t(lang, 'Шаг 2. Или подключите облачный / OpenAI-совместимый API')}</div>
                <label className="block space-y-1">
                  <span className="text-ink-secondary">{t(lang, 'Base URL')}</span>
                  <input
                    type="text"
                    value={draftBaseUrl}
                    onChange={(e) => setDraftBaseUrl(e.target.value)}
                    placeholder="http://127.0.0.1:11434/v1"
                    className="input text-xs w-full font-mono"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-ink-secondary">{t(lang, 'API-ключ (для локальной Ollama оставьте пустым)')}</span>
                  <input
                    type="password"
                    value={draftApiKey}
                    onChange={(e) => setDraftApiKey(e.target.value)}
                    placeholder="sk-..."
                    className="input text-xs w-full font-mono"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-ink-secondary">{t(lang, 'Модель')}</span>
                  <input
                    type="text"
                    value={draftModel}
                    onChange={(e) => setDraftModel(e.target.value)}
                    placeholder="qwen3:0.6b"
                    className="input text-xs w-full font-mono"
                  />
                </label>
              </div>

              {aiSetupNotice && (
                <div className="p-3 rounded-xl bg-accent/10 border border-accent/30 text-ink dark:text-dark-text">
                  {aiSetupNotice}
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-border-light dark:border-dark-border flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAiSetupModalOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated"
              >
                {t(lang, 'Отмена')}
              </button>
              <button
                type="button"
                disabled={Boolean(aiSetupBusy)}
                onClick={async () => {
                  setAiSetupBusy('check');
                  setAiSetupNotice('');
                  try {
                    const st = useStore.getState();
                    st.updateSettings({
                      aiBaseUrl: draftBaseUrl.trim(),
                      aiApiKey: draftApiKey.trim(),
                      aiModel: draftModel.trim(),
                    });
                    const res = await st.checkAiConnection({ autoConnectOllama: true });
                    if (res.status === 'connected') {
                      setAiSetupNotice(t(lang, 'Успешно подключено!'));
                      setTimeout(() => setAiSetupModalOpen(false), 500);
                    } else {
                      setAiSetupNotice(res.detail || t(lang, 'Не удалось подключиться. Проверьте адрес, модель или запустите Ollama.'));
                    }
                  } catch (e) {
                    setAiSetupNotice(String(e));
                  } finally {
                    setAiSetupBusy(null);
                  }
                }}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90 flex items-center gap-1.5"
              >
                {aiSetupBusy === 'check' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{t(lang, 'Проверить и подключить')}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
