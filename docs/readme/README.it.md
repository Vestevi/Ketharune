# Ketharune

[English](../../README.md) | [Русский](../../README.ru.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | **Italiano** | [العربية](README.ar.md) | [हिन्दी](README.hi.md) | [Bahasa Indonesia](README.id.md) | [Türkçe](README.tr.md) | [Tiếng Việt](README.vi.md) | [日本語](README.ja.md) | [中文](README.zh.md) | [한국어](README.ko.md) | [Հայերեն](README.hy.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [Oʻzbekcha](README.uz.md) | [Azərbaycanca](README.az.md) | [Кыргызча](README.ky.md) | [Тоҷикӣ](README.tg.md) | [Türkmençe](README.tk.md) | [Română](README.ro.md) | [ქართული](README.ka.md)

![Ketharune](../../public/Ketharune%20icon.png)

Ketharune è uno spazio di lavoro mobile e desktop locale per scrittori, sceneggiatori, ricercatori e creatori di mondi.

Tutti i progetti, le impostazioni e i file audio rimangono rigorosamente sul tuo computer o telefono. Nessun cloud, nessun abbonamento e nessuna telemetria.

Versione: **v0.3.5** | Licenza: **GPL-3.0** | Autore: **Vestevi**

## Novità nella v0.3.5

- **Reti di relazioni tra schede e Studio «Schema collegamenti» (`1:N`, `1:1`, `N:1`, `N:M`)** — collega le schede nella Bacheca con cardinalità complete e unificazione automatica delle reti transitive, linee ortogonali pulite al passaggio del mouse, porte magnetiche e 4ª vista dedicata con zoom vettoriale e auto-disposizione.
- **Diagramma ER SQLite interattivo e chiavi esterne visive** — disponi le tabelle su una tela ER con zoom (`Ctrl+Rotella`, Adatta, layout salvato per database) e trascina da una colonna all’altra per creare reali vincoli `FOREIGN KEY` (`1:N` e `1:1`, `ON DELETE` / `ON UPDATE`).
- **Etichette personalizzate di progetto** — crea etichette colorate illimitate usabili in Ispettore, Manoscritto (anche in blocco), Bacheca, Struttura, Database e Grafo 2D/3D.
- **Testo vettoriale nitido e Tela infinita fluida a 120 FPS (`.canvas`)** — eliminata la sfocatura GPU su schede e tele; trascinamento a 120 FPS con guide magnetiche di allineamento, doppio clic sullo sfondo per creare note, rinomina personalizzata (`F2`) di note/file/link, zoom sulla selezione (`Shift+2`), minimappa interattiva, Annulla/Ripeti completo e contrasto tema chiaro/scuro perfezionato.
- **Motore Rust + AVX2/SSE4.2, esportazioni pulite e solidità Android** — rimosse copie superflue da 64 MB in compositing/sfocatura 4K, parità AVX2 su pixel trasparenti + `vzeroupper`, esclusione di artboard/canvas/binari dalle esportazioni manoscritto (DOCX/PDF/EPUB/RTF/ODT/HTML/FDX), protezione anti zip-bomb, configurazione loopback Android e tutorial ampliato a **45 passaggi**.

## Cosa c'è dentro

- **Editor**: schede di documenti, visualizzazione divisa (`Edit / Split / Read`), comandi barra (`/`), collegamenti wiki (`[[...]]`), incorporamenti di documenti (`![[...]]`), callout, alternatori, tabelle, note a piè di pagina, caselle di controllo, tipografia intelligente, conversione maiuscole e minuscole, modalità di revisione, struttura dell'intestazione, divisione al cursore, note giornaliere, modalità macchina da scrivere, modalità messa a fuoco e stampa.
- **Controllo ortografico e grammatica**: motore offline per grammatica e ortografia con suggerimenti multivarianti, rilevamento di layout errati, paronimi, profili di correzione, ripristino opzionale del russo `ё`, dizionario personale e whitelist dei termini del progetto.
- **Bacheca**: trascina e rilascia le schede delle scene con colori, stati, tag, filtri e sinossi.
- **Struttura**: struttura del manoscritto, raccolte intelligenti, tipi di oggetto e proprietà personalizzate.
- **Cronologia**: cronologia degli eventi e archi narrativi con modelli (struttura in tre atti, Viaggio dell'eroe, Kishōtenketsu).
- **Ricerca**: database di personaggi, luoghi, elementi, fonti e note con formattazione delle citazioni (GOST, APA, MLA, Chicago, BibTeX).
- **Mappa mentale**: mappe di idee associative con colori, cronologia annulla/ripristina ed esportazione.
- **File universali ed estensioni visibili** — **crea file di qualsiasi formato ed estensione** (20 categorie di formati, oltre 320 estensioni integrate più estensioni personalizzate arbitrarie) con rilevamento automatico bidirezionale (scegliendo un formato si seleziona automaticamente la sua estensione ottimale per qualità e compatibilità universale; selezionando/digitando qualsiasi estensione ne viene rilevato automaticamente il formato) e avviatori binari con specifiche valide autentiche (`.docx`, `.xlsx`, `.pptx`, `.odt`, `.epub`, `.pdf`, `.png`, `.jpg`, `.webp`, `.gif`, `.bmp`, `.ico`, `.wav`, `.mp3`, `.mp4`, `.zip`, `.sqlite`). **Leggi qualsiasi file direttamente all'interno di Ketharune**: immagini/SVG (zoom e rotazione), audio/video (controllo velocità), PDF, Office ed e-book (`.docx`/`.odt`/`.pptx`/`.epub`/`.fb2`/`.rtf`), fogli di calcolo (`.xlsx`/`.ods`), database SQLite, archivi (`.zip`/`.jar`/`.apk`/`.cbz`), caratteri (anteprima campione dal vivo), codice/JSON/CSV/HTML, più testo UTF-8/firma magic-byte/dump esadecimale e ASCII/stringhe stampabili per file binari sconosciuti arbitrari. Le estensioni visibili vengono visualizzate in modo pulito nel Raccoglitore, nelle schede, nell'editor, nella Bacheca, nella Struttura e nelle Impostazioni, con l'importazione tramite trascinamento della selezione del sistema operativo.
- **Grafico della conoscenza 2D/3D**: grafico ad alta velocità per migliaia di nodi (griglia hash spaziale), **Modalità Vault vs Modalità Ketharune completa** attiva/disattiva (preservando la semantica e le coordinate del collegamento Markdown-vault importato), strumento Mano/Pan (`H`, `Space`, `Alt+Drag` o trascinamento con il pulsante destro del mouse) in modo da non trascinare mai accidentalmente i nodi, layout 2D senza sovrapposizione con ruoli gerarchici di dipendenza strutturale (`Root / Hub / Bridge / Branch / Leaf / Isolated`) e sfondi anello/livello/cluster, sistema multi-pianeta dedicato (pianeti e anelli illimitati, preimpostazioni, nuclei planetari di cartelle/documenti, assegnazione di zone per nodo), layout in cluster, forzato, radiale e gerarchico, selezione riquadro di selezione (`Shift + Drag`), trascinamento di gruppi con annulla/ripeti, frecce direzionali, preimpostazioni fotocamera 3D, attivazione/disattivazione inversione trascinamento mouse 3D, PageRank, centralità metriche, percorso più breve ed esportazione SVG/PNG/JSON.
- **Database e SQL**: SQLite 3 integrato, progettazione di schemi visivi, console di query SQL, quattro visualizzazioni (`Table`, `Kanban`, `Cards`, `Summary`), filtri, ordinamento ed esportazione CSV.
- **Analisi**: punteggi di leggibilità, complessità del testo, rapporto dialoghi, ripetizioni, ritmo, statistiche della sessione di scrittura e strisce.
- **Tutorial interattivo sull'app**: guida integrata in 45 passaggi in 9 moduli con ricerca sommario in tempo reale che copre ogni funzionalità di Ketharune.
- **Writing Academy**: struttura di corsi personalizzata (ruolo, formato, profondità): 38 moduli (24 principali + 14 formati), 170 lezioni, 85 termini di glossario, 42 domande quiz curate (più esami di terminologia dinamica con correzioni mirate) e 44 esercizi pratici con valutazione deterministica locale istantanea. Accessibile dalla schermata iniziale per impostazione predefinita, con un interruttore facoltativo all'interno dei progetti.
- **Lettore musicale e ambientale**: playlist Lofi Hip Hop in bundle (50 tracce), tre registrazioni ambientali da 10 minuti (pioggia, caffè, camino), rumore profondo e suoni di macchina da scrivere. Carica la tua musica (MP3, WAV, OGG, FLAC, M4A), preferiti, playlist personalizzate, coda Up Next, ricerca di ±10 secondi, preimpostazioni EQ a 3 bande, timer di spegnimento con dissolvenza in chiusura, volume percentuale e una finestra mobile trascinabile.
- **Coautore AI locale (facoltativo)**: si connette a Ollama locale (rilevato automaticamente all'avvio), LM Studio, OpenAI, OpenRouter, Groq o qualsiasi API compatibile con OpenAI. Il contesto del progetto inviato al modello può essere visualizzato e modificato manualmente.

## Aspetto e caratteri

- **Modalità interfaccia utente completamente in vetro liquido**: interfaccia opzionale in vetro smerigliato ottico per tutti i 5 design e 3 temi con profondità/sfocatura regolabile (25–100%), 5 tinte di rifrazione (`Auto`, `Crystal`, `Aurora`, `Warm`, `Prism`), bordi speculari e sottili riflessi caustici reattivi al puntatore.
- 5 layout dell'interfaccia utente distinti (Classic, Minimal, Book Studio, Zen Focus, Cyber ​​Cockpit) con strutture, finestre e design dei giocatori diversi.
- 3 temi (chiaro, scuro, seppia) e 20 colori preimpostati.
- Impostazioni dei caratteri indipendenti per testo dell'interfaccia utente, intestazioni e numeri/codici a spaziatura fissa, separati dal carattere di scrittura.
- Oltre 255 caratteri dell'editor (201 in bundle offline più caratteri di sistema classici), galleria con ricerca, categorie, preferiti e immissione di caratteri di sistema personalizzati.
- Trame di sfondo, immagine di sfondo personalizzata con sfocatura, raggi personalizzabili, ombre, bordi, scala dell'interfaccia utente (80–140%), densità, CSS personalizzato, profili di aspetto salvati e importazione/esportazione JSON.

## Lingue (26)

L'interfaccia, i messaggi di backend, i modelli e l'Accademia di scrittura sono tradotti in 26 lingue:

- Русский, English, Español, Français, Deutsch, Português, Italiano, العربية (RTL), हिन्दी, Bahasa Indonesia, Türkçe, Tiếng Việt, 日本語, 中文, 한국어.
- Հայերեն, Қазақша, Українська, Беларуская, Oʻzbekcha, Azərbaycanca, Кыргызча, Тоҷикӣ, Türkmençe, Română, ქართული.

## Esporta e importa

- **Esportazione:** DOCX, PDF, EPUB, HTML, Markdown, Fountain, ODT, RTF, LaTeX, FDX (`.fdx`), archivio manoscritti (`.scriv`), oltre a CSV, OPML 2.0, SVG, PNG e JSON per mappe, grafici e database.
- **Importa:** qualsiasi tipo di file/estensione tramite Binder o trascina e rilascia, cartelle Markdown (preservando tutte le estensioni, risorse binarie, `.canvas` e coordinate del grafico), archivi di manoscritti (`.scriv`), `.json`, `.txt`, `.md`.

## Installazione

I binari `v0.3.5` predefiniti sono pubblicati su [GitHub Releases](https://github.com/Vestevi/Ketharune/releases). I checksum di integrità si trovano in [SHA256SUMS.txt](../../SHA256SUMS.txt).

### Windows (10/11, x64)

| Opzione | File | Note |
|---|---|---|
| Installatore (NSIS) | `Ketharune-setup.exe` | Selezione della lingua e rilevamento della versione esistente |
| Installatore (MSI) | `Ketharune_0.3.5_x64_en-US.msi` | Pacchetto standard di Windows Installer |
| Portatile | `Ketharune portable windows v0.3.5.zip` | Nessuna installazione richiesta; `portable.txt` memorizza i dati in `KetharuneData` accanto all'exe |

### Linux (x64)

I pacchetti sono creati da [linux-build.yml](../../.github/workflows/linux-build.yml):

```bash
# Ubuntu / Debian
sudo dpkg -i ketharune_0.3.5_amd64.deb

# Fedora / openSUSE
sudo rpm -i ketharune-0.3.5-1.x86_64.rpm

# AppImage
chmod +x ketharune_0.3.5_amd64.AppImage && ./ketharune_0.3.5_amd64.AppImage
```

### Android (8.0+, APK di rilascio firmati)

- `ketharune-0.3.5-arm64-v8a.apk` (dispositivi più moderni)
- `ketharune-0.3.5-armeabi-v7a.apk` (ARMv7)
- `ketharune-0.3.5-x86_64.apk` / `ketharune-0.3.5-x86.apk` (tablet ed emulatori x86)
- `ketharune-0.3.5-universal.apk` (APK universale)

## Scorciatoie da tastiera

| Scorciatoia | Azione |
|---|---|
| `Ctrl + ,` | Apri/chiudi le impostazioni da qualsiasi vista |
| `Ctrl + K` | Tavolozza dei comandi |
| `Ctrl + S` | Salva progetto |
| `Ctrl + Shift + F` | Trova e sostituisci nell'intero progetto |
| `Ctrl + F` / `Ctrl + H` | Trova/sostituisci nel documento corrente |
| `Ctrl + Shift + N` | Blocco note |
| `Ctrl + B` / `Ctrl + I` | Grassetto/corsivo |
| `[[` | Completamento automatico del collegamento Wiki |
| `/` | Comandi barra nell'editor |
| `Alt + ← / →` | Indietro/Avanti nella cronologia del documento |
| `Ctrl + Enter` | Esegui la query SQL |
| `F11` / `Esc` | Accedere/uscire dalla modalità di messa a fuoco |
| `Ctrl + /` | Elenco delle scorciatoie da tastiera |

## Posizioni dei dati

- Finestre: `%APPDATA%\dev.ketharune.desk\projects`
- Linux: `~/.local/share/dev.ketharune.desk/projects`
- Modalità portatile: `KetharuneData` accanto a `Ketharune.exe` (quando è presente `portable.txt`)
- Impostazioni: `localStorage['ketharune.settings']`
- Musica caricata: `IndexedDB` all'interno di WebView

## Pila tecnologica

- Frontend: React 18, TypeScript 5.8, Vite 6, Tailwind CSS 3, Zustand, Lucide Icons
- Backend: Rust, Tauri 2, SQLite 3 (`rusqlite`), `reqwest` (`rustls-tls`), `zip`, `printpdf`
- Piattaforme: Windows (WebView2), Linux (WebKitGTK 4.1), Android (WebView)

## Costruire dalla fonte

Requisiti: Node.js 18+, Rust 1.82+ e Cargo ([rustup.rs](https://rustup.rs/)). Su Linux sono necessari anche `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `libssl-dev` e `libgtk-3-dev`. Per Android: SDK Android e NDK 27.

Su Windows puoi eseguire [install-and-run.bat](../../install-and-run.bat) o eseguire i comandi manualmente:

```bash
npm install
npm run dev       # frontend in browser
npm run tauri dev # full desktop app
```

Controlli:

```bash
npx tsc --noEmit
npm test
cd src-tauri && cargo test
```

Build di rilascio:

```bash
npx tauri build --bundles msi,nsis      # Windows
npx tauri build --bundles deb,rpm,appimage # Linux
npx tauri icon "public/Ketharune icon.png" # regenerate icons
```

## Contribuire

Il flusso di lavoro e i controlli sono descritti in [CONTRIBUTING.md](../../CONTRIBUTING.md). Le segnalazioni di bug e le idee sulle funzionalità appartengono a [Problemi di GitHub](https://github.com/Vestevi/Ketharune/issues).

## Autore e licenza

Autore: [Vestevi](https://github.com/Vestevi)  
Licenza: [GNU GPLv3](../../LICENSE) — © 2026 Vestevi
