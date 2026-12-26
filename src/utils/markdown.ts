export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'highlight'; value: string }
  | { type: 'strike'; value: string }
  | { type: 'code'; value: string }
  | { type: 'footnoteRef'; id: string }
  | { type: 'embed'; target: string }
  | { type: 'wikink'; target: string; label: string };

export type CalloutVariant = 'info' | 'tip' | 'warning' | 'quote' | 'note' | 'danger';

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3; tokens: InlineToken[]; lineIndex?: number }
  | { type: 'quote'; tokens: InlineToken[] }
  | { type: 'callout'; variant: CalloutVariant; title: string; body: InlineToken[][] }
  | { type: 'toggle'; title: string; body: MarkdownBlock[] }
  | { type: 'checkbox'; checked: boolean; lineIndex: number; tokens: InlineToken[] }
  | { type: 'list'; ordered: boolean; tokens: InlineToken[] }
  | { type: 'table'; headers: InlineToken[][]; rows: InlineToken[][][] }
  | { type: 'codeblock'; lang: string; code: string }
  | { type: 'footnoteDef'; id: string; tokens: InlineToken[] }
  | { type: 'hr'; ornamentId?: string }
  | { type: 'paragraph'; tokens: InlineToken[] };

export interface HeadingOutlineItem {
  level: 1 | 2 | 3;
  text: string;
  lineIndex: number;
  offset: number;
  wordsInSection: number;
}

const INLINE_RE =
  /(!\[\[[^\]\n]+\]\]|\[\[[^\]\n]+\]\]|\[\^[^\]\s]+\]|==[^=\n]+==|~~[^~\n]+~~|\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g;

const CALLOUT_VARIANTS = new Set<string>(['info', 'tip', 'warning', 'quote', 'note', 'danger']);

const CALLOUT_DEFAULT_TITLE: Record<CalloutVariant, string> = {
  info: 'Информация',
  tip: 'Совет',
  warning: 'Важно',
  quote: 'Цитата',
  note: 'Заметка',
  danger: 'Предупреждение',
};

const ORNAMENT_UNICODE_TO_ID: Record<string, string> = {
  '❦': 'aldus',
  '⁂': 'asterism',
  '✦ ✧ ✦': 'celestial',
  '◆ ◇ ◆': 'diamond',
  '— ✒ —': 'quill',
  '❧ ❦ ☙': 'botanical',
  '☽ ✦ ☾': 'crescent',
  '— ♛ —': 'crown',
  '∿ ∿ ∿': 'wave',
  '❖ ◈ ❖': 'runic',
  '— ✧ —': 'compass',
};

export function tokenizeInline(text: string): InlineToken[] {
  const out: InlineToken[] = [];
  if (!text) return out;
  let last = 0;
  INLINE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = INLINE_RE.exec(text))) {
    if (m.index > last) {
      out.push({ type: 'text', value: text.slice(last, m.index) });
    }
    const raw = m[0];
    if (raw.startsWith('![[') && raw.endsWith(']]')) {
      const target = raw.slice(3, -2).split('|')[0].split('#')[0].trim();
      out.push({ type: 'embed', target });
    } else if (raw.startsWith('[[') && raw.endsWith(']]')) {
      const inner = raw.slice(2, -2).trim();
      const [targetPart, aliasPart] = inner.split('|');
      const target = (targetPart || '').split('#')[0].trim();
      const label = (aliasPart || targetPart || inner).trim();
      out.push({ type: 'wikink', target, label });
    } else if (raw.startsWith('[^') && raw.endsWith(']')) {
      out.push({ type: 'footnoteRef', id: raw.slice(2, -1).trim() });
    } else if (raw.startsWith('==') && raw.endsWith('==')) {
      out.push({ type: 'highlight', value: raw.slice(2, -2) });
    } else if (raw.startsWith('~~') && raw.endsWith('~~')) {
      out.push({ type: 'strike', value: raw.slice(2, -2) });
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      out.push({ type: 'bold', value: raw.slice(2, -2) });
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      out.push({ type: 'italic', value: raw.slice(1, -1) });
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      out.push({ type: 'code', value: raw.slice(1, -1) });
    } else {
      out.push({ type: 'text', value: raw });
    }
    last = m.index + raw.length;
  }
  if (last < text.length) {
    out.push({ type: 'text', value: text.slice(last) });
  }
  return out;
}

function splitTableRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') && !trimmed.includes('-')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function countPlainWords(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

/**
 * Safely parses extended Markdown writer syntax into structured AST blocks
 * (no raw HTML injection).
 */
export function renderMarkdownBlocks(text: string): MarkdownBlock[] {
  if (!text) return [];
  const blocks: MarkdownBlock[] = [];
  const lines = text.split(/\r?\n/);

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block: ```lang ... ```
    const codeFence = trimmed.match(/^```([a-zA-Z0-9_+-]*)$/);
    if (codeFence) {
      const lang = codeFence[1] || '';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // skip closing fence
      blocks.push({ type: 'codeblock', lang, code: codeLines.join('\n') });
      continue;
    }

    // Toggle / Spoiler block: >>> Title ... <<<
    const toggleMatch = trimmed.match(/^>>>\s*(.+)$/);
    if (toggleMatch) {
      const title = toggleMatch[1].trim();
      const innerLines: string[] = [];
      i += 1;
      while (i < lines.length) {
        const lt = lines[i].trim();
        if (lt === '<<<') {
          i += 1;
          break;
        }
        if (lt === '' && innerLines.length > 0) {
          i += 1;
          break;
        }
        innerLines.push(lines[i]);
        i += 1;
      }
      blocks.push({
        type: 'toggle',
        title,
        body: renderMarkdownBlocks(innerLines.join('\n')),
      });
      continue;
    }

    // Callout block: > [!variant] Optional title
    const calloutMatch = trimmed.match(/^>\s*\[!([a-zA-Z]+)\]\s*(.*)$/);
    if (calloutMatch) {
      const rawVariant = calloutMatch[1].toLowerCase();
      const variant: CalloutVariant = CALLOUT_VARIANTS.has(rawVariant)
        ? (rawVariant as CalloutVariant)
        : 'note';
      const title = calloutMatch[2].trim() || CALLOUT_DEFAULT_TITLE[variant];
      const bodyLines: InlineToken[][] = [];
      i += 1;
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        const content = lines[i].trim().slice(1).trim();
        if (content) bodyLines.push(tokenizeInline(content));
        i += 1;
      }
      blocks.push({ type: 'callout', variant, title, body: bodyLines });
      continue;
    }

    // GFM Pipe Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed).map((c) => tokenizeInline(c));
      const rows: InlineToken[][][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim().length > 0) {
        const cells = splitTableRow(lines[i]).map((c) => tokenizeInline(c));
        while (cells.length < headers.length) cells.push([]);
        rows.push(cells.slice(0, headers.length));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Footnote definition: [^id]: text
    const fnDef = trimmed.match(/^\[\^([^\]\s]+)\]:\s*(.+)$/);
    if (fnDef) {
      blocks.push({ type: 'footnoteDef', id: fnDef[1], tokens: tokenizeInline(fnDef[2]) });
      i += 1;
      continue;
    }

    // Book ornament divider or standard horizontal rule / scene break
    const normOrnament = trimmed.replace(/\s+/g, ' ');
    const ornamentId = ORNAMENT_UNICODE_TO_ID[normOrnament];
    if (ornamentId) {
      blocks.push({ type: 'hr', ornamentId });
      i += 1;
      continue;
    }
    if (/^(\*\s*\*\s*\*|-{3,}|∗\s*∗\s*∗)$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Headings H1–H3
    const hMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (hMatch) {
      const level = Math.min(3, hMatch[1].length) as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, tokens: tokenizeInline(hMatch[2]), lineIndex: i });
      i += 1;
      continue;
    }

    // Quote
    if (trimmed.startsWith('>')) {
      blocks.push({ type: 'quote', tokens: tokenizeInline(trimmed.slice(1).trim()) });
      i += 1;
      continue;
    }

    // Interactive Task Checkbox: - [ ] / - [x]
    const cbMatch = trimmed.match(/^[-*+]\s+\[([ xX])\]\s*(.*)$/);
    if (cbMatch) {
      blocks.push({
        type: 'checkbox',
        checked: cbMatch[1].toLowerCase() === 'x',
        lineIndex: i,
        tokens: tokenizeInline(cbMatch[2]),
      });
      i += 1;
      continue;
    }

    // Bullet list
    if (/^[-*+]\s+/.test(trimmed)) {
      blocks.push({ type: 'list', ordered: false, tokens: tokenizeInline(trimmed.replace(/^[-*+]\s+/, '')) });
      i += 1;
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      blocks.push({ type: 'list', ordered: true, tokens: tokenizeInline(trimmed.replace(/^\d+[.)]\s+/, '')) });
      i += 1;
      continue;
    }

    blocks.push({ type: 'paragraph', tokens: tokenizeInline(rawLine) });
    i += 1;
  }

  return blocks;
}

/**
 * Extracts document outline (H1–H3 headings) with exact char offsets and section word counts.
 */
export function extractHeadings(text: string): HeadingOutlineItem[] {
  if (!text) return [];
  const lines = text.split(/\r?\n/);
  const items: Array<{ level: 1 | 2 | 3; text: string; lineIndex: number; offset: number }> = [];
  let offset = 0;
  let inFence = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
    } else if (!inFence) {
      const m = trimmed.match(/^(#{1,3})\s+(.+)$/);
      if (m) {
        items.push({
          level: Math.min(3, m[1].length) as 1 | 2 | 3,
          text: m[2].trim(),
          lineIndex: i,
          offset,
        });
      }
    }
    offset += line.length + 1;
  }

  return items.map((item, idx) => {
    const endLine = idx + 1 < items.length ? items[idx + 1].lineIndex : lines.length;
    const sectionBody = lines.slice(item.lineIndex + 1, endLine).join(' ');
    return {
      ...item,
      wordsInSection: countPlainWords(sectionBody),
    };
  });
}

/**
 * Detects an unclosed `[[query` immediately before the cursor for wiki-link autocomplete.
 */
export function extractActiveWikiQuery(text: string, cursor: number): { query: string; start: number } | null {
  if (cursor < 2 || cursor > text.length) return null;
  const before = text.slice(0, cursor);
  const openIdx = before.lastIndexOf('[[');
  if (openIdx < 0) return null;
  const between = before.slice(openIdx + 2);
  if (between.includes(']]') || between.includes('\n')) return null;
  return { query: between, start: openIdx };
}

/**
 * Detects a `/command` trigger at the start of a line or after whitespace.
 */
export function extractActiveSlashQuery(text: string, cursor: number): { query: string; start: number } | null {
  if (cursor < 1 || cursor > text.length) return null;
  const before = text.slice(0, cursor);
  const lineStart = before.lastIndexOf('\n') + 1;
  const lineBefore = before.slice(lineStart);
  const m = lineBefore.match(/(?:^|\s)\/([a-zA-Zа-яА-ЯёЁ0-9_-]{0,24})$/);
  if (!m) return null;
  const slashRel = lineBefore.lastIndexOf('/');
  return { query: m[1], start: lineStart + slashRel };
}

/**
 * Toggles a Markdown checkbox (`- [ ]` <-> `- [x]`) at the specified 0-based line index.
 */
export function toggleCheckboxAtLine(text: string, lineIndex: number): string {
  const lines = text.split(/\r?\n/);
  if (lineIndex < 0 || lineIndex >= lines.length) return text;
  const line = lines[lineIndex];
  const toggled = line.replace(
    /^(\s*[-*+]\s+\[)([ xX])(\])/,
    (_m, pre, state, post) => `${pre}${state.trim().toLowerCase() === 'x' ? ' ' : 'x'}${post}`,
  );
  if (toggled === line) return text;
  lines[lineIndex] = toggled;
  return lines.join('\n');
}

/**
 * Smart Typograph (Word/publishing style):
 * - converts straight quotes to «ёлочки» (Cyrillic) or “curly quotes” (Latin)
 * - replaces spaced hyphen ` - ` with em-dash ` — `
 * - replaces `...` with `…`
 * - collapses duplicate spaces and removes stray spaces before punctuation
 * - preserves fenced code blocks untouched
 */
export function smartTypograph(text: string, lang = 'ru'): string {
  if (!text) return text;
  const isCyr = lang === 'ru' || lang === 'uk' || lang === 'be' || lang === 'kk' || lang === 'ky' || lang === 'tg' || /[А-Яа-яЁё]/.test(text);
  const lines = text.split(/\r?\n/);
  let inFence = false;

  return lines
    .map((line) => {
      if (line.trim().startsWith('```')) {
        inFence = !inFence;
        return line;
      }
      if (inFence) return line;

      let out = line;
      // Preserve leading indentation (for markdown lists/nesting)
      const indentMatch = out.match(/^(\s*)/);
      const indent = indentMatch ? indentMatch[1] : '';
      let body = out.slice(indent.length);

      // Avoid mangling table separators
      if (/^\|[\s:|-]+\|$/.test(body.trim())) return line;

      // Ellipsis
      body = body.replace(/\.{3,}/g, '…');
      // Spaced hyphen / double hyphen -> em-dash
      body = body.replace(/(\s)--?(\s)/g, '$1—$2');
      // Remove space before comma, period, semicolon, colon, ?, !
      body = body.replace(/\s+([,.;:?!])/g, '$1');
      // Collapse repeated internal spaces (not in markdown pipe tables)
      if (!body.trim().startsWith('|')) {
        body = body.replace(/ {2,}/g, ' ');
      }
      // Smart quotes around non-code segments
      const parts = body.split(/(`[^`]*`)/g);
      body = parts
        .map((part) => {
          if (part.startsWith('`') && part.endsWith('`')) return part;
          if (!part.includes('"')) return part;
          if (isCyr) {
            return part.replace(/"([^"\n]+)"/g, '«$1»');
          }
          return part.replace(/"([^"\n]+)"/g, '“$1”');
        })
        .join('');

      out = indent + body;
      return out;
    })
    .join('\n');
}

/**
 * Word-style case transformer for selected text.
 */
export function transformCase(text: string, mode: 'upper' | 'lower' | 'sentence' | 'title'): string {
  if (!text) return text;
  if (mode === 'upper') return text.toUpperCase();
  if (mode === 'lower') return text.toLowerCase();
  if (mode === 'sentence') {
    const lower = text.toLowerCase();
    return lower.replace(/(^|[.!?…]\s+)(\p{L})/gu, (_m, sep, ch) => `${sep}${ch.toUpperCase()}`);
  }
  // title case
  return text.toLowerCase().replace(/(^|[\s«"(—-])(\p{L})/gu, (_m, sep, ch) => `${sep}${ch.toUpperCase()}`);
}
