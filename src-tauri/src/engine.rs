//! Modular trait-based multi-core Rust compute engine.
//!
//! Leverages Rust's zero-cost abstractions, zero-copy `&str` slicing, `LazyLock` SIMD automata,
//! and fearless scoped multi-threading (`std::thread::scope`) to offload heavy full-project
//! analytics and graph link extraction from the WebView UI thread.

use std::collections::HashMap;
use std::sync::LazyLock;
use std::time::Instant;

use regex::Regex;
use serde::{Deserialize, Serialize};

static WIKI_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(!?)\[\[([^\]|\r\n#]+)(?:#[^\]|\r\n]*)?(?:\|[^\]\r\n]*)?\]\]")
        .expect("wiki regex")
});

static TAG_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?:^|[\s(\[.,;:!?])#([\p{L}\p{N}_/-]{1,48})").expect("tag regex")
});

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ComputeDocInput {
    pub id: String,
    #[serde(default)]
    pub content: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RepetitionEntry {
    pub word: String,
    pub count: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DocWordCount {
    pub id: String,
    pub words: u32,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectMetricsReport {
    pub total_docs: usize,
    pub total_words: u64,
    pub total_chars: u64,
    pub dialogue_ratio: f32,
    pub avg_sentence_words: f32,
    pub short_pct: u32,
    pub medium_pct: u32,
    pub long_pct: u32,
    pub histogram: [u32; 5],
    pub top_repetitions: Vec<RepetitionEntry>,
    pub doc_word_counts: Vec<DocWordCount>,
    pub elapsed_ms: f64,
    pub worker_threads: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DocLinksResult {
    pub doc_id: String,
    pub wikilinks: Vec<String>,
    pub embeds: Vec<String>,
    pub tags: Vec<String>,
    pub words: u32,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GraphLinksBatchReport {
    pub docs: Vec<DocLinksResult>,
    pub elapsed_ms: f64,
    pub worker_threads: usize,
}

/// Polymorphic OOP kernel trait executed across CPU cores by `ParallelEngine`.
pub trait DocumentKernel<Out: Send>: Send + Sync {
    fn process(&self, doc: &ComputeDocInput) -> Out;
}

/// Reusable scoped multi-core execution engine with zero data cloning across threads.
pub struct ParallelEngine {
    max_workers: usize,
    parallel_threshold: usize,
}

impl Default for ParallelEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl ParallelEngine {
    pub fn new() -> Self {
        let cores = std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(1)
            .clamp(1, 8);
        Self {
            max_workers: cores,
            parallel_threshold: 24,
        }
    }

    pub fn worker_count_for(&self, len: usize) -> usize {
        if len < self.parallel_threshold || self.max_workers <= 1 {
            1
        } else {
            self.max_workers.min(len)
        }
    }

    /// Maps a slice of inputs across worker threads via `std::thread::scope` preserving exact order.
    pub fn execute<K, Out>(&self, docs: &[ComputeDocInput], kernel: &K) -> (Vec<Out>, usize)
    where
        K: DocumentKernel<Out>,
        Out: Send,
    {
        let workers = self.worker_count_for(docs.len());
        if workers <= 1 {
            let out = docs.iter().map(|d| kernel.process(d)).collect();
            return (out, 1);
        }

        let chunk_size = docs.len().div_ceil(workers);
        let merged = std::thread::scope(|s| {
            let mut handles = Vec::with_capacity(workers);
            for chunk in docs.chunks(chunk_size) {
                handles.push(s.spawn(move || {
                    let mut local = Vec::with_capacity(chunk.len());
                    for item in chunk {
                        local.push(kernel.process(item));
                    }
                    local
                }));
            }
            let mut out = Vec::with_capacity(docs.len());
            for h in handles {
                if let Ok(part) = h.join() {
                    out.extend(part);
                }
            }
            out
        });
        (merged, workers)
    }
}

struct PartialDocMetrics {
    id: String,
    words: u32,
    chars: u64,
    dialogue_words: u64,
    sentences: u32,
    short_sents: u32,
    med_sents: u32,
    long_sents: u32,
    histogram: [u32; 5],
    word_freq: HashMap<String, u32>,
}

#[inline]
fn is_repetition_stopword(w: &str) -> bool {
    matches!(
        w,
        "что" | "как" | "это" | "его" | "она" | "они" | "или" | "для" | "все" | "всё"
            | "так" | "ещё" | "еще" | "уже" | "при" | "про" | "без" | "под" | "над" | "был"
            | "была" | "были" | "было" | "быть" | "если" | "тоже" | "когда" | "только"
            | "потом" | "очень" | "через" | "после" | "перед" | "чтобы" | "меня" | "тебя"
            | "себя" | "этот" | "этой" | "этого" | "the" | "and" | "that" | "with" | "from"
            | "this" | "have" | "were" | "they" | "their" | "what" | "there" | "would"
            | "could" | "about" | "into" | "then" | "when" | "where" | "which" | "while"
    )
}

#[inline]
fn is_dialogue_line(trimmed: &str) -> bool {
    trimmed.starts_with('—')
        || trimmed.starts_with('–')
        || trimmed.starts_with("- ")
        || trimmed.starts_with('«')
        || trimmed.starts_with('"')
        || trimmed.starts_with('“')
}

/// Zero-copy per-document prose metrics kernel.
pub struct ProjectAnalyticsKernel;

impl DocumentKernel<PartialDocMetrics> for ProjectAnalyticsKernel {
    fn process(&self, doc: &ComputeDocInput) -> PartialDocMetrics {
        let text = doc.content.as_str();
        if text.is_empty()
            || text.starts_with("{\"version\":1,\"width\":")
            || text.contains("data:image/")
        {
            return PartialDocMetrics {
                id: doc.id.clone(),
                words: 0,
                chars: 0,
                dialogue_words: 0,
                sentences: 0,
                short_sents: 0,
                med_sents: 0,
                long_sents: 0,
                histogram: [0; 5],
                word_freq: HashMap::new(),
            };
        }
        let mut total_words = 0u32;
        let mut dialogue_words = 0u64;
        let mut sentences = 0u32;
        let mut short_sents = 0u32;
        let mut med_sents = 0u32;
        let mut long_sents = 0u32;
        let mut histogram = [0u32; 5];
        let mut word_freq: HashMap<String, u32> = HashMap::new();
        let mut scratch = String::with_capacity(32);

        // Single pass over lines for dialogue + sentence buckets + word frequency
        for line in text.lines() {
            let trimmed = line.trim();
            if trimmed.is_empty() {
                continue;
            }
            let dialogue = is_dialogue_line(trimmed);
            let mut sent_words = 0u32;

            let mut flush_sentence = |sw: &mut u32| {
                let w = *sw;
                if w == 0 {
                    return;
                }
                sentences += 1;
                if w <= 9 {
                    short_sents += 1;
                } else if w <= 22 {
                    med_sents += 1;
                } else {
                    long_sents += 1;
                }
                let bucket = if w <= 7 {
                    0
                } else if w <= 14 {
                    1
                } else if w <= 22 {
                    2
                } else if w <= 32 {
                    3
                } else {
                    4
                };
                histogram[bucket] += 1;
                *sw = 0;
            };

            for token in trimmed.split_whitespace() {
                let has_end_punct = token.ends_with(['.', '!', '?', '…']);
                let clean = token.trim_matches(|c: char| !c.is_alphanumeric());
                if !clean.is_empty() {
                    total_words += 1;
                    sent_words += 1;
                    if dialogue {
                        dialogue_words += 1;
                    }
                    // Track repetition of meaningful words (>= 4 chars)
                    let mut char_count = 0usize;
                    scratch.clear();
                    for ch in clean.chars() {
                        for lc in ch.to_lowercase() {
                            scratch.push(lc);
                            char_count += 1;
                        }
                    }
                    if char_count >= 4 && !is_repetition_stopword(scratch.as_str()) {
                        if let Some(cnt) = word_freq.get_mut(scratch.as_str()) {
                            *cnt += 1;
                        } else if word_freq.len() < 4096 {
                            word_freq.insert(scratch.clone(), 1);
                        }
                    }
                }
                if has_end_punct {
                    flush_sentence(&mut sent_words);
                }
            }
            flush_sentence(&mut sent_words);
        }

        let (_, utf8_chars, _) = crate::asm_kernels::asm_text_metrics_utf8(text);

        PartialDocMetrics {
            id: doc.id.clone(),
            words: total_words,
            chars: utf8_chars as u64,
            dialogue_words,
            sentences,
            short_sents,
            med_sents,
            long_sents,
            histogram,
            word_freq,
        }
    }
}

/// Zero-copy per-document [[wikilink]], ![[embed]], and #tag extraction kernel.
pub struct GraphLinkKernel;

impl DocumentKernel<DocLinksResult> for GraphLinkKernel {
    fn process(&self, doc: &ComputeDocInput) -> DocLinksResult {
        let text = doc.content.as_str();
        let mut wikilinks = Vec::new();
        let mut embeds = Vec::new();
        let mut tags = Vec::new();
        if text.is_empty()
            || text.starts_with("{\"version\":1,\"width\":")
            || text.contains("data:image/")
        {
            return DocLinksResult {
                doc_id: doc.id.clone(),
                wikilinks,
                embeds,
                tags,
                words: 0,
            };
        }

        if crate::asm_kernels::asm_find_subslice(text.as_bytes(), b"[[").is_some() {
            for cap in WIKI_RE.captures_iter(text) {
                let is_embed = cap.get(1).is_some_and(|m| !m.as_str().is_empty());
                if let Some(target) = cap.get(2) {
                    let trimmed = target.as_str().trim();
                    if !trimmed.is_empty() {
                        if is_embed {
                            embeds.push(trimmed.to_string());
                        } else {
                            wikilinks.push(trimmed.to_string());
                        }
                    }
                }
            }
        }
        if crate::asm_kernels::asm_find_byte(text.as_bytes(), b'#').is_some() {
            for cap in TAG_RE.captures_iter(text) {
                if let Some(tag) = cap.get(1) {
                    let t = tag.as_str().trim();
                    if !t.is_empty() && !t.starts_with('#') {
                        tags.push(t.to_string());
                    }
                }
            }
        }

        let words = crate::model::words(text);
        DocLinksResult {
            doc_id: doc.id.clone(),
            wikilinks,
            embeds,
            tags,
            words,
        }
    }
}

pub fn analyze_project_metrics(docs: &[ComputeDocInput]) -> ProjectMetricsReport {
    let t0 = Instant::now();
    let engine = ParallelEngine::new();
    let (partials, worker_threads) = engine.execute(docs, &ProjectAnalyticsKernel);

    let mut total_words = 0u64;
    let mut total_chars = 0u64;
    let mut dialogue_words = 0u64;
    let mut total_sentences = 0u32;
    let mut short_sents = 0u32;
    let mut med_sents = 0u32;
    let mut histogram = [0u32; 5];
    let mut global_freq: HashMap<String, u32> = HashMap::with_capacity(1024);
    let mut doc_word_counts = Vec::with_capacity(partials.len());

    for p in partials {
        total_words += p.words as u64;
        total_chars += p.chars;
        dialogue_words += p.dialogue_words;
        total_sentences += p.sentences;
        short_sents += p.short_sents;
        med_sents += p.med_sents;
        let _ = p.long_sents;
        for (slot, &val) in histogram.iter_mut().zip(p.histogram.iter()) {
            *slot += val;
        }
        for (w, cnt) in p.word_freq {
            *global_freq.entry(w).or_insert(0) += cnt;
        }
        doc_word_counts.push(DocWordCount {
            id: p.id,
            words: p.words,
        });
    }

    let dialogue_ratio = if total_words > 0 {
        (dialogue_words as f32 / total_words as f32).clamp(0.0, 1.0)
    } else {
        0.0
    };
    let avg_sentence_words = if total_sentences > 0 {
        total_words as f32 / total_sentences as f32
    } else {
        0.0
    };
    let (short_pct, medium_pct, long_pct) = if total_sentences > 0 {
        let s = ((short_sents as f32 / total_sentences as f32) * 100.0).round() as u32;
        let m = ((med_sents as f32 / total_sentences as f32) * 100.0).round() as u32;
        let l = 100u32.saturating_sub(s + m);
        (s, m, l)
    } else {
        (0, 0, 0)
    };

    let mut freq_vec: Vec<(String, u32)> = global_freq
        .into_iter()
        .filter(|(_, c)| *c >= 2)
        .collect();
    freq_vec.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    freq_vec.truncate(24);
    let top_repetitions = freq_vec
        .into_iter()
        .map(|(word, count)| RepetitionEntry { word, count })
        .collect();

    ProjectMetricsReport {
        total_docs: docs.len(),
        total_words,
        total_chars,
        dialogue_ratio,
        avg_sentence_words,
        short_pct,
        medium_pct,
        long_pct,
        histogram,
        top_repetitions,
        doc_word_counts,
        elapsed_ms: (t0.elapsed().as_secs_f64() * 1000.0 * 100.0).round() / 100.0,
        worker_threads,
    }
}

pub fn extract_graph_links_batch(docs: &[ComputeDocInput]) -> GraphLinksBatchReport {
    let t0 = Instant::now();
    let engine = ParallelEngine::new();
    let (results, worker_threads) = engine.execute(docs, &GraphLinkKernel);
    GraphLinksBatchReport {
        docs: results,
        elapsed_ms: (t0.elapsed().as_secs_f64() * 1000.0 * 100.0).round() / 100.0,
        worker_threads,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parallel_engine_preserves_order_and_extracts_metrics_and_links() {
        let docs: Vec<ComputeDocInput> = (0..64)
            .map(|i| ComputeDocInput {
                id: format!("doc-{i}"),
                content: format!(
                    "— Привет, Элина! — сказал герой.\nОна открыла [[Глава {}]] и ![[Карта]] #маяк #тайна.",
                    i + 1
                ),
            })
            .collect();

        let metrics = analyze_project_metrics(&docs);
        assert_eq!(metrics.total_docs, 64);
        assert!(metrics.total_words >= 64 * 10);
        assert!(metrics.dialogue_ratio > 0.2);
        assert_eq!(metrics.doc_word_counts[0].id, "doc-0");
        assert_eq!(metrics.doc_word_counts[63].id, "doc-63");

        let links = extract_graph_links_batch(&docs);
        assert_eq!(links.docs.len(), 64);
        assert_eq!(links.docs[0].wikilinks, vec!["Глава 1"]);
        assert_eq!(links.docs[0].embeds, vec!["Карта"]);
        assert_eq!(links.docs[0].tags, vec!["маяк", "тайна"]);
    }
}
