/**
 * Pure text-editing transform helpers for pro keyboard shortcuts in the editor.
 */

export interface TextEditResult {
  text: string;
  selectionStart: number;
  selectionEnd: number;
}

function getLineRange(text: string, selStart: number, selEnd: number): { start: number; end: number } {
  const s = Math.max(0, Math.min(text.length, selStart));
  const e = Math.max(s, Math.min(text.length, selEnd));
  const lineStart = text.lastIndexOf('\n', s - 1) + 1;
  const endSearchFrom = e > s && text[e - 1] === '\n' ? e - 1 : e;
  const nlIdx = text.indexOf('\n', endSearchFrom);
  const lineEnd = nlIdx === -1 ? text.length : nlIdx;
  return { start: lineStart, end: lineEnd };
}

export function moveLines(text: string, selStart: number, selEnd: number, dir: -1 | 1): TextEditResult | null {
  const { start, end } = getLineRange(text, selStart, selEnd);
  if (dir === -1) {
    if (start === 0) return null;
    const prevStart = text.lastIndexOf('\n', start - 2) + 1;
    const prevLine = text.slice(prevStart, start - 1);
    const block = text.slice(start, end);
    const nextText = text.slice(0, prevStart) + block + '\n' + prevLine + text.slice(end);
    const delta = -(prevLine.length + 1);
    return {
      text: nextText,
      selectionStart: selStart + delta,
      selectionEnd: selEnd + delta,
    };
  }
  if (end >= text.length) return null;
  const nextNl = text.indexOf('\n', end + 1);
  const nextEnd = nextNl === -1 ? text.length : nextNl;
  const nextLine = text.slice(end + 1, nextEnd);
  const block = text.slice(start, end);
  const nextText = text.slice(0, start) + nextLine + '\n' + block + text.slice(nextEnd);
  const delta = nextLine.length + 1;
  return {
    text: nextText,
    selectionStart: selStart + delta,
    selectionEnd: selEnd + delta,
  };
}

export function duplicateSelectionOrLine(text: string, selStart: number, selEnd: number): TextEditResult {
  if (selEnd > selStart) {
    const chunk = text.slice(selStart, selEnd);
    const nextText = text.slice(0, selEnd) + chunk + text.slice(selEnd);
    return {
      text: nextText,
      selectionStart: selEnd,
      selectionEnd: selEnd + chunk.length,
    };
  }
  const { start, end } = getLineRange(text, selStart, selEnd);
  const line = text.slice(start, end);
  const nextText = text.slice(0, end) + '\n' + line + text.slice(end);
  const shift = line.length + 1;
  return {
    text: nextText,
    selectionStart: selStart + shift,
    selectionEnd: selEnd + shift,
  };
}

export function deleteCurrentLines(text: string, selStart: number, selEnd: number): TextEditResult {
  const { start, end } = getLineRange(text, selStart, selEnd);
  let delStart = start;
  let delEnd = end;
  if (end < text.length && text[end] === '\n') {
    delEnd = end + 1;
  } else if (start > 0 && text[start - 1] === '\n') {
    delStart = start - 1;
  }
  const nextText = text.slice(0, delStart) + text.slice(delEnd);
  const nextPos = Math.min(nextText.length, start);
  return { text: nextText, selectionStart: nextPos, selectionEnd: nextPos };
}

export function indentLines(text: string, selStart: number, selEnd: number, outdent: boolean, unit = '  '): TextEditResult {
  const { start, end } = getLineRange(text, selStart, selEnd);
  const block = text.slice(start, end);
  const lines = block.split('\n');
  let deltaFirst = 0;
  let deltaTotal = 0;
  const nextLines = lines.map((line, i) => {
    if (!outdent) {
      if (i === 0) deltaFirst = unit.length;
      deltaTotal += unit.length;
      return unit + line;
    }
    let removed = 0;
    if (line.startsWith(unit)) removed = unit.length;
    else if (line.startsWith('\t')) removed = 1;
    else if (line.startsWith(' ')) removed = 1;
    if (i === 0) deltaFirst = -removed;
    deltaTotal -= removed;
    return line.slice(removed);
  });
  const nextText = text.slice(0, start) + nextLines.join('\n') + text.slice(end);
  return {
    text: nextText,
    selectionStart: Math.max(start, selStart + deltaFirst),
    selectionEnd: Math.max(start, selEnd + deltaTotal),
  };
}

export function insertLineRelative(text: string, selStart: number, above: boolean): TextEditResult {
  const { start, end } = getLineRange(text, selStart, selStart);
  if (above) {
    const nextText = text.slice(0, start) + '\n' + text.slice(start);
    return { text: nextText, selectionStart: start, selectionEnd: start };
  }
  const nextText = text.slice(0, end) + '\n' + text.slice(end);
  return { text: nextText, selectionStart: end + 1, selectionEnd: end + 1 };
}

export function selectWordAtCursor(text: string, pos: number): { selectionStart: number; selectionEnd: number } {
  const p = Math.max(0, Math.min(text.length, pos));
  const isWordChar = (ch: string) => /[\p{L}\p{N}_]/u.test(ch);
  let s = p;
  let e = p;
  while (s > 0 && isWordChar(text[s - 1])) s--;
  while (e < text.length && isWordChar(text[e])) e++;
  return { selectionStart: s, selectionEnd: e };
}

export function toggleHeadingLevel(text: string, selStart: number, level: number): TextEditResult {
  const { start, end } = getLineRange(text, selStart, selStart);
  const line = text.slice(start, end);
  const stripped = line.replace(/^#{1,6}\s+/, '');
  const prefix = level >= 1 && level <= 6 ? `${'#'.repeat(level)} ` : '';
  const alreadySame = level > 0 && line.startsWith(prefix);
  const nextLine = alreadySame ? stripped : `${prefix}${stripped}`;
  const diff = nextLine.length - line.length;
  const nextText = text.slice(0, start) + nextLine + text.slice(end);
  const nextPos = Math.max(start, selStart + diff);
  return { text: nextText, selectionStart: nextPos, selectionEnd: nextPos };
}

export function wrapSelection(
  text: string,
  selStart: number,
  selEnd: number,
  before: string,
  after = before,
): TextEditResult {
  const s = Math.max(0, Math.min(text.length, selStart));
  const e = Math.max(s, Math.min(text.length, selEnd));
  const selected = text.slice(s, e);
  if (
    selected.length >= before.length + after.length &&
    selected.startsWith(before) &&
    selected.endsWith(after)
  ) {
    const unwrapped = selected.slice(before.length, selected.length - after.length);
    return {
      text: text.slice(0, s) + unwrapped + text.slice(e),
      selectionStart: s,
      selectionEnd: s + unwrapped.length,
    };
  }
  const nextText = text.slice(0, s) + before + selected + after + text.slice(e);
  return {
    text: nextText,
    selectionStart: s + before.length,
    selectionEnd: e + before.length,
  };
}

/**
 * Shared pro-editing keyboard shortcut handler for any textarea outside the main Editor
 * (Canvas cards, Academy practice drafts, notes, etc.).
 * Returns true if the shortcut was handled.
 */
export function handleTextareaProShortcut(
  e: {
    key: string;
    code: string;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
    preventDefault: () => void;
    currentTarget: HTMLTextAreaElement;
  },
  currentValue: string,
  onApply: (nextValue: string) => void,
): boolean {
  const ta = e.currentTarget;
  const mod = e.ctrlKey || e.metaKey;
  const s = ta.selectionStart ?? 0;
  const end = ta.selectionEnd ?? s;

  const commit = (res: TextEditResult | null) => {
    if (!res) return false;
    e.preventDefault();
    onApply(res.text);
    requestAnimationFrame(() => {
      try {
        ta.focus();
        ta.setSelectionRange(res.selectionStart, res.selectionEnd);
      } catch {
        // ignore detached textarea
      }
    });
    return true;
  };

  if (e.altKey && !mod && !e.shiftKey && e.key === 'ArrowUp') {
    return commit(moveLines(currentValue, s, end, -1));
  }
  if (e.altKey && !mod && !e.shiftKey && e.key === 'ArrowDown') {
    return commit(moveLines(currentValue, s, end, 1));
  }
  if (mod && e.shiftKey && e.code === 'KeyD') {
    return commit(duplicateSelectionOrLine(currentValue, s, end));
  }
  if (mod && e.shiftKey && e.code === 'KeyK') {
    return commit(deleteCurrentLines(currentValue, s, end));
  }
  if (mod && !e.altKey && e.key === 'Enter') {
    return commit(insertLineRelative(currentValue, s, e.shiftKey));
  }
  if (mod && !e.shiftKey && !e.altKey && e.code === 'KeyB') {
    return commit(wrapSelection(currentValue, s, end, '**'));
  }
  if (mod && !e.shiftKey && !e.altKey && e.code === 'KeyI') {
    return commit(wrapSelection(currentValue, s, end, '*'));
  }
  if (mod && !e.shiftKey && !e.altKey && e.code === 'KeyE') {
    return commit(wrapSelection(currentValue, s, end, '`'));
  }
  if (mod && e.shiftKey && !e.altKey && e.code === 'KeyX') {
    return commit(wrapSelection(currentValue, s, end, '~~'));
  }
  if (mod && e.shiftKey && !e.altKey && e.code === 'KeyH') {
    return commit(wrapSelection(currentValue, s, end, '=='));
  }
  if (e.key === 'Tab' && !mod && !e.altKey) {
    return commit(indentLines(currentValue, s, end, e.shiftKey));
  }
  return false;
}
