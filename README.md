# Ketharune

**English** | [Русский](README.ru.md) | [Español](docs/readme/README.es.md) | [Français](docs/readme/README.fr.md) | [Deutsch](docs/readme/README.de.md) | [Português](docs/readme/README.pt.md) | [Italiano](docs/readme/README.it.md) | [العربية](docs/readme/README.ar.md) | [हिन्दी](docs/readme/README.hi.md) | [Bahasa Indonesia](docs/readme/README.id.md) | [Türkçe](docs/readme/README.tr.md) | [Tiếng Việt](docs/readme/README.vi.md) | [日本語](docs/readme/README.ja.md) | [中文](docs/readme/README.zh.md) | [한국어](docs/readme/README.ko.md) | [Հայերեն](docs/readme/README.hy.md) | [Қазақша](docs/readme/README.kk.md) | [Українська](docs/readme/README.uk.md) | [Беларуская](docs/readme/README.be.md) | [Oʻzbekcha](docs/readme/README.uz.md) | [Azərbaycanca](docs/readme/README.az.md) | [Кыргызча](docs/readme/README.ky.md) | [Тоҷикӣ](docs/readme/README.tg.md) | [Türkmençe](docs/readme/README.tk.md) | [Română](docs/readme/README.ro.md) | [ქართული](docs/readme/README.ka.md)

![Ketharune](public/Ketharune%20icon.png)

Ketharune is a local-first desktop and mobile workspace for writers, screenwriters, researchers, and worldbuilders.

All projects, settings, and audio files stay strictly on your computer or phone. No cloud, no subscriptions, and no telemetry.

Version: **v0.2.5** | License: **GPL-3.0** | Author: **Vestevi**

## What’s New in v0.2.5

- **Themed Right-Click Context Menus Everywhere** — context-aware menus and submenus across Binder, Editor, Document Tabs, Graphic Artboard (canvas & layers), Infinite Canvas, Corkboard, Outline, Database, Mind Map, Timeline, Graph, Inspector, TitleBar, and Welcome screen, styled for every theme and **Crystal Glass**.
- **Zero-Freeze Graphic Artboard Studio** — eliminated WebView2 freezes even on 4K canvases and low-RAM systems via an off-thread binary loopback DataPipe and asynchronous idle PNG persistence.
- **Hand / Pan Tool, Effortless Zoom & 1:1 Pixel-Accurate Brush** — added **Hand (`H`)** and **Zoom (`Z`)** tools, cursor-anchored direct Mouse Wheel zoom (`5%–3200%`), bottom zoom slider with presets & Pixel Grid, fixed Flexbox horizontal squash at high zoom, and exact 1:1 pixel-accurate `1 px` / Pixel brush drawing with zero smoothing lag.
- **Rust + x86_64 AVX2/SSE4.2 Assembler Engine (24 ASM Kernels)** — fused single-pass AVX2 color-grading matrix, Q16 vertical blur, radial vignette, dirty bounding-box scanner, 2D/3D graph physics, zero-allocation case-insensitive search, UTF-8 text metrics, hardware CRC32C diffing & autosave dirty-skip, and binary loopback DataPipe for 4K filters and graph simulation.
- **Modular OOP Core & 26-Language Sync** — refactored core architecture (`src/core/` managers & registries) for faster iteration and stability, with 100% localized new controls across all 26 languages.

## What's Inside

- **Editor** — document tabs, split view (`Edit / Split / Read`), slash commands (`/`), wiki links (`[[...]]`), document embeds (`![[...]]`), callouts, toggles, tables, footnotes, checkboxes, smart typography, case conversion, revision mode, heading outline, split at cursor, daily notes, typewriter mode, focus mode, and printing.
- **Spellcheck & Grammar** — offline grammar and spelling engine with multi-variant suggestions, wrong-layout detection, paronyms, proofreading profiles, optional Russian `ё` restoration, personal dictionary, and project term whitelist.
- **Corkboard** — drag-and-drop scene cards with colors, statuses, tags, filters, and synopses.
- **Outline** — manuscript tree, smart collections, object types, and custom properties.
- **Timeline** — event chronology and story arcs with templates (Three-Act Structure, Hero's Journey, Kishōtenketsu).
- **Research** — database of characters, locations, items, sources, and notes with citation formatting (GOST, APA, MLA, Chicago, BibTeX).
- **Mind Map** — associative idea maps with colors, undo/redo history, and export.
- **Universal Files & Visible Extensions** — **create files of any format and extension** (20 format categories, 320+ built-in extensions plus arbitrary custom extensions) with bidirectional auto-detection (picking a format auto-selects its optimal extension for quality and universal compatibility; picking/typing any extension auto-detects its format) and genuine spec-valid binary starters (`.docx`, `.xlsx`, `.pptx`, `.odt`, `.epub`, `.pdf`, `.png`, `.jpg`, `.webp`, `.gif`, `.bmp`, `.ico`, `.wav`, `.mp3`, `.mp4`, `.zip`, `.sqlite`). **Read any file right inside Ketharune**: images/SVG (zoom & rotate), audio/video (speed control), PDF, Office & E-Books (`.docx`/`.odt`/`.pptx`/`.epub`/`.fb2`/`.rtf`), spreadsheets (`.xlsx`/`.ods`), SQLite databases, archives (`.zip`/`.jar`/`.apk`/`.cbz`), fonts (live specimen preview), code/JSON/CSV/HTML, plus UTF-8 text / magic-byte signature / Hex & ASCII dump / printable strings for arbitrary unknown binaries. Visible extensions appear cleanly across the Binder, tabs, editor, Corkboard, Outline, and Inspector, with OS drag-and-drop import.
- **2D / 3D Knowledge Graph** — high-speed graph for thousands of nodes (spatial hash grid), **Vault Mode vs Full Ketharune Mode** toggle (preserving imported Markdown-vault link semantics and coordinates), Hand/Pan tool (`H`, `Space`, `Alt+Drag`, or Right-drag) so you never accidentally drag nodes, zero-overlap 2D layouts with structural dependency hierarchy roles (`Root / Hub / Bridge / Branch / Leaf / Isolated`) and ring/tier/cluster backdrops, dedicated multi-planet system (unlimited planets and rings, presets, folder/document planet cores, per-node zone assignment), clustered, force, radial, and hierarchical layouts, marquee box selection (`Shift + Drag`), group dragging with undo/redo, directional arrows, 3D camera presets, 3D mouse-drag invert toggle, PageRank, centrality metrics, shortest path, and SVG / PNG / JSON export.
- **Database & SQL** — built-in SQLite 3, visual schema designer, SQL query console, four views (`Table`, `Kanban`, `Cards`, `Summary`), filters, sorting, and CSV export.
- **Analytics** — readability scores, text complexity, dialogue ratio, repetitions, pacing, writing session stats, and streaks.
- **Interactive App Tutorial** — built-in 39-step guide across 9 modules with live TOC search covering every feature of Ketharune.
- **Writing Academy** — personalized course builder (role, format, depth): 38 modules (24 core + 14 format), 170 lessons, 85 glossary terms, 42 curated quiz questions (plus dynamic terminology exams with targeted remediation), and 44 practical exercises with instant local deterministic grading. Accessible from the home screen by default, with an optional toggle inside projects.
- **Music & Ambient Player** — bundled Lofi Hip Hop playlist (50 tracks), three 10-minute ambient recordings (rain, cafe, fireplace), deep focus noise, and typewriter sounds. Upload your own music (MP3, WAV, OGG, FLAC, M4A), favorites, custom playlists, Up Next queue, ±10s seek, 3-band EQ presets, sleep timer with fade-out, percentage volume, and a draggable floating window.
- **Local AI Co-Author (optional)** — connects to local Ollama (auto-detected on startup), LM Studio, OpenAI, OpenRouter, Groq, or any OpenAI-compatible API. The project context sent to the model can be viewed and edited manually.

## Appearance & Fonts

- **Crystal Glass UI mode** — optional optical frosted-glass interface across all 5 designs and 3 themes with adjustable depth/blur (25–100%), 5 crystal tints (`Auto`, `Crystal`, `Aurora`, `Warm`, `Prism`), specular rims, and subtle pointer-reactive caustic highlights.
- 5 distinct UI layouts (Classic, Minimal, Book Studio, Zen Focus, Cyber Cockpit) with different structures, windows, and player designs.
- 3 themes (light, dark, sepia) and 20 color presets.
- Independent font settings for UI text, headings, and monospace numbers/code — separate from your writing font.
- 255+ editor fonts (201 bundled offline plus classic system fonts), gallery with search, categories, favorites, and custom system font entry.
- Background textures, custom background image with blur, customizable radii, shadows, borders, UI scale (80–140%), density, custom CSS, saved appearance profiles, and JSON import/export.

## Languages (26)

Interface, backend messages, templates, and the Writing Academy are translated into 26 languages:

- Русский, English, Español, Français, Deutsch, Português, Italiano, العربية (RTL), हिन्दी, Bahasa Indonesia, Türkçe, Tiếng Việt, 日本語, 中文, 한국어.
- Հայերեն, Қазақша, Українська, Беларуская, Oʻzbekcha, Azərbaycanca, Кыргызча, Тоҷикӣ, Türkmençe, Română, ქართული.

## Export & Import

- **Export:** DOCX, PDF, EPUB, HTML, Markdown, Fountain, ODT, RTF, LaTeX, FDX (`.fdx`), manuscript archive (`.scriv`), plus CSV, OPML 2.0, SVG, PNG, and JSON for maps, graph, and database.
- **Import:** any file type/extension via Binder or drag-and-drop, Markdown folders (preserving all extensions, binary assets, `.canvas`, and graph coordinates), manuscript archives (`.scriv`), `.json`, `.txt`, `.md`.

## Installation

Prebuilt `v0.2.5` binaries are published on [GitHub Releases](https://github.com/Vestevi/Ketharune/releases). Integrity checksums are in [SHA256SUMS.txt](SHA256SUMS.txt).

### Windows (10 / 11, x64)

| Option | File | Notes |
|---|---|---|
| Installer (NSIS) | `Ketharune-setup.exe` | Language selection and existing-version detection |
| Installer (MSI) | `Ketharune_0.2.5_x64_en-US.msi` | Standard Windows Installer package |
| Portable | `Ketharune portable windows v0.2.5.zip` | No install required; `portable.txt` stores data in `KetharuneData` next to the exe |

### Linux (x64)

Packages are built by [linux-build.yml](.github/workflows/linux-build.yml):

```bash
# Ubuntu / Debian
sudo dpkg -i ketharune_0.2.5_amd64.deb

# Fedora / openSUSE
sudo rpm -i ketharune-0.2.5-1.x86_64.rpm

# AppImage
chmod +x ketharune_0.2.5_amd64.AppImage && ./ketharune_0.2.5_amd64.AppImage
```

### Android (8.0+, signed release APKs)

- `ketharune-0.2.5-arm64-v8a.apk` (most modern devices)
- `ketharune-0.2.5-armeabi-v7a.apk` (ARMv7)
- `ketharune-0.2.5-x86_64.apk` / `ketharune-0.2.5-x86.apk` (x86 tablets and emulators)
- `ketharune-0.2.5-universal.apk` (universal APK)

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl + ,` | Open / close settings from any view |
| `Ctrl + K` | Command palette (commands, workspaces, templates) |
| `Ctrl + O` | Quick note switcher & instant creation |
| `Ctrl + S` | Save project |
| `Ctrl + Shift + F` | Find and replace across the whole project |
| `Ctrl + F` / `Ctrl + H` | Find / replace in current document |
| `Ctrl + Shift + N` | Scratchpad |
| `Ctrl + B` / `Ctrl + I` | Bold / italic |
| `[[` | Wiki-link autocomplete |
| `/` | Slash commands in editor |
| `Alt + ← / →` | Back / forward in document history |
| `Ctrl + Enter` | Execute SQL query |
| `F11` / `Esc` | Enter / exit focus mode |
| `Ctrl + /` | Keyboard shortcuts list |

## Data Locations

- Windows: `%APPDATA%\dev.ketharune.desk\projects`
- Linux: `~/.local/share/dev.ketharune.desk/projects`
- Portable mode: `KetharuneData` next to `Ketharune.exe` (when `portable.txt` is present)
- Settings: `localStorage['ketharune.settings']`
- Uploaded music: `IndexedDB` inside WebView

## Tech Stack

- Frontend: React 18, TypeScript 5.8, Vite 6, Tailwind CSS 3, Zustand, Lucide Icons
- Backend: Rust, Tauri 2, SQLite 3 (`rusqlite`), `reqwest` (`rustls-tls`), `zip`, `printpdf`
- Platforms: Windows (WebView2), Linux (WebKitGTK 4.1), Android (WebView)

## Building from Source

Requirements: Node.js 18+, Rust 1.82+, and Cargo ([rustup.rs](https://rustup.rs/)). On Linux you also need `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `libssl-dev`, and `libgtk-3-dev`. For Android: Android SDK and NDK 27.

On Windows you can run [install-and-run.bat](install-and-run.bat) or run the commands manually:

```bash
npm install
npm run dev       # frontend in browser
npm run tauri dev # full desktop app
```

Checks:

```bash
npx tsc --noEmit
npm test
cd src-tauri && cargo test
```

Release builds:

```bash
npx tauri build --bundles msi,nsis      # Windows
npx tauri build --bundles deb,rpm,appimage # Linux
npx tauri icon "public/Ketharune icon.png" # regenerate icons
```

## Contributing

Workflow and checks are described in [CONTRIBUTING.md](CONTRIBUTING.md). Bug reports and feature ideas belong in [GitHub Issues](https://github.com/Vestevi/Ketharune/issues).

## Author & License

Author & copyright holder: [Vestevi](https://github.com/Vestevi)  
License: [GNU GPLv3](LICENSE) — © 2026 Vestevi  
Third-party open-source notices: [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)
