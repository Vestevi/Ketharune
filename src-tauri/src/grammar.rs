// Локальная грамматическая проверка текста
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GrammarIssue {
    pub offset: usize,
    pub length: usize,
    pub rule_id: String,
    pub category: String,
    pub message: String,
    pub short_message: String,
    pub replacements: Vec<String>,
    pub sentence: String,
    pub confidence: f32,
}

pub fn check_grammar(text: &str) -> Vec<GrammarIssue> {
    let mut issues = Vec::new();
    let chars: Vec<(usize, char)> = text.char_indices().collect();
    let mut push = |offset: usize,
                    length: usize,
                    rule: &str,
                    category: &str,
                    message: &str,
                    replacements: Vec<&str>,
                    confidence: f32| {
        let start = text[..offset]
            .chars()
            .rev()
            .take(45)
            .collect::<String>()
            .chars()
            .rev()
            .collect::<String>();
        let end = text[offset..].chars().take(60).collect::<String>();
        issues.push(GrammarIssue {
            offset,
            length,
            rule_id: rule.into(),
            category: category.into(),
            message: message.into(),
            short_message: message.into(),
            replacements: replacements.into_iter().map(|s| s.to_string()).collect(),
            sentence: format!("…{start}{end}…"),
            confidence,
        });
    };

    let punct = |c: char| matches!(c, ',' | '.' | '!' | '?' | ';' | ':' | '…');
    let letter = |c: char| c.is_alphabetic();

    let mut i = 0usize;
    while i < chars.len() {
        let (off, c) = chars[i];
        if c == ' ' && i + 1 < chars.len() && chars[i + 1].1 == ' ' {
            push(
                off,
                2,
                "DOUBLE_SPACE",
                "typography",
                "Двойной пробел",
                vec![" "],
                1.0,
            );
            i += 2;
            continue;
        }
        if c == ' ' && i + 1 < chars.len() && punct(chars[i + 1].1) {
            push(
                off,
                1,
                "SPACE_BEFORE_PUNCT",
                "typography",
                "Лишний пробел перед знаком препинания",
                vec![""],
                0.95,
            );
            i += 1;
            continue;
        }
        if punct(c) && i + 1 < chars.len() && letter(chars[i + 1].1) {
            let next = chars[i + 1].1;
            let abbrev = c == '.'
                && matches!(next, 'е' | 'ё')
                && i > 0
                && matches!(chars[i - 1].1, 'т' | 'Т');
            if !abbrev {
                let rep = format!("{c} ");
                push(
                    off,
                    c.len_utf8(),
                    "MISSING_SPACE",
                    "typography",
                    "Пропущен пробел после знака препинания",
                    vec![&rep],
                    0.9,
                );
            }
            i += 1;
            continue;
        }
        if punct(c) && i + 1 < chars.len() && punct(chars[i + 1].1) && c == chars[i + 1].1 {
            push(
                off,
                c.len_utf8() * 2,
                "REPEATED_PUNCT",
                "typography",
                "Повторяющийся знак препинания",
                vec![&c.to_string()],
                0.9,
            );
            i += 2;
            continue;
        }
        if c == '.' || c == '!' || c == '?' || c == '…' {
            let mut j = i + 1;
            while j < chars.len() && chars[j].1 == ' ' {
                j += 1;
            }
            let abbrev = c == '.'
                && i > 0
                && matches!(chars[i - 1].1, 'т' | 'Т')
                && j < chars.len()
                && matches!(chars[j].1, 'е' | 'ё');
            if j < chars.len() && letter(chars[j].1) && chars[j].1.is_lowercase() && !abbrev {
                let up = chars[j].1.to_uppercase().to_string();
                push(
                    chars[j].0,
                    chars[j].1.len_utf8(),
                    "LOWER_AFTER_DOT",
                    "grammar",
                    "Слово после точки должно начинаться с заглавной",
                    vec![&up],
                    0.85,
                );
            }
        }
        i += 1;
    }

    let mut words: Vec<(usize, usize, String)> = Vec::new();
    let mut cursor = 0usize;
    for w in text.split_whitespace() {
        let rel = text[cursor..].find(w).unwrap_or(0);
        let start = cursor + rel;
        let end = start + w.len();
        words.push((start, end, w.to_lowercase()));
        cursor = end;
    }
    for w in words.windows(2) {
        let (_s1, e1, l1) = &w[0];
        let (_s2, e2, l2) = &w[1];
        if l1 == l2 && !l1.is_empty() && l1.chars().all(|c| c.is_alphabetic()) {
            let from = *e1;
            push(
                from,
                e2 - from,
                "REPEATED_WORD",
                "grammar",
                "Повторяющееся слово",
                vec![""],
                0.8,
            );
        }
    }

    issues.sort_by_key(|i| i.offset);
    issues.dedup_by(|a, b| a.offset == b.offset && a.rule_id == b.rule_id);
    issues
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadabilityMetrics {
    pub flesch_reading_ease: f32,
    pub flesch_kincaid_grade: f32,
    pub gunning_fog: f32,
    pub smog_index: f32,
    pub coleman_liau: f32,
    pub automated_readability: f32,
    pub dale_chall: f32,
    pub linsear_write: f32,
    pub interpretation: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TextComplexity {
    pub unique_words: usize,
    pub vocabulary_richness: f32, // Type-token ratio
    pub lexical_density: f32,
    pub noun_ratio: f32,
    pub verb_ratio: f32,
    pub adjective_ratio: f32,
    pub adverb_ratio: f32,
    pub complex_words: usize,
    pub complex_sentences: usize,
    pub passive_voice_count: usize,
    pub nominalization_count: usize,
}

pub fn calculate_readability(text: &str) -> ReadabilityMetrics {
    let words = count_words(text);
    let sentences = count_sentences(text);
    let syllables = count_syllables(text);
    let complex_words = count_complex_words(text);

    if words == 0 || sentences == 0 {
        return ReadabilityMetrics {
            flesch_reading_ease: 0.0,
            flesch_kincaid_grade: 0.0,
            gunning_fog: 0.0,
            smog_index: 0.0,
            coleman_liau: 0.0,
            automated_readability: 0.0,
            dale_chall: 0.0,
            linsear_write: 0.0,
            interpretation: "Недостаточно текста для анализа".into(),
        };
    }

    let avg_words_per_sentence = words as f32 / sentences as f32;
    let avg_syllables_per_word = syllables as f32 / words as f32;

    // Flesch Reading Ease: Oborneva coefficients for Cyrillic prose, standard Flesch for Latin.
    let has_cyrillic = text.chars().any(|c| ('\u{0400}'..='\u{04FF}').contains(&c));
    let flesch = if has_cyrillic {
        206.835 - 1.3 * avg_words_per_sentence - 60.1 * avg_syllables_per_word
    } else {
        206.835 - 1.015 * avg_words_per_sentence - 84.6 * avg_syllables_per_word
    };

    // Flesch-Kincaid Grade Level
    let fk_grade = 0.39 * avg_words_per_sentence + 11.8 * avg_syllables_per_word - 15.59;

    // Gunning Fog Index
    let fog = 0.4 * (avg_words_per_sentence + 100.0 * (complex_words as f32 / words as f32));

    // SMOG Index
    let smog = 1.0430 * ((complex_words as f32 * (30.0 / sentences as f32)).sqrt()) + 3.1291;

    // Coleman-Liau Index
    let chars = text.chars().filter(|c| !c.is_whitespace()).count();
    let l = (chars as f32 / words as f32) * 100.0;
    let s = (sentences as f32 / words as f32) * 100.0;
    let coleman = 0.0588 * l - 0.296 * s - 15.8;

    // Automated Readability Index
    let ari = 4.71 * (chars as f32 / words as f32) + 0.5 * avg_words_per_sentence - 21.43;

    // Dale-Chall (упрощённая версия)
    let difficult_words = complex_words as f32 / words as f32 * 100.0;
    let dale = 0.1579 * difficult_words + 0.0496 * avg_words_per_sentence;

    // Linsear Write Formula
    let easy_words = words.saturating_sub(complex_words);
    let linsear = ((easy_words as f32 + complex_words as f32 * 3.0) / sentences as f32 - 2.0) / 2.0;

    let interpretation = interpret_readability(flesch);

    ReadabilityMetrics {
        flesch_reading_ease: (flesch * 10.0).round() / 10.0,
        flesch_kincaid_grade: (fk_grade * 10.0).round() / 10.0,
        gunning_fog: (fog * 10.0).round() / 10.0,
        smog_index: (smog * 10.0).round() / 10.0,
        coleman_liau: (coleman * 10.0).round() / 10.0,
        automated_readability: (ari * 10.0).round() / 10.0,
        dale_chall: (dale * 10.0).round() / 10.0,
        linsear_write: (linsear * 10.0).round() / 10.0,
        interpretation,
    }
}

fn interpret_readability(flesch: f32) -> String {
    if flesch >= 90.0 {
        "Очень легко читать (5-й класс)".into()
    } else if flesch >= 80.0 {
        "Легко читать (6-й класс)".into()
    } else if flesch >= 70.0 {
        "Довольно легко (7-й класс)".into()
    } else if flesch >= 60.0 {
        "Стандартно (8-9 класс)".into()
    } else if flesch >= 50.0 {
        "Довольно трудно (10-12 класс)".into()
    } else if flesch >= 30.0 {
        "Трудно (студент)".into()
    } else {
        "Очень трудно (профессионал)".into()
    }
}

pub fn analyze_complexity(text: &str) -> TextComplexity {
    let words: Vec<&str> = text.split_whitespace().collect();
    let unique: std::collections::HashSet<String> =
        words.iter().map(|w| w.to_lowercase()).collect();

    let vocab_richness = if !words.is_empty() {
        unique.len() as f32 / words.len() as f32
    } else {
        0.0
    };

    let content_words = count_content_words(text);
    let lexical_density = if !words.is_empty() {
        content_words as f32 / words.len() as f32
    } else {
        0.0
    };

    let (nouns, verbs, adjectives, adverbs) = count_pos_distribution(text);
    let total_pos = nouns + verbs + adjectives + adverbs;

    let noun_ratio = if total_pos > 0 {
        nouns as f32 / total_pos as f32
    } else {
        0.0
    };
    let verb_ratio = if total_pos > 0 {
        verbs as f32 / total_pos as f32
    } else {
        0.0
    };
    let adj_ratio = if total_pos > 0 {
        adjectives as f32 / total_pos as f32
    } else {
        0.0
    };
    let adv_ratio = if total_pos > 0 {
        adverbs as f32 / total_pos as f32
    } else {
        0.0
    };

    TextComplexity {
        unique_words: unique.len(),
        vocabulary_richness: (vocab_richness * 1000.0).round() / 1000.0,
        lexical_density: (lexical_density * 1000.0).round() / 1000.0,
        noun_ratio: (noun_ratio * 1000.0).round() / 1000.0,
        verb_ratio: (verb_ratio * 1000.0).round() / 1000.0,
        adjective_ratio: (adj_ratio * 1000.0).round() / 1000.0,
        adverb_ratio: (adv_ratio * 1000.0).round() / 1000.0,
        complex_words: count_complex_words(text),
        complex_sentences: count_complex_sentences(text),
        passive_voice_count: count_passive_voice(text),
        nominalization_count: count_nominalizations(text),
    }
}

fn count_words(text: &str) -> usize {
    text.split_whitespace()
        .filter(|w| w.chars().any(|c| c.is_alphabetic()))
        .count()
}

fn count_sentences(text: &str) -> usize {
    let mut count = 0usize;
    let mut prev_term = false;
    for c in text.chars() {
        let is_term = matches!(c, '.' | '!' | '?' | '…');
        if is_term && !prev_term {
            count += 1;
        }
        prev_term = is_term;
    }
    count.max(1)
}

fn is_vowel(ch: char) -> bool {
    matches!(
        ch,
        'а' | 'е' | 'ё' | 'и' | 'о' | 'у' | 'ы' | 'э' | 'ю' | 'я' | 'a' | 'e' | 'i' | 'o' | 'u' | 'y'
    )
}

fn count_syllables(text: &str) -> usize {
    // Упрощённый подсчёт слогов по гласным без лишних аллокаций
    let mut count = 0;
    let mut prev_was_vowel = false;

    for ch in text.chars() {
        let vowel = ch.to_lowercase().any(is_vowel);
        if vowel && !prev_was_vowel {
            count += 1;
        }
        prev_was_vowel = vowel;
    }

    count.max(1)
}

fn count_complex_words(text: &str) -> usize {
    text.split_whitespace()
        .filter(|word| count_syllables(word) >= 3)
        .count()
}

fn clean_word(word: &str) -> String {
    word.trim_matches(|c: char| !c.is_alphabetic())
        .to_lowercase()
}

fn count_content_words(text: &str) -> usize {
    // Подсчёт значимых слов (не служебных) по точному совпадению
    const STOP_WORDS: &[&str] = &[
        "и", "в", "во", "на", "с", "со", "по", "для", "к", "ко", "из", "у", "о", "об", "от",
        "не", "ни", "но", "а", "да", "же", "ли", "бы", "то", "за", "до", "при", "над", "под",
        "the", "a", "an", "and", "or", "but", "in", "on", "at", "to", "for", "of", "with", "by",
        "is", "are", "was", "were", "be",
    ];

    text.split_whitespace()
        .filter(|word| {
            let lower = clean_word(word);
            !lower.is_empty() && !STOP_WORDS.contains(&lower.as_str())
        })
        .count()
}

fn count_pos_distribution(text: &str) -> (usize, usize, usize, usize) {
    // Упрощённое определение частей речи по окончаниям (с очисткой пунктуации и подсчётом символов)
    let mut nouns = 0;
    let mut verbs = 0;
    let mut adjectives = 0;
    let mut adverbs = 0;

    for word in text.split_whitespace() {
        let lower = clean_word(word);
        let char_len = lower.chars().count();
        if char_len < 2 {
            continue;
        }

        // Русские глаголы
        if lower.ends_with("ать")
            || lower.ends_with("ять")
            || lower.ends_with("ить")
            || lower.ends_with("еть")
            || lower.ends_with("ет")
            || lower.ends_with("ит")
            || lower.ends_with("ал")
            || lower.ends_with("ала")
            || lower.ends_with("али")
        {
            verbs += 1;
        }
        // Русские прилагательные
        else if lower.ends_with("ый")
            || lower.ends_with("ий")
            || lower.ends_with("ой")
            || lower.ends_with("ая")
            || lower.ends_with("ое")
            || lower.ends_with("ые")
            || lower.ends_with("ие")
        {
            adjectives += 1;
        }
        // Русские наречия (от 4 букв, чтобы не захватывать «но», «то», «кто», «что»)
        else if lower.ends_with('о') && char_len >= 4 {
            adverbs += 1;
        }
        // По умолчанию считаем существительным
        else if char_len > 2 {
            nouns += 1;
        }
    }

    (nouns, verbs, adjectives, adverbs)
}

fn count_complex_sentences(text: &str) -> usize {
    // Предложения с союзами считаем сложными
    const CONJUNCTIONS: &[&str] = &[
        "хотя",
        "если",
        "когда",
        "потому что",
        "так как",
        "чтобы",
        "который",
        "которая",
        "которое",
        "которые",
    ];
    let lower = text.to_lowercase();
    lower
        .split(['.', '!', '?', '…'])
        .filter(|s| CONJUNCTIONS.iter().any(|conj| s.contains(conj)))
        .count()
}

fn count_passive_voice(text: &str) -> usize {
    // Пассивный залог: точное совпадение служебных слов «был / была / было / были»
    const PASSIVE_MARKERS: &[&str] = &["был", "была", "было", "были"];
    text.split_whitespace()
        .filter(|w| {
            let lower = clean_word(w);
            PASSIVE_MARKERS.contains(&lower.as_str())
        })
        .count()
}

fn count_nominalizations(text: &str) -> usize {
    // Отглагольные существительные
    const SUFFIXES: &[&str] = &[
        "ние",
        "ание",
        "ение",
        "тие",
        "ость",
        "ство",
        "ация",
        "изация",
    ];

    text.split_whitespace()
        .filter(|word| {
            let lower = clean_word(word);
            SUFFIXES.iter().any(|suffix| lower.ends_with(suffix))
        })
        .count()
}

pub fn suggest_simplifications(text: &str) -> Vec<(String, String)> {
    let mut suggestions = Vec::new();
    let lower = text.to_lowercase();

    let complex_phrases = [
        ("в настоящее время", "сейчас"),
        ("в связи с тем что", "так как"),
        ("по причине того что", "потому что"),
        ("в целях", "чтобы"),
        ("осуществлять", "делать"),
        ("производить", "делать"),
        ("является", "есть"),
    ];

    for (complex, simple) in &complex_phrases {
        if lower.contains(complex) {
            suggestions.push((complex.to_string(), simple.to_string()));
        }
    }

    suggestions
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn calculates_readability_metrics() {
        let text = "Море было спокойным. Волны плескались у берега. Чайки кружили над водой.";
        let metrics = calculate_readability(text);
        assert!(metrics.flesch_reading_ease > 0.0);
    }

    #[test]
    fn detects_typography_and_repeated_words() {
        let issues = check_grammar("Привет  мир мир");
        assert!(issues.iter().any(|i| i.rule_id == "DOUBLE_SPACE"));
        assert!(issues.iter().any(|i| i.rule_id == "REPEATED_WORD"));
        assert!(check_grammar("Тест.Тест")
            .iter()
            .any(|i| i.rule_id == "MISSING_SPACE"));
        assert_eq!(
            check_grammar("a   b")
                .iter()
                .filter(|i| i.rule_id == "DOUBLE_SPACE")
                .count(),
            1
        );
        assert_eq!(
            check_grammar("a...b")
                .iter()
                .filter(|i| i.rule_id == "REPEATED_PUNCT")
                .count(),
            1
        );
    }

    #[test]
    fn counts_syllables_correctly() {
        assert!(count_syllables("море") >= 2);
        assert!(count_syllables("спокойный") >= 3);
    }

    #[test]
    fn missing_space_preserves_punctuation_and_metrics_are_accurate() {
        let issues = check_grammar("Тест.Тест");
        let ms = issues.iter().find(|i| i.rule_id == "MISSING_SPACE").unwrap();
        assert_eq!(ms.replacements, vec![". "]);

        let c = analyze_complexity("Время, книга и слово забыл был была.");
        assert!(c.lexical_density > 0.5);
        assert_eq!(c.passive_voice_count, 2); // "был" и "была", не "забыл"
    }
}
