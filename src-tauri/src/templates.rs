// Модуль шаблонов и заготовок для различных жанров
use crate::model::*;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectTemplate {
    pub id: String,
    pub name: String,
    pub description: String,
    pub work_kind: WorkKind,
    pub structure: Vec<TemplateNode>,
    pub characters: Vec<Character>,
    pub places: Vec<Place>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TemplateNode {
    pub title: String,
    pub kind: NodeKind,
    pub doc_type: DocType,
    pub synopsis: String,
    pub children: Vec<TemplateNode>,
    #[serde(default)]
    pub word_target: u32,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub status: Status,
    #[serde(default)]
    pub label: Label,
}

fn d(title: &str, dt: DocType, syn: &str) -> TemplateNode {
    TemplateNode {
        title: title.into(),
        kind: NodeKind::Document,
        doc_type: dt,
        synopsis: syn.into(),
        children: vec![],
        word_target: 0,
        tags: vec![],
        status: Status::Idea,
        label: Label::None,
    }
}

fn dw(title: &str, dt: DocType, syn: &str, word_target: u32) -> TemplateNode {
    TemplateNode {
        word_target,
        ..d(title, dt, syn)
    }
}

fn f(title: &str, syn: &str, children: Vec<TemplateNode>) -> TemplateNode {
    TemplateNode {
        title: title.into(),
        kind: NodeKind::Folder,
        doc_type: DocType::Prose,
        synopsis: syn.into(),
        children,
        word_target: 0,
        tags: vec![],
        status: Status::Idea,
        label: Label::None,
    }
}

#[allow(clippy::too_many_arguments)]
fn ch(
    id: &str,
    name: &str,
    role: &str,
    goal: &str,
    need: &str,
    flaw: &str,
    fear: &str,
    arc: &str,
) -> Character {
    Character {
        id: id.into(),
        name: name.into(),
        role: role.into(),
        goal: goal.into(),
        need: need.into(),
        flaw: flaw.into(),
        fear: fear.into(),
        arc: arc.into(),
        ..Character::default()
    }
}

fn pl(id: &str, name: &str, atmosphere: &str, purpose: &str, description: &str) -> Place {
    Place {
        id: id.into(),
        name: name.into(),
        atmosphere: atmosphere.into(),
        purpose: purpose.into(),
        description: description.into(),
        notes: String::new(),
    }
}

#[allow(clippy::too_many_arguments)]
fn tpl(
    id: &str,
    name: &str,
    desc: &str,
    wk: WorkKind,
    structure: Vec<TemplateNode>,
    characters: Vec<Character>,
    places: Vec<Place>,
) -> ProjectTemplate {
    ProjectTemplate {
        id: id.into(),
        name: name.into(),
        description: desc.into(),
        work_kind: wk,
        structure,
        characters,
        places,
    }
}

pub fn get_novel_template() -> ProjectTemplate {
    tpl("template_novel_three_act", "Роман (трёхактная структура)", "Развёрнутый роман: 3 акта, 12 глав, 5 персонажей, 4 локации", WorkKind::Novel, vec![
        f("Акт I: Завязка", "Знакомство, мир, конфликт (25%)", vec![
            dw("Глава 1: Обычный мир", DocType::Prose, "Герой в привычной среде; деталь, которая раскрывает его характер и нехватку", 3000),
            dw("Глава 2: Тень нехватки", DocType::Prose, "Показываем, чего герою не хватает на самом деле, через конфликт с близким", 3000),
            dw("Глава 3: Инцидент", DocType::Prose, "Событие нарушает равновесие и запускает историю", 3500),
            dw("Глава 4: Принятие вызова", DocType::Prose, "Герой делает выбор, закрывает дверь назад", 3000),
        ]),
        f("Акт II: Развитие", "Испытания, рост, кризис (50%)", vec![
            dw("Глава 5: Новая территория", DocType::Prose, "Незнакомая среда, первые союзники и правила нового мира", 3500),
            dw("Глава 6: Испытания", DocType::Prose, "Первые препятствия, обучение, маленькие победы", 3500),
            dw("Глава 7: Мидпойнт", DocType::Prose, "Поворотный момент: ложная победа или поражение, всё меняется", 4000),
            dw("Глава 8: Осложнения", DocType::Prose, "Ставки повышаются, противник набирает силу", 3500),
            dw("Глава 9: Всё потеряно", DocType::Prose, "Самый тёмный час, герой теряет главное", 3500),
        ]),
        f("Акт III: Развязка", "Финал и новое равновесие (25%)", vec![
            dw("Глава 10: Подготовка", DocType::Prose, "Герой собирается с силами, принимает новую правду о себе", 3000),
            dw("Глава 11: Климакс", DocType::Prose, "Решающее противостояние, герой действует иначе, чем в начале", 4000),
            dw("Глава 12: Развязка", DocType::Prose, "Последствия, новое равновесие, герой изменился", 2500),
        ]),
    ], vec![
        ch("char_protagonist", "Протагонист", "Главный герой", "Достичь внешней цели", "Исцелить внутреннюю рану", "Доверять только себе", "Повторить ошибку прошлого", "От изоляции к связи"),
        ch("char_antagonist", "Антагонист", "Противник", "Удержать власть/статус", "Быть увиденным", "Контроль", "Бессилия", "Падение или искупление"),
        ch("char_ally", "Союзник", "Наставник/друг", "Помочь герою", "Искупить прошлое", "Прячет правду", "Потери", "Честность"),
        ch("char_love", "Любовный интерес", "Романтическая линия", "Быть вместе", "Доверие", "Страх уязвимости", "Одиночества", "Открыться"),
        ch("char_foil", "Двойник", "Зеркало героя", "Доказать свою правоту", "", "Цинизм", "", "Прозрение"),
    ], vec![
        pl("place_home", "Родной мир героя", "Знакомый, безопасный", "Точка отсчёта", "Город/дом, где всё начинается"),
        pl("place_new", "Новый мир", "Неизвестный, опасный", "Испытания и рост", "Место, куда ведёт приключение"),
        pl("place_lair", "Логово противника", "Гнетущее, холодное", "Кульминация", "Символ власти антагониста"),
        pl("place_return", "Место возвращения", "Тёплое, изменённое", "Финал", "То же место, но герой другой"),
    ])
}

pub fn get_screenplay_template() -> ProjectTemplate {
    tpl(
        "template_screenplay",
        "Киносценарий",
        "Полный метр: 4 акта, 15 сцен, 4 персонажа, 3 локации",
        WorkKind::Screenplay,
        vec![
            f(
                "Акт 1 (стр. 1-25)",
                "Экспозиция и завязка",
                vec![
                    dw(
                        "Сцена 1: Открывающий образ",
                        DocType::Screenplay,
                        "Визуальная метафора темы фильма",
                        1200,
                    ),
                    dw(
                        "Сцена 2-5: Экспозиция",
                        DocType::Screenplay,
                        "Знакомство с героем, миром и его нехваткой",
                        2500,
                    ),
                    dw(
                        "Сцена 6: Катализатор (стр. 10-12)",
                        DocType::Screenplay,
                        "Событие, которое запускает историю",
                        1500,
                    ),
                    dw(
                        "Сцена 7-10: Дебаты",
                        DocType::Screenplay,
                        "Герой колеблется, взвешивает выбор",
                        2000,
                    ),
                    dw(
                        "Сцена 11: Переход во 2 акт (стр. 25)",
                        DocType::Screenplay,
                        "Герой принимает решение и действует",
                        1200,
                    ),
                ],
            ),
            f(
                "Акт 2A (стр. 26-50)",
                "Развитие, веселье и игры",
                vec![
                    dw(
                        "Сцена 12-20: B-сюжет",
                        DocType::Screenplay,
                        "Побочная линия, тема отношений",
                        3000,
                    ),
                    dw(
                        "Сцена 21-25: Веселье и игры",
                        DocType::Screenplay,
                        "Обещание жанра, ради которого пришёл зритель",
                        3000,
                    ),
                    dw(
                        "Сцена 26: Мидпойнт (стр. 50)",
                        DocType::Screenplay,
                        "Ложная победа или поражение, всё меняется",
                        1500,
                    ),
                ],
            ),
            f(
                "Акт 2B (стр. 51-75)",
                "Враги наступают",
                vec![
                    dw(
                        "Сцена 27-32: Плохие парни наступают",
                        DocType::Screenplay,
                        "Противник набирает силу, союзники под ударом",
                        3000,
                    ),
                    dw(
                        "Сцена 33: Всё потеряно (стр. 75)",
                        DocType::Screenplay,
                        "Самый тёмный момент, герой на дне",
                        1500,
                    ),
                ],
            ),
            f(
                "Акт 3 (стр. 76-100)",
                "Финал",
                vec![
                    dw(
                        "Сцена 34-36: Тьма перед рассветом",
                        DocType::Screenplay,
                        "Герой находит решение или новый взгляд",
                        2000,
                    ),
                    dw(
                        "Сцена 37: Переход в акт 3 (стр. 85)",
                        DocType::Screenplay,
                        "Герой идёт на финальное противостояние",
                        1200,
                    ),
                    dw(
                        "Сцена 38-42: Финал",
                        DocType::Screenplay,
                        "A и B сюжет разрешаются, тема выражена",
                        2500,
                    ),
                    dw(
                        "Сцена 43: Финальный образ",
                        DocType::Screenplay,
                        "Визуально показываем, как герой изменился",
                        800,
                    ),
                ],
            ),
        ],
        vec![
            ch(
                "char_hero",
                "Герой",
                "Протагонист",
                "Получить желаемое",
                "Осознать потребность",
                "Самоуверенность",
                "Провала",
                "Трансформация",
            ),
            ch(
                "char_villain",
                "Злодей",
                "Антагонист",
                "Сорвать планы героя",
                "Власть",
                "Жестокость",
                "Слабости",
                "Разоблачение",
            ),
            ch(
                "char_ally",
                "Напарник",
                "Союзник",
                "Поддержать героя",
                "Искупление",
                "Безрассудство",
                "Потери",
                "Зрелость",
            ),
            ch(
                "char_love",
                "Любовный интерес",
                "Романтическая линия",
                "Быть вместе",
                "Доверие",
                "Замкнутость",
                "Одиночества",
                "Близость",
            ),
        ],
        vec![
            pl(
                "place_world",
                "Основной мир",
                "Задаёт тон",
                "Место действия",
                "",
            ),
            pl("place_lair", "Логово злодея", "Опасное", "Кульминация", ""),
            pl("place_home", "Дом героя", "Личное", "Финал", ""),
        ],
    )
}

pub fn get_short_story_template() -> ProjectTemplate {
    tpl(
        "template_short_story",
        "Короткий рассказ",
        "5 частей, 3 персонажа, 2 локации",
        WorkKind::ShortStory,
        vec![
            dw(
                "Экспозиция",
                DocType::Prose,
                "Место, время, герой; одна выразительная деталь атмосферы",
                500,
            ),
            dw(
                "Завязка",
                DocType::Prose,
                "Инцидент, нарушающий равновесие",
                700,
            ),
            dw(
                "Развитие",
                DocType::Prose,
                "Усложнение, нарастание напряжения",
                900,
            ),
            dw(
                "Кульминация",
                DocType::Prose,
                "Пик напряжения, поворотный момент",
                700,
            ),
            dw(
                "Развязка",
                DocType::Prose,
                "Разрешение конфликта, новое понимание",
                500,
            ),
        ],
        vec![
            ch(
                "char_focus",
                "Центральный персонаж",
                "Фокус рассказа",
                "Одно ясное желание",
                "Принять реальность",
                "Упрямство",
                "Перемен",
                "Тихий сдвиг",
            ),
            ch(
                "char_other",
                "Второй персонаж",
                "Конфликт/зеркало",
                "Своя правота",
                "",
                "Недоверие",
                "",
                "",
            ),
            ch(
                "char_minor",
                "Прохожий/голос",
                "Контекст",
                "",
                "",
                "",
                "",
                "",
            ),
        ],
        vec![
            pl(
                "place_setting",
                "Место действия",
                "Одна выразительная деталь",
                "Фон истории",
                "",
            ),
            pl(
                "place_turn",
                "Место поворота",
                "Контрастное",
                "Кульминация",
                "",
            ),
        ],
    )
}

pub fn get_novella_template() -> ProjectTemplate {
    tpl(
        "template_novella",
        "Повесть",
        "Камерная история: 3 части, 8 глав, 3 персонажа, 2 локации",
        WorkKind::Novella,
        vec![
            f(
                "Часть 1: Завязка",
                "Знакомство и первый поворот",
                vec![
                    dw(
                        "Глава 1: Герой",
                        DocType::Prose,
                        "Герой, его желание и нехватка",
                        4000,
                    ),
                    dw(
                        "Глава 2: Событие",
                        DocType::Prose,
                        "Нарушение равновесия",
                        4000,
                    ),
                    dw(
                        "Глава 3: Решение",
                        DocType::Prose,
                        "Герой берёт обязательство",
                        3500,
                    ),
                ],
            ),
            f(
                "Часть 2: Развитие",
                "Основное действие и рост",
                vec![
                    dw(
                        "Глава 4: Путь",
                        DocType::Prose,
                        "Путь к цели, союзники",
                        4500,
                    ),
                    dw(
                        "Глава 5: Испытание",
                        DocType::Prose,
                        "Первая серьёзная проверка",
                        4000,
                    ),
                    dw("Глава 6: Кризис", DocType::Prose, "Точка невозврата", 4000),
                ],
            ),
            f(
                "Часть 3: Финал",
                "Разрешение",
                vec![
                    dw(
                        "Глава 7: Кульминация",
                        DocType::Prose,
                        "Решающий выбор",
                        4000,
                    ),
                    dw(
                        "Глава 8: Итог",
                        DocType::Prose,
                        "Новое состояние героя",
                        3000,
                    ),
                ],
            ),
        ],
        vec![
            ch(
                "nv_hero",
                "Герой повести",
                "Протагонист",
                "Тихая, но важная цель",
                "Принять себя",
                "Избегает ответственности",
                "Одиночества",
                "От бегства к принятию",
            ),
            ch(
                "nv_rival",
                "Соперник",
                "Антагонист",
                "Доказать превосходство",
                "Признание",
                "Гордость",
                "Малости",
                "Смирение",
            ),
            ch(
                "nv_ally",
                "Друг",
                "Союзник",
                "Поддержать",
                "",
                "Молчаливость",
                "",
                "",
            ),
        ],
        vec![
            pl(
                "nv_town",
                "Малый город",
                "Тесный, знакомый",
                "Место, где все всё знают",
                "",
            ),
            pl(
                "nv_road",
                "Дорога",
                "Открытая, незнакомая",
                "Путь героя",
                "",
            ),
        ],
    )
}

pub fn get_miniature_template() -> ProjectTemplate {
    tpl(
        "template_miniature",
        "Миниатюра",
        "Зарисовка на одном дыхании",
        WorkKind::Miniature,
        vec![
            dw(
                "Наблюдение",
                DocType::Prose,
                "Один точный образ, деталь, момент",
                150,
            ),
            dw("Поворот", DocType::Prose, "Неожиданное переосмысление", 150),
            dw(
                "Акцент",
                DocType::Prose,
                "Финальная нота с послевкусием",
                100,
            ),
        ],
        vec![ch(
            "mn_hero",
            "Наблюдатель",
            "Фокус",
            "Заметить то, что другие пропускают",
            "",
            "",
            "",
            "Тихий инсайт",
        )],
        vec![pl(
            "mn_place",
            "Место наблюдения",
            "Созерцательное",
            "Сцена миниатюры",
            "",
        )],
    )
}

pub fn get_drabble_template() -> ProjectTemplate {
    tpl(
        "template_drabble",
        "Драббл (100 слов)",
        "История строго в 100 слов",
        WorkKind::Drabble,
        vec![dw(
            "Драббл",
            DocType::Prose,
            "Полная история в 100 словах: завязка, поворот, финал",
            100,
        )],
        vec![ch(
            "dr_hero",
            "Герой",
            "Фокус",
            "Одно желание",
            "",
            "",
            "",
            "Микро-перемена",
        )],
        vec![pl("dr_place", "Место", "Ёмкое", "Одна деталь", "")],
    )
}

pub fn get_flash_template() -> ProjectTemplate {
    tpl(
        "template_flash",
        "Флеш-фикшн",
        "Очень короткая проза (до 1000 слов)",
        WorkKind::Flash,
        vec![
            dw(
                "Крючок",
                DocType::Prose,
                "Первая фраза, которая цепляет",
                150,
            ),
            dw("Эскалация", DocType::Prose, "Быстрое нагнетание", 400),
            dw(
                "Финальный удар",
                DocType::Prose,
                "Неожиданная развязка",
                200,
            ),
        ],
        vec![ch(
            "fl_hero",
            "Герой",
            "Фокус",
            "Мгновенное желание",
            "",
            "",
            "",
            "Вспышка понимания",
        )],
        vec![pl(
            "fl_place",
            "Место",
            "Концентрированное",
            "Один образ",
            "",
        )],
    )
}

pub fn get_essay_template() -> ProjectTemplate {
    tpl(
        "template_essay",
        "Эссе",
        "Свободная форма с личной позицией",
        WorkKind::Essay,
        vec![
            dw(
                "Тезис",
                DocType::Essay,
                "Главная мысль и её постановка",
                400,
            ),
            dw("Аргументы", DocType::Essay, "Примеры, факты и доводы", 800),
            dw(
                "Контраргументы",
                DocType::Essay,
                "Возражения и ответ на них",
                500,
            ),
            dw("Вывод", DocType::Essay, "Итог и новый взгляд", 300),
        ],
        vec![],
        vec![],
    )
}

pub fn get_poem_template() -> ProjectTemplate {
    tpl(
        "template_poem",
        "Стихотворение",
        "Поэтическая форма с вниманием к ритму и образу",
        WorkKind::Poem,
        vec![
            dw(
                "Черновик",
                DocType::Poem,
                "Первая версия: ритм, образы, интонация",
                200,
            ),
            dw(
                "Редактура",
                DocType::Poem,
                "Отшлифованная версия, вычитка вслух",
                200,
            ),
        ],
        vec![],
        vec![],
    )
}

pub fn get_prose_poem_template() -> ProjectTemplate {
    tpl(
        "template_prose_poem",
        "Верлибр",
        "Поэзия в прозе",
        WorkKind::ProsePoem,
        vec![dw(
            "Верлибр",
            DocType::ProsePoem,
            "Образный фрагмент на границе прозы и поэзии",
            300,
        )],
        vec![],
        vec![],
    )
}

pub fn get_graphic_novel_template() -> ProjectTemplate {
    tpl(
        "template_graphic_novel",
        "Графический роман",
        "История кадрами: 2 акта, 4 главы, 3 персонажа, 2 локации",
        WorkKind::GraphicNovel,
        vec![
            f(
                "Акт I",
                "Завязка",
                vec![
                    dw(
                        "Глава 1: Кадры",
                        DocType::Comic,
                        "Раскадровка, планы, реплики",
                        1500,
                    ),
                    dw(
                        "Глава 2: Кадры",
                        DocType::Comic,
                        "Развитие и первый поворот",
                        1500,
                    ),
                ],
            ),
            f(
                "Акт II",
                "Кульминация",
                vec![
                    dw(
                        "Глава 3: Кадры",
                        DocType::Comic,
                        "Кризис и тёмный час",
                        1500,
                    ),
                    dw(
                        "Глава 4: Кадры",
                        DocType::Comic,
                        "Финал и визуальная метафора",
                        1500,
                    ),
                ],
            ),
        ],
        vec![
            ch(
                "gn_hero",
                "Герой",
                "Протагонист",
                "Достичь цели",
                "Понять себя",
                "Замкнутость",
                "Одиночества",
                "Рост",
            ),
            ch(
                "gn_foe",
                "Противник",
                "Антагонист",
                "Помешать",
                "",
                "Жестокость",
                "",
                "",
            ),
            ch("gn_ally", "Союзник", "Друг", "Поддержать", "", "", "", ""),
        ],
        vec![
            pl("gn_world", "Мир", "Визуально насыщенный", "Сеттинг", ""),
            pl("gn_lair", "Логово", "Мрачное", "Кульминация", ""),
        ],
    )
}

pub fn get_comic_template() -> ProjectTemplate {
    tpl(
        "template_comic",
        "Комикс",
        "Короткий комикс с кадрами и панчами",
        WorkKind::Comic,
        vec![
            dw("Страница 1", DocType::Comic, "Знакомство и завязка", 800),
            dw("Страница 2", DocType::Comic, "Конфликт и эскалация", 800),
            dw("Страница 3", DocType::Comic, "Развязка и панчлайн", 800),
        ],
        vec![ch(
            "cm_hero",
            "Герой",
            "Фокус",
            "Желание",
            "",
            "",
            "",
            "Мини-дуга",
        )],
        vec![pl("cm_place", "Место", "Яркое", "Сцена", "")],
    )
}

pub fn get_stage_play_template() -> ProjectTemplate {
    tpl(
        "template_stage_play",
        "Пьеса",
        "Драматургия для сцены: 3 действия, 5 явлений, 3 персонажа",
        WorkKind::StagePlay,
        vec![
            f(
                "Действие 1",
                "Экспозиция",
                vec![
                    dw(
                        "Явление 1",
                        DocType::Stage,
                        "Действующие лица и конфликт",
                        1200,
                    ),
                    dw("Явление 2", DocType::Stage, "Завязка", 1200),
                ],
            ),
            f(
                "Действие 2",
                "Развитие",
                vec![
                    dw("Явление 3", DocType::Stage, "Осложнение", 1500),
                    dw("Явление 4", DocType::Stage, "Кульминация", 1500),
                ],
            ),
            f(
                "Действие 3",
                "Развязка",
                vec![dw("Явление 5", DocType::Stage, "Финал и мораль", 1200)],
            ),
        ],
        vec![
            ch(
                "sp_hero",
                "Герой",
                "Протагонист",
                "Цель",
                "Потребность",
                "Недостаток",
                "Страх",
                "Перемена",
            ),
            ch(
                "sp_foe",
                "Противник",
                "Антагонист",
                "Помешать",
                "",
                "",
                "",
                "",
            ),
            ch(
                "sp_voice",
                "Голос/свидетель",
                "Контекст",
                "",
                "",
                "",
                "",
                "",
            ),
        ],
        vec![pl(
            "sp_room",
            "Комната",
            "Замкнутое",
            "Единственная декорация",
            "",
        )],
    )
}

pub fn get_series_template() -> ProjectTemplate {
    tpl(
        "template_series",
        "Сериал",
        "Арка сезона: пилот, 8 серий, финал, 3 персонажа",
        WorkKind::Series,
        vec![f(
            "Сезон 1",
            "Арка сезона",
            vec![
                dw(
                    "Серия 1: Пилот",
                    DocType::Screenplay,
                    "Знакомство и крючок",
                    1500,
                ),
                dw(
                    "Серия 2-8",
                    DocType::Screenplay,
                    "Развитие арки, побочные линии",
                    8000,
                ),
                dw(
                    "Серия 9: Финал сезона",
                    DocType::Screenplay,
                    "Клиффхэнгер",
                    1500,
                ),
            ],
        )],
        vec![
            ch(
                "sr_lead",
                "Лидер",
                "Протагонист",
                "Цель сезона",
                "Рост",
                "Импульсивность",
                "Провала",
                "Арка сезона",
            ),
            ch(
                "sr_foil",
                "Напарник",
                "Друг/соперник",
                "Поддержать/омрачить",
                "",
                "",
                "",
                "",
            ),
            ch(
                "sr_foe",
                "Антагонист",
                "Противник",
                "Помешать",
                "",
                "",
                "",
                "",
            ),
        ],
        vec![pl("sr_city", "Город", "Живой", "Основной сеттинг", "")],
    )
}

pub fn get_game_script_template() -> ProjectTemplate {
    tpl(
        "template_game_script",
        "Сценарий игры",
        "Ветвящийся нарратив с выборами",
        WorkKind::GameScript,
        vec![
            dw("Ветка A", DocType::Game, "Основной путь", 2000),
            dw("Ветка B", DocType::Game, "Альтернативный выбор", 2000),
            dw("Концовки", DocType::Game, "Несколько финалов", 1500),
        ],
        vec![ch(
            "gs_hero",
            "Игрок",
            "Протагонист",
            "Пройти игру",
            "",
            "",
            "",
            "Выбор игрока",
        )],
        vec![pl("gs_world", "Мир", "Игровой", "Сеттинг", "")],
    )
}

pub fn get_visual_novel_template() -> ProjectTemplate {
    tpl(
        "template_visual_novel",
        "Визуальная новелла",
        "Диалоги и выбор игрока",
        WorkKind::VisualNovel,
        vec![
            dw("Пролог", DocType::Game, "Завязка и первый выбор", 1500),
            dw("Общие сцены", DocType::Game, "Основные диалоги", 3000),
            dw("Романы/ветки", DocType::Game, "Развилки отношений", 2500),
            dw("Финалы", DocType::Game, "Концовки", 1500),
        ],
        vec![
            ch(
                "vn_hero",
                "Протагонист",
                "Игрок",
                "Завоевать сердце/цель",
                "",
                "",
                "",
                "Отношения",
            ),
            ch(
                "vn_love",
                "Объект интереса",
                "Романтическая линия",
                "Сблизиться",
                "",
                "",
                "",
                "",
            ),
        ],
        vec![pl("vn_school", "Школа/город", "Тёплый", "Сеттинг", "")],
    )
}

pub fn get_nonfiction_template() -> ProjectTemplate {
    tpl(
        "template_nonfiction",
        "Нон-фикшн",
        "Содержательная книга о реальном",
        WorkKind::Nonfiction,
        vec![
            dw(
                "Введение",
                DocType::Prose,
                "Постановка проблемы и обещание пользы",
                2000,
            ),
            dw("Глава 1", DocType::Prose, "Первая идея с примерами", 4000),
            dw("Глава 2", DocType::Prose, "Вторая идея с примерами", 4000),
            dw(
                "Заключение",
                DocType::Prose,
                "Выводы и призыв к действию",
                2000,
            ),
        ],
        vec![],
        vec![],
    )
}

pub fn get_biography_template() -> ProjectTemplate {
    tpl(
        "template_biography",
        "Биография",
        "Жизненный путь реального человека",
        WorkKind::Biography,
        vec![
            dw("Ранние годы", DocType::Prose, "Происхождение и среда", 3000),
            dw("Становление", DocType::Prose, "Ключевые события", 4000),
            dw("Расцвет", DocType::Prose, "Главные достижения", 4000),
            dw("Наследие", DocType::Prose, "Влияние и память", 3000),
        ],
        vec![ch(
            "bio_subject",
            "Персона",
            "Объект биографии",
            "Оставить след",
            "",
            "",
            "",
            "Путь",
        )],
        vec![pl(
            "bio_place",
            "Эпоха/место",
            "Историческое",
            "Контекст",
            "",
        )],
    )
}

pub fn get_memoir_template() -> ProjectTemplate {
    tpl(
        "template_memoir",
        "Мемуары",
        "Личная история от первого лица",
        WorkKind::Memoir,
        vec![
            dw("Детство", DocType::Prose, "Первые впечатления", 3000),
            dw("Перелом", DocType::Prose, "Событие, изменившее жизнь", 3500),
            dw("Взросление", DocType::Prose, "Путь и уроки", 3500),
            dw("Сегодня", DocType::Prose, "Рефлексия", 2500),
        ],
        vec![ch(
            "mm_self",
            "Автор",
            "Рассказчик",
            "Понять себя",
            "",
            "",
            "",
            "Принятие",
        )],
        vec![pl("mm_home", "Дом", "Личный", "Место памяти", "")],
    )
}

pub fn get_travel_template() -> ProjectTemplate {
    tpl(
        "template_travel",
        "Тревел-книга",
        "Путевые заметки и маршрут",
        WorkKind::Travel,
        vec![
            dw("Подготовка", DocType::Prose, "Маршрут и ожидания", 2000),
            dw("Дорога", DocType::Prose, "Впечатления пути", 3000),
            dw("Место", DocType::Prose, "Культура и люди", 3500),
            dw("Итоги", DocType::Prose, "Что изменилось", 2000),
        ],
        vec![ch(
            "tv_self",
            "Путешественник",
            "Рассказчик",
            "Увидеть мир",
            "",
            "",
            "",
            "Новый взгляд",
        )],
        vec![pl("tv_place", "Место", "Новое", "Сеттинг", "")],
    )
}

pub fn get_podcast_template() -> ProjectTemplate {
    tpl(
        "template_podcast",
        "Подкаст",
        "Сценарий аудивыпуска",
        WorkKind::Podcast,
        vec![
            dw("Интро", DocType::Podcast, "Приветствие и тема", 400),
            dw("Основная часть", DocType::Podcast, "Ключевые тезисы", 1500),
            dw("Аутро", DocType::Podcast, "Итоги и призыв", 400),
        ],
        vec![],
        vec![],
    )
}

pub fn get_longread_template() -> ProjectTemplate {
    tpl(
        "template_longread",
        "Лонгрид",
        "Длинная статья с погружением",
        WorkKind::Longread,
        vec![
            dw("Заголовок и лид", DocType::Prose, "Крючок и обещание", 500),
            dw("Контекст", DocType::Prose, "Погружение в тему", 1500),
            dw("Основная часть", DocType::Prose, "История и факты", 3000),
            dw("Финал", DocType::Prose, "Вывод и эмоция", 800),
        ],
        vec![],
        vec![],
    )
}

pub fn get_newsletter_template() -> ProjectTemplate {
    tpl(
        "template_newsletter",
        "Рассылка",
        "Письмо для подписчиков",
        WorkKind::Newsletter,
        vec![
            dw("Тема выпуска", DocType::Letter, "Главная новость", 300),
            dw("Основное", DocType::Letter, "Полезное содержимое", 800),
            dw("Ссылки", DocType::Letter, "Рекомендации", 300),
        ],
        vec![],
        vec![],
    )
}

pub fn get_hero_journey_template() -> ProjectTemplate {
    tpl(
        "template_hero_journey",
        "Путь героя",
        "Мифологическая структура: 3 акта, 9 этапов, 4 персонажа",
        WorkKind::Novel,
        vec![
            f(
                "Отправление",
                "Призыв",
                vec![
                    dw(
                        "Обычный мир",
                        DocType::Prose,
                        "Исходное состояние героя",
                        3000,
                    ),
                    dw(
                        "Призыв к приключению",
                        DocType::Prose,
                        "Событие-триггер",
                        3000,
                    ),
                    dw(
                        "Отказ и встреча с наставником",
                        DocType::Prose,
                        "Сомнения и помощь",
                        3000,
                    ),
                ],
            ),
            f(
                "Инициация",
                "Испытания",
                vec![
                    dw("Порог", DocType::Prose, "Вход в новый мир", 3000),
                    dw(
                        "Испытания и союзники",
                        DocType::Prose,
                        "Проверки и обучение",
                        3500,
                    ),
                    dw(
                        "Пещера",
                        DocType::Prose,
                        "Тёмный час, встреча с тенью",
                        3500,
                    ),
                ],
            ),
            f(
                "Возвращение",
                "Трансформация",
                vec![
                    dw(
                        "Награда",
                        DocType::Prose,
                        "Обретение истинной ценности",
                        3000,
                    ),
                    dw(
                        "Возвращение",
                        DocType::Prose,
                        "Новый герой возвращается домой",
                        3000,
                    ),
                ],
            ),
        ],
        vec![
            ch(
                "hj_hero",
                "Герой",
                "Протагонист",
                "Ответить на зов",
                "Обрести целостность",
                "Неуверенность",
                "Неизвестности",
                "От обычного к исключительному",
            ),
            ch(
                "hj_mentor",
                "Наставник",
                "Мудрый помощник",
                "Передать знание",
                "",
                "",
                "",
                "",
            ),
            ch(
                "hj_shadow",
                "Тень",
                "Внутренний враг",
                "Соблазнить/сломать",
                "",
                "",
                "",
                "",
            ),
            ch("hj_ally", "Союзник", "Друг", "Поддержать", "", "", "", ""),
        ],
        vec![
            pl("hj_home", "Обычный мир", "Стабильный", "Точка отсчёта", ""),
            pl(
                "hj_special",
                "Особый мир",
                "Чудесный и опасный",
                "Испытания",
                "",
            ),
            pl("hj_cave", "Пещера", "Тёмная", "Тень", ""),
        ],
    )
}

pub fn get_seven_point_template() -> ProjectTemplate {
    tpl(
        "template_seven_point",
        "Семь точек",
        "Структура из семи ключевых сцен, 3 персонажа",
        WorkKind::Novel,
        vec![
            dw(
                "1. Крючок",
                DocType::Prose,
                "Начало в невыгодном положении",
                2000,
            ),
            dw("2. Первый поворот", DocType::Prose, "Всё меняется", 2500),
            dw("3. Полу-точка", DocType::Prose, "Ложная надежда", 2500),
            dw("4. Второй поворот", DocType::Prose, "Герой на дне", 2500),
            dw("5. Кризис", DocType::Prose, "Последний шанс", 2000),
            dw("6. Кульминация", DocType::Prose, "Развязка", 3000),
            dw("7. Финал", DocType::Prose, "Новое равновесие", 1500),
        ],
        vec![
            ch(
                "sp_hero",
                "Герой",
                "Протагонист",
                "Цель",
                "Рост",
                "",
                "",
                "Дуга",
            ),
            ch(
                "sp_foe",
                "Противник",
                "Антагонист",
                "Помешать",
                "",
                "",
                "",
                "",
            ),
            ch("sp_ally", "Союзник", "Друг", "Поддержать", "", "", "", ""),
        ],
        vec![pl("sp_world", "Мир", "Стабильный → хаос", "Сеттинг", "")],
    )
}

pub fn get_save_the_cat_template() -> ProjectTemplate {
    tpl(
        "template_save_the_cat",
        "Спасите кота",
        "15 битов по Блейку Снайдеру, 3 персонажа",
        WorkKind::Screenplay,
        vec![
            f(
                "Акт I",
                "Экспозиция",
                vec![
                    dw("Открывающий образ", DocType::Screenplay, "Тон и тема", 800),
                    dw(
                        "Тема и завязка",
                        DocType::Screenplay,
                        "Что поставлено на карту",
                        1200,
                    ),
                    dw("Катализатор", DocType::Screenplay, "Событие-перелом", 1000),
                ],
            ),
            f(
                "Акт II",
                "Развитие",
                vec![
                    dw("Дебаты и выбор", DocType::Screenplay, "Решение героя", 1200),
                    dw(
                        "B-сюжет и мидпойнт",
                        DocType::Screenplay,
                        "Ложная победа/поражение",
                        1500,
                    ),
                    dw("Всё потеряно", DocType::Screenplay, "Тёмный час", 1000),
                ],
            ),
            f(
                "Акт III",
                "Финал",
                vec![
                    dw(
                        "Тьма перед рассветом",
                        DocType::Screenplay,
                        "Идея решения",
                        1000,
                    ),
                    dw("Финал", DocType::Screenplay, "Исполнение темы", 1500),
                ],
            ),
        ],
        vec![
            ch(
                "stc_hero",
                "Герой",
                "Протагонист",
                "Желаемое",
                "Потребность",
                "Недостаток",
                "Страх",
                "Трансформация",
            ),
            ch(
                "stc_foe",
                "Противник",
                "Антагонист",
                "Помешать",
                "",
                "",
                "",
                "",
            ),
            ch("stc_ally", "Союзник", "Друг", "Поддержать", "", "", "", ""),
        ],
        vec![pl("stc_world", "Мир", "Задаёт тон", "Сеттинг", "")],
    )
}

pub fn get_freytag_template() -> ProjectTemplate {
    tpl(
        "template_freytag",
        "Пирамида Фрейтага",
        "Пять частей драмы",
        WorkKind::Novel,
        vec![
            dw("Экспозиция", DocType::Prose, "Знакомство", 2000),
            dw("Восхождение", DocType::Prose, "Нарастание действия", 3000),
            dw("Кульминация", DocType::Prose, "Пик", 3000),
            dw("Падение", DocType::Prose, "Спад", 2500),
            dw("Катастрофа/развязка", DocType::Prose, "Итог", 2000),
        ],
        vec![ch(
            "fr_hero",
            "Герой",
            "Протагонист",
            "Цель",
            "",
            "",
            "",
            "Падение/рост",
        )],
        vec![pl("fr_world", "Мир", "Драматический", "Сеттинг", "")],
    )
}

pub fn get_mystery_template() -> ProjectTemplate {
    tpl(
        "template_mystery",
        "Детектив",
        "Загадка и расследование, 3 персонажа",
        WorkKind::Novel,
        vec![
            dw("Преступление", DocType::Prose, "Начало загадки", 2500),
            dw("Следствие", DocType::Prose, "Улики и подозреваемые", 3500),
            dw("Ложный след", DocType::Prose, "Обманка", 3000),
            dw("Разоблачение", DocType::Prose, "Кто и почему", 3000),
        ],
        vec![
            ch(
                "my_detective",
                "Детектив",
                "Следователь",
                "Раскрыть",
                "Истина",
                "Одержимость",
                "Провала",
                "Прозрение",
            ),
            ch(
                "my_culprit",
                "Преступник",
                "Антагонист",
                "Скрыть",
                "",
                "",
                "",
                "",
            ),
            ch(
                "my_witness",
                "Свидетель",
                "Источник",
                "Не молчать",
                "",
                "Страх",
                "",
                "",
            ),
        ],
        vec![pl(
            "my_scene",
            "Место преступления",
            "Тревожное",
            "Загадка",
            "",
        )],
    )
}

pub fn get_thriller_template() -> ProjectTemplate {
    tpl(
        "template_thriller",
        "Триллер",
        "Напряжение и высокие ставки",
        WorkKind::Novel,
        vec![
            dw("Угроза", DocType::Prose, "Появление опасности", 2500),
            dw("Погоня", DocType::Prose, "Давление растёт", 3000),
            dw("Ловушка", DocType::Prose, "Кажется, выхода нет", 3000),
            dw("Развязка", DocType::Prose, "Схватка и итог", 2500),
        ],
        vec![
            ch(
                "th_hero",
                "Герой",
                "Протагонист",
                "Выжить/спасти",
                "",
                "Страх",
                "",
                "Решимость",
            ),
            ch("th_foe", "Угроза", "Антагонист", "Настичь", "", "", "", ""),
            ch(
                "th_ally",
                "Союзник",
                "Помощник",
                "Поддержать",
                "",
                "",
                "",
                "",
            ),
        ],
        vec![pl("th_city", "Город", "Опасный", "Сеттинг", "")],
    )
}

pub fn get_romance_template() -> ProjectTemplate {
    tpl(
        "template_romance",
        "Романтическая история",
        "Отношения и чувства, 3 персонажа",
        WorkKind::Novel,
        vec![
            dw("Встреча", DocType::Prose, "Первое притяжение", 2500),
            dw("Сближение", DocType::Prose, "Рост чувств", 3000),
            dw("Конфликт", DocType::Prose, "Препятствие любви", 3000),
            dw("Примирение", DocType::Prose, "Счастливый финал", 2500),
        ],
        vec![
            ch(
                "ro_a",
                "Герой/Героиня",
                "Влюблённый",
                "Быть вместе",
                "Доверие",
                "Страх уязвимости",
                "Одиночества",
                "Открыться",
            ),
            ch(
                "ro_b",
                "Второй",
                "Влюблённый",
                "Быть вместе",
                "",
                "",
                "",
                "",
            ),
            ch(
                "ro_rival",
                "Соперник",
                "Препятствие",
                "Разлучить",
                "",
                "",
                "",
                "",
            ),
        ],
        vec![pl("ro_city", "Город", "Романтичный", "Сеттинг", "")],
    )
}

pub fn get_fantasy_template() -> ProjectTemplate {
    tpl(
        "template_fantasy",
        "Фэнтези",
        "Мир магии и квеста: 5 этапов, 4 персонажа, 3 локации",
        WorkKind::Novel,
        vec![
            dw("Обычный мир", DocType::Prose, "Герой до приключения", 3000),
            dw("Зов", DocType::Prose, "Начало пути", 3000),
            dw("Квест", DocType::Prose, "Поиск и испытания", 4000),
            dw("Тёмный лорд", DocType::Prose, "Главное зло", 3500),
            dw("Финал", DocType::Prose, "Победа и цена", 3000),
        ],
        vec![
            ch(
                "fa_hero",
                "Избранный",
                "Протагонист",
                "Спасти мир",
                "Поверить в себя",
                "Сомнение",
                "Тьмы",
                "Возвышение",
            ),
            ch("fa_mentor", "Маг", "Наставник", "Направить", "", "", "", ""),
            ch(
                "fa_lord",
                "Тёмный лорд",
                "Антагонист",
                "Захватить",
                "",
                "",
                "",
                "",
            ),
            ch("fa_ally", "Союзник", "Друг", "Поддержать", "", "", "", ""),
        ],
        vec![
            pl("fa_village", "Деревня", "Идиллическая", "Дом", ""),
            pl("fa_quest", "Земли квеста", "Волшебные", "Испытания", ""),
            pl("fa_lair", "Цитадель", "Мрачная", "Кульминация", ""),
        ],
    )
}

pub fn get_scifi_template() -> ProjectTemplate {
    tpl(
        "template_scifi",
        "Научная фантастика",
        "Идея и её последствия, 3 персонажа",
        WorkKind::Novel,
        vec![
            dw("Мир", DocType::Prose, "Технология или открытие", 3000),
            dw("Проблема", DocType::Prose, "Побочный эффект", 3000),
            dw("Исследование", DocType::Prose, "Герой ищет ответ", 3500),
            dw("Выбор", DocType::Prose, "Цена прогресса", 3000),
        ],
        vec![
            ch(
                "sc_hero",
                "Учёный/герой",
                "Протагонист",
                "Решить проблему",
                "Понять цену",
                "Любопытство",
                "Неизвестного",
                "Ответственность",
            ),
            ch(
                "sc_ai",
                "ИИ/сущность",
                "Антагонист/союзник",
                "Своя цель",
                "",
                "",
                "",
                "",
            ),
            ch(
                "sc_ally",
                "Коллега",
                "Союзник",
                "Поддержать",
                "",
                "",
                "",
                "",
            ),
        ],
        vec![pl(
            "sc_world",
            "Мир будущего",
            "Технологичный",
            "Сеттинг",
            "",
        )],
    )
}

pub fn get_horror_template() -> ProjectTemplate {
    tpl(
        "template_horror",
        "Хоррор",
        "Страх и нарастание, 3 персонажа",
        WorkKind::Novel,
        vec![
            dw("Странность", DocType::Prose, "Первый тревожный знак", 2500),
            dw("Эскалация", DocType::Prose, "Ужас нарастает", 3000),
            dw("Безысходность", DocType::Prose, "Точка отчаяния", 3000),
            dw("Финал", DocType::Prose, "Расплата или спасение", 2500),
        ],
        vec![
            ch(
                "ho_hero",
                "Жертва",
                "Протагонист",
                "Выжить",
                "Спасти близких",
                "Отрицание",
                "Смерти",
                "Лицом к лицу",
            ),
            ch("ho_evil", "Зло", "Антагонист", "Уничтожить", "", "", "", ""),
            ch("ho_ally", "Друг", "Союзник", "Помочь", "", "", "", ""),
        ],
        vec![pl("ho_house", "Дом", "Зловещий", "Ловушка", "")],
    )
}

pub fn get_childrens_template() -> ProjectTemplate {
    tpl(
        "template_childrens",
        "Детская книга",
        "Простая история с добрым уроком",
        WorkKind::Novel,
        vec![
            dw("Знакомство", DocType::Prose, "Герой и мир", 500),
            dw("Приключение", DocType::Prose, "Маленькое путешествие", 800),
            dw("Урок", DocType::Prose, "Добрый вывод", 400),
        ],
        vec![ch(
            "ch_hero",
            "Малыш",
            "Ребёнок",
            "Достичь",
            "Научиться",
            "Каприз",
            "Темноты",
            "Повзрослеть",
        )],
        vec![pl("ch_world", "Мир", "Яркий", "Сеттинг", "")],
    )
}

pub fn get_young_adult_template() -> ProjectTemplate {
    tpl(
        "template_young_adult",
        "Молодой взрослый",
        "Подростковый рост и самопоиск",
        WorkKind::Novel,
        vec![
            dw("Школа/мир", DocType::Prose, "Повседневность героя", 2500),
            dw(
                "Влюблённость/дружба",
                DocType::Prose,
                "Эмоции и связи",
                3000,
            ),
            dw("Кризис", DocType::Prose, "Испытание взросления", 3000),
            dw(
                "Самоутверждение",
                DocType::Prose,
                "Новая идентичность",
                2500,
            ),
        ],
        vec![
            ch(
                "ya_hero",
                "Подросток",
                "Протагонист",
                "Найти себя",
                "Принятие",
                "Неуверенность",
                "Одиночества",
                "Взросление",
            ),
            ch("ya_friend", "Друг", "Союзник", "Поддержать", "", "", "", ""),
            ch(
                "ya_rival",
                "Соперник",
                "Антагонист",
                "Унизить",
                "",
                "",
                "",
                "",
            ),
        ],
        vec![pl("ya_school", "Школа", "Знакомая", "Сеттинг", "")],
    )
}

pub fn get_historical_template() -> ProjectTemplate {
    tpl(
        "template_historical",
        "Исторический роман",
        "Эпоха и судьбы",
        WorkKind::Novel,
        vec![
            dw("Эпоха", DocType::Prose, "Атмосфера времени", 3000),
            dw(
                "Герой в истории",
                DocType::Prose,
                "Личное на фоне событий",
                3500,
            ),
            dw(
                "Поворот эпохи",
                DocType::Prose,
                "История меняет героя",
                3500,
            ),
            dw("Итог", DocType::Prose, "Судьба и память", 2500),
        ],
        vec![ch(
            "hi_hero",
            "Герой",
            "Протагонист",
            "Выжить в эпоху",
            "Сохранить себя",
            "",
            "",
            "Смирение/борьба",
        )],
        vec![pl("hi_era", "Эпоха", "Историческая", "Контекст", "")],
    )
}

pub fn get_literary_template() -> ProjectTemplate {
    tpl(
        "template_literary",
        "Литературный роман",
        "Фокус на языке и психологии",
        WorkKind::Novel,
        vec![
            dw("Наблюдение", DocType::Prose, "Тонкая деталь бытия", 2500),
            dw("Погружение", DocType::Prose, "Внутренний мир", 3000),
            dw("Сдвиг", DocType::Prose, "Тихий перелом", 3000),
            dw("После", DocType::Prose, "Новое восприятие", 2500),
        ],
        vec![ch(
            "li_hero",
            "Герой",
            "Протагонист",
            "Понять жизнь",
            "Принять",
            "Отстранённость",
            "Близости",
            "Прозрение",
        )],
        vec![pl("li_place", "Место", "Созерцательное", "Сеттинг", "")],
    )
}

pub fn get_experimental_template() -> ProjectTemplate {
    tpl(
        "template_experimental",
        "Экспериментальная проза",
        "Необычная форма и игра с текстом",
        WorkKind::Other,
        vec![
            dw("Фрагмент 1", DocType::Prose, "Обрыв, ритм, игра", 500),
            dw("Фрагмент 2", DocType::Prose, "Смена оптики", 500),
            dw("Фрагмент 3", DocType::Prose, "Сборка смысла", 500),
        ],
        vec![],
        vec![],
    )
}

pub fn get_letter_template() -> ProjectTemplate {
    tpl(
        "template_letter",
        "Письмо",
        "Личное послание",
        WorkKind::Other,
        vec![
            dw("Приветствие", DocType::Letter, "Обращение", 100),
            dw("Основное", DocType::Letter, "Что хочется сказать", 500),
            dw("Прощание", DocType::Letter, "Подпись и пожелание", 100),
        ],
        vec![],
        vec![],
    )
}

pub fn get_markdown_template() -> ProjectTemplate {
    tpl(
        "template_markdown",
        "Заметки Markdown",
        "Структура заметок",
        WorkKind::Other,
        vec![dw(
            "Заметка",
            DocType::Markdown,
            "Заголовок, тезисы, ссылки",
            300,
        )],
        vec![],
        vec![],
    )
}

pub fn apply_template(template: &ProjectTemplate) -> Project {
    let millis = chrono::Local::now().timestamp_millis();
    let timestamp = millis.abs();
    let mut counter: i64 = 0;

    Project {
        id: format!("proj{:x}", timestamp),
        title: template.name.clone(),
        work_kind: template.work_kind.clone(),
        binder: convert_template_nodes(&template.structure, timestamp, &mut counter),
        characters: template.characters.clone(),
        places: template.places.clone(),
        created: chrono::Local::now().to_rfc3339(),
        modified: chrono::Local::now().to_rfc3339(),
        ..Project::default()
    }
}

fn convert_template_nodes(
    template_nodes: &[TemplateNode],
    base_timestamp: i64,
    counter: &mut i64,
) -> Vec<Node> {
    template_nodes
        .iter()
        .map(|tn| {
            *counter += 1;
            let id = format!("node{:x}{:x}", base_timestamp, *counter);
            Node {
                id,
                title: if tn.title.starts_with('\u{200B}') {
                    tn.title.clone()
                } else {
                    format!("\u{200B}{}", tn.title)
                },
                kind: tn.kind.clone(),
                doc_type: tn.doc_type.clone(),
                synopsis: tn.synopsis.clone(),
                children: convert_template_nodes(&tn.children, base_timestamp, counter),
                word_target: tn.word_target,
                tags: tn.tags.clone(),
                status: tn.status.clone(),
                label: tn.label.clone(),
                ..Node::default()
            }
        })
        .collect()
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct TemplateStore {
    #[serde(default)]
    custom: Vec<ProjectTemplate>,
    #[serde(default)]
    deleted: Vec<String>,
}

fn templates_path(app_data: &Path) -> PathBuf {
    app_data.join("templates.json")
}

fn load_store(path: &Path) -> TemplateStore {
    fs::read(path)
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

fn save_store(path: &Path, store: &TemplateStore) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(store).map_err(|err| err.to_string())?;
    crate::store::atomic_write(path, &bytes)
}

pub fn list_templates(app_data: &Path) -> Vec<ProjectTemplate> {
    let store = load_store(&templates_path(app_data));
    let custom_ids: std::collections::HashSet<String> =
        store.custom.iter().map(|t| t.id.clone()).collect();
    builtin_templates()
        .into_iter()
        .filter(|template| {
            !store.deleted.contains(&template.id) && !custom_ids.contains(&template.id)
        })
        .chain(
            store
                .custom
                .into_iter()
                .filter(|template| !store.deleted.contains(&template.id)),
        )
        .collect()
}

pub fn create_template(
    app_data: &Path,
    mut template: ProjectTemplate,
) -> Result<ProjectTemplate, String> {
    if template.name.trim().is_empty() {
        return Err("Введите название шаблона".into());
    }
    if template.id.trim().is_empty() {
        template.id = format!("custom_{:x}", chrono::Local::now().timestamp_millis());
    }
    if template.id == "templates"
        || template.id.contains("..")
        || template.id.contains('/')
        || template.id.contains('\\')
    {
        return Err("Некорректный идентификатор шаблона".into());
    }

    let path = templates_path(app_data);
    let mut store = load_store(&path);
    store.deleted.retain(|id| id != &template.id);
    if let Some(existing) = store.custom.iter_mut().find(|item| item.id == template.id) {
        *existing = template.clone();
    } else {
        store.custom.push(template.clone());
    }
    save_store(&path, &store)?;
    Ok(template)
}

pub fn delete_template(app_data: &Path, id: &str) -> Result<(), String> {
    if id.trim().is_empty() {
        return Err("Не указан шаблон".into());
    }
    let path = templates_path(app_data);
    let mut store = load_store(&path);
    let before = store.custom.len();
    store.custom.retain(|template| template.id != id);
    if store.custom.len() == before && !builtin_templates().iter().any(|template| template.id == id)
    {
        return Err("Шаблон не найден".into());
    }
    if !store.deleted.contains(&id.to_string()) {
        store.deleted.push(id.to_string());
    }
    save_store(&path, &store)
}

fn builtin_templates() -> Vec<ProjectTemplate> {
    vec![
        get_novel_template(),
        get_screenplay_template(),
        get_short_story_template(),
        get_novella_template(),
        get_miniature_template(),
        get_drabble_template(),
        get_flash_template(),
        get_essay_template(),
        get_poem_template(),
        get_prose_poem_template(),
        get_graphic_novel_template(),
        get_comic_template(),
        get_stage_play_template(),
        get_series_template(),
        get_game_script_template(),
        get_visual_novel_template(),
        get_nonfiction_template(),
        get_biography_template(),
        get_memoir_template(),
        get_travel_template(),
        get_podcast_template(),
        get_longread_template(),
        get_newsletter_template(),
        get_hero_journey_template(),
        get_seven_point_template(),
        get_save_the_cat_template(),
        get_freytag_template(),
        get_mystery_template(),
        get_thriller_template(),
        get_romance_template(),
        get_fantasy_template(),
        get_scifi_template(),
        get_horror_template(),
        get_childrens_template(),
        get_young_adult_template(),
        get_historical_template(),
        get_literary_template(),
        get_experimental_template(),
        get_letter_template(),
        get_markdown_template(),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "ketharune_templates_{}_{:x}",
            label,
            chrono::Local::now().timestamp_millis()
        ));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn custom_template_roundtrip_and_delete() {
        let dir = temp_dir("custom");
        let mut template = get_short_story_template();
        template.id = "custom_test".into();
        template.name = "Мой шаблон".into();

        let created = create_template(&dir, template).unwrap();
        assert_eq!(created.id, "custom_test");
        assert!(list_templates(&dir)
            .iter()
            .any(|item| item.id == "custom_test"));

        delete_template(&dir, "custom_test").unwrap();
        assert!(!list_templates(&dir)
            .iter()
            .any(|item| item.id == "custom_test"));

        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn builtin_template_can_be_hidden_and_restored() {
        let dir = temp_dir("builtin");
        let builtin_id = get_short_story_template().id;

        delete_template(&dir, &builtin_id).unwrap();
        assert!(!list_templates(&dir)
            .iter()
            .any(|item| item.id == builtin_id));

        let mut template = get_short_story_template();
        template.id = builtin_id.clone();
        template.name = "Восстановленный".into();
        create_template(&dir, template).unwrap();
        assert!(list_templates(&dir)
            .iter()
            .any(|item| item.id == builtin_id));

        let _ = fs::remove_dir_all(dir);
    }
}
