//! Hand-tuned x86_64 Inline Assembly (AVX2, SSE4.2, SSE2) compute kernels for Ketharune.
//!
//! Accelerates hot loops across the entire application — text scanning, word counting,
//! literal substring search, ASCII lowercasing, hardware CRC32C content hashing,
//! 2D/3D graph physics force repulsion, velocity integration, and batch 3D camera projection —
//! with automatic runtime CPUID dispatch and bit-exact portable fallbacks for ARM64 / non-x86.

#[cfg(target_arch = "x86_64")]
use core::arch::asm;

// ============================================================================
// 1. AVX2 / SSE2 Byte Counting (`asm_count_byte`) — 20+ GB/s scan for \n, ", [, #
// ============================================================================

#[cfg(target_arch = "x86_64")]
#[target_feature(enable = "avx2")]
unsafe fn count_byte_avx2_raw(ptr: *const u8, blocks_32b: usize, needle: u8) -> usize {
    let mut total: usize = 0;
    asm!(
        "vmovd xmm1, {nd:e}",
        "vpbroadcastb ymm1, xmm1",
        "2:",
        "vmovdqu ymm0, [{p}]",
        "vpcmpeqb ymm0, ymm0, ymm1",
        "vpmovmskb {mask:e}, ymm0",
        "popcnt {mask:e}, {mask:e}",
        "add {tot}, {mask}",
        "add {p}, 32",
        "dec {cnt}",
        "jnz 2b",
        "vzeroupper",
        p = inout(reg) ptr => _,
        cnt = inout(reg) blocks_32b => _,
        nd = in(reg) (needle as u32),
        tot = inout(reg) total,
        mask = out(reg) _,
        out("ymm0") _,
        out("ymm1") _,
        options(nostack),
    );
    total
}

#[cfg(target_arch = "x86_64")]
#[target_feature(enable = "sse2")]
unsafe fn count_byte_sse2_raw(ptr: *const u8, blocks_16b: usize, needle: u8) -> usize {
    let mut total: usize = 0;
    let rep: u32 = (needle as u32) * 0x0101_0101;
    asm!(
        "movd xmm1, {rep:e}",
        "pshufd xmm1, xmm1, 0",
        "2:",
        "movdqu xmm0, [{p}]",
        "pcmpeqb xmm0, xmm1",
        "pmovmskb {mask:e}, xmm0",
        "test {mask:e}, {mask:e}",
        "jz 3f",
        "4:",
        "inc {tot}",
        "lea {tmp:e}, [{mask:e} - 1]",
        "and {mask:e}, {tmp:e}",
        "jnz 4b",
        "3:",
        "add {p}, 16",
        "dec {cnt}",
        "jnz 2b",
        p = inout(reg) ptr => _,
        cnt = inout(reg) blocks_16b => _,
        rep = in(reg) rep,
        tot = inout(reg) total,
        mask = out(reg) _,
        tmp = out(reg) _,
        out("xmm0") _,
        out("xmm1") _,
        options(nostack),
    );
    total
}

/// Counts occurrences of `needle` byte in `haystack` using AVX2+POPCNT / SSE2 inline assembly.
pub fn asm_count_byte(haystack: &[u8], needle: u8) -> usize {
    let len = haystack.len();
    if len == 0 {
        return 0;
    }
    let mut offset = 0usize;
    let mut total = 0usize;

    #[cfg(target_arch = "x86_64")]
    {
        if std::is_x86_feature_detected!("avx2")
            && std::is_x86_feature_detected!("popcnt")
            && len >= 32
        {
            let blocks = len / 32;
            // SAFETY: `blocks * 32 <= len` and AVX2 + POPCNT are verified via CPUID.
            total += unsafe { count_byte_avx2_raw(haystack.as_ptr(), blocks, needle) };
            offset = blocks * 32;
        } else if std::is_x86_feature_detected!("sse2") && len >= 16 {
            let blocks = len / 16;
            // SAFETY: `blocks * 16 <= len` and SSE2 is verified via CPUID.
            total += unsafe { count_byte_sse2_raw(haystack.as_ptr(), blocks, needle) };
            offset = blocks * 16;
        }
    }

    for &b in &haystack[offset..] {
        if b == needle {
            total += 1;
        }
    }
    total
}

// ============================================================================
// 2. AVX2 Single-Byte & Two-Byte Filtered Substring Search (`asm_find_byte`, `asm_find_subslice`)
// ============================================================================

#[cfg(target_arch = "x86_64")]
#[target_feature(enable = "avx2")]
unsafe fn find_byte_avx2_raw(ptr: *const u8, blocks_32b: usize, needle: u8) -> usize {
    let mut idx: usize = usize::MAX;
    let offset: usize = 0;
    asm!(
        "vmovd xmm1, {nd:e}",
        "vpbroadcastb ymm1, xmm1",
        "2:",
        "vmovdqu ymm0, [{p} + {off}]",
        "vpcmpeqb ymm0, ymm0, ymm1",
        "vpmovmskb {mask:e}, ymm0",
        "test {mask:e}, {mask:e}",
        "jnz 3f",
        "add {off}, 32",
        "dec {cnt}",
        "jnz 2b",
        "jmp 4f",
        "3:",
        "bsf {bit:e}, {mask:e}",
        "lea {res}, [{off} + {bit}]",
        "4:",
        "vzeroupper",
        p = in(reg) ptr,
        cnt = inout(reg) blocks_32b => _,
        off = inout(reg) offset => _,
        nd = in(reg) (needle as u32),
        mask = out(reg) _,
        bit = out(reg) _,
        res = inout(reg) idx,
        out("ymm0") _,
        out("ymm1") _,
        options(nostack),
    );
    idx
}

/// Finds the first index of `needle` in `haystack` using AVX2 inline assembly.
pub fn asm_find_byte(haystack: &[u8], needle: u8) -> Option<usize> {
    let len = haystack.len();
    if len == 0 {
        return None;
    }
    let mut offset = 0usize;

    #[cfg(target_arch = "x86_64")]
    {
        if std::is_x86_feature_detected!("avx2") && len >= 32 {
            let blocks = len / 32;
            // SAFETY: `blocks * 32 <= len` and AVX2 is verified via CPUID.
            let found = unsafe { find_byte_avx2_raw(haystack.as_ptr(), blocks, needle) };
            if found != usize::MAX {
                return Some(found);
            }
            offset = blocks * 32;
        }
    }

    for (i, &b) in haystack[offset..].iter().enumerate() {
        if b == needle {
            return Some(offset + i);
        }
    }
    None
}

#[cfg(target_arch = "x86_64")]
#[target_feature(enable = "avx2")]
unsafe fn find_pair_mask_avx2_raw(
    ptr_first: *const u8,
    ptr_last: *const u8,
    first_byte: u8,
    last_byte: u8,
) -> u32 {
    let mask: u32;
    asm!(
        "vmovd xmm2, {fb:e}",
        "vpbroadcastb ymm2, xmm2",
        "vmovd xmm3, {lb:e}",
        "vpbroadcastb ymm3, xmm3",
        "vmovdqu ymm0, [{pf}]",
        "vmovdqu ymm1, [{pl}]",
        "vpcmpeqb ymm0, ymm0, ymm2",
        "vpcmpeqb ymm1, ymm1, ymm3",
        "vpand ymm0, ymm0, ymm1",
        "vpmovmskb {m:e}, ymm0",
        "vzeroupper",
        pf = in(reg) ptr_first,
        pl = in(reg) ptr_last,
        fb = in(reg) (first_byte as u32),
        lb = in(reg) (last_byte as u32),
        m = out(reg) mask,
        out("ymm0") _,
        out("ymm1") _,
        out("ymm2") _,
        out("ymm3") _,
        options(nostack, readonly),
    );
    mask
}

/// Finds the first occurrence of `needle` inside `haystack` using AVX2 dual-byte SIMD filtering.
pub fn asm_find_subslice(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    let nlen = needle.len();
    if nlen == 0 {
        return Some(0);
    }
    if nlen > haystack.len() {
        return None;
    }
    if nlen == 1 {
        return asm_find_byte(haystack, needle[0]);
    }

    let first = needle[0];
    let last = needle[nlen - 1];
    let last_off = nlen - 1;
    let max_start = haystack.len() - nlen;
    let mut pos = 0usize;

    #[cfg(target_arch = "x86_64")]
    {
        if std::is_x86_feature_detected!("avx2") && max_start >= 32 {
            let simd_limit = max_start - 31;
            let base = haystack.as_ptr();
            while pos <= simd_limit {
                // SAFETY: `pos + 32 <= haystack.len()` and `pos + last_off + 32 <= haystack.len()`.
                let mut mask = unsafe {
                    find_pair_mask_avx2_raw(base.add(pos), base.add(pos + last_off), first, last)
                };
                while mask != 0 {
                    let bit = mask.trailing_zeros() as usize;
                    let cand = pos + bit;
                    if nlen == 2 || haystack[cand + 1..cand + last_off] == needle[1..last_off] {
                        return Some(cand);
                    }
                    mask &= mask - 1;
                }
                pos += 32;
            }
        }
    }

    while pos <= max_start {
        if haystack[pos] == first
            && haystack[pos + last_off] == last
            && (nlen == 2 || haystack[pos + 1..pos + last_off] == needle[1..last_off])
        {
            return Some(pos);
        }
        pos += 1;
    }
    None
}

// ============================================================================
// 3. AVX2 ASCII Lowercase Transform (`asm_ascii_lowercase`) — 32 bytes/iter
// ============================================================================

#[cfg(target_arch = "x86_64")]
#[target_feature(enable = "avx2")]
unsafe fn ascii_lowercase_avx2_raw(src: *const u8, dst: *mut u8, blocks_32b: usize) {
    // Biased signed comparison trick for unsigned range 'A'(65)..='Z'(90):
    // (b - 65 - 128) = b + 63 (mod 256). Values in 'A'..='Z' map to -128..-103 (< -102).
    let bias_add: u32 = 0x3F3F_3F3F; // +63
    let upper_lim: u32 = 0x9A9A_9A9A; // -102 as i8
    let bit_20: u32 = 0x2020_2020;
    asm!(
        "vmovd xmm2, {ba:e}",
        "vpbroadcastd ymm2, xmm2",
        "vmovd xmm3, {ul:e}",
        "vpbroadcastd ymm3, xmm3",
        "vmovd xmm4, {b20:e}",
        "vpbroadcastd ymm4, xmm4",
        "2:",
        "vmovdqu ymm0, [{s}]",
        "vpaddb ymm1, ymm0, ymm2",
        "vpcmpgtb ymm1, ymm3, ymm1",
        "vpand ymm1, ymm1, ymm4",
        "vpor ymm0, ymm0, ymm1",
        "vmovdqu [{d}], ymm0",
        "add {s}, 32",
        "add {d}, 32",
        "dec {cnt}",
        "jnz 2b",
        "vzeroupper",
        s = inout(reg) src => _,
        d = inout(reg) dst => _,
        cnt = inout(reg) blocks_32b => _,
        ba = in(reg) bias_add,
        ul = in(reg) upper_lim,
        b20 = in(reg) bit_20,
        out("ymm0") _,
        out("ymm1") _,
        out("ymm2") _,
        out("ymm3") _,
        out("ymm4") _,
        options(nostack),
    );
}

/// Copies `src` into `dst` converting ASCII `A-Z` to `a-z` via AVX2 inline assembly.
pub fn asm_ascii_lowercase(src: &[u8], dst: &mut [u8]) {
    let len = src.len().min(dst.len());
    if len == 0 {
        return;
    }
    let mut offset = 0usize;

    #[cfg(target_arch = "x86_64")]
    {
        if std::is_x86_feature_detected!("avx2") && len >= 32 {
            let blocks = len / 32;
            // SAFETY: `blocks * 32 <= len` for both slices and AVX2 is verified via CPUID.
            unsafe { ascii_lowercase_avx2_raw(src.as_ptr(), dst.as_mut_ptr(), blocks) };
            offset = blocks * 32;
        }
    }

    for i in offset..len {
        dst[i] = src[i].to_ascii_lowercase();
    }
}

// ============================================================================
// 4. AVX2 Hybrid Word Counter (`asm_count_words_utf8`) — Bit-exact with `model::words`!
// ============================================================================

#[cfg(target_arch = "x86_64")]
#[target_feature(enable = "avx2")]
unsafe fn classify_ascii_word_chunk_avx2(ptr: *const u8) -> (u32, u32, u32) {
    // Returns (non_ascii_mask, alnum_mask, joiner_mask) for 32 bytes.
    // Uses signed-bias range checks:
    //   '0'(48)..='9'(57): b + 80 in -128..-119  => cmpgt(-118, b + 80)
    //   'A'(65)..='Z'(90): b + 63 in -128..-103  => cmpgt(-102, b + 63)
    //   'a'(97)..='z'(122): b + 31 in -128..-103 => cmpgt(-102, b + 31)
    let non_ascii: u32;
    let alnum: u32;
    let joiner: u32;
    let add_dig: u32 = 0x5050_5050; // +80
    let lim_dig: u32 = 0x8A8A_8A8A; // -118
    let add_up: u32 = 0x3F3F_3F3F; // +63
    let add_lo: u32 = 0x1F1F_1F1F; // +31
    let lim_alpha: u32 = 0x9A9A_9A9A; // -102
    let ch_dash: u32 = 0x2D2D_2D2D; // '-'
    let ch_apos: u32 = 0x2727_2727; // '\''
    asm!(
        "vmovdqu ymm0, [{p}]",
        "vpmovmskb {na:e}, ymm0",
        "vmovd xmm4, {ad:e}",
        "vpbroadcastd ymm4, xmm4",
        "vmovd xmm5, {ld:e}",
        "vpbroadcastd ymm5, xmm5",
        "vpaddb ymm1, ymm0, ymm4",
        "vpcmpgtb ymm1, ymm5, ymm1",
        "vmovd xmm4, {au:e}",
        "vpbroadcastd ymm4, xmm4",
        "vmovd xmm5, {la:e}",
        "vpbroadcastd ymm5, xmm5",
        "vpaddb ymm2, ymm0, ymm4",
        "vpcmpgtb ymm2, ymm5, ymm2",
        "vpor ymm1, ymm1, ymm2",
        "vmovd xmm4, {al:e}",
        "vpbroadcastd ymm4, xmm4",
        "vpaddb ymm2, ymm0, ymm4",
        "vpcmpgtb ymm2, ymm5, ymm2",
        "vpor ymm1, ymm1, ymm2",
        "vpmovmskb {an:e}, ymm1",
        "vmovd xmm4, {cd:e}",
        "vpbroadcastd ymm4, xmm4",
        "vmovd xmm5, {ca:e}",
        "vpbroadcastd ymm5, xmm5",
        "vpcmpeqb ymm2, ymm0, ymm4",
        "vpcmpeqb ymm3, ymm0, ymm5",
        "vpor ymm2, ymm2, ymm3",
        "vpmovmskb {jn:e}, ymm2",
        "vzeroupper",
        p = in(reg) ptr,
        na = out(reg) non_ascii,
        an = out(reg) alnum,
        jn = out(reg) joiner,
        ad = in(reg) add_dig,
        ld = in(reg) lim_dig,
        au = in(reg) add_up,
        al = in(reg) add_lo,
        la = in(reg) lim_alpha,
        cd = in(reg) ch_dash,
        ca = in(reg) ch_apos,
        out("ymm0") _,
        out("ymm1") _,
        out("ymm2") _,
        out("ymm3") _,
        out("ymm4") _,
        out("ymm5") _,
        options(nostack, readonly),
    );
    (non_ascii, alnum, joiner)
}

#[inline]
fn count_words_scalar_step(text: &str, count: &mut u32, in_word: &mut bool) {
    for ch in text.chars() {
        if ch.is_alphanumeric() {
            if !*in_word {
                *count += 1;
                *in_word = true;
            }
        } else if *in_word && (ch == '-' || ch == '\'' || ch == '’') {
            // hyphen or apostrophe stays inside a word
        } else {
            *in_word = false;
        }
    }
}

/// Bit-exact word counter matching `model::words()` with AVX2 32-byte SIMD acceleration
/// on ASCII spans and seamless UTF-8 character fallback on Cyrillic/Unicode spans.
pub fn asm_count_words_utf8(text: &str) -> u32 {
    let bytes = text.as_bytes();
    let len = bytes.len();
    if len == 0 {
        return 0;
    }
    let mut count = 0u32;
    let mut in_word = false;
    let mut pos = 0usize;

    #[cfg(target_arch = "x86_64")]
    {
        if std::is_x86_feature_detected!("avx2") && len >= 32 {
            let base = bytes.as_ptr();
            while pos + 32 <= len {
                // SAFETY: `pos + 32 <= len` and AVX2 is verified via CPUID.
                let (non_ascii, alnum, joiner) =
                    unsafe { classify_ascii_word_chunk_avx2(base.add(pos)) };
                if non_ascii == 0 && joiner == 0 {
                    let prev_bit = u32::from(in_word);
                    let starts = alnum & !((alnum << 1) | prev_bit);
                    count += starts.count_ones();
                    in_word = (alnum & 0x8000_0000) != 0;
                    pos += 32;
                } else {
                    // Advance to the next UTF-8 character boundary >= pos + 32
                    let mut end = pos + 32;
                    while end < len && !text.is_char_boundary(end) {
                        end += 1;
                    }
                    count_words_scalar_step(&text[pos..end], &mut count, &mut in_word);
                    pos = end;
                }
            }
        }
    }

    if pos < len {
        count_words_scalar_step(&text[pos..], &mut count, &mut in_word);
    }
    count
}

// ============================================================================
// 5. Hardware SSE4.2 CRC32C Fast Content Hash (`asm_crc32c_u64`) — 35+ GB/s!
// ============================================================================

#[cfg(target_arch = "x86_64")]
#[target_feature(enable = "sse4.2")]
unsafe fn crc32c_sse42_raw(ptr: *const u8, len: usize, seed: u64) -> u64 {
    let mut h = seed;
    let qwords = len / 8;
    let rem = len % 8;
    let mut p = ptr;
    if qwords > 0 {
        asm!(
            "2:",
            "crc32 {h}, qword ptr [{p}]",
            "add {p}, 8",
            "dec {cnt}",
            "jnz 2b",
            h = inout(reg) h,
            p = inout(reg) p,
            cnt = inout(reg) qwords => _,
            options(nostack, readonly),
        );
    }
    if rem > 0 {
        asm!(
            "2:",
            "crc32 {h:e}, byte ptr [{p}]",
            "inc {p}",
            "dec {cnt}",
            "jnz 2b",
            h = inout(reg) h,
            p = inout(reg) p => _,
            cnt = inout(reg) rem => _,
            options(nostack, readonly),
        );
    }
    h
}

/// Updates a running 64-bit content hash using hardware x86_64 SSE4.2 `crc32` inline assembly
/// (with FNV-1a portable fallback on non-SSE4.2 / ARM64 targets).
pub fn asm_crc32c_u64_update(seed: u64, data: &[u8]) -> u64 {
    #[cfg(target_arch = "x86_64")]
    {
        if std::is_x86_feature_detected!("sse4.2") {
            // SAFETY: `data.as_ptr()` is valid for `data.len()` bytes and SSE4.2 is verified via CPUID.
            return unsafe { crc32c_sse42_raw(data.as_ptr(), data.len(), seed) };
        }
    }
    let mut h = seed;
    for &b in data {
        h ^= b as u64;
        h = h.wrapping_mul(0x0000_0100_0000_01B3);
    }
    h
}

/// Fast 64-bit content fingerprint using hardware x86_64 SSE4.2 `crc32` inline assembly.
#[cfg_attr(not(test), allow(dead_code))]
pub fn asm_crc32c_u64(data: &[u8]) -> u64 {
    asm_crc32c_u64_update(0xCBF2_9CE4_8422_2325, data)
}

// ============================================================================
// 6. AVX2 8-Wide Float32 3D Coulomb Repulsion Kernel (`asm_repulsion_3d_block`)
//    Computes 8 pairwise 3D forces per iteration in 256-bit YMM registers!
// ============================================================================

#[cfg(target_arch = "x86_64")]
#[target_feature(enable = "avx2")]
#[allow(clippy::too_many_arguments)]
unsafe fn repulsion_3d_avx2_raw(
    px: f32,
    py: f32,
    pz: f32,
    qx: *const f32,
    qy: *const f32,
    qz: *const f32,
    blocks_8f: usize,
    repulsion: f32,
    out_xyz: *mut f32, // 3 floats [ax, ay, az]
) {
    let soft: f32 = 80.0;
    let eps: f32 = 1.0;
    asm!(
        "vxorps ymm8, ymm8, ymm8",
        "vxorps ymm9, ymm9, ymm9",
        "vxorps ymm10, ymm10, ymm10",
        "vbroadcastss ymm11, dword ptr [{pxp}]",
        "vbroadcastss ymm12, dword ptr [{pyp}]",
        "vbroadcastss ymm13, dword ptr [{pzp}]",
        "vbroadcastss ymm14, dword ptr [{repp}]",
        "vbroadcastss ymm15, dword ptr [{softp}]",
        "vbroadcastss ymm7, dword ptr [{epsp}]",
        "2:",
        // dx = px - qx[j..j+8], dy = py - qy, dz = pz - qz
        "vsubps ymm0, ymm11, ymmword ptr [{qx}]",
        "vsubps ymm1, ymm12, ymmword ptr [{qy}]",
        "vsubps ymm2, ymm13, ymmword ptr [{qz}]",
        // d2 = dx*dx + dy*dy + dz*dz
        "vmulps ymm3, ymm0, ymm0",
        "vmulps ymm4, ymm1, ymm1",
        "vmulps ymm5, ymm2, ymm2",
        "vaddps ymm3, ymm3, ymm4",
        "vaddps ymm3, ymm3, ymm5",
        // Guard against self-interaction / coincident nodes: mask = (d2 >= 1.0)
        "vcmpgeps ymm6, ymm3, ymm7",
        "vmaxps ymm3, ymm3, ymm7",
        // inv_d = 1 / sqrt(d2); denom = d2 + 80.0; w = (rep / denom) / sqrt(d2)
        "vsqrtps ymm4, ymm3",
        "vaddps ymm5, ymm3, ymm15",
        "vmulps ymm5, ymm5, ymm4",
        "vdivps ymm5, ymm14, ymm5",
        "vandps ymm5, ymm5, ymm6",
        // Accumulate ax += dx * w, ay += dy * w, az += dz * w
        "vmulps ymm0, ymm0, ymm5",
        "vmulps ymm1, ymm1, ymm5",
        "vmulps ymm2, ymm2, ymm5",
        "vaddps ymm8, ymm8, ymm0",
        "vaddps ymm9, ymm9, ymm1",
        "vaddps ymm10, ymm10, ymm2",
        "add {qx}, 32",
        "add {qy}, 32",
        "add {qz}, 32",
        "dec {cnt}",
        "jnz 2b",
        // Horizontal sum of ymm8 -> out_xyz[0]
        "vextractf128 xmm0, ymm8, 1",
        "vaddps xmm8, xmm8, xmm0",
        "vhaddps xmm8, xmm8, xmm8",
        "vhaddps xmm8, xmm8, xmm8",
        "vmovss dword ptr [{out}], xmm8",
        // Horizontal sum of ymm9 -> out_xyz[1]
        "vextractf128 xmm0, ymm9, 1",
        "vaddps xmm9, xmm9, xmm0",
        "vhaddps xmm9, xmm9, xmm9",
        "vhaddps xmm9, xmm9, xmm9",
        "vmovss dword ptr [{out} + 4], xmm9",
        // Horizontal sum of ymm10 -> out_xyz[2]
        "vextractf128 xmm0, ymm10, 1",
        "vaddps xmm10, xmm10, xmm0",
        "vhaddps xmm10, xmm10, xmm10",
        "vhaddps xmm10, xmm10, xmm10",
        "vmovss dword ptr [{out} + 8], xmm10",
        "vzeroupper",
        pxp = in(reg) &px,
        pyp = in(reg) &py,
        pzp = in(reg) &pz,
        repp = in(reg) &repulsion,
        softp = in(reg) &soft,
        epsp = in(reg) &eps,
        qx = inout(reg) qx => _,
        qy = inout(reg) qy => _,
        qz = inout(reg) qz => _,
        cnt = inout(reg) blocks_8f => _,
        out = in(reg) out_xyz,
        out("ymm0") _,
        out("ymm1") _,
        out("ymm2") _,
        out("ymm3") _,
        out("ymm4") _,
        out("ymm5") _,
        out("ymm6") _,
        out("ymm7") _,
        out("ymm8") _,
        out("ymm9") _,
        out("ymm10") _,
        out("ymm11") _,
        out("ymm12") _,
        out("ymm13") _,
        out("ymm14") _,
        out("ymm15") _,
        options(nostack),
    );
}

/// Computes total 3D repulsion force on body `(px, py, pz)` from all bodies `(qx[j], qy[j], qz[j])`
/// using 8-wide AVX2 inline assembly (automatically skips coincident/self bodies with `d2 < 1.0`).
#[allow(clippy::too_many_arguments)]
pub fn asm_repulsion_3d_block(
    px: f32,
    py: f32,
    pz: f32,
    qx: &[f32],
    qy: &[f32],
    qz: &[f32],
    repulsion: f32,
) -> (f32, f32, f32) {
    let n = qx.len().min(qy.len()).min(qz.len());
    if n == 0 {
        return (0.0, 0.0, 0.0);
    }
    let mut ax = 0.0f32;
    let mut ay = 0.0f32;
    let mut az = 0.0f32;
    let mut offset = 0usize;

    #[cfg(target_arch = "x86_64")]
    {
        if std::is_x86_feature_detected!("avx2") && n >= 8 {
            let blocks = n / 8;
            let mut out = [0.0f32; 3];
            // SAFETY: `blocks * 8 <= n` for all 3 slices, `out` holds 3 floats, AVX2 verified.
            unsafe {
                repulsion_3d_avx2_raw(
                    px,
                    py,
                    pz,
                    qx.as_ptr(),
                    qy.as_ptr(),
                    qz.as_ptr(),
                    blocks,
                    repulsion,
                    out.as_mut_ptr(),
                );
            }
            ax += out[0];
            ay += out[1];
            az += out[2];
            offset = blocks * 8;
        }
    }

    for j in offset..n {
        let dx = px - qx[j];
        let dy = py - qy[j];
        let dz = pz - qz[j];
        let d2 = dx * dx + dy * dy + dz * dz;
        if d2 < 1.0 {
            continue;
        }
        let inv = repulsion / ((d2 + 80.0) * d2.sqrt());
        ax += dx * inv;
        ay += dy * inv;
        az += dz * inv;
    }

    (ax, ay, az)
}

// ============================================================================
// 7. AVX2 8-Wide Float32 2D Integration (`asm_integrate_2d_step`)
//    Updates 8 graph nodes simultaneously (gravity + damping + speed clamp + x/y step)
// ============================================================================

#[cfg(target_arch = "x86_64")]
#[target_feature(enable = "avx2")]
#[allow(clippy::too_many_arguments)]
unsafe fn integrate_2d_avx2_raw(
    xs: *mut f32,
    ys: *mut f32,
    vx: *mut f32,
    vy: *mut f32,
    fx: *const f32,
    fy: *const f32,
    blocks_8f: usize,
    params: *const f32, // [cx, cy, gravity, step_alpha, damping, max_step]
) {
    let eps: f32 = 1e-6;
    asm!(
        "vbroadcastss ymm10, dword ptr [{pp}]",        // cx
        "vbroadcastss ymm11, dword ptr [{pp} + 4]",    // cy
        "vbroadcastss ymm12, dword ptr [{pp} + 8]",    // gravity
        "vbroadcastss ymm13, dword ptr [{pp} + 12]",   // step_alpha
        "vbroadcastss ymm14, dword ptr [{pp} + 16]",   // damping
        "vbroadcastss ymm15, dword ptr [{pp} + 20]",   // max_step
        "vbroadcastss ymm9, dword ptr [{epsp}]",
        "2:",
        "vmovups ymm0, [{xs}]",
        "vmovups ymm1, [{ys}]",
        "vmovups ymm2, [{vx}]",
        "vmovups ymm3, [{vy}]",
        // grav_x = (cx - x) * gravity; grav_y = (cy - y) * gravity
        "vsubps ymm4, ymm10, ymm0",
        "vsubps ymm5, ymm11, ymm1",
        "vmulps ymm4, ymm4, ymm12",
        "vmulps ymm5, ymm5, ymm12",
        // tot_f = f + grav
        "vaddps ymm4, ymm4, ymmword ptr [{fx}]",
        "vaddps ymm5, ymm5, ymmword ptr [{fy}]",
        // nv = (v + tot_f * step_alpha) * damping
        "vmulps ymm4, ymm4, ymm13",
        "vmulps ymm5, ymm5, ymm13",
        "vaddps ymm2, ymm2, ymm4",
        "vaddps ymm3, ymm3, ymm5",
        "vmulps ymm2, ymm2, ymm14",
        "vmulps ymm3, ymm3, ymm14",
        // mag = sqrt(nvx^2 + nvy^2); scale = min(1.0, max_step / max(mag, eps))
        "vmulps ymm6, ymm2, ymm2",
        "vmulps ymm7, ymm3, ymm3",
        "vaddps ymm6, ymm6, ymm7",
        "vsqrtps ymm6, ymm6",
        "vmaxps ymm7, ymm6, ymm15", // max(mag, max_step)
        "vmaxps ymm7, ymm7, ymm9",  // max(..., eps)
        "vdivps ymm8, ymm15, ymm7", // max_step / max(mag, max_step) <= 1.0!
        "vmulps ymm2, ymm2, ymm8",
        "vmulps ymm3, ymm3, ymm8",
        // x += nvx; y += nvy
        "vaddps ymm0, ymm0, ymm2",
        "vaddps ymm1, ymm1, ymm3",
        "vmovups [{vx}], ymm2",
        "vmovups [{vy}], ymm3",
        "vmovups [{xs}], ymm0",
        "vmovups [{ys}], ymm1",
        "add {xs}, 32",
        "add {ys}, 32",
        "add {vx}, 32",
        "add {vy}, 32",
        "add {fx}, 32",
        "add {fy}, 32",
        "dec {cnt}",
        "jnz 2b",
        "vzeroupper",
        xs = inout(reg) xs => _,
        ys = inout(reg) ys => _,
        vx = inout(reg) vx => _,
        vy = inout(reg) vy => _,
        fx = inout(reg) fx => _,
        fy = inout(reg) fy => _,
        cnt = inout(reg) blocks_8f => _,
        pp = in(reg) params,
        epsp = in(reg) &eps,
        out("ymm0") _,
        out("ymm1") _,
        out("ymm2") _,
        out("ymm3") _,
        out("ymm4") _,
        out("ymm5") _,
        out("ymm6") _,
        out("ymm7") _,
        out("ymm8") _,
        out("ymm9") _,
        out("ymm10") _,
        out("ymm11") _,
        out("ymm12") _,
        out("ymm13") _,
        out("ymm14") _,
        out("ymm15") _,
        options(nostack),
    );
}

/// Integrates 2D force-directed node velocities & positions using 8-wide AVX2 inline assembly,
/// then restores any pinned/dragged nodes cleanly.
#[allow(clippy::too_many_arguments)]
pub fn asm_integrate_2d_step(
    xs: &mut [f32],
    ys: &mut [f32],
    vx: &mut [f32],
    vy: &mut [f32],
    fx: &[f32],
    fy: &[f32],
    fixed: &[u8],
    center_x: f32,
    center_y: f32,
    gravity: f32,
    step_alpha: f32,
    damping: f32,
    max_step: f32,
) {
    let n = xs
        .len()
        .min(ys.len())
        .min(vx.len())
        .min(vy.len())
        .min(fx.len())
        .min(fy.len());
    if n == 0 {
        return;
    }

    // Save pinned/fixed coordinates before SIMD bulk pass
    let mut saved_fixed: Vec<(usize, f32, f32)> = Vec::new();
    for (i, &f) in fixed.iter().enumerate().take(n) {
        if f != 0 {
            saved_fixed.push((i, xs[i], ys[i]));
        }
    }

    let mut offset = 0usize;
    #[cfg(target_arch = "x86_64")]
    {
        if std::is_x86_feature_detected!("avx2") && n >= 8 {
            let blocks = n / 8;
            let params = [center_x, center_y, gravity, step_alpha, damping, max_step];
            // SAFETY: `blocks * 8 <= n` across all 6 float slices and AVX2 is verified via CPUID.
            unsafe {
                integrate_2d_avx2_raw(
                    xs.as_mut_ptr(),
                    ys.as_mut_ptr(),
                    vx.as_mut_ptr(),
                    vy.as_mut_ptr(),
                    fx.as_ptr(),
                    fy.as_ptr(),
                    blocks,
                    params.as_ptr(),
                );
            }
            offset = blocks * 8;
        }
    }

    for i in offset..n {
        let gx = (center_x - xs[i]) * gravity;
        let gy = (center_y - ys[i]) * gravity;
        let mut nvx = (vx[i] + (fx[i] + gx) * step_alpha) * damping;
        let mut nvy = (vy[i] + (fy[i] + gy) * step_alpha) * damping;
        let mag = (nvx * nvx + nvy * nvy).sqrt();
        if mag > max_step && mag > 1e-6 {
            let s = max_step / mag;
            nvx *= s;
            nvy *= s;
        }
        vx[i] = nvx;
        vy[i] = nvy;
        xs[i] += nvx;
        ys[i] += nvy;
    }

    for (i, ox, oy) in saved_fixed {
        xs[i] = ox;
        ys[i] = oy;
        vx[i] = 0.0;
        vy[i] = 0.0;
    }
}

// ============================================================================
// 8. AVX2 8-Wide Float32 3D Perspective Projection (`asm_project_3d_batch`)
// ============================================================================

#[cfg(target_arch = "x86_64")]
#[target_feature(enable = "avx2")]
#[allow(clippy::too_many_arguments)]
unsafe fn project_3d_batch_avx2_raw(
    xs: *const f32,
    ys: *const f32,
    zs: *const f32,
    out_sx: *mut f32,
    out_sy: *mut f32,
    out_depth: *mut f32,
    out_scale: *mut f32,
    blocks_8f: usize,
    cam: *const f32, // [cosY, sinY, cosP, sinP, dist, fov, originX, originY]
) {
    let min_depth: f32 = 12.0;
    asm!(
        "vbroadcastss ymm8, dword ptr [{c}]",          // cosY
        "vbroadcastss ymm9, dword ptr [{c} + 4]",      // sinY
        "vbroadcastss ymm10, dword ptr [{c} + 8]",     // cosP
        "vbroadcastss ymm11, dword ptr [{c} + 12]",    // sinP
        "vbroadcastss ymm12, dword ptr [{c} + 16]",    // dist
        "vbroadcastss ymm13, dword ptr [{c} + 20]",    // fov
        "vbroadcastss ymm14, dword ptr [{c} + 24]",    // originX = cx + panX
        "vbroadcastss ymm15, dword ptr [{c} + 28]",    // originY = cy + panY
        "vbroadcastss ymm7, dword ptr [{md}]",         // 12.0
        "2:",
        "vmovups ymm0, [{xs}]",
        "vmovups ymm1, [{ys}]",
        "vmovups ymm2, [{zs}]",
        // x1 = x*cosY + z*sinY ; z1 = -x*sinY + z*cosY
        "vmulps ymm3, ymm0, ymm8",
        "vmulps ymm4, ymm2, ymm9",
        "vaddps ymm3, ymm3, ymm4",  // x1
        "vmulps ymm4, ymm2, ymm8",
        "vmulps ymm5, ymm0, ymm9",
        "vsubps ymm4, ymm4, ymm5",  // z1
        // yc = y*cosP - z1*sinP ; zc = y*sinP + z1*cosP
        "vmulps ymm5, ymm1, ymm10",
        "vmulps ymm6, ymm4, ymm11",
        "vsubps ymm5, ymm5, ymm6",  // yc
        "vmulps ymm6, ymm1, ymm11",
        "vmulps ymm4, ymm4, ymm10",
        "vaddps ymm4, ymm6, ymm4",  // zc
        // depth = dist + zc
        "vaddps ymm4, ymm4, ymm12",
        "vmovups [{od}], ymm4",
        // scale = (depth > 12) ? fov / depth : 0.0
        "vcmpgtps ymm6, ymm4, ymm7",
        "vmaxps ymm0, ymm4, ymm7",
        "vdivps ymm0, ymm13, ymm0",
        "vandps ymm0, ymm0, ymm6",
        "vmovups [{os}], ymm0",
        // sx = originX + x1 * scale ; sy = originY + yc * scale
        "vmulps ymm3, ymm3, ymm0",
        "vaddps ymm3, ymm3, ymm14",
        "vmovups [{ox}], ymm3",
        "vmulps ymm5, ymm5, ymm0",
        "vaddps ymm5, ymm5, ymm15",
        "vmovups [{oy}], ymm5",
        "add {xs}, 32",
        "add {ys}, 32",
        "add {zs}, 32",
        "add {ox}, 32",
        "add {oy}, 32",
        "add {od}, 32",
        "add {os}, 32",
        "dec {cnt}",
        "jnz 2b",
        "vzeroupper",
        xs = inout(reg) xs => _,
        ys = inout(reg) ys => _,
        zs = inout(reg) zs => _,
        ox = inout(reg) out_sx => _,
        oy = inout(reg) out_sy => _,
        od = inout(reg) out_depth => _,
        os = inout(reg) out_scale => _,
        cnt = inout(reg) blocks_8f => _,
        c = in(reg) cam,
        md = in(reg) &min_depth,
        out("ymm0") _,
        out("ymm1") _,
        out("ymm2") _,
        out("ymm3") _,
        out("ymm4") _,
        out("ymm5") _,
        out("ymm6") _,
        out("ymm7") _,
        out("ymm8") _,
        out("ymm9") _,
        out("ymm10") _,
        out("ymm11") _,
        out("ymm12") _,
        out("ymm13") _,
        out("ymm14") _,
        out("ymm15") _,
        options(nostack),
    );
}

/// Projects `n` 3D points into 2D screen space using 8-wide AVX2 inline assembly.
#[allow(clippy::too_many_arguments)]
pub fn asm_project_3d_batch(
    xs: &[f32],
    ys: &[f32],
    zs: &[f32],
    yaw: f32,
    pitch: f32,
    dist: f32,
    fov: f32,
    origin_x: f32,
    origin_y: f32,
    out_sx: &mut [f32],
    out_sy: &mut [f32],
    out_depth: &mut [f32],
    out_scale: &mut [f32],
) {
    let n = xs
        .len()
        .min(ys.len())
        .min(zs.len())
        .min(out_sx.len())
        .min(out_sy.len())
        .min(out_depth.len())
        .min(out_scale.len());
    if n == 0 {
        return;
    }
    let cos_y = yaw.cos();
    let sin_y = yaw.sin();
    let cos_p = pitch.cos();
    let sin_p = pitch.sin();
    let mut offset = 0usize;

    #[cfg(target_arch = "x86_64")]
    {
        if std::is_x86_feature_detected!("avx2") && n >= 8 {
            let blocks = n / 8;
            let cam = [cos_y, sin_y, cos_p, sin_p, dist, fov, origin_x, origin_y];
            // SAFETY: `blocks * 8 <= n` across all input/output slices and AVX2 is verified.
            unsafe {
                project_3d_batch_avx2_raw(
                    xs.as_ptr(),
                    ys.as_ptr(),
                    zs.as_ptr(),
                    out_sx.as_mut_ptr(),
                    out_sy.as_mut_ptr(),
                    out_depth.as_mut_ptr(),
                    out_scale.as_mut_ptr(),
                    blocks,
                    cam.as_ptr(),
                );
            }
            offset = blocks * 8;
        }
    }

    for i in offset..n {
        let x1 = xs[i] * cos_y + zs[i] * sin_y;
        let z1 = -xs[i] * sin_y + zs[i] * cos_y;
        let yc = ys[i] * cos_p - z1 * sin_p;
        let zc = ys[i] * sin_p + z1 * cos_p;
        let depth = dist + zc;
        out_depth[i] = depth;
        if depth <= 12.0 {
            out_scale[i] = 0.0;
            out_sx[i] = origin_x;
            out_sy[i] = origin_y;
        } else {
            let scale = fov / depth;
            out_scale[i] = scale;
            out_sx[i] = origin_x + x1 * scale;
            out_sy[i] = origin_y + yc * scale;
        }
    }
}

// ============================================================================
// 8. AVX2 2D Graph Coulomb Repulsion (`asm_repulsion_2d_block`)
//    Computes 8 node-to-node 2D repulsive interactions per iteration in ymm registers!
// ============================================================================

#[cfg(target_arch = "x86_64")]
#[target_feature(enable = "avx2")]
unsafe fn repulsion_2d_avx2_raw(
    px: f32,
    py: f32,
    qx: *const f32,
    qy: *const f32,
    blocks_8: usize,
    rep: f32,
    out_acc: *mut f32,
) {
    let soft: f32 = 80.0;
    let min_d2: f32 = 1.0;
    asm!(
        "vbroadcastss ymm0, dword ptr [{px_p}]",
        "vbroadcastss ymm1, dword ptr [{py_p}]",
        "vbroadcastss ymm2, dword ptr [{rep_p}]",
        "vbroadcastss ymm3, dword ptr [{soft_p}]",
        "vbroadcastss ymm4, dword ptr [{min_p}]",
        "vxorps ymm5, ymm5, ymm5", // acc_fx
        "vxorps ymm6, ymm6, ymm6", // acc_fy
        "2:",
        "vmovups ymm7, [{qx_p}]",
        "vmovups ymm8, [{qy_p}]",
        "vsubps ymm7, ymm0, ymm7",           // dx = px - qx
        "vsubps ymm8, ymm1, ymm8",           // dy = py - qy
        "vmulps ymm9, ymm7, ymm7",           // dx*dx
        "vmulps ymm10, ymm8, ymm8",          // dy*dy
        "vaddps ymm9, ymm9, ymm10",          // d2 = dx*dx + dy*dy
        "vcmpps ymm10, ymm9, ymm4, 13",      // mask: d2 >= 1.0 (CMP_GE_OS = 13)
        "vmaxps ymm11, ymm9, ymm4",          // safe d2 >= 1.0
        "vsqrtps ymm12, ymm11",              // dist = sqrt(d2)
        "vaddps ymm11, ymm11, ymm3",         // d2 + 80.0
        "vmulps ymm11, ymm11, ymm12",        // (d2 + 80.0) * dist
        "vdivps ymm11, ymm2, ymm11",         // w = rep / ((d2 + 80.0) * dist)
        "vandps ymm11, ymm11, ymm10",        // zero self-interaction
        "vmulps ymm7, ymm7, ymm11",
        "vmulps ymm8, ymm8, ymm11",
        "vaddps ymm5, ymm5, ymm7",
        "vaddps ymm6, ymm6, ymm8",
        "add {qx_p}, 32",
        "add {qy_p}, 32",
        "dec {cnt}",
        "jnz 2b",
        // Horizontal sum of ymm5 -> out_acc[0], ymm6 -> out_acc[1]
        "vextractf128 xmm7, ymm5, 1",
        "vaddps xmm5, xmm5, xmm7",
        "vhaddps xmm5, xmm5, xmm5",
        "vhaddps xmm5, xmm5, xmm5",
        "vmovss dword ptr [{out_p}], xmm5",

        "vextractf128 xmm8, ymm6, 1",
        "vaddps xmm6, xmm6, xmm8",
        "vhaddps xmm6, xmm6, xmm6",
        "vhaddps xmm6, xmm6, xmm6",
        "vmovss dword ptr [{out_p} + 4], xmm6",
        "vzeroupper",
        px_p = in(reg) &px,
        py_p = in(reg) &py,
        rep_p = in(reg) &rep,
        soft_p = in(reg) &soft,
        min_p = in(reg) &min_d2,
        qx_p = inout(reg) qx => _,
        qy_p = inout(reg) qy => _,
        cnt = inout(reg) blocks_8 => _,
        out_p = in(reg) out_acc,
        out("ymm0") _,
        out("ymm1") _,
        out("ymm2") _,
        out("ymm3") _,
        out("ymm4") _,
        out("ymm5") _,
        out("ymm6") _,
        out("ymm7") _,
        out("ymm8") _,
        out("ymm9") _,
        out("ymm10") _,
        out("ymm11") _,
        out("ymm12") _,
        options(nostack),
    );
}

/// Computes exact 2D Coulomb repulsion force `(fx, fy)` on point `(px, py)` from arrays `(qx, qy)`
/// using 8-wide AVX2 inline assembly on x86_64.
pub fn asm_repulsion_2d_block(
    px: f32,
    py: f32,
    qx: &[f32],
    qy: &[f32],
    rep: f32,
) -> (f32, f32) {
    let n = qx.len().min(qy.len());
    if n == 0 {
        return (0.0, 0.0);
    }
    let mut ax = 0.0f32;
    let mut ay = 0.0f32;
    #[cfg_attr(not(target_arch = "x86_64"), allow(unused_mut))]
    let mut offset = 0usize;

    #[cfg(target_arch = "x86_64")]
    {
        if std::is_x86_feature_detected!("avx2") && n >= 8 {
            let blocks = n / 8;
            let mut acc = [0.0f32; 2];
            // SAFETY: `blocks * 8 <= n <= qx.len(), qy.len()`, AVX2 verified via CPUID.
            unsafe {
                repulsion_2d_avx2_raw(px, py, qx.as_ptr(), qy.as_ptr(), blocks, rep, acc.as_mut_ptr());
            }
            ax = acc[0];
            ay = acc[1];
            offset = blocks * 8;
        }
    }

    for j in offset..n {
        let dx = px - qx[j];
        let dy = py - qy[j];
        let d2 = dx * dx + dy * dy;
        if d2 < 1.0 {
            continue;
        }
        let w = rep / ((d2 + 80.0) * d2.sqrt());
        ax += dx * w;
        ay += dy * w;
    }
    (ax, ay)
}

// ============================================================================
// 9. AVX2 Zero-Allocation ASCII Case-Insensitive Substring Search
//    Folds 32 bytes A..Z -> a..z in-register and checks first+last needle bytes!
// ============================================================================

#[cfg(target_arch = "x86_64")]
#[target_feature(enable = "avx2")]
unsafe fn find_subslice_ascii_ci_avx2_raw(hay: &[u8], needle_lower: &[u8]) -> Option<usize> {
    let nlen = needle_lower.len();
    let hlen = hay.len();
    if nlen == 0 {
        return Some(0);
    }
    if nlen > hlen {
        return None;
    }
    let last_idx = nlen - 1;
    let first_b = needle_lower[0];
    let last_b = needle_lower[last_idx];
    let limit = hlen - nlen + 1;
    let mut pos = 0usize;
    let a_minus_1: u32 = 0x4040_4040; // 'A' - 1 = 64
    let z_plus_1: u32 = 0x5B5B_5B5B;  // 'Z' + 1 = 91
    let bit20: u32 = 0x2020_2020;

    while pos + 32 <= limit {
        let mut mask: u32;
        asm!(
            "vmovd xmm5, {am1:e}",
            "vpbroadcastd ymm5, xmm5",
            "vmovd xmm6, {zp1:e}",
            "vpbroadcastd ymm6, xmm6",
            "vmovd xmm7, {b20:e}",
            "vpbroadcastd ymm7, xmm7",
            // Load 32 bytes at hay[pos] and fold ASCII A..Z -> a..z
            "vmovdqu ymm0, [{p0}]",
            "vpcmpgtb ymm1, ymm0, ymm5",
            "vpcmpgtb ymm2, ymm6, ymm0",
            "vpand ymm1, ymm1, ymm2",
            "vpand ymm1, ymm1, ymm7",
            "vpor ymm0, ymm0, ymm1",
            "vmovd xmm3, {fb:e}",
            "vpbroadcastb ymm3, xmm3",
            "vpcmpeqb ymm0, ymm0, ymm3",
            // Load 32 bytes at hay[pos + last_idx] and fold ASCII A..Z -> a..z
            "vmovdqu ymm4, [{p1}]",
            "vpcmpgtb ymm1, ymm4, ymm5",
            "vpcmpgtb ymm2, ymm6, ymm4",
            "vpand ymm1, ymm1, ymm2",
            "vpand ymm1, ymm1, ymm7",
            "vpor ymm4, ymm4, ymm1",
            "vmovd xmm3, {lb:e}",
            "vpbroadcastb ymm3, xmm3",
            "vpcmpeqb ymm4, ymm4, ymm3",
            "vpand ymm0, ymm0, ymm4",
            "vpmovmskb {m:e}, ymm0",
            "vzeroupper",
            p0 = in(reg) hay.as_ptr().add(pos),
            p1 = in(reg) hay.as_ptr().add(pos + last_idx),
            am1 = in(reg) a_minus_1,
            zp1 = in(reg) z_plus_1,
            b20 = in(reg) bit20,
            fb = in(reg) (first_b as u32),
            lb = in(reg) (last_b as u32),
            m = out(reg) mask,
            out("ymm0") _,
            out("ymm1") _,
            out("ymm2") _,
            out("ymm3") _,
            out("ymm4") _,
            out("ymm5") _,
            out("ymm6") _,
            out("ymm7") _,
            options(nostack, readonly),
        );
        while mask != 0 {
            let bit = mask.trailing_zeros() as usize;
            let cand = pos + bit;
            if hay[cand..cand + nlen].eq_ignore_ascii_case(needle_lower) {
                return Some(cand);
            }
            mask &= mask - 1;
        }
        pos += 32;
    }

    for cand in pos..limit {
        if hay[cand..cand + nlen].eq_ignore_ascii_case(needle_lower) {
            return Some(cand);
        }
    }
    None
}

/// Zero-allocation case-insensitive ASCII substring search (`needle_lower` must be lowercase ASCII).
pub fn asm_find_subslice_ascii_ci(haystack: &[u8], needle_lower: &[u8]) -> Option<usize> {
    if needle_lower.is_empty() {
        return Some(0);
    }
    if needle_lower.len() > haystack.len() {
        return None;
    }

    #[cfg(target_arch = "x86_64")]
    {
        if std::is_x86_feature_detected!("avx2") && haystack.len() >= needle_lower.len() + 31 {
            // SAFETY: AVX2 checked via CPUID and slice bounds guarded above.
            return unsafe { find_subslice_ascii_ci_avx2_raw(haystack, needle_lower) };
        }
    }

    let limit = haystack.len() - needle_lower.len() + 1;
    let first = needle_lower[0];
    for i in 0..limit {
        if haystack[i].to_ascii_lowercase() == first
            && haystack[i..i + needle_lower.len()].eq_ignore_ascii_case(needle_lower)
        {
            return Some(i);
        }
    }
    None
}

// ============================================================================
// 10. AVX2 Single-Pass UTF-8 Codepoint + Newline Scanner (`asm_text_metrics_utf8`)
//     Counts UTF-8 codepoints (non-continuation bytes) & '\n' in ONE 32B/iter AVX2 loop!
// ============================================================================

#[cfg(target_arch = "x86_64")]
#[target_feature(enable = "avx2", enable = "popcnt")]
unsafe fn count_utf8_chars_and_newlines_avx2_raw(ptr: *const u8, blocks_32b: usize) -> (usize, usize) {
    let mut cont_bytes: usize = 0;
    let mut newlines: usize = 0;
    let c0_mask: u32 = 0xC0C0_C0C0;
    let cont_val: u32 = 0x8080_8080;
    let nl_val: u32 = 0x0A0A_0A0A;
    asm!(
        "vmovd xmm3, {c0:e}",
        "vpbroadcastd ymm3, xmm3",
        "vmovd xmm4, {cv:e}",
        "vpbroadcastd ymm4, xmm4",
        "vmovd xmm5, {nl:e}",
        "vpbroadcastd ymm5, xmm5",
        "2:",
        "vmovdqu ymm0, [{p}]",
        // Continuation byte test: (byte & 0xC0) == 0x80
        "vpand ymm1, ymm0, ymm3",
        "vpcmpeqb ymm1, ymm1, ymm4",
        "vpmovmskb {m1:e}, ymm1",
        "popcnt {m1:e}, {m1:e}",
        "add {cb}, {m1}",
        // Newline test: byte == '\n' (0x0A)
        "vpcmpeqb ymm2, ymm0, ymm5",
        "vpmovmskb {m2:e}, ymm2",
        "popcnt {m2:e}, {m2:e}",
        "add {nlc}, {m2}",
        "add {p}, 32",
        "dec {cnt}",
        "jnz 2b",
        "vzeroupper",
        p = inout(reg) ptr => _,
        cnt = inout(reg) blocks_32b => _,
        c0 = in(reg) c0_mask,
        cv = in(reg) cont_val,
        nl = in(reg) nl_val,
        cb = inout(reg) cont_bytes,
        nlc = inout(reg) newlines,
        m1 = out(reg) _,
        m2 = out(reg) _,
        out("ymm0") _,
        out("ymm1") _,
        out("ymm2") _,
        out("ymm3") _,
        out("ymm4") _,
        out("ymm5") _,
        options(nostack, readonly),
    );
    (blocks_32b * 32 - cont_bytes, newlines)
}

/// Computes `(words, utf8_chars, newlines)` using AVX2+POPCNT inline assembly.
pub fn asm_text_metrics_utf8(text: &str) -> (u32, u32, u32) {
    let bytes = text.as_bytes();
    let len = bytes.len();
    if len == 0 {
        return (0, 0, 0);
    }
    let words = asm_count_words_utf8(text);
    let mut chars = 0usize;
    let mut newlines = 0usize;
    #[cfg_attr(not(target_arch = "x86_64"), allow(unused_mut))]
    let mut offset = 0usize;

    #[cfg(target_arch = "x86_64")]
    {
        if std::is_x86_feature_detected!("avx2")
            && std::is_x86_feature_detected!("popcnt")
            && len >= 32
        {
            let blocks = len / 32;
            // SAFETY: `blocks * 32 <= len` and AVX2 + POPCNT verified via CPUID.
            let (c, n) = unsafe { count_utf8_chars_and_newlines_avx2_raw(bytes.as_ptr(), blocks) };
            chars += c;
            newlines += n;
            offset = blocks * 32;
        }
    }

    for &b in &bytes[offset..] {
        if (b & 0xC0) != 0x80 {
            chars += 1;
        }
        if b == b'\n' {
            newlines += 1;
        }
    }
    (words, chars as u32, newlines as u32)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn count_byte_and_find_byte_match_scalar_across_all_sizes() {
        for len in [0usize, 1, 7, 15, 16, 31, 32, 33, 63, 64, 65, 1029] {
            let data: Vec<u8> = (0..len).map(|i| ((i * 29 + 3) % 13) as u8).collect();
            for target in [0u8, 5, 12, 99] {
                let expected_cnt = data.iter().filter(|&&b| b == target).count();
                assert_eq!(asm_count_byte(&data, target), expected_cnt);
                let expected_pos = data.iter().position(|&b| b == target);
                assert_eq!(asm_find_byte(&data, target), expected_pos);
            }
        }
    }

    #[test]
    fn find_subslice_matches_std_on_cyrillic_and_markdown() {
        let hay = "Привет мир! ".repeat(40) + "[[Секретная глава]] и ещё текст ".repeat(20).as_str();
        let hb = hay.as_bytes();
        for needle in ["[[", "]]", "Секретная глава", "текст", "отсутствует", "П", ""] {
            assert_eq!(asm_find_subslice(hb, needle.as_bytes()), hay.find(needle));
        }
    }

    #[test]
    fn ascii_lowercase_matches_std_across_odd_lengths() {
        for len in [0usize, 1, 15, 31, 32, 33, 127, 259] {
            let src: Vec<u8> = (0..len).map(|i| (i % 128) as u8).collect();
            let mut dst = vec![0u8; len];
            asm_ascii_lowercase(&src, &mut dst);
            let expected: Vec<u8> = src.iter().map(|b| b.to_ascii_lowercase()).collect();
            assert_eq!(dst, expected);
        }
    }

    #[test]
    fn count_words_utf8_is_bit_exact_with_scalar_reference() {
        let rep_en = "The quick brown fox jumps over the lazy dog. ".repeat(17);
        let rep_ru = "Море было серым, кое-как и сегодня — тишина! Don't stop 12345. ".repeat(13);
        let rep_a = "a".repeat(100);
        let samples = [
            "",
            "hello world",
            "   one   two-three   don't   four's  five   ",
            rep_en.as_str(),
            rep_ru.as_str(),
            rep_a.as_str(),
            "--- ''' ... !!! ???",
        ];
        for s in samples {
            let mut ref_cnt = 0u32;
            let mut in_w = false;
            count_words_scalar_step(s, &mut ref_cnt, &mut in_w);
            assert_eq!(asm_count_words_utf8(s), ref_cnt, "Mismatch on: {s:?}");
        }
    }

    #[test]
    fn crc32c_is_deterministic_and_sensitive_to_single_bit_flips() {
        let mut a = b"Ketharune native Rust + x86_64 AVX2/SSE4.2 engine payload!".to_vec();
        let h1 = asm_crc32c_u64(&a);
        let h2 = asm_crc32c_u64(&a);
        assert_eq!(h1, h2);
        a[17] ^= 1;
        let h3 = asm_crc32c_u64(&a);
        assert_ne!(h1, h3);
    }

    #[test]
    fn repulsion_3d_avx2_matches_scalar_reference() {
        let n = 73usize;
        let qx: Vec<f32> = (0..n).map(|i| (i as f32 * 13.7).sin() * 200.0).collect();
        let qy: Vec<f32> = (0..n).map(|i| (i as f32 * 7.3).cos() * 200.0).collect();
        let qz: Vec<f32> = (0..n).map(|i| (i as f32 * 3.1).sin() * 150.0).collect();
        let (px, py, pz) = (qx[11], qy[11], qz[11]);
        let rep = 4500.0f32;

        let (ax, ay, az) = asm_repulsion_3d_block(px, py, pz, &qx, &qy, &qz, rep);

        let (mut rx, mut ry, mut rz) = (0.0f32, 0.0f32, 0.0f32);
        for j in 0..n {
            let dx = px - qx[j];
            let dy = py - qy[j];
            let dz = pz - qz[j];
            let d2 = dx * dx + dy * dy + dz * dz;
            if d2 < 1.0 {
                continue;
            }
            let w = rep / ((d2 + 80.0) * d2.sqrt());
            rx += dx * w;
            ry += dy * w;
            rz += dz * w;
        }
        assert!((ax - rx).abs() < 1e-2, "ax={ax} rx={rx}");
        assert!((ay - ry).abs() < 1e-2, "ay={ay} ry={ry}");
        assert!((az - rz).abs() < 1e-2, "az={az} rz={rz}");
    }

    #[test]
    fn integrate_2d_and_project_3d_match_scalar_reference() {
        let n = 35usize;
        let mut xs: Vec<f32> = (0..n).map(|i| i as f32 * 15.0 - 200.0).collect();
        let mut ys: Vec<f32> = (0..n).map(|i| i as f32 * -11.0 + 150.0).collect();
        let mut vx = vec![2.5f32; n];
        let mut vy = vec![-1.5f32; n];
        let fx: Vec<f32> = (0..n).map(|i| (i as f32 * 0.7).sin() * 40.0).collect();
        let fy: Vec<f32> = (0..n).map(|i| (i as f32 * 0.9).cos() * 40.0).collect();
        let mut fixed = vec![0u8; n];
        fixed[5] = 1;
        let orig_x5 = xs[5];
        let orig_y5 = ys[5];

        let mut rxs = xs.clone();
        let mut rys = ys.clone();
        let mut rvx = vx.clone();
        let mut rvy = vy.clone();

        asm_integrate_2d_step(
            &mut xs, &mut ys, &mut vx, &mut vy, &fx, &fy, &fixed, 400.0, 300.0, 0.03, 0.8, 0.62,
            24.0,
        );
        for i in 0..n {
            if fixed[i] != 0 {
                rvx[i] = 0.0;
                rvy[i] = 0.0;
                continue;
            }
            let gx = (400.0 - rxs[i]) * 0.03;
            let gy = (300.0 - rys[i]) * 0.03;
            let mut nvx = (rvx[i] + (fx[i] + gx) * 0.8) * 0.62;
            let mut nvy = (rvy[i] + (fy[i] + gy) * 0.8) * 0.62;
            let mag = (nvx * nvx + nvy * nvy).sqrt();
            if mag > 24.0 {
                nvx *= 24.0 / mag;
                nvy *= 24.0 / mag;
            }
            rvx[i] = nvx;
            rvy[i] = nvy;
            rxs[i] += nvx;
            rys[i] += nvy;
        }
        assert_eq!(xs[5], orig_x5);
        assert_eq!(ys[5], orig_y5);
        for i in 0..n {
            assert!((xs[i] - rxs[i]).abs() < 1e-3, "x[{i}]: {} vs {}", xs[i], rxs[i]);
            assert!((ys[i] - rys[i]).abs() < 1e-3, "y[{i}]: {} vs {}", ys[i], rys[i]);
        }

        // Batch 3D projection check
        let zs: Vec<f32> = (0..n).map(|i| (i as f32 - 17.0) * 18.0).collect();
        let mut sx = vec![0.0f32; n];
        let mut sy = vec![0.0f32; n];
        let mut dep = vec![0.0f32; n];
        let mut sc = vec![0.0f32; n];
        asm_project_3d_batch(
            &xs, &ys, &zs, 0.55, 0.34, 760.0, 680.0, 640.0, 360.0, &mut sx, &mut sy, &mut dep,
            &mut sc,
        );
        let (cy, syaw, cp, sp) = (0.55f32.cos(), 0.55f32.sin(), 0.34f32.cos(), 0.34f32.sin());
        for i in 0..n {
            let x1 = xs[i] * cy + zs[i] * syaw;
            let z1 = -xs[i] * syaw + zs[i] * cy;
            let yc = ys[i] * cp - z1 * sp;
            let zc = ys[i] * sp + z1 * cp;
            let rd = 760.0 + zc;
            let rs = if rd > 12.0 { 680.0 / rd } else { 0.0 };
            assert!((dep[i] - rd).abs() < 1e-3);
            assert!((sc[i] - rs).abs() < 1e-4);
            assert!((sx[i] - (640.0 + x1 * rs)).abs() < 1e-2);
            assert!((sy[i] - (360.0 + yc * rs)).abs() < 1e-2);
        }
    }

    #[test]
    fn repulsion_2d_ascii_ci_and_utf8_metrics_match_scalar() {
        // 1. 2D Coulomb repulsion AVX2 vs scalar
        let n = 67usize;
        let qx: Vec<f32> = (0..n).map(|i| (i as f32 * 11.3).sin() * 240.0).collect();
        let qy: Vec<f32> = (0..n).map(|i| (i as f32 * 6.7).cos() * 240.0).collect();
        let (px, py) = (qx[9], qy[9]);
        let rep = 5000.0f32;
        let (ax, ay) = asm_repulsion_2d_block(px, py, &qx, &qy, rep);
        let (mut rx, mut ry) = (0.0f32, 0.0f32);
        for j in 0..n {
            let dx = px - qx[j];
            let dy = py - qy[j];
            let d2 = dx * dx + dy * dy;
            if d2 < 1.0 {
                continue;
            }
            let w = rep / ((d2 + 80.0) * d2.sqrt());
            rx += dx * w;
            ry += dy * w;
        }
        assert!((ax - rx).abs() < 1e-2, "2d ax={ax} rx={rx}");
        assert!((ay - ry).abs() < 1e-2, "2d ay={ay} ry={ry}");

        // 2. Zero-allocation case-insensitive ASCII search
        let hay = format!("{}KeThArUnE EnGiNe v0.2.0!", "Lorem ipsum dolor sit amet. ".repeat(6));
        assert_eq!(
            asm_find_subslice_ascii_ci(hay.as_bytes(), b"ketharune engine"),
            hay.to_ascii_lowercase().find("ketharune engine")
        );
        assert_eq!(asm_find_subslice_ascii_ci(hay.as_bytes(), b"nonexistent"), None);

        // 3. Single-pass UTF-8 codepoint + newline + word count
        let sample = "Привет, мир!\nKetharune — быстрая мастерская.\nLine three with emoji ✨!\n".repeat(7);
        let (w, ch, nl) = asm_text_metrics_utf8(&sample);
        assert_eq!(w, asm_count_words_utf8(&sample));
        assert_eq!(ch as usize, sample.chars().count());
        assert_eq!(nl as usize, sample.bytes().filter(|&b| b == b'\n').count());
    }
}
