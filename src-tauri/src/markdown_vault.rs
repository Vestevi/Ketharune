use serde::Serialize;
use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

use crate::model::{DocType, GraphPoint, Label, Node, NodeKind, Project, Status};
use crate::store;

static COUNTER: AtomicU64 = AtomicU64::new(1);
const MAX_VAULT_DEPTH: usize = 32;
const MAX_INLINE_TEXT_BYTES: u64 = 8 * 1024 * 1024;

pub fn classify_file_ext(ext: &str) -> (&'static str, &'static str) {
    match ext {
        "pdf" => ("application/pdf", "pdf"),
        "png" => ("image/png", "image"),
        "jpg" | "jpeg" => ("image/jpeg", "image"),
        "gif" => ("image/gif", "image"),
        "webp" => ("image/webp", "image"),
        "bmp" => ("image/bmp", "image"),
        "ico" => ("image/x-icon", "image"),
        "avif" => ("image/avif", "image"),
        "tif" | "tiff" => ("image/tiff", "image"),
        "svg" => ("image/svg+xml", "image"),
        "mp3" => ("audio/mpeg", "audio"),
        "wav" => ("audio/wav", "audio"),
        "ogg" | "oga" => ("audio/ogg", "audio"),
        "flac" => ("audio/flac", "audio"),
        "m4a" => ("audio/mp4", "audio"),
        "aac" => ("audio/aac", "audio"),
        "opus" => ("audio/opus", "audio"),
        "weba" => ("audio/webm", "audio"),
        "mid" | "midi" => ("audio/midi", "audio"),
        "mp4" | "m4v" => ("video/mp4", "video"),
        "webm" => ("video/webm", "video"),
        "mov" => ("video/quicktime", "video"),
        "mkv" => ("video/x-matroska", "video"),
        "avi" => ("video/x-msvideo", "video"),
        "ogv" => ("video/ogg", "video"),
        "md" | "markdown" | "mdx" => ("text/markdown", "text"),
        "txt" | "log" | "fountain" | "srt" | "vtt" | "ass" => ("text/plain", "text"),
        "tex" => ("text/x-tex", "text"),
        "json" | "canvas" | "geojson" => ("application/json", "code"),
        "csv" => ("text/csv", "code"),
        "tsv" => ("text/tab-separated-values", "code"),
        "xml" | "opml" => ("application/xml", "code"),
        "html" | "htm" | "xhtml" => ("text/html", "code"),
        "css" | "scss" | "sass" | "less" => ("text/css", "code"),
        "js" | "mjs" | "cjs" | "jsx" => ("text/javascript", "code"),
        "ts" | "mts" | "tsx" => ("text/typescript", "code"),
        "py" => ("text/x-python", "code"),
        "rs" => ("text/x-rust", "code"),
        "c" | "h" | "cc" | "cpp" | "cxx" | "hpp" => ("text/x-c", "code"),
        "java" => ("text/x-java", "code"),
        "kt" | "kts" => ("text/x-kotlin", "code"),
        "go" => ("text/x-go", "code"),
        "rb" => ("text/x-ruby", "code"),
        "php" => ("text/x-php", "code"),
        "cs" => ("text/x-csharp", "code"),
        "swift" => ("text/x-swift", "code"),
        "lua" => ("text/x-lua", "code"),
        "sql" => ("application/sql", "code"),
        "yaml" | "yml" => ("application/yaml", "code"),
        "toml" => ("application/toml", "code"),
        "sh" | "bash" | "zsh" | "ps1" | "bat" | "cmd" | "ini" | "cfg" | "conf" | "env"
        | "properties" | "gradle" | "vue" | "svelte" | "graphql" | "gql" | "proto" | "diff"
        | "patch" | "bib" => ("text/plain", "code"),
        "doc" => ("application/msword", "binary"),
        "docx" => ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", "binary"),
        "xls" => ("application/vnd.ms-excel", "binary"),
        "xlsx" => ("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "binary"),
        "ppt" => ("application/vnd.ms-powerpoint", "binary"),
        "pptx" => ("application/vnd.openxmlformats-officedocument.presentationml.presentation", "binary"),
        "odt" => ("application/vnd.oasis.opendocument.text", "binary"),
        "zip" => ("application/zip", "binary"),
        "7z" => ("application/x-7z-compressed", "binary"),
        "rar" => ("application/vnd.rar", "binary"),
        "tar" => ("application/x-tar", "binary"),
        "gz" => ("application/gzip", "binary"),
        "epub" => ("application/epub+zip", "binary"),
        "sqlite" | "db" => ("application/vnd.sqlite3", "binary"),
        _ => ("application/octet-stream", "binary"),
    }
}

pub fn is_text_or_code_ext(ext: &str) -> bool {
    let (_, mk) = classify_file_ext(ext);
    mk == "text" || mk == "code" || ext == "svg"
}

fn hash_str(s: &str) -> u64 {
    let mut h: u64 = 1469598103934665603;
    for b in s.bytes() {
        h ^= b as u64;
        h = h.wrapping_mul(1099511628211);
    }
    h
}

fn parse_tags(props: &BTreeMap<String, String>) -> Vec<String> {
    props
        .get("tags")
        .or_else(|| props.get("tag"))
        .map(|v| {
            v.trim()
                .trim_start_matches('[')
                .trim_end_matches(']')
                .split([',', ' ', ';'])
                .map(|t| {
                    t.trim()
                        .trim_matches('"')
                        .trim_matches('\'')
                        .trim_start_matches('#')
                        .to_string()
                })
                .filter(|t| !t.is_empty())
                .collect()
        })
        .unwrap_or_default()
}

fn parse_status(props: &BTreeMap<String, String>) -> Status {
    match props.get("status").map(|s| s.to_lowercase()).as_deref() {
        Some("plan") => Status::Plan,
        Some("draft") => Status::Draft,
        Some("revision") => Status::Revision,
        Some("done") => Status::Done,
        _ => Status::Idea,
    }
}

fn parse_label(props: &BTreeMap<String, String>) -> Label {
    match props.get("label").map(|s| s.to_lowercase()).as_deref() {
        Some("red") => Label::Red,
        Some("orange") => Label::Orange,
        Some("gold") => Label::Gold,
        Some("green") => Label::Green,
        Some("blue") => Label::Blue,
        Some("violet") => Label::Violet,
        _ => Label::None,
    }
}

fn parse_doctype(props: &BTreeMap<String, String>) -> DocType {
    let raw = props
        .get("doctype")
        .or_else(|| props.get("docType"))
        .or_else(|| props.get("type"))
        .map(|s| s.to_lowercase())
        .unwrap_or_default();
    match raw.as_str() {
        "poem" | "poetry" | "стих" => DocType::Poem,
        "prosepoem" | "prose_poem" | "верлибр" => DocType::ProsePoem,
        "screenplay" | "script" | "кино" | "сценарий" => DocType::Screenplay,
        "stage" | "play" | "пьеса" => DocType::Stage,
        "comic" | "комикс" => DocType::Comic,
        "game" | "игра" => DocType::Game,
        "podcast" | "подкаст" => DocType::Podcast,
        "essay" | "эссе" => DocType::Essay,
        "letter" | "письмо" => DocType::Letter,
        "markdown" | "md" => DocType::Markdown,
        _ => DocType::Prose,
    }
}

fn parse_coord(props: &BTreeMap<String, String>, key: &str) -> Option<f64> {
    props
        .get(key)
        .and_then(|v| v.trim().parse::<f64>().ok())
        .filter(|n| n.is_finite())
}

#[derive(Default)]
struct FolderTrie {
    folders: BTreeMap<String, FolderTrie>,
    docs: Vec<Node>,
}

impl FolderTrie {
    fn insert(&mut self, dirs: &[&str], node: Node) {
        if let Some((first, rest)) = dirs.split_first() {
            self.folders
                .entry((*first).to_string())
                .or_default()
                .insert(rest, node);
        } else {
            self.docs.push(node);
        }
    }

    fn into_nodes(self) -> Vec<Node> {
        let mut out = Vec::with_capacity(self.folders.len() + self.docs.len());
        for (name, sub) in self.folders {
            let id = format!("fld{:x}", COUNTER.fetch_add(1, Ordering::Relaxed));
            out.push(Node {
                id,
                title: name,
                kind: NodeKind::Folder,
                children: sub.into_nodes(),
                ..Node::default()
            });
        }
        out.extend(self.docs);
        out
    }
}

#[derive(Serialize)]
pub struct VaultFile {
    pub path: String,
    pub title: String,
    pub content: String,
    pub properties: BTreeMap<String, String>,
    #[serde(default)]
    pub file_ext: String,
    #[serde(default)]
    pub mime_type: String,
    #[serde(default)]
    pub media_kind: String,
    #[serde(default)]
    pub file_size: u64,
    #[serde(skip_serializing)]
    pub source_path: Option<PathBuf>,
}

#[derive(Default)]
pub struct VaultImportBundle {
    pub files: Vec<VaultFile>,
    pub positions_by_path_or_title: HashMap<String, GraphPoint>,
}

fn norm_key(s: &str) -> String {
    s.replace('\\', "/")
        .trim()
        .trim_start_matches("./")
        .trim_end_matches(".md")
        .to_lowercase()
}

#[allow(dead_code)]
pub fn build_project(files: &[VaultFile], title: String) -> Project {
    build_project_with_positions(files, &HashMap::new(), title)
}

pub fn build_project_with_positions(
    files: &[VaultFile],
    external_positions: &HashMap<String, GraphPoint>,
    title: String,
) -> Project {
    build_project_internal(files, external_positions, title, None)
}

pub fn build_project_with_assets(
    projects_dir: &Path,
    files: &[VaultFile],
    external_positions: &HashMap<String, GraphPoint>,
    title: String,
) -> Project {
    build_project_internal(files, external_positions, title, Some(projects_dir))
}

fn build_project_internal(
    files: &[VaultFile],
    external_positions: &HashMap<String, GraphPoint>,
    title: String,
    projects_dir_for_assets: Option<&Path>,
) -> Project {
    let project_id = format!("proj{:x}", chrono::Local::now().timestamp_millis());
    let mut trie = FolderTrie::default();
    let mut graph_positions: HashMap<String, GraphPoint> = HashMap::new();

    for f in files {
        let comps: Vec<&str> = f.path.split('/').filter(|c| !c.is_empty()).collect();
        let Some((last, dirs)) = comps.split_last() else {
            continue;
        };
        let synopsis = f
            .properties
            .get("synopsis")
            .or_else(|| f.properties.get("summary"))
            .or_else(|| f.properties.get("description"))
            .cloned()
            .unwrap_or_default();
        let word_target = f
            .properties
            .get("wordTarget")
            .or_else(|| f.properties.get("word_target"))
            .and_then(|v| v.parse::<u32>().ok())
            .unwrap_or(0);
        let mut notes = f.properties.get("notes").cloned().unwrap_or_default();
        let extra_meta: Vec<String> = f
            .properties
            .iter()
            .filter(|(k, _)| {
                !matches!(
                    k.as_str(),
                    "title"
                        | "tags"
                        | "status"
                        | "label"
                        | "type"
                        | "docType"
                        | "doc_type"
                        | "synopsis"
                        | "summary"
                        | "description"
                        | "notes"
                        | "wordTarget"
                        | "word_target"
                        | "x"
                        | "y"
                        | "z"
                        | "pos_x"
                        | "pos_y"
                        | "pos_z"
                )
            })
            .map(|(k, v)| format!("{k}: {v}"))
            .collect();
        if !extra_meta.is_empty() {
            if !notes.is_empty() {
                notes.push_str("\n\n");
            }
            notes.push_str(&extra_meta.join("\n"));
        }
        let doc_id = format!("doc{:x}", hash_str(&f.path));
        let file_ext = if !f.file_ext.is_empty() {
            f.file_ext.clone()
        } else {
            Path::new(last)
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.to_lowercase())
                .unwrap_or_else(|| "md".into())
        };
        let (fallback_mime, fallback_mk) = classify_file_ext(&file_ext);
        let mime_type = if !f.mime_type.is_empty() {
            f.mime_type.clone()
        } else {
            fallback_mime.to_string()
        };
        let media_kind = if !f.media_kind.is_empty() {
            f.media_kind.clone()
        } else {
            fallback_mk.to_string()
        };
        let mut asset_path = String::new();
        let mut file_size = f.file_size;
        if f.content.is_empty() {
            if let (Some(pdir), Some(src)) = (projects_dir_for_assets, f.source_path.as_ref()) {
                if src.is_file() {
                    let preferred = if file_ext.is_empty() {
                        doc_id.clone()
                    } else {
                        format!("{doc_id}.{file_ext}")
                    };
                    if let Ok((saved_name, sz)) = store::copy_asset_file(pdir, &project_id, src, &preferred) {
                        asset_path = saved_name;
                        file_size = sz;
                    }
                }
            }
        }
        let doc_type = if file_ext == "md" || file_ext == "markdown" {
            let parsed = parse_doctype(&f.properties);
            if matches!(parsed, DocType::Prose) {
                DocType::Markdown
            } else {
                parsed
            }
        } else {
            parse_doctype(&f.properties)
        };
        let include = matches!(file_ext.as_str(), "md" | "markdown" | "txt");
        let mut node = Node {
            id: doc_id.clone(),
            title: f.title.clone(),
            kind: NodeKind::Document,
            doc_type,
            content: f.content.clone(),
            synopsis,
            notes,
            include,
            word_target,
            tags: parse_tags(&f.properties),
            status: parse_status(&f.properties),
            label: parse_label(&f.properties),
            file_ext,
            mime_type,
            asset_path,
            file_size,
            media_kind,
            ..Node::default()
        };
        if node.title.is_empty() {
            node.title = Path::new(last)
                .file_stem()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| (*last).to_string());
        }

        // Preserve explicit coordinates from YAML frontmatter first, then from canvas/graph JSON
        let fm_x = parse_coord(&f.properties, "x").or_else(|| parse_coord(&f.properties, "pos_x"));
        let fm_y = parse_coord(&f.properties, "y").or_else(|| parse_coord(&f.properties, "pos_y"));
        let fm_z = parse_coord(&f.properties, "z").or_else(|| parse_coord(&f.properties, "pos_z"));
        if let (Some(x), Some(y)) = (fm_x, fm_y) {
            graph_positions.insert(doc_id, GraphPoint { x, y, z: fm_z });
        } else {
            let path_key = norm_key(&f.path);
            let title_key = norm_key(&node.title);
            let file_stem_key = norm_key(last);
            if let Some(pt) = external_positions
                .get(&path_key)
                .or_else(|| external_positions.get(&title_key))
                .or_else(|| external_positions.get(&file_stem_key))
            {
                graph_positions.insert(doc_id, pt.clone());
            }
        }

        trie.insert(dirs, node);
    }

    let binder = trie.into_nodes();
    let now = chrono::Local::now().to_rfc3339();
    Project {
        id: project_id,
        title,
        binder,
        graph_positions,
        graph_link_mode: "vault".to_string(),
        created: now.clone(),
        modified: now,
        ..Project::default()
    }
}

fn parse_frontmatter(text: &str) -> (BTreeMap<String, String>, String) {
    let mut props: BTreeMap<String, String> = BTreeMap::new();
    let normalized = text.strip_prefix('\u{feff}').unwrap_or(text).replace("\r\n", "\n");
    let mut lines = normalized.lines();
    if lines.next().map(|l| l.trim() == "---").unwrap_or(false) {
        let mut header_lines: Vec<&str> = Vec::new();
        let mut body_start_line: Option<usize> = None;
        for (idx, raw_line) in normalized.lines().enumerate().skip(1) {
            if raw_line.trim() == "---" {
                body_start_line = Some(idx + 1);
                break;
            }
            header_lines.push(raw_line);
        }
        if let Some(start_idx) = body_start_line {
            let mut active_list_key: Option<String> = None;
            for raw_line in header_lines {
                let line = raw_line.trim();
                if line.is_empty() || line.starts_with('#') {
                    continue;
                }
                if let Some(item) = line.strip_prefix("- ") {
                    if let Some(ref key) = active_list_key {
                        let cleaned = item.trim().trim_matches('"').trim_matches('\'');
                        if !cleaned.is_empty() {
                            let entry = props.entry(key.clone()).or_default();
                            if !entry.is_empty() {
                                entry.push(',');
                            }
                            entry.push_str(cleaned);
                        }
                    }
                    continue;
                }
                if let Some((k, v)) = line.split_once(':') {
                    let key = k.trim().to_string();
                    let val = v.trim().trim_matches('"').trim_matches('\'').to_string();
                    if !key.is_empty() {
                        if val.is_empty() {
                            active_list_key = Some(key.clone());
                        } else {
                            active_list_key = None;
                            props.insert(key, val);
                        }
                    }
                }
            }
            let body: String = normalized
                .lines()
                .skip(start_idx)
                .collect::<Vec<_>>()
                .join("\n");
            return (props, body.trim_start_matches('\n').to_string());
        }
    }
    (props, normalized)
}

fn parse_canvas_positions(json_text: &str, out: &mut HashMap<String, GraphPoint>) {
    let Ok(val) = serde_json::from_str::<serde_json::Value>(json_text) else {
        return;
    };
    let Some(nodes) = val.get("nodes").and_then(|v| v.as_array()) else {
        return;
    };
    for node in nodes {
        let Some(x) = node.get("x").and_then(|v| v.as_f64()).filter(|n| n.is_finite()) else {
            continue;
        };
        let Some(y) = node.get("y").and_then(|v| v.as_f64()).filter(|n| n.is_finite()) else {
            continue;
        };
        let z = node.get("z").and_then(|v| v.as_f64()).filter(|n| n.is_finite());
        let label = node
            .get("file")
            .or_else(|| node.get("title"))
            .or_else(|| node.get("path"))
            .or_else(|| node.get("text"))
            .and_then(|v| v.as_str());
        if let Some(key) = label {
            let nk = norm_key(key);
            if !nk.is_empty() {
                out.entry(nk).or_insert(GraphPoint { x, y, z });
            }
        }
    }
}

fn parse_positions_json(json_text: &str, out: &mut HashMap<String, GraphPoint>) {
    let Ok(val) = serde_json::from_str::<serde_json::Value>(json_text) else {
        return;
    };
    // Support { nodes: [{ title, x, y, z }] } or { positions: { key: { x, y, z } } }
    if val.get("nodes").and_then(|v| v.as_array()).is_some() {
        parse_canvas_positions(json_text, out);
    }
    if let Some(obj) = val.get("positions").and_then(|v| v.as_object()) {
        for (k, v) in obj {
            let Some(x) = v.get("x").and_then(|n| n.as_f64()).filter(|n| n.is_finite()) else {
                continue;
            };
            let Some(y) = v.get("y").and_then(|n| n.as_f64()).filter(|n| n.is_finite()) else {
                continue;
            };
            let z = v.get("z").and_then(|n| n.as_f64()).filter(|n| n.is_finite());
            out.entry(norm_key(k)).or_insert(GraphPoint { x, y, z });
        }
    }
}

fn collect(dir: &Path, base: &Path, depth: usize, bundle: &mut VaultImportBundle) {
    if depth > MAX_VAULT_DEPTH {
        return;
    }
    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        if entry.file_type().map(|t| t.is_symlink()).unwrap_or(false) {
            continue;
        }
        let path = entry.path();
        if path.is_dir() {
            // Skip hidden dot-folders (.git, .trash, app config folders)
            if path
                .file_name()
                .map(|n| n.to_string_lossy().starts_with('.'))
                .unwrap_or(false)
            {
                continue;
            }
            collect(&path, base, depth + 1, bundle);
        } else {
            let ext_low = path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.to_lowercase())
                .unwrap_or_default();
            let rel = path.strip_prefix(base).unwrap_or(&path);
            let rel_str = rel.to_string_lossy().replace('\\', "/");
            let file_size = entry.metadata().map(|m| m.len()).unwrap_or(0);
            let (mime_type, media_kind) = classify_file_ext(&ext_low);
            let stem_title = path
                .file_stem()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| "Без названия".into());

            if ext_low == "md" || ext_low == "markdown" {
                if let Ok(bytes) = fs::read(&path) {
                    let raw = String::from_utf8(bytes)
                        .unwrap_or_else(|e| String::from_utf8_lossy(e.as_bytes()).into_owned());
                    let (props, content) = parse_frontmatter(&raw);
                    let title = props
                        .get("title")
                        .cloned()
                        .filter(|s| !s.is_empty())
                        .unwrap_or(stem_title);
                    bundle.files.push(VaultFile {
                        path: rel_str,
                        title,
                        content,
                        properties: props,
                        file_ext: ext_low,
                        mime_type: mime_type.to_string(),
                        media_kind: media_kind.to_string(),
                        file_size,
                        source_path: None,
                    });
                }
            } else if is_text_or_code_ext(&ext_low) && file_size <= MAX_INLINE_TEXT_BYTES {
                if let Ok(bytes) = fs::read(&path) {
                    if let Ok(text) = String::from_utf8(bytes) {
                        // Do NOT import .canvas card board pixel coordinates into global graphPositions:
                        // canvas cards have their own 2D board layout and connect as edges in the graph instead!
                        if ext_low == "json" {
                            let fname = path
                                .file_name()
                                .map(|n| n.to_string_lossy().to_lowercase())
                                .unwrap_or_default();
                            if fname.contains("graph") || fname.contains("position") {
                                parse_positions_json(&text, &mut bundle.positions_by_path_or_title);
                            }
                        }
                        bundle.files.push(VaultFile {
                            path: rel_str,
                            title: stem_title,
                            content: text,
                            properties: BTreeMap::new(),
                            file_ext: ext_low,
                            mime_type: mime_type.to_string(),
                            media_kind: media_kind.to_string(),
                            file_size,
                            source_path: None,
                        });
                    } else {
                        bundle.files.push(VaultFile {
                            path: rel_str,
                            title: stem_title,
                            content: String::new(),
                            properties: BTreeMap::new(),
                            file_ext: ext_low,
                            mime_type: mime_type.to_string(),
                            media_kind: "binary".to_string(),
                            file_size,
                            source_path: Some(path),
                        });
                    }
                }
            } else {
                // Binary/media/large file — keep exact bytes on disk in project assets dir
                bundle.files.push(VaultFile {
                    path: rel_str,
                    title: stem_title,
                    content: String::new(),
                    properties: BTreeMap::new(),
                    file_ext: ext_low,
                    mime_type: mime_type.to_string(),
                    media_kind: media_kind.to_string(),
                    file_size,
                    source_path: Some(path),
                });
            }
        }
    }
}

pub fn import_vault(dir: &str) -> Result<VaultImportBundle, String> {
    let base = PathBuf::from(dir);
    if !base.is_dir() {
        return Err("Указанная папка не найдена".into());
    }
    let mut bundle = VaultImportBundle::default();
    collect(&base, &base, 0, &mut bundle);
    bundle.files.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(bundle)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preserves_nested_folder_hierarchy_and_yaml_lists() {
        let (props, body) = parse_frontmatter(
            "---\r\ntitle: Сцена 1\r\ntags:\r\n  - магия\r\n  - ночь\r\nx: 120.5\r\ny: -45\r\n---\r\nТекст сцены.",
        );
        assert_eq!(body, "Текст сцены.");
        assert_eq!(parse_tags(&props), vec!["магия", "ночь"]);

        let files = vec![VaultFile {
            path: "Акт 1/Глава 1/Сцена 1.md".into(),
            title: "Сцена 1".into(),
            content: body,
            properties: props,
            file_ext: "md".into(),
            mime_type: "text/markdown".into(),
            media_kind: "text".into(),
            file_size: 20,
            source_path: None,
        }];
        let project = build_project(&files, "Книга".into());
        assert_eq!(project.graph_link_mode, "vault");
        assert_eq!(project.binder.len(), 1);
        assert_eq!(project.binder[0].kind, NodeKind::Folder);
        assert_eq!(project.binder[0].title, "Акт 1");
        assert_eq!(project.binder[0].children[0].kind, NodeKind::Folder);
        assert_eq!(project.binder[0].children[0].title, "Глава 1");
        let doc = &project.binder[0].children[0].children[0];
        assert_eq!(doc.title, "Сцена 1");
        assert_eq!(doc.file_ext, "md");
        let gp = project.graph_positions.get(&doc.id).expect("frontmatter position preserved");
        assert!((gp.x - 120.5).abs() < 1e-6);
        assert!((gp.y - (-45.0)).abs() < 1e-6);
    }

    #[test]
    fn vault_import_keeps_canvas_json_and_excludes_board_coords_from_graph() {
        let base = std::env::temp_dir().join(format!("ketharune-vault-canvas-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(&base).unwrap();
        fs::write(base.join("Intro.md"), "Hello").unwrap();
        fs::write(
            base.join("Board.canvas"),
            r#"{"nodes":[{"id":"1","type":"file","file":"Intro.md","x":300,"y":150,"width":400,"height":400}],"edges":[]}"#,
        )
        .unwrap();
        let bundle = import_vault(&base.to_string_lossy()).unwrap();
        assert!(bundle.positions_by_path_or_title.is_empty());
        let project = build_project_with_positions(&bundle.files, &bundle.positions_by_path_or_title, "Book".into());
        assert!(project.graph_positions.is_empty());
        let canvas_node = project.binder.iter().find(|n| n.file_ext == "canvas").expect("canvas node");
        assert!(!canvas_node.include);
        assert!(canvas_node.content.contains("Intro.md"));
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn imports_mixed_extensions_and_preserves_binary_assets() {
        let base = std::env::temp_dir().join(format!("ketharune-vault-mixed-{}", std::process::id()));
        let pdir = std::env::temp_dir().join(format!("ketharune-vault-out-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let _ = fs::remove_dir_all(&pdir);
        fs::create_dir_all(base.join("media")).unwrap();
        fs::create_dir_all(&pdir).unwrap();
        fs::write(base.join("Note.md"), "# Hi\n[[diagram.png]]").unwrap();
        fs::write(base.join("data.json"), "{\"a\": 1, \"b\": true}").unwrap();
        let png_bytes = vec![137u8, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4];
        fs::write(base.join("media/diagram.png"), &png_bytes).unwrap();

        let bundle = import_vault(&base.to_string_lossy()).unwrap();
        assert_eq!(bundle.files.len(), 3);
        let proj = build_project_with_assets(&pdir, &bundle.files, &bundle.positions_by_path_or_title, "Vault".into());
        assert_eq!(proj.graph_link_mode, "vault");

        let json_node = proj.binder.iter().find(|n| n.file_ext == "json").expect("json node");
        assert_eq!(json_node.content, "{\"a\": 1, \"b\": true}");
        assert_eq!(json_node.media_kind, "code");

        let media_folder = proj.binder.iter().find(|n| n.kind == NodeKind::Folder && n.title == "media").unwrap();
        let png_node = &media_folder.children[0];
        assert_eq!(png_node.file_ext, "png");
        assert_eq!(png_node.media_kind, "image");
        assert!(!png_node.asset_path.is_empty());
        let saved = store::read_asset_bytes(&pdir, &proj.id, &png_node.asset_path).unwrap();
        assert_eq!(saved, png_bytes);

        let _ = fs::remove_dir_all(&base);
        let _ = fs::remove_dir_all(&pdir);
    }
}
