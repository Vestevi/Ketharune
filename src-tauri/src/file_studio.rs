use std::io::{Cursor, Read, Write};
use std::path::{Path, PathBuf};

use serde::Serialize;
use zip::write::FileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use crate::markdown_vault;
use crate::store;
use crate::ImportedAssetNode;

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SheetPreview {
    pub name: String,
    pub rows: Vec<Vec<String>>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ArchiveEntryInfo {
    pub name: String,
    pub size: u64,
    pub compressed_size: u64,
    pub is_dir: bool,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DbTablePreview {
    pub name: String,
    pub columns: Vec<String>,
    pub row_count: i64,
    pub rows: Vec<Vec<String>>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct HexRow {
    pub offset: String,
    pub hex: String,
    pub ascii: String,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AssetInspection {
    pub file_size: u64,
    pub detected_format: String,
    pub is_mostly_text: bool,
    pub extracted_kind: String,
    pub extracted_text: String,
    pub table_sheets: Vec<SheetPreview>,
    pub archive_entries: Vec<ArchiveEntryInfo>,
    pub db_tables: Vec<DbTablePreview>,
    pub hex_preview: Vec<HexRow>,
    pub printable_strings: Vec<String>,
}

fn xml_escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for ch in s.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            _ => out.push(ch),
        }
    }
    out
}

fn xml_unescape(s: &str) -> String {
    s.replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&apos;", "'")
        .replace("&nbsp;", " ")
        .replace("&amp;", "&")
}

fn strip_xml_tags(xml: &str) -> String {
    let mut out = String::with_capacity(xml.len() / 2);
    let mut in_tag = false;
    let mut in_style_or_script = false;
    let mut tag_buf = String::new();
    for ch in xml.chars() {
        if ch == '<' {
            in_tag = true;
            tag_buf.clear();
            continue;
        }
        if in_tag {
            if ch == '>' {
                in_tag = false;
                let t = tag_buf.trim().to_ascii_lowercase();
                let name = t.split_whitespace().next().unwrap_or("");
                if name == "style" || name == "script" || name == "head" {
                    in_style_or_script = true;
                } else if name == "/style" || name == "/script" || name == "/head" {
                    in_style_or_script = false;
                }
                if matches!(
                    name,
                    "/p" | "/w:p" | "/text:p" | "/text:h" | "/h1" | "/h2" | "/h3" | "/h4" | "/h5"
                        | "/h6" | "/li" | "/tr" | "/div" | "/section" | "/a:p" | "br" | "br/"
                        | "w:br" | "w:br/" | "text:line-break" | "text:line-break/"
                ) {
                    if !out.ends_with('\n') {
                        out.push('\n');
                    }
                } else if matches!(name, "w:tab" | "w:tab/" | "text:tab" | "text:tab/") {
                    out.push('\t');
                }
            } else if tag_buf.len() < 80 {
                tag_buf.push(ch);
            }
            continue;
        }
        if !in_style_or_script {
            out.push(ch);
        }
    }
    let decoded = xml_unescape(&out);
    let mut cleaned = Vec::new();
    for line in decoded.lines() {
        let trimmed = line.trim();
        if !trimmed.is_empty() {
            cleaned.push(trimmed.to_string());
        }
    }
    cleaned.join("\n")
}

fn crc32(bytes: &[u8]) -> u32 {
    let mut crc: u32 = 0xFFFF_FFFF;
    for &b in bytes {
        crc ^= b as u32;
        for _ in 0..8 {
            if crc & 1 != 0 {
                crc = (crc >> 1) ^ 0xEDB8_8320;
            } else {
                crc >>= 1;
            }
        }
    }
    !crc
}

fn adler32(bytes: &[u8]) -> u32 {
    let mut s1: u32 = 1;
    let mut s2: u32 = 0;
    for &b in bytes {
        s1 = (s1 + b as u32) % 65521;
        s2 = (s2 + s1) % 65521;
    }
    (s2 << 16) | s1
}

fn push_png_chunk(out: &mut Vec<u8>, kind: &[u8; 4], data: &[u8]) {
    out.extend_from_slice(&(data.len() as u32).to_be_bytes());
    out.extend_from_slice(kind);
    out.extend_from_slice(data);
    let mut check = Vec::with_capacity(4 + data.len());
    check.extend_from_slice(kind);
    check.extend_from_slice(data);
    out.extend_from_slice(&crc32(&check).to_be_bytes());
}

fn build_png(width: u32, height: u32) -> Vec<u8> {
    let mut raw = Vec::with_capacity(((width * 4 + 1) * height) as usize);
    for _y in 0..height {
        raw.push(0); // Filter: None
        for _x in 0..width {
            raw.extend_from_slice(&[255, 255, 255, 255]);
        }
    }
    // Valid uncompressed zlib stream (stored blocks, max 65535 bytes per block)
    let mut z = Vec::with_capacity(raw.len() + 64);
    z.extend_from_slice(&[0x78, 0x01]);
    let chunks: Vec<&[u8]> = raw.chunks(65535).collect();
    for (idx, chunk) in chunks.iter().enumerate() {
        let is_last = idx + 1 == chunks.len();
        z.push(if is_last { 0x01 } else { 0x00 });
        let len = chunk.len() as u16;
        z.extend_from_slice(&len.to_le_bytes());
        z.extend_from_slice(&(!len).to_le_bytes());
        z.extend_from_slice(chunk);
    }
    z.extend_from_slice(&adler32(&raw).to_be_bytes());

    let mut out = Vec::with_capacity(z.len() + 64);
    out.extend_from_slice(b"\x89PNG\r\n\x1a\n");
    let mut ihdr = Vec::with_capacity(13);
    ihdr.extend_from_slice(&width.to_be_bytes());
    ihdr.extend_from_slice(&height.to_be_bytes());
    ihdr.extend_from_slice(&[8, 6, 0, 0, 0]); // 8-bit RGBA
    push_png_chunk(&mut out, b"IHDR", &ihdr);
    push_png_chunk(&mut out, b"IDAT", &z);
    push_png_chunk(&mut out, b"IEND", &[]);
    out
}

fn build_bmp(width: u32, height: u32) -> Vec<u8> {
    let row_stride = (width * 3).div_ceil(4) * 4;
    let pixel_bytes = row_stride * height;
    let file_size = 54 + pixel_bytes;
    let mut out = vec![0u8; file_size as usize];
    out[0..2].copy_from_slice(b"BM");
    out[2..6].copy_from_slice(&file_size.to_le_bytes());
    out[10..14].copy_from_slice(&54u32.to_le_bytes());
    out[14..18].copy_from_slice(&40u32.to_le_bytes());
    out[18..22].copy_from_slice(&width.to_le_bytes());
    out[22..26].copy_from_slice(&height.to_le_bytes());
    out[26..28].copy_from_slice(&1u16.to_le_bytes());
    out[28..30].copy_from_slice(&24u16.to_le_bytes());
    out[34..38].copy_from_slice(&pixel_bytes.to_le_bytes());
    for y in 0..height {
        let base = (54 + y * row_stride) as usize;
        for x in 0..(width * 3) as usize {
            out[base + x] = 255;
        }
    }
    out
}

fn build_gif() -> Vec<u8> {
    // Valid 1x1 white GIF89a
    vec![
        0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x80, 0x00, 0x00, 0xFF, 0xFF,
        0xFF, 0x00, 0x00, 0x00, 0x21, 0xF9, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00, 0x2C, 0x00, 0x00,
        0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0x02, 0x02, 0x44, 0x01, 0x00, 0x3B,
    ]
}

fn build_jpeg() -> Vec<u8> {
    // Valid minimal 1x1 white JFIF JPEG
    vec![
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00,
        0x48, 0x00, 0x48, 0x00, 0x00, 0xFF, 0xDB, 0x00, 0x43, 0x00, 0x03, 0x02, 0x02, 0x03, 0x02,
        0x02, 0x03, 0x03, 0x03, 0x03, 0x04, 0x03, 0x03, 0x04, 0x05, 0x08, 0x05, 0x05, 0x04, 0x04,
        0x05, 0x0A, 0x07, 0x07, 0x06, 0x08, 0x0C, 0x0A, 0x0C, 0x0C, 0x0B, 0x0A, 0x0B, 0x0B, 0x0D,
        0x0E, 0x12, 0x10, 0x0D, 0x0E, 0x11, 0x0E, 0x0B, 0x0B, 0x10, 0x16, 0x10, 0x11, 0x13, 0x14,
        0x15, 0x15, 0x15, 0x0C, 0x0F, 0x17, 0x18, 0x16, 0x14, 0x18, 0x12, 0x14, 0x15, 0x14, 0xFF,
        0xC0, 0x00, 0x0B, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xFF, 0xC4, 0x00,
        0x1F, 0x00, 0x00, 0x01, 0x05, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x00, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0A, 0x0B,
        0xFF, 0xC4, 0x00, 0xB5, 0x10, 0x00, 0x02, 0x01, 0x03, 0x03, 0x02, 0x04, 0x03, 0x05, 0x05,
        0x04, 0x04, 0x00, 0x00, 0x01, 0x7D, 0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21,
        0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07, 0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xA1, 0x08,
        0x23, 0x42, 0xB1, 0xC1, 0x15, 0x52, 0xD1, 0xF0, 0x24, 0x33, 0x62, 0x72, 0x82, 0x09, 0x0A,
        0x16, 0x17, 0x18, 0x19, 0x1A, 0x25, 0x26, 0x27, 0x28, 0x29, 0x2A, 0x34, 0x35, 0x36, 0x37,
        0x38, 0x39, 0x3A, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4A, 0x53, 0x54, 0x55, 0x56,
        0x57, 0x58, 0x59, 0x5A, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6A, 0x73, 0x74, 0x75,
        0x76, 0x77, 0x78, 0x79, 0x7A, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8A, 0x92, 0x93,
        0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9A, 0xA2, 0xA3, 0xA4, 0xA5, 0xA6, 0xA7, 0xA8, 0xA9,
        0xAA, 0xB2, 0xB3, 0xB4, 0xB5, 0xB6, 0xB7, 0xB8, 0xB9, 0xBA, 0xC2, 0xC3, 0xC4, 0xC5, 0xC6,
        0xC7, 0xC8, 0xC9, 0xCA, 0xD2, 0xD3, 0xD4, 0xD5, 0xD6, 0xD7, 0xD8, 0xD9, 0xDA, 0xE1, 0xE2,
        0xE3, 0xE4, 0xE5, 0xE6, 0xE7, 0xE8, 0xE9, 0xEA, 0xF1, 0xF2, 0xF3, 0xF4, 0xF5, 0xF6, 0xF7,
        0xF8, 0xF9, 0xFA, 0xFF, 0xDA, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3F, 0x00, 0xFB, 0xD2,
        0x8A, 0x28, 0x03, 0xFF, 0xD9,
    ]
}

fn build_webp() -> Vec<u8> {
    // Valid minimal 1x1 lossless WebP
    vec![
        0x52, 0x49, 0x46, 0x46, 0x1A, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38,
        0x4C, 0x0D, 0x00, 0x00, 0x00, 0x2F, 0x00, 0x00, 0x00, 0x10, 0x07, 0x10, 0x11, 0x11, 0x88,
        0x88, 0xFE, 0x07, 0x00,
    ]
}

fn build_ico() -> Vec<u8> {
    let png = build_png(32, 32);
    let mut out = Vec::with_capacity(22 + png.len());
    out.extend_from_slice(&0u16.to_le_bytes()); // reserved
    out.extend_from_slice(&1u16.to_le_bytes()); // ICO type
    out.extend_from_slice(&1u16.to_le_bytes()); // image count
    out.push(32); // width
    out.push(32); // height
    out.push(0);
    out.push(0);
    out.extend_from_slice(&1u16.to_le_bytes()); // planes
    out.extend_from_slice(&32u16.to_le_bytes()); // bpp
    out.extend_from_slice(&(png.len() as u32).to_le_bytes());
    out.extend_from_slice(&22u32.to_le_bytes()); // offset
    out.extend_from_slice(&png);
    out
}

fn build_wav(seconds: u32) -> Vec<u8> {
    let sample_rate = 44100u32;
    let channels = 2u16;
    let bits_per_sample = 16u16;
    let byte_rate = sample_rate * channels as u32 * (bits_per_sample as u32 / 8);
    let block_align = channels * (bits_per_sample / 8);
    let data_size = byte_rate * seconds;
    let mut out = Vec::with_capacity(44 + data_size as usize);
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&(36 + data_size).to_le_bytes());
    out.extend_from_slice(b"WAVE");
    out.extend_from_slice(b"fmt ");
    out.extend_from_slice(&16u32.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes()); // PCM
    out.extend_from_slice(&channels.to_le_bytes());
    out.extend_from_slice(&sample_rate.to_le_bytes());
    out.extend_from_slice(&byte_rate.to_le_bytes());
    out.extend_from_slice(&block_align.to_le_bytes());
    out.extend_from_slice(&bits_per_sample.to_le_bytes());
    out.extend_from_slice(b"data");
    out.extend_from_slice(&data_size.to_le_bytes());
    out.resize(44 + data_size as usize, 0);
    out
}

fn build_mp3() -> Vec<u8> {
    // ID3v2.3 empty header + 10 silent MPEG-1 Layer III 128kbps 44100Hz frames (417 bytes each)
    let mut out = vec![b'I', b'D', b'3', 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
    for _ in 0..10 {
        let mut frame = vec![0u8; 417];
        frame[0] = 0xFF;
        frame[1] = 0xFB;
        frame[2] = 0x90;
        frame[3] = 0x64;
        out.extend_from_slice(&frame);
    }
    out
}

fn build_mp4() -> Vec<u8> {
    let mut out = Vec::new();
    // ftyp box (24 bytes)
    out.extend_from_slice(&24u32.to_be_bytes());
    out.extend_from_slice(b"ftyp");
    out.extend_from_slice(b"isom");
    out.extend_from_slice(&0x00000200u32.to_be_bytes());
    out.extend_from_slice(b"isom");
    out.extend_from_slice(b"mp41");
    // Minimal moov -> mvhd box (116 bytes)
    let mvhd_size = 108u32;
    let moov_size = 8 + mvhd_size;
    out.extend_from_slice(&moov_size.to_be_bytes());
    out.extend_from_slice(b"moov");
    out.extend_from_slice(&mvhd_size.to_be_bytes());
    out.extend_from_slice(b"mvhd");
    let mut mvhd = vec![0u8; 100];
    mvhd[12..16].copy_from_slice(&1000u32.to_be_bytes()); // timescale
    mvhd[20..24].copy_from_slice(&0x0001_0000u32.to_be_bytes()); // rate 1.0
    mvhd[24..26].copy_from_slice(&0x0100u16.to_be_bytes()); // volume 1.0
    mvhd[36..40].copy_from_slice(&0x0001_0000u32.to_be_bytes()); // matrix[0]
    mvhd[52..56].copy_from_slice(&0x0001_0000u32.to_be_bytes()); // matrix[4]
    mvhd[68..72].copy_from_slice(&0x4000_0000u32.to_be_bytes()); // matrix[8]
    mvhd[96..100].copy_from_slice(&1u32.to_be_bytes()); // next_track_id
    out.extend_from_slice(&mvhd);
    out
}

fn build_pdf(title: &str) -> Vec<u8> {
    let safe_title: String = title
        .chars()
        .map(|c| {
            if c.is_ascii() && c != '(' && c != ')' && c != '\\' {
                c
            } else {
                ' '
            }
        })
        .collect();
    let stream = format!("BT /F1 18 Tf 54 740 Td ({}) Tj ET", safe_title.trim());
    let mut pdf = String::new();
    pdf.push_str("%PDF-1.4\n");
    let o1 = pdf.len();
    pdf.push_str("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
    let o2 = pdf.len();
    pdf.push_str("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
    let o3 = pdf.len();
    pdf.push_str("3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n");
    let o4 = pdf.len();
    pdf.push_str(&format!(
        "4 0 obj\n<< /Length {} >>\nstream\n{}\nendstream\nendobj\n",
        stream.len(),
        stream
    ));
    let o5 = pdf.len();
    pdf.push_str("5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n");
    let xref_pos = pdf.len();
    pdf.push_str("xref\n0 6\n0000000000 65535 f \n");
    for off in [o1, o2, o3, o4, o5] {
        pdf.push_str(&format!("{off:010} 00000 n \n"));
    }
    pdf.push_str(&format!(
        "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n"
    ));
    pdf.into_bytes()
}

fn build_zip_entries(entries: &[(&str, &[u8], bool)]) -> Result<Vec<u8>, String> {
    let mut cursor = Cursor::new(Vec::<u8>::new());
    {
        let mut zip = ZipWriter::new(&mut cursor);
        for (name, data, stored) in entries {
            let opts = FileOptions::default().compression_method(if *stored {
                CompressionMethod::Stored
            } else {
                CompressionMethod::Deflated
            });
            zip.start_file(*name, opts)
                .map_err(|e| format!("ZIP error: {e}"))?;
            zip.write_all(data)
                .map_err(|e| format!("ZIP write error: {e}"))?;
        }
        zip.finish().map_err(|e| format!("ZIP finish error: {e}"))?;
    }
    Ok(cursor.into_inner())
}

fn build_docx(title: &str, text: &str) -> Result<Vec<u8>, String> {
    let content_types = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>"#;
    let rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"#;
    let mut paras = format!(
        "<w:p><w:r><w:rPr><w:b/><w:sz w:val=\"32\"/></w:rPr><w:t xml:space=\"preserve\">{}</w:t></w:r></w:p>",
        xml_escape(title)
    );
    for line in text.lines() {
        paras.push_str(&format!(
            "<w:p><w:r><w:t xml:space=\"preserve\">{}</w:t></w:r></w:p>",
            xml_escape(line)
        ));
    }
    let doc = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>{paras}<w:sectPr/></w:body>
</w:document>"#
    );
    build_zip_entries(&[
        ("[Content_Types].xml", content_types.as_bytes(), false),
        ("_rels/.rels", rels.as_bytes(), false),
        ("word/document.xml", doc.as_bytes(), false),
    ])
}

fn build_xlsx(title: &str) -> Result<Vec<u8>, String> {
    let content_types = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>"#;
    let rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>"#;
    let wb = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets>
</workbook>"#;
    let wb_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>"#;
    let sheet1 = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="inlineStr"><is><t>{}</t></is></c><c r="B1" t="inlineStr"><is><t>Value</t></is></c></row>
    <row r="2"><c r="A2" t="inlineStr"><is><t>Item 1</t></is></c><c r="B2"><v>0</v></c></row>
  </sheetData>
</worksheet>"#,
        xml_escape(title)
    );
    build_zip_entries(&[
        ("[Content_Types].xml", content_types.as_bytes(), false),
        ("_rels/.rels", rels.as_bytes(), false),
        ("xl/workbook.xml", wb.as_bytes(), false),
        ("xl/_rels/workbook.xml.rels", wb_rels.as_bytes(), false),
        ("xl/worksheets/sheet1.xml", sheet1.as_bytes(), false),
    ])
}

fn build_pptx(title: &str) -> Result<Vec<u8>, String> {
    let content_types = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
</Types>"#;
    let rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>"#;
    let pres = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst>
  <p:sldSz cx="9144000" cy="5143500" type="screen16x9"/>
</p:presentation>"#;
    let pres_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
</Relationships>"#;
    let slide1 = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:sp><p:txBody><a:bodyPr/><a:p><a:r><a:t>{}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>
</p:sld>"#,
        xml_escape(title)
    );
    build_zip_entries(&[
        ("[Content_Types].xml", content_types.as_bytes(), false),
        ("_rels/.rels", rels.as_bytes(), false),
        ("ppt/presentation.xml", pres.as_bytes(), false),
        ("ppt/_rels/presentation.xml.rels", pres_rels.as_bytes(), false),
        ("ppt/slides/slide1.xml", slide1.as_bytes(), false),
    ])
}

fn build_odt(title: &str, text: &str) -> Result<Vec<u8>, String> {
    let manifest = r#"<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
</manifest:manifest>"#;
    let mut body = format!("<text:h text:outline-level=\"1\">{}</text:h>", xml_escape(title));
    for line in text.lines() {
        body.push_str(&format!("<text:p>{}</text:p>", xml_escape(line)));
    }
    let content = format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.2">
  <office:body><office:text>{body}</office:text></office:body>
</office:document-content>"#
    );
    build_zip_entries(&[
        ("mimetype", b"application/vnd.oasis.opendocument.text", true),
        ("META-INF/manifest.xml", manifest.as_bytes(), false),
        ("content.xml", content.as_bytes(), false),
    ])
}

fn build_epub(title: &str, text: &str) -> Result<Vec<u8>, String> {
    let container = r#"<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>"#;
    let opf = format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">urn:uuid:ketharune-book</dc:identifier>
    <dc:title>{}</dc:title>
    <dc:language>en</dc:language>
  </metadata>
  <manifest>
    <item id="ch1" href="chapter1.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine><itemref idref="ch1"/></spine>
</package>"#,
        xml_escape(title)
    );
    let mut body = format!("<h1>{}</h1>", xml_escape(title));
    for line in text.lines() {
        body.push_str(&format!("<p>{}</p>", xml_escape(line)));
    }
    let ch1 = format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>{}</title></head><body>{body}</body></html>"#,
        xml_escape(title)
    );
    build_zip_entries(&[
        ("mimetype", b"application/epub+zip", true),
        ("META-INF/container.xml", container.as_bytes(), false),
        ("OEBPS/content.opf", opf.as_bytes(), false),
        ("OEBPS/chapter1.xhtml", ch1.as_bytes(), false),
    ])
}

fn build_sqlite_bytes(base_dir: &Path) -> Result<Vec<u8>, String> {
    let _ = std::fs::create_dir_all(base_dir);
    let tmp = base_dir.join(format!(
        ".ketharune-new-db-{}-{}.sqlite",
        std::process::id(),
        chrono::Local::now().timestamp_nanos_opt().unwrap_or(0)
    ));
    {
        let conn = rusqlite::Connection::open(&tmp)
            .map_err(|e| format!("SQLite create error: {e}"))?;
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS items (
               id INTEGER PRIMARY KEY AUTOINCREMENT,
               title TEXT NOT NULL,
               notes TEXT DEFAULT ''
             );",
        )
        .map_err(|e| format!("SQLite init error: {e}"))?;
    }
    let bytes = std::fs::read(&tmp).map_err(|e| format!("SQLite read error: {e}"))?;
    let _ = std::fs::remove_file(&tmp);
    Ok(bytes)
}

const MAX_ZIP_ENTRY_BYTES: u64 = 8 * 1024 * 1024;

fn read_zip_entry_capped<R: Read>(r: &mut R) -> String {
    let mut buf = Vec::new();
    let _ = r.take(MAX_ZIP_ENTRY_BYTES).read_to_end(&mut buf);
    String::from_utf8_lossy(&buf).into_owned()
}

fn build_empty_zip() -> Vec<u8> {
    vec![
        0x50, 0x4B, 0x05, 0x06, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    ]
}

fn is_extra_text_ext(ext: &str) -> bool {
    markdown_vault::is_text_or_code_ext(ext)
        || matches!(
            ext,
            "mdown" | "mkd" | "rmd" | "qmd" | "rst" | "adoc" | "asciidoc" | "org" | "ltx"
                | "sty" | "cls" | "nfo" | "me" | "asc" | "typ" | "spmd" | "ssa" | "sub" | "sbv"
                | "lrc" | "fdx" | "abw" | "dxf" | "drawio" | "styl" | "astro" | "ejs" | "hbs"
                | "pug" | "webmanifest" | "cts" | "pyw" | "pyi" | "ipynb" | "fs" | "vb" | "scala"
                | "groovy" | "m" | "mm" | "dart" | "pl" | "pm" | "r" | "jl" | "ex" | "exs" | "erl"
                | "hs" | "ml" | "clj" | "zig" | "nim" | "sol" | "asm" | "fish" | "psm1" | "awk"
                | "cmake" | "makefile" | "dockerfile" | "glsl" | "hlsl" | "gd" | "ink" | "yarn"
                | "tw" | "jsonc" | "json5" | "jsonl" | "ndjson" | "xsd" | "xsl" | "plist" | "reg"
                | "gpx" | "ics" | "vcf" | "rss" | "atom" | "obj" | "mtl" | "gltf" | "dae" | "step"
                | "fnt" | "hex" | "dif" | "sylk" | "text"
        )
}

pub fn create_starter_file(
    data_dir: &Path,
    project_id: &str,
    file_name: &str,
    initial_text: &str,
) -> Result<ImportedAssetNode, String> {
    let p = PathBuf::from(file_name.trim());
    let file_ext = p
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_lowercase())
        .unwrap_or_default();
    let title = p
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "file".to_string());

    let (base_mime, base_kind) = markdown_vault::classify_file_ext(&file_ext);

    if is_extra_text_ext(&file_ext) {
        let content = initial_text.to_string();
        let file_size = content.len() as u64;
        let media_kind = if base_kind == "binary" {
            if matches!(
                file_ext.as_str(),
                "md" | "markdown" | "mdx" | "mdown" | "mkd" | "rmd" | "qmd" | "txt" | "text"
                    | "log" | "rst" | "adoc" | "asciidoc" | "org" | "tex" | "ltx" | "nfo"
                    | "me" | "asc" | "typ" | "fountain" | "spmd" | "srt" | "vtt" | "ass"
                    | "ssa" | "sub" | "sbv" | "lrc"
            ) {
                "text"
            } else {
                "code"
            }
        } else {
            base_kind
        };
        return Ok(ImportedAssetNode {
            title,
            file_ext,
            mime_type: base_mime.to_string(),
            media_kind: media_kind.to_string(),
            file_size,
            content,
            asset_path: String::new(),
        });
    }

    let bytes: Vec<u8> = match file_ext.as_str() {
        "docx" => build_docx(&title, initial_text)?,
        "xlsx" => build_xlsx(&title)?,
        "pptx" => build_pptx(&title)?,
        "odt" => build_odt(&title, initial_text)?,
        "epub" => build_epub(&title, initial_text)?,
        "fb2" => format!(
            "<?xml version=\"1.0\" encoding=\"utf-8\"?><FictionBook><description><title-info><book-title>{}</book-title></title-info></description><body><section><p>{}</p></section></body></FictionBook>",
            xml_escape(&title),
            xml_escape(initial_text)
        )
        .into_bytes(),
        "rtf" => format!(
            "{{\\rtf1\\ansi\\deff0 {{\\fonttbl {{\\f0 Arial;}}}}\\f0\\fs24 {} \\par {}}}",
            title.replace('\\', "\\\\").replace('{', "\\{").replace('}', "\\}"),
            initial_text.replace('\\', "\\\\").replace('{', "\\{").replace('}', "\\}")
        )
        .into_bytes(),
        "pdf" => build_pdf(&title),
        "png" => build_png(512, 512),
        "bmp" => build_bmp(256, 256),
        "gif" => build_gif(),
        "jpg" | "jpeg" | "jfif" => build_jpeg(),
        "webp" => build_webp(),
        "ico" => build_ico(),
        "wav" => build_wav(1),
        "mp3" => build_mp3(),
        "mp4" | "m4v" | "mov" => build_mp4(),
        "zip" => build_empty_zip(),
        "sqlite" | "sqlite3" | "db" | "db3" | "s3db" => build_sqlite_bytes(data_dir)?,
        _ => {
            if !initial_text.is_empty() {
                initial_text.as_bytes().to_vec()
            } else {
                Vec::new()
            }
        }
    };

    let safe_file_name = if file_ext.is_empty() {
        title.clone()
    } else {
        format!("{title}.{file_ext}")
    };
    let asset_path = store::store_asset_bytes(data_dir, project_id, &safe_file_name, &bytes)?;
    Ok(ImportedAssetNode {
        title,
        file_ext,
        mime_type: base_mime.to_string(),
        media_kind: base_kind.to_string(),
        file_size: bytes.len() as u64,
        content: String::new(),
        asset_path,
    })
}

fn detect_magic_format(bytes: &[u8]) -> &'static str {
    if bytes.is_empty() {
        return "Empty file";
    }
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return "PNG image";
    }
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return "JPEG image";
    }
    if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        return "GIF image";
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return "WebP image";
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WAVE" {
        return "WAVE audio";
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"AVI " {
        return "AVI video";
    }
    if bytes.starts_with(b"BM") {
        return "BMP image";
    }
    if bytes.starts_with(b"%PDF-") {
        return "PDF document";
    }
    if bytes.starts_with(b"SQLite format 3\0") {
        return "SQLite 3 database";
    }
    if bytes.starts_with(b"PK\x03\x04") || bytes.starts_with(b"PK\x05\x06") {
        return "ZIP / Office / Archive container";
    }
    if bytes.starts_with(b"Rar!\x1a\x07") {
        return "RAR archive";
    }
    if bytes.starts_with(b"7z\xBC\xAF\x27\x1C") {
        return "7-Zip archive";
    }
    if bytes.starts_with(&[0x1F, 0x8B]) {
        return "GZIP archive";
    }
    if bytes.starts_with(b"fLaC") {
        return "FLAC audio";
    }
    if bytes.starts_with(b"OggS") {
        return "OGG container";
    }
    if bytes.starts_with(b"ID3") || (bytes.len() > 2 && bytes[0] == 0xFF && (bytes[1] & 0xE0) == 0xE0) {
        return "MP3 / MPEG audio";
    }
    if bytes.len() >= 12 && &bytes[4..8] == b"ftyp" {
        return "ISO BMFF (MP4 / M4A / MOV)";
    }
    if bytes.starts_with(&[0x1A, 0x45, 0xDF, 0xA3]) {
        return "Matroska / WebM container";
    }
    if bytes.starts_with(b"wOF2") {
        return "WOFF2 font";
    }
    if bytes.starts_with(b"wOFF") {
        return "WOFF font";
    }
    if bytes.starts_with(b"OTTO") {
        return "OpenType font";
    }
    if bytes.starts_with(&[0x00, 0x01, 0x00, 0x00]) {
        return "TrueType font";
    }
    if bytes.starts_with(b"MZ") {
        return "PE executable / DLL";
    }
    if bytes.starts_with(b"\x7FELF") {
        return "ELF binary";
    }
    if bytes.starts_with(b"\x00asm") {
        return "WebAssembly binary";
    }
    if bytes.starts_with(b"glTF") {
        return "glTF Binary 3D";
    }
    if bytes.starts_with(b"{\\rtf") {
        return "RTF document";
    }
    if check_mostly_text(bytes) {
        return "UTF-8 / Text file";
    }
    "Binary data"
}

fn check_mostly_text(bytes: &[u8]) -> bool {
    if bytes.is_empty() {
        return true;
    }
    let sample = &bytes[..bytes.len().min(8192)];
    if sample.contains(&0) {
        return false;
    }
    let mut bad = 0usize;
    for &b in sample {
        if b < 0x09 || (b > 0x0D && b < 0x20) {
            bad += 1;
        }
    }
    bad * 100 / sample.len().max(1) < 3
}

fn build_hex_preview(bytes: &[u8]) -> Vec<HexRow> {
    let slice = &bytes[..bytes.len().min(4096)];
    let mut rows = Vec::with_capacity(slice.len().div_ceil(16));
    for (idx, chunk) in slice.chunks(16).enumerate() {
        let mut hex = String::with_capacity(48);
        let mut ascii = String::with_capacity(16);
        for (i, &b) in chunk.iter().enumerate() {
            if i == 8 {
                hex.push(' ');
            }
            hex.push_str(&format!("{b:02x} "));
            ascii.push(if (0x20..=0x7E).contains(&b) {
                b as char
            } else {
                '.'
            });
        }
        rows.push(HexRow {
            offset: format!("{:08x}", idx * 16),
            hex: hex.trim_end().to_string(),
            ascii,
        });
    }
    rows
}

fn extract_printable_strings(bytes: &[u8]) -> Vec<String> {
    let sample = &bytes[..bytes.len().min(262_144)];
    let mut out = Vec::new();
    let mut cur = Vec::new();
    for &b in sample {
        if (0x20..=0x7E).contains(&b) || b == b'\t' {
            cur.push(b);
        } else {
            if cur.len() >= 4 {
                if let Ok(s) = std::str::from_utf8(&cur) {
                    let t = s.trim();
                    if t.len() >= 4 {
                        out.push(t.chars().take(160).collect());
                        if out.len() >= 120 {
                            return out;
                        }
                    }
                }
            }
            cur.clear();
        }
    }
    if cur.len() >= 4 && out.len() < 120 {
        if let Ok(s) = std::str::from_utf8(&cur) {
            let t = s.trim();
            if t.len() >= 4 {
                out.push(t.chars().take(160).collect());
            }
        }
    }
    out
}

fn parse_rtf_text(bytes: &[u8]) -> String {
    let s = String::from_utf8_lossy(bytes);
    let mut out = String::new();
    let chars: Vec<char> = s.chars().collect();
    let mut i = 0;
    let mut group_skip = 0usize;
    let mut depth = 0usize;
    while i < chars.len() {
        let ch = chars[i];
        if ch == '{' {
            depth += 1;
            let rest: String = chars[i + 1..chars.len().min(i + 16)].iter().collect();
            if group_skip == 0
                && (rest.starts_with("\\fonttbl")
                    || rest.starts_with("\\colortbl")
                    || rest.starts_with("\\stylesheet")
                    || rest.starts_with("\\info")
                    || rest.starts_with("\\*\\"))
            {
                group_skip = depth;
            }
            i += 1;
        } else if ch == '}' {
            if group_skip == depth {
                group_skip = 0;
            }
            depth = depth.saturating_sub(1);
            i += 1;
        } else if ch == '\\' {
            i += 1;
            if i >= chars.len() {
                break;
            }
            let next = chars[i];
            if next == '\\' || next == '{' || next == '}' {
                if group_skip == 0 {
                    out.push(next);
                }
                i += 1;
            } else if next == '\'' && i + 2 < chars.len() {
                let hex: String = chars[i + 1..i + 3].iter().collect();
                if group_skip == 0 {
                    if let Ok(val) = u8::from_str_radix(&hex, 16) {
                        out.push(val as char);
                    }
                }
                i += 3;
            } else {
                let mut word = String::new();
                while i < chars.len() && chars[i].is_ascii_alphabetic() {
                    word.push(chars[i]);
                    i += 1;
                }
                while i < chars.len() && (chars[i].is_ascii_digit() || chars[i] == '-') {
                    i += 1;
                }
                if i < chars.len() && chars[i] == ' ' {
                    i += 1;
                }
                if group_skip == 0 && (word == "par" || word == "line") {
                    out.push('\n');
                } else if group_skip == 0 && word == "tab" {
                    out.push('\t');
                }
            }
        } else {
            if group_skip == 0 && ch != '\r' && ch != '\n' {
                out.push(ch);
            }
            i += 1;
        }
    }
    out.trim().to_string()
}

fn parse_xlsx_shared_strings(xml: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut rest = xml;
    while let Some(start) = rest.find("<si") {
        let after = &rest[start..];
        let Some(end_tag) = after.find("</si>") else { break };
        let block = &after[..end_tag + 5];
        out.push(strip_xml_tags(block).replace('\n', " "));
        rest = &after[end_tag + 5..];
    }
    out
}

fn col_letters_to_idx(cell_ref: &str) -> usize {
    let mut idx = 0usize;
    for ch in cell_ref.chars() {
        if ch.is_ascii_alphabetic() {
            idx = idx * 26 + (ch.to_ascii_uppercase() as usize - 'A' as usize + 1);
        } else {
            break;
        }
    }
    idx.saturating_sub(1)
}

fn parse_xlsx_sheet_rows(xml: &str, shared: &[String]) -> Vec<Vec<String>> {
    let mut rows = Vec::new();
    let mut rest = xml;
    while let Some(rstart) = rest.find("<row") {
        if rows.len() >= 200 {
            break;
        }
        let after_r = &rest[rstart..];
        let Some(rend) = after_r.find("</row>") else {
            break;
        };
        let rblock = &after_r[..rend + 6];
        let mut cells: Vec<String> = Vec::new();
        let mut cre = rblock;
        while let Some(cstart) = cre.find("<c ") {
            let after_c = &cre[cstart..];
            let Some(cend_open) = after_c.find('>') else { break };
            let open_tag = &after_c[..cend_open + 1];
            let is_self_close = open_tag.ends_with("/>");
            let cell_body = if is_self_close {
                ""
            } else if let Some(cend) = after_c.find("</c>") {
                &after_c[cend_open + 1..cend]
            } else {
                ""
            };

            let col_idx = if let Some(rp) = open_tag.find("r=\"") {
                let s = &open_tag[rp + 3..];
                let end = s.find('"').unwrap_or(0);
                col_letters_to_idx(&s[..end])
            } else {
                cells.len()
            };

            let ctype = if let Some(tp) = open_tag.find("t=\"") {
                let s = &open_tag[tp + 3..];
                let end = s.find('"').unwrap_or(0);
                &s[..end]
            } else {
                ""
            };

            let val = if ctype == "s" {
                let raw_i = strip_xml_tags(cell_body).trim().parse::<usize>().ok();
                raw_i.and_then(|i| shared.get(i).cloned()).unwrap_or_default()
            } else {
                strip_xml_tags(cell_body).replace('\n', " ")
            };

            while cells.len() <= col_idx {
                cells.push(String::new());
            }
            cells[col_idx] = val;

            if is_self_close {
                cre = &after_c[cend_open + 1..];
            } else if let Some(cend) = after_c.find("</c>") {
                cre = &after_c[cend + 4..];
            } else {
                break;
            }
        }
        if !cells.is_empty() {
            rows.push(cells);
        }
        rest = &after_r[rend + 6..];
    }
    rows
}

fn inspect_sqlite(full_path: &Path) -> Vec<DbTablePreview> {
    let mut tables = Vec::new();
    let Ok(conn) = rusqlite::Connection::open_with_flags(
        full_path,
        rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
    ) else {
        return tables;
    };
    let mut tbl_names = Vec::new();
    if let Ok(mut stmt) = conn.prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name LIMIT 40",
    ) {
        if let Ok(iter) = stmt.query_map([], |r| r.get::<_, String>(0)) {
            for item in iter.flatten() {
                tbl_names.push(item);
            }
        }
    }
    for name in tbl_names {
        let quoted = format!("\"{}\"", name.replace('"', "\"\""));
        let mut columns = Vec::new();
        if let Ok(mut stmt) = conn.prepare(&format!("PRAGMA table_info({quoted})")) {
            if let Ok(iter) = stmt.query_map([], |r| r.get::<_, String>(1)) {
                for c in iter.flatten() {
                    columns.push(c);
                }
            }
        }
        let row_count: i64 = conn
            .query_row(&format!("SELECT COUNT(*) FROM {quoted}"), [], |r| r.get(0))
            .unwrap_or(0);
        let mut rows = Vec::new();
        if !columns.is_empty() {
            let col_count = columns.len();
            if let Ok(mut stmt) = conn.prepare(&format!("SELECT * FROM {quoted} LIMIT 80")) {
                if let Ok(iter) = stmt.query_map([], |r| {
                    let mut row = Vec::with_capacity(col_count);
                    for i in 0..col_count {
                        let v = r.get_ref(i).ok();
                        let s = match v {
                            Some(rusqlite::types::ValueRef::Null) | None => "NULL".to_string(),
                            Some(rusqlite::types::ValueRef::Integer(n)) => n.to_string(),
                            Some(rusqlite::types::ValueRef::Real(f)) => f.to_string(),
                            Some(rusqlite::types::ValueRef::Text(t)) => {
                                String::from_utf8_lossy(t).to_string()
                            }
                            Some(rusqlite::types::ValueRef::Blob(b)) => {
                                format!("<BLOB {} B>", b.len())
                            }
                        };
                        row.push(s);
                    }
                    Ok(row)
                }) {
                    for row in iter.flatten() {
                        rows.push(row);
                    }
                }
            }
        }
        tables.push(DbTablePreview {
            name,
            columns,
            row_count,
            rows,
        });
    }
    tables
}

pub fn inspect_asset(
    data_dir: &Path,
    project_id: &str,
    asset_path: &str,
    file_ext: &str,
) -> Result<AssetInspection, String> {
    let full = store::resolve_asset_full_path(data_dir, project_id, asset_path)?;
    if !full.is_file() {
        return Err("Файл проекта не найден на диске.".into());
    }
    let meta = std::fs::metadata(&full).map_err(|e| e.to_string())?;
    let file_size = meta.len();
    // Read up to 16 MB into memory for inspection to remain instant on huge files
    let read_cap = file_size.min(16 * 1024 * 1024) as usize;
    let mut bytes = Vec::with_capacity(read_cap);
    std::fs::File::open(&full)
        .map_err(|e| e.to_string())?
        .take(read_cap as u64)
        .read_to_end(&mut bytes)
        .map_err(|e| e.to_string())?;

    let ext = file_ext.trim().trim_start_matches('.').to_ascii_lowercase();
    let detected_format = detect_magic_format(&bytes).to_string();
    let is_mostly_text = check_mostly_text(&bytes);
    let hex_preview = build_hex_preview(&bytes);
    let printable_strings = extract_printable_strings(&bytes);

    let mut extracted_kind = if is_mostly_text {
        "text".to_string()
    } else {
        "binary".to_string()
    };
    let mut extracted_text = String::new();
    let mut table_sheets = Vec::new();
    let mut archive_entries = Vec::new();
    let mut db_tables = Vec::new();

    // SQLite DB detection by magic bytes OR extension
    if bytes.starts_with(b"SQLite format 3\0")
        || matches!(ext.as_str(), "sqlite" | "sqlite3" | "db" | "db3" | "s3db")
    {
        db_tables = inspect_sqlite(&full);
        if !db_tables.is_empty() || bytes.starts_with(b"SQLite format 3\0") {
            extracted_kind = "database".to_string();
        }
    }

    // ZIP-based formats (Office, EPUB, archives)
    if bytes.starts_with(b"PK\x03\x04") || bytes.starts_with(b"PK\x05\x06") {
        if let Ok(mut archive) = ZipArchive::new(Cursor::new(&bytes)) {
            let mut names = Vec::new();
            for i in 0..archive.len() {
                if let Ok(f) = archive.by_index(i) {
                    let name = f.name().to_string();
                    if archive_entries.len() < 500 {
                        archive_entries.push(ArchiveEntryInfo {
                            name: name.clone(),
                            size: f.size(),
                            compressed_size: f.compressed_size(),
                            is_dir: f.is_dir(),
                        });
                    }
                    names.push(name);
                }
            }

            if ext == "docx" || names.iter().any(|n| n == "word/document.xml") {
                if let Ok(mut f) = archive.by_name("word/document.xml") {
                    let xml = read_zip_entry_capped(&mut f);
                    extracted_text = strip_xml_tags(&xml);
                    extracted_kind = "document".to_string();
                }
            } else if ext == "odt"
                || (ext == "ott")
                || names.iter().any(|n| n == "content.xml")
            {
                if let Ok(mut f) = archive.by_name("content.xml") {
                    let xml = read_zip_entry_capped(&mut f);
                    if ext == "ods" || ext == "ots" {
                        let text = strip_xml_tags(&xml);
                        extracted_text = text;
                        extracted_kind = "document".to_string();
                    } else {
                        extracted_text = strip_xml_tags(&xml);
                        extracted_kind = "document".to_string();
                    }
                }
            } else if ext == "pptx"
                || ext == "ppsx"
                || names.iter().any(|n| n.starts_with("ppt/slides/slide"))
            {
                let mut slide_names: Vec<String> = names
                    .iter()
                    .filter(|n| n.starts_with("ppt/slides/slide") && n.ends_with(".xml"))
                    .cloned()
                    .collect();
                slide_names.sort();
                let mut parts = Vec::new();
                for (si, sn) in slide_names.iter().enumerate() {
                    if let Ok(mut f) = archive.by_name(sn) {
                        let xml = read_zip_entry_capped(&mut f);
                        let t = strip_xml_tags(&xml);
                        parts.push(format!("--- Slide {} ---\n{}", si + 1, t));
                    }
                }
                if !parts.is_empty() {
                    extracted_text = parts.join("\n\n");
                    extracted_kind = "document".to_string();
                }
            } else if ext == "xlsx"
                || ext == "xlsm"
                || names.iter().any(|n| n.starts_with("xl/worksheets/sheet"))
            {
                let shared = if let Ok(mut f) = archive.by_name("xl/sharedStrings.xml") {
                    let xml = read_zip_entry_capped(&mut f);
                    parse_xlsx_shared_strings(&xml)
                } else {
                    Vec::new()
                };
                let mut sheet_names: Vec<String> = names
                    .iter()
                    .filter(|n| n.starts_with("xl/worksheets/sheet") && n.ends_with(".xml"))
                    .cloned()
                    .collect();
                sheet_names.sort();
                for sn in sheet_names.iter().take(20) {
                    if let Ok(mut f) = archive.by_name(sn) {
                        let xml = read_zip_entry_capped(&mut f);
                        let label = sn
                            .rsplit('/')
                            .next()
                            .unwrap_or(sn)
                            .trim_end_matches(".xml")
                            .to_string();
                        table_sheets.push(SheetPreview {
                            name: label,
                            rows: parse_xlsx_sheet_rows(&xml, &shared),
                        });
                    }
                }
                if !table_sheets.is_empty() {
                    extracted_kind = "spreadsheet".to_string();
                }
            } else if ext == "epub"
                || names.iter().any(|n| n == "META-INF/container.xml")
            {
                let mut chapter_names: Vec<String> = names
                    .iter()
                    .filter(|n| {
                        let l = n.to_ascii_lowercase();
                        (l.ends_with(".xhtml") || l.ends_with(".html") || l.ends_with(".htm"))
                            && !l.contains("nav.")
                    })
                    .cloned()
                    .collect();
                chapter_names.sort();
                let mut parts = Vec::new();
                for cn in chapter_names.iter().take(40) {
                    if let Ok(mut f) = archive.by_name(cn) {
                        let html = read_zip_entry_capped(&mut f);
                        let t = strip_xml_tags(&html);
                        if !t.is_empty() {
                            parts.push(t);
                        }
                    }
                }
                if !parts.is_empty() {
                    extracted_text = parts.join("\n\n");
                    extracted_kind = "document".to_string();
                }
            }

            if extracted_kind == "binary" {
                extracted_kind = "archive".to_string();
            }
        }
    } else if ext == "rtf" || bytes.starts_with(b"{\\rtf") {
        extracted_text = parse_rtf_text(&bytes);
        extracted_kind = "document".to_string();
    } else if ext == "fb2" {
        let raw = String::from_utf8_lossy(&bytes);
        extracted_text = strip_xml_tags(&raw);
        extracted_kind = "document".to_string();
    } else if extracted_kind == "text" {
        let cap = bytes.len().min(262_144);
        extracted_text = String::from_utf8_lossy(&bytes[..cap]).to_string();
    }

    Ok(AssetInspection {
        file_size,
        detected_format,
        is_mostly_text,
        extracted_kind,
        extracted_text,
        table_sheets,
        archive_entries,
        db_tables,
        hex_preview,
        printable_strings,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn creates_and_inspects_valid_starter_files() {
        let dir = std::env::temp_dir().join(format!("ketharune-fs-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        // DOCX round-trip
        let docx = create_starter_file(&dir, "proj-test-001", "Story.docx", "Hello world").unwrap();
        assert!(!docx.asset_path.is_empty());
        let ins = inspect_asset(&dir, "proj-test-001", &docx.asset_path, "docx").unwrap();
        assert_eq!(ins.extracted_kind, "document");
        assert!(ins.extracted_text.contains("Story"));
        assert!(ins.extracted_text.contains("Hello world"));

        // XLSX round-trip
        let xlsx = create_starter_file(&dir, "proj-test-001", "Budget.xlsx", "").unwrap();
        let ins_x = inspect_asset(&dir, "proj-test-001", &xlsx.asset_path, "xlsx").unwrap();
        assert_eq!(ins_x.extracted_kind, "spreadsheet");
        assert_eq!(ins_x.table_sheets.len(), 1);
        assert_eq!(ins_x.table_sheets[0].rows[0][0], "Budget");

        // SQLite round-trip
        let db = create_starter_file(&dir, "proj-test-001", "Lore.sqlite", "").unwrap();
        let ins_db = inspect_asset(&dir, "proj-test-001", &db.asset_path, "sqlite").unwrap();
        assert_eq!(ins_db.extracted_kind, "database");
        assert_eq!(ins_db.db_tables.len(), 1);
        assert_eq!(ins_db.db_tables[0].name, "items");

        // PNG valid signature
        let png = create_starter_file(&dir, "proj-test-001", "Cover.png", "").unwrap();
        let png_bytes = store::read_asset_bytes(&dir, "proj-test-001", &png.asset_path).unwrap();
        assert!(png_bytes.starts_with(b"\x89PNG\r\n\x1a\n"));

        // PDF valid header
        let pdf = create_starter_file(&dir, "proj-test-001", "Book.pdf", "").unwrap();
        let pdf_bytes = store::read_asset_bytes(&dir, "proj-test-001", &pdf.asset_path).unwrap();
        assert!(pdf_bytes.starts_with(b"%PDF-1.4"));

        // WAV valid RIFF header
        let wav = create_starter_file(&dir, "proj-test-001", "Voice.wav", "").unwrap();
        let wav_bytes = store::read_asset_bytes(&dir, "proj-test-001", &wav.asset_path).unwrap();
        assert!(wav_bytes.starts_with(b"RIFF"));
        assert_eq!(&wav_bytes[8..12], b"WAVE");

        // Unknown custom extension round-trip (text inspectable!)
        let custom = create_starter_file(&dir, "proj-test-001", "notes.mycustom", "Custom content 123").unwrap();
        let ins_c = inspect_asset(&dir, "proj-test-001", &custom.asset_path, "mycustom").unwrap();
        assert!(ins_c.is_mostly_text);
        assert!(ins_c.extracted_text.contains("Custom content 123"));
        assert!(!ins_c.hex_preview.is_empty());

        // Markdown inline text
        let md = create_starter_file(&dir, "proj-test-001", "Chapter.md", "# Chapter 1").unwrap();
        assert!(md.asset_path.is_empty());
        assert_eq!(md.content, "# Chapter 1");

        let _ = std::fs::remove_dir_all(&dir);
    }
}
