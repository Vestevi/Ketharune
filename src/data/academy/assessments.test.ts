import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_CORE_MODULES,
  FORMAT_MODULES,
  compileCourse,
  createDefaultConfig,
  createEmptyProgress,
} from './builder.ts';
import { ACADEMY_GLOSSARY } from './glossary.ts';
import {
  CURATED_ASSESSMENT_QUESTIONS,
  PASS_THRESHOLD,
  applyAssessmentToProgress,
  buildDiagnosticAssessment,
  buildFinalCourseAssessment,
  buildModuleAssessment,
  buildRemediationAssessment,
  buildTerminologyAssessment,
  evaluateAssessment,
} from './assessments.ts';

describe('Writing Academy v2 Glossary, Assessments & Smart Remediation', () => {
  const allCatalogModules = [...ALL_CORE_MODULES, ...Object.values(FORMAT_MODULES)];
  const moduleIdSet = new Set(allCatalogModules.map((m) => m.id));
  const lessonToModule = new Map<string, string>();
  for (const mod of allCatalogModules) {
    for (const lesson of mod.lessons) {
      lessonToModule.set(lesson.id, mod.id);
    }
  }

  it('has 84+ glossary terms with zero broken moduleId/lessonId references', () => {
    assert.ok(ACADEMY_GLOSSARY.length >= 84, `Expected >=84 glossary terms, got ${ACADEMY_GLOSSARY.length}`);
    const seen = new Set<string>();
    for (const g of ACADEMY_GLOSSARY) {
      assert.ok(!seen.has(g.id), `Duplicate glossary term id: ${g.id}`);
      seen.add(g.id);
      assert.ok(moduleIdSet.has(g.moduleId), `Broken moduleId ${g.moduleId} in glossary term ${g.id}`);
      assert.equal(
        lessonToModule.get(g.lessonId),
        g.moduleId,
        `Broken lessonId ${g.lessonId} (expected module ${g.moduleId}) in glossary term ${g.id}`,
      );
      assert.ok(g.definition.length >= 20, `Definition too short for ${g.id}`);
      assert.ok(g.whyItMatters.length >= 15, `whyItMatters too short for ${g.id}`);
    }
  });

  it('has 25+ curated diagnostic questions with valid options and links', () => {
    assert.ok(
      CURATED_ASSESSMENT_QUESTIONS.length >= 25,
      `Expected >=25 curated questions, got ${CURATED_ASSESSMENT_QUESTIONS.length}`,
    );
    const seen = new Set<string>();
    for (const q of CURATED_ASSESSMENT_QUESTIONS) {
      assert.ok(!seen.has(q.id), `Duplicate curated question id: ${q.id}`);
      seen.add(q.id);
      assert.ok(moduleIdSet.has(q.moduleId), `Broken moduleId ${q.moduleId} in question ${q.id}`);
      assert.equal(
        lessonToModule.get(q.lessonId),
        q.moduleId,
        `Broken lessonId ${q.lessonId} in question ${q.id}`,
      );
      assert.ok(q.options.length >= 3, `Too few options in ${q.id}`);
      assert.ok(
        q.correctIndex >= 0 && q.correctIndex < q.options.length,
        `Invalid correctIndex in ${q.id}`,
      );
    }
  });

  it('builds a valid module exam for every single one of the 38 catalog modules', () => {
    // Check all 24 core modules inside a full_massive novel course
    const massive = compileCourse(createDefaultConfig('pro', 'novel', 'full_massive'));
    for (const mod of massive.modules) {
      const qs = buildModuleAssessment(massive, mod.id, ACADEMY_GLOSSARY, CURATED_ASSESSMENT_QUESTIONS, 'ru');
      assert.ok(qs.length >= 4, `Module ${mod.id} exam should have >=4 questions, got ${qs.length}`);
      for (const q of qs) {
        assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length, `Invalid option index in ${q.id}`);
        assert.equal(q.moduleId, mod.id, `Question ${q.id} in ${mod.id} exam has wrong moduleId`);
      }
    }

    // Check all 12 format master modules
    for (const fmtId of Object.keys(FORMAT_MODULES) as Array<keyof typeof FORMAT_MODULES>) {
      const c = compileCourse(createDefaultConfig('beginner', fmtId, 'standard'));
      const fmtMod = FORMAT_MODULES[fmtId];
      const qs = buildModuleAssessment(c, fmtMod.id, ACADEMY_GLOSSARY, CURATED_ASSESSMENT_QUESTIONS, 'ru');
      assert.ok(qs.length >= 4, `Format module ${fmtMod.id} exam should have >=4 questions, got ${qs.length}`);
    }
  });

  it('builds Terminology (16q), Diagnostic (12q), and Final Course (24q) assessments', () => {
    const course = compileCourse(createDefaultConfig('beginner', 'short_story', 'full_massive'));

    const terms = buildTerminologyAssessment(course, ACADEMY_GLOSSARY, 'ru', '1');
    assert.equal(terms.length, 16);
    assert.ok(terms.every((q) => q.kind === 'term'));

    const diag = buildDiagnosticAssessment(course, CURATED_ASSESSMENT_QUESTIONS, 'ru', '1');
    assert.equal(diag.length, 12);
    assert.ok(diag.every((q) => q.kind === 'diagnosis' || q.kind === 'technique'));

    const finalExam = buildFinalCourseAssessment(
      course,
      ACADEMY_GLOSSARY,
      CURATED_ASSESSMENT_QUESTIONS,
      'ru',
      '1',
    );
    assert.equal(finalExam.length, 24);
  });

  it('evaluates failed test, groups missed lessons with deepExplanation for remediation, and clears them upon retake pass', () => {
    const course = compileCourse(createDefaultConfig('beginner', 'novel', 'full_massive'));
    const questions = buildFinalCourseAssessment(
      course,
      ACADEMY_GLOSSARY,
      CURATED_ASSESSMENT_QUESTIONS,
      'ru',
      'remediation-test',
    );

    // Deliberately answer only first 6 correctly (25% -> FAIL below 75%)
    const failAnswers: Record<string, number> = {};
    questions.forEach((q, idx) => {
      failAnswers[q.id] = idx < 6 ? q.correctIndex : (q.correctIndex + 1) % q.options.length;
    });

    const evalFail = evaluateAssessment(questions, failAnswers, course, allCatalogModules);
    assert.equal(evalFail.passed, false);
    assert.ok(evalFail.percent < PASS_THRESHOLD);
    assert.equal(evalFail.correct, 6);
    assert.equal(evalFail.missedQuestions.length, questions.length - 6);
    assert.ok(evalFail.missedLessonIds.length >= 5);
    assert.ok(evalFail.remediationGroups.length >= 1);

    // Every remediation lesson item must resolve its real lesson with deepExplanation
    for (const grp of evalFail.remediationGroups) {
      for (const item of grp.lessons) {
        assert.ok(item.lesson, `Missing lesson object for ${item.lessonId}`);
        assert.ok(item.lesson?.deepExplanation, `Missing deepExplanation for ${item.lessonId}`);
        assert.ok(item.missedQuestions.length >= 1);
      }
    }

    // Apply failed attempt -> missed lessons flagged in needsReviewLessons
    let progress = createEmptyProgress();
    progress = applyAssessmentToProgress(progress, 'final', 'final', 'Final Exam', evalFail);
    assert.equal(progress.assessmentHistory?.length, 1);
    assert.equal(progress.assessmentHistory?.[0].passed, false);
    for (const lid of evalFail.missedLessonIds) {
      assert.ok(progress.needsReviewLessons?.includes(lid), `Expected ${lid} in needsReviewLessons`);
    }

    // Build targeted remediation retake exam from those weak lessons
    const retakeQs = buildRemediationAssessment(
      course,
      evalFail.missedLessonIds,
      ACADEMY_GLOSSARY,
      CURATED_ASSESSMENT_QUESTIONS,
      'ru',
    );
    assert.ok(retakeQs.length >= 5, `Expected >=5 remediation questions, got ${retakeQs.length}`);
    for (const rq of retakeQs) {
      assert.ok(
        evalFail.missedLessonIds.includes(rq.lessonId),
        `Remediation question ${rq.id} should belong to missed lessons`,
      );
    }

    // Answer all remediation questions correctly -> clears those lessons from needsReviewLessons
    const passAnswers: Record<string, number> = {};
    for (const rq of retakeQs) passAnswers[rq.id] = rq.correctIndex;
    const evalPass = evaluateAssessment(retakeQs, passAnswers, course, allCatalogModules);
    assert.equal(evalPass.passed, true);
    assert.equal(evalPass.percent, 100);

    progress = applyAssessmentToProgress(progress, 'remediation', 'remediation', 'Retake', evalPass);
    assert.equal(progress.assessmentHistory?.length, 2);
    for (const lid of evalPass.correctLessonIds) {
      assert.ok(!progress.needsReviewLessons?.includes(lid), `Mastered lesson ${lid} should be cleared from needsReviewLessons`);
    }
  });
});
