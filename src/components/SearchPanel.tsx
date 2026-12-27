import { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { X, Search, FileText, Replace, ChevronDown, ChevronRight, AlertCircle } from 'lucide-react';
import { useStore } from '../store/useStore';
import type { Node, Project } from '../types';
import { flattenDocuments, displayTitle } from '../utils/nodes';
import { t, trBackend } from '../i18n';
import { showAlert, showConfirm } from '../utils/dialog';
import { rustBridge } from '../core/RustBridge';

interface SearchPanelProps {
  onClose: () => void;
}

interface HitDetail {
  field: 'content' | 'title' | 'synopsis' | 'notes';
  position: number;
  length: number;
  before: string;
  match: string;
  after: string;
}

interface SearchResult {
  node: Node;
  matches: number;
  hits: HitDetail[];
}

const RECENT_KEY = 'ketharune.recentSearches.v1';

export function SearchPanel({ onClose }: SearchPanelProps) {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [regexError, setRegexError] = useState<string | null>(null);
  const [expandedDocs, setExpandedDocs] = useState<Set<string>>(new Set());
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [recent, setRecent] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { return []; }
  });

  const currentProject = useStore((s) => s.currentProject);
  const selectNode = useStore((s) => s.selectNode);
  const updateNode = useStore((s) => s.updateNode);
  const searchCase = useStore((s) => s.searchCase);
  const searchRegex = useStore((s) => s.searchRegex);
  const searchWhole = useStore((s) => s.searchWhole);
  const setView = useStore((s) => s.setView);
  const jumpTo = useStore((s) => s.jumpTo);
  const updateProject = useStore((s) => s.updateProject);
  const lang = useStore((s) => s.language);

  const [caseSensitive, setCaseSensitive] = useState(searchCase);
  const [wholeWord, setWholeWord] = useState(searchWhole);
  const [regex, setRegex] = useState(searchRegex);
  const [searchContent, setSearchContent] = useState(true);
  const [searchTitles, setSearchTitles] = useState(true);
  const [searchSynopses, setSearchSynopses] = useState(true);
  const [searchNotes, setSearchNotes] = useState(true);

  const buildQuery = () => ({
    text: query,
    caseSensitive,
    wholeWord,
    regex,
    searchContent,
    searchTitles,
    searchNotes,
    searchSynopses,
    searchComments: false,
  });

  const saveRecent = (q: string) => {
    const trimmed = q.trim();
    if (trimmed.length < 2) return;
    const next = [trimmed, ...recent.filter((r) => r !== trimmed)].slice(0, 8);
    setRecent(next);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };

  useEffect(() => {
    const q = query.trim();
    if (!q || !currentProject) {
      setResults([]);
      setRegexError(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      const docs = flattenDocuments(currentProject.binder);
      let re: RegExp | null = null;
      if (regex || wholeWord) {
        try {
          const esc = regex ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          // Unicode-safe word boundary works for Russian Cyrillic + Latin!
          const pat = wholeWord ? `(?<![\\p{L}\\p{N}_])(?:${esc})(?![\\p{L}\\p{N}_])` : esc;
          re = new RegExp(pat, caseSensitive ? 'gu' : 'giu');
          setRegexError(null);
        } catch (err) {
          setResults([]);
          setRegexError(err instanceof Error ? err.message : String(err));
          return;
        }
      } else {
        setRegexError(null);
      }

      const runLocalJsSearch = () => {
        const needle = caseSensitive ? q : q.toLowerCase();
        const mapped: SearchResult[] = [];
        const MAX_RESULTS = 200;

        for (let i = 0; i < docs.length && mapped.length < MAX_RESULTS; i++) {
          const node = docs[i];
          const fields: Array<{ name: HitDetail['field']; text: string }> = [];
          if (searchContent && node.mediaKind !== 'artboard') fields.push({ name: 'content', text: node.content });
          if (searchTitles) fields.push({ name: 'title', text: displayTitle(node, lang) });
          if (searchSynopses) fields.push({ name: 'synopsis', text: node.synopsis });
          if (searchNotes) fields.push({ name: 'notes', text: node.notes });

          let total = 0;
          const hits: HitDetail[] = [];

          const pushHit = (field: HitDetail['field'], hay: string, index: number, len: number) => {
            if (hits.length < 15) {
              const s0 = Math.max(0, index - 30);
              const s1 = Math.min(hay.length, index + len + 45);
              hits.push({
                field,
                position: field === 'content' ? index : 0,
                length: field === 'content' ? len : 0,
                before: (s0 > 0 ? '…' : '') + hay.slice(s0, index).replace(/\s+/g, ' '),
                match: hay.slice(index, index + len),
                after: hay.slice(index + len, s1).replace(/\s+/g, ' ') + (s1 < hay.length ? '…' : ''),
              });
            }
          };

          for (let f = 0; f < fields.length; f++) {
            const { name, text: hay } = fields[f];
            if (!hay) continue;
            if (re) {
              re.lastIndex = 0;
              let m: RegExpExecArray | null;
              while ((m = re.exec(hay))) {
                if (m[0].length === 0) { re.lastIndex++; continue; }
                pushHit(name, hay, m.index, m[0].length);
                total++;
                if (total >= 500) break;
              }
            } else {
              const cmp = caseSensitive ? hay : hay.toLowerCase();
              let pos = 0;
              while (pos <= cmp.length - needle.length) {
                const idx = cmp.indexOf(needle, pos);
                if (idx < 0) break;
                pushHit(name, hay, idx, needle.length);
                total++;
                pos = idx + Math.max(1, needle.length);
                if (total >= 500) break;
              }
            }
          }
          if (total > 0) mapped.push({ node, matches: total, hits });
        }
        if (!cancelled) {
          setResults(mapped);
          setSelectedIdx(0);
        }
      };

      // Fast native multi-core Rust + AVX2 ASM search on Tauri desktop!
      if (rustBridge.isAvailable()) {
        type NativeMatch = { field: string; snippet: string; position: number; length: number };
        type NativeHit = { nodeId: string; nodeTitle: string; matches: NativeMatch[]; score: number };
        const byId = new Map<string, Node>();
        for (let i = 0; i < docs.length; i++) byId.set(docs[i].id, docs[i]);

        void rustBridge
          .searchProjectNative<NativeHit[]>(currentProject, {
            text: q,
            caseSensitive,
            wholeWord,
            regex,
            searchContent,
            searchTitles,
            searchNotes,
            searchSynopses,
            searchComments: false,
          })
          .then((nativeHits) => {
            if (cancelled) return;
            if (!nativeHits) {
              runLocalJsSearch();
              return;
            }
            const mapped: SearchResult[] = [];
            for (let i = 0; i < nativeHits.length && mapped.length < 200; i++) {
              const nh = nativeHits[i];
              const node = byId.get(nh.nodeId);
              if (!node) continue;
              const hits: HitDetail[] = nh.matches.slice(0, 15).map((m) => {
                const field = (m.field === 'title' || m.field === 'synopsis' || m.field === 'notes'
                  ? m.field
                  : 'content') as HitDetail['field'];
                const hay =
                  field === 'content'
                    ? node.content
                    : field === 'title'
                      ? displayTitle(node, lang)
                      : field === 'synopsis'
                        ? node.synopsis
                        : node.notes;
                const idx = Math.max(0, Math.min(hay.length, m.position));
                const len = Math.max(0, Math.min(hay.length - idx, m.length));
                const s0 = Math.max(0, idx - 30);
                const s1 = Math.min(hay.length, idx + len + 45);
                return {
                  field,
                  position: field === 'content' ? idx : 0,
                  length: field === 'content' ? len : 0,
                  before: (s0 > 0 ? '…' : '') + hay.slice(s0, idx).replace(/\s+/g, ' '),
                  match: hay.slice(idx, idx + len) || m.snippet,
                  after: hay.slice(idx + len, s1).replace(/\s+/g, ' ') + (s1 < hay.length ? '…' : ''),
                };
              });
              mapped.push({ node, matches: nh.matches.length, hits });
            }
            setResults(mapped);
            setSelectedIdx(0);
          });
        return;
      }

      runLocalJsSearch();
    }, 120);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [query, currentProject, caseSensitive, regex, wholeWord, searchContent, searchTitles, searchSynopses, searchNotes, lang]);

  const jumpToHit = (node: Node, hit: HitDetail) => {
    saveRecent(query);
    selectNode(node);
    setView('editor');
    jumpTo(node.id, hit.position, hit.position + hit.length);
    onClose();
  };

  const replaceInSingleDoc = (node: Node) => {
    const q = query.trim();
    if (!q) return;
    try {
      const esc = regex ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pat = wholeWord ? `(?<![\\p{L}\\p{N}_])(?:${esc})(?![\\p{L}\\p{N}_])` : esc;
      const re = new RegExp(pat, caseSensitive ? 'gu' : 'giu');
      updateNode(node.id, { content: node.content.replace(re, () => replacement) });
    } catch { /* handled */ }
  };

  const totalMatches = results.reduce((sum, r) => sum + r.matches, 0);

  const replaceAll = async () => {
    if (!currentProject || !query.trim() || regexError) return;
    if (totalMatches > 0) {
      const ok = await showConfirm(
        t(lang, 'Все совпадения ({count}) будут заменены без возможности отмены.', { count: totalMatches }),
        t(lang, 'Заменить все ({count})?', { count: totalMatches }),
        { danger: true, confirmLabel: t(lang, 'Заменить всё') },
      );
      if (!ok) return;
    }
    try {
      saveRecent(query);
      const [proj, count] = await invoke<[Project, number]>('find_and_replace_in_project', {
        project: currentProject,
        query: buildQuery(),
        replacement,
      });
      updateProject({ binder: proj.binder });
      setResults([]);
      if (count === 0) void showAlert(t(lang, 'Совпадений не найдено'));
      else void showAlert(t(lang, 'Заменено совпадений: {count}', { count }));
    } catch (e) {
      void showAlert(t(lang, 'Ошибка замены: {error}', { error: trBackend(lang, String(e)) }));
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedDocs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-start justify-center pt-14 z-50 px-3"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="keth-modal bg-paper dark:bg-dark-bg w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden">
        <div className="p-3.5 border-b border-border-light dark:border-dark-border flex items-center gap-2.5">
          <Search className="w-5 h-5 text-accent dark:text-dark-accent flex-shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' && results.length > 0) {
                e.preventDefault();
                setSelectedIdx((i) => Math.min(results.length - 1, i + 1));
              } else if (e.key === 'ArrowUp' && results.length > 0) {
                e.preventDefault();
                setSelectedIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && results[selectedIdx]?.hits[0]) {
                e.preventDefault();
                jumpToHit(results[selectedIdx].node, results[selectedIdx].hits[0]);
              } else if (e.key === 'Escape') {
                onClose();
              }
            }}
            placeholder={t(lang, 'Искать в проекте...')}
            className="flex-1 bg-transparent border-none outline-none text-base min-w-0"
            autoFocus
          />
          <button type="button" onClick={() => setCaseSensitive((v) => !v)} className={`px-1.5 py-0.5 rounded text-xs font-mono ${caseSensitive ? 'bg-accent text-white' : 'bg-paper-elevated dark:bg-dark-elevated'}`} title={t(lang, 'Учитывать регистр')}>Aa</button>
          <button type="button" onClick={() => setWholeWord((v) => !v)} className={`px-1.5 py-0.5 rounded text-xs font-mono ${wholeWord ? 'bg-accent text-white' : 'bg-paper-elevated dark:bg-dark-elevated'}`} title={t(lang, 'Точное слово')}>W</button>
          <button type="button" onClick={() => setRegex((v) => !v)} className={`px-1.5 py-0.5 rounded text-xs font-mono ${regex ? 'bg-accent text-white' : 'bg-paper-elevated dark:bg-dark-elevated'}`} title={t(lang, 'Регулярное выражение')}>.*</button>
          <button onClick={onClose} className="p-1.5 hover:bg-paper-elevated dark:hover:bg-dark-elevated rounded-lg"><X className="w-4 h-4" /></button>
        </div>

        {/* Replace & Field Scope Row */}
        <div className="p-3 border-b border-border-light dark:border-dark-border space-y-2 bg-paper-surface/50 dark:bg-dark-surface/50">
          <div className="flex items-center gap-2">
            <Replace className="w-4 h-4 text-ink-secondary" />
            <input value={replacement} onChange={(e) => setReplacement(e.target.value)} placeholder={t(lang, 'Заменить на...')} className="input text-xs flex-1 py-1.5" />
            <button onClick={replaceAll} disabled={!query.trim() || Boolean(regexError)} className="btn btn-secondary text-xs py-1.5 disabled:opacity-40">
              {t(lang, 'Заменить всё')}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-secondary">
            <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={searchContent} onChange={(e) => setSearchContent(e.target.checked)} className="accent-accent" /> {t(lang, 'Текст')}</label>
            <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={searchTitles} onChange={(e) => setSearchTitles(e.target.checked)} className="accent-accent" /> {t(lang, 'Заголовки')}</label>
            <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={searchSynopses} onChange={(e) => setSearchSynopses(e.target.checked)} className="accent-accent" /> {t(lang, 'Синопсисы')}</label>
            <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={searchNotes} onChange={(e) => setSearchNotes(e.target.checked)} className="accent-accent" /> {t(lang, 'Заметки')}</label>
          </div>
          {regexError && (
            <div className="flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{t(lang, 'Ошибка Regex')}: {regexError}</span>
            </div>
          )}
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {!query.trim() ? (
            <div className="p-6 text-center text-ink-secondary space-y-3">
              <Search className="w-10 h-10 mx-auto opacity-40" />
              <p className="text-sm">{t(lang, 'Введите запрос для поиска')}</p>
              {recent.length > 0 && (
                <div className="flex flex-wrap justify-center gap-1.5 pt-2">
                  {recent.map((r) => (
                    <button key={r} onClick={() => setQuery(r)} className="text-xs px-2.5 py-1 rounded-full bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/15">
                      {r}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : results.length === 0 ? (
            <div className="p-8 text-center text-ink-secondary text-sm">{t(lang, 'Ничего не найдено')}</div>
          ) : (
            <div className="p-2 space-y-1.5">
              {results.map((result, index) => {
                const expanded = expandedDocs.has(result.node.id);
                const visibleHits = expanded ? result.hits : result.hits.slice(0, 1);
                return (
                  <div
                    key={result.node.id}
                    className={`p-3 rounded-lg border transition-colors ${index === selectedIdx ? 'border-accent/40 bg-accent/5' : 'border-border-light/60 dark:border-dark-border/60 hover:bg-paper-elevated/60 dark:hover:bg-dark-elevated/60'}`}
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      {result.hits.length > 1 && (
                        <button onClick={() => toggleExpand(result.node.id)} className="p-0.5 rounded hover:bg-paper dark:hover:bg-dark-bg">
                          {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                        </button>
                      )}
                      <FileText className="w-3.5 h-3.5 text-accent dark:text-dark-accent shrink-0" />
                      <span className="font-medium text-sm truncate flex-1" data-i18n-ignore>{displayTitle(result.node, lang)}</span>
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated text-ink-tertiary">
                        {result.matches}
                      </span>
                      {searchContent && (
                        <button
                          onClick={() => replaceInSingleDoc(result.node)}
                          className="text-[11px] px-2 py-0.5 rounded bg-accent/15 text-accent dark:text-dark-accent hover:bg-accent/25"
                        >
                          {t(lang, 'Заменить здесь')}
                        </button>
                      )}
                    </div>
                    <div className="space-y-1 pl-5">
                      {visibleHits.map((h, hi) => (
                        <button
                          key={hi}
                          onClick={() => jumpToHit(result.node, h)}
                          className="block w-full text-left text-xs text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text py-0.5"
                        >
                          {h.before}
                          <mark className="bg-amber-300/60 dark:bg-amber-500/40 text-ink dark:text-dark-text rounded px-0.5 font-medium">
                            {h.match}
                          </mark>
                          {replacement !== '' && (
                            <span className="ml-1 px-1 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-medium">
                              → {replacement}
                            </span>
                          )}
                          {h.after}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-3 border-t border-border-light dark:border-dark-border text-xs text-ink-tertiary flex justify-between">
          <span>{results.length > 0 ? `${t(lang, 'Найдено:')} ${results.length} · ${t(lang, 'Всего совпадений:')} ${totalMatches}` : '↑↓ / Enter / Esc'}</span>
        </div>
      </div>
    </div>
  );
}
