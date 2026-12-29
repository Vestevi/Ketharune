# Ketharune

[English](../../README.md) | [Русский](../../README.ru.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [Italiano](README.it.md) | [العربية](README.ar.md) | [हिन्दी](README.hi.md) | **Bahasa Indonesia** | [Türkçe](README.tr.md) | [Tiếng Việt](README.vi.md) | [日本語](README.ja.md) | [中文](README.zh.md) | [한국어](README.ko.md) | [Հայերեն](README.hy.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [Oʻzbekcha](README.uz.md) | [Azərbaycanca](README.az.md) | [Кыргызча](README.ky.md) | [Тоҷикӣ](README.tg.md) | [Türkmençe](README.tk.md) | [Română](README.ro.md) | [ქართული](README.ka.md)

![Ketharune](../../public/Ketharune%20icon.png)

Ketharune adalah ruang kerja desktop dan seluler lokal pertama untuk penulis, penulis skenario, peneliti, dan pembangun dunia.

Semua proyek, pengaturan, dan file audio tetap ada di komputer atau ponsel Anda. Tanpa cloud, tanpa langganan, dan tanpa telemetri.

Versi: **v0.3.0** | Lisensi: **GPL-3.0** | Penulis: **Vestevi**

## Yang Baru di v0.3.0

- **Jaringan Relasi Kartu & Studio «Diagram Tautan» (`1:N`, `1:1`, `N:1`, `N:M`)** — hubungkan kartu di Papan Kartu dengan semua kardinalitas dan penyatuan otomatis jaringan transitif, garis ortogonal rapi saat kursor diarahkan, port magnetis, serta tampilan ke-4 khusus dengan zoom vektor dan tata letak otomatis.
- **Diagram ER SQLite Interaktif & Foreign Key Visual** — susun tabel bebas di kanvas ER dengan zoom (`Ctrl+Roda`, Pas ke layar, tata letak tersimpan per basis data) dan seret dari port kolom ke tabel lain untuk membuat `FOREIGN KEY` asli (`1:N` & `1:1`, `ON DELETE` / `ON UPDATE`).
- **Label Proyek Kustom di Mana Saja** — buat label berwarna tanpa batas dengan nama dan warna bebas yang langsung aktif di Inspektur, Naskah (termasuk edit massal), Kartu, Kerangka, Basis Data, dan Grafik 2D/3D.
- **Teks Vektor Tajam & Kanvas Tak Terbatas 120 FPS (`.canvas`)** — buram GPU pada kartu dan kanvas dihilangkan; seret mulus 120 FPS dengan panduan sejajar magnetis, klik ganda latar untuk membuat catatan, ubah nama (`F2`) untuk kartu/file/tautan, zoom ke pilihan (`Shift+2`), minimap interaktif, Undo/Redo lengkap, serta kontras tema terang/gelap yang tajam.
- **Mesin Rust + AVX2/SSE4.2, Ekspor Bersih & Penguatan Android** — menghilangkan salinan buffer 64 MB berlebih pada kompositing & blur 4K, memperbaiki ketajaman AVX2 piksel transparan + `vzeroupper`, mengecualikan JSON artboard/kanvas/biner dari ekspor naskah (DOCX/PDF/EPUB/RTF/ODT/HTML/FDX), batas baca anti zip-bomb, konfigurasi loopback Android, dan tutorial interaktif **45 langkah**.

## Apa yang ada di dalamnya

- **Editor** — tab dokumen, tampilan terpisah (`Edit / Split / Read`), perintah garis miring (`/`), tautan wiki (`[[...]]`), penyematan dokumen (`![[...]]`), info, tombol alih, tabel, catatan kaki, kotak centang, tipografi cerdas, konversi huruf besar/kecil, mode revisi, garis besar judul, pembagian pada kursor, catatan harian, mode mesin tik, mode fokus, dan pencetakan.
- **Pemeriksa Ejaan & Tata Bahasa** — mesin tata bahasa dan ejaan offline dengan saran multi-varian, deteksi tata letak yang salah, paronim, profil pengoreksian, pemulihan `ё` bahasa Rusia opsional, kamus pribadi, dan daftar putih istilah proyek.
- **Corkboard** — kartu adegan seret dan lepas dengan warna, status, tag, filter, dan sinopsis.
- **Garis Besar** — pohon manuskrip, koleksi cerdas, jenis objek, dan properti khusus.
- **Garis Waktu** — kronologi peristiwa dan alur cerita dengan templat (Struktur Tiga Babak, Perjalanan Pahlawan, Kishōtenketsu).
- **Penelitian** — database karakter, lokasi, item, sumber, dan catatan dengan format kutipan (GOST, APA, MLA, Chicago, BibTeX).
- **Peta Pikiran** — peta ide asosiatif dengan warna, riwayat pembatalan/ulang, dan ekspor.
- **File Universal & Ekstensi Terlihat** — **membuat file dalam format dan ekstensi apa pun** (20 kategori format, 320+ ekstensi bawaan plus ekstensi khusus arbitrer) dengan deteksi otomatis dua arah (memilih format secara otomatis memilih ekstensi optimalnya untuk kualitas dan kompatibilitas universal; memilih/mengetik ekstensi apa pun akan mendeteksi formatnya secara otomatis) dan starter biner asli yang valid dengan spesifikasi (`.docx`, `.xlsx`, `.pptx`, `.odt`, `.epub`, `.pdf`, `.png`, `.jpg`, `.webp`, `.gif`, `.bmp`, `.ico`, `.wav`, `.mp3`, `.mp4`, `.zip`, `.sqlite`). **Baca file apa pun langsung di dalam Ketharune**: gambar/SVG (zoom & putar), audio/video (kontrol kecepatan), PDF, Office & E-Book (`.docx`/`.odt`/`.pptx`/`.epub`/`.fb2`/`.rtf`), spreadsheet (`.xlsx`/`.ods`), database SQLite, arsip (`.zip`/`.jar`/`.apk`/`.cbz`), font (pratinjau spesimen langsung), kode/JSON/CSV/HTML, ditambah teks UTF-8 / tanda tangan byte-ajaib / dump Hex & ASCII / string yang dapat dicetak untuk biner acak yang tidak diketahui. Ekstensi yang terlihat muncul dengan rapi di seluruh Binder, tab, editor, Corkboard, Outline, dan Inspector, dengan impor drag-and-drop OS.
- **Grafik Pengetahuan 2D / 3D** — grafik berkecepatan tinggi untuk ribuan node (kisi hash spasial), **Mode Vault vs Mode Penuh Ketharune** (mempertahankan semantik dan koordinat tautan Markdown-vault yang diimpor), alat Tangan/Pan (`H`, `Space`, `Alt+Drag`, atau Seret kanan) sehingga Anda tidak akan pernah menyeret simpul secara tidak sengaja, tata letak 2D yang tidak tumpang tindih dengan peran hierarki ketergantungan struktural (`Root / Hub / Bridge / Branch / Leaf / Isolated`) dan latar belakang ring/tier/cluster, sistem multi-planet khusus (planet dan cincin tak terbatas, preset, inti planet folder/dokumen, penetapan zona per-node), tata letak berkerumun, gaya, radial, dan hierarki, pemilihan kotak tenda (`Shift + Drag`), penarikan grup dengan undo/redo, panah arah, preset kamera 3D, tombol pembalik seret mouse 3D, PageRank, metrik sentralitas, jalur terpendek, dan ekspor SVG / PNG / JSON.
- **Database & SQL** — SQLite 3 bawaan, perancang skema visual, konsol kueri SQL, empat tampilan (`Table`, `Kanban`, `Cards`, `Summary`), filter, pengurutan, dan ekspor CSV.
- **Analitik** — skor keterbacaan, kompleksitas teks, rasio dialog, pengulangan, tempo, statistik sesi penulisan, dan coretan.
- **Tutorial Aplikasi Interaktif** — panduan 45 langkah bawaan dalam 9 modul dengan pencarian TOC langsung yang mencakup setiap fitur Ketharune.
- **Akademi Menulis** — pembuat kursus yang dipersonalisasi (peran, format, kedalaman): 38 modul (24 inti + 14 format), 170 pelajaran, 85 istilah glosarium, 42 pertanyaan kuis yang dikurasi (ditambah ujian terminologi dinamis dengan remediasi yang ditargetkan), dan 44 latihan praktik dengan penilaian deterministik lokal instan. Dapat diakses dari layar beranda secara default, dengan tombol opsional di dalam proyek.
- **Music & Ambient Player** — paket playlist Lofi Hip Hop (50 lagu), tiga rekaman ambient berdurasi 10 menit (hujan, kafe, perapian), kebisingan fokus dalam, dan suara mesin tik. Unggah musik Anda sendiri (MP3, WAV, OGG, FLAC, M4A), favorit, daftar putar khusus, antrean Berikutnya, pencarian ±10 detik, preset EQ 3-band, pengatur waktu tidur dengan fade-out, volume persentase, dan jendela mengambang yang dapat diseret.
- **Rekan Penulis AI Lokal (opsional)** — terhubung ke Ollama lokal (terdeteksi otomatis saat startup), LM Studio, OpenAI, OpenRouter, Groq, atau API apa pun yang kompatibel dengan OpenAI. Konteks proyek yang dikirim ke model dapat dilihat dan diedit secara manual.

## Penampilan & Font

- **Mode UI Kaca Cair Penuh** — antarmuka kaca buram optik opsional di seluruh 5 desain dan 3 tema dengan kedalaman/buram yang dapat disesuaikan (25–100%), 5 warna refraksi (`Auto`, `Crystal`, `Aurora`, `Warm`, `Prism`), pelek specular, dan highlight kaustik reaktif penunjuk yang halus.
- 5 tata letak UI berbeda (Klasik, Minimal, Studio Buku, Fokus Zen, Kokpit Cyber) dengan struktur, jendela, dan desain pemutar berbeda.
- 3 tema (terang, gelap, sepia) dan 20 preset warna.
- Pengaturan font independen untuk teks UI, judul, dan nomor/kode monospace — terpisah dari font tulisan Anda.
- 255+ font editor (201 dibundel offline ditambah font sistem klasik), galeri dengan pencarian, kategori, favorit, dan entri font sistem khusus.
- Tekstur latar belakang, gambar latar belakang khusus dengan buram, jari-jari yang dapat disesuaikan, bayangan, batas, skala UI (80–140%), kepadatan, CSS khusus, profil tampilan tersimpan, dan impor/ekspor JSON.

## Bahasa (26)

Antarmuka, pesan backend, templat, dan Akademi Penulisan diterjemahkan ke dalam 26 bahasa:

- Русский, English, Español, Français, Deutsch, Português, Italiano, العربية (RTL), हिन्दी, Bahasa Indonesia, Türkçe, Tiếng Việt, 日本語, 中文, 한국어.
- Հայերեն, Қазақша, Українська, Беларуская, Oʻzbekcha, Azərbaycanca, Кыргызча, Тоҷикӣ, Türkmençe, Română, ქართული.

## Ekspor & Impor

- **Ekspor:** DOCX, PDF, EPUB, HTML, Markdown, Fountain, ODT, RTF, LaTeX, FDX (`.fdx`), arsip manuskrip (`.scriv`), ditambah CSV, OPML 2.0, SVG, PNG, dan JSON untuk peta, grafik, dan database.
- **Impor:** jenis file/ekstensi apa pun melalui Binder atau drag-and-drop, folder Markdown (mempertahankan semua ekstensi, aset biner, `.canvas`, dan koordinat grafik), arsip manuskrip (`.scriv`), `.json`, `.txt`, `.md`.

## Instalasi

Biner `v0.3.0` bawaan dipublikasikan di [Rilis GitHub](https://github.com/Vestevi/Ketharune/releases). Checksum integritas ada di [SHA256SUMS.txt](../../SHA256SUMS.txt).

### Windows (10/11, x64)

| Pilihan | Mengajukan | Catatan |
|---|---|---|
| Pemasang (NSIS) | `Ketharune-setup.exe` | Pemilihan bahasa dan deteksi versi yang ada |
| Pemasang (MSI) | `Ketharune_0.3.0_x64_en-US.msi` | Paket Penginstal Windows standar |
| Portabel | `Ketharune portable windows v0.3.0.zip` | Tidak diperlukan instalasi; `portable.txt` menyimpan data di `KetharuneData` di sebelah exe |

### Linux (x64)

Paket dibuat oleh [linux-build.yml](../../.github/workflows/linux-build.yml):

```bash
# Ubuntu / Debian
sudo dpkg -i ketharune_0.3.0_amd64.deb

# Fedora / openSUSE
sudo rpm -i ketharune-0.3.0-1.x86_64.rpm

# AppImage
chmod +x ketharune_0.3.0_amd64.AppImage && ./ketharune_0.3.0_amd64.AppImage
```

### Android (8.0+, APK rilis bertanda tangan)

- `ketharune-0.3.0-arm64-v8a.apk` (sebagian besar perangkat modern)
- `ketharune-0.3.0-armeabi-v7a.apk` (ARMv7)
- `ketharune-0.3.0-x86_64.apk` / `ketharune-0.3.0-x86.apk` (tablet dan emulator x86)
- `ketharune-0.3.0-universal.apk` (APK universal)

## Pintasan Papan Ketik

| Jalan pintas | Tindakan |
|---|---|
| `Ctrl + ,` | Buka / tutup pengaturan dari tampilan mana pun |
| `Ctrl + K` | Palet perintah |
| `Ctrl + S` | Simpan proyek |
| `Ctrl + Shift + F` | Temukan dan ganti di seluruh proyek |
| `Ctrl + F` / `Ctrl + H` | Temukan / ganti di dokumen saat ini |
| `Ctrl + Shift + N` | Papan penggaris |
| `Ctrl + B` / `Ctrl + I` | Tebal / miring |
| `[[` | Pelengkapan otomatis tautan wiki |
| `/` | Perintah garis miring di editor |
| `Alt + ← / →` | Mundur/maju dalam riwayat dokumen |
| `Ctrl + Enter` | Jalankan kueri SQL |
| `F11` / `Esc` | Masuk / keluar dari mode fokus |
| `Ctrl + /` | Daftar pintasan keyboard |

## Lokasi Data

- Jendela: `%APPDATA%\dev.ketharune.desk\projects`
- Linux: `~/.local/share/dev.ketharune.desk/projects`
- Mode portabel: `KetharuneData` di sebelah `Ketharune.exe` (bila `portable.txt` ada)
- Pengaturan: `localStorage['ketharune.settings']`
- Musik yang diunggah: `IndexedDB` di dalam WebView

## Tumpukan Teknologi

- Bagian Depan: React 18, TypeScript 5.8, Vite 6, Tailwind CSS 3, Zustand, Lucide Icons
- Bagian Belakang: Rust, Tauri 2, SQLite 3 (`rusqlite`), `reqwest` (`rustls-tls`), `zip`, `printpdf`
- Platform: Windows (WebView2), Linux (WebKitGTK 4.1), Android (WebView)

## Membangun dari Sumber

Persyaratan: Node.js 18+, Rust 1.82+, dan Cargo ([rustup.rs](https://rustup.rs/)). Di Linux Anda juga memerlukan `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `libssl-dev`, dan `libgtk-3-dev`. Untuk Android: Android SDK dan NDK 27.

Di Windows Anda dapat menjalankan [install-and-run.bat](../../install-and-run.bat) atau menjalankan perintah secara manual:

```bash
npm install
npm run dev       # frontend in browser
npm run tauri dev # full desktop app
```

Cek:

```bash
npx tsc --noEmit
npm test
cd src-tauri && cargo test
```

Versi rilis:

```bash
npx tauri build --bundles msi,nsis      # Windows
npx tauri build --bundles deb,rpm,appimage # Linux
npx tauri icon "public/Ketharune icon.png" # regenerate icons
```

## Berkontribusi

Alur kerja dan pemeriksaan dijelaskan di [CONTRIBUTING.md](../../CONTRIBUTING.md). Laporan bug dan ide fitur termasuk dalam [Masalah GitHub](https://github.com/Vestevi/Ketharune/issues).

## Penulis & Lisensi

Penulis: [Vestevi](https://github.com/Vestevi)  
Lisensi: [GNU GPLv3](../../LICENSE) — © 2026 Vestevi
