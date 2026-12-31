# Ketharune

[English](../../README.md) | [Русский](../../README.ru.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [Italiano](README.it.md) | [العربية](README.ar.md) | [हिन्दी](README.hi.md) | [Bahasa Indonesia](README.id.md) | **Türkçe** | [Tiếng Việt](README.vi.md) | [日本語](README.ja.md) | [中文](README.zh.md) | [한국어](README.ko.md) | [Հայերեն](README.hy.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [Oʻzbekcha](README.uz.md) | [Azərbaycanca](README.az.md) | [Кыргызча](README.ky.md) | [Тоҷикӣ](README.tg.md) | [Türkmençe](README.tk.md) | [Română](README.ro.md) | [ქართული](README.ka.md)

![Ketharune](../../public/Ketharune%20icon.png)

Ketharune yazarlar, senaristler, araştırmacılar ve dünya inşaatçıları için yerel öncelikli bir masaüstü ve mobil çalışma alanıdır.

Tüm projeler, ayarlar ve ses dosyaları kesinlikle bilgisayarınızda veya telefonunuzda kalır. Bulut yok, abonelik yok ve telemetri yok.

Sürüm: **v0.3.5** | Lisans: **GPL-3.0** | Yazar: **Vestevi**

## v0.3.5 Yenilikleri

- **Kart İlişki Ağları ve «Bağlantı Şeması» Stüdyosu (`1:N`, `1:1`, `N:1`, `N:M`)** — Kartlar görünümünde tüm kardinalitelerle kart bağlayın, geçişli zincirler otomatik olarak tek ağda birleşsin; üzerine gelince görünen temiz dik açılı çizgiler, manyetik bağlantı noktaları, otomatik yerleşim ve keskin vektör yakınlaştırmalı 4. görünüm.
- **Etkileşimli SQLite ER Diyagramı ve Görsel Foreign Key’ler** — yakınlaştırılabilir ER tuvalinde (`Ctrl+Tekerlek`, Sığdır, veritabanı başına kayıtlı yerleşim) tabloları düzenleyin ve sütun portundan sürükleyerek gerçek `FOREIGN KEY` (`1:N` / `1:1`, `ON DELETE` / `ON UPDATE`) oluşturun.
- **Her Yerde Özel Proje Etiketleri** — sınırsız renkli özel etiket oluşturun; Denetçi, Taslak (toplu düzenleme dahil), Kartlar, Anahat, Veritabanı ve 2D/3D Grafikte anında kullanın.
- **Net Vektör Metin ve Akıcı 120 FPS Sonsuz Tuval (`.canvas`)** — kart ve tuvallerdeki GPU bulanıklığı giderildi; manyetik hizalama kılavuzlarıyla 120 FPS sürükleme, boş alana çift tıklayarak not ekleme, kart/dosya/bağlantı yeniden adlandırma (`F2`), seçime yakınlaştırma (`Shift+2`), açılır mini harita, tam Geri Al/Yinele ve iyileştirilmiş açık/koyu tema kontrastı.
- **Rust + AVX2/SSE4.2 Motoru, Temiz Dışa Aktarım ve Android Güçlendirmesi** — 4K birleştirme ve bulanıklıkta gereksiz 64 MB bellek kopyaları kaldırıldı, şeffaf piksel AVX2 netleştirme + `vzeroupper` düzeltildi, el yazması dışa aktarımlarından (DOCX/PDF/EPUB/RTF/ODT/HTML/FDX) ham artboard/canvas JSON verisi çıkarıldı, zip-bomb koruması, Android loopback ağ güvenliği ve **45 adımlı** etkileşimli eğitim eklendi.

## İçeride ne var

- **Düzenleyici** — belge sekmeleri, bölünmüş görünüm (`Edit / Split / Read`), eğik çizgi komutları (`/`), wiki bağlantıları (`[[...]]`), belge yerleştirmeleri (`![[...]]`), belirtme çizgileri, geçişler, tablolar, dipnotlar, onay kutuları, akıllı tipografi, büyük/küçük harf dönüşümü, revizyon modu, başlık taslağı, imleçte bölme, günlük notlar, daktilo modu, odak modu ve yazdırma.
- **Yazım Denetimi ve Dilbilgisi** — çok değişkenli öneriler, yanlış düzen tespiti, paronimler, redaksiyon profilleri, isteğe bağlı Rusça `ё` restorasyonu, kişisel sözlük ve proje terimi beyaz listesi içeren çevrimdışı dilbilgisi ve yazım motoru.
- **Corkboard** — renkleri, durumları, etiketleri, filtreleri ve özetleri içeren sürükleyip bırakmalı sahne kartları.
- **Anahat** — el yazması ağacı, akıllı koleksiyonlar, nesne türleri ve özel özellikler.
- **Zaman Çizelgesi** — olay kronolojisi ve şablonlarla birlikte hikaye akışları (Üç Perdelik Yapı, Kahramanın Yolculuğu, Kishōtenketsu).
- **Araştırma** — Alıntı biçimlendirmesine (GOST, APA, MLA, Chicago, BibTeX) sahip karakterler, konumlar, öğeler, kaynaklar ve notlardan oluşan veritabanı.
- **Zihin Haritası** — renkleri, geri alma/yineleme geçmişini ve dışa aktarmayı içeren ilişkisel fikir haritaları.
- **Evrensel Dosyalar ve Görünür Uzantılar** — **herhangi bir formatta ve uzantıda dosyalar oluşturun** (20 format kategorisi, 320'den fazla yerleşik uzantı artı isteğe bağlı özel uzantılar) çift yönlü otomatik algılamayla (bir format seçmek, kalite ve evrensel uyumluluk için en uygun uzantıyı otomatik olarak seçer; herhangi bir uzantıyı seçmek/yazmak, formatını otomatik olarak algılar) ve gerçek spesifik geçerli ikili başlatıcılar (`.docx`, `.xlsx`, `.pptx`, `.odt`, `.epub`, `.pdf`, `.png`, `.jpg`, `.webp`, `.gif`, `.bmp`, `.ico`, `.wav`, `.mp3`, `.mp4`, `.zip`, `.sqlite`). **Ketharune** içindeki herhangi bir dosyayı doğrudan okuyun: resimler/SVG (yakınlaştırma ve döndürme), ses/video (hız kontrolü), PDF, Ofis ve E-Kitaplar (`.docx`/`.odt`/`.pptx`/`.epub`/`.fb2`/`.rtf`), elektronik tablolar (`.xlsx`/`.ods`), SQLite veritabanları, arşivler (`.zip`/@`.jar`/`.apk`/`.cbz`), yazı tipleri (canlı örnek önizleme), kod/JSON/CSV/HTML, artı UTF-8 metni / sihirli bayt imzası / Hex ve ASCII dökümü / rastgele bilinmeyen ikili dosyalar için yazdırılabilir dizeler. Görünür uzantılar, işletim sistemi sürükle ve bırak yöntemiyle içe aktarma özelliğiyle Binder, sekmeler, düzenleyici, Corkboard, Outline ve Inspector'da temiz bir şekilde görünür.
- **2B / 3B Bilgi Grafiği** — binlerce düğüm için yüksek hızlı grafik (uzaysal karma ızgara), **Kasa Modu ve Tam Ketharune Modu** geçişi (içe aktarılan Markdown-kasa bağlantısı anlamlarını ve koordinatlarını korur), El/Pan aracı (`H`, `Space`, `Alt+Drag` veya Sağa sürükle) böylece düğümleri yanlışlıkla sürüklemezsiniz, yapısal bağımlılıkla sıfır örtüşmeli 2B düzenler hiyerarşi rolleri (`Root / Hub / Bridge / Branch / Leaf / Isolated`) ve halka/katman/küme arka planları, özel çoklu gezegen sistemi (sınırsız gezegen ve halka, ön ayarlar, klasör/belge gezegen çekirdekleri, düğüm başına bölge ataması), kümelenmiş, kuvvet, radyal ve hiyerarşik düzenler, seçim çerçevesi kutusu seçimi (`Shift + Drag`), geri alma/yineleme ile grup sürükleme, yön okları, 3B kamera ön ayarları, 3B fare sürükleyerek ters çevirme geçiş, PageRank, merkezilik ölçümleri, en kısa yol ve SVG/PNG/JSON dışa aktarımı.
- **Veritabanı ve SQL** — yerleşik SQLite 3, görsel şema tasarımcısı, SQL sorgu konsolu, dört görünüm (`Table`, `Kanban`, `Cards`, `Summary`), filtreler, sıralama ve CSV dışa aktarma.
- **Analitik** — okunabilirlik puanları, metin karmaşıklığı, diyalog oranı, tekrarlar, ilerleme hızı, yazma oturumu istatistikleri ve çizgiler.
- **Etkileşimli Uygulama Eğitimi** — Ketharune'nin tüm özelliklerini kapsayan canlı TOC aramasıyla 9 modülde 45 adımlı yerleşik kılavuz.
- **Yazma Akademisi** — kişiselleştirilmiş kurs oluşturucu (rol, format, derinlik): 38 modül (24 temel + 14 format), 170 ders, 85 sözlük terimi, 42 özel olarak hazırlanmış sınav sorusu (artı hedeflenen iyileştirme ile dinamik terminoloji sınavları) ve anında yerel deterministik derecelendirme ile 44 pratik alıştırma. Projelerin içinde isteğe bağlı bir geçiş ile varsayılan olarak ana ekrandan erişilebilir.
- **Müzik ve Ortam Oynatıcı** — birlikte verilen Lofi Hip Hop çalma listesi (50 parça), üç adet 10 dakikalık ortam kaydı (yağmur, kafe, şömine), derin odak gürültüsü ve daktilo sesleri. Kendi müziğinizi (MP3, WAV, OGG, FLAC, M4A), favorilerinizi, özel çalma listelerinizi, Sıradaki sırayı, ±10 saniyelik aramayı, 3 bantlı EQ ön ayarlarını, yavaş yavaş kapanma özelliğine sahip uyku zamanlayıcısını, yüzde ses düzeyini ve sürüklenebilir kayan pencereyi yükleyin.
- **Yerel AI Ortak Yazar (isteğe bağlı)** — yerel Ollama'ya (başlangıçta otomatik olarak algılanır), LM Studio, OpenAI, OpenRouter, Groq veya herhangi bir OpenAI uyumlu API'ye bağlanır. Modele gönderilen proje içeriği manuel olarak görüntülenebilir ve düzenlenebilir.

## Görünüm ve Yazı Tipleri

- **Tam Sıvı Cam Kullanıcı Arayüzü modu** — ayarlanabilir derinlik/bulanıklık (%25-100), 5 kırılma tonu (`Auto`, `Crystal`, `Aurora`, `Warm`, `Prism`), aynasal çerçeveler ve ince işaretçi tepkimeli kostik vurgular ile 5 tasarımın tamamında ve 3 temada isteğe bağlı optik buzlu cam arayüz.
- Farklı yapılara, pencerelere ve oyuncu tasarımlarına sahip 5 farklı kullanıcı arayüzü düzeni (Klasik, Minimal, Kitap Stüdyosu, Zen Odak, Siber Kokpit).
- 3 tema (açık, koyu, sepya) ve 20 renk ön ayarı.
- Kullanıcı arayüzü metni, başlıklar ve tek aralıklı sayılar/kod için bağımsız yazı tipi ayarları; yazma yazı tipinizden ayrıdır.
- 255'ten fazla düzenleyici yazı tipi (201 paket çevrimdışı artı klasik sistem yazı tipleri), arama, kategoriler, favoriler ve özel sistem yazı tipi girişi içeren galeri.
- Arka plan dokuları, bulanıklık içeren özel arka plan görüntüsü, özelleştirilebilir yarıçaplar, gölgeler, kenarlıklar, kullanıcı arayüzü ölçeği (%80-140), yoğunluk, özel CSS, kayıtlı görünüm profilleri ve JSON içe/dışa aktarma.

## Diller (26)

Arayüz, arka uç mesajları, şablonlar ve Yazma Akademisi 26 dile çevrilmiştir:

- Русский, English, Español, Français, Deutsch, Português, Italiano, العربية (RTL), हिन्दी, Bahasa Indonesia, Türkçe, Tiếng Việt, 日本語, 中文, 한국어.
- Հայերեն, Қазақша, Українська, Беларуская, Oʻzbekcha, Azərbaycanca, Кыргызча, Тоҷикӣ, Türkmençe, Română, ქართული.

## İhracat ve İthalat

- **Dışa aktarma:** DOCX, PDF, EPUB, HTML, Markdown, Fountain, ODT, RTF, LaTeX, FDX (`.fdx`), el yazması arşivi (`.scriv`), artı haritalar, grafikler ve veritabanı için CSV, OPML 2.0, SVG, PNG ve JSON.
- **İçe aktarma:** Binder veya sürükleyip bırakma yoluyla herhangi bir dosya türü/uzantısı, Markdown klasörleri (tüm uzantıları, ikili varlıkları, `.canvas` ve grafik koordinatlarını koruyarak), el yazması arşivleri (`.scriv`), `.json`, `.txt`, `.md`.

## Kurulum

Önceden oluşturulmuş `v0.3.5` ikili dosyaları [GitHub Sürümlerinde](https://github.com/Vestevi/Ketharune/releases) yayınlanır. Bütünlük sağlama toplamları [SHA256SUMS.txt](../../SHA256SUMS.txt) dosyasındadır.

### Windows (10/11, x64)

| Seçenek | Dosya | Notlar |
|---|---|---|
| Yükleyici (NSIS) | `Ketharune-setup.exe` | Dil seçimi ve mevcut sürüm tespiti |
| Yükleyici (MSI) | `Ketharune_0.3.5_x64_en-US.msi` | Standart Windows Installer paketi |
| Taşınabilir | `Ketharune portable windows v0.3.5.zip` | Kurulum gerekmez; `portable.txt`, verileri exe'nin yanındaki `KetharuneData` dizininde saklar |

### Linux (x64)

Paketler [linux-build.yml](../../.github/workflows/linux-build.yml) tarafından oluşturulmuştur:

```bash
# Ubuntu / Debian
sudo dpkg -i ketharune_0.3.5_amd64.deb

# Fedora / openSUSE
sudo rpm -i ketharune-0.3.5-1.x86_64.rpm

# AppImage
chmod +x ketharune_0.3.5_amd64.AppImage && ./ketharune_0.3.5_amd64.AppImage
```

### Android (8.0+, imzalı sürüm APK'ları)

- `ketharune-0.3.5-arm64-v8a.apk` (çoğu modern cihaz)
- `ketharune-0.3.5-armeabi-v7a.apk` (ARMv7)
- `ketharune-0.3.5-x86_64.apk` / `ketharune-0.3.5-x86.apk` (x86 tablet ve emülatörler)
- `ketharune-0.3.5-universal.apk` (evrensel APK)

## Klavye Kısayolları

| Kısayol | Aksiyon |
|---|---|
| `Ctrl + ,` | Ayarları herhangi bir görünümden açma / kapatma |
| `Ctrl + K` | Komut paleti |
| `Ctrl + S` | Projeyi kaydet |
| `Ctrl + Shift + F` | Tüm proje genelinde bul ve değiştir |
| `Ctrl + F` / `Ctrl + H` | Geçerli belgede bul/değiştir |
| `Ctrl + Shift + N` | Karalama defteri |
| `Ctrl + B` / `Ctrl + I` | Kalın / italik |
| `[[` | Wiki bağlantısı otomatik tamamlama |
| `/` | Editördeki eğik çizgi komutları |
| `Alt + ← / →` | Belge geçmişinde geri / ileri |
| `Ctrl + Enter` | SQL sorgusunu yürüt |
| `F11` / `Esc` | Odak moduna girme/çıkma |
| `Ctrl + /` | Klavye kısayolları listesi |

## Veri Konumları

- Windows: `%APPDATA%\dev.ketharune.desk\projects`
- Linux: `~/.local/share/dev.ketharune.desk/projects`
- Taşınabilir mod: `Ketharune.exe` yanında `KetharuneData` (`portable.txt` mevcut olduğunda)
- Ayarlar: `localStorage['ketharune.settings']`
- Yüklenen müzik: `IndexedDB` Web Görünümü içinde

## Teknoloji Yığını

- Ön Uç: React 18, TypeScript 5.8, Vite 6, Tailwind CSS 3, Zustand, Lucide Icons
- Arka uç: Rust, Tauri 2, SQLite 3 (`rusqlite`), `reqwest` (`rustls-tls`), `zip`, `printpdf`
- Platformlar: Windows (WebView2), Linux (WebKitGTK 4.1), Android (WebView)

## Kaynaktan İnşa Etmek

Gereksinimler: Node.js 18+, Rust 1.82+ ve Cargo ([rustup.rs](https://rustup.rs/)). Linux'ta ayrıca `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `libssl-dev` ve `libgtk-3-dev`'ye ihtiyacınız vardır. Android için: Android SDK ve NDK 27.

Windows'ta [install-and-run.bat](../../install-and-run.bat) komutunu çalıştırabilir veya komutları manuel olarak çalıştırabilirsiniz:

```bash
npm install
npm run dev       # frontend in browser
npm run tauri dev # full desktop app
```

Kontroller:

```bash
npx tsc --noEmit
npm test
cd src-tauri && cargo test
```

Sürüm yapıları:

```bash
npx tauri build --bundles msi,nsis      # Windows
npx tauri build --bundles deb,rpm,appimage # Linux
npx tauri icon "public/Ketharune icon.png" # regenerate icons
```

## Katkıda Bulunmak

İş akışı ve kontroller [CONTRIBUTING.md](../../CONTRIBUTING.md) bölümünde açıklanmıştır. Hata raporları ve özellik fikirleri [GitHub Sorunları](https://github.com/Vestevi/Ketharune/issues)'na aittir.

## Yazar ve Lisans

Yazar: [Vestevi](https://github.com/Vestevi)  
Lisans: [GNU GPLv3](../../LICENSE) — © 2026 Vestevi
