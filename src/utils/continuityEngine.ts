import type { Project, Node } from '../types';

function collectProseDocs(nodes: Node[], out: Array<{ node: Node; text: string; title: string }> = []) {
  for (const n of nodes) {
    if (n.kind === 'document') {
      const ext = (n.fileExt || '').toLowerCase();
      const isNonProse =
        n.mediaKind === 'image' ||
        n.mediaKind === 'audio' ||
        n.mediaKind === 'video' ||
        n.mediaKind === 'pdf' ||
        n.mediaKind === 'binary' ||
        n.mediaKind === 'artboard' ||
        ext === 'canvas';
      if (!isNonProse && typeof n.content === 'string' && n.content.trim().length > 0) {
        out.push({ node: n, text: n.content, title: n.title || 'Без названия' });
      }
    }
    if (n.children && n.children.length > 0) {
      collectProseDocs(n.children, out);
    }
  }
  return out;
}

export interface ContinuityPassage {
  docId: string | null; // null when sourced from Story Bible card
  docTitle: string;
  value: string;
  quote: string;
  offset: number;
  length: number;
}

export interface ContinuityIssue {
  id: string;
  kind: 'trait-conflict' | 'timeline-death' | 'name-drift';
  severity: 'high' | 'medium';
  entity: string;
  attribute: string;
  summary: string;
  first: ContinuityPassage;
  second: ContinuityPassage;
}

export interface UncataloguedEntity {
  name: string;
  count: number;
  docCount: number;
  sampleDocId: string;
  sampleDocTitle: string;
  sampleOffset: number;
}

export interface UnusedCanonEntry {
  id: string;
  name: string;
  kind: 'character' | 'place' | 'artifact';
}

export interface EntityChapterPresence {
  id: string;
  name: string;
  kind: 'character' | 'place' | 'artifact';
  color: string;
  totalMentions: number;
  docMentions: Array<{ docId: string; docTitle: string; count: number }>;
}

export interface ContinuityReport {
  issues: ContinuityIssue[];
  uncatalogued: UncataloguedEntity[];
  unusedCanon: UnusedCanonEntry[];
  presence: EntityChapterPresence[];
  scannedDocs: number;
  scannedWords: number;
}

interface TraitGroup {
  canonical: string;
  patterns: RegExp[];
}

function wb(pattern: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, 'iu');
}

const EYE_COLORS: TraitGroup[] = [
  { canonical: 'голубые / синие', patterns: [wb('голуб\\p{L}*|син\\p{L}*|лазур\\p{L}*|blue|azure|sapphire')] },
  { canonical: 'зелёные', patterns: [wb('зел[её]н\\p{L}*|изумруд\\p{L}*|green|emerald')] },
  { canonical: 'карие / коричневые', patterns: [wb('кар\\p{L}*|коричнев\\p{L}*|орехов\\p{L}*|brown|hazel')] },
  { canonical: 'серые', patterns: [wb('сер\\p{L}*|стальн\\p{L}*|gr[ae]y|steel')] },
  { canonical: 'чёрные', patterns: [wb('ч[её]рн\\p{L}*|угольн\\p{L}*|black|onyx|ebony')] },
  { canonical: 'янтарные / жёлтые', patterns: [wb('янтар\\p{L}*|ж[её]лт\\p{L}*|золот\\p{L}*|amber|golden|yellow')] },
  { canonical: 'фиолетовые', patterns: [wb('фиолет\\p{L}*|лилов\\p{L}*|violet|purple')] },
  { canonical: 'красные / алые', patterns: [wb('красн\\p{L}*|ал\\p{L}*|багров\\p{L}*|red|crimson')] },
];

const HAIR_COLORS: TraitGroup[] = [
  { canonical: 'рыжие', patterns: [wb('рыж\\p{L}*|медн\\p{L}*|огненн\\p{L}*|red|ginger|auburn|copper')] },
  { canonical: 'светлые / блондин', patterns: [wb('светл\\p{L}*|блондин\\p{L}*|белокур\\p{L}*|золот\\p{L}*|blond\\p{L}*|fair|golden')] },
  { canonical: 'чёрные / тёмные', patterns: [wb('ч[её]рн\\p{L}*|т[её]мн\\p{L}*|смоль\\p{L}*|брюнет\\p{L}*|воронов\\p{L}*|black|raven|jet')] },
  { canonical: 'каштановые', patterns: [wb('каштан\\p{L}*|коричнев\\p{L}*|шатен\\p{L}*|brown|chestnut|brunette')] },
  { canonical: 'седые / белые', patterns: [wb('сед\\p{L}*|бел\\p{L}*|серебр\\p{L}*|пепельн\\p{L}*|silver|white|gr[ae]y')] },
  { canonical: 'русые', patterns: [wb('рус\\p{L}*|sandy|ash')] },
];

const EYE_CUE = wb('глаз\\p{L}*|взгляд\\p{L}*|радужк\\p{L}*|eyes?|iris');
const HAIR_CUE = wb('волос\\p{L}*|локон\\p{L}*|пряд\\p{L}*|кос[ауы]|шевелюр\\p{L}*|hair|locks?');

const DEATH_VERBS = wb('погиб(?:ла|ли|ло)?|умер(?:ла|ли|ло)?|скончал(?:ся|ась|ись)|был\\s+убит|была\\s+убита|пал\\s+замертво|пала\\s+замертво|испустил(?:а)?\\s+дух|died|was\\s+killed|perished|fell\\s+dead');
const DEATH_NEGATION = wb('не\\s+погиб|не\\s+умер|едва\\s+не|чуть\\s+не|почти|если\\s+бы|мог\\s+бы|могла\\s+бы|думал|боял|снился|приснил|слух|якобы|выжил|not\\s+die|almost\\s+died|nearly\\s+died|would\\s+die|could\\s+die|if\\s+he\\s+died|if\\s+she\\s+died');
const FLASHBACK_CUE = wb('воспоминан\\p{L}*|вспомнил\\p{L}*|флешбэк\\p{L}*|много\\s+лет\\s+назад|в\\s+прошлом|когда-то\\s+давно|тогда,\\s+в|flashback|years\\s+ago|remembered|memory\\s+of|back\\s+when');
const ALIVE_ACTION_VERBS = wb('сказал(?:а)?|ответил(?:а)?|вош[её]л|вошла|подош[её]л|подошла|улыбнул(?:ся|ась)|крикнул(?:а)?|прошептал(?:а)?|взял(?:а)?|посмотрел(?:а)?|said|replied|walked|entered|smiled|whispered|shouted|grabbed|looked');

const STOP_PROPER_WORDS = new Set([
  // Russian sentence starters, pronouns, months, days, generic labels
  'он', 'она', 'они', 'оно', 'мы', 'вы', 'ты', 'его', 'её', 'их', 'это', 'эта', 'эти', 'этот',
  'как', 'что', 'кто', 'где', 'когда', 'почему', 'зачем', 'потом', 'затем', 'теперь', 'сейчас',
  'вдруг', 'тогда', 'здесь', 'там', 'туда', 'сюда', 'даже', 'если', 'хотя', 'пока', 'после',
  'перед', 'между', 'через', 'после', 'всё', 'все', 'весь', 'вся', 'нет', 'да', 'ну', 'вот',
  'так', 'уже', 'ещё', 'еще', 'только', 'очень', 'глава', 'часть', 'сцена', 'акт', 'пролог',
  'эпилог', 'день', 'ночь', 'утро', 'вечер', 'зима', 'весна', 'лето', 'осень', 'январь',
  'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь',
  'ноябрь', 'декабрь', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье',
  // English common capitalized sentence starters
  'the', 'and', 'but', 'for', 'nor', 'yet', 'she', 'his', 'her', 'they', 'them', 'their', 'this',
  'that', 'these', 'those', 'there', 'here', 'when', 'where', 'while', 'what', 'which', 'who',
  'why', 'how', 'then', 'now', 'after', 'before', 'into', 'from', 'with', 'without', 'under',
  'over', 'chapter', 'scene', 'part', 'act', 'prologue', 'epilogue', 'monday', 'tuesday',
  'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'january', 'february', 'march',
  'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
]);

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildNameRegex(name: string): RegExp | null {
  const clean = name.trim();
  if (clean.length < 2) return null;
  // For Cyrillic words >= 4 chars, allow common 1–2 char case inflection suffix on the last word
  const tokens = clean.split(/\s+/);
  const last = tokens[tokens.length - 1];
  const isCyr = /^[А-ЯЁа-яё-]+$/.test(last);
  let pattern = tokens.map(escapeRe).join('\\s+');
  if (isCyr && last.length >= 4) {
    const stem = last.replace(/[аяоеёуюыиь]$/i, '');
    if (stem.length >= 3) {
      const prefix = tokens.slice(0, -1).map(escapeRe).join('\\s+');
      pattern = (prefix ? `${prefix}\\s+` : '') + `${escapeRe(stem)}[а-яё]{0,3}`;
    }
  }
  return new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, 'giu');
}

function splitSentencesWithOffsets(text: string): Array<{ text: string; start: number; end: number }> {
  const out: Array<{ text: string; start: number; end: number }> = [];
  const re = /[^.!?\n]+(?:[.!?]+|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const raw = m[0];
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const lead = raw.indexOf(trimmed);
    out.push({ text: trimmed, start: m.index + lead, end: m.index + lead + trimmed.length });
  }
  return out;
}

function detectTraitColor(sentence: string, cue: RegExp, groups: TraitGroup[]): string | null {
  if (!cue.test(sentence)) return null;
  for (const g of groups) {
    if (g.patterns.some((p) => p.test(sentence))) {
      return g.canonical;
    }
  }
  return null;
}

function damerauDistance1Or2(a: string, b: string): number {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 2) return 3;
  const dp: number[][] = Array.from({ length: la + 1 }, () => new Array(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;
  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[la][lb];
}

function isLikelyRussianInflectionPair(a: string, b: string): boolean {
  const stemA = a.replace(/(ами|ями|ого|его|ому|ему|ыми|ими|ов|ев|ей|ам|ям|ах|ях|ом|ем|ой|ей|а|я|у|ю|е|и|ы|о|ь)$/u, '');
  const stemB = b.replace(/(ами|ями|ого|его|ому|ему|ыми|ими|ов|ев|ей|ам|ям|ах|ях|ом|ем|ой|ей|а|я|у|ю|е|и|ы|о|ь)$/u, '');
  return stemA.length >= 3 && stemA === stemB;
}

function fastWordCount(text: string): number {
  let count = 0;
  let inWord = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    const ws = c === 32 || c === 10 || c === 13 || c === 9 || c === 160;
    if (ws) inWord = false;
    else if (!inWord) { inWord = true; count++; }
  }
  return count;
}

export function analyzeProjectContinuity(project: Project): ContinuityReport {
  const docs = collectProseDocs(project.binder || []);

  let scannedWords = 0;
  for (let i = 0; i < docs.length; i++) {
    scannedWords += fastWordCount(docs[i].text);
  }

  const issues: ContinuityIssue[] = [];
  const unusedCanon: UnusedCanonEntry[] = [];
  const presence: EntityChapterPresence[] = [];

  // 1. Track all known canon entities (characters, places, artifacts)
  const canonNamesLower = new Set<string>();
  const canonStemsLower = new Set<string>();
  const registerCanonName = (raw: string) => {
    const clean = raw.trim().toLowerCase();
    if (!clean) return;
    canonNamesLower.add(clean);
    for (const part of clean.split(/\s+/)) {
      if (part.length >= 3) {
        canonNamesLower.add(part);
        const st = part.replace(/[аяоеёуюыиь]$/i, '');
        if (st.length >= 3) canonStemsLower.add(st);
      }
    }
  };

  for (const ch of project.characters || []) {
    registerCanonName(ch.name);
  }
  for (const pl of project.places || []) registerCanonName(pl.name);
  for (const ar of project.artifacts || []) registerCanonName(ar.name);

  // Lazy sentence cache: only split documents that actually mention a tracked character!
  const sentenceCache = new Array<ReturnType<typeof splitSentencesWithOffsets> | null>(docs.length).fill(null);
  const getDocSentences = (docIdx: number) => {
    let cached = sentenceCache[docIdx];
    if (!cached) {
      cached = splitSentencesWithOffsets(docs[docIdx].text);
      sentenceCache[docIdx] = cached;
    }
    return cached;
  };
  const docLowerCache = new Array<string | null>(docs.length).fill(null);
  const getDocLower = (docIdx: number) => {
    let cached = docLowerCache[docIdx];
    if (cached === null) {
      cached = docs[docIdx].text.toLowerCase();
      docLowerCache[docIdx] = cached;
    }
    return cached;
  };

  // 2. Character trait consistency + post-death check + mention presence
  for (const ch of project.characters || []) {
    const names = [ch.name].map((s) => s.trim()).filter(Boolean);
    const regexes = names.map(buildNameRegex).filter((r): r is RegExp => r !== null);
    if (regexes.length === 0) continue;

    let totalMentions = 0;
    const docMentions: Array<{ docId: string; docTitle: string; count: number }> = [];

    const eyeSightings: ContinuityPassage[] = [];
    const hairSightings: ContinuityPassage[] = [];
    let firstDeath: { docIdx: number; passage: ContinuityPassage } | null = null;
    let aliveAfterDeath: ContinuityPassage | null = null;

    // Seed from Story Bible appearance / notes card
    const bibleText = `${ch.appearance || ''} ${ch.notes || ''}`.trim();
    if (bibleText) {
      const bibleEye = detectTraitColor(bibleText, EYE_CUE, EYE_COLORS);
      if (bibleEye) {
        eyeSightings.push({
          docId: null,
          docTitle: 'Карточка персонажа',
          value: bibleEye,
          quote: bibleText.slice(0, 140),
          offset: 0,
          length: 0,
        });
      }
      const bibleHair = detectTraitColor(bibleText, HAIR_CUE, HAIR_COLORS);
      if (bibleHair) {
        hairSightings.push({
          docId: null,
          docTitle: 'Карточка персонажа',
          value: bibleHair,
          quote: bibleText.slice(0, 140),
          offset: 0,
          length: 0,
        });
      }
    }

    const quickNeedles = names
      .map((n) => {
        const first = n.split(/\s+/)[0]?.toLowerCase() || '';
        return first.length >= 4 ? first.slice(0, first.length - 1) : first;
      })
      .filter((s) => s.length >= 2);

    for (let docIdx = 0; docIdx < docs.length; docIdx++) {
      const doc = docs[docIdx];
      // Fast C++ substring prefilter before splitting document into sentences!
      if (quickNeedles.length > 0) {
        const low = getDocLower(docIdx);
        let maybeHit = false;
        for (let ni = 0; ni < quickNeedles.length; ni++) {
          if (low.indexOf(quickNeedles[ni]) !== -1) { maybeHit = true; break; }
        }
        if (!maybeHit) continue;
      }
      let docCount = 0;
      const isFlashbackDoc = FLASHBACK_CUE.test(doc.title) || FLASHBACK_CUE.test(doc.node.synopsis || '');
      const sentences = getDocSentences(docIdx);

      for (const sent of sentences) {
        let hit = false;
        let hitCount = 0;
        for (const re of regexes) {
          re.lastIndex = 0;
          const matches = sent.text.match(re);
          if (matches && matches.length > 0) {
            hit = true;
            hitCount += matches.length;
          }
        }
        if (!hit) continue;
        docCount += hitCount;

        // Eye & hair color mentions in the same sentence
        const eyeCol = detectTraitColor(sent.text, EYE_CUE, EYE_COLORS);
        if (eyeCol) {
          eyeSightings.push({
            docId: doc.node.id,
            docTitle: doc.title,
            value: eyeCol,
            quote: sent.text.slice(0, 160),
            offset: sent.start,
            length: sent.end - sent.start,
          });
        }
        const hairCol = detectTraitColor(sent.text, HAIR_CUE, HAIR_COLORS);
        if (hairCol) {
          hairSightings.push({
            docId: doc.node.id,
            docTitle: doc.title,
            value: hairCol,
            quote: sent.text.slice(0, 160),
            offset: sent.start,
            length: sent.end - sent.start,
          });
        }

        // Death / post-death tracking
        if (!firstDeath && !isFlashbackDoc && DEATH_VERBS.test(sent.text) && !DEATH_NEGATION.test(sent.text) && !FLASHBACK_CUE.test(sent.text)) {
          firstDeath = {
            docIdx,
            passage: {
              docId: doc.node.id,
              docTitle: doc.title,
              value: 'Погиб / умер',
              quote: sent.text.slice(0, 160),
              offset: sent.start,
              length: sent.end - sent.start,
            },
          };
        } else if (
          firstDeath &&
          !aliveAfterDeath &&
          docIdx > firstDeath.docIdx &&
          !isFlashbackDoc &&
          !FLASHBACK_CUE.test(sent.text) &&
          ALIVE_ACTION_VERBS.test(sent.text)
        ) {
          aliveAfterDeath = {
            docId: doc.node.id,
            docTitle: doc.title,
            value: 'Действует позже в сюжете',
            quote: sent.text.slice(0, 160),
            offset: sent.start,
            length: sent.end - sent.start,
          };
        }
      }

      if (docCount > 0) {
        totalMentions += docCount;
        docMentions.push({ docId: doc.node.id, docTitle: doc.title, count: docCount });
      }
    }

    const emitTraitConflict = (sightings: ContinuityPassage[], attrLabel: string, key: string) => {
      if (sightings.length < 2) return;
      const first = sightings[0];
      const conflict = sightings.find((s) => s.value !== first.value);
      if (!conflict) return;
      issues.push({
        id: `trait:${ch.id}:${key}`,
        kind: 'trait-conflict',
        severity: 'high',
        entity: ch.name,
        attribute: attrLabel,
        summary: `${ch.name}: противоречие в описании (${attrLabel.toLowerCase()}: «${first.value}» vs «${conflict.value}»)`,
        first,
        second: conflict,
      });
    };

    emitTraitConflict(eyeSightings, 'Цвет глаз', 'eyes');
    emitTraitConflict(hairSightings, 'Цвет волос', 'hair');

    if (firstDeath && aliveAfterDeath) {
      issues.push({
        id: `death:${ch.id}`,
        kind: 'timeline-death',
        severity: 'high',
        entity: ch.name,
        attribute: 'Хронология',
        summary: `${ch.name}: персонаж погибает в «${firstDeath.passage.docTitle}», но активно действует позже в «${aliveAfterDeath.docTitle}»`,
        first: firstDeath.passage,
        second: aliveAfterDeath,
      });
    }

    if (totalMentions === 0) {
      unusedCanon.push({ id: ch.id, name: ch.name, kind: 'character' });
    } else {
      presence.push({
        id: ch.id,
        name: ch.name,
        kind: 'character',
        color: ch.color || '#d97706',
        totalMentions,
        docMentions,
      });
    }
  }

  // 3. Places & Artifacts presence + unused check
  const trackSimpleEntities = (
    items: Array<{ id: string; name: string }>,
    kind: 'place' | 'artifact',
    color: string,
  ) => {
    for (const item of items) {
      const re = buildNameRegex(item.name);
      if (!re) continue;
      let total = 0;
      const docMentions: Array<{ docId: string; docTitle: string; count: number }> = [];
      for (const doc of docs) {
        re.lastIndex = 0;
        const m = doc.text.match(re);
        if (m && m.length > 0) {
          total += m.length;
          docMentions.push({ docId: doc.node.id, docTitle: doc.title, count: m.length });
        }
      }
      if (total === 0) unusedCanon.push({ id: item.id, name: item.name, kind });
      else presence.push({ id: item.id, name: item.name, kind, color, totalMentions: total, docMentions });
    }
  };
  trackSimpleEntities(project.places || [], 'place', '#0891b2');
  trackSimpleEntities(project.artifacts || [], 'artifact', '#8b5cf6');

  // 4. Mid-sentence capitalized proper nouns: detect name spelling drift + uncatalogued recurring entities
  const propMap = new Map<
    string,
    { canonical: string; count: number; docs: Set<string>; sampleDocId: string; sampleDocTitle: string; sampleOffset: number; sampleQuote: string }
  >();

  // Only inspect words appearing mid-sentence (preceded by a lowercase letter/comma/dash + space) so sentence-initial regular words are excluded!
  const midSentenceProperRe = /(?:[\p{Ll},;—–-]\s+)(\p{Lu}\p{Ll}{3,})/gu;
  for (const doc of docs) {
    let m: RegExpExecArray | null;
    midSentenceProperRe.lastIndex = 0;
    while ((m = midSentenceProperRe.exec(doc.text)) !== null) {
      const word = m[1];
      const lower = word.toLowerCase();
      if (STOP_PROPER_WORDS.has(lower)) continue;
      const cur = propMap.get(lower);
      if (cur) {
        cur.count++;
        cur.docs.add(doc.node.id);
      } else {
        const wordOffset = m.index + m[0].length - word.length;
        const quoteStart = Math.max(0, wordOffset - 40);
        const quoteEnd = Math.min(doc.text.length, wordOffset + word.length + 50);
        const quote = doc.text.slice(quoteStart, quoteEnd).replace(/\s+/g, ' ').trim();
        propMap.set(lower, {
          canonical: word,
          count: 1,
          docs: new Set([doc.node.id]),
          sampleDocId: doc.node.id,
          sampleDocTitle: doc.title,
          sampleOffset: wordOffset,
          sampleQuote: quote,
        });
      }
    }
  }

  // Name drift (Levenshtein == 1 on proper names >= 5 chars, excluding normal inflection pairs)
  const propList = [...propMap.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 120);
  const flaggedPairs = new Set<string>();
  for (let i = 0; i < propList.length; i++) {
    const [la, a] = propList[i];
    if (la.length < 5) continue;
    for (let j = i + 1; j < propList.length; j++) {
      const [lb, b] = propList[j];
      if (lb.length < 5) continue;
      if (la[0] !== lb[0]) continue;
      if (isLikelyRussianInflectionPair(la, lb)) continue;
      const dist = damerauDistance1Or2(la, lb);
      if (dist === 1) {
        const pairKey = [la, lb].sort().join('::');
        if (flaggedPairs.has(pairKey)) continue;
        flaggedPairs.add(pairKey);
        issues.push({
          id: `drift:${pairKey}`,
          kind: 'name-drift',
          severity: 'medium',
          entity: `${a.canonical} / ${b.canonical}`,
          attribute: 'Написание имени',
          summary: `Возможное расхождение в написании имени: «${a.canonical}» (${a.count}×) и «${b.canonical}» (${b.count}×)`,
          first: {
            docId: a.sampleDocId,
            docTitle: a.sampleDocTitle,
            value: `${a.canonical} (${a.count}×)`,
            quote: a.sampleQuote,
            offset: a.sampleOffset,
            length: a.canonical.length,
          },
          second: {
            docId: b.sampleDocId,
            docTitle: b.sampleDocTitle,
            value: `${b.canonical} (${b.count}×)`,
            quote: b.sampleQuote,
            offset: b.sampleOffset,
            length: b.canonical.length,
          },
        });
      }
    }
  }

  // Uncatalogued recurring names (3+ mentions and not yet in Story Bible)
  const uncatalogued: UncataloguedEntity[] = [];
  for (const [lower, info] of propList) {
    if (info.count < 3) continue;
    const stem = lower.replace(/[аяоеёуюыиь]$/i, '');
    if (canonNamesLower.has(lower) || (stem.length >= 3 && canonStemsLower.has(stem))) continue;
    uncatalogued.push({
      name: info.canonical,
      count: info.count,
      docCount: info.docs.size,
      sampleDocId: info.sampleDocId,
      sampleDocTitle: info.sampleDocTitle,
      sampleOffset: info.sampleOffset,
    });
    if (uncatalogued.length >= 16) break;
  }

  presence.sort((a, b) => b.totalMentions - a.totalMentions);

  return {
    issues,
    uncatalogued,
    unusedCanon,
    presence,
    scannedDocs: docs.length,
    scannedWords,
  };
}
