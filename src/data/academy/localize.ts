import type { Language } from '../../i18n.ts';
import type {
  AcademyLesson,
  AcademyModule,
  AcademyPractice,
  AssessmentQuestion,
  AuthorRoleId,
  CompiledCourse,
  CourseScopeId,
  FormatProfile,
  GlossaryTerm,
  LessonCoreIdea,
  LessonDeepExplanation,
  LessonSection,
  BeforeAfterExample,
  RoleProfile,
  WritingFormatId,
} from './types.ts';
import type { ScopeProfile } from './builder.ts';

export interface LocalizedLessonFields {
  title: string;
  summary: string;
  coreIdea?: LessonCoreIdea;
  deepExplanation?: LessonDeepExplanation;
  sections: LessonSection[];
  examples?: BeforeAfterExample[];
  mistakes?: string[];
  cheatsheet?: string[];
  checklist?: string[];
  exercise?: {
    title: string;
    prompt: string;
  };
  quiz?: {
    question: string;
    options: string[];
    explanation: string;
  };
  roleNotes?: Partial<Record<AuthorRoleId, string>>;
}

export interface LocalizedModuleFields {
  title: string;
  subtitle: string;
  badge: string;
  lessons: Record<string, LocalizedLessonFields>;
}

export interface LocalizedGlossaryFields {
  term: string;
  definition: string;
  whyItMatters: string;
  example: string;
}

export interface LocalizedAssessmentFields {
  topicLabel: string;
  question: string;
  excerpt?: string;
  options: string[];
  explanation: string;
}

export interface LocalizedPracticeFields {
  title: string;
  skillLabel: string;
  instruction: string;
  summaryRule: string;
  segments?: Record<string, { text: string; reason?: string; fix?: string }>;
  items?: Record<string, { text: string; hint?: string; explanation: string }>;
  categories?: Record<string, { label: string; description: string }>;
  slots?: Record<string, { before: string; options: string[]; after: string; explanation: string }>;
}

export interface AcademyLocaleBundle {
  roles: Record<AuthorRoleId, { title: string; subtitle: string; emphasis: string }>;
  formats: Record<WritingFormatId, { title: string; subtitle: string; typicalVolume: string }>;
  scopes: Record<CourseScopeId, { title: string; badge: string; subtitle: string; description: string }>;
  modules: Record<string, LocalizedModuleFields>;
  glossary?: Record<string, LocalizedGlossaryFields>;
  assessments?: Record<string, LocalizedAssessmentFields>;
  practices?: Record<string, LocalizedPracticeFields>;
}

const localeCache = new Map<Language, AcademyLocaleBundle>();
const inflightLoads = new Map<Language, Promise<AcademyLocaleBundle | null>>();

export function getCachedAcademyLocale(lang: Language): AcademyLocaleBundle | null {
  if (lang === 'ru') return null;
  return localeCache.get(lang) ?? null;
}

export async function loadAcademyLocale(lang: Language): Promise<AcademyLocaleBundle | null> {
  if (lang === 'ru') return null;
  const cached = localeCache.get(lang);
  if (cached) return cached;

  const existing = inflightLoads.get(lang);
  if (existing) return existing;

  const loader = (async (): Promise<AcademyLocaleBundle | null> => {
    try {
      let mod: { default: AcademyLocaleBundle };
      switch (lang) {
        case 'en': mod = (await import('./locales/en.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'ja': mod = (await import('./locales/ja.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'zh': mod = (await import('./locales/zh.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'ko': mod = (await import('./locales/ko.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'es': mod = (await import('./locales/es.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'fr': mod = (await import('./locales/fr.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'de': mod = (await import('./locales/de.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'pt': mod = (await import('./locales/pt.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'it': mod = (await import('./locales/it.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'ar': mod = (await import('./locales/ar.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'hi': mod = (await import('./locales/hi.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'id': mod = (await import('./locales/id.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'tr': mod = (await import('./locales/tr.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'vi': mod = (await import('./locales/vi.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'hy': mod = (await import('./locales/hy.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'kk': mod = (await import('./locales/kk.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'uk': mod = (await import('./locales/uk.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'be': mod = (await import('./locales/be.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'uz': mod = (await import('./locales/uz.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'az': mod = (await import('./locales/az.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'ky': mod = (await import('./locales/ky.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'tg': mod = (await import('./locales/tg.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'tk': mod = (await import('./locales/tk.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'ro': mod = (await import('./locales/ro.json')) as unknown as { default: AcademyLocaleBundle }; break;
        case 'ka': mod = (await import('./locales/ka.json')) as unknown as { default: AcademyLocaleBundle }; break;
        default:
          return null;
      }
      if (mod?.default) {
        localeCache.set(lang, mod.default);
        return mod.default;
      }
      return null;
    } catch {
      return null;
    } finally {
      inflightLoads.delete(lang);
    }
  })();

  inflightLoads.set(lang, loader);
  return loader;
}

export function localizeRole(role: RoleProfile, locale: AcademyLocaleBundle | null): RoleProfile {
  const tr = locale?.roles?.[role.id];
  if (!tr) return role;
  return {
    ...role,
    title: tr.title || role.title,
    subtitle: tr.subtitle || role.subtitle,
    emphasis: tr.emphasis || role.emphasis,
  };
}

export function localizeFormat(fmt: FormatProfile, locale: AcademyLocaleBundle | null): FormatProfile {
  const tr = locale?.formats?.[fmt.id];
  if (!tr) return fmt;
  return {
    ...fmt,
    title: tr.title || fmt.title,
    subtitle: tr.subtitle || fmt.subtitle,
    typicalVolume: tr.typicalVolume || fmt.typicalVolume,
  };
}

export function localizeScope(scope: ScopeProfile, locale: AcademyLocaleBundle | null): ScopeProfile {
  const tr = locale?.scopes?.[scope.id];
  if (!tr) return scope;
  return {
    ...scope,
    title: tr.title || scope.title,
    badge: tr.badge || scope.badge,
    subtitle: tr.subtitle || scope.subtitle,
    description: tr.description || scope.description,
  };
}

export function localizeLesson(lesson: AcademyLesson, tr?: LocalizedLessonFields): AcademyLesson {
  if (!tr) return lesson;
  return {
    ...lesson,
    title: tr.title || lesson.title,
    summary: tr.summary || lesson.summary,
    coreIdea: tr.coreIdea ?? lesson.coreIdea,
    deepExplanation: tr.deepExplanation ?? lesson.deepExplanation,
    sections: tr.sections?.length ? tr.sections : lesson.sections,
    examples: tr.examples ?? lesson.examples,
    mistakes: tr.mistakes ?? lesson.mistakes,
    cheatsheet: tr.cheatsheet ?? lesson.cheatsheet,
    checklist: tr.checklist ?? lesson.checklist,
    exercise:
      lesson.exercise && tr.exercise
        ? {
            ...lesson.exercise,
            title: tr.exercise.title || lesson.exercise.title,
            prompt: tr.exercise.prompt || lesson.exercise.prompt,
          }
        : lesson.exercise,
    quiz:
      lesson.quiz && tr.quiz
        ? {
            ...lesson.quiz,
            question: tr.quiz.question || lesson.quiz.question,
            options: tr.quiz.options?.length === lesson.quiz.options.length ? tr.quiz.options : lesson.quiz.options,
            explanation: tr.quiz.explanation || lesson.quiz.explanation,
          }
        : lesson.quiz,
    roleNotes: tr.roleNotes ?? lesson.roleNotes,
  };
}

export function localizeModule(mod: AcademyModule, locale: AcademyLocaleBundle | null): AcademyModule {
  const tr = locale?.modules?.[mod.id];
  if (!tr) return mod;
  return {
    ...mod,
    title: tr.title || mod.title,
    subtitle: tr.subtitle || mod.subtitle,
    badge: tr.badge || mod.badge,
    lessons: mod.lessons.map((l) => localizeLesson(l, tr.lessons?.[l.id])),
  };
}

export function localizeCompiledCourse(
  course: CompiledCourse,
  locale: AcademyLocaleBundle | null,
): CompiledCourse {
  if (!locale) return course;
  return {
    ...course,
    role: localizeRole(course.role, locale),
    format: localizeFormat(course.format, locale),
    modules: course.modules.map((m) => localizeModule(m, locale)),
  };
}

export function localizeGlossary(
  terms: GlossaryTerm[],
  locale: AcademyLocaleBundle | null,
): GlossaryTerm[] {
  const map = locale?.glossary;
  if (!map) return terms;
  return terms.map((term) => {
    const tr = map[term.id];
    if (!tr) return term;
    return {
      ...term,
      term: tr.term || term.term,
      definition: tr.definition || term.definition,
      whyItMatters: tr.whyItMatters || term.whyItMatters,
      example: tr.example || term.example,
    };
  });
}

export function localizeAssessmentQuestions(
  questions: AssessmentQuestion[],
  locale: AcademyLocaleBundle | null,
): AssessmentQuestion[] {
  const map = locale?.assessments;
  if (!map) return questions;
  return questions.map((q) => {
    const tr = map[q.id];
    if (!tr) return q;
    return {
      ...q,
      topicLabel: tr.topicLabel || q.topicLabel,
      question: tr.question || q.question,
      excerpt: tr.excerpt ?? q.excerpt,
      options: tr.options?.length === q.options.length ? tr.options : q.options,
      explanation: tr.explanation || q.explanation,
    };
  });
}

export function localizePractices(
  practices: AcademyPractice[],
  locale: AcademyLocaleBundle | null,
): AcademyPractice[] {
  const map = locale?.practices;
  if (!map) return practices;
  return practices.map((p): AcademyPractice => {
    const tr = map[p.id];
    if (!tr) return p;
    const common = {
      title: tr.title || p.title,
      skillLabel: tr.skillLabel || p.skillLabel,
      instruction: tr.instruction || p.instruction,
      summaryRule: tr.summaryRule || p.summaryRule,
    };
    if (p.kind === 'spot_errors') {
      return {
        ...p,
        ...common,
        segments: tr.segments
          ? p.segments.map((seg) => {
              const st = tr.segments?.[seg.id];
              return st
                ? {
                    ...seg,
                    text: st.text || seg.text,
                    reason: st.reason ?? seg.reason,
                    fix: st.fix ?? seg.fix,
                  }
                : seg;
            })
          : p.segments,
      };
    }
    if (p.kind === 'sequence_order') {
      return {
        ...p,
        ...common,
        items: tr.items
          ? p.items.map((item) => {
              const it = tr.items?.[item.id];
              return it
                ? {
                    ...item,
                    text: it.text || item.text,
                    hint: it.hint ?? item.hint,
                    explanation: it.explanation || item.explanation,
                  }
                : item;
            })
          : p.items,
      };
    }
    if (p.kind === 'classify_match') {
      return {
        ...p,
        ...common,
        categories: tr.categories
          ? p.categories.map((cat) => {
              const ct = tr.categories?.[cat.id];
              return ct
                ? {
                    ...cat,
                    label: ct.label || cat.label,
                    description: ct.description || cat.description,
                  }
                : cat;
            })
          : p.categories,
        items: tr.items
          ? p.items.map((item) => {
              const it = tr.items?.[item.id];
              return it
                ? {
                    ...item,
                    text: it.text || item.text,
                    explanation: it.explanation || item.explanation,
                  }
                : item;
            })
          : p.items,
      };
    }
    return {
      ...p,
      ...common,
      slots: tr.slots
        ? p.slots.map((slot) => {
            const sl = tr.slots?.[slot.id];
            return sl
              ? {
                  ...slot,
                  before: sl.before ?? slot.before,
                  options: sl.options?.length === slot.options.length ? sl.options : slot.options,
                  after: sl.after ?? slot.after,
                  explanation: sl.explanation || slot.explanation,
                }
              : slot;
          })
        : p.slots,
    };
  });
}
