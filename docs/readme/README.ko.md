# Ketharune

[English](../../README.md) | [Русский](../../README.ru.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [Italiano](README.it.md) | [العربية](README.ar.md) | [हिन्दी](README.hi.md) | [Bahasa Indonesia](README.id.md) | [Türkçe](README.tr.md) | [Tiếng Việt](README.vi.md) | [日本語](README.ja.md) | [中文](README.zh.md) | **한국어** | [Հայերեն](README.hy.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [Oʻzbekcha](README.uz.md) | [Azərbaycanca](README.az.md) | [Кыргызча](README.ky.md) | [Тоҷикӣ](README.tg.md) | [Türkmençe](README.tk.md) | [Română](README.ro.md) | [ქართული](README.ka.md)

![Ketharune](../../public/Ketharune%20icon.png)

Ketharune은 작가, 시나리오 작가, 연구원, 월드빌더를 위한 로컬 우선 데스크톱 및 모바일 작업 공간입니다.

모든 프로젝트, 설정 및 오디오 파일은 컴퓨터나 휴대폰에만 엄격하게 보관됩니다. 클라우드도, 구독도, 원격 측정도 없습니다.

버전: **v0.3.0** | 라이센스: **GPL-3.0** | 작성자: **Vestevi**

## v0.3.0 새로운 기능

- **카드 관계 네트워크 및 «연결 도식» 스튜디오 (`1:N`, `1:1`, `N:1`, `N:M`)** — 코르크보드에서 4가지 카디널리티로 카드를 연결하고 이어진 체인을 자동으로 단일 네트워크로 통합합니다. 평소에는 호버 시에만 보이는 깔끔한 직교 배선, 자석 포트, 자동 배치와 선명한 벡터 줌을 갖춘 전용 4번째 뷰를 제공합니다.
- **대화형 SQLite ER 다이어그램 및 시각적 외래 키** — 줌 지원 ER 캔버스(`Ctrl+휠`, 화면 맞춤, DB별 배치 저장)에서 테이블을 배치하고 열 포트를 드래그해 실제 `FOREIGN KEY` 제약(`1:N` / `1:1`, `ON DELETE` / `ON UPDATE`)을 즉시 생성합니다.
- **프로젝트 전체 사용자 지정 라벨** — 원하는 이름과 색상의 라벨을 무제한 생성해 인스펙터, 바인더(일괄 변경 포함), 코르크보드, 개요, 데이터베이스, 2D/3D 그래프 전반에 바로 적용합니다.
- **선명한 벡터 텍스트 및 120 FPS 무한 캔버스 (`.canvas`)** — 카드와 캔버스의 GPU 흐림을 완전히 해결했습니다. 자석 정렬 가이드가 포함된 120 FPS 드래그, 빈 배경 더블클릭으로 빠른 메모 생성, 메모/파일/링크 이름 변경(`F2`), 선택 영역 확대(`Shift+2`), 접이식 미니맵, 전체 실행 취소/다시 실행 및 라이트/다크 대비 최적화를 지원합니다.
- **Rust + AVX2/SSE4.2 엔진, 원고 내보내기 무결성 및 Android 강화** — 4K 합성·블러의 불필요한 64MB 버퍼 복사를 제거하고 투명 픽셀 AVX2 선명화 + `vzeroupper`를 수정했으며, 원고 내보내기(DOCX/PDF/EPUB/RTF/ODT/HTML/FDX)에서 아트보드/canvas 원본 JSON 유출을 차단하고, ZIP 폭탄 방어·Android 루프백 보안 구성 및 **45단계** 대화형 튜토리얼을 추가했습니다.

## 안에 무엇이 들어있나요?

- **편집기** — 문서 탭, 분할 보기(`Edit / Split / Read`), 슬래시 명령(`/`), 위키 링크(`[[...]]`), 문서 삽입(`![[...]]`), 콜아웃, 토글, 표, 각주, 확인란, 스마트 타이포그래피, 대소문자 변환, 수정 모드, 제목 개요, 커서에서 분할, 일일 메모, 타자기 모드, 포커스 모드 및 인쇄.
- **맞춤법 검사 및 문법** — 다중 변형 제안, 잘못된 레이아웃 감지, 동의어, 교정 프로필, 선택적 러시아어 `ё` 복원, 개인 사전 및 프로젝트 용어 허용 목록을 갖춘 오프라인 문법 및 맞춤법 엔진입니다.
- **코르크보드** — 색상, 상태, 태그, 필터 및 개요가 포함된 장면 카드를 드래그 앤 드롭하세요.
- **개요** — 원고 트리, 스마트 컬렉션, 개체 유형 및 사용자 정의 속성.
- **타임라인** — 템플릿을 사용한 이벤트 연대기 및 스토리 구성(3막 구조, 영웅의 여정, Kishōtenketsu).
- **연구** — 인용 형식(GOST, APA, MLA, Chicago, BibTeX)이 포함된 문자, 위치, 항목, 출처 및 메모의 데이터베이스입니다.
- **마인드 맵** — 색상, 실행 취소/다시 실행 내역 및 내보내기가 포함된 연관 아이디어 맵입니다.
- **범용 파일 및 표시되는 확장자** — 양방향 자동 감지(형식을 선택하면 품질 및 범용 호환성을 위한 최적의 확장자가 자동 선택되고 확장자를 선택/입력하면 해당 형식이 자동 감지됨) 및 정품 사양에 맞는 바이너리 스타터(`.docx`, `.xlsx`, `.pptx`, `.odt`, `.epub`, `.pdf`, `.png`, `.jpg`, `.webp`, `.gif`, `.bmp`, `.ico`, `.wav`, `.mp3`, `.mp4`, `.zip`, `.sqlite`). **Ketharune 내부의 모든 파일 읽기**: 이미지/SVG(확대/축소 및 회전), 오디오/비디오(속도 제어), PDF, Office 및 E-Book(`.docx`/`.odt`/`.pptx`/`.epub`/`.fb2`/`.rtf`), 스프레드시트(`.xlsx`/`.ods`), SQLite 데이터베이스, 아카이브(`.zip`/`.jar`/`.apk`/`.cbz`), 글꼴(실시간 표본 미리보기), 코드/JSON/CSV/HTML, UTF-8 텍스트/매직 바이트 서명/16진수 및 ASCII 덤프/알 수 없는 임의 바이너리에 대한 인쇄 가능한 문자열. 표시되는 확장은 OS 드래그 앤 드롭 가져오기를 통해 바인더, 탭, 편집기, 코르크보드, 개요 및 검사기 전반에 걸쳐 깔끔하게 표시됩니다.
- **2D/3D 지식 그래프** — 수천 개의 노드에 대한 고속 그래프(공간 해시 그리드), **Vault 모드 대 전체 Ketharune 모드** 토글(가져온 Markdown-vault 링크 의미 및 좌표 유지), Hand/Pan 도구(`H`, `Space`, `Alt+Drag` 또는 오른쪽 드래그) 실수로 노드를 드래그하지 않도록 함, 구조적 종속성 계층 역할이 있는 중복되지 않는 2D 레이아웃 (`Root / Hub / Bridge / Branch / Leaf / Isolated`) 및 링/계층/클러스터 배경, 전용 다중 행성 시스템(무제한 행성 및 고리, 사전 설정, 폴더/문서 행성 코어, 노드별 영역 할당), 클러스터링, 힘, 방사형 및 계층적 레이아웃, 선택 윤곽 상자 선택(`Shift + Drag`), 실행 취소/다시 실행을 통한 그룹 드래그, 방향 화살표, 3D 카메라 사전 설정, 3D 마우스 드래그 반전 토글, PageRank, 중심성 측정항목, 최단 경로 및 SVG/PNG/JSON 내보내기.
- **데이터베이스 및 SQL** — 내장된 SQLite 3, 시각적 스키마 디자이너, SQL 쿼리 콘솔, 4개의 보기(`Table`, `Kanban`, `Cards`, `Summary`), 필터, 정렬 및 CSV 내보내기.
- **분석** — 가독성 점수, 텍스트 복잡성, 대화 비율, 반복, 속도, 쓰기 세션 통계 및 연속.
- **대화형 앱 튜토리얼** — Ketharune의 모든 기능을 다루는 실시간 TOC 검색이 포함된 9개 모듈에 걸쳐 내장된 45단계 가이드입니다.
- **Writing Academy** — 맞춤형 코스 작성기(역할, 형식, 깊이): 모듈 38개(코어 24개 + 형식 14개), 강의 170개, 용어집 용어 85개, 큐레이트된 퀴즈 질문 42개(목표 수정이 포함된 동적 용어 시험 포함), 즉각적인 로컬 결정론적 채점이 가능한 실습 44개. 기본적으로 홈 화면에서 액세스할 수 있으며 프로젝트 내에서 선택적인 토글을 사용할 수 있습니다.
- **음악 및 주변 플레이어** — Lofi 힙합 재생 목록(트랙 50개), 10분 길이의 주변 녹음 3개(비, 카페, 벽난로), 딥 포커스 노이즈 및 타자기 소리가 번들로 제공됩니다. 자신만의 음악(MP3, WAV, OGG, FLAC, M4A), 즐겨찾기, 사용자 정의 재생 목록, 다음 재생 목록, ±10초 탐색, 3밴드 EQ 사전 설정, 페이드 아웃 기능이 있는 절전 타이머, 볼륨 비율 및 드래그 가능한 부동 창을 업로드하세요.
- **로컬 AI 공동 작성자(선택 사항)** — 로컬 Ollama(시작 시 자동 감지), LM Studio, OpenAI, OpenRouter, Groq 또는 모든 OpenAI 호환 API에 연결됩니다. 모델로 전송된 프로젝트 컨텍스트를 수동으로 보고 편집할 수 있습니다.

## 모양 및 글꼴

- **전체 액체 유리 UI 모드** — 조정 가능한 깊이/흐림(25~100%), 5가지 굴절 색조(`Auto`, `Crystal`, `Aurora`, `Warm`, `Prism`), 반사 림 및 미묘한 포인터 반응 가성 하이라이트를 갖춘 5가지 디자인과 3가지 테마 전체에 대한 선택적인 광학 반투명 유리 인터페이스입니다.
- 다양한 구조, 창 및 플레이어 디자인을 갖춘 5가지 UI 레이아웃(Classic, Minimal, Book Studio, Zen Focus, Cyber ​​Cockpit).
- 3가지 테마(밝음, 어두움, 세피아) 및 20가지 색상 사전 설정.
- UI 텍스트, 제목, 고정 폭 숫자/코드에 대한 독립적인 글꼴 설정 - 작성 글꼴과 별개입니다.
- 255개 이상의 편집기 글꼴(201개 오프라인 번들 및 클래식 시스템 글꼴), 검색, 카테고리, 즐겨찾기 및 사용자 정의 시스템 글꼴 항목이 포함된 갤러리.
- 배경 텍스처, 흐림 효과가 있는 사용자 정의 배경 이미지, 사용자 정의 가능한 반경, 그림자, 테두리, UI 크기(80~140%), 밀도, 사용자 정의 CSS, 저장된 모양 프로필 및 JSON 가져오기/내보내기.

## 언어 (26)

인터페이스, 백엔드 메시지, 템플릿 및 작문 아카데미는 26개 언어로 번역됩니다.

- Русский, English, Español, Français, Deutsch, Português, Italiano, العربية (RTL), हिन्दी, Bahasa Indonesia, Türkçe, Tiếng Việt, 日本語, 中文, 한국어.
- Հայերեն, Қазақша, Українська, Беларуская, Oʻzbekcha, Azərbaycanca, Кыргызча, Тоҷикӣ, Türkmençe, Română, ქართული.

## 수출 및 수입

- **내보내기:** DOCX, PDF, EPUB, HTML, Markdown, Fountain, ODT, RTF, LaTeX, FDX(`.fdx`), 원고 아카이브(`.scriv`), 지도, 그래프 및 데이터베이스용 CSV, OPML 2.0, SVG, PNG 및 JSON.
- **가져오기:** 바인더 또는 드래그 앤 드롭을 통한 모든 파일 유형/확장자, 마크다운 폴더(모든 확장자, 바이너리 자산, `.canvas` 및 그래프 좌표 보존), 원고 아카이브(`.scriv`), `.json`, `.txt`, `.md`.

## 설치

사전 빌드된 `v0.3.0` 바이너리는 [GitHub 릴리스](https://github.com/Vestevi/Ketharune/releases)에 게시됩니다. 무결성 체크섬은 [SHA256SUMS.txt](../../SHA256SUMS.txt)에 있습니다.

### 윈도우즈(10/11, x64)

| 옵션 | 파일 | 메모 |
|---|---|---|
| 설치 프로그램(NSIS) | `Ketharune-setup.exe` | 언어 선택 및 기존 버전 감지 |
| 설치 프로그램(MSI) | `Ketharune_0.3.0_x64_en-US.msi` | 표준 Windows 설치 프로그램 패키지 |
| 가지고 다닐 수 있는 | `Ketharune portable windows v0.3.0.zip` | 설치가 필요하지 않습니다. `portable.txt`은 exe 옆의 `KetharuneData`에 데이터를 저장합니다. |

### 리눅스(x64)

패키지는 [linux-build.yml](../../.github/workflows/linux-build.yml)에 의해 빌드됩니다.

```bash
# Ubuntu / Debian
sudo dpkg -i ketharune_0.3.0_amd64.deb

# Fedora / openSUSE
sudo rpm -i ketharune-0.3.0-1.x86_64.rpm

# AppImage
chmod +x ketharune_0.3.0_amd64.AppImage && ./ketharune_0.3.0_amd64.AppImage
```

### Android(8.0 이상, 서명된 릴리스 APK)

- `ketharune-0.3.0-arm64-v8a.apk`(가장 최신 장치)
- `ketharune-0.3.0-armeabi-v7a.apk` (ARMv7)
- `ketharune-0.3.0-x86_64.apk` / `ketharune-0.3.0-x86.apk`(x86 태블릿 및 에뮬레이터)
- `ketharune-0.3.0-universal.apk`(범용 APK)

## 키보드 단축키

| 지름길 | 행동 |
|---|---|
| `Ctrl + ,` | 모든 보기에서 설정 열기/닫기 |
| `Ctrl + K` | 명령 팔레트 |
| `Ctrl + S` | 프로젝트 저장 |
| `Ctrl + Shift + F` | 전체 프로젝트에서 찾기 및 바꾸기 |
| `Ctrl + F` / `Ctrl + H` | 현재 문서에서 찾기/바꾸기 |
| `Ctrl + Shift + N` | 스크래치패드 |
| `Ctrl + B` / `Ctrl + I` | 굵게/이탤릭체 |
| `[[` | 위키링크 자동완성 |
| `/` | 편집기의 슬래시 명령 |
| `Alt + ← / →` | 문서 기록에서 뒤로/앞으로 |
| `Ctrl + Enter` | SQL 쿼리 실행 |
| `F11` / `Esc` | 초점 모드 시작/종료 |
| `Ctrl + /` | 키보드 단축키 목록 |

## 데이터 위치

- 윈도우: `%APPDATA%\dev.ketharune.desk\projects`
- 리눅스: `~/.local/share/dev.ketharune.desk/projects`
- 휴대용 모드: `Ketharune.exe` 옆 `KetharuneData`(`portable.txt`이 있는 경우)
- 설정: `localStorage['ketharune.settings']`
- 업로드된 음악: WebView 내부 `IndexedDB`

## 기술 스택

- 프런트엔드: React 18, TypeScript 5.8, Vite 6, Tailwind CSS 3, Zustand, Lucide Icons
- 백엔드: Rust, Tauri 2, SQLite 3(`rusqlite`), `reqwest`(`rustls-tls`), `zip`, `printpdf`
- 플랫폼: Windows(WebView2), Linux(WebKitGTK 4.1), Android(WebView)

## 소스에서 빌드

요구 사항: Node.js 18+, Rust 1.82+ 및 Cargo([rustup.rs](https://rustup.rs/)). Linux에서는 `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `libssl-dev` 및 `libgtk-3-dev`도 필요합니다. Android의 경우: Android SDK 및 NDK 27.

Windows에서는 [install-and-run.bat](../../install-and-run.bat)를 실행하거나 명령을 수동으로 실행할 수 있습니다.

```bash
npm install
npm run dev       # frontend in browser
npm run tauri dev # full desktop app
```

체크 무늬:

```bash
npx tsc --noEmit
npm test
cd src-tauri && cargo test
```

릴리스 빌드:

```bash
npx tauri build --bundles msi,nsis      # Windows
npx tauri build --bundles deb,rpm,appimage # Linux
npx tauri icon "public/Ketharune icon.png" # regenerate icons
```

## 기여

작업 흐름과 확인 사항은 [CONTRIBUTING.md](../../CONTRIBUTING.md)에 설명되어 있습니다. 버그 보고서 및 기능 아이디어는 [GitHub 문제](https://github.com/Vestevi/Ketharune/issues)에 속합니다.

## 작성자 및 라이센스

작성자: [Vestevi](https://github.com/Vestevi)  
라이센스: [GNU GPLv3](../../LICENSE) — © 2026 Vestevi
