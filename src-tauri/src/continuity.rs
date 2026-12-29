//! Native multi-core Rust Story Continuity & Canon Checker.
//!
//! Offloads full-manuscript continuity checks (appearance contradictions, post-death
//! timeline reappearances, Damerau-Levenshtein name spelling drift, uncatalogued
//! recurring entities, unused canon entries, and Chapter Presence Matrix) from the
//! WebView JS thread to scoped multi-core Rust + AVX2 word counting.

use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

use regex::Regex;
use serde::Serialize;

use crate::asm_kernels;
use crate::model::{Node, NodeKind, Project};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContinuityPassage {
    pub doc_id: Option<String>,
    pub doc_title: String,
    pub value: String,
    pub quote: String,
    pub offset: usize,
    pub length: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContinuityIssue {
    pub id: String,
    pub kind: String,
    pub severity: String,
    pub entity: String,
    pub attribute: String,
    pub summary: String,
    pub first: ContinuityPassage,
    pub second: ContinuityPassage,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UncataloguedEntity {
    pub name: String,
    pub count: usize,
    pub doc_count: usize,
    pub sample_doc_id: String,
    pub sample_doc_title: String,
    pub sample_offset: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UnusedCanonEntry {
    pub id: String,
    pub name: String,
    pub kind: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DocMentionCount {
    pub doc_id: String,
    pub doc_title: String,
    pub count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EntityChapterPresence {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub color: String,
    pub total_mentions: usize,
    pub doc_mentions: Vec<DocMentionCount>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContinuityReport {
    pub issues: Vec<ContinuityIssue>,
    pub uncatalogued: Vec<UncataloguedEntity>,
    pub unused_canon: Vec<UnusedCanonEntry>,
    pub presence: Vec<EntityChapterPresence>,
    pub scanned_docs: usize,
    pub scanned_words: usize,
}

struct TraitGroup {
    canonical: &'static str,
    re: Regex,
}

fn compile_wb(inner: &str) -> Regex {
    Regex::new(&format!(r"(?iu)(?:^|[^\p{{L}}\p{{N}}])(?:{inner})(?:$|[^\p{{L}}\p{{N}}])"))
        .expect("valid continuity regex")
}

static EYE_GROUPS: LazyLock<Vec<TraitGroup>> = LazyLock::new(|| {
    vec![
        TraitGroup { canonical: "голубые / синие", re: compile_wb(r"голуб\p{L}*|син\p{L}*|лазур\p{L}*|blue|azure|sapphire") },
        TraitGroup { canonical: "зелёные", re: compile_wb(r"зел[её]н\p{L}*|изумруд\p{L}*|green|emerald") },
        TraitGroup { canonical: "карие / коричневые", re: compile_wb(r"кар\p{L}*|коричнев\p{L}*|орехов\p{L}*|brown|hazel") },
        TraitGroup { canonical: "серые", re: compile_wb(r"сер\p{L}*|стальн\p{L}*|gr[ae]y|steel") },
        TraitGroup { canonical: "чёрные", re: compile_wb(r"ч[её]рн\p{L}*|угольн\p{L}*|black|onyx|ebony") },
        TraitGroup { canonical: "янтарные / жёлтые", re: compile_wb(r"янтар\p{L}*|ж[её]лт\p{L}*|золот\p{L}*|amber|golden|yellow") },
        TraitGroup { canonical: "фиолетовые", re: compile_wb(r"фиолет\p{L}*|лилов\p{L}*|violet|purple") },
        TraitGroup { canonical: "красные / алые", re: compile_wb(r"красн\p{L}*|ал\p{L}*|багров\p{L}*|red|crimson") },
    ]
});

static HAIR_GROUPS: LazyLock<Vec<TraitGroup>> = LazyLock::new(|| {
    vec![
        TraitGroup { canonical: "рыжие", re: compile_wb(r"рыж\p{L}*|медн\p{L}*|огненн\p{L}*|red|ginger|auburn|copper") },
        TraitGroup { canonical: "светлые / блондин", re: compile_wb(r"светл\p{L}*|блондин\p{L}*|белокур\p{L}*|золот\p{L}*|blond\p{L}*|fair|golden") },
        TraitGroup { canonical: "чёрные / тёмные", re: compile_wb(r"ч[её]рн\p{L}*|т[её]мн\p{L}*|смоль\p{L}*|брюнет\p{L}*|воронов\p{L}*|black|raven|jet") },
        TraitGroup { canonical: "каштановые", re: compile_wb(r"каштан\p{L}*|коричнев\p{L}*|шатен\p{L}*|brown|chestnut|brunette") },
        TraitGroup { canonical: "седые / белые", re: compile_wb(r"сед\p{L}*|бел\p{L}*|серебр\p{L}*|пепельн\p{L}*|silver|white|gr[ae]y") },
        TraitGroup { canonical: "русые", re: compile_wb(r"рус\p{L}*|sandy|ash") },
    ]
});

static EYE_CUE: LazyLock<Regex> = LazyLock::new(|| compile_wb(r"глаз\p{L}*|взгляд\p{L}*|радужк\p{L}*|eyes?|iris"));
static HAIR_CUE: LazyLock<Regex> = LazyLock::new(|| compile_wb(r"волос\p{L}*|локон\p{L}*|пряд\p{L}*|кос[ауы]|шевелюр\p{L}*|hair|locks?"));
static DEATH_VERBS: LazyLock<Regex> = LazyLock::new(|| {
    compile_wb(r"погиб(?:ла|ли|ло)?|умер(?:ла|ли|ло)?|скончал(?:ся|ась|ись)|был\s+убит|была\s+убита|пал\s+замертво|пала\s+замертво|испустил(?:а)?\s+дух|died|was\s+killed|perished|fell\s+dead")
});
static DEATH_NEGATION: LazyLock<Regex> = LazyLock::new(|| {
    compile_wb(r"не\s+погиб|не\s+умер|едва\s+не|чуть\s+не|почти|если\s+бы|мог\s+бы|могла\s+бы|думал|боял|снился|приснил|слух|якобы|выжил|not\s+die|almost\s+died|nearly\s+died|would\s+die|could\s+die|if\s+he\s+died|if\s+she\s+died")
});
static FLASHBACK_CUE: LazyLock<Regex> = LazyLock::new(|| {
    compile_wb(r"воспоминан\p{L}*|вспомнил\p{L}*|флешбэк\p{L}*|много\s+лет\s+назад|в\s+прошлом|когда-то\s+давно|тогда,\s+в|flashback|years\s+ago|remembered|memory\s+of|back\s+when")
});
static ALIVE_ACTION_VERBS: LazyLock<Regex> = LazyLock::new(|| {
    compile_wb(r"сказал(?:а)?|ответил(?:а)?|вош[её]л|вошла|подош[её]л|подошла|улыбнул(?:ся|ась)|крикнул(?:а)?|прошептал(?:а)?|взял(?:а)?|посмотрел(?:а)?|said|replied|walked|entered|smiled|whispered|shouted|grabbed|looked")
});
static MID_PROPER_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?:[\p{Ll},;—–-]\s+)(\p{Lu}\p{Ll}{3,})").expect("mid proper regex")
});

static STOP_PROPER: LazyLock<HashSet<&'static str>> = LazyLock::new(|| {
    HashSet::from([
        "он", "она", "они", "оно", "мы", "вы", "ты", "его", "её", "их", "это", "эта", "эти", "этот",
        "как", "что", "кто", "где", "когда", "почему", "зачем", "потом", "затем", "теперь", "сейчас",
        "вдруг", "тогда", "здесь", "там", "туда", "сюда", "даже", "если", "хотя", "пока", "после",
        "перед", "между", "через", "всё", "все", "весь", "вся", "нет", "да", "ну", "вот",
        "так", "уже", "ещё", "еще", "только", "очень", "глава", "часть", "сцена", "акт", "пролог",
        "эпилог", "день", "ночь", "утро", "вечер", "зима", "весна", "лето", "осень", "январь",
        "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь",
        "ноябрь", "декабрь", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота", "воскресенье",
        "the", "and", "but", "for", "nor", "yet", "she", "his", "her", "they", "them", "their", "this",
        "that", "these", "those", "there", "here", "when", "where", "while", "what", "which", "who",
        "why", "how", "then", "now", "after", "before", "into", "from", "with", "without", "under",
        "over", "chapter", "scene", "part", "act", "prologue", "epilogue", "monday", "tuesday",
        "wednesday", "thursday", "friday", "saturday", "sunday", "january", "february", "march",
        "april", "june", "july", "august", "september", "october", "november", "december",
    ])
});

struct ProseDoc<'a> {
    id: &'a str,
    title: String,
    synopsis: &'a str,
    text: &'a str,
    lower: String,
}

fn collect_prose_docs<'a>(nodes: &'a [Node], out: &mut Vec<ProseDoc<'a>>) {
    for n in nodes {
        if matches!(n.kind, NodeKind::Document) {
            let ext = n.file_ext.to_ascii_lowercase();
            let mk = n.media_kind.as_str();
            let is_non_prose = matches!(
                mk,
                "image" | "audio" | "video" | "pdf" | "binary" | "artboard"
            ) || ext == "canvas";
            if !is_non_prose && !n.content.trim().is_empty() {
                let title = if n.title.trim().is_empty() {
                    "Без названия".to_string()
                } else {
                    n.title.clone()
                };
                out.push(ProseDoc {
                    id: &n.id,
                    title,
                    synopsis: &n.synopsis,
                    text: &n.content,
                    lower: String::new(),
                });
            }
        }
        if !n.children.is_empty() {
            collect_prose_docs(&n.children, out);
        }
    }
}

fn build_name_regex(name: &str) -> Option<Regex> {
    let clean = name.trim();
    if clean.chars().count() < 2 {
        return None;
    }
    let tokens: Vec<&str> = clean.split_whitespace().collect();
    let last = *tokens.last()?;
    let is_cyr = last
        .chars()
        .all(|c| ('\u{0400}'..='\u{04FF}').contains(&c) || c == '-');
    let mut pattern = tokens
        .iter()
        .map(|t| regex::escape(t))
        .collect::<Vec<_>>()
        .join(r"\s+");
    if is_cyr && last.chars().count() >= 4 {
        let stem = last.trim_end_matches(|c: char| {
            matches!(
                c.to_lowercase().next().unwrap_or(c),
                'а' | 'я' | 'о' | 'е' | 'ё' | 'у' | 'ю' | 'ы' | 'и' | 'ь'
            )
        });
        if stem.chars().count() >= 3 {
            let prefix = tokens[..tokens.len() - 1]
                .iter()
                .map(|t| regex::escape(t))
                .collect::<Vec<_>>()
                .join(r"\s+");
            pattern = if prefix.is_empty() {
                format!(r"{}[а-яёА-ЯЁ]{{0,3}}", regex::escape(stem))
            } else {
                format!(r"{prefix}\s+{}[а-яёА-ЯЁ]{{0,3}}", regex::escape(stem))
            };
        }
    }
    Regex::new(&format!(r"(?iu)(?:^|[^\p{{L}}\p{{N}}])({pattern})(?:$|[^\p{{L}}\p{{N}}])")).ok()
}

#[derive(Clone)]
struct SentSpan<'a> {
    text: &'a str,
    u16_start: usize,
    u16_len: usize,
}

fn split_sentences_u16(text: &str) -> Vec<SentSpan<'_>> {
    let mut out = Vec::new();
    let mut start_b = 0usize;
    let mut start_u16 = 0usize;
    let mut cur_u16 = 0usize;

    let mut iter = text.char_indices().peekable();
    while let Some((_idx, ch)) = iter.next() {
        cur_u16 += ch.len_utf16();
        if matches!(ch, '.' | '!' | '?' | '\n') {
            while let Some(&(_, nc)) = iter.peek() {
                if matches!(nc, '.' | '!' | '?') {
                    cur_u16 += nc.len_utf16();
                    iter.next();
                } else {
                    break;
                }
            }
            let end_b = iter.peek().map(|&(ni, _)| ni).unwrap_or(text.len());
            emit_trimmed(&text[start_b..end_b], start_u16, &mut out);
            start_b = end_b;
            start_u16 = cur_u16;
        }
    }
    if start_b < text.len() {
        emit_trimmed(&text[start_b..], start_u16, &mut out);
    }
    out
}

fn emit_trimmed<'a>(raw: &'a str, raw_u16_start: usize, out: &mut Vec<SentSpan<'a>>) {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return;
    }
    let lead_bytes = raw.len() - raw.trim_start().len();
    let lead_u16: usize = raw[..lead_bytes].chars().map(|c| c.len_utf16()).sum();
    let trim_u16: usize = trimmed.chars().map(|c| c.len_utf16()).sum();
    out.push(SentSpan {
        text: trimmed,
        u16_start: raw_u16_start + lead_u16,
        u16_len: trim_u16,
    });
}

fn detect_trait_color(sentence: &str, cue: &Regex, groups: &[TraitGroup]) -> Option<&'static str> {
    if !cue.is_match(sentence) {
        return None;
    }
    for g in groups {
        if g.re.is_match(sentence) {
            return Some(g.canonical);
        }
    }
    None
}

fn count_re_matches(re: &Regex, text: &str) -> usize {
    let mut cnt = 0usize;
    let mut pos = 0usize;
    while pos < text.len() {
        let Some(caps) = re.captures(&text[pos..]) else {
            break;
        };
        let m = caps.get(1).unwrap_or_else(|| caps.get(0).unwrap());
        cnt += 1;
        pos += m.end().max(1);
    }
    cnt
}

fn clip_chars(s: &str, max_chars: usize) -> String {
    s.chars().take(max_chars).collect()
}

fn damerau_distance_1_or_2(a: &str, b: &str) -> usize {
    let ac: Vec<char> = a.chars().collect();
    let bc: Vec<char> = b.chars().collect();
    let la = ac.len();
    let lb = bc.len();
    if la.abs_diff(lb) > 2 {
        return 3;
    }
    let w = lb + 1;
    let mut dp = vec![0usize; (la + 1) * w];
    for i in 0..=la {
        dp[i * w] = i;
    }
    for (j, slot) in dp.iter_mut().enumerate().take(lb + 1) {
        *slot = j;
    }
    for i in 1..=la {
        for j in 1..=lb {
            let cost = usize::from(ac[i - 1] != bc[j - 1]);
            let mut val = (dp[(i - 1) * w + j] + 1)
                .min(dp[i * w + (j - 1)] + 1)
                .min(dp[(i - 1) * w + (j - 1)] + cost);
            if i > 1 && j > 1 && ac[i - 1] == bc[j - 2] && ac[i - 2] == bc[j - 1] {
                val = val.min(dp[(i - 2) * w + (j - 2)] + 1);
            }
            dp[i * w + j] = val;
        }
    }
    dp[la * w + lb]
}

fn strip_ru_inflection(s: &str) -> &str {
    const SUFFIXES: &[&str] = &[
        "ами", "ями", "ого", "его", "ому", "ему", "ыми", "ими",
        "ов", "ев", "ей", "ам", "ям", "ах", "ях", "ом", "ем", "ой",
        "а", "я", "у", "ю", "е", "и", "ы", "о", "ь",
    ];
    for suf in SUFFIXES {
        if let Some(stem) = s.strip_suffix(suf) {
            return stem;
        }
    }
    s
}

fn is_likely_ru_inflection_pair(a: &str, b: &str) -> bool {
    let sa = strip_ru_inflection(a);
    let sb = strip_ru_inflection(b);
    sa.chars().count() >= 3 && sa == sb
}

struct ProperEntry {
    canonical: String,
    count: usize,
    docs: HashSet<String>,
    sample_doc_id: String,
    sample_doc_title: String,
    sample_offset: usize,
    sample_quote: String,
}

fn scan_doc_proper_nouns(doc: &ProseDoc<'_>) -> HashMap<String, ProperEntry> {
    let mut map: HashMap<String, ProperEntry> = HashMap::new();
    for caps in MID_PROPER_RE.captures_iter(doc.text) {
        let Some(m) = caps.get(1) else { continue };
        let word = m.as_str();
        let lower = word.to_lowercase();
        if STOP_PROPER.contains(lower.as_str()) {
            continue;
        }
        if let Some(cur) = map.get_mut(&lower) {
            cur.count += 1;
            cur.docs.insert(doc.id.to_string());
        } else {
            let word_b = m.start();
            let u16_off: usize = doc.text[..word_b].chars().map(|c| c.len_utf16()).sum();
            let q_start = doc.text[..word_b]
                .char_indices()
                .rev()
                .nth(39)
                .map(|(i, _)| i)
                .unwrap_or(0);
            let q_end = doc.text[m.end()..]
                .char_indices()
                .nth(50)
                .map(|(i, _)| m.end() + i)
                .unwrap_or(doc.text.len());
            let quote = doc.text[q_start..q_end]
                .split_whitespace()
                .collect::<Vec<_>>()
                .join(" ");
            let mut docs_set = HashSet::new();
            docs_set.insert(doc.id.to_string());
            map.insert(
                lower,
                ProperEntry {
                    canonical: word.to_string(),
                    count: 1,
                    docs: docs_set,
                    sample_doc_id: doc.id.to_string(),
                    sample_doc_title: doc.title.clone(),
                    sample_offset: u16_off,
                    sample_quote: quote,
                },
            );
        }
    }
    map
}

/// Runs the complete Story Continuity & Canon analysis natively in Rust across CPU cores.
pub fn analyze_project_continuity_native(project: &Project) -> ContinuityReport {
    let mut docs = Vec::new();
    collect_prose_docs(&project.binder, &mut docs);

    // Parallel AVX2 word count + lowercase preparation + mid-sentence proper noun scan!
    let workers = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(1)
        .clamp(1, 8);

    let total_docs = docs.len();
    let (scanned_words, prop_maps): (usize, Vec<HashMap<String, ProperEntry>>) =
        if total_docs >= 16 && workers > 1 {
            let chunk = total_docs.div_ceil(workers);
            std::thread::scope(|s| {
                let mut handles = Vec::new();
                for slice in docs.chunks_mut(chunk) {
                    handles.push(s.spawn(move || {
                        let mut wc = 0usize;
                        let mut local_maps = Vec::with_capacity(slice.len());
                        for d in slice.iter_mut() {
                            wc += asm_kernels::asm_count_words_utf8(d.text) as usize;
                            d.lower = d.text.to_lowercase();
                            local_maps.push(scan_doc_proper_nouns(d));
                        }
                        (wc, local_maps)
                    }));
                }
                let mut total_w = 0usize;
                let mut all_maps = Vec::with_capacity(total_docs);
                for h in handles {
                    let (w, ms) = h.join().unwrap_or((0, Vec::new()));
                    total_w += w;
                    all_maps.extend(ms);
                }
                (total_w, all_maps)
            })
        } else {
            let mut total_w = 0usize;
            let mut all_maps = Vec::with_capacity(docs.len());
            for d in &mut docs {
                total_w += asm_kernels::asm_count_words_utf8(d.text) as usize;
                d.lower = d.text.to_lowercase();
                all_maps.push(scan_doc_proper_nouns(d));
            }
            (total_w, all_maps)
        };

    let mut issues: Vec<ContinuityIssue> = Vec::new();
    let mut unused_canon: Vec<UnusedCanonEntry> = Vec::new();
    let mut presence: Vec<EntityChapterPresence> = Vec::new();

    // 1. Register known canon names & stems
    let mut canon_names_lower: HashSet<String> = HashSet::new();
    let mut canon_stems_lower: HashSet<String> = HashSet::new();
    let mut register_canon = |raw: &str| {
        let clean = raw.trim().to_lowercase();
        if clean.is_empty() {
            return;
        }
        canon_names_lower.insert(clean.clone());
        for part in clean.split_whitespace() {
            if part.chars().count() >= 3 {
                canon_names_lower.insert(part.to_string());
                let st = part.trim_end_matches(|c: char| {
                    matches!(c, 'а' | 'я' | 'о' | 'е' | 'ё' | 'у' | 'ю' | 'ы' | 'и' | 'ь')
                });
                if st.chars().count() >= 3 {
                    canon_stems_lower.insert(st.to_string());
                }
            }
        }
    };
    for ch in &project.characters {
        register_canon(&ch.name);
    }
    for pl in &project.places {
        register_canon(&pl.name);
    }
    for ar in &project.artifacts {
        register_canon(&ar.name);
    }

    // Lazy sentence cache per doc
    let mut sent_cache: Vec<Option<Vec<SentSpan<'_>>>> = vec![None; docs.len()];

    // 2. Character traits, timeline death & chapter presence
    for ch in &project.characters {
        let Some(re) = build_name_regex(&ch.name) else {
            continue;
        };
        let quick_needle: String = {
            let first = ch.name.split_whitespace().next().unwrap_or("").to_lowercase();
            let cnt = first.chars().count();
            if cnt >= 4 {
                first.chars().take(cnt - 1).collect()
            } else {
                first
            }
        };

        let mut total_mentions = 0usize;
        let mut doc_mentions: Vec<DocMentionCount> = Vec::new();
        let mut eye_sightings: Vec<ContinuityPassage> = Vec::new();
        let mut hair_sightings: Vec<ContinuityPassage> = Vec::new();
        let mut first_death: Option<(usize, ContinuityPassage)> = None;
        let mut alive_after_death: Option<ContinuityPassage> = None;

        let bible_text = format!("{} {}", ch.appearance, ch.notes);
        let bible_trim = bible_text.trim();
        if !bible_trim.is_empty() {
            if let Some(eye) = detect_trait_color(bible_trim, &EYE_CUE, &EYE_GROUPS) {
                eye_sightings.push(ContinuityPassage {
                    doc_id: None,
                    doc_title: "Карточка персонажа".into(),
                    value: eye.into(),
                    quote: clip_chars(bible_trim, 140),
                    offset: 0,
                    length: 0,
                });
            }
            if let Some(hair) = detect_trait_color(bible_trim, &HAIR_CUE, &HAIR_GROUPS) {
                hair_sightings.push(ContinuityPassage {
                    doc_id: None,
                    doc_title: "Карточка персонажа".into(),
                    value: hair.into(),
                    quote: clip_chars(bible_trim, 140),
                    offset: 0,
                    length: 0,
                });
            }
        }

        for (doc_idx, doc) in docs.iter().enumerate() {
            if quick_needle.chars().count() >= 2 && !doc.lower.contains(&quick_needle) {
                continue;
            }
            if sent_cache[doc_idx].is_none() {
                sent_cache[doc_idx] = Some(split_sentences_u16(doc.text));
            }
            let sentences = sent_cache[doc_idx].as_ref().unwrap();
            let is_flashback_doc =
                FLASHBACK_CUE.is_match(&doc.title) || FLASHBACK_CUE.is_match(doc.synopsis);
            let mut doc_count = 0usize;

            for sent in sentences {
                let hit_cnt = count_re_matches(&re, sent.text);
                if hit_cnt == 0 {
                    continue;
                }
                doc_count += hit_cnt;

                if let Some(eye) = detect_trait_color(sent.text, &EYE_CUE, &EYE_GROUPS) {
                    eye_sightings.push(ContinuityPassage {
                        doc_id: Some(doc.id.to_string()),
                        doc_title: doc.title.clone(),
                        value: eye.into(),
                        quote: clip_chars(sent.text, 160),
                        offset: sent.u16_start,
                        length: sent.u16_len,
                    });
                }
                if let Some(hair) = detect_trait_color(sent.text, &HAIR_CUE, &HAIR_GROUPS) {
                    hair_sightings.push(ContinuityPassage {
                        doc_id: Some(doc.id.to_string()),
                        doc_title: doc.title.clone(),
                        value: hair.into(),
                        quote: clip_chars(sent.text, 160),
                        offset: sent.u16_start,
                        length: sent.u16_len,
                    });
                }

                if first_death.is_none()
                    && !is_flashback_doc
                    && DEATH_VERBS.is_match(sent.text)
                    && !DEATH_NEGATION.is_match(sent.text)
                    && !FLASHBACK_CUE.is_match(sent.text)
                {
                    first_death = Some((
                        doc_idx,
                        ContinuityPassage {
                            doc_id: Some(doc.id.to_string()),
                            doc_title: doc.title.clone(),
                            value: "Погиб / умер".into(),
                            quote: clip_chars(sent.text, 160),
                            offset: sent.u16_start,
                            length: sent.u16_len,
                        },
                    ));
                } else if let Some((death_doc_idx, _)) = &first_death {
                    if alive_after_death.is_none()
                        && doc_idx > *death_doc_idx
                        && !is_flashback_doc
                        && !FLASHBACK_CUE.is_match(sent.text)
                        && ALIVE_ACTION_VERBS.is_match(sent.text)
                    {
                        alive_after_death = Some(ContinuityPassage {
                            doc_id: Some(doc.id.to_string()),
                            doc_title: doc.title.clone(),
                            value: "Действует позже в сюжете".into(),
                            quote: clip_chars(sent.text, 160),
                            offset: sent.u16_start,
                            length: sent.u16_len,
                        });
                    }
                }
            }

            if doc_count > 0 {
                total_mentions += doc_count;
                doc_mentions.push(DocMentionCount {
                    doc_id: doc.id.to_string(),
                    doc_title: doc.title.clone(),
                    count: doc_count,
                });
            }
        }

        let mut emit_trait = |sightings: &[ContinuityPassage], attr_label: &str, key: &str| {
            if sightings.len() < 2 {
                return;
            }
            let first = &sightings[0];
            if let Some(conflict) = sightings.iter().find(|s| s.value != first.value) {
                issues.push(ContinuityIssue {
                    id: format!("trait:{}:{key}", ch.id),
                    kind: "trait-conflict".into(),
                    severity: "high".into(),
                    entity: ch.name.clone(),
                    attribute: attr_label.into(),
                    summary: format!(
                        "{}: противоречие в описании ({}: «{}» vs «{}»)",
                        ch.name,
                        attr_label.to_lowercase(),
                        first.value,
                        conflict.value
                    ),
                    first: first.clone(),
                    second: conflict.clone(),
                });
            }
        };
        emit_trait(&eye_sightings, "Цвет глаз", "eyes");
        emit_trait(&hair_sightings, "Цвет волос", "hair");

        if let (Some((_, death_p)), Some(alive_p)) = (first_death, alive_after_death) {
            issues.push(ContinuityIssue {
                id: format!("death:{}", ch.id),
                kind: "timeline-death".into(),
                severity: "high".into(),
                entity: ch.name.clone(),
                attribute: "Хронология".into(),
                summary: format!(
                    "{}: персонаж погибает в «{}», но активно действует позже в «{}»",
                    ch.name, death_p.doc_title, alive_p.doc_title
                ),
                first: death_p,
                second: alive_p,
            });
        }

        if total_mentions == 0 {
            unused_canon.push(UnusedCanonEntry {
                id: ch.id.clone(),
                name: ch.name.clone(),
                kind: "character".into(),
            });
        } else {
            presence.push(EntityChapterPresence {
                id: ch.id.clone(),
                name: ch.name.clone(),
                kind: "character".into(),
                color: if ch.color.is_empty() { "#d97706".into() } else { ch.color.clone() },
                total_mentions,
                doc_mentions,
            });
        }
    }

    // 3. Places & Artifacts (prefiltered via fast substring check on lowercased doc text)
    let stem_prefilter = |name: &str| -> Option<String> {
        let low = name.trim().to_lowercase();
        let first_word = low.split_whitespace().next().unwrap_or("");
        let chars: Vec<char> = first_word.chars().collect();
        if chars.len() >= 4 {
            Some(chars[..chars.len().saturating_sub(2).max(3)].iter().collect())
        } else if !first_word.is_empty() {
            Some(first_word.to_string())
        } else {
            None
        }
    };
    for pl in &project.places {
        let Some(re) = build_name_regex(&pl.name) else { continue };
        let needle = stem_prefilter(&pl.name);
        let mut total = 0usize;
        let mut doc_mentions = Vec::new();
        for doc in &docs {
            if let Some(ref n) = needle {
                if !doc.lower.contains(n.as_str()) {
                    continue;
                }
            }
            let cnt = count_re_matches(&re, doc.text);
            if cnt > 0 {
                total += cnt;
                doc_mentions.push(DocMentionCount {
                    doc_id: doc.id.to_string(),
                    doc_title: doc.title.clone(),
                    count: cnt,
                });
            }
        }
        if total == 0 {
            unused_canon.push(UnusedCanonEntry { id: pl.id.clone(), name: pl.name.clone(), kind: "place".into() });
        } else {
            presence.push(EntityChapterPresence {
                id: pl.id.clone(),
                name: pl.name.clone(),
                kind: "place".into(),
                color: "#0891b2".into(),
                total_mentions: total,
                doc_mentions,
            });
        }
    }
    for ar in &project.artifacts {
        let Some(re) = build_name_regex(&ar.name) else { continue };
        let needle = stem_prefilter(&ar.name);
        let mut total = 0usize;
        let mut doc_mentions = Vec::new();
        for doc in &docs {
            if let Some(ref n) = needle {
                if !doc.lower.contains(n.as_str()) {
                    continue;
                }
            }
            let cnt = count_re_matches(&re, doc.text);
            if cnt > 0 {
                total += cnt;
                doc_mentions.push(DocMentionCount {
                    doc_id: doc.id.to_string(),
                    doc_title: doc.title.clone(),
                    count: cnt,
                });
            }
        }
        if total == 0 {
            unused_canon.push(UnusedCanonEntry { id: ar.id.clone(), name: ar.name.clone(), kind: "artifact".into() });
        } else {
            presence.push(EntityChapterPresence {
                id: ar.id.clone(),
                name: ar.name.clone(),
                kind: "artifact".into(),
                color: "#8b5cf6".into(),
                total_mentions: total,
                doc_mentions,
            });
        }
    }

    // 4. Merge per-doc proper nouns -> detect name spelling drift & uncatalogued recurring names
    let mut prop_map: HashMap<String, ProperEntry> = HashMap::new();
    for dm in prop_maps {
        for (lower, entry) in dm {
            if let Some(cur) = prop_map.get_mut(&lower) {
                cur.count += entry.count;
                cur.docs.extend(entry.docs);
            } else {
                prop_map.insert(lower, entry);
            }
        }
    }
    let mut prop_list: Vec<(String, ProperEntry)> = prop_map.into_iter().collect();
    prop_list.sort_by(|a, b| b.1.count.cmp(&a.1.count).then_with(|| a.0.cmp(&b.0)));
    prop_list.truncate(120);

    let mut flagged_pairs: HashSet<String> = HashSet::new();
    for i in 0..prop_list.len() {
        let (la, a) = &prop_list[i];
        if la.chars().count() < 5 {
            continue;
        }
        let first_a = la.chars().next();
        for (lb, b) in prop_list.iter().skip(i + 1) {
            if lb.chars().count() < 5 || lb.chars().next() != first_a {
                continue;
            }
            if is_likely_ru_inflection_pair(la, lb) {
                continue;
            }
            if damerau_distance_1_or_2(la, lb) == 1 {
                let pair_key = if la < lb {
                    format!("{la}::{lb}")
                } else {
                    format!("{lb}::{la}")
                };
                if !flagged_pairs.insert(pair_key.clone()) {
                    continue;
                }
                issues.push(ContinuityIssue {
                    id: format!("drift:{pair_key}"),
                    kind: "name-drift".into(),
                    severity: "medium".into(),
                    entity: format!("{} / {}", a.canonical, b.canonical),
                    attribute: "Написание имени".into(),
                    summary: format!(
                        "Возможное расхождение в написании имени: «{}» ({}×) и «{}» ({}×)",
                        a.canonical, a.count, b.canonical, b.count
                    ),
                    first: ContinuityPassage {
                        doc_id: Some(a.sample_doc_id.clone()),
                        doc_title: a.sample_doc_title.clone(),
                        value: format!("{} ({}×)", a.canonical, a.count),
                        quote: a.sample_quote.clone(),
                        offset: a.sample_offset,
                        length: a.canonical.chars().map(|c| c.len_utf16()).sum(),
                    },
                    second: ContinuityPassage {
                        doc_id: Some(b.sample_doc_id.clone()),
                        doc_title: b.sample_doc_title.clone(),
                        value: format!("{} ({}×)", b.canonical, b.count),
                        quote: b.sample_quote.clone(),
                        offset: b.sample_offset,
                        length: b.canonical.chars().map(|c| c.len_utf16()).sum(),
                    },
                });
            }
        }
    }

    let mut uncatalogued = Vec::new();
    for (lower, info) in &prop_list {
        if info.count < 3 {
            continue;
        }
        let stem = lower.trim_end_matches(|c: char| {
            matches!(c, 'а' | 'я' | 'о' | 'е' | 'ё' | 'у' | 'ю' | 'ы' | 'и' | 'ь')
        });
        if canon_names_lower.contains(lower)
            || (stem.chars().count() >= 3 && canon_stems_lower.contains(stem))
        {
            continue;
        }
        uncatalogued.push(UncataloguedEntity {
            name: info.canonical.clone(),
            count: info.count,
            doc_count: info.docs.len(),
            sample_doc_id: info.sample_doc_id.clone(),
            sample_doc_title: info.sample_doc_title.clone(),
            sample_offset: info.sample_offset,
        });
        if uncatalogued.len() >= 16 {
            break;
        }
    }

    presence.sort_by_key(|b| std::cmp::Reverse(b.total_mentions));

    ContinuityReport {
        issues,
        uncatalogued,
        unused_canon,
        presence,
        scanned_docs: docs.len(),
        scanned_words,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{Character, DocType, Status};

    fn make_doc(id: &str, title: &str, content: &str) -> Node {
        Node {
            id: id.into(),
            title: title.into(),
            kind: NodeKind::Document,
            doc_type: DocType::Prose,
            status: Status::Draft,
            content: content.into(),
            ..Node::default()
        }
    }

    #[test]
    fn detects_eye_conflict_post_death_name_drift_and_uncatalogued_entities() {
        let mut p = Project {
            title: "Test Novel".into(),
            author: "Vestevi".into(),
            ..Project::default()
        };
        p.binder = vec![
            make_doc(
                "d1",
                "Глава 1",
                "В тумане Маркус прищурил карие глаза и взглянул на древний замок. Рядом старый Виктор погиб на мосту под стрелами. В письме упоминался Алессандро, а позже стражник снова назвал Алессандро и крикнул Алессандро.",
            ),
            make_doc(
                "d2",
                "Глава 2",
                "На следующее утро Виктор вошёл в таверну и спокойно сказал пару слов. Тем временем на площади все обсуждали Алесандро.",
            ),
        ];
        p.characters = vec![
            Character {
                id: "ch1".into(),
                name: "Маркус".into(),
                role: "Герой".into(),
                pronouns: "он/его".into(),
                goal: String::new(),
                need: String::new(),
                flaw: String::new(),
                fear: String::new(),
                arc: String::new(),
                appearance: "Высокий мужчина, у него зелёные глаза и тёмные волосы.".into(),
                voice: String::new(),
                backstory: String::new(),
                relations: String::new(),
                notes: String::new(),
                color: "#d97706".into(),
            },
            Character {
                id: "ch2".into(),
                name: "Виктор".into(),
                role: "Наставник".into(),
                pronouns: "он/его".into(),
                goal: String::new(),
                need: String::new(),
                flaw: String::new(),
                fear: String::new(),
                arc: String::new(),
                appearance: String::new(),
                voice: String::new(),
                backstory: String::new(),
                relations: String::new(),
                notes: String::new(),
                color: "#3b82f6".into(),
            },
            Character {
                id: "ch3".into(),
                name: "Забытый Страж".into(),
                role: "Второстепенный".into(),
                pronouns: String::new(),
                goal: String::new(),
                need: String::new(),
                flaw: String::new(),
                fear: String::new(),
                arc: String::new(),
                appearance: String::new(),
                voice: String::new(),
                backstory: String::new(),
                relations: String::new(),
                notes: String::new(),
                color: "#10b981".into(),
            },
        ];

        let report = analyze_project_continuity_native(&p);
        let eye = report
            .issues
            .iter()
            .find(|i| i.kind == "trait-conflict" && i.entity == "Маркус")
            .expect("eye color conflict");
        assert_eq!(eye.first.value, "зелёные");
        assert_eq!(eye.second.value, "карие / коричневые");

        assert!(report
            .issues
            .iter()
            .any(|i| i.kind == "timeline-death" && i.entity == "Виктор"));
        assert!(report.issues.iter().any(|i| i.kind == "name-drift"));
        let uncat = report
            .uncatalogued
            .iter()
            .find(|u| u.name == "Алессандро")
            .expect("uncatalogued Алессандро");
        assert_eq!(uncat.count, 3);
        assert!(report.unused_canon.iter().any(|u| u.name == "Забытый Страж"));
    }
}
