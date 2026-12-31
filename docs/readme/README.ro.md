# Ketharune

[English](../../README.md) | [Русский](../../README.ru.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [Italiano](README.it.md) | [العربية](README.ar.md) | [हिन्दी](README.hi.md) | [Bahasa Indonesia](README.id.md) | [Türkçe](README.tr.md) | [Tiếng Việt](README.vi.md) | [日本語](README.ja.md) | [中文](README.zh.md) | [한국어](README.ko.md) | [Հայերեն](README.hy.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [Oʻzbekcha](README.uz.md) | [Azərbaycanca](README.az.md) | [Кыргызча](README.ky.md) | [Тоҷикӣ](README.tg.md) | [Türkmençe](README.tk.md) | **Română** | [ქართული](README.ka.md)

![Ketharune](../../public/Ketharune%20icon.png)

Ketharune este un spațiu de lucru desktop și mobil pentru scriitori, scenariști, cercetători și constructori de lume.

Toate proiectele, setările și fișierele audio rămân strict pe computer sau pe telefon. Fără cloud, fără abonamente și fără telemetrie.

Versiune: **v0.3.5** | Licență: **GPL-3.0** | Autor: **Vestevi**

## Noutăți în v0.3.5

- **Rețele de relații între carduri și Studioul «Diagramă legături» (`1:N`, `1:1`, `N:1`, `N:M`)** — conectează cardurile din Tablou cu toate cardinalitățile și unificare automată a rețelelor tranzitive; linii ortogonale curate la trecerea cursorului, porturi magnetice și a 4-a vedere dedicată cu zoom vectorial și auto-aranjare.
- **Diagramă ER SQLite interactivă și chei străine vizuale** — aranjează tabelele pe o pânză ER cu zoom (`Ctrl+Rotiță`, Încadrează, poziții salvate per bază de date) și trage de la un port de coloană pentru a crea constrângeri `FOREIGN KEY` reale (`1:N` / `1:1`, `ON DELETE` / `ON UPDATE`).
- **Etichete personalizate de proiect peste tot** — creează etichete colorate nelimitate cu orice nume, disponibile în Inspector, Manuscris (inclusiv editare în lot), Tablou, Structură, Bază de date și Graf 2D/3D.
- **Text vectorial clar și Pânză infinită fluidă 120 FPS (`.canvas`)** — eliminată neclaritatea GPU pe carduri și pânze; tragere 120 FPS cu ghidaje magnetice de aliniere, dublu-clic pe fundal pentru notă nouă, redenumire (`F2`) pentru carduri/fișiere/linkuri, zoom pe selecție (`Shift+2`), mini-hartă interactivă, Undo/Redo complet și contrast optimizat pentru teme deschise/închise.
- **Motor Rust + AVX2/SSE4.2, export curat și întărire Android** — eliminate copiile redundante de 64 MB la compunere/estompare 4K, corectată claritatea AVX2 pe pixeli transparenți + `vzeroupper`, exclus JSON-ul brut de artboard/canvas/binar din exporturile manuscrisului (DOCX/PDF/EPUB/RTF/ODT/HTML/FDX), protecție anti zip-bomb, configurare loopback Android și tutorial extins la **45 de pași**.

## Ce este înăuntru

- **Editor** — file de document, vizualizare împărțită (`Edit / Split / Read`), comenzi slash (`/`), link-uri wiki (`[[...]]`), încorporare de document (`![[...]]`), înștiințări, comută, tabele, note de subsol, casete de selectare, tipografie inteligentă, conversie de majuscule, mod de revizuire, contur titlu, împărțire, mod de tipărire cu cursor, focalizare zilnică, note.
- **Verificare ortografică și gramatică** — motor de gramatică și ortografie offline cu sugestii cu mai multe variante, detectarea aspectului greșit, paronime, profiluri de corectare, restaurare opțională `ё` rusă, dicționar personal și listă albă a termenilor de proiect.
- **Corkboard** — trageți și plasați carduri cu scene cu culori, stări, etichete, filtre și rezumate.
- **Contur** — arbore de manuscris, colecții inteligente, tipuri de obiecte și proprietăți personalizate.
- **Cronologie** — cronologia evenimentelor și arcuri de poveste cu șabloane (structură în trei acte, Călătoria eroului, Kishōtenketsu).
- **Cercetare** — bază de date cu caractere, locații, articole, surse și note cu formatare citate (GOST, APA, MLA, Chicago, BibTeX).
- **Hartă mentală** — hărți de idei asociative cu culori, istoric de anulare/refacere și export.
- **Fișiere universale și extensii vizibile** — **creați fișiere de orice format și extensie** (20 de categorii de format, peste 320 de extensii încorporate plus extensii personalizate arbitrare) cu detectare automată bidirecțională (alegerea unui format selectează automat extensia sa optimă pentru calitate și compatibilitate universală; alegerea/tastarea oricărei extensii detectează automat formatul său) și compatibilitatea spec-valid @ 0@@ `.xlsx`, `.pptx`, `.odt`, `.epub`, `.pdf`, `.png`, `.jpg`, `.webp`, `.gif`, `.bmp`, `.ico`, `.wav`, `.mp3`, `.mp3`, `.xlsx`, `.xlsx`, `.xlsx`, `.xlsx`, `.sqlite`). **Citiți orice fișier chiar în Ketharune**: imagini/SVG (mărire și rotire), audio/video (controlul vitezei), PDF, Office și cărți electronice (`.docx`/`.odt`/`.pptx`/`.epub`/`.fb2`/`.rtf`), foi de calcul @@@@), foi de calcul @@@@), baze de date @@`.pptx`@@T2, baze de date arhive (`.zip`/`.jar`/`.apk`/`.cbz`), fonturi (previzualizare specimen live), cod/JSON/CSV/HTML, plus text UTF-8 / semnătură magic-byte / dump hex și ASCII / șiruri imprimabile pentru binare arbitrare necunoscute. Extensiile vizibile apar clar în Binder, file, editor, Corkboard, Outline și Inspector, cu importarea prin glisare și plasare a sistemului de operare.
- **Grafic de cunoștințe 2D / 3D** — grafic de mare viteză pentru mii de noduri (grilă hash spațială), comutare **Mod Vault vs Modul complet Ketharune** (păstrând semantica și coordonatele legăturii Markdown-vault importate), Instrumentul Mână/Pan (`H`, `Space`, `Space`@), așa că nu trageți niciodată din dreapta sau nu accidental Aspecte 2D cu suprapunere zero cu roluri ierarhice de dependență structurală (`Root / Hub / Bridge / Branch / Leaf / Isolated`) și fundaluri de inel/nivel/cluster, sistem multi-planete dedicat (planete și inele nelimitate, presetări, nuclee de planete de foldere/documente, alocare zone per-nod), aranjamente grupate, forțate, radiale și ierarhice, selecție casetă de marcaj (@@, glisare cu săgeată nelimitată) Presetări pentru camere 3D, comutare inversă cu tragerea mouse-ului 3D, PageRank, valori de centralitate, calea cea mai scurtă și export SVG/PNG/JSON.
- **Bază de date și SQL** — SQLite 3 încorporat, proiectant de schemă vizuală, consolă de interogări SQL, patru vizualizări (`Table`, `Kanban`, `Cards`, `Summary`), filtre, sortare și export CSV.
- **Analitice** — scoruri de lizibilitate, complexitatea textului, raportul de dialog, repetări, ritm, scrierea statisticilor sesiunii și strie.
- **Tutorial aplicație interactivă** — ghid încorporat în 45 de pași în 9 module cu căutare live TOC care acoperă fiecare caracteristică a Ketharune.
- **Writing Academy** — generator de cursuri personalizate (rol, format, profunzime): 38 de module (24 de nucleu + 14 format), 170 de lecții, 85 de termeni de glosar, 42 de întrebări tip test (plus examene de terminologie dinamice cu remediere țintită) și 44 de exerciții practice cu notare deterministă locală instantanee. Accesibil din ecranul de start în mod implicit, cu o comutare opțională în interiorul proiectelor.
- **Music & Ambient Player** — listă de redare Lofi Hip Hop (50 de piese), trei înregistrări ambientale de 10 minute (ploaie, cafenea, șemineu), zgomot de focalizare profundă și sunete de mașină de scris. Încărcați-vă propria muzică (MP3, WAV, OGG, FLAC, M4A), favorite, liste de redare personalizate, coadă Up Next, căutare ± 10 s, presetări EQ în 3 benzi, temporizator de repaus cu fade-out, volum procentual și o fereastră plutitoare.
- **Coautor local AI (opțional)** — se conectează la Ollama local (detectat automat la pornire), LM Studio, OpenAI, OpenRouter, Groq sau orice API compatibil OpenAI. Contextul proiectului trimis modelului poate fi vizualizat și editat manual.

## Aspect și fonturi

- **Modul interfață de utilizare Crystal Glass** — interfață opțională opțională din sticlă mată pentru toate cele 5 modele și 3 teme cu adâncime/neclaritate reglabilă (25–100%), 5 nuanțe de refracție (`Auto`, `Crystal`, `Aurora`, `Warm`, `Prism`), evidențieri subpunctuale, evidențieri de punct specular și subactiv.
- 5 layout-uri distincte ale interfeței de utilizare (Classic, Minimal, Book Studio, Zen Focus, Cyber ​​Cockpit) cu diferite structuri, ferestre și design de player.
- 3 teme (luminoasă, întunecată, sepia) și 20 de culori presetate.
- Setări independente de font pentru textul interfeței de utilizare, titlurile și numerele/codurile monospațiu – separate de fontul de scriere.
- Peste 255 de fonturi editor (201 offline plus fonturi clasice de sistem), galerie cu căutare, categorii, favorite și introducere personalizată a fonturilor de sistem.
- Texturi de fundal, imagine de fundal personalizată cu estompare, raze personalizabile, umbre, margini, scară UI (80–140%), densitate, CSS personalizat, profiluri de aspect salvate și import/export JSON.

## Limbi străine (26)

Interfața, mesajele backend, șabloanele și Academia de Scriere sunt traduse în 26 de limbi:

- Русский, English, Español, Français, Deutsch, Português, Italiano, العربية (RTL), हिन्दी, Bahasa Indonesia, Türkçe, Tiếng Việt, 日本語, 中文, 한국어.
- Հայերեն, Қазақша, Українська, Беларуская, Oʻzbekcha, Azərbaycanca, Кыргызча, Тоҷикӣ, Türkmençe, Română, ქართული.

## Export și import

- **Export:** DOCX, PDF, EPUB, HTML, Markdown, Fountain, ODT, RTF, LaTeX, FDX (`.fdx`), arhivă de manuscrise (`.scriv`), plus CSV, OPML 2.0, SVG, PNG și JSON pentru hărți, grafice și baze de date.
- **Import:** orice tip de fișier/extensie prin Binder sau prin glisare și plasare, foldere Markdown (păstrând toate extensiile, activele binare, `.canvas` și coordonatele grafice), arhive de manuscrise (`.scriv`), `.json`, `.txt`, `.md`.

## Instalare

Binarele `v0.3.5` preconstruite sunt publicate pe [Versiuni GitHub](https://github.com/Vestevi/Ketharune/releases). Sumele de verificare de integritate sunt în [SHA256SUMS.txt](../../SHA256SUMS.txt).

### Windows (10/11, x64)

| Opţiune | Fişier | Note |
|---|---|---|
| Instalator (NSIS) | `Ketharune-setup.exe` | Selectarea limbii și detectarea versiunii existente |
| Instalator (MSI) | `Ketharune_0.3.5_x64_en-US.msi` | Pachetul standard Windows Installer |
| Portabil | `Ketharune portable windows v0.3.5.zip` | Nu necesită instalare; `portable.txt` stochează date în `KetharuneData` lângă exe |

### Linux (x64)

Pachetele sunt construite de [linux-build.yml](../../.github/workflows/linux-build.yml):

```bash
# Ubuntu / Debian
sudo dpkg -i ketharune_0.3.5_amd64.deb

# Fedora / openSUSE
sudo rpm -i ketharune-0.3.5-1.x86_64.rpm

# AppImage
chmod +x ketharune_0.3.5_amd64.AppImage && ./ketharune_0.3.5_amd64.AppImage
```

### Android (8.0+, versiuni APK-uri semnate)

- `ketharune-0.3.5-arm64-v8a.apk` (cele mai moderne dispozitive)
- `ketharune-0.3.5-armeabi-v7a.apk` (ARMv7)
- `ketharune-0.3.5-x86_64.apk` / `ketharune-0.3.5-x86.apk` (tablete x86 și emulatori)
- `ketharune-0.3.5-universal.apk` (APK universal)

## Comenzi rapide de la tastatură

| Comandă rapidă | Acţiune |
|---|---|
| `Ctrl + ,` | Deschide/închide setările din orice vizualizare |
| `Ctrl + K` | Paleta de comenzi |
| `Ctrl + S` | Salvați proiectul |
| `Ctrl + Shift + F` | Găsiți și înlocuiți în întregul proiect |
| `Ctrl + F` / `Ctrl + H` | Găsiți / înlocuiți în documentul curent |
| `Ctrl + Shift + N` | Scratchpad |
| `Ctrl + B` / `Ctrl + I` | Bold / italic |
| `[[` | Completare automată a link-ului Wiki |
| `/` | Comenzi Slash în editor |
| `Alt + ← / →` | Înapoi / înainte în istoricul documentului |
| `Ctrl + Enter` | Executați interogarea SQL |
| `F11` / `Esc` | Intrați / ieșiți din modul de focalizare |
| `Ctrl + /` | Lista comenzilor rapide de la tastatură |

## Locații de date

- Windows: `%APPDATA%\dev.ketharune.desk\projects`
- Linux: `~/.local/share/dev.ketharune.desk/projects`
- Modul portabil: `KetharuneData` lângă `Ketharune.exe` (când `portable.txt` este prezent)
- Setări: `localStorage['ketharune.settings']`
- Muzică încărcată: `IndexedDB` în WebView

## Stack de tehnologie

- Frontend: React 18, TypeScript 5.8, Vite 6, Tailwind CSS 3, Zustand, Lucide Icons
- Backend: Rust, Tauri 2, SQLite 3 (`rusqlite`), `reqwest` (`rustls-tls`), `zip`, `printpdf`
- Platforme: Windows (WebView2), Linux (WebKitGTK 4.1), Android (WebView)

## Construire din sursă

Cerințe: Node.js 18+, Rust 1.82+ și Cargo ([rustup.rs](https://rustup.rs/)). Pe Linux aveți nevoie și de `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `libssl-dev` și `libgtk-3-dev`. Pentru Android: Android SDK și NDK 27.

Pe Windows puteți rula [install-and-run.bat](../../install-and-run.bat) sau puteți rula comenzile manual:

```bash
npm install
npm run dev       # frontend in browser
npm run tauri dev # full desktop app
```

Verificări:

```bash
npx tsc --noEmit
npm test
cd src-tauri && cargo test
```

Versiuni de lansare:

```bash
npx tauri build --bundles msi,nsis      # Windows
npx tauri build --bundles deb,rpm,appimage # Linux
npx tauri icon "public/Ketharune icon.png" # regenerate icons
```

## Contribuind

Fluxul de lucru și verificările sunt descrise în [CONTRIBUTING.md](../../CONTRIBUTING.md). Rapoartele de erori și ideile de funcții aparțin [Probleme GitHub](https://github.com/Vestevi/Ketharune/issues).

## Autor și licență

Autor: [Vestevi](https://github.com/Vestevi)  
Licență: [GNU GPLv3](../../LICENSE) — © 2026 Vestevi
