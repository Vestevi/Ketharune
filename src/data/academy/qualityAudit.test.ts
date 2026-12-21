import assert from 'node:assert/strict';
import test from 'node:test';
import { CURATED_ASSESSMENT_QUESTIONS } from './assessments.ts';
import { ALL_CORE_MODULES, FORMAT_MODULES } from './builder.ts';
import { ACADEMY_GLOSSARY } from './glossary.ts';

const ALL_MODULES = [...ALL_CORE_MODULES, ...Object.values(FORMAT_MODULES)];

const FORBIDDEN_FABRICATED_CLAIMS = [
  '80% собранных материалов',
  'В 70% случаев фильтр',
  'ловит 99% ошибок',
  'вылавливают 95% скрытых опечаток',
  '90% нон-фикшна можно было бы сжать',
  '60% истории рассказывается без диалогов',
  '90% игроков их пролистнут',
  'открывают 50% подписчиков',
  'открываемость 40–60%',
  '80% судьбы статьи',
  'среди 90% претендентов',
  'умирают 80% черновиков',
  'на 90% зависит от того',
  '90% романов погибают',
  '80% игроков просто прокликивают',
];

test('Academy catalog has valid quizzes, no duplicate options, no invalid indices', () => {
  assert.equal(ALL_MODULES.length, 38);
  let lessonCount = 0;

  for (const mod of ALL_MODULES) {
    for (const lesson of mod.lessons) {
      lessonCount += 1;
      assert.ok(lesson.title.trim().length > 0, `empty title: ${lesson.id}`);
      assert.ok(lesson.summary.trim().length > 0, `empty summary: ${lesson.id}`);
      assert.ok(lesson.deepExplanation, `missing deepExplanation: ${lesson.id}`);

      if (lesson.quiz) {
        const opts = lesson.quiz.options;
        assert.ok(opts.length >= 2, `too few quiz options: ${lesson.id}`);
        assert.equal(new Set(opts).size, opts.length, `duplicate quiz options: ${lesson.id}`);
        assert.ok(
          lesson.quiz.correctIndex >= 0 && lesson.quiz.correctIndex < opts.length,
          `invalid quiz correctIndex: ${lesson.id}`,
        );
      }

      const blob = JSON.stringify(lesson);
      for (const bad of FORBIDDEN_FABRICATED_CLAIMS) {
        assert.ok(!blob.includes(bad), `fabricated claim "${bad}" reappeared in ${lesson.id}`);
      }
      assert.ok(!/ {2,}/.test(lesson.title), `double space in title: ${lesson.id}`);
      assert.ok(!/ {2,}/.test(lesson.summary), `double space in summary: ${lesson.id}`);
      assert.ok(!/\s+[,.!?:;]/.test(lesson.title), `space before punctuation in title: ${lesson.id}`);
    }
  }

  assert.equal(lessonCount, 170);
});

test('curated assessments and glossary have no duplicate ids or invalid answer indices', () => {
  const glossaryIds = new Set<string>();
  for (const term of ACADEMY_GLOSSARY) {
    assert.ok(!glossaryIds.has(term.id), `duplicate glossary id: ${term.id}`);
    glossaryIds.add(term.id);
    assert.ok(term.definition.trim().length > 5);
  }
  assert.ok(glossaryIds.size >= 84);

  const qIds = new Set<string>();
  for (const q of CURATED_ASSESSMENT_QUESTIONS) {
    assert.ok(!qIds.has(q.id), `duplicate assessment id: ${q.id}`);
    qIds.add(q.id);
    assert.equal(new Set(q.options).size, q.options.length, `duplicate options in ${q.id}`);
    assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length, `invalid correctIndex in ${q.id}`);
  }
  assert.ok(qIds.size >= 25);
});
