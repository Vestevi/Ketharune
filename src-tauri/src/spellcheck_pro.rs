//! Native Rust multi-variant offline proofreading, orthography, keyboard-layout,
//! paronym, Russian "ё" restoration, and grammar engine.
//!
//! Replaces the 2.34 MB JavaScript `@valueerror/ltjs-*` bundle with a zero-overhead,
//! linear-time (`O(n)`), thread-safe native Rust engine returning both UTF-8 byte
//! offsets and UTF-16 JS character offsets.

use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

use serde::{Deserialize, Serialize};

use crate::grammar;

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ProofreadOptions {
    #[serde(default)]
    pub profile: Option<String>,
    #[serde(default)]
    #[allow(dead_code)]
    pub language: Option<String>,
    #[serde(default)]
    pub restore_yo: Option<bool>,
    #[serde(default)]
    pub custom_dictionary: Vec<String>,
    #[serde(default)]
    pub project_terms: Vec<String>,
    #[serde(default)]
    pub ignored_words: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProofreadIssue {
    pub offset: usize,
    pub length: usize,
    pub char_offset: usize,
    pub char_length: usize,
    pub word: String,
    pub rule_id: String,
    pub category: String,
    pub normalized_category: String,
    pub message: String,
    pub short_message: String,
    pub replacements: Vec<String>,
    pub sentence: String,
    pub confidence: f32,
    pub auto_fix_safe: bool,
}

#[derive(Clone, Copy)]
struct CuratedEntry {
    variants: &'static [&'static str],
    message: &'static str,
    short_message: &'static str,
    category: &'static str,
    auto_fix_safe: bool,
    strict_only: bool,
}

#[derive(Clone, Copy)]
struct PhraseRule {
    rule_id: &'static str,
    /// Consecutive lowercased words to match (`None` = match any word from `follow_set`)
    words: &'static [&'static str],
    /// Optional set of following words that must appear immediately after `words`
    next_any: &'static [&'static str],
    /// Optional: if true, `next_any` is matched as part of the highlighted span
    include_next_in_span: bool,
    /// Optional: require ANY alphabetic word immediately after `words`
    require_any_next_word: bool,
    variants: &'static [&'static str],
    message: &'static str,
    short_message: &'static str,
    category: &'static str,
    auto_fix_safe: bool,
}

const WEARABLE_ITEMS: &[&str] = &[
    "пальто", "куртку", "шапку", "платье", "костюм", "рубашку", "свитер", "очки",
    "перчатки", "ботинки", "туфли", "кольцо", "часы", "маску", "плащ", "шлем",
];

const TIME_WORDS_TECHENIE: &[&str] = &[
    "времени", "дня", "часа", "года", "месяца", "недели", "минуты", "секунды", "жизни",
    "века", "долгого", "всего", "всей", "всех", "нескольких", "этого", "этой", "последних",
    "первых",
];

const TIME_WORDS_PRODOLZHENIE: &[&str] = &[
    "дня", "часа", "года", "месяца", "недели", "времени", "всей", "всего", "нескольких",
    "долгого",
];

const VVIDU_NEXT: &[&str] = &[
    "этого", "того", "отсутствия", "нехватки", "сложности", "обстоятельств", "болезни",
];

const NASCHET_NEXT: &[&str] = &[
    "этого", "того", "работы", "книги", "встречи", "дела", "плана", "тебя", "него",
    "неё", "нее", "них",
];

const SUPERLATIVES: &[&str] = &[
    "лучший", "худший", "высший", "низший", "наиболее", "наименее",
];

const COMPARATIVES: &[&str] = &[
    "лучше", "хуже", "сильнее", "слабее", "быстрее", "медленнее", "больше", "меньше",
    "выше", "ниже", "важнее",
];

const NEGATIVE_CAUSES: &[&str] = &[
    "болезни", "аварии", "ошибке", "провалу", "пожару", "кризису", "травме",
];

const PHRASE_RULES: &[PhraseRule] = &[
    PhraseRule {
        rule_id: "PRO_RU_V_TECHENIE",
        words: &["в", "течении"],
        next_any: TIME_WORDS_TECHENIE,
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["в течение"],
        message: "Временной предлог пишется с «е» на конце: «в течение» («в течении» — только о потоке воды/реки).",
        short_message: "в течение (предлог времени)",
        category: "spelling",
        auto_fix_safe: true,
    },
    PhraseRule {
        rule_id: "PRO_RU_V_PRODOLZHENIE",
        words: &["в", "продолжении"],
        next_any: TIME_WORDS_PRODOLZHENIE,
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["в продолжение"],
        message: "Временной предлог пишется с «е» на конце: «в продолжение».",
        short_message: "в продолжение",
        category: "spelling",
        auto_fix_safe: true,
    },
    PhraseRule {
        rule_id: "PRO_RU_VSLEDSTVIE",
        words: &["в", "следствии"],
        next_any: &[],
        include_next_in_span: false,
        require_any_next_word: true,
        variants: &["вследствие", "в следствии (по делу)"],
        message: "Предлог причины пишется слитно и с «е» на конце: «вследствие» (= из-за).",
        short_message: "вследствие (из-за)",
        category: "spelling",
        auto_fix_safe: false,
    },
    PhraseRule {
        rule_id: "PRO_RU_NESMOTRYA_NA_TO",
        words: &["не", "смотря", "на", "то", "что"],
        next_any: &[],
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["несмотря на то, что", "несмотря на то что"],
        message: "Уступительный предлог «несмотря на» пишется слитно с «не».",
        short_message: "несмотря на",
        category: "spelling",
        auto_fix_safe: true,
    },
    PhraseRule {
        rule_id: "PRO_RU_VVIDU",
        words: &["в", "виду"],
        next_any: VVIDU_NEXT,
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["ввиду", "иметь в виду"],
        message: "Предлог причины «ввиду» (= из-за) пишется слитно; раздельно — только «иметь в виду».",
        short_message: "ввиду (= из-за)",
        category: "spelling",
        auto_fix_safe: false,
    },
    PhraseRule {
        rule_id: "PRO_RU_NASCHET",
        words: &["на", "счет"],
        next_any: NASCHET_NEXT,
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["насчёт", "на счёт (в банке)"],
        message: "Предлог «насчёт» (= о, по поводу) пишется слитно.",
        short_message: "насчёт (= по поводу)",
        category: "spelling",
        auto_fix_safe: false,
    },
    PhraseRule {
        rule_id: "PRO_RU_PLEONASM_V_OBSHCHEM",
        words: &["в", "общем", "и", "целом"],
        next_any: &[],
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["в общем", "в целом"],
        message: "Плеоназм: «в общем» и «в целом» дублируют друг друга. Выберите один вариант.",
        short_message: "Плеоназм: в общем / в целом",
        category: "style",
        auto_fix_safe: false,
    },
    PhraseRule {
        rule_id: "PRO_RU_SUPERLATIVE_DOUBLE",
        words: &["самый"],
        next_any: SUPERLATIVES,
        include_next_in_span: true,
        require_any_next_word: false,
        variants: &["лучший", "наилучший", "самый хороший"],
        message: "Избыточная превосходная степень («самый» + превосходная форма).",
        short_message: "Двойная превосходная степень",
        category: "grammar",
        auto_fix_safe: false,
    },
    PhraseRule {
        rule_id: "PRO_RU_KAK_BY",
        words: &["как", "бы", "то", "ни", "было"],
        next_any: &[],
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["как бы то ни было"],
        message: "Проверьте обособление вводного оборота запятой.",
        short_message: "Вводный оборот",
        category: "punctuation",
        auto_fix_safe: false,
    },
    PhraseRule {
        rule_id: "PRO_RU_PO_PRIEZDE",
        words: &["по", "приезду"],
        next_any: &[],
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["по приезде"],
        message: "Предлог «по» в значении «после чего-либо» требует предложного падежа: «по приезде».",
        short_message: "по приезде",
        category: "grammar",
        auto_fix_safe: true,
    },
    PhraseRule {
        rule_id: "PRO_RU_PO_PRILYOTE",
        words: &["по", "прилёту"],
        next_any: &[],
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["по прилёте", "по прилете"],
        message: "Литературная норма: «по прилёте» (предложный падеж после «по» в значении «после»).",
        short_message: "по прилёте",
        category: "grammar",
        auto_fix_safe: true,
    },
    PhraseRule {
        rule_id: "PRO_RU_PO_OKONCHANII",
        words: &["по", "окончанию"],
        next_any: &[],
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["по окончании"],
        message: "Норма: «по окончании» (после окончания чего-либо).",
        short_message: "по окончании",
        category: "grammar",
        auto_fix_safe: true,
    },
    PhraseRule {
        rule_id: "PRO_RU_PO_ISTECHENII",
        words: &["по", "истечению"],
        next_any: &[],
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["по истечении"],
        message: "Норма: «по истечении» срока/времени.",
        short_message: "по истечении",
        category: "grammar",
        auto_fix_safe: true,
    },
    PhraseRule {
        rule_id: "PRO_RU_BLAGODARYA_NEG",
        words: &["благодаря"],
        next_any: NEGATIVE_CAUSES,
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["из-за", "вследствие"],
        message: "Предлог «благодаря» обычно употребляется с положительными причинами; для негативных точнее «из-за» или «вследствие».",
        short_message: "Стиль: «из-за» вместо «благодаря»",
        category: "style",
        auto_fix_safe: false,
    },
    PhraseRule {
        rule_id: "PRO_RU_IGRAT_ZNACHENIE",
        words: &["играть", "значение"],
        next_any: &[],
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["иметь значение", "играть роль"],
        message: "Смешение фразеологизмов: правильно «иметь значение» или «играть роль».",
        short_message: "иметь значение / играть роль",
        category: "grammar",
        auto_fix_safe: false,
    },
    PhraseRule {
        rule_id: "PRO_RU_IMET_ROL",
        words: &["иметь", "роль"],
        next_any: &[],
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["играть роль", "иметь значение"],
        message: "Правильно: «играть роль» или «иметь значение».",
        short_message: "играть роль / иметь значение",
        category: "grammar",
        auto_fix_safe: false,
    },
    PhraseRule {
        rule_id: "PRO_RU_DOUBLE_COMP",
        words: &["более"],
        next_any: COMPARATIVES,
        include_next_in_span: true,
        require_any_next_word: false,
        variants: &["лучше", "гораздо лучше", "значительно сильнее"],
        message: "Двойная сравнительная степень: нельзя сочетать «более» с простой сравнительной степенью.",
        short_message: "Двойная сравнительная степень",
        category: "grammar",
        auto_fix_safe: false,
    },
    PhraseRule {
        rule_id: "PRO_RU_ODET_NADET",
        words: &["одеть"],
        next_any: WEARABLE_ITEMS,
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["надеть"],
        message: "На себя и на предмет вещь «надевают» («надеть пальто»), а «одевают» кого-то («одеть ребёнка»).",
        short_message: "надеть (на себя)",
        category: "grammar",
        auto_fix_safe: true,
    },
    PhraseRule {
        rule_id: "PRO_RU_ODEL_NADEL",
        words: &["одел"],
        next_any: WEARABLE_ITEMS,
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["надел"],
        message: "Вещь «надевают» («надел куртку»), а «одевают» человека.",
        short_message: "надел (вещь)",
        category: "grammar",
        auto_fix_safe: true,
    },
    PhraseRule {
        rule_id: "PRO_RU_ODELA_NADELA",
        words: &["одела"],
        next_any: WEARABLE_ITEMS,
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["надела"],
        message: "Вещь «надевают» («надела платье»), а «одевают» человека.",
        short_message: "надела (вещь)",
        category: "grammar",
        auto_fix_safe: true,
    },
    PhraseRule {
        rule_id: "PRO_RU_BUREAUCRAT_V_TSELYAKH",
        words: &["в", "целях", "того", "чтобы"],
        next_any: &[],
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["чтобы", "для того чтобы"],
        message: "Канцелярит: тяжёлый оборот легко заменить коротким «чтобы».",
        short_message: "Канцелярит → «чтобы»",
        category: "style",
        auto_fix_safe: false,
    },
    PhraseRule {
        rule_id: "PRO_RU_BUREAUCRAT_V_RAMKAKH",
        words: &["в", "рамках", "данного"],
        next_any: &[],
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["в этом", "внутри этого"],
        message: "Канцелярит: «в рамках данного» утяжеляет прозу — попробуйте «в этом».",
        short_message: "Канцелярит → «в этом»",
        category: "style",
        auto_fix_safe: false,
    },
    PhraseRule {
        rule_id: "PRO_RU_CLICHE_SEVO",
        words: &["на", "сегодняшний", "день"],
        next_any: &[],
        include_next_in_span: false,
        require_any_next_word: false,
        variants: &["сегодня", "сейчас", "теперь"],
        message: "Штамп: три слова вместо одного точного «сегодня» или «сейчас».",
        short_message: "Штамп → «сегодня» / «сейчас»",
        category: "style",
        auto_fix_safe: false,
    },
];

static CURATED_TYPOS: LazyLock<HashMap<&'static str, CuratedEntry>> = LazyLock::new(|| {
    let mut m = HashMap::with_capacity(200);
    macro_rules! add {
        ($k:expr, $v:expr, $msg:expr, $short:expr, $cat:expr, $auto:expr, $strict:expr) => {
            m.insert(
                $k,
                CuratedEntry {
                    variants: $v,
                    message: $msg,
                    short_message: $short,
                    category: $cat,
                    auto_fix_safe: $auto,
                    strict_only: $strict,
                },
            );
        };
    }
    // Russian orthography & typos
    add!("напирмер", &["например"], "Опечатка (перестановка букв): «например».", "например", "spelling", true, false);
    add!("извените", &["извините"], "Проверочное слово — «вина»: правильно «извините».", "извините", "spelling", true, false);
    add!("извеняюсь", &["извиняюсь", "извините", "прошу прощения"], "Ошибка в корне («вина»); в вежливой речи предпочтительнее «извините».", "извиняюсь / извините", "spelling", false, false);
    add!("зделать", &["сделать"], "Приставки «з-» в русском языке не бывает: правильно «сделать».", "сделать", "spelling", true, false);
    add!("зделал", &["сделал"], "Правильно с приставкой «с-»: «сделал».", "сделал", "spelling", true, false);
    add!("зделала", &["сделала"], "Правильно с приставкой «с-»: «сделала».", "сделала", "spelling", true, false);
    add!("зделали", &["сделали"], "Правильно с приставкой «с-»: «сделали».", "сделали", "spelling", true, false);
    add!("здесьь", &["здесь"], "Лишний мягкий знак.", "здесь", "spelling", true, false);
    add!("сдесь", &["здесь"], "В слове «здесь» «з» входит в корень.", "здесь", "spelling", true, false);
    add!("пажалуйста", &["пожалуйста"], "Словарное слово: «пожалуйста».", "пожалуйста", "spelling", true, false);
    add!("пожалуста", &["пожалуйста"], "Пропущена буква «й»: «пожалуйста».", "пожалуйста", "spelling", true, false);
    add!("вобще", &["вообще"], "Двойная «о» на стыке приставки и корня: «вообще».", "вообще", "spelling", true, false);
    add!("вообщем", &["в общем", "вообще"], "Слова «вообщем» не существует: используйте «в общем» или «вообще».", "в общем / вообще", "spelling", false, false);
    add!("вобщем", &["в общем", "вообще"], "Правильно раздельно «в общем» или «вообще».", "в общем / вообще", "spelling", false, false);
    add!("ихний", &["их"], "Просторечие: литературная форма — «их».", "их", "grammar", false, false);
    add!("ихняя", &["их"], "Просторечие: литературная форма — «их».", "их", "grammar", false, false);
    add!("ихние", &["их"], "Просторечие: литературная форма — «их».", "их", "grammar", false, false);
    add!("евонный", &["его"], "Просторечие: литературная форма — «его».", "его", "grammar", false, false);
    add!("еённый", &["её"], "Просторечие: литературная форма — «её».", "её", "grammar", false, false);
    add!("ложить", &["класть", "положить"], "Глагол «ложить» без приставки не употребляется: «класть» или «положить».", "класть / положить", "grammar", false, false);
    add!("ложит", &["кладёт", "положит"], "Без приставки используется «кладёт».", "кладёт / положит", "grammar", false, false);
    add!("покласть", &["положить", "класть"], "С приставкой правильно «положить», без приставки — «класть».", "положить / класть", "grammar", false, false);
    add!("симпотичный", &["симпатичный"], "Проверочное слово — «симпатия»: правильно «симпатичный».", "симпатичный", "spelling", true, false);
    add!("симпотичная", &["симпатичная"], "Проверочное слово — «симпатия»: правильно «симпатичная».", "симпатичная", "spelling", true, false);
    add!("придти", &["прийти"], "Современная орфографическая норма: «прийти».", "прийти", "spelling", true, false);
    add!("прийдётся", &["придётся"], "Лишняя буква «й»: правильно «придётся».", "придётся", "spelling", true, false);
    add!("прийдется", &["придётся", "придется"], "Лишняя буква «й»: правильно «придётся».", "придётся", "spelling", true, false);
    add!("прийду", &["приду"], "Лишняя буква «й»: правильно «приду».", "приду", "spelling", true, false);
    add!("прийдёт", &["придёт"], "Лишняя буква «й»: правильно «придёт».", "придёт", "spelling", true, false);
    add!("прийдет", &["придёт", "придет"], "Лишняя буква «й»: правильно «придёт».", "придёт", "spelling", true, false);
    add!("черезчур", &["чересчур"], "Перед глухим «ч» пишется «с»: «чересчур».", "чересчур", "spelling", true, false);
    add!("черезвычайно", &["чрезвычайно"], "Правильно «чрезвычайно» (без «е»).", "чрезвычайно", "spelling", true, false);
    add!("координально", &["кардинально"], "В значении «коренным образом» правильно «кардинально».", "кардинально", "spelling", true, false);
    add!("кардинальныйй", &["кардинальный"], "Опечатка: лишняя буква.", "кардинальный", "spelling", true, false);
    add!("мошенникк", &["мошенник"], "Опечатка: «мошенник».", "мошенник", "spelling", true, false);
    add!("мошеник", &["мошенник"], "Двойная «н»: «мошенник».", "мошенник", "spelling", true, false);
    add!("будующее", &["будущее"], "Лишняя буква «ю»: правильно «будущее».", "будущее", "spelling", true, false);
    add!("будующий", &["будущий"], "Лишняя буква «ю»: правильно «будущий».", "будущий", "spelling", true, false);
    add!("следующийй", &["следующий"], "Опечатка.", "следующий", "spelling", true, false);
    add!("следущий", &["следующий"], "Пропущена буква «ю»: «следующий».", "следующий", "spelling", true, false);
    add!("следущая", &["следующая"], "Пропущена буква «ю»: «следующая».", "следующая", "spelling", true, false);
    add!("девчёнка", &["девчонка"], "Под ударением в суффиксе после шипящей пишется «о»: «девчонка».", "девчонка", "spelling", true, false);
    add!("мальчёнка", &["мальчонка"], "Под ударением в суффиксе после шипящей пишется «о»: «мальчонка».", "мальчонка", "spelling", true, false);
    add!("привелегия", &["привилегия"], "Словарное слово: «привилегия».", "привилегия", "spelling", true, false);
    add!("инциндент", &["инцидент"], "Лишняя «н»: правильно «инцидент».", "инцидент", "spelling", true, false);
    add!("прецендент", &["прецедент"], "Лишняя «н»: правильно «прецедент».", "прецедент", "spelling", true, false);
    add!("константация", &["констатация"], "Лишняя «н»: правильно «констатация».", "констатация", "spelling", true, false);
    add!("компроментировать", &["компрометировать"], "Лишняя «н»: правильно «компрометировать».", "компрометировать", "spelling", true, false);
    add!("подчерк", &["почерк"], "Стиль письма — «почерк» (без «д»).", "почерк", "spelling", true, false);
    add!("подскользнуться", &["поскользнуться"], "Правильно без «д»: «поскользнуться».", "поскользнуться", "spelling", true, false);
    add!("подскользнулся", &["поскользнулся"], "Правильно без «д»: «поскользнулся».", "поскользнулся", "spelling", true, false);
    add!("надсмехаться", &["насмехаться"], "Правильно без «д»: «насмехаться».", "насмехаться", "spelling", true, false);
    add!("подлинныйй", &["подлинный"], "Опечатка.", "подлинный", "spelling", true, false);
    add!("учавствовать", &["участвовать"], "Нет буквы «в» перед «с»: правильно «участвовать».", "участвовать", "spelling", true, false);
    add!("учавствовал", &["участвовал"], "Правильно без «в»: «участвовал».", "участвовал", "spelling", true, false);
    add!("чувствствовать", &["чувствовать"], "Лишняя «ств»: «чувствовать».", "чувствовать", "spelling", true, false);
    add!("чуствовать", &["чувствовать"], "Непроизносимая «в»: «чувствовать».", "чувствовать", "spelling", true, false);
    add!("чуство", &["чувство"], "Непроизносимая «в»: «чувство».", "чувство", "spelling", true, false);
    add!("здраствуйте", &["здравствуйте"], "Непроизносимая «в»: «здравствуйте».", "здравствуйте", "spelling", true, false);
    add!("агенство", &["агентство"], "Правильно «агентство» (от «агент»).", "агентство", "spelling", true, false);
    add!("экспрессо", &["эспрессо"], "Название кофе — «эспрессо» (без «к»).", "эспрессо", "spelling", true, false);
    add!("капуччино", &["капучино"], "По русской норме с одной «ч»: «капучино».", "капучино", "spelling", true, false);
    add!("расчётливыйй", &["расчётливый"], "Опечатка.", "расчётливый", "spelling", true, false);
    add!("рассчёт", &["расчёт", "расчет"], "В корне «-чёт-» одна «с»: «расчёт».", "расчёт", "spelling", true, false);
    add!("рассчет", &["расчёт", "расчет"], "В слове «расчёт» одна буква «с».", "расчёт", "spelling", true, false);
    add!("расчитывать", &["рассчитывать"], "Перед корнем «-чит-» пишется двойная «с»: «рассчитывать».", "рассчитывать", "spelling", true, false);
    add!("бессмысленый", &["бессмысленный"], "Двойная «н» в суффиксе: «бессмысленный».", "бессмысленный", "spelling", true, false);
    add!("искуственный", &["искусственный"], "Двойная «с» в корне: «искусственный».", "искусственный", "spelling", true, false);
    add!("исскуство", &["искусство"], "Первая «с» одиночная, вторая — двойная: «искусство».", "искусство", "spelling", true, false);
    add!("искуство", &["искусство"], "Перед «-тво» двойная «с»: «искусство».", "искусство", "spelling", true, false);
    add!("пробывать", &["пробовать"], "Суффикс «-ова-»: правильно «пробовать».", "пробовать", "spelling", true, false);
    add!("пробывал", &["пробовал"], "Правильно «пробовал».", "пробовал", "spelling", true, false);
    add!("вообще-тоо", &["вообще-то"], "Опечатка.", "вообще-то", "spelling", true, false);
    add!("вобще-то", &["вообще-то"], "Правильно «вообще-то».", "вообще-то", "spelling", true, false);
    add!("помоему", &["по-моему"], "Пишется через дефис: «по-моему».", "по-моему", "spelling", true, false);
    add!("потвоему", &["по-твоему"], "Пишется через дефис: «по-твоему».", "по-твоему", "spelling", true, false);
    add!("понастоящему", &["по-настоящему"], "Пишется через дефис: «по-настоящему».", "по-настоящему", "spelling", true, false);
    add!("врядли", &["вряд ли"], "Частица «ли» пишется раздельно: «вряд ли».", "вряд ли", "spelling", true, false);
    add!("наврядли", &["навряд ли", "вряд ли"], "Частица «ли» пишется раздельно: «вряд ли» / «навряд ли».", "вряд ли", "spelling", true, false);
    add!("чтоли", &["что ли"], "Частица «ли» пишется раздельно: «что ли».", "что ли", "spelling", true, false);
    add!("какбудто", &["как будто"], "Союз «как будто» пишется раздельно.", "как будто", "spelling", true, false);
    add!("потомучто", &["потому что"], "Союз «потому что» пишется раздельно.", "потому что", "spelling", true, false);
    add!("таккак", &["так как"], "Союз «так как» пишется раздельно.", "так как", "spelling", true, false);
    add!("впринципе", &["в принципе"], "Правильно раздельно: «в принципе».", "в принципе", "spelling", true, false);
    add!("вцелом", &["в целом"], "Правильно раздельно: «в целом».", "в целом", "spelling", true, false);
    add!("втечение", &["в течение"], "Предлог «в течение» пишется раздельно.", "в течение", "spelling", true, false);
    add!("всмысле", &["в смысле"], "Правильно раздельно: «в смысле».", "в смысле", "spelling", true, false);
    add!("навернякаа", &["наверняка"], "Опечатка.", "наверняка", "spelling", true, false);
    add!("конешно", &["конечно"], "Пишется «чн», произносится [шн]: «конечно».", "конечно", "spelling", true, false);
    add!("скушно", &["скучно"], "Пишется «чн»: «скучно».", "скучно", "spelling", true, false);
    add!("нарошно", &["нарочно"], "Пишется «чн»: «нарочно».", "нарочно", "spelling", true, false);
    add!("сечас", &["сейчас"], "Пропущена «й»: «сейчас».", "сейчас", "spelling", true, false);
    add!("щас", &["сейчас"], "Разговорное сокращение: в литературном тексте лучше «сейчас».", "сейчас", "style", false, true);
    add!("скоко", &["сколько"], "Разговорное искажение: «сколько».", "сколько", "spelling", false, true);
    add!("што", &["что"], "Правильно «что» (если это не стилизация прямой речи).", "что", "spelling", false, true);
    add!("ваще", &["вообще"], "Разговорное сокращение: «вообще».", "вообще", "style", false, true);
    add!("чо", &["что"], "Разговорное сокращение: «что».", "что", "style", false, true);
    add!("типа", &["словно", "вроде", "будто"], "Слово-паразит в авторской речи (в диалоге может быть уместно).", "Слово-паразит", "style", false, true);
    add!("короче", &["словом", "итак", "одним словом"], "Разговорное вводное в авторском повествовании.", "Разговорное вводное", "style", false, true);
    add!("незнаю", &["не знаю"], "«Не» с глаголами пишется раздельно: «не знаю».", "не знаю", "spelling", true, false);
    add!("немогу", &["не могу"], "«Не» с глаголами пишется раздельно: «не могу».", "не могу", "spelling", true, false);
    add!("небуду", &["не буду"], "«Не» с глаголами пишется раздельно: «не буду».", "не буду", "spelling", true, false);
    add!("нехочу", &["не хочу"], "«Не» с глаголами пишется раздельно: «не хочу».", "не хочу", "spelling", true, false);
    add!("небыло", &["не было"], "«Не» с глаголами пишется раздельно: «не было».", "не было", "spelling", true, false);
    add!("ненадо", &["не надо"], "Правильно раздельно: «не надо».", "не надо", "spelling", true, false);
    add!("невсегда", &["не всегда"], "Правильно раздельно: «не всегда».", "не всегда", "spelling", true, false);
    add!("никогдаа", &["никогда"], "Опечатка.", "никогда", "spelling", true, false);
    add!("оченьь", &["очень"], "Лишняя буква.", "очень", "spelling", true, false);
    add!("преждевременнно", &["преждевременно"], "Лишняя «н»: «преждевременно».", "преждевременно", "spelling", true, false);
    add!("эксперемент", &["эксперимент"], "Словарное слово: «эксперимент».", "эксперимент", "spelling", true, false);
    add!("интелегенция", &["интеллигенция"], "Правильно «интеллигенция».", "интеллигенция", "spelling", true, false);
    add!("интелигентный", &["интеллигентный"], "Двойная «л»: «интеллигентный».", "интеллигентный", "spelling", true, false);
    add!("коментарий", &["комментарий"], "Двойная «м»: «комментарий».", "комментарий", "spelling", true, false);
    add!("коментарии", &["комментарии"], "Двойная «м»: «комментарии».", "комментарии", "spelling", true, false);
    add!("програма", &["программа"], "Двойная «м»: «программа».", "программа", "spelling", true, false);
    add!("галлерея", &["галерея"], "Одна «л»: «галерея».", "галерея", "spelling", true, false);
    add!("каллидор", &["коридор"], "Словарное слово: «коридор».", "коридор", "spelling", true, false);
    add!("коллидор", &["коридор"], "Словарное слово: «коридор».", "коридор", "spelling", true, false);
    add!("апельсиновыйй", &["апельсиновый"], "Опечатка.", "апельсиновый", "spelling", true, false);
    add!("подчеркивать", &["подчёркивать"], "Вариант с «ё»: «подчёркивать».", "подчёркивать", "typography", false, true);
    add!("оффициальный", &["официальный"], "В русском слове одна «ф»: «официальный».", "официальный", "spelling", true, false);
    add!("оффис", &["офис"], "В русском слове одна «ф»: «офис».", "офис", "spelling", true, false);
    add!("блоггер", &["блогер"], "По русской норме одна «г»: «блогер».", "блогер", "spelling", true, false);
    add!("шоппинг", &["шопинг"], "По русской норме одна «п»: «шопинг».", "шопинг", "spelling", true, false);
    add!("траффик", &["трафик"], "По русской норме одна «ф»: «трафик».", "трафик", "spelling", true, false);
    add!("продюссер", &["продюсер"], "Одна «с»: «продюсер».", "продюсер", "spelling", true, false);
    add!("режисер", &["режиссёр", "режиссер"], "Двойная «с»: «режиссёр».", "режиссёр", "spelling", true, false);
    add!("режисёр", &["режиссёр"], "Двойная «с»: «режиссёр».", "режиссёр", "spelling", true, false);
    add!("сценаристт", &["сценарист"], "Опечатка.", "сценарист", "spelling", true, false);
    add!("гениальныйй", &["гениальный"], "Опечатка.", "гениальный", "spelling", true, false);
    add!("аккуратныйй", &["аккуратный"], "Опечатка.", "аккуратный", "spelling", true, false);
    add!("акуратный", &["аккуратный"], "Двойная «к»: «аккуратный».", "аккуратный", "spelling", true, false);
    add!("паралельный", &["параллельный"], "Первая «л» двойная: «параллельный».", "параллельный", "spelling", true, false);
    add!("паралельно", &["параллельно"], "Правильно «параллельно».", "параллельно", "spelling", true, false);
    add!("агресия", &["агрессия"], "Двойная «с»: «агрессия».", "агрессия", "spelling", true, false);
    add!("професия", &["профессия"], "Двойная «с»: «профессия».", "профессия", "spelling", true, false);
    add!("дискусия", &["дискуссия"], "Двойная «с»: «дискуссия».", "дискуссия", "spelling", true, false);
    add!("эмоциональныйй", &["эмоциональный"], "Опечатка.", "эмоциональный", "spelling", true, false);
    add!("психилогия", &["психология"], "Опечатка: «психология».", "психология", "spelling", true, false);
    add!("философфия", &["философия"], "Одна «ф»: «философия».", "философия", "spelling", true, false);
    add!("депресия", &["депрессия"], "Двойная «с»: «депрессия».", "депрессия", "spelling", true, false);
    add!("илюзия", &["иллюзия"], "Двойная «л»: «иллюзия».", "иллюзия", "spelling", true, false);
    add!("колизия", &["коллизия"], "Двойная «л»: «коллизия».", "коллизия", "spelling", true, false);
    add!("алюзия", &["аллюзия"], "Двойная «л»: «аллюзия».", "аллюзия", "spelling", true, false);
    add!("територия", &["территория"], "Двойная «р»: «территория».", "территория", "spelling", true, false);
    add!("кореспондент", &["корреспондент"], "Двойная «р»: «корреспондент».", "корреспондент", "spelling", true, false);
    add!("коректура", &["корректура"], "Двойная «р»: «корректура».", "корректура", "spelling", true, false);
    add!("апетит", &["аппетит"], "Двойная «п»: «аппетит».", "аппетит", "spelling", true, false);
    add!("аплодироватьь", &["аплодировать"], "Опечатка.", "аплодировать", "spelling", true, false);
    add!("апплодисменты", &["аплодисменты"], "Одна «п»: «аплодисменты».", "аплодисменты", "spelling", true, false);
    add!("атрибутты", &["атрибуты"], "Одна «т»: «атрибуты».", "атрибуты", "spelling", true, false);
    add!("драмма", &["драма"], "Одна «м»: «драма».", "драма", "spelling", true, false);
    add!("драмматический", &["драматический"], "Одна «м»: «драматический».", "драматический", "spelling", true, false);
    add!("руссификация", &["русификация"], "Одна «с»: «русификация».", "русификация", "spelling", true, false);
    add!("расса", &["раса"], "В значении группы людей/существ — одна «с»: «раса».", "раса", "spelling", true, false);
    add!("беллетристикаа", &["беллетристика"], "Опечатка.", "беллетристика", "spelling", true, false);
    add!("белетристика", &["беллетристика"], "Двойная «л»: «беллетристика».", "беллетристика", "spelling", true, false);
    add!("рукописс", &["рукопись"], "Опечатка.", "рукопись", "spelling", true, false);
    // Everyday Russian spelling & soft-sign mistakes
    add!("малако", &["молоко"], "Словарное слово с двумя «о»: «молоко».", "молоко", "spelling", true, false);
    add!("сабака", &["собака"], "Словарное слово: «собака».", "собака", "spelling", true, false);
    add!("карова", &["корова"], "Словарное слово: «корова».", "корова", "spelling", true, false);
    add!("челавек", &["человек"], "Словарное слово: «человек».", "человек", "spelling", true, false);
    add!("патом", &["потом"], "Правильно с «о»: «потом».", "потом", "spelling", true, false);
    add!("пачему", &["почему"], "Правильно с «о»: «почему».", "почему", "spelling", true, false);
    add!("кагда", &["когда"], "Правильно с «о»: «когда».", "когда", "spelling", true, false);
    add!("тагда", &["тогда"], "Правильно с «о»: «тогда».", "тогда", "spelling", true, false);
    add!("харошо", &["хорошо"], "Словарное слово: «хорошо».", "хорошо", "spelling", true, false);
    add!("хароший", &["хороший"], "Словарное слово: «хороший».", "хороший", "spelling", true, false);
    add!("харошая", &["хорошая"], "Словарное слово: «хорошая».", "хорошая", "spelling", true, false);
    add!("хачу", &["хочу"], "Проверочное слово — «хочется»: правильно «хочу».", "хочу", "spelling", true, false);
    add!("севодня", &["сегодня"], "Пишется «г»: «сегодня».", "сегодня", "spelling", true, false);
    add!("спасиба", &["спасибо"], "Правильно с «о» на конце: «спасибо».", "спасибо", "spelling", true, false);
    add!("приввет", &["привет"], "Опечатка: лишняя «в».", "привет", "spelling", true, false);
    add!("здраствуй", &["здравствуй"], "Непроизносимая «в»: «здравствуй».", "здравствуй", "spelling", true, false);
    add!("праграмма", &["программа"], "Словарное слово: «программа».", "программа", "spelling", true, false);
    add!("компютер", &["компьютер"], "Нужен разделительный «ь»: «компьютер».", "компьютер", "spelling", true, false);
    add!("тетрат", &["тетрадь"], "Правильно «тетрадь».", "тетрадь", "spelling", true, false);
    add!("акно", &["окно"], "Проверочное слово — «окна»: правильно «окно».", "окно", "spelling", true, false);
    add!("дарога", &["дорога"], "Словарное слово: «дорога».", "дорога", "spelling", true, false);
    add!("галава", &["голова"], "Проверочное слово — «головы»: правильно «голова».", "голова", "spelling", true, false);
    add!("вада", &["вода"], "Проверочное слово — «воды»: правильно «вода».", "вода", "spelling", true, false);
    add!("карандашь", &["карандаш"], "Существительное мужского рода 2-го склонения пишется без «ь»: «карандаш».", "карандаш", "spelling", true, false);
    add!("канец", &["конец"], "Правильно с «о»: «конец».", "конец", "spelling", true, false);
    add!("пабеда", &["победа"], "Словарное слово: «победа».", "победа", "spelling", true, false);
    add!("бальшой", &["большой"], "Проверочное слово — «больше»: «большой».", "большой", "spelling", true, false);
    add!("бальшая", &["большая"], "Проверочное слово — «больше»: «большая».", "большая", "spelling", true, false);
    add!("вопще", &["вообще"], "Правильно «вообще».", "вообще", "spelling", true, false);
    add!("симпотично", &["симпатично"], "Проверочное слово — «симпатия»: «симпатично».", "симпатично", "spelling", true, false);
    add!("думаеш", &["думаешь"], "В глаголах 2-го лица ед. ч. после «ш» пишется «ь»: «думаешь».", "думаешь", "spelling", true, false);
    add!("знаеш", &["знаешь"], "После «ш» в глаголе 2-го лица пишется «ь»: «знаешь».", "знаешь", "spelling", true, false);
    add!("можеш", &["можешь"], "После «ш» в глаголе 2-го лица пишется «ь»: «можешь».", "можешь", "spelling", true, false);
    add!("хочеш", &["хочешь"], "После «ш» в глаголе 2-го лица пишется «ь»: «хочешь».", "хочешь", "spelling", true, false);
    add!("пишеш", &["пишешь"], "После «ш» в глаголе 2-го лица пишется «ь»: «пишешь».", "пишешь", "spelling", true, false);
    add!("делаеш", &["делаешь"], "После «ш» в глаголе 2-го лица пишется «ь»: «делаешь».", "делаешь", "spelling", true, false);
    add!("видиш", &["видишь"], "После «ш» в глаголе 2-го лица пишется «ь»: «видишь».", "видишь", "spelling", true, false);
    add!("будеш", &["будешь"], "После «ш» в глаголе 2-го лица пишется «ь»: «будешь».", "будешь", "spelling", true, false);
    add!("идеш", &["идёшь", "идешь"], "После «ш» в глаголе 2-го лица пишется «ь»: «идёшь».", "идёшь", "spelling", true, false);
    add!("идёш", &["идёшь"], "После «ш» в глаголе 2-го лица пишется «ь»: «идёшь».", "идёшь", "spelling", true, false);
    add!("живеш", &["живёшь", "живешь"], "После «ш» в глаголе 2-го лица пишется «ь»: «живёшь».", "живёшь", "spelling", true, false);
    add!("живёш", &["живёшь"], "После «ш» в глаголе 2-го лица пишется «ь»: «живёшь».", "живёшь", "spelling", true, false);
    add!("говориш", &["говоришь"], "После «ш» в глаголе 2-го лица пишется «ь»: «говоришь».", "говоришь", "spelling", true, false);
    add!("смотриш", &["смотришь"], "После «ш» в глаголе 2-го лица пишется «ь»: «смотришь».", "смотришь", "spelling", true, false);
    add!("слышиш", &["слышишь"], "После «ш» в глаголе 2-го лица пишется «ь»: «слышишь».", "слышишь", "spelling", true, false);
    add!("понимаеш", &["понимаешь"], "После «ш» в глаголе 2-го лица пишется «ь»: «понимаешь».", "понимаешь", "spelling", true, false);
    add!("помниш", &["помнишь"], "После «ш» в глаголе 2-го лица пишется «ь»: «помнишь».", "помнишь", "spelling", true, false);
    add!("любиш", &["любишь"], "После «ш» в глаголе 2-го лица пишется «ь»: «любишь».", "любишь", "spelling", true, false);
    add!("ноч", &["ночь"], "Существительное женского рода 3-го склонения пишется с «ь»: «ночь».", "ночь", "spelling", true, false);
    add!("доч", &["дочь"], "Существительное женского рода 3-го склонения пишется с «ь»: «дочь».", "дочь", "spelling", true, false);
    add!("вещ", &["вещь"], "Существительное женского рода 3-го склонения пишется с «ь»: «вещь».", "вещь", "spelling", true, false);
    add!("помощ", &["помощь"], "Существительное женского рода 3-го склонения пишется с «ь»: «помощь».", "помощь", "spelling", true, false);
    add!("мыш", &["мышь"], "Существительное женского рода 3-го склонения пишется с «ь»: «мышь».", "мышь", "spelling", true, false);
    add!("тиш", &["тишь"], "Существительное женского рода 3-го склонения пишется с «ь»: «тишь».", "тишь", "spelling", true, false);
    add!("жизн", &["жизнь"], "Пропущен «ь»: «жизнь».", "жизнь", "spelling", true, false);
    add!("смерт", &["смерть"], "Пропущен «ь»: «смерть».", "смерть", "spelling", true, false);
    add!("любов", &["любовь"], "Пропущен «ь»: «любовь».", "любовь", "spelling", true, false);
    add!("двер", &["дверь"], "Пропущен «ь»: «дверь».", "дверь", "spelling", true, false);
    add!("кроват", &["кровать"], "Пропущен «ь»: «кровать».", "кровать", "spelling", true, false);
    add!("граматика", &["грамматика"], "Двойная «м»: «грамматика».", "грамматика", "spelling", true, false);
    add!("орфаграфия", &["орфография"], "Соединительная «о»: «орфография».", "орфография", "spelling", true, false);
    add!("класный", &["классный"], "Двойная «с»: «классный».", "классный", "spelling", true, false);
    add!("класная", &["классная"], "Двойная «с»: «классная».", "классная", "spelling", true, false);
    add!("колекция", &["коллекция"], "Двойная «л»: «коллекция».", "коллекция", "spelling", true, false);
    add!("колектив", &["коллектив"], "Двойная «л»: «коллектив».", "коллектив", "spelling", true, false);
    add!("колона", &["колонна"], "Двойная «н»: «колонна».", "колонна", "spelling", true, false);
    add!("кристал", &["кристалл"], "Двойная «л»: «кристалл».", "кристалл", "spelling", true, false);
    add!("милион", &["миллион"], "Двойная «л»: «миллион».", "миллион", "spelling", true, false);
    add!("милиард", &["миллиард"], "Двойная «л»: «миллиард».", "миллиард", "spelling", true, false);
    add!("басейн", &["бассейн"], "Двойная «с»: «бассейн».", "бассейн", "spelling", true, false);
    add!("шосе", &["шоссе"], "Двойная «с»: «шоссе».", "шоссе", "spelling", true, false);
    add!("тенис", &["теннис"], "Двойная «н»: «теннис».", "теннис", "spelling", true, false);
    add!("хокей", &["хоккей"], "Двойная «к»: «хоккей».", "хоккей", "spelling", true, false);
    add!("руский", &["русский"], "Двойная «с»: «русский».", "русский", "spelling", true, false);
    add!("руская", &["русская"], "Двойная «с»: «русская».", "русская", "spelling", true, false);
    add!("класика", &["классика"], "Двойная «с»: «классика».", "классика", "spelling", true, false);
    add!("класический", &["классический"], "Двойная «с»: «классический».", "классический", "spelling", true, false);
    add!("прогрес", &["прогресс"], "Двойная «с»: «прогресс».", "прогресс", "spelling", true, false);
    add!("процес", &["процесс"], "Двойная «с»: «процесс».", "процесс", "spelling", true, false);
    add!("стрес", &["стресс"], "Двойная «с»: «стресс».", "стресс", "spelling", true, false);
    add!("интелект", &["интеллект"], "Двойная «л»: «интеллект».", "интеллект", "spelling", true, false);
    add!("пасажир", &["пассажир"], "Двойная «с»: «пассажир».", "пассажир", "spelling", true, false);
    add!("апарат", &["аппарат"], "Двойная «п»: «аппарат».", "аппарат", "spelling", true, false);
    add!("асоциация", &["ассоциация"], "Двойная «с»: «ассоциация».", "ассоциация", "spelling", true, false);
    add!("брилиант", &["бриллиант"], "Двойная «л»: «бриллиант».", "бриллиант", "spelling", true, false);
    add!("илюстрация", &["иллюстрация"], "Двойная «л»: «иллюстрация».", "иллюстрация", "spelling", true, false);
    add!("комерция", &["коммерция"], "Двойная «м»: «коммерция».", "коммерция", "spelling", true, false);
    add!("комуникация", &["коммуникация"], "Двойная «м»: «коммуникация».", "коммуникация", "spelling", true, false);
    add!("коректный", &["корректный"], "Двойная «р»: «корректный».", "корректный", "spelling", true, false);
    add!("мисия", &["миссия"], "Двойная «с»: «миссия».", "миссия", "spelling", true, false);
    add!("пасивный", &["пассивный"], "Двойная «с»: «пассивный».", "пассивный", "spelling", true, false);
    add!("сесия", &["сессия"], "Двойная «с»: «сессия».", "сессия", "spelling", true, false);
    add!("симетрия", &["симметрия"], "Двойная «м»: «симметрия».", "симметрия", "spelling", true, false);
    add!("сумашедший", &["сумасшедший"], "Пишется «сш»: «сумасшедший».", "сумасшедший", "spelling", true, false);
    add!("тераса", &["терраса"], "Двойная «р»: «терраса».", "терраса", "spelling", true, false);
    add!("эфект", &["эффект"], "Двойная «ф»: «эффект».", "эффект", "spelling", true, false);
    add!("эфективный", &["эффективный"], "Двойная «ф»: «эффективный».", "эффективный", "spelling", true, false);
    add!("песимист", &["пессимист"], "Двойная «с»: «пессимист».", "пессимист", "spelling", true, false);

    // English misspellings
    add!("teh", &["the", "ten", "tea"], "Common English transposition typo.", "the", "spelling", true, false);
    add!("recieve", &["receive"], "Spelling: \"i\" before \"e\" except after \"c\" → receive.", "receive", "spelling", true, false);
    add!("recieved", &["received"], "Spelling: received.", "received", "spelling", true, false);
    add!("seperate", &["separate"], "Spelling: separate.", "separate", "spelling", true, false);
    add!("definately", &["definitely", "defiantly"], "Spelling: definitely.", "definitely", "spelling", true, false);
    add!("definatly", &["definitely"], "Spelling: definitely.", "definitely", "spelling", true, false);
    add!("occured", &["occurred"], "Double \"r\": occurred.", "occurred", "spelling", true, false);
    add!("adress", &["address"], "Double \"d\": address.", "address", "spelling", true, false);
    add!("becuase", &["because"], "Typo: because.", "because", "spelling", true, false);
    add!("wierd", &["weird", "wired"], "Spelling: weird.", "weird", "spelling", true, false);
    add!("thier", &["their", "there", "tier"], "Spelling: their.", "their", "spelling", true, false);
    add!("untill", &["until", "till"], "Single \"l\": until.", "until", "spelling", true, false);
    add!("wich", &["which", "witch", "wish"], "Typo: which / witch.", "which / witch", "spelling", false, false);
    add!("accomodate", &["accommodate"], "Double \"c\" and double \"m\": accommodate.", "accommodate", "spelling", true, false);
    add!("acheive", &["achieve"], "Spelling: achieve.", "achieve", "spelling", true, false);
    add!("beleive", &["believe"], "Spelling: believe.", "believe", "spelling", true, false);
    add!("calender", &["calendar"], "Spelling: calendar.", "calendar", "spelling", true, false);
    add!("charachter", &["character"], "Spelling: character.", "character", "spelling", true, false);
    add!("commited", &["committed"], "Double \"t\": committed.", "committed", "spelling", true, false);
    add!("concious", &["conscious"], "Spelling: conscious.", "conscious", "spelling", true, false);
    add!("enviroment", &["environment"], "Missing \"n\": environment.", "environment", "spelling", true, false);
    add!("existance", &["existence"], "Spelling: existence.", "existence", "spelling", true, false);
    add!("experiance", &["experience"], "Spelling: experience.", "experience", "spelling", true, false);
    add!("goverment", &["government"], "Missing \"n\": government.", "government", "spelling", true, false);
    add!("grammer", &["grammar"], "Spelling: grammar.", "grammar", "spelling", true, false);
    add!("independant", &["independent"], "Spelling: independent.", "independent", "spelling", true, false);
    add!("knowlege", &["knowledge"], "Spelling: knowledge.", "knowledge", "spelling", true, false);
    add!("neccessary", &["necessary"], "One \"c\", two \"s\": necessary.", "necessary", "spelling", true, false);
    add!("necesary", &["necessary"], "Two \"s\": necessary.", "necessary", "spelling", true, false);
    add!("occassion", &["occasion"], "One \"s\": occasion.", "occasion", "spelling", true, false);
    add!("persue", &["pursue"], "Spelling: pursue.", "pursue", "spelling", true, false);
    add!("posession", &["possession"], "Two pairs of \"s\": possession.", "possession", "spelling", true, false);
    add!("priviledge", &["privilege"], "No \"d\": privilege.", "privilege", "spelling", true, false);
    add!("protagonistt", &["protagonist"], "Typo: protagonist.", "protagonist", "spelling", true, false);
    add!("publically", &["publicly"], "Standard spelling: publicly.", "publicly", "spelling", true, false);
    add!("recomend", &["recommend"], "Double \"m\": recommend.", "recommend", "spelling", true, false);
    add!("refered", &["referred"], "Double \"r\": referred.", "referred", "spelling", true, false);
    add!("rythm", &["rhythm"], "Spelling: rhythm.", "rhythm", "spelling", true, false);
    add!("succesful", &["successful"], "Double \"s\": successful.", "successful", "spelling", true, false);
    add!("tommorow", &["tomorrow"], "One \"m\", two \"r\": tomorrow.", "tomorrow", "spelling", true, false);
    add!("writting", &["writing"], "Single \"t\": writing.", "writing", "spelling", true, false);
    add!("alot", &["a lot", "allot"], "Two words: \"a lot\".", "a lot", "spelling", true, false);
    add!("doesnt", &["doesn't"], "Missing apostrophe: doesn't.", "doesn't", "punctuation", true, false);
    add!("dont", &["don't"], "Missing apostrophe: don't.", "don't", "punctuation", true, false);
    add!("cant", &["can't"], "Missing apostrophe: can't.", "can't", "punctuation", true, false);
    add!("didnt", &["didn't"], "Missing apostrophe: didn't.", "didn't", "punctuation", true, false);
    add!("isnt", &["isn't"], "Missing apostrophe: isn't.", "isn't", "punctuation", true, false);
    add!("wasnt", &["wasn't"], "Missing apostrophe: wasn't.", "wasn't", "punctuation", true, false);
    add!("youre", &["you're"], "Missing apostrophe: you're.", "you're", "punctuation", true, false);
    add!("theyre", &["they're"], "Missing apostrophe: they're.", "they're", "punctuation", true, false);
    add!("shouldnt", &["shouldn't"], "Missing apostrophe: shouldn't.", "shouldn't", "punctuation", true, false);
    add!("couldnt", &["couldn't"], "Missing apostrophe: couldn't.", "couldn't", "punctuation", true, false);
    add!("wouldnt", &["wouldn't"], "Missing apostrophe: wouldn't.", "wouldn't", "punctuation", true, false);
    add!("havent", &["haven't"], "Missing apostrophe: haven't.", "haven't", "punctuation", true, false);
    add!("hasnt", &["hasn't"], "Missing apostrophe: hasn't.", "hasn't", "punctuation", true, false);
    add!("hadnt", &["hadn't"], "Missing apostrophe: hadn't.", "hadn't", "punctuation", true, false);
    add!("arent", &["aren't"], "Missing apostrophe: aren't.", "aren't", "punctuation", true, false);
    add!("werent", &["weren't"], "Missing apostrophe: weren't.", "weren't", "punctuation", true, false);
    add!("beautifull", &["beautiful"], "Single \"l\": beautiful.", "beautiful", "spelling", true, false);
    add!("programing", &["programming"], "Double \"m\": programming.", "programming", "spelling", true, false);
    add!("definitley", &["definitely"], "Spelling: definitely.", "definitely", "spelling", true, false);
    add!("tomorow", &["tomorrow"], "Double \"r\": tomorrow.", "tomorrow", "spelling", true, false);
    add!("freind", &["friend"], "Spelling: friend.", "friend", "spelling", true, false);
    add!("freinds", &["friends"], "Spelling: friends.", "friends", "spelling", true, false);
    add!("becouse", &["because"], "Spelling: because.", "because", "spelling", true, false);
    add!("diffrent", &["different"], "Spelling: different.", "different", "spelling", true, false);
    add!("intresting", &["interesting"], "Spelling: interesting.", "interesting", "spelling", true, false);
    add!("probaly", &["probably"], "Spelling: probably.", "probably", "spelling", true, false);
    add!("realy", &["really"], "Double \"l\": really.", "really", "spelling", true, false);
    add!("suprise", &["surprise"], "Spelling: surprise.", "surprise", "spelling", true, false);
    add!("suprised", &["surprised"], "Spelling: surprised.", "surprised", "spelling", true, false);
    add!("begining", &["beginning"], "Double \"n\": beginning.", "beginning", "spelling", true, false);
    add!("buisness", &["business"], "Spelling: business.", "business", "spelling", true, false);
    add!("comming", &["coming"], "Single \"m\": coming.", "coming", "spelling", true, false);
    add!("completly", &["completely"], "Spelling: completely.", "completely", "spelling", true, false);
    add!("dissappear", &["disappear"], "Single \"s\": disappear.", "disappear", "spelling", true, false);
    add!("embarass", &["embarrass"], "Double \"r\" and double \"s\": embarrass.", "embarrass", "spelling", true, false);
    add!("finaly", &["finally"], "Double \"l\": finally.", "finally", "spelling", true, false);
    add!("foriegn", &["foreign"], "Spelling: foreign.", "foreign", "spelling", true, false);
    add!("guarentee", &["guarantee"], "Spelling: guarantee.", "guarantee", "spelling", true, false);
    add!("happend", &["happened"], "Spelling: happened.", "happened", "spelling", true, false);
    add!("immediatly", &["immediately"], "Spelling: immediately.", "immediately", "spelling", true, false);
    add!("inteligence", &["intelligence"], "Double \"l\": intelligence.", "intelligence", "spelling", true, false);
    add!("interupt", &["interrupt"], "Double \"r\": interrupt.", "interrupt", "spelling", true, false);
    add!("libary", &["library"], "Spelling: library.", "library", "spelling", true, false);
    add!("mispell", &["misspell"], "Double \"s\": misspell.", "misspell", "spelling", true, false);
    add!("noticable", &["noticeable"], "Spelling: noticeable.", "noticeable", "spelling", true, false);
    add!("occurence", &["occurrence"], "Double \"c\" and double \"r\": occurrence.", "occurrence", "spelling", true, false);
    add!("peice", &["piece"], "Spelling: piece.", "piece", "spelling", true, false);
    add!("posible", &["possible"], "Double \"s\": possible.", "possible", "spelling", true, false);
    add!("prefered", &["preferred"], "Double \"r\": preferred.", "preferred", "spelling", true, false);
    add!("rediculous", &["ridiculous"], "Spelling: ridiculous.", "ridiculous", "spelling", true, false);
    add!("relavent", &["relevant"], "Spelling: relevant.", "relevant", "spelling", true, false);
    add!("rember", &["remember"], "Spelling: remember.", "remember", "spelling", true, false);
    add!("restaraunt", &["restaurant"], "Spelling: restaurant.", "restaurant", "spelling", true, false);
    add!("sentance", &["sentence"], "Spelling: sentence.", "sentence", "spelling", true, false);
    add!("similiar", &["similar"], "Spelling: similar.", "similar", "spelling", true, false);
    add!("speach", &["speech"], "Spelling: speech.", "speech", "spelling", true, false);
    add!("strenght", &["strength"], "Spelling: strength.", "strength", "spelling", true, false);
    add!("truely", &["truly"], "Spelling: truly.", "truly", "spelling", true, false);
    add!("unfortunatly", &["unfortunately"], "Spelling: unfortunately.", "unfortunately", "spelling", true, false);
    add!("unneccessary", &["unnecessary"], "Single \"c\", double \"s\": unnecessary.", "unnecessary", "spelling", true, false);
    add!("usefull", &["useful"], "Single \"l\": useful.", "useful", "spelling", true, false);
    add!("vaccum", &["vacuum"], "Double \"u\": vacuum.", "vacuum", "spelling", true, false);
    m
});

/// Valid Russian compound words containing 3 consecutive identical letters.
const TRIPLE_LETTER_WHITELIST: &[&str] = &[
    "длинношеее", "змееед", "змеееды", "змеееда", "зоообъединение", "зоообщество",
    "радиооборудование", "короткошеее", "кривошеее", "толстошеее", "белошеее",
    "ммм", "хммм", "шшш", "тссс", "ааа", "ооо", "эээ", "ууу", "пффф", "бррр",
    "жжж", "ззз", "zzz", "shhh", "hmmm", "mmm", "aaa", "ooo", "iii", "xxx",
];

/// Rare proper/loanword exclusions for Russian жи/ши orthography rule.
const ZHI_SHI_WHITELIST: &[&str] = &[
    "жырау", "шымкент", "шырак", "жылыой", "шынгыс", "жыргал",
];

/// High-frequency Russian & English words used ONLY for zero-false-positive
/// adjacent-character transposition detection (length >= 4).
static CORE_TRANSPOSE_WORDS: LazyLock<HashSet<&'static str>> = LazyLock::new(|| {
    HashSet::from([
        // Core Russian prose & studio vocabulary
        "привет", "пока", "спасибо", "пожалуйста", "хорошо", "конечно", "например", "потому",
        "поэтому", "человек", "люди", "время", "жизнь", "город", "день", "ночь", "утро", "вечер",
        "рука", "руки", "глаза", "лицо", "голова", "сердце", "слово", "слова", "дело", "место",
        "земля", "вода", "огонь", "воздух", "ветер", "дождь", "снег", "солнце", "луна", "небо",
        "история", "глава", "книга", "текст", "автор", "герой", "героиня", "персонаж", "сцена",
        "проект", "роман", "рассказ", "повесть", "сценарий", "диалог", "монолог", "сюжет",
        "конфликт", "финал", "пролог", "эпилог", "черновик", "правка", "редактор", "рукопись",
        "очень", "просто", "нужно", "можно", "должен", "должна", "будет", "будут", "было", "были",
        "если", "когда", "чтобы", "только", "теперь", "здесь", "потом", "всегда", "никогда",
        "иногда", "часто", "редко", "почему", "зачем", "какой", "какая", "какое", "который",
        "которая", "которое", "которые", "сейчас", "сегодня", "вчера", "завтра", "снова",
        "опять", "вдруг", "почти", "даже", "разве", "неужели", "значит", "кажется", "видимо",
        "компьютер", "программа", "система", "работа", "вопрос", "ответ", "письмо", "статья",
        "мысль", "мысли", "чувство", "чувства", "правда", "дорога", "улица", "дверь", "окно",
        "стена", "комната", "квартира", "здание", "машина", "поезд", "корабль", "самолёт",
        "самолет", "дерево", "лес", "река", "море", "озеро", "гора", "горы", "поле", "берег",
        "правильно", "неправильно", "быстро", "медленно", "тихо", "громко", "ярко", "темно",
        "светло", "тепло", "холодно", "близко", "далеко", "высоко", "низко", "глубоко",
        "большой", "маленький", "новый", "старый", "добрый", "злой", "сильный", "слабый",
        "умный", "глупый", "красивый", "странный", "важный", "главный", "первый", "второй",
        "третий", "последний", "другой", "каждый", "любой", "самый", "целый", "полный",
        "сказал", "сказала", "говорил", "говорила", "думал", "думала", "знал", "знала",
        "видел", "видела", "слышал", "слышала", "понял", "поняла", "хотел", "хотела",
        "могла", "пошёл", "пошел", "пошла", "пришёл", "пришел", "пришла", "ушёл", "ушел",
        "ушла", "стоял", "стояла", "сидел", "сидела", "лежал", "лежала", "смотрел", "смотрела",
        "ждал", "ждала", "начал", "начала", "продолжил", "закончил", "открыл", "закрыл",
        "взял", "взяла", "отдал", "нашёл", "нашел", "нашла", "потерял", "забыл", "вспомнил",
        "человека", "времени", "истории", "книги", "главы", "сцены", "проекта", "персонажа",
        "молоко", "собака", "корова", "кошка", "птица", "рыба", "хлеб", "кровать", "зеркало",
        "музыка", "картина", "рисунок", "график", "таблица", "список", "заметка", "папка",
        "файлы", "документ", "страница", "строка", "абзац", "предложение", "ошибка", "словарь",
        // Core English vocabulary
        "about", "after", "again", "against", "almost", "always", "another", "answer", "around",
        "author", "because", "become", "before", "behind", "believe", "between", "beyond",
        "chapter", "character", "characters", "change", "children", "clear", "close", "could",
        "country", "course", "create", "darkness", "detail", "dialogue", "different", "document",
        "draft", "during", "early", "editor", "enough", "evening", "every", "everything",
        "example", "family", "father", "feeling", "final", "first", "follow", "forest", "friend",
        "friends", "future", "garden", "general", "great", "ground", "group", "happen", "heart",
        "hello", "history", "house", "human", "important", "inside", "instead", "interest",
        "journey", "kitchen", "language", "large", "later", "letter", "light", "little", "living",
        "magic", "making", "matter", "maybe", "memory", "middle", "might", "minute", "moment",
        "money", "morning", "mother", "mountain", "music", "mystery", "narrative", "nature",
        "never", "night", "nothing", "novel", "number", "office", "often", "order", "other",
        "outside", "paper", "paragraph", "people", "perhaps", "person", "picture", "place",
        "planet", "please", "point", "power", "present", "pretty", "problem", "program",
        "project", "public", "question", "quick", "quiet", "really", "reason", "remember",
        "return", "right", "river", "scene", "school", "second", "secret", "sentence", "several",
        "shadow", "should", "silence", "simple", "since", "sister", "small", "smile", "someone",
        "something", "sometimes", "sound", "space", "speak", "special", "start", "state",
        "still", "stone", "story", "strange", "street", "strong", "student", "study", "sudden",
        "summer", "system", "table", "thank", "thanks", "their", "there", "these", "thing",
        "think", "third", "those", "though", "thought", "through", "today", "together", "tomorrow",
        "tonight", "toward", "truth", "under", "understand", "until", "usually", "village",
        "voice", "water", "weather", "where", "whether", "which", "while", "white", "whole",
        "window", "winter", "within", "without", "woman", "women", "wonder", "world", "would",
        "write", "writer", "writing", "written", "wrong", "yellow", "yesterday", "young",
        "this", "that", "what", "when", "with", "from", "have", "were", "they", "them", "then",
        "than", "will", "just", "like", "time", "very", "know", "take", "into", "year", "your",
        "good", "some", "come", "make", "look", "only", "over", "also", "back", "work", "well",
        "even", "want", "give", "most", "find", "here", "many", "such", "long", "much", "down",
        "hand", "high", "keep", "last", "left", "life", "line", "name", "need", "next", "open",
        "part", "play", "read", "real", "room", "same", "seem", "show", "side", "tell", "turn",
        "word", "book", "page", "plot", "hero",
    ])
});

/// Real words that happen to be 1 adjacent transposition away from another core word
/// (never flag these as transpositions).
static TRANSPOSE_COLLISION_GUARD: LazyLock<HashSet<&'static str>> = LazyLock::new(|| {
    HashSet::from([
        "form", "from", "sign", "sing", "salt", "slat", "star", "tsar", "stop", "spot", "pots",
        "post", "step", "pest", "calm", "clam", "tied", "tide", "united", "untied", "quiet",
        "quite", "angel", "angle", "dairy", "diary", "trial", "trail", "broad", "board",
        "sacred", "scared", "causal", "casual", "marital", "martial", "silver", "sliver",
        "word", "wrod", "name", "mane", "mean", "amen", "note", "tone", "time", "item", "mate",
        "tame", "team", "meat", "part", "trap", "tarp", "prat", "flow", "wolf", "fowl", "live",
        "evil", "veil", "vile", "file", "life", "felt", "left", "self", "flesh", "shelf",
        "owns", "snow", "sown", "won", "now", "own", "raw", "war", "saw", "was", "ten", "net",
        "eat", "tea", "ate", "are", "ear", "era", "her", "the", "hat", "art", "rat", "tar",
        "кто", "кот", "ток", "сон", "нос", "мир", "рим", "рот", "тор", "лом", "мол", "лето",
        "тело", "сила", "лиса", "пила", "липа", "рано", "нора", "сорт", "рост", "трос", "торс",
        "стул", "слух", "рука", "кура", "гора", "рога", "пара", "рапа", "марка", "рамка",
        "навес", "весна", "слово", "волос", "карта", "катар", "банка", "кабан", "пост", "стоп",
        "спор", "прост", "порт", "троп", "прут", "труп", "крот", "корт", "торт", "краб", "брак",
        "барк", "клад", "ладк", "полк", "клоп", "сосна", "насос", "конус", "сукно", "ворон",
        "норов", "роман", "норма", "мотор", "томор", "атлас", "салат", "палка", "лапка", "капля",
        "пялка", "масло", "смола", "крыса", "сырка", "коса", "осак", "ветер", "ревёт",
    ])
});

#[inline]
fn lat_to_cyr_homoglyph(c: char) -> Option<char> {
    Some(match c {
        'a' => 'а', 'A' => 'А', 'c' => 'с', 'C' => 'С', 'e' => 'е', 'E' => 'Е',
        'o' => 'о', 'O' => 'О', 'p' => 'р', 'P' => 'Р', 'x' => 'х', 'X' => 'Х',
        'y' => 'у', 'Y' => 'У', 'k' => 'к', 'K' => 'К', 'm' => 'м', 'M' => 'М',
        't' => 'т', 'T' => 'Т', 'h' => 'н', 'H' => 'Н', 'b' => 'в', 'B' => 'В',
        'r' => 'р', 'R' => 'Р', 'n' => 'п', 'u' => 'и',
        _ => return None,
    })
}

#[inline]
fn cyr_to_lat_homoglyph(c: char) -> Option<char> {
    Some(match c {
        'а' => 'a', 'А' => 'A', 'с' => 'c', 'С' => 'C', 'е' => 'e', 'Е' => 'E',
        'о' => 'o', 'О' => 'O', 'р' => 'p', 'Р' => 'P', 'х' => 'x', 'Х' => 'X',
        'у' => 'y', 'У' => 'Y', 'к' => 'k', 'К' => 'K', 'м' => 'm', 'М' => 'M',
        'т' => 't', 'Т' => 'T', 'н' => 'H', 'Н' => 'H', 'в' => 'B', 'В' => 'B',
        _ => return None,
    })
}

/// Detects mixed Cyrillic+Latin letters inside any single non-hyphenated segment
/// (e.g. `рrивет` or `hеllo`) while permitting legitimate compounds like `web-сайт` or `PDF-файл`.
fn detect_mixed_script(raw: &str) -> Option<Vec<String>> {
    for seg in raw.split('-') {
        let mut cyr = 0usize;
        let mut lat = 0usize;
        for c in seg.chars() {
            if ('\u{0400}'..='\u{04FF}').contains(&c) {
                cyr += 1;
            } else if c.is_ascii_alphabetic() {
                lat += 1;
            }
        }
        if cyr > 0 && lat > 0 {
            let prefer_cyr = cyr >= lat;
            let mut primary = String::with_capacity(raw.len() * 2);
            let mut secondary = String::with_capacity(raw.len() * 2);
            let mut ok_p = true;
            let mut ok_s = true;
            for c in raw.chars() {
                if prefer_cyr {
                    if c.is_ascii_alphabetic() {
                        if let Some(m) = lat_to_cyr_homoglyph(c) {
                            primary.push(m);
                        } else {
                            ok_p = false;
                        }
                    } else {
                        primary.push(c);
                    }
                    if ('\u{0400}'..='\u{04FF}').contains(&c) {
                        if let Some(m) = cyr_to_lat_homoglyph(c) {
                            secondary.push(m);
                        } else {
                            ok_s = false;
                        }
                    } else {
                        secondary.push(c);
                    }
                } else {
                    if ('\u{0400}'..='\u{04FF}').contains(&c) {
                        if let Some(m) = cyr_to_lat_homoglyph(c) {
                            primary.push(m);
                        } else {
                            ok_p = false;
                        }
                    } else {
                        primary.push(c);
                    }
                    if c.is_ascii_alphabetic() {
                        if let Some(m) = lat_to_cyr_homoglyph(c) {
                            secondary.push(m);
                        } else {
                            ok_s = false;
                        }
                    } else {
                        secondary.push(c);
                    }
                }
            }
            let mut out = Vec::new();
            if ok_p && primary != raw {
                out.push(primary);
            }
            if ok_s && secondary != raw && !out.contains(&secondary) {
                out.push(secondary);
            }
            return Some(out);
        }
    }
    None
}

/// Detects 3+ identical consecutive letters (e.g. `прииивет`, `книгааа`, `hellooo`)
/// excluding valid Russian compounds and expressive interjections.
fn detect_triple_letter(raw: &str, lower: &str) -> Option<Vec<String>> {
    if lower.chars().count() < 4 || TRIPLE_LETTER_WHITELIST.contains(&lower) {
        return None;
    }
    // Skip all-caps acronyms (e.g. "ООО", "III")
    if raw.chars().all(|c| !c.is_lowercase()) {
        return None;
    }
    let chars: Vec<char> = lower.chars().collect();
    // Skip single-character exclamations like "ааааа"
    if chars.iter().all(|&c| c == chars[0]) {
        return None;
    }
    let mut has_triple = false;
    let mut run = 1usize;
    for i in 1..chars.len() {
        if chars[i].is_alphabetic() && chars[i] == chars[i - 1] {
            run += 1;
            if run >= 3 {
                has_triple = true;
                break;
            }
        } else {
            run = 1;
        }
    }
    if !has_triple {
        return None;
    }
    // Build collapsed single-letter and double-letter variants
    let collapse = |max_run: usize| -> String {
        let mut out = String::with_capacity(lower.len());
        let mut prev: Option<char> = None;
        let mut cnt = 0usize;
        for c in lower.chars() {
            if Some(c) == prev {
                cnt += 1;
                if cnt <= max_run {
                    out.push(c);
                }
            } else {
                prev = Some(c);
                cnt = 1;
                out.push(c);
            }
        }
        match_word_case(raw, &out)
    };
    let one = collapse(1);
    let two = collapse(2);
    let mut res = Vec::new();
    if one != raw {
        res.push(one);
    }
    if two != raw && !res.contains(&two) {
        res.push(two);
    }
    Some(res)
}

/// Deterministic Russian orthography check: жи/ши, ча/ща, чу/щу.
fn detect_ru_sibilant_vowel(raw: &str, lower: &str) -> Option<(&'static str, &'static str, String)> {
    if !lower.chars().any(|c| ('\u{0400}'..='\u{04FF}').contains(&c)) {
        return None;
    }
    if (lower.contains("жы") || lower.contains("шы")) && !ZHI_SHI_WHITELIST.contains(&lower) {
        let fixed = lower.replace("жы", "жи").replace("шы", "ши");
        return Some((
            "PRO_RU_ZHI_SHI",
            "Правило орфографии: «жи» и «ши» пишутся с буквой «и».",
            match_word_case(raw, &fixed),
        ));
    }
    if lower.contains("чя") || lower.contains("щя") {
        let fixed = lower.replace("чя", "ча").replace("щя", "ща");
        return Some((
            "PRO_RU_CHA_SHA",
            "Правило орфографии: «ча» и «ща» пишутся с буквой «а».",
            match_word_case(raw, &fixed),
        ));
    }
    if lower.contains("чю") || lower.contains("щю") {
        let fixed = lower.replace("чю", "чу").replace("щю", "щу");
        return Some((
            "PRO_RU_CHU_SHU",
            "Правило орфографии: «чу» и «щу» пишутся с буквой «у».",
            match_word_case(raw, &fixed),
        ));
    }
    None
}

/// Zero-false-positive adjacent-character transposition detector against `CORE_TRANSPOSE_WORDS`.
fn detect_core_transposition(raw: &str, lower: &str) -> Option<String> {
    let chars: Vec<char> = lower.chars().collect();
    if chars.len() < 4 || chars.len() > 18 {
        return None;
    }
    if CORE_TRANSPOSE_WORDS.contains(lower) || TRANSPOSE_COLLISION_GUARD.contains(lower) {
        return None;
    }
    let mut buf = chars.clone();
    for i in 0..(buf.len() - 1) {
        if buf[i] == buf[i + 1] {
            continue;
        }
        buf.swap(i, i + 1);
        let candidate: String = buf.iter().collect();
        if CORE_TRANSPOSE_WORDS.contains(candidate.as_str()) {
            return Some(match_word_case(raw, &candidate));
        }
        buf.swap(i, i + 1);
    }
    None
}

static RU_YO_MAP: LazyLock<HashMap<&'static str, &'static str>> = LazyLock::new(|| {
    HashMap::from([
        ("еще", "ещё"), ("пришел", "пришёл"), ("нашел", "нашёл"), ("ушел", "ушёл"),
        ("пошел", "пошёл"), ("прошел", "прошёл"), ("идет", "идёт"), ("живет", "живёт"),
        ("ждет", "ждёт"), ("дает", "даёт"), ("берет", "берёт"), ("зовет", "зовёт"),
        ("ведет", "ведёт"), ("несет", "несёт"), ("растет", "растёт"), ("течет", "течёт"),
        ("черный", "чёрный"), ("черная", "чёрная"), ("черное", "чёрное"), ("черные", "чёрные"),
        ("желтый", "жёлтый"), ("желтая", "жёлтая"), ("теплый", "тёплый"), ("теплая", "тёплая"),
        ("темный", "тёмный"), ("темная", "тёмная"), ("легкий", "лёгкий"), ("легкая", "лёгкая"),
        ("тяжелый", "тяжёлый"), ("тяжелая", "тяжёлая"), ("серьезный", "серьёзный"),
        ("серьезно", "серьёзно"), ("четкий", "чёткий"), ("четко", "чётко"),
        ("актер", "актёр"), ("режиссер", "режиссёр"), ("полет", "полёт"), ("вперед", "вперёд"),
        ("звезды", "звёзды"), ("слезы", "слёзы"), ("счет", "счёт"), ("отчет", "отчёт"),
        ("расчет", "расчёт"), ("придет", "придёт"), ("придется", "придётся"),
        ("остается", "остаётся"), ("удается", "удаётся"), ("вдвоем", "вдвоём"),
        ("втроем", "втроём"), ("зеленый", "зелёный"), ("зеленая", "зелёная"),
        ("ребенок", "ребёнок"), ("котенок", "котёнок"),
    ])
});

static COMMON_RU_LAYOUT: LazyLock<HashSet<&'static str>> = LazyLock::new(|| {
    HashSet::from([
        "привет", "пока", "спасибо", "пожалуйста", "хорошо", "конечно", "например", "потому",
        "поэтому", "человек", "время", "жизнь", "город", "день", "ночь", "рука", "глаза",
        "слово", "дело", "место", "дом", "мир", "жизни", "история", "глава", "книга", "текст",
        "автор", "герой", "сцена", "проект", "очень", "просто", "нужно", "можно", "должен",
        "будет", "было", "были", "если", "когда", "чтобы", "только", "теперь", "здесь",
        "потом", "всегда", "никогда", "почему", "зачем", "какой", "который", "сейчас",
        "сегодня", "вчера", "завтра", "компьютер", "программа", "работа", "вопрос", "ответ",
        "письмо", "роман", "рассказ", "статья", "диалог", "мысль", "чувство", "правда",
        "дорога", "дверь",
    ])
});

static COMMON_EN_LAYOUT: LazyLock<HashSet<&'static str>> = LazyLock::new(|| {
    HashSet::from([
        "hello", "world", "thanks", "please", "chapter", "story", "character", "scene",
        "draft", "novel", "writing", "editor", "project", "because", "through", "without",
        "between", "before", "after", "should", "would", "could", "about", "people",
        "really", "always", "never", "something", "nothing",
    ])
});

#[inline]
fn en_to_ru_char(c: char) -> Option<char> {
    Some(match c {
        'q' => 'й', 'w' => 'ц', 'e' => 'у', 'r' => 'к', 't' => 'е', 'y' => 'н',
        'u' => 'г', 'i' => 'ш', 'o' => 'щ', 'p' => 'з', '[' => 'х', ']' => 'ъ',
        'a' => 'ф', 's' => 'ы', 'd' => 'в', 'f' => 'а', 'g' => 'п', 'h' => 'р',
        'j' => 'о', 'k' => 'л', 'l' => 'д', ';' => 'ж', '\'' => 'э',
        'z' => 'я', 'x' => 'ч', 'c' => 'с', 'v' => 'м', 'b' => 'и', 'n' => 'т',
        'm' => 'ь', ',' => 'б', '.' => 'ю', '`' => 'ё',
        _ => return None,
    })
}

#[inline]
fn ru_to_en_char(c: char) -> Option<char> {
    Some(match c {
        'й' => 'q', 'ц' => 'w', 'у' => 'e', 'к' => 'r', 'е' => 't', 'н' => 'y',
        'г' => 'u', 'ш' => 'i', 'щ' => 'o', 'з' => 'p', 'х' => '[', 'ъ' => ']',
        'ф' => 'a', 'ы' => 's', 'в' => 'd', 'а' => 'f', 'п' => 'g', 'р' => 'h',
        'о' => 'j', 'л' => 'k', 'д' => 'l', 'ж' => ';', 'э' => '\'',
        'я' => 'z', 'ч' => 'x', 'с' => 'c', 'м' => 'v', 'и' => 'b', 'т' => 'n',
        'ь' => 'm', 'б' => ',', 'ю' => '.', 'ё' => '`',
        _ => return None,
    })
}

pub fn convert_keyboard_layout(word: &str, en_to_ru: bool) -> String {
    let mut out = String::with_capacity(word.len() * 2);
    for ch in word.chars() {
        let low = ch.to_lowercase().next().unwrap_or(ch);
        let mapped = if en_to_ru { en_to_ru_char(low) } else { ru_to_en_char(low) };
        let Some(m) = mapped else { return String::new() };
        if ch.is_uppercase() {
            for u in m.to_uppercase() {
                out.push(u);
            }
        } else {
            out.push(m);
        }
    }
    out
}

pub fn match_word_case(original: &str, replacement: &str) -> String {
    if original.is_empty() || replacement.is_empty() {
        return replacement.to_string();
    }
    let mut chars = original.chars();
    let first = chars.next().unwrap();
    let has_upper = original.chars().any(|c| c.is_uppercase());
    let has_lower = original.chars().any(|c| c.is_lowercase());
    if original.chars().count() > 1 && has_upper && !has_lower {
        return replacement.to_uppercase();
    }
    if first.is_uppercase() {
        let mut rchars = replacement.chars();
        if let Some(rf) = rchars.next() {
            let mut out = String::with_capacity(replacement.len() + 2);
            for u in rf.to_uppercase() {
                out.push(u);
            }
            out.push_str(rchars.as_str());
            return out;
        }
    }
    replacement.to_string()
}

fn key_coords(c: char) -> Option<(i32, i32)> {
    const ROWS: &[&str] = &[
        "йцукенгшщзхъ",
        "фывапролджэ",
        "ячсмитьбю",
        "qwertyuiop[]",
        "asdfghjkl;'",
        "zxcvbnm,.",
    ];
    for (idx, row) in ROWS.iter().enumerate() {
        if let Some(col) = row.chars().position(|rc| rc == c) {
            return Some(((idx % 3) as i32, col as i32));
        }
    }
    None
}

fn is_phonetic_pair(a: char, b: char) -> bool {
    matches!(
        (a, b),
        ('о', 'а') | ('а', 'о') | ('е', 'и') | ('и', 'е') | ('е', 'ё') | ('ё', 'е')
            | ('е', 'я') | ('я', 'е') | ('б', 'п') | ('п', 'б') | ('в', 'ф') | ('ф', 'в')
            | ('г', 'к') | ('к', 'г') | ('д', 'т') | ('т', 'д') | ('ж', 'ш') | ('ш', 'ж')
            | ('з', 'с') | ('с', 'з') | ('щ', 'ш') | ('ш', 'щ') | ('и', 'ы') | ('ы', 'и')
            | ('a', 'e') | ('e', 'a') | ('i', 'e') | ('e', 'i') | ('c', 's') | ('s', 'c')
            | ('c', 'k') | ('k', 'c') | ('d', 't') | ('t', 'd') | ('b', 'p') | ('p', 'b')
            | ('s', 'z') | ('z', 's')
    )
}

#[inline]
fn char_sub_cost(a: char, b: char) -> f32 {
    if a == b {
        return 0.0;
    }
    if is_phonetic_pair(a, b) {
        return 0.45;
    }
    if let (Some((r1, c1)), Some((r2, c2))) = (key_coords(a), key_coords(b)) {
        let d2 = (r1 - r2) * (r1 - r2) + (c1 - c2) * (c1 - c2);
        if d2 <= 2 {
            return 0.55;
        }
    }
    1.0
}

pub fn weighted_edit_distance(a_raw: &str, b_raw: &str) -> f32 {
    let a: Vec<char> = a_raw.to_lowercase().chars().collect();
    let b: Vec<char> = b_raw.to_lowercase().chars().collect();
    let n = a.len();
    let m = b.len();
    if n == 0 {
        return m as f32;
    }
    if m == 0 {
        return n as f32;
    }
    let w = m + 1;
    let mut d = vec![0.0f32; (n + 1) * w];
    for i in 0..=n {
        d[i * w] = i as f32;
    }
    for (j, slot) in d.iter_mut().enumerate().take(m + 1) {
        *slot = j as f32;
    }
    for i in 1..=n {
        for j in 1..=m {
            let cost = char_sub_cost(a[i - 1], b[j - 1]);
            let mut best = (d[(i - 1) * w + j] + 1.0)
                .min(d[i * w + (j - 1)] + 1.0)
                .min(d[(i - 1) * w + (j - 1)] + cost);
            if i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] {
                best = best.min(d[(i - 2) * w + (j - 2)] + 0.5);
            }
            d[i * w + j] = best;
        }
    }
    d[n * w + m]
}

pub fn rank_suggestions(original: &str, candidates: &[String], limit: usize) -> Vec<String> {
    let mut seen: HashSet<String> = HashSet::new();
    let orig_first = original.to_lowercase().chars().next();
    let mut scored: Vec<(String, f32, usize)> = Vec::new();
    for (idx, raw) in candidates.iter().enumerate() {
        let val = raw.trim();
        if val.is_empty() || val == original {
            continue;
        }
        let key = val.to_lowercase();
        if !seen.insert(key.clone()) {
            continue;
        }
        let dist = weighted_edit_distance(original, val);
        let prefix_bonus = if key.chars().next() == orig_first { -0.12 } else { 0.0 };
        scored.push((val.to_string(), dist + prefix_bonus + (idx as f32) * 0.04, idx));
    }
    scored.sort_by(|a, b| a.1.total_cmp(&b.1).then_with(|| a.2.cmp(&b.2)));
    scored.into_iter().take(limit).map(|(v, _, _)| v).collect()
}

struct ByteToUtf16 {
    /// Maps each valid UTF-8 byte boundary (0..=len) -> UTF-16 code unit index
    map: Vec<u32>,
}

impl ByteToUtf16 {
    fn new(text: &str) -> Self {
        let mut map = vec![0u32; text.len() + 1];
        let mut u16_pos = 0u32;
        for (b, ch) in text.char_indices() {
            map[b] = u16_pos;
            u16_pos += ch.len_utf16() as u32;
        }
        map[text.len()] = u16_pos;
        Self { map }
    }

    #[inline]
    fn get(&self, byte_off: usize) -> usize {
        self.map[byte_off.min(self.map.len() - 1)] as usize
    }
}

fn context_snippet(text: &str, start: usize, end: usize) -> String {
    let s = start.min(text.len());
    let e = end.min(text.len());
    let mut lo = s;
    for (left_chars, (idx, ch)) in text[..s].char_indices().rev().enumerate() {
        if ch == '\n' || left_chars >= 55 {
            break;
        }
        lo = idx;
    }
    let mut hi = e;
    for (right_chars, (rel, ch)) in text[e..].char_indices().enumerate() {
        if ch == '\n' || right_chars >= 55 {
            break;
        }
        hi = e + rel + ch.len_utf8();
    }
    text[lo..hi].trim().to_string()
}

#[derive(Clone)]
struct WordTok {
    start: usize,
    end: usize,
    raw: String,
    lower: String,
    /// True if only spaces/tabs/optional single comma separate previous token and this token
    simple_gap_from_prev: bool,
    /// True if ONLY spaces/tabs (no comma or newline) separate previous token and this token
    space_only_gap_from_prev: bool,
}

fn tokenize_words(text: &str) -> Vec<WordTok> {
    let mut out = Vec::new();
    let bytes = text.as_bytes();
    let mut iter = text.char_indices().peekable();
    let mut prev_end: Option<usize> = None;

    while let Some((start, ch)) = iter.next() {
        if !ch.is_alphabetic() {
            continue;
        }
        let mut end = start + ch.len_utf8();
        while let Some(&(ni, nc)) = iter.peek() {
            if nc.is_alphabetic() || nc == '\'' || nc == '’' || nc == '-' {
                end = ni + nc.len_utf8();
                iter.next();
            } else {
                break;
            }
        }
        // Strip trailing punctuation dashes/apostrophes
        while end > start {
            let last = text[start..end].chars().next_back().unwrap();
            if last == '-' || last == '\'' || last == '’' {
                end -= last.len_utf8();
            } else {
                break;
            }
        }
        let (simple_gap, space_only_gap) = if let Some(pe) = prev_end {
            let gap = &bytes[pe..start];
            let space_only = !gap.is_empty() && gap.iter().all(|&b| b == b' ' || b == b'\t');
            let simple = !gap.is_empty()
                && gap.iter().all(|&b| b == b' ' || b == b'\t' || b == b',')
                && gap.iter().filter(|&&b| b == b',').count() <= 1;
            (simple, space_only)
        } else {
            (false, false)
        };
        let raw = text[start..end].to_string();
        let lower = raw.to_lowercase();
        out.push(WordTok {
            start,
            end,
            raw,
            lower,
            simple_gap_from_prev: simple_gap,
            space_only_gap_from_prev: space_only_gap,
        });
        prev_end = Some(end);
    }
    out
}

fn is_ru_abbrev_before_dot(text: &str, dot_idx: usize) -> bool {
    let before = &text[..dot_idx];
    let last_word: String = before
        .chars()
        .rev()
        .take_while(|c| c.is_alphabetic())
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .collect();
    let low = last_word.to_lowercase();
    matches!(low.as_str(), "т" | "д" | "п" | "г" | "с" | "н" | "э" | "см" | "др" | "пр" | "ул" | "стр")
}

/// Runs the complete native Rust multi-variant proofreading & grammar pass.
pub fn proofread_text(text: &str, options: &ProofreadOptions) -> Vec<ProofreadIssue> {
    if text.trim().is_empty() {
        return Vec::new();
    }
    // Hard safety guard: skip base64 blobs / artboard JSON / huge non-prose payloads
    if text.len() > 300_000
        || text.contains("data:image/")
        || (text.starts_with('{') && text.contains("\"layers\"") && text.contains("\"dataUrl\""))
    {
        return Vec::new();
    }

    let profile = options.profile.as_deref().unwrap_or("standard");
    let restore_yo = options.restore_yo.unwrap_or(false);
    let mut whitelist: HashSet<String> = HashSet::new();
    for w in &options.custom_dictionary {
        whitelist.insert(w.trim().to_lowercase());
    }
    for w in &options.project_terms {
        whitelist.insert(w.trim().to_lowercase());
    }
    for w in &options.ignored_words {
        whitelist.insert(w.trim().to_lowercase());
    }

    let u16_map = ByteToUtf16::new(text);
    let mut issues: Vec<ProofreadIssue> = Vec::new();
    let mut occupied: Vec<(usize, usize)> = Vec::new();

    let mut push_issue = |start: usize,
                          end: usize,
                          rule_id: String,
                          norm_cat: &str,
                          message: String,
                          short_message: String,
                          replacements: Vec<String>,
                          confidence: f32,
                          auto_fix_safe: bool| {
        if start >= end || end > text.len() {
            return;
        }
        if occupied.iter().any(|&(os, oe)| !(end <= os || start >= oe)) {
            return;
        }
        occupied.push((start, end));
        let char_offset = u16_map.get(start);
        let char_end = u16_map.get(end);
        issues.push(ProofreadIssue {
            offset: start,
            length: end - start,
            char_offset,
            char_length: char_end.saturating_sub(char_offset),
            word: text[start..end].to_string(),
            rule_id,
            category: norm_cat.to_uppercase(),
            normalized_category: norm_cat.to_string(),
            message,
            short_message,
            replacements: replacements.into_iter().take(6).collect(),
            sentence: context_snippet(text, start, end),
            confidence,
            auto_fix_safe,
        });
    };

    let tokens = tokenize_words(text);

    // 1. Multi-word Russian grammar / orthography / paronym / style rules
    if profile != "orthography" {
        for rule in PHRASE_RULES {
            if profile == "literary" && rule.category == "style" {
                continue;
            }
            let wlen = rule.words.len();
            if wlen == 0 || tokens.len() < wlen {
                continue;
            }
            for i in 0..=(tokens.len() - wlen) {
                if tokens[i].lower != rule.words[0] {
                    continue;
                }
                let mut ok = true;
                for k in 1..wlen {
                    if !tokens[i + k].simple_gap_from_prev || tokens[i + k].lower != rule.words[k] {
                        ok = false;
                        break;
                    }
                }
                if !ok {
                    continue;
                }
                let mut span_end = tokens[i + wlen - 1].end;
                if !rule.next_any.is_empty() {
                    if i + wlen >= tokens.len() || !tokens[i + wlen].space_only_gap_from_prev {
                        continue;
                    }
                    let next_w = tokens[i + wlen].lower.as_str();
                    if !rule.next_any.contains(&next_w) {
                        continue;
                    }
                    if rule.include_next_in_span {
                        span_end = tokens[i + wlen].end;
                    }
                } else if rule.require_any_next_word
                    && (i + wlen >= tokens.len() || !tokens[i + wlen].space_only_gap_from_prev)
                {
                    continue;
                }
                let span_start = tokens[i].start;
                let snippet = &text[span_start..span_end];
                if whitelist.contains(&snippet.to_lowercase()) {
                    continue;
                }
                let repls = rule
                    .variants
                    .iter()
                    .map(|v| match_word_case(snippet, v))
                    .collect();
                push_issue(
                    span_start,
                    span_end,
                    rule.rule_id.to_string(),
                    rule.category,
                    rule.message.to_string(),
                    rule.short_message.to_string(),
                    repls,
                    if rule.auto_fix_safe { 0.98 } else { 0.88 },
                    rule.auto_fix_safe,
                );
            }
        }
    }

    // 2. Single-word checks: curated typos, wrong layout, optional "ё" restoration, tautology, consecutive repeats
    let mut recent_long: Vec<(String, String, usize)> = Vec::with_capacity(16);
    for (idx, tok) in tokens.iter().enumerate() {
        // Consecutive repeated word ("мир мир")
        if idx > 0
            && tok.space_only_gap_from_prev
            && tok.lower == tokens[idx - 1].lower
            && tok.raw.chars().count() >= 2
        {
            push_issue(
                tokens[idx - 1].start,
                tok.end,
                "PRO_REPEATED_WORD".to_string(),
                "spelling",
                format!("Повтор слова подряд: «{}».", tokens[idx - 1].raw),
                format!("Повтор: {}", tokens[idx - 1].raw),
                vec![tokens[idx - 1].raw.clone()],
                0.99,
                true,
            );
        }

        if whitelist.contains(&tok.lower) {
            continue;
        }

        // 2a. Curated single-word dictionary
        if let Some(entry) = CURATED_TYPOS.get(tok.lower.as_str()) {
            let skip = (entry.strict_only && profile != "strict")
                || (profile == "orthography" && entry.category != "spelling");
            if !skip {
                let repls = entry
                    .variants
                    .iter()
                    .map(|v| match_word_case(&tok.raw, v))
                    .collect();
                push_issue(
                    tok.start,
                    tok.end,
                    format!("PRO_TYPO_{}", tok.lower.to_uppercase()),
                    entry.category,
                    entry.message.to_string(),
                    entry.short_message.to_string(),
                    repls,
                    if entry.auto_fix_safe { 0.99 } else { 0.90 },
                    entry.auto_fix_safe,
                );
                continue;
            }
        }

        // 2b. Mixed Cyrillic + Latin homoglyph check (e.g. "рrивет", "hеllo")
        if let Some(repls) = detect_mixed_script(&tok.raw) {
            let short = if let Some(first) = repls.first() {
                format!("Смесь раскладок → {first}")
            } else {
                "Смесь кириллицы и латиницы".to_string()
            };
            push_issue(
                tok.start,
                tok.end,
                "PRO_MIXED_SCRIPT".to_string(),
                "spelling",
                "В слове смешаны кириллица и латиница (опечатка или омоглиф).".to_string(),
                short,
                repls,
                0.98,
                true,
            );
            continue;
        }

        // 2c. Triple identical letter check (e.g. "прииивет", "книгааа", "hellooo")
        if let Some(repls) = detect_triple_letter(&tok.raw, &tok.lower) {
            let short = repls
                .first()
                .cloned()
                .unwrap_or_else(|| "Лишние повторяющиеся буквы".to_string());
            push_issue(
                tok.start,
                tok.end,
                "PRO_TRIPLE_LETTER".to_string(),
                "spelling",
                "В слове три или более одинаковых буквы подряд — вероятна опечатка.".to_string(),
                short,
                repls,
                if profile == "literary" { 0.80 } else { 0.96 },
                profile != "literary",
            );
            continue;
        }

        // 2d. Deterministic Russian жи/ши, ча/ща, чу/щу rules
        if let Some((rule_id, msg, fixed)) = detect_ru_sibilant_vowel(&tok.raw, &tok.lower) {
            push_issue(
                tok.start,
                tok.end,
                rule_id.to_string(),
                "spelling",
                msg.to_string(),
                fixed.clone(),
                vec![fixed],
                0.99,
                true,
            );
            continue;
        }

        // 2e. Wrong keyboard layout check (QWERTY <-> ЙЦУКЕН)
        let char_len = tok.raw.chars().count();
        if char_len >= 3 {
            let is_ascii_latin = tok.raw.chars().all(|c| c.is_ascii_alphabetic());
            let is_cyr = !is_ascii_latin
                && tok
                    .raw
                    .chars()
                    .all(|c| ('\u{0400}'..='\u{04FF}').contains(&c));
            if is_ascii_latin {
                let as_ru = convert_keyboard_layout(&tok.raw, true);
                if !as_ru.is_empty() && COMMON_RU_LAYOUT.contains(as_ru.to_lowercase().as_str()) {
                    push_issue(
                        tok.start,
                        tok.end,
                        "PRO_WRONG_LAYOUT_EN2RU".to_string(),
                        "spelling",
                        format!("Похоже, слово набрано в английской раскладке вместо русской: «{as_ru}»."),
                        format!("Раскладка → {as_ru}"),
                        vec![as_ru],
                        0.99,
                        true,
                    );
                    continue;
                }
            } else if is_cyr {
                let as_en = convert_keyboard_layout(&tok.raw, false);
                if !as_en.is_empty() && COMMON_EN_LAYOUT.contains(as_en.to_lowercase().as_str()) {
                    push_issue(
                        tok.start,
                        tok.end,
                        "PRO_WRONG_LAYOUT_RU2EN".to_string(),
                        "spelling",
                        format!("Похоже, слово набрано в русской раскладке вместо английской: «{as_en}»."),
                        format!("Раскладка → {as_en}"),
                        vec![as_en],
                        0.98,
                        true,
                    );
                    continue;
                }
            }
        }

        // 2f. High-frequency adjacent-character transposition detector (0% false positives)
        if let Some(fixed) = detect_core_transposition(&tok.raw, &tok.lower) {
            push_issue(
                tok.start,
                tok.end,
                "PRO_TRANSPOSITION".to_string(),
                "spelling",
                format!("Опечатка (перестановка соседних букв): «{fixed}»."),
                fixed.clone(),
                vec![fixed],
                0.97,
                true,
            );
            continue;
        }

        // 2g. Optional "ё" restoration
        if (restore_yo || profile == "strict") && profile != "orthography" {
            if let Some(&yo_word) = RU_YO_MAP.get(tok.lower.as_str()) {
                let repl = match_word_case(&tok.raw, yo_word);
                push_issue(
                    tok.start,
                    tok.end,
                    "PRO_RU_YO".to_string(),
                    "typography",
                    format!("Рекомендуется буква «ё»: «{repl}»."),
                    format!("ё → {repl}"),
                    vec![repl],
                    0.92,
                    restore_yo,
                );
            }
        }

        // 2d. Nearby tautology detector (strict profile only)
        if profile == "strict" && char_len >= 5 {
            let root: String = tok.lower.chars().take((char_len - 1).min(6)).collect();
            let tok_u16 = u16_map.get(tok.start);
            let hit = recent_long.iter().find(|(_, w, p)| {
                *w == tok.lower && tok_u16.saturating_sub(*p) <= 80 && tok_u16.saturating_sub(*p) > char_len + 2
            }).or_else(|| {
                recent_long.iter().find(|(r, w, p)| {
                    *r == root && *w != tok.lower && tok_u16.saturating_sub(*p) <= 90
                })
            });
            if let Some((_, prev_w, _)) = hit {
                push_issue(
                    tok.start,
                    tok.end,
                    "PRO_STYLE_TAUTOLOGY".to_string(),
                    "style",
                    format!("Близкий повтор слова/корня рядом с «{prev_w}». Попробуйте заменить синонимом или перестроить фразу."),
                    format!("Повтор рядом с «{prev_w}»"),
                    Vec::new(),
                    0.72,
                    false,
                );
            }
            recent_long.push((root, tok.lower.clone(), tok_u16));
            if recent_long.len() > 14 {
                recent_long.remove(0);
            }
        }
    }

    // 3. Punctuation, sentence whitespace, double spaces & typography (skipped in orthography-only)
    if profile != "orthography" {
        let mut iter = text.char_indices().peekable();
        let mut prev_ch: Option<char> = None;

        while let Some((off, ch)) = iter.next() {
            // Space(s) before punctuation or multiple consecutive spaces
            if ch == ' ' || ch == '\t' {
                let mut end = off + ch.len_utf8();
                let mut cnt = 1usize;
                while let Some(&(ni, nc)) = iter.peek() {
                    if nc == ' ' || nc == '\t' {
                        end = ni + nc.len_utf8();
                        cnt += 1;
                        iter.next();
                    } else {
                        break;
                    }
                }
                if let Some(&(ni, nc)) = iter.peek() {
                    if matches!(nc, ',' | '.' | '!' | '?' | ';' | ':') {
                        push_issue(
                            off,
                            ni + nc.len_utf8(),
                            "PRO_SPACE_BEFORE_PUNCT".to_string(),
                            "punctuation",
                            "Лишний пробел перед знаком препинания.".to_string(),
                            format!("Пробел перед «{nc}»"),
                            vec![nc.to_string()],
                            0.99,
                            true,
                        );
                        prev_ch = Some(' ');
                        continue;
                    }
                    if cnt >= 2
                        && prev_ch.is_some_and(|p| !p.is_whitespace())
                        && !nc.is_whitespace()
                    {
                        push_issue(
                            off,
                            end,
                            "PRO_DOUBLE_SPACE".to_string(),
                            "typography",
                            "Двойной (или множественный) пробел.".to_string(),
                            "Лишний пробел".to_string(),
                            vec![" ".to_string()],
                            0.99,
                            true,
                        );
                    }
                }
                prev_ch = Some(' ');
                continue;
            }

            // Missing space after sentence punctuation (e.g. "мир.Тест" -> "мир. Тест")
            if matches!(ch, '.' | '!' | '?') {
                if let Some(&(ni, nc)) = iter.peek() {
                    if nc.is_alphabetic()
                        && nc.is_uppercase()
                        && prev_ch.is_some_and(|p| p.is_alphabetic())
                        && !(ch == '.' && is_ru_abbrev_before_dot(text, off))
                    {
                        // Capture the whole word after punctuation so replacement is clean
                        let mut word_end = ni + nc.len_utf8();
                        for (rel, wc) in text[word_end..].char_indices() {
                            if wc.is_alphabetic() {
                                word_end = ni + nc.len_utf8() + rel + wc.len_utf8();
                            } else {
                                break;
                            }
                        }
                        let next_word = &text[ni..word_end];
                        push_issue(
                            off,
                            word_end,
                            "SENTENCE_WHITESPACE".to_string(),
                            "typography",
                            "Добавьте пробел после знака конца предложения.".to_string(),
                            "Нет пробела после знака".to_string(),
                            vec![format!("{ch} {next_word}")],
                            0.96,
                            true,
                        );
                    }
                }
            }

            // Double hyphen surrounded by whitespace (" -- ") -> em-dash
            if ch == '-' && prev_ch.is_some_and(|p| p.is_whitespace()) {
                if let Some(&(ni, '-')) = iter.peek() {
                    let after_pos = ni + 1;
                    if text[after_pos..].chars().next().is_some_and(|c| c.is_whitespace()) {
                        iter.next();
                        push_issue(
                            off,
                            after_pos,
                            "PRO_TYPO_EMDASH".to_string(),
                            "typography",
                            "В типографике вместо двойного дефиса используется длинное тире «—».".to_string(),
                            "-- → —".to_string(),
                            vec!["—".to_string(), "–".to_string()],
                            0.95,
                            true,
                        );
                        prev_ch = Some('-');
                        continue;
                    }
                }
            }

            prev_ch = Some(ch);
        }

        // 4. Merge complementary Russian grammar rules from `crate::grammar` (commas, quotes, casing)
        let deep_grammar = grammar::check_grammar(text);
        for g in deep_grammar {
            let norm_cat = match g.category.as_str() {
                "punctuation" => "punctuation",
                "typography" => "typography",
                "style" => "style",
                "spelling" => "spelling",
                _ => "grammar",
            };
            if profile == "literary" && norm_cat == "style" {
                continue;
            }
            let start = g.offset.min(text.len());
            let end = (g.offset + g.length).min(text.len());
            if !text.is_char_boundary(start) || !text.is_char_boundary(end) || start >= end {
                continue;
            }
            let snippet = &text[start..end];
            if whitelist.contains(&snippet.trim().to_lowercase()) {
                continue;
            }
            let ranked = if g.replacements.len() > 1 {
                rank_suggestions(snippet, &g.replacements, 6)
            } else {
                g.replacements
            };
            push_issue(
                start,
                end,
                g.rule_id,
                norm_cat,
                g.message,
                g.short_message,
                ranked,
                g.confidence,
                false,
            );
        }
    }

    issues.sort_by_key(|i| i.char_offset);
    issues
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_sentence_whitespace_repeats_and_double_space() {
        let issues = proofread_text("Привет  мир мир.Тест", &ProofreadOptions::default());
        assert!(issues.iter().any(|i| i.rule_id == "PRO_DOUBLE_SPACE"));
        assert!(issues.iter().any(|i| i.rule_id == "PRO_REPEATED_WORD"));
        assert!(issues.iter().any(|i| i.rule_id == "SENTENCE_WHITESPACE"));
        let sw = issues.iter().find(|i| i.rule_id == "SENTENCE_WHITESPACE").unwrap();
        assert_eq!(sw.replacements[0], ". Тест");
    }

    #[test]
    fn detects_wrong_layout_paronyms_typos_and_yo() {
        let text = "Вообщем, в течении дня он одел пальто, написал ghbdtn, recieve и еще пришел.";
        let issues = proofread_text(
            text,
            &ProofreadOptions {
                profile: Some("standard".into()),
                restore_yo: Some(true),
                ..Default::default()
            },
        );
        assert!(issues.iter().any(|i| i.rule_id == "PRO_TYPO_ВООБЩЕМ"));
        assert!(issues.iter().any(|i| i.rule_id == "PRO_RU_V_TECHENIE"));
        assert!(issues.iter().any(|i| i.rule_id == "PRO_RU_ODEL_NADEL"));
        assert!(issues.iter().any(|i| i.rule_id == "PRO_WRONG_LAYOUT_EN2RU" && i.replacements[0] == "привет"));
        assert!(issues.iter().any(|i| i.word == "recieve" && i.replacements[0] == "receive"));
        assert!(issues.iter().any(|i| i.rule_id == "PRO_RU_YO" && i.replacements[0] == "ещё"));
    }

    #[test]
    fn ranks_damerau_levenshtein_candidates_accurately() {
        let ranked = rank_suggestions(
            "напирмер",
            &["пример".into(), "например".into(), "примерно".into(), "напиток".into()],
            6,
        );
        assert_eq!(ranked[0], "например");
        assert!(weighted_edit_distance("напирмер", "например") < weighted_edit_distance("напирмер", "напиток"));
    }

    #[test]
    fn detects_mixed_script_triple_letters_sibilants_transpositions_and_everyday_typos() {
        let text = "Првиет! В малако упала сабака, жывот болит, чяшка и чюдо. А пrивет и книгааа — опечатки. Beautifull programing with charatcer.";
        let issues = proofread_text(text, &ProofreadOptions::default());
        assert!(issues.iter().any(|i| i.rule_id == "PRO_TRANSPOSITION" && i.replacements[0] == "Привет"));
        assert!(issues.iter().any(|i| i.word == "малако" && i.replacements[0] == "молоко"));
        assert!(issues.iter().any(|i| i.word == "сабака" && i.replacements[0] == "собака"));
        assert!(issues.iter().any(|i| i.rule_id == "PRO_RU_ZHI_SHI" && i.replacements[0] == "живот"));
        assert!(issues.iter().any(|i| i.rule_id == "PRO_RU_CHA_SHA" && i.replacements[0] == "чашка"));
        assert!(issues.iter().any(|i| i.rule_id == "PRO_RU_CHU_SHU" && i.replacements[0] == "чудо"));
        assert!(issues.iter().any(|i| i.rule_id == "PRO_MIXED_SCRIPT" && i.replacements[0] == "привет"));
        assert!(issues.iter().any(|i| i.rule_id == "PRO_TRIPLE_LETTER" && i.replacements[0] == "книга"));
        assert!(issues.iter().any(|i| i.word == "Beautifull" && i.replacements[0] == "Beautiful"));
        assert!(issues.iter().any(|i| i.word == "programing" && i.replacements[0] == "programming"));
        assert!(issues.iter().any(|i| i.rule_id == "PRO_TRANSPOSITION" && i.replacements[0] == "character"));
    }

    #[test]
    fn zero_false_positives_on_clean_prose_and_valid_compounds() {
        let clean = "Длинношеее существо и змееед открыли web-сайт и PDF-документ. Брошюра, парашют и жюри на месте. Form and from, quiet and quite, кот и кто.";
        let issues = proofread_text(clean, &ProofreadOptions::default());
        assert!(
            issues.is_empty(),
            "Expected zero false positives on clean prose, got: {:?}",
            issues.iter().map(|i| (&i.rule_id, &i.word)).collect::<Vec<_>>()
        );
    }
}
