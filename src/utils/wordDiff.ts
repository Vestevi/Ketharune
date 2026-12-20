/**
 * Fast word-level diff engine for Snapshot side-by-side comparison and AI Replace preview.
 */

export interface DiffSegment {
  type: 'equal' | 'add' | 'del';
  text: string;
}

export interface WordDiffResult {
  segments: DiffSegment[];
  addedWords: number;
  removedWords: number;
  unchangedWords: number;
}

function tokenize(text: string): string[] {
  if (!text) return [];
  return text.match(/\s+|[^\s]+/g) ?? [];
}

function countNonWs(tokens: string[]): number {
  let n = 0;
  for (const t of tokens) if (/\S/.test(t)) n++;
  return n;
}

/**
 * Computes a word-preserving diff between `before` and `after`.
 * Falls back to line-level diff when token counts are very large to stay instant (<20ms).
 */
export function computeWordDiff(before: string, after: string): WordDiffResult {
  if (before === after) {
    const words = countNonWs(tokenize(before));
    return {
      segments: before ? [{ type: 'equal', text: before }] : [],
      addedWords: 0,
      removedWords: 0,
      unchangedWords: words,
    };
  }

  let a = tokenize(before);
  let b = tokenize(after);

  // Trim shared prefix/suffix first to shrink DP table dramatically
  let prefix = 0;
  const minLen = Math.min(a.length, b.length);
  while (prefix < minLen && a[prefix] === b[prefix]) prefix++;

  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix++;
  }

  const prefixTokens = a.slice(0, prefix);
  const suffixTokens = suffix > 0 ? a.slice(a.length - suffix) : [];
  a = a.slice(prefix, a.length - suffix);
  b = b.slice(prefix, b.length - suffix);

  const raw: DiffSegment[] = [];
  if (prefixTokens.length) raw.push({ type: 'equal', text: prefixTokens.join('') });

  // Safety guard for huge diffs: fall back to line diff when product > 400_000
  if (a.length * b.length > 400_000) {
    const aLines = a.join('').split('\n');
    const bLines = b.join('').split('\n');
    if (aLines.length * bLines.length <= 250_000) {
      raw.push(...lcsDiff(aLines.map((l, i) => (i < aLines.length - 1 ? `${l}\n` : l)), bLines.map((l, i) => (i < bLines.length - 1 ? `${l}\n` : l))));
    } else {
      if (a.length) raw.push({ type: 'del', text: a.join('') });
      if (b.length) raw.push({ type: 'add', text: b.join('') });
    }
  } else {
    raw.push(...lcsDiff(a, b));
  }

  if (suffixTokens.length) raw.push({ type: 'equal', text: suffixTokens.join('') });

  // Coalesce adjacent same-type segments
  const segments: DiffSegment[] = [];
  for (const seg of raw) {
    if (!seg.text) continue;
    const prev = segments[segments.length - 1];
    if (prev && prev.type === seg.type) {
      prev.text += seg.text;
    } else {
      segments.push({ ...seg });
    }
  }

  let addedWords = 0;
  let removedWords = 0;
  let unchangedWords = 0;
  for (const seg of segments) {
    const w = countNonWs(tokenize(seg.text));
    if (seg.type === 'add') addedWords += w;
    else if (seg.type === 'del') removedWords += w;
    else unchangedWords += w;
  }

  return { segments, addedWords, removedWords, unchangedWords };
}

function lcsDiff(a: string[], b: string[]): DiffSegment[] {
  const n = a.length;
  const m = b.length;
  if (n === 0 && m === 0) return [];
  if (n === 0) return [{ type: 'add', text: b.join('') }];
  if (m === 0) return [{ type: 'del', text: a.join('') }];

  const width = m + 1;
  const dp = new Uint32Array((n + 1) * width);

  for (let i = n - 1; i >= 0; i--) {
    const ai = a[i];
    const rowOff = i * width;
    const nextRowOff = (i + 1) * width;
    for (let j = m - 1; j >= 0; j--) {
      if (ai === b[j]) {
        dp[rowOff + j] = dp[nextRowOff + j + 1] + 1;
      } else {
        const down = dp[nextRowOff + j];
        const right = dp[rowOff + j + 1];
        dp[rowOff + j] = down >= right ? down : right;
      }
    }
  }

  const out: DiffSegment[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ type: 'equal', text: a[i] });
      i++;
      j++;
    } else if (dp[(i + 1) * width + j] >= dp[i * width + j + 1]) {
      out.push({ type: 'del', text: a[i] });
      i++;
    } else {
      out.push({ type: 'add', text: b[j] });
      j++;
    }
  }
  while (i < n) {
    out.push({ type: 'del', text: a[i++] });
  }
  while (j < m) {
    out.push({ type: 'add', text: b[j++] });
  }
  return out;
}
