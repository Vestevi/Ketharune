import test from 'node:test';
import assert from 'node:assert/strict';
import { autoFixText } from './autofix.ts';

test('autofix removes repeated words and normalizes spaces', () => {
  const res = autoFixText('Привет  мир мир,это тест.');
  assert.equal(res.text, 'Привет мир, это тест.');
  assert.ok(res.changed);
});

test('autofix keeps hyphens and sentence casing untouched', () => {
  const res = autoFixText('кот-рыба и Hello world');
  assert.equal(res.text, 'кот-рыба и Hello world');
  assert.equal(res.changed, false);
});

test('autofix corrects dictionary typos preserving case', () => {
  assert.equal(autoFixText('напирмер').text, 'например');
  assert.equal(autoFixText('Teh text').text, 'The text');
});