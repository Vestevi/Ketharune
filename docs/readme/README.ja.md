# Ketharune

[English](../../README.md) | [Русский](../../README.ru.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [Italiano](README.it.md) | [العربية](README.ar.md) | [हिन्दी](README.hi.md) | [Bahasa Indonesia](README.id.md) | [Türkçe](README.tr.md) | [Tiếng Việt](README.vi.md) | **日本語** | [中文](README.zh.md) | [한국어](README.ko.md) | [Հայերեն](README.hy.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [Oʻzbekcha](README.uz.md) | [Azərbaycanca](README.az.md) | [Кыргызча](README.ky.md) | [Тоҷикӣ](README.tg.md) | [Türkmençe](README.tk.md) | [Română](README.ro.md) | [ქართული](README.ka.md)

![Ketharune](../../public/Ketharune%20icon.png)

Ketharune は、作家、脚本家、研究者、ワールドビルダーのためのローカルファーストのデスクトップおよびモバイル ワークスペースです。

すべてのプロジェクト、設定、オーディオ ファイルはコンピューターまたは携帯電話上に厳密に保存されます。クラウド、サブスクリプション、テレメトリはありません。

バージョン: **v0.3.0** |ライセンス: **GPL-3.0** |作成者: **Vestevi**

## v0.3.0 の新機能

- **カード関連ネットワーク＆「関連図」スタジオ（`1:N`, `1:1`, `N:1`, `N:M`）** — コルクボードで全4種の関係性を結べ、推移的につながるカード群を自動で1つのネットワークへ統合。通常時はホバー表示のクリーンな直交ルート配線、マグネットポート、自動レイアウトと鮮明なベクターズームを備えた専用の第4ビューを搭載。
- **インタラクティブ SQLite ER図＆ビジュアル外部キー** — ズーム対応ERキャンバス（`Ctrl+ホイール`・全体表示・DBごとの配置保存）でテーブルを自由に並べ、列ポートからのドラッグ操作だけで本物の `FOREIGN KEY` 制約（`1:N` / `1:1`、`ON DELETE` / `ON UPDATE`）を作成。
- **プロジェクト独自のカスタムラベル** — 自由な名前と色のラベルを無制限に作成でき、インスペクタ・バインダー（一括編集含む）・コルクボード・アウトライン・データベース・2D/3Dグラフすべてで利用可能。
- **くっきり鮮明なベクター文字＆120 FPS 無限キャンバス（`.canvas`）** — カードやキャンバス上のGPUぼやけを完全解消。マグネット整列ガイド付き120 FPSドラッグ、空白ダブルクリックで新規メモ作成、メモ/ファイル/リンクの自由なリネーム（`F2`）、選択範囲ズーム（`Shift+2`）、折りたたみミニマップ、テキスト編集の完全なUndo/Redo、ライト/ダーク両テーマの視認性を実現。
- **Rust + AVX2/SSE4.2 最適化・原稿エクスポート整合性・Android 強化** — 4K合成＆マルチコアぼかしの不要な64MBコピーを削減、透明ピクセルのAVX2シャープ処理と `vzeroupper` を修正、DOCX/PDF/EPUB/RTF/ODT/HTML/FDX出力からアートボード/canvasの生JSONを除外、zip-bomb対策、Android loopbackセキュリティ設定、さらにインタラクティブチュートリアルを**45ステップ**へ拡充。

## 何が入っているのか

- **エディタ** — ドキュメント タブ、分割ビュー (`Edit / Split / Read`)、スラッシュ コマンド (`/`)、Wiki リンク (`[[...]]`)、ドキュメントの埋め込み (`![[...]]`)、吹き出し、切り替え、表、脚注、チェックボックス、スマート タイポグラフィ、大文字と小文字の変換、改訂モード、見出しアウトライン、カーソル位置での分割、毎日のメモ、タイプライター モード、フォーカス モード、および印刷。
- **スペルチェックと文法** — 多変量提案、間違ったレイアウトの検出、パロニム、校正プロファイル、オプションのロシア語 `ё` 復元、個人辞書、およびプロジェクト用語のホワイトリストを備えたオフラインの文法およびスペル エンジン。
- **コルクボード** — 色、ステータス、タグ、フィルター、概要を含むシーン カードをドラッグ アンド ドロップします。
- **概要** — 原稿ツリー、スマート コレクション、オブジェクト タイプ、およびカスタム プロパティ。
- **タイムライン** — イベント年表とテンプレート付きのストーリー アーク (三幕構成、英雄の旅、起承転結)。
- **研究** — 引用形式 (GOST、APA、MLA、シカゴ、BibTeX) を備えた文字、場所、項目、情報源、メモのデータベース。
- **マインド マップ** — 色、元に戻す/やり直しの履歴、エクスポートを備えた連想アイデア マップ。
- **ユニバーサル ファイルと可視拡張子** — **任意の形式と拡張子のファイルを作成** (20 の形式カテゴリ、320 以上の組み込み拡張子と任意のカスタム拡張子) 双方向自動検出 (形式を選択すると、品質と汎用互換性のために最適な拡張子が自動選択され、拡張子を選択/入力するとその形式が自動検出されます) および正規の仕様有効なバイナリ スターター (`.docx`、 `.xlsx`、`.pptx`、`.odt`、`.epub`、`.pdf`、`.png`、`.jpg`、`.webp`、`.gif`、`.bmp`、`.ico`、`.wav`、`.mp3`、`.mp4`、`.zip`、 `.sqlite`）。 **Ketharune** 内であらゆるファイルを直接読み取ります: 画像/SVG (ズームと回転)、オーディオ/ビデオ (速度制御)、PDF、Office および電子書籍 (`.docx`/`.odt`/`.pptx`/`.epub`/`.fb2`/`.rtf`)、スプレッドシート (`.xlsx`/`.ods`)、SQLiteデータベース、アーカイブ (`.zip`/`.jar`/`.apk`/`.cbz`)、フォント (ライブ標本プレビュー)、コード/JSON/CSV/HTML、さらに UTF-8 テキスト/マジックバイト署名/16 進数および ASCII ダンプ/任意の未知のバイナリの印刷可能文字列。表示される拡張機能は、OS のドラッグ アンド ドロップ インポートを使用して、バインダー、タブ、エディター、コルクボード、アウトライン、インスペクター全体にきれいに表示されます。
- **2D / 3D ナレッジ グラフ** - 数千のノードの高速グラフ (空間ハッシュ グリッド)、**Vault モードとフル Ketharune モード** の切り替え (インポートされた Markdown-Vault リンクのセマンティクスと座標を保持)、ハンド/パン ツール (`H`、`Space`、`Alt+Drag`、または右ドラッグ) により、誤ってノードをドラッグすることがなくなり、オーバーラップがゼロになります構造依存関係の階層ロール (`Root / Hub / Bridge / Branch / Leaf / Isolated`) とリング/層/クラスター背景を備えた 2D レイアウト、専用マルチプラネット システム (無制限のプラネットとリング、プリセット、フォルダー/ドキュメント プラネット コア、ノードごとのゾーン割り当て)、クラスター化、フォース、ラジアル、および階層レイアウト、マーキー ボックスの選択 (`Shift + Drag`)、元に戻す/やり直しによるグループ ドラッグ、方向矢印、3D カメラ プリセット、 3D マウスドラッグの反転切り替え、PageRank、中心性メトリクス、最短パス、および SVG / PNG / JSON エクスポート。
- **データベースと SQL** - 組み込みの SQLite 3、ビジュアル スキーマ デザイナー、SQL クエリ コンソール、4 つのビュー (`Table`、`Kanban`、`Cards`、`Summary`)、フィルター、並べ替え、CSV エクスポート。
- **分析** — 可読性スコア、テキストの複雑さ、会話の比率、繰り返し、ペース、執筆セッションの統計、およびストリーク。
- **インタラクティブなアプリ チュートリアル** — Ketharune のすべての機能をカバーするライブ TOC 検索を備えた 9 つのモジュールにわたる 45 ステップのガイドが組み込まれています。
- **ライティング アカデミー** — パーソナライズされたコース ビルダー (役割、形式、深さ): 38 モジュール (24 コア + 14 形式)、170 レッスン、85 の用語集、42 の精選されたクイズ問題 (さらに、ターゲットを絞った修正を伴う動的用語試験)、および即時ローカル決定論的採点付きの 44 の実践的な演習。デフォルトでホーム画面からアクセスでき、プロジェクト内のオプションの切り替えが可能です。
- **音楽およびアンビエント プレーヤー** - Lofi Hip Hop プレイリスト (50 トラック)、3 つの 10 分間のアンビエント録音 (雨、カフェ、暖炉)、ディープ フォーカス ノイズ、タイプライター サウンドがバンドルされています。独自の音楽 (MP3、WAV、OGG、FLAC、M4A)、お気に入り、カスタム プレイリスト、Up Next キュー、±10 秒シーク、3 バンド EQ プリセット、フェードアウト付きスリープ タイマー、音量パーセンテージ、ドラッグ可能なフローティング ウィンドウをアップロードします。
- **ローカル AI 共同作成者 (オプション)** — ローカル Ollama (起動時に自動検出)、LM Studio、OpenAI、OpenRouter、Groq、または任意の OpenAI 互換 API に接続します。モデルに送信されたプロジェクト コンテキストは、手動で表示および編集できます。

## 外観とフォント

- **完全な液体ガラス UI モード** — 5 つのデザインすべてにまたがるオプションの光学すりガラス インターフェイスと、調整可能な深さ/ぼかし (25 ～ 100%)、5 つの屈折色合い (`Auto`、`Crystal`、`Aurora`、`Warm`、`Prism`)、鏡面リム、および微妙なポインター反応性コースティクス ハイライトを備えた 3 つのテーマ。
- 異なる構造、ウィンドウ、プレーヤーのデザインを備えた 5 つの異なる UI レイアウト (クラシック、ミニマル、ブック スタジオ、ゼン フォーカス、サイバー コックピット)。
- 3 つのテーマ (ライト、ダーク、セピア) と 20 色のプリセット。
- UI テキスト、見出し、等幅の数字/コードの独立したフォント設定 — 筆記フォントとは別に。
- 255 を超えるエディタ フォント (201 のバンドルされたオフライン フォントとクラシック システム フォント)、検索、カテゴリ、お気に入り、およびカスタム システム フォント エントリを備えたギャラリー。
- 背景テクスチャ、ぼかしのあるカスタム背景画像、カスタマイズ可能な半径、影、境界線、UI スケール (80 ～ 140%)、密度、カスタム CSS、保存された外観プロファイル、および JSON インポート/エクスポート。

## 言語 (26)

インターフェイス、バックエンド メッセージ、テンプレート、ライティング アカデミーは 26 か国語に翻訳されています。

- Русский, English, Español, Français, Deutsch, Português, Italiano, العربية (RTL), हिन्दी, Bahasa Indonesia, Türkçe, Tiếng Việt, 日本語, 中文, 한국어.
- Հայերեն, Қазақша, Українська, Беларуская, Oʻzbekcha, Azərbaycanca, Кыргызча, Тоҷикӣ, Türkmençe, Română, ქართული.

## エクスポートとインポート

- **エクスポート:** DOCX、PDF、EPUB、HTML、Markdown、Fountain、ODT、RTF、LaTeX、FDX (`.fdx`)、原稿アーカイブ (`.scriv`)、さらに地図、グラフ、データベース用の CSV、OPML 2.0、SVG、PNG、および JSON。
- **インポート:** バインダーまたはドラッグ アンド ドロップによる任意のファイル タイプ/拡張子、Markdown フォルダー (すべての拡張子、バイナリ アセット、`.canvas`、およびグラフ座標を保持)、原稿アーカイブ (`.scriv`)、`.json`、`.txt`、`.md`。

## インストール

事前に構築された `v0.3.0` バイナリは [GitHub Releases](https://github.com/Vestevi/Ketharune/releases) で公開されています。整合性チェックサムは [SHA256SUMS.txt](../../SHA256SUMS.txt) にあります。

### Windows (10 / 11、x64)

| オプション | ファイル | 注意事項 |
|---|---|---|
| インストーラー (NSIS) | `Ketharune-setup.exe` | 言語の選択と既存のバージョンの検出 |
| インストーラー (MSI) | `Ketharune_0.3.0_x64_en-US.msi` | 標準の Windows インストーラー パッケージ |
| ポータブル | `Ketharune portable windows v0.3.0.zip` | インストールは必要ありません。 `portable.txt` は、exe の隣の `KetharuneData` にデータを保存します |

### Linux (x64)

パッケージは [linux-build.yml](../../.github/workflows/linux-build.yml) によってビルドされます。

```bash
# Ubuntu / Debian
sudo dpkg -i ketharune_0.3.0_amd64.deb

# Fedora / openSUSE
sudo rpm -i ketharune-0.3.0-1.x86_64.rpm

# AppImage
chmod +x ketharune_0.3.0_amd64.AppImage && ./ketharune_0.3.0_amd64.AppImage
```

### Android (8.0 以降、署名済みリリース APK)

- `ketharune-0.3.0-arm64-v8a.apk` (最新のデバイス)
- `ketharune-0.3.0-armeabi-v7a.apk` (ARMv7)
- `ketharune-0.3.0-x86_64.apk` / `ketharune-0.3.0-x86.apk` (x86 タブレットおよびエミュレーター)
- `ketharune-0.3.0-universal.apk` (ユニバーサル APK)

## キーボードショートカット

| ショートカット | アクション |
|---|---|
| `Ctrl + ,` | どのビューからでも設定を開く/閉じる |
| `Ctrl + K` | コマンドパレット |
| `Ctrl + S` | プロジェクトの保存 |
| `Ctrl + Shift + F` | プロジェクト全体の検索と置換 |
| `Ctrl + F` / `Ctrl + H` | 現在のドキュメント内の検索/置換 |
| `Ctrl + Shift + N` | スクラッチパッド |
| `Ctrl + B` / `Ctrl + I` | 太字/斜体 |
| `[[` | Wikiリンクのオートコンプリート |
| `/` | エディターのスラッシュ コマンド |
| `Alt + ← / →` | 文書履歴の戻る/進む |
| `Ctrl + Enter` | SQLクエリを実行する |
| `F11` / `Esc` | フォーカスモードの開始/終了 |
| `Ctrl + /` | キーボードショートカットリスト |

## データの場所

- Windows: `%APPDATA%\dev.ketharune.desk\projects`
- Linux: `~/.local/share/dev.ketharune.desk/projects`
- ポータブル モード: `KetharuneData` の隣に `Ketharune.exe` (`portable.txt` が存在する場合)
- 設定: `localStorage['ketharune.settings']`
- アップロードされた音楽: WebView 内の `IndexedDB`

## 技術スタック

- フロントエンド: React 18、TypeScript 5.8、Vite 6、Tailwind CSS 3、Zustand、Lucide Icons
- バックエンド: Rust、Tauri 2、SQLite 3 (`rusqlite`)、`reqwest` (`rustls-tls`)、`zip`、`printpdf`
- プラットフォーム: Windows (WebView2)、Linux (WebKitGTK 4.1)、Android (WebView)

## ソースから構築する

要件: Node.js 18 以降、Rust 1.82 以降、Cargo ([rustup.rs](https://rustup.rs/))。 Linux では、`libwebkit2gtk-4.1-dev`、`libappindicator3-dev`、`librsvg2-dev`、`patchelf`、`libssl-dev`、および `libgtk-3-dev` も必要です。 Android の場合: Android SDK および NDK 27。

Windows では、[install-and-run.bat](../../install-and-run.bat) を実行するか、コマンドを手動で実行できます。

```bash
npm install
npm run dev       # frontend in browser
npm run tauri dev # full desktop app
```

チェック:

```bash
npx tsc --noEmit
npm test
cd src-tauri && cargo test
```

リリースビルド:

```bash
npx tauri build --bundles msi,nsis      # Windows
npx tauri build --bundles deb,rpm,appimage # Linux
npx tauri icon "public/Ketharune icon.png" # regenerate icons
```

## 貢献する

ワークフローとチェックは [CONTRIBUTING.md](../../CONTRIBUTING.md) に記載されています。バグレポートと機能のアイデアは [GitHub Issues](https://github.com/Vestevi/Ketharune/issues) に属します。

## 著者とライセンス

作成者: [Vestevi](https://github.com/Vestevi)  
ライセンス: [GNU GPLv3](../../LICENSE) — © 2026 Vestevi
