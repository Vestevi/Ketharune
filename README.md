# Ketharune

**English** | [Русский](README.ru.md) | [Español](docs/readme/README.es.md) | [Français](docs/readme/README.fr.md) | [Deutsch](docs/readme/README.de.md) | [Português](docs/readme/README.pt.md) | [Italiano](docs/readme/README.it.md) | [العربية](docs/readme/README.ar.md) | [हिन्दी](docs/readme/README.hi.md) | [Bahasa Indonesia](docs/readme/README.id.md) | [Türkçe](docs/readme/README.tr.md) | [Tiếng Việt](docs/readme/README.vi.md) | [日本語](docs/readme/README.ja.md) | [中文](docs/readme/README.zh.md) | [한국어](docs/readme/README.ko.md) | [Հայերեն](docs/readme/README.hy.md) | [Қазақша](docs/readme/README.kk.md) | [Українська](docs/readme/README.uk.md) | [Беларуская](docs/readme/README.be.md) | [Oʻzbekcha](docs/readme/README.uz.md) | [Azərbaycanca](docs/readme/README.az.md) | [Кыргызча](docs/readme/README.ky.md) | [Тоҷикӣ](docs/readme/README.tg.md) | [Türkmençe](docs/readme/README.tk.md) | [Română](docs/readme/README.ro.md) | [ქართული](docs/readme/README.ka.md)

![Ketharune](public/Ketharune%20icon.png)

**Ketharune** is a fast, local-first desktop and mobile creative studio for novelists, screenwriters, researchers, and worldbuilders.

Every manuscript, canvas, illustration, SQLite database, setting, and audio track stays strictly on your own device. No cloud lock-in, no subscriptions, no accounts, and zero telemetry.

Version: **v0.3.0** | License: **GNU GPLv3** | Author: **Vestevi**

## What’s New in v0.3.0

- **Card Relationship Networks & Link Diagram Studio (`1:N`, `1:1`, `N:1`, `N:M`)** — link cards in the Corkboard with full cardinality support and automatic transitive network unification (connecting `A → 5 cards` and `G → A` unifies all 7 cards into a single interactive network). Includes clutter-free hover-by-default orthogonal gutter lines, multi-hop network highlights, and a dedicated fourth Corkboard view (**Link Diagram**) with magnetic connector ports, drag-to-link, inline edge editing, auto-layout, and crisp vector zoom.
- **Interactive SQLite ER-Diagram & Foreign Key Studio** — visually arrange tables on a zoomable ER canvas (`Ctrl+Wheel`, `+`/`-`/`Fit`, per-database saved layouts) and drag from any column port to another table to create real SQLite `FOREIGN KEY` constraints (`1:N` and `1:1`, `ON DELETE` / `ON UPDATE`) with crow’s-foot notation and zero hand-written `ALTER TABLE` scripts.
- **Custom Project Labels Everywhere** — create unlimited custom colored labels with any name and hue and use them seamlessly across Inspector, Binder (including batch selection), Corkboard, Outline, Database, and the 2D/3D Knowledge Graph.
- **Vector-Sharp Typography & Silky 120 FPS Infinite Canvas (`.canvas`)** — eliminated subpixel GPU layer blur across Corkboard, Database, Link Diagram, Mind Map, and `.canvas` via native vector CSS zoom and integer positioning. Upgraded Infinite Canvas with zero-reflow 120 FPS dragging, studio-style magnetic alignment guides, double-click background to spawn a note, custom renaming (`F2` / double-click / toolbar / right-click) for notes, files, and links, `Shift+2` zoom-to-selection, collapsible interactive minimap, smart group-aware auto-arrange, full Undo/Redo for text/group/URL edits, and crisp light/dark theme contrast.
- **Rust + AVX2/SSE4.2 Engine, Export Integrity & Android Release Hardening** — eliminated redundant 64 MB pixel-buffer copies in 4K compositing & multi-core blur, fixed AVX2 transparent-pixel sharpen parity and `vzeroupper`, prevented raw artboard/canvas/binary JSON from leaking into manuscript exports (DOCX/PDF/EPUB/RTF/ODT/HTML/FDX), capped ZIP inspection reads against zip bombs, added Android loopback network-security config & modern Cyrillic PDF font fallbacks, fixed UI status translations and open-project indicators across all 5 designs, and expanded the Interactive Tutorial to **45 steps**.

## Core Studio Workspace

- **Rich Manuscript Editor** — document tabs, `Edit / Split / Read` modes, second reference document split, slash commands (`/`), wiki-links (`[[...]]`), embeds (`![[...]]`), callouts, toggles, tables, footnotes, checkboxes, smart typography, case transforms, Track Changes with word diff, Snapshots, margin comments, heading outline, split at cursor, daily notes, typewriter scroll, distraction-free focus mode (`F11`), full text-edit Undo/Redo, read-aloud TTS, and printing.
- **Native Rust Spellcheck Pro & Style Analysis** — offline grammar and spelling engine with transposition, sibilant, triple-letter, mixed-script, wrong-layout, and paronym detection, multi-variant Damerau-Levenshtein suggestions, proofreading profiles, optional Russian `ё` restoration, personal dictionary, and project term whitelist.
- **Corkboard & Link Diagram Studio** — four views (`Grid`, `Kanban`, `By Chapter`, `Link Diagram`), effortless full-card drag-and-drop from any point on a card, `1:N` / `1:1` / `N:1` / `N:M` card relationships, unified transitive networks, custom labels, status/label filters, and synopses.
- **Infinite Canvas (`.canvas`)** — JSON-Canvas-compatible visual board for text cards, project files, web links, and groups; silky 120 FPS drag with magnetic alignment guides, custom renaming (`F2`), double-click note creation, interactive minimap, SVG export, and automatic edge sync with the Knowledge Graph.
- **Graphic Artboard Studio** — built-in non-blocking painting and image studio powered by a Rust + AVX2/SSE4.2 binary loopback DataPipe: multi-layer compositing with blend modes, 8 brushes (including exact 1:1 `1 px` pixel art), Hand (`H`) & Zoom (`Z`) tools, cursor-anchored wheel zoom (`5%–3200%`), Pixel Grid, shapes, text, stamps, crop, multi-core AVX2 color/blur/sharpen/vignette filters, and one-click PNG/JPEG/WebP export.
- **2D / 3D Knowledge Graph** — high-speed spatial-hash graph for thousands of nodes, **Vault Mode vs Full Ketharune Mode** toggle, Hand/Pan mode (`H`, `Space`, `Alt+Drag`, Right-drag), zero-overlap structural layouts (`Cluster`, `Radial`, `Hierarchical`, `Force`, `Planetary`, `3D Sphere/Galaxy/Helix/Cube`) with node roles (`Root / Hub / Bridge / Branch / Leaf / Isolated`), unlimited multi-planet systems and rings, straight/curved edges, matching node-shape outlines, marquee selection (`Shift+Drag`), PageRank, shortest path, and SVG/PNG/JSON export.
- **Built-in SQLite 3 Database & ER-Diagram Studio** — visual table/schema designer, interactive drag-to-link **ER-Diagram** with real `FOREIGN KEY` constraints (`1:N` / `1:1`), SQL query console with exportable `.sql` dumps, CSV import/export, plus a 4-view Project Documents Database (`Table`, `Kanban`, `Cards`, `Summary`).
- **Outline, Timeline, Research & Mind Map** — collapsible tabular chapter outline (CSV/Markdown/OPML export), multi-track story timeline with conflict detector and 8 story-arc generators, character/location/artifact/bibliography encyclopedia (GOST, APA, MLA, Chicago, BibTeX), Continuity Checker, and associative Mind Maps.
- **Universal Files & Visible Extensions** — create valid starter files in **20 categories / 320+ extensions** (plus any custom extension) with bidirectional format/extension auto-detection, and inspect/preview any file inside Ketharune: images/SVG, audio/video, PDF, Office & e-books (`.docx`, `.odt`, `.pptx`, `.epub`, `.fb2`, `.rtf`), spreadsheets (`.xlsx`, `.ods`), SQLite databases, archives (`.zip`, `.jar`, `.apk`, `.cbz`), fonts, code/JSON/CSV/HTML, and Hex/ASCII inspection for unknown binaries.
- **Interactive Tutorial (45 Steps) & Writing Academy** — searchable 45-step guided tour covering every tool in Ketharune, plus a personalized **Writing Academy** (38 modules, 170 lessons, 85 glossary terms, 42 curated quiz questions + dynamic terminology exams, and 44 deterministic practical exercises).
- **Themed Right-Click Context Menus Everywhere** — tailored context menus and submenus across every view, styled for every theme and **Crystal Glass**.
- **Music & Ambient Player** — bundled 50-track Lofi Hip Hop playlist, 3 seamless 10-minute ambient soundscapes (rain, cafe, fireplace), deep focus noise, refined typewriter audio, custom track upload (MP3/WAV/OGG/FLAC/M4A), playlists, Up Next queue, ±10s seek, 3-band EQ, sleep timer with fade-out, and draggable floating mini-player.
- **Local AI Co-Author (Optional)** — connects to local Ollama (auto-detected on startup), LM Studio, OpenAI, OpenRouter, Groq, or any OpenAI-compatible API, with full manual inspection and editing of the World Context sent to the model.

## Appearance, Themes & Fonts

- **Crystal Glass UI Mode** — optical frosted-glass surfaces across all 5 designs and 3 themes with adjustable depth (25–100%), 5 crystal tints (`Auto`, `Crystal`, `Aurora`, `Warm`, `Prism`), specular rims, and toggleable pointer-reactive glow.
- **5 Distinct UI Designs** — Classic, Minimal, Book Studio, Zen Focus, and Cyber Cockpit, each with its own workspace structure, open-project indicators, and player styling.
- **3 Themes & 20 Color Presets** — Dark (default), Light, and Sepia, plus custom background textures/images, radii, shadows, UI scale (80–140%), custom CSS, and importable appearance profiles.
- **255+ Fonts** — 201 bundled offline fonts plus system fonts, independently configurable for UI text, headings, monospace code/numbers, and manuscript prose.

## Languages (26)

Interface, backend diagnostics, templates, README documentation, and the full Writing Academy are localized into **26 languages**:

- Русский, English, Español, Français, Deutsch, Português, Italiano, العربية (RTL), हिन्दी, Bahasa Indonesia, Türkçe, Tiếng Việt, 日本語, 中文, 한국어.
- Հայերեն, Қазақша, Українська, Беларуская, Oʻzbekcha, Azərbaycanca, Кыргызча, Тоҷикӣ, Türkmençe, Română, ქართული.

## Export & Import

- **Export:** DOCX, PDF, EPUB, HTML, Markdown, Fountain, ODT, RTF, LaTeX, FDX (`.fdx`), XML manuscript archive, JSON, YAML, plus CSV, OPML 2.0, SVG, PNG, and SQL dumps. Non-manuscript artboards, `.canvas` boards, and binary attachments are cleanly excluded from manuscript prose exports.
- **Import:** any file type/extension via Binder or OS drag-and-drop, Markdown folders/vaults (preserving extensions, binary assets, `.canvas` boards, and graph coordinates), manuscript archives, `.json`, `.txt`, `.md`.

## Installation

Prebuilt `v0.3.0` binaries are published on [GitHub Releases](https://github.com/Vestevi/Ketharune/releases). Verify download integrity with [SHA256SUMS.txt](SHA256SUMS.txt).

### Windows (10 / 11, x64)

| Option | File | Notes |
|---|---|---|
| Installer (NSIS) | `Ketharune-setup.exe` | Language picker and existing-install detection |
| Installer (MSI) | `Ketharune_0.3.0_x64_en-US.msi` | Standard Windows Installer package |
| Portable | `Ketharune portable windows v0.3.0.zip` | No installation required; `portable.txt` stores data in `KetharuneData` next to the app |

### Linux (x64)

Packages are built by [linux-build.yml](.github/workflows/linux-build.yml):

```bash
# Ubuntu / Debian
sudo dpkg -i ketharune_0.3.0_amd64.deb

# Fedora / openSUSE
sudo rpm -i ketharune-0.3.0-1.x86_64.rpm

# AppImage
chmod +x ketharune_0.3.0_amd64.AppImage && ./ketharune_0.3.0_amd64.AppImage
```

### Android (8.0+, signed release APKs)

- `ketharune-0.3.0-arm64-v8a.apk` (recommended for most modern phones & tablets)
- `ketharune-0.3.0-armeabi-v7a.apk` (32-bit ARMv7 devices)
- `ketharune-0.3.0-x86_64.apk` / `ketharune-0.3.0-x86.apk` (x86 tablets and emulators)
- `ketharune-0.3.0-universal.apk` (universal all-ABI APK)

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl + ,` | Open / close settings from any view |
| `Ctrl + K` | Command palette (commands, workspaces, templates) |
| `Ctrl + O` | Quick note switcher & instant creation |
| `Ctrl + S` | Save project |
| `Ctrl + Z` / `Ctrl + Shift + Z` | Undo / Redo (Editor, Canvas, Artboard, Mind Map) |
| `Ctrl + Shift + F` | Find and replace across the whole project |
| `Ctrl + F` / `Ctrl + H` | Find / replace in current document or Canvas |
| `Ctrl + Shift + N` | Scratchpad |
| `Ctrl + B` / `Ctrl + I` | Bold / italic |
| `[[` / `/` | Wiki-link autocomplete / Slash commands |
| `F2` | Rename file (with extension) or Canvas card/file/link |
| `Shift + 2` / `Shift + 1` | Zoom to selection / Fit all on Infinite Canvas |
| `H` / `Z` | Hand (pan) / Zoom tools (Artboard & Graph) |
| `Alt + ← / →` | Back / forward in document history |
| `Ctrl + Enter` | Execute SQL query |
| `F11` / `Esc` | Enter / exit focus mode |
| `Ctrl + /` | Full keyboard shortcuts list |

## Data Locations

- Windows: `%APPDATA%\dev.ketharune.desk\projects`
- Linux: `~/.local/share/dev.ketharune.desk/projects`
- Portable mode: `KetharuneData` next to the portable executable (when `portable.txt` is present)
- Settings: `localStorage['ketharune.settings']`
- Uploaded music: `IndexedDB` inside WebView

## Tech Stack

- **Frontend:** React 18, TypeScript 5.8, Vite 6, Tailwind CSS 3, Zustand, Lucide Icons, modular OOP core (`src/core/`)
- **Backend & Native Engine:** Rust, x86_64 AVX2/SSE4.2 inline assembly (24 SIMD kernels), Tauri 2, SQLite 3 (`rusqlite`), `reqwest` (`rustls-tls`), `zip`, `flate2`, `zstd`, `printpdf`
- **Platforms:** Windows (WebView2), Linux (WebKitGTK 4.1), Android (WebView)

## Building from Source

Requirements: Node.js 18+, Rust 1.82+, and Cargo ([rustup.rs](https://rustup.rs/)). On Linux you also need `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `libssl-dev`, and `libgtk-3-dev`. For Android: Android SDK and NDK 27.

On Windows you can run [install-and-run.bat](install-and-run.bat) or build manually:

```bash
npm install
npm run dev       # frontend in browser
npm run tauri dev # full desktop app
```

Verification:

```bash
npx tsc --noEmit
npm test
cd src-tauri && cargo test --lib
```

Release bundles:

```bash
npx tauri build --bundles msi,nsis      # Windows
npx tauri build --bundles deb,rpm,appimage # Linux
npx tauri icon "public/Ketharune icon.png" # regenerate icons
```

## Contributing

Workflow and quality checks are documented in [CONTRIBUTING.md](CONTRIBUTING.md). Bug reports and feature suggestions belong in [GitHub Issues](https://github.com/Vestevi/Ketharune/issues).

## Author & License

Author & copyright holder: [Vestevi](https://github.com/Vestevi)  
License: [GNU GPLv3](LICENSE) — © 2026 Vestevi  
Third-party open-source notices: [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)
