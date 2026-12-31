# Ketharune

[English](../../README.md) | [Русский](../../README.ru.md) | [Español](README.es.md) | [Français](README.fr.md) | **Deutsch** | [Português](README.pt.md) | [Italiano](README.it.md) | [العربية](README.ar.md) | [हिन्दी](README.hi.md) | [Bahasa Indonesia](README.id.md) | [Türkçe](README.tr.md) | [Tiếng Việt](README.vi.md) | [日本語](README.ja.md) | [中文](README.zh.md) | [한국어](README.ko.md) | [Հայերեն](README.hy.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [Oʻzbekcha](README.uz.md) | [Azərbaycanca](README.az.md) | [Кыргызча](README.ky.md) | [Тоҷикӣ](README.tg.md) | [Türkmençe](README.tk.md) | [Română](README.ro.md) | [ქართული](README.ka.md)

![Ketharune](../../public/Ketharune%20icon.png)

Ketharune ist ein lokaler Desktop- und mobiler Arbeitsbereich für Autoren, Drehbuchautoren, Forscher und Weltgestalter.

Alle Projekte, Einstellungen und Audiodateien bleiben ausschließlich auf Ihrem Computer oder Telefon. Keine Cloud, keine Abonnements und keine Telemetrie.

Version: **v0.3.5** | Lizenz: **GPL-3.0** | Autor: **Vestevi**

## Neu in v0.3.5

- **Karten-Beziehungsnetze & Studio „Verknüpfungsschema“ (`1:N`, `1:1`, `N:1`, `N:M`)** — verknüpfen Sie Szenenkarten auf der Pinnwand mit voller Kardinalität und automatischer Vereinigung transitiver Netzwerke, sauberen orthogonalen Verbindungslinien (standardmäßig bei Hover), magnetischen Anschlüssen und einer eigenen 4. Pinnwand-Ansicht mit Vektor-Zoom und Auto-Layout.
- **Interaktives SQLite-ER-Diagramm & visuelle Fremdschlüssel** — ordnen Sie Tabellen frei auf einer zoombaren ER-Fläche (`Ctrl+Mausrad`, Einpassen, Layout je Datenbank gespeichert) und ziehen Sie Spalten-Ports zu einer anderen Tabelle für echte `FOREIGN KEY`-Constraints (`1:N` / `1:1`, `ON DELETE` / `ON UPDATE`).
- **Eigene Projekt-Labels überall** — erstellen Sie beliebig viele farbige Labels mit eigenem Namen für Inspektor, Manuskriptbaum (inkl. Stapelbearbeitung), Pinnwand, Gliederung, Datenbank und 2D/3D-Graph.
- **Gestochen scharfe Vektor-Typografie & flüssiges 120-FPS-Canvas (`.canvas`)** — GPU-Unschärfe auf Karten und Canvas beseitigt; flüssiges 120-FPS-Verschieben mit magnetischen Ausrichtungslinien, Doppelklick auf freien Hintergrund für neue Notizen, Umbenennen (`F2`) von Karten/Dateien/Links, Auswahl-Zoom (`Shift+2`), einklappbare Minimap, vollständiges Undo/Redo und optimierter Hell/Dunkel-Kontrast.
- **Rust + AVX2/SSE4.2-Engine, saubere Exporte & Android-Härtung** — unnötige 64-MB-Pufferkopien bei 4K-Compositing & Mehrkern-Blur entfernt, AVX2-Schärfe für transparente Pixel korrigiert + `vzeroupper`, Artboards/Canvas/Binärdateien aus Manuskriptexporten (DOCX/PDF/EPUB/RTF/ODT/HTML/FDX) ausgeschlossen, ZIP-Größenlimit gegen Zip-Bomben, Android-Loopback-Sicherheitskonfiguration und auf **45 Schritte** erweitertes Tutorial.

## Was ist drin?

- **Editor** – Dokumentregisterkarten, geteilte Ansicht (`Edit / Split / Read`), Schrägstrichbefehle (`/`), Wiki-Links (`[[...]]`), Dokumenteinbettungen (`![[...]]`), Beschriftungen, Umschalter, Tabellen, Fußnoten, Kontrollkästchen, intelligente Typografie, Groß-/Kleinschreibungsumwandlung, Überarbeitungsmodus, Überschriftengliederung, Teilung am Cursor, tägliche Notizen, Schreibmaschinenmodus, Fokusmodus und Drucken.
- **Rechtschreibprüfung und Grammatik** – Offline-Grammatik- und Rechtschreib-Engine mit Vorschlägen für mehrere Varianten, Erkennung falscher Layouts, Paronymen, Korrekturleseprofilen, optionaler Russisch `ё`-Wiederherstellung, persönlichem Wörterbuch und Whitelist für Projektbegriffe.
- **Pinnwand** – Drag-and-Drop-Szenenkarten mit Farben, Status, Tags, Filtern und Zusammenfassungen.
- **Gliederung** – Manuskriptbaum, intelligente Sammlungen, Objekttypen und benutzerdefinierte Eigenschaften.
- **Zeitleiste** – Ereignischronologie und Handlungsstränge mit Vorlagen (Drei-Akt-Struktur, Heldenreise, Kishōtenketsu).
- **Recherche** – Datenbank mit Charakteren, Orten, Elementen, Quellen und Notizen mit Zitatformatierung (GOST, APA, MLA, Chicago, BibTeX).
- **Mind Map** – assoziative Ideenkarten mit Farben, Rückgängig-/Wiederholen-Verlauf und Export.
- **Universelle Dateien und sichtbare Erweiterungen** – **Erstellen Sie Dateien in jedem Format und jeder Erweiterung** (20 Formatkategorien, über 320 integrierte Erweiterungen plus beliebige benutzerdefinierte Erweiterungen) mit bidirektionaler automatischer Erkennung (bei der Auswahl eines Formats wird automatisch die optimale Erweiterung für Qualität und universelle Kompatibilität ausgewählt; bei Auswahl/Eingabe einer beliebigen Erweiterung wird deren Format automatisch erkannt) und echten spezifikationsgültigen Binärstartern (`.docx`, `.xlsx`, `.pptx`, `.odt`, `.epub`, `.pdf`, `.png`, `.jpg`, `.webp`, `.gif`, `.bmp`, `.ico`, `.wav`, `.mp3`, `.mp4`, `.zip`, `.sqlite`). **Lesen Sie jede Datei direkt in Ketharune**: Bilder/SVG (Zoom & Drehen), Audio/Video (Geschwindigkeitssteuerung), PDF, Office & E-Books (`.docx`/`.odt`/`.pptx`/`.epub`/`.fb2`/`.rtf`), Tabellen (`.xlsx`/`.ods`), SQLite-Datenbanken, Archive (`.zip`/`.jar`/`.apk`/`.cbz`), Schriftarten (Live-Beispielvorschau), Code/JSON/CSV/HTML sowie UTF-8-Text/Magic-Byte-Signatur/Hex- und ASCII-Dump/druckbare Zeichenfolgen für beliebige unbekannte Binärdateien. Sichtbare Erweiterungen werden im Ordner, in den Registerkarten, im Editor, im Corkboard, in der Gliederung und im Inspektor sauber angezeigt und können per Drag-and-Drop in das Betriebssystem importiert werden.
- **2D-/3D-Knowledge-Graph** – Hochgeschwindigkeitsdiagramm für Tausende von Knoten (räumliches Hash-Gitter), Umschalten zwischen **Vault-Modus und vollständigem Ketharune-Modus** (unter Beibehaltung importierter Markdown-Vault-Linksemantik und -Koordinaten), Hand-/Schwenkwerkzeug (`H`, `Space`, `Alt+Drag` oder Rechts-Ziehen), damit Sie nie versehentlich Knoten ziehen, 2D-Layouts ohne Überlappung mit struktureller Abhängigkeit Hierarchierollen (`Root / Hub / Bridge / Branch / Leaf / Isolated`) und Ring-/Tier-/Cluster-Hintergründe, dediziertes Multi-Planeten-System (unbegrenzte Planeten und Ringe, Voreinstellungen, Ordner-/Dokument-Planetenkerne, Zonenzuweisung pro Knoten), Cluster-, Kraft-, Radial- und hierarchische Layouts, Auswahl von Auswahlfeldern (`Shift + Drag`), Gruppenziehen mit Rückgängig/Wiederherstellen, Richtungspfeile, 3D-Kameravoreinstellungen, 3D-Maus-Ziehenumkehrung Umschalten, PageRank, Zentralitätsmetriken, kürzester Pfad und SVG-/PNG-/JSON-Export.
- **Datenbank und SQL** – integriertes SQLite 3, visueller Schema-Designer, SQL-Abfragekonsole, vier Ansichten (`Table`, `Kanban`, `Cards`, `Summary`), Filter, Sortierung und CSV-Export.
- **Analysen** – Lesbarkeitswerte, Textkomplexität, Dialogverhältnis, Wiederholungen, Tempo, Schreibsitzungsstatistiken und Streaks.
- **Interaktives App-Tutorial** – integrierte 45-Schritte-Anleitung in 9 Modulen mit Live-Inhaltsverzeichnissuche, die alle Funktionen von Ketharune abdeckt.
- **Writing Academy** – personalisierter Kursersteller (Rolle, Format, Tiefe): 38 Module (24 Kernmodule + 14 Formate), 170 Lektionen, 85 Glossarbegriffe, 42 kuratierte Quizfragen (plus dynamische Terminologieprüfungen mit gezielter Korrektur) und 44 praktische Übungen mit sofortiger lokaler deterministischer Bewertung. Standardmäßig über den Startbildschirm zugänglich, mit optionaler Umschaltmöglichkeit innerhalb von Projekten.
- **Musik- und Ambient-Player** – gebündelte Lofi-Hip-Hop-Playlist (50 Titel), drei 10-minütige Ambient-Aufnahmen (Regen, Café, Kamin), Deep-Focus-Rauschen und Schreibmaschinengeräusche. Laden Sie Ihre eigene Musik (MP3, WAV, OGG, FLAC, M4A), Favoriten, benutzerdefinierte Wiedergabelisten, Up Next-Warteschlange, ±10-Sekunden-Suche, 3-Band-EQ-Voreinstellungen, Sleep-Timer mit Ausblendung, prozentuale Lautstärke und ein verschiebbares schwebendes Fenster hoch.
- **Lokaler KI-Co-Autor (optional)** – stellt eine Verbindung zu lokalem Ollama (wird beim Start automatisch erkannt), LM Studio, OpenAI, OpenRouter, Groq oder einer beliebigen OpenAI-kompatiblen API her. Der an das Modell gesendete Projektkontext kann manuell angezeigt und bearbeitet werden.

## Aussehen und Schriftarten

- **Crystal Glass UI-Modus** – optionale optische Milchglasoberfläche für alle 5 Designs und 3 Themen mit einstellbarer Tiefe/Unschärfe (25–100 %), 5 Brechungstönen (`Auto`, `Crystal`, `Aurora`, `Warm`, `Prism`), Spiegelrändern und subtilen, auf den Zeiger reagierenden optischen Glanzlichtern.
- 5 verschiedene UI-Layouts (Klassisch, Minimal, Book Studio, Zen Focus, Cyber ​​Cockpit) mit unterschiedlichen Strukturen, Fenstern und Player-Designs.
- 3 Themen (hell, dunkel, Sepia) und 20 Farbvoreinstellungen.
- Unabhängige Schriftarteinstellungen für UI-Text, Überschriften und Monospace-Zahlen/Code – getrennt von Ihrer Schreibschrift.
- Über 255 Editor-Schriftarten (201 offline gebündelt plus klassische Systemschriftarten), Galerie mit Suche, Kategorien, Favoriten und benutzerdefinierter Eingabe von Systemschriftarten.
- Hintergrundtexturen, benutzerdefiniertes Hintergrundbild mit Unschärfe, anpassbare Radien, Schatten, Ränder, UI-Skalierung (80–140 %), Dichte, benutzerdefiniertes CSS, gespeicherte Darstellungsprofile und JSON-Import/Export.

## Sprachen (26)

Benutzeroberfläche, Backend-Nachrichten, Vorlagen und die Writing Academy sind in 26 Sprachen übersetzt:

- Русский, English, Español, Français, Deutsch, Português, Italiano, العربية (RTL), हिन्दी, Bahasa Indonesia, Türkçe, Tiếng Việt, 日本語, 中文, 한국어.
- Հայերեն, Қазақша, Українська, Беларуская, Oʻzbekcha, Azərbaycanca, Кыргызча, Тоҷикӣ, Türkmençe, Română, ქართული.

## Exportieren und Importieren

- **Exportieren:** DOCX, PDF, EPUB, HTML, Markdown, Fountain, ODT, RTF, LaTeX, FDX (`.fdx`), Manuskriptarchiv (`.scriv`), plus CSV, OPML 2.0, SVG, PNG und JSON für Karten, Grafiken und Datenbank.
- **Importieren:** jeder Dateityp/jede Dateierweiterung über Binder oder Drag-and-Drop, Markdown-Ordner (unter Beibehaltung aller Erweiterungen, binären Assets, `.canvas` und Diagrammkoordinaten), Manuskriptarchive (`.scriv`), `.json`, `.txt`, `.md`.

## Installation

Vorgefertigte `v0.3.5`-Binärdateien werden auf [GitHub Releases](https://github.com/Vestevi/Ketharune/releases) veröffentlicht. Integritätsprüfsummen befinden sich in [SHA256SUMS.txt](../../SHA256SUMS.txt).

### Windows (10/11, x64)

| Option | Datei | Notizen |
|---|---|---|
| Installationsprogramm (NSIS) | `Ketharune-setup.exe` | Sprachauswahl und Erkennung vorhandener Versionen |
| Installationsprogramm (MSI) | `Ketharune_0.3.5_x64_en-US.msi` | Standard-Windows-Installer-Paket |
| Portabel | `Ketharune portable windows v0.3.5.zip` | Keine Installation erforderlich; `portable.txt` speichert Daten in `KetharuneData` neben der Exe |

### Linux (x64)

Pakete werden von [linux-build.yml](../../.github/workflows/linux-build.yml) erstellt:

```bash
# Ubuntu / Debian
sudo dpkg -i ketharune_0.3.5_amd64.deb

# Fedora / openSUSE
sudo rpm -i ketharune-0.3.5-1.x86_64.rpm

# AppImage
chmod +x ketharune_0.3.5_amd64.AppImage && ./ketharune_0.3.5_amd64.AppImage
```

### Android (8.0+, signierte Release-APKs)

- `ketharune-0.3.5-arm64-v8a.apk` (die meisten modernen Geräte)
- `ketharune-0.3.5-armeabi-v7a.apk` (ARMv7)
- `ketharune-0.3.5-x86_64.apk` / `ketharune-0.3.5-x86.apk` (x86-Tablets und Emulatoren)
- `ketharune-0.3.5-universal.apk` (universelle APK)

## Tastaturkürzel

| Abkürzung | Aktion |
|---|---|
| `Ctrl + ,` | Einstellungen aus jeder Ansicht öffnen/schließen |
| `Ctrl + K` | Befehlspalette |
| `Ctrl + S` | Projekt speichern |
| `Ctrl + Shift + F` | Suchen und Ersetzen im gesamten Projekt |
| `Ctrl + F` / `Ctrl + H` | Im aktuellen Dokument suchen/ersetzen |
| `Ctrl + Shift + N` | Notizblock |
| `Ctrl + B` / `Ctrl + I` | Fett / kursiv |
| `[[` | Automatische Vervollständigung von Wiki-Links |
| `/` | Slash-Befehle im Editor |
| `Alt + ← / →` | Zurück/vorwärts im Dokumentverlauf |
| `Ctrl + Enter` | SQL-Abfrage ausführen |
| `F11` / `Esc` | Fokusmodus aufrufen/beenden |
| `Ctrl + /` | Liste der Tastaturkürzel |

## Datenspeicherorte

- Windows: `%APPDATA%\dev.ketharune.desk\projects`
- Linux: `~/.local/share/dev.ketharune.desk/projects`
- Tragbarer Modus: `KetharuneData` neben `Ketharune.exe` (wenn `portable.txt` vorhanden ist)
- Einstellungen: `localStorage['ketharune.settings']`
- Hochgeladene Musik: `IndexedDB` in WebView

## Tech-Stack

- Frontend: React 18, TypeScript 5.8, Vite 6, Tailwind CSS 3, Zustand, Lucide Icons
- Backend: Rust, Tauri 2, SQLite 3 (`rusqlite`), `reqwest` (`rustls-tls`), `zip`, `printpdf`
- Plattformen: Windows (WebView2), Linux (WebKitGTK 4.1), Android (WebView)

## Bauen aus der Quelle

Anforderungen: Node.js 18+, Rust 1.82+ und Cargo ([rustup.rs](https://rustup.rs/)). Unter Linux benötigen Sie außerdem `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `libssl-dev` und `libgtk-3-dev`. Für Android: Android SDK und NDK 27.

Unter Windows können Sie [install-and-run.bat](../../install-and-run.bat) ausführen oder die Befehle manuell ausführen:

```bash
npm install
npm run dev       # frontend in browser
npm run tauri dev # full desktop app
```

Kontrollen:

```bash
npx tsc --noEmit
npm test
cd src-tauri && cargo test
```

Release-Builds:

```bash
npx tauri build --bundles msi,nsis      # Windows
npx tauri build --bundles deb,rpm,appimage # Linux
npx tauri icon "public/Ketharune icon.png" # regenerate icons
```

## Mitwirken

Arbeitsabläufe und Prüfungen werden in [CONTRIBUTING.md](../../CONTRIBUTING.md) beschrieben. Fehlerberichte und Feature-Ideen gehören in [GitHub Issues](https://github.com/Vestevi/Ketharune/issues).

## Autor & Lizenz

Autor: [Vestevi](https://github.com/Vestevi)  
Lizenz: [GNU GPLv3](../../LICENSE) — © 2026 Vestevi
