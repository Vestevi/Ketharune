import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALL_CORE_MODULES,
  COURSE_SCOPES,
  FORMAT_MODULES,
  compileCourse,
  createDefaultConfig,
} from './builder.ts';
import { AUTHOR_ROLES, WRITING_FORMATS } from './types.ts';
import { ACADEMY_GLOSSARY } from './glossary.ts';
import { CURATED_ASSESSMENT_QUESTIONS } from './assessments.ts';
import { ACADEMY_PRACTICES } from './practices.ts';
import {
  localizeAssessmentQuestions,
  localizeCompiledCourse,
  localizeGlossary,
  localizePractices,
  type AcademyLocaleBundle,
} from './localize.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCALES_DIR = path.join(__dirname, 'locales');
const CYRILLIC_RE = /[А-Яа-яЁё]/;
const CYRILLIC_CIS_LANGS = new Set<string>(['kk', 'uk', 'be', 'ky', 'tg']);
const ALL_NON_RU_LANGS = [
  'en', 'ja', 'zh', 'ko', 'es', 'fr', 'de', 'pt', 'it', 'ar', 'hi', 'id', 'tr', 'vi',
  'hy', 'kk', 'uk', 'be', 'uz', 'az', 'ky', 'tg', 'tk', 'ro', 'ka',
] as const;

function assertNoCyrillic(val: unknown, trail: string) {
  if (typeof val === 'string') {
    assert.ok(!CYRILLIC_RE.test(val), `Unexpected Cyrillic in ${trail}: "${val.slice(0, 60)}"`);
  } else if (Array.isArray(val)) {
    val.forEach((v, idx) => assertNoCyrillic(v, `${trail}[${idx}]`));
  } else if (val && typeof val === 'object') {
    for (const [k, v] of Object.entries(val)) {
      assertNoCyrillic(v, `${trail}.${k}`);
    }
  }
}

describe('Writing Academy 26-Language Localization', () => {
  const allModules = [...ALL_CORE_MODULES, ...Object.values(FORMAT_MODULES)];

  for (const lang of ALL_NON_RU_LANGS) {
    const isCyrillicLang = CYRILLIC_CIS_LANGS.has(lang);
    it(`has 100% translated Writing Academy bundle (incl. ${ACADEMY_PRACTICES.length} practices) for "${lang}"`, () => {
      const fp = path.join(LOCALES_DIR, `${lang}.json`);
      assert.ok(fs.existsSync(fp), `Missing locale file: ${fp}`);
      const bundle = JSON.parse(fs.readFileSync(fp, 'utf8')) as AcademyLocaleBundle;

      for (const r of AUTHOR_ROLES) {
        assert.ok(bundle.roles[r.id]?.title, `[${lang}] missing role ${r.id}`);
      }
      for (const f of WRITING_FORMATS) {
        assert.ok(bundle.formats[f.id]?.title, `[${lang}] missing format ${f.id}`);
      }
      for (const sc of COURSE_SCOPES) {
        assert.ok(bundle.scopes[sc.id]?.title, `[${lang}] missing scope ${sc.id}`);
      }
      for (const mod of allModules) {
        const tm = bundle.modules[mod.id];
        assert.ok(tm, `[${lang}] missing module ${mod.id}`);
        for (const lesson of mod.lessons) {
          const tl = tm.lessons[lesson.id];
          assert.ok(tl, `[${lang}] missing lesson ${mod.id}/${lesson.id}`);
          assert.equal(tl.sections.length, lesson.sections.length, `[${lang}] section count mismatch in ${lesson.id}`);
          assert.ok(tl.deepExplanation?.simpleAnalogy, `[${lang}] missing deepExplanation in ${lesson.id}`);
          assert.ok(
            (tl.deepExplanation?.stepByStep?.length ?? 0) >= 3,
            `[${lang}] deepExplanation.stepByStep too short in ${lesson.id}`,
          );
        }
      }

      for (const term of ACADEMY_GLOSSARY) {
        const tg = bundle.glossary?.[term.id];
        assert.ok(tg?.term && tg?.definition, `[${lang}] missing glossary term ${term.id}`);
      }

      for (const q of CURATED_ASSESSMENT_QUESTIONS) {
        const tq = bundle.assessments?.[q.id];
        assert.ok(tq?.question && tq?.options?.length === q.options.length, `[${lang}] missing assessment ${q.id}`);
      }

      for (const p of ACADEMY_PRACTICES) {
        const tp = bundle.practices?.[p.id];
        assert.ok(tp?.title && tp?.instruction && tp?.summaryRule, `[${lang}] missing practice ${p.id}`);
      }

      if (lang === 'tk') {
        assert.ok(!JSON.stringify(bundle).includes('Itingazuw'), '[tk] found quirk "Itingazuw" in academy bundle');
      }

      // Verify compile + localize produces fully translated course, glossary, assessments & practices
      const course = localizeCompiledCourse(
        compileCourse(createDefaultConfig('beginner', 'novel', 'full_massive')),
        bundle,
      );
      const locGlossary = localizeGlossary(ACADEMY_GLOSSARY, bundle);
      const locAssessments = localizeAssessmentQuestions(CURATED_ASSESSMENT_QUESTIONS, bundle);
      const locPractices = localizePractices(ACADEMY_PRACTICES, bundle);
      assert.equal(locPractices.length, ACADEMY_PRACTICES.length);

      if (!isCyrillicLang) {
        assertNoCyrillic(bundle, lang);
        assertNoCyrillic(course.role.title, `${lang}.course.role`);
        assertNoCyrillic(course.format.title, `${lang}.course.format`);
        assertNoCyrillic(course.modules[0].title, `${lang}.course.mod0`);
        assertNoCyrillic(course.modules[0].lessons[0].title, `${lang}.course.lesson0`);
        assertNoCyrillic(course.modules[0].lessons[0].deepExplanation, `${lang}.course.lesson0.deep`);
        assertNoCyrillic(locGlossary, `${lang}.glossary`);
        assertNoCyrillic(locAssessments, `${lang}.assessments`);
        assertNoCyrillic(locPractices, `${lang}.practices`);
      } else {
        // Distinctness check for Cyrillic CIS languages against Russian source
        assert.notEqual(course.role.title, AUTHOR_ROLES[0].title, `[${lang}] role untranslated`);
        assert.notEqual(locPractices[0].title, ACADEMY_PRACTICES[0].title, `[${lang}] practice[0] untranslated`);
      }
    });
  }
});
