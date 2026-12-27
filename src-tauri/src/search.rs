// Модуль продвинутого поиска и индексации
use crate::asm_kernels::{asm_find_subslice, asm_find_subslice_ascii_ci};
use crate::model::{Node, NodeKind, Project};
use regex::{Regex, RegexBuilder};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResult {
    pub node_id: String,
    pub node_title: String,
    pub matches: Vec<SearchMatch>,
    pub score: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchMatch {
    pub field: String,
    pub snippet: String,
    /// Start offset in UTF-16 code units (directly compatible with JS string / textarea selection indices).
    pub position: usize,
    /// Match length in UTF-16 code units.
    pub length: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct SearchQuery {
    pub text: String,
    pub case_sensitive: bool,
    pub whole_word: bool,
    pub regex: bool,
    pub search_content: bool,
    pub search_titles: bool,
    pub search_notes: bool,
    pub search_synopses: bool,
    pub search_comments: bool,
}

impl Default for SearchQuery {
    fn default() -> Self {
        Self {
            text: String::new(),
            case_sensitive: false,
            whole_word: false,
            regex: false,
            search_content: true,
            search_titles: true,
            search_notes: true,
            search_synopses: true,
            search_comments: false,
        }
    }
}

fn compile_query_regex(query: &SearchQuery) -> Option<Regex> {
    if query.text.is_empty() {
        return None;
    }
    let pattern = if query.regex {
        query.text.clone()
    } else {
        regex::escape(&query.text)
    };
    RegexBuilder::new(&pattern)
        .case_insensitive(!query.case_sensitive)
        .size_limit(4 * 1024 * 1024)
        .build()
        .ok()
}

fn is_whole_word_match(text: &str, start: usize, end: usize) -> bool {
    let before_ok = start == 0
        || !text[..start]
            .chars()
            .next_back()
            .is_some_and(|c| c.is_alphanumeric());
    let after_ok = end >= text.len()
        || !text[end..]
            .chars()
            .next()
            .is_some_and(|c| c.is_alphanumeric());
    before_ok && after_ok
}

fn collect_node_refs<'a>(nodes: &'a [Node], out: &mut Vec<&'a Node>) {
    for node in nodes {
        out.push(node);
        if !node.children.is_empty() {
            collect_node_refs(&node.children, out);
        }
    }
}

enum Matcher<'a> {
    Literal(&'a str),
    AsciiCaseInsensitive(Vec<u8>),
    Regex(&'a Regex),
}

fn search_single_node(node: &Node, query: &SearchQuery, matcher: &Matcher<'_>) -> Option<SearchResult> {
    let mut matches = Vec::new();
    let mut score = 0.0f32;

    if query.search_titles && !node.title.is_empty() {
        if let Some(match_data) = find_matches(&node.title, matcher, query.whole_word, "title") {
            score += match_data.len() as f32 * 2.0; // Заголовки важнее
            matches.extend(match_data);
        }
    }

    if query.search_content && node.media_kind != "artboard" && !node.content.is_empty() {
        if let Some(match_data) = find_matches(&node.content, matcher, query.whole_word, "content") {
            score += match_data.len() as f32;
            matches.extend(match_data);
        }
    }

    if query.search_notes && !node.notes.is_empty() {
        if let Some(match_data) = find_matches(&node.notes, matcher, query.whole_word, "notes") {
            score += match_data.len() as f32 * 0.8;
            matches.extend(match_data);
        }
    }

    if query.search_synopses && !node.synopsis.is_empty() {
        if let Some(match_data) = find_matches(&node.synopsis, matcher, query.whole_word, "synopsis") {
            score += match_data.len() as f32 * 1.5;
            matches.extend(match_data);
        }
    }

    if query.search_comments {
        for comment in &node.comments {
            if let Some(match_data) = find_matches(&comment.body, matcher, query.whole_word, "comment") {
                score += match_data.len() as f32 * 0.5;
                matches.extend(match_data);
            }
        }
    }

    if matches.is_empty() {
        None
    } else {
        Some(SearchResult {
            node_id: node.id.clone(),
            node_title: node.title.clone(),
            matches,
            score,
        })
    }
}

pub fn search_project(project: &Project, query: &SearchQuery) -> Vec<SearchResult> {
    if query.text.trim().is_empty() {
        return Vec::new();
    }

    let ascii_ci = !query.regex && !query.case_sensitive && query.text.is_ascii();
    let compiled_re = if !query.regex && (query.case_sensitive || ascii_ci) {
        None
    } else {
        match compile_query_regex(query) {
            Some(re) => Some(re),
            None => return Vec::new(),
        }
    };
    let matcher = match &compiled_re {
        Some(re) => Matcher::Regex(re),
        None if ascii_ci => Matcher::AsciiCaseInsensitive(query.text.to_ascii_lowercase().into_bytes()),
        None => Matcher::Literal(query.text.as_str()),
    };

    // Zero-copy immutable borrow list of all nodes for multi-core parallel dispatch!
    let mut flat_nodes: Vec<&Node> = Vec::with_capacity(project.binder.len() * 2);
    collect_node_refs(&project.binder, &mut flat_nodes);

    let workers = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(1)
        .min(8);

    let mut results = if flat_nodes.len() >= 32 && workers > 1 {
        let chunk_size = flat_nodes.len().div_ceil(workers);
        std::thread::scope(|s| {
            let mut handles = Vec::with_capacity(workers);
            for chunk in flat_nodes.chunks(chunk_size) {
                let m_ref = &matcher;
                handles.push(s.spawn(move || {
                    let mut local = Vec::new();
                    for node in chunk {
                        if let Some(hit) = search_single_node(node, query, m_ref) {
                            local.push(hit);
                        }
                    }
                    local
                }));
            }
            let mut merged = Vec::new();
            for h in handles {
                if let Ok(part) = h.join() {
                    merged.extend(part);
                }
            }
            merged
        })
    } else {
        let mut out = Vec::new();
        for node in flat_nodes {
            if let Some(hit) = search_single_node(node, query, &matcher) {
                out.push(hit);
            }
        }
        out
    };

    // Сортировка по релевантности
    results.sort_by(|a, b| {
        b.score
            .partial_cmp(&a.score)
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    results
}

fn find_matches(
    text: &str,
    matcher: &Matcher<'_>,
    whole_word: bool,
    field: &str,
) -> Option<Vec<SearchMatch>> {
    let mut raw: Vec<(usize, usize)> = Vec::new();
    match matcher {
        Matcher::Literal(needle) => {
            let nbytes = needle.as_bytes();
            let nlen = nbytes.len();
            if nlen > 0 {
                let hbytes = text.as_bytes();
                let mut pos = 0usize;
                while pos + nlen <= hbytes.len() {
                    let Some(rel) = asm_find_subslice(&hbytes[pos..], nbytes) else {
                        break;
                    };
                    let start = pos + rel;
                    let end = start + nlen;
                    if !whole_word || is_whole_word_match(text, start, end) {
                        raw.push((start, end));
                        if raw.len() >= 200 {
                            break;
                        }
                    }
                    pos = end;
                }
            }
        }
        Matcher::AsciiCaseInsensitive(needle_lower) => {
            let nlen = needle_lower.len();
            if nlen > 0 {
                let hbytes = text.as_bytes();
                let mut pos = 0usize;
                while pos + nlen <= hbytes.len() {
                    let Some(rel) = asm_find_subslice_ascii_ci(&hbytes[pos..], needle_lower) else {
                        break;
                    };
                    let start = pos + rel;
                    let end = start + nlen;
                    if !whole_word || is_whole_word_match(text, start, end) {
                        raw.push((start, end));
                        if raw.len() >= 200 {
                            break;
                        }
                    }
                    pos = end;
                }
            }
        }
        Matcher::Regex(re) => {
            for m in re.find_iter(text) {
                if m.start() == m.end() {
                    continue;
                }
                if whole_word && !is_whole_word_match(text, m.start(), m.end()) {
                    continue;
                }
                raw.push((m.start(), m.end()));
                if raw.len() >= 200 {
                    break;
                }
            }
        }
    }
    if raw.is_empty() {
        return None;
    }

    // Single pass UTF-8 byte -> UTF-16 code unit conversion for all match endpoints
    let mut matches = Vec::with_capacity(raw.len());
    let mut iter = text.char_indices().peekable();
    let mut utf16_pos = 0usize;
    let mut advance_to = |target_byte: usize| -> usize {
        while let Some(&(b, ch)) = iter.peek() {
            if b >= target_byte {
                break;
            }
            utf16_pos += ch.len_utf16();
            iter.next();
        }
        utf16_pos
    };

    for (b_start, b_end) in raw {
        let u16_start = advance_to(b_start);
        let u16_end = advance_to(b_end);
        let snippet = extract_snippet(text, b_start, b_end);
        matches.push(SearchMatch {
            field: field.to_string(),
            snippet,
            position: u16_start,
            length: u16_end.saturating_sub(u16_start),
        });
    }

    Some(matches)
}

fn extract_snippet(text: &str, byte_start: usize, byte_end: usize) -> String {
    const CONTEXT_CHARS: usize = 45;

    let before = &text[..byte_start.min(text.len())];
    let after = &text[byte_end.min(text.len())..];

    let start_byte = before
        .char_indices()
        .rev()
        .nth(CONTEXT_CHARS.saturating_sub(1))
        .map(|(idx, _)| idx)
        .unwrap_or(0);

    let after_len = after
        .char_indices()
        .nth(CONTEXT_CHARS)
        .map(|(idx, _)| idx)
        .unwrap_or(after.len());
    let end_byte = (byte_end + after_len).min(text.len());

    let core = &text[start_byte..end_byte];
    let mut snippet = String::with_capacity(core.len() + 6);
    if start_byte > 0 {
        snippet.push('…');
    }
    snippet.push_str(core);
    if end_byte < text.len() {
        snippet.push('…');
    }
    snippet
}

pub fn find_and_replace(project: &mut Project, query: &SearchQuery, replacement: &str) -> usize {
    let Some(re) = compile_query_regex(query) else {
        return 0;
    };
    let mut count = 0;

    fn process_nodes(
        nodes: &mut [Node],
        query: &SearchQuery,
        re: &Regex,
        replacement: &str,
        count: &mut usize,
    ) {
        for node in nodes {
            if query.search_titles {
                *count += replace_in_text(&mut node.title, query, re, replacement);
            }
            if query.search_content && node.media_kind != "artboard" {
                *count += replace_in_text(&mut node.content, query, re, replacement);
            }
            if query.search_notes {
                *count += replace_in_text(&mut node.notes, query, re, replacement);
            }
            if query.search_synopses {
                *count += replace_in_text(&mut node.synopsis, query, re, replacement);
            }
            if query.search_comments {
                for comment in &mut node.comments {
                    *count += replace_in_text(&mut comment.body, query, re, replacement);
                }
            }

            if !node.children.is_empty() {
                process_nodes(&mut node.children, query, re, replacement, count);
            }
        }
    }

    process_nodes(&mut project.binder, query, &re, replacement, &mut count);
    count
}

fn replace_in_text(
    text: &mut String,
    query: &SearchQuery,
    re: &Regex,
    replacement: &str,
) -> usize {
    if text.is_empty() {
        return 0;
    }

    if !query.whole_word {
        let mut out = String::with_capacity(text.len());
        let mut last = 0usize;
        let mut count = 0usize;
        for caps in re.captures_iter(text) {
            let Some(m) = caps.get(0) else { continue };
            if m.start() == m.end() {
                continue;
            }
            out.push_str(&text[last..m.start()]);
            if query.regex {
                caps.expand(replacement, &mut out);
            } else {
                out.push_str(replacement);
            }
            last = m.end();
            count += 1;
        }
        if count > 0 {
            out.push_str(&text[last..]);
            *text = out;
        }
        return count;
    }

    // Whole-word aware replacement
    let mut out = String::with_capacity(text.len());
    let mut last = 0usize;
    let mut count = 0usize;
    for caps in re.captures_iter(text) {
        let Some(m) = caps.get(0) else { continue };
        if m.start() == m.end() || !is_whole_word_match(text, m.start(), m.end()) {
            continue;
        }
        out.push_str(&text[last..m.start()]);
        if query.regex {
            caps.expand(replacement, &mut out);
        } else {
            out.push_str(replacement);
        }
        last = m.end();
        count += 1;
    }
    if count > 0 {
        out.push_str(&text[last..]);
        *text = out;
    }
    count
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Bm25Hit {
    pub id: String,
    pub score: f64,
}

fn tokenize_bm25(text: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut cur = String::with_capacity(24);
    for ch in text.chars() {
        if ch.is_alphanumeric() {
            for lc in ch.to_lowercase() {
                cur.push(lc);
            }
        } else if !cur.is_empty() {
            out.push(std::mem::take(&mut cur));
        }
    }
    if !cur.is_empty() {
        out.push(cur);
    }
    out
}

/// Multi-core native Rust BM25 full-text ranking across all project documents.
pub fn search_bm25_project(project: &Project, query: &str, limit: usize) -> Vec<Bm25Hit> {
    let mut q_terms = tokenize_bm25(query);
    q_terms.sort();
    q_terms.dedup();
    if q_terms.is_empty() || limit == 0 {
        return Vec::new();
    }

    let mut docs: Vec<&Node> = Vec::with_capacity(project.binder.len() * 2);
    collect_node_refs(&project.binder, &mut docs);
    docs.retain(|n| n.kind == NodeKind::Document && n.media_kind != "artboard");
    let total_docs = docs.len();
    if total_docs == 0 {
        return Vec::new();
    }

    let term_count = q_terms.len();
    let scan_doc = |node: &Node, terms: &[String]| -> (String, usize, Vec<u32>) {
        let mut counts = vec![0u32; terms.len()];
        let mut doc_len = 0usize;
        let mut tally = |s: &str, weight: u32| {
            let mut cur = String::with_capacity(24);
            let mut flush = |tok: &mut String| {
                if tok.is_empty() {
                    return;
                }
                doc_len += weight as usize;
                if let Ok(idx) = terms.binary_search(tok) {
                    counts[idx] += weight;
                }
                tok.clear();
            };
            for ch in s.chars() {
                if ch.is_alphanumeric() {
                    for lc in ch.to_lowercase() {
                        cur.push(lc);
                    }
                } else {
                    flush(&mut cur);
                }
            }
            flush(&mut cur);
        };
        tally(&node.title, 2);
        tally(&node.content, 1);
        for tag in &node.tags {
            tally(tag, 1);
        }
        (node.id.clone(), doc_len, counts)
    };

    let workers = std::thread::available_parallelism()
        .map(|n| n.get().clamp(1, 8))
        .unwrap_or(1);

    let per_doc: Vec<(String, usize, Vec<u32>)> = if total_docs >= 24 && workers > 1 {
        let chunk_size = total_docs.div_ceil(workers);
        let q_ref: &[String] = &q_terms;
        std::thread::scope(|s| {
            let mut handles = Vec::with_capacity(workers);
            for chunk in docs.chunks(chunk_size) {
                handles.push(s.spawn(move || {
                    chunk.iter().map(|n| scan_doc(n, q_ref)).collect::<Vec<_>>()
                }));
            }
            let mut merged = Vec::with_capacity(total_docs);
            for h in handles {
                if let Ok(part) = h.join() {
                    merged.extend(part);
                }
            }
            merged
        })
    } else {
        docs.iter().map(|n| scan_doc(n, &q_terms)).collect()
    };

    let mut df = vec![0usize; term_count];
    let mut total_len = 0usize;
    for (_, dl, counts) in &per_doc {
        total_len += *dl;
        for (ti, &c) in counts.iter().enumerate() {
            if c > 0 {
                df[ti] += 1;
            }
        }
    }
    let avgdl = (total_len as f64 / total_docs as f64).max(1.0);
    let n_f = total_docs as f64;
    let k1 = 1.2f64;
    let b = 0.75f64;

    let mut scores: HashMap<String, f64> = HashMap::new();
    for (id, dl, counts) in per_doc {
        let mut s = 0.0f64;
        for (ti, &tf) in counts.iter().enumerate() {
            if tf == 0 {
                continue;
            }
            let df_f = df[ti] as f64;
            let idf = (1.0 + (n_f - df_f + 0.5) / (df_f + 0.5)).ln();
            let f = tf as f64;
            let denom = f + k1 * (1.0 - b + b * (dl as f64 / avgdl));
            s += idf * ((f * (k1 + 1.0)) / denom.max(0.0001));
        }
        if s > 0.0 {
            scores.insert(id, s);
        }
    }

    let mut ranked: Vec<Bm25Hit> = scores
        .into_iter()
        .map(|(id, score)| Bm25Hit { id, score })
        .collect();
    ranked.sort_by(|a, b| {
        b.score
            .partial_cmp(&a.score)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    ranked.truncate(limit);
    ranked
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_simple_text() {
        let mut project = Project::default();
        project.binder.push(Node {
            id: "test".into(),
            title: "Test Title".into(),
            content: "This is test content.".into(),
            ..Node::default()
        });

        let query = SearchQuery {
            text: "test".into(),
            case_sensitive: false,
            ..SearchQuery::default()
        };

        let results = search_project(&project, &query);
        assert!(!results.is_empty());
        assert_eq!(results[0].matches.len(), 2); // В title и content
    }

    #[test]
    fn handles_cyrillic_snippets_whole_word_and_utf16_offsets() {
        let content = "Длинное вступление на русском языке, чтобы контекст срезался прямо по середине кириллического текста. Мир прекрасен, а мирный сон ещё лучше.";
        let mut project = Project::default();
        project.binder.push(Node {
            id: "ru1".into(),
            title: "Глава".into(),
            content: content.into(),
            ..Node::default()
        });

        let query = SearchQuery {
            text: "мир".into(),
            case_sensitive: false,
            whole_word: true,
            ..SearchQuery::default()
        };

        let results = search_project(&project, &query);
        assert_eq!(results.len(), 1);
        // Should match "Мир" only, NOT "мирный"
        assert_eq!(results[0].matches.len(), 1);
        let m = &results[0].matches[0];
        let u16: Vec<u16> = content.encode_utf16().collect();
        let slice = String::from_utf16_lossy(&u16[m.position..m.position + m.length]);
        assert_eq!(slice, "Мир");
    }

    #[test]
    fn regex_search_preserves_uppercase_character_classes() {
        let mut project = Project::default();
        project.binder.push(Node {
            id: "r1".into(),
            content: "Глава 123 текст".into(),
            ..Node::default()
        });
        let query = SearchQuery {
            text: r"\D+\d+".into(),
            case_sensitive: false,
            regex: true,
            ..SearchQuery::default()
        };
        let results = search_project(&project, &query);
        assert_eq!(results.len(), 1);
    }

    #[test]
    fn replaces_text() {
        let mut project = Project::default();
        project.binder.push(Node {
            id: "test".into(),
            content: "old old old".into(),
            ..Node::default()
        });

        let query = SearchQuery {
            text: "old".into(),
            ..SearchQuery::default()
        };

        let count = find_and_replace(&mut project, &query, "new");
        assert_eq!(count, 3);
        assert_eq!(project.binder[0].content, "new new new");
    }

    #[test]
    fn replaces_cyrillic_case_insensitively() {
        let mut project = Project::default();
        project.binder.push(Node {
            id: "ru".into(),
            content: "Привет, мир! Привет.".into(),
            ..Node::default()
        });

        let query = SearchQuery {
            text: "привет".into(),
            case_sensitive: false,
            ..SearchQuery::default()
        };

        let count = find_and_replace(&mut project, &query, "Пока");
        assert_eq!(count, 2);
        assert_eq!(project.binder[0].content, "Пока, мир! Пока.");
    }
}
