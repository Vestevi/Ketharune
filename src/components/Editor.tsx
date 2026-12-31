import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useStore } from '../store/useStore';
import { X, Search, Type, BarChart3, Sparkles, Trash2, Printer, ChevronUp, ChevronDown, Loader2, Bold, Italic, Heading1, Heading2, Heading3, Quote, List, Minus, Link2, Wand2, Eye, Volume2, Square, Columns, MessageSquarePlus, Headphones, Highlighter, FileText, SpellCheck, Strikethrough, CheckSquare, Table, Scissors, ListTree, GitCompare, Settings, Copy, Info, Lightbulb, AlertTriangle, Check, CaseSensitive, BookOpen, Undo2, Redo2, ClipboardPaste, Code } from 'lucide-react';
import { ConfirmDeleteButton } from './ConfirmDeleteButton';
import { AmbientSoundControls, useAmbientState, useMusicPlayerState } from './AmbientSoundPopover';
import { ProofreadingPopover } from './ProofreadingPopover';
import { SlashCommandMenu, filterSlashCommands, type SlashCommandItem } from './SlashCommandMenu';
import {
  addWordToPersonalDictionary,
  extractProjectWhitelist,
  loadPersonalDictionary,
  removeWordFromPersonalDictionary,
  type SpellProfile,
} from '../utils/spellcheckPro';
import { CrystalTabRail } from './CrystalTabRail';
import type { StyleReport } from '../types';
import { countWords, displayTitle, displayTitleStr, findNodeInTree, flattenDocuments, nodeOwnWordCount, uid } from '../utils/nodes';
import {
  renderMarkdownBlocks,
  extractActiveWikiQuery,
  extractActiveSlashQuery,
  extractHeadings,
  toggleCheckboxAtLine,
  smartTypograph,
  transformCase,
  type InlineToken,
  type MarkdownBlock,
  type CalloutVariant,
} from '../utils/markdown';
import { computeWordDiff } from '../utils/wordDiff';
import { normalizeTitle } from '../utils/graph';
import {
  deleteCurrentLines,
  duplicateSelectionOrLine,
  indentLines,
  insertLineRelative,
  moveLines,
  selectWordAtCursor,
  toggleHeadingLevel,
} from '../utils/textHotkeys';
import { aiChat, buildConfig, isAiConfigured } from '../utils/ai';
import { t, trBackend } from '../i18n';
import { showAlert } from '../utils/dialog';
import { checkGrammar, type GrammarIssue } from '../utils/grammarEngine';
import { getFontFamilyCss } from '../utils/fonts';
import { UniversalFileViewer } from './UniversalFileViewer';
import { ArtboardEditor } from './ArtboardEditor';
import { COMMON_DOC_EXTENSIONS, classifyExtension, displayFileName, getNodeFileExt, isBinaryMediaNode, isRawCodeOrDataNode } from '../utils/fileTypes';
import { isArtboardNode } from '../utils/artboardModel';
import { findVectorAsset } from '../utils/bookOrnaments';
import {
  contextMenuManager,
  copyTextToClipboard,
  readTextFromClipboard,
  type ContextMenuItem,
} from '../core/ContextMenuManager';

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

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function Editor() {
  const currentNode = useStore((s) => s.currentNode);
  const updateNode = useStore((s) => s.updateNode);
  const focusMode = useStore((s) => s.focusMode);
  const toggleFocusMode = useStore((s) => s.toggleFocusMode);
  const editorFont = useStore((s) => s.editorFont);
  const editorFontSize = useStore((s) => s.editorFontSize);
  const typewriter = useStore((s) => s.typewriter);
  const toggleTypewriter = useStore((s) => s.toggleTypewriter);
  const lineHeight = useStore((s) => s.lineHeight);
  const contentWidth = useStore((s) => s.contentWidth);
  const spellcheck = useStore((s) => s.spellcheck);
  const analysisCreative = useStore((s) => s.analysisCreative);
  const analysisScripted = useStore((s) => s.analysisScripted);
  const useGrammarEngine = useStore((s) => s.useGrammarEngine);
  const analysisLanguage = useStore((s) => s.analysisLanguage);
  const aiBaseUrl = useStore((s) => s.aiBaseUrl);
  const aiApiKey = useStore((s) => s.aiApiKey);
  const aiModel = useStore((s) => s.aiModel);
  const jumpTo = useStore((s) => s.jumpTo);
  const setView = useStore((s) => s.setView);
  const pendingJump = useStore((s) => s.pendingJump);
  const clearJump = useStore((s) => s.clearJump);
  const projectId = useStore((s) => s.currentProject?.id ?? null);
  const binderStructureVersion = useStore((s) => s.binderStructureVersion);
  const selectNode = useStore((s) => s.selectNode);
  const setEditorSelection = useStore((s) => s.setEditorSelection);
  const editorSelection = useStore((s) => s.editorSelection);
  const splitDocId = useStore((s) => s.splitDocId);
  const setSplitDocId = useStore((s) => s.setSplitDocId);
  const openTabIds = useStore((s) => s.openTabIds);
  const openDocTab = useStore((s) => s.openDocTab);
  const closeDocTab = useStore((s) => s.closeDocTab);
  const splitNodeAtOffset = useStore((s) => s.splitNodeAtOffset);
  const openSettings = useStore((s) => s.openSettings);
  const lang = useStore((s) => s.language);
  const ambientState = useAmbientState();
  const ambientActive = !ambientState.muted && Object.values(ambientState.volumes).some((v) => v > 0.01);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);
  const ambientRef = useRef<HTMLDivElement>(null);
  const grammarRef = useRef<HTMLDivElement>(null);
  const caseMenuRef = useRef<HTMLDivElement>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  // Detect virtual keyboard height via visualViewport
  useEffect(() => {
    if (!window.visualViewport) return;
    const vv = window.visualViewport;
    const onResize = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      setKeyboardHeight(kb > 100 ? kb : 0);
    };
    vv.addEventListener('resize', onResize);
    vv.addEventListener('scroll', onResize);
    onResize();
    return () => {
      vv.removeEventListener('resize', onResize);
      vv.removeEventListener('scroll', onResize);
    };
  }, []);

  const [findOpen, setFindOpen] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [findCase, setFindCase] = useState(false);
  const [findWhole, setFindWhole] = useState(false);
  const [findRegex, setFindRegex] = useState(false);
  const [matchIdx, setMatchIdx] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState<'edit' | 'split' | 'read'>('edit');
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [trackBaseline, setTrackBaseline] = useState<{ nodeId: string; text: string } | null>(null);
  const [caseMenuOpen, setCaseMenuOpen] = useState(false);
  const [slashQuery, setSlashQuery] = useState<{ query: string; start: number } | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const [copiedCodeIdx, setCopiedCodeIdx] = useState<string | null>(null);
  const [styleHighlightOpen, setStyleHighlightOpen] = useState(false);
  const [ambientOpen, setAmbientOpen] = useState(false);
  const [grammarOpen, setGrammarOpen] = useState(false);
  const [commentDraft, setCommentDraft] = useState<{ quote: string; body: string } | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [wikiQuery, setWikiQuery] = useState<{ query: string; start: number } | null>(null);
  const [wikiIndex, setWikiIndex] = useState(0);
  const [score, setScore] = useState<number | null>(null);
  const [styleOpen, setStyleOpen] = useState(false);
  const [issues, setIssues] = useState<GrammarIssue[]>([]);
  const [ltBusy, setLtBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [spellProfile, setSpellProfile] = useState<SpellProfile>(() => {
    try {
      const saved = localStorage.getItem('ketharune.spell.profile');
      if (saved === 'strict' || saved === 'standard' || saved === 'literary' || saved === 'orthography') return saved;
    } catch { /* ignore */ }
    return 'standard';
  });
  const [restoreYo, setRestoreYo] = useState<boolean>(() => {
    try { return localStorage.getItem('ketharune.spell.yo') === '1'; } catch { return false; }
  });
  const [personalDict, setPersonalDict] = useState<string[]>(() => loadPersonalDictionary());
  const [ignoredWords, setIgnoredWords] = useState<string[]>([]);
  const [spellTick, setSpellTick] = useState(0);
  const [hoverPreview, setHoverPreview] = useState<{ x: number; y: number; doc: NonNullable<typeof currentNode> } | null>(null);
  const musicState = useMusicPlayerState();

  // Reliable per-document Undo/Redo stack (guarantees Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y everywhere in the editor)
  const docHistRef = useRef<Map<string, { past: Array<{ text: string; start: number; end: number }>; future: Array<{ text: string; start: number; end: number }>; lastTs: number }>>(new Map());
  const getDocHist = (docId: string) => {
    let h = docHistRef.current.get(docId);
    if (!h) {
      h = { past: [], future: [], lastTs: 0 };
      docHistRef.current.set(docId, h);
    }
    return h;
  };
  const pushDocSnapshot = (docId: string, text: string, start: number, end: number, forcePush = false) => {
    const h = getDocHist(docId);
    const now = Date.now();
    const top = h.past[h.past.length - 1];
    if (top && top.text === text) return;
    if (forcePush || !top || now - h.lastTs > 650) {
      h.past.push({ text, start, end });
      if (h.past.length > 140) h.past.shift();
      h.lastTs = now;
    }
    h.future = [];
  };
  const applyTextEditResult = (docId: string, nextText: string, selStart: number, selEnd: number) => {
    const ta = textareaRef.current;
    const prevText = ta ? ta.value : (useStore.getState().currentNode?.content ?? '');
    const prevS = ta ? ta.selectionStart : selStart;
    const prevE = ta ? ta.selectionEnd : selEnd;
    pushDocSnapshot(docId, prevText, prevS, prevE, true);
    updateNode(docId, { content: nextText });
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(selStart, selEnd);
    });
  };

  const aiReady = isAiConfigured({ aiBaseUrl, aiApiKey, aiModel });

  // Key on binderStructureVersion + projectId so typing content NEVER rebuilds the 20,000-doc map!
  const allDocs = useMemo(() => {
    void binderStructureVersion;
    void projectId;
    const b = useStore.getState().currentProject?.binder;
    return b ? flattenDocuments(b) : [];
  }, [binderStructureVersion, projectId]);

  const docByNormTitle = useMemo(() => {
    const map = new Map<string, (typeof allDocs)[number]>();
    for (let i = 0; i < allDocs.length; i++) {
      const d = allDocs[i];
      map.set(normalizeTitle(displayTitle(d, lang)), d);
      map.set(normalizeTitle(displayTitleStr(d.title, lang)), d);
    }
    return map;
  }, [allDocs, lang]);

  const wikiMatches = useMemo(() => {
    if (!wikiQuery || !currentNode) return [];
    const q = wikiQuery.query.trim().toLowerCase();
    return allDocs
      .filter((d) => d.id !== currentNode.id)
      .filter((d) => !q || displayTitle(d, lang).toLowerCase().includes(q))
      .slice(0, 8);
  }, [wikiQuery, allDocs, currentNode, lang]);

  const isArtboard = isArtboardNode(currentNode);
  const deferredDocContent = useDeferredValue(isArtboard ? '' : (currentNode?.content ?? ''));
  const isDocNode = currentNode?.kind === 'document' && !isArtboard;
  const words = useMemo(() => (isDocNode ? countWords(deferredDocContent) : 0), [isDocNode, deferredDocContent]);

  const previewBlocks = useMemo(
    () => (previewOpen && isDocNode ? renderMarkdownBlocks(deferredDocContent) : []),
    [previewOpen, isDocNode, deferredDocContent],
  );

  const splitDoc = useStore((s) =>
    s.splitDocId && s.currentProject ? findNodeInTree(s.currentProject.binder, s.splitDocId) : null,
  );

  useEffect(() => {
    if (!ambientOpen && !grammarOpen && !caseMenuOpen) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as globalThis.Node | null;
      if (ambientOpen && ambientRef.current && target && !ambientRef.current.contains(target)) {
        setAmbientOpen(false);
      }
      if (grammarOpen && grammarRef.current && target && !grammarRef.current.contains(target)) {
        setGrammarOpen(false);
      }
      if (caseMenuOpen && caseMenuRef.current && target && !caseMenuRef.current.contains(target)) {
        setCaseMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAmbientOpen(false);
        setGrammarOpen(false);
        setCaseMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [ambientOpen, grammarOpen, caseMenuOpen]);

  const folderDocs = useMemo(() => {
    if (!currentNode || currentNode.kind !== 'folder') return [];
    return flattenDocuments(currentNode.children);
  }, [currentNode]);

  const styleHighlightAnalysis = useMemo(() => {
    if (!styleHighlightOpen || !isDocNode) return null;
    const CLICHE_RE = /(?<![\p{L}\p{N}_])(очень|крайне|буквально|данный|является|осуществлять|в рамках|на самом деле|как бы|максимально|весьма|довольно|собственно|really|very|literally|actually|just|basically)(?![\p{L}\p{N}_])/giu;
    const content = deferredDocContent;
    const paragraphs = content.split('\n');
    let hardCount = 0;
    let veryHardCount = 0;
    let weakCount = 0;
    let cursor = 0;
    const parsed = paragraphs.map((p) => {
      const pStart = cursor;
      cursor += p.length + 1;
      if (!p.trim()) {
        return {
          empty: true as const,
          sentences: [] as Array<{
            text: string;
            start: number;
            end: number;
            level: 'ok' | 'hard' | 'veryHard';
            weakHits: string[];
            parts: Array<{ text: string; weak: boolean }>;
          }>,
        };
      }
      let sCursor = pStart;
      const sentences = (p.match(/[^.!?…]+[.!?…]*\s*/g) ?? [p]).map((s) => {
        const sStart = sCursor;
        const sEnd = sCursor + s.length;
        sCursor = sEnd;
        const w = countWords(s);
        const matches = Array.from(s.matchAll(CLICHE_RE));
        const weakHits = matches.map((m) => m[0]);
        weakCount += weakHits.length;
        const parts: Array<{ text: string; weak: boolean }> = [];
        let last = 0;
        for (const m of matches) {
          const idx = m.index ?? 0;
          if (idx > last) parts.push({ text: s.slice(last, idx), weak: false });
          parts.push({ text: m[0], weak: true });
          last = idx + m[0].length;
        }
        if (last < s.length) parts.push({ text: s.slice(last), weak: false });
        const level = w >= 28 ? 'veryHard' : w >= 19 ? 'hard' : 'ok';
        if (level === 'veryHard') veryHardCount++;
        else if (level === 'hard') hardCount++;
        return { text: s, start: sStart, end: sEnd, level: level as 'ok' | 'hard' | 'veryHard', weakHits, parts };
      });
      return { empty: false as const, sentences };
    });
    return { paragraphs: parsed, hardCount, veryHardCount, weakCount };
  }, [styleHighlightOpen, isDocNode, deferredDocContent]);

  const matchState = useMemo<{ ranges: Array<{ start: number; end: number }>; regexError: string | null }>(() => {
    const content = isArtboard ? '' : currentNode?.content;
    if (!findText || !content) return { ranges: [], regexError: null };
    if (findRegex || findWhole) {
      try {
        const flags = findCase ? 'gu' : 'giu';
        const core = findRegex ? findText : escapeRegExp(findText);
        const pattern = findWhole ? `(?<![\\p{L}\\p{N}_])(?:${core})(?![\\p{L}\\p{N}_])` : core;
        const re = new RegExp(pattern, flags);
        const ranges: Array<{ start: number; end: number }> = [];
        let m: RegExpExecArray | null;
        while ((m = re.exec(content))) {
          if (m[0].length === 0) {
            re.lastIndex += 1;
            continue;
          }
          ranges.push({ start: m.index, end: m.index + m[0].length });
          if (ranges.length >= 5000) break;
        }
        return { ranges, regexError: null };
      } catch (e) {
        return { ranges: [], regexError: e instanceof Error ? e.message : String(e) };
      }
    }
    const hay = findCase ? content : content.toLowerCase();
    const needle = findCase ? findText : findText.toLowerCase();
    const ranges: Array<{ start: number; end: number }> = [];
    let pos = 0;
    while (pos <= hay.length - needle.length) {
      const found = hay.indexOf(needle, pos);
      if (found < 0) break;
      ranges.push({ start: found, end: found + needle.length });
      pos = found + Math.max(1, needle.length);
    }
    return { ranges, regexError: null };
  }, [findText, findCase, findWhole, findRegex, isArtboard, currentNode?.content]);

  const matchRanges = matchState.ranges;
  const matchCount = matchRanges.length;

  useEffect(() => {
    if (matchIdx >= matchRanges.length) setMatchIdx(0);
  }, [matchRanges.length, matchIdx]);

  useEffect(() => {
    return () => {
      try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
    };
  }, [currentNode?.id]);

  const projectWhitelist = useMemo(() => {
    void binderStructureVersion;
    void projectId;
    const proj = useStore.getState().currentProject;
    if (!proj) return new Set<string>();
    const worldItems = [
      ...(proj.characters ?? []),
      ...(proj.places ?? []),
      ...(proj.artifacts ?? []),
    ];
    return extractProjectWhitelist(proj.binder ?? [], worldItems);
  }, [binderStructureVersion, projectId]);

  useEffect(() => {
    if (
      !useGrammarEngine ||
      !currentNode ||
      currentNode.kind !== 'document' ||
      isArtboardNode(currentNode) ||
      isBinaryMediaNode(currentNode) ||
      isRawCodeOrDataNode(currentNode)
    ) {
      setIssues([]);
      setLtBusy(false);
      return;
    }
    let cancelled = false;
    setLtBusy(true);
    const id = setTimeout(() => {
      checkGrammar(currentNode.content, analysisLanguage === 'en' ? 'en-US' : 'ru-RU', {
        profile: spellProfile,
        language: analysisLanguage,
        restoreYo,
        customDictionary: personalDict,
        projectTerms: projectWhitelist,
        ignoredWords,
      })
        .then((r) => { if (!cancelled) setIssues(r); })
        .catch(() => { if (!cancelled) setIssues([]); })
        .finally(() => { if (!cancelled) setLtBusy(false); });
    }, 650);
    return () => { cancelled = true; clearTimeout(id); };
  }, [
    currentNode?.content,
    currentNode?.id,
    currentNode?.kind,
    useGrammarEngine,
    analysisLanguage,
    spellProfile,
    restoreYo,
    personalDict,
    projectWhitelist,
    ignoredWords,
    spellTick,
  ]);

  const lastSizedRef = useRef<{ id: string | null; len: number; nl: number; font: number; lh: number; cw: number }>({
    id: null, len: -1, nl: -1, font: 0, lh: 0, cw: 0,
  });
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || !currentNode || isArtboardNode(currentNode)) return;
    const content = currentNode.content || '';
    let nl = 0;
    for (let i = 0; i < content.length; i++) if (content.charCodeAt(i) === 10) nl++;
    const prev = lastSizedRef.current;
    const layoutChanged = prev.id !== currentNode.id || prev.font !== editorFontSize || prev.lh !== lineHeight || prev.cw !== contentWidth;
    const shrank = content.length < prev.len - 20 || nl < prev.nl;
    const grewOverflow = textarea.scrollHeight > textarea.clientHeight + 2;
    if (!layoutChanged && !shrank && !grewOverflow && nl === prev.nl) {
      prev.len = content.length;
      return;
    }
    lastSizedRef.current = { id: currentNode.id, len: content.length, nl, font: editorFontSize, lh: lineHeight, cw: contentWidth };
    const scroller = scrollContainerRef.current;
    const savedScroll = scroller ? scroller.scrollTop : 0;
    if (layoutChanged || shrank) textarea.style.height = 'auto';
    textarea.style.height = `${textarea.scrollHeight}px`;
    if (scroller) scroller.scrollTop = savedScroll;
  }, [currentNode?.content, currentNode?.id, editorFontSize, lineHeight, contentWidth]);

  useEffect(() => {
    setScore(null);
    setMatchIdx(0);
    setWikiQuery(null);
    setSpeaking(false);
  }, [currentNode?.id]);

  const scrollToOffset = (start: number, end: number, focusEditor = true) => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (focusEditor) ta.focus();
    const s = Math.max(0, Math.min(start, ta.value.length));
    const e = Math.max(s, Math.min(end, ta.value.length));
    ta.setSelectionRange(s, e);
    const before = ta.value.slice(0, s);
    const line = before.split('\n').length - 1;
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || editorFontSize * lineHeight;
    const scroller = scrollContainerRef.current;
    if (scroller) {
      scroller.scrollTop = Math.max(0, line * lh - scroller.clientHeight / 2);
    } else {
      ta.scrollTop = Math.max(0, line * lh - ta.clientHeight / 2);
    }
  };

  useEffect(() => {
    if (!findOpen || !findText || matchRanges.length === 0) return;
    const first = matchRanges[0];
    setMatchIdx(0);
    scrollToOffset(first.start, first.end, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [findOpen, findText, findCase, findWhole, findRegex]);

  useEffect(() => {
    if (!pendingJump || !currentNode) return;
    if (pendingJump.nodeId !== currentNode.id) return;
    scrollToOffset(pendingJump.start, pendingJump.end);
    clearJump();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingJump, currentNode, clearJump]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F11' || (e.key === 'Escape' && focusMode)) {
        e.preventDefault();
        toggleFocusMode();
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.code === 'KeyF' || e.code === 'KeyH')) {
        e.preventDefault();
        setFindOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleFocusMode, focusMode]);

  // Typewriter: keep caret line vertically centered — only scroll when caret leaves visible area
  const lastTypewriterLine = useRef(-1);
  useEffect(() => {
    if (!typewriter || !textareaRef.current) return;
    const ta = textareaRef.current;
    const onKey = () => {
      const scroller = scrollContainerRef.current;
      if (!scroller) return;
      const pos = ta.selectionStart;
      const before = ta.value.slice(0, pos);
      const line = before.split('\n').length;
      if (line === lastTypewriterLine.current) return;
      lastTypewriterLine.current = line;
      const lineHeightPx = editorFontSize * lineHeight;
      const caretY = line * lineHeightPx;
      const visibleTop = scroller.scrollTop;
      const visibleBottom = visibleTop + scroller.clientHeight;
      if (caretY < visibleTop || caretY > visibleBottom - lineHeightPx) {
        scroller.scrollTop = Math.max(0, caretY - scroller.clientHeight / 2);
      }
    };
    ta.addEventListener('keyup', onKey);
    ta.addEventListener('click', onKey);
    return () => {
      ta.removeEventListener('keyup', onKey);
      ta.removeEventListener('click', onKey);
    };
  }, [typewriter, editorFontSize, lineHeight]);

  const slashItems = useMemo(
    () => (slashQuery ? filterSlashCommands(slashQuery.query, lang) : []),
    [slashQuery, lang],
  );

  const headingsOutline = useMemo(
    () => (outlineOpen && isDocNode ? extractHeadings(currentNode?.content ?? '') : []),
    [outlineOpen, isDocNode, currentNode?.content],
  );

  const isTrackingChanges = Boolean(trackBaseline && currentNode && isDocNode && trackBaseline.nodeId === currentNode.id);
  const trackDiff = useMemo(() => {
    if (!isTrackingChanges || !trackBaseline || !currentNode) return null;
    const res = computeWordDiff(trackBaseline.text, currentNode.content);
    return { chunks: res.segments, added: res.addedWords, removed: res.removedWords };
  }, [isTrackingChanges, trackBaseline, currentNode]);

  if (!currentNode) {
    return (
      <div className="h-full flex items-center justify-center text-ink-secondary dark:text-dark-text-secondary" data-tutorial="editor">
        <div className="text-center">
          <p className="text-lg mb-2">{t(lang, 'Выберите документ для редактирования')}</p>
          <p className="text-sm">{t(lang, 'или создайте новый в Binder')}</p>
        </div>
      </div>
    );
  }

  const generic: Record<string, string> = { serif: 'font-serif', sans: 'font-sans', mono: 'font-mono' };
  const fontClass = generic[editorFont] || '';
  const fontFamily = getFontFamilyCss(editorFont);

  const syncWikiAutocomplete = (val: string, cursor: number | null) => {
    if (cursor === null || currentNode.kind !== 'document') {
      setWikiQuery(null);
      return;
    }
    const q = extractActiveWikiQuery(val, cursor);
    setWikiQuery(q);
    if (q) setWikiIndex(0);
  };

  const handleContentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const prevText = currentNode.content;
    pushDocSnapshot(currentNode.id, prevText, e.target.selectionStart, e.target.selectionEnd, false);
    updateNode(currentNode.id, { content: e.target.value });
    syncWikiAutocomplete(e.target.value, e.target.selectionStart);
    const sq = extractActiveSlashQuery(e.target.value, e.target.selectionStart);
    setSlashQuery(sq);
    if (sq) setSlashIndex(0);
  };

  const replaceRange = (start: number, end: number, inserted: string, selStart: number, selEnd: number) => {
    const ta = textareaRef.current;
    if (currentNode.kind === 'document') {
      pushDocSnapshot(currentNode.id, ta ? ta.value : currentNode.content, start, end, true);
    }
    if (ta && currentNode.kind === 'document') {
      ta.focus();
      ta.setSelectionRange(start, end);
      try {
        if (document.execCommand('insertText', false, inserted)) {
          if (ta.value !== useStore.getState().currentNode?.content) {
            updateNode(currentNode.id, { content: ta.value });
          }
          requestAnimationFrame(() => {
            ta.focus();
            ta.setSelectionRange(selStart, selEnd);
          });
          return;
        }
      } catch {
        // fallback to controlled state update below
      }
    }
    const val = currentNode.content;
    const next = val.slice(0, start) + inserted + val.slice(end);
    updateNode(currentNode.id, { content: next });
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(selStart, selEnd);
    });
  };

  const applyWrap = (before: string, after: string, fallback: string) => {
    if (currentNode.kind !== 'document') return;
    const ta = textareaRef.current;
    const start = ta ? ta.selectionStart : currentNode.content.length;
    const end = ta ? ta.selectionEnd : currentNode.content.length;
    const sel = currentNode.content.slice(start, end);
    const inner = sel || fallback;
    const inserted = `${before}${inner}${after}`;
    replaceRange(start, end, inserted, start + before.length, start + before.length + inner.length);
  };

  const applyLinePrefix = (prefix: string) => {
    if (currentNode.kind !== 'document') return;
    const ta = textareaRef.current;
    const val = currentNode.content;
    const start = ta ? ta.selectionStart : val.length;
    const lineStart = val.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const lineEndRaw = val.indexOf('\n', start);
    const lineEnd = lineEndRaw === -1 ? val.length : lineEndRaw;
    const line = val.slice(lineStart, lineEnd);
    if (line.startsWith(prefix)) {
      const nextLine = line.slice(prefix.length);
      const pos = Math.max(lineStart, start - prefix.length);
      replaceRange(lineStart, lineEnd, nextLine, pos, pos);
    } else {
      const pos = start + prefix.length;
      replaceRange(lineStart, lineEnd, `${prefix}${line}`, pos, pos);
    }
  };

  const insertSceneBreak = () => {
    if (currentNode.kind !== 'document') return;
    const ta = textareaRef.current;
    const start = ta ? ta.selectionStart : currentNode.content.length;
    const end = ta ? ta.selectionEnd : currentNode.content.length;
    const sep = '\n\n* * *\n\n';
    replaceRange(start, end, sep, start + sep.length, start + sep.length);
  };

  const applyTypography = () => {
    if (currentNode.kind !== 'document') return;
    const ta = textareaRef.current;
    const hasSel = ta && ta.selectionStart !== ta.selectionEnd;
    const start = hasSel ? ta.selectionStart : 0;
    const end = hasSel ? ta.selectionEnd : currentNode.content.length;
    const slice = currentNode.content.slice(start, end);
    const formatted = smartTypograph(slice, lang);
    if (formatted !== slice) {
      replaceRange(start, end, formatted, start, start + formatted.length);
    }
  };

  const applyCaseTransform = (mode: 'upper' | 'lower' | 'sentence' | 'title') => {
    setCaseMenuOpen(false);
    if (currentNode.kind !== 'document') return;
    const ta = textareaRef.current;
    if (!ta) return;
    const hasSel = ta.selectionStart !== ta.selectionEnd;
    const start = hasSel ? ta.selectionStart : 0;
    const end = hasSel ? ta.selectionEnd : currentNode.content.length;
    const slice = currentNode.content.slice(start, end);
    const next = transformCase(slice, mode);
    if (next !== slice) {
      replaceRange(start, end, next, start, start + next.length);
    }
  };

  const handleSplitAtCursor = () => {
    if (currentNode.kind !== 'document') return;
    const ta = textareaRef.current;
    const offset = ta ? ta.selectionStart : Math.floor(currentNode.content.length / 2);
    splitNodeAtOffset(currentNode.id, offset);
  };

  const insertSlashCommand = (cmd: SlashCommandItem) => {
    if (!slashQuery || currentNode.kind !== 'document') return;
    const ta = textareaRef.current;
    const cursor = ta ? ta.selectionStart : slashQuery.start + 1 + slashQuery.query.length;
    const snippet =
      cmd.snippet === '__TODAY__'
        ? new Date().toISOString().slice(0, 10)
        : cmd.snippet;
    const caretPos =
      cmd.cursorOffset && cmd.cursorOffset < 0
        ? slashQuery.start + snippet.length + cmd.cursorOffset
        : slashQuery.start + snippet.length;
    replaceRange(slashQuery.start, cursor, snippet, caretPos, caretPos);
    setSlashQuery(null);
  };

  const insertWikiSuggestion = (title: string) => {
    if (!wikiQuery || currentNode.kind !== 'document') return;
    const ta = textareaRef.current;
    const cursor = ta ? ta.selectionStart : wikiQuery.start + 2 + wikiQuery.query.length;
    const val = currentNode.content;
    const hasClosing = val.slice(cursor, cursor + 2) === ']]';
    const replaceEnd = hasClosing ? cursor + 2 : cursor;
    const inserted = `[[${title}]]`;
    const nextPos = wikiQuery.start + inserted.length;
    setWikiQuery(null);
    replaceRange(wikiQuery.start, replaceEnd, inserted, nextPos, nextPos);
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (wikiQuery && wikiMatches.length > 0 && currentNode.kind === 'document') {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setWikiIndex((i) => (i + 1) % wikiMatches.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setWikiIndex((i) => (i - 1 + wikiMatches.length) % wikiMatches.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const picked = wikiMatches[Math.min(wikiIndex, wikiMatches.length - 1)];
        if (picked) insertWikiSuggestion(displayTitle(picked, lang));
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setWikiQuery(null);
        return;
      }
    }
    if (slashQuery && slashItems.length > 0 && currentNode.kind === 'document') {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((i) => (i + 1) % slashItems.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((i) => (i - 1 + slashItems.length) % slashItems.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const picked = slashItems[Math.min(slashIndex, slashItems.length - 1)];
        if (picked) insertSlashCommand(picked);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashQuery(null);
        return;
      }
    }
    const ta = e.currentTarget;
    const val = ta.value;
    const s = ta.selectionStart;
    const en = ta.selectionEnd;

    // Tab / Shift+Tab line indentation (when selection spans lines or at line start / list item)
    if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey && currentNode.kind === 'document') {
      const lineStart = val.lastIndexOf('\n', Math.max(0, s - 1)) + 1;
      const line = val.slice(lineStart, val.indexOf('\n', s) === -1 ? val.length : val.indexOf('\n', s));
      const multiLine = val.slice(s, en).includes('\n');
      if (multiLine || e.shiftKey || /^\s*([-*+]|\d+\.)\s/.test(line)) {
        e.preventDefault();
        const res = indentLines(val, s, en, e.shiftKey);
        applyTextEditResult(currentNode.id, res.text, res.selectionStart, res.selectionEnd);
        return;
      }
    }

    // Alt + Up / Down — move current line(s)
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && currentNode.kind === 'document') {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const res = moveLines(val, s, en, e.key === 'ArrowUp' ? -1 : 1);
        if (res) applyTextEditResult(currentNode.id, res.text, res.selectionStart, res.selectionEnd);
        return;
      }
    }

    const mod = e.ctrlKey || e.metaKey;
    if (!mod || currentNode.kind !== 'document') return;

    // Undo / Redo (Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y)
    if (e.code === 'KeyZ' && !e.shiftKey && !e.altKey) {
      const h = getDocHist(currentNode.id);
      if (h.past.length > 0) {
        e.preventDefault();
        const prev = h.past.pop()!;
        h.future.push({ text: val, start: s, end: en });
        updateNode(currentNode.id, { content: prev.text });
        requestAnimationFrame(() => {
          const el = textareaRef.current;
          if (!el) return;
          el.focus();
          el.setSelectionRange(Math.min(prev.start, prev.text.length), Math.min(prev.end, prev.text.length));
        });
      }
      return;
    }
    if (((e.code === 'KeyZ' && e.shiftKey) || (e.code === 'KeyY' && !e.shiftKey)) && !e.altKey) {
      const h = getDocHist(currentNode.id);
      if (h.future.length > 0) {
        e.preventDefault();
        const next = h.future.pop()!;
        h.past.push({ text: val, start: s, end: en });
        updateNode(currentNode.id, { content: next.text });
        requestAnimationFrame(() => {
          const el = textareaRef.current;
          if (!el) return;
          el.focus();
          el.setSelectionRange(Math.min(next.start, next.text.length), Math.min(next.end, next.text.length));
        });
      } else {
        e.preventDefault();
        try { document.execCommand('redo'); } catch { /* ignore */ }
      }
      return;
    }

    // Formatting shortcuts
    if (e.code === 'KeyB' && !e.shiftKey) {
      e.preventDefault();
      applyWrap('**', '**', t(lang, 'текст'));
    } else if (e.code === 'KeyI' && !e.shiftKey) {
      e.preventDefault();
      applyWrap('*', '*', t(lang, 'текст'));
    } else if (e.code === 'KeyU' && !e.shiftKey) {
      e.preventDefault();
      applyWrap('==', '==', t(lang, 'текст'));
    } else if (e.code === 'KeyX' && e.shiftKey) {
      e.preventDefault();
      applyWrap('~~', '~~', t(lang, 'текст'));
    } else if ((e.code === 'KeyE' || e.code === 'Backquote') && !e.shiftKey) {
      e.preventDefault();
      applyWrap('`', '`', t(lang, 'код'));
    } else if (e.code === 'KeyL' && !e.shiftKey) {
      e.preventDefault();
      applyLinePrefix('- [ ] ');
    } else if (e.code === 'KeyQ' && e.shiftKey) {
      e.preventDefault();
      applyLinePrefix('> ');
    } else if (e.code === 'KeyD' && e.shiftKey) {
      e.preventDefault();
      const res = duplicateSelectionOrLine(val, s, en);
      applyTextEditResult(currentNode.id, res.text, res.selectionStart, res.selectionEnd);
    } else if (e.code === 'KeyD' && !e.shiftKey) {
      e.preventDefault();
      const w = selectWordAtCursor(val, s);
      ta.setSelectionRange(w.selectionStart, w.selectionEnd);
    } else if (e.code === 'KeyK' && e.shiftKey) {
      e.preventDefault();
      const res = deleteCurrentLines(val, s, en);
      applyTextEditResult(currentNode.id, res.text, res.selectionStart, res.selectionEnd);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const res = insertLineRelative(val, s, e.shiftKey);
      applyTextEditResult(currentNode.id, res.text, res.selectionStart, res.selectionEnd);
    } else if (/^Digit[0-6]$/.test(e.code) && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      const level = parseInt(e.code.slice(5), 10);
      const res = toggleHeadingLevel(val, s, level);
      applyTextEditResult(currentNode.id, res.text, res.selectionStart, res.selectionEnd);
    }
  };

  const stepMatch = (delta: 1 | -1, keepFocus = false) => {
    if (matchRanges.length === 0) return;
    const nextIdx = (matchIdx + delta + matchRanges.length) % matchRanges.length;
    setMatchIdx(nextIdx);
    const range = matchRanges[nextIdx];
    scrollToOffset(range.start, range.end, !keepFocus);
    if (keepFocus) findInputRef.current?.focus();
  };

  const replaceCurrentMatch = () => {
    if (!findText || matchRanges.length === 0) return;
    const range = matchRanges[Math.min(matchIdx, matchRanges.length - 1)];
    pushDocSnapshot(currentNode.id, currentNode.content, range.start, range.end, true);
    const next = currentNode.content.slice(0, range.start) + replaceText + currentNode.content.slice(range.end);
    updateNode(currentNode.id, { content: next });
  };

  const replaceAllMatches = () => {
    if (!findText || matchRanges.length === 0 || matchState.regexError) return;
    try {
      const flags = findCase ? 'gu' : 'giu';
      const core = findRegex ? findText : escapeRegExp(findText);
      const pattern = findWhole ? `(?<![\\p{L}\\p{N}_])(?:${core})(?![\\p{L}\\p{N}_])` : core;
      const re = new RegExp(pattern, flags);
      const next = currentNode.content.replace(re, () => replaceText);
      if (next !== currentNode.content) {
        pushDocSnapshot(currentNode.id, currentNode.content, 0, 0, true);
        updateNode(currentNode.id, { content: next });
      }
    } catch { /* invalid regex already handled */ }
  };

  const syncSelection = (ta: HTMLTextAreaElement) => {
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    if (end > start) {
      const selected = ta.value.slice(start, end);
      setEditorSelection({ words: countWords(selected), chars: selected.length, text: selected });
    } else if (useStore.getState().editorSelection !== null) {
      setEditorSelection(null);
    }
  };

  const openCommentForSelection = () => {
    const ta = textareaRef.current;
    const quote = ta && ta.selectionEnd > ta.selectionStart
      ? ta.value.slice(ta.selectionStart, ta.selectionEnd).trim().slice(0, 240)
      : '';
    setCommentDraft({ quote, body: '' });
  };

  const saveMarginComment = () => {
    if (!commentDraft || !commentDraft.body.trim()) return;
    const nextComments = [
      ...currentNode.comments,
      {
        id: uid('note'),
        quote: commentDraft.quote,
        body: commentDraft.body.trim(),
        resolved: false,
      },
    ];
    updateNode(currentNode.id, { comments: nextComments });
    setCommentDraft(null);
  };

  const toggleSplitDoc = () => {
    if (splitDocId) {
      setSplitDocId(null);
      return;
    }
    const other = allDocs.find((d) => d.id !== currentNode.id) ?? allDocs[0];
    if (other) {
      setPreviewOpen(false);
      setPreviewMode('edit');
      setStyleHighlightOpen(false);
      setSplitDocId(other.id);
    }
  };

  const toggleSpeak = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      void showAlert(t(lang, 'Синтез речи не поддерживается в этой системе.'));
      return;
    }
    if (speaking || window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const ta = textareaRef.current;
    const selectedText = ta && ta.selectionStart !== ta.selectionEnd
      ? currentNode.content.slice(ta.selectionStart, ta.selectionEnd)
      : '';
    const textToRead = (selectedText || currentNode.content).trim().slice(0, 12000);
    if (!textToRead) return;
    const utt = new SpeechSynthesisUtterance(textToRead);
    const ttsLocale: Record<string, string> = {
      ru: 'ru-RU', en: 'en-US', es: 'es-ES', fr: 'fr-FR', de: 'de-DE',
      pt: 'pt-BR', it: 'it-IT', ar: 'ar-SA', hi: 'hi-IN', id: 'id-ID',
      tr: 'tr-TR', vi: 'vi-VN', ja: 'ja-JP', zh: 'zh-CN', ko: 'ko-KR',
      hy: 'hy-AM', kk: 'kk-KZ', uk: 'uk-UA', be: 'be-BY', uz: 'uz-UZ',
      az: 'az-AZ', ky: 'ky-KG', tg: 'tg-TJ', tk: 'tk-TM', ro: 'ro-RO',
      ka: 'ka-GE',
    };
    utt.lang = ttsLocale[lang] || 'ru-RU';
    utt.onend = () => setSpeaking(false);
    utt.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utt);
    setSpeaking(true);
  };

  const renderPreviewToken = (tok: InlineToken, key: number) => {
    if (tok.type === 'bold') return <strong key={key} className="font-semibold">{tok.value}</strong>;
    if (tok.type === 'italic') return <em key={key} className="italic">{tok.value}</em>;
    if (tok.type === 'code') return <code key={key} className="px-1 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated text-[0.9em] font-mono">{tok.value}</code>;
    if (tok.type === 'wikink') {
      const targetDoc = docByNormTitle.get(normalizeTitle(tok.target));
      return (
        <button
          key={key}
          type="button"
          onClick={() => { setHoverPreview(null); if (targetDoc) selectNode(targetDoc); }}
          onMouseEnter={(e) => {
            if (!targetDoc) return;
            const rect = e.currentTarget.getBoundingClientRect();
            setHoverPreview({
              x: Math.max(12, Math.min(rect.left, window.innerWidth - 332)),
              y: Math.min(rect.bottom + 8, window.innerHeight - 190),
              doc: targetDoc,
            });
          }}
          onMouseLeave={() => setHoverPreview(null)}
          className={`inline underline decoration-dotted underline-offset-2 px-0.5 rounded ${targetDoc ? 'text-accent dark:text-dark-accent hover:bg-accent/10 cursor-pointer' : 'text-ink-tertiary dark:text-dark-text-tertiary cursor-default'}`}
        >
          {tok.label}
        </button>
      );
    }
    if (tok.type === 'highlight') {
      return <mark key={key} className="bg-amber-300/45 dark:bg-amber-400/30 text-inherit px-0.5 rounded">{tok.value}</mark>;
    }
    if (tok.type === 'strike') {
      return <del key={key} className="line-through opacity-70">{tok.value}</del>;
    }
    if (tok.type === 'footnoteRef') {
      return <sup key={key} className="text-[11px] font-bold text-accent dark:text-dark-accent px-0.5">[{tok.id}]</sup>;
    }
    if (tok.type === 'embed') {
      const targetDoc = docByNormTitle.get(normalizeTitle(tok.target));
      if (!targetDoc || targetDoc.id === currentNode?.id) {
        return (
          <span key={key} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated text-xs text-ink-tertiary">
            <BookOpen className="w-3 h-3" />
            <span>![[{tok.target}]]</span>
          </span>
        );
      }
      return (
        <div key={key} className="my-2 p-3 rounded-xl border border-accent/35 dark:border-dark-accent/35 bg-paper dark:bg-dark-bg space-y-1.5 text-sm">
          <button
            type="button"
            onClick={() => selectNode(targetDoc)}
            className="flex items-center gap-1.5 text-xs font-bold text-accent dark:text-dark-accent hover:underline"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{displayTitle(targetDoc, lang)}</span>
          </button>
          <div className="text-xs text-ink-secondary dark:text-dark-text-secondary whitespace-pre-wrap line-clamp-6">
            {targetDoc.content || t(lang, 'Пустой документ')}
          </div>
        </div>
      );
    }
    return <span key={key}>{tok.value}</span>;
  };

  const renderMarkdownBlockNode = (b: MarkdownBlock, bi: number): React.ReactNode => {
    if (b.type === 'hr') {
      const orn = b.ornamentId ? findVectorAsset(b.ornamentId) : undefined;
      if (orn) {
        return (
          <div
            key={bi}
            role="separator"
            aria-label={t(lang, orn.label)}
            className="my-6 flex justify-center text-ink-secondary/75 dark:text-dark-text-secondary/75"
          >
            <svg
              viewBox={orn.viewBox}
              className="w-48 h-7"
              aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: orn.svgInner }}
            />
          </div>
        );
      }
      return <hr key={bi} className="my-5 border-border-light dark:border-dark-border w-24 mx-auto" />;
    }
    if (b.type === 'heading') {
      const cls = b.level === 1 ? 'text-2xl font-bold mt-4' : b.level === 2 ? 'text-xl font-semibold mt-3' : 'text-lg font-medium mt-2';
      return <div key={bi} className={cls}>{b.tokens.map((tok, ti) => renderPreviewToken(tok, ti))}</div>;
    }
    if (b.type === 'quote') {
      return <blockquote key={bi} className="border-l-2 border-accent pl-4 italic text-ink-secondary dark:text-dark-text-secondary">{b.tokens.map((tok, ti) => renderPreviewToken(tok, ti))}</blockquote>;
    }
    if (b.type === 'callout') {
      const styles: Record<CalloutVariant, { box: string; icon: React.ElementType }> = {
        info: { box: 'border-sky-500/40 bg-sky-500/10 text-sky-900 dark:text-sky-100', icon: Info },
        note: { box: 'border-accent/40 bg-accent/10 text-ink dark:text-dark-text', icon: Info },
        tip: { box: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100', icon: Lightbulb },
        warning: { box: 'border-amber-500/45 bg-amber-500/12 text-amber-900 dark:text-amber-100', icon: AlertTriangle },
        danger: { box: 'border-rose-500/45 bg-rose-500/12 text-rose-900 dark:text-rose-100', icon: AlertTriangle },
        quote: { box: 'border-violet-500/40 bg-violet-500/10 text-ink dark:text-dark-text', icon: Quote },
      };
      const st = styles[b.variant];
      const Icon = st.icon;
      return (
        <div key={bi} className={`p-3 rounded-xl border space-y-1 text-sm ${st.box}`}>
          <div className="flex items-center gap-1.5 font-bold text-xs uppercase tracking-wide">
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{b.title}</span>
          </div>
          {b.body.map((ln, li) => (
            <p key={li} className="leading-relaxed">{ln.map((tok, ti) => renderPreviewToken(tok, ti))}</p>
          ))}
        </div>
      );
    }
    if (b.type === 'toggle') {
      return (
        <details key={bi} className="rounded-xl border border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg p-3 text-sm">
          <summary className="cursor-pointer font-semibold select-none">{b.title}</summary>
          <div className="mt-2 space-y-2 pl-2 border-l border-border-light dark:border-dark-border">
            {b.body.map((sub, si) => renderMarkdownBlockNode(sub, si))}
          </div>
        </details>
      );
    }
    if (b.type === 'checkbox') {
      return (
        <label key={bi} className="flex items-start gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={b.checked}
            onChange={() => updateNode(currentNode.id, { content: toggleCheckboxAtLine(currentNode.content, b.lineIndex) })}
            className="mt-1 accent-accent rounded"
          />
          <span className={b.checked ? 'line-through opacity-60' : ''}>
            {b.tokens.map((tok, ti) => renderPreviewToken(tok, ti))}
          </span>
        </label>
      );
    }
    if (b.type === 'table') {
      return (
        <div key={bi} className="overflow-x-auto rounded-xl border border-border-light dark:border-dark-border">
          <table className="w-full text-xs border-collapse">
            <thead className="bg-paper-elevated dark:bg-dark-elevated">
              <tr>
                {b.headers.map((h, hi) => (
                  <th key={hi} className="px-3 py-2 text-left font-bold border-b border-border-light dark:border-dark-border">
                    {h.map((tok, ti) => renderPreviewToken(tok, ti))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((row, ri) => (
                <tr key={ri} className="border-b last:border-b-0 border-border-light/60 dark:border-dark-border/60">
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-3 py-1.5">
                      {cell.map((tok, ti) => renderPreviewToken(tok, ti))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    if (b.type === 'codeblock') {
      const codeKey = `code-${bi}`;
      return (
        <div key={bi} className="rounded-xl border border-border-light dark:border-dark-border bg-paper-elevated/80 dark:bg-dark-elevated overflow-hidden text-xs font-mono">
          <div className="flex items-center justify-between px-3 py-1 border-b border-border-light dark:border-dark-border text-[10px] text-ink-tertiary">
            <span>{b.lang || 'code'}</span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(b.code);
                setCopiedCodeIdx(codeKey);
                setTimeout(() => setCopiedCodeIdx((k) => (k === codeKey ? null : k)), 1400);
              }}
              className="flex items-center gap-1 hover:text-ink dark:hover:text-dark-text"
            >
              {copiedCodeIdx === codeKey ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
              <span>{copiedCodeIdx === codeKey ? t(lang, 'Скопировано') : t(lang, 'Копировать')}</span>
            </button>
          </div>
          <pre className="p-3 overflow-x-auto whitespace-pre">{b.code}</pre>
        </div>
      );
    }
    if (b.type === 'footnoteDef') {
      return (
        <div key={bi} className="text-xs text-ink-secondary dark:text-dark-text-secondary border-t border-dashed border-border-light dark:border-dark-border pt-1.5 flex items-start gap-1.5">
          <span className="font-bold text-accent dark:text-dark-accent">[{b.id}]</span>
          <span>{b.tokens.map((tok, ti) => renderPreviewToken(tok, ti))}</span>
        </div>
      );
    }
    if (b.type === 'list') {
      return (
        <div key={bi} className="flex items-start gap-2 pl-2">
          <span className="text-ink-tertiary select-none">{b.ordered ? '•' : '–'}</span>
          <span>{b.tokens.map((tok, ti) => renderPreviewToken(tok, ti))}</span>
        </div>
      );
    }
    return <p key={bi}>{b.tokens.map((tok, ti) => renderPreviewToken(tok, ti))}</p>;
  };

  const runAnalysis = async () => {
    const st = useStore.getState();
    try {
      const rep = await invoke<StyleReport>('analyze_text', {
        text: currentNode.content,
        creative: st.analysisCreative,
        scripted: st.analysisScripted,
      });
      setScore(rep.score);
      setStyleOpen(true);
    } catch {
      setScore(null);
    }
  };

  const applyAllIssues = () => {
    if (!currentNode || issues.length === 0) return;
    const original = currentNode.content;
    const map = buildByteToCharMap(original);
    const sorted = [...issues]
      .filter((it) => it.replacements.length > 0 && (it.autoFixSafe || it.confidence >= 0.95))
      .sort((a, b) => b.offset - a.offset);
    let next = original;
    let lastAppliedStart = Number.POSITIVE_INFINITY;
    for (const it of sorted) {
      const rep = it.replacements[0];
      if (rep === undefined) continue;
      const s = byteOffsetToChar(map, it.offset);
      const e = byteOffsetToChar(map, it.offset + it.length);
      if (e > lastAppliedStart) continue;
      next = next.slice(0, s) + rep + next.slice(e);
      lastAppliedStart = s;
    }
    if (next !== original) {
      pushDocSnapshot(currentNode.id, original, 0, 0, true);
      updateNode(currentNode.id, { content: next });
    }
  };

  const applySingleVariant = (it: GrammarIssue, replacement: string) => {
    if (!currentNode) return;
    const original = currentNode.content;
    const s = it.charOffset ?? byteOffsetToChar(buildByteToCharMap(original), it.offset);
    const e = s + (it.charLength ?? (byteOffsetToChar(buildByteToCharMap(original), it.offset + it.length) - s));
    if (s < 0 || e > original.length || e < s) return;
    pushDocSnapshot(currentNode.id, original, s, e, true);
    const next = original.slice(0, s) + replacement + original.slice(e);
    updateNode(currentNode.id, { content: next });
  };

  const applyAllWordOccurrences = (word: string, replacement: string) => {
    if (!currentNode || !word.trim()) return;
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'giu');
    const next = currentNode.content.replace(re, (m) =>
      m[0] === m[0].toUpperCase() && m[0] !== m[0].toLowerCase()
        ? replacement[0].toUpperCase() + replacement.slice(1)
        : replacement,
    );
    if (next !== currentNode.content) {
      pushDocSnapshot(currentNode.id, currentNode.content, 0, 0, true);
      updateNode(currentNode.id, { content: next });
    }
  };

  const handleChangeSpellProfile = (p: SpellProfile) => {
    setSpellProfile(p);
    try { localStorage.setItem('ketharune.spell.profile', p); } catch { /* ignore */ }
  };

  const handleToggleRestoreYo = (v: boolean) => {
    setRestoreYo(v);
    try { localStorage.setItem('ketharune.spell.yo', v ? '1' : '0'); } catch { /* ignore */ }
  };

  const handleAddDictWord = (w: string) => {
    setPersonalDict(addWordToPersonalDictionary(w));
  };

  const handleRemoveDictWord = (w: string) => {
    setPersonalDict(removeWordFromPersonalDictionary(w));
  };

  const handleIgnoreWord = (w: string) => {
    const low = w.trim().toLowerCase();
    if (!low) return;
    setIgnoredWords((prev) => (prev.includes(low) ? prev : [...prev, low]));
  };

  const gotoIssue = (it: GrammarIssue) => {
    if (!currentNode) return;
    const map = buildByteToCharMap(currentNode.content);
    const s = byteOffsetToChar(map, it.offset);
    const e = byteOffsetToChar(map, it.offset + it.length);
    jumpTo(currentNode.id, s, Math.max(s, e));
  };

  const readingMinutes = words === 0 ? 0 : Math.ceil(words / 200);

  const printDocument = () => {
    if (!currentNode) return;
    const rawTitle = displayTitle(currentNode, lang) || t(lang, 'Документ');
    const title = rawTitle.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const escaped = currentNode.content
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br>');
    const win = window.open('', '_blank', 'width=800,height=600');
    if (!win) return;
    win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title><style>body{font-family:"Times New Roman",serif;font-size:16px;line-height:1.8;padding:2cm;color:#221e1a;background:#ffffff;margin:0}h1{font-size:24px;margin:0 0 1rem 0;font-family:"Times New Roman",serif}pre{white-space:pre-wrap;word-wrap:break-word;font-family:inherit}</style></head><body><h1>${title}</h1><pre>${escaped}</pre><script>window.onafterprint=function(){try{window.close();}catch(e){}};setTimeout(function(){window.print();},100);</script></body></html>`);
    win.document.close();
  };

  const isArtboardDoc = isArtboardNode(currentNode);
  const isUniversalViewerNode = !isArtboardDoc && currentNode.kind === 'document' && (isBinaryMediaNode(currentNode) || isRawCodeOrDataNode(currentNode));
  const currentFileExt = getNodeFileExt(currentNode);

  return (
    <div className={`h-full flex flex-col ${focusMode ? 'p-12 md:p-16' : ''}`} data-tutorial="editor">
      {/* Open Document Tabs Bar */}
      {!focusMode && openTabIds.length > 0 && (
        <div className="flex items-center gap-0.5 px-2 pt-1.5 border-b border-border-light dark:border-dark-border bg-paper-surface/60 dark:bg-dark-surface/60 overflow-x-auto custom-scrollbar shrink-0">
          {openTabIds.map((tid) => {
            const tabDoc = allDocs.find((d) => d.id === tid);
            if (!tabDoc) return null;
            const active = currentNode?.id === tid;
            const tabName = displayFileName(tabDoc, lang);
            return (
              <div
                key={tid}
                onContextMenu={(e) => {
                  const tabIndex = openTabIds.indexOf(tid);
                  const otherTabs = openTabIds.filter((id) => id !== tid);
                  const rightTabs = tabIndex >= 0 ? openTabIds.slice(tabIndex + 1) : [];
                  contextMenuManager.openFromEvent(
                    e,
                    [
                      {
                        id: 'tab-open',
                        label: t(lang, 'Переключиться на вкладку'),
                        icon: FileText,
                        onSelect: () => openDocTab(tid),
                      },
                      {
                        id: 'tab-split',
                        label: t(lang, 'Открыть рядом (сплит)'),
                        icon: Columns,
                        onSelect: () => setSplitDocId(tid),
                      },
                      {
                        id: 'tab-dup',
                        label: t(lang, 'Дублировать'),
                        icon: Copy,
                        onSelect: () => useStore.getState().duplicateNode(tid),
                      },
                      {
                        id: 'tab-wikilink',
                        label: t(lang, 'Копировать [[ссылку]]'),
                        icon: Link2,
                        onSelect: () => { void copyTextToClipboard(`[[${displayTitle(tabDoc, lang)}]]`); },
                      },
                      { type: 'separator' },
                      {
                        id: 'tab-close',
                        label: t(lang, 'Закрыть вкладку'),
                        icon: X,
                        onSelect: () => closeDocTab(tid),
                      },
                      ...(otherTabs.length > 0
                        ? [
                            {
                              id: 'tab-close-others',
                              label: t(lang, 'Закрыть остальные вкладки'),
                              onSelect: () => { for (const id of otherTabs) closeDocTab(id); },
                            },
                          ]
                        : []),
                      ...(rightTabs.length > 0
                        ? [
                            {
                              id: 'tab-close-right',
                              label: t(lang, 'Закрыть вкладки справа'),
                              onSelect: () => { for (const id of rightTabs) closeDocTab(id); },
                            },
                          ]
                        : []),
                    ],
                    { title: tabName },
                  );
                }}
                className={`group flex items-center gap-1.5 pl-2.5 pr-1 py-1 rounded-t-lg text-xs border-b-2 transition-colors shrink-0 max-w-[200px] ${
                  active
                    ? 'bg-paper dark:bg-dark-bg border-accent dark:border-dark-accent text-ink dark:text-dark-text font-semibold'
                    : 'border-transparent text-ink-secondary dark:text-dark-text-secondary hover:bg-paper-elevated/70 dark:hover:bg-dark-elevated/70'
                }`}
              >
                <button
                  type="button"
                  onClick={() => openDocTab(tid)}
                  className="truncate max-w-[150px] text-left"
                  title={tabName}
                >
                  {tabName}
                </button>
                <button
                  type="button"
                  onClick={() => closeDocTab(tid)}
                  className="p-0.5 rounded opacity-60 hover:opacity-100 hover:bg-paper-elevated dark:hover:bg-dark-elevated"
                  title={t(lang, 'Закрыть вкладку')}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {isArtboardDoc ? (
        <div className="flex-1 min-h-0">
          <ArtboardEditor key={currentNode.id} node={currentNode} />
        </div>
      ) : isUniversalViewerNode ? (
        <div className="flex-1 min-h-0">
          <UniversalFileViewer node={currentNode} />
        </div>
      ) : (
        <>
      {(focusMode || currentNode.kind === 'document') && (
        <div className="flex justify-between items-center mb-4 gap-2 px-4 pt-2 relative">
          <div className="flex items-center gap-3 text-sm text-ink-tertiary dark:text-dark-text-tertiary">
            {focusMode ? (
              <>
                <span>{t(lang, 'Esc / F11 — выход')}</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border text-ink-secondary dark:text-dark-text-secondary">
                  {words} {t(lang, 'слов')}{currentNode.wordTarget > 0 ? ` / ${currentNode.wordTarget}` : ''}
                </span>
              </>
            ) : ''}
          </div>
          <div className="flex items-center gap-1" data-tutorial="editor-actions">
            {analysisScripted && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-accent/10 text-accent dark:text-dark-accent mr-1">{t(lang, 'Сценарный')}</span>
            )}
            {analysisCreative && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-accent/10 text-accent dark:text-dark-accent mr-1">{t(lang, 'Творческий')}</span>
            )}
            <CrystalTabRail
              activeKey={previewMode}
              className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-paper-surface/80 dark:bg-dark-surface/80 border border-border-light/70 dark:border-dark-border/70 mr-1"
            >
              {(
                [
                  { id: 'edit', label: t(lang, 'Редактор') },
                  { id: 'split', label: t(lang, 'Сплит') },
                  { id: 'read', label: t(lang, 'Чтение') },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-cg-item="true"
                  data-cg-active={previewMode === m.id ? 'true' : undefined}
                  onClick={() => {
                    setPreviewMode(m.id);
                    setPreviewOpen(m.id !== 'edit');
                    setStyleHighlightOpen(false);
                    if (m.id !== 'edit') setSplitDocId(null);
                  }}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors flex items-center gap-1 ${
                    previewMode === m.id
                      ? 'text-accent dark:text-dark-accent font-semibold'
                      : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
                  }`}
                  title={t(lang, 'Режим просмотра: Редактор / Сплит / Чтение')}
                >
                  {m.id === 'read' && <Eye className="w-3.5 h-3.5" />}
                  <span>{m.label}</span>
                </button>
              ))}
            </CrystalTabRail>
            {currentNode.kind === 'document' && (
              <button
                onClick={() => setOutlineOpen((v) => !v)}
                className={`p-2 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated ${outlineOpen ? 'text-accent dark:text-dark-accent bg-accent/10' : ''}`}
                title={t(lang, 'Навигация по заголовкам')}
              >
                <ListTree className="w-4 h-4" />
              </button>
            )}
            {currentNode.kind === 'document' && (
              <button
                onClick={() => {
                  if (isTrackingChanges) setTrackBaseline(null);
                  else setTrackBaseline({ nodeId: currentNode.id, text: currentNode.content });
                }}
                className={`p-2 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated ${isTrackingChanges ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/12' : ''}`}
                title={t(lang, 'Режим правок (Track Changes)')}
              >
                <GitCompare className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={() => { setStyleHighlightOpen((v) => !v); setPreviewOpen(false); setPreviewMode('edit'); setSplitDocId(null); }}
              className={`p-2 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated ${styleHighlightOpen ? 'text-amber-600 dark:text-amber-400 bg-amber-500/12' : ''}`}
              title={t(lang, 'Подсветка стиля')}
            >
              <Highlighter className="w-4 h-4" />
            </button>
            {allDocs.length > 1 && (
              <button
                onClick={toggleSplitDoc}
                className={`p-2 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated ${splitDoc ? 'text-accent dark:text-dark-accent bg-accent/10' : ''}`}
                title={t(lang, 'Разделить экран (второй документ)')}
              >
                <Columns className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={() => setAmbientOpen((v) => !v)}
              className={`p-2 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated ${ambientActive || musicState.playing || ambientOpen ? 'text-accent dark:text-dark-accent bg-accent/10' : ''}`}
              title={t(lang, 'Плеер и атмосферные звуки')}
            >
              <Headphones className="w-4 h-4" />
            </button>
            {useGrammarEngine && currentNode.kind === 'document' && (
              <button
                onClick={() => setGrammarOpen((v) => !v)}
                className={`px-2 py-1.5 rounded-lg flex items-center gap-1 text-xs font-medium hover:bg-paper-elevated dark:hover:bg-dark-elevated ${
                  grammarOpen || issues.length > 0
                    ? 'text-amber-600 dark:text-amber-400 bg-amber-500/10'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
                title={ltBusy ? t(lang, 'Проверка орфографии…') : t(lang, 'Орфография и стиль: {count}', { count: issues.length })}
              >
                {ltBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <SpellCheck className="w-3.5 h-3.5" />}
                {!ltBusy && <span className="tabular-nums">{issues.length}</span>}
              </button>
            )}
            {currentNode.kind === 'document' && currentNode.content.length > 0 && (
              <button
                onClick={toggleSpeak}
                className={`p-2 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated ${speaking ? 'text-accent dark:text-dark-accent bg-accent/10' : ''}`}
                title={speaking ? t(lang, 'Остановить чтение') : t(lang, 'Читать вслух')}
              >
                {speaking ? <Square className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            )}
            <button
              onClick={() => setFindOpen((v) => !v)}
              className="p-2 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated"
              title={t(lang, 'Поиск в документе (Ctrl+F)')}
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              onClick={toggleTypewriter}
              className={`p-2 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated ${typewriter ? 'text-accent dark:text-dark-accent' : ''}`}
              title={t(lang, 'Typewriter-режим')}
            >
              <Type className="w-4 h-4" />
            </button>
            <button
              onClick={runAnalysis}
              className="p-2 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated"
              title={t(lang, 'Оценить стиль')}
            >
              <BarChart3 className="w-4 h-4" />
            </button>
            {aiReady && (
              <button
                disabled={aiBusy}
                onClick={async () => {
                  const targetNodeId = currentNode.id;
                  const text = currentNode.content.trim();
                  if (!text || aiBusy) return;
                  setAiBusy(true);
                  try {
                    const st = useStore.getState();
                    const reply = await aiChat(buildConfig(st), [
                      { role: 'user', content: t(st.language, 'Продолжи текст, сохраняя стиль и голос. Пиши только продолжение:\n\n{text}', { text }) },
                    ]);
                    const latest = useStore.getState().currentNode;
                    const base = latest?.id === targetNodeId ? latest.content : currentNode.content;
                    pushDocSnapshot(targetNodeId, base, base.length, base.length, true);
                    updateNode(targetNodeId, { content: base + '\n\n' + reply });
                  } catch (e) {
                    const l = useStore.getState().language;
                    void showAlert(t(l, 'Ошибка ИИ: {error}', { error: trBackend(l, String(e)) }));
                  } finally {
                    setAiBusy(false);
                  }
                }}
                className="p-2 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated disabled:opacity-50"
                title={t(lang, 'Продолжить с ИИ')}
              >
                {aiBusy ? <Loader2 className="w-4 h-4 animate-spin text-accent dark:text-dark-accent" /> : <Sparkles className="w-4 h-4" />}
              </button>
            )}
            {currentNode.kind === 'document' && currentNode.content.length > 0 && (
              <button
                onClick={printDocument}
                className="p-2 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated"
                title={t(lang, 'Распечатать документ')}
              >
                <Printer className="w-4 h-4" />
              </button>
            )}
            {currentNode.kind === 'document' && currentNode.content.length > 0 && (
              <ConfirmDeleteButton
                onConfirm={() => {
                  pushDocSnapshot(currentNode.id, currentNode.content, 0, currentNode.content.length, true);
                  updateNode(currentNode.id, { content: '' });
                }}
                confirmText={t(lang, 'Очистить весь текст?')}
                idle={<Trash2 className="w-4 h-4" />}
                className="p-2 rounded-lg text-red-500 hover:bg-red-500/10"
              />
            )}
            {focusMode && (
              <>
                <button
                  onClick={openSettings}
                  className="p-2 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated"
                  title={t(lang, 'Настройки (Ctrl+,)')}
                >
                  <Settings className="w-4 h-4" />
                </button>
                <button onClick={toggleFocusMode} className="p-2 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated">
                  <X className="w-5 h-5" />
                </button>
              </>
            )}
          </div>
          {ambientOpen && (
            <div ref={ambientRef} className="keth-popover keth-player-shell absolute right-4 top-12 z-40 p-5 bg-paper dark:bg-dark-bg max-h-[calc(100vh-96px)] overflow-y-auto custom-scrollbar">
              <AmbientSoundControls compact onClose={() => setAmbientOpen(false)} />
            </div>
          )}
          {grammarOpen && useGrammarEngine && currentNode.kind === 'document' && (
            <div ref={grammarRef} className="absolute right-4 top-12 z-40">
              <ProofreadingPopover
                lang={lang}
                issues={issues}
                busy={ltBusy}
                profile={spellProfile}
                restoreYo={restoreYo}
                personalDict={personalDict}
                projectTermsCount={projectWhitelist.size}
                onChangeProfile={handleChangeSpellProfile}
                onToggleRestoreYo={handleToggleRestoreYo}
                onRecheck={() => setSpellTick((n) => n + 1)}
                onGotoIssue={(it) => gotoIssue(it)}
                onApplyVariant={applySingleVariant}
                onApplyAllOccurrences={applyAllWordOccurrences}
                onApplyAllSafe={applyAllIssues}
                onAddToDictionary={handleAddDictWord}
                onRemoveFromDictionary={handleRemoveDictWord}
                onIgnoreWord={handleIgnoreWord}
                onClose={() => setGrammarOpen(false)}
              />
            </div>
          )}
        </div>
      )}

      {findOpen && (
        <div className={`flex flex-wrap items-center gap-2 mx-4 mb-3 p-2 rounded-lg bg-paper-surface dark:bg-dark-surface border ${matchState.regexError ? 'border-red-500' : 'border-border-light dark:border-dark-border'}`}>
          <Search className="w-4 h-4 text-ink-tertiary" />
          <input
            ref={findInputRef}
            value={findText}
            onChange={(e) => setFindText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                stepMatch(e.shiftKey ? -1 : 1, true);
              } else if (e.key === 'Escape') {
                setFindOpen(false);
              }
            }}
            placeholder={t(lang, 'Найти в документе...')}
            className="flex-1 min-w-[140px] bg-transparent border-none outline-none text-sm"
            autoFocus
          />
          <button
            type="button"
            onClick={() => setFindCase((v) => !v)}
            className={`px-1.5 py-0.5 rounded text-xs font-mono ${findCase ? 'bg-accent text-white' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary'}`}
            title={t(lang, 'Учитывать регистр')}
          >
            Aa
          </button>
          <button
            type="button"
            onClick={() => setFindWhole((v) => !v)}
            className={`px-1.5 py-0.5 rounded text-xs font-mono ${findWhole ? 'bg-accent text-white' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary'}`}
            title={t(lang, 'Целое слово')}
          >
            W
          </button>
          <button
            type="button"
            onClick={() => setFindRegex((v) => !v)}
            className={`px-1.5 py-0.5 rounded text-xs font-mono ${findRegex ? 'bg-accent text-white' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary'}`}
            title={t(lang, 'Регулярное выражение')}
          >
            .*
          </button>
          {matchState.regexError ? (
            <span className="text-[11px] text-red-500 truncate max-w-[160px]" title={matchState.regexError}>
              {t(lang, 'Ошибка Regex')}
            </span>
          ) : (
            <span className="text-xs text-ink-tertiary dark:text-dark-text-tertiary tabular-nums">
              {matchCount > 0 ? `${matchIdx + 1}/${matchCount}` : '0'}
            </span>
          )}
          <button
            onClick={() => stepMatch(-1, true)}
            disabled={matchCount === 0}
            className="p-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated disabled:opacity-40"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => stepMatch(1, true)}
            disabled={matchCount === 0}
            className="p-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated disabled:opacity-40"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-5 bg-border-light dark:bg-dark-border mx-1" />
          <input
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            placeholder={t(lang, 'Заменить на...')}
            className="w-40 bg-transparent border-none outline-none text-sm"
          />
          <button
            onClick={replaceCurrentMatch}
            disabled={!findText || matchCount === 0}
            className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated disabled:opacity-40"
          >
            {t(lang, 'Заменить')}
          </button>
          <button
            onClick={replaceAllMatches}
            disabled={!findText || matchCount === 0}
            className="text-xs px-2 py-1 rounded bg-accent/10 text-accent dark:text-dark-accent disabled:opacity-40"
          >
            {t(lang, 'Всё')}
          </button>
          <button onClick={() => setFindOpen(false)} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {!focusMode && currentNode.kind === 'document' && (
        <div className="px-6 pb-2 pt-2">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={displayTitle(currentNode, lang)}
              onChange={(e) => updateNode(currentNode.id, { title: e.target.value })}
              className="flex-1 min-w-0 text-2xl font-bold bg-transparent border-none outline-none focus:ring-0 placeholder:text-ink-tertiary dark:placeholder:text-dark-text-tertiary"
              placeholder={t(lang, 'Заголовок документа...')}
            />
            <select
              value={currentFileExt}
              onChange={(e) => {
                const nextExt = e.target.value;
                const info = classifyExtension(nextExt);
                updateNode(currentNode.id, {
                  fileExt: nextExt,
                  mediaKind: info.mediaKind,
                  mimeType: info.mimeType,
                  docType: nextExt === 'fountain' ? 'screenplay' : nextExt === 'md' ? 'markdown' : currentNode.docType,
                });
              }}
              title={t(lang, 'Расширение файла')}
              className="px-2 py-0.5 rounded-md bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border text-xs font-mono text-ink-secondary dark:text-dark-text-secondary cursor-pointer hover:border-accent/60 shrink-0"
            >
              {!COMMON_DOC_EXTENSIONS.includes(currentFileExt as typeof COMMON_DOC_EXTENSIONS[number]) && currentFileExt && (
                <option value={currentFileExt}>.{currentFileExt}</option>
              )}
              {COMMON_DOC_EXTENSIONS.map((ex) => (
                <option key={ex} value={ex}>.{ex}</option>
              ))}
            </select>
          </div>
          <div
            data-tutorial="editor-toolbar"
            className="flex items-center gap-0.5 flex-wrap mt-2 pt-2 border-t border-border-light/60 dark:border-dark-border/60 text-ink-secondary dark:text-dark-text-secondary"
          >
            <button type="button" onClick={() => applyWrap('**', '**', t(lang, 'текст'))} title={t(lang, 'Жирный (Ctrl+B)')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated hover:text-ink dark:hover:text-dark-text"><Bold className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => applyWrap('*', '*', t(lang, 'текст'))} title={t(lang, 'Курсив (Ctrl+I)')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated hover:text-ink dark:hover:text-dark-text"><Italic className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => applyWrap('==', '==', t(lang, 'текст'))} title={t(lang, 'Выделение (==)')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated hover:text-ink dark:hover:text-dark-text"><Highlighter className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => applyWrap('~~', '~~', t(lang, 'текст'))} title={t(lang, 'Зачёркнутый (~~)')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated hover:text-ink dark:hover:text-dark-text"><Strikethrough className="w-3.5 h-3.5" /></button>
            <div className="w-px h-4 bg-border-light dark:bg-dark-border mx-1" />
            <button type="button" onClick={() => applyLinePrefix('# ')} title={t(lang, 'Заголовок 1')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated hover:text-ink dark:hover:text-dark-text"><Heading1 className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => applyLinePrefix('## ')} title={t(lang, 'Заголовок (##)')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated hover:text-ink dark:hover:text-dark-text"><Heading2 className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => applyLinePrefix('### ')} title={t(lang, 'Заголовок 3')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated hover:text-ink dark:hover:text-dark-text"><Heading3 className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => applyLinePrefix('> ')} title={t(lang, 'Цитата')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated hover:text-ink dark:hover:text-dark-text"><Quote className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => applyLinePrefix('- ')} title={t(lang, 'Список')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated hover:text-ink dark:hover:text-dark-text"><List className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => applyLinePrefix('- [ ] ')} title={t(lang, 'Чек-лист')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated hover:text-ink dark:hover:text-dark-text"><CheckSquare className="w-3.5 h-3.5" /></button>
            <div className="w-px h-4 bg-border-light dark:bg-dark-border mx-1" />
            <button type="button" onClick={() => { const ta = textareaRef.current; const pos = ta ? ta.selectionStart : currentNode.content.length; replaceRange(pos, pos, '\n| Колонка 1 | Колонка 2 |\n| --- | --- |\n| Текст | Текст |\n', pos + 3, pos + 12); }} title={t(lang, 'Таблица')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated hover:text-ink dark:hover:text-dark-text"><Table className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={insertSceneBreak} title={t(lang, 'Разделитель сцен')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated hover:text-ink dark:hover:text-dark-text"><Minus className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => applyWrap('[[', ']]', t(lang, 'ссылка'))} title={t(lang, 'Вики-ссылка')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated hover:text-ink dark:hover:text-dark-text"><Link2 className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={handleSplitAtCursor} title={t(lang, 'Разделить документ на курсоре')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated hover:text-ink dark:hover:text-dark-text"><Scissors className="w-3.5 h-3.5" /></button>
            <div ref={caseMenuRef} className="relative">
              <button type="button" onClick={() => setCaseMenuOpen((v) => !v)} title={t(lang, 'Регистр текста')} className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated hover:text-ink dark:hover:text-dark-text"><CaseSensitive className="w-3.5 h-3.5" /></button>
              {caseMenuOpen && (
                <div className="keth-popover absolute left-0 top-full mt-1 w-40 max-w-[calc(100vw-16px)] rounded-lg border border-border-light dark:border-dark-border bg-paper dark:bg-dark-surface shadow-xl p-1 z-40 text-xs">
                  <button type="button" onClick={() => applyCaseTransform('upper')} className="w-full text-left px-2 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">{t(lang, 'ВСЕ ПРОПИСНЫЕ')}</button>
                  <button type="button" onClick={() => applyCaseTransform('lower')} className="w-full text-left px-2 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">{t(lang, 'все строчные')}</button>
                  <button type="button" onClick={() => applyCaseTransform('sentence')} className="w-full text-left px-2 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">{t(lang, 'Как в предложении')}</button>
                  <button type="button" onClick={() => applyCaseTransform('title')} className="w-full text-left px-2 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">{t(lang, 'Каждое Слово')}</button>
                </div>
              )}
            </div>
            <button type="button" onClick={applyTypography} title={t(lang, 'Умная типографика')} className="px-2 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated hover:text-ink dark:hover:text-dark-text flex items-center gap-1 text-[11px]"><Wand2 className="w-3.5 h-3.5" /><span>{t(lang, 'Типографика')}</span></button>
            <button type="button" onClick={openCommentForSelection} title={t(lang, 'Добавить заметку на полях')} className="px-2 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated hover:text-ink dark:hover:text-dark-text flex items-center gap-1 text-[11px]"><MessageSquarePlus className="w-3.5 h-3.5" /><span>{t(lang, 'Комментарий')}</span></button>
          </div>
          {commentDraft && (
            <div className="mt-2 p-2.5 rounded-lg border border-accent/35 bg-paper-surface dark:bg-dark-surface space-y-2">
              {commentDraft.quote && (
                <div className="text-xs italic text-ink-secondary dark:text-dark-text-secondary border-l-2 border-accent pl-2 line-clamp-2">
                  «{commentDraft.quote}»
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  autoFocus
                  value={commentDraft.body}
                  onChange={(e) => setCommentDraft((d) => (d ? { ...d, body: e.target.value } : d))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveMarginComment();
                    if (e.key === 'Escape') setCommentDraft(null);
                  }}
                  placeholder={t(lang, 'Текст комментария на полях...')}
                  className="input text-xs flex-1 py-1.5"
                />
                <button type="button" onClick={saveMarginComment} className="btn btn-primary text-xs py-1 px-3">{t(lang, 'Сохранить')}</button>
                <button type="button" onClick={() => setCommentDraft(null)} className="btn btn-secondary text-xs py-1 px-2"><X className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Track Changes Banner */}
      {isTrackingChanges && trackDiff && currentNode.kind === 'document' && (
        <div className="mx-6 mb-2 p-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/8 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <GitCompare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="font-semibold">{t(lang, 'Режим правок')}</span>
            <span className="text-emerald-700 dark:text-emerald-300 font-mono">+{trackDiff.added}</span>
            <span className="text-rose-700 dark:text-rose-300 font-mono">-{trackDiff.removed}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTrackBaseline(null)}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-700"
            >
              {t(lang, 'Принять все')}
            </button>
            <button
              type="button"
              onClick={() => {
                if (trackBaseline) {
                  pushDocSnapshot(currentNode.id, currentNode.content, 0, 0, true);
                  updateNode(currentNode.id, { content: trackBaseline.text });
                }
                setTrackBaseline(null);
              }}
              className="px-2.5 py-1 rounded-lg border border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10"
            >
              {t(lang, 'Откатить')}
            </button>
          </div>
        </div>
      )}

      <div className={`flex-1 flex min-h-0 overflow-hidden ${(previewOpen || styleHighlightOpen || outlineOpen || isTrackingChanges || Boolean(splitDoc)) && currentNode.kind === 'document' ? 'divide-x divide-border-light dark:divide-dark-border' : ''}`}>
        {outlineOpen && currentNode.kind === 'document' && (
          <aside className="w-56 shrink-0 overflow-y-auto custom-scrollbar bg-paper-surface/50 dark:bg-dark-surface/50 p-3 space-y-2 hidden sm:block">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-ink-tertiary">
              <span>{t(lang, 'Оглавление')}</span>
              <button type="button" onClick={() => setOutlineOpen(false)} className="hover:text-ink dark:hover:text-dark-text"><X className="w-3.5 h-3.5" /></button>
            </div>
            {headingsOutline.length === 0 ? (
              <p className="text-[11px] text-ink-tertiary leading-relaxed">{t(lang, 'Добавьте заголовки (# / ## / ###), чтобы увидеть структуру документа.')}</p>
            ) : (
              <div className="space-y-1">
                {headingsOutline.map((h, hi) => (
                  <button
                    key={hi}
                    type="button"
                    onClick={() => scrollToOffset(h.offset, h.offset, true)}
                    className={`w-full text-left py-1 pr-2 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-xs flex items-center justify-between gap-1 ${
                      h.level === 1 ? 'pl-1 font-bold' : h.level === 2 ? 'pl-3 font-medium' : 'pl-5 text-ink-secondary'
                    }`}
                  >
                    <span className="truncate">{h.text}</span>
                    <span className="text-[10px] text-ink-tertiary tabular-nums shrink-0">{h.wordsInSection}</span>
                  </button>
                ))}
              </div>
            )}
          </aside>
        )}
        <div
          ref={scrollContainerRef}
          className={`flex-1 overflow-y-auto custom-scrollbar relative ${previewMode === 'read' && previewOpen && currentNode.kind === 'document' ? 'hidden' : ''} ${focusMode ? '' : 'p-6 pt-2'}`}
          style={{ paddingBottom: keyboardHeight > 0 ? keyboardHeight : typewriter ? '45vh' : undefined }}
        >
          <div
            className={`editor-page-wrap ${focusMode ? 'mx-auto w-full relative' : 'relative'}`}
            style={{ maxWidth: contentWidth > 0 ? contentWidth : undefined, margin: '0 auto', transition: 'max-width 300ms ease-in-out' }}
          >
            {currentNode.kind === 'folder' ? (
              <div className="space-y-6 pb-16">
                <div className="border-b border-border-light dark:border-dark-border pb-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-accent dark:text-dark-accent font-semibold">
                      {t(lang, 'Сквозной режим папки (Scrivenings)')}
                    </div>
                    <h2 className="text-2xl font-bold mt-0.5">{displayTitle(currentNode, lang)}</h2>
                  </div>
                  <div className="text-xs text-ink-secondary dark:text-dark-text-secondary">
                    {folderDocs.length} {t(lang, 'док.')} · {folderDocs.reduce((s, d) => s + nodeOwnWordCount(d), 0)} {t(lang, 'слов')}
                  </div>
                </div>
                {folderDocs.length === 0 ? (
                  <p className="text-sm text-ink-tertiary">{t(lang, 'В этой папке пока нет документов.')}</p>
                ) : (
                  folderDocs.map((doc, idx) => {
                    const isNonTextChild = isArtboardNode(doc) || isBinaryMediaNode(doc);
                    return (
                    <div key={doc.id} className="space-y-2 pb-6 border-b border-dashed border-border-light dark:border-dark-border last:border-b-0">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => selectNode(doc)}
                          className="flex items-center gap-2 text-sm font-semibold text-accent dark:text-dark-accent hover:underline"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>{idx + 1}. {displayTitle(doc, lang)}</span>
                        </button>
                        <span className="text-[11px] text-ink-tertiary">
                          {isNonTextChild ? (doc.synopsis || t(lang, 'Графический холст')) : `${nodeOwnWordCount(doc)} ${t(lang, 'слов')}`}
                        </span>
                      </div>
                      {isNonTextChild ? (
                        <button
                          type="button"
                          onClick={() => selectNode(doc)}
                          className="w-full text-left px-3.5 py-2.5 rounded-xl border border-border-light dark:border-dark-border bg-paper-surface/70 dark:bg-dark-surface/70 hover:border-accent/60 text-xs text-ink-secondary dark:text-dark-text-secondary transition-colors"
                        >
                          {isArtboardNode(doc)
                            ? `${t(lang, 'Графический холст')} · ${doc.synopsis || ''} — ${t(lang, 'нажмите, чтобы открыть в графическом редакторе')}`
                            : `${displayFileName(doc, lang)} — ${t(lang, 'нажмите, чтобы открыть файл')}`}
                        </button>
                      ) : (
                        <textarea
                          data-editor-writing="true"
                          value={doc.content}
                          onChange={(e) => updateNode(doc.id, { content: e.target.value })}
                          rows={Math.max(4, Math.min(20, doc.content.split('\n').length + 1))}
                          className={`w-full resize-y bg-transparent border-none outline-none ${fontClass} focus:ring-0`}
                          style={{ fontSize: `${editorFontSize}px`, lineHeight, fontFamily }}
                          placeholder={t(lang, 'Начните писать...')}
                          spellCheck={spellcheck}
                        />
                      )}
                    </div>
                    );
                  })
                )}
              </div>
            ) : (
              <>
                {wikiQuery && wikiMatches.length > 0 && (
                  <div className="mb-2 rounded-lg border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface shadow-lg p-1 max-w-xs z-20">
                    <div className="px-2 py-0.5 text-[10px] uppercase tracking-wide text-ink-tertiary dark:text-dark-text-tertiary">
                      {t(lang, 'Связать заметку')}
                    </div>
                    {wikiMatches.map((doc, idx) => (
                      <button
                        key={doc.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          insertWikiSuggestion(displayTitle(doc, lang));
                        }}
                        className={`w-full text-left px-2 py-1 rounded text-xs truncate flex items-center justify-between ${idx === wikiIndex ? 'bg-accent/15 text-accent dark:text-dark-accent' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}
                      >
                        <span className="truncate">{displayTitle(doc, lang)}</span>
                        {doc.tags[0] && <span className="text-[10px] text-ink-tertiary ml-2">#{doc.tags[0]}</span>}
                      </button>
                    ))}
                  </div>
                )}
                {slashQuery && slashItems.length > 0 && (
                  <div className="mb-2">
                    <SlashCommandMenu
                      lang={lang}
                      items={slashItems}
                      activeIndex={slashIndex}
                      onHover={setSlashIndex}
                      onSelect={insertSlashCommand}
                    />
                  </div>
                )}
                <textarea
                  ref={textareaRef}
                  data-editor-writing="true"
                  value={currentNode.content}
                  onChange={handleContentChange}
                  onKeyDown={handleEditorKeyDown}
                  onContextMenu={(e) => {
                    const ta = e.currentTarget;
                    const val = ta.value;
                    const s = ta.selectionStart ?? 0;
                    const en = ta.selectionEnd ?? 0;
                    const sel = val.slice(s, en);
                    const hasSel = sel.length > 0;
                    const h = getDocHist(currentNode.id);
                    const menuItems: ContextMenuItem[] = [
                      {
                        id: 'ed-undo',
                        label: t(lang, 'Отменить'),
                        icon: Undo2,
                        shortcut: 'Ctrl+Z',
                        disabled: h.past.length === 0,
                        onSelect: () => {
                          if (h.past.length === 0) return;
                          const prev = h.past.pop()!;
                          h.future.push({ text: ta.value, start: s, end: en });
                          updateNode(currentNode.id, { content: prev.text });
                          requestAnimationFrame(() => {
                            ta.focus();
                            ta.setSelectionRange(Math.min(prev.start, prev.text.length), Math.min(prev.end, prev.text.length));
                          });
                        },
                      },
                      {
                        id: 'ed-redo',
                        label: t(lang, 'Повторить'),
                        icon: Redo2,
                        shortcut: 'Ctrl+Shift+Z',
                        disabled: h.future.length === 0,
                        onSelect: () => {
                          if (h.future.length === 0) return;
                          const next = h.future.pop()!;
                          h.past.push({ text: ta.value, start: s, end: en });
                          updateNode(currentNode.id, { content: next.text });
                          requestAnimationFrame(() => {
                            ta.focus();
                            ta.setSelectionRange(Math.min(next.start, next.text.length), Math.min(next.end, next.text.length));
                          });
                        },
                      },
                      { type: 'separator' },
                      {
                        id: 'ed-cut',
                        label: t(lang, 'Вырезать'),
                        icon: Scissors,
                        shortcut: 'Ctrl+X',
                        disabled: !hasSel,
                        onSelect: () => {
                          void copyTextToClipboard(sel);
                          replaceRange(s, en, '', s, s);
                        },
                      },
                      {
                        id: 'ed-copy',
                        label: t(lang, 'Копировать'),
                        icon: Copy,
                        shortcut: 'Ctrl+C',
                        disabled: !hasSel,
                        onSelect: () => { void copyTextToClipboard(sel); },
                      },
                      {
                        id: 'ed-paste',
                        label: t(lang, 'Вставить'),
                        icon: ClipboardPaste,
                        shortcut: 'Ctrl+V',
                        onSelect: () => {
                          void readTextFromClipboard().then((clip) => {
                            if (clip) replaceRange(s, en, clip, s + clip.length, s + clip.length);
                          });
                        },
                      },
                      {
                        id: 'ed-select-all',
                        label: t(lang, 'Выделить всё'),
                        icon: CheckSquare,
                        shortcut: 'Ctrl+A',
                        disabled: val.length === 0,
                        onSelect: () => { ta.focus(); ta.select(); },
                      },
                      { type: 'separator' },
                      {
                        id: 'ed-format-sub',
                        label: t(lang, 'Форматирование'),
                        icon: Type,
                        submenu: [
                          { id: 'fmt-bold', label: t(lang, 'Жирный'), icon: Bold, shortcut: 'Ctrl+B', onSelect: () => applyWrap('**', '**', t(lang, 'текст')) },
                          { id: 'fmt-italic', label: t(lang, 'Курсив'), icon: Italic, shortcut: 'Ctrl+I', onSelect: () => applyWrap('*', '*', t(lang, 'текст')) },
                          { id: 'fmt-strike', label: t(lang, 'Зачёркнутый'), icon: Strikethrough, onSelect: () => applyWrap('~~', '~~', t(lang, 'текст')) },
                          { id: 'fmt-code', label: t(lang, 'Код'), icon: Code, onSelect: () => applyWrap('`', '`', t(lang, 'код')) },
                          { id: 'fmt-wiki', label: t(lang, 'Вики-ссылка [[...]]'), icon: Link2, onSelect: () => applyWrap('[[', ']]', t(lang, 'Заметка')) },
                          { type: 'separator' },
                          { id: 'fmt-h1', label: t(lang, 'Заголовок 1'), icon: Heading1, onSelect: () => applyLinePrefix('# ') },
                          { id: 'fmt-h2', label: t(lang, 'Заголовок 2'), icon: Heading2, onSelect: () => applyLinePrefix('## ') },
                          { id: 'fmt-h3', label: t(lang, 'Заголовок 3'), icon: Heading3, onSelect: () => applyLinePrefix('### ') },
                          { id: 'fmt-quote', label: t(lang, 'Цитата'), icon: Quote, onSelect: () => applyLinePrefix('> ') },
                          { id: 'fmt-list', label: t(lang, 'Список'), icon: List, onSelect: () => applyLinePrefix('- ') },
                          { id: 'fmt-check', label: t(lang, 'Чекбокс'), icon: CheckSquare, onSelect: () => applyLinePrefix('- [ ] ') },
                        ],
                      },
                      {
                        id: 'ed-transform-sub',
                        label: t(lang, 'Строки и текст'),
                        icon: Wand2,
                        submenu: [
                          {
                            id: 'tr-dup-line',
                            label: t(lang, 'Дублировать строку'),
                            shortcut: 'Ctrl+Shift+D',
                            onSelect: () => {
                              const res = duplicateSelectionOrLine(ta.value, s, en);
                              replaceRange(0, ta.value.length, res.text, res.selectionStart, res.selectionEnd);
                            },
                          },
                          {
                            id: 'tr-del-line',
                            label: t(lang, 'Удалить строку'),
                            shortcut: 'Ctrl+Shift+K',
                            onSelect: () => {
                              const res = deleteCurrentLines(ta.value, s, en);
                              replaceRange(0, ta.value.length, res.text, res.selectionStart, res.selectionEnd);
                            },
                          },
                          {
                            id: 'tr-scene-break',
                            label: t(lang, 'Вставить разделитель сцены'),
                            icon: Minus,
                            onSelect: () => insertSceneBreak(),
                          },
                          {
                            id: 'tr-split-scene',
                            label: t(lang, 'Разделить документ в точке курсора'),
                            icon: Scissors,
                            disabled: s <= 0 || s >= val.length,
                            onSelect: () => { splitNodeAtOffset(currentNode.id, s); },
                          },
                          { type: 'separator' },
                          {
                            id: 'tr-upper',
                            label: t(lang, 'ВЕРХНИЙ РЕГИСТР'),
                            disabled: !hasSel,
                            onSelect: () => {
                              const next = transformCase(sel, 'upper');
                              replaceRange(s, en, next, s, s + next.length);
                            },
                          },
                          {
                            id: 'tr-lower',
                            label: t(lang, 'нижний регистр'),
                            disabled: !hasSel,
                            onSelect: () => {
                              const next = transformCase(sel, 'lower');
                              replaceRange(s, en, next, s, s + next.length);
                            },
                          },
                          {
                            id: 'tr-typo',
                            label: t(lang, 'Типографика («ёлочки», тире)'),
                            onSelect: () => {
                              const targetText = hasSel ? sel : ta.value;
                              const fixed = smartTypograph(targetText, lang);
                              if (hasSel) replaceRange(s, en, fixed, s, s + fixed.length);
                              else replaceRange(0, ta.value.length, fixed, s, en);
                            },
                          },
                        ],
                      },
                      { type: 'separator' },
                      {
                        id: 'ed-comment',
                        label: t(lang, 'Добавить комментарий на полях'),
                        icon: MessageSquarePlus,
                        onSelect: () => setCommentDraft({ quote: sel.slice(0, 120), body: '' }),
                      },
                      {
                        id: 'ed-find',
                        label: t(lang, 'Найти и заменить'),
                        icon: Search,
                        shortcut: 'Ctrl+F',
                        onSelect: () => {
                          setFindOpen(true);
                          if (hasSel && sel.length < 80 && !sel.includes('\n')) setFindText(sel);
                          requestAnimationFrame(() => findInputRef.current?.focus());
                        },
                      },
                      {
                        id: 'ed-view-mode',
                        label: t(lang, 'Режим просмотра'),
                        icon: Eye,
                        submenu: [
                          { id: 'vm-edit', label: t(lang, 'Редактор'), checked: previewMode === 'edit', onSelect: () => { setPreviewMode('edit'); setPreviewOpen(false); } },
                          { id: 'vm-split', label: t(lang, 'Сплит'), checked: previewMode === 'split', onSelect: () => { setPreviewMode('split'); setPreviewOpen(true); } },
                          { id: 'vm-read', label: t(lang, 'Чтение'), checked: previewMode === 'read', onSelect: () => { setPreviewMode('read'); setPreviewOpen(true); } },
                        ],
                      },
                      {
                        id: 'ed-focus',
                        label: focusMode ? t(lang, 'Выйти из режима фокуса') : t(lang, 'Режим фокуса'),
                        shortcut: 'F11',
                        onSelect: () => toggleFocusMode(),
                      },
                    ];
                    contextMenuManager.openFromEvent(e, menuItems, {
                      title: displayTitle(currentNode, lang),
                      subtitle: hasSel ? `${countWords(sel)} ${t(lang, 'слов')}` : `${words} ${t(lang, 'слов')}`,
                    });
                  }}
                  onSelect={(e) => syncSelection(e.currentTarget)}
                  onMouseUp={(e) => syncSelection(e.currentTarget)}
                  onClick={(e) => {
                    syncWikiAutocomplete(e.currentTarget.value, e.currentTarget.selectionStart);
                    syncSelection(e.currentTarget);
                  }}
                  onKeyUp={(e) => {
                    syncWikiAutocomplete(e.currentTarget.value, e.currentTarget.selectionStart);
                    syncSelection(e.currentTarget);
                  }}
                  className={`w-full min-h-full resize-none bg-transparent border-none outline-none ${fontClass} focus:ring-0 placeholder:text-ink-tertiary dark:placeholder:text-dark-text-tertiary`}
                  style={{ fontSize: `${editorFontSize}px`, lineHeight, fontFamily }}
                  placeholder={t(lang, 'Начните писать...')}
                  spellCheck={spellcheck}
                />
              </>
            )}
          </div>
        </div>

        {splitDoc && currentNode.kind === 'document' && (
          <div className="flex-1 flex flex-col min-w-0 bg-paper-surface/30 dark:bg-dark-surface/30 overflow-hidden">
            <div className="px-4 py-2 border-b border-border-light dark:border-dark-border flex items-center justify-between gap-2 bg-paper-surface dark:bg-dark-surface">
              <select
                value={splitDoc.id}
                onChange={(e) => setSplitDocId(e.target.value)}
                className="input text-xs py-1 flex-1 min-w-0"
              >
                {allDocs.slice(0, 300).map((d) => (
                  <option key={d.id} value={d.id}>
                    {displayTitle(d, lang)} ({nodeOwnWordCount(d)})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => { selectNode(splitDoc); setSplitDocId(currentNode.id); }}
                className="text-[11px] px-2 py-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary"
                title={t(lang, 'Поменять местами')}
              >
                ⇄
              </button>
              <button
                type="button"
                onClick={() => setSplitDocId(null)}
                className="p-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated"
                title={t(lang, 'Закрыть')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto custom-scrollbar p-6 pt-3">
              <textarea
                data-editor-writing="true"
                value={splitDoc.content}
                onChange={(e) => updateNode(splitDoc.id, { content: e.target.value })}
                className={`w-full min-h-full resize-none bg-transparent border-none outline-none ${fontClass} focus:ring-0`}
                style={{ fontSize: `${editorFontSize}px`, lineHeight, fontFamily }}
                placeholder={t(lang, 'Начните писать...')}
                spellCheck={spellcheck}
              />
            </div>
          </div>
        )}

        {styleHighlightOpen && styleHighlightAnalysis && currentNode.kind === 'document' && (
          <div data-editor-writing="true" className={`flex-1 overflow-y-auto custom-scrollbar p-6 pt-3 bg-paper-surface/30 dark:bg-dark-surface/30 ${fontClass}`} style={{ fontFamily }}>
            <div className="flex flex-wrap items-center gap-2 mb-4 pb-3 border-b border-border-light dark:border-dark-border text-xs font-sans">
              <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-200">
                {t(lang, 'Длинные (19+ слов):')} <b>{styleHighlightAnalysis.hardCount}</b>
              </span>
              <span className="px-2 py-0.5 rounded bg-red-500/20 text-red-800 dark:text-red-200">
                {t(lang, 'Очень сложные (28+):')} <b>{styleHighlightAnalysis.veryHardCount}</b>
              </span>
              <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-800 dark:text-purple-200">
                {t(lang, 'Усилители / канцелярит:')} <b>{styleHighlightAnalysis.weakCount}</b>
              </span>
            </div>
            <div style={{ maxWidth: contentWidth > 0 ? contentWidth : undefined, margin: '0 auto', fontSize: `${editorFontSize}px`, lineHeight }} className="space-y-3">
              {styleHighlightAnalysis.paragraphs.map((p, pi) =>
                p.empty ? (
                  <div key={pi} className="h-3" />
                ) : (
                  <p key={pi}>
                    {p.sentences.map((s, si) => (
                      <span
                        key={si}
                        onClick={() => scrollToOffset(s.start, s.end, true)}
                        className={`cursor-pointer hover:ring-1 hover:ring-accent/50 ${
                          s.level === 'veryHard'
                            ? 'bg-red-500/20 rounded px-0.5'
                            : s.level === 'hard'
                              ? 'bg-amber-400/20 rounded px-0.5'
                              : ''
                        }`}
                        title={s.weakHits.length ? `${t(lang, 'Усилители / канцелярит:')} ${s.weakHits.join(', ')}` : undefined}
                      >
                        {s.parts.map((part, pti) =>
                          part.weak ? (
                            <span key={pti} className="bg-purple-500/25 underline decoration-purple-500 decoration-wavy rounded px-0.5">
                              {part.text}
                            </span>
                          ) : (
                            <span key={pti}>{part.text}</span>
                          ),
                        )}
                      </span>
                    ))}
                  </p>
                ),
              )}
            </div>
          </div>
        )}

        {isTrackingChanges && trackDiff && currentNode.kind === 'document' && (
          <div data-editor-writing="true" className={`flex-1 overflow-y-auto custom-scrollbar p-6 pt-3 bg-paper-surface/30 dark:bg-dark-surface/30 ${fontClass}`} style={{ fontFamily }}>
            <div style={{ maxWidth: contentWidth > 0 ? contentWidth : undefined, margin: '0 auto', fontSize: `${editorFontSize}px`, lineHeight }} className="whitespace-pre-wrap">
              {trackDiff.chunks.map((ch, ci) =>
                ch.type === 'add' ? (
                  <ins key={ci} className="bg-emerald-500/20 text-emerald-900 dark:text-emerald-100 underline decoration-emerald-500 no-underline-skip rounded px-0.5">{ch.text}</ins>
                ) : ch.type === 'del' ? (
                  <del key={ci} className="bg-rose-500/20 text-rose-900 dark:text-rose-200 line-through rounded px-0.5">{ch.text}</del>
                ) : (
                  <span key={ci}>{ch.text}</span>
                ),
              )}
            </div>
          </div>
        )}

        {previewOpen && currentNode.kind === 'document' && (
          <div data-editor-writing="true" className={`flex-1 overflow-y-auto custom-scrollbar p-6 pt-3 bg-paper-surface/30 dark:bg-dark-surface/30 ${fontClass}`} style={{ fontFamily }}>
            <div style={{ maxWidth: contentWidth > 0 ? contentWidth : undefined, margin: '0 auto', fontSize: `${editorFontSize}px`, lineHeight }}>
              {previewBlocks.length === 0 ? (
                <p className="text-sm text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'Начните писать...')}</p>
              ) : (
                <div className="space-y-3">
                  {previewBlocks.map((b, bi) => renderMarkdownBlockNode(b, bi))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {!focusMode && (
        <div className="px-6 py-3 border-t border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface">
          <div className="flex items-center justify-between text-sm text-ink-secondary dark:text-dark-text-secondary">
            <div className="flex items-center gap-6 flex-wrap">
              <span>{t(lang, 'Слов:')} <span className="font-medium text-ink dark:text-dark-text">{words}</span></span>
              <span>{t(lang, 'Символов:')} <span className="font-medium text-ink dark:text-dark-text">{currentNode.content.length}</span></span>
              {editorSelection && editorSelection.chars > 0 && (
                <span className="text-accent dark:text-dark-accent">
                  {t(lang, 'Выделено:')} <b>{editorSelection.words}</b> ({editorSelection.chars})
                </span>
              )}
              {currentNode.wordTarget > 0 && (
                <span className="flex items-center gap-2">
                  <span>{t(lang, 'Цель:')} <span className="font-medium text-accent dark:text-dark-accent">{Math.min(100, Math.round((words / currentNode.wordTarget) * 100))}%</span> ({currentNode.wordTarget})</span>
                  <span className="w-20 h-1.5 rounded-full bg-paper-elevated dark:bg-dark-elevated overflow-hidden hidden sm:inline-block">
                    <span
                      className={`block h-full transition-all ${words >= currentNode.wordTarget ? 'bg-emerald-500' : 'bg-accent dark:bg-dark-accent'}`}
                      style={{ width: `${Math.min(100, Math.round((words / currentNode.wordTarget) * 100))}%` }}
                    />
                  </span>
                </span>
              )}
              <span className="text-xs text-ink-tertiary">~{Math.max(1, Math.ceil(words / 250))} {t(lang, 'стр.')}</span>
            </div>
            <span className="text-xs">~{readingMinutes} {t(lang, 'мин чтения')}</span>
          </div>
        </div>
      )}
      {styleOpen && score !== null && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setStyleOpen(false); }}>
          <div className="bg-paper dark:bg-dark-bg rounded-xl shadow-2xl border border-border-light dark:border-dark-border p-6 w-full max-w-sm">
            <div className="text-center mb-4">
              <div className="text-lg font-semibold">{t(lang, 'Стиль:')} <span className="text-accent dark:text-dark-accent">{score.toFixed(1)}</span>/10</div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => { setStyleOpen(false); setView('analytics'); }} className="btn btn-primary flex-1">{t(lang, 'Перейти в аналитику')}</button>
              <button onClick={() => setStyleOpen(false)} className="btn btn-secondary flex-1">{t(lang, 'Готово')}</button>
            </div>
          </div>
        </div>
      )}
        </>
      )}
      {hoverPreview && (
        <div
          style={{ left: hoverPreview.x, top: hoverPreview.y }}
          className="keth-popover fixed z-[10055] w-80 max-w-[calc(100vw-24px)] p-3.5 rounded-xl border border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg shadow-2xl pointer-events-none space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-accent dark:text-dark-accent truncate">
              {displayTitle(hoverPreview.doc, lang)}
            </span>
            <span className="text-[10px] text-ink-tertiary tabular-nums shrink-0">
              {countWords(hoverPreview.doc.content || '')} {t(lang, 'сл.')}
            </span>
          </div>
          {hoverPreview.doc.tags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {hoverPreview.doc.tags.slice(0, 4).map((tg) => (
                <span key={tg} className="px-1.5 py-0.5 rounded bg-accent/10 text-accent dark:text-dark-accent text-[10px]">
                  #{tg}
                </span>
              ))}
            </div>
          )}
          <div className="text-[11px] text-ink-secondary dark:text-dark-text-secondary whitespace-pre-wrap line-clamp-5 leading-relaxed">
            {(hoverPreview.doc.content || '').slice(0, 320) || t(lang, 'Пустой документ')}
          </div>
        </div>
      )}
    </div>
  );
}