import {
  rankSuggestions,
  runLocalProofreading,
  type ProofIssueCategory,
  type ProofreadingOptions,
} from './spellcheckPro.ts';

export interface GrammarIssue {
  offset: number;
  length: number;
  charOffset: number;
  charLength: number;
  word: string;
  ruleId: string;
  category: string;
  normalizedCategory: ProofIssueCategory;
  message: string;
  shortMessage: string;
  replacements: string[];
  sentence: string;
  confidence: number;
  autoFixSafe?: boolean;
}

interface LTMatch {
  message: string;
  shortMessage?: string;
  replacements?: Array<{ value: string }>;
  offset: number;
  length: number;
  sentence?: string;
  context?: { text: string; offset: number; length: number };
  rule: { id: string; category?: { id?: string; name?: string } };
  contextForSureMatch?: number;
}

let enginePromise: Promise<typeof import('@valueerror/ltjs-core')> | null = null;

async function loadEngine() {
  if (!enginePromise) {
    enginePromise = (async () => {
      await import('@valueerror/ltjs-lang-ru');
      const core = await import('@valueerror/ltjs-core');
      if (typeof window !== 'undefined') {
        const { LT_RESOURCE_DIRECTORIES, LT_RESOURCE_ENTRIES } = await import('./grammarResources');
        await core.preloadResources({
          entries: LT_RESOURCE_ENTRIES,
          directories: LT_RESOURCE_DIRECTORIES,
          concurrency: 8,
        });
      }
      return core;
    })();
  }
  return enginePromise;
}

/**
 * Слова, которые модуль грамматики ошибочно помечает как имена собственные или просит писать с заглавной.
 */
const FALSE_POSITIVE_NOUNS = new Set([
  'донаты', 'донатов', 'доната', 'донату', 'донатом', 'донатах', 'донати', 'донатить', 'доначу',
  'редактор', 'редактора', 'редактору', 'редактором', 'редакторе',
  'проект', 'проекта', 'проекту', 'проектом', 'проекте',
  'документ', 'документа', 'документу', 'документом', 'документе',
  'глава', 'главы', 'главу', 'главой', 'главе',
  'сцена', 'сцены', 'сцену', 'сценой', 'сцене',
  'персонаж', 'персонажа', 'персонажу', 'персонажем', 'персонаже',
  'сюжет', 'сюжета', 'сюжету', 'сюжетом', 'сюжете',
  'черновик', 'черновика', 'черновику', 'черновиком', 'черновике',
  'рукопись', 'рукописи', 'рукописью', 'рукописей',
  'набросок', 'наброска', 'наброску', 'наброском', 'наброске',
  'заметка', 'заметки', 'заметку', 'заметкой', 'заметке',
  'конспект', 'конспекта', 'конспекту', 'конспектом', 'конспекте',
  'план', 'плана', 'плану', 'планом', 'плане',
  'идея', 'идеи', 'идею', 'идеей', 'идее',
  'тема', 'темы', 'тему', 'темой', 'теме',
  'фрагмент', 'фрагмента', 'фрагменту', 'фрагментом', 'фрагменте',
  'отрывок', 'отрывка', 'отрывку', 'отрывком', 'отрывке',
  'цитата', 'цитаты', 'цитату', 'цитатой', 'цитате',
  'ссылка', 'ссылки', 'ссылку', 'ссылкой', 'ссылке',
  'метка', 'метки', 'метку', 'меткой', 'метке',
  'цель', 'цели', 'целью', 'целей',
  'слово', 'слова', 'слову', 'словом', 'слове',
  'термин', 'термина', 'термину', 'термином', 'термине',
  'определение', 'определения', 'определению', 'определением', 'определении',
  'пример', 'примера', 'примеру', 'примером', 'примере',
  'список', 'списка', 'списку', 'списком', 'списке',
  'файл', 'файла', 'файлу', 'файлом', 'файле',
  'архив', 'архива', 'архиву', 'архивом', 'архиве',
  'экспорт', 'экспорта', 'экспорту', 'экспортом', 'экспорте',
  'импорт', 'импорта', 'импорту', 'импортом', 'импорте',
  'шаблон', 'шаблона', 'шаблону', 'шаблоном', 'шаблоне',
  'макет', 'макета', 'макету', 'макетом', 'макете',
  'материал', 'материала', 'материалу', 'материалом', 'материале',
  'источник', 'источника', 'источнику', 'источником', 'источнике',
  'исследование', 'исследования', 'исследованию', 'исследованием', 'исследовании',
  'анализ', 'анализа', 'анализу', 'анализом', 'анализе',
  'отчёт', 'отчёта', 'отчёту', 'отчётом', 'отчёте',
  'статистика', 'статистики', 'статистику', 'статистикой', 'статистике',
  'график', 'графика', 'графику', 'графиком', 'графике',
  'диаграмма', 'диаграммы', 'диаграмму', 'диаграммой', 'диаграмме',
  'таблица', 'таблицы', 'таблицу', 'таблицей', 'таблице',
  'колонка', 'колонки', 'колонку', 'колонкой', 'колонке',
  'строка', 'строки', 'строку', 'строкой', 'строке',
  'ячейка', 'ячейки', 'ячейку', 'ячейкой', 'ячейке',
  'фильтр', 'фильтра', 'фильтру', 'фильтром', 'фильтре',
  'сортировка', 'сортировки', 'сортировку', 'сортировкой', 'сортировке',
  'поиск', 'поиска', 'поиску', 'поиском', 'поиске',
  'навигация', 'навигации', 'навигацию', 'навигацией',
  'панель', 'панели', 'панелью', 'панелей',
  'вкладка', 'вкладки', 'вкладку', 'вкладкой', 'вкладке',
  'меню', 'диалог', 'диалога', 'диалогу', 'диалогом', 'диалоге',
  'уведомление', 'уведомления', 'уведомлению', 'уведомлением', 'уведомлении',
  'сообщение', 'сообщения', 'сообщению', 'сообщением', 'сообщении',
  'ошибка', 'ошибки', 'ошибку', 'ошибкой', 'ошибке',
  'предупреждение', 'предупреждения', 'предупреждению', 'предупреждением', 'предупреждении',
  'настройка', 'настройки', 'настройку', 'настройкой', 'настройке',
  'параметр', 'параметра', 'параметру', 'параметром', 'параметре',
  'значение', 'значения', 'значению', 'значением', 'значении',
  'свойство', 'свойства', 'свойству', 'свойством', 'свойстве',
  'состояние', 'состояния', 'состоянию', 'состоянием', 'состоянии',
  'статус', 'статуса', 'статусу', 'статусом', 'статусе',
  'автор', 'автора', 'автору', 'автором', 'авторе',
  'название', 'названия', 'названию', 'названием', 'названии',
  'описание', 'описания', 'описанию', 'описанием', 'описании',
  'содержание', 'содержания', 'содержанию', 'содержанием', 'содержании',
  'формат', 'формата', 'формату', 'форматом', 'формате',
  'версия', 'версии', 'версию', 'версией',
  'язык', 'языка', 'языку', 'языком', 'языке',
  'перевод', 'перевода', 'переводу', 'переводом', 'переводе',
  'словарь', 'словаря', 'словарю', 'словарём', 'словаре',
  'текст', 'текста', 'тексту', 'текстом', 'тексте',
  'стиль', 'стиля', 'стилю', 'стилем', 'стиле',
  'жанр', 'жанра', 'жанру', 'жанром', 'жанре',
  'конфликт', 'конфликта', 'конфликту', 'конфликтом', 'конфликте',
  'развязка', 'развязки', 'развязку', 'развязкой', 'развязке',
  'завязка', 'завязки', 'завязку', 'завязкой', 'завязке',
  'кульминация', 'кульминации', 'кульминацию', 'кульминацией',
  'эпилог', 'эпилога', 'эпилогу', 'эпилогом', 'эпилоге',
  'пролог', 'пролога', 'прологу', 'прологом', 'прологе',
  'аннотация', 'аннотации', 'аннотацию', 'аннотацией',
  'рецензия', 'рецензии', 'рецензию', 'рецензией',
  'редактура', 'редактуры', 'редактуру', 'редактурой', 'редактуре',
  'корректура', 'корректуры', 'корректуру', 'корректурой', 'корректуре',
  'вычитка', 'вычитки', 'вычитку', 'вычиткой', 'вычитке',
  'типограф', 'типографа', 'типографу', 'типографом', 'типографе',
  'переплёт', 'переплёта', 'переплёту', 'переплётом', 'переплёте',
  'обложка', 'обложки', 'обложку', 'обложкой', 'обложке',
  'иллюстрация', 'иллюстрации', 'иллюстрацию', 'иллюстрацией',
  'дизайн', 'дизайна', 'дизайну', 'дизайном', 'дизайне',
  'вёрстка', 'вёрстки', 'вёрстку', 'вёрсткой', 'вёрстке',
  'прототип', 'прототипа', 'прототипу', 'прототипом', 'прототипе',
  'интерфейс', 'интерфейса', 'интерфейсу', 'интерфейсом', 'интерфейсе',
  'компонент', 'компонента', 'компоненту', 'компонентом', 'компоненте',
  'модуль', 'модуля', 'модулю', 'модулем', 'модуле',
  'плагин', 'плагина', 'плагину', 'плагином', 'плагине',
  'расширение', 'расширения', 'расширению', 'расширением', 'расширении',
  'библиотека', 'библиотеки', 'библиотеку', 'библиотекой', 'библиотеке',
  'фреймворк', 'фреймворка', 'фреймворку', 'фреймворком', 'фреймворке',
  'платформа', 'платформы', 'платформу', 'платформой', 'платформе',
  'сервер', 'сервера', 'серверу', 'сервером', 'сервере',
  'клиент', 'клиента', 'клиенту', 'клиентом', 'клиенте',
  'база', 'базы', 'базу', 'базой', 'базе',
  'данные', 'данных', 'данными',
  'запись', 'записи', 'записью',
  'поле', 'поля', 'полю', 'полем',
  'запрос', 'запроса', 'запросу', 'запросом', 'запросе',
  'ответ', 'ответа', 'ответу', 'ответом', 'ответе',
  'соединение', 'соединения', 'соединению', 'соединением', 'соединении',
  'протокол', 'протокола', 'протоколу', 'протоколом', 'протоколе',
  'порт', 'порта', 'порту', 'портом', 'порте',
  'адрес', 'адреса', 'адресу', 'адресом', 'адресе',
  'сайт', 'сайта', 'сайту', 'сайтом', 'сайте',
  'страница', 'страницы', 'страницу', 'страницей', 'странице',
  'домен', 'домена', 'домену', 'доменом', 'домене',
  'хостинг', 'хостинга', 'хостингу', 'хостингом', 'хостинге',
  'папка', 'папки', 'папку', 'папкой', 'папке',
  'директория', 'директории', 'директорию', 'директорией',
  'каталог', 'каталога', 'каталогу', 'каталогом', 'каталоге',
  'путь', 'пути', 'путём',
  'сжатие', 'сжатия', 'сжатию', 'сжатием', 'сжатии',
  'копия', 'копии', 'копию', 'копией',
  'резервный', 'резервного', 'резервному', 'резервным', 'резервном',
  'синхронизация', 'синхронизации', 'синхронизацию', 'синхронизацией',
  'обновление', 'обновления', 'обновлению', 'обновлением', 'обновлении',
  'установка', 'установки', 'установку', 'установкой', 'установке',
  'удаление', 'удаления', 'удалению', 'удалением', 'удалении',
  'перемещение', 'перемещения', 'перемещению', 'перемещением', 'перемещении',
  'копирование', 'копирования', 'копированию', 'копированием', 'копировании',
  'переименование', 'переименования', 'переименованию', 'переименованием', 'переименовании',
  'создание', 'создания', 'созданию', 'созданием', 'создании',
  'редактирование', 'редактирования', 'редактированию', 'редактированием', 'редактировании',
  'просмотр', 'просмотра', 'просмотру', 'просмотром', 'просмотре',
  'печать', 'печати', 'печатью',
  'сохранение', 'сохранения', 'сохранению', 'сохранением', 'сохранении',
  'загрузка', 'загрузки', 'загрузку', 'загрузкой', 'загрузке',
  'выгрузка', 'выгрузки', 'выгрузку', 'выгрузкой', 'выгрузке',
  'отмена', 'отмены', 'отмену', 'отменой', 'отмене',
  'подтверждение', 'подтверждения', 'подтверждению', 'подтверждением', 'подтверждении',
  'отказ', 'отказа', 'отказу', 'отказом', 'отказе',
  'продолжение', 'продолжения', 'продолжению', 'продолжением', 'продолжении',
  'завершение', 'завершения', 'завершению', 'завершением', 'завершении',
  'начало', 'начала', 'началу', 'началом', 'начале',
  'конец', 'конца', 'концу', 'концом', 'конце',
  'середина', 'середины', 'середину', 'серединой', 'середине',
]);

const PROPER_NOUN_RULES = new Set([
  'RU_LOWERCASE_LETTER',
  'PROPER_NOUN',
  'CAPITALIZE',
  'CASING',
]);

function buildUtf8OffsetTable(text: string): Int32Array {
  const table = new Int32Array(text.length + 1);
  let bytes = 0;
  for (let i = 0; i < text.length; ) {
    table[i] = bytes;
    const cp = text.codePointAt(i)!;
    const charLen = cp > 0xffff ? 2 : 1;
    bytes += cp <= 0x7f ? 1 : cp <= 0x7ff ? 2 : cp <= 0xffff ? 3 : 4;
    if (charLen === 2) table[i + 1] = bytes;
    i += charLen;
  }
  table[text.length] = bytes;
  return table;
}

function mapLtCategory(ruleId: string, catId?: string): ProofIssueCategory {
  const r = ruleId.toUpperCase();
  const c = (catId || '').toUpperCase();
  if (c.includes('TYPO') || r.includes('MORFOLOGIK') || r.includes('HUNSPELL') || r.includes('SPELLER') || r.includes('SPELL')) {
    return 'spelling';
  }
  if (c.includes('PUNCT') || r.includes('COMMA') || r.includes('PUNCT') || r.includes('DASH')) {
    return 'punctuation';
  }
  if (c.includes('TYPOGRAPHY') || c.includes('CASING') || r.includes('WHITESPACE') || r.includes('SPACE')) {
    return 'typography';
  }
  if (c.includes('STYLE') || c.includes('REDUNDANCY') || c.includes('COLLOQUIAL')) {
    return 'style';
  }
  return 'grammar';
}

export async function checkGrammar(
  text: string,
  language = 'ru-RU',
  options: ProofreadingOptions = {},
): Promise<GrammarIssue[]> {
  if (!text || !text.trim()) return [];
  // Hard safety guard: never run morphological spellcheck on base64 image payloads, artboard JSON,
  // or excessively large non-prose blobs that would stall the JS thread.
  if (
    text.length > 150_000 ||
    text.includes('data:image/') ||
    (text.charCodeAt(0) === 123 && text.includes('"layers"') && text.includes('"dataUrl"'))
  ) {
    return [];
  }
  const profile = options.profile ?? 'standard';
  const utf8Offsets = buildUtf8OffsetTable(text);

  const whitelist = new Set<string>();
  if (options.customDictionary) {
    for (const w of options.customDictionary) whitelist.add(w.toLowerCase());
  }
  if (options.projectTerms) {
    for (const w of options.projectTerms) whitelist.add(w.toLowerCase());
  }
  if (options.ignoredWords) {
    for (const w of options.ignoredWords) whitelist.add(w.toLowerCase());
  }

  // 1. Fast high-precision local orthography, layout, paronym & typography pass
  const localRaw = runLocalProofreading(text, options);
  const combined: GrammarIssue[] = localRaw.map((loc) => {
    const start = Math.max(0, Math.min(text.length, loc.charOffset));
    const end = Math.max(start, Math.min(text.length, loc.charOffset + loc.charLength));
    const byteStart = utf8Offsets[start];
    const byteEnd = utf8Offsets[end];
    return {
      offset: byteStart,
      length: byteEnd - byteStart,
      charOffset: start,
      charLength: end - start,
      word: loc.word,
      ruleId: loc.ruleId,
      category: loc.category.toUpperCase(),
      normalizedCategory: loc.category,
      message: loc.message,
      shortMessage: loc.shortMessage,
      replacements: loc.replacements.slice(0, 6),
      sentence: loc.sentence,
      confidence: loc.confidence,
      autoFixSafe: loc.autoFixSafe,
    };
  });

  // 2. Deep morphological & grammar pass
  let ltMatches: LTMatch[] = [];
  try {
    const { check } = await loadEngine();
    const result = await check(text, { language });
    ltMatches = (result.matches as LTMatch[]) || [];
  } catch {
    ltMatches = [];
  }

  const isFalsePositiveProperNoun = (m: LTMatch): boolean => {
    const snippet = text.slice(m.offset, m.offset + m.length).trim();
    const word = snippet.toLowerCase();
    if (!word) return true;
    if (whitelist.has(word)) return true;
    if (!FALSE_POSITIVE_NOUNS.has(word)) return false;
    if (PROPER_NOUN_RULES.has(m.rule.id) || m.rule.category?.id === 'CASING') {
      return true;
    }
    const repls = m.replacements || [];
    if (repls.length > 0 && repls.every((r) => r.value.toLowerCase() === word)) {
      return true;
    }
    return false;
  };

  for (const m of ltMatches) {
    if (isFalsePositiveProperNoun(m)) continue;
    const start = Math.max(0, Math.min(text.length, m.offset));
    const end = Math.max(start, Math.min(text.length, m.offset + m.length));
    const snippet = text.slice(start, end);
    const normCat = mapLtCategory(m.rule.id, m.rule.category?.id);

    // Profile filtering
    if (profile === 'orthography' && normCat !== 'spelling') continue;
    if (profile === 'literary' && normCat === 'style') continue;

    // Skip if already covered by a higher-precision local issue on the same span
    const overlapsLocal = combined.some(
      (ex) => !(end <= ex.charOffset || start >= ex.charOffset + ex.charLength),
    );
    if (overlapsLocal) continue;

    const rawRepls = (m.replacements || []).map((r) => r.value);
    const ranked = rankSuggestions(snippet, rawRepls, 6);
    const byteStart = utf8Offsets[start];
    const byteEnd = utf8Offsets[end];

    combined.push({
      offset: byteStart,
      length: byteEnd - byteStart,
      charOffset: start,
      charLength: end - start,
      word: snippet,
      ruleId: m.rule.id,
      category: m.rule.category?.id || 'grammar',
      normalizedCategory: normCat,
      message: m.message,
      shortMessage: m.shortMessage || m.message,
      replacements: ranked,
      sentence: m.sentence || m.context?.text || '',
      confidence: (m.contextForSureMatch ?? -1) >= 0 ? 1 : 0.85,
      autoFixSafe: normCat === 'spelling' && ranked.length === 1 && ((m.contextForSureMatch ?? -1) >= 0),
    });
  }

  combined.sort((a, b) => a.charOffset - b.charOffset);
  return combined;
}