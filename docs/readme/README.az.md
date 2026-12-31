# Ketharune

[English](../../README.md) | [Русский](../../README.ru.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [Italiano](README.it.md) | [العربية](README.ar.md) | [हिन्दी](README.hi.md) | [Bahasa Indonesia](README.id.md) | [Türkçe](README.tr.md) | [Tiếng Việt](README.vi.md) | [日本語](README.ja.md) | [中文](README.zh.md) | [한국어](README.ko.md) | [Հայերեն](README.hy.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [Oʻzbekcha](README.uz.md) | **Azərbaycanca** | [Кыргызча](README.ky.md) | [Тоҷикӣ](README.tg.md) | [Türkmençe](README.tk.md) | [Română](README.ro.md) | [ქართული](README.ka.md)

![Ketharune](../../public/Ketharune%20icon.png)

Ketharune yazıçılar, ssenaristlər, tədqiqatçılar və dünya qurucuları üçün yerli-ilk masaüstü və mobil iş sahəsidir.

Bütün layihələr, parametrlər və audio faylları ciddi şəkildə kompüterinizdə və ya telefonunuzda qalır. Bulud yoxdur, abunə yoxdur və telemetriya yoxdur.

Versiya: **v0.3.5** | Lisenziya: **GPL-3.0** | Müəllif: **Vestevi**

## v0.3.5 yenilikləri

- **Kart əlaqə şəbəkələri və «Əlaqələr sxemi» studiyası (`1:N`, `1:1`, `N:1`, `N:M`)** — kartları bütün əlaqə növləri ilə birləşdirin, tranzitiv zəncirlər avtomatik vahid şəbəkəyə yığılır; üzərinə gəldikdə görünən səliqəli ortoqonal xətlər, maqnit portlar və vektor zumlu 4-cü rejim.
- **İnteraktiv SQLite ER-diaqramı və vizual xarici açarlar** — cədvəlləri zumlu ER kətanında düzün (`Ctrl+Çarx`, Sığışdır, hər baza üzrə yadda saxlama) və sütun portundan çəkərək əsl `FOREIGN KEY` (`1:N` / `1:1`, `ON DELETE` / `ON UPDATE`) yaradın.
- **Hər yerdə fərdi layihə etiketləri** — limitsiz adlı və rəngli etiketlər yaradın; İnspektor, Əlyazma (toplu redaktə daxil), Kartlar, Struktur, Verilənlər bazası və 2D/3D Qrafda dərhal istifadə edin.
- **Kəskin vektor mətn və axıcı 120 FPS Sonsuz Kətan (`.canvas`)** — kart və kətanlardakı GPU bulanıqlığı tam aradan qaldırıldı; maqnit düzülüş xətləri ilə 120 FPS sürükləmə, boş sahəyə iki kliklə qeyd əlavə etmə, ad dəyişmə (`F2`), seçilənə zum (`Shift+2`), interaktiv mini-xəritə, tam Undo/Redo və açıq/tünd tema kontrastı.
- **Rust + AVX2/SSE4.2 mühərriki, təmiz eksport və Android gücləndirməsi** — 4K kompozitinq və bulanıqlıqda artıq 64 MB bufer kopyaları silindi, şəffaf piksel AVX2 kəskinliyi + `vzeroupper` düzəldildi, xam artboard/canvas JSON əlyazma eksportundan (DOCX/PDF/EPUB/RTF/ODT/HTML/FDX) çıxarıldı, zip-bomb qoruması, Android loopback təhlükəsizliyi və **45 addımlı** təlim əlavə olundu.

## İçində nə var

- **Redaktor** — sənəd nişanları, bölünmüş görünüş (`Edit / Split / Read`), slash əmrləri (`/`), wiki keçidləri (`[[...]]`), sənəd daxiletmələri (`![[...]]`), işarələr, keçidlər, cədvəllər, alt qeydlər, qeyd qutuları, ağıllı tipoqrafiya, redaktorun konvertasiyası, təftiş rejimi, başlıq konturunda, gündəlik rejimdə, diqqət mərkəzində deyil, çap.
- **Spellcheck & Grammar** — çox variantlı təkliflər, yanlış tərtibatın aşkarlanması, paronimlər, korrektə profilləri, isteğe bağlı rusca `ё` bərpası, şəxsi lüğət və layihə müddətinin ağ siyahısı ilə oflayn qrammatika və orfoqrafiya mühərriki.
- **Corkboard** — rəngləri, statusları, teqləri, filtrləri və konspektləri olan sürükləyib buraxın səhnə kartları.
- **Kontur** — əlyazma ağacı, ağıllı kolleksiyalar, obyekt növləri və fərdi xüsusiyyətlər.
- **Timeline** — hadisə xronologiyası və şablonlarla hekayə qövsləri (Üç Aktlı Struktur, Qəhrəmanın Səyahəti, Kişōtenketsu).
- **Araşdırma** — simvolların, yerlərin, elementlərin, mənbələrin və sitat formatlı qeydlərin verilənlər bazası (GOST, APA, MLA, Chicago, BibTeX).
- **Mind Map** — rənglərlə assosiativ ideya xəritələri, tarixçəni geri alma/təkrar etmə və ixrac.
- **Universal Fayllar və Görünən Genişləndirmələr** — **İstənilən format və genişlənmə faylları yaradın** (20 format kateqoriyası, 320+ daxili genişləndirmə və ixtiyari fərdi genişləndirmələr) iki istiqamətli avtomatik aşkarlama ilə (formatın seçilməsi keyfiyyət və universal uyğunluq üçün onun optimal uzantısını avtomatik seçir; istənilən genişləndirmənin seçilməsi/yazılması onun formatının avtomatik müəyyənləşdirilməsinə və binaların təyin edilməsinə başlamaq) (`.docx`, `.xlsx`, `.pptx`, `.odt`, `.epub`, `.pdf`, `.png`, `.jpg`, `.webp`, `.gif`, `.bmp`, `.ico`, `.wav`, `.mp3`, `.mp3`, @@ `.zip`, `.sqlite`). **İstənilən faylı Ketharune** daxilində oxuyun: şəkillər/SVG (zoom və fırladın), audio/video (sürətə nəzarət), PDF, Ofis və E-Kitablar (`.docx`/`.odt`/`.pptx`/`.epub`/`.fb2`/`.rtf`@), cədvəllər SQLite verilənlər bazası, arxivlər (`.zip`/`.jar`/`.apk`/@`.cbz`), şriftlər (canlı nümunəyə baxış), kod/JSON/CSV/HTML, üstəgəl UTF-8 mətn / sehrli bayt imza / Hex və ASCII dump / naməlum bit üçün çap edilə bilən sətirlər. Görünən genişləndirmələr ƏS-in sürüklə-buraxıb idxalı ilə Binder, tablar, redaktor, Corkboard, Outline və Inspector üzərində təmiz görünür.
- **2D / 3D Bilik Qrafiki** — minlərlə qovşaq üçün yüksək sürətli qrafik (məkan hash şəbəkəsi), **Vault Mode vs Full Ketharune Mode** keçidi (import edilmiş Markdown-vault link semantikasını və koordinatlarını qorumaqla), Hand/Pan aləti (`H`, `Space`, heç vaxt qəzasız `Space`) sürükləmə qovşaqları, struktur asılılıq iyerarxiyası rolları (`Root / Hub / Bridge / Branch / Leaf / Isolated`) və halqa/səviyyə/klaster fonları ilə sıfır üst-üstə düşən 2D layouts, ayrılmış çox planetli sistem (məhdudsuz planetlər və halqalar, əvvəlcədən təyinlər, qovluq/sənəd planet nüvələri, hər düyün zonası təyinatı, güc, radial, radiasiyalı, klasterli) marquee qutusu seçimi (`Shift + Drag`), geri qaytarma/yenidən alma ilə qrup sürükləmə, istiqamətli oxlar, 3D kamera ön ayarları, 3D siçan ilə tərs çevirmə keçidi, PageRank, mərkəzlik ölçüləri, ən qısa yol və SVG / PNG / JSON ixracı.
- **Database & SQL** — daxili SQLite 3, vizual sxem dizayneri, SQL sorğu konsolu, dörd baxış (`Table`, `Kanban`, `Cards`, `Summary`), filtrlər, çeşidləmə və CSV ixracı.
- **Analytics** — oxunaqlılıq xalları, mətn mürəkkəbliyi, dialoq nisbəti, təkrarlar, temp, yazma sessiyası statistikası və xətlər.
- **İnteraktiv Tətbiq Təlimatı** — Ketharune-in hər bir xüsusiyyətini əhatə edən canlı TOC axtarışı ilə 9 modul üzrə daxili 45-addımlı bələdçi.
- **Writing Academy** — fərdiləşdirilmiş kurs qurucusu (rol, format, dərinlik): 38 modul (24 əsas + 14 format), 170 dərs, 85 lüğət termini, 42 seçilmiş viktorina sualı (əlavə olaraq məqsədyönlü düzəlişlə dinamik terminologiya imtahanları) və ani yerli determinist xarakterli 44 praktik məşq. Layihə daxilində isteğe bağlı keçid ilə defolt olaraq əsas ekrandan əlçatandır.
- **Musiqi və Ambient Pleyeri** — yığılmış Lofi Hip Hop pleylist (50 trek), üç 10 dəqiqəlik mühit yazısı (yağış, kafe, kamin), dərin fokus səsi və yazı makinası səsləri. Öz musiqinizi (MP3, WAV, OGG, FLAC, M4A), favoritlərinizi, fərdi çalğı siyahılarınızı, Növbəti növbəyə qədər, ±10 saniyə axtarış, 3 diapazonlu EQ hafızası, sönən yuxu taymerini, faiz həcmini və sürüklənən üzən pəncərəni yükləyin.
- **Yerli AI həmmüəllifi (istəyə görə)** — yerli Ollama (başlanğıcda avtomatik aşkarlanır), LM Studio, OpenAI, OpenRouter, Groq və ya hər hansı OpenAI-a uyğun API-yə qoşulur. Modelə göndərilən layihə konteksti əl ilə baxıla və redaktə edilə bilər.

## Görünüş və Şriftlər

- **Crystal Glass UI rejimi** — tənzimlənən dərinlik/bulanıqlıq (25-100%), 5 refraksiya çalarları (`Auto`, `Crystal`, `Aurora`, @@T3@activ, sub-point@), bütün 5 dizayn və 3 mövzu üzrə isteğe bağlı optik buzlu şüşə interfeysi vurğulayır.
- Fərqli strukturlar, pəncərələr və oyunçu dizaynları ilə 5 fərqli UI tərtibatı (Klassik, Minimal, Kitab Studio, Zen Fokus, Kiber Kokpit).
- 3 mövzu (açıq, tünd, sepiya) və 20 rəng hazırlığı.
- UI mətni, başlıqlar və monospace nömrələr/kod üçün müstəqil şrift parametrləri — yazı şriftinizdən ayrı.
- 255+ redaktor şriftləri (201 oflayn yığılmış və klassik sistem şriftləri), axtarış, kateqoriyalar, sevimlilər və xüsusi sistem şrift girişi ilə qalereya.
- Fon teksturaları, bulanıqlı fərdi fon şəkli, fərdiləşdirilə bilən radiuslar, kölgələr, haşiyələr, UI miqyası (80–140%), sıxlıq, fərdi CSS, saxlanmış görünüş profilləri və JSON idxal/ixrac.

## Dillər (26)

İnterfeys, backend mesajları, şablonlar və Yazı Akademiyası 26 dilə tərcümə olunur:

- Русский, English, Español, Français, Deutsch, Português, Italiano, العربية (RTL), हिन्दी, Bahasa Indonesia, Türkçe, Tiếng Việt, 日本語, 中文, 한국어.
- Հայերեն, Қазақша, Українська, Беларуская, Oʻzbekcha, Azərbaycanca, Кыргызча, Тоҷикӣ, Türkmençe, Română, ქართული.

## İxrac və İdxal

- **İxrac:** DOCX, PDF, EPUB, HTML, Markdown, Fəvvarələr, ODT, RTF, LaTeX, FDX (`.fdx`), əlyazma arxivi (`.scriv`), üstəgəl xəritələr, qrafiklər və verilənlər bazası üçün CSV, OPML 2.0, SVG, PNG və JSON.
- **İdxal:** Binder və ya sürüklə və burax, Markdown qovluqları (bütün genişləndirmələri, ikili aktivləri, `.canvas` və qrafik koordinatları qorumaqla), əlyazma arxivləri (`.scriv`), `.json`, `.txt`, `.md` vasitəsilə istənilən fayl növü/uzantısı.

## Quraşdırma

Əvvəlcədən qurulmuş `v0.3.5` ikili faylları [GitHub Releases](https://github.com/Vestevi/Ketharune/releases) saytında dərc olunur. Bütövlük yoxlama məbləğləri [SHA256SUMS.txt](../../SHA256SUMS.txt) içərisindədir.

### Windows (10/11, x64)

| Seçim | Fayl | Qeydlər |
|---|---|---|
| Quraşdırıcı (NSIS) | `Ketharune-setup.exe` | Dil seçimi və mövcud versiyanın aşkarlanması |
| Quraşdırıcı (MSI) | `Ketharune_0.3.5_x64_en-US.msi` | Standart Windows Quraşdırıcı paketi |
| Portativ | `Ketharune portable windows v0.3.5.zip` | Quraşdırma tələb olunmur; `portable.txt` məlumatları exe-nin yanında `KetharuneData`-da saxlayır |

### Linux (x64)

Paketlər [linux-build.yml](../../.github/workflows/linux-build.yml) tərəfindən qurulur:

```bash
# Ubuntu / Debian
sudo dpkg -i ketharune_0.3.5_amd64.deb

# Fedora / openSUSE
sudo rpm -i ketharune-0.3.5-1.x86_64.rpm

# AppImage
chmod +x ketharune_0.3.5_amd64.AppImage && ./ketharune_0.3.5_amd64.AppImage
```

### Android (8.0+, imzalanmış buraxılış APK)

- `ketharune-0.3.5-arm64-v8a.apk` (ən müasir cihazlar)
- `ketharune-0.3.5-armeabi-v7a.apk` (ARMv7)
- `ketharune-0.3.5-x86_64.apk` / `ketharune-0.3.5-x86.apk` (x86 planşet və emulyatorlar)
- `ketharune-0.3.5-universal.apk` (universal APK)

## Klaviatura Qısayolları

| Qısayol | Fəaliyyət |
|---|---|
| `Ctrl + ,` | İstənilən görünüşdən parametrləri açın/bağlayın |
| `Ctrl + K` | Komanda palitrası |
| `Ctrl + S` | Layihəni yadda saxla |
| `Ctrl + Shift + F` | Bütün layihə üzrə tapın və dəyişdirin |
| `Ctrl + F` / `Ctrl + H` | Cari sənəddə tapın / dəyişdirin |
| `Ctrl + Shift + N` | Scratchpad |
| `Ctrl + B` / `Ctrl + I` | Qalın / kursiv |
| `[[` | Wiki-link avtomatik tamamlama |
| `/` | Redaktorda slash əmrləri |
| `Alt + ← / →` | Sənəd tarixçəsində geri / irəli |
| `Ctrl + Enter` | SQL sorğusunu icra edin |
| `F11` / `Esc` | Fokus rejiminə daxil olun / çıxın |
| `Ctrl + /` | Klaviatura qısa yollarının siyahısı |

## Data Məkanları

- Windows: `%APPDATA%\dev.ketharune.desk\projects`
- Linux: `~/.local/share/dev.ketharune.desk/projects`
- Portativ rejim: `KetharuneData` `Ketharune.exe` yanında (`portable.txt` mövcud olduqda)
- Parametrlər: `localStorage['ketharune.settings']`
- Yüklənmiş musiqi: `IndexedDB` WebView daxilində

## Tech Stack

- Frontend: React 18, TypeScript 5.8, Vite 6, Tailwind CSS 3, Zustand, Lucide Icons
- Backend: Rust, Tauri 2, SQLite 3 (`rusqlite`), `reqwest` (`rustls-tls`), `zip`, `printpdf`
- Platformalar: Windows (WebView2), Linux (WebKitGTK 4.1), Android (WebView)

## Mənbədən bina

Tələblər: Node.js 18+, Rust 1.82+ və Yük ([rustup.rs](https://rustup.rs/)). Linux-da sizə `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `libssl-dev` və `libgtk-3-dev` lazımdır. Android üçün: Android SDK və NDK 27.

Windows-da siz [install-and-run.bat](../../install-and-run.bat) və ya əmrləri əl ilə icra edə bilərsiniz:

```bash
npm install
npm run dev       # frontend in browser
npm run tauri dev # full desktop app
```

Çeklər:

```bash
npx tsc --noEmit
npm test
cd src-tauri && cargo test
```

Buraxılış quruluşları:

```bash
npx tauri build --bundles msi,nsis      # Windows
npx tauri build --bundles deb,rpm,appimage # Linux
npx tauri icon "public/Ketharune icon.png" # regenerate icons
```

## Töhfə vermək

İş axını və yoxlamalar [CONTRIBUTING.md](../../CONTRIBUTING.md)-da təsvir edilmişdir. Baq hesabatları və xüsusiyyət ideyaları [GitHub Problemləri](https://github.com/Vestevi/Ketharune/issues) bölməsinə aiddir.

## Müəllif və Lisenziya

Müəllif: [Vestevi](https://github.com/Vestevi)  
Lisenziya: [GNU GPLv3](../../LICENSE) — © 2026 Vestevi
