// Модуль продвинутого поиска и индексации
use crate::model::{Node, Project};
use regex::{Regex, RegexBuilder};
use serde::{Deserialize, Serialize};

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

pub fn search_project(project: &Project, query: &SearchQuery) -> Vec<SearchResult> {
    if query.text.trim().is_empty() {
        return Vec::new();
    }
    let Some(re) = compile_query_regex(query) else {
        return Vec::new();
    };

    let mut results = Vec::new();
    search_nodes(&project.binder, query, &re, &mut results);

    // Сортировка по релевантности
    results.sort_by(|a, b| {
        b.score
            .partial_cmp(&a.score)
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    results
}

fn search_nodes(
    nodes: &[Node],
    query: &SearchQuery,
    re: &Regex,
    results: &mut Vec<SearchResult>,
) {
    for node in nodes {
        let mut matches = Vec::new();
        let mut score = 0.0f32;

        if query.search_titles && !node.title.is_empty() {
            if let Some(match_data) = find_matches(&node.title, re, query.whole_word, "title") {
                score += match_data.len() as f32 * 2.0; // Заголовки важнее
                matches.extend(match_data);
            }
        }

        if query.search_content && !node.content.is_empty() {
            if let Some(match_data) = find_matches(&node.content, re, query.whole_word, "content") {
                score += match_data.len() as f32;
                matches.extend(match_data);
            }
        }

        if query.search_notes && !node.notes.is_empty() {
            if let Some(match_data) = find_matches(&node.notes, re, query.whole_word, "notes") {
                score += match_data.len() as f32 * 0.8;
                matches.extend(match_data);
            }
        }

        if query.search_synopses && !node.synopsis.is_empty() {
            if let Some(match_data) = find_matches(&node.synopsis, re, query.whole_word, "synopsis")
            {
                score += match_data.len() as f32 * 1.5;
                matches.extend(match_data);
            }
        }

        if query.search_comments {
            for comment in &node.comments {
                if let Some(match_data) =
                    find_matches(&comment.body, re, query.whole_word, "comment")
                {
                    score += match_data.len() as f32 * 0.5;
                    matches.extend(match_data);
                }
            }
        }

        if !matches.is_empty() {
            results.push(SearchResult {
                node_id: node.id.clone(),
                node_title: node.title.clone(),
                matches,
                score,
            });
        }

        if !node.children.is_empty() {
            search_nodes(&node.children, query, re, results);
        }
    }
}

fn find_matches(
    text: &str,
    re: &Regex,
    whole_word: bool,
    field: &str,
) -> Option<Vec<SearchMatch>> {
    let mut raw: Vec<(usize, usize)> = Vec::new();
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
            if query.search_content {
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
