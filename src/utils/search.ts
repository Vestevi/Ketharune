export interface SearchDoc { id: string; title: string; content: string; tags: string[] }
export interface SearchHit { id: string; score: number }

export interface SearchIndex {
  df: Map<string, number>;
  postings: Map<string, Map<string, number>>;
  len: Map<string, number>;
  avgdl: number;
  totalLen: number;
  docs: Map<string, SearchDoc>;
}

const TOKEN_RE = /[\p{L}\p{N}]+/gu;

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(TOKEN_RE) || []).filter(Boolean);
}

export function buildSearchIndex(docs: SearchDoc[]): SearchIndex {
  const df = new Map<string, number>();
  const postings = new Map<string, Map<string, number>>();
  const len = new Map<string, number>();
  const byId = new Map<string, SearchDoc>();
  let total = 0;
  for (const d of docs) {
    byId.set(d.id, d);
    const toks = [...tokenize(d.title), ...tokenize(d.title), ...tokenize(d.content), ...d.tags.flatMap(tokenize)];
    len.set(d.id, toks.length);
    total += toks.length;
    const tf = new Map<string, number>();
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    for (const [t, c] of tf) {
      if (!postings.has(t)) postings.set(t, new Map());
      postings.get(t)!.set(d.id, c);
      df.set(t, (df.get(t) || 0) + 1);
    }
  }
  return { df, postings, len, avgdl: total / Math.max(1, docs.length), totalLen: total, docs: byId };
}

function docTerms(d: SearchDoc): string[] {
  return [...tokenize(d.title), ...tokenize(d.title), ...tokenize(d.content), ...d.tags.flatMap(tokenize)];
}

function removeDoc(index: SearchIndex, id: string): void {
  const doc = index.docs.get(id);
  if (!doc) return;
  const len = index.len.get(id) || 0;
  index.totalLen -= len;
  index.len.delete(id);
  index.docs.delete(id);
  const tf = new Map<string, number>();
  for (const t of docTerms(doc)) tf.set(t, (tf.get(t) || 0) + 1);
  for (const t of tf.keys()) {
    const post = index.postings.get(t);
    if (!post) continue;
    post.delete(id);
    if (post.size === 0) { index.postings.delete(t); index.df.delete(t); }
    else index.df.set(t, Math.max(0, (index.df.get(t) || 1) - 1));
  }
  index.avgdl = index.totalLen / Math.max(1, index.docs.size);
}

function addDoc(index: SearchIndex, d: SearchDoc): void {
  const toks = docTerms(d);
  index.docs.set(d.id, d);
  index.len.set(d.id, toks.length);
  index.totalLen += toks.length;
  const tf = new Map<string, number>();
  for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
  for (const [t, c] of tf) {
    if (!index.postings.has(t)) index.postings.set(t, new Map());
    index.postings.get(t)!.set(d.id, c);
    index.df.set(t, (index.df.get(t) || 0) + 1);
  }
  index.avgdl = index.totalLen / Math.max(1, index.docs.size);
}

/** Incrementally reconcile the index with the current document set. */
export function updateSearchIndex(index: SearchIndex, docs: SearchDoc[]): void {
  const nextIds = new Set(docs.map((d) => d.id));
  for (const id of [...index.docs.keys()]) if (!nextIds.has(id)) removeDoc(index, id);
  for (const d of docs) {
    const prev = index.docs.get(d.id);
    if (!prev || prev.title !== d.title || prev.content !== d.content || prev.tags.join('\u0000') !== d.tags.join('\u0000')) {
      if (prev) removeDoc(index, d.id);
      addDoc(index, d);
    }
  }
}

export function searchIndex(index: SearchIndex, query: string, limit = 12): SearchHit[] {
  const terms = [...new Set(tokenize(query))];
  if (!terms.length) return [];
  const N = index.docs.size;
  const k1 = 1.2; const b = 0.75;
  const scores = new Map<string, number>();
  for (const t of terms) {
    const post = index.postings.get(t);
    if (!post) continue;
    const df = index.df.get(t) || 0;
    const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
    for (const [id, f] of post) {
      const dl = index.len.get(id) || 0;
      const denom = f + k1 * (1 - b + (b * dl) / Math.max(1, index.avgdl));
      const score = idf * ((f * (k1 + 1)) / Math.max(0.0001, denom));
      scores.set(id, (scores.get(id) || 0) + score);
    }
  }
  return [...scores.entries()].map(([id, score]) => ({ id, score })).sort((a, b2) => b2.score - a.score).slice(0, limit);
}