import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deleteCurrentLines,
  duplicateSelectionOrLine,
  indentLines,
  insertLineRelative,
  moveLines,
  selectWordAtCursor,
  toggleHeadingLevel,
} from './textHotkeys.ts';

test('moveLines moves single and multi-line selections up and down', () => {
  const up = moveLines('one\ntwo\nthree', 5, 5, -1);
  assert.equal(up?.text, 'two\none\nthree');
  const down = moveLines('one\ntwo\nthree', 1, 1, 1);
  assert.equal(down?.text, 'two\none\nthree');
  assert.equal(moveLines('one\ntwo', 1, 1, -1), null);
  assert.equal(moveLines('one\ntwo', 5, 5, 1), null);
});

test('duplicateSelectionOrLine duplicates selection or full line', () => {
  const dupSel = duplicateSelectionOrLine('hello world', 0, 5);
  assert.equal(dupSel.text, 'hellohello world');
  const dupLine = duplicateSelectionOrLine('a\nb\nc', 2, 2);
  assert.equal(dupLine.text, 'a\nb\nb\nc');
});

test('deleteCurrentLines removes current line cleanly', () => {
  assert.equal(deleteCurrentLines('a\nb\nc', 2, 2).text, 'a\nc');
  assert.equal(deleteCurrentLines('a\nb', 2, 2).text, 'a');
});

test('indentLines indents and outdents lines', () => {
  const ind = indentLines('a\nb', 0, 3, false);
  assert.equal(ind.text, '  a\n  b');
  const out = indentLines(ind.text, 0, ind.text.length, true);
  assert.equal(out.text, 'a\nb');
});

test('insertLineRelative, selectWordAtCursor, toggleHeadingLevel work accurately', () => {
  assert.equal(insertLineRelative('abc\ndef', 1, false).text, 'abc\n\ndef');
  assert.equal(insertLineRelative('abc\ndef', 5, true).text, 'abc\n\ndef');
  const w = selectWordAtCursor('привет мир', 2);
  assert.deepEqual(w, { selectionStart: 0, selectionEnd: 6 });
  assert.equal(toggleHeadingLevel('Глава', 2, 2).text, '## Глава');
  assert.equal(toggleHeadingLevel('## Глава', 4, 2).text, 'Глава');
  assert.equal(toggleHeadingLevel('## Глава', 4, 0).text, 'Глава');
});
