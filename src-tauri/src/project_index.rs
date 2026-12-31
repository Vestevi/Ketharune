//! Stateful, incremental, hardware-CRC32C-cached native Rust Project Index.
//!
//! Offloads Markdown heading extraction, [[wikilink]] / ![[embed]] / #tag parsing,
//! backlink discovery, tag tree aggregation, and instant 10,000+ doc Quick-Switcher
//! fuzzy/prefix ranking onto Rust + AVX2/SSE4.2 inline assembly kernels.

use std::collections::{HashMap, HashSet};
use std::sync::{LazyLock, Mutex, OnceLock};
use std::time::Instant;

use regex::Regex;
use serde::{Deserialize, Serialize};

use crate::asm_kernels;
use crate::engine::DocLinksResult;

static WIKI_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(!?)\[\[([^\]|\r\n#]+)(?:#[^\]|\r\n]*)?(?:\|[^\]\r\n]*)?\]\]")
        .expect("index wiki regex")
});

static TAG_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?:^|[\s(\[.,;:!?])#([\p{L}\p{N}_/-]{1,48})").expect("index tag regex")
});

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IndexDocInput {
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub content: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub synopsis: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HeadingEntry {
    pub level: u8,
    pub text: String,
    pub offset: usize,
    pub words_in_section: u32,
}

#[derive(Debug, Clone)]
struct IndexedDoc {
    id: String,
    crc: u64,
    title: String,
    title_lower: String,
    norm_title: String,
    content_lower: String,
    synopsis_lower: String,
    meta_tags: Vec<String>,
    inline_tags: Vec<String>,
    all_tags_lower: Vec<String>,
    wikilinks: Vec<String>,
    wikilinks_norm: HashSet<String>,
    embeds: Vec<String>,
    headings: Vec<HeadingEntry>,
    words: u32,
    chars: u32,
    newlines: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IndexSyncReport {
    pub total_docs: usize,
    pub reparsed_docs: usize,
    pub reused_docs: usize,
    pub total_words: u64,
    pub total_links: usize,
    pub unique_tags: usize,
    pub elapsed_ms: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickSwitchHit {
    pub doc_id: String,
    pub title: String,
    pub words: u32,
    pub tags: Vec<String>,
    pub score: i32,
    pub matched_field: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickSwitchReport {
    pub hits: Vec<QuickSwitchHit>,
    pub elapsed_ms: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TagTreeEntry {
    pub tag: String,
    pub count: usize,
    pub doc_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TagTreeReport {
    pub tags: Vec<TagTreeEntry>,
    pub elapsed_ms: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BacklinkHit {
    pub doc_id: String,
    pub doc_title: String,
    pub excerpt: String,
    pub is_embed: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BacklinksReport {
    pub linked: Vec<BacklinkHit>,
    pub unlinked: Vec<BacklinkHit>,
    pub elapsed_ms: f64,
}

#[derive(Default)]
struct ProjectIndexState {
    docs: HashMap<String, IndexedDoc>,
    order: Vec<String>,
}

#[derive(Default)]
pub struct ProjectIndexRegistry {
    projects: HashMap<String, ProjectIndexState>,
}

static GLOBAL_INDEX: OnceLock<Mutex<ProjectIndexRegistry>> = OnceLock::new();

pub fn global_index() -> &'static Mutex<ProjectIndexRegistry> {
    GLOBAL_INDEX.get_or_init(|| Mutex::new(ProjectIndexRegistry::default()))
}

pub fn remove_project(project_id: &str) {
    let mut reg = global_index().lock().unwrap_or_else(|e| e.into_inner());
    reg.projects.remove(project_id);
}

#[inline]
fn normalize_title(s: &str) -> String {
    s.trim()
        .to_lowercase()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

#[inline]
fn compute_doc_crc(doc: &IndexDocInput) -> u64 {
    let mut h = asm_kernels::asm_crc32c_u64(doc.title.as_bytes());
    h ^= asm_kernels::asm_crc32c_u64(doc.content.as_bytes()).rotate_left(17);
    h ^= asm_kernels::asm_crc32c_u64(doc.synopsis.as_bytes()).rotate_left(31);
    for t in &doc.tags {
        h ^= asm_kernels::asm_crc32c_u64(t.as_bytes()).rotate_left(7);
    }
    h
}

fn extract_headings(content: &str) -> Vec<HeadingEntry> {
    let mut raw: Vec<(u8, String, usize, usize)> = Vec::new();
    let mut byte_pos = 0usize;
    let mut u16_pos = 0usize;

    for line in content.split_inclusive('\n') {
        let trimmed = line.trim_start_matches([' ', '\t']);
        if trimmed.starts_with('#') {
            let hashes = trimmed.bytes().take_while(|&b| b == b'#').count();
            if (1..=6).contains(&hashes) {
                let rest = &trimmed[hashes..];
                if rest.starts_with(' ') || rest.starts_with('\t') {
                    let text = rest.trim().trim_end_matches('#').trim();
                    if !text.is_empty() {
                        raw.push((hashes as u8, text.to_string(), u16_pos, byte_pos));
                    }
                }
            }
        }
        u16_pos += line.chars().map(|c| c.len_utf16()).sum::<usize>();
        byte_pos += line.len();
    }

    let mut out = Vec::with_capacity(raw.len());
    for i in 0..raw.len() {
        let (level, ref text, u16_off, start_b) = raw[i];
        let end_b = raw.get(i + 1).map(|r| r.3).unwrap_or(content.len());
        let sec_words = asm_kernels::asm_count_words_utf8(&content[start_b..end_b]);
        out.push(HeadingEntry {
            level,
            text: text.clone(),
            offset: u16_off,
            words_in_section: sec_words,
        });
    }
    out
}

fn parse_single_doc(doc: &IndexDocInput, crc: u64) -> IndexedDoc {
    let (words, chars, newlines) = asm_kernels::asm_text_metrics_utf8(&doc.content);
    let mut wikilinks = Vec::new();
    let mut wikilinks_norm = HashSet::new();
    let mut embeds = Vec::new();
    let mut inline_tags = Vec::new();

    if asm_kernels::asm_find_subslice(doc.content.as_bytes(), b"[[").is_some() {
        for caps in WIKI_RE.captures_iter(&doc.content) {
            let is_embed = caps.get(1).is_some_and(|m| m.as_str() == "!");
            if let Some(target) = caps.get(2) {
                let clean = target.as_str().trim();
                if clean.is_empty() {
                    continue;
                }
                let norm = normalize_title(clean);
                wikilinks_norm.insert(norm);
                if is_embed {
                    embeds.push(clean.to_string());
                } else {
                    wikilinks.push(clean.to_string());
                }
            }
        }
    }

    if asm_kernels::asm_find_byte(doc.content.as_bytes(), b'#').is_some() {
        let mut seen = HashSet::new();
        for caps in TAG_RE.captures_iter(&doc.content) {
            if let Some(m) = caps.get(1) {
                let tag = m.as_str().to_lowercase();
                if seen.insert(tag.clone()) {
                    inline_tags.push(tag);
                }
            }
        }
    }

    let mut all_tags_set = HashSet::new();
    let mut all_tags_lower = Vec::new();
    for t in &doc.tags {
        let low = t.trim().trim_start_matches('#').to_lowercase();
        if !low.is_empty() && all_tags_set.insert(low.clone()) {
            all_tags_lower.push(low);
        }
    }
    for t in &inline_tags {
        if all_tags_set.insert(t.clone()) {
            all_tags_lower.push(t.clone());
        }
    }

    let headings = if asm_kernels::asm_find_byte(doc.content.as_bytes(), b'#').is_some() {
        extract_headings(&doc.content)
    } else {
        Vec::new()
    };

    IndexedDoc {
        id: doc.id.clone(),
        crc,
        title: doc.title.clone(),
        title_lower: doc.title.to_lowercase(),
        norm_title: normalize_title(&doc.title),
        content_lower: doc.content.to_lowercase(),
        synopsis_lower: doc.synopsis.to_lowercase(),
        meta_tags: doc.tags.clone(),
        inline_tags,
        all_tags_lower,
        wikilinks,
        wikilinks_norm,
        embeds,
        headings,
        words,
        chars,
        newlines,
    }
}

/// Incrementally updates the native Rust index for `project_id`.
/// Documents whose hardware SSE4.2 CRC32C hash did not change are reused in O(1) without reparsing.
pub fn sync_project_index(project_id: &str, docs: &[IndexDocInput]) -> IndexSyncReport {
    let t0 = Instant::now();
    let mut crcs: Vec<(usize, u64)> = Vec::with_capacity(docs.len());
    for (idx, d) in docs.iter().enumerate() {
        crcs.push((idx, compute_doc_crc(d)));
    }

    // Identify which docs actually changed compared to cached CRC32C
    let to_parse: Vec<(usize, u64)> = {
        let reg = global_index().lock().unwrap_or_else(|e| e.into_inner());
        if let Some(proj) = reg.projects.get(project_id) {
            crcs.iter()
                .copied()
                .filter(|&(idx, crc)| proj.docs.get(&docs[idx].id).map(|e| e.crc) != Some(crc))
                .collect()
        } else {
            crcs.clone()
        }
    };

    let reparsed_count = to_parse.len();
    let reused_count = docs.len().saturating_sub(reparsed_count);

    // Parse only changed documents across CPU cores
    let workers = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(1)
        .clamp(1, 8);
    let parsed_entries: Vec<IndexedDoc> = if to_parse.len() >= 16 && workers > 1 {
        let chunk = to_parse.len().div_ceil(workers);
        std::thread::scope(|s| {
            let mut handles = Vec::new();
            for slice in to_parse.chunks(chunk) {
                handles.push(s.spawn(move || {
                    slice
                        .iter()
                        .map(|&(idx, crc)| parse_single_doc(&docs[idx], crc))
                        .collect::<Vec<_>>()
                }));
            }
            let mut out = Vec::with_capacity(to_parse.len());
            for h in handles {
                if let Ok(mut v) = h.join() {
                    out.append(&mut v);
                }
            }
            out
        })
    } else {
        to_parse
            .iter()
            .map(|&(idx, crc)| parse_single_doc(&docs[idx], crc))
            .collect()
    };

    let mut reg = global_index().lock().unwrap_or_else(|e| e.into_inner());
    let state = reg.projects.entry(project_id.to_string()).or_default();

    let live_ids: HashSet<&str> = docs.iter().map(|d| d.id.as_str()).collect();
    state.docs.retain(|id, _| live_ids.contains(id.as_str()));
    for entry in parsed_entries {
        state.docs.insert(entry.id.clone(), entry);
    }
    state.order = docs.iter().map(|d| d.id.clone()).collect();

    let mut total_words = 0u64;
    let mut total_links = 0usize;
    let mut uniq_tags: HashSet<&str> = HashSet::new();
    for entry in state.docs.values() {
        total_words += entry.words as u64;
        total_links += entry.wikilinks.len() + entry.embeds.len();
        for tg in &entry.all_tags_lower {
            uniq_tags.insert(tg.as_str());
        }
    }

    IndexSyncReport {
        total_docs: state.docs.len(),
        reparsed_docs: reparsed_count,
        reused_docs: reused_count,
        total_words,
        total_links,
        unique_tags: uniq_tags.len(),
        elapsed_ms: t0.elapsed().as_secs_f64() * 1000.0,
    }
}

/// Instant native Quick-Switcher (`Ctrl+O`) ranking across 10,000+ indexed documents.
pub fn quick_switch_query(project_id: &str, query: &str, limit: usize) -> QuickSwitchReport {
    let t0 = Instant::now();
    let q_trim = query.trim();
    let q_low = q_trim.to_lowercase();
    let is_ascii = q_low.is_ascii();
    let lim = limit.clamp(1, 200);

    let reg = global_index().lock().unwrap_or_else(|e| e.into_inner());
    let Some(state) = reg.projects.get(project_id) else {
        return QuickSwitchReport {
            hits: Vec::new(),
            elapsed_ms: t0.elapsed().as_secs_f64() * 1000.0,
        };
    };

    let mut hits: Vec<QuickSwitchHit> = Vec::new();
    if q_low.is_empty() {
        for id in state.order.iter().take(lim) {
            if let Some(doc) = state.docs.get(id) {
                hits.push(QuickSwitchHit {
                    doc_id: doc.id.clone(),
                    title: doc.title.clone(),
                    words: doc.words,
                    tags: doc.meta_tags.clone(),
                    score: 100,
                    matched_field: "recent".into(),
                });
            }
        }
        return QuickSwitchReport {
            hits,
            elapsed_ms: t0.elapsed().as_secs_f64() * 1000.0,
        };
    }

    let q_bytes = q_low.as_bytes();
    for doc in state.docs.values() {
        let mut score = 0i32;
        let mut field = "";

        if doc.title_lower == q_low {
            score = 1000;
            field = "title";
        } else if doc.title_lower.starts_with(&q_low) {
            score = 650;
            field = "title";
        } else if doc.title_lower.contains(&q_low) {
            score = 350;
            field = "title";
        } else if doc.all_tags_lower.iter().any(|tg| tg.contains(&q_low)) {
            score = 220;
            field = "tag";
        } else if doc.synopsis_lower.contains(&q_low) {
            score = 130;
            field = "synopsis";
        } else {
            let content_hit = if is_ascii {
                asm_kernels::asm_find_subslice(doc.content_lower.as_bytes(), q_bytes).is_some()
            } else {
                doc.content_lower.contains(&q_low)
            };
            if content_hit {
                score = 80;
                field = "content";
            }
        }

        if score > 0 {
            hits.push(QuickSwitchHit {
                doc_id: doc.id.clone(),
                title: doc.title.clone(),
                words: doc.words,
                tags: doc.meta_tags.clone(),
                score,
                matched_field: field.into(),
            });
        }
    }

    hits.sort_by(|a, b| b.score.cmp(&a.score).then_with(|| a.title.cmp(&b.title)));
    hits.truncate(lim);

    QuickSwitchReport {
        hits,
        elapsed_ms: t0.elapsed().as_secs_f64() * 1000.0,
    }
}

/// Returns all indexed tags & document IDs for a project natively from the Rust cache.
pub fn get_tag_tree(project_id: &str) -> TagTreeReport {
    let t0 = Instant::now();
    let reg = global_index().lock().unwrap_or_else(|e| e.into_inner());
    let Some(state) = reg.projects.get(project_id) else {
        return TagTreeReport {
            tags: Vec::new(),
            elapsed_ms: t0.elapsed().as_secs_f64() * 1000.0,
        };
    };

    let mut map: HashMap<String, Vec<String>> = HashMap::new();
    for id in &state.order {
        if let Some(doc) = state.docs.get(id) {
            for tg in &doc.all_tags_lower {
                map.entry(tg.clone()).or_default().push(doc.id.clone());
            }
        }
    }
    let mut tags: Vec<TagTreeEntry> = map
        .into_iter()
        .map(|(tag, doc_ids)| TagTreeEntry {
            count: doc_ids.len(),
            tag,
            doc_ids,
        })
        .collect();
    tags.sort_by(|a, b| b.count.cmp(&a.count).then_with(|| a.tag.cmp(&b.tag)));

    TagTreeReport {
        tags,
        elapsed_ms: t0.elapsed().as_secs_f64() * 1000.0,
    }
}

/// Returns explicit `[[backlinks]]` and unlinked plain-text mentions for `doc_id` / `title`.
pub fn get_backlinks(project_id: &str, doc_id: &str, title: &str) -> BacklinksReport {
    let t0 = Instant::now();
    let norm = normalize_title(title);
    if norm.is_empty() {
        return BacklinksReport {
            linked: Vec::new(),
            unlinked: Vec::new(),
            elapsed_ms: 0.0,
        };
    }

    let reg = global_index().lock().unwrap_or_else(|e| e.into_inner());
    let Some(state) = reg.projects.get(project_id) else {
        return BacklinksReport {
            linked: Vec::new(),
            unlinked: Vec::new(),
            elapsed_ms: t0.elapsed().as_secs_f64() * 1000.0,
        };
    };

    let mut linked = Vec::new();
    let mut unlinked = Vec::new();

    for id in &state.order {
        if id == doc_id {
            continue;
        }
        let Some(doc) = state.docs.get(id) else { continue };
        if doc.wikilinks_norm.contains(&norm) {
            let is_embed = doc.embeds.iter().any(|e| normalize_title(e) == norm);
            let excerpt = doc
                .content_lower
                .find(&norm)
                .map(|p| {
                    let s = doc.content_lower[..p]
                        .char_indices()
                        .rev()
                        .nth(30)
                        .map(|(i, _)| i)
                        .unwrap_or(0);
                    let e = doc.content_lower[p..]
                        .char_indices()
                        .nth(80)
                        .map(|(i, _)| p + i)
                        .unwrap_or(doc.content_lower.len());
                    doc.content_lower[s..e].trim().to_string()
                })
                .unwrap_or_default();
            linked.push(BacklinkHit {
                doc_id: doc.id.clone(),
                doc_title: doc.title.clone(),
                excerpt,
                is_embed,
            });
        } else if norm.chars().count() >= 3 && doc.content_lower.contains(&norm) {
            let excerpt = doc
                .content_lower
                .find(&norm)
                .map(|p| {
                    let s = doc.content_lower[..p]
                        .char_indices()
                        .rev()
                        .nth(30)
                        .map(|(i, _)| i)
                        .unwrap_or(0);
                    let e = doc.content_lower[p..]
                        .char_indices()
                        .nth(80)
                        .map(|(i, _)| p + i)
                        .unwrap_or(doc.content_lower.len());
                    doc.content_lower[s..e].trim().to_string()
                })
                .unwrap_or_default();
            unlinked.push(BacklinkHit {
                doc_id: doc.id.clone(),
                doc_title: doc.title.clone(),
                excerpt,
                is_embed: false,
            });
        }
    }

    BacklinksReport {
        linked,
        unlinked,
        elapsed_ms: t0.elapsed().as_secs_f64() * 1000.0,
    }
}

/// Returns cached headings outline for a single indexed document.
pub fn get_doc_headings(project_id: &str, doc_id: &str) -> Vec<HeadingEntry> {
    let reg = global_index().lock().unwrap_or_else(|e| e.into_inner());
    reg.projects
        .get(project_id)
        .and_then(|s| s.docs.get(doc_id))
        .map(|d| d.headings.clone())
        .unwrap_or_default()
}

/// Returns cached graph link extraction results for all docs in `project_id` in <1 ms.
pub fn get_cached_graph_links(project_id: &str) -> Vec<DocLinksResult> {
    let reg = global_index().lock().unwrap_or_else(|e| e.into_inner());
    let Some(state) = reg.projects.get(project_id) else {
        return Vec::new();
    };
    state
        .order
        .iter()
        .filter_map(|id| {
            let d = state.docs.get(id)?;
            let _ = (d.chars, d.newlines, &d.norm_title);
            Some(DocLinksResult {
                doc_id: d.id.clone(),
                wikilinks: d.wikilinks.clone(),
                embeds: d.embeds.clone(),
                tags: d.inline_tags.clone(),
                words: d.words,
            })
        })
        .collect()
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LargeMarkdownReport {
    pub words: u32,
    pub chars: u32,
    pub reading_minutes: u32,
    pub headings: Vec<HeadingEntry>,
    pub wikilinks: Vec<String>,
    pub embeds: Vec<String>,
    pub tags: Vec<String>,
    pub code_block_count: usize,
    pub callout_count: usize,
    pub footnote_count: usize,
    pub elapsed_ms: f64,
}

/// High-speed native Rust + SIMD parser & indexer for massive Markdown documents (100,000+ words).
/// Extracts headings with per-section word counts, wikilinks, embeds, tags, callouts, footnotes,
/// and code-block spans off the UI thread in milliseconds.
pub fn parse_large_markdown_native(markdown: &str) -> LargeMarkdownReport {
    let t0 = Instant::now();
    let bytes = markdown.as_bytes();
    let words = asm_kernels::asm_count_words_utf8(markdown);
    let chars = markdown.chars().count() as u32;
    let reading_minutes = ((words as f64) / 210.0).ceil().max(if words > 0 { 1.0 } else { 0.0 }) as u32;

    let mut headings: Vec<HeadingEntry> = Vec::new();
    let mut code_block_count = 0usize;
    let mut callout_count = 0usize;
    let mut footnote_count = 0usize;
    let mut in_fence = false;
    let mut byte_off = 0usize;

    for raw_line in markdown.split_inclusive('\n') {
        let line = raw_line.trim_end_matches(['\r', '\n']);
        let trimmed = line.trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            if !in_fence {
                code_block_count += 1;
            }
            in_fence = !in_fence;
        } else if !in_fence {
            if trimmed.starts_with('#') {
                let hashes = trimmed.bytes().take_while(|&b| b == b'#').count();
                if (1..=6).contains(&hashes) {
                    let rest = &trimmed[hashes..];
                    if rest.starts_with(' ') || rest.starts_with('\t') {
                        let text = rest.trim().trim_end_matches('#').trim().to_string();
                        if !text.is_empty() {
                            headings.push(HeadingEntry {
                                level: hashes as u8,
                                text,
                                offset: byte_off,
                                words_in_section: 0,
                            });
                        }
                    }
                }
            } else if trimmed.starts_with("> [!") {
                callout_count += 1;
            } else if trimmed.starts_with("[^") && trimmed.contains("]:") {
                footnote_count += 1;
            }
        }
        byte_off += raw_line.len();
    }

    // Compute per-section word counts natively via AVX2/UTF-8 word counter
    for i in 0..headings.len() {
        let start = headings[i].offset;
        let end = headings.get(i + 1).map(|h| h.offset).unwrap_or(bytes.len());
        if end > start && markdown.is_char_boundary(start) && markdown.is_char_boundary(end) {
            headings[i].words_in_section =
                asm_kernels::asm_count_words_utf8(&markdown[start..end]);
        }
    }

    let mut wikilinks = Vec::new();
    let mut embeds = Vec::new();
    let mut seen_links = HashSet::new();
    let mut seen_embeds = HashSet::new();
    if markdown.contains("[[") {
        for cap in WIKI_RE.captures_iter(markdown) {
            let is_embed = cap.get(1).map(|m| m.as_str() == "!").unwrap_or(false);
            let target = cap.get(2).map(|m| m.as_str().trim()).unwrap_or("");
            if target.is_empty() {
                continue;
            }
            if is_embed {
                if seen_embeds.insert(target.to_string()) {
                    embeds.push(target.to_string());
                }
            } else if seen_links.insert(target.to_string()) {
                wikilinks.push(target.to_string());
            }
        }
    }

    let mut tags = Vec::new();
    let mut seen_tags = HashSet::new();
    if markdown.contains('#') {
        for cap in TAG_RE.captures_iter(markdown) {
            let tg = cap.get(1).map(|m| m.as_str()).unwrap_or("");
            if !tg.is_empty() && seen_tags.insert(tg.to_lowercase()) {
                tags.push(tg.to_string());
            }
        }
    }

    LargeMarkdownReport {
        words,
        chars,
        reading_minutes,
        headings,
        wikilinks,
        embeds,
        tags,
        code_block_count,
        callout_count,
        footnote_count,
        elapsed_ms: t0.elapsed().as_secs_f64() * 1000.0,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn incremental_crc32c_index_reuses_unchanged_docs_and_ranks_queries() {
        let pid = "test-proj-idx";
        let mut docs = vec![
            IndexDocInput {
                id: "d1".into(),
                title: "Глава 1. Письмо в бутылке".into(),
                content: "# Завязка\nАртур нашёл [[Архив башни]] и ![[Карта острова]] #тайна #маяк".into(),
                tags: vec!["завязка".into()],
                synopsis: "Старт приключения".into(),
            },
            IndexDocInput {
                id: "d2".into(),
                title: "Архив башни".into(),
                content: "## Древний свиток\nЗаписи смотрителя о #маяк".into(),
                tags: vec!["локация".into()],
                synopsis: "".into(),
            },
            IndexDocInput {
                id: "d3".into(),
                title: "Эпилог".into(),
                content: "Он вспоминал Архив башни на закате.".into(),
                tags: vec![],
                synopsis: "".into(),
            },
        ];

        let r1 = sync_project_index(pid, &docs);
        assert_eq!(r1.total_docs, 3);
        assert_eq!(r1.reparsed_docs, 3);
        assert_eq!(r1.reused_docs, 0);
        assert_eq!(r1.total_links, 2);

        // Mutate only d3 -> d1 & d2 MUST be reused via CRC32C without reparsing!
        docs[2].content = "Обновлённый финал про Архив башни.".into();
        let r2 = sync_project_index(pid, &docs);
        assert_eq!(r2.reparsed_docs, 1);
        assert_eq!(r2.reused_docs, 2);

        // Quick switcher exact/prefix ranking
        let qs = quick_switch_query(pid, "Архив", 10);
        assert_eq!(qs.hits[0].doc_id, "d2");
        assert_eq!(qs.hits[0].matched_field, "title");

        // Tag tree aggregation
        let tags = get_tag_tree(pid);
        assert!(tags.tags.iter().any(|t| t.tag == "маяк" && t.count == 2));

        // Backlinks & unlinked mentions
        let bl = get_backlinks(pid, "d2", "Архив башни");
        assert_eq!(bl.linked.len(), 1);
        assert_eq!(bl.linked[0].doc_id, "d1");
        assert_eq!(bl.unlinked.len(), 1);
        assert_eq!(bl.unlinked[0].doc_id, "d3");

        // Headings outline
        let headings = get_doc_headings(pid, "d1");
        assert_eq!(headings.len(), 1);
        assert_eq!(headings[0].text, "Завязка");
    }

    #[test]
    fn large_markdown_native_parses_100k_words_rapidly() {
        let mut doc = String::with_capacity(900_000);
        for ch in 1..=100 {
            doc.push_str(&format!("# Глава {ch}\n> [!note] Заметка главы\nТекст про [[Герой]] и ![[Карта]] #сюжет\n"));
            for _ in 0..80 {
                doc.push_str("Длинное предложение художественной прозы о путешествии сквозь ночной туман и звёздное небо.\n");
            }
            doc.push_str("```txt\n# Not a heading\n```\n[^1]: Примечание\n\n");
        }
        let rep = parse_large_markdown_native(&doc);
        assert_eq!(rep.headings.len(), 100);
        assert_eq!(rep.code_block_count, 100);
        assert_eq!(rep.callout_count, 100);
        assert_eq!(rep.footnote_count, 100);
        assert!(rep.words > 90_000);
        assert!(rep.wikilinks.contains(&"Герой".to_string()));
        assert!(rep.embeds.contains(&"Карта".to_string()));
        println!("[RUST LARGE MARKDOWN 100K WORDS] words={} headings={} elapsed={:.2}ms", rep.words, rep.headings.len(), rep.elapsed_ms);
        assert!(rep.elapsed_ms < 400.0, "Large markdown parse too slow: {:.2}ms", rep.elapsed_ms);
    }
}
