# Ketharune Architecture Guide

Author: **Vestevi** · License: **GNU GPLv3 (`GPL-3.0-only`)**

This document explains how Ketharune is structured so new features, UI designs, views, export formats, languages, and releases can be added cleanly without touching unrelated code.

---

## 1. High-Level Layers

```
┌────────────────────────────────────────────────────────────────────┐
│  UI & Layouts (src/components/, src/components/designs/, views/)   │
│  5 independent shells: Classic, Minimal, Book Studio, Zen, Cyber   │
├────────────────────────────────────────────────────────────────────┤
│  OOP Core Layer (src/core/)                                        │
│  - AppConfig          (Single Source of Truth for version/runtime) │
│  - TypedEventBus      (Decoupled typed pub/sub lifecycle bus)      │
│  - WorkspaceViewRegistry / DesignRegistry / CommandRegistry        │
│  - DocumentTreeManager (WeakMap O(1) index + O(depth) CoW updates) │
│  - PerformanceMonitor  (Bounded ring-buffer runtime profiler)      │
│  - RustComputeBridge   (Typed IPC facade with graceful fallback)   │
├────────────────────────────────────────────────────────────────────┤
│  State Store & Domain Utils (src/store/useStore.ts, src/utils/)    │
├────────────────────────────────────────────────────────────────────┤
│  Native Rust Backend (src-tauri/src/)                              │
│  - engine.rs   (Trait-based ParallelEngine + multi-core kernels)   │
│  - style.rs    (Single-pass SIMD RegexSet + SpanMask analyzer)     │
│  - grammar.rs  (Zero-copy streaming readability & grammar checks)  │
│  - search.rs   (Multi-core std::thread::scope zero-copy search)    │
│  - store.rs    (Streaming FNV-1a atomic save + backup dedup)       │
│  - database.rs (Embedded SQLite 3 with WAL + 32MB cache + mmap)    │
│  - export.rs / compile.rs / file_studio.rs / markdown_vault.rs     │
└────────────────────────────────────────────────────────────────────┘
```

---

## 2. How to Extend Ketharune Easily

### Adding a New Workspace Section (View)
1. Add the view ID to `ViewMode` in `src/types/index.ts`.
2. Register its metadata once in `workspaceViewRegistry` inside `src/core/FeatureRegistry.ts`.
3. Create your view component under `src/components/views/` and lazy-load it in `src/components/designs/useStudioShell.tsx` / `MainLayout.tsx` / `NewDesignLayout.tsx`.

### Adding a New UI Design
1. Register the design descriptor in `designRegistry` (`src/core/FeatureRegistry.ts`).
2. Add its layout shell in `src/components/designs/` (reusing `useStudioShell()` so shortcuts, drawers, modals, and views work automatically).
3. Command Palette (`Ctrl+K`) picks up the new design automatically from `designRegistry`.

### Adding a New Native Rust Parallel Kernel
1. Implement `pub trait DocumentKernel<Out: Send>: Send + Sync` in `src-tauri/src/engine.rs`.
2. Dispatch it through `ParallelEngine::new().execute(&docs, &MyKernel)` — automatically parallelizes across CPU cores via `std::thread::scope` without cloning document buffers.
3. Expose an `async fn` command in `src-tauri/src/lib.rs` wrapped in `run_blocking_infallible` and add a typed method on `RustComputeBridge` (`src/core/RustBridge.ts`).

### Bumping the Version Across the Entire App (1 Command)
UI components read version metadata from `appConfig` (`src/core/AppConfig.ts`), injected at build time from `package.json`. To bump all configs, Android `versionCode`/`versionName`, all 26 UI locales, and all 26 README files at once:

```bash
npm run version:bump -- 0.2.1 --dry-run   # preview changes
npm run version:bump -- 0.2.1             # apply cleanly
```

---

## 3. Performance Guarantees

- **O(1) Tree Lookups & O(depth) Typing Updates:** `DocumentTreeManager` keeps a WeakMap-backed index with Copy-On-Write overlays, so typing in a 2,000+ document project clones only the 2–4 ancestor nodes along the path.
- **Deferred Heavy Previews:** Live Markdown reading preview and style highlighting use React `useDeferredValue` so typing stays responsive even in 100,000-word chapters.
- **Windowed/Virtualized Views:** Binder, Outline, Corkboard (Grid, Kanban, Swimlanes), Database, and Graph use virtual windows, progressive limits, or spatial-hash canvas rendering.
- **Native Rust Multi-Core Compute:** Full-project search, prose metrics, graph link extraction, SIMD `RegexSet` style checks, zero-copy grammar scans, streaming FNV-1a atomic saves, and SQLite WAL mode run on background Rust threads without blocking the UI thread.
- **Automated Stress Tests:** Run `npm test` (TS unit + stress tests) and `cd src-tauri && cargo test --lib --release -- --nocapture` (Rust 2,000-doc / 500k-word release benchmark suite).
