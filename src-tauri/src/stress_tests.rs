use std::time::Instant;

use crate::database::{self, QueryRowsRequest};
use crate::engine::{self, ComputeDocInput};
use crate::grammar;
use crate::model::{Node, NodeKind, Project};
use crate::search::{self, SearchQuery};
use crate::store;
use crate::style;

fn build_giant_project(folders: usize, docs_per_folder: usize) -> Project {
    let para = concat!(
        "Элина вошла в старую башню северного маяка и посмотрела на [[Глава 1]] и [[Глава 2]]. ",
        "У неё были голубые глаза и светлые волосы. В данном случае это являлось весьма важным знаком, ",
        "который как бы напоминал ей о прошлом... «Мы должны успеть до рассвета», — прошептал Артур Вейн, ",
        "проверяя карту #тайна #маяк #путь. "
    );
    let body_core = para.repeat(6); // ~260 words per doc
    let mut binder = Vec::with_capacity(folders);
    let mut seq = 1usize;
    let total_docs = folders * docs_per_folder;

    for f in 0..folders {
        let mut children = Vec::with_capacity(docs_per_folder);
        for _ in 0..docs_per_folder {
            let next_id = (seq % total_docs) + 1;
            children.push(Node {
                id: format!("doc-{seq}"),
                title: format!("Глава {seq}"),
                kind: NodeKind::Document,
                file_ext: "md".into(),
                content: format!("# Глава {seq}\n\n{body_core}\nСвязь с [[Глава {next_id}]]."),
                synopsis: format!("Краткое содержание сцены {seq}"),
                tags: vec!["тайна".into(), format!("часть-{}", f + 1)],
                ..Node::default()
            });
            seq += 1;
        }
        binder.push(Node {
            id: format!("folder-{}", f + 1),
            title: format!("Часть {}", f + 1),
            kind: NodeKind::Folder,
            children,
            ..Node::default()
        });
    }

    Project {
        id: "stress-bench-project".into(),
        title: "Стресс-проект 2000 глав".into(),
        author: "Vestevi".into(),
        word_goal: 500_000,
        daily_goal: 2_000,
        binder,
        ..Project::default()
    }
}

#[test]
fn stress_benchmark_rust_engines() {
    let project = build_giant_project(40, 50); // 2,000 documents (~520k words, ~5.5 MB)
    let big_text: String = project
        .binder
        .iter()
        .take(10)
        .flat_map(|f| f.children.iter())
        .map(|d| d.content.as_str())
        .collect::<Vec<_>>()
        .join("\n\n"); // 500 docs -> ~130k words, ~1.4 MB UTF-8

    println!(
        "\n=== RUST STRESS BENCHMARK (2000 docs | big_text={} KB) ===",
        big_text.len() / 1024
    );

    let t0 = Instant::now();
    let style_rep = style::analyze(&big_text, true, false);
    let style_ms = t0.elapsed().as_secs_f64() * 1000.0;
    println!(
        "1. style::analyze (~130k words): {:.2} ms (words={}, issues={})",
        style_ms,
        style_rep.words,
        style_rep.issues.len()
    );
    assert!(style_rep.words > 100_000);

    let t0 = Instant::now();
    let gram_issues = grammar::check_grammar(&big_text);
    let gram_ms = t0.elapsed().as_secs_f64() * 1000.0;
    println!(
        "2. grammar::check_grammar (~130k words): {:.2} ms (issues={})",
        gram_ms,
        gram_issues.len()
    );

    let t0 = Instant::now();
    let read = grammar::calculate_readability(&big_text);
    let comp = grammar::analyze_complexity(&big_text);
    let metrics_ms = t0.elapsed().as_secs_f64() * 1000.0;
    println!(
        "3. grammar::readability + complexity (~130k words): {:.2} ms (flesch={:.1}, unique={})",
        metrics_ms, read.flesch_reading_ease, comp.unique_words
    );
    assert!(comp.unique_words > 20);

    let query = SearchQuery {
        text: "северного маяка".into(),
        ..SearchQuery::default()
    };
    let t0 = Instant::now();
    let hits = search::search_project(&project, &query);
    let search_ms = t0.elapsed().as_secs_f64() * 1000.0;
    println!(
        "4. search::search_project (2000 docs, plain): {:.2} ms (hits={})",
        search_ms,
        hits.len()
    );
    assert_eq!(hits.len(), 2000);

    let tmp_dir = std::env::temp_dir().join(format!("ketharune_stress_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&tmp_dir);
    std::fs::create_dir_all(&tmp_dir).unwrap();

    let t0 = Instant::now();
    let saved = store::save_project(&tmp_dir, project.clone()).unwrap();
    let save_ms = t0.elapsed().as_secs_f64() * 1000.0;
    let t1 = Instant::now();
    let loaded = store::load_project(&tmp_dir, &saved.id).unwrap();
    let load_ms = t1.elapsed().as_secs_f64() * 1000.0;
    println!(
        "5. store::save_project + load_project (2000 docs): save={:.2} ms, load={:.2} ms",
        save_ms, load_ms
    );
    assert_eq!(loaded.binder.len(), 40);

    let t0 = Instant::now();
    let _synced = database::sync_project(&tmp_dir, &project.id, "stress_db", &project).unwrap();
    let db_sync_ms = t0.elapsed().as_secs_f64() * 1000.0;
    let t1 = Instant::now();
    let rows = database::query_rows(
        &tmp_dir,
        &project.id,
        "stress_db",
        QueryRowsRequest {
            table: "documents".into(),
            limit: 100,
            offset: 0,
            search: "Глава 199".into(),
            sort_col: Some("word_count".into()),
            sort_asc: false,
        },
    )
    .unwrap();
    let db_query_ms = t1.elapsed().as_secs_f64() * 1000.0;
    println!(
        "6. database::sync (2000 docs) + query: sync={:.2} ms, query={:.2} ms (total_matches={})",
        db_sync_ms, db_query_ms, rows.total
    );
    assert!(rows.total >= 11);

    let compute_docs: Vec<ComputeDocInput> = project
        .binder
        .iter()
        .flat_map(|f| f.children.iter())
        .map(|d| ComputeDocInput {
            id: d.id.clone(),
            content: d.content.clone(),
        })
        .collect();
    let pm = engine::analyze_project_metrics(&compute_docs);
    println!(
        "7. engine::analyze_project_metrics (2000 docs / {} words, {} threads): {:.2} ms",
        pm.total_words, pm.worker_threads, pm.elapsed_ms
    );
    assert_eq!(pm.total_docs, 2000);
    assert!(pm.total_words > 400_000);

    let gl = engine::extract_graph_links_batch(&compute_docs);
    println!(
        "8. engine::extract_graph_links_batch (2000 docs, {} threads): {:.2} ms (sample links={})",
        gl.worker_threads,
        gl.elapsed_ms,
        gl.docs[0].wikilinks.len()
    );
    assert_eq!(gl.docs.len(), 2000);
    assert_eq!(gl.docs[0].wikilinks.len(), 13);

    let _ = std::fs::remove_dir_all(&tmp_dir);
}
