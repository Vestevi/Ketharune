import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '../../store/useStore';
import type { Character, Place, Artifact, Source, Node as ProjectNode } from '../../types';
import { displayTitle, flattenDocuments, uid } from '../../utils/nodes';
import { formatBibliography, formatCitation, type CitationFormat } from '../../utils/citations';
import { downloadTextFile, exportStoryBibleToMarkdown } from '../../utils/exportOutline';
import { clipHtmlToMarkdown } from '../../utils/webClipper';
import { ConfirmDeleteButton } from '../ConfirmDeleteButton';
import { CrystalTabRail } from '../CrystalTabRail';
import { t } from '../../i18n';
import {
  Copy,
  Check,
  Download,
  ExternalLink,
  Network,
  LayoutGrid,
  Plus,
  Trash2,
  BookOpen,
  ChevronsUpDown,
  CornerUpLeft,
  Globe,
  X,
} from 'lucide-react';

function AutoTextarea({ value, onChange, className, placeholder }: { value: string; onChange: (v: string) => void; className?: string; placeholder?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return <textarea ref={ref} value={value} onChange={(e) => onChange(e.target.value)} rows={1} className={className} placeholder={placeholder} />;
}

function PronounInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const lang = useStore((s) => s.language);
  const [draft, setDraft] = useState('');
  const chips = value.split(/\s+/).filter(Boolean);
  const commit = () => {
    const val = draft.trim();
    if (val) onChange([...chips, val].join(' '));
    setDraft('');
  };
  const remove = (i: number) => onChange(chips.filter((_, xi) => xi !== i).join(' '));
  return (
    <div className="flex flex-wrap items-center gap-1 border border-border-light dark:border-dark-border rounded-md px-2 py-1 focus-within:ring-2 focus-within:ring-accent/40 min-h-[34px]">
      {chips.map((c, i) => (
        <span key={i} className="inline-flex items-center gap-1 text-xs bg-accent/10 text-accent dark:text-dark-accent rounded-full px-2 py-0.5">
          {c}
          <button type="button" onClick={() => remove(i)} className="opacity-70 hover:opacity-100 hover:text-red-500 leading-none">✕</button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); commit(); }
          else if (e.key === 'Backspace' && !draft && chips.length > 0) { remove(chips.length - 1); }
        }}
        placeholder={chips.length ? '' : t(lang, 'Местоимение + пробел')}
        className="flex-1 min-w-[90px] bg-transparent outline-none text-xs"
      />
    </div>
  );
}

type Tab = 'characters' | 'places' | 'artifacts' | 'sources' | 'custom';

const tabs: Array<{ id: Tab; label: string }> = [
  { id: 'characters', label: 'Персонажи' },
  { id: 'places', label: 'Места' },
  { id: 'artifacts', label: 'Артефакты' },
  { id: 'sources', label: 'Источники' },
  { id: 'custom', label: 'Свои объекты' },
];

type Detail = { id: string; key: string; value: string };
type CustomObj = { id: string; type: string; name: string; color: string; notes: string; details: Detail[] };
type RelationLink = { id: string; fromId: string; toId: string; kind: string; note: string };

const OBJ_TYPES = ['Персонаж', 'Место', 'Артефакт', 'Источник', 'Организация', 'Событие', 'Концепция', 'Свой тип'];
const COLORS = ['#d97706', '#2563eb', '#059669', '#dc2626', '#7c3aed', '#db2777', '#0891b2', '#ca8a04'];
const SOURCE_KINDS = ['book', 'article', 'web', 'archive', 'interview', 'other'];
const RELATION_KINDS: Array<{ label: string; color: string }> = [
  { label: 'Союзник', color: '#059669' },
  { label: 'Враг', color: '#dc2626' },
  { label: 'Семья', color: '#2563eb' },
  { label: 'Любовь', color: '#db2777' },
  { label: 'Наставник', color: '#7c3aed' },
  { label: 'Соперник', color: '#d97706' },
];

function DetailAdder({ onAdd }: { onAdd: (key: string) => void }) {
  const lang = useStore((s) => s.language);
  const [name, setName] = useState('');
  const submit = () => { const k = name.trim(); if (k) { onAdd(k); setName(''); } };
  return (
    <div className="flex items-center gap-1 mt-1">
      <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }} placeholder={t(lang, 'Название детали')} className="input text-xs flex-1" />
      <button onClick={submit} className="text-[11px] px-2 py-1 rounded bg-accent/10 text-accent dark:text-dark-accent">{t(lang, 'Добавить')}</button>
    </div>
  );
}

function DetailList({ details, onChange }: { details: Detail[]; onChange: (d: Detail[]) => void }) {
  const lang = useStore((s) => s.language);
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= details.length) return;
    const next = [...details];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const rename = (id: string, key: string) => onChange(details.map((x) => (x.id === id ? { ...x, key } : x)));
  const [armedId, setArmedId] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!armedId) return;
    const h = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setArmedId(null);
    };
    document.addEventListener('pointerdown', h, true);
    return () => document.removeEventListener('pointerdown', h, true);
  }, [armedId]);
  const clearText = (id: string) => { onChange(details.map((x) => (x.id === id ? { ...x, value: '' } : x))); setArmedId(null); };
  const removeDetail = (id: string) => { onChange(details.filter((x) => x.id !== id)); setArmedId(null); };
  return (
    <div ref={wrapRef} className="space-y-2 mt-1">
      {details.map((d, i) => (
        <div key={d.id} className="rounded-md border border-border-light dark:border-dark-border p-2">
          <div className="flex items-center gap-1 mb-1">
            <input
              value={d.key}
              onChange={(e) => rename(d.id, e.target.value)}
              placeholder={t(lang, 'Название')}
              className="flex-1 min-w-0 bg-transparent text-[11px] font-medium text-ink dark:text-dark-text outline-none border-b border-transparent focus:border-accent/50"
            />
            <div className="flex items-center">
              <button onClick={() => move(i, -1)} disabled={i === 0} title={t(lang, 'Выше')} className="text-ink-tertiary hover:text-accent disabled:opacity-30 px-1">↑</button>
              <button onClick={() => move(i, 1)} disabled={i === details.length - 1} title={t(lang, 'Ниже')} className="text-ink-tertiary hover:text-accent disabled:opacity-30 px-1">↓</button>
            </div>
            {armedId === d.id ? (
              <div className="flex items-center gap-1">
                <button onClick={() => removeDetail(d.id)} className="text-[10px] px-2 py-0.5 rounded bg-red-500/10 text-red-500 hover:bg-red-500/20">{t(lang, 'Удалить деталь')}</button>
                <button onClick={() => clearText(d.id)} className="text-[10px] px-2 py-0.5 rounded bg-red-500 text-white">{t(lang, 'Удалить текст')}</button>
                <button onClick={() => setArmedId(null)} className="text-[10px] px-2 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated">{t(lang, 'Отмена')}</button>
              </div>
            ) : (
              <button onClick={() => setArmedId(d.id)} title={t(lang, 'Удалить')} className="text-red-500 hover:bg-red-500/10 rounded px-1">✕</button>
            )}
          </div>
          <AutoTextarea value={d.value} onChange={(v) => onChange(details.map((x) => (x.id === d.id ? { ...x, value: v } : x)))} className="textarea text-xs" placeholder={t(lang, 'Значение...')} />
        </div>
      ))}
    </div>
  );
}

function FieldAdder({ labels, onRestore }: { labels: string[]; onRestore: (label: string) => void }) {
  const lang = useStore((s) => s.language);
  if (labels.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1 mt-1 pt-1 border-t border-border-light dark:border-dark-border">
      <span className="text-[10px] text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'Вернуть:')}</span>
      {labels.map((l) => (
        <button key={l} onClick={() => onRestore(l)} className="text-[10px] px-2 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/10">+ {t(lang, l)}</button>
      ))}
    </div>
  );
}

function SourceTagsInput({ value, onCommit, placeholder, className }: { value: string[]; onCommit: (tags: string[]) => void; placeholder?: string; className?: string }) {
  const joined = (value || []).join(', ');
  const [draft, setDraft] = useState(joined);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(joined);
  }, [joined, focused]);
  const commit = (raw: string) => {
    onCommit(Array.from(new Set(raw.split(',').map((x) => x.trim()).filter(Boolean))));
  };
  return (
    <input
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => { setFocused(false); commit(draft); }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit(draft);
          (e.currentTarget as HTMLInputElement).blur();
        }
      }}
      className={className}
      placeholder={placeholder}
    />
  );
}

export function ResearchView() {
  const currentProject = useStore((s) => s.currentProject);
  const updateProject = useStore((s) => s.updateProject);
  const addChild = useStore((s) => s.addChild);
  const selectNode = useStore((s) => s.selectNode);
  const setView = useStore((s) => s.setView);
  const insertIntoActiveDoc = useStore((s) => s.insertIntoActiveDoc);
  const lang = useStore((s) => s.language);

  const [tab, setTab] = useState<Tab>('characters');
  const [clipperOpen, setClipperOpen] = useState(false);
  const [clipTitle, setClipTitle] = useState('');
  const [clipUrl, setClipUrl] = useState('');
  const [clipTags, setClipTags] = useState('');
  const [clipRaw, setClipRaw] = useState('');
  const [clipAddSource, setClipAddSource] = useState(true);
  const [charView, setCharView] = useState<'cards' | 'matrix'>('cards');
  const [compactCards, setCompactCards] = useState(false);
  const [custom, setCustom] = useState<CustomObj[]>([]);
  const [details, setDetails] = useState<Record<string, Detail[]>>({});
  const [removed, setRemoved] = useState<Record<string, string[]>>({});
  const [relations, setRelations] = useState<RelationLink[]>([]);
  const [newRel, setNewRel] = useState<{ fromId: string; toId: string; kind: string; note: string }>({
    fromId: '',
    toId: '',
    kind: 'Союзник',
    note: '',
  });
  const [citeFormat, setCiteFormat] = useState<CitationFormat>('gost');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [armedField, setArmedField] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const loadedKeyRef = useRef<string | null>(null);

  const pid = currentProject?.id;
  const storeKey = `ketharune.research.${pid || 'none'}`;

  useEffect(() => {
    loadedKeyRef.current = null;
    try {
      const raw = localStorage.getItem(storeKey);
      if (raw) {
        const d = JSON.parse(raw) as {
          custom?: CustomObj[];
          details?: Record<string, Detail[]>;
          removed?: Record<string, string[]>;
          relations?: RelationLink[];
        };
        setCustom(d.custom || []);
        setDetails(d.details || {});
        setRemoved(d.removed || {});
        setRelations(d.relations || []);
      } else {
        setCustom([]); setDetails({}); setRemoved({}); setRelations([]);
      }
    } catch { setCustom([]); setDetails({}); setRemoved({}); setRelations([]); }
    loadedKeyRef.current = storeKey;
  }, [storeKey]);

  useEffect(() => {
    if (loadedKeyRef.current !== storeKey) return;
    const timer = setTimeout(() => {
      try { localStorage.setItem(storeKey, JSON.stringify({ custom, details, removed, relations })); } catch { /* ignore */ }
    }, 300);
    return () => clearTimeout(timer);
  }, [custom, details, removed, relations, storeKey]);

  const projectBinder = currentProject?.binder;
  const projectCharacters = currentProject?.characters;
  const projectPlaces = currentProject?.places;
  const projectArtifacts = currentProject?.artifacts;

  const allDocs = useMemo(
    () => (projectBinder ? flattenDocuments(projectBinder) : []),
    [projectBinder],
  );

  // Auto-scanned scene mentions (capped for instant performance on huge vaults)
  const mentionMap = useMemo(() => {
    const map = new Map<string, Array<{ id: string; title: string; count: number }>>();
    if (!projectCharacters || !projectPlaces || !projectArtifacts || allDocs.length > 1500) return map;
    const names = [
      ...projectCharacters.map((c) => c.name),
      ...projectPlaces.map((pl) => pl.name),
      ...projectArtifacts.map((a) => a.name),
    ].filter((n) => n && n.trim().length >= 2);
    const uniqueNames = Array.from(new Set(names));

    const lowerDocs = allDocs
      .filter((doc) => doc.mediaKind !== 'artboard' && Boolean(doc.content))
      .map((doc) => ({ id: doc.id, title: displayTitle(doc, lang), hay: doc.content.toLowerCase() }));

    for (const name of uniqueNames) {
      const lower = name.trim().toLowerCase();
      const hits: Array<{ id: string; title: string; count: number }> = [];
      for (const doc of lowerDocs) {
        const hay = doc.hay;
        let idx = hay.indexOf(lower);
        let count = 0;
        while (idx >= 0) {
          count++;
          idx = hay.indexOf(lower, idx + lower.length);
        }
        if (count > 0) hits.push({ id: doc.id, title: doc.title, count });
      }
      if (hits.length > 0) map.set(name, hits);
    }
    return map;
  }, [projectCharacters, projectPlaces, projectArtifacts, allDocs, lang]);

  if (!currentProject) return null;
  const p = currentProject;
  const docById = new Map(allDocs.map((d) => [d.id, d]));

  const matchFull = (...fields: Array<string | undefined>) => {
    const query = q.trim().toLowerCase();
    if (!query) return true;
    return fields.some((f) => (f || '').toLowerCase().includes(query));
  };

  const isRemoved = (objId: string, label: string) => (removed[objId] || []).includes(label);
  const removeField = (objId: string, label: string) => setRemoved({ ...removed, [objId]: [...(removed[objId] || []), label] });
  const restoreField = (objId: string, label: string) => setRemoved({ ...removed, [objId]: (removed[objId] || []).filter((x) => x !== label) });

  const addCharacter = () =>
    updateProject({
      characters: [
        ...p.characters,
        {
          id: uid('char'), name: 'Новый персонаж', role: '', pronouns: '', goal: '', need: '',
          flaw: '', fear: '', arc: '', appearance: '', voice: '', backstory: '', relations: '',
          notes: '', color: COLORS[p.characters.length % COLORS.length],
        } as Character,
      ],
    });
  const addPlace = () =>
    updateProject({
      places: [...p.places, { id: uid('place'), name: 'Новое место', atmosphere: '', purpose: '', description: '', notes: '' } as Place],
    });
  const addArtifact = () =>
    updateProject({
      artifacts: [...p.artifacts, { id: uid('art'), name: 'Новый артефакт', kind: '', significance: '', description: '' } as Artifact],
    });
  const addSource = () =>
    updateProject({
      sources: [
        ...p.sources,
        {
          id: uid('src'), citekey: '', kind: 'book', authors: '', year: '', title: 'Новый источник',
          container: '', publisher: '', place: '', url: '', accessed: '', abstractText: '', excerpt: '', tags: [],
        } as Source,
      ],
    });
  const addCustom = (type = 'Свой тип') =>
    setCustom([...custom, { id: uid('cust'), type, name: t(lang, 'Новый объект'), color: COLORS[custom.length % COLORS.length], notes: '', details: [] }]);

  const field = (objId: string, label: string, value: string, onChange: (v: string) => void, area = false) => {
    if (isRemoved(objId, label)) return null;
    const fkey = `${objId}::${label}`;
    return (
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-[11px] font-medium text-ink-secondary dark:text-dark-text-secondary">{t(lang, label)}</label>
          {armedField === fkey ? (
            <div className="flex items-center gap-1">
              <button onClick={() => { removeField(objId, label); setArmedField(null); }} className="text-[10px] px-2 py-0.5 rounded bg-red-500/10 text-red-500 hover:bg-red-500/20">{t(lang, 'Удалить')}</button>
              <button onClick={() => { onChange(''); setArmedField(null); }} className="text-[10px] px-2 py-0.5 rounded bg-red-500 text-white">{t(lang, 'Удалить текст')}</button>
              <button onClick={() => setArmedField(null)} className="text-[10px] px-2 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated">{t(lang, 'Отмена')}</button>
            </div>
          ) : (
            <button onClick={() => setArmedField(fkey)} title={t(lang, 'Удалить поле')} className="text-red-500 hover:bg-red-500/10 rounded px-1">✕</button>
          )}
        </div>
        {area ? (
          <AutoTextarea value={value} onChange={onChange} className="textarea text-xs" />
        ) : (
          <input value={value} onChange={(e) => onChange(e.target.value)} className="input text-xs" />
        )}
      </div>
    );
  };

  const updChar = (id: string, u: Partial<Character>) =>
    updateProject({ characters: p.characters.map((x) => (x.id === id ? { ...x, ...u } : x)) });
  const updPlace = (id: string, u: Partial<Place>) =>
    updateProject({ places: p.places.map((x) => (x.id === id ? { ...x, ...u } : x)) });
  const updArt = (id: string, u: Partial<Artifact>) =>
    updateProject({ artifacts: p.artifacts.map((x) => (x.id === id ? { ...x, ...u } : x)) });
  const updSrc = (id: string, u: Partial<Source>) =>
    updateProject({ sources: p.sources.map((x) => (x.id === id ? { ...x, ...u } : x)) });

  const renderDetails = (objId: string) => {
    const list = details[objId] || [];
    const setList = (next: Detail[]) => setDetails({ ...details, [objId]: next });
    return (
      <div className="mt-2">
        {list.length > 0 && <DetailList details={list} onChange={setList} />}
        <DetailAdder onAdd={(key) => setList([...list, { id: uid('det'), key, value: '' }])} />
      </div>
    );
  };

  const renderMentions = (entityName: string) => {
    const hits = mentionMap.get(entityName);
    if (!hits || hits.length === 0) return null;
    const total = hits.reduce((s, h) => s + h.count, 0);
    return (
      <div className="pt-1.5 border-t border-border-light/60 dark:border-dark-border/60 space-y-1">
        <div className="text-[10px] font-medium text-ink-tertiary">
          {t(lang, 'Упоминания в тексте:')} {total} ({hits.length} {t(lang, 'сцен')})
        </div>
        <div className="flex flex-wrap gap-1">
          {hits.slice(0, 5).map((h) => (
            <button
              key={h.id}
              onClick={() => {
                const doc = docById.get(h.id);
                if (doc) { selectNode(doc); setView('editor'); }
              }}
              className="text-[10px] px-1.5 py-0.5 rounded bg-accent/10 text-accent dark:text-dark-accent hover:bg-accent/20 flex items-center gap-0.5"
            >
              <ExternalLink className="w-2.5 h-2.5" />
              <span className="truncate max-w-[110px]">{h.title}</span>
              <span className="opacity-70">×{h.count}</span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  const head = (
    name: string,
    onName: (v: string) => void,
    onDel: () => void,
    opts?: { color?: string; onColor?: (c: string) => void; insertSnippet?: string; onDuplicate?: () => void },
  ) => (
    <div className="flex items-center gap-1.5">
      {opts?.color !== undefined && (
        opts.onColor ? (
          <input
            type="color"
            value={opts.color}
            onChange={(e) => opts.onColor!(e.target.value)}
            title={t(lang, 'Цвет карточки')}
            className="w-4 h-4 rounded-full cursor-pointer bg-transparent border-none p-0 shrink-0"
          />
        ) : (
          <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: opts.color }} />
        )
      )}
      <input value={name} onChange={(e) => onName(e.target.value)} className="flex-1 min-w-0 font-semibold text-sm bg-transparent border-none outline-none" />
      {opts?.insertSnippet && (
        <button
          type="button"
          onClick={() => insertIntoActiveDoc(opts.insertSnippet!)}
          title={t(lang, 'Вставить ссылку в редактор')}
          className="p-1 rounded text-ink-tertiary hover:text-accent hover:bg-accent/10"
        >
          <CornerUpLeft className="w-3.5 h-3.5" />
        </button>
      )}
      {opts?.onDuplicate && (
        <button
          type="button"
          onClick={opts.onDuplicate}
          title={t(lang, 'Дублировать')}
          className="p-1 rounded text-ink-tertiary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated"
        >
          <Copy className="w-3.5 h-3.5" />
        </button>
      )}
      <ConfirmDeleteButton onConfirm={onDel} />
    </div>
  );

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    } catch { /* ignore */ }
  };

  const addRelation = () => {
    if (!newRel.fromId || !newRel.toId || newRel.fromId === newRel.toId) return;
    setRelations((prev) => [...prev, { id: uid('rel'), ...newRel }]);
    setNewRel((r) => ({ ...r, note: '' }));
  };

  const slug = (p.title || 'bible').replace(/[^\p{L}\p{N}_-]+/gu, '_');

  const handleSaveClip = () => {
    if (!clipRaw.trim() && !clipTitle.trim()) return;
    const tagList = Array.from(new Set(clipTags.split(',').map((s) => s.trim()).filter(Boolean)));
    const title = clipTitle.trim() || t(lang, 'Веб-вырезка');
    const markdown = clipHtmlToMarkdown(clipRaw, {
      title,
      sourceUrl: clipUrl.trim() || undefined,
      tags: tagList,
    });
    const newDoc: ProjectNode = {
      id: uid('clip'),
      title,
      kind: 'document',
      docType: 'markdown',
      fileExt: 'md',
      mimeType: 'text/markdown',
      mediaKind: 'text',
      status: 'idea',
      label: 'blue',
      synopsis: clipUrl.trim() ? `${t(lang, 'Источник')}: ${clipUrl.trim()}` : '',
      notes: '',
      content: markdown,
      tags: tagList,
      comments: [],
      snapshots: [],
      children: [],
      wordTarget: 0,
      include: true,
      origin: 'web-clipper',
    };
    addChild(null, newDoc);
    if (clipAddSource && (clipUrl.trim() || title)) {
      updateProject({
        sources: [
          ...p.sources,
          {
            id: uid('src'),
            citekey: '',
            kind: 'web',
            authors: '',
            year: String(new Date().getFullYear()),
            title,
            container: '',
            publisher: '',
            place: '',
            url: clipUrl.trim(),
            accessed: new Date().toISOString().slice(0, 10),
            abstractText: '',
            excerpt: clipRaw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 260),
            tags: tagList,
          } as Source,
        ],
      });
    }
    setClipperOpen(false);
    setClipTitle('');
    setClipUrl('');
    setClipTags('');
    setClipRaw('');
    selectNode(newDoc);
    setView('editor');
  };

  return (
    <div data-tutorial="research-view" className="h-full flex flex-col bg-paper dark:bg-dark-bg">
      <div className="p-3 border-b border-border-light dark:border-dark-border flex items-center gap-2 flex-wrap bg-paper-surface/60 dark:bg-dark-surface/60">
        <CrystalTabRail activeKey={tab} className="inline-flex items-center gap-0.5 rounded-lg p-0.5 border border-border-light/70 dark:border-dark-border/70">
          {tabs.map((tb) => (
            <button
              key={tb.id}
              data-cg-item="true"
              data-cg-active={tab === tb.id ? 'true' : undefined}
              onClick={() => setTab(tb.id)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${tab === tb.id ? 'text-accent dark:text-dark-accent font-semibold' : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'}`}
            >
              {t(lang, tb.label)}
            </button>
          ))}
        </CrystalTabRail>

        {tab === 'characters' && (
          <CrystalTabRail activeKey={charView} className="flex items-center gap-0.5 rounded-lg border border-border-light dark:border-dark-border p-0.5 ml-1">
            <button
              data-cg-item="true"
              data-cg-active={charView === 'cards' ? 'true' : undefined}
              onClick={() => setCharView('cards')}
              className={`px-2 py-0.5 rounded-md text-xs font-medium flex items-center gap-1 transition-colors ${charView === 'cards' ? 'text-accent dark:text-dark-accent font-semibold' : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'}`}
            >
              <LayoutGrid className="w-3 h-3" /> {t(lang, 'Карточки')}
            </button>
            <button
              data-cg-item="true"
              data-cg-active={charView === 'matrix' ? 'true' : undefined}
              onClick={() => setCharView('matrix')}
              className={`px-2 py-0.5 rounded-md text-xs font-medium flex items-center gap-1 transition-colors ${charView === 'matrix' ? 'text-accent dark:text-dark-accent font-semibold' : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'}`}
            >
              <Network className="w-3 h-3" /> {t(lang, 'Связи')}
            </button>
          </CrystalTabRail>
        )}

        <div className="flex-1" />

        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t(lang, 'Поиск по всем полям...')} className="input text-xs w-44 py-1" />

        <button
          onClick={() => setClipperOpen(true)}
          className="text-xs px-2 py-1 rounded border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-1"
          title={t(lang, 'Сохранить веб-страницу или HTML в Markdown')}
        >
          <Globe className="w-3 h-3 text-accent dark:text-dark-accent" /> {t(lang, 'Веб-клиппер')}
        </button>

        <button
          onClick={() => setCompactCards((v) => !v)}
          className={`p-1.5 rounded border border-border-light dark:border-dark-border text-xs ${compactCards ? 'bg-accent/15 text-accent' : 'text-ink-secondary'}`}
          title={t(lang, 'Компактный / полный вид карточек')}
        >
          <ChevronsUpDown className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={() => downloadTextFile(`${slug}-bible.md`, exportStoryBibleToMarkdown(p), 'text/markdown;charset=utf-8')}
          className="text-xs px-2 py-1 rounded border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center gap-1"
          title={t(lang, 'Экспорт библии мира в Markdown')}
        >
          <Download className="w-3 h-3" /> {t(lang, 'Библия .md')}
        </button>

        {tab === 'characters' && <button onClick={addCharacter} className="text-xs px-2.5 py-1 rounded bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-medium">+ {t(lang, 'Персонаж')}</button>}
        {tab === 'places' && <button onClick={addPlace} className="text-xs px-2.5 py-1 rounded bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-medium">+ {t(lang, 'Место')}</button>}
        {tab === 'artifacts' && <button onClick={addArtifact} className="text-xs px-2.5 py-1 rounded bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-medium">+ {t(lang, 'Артефакт')}</button>}
        {tab === 'sources' && <button onClick={addSource} className="text-xs px-2.5 py-1 rounded bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-medium">+ {t(lang, 'Источник')}</button>}
        {tab === 'custom' && <button onClick={() => addCustom()} className="text-xs px-2.5 py-1 rounded bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-medium">+ {t(lang, 'Объект')}</button>}
      </div>

      <div className="flex-1 overflow-auto custom-scrollbar p-4">
        {tab === 'characters' && charView === 'matrix' && (
          <div className="max-w-5xl mx-auto space-y-5">
            {p.characters.length < 2 ? (
              <div className="card text-center py-10 text-sm text-ink-secondary">
                {t(lang, 'Добавьте минимум двух персонажей, чтобы построить карту отношений.')}
              </div>
            ) : (
              <>
                {/* Add relation bar */}
                <div className="card flex flex-wrap items-center gap-2 text-xs">
                  <select value={newRel.fromId} onChange={(e) => setNewRel((r) => ({ ...r, fromId: e.target.value }))} className="input text-xs w-40">
                    <option value="">{t(lang, 'Персонаж А...')}</option>
                    {p.characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <select value={newRel.kind} onChange={(e) => setNewRel((r) => ({ ...r, kind: e.target.value }))} className="input text-xs w-32">
                    {RELATION_KINDS.map((k) => <option key={k.label} value={k.label}>{k.label}</option>)}
                  </select>
                  <select value={newRel.toId} onChange={(e) => setNewRel((r) => ({ ...r, toId: e.target.value }))} className="input text-xs w-40">
                    <option value="">{t(lang, 'Персонаж Б...')}</option>
                    {p.characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <input value={newRel.note} onChange={(e) => setNewRel((r) => ({ ...r, note: e.target.value }))} placeholder={t(lang, 'Деталь связи...')} className="input text-xs flex-1 min-w-[140px]" />
                  <button onClick={addRelation} className="btn btn-primary text-xs py-1.5 px-3 flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5" /> {t(lang, 'Добавить связь')}
                  </button>
                </div>

                {/* Circular SVG Relationship Graph */}
                <div className="card flex flex-col items-center">
                  <svg viewBox="0 0 640 360" className="w-full max-w-2xl h-80">
                    {(() => {
                      const cx = 320, cy = 180, r = 128;
                      const pos = new Map<string, { x: number; y: number }>();
                      p.characters.forEach((c, i) => {
                        const a = (i / p.characters.length) * Math.PI * 2 - Math.PI / 2;
                        pos.set(c.id, { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
                      });
                      return (
                        <>
                          {relations.map((rel) => {
                            const a = pos.get(rel.fromId);
                            const b = pos.get(rel.toId);
                            if (!a || !b) return null;
                            const color = RELATION_KINDS.find((k) => k.label === rel.kind)?.color ?? '#8b7355';
                            const mx = (a.x + b.x) / 2;
                            const my = (a.y + b.y) / 2;
                            return (
                              <g key={rel.id}>
                                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={2.2} strokeOpacity={0.75} />
                                <rect x={mx - 34} y={my - 9} width={68} height={18} rx={9} fill={color} fillOpacity={0.9} />
                                <text x={mx} y={my + 3.5} textAnchor="middle" fontSize={10} fill="#ffffff">{rel.kind}</text>
                              </g>
                            );
                          })}
                          {p.characters.map((c) => {
                            const pt = pos.get(c.id)!;
                            return (
                              <g key={c.id} transform={`translate(${pt.x}, ${pt.y})`}>
                                <circle r={24} fill={c.color || '#8b7355'} stroke="#ffffff" strokeWidth={2.5} />
                                <text y={4} textAnchor="middle" fontSize={11} fontWeight="bold" fill="#ffffff">
                                  {(c.name || '?').slice(0, 2).toUpperCase()}
                                </text>
                                <text y={38} textAnchor="middle" fontSize={11} className="fill-ink dark:fill-dark-text">
                                  {(c.name || '').slice(0, 18)}
                                </text>
                              </g>
                            );
                          })}
                        </>
                      );
                    })()}
                  </svg>
                </div>

                {/* Relations list */}
                {relations.length > 0 && (
                  <div className="card space-y-1.5">
                    <div className="text-xs font-semibold mb-1">{t(lang, 'Все связи')} ({relations.length})</div>
                    {relations.map((rel) => {
                      const from = p.characters.find((c) => c.id === rel.fromId);
                      const to = p.characters.find((c) => c.id === rel.toId);
                      const color = RELATION_KINDS.find((k) => k.label === rel.kind)?.color ?? '#8b7355';
                      return (
                        <div key={rel.id} className="flex items-center justify-between gap-2 text-xs p-2 rounded-lg bg-paper dark:bg-dark-bg">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold">{from?.name || '?'}</span>
                            <span className="px-2 py-0.5 rounded-full text-white text-[10px]" style={{ background: color }}>{rel.kind}</span>
                            <span className="font-semibold">{to?.name || '?'}</span>
                            {rel.note && <span className="text-ink-secondary">— {rel.note}</span>}
                          </div>
                          <button onClick={() => setRelations(relations.filter((x) => x.id !== rel.id))} className="text-ink-tertiary hover:text-red-500 p-1">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {tab === 'characters' && charView === 'cards' && (
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
            {p.characters.filter((c) => matchFull(c.name, c.role, c.goal, c.flaw, c.arc, c.notes, c.backstory)).map((c) => (
              <div key={c.id} className="card space-y-2 border-t-4" style={{ borderTopColor: c.color || '#8b7355' }}>
                {head(c.name, (v) => updChar(c.id, { name: v }), () => {
                  updateProject({ characters: p.characters.filter((x) => x.id !== c.id) });
                  setRelations((prev) => prev.filter((r) => r.fromId !== c.id && r.toId !== c.id));
                }, {
                  color: c.color,
                  onColor: (col) => updChar(c.id, { color: col }),
                  insertSnippet: `[[${c.name}]]`,
                  onDuplicate: () => updateProject({ characters: [...p.characters, { ...c, id: uid('char'), name: `${c.name} (${t(lang, 'копия')})` }] }),
                })}
                {field(c.id, 'Роль', c.role, (v) => updChar(c.id, { role: v }))}
                {!compactCards && (
                  <>
                    <div>
                      <label className="block text-[11px] font-medium mb-1 text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Местоимения')}</label>
                      <PronounInput value={c.pronouns} onChange={(v) => updChar(c.id, { pronouns: v })} />
                    </div>
                    {field(c.id, 'Цель', c.goal, (v) => updChar(c.id, { goal: v }), true)}
                    {field(c.id, 'Нужда', c.need, (v) => updChar(c.id, { need: v }), true)}
                    {field(c.id, 'Изъян', c.flaw, (v) => updChar(c.id, { flaw: v }), true)}
                    {field(c.id, 'Страх', c.fear, (v) => updChar(c.id, { fear: v }), true)}
                    {field(c.id, 'Арка', c.arc, (v) => updChar(c.id, { arc: v }), true)}
                    {field(c.id, 'Внешность', c.appearance, (v) => updChar(c.id, { appearance: v }), true)}
                    {field(c.id, 'Голос/манера', c.voice, (v) => updChar(c.id, { voice: v }), true)}
                    {field(c.id, 'Предыстория', c.backstory, (v) => updChar(c.id, { backstory: v }), true)}
                    {field(c.id, 'Отношения', c.relations, (v) => updChar(c.id, { relations: v }), true)}
                    {field(c.id, 'Заметки', c.notes, (v) => updChar(c.id, { notes: v }), true)}
                    <FieldAdder labels={removed[c.id] || []} onRestore={(l) => restoreField(c.id, l)} />
                    {renderDetails(c.id)}
                  </>
                )}
                {compactCards && c.goal && <p className="text-xs text-ink-secondary line-clamp-2">{c.goal}</p>}
                {renderMentions(c.name)}
              </div>
            ))}
          </div>
        )}

        {tab === 'places' && (
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
            {p.places.filter((pl) => matchFull(pl.name, pl.atmosphere, pl.purpose, pl.description, pl.notes)).map((pl) => (
              <div key={pl.id} className="card space-y-2">
                {head(pl.name, (v) => updPlace(pl.id, { name: v }), () => updateProject({ places: p.places.filter((x) => x.id !== pl.id) }), {
                  insertSnippet: `[[${pl.name}]]`,
                  onDuplicate: () => updateProject({ places: [...p.places, { ...pl, id: uid('place'), name: `${pl.name} (копия)` }] }),
                })}
                {field(pl.id, 'Атмосфера', pl.atmosphere, (v) => updPlace(pl.id, { atmosphere: v }), true)}
                {!compactCards && (
                  <>
                    {field(pl.id, 'Назначение', pl.purpose, (v) => updPlace(pl.id, { purpose: v }), true)}
                    {field(pl.id, 'Описание', pl.description, (v) => updPlace(pl.id, { description: v }), true)}
                    {field(pl.id, 'Заметки', pl.notes, (v) => updPlace(pl.id, { notes: v }), true)}
                    <FieldAdder labels={removed[pl.id] || []} onRestore={(l) => restoreField(pl.id, l)} />
                    {renderDetails(pl.id)}
                  </>
                )}
                {renderMentions(pl.name)}
              </div>
            ))}
          </div>
        )}

        {tab === 'artifacts' && (
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
            {p.artifacts.filter((a) => matchFull(a.name, a.kind, a.significance, a.description)).map((a) => (
              <div key={a.id} className="card space-y-2">
                {head(a.name, (v) => updArt(a.id, { name: v }), () => updateProject({ artifacts: p.artifacts.filter((x) => x.id !== a.id) }), {
                  insertSnippet: `[[${a.name}]]`,
                  onDuplicate: () => updateProject({ artifacts: [...p.artifacts, { ...a, id: uid('art'), name: `${a.name} (копия)` }] }),
                })}
                {field(a.id, 'Тип', a.kind, (v) => updArt(a.id, { kind: v }))}
                {!compactCards && (
                  <>
                    {field(a.id, 'Значимость', a.significance, (v) => updArt(a.id, { significance: v }), true)}
                    {field(a.id, 'Описание', a.description, (v) => updArt(a.id, { description: v }), true)}
                    <FieldAdder labels={removed[a.id] || []} onRestore={(l) => restoreField(a.id, l)} />
                    {renderDetails(a.id)}
                  </>
                )}
                {renderMentions(a.name)}
              </div>
            ))}
          </div>
        )}

        {tab === 'sources' && (
          <div className="space-y-3">
            {/* Bibliography bar */}
            <div className="card flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-accent dark:text-dark-accent" />
                <span className="font-semibold">{t(lang, 'Формат цитирования:')}</span>
                {(['gost', 'apa', 'mla', 'chicago', 'bibtex'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    onClick={() => setCiteFormat(fmt)}
                    className={`px-2 py-0.5 rounded uppercase font-mono text-[11px] ${citeFormat === fmt ? 'bg-accent text-white' : 'bg-paper-elevated dark:bg-dark-elevated'}`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
              {p.sources.length > 0 && (
                <button
                  onClick={() => downloadTextFile(`${slug}-bibliography.${citeFormat === 'bibtex' ? 'bib' : 'txt'}`, formatBibliography(p.sources, citeFormat))}
                  className="px-2.5 py-1 rounded bg-accent/15 text-accent dark:text-dark-accent font-medium flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> {t(lang, 'Экспорт библиографии')}
                </button>
              )}
            </div>

            {p.sources.filter((s) => matchFull(s.title, s.authors, s.citekey, s.container, s.publisher, s.abstractText, s.excerpt, (s.tags || []).join(' '))).map((s) => {
              const formatted = formatCitation(s, citeFormat);
              return (
                <div key={s.id} className="card grid grid-cols-1 md:grid-cols-2 gap-2">
                  <div className="md:col-span-2">
                    {head(s.title, (v) => updSrc(s.id, { title: v }), () => updateProject({ sources: p.sources.filter((x) => x.id !== s.id) }), {
                      insertSnippet: s.citekey ? `[@${s.citekey}]` : `(${s.authors || s.title}, ${s.year || 'б.г.'})`,
                    })}
                  </div>
                  <div className="md:col-span-2 p-2.5 rounded-lg bg-paper dark:bg-dark-bg border border-border-light/70 dark:border-dark-border/70 flex items-start justify-between gap-2 text-xs">
                    <span className="font-mono text-[11px] whitespace-pre-wrap flex-1">{formatted}</span>
                    <button
                      onClick={() => copyText(s.id, formatted)}
                      className="px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/15 flex items-center gap-1 shrink-0"
                    >
                      {copiedId === s.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedId === s.id ? t(lang, 'Скопировано') : citeFormat.toUpperCase()}</span>
                    </button>
                  </div>
                  {field(s.id, t(lang, 'Ключ цитирования (citekey)'), s.citekey, (v) => updSrc(s.id, { citekey: v }))}
                  {field(s.id, 'Автор', s.authors, (v) => updSrc(s.id, { authors: v }))}
                  {field(s.id, 'Год', s.year, (v) => updSrc(s.id, { year: v }))}
                  <div>
                    <label className="block text-[11px] font-medium mb-1 text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Тип')}</label>
                    <select value={s.kind || 'book'} onChange={(e) => updSrc(s.id, { kind: e.target.value })} className="input text-xs">
                      {SOURCE_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
                    </select>
                  </div>
                  {!compactCards && (
                    <>
                      {field(s.id, 'Издатель', s.publisher, (v) => updSrc(s.id, { publisher: v }))}
                      {field(s.id, 'Контейнер/журнал', s.container, (v) => updSrc(s.id, { container: v }))}
                      {field(s.id, 'Место', s.place, (v) => updSrc(s.id, { place: v }))}
                      {field(s.id, 'URL', s.url, (v) => updSrc(s.id, { url: v }))}
                      {field(s.id, 'Дата доступа', s.accessed, (v) => updSrc(s.id, { accessed: v }))}
                      <div>
                        <label className="block text-[11px] font-medium mb-1 text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Теги')}</label>
                        <SourceTagsInput
                          value={s.tags || []}
                          onCommit={(tags) => updSrc(s.id, { tags })}
                          className="input text-xs"
                          placeholder={t(lang, 'тег1, тег2')}
                        />
                      </div>
                      {field(s.id, 'Аннотация', s.abstractText, (v) => updSrc(s.id, { abstractText: v }), true)}
                      {field(s.id, 'Цитата', s.excerpt, (v) => updSrc(s.id, { excerpt: v }), true)}
                      <div className="md:col-span-2"><FieldAdder labels={removed[s.id] || []} onRestore={(l) => restoreField(s.id, l)} />{renderDetails(s.id)}</div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {tab === 'custom' && (
          <div className="space-y-3">
            <div className="text-xs text-ink-secondary dark:text-dark-text-secondary mb-1">
              {t(lang, 'Создавайте собственные объекты исследования (организации, события, концепции и др.) с любыми деталями.')}
            </div>
            <div className="flex flex-wrap gap-1 mb-2">
              {OBJ_TYPES.map((ot) => (
                <button key={ot} onClick={() => addCustom(ot)} className="text-[11px] px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/10">+ {ot}</button>
              ))}
            </div>
            <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
              {custom.filter((o) => matchFull(o.name, o.type, o.notes, ...o.details.map((d) => `${d.key} ${d.value}`))).map((o) => (
                <div key={o.id} className="card space-y-2 border-t-4" style={{ borderTopColor: o.color }}>
                  {head(o.name, (v) => setCustom(custom.map((x) => (x.id === o.id ? { ...x, name: v } : x))), () => setCustom(custom.filter((x) => x.id !== o.id)), {
                    color: o.color,
                    onColor: (col) => setCustom(custom.map((x) => (x.id === o.id ? { ...x, color: col } : x))),
                    insertSnippet: `[[${o.name}]]`,
                  })}
                  <select value={o.type} onChange={(e) => setCustom(custom.map((x) => (x.id === o.id ? { ...x, type: e.target.value } : x)))} className="input text-xs">
                    {OBJ_TYPES.map((ot) => <option key={ot} value={ot}>{ot}</option>)}
                  </select>
                  {field(o.id, 'Заметки', o.notes, (v) => setCustom(custom.map((x) => (x.id === o.id ? { ...x, notes: v } : x))), true)}
                  <FieldAdder labels={removed[o.id] || []} onRestore={(l) => restoreField(o.id, l)} />
                  {o.details.length > 0 && (
                    <DetailList details={o.details} onChange={(next) => setCustom(custom.map((x) => (x.id === o.id ? { ...x, details: next } : x)))} />
                  )}
                  <DetailAdder onAdd={(key) => setCustom(custom.map((x) => (x.id === o.id ? { ...x, details: [...x.details, { id: uid('det'), key, value: '' }] } : x)))} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {clipperOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-x-0 bottom-0 z-[10065] bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
          style={{ top: 'var(--titlebar-h, 0px)' }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) setClipperOpen(false); }}
        >
          <div className="keth-modal bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border rounded-2xl shadow-2xl w-full max-w-xl max-h-[86vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-border-light dark:border-dark-border flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Globe className="w-4 h-4 text-accent dark:text-dark-accent" />
                <span>{t(lang, 'Веб-клиппер (HTML → Markdown)')}</span>
              </div>
              <button type="button" onClick={() => setClipperOpen(false)} className="p-1 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-ink-secondary">{t(lang, 'Название заметки')}</span>
                  <input value={clipTitle} onChange={(e) => setClipTitle(e.target.value)} placeholder={t(lang, 'Например, Статья об орбитах')} className="input text-xs w-full" />
                </label>
                <label className="space-y-1">
                  <span className="text-ink-secondary">{t(lang, 'URL источника')}</span>
                  <input value={clipUrl} onChange={(e) => setClipUrl(e.target.value)} placeholder="https://..." className="input text-xs w-full font-mono" />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-ink-secondary">{t(lang, 'Теги (через запятую)')}</span>
                <input value={clipTags} onChange={(e) => setClipTags(e.target.value)} placeholder={t(lang, 'исследование, лор, источник')} className="input text-xs w-full" />
              </label>
              <label className="block space-y-1">
                <span className="text-ink-secondary">{t(lang, 'HTML или текст статьи')}</span>
                <textarea
                  value={clipRaw}
                  onChange={(e) => setClipRaw(e.target.value)}
                  rows={7}
                  placeholder={t(lang, 'Вставьте HTML-фрагмент или текст с веб-страницы — Ketharune очистит теги и сохранит заметку в Markdown с YAML-шапкой.')}
                  className="textarea text-xs w-full font-mono"
                />
              </label>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" checked={clipAddSource} onChange={(e) => setClipAddSource(e.target.checked)} className="accent-accent" />
                <span>{t(lang, 'Также добавить в список источников проекта')}</span>
              </label>
            </div>
            <div className="px-4 py-3 border-t border-border-light dark:border-dark-border flex items-center justify-end gap-2 shrink-0">
              <button type="button" onClick={() => setClipperOpen(false)} className="px-3.5 py-1.5 rounded-lg text-xs border border-border-light dark:border-dark-border hover:bg-paper-elevated dark:hover:bg-dark-elevated">
                {t(lang, 'Отмена')}
              </button>
              <button
                type="button"
                disabled={!clipRaw.trim() && !clipTitle.trim()}
                onClick={handleSaveClip}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90 disabled:opacity-40"
              >
                {t(lang, 'Сохранить заметку')}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
