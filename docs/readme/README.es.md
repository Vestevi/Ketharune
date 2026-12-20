# Ketharune

[English](../../README.md) | [Русский](../../README.ru.md) | **Español** | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [Italiano](README.it.md) | [العربية](README.ar.md) | [हिन्दी](README.hi.md) | [Bahasa Indonesia](README.id.md) | [Türkçe](README.tr.md) | [Tiếng Việt](README.vi.md) | [日本語](README.ja.md) | [中文](README.zh.md) | [한국어](README.ko.md) | [Հայերեն](README.hy.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [Oʻzbekcha](README.uz.md) | [Azərbaycanca](README.az.md) | [Кыргызча](README.ky.md) | [Тоҷикӣ](README.tg.md) | [Türkmençe](README.tk.md) | [Română](README.ro.md) | [ქართული](README.ka.md)

![Ketharune](../../public/Ketharune%20icon.png)

Ketharune es un espacio de trabajo móvil y de escritorio local para escritores, guionistas, investigadores y constructores de mundos.

Todos los proyectos, configuraciones y archivos de audio permanecen estrictamente en su computadora o teléfono. Sin nube, sin suscripciones y sin telemetría.

Versión: **v0.1.0** | Licencia: **GPL-3.0** | Autor: **Vestevi**

## ¿Qué hay dentro?

- **Editor**: pestañas de documentos, vista dividida (`Edit / Split / Read`), comandos de barra diagonal (`/`), enlaces wiki (`[[...]]`), incrustaciones de documentos (`![[...]]`), llamadas, alternancias, tablas, notas al pie, casillas de verificación, tipografía inteligente, conversión de casos, modo de revisión, esquema de encabezado, división en el cursor, notas diarias, modo de máquina de escribir, modo de enfoque e impresión.
- **Corrección ortográfica y gramática**: motor de gramática y ortografía fuera de línea con sugerencias de variantes múltiples, detección de diseño incorrecto, parónimos, perfiles de revisión, restauración opcional de ruso `ё`, diccionario personal y lista blanca de términos del proyecto.
- **Corkboard**: tarjetas de escenas de arrastrar y soltar con colores, estados, etiquetas, filtros y sinopsis.
- **Esquema**: árbol de manuscritos, colecciones inteligentes, tipos de objetos y propiedades personalizadas.
- **Línea de tiempo**: cronología de eventos y arcos argumentales con plantillas (estructura de tres actos, viaje del héroe, Kishōtenketsu).
- **Investigación**: base de datos de personajes, ubicaciones, elementos, fuentes y notas con formato de citas (GOST, APA, MLA, Chicago, BibTeX).
- **Mapa mental**: mapas de ideas asociativos con colores, historial de deshacer/rehacer y exportar.
- **Gráfico de conocimiento 2D/3D**: gráfico de alta velocidad para miles de nodos (cuadrícula hash espacial), diseño personalizado de forma predeterminada que conserva las coordenadas importadas (`.md` YAML, `.canvas`, JSON), sistema multiplanetario dedicado (planetas y anillos ilimitados, ajustes preestablecidos, núcleos de planetas para carpetas/documentos, asignación de zonas por nodo), diseños agrupados, de fuerza, radiales y jerárquicos, selección de cuadro de marquesina (`Shift + Drag`), arrastre de grupo con deshacer/rehacer, flechas direccionales, ajustes preestablecidos de cámara 3D, alternancia de inversión de arrastre del mouse 3D, PageRank, métricas de centralidad, ruta más corta y exportación SVG/PNG/JSON.
- **Base de datos y SQL**: SQLite 3 integrado, diseñador de esquemas visuales, consola de consultas SQL, cuatro vistas (`Table`, `Kanban`, `Cards`, `Summary`), filtros, clasificación y exportación CSV.
- **Análisis**: puntuaciones de legibilidad, complejidad del texto, proporción de diálogos, repeticiones, ritmo, estadísticas de sesiones de escritura y rachas.
- **Writing Academy**: creador de cursos personalizados (rol, formato, profundidad): 30 módulos, 138 lecciones, 61 términos de glosario, 26 pruebas y exámenes con corrección específica y 32 ejercicios prácticos con calificación local instantánea. Accesible desde la pantalla de inicio de forma predeterminada, con un interruptor opcional dentro de los proyectos.
- **Reproductor de música y ambiente**: lista de reproducción Lofi Hip Hop incluida (50 pistas), tres grabaciones ambientales de 10 minutos (lluvia, café, chimenea), ruido de enfoque profundo y sonidos de máquina de escribir. Cargue su propia música (MP3, WAV, OGG, FLAC, M4A), favoritos, listas de reproducción personalizadas, cola A continuación, búsqueda de ±10 s, ajustes preestablecidos de ecualizador de 3 bandas, temporizador de apagado con desvanecimiento, porcentaje de volumen y una ventana flotante que se puede arrastrar.
- **Coautor de IA local (opcional)**: se conecta a Ollama local (detectado automáticamente al inicio), LM Studio, OpenAI, OpenRouter, Groq o cualquier API compatible con OpenAI. El contexto del proyecto enviado al modelo se puede ver y editar manualmente.

## Apariencia y fuentes

- 5 diseños de interfaz de usuario distintos (Clásico, Minimal, Book Studio, Zen Focus, Cyber ​​Cockpit) con diferentes estructuras, ventanas y diseños de reproductor.
- 3 temas (claro, oscuro, sepia) y 20 ajustes preestablecidos de color.
- Configuraciones de fuente independientes para texto de interfaz de usuario, encabezados y números/códigos monoespaciados, separadas de la fuente de escritura.
- Más de 255 fuentes de editor (201 incluidas sin conexión más fuentes clásicas del sistema), galería con búsqueda, categorías, favoritos y entrada de fuentes personalizadas del sistema.
- Texturas de fondo, imagen de fondo personalizada con desenfoque, radios personalizables, sombras, bordes, escala de interfaz de usuario (80–140%), densidad, CSS personalizado, perfiles de apariencia guardados e importación/exportación JSON.

## Idiomas (26)

La interfaz, los mensajes de backend, las plantillas y la Academia de Escritura están traducidos a 26 idiomas:

- Русский, English, Español, Français, Deutsch, Português, Italiano, العربية (RTL), हिन्दी, Bahasa Indonesia, Türkçe, Tiếng Việt, 日本語, 中文, 한국어.
- Հայերեն, Қазақша, Українська, Беларуская, Oʻzbekcha, Azərbaycanca, Кыргызча, Тоҷикӣ, Türkmençe, Română, ქართული.

## Exportar e importar

- **Exportar:** DOCX, PDF, EPUB, HTML, Markdown, Fountain, ODT, RTF, LaTeX, FDX (`.fdx`), archivo de manuscritos (`.scriv`), además de CSV, OPML 2.0, SVG, PNG y JSON para mapas, gráficos y bases de datos.
- **Importar:** Carpetas de Markdown (`.md` con preservación de coordenadas gráficas y `.canvas`), archivos de manuscritos (`.scriv`), `.json`, `.txt`, `.md`.

## Instalación

Los archivos binarios `v0.1.0` prediseñados se publican en [Versiones de GitHub](https://github.com/Vestevi/Ketharune/releases). Las sumas de verificación de integridad se encuentran en [SHA256SUMS.txt](../../SHA256SUMS.txt).

### Ventanas (10/11, x64)

| Opción | Archivo | Notas |
|---|---|---|
| Instalador (NSIS) | `Ketharune-setup.exe` | Selección de idioma y detección de versión existente |
| Instalador (MSI) | `Ketharune_0.1.0_x64_en-US.msi` | Paquete estándar de Windows Installer |
| Portátil | `Ketharune portable windows 0.1.0/Ketharune.exe` | No se requiere instalación; `portable.txt` almacena datos en `KetharuneData` al lado del exe |

### Linux (x64)

Los paquetes son creados por [linux-build.yml](../../.github/workflows/linux-build.yml):

```bash
# Ubuntu / Debian
sudo dpkg -i ketharune_0.1.0_amd64.deb

# Fedora / openSUSE
sudo rpm -i ketharune-0.1.0-1.x86_64.rpm

# AppImage
chmod +x ketharune_0.1.0_amd64.AppImage && ./ketharune_0.1.0_amd64.AppImage
```

### Android (8.0+)

- `app-arm64-release-unsigned.apk` (la mayoría de los dispositivos modernos)
- `app-arm-release-unsigned.apk` (ARMv7)
- `app-x86_64-release-unsigned.apk` / `app-x86-release-unsigned.apk` (tabletas y emuladores x86)
- `app-universal-release-unsigned.apk` (APK universal)

## Atajos de teclado

| Atajo | Acción |
|---|---|
| `Ctrl + ,` | Abrir/cerrar configuración desde cualquier vista |
| `Ctrl + K` | paleta de comandos |
| `Ctrl + S` | Guardar proyecto |
| `Ctrl + Shift + F` | Buscar y reemplazar en todo el proyecto |
| `Ctrl + F` / `Ctrl + H` | Buscar/reemplazar en el documento actual |
| `Ctrl + Shift + N` | Bloc de notas |
| `Ctrl + B` / `Ctrl + I` | Negrita/cursiva |
| `[[` | Autocompletar enlace wiki |
| `/` | Comandos de barra diagonal en el editor |
| `Alt + ← / →` | Atrás/adelante en el historial del documento |
| `Ctrl + Enter` | Ejecutar consulta SQL |
| `F11` / `Esc` | Entrar/salir del modo de enfoque |
| `Ctrl + /` | Lista de atajos de teclado |

## Ubicaciones de datos

- Ventanas: `%APPDATA%\dev.ketharune.desk\projects`
- Linux: `~/.local/share/dev.ketharune.desk/projects`
- Modo portátil: `KetharuneData` junto a `Ketharune.exe` (cuando `portable.txt` está presente)
- Configuración: `localStorage['ketharune.settings']`
- Música cargada: `IndexedDB` dentro de WebView

## Pila de tecnología

- Interfaz: React 18, TypeScript 5.8, Vite 6, Tailwind CSS 3, Zustand, Lucide Icons
- Backend: Rust, Tauri 2, SQLite 3 (`rusqlite`), `reqwest` (`rustls-tls`), `zip`, `printpdf`
- Plataformas: Windows (WebView2), Linux (WebKitGTK 4.1), Android (WebView)

## Construyendo desde la fuente

Requisitos: Node.js 18+, Rust 1.82+ y Cargo ([rustup.rs](https://rustup.rs/)). En Linux también necesita `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `libssl-dev` y `libgtk-3-dev`. Para Android: SDK de Android y NDK 27.

En Windows puedes ejecutar [install-and-run.bat](../../install-and-run.bat) o ejecutar los comandos manualmente:

```bash
npm install
npm run dev       # frontend in browser
npm run tauri dev # full desktop app
```

Cheques:

```bash
npx tsc --noEmit
npm test
cd src-tauri && cargo test
```

Versiones de lanzamiento:

```bash
npx tauri build --bundles msi,nsis      # Windows
npx tauri build --bundles deb,rpm,appimage # Linux
npx tauri icon "public/Ketharune icon.png" # regenerate icons
```

## Contribuyendo

El flujo de trabajo y las comprobaciones se describen en [CONTRIBUTING.md](../../CONTRIBUTING.md). Los informes de errores y las ideas de funciones pertenecen a [Problemas de GitHub](https://github.com/Vestevi/Ketharune/issues).

## Autor y licencia

Autor: [Vestevi](https://github.com/Vestevi)  
Licencia: [GNU GPLv3](../../LICENSE) — © 2026 Vestevi
