import assert from 'node:assert/strict';
import test from 'node:test';
import { ALL_CORE_MODULES, FORMAT_MODULES } from './builder.ts';
import {
  ACADEMY_PRACTICES,
  evaluateLessonDraftLocally,
  evaluatePractice,
  getInitialShuffledOrder,
  getPracticesForLesson,
  type PracticeSubmission,
} from './practices.ts';
import type {
  ClassifyMatchPractice,
  RewriteSlotsPractice,
  SequenceOrderPractice,
  SpotErrorsPractice,
} from './types.ts';

const ALL_MODULES = [...ALL_CORE_MODULES, ...Object.values(FORMAT_MODULES)];
const MODULE_IDS = new Set(ALL_MODULES.map((m) => m.id));
const LESSON_TO_MODULE = new Map<string, string>();
for (const m of ALL_MODULES) {
  for (const l of m.lessons) {
    LESSON_TO_MODULE.set(l.id, m.id);
  }
}

test('ACADEMY_PRACTICES has 44 unique, balanced labs linked to real modules/lessons', () => {
  assert.equal(ACADEMY_PRACTICES.length, 44);
  const seenIds = new Set<string>();
  const kindCounts: Record<string, number> = {};

  for (const p of ACADEMY_PRACTICES) {
    assert.ok(!seenIds.has(p.id), `duplicate practice id: ${p.id}`);
    seenIds.add(p.id);
    assert.ok(MODULE_IDS.has(p.moduleId), `unknown moduleId ${p.moduleId} in ${p.id}`);
    assert.equal(
      LESSON_TO_MODULE.get(p.lessonId),
      p.moduleId,
      `lessonId ${p.lessonId} does not belong to ${p.moduleId}`,
    );
    assert.ok(p.passPercent >= 60 && p.passPercent <= 100);
    assert.ok(p.summaryRule.trim().length > 10);
    kindCounts[p.kind] = (kindCounts[p.kind] ?? 0) + 1;
  }

  assert.deepEqual(kindCounts, {
    spot_errors: 11,
    sequence_order: 11,
    classify_match: 11,
    rewrite_slots: 11,
  });
});

test('every practice scores 100% on canonical solution and fails on wrong solution', () => {
  for (const p of ACADEMY_PRACTICES) {
    let canonical: PracticeSubmission;
    let wrong: PracticeSubmission;

    if (p.kind === 'spot_errors') {
      const sp = p as SpotErrorsPractice;
      const errIds = sp.segments.filter((s) => s.isError).map((s) => s.id);
      const cleanIds = sp.segments.filter((s) => !s.isError).map((s) => s.id);
      assert.ok(errIds.length > 0 && cleanIds.length > 0, `bad spot_errors balance: ${p.id}`);
      canonical = { kind: 'spot_errors', selectedIds: errIds };
      wrong = { kind: 'spot_errors', selectedIds: cleanIds };
    } else if (p.kind === 'sequence_order') {
      const sq = p as SequenceOrderPractice;
      assert.equal(sq.items.length, sq.correctOrder.length);
      assert.equal(new Set(sq.correctOrder).size, sq.correctOrder.length);
      const shuffled = getInitialShuffledOrder(sq);
      assert.equal(shuffled.length, sq.correctOrder.length);
      assert.ok(
        !shuffled.every((id, i) => id === sq.correctOrder[i]),
        `shuffled order leaked answer for ${p.id}`,
      );
      canonical = { kind: 'sequence_order', order: sq.correctOrder };
      wrong = { kind: 'sequence_order', order: [...sq.correctOrder].reverse() };
    } else if (p.kind === 'classify_match') {
      const cl = p as ClassifyMatchPractice;
      const catIds = cl.categories.map((c) => c.id);
      assert.ok(catIds.length >= 2);
      const goodMap: Record<string, string> = {};
      const badMap: Record<string, string> = {};
      for (const item of cl.items) {
        assert.ok(catIds.includes(item.correctCategoryId));
        goodMap[item.id] = item.correctCategoryId;
        badMap[item.id] = catIds.find((id) => id !== item.correctCategoryId)!;
      }
      canonical = { kind: 'classify_match', assignments: goodMap };
      wrong = { kind: 'classify_match', assignments: badMap };
    } else {
      const rw = p as RewriteSlotsPractice;
      const goodChoices: Record<string, number> = {};
      const badChoices: Record<string, number> = {};
      for (const slot of rw.slots) {
        assert.ok(slot.correctIndex >= 0 && slot.correctIndex < slot.options.length);
        assert.equal(new Set(slot.options).size, slot.options.length, `dup slot options in ${p.id}`);
        goodChoices[slot.id] = slot.correctIndex;
        badChoices[slot.id] = (slot.correctIndex + 1) % slot.options.length;
      }
      canonical = { kind: 'rewrite_slots', choices: goodChoices };
      wrong = { kind: 'rewrite_slots', choices: badChoices };
    }

    const passRes = evaluatePractice(p, canonical);
    assert.equal(passRes.percent, 100, `canonical solution did not score 100% for ${p.id}`);
    assert.equal(passRes.passed, true, `canonical solution did not pass for ${p.id}`);
    assert.equal(passRes.items.length, passRes.total);

    const failRes = evaluatePractice(p, wrong);
    assert.equal(failRes.passed, false, `wrong solution unexpectedly passed for ${p.id}`);
    assert.ok(failRes.percent < p.passPercent);
  }
});

test('getPracticesForLesson returns linked practices', () => {
  const deepPov = getPracticesForLesson('m9-deep-pov');
  assert.ok(deepPov.length >= 2);
  assert.ok(deepPov.every((p) => p.lessonId === 'm9-deep-pov'));
});

test('evaluateLessonDraftLocally grades deterministically without AI', () => {
  const empty = evaluateLessonDraftLocally('', { goalWords: 10 });
  assert.equal(empty.wordCount, 0);
  assert.equal(empty.goalMet, false);
  assert.equal(empty.overallPassed, false);

  const clean = evaluateLessonDraftLocally(
    'Тихий ветер прошёл по саду. На террасе скрипнула старая дверь. Марк отложил книгу, понял свою ошибку и решил вернуться домой, чтобы поговорить с другом о своей цели.',
    { goalWords: 15, checklistDone: 2, checklistTotal: 2, language: 'ru', prompt: 'Опишите героя, его цель и поступок.' },
  );
  assert.ok(clean.wordCount >= 15);
  assert.equal(clean.goalMet, true);
  assert.equal(clean.isSpamOrRepetitive, false);
  assert.equal(clean.overallPassed, true);

  // Repeated spam word MUST fail even if word count exceeds the goal!
  const spam = evaluateLessonDraftLocally(
    'Писюн. '.repeat(192),
    { goalWords: 160, language: 'ru', prompt: 'Опишите главного героя, его цель, ошибку и сцену.' },
  );
  assert.equal(spam.isSpamOrRepetitive, true);
  assert.equal(spam.overallPassed, false);

  // Keyboard mash / gibberish MUST fail!
  const gibberish = evaluateLessonDraftLocally(
    'фывапролдж йцукенгшщз ячсмитьбю qwertyuiop asdfghjkl zxcvbnm фывап йцуке бвгджзклмн пкртсвмн фывап йцукен asdfgh qwerty zxcvbn.',
    { goalWords: 12, language: 'ru', prompt: 'Опишите главного героя и его цель.' },
  );
  assert.equal(gibberish.isSpamOrRepetitive, true);
  assert.equal(gibberish.overallPassed, false);

  // Soft 85% tolerance lets meaningful 156/160 drafts pass
  const bio =
    'Молодой герой вырос в шумном портовом городе и с юности мечтал вырваться в далёкую столицу, чтобы доказать всем свою значимость. Он ошибочно верит, что уважение друзей покупается дорогими вещами, редкими трофеями и показной щедростью на каждом шагу. Поэтому парень тратит почти все случайные заработки на шумные развлечения, закуски, редкие компьютерные игры и мелкие подарки, пытаясь скрыть собственное внутреннее одиночество и страх оказаться никому не нужным. Его единственный близкий друг поддерживает это неровное общение лишь ради доступа к старому компьютеру и долгим вечерним посиделкам за экраном. Уставшая мать давно смирилась с леностью сына, но каждый вечер молча оставляет на кухонном столе короткую записку со списком насущных домашних дел. На самом деле герою нужно понять, что настоящая человеческая ценность рождается из ответственности, искренности и честного труда. В первой сцене он находит на столе неоплаченный счёт за квартиру и вместо привычного громкого спора впервые молча отдаёт все отложенные монеты, выбирая зрелый поступок вместо очередной пустой отговорки.';
  const realDraft = evaluateLessonDraftLocally(bio, {
    goalWords: 160,
    language: 'ru',
    prompt: 'Опишите своего главного героя в 4 строках: 1) Чего он хочет внешне? 2) Во что ошибочно верит? 3) Что ему нужно понять на самом деле? 4) Какая сцена в начале покажет это через поступок?',
  });
  assert.ok(realDraft.wordCount >= 145 && realDraft.wordCount < 160, `expected 145..159 words, got ${realDraft.wordCount}`);
  assert.equal(realDraft.goalMet, true);
  assert.equal(realDraft.isSpamOrRepetitive, false);
  assert.equal(realDraft.overallPassed, true);

  const noisy = evaluateLessonDraftLocally(
    'Привет , это   черновик с ошибкой.',
    { goalWords: 20, language: 'ru' },
  );
  assert.equal(noisy.goalMet, false);
  assert.ok(noisy.issues.length > 0);
  assert.equal(noisy.overallPassed, false);
});
