import test from 'node:test';
import assert from 'node:assert/strict';
import { checkGrammar } from './grammarEngine.ts';

test('Grammar engine finds a real grammar issue and replacement', async () => {
  const issues = await checkGrammar('Привет  мир мир.Тест', 'ru-RU');
  assert.ok(issues.length > 0);
  assert.ok(issues.some((i) => i.ruleId === 'SENTENCE_WHITESPACE'));
  assert.ok(issues.some((i) => i.replacements.length > 0));
});
