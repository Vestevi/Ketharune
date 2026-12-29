# Ketharune

[English](../../README.md) | [Русский](../../README.ru.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [Italiano](README.it.md) | [العربية](README.ar.md) | [हिन्दी](README.hi.md) | [Bahasa Indonesia](README.id.md) | [Türkçe](README.tr.md) | [Tiếng Việt](README.vi.md) | [日本語](README.ja.md) | **中文** | [한국어](README.ko.md) | [Հայերեն](README.hy.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [Oʻzbekcha](README.uz.md) | [Azərbaycanca](README.az.md) | [Кыргызча](README.ky.md) | [Тоҷикӣ](README.tg.md) | [Türkmençe](README.tk.md) | [Română](README.ro.md) | [ქართული](README.ka.md)

![Ketharune](../../public/Ketharune%20icon.png)

Ketharune 是为作家、编剧、研究人员和世界构建者提供的本地优先桌面和移动工作空间。

所有项目、设置和音频文件都严格保留在您的计算机或手机上。没有云，没有订阅，也没有遥测。

版本：**v0.3.0** |许可证：**GPL-3.0** |作者：**Vestevi**

## v0.3.0 更新亮点

- **卡片关系网络与「关系图」工作室（`1:N`、`1:1`、`N:1`、`N:M`）** — 在卡片板中支持全部 4 种基数关系并自动合并传递关系网络；默认悬停显示的清爽正交连线、磁吸连接端口，以及带矢量缩放与自动排版的独立第 4 视图。
- **交互式 SQLite ER 图与可视化外键** — 在支持缩放的 ER 画布（`Ctrl+滚轮`、适配画面、按数据库独立保存布局）中自由排布数据表，从列端口拖拽到另一张表即可直接创建真实 `FOREIGN KEY` 约束（`1:N` / `1:1`、`ON DELETE` / `ON UPDATE`）。
- **全局自定义项目标签** — 不限数量创建任意名称与颜色的标签，实时覆盖属性栏、目录树（含批量修改）、卡片板、大纲、数据库及 2D/3D 知识图谱。
- **矢量级锐利文字与 120 FPS 流畅无限画布（`.canvas`）** — 彻底消除卡片与画布上的 GPU 缩放模糊；零重排 120 FPS 拖拽搭配磁吸对齐参考线、双击空白快速新建卡片、支持卡片/文件/链接自定义重命名（`F2`）、缩放至选中项（`Shift+2`）、可折叠交互小地图、文本/分组/链接完整撤销重做以及明暗主题高对比优化。
- **Rust + AVX2/SSE4.2 引擎、纯净文稿导出与 Android 加固** — 消除 4K 合成与多线程模糊中的多余 64 MB 缓冲拷贝，修复透明像素 AVX2 锐化与 `vzeroupper`，防止画板/canvas/二进制原始 JSON 混入文稿导出（DOCX/PDF/EPUB/RTF/ODT/HTML/FDX），新增 ZIP 防炸弹上限、Android 本地回环网络安全配置，并将交互教程扩展至 **45 步**。

## 里面有什么

- **编辑器** — 文档选项卡、分割视图 (`Edit / Split / Read`)、斜线命令 (`/`)、wiki 链接 (`[[...]]`)、文档嵌入 (`![[...]]`)、标注、切换、表格、脚注、复选框、智能排版、大小写转换、修订模式、标题大纲、在光标处分割、每日笔记、打字机模式、焦点模式和打印。
- **拼写检查和语法** — 离线语法和拼写引擎，具有多变体建议、错误布局检测、同义词、校对配置文件、可选的俄语 `ё` 恢复、个人词典和项目术语白名单。
- **Corkboard** — 带有颜色、状态、标签、过滤器和概要的拖放场景卡。
- **大纲** — 手稿树、智能集合、对象类型和自定义属性。
- **时间轴** — 事件年表和带有模板的故事线（三幕结构、英雄之旅、鬼神天结）。
- **研究** — 字符、位置、项目、来源和带有引文格式的注释的数据库（GOST、APA、MLA、Chicago、BibTeX）。
- **思维导图** — 具有颜色、撤消/重做历史和导出的关联思维导图。
- **通用文件和可见扩展名** — **创建任何格式和扩展名的文件**（20 个格式类别、320 多个内置扩展名以及任意自定义扩展名），具有双向自动检测功能（选择格式会自动选择其最佳扩展名以确保质量和通用兼容性；选择/键入任何扩展名会自动检测其格式）和真正规范有效的二进制启动器（`.docx`、`.xlsx`、`.pptx`、 `.odt`、`.epub`、`.pdf`、`.png`、`.jpg`、`.webp`、`.gif`、`.bmp`、`.ico`、`.wav`、`.mp3`、`.mp4`、`.zip`、`.sqlite`)。 **直接读取Ketharune内的任何文件**：图像/SVG（缩放和旋转）、音频/视频（速度控制）、PDF、Office 和电子书（`.docx`/`.odt`/`.pptx`/`.epub`/`.fb2`/`.rtf`）、电子表格（`.xlsx`/`.ods`）、SQLite 数据库、档案（`.zip`/`.jar`/`.apk`/`.cbz`），字体（实时样本预览），代码/JSON/CSV/HTML，加上UTF-8文本/魔术字节签名/十六进制和ASCII转储/任意未知二进制文件的可打印字符串。通过操作系统拖放导入，可见扩展清晰地显示在活页夹、选项卡、编辑器、Corkboard、大纲和检查器中。
- **2D / 3D 知识图** — 数千个节点的高速图（空间哈希网格），**Vault 模式与完整Ketharune 模式**切换（保留导入的 Markdown-vault 链接语义和坐标），手动/平移工具（`H`、`Space`、`Alt+Drag` 或右键拖动），这样您就不会意外拖动节点，具有结构依赖层次结构角色的零重叠 2D 布局(`Root / Hub / Bridge / Branch / Leaf / Isolated`) 和环/层/集群背景、专用多行星系统（无限行星和环、预设、文件夹/文档行星核心、每个节点区域分配）、集群、强制、径向和分层布局、选框框选择 (`Shift + Drag`)、带撤消/重做的组拖动、方向箭头、3D 相机预设、3D 鼠标拖动反转切换、PageRank、中心性指标、最短路径，以及 SVG / PNG / JSON 导出。
- **数据库和 SQL** — 内置 SQLite 3、可视化模式设计器、SQL 查询控制台、四个视图（`Table`、`Kanban`、`Cards`、`Summary`）、过滤器、排序和 CSV 导出。
- **分析** — 可读性分数、文本复杂性、对话比、重复、节奏、写作会话统计数据和连胜。
- **交互式应用程序教程** — 跨 9 个模块的内置 45 步骤指南，实时 TOC 搜索涵盖 Ketharune 的每个功能。
- **写作学院** — 个性化课程构建器（角色、格式、深度）：38 个模块（24 个核心 + 14 个格式）、170 个课程、85 个术语表、42 个精心策划的测验问题（加上具有针对性补救的动态术语考试）以及 44 个具有即时本地确定性评分的实践练习。默认情况下可从主屏幕访问，并可在项目内进行可选切换。
- **音乐和环境播放器** — 捆绑 Lofi Hip Hop 播放列表（50 首曲目）、三个 10 分钟的环境录音（雨、咖啡馆、壁炉）、深焦噪音和打字机声音。上传您自己的音乐（MP3、WAV、OGG、FLAC、M4A）、收藏夹、自定义播放列表、上一个队列、±10 秒搜索、3 频段 EQ 预设、带淡出功能的睡眠定时器、百分比音量和可拖动浮动窗口。
- **本地 AI 共同作者（可选）** — 连接到本地 Ollama（启动时自动检测）、LM Studio、OpenAI、OpenRouter、Groq 或任何 OpenAI 兼容 API。可以手动查看和编辑发送到模型的项目上下文。

## 外观和字体

- **全液态玻璃 UI 模式** — 可选光学磨砂玻璃界面，涵盖所有 5 种设计和 3 个主题，具有可调节深度/模糊 (25–100%)、5 种折射色调（`Auto`、`Crystal`、`Aurora`、`Warm`、`Prism`）、镜面边缘和微妙的指针反应焦散高光。
- 5 种不同的 UI 布局（经典、简约、Book Studio、Zen Focus、Cyber​​ Cockpit），具有不同的结构、窗口和播放器设计。
- 3 种主题（浅色、深色、棕褐色）和 20 种颜色预设。
- UI 文本、标题和等宽数字/代码的独立字体设置 — 与您的书写字体分开。
- 超过 255 种编辑字体（201 种离线捆绑字体和经典系统字体）、带有搜索、类别、收藏夹和自定义系统字体条目的图库。
- 背景纹理、自定义模糊背景图像、可自定义半径、阴影、边框、UI 比例 (80–140%)、密度、自定义 CSS、保存的外观配置文件以及 JSON 导入/导出。

## 语言 (26)

界面、后端消息、模板和写作学院已翻译成 26 种语言：

- Русский, English, Español, Français, Deutsch, Português, Italiano, العربية (RTL), हिन्दी, Bahasa Indonesia, Türkçe, Tiếng Việt, 日本語, 中文, 한국어.
- Հայերեն, Қазақша, Українська, Беларуская, Oʻzbekcha, Azərbaycanca, Кыргызча, Тоҷикӣ, Türkmençe, Română, ქართული.

## 出口和进口

- **导出：** DOCX、PDF、EPUB、HTML、Markdown、Fountain、ODT、RTF、LaTeX、FDX (`.fdx`)、手稿存档 (`.scriv`)，以及用于地图、图表和数据库的 CSV、OPML 2.0、SVG、PNG 和 JSON。
- **导入：**通过 Binder 或拖放操作的任何文件类型/扩展名、Markdown 文件夹（保留所有扩展名、二进制资源、`.canvas` 和图形坐标）、手稿存档 (`.scriv`)、`.json`、`.txt`、`.md`。

## 安装

预构建的 `v0.3.0` 二进制文件发布在 [GitHub Releases](https://github.com/Vestevi/Ketharune/releases) 上。完整性校验和位于 [SHA256SUMS.txt](../../SHA256SUMS.txt) 中。

### Windows（10 / 11，x64）

| 选项 | 文件 | 笔记 |
|---|---|---|
| 安装程序（NSIS） | `Ketharune-setup.exe` | 语言选择和现有版本检测 |
| 安装程序 (MSI) | `Ketharune_0.3.0_x64_en-US.msi` | 标准 Windows 安装程序包 |
| 便携的 | `Ketharune portable windows v0.3.0.zip` | 无需安装； `portable.txt` 将数据存储在exe 旁边的`KetharuneData` 中 |

### Linux (x64)

软件包由 [linux-build.yml](../../.github/workflows/linux-build.yml) 构建：

```bash
# Ubuntu / Debian
sudo dpkg -i ketharune_0.3.0_amd64.deb

# Fedora / openSUSE
sudo rpm -i ketharune-0.3.0-1.x86_64.rpm

# AppImage
chmod +x ketharune_0.3.0_amd64.AppImage && ./ketharune_0.3.0_amd64.AppImage
```

### Android（8.0+，已签名的发布 APK）

- `ketharune-0.3.0-arm64-v8a.apk`（最现代的设备）
- `ketharune-0.3.0-armeabi-v7a.apk` (ARMv7)
- `ketharune-0.3.0-x86_64.apk` / `ketharune-0.3.0-x86.apk`（x86 平板电脑和模拟器）
- `ketharune-0.3.0-universal.apk`（通用APK）

## 键盘快捷键

| 捷径 | 行动 |
|---|---|
| `Ctrl + ,` | 从任何视图打开/关闭设置 |
| `Ctrl + K` | 命令面板 |
| `Ctrl + S` | 保存项目 |
| `Ctrl + Shift + F` | 在整个项目中查找和替换 |
| `Ctrl + F` / `Ctrl + H` | 在当前文档中查找/替换 |
| `Ctrl + Shift + N` | 便签本 |
| `Ctrl + B` / `Ctrl + I` | 粗体/斜体 |
| `[[` | 维基链接自动完成 |
| `/` | 编辑器中的斜杠命令 |
| `Alt + ← / →` | 在文档历史记录中后退/前进 |
| `Ctrl + Enter` | 执行SQL查询 |
| `F11` / `Esc` | 进入/退出对焦模式 |
| `Ctrl + /` | 键盘快捷键列表 |

## 数据位置

- 窗口：`%APPDATA%\dev.ketharune.desk\projects`
- Linux：`~/.local/share/dev.ketharune.desk/projects`
- 便携式模式：`KetharuneData` 位于 `Ketharune.exe` 旁边（当 `portable.txt` 存在时）
- 设置：`localStorage['ketharune.settings']`
- 上传的音乐：`IndexedDB` WebView 内

## 技术堆栈

- 前端：React 18、TypeScript 5.8、Vite 6、Tailwind CSS 3、Zustand、Lucide Icons
- 后端：Rust、Tauri 2、SQLite 3 (`rusqlite`)、`reqwest` (`rustls-tls`)、`zip`、`printpdf`
- 平台：Windows (WebView2)、Linux (WebKitGTK 4.1)、Android (WebView)

## 从源头构建

要求：Node.js 18+、Rust 1.82+ 和 Cargo ([rustup.rs](https://rustup.rs/))。在 Linux 上，您还需要 `libwebkit2gtk-4.1-dev`、`libappindicator3-dev`、`librsvg2-dev`、`patchelf`、`libssl-dev` 和 `libgtk-3-dev`。对于 Android：Android SDK 和 NDK 27。

在 Windows 上，您可以运行 [install-and-run.bat](../../install-and-run.bat) 或手动运行命令：

```bash
npm install
npm run dev       # frontend in browser
npm run tauri dev # full desktop app
```

检查：

```bash
npx tsc --noEmit
npm test
cd src-tauri && cargo test
```

发布版本：

```bash
npx tauri build --bundles msi,nsis      # Windows
npx tauri build --bundles deb,rpm,appimage # Linux
npx tauri icon "public/Ketharune icon.png" # regenerate icons
```

## 贡献

[CONTRIBUTING.md](../../CONTRIBUTING.md) 中描述了工作流程和检查。 Bug 报告和功能想法属于 [GitHub Issues](https://github.com/Vestevi/Ketharune/issues)。

## 作者和许可

作者：[Vestevi](https://github.com/Vestevi)  
许可证：[GNU GPLv3](../../LICENSE) — © 2026 Vestevi
