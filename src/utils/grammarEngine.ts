import {
  runLocalProofreading,
  type ProofIssueCategory,
  type ProofreadingOptions,
} from './spellcheckPro.ts';
import { rustBridge } from '../core/RustBridge.ts';

export interface GrammarIssue {
  offset: number;
  length: number;
  charOffset: number;
  charLength: number;
  word: string;
  ruleId: string;
  category: string;
  normalizedCategory: ProofIssueCategory;
  message: string;
  shortMessage: string;
  replacements: string[];
  sentence: string;
  confidence: number;
  autoFixSafe?: boolean;
}

function buildUtf8OffsetTable(text: string): Int32Array {
  const table = new Int32Array(text.length + 1);
  let bytes = 0;
  for (let i = 0; i < text.length; ) {
    table[i] = bytes;
    const cp = text.codePointAt(i)!;
    const charLen = cp > 0xffff ? 2 : 1;
    bytes += cp <= 0x7f ? 1 : cp <= 0x7ff ? 2 : cp <= 0xffff ? 3 : 4;
    if (charLen === 2) table[i + 1] = bytes;
    i += charLen;
  }
  table[text.length] = bytes;
  return table;
}

/**
 * Runs Ketharune's offline proofreading & grammar engine.
 * - Inside Tauri (Windows / Linux / Android): delegates 100% to native Rust (`spellcheck_pro.rs` + `grammar.rs`)
 *   with zero JS dictionary heap overhead.
 * - In pure browser preview / Node tests: runs the lightweight local TypeScript fallback.
 */
export async function checkGrammar(
  text: string,
  language = 'ru-RU',
  options: ProofreadingOptions = {},
): Promise<GrammarIssue[]> {
  if (!text || !text.trim()) return [];
  // Hard safety guard: never run proofreading on base64 image payloads or artboard JSON blobs
  if (
    text.length > 300_000 ||
    text.includes('data:image/') ||
    (text.charCodeAt(0) === 123 && text.includes('"layers"') && text.includes('"dataUrl"'))
  ) {
    return [];
  }

  // 1. Primary path: 100% native Rust proofreading & grammar engine (off the UI thread)
  if (rustBridge.isAvailable()) {
    const nativeIssues = await rustBridge.proofreadNative(text, {
      profile: options.profile ?? 'standard',
      language: options.language ?? (language.startsWith('en') ? 'en' : 'ru'),
      restoreYo: Boolean(options.restoreYo),
      customDictionary: options.customDictionary ? Array.from(options.customDictionary) : [],
      projectTerms: options.projectTerms ? Array.from(options.projectTerms) : [],
      ignoredWords: options.ignoredWords ? Array.from(options.ignoredWords) : [],
    });
    if (nativeIssues !== null) {
      return nativeIssues;
    }
  }

  // 2. Lightweight fallback for browser preview & Node unit tests
  const utf8Offsets = buildUtf8OffsetTable(text);
  const localRaw = runLocalProofreading(text, options);
  const combined: GrammarIssue[] = localRaw.map((loc) => {
    const start = Math.max(0, Math.min(text.length, loc.charOffset));
    const end = Math.max(start, Math.min(text.length, loc.charOffset + loc.charLength));
    const byteStart = utf8Offsets[start];
    const byteEnd = utf8Offsets[end];
    return {
      offset: byteStart,
      length: byteEnd - byteStart,
      charOffset: start,
      charLength: end - start,
      word: loc.word,
      ruleId: loc.ruleId,
      category: loc.category.toUpperCase(),
      normalizedCategory: loc.category,
      message: loc.message,
      shortMessage: loc.shortMessage,
      replacements: loc.replacements.slice(0, 6),
      sentence: loc.sentence,
      confidence: loc.confidence,
      autoFixSafe: loc.autoFixSafe,
    };
  });

  combined.sort((a, b) => a.charOffset - b.charOffset);
  return combined;
}
