import type {
  AcademyLesson,
  AcademyModule,
  AcademyProgress,
  AssessmentAttempt,
  AssessmentMode,
  AssessmentQuestion,
  AssessmentQuestionKind,
  CompiledCourse,
  GlossaryTerm,
} from './types.ts';
import { t, type Language } from '../../i18n.ts';

export const PASS_THRESHOLD = 75;

/**
 * Curated diagnostic, technique, and practical scenario questions spanning core & format modules.
 * Combined dynamically with every lesson's built-in quiz + Glossary term checks + Before/After diagnostics
 * so every single module and exam mode offers deep, varied, non-trivial mastery verification.
 */
export const CURATED_ASSESSMENT_QUESTIONS: AssessmentQuestion[] = [
  {
    id: 'diag-blank-page',
    kind: 'technique',
    moduleId: 'core-mindset-idea',
    lessonId: 'm1-blank-page',
    topicLabel: 'Режим Творца и Редактора',
    question: 'Автор уже час правит первый абзац главы и не сдвинулся с места. Какой приём решает проблему быстрее всего?',
    options: [
      'Отложить проект на месяц, пока не придёт идеальная формулировка',
      'Запустить таймер на 15 минут в режиме «Творца» без Backspace и ставить пометки [ПРОВЕРИТЬ] в трудных местах',
      'Найти десять синонимов к каждому прилагательному в первом предложении',
      'Полностью перечитать учебник по грамматике перед продолжением',
    ],
    correctIndex: 1,
    explanation: 'Ступор возникает из-за смешивания генерации и критики. Разделение ролей и маркеры [ПРОВЕРИТЬ] возвращают поток за минуты.',
  },
  {
    id: 'diag-premise-vs-topic',
    kind: 'diagnosis',
    moduleId: 'core-mindset-idea',
    lessonId: 'm1-idea-selection',
    topicLabel: 'Тема против сильной идеи',
    question: 'Что не так с замыслом ниже, и как превратить его в рабочую идею?',
    excerpt: '«Я хочу написать роман о дружбе, предательстве и поисках себя в современном городе».',
    options: [
      'Слишком короткая формулировка — нужно добавить описание внешности героев',
      'Это лишь набор общих тем без конкретного героя, конфликта и цены выбора; нужно добавить острую ситуацию и вопрос «что, если?»',
      'Современный город — неподходящая локация для романа о дружбе',
      'Замысел уже полностью готов, можно сразу писать третью главу',
    ],
    correctIndex: 1,
    explanation: 'Общая тема не создаёт драматургического напряжения. Идея появляется в момент столкновения конкретного героя, желания и преграды.',
  },
  {
    id: 'diag-therefore-but',
    kind: 'diagnosis',
    moduleId: 'core-architecture',
    lessonId: 'm2-middle-sag',
    topicLabel: 'Причинно-следственная связка',
    question: 'В чём главная структурная слабость цепочки сцен в плане ниже?',
    excerpt: '«Сначала герой ссорится с начальником. Потом он встречает старую знакомую в метро. Потом идёт дождь, и он заходит в музей, где случайно находит дневник».',
    options: [
      'Слишком мало описаний погоды в метро',
      'Сцены склеены по принципу случайного «а потом» вместо причинно-следственного «поэтому / но»',
      'В одном плане нельзя упоминать и метро, и музей',
      'Герою нужно было сразу выиграть спор с начальником',
    ],
    correctIndex: 1,
    explanation: 'Когда события следуют просто «потом» без причинной связи, сюжет распадается на случайные эпизоды и середина провисает.',
  },
  {
    id: 'diag-scene-goal',
    kind: 'diagnosis',
    moduleId: 'core-scenes',
    lessonId: 'm3-scene-anatomy',
    topicLabel: 'Анатомия сцены',
    question: 'Почему сцена, где два героя три страницы спокойно завтракают и делятся новостями без спора и цели, ощущается скучной?',
    options: [
      'Потому что сцены еды никогда не работают в литературе',
      'Потому что в сцене нет цели, препятствия, конфликта и изменения расклада сил к финалу',
      'Потому что в ней не хватает длинных описаний интерьера кухни',
      'Потому что она слишком короткая для полноценной главы',
    ],
    correctIndex: 1,
    explanation: 'Любую сцену держит микроконфликт: цель героя → преграда → тактика → поворот, после которого ситуация уже не прежняя.',
  },
  {
    id: 'diag-want-need',
    kind: 'technique',
    moduleId: 'core-characters',
    lessonId: 'm4-want-need-flaw',
    topicLabel: 'Цель и нужда героя',
    question: 'Герой мечтает любой ценой занять кресло директора, хотя в глубине души боится остаться одиноким, как его отец. Как соотносятся эти два слоя?',
    options: [
      'Оба являются внешними сюжетными целями',
      'Кресло директора — внешняя цель (Want), а преодоление страха близости — внутренняя нужда (Need)',
      'Это логическое противоречие, одно из них нужно удалить',
      'Это приём ненадёжного рассказчика',
    ],
    correctIndex: 1,
    explanation: 'Конфликт между внешней целью (Want) и подлинной психологической нуждой (Need) создаёт объём и живую арку героя.',
  },
  {
    id: 'diag-dialogue-subtext',
    kind: 'diagnosis',
    moduleId: 'core-dialogue',
    lessonId: 'm5-subtext',
    topicLabel: 'Подтекст в диалоге',
    question: 'Какая ошибка делает приведённый диалог искусственным и «деревянным»?',
    excerpt: '— Здравствуй, брат. Как ты знаешь, наш отец оставил нам завод пять лет назад, и я до сих пор злюсь, что ты продал свою долю.\n— Да, я знаю, что ты злишься, ведь я поступил эгоистично.',
    options: [
      'Слишком короткие реплики без эпитетов',
      '«Инфодамп в диалоге» + проговаривание эмоций в лоб: герои рассказывают друг другу то, что оба и так давно знают',
      'Отсутствие восклицательных знаков в конце предложений',
      'Герои обращаются друг к другу слишком вежливо',
    ],
    correctIndex: 1,
    explanation: 'Реплики «Как ты знаешь...» — классическая фальшь. В живом диалоге прошлое всплывает косвенно через укол, действие и подтекст.',
  },
  {
    id: 'diag-action-beat',
    kind: 'application',
    moduleId: 'core-dialogue',
    lessonId: 'm5-tags-beats',
    topicLabel: 'Теги и атрибуция действием',
    question: 'Какой вариант диалога звучит наиболее живо и профессионально?',
    options: [
      '— Я не поеду, — раздражённо и нервно проговорил он, чувствуя злость.',
      'Он бросил билет на край стола. — Я не поеду.',
      '— Я не поеду! — воскликнул он громким и сердитым голосом.',
      '— Я не поеду, — сказал он с большим раздражением в интонации.',
    ],
    correctIndex: 1,
    explanation: 'Короткое физическое действие (action beat) заменяет и громоздкий глагол речи, и костыли из наречий.',
  },
  {
    id: 'diag-infodump',
    kind: 'diagnosis',
    moduleId: 'core-world',
    lessonId: 'm6-iceberg-worldbuilding',
    topicLabel: 'Вплетение лора без инфодампа',
    question: 'Первые две страницы романа представляют собой энциклопедическую справку о налогах, климате и династиях вымышленного мира. В чём риск?',
    options: [
      'Читатель ещё не привязан к герою и конфликту, поэтому воспринимает «стену лора» как скучный учебник и закрывает книгу',
      'Это единственный способ объяснить читателю правила фантастики',
      'Энциклопедическая справка повышает эмоциональный накал завязки',
      'Проблема только в том, что справка слишком короткая',
    ],
    correctIndex: 0,
    explanation: 'Принцип айсберга: показывайте 10% мира прямо через проблемы и быт героя, а остальные 90% держите за кадром для достоверности.',
  },
  {
    id: 'diag-show-dont-tell',
    kind: 'application',
    moduleId: 'core-style-clarity',
    lessonId: 'm7-show-dont-tell',
    topicLabel: 'Показывай, а не рассказывай',
    question: 'Выберите вариант, который лучше всего передаёт бедность комнаты через «говорящую деталь» вместо ярлыка:',
    options: [
      'Комната была очень бедной, старой и неуютной, в ней давно не было ремонта.',
      'На единственной табуретке стояла кружка с отбитой ручкой, а щель под дверью была заткнута сложенной вчетверо газетой за прошлую зиму.',
      'Его жильё производило ужасно удручающее и нищенское впечатление.',
      'В этом помещении остро ощущалась нехватка материальных средств.',
    ],
    correctIndex: 1,
    explanation: 'Две точные предметные детали рисуют сцену в воображении мгновенно и вызывают живой отклик без оценочных ярлыков.',
  },
  {
    id: 'diag-bureaucratese',
    kind: 'diagnosis',
    moduleId: 'core-style-clarity',
    lessonId: 'm7-bureaucratese-cliches',
    topicLabel: 'Чистка канцелярита',
    question: 'Как лучше всего очистить предложение от канцелярита?',
    excerpt: '«В рамках данного этапа командой было осуществлено проведение анализа возникших затруднений».',
    options: [
      '«В рамках данного этапа командой осуществлялось проведение детального анализа затруднений».',
      '«На этом этапе команда разобрала причины сбоев».',
      '«Командой был произведён процесс анализа имевшихся в наличии затруднений».',
      '«В ходе этапа имело место осуществление аналитических мероприятий».',
    ],
    correctIndex: 1,
    explanation: 'Замена отглагольных существительных («осуществление проведения») и страдательного залога на живой глагол («разобрала») сразу оживляет фразу.',
  },
  {
    id: 'diag-rhythm',
    kind: 'technique',
    moduleId: 'core-syntax-rhythm',
    lessonId: 'm8-sentence-rhythm',
    topicLabel: 'Ритм и длина фразы',
    question: 'Когда пять предложений подряд имеют одинаковую длину (по 14–16 слов) и одинаковый порядок слов, что происходит с чтением?',
    options: [
      'Текст воспринимается как максимально динамичный',
      'Появляется монотонный «метроном», который усыпляет внимание и стирает смысловые акценты',
      'Читателю легче запомнить ключевую мысль абзаца',
      'Растёт эмоциональный контраст сцены',
    ],
    correctIndex: 1,
    explanation: 'Чередование длинных, средних и коротких предложений создаёт дыхание текста и подсвечивает главную фразу.',
  },
  {
    id: 'diag-head-hopping',
    kind: 'diagnosis',
    moduleId: 'core-pov-voice',
    lessonId: 'm9-pov-switching',
    topicLabel: 'Контроль точки зрения (POV)',
    question: 'Какая ошибка допущена в отрывке (при письме в ограниченном 3-м лице)?',
    excerpt: '«Ольга улыбнулась, надеясь, что Игорь не заметил её волнения. Игорь сразу почувствовал её страх и подумал, что надо сменить тему».',
    options: [
      'Слишком простые имена персонажей',
      '«Скачок по головам» (head-hopping): камера перепрыгнула из мыслей Ольги прямо в мысли Игоря внутри одного абзаца',
      'Нарушение хронологии времён года',
      'Использование ненадёжного рассказчика',
    ],
    correctIndex: 1,
    explanation: 'В ограниченной фокализации внутри одной сцены мы находимся в сознании одного героя, а чувства собеседника передаём только через внешние признаки.',
  },
  {
    id: 'diag-filter-words',
    kind: 'application',
    moduleId: 'core-pov-voice',
    lessonId: 'm9-deep-pov',
    topicLabel: 'Глубокая фокализация и слова-фильтры',
    question: 'Как убрать слово-фильтр и приблизить камеру в фразе «Он увидел, что на снегу темнеют свежие следы»?',
    options: [
      '«Он внезапно заметил глазами, что на снегу были видны свежие следы».',
      '«На снегу темнели свежие следы».',
      '«Ему показалось, что он видит перед собой свежие следы на снегу».',
      '«Он начал смотреть на снег и осознал наличие свежих следов».',
    ],
    correctIndex: 1,
    explanation: 'Если сцена уже ведётся глазами героя, «он увидел, что» лишь отдаляет читателя — прямой образ работает глубже и чище.',
  },
  {
    id: 'diag-factcheck',
    kind: 'technique',
    moduleId: 'core-research-facts',
    lessonId: 'm10-factchecking',
    topicLabel: 'Проверка источников',
    question: 'В популярном Telegram-канале вы нашли яркую статистику («78% читателей бросают книгу на 10-й странице»). Как поступить перед включением цифры в статью?',
    options: [
      'Вставить цифру со ссылкой на Telegram-канал — этого достаточно',
      'Найти первоисточник исследования (методику, год, выборку) или отказаться от неподтверждённой цифры',
      'Округлить цифру до 80%, чтобы звучало убедительнее',
      'Написать «по данным учёных» без ссылки',
    ],
    correctIndex: 1,
    explanation: 'Вторичные пересказы часто искажают выборку или вообще выдумывают статистику. Доверие держится только на первоисточниках.',
  },
  {
    id: 'diag-editing-order',
    kind: 'technique',
    moduleId: 'core-editing-5pass',
    lessonId: 'm11-pass1-structure',
    topicLabel: 'Порядок 5-проходной редактуры',
    question: 'С какого слоя правки профессиональный редактор ВСЕГДА начинает работу над завершённым черновиком?',
    options: [
      'С расстановки идеальных запятых, тире и кавычек',
      'С макроструктуры: композиция, конфликт, логика сцен и необходимость каждой главы целиком',
      'С подбора красивых синонимов и метафор в первом абзаце',
      'С выбора шрифта и обложки для экспорта в PDF',
    ],
    correctIndex: 1,
    explanation: 'Полировать стиль и запятые в сцене, которую на структурном проходе придётся переписать или удалить, — напрасная трата часов.',
  },
  {
    id: 'diag-gaiman-rule',
    kind: 'technique',
    moduleId: 'core-feedback-critique',
    lessonId: 'm12-symptom-vs-diagnosis',
    topicLabel: 'Правило Нила Геймана в обратной связи',
    question: 'Бета-ридер говорит: «В главе 4 мне стало скучно — добавь туда перестрелку!». Как правильно применить правило Нила Геймана?',
    options: [
      'Сразу добавить перестрелку, ведь читатель всегда прав в рецепте',
      'Воспринять сигнал «здесь скучно» серьёзно (симптом точен), но найти СВОЁ решение причины провисания',
      'Проигнорировать отзыв, потому что читатель не профессиональный писатель',
      'Удалить главу 4 целиком без анализа',
    ],
    correctIndex: 1,
    explanation: 'Читатели почти всегда правы, когда указывают, ЧТО не работает, и почти всегда ошибаются, когда советуют, КАК это починить.',
  },
  {
    id: 'diag-synopsis-vs-blurb',
    kind: 'term',
    moduleId: 'core-packaging-publishing',
    lessonId: 'm13-synopsis-pitch',
    topicLabel: 'Синопсис против аннотации',
    question: 'В чём принципиальная разница между издательским синопсисом и аннотацией (blurb) для обложки?',
    options: [
      'Никакой разницы нет — это два названия одного текста',
      'Синопсис для редактора обязан честно раскрыть все повороты и финал, а аннотация для читателя создаёт интригу БЕЗ спойлеров развязки',
      'Аннотация пишется на 10 страниц, а синопсис — в одно предложение',
      'Синопсис нужен только для поэзии',
    ],
    correctIndex: 1,
    explanation: 'Редактор проверяет по синопсису, не разваливается ли финал; читатель по аннотации решает, хочет ли открыть книгу.',
  },
  {
    id: 'diag-emotional-contrast',
    kind: 'diagnosis',
    moduleId: 'core-psychology-subtext',
    lessonId: 'm15-emotional-arc',
    topicLabel: 'Эмоциональная дуга сцены',
    question: 'Почему сцена, в которой герой с первой до последней строки одинаково зол и кричит на всех, быстро перестаёт трогать читателя?',
    options: [
      'Читатели не любят отрицательных эмоций',
      'Без контраста и перепада состояния психика читателя адаптируется к ровной громкости, и сцена ощущается плоской',
      'Гнев нельзя показывать в диалогах',
      'Слишком мало восклицательных знаков',
    ],
    correctIndex: 1,
    explanation: 'Эмоцию делает ощутимой перепад (сдвиг заряда от начала сцены к выходу), а не постоянная громкость на одной ноте.',
  },
  {
    id: 'diag-melodrama-restraint',
    kind: 'diagnosis',
    moduleId: 'core-psychology-subtext',
    lessonId: 'm15-restraint-melodrama',
    topicLabel: 'Сдержанность против мелодрамы',
    question: 'Какой вариант трагической сцены работает сильнее и без фальши?',
    options: [
      '«Её сердце разрывалось от невыносимой боли, слёзы отчаяния застилали глаза, весь мир рухнул в бездну!»',
      '«Она выслушала врача, молча сложила детский шарф в сумку и трижды пересчитала сдачу за парковку, не попадая пальцами по монетам».',
      '«Она испытывала самое страшное и невыразимое горе в своей жизни».',
      '«Тяжёлая волна трагического ужаса накрыла её с головой».',
    ],
    correctIndex: 1,
    explanation: 'Сдержанное описание попытки удержать контроль в момент шока вызывает подлинное сопереживание без манипулятивного пафоса.',
  },
  {
    id: 'diag-suspense-irony',
    kind: 'application',
    moduleId: 'core-tension-suspense',
    lessonId: 'm16-suspense-vs-surprise',
    topicLabel: 'Саспенс и драматическая ирония',
    question: 'Как превратить обычный визит героя к старому другу в сцену сильного саспенса?',
    options: [
      'Не давать никаких намёков и в самом конце внезапно выпрыгнуть с угрозой',
      'Заранее дать читателю понять, что друг уже продал героя врагам, и показывать, как герой доверчиво раскрывает свой план, пока тикает время',
      'Подробно описать обои и мебель в гостиной друга',
      'Сделать визит максимально коротким — в два предложения',
    ],
    correctIndex: 1,
    explanation: 'Когда читатель знает об опасности раньше героя (драматическая ирония), каждая секунда спокойного разговора натягивает пружину саспенса.',
  },
  {
    id: 'diag-twist-quality',
    kind: 'diagnosis',
    moduleId: 'core-tension-suspense',
    lessonId: 'm16-twists-expectations',
    topicLabel: 'Честный сюжетный поворот',
    question: 'Почему поворот «в последней главе оказалось, что у преступника есть ранее не упоминавшийся брат-близнец» считается слабым?',
    options: [
      'Потому что близнецов не бывает в жизни',
      'Потому что он нарушает честную игру: не был подготовлен ранними уликами и не переосмысливает прочитанные сцены',
      'Потому что сюжетные повороты вообще вредят книгам',
      'Потому что его нужно ставить в эпилоге',
    ],
    correctIndex: 1,
    explanation: 'Сильный поворот подготовлен честными уликами заранее и при втором прочтении заставляет старые сцены раскрыть новый смысл.',
  },
  {
    id: 'diag-trope-subversion',
    kind: 'technique',
    moduleId: 'core-genre-tropes',
    lessonId: 'm17-tropes-subversion',
    topicLabel: 'Живой троп vs клише',
    question: 'Как превратить заезженный троп («мудрый наставник ведёт новичка») в сильный, свежий ход?',
    options: [
      'Запретить себе любые узнаваемые роли и ситуации',
      'Наполнить его личной правдой, противоречием или честной ценой (например, наставник сам сломлен прошлым провалом и боится повторить ошибку)',
      'Просто поменять имя наставника на более экзотическое',
      'Убрать наставника из сюжета на третьей странице без объяснений',
    ],
    correctIndex: 1,
    explanation: 'Троп оживает через конкретную психологическую правду, свежие последствия или продуманную инверсию, а не через отказ от смысла.',
  },
  {
    id: 'diag-block-cause',
    kind: 'technique',
    moduleId: 'core-author-craft-career',
    lessonId: 'm18-block-diagnosis',
    topicLabel: 'Диагностика творческого ступора',
    question: 'Сцена упорно не идёт третий день, хотя вы выспались и знаете, чем должна кончиться книга. Где чаще всего прячется причина?',
    options: [
      'В отсутствии врождённого таланта',
      'На 1–2 сцены раньше: герой совершил нелогичный, навязанный автором шаг, и сюжет «сопротивляется» фальши',
      'В слишком тёмной теме редактора',
      'В том, что текст пора полностью удалить и начать новый проект',
    ],
    correctIndex: 1,
    explanation: 'Интуиция автора часто тормозит сцену именно в точке, где чуть раньше была нарушена правда характера или логика конфликта.',
  },
  {
    id: 'diag-lead-nutgraf',
    kind: 'diagnosis',
    moduleId: 'fmt-magazine-article',
    lessonId: 'fm-lead-nutgraf',
    topicLabel: 'Лид и нут-граф в статье',
    question: 'В журнальном лонгриде автор начал с яркой сцены о враче из маленького города, но через 5 абзацев читатель всё ещё не понимает, о чём статья в целом. Чего не хватает?',
    options: [
      'Длинного введения со словами «С давних времён медицина играла важную роль...»',
      'Чёткого нут-графа сразу после лида, который объясняет масштаб явления и главный тезис материала',
      'Ещё трёх историй про других врачей без выводов',
      'Списка использованной литературы в самом начале',
    ],
    correctIndex: 1,
    explanation: 'Нут-граф служит мостом между частной историей лида и большой темой статьи — без него читатель теряет ориентир.',
  },
  {
    id: 'diag-minto-bluf',
    kind: 'application',
    moduleId: 'fmt-nonfiction-academic',
    lessonId: 'fna-minto-thesis',
    topicLabel: 'Пирамида Минто в нон-фикшн и деловых текстах',
    question: 'Как построить аналитическую записку по принципу Пирамиды Минто (BLUF)?',
    options: [
      'Сначала подробно пересказать историю всех совещаний, а главный вывод спрятать в последний абзац',
      'Вынести главный вывод и рекомендацию в первый абзац, затем дать ключевые группы аргументов, а ниже — факты и расчёты',
      'Дать только таблицы цифр без какого-либо вывода',
      'Начать с риторического вопроса без ответа до конца текста',
    ],
    correctIndex: 1,
    explanation: 'Пирамида Минто (вывод сверху → аргументы → данные) экономит время читателя и делает доказательную базу прозрачной.',
  },
  {
    id: 'diag-screenplay-visual',
    kind: 'diagnosis',
    moduleId: 'fmt-screenplay',
    lessonId: 'fsc-visual-thinking',
    topicLabel: 'Визуальное письмо в сценарии',
    question: 'Какая строка нарушает базовый закон киносценария («писать только то, что видно и слышно на экране»)?',
    options: [
      '«Анна резко захлопывает ноутбук и прячет дрожащие ладони в карманы».',
      '«Анна думает о том, как три года назад отец предупреждал её не верить партнёрам, и чувствует глубокое сожаление».',
      '«Из соседней комнаты доносится звон разбитого стакана».',
      '«На экране телефона вспыхивает сообщение: "Он уже здесь"».',
    ],
    correctIndex: 1,
    explanation: 'Камера не умеет снимать внутренние воспоминания и абстрактное «сожаление» — в сценарии всё переводится в видимое действие, звук и реплику.',
  },
  {
    id: 'diag-m19-focalization',
    kind: 'diagnosis',
    moduleId: 'core-narratology-focalization',
    lessonId: 'm19-focalization-types',
    topicLabel: 'Чистота фокализации',
    question: 'В каком предложении допущен «скачок по головам» внутри одной внутренней фокализации героя А?',
    options: [
      '«А увидел, как Б сжал кулаки и отвернулся к окну.»',
      '«А был уверен, что выиграл спор, но Б втайне уже решил уйти из команды завтра утром.»',
      '«Б ответил сухо и положил ключи на стол.»',
      '«А подумал, что голос Б звучит слишком ровно.»',
    ],
    correctIndex: 1,
    explanation: 'Внутренняя фокализация А запрещает напрямую сообщать тайные мысли Б — о них можно догадываться только по внешним признакам.',
  },
  {
    id: 'diag-m19-fid',
    kind: 'technique',
    moduleId: 'core-narratology-focalization',
    lessonId: 'm19-free-indirect-discourse',
    topicLabel: 'Несобственно-прямая речь',
    question: 'Какая фраза является чистым примером несобственно-прямой речи (FID)?',
    options: [
      '«Он подумал: "Как мне надоели эти собрания!"»',
      '«Он подумал, что собрания ему очень надоели.»',
      '«Опять собрание. Ну конечно, без двухчасовой беседы о цвете папок офис непременно рухнет.»',
      '«Начальник объявил о начале собрания.»',
    ],
    correctIndex: 2,
    explanation: 'FID убирает вводные слова и кавычки, полностью передавая иронию и интонацию персонажа внутри 3-го лица.',
  },
  {
    id: 'diag-m20-toulmin',
    kind: 'application',
    moduleId: 'core-rhetoric-argumentation',
    lessonId: 'm20-toulmin-model',
    topicLabel: 'Модель Тулмина: оговорка и исключение',
    question: 'Зачем в модели аргументации Тулмина добавляют Qualifier (оговорку) и Rebuttal (исключение)?',
    options: [
      'Чтобы сделать текст менее понятным и длинным',
      'Чтобы честно очертить границы применимости тезиса и заранее закрыть очевидные возражения критика',
      'Чтобы полностью отказаться от доказательств',
    ],
    correctIndex: 1,
    explanation: 'Оговорка и разбор исключений укрепляют доверие (этос) и защищают тезис от лёгкого опровержения контрпримером.',
  },
  {
    id: 'diag-m20-fallacy',
    kind: 'diagnosis',
    moduleId: 'core-rhetoric-argumentation',
    lessonId: 'm20-logical-fallacies',
    topicLabel: 'Ошибка Post hoc',
    question: '«После замены вывески выручка магазина выросла — значит, новая вывеска точно удвоила продажи.» Какая это ошибка?',
    options: [
      'Анапест',
      'Post hoc ergo propter hoc (после — значит вследствие)',
      'Синекдоха',
    ],
    correctIndex: 1,
    explanation: 'Последовательность во времени сама по себе не доказывает причинность — могли повлиять сезон, скидки или реклама.',
  },
  {
    id: 'diag-m21-bvt',
    kind: 'technique',
    moduleId: 'core-comedy-irony-satire',
    lessonId: 'm21-benign-violation',
    topicLabel: 'Почему шутка «не сработала»',
    question: 'Комедийная сцена оказалась абсолютно пресной и не вызвала даже улыбки. Что вероятнее всего нарушено по модели BVT?',
    options: [
      'В тексте мало восклицательных знаков',
      'Нет ощутимого нарушения нормы или слома ожидания — всё слишком правильно и предсказуемо',
      'Недостаточно длинное описание погоды',
    ],
    correctIndex: 1,
    explanation: 'Полная безопасность без нарушения ожидания воспринимается как обычная скучная констатация.',
  },
  {
    id: 'diag-m21-rule3',
    kind: 'application',
    moduleId: 'core-comedy-irony-satire',
    lessonId: 'm21-rule-of-three',
    topicLabel: 'Позиция панчлайна',
    question: 'Какой вариант правила трёх выстроен синтаксически точнее?',
    options: [
      '«Его любимые дела — спать до обеда, читать книги и путешествовать.»',
      '«Его любимые дела — путешествовать, читать классиков и уверенно спать до обеда.»',
      '«Он любит спать до обеда, потому что устал, а также путешествовать и читать.»',
    ],
    correctIndex: 1,
    explanation: 'Два «правильных» пункта формируют ожидание, а неожиданный третий вынесен в самый конец перед точкой.',
  },
  {
    id: 'diag-m22-fairplay',
    kind: 'diagnosis',
    moduleId: 'core-mystery-clue-craft',
    lessonId: 'm22-fair-play-knox',
    topicLabel: 'Контракт честной игры',
    question: 'Какой финал детектива честно соблюдает принцип Fair Play?',
    options: [
      'Преступником оказывается ни разу не упоминавшийся брат жертвы',
      'Разгадка опирается на 3 физические детали, мелькнувшие ранее внутри бытовых сцен и неверно истолкованные героем',
      'Сыщик угадывает убийцу благодаря пророческому сну',
    ],
    correctIndex: 1,
    explanation: 'Все необходимые факты предъявлены заранее — читатель имел равный шанс собрать мозаику.',
  },
  {
    id: 'diag-m22-suspense',
    kind: 'technique',
    moduleId: 'core-mystery-clue-craft',
    lessonId: 'm22-mystery-vs-suspense',
    topicLabel: 'Формула Хичкока',
    question: 'Что отличает саспенс от минутного сюрприза?',
    options: [
      'Полное отсутствие конфликта',
      'Заранее раскрытая читателю угроза, о которой герой ещё не знает',
      'Скрытая развязка без единой подсказки',
    ],
    correctIndex: 1,
    explanation: 'Информационное преимущество читателя удерживает длительное напряжение до момента столкновения.',
  },
  {
    id: 'diag-m23-meter',
    kind: 'technique',
    moduleId: 'core-poetry-prosody',
    lessonId: 'm23-meter-prosody',
    topicLabel: 'Определение размера',
    question: 'Какому стихотворному размеру соответствует схема ударений U — U — U — (ударный каждый 2-й слог)?',
    options: [
      'Хорей',
      'Ямб',
      'Дактиль',
    ],
    correctIndex: 1,
    explanation: 'Ямб — двусложная стопа с ударением на второй слог (U —).',
  },
  {
    id: 'diag-m23-enjambment',
    kind: 'application',
    moduleId: 'core-poetry-prosody',
    lessonId: 'm23-caesura-enjambment',
    topicLabel: 'Функция анжамбемана',
    question: 'Какой эффект чаще всего даёт осмысленный анжамбеман (перенос фразы на новую строку)?',
    options: [
      'Полностью останавливает ритм и усыпляет читателя',
      'Ускоряет движение и ставит смысловое ударение на слове после разрыва строки',
      'Заменяет собой рифму во всём стихотворении',
    ],
    correctIndex: 1,
    explanation: 'Разрыв строки создаёт короткое зависание и усиливает вес перенесённого слова.',
  },
  {
    id: 'diag-m24-series',
    kind: 'application',
    moduleId: 'core-adaptation-series-craft',
    lessonId: 'm24-series-arc',
    topicLabel: 'Финал первого тома серии',
    question: 'Как лучше всего завершить первый том книжного цикла?',
    options: [
      'Оборвать действие посреди кульминационной битвы без какого-либо итога',
      'Полностью закрыть главный конфликт тома и открыть вопрос второго тома как его прямое последствие',
      'Оставить все сюжетные линии открытыми',
    ],
    correctIndex: 1,
    explanation: 'Читатель получает законченное удовольствие от первой книги и мотивированно идёт за продолжением.',
  },
  {
    id: 'diag-m24-adapt',
    kind: 'technique',
    moduleId: 'core-adaptation-series-craft',
    lessonId: 'm24-cross-media-adaptation',
    topicLabel: 'Перенос прозы в экран',
    question: 'Что нужно сделать со сложным абзацем внутренних мыслей героя при адаптации в киносценарий?',
    options: [
      'Вставить его целиком в ремарку курсивом',
      'Перевести суть чувства в видимое действие, паузу, контраст предметов или звук',
      'Заменить абзац пустой страницей',
    ],
    correctIndex: 1,
    explanation: 'Кино выражает внутреннюю жизнь через видимые и слышимые образы.',
  },
  {
    id: 'diag-fdt-doubleplot',
    kind: 'technique',
    moduleId: 'fmt-detective-thriller',
    lessonId: 'fdt-crime-architecture',
    topicLabel: 'Сборка детектива',
    question: 'Зачем в детективе отдельно расписывать скрытый сюжет преступления по минутам?',
    options: [
      'Чтобы вставить его целиком в первую главу',
      'Чтобы исключить дыры в алиби и точно расставить честные следы в сюжете расследования',
      'Чтобы увеличить объём рукописи',
    ],
    correctIndex: 1,
    explanation: 'Твёрдая хронология преступления гарантирует честную и непротиворечивую логику улик.',
  },
  {
    id: 'diag-fdt-interrogation',
    kind: 'diagnosis',
    moduleId: 'fmt-detective-thriller',
    lessonId: 'fdt-interrogation-tension',
    topicLabel: 'Живой допрос',
    question: 'Почему сцена допроса кажется плоской, если сыщик спрашивает, а свидетель послушно отвечает по пунктам?',
    options: [
      'Не хватает длинного описания стен кабинета',
      'Нет конфликта целей: подозреваемый не защищает свою версию и не перехватывает инициативу',
      'В сцене слишком мало восклицательных знаков',
    ],
    correctIndex: 1,
    explanation: 'Настоящий допрос — поединок целей с придержанными деталями и сменой инициативы.',
  },
  {
    id: 'diag-fir-bottleneck',
    kind: 'application',
    moduleId: 'fmt-interactive-rpg',
    lessonId: 'fir-branch-bottleneck',
    topicLabel: 'Структура квеста',
    question: 'Как дать игроку ощущение настоящего выбора в крупном RPG-квесте без написания 1000 концовок?',
    options: [
      'Сделать все варианты ответов одинаковыми по последствиям',
      'Использовать модель «ветки и бутылочные горлышки», запоминая прошлый выбор флагами и отражая его в общих узлах',
      'Полностью убрать все диалоги',
    ],
    correctIndex: 1,
    explanation: 'Схождение веток с учётом накопленного состояния сохраняет реактивность и управляемый объём сценария.',
  },
  {
    id: 'diag-fir-env',
    kind: 'technique',
    moduleId: 'fmt-interactive-rpg',
    lessonId: 'fir-environmental-storytelling',
    topicLabel: 'Сторителлинг окружением',
    question: 'Какой вариант лучше всего иллюстрирует сторителлинг окружением?',
    options: [
      'Длинная обязательная энциклопедия на 5 страниц перед входом в комнату',
      'Две нетронутые тарелки, перевёрнутый стул и влажный след к открытому люку подвала',
      'Табличка «Здесь случилась страшная битва»',
    ],
    correctIndex: 1,
    explanation: 'Физические следы в пространстве мгновенно складываются в историю без единого слова.',
  },
];

export interface RemediationLessonItem {
  lessonId: string;
  lessonTitle: string;
  moduleId: string;
  moduleTitle: string;
  missedQuestions: AssessmentQuestion[];
  lesson?: AcademyLesson;
}

export interface RemediationModuleGroup {
  moduleId: string;
  moduleTitle: string;
  missedCount: number;
  lessons: RemediationLessonItem[];
}

export interface AssessmentEvaluation {
  total: number;
  correct: number;
  percent: number;
  passed: boolean;
  tier: 'mastery' | 'solid' | 'has_gaps' | 'needs_base';
  byKind: Record<AssessmentQuestionKind, { correct: number; total: number; percent: number }>;
  missedQuestions: AssessmentQuestion[];
  correctLessonIds: string[];
  missedLessonIds: string[];
  missedModuleIds: string[];
  remediationGroups: RemediationModuleGroup[];
}

function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function deterministicShuffle<T>(arr: T[], seedStr: string): T[] {
  const copy = [...arr];
  let seed = stableHash(seedStr) || 1;
  for (let i = copy.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Generates a term-recognition multiple choice question from a GlossaryTerm using
 * plausible distractors from the rest of the glossary.
 */
export function buildTermQuestion(
  term: GlossaryTerm,
  allTerms: GlossaryTerm[],
  lang: Language,
  variant: 'def-to-term' | 'term-to-def' = 'def-to-term',
): AssessmentQuestion {
  const sameCat = allTerms.filter((x) => x.id !== term.id && x.category === term.category);
  const others = allTerms.filter((x) => x.id !== term.id && x.category !== term.category);
  const distractors = [
    ...deterministicShuffle(sameCat, `${term.id}:cat`).slice(0, 2),
    ...deterministicShuffle(others, `${term.id}:oth`).slice(0, 3),
  ].slice(0, 3);

  const pool = deterministicShuffle([term, ...distractors], `${term.id}:${variant}`);
  const correctIndex = pool.findIndex((x) => x.id === term.id);

  if (variant === 'def-to-term') {
    return {
      id: `qterm-def-${term.id}`,
      kind: 'term',
      moduleId: term.moduleId,
      lessonId: term.lessonId,
      topicLabel: term.term,
      question: t(lang, 'Какой профессиональный термин или приём соответствует этому определению?'),
      excerpt: term.definition,
      options: pool.map((x) => x.term),
      correctIndex,
      explanation: `${term.term} — ${term.whyItMatters}`,
      termId: term.id,
    };
  }

  return {
    id: `qterm-name-${term.id}`,
    kind: 'term',
    moduleId: term.moduleId,
    lessonId: term.lessonId,
    topicLabel: term.term,
    question: t(lang, 'Что означает приём / термин «{term}» и зачем он нужен автору?', { term: term.term }),
    options: pool.map((x) => x.definition),
    correctIndex,
    explanation: `${term.whyItMatters} ${term.example}`,
    termId: term.id,
  };
}

/**
 * Generates a practical "why does this revision work?" diagnostic question from a lesson's Before/After example.
 */
function buildExampleDiagnosticQuestion(
  mod: AcademyModule,
  lesson: AcademyLesson,
  allLessons: Array<{ mod: AcademyModule; lesson: AcademyLesson }>,
  lang: Language,
): AssessmentQuestion | null {
  const ex = lesson.examples?.[0];
  if (!ex || !ex.before?.trim() || !ex.after?.trim() || !ex.why?.trim()) return null;

  const otherWhys = deterministicShuffle(
    allLessons
      .filter((x) => x.lesson.id !== lesson.id && x.lesson.examples?.[0]?.why)
      .map((x) => x.lesson.examples![0].why),
    `ex:${lesson.id}`,
  ).slice(0, 3);
  if (otherWhys.length < 2) return null;

  const optionsPool = deterministicShuffle(
    [{ text: ex.why, ok: true }, ...otherWhys.map((w) => ({ text: w, ok: false }))],
    `exopt:${lesson.id}`,
  );
  const correctIndex = optionsPool.findIndex((o) => o.ok);

  return {
    id: `qex-${lesson.id}`,
    kind: 'diagnosis',
    moduleId: mod.id,
    lessonId: lesson.id,
    topicLabel: lesson.title,
    question: t(lang, 'Сравните черновик и правку («{label}»). Почему второй вариант работает сильнее?', { label: ex.label }),
    excerpt: `${t(lang, 'До (слабо)')}: «${ex.before.slice(0, 220)}»\n${t(lang, 'После (сильно)')}: «${ex.after.slice(0, 220)}»`,
    options: optionsPool.map((o) => o.text),
    correctIndex,
    explanation: ex.why,
  };
}

function buildLessonQuizQuestion(mod: AcademyModule, lesson: AcademyLesson): AssessmentQuestion | null {
  if (!lesson.quiz) return null;
  return {
    id: `qles-${lesson.id}`,
    kind: 'application',
    moduleId: mod.id,
    lessonId: lesson.id,
    topicLabel: lesson.title,
    question: lesson.quiz.question,
    options: lesson.quiz.options,
    correctIndex: lesson.quiz.correctIndex,
    explanation: lesson.quiz.explanation,
  };
}

function flattenCourseLessons(course: CompiledCourse): Array<{ mod: AcademyModule; lesson: AcademyLesson }> {
  const out: Array<{ mod: AcademyModule; lesson: AcademyLesson }> = [];
  for (const mod of course.modules) {
    for (const lesson of mod.lessons) {
      out.push({ mod, lesson });
    }
  }
  return out;
}

/**
 * Compiles a rich 6-10 question exam for a specific module (combining every lesson's quiz,
 * curated module diagnostics/techniques, module glossary terms, and before/after diagnostics).
 */
export function buildModuleAssessment(
  course: CompiledCourse,
  moduleId: string,
  glossary: GlossaryTerm[],
  curated: AssessmentQuestion[],
  lang: Language,
): AssessmentQuestion[] {
  const mod = course.modules.find((m) => m.id === moduleId);
  if (!mod) return [];
  const allFlat = flattenCourseLessons(course);
  const lessonIds = new Set(mod.lessons.map((l) => l.id));

  const picked: AssessmentQuestion[] = [];
  const seenIds = new Set<string>();
  const pushUnique = (q: AssessmentQuestion | null | undefined) => {
    if (!q || seenIds.has(q.id)) return;
    seenIds.add(q.id);
    picked.push(q);
  };

  // 1. Curated deep questions specifically for this module's lessons
  for (const q of curated) {
    if (q.moduleId === moduleId && lessonIds.has(q.lessonId)) {
      pushUnique(q);
    }
  }

  // 2. Glossary term questions for this module
  const modTerms = glossary.filter((g) => g.moduleId === moduleId && lessonIds.has(g.lessonId));
  modTerms.slice(0, 3).forEach((term, idx) => {
    pushUnique(buildTermQuestion(term, glossary, lang, idx % 2 === 0 ? 'def-to-term' : 'term-to-def'));
  });

  // 3. Every lesson's built-in quiz question
  for (const lesson of mod.lessons) {
    pushUnique(buildLessonQuizQuestion(mod, lesson));
  }

  // 4. Before/After diagnostic questions for lessons that don't yet have 2 questions
  for (const lesson of mod.lessons) {
    if (picked.length >= 10) break;
    const exQ = buildExampleDiagnosticQuestion(mod, lesson, allFlat, lang);
    if (exQ) pushUnique(exQ);
  }

  return deterministicShuffle(picked, `mod-exam:${moduleId}:${picked.length}`).slice(0, 10);
}

/**
 * Compiles a 16-question Terminology & Craft Techniques Mastery Exam scoped to the user's course.
 */
export function buildTerminologyAssessment(
  course: CompiledCourse,
  glossary: GlossaryTerm[],
  lang: Language,
  seedSuffix = '',
): AssessmentQuestion[] {
  const enrolledModIds = new Set(course.modules.map((m) => m.id));
  const enrolledLessonIds = new Set(course.modules.flatMap((m) => m.lessons.map((l) => l.id)));

  const inCourse = glossary.filter((g) => enrolledModIds.has(g.moduleId) && enrolledLessonIds.has(g.lessonId));
  const inModule = glossary.filter((g) => enrolledModIds.has(g.moduleId) && !enrolledLessonIds.has(g.lessonId));
  const fallback = glossary.filter((g) => !enrolledModIds.has(g.moduleId));

  const ordered = [
    ...deterministicShuffle(inCourse, `terms:in:${seedSuffix}`),
    ...deterministicShuffle(inModule, `terms:mod:${seedSuffix}`),
    ...deterministicShuffle(fallback, `terms:fb:${seedSuffix}`),
  ].slice(0, 16);

  return ordered.map((term, idx) =>
    buildTermQuestion(term, glossary, lang, idx % 2 === 0 ? 'def-to-term' : 'term-to-def'),
  );
}

/**
 * Compiles a 12-question Diagnostic & Editing Exam ("Spot & fix the flaw in real excerpts").
 */
export function buildDiagnosticAssessment(
  course: CompiledCourse,
  curated: AssessmentQuestion[],
  lang: Language,
  seedSuffix = '',
): AssessmentQuestion[] {
  const enrolledModIds = new Set(course.modules.map((m) => m.id));
  const enrolledLessonIds = new Set(course.modules.flatMap((m) => m.lessons.map((l) => l.id)));
  const allFlat = flattenCourseLessons(course);

  const curatedMatches = curated.filter(
    (q) => (q.kind === 'diagnosis' || q.kind === 'technique') && enrolledModIds.has(q.moduleId) && enrolledLessonIds.has(q.lessonId),
  );
  const curatedFallback = curated.filter(
    (q) => (q.kind === 'diagnosis' || q.kind === 'technique') && !curatedMatches.includes(q),
  );

  const picked: AssessmentQuestion[] = [
    ...deterministicShuffle(curatedMatches, `diag:c:${seedSuffix}`).slice(0, 8),
  ];
  const seen = new Set(picked.map((q) => q.id));

  // Add before/after diagnostic questions from enrolled lessons
  const exCandidates = deterministicShuffle(allFlat, `diag:ex:${seedSuffix}`);
  for (const { mod, lesson } of exCandidates) {
    if (picked.length >= 12) break;
    const q = buildExampleDiagnosticQuestion(mod, lesson, allFlat, lang);
    if (q && !seen.has(q.id)) {
      seen.add(q.id);
      picked.push(q);
    }
  }

  for (const q of deterministicShuffle(curatedFallback, `diag:fb:${seedSuffix}`)) {
    if (picked.length >= 12) break;
    if (!seen.has(q.id)) {
      seen.add(q.id);
      picked.push(q);
    }
  }

  return picked.slice(0, 12);
}

/**
 * Compiles a Comprehensive Final Course Exam (20–24 balanced questions spanning every module
 * in the user's current course + terms + diagnostics + practical application).
 */
export function buildFinalCourseAssessment(
  course: CompiledCourse,
  glossary: GlossaryTerm[],
  curated: AssessmentQuestion[],
  lang: Language,
  seedSuffix = '',
): AssessmentQuestion[] {
  const allFlat = flattenCourseLessons(course);
  const picked: AssessmentQuestion[] = [];
  const seen = new Set<string>();
  const add = (q: AssessmentQuestion | null | undefined) => {
    if (!q || seen.has(q.id)) return false;
    seen.add(q.id);
    picked.push(q);
    return true;
  };

  // Guarantee at least 1 question from EVERY module in the compiled course
  for (const mod of course.modules) {
    const modLessonIds = new Set(mod.lessons.map((l) => l.id));
    const curatedForMod = curated.find((q) => q.moduleId === mod.id && modLessonIds.has(q.lessonId));
    if (curatedForMod) {
      add(curatedForMod);
    } else {
      const lessonWithQuiz = deterministicShuffle(mod.lessons, `final:${mod.id}:${seedSuffix}`).find((l) => l.quiz);
      if (lessonWithQuiz) add(buildLessonQuizQuestion(mod, lessonWithQuiz));
    }
  }

  // Add terminology mastery questions (at least 5)
  const termQs = buildTerminologyAssessment(course, glossary, lang, `final:${seedSuffix}`);
  for (const tq of termQs.slice(0, 6)) {
    if (picked.length >= 24) break;
    add(tq);
  }

  // Fill remaining slots up to 24 with diagnostic & lesson quizzes
  const diagQs = buildDiagnosticAssessment(course, curated, lang, `final:${seedSuffix}`);
  for (const dq of diagQs) {
    if (picked.length >= 24) break;
    add(dq);
  }
  for (const { mod, lesson } of deterministicShuffle(allFlat, `final:rest:${seedSuffix}`)) {
    if (picked.length >= 24) break;
    add(buildLessonQuizQuestion(mod, lesson));
  }

  return deterministicShuffle(picked, `final:mix:${seedSuffix}`).slice(0, 24);
}

/**
 * Compiles a targeted Remediation Retake Exam strictly covering the user's weak lessons.
 */
export function buildRemediationAssessment(
  course: CompiledCourse,
  weakLessonIds: string[],
  glossary: GlossaryTerm[],
  curated: AssessmentQuestion[],
  lang: Language,
): AssessmentQuestion[] {
  const weakSet = new Set(weakLessonIds);
  const allFlat = flattenCourseLessons(course);
  const picked: AssessmentQuestion[] = [];
  const seen = new Set<string>();
  const add = (q: AssessmentQuestion | null | undefined) => {
    if (!q || seen.has(q.id)) return;
    seen.add(q.id);
    picked.push(q);
  };

  for (const q of curated) {
    if (weakSet.has(q.lessonId)) add(q);
  }
  for (const term of glossary) {
    if (weakSet.has(term.lessonId)) add(buildTermQuestion(term, glossary, lang, 'def-to-term'));
  }
  for (const { mod, lesson } of allFlat) {
    if (!weakSet.has(lesson.id)) continue;
    add(buildLessonQuizQuestion(mod, lesson));
    const exQ = buildExampleDiagnosticQuestion(mod, lesson, allFlat, lang);
    if (exQ) add(exQ);
  }

  return deterministicShuffle(picked, `remed:${weakLessonIds.join(',')}`).slice(0, 15);
}

/**
 * Evaluates answers, computes mastery breakdown by cognitive kind, and constructs
 * a structured Remediation Plan grouped by weak modules & lessons.
 */
export function evaluateAssessment(
  questions: AssessmentQuestion[],
  answers: Record<string, number>,
  course: CompiledCourse,
  allCatalogModules?: AcademyModule[],
): AssessmentEvaluation {
  const byKind: Record<AssessmentQuestionKind, { correct: number; total: number; percent: number }> = {
    term: { correct: 0, total: 0, percent: 0 },
    technique: { correct: 0, total: 0, percent: 0 },
    diagnosis: { correct: 0, total: 0, percent: 0 },
    application: { correct: 0, total: 0, percent: 0 },
  };

  const moduleMap = new Map<string, AcademyModule>();
  for (const m of allCatalogModules ?? []) moduleMap.set(m.id, m);
  for (const m of course.modules) moduleMap.set(m.id, m);

  let correct = 0;
  const missedQuestions: AssessmentQuestion[] = [];
  const lessonHits = new Map<string, { ok: number; miss: number }>();

  for (const q of questions) {
    const isOk = answers[q.id] === q.correctIndex;
    byKind[q.kind].total += 1;
    const lh = lessonHits.get(q.lessonId) ?? { ok: 0, miss: 0 };
    if (isOk) {
      correct += 1;
      byKind[q.kind].correct += 1;
      lh.ok += 1;
    } else {
      missedQuestions.push(q);
      lh.miss += 1;
    }
    lessonHits.set(q.lessonId, lh);
  }

  for (const k of Object.keys(byKind) as AssessmentQuestionKind[]) {
    const b = byKind[k];
    b.percent = b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0;
  }

  const total = questions.length;
  const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
  const passed = percent >= PASS_THRESHOLD;
  const tier: AssessmentEvaluation['tier'] =
    percent >= 90 ? 'mastery' : percent >= PASS_THRESHOLD ? 'solid' : percent >= 50 ? 'has_gaps' : 'needs_base';

  const correctLessonIds: string[] = [];
  const missedLessonIds: string[] = [];
  for (const [lid, counts] of lessonHits.entries()) {
    if (counts.miss > 0) missedLessonIds.push(lid);
    else if (counts.ok > 0) correctLessonIds.push(lid);
  }

  // Group missed questions by module -> lesson for crystal-clear remediation guidance
  const groupMap = new Map<string, RemediationModuleGroup>();
  for (const q of missedQuestions) {
    const mod = moduleMap.get(q.moduleId);
    const modTitle = mod?.title ?? q.moduleId;
    let group = groupMap.get(q.moduleId);
    if (!group) {
      group = { moduleId: q.moduleId, moduleTitle: modTitle, missedCount: 0, lessons: [] };
      groupMap.set(q.moduleId, group);
    }
    group.missedCount += 1;

    let item = group.lessons.find((l) => l.lessonId === q.lessonId);
    if (!item) {
      const lesson = mod?.lessons.find((l) => l.id === q.lessonId);
      item = {
        lessonId: q.lessonId,
        lessonTitle: lesson?.title ?? q.topicLabel,
        moduleId: q.moduleId,
        moduleTitle: modTitle,
        missedQuestions: [],
        lesson,
      };
      group.lessons.push(item);
    }
    item.missedQuestions.push(q);
  }

  const remediationGroups = [...groupMap.values()]
    .map((g) => ({
      ...g,
      lessons: [...g.lessons].sort((a, b) => b.missedQuestions.length - a.missedQuestions.length),
    }))
    .sort((a, b) => b.missedCount - a.missedCount);

  return {
    total,
    correct,
    percent,
    passed,
    tier,
    byKind,
    missedQuestions,
    correctLessonIds,
    missedLessonIds,
    missedModuleIds: remediationGroups.map((g) => g.moduleId),
    remediationGroups,
  };
}

/**
 * Updates persisted AcademyProgress after completing any assessment:
 * records attempt history, flags missed lessons for review, and clears review flags on mastered lessons.
 */
export function applyAssessmentToProgress(
  progress: AcademyProgress,
  mode: AssessmentMode,
  targetId: string,
  title: string,
  evaluation: AssessmentEvaluation,
): AcademyProgress {
  const attempt: AssessmentAttempt = {
    id: `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    mode,
    targetId,
    title,
    date: new Date().toISOString(),
    total: evaluation.total,
    correct: evaluation.correct,
    percent: evaluation.percent,
    passed: evaluation.passed,
    missedLessonIds: evaluation.missedLessonIds,
    missedModuleIds: evaluation.missedModuleIds,
    byKind: Object.fromEntries(
      (Object.entries(evaluation.byKind) as Array<[AssessmentQuestionKind, { correct: number; total: number }]>)
        .filter(([, v]) => v.total > 0)
        .map(([k, v]) => [k, { correct: v.correct, total: v.total }]),
    ),
  };

  const reviewSet = new Set(progress.needsReviewLessons ?? []);
  for (const lid of evaluation.correctLessonIds) reviewSet.delete(lid);
  for (const lid of evaluation.missedLessonIds) reviewSet.add(lid);

  const nextQueue = (progress.remediationQueue ?? []).filter((lid) => reviewSet.has(lid));

  return {
    ...progress,
    assessmentHistory: [attempt, ...(progress.assessmentHistory ?? [])].slice(0, 50),
    needsReviewLessons: [...reviewSet],
    remediationQueue: nextQueue,
  };
}
