import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSearchIndex, searchIndex, tokenize } from './search.ts';

test('tokenize handles unicode and punctuation', () => {
  assert.deepEqual(tokenize('Привет, мир! 2026'), ['привет', 'мир', '2026']);
});

test('bm25 ranks title matches above body matches', () => {
  const idx = buildSearchIndex([
    { id: 'a', title: 'Кошки', content: 'собака и другие животные', tags: [] },
    { id: 'b', title: 'Животные', content: 'кошки встречаются часто', tags: [] },
  ]);
  const hits = searchIndex(idx, 'кошки');
  assert.equal(hits[0].id, 'a');
});

test('empty query returns no hits', () => {
  const idx = buildSearchIndex([{ id: 'a', title: 'A', content: 'b', tags: [] }]);
  assert.deepEqual(searchIndex(idx, '   '), []);
});

test('tag terms are indexed', () => {
  const idx = buildSearchIndex([{ id: 'a', title: 'A', content: '', tags: ['тест'] }]);
  assert.equal(searchIndex(idx, 'тест')[0].id, 'a');
});
test('incremental update adds, edits and removes documents', () => {
  const idx = buildSearchIndex([{ id: 'a', title: 'A', content: 'alpha', tags: [] }]);
  updateSearchIndex(idx, [{ id: 'a', title: 'A', content: 'beta', tags: [] }, { id: 'b', title: 'B', content: 'gamma', tags: [] }]);
  assert.equal(idx.docs.size, 2);
  assert.equal(searchIndex(idx, 'alpha').length, 0);
  assert.equal(searchIndex(idx, 'beta')[0].id, 'a');
  updateSearchIndex(idx, []);
  assert.equal(idx.docs.size, 0);
  assert.equal(idx.totalLen, 0);
});
import { updateSearchIndex } from './search.ts';

test('df and postings stay consistent after removals', () => {
  const idx = buildSearchIndex([
    { id: 'a', title: 'A', content: 'alpha beta', tags: [] },
    { id: 'b', title: 'B', content: 'alpha', tags: [] },
  ]);
  assert.equal(idx.df.get('alpha'), 2);
  updateSearchIndex(idx, [{ id: 'b', title: 'B', content: 'alpha', tags: [] }]);
  assert.equal(idx.df.get('alpha'), 1);
  assert.deepEqual([...idx.postings.get('alpha')!.keys()], ['b']);
  updateSearchIndex(idx, []);
  assert.equal(idx.df.size, 0);
  assert.equal(idx.postings.size, 0);
  assert.equal(idx.totalLen, 0);
});
