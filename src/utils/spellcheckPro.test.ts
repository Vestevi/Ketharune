import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  convertKeyboardLayout,
  extractProjectWhitelist,
  rankSuggestions,
  runLocalProofreading,
  weightedEditDistance,
} from './spellcheckPro.ts';

describe('High-Precision Multi-Variant Spellcheck & Proofreading Engine', () => {
  it('ranks Damerau-Levenshtein, phonetic, and keyboard-adjacent candidates accurately', () => {
    const ranked = rankSuggestions('напирмер', ['пример', 'например', 'примерно', 'напиток']);
    assert.equal(ranked[0], 'например');
    assert.ok(weightedEditDistance('напирмер', 'например') < weightedEditDistance('напирмер', 'напиток'));
  });

  it('detects wrong keyboard layout mistypes (EN<->RU)', () => {
    assert.equal(convertKeyboardLayout('ghbdtn', 'en2ru'), 'привет');
    assert.equal(convertKeyboardLayout('руддщ', 'ru2en'), 'hello');

    const issues = runLocalProofreading('Он написал ghbdtn и закрыл окно.');
    const hit = issues.find((i) => i.ruleId === 'PRO_WRONG_LAYOUT_EN2RU');
    assert.ok(hit, 'Expected wrong keyboard layout issue');
    assert.equal(hit.replacements[0], 'привет');
  });

  it('catches Russian orthography, paronyms, English typos, and offers multi-variant fixes', () => {
    const text = 'Вообщем, в течении дня он одел пальто и по приезду написал recieve и wierd.';
    const issues = runLocalProofreading(text, { profile: 'standard' });

    const voobshchem = issues.find((i) => i.word.toLowerCase() === 'вообщем');
    assert.ok(voobshchem);
    assert.ok(voobshchem.replacements.length >= 2, 'Should offer multiple variants for "вообщем"');

    assert.ok(issues.some((i) => i.ruleId === 'PRO_RU_V_TECHENIE'));
    assert.ok(issues.some((i) => i.ruleId === 'PRO_RU_ODEL_NADEL'));
    assert.ok(issues.some((i) => i.ruleId === 'PRO_RU_PO_PRIEZDE'));
    assert.ok(issues.some((i) => i.word === 'recieve' && i.replacements[0] === 'receive'));
    assert.ok(issues.some((i) => i.word === 'wierd' && i.replacements[0] === 'weird'));
  });

  it('respects proofreading profiles, optional ё restoration, personal dictionary, and project whitelist', () => {
    const text = 'Он еще пришел к Вальдемар и вообщем устал, но в целом норм.';

    // Without ё restoration
    const std = runLocalProofreading(text, { profile: 'standard', restoreYo: false });
    assert.ok(!std.some((i) => i.ruleId === 'PRO_RU_YO'));

    // With ё restoration enabled
    const withYo = runLocalProofreading(text, { profile: 'standard', restoreYo: true });
    assert.ok(withYo.some((i) => i.ruleId === 'PRO_RU_YO' && i.replacements[0] === 'ещё'));
    assert.ok(withYo.some((i) => i.ruleId === 'PRO_RU_YO' && i.replacements[0] === 'пришёл'));

    // Personal dictionary suppresses flagged word
    const whitelisted = runLocalProofreading('Вообщем это стиль.', {
      profile: 'standard',
      customDictionary: ['вообщем'],
    });
    assert.ok(!whitelisted.some((i) => i.word.toLowerCase() === 'вообщем'));

    // Project whitelist extracts characters, places, and binder titles
    const projSet = extractProjectWhitelist(
      [{ title: 'Глава 1: Кетарун', tags: ['магия'], children: [] }],
      [{ name: 'Вальдемар Светлый' }],
    );
    assert.ok(projSet.has('кетарун'));
    assert.ok(projSet.has('вальдемар'));
  });

  it('detects mixed script, triple letters, жи/ши/ча/ща/чу/щу, transpositions, and everyday typos with zero false positives', () => {
    const text =
      'Првиет! В малако упала сабака, жывот болит, чяшка и чюдо. А пrивет и книгааа — опечатки. Beautifull programing with charatcer.';
    const issues = runLocalProofreading(text, { profile: 'standard' });
    assert.ok(issues.some((i) => i.ruleId === 'PRO_TRANSPOSITION' && i.replacements[0] === 'Привет'));
    assert.ok(issues.some((i) => i.word === 'малако' && i.replacements[0] === 'молоко'));
    assert.ok(issues.some((i) => i.word === 'сабака' && i.replacements[0] === 'собака'));
    assert.ok(issues.some((i) => i.ruleId === 'PRO_RU_ZHI_SHI' && i.replacements[0] === 'живот'));
    assert.ok(issues.some((i) => i.ruleId === 'PRO_RU_CHA_SHA' && i.replacements[0] === 'чашка'));
    assert.ok(issues.some((i) => i.ruleId === 'PRO_RU_CHU_SHU' && i.replacements[0] === 'чудо'));
    assert.ok(issues.some((i) => i.ruleId === 'PRO_MIXED_SCRIPT' && i.replacements[0] === 'привет'));
    assert.ok(issues.some((i) => i.ruleId === 'PRO_TRIPLE_LETTER' && i.replacements[0] === 'книга'));
    assert.ok(issues.some((i) => i.word === 'Beautifull' && i.replacements[0] === 'Beautiful'));
    assert.ok(issues.some((i) => i.word === 'programing' && i.replacements[0] === 'programming'));
    assert.ok(issues.some((i) => i.ruleId === 'PRO_TRANSPOSITION' && i.replacements[0] === 'character'));

    const clean =
      'Длинношеее существо и змееед открыли web-сайт и PDF-документ. Брошюра, парашют и жюри на месте. Form and from, quiet and quite, кот и кто.';
    const cleanIssues = runLocalProofreading(clean, { profile: 'standard' });
    assert.equal(cleanIssues.length, 0, `Unexpected false positives: ${JSON.stringify(cleanIssues)}`);
  });
});
