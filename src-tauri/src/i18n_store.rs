//! Native Rust compressed UI localization store (`flate2` gzip).
//!
//! Eliminates ~12.2 MB of uncompressed JS locale dictionaries (`src/i18n.ts` + 21 extended JSON
//! chunks) from WebView RAM and initial JS parsing: stores all 25 non-Russian UI locales once
//! as level-9 gzip assets (`ui-locales/{lang}.json.gz`, ~1.9 MB total), decompresses ONLY the
//! active language natively in Rust on demand, and caches it in Rust memory.

use std::collections::HashMap;
use std::io::Read;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, OnceLock};

use flate2::read::GzDecoder;
use tauri::AppHandle;

static UI_LOCALE_CACHE: OnceLock<Mutex<HashMap<String, Arc<String>>>> = OnceLock::new();

fn cache() -> &'static Mutex<HashMap<String, Arc<String>>> {
    UI_LOCALE_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn is_valid_lang_code(lang: &str) -> bool {
    lang.len() == 2 && lang.bytes().all(|b| b.is_ascii_lowercase())
}

pub fn decompress_gzip_utf8(gz_bytes: &[u8]) -> Result<String, String> {
    let mut decoder = GzDecoder::new(gz_bytes);
    let mut out = String::new();
    decoder
        .read_to_string(&mut out)
        .map_err(|e| format!("Ошибка распаковки локализации интерфейса: {e}"))?;
    Ok(out)
}

/// Loads & caches a single UI locale JSON bundle (`{ main, backend, templateCards?, templates? }`)
/// natively in Rust. In release builds reads `ui-locales/{lang}.json.gz` from Tauri's embedded
/// asset resolver and decompresses via `flate2`. In `tauri dev` falls back to `src/locales/ui/{lang}.json`.
pub fn load_ui_locale_json(app: &AppHandle, lang: &str) -> Result<String, String> {
    let clean = lang.trim().to_ascii_lowercase();
    if clean == "ru" {
        return Ok(String::new());
    }
    if !is_valid_lang_code(&clean) {
        return Err(format!("Некорректный код языка: {lang}"));
    }

    {
        let map = cache().lock().unwrap_or_else(|e| e.into_inner());
        if let Some(hit) = map.get(&clean) {
            return Ok(hit.as_ref().clone());
        }
    }

    // 1. Production embedded gzip asset (`dist/ui-locales/{lang}.json.gz`)
    let gz_rel = format!("ui-locales/{clean}.json.gz");
    let json_text = if let Some(asset) = app.asset_resolver().get(gz_rel) {
        decompress_gzip_utf8(asset.bytes())?
    } else {
        // 2. Development fallback (`src/locales/ui/{lang}.json`)
        let dev_candidates: [PathBuf; 2] = [
            PathBuf::from(format!("../src/locales/ui/{clean}.json")),
            PathBuf::from(format!("src/locales/ui/{clean}.json")),
        ];
        let mut loaded = None;
        for cand in &dev_candidates {
            if cand.is_file() {
                loaded = Some(
                    std::fs::read_to_string(cand)
                        .map_err(|e| format!("Не удалось прочитать {}: {e}", cand.display()))?,
                );
                break;
            }
        }
        loaded.ok_or_else(|| format!("UI-локализация для '{clean}' не найдена"))?
    };

    {
        let mut map = cache().lock().unwrap_or_else(|e| e.into_inner());
        map.insert(clean, Arc::new(json_text.clone()));
    }
    Ok(json_text)
}

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::write::GzEncoder;
    use flate2::Compression;
    use std::io::Write;

    #[test]
    fn ui_locale_gzip_roundtrip_and_validation() {
        assert!(is_valid_lang_code("en"));
        assert!(is_valid_lang_code("ja"));
        assert!(!is_valid_lang_code("../en"));
        assert!(!is_valid_lang_code("EN"));

        let sample = r#"{"main":{"Новый проект":"New project"},"backend":{"Двойной пробел":"Double space"}}"#;
        let mut enc = GzEncoder::new(Vec::new(), Compression::best());
        enc.write_all(sample.as_bytes()).unwrap();
        let gz = enc.finish().unwrap();
        let restored = decompress_gzip_utf8(&gz).unwrap();
        assert_eq!(restored, sample);
    }
}
