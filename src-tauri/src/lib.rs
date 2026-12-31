mod academy_store;
mod ai;
mod artboard_asm;
mod artboard_engine;
mod asm_kernels;
mod compile;
mod continuity;
mod database;
mod diff;
mod engine;
mod export;
mod file_studio;
mod focus;
mod grammar;
mod graph_engine;
mod i18n_store;
mod model;
mod markdown_vault;
mod native_bridge;
mod project_index;
mod search;
mod spellcheck_pro;
mod store;
mod style;
mod templates;
mod timeline;
#[cfg(test)]
mod stress_tests;

use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
#[cfg(not(target_os = "android"))]
use std::process::Command;

use database::{
    AlterTableAction, ColumnDefInput, DbInfo, QueryRowsRequest, SqlExecResult, TableRowsResult,
    TableSchema,
};
use export::{ExportFormat, ExportOptions};
use focus::{FocusSession, ProductivityReport, WritingStreak};
use grammar::{ReadabilityMetrics, TextComplexity};
use model::{DocType, Node, NodeKind, Project, ProjectSummary, Status};
use search::{SearchQuery, SearchResult};
use serde::Deserialize;
use style::StyleReport;
use tauri::{AppHandle, Manager};
use templates::ProjectTemplate;
use timeline::{ConflictTracker, StoryArc, TimelineEvent};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CompileRequest {
    project: Project,
    format: String,
    include_titles: bool,
    include_synopses: bool,
    include_notes: bool,
    front_matter: bool,
}

fn portable_base() -> Option<PathBuf> {
    static CACHED: std::sync::OnceLock<Option<PathBuf>> = std::sync::OnceLock::new();
    CACHED
        .get_or_init(|| {
            let exe = std::env::current_exe().ok()?;
            let dir = exe.parent()?.to_path_buf();
            if dir.join("portable.txt").is_file() {
                Some(dir)
            } else {
                None
            }
        })
        .clone()
}

fn configure_portable_env() -> Option<PathBuf> {
    let base = portable_base()?;
    let data = base.join("KetharuneData");
    fs::create_dir_all(&data).ok()?;
    #[cfg(target_os = "windows")]
    {
        let roaming = data.join("AppData").join("Roaming");
        let local = data.join("AppData").join("Local");
        let webview = local.join("EBWebView");
        fs::create_dir_all(&roaming).ok()?;
        fs::create_dir_all(&local).ok()?;
        fs::create_dir_all(&webview).ok()?;
        std::env::set_var("APPDATA", roaming);
        std::env::set_var("LOCALAPPDATA", local);
        let user_data = format!("--user-data-dir=\"{}\"", webview.display());
        let existing = std::env::var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").unwrap_or_default();
        let args = if existing.is_empty() {
            user_data
        } else {
            format!("{} {}", user_data, existing)
        };
        std::env::set_var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", args);
    }
    Some(base)
}

fn app_data_base(app: &AppHandle) -> Result<PathBuf, String> {
    if let Some(base) = portable_base() {
        let dir = base.join("KetharuneData");
        fs::create_dir_all(&dir).map_err(|err| err.to_string())?;
        return Ok(dir);
    }

    app.path().app_data_dir().map_err(|err| err.to_string())
}

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    store::projects_dir(&app_data_base(app)?)
}

fn papers_dir(app: &AppHandle) -> Result<PathBuf, String> {
    if let Some(base) = portable_base() {
        let dir = base.join("KetharuneDocuments");
        fs::create_dir_all(&dir).map_err(|err| err.to_string())?;
        return store::export_dir(&dir);
    }

    let base = app
        .path()
        .document_dir()
        .or_else(|_| app.path().app_data_dir())
        .map_err(|err| err.to_string())?;
    store::export_dir(&base)
}

/// Ограничивает объём текста для анализа, чтобы избежать зависаний и OOM на больших проектах.
fn cap_text(s: &str) -> String {
    const MAX: usize = 250_000;
    if s.len() <= MAX {
        return s.to_string();
    }
    let mut end = MAX;
    while end > 0 && !s.is_char_boundary(end) {
        end -= 1;
    }
    s[..end].to_string()
}

/// Безопасный запуск анализа: паника внутри не роняет приложение, а возвращает результат для пустого текста.
fn safe_analyze<T>(text: &str, f: impl Fn(&str) -> T + std::panic::UnwindSafe) -> T {
    let capped = cap_text(text);
    match std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| f(&capped))) {
        Ok(v) => v,
        Err(_) => f(""),
    }
}

async fn run_blocking<T, F>(f: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, String> + Send + 'static,
{
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| format!("Ошибка фоновой задачи: {e}"))?
}

async fn run_blocking_infallible<T, F>(f: F) -> T
where
    T: Default + Send + 'static,
    F: FnOnce() -> T + Send + 'static,
{
    tauri::async_runtime::spawn_blocking(f)
        .await
        .unwrap_or_default()
}

#[derive(Debug, Deserialize)]
struct GraphJsonNode {
    id: String,
    title: String,
    #[serde(default)]
    kind: String,
    #[serde(default)]
    content: String,
    #[serde(default)]
    tags: Vec<String>,
    #[serde(default)]
    folder: String,
}

#[derive(Debug, Deserialize)]
struct GraphJsonEdge {
    source: String,
    target: String,
    #[serde(default)]
    kind: String,
}

#[derive(Debug, Deserialize)]
struct GraphJsonImport {
    #[serde(default)]
    project: String,
    #[serde(default)]
    title: String,
    nodes: Vec<GraphJsonNode>,
    edges: Vec<GraphJsonEdge>,
}

fn try_import_graph_json(clean: &str, fallback_title: Option<&str>) -> Option<Project> {
    let parsed: GraphJsonImport = serde_json::from_str(clean).ok()?;
    if parsed.nodes.is_empty() {
        return None;
    }
    let mut id_to_idx: HashMap<String, usize> = HashMap::with_capacity(parsed.nodes.len());
    let mut id_to_title: HashMap<String, String> = HashMap::with_capacity(parsed.nodes.len());
    let mut docs: Vec<Node> = Vec::with_capacity(parsed.nodes.len());
    let mut used_titles: std::collections::HashSet<String> =
        std::collections::HashSet::with_capacity(parsed.nodes.len());
    let stamp = chrono::Local::now().timestamp_millis() as u64;

    for (idx, gn) in parsed.nodes.into_iter().enumerate() {
        if !gn.kind.is_empty() && gn.kind != "doc" && gn.kind != "document" {
            continue;
        }
        let raw_base: String = gn.title.chars().take(200).collect();
        let base_title = if raw_base.trim().is_empty() {
            format!("Заметка {}", idx + 1)
        } else {
            raw_base
        };
        let mut title = base_title.clone();
        let mut suffix = 2usize;
        while !used_titles.insert(title.trim().to_lowercase()) {
            title = format!("{base_title} ({suffix})");
            suffix += 1;
        }
        let doc_id = format!("gdoc_{stamp:x}_{idx}");
        id_to_idx.insert(gn.id.clone(), docs.len());
        id_to_title.insert(gn.id, title.clone());
        docs.push(Node {
            id: doc_id,
            title,
            kind: NodeKind::Document,
            doc_type: DocType::Prose,
            status: Status::Idea,
            content: gn.content,
            tags: gn.tags,
            origin: gn.folder,
            ..Node::default()
        });
    }

    if docs.is_empty() {
        return None;
    }

    let mut links_per_doc: Vec<Vec<String>> = vec![Vec::new(); docs.len()];
    for e in parsed.edges {
        if !e.kind.is_empty() && e.kind != "link" {
            continue;
        }
        if let (Some(&s_idx), Some(t_title)) = (id_to_idx.get(&e.source), id_to_title.get(&e.target))
        {
            links_per_doc[s_idx].push(t_title.clone());
        }
    }
    for (doc, links) in docs.iter_mut().zip(links_per_doc) {
        if !links.is_empty() {
            let mut buf = String::with_capacity(links.len() * 16);
            for t_title in links {
                let link_tok = format!("[[{t_title}]]");
                if !doc.content.contains(&link_tok) {
                    buf.push_str(&link_tok);
                    buf.push('\n');
                }
            }
            if !buf.is_empty() {
                if !doc.content.is_empty() && !doc.content.ends_with('\n') {
                    doc.content.push_str("\n\n");
                }
                doc.content.push_str(&buf);
            }
        }
    }

    let now = chrono::Local::now().to_rfc3339();
    let title = if !parsed.project.trim().is_empty() {
        parsed.project
    } else if !parsed.title.trim().is_empty() {
        parsed.title
    } else if let Some(ft) = fallback_title.filter(|s| !s.trim().is_empty()) {
        ft.to_string()
    } else {
        "Импортированный граф".to_string()
    };

    Some(Project {
        id: format!("imp{stamp:x}"),
        title,
        binder: docs,
        created: now.clone(),
        modified: now,
        ..Project::default()
    })
}

fn import_project_inner(
    dir: &std::path::Path,
    raw: &str,
    fallback_title: Option<&str>,
) -> Result<Project, String> {
    let clean = raw.trim_start_matches('\u{FEFF}');
    let trimmed = clean.trim_start();
    // 1. Check Graph JSON (nodes + edges) FIRST so graph files with a "title" key aren't misread as empty Ketharune projects!
    let mut project: Project = if let Some(graph_proj) = try_import_graph_json(clean, fallback_title)
    {
        graph_proj
    } else if trimmed.starts_with('{') {
        let val: serde_json::Value =
            serde_json::from_str(clean).map_err(|err| format!("Это не файл Ketharune: {err}"))?;
        let looks_like_ketharune = val.get("binder").is_some_and(|v| v.is_array())
            || val.get("characters").is_some_and(|v| v.is_array());
        if !looks_like_ketharune {
            return Err(
                "JSON-файл не похож на проект Ketharune (отсутствует раздел binder или nodes/edges)."
                    .into(),
            );
        }
        serde_json::from_value::<Project>(val)
            .map_err(|err| format!("Это не файл Ketharune: {err}"))?
    } else if !trimmed.is_empty() && !trimmed.starts_with('[') {
        let now = chrono::Local::now().to_rfc3339();
        Project {
            id: format!("imp{:x}", chrono::Local::now().timestamp_millis()),
            title: fallback_title
                .filter(|s| !s.trim().is_empty())
                .unwrap_or("Импортированный проект")
                .into(),
            binder: vec![Node {
                id: "doc1".into(),
                title: fallback_title
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or("Импортированный текст")
                    .into(),
                kind: NodeKind::Document,
                content: clean.to_string(),
                ..Node::default()
            }],
            created: now.clone(),
            modified: now,
            ..Project::default()
        }
    } else {
        return Err("Неподдерживаемый формат файла для импорта.".into());
    };
    model::normalize_project(&mut project);
    let mut attempts = 0u32;
    while dir.join(format!("{}.json", project.id)).exists() && attempts < 10 {
        let millis = chrono::Local::now().timestamp_millis();
        project.id = format!("copy{millis:x}_{attempts}");
        attempts += 1;
    }
    store::save_project(dir, project)
}

#[tauri::command]
async fn list_projects(app: AppHandle) -> Result<Vec<ProjectSummary>, String> {
    let dir = data_dir(&app)?;
    run_blocking(move || store::list_projects(&dir)).await
}

#[tauri::command]
async fn load_project(app: AppHandle, id: String) -> Result<Project, String> {
    let dir = data_dir(&app)?;
    run_blocking(move || store::load_project(&dir, &id)).await
}

#[tauri::command]
async fn save_project(app: AppHandle, project: Project) -> Result<Project, String> {
    let dir = data_dir(&app)?;
    run_blocking(move || store::save_project(&dir, project)).await
}

#[tauri::command]
async fn save_project_fast(
    app: AppHandle,
    project: Project,
) -> Result<store::SaveProjectReceipt, String> {
    let dir = data_dir(&app)?;
    run_blocking(move || store::save_project_receipt(&dir, project)).await
}

#[tauri::command]
fn artboard_engine_info() -> artboard_asm::SimdCapabilities {
    artboard_engine::engine_capabilities()
}

#[tauri::command]
fn native_engine_info() -> artboard_asm::SimdCapabilities {
    artboard_engine::engine_capabilities()
}

#[tauri::command]
fn native_bridge_info(app: AppHandle) -> Result<native_bridge::BridgeInfo, String> {
    let dir = data_dir(&app)?;
    native_bridge::ensure_bridge(dir)
}

#[tauri::command]
async fn artboard_transform_bin(
    request: tauri::ipc::Request<'_>,
) -> Result<tauri::ipc::Response, String> {
    let width = parse_header_u32(&request, "x-width")?;
    let height = parse_header_u32(&request, "x-height")?;
    let op = request
        .headers()
        .get("x-op")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("flipH")
        .to_string();
    let rgba = extract_raw_body(request)?;
    let out = run_blocking(move || {
        let (nw, nh, buf) = artboard_engine::transform_rgba(&rgba, width, height, &op)?;
        let mut framed = Vec::with_capacity(8 + buf.len());
        framed.extend_from_slice(&nw.to_le_bytes());
        framed.extend_from_slice(&nh.to_le_bytes());
        framed.extend_from_slice(&buf);
        Ok(framed)
    })
    .await?;
    Ok(tauri::ipc::Response::new(out))
}

#[tauri::command]
async fn artboard_resize_bin(
    request: tauri::ipc::Request<'_>,
) -> Result<tauri::ipc::Response, String> {
    let src_w = parse_header_u32(&request, "x-src-w")?;
    let src_h = parse_header_u32(&request, "x-src-h")?;
    let dst_w = parse_header_u32(&request, "x-dst-w")?;
    let dst_h = parse_header_u32(&request, "x-dst-h")?;
    let rgba = extract_raw_body(request)?;
    let out =
        run_blocking(move || artboard_engine::resize_rgba_fast(&rgba, src_w, src_h, dst_w, dst_h))
            .await?;
    Ok(tauri::ipc::Response::new(out))
}

#[tauri::command]
async fn graph_step_force_2d_bin(
    request: tauri::ipc::Request<'_>,
) -> Result<tauri::ipc::Response, String> {
    let payload = extract_raw_body(request)?;
    let out = run_blocking(move || graph_engine::step_force_2d_binary(&payload)).await?;
    Ok(tauri::ipc::Response::new(out))
}

#[tauri::command]
async fn graph_step_force_3d_bin(
    request: tauri::ipc::Request<'_>,
) -> Result<tauri::ipc::Response, String> {
    let payload = extract_raw_body(request)?;
    let out = run_blocking(move || graph_engine::step_force_3d_binary(&payload)).await?;
    Ok(tauri::ipc::Response::new(out))
}

#[tauri::command]
async fn graph_project_3d_bin(
    request: tauri::ipc::Request<'_>,
) -> Result<tauri::ipc::Response, String> {
    let payload = extract_raw_body(request)?;
    let out = run_blocking(move || graph_engine::project_3d_points_binary(&payload)).await?;
    Ok(tauri::ipc::Response::new(out))
}

#[tauri::command]
async fn search_bm25_project(
    project: Project,
    query: String,
    limit: Option<usize>,
) -> Vec<search::Bm25Hit> {
    let cap = limit.unwrap_or(12).clamp(1, 100);
    run_blocking_infallible(move || search::search_bm25_project(&project, &query, cap)).await
}

fn parse_header_u32(request: &tauri::ipc::Request<'_>, name: &str) -> Result<u32, String> {
    request
        .headers()
        .get(name)
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.parse::<u32>().ok())
        .ok_or_else(|| format!("Отсутствует или некорректен заголовок {name}"))
}

fn extract_raw_body(request: tauri::ipc::Request<'_>) -> Result<Vec<u8>, String> {
    match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => Ok(bytes.clone()),
        tauri::ipc::InvokeBody::Json(_) => {
            Err("Ожидалось бинарное тело ArrayBuffer/Uint8Array".into())
        }
    }
}

#[tauri::command]
async fn artboard_flood_fill_bin(
    request: tauri::ipc::Request<'_>,
) -> Result<tauri::ipc::Response, String> {
    let width = parse_header_u32(&request, "x-width")?;
    let height = parse_header_u32(&request, "x-height")?;
    let sx = parse_header_u32(&request, "x-sx")?;
    let sy = parse_header_u32(&request, "x-sy")?;
    let r = parse_header_u32(&request, "x-r")?.min(255) as u8;
    let g = parse_header_u32(&request, "x-g")?.min(255) as u8;
    let b = parse_header_u32(&request, "x-b")?.min(255) as u8;
    let a = parse_header_u32(&request, "x-a")?.min(255) as u8;
    let tol = parse_header_u32(&request, "x-tol")?.min(255);
    let mut rgba = extract_raw_body(request)?;
    let out = run_blocking(move || {
        let changed =
            artboard_engine::flood_fill_rgba(&mut rgba, width, height, sx, sy, [r, g, b, a], tol);
        let mut framed = Vec::with_capacity(rgba.len() + 1);
        framed.push(if changed { 1u8 } else { 0u8 });
        framed.extend_from_slice(&rgba);
        Ok(framed)
    })
    .await?;
    Ok(tauri::ipc::Response::new(out))
}

#[tauri::command]
async fn artboard_apply_filters_bin(
    request: tauri::ipc::Request<'_>,
) -> Result<tauri::ipc::Response, String> {
    let width = parse_header_u32(&request, "x-width")?;
    let height = parse_header_u32(&request, "x-height")?;
    let params_json = request
        .headers()
        .get("x-params")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("{}");
    let params: artboard_engine::ArtboardFilterRequest =
        serde_json::from_str(params_json).map_err(|e| format!("Некорректные параметры фильтра: {e}"))?;
    let mut rgba = extract_raw_body(request)?;
    let out = run_blocking(move || {
        artboard_engine::apply_filters_rgba(&mut rgba, width, height, &params);
        Ok(rgba)
    })
    .await?;
    Ok(tauri::ipc::Response::new(out))
}

#[tauri::command]
async fn artboard_encode_png_bin(
    request: tauri::ipc::Request<'_>,
) -> Result<tauri::ipc::Response, String> {
    let width = parse_header_u32(&request, "x-width")?;
    let height = parse_header_u32(&request, "x-height")?;
    let rgba = extract_raw_body(request)?;
    let png_bytes =
        run_blocking(move || artboard_engine::encode_png_fast(&rgba, width, height)).await?;
    Ok(tauri::ipc::Response::new(png_bytes))
}

#[tauri::command]
async fn artboard_composite_premul_bin(
    request: tauri::ipc::Request<'_>,
) -> Result<tauri::ipc::Response, String> {
    let mut payload = extract_raw_body(request)?;
    if payload.is_empty() || payload.len() % 8 != 0 {
        return Err("Ожидались два равных буфера RGBA (dst || src)".into());
    }
    let out = run_blocking(move || {
        let half = payload.len() / 2;
        let (dst, src) = payload.split_at_mut(half);
        artboard_engine::composite_premul_over_rgba(dst, src);
        payload.truncate(half);
        Ok(payload)
    })
    .await?;
    Ok(tauri::ipc::Response::new(out))
}

#[tauri::command]
async fn delete_project(app: AppHandle, id: String) -> Result<(), String> {
    let dir = data_dir(&app)?;
    run_blocking(move || store::delete_project(&dir, &id)).await
}

#[tauri::command]
async fn import_project(app: AppHandle, raw: String) -> Result<Project, String> {
    let dir = data_dir(&app)?;
    run_blocking(move || import_project_inner(&dir, &raw, None)).await
}

#[tauri::command]
async fn import_project_file(app: AppHandle, path: String) -> Result<Project, String> {
    let dir = data_dir(&app)?;
    run_blocking(move || {
        let raw = std::fs::read_to_string(&path).map_err(|e| format!("Ошибка чтения файла: {e}"))?;
        let fallback_title = PathBuf::from(&path)
            .file_stem()
            .map(|s| s.to_string_lossy().to_string());
        import_project_inner(&dir, &raw, fallback_title.as_deref())
    })
    .await
}

#[tauri::command]
async fn analyze_text(text: String, creative: bool, scripted: bool) -> StyleReport {
    run_blocking_infallible(move || safe_analyze(&text, |t| style::analyze(t, creative, scripted)))
        .await
}

#[tauri::command]
async fn compile_manuscript(request: CompileRequest) -> String {
    run_blocking_infallible(move || {
        compile::compile(
            &request.project,
            &request.format,
            compile::CompileOptions {
                include_titles: request.include_titles,
                include_synopses: request.include_synopses,
                include_notes: request.include_notes,
                front_matter: request.front_matter,
            },
        )
    })
    .await
}

#[tauri::command]
fn diff_snapshot(before: String, after: String) -> Vec<diff::DiffRow> {
    diff::diff_lines(&before, &after)
}

#[tauri::command]
fn export_text(app: AppHandle, filename: String, text: String) -> Result<String, String> {
    let dir = papers_dir(&app)?;
    let path = store::write_export(&dir, &filename, &text)?;
    #[cfg(not(target_os = "android"))]
    if let Some(folder) = path.parent() {
        #[cfg(target_os = "windows")]
        let _ = Command::new("explorer").arg(folder).spawn();
        #[cfg(target_os = "macos")]
        let _ = Command::new("open").arg(folder).spawn();
        #[cfg(all(unix, not(target_os = "macos")))]
        let _ = Command::new("xdg-open").arg(folder).spawn();
    }
    Ok(path.display().to_string())
}

#[tauri::command]
async fn pick_save_path(app: AppHandle, default_name: String) -> Option<String> {
    use tauri_plugin_dialog::DialogExt;
    let path = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_file_name(&default_name)
            .blocking_save_file()
    })
    .await
    .ok()
    .flatten()?;
    Some(path.to_string())
}

fn export_bytes(
    project: &Project,
    format: &ExportFormat,
    options: &ExportOptions,
) -> Result<Vec<u8>, String> {
    match format {
        ExportFormat::Html => Ok(export::generate_html_content(project, options).into_bytes()),
        ExportFormat::Epub => export::export_to_epub(project, options),
        ExportFormat::Docx => export::export_to_docx(project, options),
        ExportFormat::Odt => export::export_to_odt(project, options),
        ExportFormat::Rtf => Ok(export::export_to_rtf(project, options).into_bytes()),
        ExportFormat::Pdf => export::export_to_pdf(project, options),
        ExportFormat::Fdx => Ok(export::export_to_fdx(project)?.into_bytes()),
        ExportFormat::LaTeX => Ok(export::export_to_latex(project, options).into_bytes()),
        ExportFormat::ManuscriptArchive | ExportFormat::Xml => {
            export::export_to_manuscript_archive(project)
        }
        ExportFormat::Json => {
            serde_json::to_vec_pretty(project).map_err(|e| format!("Ошибка сериализации JSON: {e}"))
        }
        ExportFormat::MarkdownArchive => Ok(compile::compile(
            project,
            "md",
            compile::CompileOptions {
                include_titles: options.include_titles,
                include_synopses: options.include_synopses,
                include_notes: options.include_notes,
                front_matter: options.include_metadata,
            },
        )
        .into_bytes()),
        ExportFormat::Yaml => {
            let mut out = String::new();
            out.push_str("---\n");
            out.push_str(&format!("title: {:?}\n", project.title));
            if !project.author.trim().is_empty() {
                out.push_str(&format!("author: {:?}\n", project.author.trim()));
            }
            if !project.subtitle.trim().is_empty() {
                out.push_str(&format!("subtitle: {:?}\n", project.subtitle.trim()));
            }
            out.push_str("---\n\n");
            out.push_str(&compile::compile(
                project,
                "md",
                compile::CompileOptions {
                    include_titles: options.include_titles,
                    include_synopses: options.include_synopses,
                    include_notes: options.include_notes,
                    front_matter: false,
                },
            ));
            Ok(out.into_bytes())
        }
        _ => Ok(compile::compile(
            project,
            format_string(format),
            compile::CompileOptions {
                include_titles: options.include_titles,
                include_synopses: options.include_synopses,
                include_notes: options.include_notes,
                front_matter: options.include_metadata,
            },
        )
        .into_bytes()),
    }
}

// === Новые команды для расширенного функционала ===

#[tauri::command]
async fn export_project(
    app: AppHandle,
    project: Project,
    format: ExportFormat,
    options: ExportOptions,
) -> Result<String, String> {
    let dir = papers_dir(&app)?;
    run_blocking(move || {
        let safe_title = model::sanitize_filename(&project.title, "рукопись");
        let filename = format!("{safe_title}.{}", format_extension(&format));
        let content = export_bytes(&project, &format, &options)?;
        let path = dir.join(&filename);
        std::fs::write(&path, content).map_err(|e| e.to_string())?;
        Ok(path.display().to_string())
    })
    .await
}

#[tauri::command]
async fn export_project_to(
    path: String,
    project: Project,
    format: ExportFormat,
    options: ExportOptions,
) -> Result<(), String> {
    run_blocking(move || {
        let content = export_bytes(&project, &format, &options)?;
        std::fs::write(&path, content).map_err(|e| format!("Ошибка записи файла: {e}"))
    })
    .await
}

#[tauri::command]
async fn export_manuscript_archive_to(path: String, project: Project) -> Result<(), String> {
    run_blocking(move || {
        let content = export::export_to_manuscript_archive(&project)?;
        std::fs::write(&path, content).map_err(|e| format!("Ошибка записи файла: {e}"))
    })
    .await
}

fn format_extension(format: &ExportFormat) -> &str {
    match format {
        ExportFormat::Markdown => "md",
        ExportFormat::PlainText => "txt",
        ExportFormat::Html => "html",
        ExportFormat::Epub => "epub",
        ExportFormat::Pdf => "pdf",
        ExportFormat::Docx => "docx",
        ExportFormat::Odt => "odt",
        ExportFormat::Rtf => "rtf",
        ExportFormat::LaTeX => "tex",
        ExportFormat::Fountain => "fountain",
        ExportFormat::Fdx => "fdx",
        ExportFormat::Celtx => "celtx",
        ExportFormat::Json => "json",
        ExportFormat::Yaml => "yaml",
        ExportFormat::Xml => "xml",
        _ => "txt",
    }
}

fn format_string(format: &ExportFormat) -> &str {
    match format {
        ExportFormat::Markdown => "md",
        ExportFormat::Html => "html",
        ExportFormat::Fountain => "fountain",
        _ => "txt",
    }
}

#[tauri::command]
async fn calculate_readability(text: String) -> ReadabilityMetrics {
    run_blocking_infallible(move || safe_analyze(&text, grammar::calculate_readability)).await
}

#[tauri::command]
async fn analyze_text_complexity(text: String) -> TextComplexity {
    run_blocking_infallible(move || safe_analyze(&text, grammar::analyze_complexity)).await
}

#[tauri::command]
async fn get_simplification_suggestions(text: String) -> Vec<(String, String)> {
    run_blocking_infallible(move || safe_analyze(&text, grammar::suggest_simplifications)).await
}

#[tauri::command]
async fn save_focus_session(app: AppHandle, session: FocusSession) -> Result<(), String> {
    let dir = data_dir(&app)?;
    run_blocking(move || store::save_focus_session(&dir, session)).await
}

#[tauri::command]
async fn load_focus_sessions(
    app: AppHandle,
    project_id: String,
) -> Result<Vec<FocusSession>, String> {
    let dir = data_dir(&app)?;
    run_blocking(move || store::load_focus_sessions(&dir, &project_id)).await
}

#[tauri::command]
async fn get_productivity_report(
    app: AppHandle,
    project_id: String,
) -> Result<ProductivityReport, String> {
    let dir = data_dir(&app)?;
    run_blocking(move || {
        let sessions = store::load_focus_sessions(&dir, &project_id)?;
        Ok(std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            focus::generate_productivity_report(&sessions)
        }))
        .unwrap_or_else(|_| focus::generate_productivity_report(&[])))
    })
    .await
}

#[tauri::command]
async fn get_writing_streak(app: AppHandle, project_id: String) -> Result<WritingStreak, String> {
    let dir = data_dir(&app)?;
    run_blocking(move || {
        let sessions = store::load_focus_sessions(&dir, &project_id)?;
        Ok(std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            focus::calculate_streak(&sessions)
        }))
        .unwrap_or_else(|_| focus::calculate_streak(&[])))
    })
    .await
}

#[tauri::command]
fn get_total_ram_bytes() -> u64 {
    static CACHED_RAM: std::sync::OnceLock<u64> = std::sync::OnceLock::new();
    *CACHED_RAM.get_or_init(|| {
        #[cfg(target_os = "windows")]
        {
            #[repr(C)]
            struct MemoryStatusEx {
                dw_length: u32,
                dw_memory_load: u32,
                ull_total_phys: u64,
                ull_avail_phys: u64,
                ull_total_page_file: u64,
                ull_avail_page_file: u64,
                ull_total_virtual: u64,
                ull_avail_virtual: u64,
                ull_avail_extended_virtual: u64,
            }
            extern "system" {
                fn GlobalMemoryStatusEx(lp_buffer: *mut MemoryStatusEx) -> i32;
            }
            let mut status = MemoryStatusEx {
                dw_length: std::mem::size_of::<MemoryStatusEx>() as u32,
                dw_memory_load: 0,
                ull_total_phys: 0,
                ull_avail_phys: 0,
                ull_total_page_file: 0,
                ull_avail_page_file: 0,
                ull_total_virtual: 0,
                ull_avail_virtual: 0,
                ull_avail_extended_virtual: 0,
            };
            // SAFETY: status has valid layout and initialized dw_length per Win32 GlobalMemoryStatusEx contract.
            let ok = unsafe { GlobalMemoryStatusEx(&mut status) };
            if ok != 0 && status.ull_total_phys > 0 {
                return status.ull_total_phys;
            }
        }
        #[cfg(any(target_os = "android", target_os = "linux"))]
        {
            if let Ok(meminfo) = std::fs::read_to_string("/proc/meminfo") {
                for line in meminfo.lines() {
                    if let Some(rest) = line.strip_prefix("MemTotal:") {
                        if let Some(kb) = rest.split_whitespace().next() {
                            if let Ok(kb) = kb.parse::<u64>() {
                                return kb * 1024;
                            }
                        }
                    }
                }
            }
        }
        // Fallback: 8 GB
        8 * 1024 * 1024 * 1024
    })
}

#[tauri::command]
fn generate_story_arc(arc_type: String) -> StoryArc {
    match arc_type.as_str() {
        "hero_journey" => timeline::generate_hero_journey_template(),
        "three_act" => timeline::generate_three_act_template(),
        "five_act" => timeline::generate_five_act_template(),
        "save_the_cat" => timeline::generate_save_the_cat_template(),
        "fichtean" => timeline::generate_fichtean_template(),
        "seven_point" => timeline::generate_seven_point_template(),
        "story_circle" => timeline::generate_story_circle_template(),
        "kishotenketsu" => timeline::generate_kishotenketsu_template(),
        _ => timeline::generate_three_act_template(),
    }
}

#[tauri::command]
async fn save_timeline_events(
    app: AppHandle,
    project_id: String,
    events: Vec<TimelineEvent>,
) -> Result<(), String> {
    let dir = data_dir(&app)?;
    run_blocking(move || store::save_timeline(&dir, &project_id, events)).await
}

#[tauri::command]
async fn load_timeline_events(
    app: AppHandle,
    project_id: String,
) -> Result<Vec<TimelineEvent>, String> {
    let dir = data_dir(&app)?;
    run_blocking(move || store::load_timeline(&dir, &project_id)).await
}

#[tauri::command]
fn analyze_timeline_conflicts(events: Vec<TimelineEvent>) -> Vec<String> {
    std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        timeline::analyze_timeline_conflicts(&events)
    }))
    .unwrap_or_default()
}

#[tauri::command]
async fn search_in_project(project: Project, query: SearchQuery) -> Vec<SearchResult> {
    run_blocking_infallible(move || search::search_project(&project, &query)).await
}

#[tauri::command]
async fn analyze_project_metrics(
    docs: Vec<engine::ComputeDocInput>,
) -> engine::ProjectMetricsReport {
    run_blocking_infallible(move || engine::analyze_project_metrics(&docs)).await
}

#[tauri::command]
async fn extract_graph_links_batch(
    docs: Vec<engine::ComputeDocInput>,
) -> engine::GraphLinksBatchReport {
    run_blocking_infallible(move || engine::extract_graph_links_batch(&docs)).await
}

#[tauri::command]
async fn write_text_file(path: String, content: String) -> Result<(), String> {
    run_blocking(move || {
        std::fs::write(&path, content).map_err(|e| format!("Ошибка записи файла: {}", e))
    })
    .await
}

#[tauri::command]
async fn write_binary_file(path: String, base64_data: String) -> Result<(), String> {
    run_blocking(move || {
        let payload = base64_data
            .split_once(',')
            .map(|(_, b)| b)
            .unwrap_or(&base64_data);
        let bytes = store::base64_decode(payload.trim())?;
        std::fs::write(&path, bytes).map_err(|e| format!("Ошибка записи файла: {}", e))
    })
    .await
}

#[tauri::command]
async fn import_markdown_vault_files(dir: String) -> Result<Vec<markdown_vault::VaultFile>, String> {
    run_blocking(move || Ok(markdown_vault::import_vault(&dir)?.files)).await
}

#[tauri::command]
async fn import_markdown_vault(app: AppHandle, dir: String) -> Result<Project, String> {
    let data = data_dir(&app)?;
    run_blocking(move || {
        let bundle = markdown_vault::import_vault(&dir)?;
        if bundle.files.is_empty() {
            return Err("В выбранной папке не найдено файлов.".into());
        }
        let title = PathBuf::from(&dir)
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "Импорт Markdown".into());
        let mut project = markdown_vault::build_project_with_assets(
            &data,
            &bundle.files,
            &bundle.positions_by_path_or_title,
            title,
        );
        model::normalize_project(&mut project);
        store::save_project(&data, project)
    })
    .await
}

#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ImportedAssetNode {
    pub(crate) title: String,
    pub(crate) file_ext: String,
    pub(crate) mime_type: String,
    pub(crate) media_kind: String,
    pub(crate) file_size: u64,
    pub(crate) content: String,
    pub(crate) asset_path: String,
}

#[tauri::command]
async fn import_project_asset_files(
    app: AppHandle,
    project_id: String,
    paths: Vec<String>,
) -> Result<Vec<ImportedAssetNode>, String> {
    let data = data_dir(&app)?;
    run_blocking(move || {
        const MAX_TEXT: u64 = 8 * 1024 * 1024;
        let mut out = Vec::with_capacity(paths.len());
        for raw_path in paths {
            let p = PathBuf::from(&raw_path);
            if !p.is_file() {
                continue;
            }
            let file_ext = p
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.to_lowercase())
                .unwrap_or_default();
            let title = p
                .file_stem()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| "Без названия".into());
            let file_size = fs::metadata(&p).map(|m| m.len()).unwrap_or(0);
            let (mime_type, media_kind) = markdown_vault::classify_file_ext(&file_ext);

            if markdown_vault::is_text_or_code_ext(&file_ext) && file_size <= MAX_TEXT {
                if let Ok(bytes) = fs::read(&p) {
                    if let Ok(text) = String::from_utf8(bytes) {
                        out.push(ImportedAssetNode {
                            title,
                            file_ext,
                            mime_type: mime_type.to_string(),
                            media_kind: media_kind.to_string(),
                            file_size,
                            content: text,
                            asset_path: String::new(),
                        });
                        continue;
                    }
                }
            }

            let preferred = p
                .file_name()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| "asset.bin".into());
            let (asset_path, copied_size) = store::copy_asset_file(&data, &project_id, &p, &preferred)?;
            out.push(ImportedAssetNode {
                title,
                file_ext,
                mime_type: mime_type.to_string(),
                media_kind: if media_kind == "text" || media_kind == "code" {
                    "binary".to_string()
                } else {
                    media_kind.to_string()
                },
                file_size: copied_size,
                content: String::new(),
                asset_path,
            });
        }
        Ok(out)
    })
    .await
}

#[tauri::command]
async fn import_project_asset_bytes(
    app: AppHandle,
    project_id: String,
    file_name: String,
    base64_data: String,
) -> Result<ImportedAssetNode, String> {
    let data = data_dir(&app)?;
    run_blocking(move || {
        const MAX_TEXT: usize = 8 * 1024 * 1024;
        let bytes = store::base64_decode(&base64_data)?;
        let p = PathBuf::from(&file_name);
        let file_ext = p
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_lowercase())
            .unwrap_or_default();
        let title = p
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| file_name.clone());
        let file_size = bytes.len() as u64;
        let (mime_type, media_kind) = markdown_vault::classify_file_ext(&file_ext);

        if markdown_vault::is_text_or_code_ext(&file_ext) && bytes.len() <= MAX_TEXT {
            if let Ok(text) = String::from_utf8(bytes.clone()) {
                return Ok(ImportedAssetNode {
                    title,
                    file_ext,
                    mime_type: mime_type.to_string(),
                    media_kind: media_kind.to_string(),
                    file_size,
                    content: text,
                    asset_path: String::new(),
                });
            }
        }

        let asset_path = store::store_asset_bytes(&data, &project_id, &file_name, &bytes)?;
        Ok(ImportedAssetNode {
            title,
            file_ext,
            mime_type: mime_type.to_string(),
            media_kind: if media_kind == "text" || media_kind == "code" {
                "binary".to_string()
            } else {
                media_kind.to_string()
            },
            file_size,
            content: String::new(),
            asset_path,
        })
    })
    .await
}

#[tauri::command]
async fn read_project_asset_base64(
    app: AppHandle,
    project_id: String,
    asset_path: String,
) -> Result<String, String> {
    let data = data_dir(&app)?;
    run_blocking(move || {
        let bytes = store::read_asset_bytes(&data, &project_id, &asset_path)?;
        Ok(store::base64_encode(&bytes))
    })
    .await
}

#[tauri::command]
async fn open_project_asset_external(
    app: AppHandle,
    project_id: String,
    asset_path: String,
) -> Result<(), String> {
    let data = data_dir(&app)?;
    let full = store::resolve_asset_full_path(&data, &project_id, &asset_path)?;
    if !full.is_file() {
        return Err("Файл проекта не найден на диске.".into());
    }
    #[cfg(target_os = "windows")]
    {
        Command::new("cmd")
            .args(["/C", "start", ""])
            .arg(&full)
            .spawn()
            .map_err(|e| format!("Не удалось открыть файл: {e}"))?;
        Ok(())
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&full)
            .spawn()
            .map_err(|e| format!("Не удалось открыть файл: {e}"))?;
        return Ok(());
    }
    #[cfg(all(unix, not(target_os = "android"), not(target_os = "macos")))]
    {
        Command::new("xdg-open")
            .arg(&full)
            .spawn()
            .map_err(|e| format!("Не удалось открыть файл: {e}"))?;
        return Ok(());
    }
    #[cfg(target_os = "android")]
    {
        Err("Открытие во внешнем приложении не поддерживается на Android — сохраните копию файла.".into())
    }
}

#[tauri::command]
async fn export_project_asset(
    app: AppHandle,
    project_id: String,
    asset_path: String,
    dest_path: String,
) -> Result<(), String> {
    let data = data_dir(&app)?;
    run_blocking(move || store::export_asset_file(&data, &project_id, &asset_path, &dest_path)).await
}

#[tauri::command]
async fn delete_project_asset(
    app: AppHandle,
    project_id: String,
    asset_path: String,
) -> Result<(), String> {
    let data = data_dir(&app)?;
    run_blocking(move || store::delete_asset_file(&data, &project_id, &asset_path)).await
}

#[tauri::command]
async fn create_project_file(
    app: AppHandle,
    project_id: String,
    file_name: String,
    initial_text: String,
) -> Result<ImportedAssetNode, String> {
    let data = data_dir(&app)?;
    run_blocking(move || file_studio::create_starter_file(&data, &project_id, &file_name, &initial_text)).await
}

#[tauri::command]
async fn inspect_project_asset(
    app: AppHandle,
    project_id: String,
    asset_path: String,
    file_ext: String,
) -> Result<file_studio::AssetInspection, String> {
    let data = data_dir(&app)?;
    run_blocking(move || file_studio::inspect_asset(&data, &project_id, &asset_path, &file_ext)).await
}

#[tauri::command]
async fn analyze_grammar(text: String) -> Vec<grammar::GrammarIssue> {
    run_blocking_infallible(move || safe_analyze(&text, grammar::check_grammar)).await
}

#[tauri::command]
fn analyze_conflict_trackers(events: Vec<TimelineEvent>) -> Vec<ConflictTracker> {
    timeline::build_conflict_trackers(&events)
}

#[tauri::command]
fn analyze_themes(events: Vec<TimelineEvent>) -> Vec<timeline::ThematicElement> {
    timeline::analyze_themes(&events)
}

#[tauri::command]
async fn export_manuscript_archive(app: AppHandle, project: Project) -> Result<String, String> {
    let dir = papers_dir(&app)?;
    run_blocking(move || {
        let safe_title = model::sanitize_filename(&project.title, "рукопись");
        let filename = format!("{safe_title}.scriv");
        let content = export::export_to_manuscript_archive(&project)?;
        let path = dir.join(&filename);
        std::fs::write(&path, content).map_err(|e| e.to_string())?;
        Ok(path.display().to_string())
    })
    .await
}

#[tauri::command]
async fn import_manuscript_archive(app: AppHandle, path: String) -> Result<Project, String> {
    let data_dir = data_dir(&app)?;
    run_blocking(move || {
        let data = std::fs::read(&path).map_err(|e| format!("Ошибка чтения файла: {}", e))?;
        let mut project = export::import_from_manuscript_archive(&data)?;
        model::normalize_project(&mut project);
        store::save_project(&data_dir, project)
    })
    .await
}

#[tauri::command]
async fn ai_chat(config: ai::AiConfig, messages: Vec<ai::AiMessage>) -> Result<String, String> {
    ai::chat(&config, &messages).await
}

#[tauri::command]
async fn ai_local_status() -> ai::LocalStatus {
    ai::local_status().await
}

#[tauri::command]
async fn ai_test_connection(config: ai::AiConfig) -> ai::AiConnectionCheck {
    ai::test_connection(&config).await
}

#[tauri::command]
async fn ai_pull_model(model: String) -> Result<String, String> {
    ai::pull_model(&model).await
}

#[tauri::command]
async fn ai_download_ollama() -> Result<String, String> {
    ai::download_ollama().await
}

#[tauri::command]
async fn ai_start_ollama() -> Result<String, String> {
    ai::start_ollama().await
}

#[tauri::command]
async fn export_project_pdf(
    project: Project,
    path: String,
    options: ExportOptions,
) -> Result<(), String> {
    run_blocking(move || {
        let content = export::export_to_pdf(&project, &options)?;
        std::fs::write(&path, content).map_err(|e| format!("Ошибка записи PDF: {}", e))
    })
    .await
}

#[tauri::command]
async fn find_and_replace_in_project(
    mut project: Project,
    query: SearchQuery,
    replacement: String,
) -> (Project, usize) {
    run_blocking_infallible(move || {
        let count = search::find_and_replace(&mut project, &query, &replacement);
        (project, count)
    })
    .await
}

#[tauri::command]
fn list_project_templates(app: AppHandle) -> Result<Vec<ProjectTemplate>, String> {
    Ok(templates::list_templates(&app_data_base(&app)?))
}

#[tauri::command]
fn create_project_template(
    app: AppHandle,
    template: ProjectTemplate,
) -> Result<ProjectTemplate, String> {
    templates::create_template(&app_data_base(&app)?, template)
}

#[tauri::command]
fn delete_project_template(app: AppHandle, id: String) -> Result<(), String> {
    templates::delete_template(&app_data_base(&app)?, &id)
}

#[tauri::command]
fn create_project_from_template(app: AppHandle, template_id: String) -> Result<Project, String> {
    let templates = templates::list_templates(&app_data_base(&app)?);
    let template = templates
        .iter()
        .find(|t| t.id == template_id)
        .ok_or_else(|| "Шаблон не найден".to_string())?;

    Ok(templates::apply_template(template))
}

#[tauri::command]
fn create_project_from_template_data(template: ProjectTemplate) -> Result<Project, String> {
    Ok(templates::apply_template(&template))
}

#[tauri::command]
fn create_blank_project(title: String) -> Result<Project, String> {
    let now = chrono::Local::now().to_rfc3339();
    let ts = chrono::Local::now().timestamp_millis();
    let project_title = if title.trim().is_empty() {
        "Новый проект".to_string()
    } else {
        title
    };
    let blank = Node {
        id: format!("doc{ts:x}"),
        title: "\u{200B}Новый документ".to_string(),
        kind: NodeKind::Document,
        doc_type: DocType::Prose,
        status: Status::Idea,
        ..Node::default()
    };
    Ok(Project {
        id: format!("proj{ts:x}"),
        title: project_title,
        binder: vec![blank],
        created: now.clone(),
        modified: now,
        ..Project::default()
    })
}

#[tauri::command]
fn read_initial_language(app: AppHandle) -> Option<String> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(base) = app_data_base(&app) {
        candidates.push(base.join("initial_language.txt"));
    }
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        candidates.push(
            PathBuf::from(local)
                .join("Ketharune")
                .join("initial_language.txt"),
        );
    }
    if let Some(dir) = std::env::current_exe()
        .ok()
        .and_then(|e| e.parent().map(|d| d.to_path_buf()))
    {
        candidates.push(dir.join("initial_language.txt"));
    }

    let mut resolved: Option<String> = None;
    for path in &candidates {
        if !path.is_file() {
            continue;
        }
        if resolved.is_none() {
            if let Ok(raw) = std::fs::read_to_string(path) {
                let lang = raw.trim().trim_start_matches('\u{FEFF}').to_string();
                if matches!(
                    lang.as_str(),
                    "ru" | "en" | "es" | "fr" | "de" | "pt" | "it" | "ar" | "hi" | "id" | "tr"
                        | "vi" | "ja" | "zh" | "ko" | "hy" | "kk" | "uk" | "be" | "uz" | "az"
                        | "ky" | "tg" | "tk" | "ro" | "ka"
                ) {
                    resolved = Some(lang);
                }
            }
        }
        let _ = std::fs::remove_file(path);
    }
    resolved
}

#[tauri::command]
async fn db_list(app: AppHandle, project_id: String) -> Result<Vec<DbInfo>, String> {
    let base = app_data_base(&app)?;
    run_blocking(move || database::list_databases(&base, &project_id)).await
}

#[tauri::command]
async fn db_create(app: AppHandle, project_id: String, name: String) -> Result<DbInfo, String> {
    let base = app_data_base(&app)?;
    run_blocking(move || database::create_database(&base, &project_id, &name)).await
}

#[tauri::command]
async fn db_rename(
    app: AppHandle,
    project_id: String,
    old_name: String,
    new_name: String,
) -> Result<DbInfo, String> {
    let base = app_data_base(&app)?;
    run_blocking(move || database::rename_database(&base, &project_id, &old_name, &new_name)).await
}

#[tauri::command]
async fn db_delete(app: AppHandle, project_id: String, name: String) -> Result<(), String> {
    let base = app_data_base(&app)?;
    run_blocking(move || database::delete_database(&base, &project_id, &name)).await
}

#[tauri::command]
async fn db_list_tables(
    app: AppHandle,
    project_id: String,
    db_name: String,
) -> Result<Vec<TableSchema>, String> {
    let base = app_data_base(&app)?;
    run_blocking(move || database::list_tables(&base, &project_id, &db_name)).await
}

#[tauri::command]
async fn db_create_table(
    app: AppHandle,
    project_id: String,
    db_name: String,
    table_name: String,
    columns: Vec<ColumnDefInput>,
) -> Result<TableSchema, String> {
    let base = app_data_base(&app)?;
    run_blocking(move || database::create_table(&base, &project_id, &db_name, &table_name, columns))
        .await
}

#[tauri::command]
async fn db_alter_table(
    app: AppHandle,
    project_id: String,
    db_name: String,
    action: AlterTableAction,
) -> Result<(), String> {
    let base = app_data_base(&app)?;
    run_blocking(move || database::alter_table(&base, &project_id, &db_name, action)).await
}

#[tauri::command]
async fn db_query_rows(
    app: AppHandle,
    project_id: String,
    db_name: String,
    request: QueryRowsRequest,
) -> Result<TableRowsResult, String> {
    let base = app_data_base(&app)?;
    run_blocking(move || database::query_rows(&base, &project_id, &db_name, request)).await
}

#[tauri::command]
async fn db_insert_row(
    app: AppHandle,
    project_id: String,
    db_name: String,
    table: String,
    values: HashMap<String, serde_json::Value>,
) -> Result<i64, String> {
    let base = app_data_base(&app)?;
    run_blocking(move || database::insert_row(&base, &project_id, &db_name, &table, values)).await
}

#[tauri::command]
async fn db_update_cell(
    app: AppHandle,
    project_id: String,
    db_name: String,
    table: String,
    rowid: i64,
    column: String,
    value: serde_json::Value,
) -> Result<(), String> {
    let base = app_data_base(&app)?;
    run_blocking(move || {
        database::update_cell(&base, &project_id, &db_name, &table, rowid, &column, value)
    })
    .await
}

#[tauri::command]
async fn db_delete_rows(
    app: AppHandle,
    project_id: String,
    db_name: String,
    table: String,
    rowids: Vec<i64>,
) -> Result<usize, String> {
    let base = app_data_base(&app)?;
    run_blocking(move || database::delete_rows(&base, &project_id, &db_name, &table, rowids)).await
}

#[tauri::command]
async fn db_execute_sql(
    app: AppHandle,
    project_id: String,
    db_name: String,
    sql: String,
) -> Result<SqlExecResult, String> {
    let base = app_data_base(&app)?;
    run_blocking(move || database::execute_sql(&base, &project_id, &db_name, &sql)).await
}

#[tauri::command]
async fn db_export_sql(
    app: AppHandle,
    project_id: String,
    db_name: String,
) -> Result<String, String> {
    let base = app_data_base(&app)?;
    run_blocking(move || database::export_sql(&base, &project_id, &db_name)).await
}

#[tauri::command]
async fn db_sync_project(
    app: AppHandle,
    project_id: String,
    db_name: String,
    project: Project,
) -> Result<usize, String> {
    let base = app_data_base(&app)?;
    run_blocking(move || database::sync_project(&base, &project_id, &db_name, &project)).await
}

#[tauri::command]
async fn proofread_text_native(
    text: String,
    options: Option<spellcheck_pro::ProofreadOptions>,
) -> Result<Vec<spellcheck_pro::ProofreadIssue>, String> {
    let opts = options.unwrap_or_default();
    run_blocking(move || Ok(spellcheck_pro::proofread_text(&text, &opts))).await
}

#[tauri::command]
async fn analyze_continuity_native(
    project: Project,
) -> Result<continuity::ContinuityReport, String> {
    run_blocking(move || Ok(continuity::analyze_project_continuity_native(&project))).await
}

#[tauri::command]
async fn sync_project_index_native(
    project_id: String,
    docs: Vec<project_index::IndexDocInput>,
) -> Result<project_index::IndexSyncReport, String> {
    run_blocking(move || Ok(project_index::sync_project_index(&project_id, &docs))).await
}

#[tauri::command]
async fn quick_switch_native(
    project_id: String,
    query: String,
    limit: Option<usize>,
) -> Result<project_index::QuickSwitchReport, String> {
    let lim = limit.unwrap_or(24);
    run_blocking(move || Ok(project_index::quick_switch_query(&project_id, &query, lim))).await
}

#[tauri::command]
async fn get_tag_tree_native(project_id: String) -> Result<project_index::TagTreeReport, String> {
    run_blocking(move || Ok(project_index::get_tag_tree(&project_id))).await
}

#[tauri::command]
async fn get_backlinks_native(
    project_id: String,
    doc_id: String,
    title: String,
) -> Result<project_index::BacklinksReport, String> {
    run_blocking(move || Ok(project_index::get_backlinks(&project_id, &doc_id, &title))).await
}

#[tauri::command]
async fn get_doc_headings_native(
    project_id: String,
    doc_id: String,
) -> Result<Vec<project_index::HeadingEntry>, String> {
    run_blocking(move || Ok(project_index::get_doc_headings(&project_id, &doc_id))).await
}

#[tauri::command]
async fn get_cached_graph_links_native(
    project_id: String,
) -> Result<Vec<engine::DocLinksResult>, String> {
    run_blocking(move || Ok(project_index::get_cached_graph_links(&project_id))).await
}

#[tauri::command]
async fn ui_get_locale_native(app: AppHandle, lang: String) -> Result<String, String> {
    run_blocking(move || i18n_store::load_ui_locale_json(&app, &lang)).await
}

#[tauri::command]
async fn compute_structural_layout_native(
    request: graph_engine::StructuralLayoutRequest,
) -> Result<graph_engine::StructuralLayoutResult, String> {
    run_blocking(move || Ok(graph_engine::compute_structural_layout_native(&request))).await
}

#[tauri::command]
async fn analyze_card_network_native(
    request: graph_engine::CardNetworkRequest,
) -> Result<graph_engine::CardNetworkReport, String> {
    run_blocking(move || Ok(graph_engine::analyze_card_network_native(&request))).await
}

#[tauri::command]
async fn parse_large_markdown_native(
    markdown: String,
) -> Result<project_index::LargeMarkdownReport, String> {
    run_blocking(move || Ok(project_index::parse_large_markdown_native(&markdown))).await
}

#[tauri::command]
async fn academy_get_locale_native(app: AppHandle, lang: String) -> Result<String, String> {
    run_blocking(move || academy_store::load_academy_locale_json(&app, &lang)).await
}

#[tauri::command]
async fn academy_search_locale_native(
    app: AppHandle,
    lang: String,
    query: String,
    limit: Option<usize>,
) -> Result<Vec<academy_store::AcademySearchHit>, String> {
    let lim = limit.unwrap_or(30);
    run_blocking(move || {
        let json = academy_store::load_academy_locale_json(&app, &lang)?;
        Ok(academy_store::search_academy_locale_json(&json, &query, lim))
    })
    .await
}

#[tauri::command]
fn show_main_window(window: tauri::Window) {
    #[cfg(not(target_os = "android"))]
    {
        let _ = window.show();
        let _ = window.set_focus();
    }
    #[cfg(target_os = "android")]
    {
        let _ = window;
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let _portable = configure_portable_env();
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init());

    #[cfg(not(target_os = "android"))]
    let builder = builder
        .on_page_load(|webview, payload| {
            if matches!(payload.event(), tauri::webview::PageLoadEvent::Finished) {
                let _ = webview.window().show();
            }
        })
        .setup(|app| {
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                std::thread::sleep(std::time::Duration::from_millis(450));
                if let Some(win) = handle.get_webview_window("main") {
                    if !win.is_visible().unwrap_or(true) {
                        let _ = win.show();
                    }
                }
            });
            Ok(())
        });

    builder
        .invoke_handler(tauri::generate_handler![
            show_main_window,
            list_projects,
            load_project,
            save_project,
            save_project_fast,
            artboard_engine_info,
            native_engine_info,
            native_bridge_info,
            artboard_flood_fill_bin,
            artboard_apply_filters_bin,
            artboard_encode_png_bin,
            artboard_composite_premul_bin,
            artboard_transform_bin,
            artboard_resize_bin,
            graph_step_force_2d_bin,
            graph_step_force_3d_bin,
            graph_project_3d_bin,
            search_bm25_project,
            delete_project,
            import_project,
            import_project_file,
            analyze_text,
            compile_manuscript,
            diff_snapshot,
            export_text,
            pick_save_path,
            export_project,
            export_project_to,
            export_manuscript_archive_to,
            write_text_file,
            write_binary_file,
            import_markdown_vault_files,
            import_markdown_vault,
            import_project_asset_files,
            import_project_asset_bytes,
            read_project_asset_base64,
            open_project_asset_external,
            export_project_asset,
            delete_project_asset,
            create_project_file,
            inspect_project_asset,
            analyze_grammar,
            proofread_text_native,
            analyze_continuity_native,
            sync_project_index_native,
            quick_switch_native,
            get_tag_tree_native,
            get_backlinks_native,
            get_doc_headings_native,
            get_cached_graph_links_native,
            academy_get_locale_native,
            academy_search_locale_native,
            ui_get_locale_native,
            compute_structural_layout_native,
            analyze_card_network_native,
            parse_large_markdown_native,
            analyze_conflict_trackers,
            analyze_themes,
            export_manuscript_archive,
            import_manuscript_archive,
            ai_chat,
            ai_local_status,
            ai_test_connection,
            ai_pull_model,
            ai_download_ollama,
            ai_start_ollama,
            export_project_pdf,
            calculate_readability,
            analyze_text_complexity,
            get_simplification_suggestions,
            save_focus_session,
            load_focus_sessions,
            get_productivity_report,
            get_writing_streak,
            generate_story_arc,
            save_timeline_events,
            load_timeline_events,
            analyze_timeline_conflicts,
            search_in_project,
            analyze_project_metrics,
            extract_graph_links_batch,
            find_and_replace_in_project,
            list_project_templates,
            create_project_template,
            delete_project_template,
            create_project_from_template,
            create_project_from_template_data,
            create_blank_project,
            read_initial_language,
            get_total_ram_bytes,
            db_list,
            db_create,
            db_rename,
            db_delete,
            db_list_tables,
            db_create_table,
            db_alter_table,
            db_query_rows,
            db_insert_row,
            db_update_cell,
            db_delete_rows,
            db_execute_sql,
            db_export_sql,
            db_sync_project,
        ])
        .run(tauri::generate_context!())
        .expect("Ketharune не смог открыть окно");
}
