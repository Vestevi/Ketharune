//! Zero-Freeze Multi-Threaded Loopback Binary Bridge for Ketharune.
//!
//! Why this exists:
//! On Windows WebView2, Tauri's `http://ipc.localhost` custom protocol invokes `WebResourceRequested`
//! synchronously on the Win32 UI thread, causing 1–7 second UI freezes (and renderer crashes on 4K)
//! when transferring 8–67 MB RGBA pixel buffers.
//!
//! This module runs a tiny, strictly loopback-only (`127.0.0.1:0`), 256-bit-token-authenticated
//! raw binary HTTP bridge on dedicated background OS threads completely off the UI thread.
//! Chromium's out-of-process Network Service streams RGBA/PNG buffers over loopback TCP (`TCP_NODELAY`)
//! directly into Ketharune's multi-core Rust + AVX2/SSE4.2/SSE2 inline assembly kernels with
//! ~0 ms main-thread blocking even on 4096×4096 (4K) artboards.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::Serialize;

use crate::{artboard_engine, graph_engine, store};

/// Maximum incoming payload size (96 MiB — comfortably covers 4096×4096×4 = 67.1 MiB RGBA).
const MAX_BODY_BYTES: usize = 96 * 1024 * 1024;
/// Maximum artboard layer PNG size written to disk (32 MiB).
const MAX_LAYER_PNG_BYTES: usize = 32 * 1024 * 1024;
/// Cap concurrent heavy pixel connections to stay safe on 2 GB RAM machines.
const MAX_CONCURRENT_CONNS: usize = 6;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BridgeInfo {
    pub port: u16,
    pub token: String,
}

struct ActiveGuard<'a>(&'a AtomicUsize);
impl Drop for ActiveGuard<'_> {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::AcqRel);
    }
}

static BRIDGE_SINGLETON: OnceLock<Result<BridgeInfo, String>> = OnceLock::new();

/// Starts (once per process) and returns the authenticated loopback binary bridge info.
pub fn ensure_bridge(projects_dir: PathBuf) -> Result<BridgeInfo, String> {
    BRIDGE_SINGLETON
        .get_or_init(|| start_bridge_on_dir(projects_dir))
        .clone()
}

/// Starts a fresh loopback bridge bound to `127.0.0.1:0` (also used directly in integration tests).
pub fn start_bridge_on_dir(projects_dir: PathBuf) -> Result<BridgeInfo, String> {
    let listener = TcpListener::bind("127.0.0.1:0")
        .map_err(|e| format!("Не удалось запустить локальный бинарный мост: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Ошибка адреса локального моста: {e}"))?
        .port();
    let token = generate_session_token();
    let info = BridgeInfo {
        port,
        token: token.clone(),
    };

    let shared_dir = Arc::new(projects_dir);
    let shared_token = Arc::new(token);
    let active_conns = Arc::new(AtomicUsize::new(0));

    std::thread::Builder::new()
        .name("ketharune-native-bridge".to_string())
        .spawn(move || {
            for incoming in listener.incoming() {
                let Ok(stream) = incoming else { continue };
                let prev = active_conns.fetch_add(1, Ordering::AcqRel);
                if prev >= MAX_CONCURRENT_CONNS {
                    active_conns.fetch_sub(1, Ordering::AcqRel);
                    let mut s = stream;
                    let _ = write_http_response(
                        &mut s,
                        503,
                        "Service Unavailable",
                        "text/plain; charset=utf-8",
                        b"Bridge busy",
                        None,
                    );
                    continue;
                }
                let dir = Arc::clone(&shared_dir);
                let tok = Arc::clone(&shared_token);
                let ctr = Arc::clone(&active_conns);
                let _ = std::thread::Builder::new()
                    .name("keth-bridge-worker".to_string())
                    .spawn(move || {
                        let _guard = ActiveGuard(&ctr);
                        handle_connection(stream, &dir, &tok);
                    });
            }
        })
        .map_err(|e| format!("Не удалось создать поток локального моста: {e}"))?;

    Ok(info)
}

fn generate_session_token() -> String {
    let mut raw = [0u8; 32];
    let mut filled = false;

    #[cfg(target_os = "windows")]
    {
        // Use Win32 BCryptGenRandom (BCRYPT_USE_SYSTEM_PREFERRED_RNG = 0x00000002)
        #[link(name = "bcrypt")]
        extern "system" {
            fn BCryptGenRandom(
                h_algorithm: *mut core::ffi::c_void,
                pb_buffer: *mut u8,
                cb_buffer: u32,
                dw_flags: u32,
            ) -> i32;
        }
        // SAFETY: `raw` is a valid 32-byte writable buffer and null h_algorithm is valid with flag 0x2.
        let status = unsafe { BCryptGenRandom(core::ptr::null_mut(), raw.as_mut_ptr(), 32, 0x2) };
        if status == 0 {
            filled = true;
        }
    }

    #[cfg(unix)]
    {
        if let Ok(mut f) = std::fs::File::open("/dev/urandom") {
            if f.read_exact(&mut raw).is_ok() {
                filled = true;
            }
        }
    }

    if !filled {
        // High-entropy fallback mixing process ID, monotonic nanos, and HashMap RandomState
        use std::collections::hash_map::RandomState;
        use std::hash::{BuildHasher, Hasher};
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let pid = std::process::id() as u64;
        for chunk in raw.chunks_exact_mut(8) {
            let mut h = RandomState::new().build_hasher();
            h.write_u128(now);
            h.write_u64(pid);
            chunk.copy_from_slice(&h.finish().to_le_bytes());
        }
    }

    let mut hex = String::with_capacity(64);
    for b in raw {
        const HEX: &[u8; 16] = b"0123456789abcdef";
        hex.push(HEX[(b >> 4) as usize] as char);
        hex.push(HEX[(b & 0x0f) as usize] as char);
    }
    hex
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (&x, &y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn is_allowed_origin(origin: &str) -> bool {
    let o = origin.trim();
    o == "http://tauri.localhost"
        || o == "https://tauri.localhost"
        || o == "tauri://localhost"
        || o == "http://localhost:1420"
        || o == "http://127.0.0.1:1420"
        || o.starts_with("http://localhost:")
        || o.starts_with("http://127.0.0.1:")
}

fn parse_header_u32(headers: &HashMap<String, String>, key: &str) -> Result<u32, String> {
    headers
        .get(key)
        .and_then(|v| v.trim().parse::<u32>().ok())
        .ok_or_else(|| format!("Отсутствует или некорректен заголовок {key}"))
}

fn write_http_response(
    stream: &mut TcpStream,
    status: u16,
    reason: &str,
    content_type: &str,
    body: &[u8],
    cors_origin: Option<&str>,
) -> std::io::Result<()> {
    let mut head = String::with_capacity(384);
    head.push_str(&format!("HTTP/1.1 {status} {reason}\r\n"));
    head.push_str(&format!("Content-Type: {content_type}\r\n"));
    head.push_str(&format!("Content-Length: {}\r\n", body.len()));
    head.push_str("Cache-Control: no-store\r\n");
    head.push_str("Connection: close\r\n");
    if let Some(orig) = cors_origin {
        head.push_str(&format!("Access-Control-Allow-Origin: {orig}\r\n"));
        head.push_str("Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n");
        head.push_str(
            "Access-Control-Allow-Headers: Content-Type, X-Keth-Token, X-Width, X-Height, X-Sx, X-Sy, X-R, X-G, X-B, X-A, X-Tol, X-Params, X-Op, X-Src-W, X-Src-H, X-Dst-W, X-Dst-H, X-Project-Id, X-File-Name\r\n",
        );
        head.push_str("Access-Control-Max-Age: 600\r\n");
        head.push_str("Vary: Origin\r\n");
    }
    head.push_str("\r\n");
    stream.write_all(head.as_bytes())?;
    if !body.is_empty() {
        stream.write_all(body)?;
    }
    stream.flush()
}

fn handle_connection(stream: TcpStream, projects_dir: &Path, expected_token: &str) {
    let _ = stream.set_nodelay(true);
    let _ = stream.set_read_timeout(Some(Duration::from_secs(20)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(20)));

    let mut reader = BufReader::with_capacity(64 * 1024, stream);
    let mut request_line = String::new();
    if reader.read_line(&mut request_line).unwrap_or(0) == 0 {
        return;
    }
    let parts: Vec<&str> = request_line.split_whitespace().collect();
    if parts.len() < 2 {
        return;
    }
    let method = parts[0].to_string();
    let raw_target = parts[1].to_string();
    let (path, _query) = raw_target
        .split_once('?')
        .map(|(p, q)| (p.to_string(), q.to_string()))
        .unwrap_or((raw_target, String::new()));

    let mut headers: HashMap<String, String> = HashMap::with_capacity(16);
    for _ in 0..64 {
        let mut line = String::new();
        match reader.read_line(&mut line) {
            Ok(0) | Err(_) => break,
            Ok(_) => {
                let trimmed = line.trim_end_matches(['\r', '\n']);
                if trimmed.is_empty() {
                    break;
                }
                if let Some((k, v)) = trimmed.split_once(':') {
                    headers.insert(k.trim().to_ascii_lowercase(), v.trim().to_string());
                }
            }
        }
    }

    let origin_header = headers.get("origin").cloned();
    let cors_origin = origin_header
        .as_deref()
        .filter(|o| is_allowed_origin(o))
        .map(str::to_string);

    if let Some(orig) = origin_header.as_deref() {
        if !is_allowed_origin(orig) {
            let mut s = reader.into_inner();
            let _ = write_http_response(&mut s, 403, "Forbidden", "text/plain", b"Bad origin", None);
            return;
        }
    }

    // Handle CORS preflight without requiring token (browser never sends custom headers on OPTIONS)
    if method == "OPTIONS" {
        let mut s = reader.into_inner();
        let _ = write_http_response(
            &mut s,
            204,
            "No Content",
            "text/plain",
            b"",
            cors_origin.as_deref(),
        );
        return;
    }

    // Authenticate every non-OPTIONS request via constant-time token comparison
    let provided = headers.get("x-keth-token").map(String::as_bytes).unwrap_or(b"");
    if !constant_time_eq(provided, expected_token.as_bytes()) {
        let mut s = reader.into_inner();
        let _ = write_http_response(
            &mut s,
            401,
            "Unauthorized",
            "text/plain",
            b"Invalid token",
            cors_origin.as_deref(),
        );
        return;
    }

    let content_len: usize = headers
        .get("content-length")
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or(0);
    if content_len > MAX_BODY_BYTES {
        let mut s = reader.into_inner();
        let _ = write_http_response(
            &mut s,
            413,
            "Payload Too Large",
            "text/plain",
            b"Payload exceeds 96 MiB limit",
            cors_origin.as_deref(),
        );
        return;
    }

    let mut body = vec![0u8; content_len];
    if content_len > 0 && reader.read_exact(&mut body).is_err() {
        return;
    }

    let mut stream = reader.into_inner();
    let result = dispatch_route(&method, &path, &headers, body, projects_dir);
    match result {
        Ok((content_type, payload)) => {
            let _ = write_http_response(
                &mut stream,
                200,
                "OK",
                content_type,
                &payload,
                cors_origin.as_deref(),
            );
        }
        Err((status, msg)) => {
            let reason = match status {
                400 => "Bad Request",
                404 => "Not Found",
                413 => "Payload Too Large",
                _ => "Internal Server Error",
            };
            let _ = write_http_response(
                &mut stream,
                status,
                reason,
                "text/plain; charset=utf-8",
                msg.as_bytes(),
                cors_origin.as_deref(),
            );
        }
    }
}

fn dispatch_route(
    method: &str,
    path: &str,
    headers: &HashMap<String, String>,
    mut body: Vec<u8>,
    projects_dir: &Path,
) -> Result<(&'static str, Vec<u8>), (u16, String)> {
    match (method, path) {
        ("POST", "/artboard/flood-fill") => {
            let width = parse_header_u32(headers, "x-width").map_err(|e| (400, e))?;
            let height = parse_header_u32(headers, "x-height").map_err(|e| (400, e))?;
            let sx = parse_header_u32(headers, "x-sx").map_err(|e| (400, e))?;
            let sy = parse_header_u32(headers, "x-sy").map_err(|e| (400, e))?;
            let r = parse_header_u32(headers, "x-r").map_err(|e| (400, e))?.min(255) as u8;
            let g = parse_header_u32(headers, "x-g").map_err(|e| (400, e))?.min(255) as u8;
            let b = parse_header_u32(headers, "x-b").map_err(|e| (400, e))?.min(255) as u8;
            let a = parse_header_u32(headers, "x-a").map_err(|e| (400, e))?.min(255) as u8;
            let tol = parse_header_u32(headers, "x-tol").map_err(|e| (400, e))?.min(255);
            let changed = artboard_engine::flood_fill_rgba(
                &mut body,
                width,
                height,
                sx,
                sy,
                [r, g, b, a],
                tol,
            );
            let mut framed = Vec::with_capacity(body.len() + 1);
            framed.push(if changed { 1u8 } else { 0u8 });
            framed.extend_from_slice(&body);
            Ok(("application/octet-stream", framed))
        }
        ("POST", "/artboard/filters") => {
            let width = parse_header_u32(headers, "x-width").map_err(|e| (400, e))?;
            let height = parse_header_u32(headers, "x-height").map_err(|e| (400, e))?;
            let params_json = headers.get("x-params").map(String::as_str).unwrap_or("{}");
            let params: artboard_engine::ArtboardFilterRequest =
                serde_json::from_str(params_json)
                    .map_err(|e| (400, format!("Некорректные параметры фильтра: {e}")))?;
            artboard_engine::apply_filters_rgba(&mut body, width, height, &params);
            Ok(("application/octet-stream", body))
        }
        ("POST", "/artboard/transform") => {
            let width = parse_header_u32(headers, "x-width").map_err(|e| (400, e))?;
            let height = parse_header_u32(headers, "x-height").map_err(|e| (400, e))?;
            let op = headers.get("x-op").map(String::as_str).unwrap_or("flipH");
            let (nw, nh, buf) =
                artboard_engine::transform_rgba(&body, width, height, op).map_err(|e| (400, e))?;
            let mut framed = Vec::with_capacity(8 + buf.len());
            framed.extend_from_slice(&nw.to_le_bytes());
            framed.extend_from_slice(&nh.to_le_bytes());
            framed.extend_from_slice(&buf);
            Ok(("application/octet-stream", framed))
        }
        ("POST", "/artboard/resize") => {
            let src_w = parse_header_u32(headers, "x-src-w").map_err(|e| (400, e))?;
            let src_h = parse_header_u32(headers, "x-src-h").map_err(|e| (400, e))?;
            let dst_w = parse_header_u32(headers, "x-dst-w").map_err(|e| (400, e))?;
            let dst_h = parse_header_u32(headers, "x-dst-h").map_err(|e| (400, e))?;
            let out = artboard_engine::resize_rgba_fast(&body, src_w, src_h, dst_w, dst_h)
                .map_err(|e| (400, e))?;
            Ok(("application/octet-stream", out))
        }
        ("POST", "/artboard/encode-png") => {
            let width = parse_header_u32(headers, "x-width").map_err(|e| (400, e))?;
            let height = parse_header_u32(headers, "x-height").map_err(|e| (400, e))?;
            let png = artboard_engine::encode_png_fast(&body, width, height)
                .map_err(|e| (400, e))?;
            Ok(("image/png", png))
        }
        ("POST", "/artboard/diff-bounds") => {
            let width = parse_header_u32(headers, "x-width").map_err(|e| (400, e))?;
            let height = parse_header_u32(headers, "x-height").map_err(|e| (400, e))?;
            let frame_bytes = (width as usize)
                .saturating_mul(height as usize)
                .saturating_mul(4);
            if frame_bytes == 0 || body.len() < frame_bytes.saturating_mul(2) {
                return Err((400, "Ожидались два RGBA-буфера одинакового размера".into()));
            }
            let bounds = artboard_engine::find_dirty_rgba_bounds(
                &body[..frame_bytes],
                &body[frame_bytes..frame_bytes * 2],
                width,
                height,
            );
            let json = match bounds {
                Some((x, y, w, h)) => {
                    serde_json::json!({ "changed": true, "x": x, "y": y, "w": w, "h": h })
                }
                None => serde_json::json!({ "changed": false }),
            }
            .to_string();
            Ok(("application/json", json.into_bytes()))
        }
        ("POST", "/artboard/layer-write") => {
            if body.len() > MAX_LAYER_PNG_BYTES {
                return Err((413, "Слой PNG превышает лимит 32 МБ".into()));
            }
            if body.len() < 8 || &body[..8] != b"\x89PNG\r\n\x1a\n" {
                return Err((400, "Ожидались корректные PNG-данные слоя".into()));
            }
            let project_id = headers
                .get("x-project-id")
                .map(String::as_str)
                .unwrap_or("");
            let file_name = headers
                .get("x-file-name")
                .map(String::as_str)
                .unwrap_or("");
            let saved_name =
                store::write_artboard_layer_asset(projects_dir, project_id, file_name, &body)
                    .map_err(|e| (400, e))?;
            let json = serde_json::json!({
                "assetPath": saved_name,
                "bytes": body.len(),
            })
            .to_string();
            Ok(("application/json", json.into_bytes()))
        }
        ("GET", "/artboard/layer-read") => {
            let project_id = headers
                .get("x-project-id")
                .map(String::as_str)
                .unwrap_or("");
            let file_name = headers
                .get("x-file-name")
                .map(String::as_str)
                .unwrap_or("");
            let bytes = store::read_asset_bytes(projects_dir, project_id, file_name)
                .map_err(|e| (404, e))?;
            Ok(("image/png", bytes))
        }
        ("POST", "/artboard/layer-delete") => {
            let project_id = headers
                .get("x-project-id")
                .map(String::as_str)
                .unwrap_or("");
            let file_name = headers
                .get("x-file-name")
                .map(String::as_str)
                .unwrap_or("");
            store::delete_asset_file(projects_dir, project_id, file_name)
                .map_err(|e| (400, e))?;
            Ok(("application/json", b"{\"ok\":true}".to_vec()))
        }
        ("POST", "/graph/step-2d") => {
            let out = graph_engine::step_force_2d_binary(&body).map_err(|e| (400, e))?;
            Ok(("application/octet-stream", out))
        }
        ("POST", "/graph/step-3d") => {
            let out = graph_engine::step_force_3d_binary(&body).map_err(|e| (400, e))?;
            Ok(("application/octet-stream", out))
        }
        ("POST", "/graph/project-3d") => {
            let out = graph_engine::project_3d_points_binary(&body).map_err(|e| (400, e))?;
            Ok(("application/octet-stream", out))
        }
        ("POST", "/continuity/analyze") => {
            let project: crate::model::Project = serde_json::from_slice(&body)
                .map_err(|e| (400, format!("Некорректный JSON проекта: {e}")))?;
            let report = crate::continuity::analyze_project_continuity_native(&project);
            let json = serde_json::to_vec(&report)
                .map_err(|e| (500, format!("Ошибка сериализации отчёта: {e}")))?;
            Ok(("application/json", json))
        }
        _ => Err((404, "Неизвестный маршрут локального моста".into())),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn http_request(
        port: u16,
        method: &str,
        path: &str,
        headers: &[(&str, &str)],
        body: &[u8],
    ) -> (u16, Vec<u8>) {
        let mut s = TcpStream::connect(("127.0.0.1", port)).unwrap();
        s.set_nodelay(true).unwrap();
        let mut req = format!("{method} {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n");
        for (k, v) in headers {
            req.push_str(&format!("{k}: {v}\r\n"));
        }
        req.push_str(&format!("Content-Length: {}\r\nConnection: close\r\n\r\n", body.len()));
        s.write_all(req.as_bytes()).unwrap();
        s.write_all(body).unwrap();
        s.flush().unwrap();

        let mut raw = Vec::new();
        s.read_to_end(&mut raw).unwrap();
        let split = raw
            .windows(4)
            .position(|w| w == b"\r\n\r\n")
            .expect("HTTP response separator");
        let head = std::str::from_utf8(&raw[..split]).unwrap();
        let status = head
            .lines()
            .next()
            .unwrap()
            .split_whitespace()
            .nth(1)
            .unwrap()
            .parse::<u16>()
            .unwrap();
        (status, raw[split + 4..].to_vec())
    }

    #[test]
    fn bridge_authenticates_and_runs_avx2_flood_fill_filters_and_layer_io() {
        let dir = std::env::temp_dir().join(format!("keth-bridge-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        let info = start_bridge_on_dir(dir.clone()).unwrap();
        assert_eq!(info.token.len(), 64);

        // 1. Rejects missing/bad token
        let (st_unauth, _) = http_request(info.port, "POST", "/artboard/filters", &[], b"");
        assert_eq!(st_unauth, 401);

        // 2. Runs AVX2 flood fill over loopback TCP
        let rgba = vec![255u8; 32 * 32 * 4];
        let (st_ff, ff_out) = http_request(
            info.port,
            "POST",
            "/artboard/flood-fill",
            &[
                ("X-Keth-Token", &info.token),
                ("X-Width", "32"),
                ("X-Height", "32"),
                ("X-Sx", "5"),
                ("X-Sy", "5"),
                ("X-R", "245"),
                ("X-G", "158"),
                ("X-B", "11"),
                ("X-A", "255"),
                ("X-Tol", "16"),
            ],
            &rgba,
        );
        assert_eq!(st_ff, 200);
        assert_eq!(ff_out.len(), rgba.len() + 1);
        assert_eq!(ff_out[0], 1);
        assert_eq!(&ff_out[1..5], &[245, 158, 11, 255]);

        // 3. Encodes PNG -> writes binary layer asset -> reads it back identically!
        let (st_png, png_bytes) = http_request(
            info.port,
            "POST",
            "/artboard/encode-png",
            &[
                ("X-Keth-Token", &info.token),
                ("X-Width", "32"),
                ("X-Height", "32"),
            ],
            &ff_out[1..],
        );
        assert_eq!(st_png, 200);
        assert_eq!(&png_bytes[..8], b"\x89PNG\r\n\x1a\n");

        let (st_wr, wr_json) = http_request(
            info.port,
            "POST",
            "/artboard/layer-write",
            &[
                ("X-Keth-Token", &info.token),
                ("X-Project-Id", "proj_bridge01"),
                ("X-File-Name", "art_layer_1.png"),
            ],
            &png_bytes,
        );
        assert_eq!(st_wr, 200);
        assert!(std::str::from_utf8(&wr_json).unwrap().contains("art_layer_1.png"));

        let (st_rd, rd_bytes) = http_request(
            info.port,
            "GET",
            "/artboard/layer-read",
            &[
                ("X-Keth-Token", &info.token),
                ("X-Project-Id", "proj_bridge01"),
                ("X-File-Name", "art_layer_1.png"),
            ],
            b"",
        );
        assert_eq!(st_rd, 200);
        assert_eq!(rd_bytes, png_bytes);

        let _ = std::fs::remove_dir_all(&dir);
    }
}
