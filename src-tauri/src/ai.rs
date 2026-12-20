// Подключение к нейросети (OpenAI-совместимые API: OpenAI, OpenRouter, Ollama, LM Studio и др.)
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;
use std::time::{Duration, Instant};

fn shared_client() -> Result<&'static reqwest::Client, String> {
    static CLIENT: OnceLock<Result<reqwest::Client, String>> = OnceLock::new();
    CLIENT
        .get_or_init(|| {
            reqwest::Client::builder()
                .connect_timeout(Duration::from_secs(15))
                .timeout(Duration::from_secs(180))
                .pool_idle_timeout(Duration::from_secs(60))
                .build()
                .map_err(|e| e.to_string())
        })
        .as_ref()
        .map_err(|e| e.clone())
}

fn local_probe_client() -> Option<&'static reqwest::Client> {
    static PROBE: OnceLock<Option<reqwest::Client>> = OnceLock::new();
    PROBE
        .get_or_init(|| {
            reqwest::Client::builder()
                .connect_timeout(Duration::from_secs(2))
                .timeout(Duration::from_secs(2))
                .build()
                .ok()
        })
        .as_ref()
}

fn connection_test_client() -> Result<&'static reqwest::Client, String> {
    static TEST_CLIENT: OnceLock<Result<reqwest::Client, String>> = OnceLock::new();
    TEST_CLIENT
        .get_or_init(|| {
            reqwest::Client::builder()
                .connect_timeout(Duration::from_secs(4))
                .timeout(Duration::from_secs(8))
                .build()
                .map_err(|e| e.to_string())
        })
        .as_ref()
        .map_err(|e| e.clone())
}

fn long_client() -> Result<&'static reqwest::Client, String> {
    static LONG: OnceLock<Result<reqwest::Client, String>> = OnceLock::new();
    LONG.get_or_init(|| {
        reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(20))
            .timeout(Duration::from_secs(3600))
            .build()
            .map_err(|e| e.to_string())
    })
    .as_ref()
    .map_err(|e| e.clone())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiConfig {
    pub base_url: String,
    pub api_key: String,
    pub model: String,
    #[serde(default = "default_temperature")]
    pub temperature: f32,
    #[serde(default = "default_max_tokens")]
    pub max_tokens: u32,
    #[serde(default)]
    pub system: String,
}

fn default_temperature() -> f32 {
    0.8
}
fn default_max_tokens() -> u32 {
    1024
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiMessage {
    pub role: String,
    pub content: String,
}

#[derive(Serialize)]
struct ChatRequest<'a> {
    model: &'a str,
    messages: Vec<ChatPayloadMessage<'a>>,
    temperature: f32,
    max_tokens: u32,
    stream: bool,
}

#[derive(Serialize)]
struct ChatPayloadMessage<'a> {
    role: &'a str,
    content: &'a str,
}

#[derive(Deserialize)]
struct ChatResponse {
    choices: Option<Vec<ChatChoice>>,
}

#[derive(Deserialize)]
struct ChatChoice {
    message: Option<ChatResponseMessage>,
}

#[derive(Deserialize)]
struct ChatResponseMessage {
    content: Option<String>,
    #[serde(default)]
    reasoning_content: Option<String>,
    #[serde(default)]
    reasoning: Option<String>,
}

pub fn is_ollama_url(url: &str) -> bool {
    let lower = url.to_ascii_lowercase();
    lower.contains("11434") || lower.contains("ollama")
}

fn ollama_origin(url: &str) -> String {
    let trimmed = url.trim().trim_end_matches('/');
    if let Some(scheme_pos) = trimmed.find("://") {
        let after_scheme = &trimmed[scheme_pos + 3..];
        let end = after_scheme.find('/').unwrap_or(after_scheme.len());
        return trimmed[..scheme_pos + 3 + end].to_string();
    }
    "http://127.0.0.1:11434".to_string()
}

fn resolve_ollama_model(requested: &str, installed: &[String]) -> Option<String> {
    let req = requested.trim();
    if req.is_empty() || installed.is_empty() {
        return None;
    }
    if let Some(m) = installed.iter().find(|m| m.eq_ignore_ascii_case(req)) {
        return Some(m.clone());
    }
    let with_latest = format!("{req}:latest");
    if let Some(m) = installed
        .iter()
        .find(|m| m.eq_ignore_ascii_case(&with_latest))
    {
        return Some(m.clone());
    }
    let prefix = format!("{}:", req.to_ascii_lowercase());
    if let Some(m) = installed
        .iter()
        .find(|m| m.to_ascii_lowercase().starts_with(&prefix))
    {
        return Some(m.clone());
    }
    None
}

async fn send_openai_chat(
    client: &reqwest::Client,
    endpoint: &str,
    api_key: &str,
    model: &str,
    payload_messages: &[ChatPayloadMessage<'_>],
    temperature: f32,
    max_tokens: u32,
) -> Result<(reqwest::StatusCode, String), String> {
    let body = ChatRequest {
        model,
        messages: payload_messages
            .iter()
            .map(|m| ChatPayloadMessage {
                role: m.role,
                content: m.content,
            })
            .collect(),
        temperature,
        max_tokens,
        stream: false,
    };

    let mut req = client
        .post(endpoint)
        .header("Content-Type", "application/json")
        .json(&body);

    if !api_key.is_empty() {
        req = req.header("Authorization", format!("Bearer {api_key}"));
    }

    let resp = req.send().await.map_err(|e| format!("Ошибка сети: {e}"))?;
    let status = resp.status();
    let text = resp.text().await.map_err(|e| e.to_string())?;
    Ok((status, text))
}

async fn try_ollama_native_chat(
    client: &reqwest::Client,
    origin: &str,
    model: &str,
    payload_messages: &[ChatPayloadMessage<'_>],
    temperature: f32,
    max_tokens: u32,
) -> Option<Result<String, String>> {
    #[derive(Serialize)]
    struct NativeOptions {
        temperature: f32,
        num_predict: u32,
    }
    #[derive(Serialize)]
    struct NativeRequest<'a> {
        model: &'a str,
        messages: Vec<ChatPayloadMessage<'a>>,
        stream: bool,
        options: NativeOptions,
    }
    #[derive(Deserialize)]
    struct NativeResponse {
        message: Option<ChatResponseMessage>,
    }

    let endpoint = format!("{origin}/api/chat");
    let body = NativeRequest {
        model,
        messages: payload_messages
            .iter()
            .map(|m| ChatPayloadMessage {
                role: m.role,
                content: m.content,
            })
            .collect(),
        stream: false,
        options: NativeOptions {
            temperature,
            num_predict: max_tokens,
        },
    };
    let resp = client
        .post(endpoint)
        .header("Content-Type", "application/json")
        .json(&body)
        .send()
        .await
        .ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let text = resp.text().await.ok()?;
    let parsed: NativeResponse = serde_json::from_str(&text).ok()?;
    Some(Ok(parsed.message.and_then(|m| m.content).unwrap_or_default()))
}

pub fn normalize_base(url: &str) -> String {
    let mut u = url.trim().trim_end_matches('/').to_string();
    // Ollama OpenAI-compatible endpoint requires /v1 prefix
    if !u.contains("/v1") && (u.contains("11434") || u.contains("ollama")) {
        u = format!("{u}/v1");
    }
    if u.ends_with("/chat/completions") {
        u
    } else {
        format!("{u}/chat/completions")
    }
}

pub async fn chat(config: &AiConfig, messages: &[AiMessage]) -> Result<String, String> {
    if config.base_url.trim().is_empty() {
        return Err("Не задан URL API (Base URL)".into());
    }
    if config.model.trim().is_empty() {
        return Err("Не задана модель".into());
    }

    let mut payload_messages: Vec<ChatPayloadMessage<'_>> =
        Vec::with_capacity(messages.len() + usize::from(!config.system.trim().is_empty()));
    if !config.system.trim().is_empty() {
        payload_messages.push(ChatPayloadMessage {
            role: "system",
            content: &config.system,
        });
    }
    for m in messages {
        payload_messages.push(ChatPayloadMessage {
            role: &m.role,
            content: &m.content,
        });
    }

    let temperature = if config.temperature.is_finite() {
        config.temperature.clamp(0.0, 2.0)
    } else {
        default_temperature()
    };
    let max_tokens = config.max_tokens.clamp(16, 32768);
    let client = shared_client()?;
    let endpoint = normalize_base(&config.base_url);
    let api_key = config.api_key.trim();
    let req_model = config.model.trim();

    let (mut status, mut text) = send_openai_chat(
        client,
        &endpoint,
        api_key,
        req_model,
        &payload_messages,
        temperature,
        max_tokens,
    )
    .await?;

    if status == reqwest::StatusCode::NOT_FOUND && is_ollama_url(&config.base_url) {
        let origin = ollama_origin(&config.base_url);
        let tags_url = format!("{origin}/api/tags");
        let installed = match client.get(&tags_url).send().await {
            Ok(r) if r.status().is_success() => parse_ollama_models(&r.text().await.unwrap_or_default()),
            _ => local_status().await.models,
        };
        let resolved_model = resolve_ollama_model(req_model, &installed);
        let target_model = resolved_model.as_deref().unwrap_or(req_model);

        if target_model != req_model {
            let retry = send_openai_chat(
                client,
                &endpoint,
                api_key,
                target_model,
                &payload_messages,
                temperature,
                max_tokens,
            )
            .await?;
            status = retry.0;
            text = retry.1;
        }

        if status == reqwest::StatusCode::NOT_FOUND {
            if let Some(native_res) = try_ollama_native_chat(
                client,
                &origin,
                target_model,
                &payload_messages,
                temperature,
                max_tokens,
            )
            .await
            {
                return native_res;
            }
            if !installed.is_empty() && resolved_model.is_none() {
                return Err(format!(
                    "Модель '{}' не найдена в Ollama. Установленные модели: {}",
                    req_model,
                    installed.join(", ")
                ));
            }
        }
    }

    if !status.is_success() {
        return Err(format!("API {status}: {text}"));
    }

    let parsed: ChatResponse =
        serde_json::from_str(&text).map_err(|e| format!("Некорректный ответ API: {e}"))?;
    let content = parsed
        .choices
        .and_then(|c| c.into_iter().next())
        .and_then(|c| c.message)
        .map(|m| {
            m.content
                .filter(|s| !s.trim().is_empty())
                .or_else(|| m.reasoning_content.filter(|s| !s.trim().is_empty()))
                .or_else(|| m.reasoning.filter(|s| !s.trim().is_empty()))
                .unwrap_or_default()
        })
        .unwrap_or_default();

    Ok(content)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalStatus {
    pub running: bool,
    pub models: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiConnectionCheck {
    pub ok: bool,
    pub status: String,
    pub provider: String,
    pub model: String,
    pub latency_ms: u64,
    pub models: Vec<String>,
    pub detail: String,
}

fn is_local_endpoint(url: &str) -> bool {
    let u = url.to_ascii_lowercase();
    u.contains("localhost")
        || u.contains("127.0.0.1")
        || u.contains("0.0.0.0")
        || u.contains("[::1]")
        || is_ollama_url(&u)
}

pub fn models_endpoint_from_base(url: &str) -> String {
    let mut u = url.trim().trim_end_matches('/').to_string();
    if let Some(stripped) = u.strip_suffix("/chat/completions") {
        u = stripped.to_string();
    }
    if u.ends_with("/models") {
        u
    } else if u.ends_with("/v1") {
        format!("{u}/models")
    } else {
        format!("{u}/v1/models")
    }
}

fn parse_openai_models(text: &str) -> Vec<String> {
    #[derive(Deserialize)]
    struct ModelsResp {
        data: Option<Vec<ModelItem>>,
    }
    #[derive(Deserialize)]
    struct ModelItem {
        id: Option<String>,
    }
    serde_json::from_str::<ModelsResp>(text)
        .ok()
        .and_then(|r| r.data)
        .unwrap_or_default()
        .into_iter()
        .filter_map(|m| m.id)
        .take(100)
        .collect()
}

pub async fn test_connection(config: &AiConfig) -> AiConnectionCheck {
    let base = config.base_url.trim();
    let model = config.model.trim();
    let api_key = config.api_key.trim();

    if base.is_empty() {
        return AiConnectionCheck {
            ok: false,
            status: "not_configured".into(),
            provider: "cloud".into(),
            model: model.to_string(),
            latency_ms: 0,
            models: vec![],
            detail: "Не указан Base URL.".into(),
        };
    }

    let provider = if is_ollama_url(base) {
        "ollama".to_string()
    } else if is_local_endpoint(base) {
        "local".to_string()
    } else {
        "cloud".to_string()
    };

    if provider == "cloud" && api_key.is_empty() {
        return AiConnectionCheck {
            ok: false,
            status: "not_configured".into(),
            provider,
            model: model.to_string(),
            latency_ms: 0,
            models: vec![],
            detail: "Не указан API-ключ для облачного провайдера.".into(),
        };
    }

    let client = match connection_test_client() {
        Ok(c) => c,
        Err(e) => {
            return AiConnectionCheck {
                ok: false,
                status: "error".into(),
                provider,
                model: model.to_string(),
                latency_ms: 0,
                models: vec![],
                detail: e,
            };
        }
    };

    let started = Instant::now();

    if provider == "ollama" {
        let origin = ollama_origin(base);
        let mut resp_opt = client.get(format!("{origin}/api/tags")).send().await.ok();
        if resp_opt.is_none() && origin == "http://127.0.0.1:11434" {
            resp_opt = client
                .get("http://localhost:11434/api/tags")
                .send()
                .await
                .ok();
        }
        let resp = match resp_opt {
            Some(r) => r,
            None => {
                return AiConnectionCheck {
                    ok: false,
                    status: "unreachable".into(),
                    provider,
                    model: model.to_string(),
                    latency_ms: started.elapsed().as_millis() as u64,
                    models: vec![],
                    detail: "Ollama не запущена или недоступна на указанном адресе.".into(),
                };
            }
        };
        let latency_ms = started.elapsed().as_millis() as u64;
        if !resp.status().is_success() {
            return AiConnectionCheck {
                ok: false,
                status: "error".into(),
                provider,
                model: model.to_string(),
                latency_ms,
                models: vec![],
                detail: format!("HTTP {}", resp.status()),
            };
        }
        let text = resp.text().await.unwrap_or_default();
        let models = parse_ollama_models(&text);
        if models.is_empty() {
            return AiConnectionCheck {
                ok: false,
                status: "ollama_no_models".into(),
                provider,
                model: model.to_string(),
                latency_ms,
                models,
                detail: "Ollama запущена, но модели ещё не установлены.".into(),
            };
        }
        if let Some(resolved) = resolve_ollama_model(model, &models) {
            return AiConnectionCheck {
                ok: true,
                status: "connected".into(),
                provider,
                model: resolved,
                latency_ms,
                models,
                detail: "Ollama подключена и готова к работе.".into(),
            };
        }
        return AiConnectionCheck {
            ok: false,
            status: "model_missing".into(),
            provider,
            model: model.to_string(),
            latency_ms,
            models,
            detail: format!("Модель «{model}» не найдена в Ollama. Выберите установленную модель."),
        };
    }

    // OpenAI-compatible remote or local server (LM Studio, OpenAI, OpenRouter, Groq, etc.)
    let models_url = models_endpoint_from_base(base);
    let mut req = client.get(&models_url);
    if !api_key.is_empty() {
        req = req.header("Authorization", format!("Bearer {api_key}"));
    }
    match req.send().await {
        Ok(resp) => {
            let latency_ms = started.elapsed().as_millis() as u64;
            let status_code = resp.status();
            let text = resp.text().await.unwrap_or_default();
            if status_code.is_success() {
                let models = parse_openai_models(&text);
                return AiConnectionCheck {
                    ok: true,
                    status: "connected".into(),
                    provider,
                    model: model.to_string(),
                    latency_ms,
                    models,
                    detail: "Сервер отвечает и готов к работе.".into(),
                };
            }
            if status_code == reqwest::StatusCode::UNAUTHORIZED
                || status_code == reqwest::StatusCode::FORBIDDEN
            {
                return AiConnectionCheck {
                    ok: false,
                    status: "auth_error".into(),
                    provider,
                    model: model.to_string(),
                    latency_ms,
                    models: vec![],
                    detail: "Ошибка авторизации (401/403). Проверьте API-ключ.".into(),
                };
            }
            if status_code == reqwest::StatusCode::NOT_FOUND
                || status_code == reqwest::StatusCode::METHOD_NOT_ALLOWED
            {
                // Some custom OpenAI-compatible gateways only serve /chat/completions and omit /models.
                return AiConnectionCheck {
                    ok: !model.is_empty(),
                    status: if model.is_empty() { "not_configured" } else { "connected" }.into(),
                    provider,
                    model: model.to_string(),
                    latency_ms,
                    models: vec![],
                    detail: if model.is_empty() {
                        "Не указано имя модели.".into()
                    } else {
                        "Сервер доступен (список моделей скрыт провайдером).".into()
                    },
                };
            }
            AiConnectionCheck {
                ok: false,
                status: "error".into(),
                provider,
                model: model.to_string(),
                latency_ms,
                models: vec![],
                detail: format!("HTTP {status_code}: {}", text.chars().take(180).collect::<String>()),
            }
        }
        Err(_) => AiConnectionCheck {
            ok: false,
            status: "unreachable".into(),
            provider,
            model: model.to_string(),
            latency_ms: started.elapsed().as_millis() as u64,
            models: vec![],
            detail: "Сервер нейросети недоступен. Проверьте Base URL и интернет/запуск локального сервера.".into(),
        },
    }
}

pub async fn local_status() -> LocalStatus {
    let Some(client) = local_probe_client() else {
        return LocalStatus {
            running: false,
            models: vec![],
        };
    };
    for url in [
        "http://127.0.0.1:11434/api/tags",
        "http://localhost:11434/api/tags",
    ] {
        if let Ok(resp) = client.get(url).send().await {
            if resp.status().is_success() {
                let text = resp.text().await.unwrap_or_default();
                let models = parse_ollama_models(&text);
                return LocalStatus {
                    running: true,
                    models,
                };
            }
        }
    }
    LocalStatus {
        running: false,
        models: vec![],
    }
}

fn parse_ollama_models(text: &str) -> Vec<String> {
    #[derive(Deserialize)]
    struct Tags {
        models: Option<Vec<ModelEntry>>,
    }
    #[derive(Deserialize)]
    struct ModelEntry {
        name: Option<String>,
    }
    match serde_json::from_str::<Tags>(text) {
        Ok(t) => t
            .models
            .unwrap_or_default()
            .into_iter()
            .filter_map(|m| m.name)
            .collect(),
        Err(_) => vec![],
    }
}

#[derive(Serialize)]
struct PullRequest<'a> {
    name: &'a str,
    stream: bool,
}

pub async fn pull_model(model: &str) -> Result<String, String> {
    let trimmed = model.trim();
    if trimmed.is_empty() {
        return Err("Не указано имя модели".into());
    }

    let client = long_client()?;

    let resp = client
        .post("http://127.0.0.1:11434/api/pull")
        .json(&PullRequest {
            name: trimmed,
            stream: false,
        })
        .send()
        .await
        .map_err(|e| format!("Ollama не запущена. Запустите Ollama и повторите установку: {e}"))?;
    let status = resp.status();
    let text = resp.text().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        return Err(format!("API {status}: {text}"));
    }

    let parsed: serde_json::Value =
        serde_json::from_str(&text).map_err(|e| format!("Некорректный ответ Ollama: {e}"))?;
    if let Some(error) = parsed.get("error").and_then(|v| v.as_str()) {
        return Err(error.to_string());
    }
    let message = parsed
        .get("status")
        .and_then(|v| v.as_str())
        .unwrap_or("Модель установлена");
    Ok(message.to_string())
}

fn ollama_executable() -> Option<(std::path::PathBuf, bool)> {
    // Returns (path, is_cli_serve)
    #[cfg(target_os = "windows")]
    {
        let local = std::env::var("LOCALAPPDATA").ok();
        let program = std::env::var("PROGRAMFILES").ok();
        let gui_candidates = [
            local.as_ref().map(|p| format!("{p}\\Programs\\Ollama\\ollama app.exe")),
            local.as_ref().map(|p| format!("{p}\\Ollama\\ollama app.exe")),
            program.as_ref().map(|p| format!("{p}\\Ollama\\ollama app.exe")),
        ];
        if let Some(p) = gui_candidates
            .into_iter()
            .flatten()
            .map(std::path::PathBuf::from)
            .find(|p| p.exists())
        {
            return Some((p, false));
        }
        let cli_candidates = [
            local.as_ref().map(|p| format!("{p}\\Programs\\Ollama\\ollama.exe")),
            local.as_ref().map(|p| format!("{p}\\Ollama\\ollama.exe")),
            program.as_ref().map(|p| format!("{p}\\Ollama\\ollama.exe")),
        ];
        if let Some(p) = cli_candidates
            .into_iter()
            .flatten()
            .map(std::path::PathBuf::from)
            .find(|p| p.exists())
        {
            return Some((p, true));
        }
        if let Some(paths) = std::env::var_os("PATH") {
            for dir in std::env::split_paths(&paths) {
                let app = dir.join("ollama app.exe");
                if app.exists() {
                    return Some((app, false));
                }
                let cli = dir.join("ollama.exe");
                if cli.exists() {
                    return Some((cli, true));
                }
            }
        }
        None
    }

    #[cfg(not(target_os = "windows"))]
    {
        std::env::var_os("PATH").and_then(|paths| {
            std::env::split_paths(&paths)
                .map(|p| p.join("ollama"))
                .find(|p| p.exists())
                .map(|p| (p, true))
        })
    }
}

pub async fn start_ollama() -> Result<String, String> {
    if local_status().await.running {
        return Ok("Ollama запущена".into());
    }
    let (exe, is_cli) = ollama_executable()
        .ok_or_else(|| "Ollama не найдена. Сначала скачайте и установите Ollama.".to_string())?;
    let mut cmd = std::process::Command::new(&exe);
    if is_cli {
        cmd.arg("serve");
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }
    }
    cmd.spawn()
        .map_err(|e| format!("Ollama не запускается: {e}"))?;

    for _ in 0..40 {
        if local_status().await.running {
            return Ok("Ollama запущена".into());
        }
        let _ = tauri::async_runtime::spawn_blocking(|| {
            std::thread::sleep(Duration::from_millis(500));
        })
        .await;
    }
    Err("Ollama не ответила на порту 11434. Запустите приложение Ollama вручную.".into())
}

pub async fn download_ollama() -> Result<String, String> {
    // Open the official Ollama download page in the user's default web browser.
    // Never download and execute third-party .exe installers from inside Ketharune,
    // which avoids dropper/downloader false positives in antivirus engines.
    let url = "https://ollama.com/download";

    #[cfg(target_os = "windows")]
    std::process::Command::new("explorer")
        .arg(url)
        .spawn()
        .map_err(|e| format!("Не удалось открыть страницу загрузки: {e}"))?;

    #[cfg(target_os = "macos")]
    std::process::Command::new("open")
        .arg(url)
        .spawn()
        .map_err(|e| format!("Не удалось открыть страницу загрузки: {e}"))?;

    #[cfg(all(not(target_os = "windows"), not(target_os = "macos"), not(target_os = "android")))]
    std::process::Command::new("xdg-open")
        .arg(url)
        .spawn()
        .map_err(|e| format!("Не удалось открыть страницу загрузки: {e}"))?;

    Ok(url.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_ollama_and_openai_urls() {
        assert_eq!(
            normalize_base("http://127.0.0.1:11434"),
            "http://127.0.0.1:11434/v1/chat/completions"
        );
        assert_eq!(
            normalize_base("http://127.0.0.1:11434/v1/"),
            "http://127.0.0.1:11434/v1/chat/completions"
        );
        assert_eq!(
            normalize_base("https://api.openai.com/v1"),
            "https://api.openai.com/v1/chat/completions"
        );
        assert!(is_ollama_url("http://localhost:11434/v1"));
        assert!(!is_ollama_url("https://api.openai.com/v1"));
    }

    #[test]
    fn derives_models_endpoint_cleanly() {
        assert_eq!(
            models_endpoint_from_base("https://api.openai.com/v1"),
            "https://api.openai.com/v1/models"
        );
        assert_eq!(
            models_endpoint_from_base("https://api.openai.com/v1/chat/completions"),
            "https://api.openai.com/v1/models"
        );
        assert_eq!(
            models_endpoint_from_base("http://127.0.0.1:1234"),
            "http://127.0.0.1:1234/v1/models"
        );
        assert_eq!(
            models_endpoint_from_base("https://openrouter.ai/api/v1/models"),
            "https://openrouter.ai/api/v1/models"
        );
    }

    #[test]
    fn resolves_ollama_model_tags() {
        let installed = vec!["gemma4:12b".to_string(), "qwen3:0.6b".to_string()];
        assert_eq!(
            resolve_ollama_model("gemma4:12b", &installed),
            Some("gemma4:12b".to_string())
        );
        assert_eq!(
            resolve_ollama_model("gemma4", &installed),
            Some("gemma4:12b".to_string())
        );
        assert_eq!(resolve_ollama_model("nonexistent", &installed), None);
    }

    #[test]
    fn parses_openai_model_ids() {
        let raw = r#"{"data":[{"id":"gpt-4o-mini"},{"id":"gpt-4.1"}]}"#;
        assert_eq!(
            parse_openai_models(raw),
            vec!["gpt-4o-mini".to_string(), "gpt-4.1".to_string()]
        );
    }
}
