import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_CORE_MODULES,
  FORMAT_MODULES,
  compileCourse,
  createDefaultConfig,
  createEmptyProgress,
  getAllCatalogTotals,
  getCourseStats,
  getNextUncompletedLesson,
} from './builder.ts';
import {
  ALL_CORE_MODULE_IDS,
  AUTHOR_ROLES,
  WRITING_FORMATS,
  type CoreModuleId,
} from './types.ts';

describe('Writing Academy Curriculum & Compiler', () => {
  it('covers all 24 core modules and all 14 writing formats with rich lessons and deep explanations', () => {
    assert.equal(ALL_CORE_MODULES.length, 24);
    assert.deepEqual(
      ALL_CORE_MODULES.map((m) => m.coreId),
      ALL_CORE_MODULE_IDS,
    );

    assert.equal(Object.keys(FORMAT_MODULES).length, WRITING_FORMATS.length);
    for (const fmt of WRITING_FORMATS) {
      const mod = FORMAT_MODULES[fmt.id];
      assert.ok(mod, `Missing format master module for ${fmt.id}`);
      assert.ok(mod.lessons.length >= 4, `Format ${fmt.id} should have at least 4 deep lessons`);
    }

    const totals = getAllCatalogTotals();
    assert.equal(totals.totalModules, 38);
    assert.ok(totals.totalLessons >= 170, `Expected >=170 total catalog lessons, got ${totals.totalLessons}`);

    // Verify every single lesson has unique id, sections, coreIdea, deepExplanation, and valid quiz indices
    const seenIds = new Set<string>();
    const allModules = [...ALL_CORE_MODULES, ...Object.values(FORMAT_MODULES)];
    for (const mod of allModules) {
      for (const lesson of mod.lessons) {
        assert.ok(!seenIds.has(lesson.id), `Duplicate lesson id: ${lesson.id}`);
        seenIds.add(lesson.id);
        assert.ok(lesson.sections.length >= 1, `Lesson ${lesson.id} has no sections`);
        assert.ok(lesson.minutes > 0, `Lesson ${lesson.id} minutes must be > 0`);
        assert.ok(lesson.coreIdea, `Lesson ${lesson.id} is missing coreIdea`);
        assert.ok(lesson.coreIdea.idea.length >= 20, `Lesson ${lesson.id} coreIdea.idea too short`);
        assert.ok(lesson.coreIdea.whyThisWay.length >= 20, `Lesson ${lesson.id} coreIdea.whyThisWay too short`);
        assert.ok(lesson.coreIdea.whyNotOther.length >= 20, `Lesson ${lesson.id} coreIdea.whyNotOther too short`);
        assert.ok(lesson.deepExplanation, `Lesson ${lesson.id} is missing deepExplanation`);
        assert.ok(lesson.deepExplanation.simpleAnalogy.length >= 20, `Lesson ${lesson.id} simpleAnalogy too short`);
        assert.ok(lesson.deepExplanation.stepByStep.length >= 3, `Lesson ${lesson.id} stepByStep must have >= 3 steps`);
        assert.ok(lesson.deepExplanation.selfDiagnostic.length >= 15, `Lesson ${lesson.id} selfDiagnostic too short`);
        assert.ok(lesson.deepExplanation.quickDrill.length >= 15, `Lesson ${lesson.id} quickDrill too short`);
        if (lesson.quiz) {
          assert.ok(
            lesson.quiz.correctIndex >= 0 && lesson.quiz.correctIndex < lesson.quiz.options.length,
            `Lesson ${lesson.id} has invalid quiz correctIndex`,
          );
        }
      }
    }
  });

  it('scales cleanly from express < standard < full_massive (massive has 25 modules and 110+ lessons)', () => {
    const express = compileCourse(createDefaultConfig('beginner', 'magazine_article', 'express'));
    const standard = compileCourse(createDefaultConfig('beginner', 'magazine_article', 'standard'));
    const massive = compileCourse(createDefaultConfig('beginner', 'magazine_article', 'full_massive'));

    assert.ok(express.totalLessons < standard.totalLessons);
    assert.ok(standard.totalLessons < massive.totalLessons);
    assert.equal(massive.modules.length, 25);
    assert.ok(massive.totalLessons >= 110, `Expected massive course >= 110 lessons, got ${massive.totalLessons}`);
    assert.ok(massive.totalMinutes >= 1700, `Expected massive course >= 1700 minutes, got ${massive.totalMinutes}`);

    // Format master module is included and positioned prominently
    assert.ok(massive.modules.some((m) => m.formatId === 'magazine_article'));
    assert.equal(massive.modules[1].formatId, 'magazine_article');
  });

  it('compiles a valid non-empty tailored course for every role × format combination', () => {
    for (const role of AUTHOR_ROLES) {
      for (const fmt of WRITING_FORMATS) {
        const compiled = compileCourse(createDefaultConfig(role.id, fmt.id, 'standard'));
        assert.equal(compiled.role.id, role.id);
        assert.equal(compiled.format.id, fmt.id);
        assert.ok(compiled.modules.some((m) => m.formatId === fmt.id));
        assert.ok(compiled.totalLessons >= 20, `Too few lessons for ${role.id}/${fmt.id}`);
      }
    }
  });

  it('supports partial and custom module selection with depth control', () => {
    const selected: CoreModuleId[] = ['dialogue', 'editing_5pass'];
    const customConfig = {
      ...createDefaultConfig('pro', 'screenplay', 'custom'),
      selectedCoreModules: selected,
      depth: 'maximum' as const,
    };
    const course = compileCourse(customConfig);

    // Format master first (since mindset_idea not selected), then dialogue, then editing_5pass
    assert.deepEqual(
      course.modules.map((m) => m.formatId ?? m.coreId),
      ['screenplay', 'dialogue', 'editing_5pass'],
    );

    const essentialConfig = { ...customConfig, depth: 'essential' as const };
    const essentialCourse = compileCourse(essentialConfig);
    assert.ok(essentialCourse.totalLessons < course.totalLessons);
  });

  it('tracks progress percentage and next uncompleted lesson accurately', () => {
    const course = compileCourse(createDefaultConfig('hobbyist', 'novel', 'express'));
    const progress = createEmptyProgress();

    const first = getNextUncompletedLesson(course, progress);
    assert.ok(first);
    assert.equal(first.id, course.modules[0].lessons[0].id);

    const stats0 = getCourseStats(course, progress);
    assert.equal(stats0.completedCount, 0);
    assert.equal(stats0.percent, 0);
    assert.equal(stats0.remainingMinutes, course.totalMinutes);

    progress.completedLessons.push(first.id);
    const stats1 = getCourseStats(course, progress);
    assert.equal(stats1.completedCount, 1);
    assert.equal(stats1.remainingMinutes, course.totalMinutes - first.minutes);

    const second = getNextUncompletedLesson(course, progress);
    assert.ok(second);
    assert.notEqual(second.id, first.id);
  });
});
