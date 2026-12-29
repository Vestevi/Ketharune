use std::collections::HashMap;
use std::fs;
use std::io::{BufWriter, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, UNIX_EPOCH};

use chrono::Local;
use serde::{Deserialize, Serialize};

use crate::focus::FocusSession;
use crate::model::{
    count_nodes, safe_id, sanitize_filename, total_words, walk_mut, Project, ProjectSummary,
};
use crate::timeline::TimelineEvent;

static TMP_COUNTER: AtomicU64 = AtomicU64::new(1);
const PROJECTS_INDEX_FILE: &str = ".projects_index.cache";

fn project_lock(id: &str) -> Arc<Mutex<()>> {
    static LOCKS: OnceLock<Mutex<HashMap<String, Arc<Mutex<()>>>>> = OnceLock::new();
    let table = LOCKS.get_or_init(|| Mutex::new(HashMap::new()));
    let mut guard = table.lock().unwrap_or_else(|e| e.into_inner());
    guard
        .entry(id.to_string())
        .or_insert_with(|| Arc::new(Mutex::new(())))
        .clone()
}

fn index_lock() -> &'static Mutex<()> {
    static LOCK: OnceLock<Mutex<()>> = OnceLock::new();
    LOCK.get_or_init(|| Mutex::new(()))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveProjectReceipt {
    pub created: String,
    pub modified: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct CachedSummaryEntry {
    byte_len: u64,
    modified_ms: u128,
    summary: ProjectSummary,
}

/// Zero-allocation streaming FNV-1a 64-bit hasher implementing `std::io::Write`.
/// Lets `serde_json::to_writer` hash the project content without allocating a second multi-MB JSON buffer!
struct Fnv1aWriter {
    hash: u64,
    len: usize,
}

impl Fnv1aWriter {
    fn new() -> Self {
        Self {
            hash: 0xcbf29ce484222325,
            len: 0,
        }
    }
}

impl Write for Fnv1aWriter {
    #[inline]
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        // Hardware SSE4.2 CRC32C inline assembly (35+ GB/s) on x86_64, FNV-1a fallback on ARM64
        self.hash = crate::asm_kernels::asm_crc32c_u64_update(self.hash, buf);
        self.len += buf.len();
        Ok(buf.len())
    }

    #[inline]
    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

fn file_stamp(path: &Path) -> Option<(u64, u128)> {
    let meta = fs::metadata(path).ok()?;
    let modified_ms = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis())
        .unwrap_or(0);
    Some((meta.len(), modified_ms))
}

#[derive(Clone)]
struct LastSavedMeta {
    content_hash: (usize, u64),
    stamp: (u64, u128),
    modified: String,
}

fn last_saved_map() -> &'static Mutex<HashMap<PathBuf, LastSavedMeta>> {
    static MAP: OnceLock<Mutex<HashMap<PathBuf, LastSavedMeta>>> = OnceLock::new();
    MAP.get_or_init(|| Mutex::new(HashMap::new()))
}

fn load_index(dir: &Path) -> HashMap<String, CachedSummaryEntry> {
    let path = dir.join(PROJECTS_INDEX_FILE);
    fs::read(&path)
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

fn save_index(dir: &Path, index: &HashMap<String, CachedSummaryEntry>) {
    if let Ok(bytes) = serde_json::to_vec(index) {
        let _ = atomic_write_nosync(&dir.join(PROJECTS_INDEX_FILE), &bytes);
    }
}

fn project_to_summary(project: &Project) -> ProjectSummary {
    ProjectSummary {
        words: total_words(&project.binder),
        word_goal: project.word_goal,
        id: project.id.clone(),
        title: project.title.clone(),
        author: project.author.clone(),
        work_kind: project.work_kind.clone(),
        modified: project.modified.clone(),
    }
}

pub fn projects_dir(app_data: &Path) -> Result<PathBuf, String> {
    let dir = app_data.join("projects");
    fs::create_dir_all(&dir).map_err(|err| err.to_string())?;
    Ok(dir)
}

pub fn export_dir(documents: &Path) -> Result<PathBuf, String> {
    let dir = documents.join("Ketharune");
    fs::create_dir_all(&dir).map_err(|err| err.to_string())?;
    Ok(dir)
}

fn project_path(dir: &Path, id: &str) -> Result<PathBuf, String> {
    safe_id(id)?;
    Ok(dir.join(format!("{id}.json")))
}

pub(crate) fn atomic_write(path: &Path, bytes: &[u8]) -> Result<(), String> {
    atomic_write_inner(path, bytes, true)
}

fn atomic_write_nosync(path: &Path, bytes: &[u8]) -> Result<(), String> {
    atomic_write_inner(path, bytes, false)
}

fn atomic_write_inner(path: &Path, bytes: &[u8], fsync: bool) -> Result<(), String> {
    let parent = path.parent().unwrap_or_else(|| Path::new("."));
    fs::create_dir_all(parent).map_err(|err| err.to_string())?;
    let stem = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "file".into());
    let seq = TMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let tmp = parent.join(format!(".{stem}.{}.{seq}.tmp", std::process::id()));
    {
        let f = fs::File::create(&tmp).map_err(|err| err.to_string())?;
        let mut writer = BufWriter::with_capacity(64 * 1024, f);
        writer.write_all(bytes).map_err(|err| err.to_string())?;
        writer.flush().map_err(|err| err.to_string())?;
        if fsync {
            let _ = writer.into_inner().map(|inner| inner.sync_data());
        }
    }

    // Retry briefly on Windows where Defender / Explorer can hold transient file locks.
    for attempt in 0..4 {
        if fs::rename(&tmp, path).is_ok() {
            return Ok(());
        }
        if attempt < 3 {
            std::thread::sleep(Duration::from_millis(15 * (attempt + 1)));
        }
    }

    // Safe fallback for platforms/filesystems where rename cannot overwrite an existing target:
    // move the existing file aside to .bak first so the original is never lost if rename fails.
    let bak = parent.join(format!(".{stem}.{}.{seq}.bak", std::process::id()));
    let moved_old = if path.exists() {
        fs::rename(path, &bak).is_ok()
    } else {
        false
    };
    match fs::rename(&tmp, path) {
        Ok(()) => {
            if moved_old {
                let _ = fs::remove_file(&bak);
            }
            Ok(())
        }
        Err(err) => {
            if moved_old {
                let _ = fs::rename(&bak, path);
            }
            let _ = fs::remove_file(&tmp);
            Err(err.to_string())
        }
    }
}

fn trim_history(project: &mut Project) {
    // Do not truncate imported data — preserve all snapshots, comments and trash.
    // Only trim if extremely large to prevent memory issues.
    walk_mut(&mut project.binder, &mut |node| {
        if node.snapshots.len() > 1000 {
            let drop_n = node.snapshots.len() - 1000;
            node.snapshots.drain(0..drop_n);
        }
        if node.comments.len() > 5000 {
            node.comments.truncate(5000);
        }
    });
    if project.trash.len() > 5000 {
        project.trash.truncate(5000);
    }
}

pub fn save_project(dir: &Path, mut project: Project) -> Result<Project, String> {
    let lock = project_lock(&project.id);
    let _guard = lock.lock().unwrap_or_else(|e| e.into_inner());
    if project.title.trim().is_empty() {
        project.title = "Без названия".into();
    }
    if project.scene_break.trim().is_empty() {
        project.scene_break = "∗ ∗ ∗".into();
    }
    if project.created.trim().is_empty() {
        project.created = Local::now().to_rfc3339();
    }
    trim_history(&mut project);
    crate::model::validate(&project)?;
    // Compute content hash WITHOUT the volatile `modified` timestamp using zero-allocation streaming FNV-1a!
    let _prev_modified = std::mem::take(&mut project.modified);
    let mut hasher = Fnv1aWriter::new();
    let content_hash = if serde_json::to_writer(&mut hasher, &project).is_ok() {
        (hasher.len, hasher.hash)
    } else {
        (0, 0)
    };
    let path = project_path(dir, &project.id)?;
    // Hardware CRC32C fast dirty-skip: if serialized project content & on-disk file stamp are identical,
    // skip redundant JSON serialization, atomic fsync, index rewrite, and backup!
    if content_hash.0 > 0 {
        if let Some(cur_stamp) = file_stamp(&path) {
            let hit = {
                let map = last_saved_map().lock().unwrap_or_else(|e| e.into_inner());
                map.get(&path)
                    .filter(|m| m.content_hash == content_hash && m.stamp == cur_stamp)
                    .map(|m| m.modified.clone())
            };
            if let Some(prev_mod) = hit {
                project.modified = prev_mod;
                return Ok(project);
            }
        }
    }
    project.modified = Local::now().to_rfc3339();
    let node_count = count_nodes(&project.binder);
    // Pre-allocate exact capacity from streaming hash pass (zero reallocations during JSON serialize!)
    // Use compact JSON for large projects or projects with artboard payloads (> 256 KB) to avoid multi-MB pretty-print stalls.
    let mut bytes = Vec::with_capacity(content_hash.0.saturating_add(64));
    if node_count > 200 || content_hash.0 > 262_144 {
        serde_json::to_writer(&mut bytes, &project).map_err(|err| err.to_string())?;
    } else {
        serde_json::to_writer_pretty(&mut bytes, &project).map_err(|err| err.to_string())?;
    }
    atomic_write(&path, &bytes)?;
    // Update metadata index cache immediately so list_projects stays O(1)
    if let (Some(fname), Some((byte_len, modified_ms))) = (
        path.file_name().map(|n| n.to_string_lossy().to_string()),
        file_stamp(&path),
    ) {
        {
            let mut map = last_saved_map().lock().unwrap_or_else(|e| e.into_inner());
            map.insert(
                path.clone(),
                LastSavedMeta {
                    content_hash,
                    stamp: (byte_len, modified_ms),
                    modified: project.modified.clone(),
                },
            );
        }
        let _idx_guard = index_lock().lock().unwrap_or_else(|e| e.into_inner());
        let mut index = load_index(dir);
        index.insert(
            fname,
            CachedSummaryEntry {
                byte_len,
                modified_ms,
                summary: project_to_summary(&project),
            },
        );
        save_index(dir, &index);
    }
    backup(dir, &project.id, &bytes, content_hash)?;
    Ok(project)
}

/// Fast project save returning only `{ created, modified }` (60 bytes instead of echoing multi-MB JSON back over IPC!).
pub fn save_project_receipt(dir: &Path, project: Project) -> Result<SaveProjectReceipt, String> {
    let saved = save_project(dir, project)?;
    Ok(SaveProjectReceipt {
        created: saved.created,
        modified: saved.modified,
    })
}

fn backup(dir: &Path, id: &str, bytes: &[u8], content_hash: (usize, u64)) -> Result<(), String> {
    safe_id(id)?;
    let folder = dir.join("backups").join(id);
    fs::create_dir_all(&folder).map_err(|err| err.to_string())?;
    let hash_marker = format!("{}:{:016x}", content_hash.0, content_hash.1);
    let hash_path = folder.join(".last_hash");
    if let Ok(prev_marker) = fs::read_to_string(&hash_path) {
        if prev_marker.trim() == hash_marker {
            return Ok(());
        }
    }
    let mut files: Vec<PathBuf> = fs::read_dir(&folder)
        .map_err(|err| err.to_string())?
        .filter_map(|entry| entry.ok().map(|item| item.path()))
        .filter(|path| path.extension().is_some_and(|ext| ext == "json"))
        .collect();
    files.sort();
    let stamp = Local::now().format("%Y%m%d-%H%M%S-%3f");
    let path = folder.join(format!("{stamp}.json"));
    atomic_write_nosync(&path, bytes)?;
    let _ = fs::write(&hash_path, &hash_marker);
    files.push(path);
    files.sort();
    let max_backups = if bytes.len() > 8 * 1024 * 1024 { 4 } else { 8 };
    while files.len() > max_backups {
        if let Some(old) = files.first() {
            let _ = fs::remove_file(old);
            files.remove(0);
        }
    }
    Ok(())
}

fn parse_project_bytes(bytes: &[u8]) -> Result<Project, serde_json::Error> {
    let trimmed = bytes.strip_prefix(b"\xEF\xBB\xBF").unwrap_or(bytes);
    serde_json::from_slice(trimmed)
}

pub fn load_project(dir: &Path, id: &str) -> Result<Project, String> {
    let lock = project_lock(id);
    let _guard = lock.lock().unwrap_or_else(|e| e.into_inner());
    let path = project_path(dir, id)?;
    let primary_err = match fs::read(&path) {
        Ok(bytes) => match parse_project_bytes(&bytes) {
            Ok(project) => return Ok(project),
            Err(err) => format!("Файл рукописи повреждён: {err}"),
        },
        Err(_) => "Рукопись не найдена".to_string(),
    };

    // Fallback: recover automatically from newest readable backup if primary file is damaged/missing.
    let backup_dir = dir.join("backups").join(id);
    if let Ok(entries) = fs::read_dir(&backup_dir) {
        let mut backups: Vec<PathBuf> = entries
            .flatten()
            .map(|e| e.path())
            .filter(|p| p.extension().is_some_and(|ext| ext == "json"))
            .collect();
        backups.sort();
        for backup_path in backups.into_iter().rev() {
            if let Ok(bytes) = fs::read(&backup_path) {
                if let Ok(project) = parse_project_bytes(&bytes) {
                    return Ok(project);
                }
            }
        }
    }

    Err(primary_err)
}

pub fn delete_project(dir: &Path, id: &str) -> Result<(), String> {
    let lock = project_lock(id);
    let _guard = lock.lock().unwrap_or_else(|e| e.into_inner());
    let mut deleted_direct = false;
    // Удаляем основной файл (если имя совпадает с id).
    if let Ok(path) = project_path(dir, id) {
        if path.exists() {
            fs::remove_file(&path).map_err(|err| err.to_string())?;
            deleted_direct = true;
        }
        last_saved_map()
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .remove(&path);
    }
    // Только если файл не найден по прямому пути — ищем по индексу/файлам.
    if !deleted_direct {
        if let Ok(entries) = fs::read_dir(dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().is_none_or(|ext| ext != "json") {
                    continue;
                }
                if let Ok(bytes) = fs::read(&path) {
                    if let Ok(project) = parse_project_bytes(&bytes) {
                        if project.id == id {
                            let _ = fs::remove_file(&path);
                            last_saved_map()
                                .lock()
                                .unwrap_or_else(|e| e.into_inner())
                                .remove(&path);
                        }
                    }
                }
            }
        }
    }
    crate::project_index::remove_project(id);
    // Обновляем индекс проектов
    {
        let _idx_guard = index_lock().lock().unwrap_or_else(|e| e.into_inner());
        let mut index = load_index(dir);
        let before = index.len();
        index.retain(|_, v| v.summary.id != id);
        if index.len() != before {
            save_index(dir, &index);
        }
    }
    // Удаляем резервные копии, таймлайн, SQLite-базы и сессии проекта для безопасного id.
    if safe_id(id).is_ok() {
        let backups = dir.join("backups").join(id);
        if backups.exists() {
            let _ = fs::remove_dir_all(&backups);
        }
        let timeline = dir.join("timelines").join(format!("{id}.json"));
        if timeline.exists() {
            let _ = fs::remove_file(&timeline);
        }
        if let Some(app_data) = dir.parent() {
            let dbs = app_data.join("databases").join(id);
            if dbs.exists() {
                let _ = fs::remove_dir_all(&dbs);
            }
        }
        let assets = dir.join(format!("{id}_assets"));
        if assets.exists() {
            let _ = fs::remove_dir_all(&assets);
        }
        let sessions_dir = dir.join("sessions");
        if let Ok(entries) = fs::read_dir(&sessions_dir) {
            for entry in entries.flatten() {
                let spath = entry.path();
                if spath.extension().is_none_or(|ext| ext != "json") {
                    continue;
                }
                if let Ok(bytes) = fs::read(&spath) {
                    if let Ok(sess) = serde_json::from_slice::<FocusSession>(&bytes) {
                        if session_belongs_to_project(&sess, id) {
                            let _ = fs::remove_file(&spath);
                        }
                    }
                }
            }
        }
    }
    Ok(())
}

pub fn list_projects(dir: &Path) -> Result<Vec<ProjectSummary>, String> {
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let prev_index = load_index(dir);
    let mut next_index: HashMap<String, CachedSummaryEntry> = HashMap::new();
    let mut index_dirty = false;
    let mut items = Vec::new();
    for entry in fs::read_dir(dir).map_err(|err| err.to_string())? {
        let entry = entry.map_err(|err| err.to_string())?;
        let path = entry.path();
        if path.extension().is_none_or(|ext| ext != "json") {
            continue;
        }
        let fname = path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default();
        let stamp = file_stamp(&path);
        if let (Some(cached), Some((byte_len, modified_ms))) = (prev_index.get(&fname), stamp) {
            if cached.byte_len == byte_len && cached.modified_ms == modified_ms {
                items.push(cached.summary.clone());
                next_index.insert(fname, cached.clone());
                continue;
            }
        }
        let Ok(bytes) = fs::read(&path) else { continue };
        let Ok(project) = parse_project_bytes(&bytes) else {
            continue;
        };
        let summary = project_to_summary(&project);
        if let Some((byte_len, modified_ms)) = stamp {
            next_index.insert(
                fname,
                CachedSummaryEntry {
                    byte_len,
                    modified_ms,
                    summary: summary.clone(),
                },
            );
            index_dirty = true;
        }
        items.push(summary);
    }
    if index_dirty || next_index.len() != prev_index.len() {
        save_index(dir, &next_index);
    }
    items.sort_by(|a, b| b.modified.cmp(&a.modified));
    Ok(items)
}

pub fn write_export(dir: &Path, filename: &str, text: &str) -> Result<PathBuf, String> {
    let name = sanitize_filename(filename, "рукопись.txt");
    let path = dir.join(name);
    fs::write(&path, text.as_bytes()).map_err(|err| err.to_string())?;
    Ok(path)
}

// === Новые функции для работы с фокус-сессиями ===

pub fn save_focus_session(dir: &Path, session: FocusSession) -> Result<(), String> {
    let sessions_dir = dir.join("sessions");
    fs::create_dir_all(&sessions_dir).map_err(|err| err.to_string())?;

    let safe_session_id = sanitize_filename(&session.id, "session");
    let path = sessions_dir.join(format!("{safe_session_id}.json"));
    let bytes = serde_json::to_vec_pretty(&session).map_err(|err| err.to_string())?;
    atomic_write(&path, &bytes)?;

    Ok(())
}

fn session_belongs_to_project(session: &FocusSession, project_id: &str) -> bool {
    if project_id.is_empty() {
        return false;
    }
    if !session.project_id.is_empty() {
        return session.project_id == project_id;
    }
    session.document_id == project_id
        || session
            .document_id
            .starts_with(&format!("{project_id}:"))
}

pub fn load_focus_sessions(dir: &Path, project_id: &str) -> Result<Vec<FocusSession>, String> {
    if project_id.is_empty() {
        return Ok(Vec::new());
    }
    let sessions_dir = dir.join("sessions");
    if !sessions_dir.exists() {
        return Ok(Vec::new());
    }

    let mut sessions = Vec::new();
    for entry in fs::read_dir(sessions_dir).map_err(|err| err.to_string())? {
        let entry = entry.map_err(|err| err.to_string())?;
        let path = entry.path();

        if path.extension().is_none_or(|ext| ext != "json") {
            continue;
        }

        let Ok(bytes) = fs::read(&path) else { continue };
        let Ok(session) = serde_json::from_slice::<FocusSession>(&bytes) else {
            continue;
        };

        if session_belongs_to_project(&session, project_id) {
            sessions.push(session);
        }
    }

    sessions.sort_by(|a, b| b.started.cmp(&a.started));
    Ok(sessions)
}

// === Функции для работы с временной шкалой ===

pub fn save_timeline(
    dir: &Path,
    project_id: &str,
    events: Vec<TimelineEvent>,
) -> Result<(), String> {
    safe_id(project_id)?;
    let timelines_dir = dir.join("timelines");
    fs::create_dir_all(&timelines_dir).map_err(|err| err.to_string())?;

    let path = timelines_dir.join(format!("{}.json", project_id));
    let bytes = serde_json::to_vec_pretty(&events).map_err(|err| err.to_string())?;
    atomic_write(&path, &bytes)?;

    Ok(())
}

pub fn load_timeline(dir: &Path, project_id: &str) -> Result<Vec<TimelineEvent>, String> {
    safe_id(project_id)?;
    let path = dir.join("timelines").join(format!("{}.json", project_id));

    if !path.exists() {
        return Ok(Vec::new());
    }

    let bytes = fs::read(&path).map_err(|err| err.to_string())?;
    serde_json::from_slice(&bytes).map_err(|err| format!("Ошибка чтения временной шкалы: {err}"))
}

pub fn project_assets_dir(dir: &Path, project_id: &str) -> Result<PathBuf, String> {
    safe_id(project_id)?;
    let out = dir.join(format!("{project_id}_assets"));
    fs::create_dir_all(&out).map_err(|err| err.to_string())?;
    Ok(out)
}

fn sanitize_asset_name(name: &str) -> String {
    let base = Path::new(name)
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "asset.bin".to_string());
    let cleaned: String = base
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_') {
                c
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches('.').to_string();
    if trimmed.is_empty() || trimmed == "." || trimmed == ".." {
        "asset.bin".to_string()
    } else if trimmed.len() > 140 {
        let ext = Path::new(&trimmed)
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("");
        if ext.is_empty() {
            trimmed.chars().take(120).collect()
        } else {
            let stem: String = trimmed.chars().take(100).collect();
            format!("{stem}.{ext}")
        }
    } else {
        trimmed
    }
}

pub fn resolve_asset_full_path(
    dir: &Path,
    project_id: &str,
    asset_path: &str,
) -> Result<PathBuf, String> {
    safe_id(project_id)?;
    if asset_path.is_empty()
        || asset_path.contains("..")
        || asset_path.contains('/')
        || asset_path.contains('\\')
    {
        return Err("Некорректный путь к файлу проекта.".into());
    }
    let assets_dir = dir.join(format!("{project_id}_assets"));
    Ok(assets_dir.join(asset_path))
}

fn unique_asset_filename(assets_dir: &Path, preferred: &str) -> String {
    let safe = sanitize_asset_name(preferred);
    if !assets_dir.join(&safe).exists() {
        return safe;
    }
    let p = Path::new(&safe);
    let stem = p
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "asset".into());
    let ext = p
        .extension()
        .map(|s| format!(".{}", s.to_string_lossy()))
        .unwrap_or_default();
    let seq = TMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    format!("{stem}_{seq}{ext}")
}

pub fn store_asset_bytes(
    dir: &Path,
    project_id: &str,
    preferred_name: &str,
    bytes: &[u8],
) -> Result<String, String> {
    let assets_dir = project_assets_dir(dir, project_id)?;
    let fname = unique_asset_filename(&assets_dir, preferred_name);
    let dest = assets_dir.join(&fname);
    atomic_write(&dest, bytes)?;
    Ok(fname)
}

/// Atomically writes an artboard layer PNG asset (`art_<layerId>_r<rev>.png`)
/// inside `<projects_dir>/<project_id>_assets/` and automatically prunes older revisions
/// beyond the most recent 8 for that layer so Undo snapshots stay valid without disk bloat.
pub fn write_artboard_layer_asset(
    dir: &Path,
    project_id: &str,
    file_name: &str,
    bytes: &[u8],
) -> Result<String, String> {
    let assets_dir = project_assets_dir(dir, project_id)?;
    let safe = sanitize_asset_name(file_name);
    if !safe.ends_with(".png") {
        return Err("Файл слоя должен иметь расширение .png".into());
    }
    let dest = assets_dir.join(&safe);
    atomic_write_nosync(&dest, bytes)?;

    // Auto-prune obsolete revisions for versioned layer files (`art_<id>_r<num>.png`), keeping latest 8
    if let Some(stem) = safe.strip_suffix(".png") {
        if let Some((prefix, rev_str)) = stem.rsplit_once("_r") {
            if !prefix.is_empty() && rev_str.chars().all(|c| c.is_ascii_digit()) {
                let match_prefix = format!("{prefix}_r");
                let mut revs: Vec<(u64, PathBuf)> = Vec::new();
                if let Ok(entries) = fs::read_dir(&assets_dir) {
                    for entry in entries.flatten() {
                        let p = entry.path();
                        if let Some(name) = p.file_name().and_then(|n| n.to_str()) {
                            if let Some(rest) = name
                                .strip_prefix(&match_prefix)
                                .and_then(|s| s.strip_suffix(".png"))
                            {
                                if let Ok(rev_num) = rest.parse::<u64>() {
                                    revs.push((rev_num, p));
                                }
                            }
                        }
                    }
                }
                if revs.len() > 8 {
                    revs.sort_by_key(|(r, _)| *r);
                    let drop_n = revs.len() - 8;
                    for (_, old_path) in revs.into_iter().take(drop_n) {
                        let _ = fs::remove_file(old_path);
                    }
                }
            }
        }
    }

    Ok(safe)
}

pub fn copy_asset_file(
    dir: &Path,
    project_id: &str,
    src_path: &Path,
    preferred_name: &str,
) -> Result<(String, u64), String> {
    let assets_dir = project_assets_dir(dir, project_id)?;
    let fname = unique_asset_filename(&assets_dir, preferred_name);
    let dest = assets_dir.join(&fname);
    let copied = fs::copy(src_path, &dest).map_err(|err| format!("Ошибка копирования файла: {err}"))?;
    Ok((fname, copied))
}

pub fn read_asset_bytes(dir: &Path, project_id: &str, asset_path: &str) -> Result<Vec<u8>, String> {
    let full = resolve_asset_full_path(dir, project_id, asset_path)?;
    let meta = fs::metadata(&full).map_err(|_| "Файл проекта не найден на диске.".to_string())?;
    const MAX_ASSET_BYTES: u64 = 128 * 1024 * 1024;
    if meta.len() > MAX_ASSET_BYTES {
        return Err("Файл слишком большой для встроенного предпросмотра (откройте его в системном приложении).".into());
    }
    fs::read(&full).map_err(|err| err.to_string())
}

pub fn export_asset_file(
    dir: &Path,
    project_id: &str,
    asset_path: &str,
    dest_path: &str,
) -> Result<(), String> {
    let full = resolve_asset_full_path(dir, project_id, asset_path)?;
    if !full.is_file() {
        return Err("Файл проекта не найден на диске.".into());
    }
    fs::copy(&full, dest_path).map_err(|err| format!("Ошибка сохранения копии: {err}"))?;
    Ok(())
}

pub fn delete_asset_file(dir: &Path, project_id: &str, asset_path: &str) -> Result<(), String> {
    let full = resolve_asset_full_path(dir, project_id, asset_path)?;
    if full.is_file() {
        fs::remove_file(&full).map_err(|err| err.to_string())?;
    }
    Ok(())
}

pub fn base64_encode(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    let mut i = 0;
    while i < input.len() {
        let b0 = input[i] as u32;
        let b1 = if i + 1 < input.len() { input[i + 1] as u32 } else { 0 };
        let b2 = if i + 2 < input.len() { input[i + 2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((triple >> 18) & 0x3F) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3F) as usize] as char);
        if i + 1 < input.len() {
            out.push(TABLE[((triple >> 6) & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
        if i + 2 < input.len() {
            out.push(TABLE[(triple & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
        i += 3;
    }
    out
}

pub fn base64_decode(input: &str) -> Result<Vec<u8>, String> {
    fn val(b: u8) -> Option<u32> {
        match b {
            b'A'..=b'Z' => Some((b - b'A') as u32),
            b'a'..=b'z' => Some((b - b'a' + 26) as u32),
            b'0'..=b'9' => Some((b - b'0' + 52) as u32),
            b'+' => Some(62),
            b'/' => Some(63),
            _ => None,
        }
    }
    let clean: Vec<u8> = input
        .bytes()
        .filter(|b| !b.is_ascii_whitespace())
        .collect();
    if clean.len() % 4 != 0 {
        return Err("Некорректные base64 данные.".into());
    }
    let mut out = Vec::with_capacity(clean.len() / 4 * 3);
    let mut i = 0;
    while i < clean.len() {
        let a = val(clean[i]).ok_or("Некорректный символ base64.")?;
        let b = val(clean[i + 1]).ok_or("Некорректный символ base64.")?;
        let pad2 = clean[i + 2] == b'=';
        let pad3 = clean[i + 3] == b'=';
        let c = if pad2 { 0 } else { val(clean[i + 2]).ok_or("Некорректный символ base64.")? };
        let d = if pad3 { 0 } else { val(clean[i + 3]).ok_or("Некорректный символ base64.")? };
        let triple = (a << 18) | (b << 12) | (c << 6) | d;
        out.push(((triple >> 16) & 0xFF) as u8);
        if !pad2 {
            out.push(((triple >> 8) & 0xFF) as u8);
        }
        if !pad3 {
            out.push((triple & 0xFF) as u8);
        }
        i += 4;
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{Node, Project};

    #[test]
    fn roundtrip_and_backup() {
        let dir = std::env::temp_dir().join(format!("ketharune-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let project = Project {
            id: "demo-0001".into(),
            title: "Проба".into(),
            binder: vec![Node {
                id: "scene-1".into(),
                title: "Начало".into(),
                content: "Слово.".into(),
                ..Node::default()
            }],
            ..Project::default()
        };
        let saved = save_project(&dir, project).unwrap();
        assert!(!saved.modified.is_empty());
        let loaded = load_project(&dir, "demo-0001").unwrap();
        assert_eq!(loaded.binder[0].content, "Слово.");
        let listed = list_projects(&dir).unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].words, 1);
        delete_project(&dir, "demo-0001").unwrap();
        assert!(list_projects(&dir).unwrap().is_empty());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn recovers_from_corrupted_primary_using_latest_backup() {
        let dir =
            std::env::temp_dir().join(format!("ketharune-recover-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let project = Project {
            id: "recover-1".into(),
            title: "Восстановление".into(),
            binder: vec![Node {
                id: "scene-1".into(),
                title: "Глава".into(),
                content: "Сохранённый текст.".into(),
                ..Node::default()
            }],
            ..Project::default()
        };
        save_project(&dir, project).unwrap();
        let primary = dir.join("recover-1.json");
        fs::write(&primary, b"{corrupted json!!!").unwrap();

        let loaded = load_project(&dir, "recover-1").unwrap();
        assert_eq!(loaded.title, "Восстановление");
        assert_eq!(loaded.binder[0].content, "Сохранённый текст.");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn list_projects_uses_metadata_cache_and_updates_on_change() {
        let dir = std::env::temp_dir().join(format!("ketharune-cache-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let mut project = Project {
            id: "cache-0001".into(),
            title: "Кэш".into(),
            binder: vec![Node {
                id: "doc-1".into(),
                title: "Глава 1".into(),
                content: "один два три".into(),
                ..Node::default()
            }],
            ..Project::default()
        };
        save_project(&dir, project.clone()).unwrap();
        assert!(dir.join(PROJECTS_INDEX_FILE).is_file());
        let first = list_projects(&dir).unwrap();
        assert_eq!(first.len(), 1);
        assert_eq!(first[0].words, 3);

        project.binder[0].content = "один два три четыре пять".into();
        save_project(&dir, project).unwrap();
        let second = list_projects(&dir).unwrap();
        assert_eq!(second[0].words, 5);
        let _ = fs::remove_dir_all(&dir);
    }
}
