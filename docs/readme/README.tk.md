# Ketharune

[English](../../README.md) | [Русский](../../README.ru.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [Italiano](README.it.md) | [العربية](README.ar.md) | [हिन्दी](README.hi.md) | [Bahasa Indonesia](README.id.md) | [Türkçe](README.tr.md) | [Tiếng Việt](README.vi.md) | [日本語](README.ja.md) | [中文](README.zh.md) | [한국어](README.ko.md) | [Հայերեն](README.hy.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [Oʻzbekcha](README.uz.md) | [Azərbaycanca](README.az.md) | [Кыргызча](README.ky.md) | [Тоҷикӣ](README.tg.md) | **Türkmençe** | [Română](README.ro.md) | [ქართული](README.ka.md)

![Ketharune](../../public/Ketharune%20icon.png)

Ketharune ýazyjylar, ssenaristler, gözlegçiler we dünýä gurluşykçylary üçin ýerli ilkinji iş stoly we ykjam iş ýeridir.

Projectshli taslamalar, sazlamalar we ses faýllary kompýuteriňizde ýa-da telefonyňyzda berk saklanýar. Bulut ýok, abuna ýazylmaýar we telemetriýa ýok.

Wersiýa: ** v0.3.5 ** | Ygtyýarnama: ** GPL-3.0 ** | Awtory: ** Vestevi **

## v0.3.5 täzelikleri

- **Kartoçka baglanyşyk torlary we «Baglanyşyk shemasy» studiýasy (`1:N`, `1:1`, `N:1`, `N:M`)** — kartoçkalary ähli baglanyşyk görnüşleri bilen birikdiriň, zynjyrlar awtomatiki ýeke-täk tora birleşýär; kursor eltilende görünýän arassa ortogonal çyzyklar, magnit portlary we wektor zumly 4-nji režim.
- **Interaktiw SQLite ER-diagrammasy we wizual daşary açarlar** — tablisalary zumly ER kagyzynda ýerleşdiriň (`Ctrl+Tigir`, Sygdyrmak, her baza üçin ýatda saklamak) we sütün portundan çekip hakyky `FOREIGN KEY` (`1:N` / `1:1`, `ON DELETE` / `ON UPDATE`) dörediň.
- **Taslamanyň hususy bellikleri hemme ýerde** — islendik atly we reňkli çäksiz bellikleri dörediň; Inspektor, Golýazma (köpçülikleýin üýtgetmek bilen), Kartoçkalar, Gurluş, Maglumat bazasy we 2D/3D Grafda ulanyň.
- **Dury wektor tekst we ýumşak 120 FPS Çäksiz kagyz (`.canvas`)** — kartoçkalardaky we kagyzlardaky bulanma doly aýryldy; magnit ugrukdyryjylar bilen 120 FPS süýşürmek, boş ýere iki basyp bellik döretmek, adyny üýtgetmek (`F2`), saýlanana zum (`Shift+2`), mini-karta, doly Undo/Redo we ýagty/garaňky kontrast.
- **Rust + AVX2/SSE4.2 hereketlendirijisi, arassa eksport we Android berkidilmegi** — 4K kompoziting we bulanyklykda artykmaç 64 MB bufer göçürmeleri aýryldy, dury piksel AVX2 aýdyňlygy + `vzeroupper` düzedildi, çig artboard/canvas JSON golýazma eksportyndan (DOCX/PDF/EPUB/RTF/ODT/HTML/FDX) çykaryldy, zip-bomb goragy, Android loopback howpsuzlygy we **45 ädimlik** okuw goşuldy.

## Içinde näme

- ** Redaktor ** - resminama tablisalary, bölüniş görnüşi (`Edit / Split / Read`), çyzgy buýruklary (`/`), wiki baglanyşyklary (`[[...]]`), resminama goýulmagy (`![[...]]`), jaňlar, açyk bellikler, tablisalar, bellikler, bellikler, akylly tipografiýa, iş tertibi, çap ediş tertibi, kurs görnüşinde bölüniş, gündelik bellikler.
- ** Spellcheck & Grammar ** - köp görnüşli teklipler, nädogry tertibi kesgitlemek, paronimler, gözden geçiriş profilleri, islege görä rus `ё` dikeltmek, şahsy sözlük we taslama adalgasy bilen awtonom grammatika we orfografiki hereketlendiriji.
- ** Dykma tagtasy ** - reňkler, statuslar, bellikler, süzgüçler we synopslar bilen sahna kartoçkalaryny süýräň.
- ** Çyzgy ** - golýazma agajy, akylly ýygyndylar, obýekt görnüşleri we adaty aýratynlyklar.
- ** Wagt görkezijisi ** - şablonlar bilen hadysanyň hronologiýasy we hekaýa ýaýlary (Üç aktly gurluş, Gahrymanyň syýahaty, Kişōtenketsu).
- ** Gözleg ** - sitata formaty bolan nyşanlaryň, ýerleriň, zatlaryň, çeşmeleriň we bellikleriň maglumatlar binýady (GOST, APA, MLA, Çikago, BibTeX).
- ** Akyl kartasy ** - reňkler bilen baglanyşykly pikir kartalary, taryhy yzyna gaýtarmak / yzyna gaýtarmak we eksport etmek.
- ** Univershliumumy faýllar we görünýän giňeltmeler ** - ** islendik görnüşli we giňeldilen faýllary dörediň ** (20 format kategoriýasy, 320+ gurlan giňeltmeler we özbaşdak ýöriteleşdirilen giňeltmeler) iki taraplaýyn awto-kesgitleme (bir formaty saýlamak, hil we uniwersal laýyklyk üçin iň amatly giňelmesini awtomatiki saýlaýar; islendik giňeltmäni saýlap / ýazmak, öz formasyny awtomatiki kesgitleýär) we @ @ T0 @@, @@ T@ `.odt`, `.epub`, `.pdf`, `.png`, `.jpg`, `.webp`, `.gif`, ** Islendik faýly Ketharune ** okaň: suratlar / SVG (ýakynlaşdyryň we aýlaň), ses / wideo (tizligi dolandyrmak), PDF, Ofis we elektron kitaplar (`.docx` / `.odt` / `.pptx` / `.epub` / `.fb2` / `.rtf`), elektron tablisalary @ . Görünýän giňeltmeler, “Binder”, goýmalar, redaktor, “Corkboard”, “Outline” we “Inspector” -da arassa görünýär we OS süýräp-import edýär.
- ** 2D / 3D Bilim grafigi ** - müňlerçe düwünler üçin ýokary tizlikli grafika (giňişlik hash seti), ** Vault Mode vs Full Ketharune Mode ** üýtgetmek (import edilýän Markdown-vault baglanyşyk semantikasyny we koordinatlaryny gorap saklamak), El / Pan gural (`H`, `Space`, `Alt+Drag`, ýa-da sag-süýräp durmak) derejeleri ýok. . merkez ölçegleri, iň gysga ýol we SVG / PNG / JSON eksporty.
- ** Maglumat bazasy we SQL ** - gurlan SQLite 3, wizual shema dizaýneri, SQL talap konsoly, dört gezek (`Table`, `Kanban`, `Cards`, `Summary`), süzgüçler, sortlamak we CSV eksporty.
- ** Analitika ** - okalýan ballar, tekst çylşyrymlylygy, gepleşik gatnaşygy, gaýtalanmalar, ädim, ýazuw sessiýasynyň statistikasy we setirleri.
- ** Interaktiw programma gollanmasy ** - Ketharune aýratynlyklaryny öz içine alýan göni TOC gözlegi bilen 9 modulda gurlan 45 basgançakly gollanma.
- ** itingazuw akademiýasy ** - şahsylaşdyrylan kurs gurluşykçysy (roly, formaty, çuňlugy): 38 modul (24 ýadro + 14 format), 170 sapak, 85 söz düzümi, 42 sany wiktorina soraglary (maksatly düzediş bilen dinamiki terminologiýa synaglary) we derrew ýerli kesgitleýji bahalandyrma bilen 44 amaly maşk. Içerki taslamalardan goşmaça üýtgetmek bilen, baş ekrandan elýeterli.
- ** Aýdym-saz we daş-töweregi pleýer ** - birleşdirilen Lofi Hip Hop pleýlist (50 ýol), üç 10 minutlyk daşky gurşaw ýazgylary (ýagyş, kafe, kamin), çuňňur fokus sesi we ýazuw maşynlarynyň sesleri. Öz sazyňyzy (MP3, WAV, OGG, FLAC, M4A), halanýanlar, ýörite sanaw sanawlary, Upokarky nobat, ± 10s gözlemek, 3 zolakly EQ deslapky sazlamalary, öçürilen uky wagty, göterim göwrümi we süýräp bilýän ýüzýän penjire ýükläň.
- ** AIerli AI Bilelikdäki Awtor (islege görä) ** - ýerli Ollama (başlangyçda awtomatiki usulda kesgitlenýär), LM Studio, OpenAI, OpenRouter, Groq ýa-da islendik OpenAI gabat gelýän API-e birikýär. Modele iberilen taslama kontekstini el bilen görüp we redaktirläp bolýar.

## Daş görnüşi we şriftleri

- ** Doly suwuk aýna UI rejimi ** - sazlanylýan çuňlugy / bulam-bujarlygy (25–100%), 5 döwülme nokady (`Auto`, `Crystal`, `Aurora`, `Warm`, `Prism`), optiki aýazly aýna interfeýsi.
- Dürli gurluşlar, penjireler we pleýer dizaýnlary bilen 5 aýratyn UI düzülişi (Klassiki, Minimal, Kitap studiýasy, Zen Fokus, Cyber ​​Cockpit).
- 3 mowzuk (açyk, garaňky, sepia) we 20 reňk deslapky görnüşi.
- UI teksti, sözbaşylary we monospace sanlary / kody üçin garaşsyz şrift sazlamalary - ýazuw şriftiňizden aýratyn.
- 255+ redaktor şriftleri (201 birikdirilen awtonom we klassiki ulgam şriftleri), gözleg, kategoriýalar, halanýanlar we ýörite ulgam şrift ýazgylary bilen galereýa.
- Fon dokumalary, bulaşyklyk bilen özboluşly fon şekili, düzülip bilinýän radiýa, kölegeler, serhetler, UI şkalasy (80–140%), dykyzlygy, adaty CSS, ýatda saklanan görnüş profilleri we JSON import / eksport.

## Diller (26)

Interfeýs, arka habarlar, şablonlar we itingazuw akademiýasy 26 dile terjime edildi:

- Русский, English, Español, Français, Deutsch, Português, Italiano, العربية (RTL), हिन्दी, Bahasa Indonesia, Türkçe, Tiếng Việt, 日本語, 中文, 한국어.
- Հայերեն, Қазақша, Українська, Беларуская, Oʻzbekcha, Azərbaycanca, Кыргызча, Тоҷикӣ, Türkmençe, Română, ქართული.

## Eksport we import

- ** Eksport: ** DOCX, PDF, EPUB, HTML, Markdown, Çeşme, ODT, RTF, LaTeX, FDX (`.fdx`), golýazma arhiwi (`.scriv`), kartalar, grafika we maglumat bazasy üçin CSV, OPML 2.0, SVG, PNG we JSON.
- ** Import: ** Binder ýa-da süýräp-çykarmak, Markdown bukjalary (ähli giňeltmeleri, ikilik aktiwleri, `.canvas` we graf koordinatlaryny gorap saklamak), golýazma arhiwleri (`.scriv`), `.json`, `.txt`, `.md` arkaly islendik faýl görnüşi / giňeltmesi.

## Gurnama

Öňünden gurlan `v0.3.5` ikilikler [GitHub Releases](https://github.com/Vestevi/Ketharune/releases) sahypasynda çap edildi. Bütewilik barlaglary [SHA256SUMS.txt](../../SHA256SUMS.txt).

### Windows (10/11, x64)

| Wariant | Faýl | Bellikler |
|---|---|---|
| Gurnaýjy (NSIS) | `Ketharune-setup.exe` | Dil saýlamak we bar bolan wersiýany kesgitlemek |
| Gurnaýjy (MSI) | `Ketharune_0.3.5_x64_en-US.msi` | Standart Windows Gurnaýjy bukjasy |
| Göçme | `Ketharune portable windows v0.3.5.zip` | Gurmak hökman däl; `portable.txt` maglumatlary exe-iň gapdalynda `KetharuneData` saklaýar |

### Linux (x64)

Paketler [linux-build.yml](../../.github/workflows/linux-build.yml) tarapyndan gurulýar:

```bash
# Ubuntu / Debian
sudo dpkg -i ketharune_0.3.5_amd64.deb

# Fedora / openSUSE
sudo rpm -i ketharune-0.3.5-1.x86_64.rpm

# AppImage
chmod +x ketharune_0.3.5_amd64.AppImage && ./ketharune_0.3.5_amd64.AppImage
```

### Android (8.0+, gol çekilen APK-lar)

- `ketharune-0.3.5-arm64-v8a.apk` (häzirki zaman enjamlarynyň köpüsi)
- `ketharune-0.3.5-armeabi-v7a.apk` (ARMv7)
- `ketharune-0.3.5-x86_64.apk` / `ketharune-0.3.5-x86.apk` (x86 planşetler we emulýatorlar)
- `ketharune-0.3.5-universal.apk` (uniwersal APK)

## Klawiatura gysga ýollary

| Salgylanma | Hereket |
|---|---|
| `Ctrl + ,` | Islendik görnüşden sazlamalary açyň / ýapyň |
| `Ctrl + K` | Buýruk palitrasy |
| `Ctrl + S` | Taslamany ýazdyryň |
| `Ctrl + Shift + F` | Bütin taslamany tapyň we çalyşyň |
| `Ctrl + F` / `Ctrl + H` | Häzirki resminamany tapyň / çalyşyň |
| `Ctrl + Shift + N` | Scratchpad |
| `Ctrl + B` / `Ctrl + I` | Goňur / çyzykly |
| `[[` | Wiki-baglanyşyk awtomatiki |
| `/` | Redaktorda çyzgy buýruklary |
| `Alt + ← / →` | Resminamanyň taryhynda yza / öňe |
| `Ctrl + Enter` | SQL talapyny ýerine ýetiriň |
| `F11` / `Esc` | Fokus re modeimine gir / çyk |
| `Ctrl + /` | Klawiatura gysga ýollarynyň sanawy |

## Maglumatlaryň ýerleşýän ýeri

- Windows: `%APPDATA%\dev.ketharune.desk\projects`
- Linux: `~/.local/share/dev.ketharune.desk/projects`
- Göçme tertibi: `KetharuneData` `Ketharune.exe` (`portable.txt` bar wagty)
- Sazlamalar: `localStorage['ketharune.settings']`
- Musicüklenen aýdym: WebView-iň içinde `IndexedDB`

## Tech Stack

- Öň tarapy: React 18, TypeScript 5.8, Vite 6, Tailwind CSS 3, Zustand, Luside nyşanlary
- Arka tarapy: Rüst, Tauri 2, SQLite 3 (`rusqlite`), `reqwest` (`rustls-tls`), `zip`, `printpdf`
- Platformalar: Windows (WebView2), Linux (WebKitGTK 4.1), Android (WebView)

## Çeşmeden gurluşyk

Talaplar: Node.js 18+, Rust 1.82+ we ýük ([rustup.rs](https://rustup.rs/)). Linux-da size `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `libssl-dev` we `libgtk-3-dev` gerek. Android üçin: Android SDK we NDK 27.

Windows-da [install-and-run.bat](../../install-and-run.bat) işledip bilersiňiz ýa-da buýruklary el bilen işledip bilersiňiz:

```bash
npm install
npm run dev       # frontend in browser
npm run tauri dev # full desktop app
```

Barlaglar:

```bash
npx tsc --noEmit
npm test
cd src-tauri && cargo test
```

Çykar:

```bash
npx tauri build --bundles msi,nsis      # Windows
npx tauri build --bundles deb,rpm,appimage # Linux
npx tauri icon "public/Ketharune icon.png" # regenerate icons
```

## Goşant goşmak

Iş tertibi we barlaglar [CONTRIBUTING.md](../../CONTRIBUTING.md) bilen düşündirilýär. Bug hasabatlary we aýratynlyk ideýalary [GitHub Issues](https://github.com/Vestevi/Ketharune/issues) degişlidir.

## Awtor we ygtyýarnama

Awtory: [Vestevi](https://github.com/Vestevi)  
Ygtyýarnama: [GNU GPLv3](../../LICENSE) - © 2026 Vestevi
