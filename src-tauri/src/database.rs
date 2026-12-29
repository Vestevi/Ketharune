use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use chrono::{DateTime, Local};
use rusqlite::types::{Value as SqlValue, ValueRef};
use rusqlite::{params_from_iter, Connection};
use serde::{Deserialize, Serialize};
use serde_json::{Number, Value as JsonValue};

use crate::model::{node_prose_words, safe_id, Node, NodeKind, Project};

const MAX_SQL_RESULT_ROWS: usize = 5000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DbInfo {
    pub name: String,
    pub size_bytes: u64,
    pub table_count: usize,
    pub modified: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ColumnInfo {
    pub cid: i32,
    pub name: String,
    pub col_type: String,
    pub not_null: bool,
    pub default_value: Option<String>,
    pub pk: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IndexInfo {
    pub name: String,
    pub unique: bool,
    pub columns: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ForeignKeyInfo {
    pub id: i32,
    pub seq: i32,
    pub table: String,
    pub from: String,
    pub to: String,
    pub on_update: String,
    pub on_delete: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TableSchema {
    pub name: String,
    pub kind: String,
    pub row_count: i64,
    pub sql: String,
    pub columns: Vec<ColumnInfo>,
    pub indexes: Vec<IndexInfo>,
    #[serde(default)]
    pub foreign_keys: Vec<ForeignKeyInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ColumnDefInput {
    pub name: String,
    pub col_type: String,
    #[serde(default)]
    pub not_null: bool,
    #[serde(default)]
    pub primary_key: bool,
    #[serde(default)]
    pub auto_increment: bool,
    #[serde(default)]
    pub unique: bool,
    #[serde(default)]
    pub default_value: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "action", rename_all = "camelCase")]
pub enum AlterTableAction {
    RenameTable {
        table: String,
        #[serde(rename = "newName")]
        new_name: String,
    },
    DropTable {
        table: String,
    },
    AddColumn {
        table: String,
        column: ColumnDefInput,
    },
    RenameColumn {
        table: String,
        #[serde(rename = "oldName")]
        old_name: String,
        #[serde(rename = "newName")]
        new_name: String,
    },
    DropColumn {
        table: String,
        #[serde(rename = "columnName")]
        column_name: String,
    },
    CreateIndex {
        table: String,
        #[serde(rename = "indexName")]
        index_name: String,
        columns: Vec<String>,
        #[serde(default)]
        unique: bool,
    },
    DropIndex {
        #[serde(rename = "indexName")]
        index_name: String,
    },
    AddForeignKey {
        table: String,
        #[serde(rename = "fromColumn")]
        from_column: String,
        #[serde(rename = "refTable")]
        ref_table: String,
        #[serde(rename = "refColumn")]
        ref_column: String,
        #[serde(rename = "onDelete", default)]
        on_delete: String,
        #[serde(rename = "onUpdate", default)]
        on_update: String,
        #[serde(rename = "createColumn", default)]
        create_column: bool,
        #[serde(rename = "columnType", default)]
        column_type: Option<String>,
        #[serde(rename = "uniqueFk", default)]
        unique_fk: bool,
    },
    DropForeignKey {
        table: String,
        #[serde(rename = "fromColumn")]
        from_column: String,
        #[serde(rename = "refTable")]
        ref_table: String,
        #[serde(rename = "refColumn")]
        ref_column: String,
    },
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QueryRowsRequest {
    pub table: String,
    #[serde(default = "default_limit")]
    pub limit: usize,
    #[serde(default)]
    pub offset: usize,
    #[serde(default)]
    pub search: String,
    #[serde(default)]
    pub sort_col: Option<String>,
    #[serde(default = "default_true")]
    pub sort_asc: bool,
}

fn default_limit() -> usize {
    100
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TableRowsResult {
    pub columns: Vec<String>,
    pub rowids: Vec<Option<i64>>,
    pub rows: Vec<Vec<JsonValue>>,
    pub total: i64,
    pub has_rowid: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SqlStatementResult {
    pub sql: String,
    pub kind: String,
    pub columns: Vec<String>,
    pub rows: Vec<Vec<JsonValue>>,
    pub rows_affected: usize,
    pub elapsed_ms: f64,
    pub truncated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SqlExecResult {
    pub statements: Vec<SqlStatementResult>,
    pub total_ms: f64,
    pub schema_changed: bool,
}

fn safe_db_name(name: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() || trimmed.len() > 64 {
        return Err("Имя базы данных должно содержать от 1 до 64 символов".into());
    }
    if trimmed.starts_with('.') || trimmed.contains("..") {
        return Err("Недопустимое имя базы данных".into());
    }
    let upper = trimmed.to_ascii_uppercase();
    if matches!(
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
    ) {
        return Err("Зарезервированное системное имя базы данных".into());
    }
    if !trimmed
        .chars()
        .all(|c| c.is_alphanumeric() || c == '_' || c == '-')
    {
        return Err(
            "Имя базы данных может содержать только буквы, цифры, дефис и подчёркивание".into(),
        );
    }
    Ok(trimmed.to_string())
}

fn quote_ident(name: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() || trimmed.len() > 128 || trimmed.contains('\0') {
        return Err("Недопустимое имя таблицы или столбца".into());
    }
    Ok(format!("\"{}\"", trimmed.replace('"', "\"\"")))
}

fn sanitize_type(col_type: &str) -> String {
    let cleaned: String = col_type
        .trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, ' ' | '(' | ')' | ',' | '_'))
        .collect();
    if cleaned.is_empty() {
        "TEXT".to_string()
    } else {
        cleaned.to_uppercase()
    }
}

fn format_default_literal(raw: &str, col_type: &str) -> String {
    let trimmed = raw.trim();
    let upper = trimmed.to_uppercase();
    if matches!(
        upper.as_str(),
        "NULL" | "CURRENT_TIMESTAMP" | "CURRENT_DATE" | "CURRENT_TIME" | "TRUE" | "FALSE"
    ) {
        return upper;
    }
    // Strip optional outer quotes so inner quotes are safely escaped (prevents SQL injection).
    if trimmed.starts_with('\'') && trimmed.ends_with('\'') && trimmed.len() >= 2 {
        let inner = &trimmed[1..trimmed.len() - 1];
        return format!("'{}'", inner.replace('\'', "''"));
    }
    let ty = col_type.to_uppercase();
    if (ty.contains("INT") || ty.contains("REAL") || ty.contains("NUM") || ty.contains("BOOL"))
        && trimmed.parse::<f64>().is_ok()
    {
        return trimmed.to_string();
    }
    format!("'{}'", trimmed.replace('\'', "''"))
}

fn db_dir(base: &Path, project_id: &str) -> Result<PathBuf, String> {
    safe_id(project_id)?;
    let dir = base.join("databases").join(project_id);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn db_path(base: &Path, project_id: &str, db_name: &str) -> Result<PathBuf, String> {
    let clean = safe_db_name(db_name)?;
    Ok(db_dir(base, project_id)?.join(format!("{clean}.db")))
}

fn open_db(path: &Path) -> Result<Connection, String> {
    let conn = Connection::open(path).map_err(|e| e.to_string())?;
    conn.busy_timeout(Duration::from_millis(3000))
        .map_err(|e| e.to_string())?;
    // High-throughput local SQLite tuning: WAL journal, 32MB page cache, in-memory temp tables, 128MB mmap
    let _ = conn.execute_batch(
        "PRAGMA journal_mode = WAL;\
         PRAGMA synchronous = NORMAL;\
         PRAGMA cache_size = -32000;\
         PRAGMA temp_store = MEMORY;\
         PRAGMA mmap_size = 134217728;\
         PRAGMA foreign_keys = ON;",
    );
    Ok(conn)
}

fn read_db_info(path: &Path) -> Result<DbInfo, String> {
    let name = path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "main".into());
    let meta = fs::metadata(path).map_err(|e| e.to_string())?;
    let size_bytes = meta.len();
    let modified = meta
        .modified()
        .ok()
        .map(|st| {
            let dt: DateTime<Local> = st.into();
            dt.to_rfc3339()
        })
        .unwrap_or_default();
    let table_count = open_db(path)
        .and_then(|conn| {
            conn.query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%'",
                [],
                |r| r.get::<_, i64>(0),
            )
            .map(|n| n.max(0) as usize)
            .map_err(|e| e.to_string())
        })
        .unwrap_or(0);
    Ok(DbInfo {
        name,
        size_bytes,
        table_count,
        modified,
    })
}

fn value_ref_to_json(val: ValueRef<'_>) -> JsonValue {
    match val {
        ValueRef::Null => JsonValue::Null,
        ValueRef::Integer(i) => JsonValue::Number(Number::from(i)),
        ValueRef::Real(f) => Number::from_f64(f)
            .map(JsonValue::Number)
            .unwrap_or_else(|| JsonValue::String(f.to_string())),
        ValueRef::Text(bytes) => JsonValue::String(String::from_utf8_lossy(bytes).into_owned()),
        ValueRef::Blob(bytes) => JsonValue::String(format!("[BLOB {} B]", bytes.len())),
    }
}

fn json_to_sql_value(val: &JsonValue) -> SqlValue {
    match val {
        JsonValue::Null => SqlValue::Null,
        JsonValue::Bool(b) => SqlValue::Integer(if *b { 1 } else { 0 }),
        JsonValue::Number(n) => {
            if let Some(i) = n.as_i64() {
                SqlValue::Integer(i)
            } else if let Some(f) = n.as_f64() {
                SqlValue::Real(f)
            } else {
                SqlValue::Text(n.to_string())
            }
        }
        JsonValue::String(s) => SqlValue::Text(s.clone()),
        JsonValue::Array(_) | JsonValue::Object(_) => SqlValue::Text(val.to_string()),
    }
}

fn sql_literal(val: ValueRef<'_>) -> String {
    match val {
        ValueRef::Null => "NULL".to_string(),
        ValueRef::Integer(i) => i.to_string(),
        ValueRef::Real(f) => {
            if f.is_finite() {
                f.to_string()
            } else {
                "NULL".to_string()
            }
        }
        ValueRef::Text(bytes) => {
            let s = String::from_utf8_lossy(bytes);
            format!("'{}'", s.replace('\'', "''"))
        }
        ValueRef::Blob(bytes) => {
            let mut out = String::with_capacity(bytes.len() * 2 + 3);
            out.push_str("X'");
            for b in bytes {
                use std::fmt::Write as _;
                let _ = write!(&mut out, "{b:02X}");
            }
            out.push('\'');
            out
        }
    }
}

pub fn list_databases(base: &Path, project_id: &str) -> Result<Vec<DbInfo>, String> {
    let dir = db_dir(base, project_id)?;
    let mut paths: Vec<PathBuf> = fs::read_dir(&dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok().map(|entry| entry.path()))
        .filter(|p| p.is_file() && p.extension().is_some_and(|ext| ext == "db"))
        .collect();

    if paths.is_empty() {
        let default_path = dir.join("main.db");
        let _ = open_db(&default_path)?;
        paths.push(default_path);
    }

    paths.sort();
    let mut out = Vec::with_capacity(paths.len());
    for p in paths {
        if let Ok(info) = read_db_info(&p) {
            out.push(info);
        }
    }
    Ok(out)
}

pub fn create_database(base: &Path, project_id: &str, name: &str) -> Result<DbInfo, String> {
    let path = db_path(base, project_id, name)?;
    if path.exists() {
        return Err("База данных с таким именем уже существует".into());
    }
    let conn = open_db(&path)?;
    // Touch database file by setting user_version so file is initialized on disk
    conn.execute_batch("PRAGMA user_version = 1;")
        .map_err(|e| e.to_string())?;
    drop(conn);
    read_db_info(&path)
}

pub fn rename_database(
    base: &Path,
    project_id: &str,
    old_name: &str,
    new_name: &str,
) -> Result<DbInfo, String> {
    let old_path = db_path(base, project_id, old_name)?;
    let new_path = db_path(base, project_id, new_name)?;
    if !old_path.exists() {
        return Err("Исходная база данных не найдена".into());
    }
    if new_path.exists() {
        return Err("База данных с новым именем уже существует".into());
    }
    // Flush any WAL frames into the primary .db file before renaming so zero data is lost.
    if let Ok(conn) = open_db(&old_path) {
        let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
    }
    fs::rename(&old_path, &new_path).map_err(|e| e.to_string())?;
    let old_wal = PathBuf::from(format!("{}-wal", old_path.display()));
    let old_shm = PathBuf::from(format!("{}-shm", old_path.display()));
    let _ = fs::remove_file(old_wal);
    let _ = fs::remove_file(old_shm);
    read_db_info(&new_path)
}

pub fn delete_database(base: &Path, project_id: &str, name: &str) -> Result<(), String> {
    let path = db_path(base, project_id, name)?;
    if !path.exists() {
        return Ok(());
    }
    fs::remove_file(&path).map_err(|e| e.to_string())?;
    // Clean up any WAL/SHM sidecar files if present
    let wal = PathBuf::from(format!("{}-wal", path.display()));
    let shm = PathBuf::from(format!("{}-shm", path.display()));
    let _ = fs::remove_file(wal);
    let _ = fs::remove_file(shm);
    Ok(())
}

fn load_table_schema(
    conn: &Connection,
    name: &str,
    kind: &str,
    sql: &str,
) -> Result<TableSchema, String> {
    let qname = quote_ident(name)?;
    let mut stmt = conn
        .prepare(&format!("PRAGMA table_info({qname})"))
        .map_err(|e| e.to_string())?;
    let columns = stmt
        .query_map([], |row| {
            Ok(ColumnInfo {
                cid: row.get(0)?,
                name: row.get(1)?,
                col_type: row.get::<_, String>(2).unwrap_or_default(),
                not_null: row.get::<_, i64>(3).unwrap_or(0) != 0,
                default_value: row.get::<_, Option<String>>(4)?,
                pk: row.get::<_, i64>(5).unwrap_or(0) != 0,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect::<Vec<_>>();

    let mut indexes = Vec::new();
    if kind == "table" {
        if let Ok(mut idx_stmt) = conn.prepare(&format!("PRAGMA index_list({qname})")) {
            let idx_rows: Vec<(String, bool)> = idx_stmt
                .query_map([], |row| {
                    Ok((
                        row.get::<_, String>(1)?,
                        row.get::<_, i64>(2).unwrap_or(0) != 0,
                    ))
                })
                .ok()
                .map(|rows| rows.filter_map(|r| r.ok()).collect())
                .unwrap_or_default();

            for (idx_name, unique) in idx_rows {
                if let Ok(qidx) = quote_ident(&idx_name) {
                    let cols: Vec<String> = conn
                        .prepare(&format!("PRAGMA index_info({qidx})"))
                        .ok()
                        .and_then(|mut s| {
                            s.query_map([], |r| r.get::<_, String>(2))
                                .ok()
                                .map(|rows| rows.filter_map(|x| x.ok()).collect())
                        })
                        .unwrap_or_default();
                    indexes.push(IndexInfo {
                        name: idx_name,
                        unique,
                        columns: cols,
                    });
                }
            }
        }
    }

    let mut foreign_keys = Vec::new();
    if kind == "table" {
        if let Ok(mut fk_stmt) = conn.prepare(&format!("PRAGMA foreign_key_list({qname})")) {
            let fk_rows: Vec<ForeignKeyInfo> = fk_stmt
                .query_map([], |row| {
                    let ref_tbl = row.get::<_, String>(2)?;
                    let from_col = row.get::<_, String>(3)?;
                    let to_col = row.get::<_, Option<String>>(4)?.unwrap_or_default();
                    let on_update = row.get::<_, String>(5).unwrap_or_else(|_| "NO ACTION".into());
                    let on_delete = row.get::<_, String>(6).unwrap_or_else(|_| "NO ACTION".into());
                    Ok(ForeignKeyInfo {
                        id: row.get(0)?,
                        seq: row.get(1)?,
                        table: ref_tbl,
                        from: from_col,
                        to: to_col,
                        on_update,
                        on_delete,
                    })
                })
                .ok()
                .map(|rows| rows.filter_map(|r| r.ok()).collect())
                .unwrap_or_default();
            for mut fk in fk_rows {
                if fk.to.is_empty() {
                    // Resolve implicit PK target column on referenced table
                    if let Ok(qref) = quote_ident(&fk.table) {
                        if let Ok(mut pk_stmt) = conn.prepare(&format!("PRAGMA table_info({qref})")) {
                            let pk_col = pk_stmt
                                .query_map([], |r| {
                                    Ok((r.get::<_, String>(1)?, r.get::<_, i64>(5).unwrap_or(0)))
                                })
                                .ok()
                                .and_then(|rows| {
                                    rows.filter_map(|r| r.ok()).find(|(_, pk)| *pk > 0).map(|(n, _)| n)
                                });
                            fk.to = pk_col.unwrap_or_else(|| "id".into());
                        }
                    }
                }
                foreign_keys.push(fk);
            }
        }
    }

    let row_count = conn
        .query_row(&format!("SELECT COUNT(*) FROM {qname}"), [], |r| {
            r.get::<_, i64>(0)
        })
        .unwrap_or(0);

    Ok(TableSchema {
        name: name.to_string(),
        kind: kind.to_string(),
        row_count,
        sql: sql.to_string(),
        columns,
        indexes,
        foreign_keys,
    })
}

pub fn list_tables(base: &Path, project_id: &str, db_name: &str) -> Result<Vec<TableSchema>, String> {
    let path = db_path(base, project_id, db_name)?;
    let conn = open_db(&path)?;
    let mut stmt = conn
        .prepare(
            "SELECT name, type, COALESCE(sql, '') FROM sqlite_master \
             WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' \
             ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END, LOWER(name)",
        )
        .map_err(|e| e.to_string())?;

    let items: Vec<(String, String, String)> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    let mut out = Vec::with_capacity(items.len());
    for (name, kind, sql) in items {
        out.push(load_table_schema(&conn, &name, &kind, &sql)?);
    }
    Ok(out)
}

fn column_ddl(col: &ColumnDefInput, allow_inline_pk: bool) -> Result<String, String> {
    let qcol = quote_ident(&col.name)?;
    let ty = sanitize_type(&col.col_type);
    let mut def = format!("{qcol} {ty}");
    if allow_inline_pk && col.primary_key {
        def.push_str(" PRIMARY KEY");
        if col.auto_increment && ty.contains("INT") {
            def.push_str(" AUTOINCREMENT");
        }
    }
    if col.not_null {
        def.push_str(" NOT NULL");
    }
    if col.unique && !(allow_inline_pk && col.primary_key) {
        def.push_str(" UNIQUE");
    }
    if let Some(dv) = &col.default_value {
        if !dv.trim().is_empty() {
            def.push_str(&format!(" DEFAULT {}", format_default_literal(dv, &ty)));
        }
    }
    Ok(def)
}

pub fn create_table(
    base: &Path,
    project_id: &str,
    db_name: &str,
    table_name: &str,
    columns: Vec<ColumnDefInput>,
) -> Result<TableSchema, String> {
    if columns.is_empty() {
        return Err("Добавьте хотя бы один столбец".into());
    }
    let path = db_path(base, project_id, db_name)?;
    let conn = open_db(&path)?;
    let qtable = quote_ident(table_name)?;

    let pk_cols: Vec<String> = columns
        .iter()
        .filter(|c| c.primary_key)
        .map(|c| quote_ident(&c.name))
        .collect::<Result<_, _>>()?;
    let composite_pk = pk_cols.len() > 1;

    let mut defs = Vec::with_capacity(columns.len() + usize::from(composite_pk));
    for col in &columns {
        defs.push(column_ddl(col, !composite_pk)?);
    }
    if composite_pk {
        defs.push(format!("PRIMARY KEY ({})", pk_cols.join(", ")));
    }

    let sql = format!("CREATE TABLE {qtable} (\n  {}\n)", defs.join(",\n  "));
    conn.execute(&sql, []).map_err(|e| e.to_string())?;
    load_table_schema(&conn, table_name.trim(), "table", &sql)
}

fn sanitize_fk_action(raw: &str, fallback: &str) -> &'static str {
    match raw.trim().to_ascii_uppercase().as_str() {
        "CASCADE" => "CASCADE",
        "SET NULL" => "SET NULL",
        "RESTRICT" => "RESTRICT",
        "SET DEFAULT" => "SET DEFAULT",
        "NO ACTION" => "NO ACTION",
        _ => match fallback {
            "CASCADE" => "CASCADE",
            "SET NULL" => "SET NULL",
            "RESTRICT" => "RESTRICT",
            _ => "NO ACTION",
        },
    }
}

struct RebuildTableSpec<'a> {
    table_name: &'a str,
    columns: &'a [ColumnInfo],
    existing_indexes: &'a [IndexInfo],
    existing_col_names: &'a [String],
    orig_sql: &'a str,
    foreign_keys: &'a [ForeignKeyInfo],
    extra_unique_col: Option<&'a str>,
}

fn rebuild_table_with_fks(conn: &mut Connection, spec: &RebuildTableSpec<'_>) -> Result<(), String> {
    let table_name = spec.table_name;
    let columns = spec.columns;
    let existing_indexes = spec.existing_indexes;
    let existing_col_names = spec.existing_col_names;
    let orig_sql = spec.orig_sql;
    let foreign_keys = spec.foreign_keys;
    let extra_unique_col = spec.extra_unique_col;
    let qtable = quote_ident(table_name)?;
    let tmp_name = format!(
        "__keth_fk_tmp_{}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(1)
    );
    let qtmp = quote_ident(&tmp_name)?;

    // Save user-defined indexes and triggers so they survive the table rebuild
    let saved_indexes: Vec<String> = conn
        .prepare(
            "SELECT sql FROM sqlite_master WHERE type = 'index' AND tbl_name = ?1 AND sql IS NOT NULL",
        )
        .map_err(|e| e.to_string())?
        .query_map([table_name], |r| r.get::<_, String>(0))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    let saved_triggers: Vec<String> = conn
        .prepare(
            "SELECT sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = ?1 AND sql IS NOT NULL",
        )
        .map_err(|e| e.to_string())?
        .query_map([table_name], |r| r.get::<_, String>(0))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    let pk_cols: Vec<&ColumnInfo> = columns.iter().filter(|c| c.pk).collect();
    let composite_pk = pk_cols.len() > 1;
    let has_autoinc = !composite_pk
        && orig_sql.to_ascii_uppercase().contains("AUTOINCREMENT");

    let auto_unique_cols: std::collections::HashSet<String> = existing_indexes
        .iter()
        .filter(|ix| ix.unique && ix.columns.len() == 1 && ix.name.starts_with("sqlite_autoindex_"))
        .map(|ix| ix.columns[0].to_lowercase())
        .collect();

    let mut defs: Vec<String> = Vec::with_capacity(columns.len() + foreign_keys.len() + 2);
    for col in columns {
        let qcol = quote_ident(&col.name)?;
        let ty = if col.col_type.trim().is_empty() {
            "TEXT".to_string()
        } else {
            sanitize_type(&col.col_type)
        };
        let mut def = format!("{qcol} {ty}");
        if !composite_pk && col.pk {
            def.push_str(" PRIMARY KEY");
            if has_autoinc && ty.contains("INT") {
                def.push_str(" AUTOINCREMENT");
            }
        }
        if col.not_null {
            def.push_str(" NOT NULL");
        }
        if !col.pk && auto_unique_cols.contains(&col.name.to_lowercase()) {
            def.push_str(" UNIQUE");
        }
        if let Some(dv) = &col.default_value {
            if !dv.trim().is_empty() {
                def.push_str(&format!(" DEFAULT {dv}"));
            }
        }
        defs.push(def);
    }

    if composite_pk {
        let qpk: Vec<String> = pk_cols
            .iter()
            .map(|c| quote_ident(&c.name))
            .collect::<Result<_, _>>()?;
        defs.push(format!("PRIMARY KEY ({})", qpk.join(", ")));
    }

    for fk in foreign_keys {
        let qfrom = quote_ident(&fk.from)?;
        let qref = quote_ident(&fk.table)?;
        let qto = quote_ident(&fk.to)?;
        let on_del = sanitize_fk_action(&fk.on_delete, "NO ACTION");
        let on_upd = sanitize_fk_action(&fk.on_update, "NO ACTION");
        defs.push(format!(
            "FOREIGN KEY ({qfrom}) REFERENCES {qref}({qto}) ON DELETE {on_del} ON UPDATE {on_upd}"
        ));
    }

    let create_sql = format!("CREATE TABLE {qtmp} (\n  {}\n)", defs.join(",\n  "));
    let copy_cols: Vec<String> = existing_col_names
        .iter()
        .map(|c| quote_ident(c))
        .collect::<Result<_, _>>()?;
    let copy_cols_csv = copy_cols.join(", ");

    // Atomic SQLite table rebuild per https://sqlite.org/lang_altertable.html#otheralter
    conn.execute_batch("PRAGMA foreign_keys = OFF;")
        .map_err(|e| e.to_string())?;

    let tx_res: Result<(), String> = (|| {
        conn.execute_batch("BEGIN IMMEDIATE;")
            .map_err(|e| e.to_string())?;
        conn.execute(&create_sql, []).map_err(|e| e.to_string())?;
        if !copy_cols.is_empty() {
            conn.execute(
                &format!("INSERT INTO {qtmp} ({copy_cols_csv}) SELECT {copy_cols_csv} FROM {qtable}"),
                [],
            )
            .map_err(|e| e.to_string())?;
        }
        conn.execute(&format!("DROP TABLE {qtable}"), [])
            .map_err(|e| e.to_string())?;
        conn.execute(&format!("ALTER TABLE {qtmp} RENAME TO {qtable}"), [])
            .map_err(|e| e.to_string())?;

        for idx_sql in &saved_indexes {
            conn.execute_batch(idx_sql).map_err(|e| e.to_string())?;
        }
        for trg_sql in &saved_triggers {
            conn.execute_batch(trg_sql).map_err(|e| e.to_string())?;
        }
        if let Some(ucol) = extra_unique_col {
            let qucol = quote_ident(ucol)?;
            let idx_name = format!(
                "uq_{}_{}",
                table_name.chars().filter(|c| c.is_alphanumeric() || *c == '_').collect::<String>(),
                ucol.chars().filter(|c| c.is_alphanumeric() || *c == '_').collect::<String>()
            );
            let qidx = quote_ident(&idx_name)?;
            conn.execute_batch(&format!(
                "CREATE UNIQUE INDEX IF NOT EXISTS {qidx} ON {qtable} ({qucol});"
            ))
            .map_err(|e| e.to_string())?;
        }

        // Validate foreign-key integrity BEFORE committing so existing incompatible data rolls back cleanly!
        let mut chk_stmt = conn
            .prepare(&format!("PRAGMA foreign_key_check({qtable})"))
            .map_err(|e| e.to_string())?;
        let violations = chk_stmt
            .query_map([], |r| r.get::<_, String>(0))
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .count();
        drop(chk_stmt);
        if violations > 0 {
            return Err(format!(
                "Невозможно создать связь: в таблице «{table_name}» найдено {violations} строк с несуществующими ссылками."
            ));
        }

        conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?;
        Ok(())
    })();

    if tx_res.is_err() {
        let _ = conn.execute_batch("ROLLBACK;");
    }
    let _ = conn.execute_batch("PRAGMA foreign_keys = ON;");
    tx_res
}

pub fn alter_table(
    base: &Path,
    project_id: &str,
    db_name: &str,
    action: AlterTableAction,
) -> Result<(), String> {
    let path = db_path(base, project_id, db_name)?;
    let mut conn = open_db(&path)?;
    match action {
        AlterTableAction::RenameTable { table, new_name } => {
            let qt = quote_ident(&table)?;
            let qn = quote_ident(&new_name)?;
            conn.execute(&format!("ALTER TABLE {qt} RENAME TO {qn}"), [])
                .map_err(|e| e.to_string())?;
        }
        AlterTableAction::DropTable { table } => {
            let qt = quote_ident(&table)?;
            let kind: String = conn
                .query_row(
                    "SELECT type FROM sqlite_master WHERE name = ?1 AND type IN ('table', 'view')",
                    [table.trim()],
                    |r| r.get(0),
                )
                .unwrap_or_else(|_| "table".into());
            let kw = if kind == "view" { "VIEW" } else { "TABLE" };
            conn.execute(&format!("DROP {kw} IF EXISTS {qt}"), [])
                .map_err(|e| e.to_string())?;
        }
        AlterTableAction::AddColumn { table, column } => {
            let qt = quote_ident(&table)?;
            let ddl = column_ddl(&column, false)?;
            conn.execute(&format!("ALTER TABLE {qt} ADD COLUMN {ddl}"), [])
                .map_err(|e| e.to_string())?;
        }
        AlterTableAction::RenameColumn {
            table,
            old_name,
            new_name,
        } => {
            let qt = quote_ident(&table)?;
            let qo = quote_ident(&old_name)?;
            let qn = quote_ident(&new_name)?;
            conn.execute(&format!("ALTER TABLE {qt} RENAME COLUMN {qo} TO {qn}"), [])
                .map_err(|e| e.to_string())?;
        }
        AlterTableAction::DropColumn { table, column_name } => {
            let qt = quote_ident(&table)?;
            let qc = quote_ident(&column_name)?;
            conn.execute(&format!("ALTER TABLE {qt} DROP COLUMN {qc}"), [])
                .map_err(|e| e.to_string())?;
        }
        AlterTableAction::CreateIndex {
            table,
            index_name,
            columns,
            unique,
        } => {
            if columns.is_empty() {
                return Err("Выберите хотя бы один столбец для индекса".into());
            }
            let qt = quote_ident(&table)?;
            let qi = quote_ident(&index_name)?;
            let qcols: Vec<String> = columns
                .iter()
                .map(|c| quote_ident(c))
                .collect::<Result<_, _>>()?;
            let uniq = if unique { "UNIQUE " } else { "" };
            conn.execute_batch(&format!(
                "CREATE {uniq}INDEX {qi} ON {qt} ({});",
                qcols.join(", ")
            ))
            .map_err(|e| e.to_string())?;
        }
        AlterTableAction::DropIndex { index_name } => {
            let qi = quote_ident(&index_name)?;
            conn.execute_batch(&format!("DROP INDEX IF EXISTS {qi};"))
                .map_err(|e| e.to_string())?;
        }
        AlterTableAction::AddForeignKey {
            table,
            from_column,
            ref_table,
            ref_column,
            on_delete,
            on_update,
            create_column,
            column_type,
            unique_fk,
        } => {
            let table_t = table.trim();
            let from_t = from_column.trim();
            let ref_t = ref_table.trim();
            let to_t = ref_column.trim();
            let _ = quote_ident(table_t)?;
            let _ = quote_ident(from_t)?;
            let _ = quote_ident(ref_t)?;
            let _ = quote_ident(to_t)?;
            if table_t.eq_ignore_ascii_case(ref_t) && from_t.eq_ignore_ascii_case(to_t) {
                return Err("Нельзя связать столбец сам с собой".into());
            }

            let child_sql: String = conn
                .query_row(
                    "SELECT COALESCE(sql, '') FROM sqlite_master WHERE type = 'table' AND name = ?1",
                    [table_t],
                    |r| r.get(0),
                )
                .map_err(|_| format!("Таблица «{table_t}» не найдена"))?;
            let parent_sql: String = conn
                .query_row(
                    "SELECT COALESCE(sql, '') FROM sqlite_master WHERE type = 'table' AND name = ?1",
                    [ref_t],
                    |r| r.get(0),
                )
                .map_err(|_| format!("Родительская таблица «{ref_t}» не найдена"))?;

            let child_schema = load_table_schema(&conn, table_t, "table", &child_sql)?;
            let parent_schema = load_table_schema(&conn, ref_t, "table", &parent_sql)?;

            let parent_col = parent_schema
                .columns
                .iter()
                .find(|c| c.name.eq_ignore_ascii_case(to_t))
                .ok_or_else(|| format!("Столбец «{to_t}» не найден в таблице «{ref_t}»"))?;

            // Ensure parent referenced column is PK or covered by a UNIQUE index (SQLite FK requirement)
            let parent_pk_count = parent_schema.columns.iter().filter(|c| c.pk).count();
            let parent_is_unique = (parent_col.pk && parent_pk_count == 1)
                || parent_schema.indexes.iter().any(|ix| {
                    ix.unique && ix.columns.len() == 1 && ix.columns[0].eq_ignore_ascii_case(&parent_col.name)
                });
            if !parent_is_unique {
                let qref = quote_ident(&parent_schema.name)?;
                let qref_col = quote_ident(&parent_col.name)?;
                let uq_name = format!(
                    "uq_{}_{}",
                    parent_schema.name.chars().filter(|c| c.is_alphanumeric() || *c == '_').collect::<String>(),
                    parent_col.name.chars().filter(|c| c.is_alphanumeric() || *c == '_').collect::<String>()
                );
                let quq = quote_ident(&uq_name)?;
                conn.execute_batch(&format!(
                    "CREATE UNIQUE INDEX IF NOT EXISTS {quq} ON {qref} ({qref_col});"
                ))
                .map_err(|e| format!("Столбец «{}» должен быть уникальным: {e}", parent_col.name))?;
            }

            let existing_col_names: Vec<String> = child_schema.columns.iter().map(|c| c.name.clone()).collect();
            let mut next_cols = child_schema.columns.clone();
            let mut actual_from = from_t.to_string();
            if let Some(found) = child_schema.columns.iter().find(|c| c.name.eq_ignore_ascii_case(from_t)) {
                actual_from = found.name.clone();
            } else if create_column {
                let inferred_ty = column_type
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| {
                        if parent_col.col_type.trim().is_empty() {
                            "INTEGER"
                        } else {
                            parent_col.col_type.as_str()
                        }
                    });
                next_cols.push(ColumnInfo {
                    cid: next_cols.len() as i32,
                    name: actual_from.clone(),
                    col_type: sanitize_type(inferred_ty),
                    not_null: false,
                    default_value: None,
                    pk: false,
                });
            } else {
                return Err(format!("Столбец «{from_t}» не найден в таблице «{table_t}»"));
            }

            if child_schema.foreign_keys.iter().any(|fk| {
                fk.from.eq_ignore_ascii_case(&actual_from)
                    && fk.table.eq_ignore_ascii_case(&parent_schema.name)
                    && fk.to.eq_ignore_ascii_case(&parent_col.name)
            }) {
                return Err("Такая связь между таблицами уже существует".into());
            }

            let mut next_fks = child_schema.foreign_keys.clone();
            next_fks.push(ForeignKeyInfo {
                id: next_fks.len() as i32,
                seq: 0,
                table: parent_schema.name.clone(),
                from: actual_from.clone(),
                to: parent_col.name.clone(),
                on_update: sanitize_fk_action(&on_update, "CASCADE").to_string(),
                on_delete: sanitize_fk_action(&on_delete, "SET NULL").to_string(),
            });

            rebuild_table_with_fks(
                &mut conn,
                &RebuildTableSpec {
                    table_name: &child_schema.name,
                    columns: &next_cols,
                    existing_indexes: &child_schema.indexes,
                    existing_col_names: &existing_col_names,
                    orig_sql: &child_sql,
                    foreign_keys: &next_fks,
                    extra_unique_col: if unique_fk { Some(actual_from.as_str()) } else { None },
                },
            )?;
        }
        AlterTableAction::DropForeignKey {
            table,
            from_column,
            ref_table,
            ref_column,
        } => {
            let table_t = table.trim();
            let _ = quote_ident(table_t)?;
            let child_sql: String = conn
                .query_row(
                    "SELECT COALESCE(sql, '') FROM sqlite_master WHERE type = 'table' AND name = ?1",
                    [table_t],
                    |r| r.get(0),
                )
                .map_err(|_| format!("Таблица «{table_t}» не найдена"))?;
            let child_schema = load_table_schema(&conn, table_t, "table", &child_sql)?;
            let next_fks: Vec<ForeignKeyInfo> = child_schema
                .foreign_keys
                .iter()
                .filter(|fk| {
                    !(fk.from.eq_ignore_ascii_case(from_column.trim())
                        && fk.table.eq_ignore_ascii_case(ref_table.trim())
                        && fk.to.eq_ignore_ascii_case(ref_column.trim()))
                })
                .cloned()
                .collect();
            if next_fks.len() == child_schema.foreign_keys.len() {
                return Err("Указанная связь (FOREIGN KEY) не найдена".into());
            }
            let existing_col_names: Vec<String> = child_schema.columns.iter().map(|c| c.name.clone()).collect();
            rebuild_table_with_fks(
                &mut conn,
                &RebuildTableSpec {
                    table_name: &child_schema.name,
                    columns: &child_schema.columns,
                    existing_indexes: &child_schema.indexes,
                    existing_col_names: &existing_col_names,
                    orig_sql: &child_sql,
                    foreign_keys: &next_fks,
                    extra_unique_col: None,
                },
            )?;
        }
    }
    Ok(())
}

pub fn query_rows(
    base: &Path,
    project_id: &str,
    db_name: &str,
    req: QueryRowsRequest,
) -> Result<TableRowsResult, String> {
    let path = db_path(base, project_id, db_name)?;
    let conn = open_db(&path)?;
    let qtable = quote_ident(&req.table)?;
    let schema = load_table_schema(&conn, &req.table, "table", "")?;
    let col_names: Vec<String> = schema.columns.iter().map(|c| c.name.clone()).collect();
    let limit = req.limit.clamp(1, 1000) as i64;
    let offset = req.offset as i64;

    let has_rowid = conn
        .prepare(&format!("SELECT rowid FROM {qtable} LIMIT 1"))
        .is_ok();

    let search = req.search.trim();
    let mut where_sql = String::new();
    let mut filter_params: Vec<SqlValue> = Vec::new();
    if !search.is_empty() && !col_names.is_empty() {
        let mut clauses = Vec::with_capacity(col_names.len());
        let like_val = format!("%{search}%");
        for (idx, col) in col_names.iter().enumerate() {
            let qc = quote_ident(col)?;
            clauses.push(format!("CAST({qc} AS TEXT) LIKE ?{}", idx + 1));
            filter_params.push(SqlValue::Text(like_val.clone()));
        }
        where_sql = format!(" WHERE {}", clauses.join(" OR "));
    }

    let total: i64 = conn
        .query_row(
            &format!("SELECT COUNT(*) FROM {qtable}{where_sql}"),
            params_from_iter(filter_params.iter()),
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;

    let order_sql = if let Some(sort_col) = &req.sort_col {
        if col_names.iter().any(|c| c == sort_col) {
            let qc = quote_ident(sort_col)?;
            let dir = if req.sort_asc { "ASC" } else { "DESC" };
            format!(" ORDER BY {qc} {dir}")
        } else {
            String::new()
        }
    } else if has_rowid {
        " ORDER BY rowid ASC".to_string()
    } else {
        String::new()
    };

    let select_cols = if has_rowid {
        "rowid AS __ketharune_rowid__, *"
    } else {
        "*"
    };
    let p_limit = filter_params.len() + 1;
    let p_offset = filter_params.len() + 2;
    let query_sql = format!(
        "SELECT {select_cols} FROM {qtable}{where_sql}{order_sql} LIMIT ?{p_limit} OFFSET ?{p_offset}"
    );

    let mut all_params = filter_params;
    all_params.push(SqlValue::Integer(limit));
    all_params.push(SqlValue::Integer(offset));

    let mut stmt = conn.prepare(&query_sql).map_err(|e| e.to_string())?;
    let col_count = stmt.column_count();
    let start_idx = usize::from(has_rowid);
    let columns: Vec<String> = (start_idx..col_count)
        .map(|i| stmt.column_name(i).unwrap_or("").to_string())
        .collect();

    let mut rowids = Vec::new();
    let mut rows = Vec::new();
    let mut qrows = stmt
        .query(params_from_iter(all_params.iter()))
        .map_err(|e| e.to_string())?;
    while let Some(r) = qrows.next().map_err(|e| e.to_string())? {
        if has_rowid {
            rowids.push(r.get::<_, i64>(0).ok());
        } else {
            rowids.push(None);
        }
        let mut vals = Vec::with_capacity(col_count - start_idx);
        for i in start_idx..col_count {
            vals.push(value_ref_to_json(r.get_ref(i).map_err(|e| e.to_string())?));
        }
        rows.push(vals);
    }

    Ok(TableRowsResult {
        columns,
        rowids,
        rows,
        total,
        has_rowid,
    })
}

pub fn insert_row(
    base: &Path,
    project_id: &str,
    db_name: &str,
    table: &str,
    values: HashMap<String, JsonValue>,
) -> Result<i64, String> {
    let path = db_path(base, project_id, db_name)?;
    let conn = open_db(&path)?;
    let qtable = quote_ident(table)?;

    if values.is_empty() {
        conn.execute(&format!("INSERT INTO {qtable} DEFAULT VALUES"), [])
            .map_err(|e| e.to_string())?;
        return Ok(conn.last_insert_rowid());
    }

    let mut cols = Vec::with_capacity(values.len());
    let mut placeholders = Vec::with_capacity(values.len());
    let mut params = Vec::with_capacity(values.len());
    for (idx, (k, v)) in values.into_iter().enumerate() {
        cols.push(quote_ident(&k)?);
        placeholders.push(format!("?{}", idx + 1));
        params.push(json_to_sql_value(&v));
    }

    let sql = format!(
        "INSERT INTO {qtable} ({}) VALUES ({})",
        cols.join(", "),
        placeholders.join(", ")
    );
    conn.execute(&sql, params_from_iter(params.iter()))
        .map_err(|e| e.to_string())?;
    Ok(conn.last_insert_rowid())
}

pub fn update_cell(
    base: &Path,
    project_id: &str,
    db_name: &str,
    table: &str,
    rowid: i64,
    column: &str,
    value: JsonValue,
) -> Result<(), String> {
    let path = db_path(base, project_id, db_name)?;
    let conn = open_db(&path)?;
    let qtable = quote_ident(table)?;
    let qcol = quote_ident(column)?;
    let sql = format!("UPDATE {qtable} SET {qcol} = ?1 WHERE rowid = ?2");
    let params = [json_to_sql_value(&value), SqlValue::Integer(rowid)];
    conn.execute(&sql, params_from_iter(params.iter()))
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn delete_rows(
    base: &Path,
    project_id: &str,
    db_name: &str,
    table: &str,
    rowids: Vec<i64>,
) -> Result<usize, String> {
    if rowids.is_empty() {
        return Ok(0);
    }
    let path = db_path(base, project_id, db_name)?;
    let mut conn = open_db(&path)?;
    let qtable = quote_ident(table)?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let mut removed = 0usize;
    {
        let mut stmt = tx
            .prepare(&format!("DELETE FROM {qtable} WHERE rowid = ?1"))
            .map_err(|e| e.to_string())?;
        for rid in rowids {
            removed += stmt.execute([rid]).map_err(|e| e.to_string())?;
        }
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(removed)
}

/// Splits a SQL script into individual statements, preserving quotes, comments, and BEGIN...END trigger blocks.
pub fn split_sql_statements(script: &str) -> Vec<String> {
    let mut out = Vec::new();
    let chars: Vec<char> = script.chars().collect();
    let n = chars.len();
    let mut cur = String::new();
    let mut i = 0usize;
    let mut in_single = false;
    let mut in_double = false;
    let mut in_backtick = false;
    let mut in_bracket = false;
    let mut in_line_comment = false;
    let mut in_block_comment = false;
    let mut trigger_depth: usize = 0;
    let mut case_depth: usize = 0;
    let mut saw_trigger_stmt = false;

    while i < n {
        let ch = chars[i];
        let next = if i + 1 < n { Some(chars[i + 1]) } else { None };

        if in_line_comment {
            cur.push(ch);
            if ch == '\n' {
                in_line_comment = false;
            }
            i += 1;
            continue;
        }
        if in_block_comment {
            cur.push(ch);
            if ch == '*' && next == Some('/') {
                cur.push('/');
                in_block_comment = false;
                i += 2;
                continue;
            }
            i += 1;
            continue;
        }
        if in_single {
            cur.push(ch);
            if ch == '\'' {
                if next == Some('\'') {
                    cur.push('\'');
                    i += 2;
                    continue;
                }
                in_single = false;
            }
            i += 1;
            continue;
        }
        if in_double {
            cur.push(ch);
            if ch == '"' {
                if next == Some('"') {
                    cur.push('"');
                    i += 2;
                    continue;
                }
                in_double = false;
            }
            i += 1;
            continue;
        }
        if in_backtick {
            cur.push(ch);
            if ch == '`' {
                if next == Some('`') {
                    cur.push('`');
                    i += 2;
                    continue;
                }
                in_backtick = false;
            }
            i += 1;
            continue;
        }
        if in_bracket {
            cur.push(ch);
            if ch == ']' {
                in_bracket = false;
            }
            i += 1;
            continue;
        }

        if ch == '-' && next == Some('-') {
            cur.push('-');
            cur.push('-');
            in_line_comment = true;
            i += 2;
            continue;
        }
        if ch == '/' && next == Some('*') {
            cur.push('/');
            cur.push('*');
            in_block_comment = true;
            i += 2;
            continue;
        }
        if ch == '\'' {
            in_single = true;
            cur.push(ch);
            i += 1;
            continue;
        }
        if ch == '"' {
            in_double = true;
            cur.push(ch);
            i += 1;
            continue;
        }
        if ch == '`' {
            in_backtick = true;
            cur.push(ch);
            i += 1;
            continue;
        }
        if ch == '[' {
            in_bracket = true;
            cur.push(ch);
            i += 1;
            continue;
        }

        // Detect BEGIN ... END inside CREATE TRIGGER, tracking nested CASE ... END separately
        if ch.is_ascii_alphabetic() {
            let start = i;
            while i < n && (chars[i].is_ascii_alphanumeric() || chars[i] == '_') {
                cur.push(chars[i]);
                i += 1;
            }
            let word: String = chars[start..i].iter().collect();
            let upper = word.to_ascii_uppercase();
            if upper == "TRIGGER" && trigger_depth == 0 {
                saw_trigger_stmt = true;
            } else if upper == "BEGIN" && saw_trigger_stmt {
                trigger_depth += 1;
            } else if upper == "CASE" && trigger_depth > 0 {
                case_depth += 1;
            } else if upper == "END" {
                if case_depth > 0 {
                    case_depth -= 1;
                } else {
                    trigger_depth = trigger_depth.saturating_sub(1);
                }
            }
            continue;
        }

        if ch == ';' && trigger_depth == 0 {
            let trimmed = strip_leading_comments(&cur);
            if !trimmed.is_empty() {
                out.push(cur.trim().to_string());
            }
            cur.clear();
            saw_trigger_stmt = false;
            case_depth = 0;
            i += 1;
            continue;
        }

        cur.push(ch);
        i += 1;
    }

    if !strip_leading_comments(&cur).is_empty() {
        out.push(cur.trim().to_string());
    }
    out
}

fn strip_leading_comments(s: &str) -> String {
    let mut rest = s.trim();
    loop {
        if let Some(after) = rest.strip_prefix("--") {
            rest = after.split_once('\n').map_or("", |(_, tail)| tail).trim();
        } else if let Some(after) = rest.strip_prefix("/*") {
            rest = after.split_once("*/").map_or("", |(_, tail)| tail).trim();
        } else {
            break;
        }
    }
    rest.to_string()
}

fn is_ddl_statement(sql: &str) -> bool {
    let head = strip_leading_comments(sql);
    let first = head
        .split_whitespace()
        .next()
        .unwrap_or("")
        .to_ascii_uppercase();
    matches!(
        first.as_str(),
        "CREATE" | "ALTER" | "DROP" | "ATTACH" | "DETACH" | "VACUUM"
    )
}

pub fn execute_sql(
    base: &Path,
    project_id: &str,
    db_name: &str,
    sql: &str,
) -> Result<SqlExecResult, String> {
    let statements_raw = split_sql_statements(sql);
    if statements_raw.is_empty() {
        return Err("Введите SQL-запрос".into());
    }

    let path = db_path(base, project_id, db_name)?;
    let conn = open_db(&path)?;
    let total_start = Instant::now();
    let mut results = Vec::with_capacity(statements_raw.len());
    let mut schema_changed = false;

    for stmt_sql in statements_raw {
        let t0 = Instant::now();
        if is_ddl_statement(&stmt_sql) {
            schema_changed = true;
        }
        let mut stmt = conn
            .prepare(&stmt_sql)
            .map_err(|e| format!("{e}\nSQL: {stmt_sql}"))?;

        if stmt.column_count() > 0 {
            let col_count = stmt.column_count();
            let columns: Vec<String> = (0..col_count)
                .map(|i| stmt.column_name(i).unwrap_or("").to_string())
                .collect();
            let mut rows = Vec::new();
            let mut truncated = false;
            let mut qrows = stmt.query([]).map_err(|e| e.to_string())?;
            while let Some(r) = qrows.next().map_err(|e| e.to_string())? {
                if rows.len() >= MAX_SQL_RESULT_ROWS {
                    truncated = true;
                    break;
                }
                let mut vals = Vec::with_capacity(col_count);
                for i in 0..col_count {
                    vals.push(value_ref_to_json(r.get_ref(i).map_err(|e| e.to_string())?));
                }
                rows.push(vals);
            }
            results.push(SqlStatementResult {
                sql: stmt_sql,
                kind: "rows".into(),
                columns,
                rows,
                rows_affected: 0,
                elapsed_ms: t0.elapsed().as_secs_f64() * 1000.0,
                truncated,
            });
        } else {
            let rows_affected = stmt.execute([]).map_err(|e| e.to_string())?;
            results.push(SqlStatementResult {
                sql: stmt_sql,
                kind: "exec".into(),
                columns: Vec::new(),
                rows: Vec::new(),
                rows_affected,
                elapsed_ms: t0.elapsed().as_secs_f64() * 1000.0,
                truncated: false,
            });
        }
    }

    Ok(SqlExecResult {
        statements: results,
        total_ms: total_start.elapsed().as_secs_f64() * 1000.0,
        schema_changed,
    })
}

pub fn export_sql(base: &Path, project_id: &str, db_name: &str) -> Result<String, String> {
    let path = db_path(base, project_id, db_name)?;
    let conn = open_db(&path)?;
    let mut dump = String::new();
    dump.push_str(&format!(
        "-- Ketharune SQLite dump: {db_name}\nPRAGMA foreign_keys = OFF;\nBEGIN TRANSACTION;\n\n"
    ));

    let mut stmt = conn
        .prepare(
            "SELECT name, type, sql FROM sqlite_master \
             WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' \
             ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'index' THEN 1 WHEN 'trigger' THEN 2 ELSE 3 END, name",
        )
        .map_err(|e| e.to_string())?;

    let objects: Vec<(String, String, String)> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    for (name, kind, sql) in &objects {
        if kind == "table" {
            dump.push_str(sql);
            if !sql.trim_end().ends_with(';') {
                dump.push(';');
            }
            dump.push('\n');

            let qtable = quote_ident(name)?;
            let mut row_stmt = conn
                .prepare(&format!("SELECT * FROM {qtable}"))
                .map_err(|e| e.to_string())?;
            let col_count = row_stmt.column_count();
            let col_names: Vec<String> = (0..col_count)
                .map(|i| quote_ident(row_stmt.column_name(i).unwrap_or("")))
                .collect::<Result<_, _>>()?;
            let mut qrows = row_stmt.query([]).map_err(|e| e.to_string())?;
            while let Some(r) = qrows.next().map_err(|e| e.to_string())? {
                let mut vals = Vec::with_capacity(col_count);
                for i in 0..col_count {
                    vals.push(sql_literal(r.get_ref(i).map_err(|e| e.to_string())?));
                }
                dump.push_str(&format!(
                    "INSERT INTO {qtable} ({}) VALUES ({});\n",
                    col_names.join(", "),
                    vals.join(", ")
                ));
            }
            dump.push('\n');
        }
    }

    for (_, kind, sql) in &objects {
        if kind != "table" {
            dump.push_str(sql);
            if !sql.trim_end().ends_with(';') {
                dump.push(';');
            }
            dump.push('\n');
        }
    }

    dump.push_str("COMMIT;\nPRAGMA foreign_keys = ON;\n");
    Ok(dump)
}

fn collect_docs<'a>(nodes: &'a [Node], trail: &mut Vec<String>, out: &mut Vec<(String, &'a Node)>) {
    for n in nodes {
        if n.kind == NodeKind::Document {
            out.push((trail.join(" / "), n));
        }
        if !n.children.is_empty() {
            trail.push(n.title.trim_start_matches('\u{200B}').to_string());
            collect_docs(&n.children, trail, out);
            trail.pop();
        }
    }
}

pub fn sync_project(
    base: &Path,
    project_id: &str,
    db_name: &str,
    project: &Project,
) -> Result<usize, String> {
    let path = db_path(base, project_id, db_name)?;
    let mut conn = open_db(&path)?;
    // Temporarily disable FK checks during mirror rebuild so user tables referencing synced tables don't fail DROP.
    let _ = conn.execute_batch("PRAGMA foreign_keys = OFF;");
    let tx = conn.transaction().map_err(|e| e.to_string())?;

    tx.execute_batch(
        "DROP TABLE IF EXISTS documents;
         DROP TABLE IF EXISTS characters;
         DROP TABLE IF EXISTS places;
         DROP TABLE IF EXISTS artifacts;
         DROP TABLE IF EXISTS sources;
         CREATE TABLE documents (
           id TEXT PRIMARY KEY,
           title TEXT NOT NULL,
           folder TEXT NOT NULL,
           doc_type TEXT NOT NULL,
           status TEXT NOT NULL,
           label TEXT NOT NULL,
           words INTEGER NOT NULL,
           word_target INTEGER NOT NULL,
           include INTEGER NOT NULL,
           tags TEXT NOT NULL,
           synopsis TEXT NOT NULL
         );
         CREATE TABLE characters (
           id TEXT PRIMARY KEY,
           name TEXT NOT NULL,
           role TEXT NOT NULL,
           goal TEXT NOT NULL,
           need TEXT NOT NULL,
           flaw TEXT NOT NULL,
           arc TEXT NOT NULL,
           notes TEXT NOT NULL
         );
         CREATE TABLE places (
           id TEXT PRIMARY KEY,
           name TEXT NOT NULL,
           atmosphere TEXT NOT NULL,
           purpose TEXT NOT NULL,
           description TEXT NOT NULL,
           notes TEXT NOT NULL
         );
         CREATE TABLE artifacts (
           id TEXT PRIMARY KEY,
           name TEXT NOT NULL,
           kind TEXT NOT NULL,
           significance TEXT NOT NULL,
           description TEXT NOT NULL
         );
         CREATE TABLE sources (
           id TEXT PRIMARY KEY,
           citekey TEXT NOT NULL,
           title TEXT NOT NULL,
           authors TEXT NOT NULL,
           year TEXT NOT NULL,
           url TEXT NOT NULL,
           notes TEXT NOT NULL
         );",
    )
    .map_err(|e| e.to_string())?;

    let mut total = 0usize;

    let mut docs = Vec::new();
    let mut trail = Vec::new();
    collect_docs(&project.binder, &mut trail, &mut docs);
    {
        let mut stmt = tx
            .prepare(
                "INSERT INTO documents (id, title, folder, doc_type, status, label, words, word_target, include, tags, synopsis) \
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            )
            .map_err(|e| e.to_string())?;
        for (folder, doc) in docs {
            let title = doc.title.trim_start_matches('\u{200B}');
            let dt = serde_json::to_value(&doc.doc_type)
                .ok()
                .and_then(|v| v.as_str().map(String::from))
                .unwrap_or_else(|| "prose".into());
            let st = serde_json::to_value(&doc.status)
                .ok()
                .and_then(|v| v.as_str().map(String::from))
                .unwrap_or_else(|| "idea".into());
            let lb = serde_json::to_value(&doc.label)
                .ok()
                .and_then(|v| v.as_str().map(String::from))
                .unwrap_or_else(|| "none".into());
            let doc_words = i64::from(node_prose_words(doc));
            stmt.execute(rusqlite::params![
                doc.id,
                title,
                folder,
                dt,
                st,
                lb,
                doc_words,
                i64::from(doc.word_target),
                i64::from(doc.include),
                doc.tags.join(", "),
                doc.synopsis
            ])
            .map_err(|e| e.to_string())?;
            total += 1;
        }
    }

    {
        let mut stmt = tx
            .prepare(
                "INSERT INTO characters (id, name, role, goal, need, flaw, arc, notes) \
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            )
            .map_err(|e| e.to_string())?;
        for ch in &project.characters {
            stmt.execute(rusqlite::params![
                ch.id, ch.name, ch.role, ch.goal, ch.need, ch.flaw, ch.arc, ch.notes
            ])
            .map_err(|e| e.to_string())?;
            total += 1;
        }
    }

    {
        let mut stmt = tx
            .prepare(
                "INSERT INTO places (id, name, atmosphere, purpose, description, notes) \
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            )
            .map_err(|e| e.to_string())?;
        for pl in &project.places {
            stmt.execute(rusqlite::params![
                pl.id,
                pl.name,
                pl.atmosphere,
                pl.purpose,
                pl.description,
                pl.notes
            ])
            .map_err(|e| e.to_string())?;
            total += 1;
        }
    }

    {
        let mut stmt = tx
            .prepare(
                "INSERT INTO artifacts (id, name, kind, significance, description) \
                 VALUES (?1, ?2, ?3, ?4, ?5)",
            )
            .map_err(|e| e.to_string())?;
        for ar in &project.artifacts {
            stmt.execute(rusqlite::params![
                ar.id,
                ar.name,
                ar.kind,
                ar.significance,
                ar.description
            ])
            .map_err(|e| e.to_string())?;
            total += 1;
        }
    }

    {
        let mut stmt = tx
            .prepare(
                "INSERT INTO sources (id, citekey, title, authors, year, url, notes) \
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            )
            .map_err(|e| e.to_string())?;
        for sr in &project.sources {
            stmt.execute(rusqlite::params![
                sr.id,
                sr.citekey,
                sr.title,
                sr.authors,
                sr.year,
                sr.url,
                sr.abstract_text
            ])
            .map_err(|e| e.to_string())?;
            total += 1;
        }
    }

    tx.commit().map_err(|e| e.to_string())?;
    let _ = conn.execute_batch("PRAGMA foreign_keys = ON;");
    Ok(total)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{Character, DocType, Status};

    fn tmp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "ketharune_db_test_{tag}_{}",
            chrono::Local::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn database_lifecycle_and_validation() {
        let base = tmp_dir("life");
        let list = list_databases(&base, "proj-test-01").unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].name, "main");

        let created = create_database(&base, "proj-test-01", "world_lore").unwrap();
        assert_eq!(created.name, "world_lore");

        assert!(create_database(&base, "proj-test-01", "../escape").is_err());
        assert!(create_database(&base, "proj-test-01", "bad/name").is_err());
        assert!(create_database(&base, "proj-test-01", "CON").is_err());
        assert!(create_database(&base, "proj-test-01", "nul").is_err());

        let renamed = rename_database(&base, "proj-test-01", "world_lore", "lore_v2").unwrap();
        assert_eq!(renamed.name, "lore_v2");

        delete_database(&base, "proj-test-01", "lore_v2").unwrap();
        let after = list_databases(&base, "proj-test-01").unwrap();
        assert_eq!(after.len(), 1);
        let _ = fs::remove_dir_all(base);
    }

    #[test]
    fn visual_schema_crud_and_indexes() {
        let base = tmp_dir("crud");
        let _ = list_databases(&base, "proj-test-01").unwrap();

        let schema = create_table(
            &base,
            "proj-test-01",
            "main",
            "factions",
            vec![
                ColumnDefInput {
                    name: "id".into(),
                    col_type: "INTEGER".into(),
                    not_null: true,
                    primary_key: true,
                    auto_increment: true,
                    unique: false,
                    default_value: None,
                },
                ColumnDefInput {
                    name: "name".into(),
                    col_type: "TEXT".into(),
                    not_null: true,
                    primary_key: false,
                    auto_increment: false,
                    unique: true,
                    default_value: None,
                },
                ColumnDefInput {
                    name: "power".into(),
                    col_type: "INTEGER".into(),
                    not_null: false,
                    primary_key: false,
                    auto_increment: false,
                    unique: false,
                    default_value: Some("10".into()),
                },
            ],
        )
        .unwrap();
        assert_eq!(schema.columns.len(), 3);

        alter_table(
            &base,
            "proj-test-01",
            "main",
            AlterTableAction::AddColumn {
                table: "factions".into(),
                column: ColumnDefInput {
                    name: "motto".into(),
                    col_type: "TEXT".into(),
                    not_null: false,
                    primary_key: false,
                    auto_increment: false,
                    unique: false,
                    default_value: Some("Honor".into()),
                },
            },
        )
        .unwrap();

        alter_table(
            &base,
            "proj-test-01",
            "main",
            AlterTableAction::CreateIndex {
                table: "factions".into(),
                index_name: "idx_factions_power".into(),
                columns: vec!["power".into()],
                unique: false,
            },
        )
        .unwrap();

        let mut row1 = HashMap::new();
        row1.insert("name".into(), JsonValue::String("Орден Маяка".into()));
        row1.insert("power".into(), JsonValue::Number(Number::from(85)));
        let rid = insert_row(&base, "proj-test-01", "main", "factions", row1).unwrap();
        assert!(rid >= 1);

        update_cell(
            &base,
            "proj-test-01",
            "main",
            "factions",
            rid,
            "power",
            JsonValue::Number(Number::from(99)),
        )
        .unwrap();

        let fetched = query_rows(
            &base,
            "proj-test-01",
            "main",
            QueryRowsRequest {
                table: "factions".into(),
                limit: 50,
                offset: 0,
                search: "Маяка".into(),
                sort_col: Some("power".into()),
                sort_asc: false,
            },
        )
        .unwrap();
        assert_eq!(fetched.total, 1);
        assert_eq!(fetched.rows[0][2], JsonValue::Number(Number::from(99)));
        assert_eq!(fetched.rows[0][3], JsonValue::String("Honor".into()));

        let deleted = delete_rows(&base, "proj-test-01", "main", "factions", vec![rid]).unwrap();
        assert_eq!(deleted, 1);

        alter_table(
            &base,
            "proj-test-01",
            "main",
            AlterTableAction::RenameColumn {
                table: "factions".into(),
                old_name: "motto".into(),
                new_name: "creed".into(),
            },
        )
        .unwrap();
        alter_table(
            &base,
            "proj-test-01",
            "main",
            AlterTableAction::DropColumn {
                table: "factions".into(),
                column_name: "creed".into(),
            },
        )
        .unwrap();
        alter_table(
            &base,
            "proj-test-01",
            "main",
            AlterTableAction::DropIndex {
                index_name: "idx_factions_power".into(),
            },
        )
        .unwrap();
        alter_table(
            &base,
            "proj-test-01",
            "main",
            AlterTableAction::RenameTable {
                table: "factions".into(),
                new_name: "guilds".into(),
            },
        )
        .unwrap();
        let tables = list_tables(&base, "proj-test-01", "main").unwrap();
        assert_eq!(tables[0].name, "guilds");
        assert_eq!(tables[0].columns.len(), 3);

        alter_table(
            &base,
            "proj-test-01",
            "main",
            AlterTableAction::DropTable {
                table: "guilds".into(),
            },
        )
        .unwrap();
        assert!(list_tables(&base, "proj-test-01", "main").unwrap().is_empty());
        let _ = fs::remove_dir_all(base);
    }

    #[test]
    fn sql_script_execution_and_export_roundtrip() {
        let base = tmp_dir("sql");
        let _ = list_databases(&base, "proj-test-01").unwrap();

        let script = r#"
            -- Create relational tables with semicolon inside comment;
            CREATE TABLE regions (id INTEGER PRIMARY KEY, title TEXT NOT NULL);
            CREATE TABLE cities (id INTEGER PRIMARY KEY, name TEXT NOT NULL, region_id INTEGER REFERENCES regions(id), pop INTEGER);
            INSERT INTO regions VALUES (1, 'Север; мыс'), (2, 'Юг');
            INSERT INTO cities VALUES (1, 'Порт-Вейн', 1, 12000), (2, 'Сольград', 1, 4500), (3, 'Красная Бухта', 2, 8000);
            SELECT r.title, COUNT(c.id) AS city_count, SUM(c.pop) AS total_pop
            FROM regions r JOIN cities c ON c.region_id = r.id
            GROUP BY r.id
            ORDER BY total_pop DESC;
        "#;

        let res = execute_sql(&base, "proj-test-01", "main", script).unwrap();
        assert!(res.schema_changed);
        let last = res.statements.last().unwrap();
        assert_eq!(last.kind, "rows");
        assert_eq!(last.columns, vec!["title", "city_count", "total_pop"]);
        assert_eq!(last.rows.len(), 2);
        assert_eq!(last.rows[0][0], JsonValue::String("Север; мыс".into()));
        assert_eq!(last.rows[0][2], JsonValue::Number(Number::from(16500)));

        // Export SQL dump and import into a second database
        let dump = export_sql(&base, "proj-test-01", "main").unwrap();
        let _ = create_database(&base, "proj-test-01", "clone").unwrap();
        let replay = execute_sql(&base, "proj-test-01", "clone", &dump).unwrap();
        assert!(replay.schema_changed);
        let tables = list_tables(&base, "proj-test-01", "clone").unwrap();
        assert_eq!(tables.len(), 2);
        assert_eq!(tables[0].row_count + tables[1].row_count, 5);

        // Invalid SQL returns an error
        assert!(execute_sql(&base, "proj-test-01", "main", "SELEC * FORM nope").is_err());

        // Trigger with nested CASE ... END should not split prematurely
        let trig_sql = r#"
            CREATE TABLE audit_log (id INTEGER PRIMARY KEY, tag TEXT);
            CREATE TRIGGER trg_city_audit AFTER INSERT ON cities
            BEGIN
                INSERT INTO audit_log(tag) VALUES (CASE WHEN NEW.pop > 5000 THEN 'big' ELSE 'small' END);
            END;
            INSERT INTO cities VALUES (99, 'Тестград', 1, 9000);
            SELECT tag FROM audit_log;
        "#;
        let trig_res = execute_sql(&base, "proj-test-01", "main", trig_sql).unwrap();
        assert_eq!(trig_res.statements.last().unwrap().rows[0][0], JsonValue::String("big".into()));

        // SQL injection attempt via column default value is cleanly escaped as a string literal
        let inj_schema = create_table(
            &base,
            "proj-test-01",
            "main",
            "safe_defaults",
            vec![
                ColumnDefInput {
                    name: "id".into(),
                    col_type: "INTEGER".into(),
                    not_null: true,
                    primary_key: true,
                    auto_increment: false,
                    unique: false,
                    default_value: None,
                },
                ColumnDefInput {
                    name: "note".into(),
                    col_type: "TEXT".into(),
                    not_null: false,
                    primary_key: false,
                    auto_increment: false,
                    unique: false,
                    default_value: Some("'); DROP TABLE cities; --".into()),
                },
            ],
        )
        .unwrap();
        assert_eq!(inj_schema.name, "safe_defaults");
        let still_there = execute_sql(&base, "proj-test-01", "main", "SELECT COUNT(*) FROM cities").unwrap();
        assert_eq!(still_there.statements[0].rows[0][0], JsonValue::Number(Number::from(4)));
        let _ = fs::remove_dir_all(base);
    }

    #[test]
    fn sync_project_populates_queryable_tables() {
        let base = tmp_dir("sync");
        let _ = list_databases(&base, "proj-test-01").unwrap();

        let project = Project {
            id: "proj-test-01".into(),
            title: "Тест".into(),
            binder: vec![Node {
                id: "d1".into(),
                title: "Глава 1".into(),
                kind: NodeKind::Document,
                doc_type: DocType::Prose,
                status: Status::Draft,
                content: "Один два три четыре пять".into(),
                tags: vec!["старт".into()],
                ..Node::default()
            }],
            characters: vec![Character {
                id: "c1".into(),
                name: "Артур".into(),
                role: "Смотритель".into(),
                ..Character::default()
            }],
            ..Project::default()
        };

        let synced = sync_project(&base, "proj-test-01", "main", &project).unwrap();
        assert_eq!(synced, 2);

        let q = execute_sql(
            &base,
            "proj-test-01",
            "main",
            "SELECT title, words FROM documents WHERE words >= 5",
        )
        .unwrap();
        assert_eq!(q.statements[0].rows.len(), 1);
        assert_eq!(q.statements[0].rows[0][0], JsonValue::String("Глава 1".into()));
        assert_eq!(q.statements[0].rows[0][1], JsonValue::Number(Number::from(5)));
        let _ = fs::remove_dir_all(base);
    }

    #[test]
    fn add_and_drop_foreign_key_rebuilds_table_preserving_data_and_constraints() {
        let base = tmp_dir("er_fk");
        let _ = list_databases(&base, "proj-test-01").unwrap();
        execute_sql(
            &base,
            "proj-test-01",
            "main",
            "CREATE TABLE authors (id INTEGER PRIMARY KEY, name TEXT);\
             CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT);\
             INSERT INTO authors VALUES (1, 'Толстой');\
             INSERT INTO books VALUES (10, 'Война и мир');",
        )
        .unwrap();

        // Add 1:N FK with automatic FK column creation
        alter_table(
            &base,
            "proj-test-01",
            "main",
            AlterTableAction::AddForeignKey {
                table: "books".into(),
                from_column: "authors_id".into(),
                ref_table: "authors".into(),
                ref_column: "id".into(),
                on_delete: "CASCADE".into(),
                on_update: "CASCADE".into(),
                create_column: true,
                column_type: Some("INTEGER".into()),
                unique_fk: false,
            },
        )
        .unwrap();

        let tables = list_tables(&base, "proj-test-01", "main").unwrap();
        let books = tables.iter().find(|t| t.name == "books").unwrap();
        assert_eq!(books.row_count, 1);
        assert!(books.columns.iter().any(|c| c.name == "authors_id"));
        assert_eq!(books.foreign_keys.len(), 1);
        assert_eq!(books.foreign_keys[0].table, "authors");
        assert_eq!(books.foreign_keys[0].from, "authors_id");
        assert_eq!(books.foreign_keys[0].to, "id");
        assert_eq!(books.foreign_keys[0].on_delete, "CASCADE");

        // SQLite enforces the real FK constraint!
        let bad_ins = execute_sql(
            &base,
            "proj-test-01",
            "main",
            "INSERT INTO books (id, title, authors_id) VALUES (11, 'Bad', 999);",
        );
        assert!(bad_ins.is_err(), "Expected SQLite FK violation on non-existent author");

        let ok_ins = execute_sql(
            &base,
            "proj-test-01",
            "main",
            "INSERT INTO books (id, title, authors_id) VALUES (11, 'Анна Каренина', 1);",
        );
        assert!(ok_ins.is_ok());

        // Drop FK cleanly while preserving all rows and columns
        alter_table(
            &base,
            "proj-test-01",
            "main",
            AlterTableAction::DropForeignKey {
                table: "books".into(),
                from_column: "authors_id".into(),
                ref_table: "authors".into(),
                ref_column: "id".into(),
            },
        )
        .unwrap();
        let tables_after = list_tables(&base, "proj-test-01", "main").unwrap();
        let books_after = tables_after.iter().find(|t| t.name == "books").unwrap();
        assert_eq!(books_after.row_count, 2);
        assert!(books_after.foreign_keys.is_empty());

        let _ = fs::remove_dir_all(base);
    }
}
