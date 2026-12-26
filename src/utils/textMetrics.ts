import { stripFrontmatterAndCode } from './nodes.ts';

export interface PacingStats {
  dialogueRatio: number;
  shortPct: number;
  mediumPct: number;
  longPct: number;
  avgSentenceWords: number;
  topRepetitions: Array<{ word: string; count: number }>;
}

const STOP_WORDS = new Set([
  'что', 'это', 'как', 'так', 'его', 'её', 'они', 'она', 'оно', 'мы', 'вы', 'для', 'или',
  'при', 'над', 'под', 'про', 'без', 'уже', 'ещё', 'еще', 'вот', 'где', 'там', 'тут', 'когда',
  'было', 'быть', 'есть', 'были', 'была', 'себя', 'себе', 'если', 'чтобы', 'только', 'очень',
  'все', 'всё', 'всю', 'всех', 'может', 'будет', 'этого', 'этом', 'этой', 'того', 'том',
  'the', 'and', 'that', 'with', 'for', 'this', 'from', 'have', 'they', 'were', 'been',
  'their', 'there', 'what', 'when', 'which', 'would', 'could', 'into', 'about', 'only',
]);

/**
 * Computes dialogue vs narration ratio, sentence length pacing buckets, and top repeated words.
 */
export function analyzeWritingPacing(rawText: string): PacingStats {
  const text = stripFrontmatterAndCode(rawText || '');
  if (!text.trim()) {
    return {
      dialogueRatio: 0,
      shortPct: 0,
      mediumPct: 0,
      longPct: 0,
      avgSentenceWords: 0,
      topRepetitions: [],
    };
  }

  let dialogueChars = 0;
  let totalChars = 0;

  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    totalChars += t.length;
    if (/^[—–-]\s+/.test(t)) {
      dialogueChars += t.length;
    } else {
      const quoted = t.match(/[«"“”][^»"“”\n]+[»"“”]/g);
      if (quoted) {
        for (const q of quoted) dialogueChars += q.length;
      }
    }
  }

  const sentences = text
    .split(/[.!?…]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  let short = 0;
  let medium = 0;
  let long = 0;
  let totalSentenceWords = 0;

  for (const s of sentences) {
    const wc = (s.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length;
    if (wc === 0) continue;
    totalSentenceWords += wc;
    if (wc <= 7) short++;
    else if (wc <= 18) medium++;
    else long++;
  }

  const sentTotal = Math.max(1, short + medium + long);
  const words = text.toLowerCase().match(/\p{L}{4,}/gu) || [];
  const freq = new Map<string, number>();
  for (const w of words) {
    if (STOP_WORDS.has(w)) continue;
    freq.set(w, (freq.get(w) || 0) + 1);
  }

  const topRepetitions = [...freq.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 12)
    .map(([word, count]) => ({ word, count }));

  return {
    dialogueRatio: totalChars > 0 ? Math.min(1, dialogueChars / totalChars) : 0,
    shortPct: Math.round((short / sentTotal) * 100),
    mediumPct: Math.round((medium / sentTotal) * 100),
    longPct: Math.round((long / sentTotal) * 100),
    avgSentenceWords: sentences.length > 0 ? totalSentenceWords / Math.max(1, short + medium + long) : 0,
    topRepetitions,
  };
}
