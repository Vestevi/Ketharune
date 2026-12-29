// Модуль экспорта в различные форматы
use crate::compile::{expand_cites, strip_wiki};
use crate::model::{Node, NodeKind, Project};
use serde::{Deserialize, Serialize};
use std::io::Write;

fn clean_title(title: &str) -> &str {
    title.trim_start_matches('\u{200B}').trim()
}

fn prepare_body(project: &Project, content: &str) -> String {
    let norm = content.replace("\r\n", "\n").replace('\r', "\n");
    expand_cites(&strip_wiki(&norm), &project.sources, &project.cite_style)
}

fn sanitize_css_font(font: &str) -> String {
    let cleaned: String = font
        .chars()
        .filter(|c| c.is_alphanumeric() || matches!(c, ' ' | '-' | '_'))
        .collect();
    let trimmed = cleaned.trim();
    if trimmed.is_empty() {
        "\"Times New Roman\"".to_string()
    } else {
        format!("\"{trimmed}\"")
    }
}

fn unescape_xml(text: &str) -> String {
    text.replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&apos;", "'")
        .replace("&amp;", "&")
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ExportFormat {
    // Текстовые форматы
    Markdown,
    PlainText,
    Html,
    Epub,
    Pdf,
    Docx,
    Odt,
    Rtf,
    LaTeX,

    // Форматы для сценариев
    Fountain,
    #[serde(alias = "FinalDraft", alias = "final_draft")]
    Fdx,
    Celtx,

    // Форматы для обмена
    Json,
    Yaml,
    Xml,

    // Специализированные
    #[serde(alias = "Scrivener", alias = "scrivener")]
    ManuscriptArchive,
    #[serde(alias = "Ulysses", alias = "ulysses")]
    MarkdownArchive,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportOptions {
    pub format: ExportFormat,
    pub include_metadata: bool,
    pub include_titles: bool,
    pub include_synopses: bool,
    pub include_notes: bool,
    pub include_comments: bool,
    pub page_size: PageSize,
    pub font_family: String,
    pub font_size: u32,
    pub line_spacing: f32,
    pub margin_mm: u32,
    pub page_numbers: bool,
    pub header: String,
    pub footer: String,
    pub toc: bool,
    pub chapter_starts_new_page: bool,
    pub indent_first_line: bool,
    pub indent_size_mm: f32,
    pub scene_separator: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum PageSize {
    A4,
    A5,
    Letter,
    Legal,
    B5,
    #[serde(rename = "6x9")]
    Book6x9,
    Custom { width_mm: u32, height_mm: u32 },
}

impl Default for ExportOptions {
    fn default() -> Self {
        Self {
            format: ExportFormat::Markdown,
            include_metadata: true,
            include_titles: true,
            include_synopses: false,
            include_notes: false,
            include_comments: false,
            page_size: PageSize::A4,
            font_family: "Times New Roman".into(),
            font_size: 12,
            line_spacing: 1.5,
            margin_mm: 25,
            page_numbers: true,
            header: String::new(),
            footer: String::new(),
            toc: true,
            chapter_starts_new_page: true,
            indent_first_line: true,
            indent_size_mm: 12.7,
            scene_separator: "* * *".into(),
        }
    }
}

pub fn export_to_epub(project: &Project, options: &ExportOptions) -> Result<Vec<u8>, String> {
    let mut zip = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
    let stored =
        zip::write::FileOptions::default().compression_method(zip::CompressionMethod::Stored);
    zip.start_file("mimetype", stored)
        .map_err(|e| e.to_string())?;
    zip.write_all(b"application/epub+zip")
        .map_err(|e| e.to_string())?;

    let container = r#"<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
"#;
    zip.start_file("META-INF/container.xml", zip::write::FileOptions::default())
        .map_err(|e| e.to_string())?;
    zip.write_all(container.as_bytes())
        .map_err(|e| e.to_string())?;

    let opf = generate_epub_opf(project);
    zip.start_file("OEBPS/content.opf", zip::write::FileOptions::default())
        .map_err(|e| e.to_string())?;
    zip.write_all(opf.as_bytes()).map_err(|e| e.to_string())?;

    let toc = generate_epub_toc(project);
    zip.start_file("OEBPS/toc.ncx", zip::write::FileOptions::default())
        .map_err(|e| e.to_string())?;
    zip.write_all(toc.as_bytes()).map_err(|e| e.to_string())?;

    let xhtml = generate_epub_xhtml(project, options);
    zip.start_file("OEBPS/content.xhtml", zip::write::FileOptions::default())
        .map_err(|e| e.to_string())?;
    zip.write_all(xhtml.as_bytes()).map_err(|e| e.to_string())?;

    Ok(zip.finish().map_err(|e| e.to_string())?.into_inner())
}

pub fn export_to_docx(project: &Project, options: &ExportOptions) -> Result<Vec<u8>, String> {
    let mut zip = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));

    zip.start_file("[Content_Types].xml", zip::write::FileOptions::default())
        .map_err(|e| e.to_string())?;
    zip.write_all(DOCX_CONTENT_TYPES.as_bytes())
        .map_err(|e| e.to_string())?;

    zip.start_file("_rels/.rels", zip::write::FileOptions::default())
        .map_err(|e| e.to_string())?;
    zip.write_all(DOCX_ROOT_RELS.as_bytes())
        .map_err(|e| e.to_string())?;

    zip.start_file("word/document.xml", zip::write::FileOptions::default())
        .map_err(|e| e.to_string())?;
    zip.write_all(generate_docx_document(project, options).as_bytes())
        .map_err(|e| e.to_string())?;

    zip.start_file("word/styles.xml", zip::write::FileOptions::default())
        .map_err(|e| e.to_string())?;
    zip.write_all(generate_docx_styles(options).as_bytes())
        .map_err(|e| e.to_string())?;

    zip.start_file(
        "word/_rels/document.xml.rels",
        zip::write::FileOptions::default(),
    )
    .map_err(|e| e.to_string())?;
    zip.write_all(DOCX_DOCUMENT_RELS.as_bytes())
        .map_err(|e| e.to_string())?;

    Ok(zip.finish().map_err(|e| e.to_string())?.into_inner())
}

pub fn export_to_odt(project: &Project, options: &ExportOptions) -> Result<Vec<u8>, String> {
    let mut zip = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
    let stored =
        zip::write::FileOptions::default().compression_method(zip::CompressionMethod::Stored);
    zip.start_file("mimetype", stored)
        .map_err(|e| e.to_string())?;
    zip.write_all(b"application/vnd.oasis.opendocument.text")
        .map_err(|e| e.to_string())?;

    zip.start_file("META-INF/manifest.xml", zip::write::FileOptions::default())
        .map_err(|e| e.to_string())?;
    zip.write_all(ODT_MANIFEST.as_bytes())
        .map_err(|e| e.to_string())?;

    zip.start_file("content.xml", zip::write::FileOptions::default())
        .map_err(|e| e.to_string())?;
    zip.write_all(generate_odt_content(project, options).as_bytes())
        .map_err(|e| e.to_string())?;

    zip.start_file("styles.xml", zip::write::FileOptions::default())
        .map_err(|e| e.to_string())?;
    zip.write_all(generate_odt_styles(options).as_bytes())
        .map_err(|e| e.to_string())?;

    zip.start_file("meta.xml", zip::write::FileOptions::default())
        .map_err(|e| e.to_string())?;
    zip.write_all(generate_odt_meta(project).as_bytes())
        .map_err(|e| e.to_string())?;

    Ok(zip.finish().map_err(|e| e.to_string())?.into_inner())
}

#[derive(Debug, Clone)]
enum DocBlock {
    PageBreak,
    Title(String),
    Subtitle(String),
    Author(String),
    Heading { level: u8, text: String, page_break: bool },
    Synopsis(String),
    Paragraph(String),
    SceneSeparator(String),
    Note(String),
    Comment(String),
}

fn is_non_manuscript_node(node: &Node) -> bool {
    if node.kind != NodeKind::Document {
        return false;
    }
    let ext = node.file_ext.trim().trim_start_matches('.');
    node.media_kind == "artboard"
        || ext.eq_ignore_ascii_case("canvas")
        || (!node.asset_path.is_empty() && node.content.trim().is_empty())
}

fn collect_doc_blocks(project: &Project, options: &ExportOptions) -> Vec<DocBlock> {
    let mut blocks = Vec::new();
    let p_title = clean_title(&project.title);
    if options.include_metadata {
        if !p_title.is_empty() {
            blocks.push(DocBlock::Title(p_title.to_string()));
        }
        if !project.subtitle.trim().is_empty() {
            blocks.push(DocBlock::Subtitle(project.subtitle.trim().to_string()));
        }
        if !project.author.trim().is_empty() {
            blocks.push(DocBlock::Author(project.author.trim().to_string()));
        }
        if !project.epigraph.trim().is_empty() {
            blocks.push(DocBlock::Synopsis(project.epigraph.trim().to_string()));
        }
        blocks.push(DocBlock::PageBreak);
    }

    if options.toc {
        let mut entries = Vec::new();
        pdf_collect_toc(&project.binder, 1, &mut entries);
        if !entries.is_empty() {
            blocks.push(DocBlock::Heading {
                level: 1,
                text: "Содержание".into(),
                page_break: false,
            });
            for (title, depth) in entries {
                let prefix = "  ".repeat(depth.saturating_sub(1));
                blocks.push(DocBlock::Paragraph(format!("{prefix}{title}")));
            }
            blocks.push(DocBlock::PageBreak);
        }
    }

    fn walk(
        nodes: &[Node],
        depth: usize,
        project: &Project,
        options: &ExportOptions,
        last_doc: &mut bool,
        first_chapter: &mut bool,
        blocks: &mut Vec<DocBlock>,
    ) {
        for node in nodes {
            if !node.include {
                continue;
            }
            let title = clean_title(&node.title);
            if node.kind == NodeKind::Folder {
                if options.include_titles && !title.is_empty() {
                    let pb = depth == 1 && options.chapter_starts_new_page && !*first_chapter;
                    *first_chapter = false;
                    blocks.push(DocBlock::Heading {
                        level: depth.clamp(1, 3) as u8,
                        text: title.to_string(),
                        page_break: pb,
                    });
                }
                if options.include_synopses && !node.synopsis.trim().is_empty() {
                    blocks.push(DocBlock::Synopsis(node.synopsis.trim().to_string()));
                }
                *last_doc = false;
                walk(
                    &node.children,
                    depth + 1,
                    project,
                    options,
                    last_doc,
                    first_chapter,
                    blocks,
                );
                continue;
            }
            if is_non_manuscript_node(node) {
                continue;
            }

            if *last_doc && !options.scene_separator.trim().is_empty() {
                blocks.push(DocBlock::SceneSeparator(options.scene_separator.trim().to_string()));
            }
            if options.include_titles && !title.is_empty() {
                let pb = depth == 1 && options.chapter_starts_new_page && !*first_chapter;
                *first_chapter = false;
                blocks.push(DocBlock::Heading {
                    level: depth.clamp(1, 3) as u8,
                    text: title.to_string(),
                    page_break: pb,
                });
            }
            if options.include_synopses && !node.synopsis.trim().is_empty() {
                blocks.push(DocBlock::Synopsis(node.synopsis.trim().to_string()));
            }
            if !node.content.trim().is_empty() {
                let body = prepare_body(project, &node.content);
                for para in body.split("\n\n") {
                    let trimmed = para.trim();
                    if !trimmed.is_empty() {
                        blocks.push(DocBlock::Paragraph(trimmed.to_string()));
                    }
                }
            }
            if options.include_notes && !node.notes.trim().is_empty() {
                blocks.push(DocBlock::Note(format!("Заметка: {}", node.notes.trim())));
            }
            if options.include_comments && !node.comments.is_empty() {
                for c in &node.comments {
                    let txt = c.body.trim();
                    if !txt.is_empty() {
                        let q = c.quote.trim();
                        let line = if q.is_empty() {
                            format!("Комментарий: {txt}")
                        } else {
                            format!("Комментарий («{q}»): {txt}")
                        };
                        blocks.push(DocBlock::Comment(line));
                    }
                }
            }
            *last_doc = true;
            if !node.children.is_empty() {
                walk(
                    &node.children,
                    depth + 1,
                    project,
                    options,
                    last_doc,
                    first_chapter,
                    blocks,
                );
            }
        }
    }

    let mut last_doc = false;
    let mut first_chapter = true;
    walk(
        &project.binder,
        1,
        project,
        options,
        &mut last_doc,
        &mut first_chapter,
        &mut blocks,
    );

    if !project.sources.is_empty() {
        let bib = crate::compile::compile(
            project,
            "bib",
            crate::compile::CompileOptions {
                include_titles: false,
                include_synopses: false,
                include_notes: false,
                front_matter: false,
            },
        );
        if !bib.trim().is_empty() {
            blocks.push(DocBlock::Heading {
                level: 1,
                text: "Источники".into(),
                page_break: options.chapter_starts_new_page,
            });
            for line in bib.lines() {
                let trimmed = line.trim();
                if !trimmed.is_empty() {
                    blocks.push(DocBlock::Paragraph(trimmed.to_string()));
                }
            }
        }
    }

    blocks
}

pub fn export_to_rtf(project: &Project, options: &ExportOptions) -> String {
    let blocks = collect_doc_blocks(project, options);
    let font_size = (options.font_size as f32 * 2.0).round() as i32;
    let line_height = (options.line_spacing * 240.0).round() as i32;
    let margin = (options.margin_mm as f32 * 56.6929).round() as i32;
    let first_indent = if options.indent_first_line {
        (options.indent_size_mm * 56.6929).round() as i32
    } else {
        0
    };
    let mut out = String::new();
    out.push_str(&format!(
        "{{\\rtf1\\ansi\\ansicpg1251\\deff0\\viewkind4\\uc1{{\\fonttbl{{\\f0 {};}}}}{{\\info{{\\title {}}}{{\\author {}}}}}\\f0\\fs{}\\paperw{}\\paperh{}\\margl{}\\margr{}\\margt{}\\margb{}\n",
        rtf_escape(&options.font_family),
        rtf_escape(clean_title(&project.title)),
        rtf_escape(&project.author),
        font_size,
        (pdf_page_dimensions(&options.page_size).0 * 56.6929).round() as i32,
        (pdf_page_dimensions(&options.page_size).1 * 56.6929).round() as i32,
        margin,
        margin,
        margin,
        margin
    ));
    if !options.header.trim().is_empty() {
        out.push_str(&format!(
            "{{\\header\\qc\\fs18 {}}}",
            rtf_escape(options.header.trim())
        ));
    }
    if !options.footer.trim().is_empty() {
        out.push_str(&format!(
            "{{\\footer\\qc\\fs18 {}}}",
            rtf_escape(options.footer.trim())
        ));
    }

    for block in blocks {
        match block {
            DocBlock::PageBreak => out.push_str("\\page\n"),
            DocBlock::Title(t) => out.push_str(&format!(
                "\\pard\\qc\\b\\fs48\\sa240 {}\\b0\\par\n",
                rtf_escape(&t)
            )),
            DocBlock::Subtitle(t) => out.push_str(&format!(
                "\\pard\\qc\\i\\fs28\\sa180 {}\\i0\\par\n",
                rtf_escape(&t)
            )),
            DocBlock::Author(t) => out.push_str(&format!(
                "\\pard\\qc\\fs24\\sa240 {}\\par\n",
                rtf_escape(&t)
            )),
            DocBlock::Heading {
                level,
                text,
                page_break,
            } => {
                if page_break {
                    out.push_str("\\page\n");
                }
                let sz = if level <= 1 { 36 } else { 28 };
                out.push_str(&format!(
                    "\\pard\\ql\\b\\fs{sz}\\sb240\\sa160 {}\\b0\\par\n",
                    rtf_escape(&text)
                ));
            }
            DocBlock::Synopsis(t) => out.push_str(&format!(
                "\\pard\\ql\\i\\fs{}\\li360\\sa160\\sl{} {}\\i0\\par\n",
                (font_size - 2).max(16),
                line_height,
                rtf_escape(&t)
            )),
            DocBlock::Paragraph(t) => out.push_str(&format!(
                "\\pard\\ql\\fs{}\\fi{}\\sa120\\sl{} {}\\par\n",
                font_size,
                first_indent,
                line_height,
                rtf_escape(&t)
            )),
            DocBlock::SceneSeparator(t) => out.push_str(&format!(
                "\\pard\\qc\\fs{}\\sb200\\sa200 {}\\par\n",
                font_size,
                rtf_escape(&t)
            )),
            DocBlock::Note(t) | DocBlock::Comment(t) => out.push_str(&format!(
                "\\pard\\ql\\i\\fs{}\\li360\\sb80\\sa140 {}\\i0\\par\n",
                (font_size - 4).max(16),
                rtf_escape(&t)
            )),
        }
    }
    out.push_str("}\n");
    out
}

fn generate_odt_content(project: &Project, options: &ExportOptions) -> String {
    let blocks = collect_doc_blocks(project, options);
    let mut body = String::new();
    for block in blocks {
        match block {
            DocBlock::PageBreak => {}
            DocBlock::Title(t) => body.push_str(&format!(
                "<text:h text:outline-level=\"1\" text:style-name=\"Heading1\">{}</text:h>\n",
                escape_html(&t)
            )),
            DocBlock::Subtitle(t) | DocBlock::Author(t) | DocBlock::SceneSeparator(t) => body
                .push_str(&format!(
                    "<text:p text:style-name=\"Center\">{}</text:p>\n",
                    escape_html(&t)
                )),
            DocBlock::Heading { level, text, .. } => {
                let (lvl, style) = if level <= 1 {
                    (1, "Heading1")
                } else {
                    (2, "Heading2")
                };
                body.push_str(&format!(
                    "<text:h text:outline-level=\"{lvl}\" text:style-name=\"{style}\">{}</text:h>\n",
                    escape_html(&text)
                ));
            }
            DocBlock::Synopsis(t) | DocBlock::Note(t) | DocBlock::Comment(t) => body.push_str(
                &format!(
                    "<text:p text:style-name=\"Notes\">{}</text:p>\n",
                    escape_html(&t).replace('\n', "<text:line-break/>")
                ),
            ),
            DocBlock::Paragraph(t) => body.push_str(&format!(
                "<text:p text:style-name=\"Standard\">{}</text:p>\n",
                escape_html(&t).replace('\n', "<text:line-break/>")
            )),
        }
    }
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<office:document-content xmlns:office=\"urn:oasis:names:tc:opendocument:xmlns:office:1.0\" xmlns:text=\"urn:oasis:names:tc:opendocument:xmlns:text:1.0\" office:version=\"1.2\"><office:body><office:text>\n{}</office:text></office:body></office:document-content>\n",
        body
    )
}

fn generate_odt_meta(project: &Project) -> String {
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<office:document-meta xmlns:office=\"urn:oasis:names:tc:opendocument:xmlns:office:1.0\" xmlns:dc=\"http://purl.org/dc/elements/1.1/\" office:version=\"1.2\"><office:meta><dc:title>{}</dc:title><dc:creator>{}</dc:creator></office:meta></office:document-meta>\n",
        escape_html(clean_title(&project.title)),
        escape_html(&project.author)
    )
}

fn rtf_escape(text: &str) -> String {
    let mut out = String::new();
    for ch in text.chars() {
        match ch {
            '\r' => {}
            '\\' => out.push_str("\\\\"),
            '{' => out.push_str("\\{"),
            '}' => out.push_str("\\}"),
            '\n' => out.push_str("\\line "),
            '\t' => out.push_str("\\tab "),
            ch if ch.is_ascii() => out.push(ch),
            ch => {
                let code = ch as u32;
                if code <= 0xFFFF {
                    let signed = (code as u16) as i16;
                    out.push_str(&format!("\\u{}?", signed));
                } else {
                    let value = code - 0x10000;
                    let high = (0xD800 + (value >> 10)) as u16 as i16;
                    let low = (0xDC00 + (value & 0x3FF)) as u16 as i16;
                    out.push_str(&format!("\\u{}?\\u{}?", high, low));
                }
            }
        }
    }
    out
}

pub fn export_to_latex(project: &Project, options: &ExportOptions) -> String {
    let blocks = collect_doc_blocks(project, options);
    let (width_mm, height_mm) = pdf_page_dimensions(&options.page_size);
    let margin = options.margin_mm;
    let font_size = options.font_size;
    let line_height = (font_size as f32 * options.line_spacing).round() as u32;
    let mut out = String::new();
    out.push_str("% !TEX program = xelatex\n");
    out.push_str("\\documentclass[12pt]{article}\n");
    out.push_str("\\usepackage{fontspec}\n");
    out.push_str("\\usepackage{geometry}\n");
    out.push_str("\\usepackage{fancyhdr}\n");
    out.push_str("\\usepackage{setspace}\n");
    out.push_str("\\usepackage{microtype}\n");
    out.push_str(&format!(
        "\\geometry{{paperwidth={}mm,paperheight={}mm,margin={}mm}}\n",
        width_mm, height_mm, margin
    ));
    out.push_str(&format!(
        "\\IfFontExistsTF{{{f}}}{{\\setmainfont{{{f}}}}}{{\\setmainfont{{DejaVu Serif}}}}\n",
        f = latex_escape(&options.font_family)
    ));
    out.push_str(&format!("\\setstretch{{{}}}\n", options.line_spacing));
    if options.indent_first_line {
        out.push_str(&format!(
            "\\setlength{{\\parindent}}{{{:.1}mm}}\n",
            options.indent_size_mm
        ));
    } else {
        out.push_str("\\setlength{\\parindent}{0pt}\n");
    }
    out.push_str("\\setlength{\\parskip}{4pt}\n");
    if !options.header.trim().is_empty()
        || !options.footer.trim().is_empty()
        || options.page_numbers
    {
        out.push_str("\\pagestyle{fancy}\n\\fancyhf{}\n");
        if !options.header.trim().is_empty() {
            out.push_str(&format!(
                "\\fancyhead[C]{{{}}}\n",
                latex_escape(options.header.trim())
            ));
        }
        if !options.footer.trim().is_empty() {
            out.push_str(&format!(
                "\\fancyfoot[C]{{{}}}\n",
                latex_escape(options.footer.trim())
            ));
        }
        if options.page_numbers {
            out.push_str("\\fancyfoot[R]{\\thepage}\n");
        }
    } else {
        out.push_str("\\pagestyle{plain}\n");
    }
    out.push_str(&format!(
        "\\begin{{document}}\n\\fontsize{{{}}}{{{}}}\\selectfont\n",
        font_size, line_height
    ));

    for block in blocks {
        match block {
            DocBlock::PageBreak => out.push_str("\\newpage\n"),
            DocBlock::Title(t) => out.push_str(&format!(
                "\\begin{{center}}{{\\Huge\\bfseries {}}}\\end{{center}}\n\\par\n",
                latex_escape(&t)
            )),
            DocBlock::Subtitle(t) => out.push_str(&format!(
                "\\begin{{center}}{{\\large\\textit{{{}}}}}\\end{{center}}\n\\par\n",
                latex_escape(&t)
            )),
            DocBlock::Author(t) => out.push_str(&format!(
                "\\begin{{center}}{{\\large {}}}\\end{{center}}\n\\par\n",
                latex_escape(&t)
            )),
            DocBlock::Heading {
                level,
                text,
                page_break,
            } => {
                if page_break {
                    out.push_str("\\newpage\n");
                }
                let cmd = if level <= 1 { "section*" } else { "subsection*" };
                out.push_str(&format!("\\{cmd}{{{}}}\n\n", latex_escape(&text)));
            }
            DocBlock::Synopsis(t) | DocBlock::Note(t) | DocBlock::Comment(t) => out.push_str(
                &format!("\\begin{{quote}}\\textit{{{}}}\\end{{quote}}\n\n", latex_escape(&t)),
            ),
            DocBlock::SceneSeparator(t) => out.push_str(&format!(
                "\\begin{{center}}{}\\end{{center}}\n\n",
                latex_escape(&t)
            )),
            DocBlock::Paragraph(t) => {
                out.push_str(&latex_escape(&t));
                out.push_str("\n\n");
            }
        }
    }
    out.push_str("\\end{document}\n");
    out
}

fn latex_escape(text: &str) -> String {
    let mut out = String::new();
    for ch in text.chars() {
        match ch {
            '\\' => out.push_str("\\textbackslash{}"),
            '{' => out.push_str("\\{"),
            '}' => out.push_str("\\}"),
            '$' => out.push_str("\\$"),
            '&' => out.push_str("\\&"),
            '#' => out.push_str("\\#"),
            '^' => out.push_str("\\textasciicircum{}"),
            '_' => out.push_str("\\_"),
            '~' => out.push_str("\\textasciitilde{}"),
            '%' => out.push_str("\\%"),
            '\n' => out.push_str("\\\\"),
            '\t' => out.push_str("\\hspace*{1em}"),
            ch => out.push(ch),
        }
    }
    out
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum PdfAlign {
    Left,
    Center,
}

#[derive(Clone)]
struct PdfLine {
    text: String,
    size: f32,
    indent: f32,
    before: f32,
    after: f32,
    page_break: bool,
    align: PdfAlign,
}

pub fn export_to_pdf(project: &Project, options: &ExportOptions) -> Result<Vec<u8>, String> {
    use printpdf::{BuiltinFont, Mm, PdfDocument};
    use std::fs::File;

    let (width_mm, height_mm) = pdf_page_dimensions(&options.page_size);
    let margin = options.margin_mm as f32;
    let header_space = if options.header.trim().is_empty() {
        0.0
    } else {
        8.0
    };
    let footer_space = if options.footer.trim().is_empty() && !options.page_numbers {
        0.0
    } else {
        8.0
    };
    let content_width = (width_mm - margin * 2.0).max(20.0);
    let top = height_mm - margin - header_space;
    let bottom = margin + footer_space;

    let lines = pdf_build_lines(project, options, content_width);
    let pages = pdf_paginate(lines, top, bottom, options.line_spacing);

    let (doc, page0, layer0) =
        PdfDocument::new(&project.title, Mm(width_mm), Mm(height_mm), "Layer 1");
    let font_path = pdf_font_path(&options.font_family);
    let font = match File::open(&font_path) {
        Ok(file) => doc
            .add_external_font(file)
            .map_err(|e| format!("Не удалось загрузить шрифт: {e}"))?,
        Err(_) => doc
            .add_builtin_font(BuiltinFont::Helvetica)
            .map_err(|e| e.to_string())?,
    };

    for (index, page_lines) in pages.iter().enumerate() {
        let (page, layer) = if index == 0 {
            (page0, layer0)
        } else {
            doc.add_page(Mm(width_mm), Mm(height_mm), "Layer 1")
        };
        let current_layer = doc.get_page(page).get_layer(layer);

        if !options.header.trim().is_empty() {
            current_layer.use_text(
                options.header.trim(),
                9.0,
                Mm(margin),
                Mm(height_mm - margin * 0.45),
                &font,
            );
        }

        let mut y = top;
        for line in page_lines {
            y -= line.before;
            if !line.text.is_empty() {
                let text_width = pdf_text_width(&line.text, line.size);
                let x = match line.align {
                    PdfAlign::Left => margin + line.indent,
                    PdfAlign::Center => margin + (content_width - text_width).max(0.0) * 0.5,
                };
                current_layer.use_text(&line.text, line.size, Mm(x), Mm(y), &font);
            }
            y -= line.size * options.line_spacing * 25.4 / 72.0 + line.after;
        }

        if !options.footer.trim().is_empty() {
            current_layer.use_text(
                options.footer.trim(),
                9.0,
                Mm(margin),
                Mm(margin * 0.45),
                &font,
            );
        }
        if options.page_numbers {
            let number = (index + 1).to_string();
            let number_width = pdf_text_width(&number, 9.0);
            current_layer.use_text(
                &number,
                9.0,
                Mm(margin + (content_width - number_width).max(0.0)),
                Mm(margin * 0.45),
                &font,
            );
        }
    }

    let mut writer = std::io::BufWriter::new(Vec::new());
    doc.save(&mut writer).map_err(|e| e.to_string())?;
    writer.into_inner().map_err(|e| e.to_string())
}

fn pdf_page_dimensions(size: &PageSize) -> (f32, f32) {
    match size {
        PageSize::A4 => (210.0, 297.0),
        PageSize::A5 => (148.0, 210.0),
        PageSize::Letter => (215.9, 279.4),
        PageSize::Legal => (215.9, 355.6),
        PageSize::B5 => (176.0, 250.0),
        PageSize::Book6x9 => (152.4, 228.6),
        PageSize::Custom {
            width_mm,
            height_mm,
        } => (*width_mm as f32, *height_mm as f32),
    }
}

fn pdf_font_path(family: &str) -> std::path::PathBuf {
    let family = family.to_lowercase();
    let win_file = if family.contains("times") {
        "times.ttf"
    } else if family.contains("georgia") {
        "georgia.ttf"
    } else if family.contains("verdana") {
        "verdana.ttf"
    } else if family.contains("courier") {
        "cour.ttf"
    } else if family.contains("calibri") {
        "calibri.ttf"
    } else if family.contains("cambria") {
        "georgia.ttf"
    } else if family.contains("segoe") {
        "segoeui.ttf"
    } else if family.contains("tahoma") {
        "tahoma.ttf"
    } else if family.contains("trebuchet") {
        "trebuc.ttf"
    } else {
        "arial.ttf"
    };
    let candidates = [
        std::path::PathBuf::from("C:/Windows/Fonts").join(win_file),
        std::path::PathBuf::from("C:/Windows/Fonts/arial.ttf"),
        std::path::PathBuf::from("C:/Windows/Fonts/malgun.ttf"),
        std::path::PathBuf::from("/system/fonts/NotoSerif-Regular.ttf"),
        std::path::PathBuf::from("/system/fonts/NotoSans-Regular.ttf"),
        std::path::PathBuf::from("/system/fonts/Roboto-Regular.ttf"),
        std::path::PathBuf::from("/system/fonts/DroidSans.ttf"),
        std::path::PathBuf::from("/system/fonts/DroidSansFallback.ttf"),
        std::path::PathBuf::from("/System/Library/Fonts/Supplemental/Times New Roman.ttf"),
        std::path::PathBuf::from("/System/Library/Fonts/Supplemental/Arial.ttf"),
        std::path::PathBuf::from("/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"),
        std::path::PathBuf::from("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
        std::path::PathBuf::from("/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf"),
    ];
    for path in candidates {
        if path.exists() {
            return path;
        }
    }
    std::path::PathBuf::from("/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf")
}

fn pdf_text_width(text: &str, size: f32) -> f32 {
    let units: f32 = text
        .chars()
        .map(|ch| {
            let cp = ch as u32;
            if ch.is_whitespace() {
                0.28
            } else if (0x3000..=0x9FFF).contains(&cp)
                || (0xAC00..=0xD7AF).contains(&cp)
                || (0xF900..=0xFAFF).contains(&cp)
                || (0xFF00..=0xFFEF).contains(&cp)
            {
                // Full-width CJK / Hangul ideographs
                1.0
            } else if ch.is_uppercase() || ch.is_numeric() {
                0.58
            } else {
                0.50
            }
        })
        .sum();
    units * size * 25.4 / 72.0
}

fn pdf_wrap_text(text: &str, max_width: f32, size: f32) -> Vec<String> {
    let mut out = Vec::new();
    for raw in text.split('\n') {
        if raw.trim().is_empty() {
            out.push(String::new());
            continue;
        }
        let mut current = String::new();
        for word in raw.split_whitespace() {
            let candidate = if current.is_empty() {
                word.to_string()
            } else {
                format!("{} {}", current, word)
            };
            if current.is_empty() || pdf_text_width(&candidate, size) <= max_width {
                current = candidate;
            } else {
                out.push(current);
                current = word.to_string();
            }
            while pdf_text_width(&current, size) > max_width && current.chars().count() > 1 {
                let mut split = 0usize;
                let mut prev_idx = 0usize;
                for (index, _) in current.char_indices() {
                    if index > 0 && pdf_text_width(&current[..index], size) > max_width {
                        split = if prev_idx > 0 { prev_idx } else { index };
                        break;
                    }
                    prev_idx = index;
                }
                if split == 0 {
                    split = prev_idx;
                }
                if split == 0 || split >= current.len() {
                    break;
                }
                out.push(current[..split].to_string());
                current = current[split..].to_string();
            }
        }
        if !current.is_empty() {
            out.push(current);
        }
    }
    if out.is_empty() {
        out.push(String::new());
    }
    out
}

#[allow(clippy::too_many_arguments)]
fn pdf_push_text(
    lines: &mut Vec<PdfLine>,
    text: &str,
    size: f32,
    indent: f32,
    align: PdfAlign,
    before: f32,
    after: f32,
    page_break: bool,
    width: f32,
) {
    let wrapped = pdf_wrap_text(text, (width - indent).max(10.0), size);
    let last = wrapped.len().saturating_sub(1);
    for (index, line) in wrapped.into_iter().enumerate() {
        lines.push(PdfLine {
            text: line,
            size,
            indent,
            before: if index == 0 { before } else { 0.0 },
            after: if index == last { after } else { 0.0 },
            page_break: page_break && index == 0,
            align,
        });
    }
}

fn pdf_push_page_break(lines: &mut Vec<PdfLine>) {
    lines.push(PdfLine {
        text: String::new(),
        size: 1.0,
        indent: 0.0,
        before: 0.0,
        after: 0.0,
        page_break: true,
        align: PdfAlign::Left,
    });
}

fn pdf_build_lines(project: &Project, options: &ExportOptions, width: f32) -> Vec<PdfLine> {
    let mut lines = Vec::new();

    if options.include_metadata {
        pdf_push_text(
            &mut lines,
            project.title.trim(),
            24.0,
            0.0,
            PdfAlign::Center,
            0.0,
            6.0,
            false,
            width,
        );
        if !project.subtitle.trim().is_empty() {
            pdf_push_text(
                &mut lines,
                project.subtitle.trim(),
                14.0,
                0.0,
                PdfAlign::Center,
                0.0,
                4.0,
                false,
                width,
            );
        }
        if !project.author.trim().is_empty() {
            pdf_push_text(
                &mut lines,
                project.author.trim(),
                12.0,
                0.0,
                PdfAlign::Center,
                0.0,
                4.0,
                false,
                width,
            );
        }
        if !project.epigraph.trim().is_empty() {
            pdf_push_text(
                &mut lines,
                project.epigraph.trim(),
                11.0,
                0.0,
                PdfAlign::Center,
                4.0,
                4.0,
                false,
                width,
            );
        }
        pdf_push_page_break(&mut lines);
    }

    if options.toc {
        pdf_push_text(
            &mut lines,
            "Содержание",
            18.0,
            0.0,
            PdfAlign::Left,
            0.0,
            6.0,
            false,
            width,
        );
        let mut entries = Vec::new();
        pdf_collect_toc(&project.binder, 1, &mut entries);
        for (title, depth) in entries {
            pdf_push_text(
                &mut lines,
                &title,
                11.0,
                (depth.saturating_sub(1) as f32) * 5.0,
                PdfAlign::Left,
                0.0,
                2.0,
                false,
                width,
            );
        }
        pdf_push_page_break(&mut lines);
    }

    let mut last_doc = false;
    pdf_write_nodes(
        &project.binder,
        1,
        project,
        options,
        width,
        &mut last_doc,
        &mut lines,
    );
    lines
}

fn pdf_collect_toc(nodes: &[Node], depth: usize, out: &mut Vec<(String, usize)>) {
    for node in nodes {
        let title = clean_title(&node.title);
        if !node.include || title.is_empty() || is_non_manuscript_node(node) {
            continue;
        }
        out.push((title.to_string(), depth));
        pdf_collect_toc(&node.children, depth + 1, out);
    }
}

fn pdf_write_nodes(
    nodes: &[Node],
    depth: usize,
    project: &Project,
    options: &ExportOptions,
    width: f32,
    last_doc: &mut bool,
    lines: &mut Vec<PdfLine>,
) {
    let body_size = options.font_size as f32;
    for node in nodes {
        if !node.include {
            continue;
        }
        let title = clean_title(&node.title);
        if node.kind == NodeKind::Folder {
            if options.include_titles && !title.is_empty() {
                let size = if depth == 1 { 18.0 } else { 14.0 };
                pdf_push_text(
                    lines,
                    title,
                    size,
                    0.0,
                    PdfAlign::Left,
                    4.0,
                    4.0,
                    depth == 1 && options.chapter_starts_new_page,
                    width,
                );
            }
            if options.include_synopses && !node.synopsis.trim().is_empty() {
                pdf_push_text(
                    lines,
                    node.synopsis.trim(),
                    body_size - 1.0,
                    5.0,
                    PdfAlign::Left,
                    0.0,
                    4.0,
                    false,
                    width,
                );
            }
            *last_doc = false;
            pdf_write_nodes(
                &node.children,
                depth + 1,
                project,
                options,
                width,
                last_doc,
                lines,
            );
            continue;
        }
        if is_non_manuscript_node(node) {
            continue;
        }

        if *last_doc {
            let separator = if project.scene_break.trim().is_empty() {
                options.scene_separator.trim()
            } else {
                project.scene_break.trim()
            };
            pdf_push_text(
                lines,
                separator,
                body_size,
                0.0,
                PdfAlign::Center,
                4.0,
                4.0,
                false,
                width,
            );
        }
        if options.include_titles && !title.is_empty() {
            let size = if depth == 1 {
                18.0
            } else if depth == 2 {
                15.0
            } else {
                12.0
            };
            pdf_push_text(
                lines,
                title,
                size,
                0.0,
                PdfAlign::Left,
                4.0,
                4.0,
                depth == 1 && options.chapter_starts_new_page,
                width,
            );
        }
        if options.include_synopses && !node.synopsis.trim().is_empty() {
            pdf_push_text(
                lines,
                node.synopsis.trim(),
                body_size - 1.0,
                5.0,
                PdfAlign::Left,
                0.0,
                4.0,
                false,
                width,
            );
        }
        if !node.content.trim().is_empty() {
            let body = prepare_body(project, &node.content);
            let first_indent = if options.indent_first_line {
                options.indent_size_mm.clamp(0.0, 25.0)
            } else {
                0.0
            };
            for paragraph in body.split("\n\n") {
                let trimmed = paragraph.trim();
                if !trimmed.is_empty() {
                    let wrapped = pdf_wrap_text(trimmed, (width - first_indent).max(10.0), body_size);
                    let last = wrapped.len().saturating_sub(1);
                    for (index, line) in wrapped.into_iter().enumerate() {
                        lines.push(PdfLine {
                            text: line,
                            size: body_size,
                            indent: if index == 0 { first_indent } else { 0.0 },
                            before: 0.0,
                            after: if index == last { 4.0 } else { 0.0 },
                            page_break: false,
                            align: PdfAlign::Left,
                        });
                    }
                }
            }
        }
        if options.include_notes && !node.notes.trim().is_empty() {
            pdf_push_text(
                lines,
                &format!("Заметка: {}", node.notes.trim()),
                body_size - 2.0,
                5.0,
                PdfAlign::Left,
                2.0,
                4.0,
                false,
                width,
            );
        }
        if options.include_comments && !node.comments.is_empty() {
            for c in &node.comments {
                let txt = c.body.trim();
                if !txt.is_empty() {
                    pdf_push_text(
                        lines,
                        &format!("Комментарий: {txt}"),
                        body_size - 2.0,
                        5.0,
                        PdfAlign::Left,
                        1.0,
                        3.0,
                        false,
                        width,
                    );
                }
            }
        }
        *last_doc = true;
    }
}

fn pdf_paginate(
    lines: Vec<PdfLine>,
    top: f32,
    bottom: f32,
    line_spacing: f32,
) -> Vec<Vec<PdfLine>> {
    let mut pages: Vec<Vec<PdfLine>> = vec![Vec::new()];
    let mut y = top;
    for line in lines {
        let height = line.size * line_spacing * 25.4 / 72.0 + line.before + line.after;
        if line.page_break && !pages.last().map(|p| p.is_empty()).unwrap_or(true) {
            pages.push(Vec::new());
            y = top;
        }
        if y - height < bottom && !pages.last().map(|p| p.is_empty()).unwrap_or(true) {
            pages.push(Vec::new());
            y = top;
        }
        pages.last_mut().unwrap().push(line);
        y -= height;
    }
    if pages.len() > 1 && pages.last().map(|p| p.is_empty()).unwrap_or(false) {
        pages.pop();
    }
    while pages.len() > 1
        && pages
            .last()
            .map(|p| p.iter().all(|line| line.text.is_empty()))
            .unwrap_or(false)
    {
        pages.pop();
    }
    if pages.is_empty() {
        pages.push(Vec::new());
    }
    pages
}

fn generate_epub_opf(project: &Project) -> String {
    let identifier = sanitize_id(&project.id);
    let title = escape_html(&project.title);
    let mut opf = String::new();
    opf.push_str("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n");
    opf.push_str("<package xmlns=\"http://www.idpf.org/2007/opf\" version=\"2.0\" unique-identifier=\"book-id\">\n");
    opf.push_str("<metadata xmlns:dc=\"http://purl.org/dc/elements/1.1/\">\n");
    opf.push_str(&format!("<dc:title>{}</dc:title>\n", title));
    opf.push_str("<dc:language>ru</dc:language>\n");
    opf.push_str(&format!(
        "<dc:identifier id=\"book-id\">{}</dc:identifier>\n",
        identifier
    ));
    if !project.author.is_empty() {
        opf.push_str(&format!(
            "<dc:creator>{}</dc:creator>\n",
            escape_html(&project.author)
        ));
    }
    opf.push_str("</metadata>\n");
    opf.push_str("<manifest>\n");
    opf.push_str(
        "<item id=\"content\" href=\"content.xhtml\" media-type=\"application/xhtml+xml\"/>\n",
    );
    opf.push_str("<item id=\"toc\" href=\"toc.ncx\" media-type=\"application/x-dtbncx+xml\"/>\n");
    opf.push_str("</manifest>\n");
    opf.push_str("<spine toc=\"toc\">\n<itemref idref=\"content\"/>\n</spine>\n");
    opf.push_str("</package>\n");
    opf
}

fn generate_epub_toc(project: &Project) -> String {
    let title = escape_html(clean_title(&project.title));
    let identifier = sanitize_id(&project.id);
    let mut nav_points = String::new();
    let mut order = 1usize;
    nav_points.push_str(&format!(
        "    <navPoint id=\"np-cover\" playOrder=\"{order}\">\n      <navLabel><text>{title}</text></navLabel>\n      <content src=\"content.xhtml\"/>\n    </navPoint>\n"
    ));
    fn collect_nav(nodes: &[Node], order: &mut usize, out: &mut String) {
        for n in nodes {
            if !n.include {
                continue;
            }
            let t = clean_title(&n.title);
            if !t.is_empty() {
                *order += 1;
                let id = sanitize_id(&n.id);
                out.push_str(&format!(
                    "    <navPoint id=\"np-{order}\" playOrder=\"{order}\">\n      <navLabel><text>{}</text></navLabel>\n      <content src=\"content.xhtml#{id}\"/>\n    </navPoint>\n",
                    escape_html(t)
                ));
            }
            if !n.children.is_empty() {
                collect_nav(&n.children, order, out);
            }
        }
    }
    collect_nav(&project.binder, &mut order, &mut nav_points);
    format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="{identifier}"/>
    <meta name="dtb:depth" content="2"/>
  </head>
  <docTitle><text>{title}</text></docTitle>
  <navMap>
{nav_points}  </navMap>
</ncx>
"#
    )
}

fn generate_epub_xhtml(project: &Project, options: &ExportOptions) -> String {
    let mut xhtml = String::new();
    xhtml.push_str("<?xml version=\"1.0\" encoding=\"utf-8\"?>\n");
    xhtml.push_str("<!DOCTYPE html>\n");
    xhtml.push_str("<html xmlns=\"http://www.w3.org/1999/xhtml\" lang=\"ru\">\n<head>\n");
    xhtml.push_str("<meta charset=\"utf-8\"/>\n");
    xhtml.push_str(&format!(
        "<title>{}</title>\n",
        escape_html(clean_title(&project.title))
    ));
    xhtml.push_str("<style>\n");
    xhtml.push_str(&generate_css(options));
    xhtml.push_str("</style>\n");
    xhtml.push_str("</head>\n<body>\n");

    if options.include_metadata {
        xhtml.push_str("<div class=\"front-matter\">\n");
        xhtml.push_str(&format!(
            "<h1 class=\"title\">{}</h1>\n",
            escape_html(&project.title)
        ));
        if !project.subtitle.is_empty() {
            xhtml.push_str(&format!(
                "<p class=\"subtitle\">{}</p>\n",
                escape_html(&project.subtitle)
            ));
        }
        if !project.author.is_empty() {
            xhtml.push_str(&format!(
                "<p class=\"author\">{}</p>\n",
                escape_html(&project.author)
            ));
        }
        xhtml.push_str("</div>\n");
    }

    if options.toc {
        xhtml.push_str("<nav class=\"toc\">\n<h2>Содержание</h2>\n<ul>\n");
        xhtml.push_str(&generate_toc(&project.binder, 1));
        xhtml.push_str("</ul>\n</nav>\n");
    }

    xhtml.push_str("<main>\n");
    write_html_nodes(&project.binder, 1, project, options, &mut xhtml);
    xhtml.push_str("</main>\n</body>\n</html>\n");
    xhtml
}

fn generate_docx_document(project: &Project, options: &ExportOptions) -> String {
    let mut doc = String::new();
    doc.push_str("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n");
    doc.push_str("<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body>\n");

    if options.include_metadata {
        doc.push_str(&docx_para(&project.title, Some("Title")));
        if !project.subtitle.is_empty() {
            doc.push_str(&docx_para(&project.subtitle, None));
        }
        if !project.author.is_empty() {
            doc.push_str(&docx_para(&project.author, None));
        }
    }

    if options.toc {
        doc.push_str(&docx_para("Содержание", Some("Heading1")));
        let mut entries = Vec::new();
        pdf_collect_toc(&project.binder, 1, &mut entries);
        for (title, depth) in entries {
            let prefix = "  ".repeat(depth.saturating_sub(1));
            doc.push_str(&docx_para(&format!("{prefix}{title}"), None));
        }
    }

    write_docx_nodes(&project.binder, 1, project, options, &mut doc);
    if !project.sources.is_empty() {
        let bib = crate::compile::compile(
            project,
            "bib",
            crate::compile::CompileOptions {
                include_titles: false,
                include_synopses: false,
                include_notes: false,
                front_matter: false,
            },
        );
        if !bib.trim().is_empty() {
            if options.chapter_starts_new_page {
                doc.push_str("<w:p><w:r><w:br w:type=\"page\"/></w:r></w:p>\n");
            }
            doc.push_str(&docx_para("Источники", Some("Heading1")));
            for line in bib.lines() {
                let t = line.trim();
                if !t.is_empty() {
                    doc.push_str(&docx_para(t, None));
                }
            }
        }
    }
    doc.push_str(&docx_sect_pr(options));
    doc.push_str("</w:body></w:document>\n");
    doc
}

fn docx_para(text: &str, style: Option<&str>) -> String {
    let ppr = style
        .map(|s| format!("<w:pPr><w:pStyle w:val=\"{}\"/></w:pPr>", s))
        .unwrap_or_default();
    let norm = text.replace("\r\n", "\n").replace('\r', "");
    let mut runs = String::new();
    for (idx, line) in norm.split('\n').enumerate() {
        if idx > 0 {
            runs.push_str("<w:r><w:br/></w:r>");
        }
        runs.push_str(&format!(
            "<w:r><w:t xml:space=\"preserve\">{}</w:t></w:r>",
            escape_html(line)
        ));
    }
    format!("<w:p>{ppr}{runs}</w:p>\n")
}

fn write_docx_nodes(
    nodes: &[Node],
    depth: usize,
    project: &Project,
    options: &ExportOptions,
    out: &mut String,
) {
    let mut last_was_doc = false;
    for node in nodes {
        if !node.include {
            continue;
        }
        let title = clean_title(&node.title);

        if node.kind == NodeKind::Folder {
            if options.include_titles && !title.is_empty() {
                let heading = if depth == 1 { "Heading1" } else { "Heading2" };
                out.push_str(&docx_para(title, Some(heading)));
            }
            if options.include_synopses && !node.synopsis.trim().is_empty() {
                out.push_str(&docx_para(node.synopsis.trim(), None));
            }
            write_docx_nodes(&node.children, depth + 1, project, options, out);
            last_was_doc = false;
            continue;
        }
        if is_non_manuscript_node(node) {
            continue;
        }

        if last_was_doc && !options.scene_separator.is_empty() {
            out.push_str(&docx_para(&options.scene_separator, None));
        }

        if options.include_titles && !title.is_empty() {
            out.push_str(&docx_para(title, Some("Heading2")));
        }

        if options.include_synopses && !node.synopsis.trim().is_empty() {
            out.push_str(&docx_para(node.synopsis.trim(), None));
        }

        if !node.content.is_empty() {
            let body = prepare_body(project, &node.content);
            for para in body.split("\n\n") {
                let trimmed = para.trim();
                if !trimmed.is_empty() {
                    out.push_str(&docx_para(trimmed, None));
                }
            }
        }

        if options.include_notes && !node.notes.trim().is_empty() {
            out.push_str(&docx_para(&format!("Заметка: {}", node.notes.trim()), None));
        }

        if options.include_comments && !node.comments.is_empty() {
            for c in &node.comments {
                let txt = c.body.trim();
                if !txt.is_empty() {
                    out.push_str(&docx_para(&format!("Комментарий: {txt}"), None));
                }
            }
        }

        if !node.children.is_empty() {
            write_docx_nodes(&node.children, depth + 1, project, options, out);
        }

        last_was_doc = true;
    }
}

fn docx_sect_pr(options: &ExportOptions) -> String {
    let (width, height) = match options.page_size {
        PageSize::A4 => (11906, 16838),
        PageSize::A5 => (8391, 11906),
        PageSize::Letter => (12240, 15840),
        PageSize::Legal => (12240, 20160),
        PageSize::B5 => (9979, 14173),
        PageSize::Book6x9 => (8640, 12960),
        PageSize::Custom {
            width_mm,
            height_mm,
        } => (
            (width_mm as f32 * 56.6929).round() as i32,
            (height_mm as f32 * 56.6929).round() as i32,
        ),
    };
    let margin = (options.margin_mm as f32 * 56.6929).round() as i32;
    format!(
        "<w:sectPr><w:pgSz w:w=\"{}\" w:h=\"{}\"/><w:pgMar w:top=\"{}\" w:right=\"{}\" w:bottom=\"{}\" w:left=\"{}\"/></w:sectPr>\n",
        width, height, margin, margin, margin, margin
    )
}

const ODT_MANIFEST: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
</manifest:manifest>
"#;

fn generate_odt_styles(options: &ExportOptions) -> String {
    let font = escape_html(if options.font_family.trim().is_empty() {
        "Times New Roman"
    } else {
        options.font_family.trim()
    });
    let line_pct = (options.line_spacing.clamp(1.0, 3.0) * 100.0).round() as u32;
    let indent_attr = if options.indent_first_line {
        format!(" fo:text-indent=\"{:.1}mm\"", options.indent_size_mm)
    } else {
        String::new()
    };
    format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
  <office:styles>
    <style:style style:name="Standard" style:family="paragraph" style:class="text">
      <style:paragraph-properties style:line-height="{line_pct}%"{indent_attr}/>
      <style:text-properties style:font-name="{font}" fo:font-size="{size}pt"/>
    </style:style>
    <style:style style:name="Heading1" style:family="paragraph" style:class="text">
      <style:paragraph-properties fo:margin-bottom="0.2in"/>
      <style:text-properties style:font-name="{font}" fo:font-size="18pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="Heading2" style:family="paragraph" style:class="text">
      <style:paragraph-properties fo:margin-bottom="0.15in"/>
      <style:text-properties style:font-name="{font}" fo:font-size="14pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="Center" style:family="paragraph" style:class="text">
      <style:paragraph-properties fo:text-align="center"/>
    </style:style>
    <style:style style:name="Notes" style:family="paragraph" style:class="text">
      <style:paragraph-properties fo:margin-left="0.2in"/>
      <style:text-properties style:font-name="{font}" fo:font-size="10pt" fo:font-style="italic"/>
    </style:style>
  </office:styles>
</office:document-styles>
"#,
        size = options.font_size.clamp(8, 36)
    )
}

const DOCX_CONTENT_TYPES: &str = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>
"#;

const DOCX_ROOT_RELS: &str = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>
"#;

const DOCX_DOCUMENT_RELS: &str = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>
"#;

fn generate_docx_styles(options: &ExportOptions) -> String {
    let font = escape_html(if options.font_family.trim().is_empty() {
        "Times New Roman"
    } else {
        options.font_family.trim()
    });
    let half_pt = options.font_size.clamp(8, 36) * 2;
    let line_twips = (options.line_spacing.clamp(1.0, 3.0) * 240.0).round() as i32;
    let indent = if options.indent_first_line {
        let twips = (options.indent_size_mm * 56.6929).round() as i32;
        format!("<w:ind w:firstLine=\"{twips}\"/>")
    } else {
        String::new()
    };
    format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault><w:rPr><w:rFonts w:ascii="{font}" w:hAnsi="{font}" w:cs="{font}"/><w:sz w:val="{half_pt}"/><w:szCs w:val="{half_pt}"/></w:rPr></w:rPrDefault>
    <w:pPrDefault><w:pPr><w:spacing w:line="{line_twips}" w:lineRule="auto"/>{indent}</w:pPr></w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:styleId="Title">
    <w:name w:val="Title"/>
    <w:pPr><w:ind w:firstLine="0"/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="48"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="Heading 1"/>
    <w:pPr><w:ind w:firstLine="0"/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="32"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="Heading 2"/>
    <w:pPr><w:ind w:firstLine="0"/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="28"/></w:rPr>
  </w:style>
</w:styles>
"#
    )
}

pub fn generate_html_content(project: &Project, options: &ExportOptions) -> String {
    let mut html = String::new();

    html.push_str("<!DOCTYPE html>\n<html lang=\"ru\">\n<head>\n");
    html.push_str("<meta charset=\"utf-8\">\n");
    html.push_str(&format!("<title>{}</title>\n", escape_html(&project.title)));
    html.push_str("<style>\n");
    html.push_str(&generate_css(options));
    html.push_str("</style>\n");
    html.push_str("</head>\n<body>\n");

    if options.include_metadata {
        html.push_str("<div class=\"front-matter\">\n");
        html.push_str(&format!(
            "<h1 class=\"title\">{}</h1>\n",
            escape_html(&project.title)
        ));
        if !project.subtitle.is_empty() {
            html.push_str(&format!(
                "<p class=\"subtitle\">{}</p>\n",
                escape_html(&project.subtitle)
            ));
        }
        if !project.author.is_empty() {
            html.push_str(&format!(
                "<p class=\"author\">{}</p>\n",
                escape_html(&project.author)
            ));
        }
        html.push_str("</div>\n");
    }

    if options.toc {
        html.push_str("<nav class=\"toc\">\n<h2>Содержание</h2>\n<ul>\n");
        html.push_str(&generate_toc(&project.binder, 1));
        html.push_str("</ul>\n</nav>\n");
    }

    html.push_str("<main>\n");
    write_html_nodes(&project.binder, 1, project, options, &mut html);
    html.push_str("</main>\n");

    html.push_str("</body>\n</html>");

    html
}

fn generate_css(options: &ExportOptions) -> String {
    format!(
        r#"
        body {{
            font-family: {font}, serif;
            font-size: {size}pt;
            line-height: {spacing};
            margin: {margin}mm;
            max-width: 70ch;
        }}
        .title {{
            font-size: 2em;
            text-align: center;
            margin-top: 2em;
        }}
        .subtitle, .author {{
            text-align: center;
            color: #666;
        }}
        h2, h3, h4 {{
            {page_break}
        }}
        p {{
            text-align: justify;
            {indent}
        }}
        .synopsis {{
            font-style: italic;
            color: #555;
            margin: 0.5em 0 1em;
            padding-left: 1em;
            border-left: 2px solid #ccc;
        }}
        .notes {{
            font-size: 0.85em;
            color: #666;
            margin: 0.75em 0;
            padding: 0.5em 0.75em;
            background: #f5f5f5;
        }}
        .scene-separator {{
            text-align: center;
            margin: 2em 0;
            letter-spacing: 0.5em;
        }}
        .toc {{
            page-break-after: always;
        }}
        @media print {{
            @page {{
                size: {page_size};
                margin: {margin}mm;
            }}
        }}
        "#,
        font = sanitize_css_font(&options.font_family),
        size = options.font_size,
        spacing = options.line_spacing,
        margin = options.margin_mm,
        page_break = if options.chapter_starts_new_page {
            "page-break-before: always;"
        } else {
            ""
        },
        indent = if options.indent_first_line {
            format!("text-indent: {}mm;", options.indent_size_mm)
        } else {
            String::new()
        },
        page_size = match options.page_size {
            PageSize::A4 => "A4",
            PageSize::A5 => "A5",
            PageSize::Letter => "letter",
            PageSize::Legal => "legal",
            PageSize::B5 => "B5",
            PageSize::Book6x9 => "152.4mm 228.6mm",
            PageSize::Custom { .. } => "A4",
        }
    )
}

fn generate_toc(nodes: &[Node], depth: usize) -> String {
    let mut toc = String::new();

    for node in nodes {
        let title = clean_title(&node.title);
        if !node.include || title.is_empty() || is_non_manuscript_node(node) {
            continue;
        }

        let indent = "  ".repeat(depth);
        toc.push_str(&format!(
            "{}<li><a href=\"#{}\">{}</a>",
            indent,
            sanitize_id(&node.id),
            escape_html(title)
        ));

        if !node.children.is_empty() {
            toc.push('\n');
            toc.push_str(&format!("{}<ul>\n", indent));
            toc.push_str(&generate_toc(&node.children, depth + 1));
            toc.push_str(&format!("{}</ul>\n", indent));
        }

        toc.push_str("</li>\n");
    }

    toc
}

fn write_html_nodes(
    nodes: &[Node],
    depth: usize,
    project: &Project,
    options: &ExportOptions,
    out: &mut String,
) {
    let mut last_was_doc = false;

    for node in nodes {
        if !node.include {
            continue;
        }
        let title = clean_title(&node.title);

        if node.kind == NodeKind::Folder {
            if options.include_titles && !title.is_empty() {
                let level = depth.min(6);
                out.push_str(&format!(
                    "<h{} id=\"{}\">{}</h{}>\n",
                    level,
                    sanitize_id(&node.id),
                    escape_html(title),
                    level
                ));
            }

            if options.include_synopses && !node.synopsis.trim().is_empty() {
                out.push_str(&format!(
                    "<div class=\"synopsis\">{}</div>\n",
                    escape_html(node.synopsis.trim()).replace('\n', "<br/>")
                ));
            }

            write_html_nodes(&node.children, depth + 1, project, options, out);
            last_was_doc = false;
            continue;
        }

        if is_non_manuscript_node(node) {
            continue;
        }

        // Document node
        if last_was_doc && !options.scene_separator.is_empty() {
            out.push_str(&format!(
                "<p class=\"scene-separator\">{}</p>\n",
                escape_html(&options.scene_separator)
            ));
        }

        if options.include_titles && !title.is_empty() {
            let level = depth.min(6);
            out.push_str(&format!(
                "<h{} id=\"{}\">{}</h{}>\n",
                level,
                sanitize_id(&node.id),
                escape_html(title),
                level
            ));
        }

        if options.include_synopses && !node.synopsis.trim().is_empty() {
            out.push_str(&format!(
                "<div class=\"synopsis\">{}</div>\n",
                escape_html(node.synopsis.trim()).replace('\n', "<br/>")
            ));
        }

        if !node.content.is_empty() {
            let body = prepare_body(project, &node.content);
            for para in body.split("\n\n") {
                let trimmed = para.trim();
                if !trimmed.is_empty() {
                    out.push_str(&format!(
                        "<p>{}</p>\n",
                        escape_html(trimmed).replace('\n', "<br/>")
                    ));
                }
            }
        }

        if options.include_notes && !node.notes.trim().is_empty() {
            out.push_str(&format!(
                "<aside class=\"notes\">{}</aside>\n",
                escape_html(node.notes.trim()).replace('\n', "<br/>")
            ));
        }

        if options.include_comments && !node.comments.is_empty() {
            for c in &node.comments {
                let txt = c.body.trim();
                if !txt.is_empty() {
                    out.push_str(&format!(
                        "<aside class=\"notes\"><strong>Комментарий:</strong> {}</aside>\n",
                        escape_html(txt).replace('\n', "<br/>")
                    ));
                }
            }
        }

        if !node.children.is_empty() {
            write_html_nodes(&node.children, depth + 1, project, options, out);
        }

        last_was_doc = true;
    }
}

fn escape_html(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for ch in text.chars() {
        let cp = ch as u32;
        // Strip illegal XML 1.0 control characters so DOCX/ODT/EPUB/FDX stay strictly valid XML
        if (cp < 0x20 && !matches!(ch, '\t' | '\n' | '\r')) || cp == 0x7F {
            continue;
        }
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(ch),
        }
    }
    out
}

fn sanitize_id(id: &str) -> String {
    let cleaned: String = id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    if cleaned.is_empty() {
        "n-item".to_string()
    } else if cleaned.chars().next().is_some_and(|c| c.is_ascii_alphabetic()) {
        cleaned
    } else {
        format!("n-{cleaned}")
    }
}

pub fn export_to_manuscript_archive(project: &Project) -> Result<Vec<u8>, String> {
    // Экспорт рукописи в структурированный XML-архив для совместимости.
    let mut xml = String::new();
    xml.push_str("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n");
    xml.push_str("<ScrivenerProject>\n");
    for node in flatten(project) {
        if !node.include || node.kind == NodeKind::Folder || is_non_manuscript_node(node) {
            continue;
        }
        xml.push_str(&format!(
            "  <Document id=\"{}\" title=\"{}\">{}</Document>\n",
            escape_html(&node.id),
            escape_html(&node.title),
            escape_html(&node.content)
        ));
    }
    xml.push_str("</ScrivenerProject>\n");
    Ok(xml.into_bytes())
}

fn decode_text_bytes(data: &[u8]) -> String {
    if let Some(rest) = data.strip_prefix(b"\xEF\xBB\xBF") {
        return String::from_utf8_lossy(rest).into_owned();
    }
    if let Some(rest) = data.strip_prefix(b"\xFF\xFE") {
        let units: Vec<u16> = rest
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .collect();
        return String::from_utf16_lossy(&units);
    }
    if let Some(rest) = data.strip_prefix(b"\xFE\xFF") {
        let units: Vec<u16> = rest
            .chunks_exact(2)
            .map(|c| u16::from_be_bytes([c[0], c[1]]))
            .collect();
        return String::from_utf16_lossy(&units);
    }
    String::from_utf8_lossy(data).into_owned()
}

fn strip_rtf_to_text(rtf: &str) -> String {
    let mut out = String::new();
    let chars: Vec<char> = rtf.chars().collect();
    let n = chars.len();
    let mut i = 0usize;
    let mut depth = 0i32;
    let mut skip_depth: Option<i32> = None;

    while i < n {
        let ch = chars[i];
        if ch == '{' {
            depth += 1;
            if skip_depth.is_none() && i + 1 < n && chars[i + 1] == '\\' {
                let rest: String = chars[i + 1..(i + 24).min(n)].iter().collect();
                if rest.starts_with("\\fonttbl")
                    || rest.starts_with("\\colortbl")
                    || rest.starts_with("\\stylesheet")
                    || rest.starts_with("\\info")
                    || rest.starts_with("\\*\\")
                {
                    skip_depth = Some(depth);
                }
            }
            i += 1;
            continue;
        }
        if ch == '}' {
            if skip_depth == Some(depth) {
                skip_depth = None;
            }
            depth = (depth - 1).max(0);
            i += 1;
            continue;
        }
        if skip_depth.is_some() {
            i += 1;
            continue;
        }
        if ch == '\\' && i + 1 < n {
            i += 1;
            let esc = chars[i];
            if matches!(esc, '\\' | '{' | '}') {
                out.push(esc);
                i += 1;
                continue;
            }
            if esc == '\'' && i + 2 < n {
                let hex: String = chars[i + 1..i + 3].iter().collect();
                if let Ok(byte) = u8::from_str_radix(&hex, 16) {
                    if byte >= 0x20 {
                        out.push(byte as char);
                    }
                }
                i += 3;
                continue;
            }
            // Control word
            let start = i;
            while i < n && chars[i].is_ascii_alphabetic() {
                i += 1;
            }
            let word: String = chars[start..i].iter().collect();
            let mut neg = false;
            if i < n && chars[i] == '-' {
                neg = true;
                i += 1;
            }
            let num_start = i;
            while i < n && chars[i].is_ascii_digit() {
                i += 1;
            }
            let num_str: String = chars[num_start..i].iter().collect();
            if i < n && chars[i] == ' ' {
                i += 1;
            }
            match word.as_str() {
                "par" | "line" => out.push('\n'),
                "tab" => out.push('\t'),
                "u" => {
                    if let Ok(mut v) = num_str.parse::<i32>() {
                        if neg {
                            v = -v;
                        }
                        let code = if v < 0 { (v + 65536) as u32 } else { v as u32 };
                        if let Some(c) = char::from_u32(code) {
                            out.push(c);
                        }
                        if i < n && chars[i] == '?' {
                            i += 1;
                        }
                    }
                }
                _ => {}
            }
            continue;
        }
        if ch != '\r' && ch != '\n' {
            out.push(ch);
        }
        i += 1;
    }
    out.trim().to_string()
}

pub fn import_from_manuscript_archive(data: &[u8]) -> Result<Project, String> {
    // Импорт архива рукописи (.scriv.zip / .zip с .scrivx и RTF-файлами)
    if data.starts_with(b"PK\x03\x04") {
        let cursor = std::io::Cursor::new(data);
        let mut archive = zip::ZipArchive::new(cursor)
            .map_err(|e| format!("Не удалось открыть ZIP-архив рукописи: {e}"))?;
        let mut rtf_by_id: std::collections::HashMap<String, String> = std::collections::HashMap::new();
        let mut scrivx_text: Option<String> = None;
        for idx in 0..archive.len() {
            let Ok(mut file) = archive.by_index(idx) else { continue };
            let name = file.name().replace('\\', "/");
            if name.ends_with(".scrivx") {
                let mut buf = Vec::new();
                if std::io::Read::read_to_end(&mut file, &mut buf).is_ok() {
                    scrivx_text = Some(decode_text_bytes(&buf));
                }
            } else if name.to_ascii_lowercase().ends_with(".rtf") {
                let mut buf = Vec::new();
                if std::io::Read::read_to_end(&mut file, &mut buf).is_ok() {
                    let raw = decode_text_bytes(&buf);
                    let plain = strip_rtf_to_text(&raw);
                    // Extract UUID or numeric id from Files/Data/<UUID>/content.rtf or Files/Docs/<id>.rtf
                    let parts: Vec<&str> = name.split('/').collect();
                    let key = if name.ends_with("/content.rtf") && parts.len() >= 2 {
                        parts[parts.len() - 2].to_string()
                    } else {
                        parts
                            .last()
                            .unwrap_or(&"")
                            .trim_end_matches(".rtf")
                            .trim_end_matches(".RTF")
                            .to_string()
                    };
                    if !key.is_empty() && !plain.is_empty() {
                        rtf_by_id.insert(key, plain);
                    }
                }
            }
        }
        let mut binder: Vec<Node> = Vec::new();
        if let Some(xml) = scrivx_text {
            let mut rest = xml.as_str();
            while let Some(pos) = rest.find("<BinderItem") {
                rest = &rest[pos..];
                let Some(tag_end) = rest.find('>') else { break };
                let open_tag = &rest[..tag_end];
                let item_id = extract_attr(open_tag, "UUID")
                    .or_else(|| extract_attr(open_tag, "ID"))
                    .unwrap_or_else(|| format!("scriv{}", binder.len()));
                let item_type = extract_attr(open_tag, "Type").unwrap_or_default();
                rest = &rest[tag_end + 1..];
                if let (Some(ts), Some(te)) = (rest.find("<Title>"), rest.find("</Title>")) {
                    if ts < te && ts < 400 {
                        let title = unescape_xml(&rest[ts + 7..te]);
                        if item_type == "Text" || rtf_by_id.contains_key(&item_id) {
                            let content = rtf_by_id.remove(&item_id).unwrap_or_default();
                            binder.push(Node {
                                id: item_id,
                                title: if title.trim().is_empty() {
                                    "Без названия".into()
                                } else {
                                    title
                                },
                                kind: NodeKind::Document,
                                content,
                                ..Node::default()
                            });
                        }
                    }
                }
            }
        }
        for (idx, (k, content)) in rtf_by_id.into_iter().enumerate() {
            binder.push(Node {
                id: format!("scriv_rtf_{idx}"),
                title: k,
                kind: NodeKind::Document,
                content,
                ..Node::default()
            });
        }
        if binder.is_empty() {
            return Err("В архиве рукописи не найдено текстовых документов.".into());
        }
        let now = chrono::Local::now().to_rfc3339();
        return Ok(Project {
            id: format!("proj{:x}", chrono::Local::now().timestamp_millis()),
            title: "Импорт архива рукописи".into(),
            binder,
            created: now.clone(),
            modified: now,
            ..Project::default()
        });
    }

    // Legacy / Ketharune XML format: <Document id title>...</Document>
    let text = decode_text_bytes(data);
    let mut binder: Vec<Node> = Vec::new();
    let mut rest: &str = &text;
    while let Some(start) = rest.find("<Document") {
        rest = &rest[start..];
        let Some(end) = rest.find("</Document>") else {
            break;
        };
        let block = &rest[..end];
        let tag_end = block.find('>').unwrap_or(block.len());
        let open_tag = &block[..tag_end];
        let id = extract_attr(open_tag, "id")
            .map(|s| unescape_xml(&s))
            .unwrap_or_else(|| format!("doc{}", binder.len()));
        let title = extract_attr(open_tag, "title")
            .map(|s| unescape_xml(&s))
            .unwrap_or_else(|| "Без названия".into());
        let body_start = (tag_end + 1).min(block.len());
        let content = unescape_xml(&block[body_start..]);
        binder.push(Node {
            id,
            title,
            kind: NodeKind::Document,
            content,
            ..Node::default()
        });
        rest = &rest[end + "</Document>".len()..];
    }
    if binder.is_empty() && !text.trim().is_empty() {
        let cleaned = if text.trim_start().starts_with("{\\rtf") {
            strip_rtf_to_text(&text)
        } else {
            text
        };
        binder.push(Node {
            id: "doc0".into(),
            title: "Импортированный документ".into(),
            kind: NodeKind::Document,
            content: cleaned,
            ..Node::default()
        });
    }
    let now = chrono::Local::now().to_rfc3339();
    Ok(Project {
        id: format!("proj{:x}", chrono::Local::now().timestamp_millis()),
        title: "Импорт архива рукописи".into(),
        binder,
        created: now.clone(),
        modified: now,
        ..Project::default()
    })
}

fn extract_attr(open_tag: &str, attr: &str) -> Option<String> {
    let pat = format!(" {attr}=\"");
    let i = open_tag.find(&pat)? + pat.len();
    let rest = &open_tag[i..];
    let j = rest.find('"')?;
    Some(rest[..j].to_string())
}

fn flatten(project: &Project) -> Vec<&Node> {
    fn walk<'a>(nodes: &'a [Node], out: &mut Vec<&'a Node>) {
        for n in nodes {
            out.push(n);
            walk(&n.children, out);
        }
    }
    let mut out = Vec::new();
    walk(&project.binder, &mut out);
    out
}

fn classify_fdx_paragraph(trimmed: &str, prev_was_character: bool) -> &'static str {
    let upper = trimmed.to_uppercase();
    if upper.starts_with("INT.")
        || upper.starts_with("EXT.")
        || upper.starts_with("INT/EXT")
        || upper.starts_with("ИНТ.")
        || upper.starts_with("НАТ.")
        || upper.starts_with("ЭКСТ.")
    {
        return "Scene Heading";
    }
    if trimmed.starts_with('(') && trimmed.ends_with(')') {
        return "Parenthetical";
    }
    if (upper.ends_with("TO:") || upper.ends_with("ЗТМ:") || upper == "FADE IN:" || upper == "FADE OUT.")
        && trimmed == upper
    {
        return "Transition";
    }
    let has_alpha = trimmed.chars().any(|c| c.is_alphabetic());
    if !prev_was_character
        && has_alpha
        && trimmed.chars().count() <= 36
        && trimmed == upper
        && !trimmed.ends_with('.')
    {
        return "Character";
    }
    if prev_was_character {
        return "Dialogue";
    }
    "Action"
}

pub fn export_to_fdx(project: &Project) -> Result<String, String> {
    let mut xml = String::new();

    xml.push_str("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n");
    xml.push_str("<FinalDraft DocumentType=\"Script\" Template=\"No\" Version=\"1\">\n");
    xml.push_str("  <Content>\n");

    for node in flatten(project) {
        if !node.include || node.kind == NodeKind::Folder || is_non_manuscript_node(node) {
            continue;
        }
        let body = prepare_body(project, &node.content);
        let mut prev_was_char = false;
        for line in body.lines() {
            let trimmed = line.trim();
            if trimmed.is_empty() {
                prev_was_char = false;
                continue;
            }
            let ptype = classify_fdx_paragraph(trimmed, prev_was_char);
            prev_was_char = matches!(ptype, "Character" | "Parenthetical");
            xml.push_str(&format!(
                "    <Paragraph Type=\"{ptype}\"><Text>{}</Text></Paragraph>\n",
                escape_html(trimmed)
            ));
        }
    }

    xml.push_str("  </Content>\n");
    xml.push_str("</FinalDraft>\n");

    Ok(xml)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;

    fn sample_project() -> Project {
        Project {
            title: "Test & <Book>".into(),
            author: "Author".into(),
            binder: vec![Node {
                id: "n1".into(),
                title: "Chapter".into(),
                content: "Hello\n\nWorld".into(),
                ..Node::default()
            }],
            ..Project::default()
        }
    }

    #[test]
    fn escapes_html_correctly() {
        let input = "<script>alert('XSS')</script>";
        let output = escape_html(input);
        assert!(!output.contains("<script>"));
        assert!(output.contains("&lt;"));
    }

    #[test]
    fn epub_export_is_valid_zip() {
        let bytes = export_to_epub(&sample_project(), &ExportOptions::default()).unwrap();
        let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes)).unwrap();

        let mut mimetype = String::new();
        zip.by_name("mimetype")
            .unwrap()
            .read_to_string(&mut mimetype)
            .unwrap();
        assert_eq!(mimetype, "application/epub+zip");

        let mut opf = String::new();
        zip.by_name("OEBPS/content.opf")
            .unwrap()
            .read_to_string(&mut opf)
            .unwrap();
        assert!(opf.contains("content.xhtml"));

        let mut xhtml = String::new();
        zip.by_name("OEBPS/content.xhtml")
            .unwrap()
            .read_to_string(&mut xhtml)
            .unwrap();
        assert!(xhtml.contains("Hello"));
        assert!(xhtml.contains("Test &amp; &lt;Book&gt;"));
    }

    #[test]
    fn docx_export_is_valid_zip() {
        let bytes = export_to_docx(&sample_project(), &ExportOptions::default()).unwrap();
        let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes)).unwrap();

        let mut content_types = String::new();
        zip.by_name("[Content_Types].xml")
            .unwrap()
            .read_to_string(&mut content_types)
            .unwrap();
        assert!(content_types.contains("wordprocessingml.document.main+xml"));

        let mut document = String::new();
        zip.by_name("word/document.xml")
            .unwrap()
            .read_to_string(&mut document)
            .unwrap();
        assert!(document.contains("<w:document"));
        assert!(document.contains("Hello"));
    }

    #[test]
    fn pdf_export_starts_with_pdf_header() {
        let bytes = export_to_pdf(&sample_project(), &ExportOptions::default()).unwrap();
        assert!(bytes.starts_with(b"%PDF-"));
        assert!(bytes.len() > 500);
    }

    #[test]
    fn odt_export_is_valid_zip() {
        let bytes = export_to_odt(&sample_project(), &ExportOptions::default()).unwrap();
        let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes)).unwrap();

        let mut mimetype = String::new();
        zip.by_name("mimetype")
            .unwrap()
            .read_to_string(&mut mimetype)
            .unwrap();
        assert_eq!(mimetype, "application/vnd.oasis.opendocument.text");

        let mut content = String::new();
        zip.by_name("content.xml")
            .unwrap()
            .read_to_string(&mut content)
            .unwrap();
        assert!(content.contains("Hello"));
        assert!(content.contains("World"));
    }

    #[test]
    fn rtf_export_escapes_cyrillic() {
        let mut project = sample_project();
        project.binder[0].content = "Привет".into();
        let rtf = export_to_rtf(&project, &ExportOptions::default());
        assert!(rtf.starts_with("{\\rtf1"));
        assert!(rtf.contains("\\u1055?"));
        assert!(rtf.contains("\\u1088?"));
    }

    #[test]
    fn latex_export_is_valid_document() {
        let mut project = sample_project();
        project.binder[0].content = "Привет $100 & 50%".into();
        let latex = export_to_latex(&project, &ExportOptions::default());
        assert!(latex.contains("\\documentclass"));
        assert!(latex.contains("\\setmainfont"));
        assert!(latex.contains("\\begin{document}"));
        assert!(latex.contains("\\end{document}"));
        assert!(latex.contains("\\$100"));
        assert!(latex.contains("\\&"));
        assert!(latex.contains("\\%"));
        assert!(latex.contains("Привет"));
    }

    #[test]
    fn manuscript_archive_roundtrip_unescapes_xml() {
        let mut project = sample_project();
        project.binder[0].title = "Tom & Jerry".into();
        project.binder[0].content = "5 < 6 & \"ok\"".into();
        let bytes = export_to_manuscript_archive(&project).unwrap();
        let imported = import_from_manuscript_archive(&bytes).unwrap();
        assert_eq!(imported.binder[0].title, "Tom & Jerry");
        assert_eq!(imported.binder[0].content, "5 < 6 & \"ok\"");
    }

    #[test]
    fn manuscript_archive_import_handles_bom_utf16_and_plain_text() {
        let mut utf8_bom = vec![0xEF, 0xBB, 0xBF];
        utf8_bom.extend_from_slice(
            b"<ScrivenerProject><Document id=\"d1\" title=\"BOM\">Ok</Document></ScrivenerProject>",
        );
        let p1 = import_from_manuscript_archive(&utf8_bom).unwrap();
        assert_eq!(p1.binder[0].content, "Ok");

        let plain = "<Document id=\"x\" title=\"T\">Hi</Document>";
        let mut utf16 = vec![0xFF, 0xFE];
        for unit in plain.encode_utf16() {
            utf16.extend_from_slice(&unit.to_le_bytes());
        }
        let p2 = import_from_manuscript_archive(&utf16).unwrap();
        assert_eq!(p2.binder[0].content, "Hi");

        let fallback = import_from_manuscript_archive(b"Plain text without XML").unwrap();
        assert_eq!(fallback.binder[0].content, "Plain text without XML");
    }

    #[test]
    fn epub_uses_well_formed_xhtml_breaks() {
        let mut project = sample_project();
        project.binder[0].content = "Line 1\nLine 2".into();
        let bytes = export_to_epub(&project, &ExportOptions::default()).unwrap();
        let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes)).unwrap();
        let mut xhtml = String::new();
        zip.by_name("OEBPS/content.xhtml")
            .unwrap()
            .read_to_string(&mut xhtml)
            .unwrap();
        assert!(xhtml.contains("<br/>"));
        assert!(!xhtml.contains("<br>"));
    }

    #[test]
    fn exports_skip_artboard_canvas_and_empty_binary_assets() {
        let mut project = sample_project();
        project.binder.push(Node {
            id: "ab1".into(),
            title: "Cover Artboard".into(),
            media_kind: "artboard".into(),
            content: r#"{"artboard":"secret_raw_json","layers":[1,2,3]}"#.into(),
            ..Node::default()
        });
        project.binder.push(Node {
            id: "cv1".into(),
            title: "Board".into(),
            file_ext: "canvas".into(),
            content: r#"{"nodes":[{"id":"n1","type":"text","text":"canvas_raw_json"}],"edges":[]}"#.into(),
            ..Node::default()
        });
        project.binder.push(Node {
            id: "bin1".into(),
            title: "Photo".into(),
            file_ext: "png".into(),
            asset_path: "photo.png".into(),
            content: String::new(),
            ..Node::default()
        });

        let opts = ExportOptions::default();
        let html = generate_html_content(&project, &opts);
        assert!(html.contains("Hello"));
        assert!(!html.contains("secret_raw_json"));
        assert!(!html.contains("canvas_raw_json"));
        assert!(!html.contains("Cover Artboard"));
        assert!(!html.contains("Photo"));

        let rtf = export_to_rtf(&project, &opts);
        assert!(rtf.contains("Hello"));
        assert!(!rtf.contains("secret_raw_json"));
        assert!(!rtf.contains("canvas_raw_json"));

        let fdx = export_to_fdx(&project).unwrap();
        assert!(fdx.contains("Hello"));
        assert!(!fdx.contains("secret_raw_json"));
        assert!(!fdx.contains("canvas_raw_json"));

        let arch = String::from_utf8(export_to_manuscript_archive(&project).unwrap()).unwrap();
        assert!(arch.contains("Hello"));
        assert!(!arch.contains("secret_raw_json"));
        assert!(!arch.contains("canvas_raw_json"));
    }
}
