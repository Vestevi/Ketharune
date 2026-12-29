use regex::Regex;
use std::sync::LazyLock;

use crate::model::{CiteStyle, DocType, Node, NodeKind, Project, Source};

static WIKI: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\[\[([^\]|\r\n]+)(?:\|([^\]\r\n]+))?\]\]").expect("wiki"));
static CITE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\[@([A-Za-z0-9_.:-]+)\]").expect("cite"));

#[derive(Clone, Copy)]
pub struct CompileOptions {
    pub include_titles: bool,
    pub include_synopses: bool,
    pub include_notes: bool,
    pub front_matter: bool,
}

pub fn compile(project: &Project, format: &str, options: CompileOptions) -> String {
    match format {
        "bib" => bibliography(project),
        "html" => compile_html(project, options),
        "fountain" => compile_fountain(project, options),
        "txt" => compile_text(project, options, false),
        _ => compile_text(project, options, true),
    }
}

fn compile_text(project: &Project, options: CompileOptions, markdown: bool) -> String {
    let mut out = String::new();
    if options.front_matter {
        push_front(project, &mut out, markdown);
    }
    let mut last_doc = false;
    write_nodes(
        &project.binder,
        1,
        project,
        options,
        markdown,
        &mut last_doc,
        &mut out,
    );
    let body = expand_cites(&strip_wiki(&out), &project.sources, &project.cite_style);
    let mut full = body.trim_end().to_string();
    full.push('\n');
    if !project.sources.is_empty() {
        full.push('\n');
        if markdown {
            full.push_str("## Источники\n\n");
        } else {
            full.push_str("ИСТОЧНИКИ\n\n");
        }
        full.push_str(&bibliography(project));
    }
    full
}

fn clean_title(title: &str) -> &str {
    title.trim_start_matches('\u{200B}').trim()
}

fn write_nodes(
    nodes: &[Node],
    depth: usize,
    project: &Project,
    options: CompileOptions,
    markdown: bool,
    last_doc: &mut bool,
    out: &mut String,
) {
    for node in nodes {
        if !node.include {
            continue;
        }
        let title = clean_title(&node.title);
        if node.kind == NodeKind::Folder {
            if options.include_titles && !title.is_empty() {
                push_heading(out, depth, title, markdown);
            }
            if options.include_synopses && !node.synopsis.trim().is_empty() {
                push_aside(out, &node.synopsis, markdown);
            }
            *last_doc = false;
            write_nodes(
                &node.children,
                (depth + 1).min(6),
                project,
                options,
                markdown,
                last_doc,
                out,
            );
            continue;
        }
        if node.kind == NodeKind::Document
            && (node.media_kind == "artboard"
                || node.file_ext.trim().trim_start_matches('.').eq_ignore_ascii_case("canvas")
                || (!node.asset_path.is_empty() && node.content.trim().is_empty()))
        {
            continue;
        }
        if *last_doc {
            out.push('\n');
            let break_mark = if project.scene_break.trim().is_empty() {
                "∗ ∗ ∗"
            } else {
                project.scene_break.trim()
            };
            out.push_str(break_mark);
            out.push_str("\n\n");
        }
        if options.include_titles && !title.is_empty() {
            push_heading(out, depth, title, markdown);
        }
        if options.include_synopses && !node.synopsis.trim().is_empty() {
            push_aside(out, &node.synopsis, markdown);
        }
        if !node.content.trim().is_empty() {
            out.push_str(node.content.trim());
            out.push_str("\n\n");
        }
        if options.include_notes && !node.notes.trim().is_empty() {
            if markdown {
                out.push_str("> Заметка: ");
                out.push_str(&node.notes.replace('\n', "\n> "));
                out.push_str("\n\n");
            } else {
                out.push_str("[Заметка] ");
                out.push_str(node.notes.trim());
                out.push_str("\n\n");
            }
        }
        *last_doc = true;
    }
}

fn push_heading(out: &mut String, depth: usize, title: &str, markdown: bool) {
    if markdown {
        let level = depth.clamp(1, 6);
        for _ in 0..level {
            out.push('#');
        }
        out.push(' ');
        out.push_str(title.trim());
        out.push_str("\n\n");
    } else {
        out.push_str(&title.trim().to_uppercase());
        out.push_str("\n\n");
    }
}

fn push_aside(out: &mut String, text: &str, markdown: bool) {
    if markdown {
        out.push_str("> ");
        out.push_str(text.trim().replace('\n', "\n> ").as_str());
        out.push_str("\n\n");
    } else {
        out.push_str(text.trim());
        out.push_str("\n\n");
    }
}

fn push_front(project: &Project, out: &mut String, markdown: bool) {
    if markdown {
        out.push_str("# ");
        out.push_str(project.title.trim());
        out.push_str("\n\n");
        if !project.subtitle.trim().is_empty() {
            out.push('*');
            out.push_str(project.subtitle.trim());
            out.push_str("*\n\n");
        }
        if !project.author.trim().is_empty() {
            out.push_str(project.author.trim());
            out.push_str("\n\n");
        }
        if !project.epigraph.trim().is_empty() {
            out.push_str("> ");
            out.push_str(&project.epigraph.trim().replace('\n', "\n> "));
            out.push_str("\n\n");
        }
    } else {
        out.push_str(&project.title.trim().to_uppercase());
        out.push_str("\n\n");
        if !project.subtitle.trim().is_empty() {
            out.push_str(project.subtitle.trim());
            out.push('\n');
        }
        if !project.author.trim().is_empty() {
            out.push_str(project.author.trim());
            out.push_str("\n\n");
        }
        if !project.epigraph.trim().is_empty() {
            out.push_str(project.epigraph.trim());
            out.push_str("\n\n");
        }
    }
}

fn compile_html(project: &Project, options: CompileOptions) -> String {
    let mut body = String::new();
    if options.front_matter {
        body.push_str("<header class=\"front\">");
        body.push_str(&format!("<h1>{}</h1>", escape(&project.title)));
        if !project.subtitle.is_empty() {
            body.push_str(&format!(
                "<p class=\"sub\">{}</p>",
                escape(&project.subtitle)
            ));
        }
        if !project.author.is_empty() {
            body.push_str(&format!("<p class=\"by\">{}</p>", escape(&project.author)));
        }
        if !project.epigraph.is_empty() {
            body.push_str(&format!(
                "<blockquote>{}</blockquote>",
                escape(&project.epigraph).replace('\n', "<br>")
            ));
        }
        body.push_str("</header>");
    }
    write_html_nodes(&project.binder, 2, project, options, &mut body);
    if !project.sources.is_empty() {
        body.push_str("<section class=\"bib\"><h2>Источники</h2>");
        for (index, source) in project.sources.iter().enumerate() {
            let prefix = match project.cite_style {
                CiteStyle::Numeric => format!("{}. ", index + 1),
                CiteStyle::AuthorYear => String::new(),
            };
            body.push_str(&format!(
                "<p>{}{}</p>",
                prefix,
                escape(&format_source(source))
            ));
        }
        body.push_str("</section>");
    }
    format!(
        r#"<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<title>{title}</title>
<style>
  body {{ margin: 0; background: #efe8dc; color: #221e1a; }}
  article {{ max-width: 68ch; margin: 48px auto; padding: 64px 56px 80px; background: #fbf7f0; box-shadow: 0 20px 60px rgba(60,40,20,.08); font: 21px/1.7 "Palatino Linotype", Palatino, Georgia, serif; }}
  h1,h2,h3,h4 {{ font-weight: 600; line-height: 1.25; letter-spacing: -0.02em; }}
  .sub, .by {{ color: #6f675e; }}
  blockquote {{ margin-left: 0; padding-left: 1rem; border-left: 2px solid #c9bba6; color: #4d463f; }}
  pre {{ white-space: pre-wrap; font: 17px/1.45 "Cascadia Mono", Consolas, monospace; }}
  .poem {{ white-space: pre-wrap; }}
  .break {{ text-align: center; letter-spacing: .4em; color: #8a8074; }}
</style>
</head>
<body><article>
{body}
</article></body></html>
"#,
        title = escape(&project.title),
        body = body
    )
}

fn write_html_nodes(
    nodes: &[Node],
    depth: usize,
    project: &Project,
    options: CompileOptions,
    out: &mut String,
) {
    let mut last_doc = false;
    for node in nodes {
        if !node.include {
            continue;
        }
        let title = clean_title(&node.title);
        if node.kind == NodeKind::Folder {
            if options.include_titles && !title.is_empty() {
                let level = depth.clamp(2, 4);
                out.push_str(&format!("<h{level}>{}</h{level}>", escape(title)));
            }
            if options.include_synopses && !node.synopsis.trim().is_empty() {
                out.push_str(&format!(
                    "<blockquote class=\"synopsis\">{}</blockquote>",
                    escape(node.synopsis.trim()).replace('\n', "<br>")
                ));
            }
            write_html_nodes(&node.children, (depth + 1).min(4), project, options, out);
            last_doc = false;
            continue;
        }
        if node.kind == NodeKind::Document
            && (node.media_kind == "artboard"
                || node.file_ext.trim().trim_start_matches('.').eq_ignore_ascii_case("canvas")
                || (!node.asset_path.is_empty() && node.content.trim().is_empty()))
        {
            continue;
        }
        if last_doc {
            let mark = if project.scene_break.trim().is_empty() {
                "∗ ∗ ∗"
            } else {
                project.scene_break.trim()
            };
            out.push_str(&format!("<p class=\"break\">{}</p>", escape(mark)));
        }
        if options.include_titles && !title.is_empty() {
            let level = depth.clamp(2, 4);
            out.push_str(&format!("<h{level}>{}</h{level}>", escape(title)));
        }
        if options.include_synopses && !node.synopsis.trim().is_empty() {
            out.push_str(&format!(
                "<blockquote class=\"synopsis\">{}</blockquote>",
                escape(node.synopsis.trim()).replace('\n', "<br>")
            ));
        }
        let expanded = expand_cites(
            &strip_wiki(&node.content),
            &project.sources,
            &project.cite_style,
        );
        push_html_body(out, &expanded, &node.doc_type);
        if options.include_notes && !node.notes.trim().is_empty() {
            out.push_str(&format!(
                "<aside class=\"note\"><strong>Заметка:</strong> {}</aside>",
                escape(node.notes.trim()).replace('\n', "<br>")
            ));
        }
        last_doc = true;
    }
}

fn push_html_body(out: &mut String, text: &str, doc_type: &DocType) {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return;
    }
    match doc_type {
        DocType::Screenplay
        | DocType::Stage
        | DocType::Comic
        | DocType::Podcast
        | DocType::Game => {
            out.push_str("<pre>");
            out.push_str(&escape(trimmed));
            out.push_str("</pre>");
        }
        DocType::Poem | DocType::ProsePoem => {
            out.push_str("<p class=\"poem\">");
            out.push_str(&escape(trimmed).replace('\n', "<br>"));
            out.push_str("</p>");
        }
        _ => {
            for para in trimmed.split("\n\n") {
                let para = para.trim();
                if para.is_empty() {
                    continue;
                }
                out.push_str("<p>");
                out.push_str(&escape(para).replace('\n', "<br>"));
                out.push_str("</p>");
            }
        }
    }
}

fn compile_fountain(project: &Project, options: CompileOptions) -> String {
    let mut out = String::new();
    if options.front_matter {
        out.push_str("Title: ");
        out.push_str(project.title.trim());
        out.push('\n');
        if !project.author.is_empty() {
            out.push_str("Author: ");
            out.push_str(project.author.trim());
            out.push('\n');
        }
        out.push('\n');
    }
    let mut doc_data: Vec<(String, String)> = Vec::new();
    crate::model::walk(&project.binder, 0, &mut |node, _| {
        if node.include && node.kind == NodeKind::Document {
            doc_data.push((clean_title(&node.title).to_string(), node.content.clone()));
        }
    });
    for (title, content) in doc_data {
        let content = content.trim();
        let looks_like_slug = content.starts_with("ИНТ")
            || content.starts_with("НАТ")
            || content.starts_with("INT")
            || content.starts_with("EXT");
        if !looks_like_slug && !title.trim().is_empty() {
            out.push_str(&title.trim().to_uppercase());
            out.push_str("\n\n");
        }
        if !content.is_empty() {
            let clean = expand_cites(&strip_wiki(content), &project.sources, &project.cite_style);
            out.push_str(&clean);
            out.push_str("\n\n");
        }
    }
    if !out.ends_with('\n') {
        out.push('\n');
    }
    out
}

pub fn bibliography(project: &Project) -> String {
    let mut out = String::new();
    for (index, source) in project.sources.iter().enumerate() {
        match project.cite_style {
            CiteStyle::Numeric => {
                out.push_str(&format!("{}. {}\n", index + 1, format_source(source)));
            }
            CiteStyle::AuthorYear => {
                out.push_str(&format_source(source));
                out.push('\n');
            }
        }
    }
    out
}

fn format_source(source: &Source) -> String {
    let mut line = String::new();
    if !source.authors.trim().is_empty() {
        line.push_str(source.authors.trim());
        line.push(' ');
    }
    if !source.year.trim().is_empty() {
        line.push('(');
        line.push_str(source.year.trim());
        line.push_str("). ");
    }
    if !source.title.trim().is_empty() {
        line.push_str(source.title.trim());
        line.push('.');
    }
    if !source.container.trim().is_empty() {
        line.push(' ');
        line.push_str(source.container.trim());
        line.push('.');
    }
    if !source.publisher.trim().is_empty() {
        line.push(' ');
        line.push_str(source.publisher.trim());
        line.push('.');
    }
    if !source.place.trim().is_empty() {
        line.push(' ');
        line.push_str(source.place.trim());
        line.push('.');
    }
    if !source.url.trim().is_empty() {
        line.push(' ');
        line.push_str(source.url.trim());
    }
    line.trim().to_string()
}

pub fn strip_wiki(text: &str) -> String {
    WIKI.replace_all(text, |caps: &regex::Captures| {
        caps.get(2)
            .or_else(|| caps.get(1))
            .map(|m| m.as_str().to_string())
            .unwrap_or_default()
    })
    .into_owned()
}

pub fn expand_cites(text: &str, sources: &[Source], style: &CiteStyle) -> String {
    CITE.replace_all(text, |caps: &regex::Captures| {
        let key = caps.get(1).map(|m| m.as_str()).unwrap_or("");
        let Some(position) = sources
            .iter()
            .position(|s| s.citekey.eq_ignore_ascii_case(key))
        else {
            return format!("[@{key}]");
        };
        match style {
            CiteStyle::Numeric => format!("[{}]", position + 1),
            CiteStyle::AuthorYear => {
                let source = &sources[position];
                let family = family_name(&source.authors);
                if source.year.trim().is_empty() {
                    format!("({family})")
                } else {
                    format!("({family}, {})", source.year.trim())
                }
            }
        }
    })
    .into_owned()
}

fn family_name(authors: &str) -> String {
    let first = authors
        .split([',', ';', '&'])
        .next()
        .unwrap_or(authors)
        .trim();
    let token = first.split_whitespace().next().unwrap_or(first);
    if token.is_empty() {
        "Источник".into()
    } else {
        token.trim_end_matches('.').to_string()
    }
}

fn escape(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{Node, NodeKind, Source};

    fn sample() -> Project {
        let mut project = Project {
            title: "Север".into(),
            author: "А. Листва".into(),
            scene_break: "* * *".into(),
            ..Project::default()
        };
        project.sources.push(Source {
            citekey: "chekhov1886".into(),
            authors: "Чехов, А. П.".into(),
            year: "1886".into(),
            title: "Тоска".into(),
            ..Source::default()
        });
        project.binder.push(Node {
            title: "Глава".into(),
            kind: NodeKind::Folder,
            include: true,
            children: vec![
                Node {
                    title: "Пирс".into(),
                    content: "Лида читала [@chekhov1886] и думала о [[Тоске|тоске]].".into(),
                    include: true,
                    ..Node::default()
                },
                Node {
                    title: "Черновик в сторону".into(),
                    content: "Это не войдёт.".into(),
                    include: false,
                    ..Node::default()
                },
                Node {
                    title: "Дом".into(),
                    content: "Дома было тепло.".into(),
                    include: true,
                    ..Node::default()
                },
            ],
            ..Node::default()
        });
        project
    }

    #[test]
    fn compile_orders_scenes_expands_notes_and_skips_excluded() {
        let text = compile(
            &sample(),
            "md",
            CompileOptions {
                include_titles: true,
                include_synopses: false,
                include_notes: false,
                front_matter: true,
            },
        );
        assert!(text.find("Пирс").unwrap() < text.find("Дом").unwrap());
        assert!(text.contains("(Чехов, 1886)"));
        assert!(text.contains("тоске"));
        assert!(!text.contains("не войдёт"));
        assert!(text.contains("* * *"));
        assert!(text.contains("Тоска"));
    }

    #[test]
    fn html_escapes_markup() {
        let mut project = sample();
        project.binder[0].children[0].content = "5 < 6 & «да»".into();
        let html = compile(
            &project,
            "html",
            CompileOptions {
                include_titles: false,
                include_synopses: false,
                include_notes: false,
                front_matter: false,
            },
        );
        assert!(html.contains("5 &lt; 6 &amp;"));
        assert!(!html.contains("5 < 6"));
    }

    #[test]
    fn compile_skips_empty_binary_assets_even_if_included() {
        let mut project = sample();
        project.binder[0].children.push(Node {
            title: "cover.png".into(),
            asset_path: "assets/cover.png".into(),
            content: String::new(),
            include: true,
            ..Node::default()
        });
        let text = compile(
            &project,
            "md",
            CompileOptions {
                include_titles: true,
                include_synopses: false,
                include_notes: false,
                front_matter: false,
            },
        );
        assert!(!text.contains("cover.png"));
    }
}
