# Third-Party Licenses & Notices

**Ketharune** is created, authored, and solely owned by **Vestevi** and is licensed under the **GNU General Public License v3.0 (`GPL-3.0-only`)**. See [LICENSE](./LICENSE) for the full text.

Ketharune incorporates the open-source libraries, runtime components, and open-licensed fonts listed below. All third-party components remain the property of their respective copyright holders under their original permissive or copyleft open-source licenses, all of which are compatible with distribution under GNU GPLv3.

---

## 1. Frontend & JavaScript Dependencies

| Package | License |
|---|---|
| React & ReactDOM | MIT |
| Zustand | MIT |
| Lucide React Icons | ISC |
| Tauri JS API & Dialog Plugin (`@tauri-apps/api`, `@tauri-apps/plugin-dialog`) | Apache-2.0 OR MIT |
| `@valueerror/ltjs-core` & `@valueerror/ltjs-lang-ru` (offline proofreading rules based on LanguageTool) | GPL-3.0-or-later |
| Vite, TypeScript, Tailwind CSS, PostCSS, Autoprefixer (build tooling) | MIT / Apache-2.0 |

---

## 2. Rust Backend Crates

| Crate | License |
|---|---|
| `tauri`, `tauri-build`, `tauri-plugin-dialog` | Apache-2.0 OR MIT |
| `serde`, `serde_json` | MIT OR Apache-2.0 |
| `rusqlite` (bundled SQLite 3 — Public Domain) | MIT |
| `reqwest` (with `rustls-tls` & `webpki-roots`) | MIT OR Apache-2.0 (Mozilla CA bundle: CDLA-Permissive-2.0 / MPL-2.0) |
| `chrono`, `regex`, `zip`, `printpdf` | MIT / Apache-2.0 |

All transitive Cargo dependencies are licensed under GPLv3-compatible open-source licenses (`MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `ISC`, `Zlib`, `MPL-2.0`, `Unicode-3.0`, `CC0-1.0`, `Unlicense`, `BSL-1.0`, `CDLA-Permissive-2.0`).

---

## 3. Bundled Typography (Open-Source Fonts)

The bundled `.woff2` typefaces in `src/assets/fonts/` originate from Google Fonts and are redistributed unmodified under their original open-source font licenses:

- **SIL Open Font License 1.1 (OFL-1.1)** — applies to the majority of bundled typefaces (including *Inter*, *Manrope*, *Onest*, *Literata*, *Lora*, *PT Serif*, *PT Sans*, *PT Mono*, *Noto* family, *Fira* family, *IBM Plex* family, *Source* family, *Cormorant*, *EB Garamond*, *Playfair Display*, *JetBrains Mono*, *Cascadia*, *Vollkorn*, *Alegreya*, *Spectral*, *Newsreader*, *Montserrat*, *Raleway*, *Rubik*, etc.).
  - Summary: Free to use, bundle, embed, and redistribute with any software (commercial or open-source), provided the fonts themselves are not sold standalone and the OFL notice is preserved.
- **Apache License 2.0** — applies to *Roboto* family, *Open Sans*, *Arimo*, *Cousine*, *Tinos*, and *Droid*-derived families where applicable.
- **Ubuntu Font Licence 1.0 (UFL-1.0)** — applies exclusively to unmodified *Ubuntu*, *Ubuntu Condensed*, and *Ubuntu Mono* font files (Copyright © Canonical Ltd.).
  - Summary: Grants a worldwide, royalty-free, non-exclusive license to use, bundle, and redistribute the unmodified font files alongside software without royalties or claims over the host application. Full license text: <https://ubuntu.com/legal/font-licence>.

---

## 4. Open File Format Interoperability

- **JSON Canvas 1.0 (`.canvas`)** — open file format specification published under the MIT License (<https://jsoncanvas.org/>). Ketharune's Canvas editor, parser, serializer, and graph integration are 100% original implementations written for Ketharune.
- **Markdown (`.md`), Fountain (`.fountain`), OPML 2.0 (`.opml`), OpenDocument (`.odt`), OOXML (`.docx`), EPUB 3 (`.epub`), RTF (`.rtf`), LaTeX (`.tex`), SQLite 3 (`.sqlite`), CSV/TSV, JSON** — open/standard document formats implemented independently.

---

*Copyright © 2026 Vestevi. Ketharune is distributed under GNU GPLv3.*
