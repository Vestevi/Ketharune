//! Native Rust Writing Academy compressed locale store & search engine.
//!
//! Eliminates the 31.15 MB monolithic `academy-data` JS bundle from WebView RAM:
//! stores all 25 translated locale bundles once as gzip assets (`academy-locales/{lang}.json.gz`,
//! ~7.8 MB total), decompresses ONLY the single active language natively in Rust (`flate2`)
//! on demand, caches it in Rust memory, and serves instant AVX2-accelerated search.

use std::collections::HashMap;
use std::io::Read;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, OnceLock};

use flate2::read::GzDecoder;
use serde::Serialize;
use tauri::AppHandle;

use crate::asm_kernels;

static LOCALE_CACHE: OnceLock<Mutex<HashMap<String, Arc<String>>>> = OnceLock::new();

fn cache() -> &'static Mutex<HashMap<String, Arc<String>>> {
    LOCALE_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn is_valid_lang_code(lang: &str) -> bool {
    lang.len() == 2 && lang.bytes().all(|b| b.is_ascii_lowercase())
}

pub fn decompress_gzip_utf8(gz_bytes: &[u8]) -> Result<String, String> {
    let mut decoder = GzDecoder::new(gz_bytes);
    let mut out = String::new();
    decoder
        .read_to_string(&mut out)
        .map_err(|e| format!("Ошибка распаковки локализации Академии: {e}"))?;
    Ok(out)
}

/// Loads & caches a single Writing Academy locale JSON bundle natively in Rust.
/// In release builds reads `academy-locales/{lang}.json.gz` from Tauri's embedded asset resolver
/// and decompresses via `flate2`. In `tauri dev` falls back to `src/data/academy/locales/{lang}.json`.
pub fn load_academy_locale_json(app: &AppHandle, lang: &str) -> Result<String, String> {
    let clean = lang.trim().to_ascii_lowercase();
    if clean == "ru" {
        return Ok(String::new());
    }
    if !is_valid_lang_code(&clean) {
        return Err(format!("Некорректный код языка: {lang}"));
    }

    // Fast path: already decompressed & cached in Rust memory
    {
        let map = cache().lock().unwrap_or_else(|e| e.into_inner());
        if let Some(hit) = map.get(&clean) {
            return Ok(hit.as_ref().clone());
        }
    }

    // 1. Tauri embedded production asset (`dist/academy-locales/{lang}.json.gz`)
    let gz_rel = format!("academy-locales/{clean}.json.gz");
    let json_text = if let Some(asset) = app.asset_resolver().get(gz_rel) {
        decompress_gzip_utf8(asset.bytes())?
    } else {
        // 2. Development fallback (`src/data/academy/locales/{lang}.json`)
        let dev_candidates: [PathBuf; 2] = [
            PathBuf::from(format!("../src/data/academy/locales/{clean}.json")),
            PathBuf::from(format!("src/data/academy/locales/{clean}.json")),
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
        loaded.ok_or_else(|| format!("Локализация Академии для '{clean}' не найдена"))?
    };

    {
        let mut map = cache().lock().unwrap_or_else(|e| e.into_inner());
        map.insert(clean, Arc::new(json_text.clone()));
    }
    Ok(json_text)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AcademySearchHit {
    pub kind: String, // "lesson" | "glossary"
    pub id: String,
    pub module_id: String,
    pub title: String,
    pub snippet: String,
}

/// Fast native search across cached localized Writing Academy lessons & glossary.
pub fn search_academy_locale_json(json_text: &str, query: &str, limit: usize) -> Vec<AcademySearchHit> {
    let q = query.trim().to_lowercase();
    if q.is_empty() || json_text.is_empty() {
        return Vec::new();
    }
    let Ok(val) = serde_json::from_str::<serde_json::Value>(json_text) else {
        return Vec::new();
    };
    let is_ascii = q.is_ascii();
    let qb = q.as_bytes();
    let contains_q = |hay: &str| -> bool {
        if is_ascii {
            asm_kernels::asm_find_subslice_ascii_ci(hay.as_bytes(), qb).is_some()
        } else {
            hay.to_lowercase().contains(&q)
        }
    };

    let mut out = Vec::new();
    let max_hits = limit.clamp(1, 100);

    if let Some(mods) = val.get("modules").and_then(|v| v.as_object()) {
        for (mod_id, mobj) in mods {
            if let Some(lessons) = mobj.get("lessons").and_then(|v| v.as_object()) {
                for (lesson_id, lobj) in lessons {
                    let title = lobj.get("title").and_then(|v| v.as_str()).unwrap_or("");
                    let summary = lobj.get("summary").and_then(|v| v.as_str()).unwrap_or("");
                    if contains_q(title) || contains_q(summary) {
                        out.push(AcademySearchHit {
                            kind: "lesson".into(),
                            id: lesson_id.clone(),
                            module_id: mod_id.clone(),
                            title: title.to_string(),
                            snippet: summary.chars().take(120).collect(),
                        });
                        if out.len() >= max_hits {
                            return out;
                        }
                    }
                }
            }
        }
    }

    if let Some(gloss) = val.get("glossary").and_then(|v| v.as_object()) {
        for (term_id, tobj) in gloss {
            let term = tobj.get("term").and_then(|v| v.as_str()).unwrap_or("");
            let def = tobj.get("definition").and_then(|v| v.as_str()).unwrap_or("");
            if contains_q(term) || contains_q(def) {
                out.push(AcademySearchHit {
                    kind: "glossary".into(),
                    id: term_id.clone(),
                    module_id: String::new(),
                    title: term.to_string(),
                    snippet: def.chars().take(120).collect(),
                });
                if out.len() >= max_hits {
                    return out;
                }
            }
        }
    }

    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::write::GzEncoder;
    use flate2::Compression;
    use std::io::Write;

    #[test]
    fn gzip_roundtrip_and_search_work_cleanly() {
        assert!(is_valid_lang_code("en"));
        assert!(!is_valid_lang_code("../etc"));
        assert!(!is_valid_lang_code("EN"));

        let sample = r#"{
          "modules": {
            "m1": {
              "lessons": {
                "l1": { "title": "Three-Act Structure", "summary": "Setup, confrontation, and resolution." }
              }
            }
          },
          "glossary": {
            "g1": { "term": "Subtext", "definition": "Hidden meaning beneath dialogue." }
          }
        }"#;

        let mut enc = GzEncoder::new(Vec::new(), Compression::best());
        enc.write_all(sample.as_bytes()).unwrap();
        let gz = enc.finish().unwrap();
        let restored = decompress_gzip_utf8(&gz).unwrap();
        assert_eq!(restored, sample);

        let hits = search_academy_locale_json(&restored, "subtext", 10);
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].kind, "glossary");
        assert_eq!(hits[0].id, "g1");

        let lhits = search_academy_locale_json(&restored, "three-act", 10);
        assert_eq!(lhits.len(), 1);
        assert_eq!(lhits[0].kind, "lesson");
    }
}
