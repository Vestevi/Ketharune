import { useState, useEffect, useMemo, useRef } from 'react';
import { useStore } from '../../store/useStore';
import { aiChat, buildConfig, isAiConfigured, isLocalUrl, friendlyAiError, aiPullModel, aiDownloadOllama, aiStartOllama } from '../../utils/ai';
import { assembleProjectContext } from '../../utils/aiContext';
import { computeWordDiff } from '../../utils/wordDiff';
import type { AiMessage } from '../../types';
import { Send, Sparkles, ArrowDownToLine, Replace, Brain, Loader2, Download, Play, RefreshCw, CheckCircle2, ChevronDown, ChevronUp, HelpCircle, Zap, Server, Cpu, Trash2, Settings2, Copy, Check, Plus, BookMarked, SlidersHorizontal, X, Pencil, ShieldAlert, Wifi, WifiOff, AlertTriangle, RotateCcw, Eye } from 'lucide-react';
import { t, trBackend, type Language } from '../../i18n';
import { showAlert, showConfirm } from '../../utils/dialog';
import { displayTitle, uid } from '../../utils/nodes';
import { HelpTip } from '../HelpTip';

const PERSONAS: Array<{ id: string; label: string; system: string }> = [
  { id: 'default', label: 'Универсальный соавтор', system: 'Ты внимательный литературный соавтор и редактор. Помогай точно, конкретно и без воды.' },
  { id: 'dev_editor', label: 'Редактор развития', system: 'Ты строгий редактор развития (developmental editor): оценивай структуру, конфликт, арки героев, темп и сюжетные дыры. Давай конкретные правки.' },
  { id: 'line_editor', label: 'Стилист-редактор', system: 'Ты мастер микростилистики: убирай канцелярит, повторы, слабые глаголы и воду, сохраняя авторский голос.' },
  { id: 'dialogue', label: 'Мастер диалогов', system: 'Ты драматург и специалист по диалогам: делай реплики живыми, с подтекстом, разным голосом героев и скрытым конфликтом.' },
  { id: 'logic', label: 'Критик логики и фактов', system: 'Ты въедливый фактчекер и аналитик логики: ищи противоречия, натянутые мотивации, хронологические сбои и слабые аргументы.' },
  { id: 'magazine', label: 'Редактор журнала', system: 'Ты шеф-редактор сильного журнала: заостряй угол подачи, лид, нут-граф, заголовки и читаемость для широкой аудитории.' },
];

interface ChatThread {
  id: string;
  title: string;
  messages: AiMessage[];
}

interface CustomPrompt {
  id: string;
  label: string;
  promptText: string;
}

interface Tool {
  id: string;
  label: string;
  prompt: (text: string, lang: Language) => string;
}

const tools: Tool[] = [
  { id: 'continue', label: 'Продолжить', prompt: (text, lang) => t(lang, 'Продолжи текст, сохраняя стиль, темп и голос автора. Пиши только продолжение, без повторов и пояснений:\n\n{text}', { text }) },
  { id: 'improve', label: 'Улучшить', prompt: (text, lang) => t(lang, 'Отредактируй и улучши текст: убери воду, канцеляризмы, повторы; сделай выразительнее. Верни только улучшенный текст:\n\n{text}', { text }) },
  { id: 'ideas', label: 'Идеи развития', prompt: (text, lang) => t(lang, 'Предложи 5 неожиданных идей развития сюжета на основе текста:\n\n{text}', { text }) },
  { id: 'names', label: 'Имена персонажей', prompt: (text, lang) => t(lang, 'Предложи 10 подходящих имён персонажей для этого текста с краткой характеристикой:\n\n{text}', { text }) },
  { id: 'summarize', label: 'Сжать', prompt: (text, lang) => t(lang, 'Кратко перескажи суть текста в 3-4 предложениях:\n\n{text}', { text }) },
  { id: 'rewrite', label: 'Переписать', prompt: (text, lang) => t(lang, 'Перепиши текст иначе, сохранив смысл, но сменив формулировки и ритм:\n\n{text}', { text }) },
  { id: 'describe', label: 'Описание', prompt: (text, lang) => t(lang, 'На основе текста напиши яркое атмосферное описание места/сцены (абзац):\n\n{text}', { text }) },
  { id: 'dialogue', label: 'Диалог', prompt: (text, lang) => t(lang, 'На основе ситуации в тексте напиши живой диалог между персонажами:\n\n{text}', { text }) },
  { id: 'outline', label: 'План глав', prompt: (text, lang) => t(lang, 'Составь подробный план глав/сцен на основе текста:\n\n{text}', { text }) },
  { id: 'title', label: 'Название', prompt: (text, lang) => t(lang, 'Предложи 10 вариантов названия для этого произведения:\n\n{text}', { text }) },
];

export function AIView() {
  const lang = useStore((s) => s.language);
  const currentProject = useStore((s) => s.currentProject);
  const currentNode = useStore((s) => s.currentNode);
  const editorSelection = useStore((s) => s.editorSelection);
  const updateNode = useStore((s) => s.updateNode);
  const updateProject = useStore((s) => s.updateProject);
  const updateSettings = useStore((s) => s.updateSettings);
  const setView = useStore((s) => s.setView);
  const aiBaseUrl = useStore((s) => s.aiBaseUrl);
  const aiApiKey = useStore((s) => s.aiApiKey);
  const aiModel = useStore((s) => s.aiModel);
  const aiTemperature = useStore((s) => s.aiTemperature);
  const aiMaxTokens = useStore((s) => s.aiMaxTokens);
  const aiConnection = useStore((s) => s.aiConnection);
  const checkAiConnection = useStore((s) => s.checkAiConnection);
  const configured = isAiConfigured({ aiBaseUrl, aiApiKey, aiModel });

  const threadKey = `ketharune.aiThreads.${currentProject?.id || 'global'}`;
  const customPromptsKey = 'ketharune.aiCustomPrompts.v1';

  const [threads, setThreads] = useState<ChatThread[]>([{ id: 'main', title: 'Основной чат', messages: [] }]);
  const [activeThreadId, setActiveThreadId] = useState('main');
  const [personaId, setPersonaId] = useState('default');
  const [includeDocContext, setIncludeDocContext] = useState(true);
  const [includeProjectContext, setIncludeProjectContext] = useState(false);
  const [showContextModal, setShowContextModal] = useState(false);
  const [showFinalPreview, setShowFinalPreview] = useState(false);
  const [draftContext, setDraftContext] = useState('');
  const [draftStrictRules, setDraftStrictRules] = useState('');
  const [draftIsCustom, setDraftIsCustom] = useState(false);
  const [useSelectionOnly, setUseSelectionOnly] = useState(false);
  const [showTuning, setShowTuning] = useState(false);
  const [customPrompts, setCustomPrompts] = useState<CustomPrompt[]>([]);
  const [addingPrompt, setAddingPrompt] = useState(false);
  const [newPromptLabel, setNewPromptLabel] = useState('');
  const [newPromptBody, setNewPromptBody] = useState('');
  const [replacePreview, setReplacePreview] = useState<string | null>(null);
  const [copiedMsgIdx, setCopiedMsgIdx] = useState<number | null>(null);

  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [lastResult, setLastResult] = useState<string | null>(null);
  const [lastResultIsError, setLastResultIsError] = useState(false);
  const [toolLabel, setToolLabel] = useState<string>('');
  const [localBusy, setLocalBusy] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [modelInput, setModelInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  const local = useMemo(
    () => ({ running: aiConnection.localRunning, models: aiConnection.localModels }),
    [aiConnection.localRunning, aiConnection.localModels],
  );
  const projectCtx = useMemo(
    () => assembleProjectContext(currentProject, lang),
    [currentProject, lang],
  );

  const openContextEditor = () => {
    setDraftContext(projectCtx.effectiveContext);
    setDraftStrictRules(projectCtx.strictRules);
    setDraftIsCustom(projectCtx.isCustomized);
    setShowFinalPreview(false);
    setShowContextModal(true);
  };

  const saveContextEditor = () => {
    if (!currentProject) return;
    const trimmedCtx = draftContext.trim();
    const trimmedRules = draftStrictRules.trim();
    // If edited text equals the auto-generated context, store empty custom override so auto stays live.
    const customToStore = draftIsCustom && trimmedCtx !== projectCtx.autoContext.trim() ? trimmedCtx : '';
    updateProject({
      aiCustomContext: customToStore,
      aiStrictRules: trimmedRules,
    });
    if (trimmedCtx || trimmedRules) {
      setIncludeProjectContext(true);
    }
    setShowContextModal(false);
  };

  // Load persisted threads & custom prompts
  useEffect(() => {
    try {
      const raw = localStorage.getItem(threadKey);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatThread[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setThreads(parsed);
          setActiveThreadId(parsed[0].id);
        }
      } else {
        setThreads([{ id: 'main', title: 'Основной чат', messages: [] }]);
        setActiveThreadId('main');
      }
    } catch { /* ignore */ }
    try {
      const cp = localStorage.getItem(customPromptsKey);
      if (cp) setCustomPrompts(JSON.parse(cp));
    } catch { /* ignore */ }
  }, [threadKey]);

  const activeThread = threads.find((th) => th.id === activeThreadId) ?? threads[0];
  const messages = activeThread?.messages ?? [];

  const setMessagesForThread = (targetId: string, nextMsgs: AiMessage[]) => {
    setThreads((prev) => {
      const updated = prev.map((th) => {
        if (th.id !== targetId) return th;
        const firstUser = nextMsgs.find((m) => m.role === 'user')?.content;
        const autoTitle = th.messages.length === 0 && firstUser ? firstUser.slice(0, 28) : th.title;
        return { ...th, title: autoTitle, messages: nextMsgs };
      });
      try { localStorage.setItem(threadKey, JSON.stringify(updated)); } catch { /* ignore */ }
      return updated;
    });
  };

  const createNewThread = () => {
    const id = uid('chat');
    const created: ChatThread = { id, title: `${t(lang, 'Чат')} ${threads.length + 1}`, messages: [] };
    const updated = [created, ...threads];
    setThreads(updated);
    setActiveThreadId(id);
    try { localStorage.setItem(threadKey, JSON.stringify(updated)); } catch { /* ignore */ }
  };

  const deleteThread = async (id: string) => {
    const target = threads.find((th) => th.id === id);
    if (target && target.messages.length > 0) {
      const ok = await showConfirm(
        threads.length <= 1 ? t(lang, 'Очистить историю этого чата?') : t(lang, 'Удалить этот чат и всю его историю?'),
        undefined,
        { danger: true, confirmLabel: t(lang, 'Удалить') },
      );
      if (!ok) return;
    }
    if (threads.length <= 1) {
      setMessagesForThread(id, []);
      return;
    }
    const updated = threads.filter((th) => th.id !== id);
    setThreads(updated);
    if (activeThreadId === id) setActiveThreadId(updated[0].id);
    try { localStorage.setItem(threadKey, JSON.stringify(updated)); } catch { /* ignore */ }
  };

  const saveCustomPrompt = () => {
    if (!newPromptLabel.trim() || !newPromptBody.trim()) return;
    const updated = [...customPrompts, { id: uid('prm'), label: newPromptLabel.trim(), promptText: newPromptBody.trim() }];
    setCustomPrompts(updated);
    try { localStorage.setItem(customPromptsKey, JSON.stringify(updated)); } catch { /* ignore */ }
    setNewPromptLabel('');
    setNewPromptBody('');
    setAddingPrompt(false);
  };

  const buildMergedSystem = (baseSystem: string, withDocContext: boolean): string => {
    const blocks: string[] = [];
    if (baseSystem.trim()) blocks.push(baseSystem.trim());
    const persona = PERSONAS.find((p) => p.id === personaId);
    if (persona) blocks.push(t(lang, persona.system));

    if (includeProjectContext && currentProject && projectCtx.combinedBlock) {
      blocks.push(projectCtx.combinedBlock);
    }

    if (withDocContext && includeDocContext && currentNode?.kind === 'document' && currentNode.mediaKind !== 'artboard') {
      const sourceText = useSelectionOnly && editorSelection?.text ? editorSelection.text : currentNode.content;
      if (sourceText.trim()) {
        blocks.push(`Current ${useSelectionOnly && editorSelection?.text ? 'selected excerpt' : 'document'} "${displayTitle(currentNode, lang)}":\n\n${sourceText.slice(0, 12000)}`);
      }
    }
    return blocks.join('\n\n---\n\n');
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, busy]);

  const refreshConnection = async () => {
    await checkAiConnection({ autoConnectOllama: true });
  };

  // Automatic connection check every time the AI Co-author section is opened
  useEffect(() => {
    void checkAiConnection({ autoConnectOllama: true });
  }, [checkAiConnection]);

  const downloadOllama = async () => {
    setLocalBusy('download');
    try {
      await aiDownloadOllama();
      void showAlert(t(lang, 'Открыта официальная страница загрузки Ollama. Установите и запустите Ollama — Ketharune обнаружит её и подключится автоматически.'));
    } catch (e) {
      void showAlert(t(lang, 'Ошибка: {error}', { error: friendlyAiError(e, lang) }));
    } finally {
      setLocalBusy(null);
    }
  };

  const startOllama = async () => {
    setLocalBusy('start');
    try {
      await aiStartOllama();
      await refreshConnection();
    } catch (e) {
      void showAlert(t(lang, 'Не удалось запустить Ollama: {error}', { error: friendlyAiError(e, lang) }));
    } finally {
      setLocalBusy(null);
    }
  };

  const installLocalModel = async (id: string) => {
    if (!id.trim()) return;
    setLocalBusy(id);
    try {
      await aiPullModel(id.trim());
      updateSettings({ aiBaseUrl: 'http://127.0.0.1:11434/v1', aiModel: id.trim(), aiApiKey: '' });
      await refreshConnection();
      setModelInput('');
      void showAlert(t(lang, 'Модель {id} установлена и подключена.', { id: id.trim() }));
    } catch (e) {
      void showAlert(t(lang, 'Ошибка установки: {error}', { error: friendlyAiError(e, lang) }));
    } finally {
      setLocalBusy(null);
    }
  };

  const connectModel = (model: string) => {
    updateSettings({ aiBaseUrl: 'http://127.0.0.1:11434/v1', aiModel: model, aiApiKey: '' });
    void checkAiConnection({ autoConnectOllama: false });
    setShowSetup(false);
  };

  const send = async (text: string) => {
    if (!text.trim() || busy) return;
    const st = useStore.getState();
    if (!isAiConfigured(st)) {
      setLastResult(t(lang, 'Нейросеть не подключена. Настройте Base URL, модель и (для облачных провайдеров) API-ключ в разделе «ИИ-соавтор».'));
      setLastResultIsError(true);
      return;
    }
    setBusy(true);
    setLastResult(null);
    setLastResultIsError(false);
    const targetThreadId = activeThread.id;
    const next: AiMessage[] = [...messages, { role: 'user', content: text }];
    setMessagesForThread(targetThreadId, next);
    setInput('');
    try {
      const cfg = buildConfig(st);
      cfg.system = buildMergedSystem(cfg.system, true);
      const reply = await aiChat(cfg, next);
      setMessagesForThread(targetThreadId, [...next, { role: 'assistant', content: reply }]);
    } catch (e) {
      setMessagesForThread(targetThreadId, [...next, { role: 'assistant', content: t(lang, 'Ошибка: {error}', { error: friendlyAiError(e, lang) }) }]);
    } finally {
      setBusy(false);
    }
  };

  const runPromptText = async (label: string, promptContent: string) => {
    const st = useStore.getState();
    if (!isAiConfigured(st)) {
      setLastResult(t(lang, 'Нейросеть не подключена. Настройте Base URL, модель и (для облачных провайдеров) API-ключ в разделе «ИИ-соавтор».'));
      setLastResultIsError(true);
      setToolLabel(label);
      return;
    }
    setBusy(true);
    setLastResult(null);
    setLastResultIsError(false);
    setToolLabel(label);
    try {
      const cfg = buildConfig(st);
      cfg.system = buildMergedSystem(cfg.system, false);
      const reply = await aiChat(cfg, [{ role: 'user', content: promptContent }]);
      setLastResult(reply);
      setLastResultIsError(false);
    } catch (e) {
      setLastResult(t(lang, 'Ошибка: {error}', { error: friendlyAiError(e, lang) }));
      setLastResultIsError(true);
    } finally {
      setBusy(false);
    }
  };

  const runTool = async (tool: Tool) => {
    const raw = currentNode?.mediaKind === 'artboard'
      ? ''
      : (useSelectionOnly && editorSelection?.text ? editorSelection.text : currentNode?.content)?.trim();
    if (!raw) {
      setLastResult(t(lang, 'Сначала откройте документ с текстом в редакторе.'));
      setLastResultIsError(true);
      setToolLabel(tool.label);
      return;
    }
    const text = raw.length > 24000 ? raw.slice(0, 24000) : raw;
    await runPromptText(tool.label, tool.prompt(text, lang));
  };

  const insert = (text: string, replace: boolean) => {
    if (!currentNode || currentNode.mediaKind === 'artboard' || !text) return;
    if (replace) {
      setReplacePreview(text);
      return;
    }
    updateNode(currentNode.id, { content: currentNode.content + '\n\n' + text });
    setView('editor');
  };

  const confirmReplace = () => {
    if (!currentNode || currentNode.mediaKind === 'artboard' || replacePreview === null) return;
    if (useSelectionOnly && editorSelection?.text && currentNode.content.includes(editorSelection.text)) {
      updateNode(currentNode.id, { content: currentNode.content.replace(editorSelection.text, replacePreview) });
    } else {
      updateNode(currentNode.id, { content: replacePreview });
    }
    setReplacePreview(null);
    setView('editor');
  };

  if (!configured || showSetup) {
    return (
      <div data-tutorial="ai-view" className="h-full overflow-auto custom-scrollbar bg-paper dark:bg-dark-bg p-6">
        <div className="max-w-xl mx-auto space-y-4 mt-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-lg font-semibold">
              <Brain className="w-5 h-5 text-accent dark:text-dark-accent" /> {t(lang, 'Подключение нейросети')}
            </div>
            {configured && (
              <button onClick={() => setShowSetup(false)} className="btn btn-secondary text-xs px-3 py-1.5">
                {t(lang, 'Назад в чат')}
              </button>
            )}
          </div>
          <p className="text-sm text-ink-secondary dark:text-dark-text-secondary">
            {t(lang, 'Подключите любую OpenAI-совместимую модель (OpenAI, OpenRouter, Groq, Ollama, LM Studio и др.).')}
          </p>

          {/* Статус подключения и ручная проверка */}
          <div className={`card p-3.5 flex items-center justify-between gap-3 border ${
            aiConnection.status === 'connected'
              ? 'border-emerald-500/35 bg-emerald-500/5'
              : aiConnection.status === 'ollama_no_models' || aiConnection.status === 'model_missing'
                ? 'border-amber-500/35 bg-amber-500/5'
                : 'border-border-light dark:border-dark-border'
          }`}>
            <div className="min-w-0 flex items-start gap-2.5">
              {aiConnection.status === 'checking' ? (
                <Loader2 className="w-4 h-4 text-accent animate-spin shrink-0 mt-0.5" />
              ) : aiConnection.status === 'connected' ? (
                <Wifi className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              ) : aiConnection.status === 'ollama_no_models' || aiConnection.status === 'model_missing' ? (
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              ) : (
                <WifiOff className="w-4 h-4 text-ink-tertiary shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold flex items-center gap-2 flex-wrap">
                  <span>
                    {aiConnection.status === 'checking'
                      ? t(lang, 'Проверка подключения...')
                      : aiConnection.status === 'connected'
                        ? t(lang, 'Нейросеть подключена')
                        : aiConnection.status === 'ollama_no_models'
                          ? t(lang, 'Ollama запущена (нужна модель)')
                          : aiConnection.status === 'auth_error'
                            ? t(lang, 'Ошибка API-ключа')
                            : t(lang, 'Нейросеть не подключена')}
                  </span>
                  {aiConnection.status === 'connected' && aiConnection.latencyMs > 0 && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      {aiConnection.latencyMs} ms
                    </span>
                  )}
                </div>
                {aiConnection.detail && (
                  <div className="text-[11px] text-ink-secondary dark:text-dark-text-secondary mt-0.5 break-words">
                    {trBackend(lang, aiConnection.detail)}
                  </div>
                )}
              </div>
            </div>
            <button
              onClick={() => void refreshConnection()}
              disabled={aiConnection.status === 'checking'}
              className="btn btn-secondary text-xs px-3 py-1.5 shrink-0 flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${aiConnection.status === 'checking' ? 'animate-spin' : ''}`} />
              {t(lang, 'Проверить подключение')}
            </button>
          </div>

          {/* Ollama — основной способ */}
          <div className="card space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Server className="w-4 h-4 text-accent" /> {t(lang, 'Локальная нейросеть (Ollama)')}
              </div>
              <button onClick={() => void refreshConnection()} className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated flex items-center gap-1">
                <RefreshCw className="w-3 h-3" /> {t(lang, 'Обновить')}
              </button>
            </div>

            {local.running ? (
              <>
                <div className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> {t(lang, 'Ollama запущена. Установлено моделей:')} {local.models.length}
                </div>

                {/* Список установленных моделей — клик для подключения */}
                {local.models.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary mb-1">{t(lang, 'Установленные модели — нажмите для подключения:')}</div>
                    {local.models.map((m) => (
                      <button
                        key={m}
                        onClick={() => connectModel(m)}
                        className="w-full text-left px-3 py-2 rounded border border-border-light dark:border-dark-border hover:border-accent dark:hover:border-dark-accent hover:bg-accent/5 transition-colors flex items-center justify-between"
                      >
                        <span className="text-sm font-mono">{m}</span>
                        <Zap className="w-3.5 h-3.5 text-accent" />
                      </button>
                    ))}
                  </div>
                )}

                {/* Установка новой модели */}
                <div className="pt-2 border-t border-border-light dark:border-dark-border">
                  <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary mb-1">{t(lang, 'Установить новую модель (pull):')}</div>
                  <div className="flex gap-2">
                    <input
                      value={modelInput}
                      onChange={(e) => setModelInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && modelInput.trim()) void installLocalModel(modelInput); }}
                      className="input text-sm flex-1"
                      placeholder="qwen3:0.6b, llama3.2, mistral, gemma2:2b..."
                    />
                    <button
                      onClick={() => void installLocalModel(modelInput)}
                      disabled={localBusy !== null || !modelInput.trim()}
                      className="btn btn-primary text-xs px-3 py-1 whitespace-nowrap"
                    >
                      {localBusy === modelInput ? t(lang, 'Установка...') : t(lang, 'Установить')}
                    </button>
                  </div>
                  <div className="text-[10px] text-ink-tertiary dark:text-dark-text-tertiary mt-1">
                    Base URL: <code>http://127.0.0.1:11434/v1</code>. {t(lang, 'API-ключ не нужен.')}
                  </div>
                </div>
              </>
            ) : (
              <div className="p-3 rounded-lg bg-orange-500/10 border border-orange-500/30 text-xs space-y-2">
                <div>{t(lang, 'Ollama не запущена. Установите движок или запустите уже установленный, затем обновите статус.')}</div>
                <div className="flex gap-2">
                  <button onClick={() => void downloadOllama()} disabled={localBusy !== null} className="btn btn-primary text-xs px-3 py-1 flex items-center gap-1">
                    <Download className="w-3 h-3" /> {t(lang, 'Скачать Ollama')}
                  </button>
                  <button onClick={() => void startOllama()} disabled={localBusy !== null} className="btn btn-secondary text-xs px-3 py-1 flex items-center gap-1">
                    <Play className="w-3 h-3" /> {t(lang, 'Запустить')}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Облачные провайдеры */}
          <div className="card space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Cpu className="w-4 h-4 text-accent" /> {t(lang, 'Облачный провайдер (OpenAI, OpenRouter и др.)')}
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Base URL</label>
              <input value={aiBaseUrl} onChange={(e) => updateSettings({ aiBaseUrl: e.target.value })} className="input text-sm" placeholder="https://api.openai.com/v1" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">{t(lang, 'API ключ')}</label>
              <input type="password" value={aiApiKey} onChange={(e) => updateSettings({ aiApiKey: e.target.value })} className="input text-sm" placeholder="sk-..." />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">{t(lang, 'Модель')}</label>
              <input value={aiModel} onChange={(e) => updateSettings({ aiModel: e.target.value })} className="input text-sm" placeholder="gpt-4o-mini" />
            </div>
            <div className="pt-1 flex justify-end">
              <button
                onClick={() => void refreshConnection()}
                disabled={aiConnection.status === 'checking'}
                className="btn btn-primary text-xs px-3 py-1.5 flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${aiConnection.status === 'checking' ? 'animate-spin' : ''}`} />
                {t(lang, 'Проверить подключение')}
              </button>
            </div>
          </div>

          {/* Гайд */}
          <div className="card">
            <button
              onClick={() => setShowGuide(!showGuide)}
              className="w-full flex items-center justify-between text-sm font-semibold"
            >
              <div className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-accent" /> {t(lang, 'Как подключить любую нейросеть через Ollama')}
              </div>
              {showGuide ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showGuide && (
              <div className="mt-3 space-y-3 text-xs text-ink-secondary dark:text-dark-text-secondary leading-relaxed">
                <div>
                  <b>{t(lang, 'Шаг 1.')}</b> {t(lang, 'Установите Ollama с')} <a href="https://ollama.com/download" target="_blank" className="text-accent hover:underline">ollama.com/download</a> {t(lang, 'или нажмите «Скачать Ollama» выше.')}
                </div>
                <div>
                  <b>{t(lang, 'Шаг 2.')}</b> {t(lang, 'Запустите Ollama. Приложение автоматически определит её и подключит первую доступную модель (предпочтительно qwen3 0.6b).')}
                </div>
                <div>
                  <b>{t(lang, 'Шаг 3.')}</b> {t(lang, 'Чтобы установить конкретную модель, введите её имя в поле «Установить новую модель» и нажмите «Установить». Примеры:')}
                  <ul className="list-disc list-inside mt-1 space-y-0.5">
                    <li><code>qwen3:0.6b</code> — {t(lang, 'Qwen 3 (0.6B параметров)')}</li>
                    <li><code>llama3.2</code> — {t(lang, 'Meta Llama 3.2')}</li>
                    <li><code>mistral</code> — {t(lang, 'Mistral 7B')}</li>
                    <li><code>gemma2:2b</code> — {t(lang, 'Google Gemma 2 (2B)')}</li>
                    <li><code>phi3</code> — {t(lang, 'Microsoft Phi-3')}</li>
                    <li><code>deepseek-r1:1.5b</code> — {t(lang, 'DeepSeek R1 (1.5B)')}</li>
                  </ul>
                </div>
                <div>
                  <b>{t(lang, 'Шаг 4.')}</b> {t(lang, 'После установки модель появится в списке. Нажмите на неё для подключения. Base URL:')} <code>http://127.0.0.1:11434/v1</code>, {t(lang, 'API-ключ не нужен.')}
                </div>
                <div>
                  <b>{t(lang, 'Шаг 5.')}</b> {t(lang, 'Чтобы использовать модель в чате, просто начните писать. Контекст — текущий документ.')}
                </div>
                <div className="pt-2 border-t border-border-light dark:border-dark-border">
                  <b>{t(lang, 'Дополнительно:')}</b> {t(lang, 'Полный список моделей Ollama —')} <a href="https://ollama.com/library" target="_blank" className="text-accent hover:underline">ollama.com/library</a>. {t(lang, 'Для установки через терминал:')} <code>ollama pull &lt;model&gt;</code>.
                </div>
              </div>
            )}
          </div>

          <p className="text-xs text-ink-tertiary dark:text-dark-text-tertiary text-center">
            {t(lang, 'Настройки сохраняются автоматически. Ключ хранится только на вашем компьютере.')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div data-tutorial="ai-view" className="h-full flex bg-paper dark:bg-dark-bg">
      <div className="flex-1 flex flex-col min-w-0">
        <div className="p-3 border-b border-border-light dark:border-dark-border flex items-center gap-2 flex-wrap">
          <Sparkles className="w-4 h-4 text-accent dark:text-dark-accent" />
          <span className="text-sm font-medium">{t(lang, 'ИИ-соавтор')}</span>
          {local.running && local.models.length > 0 && isLocalUrl(aiBaseUrl) ? (
            <select
              value={local.models.includes(aiModel) ? aiModel : ''}
              onChange={(e) => { if (e.target.value) connectModel(e.target.value); }}
              className="input text-xs py-1 px-2 w-auto max-w-[200px] font-mono"
              aria-label={t(lang, 'Модель')}
            >
              {!local.models.includes(aiModel) && <option value="">{aiModel}</option>}
              {local.models.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          ) : (
            <span className="text-xs text-ink-tertiary dark:text-dark-text-tertiary truncate">{aiModel}</span>
          )}
          <button
            onClick={() => void refreshConnection()}
            disabled={aiConnection.status === 'checking'}
            className={`text-[11px] px-2 py-1 rounded-md border flex items-center gap-1.5 transition-colors ${
              aiConnection.status === 'connected'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : aiConnection.status === 'checking'
                  ? 'border-border-light dark:border-dark-border text-ink-secondary'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
            }`}
            title={
              aiConnection.detail
                ? `${trBackend(lang, aiConnection.detail)} — ${t(lang, 'Нажмите, чтобы проверить подключение')}`
                : t(lang, 'Проверить подключение')
            }
          >
            {aiConnection.status === 'checking' ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <span className={`w-2 h-2 rounded-full ${aiConnection.status === 'connected' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            )}
            <span>
              {aiConnection.status === 'checking'
                ? t(lang, 'Проверка...')
                : aiConnection.status === 'connected'
                  ? (aiConnection.latencyMs > 0 ? `${t(lang, 'Подключено')} · ${aiConnection.latencyMs}ms` : t(lang, 'Подключено'))
                  : t(lang, 'Проверить')}
            </span>
          </button>
          <button onClick={() => setShowSetup(true)} className="text-xs px-2 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary dark:text-dark-text-secondary flex items-center gap-1" title={t(lang, 'Настроить')}>
            <Settings2 className="w-3.5 h-3.5" /> {t(lang, 'Настроить')}
          </button>

          {/* Persona selector */}
          <select value={personaId} onChange={(e) => setPersonaId(e.target.value)} className="input text-xs py-1 w-auto" title={t(lang, 'Роль ИИ-соавтора')}>
            {PERSONAS.map((per) => <option key={per.id} value={per.id}>{t(lang, per.label)}</option>)}
          </select>

          {/* Thread switcher */}
          <select value={activeThread.id} onChange={(e) => setActiveThreadId(e.target.value)} className="input text-xs py-1 max-w-[140px]">
            {threads.map((th) => <option key={th.id} value={th.id}>{th.id === 'main' && th.title === 'Основной чат' ? t(lang, 'Основной чат') : th.title} ({th.messages.length})</option>)}
          </select>
          <button onClick={createNewThread} className="p-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary" title={t(lang, 'Новый чат')}>
            <Plus className="w-3.5 h-3.5" />
          </button>

          <button onClick={() => setShowTuning((v) => !v)} className={`p-1 rounded ${showTuning ? 'bg-accent/15 text-accent' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary'}`} title={t(lang, 'Параметры генерации')}>
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>

          <div className="flex-1" />

          <label className="flex items-center gap-1 text-xs text-ink-secondary dark:text-dark-text-secondary cursor-pointer">
            <input type="checkbox" checked={includeDocContext} onChange={(e) => setIncludeDocContext(e.target.checked)} className="rounded accent-accent" />
            <span>{t(lang, 'Документ')}</span>
          </label>
          <div className="flex items-center gap-1">
            <label className="flex items-center gap-1 text-xs text-ink-secondary dark:text-dark-text-secondary cursor-pointer">
              <input type="checkbox" checked={includeProjectContext} onChange={(e) => setIncludeProjectContext(e.target.checked)} className="rounded accent-accent" />
              <BookMarked className="w-3 h-3" />
              <span>{t(lang, 'Контекст проекта')}</span>
            </label>
            <HelpTip
              text={t(
                lang,
                'Передаёт нейросети краткую справку о вашем проекте: замысел, тему, конфликт, персонажей, локации и артефакты, чтобы ИИ не путал имена и факты. Нажмите «Изменить», чтобы просмотреть и отредактировать этот текст вручную или задать неприкосновенные правила.',
              )}
            />
            {currentProject && (
              <button
                type="button"
                onClick={openContextEditor}
                className={`text-[11px] px-1.5 py-0.5 rounded flex items-center gap-1 transition-colors ${
                  projectCtx.isCustomized || projectCtx.hasStrictRules
                    ? 'bg-accent/15 text-accent dark:text-dark-accent font-medium'
                    : 'bg-paper-elevated dark:bg-dark-elevated text-ink-secondary hover:text-ink dark:text-dark-text-secondary dark:hover:text-dark-text'
                }`}
                title={t(lang, 'Просмотреть и изменить контекст проекта для ИИ')}
              >
                <Pencil className="w-3 h-3" />
                <span>{t(lang, 'Изменить')}</span>
                {(projectCtx.isCustomized || projectCtx.hasStrictRules) && (
                  <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                )}
              </button>
            )}
          </div>
          {editorSelection && editorSelection.chars > 0 && (
            <label className="flex items-center gap-1 text-xs text-accent dark:text-dark-accent cursor-pointer">
              <input type="checkbox" checked={useSelectionOnly} onChange={(e) => setUseSelectionOnly(e.target.checked)} className="rounded accent-accent" />
              <span>{t(lang, 'Только выделение')} ({editorSelection.words})</span>
            </label>
          )}
          <button onClick={() => void deleteThread(activeThread.id)} className="text-xs px-2 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-tertiary flex items-center gap-1" title={t(lang, 'Очистить / удалить чат')}>
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {showTuning && (
          <div className="px-4 py-2 border-b border-border-light dark:border-dark-border bg-paper-surface/70 dark:bg-dark-surface/70 flex flex-wrap items-center gap-5 text-xs">
            <label className="flex items-center gap-2">
              <span className="text-ink-secondary">{t(lang, 'Креативность (Temperature):')} <b>{aiTemperature.toFixed(1)}</b></span>
              <input type="range" min={0} max={15} value={Math.round(aiTemperature * 10)} onChange={(e) => updateSettings({ aiTemperature: Number(e.target.value) / 10 })} className="w-24 accent-accent" />
            </label>
            <label className="flex items-center gap-2">
              <span className="text-ink-secondary">{t(lang, 'Макс. токенов:')} <b>{aiMaxTokens}</b></span>
              <input type="range" min={256} max={4096} step={128} value={aiMaxTokens} onChange={(e) => updateSettings({ aiMaxTokens: Number(e.target.value) })} className="w-28 accent-accent" />
            </label>
          </div>
        )}

        <div className="flex-1 overflow-auto custom-scrollbar p-4 space-y-3">
          {messages.length === 0 && (
            <p className="text-sm text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'Задайте вопрос или используйте инструменты справа. Контекст — текущий документ и контекст проекта.')}</p>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`rounded-xl p-3 text-sm whitespace-pre-wrap ${m.role === 'user' ? 'bg-accent/8 dark:bg-dark-accent/10 text-ink dark:text-dark-text ml-8' : 'bg-paper-surface dark:bg-dark-surface border border-border-light/70 dark:border-dark-border/70 text-ink dark:text-dark-text mr-4'}`}>
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[10px] uppercase tracking-wide text-ink-tertiary dark:text-dark-text-tertiary font-semibold">{m.role === 'user' ? t(lang, 'Вы') : t(lang, 'ИИ')}</span>
                {m.role === 'assistant' && (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText(m.content).catch(() => {});
                        setCopiedMsgIdx(i);
                        setTimeout(() => setCopiedMsgIdx((cur) => (cur === i ? null : cur)), 1500);
                      }}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated flex items-center gap-0.5 text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text"
                    >
                      {copiedMsgIdx === i ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                    </button>
                    {currentNode && (
                      <button
                        onClick={() => insert(m.content, false)}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-accent/12 text-accent dark:text-dark-accent hover:bg-accent/20 flex items-center gap-0.5"
                      >
                        <ArrowDownToLine className="w-3 h-3" /> {t(lang, 'В текст')}
                      </button>
                    )}
                  </div>
                )}
              </div>
              {m.content}
            </div>
          ))}
          {busy && <div className="flex items-center gap-2 text-sm text-ink-tertiary"><Loader2 className="w-4 h-4 animate-spin" /> {t(lang, 'Думаю...')}</div>}
          <div ref={chatEndRef} />
        </div>

        <div className="p-3 border-t border-border-light dark:border-dark-border flex gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }}
            placeholder={t(lang, 'Спросите ИИ о тексте, идеях, персонажах...')}
            rows={2}
            className="textarea text-sm flex-1"
          />
          <button onClick={() => send(input)} disabled={busy} className="btn btn-primary px-3">
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="w-80 border-l border-border-light dark:border-dark-border flex flex-col">
        <div className="p-3 border-b border-border-light dark:border-dark-border flex items-center justify-between">
          <span className="text-sm font-semibold">{t(lang, 'Инструменты по тексту')}</span>
          <button onClick={() => setAddingPrompt((v) => !v)} className="text-[11px] px-2 py-0.5 rounded bg-accent/12 text-accent dark:text-dark-accent">+ {t(lang, 'Свой промпт')}</button>
        </div>
        {addingPrompt && (
          <div className="p-2.5 border-b border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface space-y-1.5">
            <input value={newPromptLabel} onChange={(e) => setNewPromptLabel(e.target.value)} placeholder={t(lang, 'Название кнопки...')} className="input text-xs py-1" />
            <textarea value={newPromptBody} onChange={(e) => setNewPromptBody(e.target.value)} rows={2} placeholder={t(lang, 'Инструкция для ИИ (текст добавится ниже)...')} className="textarea text-xs" />
            <div className="flex gap-1.5">
              <button onClick={saveCustomPrompt} className="btn btn-primary text-xs py-1 flex-1">{t(lang, 'Сохранить')}</button>
              <button onClick={() => setAddingPrompt(false)} className="btn btn-secondary text-xs py-1 px-2"><X className="w-3.5 h-3.5" /></button>
            </div>
          </div>
        )}
        <div className="p-2 grid grid-cols-2 gap-2 overflow-auto custom-scrollbar">
          {tools.map((tool) => (
            <button key={tool.id} onClick={() => runTool(tool)} disabled={busy}
              className="text-xs px-2 py-2 rounded-lg bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/10 hover:text-accent dark:hover:text-dark-accent text-left">
              {t(lang, tool.label)}
            </button>
          ))}
          {customPrompts.map((cp) => (
            <div key={cp.id} className="relative group">
              <button
                onClick={() => {
                  const text = (useSelectionOnly && editorSelection?.text ? editorSelection.text : currentNode?.content)?.trim() || '';
                  void runPromptText(cp.label, `${cp.promptText}\n\n${text}`);
                }}
                disabled={busy}
                className="w-full text-xs px-2 py-2 rounded-lg bg-accent/10 text-accent dark:text-dark-accent hover:bg-accent/20 text-left truncate pr-5"
              >
                {cp.label}
              </button>
              <button
                onClick={() => {
                  const updated = customPrompts.filter((x) => x.id !== cp.id);
                  setCustomPrompts(updated);
                  try { localStorage.setItem(customPromptsKey, JSON.stringify(updated)); } catch { /* ignore */ }
                }}
                className="opacity-0 group-hover:opacity-100 absolute right-1 top-1.5 text-[10px] text-red-500 px-1"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        {lastResult !== null && (
          <div className="border-t border-border-light dark:border-dark-border p-3 flex-1 flex flex-col min-h-0">
            <div className="text-xs font-medium mb-1">{t(lang, toolLabel)}</div>
            <div className="flex-1 overflow-auto custom-scrollbar text-xs whitespace-pre-wrap text-ink-secondary dark:text-dark-text-secondary mb-2">
              {lastResult}
            </div>
            {!lastResultIsError && (
              <div className="flex gap-2">
                <button onClick={() => insert(lastResult, false)} className="btn btn-secondary text-xs flex-1 flex items-center justify-center gap-1">
                  <ArrowDownToLine className="w-3 h-3" /> {t(lang, 'Вставить')}
                </button>
                <button onClick={() => insert(lastResult, true)} className="btn btn-primary text-xs flex-1 flex items-center justify-center gap-1">
                  <Replace className="w-3 h-3" /> {t(lang, 'Заменить (Diff)')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Project Context Viewer & Editor Modal */}
      {showContextModal && currentProject && (() => {
        const previewBlocks: string[] = [];
        if (draftContext.trim()) {
          previewBlocks.push(`${t(lang, 'Контекст проекта')}:\n${draftContext.trim()}`);
        }
        if (draftStrictRules.trim()) {
          previewBlocks.push(`${t(lang, 'СТРОГИЕ ПРАВИЛА ПРОЕКТА (НЕ ИЗМЕНЯТЬ И НЕ НАРУШАТЬ)')}:\n${draftStrictRules.trim()}`);
        }
        const finalText = previewBlocks.join('\n\n');
        const estTok = finalText.length > 0 ? Math.max(1, Math.ceil(finalText.length / 3)) : 0;

        return (
          <div
            className="fixed inset-0 z-[75] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
            onMouseDown={(e) => { if (e.target === e.currentTarget) setShowContextModal(false); }}
          >
            <div className="bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border rounded-2xl shadow-2xl w-full max-w-3xl max-h-[86vh] flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 border-b border-border-light dark:border-dark-border flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <BookMarked className="w-4 h-4 text-accent shrink-0" />
                  <div className="text-sm font-semibold truncate">{t(lang, 'Контекст проекта для ИИ')}</div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0 ${
                    draftIsCustom
                      ? 'bg-accent/15 text-accent dark:text-dark-accent'
                      : 'bg-paper-elevated dark:bg-dark-elevated text-ink-secondary dark:text-dark-text-secondary'
                  }`}>
                    {draftIsCustom ? t(lang, 'Изменён вручную') : t(lang, 'Авто из проекта')}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary font-mono">
                    {finalText.length} · ~{estTok} {t(lang, 'токенов')}
                  </span>
                  <button onClick={() => setShowContextModal(false)} className="p-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto custom-scrollbar p-5 space-y-4">
                <p className="text-xs text-ink-secondary dark:text-dark-text-secondary leading-relaxed">
                  {t(
                    lang,
                    'Этот текст отправляется нейросети перед каждым запросом, когда включена галочка «Контекст проекта». Вы можете проверить, исправить или дополнить любые факты вручную — ИИ будет опираться именно на вашу версию.',
                  )}
                </p>

                {/* Editable Project Context */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="text-xs font-semibold">{t(lang, 'Справка по проекту (персонажи, мир, замысел)')}</label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setDraftContext(projectCtx.autoContext);
                          setDraftIsCustom(true);
                        }}
                        className="text-[11px] px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/10 hover:text-accent flex items-center gap-1"
                        title={t(lang, 'Подтянуть актуальные данные из карточек персонажей, локаций и настроек проекта')}
                      >
                        <RefreshCw className="w-3 h-3" /> {t(lang, 'Заполнить из проекта')}
                      </button>
                      {draftIsCustom && (
                        <button
                          type="button"
                          onClick={() => {
                            setDraftContext(projectCtx.autoContext);
                            setDraftIsCustom(false);
                          }}
                          className="text-[11px] px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/10 hover:text-accent flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" /> {t(lang, 'Вернуть авто')}
                        </button>
                      )}
                    </div>
                  </div>
                  <textarea
                    value={draftContext}
                    onChange={(e) => {
                      setDraftContext(e.target.value);
                      setDraftIsCustom(true);
                    }}
                    rows={8}
                    placeholder={t(lang, 'Пока пусто. Заполните карточки персонажей и локаций в разделе «Мир» или напишите здесь краткую справку о проекте вручную...')}
                    className="textarea text-xs font-mono leading-relaxed w-full"
                  />
                </div>

                {/* Strict Non-Alterable Rules */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <label className="text-xs font-semibold">{t(lang, 'Неприкосновенные правила (запреты для ИИ)')}</label>
                  </div>
                  <p className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
                    {t(lang, 'Укажите факты, имена, стиль или ограничения, которые нейросеть не имеет права менять или придумывать заново.')}
                  </p>
                  <textarea
                    value={draftStrictRules}
                    onChange={(e) => setDraftStrictRules(e.target.value)}
                    rows={4}
                    placeholder={t(lang, 'Например: Не менять имена персонажей. Действие происходит в 1924 году, без магии. Писать сдержанно, без пафоса и канцелярита.')}
                    className="textarea text-xs leading-relaxed w-full"
                  />
                </div>

                {/* Exact Sent Block Preview */}
                <div className="border border-border-light dark:border-dark-border rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowFinalPreview((v) => !v)}
                    className="w-full px-3.5 py-2 bg-paper-surface dark:bg-dark-surface flex items-center justify-between text-xs font-medium"
                  >
                    <span className="flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5 text-accent" />
                      {t(lang, 'Точный текст, который получит нейросеть')}
                    </span>
                    {showFinalPreview ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                  {showFinalPreview && (
                    <pre className="p-3.5 text-[11px] whitespace-pre-wrap break-words font-mono bg-paper dark:bg-dark-bg max-h-52 overflow-auto custom-scrollbar text-ink-secondary dark:text-dark-text-secondary">
                      {finalText || t(lang, '(Контекст пуст — ничего лишнего не будет отправлено)')}
                    </pre>
                  )}
                </div>
              </div>

              <div className="px-5 py-3 border-t border-border-light dark:border-dark-border flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs text-ink-secondary dark:text-dark-text-secondary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeProjectContext}
                    onChange={(e) => setIncludeProjectContext(e.target.checked)}
                    className="rounded accent-accent"
                  />
                  <span>{t(lang, 'Передавать этот контекст нейросети')}</span>
                </label>
                <div className="flex items-center gap-2">
                  <button onClick={() => setShowContextModal(false)} className="btn btn-secondary text-xs">
                    {t(lang, 'Отмена')}
                  </button>
                  <button onClick={saveContextEditor} className="btn btn-primary text-xs">
                    {t(lang, 'Сохранить контекст')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Safe Word-Level Diff Modal before Replace */}
      {replacePreview !== null && currentNode && (() => {
        const beforeText = useSelectionOnly && editorSelection?.text ? editorSelection.text : currentNode.content;
        const diff = computeWordDiff(beforeText, replacePreview);
        return (
          <div
            className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
            onMouseDown={(e) => { if (e.target === e.currentTarget) setReplacePreview(null); }}
          >
            <div className="bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border rounded-2xl shadow-2xl w-full max-w-3xl max-h-[82vh] flex flex-col overflow-hidden">
              <div className="px-5 py-3 border-b border-border-light dark:border-dark-border flex items-center justify-between gap-2">
                <div className="text-sm font-semibold">{t(lang, 'Предпросмотр замены перед применением')}</div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">+{diff.addedWords}</span>
                  <span className="px-2 py-0.5 rounded bg-red-500/15 text-red-700 dark:text-red-300">−{diff.removedWords}</span>
                  <button onClick={() => setReplacePreview(null)} className="p-1"><X className="w-4 h-4" /></button>
                </div>
              </div>
              <div className="flex-1 overflow-auto p-5 text-sm leading-relaxed whitespace-pre-wrap font-serif">
                {diff.segments.map((seg, idx) => (
                  <span
                    key={idx}
                    className={
                      seg.type === 'add'
                        ? 'bg-emerald-500/20 text-emerald-900 dark:text-emerald-200 rounded px-0.5'
                        : seg.type === 'del'
                          ? 'bg-red-500/20 text-red-900 dark:text-red-200 line-through rounded px-0.5'
                          : ''
                    }
                  >
                    {seg.text}
                  </span>
                ))}
              </div>
              <div className="px-5 py-3 border-t border-border-light dark:border-dark-border flex justify-end gap-2">
                <button onClick={() => setReplacePreview(null)} className="btn btn-secondary text-xs">{t(lang, 'Отмена')}</button>
                <button onClick={confirmReplace} className="btn btn-primary text-xs">{t(lang, 'Применить замену')}</button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}