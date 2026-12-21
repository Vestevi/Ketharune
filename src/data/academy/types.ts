export type AuthorRoleId =
  | 'beginner'
  | 'hobbyist'
  | 'pro'
  | 'journalist'
  | 'screenwriter'
  | 'academic';

export type WritingFormatId =
  | 'novel'
  | 'short_story'
  | 'novella'
  | 'magazine_article'
  | 'nonfiction_academic'
  | 'essay_column'
  | 'screenplay'
  | 'stage_play'
  | 'poetry'
  | 'game_comic'
  | 'blog_media'
  | 'copy_tech'
  | 'detective_thriller'
  | 'interactive_rpg';

export type CourseScopeId = 'express' | 'standard' | 'full_massive' | 'partial' | 'custom';

export type CoreModuleId =
  | 'mindset_idea'
  | 'architecture'
  | 'scene_blocks'
  | 'characters'
  | 'dialogue'
  | 'world_details'
  | 'style_clarity'
  | 'syntax_rhythm'
  | 'pov_voice'
  | 'research_facts'
  | 'editing_5pass'
  | 'feedback_critique'
  | 'packaging_publishing'
  | 'ketharune_workflow'
  | 'psychology_subtext'
  | 'tension_suspense'
  | 'genre_tropes'
  | 'author_craft_career'
  | 'narratology_focalization'
  | 'rhetoric_argumentation'
  | 'comedy_irony_satire'
  | 'mystery_clue_craft'
  | 'poetry_prosody'
  | 'adaptation_series_craft';

export interface RoleProfile {
  id: AuthorRoleId;
  title: string;
  subtitle: string;
  emphasis: string;
  recommendedScope: CourseScopeId;
  defaultCoreModules: CoreModuleId[];
}

export interface FormatProfile {
  id: WritingFormatId;
  title: string;
  category: 'fiction' | 'media' | 'drama' | 'nonfiction';
  subtitle: string;
  typicalVolume: string;
  priorityCoreModules: CoreModuleId[];
}

export interface LessonSection {
  heading: string;
  body: string[];
  bullets?: string[];
}

export interface BeforeAfterExample {
  label: string;
  before: string;
  after: string;
  why: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface LessonCoreIdea {
  /** Главная идея простыми словами: суть приёма */
  idea: string;
  /** Почему стоит поступать именно так */
  whyThisWay: string;
  /** Почему не стоит делать по-другому (что ломается) */
  whyNotOther: string;
}

export interface LessonDeepExplanation {
  /** Объяснение «на пальцах» через понятную аналогию */
  simpleAnalogy: string;
  /** Пошаговый алгоритм применения (бери и делай) */
  stepByStep: string[];
  /** Как проверить на собственном черновике, сработал ли приём */
  selfDiagnostic: string;
  /** Короткий 5-минутный тренажёр для закрепления */
  quickDrill: string;
}

export type GlossaryCategory = 'structure' | 'style' | 'drama' | 'character' | 'media' | 'editing';

export interface GlossaryTerm {
  id: string;
  term: string;
  category: GlossaryCategory;
  definition: string;
  whyItMatters: string;
  example: string;
  moduleId: string;
  lessonId: string;
}

export type AssessmentQuestionKind = 'term' | 'technique' | 'diagnosis' | 'application';
export type AssessmentMode = 'module' | 'terms' | 'diagnostic' | 'final' | 'remediation';

export interface AssessmentQuestion {
  id: string;
  kind: AssessmentQuestionKind;
  moduleId: string;
  lessonId: string;
  topicLabel: string;
  question: string;
  excerpt?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  termId?: string;
}

export interface AssessmentAttempt {
  id: string;
  mode: AssessmentMode;
  targetId: string;
  title: string;
  date: string;
  total: number;
  correct: number;
  percent: number;
  passed: boolean;
  missedLessonIds: string[];
  missedModuleIds: string[];
  byKind: Partial<Record<AssessmentQuestionKind, { correct: number; total: number }>>;
}

export type PracticeKind = 'spot_errors' | 'sequence_order' | 'classify_match' | 'rewrite_slots';

export interface SpotErrorSegment {
  id: string;
  text: string;
  isError: boolean;
  reason?: string;
  fix?: string;
}

export interface SequenceItem {
  id: string;
  text: string;
  hint?: string;
  explanation: string;
}

export interface ClassifyCategory {
  id: string;
  label: string;
  description: string;
}

export interface ClassifyItem {
  id: string;
  text: string;
  correctCategoryId: string;
  explanation: string;
}

export interface RewriteSlot {
  id: string;
  before: string;
  options: string[];
  correctIndex: number;
  after: string;
  explanation: string;
}

export interface AcademyPracticeBase {
  id: string;
  kind: PracticeKind;
  moduleId: string;
  lessonId: string;
  title: string;
  skillLabel: string;
  difficulty: 'base' | 'core' | 'deep';
  instruction: string;
  passPercent: number;
  summaryRule: string;
}

export interface SpotErrorsPractice extends AcademyPracticeBase {
  kind: 'spot_errors';
  segments: SpotErrorSegment[];
}

export interface SequenceOrderPractice extends AcademyPracticeBase {
  kind: 'sequence_order';
  items: SequenceItem[];
  correctOrder: string[];
}

export interface ClassifyMatchPractice extends AcademyPracticeBase {
  kind: 'classify_match';
  categories: ClassifyCategory[];
  items: ClassifyItem[];
}

export interface RewriteSlotsPractice extends AcademyPracticeBase {
  kind: 'rewrite_slots';
  slots: RewriteSlot[];
}

export type AcademyPractice =
  | SpotErrorsPractice
  | SequenceOrderPractice
  | ClassifyMatchPractice
  | RewriteSlotsPractice;

export interface PracticeAttempt {
  practiceId: string;
  date: string;
  correct: number;
  total: number;
  percent: number;
  passed: boolean;
  attempts: number;
  bestPercent: number;
}

export interface AcademyLesson {
  id: string;
  title: string;
  summary: string;
  minutes: number;
  level: 'base' | 'core' | 'deep';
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
    goalWords?: number;
  };
  quiz?: QuizQuestion;
  roleNotes?: Partial<Record<AuthorRoleId, string>>;
}

export interface AcademyModule {
  id: string;
  coreId?: CoreModuleId;
  formatId?: WritingFormatId;
  title: string;
  subtitle: string;
  badge: string;
  lessons: AcademyLesson[];
}

export interface AcademyConfig {
  role: AuthorRoleId;
  format: WritingFormatId;
  scope: CourseScopeId;
  selectedCoreModules: CoreModuleId[];
  depth: 'essential' | 'standard' | 'maximum';
  showExamples: boolean;
  showMistakes: boolean;
  showCheatsheet: boolean;
  showChecklist: boolean;
  showExercises: boolean;
  showQuiz: boolean;
}

export interface AcademyProgress {
  completedLessons: string[];
  bookmarkedLessons: string[];
  checkedItems: Record<string, boolean>;
  quizAnswers: Record<string, number>;
  notes: Record<string, string>;
  lastLessonId?: string;
  assessmentHistory?: AssessmentAttempt[];
  needsReviewLessons?: string[];
  remediationQueue?: string[];
  practiceResults?: Record<string, PracticeAttempt>;
}

export interface CompiledCourse {
  config: AcademyConfig;
  role: RoleProfile;
  format: FormatProfile;
  modules: AcademyModule[];
  totalLessons: number;
  totalMinutes: number;
}

export const AUTHOR_ROLES: RoleProfile[] = [
  {
    id: 'beginner',
    title: 'Новичок (с нуля)',
    subtitle: 'Первые шаги в письме: понятная база, снятие страха чистого листа и пошаговые схемы',
    emphasis: 'Фокус на ясном фундаменте: как придумать идею, не бросить на третьей странице, выстроить понятную структуру и довести первый текст до финала.',
    recommendedScope: 'standard',
    defaultCoreModules: [
      'mindset_idea',
      'architecture',
      'scene_blocks',
      'characters',
      'dialogue',
      'style_clarity',
      'editing_5pass',
      'ketharune_workflow',
    ],
  },
  {
    id: 'hobbyist',
    title: 'Пишу для себя / Любитель',
    subtitle: 'Уже есть черновики и опыт — хочется поднять качество, глубину и завершать проекты',
    emphasis: 'Фокус на устранении провисаний, живых диалогах, сильной ритмике и системной редактуре, которая выводит текст на уровень публикаций.',
    recommendedScope: 'full_massive',
    defaultCoreModules: [
      'mindset_idea',
      'architecture',
      'scene_blocks',
      'characters',
      'dialogue',
      'world_details',
      'style_clarity',
      'syntax_rhythm',
      'pov_voice',
      'psychology_subtext',
      'tension_suspense',
      'genre_tropes',
      'editing_5pass',
      'feedback_critique',
      'ketharune_workflow',
      'author_craft_career',
    ],
  },
  {
    id: 'pro',
    title: 'Продвинутый автор / Профи',
    subtitle: 'Глубокие техники ремесла, микростилистика, многослойная редактура и выход на рынок',
    emphasis: 'Фокус на тонких инструментах: подтекст, ненадёжный рассказчик, управление ритмом абзаца, 5-проходная редактура, питчинг и работа с издательствами.',
    recommendedScope: 'full_massive',
    defaultCoreModules: [
      'architecture',
      'scene_blocks',
      'characters',
      'dialogue',
      'world_details',
      'psychology_subtext',
      'tension_suspense',
      'genre_tropes',
      'style_clarity',
      'syntax_rhythm',
      'pov_voice',
      'research_facts',
      'editing_5pass',
      'feedback_critique',
      'packaging_publishing',
      'ketharune_workflow',
      'author_craft_career',
    ],
  },
  {
    id: 'journalist',
    title: 'Журналист / Блогер / Копирайтер',
    subtitle: 'Статьи в журналы, лонгриды, интервью, рассылки, медиа и сильные тексты для читателя',
    emphasis: 'Фокус на угле подачи, сильном лиде, фактчекинге, интервью, удержании внимания, инфостиле, заголовках и работе с редакцией.',
    recommendedScope: 'standard',
    defaultCoreModules: [
      'mindset_idea',
      'architecture',
      'scene_blocks',
      'characters',
      'dialogue',
      'style_clarity',
      'syntax_rhythm',
      'research_facts',
      'editing_5pass',
      'feedback_critique',
      'packaging_publishing',
      'ketharune_workflow',
    ],
  },
  {
    id: 'screenwriter',
    title: 'Сценарист / Драматург / Нарративщик',
    subtitle: 'Кино, сериалы, театр, видеоигры и комиксы: визуальное действие, сцены и реплики',
    emphasis: 'Фокус на визуальном показе вместо объяснений, темпоритме сцен, конфликте в каждой реплике, битах, сабтексте и индустриальных форматах.',
    recommendedScope: 'full_massive',
    defaultCoreModules: [
      'mindset_idea',
      'architecture',
      'scene_blocks',
      'characters',
      'dialogue',
      'world_details',
      'psychology_subtext',
      'tension_suspense',
      'genre_tropes',
      'style_clarity',
      'editing_5pass',
      'feedback_critique',
      'packaging_publishing',
      'ketharune_workflow',
      'author_craft_career',
    ],
  },
  {
    id: 'academic',
    title: 'Эксперт / Исследователь / Студент',
    subtitle: 'Научные и экспертные статьи, нон-фикшн книги, эссе и доказательная аргументация',
    emphasis: 'Фокус на железной логике тезисов, проверке источников, структуре IMRAD и пирамиде Минто, точности терминов и читаемом стиле без канцелярита.',
    recommendedScope: 'standard',
    defaultCoreModules: [
      'mindset_idea',
      'architecture',
      'style_clarity',
      'syntax_rhythm',
      'research_facts',
      'editing_5pass',
      'feedback_critique',
      'packaging_publishing',
      'ketharune_workflow',
    ],
  },
];

export const WRITING_FORMATS: FormatProfile[] = [
  {
    id: 'novel',
    title: 'Роман / Крупная проза',
    category: 'fiction',
    subtitle: 'Многоглавая история, арки персонажей, побочные линии, миростроение и длинная дистанция',
    typicalVolume: '60 000 – 140 000 слов',
    priorityCoreModules: ['mindset_idea', 'architecture', 'scene_blocks', 'characters', 'dialogue', 'world_details', 'psychology_subtext', 'tension_suspense', 'genre_tropes', 'style_clarity', 'syntax_rhythm', 'pov_voice', 'editing_5pass', 'feedback_critique', 'packaging_publishing', 'ketharune_workflow', 'author_craft_career'],
  },
  {
    id: 'short_story',
    title: 'Рассказ / Новелла',
    category: 'fiction',
    subtitle: 'Концентрированная малая проза: единый нерв, точный вход, поворот и сильный финал',
    typicalVolume: '1 500 – 10 000 слов',
    priorityCoreModules: ['mindset_idea', 'architecture', 'scene_blocks', 'characters', 'dialogue', 'psychology_subtext', 'tension_suspense', 'world_details', 'style_clarity', 'syntax_rhythm', 'pov_voice', 'editing_5pass', 'packaging_publishing'],
  },
  {
    id: 'novella',
    title: 'Повесть / Средняя форма',
    category: 'fiction',
    subtitle: 'Сфокусированный конфликт, глубокое раскрытие одного героя и плотный ритм без воды',
    typicalVolume: '15 000 – 45 000 слов',
    priorityCoreModules: ['mindset_idea', 'architecture', 'scene_blocks', 'characters', 'dialogue', 'psychology_subtext', 'tension_suspense', 'genre_tropes', 'world_details', 'style_clarity', 'syntax_rhythm', 'pov_voice', 'editing_5pass', 'feedback_critique'],
  },
  {
    id: 'magazine_article',
    title: 'Статья в журнал / Лонгрид / Очерк',
    category: 'media',
    subtitle: 'Питч в редакцию, угол подачи, лид и нут-граф, интервью, репортажные сцены и фактчекинг',
    typicalVolume: '1 200 – 6 000 слов',
    priorityCoreModules: ['mindset_idea', 'architecture', 'scene_blocks', 'characters', 'dialogue', 'style_clarity', 'syntax_rhythm', 'research_facts', 'editing_5pass', 'feedback_critique', 'packaging_publishing'],
  },
  {
    id: 'nonfiction_academic',
    title: 'Научная / Экспертная статья и Нон-фикшн',
    category: 'nonfiction',
    subtitle: 'Доказательная база, IMRAD, пирамида Минто, работа с источниками и ясность сложной темы',
    typicalVolume: '2 000 – 70 000 слов',
    priorityCoreModules: ['mindset_idea', 'architecture', 'style_clarity', 'syntax_rhythm', 'research_facts', 'editing_5pass', 'feedback_critique', 'packaging_publishing', 'ketharune_workflow'],
  },
  {
    id: 'essay_column',
    title: 'Эссе / Колонка / Критика',
    category: 'media',
    subtitle: 'Авторская интонация, сильный тезис, парадокс, культурный контекст и выразительный финал',
    typicalVolume: '700 – 3 500 слов',
    priorityCoreModules: ['mindset_idea', 'architecture', 'style_clarity', 'syntax_rhythm', 'pov_voice', 'research_facts', 'editing_5pass', 'packaging_publishing'],
  },
  {
    id: 'screenplay',
    title: 'Сценарий фильма / Сериала',
    category: 'drama',
    subtitle: 'Логлайн, библия сериала, поэпизодник, американский формат, визуальное действие и сабтекст',
    typicalVolume: '30 – 120 страниц',
    priorityCoreModules: ['mindset_idea', 'architecture', 'scene_blocks', 'characters', 'dialogue', 'world_details', 'editing_5pass', 'feedback_critique', 'packaging_publishing'],
  },
  {
    id: 'stage_play',
    title: 'Пьеса / Театральная драматургия',
    category: 'drama',
    subtitle: 'Сценический конфликт, живой ритм речи, ремарки, единство пространства и подтекст',
    typicalVolume: '25 – 80 страниц',
    priorityCoreModules: ['mindset_idea', 'architecture', 'scene_blocks', 'characters', 'dialogue', 'style_clarity', 'syntax_rhythm', 'editing_5pass', 'feedback_critique'],
  },
  {
    id: 'poetry',
    title: 'Поэзия / Стихи / Верлибр',
    category: 'fiction',
    subtitle: 'Метр, ритм, строфика, метафора, звукопись, точный образ и свободный стих',
    typicalVolume: 'От миниатюры до поэмы и сборника',
    priorityCoreModules: ['mindset_idea', 'world_details', 'style_clarity', 'syntax_rhythm', 'pov_voice', 'editing_5pass', 'packaging_publishing'],
  },
  {
    id: 'game_comic',
    title: 'Сценарий игры / Визуальная новелла / Комикс',
    category: 'drama',
    subtitle: 'Нарративный дизайн, ветвящиеся выборы, лор-документы, раскадровка панелей и бабблы',
    typicalVolume: 'От выпуска комикса до RPG-скрипта',
    priorityCoreModules: ['mindset_idea', 'architecture', 'scene_blocks', 'characters', 'dialogue', 'world_details', 'editing_5pass', 'ketharune_workflow'],
  },
  {
    id: 'blog_media',
    title: 'Блог / Рассылка / Подкаст',
    category: 'media',
    subtitle: 'Удержание внимания с первой строки, сценарии выпусков, сторителлинг для веба и регулярность',
    typicalVolume: '400 – 2 500 слов',
    priorityCoreModules: ['mindset_idea', 'architecture', 'style_clarity', 'syntax_rhythm', 'pov_voice', 'research_facts', 'editing_5pass', 'packaging_publishing'],
  },
  {
    id: 'copy_tech',
    title: 'Копирайтинг / Деловые и технические тексты',
    category: 'nonfiction',
    subtitle: 'Оффер, JTBD, AIDA/PAS, инфостиль, кейсы, презентации и понятная документация',
    typicalVolume: '100 – 4 000 слов',
    priorityCoreModules: ['mindset_idea', 'architecture', 'style_clarity', 'syntax_rhythm', 'rhetoric_argumentation', 'research_facts', 'editing_5pass', 'packaging_publishing'],
  },
  {
    id: 'detective_thriller',
    title: 'Детектив / Триллер / Саспенс',
    category: 'fiction',
    subtitle: 'Честная игра, улики и ложные следы, паутина подозреваемых, допросы, саспенс и разоблачение',
    typicalVolume: '30 000 – 110 000 слов',
    priorityCoreModules: ['mindset_idea', 'architecture', 'scene_blocks', 'characters', 'dialogue', 'mystery_clue_craft', 'tension_suspense', 'narratology_focalization', 'psychology_subtext', 'editing_5pass'],
  },
  {
    id: 'interactive_rpg',
    title: 'Интерактивная история / RPG / Квесты',
    category: 'drama',
    subtitle: 'Ветвление и бутылочные горлышки, конечные автоматы, сторителлинг окружением и барки',
    typicalVolume: '15 000 – 250 000+ слов',
    priorityCoreModules: ['mindset_idea', 'architecture', 'scene_blocks', 'characters', 'dialogue', 'world_details', 'adaptation_series_craft', 'editing_5pass', 'ketharune_workflow'],
  },
];

export const ALL_CORE_MODULE_IDS: CoreModuleId[] = [
  'mindset_idea',
  'architecture',
  'scene_blocks',
  'characters',
  'dialogue',
  'world_details',
  'style_clarity',
  'syntax_rhythm',
  'pov_voice',
  'research_facts',
  'editing_5pass',
  'feedback_critique',
  'packaging_publishing',
  'ketharune_workflow',
  'psychology_subtext',
  'tension_suspense',
  'genre_tropes',
  'author_craft_career',
  'narratology_focalization',
  'rhetoric_argumentation',
  'comedy_irony_satire',
  'mystery_clue_craft',
  'poetry_prosody',
  'adaptation_series_craft',
];
