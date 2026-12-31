# Ketharune

[English](../../README.md) | [Русский](../../README.ru.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [Italiano](README.it.md) | [العربية](README.ar.md) | [हिन्दी](README.hi.md) | [Bahasa Indonesia](README.id.md) | [Türkçe](README.tr.md) | [Tiếng Việt](README.vi.md) | [日本語](README.ja.md) | [中文](README.zh.md) | [한국어](README.ko.md) | [Հայերեն](README.hy.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | **Oʻzbekcha** | [Azərbaycanca](README.az.md) | [Кыргызча](README.ky.md) | [Тоҷикӣ](README.tg.md) | [Türkmençe](README.tk.md) | [Română](README.ro.md) | [ქართული](README.ka.md)

![Ketharune](../../public/Ketharune%20icon.png)

Ketharune yozuvchilar, ssenariynavislar, tadqiqotchilar va dunyo quruvchilar uchun mahalliy birinchi ish stoli va mobil ish maydoni.

Barcha loyihalar, sozlamalar va audio fayllar kompyuteringizda yoki telefoningizda qoladi. Na bulut, na obuna va na telemetriya.

Versiya: **v0.3.5** | Litsenziya: **GPL-3.0** | Muallif: **Vestevi**

## v0.3.5 da nimalar yangi

- **Karta aloqalari tarmoqlari va «Aloqalar sxemasi» studiyasi (`1:N`, `1:1`, `N:1`, `N:M`)** — kartalarni barcha turdagi aloqalar bilan bog‘lang, zanjirlar avtomatik yagona tarmoqqa birlashadi; kursorni olib borganda ko‘rinadigan toza ortogonal chiziqlar, magnit portlar va vektor zumli 4-rejim.
- **Interaktiv SQLite ER-diagrammasi va vizual tashqi kalitlar** — jadvallarni zumli ER xolstda joylashtiring (`Ctrl+G‘ildirak`, Sig‘dirish, har bir baza uchun saqlash) va ustundan tortib haqiqiy `FOREIGN KEY` (`1:N` / `1:1`, `ON DELETE` / `ON UPDATE`) yarating.
- **Loyihaning shaxsiy yorliqlari hamma joyda** — cheksiz nomli rangli yorliqlar yarating va Inspektor, Qo‘lyozma (ommaviy tahrirlash bilan), Kartalar, Tuzilma, Ma’lumotlar bazasi hamda 2D/3D Grafda ishlating.
- **Aniq vektor matn va silliq 120 FPS Cheksiz xolst (`.canvas`)** — karta va xolstlardagi xiralashish to‘liq bartaraf etildi; magnit yo‘naltirgichli 120 FPS sudrash, bo‘sh joyga ikki marta bosib qaydnoma yaratish, nomini o‘zgartirish (`F2`), tanlangan joyga zum (`Shift+2`), interaktiv mini-xarita, to‘liq Undo/Redo va yorug‘/qorong‘i kontrast.
- **Rust + AVX2/SSE4.2 dvigateli, toza eksport va Android kuchaytiruvi** — 4K kompoziting va xiralashtirishdagi ortiqcha 64 MB nusxalar olib tashlandi, shaffof piksel AVX2 aniqligi + `vzeroupper` tuzatildi, xom artboard/canvas JSON qo‘lyozma eksportidan (DOCX/PDF/EPUB/RTF/ODT/HTML/FDX) chiqarildi, zip-bomb himoyasi, Android loopback xavfsizligi va **45 bosqichli** qo‘llanma qo‘shildi.

## Ichkarida nima bor

- **Muharrir** — hujjat yorliqlari, boʻlingan koʻrinish (`Edit / Split / Read`), slash buyruqlari (`/`), wiki havolalari (`[[...]]`), hujjatni kiritish (`![[...]]`), qoʻngʻiroqlar, almashtirishlar, jadvallar, izohlar, tasdiqlash qutilari, aqlli tipografiya, katta-kichik registrni oʻzgartirish, qayta koʻrib chiqish rejimi, sarlavha turida, kunlik rejimda, kursorda emas, balki fokuslar, chop etish.
- **Spellcheck & Grammar** — ko‘p variantli takliflar, noto‘g‘ri tartibni aniqlash, paronimlar, tuzatish profillari, ixtiyoriy ruscha `ё` tiklash, shaxsiy lug‘at va loyiha atamalarining oq ro‘yxatiga ega oflayn grammatika va imlo tizimi.
- **Corkboard** — ranglar, statuslar, teglar, filtrlar va konspektlar bilan sudrab olib tashlang.
- **Outline** — qoʻlyozma daraxti, aqlli toʻplamlar, obʼyektlar turlari va shaxsiy xususiyatlar.
- **Xronologiya** — voqealar xronologiyasi va shablonli hikoya yoylari (Uch aktli tuzilma, Qahramonning sayohati, Kishōtenketsu).
- **Research** — iqtibos formati (GOST, APA, MLA, Chikago, BibTeX) bilan belgilar, joylashuvlar, elementlar, manbalar va eslatmalar bazasi.
- **Mind Map** — ranglar, bekor qilish/qayta tiklash tarixi va eksportga ega assotsiativ g‘oyalar xaritalari.
- **Universal fayllar va ko‘rinadigan kengaytmalar** — **har qanday format va kengaytmali fayllarni yaratish** (20 formatli toifalar, 320+ o‘rnatilgan kengaytmalar va o‘zboshimchalik bilan maxsus kengaytmalar) ikki tomonlama avtomatik aniqlash (format tanlash sifat va universal muvofiqlik uchun uning optimal kengaytmasini avtomatik tanlash imkonini beradi; istalgan kengaytmani tanlash/yozish orqali uning formatini avtomatik aniqlash va ikkilamchi aniqlash) (`.docx`, `.xlsx`, `.pptx`, `.odt`, `.epub`, `.pdf`, `.png`, `.jpg`, `.webp`, `.gif`, `.bmp`, `.ico`, `.wav`, @11@@, `.wav`, @4 `.zip`, `.sqlite`). **Istalgan faylni to‘g‘ridan-to‘g‘ri Ketharune** ichida o‘qing: tasvirlar/SVG (kattalashtirish va aylantirish), audio/video (tezlikni boshqarish), PDF, Office va elektron kitoblar (`.docx`/`.odt`/`.fb2`/`.rtf`@), elektron jadvallar (T22@@), SQLite ma'lumotlar bazalari, arxivlar (`.zip`/`.jar`/`.apk`/@`.cbz`), shriftlar (jonli namunani oldindan ko'rish), kod/JSON/CSV/HTML, shuningdek, ikkilik bitlar uchun UTF-8 matn / sehrli bayt imzo / Hex va ASCII dump / chop etish mumkin bo'lgan satrlar. Ko'rinadigan kengaytmalar biriktiruvchi, yorliqlar, muharrir, Corkboard, Outline va Inspector bo'ylab toza ko'rinadi, OS sudrab olib tashlash bilan import qilinadi.
- **2D / 3D Knowledge Graph** — minglab tugunlar uchun yuqori tezlikdagi grafik (fazoviy xesh-grid), **Vault Mode vs Full Ketharune Mode** almashish (import qilingan Markdown-vault havolasi semantikasi va koordinatalarini saqlab qolish), Hand/Pan vositasi (`H`, `Space`, `Space` yoki hech qachon tasodifan)g tortish tugunlari, tizimli bog'liqlik ierarxiyasi rollari (`Root / Hub / Bridge / Branch / Leaf / Isolated`) va halqa/darajali/klaster fonlari bo'lgan nol o'xshash 2D sxemalar, ajratilgan ko'p sayyoralar tizimi (cheksiz sayyoralar va halqalar, oldindan o'rnatishlar, papka/hujjat sayyora yadrolari, har bir tugun zonasini belgilash, kuch, yuqori radiatsion, klasterli, klasterli joylashuv) marquee box tanlash (`Shift + Drag`), bekor qilish/qayta bajarish bilan guruhli sudrab oʻtish, yoʻnalishli strelkalar, 3D kamerani oldindan oʻrnatish, 3D sichqonchani oʻzgartirish tugmasi, PageRank, markazlashtirilganlik koʻrsatkichlari, eng qisqa yoʻl va SVG / PNG / JSON eksporti.
- **Maʼlumotlar bazasi va SQL** — oʻrnatilgan SQLite 3, vizual sxema dizayneri, SQL soʻrovlar konsoli, toʻrtta koʻrinish (`Table`, `Kanban`, `Cards`, `Summary`), filtrlar, saralash va CSV eksporti.
- **Tahlil** — o‘qishga oid ballar, matnning murakkabligi, dialog nisbati, takrorlanishlar, tezlik, yozish seansi statistikasi va chiziqlar.
- **Interaktiv ilovalar qoʻllanmasi** — Ketharune ning barcha xususiyatlarini qamrab oluvchi jonli TOC qidiruvi bilan 9 modul boʻyicha oʻrnatilgan 45 bosqichli qoʻllanma.
- **Writing Academy** — shaxsiylashtirilgan kurs yaratuvchisi (rol, format, chuqurlik): 38 modul (24 ta asosiy + 14 format), 170 ta dars, 85 ta lug‘at atamasi, 42 ta maxsus viktorina savollari (shuningdek, maqsadli tuzatishga ega dinamik terminologiya imtihonlari) va 44 ta amaliy mashg‘ulotlar. Loyihalar ichida ixtiyoriy almashtirish bilan sukut boʻyicha asosiy ekrandan foydalanish mumkin.
- **Musiqa va Ambient Player** — jamlangan Lofi Hip Hop pleylist (50 trek), uchta 10 daqiqalik muhit yozuvlari (yomg'ir, kafe, kamin), chuqur fokus shovqini va yozuv mashinkasi tovushlari. O'zingizning musiqangizni (MP3, WAV, OGG, FLAC, M4A), sevimlilar, shaxsiy pleylistlar, Keyingi navbat, ±10 soniya qidiruvi, 3 diapazonli EQ sozlamalari, o'chadigan uyqu taymerini, ovoz balandligini va tortib olinadigan suzuvchi oynani yuklang.
- **Mahalliy AI hammuallifi (ixtiyoriy)** — mahalliy Ollama (ishlash vaqtida avtomatik aniqlanadi), LM Studio, OpenAI, OpenRouter, Groq yoki OpenAI-ga mos keladigan API-ga ulanadi. Modelga yuborilgan loyiha kontekstini qo'lda ko'rish va tahrirlash mumkin.

## Tashqi ko'rinish va shriftlar

- **Crystal Glass UI rejimi** — 5 ta dizayn va 3 ta mavzu bo‘yicha ixtiyoriy optik muzli shisha interfeysi sozlanishi chuqurlik/xiralash (25–100%), 5 ta sinishi ranglari (`Auto`, `Crystal`, `Aurora`, @@T3@activ, @@T4@e, sub-nuqta@s) diqqatga sazovor joylar.
- Turli tuzilmalar, oynalar va pleyer dizaynlari bilan 5 ta alohida UI tartibi (Klassik, Minimal, Kitob studiyasi, Zen Fokus, Cyber ​​Cockpit).
- 3 ta mavzu (yorug'lik, quyuq, sepiya) va 20 ta rang sozlamalari.
- UI matni, sarlavhalar va monofazoli raqamlar/kod uchun mustaqil shrift sozlamalari — yozish shriftingizdan alohida.
- 255+ muharrir shriftlari (201 ta oflayn toʻplam va klassik tizim shriftlari), qidiruv, toifalar, sevimlilar va maxsus tizim shrift yozuvi bilan galereya.
- Fon teksturalari, xiralashgan maxsus fon tasviri, sozlanishi radiuslar, soyalar, hoshiyalar, UI shkalasi (80–140%), zichlik, maxsus CSS, saqlangan koʻrinish profillari va JSON import/eksport.

## Tillar (26)

Interfeys, backend xabarlari, andozalar va Writing akademiyasi 26 tilga tarjima qilingan:

- Русский, English, Español, Français, Deutsch, Português, Italiano, العربية (RTL), हिन्दी, Bahasa Indonesia, Türkçe, Tiếng Việt, 日本語, 中文, 한국어.
- Հայերեն, Қазақша, Українська, Беларуская, Oʻzbekcha, Azərbaycanca, Кыргызча, Тоҷикӣ, Türkmençe, Română, ქართული.

## Eksport va import

- **Eksport:** DOCX, PDF, EPUB, HTML, Markdown, Fountain, ODT, RTF, LaTeX, FDX (`.fdx`), qoʻlyozmalar arxivi (`.scriv`), shuningdek, xaritalar, grafiklar va maʼlumotlar bazasi uchun CSV, OPML 2.0, SVG, PNG va JSON.
- **Import:** Har qanday fayl turi/kengaytmalari Binder yoki sudrab olib tashlash, Markdown papkalari (barcha kengaytmalar, ikkilik aktivlar, `.canvas` va grafik koordinatalari), qoʻlyozma arxivlari (`.scriv`), `.json`, `.txt`, `.md`.

## O'rnatish

Oldindan tuzilgan `v0.3.5` ikkilik fayllari [GitHub Releases](https://github.com/Vestevi/Ketharune/releases) da chop etiladi. Yaxlitlikni tekshirish summalari [SHA256SUMS.txt](../../SHA256SUMS.txt) ichida.

### Windows (10/11, x64)

| Variant | Fayl | Eslatmalar |
|---|---|---|
| O'rnatuvchi (NSIS) | `Ketharune-setup.exe` | Til tanlash va mavjud versiyani aniqlash |
| O'rnatuvchi (MSI) | `Ketharune_0.3.5_x64_en-US.msi` | Standart Windows Installer paketi |
| Portativ | `Ketharune portable windows v0.3.5.zip` | O'rnatish shart emas; `portable.txt` exe yonidagi `KetharuneData` maʼlumotlarini saqlaydi |

### Linux (x64)

Paketlar [linux-build.yml](../../.github/workflows/linux-build.yml) tomonidan qurilgan:

```bash
# Ubuntu / Debian
sudo dpkg -i ketharune_0.3.5_amd64.deb

# Fedora / openSUSE
sudo rpm -i ketharune-0.3.5-1.x86_64.rpm

# AppImage
chmod +x ketharune_0.3.5_amd64.AppImage && ./ketharune_0.3.5_amd64.AppImage
```

### Android (8.0+, imzolangan versiya APK)

- `ketharune-0.3.5-arm64-v8a.apk` (eng zamonaviy qurilmalar)
- `ketharune-0.3.5-armeabi-v7a.apk` (ARMv7)
- `ketharune-0.3.5-x86_64.apk` / `ketharune-0.3.5-x86.apk` (x86 planshetlar va emulyatorlar)
- `ketharune-0.3.5-universal.apk` (universal APK)

## Klaviatura yorliqlari

| Yorliq | Harakat |
|---|---|
| `Ctrl + ,` | Sozlamalarni istalgan koʻrinishdan oching/yoping |
| `Ctrl + K` | Buyruqlar palitrasi |
| `Ctrl + S` | Loyihani saqlash |
| `Ctrl + Shift + F` | Butun loyiha bo'ylab toping va almashtiring |
| `Ctrl + F` / `Ctrl + H` | Joriy hujjatda toping / almashtiring |
| `Ctrl + Shift + N` | Scratchpad |
| `Ctrl + B` / `Ctrl + I` | Qalin / kursiv |
| `[[` | Wiki-havolani avtomatik to'ldirish |
| `/` | Muharrirda slash buyruqlari |
| `Alt + ← / →` | Hujjat tarixida orqaga / oldinga |
| `Ctrl + Enter` | SQL so'rovini bajarish |
| `F11` / `Esc` | Fokus rejimiga kirish / chiqish |
| `Ctrl + /` | Klaviatura yorliqlari ro'yxati |

## Ma'lumotlar joylashuvi

- Windows: `%APPDATA%\dev.ketharune.desk\projects`
- Linux: `~/.local/share/dev.ketharune.desk/projects`
- Portativ rejim: `KetharuneData` `Ketharune.exe` yonida (`portable.txt` mavjud boʻlganda)
- Sozlamalar: `localStorage['ketharune.settings']`
- Yuklangan musiqa: `IndexedDB` WebView ichida

## Tech Stack

- Frontend: React 18, TypeScript 5.8, Vite 6, Tailwind CSS 3, Zustand, Lucide Icons
- Orqa tomon: Rust, Tauri 2, SQLite 3 (`rusqlite`), `reqwest` (`rustls-tls`), `zip`, `printpdf`
- Platformalar: Windows (WebView2), Linux (WebKitGTK 4.1), Android (WebView)

## Manbadan bino

Talablar: Node.js 18+, Rust 1.82+ va yuk ([rustup.rs](https://rustup.rs/)). Linuxda sizga `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `libssl-dev` va `libgtk-3-dev` kerak boʻladi. Android uchun: Android SDK va NDK 27.

Windows-da siz [install-and-run.bat](../../install-and-run.bat) ni ishga tushirishingiz yoki buyruqlarni qo'lda bajarishingiz mumkin:

```bash
npm install
npm run dev       # frontend in browser
npm run tauri dev # full desktop app
```

Tekshiruvlar:

```bash
npx tsc --noEmit
npm test
cd src-tauri && cargo test
```

Chiqarish tuzilmalari:

```bash
npx tauri build --bundles msi,nsis      # Windows
npx tauri build --bundles deb,rpm,appimage # Linux
npx tauri icon "public/Ketharune icon.png" # regenerate icons
```

## Hissa

Ish jarayoni va tekshiruvlar [CONTRIBUTING.md](../../CONTRIBUTING.md) da tasvirlangan. Xatolik hisobotlari va xususiyat gʻoyalari [GitHub Issues](https://github.com/Vestevi/Ketharune/issues) boʻlimiga tegishli.

## Muallif va litsenziya

Muallif: [Vestevi](https://github.com/Vestevi)  
Litsenziya: [GNU GPLv3](../../LICENSE) — © 2026 Vestevi
