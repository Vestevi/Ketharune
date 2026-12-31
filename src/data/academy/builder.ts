import { rustBridge } from '../../core/RustBridge.ts';
import {
  ALL_CORE_MODULE_IDS,
  AUTHOR_ROLES,
  WRITING_FORMATS,
  type AcademyConfig,
  type AcademyLesson,
  type AcademyModule,
  type AcademyProgress,
  type AuthorRoleId,
  type CompiledCourse,
  type CoreModuleId,
  type CourseScopeId,
  type WritingFormatId,
} from './types.ts';

interface AcademyRuBaseBundle {
  coreModules: AcademyModule[];
  formatModules: Record<WritingFormatId, AcademyModule>;
}

export const ALL_CORE_MODULES: AcademyModule[] = [];
export const FORMAT_MODULES: Record<WritingFormatId, AcademyModule> = {} as Record<WritingFormatId, AcademyModule>;

let ruBaseLoaded = false;
let ruBaseInflight: Promise<boolean> | null = null;

function applyRuBaseBundle(bundle: AcademyRuBaseBundle): boolean {
  if (!bundle || !Array.isArray(bundle.coreModules) || bundle.coreModules.length === 0) return false;
  ALL_CORE_MODULES.splice(0, ALL_CORE_MODULES.length, ...bundle.coreModules);
  for (const key of Object.keys(FORMAT_MODULES)) {
    delete (FORMAT_MODULES as Record<string, AcademyModule>)[key];
  }
  Object.assign(FORMAT_MODULES, bundle.formatModules || {});
  ruBaseLoaded = true;
  return true;
}

/**
 * In pure Node.js unit-test execution, synchronously hydrates `ALL_CORE_MODULES` and
 * `FORMAT_MODULES` from `src/data/academy/locales/ru.json` so all existing tests stay 100%
 * synchronous while desktop/mobile builds compress the 1.32 MB catalog into Rust `flate2` gzip!
 */
function tryHydrateAcademyRuSync(): boolean {
  if (ruBaseLoaded) return true;
  if (typeof window !== 'undefined') return false;
  const gProc = (globalThis as { process?: { getBuiltinModule?: (id: string) => unknown } }).process;
  if (typeof gProc?.getBuiltinModule !== 'function') return false;
  try {
    const fsMod = gProc.getBuiltinModule('node:fs') as {
      existsSync: (p: string) => boolean;
      readFileSync: (p: string, enc: string) => string;
    };
    const pathMod = gProc.getBuiltinModule('node:path') as {
      join: (...parts: string[]) => string;
      dirname: (p: string) => string;
    };
    const urlMod = gProc.getBuiltinModule('node:url') as {
      fileURLToPath: (u: string) => string;
    };
    const dir = pathMod.dirname(urlMod.fileURLToPath(import.meta.url));
    const fp = pathMod.join(dir, 'locales', 'ru.json');
    if (!fsMod.existsSync(fp)) return false;
    const parsed = JSON.parse(fsMod.readFileSync(fp, 'utf8')) as AcademyRuBaseBundle;
    return applyRuBaseBundle(parsed);
  } catch {
    return false;
  }
}

tryHydrateAcademyRuSync();

export function isAcademyRuBaseLoaded(): boolean {
  return ruBaseLoaded;
}

export async function ensureAcademyRuBaseLoaded(): Promise<boolean> {
  if (ruBaseLoaded) return true;
  if (tryHydrateAcademyRuSync()) return true;
  if (ruBaseInflight) return ruBaseInflight;

  ruBaseInflight = (async () => {
    try {
      if (rustBridge.isAvailable()) {
        const raw = await rustBridge.getAcademyLocaleNative('ru');
        if (raw && raw.length > 10) {
          return applyRuBaseBundle(JSON.parse(raw) as AcademyRuBaseBundle);
        }
      }
      if (typeof fetch === 'function' && typeof window !== 'undefined') {
        const resp = await fetch('/academy-locales/ru.json.gz');
        if (resp.ok && typeof DecompressionStream !== 'undefined') {
          const ds = new DecompressionStream('gzip');
          const text = await new Response(new Response(await resp.arrayBuffer()).body!.pipeThrough(ds)).text();
          return applyRuBaseBundle(JSON.parse(text) as AcademyRuBaseBundle);
        }
      }
      return false;
    } catch {
      return false;
    } finally {
      ruBaseInflight = null;
    }
  })();

  return ruBaseInflight;
}

export interface ScopeProfile {
  id: CourseScopeId;
  title: string;
  badge: string;
  subtitle: string;
  description: string;
}

export const COURSE_SCOPES: ScopeProfile[] = [
  {
    id: 'express',
    title: 'Экспресс-старт',
    badge: 'Быстрый',
    subtitle: 'Ключевая база и спецкурс формата без перегруза — чтобы сразу начать писать',
    description: 'Только базовые уроки 5 приоритетных модулей + фундамент вашего формата.',
  },
  {
    id: 'standard',
    title: 'Стандартный курс',
    badge: 'Оптимальный',
    subtitle: 'Сбалансированная программа под вашу роль и формат — вся основа и рабочие техники',
    description: 'Спецкурс вашего формата + ключевые модули под роль и жанр на базовом и основном уровнях.',
  },
  {
    id: 'full_massive',
    title: 'Полный курс',
    badge: 'Максимум',
    subtitle: 'Максимально укомплектованная энциклопедия ремесла: все 24 модуля + спецкурс формата до мелочей',
    description: 'Все 25 модулей, максимальная глубина, тесты по разделам и терминам, усиленные разборы и практика.',
  },
  {
    id: 'partial',
    title: 'Частичный / Точечный',
    badge: 'Выборочный',
    subtitle: 'Выберите только те 3–6 тем, которые нужны вам прямо сейчас (например, диалоги и редактура)',
    description: 'Спецкурс вашего формата + только отмеченные вами модули средней глубины.',
  },
  {
    id: 'custom',
    title: 'Полностью настраиваемый',
    badge: 'Конструктор',
    subtitle: 'Соберите курс вручную: любые модули, глубина проработки и набор практических блоков',
    description: 'Полный контроль над каждым модулем, глубиной уроков, шпаргалками, тестами и практикой.',
  },
];

export const ACADEMY_STORAGE_KEY = 'ketharune.academy.v1';

export interface StoredAcademyState {
  config: AcademyConfig | null;
  progress: AcademyProgress;
}

export function createEmptyProgress(): AcademyProgress {
  return {
    completedLessons: [],
    bookmarkedLessons: [],
    checkedItems: {},
    quizAnswers: {},
    notes: {},
    assessmentHistory: [],
    needsReviewLessons: [],
    remediationQueue: [],
    practiceResults: {},
  };
}

export function getRoleProfile(roleId: AuthorRoleId) {
  return AUTHOR_ROLES.find((r) => r.id === roleId) ?? AUTHOR_ROLES[0];
}

export function getFormatProfile(formatId: WritingFormatId) {
  return WRITING_FORMATS.find((f) => f.id === formatId) ?? WRITING_FORMATS[0];
}

function uniqueOrderedCoreModules(ids: CoreModuleId[]): CoreModuleId[] {
  const set = new Set(ids);
  return ALL_CORE_MODULE_IDS.filter((id) => set.has(id));
}

export function computeRecommendedModules(
  roleId: AuthorRoleId,
  formatId: WritingFormatId,
  scope: CourseScopeId,
): CoreModuleId[] {
  const role = getRoleProfile(roleId);
  const fmt = getFormatProfile(formatId);

  if (scope === 'full_massive') {
    return [...ALL_CORE_MODULE_IDS];
  }

  // Priority modules shared by both role and format come first, then format priority, then role defaults
  const roleSet = new Set(role.defaultCoreModules);
  const shared = fmt.priorityCoreModules.filter((id) => roleSet.has(id));
  const combined: CoreModuleId[] = [
    ...shared,
    ...fmt.priorityCoreModules.filter((id) => !roleSet.has(id)),
    ...role.defaultCoreModules.filter((id) => !fmt.priorityCoreModules.includes(id)),
  ];

  if (scope === 'express') {
    // Always keep mindset_idea, architecture/style_clarity, editing_5pass + top format essentials (5 total)
    const picked: CoreModuleId[] = [];
    for (const id of combined) {
      if (!picked.includes(id)) picked.push(id);
      if (picked.length >= 5) break;
    }
    return uniqueOrderedCoreModules(picked);
  }

  if (scope === 'partial') {
    const picked: CoreModuleId[] = [];
    for (const id of combined) {
      if (!picked.includes(id)) picked.push(id);
      if (picked.length >= 4) break;
    }
    return uniqueOrderedCoreModules(picked);
  }

  // standard or initial custom: strong tailored blend (9–11 modules)
  const targetCount = Math.min(10, Math.max(8, shared.length + 2));
  return uniqueOrderedCoreModules(combined.slice(0, targetCount));
}

export function createDefaultConfig(
  role: AuthorRoleId = 'beginner',
  format: WritingFormatId = 'short_story',
  scope: CourseScopeId = 'standard',
): AcademyConfig {
  const depth: AcademyConfig['depth'] =
    scope === 'express'
      ? 'essential'
      : scope === 'full_massive'
        ? 'maximum'
        : 'standard';

  return {
    role,
    format,
    scope,
    selectedCoreModules: computeRecommendedModules(role, format, scope),
    depth,
    showExamples: true,
    showMistakes: true,
    showCheatsheet: true,
    showChecklist: scope !== 'express',
    showExercises: true,
    showQuiz: true,
  };
}

function filterLessonsByDepth(
  lessons: AcademyLesson[],
  depth: AcademyConfig['depth'],
  isFormatMaster: boolean,
): AcademyLesson[] {
  if (depth === 'maximum') return lessons;

  if (depth === 'standard') {
    const filtered = lessons.filter((l) => l.level === 'base' || l.level === 'core');
    // For the user's chosen Format Master module, keep at least 3 lessons in standard mode
    if (isFormatMaster && filtered.length < Math.min(3, lessons.length)) {
      return lessons.slice(0, Math.min(3, lessons.length));
    }
    return filtered.length > 0 ? filtered : lessons.slice(0, 2);
  }

  // essential
  const baseOnly = lessons.filter((l) => l.level === 'base');
  if (isFormatMaster) {
    // Keep at least 2 core lessons of the chosen format so the workshop always feels concrete
    const needed = Math.min(2, lessons.length);
    if (baseOnly.length >= needed) return baseOnly;
    return lessons.slice(0, needed);
  }
  return baseOnly.length > 0 ? baseOnly : lessons.slice(0, 1);
}

export function compileCourse(config: AcademyConfig): CompiledCourse {
  const role = getRoleProfile(config.role);
  const format = getFormatProfile(config.format);

  const selectedSet = new Set<CoreModuleId>(
    config.scope === 'full_massive'
      ? ALL_CORE_MODULE_IDS
      : config.selectedCoreModules,
  );

  const formatMaster = FORMAT_MODULES[config.format];
  const coreModules = ALL_CORE_MODULES.filter(
    (m) => m.coreId && selectedSet.has(m.coreId),
  );

  // Place the user's Format Master module prominently right after Module 1 (mindset_idea),
  // or at the very top if mindset_idea wasn't selected.
  const orderedRaw: AcademyModule[] = [];
  const hasMindset = coreModules.length > 0 && coreModules[0].coreId === 'mindset_idea';
  if (hasMindset) {
    orderedRaw.push(coreModules[0]);
    if (formatMaster) orderedRaw.push(formatMaster);
    orderedRaw.push(...coreModules.slice(1));
  } else {
    if (formatMaster) orderedRaw.push(formatMaster);
    orderedRaw.push(...coreModules);
  }

  const effectiveDepth: AcademyConfig['depth'] =
    config.scope === 'full_massive' ? 'maximum' : config.depth;

  const modules: AcademyModule[] = orderedRaw
    .map((mod) => {
      const isFormatMaster = Boolean(mod.formatId);
      const lessons = filterLessonsByDepth(mod.lessons, effectiveDepth, isFormatMaster);
      return {
        ...mod,
        lessons,
      };
    })
    .filter((mod) => mod.lessons.length > 0);

  let totalLessons = 0;
  let totalMinutes = 0;
  for (const mod of modules) {
    totalLessons += mod.lessons.length;
    for (const lesson of mod.lessons) {
      totalMinutes += lesson.minutes;
    }
  }

  return {
    config: {
      ...config,
      depth: effectiveDepth,
      selectedCoreModules:
        config.scope === 'full_massive'
          ? [...ALL_CORE_MODULE_IDS]
          : uniqueOrderedCoreModules(config.selectedCoreModules),
    },
    role,
    format,
    modules,
    totalLessons,
    totalMinutes,
  };
}

export function getCourseStats(course: CompiledCourse, progress: AcademyProgress) {
  const completedSet = new Set(progress.completedLessons);
  let completedCount = 0;
  let remainingMinutes = 0;

  for (const mod of course.modules) {
    for (const lesson of mod.lessons) {
      if (completedSet.has(lesson.id)) {
        completedCount += 1;
      } else {
        remainingMinutes += lesson.minutes;
      }
    }
  }

  const totalCount = course.totalLessons;
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return {
    completedCount,
    totalCount,
    percent,
    remainingMinutes,
  };
}

export function getNextUncompletedLesson(
  course: CompiledCourse,
  progress: AcademyProgress,
): AcademyLesson | null {
  const completedSet = new Set(progress.completedLessons);
  for (const mod of course.modules) {
    for (const lesson of mod.lessons) {
      if (!completedSet.has(lesson.id)) return lesson;
    }
  }
  return course.modules[0]?.lessons[0] ?? null;
}

export function getAllCatalogTotals() {
  const coreLessons = ALL_CORE_MODULES.reduce((acc, m) => acc + m.lessons.length, 0);
  const formatLessons = Object.values(FORMAT_MODULES).reduce(
    (acc, m) => acc + m.lessons.length,
    0,
  );
  return {
    coreModules: ALL_CORE_MODULES.length,
    formatModules: Object.keys(FORMAT_MODULES).length,
    coreLessons,
    formatLessons,
    totalModules: ALL_CORE_MODULES.length + Object.keys(FORMAT_MODULES).length,
    totalLessons: coreLessons + formatLessons,
  };
}

export function loadAcademyState(): StoredAcademyState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { config: null, progress: createEmptyProgress() };
    }
    const raw = window.localStorage.getItem(ACADEMY_STORAGE_KEY);
    if (!raw) return { config: null, progress: createEmptyProgress() };
    const parsed = JSON.parse(raw) as Partial<StoredAcademyState>;
    const progress: AcademyProgress = {
      completedLessons: Array.isArray(parsed.progress?.completedLessons)
        ? parsed.progress.completedLessons
        : [],
      bookmarkedLessons: Array.isArray(parsed.progress?.bookmarkedLessons)
        ? parsed.progress.bookmarkedLessons
        : [],
      checkedItems:
        parsed.progress?.checkedItems && typeof parsed.progress.checkedItems === 'object'
          ? parsed.progress.checkedItems
          : {},
      quizAnswers:
        parsed.progress?.quizAnswers && typeof parsed.progress.quizAnswers === 'object'
          ? parsed.progress.quizAnswers
          : {},
      notes:
        parsed.progress?.notes && typeof parsed.progress.notes === 'object'
          ? parsed.progress.notes
          : {},
      lastLessonId:
        typeof parsed.progress?.lastLessonId === 'string'
          ? parsed.progress.lastLessonId
          : undefined,
      assessmentHistory: Array.isArray(parsed.progress?.assessmentHistory)
        ? parsed.progress.assessmentHistory
        : [],
      needsReviewLessons: Array.isArray(parsed.progress?.needsReviewLessons)
        ? parsed.progress.needsReviewLessons
        : [],
      remediationQueue: Array.isArray(parsed.progress?.remediationQueue)
        ? parsed.progress.remediationQueue
        : [],
      practiceResults:
        parsed.progress?.practiceResults && typeof parsed.progress.practiceResults === 'object'
          ? parsed.progress.practiceResults
          : {},
    };
    const config = parsed.config && typeof parsed.config === 'object' ? parsed.config : null;
    return { config, progress };
  } catch {
    return { config: null, progress: createEmptyProgress() };
  }
}

export function saveAcademyState(state: StoredAcademyState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(ACADEMY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}
