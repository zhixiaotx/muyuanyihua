use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use rusqlite::types::{Value as SqlVal, ValueRef};
use rusqlite::{Connection, OpenFlags};
use serde::{Deserialize, Serialize};
use serde_json::{Map as JsonMap, Value as JsonVal};
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::{Cursor, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::ipc::Response as IpcResponse;
use tauri::{Manager, State};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

const SCHEMA_VERSION: i32 = 2;

const SCHEMA_SQL: &str = r#"
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS patients (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    gender TEXT,
    age INTEGER,
    phone TEXT,
    pinyin TEXT,
    firstVisitDate TEXT,
    tags TEXT,
    allergies TEXT,
    address TEXT,
    createdAt INTEGER NOT NULL,
    updatedAt INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS visits (
    id TEXT PRIMARY KEY,
    patientId TEXT NOT NULL,
    patientName TEXT,
    date TEXT,
    visitType TEXT,
    payloadJson TEXT NOT NULL,
    advice TEXT,
    createdAt INTEGER NOT NULL,
    updatedAt INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_visits_patient ON visits(patientId);
  CREATE TABLE IF NOT EXISTS visit_images (
    id TEXT PRIMARY KEY,
    visitId TEXT NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
    section TEXT NOT NULL DEFAULT 'legacy',
    sha256_hash TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    thumb_hash TEXT,
    file_size INTEGER,
    remote_url TEXT,
    sortOrder INTEGER NOT NULL DEFAULT 0,
    createdAt INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_visit_images_visit ON visit_images(visitId);
  CREATE INDEX IF NOT EXISTS idx_visit_images_hash ON visit_images(sha256_hash);
  CREATE TABLE IF NOT EXISTS custom_formulas (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT,
    source TEXT,
    compositionJson TEXT,
    rawDosage TEXT,
    modernDosage TEXT,
    indication TEXT,
    usage TEXT,
    contraindication TEXT,
    originalText TEXT,
    isCustom INTEGER NOT NULL DEFAULT 1,
    createdAt INTEGER NOT NULL,
    updatedAt INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS formula_images (
    id TEXT PRIMARY KEY,
    formulaId TEXT NOT NULL REFERENCES custom_formulas(id) ON DELETE CASCADE,
    sha256_hash TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    thumb_hash TEXT,
    file_size INTEGER,
    remote_url TEXT,
    sortOrder INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_formula_images_formula ON formula_images(formulaId);
  CREATE INDEX IF NOT EXISTS idx_formula_images_hash ON formula_images(sha256_hash);
  CREATE TABLE IF NOT EXISTS assets (
    sha256_hash TEXT PRIMARY KEY,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL DEFAULT 0,
    thumb_hash TEXT,
    remote_url TEXT,
    createdAt INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tombstones (
    id TEXT PRIMARY KEY,
    entityId TEXT,
    entityType TEXT NOT NULL,
    deletedAt INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS snapshots (
    id TEXT PRIMARY KEY,
    reason TEXT,
    patientCount INTEGER,
    visitCount INTEGER,
    imageCount INTEGER,
    formulaCount INTEGER,
    sizeBytes INTEGER,
    payloadJson TEXT NOT NULL,
    createdAt INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    valueJson TEXT NOT NULL
  );
"#;

pub struct NativeDbState {
    pub conn: Connection,
    pub db_path: PathBuf,
    pub assets_dir: PathBuf,
    pub cache_dir: PathBuf,
    pub platform: &'static str,
    pub engine_id: &'static str,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageInitInfo {
    pub platform: String,
    pub engine_id: String,
    pub db_path: String,
    pub assets_dir: String,
    pub schema_version: i32,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SqlStatementInput {
    pub sql: String,
    pub bind: Option<Vec<JsonVal>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedAssetInfo {
    pub hash: String,
    pub mime: String,
    pub ext: String,
    pub filename: String,
    pub size: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadAssetResult {
    pub mime: String,
    pub size: usize,
    pub base64: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AssetEntryInfo {
    pub name: String,
    pub hash: String,
    pub mime: String,
    pub size: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RustZipImportPayload {
    pub has_db: bool,
    pub manifest_json: Option<String>,
    pub patients: Vec<JsonMap<String, JsonVal>>,
    pub visits: Vec<JsonMap<String, JsonVal>>,
    pub visit_images: Vec<JsonMap<String, JsonVal>>,
    pub custom_formulas: Vec<JsonMap<String, JsonVal>>,
    pub formula_images: Vec<JsonMap<String, JsonVal>>,
    pub tombstones: Vec<JsonMap<String, JsonVal>>,
    pub verified_asset_count: usize,
    pub corrupted_asset_count: usize,
    pub missing_asset_count: usize,
    pub migrated_from_version: Option<i32>,
    pub assets: HashMap<String, String>,
}

const ALL_ASSET_EXTS: &[&str] = &[
    "jpg", "jpeg", "png", "webp", "gif", "bmp", "svg", "mp4", "mov", "webm", "mkv", "avi", "3gp",
];

fn extension_from_mime(mime: Option<&str>) -> &'static str {
    let raw = mime.unwrap_or("").trim();
    let base = raw.split(';').next().unwrap_or("").trim().to_ascii_lowercase();
    match base.as_str() {
        "image/png" => "png",
        "image/webp" => "webp",
        "image/gif" => "gif",
        "image/bmp" => "bmp",
        "image/svg+xml" => "svg",
        "video/mp4" => "mp4",
        "video/quicktime" => "mov",
        "video/webm" => "webm",
        "video/x-matroska" => "mkv",
        "video/x-msvideo" => "avi",
        "video/3gpp" => "3gp",
        _ => "jpg",
    }
}

fn mime_from_extension(filename: &str) -> &'static str {
    let ext = Path::new(filename)
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    match ext.as_str() {
        "png" => "image/png",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "bmp" => "image/bmp",
        "svg" => "image/svg+xml",
        "mp4" => "video/mp4",
        "mov" => "video/quicktime",
        "webm" => "video/webm",
        "mkv" => "video/x-matroska",
        "avi" => "video/x-msvideo",
        "3gp" => "video/3gpp",
        _ => "image/jpeg",
    }
}

fn sniff_mime_from_bytes(bytes: &[u8], fallback_name: &str) -> &'static str {
    if bytes.len() >= 12 {
        if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47]) {
            return "image/png";
        }
        if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
            return "image/jpeg";
        }
        if bytes.starts_with(b"RIFF") && &bytes[8..12] == b"WEBP" {
            return "image/webp";
        }
        if bytes.starts_with(b"RIFF") && &bytes[8..11] == b"AVI" {
            return "video/x-msvideo";
        }
        if bytes.starts_with(b"GIF8") {
            return "image/gif";
        }
        if bytes.starts_with(&[0x1A, 0x45, 0xDF, 0xA3]) {
            return "video/webm";
        }
        if &bytes[4..8] == b"ftyp" {
            let brand = &bytes[8..12];
            if brand.starts_with(b"qt") {
                return "video/quicktime";
            }
            if brand.starts_with(b"3g") {
                return "video/3gpp";
            }
            return "video/mp4";
        }
    }
    if bytes.len() >= 2 && bytes[0] == 0x42 && bytes[1] == 0x4D {
        return "image/bmp";
    }
    if bytes.len() >= 5 {
        let head_len = bytes.len().min(256);
        if let Ok(head) = std::str::from_utf8(&bytes[..head_len]) {
            let trimmed = head.trim_start();
            if trimmed.starts_with("<svg") || (trimmed.starts_with("<?xml") && trimmed.contains("<svg")) {
                return "image/svg+xml";
            }
        }
    }
    mime_from_extension(fallback_name)
}

fn ensure_table_columns(conn: &Connection, table: &str, cols: &[(&str, &str)]) -> Result<(), String> {
    let pragma_sql = format!("PRAGMA table_info({table})");
    let mut existing = HashSet::new();
    let rows = query_conn_rows(conn, &pragma_sql, None)?;
    for row in rows {
        if let Some(JsonVal::String(name)) = row.get("name") {
            existing.insert(name.clone());
        }
    }
    for (col_name, sql_type) in cols {
        if !existing.contains(*col_name) {
            let alter_sql = format!("ALTER TABLE {table} ADD COLUMN {col_name} {sql_type};");
            conn.execute_batch(&alter_sql).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

fn migrate_sqlite_schema(conn: &Connection) -> Result<Option<i32>, String> {
    let prev_version: i32 = conn
        .pragma_query_value(None, "user_version", |row| row.get(0))
        .unwrap_or(0);
    conn.execute_batch(SCHEMA_SQL).map_err(|e| e.to_string())?;
    if prev_version < SCHEMA_VERSION {
        ensure_table_columns(
            conn,
            "visit_images",
            &[
                ("thumb_hash", "TEXT"),
                ("file_size", "INTEGER"),
                ("remote_url", "TEXT"),
            ],
        )?;
        ensure_table_columns(
            conn,
            "formula_images",
            &[
                ("thumb_hash", "TEXT"),
                ("file_size", "INTEGER"),
                ("remote_url", "TEXT"),
            ],
        )?;
    }
    conn.execute_batch(&format!("PRAGMA user_version = {SCHEMA_VERSION};"))
        .map_err(|e| e.to_string())?;
    Ok(if prev_version > 0 && prev_version < SCHEMA_VERSION {
        Some(prev_version)
    } else {
        None
    })
}

fn sanitize_hash(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty()
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains("..")
    {
        return Err("无效的 SHA-256 资产哈希".to_string());
    }
    Ok(trimmed.to_string())
}

fn json_to_sql(v: &JsonVal) -> SqlVal {
    match v {
        JsonVal::Null => SqlVal::Null,
        JsonVal::Bool(b) => SqlVal::Integer(if *b { 1 } else { 0 }),
        JsonVal::Number(n) => {
            if let Some(i) = n.as_i64() {
                SqlVal::Integer(i)
            } else if let Some(u) = n.as_u64() {
                if u <= i64::MAX as u64 {
                    SqlVal::Integer(u as i64)
                } else {
                    SqlVal::Real(u as f64)
                }
            } else if let Some(f) = n.as_f64() {
                SqlVal::Real(f)
            } else {
                SqlVal::Null
            }
        }
        JsonVal::String(s) => SqlVal::Text(s.clone()),
        other => SqlVal::Text(other.to_string()),
    }
}

fn sql_ref_to_json(val: ValueRef<'_>) -> JsonVal {
    match val {
        ValueRef::Null => JsonVal::Null,
        ValueRef::Integer(i) => JsonVal::Number(i.into()),
        ValueRef::Real(f) => serde_json::Number::from_f64(f)
            .map(JsonVal::Number)
            .unwrap_or(JsonVal::Null),
        ValueRef::Text(bytes) => JsonVal::String(String::from_utf8_lossy(bytes).into_owned()),
        ValueRef::Blob(bytes) => JsonVal::String(B64.encode(bytes)),
    }
}

fn query_conn_rows(
    conn: &Connection,
    sql: &str,
    bind: Option<Vec<JsonVal>>,
) -> Result<Vec<JsonMap<String, JsonVal>>, String> {
    let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
    let col_names: Vec<String> = stmt
        .column_names()
        .iter()
        .map(|s| (*s).to_string())
        .collect();
    let params: Vec<SqlVal> = bind
        .unwrap_or_default()
        .iter()
        .map(json_to_sql)
        .collect();

    let mut rows_out = Vec::new();
    let mut rows = stmt
        .query(rusqlite::params_from_iter(params.iter()))
        .map_err(|e| e.to_string())?;
    while let Some(row) = rows.next().map_err(|e| e.to_string())? {
        let mut obj = JsonMap::new();
        for (idx, col) in col_names.iter().enumerate() {
            let vref = row.get_ref(idx).map_err(|e| e.to_string())?;
            obj.insert(col.clone(), sql_ref_to_json(vref));
        }
        rows_out.push(obj);
    }
    Ok(rows_out)
}

fn unique_temp_path(dir: &Path, prefix: &str, ext: &str) -> PathBuf {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    dir.join(format!("{}_{}_{}.{}", prefix, std::process::id(), nanos, ext))
}

#[tauri::command]
fn storage_init(state: State<'_, Mutex<NativeDbState>>) -> Result<StorageInitInfo, String> {
    let guard = state.lock().map_err(|e| e.to_string())?;
    Ok(StorageInitInfo {
        platform: guard.platform.to_string(),
        engine_id: guard.engine_id.to_string(),
        db_path: guard.db_path.to_string_lossy().into_owned(),
        assets_dir: guard.assets_dir.to_string_lossy().into_owned(),
        schema_version: SCHEMA_VERSION,
    })
}

#[tauri::command]
fn storage_query(
    state: State<'_, Mutex<NativeDbState>>,
    sql: String,
    bind: Option<Vec<JsonVal>>,
) -> Result<Vec<JsonMap<String, JsonVal>>, String> {
    let guard = state.lock().map_err(|e| e.to_string())?;
    query_conn_rows(&guard.conn, &sql, bind)
}

#[tauri::command]
fn storage_exec(
    state: State<'_, Mutex<NativeDbState>>,
    sql: String,
    bind: Option<Vec<JsonVal>>,
) -> Result<(), String> {
    let guard = state.lock().map_err(|e| e.to_string())?;
    let params: Vec<SqlVal> = bind
        .unwrap_or_default()
        .iter()
        .map(json_to_sql)
        .collect();
    guard
        .conn
        .execute(&sql, rusqlite::params_from_iter(params.iter()))
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn storage_run_batch(
    state: State<'_, Mutex<NativeDbState>>,
    statements: Vec<SqlStatementInput>,
) -> Result<(), String> {
    let mut guard = state.lock().map_err(|e| e.to_string())?;
    let tx = guard
        .conn
        .unchecked_transaction()
        .map_err(|e| e.to_string())?;
    for stmt in statements {
        let params: Vec<SqlVal> = stmt
            .bind
            .unwrap_or_default()
            .iter()
            .map(json_to_sql)
            .collect();
        tx.execute(&stmt.sql, rusqlite::params_from_iter(params.iter()))
            .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn storage_save_asset(
    state: State<'_, Mutex<NativeDbState>>,
    bytes_b64: String,
    mime_type: Option<String>,
) -> Result<SavedAssetInfo, String> {
    let clean = bytes_b64.trim();
    let payload = if let Some(idx) = clean.find(',') {
        &clean[idx + 1..]
    } else {
        clean
    };
    let compact: String = payload.chars().filter(|c| !c.is_whitespace()).collect();
    let raw = B64.decode(&compact).map_err(|e| format!("Base64 解码失败: {e}"))?;

    let mut hasher = Sha256::new();
    hasher.update(&raw);
    let hash = hex::encode(hasher.finalize());

    let sniffed = sniff_mime_from_bytes(&raw, "asset.bin");
    let resolved_mime = mime_type
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(sniffed)
        .to_string();
    let ext = extension_from_mime(Some(resolved_mime.as_str()));
    let filename = format!("{hash}.{ext}");

    let assets_dir = {
        let guard = state.lock().map_err(|e| e.to_string())?;
        guard.assets_dir.clone()
    };
    fs::create_dir_all(&assets_dir).map_err(|e| e.to_string())?;

    let target_path = assets_dir.join(&filename);
    if !target_path.exists() {
        fs::write(&target_path, &raw).map_err(|e| e.to_string())?;
    }

    Ok(SavedAssetInfo {
        hash,
        mime: resolved_mime,
        ext: ext.to_string(),
        filename,
        size: raw.len() as u64,
    })
}

fn find_asset_file(assets_dir: &Path, hash: &str, mime_hint: Option<&str>) -> Option<PathBuf> {
    if let Some(m) = mime_hint {
        let preferred = assets_dir.join(format!("{hash}.{}", extension_from_mime(Some(m))));
        if preferred.exists() {
            return Some(preferred);
        }
    }
    for ext in ALL_ASSET_EXTS {
        let candidate = assets_dir.join(format!("{hash}.{ext}"));
        if candidate.exists() {
            return Some(candidate);
        }
    }
    let no_ext = assets_dir.join(hash);
    if no_ext.exists() {
        return Some(no_ext);
    }
    None
}

#[tauri::command]
fn storage_read_asset(
    state: State<'_, Mutex<NativeDbState>>,
    hash: String,
    mime_type: Option<String>,
) -> Result<Option<ReadAssetResult>, String> {
    let safe_hash = sanitize_hash(&hash)?;
    let assets_dir = {
        let guard = state.lock().map_err(|e| e.to_string())?;
        guard.assets_dir.clone()
    };
    let Some(path) = find_asset_file(&assets_dir, &safe_hash, mime_type.as_deref()) else {
        return Ok(None);
    };
    let bytes = fs::read(&path).map_err(|e| e.to_string())?;
    let name = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("asset.jpg");
    let sniffed = sniff_mime_from_bytes(&bytes, name);
    let resolved_mime = mime_type
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(sniffed)
        .to_string();

    Ok(Some(ReadAssetResult {
        mime: resolved_mime,
        size: bytes.len(),
        base64: B64.encode(&bytes),
    }))
}

#[tauri::command]
fn storage_delete_asset(
    state: State<'_, Mutex<NativeDbState>>,
    hash: String,
) -> Result<(), String> {
    let safe_hash = sanitize_hash(&hash)?;
    let assets_dir = {
        let guard = state.lock().map_err(|e| e.to_string())?;
        guard.assets_dir.clone()
    };
    for ext in ALL_ASSET_EXTS {
        let p = assets_dir.join(format!("{safe_hash}.{ext}"));
        if p.exists() {
            let _ = fs::remove_file(p);
        }
    }
    let bare = assets_dir.join(&safe_hash);
    if bare.exists() {
        let _ = fs::remove_file(bare);
    }
    Ok(())
}

#[tauri::command]
fn storage_list_assets(
    state: State<'_, Mutex<NativeDbState>>,
) -> Result<Vec<AssetEntryInfo>, String> {
    let assets_dir = {
        let guard = state.lock().map_err(|e| e.to_string())?;
        guard.assets_dir.clone()
    };
    if !assets_dir.exists() {
        return Ok(Vec::new());
    }
    let mut entries = Vec::new();
    for entry in fs::read_dir(&assets_dir).map_err(|e| e.to_string())? {
        let Ok(entry) = entry else { continue };
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|s| s.to_str()).map(str::to_string) else {
            continue;
        };
        let size = entry.metadata().map(|m| m.len()).unwrap_or(0);
        let hash = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or(&name)
            .to_string();
        let mime = mime_from_extension(&name).to_string();
        entries.push(AssetEntryInfo {
            name,
            hash,
            mime,
            size,
        });
    }
    Ok(entries)
}

#[tauri::command]
fn storage_export_zip(
    state: State<'_, Mutex<NativeDbState>>,
    manifest_json: String,
    allowed_hashes: Option<Vec<String>>,
) -> Result<IpcResponse, String> {
    let (assets_dir, tmp_db) = {
        let guard = state.lock().map_err(|e| e.to_string())?;
        fs::create_dir_all(&guard.cache_dir).map_err(|e| e.to_string())?;
        let tmp = unique_temp_path(&guard.cache_dir, "app_export", "db");
        if tmp.exists() {
            let _ = fs::remove_file(&tmp);
        }
        let tmp_str = tmp.to_string_lossy().into_owned();
        guard
            .conn
            .execute("VACUUM INTO ?1", rusqlite::params![tmp_str])
            .map_err(|e| format!("导出 SQLite 快照失败: {e}"))?;
        (guard.assets_dir.clone(), tmp)
    };

    let db_bytes = fs::read(&tmp_db).map_err(|e| e.to_string());
    let _ = fs::remove_file(&tmp_db);
    let db_bytes = db_bytes?;

    let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
    let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

    writer
        .start_file("app.db", opts)
        .map_err(|e| e.to_string())?;
    writer.write_all(&db_bytes).map_err(|e| e.to_string())?;

    let allowed_set: Option<HashSet<String>> =
        allowed_hashes.map(|list| list.into_iter().collect());

    writer
        .add_directory("assets/", opts)
        .map_err(|e| e.to_string())?;

    let mut packed_assets = JsonMap::new();
    if assets_dir.exists() {
        for entry in fs::read_dir(&assets_dir).map_err(|e| e.to_string())? {
            let Ok(entry) = entry else { continue };
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let Some(name) = path.file_name().and_then(|s| s.to_str()).map(str::to_string) else {
                continue;
            };
            let hash = path
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or(&name)
                .to_string();
            if let Some(ref set) = allowed_set {
                if !set.is_empty() && !set.contains(&hash) {
                    continue;
                }
            }
            let asset_bytes = fs::read(&path).map_err(|e| e.to_string())?;
            writer
                .start_file(format!("assets/{name}"), opts)
                .map_err(|e| e.to_string())?;
            writer.write_all(&asset_bytes).map_err(|e| e.to_string())?;
            packed_assets.insert(hash, JsonVal::String(name));
        }
    }

    let final_manifest = match serde_json::from_str::<JsonVal>(&manifest_json) {
        Ok(JsonVal::Object(mut obj)) => {
            obj.insert("assets".to_string(), JsonVal::Object(packed_assets));
            serde_json::to_string_pretty(&JsonVal::Object(obj)).unwrap_or(manifest_json)
        }
        _ => manifest_json,
    };

    writer
        .start_file("manifest.json", opts)
        .map_err(|e| e.to_string())?;
    writer
        .write_all(final_manifest.as_bytes())
        .map_err(|e| e.to_string())?;

    let finished = writer.finish().map_err(|e| e.to_string())?;
    Ok(IpcResponse::new(finished.into_inner()))
}

#[tauri::command]
fn storage_import_zip(
    state: State<'_, Mutex<NativeDbState>>,
    zip_b64: String,
    include_custom_formulas: bool,
) -> Result<RustZipImportPayload, String> {
    let cache_dir = {
        let guard = state.lock().map_err(|e| e.to_string())?;
        guard.cache_dir.clone()
    };
    fs::create_dir_all(&cache_dir).map_err(|e| e.to_string())?;

    let compact: String = zip_b64.chars().filter(|c| !c.is_whitespace()).collect();
    let zip_bytes = B64
        .decode(&compact)
        .map_err(|e| format!("ZIP Base64 解析失败: {e}"))?;

    let mut archive =
        ZipArchive::new(Cursor::new(zip_bytes)).map_err(|e| format!("打开 ZIP 失败: {e}"))?;

    let mut db_bytes: Option<Vec<u8>> = None;
    let mut manifest_json: Option<String> = None;
    let mut assets_map: HashMap<String, String> = HashMap::new();
    let mut verified_asset_count = 0usize;
    let mut corrupted_asset_count = 0usize;

    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        if entry.is_dir() {
            continue;
        }
        let name = entry.name().to_string();
        if name == "app.db" || (name == "muyuan.db" && db_bytes.is_none()) {
            let mut buf = Vec::new();
            entry.read_to_end(&mut buf).map_err(|e| e.to_string())?;
            db_bytes = Some(buf);
        } else if name == "manifest.json" {
            let mut s = String::new();
            entry.read_to_string(&mut s).map_err(|e| e.to_string())?;
            manifest_json = Some(s);
        } else if let Some(rel) = name.strip_prefix("assets/") {
            if rel.is_empty() {
                continue;
            }
            let mut buf = Vec::new();
            entry.read_to_end(&mut buf).map_err(|e| e.to_string())?;
            let expected_hash = Path::new(rel)
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("");
            let mut hasher = Sha256::new();
            hasher.update(&buf);
            let actual_hash = hex::encode(hasher.finalize());

            let looks_like_hex =
                expected_hash.len() >= 16 && expected_hash.chars().all(|c| c.is_ascii_hexdigit());
            if looks_like_hex && !actual_hash.eq_ignore_ascii_case(expected_hash) {
                corrupted_asset_count += 1;
                continue;
            }
            verified_asset_count += 1;
            let mime = sniff_mime_from_bytes(&buf, rel);
            assets_map.insert(actual_hash, format!("data:{mime};base64,{}", B64.encode(&buf)));
        }
    }

    if let Some(raw_db) = db_bytes {
        let tmp_db = unique_temp_path(&cache_dir, "app_import", "db");
        fs::write(&tmp_db, &raw_db).map_err(|e| e.to_string())?;

        let read_res = (|| -> Result<RustZipImportPayload, String> {
            let conn = Connection::open_with_flags(&tmp_db, OpenFlags::SQLITE_OPEN_READ_WRITE)
                .map_err(|e| format!("无法打开备份库: {e}"))?;
            let migrated_from_version = migrate_sqlite_schema(&conn)?;
            let patients = query_conn_rows(
                &conn,
                "SELECT * FROM patients ORDER BY updatedAt DESC",
                None,
            )?;
            let visits =
                query_conn_rows(&conn, "SELECT * FROM visits ORDER BY updatedAt DESC", None)?;
            let visit_images = query_conn_rows(
                &conn,
                "SELECT * FROM visit_images ORDER BY sortOrder ASC",
                None,
            )
            .unwrap_or_default();
            let custom_formulas = if include_custom_formulas {
                query_conn_rows(
                    &conn,
                    "SELECT * FROM custom_formulas ORDER BY updatedAt DESC",
                    None,
                )
                .unwrap_or_default()
            } else {
                Vec::new()
            };
            let formula_images = if include_custom_formulas {
                query_conn_rows(
                    &conn,
                    "SELECT * FROM formula_images ORDER BY sortOrder ASC",
                    None,
                )
                .unwrap_or_default()
            } else {
                Vec::new()
            };
            let tombstones =
                query_conn_rows(&conn, "SELECT * FROM tombstones", None).unwrap_or_default();

            let mut referenced_hashes = HashSet::new();
            for row in &visit_images {
                if let Some(JsonVal::String(h)) = row.get("sha256_hash") {
                    referenced_hashes.insert(h.clone());
                }
            }
            for row in &formula_images {
                if let Some(JsonVal::String(h)) = row.get("sha256_hash") {
                    referenced_hashes.insert(h.clone());
                }
            }
            let missing_asset_count = referenced_hashes
                .iter()
                .filter(|h| !assets_map.contains_key(*h))
                .count();

            Ok(RustZipImportPayload {
                has_db: true,
                manifest_json,
                patients,
                visits,
                visit_images,
                custom_formulas,
                formula_images,
                tombstones,
                verified_asset_count,
                corrupted_asset_count,
                missing_asset_count,
                migrated_from_version,
                assets: assets_map,
            })
        })();

        let _ = fs::remove_file(&tmp_db);
        return read_res;
    }

    Ok(RustZipImportPayload {
        has_db: false,
        manifest_json,
        patients: Vec::new(),
        visits: Vec::new(),
        visit_images: Vec::new(),
        custom_formulas: Vec::new(),
        formula_images: Vec::new(),
        tombstones: Vec::new(),
        verified_asset_count,
        corrupted_asset_count,
        missing_asset_count: 0,
        migrated_from_version: None,
        assets: assets_map,
    })
}

#[tauri::command]
fn export_save_to_user_dir(
    app: tauri::AppHandle,
    filename: String,
    bytes_b64: String,
) -> Result<String, String> {
    let base_name = Path::new(&filename)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("muyuan_export.bin");
    let safe_name: String = base_name
        .chars()
        .map(|c| match c {
            '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '_',
            _ => c,
        })
        .collect();
    let final_name = if safe_name.trim().is_empty() {
        "muyuan_export.bin".to_string()
    } else {
        safe_name
    };

    let clean_b64 = bytes_b64.trim();
    let payload = if let Some(idx) = clean_b64.find(',') {
        &clean_b64[idx + 1..]
    } else {
        clean_b64
    };
    let compact: String = payload.chars().filter(|c| !c.is_whitespace()).collect();
    let raw = B64.decode(&compact).map_err(|e| format!("导出编码解码失败: {e}"))?;

    let target_root = app
        .path()
        .download_dir()
        .or_else(|_| app.path().document_dir())
        .or_else(|_| app.path().app_data_dir())
        .map_err(|e| format!("无法获取下载或文档目录: {e}"))?
        .join("沐源医话");

    fs::create_dir_all(&target_root).map_err(|e| e.to_string())?;
    let target_path = target_root.join(&final_name);
    fs::write(&target_path, &raw).map_err(|e| e.to_string())?;
    Ok(target_path.to_string_lossy().into_owned())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let base_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("无法获取应用私有数据目录: {e}"))?
                .join("muyuan_ehr");
            let assets_dir = base_dir.join("assets");
            let cache_dir = app
                .path()
                .app_cache_dir()
                .unwrap_or_else(|_| std::env::temp_dir())
                .join("muyuan_ehr_tmp");

            fs::create_dir_all(&base_dir)?;
            fs::create_dir_all(&assets_dir)?;
            fs::create_dir_all(&cache_dir)?;

            let db_path = base_dir.join("app.db");
            let conn = Connection::open(&db_path)?;
            migrate_sqlite_schema(&conn).map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;

            let (platform, engine_id) = if cfg!(target_os = "android") {
                ("android", "tauri-sqlite-android")
            } else {
                ("pc", "tauri-sqlite-desktop")
            };

            app.manage(Mutex::new(NativeDbState {
                conn,
                db_path,
                assets_dir,
                cache_dir,
                platform,
                engine_id,
            }));

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            storage_init,
            storage_query,
            storage_exec,
            storage_run_batch,
            storage_save_asset,
            storage_read_asset,
            storage_delete_asset,
            storage_list_assets,
            storage_export_zip,
            storage_import_zip,
            export_save_to_user_dir,
        ])
        .run(tauri::generate_context!())
        .expect("error while running 沐源医话 Tauri application");
}
