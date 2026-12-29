# Ketharune

[English](../../README.md) | [Русский](../../README.ru.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | **Português** | [Italiano](README.it.md) | [العربية](README.ar.md) | [हिन्दी](README.hi.md) | [Bahasa Indonesia](README.id.md) | [Türkçe](README.tr.md) | [Tiếng Việt](README.vi.md) | [日本語](README.ja.md) | [中文](README.zh.md) | [한국어](README.ko.md) | [Հայերեն](README.hy.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [Oʻzbekcha](README.uz.md) | [Azərbaycanca](README.az.md) | [Кыргызча](README.ky.md) | [Тоҷикӣ](README.tg.md) | [Türkmençe](README.tk.md) | [Română](README.ro.md) | [ქართული](README.ka.md)

![Ketharune](../../public/Ketharune%20icon.png)

Ketharune é um espaço de trabalho local e móvel para escritores, roteiristas, pesquisadores e construtores de mundo.

Todos os projetos, configurações e arquivos de áudio ficam estritamente no seu computador ou telefone. Sem nuvem, sem assinaturas e sem telemetria.

Versão: **v0.3.0** | Licença: **GPL-3.0** | Autor: **Vestevi**

## Novidades na v0.3.0

- **Redes de relações entre cartões e Estúdio «Esquema de ligações» (`1:N`, `1:1`, `N:1`, `N:M`)** — ligue cartões no Quadro com suporte total a cardinalidades e unificação automática de redes transitivas, linhas ortogonais discretas ao passar o mouse, portas magnéticas e uma 4ª visão dedicada com zoom vetorial e layout automático.
- **Diagrama ER interativo do SQLite e chaves estrangeiras visuais** — organize tabelas em uma tela ER com zoom (`Ctrl+Roda`, Ajustar, layout salvo por banco) e arraste de qualquer coluna para criar restrições `FOREIGN KEY` reais (`1:N` e `1:1`, `ON DELETE` / `ON UPDATE`).
- **Rótulos personalizados do projeto** — crie rótulos coloridos ilimitados com nome e cor livres, disponíveis no Inspetor, Manuscrito (incluindo edição em lote), Quadro, Estrutura, Banco de Dados e Grafo 2D/3D.
- **Tipografia vetorial nítida e Tela Infinita fluida a 120 FPS (`.canvas`)** — eliminado o borrão GPU em cartões e telas; arraste a 120 FPS com guias magnéticas, duplo clique no fundo para criar notas, renomeação personalizada (`F2`) de notas/arquivos/links, zoom na seleção (`Shift+2`), minimapa interativo, Desfazer/Refazer completo e contraste claro/escuro ajustado.
- **Motor Rust + AVX2/SSE4.2, integridade na exportação e reforço Android** — eliminadas cópias extras de 64 MB em composição/desfoque 4K, paridade exata AVX2 em pixels transparentes + `vzeroupper`, exclusão de artboards/canvas/binários da exportação de manuscritos (DOCX/PDF/EPUB/RTF/ODT/HTML/FDX), proteção contra zip-bombs, segurança loopback no Android e tutorial ampliado para **45 etapas**.

## O que há dentro

- **Editor** — guias de documentos, visualização dividida (`Edit / Split / Read`), comandos de barra (`/`), links wiki (`[[...]]`), incorporações de documentos (`![[...]]`), textos explicativos, alternâncias, tabelas, notas de rodapé, caixas de seleção, tipografia inteligente, conversão de maiúsculas e minúsculas, modo de revisão, contorno de título, divisão no cursor, notas diárias, modo de máquina de escrever, modo de foco e impressão.
- **Verificação ortográfica e gramatical** — mecanismo off-line de gramática e ortografia com sugestões multivariadas, detecção de layout incorreto, parônimos, perfis de revisão, restauração opcional em russo `ё`, dicionário pessoal e lista de permissões de termos do projeto.
- **Corkboard** — arraste e solte cartões de cena com cores, status, tags, filtros e sinopses.
- **Esboço** — árvore de manuscritos, coleções inteligentes, tipos de objetos e propriedades personalizadas.
- **Linha do tempo** — cronologia de eventos e arcos de história com modelos (Estrutura de três atos, Jornada do herói, Kishōtenketsu).
- **Pesquisa** — banco de dados de personagens, locais, itens, fontes e notas com formatação de citação (GOST, APA, MLA, Chicago, BibTeX).
- **Mapa Mental** — mapas de ideias associativos com cores, histórico de desfazer/refazer e exportação.
- **Arquivos universais e extensões visíveis** — **crie arquivos de qualquer formato e extensão** (20 categorias de formato, mais de 320 extensões integradas, além de extensões personalizadas arbitrárias) com detecção automática bidirecional (escolher um formato seleciona automaticamente sua extensão ideal para qualidade e compatibilidade universal; escolher/digitar qualquer extensão detecta automaticamente seu formato) e iniciadores binários genuínos com especificações válidas (`.docx`, `.xlsx`, `.pptx`, `.odt`, `.epub`, `.pdf`, `.png`, `.jpg`, `.webp`, `.gif`, `.bmp`, `.ico`, `.wav`, `.mp3`, `.mp4`, `.zip`, `.sqlite`). **Leia qualquer arquivo dentro de Ketharune**: imagens/SVG (zoom e rotação), áudio/vídeo (controle de velocidade), PDF, Office e E-Books (`.docx`/`.odt`/`.pptx`/`.epub`/`.fb2`/`.rtf`), planilhas (`.xlsx`/`.ods`), bancos de dados SQLite, arquivos (`.zip`/`.jar`/`.apk`/`.cbz`), fontes (visualização de amostra ao vivo), código/JSON/CSV/HTML, além de texto UTF-8/assinatura de bytes mágicos/despejo hexadecimal e ASCII/strings imprimíveis para binários desconhecidos arbitrários. As extensões visíveis aparecem claramente no Binder, nas guias, no editor, no Corkboard, no Outline e no Inspector, com importação de arrastar e soltar do sistema operacional.
- **Gráfico de conhecimento 2D/3D** — gráfico de alta velocidade para milhares de nós (grade de hash espacial), alternância **Modo Vault vs Modo Ketharune completo** (preservando a semântica e as coordenadas do link Markdown-vault importado), ferramenta Mão/Pan (`H`, `Space`, `Alt+Drag` ou arrastar para a direita) para que você nunca arraste nós acidentalmente, layouts 2D de sobreposição zero com hierarquia de dependência estrutural funções (`Root / Hub / Bridge / Branch / Leaf / Isolated`) e cenários de anel/camada/cluster, sistema multiplanetário dedicado (planetas e anéis ilimitados, predefinições, núcleos de planetas de pasta/documento, atribuição de zona por nó), layouts agrupados, forçados, radiais e hierárquicos, seleção de caixa de letreiro (`Shift + Drag`), arrastar grupo com desfazer/refazer, setas direcionais, predefinições de câmera 3D, alternância de inversão de arrastar do mouse 3D, PageRank, métricas de centralidade, caminho mais curto e exportação SVG/PNG/JSON.
- **Banco de dados e SQL** — SQLite 3 integrado, designer de esquema visual, console de consulta SQL, quatro visualizações (`Table`, `Kanban`, `Cards`, `Summary`), filtros, classificação e exportação de CSV.
- **Análises** — pontuações de legibilidade, complexidade do texto, proporção de diálogos, repetições, ritmo, estatísticas da sessão de escrita e sequências.
- **Tutorial de aplicativo interativo** — guia integrado de 45 etapas em 9 módulos com pesquisa de TOC ao vivo cobrindo todos os recursos do Ketharune.
- **Academia de Redação** — criador de curso personalizado (função, formato, profundidade): 38 módulos (24 principais + 14 formatos), 170 lições, 85 termos de glossário, 42 perguntas de questionário selecionadas (além de exames de terminologia dinâmicos com correção direcionada) e 44 exercícios práticos com classificação determinística local instantânea. Acessível na tela inicial por padrão, com uma alternância opcional dentro dos projetos.
- **Reprodutor de música e ambiente** — lista de reprodução Lofi Hip Hop incluída (50 faixas), três gravações ambientais de 10 minutos (chuva, café, lareira), ruído de foco profundo e sons de máquina de escrever. Carregue sua própria música (MP3, WAV, OGG, FLAC, M4A), favoritos, listas de reprodução personalizadas, fila Up Next, busca de ±10s, predefinições de equalização de 3 bandas, temporizador com fade-out, volume percentual e uma janela flutuante arrastável.
- **Coautor de IA local (opcional)** — conecta-se ao Ollama local (detectado automaticamente na inicialização), LM Studio, OpenAI, OpenRouter, Groq ou qualquer API compatível com OpenAI. O contexto do projeto enviado ao modelo pode ser visualizado e editado manualmente.

## Aparência e fontes

- **Modo UI Crystal Glass** — interface óptica de vidro fosco opcional em todos os 5 designs e 3 temas com profundidade/desfoque ajustáveis ​​(25–100%), 5 tons de refração (`Auto`, `Crystal`, `Aurora`, `Warm`, `Prism`), aros especulares e realces cáusticos sutis reativos ao ponteiro.
- 5 layouts de UI distintos (Classic, Minimal, Book Studio, Zen Focus, Cyber ​​Cockpit) com diferentes estruturas, janelas e designs de player.
- 3 temas (claro, escuro, sépia) e 20 predefinições de cores.
- Configurações de fonte independentes para texto da interface do usuário, títulos e números/códigos monoespaçados — separadas da fonte de escrita.
- Mais de 255 fontes de editor (201 agrupadas off-line, além de fontes clássicas do sistema), galeria com pesquisa, categorias, favoritos e entrada de fonte personalizada do sistema.
- Texturas de fundo, imagem de fundo personalizada com desfoque, raios personalizáveis, sombras, bordas, escala de UI (80–140%), densidade, CSS personalizado, perfis de aparência salvos e importação/exportação JSON.

## Idiomas (26)

Interface, mensagens de back-end, modelos e a Writing Academy são traduzidos em 26 idiomas:

- Русский, English, Español, Français, Deutsch, Português, Italiano, العربية (RTL), हिन्दी, Bahasa Indonesia, Türkçe, Tiếng Việt, 日本語, 中文, 한국어.
- Հայերեն, Қазақша, Українська, Беларуская, Oʻzbekcha, Azərbaycanca, Кыргызча, Тоҷикӣ, Türkmençe, Română, ქართული.

## Exportar e importar

- **Exportar:** DOCX, PDF, EPUB, HTML, Markdown, Fountain, ODT, RTF, LaTeX, FDX (`.fdx`), arquivo de manuscrito (`.scriv`), além de CSV, OPML 2.0, SVG, PNG e JSON para mapas, gráficos e banco de dados.
- **Importar:** qualquer tipo/extensão de arquivo via Binder ou arrastar e soltar, pastas Markdown (preservando todas as extensões, ativos binários, `.canvas` e coordenadas gráficas), arquivos de manuscritos (`.scriv`), `.json`, `.txt`, `.md`.

## Instalação

Os binários `v0.3.0` pré-construídos são publicados em [Lançamentos do GitHub](https://github.com/Vestevi/Ketharune/releases). As somas de verificação de integridade estão em [SHA256SUMS.txt](../../SHA256SUMS.txt).

### Janelas (10/11, x64)

| Opção | Arquivo | Notas |
|---|---|---|
| Instalador (NSIS) | `Ketharune-setup.exe` | Seleção de idioma e detecção de versão existente |
| Instalador (MSI) | `Ketharune_0.3.0_x64_en-US.msi` | Pacote padrão do Windows Installer |
| Portátil | `Ketharune portable windows v0.3.0.zip` | Não é necessária instalação; `portable.txt` armazena dados em `KetharuneData` próximo ao exe |

### Linux (x64)

Os pacotes são construídos por [linux-build.yml](../../.github/workflows/linux-build.yml):

```bash
# Ubuntu / Debian
sudo dpkg -i ketharune_0.3.0_amd64.deb

# Fedora / openSUSE
sudo rpm -i ketharune-0.3.0-1.x86_64.rpm

# AppImage
chmod +x ketharune_0.3.0_amd64.AppImage && ./ketharune_0.3.0_amd64.AppImage
```

### Android (8.0+, APKs de lançamento assinados)

- `ketharune-0.3.0-arm64-v8a.apk` (dispositivos mais modernos)
- `ketharune-0.3.0-armeabi-v7a.apk` (ARMv7)
- `ketharune-0.3.0-x86_64.apk` / `ketharune-0.3.0-x86.apk` (tablets e emuladores x86)
- `ketharune-0.3.0-universal.apk` (APK universal)

## Atalhos de teclado

| Atalho | Ação |
|---|---|
| `Ctrl + ,` | Abrir/fechar configurações de qualquer visualização |
| `Ctrl + K` | Paleta de comandos |
| `Ctrl + S` | Salvar projeto |
| `Ctrl + Shift + F` | Encontre e substitua em todo o projeto |
| `Ctrl + F` / `Ctrl + H` | Localizar/substituir no documento atual |
| `Ctrl + Shift + N` | Bloco de notas |
| `Ctrl + B` / `Ctrl + I` | Negrito/itálico |
| `[[` | Preenchimento automático de link Wiki |
| `/` | Comandos de barra no editor |
| `Alt + ← / →` | Voltar/avançar no histórico do documento |
| `Ctrl + Enter` | Executar consulta SQL |
| `F11` / `Esc` | Entrar/sair do modo de foco |
| `Ctrl + /` | Lista de atalhos de teclado |

## Locais de dados

- Janelas: `%APPDATA%\dev.ketharune.desk\projects`
- Linux: `~/.local/share/dev.ketharune.desk/projects`
- Modo portátil: `KetharuneData` próximo a `Ketharune.exe` (quando `portable.txt` está presente)
- Configurações: `localStorage['ketharune.settings']`
- Música enviada: `IndexedDB` dentro do WebView

## Pilha de tecnologia

- Front-end: React 18, TypeScript 5.8, Vite 6, Tailwind CSS 3, Zustand, Lucide Icons
- Back-end: Rust, Tauri 2, SQLite 3 (`rusqlite`), `reqwest` (`rustls-tls`), `zip`, `printpdf`
- Plataformas: Windows (WebView2), Linux (WebKitGTK 4.1), Android (WebView)

## Construindo a partir da fonte

Requisitos: Node.js 18+, Rust 1.82+ e Cargo ([rustup.rs](https://rustup.rs/)). No Linux você também precisa de `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `libssl-dev` e `libgtk-3-dev`. Para Android: Android SDK e NDK 27.

No Windows você pode executar [install-and-run.bat](../../install-and-run.bat) ou executar os comandos manualmente:

```bash
npm install
npm run dev       # frontend in browser
npm run tauri dev # full desktop app
```

Verificações:

```bash
npx tsc --noEmit
npm test
cd src-tauri && cargo test
```

Compilações de lançamento:

```bash
npx tauri build --bundles msi,nsis      # Windows
npx tauri build --bundles deb,rpm,appimage # Linux
npx tauri icon "public/Ketharune icon.png" # regenerate icons
```

## Contribuindo

O fluxo de trabalho e as verificações estão descritos em [CONTRIBUTING.md](../../CONTRIBUTING.md). Relatórios de bugs e ideias de recursos pertencem a [Problemas do GitHub](https://github.com/Vestevi/Ketharune/issues).

## Autor e licença

Autor: [Vestevi](https://github.com/Vestevi)  
Licença: [GNU GPLv3](../../LICENSE) — © 2026 Vestevi
