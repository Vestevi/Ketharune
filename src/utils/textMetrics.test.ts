import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeWritingPacing } from './textMetrics.ts';

test('analyzeWritingPacing computes dialogue ratio, pacing buckets, and repetitions', () => {
  const sample = [
    '— Привет, фонарь горит ярко и освещает весь причал! — сказал старый фонарщик.',
    'Ночь была тихой.',
    'Фонарь освещал пустую набережную, каменные ступени, старую пристань, мокрый гранит и тёмную воду у старого маяка в этот поздний и тревожный вечер.',
  ].join('\n');

  const res = analyzeWritingPacing(sample);
  assert.ok(res.dialogueRatio > 0.25 && res.dialogueRatio < 0.7);
  assert.ok(res.shortPct > 0);
  assert.ok(res.longPct > 0);
  assert.ok(res.avgSentenceWords > 3);
  assert.ok(res.topRepetitions.some((r) => r.word === 'фонарь' && r.count >= 2));
});
