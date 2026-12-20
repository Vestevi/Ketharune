import { useState, useEffect, useCallback, useLayoutEffect, useId, useRef, useMemo } from 'react';
import { ChevronLeft, ChevronRight, ArrowLeft, List, Lightbulb, Keyboard, Compass } from 'lucide-react';
import { useStore } from '../store/useStore';
import { t } from '../i18n';
import type { ViewMode } from '../types';

interface StepPart {
  label: string;
  desc: string;
}

interface TutorialStep {
  id: string;
  module: string;
  title: string;
  description: string;
  why: string;
  view?: ViewMode;
  selector?: string;
  preferredPos?: 'top' | 'bottom' | 'left' | 'right' | 'corner' | 'center';
  needsSidebar?: boolean;
  needsInspector?: boolean;
  parts?: StepPart[];
  shortcuts?: string[];
  practice?: string;
}

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

const STEPS: TutorialStep[] = [
  {
    id: 'welcome',
    module: 'Основы',
    title: 'Устройство Ketharune',
    description:
      'Единый файл проекта связывает текст рукописи, заметки о мире, сюжетные линии, граф связей и статистику. Правка в одном разделе обновляет все остальные разделы.',
    why: 'Вместо разрозненных папок Word, таблиц Excel и стикеров всё живёт в одной связанной системе — вы не теряете факты, не переписываете правки вручную и всегда видите проект целиком.',
    view: 'editor',
    preferredPos: 'center',
    parts: [
      { label: 'Интерактивный тур', desc: 'На каждом шаге открывается нужный раздел и подсвечивается целевая область' },
      { label: 'Оглавление в шапке', desc: 'Переход к любому из 24 разделов в один клик' },
      { label: 'Надёжность данных', desc: 'Автосохранение, резервные копии при записи и восстановление из корзины' },
    ],
    shortcuts: ['← / →', 'Home / End', 'Esc'],
    practice: 'Откройте «Оглавление» вверху карточки, чтобы сразу перейти к нужному инструменту.',
  },
  {
    id: 'binder',
    module: 'Основы',
    title: 'Дерево рукописи (Binder)',
    description:
      'Иерархия папок, глав и сцен проекта. Служит для построения порядка повествования, быстрого перехода и управления файлами.',
    why: 'Разбивать текст на отдельные сцены лучше, чем писать всё в одном файле на 200 страниц: сцену можно переставить, объединить, пометить статусом или исключить из экспорта за секунду, не ломая остальную рукопись.',
    view: 'editor',
    selector: '[data-tutorial="binder"]',
    preferredPos: 'right',
    needsSidebar: true,
    parts: [
      { label: 'Создание элементов', desc: 'Кнопка «+» добавляет документ или папку внутрь выбранного раздела' },
      { label: 'Порядок и вложенность', desc: 'Перетаскивание (Drag & Drop) перемещает сцены между главами и в корень' },
      { label: 'Закреплённые и дубликаты', desc: 'Булавка выносит ключевые сцены вверх списка, копия дублирует ветку целиком' },
      { label: 'Поиск и корзина', desc: 'Фильтр ищет по заголовкам и тексту; корзина хранит удалённое до полной очистки' },
    ],
    practice: 'Закрепите текущую главу булавкой, чтобы возвращаться к ней без поиска по дереву.',
  },
  {
    id: 'views',
    module: 'Основы',
    title: 'Режимы работы (Views)',
    description:
      'Переключатель рабочих пространств: от чистого письма до доски карточек, таймлайна, графа связей, базы данных и Академии письма.',
    why: 'Мозгу трудно одновременно сочинять фразы и держать в голове всю архитектуру книги. Переключая режимы, вы смотрите на одни и те же данные под нужным углом — как редактор, архитектор или писатель.',
    view: 'editor',
    selector: '[data-tutorial="view-nav"]',
    preferredPos: 'bottom',
    parts: [
      { label: 'Текст и планирование', desc: 'Редактор, Пробковая доска, Структура, Таймлайн и База данных' },
      { label: 'Мир и анализ', desc: 'Исследования, Карта разума, Граф фрагментов, Аналитика и ИИ-соавтор' },
    ],
    practice: 'Создайте сцену в Редакторе и сразу проверьте её появление в Доске карточек и Базе данных.',
  },
  {
    id: 'project-settings',
    module: 'Основы',
    title: 'Паспорт и цели проекта',
    description:
      'Общие параметры произведения: жанровый формат, автор, замысел, объёмные цели и правила компиляции.',
    why: 'Записанные заранее замысел, конфликт и дневная цель работают как якорь: вы не расползаетесь в сторону в середине работы и видите реальный срок завершения вместо абстрактного «когда-нибудь допишу».',
    view: 'editor',
    selector: '[data-tutorial="project-settings"]',
    preferredPos: 'bottom',
    parts: [
      { label: 'Форма и концепция', desc: '24 формата (роман, киносценарий, пьеса, игра и др.), автор, конфликт и тема' },
      { label: 'Цели по словам', desc: 'Общая цель рукописи и дневная норма отображаются в нижней строке состояния' },
      { label: 'Стиль выпуска', desc: 'Разделитель сцен (* * *) и формат библиографических сносок' },
    ],
    practice: 'Задайте дневную цель 500–1000 слов: строка состояния покажет живой прогресс прямо во время письма.',
  },
  {
    id: 'editor',
    module: 'Редактор',
    title: 'Рабочая область редактора',
    description:
      'Пространство набора текста без визуального шума. Внизу отображаются объём текущей сцены, её личная цель и расчётное время чтения.',
    why: 'Отделяя процесс письма от сложной вёрстки страниц, вы не отвлекаетесь на поля, шрифты и разрывы страниц — а при необходимости можете открыть два документа рядом в разделённом экране.',
    view: 'editor',
    selector: '[data-tutorial="editor"]',
    preferredPos: 'corner',
    parts: [
      { label: 'Типографика экрана', desc: 'В настройках задаются ширина колонки, размер кегля, интерлиньяж и 200+ шрифтов' },
      { label: 'Живые счётчики', desc: 'Подсчёт слов, символов и времени чтения обновляется при каждом нажатии клавиши' },
      { label: 'Мобильная адаптация', desc: 'Область набора автоматически отступает от экранной клавиатуры' },
    ],
    shortcuts: ['Ctrl+S'],
    practice: 'Укажите целевой объём сцены в Инспекторе и отслеживайте заполнение прямо под текстом.',
  },
  {
    id: 'editor-toolbar',
    module: 'Редактор',
    title: 'Форматирование, типографика и [[ссылки]]',
    description:
      'Панель под заголовком расставляет разметку Markdown, приводит пунктуацию к издательскому стандарту и связывает сцены между собой.',
    why: 'Простая разметка Markdown и кнопка «Типографика» лучше ручного форматирования: оформление не сбивает темп мысли, не ломается при экспорте в EPUB/PDF/DOCX, а [[ссылки]] автоматически строят карту связей.',
    view: 'editor',
    selector: '[data-tutorial="editor-toolbar"]',
    preferredPos: 'bottom',
    parts: [
      { label: 'Базовая разметка', desc: 'Жирный (**), курсив (*), заголовки (##), цитаты (>), списки (-) и разделитель сцен' },
      { label: 'Кнопка «Типографика»', desc: 'Заменяет прямые кавычки на «ёлочки», дефисы между пробелами на тире (—) и ... на …' },
      { label: 'Автодополнение [[...]]', desc: 'Введите две квадратные скобки [[ — откроется список сцен для мгновенной вставки ссылки' },
    ],
    shortcuts: ['Ctrl+B', 'Ctrl+I', '[['],
    practice: 'Выделите абзац с диалогами и нажмите «Типографика» — кавычки и тире выровняются за одно действие.',
  },
  {
    id: 'editor-actions',
    module: 'Редактор',
    title: 'Инструменты редактора',
    description:
      'Верхняя панель инструментов сцены: разделённый экран, подсветка стиля, предпросмотр, озвучка текста, поиск, печатная машинка и звуки.',
    why: 'Чтение вслух и подсветка сложных фраз ломают «эффект замыленного глаза» — вместо того чтобы перечитывать текст про себя и пропускать сбои, вы сразу слышите и видите слабые места.',
    view: 'editor',
    selector: '[data-tutorial="editor-actions"]',
    preferredPos: 'bottom',
    parts: [
      { label: 'Предпросмотр Markdown', desc: 'Делит экран пополам; вики-ссылки в окне предпросмотра кликабельны' },
      { label: 'Чтение вслух (TTS)', desc: 'Озвучивает выделенный фрагмент или весь документ системным синтезатором речи' },
      { label: 'Поиск и замена (Aa / .*)', desc: 'Учёт регистра, регулярные выражения, пошаговый переход и массовая замена' },
      { label: 'Typewriter и стиль', desc: 'Удержание активной строки по центру экрана, оценка стиля 0–10 и чистая печать' },
    ],
    shortcuts: ['Ctrl+F'],
    practice: 'Включите чтение вслух для проверки ритма диалогов: ухо сразу ловит сбои и лишние повторы.',
  },
  {
    id: 'scratchpad',
    module: 'Редактор',
    title: 'Быстрый блокнот (Scratchpad)',
    description:
      'Сквозное окно черновиков проекта, доступное из любого режима работы. Записи сохраняются внутри проекта отдельно от рукописи.',
    why: 'Когда во время письма приходит сторонняя идея, хуже всего бросать сцену и идти искать нужную папку — блокнот ловит мысль за секунду и позволяет вернуться к текущему абзацу без потери потока.',
    view: 'editor',
    selector: '[data-tutorial="scratchpad"]',
    preferredPos: 'bottom',
    parts: [
      { label: 'Мгновенный вызов', desc: 'Открывается поверх текущего экрана и хранит идеи, реплики и факты до переноса в главы' },
      { label: 'Перенос в текст', desc: 'Кнопки копирования и вставки добавляют заметку в конец активного документа' },
    ],
    shortcuts: ['Ctrl+Shift+N'],
    practice: 'Фиксируйте случайные идеи по ходу правки в блокнот, чтобы не терять фокус на текущей сцене.',
  },
  {
    id: 'focus',
    module: 'Редактор',
    title: 'Режим фокуса и таймер сессий',
    description:
      'Устраняет отвлекающие элементы и превращает письмо в измеримые сессии с фоновыми звуками и учётом скорости набора.',
    why: 'Короткий ограниченный спринт на 20–25 минут с чистым экраном и мягким фоновым шумом работает намного лучше «бесконечного сидения за текстом»: мозгу проще стартовать, когда виден финиш.',
    view: 'editor',
    selector: '[data-tutorial="focus-timer"]',
    preferredPos: 'bottom',
    parts: [
      { label: 'Режим фокуса', desc: 'Скрывает все панели вокруг текста; выход — по клавише Esc или F11' },
      { label: 'Таймер сессий', desc: 'Три режима работы: отсчёт времени, цель по словам или техника Помодоро' },
      { label: 'История и серия', desc: 'Завершённые сессии строят серию дней подряд и вычисляют продуктивный час' },
    ],
    shortcuts: ['F11', 'Esc'],
    practice: 'Запустите 25-минутный Помодоро перед сложной главой, чтобы зафиксировать темп в аналитике.',
  },
  {
    id: 'inspector',
    module: 'Метаданные',
    title: 'Инспектор: свойства, комментарии и снимки',
    description:
      'Карточка технических атрибутов, заметок на полях и версий выбранной сцены: от типа текста до пословного сравнения правок.',
    why: 'Снимки версий и заметки на полях заменяют хаос из файлов «Глава_1_финал_2.docx»: вы можете смело сокращать и переписывать текст, зная, что любой старый вариант можно сравнить и вернуть в 1 клик.',
    view: 'editor',
    selector: '[data-tutorial="inspector"]',
    preferredPos: 'left',
    needsInspector: true,
    parts: [
      { label: 'Классификация', desc: '11 типов текста (проза, сценарий, поэзия и др.), статус готовности, цветовая метка и теги' },
      { label: 'Компиляция и цель', desc: 'Переключатель «Включить» управляет попаданием сцены в итоговый экспорт' },
      { label: 'Синопсис и заметки', desc: 'Синопсис дублируется на карточках доски; заметки видны только автору' },
      { label: 'Снимки и Diff', desc: 'Фиксируйте версию перед крупной правкой и сравнивайте с текущим текстом построчно' },
    ],
    practice: 'Снимите флаг «Включить» с черновых набросков, чтобы они остались в проекте, но не попали в книгу.',
  },
  {
    id: 'inspector-links',
    module: 'Метаданные',
    title: 'Связи и несвязанные упоминания',
    description:
      'Панель взаимных переходов между сценами и автоматический поиск пропущенных ссылок по всей рукописи.',
    why: 'Чем длиннее проект, тем труднее помнить, где вы уже упоминали персонажа или артефакт. Автопоиск упоминаний связывает сцены сам — так вы не оставляете забытых сюжетных ружей и противоречий.',
    view: 'editor',
    selector: '[data-tutorial="inspector"]',
    preferredPos: 'left',
    needsInspector: true,
    parts: [
      { label: 'Входящие и исходящие', desc: 'Список документов, ссылающихся на текущую сцену и упомянутых в ней' },
      { label: 'Несвязанные упоминания', desc: 'Находит точные названия сцен без скобок [[...]] в других текстах проекта' },
      { label: 'Связь в 1 клик', desc: 'Кнопка «Связать» оборачивает найденное упоминание в [[ссылку]] и добавляет ребро в граф' },
    ],
    practice: 'Раскройте «Связи и упоминания» справа и проверьте «Несвязанные упоминания» — граф пополнится сам.',
  },
  {
    id: 'corkboard',
    module: 'Планирование',
    title: 'Пробковая доска (Corkboard)',
    description:
      'Визуальная доска сцен в виде карточек с режимами «Сетка», «Канбан» по статусам и «По главам» для оценки ритма книги.',
    why: 'Оценивать темп книги, перелистывая сотни страниц сплошного текста, почти невозможно. Короткие карточки с синопсисами и цветовыми метками показывают провисания и дисбаланс глав с одного взгляда.',
    view: 'corkboard',
    selector: '[data-tutorial="corkboard-view"]',
    preferredPos: 'corner',
    parts: [
      { label: 'Фильтр и сетка', desc: 'Отбор по статусу готовности и настраиваемое число колонок (2–6) в настройках' },
      { label: 'Правка на карточке', desc: 'Синопсис редактируется прямо на доске; двойной клик открывает полный текст сцены' },
      { label: 'Перестановка', desc: 'Перетаскивание карточки меняет реальный порядок глав в рукописи' },
    ],
    practice: 'Сведите каждую сцену к двум предложениям синопсиса — провалы темпа станут видны сразу.',
  },
  {
    id: 'outline',
    module: 'Планирование',
    title: 'Структура и сюжетные линии',
    description:
      'Двухпанельный планировщик: редактируемая таблица документов слева и параллельные сюжетные линии (биты) с актами справа.',
    why: 'В отличие от плоского списка, раздельные сюжетные линии показывают, не пропал ли второстепенный конфликт на 10 глав и действительно ли все ветки сходятся к кульминации.',
    view: 'outline',
    selector: '[data-tutorial="outline-view"]',
    preferredPos: 'corner',
    parts: [
      { label: 'Левая колонка (Дерево)', desc: 'Быстрый сдвиг глав вверх/вниз, вложение в папки, просмотр статусов и объёма слов' },
      { label: 'Правая колонка (Линии)', desc: 'Независимые арки (главная интрига, любовная линия, тайна) с номером акта и цветом' },
      { label: 'Привязка битов', desc: 'Каждый ключевой поворот привязывается к конкретной сцене для быстрого перехода' },
    ],
    practice: 'Ведите отдельную сюжетную линию для каждого второстепенного героя, чтобы не терять его в середине книги.',
  },
  {
    id: 'timeline',
    module: 'Планирование',
    title: 'Таймлайн и сюжетные арки',
    description:
      'Хронологическая шкала событий (список, лента и дорожки) с контролем логики времени и генератором драматургических структур.',
    why: 'Порядок глав в книге часто отличается от реального порядка событий во времени. Отдельный таймлайн ловит парадоксы («герой в двух городах сразу») до того, как их заметят читатели.',
    view: 'timeline',
    selector: '[data-tutorial="timeline-view"]',
    preferredPos: 'corner',
    parts: [
      { label: 'События и участники', desc: 'Дата, порядок, длительность и список персонажей на каждом отрезке' },
      { label: 'Поиск конфликтов', desc: 'Выявляет ситуации, когда один персонаж одновременно указан в двух разных точках' },
      { label: '8 готовых арок', desc: 'Шаблоны «Три акта», «Путь героя», «Save the Cat», «Кисётэнкэцу», «Снежинка» и другие' },
    ],
    practice: 'Используйте проверку конфликтов при нелинейном повествовании и параллельных главах.',
  },
  {
    id: 'database',
    module: 'Планирование',
    title: 'База данных и SQL',
    description:
      'Встроенная реляционная база данных SQLite 3 (с ER-схемой, импортом CSV и закладками SQL) и реестр документов проекта.',
    why: 'Когда у вас десятки персонажей, локаций, улик или источников, держать всё в заметках текстом ненадёжно — таблицы и SQL позволяют мгновенно фильтровать, группировать и проверять канон без единой ошибки.',
    view: 'database',
    selector: '[data-tutorial="database-view"]',
    preferredPos: 'corner',
    parts: [
      { label: 'Базы и конструктор таблиц', desc: 'Создавайте базы .db, добавляйте таблицы, столбцы, индексы и редактируйте ячейки двойным кликом' },
      { label: 'SQL-редактор и экспорт', desc: 'Выполняйте SELECT, INSERT, UPDATE, JOIN, CREATE/ALTER TABLE, выгружайте дампы .sql и CSV' },
      { label: 'Синхронизация и документы', desc: 'Переносите сцены, персонажей и локации в SQL-таблицы в 1 клик или работайте в реестре документов' },
    ],
    shortcuts: ['Ctrl+Enter'],
    practice: 'Нажмите «Синхронизировать проект» и выполните GROUP BY по статусам глав прямо в SQL-редакторе.',
  },
  {
    id: 'research',
    module: 'Мир и связи',
    title: 'Исследования (Библия мира)',
    description:
      'Структурированный справочник вселенной произведения: досье персонажей, карта отношений, локации, артефакты, источники и цитаты.',
    why: 'Хранить досье и цитаты в структурированных карточках лучше, чем в хаотичных заметках: вы видите карту отношений, автоподсчёт упоминаний в сценах и оформляете библиографию по ГОСТ/APA в 1 клик.',
    view: 'research',
    selector: '[data-tutorial="research-view"]',
    preferredPos: 'corner',
    parts: [
      { label: '5 вкладок категорий', desc: 'Персонажи (цель, потребность, изъян, арка, голос), Места, Предметы, Источники, Свои карточки' },
      { label: 'Настраиваемая анкета', desc: 'Скрывайте лишние поля карточки, возвращайте их при необходимости или добавляйте свои' },
      { label: 'Библиография', desc: 'Хранение ссылок, цитат и выходных данных источников для нон-фикшна и исторической прозы' },
    ],
    practice: 'Пропишите для ключевых героев «Цель» (чего хочет) и «Изъян» (что мешает) — конфликт сложится точнее.',
  },
  {
    id: 'mindmap',
    module: 'Мир и связи',
    title: 'Карта разума (Mind Map)',
    description:
      'Бесконечный холст для мозгового штурма, ветвления идей, кросс-связей и преобразования готовой карты прямо в папки рукописи.',
    why: 'На этапе поиска идеи линейный список сковывает ассоциации: пространственная карта позволяет свободно раскидать ветки, увидеть неожиданные связи, а затем в 1 клик превратить схему в реальный план глав.',
    view: 'mindmap',
    selector: '[data-tutorial="mindmap-view"]',
    preferredPos: 'corner',
    parts: [
      { label: 'Создание с клавиатуры', desc: 'Tab добавляет дочерний узел, Enter — соседний узел того же уровня, Delete — удаляет ветку' },
      { label: 'Связь с рукописью', desc: 'Любой узел привязывается к документу; двойной клик редактирует текст, автовыравнивание строит дерево' },
      { label: 'Экспорт схемы', desc: 'Выгрузка иерархии карты в структурированный текстовый план' },
    ],
    shortcuts: ['Tab', 'Enter', 'Delete'],
    practice: 'Раскидайте ключевые мотивы главы на карте и перенесите в текст одним автовыравниванием.',
  },
  {
    id: 'graph',
    module: 'Мир и связи',
    title: 'Граф фрагментов',
    description:
      'Сеть [[вики-ссылок]] и тегов с физикой Барнса — Хата, 2D/3D-режимом, 3D-планетой и гибридным рендером для тысяч узлов.',
    why: 'Дерево папок показывает только иерархию «где лежит файл», а граф показывает реальные смысловые связи: сразу видны изолированные сцены, центры притяжения сюжета и скрытые мосты между линиями.',
    view: 'graph',
    selector: '[data-tutorial="graph-view"]',
    preferredPos: 'corner',
    parts: [
      { label: 'Раскладки и режимы', desc: 'Силовая, радиальная, иерархическая, кластерная (Лувена) и пользовательская; локальный граф глубиной 1–4' },
      { label: '3D-режим и Планета', desc: 'Переключатель 2D / 3D с сохранением ручной расстановки узлов, 3D-раскладками (Сфера, Галактика, Спираль, Куб, Кластеры, Силовая) и конструктором 3D-планеты (8 форм, кольца, спутники, атмосфера)' },
      { label: 'Анализ и поиск пути', desc: 'PageRank, степень, мосты и близость узлов; поиск кратчайшей цепочки связей между двумя заметками' },
      { label: 'Закрепление и экспорт', desc: 'Фиксация позиции узлов (правый клик — Закрепить), сохранение видов и выгрузка PNG / SVG / JSON' },
    ],
    practice: 'Нажмите правую кнопку мыши на любом узле, чтобы открыть локальный граф, закрепить позицию или создать связь.',
  },
  {
    id: 'analytics',
    module: 'Анализ и выпуск',
    title: 'Аналитика стиля, ритма и серий',
    description:
      'Редакторский аудит для одной сцены или всей рукописи: чистота стиля, графики ритма, упоминания персонажей, грамматика и продуктивность.',
    why: 'Автор привыкает к собственным фразам и перестаёт замечать однообразный ритм, частые повторы и перекос объёма глав. Объективные графики и метрики сразу подсвечивают то, что ускользает от глаза.',
    view: 'analytics',
    selector: '[data-tutorial="analytics-view"]',
    preferredPos: 'corner',
    parts: [
      { label: 'Ритм, диалоги и повторы', desc: 'Доля диалогов, средняя длина фраз, баланс коротких/длинных предложений и частые повторы слов' },
      { label: 'Стиль (0–10) и Автофикс', desc: 'Поиск воды, канцеляризмов, двойных пробелов и повторов подряд с переходом к месту в тексте' },
      { label: 'Грамматика и индексы', desc: 'Офлайн-проверка грамматики, 8 формул читабельности, лексическая плотность и статистика фокус-сессий' },
    ],
    practice: 'Запустите проверку на «Весь проект», чтобы сравнить среднюю длину фраз и выявить затянутые главы.',
  },
  {
    id: 'ai',
    module: 'Анализ и выпуск',
    title: 'ИИ-соавтор',
    description:
      'Текстовый ассистент с ролями редакторов, контекстом Библии мира и безопасным предпросмотром изменений (Diff) перед заменой.',
    why: 'Использовать ИИ разумнее не для того, чтобы он писал «вместо вас», а как собеседника для проверки логики, выхода из ступора и поиска слабых мест — а Diff-предпросмотр не даёт ему незаметно сломать ваш голос.',
    view: 'ai',
    selector: '[data-tutorial="ai-view"]',
    preferredPos: 'corner',
    parts: [
      { label: 'Диалог с контекстом', desc: 'Модель автоматически получает текст активного документа при отправке запроса' },
      { label: '10 быстрых действий', desc: 'Продолжить, улучшить, сжать, переписать стиль, диалоги, имена, критика, план и перевод' },
      { label: 'Контроль доступа', desc: 'Локальная Ollama работает без отправки данных в сеть; системный промпт настраивается' },
    ],
    practice: 'Используйте быстрое действие «Критика» справа для поиска логических дыр без переписывания авторского слога.',
  },
  {
    id: 'search',
    module: 'Анализ и выпуск',
    title: 'Глобальный поиск и замена',
    description:
      'Полнотекстовый поиск (BM25) сразу по всем сценам, заголовкам, тегам и заметкам проекта с превью замены.',
    why: 'При переименовании героя или термина ручной обход глав почти всегда оставляет забытые упоминания. Глобальный поиск с предпросмотром и фильтром целого слова делает правку мгновенной и безопасной.',
    view: 'editor',
    selector: '[data-tutorial="search"]',
    preferredPos: 'bottom',
    parts: [
      { label: 'Фильтры точности', desc: 'Учёт регистра, поиск только целых слов и регулярные выражения (Regex)' },
      { label: 'Переход к фрагменту', desc: 'Клик по результату открывает нужную сцену и прокручивает текст прямо к совпадению' },
      { label: 'Массовая замена', desc: 'Безопасное переименование персонажа, топонима или термина по всей рукописи за раз' },
    ],
    shortcuts: ['Ctrl+Shift+F'],
    practice: 'При смене имени героя прогоните замену через глобальный поиск — проверьте совпадения перед заменой.',
  },
  {
    id: 'command-palette',
    module: 'Анализ и выпуск',
    title: 'Палитра команд и строка состояния',
    description:
      'Единый центр быстрого управления с клавиатуры (Ctrl+K) и постоянный индикатор состояния рукописи, целей и звуков внизу экрана.',
    why: 'Каждый раз тянуться мышью в меню — значит выбивать себя из ритма набора. Палитра команд и горячие клавиши (Ctrl+/) оставляют руки на клавиатуре, а строка состояния держит цели перед глазами.',
    view: 'editor',
    selector: '[data-tutorial="command-palette"]',
    preferredPos: 'bottom',
    parts: [
      { label: 'Палитра команд', desc: 'Запуск любых функций, смена тем/дизайна и мгновенный переход к документам по названию или тегу' },
      { label: 'Строка состояния внизу', desc: 'Показывает статус сохранения, цель рукописи, дневную цель и живой прирост за сессию (+N)' },
    ],
    shortcuts: ['Ctrl+K'],
    practice: 'Нажмите Ctrl+K и введите первые буквы нужного режима или главы — руки останутся на клавиатуре.',
  },
  {
    id: 'export',
    module: 'Анализ и выпуск',
    title: 'Компиляция и экспорт',
    description:
      'Сборка готовой книги, сценария или статьи из отмеченных глав в один из 10 поддерживаемых форматов с готовыми пресетами публикации.',
    why: 'Один и тот же черновик часто нужен в разных видах: PDF для печати, EPUB для читалки, DOCX для редактора. Пресеты компиляции собирают нужную вёрстку автоматически, не меняя исходный текст.',
    view: 'editor',
    selector: '[data-tutorial="export"]',
    preferredPos: 'bottom',
    parts: [
      { label: '10 форматов', desc: 'PDF, EPUB, DOCX, ODT, RTF, HTML, Markdown, LaTeX, FDX и TXT' },
      { label: 'Область выгрузки', desc: 'Вся рукопись с фильтром «Включить», отдельная папка или текущая сцена' },
      { label: 'Вёрстка книги', desc: 'Настройка оглавления, полей страницы, кегля, отступов, нумерации страниц и отбивок сцен' },
    ],
    practice: 'Для бета-ридеров и читалок выбирайте EPUB или PDF с включённым оглавлением; для редактора — DOCX.',
  },
  {
    id: 'settings-and-templates',
    module: 'Анализ и выпуск',
    title: 'Настройки, шаблоны и импорт',
    description:
      'Полная настройка среды работы, управление ресурсами, библиотека заготовок и перенос проектов из других программ.',
    why: 'Удобная среда снижает усталость глаз и барьер входа в работу: подберите комфортный шрифт, тему и шаблон один раз, чтобы каждый день сразу садиться за текст, а не за подготовку.',
    view: 'editor',
    selector: '[data-tutorial="settings"]',
    preferredPos: 'bottom',
    parts: [
      { label: 'Темы и дизайн', desc: 'Светлая, тёмная и сепия; классический или минималистичный дизайн; пользовательский фон; 5 языков' },
      { label: 'Система и ИИ', desc: 'Частота автосохранения, лимиты нагрузки графа и выбор модулей анализа' },
      { label: 'Шаблоны и импорт', desc: 'На стартовом экране — готовые и свои шаблоны, а также импорт папок Markdown и архивов рукописей (.scriv)' },
    ],
    practice: 'Повторно запустить этот тур всегда можно по кнопке выпускной шапочки вверху или в Настройках.',
  },
];

const VIEWPORT_MARGIN = 16;
const SPOTLIGHT_PAD = 6;
const TOOLTIP_GAP = 14;

function clamp(val: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.max(min, Math.min(max, val));
}

function rectsClose(a: RectBox | null, b: RectBox | null): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    Math.abs(a.top - b.top) < 1 &&
    Math.abs(a.left - b.left) < 1 &&
    Math.abs(a.width - b.width) < 1 &&
    Math.abs(a.height - b.height) < 1
  );
}

function measureRect(selector?: string): RectBox | null {
  if (!selector) return null;
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const left = Math.max(4, r.left - SPOTLIGHT_PAD);
  const top = Math.max(4, r.top - SPOTLIGHT_PAD);
  const right = Math.min(vw - 4, r.right + SPOTLIGHT_PAD);
  const bottom = Math.min(vh - 4, r.bottom + SPOTLIGHT_PAD);
  return {
    top,
    left,
    width: Math.max(16, right - left),
    height: Math.max(16, bottom - top),
  };
}

export function Tutorial({ onDone }: { onDone: () => void }) {
  const lang = useStore((st) => st.language);
  const setView = useStore((st) => st.setView);
  const sidebarVisible = useStore((st) => st.sidebarVisible);
  const inspectorVisible = useStore((st) => st.inspectorVisible);
  const toggleSidebar = useStore((st) => st.toggleSidebar);
  const toggleInspector = useStore((st) => st.toggleInspector);
  const closeTutorial = useStore((st) => st.closeTutorial);

  const maskId = useId();
  const [step, setStep] = useState(0);
  const [tocOpen, setTocOpen] = useState(false);
  const [showSkipDialog, setShowSkipDialog] = useState(false);
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [cardSize, setCardSize] = useState({ w: 440, h: 360 });
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  const tooltipRef = useRef<HTMLDivElement>(null);

  const current = STEPS[step];

  const groupedToc = useMemo(() => {
    const groups: Array<{ module: string; items: Array<{ index: number; step: TutorialStep }> }> = [];
    const byMod = new Map<string, Array<{ index: number; step: TutorialStep }>>();
    STEPS.forEach((s, idx) => {
      if (!byMod.has(s.module)) {
        const list: Array<{ index: number; step: TutorialStep }> = [];
        byMod.set(s.module, list);
        groups.push({ module: s.module, items: list });
      }
      byMod.get(s.module)!.push({ index: idx, step: s });
    });
    return groups;
  }, []);

  const finish = useCallback(() => {
    closeTutorial(true);
    onDone();
  }, [closeTutorial, onDone]);

  // Switch view & make required panels visible on step change
  useEffect(() => {
    if (current.view) {
      setView(current.view);
    }
    if (current.needsSidebar && !sidebarVisible) {
      toggleSidebar();
    }
    if (current.needsInspector && !inspectorVisible) {
      toggleInspector();
    }
  }, [step, current.view, current.needsSidebar, current.needsInspector, sidebarVisible, inspectorVisible, setView, toggleSidebar, toggleInspector]);

  // Track rendered tooltip size accurately so positioning never clips outside screen
  useLayoutEffect(() => {
    const el = tooltipRef.current;
    if (!el) return;
    const updateSize = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setCardSize((prev) =>
          Math.abs(prev.w - r.width) < 1 && Math.abs(prev.h - r.height) < 1
            ? prev
            : { w: r.width, h: r.height },
        );
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [step, lang, tocOpen]);

  // Poll cleanly until lazy view / target mounts, without flashing targetRect=null mid-transition
  useEffect(() => {
    if (!current.selector) {
      setTargetRect(null);
      return;
    }

    let cancelled = false;
    let attempts = 0;
    let rafId = 0;
    let timerId: number | undefined;

    const tryMeasure = () => {
      if (cancelled) return;
      const box = measureRect(current.selector);
      if (box) {
        setTargetRect((prev) => (rectsClose(prev, box) ? prev : box));
        return;
      }
      attempts += 1;
      if (attempts < 24) {
        timerId = window.setTimeout(() => {
          rafId = requestAnimationFrame(tryMeasure);
        }, 40);
      } else {
        setTargetRect(null);
      }
    };

    rafId = requestAnimationFrame(tryMeasure);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (timerId !== undefined) clearTimeout(timerId);
    };
  }, [step, current.selector, sidebarVisible, inspectorVisible]);

  // Re-measure on window resize / scroll
  useEffect(() => {
    const handleUpdate = () => {
      setVp({ w: window.innerWidth, h: window.innerHeight });
      if (current.selector) {
        const box = measureRect(current.selector);
        if (box) setTargetRect((prev) => (rectsClose(prev, box) ? prev : box));
      }
    };
    window.addEventListener('resize', handleUpdate);
    window.addEventListener('scroll', handleUpdate, true);
    return () => {
      window.removeEventListener('resize', handleUpdate);
      window.removeEventListener('scroll', handleUpdate, true);
    };
  }, [current.selector]);

  const next = useCallback(() => {
    setTocOpen(false);
    if (step < STEPS.length - 1) setStep((s) => s + 1);
    else finish();
  }, [step, finish]);

  const prev = useCallback(() => {
    setTocOpen(false);
    if (step > 0) setStep((s) => s - 1);
  }, [step]);

  const skipStep = useCallback(() => {
    if (step < STEPS.length - 1) setStep((s) => s + 1);
    else finish();
    setShowSkipDialog(false);
  }, [step, finish]);

  const skipAll = useCallback(() => {
    setShowSkipDialog(false);
    finish();
  }, [finish]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (tocOpen) {
          setTocOpen(false);
        } else {
          setShowSkipDialog((v) => !v);
        }
      } else if (!showSkipDialog && e.key === 'ArrowRight') {
        e.preventDefault();
        next();
      } else if (!showSkipDialog && e.key === 'ArrowLeft') {
        e.preventDefault();
        prev();
      } else if (!showSkipDialog && e.key === 'Home') {
        e.preventDefault();
        setTocOpen(false);
        setStep(0);
      } else if (!showSkipDialog && e.key === 'End') {
        e.preventDefault();
        setTocOpen(false);
        setStep(STEPS.length - 1);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [showSkipDialog, tocOpen, next, prev]);

  // Calculate fixed pixel coordinates strictly clamped inside viewport (and below desktop TitleBar)
  const computePosition = (): { top: number; left: number } => {
    const titleBarEl = document.querySelector('.app-titlebar');
    const topSafe = Math.max(VIEWPORT_MARGIN, (titleBarEl ? titleBarEl.getBoundingClientRect().height : 0) + 10);
    const cw = Math.min(cardSize.w, vp.w - VIEWPORT_MARGIN * 2);
    const ch = Math.min(cardSize.h, vp.h - topSafe - VIEWPORT_MARGIN);
    const maxL = Math.max(VIEWPORT_MARGIN, vp.w - cw - VIEWPORT_MARGIN);
    const maxT = Math.max(topSafe, vp.h - ch - VIEWPORT_MARGIN);

    const pos = current.preferredPos ?? 'center';
    if (!targetRect || pos === 'center') {
      return {
        left: clamp((vp.w - cw) / 2, VIEWPORT_MARGIN, maxL),
        top: clamp((vp.h - ch) / 2, topSafe, maxT),
      };
    }

    if (pos === 'corner') {
      return { left: maxL, top: maxT };
    }

    const fitsRight = targetRect.left + targetRect.width + TOOLTIP_GAP + cw <= vp.w - VIEWPORT_MARGIN;
    const fitsLeft = targetRect.left - TOOLTIP_GAP - cw >= VIEWPORT_MARGIN;
    const fitsBottom = targetRect.top + targetRect.height + TOOLTIP_GAP + ch <= vp.h - VIEWPORT_MARGIN;
    const fitsTop = targetRect.top - TOOLTIP_GAP - ch >= topSafe;

    let side: 'right' | 'left' | 'bottom' | 'top' = pos;
    if (side === 'right' && !fitsRight) side = fitsLeft ? 'left' : fitsBottom ? 'bottom' : fitsTop ? 'top' : 'right';
    if (side === 'left' && !fitsLeft) side = fitsRight ? 'right' : fitsBottom ? 'bottom' : fitsTop ? 'top' : 'left';
    if (side === 'bottom' && !fitsBottom) side = fitsTop ? 'top' : fitsRight ? 'right' : fitsLeft ? 'left' : 'bottom';
    if (side === 'top' && !fitsTop) side = fitsBottom ? 'bottom' : fitsRight ? 'right' : fitsLeft ? 'left' : 'top';

    if (side === 'right') {
      return {
        left: clamp(targetRect.left + targetRect.width + TOOLTIP_GAP, VIEWPORT_MARGIN, maxL),
        top: clamp(targetRect.top + targetRect.height / 2 - ch / 2, topSafe, maxT),
      };
    }
    if (side === 'left') {
      return {
        left: clamp(targetRect.left - TOOLTIP_GAP - cw, VIEWPORT_MARGIN, maxL),
        top: clamp(targetRect.top + targetRect.height / 2 - ch / 2, topSafe, maxT),
      };
    }
    if (side === 'bottom') {
      return {
        left: clamp(targetRect.left + targetRect.width / 2 - cw / 2, VIEWPORT_MARGIN, maxL),
        top: clamp(targetRect.top + targetRect.height + TOOLTIP_GAP, topSafe, maxT),
      };
    }
    return {
      left: clamp(targetRect.left + targetRect.width / 2 - cw / 2, VIEWPORT_MARGIN, maxL),
      top: clamp(targetRect.top - TOOLTIP_GAP - ch, topSafe, maxT),
    };
  };

  const pos = computePosition();
  const progress = ((step + 1) / STEPS.length) * 100;

  return (
    <div className="fixed inset-0 z-[9999] pointer-events-auto">
      {/* Click outside target/card triggers skip dialog */}
      <div className="absolute inset-0" onClick={() => setShowSkipDialog(true)} />

      {/* SVG backdrop with rounded spotlight cutout */}
      <svg className="fixed inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {targetRect && (
              <rect
                x={targetRect.left}
                y={targetRect.top}
                width={targetRect.width}
                height={targetRect.height}
                rx={12}
                ry={12}
                fill="black"
                style={{ transition: 'all 0.28s cubic-bezier(0.22, 1, 0.36, 1)' }}
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(16, 14, 12, 0.62)"
          mask={`url(#${maskId})`}
        />
      </svg>

      {/* Subtle accent spotlight frame */}
      {targetRect && (
        <div
          className="fixed pointer-events-none rounded-xl border-2 border-accent dark:border-dark-accent"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
            boxShadow: '0 0 0 4px rgba(217, 119, 6, 0.20)',
            transition: 'all 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      )}

      {/* Docked / smoothly positioned tutorial card */}
      <div
        ref={tooltipRef}
        onClick={(e) => e.stopPropagation()}
        className="fixed z-[10000] bg-paper dark:bg-dark-bg rounded-2xl shadow-2xl p-5 w-[440px] max-w-[calc(100vw-32px)] max-h-[calc(100vh-32px)] overflow-y-auto custom-scrollbar border border-border-light dark:border-dark-border"
        style={{
          top: pos.top,
          left: pos.left,
          transition: 'top 0.28s cubic-bezier(0.22, 1, 0.36, 1), left 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent/15 text-accent dark:text-dark-accent text-[11px] font-semibold">
              <Compass className="w-3 h-3" />
              <span>{t(lang, current.module)}</span>
            </span>
            <span className="text-[11px] font-semibold tabular-nums text-ink-tertiary dark:text-dark-text-tertiary">
              {step + 1} / {STEPS.length}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setTocOpen((v) => !v)}
              className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 transition-colors ${tocOpen ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary dark:text-dark-text-secondary'}`}
              title={t(lang, 'Оглавление')}
            >
              <List className="w-3.5 h-3.5" />
              <span>{t(lang, 'Оглавление')}</span>
            </button>
            <button
              onClick={() => setShowSkipDialog(true)}
              className="px-2 py-1 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary hover:text-ink dark:hover:text-dark-text transition-colors text-[11px] font-medium flex items-center gap-1"
              title={t(lang, 'Выйти из гайда')}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t(lang, 'Выйти')}</span>
            </button>
          </div>
        </div>

        {/* Progress bar */}
        <div className="w-full h-1.5 bg-border-light dark:bg-dark-border rounded-full mb-3.5 overflow-hidden">
          <div
            className="h-full bg-accent dark:bg-dark-accent rounded-full transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        {tocOpen ? (
          <div className="mb-3 rounded-xl bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border p-3 max-h-[55vh] overflow-y-auto custom-scrollbar space-y-3">
            {groupedToc.map((g) => (
              <div key={g.module}>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-tertiary dark:text-dark-text-tertiary mb-1 px-1.5">
                  {t(lang, g.module)}
                </div>
                <div className="space-y-0.5">
                  {g.items.map(({ index, step: s }) => {
                    const active = index === step;
                    return (
                      <button
                        key={s.id}
                        onClick={() => {
                          setStep(index);
                          setTocOpen(false);
                        }}
                        className={`w-full text-left px-2 py-1.5 rounded-lg text-xs flex items-center gap-2 transition-colors ${active ? 'bg-accent/15 text-accent dark:text-dark-accent font-semibold' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink dark:text-dark-text'}`}
                      >
                        <span className="w-5 text-[10px] tabular-nums text-ink-tertiary dark:text-dark-text-tertiary shrink-0">
                          {index + 1}.
                        </span>
                        <span className="truncate">{t(lang, s.title)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            <h2 className="text-base font-bold mb-1.5 text-ink dark:text-dark-text">{t(lang, current.title)}</h2>
            <p className="text-xs text-ink-secondary dark:text-dark-text-secondary mb-2.5 leading-relaxed">
              {t(lang, current.description)}
            </p>

            {current.why && (
              <div className="mb-3 rounded-xl bg-emerald-500/8 dark:bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 flex items-start gap-2 text-xs leading-snug">
                <Compass className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">{t(lang, 'В чём идея')}: </span>
                  <span className="text-ink dark:text-dark-text">{t(lang, current.why)}</span>
                </div>
              </div>
            )}

            {current.parts && current.parts.length > 0 && (
              <div className="mb-3 rounded-xl bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border p-3 space-y-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-tertiary dark:text-dark-text-tertiary">
                  {t(lang, 'Устройство и функции')}
                </div>
                {current.parts.map((part) => (
                  <div key={part.label} className="flex items-start gap-2 text-xs leading-snug">
                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-accent dark:bg-dark-accent flex-shrink-0" />
                    <div>
                      <span className="font-semibold text-ink dark:text-dark-text">{t(lang, part.label)}: </span>
                      <span className="text-ink-secondary dark:text-dark-text-secondary">{t(lang, part.desc)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {current.shortcuts && current.shortcuts.length > 0 && (
              <div className="mb-3 flex items-center flex-wrap gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1 text-ink-tertiary dark:text-dark-text-tertiary mr-1">
                  <Keyboard className="w-3.5 h-3.5" />
                  <span>{t(lang, 'Горячие клавиши')}:</span>
                </span>
                {current.shortcuts.map((sc) => (
                  <kbd
                    key={sc}
                    className="px-1.5 py-0.5 rounded bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border font-mono text-[10px] text-ink dark:text-dark-text"
                  >
                    {sc}
                  </kbd>
                ))}
              </div>
            )}

            {current.practice && (
              <div className="mb-3.5 rounded-xl bg-accent/10 border border-accent/20 px-3 py-2 flex items-start gap-2 text-xs leading-snug">
                <Lightbulb className="w-3.5 h-3.5 text-accent dark:text-dark-accent shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-accent dark:text-dark-accent">{t(lang, 'На практике')}: </span>
                  <span className="text-ink dark:text-dark-text">{t(lang, current.practice)}</span>
                </div>
              </div>
            )}
          </>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            onClick={() => setShowSkipDialog(true)}
            className="text-xs px-2.5 py-1.5 rounded-lg border border-border-light dark:border-dark-border hover:border-accent/50 text-ink-secondary dark:text-dark-text-secondary transition-colors"
          >
            {t(lang, 'Пропустить')}
          </button>
          <div className="flex items-center gap-1.5">
            {step > 0 && (
              <button
                onClick={prev}
                className="px-3 py-1.5 rounded-lg border border-border-light dark:border-dark-border hover:border-accent/50 text-xs flex items-center gap-1 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>{t(lang, 'Назад')}</span>
              </button>
            )}
            <button
              onClick={next}
              className="px-3.5 py-1.5 rounded-lg bg-accent text-white font-medium hover:bg-accent/90 transition-colors text-xs flex items-center gap-1"
            >
              <span>{step < STEPS.length - 1 ? t(lang, 'Далее') : t(lang, 'Завершить')}</span>
              {step < STEPS.length - 1 && <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Skip dialog */}
      {showSkipDialog && (
        <div
          className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/45 backdrop-blur-sm"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="bg-paper dark:bg-dark-bg rounded-2xl shadow-2xl p-5 w-80 max-w-[90vw] border border-border-light dark:border-dark-border">
            <h3 className="text-base font-bold mb-3 text-center">{t(lang, 'Пропустить обучение?')}</h3>
            <div className="space-y-2">
              <button
                onClick={skipAll}
                className="w-full px-4 py-2 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 hover:bg-red-500/20 transition-colors text-sm font-medium"
              >
                {t(lang, 'Пропустить полностью')}
              </button>
              <button
                onClick={skipStep}
                className="w-full px-4 py-2 rounded-lg border border-border-light dark:border-dark-border hover:border-accent/50 transition-colors text-sm"
              >
                {t(lang, 'Пропустить этот этап')}
              </button>
              <button
                onClick={() => setShowSkipDialog(false)}
                className="w-full px-4 py-2 rounded-lg bg-accent text-white font-medium hover:bg-accent/90 transition-colors text-sm"
              >
                {t(lang, 'Отмена')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
