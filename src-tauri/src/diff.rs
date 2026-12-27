use serde::Serialize;

use crate::asm_kernels::asm_crc32c_u64;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiffRow {
    pub kind: String,
    pub text: String,
}

pub fn diff_lines(before: &str, after: &str) -> Vec<DiffRow> {
    let a: Vec<&str> = before.lines().collect();
    let b: Vec<&str> = after.lines().collect();

    // Trim common prefix and suffix first so large documents with localized edits diff accurately.
    let mut prefix = 0usize;
    let min_len = a.len().min(b.len());
    while prefix < min_len && a[prefix] == b[prefix] {
        prefix += 1;
    }

    let mut suffix = 0usize;
    while suffix < (min_len - prefix)
        && a[a.len() - 1 - suffix] == b[b.len() - 1 - suffix]
    {
        suffix += 1;
    }

    let a_mid = &a[prefix..a.len() - suffix];
    let b_mid = &b[prefix..b.len() - suffix];

    let n = a_mid.len();
    let m = b_mid.len();
    if n > 700 || m > 700 || n.saturating_mul(m) > 180_000 {
        return vec![DiffRow {
            kind: "note".into(),
            text: "Фрагмент слишком велик для построчного сравнения. Откройте снимок целиком и читайте рядом.".into(),
        }];
    }

    // Pre-hash mid lines with SSE4.2 hardware CRC32C so non-matching LCS DP cells reject in 1 CPU cycle!
    let a_hashes: Vec<u64> = a_mid.iter().map(|s| asm_crc32c_u64(s.as_bytes())).collect();
    let b_hashes: Vec<u64> = b_mid.iter().map(|s| asm_crc32c_u64(s.as_bytes())).collect();

    // Flat DP table (single allocation instead of n + 1 heap vectors).
    let stride = m + 1;
    let mut dp = vec![0u16; (n + 1) * stride];
    for i in 1..=n {
        let row = i * stride;
        let prev_row = (i - 1) * stride;
        let ah = a_hashes[i - 1];
        let a_line = a_mid[i - 1];
        for j in 1..=m {
            dp[row + j] = if ah == b_hashes[j - 1] && a_line == b_mid[j - 1] {
                dp[prev_row + j - 1].saturating_add(1)
            } else {
                dp[prev_row + j].max(dp[row + j - 1])
            };
        }
    }

    let mut mid_rows = Vec::with_capacity(n + m);
    let mut i = n;
    let mut j = m;
    while i > 0 && j > 0 {
        if a_mid[i - 1] == b_mid[j - 1] {
            mid_rows.push(DiffRow {
                kind: "same".into(),
                text: a_mid[i - 1].to_string(),
            });
            i -= 1;
            j -= 1;
        } else if dp[(i - 1) * stride + j] >= dp[i * stride + j - 1] {
            mid_rows.push(DiffRow {
                kind: "del".into(),
                text: a_mid[i - 1].to_string(),
            });
            i -= 1;
        } else {
            mid_rows.push(DiffRow {
                kind: "add".into(),
                text: b_mid[j - 1].to_string(),
            });
            j -= 1;
        }
    }
    while i > 0 {
        mid_rows.push(DiffRow {
            kind: "del".into(),
            text: a_mid[i - 1].to_string(),
        });
        i -= 1;
    }
    while j > 0 {
        mid_rows.push(DiffRow {
            kind: "add".into(),
            text: b_mid[j - 1].to_string(),
        });
        j -= 1;
    }
    mid_rows.reverse();

    const CONTEXT_LINES: usize = 5;
    let prefix_skip = prefix.saturating_sub(CONTEXT_LINES);
    let suffix_keep = suffix.min(CONTEXT_LINES);
    let suffix_skip = suffix.saturating_sub(CONTEXT_LINES);

    let mut rows = Vec::with_capacity(
        (prefix - prefix_skip) + mid_rows.len() + suffix_keep + 2,
    );
    if prefix_skip > 0 {
        rows.push(DiffRow {
            kind: "note".into(),
            text: format!("… пропущено без изменений: {prefix_skip} строк …"),
        });
    }
    for &line in &a[prefix_skip..prefix] {
        rows.push(DiffRow {
            kind: "same".into(),
            text: line.to_string(),
        });
    }
    rows.extend(mid_rows);
    let suffix_start = a.len() - suffix;
    for &line in &a[suffix_start..suffix_start + suffix_keep] {
        rows.push(DiffRow {
            kind: "same".into(),
            text: line.to_string(),
        });
    }
    if suffix_skip > 0 {
        rows.push(DiffRow {
            kind: "note".into(),
            text: format!("… пропущено без изменений: {suffix_skip} строк …"),
        });
    }

    if rows.len() > 500 {
        rows.truncate(500);
        rows.push(DiffRow {
            kind: "note".into(),
            text: "Показаны первые 500 строк сравнения.".into(),
        });
    }
    rows
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn marks_added_and_removed_lines() {
        let rows = diff_lines("один\nдва\nтри", "один\nдва\nчетыре");
        assert!(rows.iter().any(|r| r.kind == "del" && r.text == "три"));
        assert!(rows.iter().any(|r| r.kind == "add" && r.text == "четыре"));
        assert!(rows.iter().any(|r| r.kind == "same" && r.text == "один"));
    }

    #[test]
    fn diffs_large_documents_with_localized_changes() {
        let prefix = "Одинаковая строка\n".repeat(400);
        let suffix = "Хвост главы\n".repeat(400);
        let before = format!("{prefix}старый абзац\n{suffix}");
        let after = format!("{prefix}новый абзац\n{suffix}");
        let rows = diff_lines(&before, &after);
        assert!(rows.iter().any(|r| r.kind == "del" && r.text == "старый абзац"));
        assert!(rows.iter().any(|r| r.kind == "add" && r.text == "новый абзац"));
    }
}
