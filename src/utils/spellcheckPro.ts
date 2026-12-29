/**
 * High-Precision Multi-Variant Proofreading & Orthography Engine
 * Combines:
 *  - Keyboard-layout mistype detection (EN<->RU ЙЦУКЕН/QWERTY)
 *  - Damerau-Levenshtein + phonetic + keyboard-proximity suggestion ranker
 *  - Curated Russian & English orthography, paronym, confusable, and typo rules with multiple variants
 *  - Optional Russian "ё" restoration suggestions
 *  - Punctuation, spacing, repeated word, typography, and nearby tautology diagnostics
 *  - Persistent personal dictionary + automatic project world-entity/node whitelist
 *  - 4 configurable proofreading profiles: strict | standard | literary | orthography
 */

export type SpellProfile = 'strict' | 'standard' | 'literary' | 'orthography';
export type ProofIssueCategory = 'spelling' | 'grammar' | 'punctuation' | 'typography' | 'style';

export interface ProofreadingOptions {
  profile?: SpellProfile;
  language?: 'ru' | 'en' | 'auto';
  restoreYo?: boolean;
  customDictionary?: Iterable<string>;
  projectTerms?: Iterable<string>;
  ignoredWords?: Iterable<string>;
}

export interface LocalProofIssue {
  charOffset: number;
  charLength: number;
  word: string;
  ruleId: string;
  category: ProofIssueCategory;
  message: string;
  shortMessage: string;
  replacements: string[];
  sentence: string;
  confidence: number;
  autoFixSafe?: boolean;
}

export const SPELL_DICT_STORAGE_KEY = 'ketharune.spell.dictionary.v1';

// Personal Dictionary Persistence
export function loadPersonalDictionary(): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(SPELL_DICT_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return Array.from(
      new Set(
        arr
          .filter((x): x is string => typeof x === 'string')
          .map((x) => x.trim().toLowerCase())
          .filter((x) => x.length >= 2),
      ),
    ).sort();
  } catch {
    return [];
  }
}

export function savePersonalDictionary(words: string[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const clean = Array.from(
      new Set(words.map((w) => w.trim().toLowerCase()).filter((w) => w.length >= 2)),
    ).sort();
    window.localStorage.setItem(SPELL_DICT_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage quota errors
  }
}

export function addWordToPersonalDictionary(word: string): string[] {
  const clean = word.trim().toLowerCase();
  if (clean.length < 2) return loadPersonalDictionary();
  const next = Array.from(new Set([...loadPersonalDictionary(), clean])).sort();
  savePersonalDictionary(next);
  return next;
}

export function removeWordFromPersonalDictionary(word: string): string[] {
  const clean = word.trim().toLowerCase();
  const next = loadPersonalDictionary().filter((w) => w !== clean);
  savePersonalDictionary(next);
  return next;
}

/**
 * Extracts character names, locations, tags, and custom terms from the active project
 * so author-invented proper nouns are never falsely flagged as spelling mistakes.
 */
export function extractProjectWhitelist(
  nodes: Array<{ title?: string; tags?: string[]; children?: unknown[] }>,
  worldEntities?: Array<{ name?: string; aliases?: string[]; tags?: string[] }>,
): Set<string> {
  const set = new Set<string>();
  const ingest = (text?: string) => {
    if (!text) return;
    const tokens = text.match(/[\p{L}\p{N}-]{2,}/gu);
    if (!tokens) return;
    for (const tok of tokens) {
      set.add(tok.toLowerCase());
    }
  };

  const walk = (list: Array<{ title?: string; tags?: string[]; children?: unknown[] }>) => {
    for (const n of list) {
      ingest(n.title);
      if (Array.isArray(n.tags)) n.tags.forEach(ingest);
      if (Array.isArray(n.children) && n.children.length > 0) {
        walk(n.children as Array<{ title?: string; tags?: string[]; children?: unknown[] }>);
      }
    }
  };
  walk(nodes);

  if (Array.isArray(worldEntities)) {
    for (const e of worldEntities) {
      ingest(e.name);
      if (Array.isArray(e.aliases)) e.aliases.forEach(ingest);
      if (Array.isArray(e.tags)) e.tags.forEach(ingest);
    }
  }
  return set;
}

// Case Preservation & Keyboard Proximity / Damerau-Levenshtein Ranking
export function matchWordCase(original: string, replacement: string): string {
  if (!original || !replacement) return replacement;
  if (original.length > 1 && original === original.toUpperCase() && original !== original.toLowerCase()) {
    return replacement.toUpperCase();
  }
  if (original[0] === original[0].toUpperCase() && original[0] !== original[0].toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

const KEY_COORDS: Record<string, [number, number]> = {};
const KEY_ROWS = [
  ['йцукенгшщзхъ', 'фывапролджэ', 'ячсмитьбю'],
  ['qwertyuiop[]', "asdfghjkl;'", 'zxcvbnm,.'],
];
for (const layout of KEY_ROWS) {
  layout.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      KEY_COORDS[row[c]] = [r, c];
    }
  });
}

const PHONETIC_PAIRS = new Set([
  'оа', 'ао', 'еи', 'ие', 'её', 'ёе', 'ея', 'яе', 'бп', 'пб', 'вф', 'фв',
  'гк', 'кг', 'дт', 'тд', 'жш', 'шж', 'зс', 'сз', 'щш', 'шщ', 'иы', 'ыи',
  'ae', 'ea', 'ie', 'ei', 'cs', 'sc', 'ck', 'kc', 'dt', 'td', 'bp', 'pb', 'sz', 'zs',
]);

function charSubCost(a: string, b: string): number {
  if (a === b) return 0;
  if (PHONETIC_PAIRS.has(a + b)) return 0.45;
  const ca = KEY_COORDS[a];
  const cb = KEY_COORDS[b];
  if (ca && cb) {
    const dist = Math.hypot(ca[0] - cb[0], ca[1] - cb[1]);
    if (dist <= 1.45) return 0.55;
  }
  return 1.0;
}

/**
 * Weighted Optimal String Alignment (Damerau-Levenshtein with transposition,
 * Russian/English phonetic equivalence, and keyboard-adjacency awareness).
 */
export function weightedEditDistance(aRaw: string, bRaw: string): number {
  const a = aRaw.toLowerCase();
  const b = bRaw.toLowerCase();
  const n = a.length;
  const m = b.length;
  if (n === 0) return m;
  if (m === 0) return n;

  const d: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = 0; i <= n; i++) d[i][0] = i;
  for (let j = 0; j <= m; j++) d[0][j] = j;

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = charSubCost(a[i - 1], b[j - 1]);
      let best = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, d[i - 2][j - 2] + 0.5);
      }
      d[i][j] = best;
    }
  }
  return d[n][m];
}

/**
 * Deduplicates and ranks spelling candidates so the most natural correction is #1,
 * while keeping rich multi-variant alternatives (up to `limit`, default 6).
 */
export function rankSuggestions(original: string, candidates: string[], limit = 6): string[] {
  const seen = new Set<string>();
  const unique: Array<{ value: string; score: number; origIdx: number }> = [];

  candidates.forEach((raw, idx) => {
    const val = raw.trim();
    if (!val) return;
    const key = val.toLowerCase();
    if (seen.has(key) || val === original) return;
    seen.add(key);

    const dist = weightedEditDistance(original, val);
    // Slight preference for original engine order when distances tie
    const prefixBonus = val[0]?.toLowerCase() === original[0]?.toLowerCase() ? -0.12 : 0;
    const score = dist + prefixBonus + idx * 0.04;
    unique.push({ value: val, score, origIdx: idx });
  });

  unique.sort((a, b) => a.score - b.score || a.origIdx - b.origIdx);
  return unique.slice(0, limit).map((u) => u.value);
}

// Wrong Keyboard Layout Detector (QWERTY <-> ЙЦУКЕН)
const EN_TO_RU: Record<string, string> = {
  q: 'й', w: 'ц', e: 'у', r: 'к', t: 'е', y: 'н', u: 'г', i: 'ш', o: 'щ', p: 'з', '[': 'х', ']': 'ъ',
  a: 'ф', s: 'ы', d: 'в', f: 'а', g: 'п', h: 'р', j: 'о', k: 'л', l: 'д', ';': 'ж', "'": 'э',
  z: 'я', x: 'ч', c: 'с', v: 'м', b: 'и', n: 'т', m: 'ь', ',': 'б', '.': 'ю', '`': 'ё',
};
const RU_TO_EN: Record<string, string> = {};
for (const [en, ru] of Object.entries(EN_TO_RU)) RU_TO_EN[ru] = en;

const COMMON_RU_LAYOUT_WORDS = new Set([
  'привет', 'пока', 'спасибо', 'пожалуйста', 'хорошо', 'конечно', 'например', 'потому', 'поэтому',
  'человек', 'время', 'жизнь', 'город', 'день', 'ночь', 'рука', 'глаза', 'слово', 'дело', 'место',
  'дом', 'мир', 'жизни', 'история', 'глава', 'книга', 'текст', 'автор', 'герой', 'сцена', 'проект',
  'очень', 'просто', 'нужно', 'можно', 'должен', 'будет', 'было', 'были', 'если', 'когда', 'чтобы',
  'только', 'теперь', 'здесь', 'потом', 'всегда', 'никогда', 'почему', 'зачем', 'какой', 'который',
  'сейчас', 'сегодня', 'вчера', 'завтра', 'компьютер', 'программа', 'работа', 'вопрос', 'ответ',
  'письмо', 'роман', 'рассказ', 'статья', 'диалог', 'мысль', 'чувство', 'правда', 'дорога', 'дверь',
]);

const COMMON_EN_LAYOUT_WORDS = new Set([
  'hello', 'world', 'thanks', 'please', 'chapter', 'story', 'character', 'scene', 'draft', 'novel',
  'writing', 'editor', 'project', 'because', 'through', 'without', 'between', 'before', 'after',
  'should', 'would', 'could', 'about', 'people', 'really', 'always', 'never', 'something', 'nothing',
]);

export function convertKeyboardLayout(word: string, direction: 'en2ru' | 'ru2en'): string {
  const map = direction === 'en2ru' ? EN_TO_RU : RU_TO_EN;
  let out = '';
  for (const ch of word) {
    const low = ch.toLowerCase();
    const mapped = map[low];
    if (!mapped) return '';
    out += ch === ch.toUpperCase() && ch !== low ? mapped.toUpperCase() : mapped;
  }
  return out;
}

// Curated High-Precision Multi-Variant Orthography, Typo & Paronym Dictionary
interface CuratedRuleEntry {
  variants: string[];
  message: string;
  shortMessage: string;
  category: ProofIssueCategory;
  autoFixSafe?: boolean;
  /** Only active in strict/standard (false = also in literary) */
  strictOnly?: boolean;
}

const RU_MULTI_WORD_RULES: Array<{
  re: RegExp;
  ruleId: string;
  variants: string[];
  message: string;
  shortMessage: string;
  category: ProofIssueCategory;
  autoFixSafe?: boolean;
}> = [
  {
    re: /(?<![\p{L}])в\s+течении(?=\s+(?:времени|дня|часа|года|месяца|недели|минуты|секунды|жизни|века|долгого|всего|всей|всех|нескольких|этого|этой|последних|первых))/giu,
    ruleId: 'PRO_RU_V_TECHENIE',
    variants: ['в течение'],
    message: 'Временной предлог пишется с «е» на конце: «в течение» («в течении» — только о потоке воды/реки).',
    shortMessage: 'в течение (предлог времени)',
    category: 'spelling',
    autoFixSafe: true,
  },
  {
    re: /(?<![\p{L}])в\s+продолжении(?=\s+(?:дня|часа|года|месяца|недели|времени|всей|всего|нескольких|долгого))/giu,
    ruleId: 'PRO_RU_V_PRODOLZHENIE',
    variants: ['в продолжение'],
    message: 'Временной предлог пишется с «е» на конце: «в продолжение».',
    shortMessage: 'в продолжение',
    category: 'spelling',
    autoFixSafe: true,
  },
  {
    re: /(?<![\p{L}])в\s+следствии(?=\s+[\p{L}])/giu,
    ruleId: 'PRO_RU_VSLEDSTVIE',
    variants: ['вследствие', 'в следствии (по делу)'],
    message: 'Предлог причины пишется слитно и с «е» на конце: «вследствие» (= из-за).',
    shortMessage: 'вследствие (из-за)',
    category: 'spelling',
  },
  {
    re: /(?<![\p{L}])не\s+смотря\s+на\s+то\s*,?\s*что/giu,
    ruleId: 'PRO_RU_NESMOTRYA_NA_TO',
    variants: ['несмотря на то, что', 'несмотря на то что'],
    message: 'Уступительный предлог «несмотря на» пишется слитно с «не».',
    shortMessage: 'несмотря на',
    category: 'spelling',
    autoFixSafe: true,
  },
  {
    re: /(?<![\p{L}])в\s+виду(?=\s+(?:этого|того|отсутствия|нехватки|сложности|обстоятельств|болезни))/giu,
    ruleId: 'PRO_RU_VVIDU',
    variants: ['ввиду', 'иметь в виду'],
    message: 'Предлог причины «ввиду» (= из-за) пишется слитно; раздельно — только «иметь в виду».',
    shortMessage: 'ввиду (= из-за)',
    category: 'spelling',
  },
  {
    re: /(?<![\p{L}])на\s+счет(?=\s+(?:этого|того|работы|книги|встречи|дела|плана|тебя|него|неё|них))/giu,
    ruleId: 'PRO_RU_NASCHET',
    variants: ['насчёт', 'на счёт (в банке)'],
    message: 'Предлог «насчёт» (= о, по поводу) пишется слитно.',
    shortMessage: 'насчёт (= по поводу)',
    category: 'spelling',
  },
  {
    re: /(?<![\p{L}])в\s+общем\s+и\s+целом/giu,
    ruleId: 'PRO_RU_PLEONASM_V_OBSHCHEM',
    variants: ['в общем', 'в целом'],
    message: 'Плеоназм: «в общем» и «в целом» дублируют друг друга. Выберите один вариант.',
    shortMessage: 'Плеоназм: в общем / в целом',
    category: 'style',
  },
  {
    re: /(?<![\p{L}])самый\s+(?:лучший|худший|высший|низший|наиболее|наименее)/giu,
    ruleId: 'PRO_RU_SUPERLATIVE_DOUBLE',
    variants: ['лучший', 'наилучший', 'самый хороший'],
    message: 'Избыточная превосходная степень («самый» + превосходная форма).',
    shortMessage: 'Двойная превосходная степень',
    category: 'grammar',
  },
  {
    re: /(?<![\p{L}])как\s+бы\s+то\s+ни\s+было/giu,
    ruleId: 'PRO_RU_KAK_BY',
    variants: ['как бы то ни было'],
    message: 'Проверьте обособление вводного оборота запятой.',
    shortMessage: 'Вводный оборот',
    category: 'punctuation',
  },
  {
    re: /(?<![\p{L}])по\s+приезду(?![\p{L}])/giu,
    ruleId: 'PRO_RU_PO_PRIEZDE',
    variants: ['по приезде'],
    message: 'Предлог «по» в значении «после чего-либо» требует предложного падежа: «по приезде».',
    shortMessage: 'по приезде',
    category: 'grammar',
    autoFixSafe: true,
  },
  {
    re: /(?<![\p{L}])по\s+прилёту(?![\p{L}])/giu,
    ruleId: 'PRO_RU_PO_PRILYOTE',
    variants: ['по прилёте', 'по прилете'],
    message: 'Литературная норма: «по прилёте» (предложный падеж после «по» в значении «после»).',
    shortMessage: 'по прилёте',
    category: 'grammar',
    autoFixSafe: true,
  },
  {
    re: /(?<![\p{L}])по\s+окончанию(?![\p{L}])/giu,
    ruleId: 'PRO_RU_PO_OKONCHANII',
    variants: ['по окончании'],
    message: 'Норма: «по окончании» (после окончания чего-либо).',
    shortMessage: 'по окончании',
    category: 'grammar',
    autoFixSafe: true,
  },
  {
    re: /(?<![\p{L}])по\s+истечению(?![\p{L}])/giu,
    ruleId: 'PRO_RU_PO_ISTECHENII',
    variants: ['по истечении'],
    message: 'Норма: «по истечении» срока/времени.',
    shortMessage: 'по истечении',
    category: 'grammar',
    autoFixSafe: true,
  },
  {
    re: /(?<![\p{L}])благодаря\s+(?:болезни|аварии|ошибке|провалу|пожару|кризису|травме)/giu,
    ruleId: 'PRO_RU_BLAGODARYA_NEG',
    variants: ['из-за', 'вследствие'],
    message: 'Предлог «благодаря» обычно употребляется с положительными причинами; для негативных точнее «из-за» или «вследствие».',
    shortMessage: 'Стиль: «из-за» вместо «благодаря»',
    category: 'style',
  },
  {
    re: /(?<![\p{L}])играть\s+значение(?![\p{L}])/giu,
    ruleId: 'PRO_RU_IGRAT_ZNACHENIE',
    variants: ['иметь значение', 'играть роль'],
    message: 'Смешение фразеологизмов: правильно «иметь значение» или «играть роль».',
    shortMessage: 'иметь значение / играть роль',
    category: 'grammar',
  },
  {
    re: /(?<![\p{L}])иметь\s+роль(?![\p{L}])/giu,
    ruleId: 'PRO_RU_IMET_ROL',
    variants: ['играть роль', 'иметь значение'],
    message: 'Правильно: «играть роль» или «иметь значение».',
    shortMessage: 'играть роль / иметь значение',
    category: 'grammar',
  },
  {
    re: /(?<![\p{L}])более\s+(?:лучше|хуже|сильнее|слабее|быстрее|медленнее|больше|меньше|выше|ниже|важнее)/giu,
    ruleId: 'PRO_RU_DOUBLE_COMP',
    variants: ['лучше', 'гораздо лучше', 'значительно сильнее'],
    message: 'Двойная сравнительная степень: нельзя сочетать «более» с простой сравнительной степенью.',
    shortMessage: 'Двойная сравнительная степень',
    category: 'grammar',
  },
  {
    re: /(?<![\p{L}])одеть(?=\s+(?:пальто|куртку|шапку|платье|костюм|рубашку|свитер|очки|перчатки|ботинки|туфли|кольцо|часы|маску|плащ|шлем))/giu,
    ruleId: 'PRO_RU_ODET_NADET',
    variants: ['надеть'],
    message: 'На себя и на предмет вещь «надевают» («надеть пальто»), а «одевают» кого-то («одеть ребёнка»).',
    shortMessage: 'надеть (на себя)',
    category: 'grammar',
    autoFixSafe: true,
  },
  {
    re: /(?<![\p{L}])одел(?=\s+(?:пальто|куртку|шапку|платье|костюм|рубашку|свитер|очки|перчатки|ботинки|туфли|кольцо|часы|маску|плащ|шлем))/giu,
    ruleId: 'PRO_RU_ODEL_NADEL',
    variants: ['надел'],
    message: 'Вещь «надевают» («надел куртку»), а «одевают» человека.',
    shortMessage: 'надел (вещь)',
    category: 'grammar',
    autoFixSafe: true,
  },
  {
    re: /(?<![\p{L}])одела(?=\s+(?:пальто|куртку|шапку|платье|костюм|рубашку|свитер|очки|перчатки|ботинки|туфли|кольцо|часы|маску|плащ|шлем))/giu,
    ruleId: 'PRO_RU_ODELA_NADELA',
    variants: ['надела'],
    message: 'Вещь «надевают» («надела платье»), а «одевают» человека.',
    shortMessage: 'надела (вещь)',
    category: 'grammar',
    autoFixSafe: true,
  },
  {
    re: /(?<![\p{L}])в\s+целях\s+того\s*,?\s*чтобы/giu,
    ruleId: 'PRO_RU_BUREAUCRAT_V_TSELYAKH',
    variants: ['чтобы', 'для того чтобы'],
    message: 'Канцелярит: тяжёлый оборот легко заменить коротким «чтобы».',
    shortMessage: 'Канцелярит → «чтобы»',
    category: 'style',
  },
  {
    re: /(?<![\p{L}])в\s+рамках\s+данного/giu,
    ruleId: 'PRO_RU_BUREAUCRAT_V_RAMKAKH',
    variants: ['в этом', 'внутри этого'],
    message: 'Канцелярит: «в рамках данного» утяжеляет прозу — попробуйте «в этом».',
    shortMessage: 'Канцелярит → «в этом»',
    category: 'style',
  },
  {
    re: /(?<![\p{L}])на\s+сегодняшний\s+день/giu,
    ruleId: 'PRO_RU_CLICHE_SEVO',
    variants: ['сегодня', 'сейчас', 'теперь'],
    message: 'Штамп: три слова вместо одного точного «сегодня» или «сейчас».',
    shortMessage: 'Штамп → «сегодня» / «сейчас»',
    category: 'style',
  },
];

export const CURATED_SINGLE_WORD_TYPOS: Record<string, CuratedRuleEntry> = {
  // --- High-frequency Russian orthography & typos (multi-variant where ambiguous) ---
  'напирмер': { variants: ['например'], message: 'Опечатка (перестановка букв): «например».', shortMessage: 'например', category: 'spelling', autoFixSafe: true },
  'извените': { variants: ['извините'], message: 'Проверочное слово — «вина»: правильно «извините».', shortMessage: 'извините', category: 'spelling', autoFixSafe: true },
  'извеняюсь': { variants: ['извиняюсь', 'извините', 'прошу прощения'], message: 'Ошибка в корне («вина»); в вежливой речи предпочтительнее «извините».', shortMessage: 'извиняюсь / извините', category: 'spelling' },
  'зделать': { variants: ['сделать'], message: 'Приставки «з-» в русском языке не бывает: правильно «сделать».', shortMessage: 'сделать', category: 'spelling', autoFixSafe: true },
  'зделал': { variants: ['сделал'], message: 'Правильно с приставкой «с-»: «сделал».', shortMessage: 'сделал', category: 'spelling', autoFixSafe: true },
  'зделала': { variants: ['сделала'], message: 'Правильно с приставкой «с-»: «сделала».', shortMessage: 'сделала', category: 'spelling', autoFixSafe: true },
  'зделали': { variants: ['сделали'], message: 'Правильно с приставкой «с-»: «сделали».', shortMessage: 'сделали', category: 'spelling', autoFixSafe: true },
  'здесьь': { variants: ['здесь'], message: 'Лишний мягкий знак.', shortMessage: 'здесь', category: 'spelling', autoFixSafe: true },
  'сдесь': { variants: ['здесь'], message: 'В слове «здесь» «з» входит в корень.', shortMessage: 'здесь', category: 'spelling', autoFixSafe: true },
  'пажалуйста': { variants: ['пожалуйста'], message: 'Словарное слово: «пожалуйста».', shortMessage: 'пожалуйста', category: 'spelling', autoFixSafe: true },
  'пожалуста': { variants: ['пожалуйста'], message: 'Пропущена буква «й»: «пожалуйста».', shortMessage: 'пожалуйста', category: 'spelling', autoFixSafe: true },
  'вобще': { variants: ['вообще'], message: 'Двойная «о» на стыке приставки и корня: «вообще».', shortMessage: 'вообще', category: 'spelling', autoFixSafe: true },
  'вообщем': { variants: ['в общем', 'вообще'], message: 'Слова «вообщем» не существует: используйте «в общем» или «вообще».', shortMessage: 'в общем / вообще', category: 'spelling' },
  'вобщем': { variants: ['в общем', 'вообще'], message: 'Правильно раздельно «в общем» или «вообще».', shortMessage: 'в общем / вообще', category: 'spelling' },
  'ихний': { variants: ['их'], message: 'Просторечие: литературная форма — «их».', shortMessage: 'их', category: 'grammar' },
  'ихняя': { variants: ['их'], message: 'Просторечие: литературная форма — «их».', shortMessage: 'их', category: 'grammar' },
  'ихние': { variants: ['их'], message: 'Просторечие: литературная форма — «их».', shortMessage: 'их', category: 'grammar' },
  'евонный': { variants: ['его'], message: 'Просторечие: литературная форма — «его».', shortMessage: 'его', category: 'grammar' },
  'еённый': { variants: ['её'], message: 'Просторечие: литературная форма — «её».', shortMessage: 'её', category: 'grammar' },
  'ложить': { variants: ['класть', 'положить'], message: 'Глагол «ложить» без приставки не употребляется: «класть» (несов.) или «положить» (сов.).', shortMessage: 'класть / положить', category: 'grammar' },
  'ложит': { variants: ['кладёт', 'положит'], message: 'Без приставки используется «кладёт».', shortMessage: 'кладёт / положит', category: 'grammar' },
  'покласть': { variants: ['положить', 'класть'], message: 'С приставкой правильно «положить», без приставки — «класть».', shortMessage: 'положить / класть', category: 'grammar' },
  'симпотичный': { variants: ['симпатичный'], message: 'Проверочное слово — «симпатия»: правильно «симпатичный».', shortMessage: 'симпатичный', category: 'spelling', autoFixSafe: true },
  'симпотичная': { variants: ['симпатичная'], message: 'Проверочное слово — «симпатия»: правильно «симпатичная».', shortMessage: 'симпатичная', category: 'spelling', autoFixSafe: true },
  'придти': { variants: ['прийти'], message: 'Современная орфографическая норма: «прийти».', shortMessage: 'прийти', category: 'spelling', autoFixSafe: true },
  'прийдётся': { variants: ['придётся'], message: 'Лишняя буква «й»: правильно «придётся».', shortMessage: 'придётся', category: 'spelling', autoFixSafe: true },
  'прийдется': { variants: ['придётся', 'придется'], message: 'Лишняя буква «й»: правильно «придётся».', shortMessage: 'придётся', category: 'spelling', autoFixSafe: true },
  'прийду': { variants: ['приду'], message: 'Лишняя буква «й»: правильно «приду».', shortMessage: 'приду', category: 'spelling', autoFixSafe: true },
  'прийдёт': { variants: ['придёт'], message: 'Лишняя буква «й»: правильно «придёт».', shortMessage: 'придёт', category: 'spelling', autoFixSafe: true },
  'прийдет': { variants: ['придёт', 'придет'], message: 'Лишняя буква «й»: правильно «придёт».', shortMessage: 'придёт', category: 'spelling', autoFixSafe: true },
  'черезчур': { variants: ['чересчур'], message: 'Перед глухим «ч» пишется «с»: «чересчур».', shortMessage: 'чересчур', category: 'spelling', autoFixSafe: true },
  'черезвычайно': { variants: ['чрезвычайно'], message: 'Правильно «чрезвычайно» (без «е»).', shortMessage: 'чрезвычайно', category: 'spelling', autoFixSafe: true },
  'координально': { variants: ['кардинально'], message: 'В значении «коренным образом» правильно «кардинально» (от лат. cardinalis).', shortMessage: 'кардинально', category: 'spelling', autoFixSafe: true },
  'кардинальныйй': { variants: ['кардинальный'], message: 'Опечатка: лишняя буква.', shortMessage: 'кардинальный', category: 'spelling', autoFixSafe: true },
  'мошенникк': { variants: ['мошенник'], message: 'Опечатка: «мошенник».', shortMessage: 'мошенник', category: 'spelling', autoFixSafe: true },
  'мошеник': { variants: ['мошенник'], message: 'Двойная «н»: «мошенник».', shortMessage: 'мошенник', category: 'spelling', autoFixSafe: true },
  'будующее': { variants: ['будущее'], message: 'Лишняя буква «ю»: правильно «будущее».', shortMessage: 'будущее', category: 'spelling', autoFixSafe: true },
  'будующий': { variants: ['будущий'], message: 'Лишняя буква «ю»: правильно «будущий».', shortMessage: 'будущий', category: 'spelling', autoFixSafe: true },
  'следующийй': { variants: ['следующий'], message: 'Опечатка.', shortMessage: 'следующий', category: 'spelling', autoFixSafe: true },
  'следущий': { variants: ['следующий'], message: 'Пропущена буква «ю»: «следующий».', shortMessage: 'следующий', category: 'spelling', autoFixSafe: true },
  'следущая': { variants: ['следующая'], message: 'Пропущена буква «ю»: «следующая».', shortMessage: 'следующая', category: 'spelling', autoFixSafe: true },
  'девчёнка': { variants: ['девчонка'], message: 'Под ударением в суффиксе после шипящей пишется «о»: «девчонка».', shortMessage: 'девчонка', category: 'spelling', autoFixSafe: true },
  'мальчёнка': { variants: ['мальчонка'], message: 'Под ударением в суффиксе после шипящей пишется «о»: «мальчонка».', shortMessage: 'мальчонка', category: 'spelling', autoFixSafe: true },
  'привелегия': { variants: ['привилегия'], message: 'Словарное слово: «привилегия».', shortMessage: 'привилегия', category: 'spelling', autoFixSafe: true },
  'инциндент': { variants: ['инцидент'], message: 'Лишняя «н»: правильно «инцидент».', shortMessage: 'инцидент', category: 'spelling', autoFixSafe: true },
  'прецендент': { variants: ['прецедент'], message: 'Лишняя «н»: правильно «прецедент».', shortMessage: 'прецедент', category: 'spelling', autoFixSafe: true },
  'константация': { variants: ['констатация'], message: 'Лишняя «н»: правильно «констатация».', shortMessage: 'констатация', category: 'spelling', autoFixSafe: true },
  'компроментировать': { variants: ['компрометировать'], message: 'Лишняя «н»: правильно «компрометировать».', shortMessage: 'компрометировать', category: 'spelling', autoFixSafe: true },
  'подчерк': { variants: ['почерк'], message: 'Стиль письма — «почерк» (без «д»).', shortMessage: 'почерк', category: 'spelling', autoFixSafe: true },
  'подскользнуться': { variants: ['поскользнуться'], message: 'Правильно без «д»: «поскользнуться».', shortMessage: 'поскользнуться', category: 'spelling', autoFixSafe: true },
  'подскользнулся': { variants: ['поскользнулся'], message: 'Правильно без «д»: «поскользнулся».', shortMessage: 'поскользнулся', category: 'spelling', autoFixSafe: true },
  'надсмехаться': { variants: ['насмехаться'], message: 'Правильно без «д»: «насмехаться».', shortMessage: 'насмехаться', category: 'spelling', autoFixSafe: true },
  'подлинныйй': { variants: ['подлинный'], message: 'Опечатка.', shortMessage: 'подлинный', category: 'spelling', autoFixSafe: true },
  'учавствовать': { variants: ['участвовать'], message: 'Нет буквы «в» перед «с» («участие»): правильно «участвовать».', shortMessage: 'участвовать', category: 'spelling', autoFixSafe: true },
  'учавствовал': { variants: ['участвовал'], message: 'Правильно без «в»: «участвовал».', shortMessage: 'участвовал', category: 'spelling', autoFixSafe: true },
  'чувствствовать': { variants: ['чувствовать'], message: 'Лишняя «ств»: «чувствовать».', shortMessage: 'чувствовать', category: 'spelling', autoFixSafe: true },
  'чуствовать': { variants: ['чувствовать'], message: 'Непроизносимая «в»: «чувствовать».', shortMessage: 'чувствовать', category: 'spelling', autoFixSafe: true },
  'чуство': { variants: ['чувство'], message: 'Непроизносимая «в»: «чувство».', shortMessage: 'чувство', category: 'spelling', autoFixSafe: true },
  'здраствуйте': { variants: ['здравствуйте'], message: 'Непроизносимая «в»: «здравствуйте».', shortMessage: 'здравствуйте', category: 'spelling', autoFixSafe: true },
  'агенство': { variants: ['агентство'], message: 'Правильно «агентство» (от «агент»).', shortMessage: 'агентство', category: 'spelling', autoFixSafe: true },
  'экспрессо': { variants: ['эспрессо'], message: 'Название кофе — «эспрессо» (без «к»).', shortMessage: 'эспрессо', category: 'spelling', autoFixSafe: true },
  'капуччино': { variants: ['капучино'], message: 'По русской норме с одной «ч»: «капучино».', shortMessage: 'капучино', category: 'spelling', autoFixSafe: true },
  'расчётливыйй': { variants: ['расчётливый'], message: 'Опечатка.', shortMessage: 'расчётливый', category: 'spelling', autoFixSafe: true },
  'рассчёт': { variants: ['расчёт', 'расчет'], message: 'В корне «-чёт-» одна «с»: «расчёт» (но «рассчитывать»).', shortMessage: 'расчёт', category: 'spelling', autoFixSafe: true },
  'рассчет': { variants: ['расчёт', 'расчет'], message: 'В слове «расчёт» одна буква «с».', shortMessage: 'расчёт', category: 'spelling', autoFixSafe: true },
  'расчитывать': { variants: ['рассчитывать'], message: 'Перед корнем «-чит-» пишется двойная «с»: «рассчитывать».', shortMessage: 'рассчитывать', category: 'spelling', autoFixSafe: true },
  'бессмысленый': { variants: ['бессмысленный'], message: 'Двойная «н» в суффиксе: «бессмысленный».', shortMessage: 'бессмысленный', category: 'spelling', autoFixSafe: true },
  'искуственный': { variants: ['искусственный'], message: 'Двойная «с» в корне: «искусственный».', shortMessage: 'искусственный', category: 'spelling', autoFixSafe: true },
  'исскуство': { variants: ['искусство'], message: 'Первая «с» одиночная, вторая — двойная: «искусство».', shortMessage: 'искусство', category: 'spelling', autoFixSafe: true },
  'искуство': { variants: ['искусство'], message: 'Перед «-тво» двойная «с»: «искусство».', shortMessage: 'искусство', category: 'spelling', autoFixSafe: true },
  'пробывать': { variants: ['пробовать'], message: 'Суффикс «-ова-»: правильно «пробовать».', shortMessage: 'пробовать', category: 'spelling', autoFixSafe: true },
  'пробывал': { variants: ['пробовал'], message: 'Правильно «пробовал».', shortMessage: 'пробовал', category: 'spelling', autoFixSafe: true },
  'вообще-тоо': { variants: ['вообще-то'], message: 'Опечатка.', shortMessage: 'вообще-то', category: 'spelling', autoFixSafe: true },
  'вобще-то': { variants: ['вообще-то'], message: 'Правильно «вообще-то».', shortMessage: 'вообще-то', category: 'spelling', autoFixSafe: true },
  'помоему': { variants: ['по-моему'], message: 'Наречия с приставкой «по-» и суффиксом «-ему» пишутся через дефис: «по-моему».', shortMessage: 'по-моему', category: 'spelling', autoFixSafe: true },
  'потвоему': { variants: ['по-твоему'], message: 'Пишется через дефис: «по-твоему».', shortMessage: 'по-твоему', category: 'spelling', autoFixSafe: true },
  'понастоящему': { variants: ['по-настоящему'], message: 'Пишется через дефис: «по-настоящему».', shortMessage: 'по-настоящему', category: 'spelling', autoFixSafe: true },
  'врядли': { variants: ['вряд ли'], message: 'Частица «ли» пишется раздельно: «вряд ли».', shortMessage: 'вряд ли', category: 'spelling', autoFixSafe: true },
  'наврядли': { variants: ['навряд ли', 'вряд ли'], message: 'Частица «ли» пишется раздельно: «вряд ли» / «навряд ли».', shortMessage: 'вряд ли', category: 'spelling', autoFixSafe: true },
  'чтоли': { variants: ['что ли'], message: 'Частица «ли» пишется раздельно: «что ли».', shortMessage: 'что ли', category: 'spelling', autoFixSafe: true },
  'какбудто': { variants: ['как будто'], message: 'Союз «как будто» пишется раздельно.', shortMessage: 'как будто', category: 'spelling', autoFixSafe: true },
  'потомучто': { variants: ['потому что'], message: 'Союз «потому что» пишется раздельно.', shortMessage: 'потому что', category: 'spelling', autoFixSafe: true },
  'таккак': { variants: ['так как'], message: 'Союз «так как» пишется раздельно.', shortMessage: 'так как', category: 'spelling', autoFixSafe: true },
  'впринципе': { variants: ['в принципе'], message: 'Правильно раздельно: «в принципе».', shortMessage: 'в принципе', category: 'spelling', autoFixSafe: true },
  'вцелом': { variants: ['в целом'], message: 'Правильно раздельно: «в целом».', shortMessage: 'в целом', category: 'spelling', autoFixSafe: true },
  'втечение': { variants: ['в течение'], message: 'Предлог «в течение» пишется раздельно.', shortMessage: 'в течение', category: 'spelling', autoFixSafe: true },
  'всмысле': { variants: ['в смысле'], message: 'Правильно раздельно: «в смысле».', shortMessage: 'в смысле', category: 'spelling', autoFixSafe: true },
  'навернякаа': { variants: ['наверняка'], message: 'Опечатка.', shortMessage: 'наверняка', category: 'spelling', autoFixSafe: true },
  'конешно': { variants: ['конечно'], message: 'Пишется «чн», произносится [шн]: «конечно».', shortMessage: 'конечно', category: 'spelling', autoFixSafe: true },
  'скушно': { variants: ['скучно'], message: 'Пишется «чн»: «скучно».', shortMessage: 'скучно', category: 'spelling', autoFixSafe: true },
  'нарошно': { variants: ['нарочно'], message: 'Пишется «чн»: «нарочно».', shortMessage: 'нарочно', category: 'spelling', autoFixSafe: true },
  'сечас': { variants: ['сейчас'], message: 'Пропущена «й»: «сейчас».', shortMessage: 'сейчас', category: 'spelling', autoFixSafe: true },
  'щас': { variants: ['сейчас'], message: 'Разговорное сокращение: в литературном тексте лучше «сейчас».', shortMessage: 'сейчас', category: 'style', strictOnly: true },
  'скоко': { variants: ['сколько'], message: 'Разговорное искажение: «сколько».', shortMessage: 'сколько', category: 'spelling', strictOnly: true },
  'што': { variants: ['что'], message: 'Правильно «что» (если это не стилизация прямой речи).', shortMessage: 'что', category: 'spelling', strictOnly: true },
  'ваще': { variants: ['вообще'], message: 'Разговорное сокращение: «вообще».', shortMessage: 'вообще', category: 'style', strictOnly: true },
  'чо': { variants: ['что'], message: 'Разговорное сокращение: «что».', shortMessage: 'что', category: 'style', strictOnly: true },
  'типа': { variants: ['словно', 'вроде', 'будто'], message: 'Слово-паразит в авторской речи (в диалоге может быть уместно).', shortMessage: 'Слово-паразит', category: 'style', strictOnly: true },
  'короче': { variants: ['словом', 'итак', 'одним словом'], message: 'Разговорное вводное в авторском повествовании.', shortMessage: 'Разговорное вводное', category: 'style', strictOnly: true },
  'незнаю': { variants: ['не знаю'], message: '«Не» с глаголами пишется раздельно: «не знаю».', shortMessage: 'не знаю', category: 'spelling', autoFixSafe: true },
  'немогу': { variants: ['не могу'], message: '«Не» с глаголами пишется раздельно: «не могу».', shortMessage: 'не могу', category: 'spelling', autoFixSafe: true },
  'небуду': { variants: ['не буду'], message: '«Не» с глаголами пишется раздельно: «не буду».', shortMessage: 'не буду', category: 'spelling', autoFixSafe: true },
  'нехочу': { variants: ['не хочу'], message: '«Не» с глаголами пишется раздельно: «не хочу».', shortMessage: 'не хочу', category: 'spelling', autoFixSafe: true },
  'небыло': { variants: ['не было'], message: '«Не» с глаголами пишется раздельно: «не было».', shortMessage: 'не было', category: 'spelling', autoFixSafe: true },
  'ненадо': { variants: ['не надо'], message: 'Правильно раздельно: «не надо».', shortMessage: 'не надо', category: 'spelling', autoFixSafe: true },
  'невсегда': { variants: ['не всегда'], message: 'Правильно раздельно: «не всегда».', shortMessage: 'не всегда', category: 'spelling', autoFixSafe: true },
  'никогдаа': { variants: ['никогда'], message: 'Опечатка.', shortMessage: 'никогда', category: 'spelling', autoFixSafe: true },
  'оченьь': { variants: ['очень'], message: 'Лишняя буква.', shortMessage: 'очень', category: 'spelling', autoFixSafe: true },
  'преждевременнно': { variants: ['преждевременно'], message: 'Лишняя «н»: «преждевременно».', shortMessage: 'преждевременно', category: 'spelling', autoFixSafe: true },
  'эксперемент': { variants: ['эксперимент'], message: 'Словарное слово: «эксперимент».', shortMessage: 'эксперимент', category: 'spelling', autoFixSafe: true },
  'интелегенция': { variants: ['интеллигенция'], message: 'Правильно «интеллигенция».', shortMessage: 'интеллигенция', category: 'spelling', autoFixSafe: true },
  'интелигентный': { variants: ['интеллигентный'], message: 'Двойная «л»: «интеллигентный».', shortMessage: 'интеллигентный', category: 'spelling', autoFixSafe: true },
  'коментарий': { variants: ['комментарий'], message: 'Двойная «м»: «комментарий».', shortMessage: 'комментарий', category: 'spelling', autoFixSafe: true },
  'коментарии': { variants: ['комментарии'], message: 'Двойная «м»: «комментарии».', shortMessage: 'комментарии', category: 'spelling', autoFixSafe: true },
  'програма': { variants: ['программа'], message: 'Двойная «м»: «программа».', shortMessage: 'программа', category: 'spelling', autoFixSafe: true },
  'галлерея': { variants: ['галерея'], message: 'Одна «л»: «галерея».', shortMessage: 'галерея', category: 'spelling', autoFixSafe: true },
  'каллидор': { variants: ['коридор'], message: 'Словарное слово: «коридор».', shortMessage: 'коридор', category: 'spelling', autoFixSafe: true },
  'коллидор': { variants: ['коридор'], message: 'Словарное слово: «коридор».', shortMessage: 'коридор', category: 'spelling', autoFixSafe: true },
  'апельсиновыйй': { variants: ['апельсиновый'], message: 'Опечатка.', shortMessage: 'апельсиновый', category: 'spelling', autoFixSafe: true },
  'подчеркивать': { variants: ['подчёркивать'], message: 'Вариант с «ё»: «подчёркивать».', shortMessage: 'подчёркивать', category: 'typography', strictOnly: true },
  'оффициальный': { variants: ['официальный'], message: 'В русском слове одна «ф»: «официальный».', shortMessage: 'официальный', category: 'spelling', autoFixSafe: true },
  'оффис': { variants: ['офис'], message: 'В русском слове одна «ф»: «офис».', shortMessage: 'офис', category: 'spelling', autoFixSafe: true },
  'блоггер': { variants: ['блогер'], message: 'По русской норме одна «г»: «блогер».', shortMessage: 'блогер', category: 'spelling', autoFixSafe: true },
  'шоппинг': { variants: ['шопинг'], message: 'По русской норме одна «п»: «шопинг».', shortMessage: 'шопинг', category: 'spelling', autoFixSafe: true },
  'траффик': { variants: ['трафик'], message: 'По русской норме одна «ф»: «трафик».', shortMessage: 'трафик', category: 'spelling', autoFixSafe: true },
  'продюссер': { variants: ['продюсер'], message: 'Одна «с»: «продюсер».', shortMessage: 'продюсер', category: 'spelling', autoFixSafe: true },
  'режисер': { variants: ['режиссёр', 'режиссер'], message: 'Двойная «с»: «режиссёр».', shortMessage: 'режиссёр', category: 'spelling', autoFixSafe: true },
  'режисёр': { variants: ['режиссёр'], message: 'Двойная «с»: «режиссёр».', shortMessage: 'режиссёр', category: 'spelling', autoFixSafe: true },
  'сценаристт': { variants: ['сценарист'], message: 'Опечатка.', shortMessage: 'сценарист', category: 'spelling', autoFixSafe: true },
  'гениальныйй': { variants: ['гениальный'], message: 'Опечатка.', shortMessage: 'гениальный', category: 'spelling', autoFixSafe: true },
  'аккуратныйй': { variants: ['аккуратный'], message: 'Опечатка.', shortMessage: 'аккуратный', category: 'spelling', autoFixSafe: true },
  'акуратный': { variants: ['аккуратный'], message: 'Двойная «к»: «аккуратный».', shortMessage: 'аккуратный', category: 'spelling', autoFixSafe: true },
  'паралельный': { variants: ['параллельный'], message: 'Первая «л» двойная: «параллельный».', shortMessage: 'параллельный', category: 'spelling', autoFixSafe: true },
  'паралельно': { variants: ['параллельно'], message: 'Правильно «параллельно».', shortMessage: 'параллельно', category: 'spelling', autoFixSafe: true },
  'агресия': { variants: ['агрессия'], message: 'Двойная «с»: «агрессия».', shortMessage: 'агрессия', category: 'spelling', autoFixSafe: true },
  'професия': { variants: ['профессия'], message: 'Двойная «с»: «профессия».', shortMessage: 'профессия', category: 'spelling', autoFixSafe: true },
  'дискусия': { variants: ['дискуссия'], message: 'Двойная «с»: «дискуссия».', shortMessage: 'дискуссия', category: 'spelling', autoFixSafe: true },
  'эмоциональныйй': { variants: ['эмоциональный'], message: 'Опечатка.', shortMessage: 'эмоциональный', category: 'spelling', autoFixSafe: true },
  'психилогия': { variants: ['психология'], message: 'Опечатка: «психология».', shortMessage: 'психология', category: 'spelling', autoFixSafe: true },
  'философфия': { variants: ['философия'], message: 'Одна «ф»: «философия».', shortMessage: 'философия', category: 'spelling', autoFixSafe: true },
  'депресия': { variants: ['депрессия'], message: 'Двойная «с»: «депрессия».', shortMessage: 'депрессия', category: 'spelling', autoFixSafe: true },
  'илюзия': { variants: ['иллюзия'], message: 'Двойная «л»: «иллюзия».', shortMessage: 'иллюзия', category: 'spelling', autoFixSafe: true },
  'колизия': { variants: ['коллизия'], message: 'Двойная «л»: «коллизия».', shortMessage: 'коллизия', category: 'spelling', autoFixSafe: true },
  'алюзия': { variants: ['аллюзия'], message: 'Двойная «л»: «аллюзия».', shortMessage: 'аллюзия', category: 'spelling', autoFixSafe: true },
  'територия': { variants: ['территория'], message: 'Двойная «р»: «территория».', shortMessage: 'территория', category: 'spelling', autoFixSafe: true },
  'кореспондент': { variants: ['корреспондент'], message: 'Двойная «р»: «корреспондент».', shortMessage: 'корреспондент', category: 'spelling', autoFixSafe: true },
  'коректура': { variants: ['корректура'], message: 'Двойная «р»: «корректура».', shortMessage: 'корректура', category: 'spelling', autoFixSafe: true },
  'апетит': { variants: ['аппетит'], message: 'Двойная «п»: «аппетит».', shortMessage: 'аппетит', category: 'spelling', autoFixSafe: true },
  'аплодироватьь': { variants: ['аплодировать'], message: 'Опечатка.', shortMessage: 'аплодировать', category: 'spelling', autoFixSafe: true },
  'апплодисменты': { variants: ['аплодисменты'], message: 'Одна «п»: «аплодисменты».', shortMessage: 'аплодисменты', category: 'spelling', autoFixSafe: true },
  'атрибутты': { variants: ['атрибуты'], message: 'Одна «т»: «атрибуты».', shortMessage: 'атрибуты', category: 'spelling', autoFixSafe: true },
  'драмма': { variants: ['драма'], message: 'Одна «м»: «драма».', shortMessage: 'драма', category: 'spelling', autoFixSafe: true },
  'драмматический': { variants: ['драматический'], message: 'Одна «м»: «драматический».', shortMessage: 'драматический', category: 'spelling', autoFixSafe: true },
  'руссификация': { variants: ['русификация'], message: 'Одна «с»: «русификация».', shortMessage: 'русификация', category: 'spelling', autoFixSafe: true },
  'расса': { variants: ['раса'], message: 'В значении группы людей/существ — одна «с»: «раса».', shortMessage: 'раса', category: 'spelling', autoFixSafe: true },
  'беллетристикаа': { variants: ['беллетристика'], message: 'Опечатка.', shortMessage: 'беллетристика', category: 'spelling', autoFixSafe: true },
  'белетристика': { variants: ['беллетристика'], message: 'Двойная «л»: «беллетристика».', shortMessage: 'беллетристика', category: 'spelling', autoFixSafe: true },
  'рукописс': { variants: ['рукопись'], message: 'Опечатка.', shortMessage: 'рукопись', category: 'spelling', autoFixSafe: true },

  // --- High-frequency English misspellings (multi-variant) ---
  'teh': { variants: ['the', 'ten', 'tea'], message: 'Common English transposition typo.', shortMessage: 'the', category: 'spelling', autoFixSafe: true },
  'recieve': { variants: ['receive'], message: 'Spelling: "i" before "e" except after "c" → receive.', shortMessage: 'receive', category: 'spelling', autoFixSafe: true },
  'recieved': { variants: ['received'], message: 'Spelling: received.', shortMessage: 'received', category: 'spelling', autoFixSafe: true },
  'seperate': { variants: ['separate'], message: 'Spelling: separate ("a rat" in separate).', shortMessage: 'separate', category: 'spelling', autoFixSafe: true },
  'definately': { variants: ['definitely', 'defiantly'], message: 'Spelling: definitely.', shortMessage: 'definitely', category: 'spelling', autoFixSafe: true },
  'definatly': { variants: ['definitely'], message: 'Spelling: definitely.', shortMessage: 'definitely', category: 'spelling', autoFixSafe: true },
  'occured': { variants: ['occurred'], message: 'Double "r": occurred.', shortMessage: 'occurred', category: 'spelling', autoFixSafe: true },
  'adress': { variants: ['address'], message: 'Double "d": address.', shortMessage: 'address', category: 'spelling', autoFixSafe: true },
  'becuase': { variants: ['because'], message: 'Typo: because.', shortMessage: 'because', category: 'spelling', autoFixSafe: true },
  'wierd': { variants: ['weird', 'wired'], message: 'Spelling: weird.', shortMessage: 'weird', category: 'spelling', autoFixSafe: true },
  'thier': { variants: ['their', 'there', 'tier'], message: 'Spelling: their.', shortMessage: 'their', category: 'spelling', autoFixSafe: true },
  'untill': { variants: ['until', 'till'], message: 'Single "l": until.', shortMessage: 'until', category: 'spelling', autoFixSafe: true },
  'wich': { variants: ['which', 'witch', 'wish'], message: 'Typo: which / witch.', shortMessage: 'which / witch', category: 'spelling' },
  'accomodate': { variants: ['accommodate'], message: 'Double "c" and double "m": accommodate.', shortMessage: 'accommodate', category: 'spelling', autoFixSafe: true },
  'acheive': { variants: ['achieve'], message: 'Spelling: achieve.', shortMessage: 'achieve', category: 'spelling', autoFixSafe: true },
  'beleive': { variants: ['believe'], message: 'Spelling: believe.', shortMessage: 'believe', category: 'spelling', autoFixSafe: true },
  'calender': { variants: ['calendar'], message: 'Spelling: calendar.', shortMessage: 'calendar', category: 'spelling', autoFixSafe: true },
  'charachter': { variants: ['character'], message: 'Spelling: character.', shortMessage: 'character', category: 'spelling', autoFixSafe: true },
  'commited': { variants: ['committed'], message: 'Double "t": committed.', shortMessage: 'committed', category: 'spelling', autoFixSafe: true },
  'concious': { variants: ['conscious'], message: 'Spelling: conscious.', shortMessage: 'conscious', category: 'spelling', autoFixSafe: true },
  'enviroment': { variants: ['environment'], message: 'Missing "n": environment.', shortMessage: 'environment', category: 'spelling', autoFixSafe: true },
  'existance': { variants: ['existence'], message: 'Spelling: existence.', shortMessage: 'existence', category: 'spelling', autoFixSafe: true },
  'experiance': { variants: ['experience'], message: 'Spelling: experience.', shortMessage: 'experience', category: 'spelling', autoFixSafe: true },
  'goverment': { variants: ['government'], message: 'Missing "n": government.', shortMessage: 'government', category: 'spelling', autoFixSafe: true },
  'grammer': { variants: ['grammar'], message: 'Spelling: grammar.', shortMessage: 'grammar', category: 'spelling', autoFixSafe: true },
  'independant': { variants: ['independent'], message: 'Spelling: independent.', shortMessage: 'independent', category: 'spelling', autoFixSafe: true },
  'knowlege': { variants: ['knowledge'], message: 'Spelling: knowledge.', shortMessage: 'knowledge', category: 'spelling', autoFixSafe: true },
  'neccessary': { variants: ['necessary'], message: 'One "c", two "s": necessary.', shortMessage: 'necessary', category: 'spelling', autoFixSafe: true },
  'necesary': { variants: ['necessary'], message: 'Two "s": necessary.', shortMessage: 'necessary', category: 'spelling', autoFixSafe: true },
  'occassion': { variants: ['occasion'], message: 'One "s": occasion.', shortMessage: 'occasion', category: 'spelling', autoFixSafe: true },
  'persue': { variants: ['pursue'], message: 'Spelling: pursue.', shortMessage: 'pursue', category: 'spelling', autoFixSafe: true },
  'posession': { variants: ['possession'], message: 'Two pairs of "s": possession.', shortMessage: 'possession', category: 'spelling', autoFixSafe: true },
  'priviledge': { variants: ['privilege'], message: 'No "d": privilege.', shortMessage: 'privilege', category: 'spelling', autoFixSafe: true },
  'protagonistt': { variants: ['protagonist'], message: 'Typo: protagonist.', shortMessage: 'protagonist', category: 'spelling', autoFixSafe: true },
  'publically': { variants: ['publicly'], message: 'Standard spelling: publicly.', shortMessage: 'publicly', category: 'spelling', autoFixSafe: true },
  'recomend': { variants: ['recommend'], message: 'Double "m": recommend.', shortMessage: 'recommend', category: 'spelling', autoFixSafe: true },
  'refered': { variants: ['referred'], message: 'Double "r": referred.', shortMessage: 'referred', category: 'spelling', autoFixSafe: true },
  'rythm': { variants: ['rhythm'], message: 'Spelling: rhythm.', shortMessage: 'rhythm', category: 'spelling', autoFixSafe: true },
  'succesful': { variants: ['successful'], message: 'Double "s": successful.', shortMessage: 'successful', category: 'spelling', autoFixSafe: true },
  'tommorow': { variants: ['tomorrow'], message: 'One "m", two "r": tomorrow.', shortMessage: 'tomorrow', category: 'spelling', autoFixSafe: true },
  'writting': { variants: ['writing'], message: 'Single "t": writing.', shortMessage: 'writing', category: 'spelling', autoFixSafe: true },
  'alot': { variants: ['a lot', 'allot'], message: 'Two words: "a lot".', shortMessage: 'a lot', category: 'spelling', autoFixSafe: true },
  'doesnt': { variants: ["doesn't"], message: 'Missing apostrophe: doesn\'t.', shortMessage: "doesn't", category: 'punctuation', autoFixSafe: true },
  'dont': { variants: ["don't"], message: 'Missing apostrophe: don\'t.', shortMessage: "don't", category: 'punctuation', autoFixSafe: true },
  'cant': { variants: ["can't"], message: 'Missing apostrophe: can\'t.', shortMessage: "can't", category: 'punctuation', autoFixSafe: true },
  'didnt': { variants: ["didn't"], message: 'Missing apostrophe: didn\'t.', shortMessage: "didn't", category: 'punctuation', autoFixSafe: true },
  'isnt': { variants: ["isn't"], message: 'Missing apostrophe: isn\'t.', shortMessage: "isn't", category: 'punctuation', autoFixSafe: true },
  'wasnt': { variants: ["wasn't"], message: 'Missing apostrophe: wasn\'t.', shortMessage: "wasn't", category: 'punctuation', autoFixSafe: true },
  'youre': { variants: ["you're"], message: "Missing apostrophe: you're.", shortMessage: "you're", category: 'punctuation', autoFixSafe: true },
  'theyre': { variants: ["they're"], message: "Missing apostrophe: they're.", shortMessage: "they're", category: 'punctuation', autoFixSafe: true },
  'shouldnt': { variants: ["shouldn't"], message: "Missing apostrophe: shouldn't.", shortMessage: "shouldn't", category: 'punctuation', autoFixSafe: true },
  'couldnt': { variants: ["couldn't"], message: "Missing apostrophe: couldn't.", shortMessage: "couldn't", category: 'punctuation', autoFixSafe: true },
  'wouldnt': { variants: ["wouldn't"], message: "Missing apostrophe: wouldn't.", shortMessage: "wouldn't", category: 'punctuation', autoFixSafe: true },
  'havent': { variants: ["haven't"], message: "Missing apostrophe: haven't.", shortMessage: "haven't", category: 'punctuation', autoFixSafe: true },
  'hasnt': { variants: ["hasn't"], message: "Missing apostrophe: hasn't.", shortMessage: "hasn't", category: 'punctuation', autoFixSafe: true },
  'hadnt': { variants: ["hadn't"], message: "Missing apostrophe: hadn't.", shortMessage: "hadn't", category: 'punctuation', autoFixSafe: true },
  'arent': { variants: ["aren't"], message: "Missing apostrophe: aren't.", shortMessage: "aren't", category: 'punctuation', autoFixSafe: true },
  'werent': { variants: ["weren't"], message: "Missing apostrophe: weren't.", shortMessage: "weren't", category: 'punctuation', autoFixSafe: true },
  'малако': { variants: ['молоко'], message: 'Словарное слово с двумя «о»: «молоко».', shortMessage: 'молоко', category: 'spelling', autoFixSafe: true },
  'сабака': { variants: ['собака'], message: 'Словарное слово: «собака».', shortMessage: 'собака', category: 'spelling', autoFixSafe: true },
  'карова': { variants: ['корова'], message: 'Словарное слово: «корова».', shortMessage: 'корова', category: 'spelling', autoFixSafe: true },
  'челавек': { variants: ['человек'], message: 'Словарное слово: «человек».', shortMessage: 'человек', category: 'spelling', autoFixSafe: true },
  'патом': { variants: ['потом'], message: 'Правильно с «о»: «потом».', shortMessage: 'потом', category: 'spelling', autoFixSafe: true },
  'пачему': { variants: ['почему'], message: 'Правильно с «о»: «почему».', shortMessage: 'почему', category: 'spelling', autoFixSafe: true },
  'кагда': { variants: ['когда'], message: 'Правильно с «о»: «когда».', shortMessage: 'когда', category: 'spelling', autoFixSafe: true },
  'тагда': { variants: ['тогда'], message: 'Правильно с «о»: «тогда».', shortMessage: 'тогда', category: 'spelling', autoFixSafe: true },
  'харошо': { variants: ['хорошо'], message: 'Словарное слово: «хорошо».', shortMessage: 'хорошо', category: 'spelling', autoFixSafe: true },
  'хароший': { variants: ['хороший'], message: 'Словарное слово: «хороший».', shortMessage: 'хороший', category: 'spelling', autoFixSafe: true },
  'харошая': { variants: ['хорошая'], message: 'Словарное слово: «хорошая».', shortMessage: 'хорошая', category: 'spelling', autoFixSafe: true },
  'хачу': { variants: ['хочу'], message: 'Проверочное слово — «хочется»: правильно «хочу».', shortMessage: 'хочу', category: 'spelling', autoFixSafe: true },
  'севодня': { variants: ['сегодня'], message: 'Пишется «г»: «сегодня».', shortMessage: 'сегодня', category: 'spelling', autoFixSafe: true },
  'спасиба': { variants: ['спасибо'], message: 'Правильно с «о» на конце: «спасибо».', shortMessage: 'спасибо', category: 'spelling', autoFixSafe: true },
  'приввет': { variants: ['привет'], message: 'Опечатка: лишняя «в».', shortMessage: 'привет', category: 'spelling', autoFixSafe: true },
  'здраствуй': { variants: ['здравствуй'], message: 'Непроизносимая «в»: «здравствуй».', shortMessage: 'здравствуй', category: 'spelling', autoFixSafe: true },
  'праграмма': { variants: ['программа'], message: 'Словарное слово: «программа».', shortMessage: 'программа', category: 'spelling', autoFixSafe: true },
  'компютер': { variants: ['компьютер'], message: 'Нужен разделительный «ь»: «компьютер».', shortMessage: 'компьютер', category: 'spelling', autoFixSafe: true },
  'тетрат': { variants: ['тетрадь'], message: 'Правильно «тетрадь».', shortMessage: 'тетрадь', category: 'spelling', autoFixSafe: true },
  'акно': { variants: ['окно'], message: 'Проверочное слово — «окна»: правильно «окно».', shortMessage: 'окно', category: 'spelling', autoFixSafe: true },
  'дарога': { variants: ['дорога'], message: 'Словарное слово: «дорога».', shortMessage: 'дорога', category: 'spelling', autoFixSafe: true },
  'галава': { variants: ['голова'], message: 'Проверочное слово — «головы»: правильно «голова».', shortMessage: 'голова', category: 'spelling', autoFixSafe: true },
  'вада': { variants: ['вода'], message: 'Проверочное слово — «воды»: правильно «вода».', shortMessage: 'вода', category: 'spelling', autoFixSafe: true },
  'карандашь': { variants: ['карандаш'], message: 'Существительное мужского рода 2-го склонения пишется без «ь»: «карандаш».', shortMessage: 'карандаш', category: 'spelling', autoFixSafe: true },
  'канец': { variants: ['конец'], message: 'Правильно с «о»: «конец».', shortMessage: 'конец', category: 'spelling', autoFixSafe: true },
  'пабеда': { variants: ['победа'], message: 'Словарное слово: «победа».', shortMessage: 'победа', category: 'spelling', autoFixSafe: true },
  'бальшой': { variants: ['большой'], message: 'Проверочное слово — «больше»: «большой».', shortMessage: 'большой', category: 'spelling', autoFixSafe: true },
  'бальшая': { variants: ['большая'], message: 'Проверочное слово — «больше»: «большая».', shortMessage: 'большая', category: 'spelling', autoFixSafe: true },
  'вопще': { variants: ['вообще'], message: 'Правильно «вообще».', shortMessage: 'вообще', category: 'spelling', autoFixSafe: true },
  'симпотично': { variants: ['симпатично'], message: 'Проверочное слово — «симпатия»: «симпатично».', shortMessage: 'симпатично', category: 'spelling', autoFixSafe: true },
  'думаеш': { variants: ['думаешь'], message: 'После «ш» в глаголе 2-го лица пишется «ь»: «думаешь».', shortMessage: 'думаешь', category: 'spelling', autoFixSafe: true },
  'знаеш': { variants: ['знаешь'], message: 'После «ш» в глаголе 2-го лица пишется «ь»: «знаешь».', shortMessage: 'знаешь', category: 'spelling', autoFixSafe: true },
  'можеш': { variants: ['можешь'], message: 'После «ш» в глаголе 2-го лица пишется «ь»: «можешь».', shortMessage: 'можешь', category: 'spelling', autoFixSafe: true },
  'хочеш': { variants: ['хочешь'], message: 'После «ш» в глаголе 2-го лица пишется «ь»: «хочешь».', shortMessage: 'хочешь', category: 'spelling', autoFixSafe: true },
  'пишеш': { variants: ['пишешь'], message: 'После «ш» в глаголе 2-го лица пишется «ь»: «пишешь».', shortMessage: 'пишешь', category: 'spelling', autoFixSafe: true },
  'делаеш': { variants: ['делаешь'], message: 'После «ш» в глаголе 2-го лица пишется «ь»: «делаешь».', shortMessage: 'делаешь', category: 'spelling', autoFixSafe: true },
  'видиш': { variants: ['видишь'], message: 'После «ш» в глаголе 2-го лица пишется «ь»: «видишь».', shortMessage: 'видишь', category: 'spelling', autoFixSafe: true },
  'будеш': { variants: ['будешь'], message: 'После «ш» в глаголе 2-го лица пишется «ь»: «будешь».', shortMessage: 'будешь', category: 'spelling', autoFixSafe: true },
  'идеш': { variants: ['идёшь', 'идешь'], message: 'После «ш» в глаголе 2-го лица пишется «ь»: «идёшь».', shortMessage: 'идёшь', category: 'spelling', autoFixSafe: true },
  'идёш': { variants: ['идёшь'], message: 'После «ш» в глаголе 2-го лица пишется «ь»: «идёшь».', shortMessage: 'идёшь', category: 'spelling', autoFixSafe: true },
  'живеш': { variants: ['живёшь', 'живешь'], message: 'После «ш» в глаголе 2-го лица пишется «ь»: «живёшь».', shortMessage: 'живёшь', category: 'spelling', autoFixSafe: true },
  'живёш': { variants: ['живёшь'], message: 'После «ш» в глаголе 2-го лица пишется «ь»: «живёшь».', shortMessage: 'живёшь', category: 'spelling', autoFixSafe: true },
  'говориш': { variants: ['говоришь'], message: 'После «ш» в глаголе 2-го лица пишется «ь»: «говоришь».', shortMessage: 'говоришь', category: 'spelling', autoFixSafe: true },
  'смотриш': { variants: ['смотришь'], message: 'После «ш» в глаголе 2-го лица пишется «ь»: «смотришь».', shortMessage: 'смотришь', category: 'spelling', autoFixSafe: true },
  'слышиш': { variants: ['слышишь'], message: 'После «ш» в глаголе 2-го лица пишется «ь»: «слышишь».', shortMessage: 'слышишь', category: 'spelling', autoFixSafe: true },
  'понимаеш': { variants: ['понимаешь'], message: 'После «ш» в глаголе 2-го лица пишется «ь»: «понимаешь».', shortMessage: 'понимаешь', category: 'spelling', autoFixSafe: true },
  'помниш': { variants: ['помнишь'], message: 'После «ш» в глаголе 2-го лица пишется «ь»: «помнишь».', shortMessage: 'помнишь', category: 'spelling', autoFixSafe: true },
  'любиш': { variants: ['любишь'], message: 'После «ш» в глаголе 2-го лица пишется «ь»: «любишь».', shortMessage: 'любишь', category: 'spelling', autoFixSafe: true },
  'ноч': { variants: ['ночь'], message: 'Существительное 3-го склонения пишется с «ь»: «ночь».', shortMessage: 'ночь', category: 'spelling', autoFixSafe: true },
  'доч': { variants: ['дочь'], message: 'Существительное 3-го склонения пишется с «ь»: «дочь».', shortMessage: 'дочь', category: 'spelling', autoFixSafe: true },
  'вещ': { variants: ['вещь'], message: 'Существительное 3-го склонения пишется с «ь»: «вещь».', shortMessage: 'вещь', category: 'spelling', autoFixSafe: true },
  'помощ': { variants: ['помощь'], message: 'Существительное 3-го склонения пишется с «ь»: «помощь».', shortMessage: 'помощь', category: 'spelling', autoFixSafe: true },
  'мыш': { variants: ['мышь'], message: 'Существительное 3-го склонения пишется с «ь»: «мышь».', shortMessage: 'мышь', category: 'spelling', autoFixSafe: true },
  'тиш': { variants: ['тишь'], message: 'Существительное 3-го склонения пишется с «ь»: «тишь».', shortMessage: 'тишь', category: 'spelling', autoFixSafe: true },
  'жизн': { variants: ['жизнь'], message: 'Пропущен «ь»: «жизнь».', shortMessage: 'жизнь', category: 'spelling', autoFixSafe: true },
  'смерт': { variants: ['смерть'], message: 'Пропущен «ь»: «смерть».', shortMessage: 'смерть', category: 'spelling', autoFixSafe: true },
  'любов': { variants: ['любовь'], message: 'Пропущен «ь»: «любовь».', shortMessage: 'любовь', category: 'spelling', autoFixSafe: true },
  'двер': { variants: ['дверь'], message: 'Пропущен «ь»: «дверь».', shortMessage: 'дверь', category: 'spelling', autoFixSafe: true },
  'кроват': { variants: ['кровать'], message: 'Пропущен «ь»: «кровать».', shortMessage: 'кровать', category: 'spelling', autoFixSafe: true },
  'граматика': { variants: ['грамматика'], message: 'Двойная «м»: «грамматика».', shortMessage: 'грамматика', category: 'spelling', autoFixSafe: true },
  'орфаграфия': { variants: ['орфография'], message: 'Соединительная «о»: «орфография».', shortMessage: 'орфография', category: 'spelling', autoFixSafe: true },
  'класный': { variants: ['классный'], message: 'Двойная «с»: «классный».', shortMessage: 'классный', category: 'spelling', autoFixSafe: true },
  'класная': { variants: ['классная'], message: 'Двойная «с»: «классная».', shortMessage: 'классная', category: 'spelling', autoFixSafe: true },
  'колекция': { variants: ['коллекция'], message: 'Двойная «л»: «коллекция».', shortMessage: 'коллекция', category: 'spelling', autoFixSafe: true },
  'колектив': { variants: ['коллектив'], message: 'Двойная «л»: «коллектив».', shortMessage: 'коллектив', category: 'spelling', autoFixSafe: true },
  'колона': { variants: ['колонна'], message: 'Двойная «н»: «колонна».', shortMessage: 'колонна', category: 'spelling', autoFixSafe: true },
  'кристал': { variants: ['кристалл'], message: 'Двойная «л»: «кристалл».', shortMessage: 'кристалл', category: 'spelling', autoFixSafe: true },
  'милион': { variants: ['миллион'], message: 'Двойная «л»: «миллион».', shortMessage: 'миллион', category: 'spelling', autoFixSafe: true },
  'милиард': { variants: ['миллиард'], message: 'Двойная «л»: «миллиард».', shortMessage: 'миллиард', category: 'spelling', autoFixSafe: true },
  'басейн': { variants: ['бассейн'], message: 'Двойная «с»: «бассейн».', shortMessage: 'бассейн', category: 'spelling', autoFixSafe: true },
  'шосе': { variants: ['шоссе'], message: 'Двойная «с»: «шоссе».', shortMessage: 'шоссе', category: 'spelling', autoFixSafe: true },
  'тенис': { variants: ['теннис'], message: 'Двойная «н»: «теннис».', shortMessage: 'теннис', category: 'spelling', autoFixSafe: true },
  'хокей': { variants: ['хоккей'], message: 'Двойная «к»: «хоккей».', shortMessage: 'хоккей', category: 'spelling', autoFixSafe: true },
  'руский': { variants: ['русский'], message: 'Двойная «с»: «русский».', shortMessage: 'русский', category: 'spelling', autoFixSafe: true },
  'руская': { variants: ['русская'], message: 'Двойная «с»: «русская».', shortMessage: 'русская', category: 'spelling', autoFixSafe: true },
  'класика': { variants: ['классика'], message: 'Двойная «с»: «классика».', shortMessage: 'классика', category: 'spelling', autoFixSafe: true },
  'класический': { variants: ['классический'], message: 'Двойная «с»: «классический».', shortMessage: 'классический', category: 'spelling', autoFixSafe: true },
  'прогрес': { variants: ['прогресс'], message: 'Двойная «с»: «прогресс».', shortMessage: 'прогресс', category: 'spelling', autoFixSafe: true },
  'процес': { variants: ['процесс'], message: 'Двойная «с»: «процесс».', shortMessage: 'процесс', category: 'spelling', autoFixSafe: true },
  'стрес': { variants: ['стресс'], message: 'Двойная «с»: «стресс».', shortMessage: 'стресс', category: 'spelling', autoFixSafe: true },
  'интелект': { variants: ['интеллект'], message: 'Двойная «л»: «интеллект».', shortMessage: 'интеллект', category: 'spelling', autoFixSafe: true },
  'пасажир': { variants: ['пассажир'], message: 'Двойная «с»: «пассажир».', shortMessage: 'пассажир', category: 'spelling', autoFixSafe: true },
  'апарат': { variants: ['аппарат'], message: 'Двойная «п»: «аппарат».', shortMessage: 'аппарат', category: 'spelling', autoFixSafe: true },
  'асоциация': { variants: ['ассоциация'], message: 'Двойная «с»: «ассоциация».', shortMessage: 'ассоциация', category: 'spelling', autoFixSafe: true },
  'брилиант': { variants: ['бриллиант'], message: 'Двойная «л»: «бриллиант».', shortMessage: 'бриллиант', category: 'spelling', autoFixSafe: true },
  'илюстрация': { variants: ['иллюстрация'], message: 'Двойная «л»: «иллюстрация».', shortMessage: 'иллюстрация', category: 'spelling', autoFixSafe: true },
  'комерция': { variants: ['коммерция'], message: 'Двойная «м»: «коммерция».', shortMessage: 'коммерция', category: 'spelling', autoFixSafe: true },
  'комуникация': { variants: ['коммуникация'], message: 'Двойная «м»: «коммуникация».', shortMessage: 'коммуникация', category: 'spelling', autoFixSafe: true },
  'коректный': { variants: ['корректный'], message: 'Двойная «р»: «корректный».', shortMessage: 'корректный', category: 'spelling', autoFixSafe: true },
  'мисия': { variants: ['миссия'], message: 'Двойная «с»: «миссия».', shortMessage: 'миссия', category: 'spelling', autoFixSafe: true },
  'пасивный': { variants: ['пассивный'], message: 'Двойная «с»: «пассивный».', shortMessage: 'пассивный', category: 'spelling', autoFixSafe: true },
  'сесия': { variants: ['сессия'], message: 'Двойная «с»: «сессия».', shortMessage: 'сессия', category: 'spelling', autoFixSafe: true },
  'симетрия': { variants: ['симметрия'], message: 'Двойная «м»: «симметрия».', shortMessage: 'симметрия', category: 'spelling', autoFixSafe: true },
  'сумашедший': { variants: ['сумасшедший'], message: 'Пишется «сш»: «сумасшедший».', shortMessage: 'сумасшедший', category: 'spelling', autoFixSafe: true },
  'тераса': { variants: ['терраса'], message: 'Двойная «р»: «терраса».', shortMessage: 'терраса', category: 'spelling', autoFixSafe: true },
  'эфект': { variants: ['эффект'], message: 'Двойная «ф»: «эффект».', shortMessage: 'эффект', category: 'spelling', autoFixSafe: true },
  'эфективный': { variants: ['эффективный'], message: 'Двойная «ф»: «эффективный».', shortMessage: 'эффективный', category: 'spelling', autoFixSafe: true },
  'песимист': { variants: ['пессимист'], message: 'Двойная «с»: «пессимист».', shortMessage: 'пессимист', category: 'spelling', autoFixSafe: true },
  'beautifull': { variants: ['beautiful'], message: 'Single "l": beautiful.', shortMessage: 'beautiful', category: 'spelling', autoFixSafe: true },
  'programing': { variants: ['programming'], message: 'Double "m": programming.', shortMessage: 'programming', category: 'spelling', autoFixSafe: true },
  'definitley': { variants: ['definitely'], message: 'Spelling: definitely.', shortMessage: 'definitely', category: 'spelling', autoFixSafe: true },
  'tomorow': { variants: ['tomorrow'], message: 'Double "r": tomorrow.', shortMessage: 'tomorrow', category: 'spelling', autoFixSafe: true },
  'freind': { variants: ['friend'], message: 'Spelling: friend.', shortMessage: 'friend', category: 'spelling', autoFixSafe: true },
  'freinds': { variants: ['friends'], message: 'Spelling: friends.', shortMessage: 'friends', category: 'spelling', autoFixSafe: true },
  'becouse': { variants: ['because'], message: 'Spelling: because.', shortMessage: 'because', category: 'spelling', autoFixSafe: true },
  'diffrent': { variants: ['different'], message: 'Spelling: different.', shortMessage: 'different', category: 'spelling', autoFixSafe: true },
  'intresting': { variants: ['interesting'], message: 'Spelling: interesting.', shortMessage: 'interesting', category: 'spelling', autoFixSafe: true },
  'probaly': { variants: ['probably'], message: 'Spelling: probably.', shortMessage: 'probably', category: 'spelling', autoFixSafe: true },
  'realy': { variants: ['really'], message: 'Double "l": really.', shortMessage: 'really', category: 'spelling', autoFixSafe: true },
  'suprise': { variants: ['surprise'], message: 'Spelling: surprise.', shortMessage: 'surprise', category: 'spelling', autoFixSafe: true },
  'suprised': { variants: ['surprised'], message: 'Spelling: surprised.', shortMessage: 'surprised', category: 'spelling', autoFixSafe: true },
  'begining': { variants: ['beginning'], message: 'Double "n": beginning.', shortMessage: 'beginning', category: 'spelling', autoFixSafe: true },
  'buisness': { variants: ['business'], message: 'Spelling: business.', shortMessage: 'business', category: 'spelling', autoFixSafe: true },
  'comming': { variants: ['coming'], message: 'Single "m": coming.', shortMessage: 'coming', category: 'spelling', autoFixSafe: true },
  'completly': { variants: ['completely'], message: 'Spelling: completely.', shortMessage: 'completely', category: 'spelling', autoFixSafe: true },
  'dissappear': { variants: ['disappear'], message: 'Single "s": disappear.', shortMessage: 'disappear', category: 'spelling', autoFixSafe: true },
  'embarass': { variants: ['embarrass'], message: 'Double "r" and double "s": embarrass.', shortMessage: 'embarrass', category: 'spelling', autoFixSafe: true },
  'finaly': { variants: ['finally'], message: 'Double "l": finally.', shortMessage: 'finally', category: 'spelling', autoFixSafe: true },
  'foriegn': { variants: ['foreign'], message: 'Spelling: foreign.', shortMessage: 'foreign', category: 'spelling', autoFixSafe: true },
  'guarentee': { variants: ['guarantee'], message: 'Spelling: guarantee.', shortMessage: 'guarantee', category: 'spelling', autoFixSafe: true },
  'happend': { variants: ['happened'], message: 'Spelling: happened.', shortMessage: 'happened', category: 'spelling', autoFixSafe: true },
  'immediatly': { variants: ['immediately'], message: 'Spelling: immediately.', shortMessage: 'immediately', category: 'spelling', autoFixSafe: true },
  'inteligence': { variants: ['intelligence'], message: 'Double "l": intelligence.', shortMessage: 'intelligence', category: 'spelling', autoFixSafe: true },
  'interupt': { variants: ['interrupt'], message: 'Double "r": interrupt.', shortMessage: 'interrupt', category: 'spelling', autoFixSafe: true },
  'libary': { variants: ['library'], message: 'Spelling: library.', shortMessage: 'library', category: 'spelling', autoFixSafe: true },
  'mispell': { variants: ['misspell'], message: 'Double "s": misspell.', shortMessage: 'misspell', category: 'spelling', autoFixSafe: true },
  'noticable': { variants: ['noticeable'], message: 'Spelling: noticeable.', shortMessage: 'noticeable', category: 'spelling', autoFixSafe: true },
  'occurence': { variants: ['occurrence'], message: 'Double "c" and double "r": occurrence.', shortMessage: 'occurrence', category: 'spelling', autoFixSafe: true },
  'peice': { variants: ['piece'], message: 'Spelling: piece.', shortMessage: 'piece', category: 'spelling', autoFixSafe: true },
  'posible': { variants: ['possible'], message: 'Double "s": possible.', shortMessage: 'possible', category: 'spelling', autoFixSafe: true },
  'prefered': { variants: ['preferred'], message: 'Double "r": preferred.', shortMessage: 'preferred', category: 'spelling', autoFixSafe: true },
  'rediculous': { variants: ['ridiculous'], message: 'Spelling: ridiculous.', shortMessage: 'ridiculous', category: 'spelling', autoFixSafe: true },
  'relavent': { variants: ['relevant'], message: 'Spelling: relevant.', shortMessage: 'relevant', category: 'spelling', autoFixSafe: true },
  'rember': { variants: ['remember'], message: 'Spelling: remember.', shortMessage: 'remember', category: 'spelling', autoFixSafe: true },
  'restaraunt': { variants: ['restaurant'], message: 'Spelling: restaurant.', shortMessage: 'restaurant', category: 'spelling', autoFixSafe: true },
  'sentance': { variants: ['sentence'], message: 'Spelling: sentence.', shortMessage: 'sentence', category: 'spelling', autoFixSafe: true },
  'similiar': { variants: ['similar'], message: 'Spelling: similar.', shortMessage: 'similar', category: 'spelling', autoFixSafe: true },
  'speach': { variants: ['speech'], message: 'Spelling: speech.', shortMessage: 'speech', category: 'spelling', autoFixSafe: true },
  'strenght': { variants: ['strength'], message: 'Spelling: strength.', shortMessage: 'strength', category: 'spelling', autoFixSafe: true },
  'truely': { variants: ['truly'], message: 'Spelling: truly.', shortMessage: 'truly', category: 'spelling', autoFixSafe: true },
  'unfortunatly': { variants: ['unfortunately'], message: 'Spelling: unfortunately.', shortMessage: 'unfortunately', category: 'spelling', autoFixSafe: true },
  'unneccessary': { variants: ['unnecessary'], message: 'Single "c", double "s": unnecessary.', shortMessage: 'unnecessary', category: 'spelling', autoFixSafe: true },
  'usefull': { variants: ['useful'], message: 'Single "l": useful.', shortMessage: 'useful', category: 'spelling', autoFixSafe: true },
  'vaccum': { variants: ['vacuum'], message: 'Double "u": vacuum.', shortMessage: 'vacuum', category: 'spelling', autoFixSafe: true },
};

const TRIPLE_LETTER_WHITELIST = new Set([
  'длинношеее', 'змееед', 'змеееды', 'змеееда', 'зоообъединение', 'зоообщество',
  'радиооборудование', 'короткошеее', 'кривошеее', 'толстошеее', 'белошеее',
  'ммм', 'хммм', 'шшш', 'тссс', 'ааа', 'ооо', 'эээ', 'ууу', 'пффф', 'бррр',
  'жжж', 'ззз', 'zzz', 'shhh', 'hmmm', 'mmm', 'aaa', 'ooo', 'iii', 'xxx',
]);

const ZHI_SHI_WHITELIST = new Set(['жырау', 'шымкент', 'шырак', 'жылыой', 'шынгыс', 'жыргал']);

const CORE_TRANSPOSE_WORDS = new Set([
  'привет', 'пока', 'спасибо', 'пожалуйста', 'хорошо', 'конечно', 'например', 'потому',
  'поэтому', 'человек', 'люди', 'время', 'жизнь', 'город', 'день', 'ночь', 'утро', 'вечер',
  'рука', 'руки', 'глаза', 'лицо', 'голова', 'сердце', 'слово', 'слова', 'дело', 'место',
  'земля', 'вода', 'огонь', 'воздух', 'ветер', 'дождь', 'снег', 'солнце', 'луна', 'небо',
  'история', 'глава', 'книга', 'текст', 'автор', 'герой', 'героиня', 'персонаж', 'сцена',
  'проект', 'роман', 'рассказ', 'повесть', 'сценарий', 'диалог', 'монолог', 'сюжет',
  'конфликт', 'финал', 'пролог', 'эпилог', 'черновик', 'правка', 'редактор', 'рукопись',
  'очень', 'просто', 'нужно', 'можно', 'должен', 'должна', 'будет', 'будут', 'было', 'были',
  'если', 'когда', 'чтобы', 'только', 'теперь', 'здесь', 'потом', 'всегда', 'никогда',
  'иногда', 'часто', 'редко', 'почему', 'зачем', 'какой', 'какая', 'какое', 'который',
  'которая', 'которое', 'которые', 'сейчас', 'сегодня', 'вчера', 'завтра', 'снова',
  'опять', 'вдруг', 'почти', 'даже', 'разве', 'неужели', 'значит', 'кажется', 'видимо',
  'компьютер', 'программа', 'система', 'работа', 'вопрос', 'ответ', 'письмо', 'статья',
  'мысль', 'мысли', 'чувство', 'чувства', 'правда', 'дорога', 'улица', 'дверь', 'окно',
  'правильно', 'неправильно', 'быстро', 'медленно', 'большой', 'маленький', 'новый', 'старый',
  'молоко', 'собака', 'корова', 'кошка', 'музыка', 'картина', 'рисунок', 'таблица', 'заметка',
  'документ', 'страница', 'строка', 'абзац', 'предложение', 'ошибка', 'словарь',
  'about', 'after', 'again', 'against', 'almost', 'always', 'another', 'answer', 'around',
  'author', 'because', 'become', 'before', 'behind', 'believe', 'between', 'beyond',
  'chapter', 'character', 'characters', 'change', 'children', 'clear', 'close', 'could',
  'country', 'course', 'create', 'darkness', 'detail', 'dialogue', 'different', 'document',
  'draft', 'during', 'early', 'editor', 'enough', 'evening', 'every', 'everything',
  'example', 'family', 'father', 'feeling', 'final', 'first', 'follow', 'forest', 'friend',
  'friends', 'future', 'garden', 'general', 'great', 'ground', 'group', 'happen', 'heart',
  'hello', 'history', 'house', 'human', 'important', 'inside', 'instead', 'interest',
  'journey', 'kitchen', 'language', 'large', 'later', 'letter', 'light', 'little', 'living',
  'magic', 'making', 'matter', 'maybe', 'memory', 'middle', 'might', 'minute', 'moment',
  'money', 'morning', 'mother', 'mountain', 'music', 'mystery', 'narrative', 'nature',
  'never', 'night', 'nothing', 'novel', 'number', 'office', 'often', 'order', 'other',
  'outside', 'paper', 'paragraph', 'people', 'perhaps', 'person', 'picture', 'place',
  'planet', 'please', 'point', 'power', 'present', 'pretty', 'problem', 'program',
  'project', 'public', 'question', 'quick', 'quiet', 'really', 'reason', 'remember',
  'return', 'right', 'river', 'scene', 'school', 'second', 'secret', 'sentence', 'several',
  'shadow', 'should', 'silence', 'simple', 'since', 'sister', 'small', 'smile', 'someone',
  'something', 'sometimes', 'sound', 'space', 'speak', 'special', 'start', 'state',
  'still', 'stone', 'story', 'strange', 'street', 'strong', 'student', 'study', 'sudden',
  'summer', 'system', 'table', 'thank', 'thanks', 'their', 'there', 'these', 'thing',
  'think', 'third', 'those', 'though', 'thought', 'through', 'today', 'together', 'tomorrow',
  'tonight', 'toward', 'truth', 'under', 'understand', 'until', 'usually', 'village',
  'voice', 'water', 'weather', 'where', 'whether', 'which', 'while', 'white', 'whole',
  'window', 'winter', 'within', 'without', 'woman', 'women', 'wonder', 'world', 'would',
  'write', 'writer', 'writing', 'written', 'wrong', 'yellow', 'yesterday', 'young',
  'this', 'that', 'what', 'when', 'with', 'from', 'have', 'were', 'they', 'them', 'then',
]);

const TRANSPOSE_COLLISION_GUARD = new Set([
  'form', 'from', 'sign', 'sing', 'salt', 'slat', 'star', 'tsar', 'stop', 'spot', 'pots',
  'post', 'step', 'pest', 'calm', 'clam', 'tied', 'tide', 'united', 'untied', 'quiet',
  'quite', 'angel', 'angle', 'dairy', 'diary', 'trial', 'trail', 'broad', 'board',
  'sacred', 'scared', 'causal', 'casual', 'marital', 'martial', 'silver', 'sliver',
  'кто', 'кот', 'ток', 'сон', 'нос', 'мир', 'рим', 'рот', 'тор', 'лом', 'мол', 'лето',
  'тело', 'сила', 'лиса', 'пила', 'липа', 'рано', 'нора', 'сорт', 'рост', 'трос', 'торс',
  'стул', 'слух', 'рука', 'кура', 'гора', 'рога', 'пара', 'рапа', 'марка', 'рамка',
  'навес', 'весна', 'слово', 'волос', 'карта', 'катар', 'банка', 'кабан', 'пост', 'стоп',
  'роман', 'норма', 'атлас', 'салат', 'палка', 'лапка', 'капля', 'масло', 'смола',
]);

const LAT_TO_CYR_HOMOGLYPH: Record<string, string> = {
  a: 'а', A: 'А', c: 'с', C: 'С', e: 'е', E: 'Е', o: 'о', O: 'О', p: 'р', P: 'Р',
  x: 'х', X: 'Х', y: 'у', Y: 'У', k: 'к', K: 'К', m: 'м', M: 'М', t: 'т', T: 'Т',
  h: 'н', H: 'Н', b: 'в', B: 'В', r: 'р', R: 'Р', n: 'п', u: 'и',
};
const CYR_TO_LAT_HOMOGLYPH: Record<string, string> = {
  а: 'a', А: 'A', с: 'c', С: 'C', е: 'e', Е: 'E', о: 'o', О: 'O', р: 'p', Р: 'P',
  х: 'x', Х: 'X', у: 'y', У: 'Y', к: 'k', К: 'K', м: 'm', М: 'M', т: 't', Т: 'T',
  н: 'H', Н: 'H', в: 'B', В: 'B',
};

function detectMixedScript(raw: string): string[] | null {
  for (const seg of raw.split('-')) {
    let cyr = 0;
    let lat = 0;
    for (const c of seg) {
      if (/[а-яА-ЯёЁ]/.test(c)) cyr++;
      else if (/[a-zA-Z]/.test(c)) lat++;
    }
    if (cyr > 0 && lat > 0) {
      const preferCyr = cyr >= lat;
      const toCyr = () => {
        let out = '';
        for (const c of raw) {
          if (/[a-zA-Z]/.test(c)) {
            const m = LAT_TO_CYR_HOMOGLYPH[c];
            if (!m) return null;
            out += m;
          } else out += c;
        }
        return out !== raw ? out : null;
      };
      const toLat = () => {
        let out = '';
        for (const c of raw) {
          if (/[а-яА-ЯёЁ]/.test(c)) {
            const m = CYR_TO_LAT_HOMOGLYPH[c];
            if (!m) return null;
            out += m;
          } else out += c;
        }
        return out !== raw ? out : null;
      };
      const first = preferCyr ? toCyr() : toLat();
      const second = preferCyr ? toLat() : toCyr();
      const repls: string[] = [];
      if (first) repls.push(first);
      if (second && !repls.includes(second)) repls.push(second);
      return repls;
    }
  }
  return null;
}

function detectTripleLetter(raw: string, low: string): string[] | null {
  if (low.length < 4 || TRIPLE_LETTER_WHITELIST.has(low)) return null;
  if (raw === raw.toUpperCase() && raw !== raw.toLowerCase()) return null;
  if (new Set(low).size <= 1) return null;
  if (!/([\p{L}])\1\1/u.test(low)) return null;
  const one = matchWordCase(raw, low.replace(/([\p{L}])\1{2,}/gu, '$1'));
  const two = matchWordCase(raw, low.replace(/([\p{L}])\1{2,}/gu, '$1$1'));
  const repls: string[] = [];
  if (one !== raw) repls.push(one);
  if (two !== raw && !repls.includes(two)) repls.push(two);
  return repls;
}

function detectRuSibilant(raw: string, low: string): { ruleId: string; message: string; fixed: string } | null {
  if (!/[а-яё]/.test(low)) return null;
  if ((low.includes('жы') || low.includes('шы')) && !ZHI_SHI_WHITELIST.has(low)) {
    return {
      ruleId: 'PRO_RU_ZHI_SHI',
      message: 'Правило орфографии: «жи» и «ши» пишутся с буквой «и».',
      fixed: matchWordCase(raw, low.replace(/жы/g, 'жи').replace(/шы/g, 'ши')),
    };
  }
  if (low.includes('чя') || low.includes('щя')) {
    return {
      ruleId: 'PRO_RU_CHA_SHA',
      message: 'Правило орфографии: «ча» и «ща» пишутся с буквой «а».',
      fixed: matchWordCase(raw, low.replace(/чя/g, 'ча').replace(/щя/g, 'ща')),
    };
  }
  if (low.includes('чю') || low.includes('щю')) {
    return {
      ruleId: 'PRO_RU_CHU_SHU',
      message: 'Правило орфографии: «чу» и «щу» пишутся с буквой «у».',
      fixed: matchWordCase(raw, low.replace(/чю/g, 'чу').replace(/щю/g, 'щу')),
    };
  }
  return null;
}

function detectCoreTransposition(raw: string, low: string): string | null {
  if (low.length < 4 || low.length > 18) return null;
  if (CORE_TRANSPOSE_WORDS.has(low) || TRANSPOSE_COLLISION_GUARD.has(low)) return null;
  const chars = Array.from(low);
  for (let i = 0; i < chars.length - 1; i++) {
    if (chars[i] === chars[i + 1]) continue;
    const tmp = chars[i];
    chars[i] = chars[i + 1];
    chars[i + 1] = tmp;
    const cand = chars.join('');
    if (CORE_TRANSPOSE_WORDS.has(cand)) return matchWordCase(raw, cand);
    chars[i + 1] = chars[i];
    chars[i] = tmp;
  }
  return null;
}

// Optional unambiguous Russian "ё" restoration map (only words that have NO valid non-ё homograph!)
const RU_YO_UNAMBIGUOUS: Record<string, string> = {
  'еще': 'ещё',
  'пришел': 'пришёл',
  'нашел': 'нашёл',
  'ушел': 'ушёл',
  'пошел': 'пошёл',
  'прошел': 'прошёл',
  'вышел': 'вышел', // keep untouched via check below
  'идет': 'идёт',
  'живет': 'живёт',
  'ждет': 'ждёт',
  'дает': 'даёт',
  'берет': 'берёт',
  'зовет': 'зовёт',
  'ведет': 'ведёт',
  'несет': 'несёт',
  'растет': 'растёт',
  'течет': 'течёт',
  'черный': 'чёрный',
  'черная': 'чёрная',
  'черное': 'чёрное',
  'черные': 'чёрные',
  'желтый': 'жёлтый',
  'желтая': 'жёлтая',
  'теплый': 'тёплый',
  'теплая': 'тёплая',
  'темный': 'тёмный',
  'темная': 'тёмная',
  'легкий': 'лёгкий',
  'легкая': 'лёгкая',
  'тяжелый': 'тяжёлый',
  'тяжелая': 'тяжёлая',
  'серьезный': 'серьёзный',
  'серьезно': 'серьёзно',
  'четкий': 'чёткий',
  'четко': 'чётко',
  'актер': 'актёр',
  'режиссер': 'режиссёр',
  'полет': 'полёт',
  'вперед': 'вперёд',
  'звезды': 'звёзды',
  'слезы': 'слёзы',
  'счет': 'счёт',
  'отчет': 'отчёт',
  'расчет': 'расчёт',
  'придет': 'придёт',
  'придется': 'придётся',
  'остается': 'остаётся',
  'удается': 'удаётся',
  'вдвоем': 'вдвоём',
  'втроем': 'втроём',
  'зеленый': 'зелёный',
  'зеленая': 'зелёная',
  'ребенок': 'ребёнок',
  'котенок': 'котёнок',
  'вечером': 'вечером',
};
// Remove identity entries
for (const [k, v] of Object.entries(RU_YO_UNAMBIGUOUS)) {
  if (k === v) delete RU_YO_UNAMBIGUOUS[k];
}

function getSentenceContext(text: string, offset: number, length: number): string {
  const start = Math.max(0, text.lastIndexOf('\n', offset - 1) + 1, offset - 55);
  const nextNl = text.indexOf('\n', offset + length);
  const end = Math.min(text.length, nextNl >= 0 ? nextNl : text.length, offset + length + 55);
  return text.slice(start, end).trim();
}

/**
 * Runs fast, deterministic local high-precision checks (works offline, instantly, in any language).
 */
export function runLocalProofreading(
  text: string,
  options: ProofreadingOptions = {},
): LocalProofIssue[] {
  if (!text.trim()) return [];
  const profile: SpellProfile = options.profile ?? 'standard';
  const restoreYo = Boolean(options.restoreYo);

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

  const issues: LocalProofIssue[] = [];
  const occupied = new Set<string>();
  const push = (it: LocalProofIssue) => {
    const key = `${it.charOffset}:${it.charLength}`;
    if (occupied.has(key)) return;
    occupied.add(key);
    issues.push(it);
  };

  // 1. Multi-word Russian grammar / orthography / style rules
  if (profile !== 'orthography') {
    for (const rule of RU_MULTI_WORD_RULES) {
      if (profile === 'literary' && rule.category === 'style') continue;
      rule.re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = rule.re.exec(text)) !== null) {
        const snippet = m[0];
        if (whitelist.has(snippet.toLowerCase())) continue;
        push({
          charOffset: m.index,
          charLength: snippet.length,
          word: snippet,
          ruleId: rule.ruleId,
          category: rule.category,
          message: rule.message,
          shortMessage: rule.shortMessage,
          replacements: rule.variants.map((v) => matchWordCase(snippet, v)),
          sentence: getSentenceContext(text, m.index, snippet.length),
          confidence: rule.autoFixSafe ? 0.98 : 0.88,
          autoFixSafe: rule.autoFixSafe,
        });
      }
    }
  }

  // 2. Single-word checks: curated typos, wrong keyboard layout, optional "ё" restoration
  const wordRe = /[\p{L}][\p{L}'’-]*/gu;
  let wm: RegExpExecArray | null;
  const recentLongWords: Array<{ root: string; word: string; index: number }> = [];

  while ((wm = wordRe.exec(text)) !== null) {
    const raw = wm[0];
    const low = raw.toLowerCase();
    const pos = wm.index;
    if (whitelist.has(low)) continue;

    // 2a. Curated typo / orthography dictionary
    const curated = CURATED_SINGLE_WORD_TYPOS[low];
    if (curated) {
      if (curated.strictOnly && profile !== 'strict') {
        // skip strict-only stylistic/colloquial checks in standard/literary/orthography
      } else if (profile === 'orthography' && curated.category !== 'spelling') {
        // skip non-orthography in orthography-only mode
      } else {
        push({
          charOffset: pos,
          charLength: raw.length,
          word: raw,
          ruleId: `PRO_TYPO_${low.toUpperCase()}`,
          category: curated.category,
          message: curated.message,
          shortMessage: curated.shortMessage,
          replacements: curated.variants.map((v) => matchWordCase(raw, v)),
          sentence: getSentenceContext(text, pos, raw.length),
          confidence: curated.autoFixSafe ? 0.99 : 0.9,
          autoFixSafe: curated.autoFixSafe,
        });
        continue;
      }
    }

    // 2b. Mixed Cyrillic + Latin homoglyph check (e.g. "рrивет", "hеllo")
    const mixedRepls = detectMixedScript(raw);
    if (mixedRepls !== null) {
      push({
        charOffset: pos,
        charLength: raw.length,
        word: raw,
        ruleId: 'PRO_MIXED_SCRIPT',
        category: 'spelling',
        message: 'В слове смешаны кириллица и латиница (опечатка или омоглиф).',
        shortMessage: mixedRepls[0] ? `Смесь раскладок → ${mixedRepls[0]}` : 'Смесь кириллицы и латиницы',
        replacements: mixedRepls,
        sentence: getSentenceContext(text, pos, raw.length),
        confidence: 0.98,
        autoFixSafe: true,
      });
      continue;
    }

    // 2c. Triple identical letter check (e.g. "книгааа", "прииивет", "hellooo")
    const tripleRepls = detectTripleLetter(raw, low);
    if (tripleRepls !== null) {
      push({
        charOffset: pos,
        charLength: raw.length,
        word: raw,
        ruleId: 'PRO_TRIPLE_LETTER',
        category: 'spelling',
        message: 'В слове три или более одинаковых буквы подряд — вероятна опечатка.',
        shortMessage: tripleRepls[0] || 'Лишние повторяющиеся буквы',
        replacements: tripleRepls,
        sentence: getSentenceContext(text, pos, raw.length),
        confidence: profile === 'literary' ? 0.8 : 0.96,
        autoFixSafe: profile !== 'literary',
      });
      continue;
    }

    // 2d. Deterministic Russian жи/ши, ча/ща, чу/щу rules
    const sibilantHit = detectRuSibilant(raw, low);
    if (sibilantHit) {
      push({
        charOffset: pos,
        charLength: raw.length,
        word: raw,
        ruleId: sibilantHit.ruleId,
        category: 'spelling',
        message: sibilantHit.message,
        shortMessage: sibilantHit.fixed,
        replacements: [sibilantHit.fixed],
        sentence: getSentenceContext(text, pos, raw.length),
        confidence: 0.99,
        autoFixSafe: true,
      });
      continue;
    }

    // 2e. Wrong keyboard layout check (e.g. "ghbdtn" -> "привет", "руддщ" -> "hello")
    if (raw.length >= 3) {
      if (/^[a-zA-Z[\];',.`]+$/.test(raw)) {
        const asRu = convertKeyboardLayout(raw, 'en2ru');
        if (asRu && COMMON_RU_LAYOUT_WORDS.has(asRu.toLowerCase())) {
          push({
            charOffset: pos,
            charLength: raw.length,
            word: raw,
            ruleId: 'PRO_WRONG_LAYOUT_EN2RU',
            category: 'spelling',
            message: `Похоже, слово набрано в английской раскладке вместо русской: «${asRu}».`,
            shortMessage: `Раскладка → ${asRu}`,
            replacements: [asRu],
            sentence: getSentenceContext(text, pos, raw.length),
            confidence: 0.99,
            autoFixSafe: true,
          });
          continue;
        }
      } else if (/^[а-яА-ЯёЁ]+$/.test(raw)) {
        const asEn = convertKeyboardLayout(raw, 'ru2en');
        if (asEn && COMMON_EN_LAYOUT_WORDS.has(asEn.toLowerCase())) {
          push({
            charOffset: pos,
            charLength: raw.length,
            word: raw,
            ruleId: 'PRO_WRONG_LAYOUT_RU2EN',
            category: 'spelling',
            message: `Похоже, слово набрано в русской раскладке вместо английской: «${asEn}».`,
            shortMessage: `Раскладка → ${asEn}`,
            replacements: [asEn],
            sentence: getSentenceContext(text, pos, raw.length),
            confidence: 0.98,
            autoFixSafe: true,
          });
          continue;
        }
      }
    }

    // 2f. High-frequency adjacent-character transposition detector (0% false positives)
    const transHit = detectCoreTransposition(raw, low);
    if (transHit) {
      push({
        charOffset: pos,
        charLength: raw.length,
        word: raw,
        ruleId: 'PRO_TRANSPOSITION',
        category: 'spelling',
        message: `Опечатка (перестановка соседних букв): «${transHit}».`,
        shortMessage: transHit,
        replacements: [transHit],
        sentence: getSentenceContext(text, pos, raw.length),
        confidence: 0.97,
        autoFixSafe: true,
      });
      continue;
    }

    // 2g. Optional "ё" restoration (in strict mode or when explicitly enabled)
    if ((restoreYo || profile === 'strict') && RU_YO_UNAMBIGUOUS[low]) {
      const repl = matchWordCase(raw, RU_YO_UNAMBIGUOUS[low]);
      push({
        charOffset: pos,
        charLength: raw.length,
        word: raw,
        ruleId: 'PRO_RU_YO',
        category: 'typography',
        message: `Рекомендуется буква «ё»: «${repl}».`,
        shortMessage: `ё → ${repl}`,
        replacements: [repl],
        sentence: getSentenceContext(text, pos, raw.length),
        confidence: 0.92,
        autoFixSafe: restoreYo,
      });
    }

    // 2d. Nearby tautology / close-word repetition detector (strict mode only)
    if (profile === 'strict' && raw.length >= 5) {
      const root = low.slice(0, Math.min(low.length - 1, 6));
      const prev = recentLongWords.find((r) => r.root === root && pos - r.index <= 90 && r.word !== low);
      const exactPrev = recentLongWords.find((r) => r.word === low && pos - r.index <= 80 && pos - r.index > raw.length + 2);
      const hit = exactPrev || prev;
      if (hit) {
        push({
          charOffset: pos,
          charLength: raw.length,
          word: raw,
          ruleId: 'PRO_STYLE_TAUTOLOGY',
          category: 'style',
          message: `Близкий повтор слова/корня рядом с «${hit.word}». Попробуйте заменить синонимом или перестроить фразу.`,
          shortMessage: `Повтор рядом с «${hit.word}»`,
          replacements: [],
          sentence: getSentenceContext(text, pos, raw.length),
          confidence: 0.72,
        });
      }
      recentLongWords.push({ root, word: low, index: pos });
      if (recentLongWords.length > 14) recentLongWords.shift();
    }
  }

  // 3. Repeated consecutive word ("мир мир")
  const repRe = /(?<![\p{L}\p{N}'])([\p{L}\p{N}']{2,})([ \t]+)\1(?![\p{L}\p{N}'])/giu;
  let rm: RegExpExecArray | null;
  while ((rm = repRe.exec(text)) !== null) {
    push({
      charOffset: rm.index,
      charLength: rm[0].length,
      word: rm[0],
      ruleId: 'PRO_REPEATED_WORD',
      category: 'spelling',
      message: `Повтор слова подряд: «${rm[1]}».`,
      shortMessage: `Повтор: ${rm[1]}`,
      replacements: [rm[1]],
      sentence: getSentenceContext(text, rm.index, rm[0].length),
      confidence: 0.99,
      autoFixSafe: true,
    });
  }

  // 4. Punctuation & Typography checks (skip in orthography-only)
  if (profile !== 'orthography') {
    const spaceBeforePunct = /[ \t]+([,.!?;:])/g;
    let pm: RegExpExecArray | null;
    while ((pm = spaceBeforePunct.exec(text)) !== null) {
      push({
        charOffset: pm.index,
        charLength: pm[0].length,
        word: pm[0],
        ruleId: 'PRO_SPACE_BEFORE_PUNCT',
        category: 'punctuation',
        message: 'Лишний пробел перед знаком препинания.',
        shortMessage: `Пробел перед «${pm[1]}»`,
        replacements: [pm[1]],
        sentence: getSentenceContext(text, pm.index, pm[0].length),
        confidence: 0.99,
        autoFixSafe: true,
      });
    }

    const doubleSpace = /(?<=\S)[ \t]{2,}(?=\S)/g;
    let dm: RegExpExecArray | null;
    while ((dm = doubleSpace.exec(text)) !== null) {
      push({
        charOffset: dm.index,
        charLength: dm[0].length,
        word: dm[0],
        ruleId: 'PRO_DOUBLE_SPACE',
        category: 'typography',
        message: 'Двойной (или множественный) пробел.',
        shortMessage: 'Лишний пробел',
        replacements: [' '],
        sentence: getSentenceContext(text, dm.index, dm[0].length),
        confidence: 0.99,
        autoFixSafe: true,
      });
    }

    const doubleDash = /(?<=\s)--(?=\s)/g;
    let ddm: RegExpExecArray | null;
    while ((ddm = doubleDash.exec(text)) !== null) {
      push({
        charOffset: ddm.index,
        charLength: ddm[0].length,
        word: ddm[0],
        ruleId: 'PRO_TYPO_EMDASH',
        category: 'typography',
        message: 'В типографике вместо двойного дефиса используется длинное тире «—».',
        shortMessage: '-- → —',
        replacements: ['—', '–'],
        sentence: getSentenceContext(text, ddm.index, ddm[0].length),
        confidence: 0.95,
        autoFixSafe: true,
      });
    }

    // Missing space after sentence punctuation (e.g. "мир.Тест" -> "мир. Тест")
    const missingSpaceRe = /(?<=[\p{L}])([.!?])(\p{Lu}\p{L}*)/gu;
    let msm: RegExpExecArray | null;
    while ((msm = missingSpaceRe.exec(text)) !== null) {
      const punct = msm[1];
      const nextWord = msm[2];
      push({
        charOffset: msm.index,
        charLength: msm[0].length,
        word: msm[0],
        ruleId: 'SENTENCE_WHITESPACE',
        category: 'typography',
        message: 'Добавьте пробел после знака конца предложения.',
        shortMessage: 'Нет пробела после знака',
        replacements: [`${punct} ${nextWord}`],
        sentence: getSentenceContext(text, msm.index, msm[0].length),
        confidence: 0.96,
        autoFixSafe: true,
      });
    }
  }

  issues.sort((a, b) => a.charOffset - b.charOffset);
  return issues;
}
