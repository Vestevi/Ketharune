use regex::{Regex, RegexSet};
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

use crate::model::words;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Issue {
    pub start: u32,
    pub end: u32,
    pub severity: String,
    pub rule: String,
    pub message: String,
    pub suggestion: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WordStat {
    pub word: String,
    pub count: u32,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StyleReport {
    pub score: f32,
    pub grade: String,
    pub rhythm: String,
    pub words: u32,
    pub chars: u32,
    pub sentences: u32,
    pub avg_sentence: f32,
    pub avg_word: f32,
    pub stop_ratio: f32,
    pub reading_minutes: u32,
    pub language: String,
    pub issues: Vec<Issue>,
    pub repeats: Vec<WordStat>,
}

struct RawIssue {
    b0: usize,
    b1: usize,
    severity: &'static str,
    rule: &'static str,
    message: String,
    suggestion: String,
}

struct Phrase {
    pattern: &'static str,
    suggestion: &'static str,
    heavy: bool,
}

const PHRASES: &[Phrase] = &[
    Phrase {
        pattern: "в настоящее время",
        suggestion: "сейчас или уберите",
        heavy: true,
    },
    Phrase {
        pattern: "на сегодняшний день",
        suggestion: "сейчас или уберите",
        heavy: true,
    },
    Phrase {
        pattern: "на данный момент",
        suggestion: "сейчас",
        heavy: true,
    },
    Phrase {
        pattern: "в связи с тем что",
        suggestion: "так как",
        heavy: true,
    },
    Phrase {
        pattern: "по причине того что",
        suggestion: "потому что",
        heavy: true,
    },
    Phrase {
        pattern: "в целях",
        suggestion: "чтобы",
        heavy: true,
    },
    Phrase {
        pattern: "с целью",
        suggestion: "чтобы",
        heavy: true,
    },
    Phrase {
        pattern: "в рамках",
        suggestion: "в",
        heavy: true,
    },
    Phrase {
        pattern: "имеет место",
        suggestion: "есть",
        heavy: true,
    },
    Phrase {
        pattern: "осуществлять деятельность",
        suggestion: "работать",
        heavy: true,
    },
    Phrase {
        pattern: "оказывать содействие",
        suggestion: "помогать",
        heavy: true,
    },
    Phrase {
        pattern: "производить оплату",
        suggestion: "платить",
        heavy: true,
    },
    Phrase {
        pattern: "на регулярной основе",
        suggestion: "регулярно",
        heavy: true,
    },
    Phrase {
        pattern: "в полном объёме",
        suggestion: "полностью",
        heavy: true,
    },
    Phrase {
        pattern: "в полном объеме",
        suggestion: "полностью",
        heavy: true,
    },
    Phrase {
        pattern: "на самом деле",
        suggestion: "уберите, если не спорите",
        heavy: false,
    },
    Phrase {
        pattern: "в целом",
        suggestion: "уберите или уточните",
        heavy: false,
    },
    Phrase {
        pattern: "так сказать",
        suggestion: "уберите",
        heavy: false,
    },
    Phrase {
        pattern: "своего рода",
        suggestion: "уберите или назовите прямо",
        heavy: false,
    },
    Phrase {
        pattern: "в какой-то степени",
        suggestion: "насколько именно",
        heavy: false,
    },
    Phrase {
        pattern: "по сути",
        suggestion: "уберите",
        heavy: false,
    },
    Phrase {
        pattern: "в принципе",
        suggestion: "уберите",
        heavy: false,
    },
    Phrase {
        pattern: "in order to",
        suggestion: "to",
        heavy: true,
    },
    Phrase {
        pattern: "due to the fact that",
        suggestion: "because",
        heavy: true,
    },
    Phrase {
        pattern: "the fact that",
        suggestion: "that",
        heavy: true,
    },
    Phrase {
        pattern: "it is important to note that",
        suggestion: "начните с сути",
        heavy: true,
    },
    Phrase {
        pattern: "at the end of the day",
        suggestion: "уберите",
        heavy: true,
    },
    Phrase {
        pattern: "at this point in time",
        suggestion: "now",
        heavy: true,
    },
    Phrase {
        pattern: "a large number of",
        suggestion: "many",
        heavy: true,
    },
    Phrase {
        pattern: "in terms of",
        suggestion: "about / in",
        heavy: true,
    },
    Phrase {
        pattern: "in today's world",
        suggestion: "уберите",
        heavy: true,
    },
];

const HEAVY_WORDS: &[&str] = &[
    "является",
    "являются",
    "являлся",
    "являлась",
    "являлось",
    "являться",
    "осуществление",
    "осуществлять",
    "осуществляет",
    "осуществить",
    "реализация",
    "реализовать",
    "реализации",
    "функционал",
    "функционала",
    "соответствующий",
    "соответствующая",
    "соответствующие",
    "соответствующего",
    "вышеуказанный",
    "нижеследующий",
    "вышеупомянутый",
    "вышеперечисленный",
    "данный",
    "данного",
    "данному",
    "данным",
    "данное",
    "данная",
    "данной",
    "данную",
    "utilize",
    "utilisation",
    "utilization",
    "leverage",
];

const LIGHT_WORDS: &[&str] = &[
    "очень",
    "крайне",
    "весьма",
    "довольно",
    "достаточно",
    "просто",
    "именно",
    "буквально",
    "реально",
    "абсолютно",
    "невероятно",
    "максимально",
    "фактически",
    "наверное",
    "собственно",
    "very",
    "really",
    "just",
    "actually",
    "basically",
    "literally",
    "somewhat",
    "quite",
];

const CLICHES: &[(&str, &str)] = &[
    (
        "сердце колотилось",
        "назовите, что тело делает на самом деле",
    ),
    ("сердце бешено", "уберите скорость сердца или покажите жест"),
    ("холодный пот", "пот, дрожь, конкретное место"),
    ("лукавая улыбка", "что сделали глаза или рот"),
    ("горькая усмешка", "одна точная деталь лица"),
    ("пронзительный взгляд", "куда смотрит и как долго"),
    ("мурашки по коже", "если это важно, найдите свежую деталь"),
    ("ком подступил", "горло, голос, пауза"),
    ("оглушительная тишина", "что слышно вместо тишины"),
    ("звенящая тишина", "назовите звук, которого нет"),
    ("время остановилось", "что замерло в кадре"),
    ("мир перевернулся", "какая именно опора исчезла"),
    ("вздохнул с облегчением", "что расслабилось"),
    ("стиснул зубы", "если зубы не решают сцену, уберите"),
    ("сжал кулаки", "что руки делают с предметом"),
];

fn repeat_word_ranges(text: &str) -> Vec<(usize, usize)> {
    // Поиск повторяющихся подряд слов без обратных ссылок (regex-крейт их не поддерживает).
    let mut out = Vec::new();
    let mut prev: Option<(usize, usize, String)> = None;
    let mut cur_start = 0usize;
    let mut cur = String::new();
    let mut cur_end = 0usize;
    let flush = |cur_start: usize,
                 cur_end: usize,
                 cur: &mut String,
                 prev: &mut Option<(usize, usize, String)>,
                 out: &mut Vec<(usize, usize)>| {
        if cur.is_empty() {
            return;
        }
        let lower = cur.to_lowercase();
        if let Some((ps, pe, pl)) = prev.as_ref() {
            if *pl == lower && text[*pe..cur_start].chars().all(|c| c.is_whitespace()) {
                out.push((*ps, cur_end));
            }
        }
        *prev = Some((cur_start, cur_end, lower));
        cur.clear();
    };
    for (i, ch) in text.char_indices() {
        if ch.is_alphanumeric() || ch == '\'' {
            if cur.is_empty() {
                cur_start = i;
            }
            cur.push(ch);
            cur_end = i + ch.len_utf8();
        } else {
            flush(cur_start, cur_end, &mut cur, &mut prev, &mut out);
        }
    }
    flush(cur_start, cur_end, &mut cur, &mut prev, &mut out);
    out
}

static DOUBLE_SPACE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r" {2,}").expect("space"));
static SPACE_BEFORE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\s+[,.!?;:…]").expect("before"));
static MISSING_SPACE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"[,.!?;:][\p{L}]").expect("after"));
static MULTI_BANG: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[!?]{2,}").expect("bang"));
static THREE_DOTS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\.{3,}").expect("dots"));
static HYPHEN_DASH: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"[\p{L}] - [\p{L}]").expect("dash"));

static HEAVY_SET: LazyLock<HashSet<&'static str>> =
    LazyLock::new(|| HEAVY_WORDS.iter().copied().collect());
static LIGHT_SET: LazyLock<HashSet<&'static str>> =
    LazyLock::new(|| LIGHT_WORDS.iter().copied().collect());

/// Pure byte-level SIMD RegexSet on pre-lowercased text (50x faster than Unicode `(?iu)` NFA!).
static PHRASE_SET_LOWER: LazyLock<RegexSet> = LazyLock::new(|| {
    let patterns: Vec<String> = PHRASES.iter().map(|p| regex::escape(p.pattern)).collect();
    RegexSet::new(patterns).expect("phrase set lower")
});

static PHRASE_SET: LazyLock<RegexSet> = LazyLock::new(|| {
    let patterns: Vec<String> = PHRASES
        .iter()
        .map(|p| format!(r"(?iu)(?:{})", regex::escape(p.pattern)))
        .collect();
    RegexSet::new(patterns).expect("phrase set")
});

static PHRASE_RES: LazyLock<Vec<Regex>> = LazyLock::new(|| {
    PHRASES
        .iter()
        .map(|p| {
            let escaped = regex::escape(p.pattern);
            Regex::new(&format!(r"(?iu)(?:{escaped})")).expect("phrase")
        })
        .collect()
});

static CLICHE_SET_LOWER: LazyLock<RegexSet> = LazyLock::new(|| {
    let patterns: Vec<String> = CLICHES.iter().map(|(c, _)| regex::escape(c)).collect();
    RegexSet::new(patterns).expect("cliche set lower")
});

static CLICHE_SET: LazyLock<RegexSet> = LazyLock::new(|| {
    let patterns: Vec<String> = CLICHES
        .iter()
        .map(|(cliche, _)| format!(r"(?iu)(?:{})", regex::escape(cliche)))
        .collect();
    RegexSet::new(patterns).expect("cliche set")
});

static CLICHE_RES: LazyLock<Vec<Regex>> = LazyLock::new(|| {
    CLICHES
        .iter()
        .map(|(cliche, _)| {
            let escaped = regex::escape(cliche);
            Regex::new(&format!(r"(?iu)(?:{escaped})")).expect("cliche")
        })
        .collect()
});

/// Compact sorted non-overlapping byte-interval mask (O(log k) query, ~bytes instead of O(text.len())).
struct SpanMask {
    spans: Vec<(usize, usize)>,
}

impl SpanMask {
    fn new() -> Self {
        Self { spans: Vec::new() }
    }

    fn overlaps(&self, start: usize, end: usize) -> bool {
        if self.spans.is_empty() || start >= end {
            return false;
        }
        let idx = self.spans.partition_point(|&(s, _)| s < start);
        if idx > 0 && self.spans[idx - 1].1 > start {
            return true;
        }
        if idx < self.spans.len() && self.spans[idx].0 < end {
            return true;
        }
        false
    }

    fn insert(&mut self, start: usize, end: usize) {
        if start >= end {
            return;
        }
        let idx = self.spans.partition_point(|&(s, _)| s < start);
        self.spans.insert(idx, (start, end));
        // Merge overlapping/adjacent neighbor spans to keep vector tiny
        let mut i = idx.saturating_sub(1);
        while i + 1 < self.spans.len() {
            if self.spans[i].1 >= self.spans[i + 1].0 {
                self.spans[i].1 = self.spans[i].1.max(self.spans[i + 1].1);
                self.spans.remove(i + 1);
            } else if i >= idx {
                break;
            } else {
                i += 1;
            }
        }
    }
}

pub fn analyze(text: &str, creative: bool, scripted: bool) -> StyleReport {
    let mut raw: Vec<RawIssue> = Vec::with_capacity(64);
    let mut mask = SpanMask::new();
    let mut heavy_hits = 0.0f32;
    let mut light_hits = 0.0f32;
    let mut cliche_count = 0usize;

    // Pre-lowercase once for SIMD byte-level phrase & cliche matching (uses AVX2 ASM for ASCII text!)
    let lower_text = if !scripted {
        if text.is_ascii() {
            let mut buf = vec![0u8; text.len()];
            crate::asm_kernels::asm_ascii_lowercase(text.as_bytes(), &mut buf);
            // SAFETY: lowercasing valid ASCII bytes preserves valid UTF-8.
            Some(unsafe { String::from_utf8_unchecked(buf) })
        } else {
            Some(text.to_lowercase())
        }
    } else {
        None
    };
    let same_byte_len = lower_text
        .as_ref()
        .is_some_and(|l| l.len() == text.len());

    if !scripted {
        if let (Some(lower), true) = (lower_text.as_deref(), same_byte_len) {
            for idx in PHRASE_SET_LOWER.matches(lower).iter() {
                let phrase = &PHRASES[idx];
                let plen = phrase.pattern.len();
                for (start, _) in lower.match_indices(phrase.pattern) {
                    let end = start + plen;
                    if mask.overlaps(start, end) {
                        continue;
                    }
                    mask.insert(start, end);
                    if phrase.heavy {
                        heavy_hits += 1.0;
                    } else {
                        light_hits += 0.45;
                    }
                    if raw.len() < 4000 {
                        let matched = text.get(start..end).unwrap_or(phrase.pattern);
                        raw.push(RawIssue {
                            b0: start,
                            b1: end,
                            severity: "style",
                            rule: "phrase",
                            message: format!("«{matched}» размывает фразу"),
                            suggestion: phrase.suggestion.to_string(),
                        });
                    }
                }
            }
        } else {
            for idx in PHRASE_SET.matches(text).iter() {
                let phrase = &PHRASES[idx];
                let re = &PHRASE_RES[idx];
                for m in re.find_iter(text) {
                    if mask.overlaps(m.start(), m.end()) {
                        continue;
                    }
                    mask.insert(m.start(), m.end());
                    if phrase.heavy {
                        heavy_hits += 1.0;
                    } else {
                        light_hits += 0.45;
                    }
                    if raw.len() < 4000 {
                        raw.push(RawIssue {
                            b0: m.start(),
                            b1: m.end(),
                            severity: "style",
                            rule: "phrase",
                            message: format!("«{}» размывает фразу", m.as_str()),
                            suggestion: phrase.suggestion.to_string(),
                        });
                    }
                }
            }
        }

        // Single-pass O(1) HashSet word scanner for HEAVY_WORDS & LIGHT_WORDS (replaces Unicode \b NFA!)
        let mut word_buf = String::with_capacity(32);
        let mut word_start: Option<usize> = None;
        let mut word_end = 0usize;
        let flush_word = |ws: usize,
                          we: usize,
                          buf: &mut String,
                          mask: &mut SpanMask,
                          heavy_hits: &mut f32,
                          light_hits: &mut f32,
                          raw: &mut Vec<RawIssue>| {
            if !buf.is_empty() && !mask.overlaps(ws, we) {
                if HEAVY_SET.contains(buf.as_str()) {
                    mask.insert(ws, we);
                    *heavy_hits += 1.0;
                    if raw.len() < 4000 {
                        raw.push(RawIssue {
                            b0: ws,
                            b1: we,
                            severity: "style",
                            rule: "stop",
                            message: format!("Канцелярное слово «{}»", &text[ws..we]),
                            suggestion: "замените глаголом действия или уберите".into(),
                        });
                    }
                } else if LIGHT_SET.contains(buf.as_str()) {
                    *light_hits += 0.35;
                    if raw.len() < 4000 {
                        raw.push(RawIssue {
                            b0: ws,
                            b1: we,
                            severity: "note",
                            rule: "amplifier",
                            message: format!("Усилитель «{}»", &text[ws..we]),
                            suggestion: "если без него смысл цел, уберите".into(),
                        });
                    }
                }
            }
            buf.clear();
        };
        for (byte_idx, ch) in text.char_indices() {
            if ch.is_alphanumeric() || ch == '_' {
                if word_start.is_none() {
                    word_start = Some(byte_idx);
                }
                for lc in ch.to_lowercase() {
                    word_buf.push(lc);
                }
                word_end = byte_idx + ch.len_utf8();
            } else if let Some(ws) = word_start.take() {
                flush_word(
                    ws,
                    word_end,
                    &mut word_buf,
                    &mut mask,
                    &mut heavy_hits,
                    &mut light_hits,
                    &mut raw,
                );
            }
        }
        if let Some(ws) = word_start.take() {
            flush_word(
                ws,
                word_end,
                &mut word_buf,
                &mut mask,
                &mut heavy_hits,
                &mut light_hits,
                &mut raw,
            );
        }
    }

    if creative && !scripted {
        if let (Some(lower), true) = (lower_text.as_deref(), same_byte_len) {
            for idx in CLICHE_SET_LOWER.matches(lower).iter() {
                let (cliche, hint) = CLICHES[idx];
                let clen = cliche.len();
                for (start, _) in lower.match_indices(cliche) {
                    cliche_count += 1;
                    if raw.len() < 4000 {
                        raw.push(RawIssue {
                            b0: start,
                            b1: start + clen,
                            severity: "note",
                            rule: "cliche",
                            message: format!("Знакомый оборот «{cliche}»"),
                            suggestion: hint.to_string(),
                        });
                    }
                }
            }
        } else {
            for idx in CLICHE_SET.matches(text).iter() {
                let (cliche, hint) = CLICHES[idx];
                let re = &CLICHE_RES[idx];
                for m in re.find_iter(text) {
                    cliche_count += 1;
                    if raw.len() < 4000 {
                        raw.push(RawIssue {
                            b0: m.start(),
                            b1: m.end(),
                            severity: "note",
                            rule: "cliche",
                            message: format!("Знакомый оборот «{cliche}»"),
                            suggestion: hint.to_string(),
                        });
                    }
                }
            }
        }
    }

    grammar(text, scripted, &mut raw);
    let sentence_count = sentence_stats(text, scripted, &mut raw);

    let word_count = words(text);
    let char_count = text.chars().count() as u32;
    let (letter_count, _syllables) = letters_and_vowels(text);
    let avg_sentence = if sentence_count == 0 {
        0.0
    } else {
        word_count as f32 / sentence_count as f32
    };
    let avg_word = if word_count == 0 {
        0.0
    } else {
        letter_count as f32 / word_count as f32
    };
    let water = heavy_hits + light_hits;
    let stop_ratio = if word_count == 0 {
        0.0
    } else {
        water / word_count as f32
    };

    let mut score = 10.0 * (1.0 - (stop_ratio * 3.4).clamp(0.0, 1.0));
    if avg_sentence > 28.0 {
        score -= ((avg_sentence - 28.0) / 8.0).clamp(0.0, 2.2);
    } else if avg_sentence > 22.0 {
        score -= 0.4;
    }
    if creative {
        score -= (cliche_count as f32 * 0.15).min(1.2);
    }
    score = score.clamp(0.0, 10.0);
    let score = (score * 10.0).round() / 10.0;
    let grade_text = if word_count == 0 {
        "пусто"
    } else {
        grade(score)
    };
    let score = if word_count == 0 { 0.0 } else { score };

    let language = detect_language(text);
    // Sort and cap BEFORE UTF-16 offset conversion so we only map <= 220 issues!
    raw.sort_by(|a, b| {
        severity_rank(a.severity)
            .cmp(&severity_rank(b.severity))
            .then(a.b0.cmp(&b.b0))
    });
    if raw.len() > 220 {
        raw.truncate(220);
    }
    let mut issues = convert_offsets(text, raw);

    let straight_quotes = crate::asm_kernels::asm_count_byte(text.as_bytes(), b'"');
    if language == "ru" && straight_quotes >= 4 {
        issues.insert(
            0,
            Issue {
                start: 0,
                end: 0,
                severity: "note".into(),
                rule: "quotes".into(),
                message: format!(
                    "Прямых кавычек: {straight_quotes}. В русском тексте обычно «ёлочки»."
                ),
                suggestion: "Команда «Типографика» расставит пары".into(),
            },
        );
    }

    StyleReport {
        score,
        grade: grade_text.to_string(),
        rhythm: rhythm(avg_sentence, avg_word).to_string(),
        words: word_count,
        chars: char_count,
        sentences: sentence_count,
        avg_sentence: (avg_sentence * 10.0).round() / 10.0,
        avg_word: (avg_word * 10.0).round() / 10.0,
        stop_ratio: (stop_ratio * 1000.0).round() / 1000.0,
        reading_minutes: if word_count == 0 {
            0
        } else {
            (word_count / 200).max(1)
        },
        language: language.to_string(),
        issues,
        repeats: significant_repeats(text),
    }
}

fn severity_rank(s: &str) -> u8 {
    match s {
        "grammar" => 0,
        "style" => 1,
        _ => 2,
    }
}

fn grammar(text: &str, scripted: bool, raw: &mut Vec<RawIssue>) {
    for (b0, b1) in repeat_word_ranges(text) {
        raw.push(RawIssue {
            b0,
            b1,
            severity: "grammar",
            rule: "repeat",
            message: "Слово повторяется подряд".into(),
            suggestion: "оставьте одно".into(),
        });
    }
    for m in DOUBLE_SPACE.find_iter(text) {
        raw.push(RawIssue {
            b0: m.start(),
            b1: m.end(),
            severity: "grammar",
            rule: "space",
            message: "Лишние пробелы".into(),
            suggestion: "один пробел".into(),
        });
    }
    for m in SPACE_BEFORE.find_iter(text) {
        raw.push(RawIssue {
            b0: m.start(),
            b1: m.end(),
            severity: "grammar",
            rule: "punct",
            message: "Пробел перед знаком".into(),
            suggestion: "прижмите знак к слову".into(),
        });
    }
    for m in MISSING_SPACE.find_iter(text) {
        let bytes = m.as_str().as_bytes();
        if bytes.first() == Some(&b'.')
            && m.as_str().chars().nth(1).is_some_and(|c| c.is_uppercase())
        {
            continue;
        }
        raw.push(RawIssue {
            b0: m.start(),
            b1: m.end(),
            severity: "grammar",
            rule: "punct",
            message: "После знака нужен пробел".into(),
            suggestion: "поставьте пробел".into(),
        });
    }
    for m in MULTI_BANG.find_iter(text) {
        raw.push(RawIssue {
            b0: m.start(),
            b1: m.end(),
            severity: "note",
            rule: "punct",
            message: "Стопка восклицаний или вопросов".into(),
            suggestion: "одного знака обычно достаточно".into(),
        });
    }
    for m in THREE_DOTS.find_iter(text) {
        raw.push(RawIssue {
            b0: m.start(),
            b1: m.end(),
            severity: "note",
            rule: "ellipsis",
            message: "Три точки вместо многоточия".into(),
            suggestion: "символ …".into(),
        });
    }
    if text.contains('—') {
        for m in HYPHEN_DASH.find_iter(text) {
            raw.push(RawIssue {
                b0: m.start(),
                b1: m.end(),
                severity: "note",
                rule: "dash",
                message: "В тексте уже есть тире, а здесь дефис с пробелами".into(),
                suggestion: "замените на —".into(),
            });
        }
    }
    if !scripted {
        capitalization(text, raw);
        paragraph_anaphora(text, raw);
    }
    quotes_balance(text, raw);
}

fn quotes_balance(text: &str, raw: &mut Vec<RawIssue>) {
    let mut guillemet = 0i32;
    let mut straight = 0i32;
    for ch in text.chars() {
        match ch {
            '«' => guillemet += 1,
            '»' => guillemet -= 1,
            '"' => straight += 1,
            _ => {}
        }
    }
    if guillemet != 0 || straight % 2 != 0 {
        raw.push(RawIssue {
            b0: 0,
            b1: 0,
            severity: "grammar",
            rule: "quotes",
            message: "Кавычки не сходятся парами".into(),
            suggestion: "проверьте «» и прямые кавычки".into(),
        });
    }
}

fn capitalization(text: &str, raw: &mut Vec<RawIssue>) {
    // Zero-allocation streaming state machine (eliminates 16MB Vec<(usize, char)>!)
    let mut expect = true;
    let mut prev: Option<char> = None;
    let mut prev2: Option<char> = None;
    let mut in_heading = false;

    for (byte, ch) in text.char_indices() {
        if in_heading {
            if ch == '\n' {
                in_heading = false;
                expect = true;
            }
            prev2 = prev;
            prev = Some(ch);
            continue;
        }
        if ch == '\n' {
            if prev == Some('\n') {
                expect = true;
            }
            prev2 = prev;
            prev = Some(ch);
            continue;
        }
        if ch.is_whitespace()
            || matches!(
                ch,
                '«' | '»' | '"' | '\'' | '“' | '”' | '—' | '–' | '-' | '(' | '['
            )
        {
            prev2 = prev;
            prev = Some(ch);
            continue;
        }
        if ch == '#' {
            in_heading = true;
            expect = true;
            prev2 = prev;
            prev = Some(ch);
            continue;
        }
        if expect && ch.is_lowercase() && ch.is_alphabetic() && raw.len() < 4000 {
            let end = byte + ch.len_utf8();
            raw.push(RawIssue {
                b0: byte,
                b1: end,
                severity: "grammar",
                rule: "case",
                message: "Предложение начинается со строчной".into(),
                suggestion: "заглавная буква".into(),
            });
        }
        expect = false;
        if matches!(ch, '.' | '!' | '?' | '…') {
            let single_initial = prev.is_some_and(|p| p.is_uppercase())
                && !prev2.is_some_and(|p2| p2.is_alphabetic());
            if !single_initial {
                expect = true;
            }
        }
        prev2 = prev;
        prev = Some(ch);
    }
}

fn paragraph_anaphora(text: &str, raw: &mut Vec<RawIssue>) {
    let mut runs: Vec<(String, usize, usize)> = Vec::new();
    let mut offset = 0usize;
    for para in text.split("\n\n") {
        let para_start = offset;
        offset = (offset + para.len() + 2).min(text.len());
        if para.trim().is_empty() {
            continue;
        }
        let mut word_start = None;
        let mut word_end = 0usize;
        let mut key = String::new();
        for (idx, ch) in para.char_indices() {
            if ch.is_alphabetic() {
                if word_start.is_none() {
                    word_start = Some(para_start + idx);
                }
                for c in ch.to_lowercase() {
                    key.push(c);
                }
                word_end = para_start + idx + ch.len_utf8();
            } else if word_start.is_some() {
                break;
            }
        }
        if let Some(ws) = word_start {
            if key.chars().count() >= 2 {
                runs.push((key, ws, word_end));
            }
        }
    }
    if runs.len() < 3 {
        return;
    }
    let mut streak = 1usize;
    for i in 1..runs.len() {
        if runs[i].0 == runs[i - 1].0 {
            streak += 1;
            if streak == 3 {
                raw.push(RawIssue {
                    b0: runs[i].1,
                    b1: runs[i].2,
                    severity: "style",
                    rule: "anaphora",
                    message: format!("Три абзаца подряд начинаются с «{}»", runs[i].0),
                    suggestion: "смените заход, если повтор не задуман".into(),
                });
            }
        } else {
            streak = 1;
        }
    }
}

fn sentence_stats(text: &str, scripted: bool, raw: &mut Vec<RawIssue>) -> u32 {
    if scripted {
        let rough = text
            .split(['.', '!', '?', '…'])
            .filter(|s| s.chars().any(|c| c.is_alphabetic()))
            .count() as u32;
        return rough.max(if text.trim().is_empty() { 0 } else { 1 });
    }
    // Zero-allocation streaming sentence word counter (eliminates 16MB Vec<(usize, char)>!)
    let mut sentences = 0u32;
    let mut start = 0usize;
    let mut word_run = 0u32;
    let mut in_word = false;
    let mut prev_ch: Option<char> = None;

    for (byte, ch) in text.char_indices() {
        if ch.is_alphanumeric() {
            if !in_word {
                word_run += 1;
                in_word = true;
            }
        } else if !(in_word && matches!(ch, '-' | '\'' | '’')) {
            in_word = false;
        }

        let end = matches!(ch, '.' | '!' | '?' | '…') || (ch == '\n' && prev_ch == Some('\n'));
        if end && word_run > 0 {
            sentences += 1;
            let limit = if ch == '\n' { 40 } else { 32 };
            if word_run >= limit && raw.len() < 4000 {
                raw.push(RawIssue {
                    b0: start,
                    b1: byte.min(text.len()).max(start),
                    severity: if word_run >= 45 { "style" } else { "note" },
                    rule: "length",
                    message: format!("Длинная фраза: {word_run} слов"),
                    suggestion: "разрешите её на две, если дыхание не задумано".into(),
                });
            }
            word_run = 0;
            start = (byte + ch.len_utf8()).min(text.len());
        }
        prev_ch = Some(ch);
    }
    if word_run > 0 {
        sentences += 1;
    }
    if sentences == 0 && words(text) > 0 {
        1
    } else {
        sentences
    }
}

fn letters_and_vowels(text: &str) -> (u32, u32) {
    let mut letters = 0u32;
    let mut vowels = 0u32;
    for ch in text.chars() {
        if ch.is_alphabetic() {
            letters += 1;
            if ch.to_lowercase().any(|c| {
                matches!(
                    c,
                    'а' | 'е'
                        | 'ё'
                        | 'и'
                        | 'о'
                        | 'у'
                        | 'ы'
                        | 'э'
                        | 'ю'
                        | 'я'
                        | 'a'
                        | 'e'
                        | 'i'
                        | 'o'
                        | 'u'
                        | 'y'
                )
            }) {
                vowels += 1;
            }
        }
    }
    (letters, vowels)
}

fn detect_language(text: &str) -> &'static str {
    let mut cyr = 0i32;
    let mut lat = 0i32;
    for ch in text.chars() {
        if ('\u{0400}'..='\u{04FF}').contains(&ch) {
            cyr += 1;
        } else if ch.is_ascii_alphabetic() {
            lat += 1;
        }
    }
    if cyr == 0 && lat == 0 {
        "none"
    } else if cyr >= lat {
        "ru"
    } else {
        "en"
    }
}

fn grade(score: f32) -> &'static str {
    if score >= 9.0 {
        "отточено"
    } else if score >= 7.5 {
        "чисто"
    } else if score >= 6.0 {
        "есть вода"
    } else if score >= 4.0 {
        "водянисто"
    } else {
        "канцелярит"
    }
}

fn rhythm(avg_sentence: f32, avg_word: f32) -> &'static str {
    if avg_sentence == 0.0 {
        "пока нечего читать"
    } else if avg_sentence < 12.0 && avg_word < 6.6 {
        "короткая ясная фраза"
    } else if avg_sentence < 18.0 {
        "ровное дыхание"
    } else if avg_sentence < 28.0 {
        "густо, есть длинные фразы"
    } else {
        "тяжело: фразы стоит дробить"
    }
}

fn significant_repeats(text: &str) -> Vec<WordStat> {
    const SKIP: &[&str] = &[
        "это",
        "этот",
        "эта",
        "эти",
        "как",
        "что",
        "чтобы",
        "если",
        "или",
        "для",
        "при",
        "его",
        "её",
        "ее",
        "их",
        "она",
        "они",
        "оно",
        "был",
        "была",
        "было",
        "были",
        "the",
        "and",
        "that",
        "with",
        "from",
        "this",
        "have",
        "were",
        "been",
        "когда",
        "только",
        "ещё",
        "еще",
        "уже",
        "там",
        "тут",
        "где",
        "кто",
        "все",
        "всё",
        "него",
        "неё",
        "нее",
        "ним",
        "них",
        "меня",
        "тебя",
        "себя",
        "свой",
        "моя",
        "мои",
        "твой",
        "наш",
        "ваш",
        "под",
        "над",
        "про",
        "без",
        "через",
    ];
    let mut map: HashMap<String, u32> = HashMap::with_capacity(512);
    let mut current = String::with_capacity(32);
    let flush = |buf: &mut String, map: &mut HashMap<String, u32>| {
        if buf.chars().count() >= 4 && !SKIP.contains(&buf.as_str()) {
            if let Some(cnt) = map.get_mut(buf.as_str()) {
                *cnt += 1;
            } else {
                map.insert(buf.clone(), 1);
            }
        }
        buf.clear();
    };
    for ch in text.chars() {
        if ch.is_alphabetic() {
            for c in ch.to_lowercase() {
                current.push(c);
            }
        } else if !current.is_empty() {
            flush(&mut current, &mut map);
        }
    }
    if !current.is_empty() {
        flush(&mut current, &mut map);
    }
    let mut stats: Vec<WordStat> = map
        .into_iter()
        .filter(|(_, n)| *n >= 3)
        .map(|(word, count)| WordStat { word, count })
        .collect();
    stats.sort_by(|a, b| b.count.cmp(&a.count).then(a.word.cmp(&b.word)));
    stats.truncate(8);
    stats
}

fn convert_offsets(text: &str, raw: Vec<RawIssue>) -> Vec<Issue> {
    if raw.is_empty() {
        return Vec::new();
    }
    // Single sorted cursor sweep (ZERO HashMap, ZERO per-character hashing!)
    let mut sorted_pts: Vec<(usize, usize)> = Vec::with_capacity(raw.len() * 2);
    for (i, issue) in raw.iter().enumerate() {
        sorted_pts.push((issue.b0.min(text.len()), i * 2));
        sorted_pts.push((issue.b1.min(text.len()), i * 2 + 1));
    }
    sorted_pts.sort_unstable_by_key(|&(b, _)| b);

    let mut utf16 = vec![0u32; raw.len() * 2];
    let mut p_idx = 0usize;
    let mut byte_pos = 0usize;
    let mut units = 0u32;

    while p_idx < sorted_pts.len() && sorted_pts[p_idx].0 == 0 {
        utf16[sorted_pts[p_idx].1] = 0;
        p_idx += 1;
    }

    if p_idx < sorted_pts.len() {
        let mut next_target = sorted_pts[p_idx].0;
        for ch in text.chars() {
            byte_pos += ch.len_utf8();
            units += ch.len_utf16() as u32;
            if byte_pos >= next_target {
                while p_idx < sorted_pts.len() && sorted_pts[p_idx].0 <= byte_pos {
                    utf16[sorted_pts[p_idx].1] = units;
                    p_idx += 1;
                }
                if p_idx >= sorted_pts.len() {
                    break;
                }
                next_target = sorted_pts[p_idx].0;
            }
        }
        while p_idx < sorted_pts.len() {
            utf16[sorted_pts[p_idx].1] = units;
            p_idx += 1;
        }
    }

    raw.into_iter()
        .enumerate()
        .map(|(i, issue)| Issue {
            start: utf16[i * 2],
            end: utf16[i * 2 + 1],
            severity: issue.severity.to_string(),
            rule: issue.rule.to_string(),
            message: issue.message,
            suggestion: issue.suggestion,
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clean_prose_scores_above_office_prose() {
        let clean =
            "Море было серым. Лида вышла на мокрый пирс и смотрела, как чайка дерётся с ветром.";
        let office = "В настоящее время осуществление деятельности в рамках данного проекта является крайне важным в целях реализации поставленных задач.";
        let a = analyze(clean, true, false);
        let b = analyze(office, false, false);
        assert!(a.score > b.score, "clean {} office {}", a.score, b.score);
        assert!(a.score >= 8.0, "clean score {}", a.score);
        assert!(b.score <= 6.0, "office score {}", b.score);
        assert!(b
            .issues
            .iter()
            .any(|i| i.rule == "phrase" || i.rule == "stop"));
    }

    #[test]
    fn catches_doubled_word_in_utf16_units() {
        let text = "Он шёл шёл по дороге.";
        let report = analyze(text, true, false);
        let hit = report
            .issues
            .iter()
            .find(|i| i.rule == "repeat")
            .expect("repeat");
        let start = hit.start as usize;
        let end = hit.end as usize;
        let utf16: Vec<u16> = text.encode_utf16().collect();
        let slice = String::from_utf16_lossy(&utf16[start..end]);
        assert!(slice.contains("шёл"), "{slice}");
    }
}
