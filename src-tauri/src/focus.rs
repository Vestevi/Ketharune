// Модуль режима фокусировки и устранения отвлекающих факторов
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FocusSession {
    pub id: String,
    pub started: String,
    pub ended: Option<String>,
    pub words_start: u32,
    pub words_end: u32,
    #[serde(default)]
    pub project_id: String,
    pub document_id: String,
    pub goal_type: FocusGoalType,
    pub goal_value: u32,
    pub distractions: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub enum FocusGoalType {
    #[serde(alias = "Time")]
    Time, // Минуты
    #[default]
    #[serde(alias = "Words")]
    Words, // Количество слов
    #[serde(alias = "Pomodoro")]
    Pomodoro, // Помодоро-сессии
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct WritingStreak {
    pub current_days: u32,
    pub longest_days: u32,
    pub last_write_date: String,
    pub total_sessions: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyStats {
    pub date: String,
    pub words_written: u32,
    pub time_minutes: u32,
    pub sessions: u32,
    pub documents_touched: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductivityReport {
    pub total_words: u32,
    pub total_time_minutes: u32,
    pub average_wpm: f32,
    pub most_productive_hour: u8,
    pub most_productive_day: String,
    pub streak: WritingStreak,
    pub daily_breakdown: Vec<DailyStats>,
    pub last_30_days: HashMap<String, u32>,
}

fn parse_timestamp_secs(ts: &str) -> Option<i64> {
    if let Ok(dt) = chrono::DateTime::parse_from_rfc3339(ts) {
        return Some(dt.timestamp());
    }
    if let Ok(ndt) = chrono::NaiveDateTime::parse_from_str(ts, "%Y-%m-%dT%H:%M:%S%.f") {
        return Some(ndt.and_utc().timestamp());
    }
    if let Ok(ndt) = chrono::NaiveDateTime::parse_from_str(ts, "%Y-%m-%dT%H:%M:%S") {
        return Some(ndt.and_utc().timestamp());
    }
    None
}

fn session_duration_minutes(started: &str, ended: &str) -> u32 {
    let Some(s) = parse_timestamp_secs(started) else {
        return 0;
    };
    let Some(e) = parse_timestamp_secs(ended) else {
        return 0;
    };
    let secs = e.saturating_sub(s);
    if secs <= 0 {
        return 0;
    }
    // Round to nearest minute, minimum 1 minute for any positive completed session
    ((secs + 30) / 60).max(1) as u32
}

fn local_date_and_hour(ts: &str) -> Option<(String, u8)> {
    if let Ok(dt) = chrono::DateTime::parse_from_rfc3339(ts) {
        let local = dt.with_timezone(&chrono::Local);
        return Some((
            local.format("%Y-%m-%d").to_string(),
            chrono::Timelike::hour(&local).min(23) as u8,
        ));
    }
    let date = ts.split('T').next()?.trim();
    if date.is_empty() {
        return None;
    }
    let hour = ts
        .split('T')
        .nth(1)
        .and_then(|t| t.split(':').next())
        .and_then(|h| h.parse::<u8>().ok())
        .unwrap_or(0)
        .min(23);
    Some((date.to_string(), hour))
}

pub fn calculate_streak(sessions: &[FocusSession]) -> WritingStreak {
    if sessions.is_empty() {
        return WritingStreak::default();
    }

    let mut dates: Vec<String> = sessions
        .iter()
        .filter_map(|s| s.ended.as_deref().and_then(local_date_and_hour).map(|(d, _)| d))
        .collect();

    dates.sort();
    dates.dedup();

    if dates.is_empty() {
        return WritingStreak {
            current_days: 0,
            longest_days: 0,
            last_write_date: String::new(),
            total_sessions: sessions.len() as u32,
        };
    }

    let mut current = 1u32;
    let mut longest = 1u32;

    for i in 1..dates.len() {
        let prev = chrono::NaiveDate::parse_from_str(&dates[i - 1], "%Y-%m-%d");
        let curr = chrono::NaiveDate::parse_from_str(&dates[i], "%Y-%m-%d");

        if let (Ok(prev), Ok(curr)) = (prev, curr) {
            let diff = (curr - prev).num_days();
            if diff == 1 {
                current += 1;
                longest = longest.max(current);
            } else {
                current = 1;
            }
        }
    }

    // Expire active streak if last write date was before yesterday
    let last_str = dates.last().cloned().unwrap_or_default();
    if let Ok(last_date) = chrono::NaiveDate::parse_from_str(&last_str, "%Y-%m-%d") {
        let today = chrono::Local::now().date_naive();
        if (today - last_date).num_days() > 1 {
            current = 0;
        }
    }

    WritingStreak {
        current_days: current,
        longest_days: longest,
        last_write_date: last_str,
        total_sessions: sessions.len() as u32,
    }
}

pub fn generate_productivity_report(sessions: &[FocusSession]) -> ProductivityReport {
    let streak = calculate_streak(sessions);

    let mut daily_map: HashMap<String, DailyStats> = HashMap::new();
    let mut hour_counts: HashMap<u8, u32> = HashMap::new();

    for session in sessions {
        if let Some(ended) = &session.ended {
            let Some((date, hour)) = local_date_and_hour(ended) else {
                continue;
            };

            *hour_counts.entry(hour).or_insert(0) += 1;

            let entry = daily_map.entry(date.clone()).or_insert_with(|| DailyStats {
                date,
                words_written: 0,
                time_minutes: 0,
                sessions: 0,
                documents_touched: Vec::new(),
            });

            entry.words_written = entry
                .words_written
                .saturating_add(session.words_end.saturating_sub(session.words_start));
            entry.time_minutes = entry
                .time_minutes
                .saturating_add(session_duration_minutes(&session.started, ended));
            entry.sessions = entry.sessions.saturating_add(1);
            if !session.document_id.is_empty()
                && !entry.documents_touched.contains(&session.document_id)
            {
                entry.documents_touched.push(session.document_id.clone());
            }
        }
    }

    let most_productive_hour = hour_counts
        .iter()
        .max_by(|(h1, c1), (h2, c2)| c1.cmp(c2).then_with(|| h2.cmp(h1)))
        .map(|(h, _)| *h)
        .unwrap_or(0);

    let most_productive_day = daily_map
        .values()
        .max_by(|a, b| a.words_written.cmp(&b.words_written).then_with(|| a.date.cmp(&b.date)))
        .map(|s| s.date.clone())
        .unwrap_or_default();

    let total_words: u32 = daily_map.values().map(|s| s.words_written).sum();
    let total_time: u32 = daily_map.values().map(|s| s.time_minutes).sum();
    let avg_wpm = if total_time > 0 {
        total_words as f32 / total_time as f32
    } else {
        0.0
    };

    let mut daily_breakdown: Vec<DailyStats> = daily_map.into_values().collect();
    daily_breakdown.sort_by(|a, b| b.date.cmp(&a.date));

    let last_30: HashMap<String, u32> = daily_breakdown
        .iter()
        .take(30)
        .map(|s| (s.date.clone(), s.words_written))
        .collect();

    ProductivityReport {
        total_words,
        total_time_minutes: total_time,
        average_wpm: (avg_wpm * 10.0).round() / 10.0,
        most_productive_hour,
        most_productive_day,
        streak,
        daily_breakdown: daily_breakdown.into_iter().take(90).collect(),
        last_30_days: last_30,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn calculates_streak_correctly() {
        let today = chrono::Local::now().date_naive();
        let yesterday = today - chrono::Duration::days(1);
        let d1 = yesterday.format("%Y-%m-%d").to_string();
        let d2 = today.format("%Y-%m-%d").to_string();

        let active_sessions = vec![
            FocusSession {
                id: "1".into(),
                started: format!("{d1}T10:00:00"),
                ended: Some(format!("{d1}T11:00:00")),
                words_start: 0,
                words_end: 500,
                project_id: "proj1".into(),
                document_id: "doc1".into(),
                goal_type: FocusGoalType::Words,
                goal_value: 500,
                distractions: 0,
            },
            FocusSession {
                id: "2".into(),
                started: format!("{d2}T10:00:00"),
                ended: Some(format!("{d2}T11:00:00")),
                words_start: 500,
                words_end: 1000,
                project_id: "proj1".into(),
                document_id: "doc1".into(),
                goal_type: FocusGoalType::Words,
                goal_value: 500,
                distractions: 0,
            },
        ];

        let streak = calculate_streak(&active_sessions);
        assert_eq!(streak.current_days, 2);
        assert_eq!(streak.longest_days, 2);

        let report = generate_productivity_report(&active_sessions);
        assert_eq!(report.total_words, 1000);
        assert_eq!(report.total_time_minutes, 120);
        assert!((report.average_wpm - 8.3).abs() < 0.2);

        // Stale sessions from the past should preserve longest_days but reset current_days to 0
        let stale_sessions = vec![
            FocusSession {
                started: "2024-01-01T10:00:00".into(),
                ended: Some("2024-01-01T11:00:00".into()),
                ..active_sessions[0].clone()
            },
            FocusSession {
                started: "2024-01-02T10:00:00".into(),
                ended: Some("2024-01-02T11:00:00".into()),
                ..active_sessions[1].clone()
            },
        ];
        let stale_streak = calculate_streak(&stale_sessions);
        assert_eq!(stale_streak.current_days, 0);
        assert_eq!(stale_streak.longest_days, 2);
    }

    #[test]
    fn accepts_both_camel_and_pascal_goal_types() {
        let camel: FocusGoalType = serde_json::from_str("\"pomodoro\"").unwrap();
        let pascal: FocusGoalType = serde_json::from_str("\"Pomodoro\"").unwrap();
        assert_eq!(camel, FocusGoalType::Pomodoro);
        assert_eq!(pascal, FocusGoalType::Pomodoro);
    }

    #[test]
    fn incomplete_sessions_do_not_create_fake_streak() {
        let sessions = vec![FocusSession {
            id: "1".into(),
            started: "2024-01-01T10:00:00Z".into(),
            ended: None,
            words_start: 0,
            words_end: 0,
            project_id: "proj1".into(),
            document_id: "doc1".into(),
            goal_type: FocusGoalType::Time,
            goal_value: 25,
            distractions: 0,
        }];
        let streak = calculate_streak(&sessions);
        assert_eq!(streak.current_days, 0);
        assert_eq!(streak.longest_days, 0);
    }
}
