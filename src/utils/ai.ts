import { invoke } from '@tauri-apps/api/core';
import type { AiConfig, AiConnectionCheck, AiMessage, LocalStatus } from '../types';
import { trBackend, type Language } from '../i18n';

const hasTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export async function aiLocalStatus(): Promise<LocalStatus> {
  if (!hasTauri()) return { running: false, models: [] };
  return invoke<LocalStatus>('ai_local_status');
}

export async function aiTestConnection(config: AiConfig): Promise<AiConnectionCheck> {
  if (!hasTauri()) {
    return { ok: false, status: 'unreachable', provider: 'ollama', model: config.model, latencyMs: 0, detail: '', models: [] };
  }
  return invoke<AiConnectionCheck>('ai_test_connection', { config });
}

export async function aiPullModel(model: string): Promise<string> {
  return invoke<string>('ai_pull_model', { model });
}

export async function aiDownloadOllama(): Promise<string> {
  return invoke<string>('ai_download_ollama');
}

export async function aiStartOllama(): Promise<string> {
  return invoke<string>('ai_start_ollama');
}

export function buildConfig(s: {
  aiBaseUrl: string; aiApiKey: string; aiModel: string;
  aiTemperature: number; aiMaxTokens: number; aiSystem: string;
}): AiConfig {
  return {
    baseUrl: s.aiBaseUrl.trim(),
    apiKey: s.aiApiKey.trim(),
    model: s.aiModel.trim(),
    temperature: s.aiTemperature,
    maxTokens: s.aiMaxTokens,
    system: s.aiSystem,
  };
}

export async function aiChat(config: AiConfig, messages: AiMessage[]): Promise<string> {
  return invoke<string>('ai_chat', { config, messages });
}

export function isLocalUrl(url: string): boolean {
  const u = url.toLowerCase();
  return u.includes('localhost') || u.includes('127.0.0.1') || u.includes('0.0.0.0') || u.includes('[::1]') || u.includes(':11434') || u.includes('ollama');
}

export function isOllamaUrl(url: string): boolean {
  const u = url.toLowerCase();
  return u.includes('11434') || u.includes('ollama');
}

/**
 * Picks the best installed Ollama model matching the current setting or a sensible default.
 */
export function pickBestOllamaModel(requestedModel: string, installedModels: string[]): string | null {
  if (!installedModels.length) return null;
  const req = requestedModel.trim().toLowerCase();
  if (req) {
    const exact = installedModels.find((m) => m.toLowerCase() === req || m.toLowerCase() === `${req}:latest`);
    if (exact) return exact;
    const prefix = installedModels.find((m) => m.toLowerCase().startsWith(`${req}:`));
    if (prefix) return prefix;
  }
  const preferred = installedModels.find((m) => m.toLowerCase().includes('qwen3') && m.toLowerCase().includes('0.6'));
  return preferred || installedModels[0];
}

/**
 * Returns true if Ketharune is allowed to auto-switch to local Ollama when detected.
 * Never overwrites an explicitly configured cloud API key or another local server (e.g. LM Studio :1234).
 */
export function canAutoConnectOllama(s: { aiBaseUrl: string; aiApiKey: string }): boolean {
  const base = s.aiBaseUrl.trim().toLowerCase();
  const hasCloudKey = !isLocalUrl(base) && s.aiApiKey.trim().length > 0;
  if (hasCloudKey) return false;
  const isOtherLocalServer = isLocalUrl(base) && !isOllamaUrl(base);
  if (isOtherLocalServer) return false;
  return true;
}

export function isAiConfigured(s: { aiBaseUrl: string; aiApiKey: string; aiModel: string }): boolean {
  if (!s.aiBaseUrl.trim() || !s.aiModel.trim()) return false;
  if (isLocalUrl(s.aiBaseUrl)) return true;
  return !!s.aiApiKey.trim();
}

export function friendlyAiError(e: unknown, lang: Language = 'ru'): string {
  const msg = String(e);
  if (/401|unauthorized|api key|invalid_request_error/i.test(msg)) {
    return trBackend(lang, 'Ошибка авторизации (401). Проверьте API-ключ в настройках ИИ (раздел «ИИ-соавтор» → «API ключ»). Ключ должен начинаться с sk- (OpenAI) или другого префикса вашего провайдера.');
  }
  if (/429|rate limit/i.test(msg)) return trBackend(lang, 'Превышен лимит запросов (429). Подождите немного или проверьте баланс/лимиты провайдера.');
  if (/404|model/i.test(msg)) return trBackend(lang, 'Модель не найдена (404). Проверьте название модели и Base URL.');
  return trBackend(lang, msg);
}