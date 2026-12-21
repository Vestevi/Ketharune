use std::collections::HashMap;
use serde::{Deserialize, Serialize};

fn default_true() -> bool {
    true
}

fn default_scene_break() -> String {
    "∗ ∗ ∗".to_string()
}

fn is_zero_u64(n: &u64) -> bool {
    *n == 0
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum WorkKind {
    #[default]
    Novel,
    Novella,
    ShortStory,
    Miniature,
    Drabble,
    Flash,
    Essay,
    Poem,
    ProsePoem,
    GraphicNovel,
    Comic,
    StagePlay,
    Screenplay,
    Series,
    GameScript,
    VisualNovel,
    Nonfiction,
    Biography,
    Memoir,
    Travel,
    Podcast,
    Longread,
    Newsletter,
    Other,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum NodeKind {
    Folder,
    #[default]
    Document,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum DocType {
    #[default]
    Prose,
    Poem,
    ProsePoem,
    Screenplay,
    Stage,
    Comic,
    Game,
    Podcast,
    Essay,
    Letter,
    Markdown,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Status {
    #[default]
    Idea,
    Plan,
    Draft,
    Revision,
    Done,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Label {
    #[default]
    None,
    Red,
    Orange,
    Gold,
    Green,
    Blue,
    Violet,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CiteStyle {
    #[default]
    #[serde(alias = "AuthorYear")]
    AuthorYear,
    #[serde(alias = "Numeric")]
    Numeric,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarginNote {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub quote: String,
    #[serde(default)]
    pub body: String,
    #[serde(default)]
    pub resolved: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub content: String,
    #[serde(default)]
    pub created: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Node {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub kind: NodeKind,
    #[serde(default)]
    pub doc_type: DocType,
    #[serde(default)]
    pub status: Status,
    #[serde(default)]
    pub label: Label,
    #[serde(default)]
    pub synopsis: String,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub content: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub comments: Vec<MarginNote>,
    #[serde(default)]
    pub snapshots: Vec<Snapshot>,
    #[serde(default)]
    pub children: Vec<Node>,
    #[serde(default)]
    pub word_target: u32,
    #[serde(default = "default_true")]
    pub include: bool,
    #[serde(default)]
    pub origin: String,
    #[serde(default)]
    pub is_default_title: bool,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub file_ext: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub mime_type: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub asset_path: String,
    #[serde(default, skip_serializing_if = "is_zero_u64")]
    pub file_size: u64,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub media_kind: String,
}

impl Default for Node {
    fn default() -> Self {
        Self {
            id: String::new(),
            title: String::new(),
            kind: NodeKind::Document,
            doc_type: DocType::Prose,
            status: Status::Idea,
            label: Label::None,
            synopsis: String::new(),
            notes: String::new(),
            content: String::new(),
            tags: Vec::new(),
            comments: Vec::new(),
            snapshots: Vec::new(),
            children: Vec::new(),
            word_target: 0,
            include: true,
            origin: String::new(),
            is_default_title: false,
            file_ext: String::new(),
            mime_type: String::new(),
            asset_path: String::new(),
            file_size: 0,
            media_kind: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Character {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub role: String,
    #[serde(default)]
    pub pronouns: String,
    #[serde(default)]
    pub goal: String,
    #[serde(default)]
    pub need: String,
    #[serde(default)]
    pub flaw: String,
    #[serde(default)]
    pub fear: String,
    #[serde(default)]
    pub arc: String,
    #[serde(default)]
    pub appearance: String,
    #[serde(default)]
    pub voice: String,
    #[serde(default)]
    pub backstory: String,
    #[serde(default)]
    pub relations: String,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Place {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub atmosphere: String,
    #[serde(default)]
    pub purpose: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Artifact {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub kind: String,
    #[serde(default)]
    pub significance: String,
    #[serde(default)]
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Source {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub citekey: String,
    #[serde(default)]
    pub kind: String,
    #[serde(default)]
    pub authors: String,
    #[serde(default)]
    pub year: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub container: String,
    #[serde(default)]
    pub publisher: String,
    #[serde(default)]
    pub place: String,
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub accessed: String,
    #[serde(default)]
    pub abstract_text: String,
    #[serde(default)]
    pub excerpt: String,
    #[serde(default)]
    pub tags: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Beat {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub summary: String,
    #[serde(default)]
    pub act: u8,
    #[serde(default)]
    pub story_date: String,
    #[serde(default)]
    pub linked_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Plotline {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub color: String,
    #[serde(default)]
    pub beats: Vec<Beat>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct MindNode {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub parent_id: String,
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub x: f64,
    #[serde(default)]
    pub y: f64,
    #[serde(default)]
    pub color: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub doc_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GraphPoint {
    pub x: f64,
    pub y: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub z: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub subtitle: String,
    #[serde(default)]
    pub work_kind: WorkKind,
    #[serde(default)]
    pub premise: String,
    #[serde(default)]
    pub conflict: String,
    #[serde(default)]
    pub theme: String,
    #[serde(default)]
    pub epigraph: String,
    #[serde(default)]
    pub structure: String,
    #[serde(default = "default_scene_break")]
    pub scene_break: String,
    #[serde(default)]
    pub cite_style: CiteStyle,
    #[serde(default)]
    pub word_goal: u32,
    #[serde(default)]
    pub daily_goal: u32,
    #[serde(default)]
    pub binder: Vec<Node>,
    #[serde(default)]
    pub trash: Vec<Node>,
    #[serde(default)]
    pub pins: Vec<String>,
    #[serde(default)]
    pub characters: Vec<Character>,
    #[serde(default)]
    pub places: Vec<Place>,
    #[serde(default)]
    pub artifacts: Vec<Artifact>,
    #[serde(default)]
    pub sources: Vec<Source>,
    #[serde(default)]
    pub plotlines: Vec<Plotline>,
    #[serde(default)]
    pub mind: Vec<MindNode>,
    #[serde(default)]
    pub scratch: String,
    #[serde(default)]
    pub ai_custom_context: String,
    #[serde(default)]
    pub ai_strict_rules: String,
    #[serde(default, skip_serializing_if = "HashMap::is_empty")]
    pub graph_positions: HashMap<String, GraphPoint>,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub graph_link_mode: String,
    #[serde(default)]
    pub created: String,
    #[serde(default)]
    pub modified: String,
}

impl Default for Project {
    fn default() -> Self {
        Self {
            id: String::new(),
            title: String::new(),
            author: String::new(),
            subtitle: String::new(),
            work_kind: WorkKind::Novel,
            premise: String::new(),
            conflict: String::new(),
            theme: String::new(),
            epigraph: String::new(),
            structure: String::new(),
            scene_break: default_scene_break(),
            cite_style: CiteStyle::AuthorYear,
            word_goal: 0,
            daily_goal: 0,
            binder: Vec::new(),
            trash: Vec::new(),
            pins: Vec::new(),
            characters: Vec::new(),
            places: Vec::new(),
            artifacts: Vec::new(),
            sources: Vec::new(),
            plotlines: Vec::new(),
            mind: Vec::new(),
            scratch: String::new(),
            ai_custom_context: String::new(),
            ai_strict_rules: String::new(),
            graph_positions: HashMap::new(),
            graph_link_mode: String::new(),
            created: String::new(),
            modified: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSummary {
    pub id: String,
    pub title: String,
    pub author: String,
    pub work_kind: WorkKind,
    pub modified: String,
    pub words: u32,
    pub word_goal: u32,
}

pub fn words(text: &str) -> u32 {
    let mut count = 0u32;
    let mut in_word = false;
    for ch in text.chars() {
        if ch.is_alphanumeric() {
            if !in_word {
                count += 1;
                in_word = true;
            }
        } else if in_word && (ch == '-' || ch == '\'' || ch == '’') {
            // hyphen or apostrophe stays inside a word
        } else {
            in_word = false;
        }
    }
    count
}

pub fn walk<F: FnMut(&Node, usize)>(nodes: &[Node], depth: usize, f: &mut F) {
    for node in nodes {
        f(node, depth);
        walk(&node.children, depth + 1, f);
    }
}

pub fn walk_mut<F: FnMut(&mut Node)>(nodes: &mut [Node], f: &mut F) {
    for node in nodes {
        f(node);
        walk_mut(&mut node.children, f);
    }
}

pub fn total_words(nodes: &[Node]) -> u32 {
    let mut total = 0u32;
    walk(nodes, 0, &mut |node, _| {
        if node.kind == NodeKind::Document {
            total += words(&node.content);
        }
    });
    total
}

pub fn count_nodes(nodes: &[Node]) -> usize {
    let mut n = 0usize;
    walk(nodes, 0, &mut |_, _| n += 1);
    n
}

pub fn sanitize_filename(name: &str, fallback: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|ch| {
            if "\\/:*?\"<>|".contains(ch) || ch.is_control() || ch == '\u{200B}' {
                '-'
            } else {
                ch
            }
        })
        .collect();
    let trimmed = cleaned.trim().trim_matches('.').trim();
    if trimmed.is_empty() || trimmed == ".." {
        return fallback.to_string();
    }
    let upper = trimmed.to_ascii_uppercase();
    let reserved = matches!(
        upper.as_str(),
        "CON"
            | "PRN"
            | "AUX"
            | "NUL"
            | "COM1"
            | "COM2"
            | "COM3"
            | "COM4"
            | "COM5"
            | "COM6"
            | "COM7"
            | "COM8"
            | "COM9"
            | "LPT1"
            | "LPT2"
            | "LPT3"
            | "LPT4"
            | "LPT5"
            | "LPT6"
            | "LPT7"
            | "LPT8"
            | "LPT9"
    );
    let safe = if reserved {
        format!("_{trimmed}")
    } else {
        trimmed.to_string()
    };
    safe.chars().take(180).collect()
}

pub fn safe_id(id: &str) -> Result<(), String> {
    if !(8..=80).contains(&id.len()) {
        return Err("Некорректный идентификатор рукописи".into());
    }
    if !id
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err("Идентификатор рукописи содержит недопустимые символы".into());
    }
    Ok(())
}

const MAX_NODE_CHARS: usize = 10_000_000;
const MAX_NODES: usize = 250_000;

/// Auto-repairs structural metadata (invalid/missing IDs, overly long titles, duplicate node IDs,
/// missing timestamps) on imported or loaded projects without altering user text or `\u{200B}` markers.
pub fn normalize_project(project: &mut Project) {
    if safe_id(&project.id).is_err() {
        let cleaned: String = project
            .id
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
            .take(80)
            .collect();
        if safe_id(&cleaned).is_ok() {
            project.id = cleaned;
        } else {
            let millis = chrono::Local::now().timestamp_millis();
            project.id = format!("proj{millis:x}");
        }
    }

    if project.title.chars().count() > 300 {
        project.title = project.title.chars().take(300).collect();
    }

    let now = chrono::Local::now().to_rfc3339();
    if project.created.trim().is_empty() {
        project.created = now.clone();
    }
    if project.modified.trim().is_empty() {
        project.modified = now;
    }

    let mut seen = std::collections::HashSet::new();
    let mut counter: u64 = 1;
    let stamp = chrono::Local::now().timestamp_millis() as u64;
    let mut fix_nodes = |nodes: &mut [Node]| {
        walk_mut(nodes, &mut |node| {
            let needs_id = node.id.trim().is_empty() || !seen.insert(node.id.clone());
            if needs_id {
                loop {
                    let candidate = format!("node_{stamp:x}_{counter}");
                    counter += 1;
                    if seen.insert(candidate.clone()) {
                        node.id = candidate;
                        break;
                    }
                }
            }
        });
    };
    fix_nodes(&mut project.binder);
    fix_nodes(&mut project.trash);
}

pub fn validate(project: &Project) -> Result<(), String> {
    safe_id(&project.id)?;
    if project.title.chars().count() > 300 {
        return Err("Слишком длинное название".into());
    }
    if count_nodes(&project.binder) + project.trash.len() > MAX_NODES {
        return Err("Слишком много документов в рукописи".into());
    }
    let mut too_long = false;
    walk(&project.binder, 0, &mut |node, _| {
        if !too_long && node.content.len() > MAX_NODE_CHARS && node.content.chars().count() > MAX_NODE_CHARS {
            too_long = true;
        }
    });
    if too_long {
        return Err("Один из документов слишком велик".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_hyphenated_and_cyrillic() {
        assert_eq!(words("Море было серым."), 3);
        assert_eq!(words("кое-как и сегодня"), 3);
        assert_eq!(words(""), 0);
        assert_eq!(words("— тишина —"), 1);
    }

    #[test]
    fn rejects_path_ids() {
        assert!(safe_id("../secret").is_err());
        assert!(safe_id("abcd-1234").is_ok());
    }

    #[test]
    fn normalize_repairs_bad_ids_without_touching_content() {
        let mut project = Project {
            id: "../bad id".into(),
            title: "x".repeat(350),
            binder: vec![
                Node {
                    id: "".into(),
                    title: "\u{200B}Документ".into(),
                    content: "Важный текст".into(),
                    ..Node::default()
                },
                Node {
                    id: "dup".into(),
                    title: "A".into(),
                    ..Node::default()
                },
                Node {
                    id: "dup".into(),
                    title: "B".into(),
                    ..Node::default()
                },
            ],
            ..Project::default()
        };
        normalize_project(&mut project);
        assert!(validate(&project).is_ok());
        assert_eq!(project.binder[0].title, "\u{200B}Документ");
        assert_eq!(project.binder[0].content, "Важный текст");
        assert_ne!(project.binder[1].id, project.binder[2].id);
    }
}
