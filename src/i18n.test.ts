import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGUAGES, registerUiLocale, t, trBackend, translate, formatNumber, localeOf, type UiLocaleBundle } from './i18n.ts';
import { trTemplate } from './templateContent.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORLD10_LANGS = ['es', 'fr', 'de', 'pt', 'it', 'ar', 'hi', 'id', 'tr', 'vi'] as const;
const CIS_NON_CYRILLIC_LANGS = ['hy', 'uz', 'az', 'tk', 'ro', 'ka'] as const;
const CIS_CYRILLIC_LANGS = ['kk', 'uk', 'be', 'ky', 'tg'] as const;
const EXTENDED_LANGS = [...WORLD10_LANGS, ...CIS_NON_CYRILLIC_LANGS, ...CIS_CYRILLIC_LANGS] as const;
const NON_CYRILLIC_EXTENDED_SET = new Set<string>([...WORLD10_LANGS, ...CIS_NON_CYRILLIC_LANGS]);

test('i18n exposes 26 world and CIS interface languages', () => {
  assert.deepEqual(LANGUAGES.map((l) => l.id), [
    'ru', 'en', 'es', 'fr', 'de', 'pt', 'it', 'ar', 'hi', 'id', 'tr', 'vi', 'ja', 'zh', 'ko',
    'hy', 'kk', 'uk', 'be', 'uz', 'az', 'ky', 'tg', 'tk', 'ro', 'ka',
  ]);
});

test('all 21 extended world & CIS languages load full UI, backend, and template bundles', () => {
  const uiDir = path.join(__dirname, 'locales', 'ui');
  const CYR = /[А-Яа-яЁё]/;
  for (const lang of EXTENDED_LANGS) {
    const fp = path.join(uiDir, `${lang}.json`);
    assert.ok(fs.existsSync(fp), `Missing UI locale bundle: ${fp}`);
    const bundle = JSON.parse(fs.readFileSync(fp, 'utf8')) as UiLocaleBundle;
    assert.ok(Object.keys(bundle.main).length >= 2400, `[${lang}] expected >=2400 UI keys`);
    assert.ok(Object.keys(bundle.backend).length >= 80, `[${lang}] expected >=80 backend keys`);
    if (NON_CYRILLIC_EXTENDED_SET.has(lang)) {
      for (const [k, v] of Object.entries(bundle.main)) {
        if (k.includes('«ё»')) {
          const withoutYo = v.replace(/[«"']?ё[»"']?/gi, '');
          assert.ok(!CYR.test(withoutYo), `[${lang}] Cyrillic leak in main["${k}"]: "${v}"`);
          continue;
        }
        assert.ok(!CYR.test(v), `[${lang}] Cyrillic leak in main["${k}"]: "${v}"`);
      }
      for (const [k, v] of Object.entries(bundle.backend)) {
        assert.ok(!CYR.test(v), `[${lang}] Cyrillic leak in backend["${k}"]: "${v}"`);
      }
    }
    if (lang === 'tk') {
      assert.ok(!JSON.stringify(bundle).includes('Itingazuw'), '[tk] found untranslated quirk "Itingazuw"');
    }
    registerUiLocale(lang, bundle);
    assert.notEqual(translate(lang, 'Новый проект'), 'Новый проект', `[${lang}] Новый проект untranslated`);
    assert.notEqual(translate(lang, 'Настройки'), 'Настройки', `[${lang}] Настройки untranslated`);
    assert.notEqual(translate(lang, 'Подвести итоги'), 'Подвести итоги', `[${lang}] Подвести итоги untranslated`);
    assert.notEqual(trBackend(lang, 'Двойной пробел'), 'Двойной пробел', `[${lang}] backend untranslated`);
    assert.notEqual(trTemplate(lang, 'template_novel_three_act', 'name', 'Роман'), 'Роман', `[${lang}] template untranslated`);
  }
});

test('translate preserves surrounding whitespace', () => {
  assert.equal(translate('en', '  Новый проект  '), '  New project  ');
  assert.equal(translate('ru', 'Новый проект'), 'Новый проект');
});

test('t interpolates named parameters', () => {
  assert.equal(t('en', 'Сохранено: {path}', { path: 'a.txt' }), 'Saved: a.txt');
  assert.equal(t('ja', 'Сохранено: {path}', { path: 'a.txt' }), '保存しました: a.txt');
  assert.equal(t('ru', 'Сохранено: {path}', { path: 'a.txt' }), 'Сохранено: a.txt');
  assert.equal(t('en', 'Ошибка: {error}', { error: 'boom' }), 'Error: boom');
});

test('dynamic strings are translated for every language', () => {
  const samples = ['Сохранено: {path}', 'Ошибка: {error}', '{count} скрыто', 'Кластер {n}'];
  for (const lang of ['en', 'ja', 'zh', 'ko'] as const) {
    for (const key of samples) {
      const out = t(lang, key, { path: 'x', error: 'y', count: 1, n: 2 });
      assert.ok(out.length > 0, `${lang} empty for ${key}`);
      assert.notEqual(out, key, `${lang} untranslated for ${key}`);
    }
  }
});

test('static strings are translated for every language', () => {
  const samples = ['Новый проект', 'Сохранить проект', 'Удалить', 'Настройки', 'Экспорт проекта'];
  for (const lang of ['en', 'ja', 'zh', 'ko'] as const) {
    for (const key of samples) {
      const out = translate(lang, key);
      assert.ok(out.length > 0, `${lang} empty for ${key}`);
      assert.notEqual(out, key, `${lang} untranslated for ${key}`);
    }
  }
});

test('backend messages are translated for every language', () => {
  const samples = ['Двойной пробел', 'Недостаточно текста для анализа', 'Шаблон не найден', 'Ошибка чтения файла: C:\\x'];
  for (const lang of ['en', 'ja', 'zh', 'ko'] as const) {
    for (const key of samples) {
      const out = trBackend(lang, key);
      assert.notEqual(out, key, `${lang} untranslated for ${key}`);
    }
  }
});

test('prompts are translated and interpolated for every language', () => {
  const key = 'Продолжи текст, сохраняя стиль и голос. Пиши только продолжение:\n\n{text}';
  for (const lang of ['en', 'ja', 'zh', 'ko'] as const) {
    const out = t(lang, key, { text: 'abc' });
    assert.ok(out.endsWith('abc'), `${lang} prompt missing text`);
    assert.notEqual(out, t('ru', key, { text: 'abc' }), `${lang} prompt not translated`);
  }
});

test('locale formatting follows the interface language', () => {
  assert.equal(localeOf('en'), 'en-US');
  assert.equal(localeOf('ja'), 'ja-JP');
  assert.equal(formatNumber('en', 12345), '12,345');
  assert.equal(formatNumber('ru', 12345).replace(/\s/g, ''), '12345');
});

test('built-in template cards are localized', () => {
  const id = 'template_novel_three_act';
  for (const lang of ['en', 'ja', 'zh', 'ko'] as const) {
    assert.notEqual(trTemplate(lang, id, 'name', 'fallback'), 'fallback');
    assert.notEqual(trTemplate(lang, id, 'description', 'fallback'), 'fallback');
  }
  assert.equal(trTemplate('ru', id, 'name', 'Роман'), 'Роман');
  assert.equal(trTemplate('en', 'user_template', 'name', 'My template'), 'My template');
});

test('english translations never contain leaked Korean Hangul characters', () => {
  const samples = ['Назад', 'Далее', 'Обучение', 'Корзина', 'Шаблоны', 'Пробковая доска', 'Двойной пробел'];
  for (const key of samples) {
    const ui = translate('en', key);
    const be = trBackend('en', key);
    assert.doesNotMatch(ui, /[\uAC00-\uD7AF]/, `Hangul leaked in en UI for ${key}: ${ui}`);
    assert.doesNotMatch(be, /[\uAC00-\uD7AF]/, `Hangul leaked in en backend for ${key}: ${be}`);
  }
});

test('all new writer and graph mechanics strings have native 5-language translations', () => {
  const newKeys = [
    'Быстрый блокнот',
    'Предпросмотр Markdown',
    'Читать вслух',
    'Закрепить узел',
    'Открепить все ({n})',
    'Связи и упоминания',
    'Несвязанные упоминания ({n})',
    'Ритм, диалоги и повторы',
    'Написано за сессию',
    'Очистить корзину',
  ];
  for (const key of newKeys) {
    const enOut = t('en', key, { n: 3 });
    const jaOut = t('ja', key, { n: 3 });
    const zhOut = t('zh', key, { n: 3 });
    const koOut = t('ko', key, { n: 3 });
    assert.notEqual(enOut, key.replace('{n}', '3'), `Missing en translation for ${key}`);
    assert.doesNotMatch(enOut, /[\u0400-\u04FF\uAC00-\uD7AF]/, `Non-ASCII leak in en for ${key}`);
    assert.match(jaOut, /[\u3040-\u30FF\u4E00-\u9FFF]/, `Expected Japanese script for ${key}: ${jaOut}`);
    assert.match(zhOut, /[\u4E00-\u9FFF]/, `Expected Chinese Hanzi for ${key}: ${zhOut}`);
    assert.match(koOut, /[\uAC00-\uD7AF]/, `Expected Korean Hangul for ${key}: ${koOut}`);
  }
});

test('comprehensive 24-step tutorial strings have native 5-language translations', () => {
  const keys = [
    'Основы',
    'Метаданные',
    'Планирование',
    'Мир и связи',
    'Анализ и выпуск',
    'Устройство Ketharune',
    'Инструменты редактора',
    'Связи и несвязанные упоминания',
    'Оглавление',
    'Устройство и функции',
    'Горячие клавиши',
    'На практике',
  ];
  for (const key of keys) {
    const enOut = translate('en', key);
    const jaOut = translate('ja', key);
    const zhOut = translate('zh', key);
    const koOut = translate('ko', key);
    assert.notEqual(enOut, key, `Missing en translation for ${key}`);
    assert.doesNotMatch(enOut, /[\u0400-\u04FF\uAC00-\uD7AF]/, `Non-ASCII leak in en for ${key}`);
    assert.match(jaOut, /[\u3040-\u30FF\u4E00-\u9FFF]/, `Expected Japanese script for ${key}: ${jaOut}`);
    assert.match(zhOut, /[\u4E00-\u9FFF]/, `Expected Chinese Hanzi for ${key}: ${zhOut}`);
    assert.match(koOut, /[\uAC00-\uD7AF]/, `Expected Korean Hangul for ${key}: ${koOut}`);
  }
});

test('SQL database studio strings have native 5-language translations', () => {
  const keys = [
    'SQL База данных',
    'Документы проекта',
    'Новая БД',
    'Создать таблицу',
    'Выполнить SQL',
    'Синхронизировать проект',
    'Экспорт SQL',
    'Добавить запись',
    'Столбцы таблицы',
    'База данных и SQL',
  ];
  for (const key of keys) {
    const enOut = translate('en', key);
    const jaOut = translate('ja', key);
    const zhOut = translate('zh', key);
    const koOut = translate('ko', key);
    assert.notEqual(enOut, key, `Missing en translation for ${key}`);
    assert.doesNotMatch(enOut, /[\u0400-\u04FF\uAC00-\uD7AF]/, `Non-ASCII leak in en for ${key}`);
    assert.match(jaOut, /[\u3040-\u30FF\u4E00-\u9FFF]/, `Expected Japanese script for ${key}: ${jaOut}`);
    assert.match(zhOut, /[\u4E00-\u9FFF]/, `Expected Chinese Hanzi for ${key}: ${zhOut}`);
    assert.match(koOut, /[\uAC00-\uD7AF]/, `Expected Korean Hangul for ${key}: ${koOut}`);
  }
});

test('3D graph mode and planet builder strings have native 5-language translations', () => {
  const keys = [
    '3D-режим и Планета',
    '3D-раскладка',
    '3D-планета',
    'Форма планеты',
    'Планета с кольцами',
    'Двойная планета',
    'Спутники',
    'Количество спутников',
    'Кольца',
    'Атмосфера',
    'Автовращение 3D-графа',
    'Сбросить ручные 3D-позиции',
  ];
  for (const key of keys) {
    const enOut = translate('en', key);
    const jaOut = translate('ja', key);
    const zhOut = translate('zh', key);
    const koOut = translate('ko', key);
    assert.notEqual(enOut, key, `Missing en translation for ${key}`);
    assert.doesNotMatch(enOut, /[\u0400-\u04FF\uAC00-\uD7AF]/, `Non-ASCII leak in en for ${key}`);
    assert.match(jaOut, /[\u3040-\u30FF\u4E00-\u9FFF]/, `Expected Japanese script for ${key}: ${jaOut}`);
    assert.match(zhOut, /[\u4E00-\u9FFF]/, `Expected Chinese Hanzi for ${key}: ${zhOut}`);
    assert.match(koOut, /[\uAC00-\uD7AF]/, `Expected Korean Hangul for ${key}: ${koOut}`);
  }
});

test('Writing Academy UI chrome strings have native 5-language translations', () => {
  const keys = [
    'Академия',
    'Академия письма',
    'Вернуться к курсу',
    '1. Кто вы',
    '2. Что вы пишете',
    '3. Объём и сборка курса',
    'Открыть курс обучения',
    'Содержание курса',
    'Следующий урок',
    'Настроить курс',
    'Поиск по урокам курса...',
    'Осталось',
    'Избранное',
    'Сменить роль / формат',
    'Сбросить прогресс',
  ];
  for (const key of keys) {
    const enOut = translate('en', key);
    const jaOut = translate('ja', key);
    const zhOut = translate('zh', key);
    const koOut = translate('ko', key);
    assert.notEqual(enOut, key, `Missing en translation for ${key}`);
    assert.doesNotMatch(enOut, /[\u0400-\u04FF\uAC00-\uD7AF]/, `Non-ASCII leak in en for ${key}`);
    assert.match(jaOut, /[\u3040-\u30FF\u4E00-\u9FFF]/, `Expected Japanese script for ${key}: ${jaOut}`);
    assert.match(zhOut, /[\u4E00-\u9FFF]/, `Expected Chinese Hanzi for ${key}: ${zhOut}`);
    assert.match(koOut, /[\uAC00-\uD7AF]/, `Expected Korean Hangul for ${key}: ${koOut}`);
  }
});

test('extended studio strings have native 5-language translations', () => {
  const keys = [
    'Атмосферные звуки',
    'Звук печатной машинки',
    'Разделить экран (второй документ)',
    'Подсветка стиля',
    'Сквозной режим папки (Scrivenings)',
    'Добавить комментарий',
    'Канбан',
    'По главам',
    'Дорожки',
    'Библия мира',
    'Радиальная звезда',
    'В рукопись',
    'Активность за 14 дней',
    'Гистограмма длины предложений',
    'Роль ИИ-соавтора',
    'Предпросмотр замены перед применением',
    'ER-схема',
    'Импорт CSV',
    'Быстрые пресеты публикации',
    'Цели рукописи',
    'Прогноз завершения',
    'Сертификат курса',
    'Горячие клавиши (Ctrl+/)',
    'На главную',
    'В редактор',
    'В чём идея',
    'Всё на странице',
    'По шагам',
    'Выйти из гайда',
  ];
  for (const key of keys) {
    const enOut = translate('en', key);
    const jaOut = translate('ja', key);
    const zhOut = translate('zh', key);
    const koOut = translate('ko', key);
    assert.notEqual(enOut, key, `Missing en translation for ${key}`);
    assert.doesNotMatch(enOut, /[\u0400-\u04FF\uAC00-\uD7AF]/, `Non-ASCII leak in en for ${key}`);
    assert.match(jaOut, /[\u3040-\u30FF\u4E00-\u9FFF]/, `Expected Japanese script for ${key}: ${jaOut}`);
    assert.match(zhOut, /[\u4E00-\u9FFF]/, `Expected Chinese Hanzi for ${key}: ${zhOut}`);
    assert.match(koOut, /[\uAC00-\uD7AF]/, `Expected Korean Hangul for ${key}: ${koOut}`);
  }
});
