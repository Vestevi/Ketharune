import type { MediaKind } from '../types/index.ts';

export type FileFormatId =
  | 'markdown'
  | 'text'
  | 'document'
  | 'spreadsheet'
  | 'presentation'
  | 'ebook'
  | 'pdf'
  | 'image'
  | 'vector'
  | 'audio'
  | 'video'
  | 'code'
  | 'web'
  | 'data'
  | 'database'
  | 'archive'
  | 'model3d'
  | 'font'
  | 'screenplay'
  | 'other';

export interface FileFormatSpec {
  id: FileFormatId;
  label: string;
  description: string;
  defaultExt: string;
  defaultExtReason: string;
}

export interface ExtensionSpec {
  ext: string;
  format: FileFormatId;
  mime: string;
  mediaKind: MediaKind;
  label: string;
  isText: boolean;
  popular?: boolean;
}

export const FILE_FORMATS: FileFormatSpec[] = [
  {
    id: 'markdown',
    label: 'Markdown',
    description: 'Структурированный текст, заметки, главы',
    defaultExt: 'md',
    defaultExtReason: 'Самый популярный стандарт для заметок и рукописей — поддерживается везде и легко читается без спецпрограмм',
  },
  {
    id: 'text',
    label: 'Текст',
    description: 'Обычный текст, логи, субтитры, черновики',
    defaultExt: 'txt',
    defaultExtReason: 'Максимальная совместимость: открывается на любой ОС и в любом редакторе без потери символов',
  },
  {
    id: 'document',
    label: 'Документ',
    description: 'Офисные документы с форматированием',
    defaultExt: 'docx',
    defaultExtReason: 'Мировой стандарт обмена документами: открывается во всех офисных пакетах, веб-редакторах и читается в Ketharune',
  },
  {
    id: 'spreadsheet',
    label: 'Таблица',
    description: 'Таблицы, расчёты, наборы строк и колонок',
    defaultExt: 'xlsx',
    defaultExtReason: 'Универсальный табличный формат с поддержкой листов, формул и высокой степенью сжатия',
  },
  {
    id: 'presentation',
    label: 'Презентация',
    description: 'Слайды, доклады, питч-деки',
    defaultExt: 'pptx',
    defaultExtReason: 'Самый распространённый формат презентаций — открывается в большинстве редакторов и просмотрщиков',
  },
  {
    id: 'ebook',
    label: 'Книга',
    description: 'Электронные книги и публикации',
    defaultExt: 'epub',
    defaultExtReason: 'Открытый международный стандарт электронных книг (адаптивная вёрстка, оглавление, метаданные)',
  },
  {
    id: 'pdf',
    label: 'PDF',
    description: 'Фиксированная вёрстка для печати и чтения',
    defaultExt: 'pdf',
    defaultExtReason: 'Единый вид документа на любом устройстве, браузере и принтере',
  },
  {
    id: 'image',
    label: 'Изображение',
    description: 'Растровая графика, фото, обложки, карты',
    defaultExt: 'png',
    defaultExtReason: 'Сжатие без потерь, прозрачность альфа-канала и полная поддержка во всех браузерах и редакторах',
  },
  {
    id: 'vector',
    label: 'Вектор',
    description: 'Масштабируемая векторная графика и схемы',
    defaultExt: 'svg',
    defaultExtReason: 'Бесконечная чёткость при любом масштабе, редактируется как код и открывается в любом браузере',
  },
  {
    id: 'audio',
    label: 'Аудио',
    description: 'Голос, саундтреки, звуковые эффекты',
    defaultExt: 'wav',
    defaultExtReason: 'Качество без потерь (PCM), универсальная поддержка в монтажных программах, браузерах и ОС',
  },
  {
    id: 'video',
    label: 'Видео',
    description: 'Ролики, референсы, трейлеры, записи',
    defaultExt: 'mp4',
    defaultExtReason: 'Максимальная совместимость и баланс качества/размера — воспроизводится практически на любом устройстве',
  },
  {
    id: 'code',
    label: 'Код',
    description: 'Исходный код программ и скриптов',
    defaultExt: 'js',
    defaultExtReason: 'Самый распространённый язык и формат скриптов — поддерживается всеми редакторами и средами',
  },
  {
    id: 'web',
    label: 'Веб',
    description: 'Веб-страницы, стили и шаблоны',
    defaultExt: 'html',
    defaultExtReason: 'Базовый стандарт веба: мгновенно открывается и отображается в любом браузере и встроенном просмотре',
  },
  {
    id: 'data',
    label: 'Данные',
    description: 'Структурированные данные и конфигурации',
    defaultExt: 'json',
    defaultExtReason: 'Лёгкий, строгий и универсальный формат обмена данными с нативной проверкой в Ketharune',
  },
  {
    id: 'database',
    label: 'База данных',
    description: 'Локальные реляционные и табличные базы',
    defaultExt: 'sqlite',
    defaultExtReason: 'Открытый надёжный стандарт локальной БД — работает офлайн и просматривается прямо в Ketharune',
  },
  {
    id: 'archive',
    label: 'Архив',
    description: 'Сжатые пакеты и контейнеры файлов',
    defaultExt: 'zip',
    defaultExtReason: 'Встроенная поддержка во всех ОС без сторонних программ и удобный просмотр состава',
  },
  {
    id: 'model3d',
    label: '3D-модель',
    description: 'Трёхмерные сцены, геометрия и меши',
    defaultExt: 'obj',
    defaultExtReason: 'Открытый текстовый формат геометрии, который понимает почти любой 3D-редактор и просмотрщик',
  },
  {
    id: 'font',
    label: 'Шрифт',
    description: 'Файлы гарнитур для вёрстки и UI',
    defaultExt: 'ttf',
    defaultExtReason: 'Широчайшая поддержка в Windows, Linux, macOS, Android и веб-браузерах',
  },
  {
    id: 'screenplay',
    label: 'Сценарий',
    description: 'Киносценарии, пьесы, субтитры',
    defaultExt: 'fountain',
    defaultExtReason: 'Открытый текстовый стандарт для сценариев — читается везде и легко переносится между программами',
  },
  {
    id: 'other',
    label: 'Другое',
    description: 'Любое произвольное или бинарное расширение',
    defaultExt: 'bin',
    defaultExtReason: 'Универсальное расширение для произвольных двоичных файлов с просмотром hex и байтов',
  },
];

const e = (
  ext: string,
  format: FileFormatId,
  mime: string,
  mediaKind: MediaKind,
  label: string,
  isText: boolean,
  popular = false,
): ExtensionSpec => ({ ext, format, mime, mediaKind, label, isText, popular });

export const FILE_EXTENSION_CATALOG: ExtensionSpec[] = [
  // Markdown (7)
  e('md', 'markdown', 'text/markdown', 'text', 'Markdown', true, true),
  e('markdown', 'markdown', 'text/markdown', 'text', 'Markdown', true, true),
  e('mdx', 'markdown', 'text/markdown', 'text', 'Markdown + JSX', true),
  e('mdown', 'markdown', 'text/markdown', 'text', 'Markdown', true),
  e('mkd', 'markdown', 'text/markdown', 'text', 'Markdown', true),
  e('rmd', 'markdown', 'text/markdown', 'text', 'R Markdown', true),
  e('qmd', 'markdown', 'text/markdown', 'text', 'Quarto Markdown', true),

  // Plain Text & Markup (16)
  e('txt', 'text', 'text/plain', 'text', 'Plain Text', true, true),
  e('text', 'text', 'text/plain', 'text', 'Text', true),
  e('log', 'text', 'text/plain', 'text', 'Log File', true, true),
  e('rst', 'text', 'text/x-rst', 'text', 'reStructuredText', true),
  e('adoc', 'text', 'text/asciidoc', 'text', 'AsciiDoc', true),
  e('asciidoc', 'text', 'text/asciidoc', 'text', 'AsciiDoc', true),
  e('org', 'text', 'text/org', 'text', 'Org-mode', true),
  e('tex', 'text', 'text/x-tex', 'text', 'LaTeX', true, true),
  e('ltx', 'text', 'text/x-tex', 'text', 'LaTeX', true),
  e('sty', 'text', 'text/x-tex', 'text', 'LaTeX Style', true),
  e('cls', 'text', 'text/x-tex', 'text', 'LaTeX Class', true),
  e('bib', 'text', 'text/x-bibtex', 'code', 'BibTeX', true),
  e('nfo', 'text', 'text/plain', 'text', 'Info Text', true),
  e('me', 'text', 'text/plain', 'text', 'README Text', true),
  e('asc', 'text', 'text/plain', 'text', 'ASCII Text', true),
  e('typ', 'text', 'text/plain', 'text', 'Typst Document', true),

  // Screenplay & Subtitles (10)
  e('fountain', 'screenplay', 'text/plain', 'text', 'Fountain Screenplay', true, true),
  e('fdx', 'screenplay', 'application/xml', 'code', 'Screenplay XML', true, true),
  e('spmd', 'screenplay', 'text/plain', 'text', 'Screenplay Markdown', true),
  e('srt', 'screenplay', 'text/plain', 'text', 'SubRip Subtitles', true, true),
  e('vtt', 'screenplay', 'text/vtt', 'text', 'WebVTT Subtitles', true, true),
  e('ass', 'screenplay', 'text/plain', 'text', 'Advanced SubStation', true),
  e('ssa', 'screenplay', 'text/plain', 'text', 'SubStation Alpha', true),
  e('sub', 'screenplay', 'text/plain', 'text', 'Subtitles', true),
  e('sbv', 'screenplay', 'text/plain', 'text', 'Video Captions', true),
  e('lrc', 'screenplay', 'text/plain', 'text', 'Lyrics Timing', true),

  // Office Documents (13)
  e('docx', 'document', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'binary', 'OOXML Document', false, true),
  e('doc', 'document', 'application/msword', 'binary', 'Legacy Document', false, true),
  e('docm', 'document', 'application/vnd.ms-word.document.macroEnabled.12', 'binary', 'Macro Document', false),
  e('dotx', 'document', 'application/vnd.openxmlformats-officedocument.wordprocessingml.template', 'binary', 'Document Template', false),
  e('dot', 'document', 'application/msword', 'binary', 'Legacy Template', false),
  e('odt', 'document', 'application/vnd.oasis.opendocument.text', 'binary', 'OpenDocument Text', false, true),
  e('ott', 'document', 'application/vnd.oasis.opendocument.text-template', 'binary', 'OpenDocument Template', false),
  e('rtf', 'document', 'application/rtf', 'binary', 'Rich Text Format', false, true),
  e('pages', 'document', 'application/vnd.apple.pages', 'binary', 'Pages Document', false),
  e('abw', 'document', 'application/x-abiword', 'code', 'AbiWord XML', true),
  e('wps', 'document', 'application/vnd.ms-works', 'binary', 'Works Document', false),
  e('wpd', 'document', 'application/wordperfect', 'binary', 'WordPerfect', false),
  e('sxw', 'document', 'application/vnd.sun.xml.writer', 'binary', 'StarWriter Document', false),

  // Spreadsheets (12)
  e('xlsx', 'spreadsheet', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'binary', 'OOXML Spreadsheet', false, true),
  e('xls', 'spreadsheet', 'application/vnd.ms-excel', 'binary', 'Legacy Spreadsheet', false, true),
  e('xlsm', 'spreadsheet', 'application/vnd.ms-excel.sheet.macroEnabled.12', 'binary', 'Macro Spreadsheet', false),
  e('xlsb', 'spreadsheet', 'application/vnd.ms-excel.sheet.binary.macroEnabled.12', 'binary', 'Binary Spreadsheet', false),
  e('xltx', 'spreadsheet', 'application/vnd.openxmlformats-officedocument.spreadsheetml.template', 'binary', 'Spreadsheet Template', false),
  e('ods', 'spreadsheet', 'application/vnd.oasis.opendocument.spreadsheet', 'binary', 'OpenDocument Sheet', false, true),
  e('ots', 'spreadsheet', 'application/vnd.oasis.opendocument.spreadsheet-template', 'binary', 'ODS Template', false),
  e('csv', 'spreadsheet', 'text/csv', 'code', 'CSV Table', true, true),
  e('tsv', 'spreadsheet', 'text/tab-separated-values', 'code', 'TSV Table', true, true),
  e('numbers', 'spreadsheet', 'application/vnd.apple.numbers', 'binary', 'Numbers Sheet', false),
  e('dif', 'spreadsheet', 'text/plain', 'code', 'Data Interchange', true),
  e('sylk', 'spreadsheet', 'text/plain', 'code', 'Symbolic Link Sheet', true),

  // Presentations (10)
  e('pptx', 'presentation', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'binary', 'OOXML Presentation', false, true),
  e('ppt', 'presentation', 'application/vnd.ms-powerpoint', 'binary', 'Legacy Presentation', false, true),
  e('pptm', 'presentation', 'application/vnd.ms-powerpoint.presentation.macroEnabled.12', 'binary', 'Macro Presentation', false),
  e('ppsx', 'presentation', 'application/vnd.openxmlformats-officedocument.presentationml.slideshow', 'binary', 'Slideshow', false),
  e('pps', 'presentation', 'application/vnd.ms-powerpoint', 'binary', 'Legacy Slideshow', false),
  e('potx', 'presentation', 'application/vnd.openxmlformats-officedocument.presentationml.template', 'binary', 'Slide Template', false),
  e('odp', 'presentation', 'application/vnd.oasis.opendocument.presentation', 'binary', 'OpenDocument Slides', false, true),
  e('otp', 'presentation', 'application/vnd.oasis.opendocument.presentation-template', 'binary', 'ODP Template', false),
  e('key', 'presentation', 'application/vnd.apple.keynote', 'binary', 'Keynote Slides', false),
  e('sxi', 'presentation', 'application/vnd.sun.xml.impress', 'binary', 'Impress Slides', false),

  // E-Books (11)
  e('epub', 'ebook', 'application/epub+zip', 'binary', 'EPUB E-Book', false, true),
  e('fb2', 'ebook', 'application/x-fictionbook+xml', 'binary', 'FictionBook 2', false, true),
  e('mobi', 'ebook', 'application/x-mobipocket-ebook', 'binary', 'Mobipocket Book', false, true),
  e('azw', 'ebook', 'application/vnd.amazon.ebook', 'binary', 'Kindle Book', false),
  e('azw3', 'ebook', 'application/vnd.amazon.ebook', 'binary', 'Kindle Format 8', false),
  e('djvu', 'ebook', 'image/vnd.djvu', 'binary', 'DjVu Book', false),
  e('cbz', 'ebook', 'application/vnd.comicbook+zip', 'binary', 'Comic Archive ZIP', false, true),
  e('cbr', 'ebook', 'application/vnd.comicbook-rar', 'binary', 'Comic Archive RAR', false),
  e('chm', 'ebook', 'application/vnd.ms-htmlhelp', 'binary', 'Compiled HTML Help', false),
  e('lit', 'ebook', 'application/x-ms-reader', 'binary', 'Reader Book', false),
  e('lrf', 'ebook', 'application/x-sony-bbeb', 'binary', 'Sony Book', false),

  // PDF & Fixed Layout (5)
  e('pdf', 'pdf', 'application/pdf', 'pdf', 'PDF Document', false, true),
  e('xps', 'pdf', 'application/oxps', 'binary', 'XPS Document', false),
  e('oxps', 'pdf', 'application/oxps', 'binary', 'OpenXPS Document', false),
  e('ps', 'pdf', 'application/postscript', 'binary', 'PostScript', false),
  e('eps', 'pdf', 'application/postscript', 'binary', 'Encapsulated PS', false),

  // Raster Images (24)
  e('png', 'image', 'image/png', 'image', 'PNG Image', false, true),
  e('jpg', 'image', 'image/jpeg', 'image', 'JPEG Image', false, true),
  e('jpeg', 'image', 'image/jpeg', 'image', 'JPEG Image', false, true),
  e('webp', 'image', 'image/webp', 'image', 'WebP Image', false, true),
  e('gif', 'image', 'image/gif', 'image', 'GIF Image', false, true),
  e('avif', 'image', 'image/avif', 'image', 'AVIF Image', false, true),
  e('bmp', 'image', 'image/bmp', 'image', 'Bitmap Image', false, true),
  e('ico', 'image', 'image/x-icon', 'image', 'Icon File', false, true),
  e('cur', 'image', 'image/x-icon', 'image', 'Cursor File', false),
  e('tif', 'image', 'image/tiff', 'image', 'TIFF Image', false),
  e('tiff', 'image', 'image/tiff', 'image', 'TIFF Image', false),
  e('heic', 'image', 'image/heic', 'image', 'HEIC Photo', false),
  e('heif', 'image', 'image/heif', 'image', 'HEIF Photo', false),
  e('jxl', 'image', 'image/jxl', 'image', 'JPEG XL', false),
  e('jfif', 'image', 'image/jpeg', 'image', 'JFIF Image', false),
  e('psd', 'image', 'application/octet-stream', 'binary', 'Layered Raster PSD', false),
  e('psb', 'image', 'application/octet-stream', 'binary', 'Large Layered Raster PSB', false),
  e('xcf', 'image', 'image/x-xcf', 'binary', 'Raster Layered Project', false),
  e('tga', 'image', 'image/x-tga', 'binary', 'Targa Image', false),
  e('dds', 'image', 'image/vnd-ms.dds', 'binary', 'DirectDraw Surface', false),
  e('exr', 'image', 'image/aces', 'binary', 'OpenEXR HDR', false),
  e('hdr', 'image', 'image/vnd.radiance', 'binary', 'Radiance HDR', false),
  e('raw', 'image', 'image/x-raw', 'binary', 'Camera RAW', false),
  e('dng', 'image', 'image/x-raw-dng', 'binary', 'Digital Negative', false),

  // Vector Graphics (10)
  e('svg', 'vector', 'image/svg+xml', 'image', 'SVG Vector', true, true),
  e('svgz', 'vector', 'image/svg+xml', 'binary', 'Compressed SVG', false),
  e('ai', 'vector', 'application/postscript', 'binary', 'Vector Artwork', false),
  e('cdr', 'vector', 'application/cdr', 'binary', 'Vector Drawing', false),
  e('odg', 'vector', 'application/vnd.oasis.opendocument.graphics', 'binary', 'OpenDocument Drawing', false),
  e('dxf', 'vector', 'image/vnd.dxf', 'code', 'CAD Exchange DXF', true),
  e('dwg', 'vector', 'image/vnd.dwg', 'binary', 'CAD Drawing DWG', false),
  e('wmf', 'vector', 'image/wmf', 'binary', 'Windows Metafile', false),
  e('emf', 'vector', 'image/emf', 'binary', 'Enhanced Metafile', false),
  e('drawio', 'vector', 'application/xml', 'code', 'Diagram XML', true),

  // Audio (21)
  e('wav', 'audio', 'audio/wav', 'audio', 'WAVE Audio', false, true),
  e('mp3', 'audio', 'audio/mpeg', 'audio', 'MP3 Audio', false, true),
  e('flac', 'audio', 'audio/flac', 'audio', 'FLAC Lossless', false, true),
  e('ogg', 'audio', 'audio/ogg', 'audio', 'OGG Vorbis', false, true),
  e('oga', 'audio', 'audio/ogg', 'audio', 'OGG Audio', false),
  e('opus', 'audio', 'audio/opus', 'audio', 'Opus Audio', false, true),
  e('m4a', 'audio', 'audio/mp4', 'audio', 'MPEG-4 Audio', false, true),
  e('aac', 'audio', 'audio/aac', 'audio', 'AAC Audio', false, true),
  e('weba', 'audio', 'audio/webm', 'audio', 'WebM Audio', false),
  e('aiff', 'audio', 'audio/aiff', 'audio', 'AIFF Audio', false),
  e('aif', 'audio', 'audio/aiff', 'audio', 'AIFF Audio', false),
  e('wma', 'audio', 'audio/x-ms-wma', 'audio', 'WMA Audio', false),
  e('amr', 'audio', 'audio/amr', 'audio', 'AMR Voice', false),
  e('ac3', 'audio', 'audio/ac3', 'audio', 'Dolby AC3', false),
  e('alac', 'audio', 'audio/mp4', 'audio', 'Apple Lossless', false),
  e('ape', 'audio', 'audio/x-ape', 'binary', "Monkey's Audio", false),
  e('wv', 'audio', 'audio/wavpack', 'binary', 'WavPack', false),
  e('mid', 'audio', 'audio/midi', 'audio', 'MIDI Sequence', false, true),
  e('midi', 'audio', 'audio/midi', 'audio', 'MIDI Sequence', false),
  e('caf', 'audio', 'audio/x-caf', 'audio', 'Core Audio', false),
  e('mka', 'audio', 'audio/x-matroska', 'audio', 'Matroska Audio', false),

  // Video (20)
  e('mp4', 'video', 'video/mp4', 'video', 'MP4 Video', false, true),
  e('webm', 'video', 'video/webm', 'video', 'WebM Video', false, true),
  e('mkv', 'video', 'video/x-matroska', 'video', 'Matroska Video', false, true),
  e('mov', 'video', 'video/quicktime', 'video', 'QuickTime Movie', false, true),
  e('avi', 'video', 'video/x-msvideo', 'video', 'AVI Video', false, true),
  e('m4v', 'video', 'video/mp4', 'video', 'M4V Video', false),
  e('wmv', 'video', 'video/x-ms-wmv', 'video', 'WMV Video', false),
  e('flv', 'video', 'video/x-flv', 'video', 'FLV Video', false),
  e('ogv', 'video', 'video/ogg', 'video', 'OGG Video', false),
  e('mpg', 'video', 'video/mpeg', 'video', 'MPEG Video', false),
  e('mpeg', 'video', 'video/mpeg', 'video', 'MPEG Video', false),
  e('ts', 'code', 'text/typescript', 'code', 'TypeScript', true, true),
  e('m2ts', 'video', 'video/mp2t', 'video', 'Blu-ray Stream', false),
  e('mts', 'code', 'text/typescript', 'code', 'TypeScript ES Module', true),
  e('vob', 'video', 'video/dvd', 'video', 'DVD Video', false),
  e('3gp', 'video', 'video/3gpp', 'video', '3GPP Mobile Video', false),
  e('3g2', 'video', 'video/3gpp2', 'video', '3GPP2 Video', false),
  e('asf', 'video', 'video/x-ms-asf', 'video', 'ASF Video', false),
  e('rmvb', 'video', 'application/vnd.rn-realmedia-vbr', 'binary', 'RealMedia VBR', false),
  e('f4v', 'video', 'video/x-f4v', 'video', 'Flash MP4 Video', false),

  // Web & Styles (16)
  e('html', 'web', 'text/html', 'code', 'HTML Document', true, true),
  e('htm', 'web', 'text/html', 'code', 'HTML Document', true, true),
  e('xhtml', 'web', 'application/xhtml+xml', 'code', 'XHTML Document', true),
  e('css', 'web', 'text/css', 'code', 'CSS Stylesheet', true, true),
  e('scss', 'web', 'text/x-scss', 'code', 'SCSS Stylesheet', true),
  e('sass', 'web', 'text/x-sass', 'code', 'Sass Stylesheet', true),
  e('less', 'web', 'text/x-less', 'code', 'Less Stylesheet', true),
  e('styl', 'web', 'text/plain', 'code', 'Stylus Stylesheet', true),
  e('vue', 'web', 'text/plain', 'code', 'Vue Component', true),
  e('svelte', 'web', 'text/plain', 'code', 'Svelte Component', true),
  e('astro', 'web', 'text/plain', 'code', 'Astro Component', true),
  e('ejs', 'web', 'text/plain', 'code', 'EJS Template', true),
  e('hbs', 'web', 'text/plain', 'code', 'Handlebars', true),
  e('pug', 'web', 'text/plain', 'code', 'Pug Template', true),
  e('wasm', 'web', 'application/wasm', 'binary', 'WebAssembly', false),
  e('webmanifest', 'web', 'application/manifest+json', 'code', 'Web App Manifest', true),

  // Programming & Scripting Languages (56)
  e('js', 'code', 'text/javascript', 'code', 'JavaScript', true, true),
  e('mjs', 'code', 'text/javascript', 'code', 'JavaScript Module', true),
  e('cjs', 'code', 'text/javascript', 'code', 'CommonJS Module', true),
  e('jsx', 'code', 'text/jsx', 'code', 'React JSX', true, true),
  e('tsx', 'code', 'text/tsx', 'code', 'React TSX', true, true),
  e('cts', 'code', 'text/typescript', 'code', 'TypeScript CJS', true),
  e('py', 'code', 'text/x-python', 'code', 'Python', true, true),
  e('pyw', 'code', 'text/x-python', 'code', 'Python Windowed', true),
  e('pyi', 'code', 'text/x-python', 'code', 'Python Stub', true),
  e('ipynb', 'code', 'application/x-ipynb+json', 'code', 'Notebook JSON', true),
  e('rs', 'code', 'text/x-rust', 'code', 'Rust', true, true),
  e('c', 'code', 'text/x-c', 'code', 'C Source', true, true),
  e('h', 'code', 'text/x-c', 'code', 'C Header', true),
  e('cc', 'code', 'text/x-c++', 'code', 'C++ Source', true),
  e('cpp', 'code', 'text/x-c++', 'code', 'C++ Source', true, true),
  e('cxx', 'code', 'text/x-c++', 'code', 'C++ Source', true),
  e('hpp', 'code', 'text/x-c++', 'code', 'C++ Header', true),
  e('hh', 'code', 'text/x-c++', 'code', 'C++ Header', true),
  e('cs', 'code', 'text/x-csharp', 'code', 'C# Source', true, true),
  e('fs', 'code', 'text/plain', 'code', 'F# Source', true),
  e('vb', 'code', 'text/plain', 'code', 'Visual Basic', true),
  e('java', 'code', 'text/x-java', 'code', 'Java Source', true, true),
  e('kt', 'code', 'text/x-kotlin', 'code', 'Kotlin Source', true, true),
  e('kts', 'code', 'text/x-kotlin', 'code', 'Kotlin Script', true),
  e('scala', 'code', 'text/x-scala', 'code', 'Scala Source', true),
  e('groovy', 'code', 'text/plain', 'code', 'Groovy Script', true),
  e('gradle', 'code', 'text/plain', 'code', 'Gradle Build', true),
  e('go', 'code', 'text/x-go', 'code', 'Go Source', true, true),
  e('rb', 'code', 'text/x-ruby', 'code', 'Ruby Source', true, true),
  e('php', 'code', 'text/x-php', 'code', 'PHP Source', true, true),
  e('swift', 'code', 'text/x-swift', 'code', 'Swift Source', true, true),
  e('m', 'code', 'text/x-objc', 'code', 'Objective-C', true),
  e('mm', 'code', 'text/x-objc++', 'code', 'Objective-C++', true),
  e('dart', 'code', 'text/plain', 'code', 'Dart Source', true),
  e('lua', 'code', 'text/x-lua', 'code', 'Lua Script', true, true),
  e('pl', 'code', 'text/x-perl', 'code', 'Perl Script', true),
  e('pm', 'code', 'text/x-perl', 'code', 'Perl Module', true),
  e('r', 'code', 'text/x-r', 'code', 'R Script', true),
  e('jl', 'code', 'text/plain', 'code', 'Julia Source', true),
  e('ex', 'code', 'text/plain', 'code', 'Elixir Source', true),
  e('exs', 'code', 'text/plain', 'code', 'Elixir Script', true),
  e('erl', 'code', 'text/plain', 'code', 'Erlang Source', true),
  e('hs', 'code', 'text/x-haskell', 'code', 'Haskell Source', true),
  e('ml', 'code', 'text/plain', 'code', 'OCaml Source', true),
  e('clj', 'code', 'text/plain', 'code', 'Clojure Source', true),
  e('zig', 'code', 'text/plain', 'code', 'Zig Source', true),
  e('nim', 'code', 'text/plain', 'code', 'Nim Source', true),
  e('sol', 'code', 'text/plain', 'code', 'Solidity', true),
  e('asm', 'code', 'text/plain', 'code', 'Assembly', true),
  e('sh', 'code', 'text/x-shellscript', 'code', 'Shell Script', true, true),
  e('bash', 'code', 'text/x-shellscript', 'code', 'Bash Script', true),
  e('zsh', 'code', 'text/x-shellscript', 'code', 'Zsh Script', true),
  e('fish', 'code', 'text/plain', 'code', 'Fish Script', true),
  e('ps1', 'code', 'text/plain', 'code', 'PowerShell Script', true, true),
  e('psm1', 'code', 'text/plain', 'code', 'PowerShell Module', true),
  e('bat', 'code', 'text/plain', 'code', 'Windows Batch', true, true),
  e('cmd', 'code', 'text/plain', 'code', 'Command Script', true),
  e('awk', 'code', 'text/plain', 'code', 'AWK Script', true),
  e('cmake', 'code', 'text/plain', 'code', 'CMake Script', true),
  e('makefile', 'code', 'text/plain', 'code', 'Makefile', true),
  e('dockerfile', 'code', 'text/plain', 'code', 'Dockerfile', true),
  e('diff', 'code', 'text/x-diff', 'code', 'Diff Patch', true),
  e('patch', 'code', 'text/x-diff', 'code', 'Patch File', true),
  e('graphql', 'code', 'text/plain', 'code', 'GraphQL', true),
  e('gql', 'code', 'text/plain', 'code', 'GraphQL', true),
  e('proto', 'code', 'text/plain', 'code', 'Protocol Buffers', true),
  e('glsl', 'code', 'text/plain', 'code', 'GLSL Shader', true),
  e('hlsl', 'code', 'text/plain', 'code', 'HLSL Shader', true),
  e('gd', 'code', 'text/plain', 'code', 'GDScript', true),
  e('ink', 'code', 'text/plain', 'code', 'Ink Narrative', true),
  e('yarn', 'code', 'text/plain', 'code', 'Yarn Dialogue', true),
  e('tw', 'code', 'text/plain', 'code', 'Twee Story', true),

  // Structured Data & Config (28)
  e('json', 'data', 'application/json', 'code', 'JSON Data', true, true),
  e('jsonc', 'data', 'application/json', 'code', 'JSON with Comments', true),
  e('json5', 'data', 'application/json5', 'code', 'JSON5 Data', true),
  e('jsonl', 'data', 'application/x-ndjson', 'code', 'JSON Lines', true),
  e('ndjson', 'data', 'application/x-ndjson', 'code', 'NDJSON', true),
  e('canvas', 'data', 'application/json', 'code', 'Canvas Graph JSON', true),
  e('geojson', 'data', 'application/geo+json', 'code', 'GeoJSON Map', true),
  e('xml', 'data', 'application/xml', 'code', 'XML Data', true, true),
  e('xsd', 'data', 'application/xml', 'code', 'XML Schema', true),
  e('xsl', 'data', 'application/xml', 'code', 'XSLT Transform', true),
  e('yaml', 'data', 'application/yaml', 'code', 'YAML Config', true, true),
  e('yml', 'data', 'application/yaml', 'code', 'YAML Config', true, true),
  e('toml', 'data', 'application/toml', 'code', 'TOML Config', true, true),
  e('ini', 'data', 'text/plain', 'code', 'INI Config', true, true),
  e('cfg', 'data', 'text/plain', 'code', 'Config File', true),
  e('conf', 'data', 'text/plain', 'code', 'Configuration', true),
  e('env', 'data', 'text/plain', 'code', 'Environment Vars', true),
  e('properties', 'data', 'text/plain', 'code', 'Properties File', true),
  e('plist', 'data', 'application/xml', 'code', 'Property List', true),
  e('reg', 'data', 'text/plain', 'code', 'Registry File', true),
  e('opml', 'data', 'text/xml', 'code', 'OPML Outline', true),
  e('kml', 'data', 'application/vnd.google-earth.kml+xml', 'code', 'KML Map', true),
  e('gpx', 'data', 'application/gpx+xml', 'code', 'GPX Track', true),
  e('ics', 'data', 'text/calendar', 'code', 'iCalendar Event', true),
  e('vcf', 'data', 'text/vcard', 'code', 'vCard Contact', true),
  e('rss', 'data', 'application/rss+xml', 'code', 'RSS Feed', true),
  e('atom', 'data', 'application/atom+xml', 'code', 'Atom Feed', true),
  e('parquet', 'data', 'application/octet-stream', 'binary', 'Apache Parquet', false),

  // Databases (10)
  e('sqlite', 'database', 'application/vnd.sqlite3', 'binary', 'SQLite 3 DB', false, true),
  e('sqlite3', 'database', 'application/vnd.sqlite3', 'binary', 'SQLite 3 DB', false, true),
  e('db', 'database', 'application/vnd.sqlite3', 'binary', 'Database File', false, true),
  e('db3', 'database', 'application/vnd.sqlite3', 'binary', 'SQLite DB3', false),
  e('s3db', 'database', 'application/vnd.sqlite3', 'binary', 'SQLite S3DB', false),
  e('sql', 'database', 'application/sql', 'code', 'SQL Script', true, true),
  e('accdb', 'database', 'application/msaccess', 'binary', 'Access Database', false),
  e('mdb', 'database', 'application/x-msaccess', 'binary', 'Legacy Access DB', false),
  e('duckdb', 'database', 'application/octet-stream', 'binary', 'DuckDB Database', false),
  e('sav', 'database', 'application/octet-stream', 'binary', 'Data Archive', false),

  // Archives & Packages (22)
  e('zip', 'archive', 'application/zip', 'binary', 'ZIP Archive', false, true),
  e('7z', 'archive', 'application/x-7z-compressed', 'binary', '7-Zip Archive', false, true),
  e('rar', 'archive', 'application/vnd.rar', 'binary', 'RAR Archive', false, true),
  e('tar', 'archive', 'application/x-tar', 'binary', 'TAR Archive', false, true),
  e('gz', 'archive', 'application/gzip', 'binary', 'GZIP Archive', false, true),
  e('tgz', 'archive', 'application/gzip', 'binary', 'TAR GZIP', false),
  e('bz2', 'archive', 'application/x-bzip2', 'binary', 'BZIP2 Archive', false),
  e('xz', 'archive', 'application/x-xz', 'binary', 'XZ Archive', false),
  e('zst', 'archive', 'application/zstd', 'binary', 'Zstandard Archive', false),
  e('cab', 'archive', 'application/vnd.ms-cab-compressed', 'binary', 'CAB Archive', false),
  e('iso', 'archive', 'application/x-iso9660-image', 'binary', 'ISO Disc Image', false),
  e('dmg', 'archive', 'application/x-apple-diskimage', 'binary', 'Disk Image', false),
  e('jar', 'archive', 'application/java-archive', 'binary', 'Java Archive', false),
  e('war', 'archive', 'application/java-archive', 'binary', 'Web Archive', false),
  e('apk', 'archive', 'application/vnd.android.package-archive', 'binary', 'Android Package', false),
  e('aab', 'archive', 'application/octet-stream', 'binary', 'Android Bundle', false),
  e('ipa', 'archive', 'application/octet-stream', 'binary', 'iOS Archive', false),
  e('deb', 'archive', 'application/vnd.debian.binary-package', 'binary', 'Debian Package', false),
  e('rpm', 'archive', 'application/x-rpm', 'binary', 'RPM Package', false),
  e('msi', 'archive', 'application/x-msi', 'binary', 'Windows Installer', false),
  e('nupkg', 'archive', 'application/zip', 'binary', 'NuGet Package', false),
  e('whl', 'archive', 'application/zip', 'binary', 'Python Wheel', false),

  // 3D Models & Scenes (14)
  e('obj', 'model3d', 'text/plain', 'code', 'Wavefront OBJ', true, true),
  e('mtl', 'model3d', 'text/plain', 'code', 'OBJ Material', true),
  e('gltf', 'model3d', 'model/gltf+json', 'code', 'glTF JSON 3D', true, true),
  e('glb', 'model3d', 'model/gltf-binary', 'binary', 'glTF Binary 3D', false, true),
  e('stl', 'model3d', 'model/stl', 'binary', 'STL 3D Mesh', false, true),
  e('fbx', 'model3d', 'application/octet-stream', 'binary', 'FBX 3D Scene', false, true),
  e('dae', 'model3d', 'model/vnd.collada+xml', 'code', 'COLLADA XML', true),
  e('ply', 'model3d', 'application/octet-stream', 'binary', 'PLY Point Cloud', false),
  e('3ds', 'model3d', 'application/x-3ds', 'binary', '3D Studio Mesh', false),
  e('blend', 'model3d', 'application/octet-stream', 'binary', 'Blender Project', false),
  e('usd', 'model3d', 'model/vnd.usd+zip', 'binary', 'USD 3D Scene', false),
  e('usdz', 'model3d', 'model/vnd.usdz+zip', 'binary', 'USDZ AR Scene', false),
  e('3mf', 'model3d', 'model/3mf', 'binary', '3D Print 3MF', false),
  e('step', 'model3d', 'application/step', 'code', 'CAD STEP Model', true),

  // Fonts (7)
  e('ttf', 'font', 'font/ttf', 'binary', 'TrueType Font', false, true),
  e('otf', 'font', 'font/otf', 'binary', 'OpenType Font', false, true),
  e('woff2', 'font', 'font/woff2', 'binary', 'WOFF2 Web Font', false, true),
  e('woff', 'font', 'font/woff', 'binary', 'WOFF Web Font', false),
  e('eot', 'font', 'application/vnd.ms-fontobject', 'binary', 'Embedded OpenType', false),
  e('fon', 'font', 'application/octet-stream', 'binary', 'Bitmap Font', false),
  e('fnt', 'font', 'text/plain', 'code', 'Font Descriptor', true),

  // Generic / Executable / Binary / Project (12)
  e('bin', 'other', 'application/octet-stream', 'binary', 'Binary File', false, true),
  e('dat', 'other', 'application/octet-stream', 'binary', 'Data File', false),
  e('rawdata', 'other', 'application/octet-stream', 'binary', 'Raw Data', false),
  e('bak', 'other', 'application/octet-stream', 'binary', 'Backup File', false),
  e('tmp', 'other', 'application/octet-stream', 'binary', 'Temporary File', false),
  e('exe', 'other', 'application/vnd.microsoft.portable-executable', 'binary', 'Executable', false),
  e('dll', 'other', 'application/x-msdownload', 'binary', 'Dynamic Library', false),
  e('so', 'other', 'application/x-sharedlib', 'binary', 'Shared Object', false),
  e('dylib', 'other', 'application/octet-stream', 'binary', 'Dynamic Library', false),
  e('scriv', 'archive', 'application/zip', 'binary', 'Manuscript Archive', false),
  e('keth', 'archive', 'application/zip', 'binary', 'Ketharune Package', false),
  e('hex', 'other', 'text/plain', 'code', 'Intel HEX', true),
];

const FORMAT_MAP = new Map<FileFormatId, FileFormatSpec>(
  FILE_FORMATS.map((f) => [f.id, f]),
);

const EXT_MAP = new Map<string, ExtensionSpec>(
  FILE_EXTENSION_CATALOG.map((item) => [item.ext.toLowerCase(), item]),
);

function cleanExt(rawExt: string | undefined | null): string {
  if (!rawExt) return '';
  return rawExt.trim().replace(/^\.+/, '').toLowerCase();
}

export function getFormatSpec(format: FileFormatId): FileFormatSpec {
  return FORMAT_MAP.get(format) ?? FORMAT_MAP.get('other')!;
}

export function getExtensionSpec(rawExt: string | undefined | null): ExtensionSpec | null {
  const ext = cleanExt(rawExt);
  if (!ext) return null;
  return EXT_MAP.get(ext) ?? null;
}

export function getFormatForExtension(rawExt: string | undefined | null): FileFormatId {
  const spec = getExtensionSpec(rawExt);
  return spec ? spec.format : 'other';
}

export function getOptimalExtensionForFormat(format: FileFormatId): string {
  return getFormatSpec(format).defaultExt;
}

export function searchExtensions(query: string, format: FileFormatId | 'all' = 'all'): ExtensionSpec[] {
  const q = cleanExt(query);
  let pool = format === 'all'
    ? FILE_EXTENSION_CATALOG
    : FILE_EXTENSION_CATALOG.filter((item) => item.format === format);

  if (q) {
    pool = pool.filter(
      (item) =>
        item.ext.includes(q) ||
        item.label.toLowerCase().includes(q) ||
        item.mime.toLowerCase().includes(q),
    );
  }

  return [...pool].sort((a, b) => {
    const aExact = a.ext === q ? 1 : 0;
    const bExact = b.ext === q ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;
    const aStarts = q && a.ext.startsWith(q) ? 1 : 0;
    const bStarts = q && b.ext.startsWith(q) ? 1 : 0;
    if (aStarts !== bStarts) return bStarts - aStarts;
    if (Boolean(a.popular) !== Boolean(b.popular)) return a.popular ? -1 : 1;
    return a.ext.localeCompare(b.ext);
  });
}

export function buildFallbackTextStarter(rawExt: string, rawTitle: string): string {
  const ext = cleanExt(rawExt);
  const title = rawTitle.trim() || 'Untitled';
  const safeXml = title.replace(/[<>&"]/g, (ch) =>
    ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '&' ? '&amp;' : '&quot;',
  );
  switch (ext) {
    case 'md':
    case 'markdown':
    case 'mdx':
    case 'mdown':
    case 'mkd':
    case 'rmd':
    case 'qmd':
      return `# ${title}\n\n`;
    case 'fountain':
    case 'spmd':
      return `Title: ${title}\n\nINT. LOCATION - DAY\n\n`;
    case 'html':
    case 'htm':
    case 'xhtml':
      return `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>${safeXml}</title>\n</head>\n<body>\n  <h1>${safeXml}</h1>\n</body>\n</html>\n`;
    case 'svg':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">\n  <rect width="800" height="500" fill="#f8fafc" />\n  <text x="400" y="255" text-anchor="middle" font-family="sans-serif" font-size="28" fill="#1e293b">${safeXml}</text>\n</svg>\n`;
    case 'json':
    case 'jsonc':
    case 'json5':
    case 'geojson':
    case 'canvas':
      return JSON.stringify({ title, items: [] }, null, 2) + '\n';
    case 'csv':
      return 'Column 1,Column 2,Column 3\n,,\n';
    case 'tsv':
      return 'Column 1\tColumn 2\tColumn 3\n\t\t\n';
    case 'xml':
    case 'opml':
      return `<?xml version="1.0" encoding="UTF-8"?>\n<document title="${safeXml}">\n</document>\n`;
    case 'yaml':
    case 'yml':
      return `title: "${title.replace(/"/g, '\\"')}"\nitems: []\n`;
    case 'toml':
      return `title = "${title.replace(/"/g, '\\"')}"\n`;
    case 'sql':
      return `-- ${title}\nCREATE TABLE IF NOT EXISTS items (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  title TEXT NOT NULL,\n  notes TEXT\n);\n`;
    case 'css':
    case 'scss':
    case 'sass':
    case 'less':
      return `/* ${title} */\n`;
    case 'js':
    case 'mjs':
    case 'cjs':
    case 'jsx':
    case 'ts':
    case 'mts':
    case 'cts':
    case 'tsx':
      return `// ${title}\n`;
    case 'py':
    case 'pyw':
    case 'pyi':
      return `# ${title}\n`;
    case 'rs':
      return `// ${title}\n`;
    case 'obj':
      return `# ${title}\nv -1.0 -1.0 0.0\nv 1.0 -1.0 0.0\nv 0.0 1.0 0.0\nf 1 2 3\n`;
    case 'srt':
      return `1\n00:00:00,000 --> 00:00:03,000\n${title}\n`;
    case 'vtt':
      return `WEBVTT\n\n00:00:00.000 --> 00:00:03.000\n${title}\n`;
    default:
      return '';
  }
}
