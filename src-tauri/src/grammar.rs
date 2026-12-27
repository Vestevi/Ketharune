// Локальная грамматическая проверка текста (оптимизированная zero-copy потоковая версия)
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::sync::LazyLock;

static COMPLEX_CONJ_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?iu)(?:хотя|если|когда|потому что|так как|чтобы|который|которая|которое|которые)")
        .expect("complex conj regex")
});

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

#[inline]
fn extract_context_snippet(text: &str, offset: usize) -> String {
    let clamped = offset.min(text.len());
    let start_byte = text[..clamped]
        .char_indices()
        .rev()
        .nth(44)
        .map(|(i, _)| i)
        .unwrap_or(0);
    let end_rel = text[clamped..]
        .char_indices()
        .nth(60)
        .map(|(i, _)| i)
        .unwrap_or(text.len() - clamped);
    let slice = &text[start_byte..clamped + end_rel];
    let mut out = String::with_capacity(slice.len() + 6);
    out.push('…');
    out.push_str(slice);
    out.push('…');
    out
}

pub fn check_grammar(text: &str) -> Vec<GrammarIssue> {
    let mut issues = Vec::new();
    let mut push = |offset: usize,
                    length: usize,
                    rule: &str,
                    category: &str,
                    message: &str,
                    replacements: Vec<&str>,
                    confidence: f32| {
        issues.push(GrammarIssue {
            offset,
            length,
            rule_id: rule.into(),
            category: category.into(),
            message: message.into(),
            short_message: message.into(),
            replacements: replacements.into_iter().map(|s| s.to_string()).collect(),
            sentence: extract_context_snippet(text, offset),
            confidence,
        });
    };

    let punct = |c: char| matches!(c, ',' | '.' | '!' | '?' | ';' | ':' | '…');
    let letter = |c: char| c.is_alphabetic();

    // Streaming zero-allocation scan over UTF-8 char_indices (eliminates 16MB+ Vec<(usize, char)>!)
    let mut iter = text.char_indices().peekable();
    let mut prev: Option<(usize, char)> = None;
    let mut after_sent_end = false;
    let mut prev_sent_abbrev = false;

    while let Some((off, c)) = iter.next() {
        let next = iter.peek().copied();

        if after_sent_end {
            if c == ' ' {
                prev = Some((off, c));
                continue;
            }
            if letter(c) && c.is_lowercase() {
                let is_te_abbrev = prev_sent_abbrev && matches!(c, 'е' | 'ё');
                if !is_te_abbrev {
                    let up = c.to_uppercase().to_string();
                    push(
                        off,
                        c.len_utf8(),
                        "LOWER_AFTER_DOT",
                        "grammar",
                        "Слово после точки должно начинаться с заглавной",
                        vec![&up],
                        0.85,
                    );
                }
            }
            after_sent_end = false;
            prev_sent_abbrev = false;
        }

        if c == ' ' {
            if let Some((_, nc)) = next {
                if nc == ' ' {
                    push(
                        off,
                        2,
                        "DOUBLE_SPACE",
                        "typography",
                        "Двойной пробел",
                        vec![" "],
                        1.0,
                    );
                    prev = iter.next();
                    continue;
                }
                if punct(nc) {
                    push(
                        off,
                        1,
                        "SPACE_BEFORE_PUNCT",
                        "typography",
                        "Лишний пробел перед знаком препинания",
                        vec![""],
                        0.95,
                    );
                    prev = Some((off, c));
                    continue;
                }
            }
        } else if punct(c) {
            if let Some((_, nc)) = next {
                if letter(nc) {
                    let abbrev = c == '.'
                        && matches!(nc, 'е' | 'ё')
                        && prev.is_some_and(|(_, pc)| matches!(pc, 'т' | 'Т'));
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
                    prev = Some((off, c));
                    continue;
                }
                if punct(nc) && c == nc {
                    let mut rep_buf = [0u8; 4];
                    let rep = c.encode_utf8(&mut rep_buf);
                    push(
                        off,
                        c.len_utf8() * 2,
                        "REPEATED_PUNCT",
                        "typography",
                        "Повторяющийся знак препинания",
                        vec![rep],
                        0.9,
                    );
                    prev = iter.next();
                    continue;
                }
            }
            if matches!(c, '.' | '!' | '?' | '…') {
                after_sent_end = true;
                prev_sent_abbrev = c == '.' && prev.is_some_and(|(_, pc)| matches!(pc, 'т' | 'Т'));
            }
        }

        prev = Some((off, c));
    }

    // Zero-allocation consecutive repeated-word detector (reuses 2 tiny scratch buffers!)
    let mut prev_lower = String::with_capacity(32);
    let mut cur_lower = String::with_capacity(32);
    let mut prev_end = 0usize;
    let mut prev_all_alpha = false;
    let base_ptr = text.as_ptr() as usize;

    for w in text.split_whitespace() {
        let start = (w.as_ptr() as usize) - base_ptr;
        let end = start + w.len();
        cur_lower.clear();
        let mut all_alpha = !w.is_empty();
        for ch in w.chars() {
            if !ch.is_alphabetic() {
                all_alpha = false;
            }
            for lc in ch.to_lowercase() {
                cur_lower.push(lc);
            }
        }
        if prev_all_alpha && all_alpha && !cur_lower.is_empty() && prev_lower == cur_lower {
            push(
                prev_end,
                end - prev_end,
                "REPEATED_WORD",
                "grammar",
                "Повторяющееся слово",
                vec![""],
                0.8,
            );
        }
        std::mem::swap(&mut prev_lower, &mut cur_lower);
        prev_end = end;
        prev_all_alpha = all_alpha;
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

#[inline]
fn is_vowel_any_case(ch: char) -> bool {
    matches!(
        ch,
        'а' | 'е'
            | 'ё'
            | 'и'
            | 'о'
            | 'у'
            | 'ы'
            | 'э'
            | 'ю'
            | 'я'
            | 'А'
            | 'Е'
            | 'Ё'
            | 'И'
            | 'О'
            | 'У'
            | 'Ы'
            | 'Э'
            | 'Ю'
            | 'Я'
            | 'a'
            | 'e'
            | 'i'
            | 'o'
            | 'u'
            | 'y'
            | 'A'
            | 'E'
            | 'I'
            | 'O'
            | 'U'
            | 'Y'
    )
}

pub fn calculate_readability(text: &str) -> ReadabilityMetrics {
    // Single-pass zero-allocation readability scanner (words, sentences, syllables, complex words, chars, script)
    let mut words = 0usize;
    let mut sentences = 0usize;
    let mut syllables = 0usize;
    let mut complex_words = 0usize;
    let mut chars = 0usize;
    let mut has_cyrillic = false;

    let mut prev_term = false;
    let mut prev_was_vowel_global = false;
    let mut in_word = false;
    let mut word_has_alpha = false;
    let mut word_syllables = 0usize;
    let mut word_prev_vowel = false;

    for ch in text.chars() {
        if !has_cyrillic && ('\u{0400}'..='\u{04FF}').contains(&ch) {
            has_cyrillic = true;
        }
        let is_term = matches!(ch, '.' | '!' | '?' | '…');
        if is_term && !prev_term {
            sentences += 1;
        }
        prev_term = is_term;

        let vowel = is_vowel_any_case(ch);
        if vowel && !prev_was_vowel_global {
            syllables += 1;
        }
        prev_was_vowel_global = vowel;

        if ch.is_whitespace() {
            if in_word {
                if word_has_alpha {
                    words += 1;
                }
                if word_syllables.max(1) >= 3 {
                    complex_words += 1;
                }
                in_word = false;
                word_has_alpha = false;
                word_syllables = 0;
                word_prev_vowel = false;
            }
        } else {
            chars += 1;
            in_word = true;
            if ch.is_alphabetic() {
                word_has_alpha = true;
            }
            if vowel && !word_prev_vowel {
                word_syllables += 1;
            }
            word_prev_vowel = vowel;
        }
    }
    if in_word {
        if word_has_alpha {
            words += 1;
        }
        if word_syllables.max(1) >= 3 {
            complex_words += 1;
        }
    }

    sentences = sentences.max(1);
    syllables = syllables.max(1);

    if words == 0 {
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

#[inline]
fn is_stop_word(w: &str) -> bool {
    matches!(
        w,
        "и" | "в"
            | "во"
            | "на"
            | "с"
            | "со"
            | "по"
            | "для"
            | "к"
            | "ко"
            | "из"
            | "у"
            | "о"
            | "об"
            | "от"
            | "не"
            | "ни"
            | "но"
            | "а"
            | "да"
            | "же"
            | "ли"
            | "бы"
            | "то"
            | "за"
            | "до"
            | "при"
            | "над"
            | "под"
            | "the"
            | "a"
            | "an"
            | "and"
            | "or"
            | "but"
            | "in"
            | "on"
            | "at"
            | "to"
            | "for"
            | "of"
            | "with"
            | "by"
            | "is"
            | "are"
            | "was"
            | "were"
            | "be"
    )
}

pub fn analyze_complexity(text: &str) -> TextComplexity {
    // Fused single-pass analyzer with reusable scratch buffers (cuts ~1M allocations -> ~1k!)
    let mut total_words = 0usize;
    let mut unique: HashSet<String> = HashSet::with_capacity(512);
    let mut content_words = 0usize;
    let mut nouns = 0usize;
    let mut verbs = 0usize;
    let mut adjectives = 0usize;
    let mut adverbs = 0usize;
    let mut complex_words = 0usize;
    let mut passive_voice_count = 0usize;
    let mut nominalization_count = 0usize;

    let mut raw_lower = String::with_capacity(32);
    let mut clean_lower = String::with_capacity(32);

    for word in text.split_whitespace() {
        total_words += 1;

        // 1. Raw lowercased word for vocabulary uniqueness (only allocate on first unseen word!)
        raw_lower.clear();
        let mut word_syllables = 0usize;
        let mut prev_v = false;
        for ch in word.chars() {
            let v = is_vowel_any_case(ch);
            if v && !prev_v {
                word_syllables += 1;
            }
            prev_v = v;
            for lc in ch.to_lowercase() {
                raw_lower.push(lc);
            }
        }
        if !unique.contains(raw_lower.as_str()) {
            unique.insert(raw_lower.clone());
        }
        if word_syllables.max(1) >= 3 {
            complex_words += 1;
        }

        // 2. Cleaned alphabetic lowercased word (zero heap allocation!)
        let trimmed = word.trim_matches(|c: char| !c.is_alphabetic());
        if trimmed.is_empty() {
            continue;
        }
        clean_lower.clear();
        let mut char_len = 0usize;
        for ch in trimmed.chars() {
            for lc in ch.to_lowercase() {
                clean_lower.push(lc);
                char_len += 1;
            }
        }
        let lower = clean_lower.as_str();

        if !is_stop_word(lower) {
            content_words += 1;
        }
        if matches!(lower, "был" | "была" | "было" | "были") {
            passive_voice_count += 1;
        }
        if lower.ends_with("ние")
            || lower.ends_with("ание")
            || lower.ends_with("ение")
            || lower.ends_with("тие")
            || lower.ends_with("ость")
            || lower.ends_with("ство")
            || lower.ends_with("ация")
            || lower.ends_with("изация")
        {
            nominalization_count += 1;
        }

        if char_len >= 2 {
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
            } else if lower.ends_with("ый")
                || lower.ends_with("ий")
                || lower.ends_with("ой")
                || lower.ends_with("ая")
                || lower.ends_with("ое")
                || lower.ends_with("ые")
                || lower.ends_with("ие")
            {
                adjectives += 1;
            } else if lower.ends_with('о') && char_len >= 4 {
                adverbs += 1;
            } else if char_len > 2 {
                nouns += 1;
            }
        }
    }

    let vocab_richness = if total_words > 0 {
        unique.len() as f32 / total_words as f32
    } else {
        0.0
    };
    let lexical_density = if total_words > 0 {
        content_words as f32 / total_words as f32
    } else {
        0.0
    };

    let total_pos = nouns + verbs + adjectives + adverbs;
    let noun_ratio = if total_pos > 0 { nouns as f32 / total_pos as f32 } else { 0.0 };
    let verb_ratio = if total_pos > 0 { verbs as f32 / total_pos as f32 } else { 0.0 };
    let adj_ratio = if total_pos > 0 { adjectives as f32 / total_pos as f32 } else { 0.0 };
    let adv_ratio = if total_pos > 0 { adverbs as f32 / total_pos as f32 } else { 0.0 };

    // Complex sentences via compiled SIMD Regex (zero text.to_lowercase() allocation!)
    let complex_sentences = text
        .split(['.', '!', '?', '…'])
        .filter(|s| COMPLEX_CONJ_RE.is_match(s))
        .count();

    TextComplexity {
        unique_words: unique.len(),
        vocabulary_richness: (vocab_richness * 1000.0).round() / 1000.0,
        lexical_density: (lexical_density * 1000.0).round() / 1000.0,
        noun_ratio: (noun_ratio * 1000.0).round() / 1000.0,
        verb_ratio: (verb_ratio * 1000.0).round() / 1000.0,
        adjective_ratio: (adj_ratio * 1000.0).round() / 1000.0,
        adverb_ratio: (adv_ratio * 1000.0).round() / 1000.0,
        complex_words,
        complex_sentences,
        passive_voice_count,
        nominalization_count,
    }
}

#[cfg(test)]
fn count_syllables(text: &str) -> usize {
    let mut count = 0;
    let mut prev_was_vowel = false;
    for ch in text.chars() {
        let vowel = is_vowel_any_case(ch);
        if vowel && !prev_was_vowel {
            count += 1;
        }
        prev_was_vowel = vowel;
    }
    count.max(1)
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
