import test from 'node:test';
import assert from 'node:assert/strict';
import {
  renderMarkdownBlocks,
  extractActiveWikiQuery,
  extractActiveSlashQuery,
  extractHeadings,
  toggleCheckboxAtLine,
  smartTypograph,
  transformCase,
} from './markdown.ts';

test('renderMarkdownBlocks parses headings, formatting, lists, quotes, hr, and wikilinks safely', () => {
  const blocks = renderMarkdownBlocks('# Title\n\n**Bold** *it* `code` [[Hero|Main]]\n> Quote\n- Item\n---');
  assert.equal(blocks.length, 5);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'paragraph');
  if (blocks[1].type === 'paragraph') {
    assert.ok(blocks[1].tokens.some((t) => t.type === 'bold' && t.value === 'Bold'));
    assert.ok(blocks[1].tokens.some((t) => t.type === 'italic' && t.value === 'it'));
    assert.ok(blocks[1].tokens.some((t) => t.type === 'code' && t.value === 'code'));
    assert.ok(blocks[1].tokens.some((t) => t.type === 'wikink' && t.target === 'Hero' && t.label === 'Main'));
  }
  assert.equal(blocks[2].type, 'quote');
  assert.equal(blocks[3].type, 'list');
  assert.equal(blocks[4].type, 'hr');
});

test('renderMarkdownBlocks parses callouts, toggles, checkboxes, tables, codeblocks, embeds, highlights, strike, footnotes', () => {
  const md = [
    '> [!tip] Idea',
    '> Keep it sharp ==now== and ~~old~~ [^1]',
    '',
    '>>> Spoiler',
    'Hidden line',
    '<<<',
    '',
    '- [ ] Write scene',
    '- [x] Edit draft',
    '',
    '| Col A | Col B |',
    '| --- | --- |',
    '| 1 | 2 |',
    '',
    '```ts',
    'const x = 1;',
    '```',
    '',
    '![[Chapter 1]]',
    '[^1]: Footnote body',
  ].join('\n');

  const blocks = renderMarkdownBlocks(md);
  assert.equal(blocks[0].type, 'callout');
  if (blocks[0].type === 'callout') {
    assert.equal(blocks[0].variant, 'tip');
    assert.equal(blocks[0].title, 'Idea');
    assert.ok(blocks[0].body[0].some((t) => t.type === 'highlight' && t.value === 'now'));
    assert.ok(blocks[0].body[0].some((t) => t.type === 'strike' && t.value === 'old'));
    assert.ok(blocks[0].body[0].some((t) => t.type === 'footnoteRef' && t.id === '1'));
  }
  assert.equal(blocks[1].type, 'toggle');
  assert.equal(blocks[2].type, 'checkbox');
  assert.equal(blocks[3].type, 'checkbox');
  assert.equal(blocks[4].type, 'table');
  assert.equal(blocks[5].type, 'codeblock');
  assert.equal(blocks[6].type, 'paragraph');
  if (blocks[6].type === 'paragraph') {
    assert.ok(blocks[6].tokens.some((t) => t.type === 'embed' && t.target === 'Chapter 1'));
  }
  assert.equal(blocks[7].type, 'footnoteDef');
});

test('extractActiveWikiQuery detects open wiki bracket at caret only', () => {
  assert.deepEqual(extractActiveWikiQuery('See [[Al', 8), { query: 'Al', start: 4 });
  assert.equal(extractActiveWikiQuery('See [[Alice]] done', 18), null);
  assert.equal(extractActiveWikiQuery('No link here', 12), null);
});

test('extractActiveSlashQuery detects slash commands cleanly', () => {
  assert.deepEqual(extractActiveSlashQuery('/tab', 4), { query: 'tab', start: 0 });
  assert.deepEqual(extractActiveSlashQuery('hello /h2', 9), { query: 'h2', start: 6 });
  assert.equal(extractActiveSlashQuery('https://example.com', 19), null);
});

test('extractHeadings computes section word counts and offsets', () => {
  const md = '# One\nalpha beta gamma\n## Two\ndelta epsilon';
  const outline = extractHeadings(md);
  assert.equal(outline.length, 2);
  assert.equal(outline[0].level, 1);
  assert.equal(outline[0].wordsInSection, 3);
  assert.equal(outline[1].level, 2);
  assert.equal(outline[1].wordsInSection, 2);
});

test('toggleCheckboxAtLine toggles only the target line', () => {
  const md = '- [ ] First\n- [x] Second';
  assert.equal(toggleCheckboxAtLine(md, 0), '- [x] First\n- [x] Second');
  assert.equal(toggleCheckboxAtLine(md, 1), '- [ ] First\n- [ ] Second');
});

test('smartTypograph formats quotes, dashes, ellipsis, and preserves code blocks', () => {
  const ru = 'Он сказал "привет" - и ушёл...  А  потом , тишина.';
  assert.equal(smartTypograph(ru, 'ru'), 'Он сказал «привет» — и ушёл… А потом, тишина.');

  const en = 'She said "wait" - now...';
  assert.equal(smartTypograph(en, 'en'), 'She said “wait” — now…');

  const withCode = '```\nconst s = "a - b...";\n```\nText "ok" - yes.';
  assert.equal(smartTypograph(withCode, 'en'), '```\nconst s = "a - b...";\n```\nText “ok” — yes.');
});

test('transformCase converts upper, lower, sentence, and title case', () => {
  assert.equal(transformCase('hello world', 'upper'), 'HELLO WORLD');
  assert.equal(transformCase('HELLO WORLD', 'lower'), 'hello world');
  assert.equal(transformCase('HELLO. WORLD!', 'sentence'), 'Hello. World!');
  assert.equal(transformCase('war and peace', 'title'), 'War And Peace');
});

test('renderMarkdownBlocks recognizes typographic book ornament dividers', () => {
  const blocks = renderMarkdownBlocks('First scene.\n\n❦\n\nSecond scene.\n\n✦ ✧ ✦\n\n⁂\n\n---');
  const hrs = blocks.filter((b) => b.type === 'hr');
  assert.equal(hrs.length, 4);
  assert.equal(hrs[0].type === 'hr' ? hrs[0].ornamentId : null, 'aldus');
  assert.equal(hrs[1].type === 'hr' ? hrs[1].ornamentId : null, 'celestial');
  assert.equal(hrs[2].type === 'hr' ? hrs[2].ornamentId : null, 'asterism');
  assert.equal(hrs[3].type === 'hr' ? hrs[3].ornamentId : null, undefined);
});
