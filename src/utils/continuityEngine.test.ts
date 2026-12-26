import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeProjectContinuity } from './continuityEngine.ts';
import type { Project, Node } from '../types/index.ts';

function makeDoc(id: string, title: string, content: string): Node {
  return {
    id,
    title,
    kind: 'document',
    docType: 'prose',
    status: 'draft',
    label: 'none',
    synopsis: '',
    notes: '',
    content,
    tags: [],
    comments: [],
    snapshots: [],
    children: [],
    wordTarget: 0,
    include: true,
    origin: '',
  };
}

function makeProject(docs: Node[]): Project {
  return {
    id: 'p1',
    title: 'Test Novel',
    subtitle: '',
    author: 'Vestevi',
    workKind: 'novel',
    premise: '',
    theme: '',
    conflict: '',
    epigraph: '',
    structure: 'three_act',
    sceneBreak: '* * *',
    citeStyle: 'authorYear',
    wordGoal: 50000,
    dailyGoal: 500,
    binder: docs,
    trash: [],
    pins: [],
    characters: [
      {
        id: 'ch1',
        name: 'Маркус',
        role: 'Герой',
        pronouns: 'он/его',
        goal: '',
        need: '',
        flaw: '',
        fear: '',
        arc: '',
        appearance: 'Высокий мужчина, у него зелёные глаза и тёмные волосы.',
        voice: '',
        backstory: '',
        relations: '',
        notes: '',
        color: '#d97706',
      },
      {
        id: 'ch2',
        name: 'Виктор',
        role: 'Наставник',
        pronouns: 'он/его',
        goal: '',
        need: '',
        flaw: '',
        fear: '',
        arc: '',
        appearance: '',
        voice: '',
        backstory: '',
        relations: '',
        notes: '',
        color: '#3b82f6',
      },
      {
        id: 'ch3',
        name: 'Забытый Страж',
        role: 'Второстепенный',
        pronouns: '',
        goal: '',
        need: '',
        flaw: '',
        fear: '',
        arc: '',
        appearance: '',
        voice: '',
        backstory: '',
        relations: '',
        notes: '',
        color: '#10b981',
      },
    ],
    places: [],
    artifacts: [],
    sources: [],
    plotlines: [],
    mind: [],
    scratch: '',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  };
}

test('continuity engine detects eye color contradictions, post-death reappearances, name drift, and uncatalogued names', () => {
  const proj = makeProject([
    makeDoc(
      'd1',
      'Глава 1',
      'В тумане Маркус прищурил карие глаза и взглянул на древний замок. Рядом старый Виктор погиб на мосту под стрелами. В письме упоминался Алессандро, а позже стражник снова назвал Алессандро и крикнул Алессандро.',
    ),
    makeDoc(
      'd2',
      'Глава 2',
      'На следующее утро Виктор вошёл в таверну и спокойно сказал пару слов. Тем временем на площади все обсуждали Алесандро.',
    ),
  ]);

  const report = analyzeProjectContinuity(proj);

  // 1. Eye color contradiction (Story Bible: зелёные vs Chapter 1: карие)
  const eyeIssue = report.issues.find((i) => i.kind === 'trait-conflict' && i.entity === 'Маркус');
  assert.ok(eyeIssue, 'Expected eye color conflict for Маркус');
  assert.equal(eyeIssue.first.value, 'зелёные');
  assert.equal(eyeIssue.second.value, 'карие / коричневые');

  // 2. Post-death reappearance (Виктор dies in Chapter 1, walks & speaks in Chapter 2)
  const deathIssue = report.issues.find((i) => i.kind === 'timeline-death' && i.entity === 'Виктор');
  assert.ok(deathIssue, 'Expected post-death continuity flag for Виктор');

  // 3. Name spelling drift (Алессандро vs Алесандро)
  const driftIssue = report.issues.find((i) => i.kind === 'name-drift');
  assert.ok(driftIssue, 'Expected spelling drift between Алессандро and Алесандро');

  // 4. Uncatalogued recurring entity (Алессандро appears 3 times, not in characters)
  const uncat = report.uncatalogued.find((u) => u.name === 'Алессандро');
  assert.ok(uncat, 'Expected Алессандро in uncatalogued recurring entities');
  assert.equal(uncat.count, 3);

  // 5. Unused canon entry (Забытый Страж has 0 mentions)
  assert.ok(report.unusedCanon.some((u) => u.name === 'Забытый Страж'));
});
