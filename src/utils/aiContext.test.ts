import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assembleProjectContext, buildAutoProjectContext } from './aiContext.ts';
import type { Project } from '../types/index.ts';

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'p1',
    title: 'Хроники Севера',
    author: 'Автор',
    subtitle: '',
    workKind: 'novel',
    premise: 'Картограф ищет исчезнувший маяк.',
    conflict: 'Город скрывает правду о шторме.',
    theme: 'Цена памяти',
    epigraph: '',
    structure: '',
    sceneBreak: '***',
    citeStyle: 'authorYear',
    wordGoal: 50000,
    dailyGoal: 1000,
    binder: [],
    trash: [],
    pins: [],
    characters: [
      {
        id: 'c1',
        name: 'Элиас',
        role: 'Протагонист',
        pronouns: 'он',
        goal: 'Найти маяк',
        need: '',
        flaw: 'Не доверяет людям',
        fear: '',
        arc: '',
        appearance: '',
        voice: 'Короткие резкие фразы',
        backstory: '',
        relations: 'Сестра — Марина',
        notes: '',
        color: '#d97706',
      },
    ],
    places: [
      {
        id: 'pl1',
        name: 'Порт-Вейл',
        atmosphere: 'Туманный и солёный',
        purpose: '',
        description: 'Старый причал на скале',
        notes: '',
      },
    ],
    artifacts: [
      {
        id: 'a1',
        name: 'Латунный компас',
        kind: 'Реликвия',
        significance: 'Указывает на маяк',
        description: 'С треснутым стеклом',
      },
    ],
    sources: [],
    plotlines: [],
    mind: [],
    scratch: '',
    created: '2026-01-01',
    modified: '2026-01-01',
    ...overrides,
  };
}

describe('AI Project Context Assembly', () => {
  it('builds structured auto context from project data in both RU and EN', () => {
    const project = makeProject();
    const ru = buildAutoProjectContext(project, 'ru');
    assert.ok(ru.includes('Хроники Севера'));
    assert.ok(ru.includes('Элиас'));
    assert.ok(ru.includes('Порт-Вейл'));
    assert.ok(ru.includes('Латунный компас'));

    const en = buildAutoProjectContext(project, 'en');
    assert.ok(en.includes('Project: Хроники Севера'));
    assert.ok(en.includes('Premise:'));
    assert.ok(en.includes('Characters:'));
    assert.ok(en.includes('Places:'));
  });

  it('respects manual custom override and injects strict non-alterable rules', () => {
    const project = makeProject({
      aiCustomContext: 'Герой — Элиас, 1924 год, без магии.',
      aiStrictRules: 'Не менять имя Элиас. Не добавлять магию.',
    });
    const assembled = assembleProjectContext(project, 'ru');
    assert.equal(assembled.isCustomized, true);
    assert.equal(assembled.hasStrictRules, true);
    assert.equal(assembled.effectiveContext, 'Герой — Элиас, 1924 год, без магии.');
    assert.ok(assembled.combinedBlock.includes('СТРОГИЕ ПРАВИЛА ПРОЕКТА'));
    assert.ok(assembled.combinedBlock.includes('Не менять имя Элиас.'));
    assert.ok(!assembled.combinedBlock.includes('Латунный компас'));
    assert.ok(assembled.estTokens > 0);
  });

  it('localizes strict rules heading in English and handles null project cleanly', () => {
    const empty = assembleProjectContext(null, 'en');
    assert.equal(empty.combinedBlock, '');
    assert.equal(empty.estTokens, 0);

    const assembled = assembleProjectContext(
      makeProject({ aiStrictRules: 'Never alter 1924 setting.' }),
      'en',
    );
    assert.equal(assembled.isCustomized, false);
    assert.equal(assembled.hasStrictRules, true);
    assert.ok(assembled.combinedBlock.includes('STRICT PROJECT RULES (DO NOT ALTER OR VIOLATE)'));
  });
});
