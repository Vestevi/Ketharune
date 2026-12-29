# Ketharune

[English](../../README.md) | [Русский](../../README.ru.md) | **Español** | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [Italiano](README.it.md) | [العربية](README.ar.md) | [हिन्दी](README.hi.md) | [Bahasa Indonesia](README.id.md) | [Türkçe](README.tr.md) | [Tiếng Việt](README.vi.md) | [日本語](README.ja.md) | [中文](README.zh.md) | [한국어](README.ko.md) | [Հայերեն](README.hy.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [Oʻzbekcha](README.uz.md) | [Azərbaycanca](README.az.md) | [Кыргызча](README.ky.md) | [Тоҷикӣ](README.tg.md) | [Türkmençe](README.tk.md) | [Română](README.ro.md) | [ქართული](README.ka.md)

![Ketharune](../../public/Ketharune%20icon.png)

Ketharune es un espacio de trabajo móvil y de escritorio local para escritores, guionistas, investigadores y constructores de mundos.

Todos los proyectos, configuraciones y archivos de audio permanecen estrictamente en su computadora o teléfono. Sin nube, sin suscripciones y sin telemetría.

Versión: **v0.3.0** | Licencia: **GPL-3.0** | Autor: **Vestevi**

## Novedades en v0.3.0

- **Redes de relaciones entre tarjetas y Estudio «Diagrama de vínculos» (`1:N`, `1:1`, `N:1`, `N:M`)** — conecta tarjetas en el Tablero con soporte completo de cardinalidades y unificación automática de redes transitivas, rutas ortogonales limpias visibles al pasar el cursor, puertos magnéticos y una cuarta vista dedicada con zoom vectorial y autoordenado.
- **Diagrama ER interactivo de SQLite y claves foráneas visuales** — organiza tablas en un lienzo ER con zoom (`Ctrl+Rueda`, Ajustar, diseño guardado por base de datos) y arrastra desde cualquier columna para crear restricciones `FOREIGN KEY` reales (`1:N` y `1:1`, `ON DELETE` / `ON UPDATE`).
- **Etiquetas personalizadas del proyecto** — crea etiquetas ilimitadas con cualquier nombre y color, integradas en Inspector, Manuscrito (incluyendo edición por lotes), Tablero, Esquema, Base de datos y Grafo 2D/3D.
- **Texto vectorial nítido y Lienzo infinito fluido a 120 FPS (`.canvas`)** — eliminado el desenfoque GPU en tarjetas y lienzos; arrastre a 120 FPS con guías magnéticas de alineación, doble clic en el fondo para crear notas, renombrado personalizado (`F2`) de tarjetas/archivos/enlaces, zoom a selección (`Shift+2`), minimapa interactivo, deshacer/rehacer de texto y contraste optimizado para tema claro y oscuro.
- **Motor Rust + AVX2/SSE4.2, exportación limpia y endurecimiento Android** — eliminadas copias redundantes de 64 MB en composición y desenfoque 4K, corregida la nitidez AVX2 en píxeles transparentes + `vzeroupper`, excluidos artboards/canvas/binarios del texto exportado (DOCX/PDF/EPUB/RTF/ODT/HTML/FDX), protección frente a zip-bombs, configuración de seguridad loopback en Android y tutorial ampliado a **45 pasos**.

## ¿Qué hay dentro?

- **Editor**: pestañas de documentos, vista dividida (`Edit / Split / Read`), comandos de barra diagonal (`/`), enlaces wiki (`[[...]]`), incrustaciones de documentos (`![[...]]`), llamadas, alternancias, tablas, notas al pie, casillas de verificación, tipografía inteligente, conversión de casos, modo de revisión, esquema de encabezado, división en el cursor, notas diarias, modo de máquina de escribir, modo de enfoque e impresión.
- **Corrección ortográfica y gramática**: motor de gramática y ortografía fuera de línea con sugerencias de variantes múltiples, detección de diseño incorrecto, parónimos, perfiles de revisión, restauración opcional de ruso `ё`, diccionario personal y lista blanca de términos del proyecto.
- **Corkboard**: tarjetas de escenas de arrastrar y soltar con colores, estados, etiquetas, filtros y sinopsis.
- **Esquema**: árbol de manuscritos, colecciones inteligentes, tipos de objetos y propiedades personalizadas.
- **Línea de tiempo**: cronología de eventos y arcos argumentales con plantillas (estructura de tres actos, viaje del héroe, Kishōtenketsu).
- **Investigación**: base de datos de personajes, ubicaciones, elementos, fuentes y notas con formato de citas (GOST, APA, MLA, Chicago, BibTeX).
- **Mapa mental**: mapas de ideas asociativos con colores, historial de deshacer/rehacer y exportar.
- **Archivos universales y extensiones visibles**: **crea archivos de cualquier formato y extensión** (20 categorías de formato, más de 320 extensiones integradas más extensiones personalizadas arbitrarias) con detección automática bidireccional (al seleccionar un formato, se selecciona automáticamente su extensión óptima para calidad y compatibilidad universal; al seleccionar/escribir cualquier extensión se detecta automáticamente su formato) e iniciadores binarios genuinos y válidos para especificaciones (`.docx`, `.xlsx`, `.pptx`, `.odt`, `.epub`, `.pdf`, `.png`, `.jpg`, `.webp`, `.gif`, `.bmp`, `.ico`, `.wav`, `.mp3`, `.mp4`, `.zip`, `.sqlite`). **Lea cualquier archivo directamente dentro de Ketharune**: imágenes/SVG (zoom y rotación), audio/video (control de velocidad), PDF, Office y libros electrónicos (`.docx`/`.odt`/`.pptx`/`.epub`/`.fb2`/`.rtf`), hojas de cálculo (`.xlsx`/`.ods`), bases de datos SQLite, archivos (`.zip`/`.jar`/`.apk`/`.cbz`), fuentes (vista previa de muestra en vivo), código/JSON/CSV/HTML, además de texto UTF-8/firma de bytes mágicos/volcado hexadecimal y ASCII/cadenas imprimibles para binarios desconocidos arbitrarios. Las extensiones visibles aparecen claramente en Binder, pestañas, editor, Corkboard, Outline e Inspector, con importación de arrastrar y soltar del sistema operativo.
- **Gráfico de conocimiento 2D/3D**: gráfico de alta velocidad para miles de nodos (cuadrícula hash espacial), alternancia entre **Modo Vault vs Modo Ketharune completo** (preservando la semántica y las coordenadas del vínculo Markdown-vault importado), herramienta Manual/Pan (`H`, `Space`, `Alt+Drag` o arrastre derecho) para que nunca arrastre accidentalmente nodos, diseños 2D sin superposición con roles de jerarquía de dependencia estructural (`Root / Hub / Bridge / Branch / Leaf / Isolated`) y fondos de anillo/nivel/clúster, sistema multiplanetario dedicado (planetas y anillos ilimitados, ajustes preestablecidos, núcleos de planetas de carpetas/documentos, asignación de zonas por nodo), diseños agrupados, forzados, radiales y jerárquicos, selección de cuadro de marquesina (`Shift + Drag`), arrastre de grupo con deshacer/rehacer, flechas direccionales, ajustes preestablecidos de cámara 3D, alternancia de inversión con arrastre del mouse 3D, PageRank, centralidad métricas, ruta más corta y exportación SVG/PNG/JSON.
- **Base de datos y SQL**: SQLite 3 integrado, diseñador de esquemas visuales, consola de consultas SQL, cuatro vistas (`Table`, `Kanban`, `Cards`, `Summary`), filtros, clasificación y exportación CSV.
- **Análisis**: puntuaciones de legibilidad, complejidad del texto, proporción de diálogos, repeticiones, ritmo, estadísticas de sesiones de escritura y rachas.
- **Tutorial interactivo de la aplicación**: guía integrada de 45 pasos en 9 módulos con búsqueda TOC en vivo que cubre todas las funciones de Ketharune.
- **Writing Academy**: creador de cursos personalizados (función, formato, profundidad): 38 módulos (24 básicos + 14 formatos), 170 lecciones, 85 términos de glosario, 42 preguntas de prueba seleccionadas (más exámenes de terminología dinámica con corrección específica) y 44 ejercicios prácticos con calificación determinista local instantánea. Accesible desde la pantalla de inicio de forma predeterminada, con un interruptor opcional dentro de los proyectos.
- **Reproductor de música y ambiente**: lista de reproducción Lofi Hip Hop incluida (50 pistas), tres grabaciones ambientales de 10 minutos (lluvia, café, chimenea), ruido de enfoque profundo y sonidos de máquina de escribir. Cargue su propia música (MP3, WAV, OGG, FLAC, M4A), favoritos, listas de reproducción personalizadas, cola A continuación, búsqueda de ±10 s, ajustes preestablecidos de ecualizador de 3 bandas, temporizador de apagado con desvanecimiento, porcentaje de volumen y una ventana flotante que se puede arrastrar.
- **Coautor de IA local (opcional)**: se conecta a Ollama local (detectado automáticamente al inicio), LM Studio, OpenAI, OpenRouter, Groq o cualquier API compatible con OpenAI. El contexto del proyecto enviado al modelo se puede ver y editar manualmente.

## Apariencia y fuentes

- **Modo UI de vidrio líquido completo**: interfaz óptica de vidrio esmerilado opcional en los 5 diseños y 3 temas con profundidad/desenfoque ajustable (25–100%), 5 tintes de refracción (`Auto`, `Crystal`, `Aurora`, `Warm`, `Prism`), bordes especulares y sutiles reflejos cáusticos reactivos con el puntero.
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
- **Importar:** cualquier tipo/extensión de archivo a través de Binder o arrastrar y soltar, carpetas Markdown (conservando todas las extensiones, activos binarios, `.canvas` y coordenadas de gráficos), archivos de manuscritos (`.scriv`), `.json`, `.txt`, `.md`.

## Instalación

Los archivos binarios `v0.3.0` prediseñados se publican en [Versiones de GitHub](https://github.com/Vestevi/Ketharune/releases). Las sumas de verificación de integridad se encuentran en [SHA256SUMS.txt](../../SHA256SUMS.txt).

### Ventanas (10/11, x64)

| Opción | Archivo | Notas |
|---|---|---|
| Instalador (NSIS) | `Ketharune-setup.exe` | Selección de idioma y detección de versión existente |
| Instalador (MSI) | `Ketharune_0.3.0_x64_en-US.msi` | Paquete estándar de Windows Installer |
| Portátil | `Ketharune portable windows v0.3.0.zip` | No se requiere instalación; `portable.txt` almacena datos en `KetharuneData` al lado del exe |

### Linux (x64)

Los paquetes son creados por [linux-build.yml](../../.github/workflows/linux-build.yml):

```bash
# Ubuntu / Debian
sudo dpkg -i ketharune_0.3.0_amd64.deb

# Fedora / openSUSE
sudo rpm -i ketharune-0.3.0-1.x86_64.rpm

# AppImage
chmod +x ketharune_0.3.0_amd64.AppImage && ./ketharune_0.3.0_amd64.AppImage
```

### Android (8.0+, APK de lanzamiento firmado)

- `ketharune-0.3.0-arm64-v8a.apk` (la mayoría de los dispositivos modernos)
- `ketharune-0.3.0-armeabi-v7a.apk` (ARMv7)
- `ketharune-0.3.0-x86_64.apk` / `ketharune-0.3.0-x86.apk` (tabletas y emuladores x86)
- `ketharune-0.3.0-universal.apk` (APK universal)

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
