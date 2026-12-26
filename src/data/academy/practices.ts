import { runLocalProofreading, type LocalProofIssue } from '../../utils/spellcheckPro.ts';
import type {
  AcademyPractice,
  ClassifyMatchPractice,
  PracticeKind,
  RewriteSlotsPractice,
  SequenceOrderPractice,
  SpotErrorsPractice,
} from './types.ts';

export type PracticeSubmission =
  | { kind: 'spot_errors'; selectedIds: string[] }
  | { kind: 'sequence_order'; order: string[] }
  | { kind: 'classify_match'; assignments: Record<string, string> }
  | { kind: 'rewrite_slots'; choices: Record<string, number> };

export interface PracticeVerdictItem {
  id: string;
  label: string;
  status: 'correct' | 'wrong' | 'missed';
  userValue?: string;
  expectedValue?: string;
  explanation: string;
}

export interface PracticeEvaluation {
  practiceId: string;
  kind: PracticeKind;
  correct: number;
  total: number;
  percent: number;
  passed: boolean;
  items: PracticeVerdictItem[];
  summaryRule: string;
  moduleId: string;
  lessonId: string;
}

export interface DraftCriterion {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface LocalDraftEvaluation {
  wordCount: number;
  goalWords?: number;
  goalMet: boolean;
  sentenceCount: number;
  avgWordsPerSentence: number;
  rhythmNote: string;
  issues: LocalProofIssue[];
  checklistDone: number;
  checklistTotal: number;
  criteriaPassed: number;
  criteriaTotal: number;
  overallPassed: boolean;
  criteria: DraftCriterion[];
  lexicalDiversity: number;
  isSpamOrRepetitive: boolean;
  promptCoveragePct: number;
  scorePercent: number;
}

export const ACADEMY_PRACTICES: AcademyPractice[] = [
  // 1. SPOT ERRORS (8 practices) — find exact problem segments in a passage
  {
    id: 'prac-spot-filters',
    kind: 'spot_errors',
    moduleId: 'core-pov-voice',
    lessonId: 'm9-deep-pov',
    title: 'Снимите стекло: слова-фильтры восприятия',
    skillLabel: 'Глубокий POV',
    difficulty: 'base',
    instruction: 'Отметьте все фрагменты со словами-фильтрами восприятия, которые дистанцируют читателя от переживания героя. Чистые фразы не отмечайте.',
    passPercent: 75,
    summaryRule: 'В глубоком POV убирайте посредников «увидел, услышал, почувствовал, понял, что», если сам акт восприятия не является частью конфликта.',
    segments: [
      { id: 's1', text: 'Дверь за её спиной щёлкнула.', isError: false },
      {
        id: 's2',
        text: 'Анна почувствовала холод сквозняка',
        isError: true,
        reason: 'Фильтр «почувствовала» встаёт между читателем и телом героини.',
        fix: 'Холодный сквозняк лизнул щиколотки.',
      },
      { id: 's3', text: 'на щиколотках.', isError: false },
      { id: 's4', text: 'В коридоре пахло сырой штукатуркой.', isError: false },
      {
        id: 's5',
        text: 'Она увидела, что на подоконнике лежит чужой ключ',
        isError: true,
        reason: 'Фильтр «увидела, что» дублирует очевидное действие глаз героини.',
        fix: 'На подоконнике тускло блеснул чужой ключ.',
      },
      { id: 's6', text: 'с обмотанной изолентой головкой.', isError: false },
      {
        id: 's7',
        text: 'Анна сразу поняла, что кто-то был здесь совсем недавно.',
        isError: true,
        reason: 'Фильтр «поняла, что» пересказывает вывод вместо прямой мысли.',
        fix: 'Кто-то был здесь совсем недавно.',
      },
      { id: 's8', text: 'Она медленно подняла ладонь к замку.', isError: false },
    ],
  },
  {
    id: 'prac-spot-bureaucratese',
    kind: 'spot_errors',
    moduleId: 'core-style-clarity',
    lessonId: 'm7-bureaucratese-cliches',
    title: 'Охота на канцелярит и штампы',
    skillLabel: 'Ясность стиля',
    difficulty: 'base',
    instruction: 'Отметьте все фрагменты с канцеляритом, отглагольными существительными или пустыми штампами. Живые ясные части не трогайте.',
    passPercent: 75,
    summaryRule: 'Меняйте «осуществлять + существительное» на прямой глагол и вычёркивайте пустые вводные штампы.',
    segments: [
      {
        id: 's1',
        text: 'На сегодняшний день',
        isError: true,
        reason: 'Пустой речевой штамп вместо точного указания времени.',
        fix: 'Сейчас / В мае',
      },
      { id: 's2', text: 'библиотека работает до восьми вечера.', isError: false },
      {
        id: 's3',
        text: 'В рамках данного мероприятия',
        isError: true,
        reason: 'Канцелярская связка, утяжеляющая фразу.',
        fix: 'На встрече / В субботу',
      },
      {
        id: 's4',
        text: 'будет осуществлено проведение лекции',
        isError: true,
        reason: 'Два отглагольных слова вместо одного простого глагола.',
        fix: 'пройдёт лекция / прочтут лекцию',
      },
      { id: 's5', text: 'о редких картах XIX века.', isError: false },
      { id: 's6', text: 'Вход свободный, места у сцены займут первыми.', isError: false },
      {
        id: 's7',
        text: 'По всем вопросам просим производить обращение',
        isError: true,
        reason: 'Канцелярский оборот «производить обращение».',
        fix: 'Если есть вопросы, пишите',
      },
      { id: 's8', text: 'на почту редакции.', isError: false },
    ],
  },
  {
    id: 'prac-spot-spelling-pairs',
    kind: 'spot_errors',
    moduleId: 'core-editing-5pass',
    lessonId: 'm11-pass5-proofread',
    title: 'Коварные пары: -тся/-ться, надеть/одеть, компания/кампания',
    skillLabel: 'Финальная вычитка',
    difficulty: 'base',
    instruction: 'Найдите и отметьте все фрагменты с грамматической или лексической ошибкой.',
    passPercent: 75,
    summaryRule: 'Проверяйте «-тся/-ться» вопросом «что делает? / что делать?», «надеть» — что, «одеть» — кого, а «компания» (группа) ≠ «кампания» (акция).',
    segments: [
      { id: 's1', text: 'Перед выходом из дома', isError: false },
      {
        id: 's2',
        text: 'он решил одеть тёплое пальто.',
        isError: true,
        reason: 'Одевают кого-то, а вещь на себя надевают.',
        fix: 'он решил надеть тёплое пальто.',
      },
      { id: 's3', text: 'Ему хотелось как можно быстрее', isError: false },
      {
        id: 's4',
        text: 'добратся до редакции.',
        isError: true,
        reason: 'Инфинитив («что сделать?») всегда пишется с мягким знаком.',
        fix: 'добраться до редакции.',
      },
      { id: 's5', text: 'В этом месяце началась новая', isError: false },
      {
        id: 's6',
        text: 'рекламная компания книги.',
        isError: true,
        reason: 'Серия мероприятий по продвижению — «кампания» через «а».',
        fix: 'рекламная кампания книги.',
      },
      { id: 's7', text: 'Читатели уже оставляют первые отзывы.', isError: false },
    ],
  },
  {
    id: 'prac-spot-typography',
    kind: 'spot_errors',
    moduleId: 'core-editing-5pass',
    lessonId: 'm11-pass5-proofread',
    title: 'Чистая русская типографика',
    skillLabel: 'Корректура и вёрстка',
    difficulty: 'base',
    instruction: 'Отметьте все фрагменты с типографическими ошибками (неверные кавычки, дефис вместо тире, лишний пробел, отсутствие точки).',
    passPercent: 75,
    summaryRule: 'В русском тексте: кавычки «ёлочки», длинное тире «—» с пробелами, точка после сокращения «г.», без пробела перед точкой и запятой.',
    segments: [
      {
        id: 's1',
        text: 'Он открыл книгу "Северный мост"',
        isError: true,
        reason: 'Использованы машинописные кавычки вместо русских «ёлочек».',
        fix: 'Он открыл книгу «Северный мост»',
      },
      { id: 's2', text: 'и замер на третьей странице.', isError: false },
      {
        id: 's3',
        text: 'Издание - редкость',
        isError: true,
        reason: 'Вместо длинного тире стоит дефис.',
        fix: 'Издание — редкость',
      },
      {
        id: 's4',
        text: '1998 г без переизданий.',
        isError: true,
        reason: 'После сокращения «г.» обязательна точка.',
        fix: '1998 г. без переизданий.',
      },
      { id: 's5', text: 'Владелец лавки поднял голову:', isError: false },
      {
        id: 's6',
        text: '«Берёте , или положить обратно?»',
        isError: true,
        reason: 'Лишний пробел перед запятой.',
        fix: '«Берёте, или положить обратно?»',
      },
    ],
  },
  {
    id: 'prac-spot-telling',
    kind: 'spot_errors',
    moduleId: 'core-style-clarity',
    lessonId: 'm7-show-dont-tell',
    title: '«Рассказывай» вместо «показывай»',
    skillLabel: 'Показывай, а не рассказывай',
    difficulty: 'core',
    instruction: 'Отметьте все фрагменты, где автор лишь называет эмоцию или черту характера ярлыком, вместо того чтобы показать её через действие и деталь.',
    passPercent: 75,
    summaryRule: 'Названная эмоция («он был в ярости») сообщает факт; действие и физическая деталь заставляют читателя прожить его самому.',
    segments: [
      {
        id: 's1',
        text: 'Игорь был очень нервным человеком.',
        isError: true,
        reason: 'Прямой авторский ярлык вместо сценического проявления.',
        fix: 'Игорь трижды проверил, защёлкнут ли портфель, и снова поправил галстук.',
      },
      { id: 's2', text: 'Он подошёл к окну и постучал ногтем по стеклу.', isError: false },
      {
        id: 's3',
        text: 'Его жена Ольга была злой и уставшей.',
        isError: true,
        reason: 'Оба состояния названы в лоб, без поведения и голоса.',
        fix: 'Ольга с силой поставила чашку на блюдце — чай плеснул на скатерть.',
      },
      { id: 's4', text: 'Она сняла очки и долго растирала переносицу.', isError: false },
      {
        id: 's5',
        text: 'В комнате сразу стало понятно, что они давно поссорились.',
        isError: true,
        reason: 'Автор разжёвывает вывод вместо подтекста.',
        fix: 'На столе стояла одна тарелка и остывшая сковорода.',
      },
    ],
  },
  {
    id: 'prac-spot-info-dump',
    kind: 'spot_errors',
    moduleId: 'core-world',
    lessonId: 'm6-iceberg-worldbuilding',
    title: 'Инфодамп в открывающей сцене',
    skillLabel: 'Айсберг миростроения',
    difficulty: 'core',
    instruction: 'Отметьте все фрагменты, где действие сцены обрывается ради энциклопедической справки о мире.',
    passPercent: 75,
    summaryRule: 'Вводите устройство мира через действие и конфликт сцены. История города за 200 лет подождёт.',
    segments: [
      { id: 's1', text: 'Караван въехал в западные ворота до заката.', isError: false },
      {
        id: 's2',
        text: 'Эти ворота были возведены в 312 году третьей династией после реформы торговых гильдий и трёхлетней осады, описанной в Кодексе Севера.',
        isError: true,
        reason: 'Справочный абзац тормозит сцену и не нужен для текущего конфликта.',
        fix: 'Дать максимум одну деталь следов осады в камне.',
      },
      { id: 's3', text: 'Стражник сунул факел под брезент и нахмурился.', isError: false },
      {
        id: 's4',
        text: 'Налоговая система империи делилась на семь разрядов пошлин, причём соль и медь относились к четвёртой группе с сезонным коэффициентом.',
        isError: true,
        reason: 'Учебниковая лекция об экономике разрывает напряжение досмотра.',
        fix: 'Показать пошлину через реплику стражника и спор о монетах.',
      },
      { id: 's5', text: '«Где печать с моста? Без неё груз останется здесь».', isError: false },
    ],
  },
  {
    id: 'prac-spot-dialogue-as-you-know',
    kind: 'spot_errors',
    moduleId: 'core-dialogue',
    lessonId: 'm5-subtext',
    title: 'Искусственная экспозиция в диалоге',
    skillLabel: 'Живой диалог',
    difficulty: 'core',
    instruction: 'Отметьте все реплики, где герои неестественно пересказывают друг другу то, что оба и так отлично знают.',
    passPercent: 75,
    summaryRule: 'Герои никогда не объясняют друг другу общую биографию ради читателя. Экспозиция звучит живо только в споре или при новом персонаже.',
    segments: [
      {
        id: 's1',
        text: '«Как ты знаешь, брат, наш отец умер пять лет назад и оставил нам этот завод».',
        isError: true,
        reason: 'Классический штамп «как ты знаешь»: брат не может этого не знать.',
        fix: '«Пять лет прошло, а ты до сих пор боишься зайти в его кабинет».',
      },
      { id: 's2', text: '«Заткнись. Подписывай бумаги и уходи».', isError: false },
      {
        id: 's3',
        text: '«Поскольку я твой адвокат уже десять лет и специализируюсь на морском праве, я советую подождать».',
        isError: true,
        reason: 'Персонаж зачитывает собственное резюме собеседнику.',
        fix: '«Я вытаскивал твой флот и не из таких ям. Подожди до утра».',
      },
      { id: 's4', text: '«Утром судно уже выйдет из порта».', isError: false },
    ],
  },
  {
    id: 'prac-spot-weak-verbs',
    kind: 'spot_errors',
    moduleId: 'core-style-clarity',
    lessonId: 'm7-verbs-adjectives',
    title: 'Слабые глаголы и подпорки-наречия',
    skillLabel: 'Сила глагола',
    difficulty: 'core',
    instruction: 'Отметьте все сочетания слабого глагола с наречием-костылём, которые лучше заменить одним точным глаголом.',
    passPercent: 75,
    summaryRule: 'Один точный глагол («прошмыгнул», «прошептал», «врезался») сильнее пары «слабый глагол + наречие».',
    segments: [
      {
        id: 's1',
        text: 'Она очень быстро побежала',
        isError: true,
        reason: '«Очень быстро побежала» слабее точного глагола.',
        fix: 'Она рванула / помчалась',
      },
      { id: 's2', text: 'к перрону, сжимая билет в кулаке.', isError: false },
      {
        id: 's3',
        text: 'Дежурный громко и зло сказал:',
        isError: true,
        reason: 'Пара наречий подменяет сильный глагол речи.',
        fix: 'Дежурный рявкнул / отрезал:',
      },
      { id: 's4', text: '«Посадка окончена!»', isError: false },
      {
        id: 's5',
        text: 'Но дверь уже медленно закрывалась',
        isError: true,
        reason: 'Можно заменить более точным действием («поползла», «схлопнулась»).',
        fix: 'Но створки уже сползались',
      },
      { id: 's6', text: 'перед самым её носом.', isError: false },
    ],
  },

  // 2. SEQUENCE ORDER (8 practices) — restore exact canonical sequence
  {
    id: 'prac-seq-editing-5pass',
    kind: 'sequence_order',
    moduleId: 'core-editing-5pass',
    lessonId: 'm11-pass1-structure',
    title: 'Порядок 5-проходной редактуры',
    skillLabel: 'Редактура',
    difficulty: 'base',
    instruction: 'Расставьте этапы редактуры от крупного к мелкому. Полировать запятые в сцене, которую потом придётся вырезать, — потеря времени.',
    passPercent: 80,
    summaryRule: 'Золотой порядок редактуры: пауза → структура → логика и факты → сцены и диалоги → стиль/ритм → финальная корректура.',
    items: [
      { id: 'e1', text: 'Охлаждение (пауза перед чтением)', explanation: 'Снимает «эффект замыленного глаза».' },
      { id: 'e2', text: 'Структура и арки (целые главы и линии)', explanation: 'Сначала решается судьба крупных блоков.' },
      { id: 'e3', text: 'Логика, хронология и фактчекинг', explanation: 'Устраняются нестыковки времени, имён и данных.' },
      { id: 'e4', text: 'Сцены, темп и диалоги', explanation: 'Оттачиваются конфликты, цели и подтекст внутри сцен.' },
      { id: 'e5', text: 'Линейная правка: стиль, ритм, глаголы', explanation: 'Убираются вода, повторы и канцелярит.' },
      { id: 'e6', text: 'Корректура: орфография, пунктуация, типографика', explanation: 'Проводится строго последней, после всех смысловых правок.' },
    ],
    correctOrder: ['e1', 'e2', 'e3', 'e4', 'e5', 'e6'],
  },
  {
    id: 'prac-seq-scene-anatomy',
    kind: 'sequence_order',
    moduleId: 'core-scenes',
    lessonId: 'm3-scene-anatomy',
    title: 'Анатомия драматической сцены (Action)',
    skillLabel: 'Построение сцены',
    difficulty: 'base',
    instruction: 'Соберите классическую последовательность элементов активной сцены (Свейн / Бикхэм).',
    passPercent: 75,
    summaryRule: 'Сцена действия работает как пружина: цель → конфликт → исход (часто «да, но…» или «нет, и к тому же…») → эмоциональная реакция.',
    items: [
      { id: 'a1', text: 'Цель героя в этой сцене (конкретная и достижимая сейчас)', explanation: 'Без цели у сцены нет направления и напряжения.' },
      { id: 'a2', text: 'Конфликт и препятствия (силы, мешающие достичь цели)', explanation: 'Ставки растут, когда сопротивление усиливается.' },
      { id: 'a3', text: 'Исход / поворот («нет, и хуже» или «да, но»)', explanation: 'Простой успех гасит сюжет; осложнение толкает историю вперёд.' },
      { id: 'a4', text: 'Реакция и новое решение (переход в связку)', explanation: 'Показывает цену поворота и запускает следующую цель.' },
    ],
    correctOrder: ['a1', 'a2', 'a3', 'a4'],
  },
  {
    id: 'prac-seq-imrad',
    kind: 'sequence_order',
    moduleId: 'fmt-nonfiction-academic',
    lessonId: 'fna-imrad-academic',
    title: 'Научная статья: структура IMRAD',
    skillLabel: 'Академическое письмо',
    difficulty: 'base',
    instruction: 'Расставьте обязательные разделы научной публикации стандарта IMRAD в правильном порядке.',
    passPercent: 80,
    summaryRule: 'IMRAD: Introduction (зачем) → Methods (как) → Results (что нашли) → And → Discussion (что это значит).',
    items: [
      { id: 'i1', text: 'Введение (Introduction): проблема, контекст, вопрос исследования', explanation: 'Объясняет, почему задача важна и чего не хватает в литературе.' },
      { id: 'i2', text: 'Методы (Methods): выборка, инструменты, протокол эксперимента', explanation: 'Даёт возможность другим исследователям проверить и повторить работу.' },
      { id: 'i3', text: 'Результаты (Results): объективные данные, таблицы, статистика', explanation: 'Фиксирует находки без преждевременных интерпретаций.' },
      { id: 'i4', text: 'Обсуждение (Discussion): смысл данных, ограничения, выводы', explanation: 'Связывает результаты с гипотезой и прежними исследованиями.' },
    ],
    correctOrder: ['i1', 'i2', 'i3', 'i4'],
  },
  {
    id: 'prac-seq-minto',
    kind: 'sequence_order',
    moduleId: 'fmt-nonfiction-academic',
    lessonId: 'fna-minto-thesis',
    title: 'Пирамида Минто (ответа вперёд)',
    skillLabel: 'Деловая и аналитическая логика',
    difficulty: 'core',
    instruction: 'Постройте аргументацию по принципу пирамиды Барбары Минто: сначала главный вывод, затем опора.',
    passPercent: 75,
    summaryRule: 'В отличие от детектива, аналитический текст открывается главным ответом, а затем раскрывает ключевые аргументы и факты.',
    items: [
      { id: 'm1', text: 'Главный вывод / рекомендация (одно точное предложение)', explanation: 'Читатель сразу понимает позицию автора.' },
      { id: 'm2', text: 'Группы ключевых аргументов (3–4 независимые причины)', explanation: 'Поддерживают вывод логически и не дублируют друг друга.' },
      { id: 'm3', text: 'Доказательства, цифры, кейсы и первоисточники', explanation: 'Подтверждают каждый аргумент проверяемыми фактами.' },
      { id: 'm4', text: 'Конкретный следующий шаг или вывод о применении', explanation: 'Переводит понимание в действие.' },
    ],
    correctOrder: ['m1', 'm2', 'm3', 'm4'],
  },
  {
    id: 'prac-seq-magazine-lead',
    kind: 'sequence_order',
    moduleId: 'fmt-magazine-article',
    lessonId: 'fm-lead-nutgraf',
    title: 'Композиция журнального лонгрида',
    skillLabel: 'Журналистика',
    difficulty: 'core',
    instruction: 'Расставьте элементы начала и развития сильного журнального очерка (Feature Article).',
    passPercent: 75,
    summaryRule: 'Лид-сцена цепляет живым образом, нут-граф объясняет масштаб темы, тело развивает конфликт и голоса, финал возвращает к смыслу.',
    items: [
      { id: 'f1', text: 'Лид (сцена, деталь или парадокс, включающий читателя)', explanation: 'Вводит в историю за 1–2 абзаца.' },
      { id: 'f2', text: 'Нут-граф (почему эта история важна прямо сейчас)', explanation: 'Отвечает на вопрос читателя «зачем мне это читать?».' },
      { id: 'f3', text: 'Основной корпус: голоса, конфликты, данные, хронология', explanation: 'Раскрывает тему через живые истории и доказательства.' },
      { id: 'f4', text: 'Кольцевой финал (точная деталь или резонансная цитата)', explanation: 'Оставляет послевкусие и замыкает смысл.' },
    ],
    correctOrder: ['f1', 'f2', 'f3', 'f4'],
  },
  {
    id: 'prac-seq-pas',
    kind: 'sequence_order',
    moduleId: 'fmt-copy-tech',
    lessonId: 'fct-frameworks-cases',
    title: 'Копирайтинг: логика PAS',
    skillLabel: 'Коммерческий текст',
    difficulty: 'base',
    instruction: 'Соберите последовательность формулы PAS (Problem — Agitate — Solve) в правильном порядке.',
    passPercent: 75,
    summaryRule: 'PAS работает через честную эмпатию: назвать проблему → показать её реальную цену → предложить решение и шаг.',
    items: [
      { id: 'p1', text: 'Problem — точно назвать конкретную боль читателя', explanation: 'Читатель узнаёт свою ситуацию.' },
      { id: 'p2', text: 'Agitate — показать последствия, если ничего не менять', explanation: 'Усиливает значимость решения через факты, а не страх.' },
      { id: 'p3', text: 'Solve — предложить ясное решение и доказательство', explanation: 'Снимает проблему и показывает результат.' },
      { id: 'p4', text: 'Призыв к простому следующему шагу (CTA)', explanation: 'Объясняет, что конкретно сделать сейчас.' },
    ],
    correctOrder: ['p1', 'p2', 'p3', 'p4'],
  },
  {
    id: 'prac-seq-three-act',
    kind: 'sequence_order',
    moduleId: 'core-architecture',
    lessonId: 'm2-structures-map',
    title: 'Поворотные точки трёхактной структуры',
    skillLabel: 'Архитектура сюжета',
    difficulty: 'base',
    instruction: 'Расставьте ключевые опоры классического сюжета от завязки до развязки.',
    passPercent: 80,
    summaryRule: 'Завязка ломает статус-кво → порог 1-го акта запускает путь → середина меняет ставки → кризис ведёт к кульминации и развязке.',
    items: [
      { id: 't1', text: 'Побуждающее происшествие (Inciting Incident)', explanation: 'Нарушает привычный мир героя.' },
      { id: 't2', text: 'Поворот 1-го акта (переход в новый мир / необратимое решение)', explanation: 'Герой больше не может просто остаться дома.' },
      { id: 't3', text: 'Мидпоинт (ложная победа или поражение, смена ставок)', explanation: 'Середина сюжета переворачивает план героя.' },
      { id: 't4', text: 'Момент «всё потеряно» (тёмная ночь души)', explanation: 'Кажется, что цель недостижима и старый метод не работает.' },
      { id: 't5', text: 'Кульминация (главный выбор и решающее столкновение)', explanation: 'Даёт ответ на драматический вопрос истории.' },
      { id: 't6', text: 'Развязка (новый баланс мира)', explanation: 'Показывает, как изменились герой и его жизнь.' },
    ],
    correctOrder: ['t1', 't2', 't3', 't4', 't5', 't6'],
  },
  {
    id: 'prac-seq-story-spine',
    kind: 'sequence_order',
    moduleId: 'core-architecture',
    lessonId: 'm2-conflict-engine',
    title: 'Хребет истории (Story Spine)',
    skillLabel: 'Движок истории',
    difficulty: 'base',
    instruction: 'Расставьте причинно-следственные связки «хребта истории» (Кен Адамс / Pixar), чтобы события вытекали друг из друга.',
    passPercent: 80,
    summaryRule: 'Сильная история строится не на «и потом», а на «поэтому» и «но».',
    items: [
      { id: 'st1', text: 'Однажды жил-был… (исходный порядок мира)', explanation: 'Задаёт норму, которую скоро нарушит конфликт.' },
      { id: 'st2', text: 'Каждый день… (привычка и рутина)', explanation: 'Показывает, что герой ценит и чего ему не хватает.' },
      { id: 'st3', text: 'Но однажды… (толчок сюжета)', explanation: 'Разрушает рутину.' },
      { id: 'st4', text: 'Поэтому… (серия попыток и последствий)', explanation: 'Причинно-следственная цепь эскалации.' },
      { id: 'st5', text: 'И наконец… (решающий поворот / кульминация)', explanation: 'Разрешает главный конфликт.' },
      { id: 'st6', text: 'И с тех пор… (новый порядок)', explanation: 'Фиксирует перемену.' },
    ],
    correctOrder: ['st1', 'st2', 'st3', 'st4', 'st5', 'st6'],
  },

  // 3. CLASSIFY MATCH (8 practices) — sort cards into exact objective buckets
  {
    id: 'prac-cls-sources',
    kind: 'classify_match',
    moduleId: 'core-research-facts',
    lessonId: 'm10-sources-hierarchy',
    title: 'Иерархия источников информации',
    skillLabel: 'Фактчекинг',
    difficulty: 'base',
    instruction: 'Распределите каждый пример по его уровню надёжности: первичный, вторичный или ненадёжный/пересказ.',
    passPercent: 75,
    summaryRule: 'Цитируйте первичный источник (исследование, закон, протокол, запись). Пересказы в блогах проверяйте до оригинала.',
    categories: [
      { id: 'primary', label: 'Первичный', description: 'Оригинальные данные, документы, свидетельства' },
      { id: 'secondary', label: 'Вторичный', description: 'Обзор или анализ с проверяемыми ссылками' },
      { id: 'unreliable', label: 'Ненадёжный', description: 'Слухи, посты без ссылок, искажённый пересказ' },
    ],
    items: [
      { id: 'c1', text: 'Официальный текст закона на государственном портале', correctCategoryId: 'primary', explanation: 'Юридический первоисточник.' },
      { id: 'c2', text: 'Рецензируемый метаанализ 40 исследований с библиографией', correctCategoryId: 'secondary', explanation: 'Обобщает и оценивает первичные работы.' },
      { id: 'c3', text: 'Скриншот из соцсети без даты и ссылки на автора', correctCategoryId: 'unreliable', explanation: 'Легко подделать или вырвать из контекста.' },
      { id: 'c4', text: 'Аудиозапись собственного интервью с очевидцем события', correctCategoryId: 'primary', explanation: 'Прямое свидетельство из первых рук.' },
      { id: 'c5', text: 'Пост «учёные доказали…» без названия журнала и года', correctCategoryId: 'unreliable', explanation: 'Нельзя проверить выборку и методологию.' },
      { id: 'c6', text: 'Научно-популярная статья со ссылками на все первоисточники', correctCategoryId: 'secondary', explanation: 'Качественный разбор, но ключевые цифры стоит сверить по ссылкам.' },
    ],
  },
  {
    id: 'prac-cls-pov',
    kind: 'classify_match',
    moduleId: 'core-pov-voice',
    lessonId: 'm9-pov-types',
    title: 'Определение точки зрения (POV)',
    skillLabel: 'Точка зрения',
    difficulty: 'base',
    instruction: 'Соотнесите каждый отрывок с точной повествовательной дистанцией.',
    passPercent: 75,
    summaryRule: 'Различайте 1-е лицо («я»), 3-е ограниченное (голова одного героя) и 3-е всеведущее (доступ к мыслям разных героев).',
    categories: [
      { id: 'first', label: '1-е лицо', description: 'Рассказ от «я» участника событий' },
      { id: 'third_lim', label: '3-е ограниченное', description: 'Только восприятие и мысли одного героя' },
      { id: 'third_omni', label: '3-е всеведущее', description: 'Знает мысли разных героев и будущее' },
    ],
    items: [
      { id: 'p1', text: 'Я потянул за ручку, но дверь не поддалась. Сердце стучало в горле.', correctCategoryId: 'first', explanation: 'Повествование ведётся от местоимения «я».' },
      { id: 'p2', text: 'Дмитрий не видел, что у него за спиной творится. Он лишь прислушивался к шагам.', correctCategoryId: 'third_lim', explanation: 'Камера ограничена восприятием одного Дмитрия.' },
      { id: 'p3', text: 'Ни один из них не знал, что через год они встретятся в Лиссабоне.', correctCategoryId: 'third_omni', explanation: 'Рассказчик знает будущее и видит обоих со стороны.' },
      { id: 'p4', text: 'Ольга злилась на мужа, а он в этот же миг тайком мечтал о доме в горах.', correctCategoryId: 'third_omni', explanation: 'Одновременный доступ к мыслям двух героев.' },
      { id: 'p5', text: 'Ладонь вспотела. Кира уставилась на конверт, гадая, чья это печать.', correctCategoryId: 'third_lim', explanation: 'Доступ только к ощущениям и догадкам Киры.' },
      { id: 'p6', text: 'В тот вечер я впервые соврал человеку, которому доверял больше всех.', correctCategoryId: 'first', explanation: 'Личная ретроспектива от «я».' },
    ],
  },
  {
    id: 'prac-cls-suspense-surprise',
    kind: 'classify_match',
    moduleId: 'core-tension-suspense',
    lessonId: 'm16-suspense-vs-surprise',
    title: 'Саспенс, сюрприз или драматическая ирония',
    skillLabel: 'Напряжение',
    difficulty: 'core',
    instruction: 'По знаменитому принципу Хичкока распределите ситуации по типу напряжения.',
    passPercent: 75,
    summaryRule: 'Сюрприз — внезапный удар на секунды. Саспенс и драматическая ирония — когда читатель знает опасность раньше героя.',
    categories: [
      { id: 'suspense', label: 'Саспенс', description: 'Тревожное ожидание известной угрозы' },
      { id: 'surprise', label: 'Сюрприз', description: 'Неожиданный резкий поворот без предупреждения' },
      { id: 'irony', label: 'Драматическая ирония', description: 'Читатель знает важный факт, скрытый от героя' },
    ],
    items: [
      { id: 'sp1', text: 'Читатель знает, что под столом тикает бомба, а герои мирно спорят о погоде.', correctCategoryId: 'suspense', explanation: 'Классический пример Хичкока: опасность видна зрителю и тянет время.' },
      { id: 'sp2', text: 'Двое пьют чай, и вдруг без всяких намёков стол взрывается.', correctCategoryId: 'surprise', explanation: 'Неожиданный шок без предварительного накопления тревоги.' },
      { id: 'sp3', text: 'Героиня клянётся, что доверяет брату, хотя читатель видел, как он отдал ключи врагу.', correctCategoryId: 'irony', explanation: 'Разница знаний между читателем и персонажем.' },
      { id: 'sp4', text: 'Капли воды падают всё ближе к открытой проводке, пока механик тянется к рычагу.', correctCategoryId: 'suspense', explanation: 'Зримое приближение угрозы держит в напряжении.' },
      { id: 'sp5', text: 'На последней странице письма герой узнаёт, что его наставник и был заказчиком.', correctCategoryId: 'surprise', explanation: 'Резкое раскрытие скрытого факта.' },
      { id: 'sp6', text: 'Гость хвалит «замечательное вино», не зная (как знает читатель), что бокал отравлен.', correctCategoryId: 'irony', explanation: 'Наивная похвала на фоне знания читателя.' },
    ],
  },
  {
    id: 'prac-cls-feedback',
    kind: 'classify_match',
    moduleId: 'core-feedback-critique',
    lessonId: 'm12-symptom-vs-diagnosis',
    title: 'Симптом читателя vs навязанный диагноз',
    skillLabel: 'Работа с обратной связью',
    difficulty: 'core',
    instruction: 'Отделите полезный читательский симптом (ощущение при чтении) от навязанного рецепта («сделай так-то») и вкусовщины.',
    passPercent: 75,
    summaryRule: 'Читатели почти всегда правы в том, ГДЕ им стало скучно или непонятно (симптом), но редко правы в том, КАК это переписать (рецепт).',
    categories: [
      { id: 'symptom', label: 'Симптом (ценно)', description: 'Честная реакция и место сбоя' },
      { id: 'prescription', label: 'Рецепт (проверяйте сами)', description: 'Предложение переписать сюжет под вкус читателя' },
      { id: 'taste', label: 'Вкусовщина', description: 'Общее «не мой жанр» без разбора текста' },
    ],
    items: [
      { id: 'fb1', text: '«На 14-й странице я перестал понимать, кто из героев стоит у двери».', correctCategoryId: 'symptom', explanation: 'Конкретное место потери ориентации.' },
      { id: 'fb2', text: '«Убей главного злодея уже в третьей главе и добавь любовную линию».', correctCategoryId: 'prescription', explanation: 'Навязанное сюжетное решение вместо анализа корня проблемы.' },
      { id: 'fb3', text: '«Я вообще не люблю фантастику, поэтому мне не зашло».', correctCategoryId: 'taste', explanation: 'Личное жанровое предпочтение.' },
      { id: 'fb4', text: '«В середине главы диалог показался мне слишком длинным — я начал пролистывать».', correctCategoryId: 'symptom', explanation: 'Точный сигнал о провисании темпа.' },
      { id: 'fb5', text: '«Замени все описания природы короткими шутками».', correctCategoryId: 'prescription', explanation: 'Попытка переделать тон автора под чужую привычку.' },
      { id: 'fb6', text: '«Не поверил, что капитан так легко отдал ключи незнакомцу».', correctCategoryId: 'symptom', explanation: 'Указание на сбой мотивации.' },
    ],
  },
  {
    id: 'prac-cls-want-need-flaw',
    kind: 'classify_match',
    moduleId: 'core-characters',
    lessonId: 'm4-want-need-flaw',
    title: 'Хочет (Want), Нужно (Need) и Изъян (Flaw)',
    skillLabel: 'Арка персонажа',
    difficulty: 'base',
    instruction: 'Классифицируйте элементы внутреннего двигателя персонажа.',
    passPercent: 75,
    summaryRule: 'Want — внешняя цель истории. Need — внутренний урок. Flaw/Lie — ложное убеждение, мешающее герою расти.',
    categories: [
      { id: 'want', label: 'Внешняя цель (Want)', description: 'Конкретный измеримый приз в сюжете' },
      { id: 'need', label: 'Внутренняя потребность (Need)', description: 'Психологический урок, который меняет героя' },
      { id: 'flaw', label: 'Изъян / Ложь (Flaw)', description: 'Заблуждение или страх, мешающий росту' },
    ],
    items: [
      { id: 'w1', text: 'Выиграть городской турнир и забрать кубок.', correctCategoryId: 'want', explanation: 'Конкретная внешняя цель.' },
      { id: 'w2', text: 'Научиться просить о помощи и доверять команде.', correctCategoryId: 'need', explanation: 'Внутренняя перемена для здоровой арки.' },
      { id: 'w3', text: 'Убеждён, что «слабость — приговор, рассчитывать можно только на себя».', correctCategoryId: 'flaw', explanation: 'Ложное убеждение, порождающее конфликты.' },
      { id: 'w4', text: 'Найти украденные чертежи до приезда комиссии.', correctCategoryId: 'want', explanation: 'Измеримая цель со сроком.' },
      { id: 'w5', text: 'Принять потерю отца и перестать убегать от прошлого.', correctCategoryId: 'need', explanation: 'Глубинная внутренняя потребность.' },
      { id: 'w6', text: 'Панически боится критики и поэтому скрывает правду.', correctCategoryId: 'flaw', explanation: 'Защитный дефект характера.' },
    ],
  },
  {
    id: 'prac-cls-dialogue-tags',
    kind: 'classify_match',
    moduleId: 'core-dialogue',
    lessonId: 'm5-tags-beats',
    title: 'Теги речи vs действия-биты',
    skillLabel: 'Оформление диалогов',
    difficulty: 'base',
    instruction: 'Распределите фразы после реплик на нейтральные теги, театральные теги-наречия и живые действия-биты.',
    passPercent: 75,
    summaryRule: 'Опирайтесь на незаметное «сказал/спросила» и действия-биты. Избегайте «вскричал гневно» и «прошипела с ядом».',
    categories: [
      { id: 'neutral', label: 'Нейтральный тег', description: 'Незаметная маркировка говорящего' },
      { id: 'melodrama', label: 'Перегруженный тег', description: 'Лишний глагол/наречие, дублирующее реплику' },
      { id: 'beat', label: 'Действие-бит', description: 'Физический жест вместо тега речи' },
    ],
    items: [
      { id: 'd1', text: '— Пойдём, — сказала она.', correctCategoryId: 'neutral', explanation: 'Читается мгновенно и не отвлекает.' },
      { id: 'd2', text: '— Убирайся! — гневно и яростно воскликнул он.', correctCategoryId: 'melodrama', explanation: 'Восклицательный знак и слова уже несут ярость.' },
      { id: 'd3', text: '— Я не помню. — Она отвела взгляд и стряхнула крошку со скатерти.', correctCategoryId: 'beat', explanation: 'Жест показывает ложь или тревогу без ярлыка.' },
      { id: 'd4', text: '— Это правда? — спросил Марк.', correctCategoryId: 'neutral', explanation: 'Стандартный чистый тег.' },
      { id: 'd5', text: '— Конечно, — ехидно усмехнулась и процедила сквозь зубы Вера.', correctCategoryId: 'melodrama', explanation: 'Нагромождение оценок вместо подтекста.' },
      { id: 'd6', text: '— Закрой окно. — Отец звякнул ложечкой о край стакана.', correctCategoryId: 'beat', explanation: 'Действие задаёт ритм паузы.' },
    ],
  },
  {
    id: 'prac-cls-punctuation-rhythm',
    kind: 'classify_match',
    moduleId: 'core-syntax-rhythm',
    lessonId: 'm8-punctuation-pacing',
    title: 'Темп текста: короткие vs длинные фразы',
    skillLabel: 'Синтаксис и ритм',
    difficulty: 'core',
    instruction: 'Выберите оптимальный синтаксический ритм для каждой сценической задачи.',
    passPercent: 75,
    summaryRule: 'Короткие рублёные фразы ускоряют темп и бьют по нервам; длинные плавные конструкции замедляют время и создают глубину.',
    categories: [
      { id: 'short', label: 'Короткие рублёные', description: 'Скорость, удар, тревога, экшен' },
      { id: 'long', label: 'Длинные плавные', description: 'Атмосфера, рефлексия, усталость, масштаб' },
      { id: 'mixed', label: 'Контраст (длинные + удар)', description: 'Разбег и резкая смысловая точка' },
    ],
    items: [
      { id: 'r1', text: 'Погоня по крышам в последние секунды перед обвалом.', correctCategoryId: 'short', explanation: 'Передаёт прерывистое дыхание и скорость.' },
      { id: 'r2', text: 'Воспоминание о детском лете в сонном приморском доме.', correctCategoryId: 'long', explanation: 'Плавный синтаксис убаюкивает и тянет время.' },
      { id: 'r3', text: 'Длинная подготовка к экзамену и внезапный провал из-за одной строчки.', correctCategoryId: 'mixed', explanation: 'Контрастная короткая фраза подчёркивает удар.' },
      { id: 'r4', text: 'Острый обмен короткими репликами во время ссоры.', correctCategoryId: 'short', explanation: 'Режет воздух и держит напряжение.' },
      { id: 'r5', text: 'Медленная панорама осенней степи на закате.', correctCategoryId: 'long', explanation: 'Позволяет глазу читателя задержаться.' },
      { id: 'r6', text: 'Целый абзац спокойного описания дома, завершённый словом «Пусто».', correctCategoryId: 'mixed', explanation: 'Эффект резкой остановки.' },
    ],
  },
  {
    id: 'prac-cls-jtbd',
    kind: 'classify_match',
    moduleId: 'fmt-copy-tech',
    lessonId: 'fct-jtbd-offer',
    title: 'Характеристика продукта vs выгода для читателя',
    skillLabel: 'Копирайтинг (JTBD)',
    difficulty: 'base',
    instruction: 'Разделите утверждения о продукте на сухую характеристику, абстрактный штамп и понятный сценарий пользы.',
    passPercent: 75,
    summaryRule: 'Клиенты покупают не «инновационный гибкий инструмент», а конкретный результат: сэкономить время, убрать ошибку, завершить задачу.',
    categories: [
      { id: 'feature', label: 'Характеристика', description: 'Технический параметр без контекста пользы' },
      { id: 'fluff', label: 'Пустой штамп', description: 'Оценочное прилагательное без доказательства' },
      { id: 'benefit', label: 'Сценарий пользы (JTBD)', description: 'Конкретная задача, которую решает продукт' },
    ],
    items: [
      { id: 'j1', text: '«Вес корпуса — 920 граммов».', correctCategoryId: 'feature', explanation: 'Объективный параметр, но без связи с жизнью.' },
      { id: 'j2', text: '«Уникальная инновационная система премиум-класса».', correctCategoryId: 'fluff', explanation: 'Нельзя проверить, не говорит ничего конкретного.' },
      { id: 'j3', text: '«Не устанете нести в рюкзаке весь день по дороге из университета в офис».', correctCategoryId: 'benefit', explanation: 'Прямой сценарий пользы для человека.' },
      { id: 'j4', text: '«Автосохранение каждые 30 секунд в локальную папку».', correctCategoryId: 'feature', explanation: 'Техническое описание функции.' },
      { id: 'j5', text: '«Даже если отключат свет, не потеряете ни одного абзаца главы».', correctCategoryId: 'benefit', explanation: 'Показывает снятие реального страха автора.' },
      { id: 'j6', text: '«Мы — динамично развивающаяся команда лидеров рынка».', correctCategoryId: 'fluff', explanation: 'Канцелярское самовосхваление.' },
    ],
  },

  // 4. REWRITE SLOTS (8 practices) — pick the single objectively best edit
  {
    id: 'prac-rw-active-verb',
    kind: 'rewrite_slots',
    moduleId: 'core-style-clarity',
    lessonId: 'm7-bureaucratese-cliches',
    title: 'Перепишите в живой активный глагол',
    skillLabel: 'Инфостиль',
    difficulty: 'base',
    instruction: 'Выберите наиболее точный и ясный вариант для каждого пропуска.',
    passPercent: 75,
    summaryRule: 'Активный глагол («исправили», «согласовали», «предупредил») короче, яснее и живее канцелярских связок.',
    slots: [
      {
        id: 'sl1',
        before: 'Редакция',
        options: [
          'осуществила внесение исправлений в',
          'исправила',
          'произвела корректировочные действия над',
        ],
        correctIndex: 1,
        after: 'вторую главу до сдачи в печать.',
        explanation: 'Одно точное слово вместо цепочки отглагольных существительных.',
      },
      {
        id: 'sl2',
        before: 'Курьер заранее',
        options: [
          'проинформировал о факте прибытия',
          'оказал информационное сопровождение относительно приезда',
          'предупредил, что приедет через десять минут',
        ],
        correctIndex: 2,
        after: '.',
        explanation: 'Сразу понятны действие и время без бюрократической оболочки.',
      },
      {
        id: 'sl3',
        before: 'Авторы',
        options: [
          'провели процесс подписания',
          'подписали',
          'приступили к реализации подписания',
        ],
        correctIndex: 1,
        after: 'договор с издательством в пятницу.',
        explanation: 'Прямой глагол не теряет смысл и экономит четыре слова.',
      },
    ],
  },
  {
    id: 'prac-rw-deep-pov',
    kind: 'rewrite_slots',
    moduleId: 'core-pov-voice',
    lessonId: 'm9-deep-pov',
    title: 'Уберите дистанцию в сцене',
    skillLabel: 'Глубокий POV',
    difficulty: 'base',
    instruction: 'Выберите вариант, который точнее всего погружает читателя в момент без слов-фильтров.',
    passPercent: 75,
    summaryRule: 'Показывайте само явление (дым, звонок, холод), а не сообщение о том, что герой его заметил.',
    slots: [
      {
        id: 'sl1',
        before: 'На лестнице',
        options: [
          'он услышал, как заскрипела третья ступенька',
          'заскрипела третья ступенька',
          'ему показалось, что его уши уловили скрип ступеньки',
        ],
        correctIndex: 1,
        after: '. Кто-то поднимался в темноте.',
        explanation: 'Убран фильтр «услышал, как» — звук бьёт напрямую.',
      },
      {
        id: 'sl2',
        before: 'Лена отдёрнула руку:',
        options: [
          'чайник был горячим, и она это почувствовала',
          'у неё возникло ощущение жара от чайника',
          'жестяной бок обжёг пальцы',
        ],
        correctIndex: 2,
        after: '.',
        explanation: 'Физический контакт заменяет отстранённый отчёт.',
      },
      {
        id: 'sl3',
        before: 'Записка лежала на подушке.',
        options: [
          'Он подумал, что брат уже уехал',
          'Брат уже уехал',
          'В его голове возникла мысль об отъезде брата',
        ],
        correctIndex: 1,
        after: ' — чемодан исчез из прихожей.',
        explanation: 'Несобственно-прямая речь звучит естественно и остро.',
      },
    ],
  },
  {
    id: 'prac-rw-concrete-detail',
    kind: 'rewrite_slots',
    moduleId: 'core-world',
    lessonId: 'm6-working-detail',
    title: 'Конкретная деталь вместо общего слова',
    skillLabel: 'Точность образа',
    difficulty: 'core',
    instruction: 'Выберите вариант с конкретной, зримой деталью вместо размытой оценки.',
    passPercent: 75,
    summaryRule: 'Одна проверяемая деталь («эмалированная кружка со сколом») рисует картину ярче, чем три общих прилагательных.',
    slots: [
      {
        id: 'sl1',
        before: 'На столе стояла',
        options: [
          'очень старая и плохая чашка',
          'треснувшая фаянсовая чашка с коричневым ободком от чая',
          'какая-то некрасивая посуда',
        ],
        correctIndex: 1,
        after: '.',
        explanation: 'Сенсорная деталь мгновенно создаёт картину в голове.',
      },
      {
        id: 'sl2',
        before: 'В квартире царил',
        options: [
          'настоящий ужасный беспорядок',
          'хаос из коробок, мокрого пальто на спинке стула и стопок газет',
          'неприятный вид комнат',
        ],
        correctIndex: 1,
        after: '.',
        explanation: 'Три предметных якоря сильнее любого прилагательного.',
      },
      {
        id: 'sl3',
        before: 'Он вошёл в вагон',
        options: [
          'как очень уставший человек',
          'в плохом настроении',
          ', волоча расстёгнутую сумку и не глядя на людей',
        ],
        correctIndex: 2,
        after: '.',
        explanation: 'Усталость видна через походку и взгляд.',
      },
    ],
  },
  {
    id: 'prac-rw-headline',
    kind: 'rewrite_slots',
    moduleId: 'core-packaging-publishing',
    lessonId: 'm13-headlines-blurbs',
    title: 'Заголовок: конкретика вместо кликбейта',
    skillLabel: 'Упаковка текста',
    difficulty: 'base',
    instruction: 'Выберите самый честный, точный и привлекательный заголовок для статьи о том, как автору редактировать первый черновик.',
    passPercent: 75,
    summaryRule: 'Хороший заголовок обещает конкретную пользу и не обманывает читателя пустым криком.',
    slots: [
      {
        id: 'sl1',
        before: 'Вариант для лонгрида:',
        options: [
          'ШОК! НИКТО не говорит писателям ЭТОТ секрет!!',
          'О редактуре и правках',
          'Как отредактировать черновик за 5 проходов и не потерять голос',
        ],
        correctIndex: 2,
        after: '',
        explanation: 'Есть чёткое обещание, метод и понятная выгода без манипуляции.',
      },
      {
        id: 'sl2',
        before: 'Подзаголовок:',
        options: [
          'Пошаговый порядок от структуры и логики до последней запятой',
          'Вы будете в восторге от результата!',
          'Статья про то, как писать тексты лучше',
        ],
        correctIndex: 0,
        after: '',
        explanation: 'Уточняет содержание и подтверждает обещание заголовка.',
      },
      {
        id: 'sl3',
        before: 'Первая строка анонса:',
        options: [
          'Привет, дорогие друзья, сегодня мы поговорим о важном.',
          'Если начать правку с запятых, половина этой работы пропадёт зря.',
          'В современном мире все люди пишут тексты.',
        ],
        correctIndex: 1,
        after: '',
        explanation: 'Сразу бьёт в узнаваемую ошибку и открывает логику метода.',
      },
    ],
  },
  {
    id: 'prac-rw-business-email',
    kind: 'rewrite_slots',
    moduleId: 'fmt-copy-tech',
    lessonId: 'fct-business-email',
    title: 'Деловое письмо, на которое отвечают сразу',
    skillLabel: 'Деловая переписка',
    difficulty: 'base',
    instruction: 'Соберите ясное и уважительное письмо коллеге с просьбой о проверке макета.',
    passPercent: 75,
    summaryRule: 'Тема с делом + главная просьба в первом предложении + конкретный срок = ответ за 15 секунд.',
    slots: [
      {
        id: 'sl1',
        before: 'Тема письма:',
        options: [
          'Вопрос',
          'СРОЧНО ПОСМОТРИТЕ!!!',
          'Проверка макета обложки — до четверга, 15:00',
        ],
        correctIndex: 2,
        after: '',
        explanation: 'Понятно содержание и срок ещё до открытия письма.',
      },
      {
        id: 'sl2',
        before: 'Первый абзац:',
        options: [
          'Доброго времени суток! Надеюсь, у вас всё хорошо и неделя проходит продуктивно…',
          'Анна, проверьте, пожалуйста, шрифт и поля на обложке (ссылка ниже) и напишите, есть ли правки.',
          'Беспокою вас по одному рабочему моменту, который требует рассмотрения.',
        ],
        correctIndex: 1,
        after: '',
        explanation: 'Экономит время адресата: суть просьбы видна мгновенно.',
      },
      {
        id: 'sl3',
        before: 'Завершение:',
        options: [
          'Жду ответа как можно скорее.',
          'Если до четверга 15:00 возражений не будет, отправлю файл в типографию.',
          'Заранее спасибо за сотрудничество и понимание.',
        ],
        correctIndex: 1,
        after: '',
        explanation: 'Озвучивает ясное правило следующего шага и снимает неопределённость.',
      },
    ],
  },
  {
    id: 'prac-rw-screenplay-visual',
    kind: 'rewrite_slots',
    moduleId: 'fmt-screenplay',
    lessonId: 'fsc-visual-thinking',
    title: 'Киносценарий: только то, что видно и слышно',
    skillLabel: 'Сценарий',
    difficulty: 'core',
    instruction: 'Выберите строки, которые камера и микрофон реально способны снять.',
    passPercent: 75,
    summaryRule: 'В сценарии запрещены внутренние пересказы: пишите только видимое действие и слышимый звук.',
    slots: [
      {
        id: 'sl1',
        before: 'ИНТ. КУХНЯ — НОЧЬ.',
        options: [
          'МАКСИМ (35) вспоминает тяжёлое детство и думает о переезде.',
          'МАКСИМ (35) смотрит на квитанцию за свет, рвёт её пополам и бросает в раковину.',
          'МАКСИМ (35) чувствует, что его жизнь пошла не так.',
        ],
        correctIndex: 1,
        after: '',
        explanation: 'Конкретное действие актёра, которое видно в кадре.',
      },
      {
        id: 'sl2',
        before: 'Звуковая ремарка:',
        options: [
          'За дверью стоит напряжённая атмосфера.',
          'За дверью — резкий щелчок затвора. Потом тишина.',
          'Кажется, что сейчас случится что-то плохое.',
        ],
        correctIndex: 1,
        after: '',
        explanation: 'Точный звук для звукорежиссёра и зрителя.',
      },
      {
        id: 'sl3',
        before: 'Переход реакции:',
        options: [
          'Ольга понимает, что он её предал.',
          'Ольга опускает телефон. Экран гаснет, освещая мокрый след на щеке.',
          'В душе Ольги умирает надежда.',
        ],
        correctIndex: 1,
        after: '',
        explanation: 'Крупный план говорит громче литературной метафоры.',
      },
    ],
  },
  {
    id: 'prac-rw-spelling-hard',
    kind: 'rewrite_slots',
    moduleId: 'core-editing-5pass',
    lessonId: 'm11-pass5-proofread',
    title: 'Безупречная орфография и паронимы',
    skillLabel: 'Орфография',
    difficulty: 'base',
    instruction: 'Выберите грамматически единственный правильный вариант в каждом предложении.',
    passPercent: 100,
    summaryRule: '«В течение» (время) раздельно с «е», «вследствие» (причина) слитно с «е», «также» = «тоже» слитно.',
    slots: [
      {
        id: 'sl1',
        before: 'Работа над рукописью продолжалась',
        options: ['в течении', 'в течение', 'втечение'],
        correctIndex: 1,
        after: 'полугода.',
        explanation: 'Предлог времени всегда пишется раздельно и с «е» на конце.',
      },
      {
        id: 'sl2',
        before: 'Поездка сорвалась',
        options: ['в следствии', 'вследствии', 'вследствие'],
        correctIndex: 2,
        after: 'сильного снегопада.',
        explanation: 'Производный предлог причины (= «из-за») пишется слитно и с «е» на конце.',
      },
      {
        id: 'sl3',
        before: 'В новой главе изменился не только темп, но',
        options: ['так же', 'также', 'так-же'],
        correctIndex: 1,
        after: 'и финал.',
        explanation: 'Союз «также» (= «и», «тоже») пишется слитно.',
      },
      {
        id: 'sl4',
        before: 'Он говорил спокойно, и от этого сцена звучала',
        options: ['также', 'так-же', 'так же'],
        correctIndex: 2,
        after: 'убедительно, как и раньше.',
        explanation: 'В сравнительном обороте «так же… как» пишется раздельно.',
      },
    ],
  },
  {
    id: 'prac-rw-poetry-image',
    kind: 'rewrite_slots',
    moduleId: 'fmt-poetry',
    lessonId: 'fpo-image-not-declaration',
    title: 'Поэзия: точный образ вместо декларации',
    skillLabel: 'Поэтический образ',
    difficulty: 'core',
    instruction: 'Выберите строку, которая передаёт чувство через осязаемый образ, а не затёртый штамп.',
    passPercent: 75,
    summaryRule: 'Абстракции («грусть в душе», «холодная пустота») забываются; живой предметный образ остаётся в памяти.',
    slots: [
      {
        id: 'sl1',
        before: 'Вместо штампа «душа плакала от тоски»:',
        options: [
          'Мне было очень грустно и тяжело внутри',
          'Сырая соль тумана на перилах',
          'Сердце моё разорвалось от печали',
        ],
        correctIndex: 1,
        after: '',
        explanation: 'Один вещественный образ работает точнее прямой жалобы.',
      },
      {
        id: 'sl2',
        before: 'Вместо «настала осень, ушла любовь»:',
        options: [
          'В кармане куртки — билет с прошлой станции',
          'Наступила грустная пора расставания',
          'Любовь ушла, как листья улетают',
        ],
        correctIndex: 0,
        after: '',
        explanation: 'Конкретная забытая вещь хранит время и разлуку.',
      },
      {
        id: 'sl3',
        before: 'Вместо «время быстро бежит»:',
        options: [
          'Дни пролетают один за другим',
          'Между закладками осыпается маковый лист',
          'Часы отсчитывают вечность в тишине',
        ],
        correctIndex: 1,
        after: '',
        explanation: 'Хрупкая визуальная деталь передаёт ход времени без клише.',
      },
    ],
  },
  // === v0.1.5 EXPANSION: +12 balanced local practices (3 per kind -> 44 total, 11 per kind) ===
  {
    id: 'prac-spot-headhop',
    kind: 'spot_errors',
    moduleId: 'core-narratology-focalization',
    lessonId: 'm19-focalization-types',
    title: 'Поймайте скачки по головам и нарушения фокализации',
    skillLabel: 'Фокализация',
    difficulty: 'core',
    instruction: 'Отметьте все фрагменты, которые нарушают внутреннюю фокализацию главного героя Олега. Чистые наблюдения не отмечайте.',
    passPercent: 75,
    summaryRule: 'Внутри одной сцены с внутренней фокализацией мы видим только мир глазами одного героя — чужие мысли доступны лишь через жесты и слова.',
    segments: [
      { id: 's1', text: 'Олег протянул папку через стол.', isError: false },
      {
        id: 's2',
        text: 'Инспектор втайне решил, что завтра же уволит Олега.',
        isError: true,
        reason: 'Нарушена оптика Олега: он не может читать тайные решения инспектора.',
        fix: 'Инспектор даже не расстегнул папку и устало глянул на часы.',
      },
      { id: 's3', text: 'За окном шумел мокрый трамвай.', isError: false },
      {
        id: 's4',
        text: 'У самого Олега побледнели собственные щёки и сузились зрачки.',
        isError: true,
        reason: 'Герой не видит цвет своих щёк и размер зрачков без зеркала.',
        fix: 'В висках ударило, и ладонь невольно потянулась к воротнику.',
      },
      { id: 's5', text: 'Ручка щёлкнула дважды, будто отсчитывая секунды.', isError: false },
      {
        id: 's6',
        text: 'Секретарша за дверью подумала, что зря сегодня осталась.',
        isError: true,
        reason: 'Непроизвольный прыжок в сознание третьего персонажа за стеной.',
        fix: 'За дверью скрипнул стул и звякнула связка ключей.',
      },
    ],
  },
  {
    id: 'prac-spot-fallacies',
    kind: 'spot_errors',
    moduleId: 'core-rhetoric-argumentation',
    lessonId: 'm20-logical-fallacies',
    title: 'Найдите логические ошибки и софизмы в заметке',
    skillLabel: 'Риторика и логика',
    difficulty: 'core',
    instruction: 'Отметьте фрагменты, содержащие логическую ошибку (ложная дилемма, соломенное чучело, post hoc). Корректные тезисы не трогайте.',
    passPercent: 75,
    summaryRule: 'Надёжный аргумент избегает карикатур, ложного выбора «всё или ничего» и выводов о причинности лишь по совпадению дат.',
    segments: [
      { id: 's1', text: 'В прошлом квартале компания сократила лишние планёрки на 30%.', isError: false },
      {
        id: 's2',
        text: 'Критики длинных встреч просто хотят, чтобы сотрудники вообще не общались и сорвали все проекты.',
        isError: true,
        reason: 'Соломенное чучело: разумное предложение искажено до нелепой крайности.',
        fix: 'Оппоненты опасаются потери координации между отделами.',
      },
      {
        id: 's3',
        text: 'Либо мы сидим на собраниях по три часа каждый день, либо бизнес полностью закроется.',
        isError: true,
        reason: 'Ложная дилемма: искусственно отброшены все промежуточные решения.',
        fix: 'Возможен гибрид: короткие стендапы и письменные сводки.',
      },
      { id: 's4', text: 'Для сложных задач команда перешла на письменный формат обсуждений.', isError: false },
      {
        id: 's5',
        text: 'Мы покрасили стены в зелёный цвет, и в тот же месяц выросли продажи — значит, цвет гарантирует прибыль.',
        isError: true,
        reason: 'Ошибка post hoc: событие Б произошло после А, но механизм связи не доказан.',
        fix: 'Рост совпал с ремонтом и сезонным запуском новой линейки.',
      },
    ],
  },
  {
    id: 'prac-spot-clue-leaks',
    kind: 'spot_errors',
    moduleId: 'core-mystery-clue-craft',
    lessonId: 'm22-clue-camouflage',
    title: 'Снимите «подсветку» с улик в детективной сцене',
    skillLabel: 'Маскировка улик',
    difficulty: 'core',
    instruction: 'Отметьте фразы, которые неуклюже кричат читателю «внимание, это улика!» или нарушают честную игру.',
    passPercent: 75,
    summaryRule: 'Улики работают лучше всего без слов-указателей «странный / подозрительный / зловещий» — прячьте их в естественном потоке сцены.',
    segments: [
      { id: 's1', text: 'В прихожей пахло мокрой шерстью и хвоей.', isError: false },
      {
        id: 's2',
        text: 'Сыщик сразу понял, кто убийца, но решил пока никому не говорить.',
        isError: true,
        reason: 'Нарушение честной игры внутри внутренней фокализации.',
        fix: 'Сыщик отложил квитанцию в сторону: в голове пока не сходилась одна минута.',
      },
      { id: 's3', text: 'На вешалке висело пальто хозяина и синий зонт.', isError: false },
      {
        id: 's4',
        text: 'На краю стола лежал очень странный и крайне подозрительный жёлтый билет.',
        isError: true,
        reason: 'Искусственная подсветка выдаёт важность улики раньше времени.',
        fix: 'Рядом с очками лежали старый билет на электричку и чек из аптеки.',
      },
      {
        id: 's5',
        text: 'Кстати, читатель должен запомнить этот мокрый след на пороге!',
        isError: true,
        reason: 'Прямое вмешательство автора ломает иллюзию истории.',
        fix: 'У порога блестела тонкая полоска талой воды.',
      },
    ],
  },
  {
    id: 'prac-seq-toulmin',
    kind: 'sequence_order',
    moduleId: 'core-rhetoric-argumentation',
    lessonId: 'm20-toulmin-model',
    title: 'Соберите аргумент по модели Тулмина',
    skillLabel: 'Модель Тулмина',
    difficulty: 'core',
    instruction: 'Расставьте элементы в логичном порядке: Тезис → Основания → Мост (Warrant) → Оговорка → Исключение.',
    passPercent: 75,
    summaryRule: 'Чёткая последовательность модели Тулмина позволяет читателю шаг за шагом проверить крепость довода.',
    items: [
      { id: 't1', text: 'Тезис: библиотеке стоит продлить вечерние часы по будням.', explanation: 'Начинаем с чёткого утверждения.' },
      { id: 't2', text: 'Основания: опрос показал, что 4 из 5 читателей приходят после 18:00.', explanation: 'Данные подтверждают реальный спрос.' },
      { id: 't3', text: 'Мост: график работы общественного сервиса должен совпадать с часами его аудитории.', explanation: 'Правило связывает данные с тезисом.' },
      { id: 't4', text: 'Оговорка: речь идёт о центральных филиалах с устойчивым потоком посетителей.', explanation: 'Уточняет границы применимости.' },
      { id: 't5', text: 'Исключение: если в районе нет вечернего транспорта, продление не окупится.', explanation: 'Честно называет условие, когда тезис не сработает.' },
    ],
    correctOrder: ['t1', 't2', 't3', 't4', 't5'],
  },
  {
    id: 'prac-seq-reverse-mystery',
    kind: 'sequence_order',
    moduleId: 'core-mystery-clue-craft',
    lessonId: 'm22-reverse-plotting',
    title: 'Порядок проектирования честного детектива',
    skillLabel: 'Сюжет расследования',
    difficulty: 'core',
    instruction: 'Расставьте этапы планирования детектива от первого шага к финальному.',
    passPercent: 75,
    summaryRule: 'Детектив строится от твёрдой правды прошлого назад к следам и лишь затем к порядку открытий читателя.',
    items: [
      { id: 'm1', text: 'Записать реальную хронологию преступления (кто, зачем, как, когда).', explanation: 'Фундамент правды исключает логические дыры.' },
      { id: 'm2', text: 'Найти сбой в плане преступника и вытекающие из него физические следы.', explanation: 'Улики рождаются из реальных действий.' },
      { id: 'm3', text: 'Придумать подозреваемым личные секреты для честных ложных следов.', explanation: 'Ложные версии получают жизненную правду.' },
      { id: 'm4', text: 'Выстроить порядок находок сыщика от слабой зацепки к решающему факту.', explanation: 'Наращивает интригу без спойлеров.' },
      { id: 'm5', text: 'Добавить органичный таймер и сцену разоблачения с ценой истины.', explanation: 'Заряжает финал напряжением и смыслом.' },
    ],
    correctOrder: ['m1', 'm2', 'm3', 'm4', 'm5'],
  },
  {
    id: 'prac-seq-rpg-quest',
    kind: 'sequence_order',
    moduleId: 'fmt-interactive-rpg',
    lessonId: 'fir-branch-bottleneck',
    title: 'Соберите квест по схеме «ветки и бутылочное горлышко»',
    skillLabel: 'Дизайн квестов',
    difficulty: 'base',
    instruction: 'Упорядочьте узлы интерактивного квеста от входа до реактивного исхода.',
    passPercent: 75,
    summaryRule: 'Сначала понятная цель → свободные пути → запись флага → точка схождения с реактивным последствием.',
    items: [
      { id: 'q1', text: 'Постановка задачи: игрок узнаёт, что нужно попасть в архив ратуши до рассвета.', explanation: 'Чёткая стартовая цель.' },
      { id: 'q2', text: 'Развилка подходов: подкупить писаря, договориться с патрулём или пролезть по крышам.', explanation: 'Реальная свобода стиля игры.' },
      { id: 'q3', text: 'Фиксация флага состояния: записать `EntryMethod` и `GuardAlerted`.', explanation: 'Состояние сохраняется для памяти мира.' },
      { id: 'q4', text: 'Бутылочное горлышко: все пути сходятся в самом зале архива у запертого сейфа.', explanation: 'Предотвращает взрыв числа веток 2^n.' },
      { id: 'q5', text: 'Реактивное последствие: охрана или союзник реагируют согласно сохранённым флагам.', explanation: 'Игрок чувствует вес своего выбора.' },
    ],
    correctOrder: ['q1', 'q2', 'q3', 'q4', 'q5'],
  },
  {
    id: 'prac-cls-focalization',
    kind: 'classify_match',
    moduleId: 'core-narratology-focalization',
    lessonId: 'm19-focalization-types',
    title: 'Разнесите фрагменты по типу фокализации',
    skillLabel: 'Нарратология',
    difficulty: 'core',
    instruction: 'Определите для каждого отрывка: нулевая (всеведущая), внутренняя или внешняя фокализация.',
    passPercent: 75,
    summaryRule: 'Нулевая знает больше всех; внутренняя держится одного сознания; внешняя работает как беспристрастная камера.',
    categories: [
      { id: 'zero', label: 'Нулевая (всеведущая)', description: 'Знает тайны нескольких героев и будущее' },
      { id: 'internal', label: 'Внутренняя', description: 'Ограничена восприятием одного персонажа' },
      { id: 'external', label: 'Внешняя (камера)', description: 'Только видимые действия, позы и слова' },
    ],
    items: [
      { id: 'i1', text: 'Ни один из троих за столом не подозревал, что к вечеру мост закроют, а письмо уже сгорело.', correctCategoryId: 'zero', explanation: 'Рассказчик знает больше всех присутствующих.' },
      { id: 'i2', text: 'Он положил монету на стойку, надел шляпу и вышел, не оглянувшись.', correctCategoryId: 'external', explanation: 'Строго внешняя фиксация действий без доступа к мыслям.' },
      { id: 'i3', text: 'Гости, разумеется, опоздали — и хоть бы кто позвонил предупредить.', correctCategoryId: 'internal', explanation: 'Оценка и раздражение одного фокального персонажа.' },
      { id: 'i4', text: 'Оба брата лгали: старший скрывал долг, младший — билет на утренний поезд.', correctCategoryId: 'zero', explanation: 'Прямой доступ сразу к двум скрытым умам.' },
    ],
  },
  {
    id: 'prac-cls-prosody',
    kind: 'classify_match',
    moduleId: 'core-poetry-prosody',
    lessonId: 'm23-sound-instrumentation',
    title: 'Определите приём звукописи и ритма',
    skillLabel: 'Поэтика и звукопись',
    difficulty: 'core',
    instruction: 'Сопоставьте каждую строку с главным приёмом: аллитерация, ассонанс или анжамбеман.',
    passPercent: 75,
    summaryRule: 'Аллитерация повторяет согласные, ассонанс — гласные, анжамбеман переносит мысль через конец строки.',
    categories: [
      { id: 'allit', label: 'Аллитерация', description: 'Повтор согласных звуков' },
      { id: 'asson', label: 'Ассонанс', description: 'Повтор гласных звуков' },
      { id: 'enjamb', label: 'Анжамбеман', description: 'Перенос фразы на новую строку' },
    ],
    items: [
      { id: 'p1', text: 'Гроза гремит над серым городом.', correctCategoryId: 'allit', explanation: 'Повтор жёстких согласных «г/р».' },
      { id: 'p2', text: 'Тёмный омут, сонный холод.', correctCategoryId: 'asson', explanation: 'Густой повтор ударных и безударных «о».' },
      { id: 'p3', text: 'Он открывает дверь и видит на / пороге только жёлтый лист.', correctCategoryId: 'enjamb', explanation: 'Предлог «на» переносит синтаксис через разрыв строки.' },
      { id: 'p4', text: 'Тихо шепчет сухой камыш.', correctCategoryId: 'allit', explanation: 'Шипящие согласные «ш/с» имитируют шорох.' },
    ],
  },
  {
    id: 'prac-cls-game-narrative',
    kind: 'classify_match',
    moduleId: 'fmt-interactive-rpg',
    lessonId: 'fir-barks-codex',
    title: 'Определите инструмент игрового нарратива',
    skillLabel: 'Игровой сценарий',
    difficulty: 'base',
    instruction: 'Разделите примеры на три категории: Барк, Флаг состояния (FSM) и Сторителлинг окружением.',
    passPercent: 75,
    summaryRule: 'Хорошая игра распределяет историю между пространством, переменными состояния и короткими реактивными репликами.',
    categories: [
      { id: 'bark', label: 'Барк', description: 'Короткая реактивная фраза NPC' },
      { id: 'fsm', label: 'Флаг состояния (FSM)', description: 'Условие/переменная памяти мира' },
      { id: 'env', label: 'Сторителлинг окружением', description: 'Деталь в пространстве без текста' },
    ],
    items: [
      { id: 'g1', text: '«Эй! Кто погасил факел?»', correctCategoryId: 'bark', explanation: 'Короткая боевая реакция NPC.' },
      { id: 'g2', text: 'IF SavedCaptain == true THEN unlock_side_gate', correctCategoryId: 'fsm', explanation: 'Переменная состояния мира и условие перехода.' },
      { id: 'g3', text: 'Недопитая кружка, опрокинутый стул и царапины к люку.', correctCategoryId: 'env', explanation: 'Предметы сами рассказывают историю бегства.' },
      { id: 'g4', text: '«Опять дождь… до смены ещё два часа.»', correctCategoryId: 'bark', explanation: 'Атмосферный бытовой барк.' },
    ],
  },
  {
    id: 'prac-rw-rule-of-three',
    kind: 'rewrite_slots',
    moduleId: 'core-comedy-irony-satire',
    lessonId: 'm21-rule-of-three',
    title: 'Доведите правило трёх до чистого панчлайна',
    skillLabel: 'Правило трёх',
    difficulty: 'base',
    instruction: 'Выберите вариант финала, который точно ломает шаблон и ставит ударное слово прямо перед точкой.',
    passPercent: 67,
    summaryRule: 'Третий пункт должен сменить плоскость смысла, сохранив краткость и не дописывая лишних объяснений.',
    slots: [
      {
        id: 'sl1',
        before: 'Он обещал команде три вещи: свободу решений, рост зарплаты и',
        options: [
          'возможность развиваться профессионально в дружном коллективе',
          'меньше бесполезных планёрок, потому что мы устали от них',
          'право не приходить на созвоны, которые можно заменить письмом.',
        ],
        correctIndex: 2,
        after: '',
        explanation: 'Два громких обещания обрываются острым, узнаваемым бытовым сломом без лишнего хвоста.',
      },
      {
        id: 'sl2',
        before: 'Для идеального отпуска ей нужны море, тишина и',
        options: [
          'приятный морской воздух на закате',
          'выключенный рабочий чат.',
          'немного свободного времени для себя, как обычно',
        ],
        correctIndex: 1,
        after: '',
        explanation: 'Краткий конкретный удар «выключенный рабочий чат» идеально закрывает тройку.',
      },
      {
        id: 'sl3',
        before: 'Кот уважает в доме три правила: миску, тёплый плед и',
        options: [
          'право спать прямо на клавиатуре во время дедлайна.',
          'заботу со стороны своих хозяев',
          'собственный распорядок дня, который всем известен',
        ],
        correctIndex: 0,
        after: '',
        explanation: 'Переход от милых привычек к точной узнаваемой наглости рождает улыбку.',
      },
    ],
  },
  {
    id: 'prac-rw-fid-rewrite',
    kind: 'rewrite_slots',
    moduleId: 'core-narratology-focalization',
    lessonId: 'm19-free-indirect-discourse',
    title: 'Переведите пересказ в несобственно-прямую речь (FID)',
    skillLabel: 'НПР (FID)',
    difficulty: 'core',
    instruction: 'Выберите вариант, который лучше всего передаёт живой голос героя прямо внутри 3-го лица без «он подумал».',
    passPercent: 67,
    summaryRule: 'FID сохраняет 3-е лицо, но снимает фильтры «подумал/почувствовал», пропуская в текст интонацию героя.',
    slots: [
      {
        id: 'sl1',
        before: 'Вместо «он подумал, что костюм сидит ужасно и дорого стоит»:',
        options: [
          'Он подумал: этот пиджак слишком дорогой и плохо сшит.',
          'Пиджак жал в плечах и стоил как приличный велосипед. И ради этого весь цирк?',
          'На нём был неудобный костюм высокой стоимости.',
        ],
        correctIndex: 1,
        after: '',
        explanation: 'Живое сравнение и риторический вопрос звучат голосом героя без единого «подумал».',
      },
      {
        id: 'sl2',
        before: 'Вместо «она почувствовала, что подруга снова хвастается»:',
        options: [
          'Конечно, у Лены и муж идеальный, и море синее — куда уж простым смертным.',
          'Она почувствовала лёгкое раздражение от рассказов подруги.',
          'Подруга рассказывала о своём отпуске весьма подробно.',
        ],
        correctIndex: 0,
        after: '',
        explanation: 'Скрытая ирония просачивается прямо в авторскую строку — чистая FID.',
      },
      {
        id: 'sl3',
        before: 'Вместо «он понял, что потерял билет на поезд»:',
        options: [
          'Он осознал факт отсутствия проездного документа.',
          'Карман был пуст. А ведь через десять минут платформа закроется.',
          'Он подумал, что билет, вероятно, выпал дома.',
        ],
        correctIndex: 1,
        after: '',
        explanation: 'Короткий удар и внутренний вопрос создают мгновенное присутствие в голове героя.',
      },
    ],
  },
  {
    id: 'prac-rw-adaptation',
    kind: 'rewrite_slots',
    moduleId: 'core-adaptation-series-craft',
    lessonId: 'm24-cross-media-adaptation',
    title: 'Переведите внутреннюю прозу на язык экрана',
    skillLabel: 'Адаптация медиа',
    difficulty: 'core',
    instruction: 'Выберите сценарный вариант, который передаёт ту же эмоцию только через видимое действие и звук.',
    passPercent: 67,
    summaryRule: 'Камера не снимает мысли — абстрактное чувство заменяется точным жестом, контрастом или звуком.',
    slots: [
      {
        id: 'sl1',
        before: 'Вместо «Марк наконец простил отца, но осадок остался»:',
        options: [
          'Марк думает, что прощает отца, хотя обида всё ещё жива.',
          'Марк обнимает отца, но на выходе не убирает из кармана старый ключ с трещиной.',
          'Марк чувствует смешанные эмоции и грусть.',
        ],
        correctIndex: 1,
        after: '',
        explanation: 'Контраст объятия и припрятанного ключа читается камерой мгновенно.',
      },
      {
        id: 'sl2',
        before: 'Вместо «В доме давно никто не был счастлив»:',
        options: [
          'На стене висят пыльные семейные фото; единственная чистая полоса — там, где сняли самую большую рамку.',
          'Закадровый голос объясняет, что семья распалась много лет назад.',
          'Комната кажется очень грустной и пустой.',
        ],
        correctIndex: 0,
        after: '',
        explanation: 'След снятой рамки рассказывает о разрыве без единого слова диктора.',
      },
      {
        id: 'sl3',
        before: 'Вместо «Она ужасно боялась опоздать на выступление»:',
        options: [
          'Она испытывает сильнейшую тревогу и страх опоздания.',
          'Она в третий раз проверяет застёжку и сбивает ногой секундомер на экране телефона.',
          'Она решает, что нужно торопиться.',
        ],
        correctIndex: 1,
        after: '',
        explanation: 'Повторяющееся нервное действие показывает тревогу точнее прилагательного.',
      },
    ],
  },
];

export function getPracticesForLesson(lessonId: string): AcademyPractice[] {
  return ACADEMY_PRACTICES.filter((p) => p.lessonId === lessonId);
}

export function getPracticesForModule(moduleId: string): AcademyPractice[] {
  return ACADEMY_PRACTICES.filter((p) => p.moduleId === moduleId);
}

/** Deterministic non-identity shuffle so initial card order never leaks the answer */
export function getInitialShuffledOrder(practice: SequenceOrderPractice): string[] {
  const ids = practice.items.map((item) => item.id);
  if (ids.length <= 1) return ids;
  // Seeded rotation + pairwise swap based on practice id hash
  let hash = 0;
  for (let i = 0; i < practice.id.length; i++) {
    hash = (hash * 31 + practice.id.charCodeAt(i)) >>> 0;
  }
  const out = [...ids];
  for (let i = out.length - 1; i > 0; i--) {
    hash = (hash * 1664525 + 1013904223) >>> 0;
    const j = hash % (i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  // Guarantee shuffled order is not identical to correctOrder
  if (out.every((id, idx) => id === practice.correctOrder[idx])) {
    const tmp = out[0];
    out[0] = out[out.length - 1];
    out[out.length - 1] = tmp;
  }
  return out;
}

/**
 * Deterministic local grading for all 4 interactive practice kinds.
 */
export function evaluatePractice(
  practice: AcademyPractice,
  submission: PracticeSubmission,
): PracticeEvaluation {
  const items: PracticeVerdictItem[] = [];
  let correct = 0;
  let total = 0;

  if (practice.kind === 'spot_errors' && submission.kind === 'spot_errors') {
    const selected = new Set(submission.selectedIds);
    const sp = practice as SpotErrorsPractice;
    total = sp.segments.length;
    for (const seg of sp.segments) {
      const picked = selected.has(seg.id);
      if (seg.isError && picked) {
        correct += 1;
        items.push({
          id: seg.id,
          label: seg.text,
          status: 'correct',
          expectedValue: seg.fix,
          explanation: seg.reason || 'Ошибка найдена верно.',
        });
      } else if (seg.isError && !picked) {
        items.push({
          id: seg.id,
          label: seg.text,
          status: 'missed',
          expectedValue: seg.fix,
          explanation: seg.reason || 'Этот фрагмент нужно было отметить.',
        });
      } else if (!seg.isError && picked) {
        items.push({
          id: seg.id,
          label: seg.text,
          status: 'wrong',
          explanation: 'Этот фрагмент написан корректно — отмечать его не требовалось.',
        });
      } else {
        correct += 1;
        items.push({
          id: seg.id,
          label: seg.text,
          status: 'correct',
          explanation: 'Верно оставлено без пометки.',
        });
      }
    }
  } else if (practice.kind === 'sequence_order' && submission.kind === 'sequence_order') {
    const sq = practice as SequenceOrderPractice;
    const itemMap = new Map(sq.items.map((i) => [i.id, i]));
    total = sq.correctOrder.length;
    for (let idx = 0; idx < total; idx++) {
      const expectedId = sq.correctOrder[idx];
      const userId = submission.order[idx];
      const expectedItem = itemMap.get(expectedId);
      const userItem = userId ? itemMap.get(userId) : undefined;
      if (userId === expectedId) {
        correct += 1;
        items.push({
          id: expectedId,
          label: `${idx + 1}. ${expectedItem?.text ?? expectedId}`,
          status: 'correct',
          explanation: expectedItem?.explanation ?? '',
        });
      } else {
        items.push({
          id: expectedId,
          label: `${idx + 1}. ${userItem?.text ?? '—'}`,
          status: userId ? 'wrong' : 'missed',
          userValue: userItem?.text,
          expectedValue: expectedItem?.text,
          explanation: expectedItem?.explanation ?? '',
        });
      }
    }
  } else if (practice.kind === 'classify_match' && submission.kind === 'classify_match') {
    const cl = practice as ClassifyMatchPractice;
    const catMap = new Map(cl.categories.map((c) => [c.id, c.label]));
    total = cl.items.length;
    for (const item of cl.items) {
      const userCat = submission.assignments[item.id];
      const expectedLabel = catMap.get(item.correctCategoryId) ?? item.correctCategoryId;
      const userLabel = userCat ? catMap.get(userCat) ?? userCat : undefined;
      if (userCat === item.correctCategoryId) {
        correct += 1;
        items.push({
          id: item.id,
          label: item.text,
          status: 'correct',
          userValue: userLabel,
          expectedValue: expectedLabel,
          explanation: item.explanation,
        });
      } else {
        items.push({
          id: item.id,
          label: item.text,
          status: userCat ? 'wrong' : 'missed',
          userValue: userLabel,
          expectedValue: expectedLabel,
          explanation: item.explanation,
        });
      }
    }
  } else if (practice.kind === 'rewrite_slots' && submission.kind === 'rewrite_slots') {
    const rw = practice as RewriteSlotsPractice;
    total = rw.slots.length;
    for (const slot of rw.slots) {
      const chosenIdx = submission.choices[slot.id];
      const expectedText = slot.options[slot.correctIndex] ?? '';
      const userText =
        typeof chosenIdx === 'number' && chosenIdx >= 0 && chosenIdx < slot.options.length
          ? slot.options[chosenIdx]
          : undefined;
      if (chosenIdx === slot.correctIndex) {
        correct += 1;
        items.push({
          id: slot.id,
          label: `${slot.before} [${expectedText}] ${slot.after}`.trim(),
          status: 'correct',
          userValue: userText,
          expectedValue: expectedText,
          explanation: slot.explanation,
        });
      } else {
        items.push({
          id: slot.id,
          label: `${slot.before} […] ${slot.after}`.trim(),
          status: userText !== undefined ? 'wrong' : 'missed',
          userValue: userText,
          expectedValue: expectedText,
          explanation: slot.explanation,
        });
      }
    }
  }

  const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
  return {
    practiceId: practice.id,
    kind: practice.kind,
    correct,
    total,
    percent,
    passed: percent >= practice.passPercent,
    items,
    summaryRule: practice.summaryRule,
    moduleId: practice.moduleId,
    lessonId: practice.lessonId,
  };
}

const DRAFT_STOP_WORDS = new Set([
  'что', 'это', 'как', 'так', 'его', 'её', 'они', 'она', 'оно', 'мы', 'вы', 'для', 'или',
  'при', 'над', 'под', 'про', 'без', 'уже', 'ещё', 'еще', 'вот', 'где', 'там', 'тут', 'когда',
  'было', 'быть', 'есть', 'были', 'была', 'себя', 'себе', 'если', 'чтобы', 'только', 'очень',
  'все', 'всё', 'всю', 'всех', 'может', 'будет', 'этого', 'этом', 'этой', 'того', 'том',
  'the', 'and', 'that', 'with', 'for', 'this', 'from', 'have', 'they', 'were', 'been', 'their',
  'there', 'what', 'when', 'which', 'would', 'could', 'into', 'about', 'only', 'your', 'write',
]);

/**
 * Deterministic local semantic + stylistic draft analyzer (zero AI) for lesson exercise boxes.
 * Catches repetitive spam ("word. word. word..."), measures lexical diversity, prompt coverage,
 * sentence structure, word-count goal (with soft 85% tolerance), proofreading, and checklist progress.
 */
export function evaluateLessonDraftLocally(
  text: string,
  options: {
    goalWords?: number;
    checklistDone?: number;
    checklistTotal?: number;
    language?: 'ru' | 'en' | 'auto';
    prompt?: string;
    lessonTitle?: string;
  } = {},
): LocalDraftEvaluation {
  const trimmed = text.trim();
  const rawTokens = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
  const wordCount = rawTokens.length;
  const wordTokens = trimmed ? (trimmed.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []) : [];

  const sentences = trimmed
    ? trimmed
        .split(/[.!?…]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
    : [];
  const sentenceCount = Math.max(wordCount > 0 ? 1 : 0, sentences.length);
  const avgWordsPerSentence = sentenceCount > 0 ? Math.round((wordCount / sentenceCount) * 10) / 10 : 0;

  // 1. Spam / Repetitiveness & Lexical Diversity check
  const freq = new Map<string, number>();
  let maxConsecutiveRepeat = 1;
  let curRun = 1;
  for (let i = 0; i < wordTokens.length; i++) {
    const w = wordTokens[i];
    freq.set(w, (freq.get(w) || 0) + 1);
    if (i > 0 && w === wordTokens[i - 1]) {
      curRun++;
      if (curRun > maxConsecutiveRepeat) maxConsecutiveRepeat = curRun;
    } else {
      curRun = 1;
    }
  }
  const uniqueWords = freq.size;
  const lexicalDiversity = wordTokens.length > 0 ? Math.round((uniqueWords / wordTokens.length) * 100) : 0;
  let maxWordShare = 0;
  let topRepeatedWord = '';
  for (const [w, cnt] of freq.entries()) {
    if (DRAFT_STOP_WORDS.has(w) || w.length < 3) continue;
    const share = cnt / Math.max(1, wordTokens.length);
    if (share > maxWordShare) {
      maxWordShare = share;
      topRepeatedWord = w;
    }
  }
  const uniqueSentences = new Set(sentences.map((s) => s.toLowerCase().replace(/\s+/g, ' '))).size;
  const dupSentenceRatio = sentences.length >= 3 ? 1 - uniqueSentences / sentences.length : 0;

  // Gibberish / keyboard-mash detector (checks consonant clusters, vowel-less tokens, common keyboard rows)
  const KEYBOARD_MASH_RE = /(фыва|вапр|апро|прол|ролдж|йцук|цуке|укен|кенг|ячсм|чсми|смит|митб|qwer|wert|erty|asdf|sdfg|dfgh|zxcv|xcvb|cvbn)/i;
  const VOWEL_RE = /[аеёиоуыэюяaeiouy]/i;
  const LONG_CONSONANT_RE = /[бвгджзйклмнпрстфхцчшщbcdfghjklmnpqrstvwxz]{6,}/i;
  let gibberishTokens = 0;
  let checkedAlphaTokens = 0;
  for (const w of wordTokens) {
    if (!/^\p{L}+$/u.test(w) || w.length < 4) continue;
    checkedAlphaTokens++;
    if (
      KEYBOARD_MASH_RE.test(w) ||
      LONG_CONSONANT_RE.test(w) ||
      (!VOWEL_RE.test(w) && w.length >= 4) ||
      /(.)\1{3,}/u.test(w)
    ) {
      gibberishTokens++;
    }
  }
  const gibberishRatio = checkedAlphaTokens >= 3 ? gibberishTokens / checkedAlphaTokens : 0;
  const isGibberish = checkedAlphaTokens >= 3 && gibberishRatio >= 0.35;

  const isSpamOrRepetitive =
    isGibberish ||
    (wordCount >= 12 &&
      (maxConsecutiveRepeat >= 3 ||
        (wordTokens.length >= 15 && maxWordShare > 0.18) ||
        (wordTokens.length >= 25 && lexicalDiversity < 42) ||
        dupSentenceRatio > 0.45));

  // 2. Soft word count goal (>= 85% counts as met so 156/160 passes fairly!)
  const goalWords = options.goalWords;
  const minAcceptedWords = goalWords ? Math.max(5, Math.floor(goalWords * 0.85)) : 15;
  const goalMet = wordCount >= minAcceptedWords;

  // 3. Semantic prompt coverage (checks numbered parts, stems of key prompt words, narrative markers)
  const promptText = `${options.lessonTitle ?? ''} ${options.prompt ?? ''}`.toLowerCase();
  const numberedSubparts = (options.prompt ?? '').match(/\b[1-9]\)\s*/g)?.length ?? 0;
  const draftParagraphsOrLines = trimmed ? trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0).length : 0;
  const promptTokens = Array.from(
    new Set(
      (promptText.match(/\p{L}{4,}/gu) || []).filter((w) => !DRAFT_STOP_WORDS.has(w)),
    ),
  );
  const promptStems = promptTokens.map((w) => w.slice(0, Math.min(5, w.length)));
  const draftLower = trimmed.toLowerCase();

  let promptCoveragePct = 0;
  if (promptStems.length === 0) {
    promptCoveragePct = wordCount >= 10 && !isSpamOrRepetitive ? 100 : 0;
  } else {
    let matched = 0;
    for (const stem of promptStems) {
      if (stem.length >= 4 && draftLower.includes(stem)) matched++;
    }
    const stemRatio = matched / promptStems.length;
    // Also credit rich multi-sentence narrative prose answering conceptual prompts indirectly (e.g., character bio showing desire/flaw/scene without echoing prompt words verbatim!)
    const hasNarrativeMarkers =
      /(?:^|[^\p{L}])(хочет|мечтает|цел[ьиюя]|страх|боит|верит|ошиб|понял|понима|друг|жив[её]т|матер|отц|тратит|работ|привыч|поступ|сцен|решил|геро|want|fear|believ|friend|lives|goal|mistake|learns|scene|action)/iu.test(
        draftLower,
      );
    const hasStructureParts =
      sentences.length >= Math.max(wordCount >= 50 ? 4 : 2, numberedSubparts) &&
      uniqueWords >= Math.min(25, Math.max(12, Math.floor(wordCount * 0.45)));
    const multiPartBonus =
      numberedSubparts >= 2 && (draftParagraphsOrLines >= numberedSubparts || sentences.length >= numberedSubparts)
        ? 15
        : 0;
    const rawPct = Math.round(
      Math.min(
        100,
        stemRatio * 140 + (hasNarrativeMarkers ? 35 : 0) + (hasStructureParts ? 20 : 0) + multiPartBonus,
      ),
    );
    promptCoveragePct = isSpamOrRepetitive ? Math.min(15, rawPct) : rawPct;
  }

  // 4. Sentence structure & rhythm
  const structureOk = !isSpamOrRepetitive && sentences.length >= (wordCount >= 40 ? 3 : 1) && avgWordsPerSentence >= 4.5 && avgWordsPerSentence <= 28;
  let rhythmNote = 'Сбалансированный ритм предложений.';
  if (wordCount === 0) {
    rhythmNote = 'Текст пока пуст.';
  } else if (isGibberish) {
    rhythmNote = 'Обнаружен бессмысленный набор букв — напишите связный осмысленный ответ по заданию.';
  } else if (isSpamOrRepetitive) {
    rhythmNote = 'Обнаружен бессмысленный повтор слов или фраз — напишите связный осмысленный текст.';
  } else if (avgWordsPerSentence > 26) {
    rhythmNote = 'Предложения длинноваты — попробуйте разбить самые сложные.';
  } else if (avgWordsPerSentence < 5 && sentenceCount >= 3) {
    rhythmNote = 'Очень короткие фразы — для спокойной прозы добавьте связок.';
  }

  // 5. Proofreading & style (ignore strict 0-issue limit on long drafts: allow 1 minor note)
  const issues = trimmed && !isSpamOrRepetitive
    ? runLocalProofreading(trimmed, {
        profile: 'standard',
        language: options.language ?? 'auto',
      })
    : [];
  const allowedIssues = wordCount >= 100 ? 2 : 0;
  const proofOk = !isSpamOrRepetitive && issues.length <= allowedIssues;

  // 6. Lexical richness criterion
  const richnessOk = !isSpamOrRepetitive && (wordCount < 20 ? uniqueWords >= Math.ceil(wordCount * 0.6) : lexicalDiversity >= 48);

  const semanticOk = !isSpamOrRepetitive && promptCoveragePct >= 45;

  const criteria: DraftCriterion[] = [
    {
      id: 'meaning',
      label: 'Осмысленность (без спама и повторов)',
      passed: wordCount > 0 && !isSpamOrRepetitive,
      detail:
        wordCount === 0
          ? 'Добавьте текст ответа.'
          : isSpamOrRepetitive
            ? topRepeatedWord
              ? `Слишком частый повтор «${topRepeatedWord}» (разнообразие ${lexicalDiversity}%).`
              : `Повторяющиеся предложения или слова (разнообразие ${lexicalDiversity}%).`
            : `Словарь разнообразен (${lexicalDiversity}% уникальных слов).`,
    },
    {
      id: 'volume',
      label: 'Объём',
      passed: goalMet,
      detail: goalWords
        ? `${wordCount} / ${goalWords} слов${wordCount >= minAcceptedWords && wordCount < goalWords ? ' (в пределах допуска)' : ''}`
        : `${wordCount} слов`,
    },
    {
      id: 'semantic',
      label: 'Соответствие заданию',
      passed: semanticOk,
      detail: semanticOk
        ? `Охват темы: ${promptCoveragePct}%`
        : `Слабая связь с заданием (${promptCoveragePct}%). Раскройте пункты упражнения конкретными деталями.`,
    },
    {
      id: 'structure',
      label: 'Структура и ритм',
      passed: structureOk,
      detail: `${sentenceCount} предл., в среднем ${avgWordsPerSentence} сл.`,
    },
    {
      id: 'richness',
      label: 'Лексическое разнообразие',
      passed: richnessOk,
      detail: `${lexicalDiversity}% уникальных слов`,
    },
    {
      id: 'proof',
      label: 'Орфография и стиль',
      passed: proofOk,
      detail: isSpamOrRepetitive
        ? 'Сначала исправьте бессмысленные повторы.'
        : issues.length === 0
          ? 'Ошибок не найдено'
          : `${issues.length} замечаний`,
    },
  ];

  const checklistDone = options.checklistDone ?? 0;
  const checklistTotal = options.checklistTotal ?? 0;
  if (checklistTotal > 0) {
    criteria.push({
      id: 'checklist',
      label: 'Чек-лист урока',
      passed: checklistDone === checklistTotal,
      detail: `${checklistDone} / ${checklistTotal}`,
    });
  }

  const criteriaPassed = criteria.filter((c) => c.passed).length;
  const criteriaTotal = criteria.length;
  const scorePercent = criteriaTotal > 0 ? Math.round((criteriaPassed / criteriaTotal) * 100) : 0;

  return {
    wordCount,
    goalWords,
    goalMet,
    sentenceCount,
    avgWordsPerSentence,
    rhythmNote,
    issues,
    checklistDone,
    checklistTotal,
    criteriaPassed,
    criteriaTotal,
    overallPassed: wordCount > 0 && !isSpamOrRepetitive && goalMet && semanticOk && structureOk && (criteriaPassed >= criteriaTotal - 1),
    criteria,
    lexicalDiversity,
    isSpamOrRepetitive,
    promptCoveragePct,
    scorePercent,
  };
}
