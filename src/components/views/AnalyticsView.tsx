import { useEffect, useMemo, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useStore } from '../../store/useStore';
import type { FocusSession, StyleReport, ReadabilityMetrics } from '../../types';
import { flattenDocuments, countWords, displayTitle, extractNodeProseText, uid } from '../../utils/nodes';
import { analyzeWritingPacing } from '../../utils/textMetrics';
import { analyzeProjectContinuity, type ContinuityReport } from '../../utils/continuityEngine';
import { autoFixText } from '../../utils/autofix';
import { downloadTextFile } from '../../utils/exportOutline';
import { checkGrammar } from '../../utils/grammarEngine';
import type { GrammarIssue } from '../../utils/grammarEngine';
import { Wand2, Crosshair, Download, Check, EyeOff, BarChart3, Flame, Users, ShieldCheck, AlertTriangle, Plus } from 'lucide-react';
import { HelpTip } from '../HelpTip';
import { t, trBackend, formatNumber } from '../../i18n';
import { rustBridge, RustComputeBridge, type NativeProjectMetrics } from '../../core/RustBridge';

function buildByteToCharMap(text: string): Int32Array {
  let totalBytes = 0;
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i)!;
    totalBytes += cp <= 0x7f ? 1 : cp <= 0x7ff ? 2 : cp <= 0xffff ? 3 : 4;
    i += cp > 0xffff ? 2 : 1;
  }
  const map = new Int32Array(totalBytes + 1);
  let b = 0;
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i)!;
    const charLen = cp > 0xffff ? 2 : 1;
    const byteLen = cp <= 0x7f ? 1 : cp <= 0x7ff ? 2 : cp <= 0xffff ? 3 : 4;
    for (let k = 0; k < byteLen; k++) map[b + k] = i;
    b += byteLen;
    i += charLen;
  }
  map[totalBytes] = text.length;
  return map;
}

function byteOffsetToChar(map: Int32Array, byteOffset: number): number {
  if (byteOffset <= 0) return 0;
  if (byteOffset >= map.length) return map[map.length - 1];
  return map[byteOffset];
}

const ruleLabels: Record<string, string> = {
  case: 'Строчная буква в начале предложения',
  space: 'Лишние пробелы',
  punct: 'Ошибка пунктуации',
  repeat: 'Повтор слова подряд',
  ellipsis: 'Три точки вместо многоточия',
  dash: 'Дефис вместо тире',
  quotes: 'Кавычки не сходятся',
  phrase: 'Канцелярская фраза',
  stop: 'Канцелярское слово',
  amplifier: 'Лишний усилитель',
  cliche: 'Избитый оборот',
};
const ruleHint: Record<string, string> = {
  case: 'Начните предложение с заглавной буквы',
  space: 'Уберите лишние пробелы',
  punct: 'Исправьте пробел и знак препинания',
  repeat: 'Оставьте одно слово',
  ellipsis: 'Замените на символ …',
  dash: 'Замените на —',
  quotes: 'Проверьте парность кавычек',
};

interface TextComplexity {
  uniqueWords: number;
  vocabularyRichness: number;
  lexicalDensity: number;
  nounRatio: number;
  verbRatio: number;
  adjectiveRatio: number;
  adverbRatio: number;
  complexWords: number;
  complexSentences: number;
  passiveVoiceCount: number;
  nominalizationCount: number;
}
interface WritingStreak {
  currentDays: number;
  longestDays: number;
  lastWriteDate: string;
  totalSessions: number;
}
interface ProductivityReport {
  totalWords: number;
  totalTimeMinutes: number;
  averageWpm: number;
  mostProductiveHour: number;
  mostProductiveDay: string;
  streak: WritingStreak;
}

export function AnalyticsView() {
  const currentProject = useStore((s) => s.currentProject);
  const currentNode = useStore((s) => s.currentNode);
  const analysisCreative = useStore((s) => s.analysisCreative);
  const analysisScripted = useStore((s) => s.analysisScripted);
  const analysisLanguage = useStore((s) => s.analysisLanguage);
  const useGrammarEngine = useStore((s) => s.useGrammarEngine);
  const showReadability = useStore((s) => s.showReadability);
  const showComplexity = useStore((s) => s.showComplexity);
  const showProductivity = useStore((s) => s.showProductivity);
  const updateNode = useStore((s) => s.updateNode);
  const updateProject = useStore((s) => s.updateProject);
  const selectNode = useStore((s) => s.selectNode);
  const setView = useStore((s) => s.setView);
  const jumpTo = useStore((s) => s.jumpTo);
  const lang = useStore((s) => s.language);

  const [continuity, setContinuity] = useState<ContinuityReport | null>(null);
  useEffect(() => {
    if (!currentProject) {
      setContinuity(null);
      return;
    }
    let cancelled = false;
    // Offload full-manuscript Continuity & Canon analysis to multi-core Rust + AVX2 in Tauri!
    if (rustBridge.isAvailable()) {
      void rustBridge.analyzeContinuityNative<ContinuityReport>(currentProject).then((nativeRep) => {
        if (cancelled) return;
        if (nativeRep) {
          setContinuity(nativeRep);
        } else {
          setContinuity(analyzeProjectContinuity(currentProject));
        }
      });
      return () => {
        cancelled = true;
      };
    }
    // Defer fallback JS scan to next frame in browser preview so Analytics paints immediately
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      setContinuity(analyzeProjectContinuity(currentProject));
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [currentProject]);

  const addUncataloguedCharacter = (name: string) => {
    if (!currentProject) return;
    if (currentProject.characters.some((c) => c.name.toLowerCase() === name.toLowerCase())) return;
    updateProject({
      characters: [
        ...currentProject.characters,
        {
          id: uid('char'),
          name,
          role: '',
          pronouns: '',
          goal: '',
          need: '',
          flaw: '',
          fear: '',
          arc: '',
          appearance: '',
          voice: '',
          backstory: '',
          relations: '',
          notes: '',
          color: '#d97706',
        },
      ],
    });
  };

  const addUncataloguedPlace = (name: string) => {
    if (!currentProject) return;
    if (currentProject.places.some((p) => p.name.toLowerCase() === name.toLowerCase())) return;
    updateProject({
      places: [
        ...currentProject.places,
        {
          id: uid('place'),
          name,
          atmosphere: '',
          purpose: '',
          description: '',
          notes: '',
        },
      ],
    });
  };

  const [style, setStyle] = useState<StyleReport | null>(null);
  const [readability, setReadability] = useState<ReadabilityMetrics | null>(null);
  const [complexity, setComplexity] = useState<TextComplexity | null>(null);
  const [productivity, setProductivity] = useState<ProductivityReport | null>(null);
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [busy, setBusy] = useState(false);
  const [grammar, setGrammar] = useState<GrammarIssue[]>([]);
  const [grammarUsesUtf16, setGrammarUsesUtf16] = useState(false);
  const [streak, setStreak] = useState<WritingStreak | null>(null);
  const [suggestions, setSuggestions] = useState<Array<[string, string]>>([]);
  const [scope, setScope] = useState<'node' | 'project'>('node');
  const [issueSeverity, setIssueSeverity] = useState<'all' | 'grammar' | 'style' | 'note'>('all');
  const [issueQuery, setIssueQuery] = useState('');
  const [dismissedIssues, setDismissedIssues] = useState<Set<string>>(new Set());
  const [progressStep, setProgressStep] = useState(0);
  const progressSteps = ['Стиль текста', 'Читабельность', 'Сложность', 'Грамматика', 'Продуктивность'];

  useEffect(() => {
    invoke<FocusSession[]>('load_focus_sessions', { projectId: currentProject?.id ?? null })
      .then((list) => setSessions(Array.isArray(list) ? list : []))
      .catch(() => setSessions([]));
  }, [currentProject?.id]);

  const grammarCheck = async (text: string): Promise<{ issues: GrammarIssue[]; utf16: boolean }> => {
    if (useGrammarEngine) {
      try {
        const ltLang = analysisLanguage === 'en' ? 'en-US' : analysisLanguage === 'auto' ? 'auto' : 'ru-RU';
        // checkGrammar() converts UTF-16 offsets into UTF-8 byte offsets
        return { issues: await checkGrammar(text, ltLang), utf16: false };
      } catch (e) {
        console.warn('Grammar engine unavailable, falling back to local rules', e);
      }
    }
    return { issues: await invoke<GrammarIssue[]>('analyze_grammar', { text }), utf16: false };
  };

  useEffect(() => {
    if (scope !== 'node' || !currentNode || currentNode.mediaKind === 'artboard') {
      setGrammar([]);
      return;
    }
    const prose = extractNodeProseText(currentNode);
    if (!prose.trim()) {
      setGrammar([]);
      return;
    }
    let alive = true;
    const timer = setTimeout(async () => {
      try {
        const res = await grammarCheck(prose);
        if (alive) {
          setGrammar(res.issues);
          setGrammarUsesUtf16(res.utf16);
        }
      } catch {
        if (alive) setGrammar([]);
      }
    }, 900);
    return () => { alive = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, currentNode?.id, currentNode?.content, currentNode?.mediaKind, useGrammarEngine, analysisLanguage]);

  const [nativeMetrics, setNativeMetrics] = useState<NativeProjectMetrics | null>(null);

  // Offload full-project pacing & histogram calculations to multi-core Rust + AVX2 ASM when in native Tauri runtime!
  useEffect(() => {
    if (scope !== 'project' || !currentProject || !rustBridge.isAvailable()) {
      setNativeMetrics(null);
      return;
    }
    const docs = flattenDocuments(currentProject.binder);
    if (docs.length === 0) {
      setNativeMetrics(null);
      return;
    }
    let alive = true;
    const payload = RustComputeBridge.serializeDocsForCompute(docs);
    void rustBridge.analyzeProjectMetrics(payload).then((res) => {
      if (alive && res) setNativeMetrics(res);
    });
    return () => { alive = false; };
  }, [scope, currentProject]);

  const projectBinder = currentProject?.binder;
  const pacing = useMemo(() => {
    if (scope === 'project' && nativeMetrics) {
      return {
        dialogueRatio: nativeMetrics.dialogueRatio,
        avgSentenceWords: nativeMetrics.avgSentenceWords,
        shortPct: nativeMetrics.shortPct,
        mediumPct: nativeMetrics.mediumPct,
        longPct: nativeMetrics.longPct,
        topRepetitions: nativeMetrics.topRepetitions,
      };
    }
    const MAX_PACING_CHARS = 250_000;
    let raw = '';
    if (scope === 'node') {
      raw = currentNode ? extractNodeProseText(currentNode).slice(0, MAX_PACING_CHARS) : '';
    } else if (projectBinder) {
      const docs = flattenDocuments(projectBinder);
      const parts: string[] = [];
      let total = 0;
      for (let i = 0; i < docs.length && total < MAX_PACING_CHARS; i++) {
        const c = extractNodeProseText(docs[i]);
        if (!c) continue;
        const take = c.slice(0, MAX_PACING_CHARS - total);
        parts.push(take);
        total += take.length + 2;
      }
      raw = parts.join('\n\n');
    }
    return analyzeWritingPacing(raw);
  }, [scope, currentNode, projectBinder, nativeMetrics]);

  const visualMetrics = useMemo(() => {
    const docs = currentProject ? flattenDocuments(currentProject.binder) : [];
    const chapterBars = docs.slice(0, 24).map((d) => ({
      id: d.id,
      title: displayTitle(d, lang) || t(lang, 'Без названия'),
      words: countWords(extractNodeProseText(d)),
      target: d.wordTarget || 0,
      doc: d,
    }));
    const maxChapterWords = Math.max(1, ...chapterBars.map((b) => Math.max(b.words, b.target)));

    const entityCounts: Array<{ name: string; count: number; color: string }> = [];
    if (currentProject && docs.length <= 1500) {
      const joinedLower = docs.map((d) => extractNodeProseText(d)).join('\n').toLowerCase();
      const entities = [
        ...currentProject.characters.map((c) => ({ name: c.name, color: c.color || '#d97706' })),
        ...currentProject.places.map((pl) => ({ name: pl.name, color: '#0891b2' })),
      ].filter((e) => e.name && e.name.trim().length >= 2);
      for (const e of entities) {
        const needle = e.name.trim().toLowerCase();
        let idx = joinedLower.indexOf(needle);
        let count = 0;
        while (idx >= 0) { count++; idx = joinedLower.indexOf(needle, idx + needle.length); }
        if (count > 0) entityCounts.push({ name: e.name, count, color: e.color });
      }
      entityCounts.sort((a, b) => b.count - a.count);
    }

    const activeText =
      scope === 'node'
        ? (currentNode ? extractNodeProseText(currentNode).slice(0, 250_000) : '')
        : docs.map((d) => extractNodeProseText(d)).join('\n').slice(0, 250_000);
    const buckets = [
      { label: '1–7', count: 0 },
      { label: '8–14', count: 0 },
      { label: '15–22', count: 0 },
      { label: '23–32', count: 0 },
      { label: '33+', count: 0 },
    ];
    for (const s of activeText.split(/[.!?…\n]+/)) {
      const w = countWords(s);
      if (w === 0) continue;
      if (w <= 7) buckets[0].count++;
      else if (w <= 14) buckets[1].count++;
      else if (w <= 22) buckets[2].count++;
      else if (w <= 32) buckets[3].count++;
      else buckets[4].count++;
    }
    const maxBucket = Math.max(1, ...buckets.map((b) => b.count));

    const dayTotals = new Map<string, number>();
    for (const s of sessions) {
      if (currentProject && s.projectId && s.projectId !== currentProject.id) continue;
      const dayKey = (s.started || '').slice(0, 10);
      const delta = Math.max(0, (s.wordsEnd || 0) - (s.wordsStart || 0));
      if (dayKey) dayTotals.set(dayKey, (dayTotals.get(dayKey) ?? 0) + delta);
    }
    const heatmap: Array<{ day: string; label: string; words: number }> = [];
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const dt = new Date(now.getTime() - i * 86400000);
      const key = dt.toISOString().slice(0, 10);
      heatmap.push({ day: key, label: `${dt.getDate()}.${String(dt.getMonth() + 1).padStart(2, '0')}`, words: dayTotals.get(key) ?? 0 });
    }
    const maxHeat = Math.max(1, ...heatmap.map((h) => h.words));

    return { chapterBars, maxChapterWords, entityCounts: entityCounts.slice(0, 12), buckets, maxBucket, heatmap, maxHeat };
  }, [currentProject, currentNode, scope, sessions, lang]);

  if (!currentProject) return null;

  const getText = (): string => {
    if (scope === 'node' && currentNode) return extractNodeProseText(currentNode);
    return flattenDocuments(currentProject.binder)
      .map((n) => extractNodeProseText(n))
      .filter(Boolean)
      .join('\n\n');
  };

  const run = async (override?: string) => {
    setBusy(true);
    setProgressStep(0);
    setDismissedIssues(new Set());
    const text = override ?? getText();
    try {
      setProgressStep(0);
      const [s, r, c] = await Promise.all([
        invoke<StyleReport>('analyze_text', { text, creative: analysisCreative, scripted: analysisScripted }),
        invoke<ReadabilityMetrics>('calculate_readability', { text }),
        invoke<TextComplexity>('analyze_text_complexity', { text }),
      ]);
      setStyle(s);
      setReadability(r);
      setComplexity(c);
      setProgressStep(3);
      try {
        const res = await grammarCheck(text);
        setGrammar(res.issues);
        setGrammarUsesUtf16(res.utf16);
      } catch {
        setGrammar([]);
      }
      setProgressStep(4);
      try {
        setStreak(await invoke<WritingStreak>('get_writing_streak', { projectId: currentProject.id }));
      } catch {
        setStreak(null);
      }
      try {
        setSuggestions(await invoke<Array<[string, string]>>('get_simplification_suggestions', { text }));
      } catch {
        setSuggestions([]);
      }
    } catch (e) {
      console.error(e);
    }
    try {
      if (showProductivity) {
        setProgressStep(4);
        const rep = await invoke<ProductivityReport>('get_productivity_report', { projectId: currentProject.id });
        setProductivity(rep);
      } else {
        setProductivity(null);
      }
    } catch {
      setProductivity(null);
    }
    setProgressStep(5);
    setBusy(false);
  };

  const fixAll = () => {
    if (scope === 'node' && currentNode) {
      if (currentNode.mediaKind === 'artboard' || !extractNodeProseText(currentNode)) return;
      const res = autoFixText(currentNode.content);
      if (res.changed) updateNode(currentNode.id, { content: res.text });
      run(res.text);
      return;
    }
    if (currentProject) {
      const walk = (nodes: typeof currentProject.binder): typeof currentProject.binder =>
        nodes.map((n) => (n.kind === 'document'
          ? (n.mediaKind === 'artboard' || n.mediaKind === 'code' || Boolean(n.assetPath)
              ? n
              : { ...n, content: autoFixText(n.content).text })
          : { ...n, children: walk(n.children) }));
      const binder = walk(currentProject.binder);
      updateProject({ binder });
      const joined = flattenDocuments(binder).map((n) => extractNodeProseText(n)).filter(Boolean).join('\n\n');
      run(joined);
    }
  };

  const resolveGrammarOffsets = (original: string, g: GrammarIssue) => {
    if (grammarUsesUtf16) return { start: g.offset, end: g.offset + g.length };
    const map = buildByteToCharMap(original);
    return { start: byteOffsetToChar(map, g.offset), end: byteOffsetToChar(map, g.offset + g.length) };
  };

  const fixGrammar = () => {
    if (scope !== 'node' || !currentNode || grammar.length === 0) return;
    const original = currentNode.content;
    const map = grammarUsesUtf16 ? null : buildByteToCharMap(original);
    let content = original;
    let lastStart = Number.POSITIVE_INFINITY;
    [...grammar].sort((a, b) => b.offset - a.offset).forEach((g) => {
      const rep = g.replacements?.[0];
      if (rep === undefined) return;
      const start = map ? byteOffsetToChar(map, g.offset) : g.offset;
      const end = map ? byteOffsetToChar(map, g.offset + g.length) : g.offset + g.length;
      if (end > lastStart) return;
      content = content.slice(0, start) + rep + content.slice(end);
      lastStart = start;
    });
    updateNode(currentNode.id, { content });
    setGrammar([]);
    run(content);
  };

  const applySingleGrammarFix = (g: GrammarIssue) => {
    const rep = g.replacements?.[0];
    if (scope !== 'node' || !currentNode || rep === undefined) return;
    const original = currentNode.content;
    const { start, end } = resolveGrammarOffsets(original, g);
    const next = original.slice(0, start) + rep + original.slice(end);
    updateNode(currentNode.id, { content: next });
    const gEnd = g.offset + g.length;
    const delta = grammarUsesUtf16
      ? rep.length - g.length
      : new TextEncoder().encode(rep).length - g.length;
    setGrammar((prev) =>
      prev
        .filter((x) => {
          if (x === g) return false;
          const xEnd = x.offset + x.length;
          // Drop issues overlapping the modified span
          return xEnd <= g.offset || x.offset >= gEnd;
        })
        .map((x) => (x.offset >= gEnd ? { ...x, offset: x.offset + delta } : x)),
    );
  };

  const applySimplification = (from: string, to: string) => {
    if (scope !== 'node' || !currentNode) return;
    const idx = currentNode.content.toLowerCase().indexOf(from.toLowerCase());
    if (idx < 0) return;
    const next = currentNode.content.slice(0, idx) + to + currentNode.content.slice(idx + from.length);
    updateNode(currentNode.id, { content: next });
    setSuggestions((prev) => prev.filter(([f]) => f !== from));
  };

  const exportAnalyticsReport = () => {
    const slug = (currentProject.title || 'analytics').replace(/[^\p{L}\p{N}_-]+/gu, '_');
    const lines: string[] = [
      `# Отчёт аналитики: ${currentProject.title}`,
      '',
      `- Режим: ${scope === 'node' && currentNode ? displayTitle(currentNode, lang) : 'Весь проект'}`,
      `- Доля диалогов: ${Math.round(pacing.dialogueRatio * 100)}%`,
      `- Средняя длина предложения: ${pacing.avgSentenceWords.toFixed(1)} сл.`,
      `- Ритм фраз: Короткие ${pacing.shortPct}% / Средние ${pacing.mediumPct}% / Длинные ${pacing.longPct}%`,
    ];
    if (style) {
      lines.push('', '## Стиль', `- Оценка: ${style.score.toFixed(1)}/10`, `- Слов: ${style.words}`, `- Предложений: ${style.sentences}`, `- Замечаний: ${style.issues.length}`);
    }
    if (visualMetrics.entityCounts.length) {
      lines.push('', '## Частота упоминаний персонажей и мест', ...visualMetrics.entityCounts.map((e) => `- ${e.name}: ${e.count}`));
    }
    if (pacing.topRepetitions.length) {
      lines.push('', '## Частые слова', ...pacing.topRepetitions.slice(0, 15).map((r) => `- ${r.word}: ${r.count}`));
    }
    downloadTextFile(`${slug}-analytics.md`, lines.join('\n'), 'text/markdown;charset=utf-8');
  };

  const metric = (label: string, value: string | number, hint?: string) => (
    <div className="flex items-center justify-between gap-2 text-sm py-1.5 border-b border-border-light dark:border-dark-border last:border-0">
      <span className="text-ink-secondary dark:text-dark-text-secondary flex items-center gap-1.5 min-w-0">
        <span className="truncate">{label}</span>
        {hint && <HelpTip text={hint} />}
      </span>
      <span className="font-medium tabular-nums shrink-0">{value}</span>
    </div>
  );

  return (
    <div data-tutorial="analytics-view" className="h-full overflow-auto custom-scrollbar bg-paper dark:bg-dark-bg p-4">
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <div className="text-sm font-semibold">{t(lang, 'Анализ текста')}</div>
        <select
          value={scope}
          onChange={(e) => setScope(e.target.value as 'node' | 'project')}
          className="input text-xs w-auto"
        >
          <option value="node">{t(lang, 'Текущий документ')}</option>
          <option value="project">{t(lang, 'Весь проект')}</option>
        </select>
        <button onClick={() => run()} disabled={busy} className="btn btn-primary text-sm">
          {busy ? t(lang, 'Анализ...') : t(lang, 'Анализировать')}
        </button>
        {style && style.issues.length > 0 && (
          <button onClick={fixAll} disabled={busy} className="btn btn-secondary text-sm flex items-center gap-1" title={t(lang, 'Автоматически исправить грамматику и пунктуацию')}>
            <Wand2 className="w-3 h-3" /> {t(lang, 'Исправить всё')}
          </button>
        )}
        <button onClick={exportAnalyticsReport} className="btn btn-secondary text-sm flex items-center gap-1 ml-auto" title={t(lang, 'Экспорт отчёта в Markdown')}>
          <Download className="w-3.5 h-3.5" /> {t(lang, 'Отчёт .md')}
        </button>
      </div>

      {busy && (
        <div className="card mb-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm font-medium">{t(lang, 'Анализ проекта')}</div>
            <div className="text-xs text-ink-tertiary">{progressStep < 5 ? progressSteps[progressStep] : t(lang, 'Завершено')}</div>
          </div>
          <div className="h-2 rounded-full bg-paper-elevated dark:bg-dark-elevated overflow-hidden">
            <div className="h-full bg-accent dark:bg-dark-accent transition-all" style={{ width: `${(progressStep / 5) * 100}%` }} />
          </div>
          <div className="flex justify-between mt-1">
            {progressSteps.map((step, i) => (
              <span key={step} className={`text-[10px] ${i < progressStep ? 'text-accent' : i === progressStep ? 'text-ink font-medium' : 'text-ink-tertiary'}`}>{step}</span>
            ))}
          </div>
        </div>
      )}

      {!style && !readability && (
        <p className="text-sm text-ink-tertiary dark:text-dark-text-tertiary mb-4">
          {t(lang, 'Нажмите «Анализировать», чтобы получить оценку стиля, читабельность и сложность.')}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {style && (
          <div className="card">
            <div className="flex items-center gap-3 mb-2">
              <div className="text-3xl font-bold text-accent dark:text-dark-accent">{style.score.toFixed(1)}</div>
              <div>
                <div className="text-sm font-medium">{trBackend(lang, style.grade)}</div>
                <div className="text-xs text-ink-secondary dark:text-dark-text-secondary">{trBackend(lang, style.rhythm)}</div>
              </div>
            </div>
            {metric(t(lang, 'Слов'), style.words)}
            {metric(t(lang, 'Предложений'), style.sentences)}
            {metric(t(lang, 'Сред. длина предл.'), style.avgSentence.toFixed(1))}
            {metric(t(lang, 'Вода (стоп-слова)'), `${Math.round(style.stopRatio * 100)}%`)}
            {metric(t(lang, 'Время чтения'), t(lang, '{minutes} мин', { minutes: style.readingMinutes }))}
            {metric(t(lang, 'Язык'), style.language)}
          </div>
        )}

        {grammar.length > 0 && (
          <div className="card">
            <div className="flex items-center justify-between mb-2">
              <div className="text-sm font-semibold">{t(lang, 'Грамматика и типографика')} ({grammar.length})</div>
              {scope === 'node' && currentNode && grammar.some((g) => g.replacements?.[0] !== undefined) && (
                <button onClick={fixGrammar} className="text-xs px-2 py-1 rounded bg-accent text-white hover:opacity-90">{t(lang, 'Исправить всё')}</button>
              )}
            </div>
            <div className="max-h-64 overflow-auto custom-scrollbar space-y-1">
              {grammar.slice(0, 40).map((g, i) => (
                <div key={i} className="flex items-center justify-between gap-2 text-xs py-1 border-b border-border-light dark:border-dark-border last:border-0">
                  <button
                    onClick={() => {
                      if (currentNode) {
                        const { start, end } = resolveGrammarOffsets(currentNode.content, g);
                        jumpTo(currentNode.id, start, end);
                      }
                    }}
                    className="flex-1 text-left hover:text-accent min-w-0"
                  >
                    <span className="text-ink-secondary dark:text-dark-text-secondary">#{g.offset}:</span> {trBackend(lang, g.message)}
                    {g.replacements?.[0] && <span className="text-emerald-600 dark:text-emerald-400"> → {g.replacements[0]}</span>}
                  </button>
                  {scope === 'node' && currentNode && g.replacements?.[0] && (
                    <button
                      onClick={() => applySingleGrammarFix(g)}
                      className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 shrink-0"
                      title={t(lang, 'Исправить')}
                    >
                      <Check className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {streak && (
          <div className="card">
            <div className="text-sm font-semibold mb-2">{t(lang, 'Письменная серия')}</div>
            {metric('Текущая серия (дней)', streak.currentDays)}
            {metric('Лучшая серия (дней)', streak.longestDays)}
            {metric('Сессий всего', streak.totalSessions)}
          </div>
        )}

        {suggestions.length > 0 && (
          <div className="card">
            <div className="text-sm font-semibold mb-2">{t(lang, 'Упрощение фраз')}</div>
            {suggestions.slice(0, 8).map(([from, to], i) => (
              <div key={i} className="flex items-center justify-between gap-2 text-xs py-1 border-b border-border-light dark:border-dark-border last:border-0">
                <div className="min-w-0">
                  <span className="text-ink-secondary dark:text-dark-text-secondary">{from}</span> → <span className="font-medium">{to}</span>
                </div>
                {scope === 'node' && currentNode && (
                  <button
                    onClick={() => applySimplification(from, to)}
                    className="px-1.5 py-0.5 rounded bg-accent/12 text-accent dark:text-dark-accent hover:bg-accent/20 shrink-0 text-[10px]"
                  >
                    {t(lang, 'Заменить')}
                  </button>
                )}
              </div>
            ))}
            {suggestions.length > 8 && <div className="text-xs text-ink-tertiary mt-1">+{suggestions.length - 8}…</div>}
          </div>
        )}

        {readability && showReadability && (
          <div className="card">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="text-sm font-semibold flex items-center gap-1.5">
                <span>{t(lang, 'Читабельность')}</span>
                <HelpTip text={t(lang, 'Классические лингвистические формулы оценивают сложность текста по длине предложений, слогам и редким словам. Нажмите на «?» рядом с любым индексом, чтобы узнать, что он измеряет и какие значения считаются оптимальными.')} />
              </div>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-accent/12 text-accent dark:text-dark-accent font-medium">
                {trBackend(lang, readability.interpretation)}
              </span>
            </div>
            {metric(
              t(lang, 'Лёгкость чтения (Flesch Reading Ease)'),
              readability.fleschReadingEase.toFixed(1),
              t(lang, 'Шкала Флеша от 0 до 100: чем выше балл, тем проще текст. 80–100 — очень легко; 60–75 — комфортная художественная проза; 35–55 — плотный публицистический стиль; ниже 30 — сложный научный или академический текст.'),
            )}
            {metric(
              t(lang, 'Уровень образования (Flesch-Kincaid)'),
              readability.fleschKincaidGrade.toFixed(1),
              t(lang, 'Показывает примерное число лет обучения, нужное для свободного понимания текста. Для большинства романов оптимально 6–10; 11–13 — уровень старшей школы и вуза; выше 15 — тяжёлый академический слог.'),
            )}
            {metric(
              t(lang, 'Индекс туманности (Gunning Fog)'),
              readability.gunningFog.toFixed(1),
              t(lang, 'Оценивает «затуманенность» речи по длине предложений и доле длинных многосложных слов. 7–10 — ясный и живой текст; 11–14 — деловая и аналитическая проза; выше 16 — перегруженные конструкции.'),
            )}
            {metric(
              t(lang, 'Индекс сложных слов (SMOG)'),
              readability.smogIndex.toFixed(1),
              t(lang, 'Simple Measure of Gobbledygook — оценивает долю слов из 3 и более слогов. Чем ниже число, тем легче текст воспринимается с первого прочтения (для художественной прозы обычно 8–12).'),
            )}
            {metric(
              t(lang, 'Символьный индекс (Coleman-Liau)'),
              readability.colemanLiau.toFixed(1),
              t(lang, 'В отличие от слоговых формул, опирается на среднее число букв в слове и слов в предложении — поэтому стабильно работает на разных языках. Значение соответствует ориентировочному классу обучения.'),
            )}
            {metric(
              t(lang, 'Автоматический индекс (ARI)'),
              readability.automatedReadability.toFixed(1),
              t(lang, 'Automated Readability Index — вычисляет сложность по числу символов на слово и слов на предложение. Удобен для контроля длины фраз: 6–10 — лёгкое чтение, 12+ — плотные развёрнутые предложения.'),
            )}
            {metric(
              t(lang, 'Индекс знакомых слов (Dale-Chall)'),
              readability.daleChall.toFixed(1),
              t(lang, 'Сравнивает лексику текста со списком самых частых и знакомых читателю слов. Ниже 5.0 — очень простой язык; 6.0–7.9 — понятен широкой аудитории; 9.0 и выше — много редких или специальных терминов.'),
            )}
            {metric(
              t(lang, 'Индекс сжатости (Linsear Write)'),
              readability.linsearWrite.toFixed(1),
              t(lang, 'Разработан для оценки ясности инструкций и технических текстов по соотношению простых и многосложных слов. Более низкий балл означает более ясные, чёткие и энергичные фразы.'),
            )}
            <div className="mt-2.5 pt-2 border-t border-border-light/60 dark:border-dark-border/60 space-y-1.5">
              {(() => {
                const clamped = Math.max(0, Math.min(100, readability.fleschReadingEase));
                const barColor = clamped >= 60 ? 'bg-emerald-500' : clamped >= 40 ? 'bg-amber-500' : 'bg-rose-500';
                return (
                  <div className="h-1.5 w-full rounded-full bg-paper-elevated dark:bg-dark-elevated overflow-hidden">
                    <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${clamped}%` }} />
                  </div>
                );
              })()}
              <div className="flex items-center justify-between gap-2 text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
                <span>{t(lang, 'Ориентир для прозы: Флеш 55–80 · уровень 6–10')}</span>
              </div>
            </div>
          </div>
        )}

        {complexity && showComplexity && (
          <div className="card">
            <div className="text-sm font-semibold mb-2">{t(lang, 'Сложность')}</div>
            {metric('Богатство словаря', complexity.vocabularyRichness.toFixed(2))}
            {metric('Лексическая плотность', complexity.lexicalDensity.toFixed(2))}
            {metric('Существительные', `${Math.round(complexity.nounRatio * 100)}%`)}
            {metric('Глаголы', `${Math.round(complexity.verbRatio * 100)}%`)}
            {metric('Прилагательные', `${Math.round(complexity.adjectiveRatio * 100)}%`)}
            {metric('Наречия', `${Math.round(complexity.adverbRatio * 100)}%`)}
            {metric('Сложные слова', complexity.complexWords)}
            {metric('Пассивный залог', complexity.passiveVoiceCount)}
            {metric('Номинализации', complexity.nominalizationCount)}
          </div>
        )}

        {productivity && showProductivity && (
          <div className="card">
            <div className="text-sm font-semibold mb-2">{t(lang, 'Продуктивность')}</div>
            {metric('Всего слов', productivity.totalWords)}
            {metric('Время (мин)', productivity.totalTimeMinutes)}
            {metric('Сред. скорость', t(lang, '{wpm} сл/мин', { wpm: productivity.averageWpm.toFixed(0) }))}
            {metric('Серия дней', productivity.streak.currentDays)}
            {metric('Лучшая серия', productivity.streak.longestDays)}
            {metric('Сессий', productivity.streak.totalSessions)}
            {productivity.mostProductiveDay && metric('Продуктивный день', productivity.mostProductiveDay)}
            {metric('Продуктивный час', `${productivity.mostProductiveHour}:00`)}
            {currentProject.wordGoal > 0 && (() => {
              const words = flattenDocuments(currentProject.binder).reduce((s, n) => s + countWords(extractNodeProseText(n)), 0);
              const pct = Math.min(100, Math.round((words / currentProject.wordGoal) * 100));
              return (
                <div className="mt-3">
                  <div className="flex justify-between text-[11px] text-ink-secondary dark:text-dark-text-secondary mb-1">
                    <span>{t(lang, 'Цель рукописи')}</span>
                    <span>{formatNumber(lang, words)} / {formatNumber(lang, currentProject.wordGoal)} ({pct}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-paper-elevated dark:bg-dark-elevated overflow-hidden">
                    <div className="h-full bg-accent dark:bg-dark-accent transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Pacing + Word Cloud */}
        <div className="card">
          <div className="text-sm font-semibold mb-2">{t(lang, 'Ритм, диалоги и повторы')}</div>
          {metric(t(lang, 'Доля диалогов'), `${Math.round(pacing.dialogueRatio * 100)}%`)}
          {metric(t(lang, 'Средняя длина фразы'), `${pacing.avgSentenceWords.toFixed(1)} ${t(lang, 'сл.')}`)}
          <div className="mt-2">
            <div className="flex h-2 rounded-full overflow-hidden bg-paper-elevated dark:bg-dark-elevated mb-1.5">
              {pacing.shortPct > 0 && <div className="bg-emerald-500" style={{ width: `${pacing.shortPct}%` }} />}
              {pacing.mediumPct > 0 && <div className="bg-amber-500" style={{ width: `${pacing.mediumPct}%` }} />}
              {pacing.longPct > 0 && <div className="bg-rose-500" style={{ width: `${pacing.longPct}%` }} />}
            </div>
            <div className="flex justify-between text-[11px] text-ink-secondary dark:text-dark-text-secondary">
              <span>{t(lang, 'Короткие')}: {pacing.shortPct}%</span>
              <span>{t(lang, 'Средние')}: {pacing.mediumPct}%</span>
              <span>{t(lang, 'Длинные')}: {pacing.longPct}%</span>
            </div>
          </div>
          {pacing.topRepetitions.length > 0 && (
            <div className="mt-3 pt-2 border-t border-border-light dark:border-dark-border">
              <div className="text-[11px] text-ink-secondary dark:text-dark-text-secondary mb-1.5">{t(lang, 'Облако частых слов')}</div>
              <div className="flex flex-wrap items-baseline gap-1.5">
                {(() => {
                  const maxRep = Math.max(1, pacing.topRepetitions[0]?.count ?? 1);
                  return pacing.topRepetitions.slice(0, 18).map((r) => {
                    const size = 10 + Math.round((r.count / maxRep) * 8);
                    return (
                      <span
                        key={r.word}
                        style={{ fontSize: `${size}px` }}
                        className="px-1.5 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated text-ink dark:text-dark-text leading-tight"
                      >
                        {r.word} <span className="text-[10px] text-ink-tertiary">×{r.count}</span>
                      </span>
                    );
                  });
                })()}
              </div>
            </div>
          )}
        </div>

        {/* Sentence Length Histogram */}
        <div className="card">
          <div className="text-sm font-semibold mb-3 flex items-center gap-1.5">
            <BarChart3 className="w-4 h-4 text-accent dark:text-dark-accent" />
            <span>{t(lang, 'Гистограмма длины предложений')}</span>
          </div>
          <div className="flex items-end gap-2 h-28 pt-2">
            {visualMetrics.buckets.map((b) => {
              const hPct = Math.max(6, Math.round((b.count / visualMetrics.maxBucket) * 100));
              return (
                <div key={b.label} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                  <span className="text-[10px] text-ink-tertiary tabular-nums">{b.count}</span>
                  <div className="w-full rounded-t bg-accent/75 dark:bg-dark-accent/75 transition-all" style={{ height: `${hPct}%` }} />
                  <span className="text-[10px] text-ink-secondary">{b.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 14-Day Heatmap */}
        <div className="card">
          <div className="text-sm font-semibold mb-3 flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-orange-500" />
            <span>{t(lang, 'Активность за 14 дней')}</span>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {visualMetrics.heatmap.map((cell) => {
              const level = cell.words === 0 ? 0 : Math.min(4, Math.ceil((cell.words / visualMetrics.maxHeat) * 4));
              const bg =
                level === 0
                  ? 'bg-paper-elevated dark:bg-dark-elevated'
                  : level === 1
                    ? 'bg-emerald-500/25'
                    : level === 2
                      ? 'bg-emerald-500/50'
                      : level === 3
                        ? 'bg-emerald-500/75'
                        : 'bg-emerald-500 text-white';
              return (
                <div key={cell.day} title={`${cell.day}: ${cell.words}`} className={`rounded-md p-1.5 text-center ${bg}`}>
                  <div className="text-[9px] opacity-80">{cell.label}</div>
                  <div className="text-[10px] font-semibold tabular-nums">{cell.words > 0 ? cell.words : '—'}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Chapter Volume Comparison */}
        {visualMetrics.chapterBars.length > 0 && (
          <div className="card md:col-span-2">
            <div className="text-sm font-semibold mb-2">{t(lang, 'Объём по сценам и главам')}</div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto custom-scrollbar pr-1">
              {visualMetrics.chapterBars.map((b) => (
                <button
                  key={b.id}
                  onClick={() => { selectNode(b.doc); setView('editor'); }}
                  className="w-full text-left flex items-center gap-2 group hover:bg-paper-elevated/70 dark:hover:bg-dark-elevated/70 rounded px-1 py-0.5"
                >
                  <span className="text-xs w-36 truncate text-ink-secondary group-hover:text-accent">{b.title}</span>
                  <div className="flex-1 h-3 rounded-full bg-paper-elevated dark:bg-dark-elevated overflow-hidden">
                    <div
                      className="h-full bg-accent dark:bg-dark-accent rounded-full"
                      style={{ width: `${Math.max(2, Math.round((b.words / visualMetrics.maxChapterWords) * 100))}%` }}
                    />
                  </div>
                  <span className="text-[11px] tabular-nums text-ink-tertiary w-16 text-right">{b.words}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Character & Location Mention Chart */}
        {visualMetrics.entityCounts.length > 0 && (
          <div className="card">
            <div className="text-sm font-semibold mb-2 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-accent dark:text-dark-accent" />
              <span>{t(lang, 'Частота персонажей и мест')}</span>
            </div>
            <div className="space-y-1.5">
              {(() => {
                const maxC = Math.max(1, visualMetrics.entityCounts[0]?.count ?? 1);
                return visualMetrics.entityCounts.map((e) => (
                  <div key={e.name} className="flex items-center gap-2 text-xs">
                    <span className="w-24 truncate">{e.name}</span>
                    <div className="flex-1 h-2.5 rounded-full bg-paper-elevated dark:bg-dark-elevated overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${Math.max(4, Math.round((e.count / maxC) * 100))}%`, background: e.color }} />
                    </div>
                    <span className="text-[11px] tabular-nums text-ink-tertiary w-8 text-right">{e.count}</span>
                  </div>
                ));
              })()}
            </div>
          </div>
        )}
      </div>

      {/* Local Continuity & Story Canon Checker */}
      {continuity && (
        <div className="card mt-4 space-y-3" data-tutorial="continuity-checker">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold flex items-center gap-2">
              {continuity.issues.length > 0 ? (
                <AlertTriangle className="w-4 h-4 text-amber-500" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
              )}
              <span>{t(lang, 'Непрерывность и канон сюжета')}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className={`px-2 py-0.5 rounded-full font-medium ${continuity.issues.length > 0 ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300' : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'}`}>
                {continuity.issues.length > 0
                  ? `${t(lang, 'Противоречий')}: ${continuity.issues.length}`
                  : t(lang, 'Противоречий не найдено')}
              </span>
              {continuity.uncatalogued.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-accent/12 text-accent dark:text-dark-accent">
                  {t(lang, 'Новых имён')}: {continuity.uncatalogued.length}
                </span>
              )}
              {continuity.unusedCanon.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-paper-elevated dark:bg-dark-elevated text-ink-secondary">
                  {t(lang, 'Не упомянуто')}: {continuity.unusedCanon.length}
                </span>
              )}
            </div>
          </div>

          {continuity.issues.length > 0 && (
            <div className="space-y-2.5">
              {continuity.issues.map((iss) => (
                <div key={iss.id} className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/[0.04] space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-amber-700 dark:text-amber-300">
                      {iss.entity} · {t(lang, iss.attribute)}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 uppercase">
                      {iss.kind === 'trait-conflict'
                        ? t(lang, 'Внешность')
                        : iss.kind === 'timeline-death'
                          ? t(lang, 'Хронология')
                          : t(lang, 'Написание')}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                    {[iss.first, iss.second].map((p, idx) => (
                      <button
                        key={idx}
                        type="button"
                        disabled={!p.docId}
                        onClick={() => { if (p.docId) jumpTo(p.docId, p.offset, p.offset + p.length); }}
                        className={`text-left p-2 rounded-md border border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg space-y-1 transition-colors ${p.docId ? 'hover:border-accent cursor-pointer' : 'cursor-default opacity-85'}`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[11px]">
                          <span className="font-medium truncate">{t(lang, p.docTitle)}</span>
                          <span className="px-1.5 py-0.5 rounded bg-accent/12 text-accent dark:text-dark-accent text-[10px] shrink-0">
                            {p.value}
                          </span>
                        </div>
                        <div className="text-[11px] text-ink-secondary dark:text-dark-text-secondary line-clamp-2 italic">
                          «{p.quote}»
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {continuity.uncatalogued.length > 0 && (
            <div className="space-y-1.5 pt-1 border-t border-border-light/70 dark:border-dark-border/70">
              <div className="text-xs font-medium text-ink-secondary dark:text-dark-text-secondary">
                {t(lang, 'Частые имена в тексте (нет в «Исследованиях»)')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {continuity.uncatalogued.slice(0, 10).map((u) => (
                  <div
                    key={u.name}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => jumpTo(u.sampleDocId, u.sampleOffset, u.sampleOffset + u.name.length)}
                      className="font-medium hover:text-accent"
                      title={`${u.sampleDocTitle} (${u.count}×)`}
                    >
                      {u.name} <span className="text-[10px] text-ink-tertiary">×{u.count}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => addUncataloguedCharacter(u.name)}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-accent/12 text-accent dark:text-dark-accent hover:bg-accent/20 inline-flex items-center gap-0.5"
                      title={t(lang, 'Добавить как персонажа')}
                    >
                      <Plus className="w-2.5 h-2.5" /> {t(lang, 'Персонаж')}
                    </button>
                    <button
                      type="button"
                      onClick={() => addUncataloguedPlace(u.name)}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/15 text-ink-secondary inline-flex items-center gap-0.5"
                      title={t(lang, 'Добавить как локацию')}
                    >
                      <Plus className="w-2.5 h-2.5" /> {t(lang, 'Локация')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {continuity.presence.length > 0 && (
            <div className="space-y-1.5 pt-1 border-t border-border-light/70 dark:border-dark-border/70">
              <div className="text-xs font-medium text-ink-secondary dark:text-dark-text-secondary">
                {t(lang, 'Матрица присутствия в главах')}
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                {continuity.presence.slice(0, 12).map((ent) => (
                  <div
                    key={`${ent.kind}:${ent.id}`}
                    className="flex flex-wrap items-center gap-1.5 text-xs py-1 border-b border-border-light/50 dark:border-dark-border/50 last:border-0"
                  >
                    <span className="inline-flex items-center gap-1.5 w-36 shrink-0 truncate font-medium">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: ent.color }} />
                      <span className="truncate">{ent.name}</span>
                      <span className="text-[10px] text-ink-tertiary tabular-nums">({ent.totalMentions})</span>
                    </span>
                    <div className="flex flex-wrap gap-1 flex-1 min-w-0">
                      {ent.docMentions.slice(0, 10).map((dm) => (
                        <button
                          key={dm.docId}
                          type="button"
                          onClick={() => jumpTo(dm.docId, 0, 0)}
                          title={`${dm.docTitle}: ${dm.count}×`}
                          className="px-1.5 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/15 hover:text-accent dark:hover:text-dark-accent text-[10px] transition-colors truncate max-w-[140px]"
                        >
                          {dm.docTitle} <span className="opacity-70 tabular-nums">×{dm.count}</span>
                        </button>
                      ))}
                      {ent.docMentions.length > 10 && (
                        <span className="text-[10px] text-ink-tertiary px-1">+{ent.docMentions.length - 10}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {continuity.unusedCanon.length > 0 && (
            <div className="space-y-1 pt-1 border-t border-border-light/70 dark:border-dark-border/70">
              <div className="text-xs font-medium text-ink-secondary dark:text-dark-text-secondary">
                {t(lang, 'Карточки «Исследований» без упоминаний в рукописи')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {continuity.unusedCanon.slice(0, 14).map((u) => (
                  <span
                    key={`${u.kind}:${u.id}`}
                    className="text-[11px] px-2 py-0.5 rounded-full bg-paper-elevated dark:bg-dark-elevated text-ink-secondary"
                  >
                    {u.name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Filterable Style Issues with Dismiss */}
      {style && style.issues.length > 0 && (() => {
        const issueKey = (iss: StyleReport['issues'][number]) => `${iss.rule}:${iss.start}:${iss.end}:${iss.message}`;
        const filteredIssues = style.issues.filter((iss) => {
          if (dismissedIssues.has(issueKey(iss))) return false;
          if (issueSeverity !== 'all' && iss.severity !== issueSeverity) return false;
          if (issueQuery.trim()) {
            const hay = `${ruleLabels[iss.rule] || iss.rule} ${iss.message} ${iss.suggestion}`.toLowerCase();
            if (!hay.includes(issueQuery.trim().toLowerCase())) return false;
          }
          return true;
        });
        return (
          <div className="card mt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="text-sm font-semibold">{t(lang, 'Замечания')} ({filteredIssues.length}/{style.issues.length})</div>
              <div className="flex items-center gap-1.5 flex-wrap text-xs">
                {(['all', 'grammar', 'style', 'note'] as const).map((sev) => (
                  <button
                    key={sev}
                    onClick={() => setIssueSeverity(sev)}
                    className={`px-2 py-0.5 rounded ${issueSeverity === sev ? 'bg-accent/15 text-accent dark:text-dark-accent font-medium' : 'bg-paper-elevated dark:bg-dark-elevated'}`}
                  >
                    {sev === 'all' ? t(lang, 'Все') : sev === 'grammar' ? t(lang, 'Грамматика') : sev === 'style' ? t(lang, 'Стиль') : t(lang, 'Заметки')}
                  </button>
                ))}
                <input value={issueQuery} onChange={(e) => setIssueQuery(e.target.value)} placeholder={t(lang, 'Фильтр...')} className="input text-xs py-0.5 w-32" />
              </div>
            </div>
            <div className="space-y-1 max-h-96 overflow-auto custom-scrollbar">
              {filteredIssues.slice(0, 200).map((iss, i) => {
                const key = issueKey(iss);
                const sev = iss.severity === 'grammar' ? 'bg-red-500' : iss.severity === 'style' ? 'bg-orange-500' : 'bg-blue-500';
                const canJump = scope === 'node' && !!currentNode;
                return (
                  <div key={`${key}:${i}`} className="flex items-start gap-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated px-2 py-1">
                    <button
                      onClick={() => { if (canJump && currentNode) jumpTo(currentNode.id, iss.start, iss.end); }}
                      className={`flex-1 text-left text-xs flex gap-2 items-start ${canJump ? 'cursor-pointer' : 'cursor-default'}`}
                    >
                      <span className={`mt-1 w-2 h-2 rounded-full flex-shrink-0 ${sev}`} />
                      <span className="flex-1">
                        <span className="font-medium">{t(lang, ruleLabels[iss.rule] || iss.rule)}</span>
                        <span className="text-ink-secondary dark:text-dark-text-secondary"> — {trBackend(lang, iss.message)}</span>
                        {ruleHint[iss.rule] && <span className="block text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, ruleHint[iss.rule])}</span>}
                        {iss.suggestion && <span className="block text-[11px] text-accent dark:text-dark-accent">{t(lang, 'Совет:')} {trBackend(lang, iss.suggestion)}</span>}
                      </span>
                      {canJump && <Crosshair className="w-3 h-3 text-ink-tertiary flex-shrink-0 mt-0.5" />}
                    </button>
                    <button
                      onClick={() => setDismissedIssues((s) => new Set(s).add(key))}
                      title={t(lang, 'Скрыть замечание')}
                      className="p-1 text-ink-tertiary hover:text-ink dark:hover:text-dark-text"
                    >
                      <EyeOff className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
