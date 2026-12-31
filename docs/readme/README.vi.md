# Ketharune

[English](../../README.md) | [Русский](../../README.ru.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [Italiano](README.it.md) | [العربية](README.ar.md) | [हिन्दी](README.hi.md) | [Bahasa Indonesia](README.id.md) | [Türkçe](README.tr.md) | **Tiếng Việt** | [日本語](README.ja.md) | [中文](README.zh.md) | [한국어](README.ko.md) | [Հայերեն](README.hy.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [Oʻzbekcha](README.uz.md) | [Azərbaycanca](README.az.md) | [Кыргызча](README.ky.md) | [Тоҷикӣ](README.tg.md) | [Türkmençe](README.tk.md) | [Română](README.ro.md) | [ქართული](README.ka.md)

![Ketharune](../../public/Ketharune%20icon.png)

Ketharune là không gian làm việc dành cho máy tính để bàn và thiết bị di động đầu tiên tại địa phương dành cho các nhà văn, nhà biên kịch, nhà nghiên cứu và nhà xây dựng thế giới.

Tất cả các dự án, cài đặt và tệp âm thanh đều nằm hoàn toàn trên máy tính hoặc điện thoại của bạn. Không có đám mây, không có đăng ký và không có phép đo từ xa.

Phiên bản: **v0.3.5** | Giấy phép: **GPL-3.0** | Tác giả: **Vestevi**

## Có gì mới trong v0.3.5

- **Mạng liên kết thẻ & Xưởng «Sơ đồ liên kết» (`1:N`, `1:1`, `N:1`, `N:M`)** — kết nối thẻ trên Bảng thẻ với đủ 4 kiểu quan hệ và tự động hợp nhất mạng bắc cầu, đường nối vuông góc gọn gàng hiển thị khi di chuột, cổng nối từ tính và chế độ xem thứ 4 chuyên biệt có thu phóng vector và tự động sắp xếp.
- **Sơ đồ ER SQLite tương tác & Khóa ngoại trực quan** — sắp xếp bảng tự do trên khung ER có thu phóng (`Ctrl+Cuộn`, Vừa màn hình, lưu bố cục riêng từng CSDL) và kéo từ cổng cột sang bảng khác để tạo ràng buộc `FOREIGN KEY` thực (`1:N`, `1:1`, `ON DELETE` / `ON UPDATE`).
- **Nhãn tùy chỉnh cho toàn bộ dự án** — tạo không giới hạn nhãn màu với tên và sắc thái riêng, đồng bộ ngay tại Thuộc tính, Bản thảo (kể cả sửa hàng loạt), Bảng thẻ, Dàn ý, Cơ sở dữ liệu và Đồ thị 2D/3D.
- **Chữ vector sắc nét & Bảng vô hạn 120 FPS mượt mà (`.canvas`)** — loại bỏ nhòe chữ GPU trên thẻ và bảng vẽ; kéo 120 FPS mượt không giật kèm đường căn lề từ tính, nhấp đúp nền trống để tạo ghi chú, đổi tên tùy chỉnh (`F2`) cho thẻ/tệp/liên kết, thu phóng vùng chọn (`Shift+2`), bản đồ thu nhỏ tương tác, Hoàn tác/Làm lại đầy đủ và độ tương phản sáng/tối chuẩn xác.
- **Động cơ Rust + AVX2/SSE4.2, xuất bản sạch & tối ưu Android** — loại bỏ bản sao bộ đệm 64 MB thừa khi ghép/làm mờ 4K, sửa độ sắc nét AVX2 trên pixel trong suốt + `vzeroupper`, loại bỏ JSON thô của artboard/canvas/nhị phân khỏi xuất bản thảo (DOCX/PDF/EPUB/RTF/ODT/HTML/FDX), giới hạn đọc chống zip-bomb, cấu hình bảo mật loopback Android và hướng dẫn tương tác **45 bước**.

## Có gì bên trong

- **Trình chỉnh sửa** — tab tài liệu, chế độ xem phân tách (`Edit / Split / Read`), lệnh gạch chéo (`/`), liên kết wiki (`[[...]]`), nhúng tài liệu (`![[...]]`), chú thích, chuyển đổi, bảng, chú thích cuối trang, hộp kiểm, kiểu chữ thông minh, chuyển đổi kiểu chữ, chế độ sửa đổi, dàn ý tiêu đề, phân tách ở con trỏ, ghi chú hàng ngày, chế độ máy đánh chữ, chế độ lấy nét và in.
- **Kiểm tra chính tả & Ngữ pháp** — công cụ chính tả và ngữ pháp ngoại tuyến với các đề xuất đa dạng, phát hiện bố cục sai, từ đồng nghĩa, hồ sơ hiệu đính, khôi phục `ё` tiếng Nga tùy chọn, từ điển cá nhân và danh sách trắng thuật ngữ dự án.
- **Corkboard** — thẻ cảnh kéo và thả có màu sắc, trạng thái, thẻ, bộ lọc và tóm tắt.
- **Phác thảo** — cây bản thảo, bộ sưu tập thông minh, loại đối tượng và thuộc tính tùy chỉnh.
- **Dòng thời gian** — trình tự thời gian sự kiện và cốt truyện với các mẫu (Cấu trúc ba màn, Hành trình của anh hùng, Kishōtenketsu).
- **Nghiên cứu** — cơ sở dữ liệu về các ký tự, vị trí, mục, nguồn và ghi chú với định dạng trích dẫn (GOST, APA, MLA, Chicago, BibTeX).
- **Bản đồ tư duy** — bản đồ ý tưởng liên kết có màu sắc, lịch sử hoàn tác/làm lại và xuất.
- **Tệp phổ thông & tiện ích mở rộng hiển thị** — **tạo tệp ở bất kỳ định dạng và tiện ích mở rộng nào** (20 danh mục định dạng, hơn 320 tiện ích mở rộng tích hợp cộng với tiện ích mở rộng tùy chỉnh tùy ý) với tính năng tự động phát hiện hai chiều (chọn một định dạng tự động chọn tiện ích mở rộng tối ưu để có chất lượng và khả năng tương thích phổ quát; chọn/nhập bất kỳ tiện ích mở rộng nào tự động phát hiện định dạng của nó) và bộ khởi động nhị phân hợp lệ theo thông số kỹ thuật chính hãng (`.docx`, `.xlsx`, `.pptx`, `.odt`, `.epub`, `.pdf`, `.png`, `.jpg`, `.webp`, `.gif`, `.bmp`, `.ico`, `.wav`, `.mp3`, `.mp4`, `.zip`, `.sqlite`). **Đọc bất kỳ tệp nào ngay bên trong Ketharune**: hình ảnh/SVG (thu phóng và xoay), âm thanh/video (điều khiển tốc độ), PDF, Office & Sách điện tử (`.docx`/`.odt`/`.pptx`/`.epub`/`.fb2`/`.rtf`), bảng tính (`.xlsx`/`.ods`), cơ sở dữ liệu SQLite, kho lưu trữ (`.zip`/`.jar`/`.apk`/`.cbz`), phông chữ (xem trước mẫu trực tiếp), mã/JSON/CSV/HTML, cùng với văn bản UTF-8/chữ ký byte ma thuật/kết xuất Hex & ASCII/chuỗi có thể in cho các tệp nhị phân tùy ý không xác định. Các tiện ích mở rộng hiển thị xuất hiện rõ ràng trên Binder, tab, trình chỉnh sửa, Corkboard, Outline và Inspector, với tính năng nhập kéo và thả của hệ điều hành.
- **Sơ đồ tri thức 2D / 3D** — biểu đồ tốc độ cao cho hàng nghìn nút (lưới băm không gian), **Chế độ Vault so với Chế độ Ketharune đầy đủ** chuyển đổi (giữ nguyên tọa độ và ngữ nghĩa của liên kết Markdown-vault đã nhập), công cụ Hand/Pan (`H`, `Space`, `Alt+Drag` hoặc Kéo phải) để bạn không bao giờ vô tình kéo các nút, bố cục 2D không chồng chéo với các vai trò phân cấp phụ thuộc cấu trúc (`Root / Hub / Bridge / Branch / Leaf / Isolated`) và phông nền vòng/tầng/cụm, hệ thống đa hành tinh chuyên dụng (các hành tinh và vòng không giới hạn, cài đặt trước, lõi hành tinh thư mục/tài liệu, gán vùng trên mỗi nút), bố cục theo cụm, lực, hướng tâm và phân cấp, lựa chọn hộp marquee (`Shift + Drag`), kéo nhóm với hoàn tác/làm lại, mũi tên chỉ hướng, cài đặt trước máy ảnh 3D, chuyển đổi đảo ngược khi kéo chuột 3D, PageRank, số liệu trung tâm, ngắn nhất đường dẫn và xuất SVG/PNG/JSON.
- **Cơ sở dữ liệu & SQL** — SQLite 3 tích hợp, trình thiết kế lược đồ trực quan, bảng điều khiển truy vấn SQL, bốn chế độ xem (`Table`, `Kanban`, `Cards`, `Summary`), bộ lọc, sắp xếp và xuất CSV.
- **Phân tích** — điểm khả năng đọc, độ phức tạp của văn bản, tỷ lệ hội thoại, số lần lặp lại, nhịp độ, số liệu thống kê về phiên viết và các đường sọc.
- **Hướng dẫn ứng dụng tương tác** — hướng dẫn 45 bước tích hợp trên 9 mô-đun với tính năng tìm kiếm TOC trực tiếp bao gồm mọi tính năng của Ketharune.
- **Học viện Viết** — trình xây dựng khóa học được cá nhân hóa (vai trò, định dạng, độ sâu): 38 mô-đun (định dạng 24 cốt lõi + 14), 170 bài học, 85 thuật ngữ thuật ngữ, 42 câu hỏi kiểm tra tuyển chọn (cộng với các bài kiểm tra thuật ngữ động với biện pháp khắc phục có mục tiêu) và 44 bài tập thực hành với khả năng chấm điểm xác định cục bộ ngay lập tức. Có thể truy cập từ màn hình chính theo mặc định, với tùy chọn chuyển đổi bên trong dự án.
- **Trình phát nhạc & môi trường xung quanh** — danh sách phát Lofi Hip Hop đi kèm (50 bài hát), ba bản ghi âm môi trường xung quanh dài 10 phút (mưa, quán cà phê, lò sưởi), tiếng ồn tập trung sâu và âm thanh máy đánh chữ. Tải lên nhạc của riêng bạn (MP3, WAV, OGG, FLAC, M4A), mục yêu thích, danh sách phát tùy chỉnh, hàng đợi Tiếp theo, tìm kiếm ±10 giây, cài đặt trước EQ 3 băng tần, hẹn giờ ngủ với độ mờ dần, âm lượng phần trăm và cửa sổ nổi có thể kéo.
- **Đồng tác giả AI cục bộ (tùy chọn)** — kết nối với Ollama cục bộ (được phát hiện tự động khi khởi động), LM Studio, OpenAI, OpenRouter, Groq hoặc bất kỳ API tương thích với OpenAI nào. Bối cảnh dự án được gửi tới mô hình có thể được xem và chỉnh sửa thủ công.

## Giao diện & Phông chữ

- **Chế độ giao diện người dùng Kính lỏng hoàn toàn** — giao diện kính mờ quang học tùy chọn trên tất cả 5 thiết kế và 3 chủ đề với độ sâu/mờ có thể điều chỉnh (25–100%), 5 sắc thái khúc xạ (`Auto`, `Crystal`, `Aurora`, `Warm`, `Prism`), viền đặc trưng và điểm nổi bật ăn da phản ứng con trỏ tinh tế.
- 5 bố cục giao diện người dùng riêng biệt (Cổ điển, Tối giản, Book Studio, Zen Focus, Cyber ​​Cockpit) với các cấu trúc, cửa sổ và thiết kế trình phát khác nhau.
- 3 chủ đề (sáng, tối, nâu đỏ) và 20 cài đặt trước màu.
- Cài đặt phông chữ độc lập cho văn bản giao diện người dùng, tiêu đề và số/mã đơn cách — tách biệt với phông chữ viết của bạn.
- Hơn 255 phông chữ soạn thảo (201 phông chữ ngoại tuyến cộng với phông chữ hệ thống cổ điển), thư viện với tìm kiếm, danh mục, mục yêu thích và mục nhập phông chữ hệ thống tùy chỉnh.
- Hoạ tiết nền, hình nền tùy chỉnh có độ mờ, bán kính có thể tùy chỉnh, bóng, đường viền, tỷ lệ giao diện người dùng (80–140%), mật độ, CSS tùy chỉnh, cấu hình giao diện đã lưu và nhập/xuất JSON.

## Ngôn ngữ (26)

Giao diện, thông báo phụ trợ, mẫu và Học viện Viết được dịch sang 26 ngôn ngữ:

- Русский, English, Español, Français, Deutsch, Português, Italiano, العربية (RTL), हिन्दी, Bahasa Indonesia, Türkçe, Tiếng Việt, 日本語, 中文, 한국어.
- Հայերեն, Қазақша, Українська, Беларуская, Oʻzbekcha, Azərbaycanca, Кыргызча, Тоҷикӣ, Türkmençe, Română, ქართული.

## Xuất nhập khẩu

- **Xuất:** DOCX, PDF, EPUB, HTML, Markdown, Fountain, ODT, RTF, LaTeX, FDX (`.fdx`), kho lưu trữ bản thảo (`.scriv`), cùng với CSV, OPML 2.0, SVG, PNG và JSON cho bản đồ, đồ thị và cơ sở dữ liệu.
- **Nhập:** mọi loại tệp/tiện ích mở rộng thông qua Binder hoặc kéo và thả, thư mục Markdown (bảo toàn tất cả tiện ích mở rộng, nội dung nhị phân, `.canvas` và tọa độ đồ thị), kho lưu trữ bản thảo (`.scriv`), `.json`, `.txt`, `.md`.

## Cài đặt

Các tệp nhị phân `v0.3.5` dựng sẵn được xuất bản trên [Bản phát hành GitHub](https://github.com/Vestevi/Ketharune/releases). Tổng kiểm tra tính toàn vẹn có trong [SHA256SUMS.txt](../../SHA256SUMS.txt).

### Windows (10/11, x64)

| Lựa chọn | Tài liệu | Ghi chú |
|---|---|---|
| Trình cài đặt (NSIS) | `Ketharune-setup.exe` | Lựa chọn ngôn ngữ và phát hiện phiên bản hiện có |
| Trình cài đặt (MSI) | `Ketharune_0.3.5_x64_en-US.msi` | Gói cài đặt Windows tiêu chuẩn |
| Cầm tay | `Ketharune portable windows v0.3.5.zip` | Không cần cài đặt; `portable.txt` lưu trữ dữ liệu trong `KetharuneData` bên cạnh exe |

### Linux (x64)

Các gói được xây dựng bởi [linux-build.yml](../../.github/workflows/linux-build.yml):

```bash
# Ubuntu / Debian
sudo dpkg -i ketharune_0.3.5_amd64.deb

# Fedora / openSUSE
sudo rpm -i ketharune-0.3.5-1.x86_64.rpm

# AppImage
chmod +x ketharune_0.3.5_amd64.AppImage && ./ketharune_0.3.5_amd64.AppImage
```

### Android (8.0+, APK phát hành có chữ ký)

- `ketharune-0.3.5-arm64-v8a.apk` (thiết bị hiện đại nhất)
- `ketharune-0.3.5-armeabi-v7a.apk` (ARMv7)
- `ketharune-0.3.5-x86_64.apk` / `ketharune-0.3.5-x86.apk` (máy tính bảng và trình mô phỏng x86)
- `ketharune-0.3.5-universal.apk` (APK phổ quát)

## Phím tắt

| Phím tắt | Hoạt động |
|---|---|
| `Ctrl + ,` | Mở/đóng cài đặt từ bất kỳ chế độ xem nào |
| `Ctrl + K` | Bảng lệnh |
| `Ctrl + S` | Lưu dự án |
| `Ctrl + Shift + F` | Tìm và thay thế trên toàn bộ dự án |
| `Ctrl + F` / `Ctrl + H` | Tìm/thay thế trong tài liệu hiện tại |
| `Ctrl + Shift + N` | Bàn di chuột |
| `Ctrl + B` / `Ctrl + I` | In đậm/nghiêng |
| `[[` | Tự động hoàn thành liên kết Wiki |
| `/` | Lệnh gạch chéo trong trình soạn thảo |
| `Alt + ← / →` | Quay lại/chuyển tiếp trong lịch sử tài liệu |
| `Ctrl + Enter` | Thực hiện truy vấn SQL |
| `F11` / `Esc` | Vào/thoát chế độ lấy nét |
| `Ctrl + /` | Danh sách phím tắt |

## Vị trí dữ liệu

- Windows: `%APPDATA%\dev.ketharune.desk\projects`
- Linux: `~/.local/share/dev.ketharune.desk/projects`
- Chế độ di động: `KetharuneData` bên cạnh `Ketharune.exe` (khi có `portable.txt`)
- Cài đặt: `localStorage['ketharune.settings']`
- Nhạc đã tải lên: `IndexedDB` bên trong WebView

## ngăn xếp công nghệ

- Giao diện người dùng: React 18, TypeScript 5.8, Vite 6, Tailwind CSS 3, Zustand, Biểu tượng Lucide
- Phần cuối: Rust, Tauri 2, SQLite 3 (`rusqlite`), `reqwest` (`rustls-tls`), `zip`, `printpdf`
- Nền tảng: Windows (WebView2), Linux (WebKitGTK 4.1), Android (WebView)

## Xây dựng từ nguồn

Yêu cầu: Node.js 18+, Rust 1.82+ và Cargo ([rustup.rs](https://rustup.rs/)). Trên Linux, bạn cũng cần `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `libssl-dev` và `libgtk-3-dev`. Dành cho Android: SDK Android và NDK 27.

Trên Windows, bạn có thể chạy [install-and-run.bat](../../install-and-run.bat) hoặc chạy các lệnh theo cách thủ công:

```bash
npm install
npm run dev       # frontend in browser
npm run tauri dev # full desktop app
```

Kiểm tra:

```bash
npx tsc --noEmit
npm test
cd src-tauri && cargo test
```

Phát hành bản dựng:

```bash
npx tauri build --bundles msi,nsis      # Windows
npx tauri build --bundles deb,rpm,appimage # Linux
npx tauri icon "public/Ketharune icon.png" # regenerate icons
```

## Đóng góp

Quy trình làm việc và kiểm tra được mô tả trong [CONTRIBUTING.md](../../CONTRIBUTING.md). Báo cáo lỗi và ý tưởng về tính năng thuộc về [Vấn đề GitHub](https://github.com/Vestevi/Ketharune/issues).

## Tác giả & Giấy phép

Tác giả: [Vestevi](https://github.com/Vestevi)  
Giấy phép: [GNU GPLv3](../../LICENSE) — © 2026 Vestevi
