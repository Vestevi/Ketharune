// Модуль временной шкалы и планирования сюжета
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimelineEvent {
    pub id: String,
    pub title: String,
    pub description: String,
    pub date: StoryDate,
    pub duration_days: u32,
    pub characters: Vec<String>,
    pub places: Vec<String>,
    pub linked_scenes: Vec<String>,
    pub color: String,
    pub tags: Vec<String>,
    #[serde(default)]
    pub facts: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
#[derive(Default)]
pub struct StoryDate {
    pub year: Option<i32>,
    pub month: Option<u8>,
    pub day: Option<u8>,
    pub hour: Option<u8>,
    pub minute: Option<u8>,
    pub era: String,
    pub display: String,
}


#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConflictTracker {
    pub id: String,
    pub title: String,
    pub conflict_type: ConflictType,
    pub participants: Vec<String>,
    pub stakes: String,
    pub escalation_points: Vec<String>,
    pub resolution: String,
}

#[allow(clippy::enum_variant_names)]
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub enum ConflictType {
    #[default]
    PersonVsPerson,
    PersonVsSelf,
    PersonVsSociety,
    PersonVsNature,
    PersonVsTechnology,
    PersonVsFate,
}


#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoryArc {
    pub id: String,
    pub title: String,
    pub arc_type: ArcType,
    pub stages: Vec<ArcStage>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
#[derive(Default)]
pub enum ArcType {
    HeroJourney,   // Путь героя (Кэмпбелл)
    #[default]
    ThreeAct,      // Трёхактная структура
    FiveAct,       // Пятиактная (Шекспир)
    SaveTheCat,    // "Спасите котика" (Снайдер)
    Fichtean,      // Фихтеанская кривая
    SevenPoint,    // Семиточечная структура
    StoryCircle,   // Круг истории (Хармон)
    Kishotenketsu, // Кисётэнкэцу (японская структура)
    Custom,
}


#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArcStage {
    pub name: String,
    pub description: String,
    pub percentage: f32,
    pub linked_scenes: Vec<String>,
    pub completed: bool,
}

pub fn generate_hero_journey_template() -> StoryArc {
    StoryArc {
        id: format!("arc_{}", chrono::Local::now().timestamp_millis()),
        title: "Путь героя".into(),
        arc_type: ArcType::HeroJourney,
        stages: vec![
            ArcStage {
                name: "Обычный мир".into(),
                description: "Герой в привычной среде, до начала приключения".into(),
                percentage: 0.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Зов к приключению".into(),
                description: "Событие, нарушающее равновесие".into(),
                percentage: 10.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Отказ от зова".into(),
                description: "Герой колеблется, боится перемен".into(),
                percentage: 15.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Встреча с наставником".into(),
                description: "Мудрый советчик даёт совет или артефакт".into(),
                percentage: 20.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Переход порога".into(),
                description: "Герой покидает обычный мир".into(),
                percentage: 25.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Испытания, союзники, враги".into(),
                description: "Герой учится правилам особого мира".into(),
                percentage: 40.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Приближение к сокровенной пещере".into(),
                description: "Подготовка к главному испытанию".into(),
                percentage: 50.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Решающее испытание".into(),
                description: "Главная битва, смерть и возрождение".into(),
                percentage: 60.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Награда".into(),
                description: "Герой получает то, за чем пришёл".into(),
                percentage: 70.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Путь назад".into(),
                description: "Возвращение с наградой, новые препятствия".into(),
                percentage: 80.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Воскрешение".into(),
                description: "Финальное испытание, очищение".into(),
                percentage: 90.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Возвращение с эликсиром".into(),
                description: "Герой приносит в обычный мир то, что его изменит".into(),
                percentage: 100.0,
                linked_scenes: vec![],
                completed: false,
            },
        ],
    }
}

pub fn generate_three_act_template() -> StoryArc {
    StoryArc {
        id: format!("arc_{}", chrono::Local::now().timestamp_millis()),
        title: "Трёхактная структура".into(),
        arc_type: ArcType::ThreeAct,
        stages: vec![
            ArcStage {
                name: "Экспозиция".into(),
                description: "Знакомство с миром и персонажами".into(),
                percentage: 0.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Завязка".into(),
                description: "Инцидент, запускающий историю".into(),
                percentage: 12.5,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Первый поворот".into(),
                description: "Герой принимает вызов".into(),
                percentage: 25.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Развитие действия".into(),
                description: "Герой действует, препятствия растут".into(),
                percentage: 37.5,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Мидпойнт".into(),
                description: "Всё меняется, ставки повышаются".into(),
                percentage: 50.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Второй поворот".into(),
                description: "Всё рушится, кажется, что проиграл".into(),
                percentage: 75.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Климакс".into(),
                description: "Решающее противостояние".into(),
                percentage: 90.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Развязка".into(),
                description: "Последствия, новое равновесие".into(),
                percentage: 100.0,
                linked_scenes: vec![],
                completed: false,
            },
        ],
    }
}

pub fn generate_kishotenketsu_template() -> StoryArc {
    StoryArc {
        id: format!("arc_{}", chrono::Local::now().timestamp_millis()),
        title: "Кисётэнкэцу".into(),
        arc_type: ArcType::Kishotenketsu,
        stages: vec![
            ArcStage {
                name: "Ки (起) — Введение".into(),
                description: "Знакомство с ситуацией".into(),
                percentage: 0.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Сё (承) — Развитие".into(),
                description: "Углубление в тему, развитие без конфликта".into(),
                percentage: 25.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Тэн (転) — Поворот".into(),
                description: "Неожиданный элемент, меняющий перспективу".into(),
                percentage: 50.0,
                linked_scenes: vec![],
                completed: false,
            },
            ArcStage {
                name: "Кэцу (結) — Заключение".into(),
                description: "Объединение всех элементов, новое понимание".into(),
                percentage: 100.0,
                linked_scenes: vec![],
                completed: false,
            },
        ],
    }
}

fn stage(name: &str, description: &str, percentage: f32) -> ArcStage {
    ArcStage {
        name: name.into(),
        description: description.into(),
        percentage,
        linked_scenes: vec![],
        completed: false,
    }
}

pub fn generate_five_act_template() -> StoryArc {
    StoryArc {
        id: format!("arc_{}", chrono::Local::now().timestamp_millis()),
        title: "Пятиактная структура".into(),
        arc_type: ArcType::FiveAct,
        stages: vec![
            stage("Акт I. Экспозиция", "Знакомство с героями и исходным положением", 0.0),
            stage("Акт II. Усложнение", "Развитие конфликта и нарастание ставок", 25.0),
            stage("Акт III. Кульминация", "Переломный момент всей истории", 50.0),
            stage("Акт IV. Спад действия", "Последствия решений и путь к развязке", 75.0),
            stage("Акт V. Катастрофа / Развязка", "Окончательное разрешение конфликта", 100.0),
        ],
    }
}

pub fn generate_save_the_cat_template() -> StoryArc {
    StoryArc {
        id: format!("arc_{}", chrono::Local::now().timestamp_millis()),
        title: "Спасите котика".into(),
        arc_type: ArcType::SaveTheCat,
        stages: vec![
            stage("Открывающий кадр", "Первое впечатление о мире и герое", 0.0),
            stage("Заявка темы", "Намёк на главный жизненный урок", 5.0),
            stage("Установка", "Привычный мир и недостатки героя", 10.0),
            stage("Катализатор", "Событие, разрушающее старый порядок", 12.0),
            stage("Размышление", "Сомнения перед решительным шагом", 18.0),
            stage("Переход ко II акту", "Герой сознательно входит в новый мир", 25.0),
            stage("Линия Б", "Любовная или дружеская линия, носитель темы", 30.0),
            stage("Игры и развлечения", "Обещание жанра во всей красе", 40.0),
            stage("Мидпойнт", "Ложная победа или ложное поражение", 50.0),
            stage("Плохие парни наступают", "Давление антагонистов и внутренний раскол", 62.0),
            stage("Всё потеряно", "Мрак перед рассветом, призрак смерти", 75.0),
            stage("Тёмная ночь души", "Осознание ошибки и перерождение", 80.0),
            stage("Переход к III акту", "Слияние линии А и линии Б", 85.0),
            stage("Финал", "Главное испытание с новым пониманием", 92.0),
            stage("Финальный кадр", "Контраст с открывающим кадром, итог перемен", 100.0),
        ],
    }
}

pub fn generate_fichtean_template() -> StoryArc {
    StoryArc {
        id: format!("arc_{}", chrono::Local::now().timestamp_millis()),
        title: "Фихтеанская кривая".into(),
        arc_type: ArcType::Fichtean,
        stages: vec![
            stage("Побуждающий кризис", "История сразу начинается с напряжения и проблемы", 0.0),
            stage("Кризис 1", "Первая серьёзная преграда повышает ставки", 20.0),
            stage("Кризис 2", "Ситуация усложняется, прежние методы не работают", 42.0),
            stage("Кризис 3", "Максимальное давление перед развязкой", 65.0),
            stage("Климакс", "Решающая схватка и точка невозврата", 85.0),
            stage("Спад и финал", "Краткое эхо последствий после бури", 100.0),
        ],
    }
}

pub fn generate_seven_point_template() -> StoryArc {
    StoryArc {
        id: format!("arc_{}", chrono::Local::now().timestamp_millis()),
        title: "Семиточечная структура".into(),
        arc_type: ArcType::SevenPoint,
        stages: vec![
            stage("Крючок (Hook)", "Стартовое состояние героя, контрастное финалу", 0.0),
            stage("Поворот 1", "Событие втягивает героя в основной конфликт", 18.0),
            stage("Сжим 1", "Давление извне вынуждает действовать", 35.0),
            stage("Середина (Midpoint)", "Герой переходит от реакции к активным действиям", 50.0),
            stage("Сжим 2", "Потеря опоры или наставника, кризис", 68.0),
            stage("Поворот 2", "Герой находит последний недостающий ключ", 84.0),
            stage("Развязка (Resolution)", "Финальное разрешение конфликта и трансформация", 100.0),
        ],
    }
}

pub fn generate_story_circle_template() -> StoryArc {
    StoryArc {
        id: format!("arc_{}", chrono::Local::now().timestamp_millis()),
        title: "Круг истории".into(),
        arc_type: ArcType::StoryCircle,
        stages: vec![
            stage("1. Ты (Комфорт)", "Герой в привычной зоне комфорта", 0.0),
            stage("2. Нужда", "Возникает острая потребность или желание", 14.0),
            stage("3. Путь", "Герой пересекает порог в незнакомую ситуацию", 28.0),
            stage("4. Поиск", "Адаптация, испытания и поиск нужного", 42.0),
            stage("5. Находка", "Герой получает желаемое", 56.0),
            stage("6. Плата", "Приходится заплатить тяжёлую цену", 70.0),
            stage("7. Возвращение", "Путь обратно в привычный мир", 85.0),
            stage("8. Перемена", "Герой возвращается навсегда изменившимся", 100.0),
        ],
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ThematicElement {
    pub theme: String,
    pub symbols: Vec<String>,
    pub motifs: Vec<String>,
    pub appearances: HashMap<String, String>, // scene_id -> description
}

pub fn build_conflict_trackers(events: &[TimelineEvent]) -> Vec<ConflictTracker> {
    events
        .iter()
        .map(|e| ConflictTracker {
            id: e.id.clone(),
            title: e.title.clone(),
            conflict_type: ConflictType::default(),
            participants: e.characters.clone(),
            stakes: e.description.clone(),
            escalation_points: e.facts.clone(),
            resolution: String::new(),
        })
        .collect()
}

pub fn analyze_themes(events: &[TimelineEvent]) -> Vec<ThematicElement> {
    let mut map: HashMap<String, ThematicElement> = HashMap::new();
    for e in events {
        for tag in &e.tags {
            let trimmed = tag.trim();
            if trimmed.is_empty() {
                continue;
            }
            let entry = map
                .entry(trimmed.to_string())
                .or_insert_with(|| ThematicElement {
                    theme: trimmed.to_string(),
                    symbols: Vec::new(),
                    motifs: Vec::new(),
                    appearances: HashMap::new(),
                });
            entry
                .appearances
                .insert(e.id.clone(), e.description.clone());
        }
    }
    let mut out: Vec<ThematicElement> = map.into_values().collect();
    out.sort_by(|a, b| {
        b.appearances
            .len()
            .cmp(&a.appearances.len())
            .then_with(|| a.theme.cmp(&b.theme))
    });
    out
}

pub fn analyze_timeline_conflicts(events: &[TimelineEvent]) -> Vec<String> {
    let mut issues = Vec::new();

    // Проверка на пересечение событий с одними и теми же персонажами
    for i in 0..events.len() {
        for j in (i + 1)..events.len() {
            let shared_chars: Vec<&String> = events[i]
                .characters
                .iter()
                .filter(|c| !c.trim().is_empty() && events[j].characters.contains(*c))
                .collect();
            if !shared_chars.is_empty() && events_overlap(&events[i], &events[j]) {
                issues.push(format!(
                    "Возможный конфликт: «{}» и «{}» пересекаются по времени с общими персонажами",
                    events[i].title, events[j].title
                ));
            }
        }
    }

    issues
}

/// Converts a `StoryDate` into an ordered day-minute interval `[start, end]` when possible.
fn event_interval_minutes(ev: &TimelineEvent) -> Option<(i64, i64)> {
    let year = ev.date.year?;
    let month = ev.date.month.unwrap_or(1).clamp(1, 12) as u32;
    let requested_day = ev.date.day.unwrap_or(1).clamp(1, 31) as u32;
    let hour = ev.date.hour.unwrap_or(0).min(23) as i64;
    let minute = ev.date.minute.unwrap_or(0).min(59) as i64;

    // Exact Gregorian day coordinate (handles leap years and real month lengths across boundaries).
    let start_days: i64 = (0..=3)
        .find_map(|sub| chrono::NaiveDate::from_ymd_opt(year, month, requested_day.saturating_sub(sub).max(1)))
        .map(|d| chrono::Datelike::num_days_from_ce(&d) as i64)
        .unwrap_or_else(|| (year as i64) * 365 + (month as i64 - 1) * 30 + (requested_day as i64 - 1));
    let start = start_days * 1440 + hour * 60 + minute;
    let span_minutes = if ev.duration_days > 0 {
        (ev.duration_days as i64) * 1440
    } else if ev.date.hour.is_some() {
        60
    } else if ev.date.day.is_some() {
        1440
    } else if ev.date.month.is_some() {
        30 * 1440
    } else {
        365 * 1440
    };
    Some((start, start + span_minutes.saturating_sub(1)))
}

fn events_overlap(event1: &TimelineEvent, event2: &TimelineEvent) -> bool {
    let era1 = event1.date.era.trim().to_lowercase();
    let era2 = event2.date.era.trim().to_lowercase();
    if !era1.is_empty() && !era2.is_empty() && era1 != era2 {
        return false;
    }

    if let (Some((s1, e1)), Some((s2, e2))) =
        (event_interval_minutes(event1), event_interval_minutes(event2))
    {
        return s1 <= e2 && s2 <= e1;
    }

    let d1 = event1.date.display.trim();
    let d2 = event2.date.display.trim();
    !d1.is_empty() && d1.eq_ignore_ascii_case(d2)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mk_event(id: &str, title: &str, year: i32, day: u8, dur: u32, chars: &[&str]) -> TimelineEvent {
        TimelineEvent {
            id: id.into(),
            title: title.into(),
            description: String::new(),
            date: StoryDate {
                year: Some(year),
                month: Some(5),
                day: Some(day),
                hour: None,
                minute: None,
                era: "Новая эра".into(),
                display: String::new(),
            },
            duration_days: dur,
            characters: chars.iter().map(|s| (*s).to_string()).collect(),
            places: vec![],
            linked_scenes: vec![],
            color: "#d97706".into(),
            tags: vec!["война".into()],
            facts: vec![],
        }
    }

    #[test]
    fn detects_overlapping_character_events() {
        let a = mk_event("1", "Битва", 1020, 10, 3, &["Анна"]);
        let b = mk_event("2", "Переговоры", 1020, 12, 1, &["Анна"]);
        let c = mk_event("3", "Пир", 1020, 20, 1, &["Анна"]);
        let conflicts = analyze_timeline_conflicts(&[a, b, c]);
        assert_eq!(conflicts.len(), 1);
        assert!(conflicts[0].contains("Битва"));
        assert!(conflicts[0].contains("Переговоры"));
    }

    #[test]
    fn generates_all_eight_story_arcs() {
        let arcs = vec![
            generate_hero_journey_template(),
            generate_three_act_template(),
            generate_five_act_template(),
            generate_save_the_cat_template(),
            generate_fichtean_template(),
            generate_seven_point_template(),
            generate_story_circle_template(),
            generate_kishotenketsu_template(),
        ];
        for arc in arcs {
            assert!(!arc.stages.is_empty());
        }
    }
}
