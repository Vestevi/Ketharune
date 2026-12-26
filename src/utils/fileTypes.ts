import type { MediaKind, Node } from '../types/index.ts';
import type { Language } from '../i18n.ts';
import { displayTitle } from './nodes.ts';
import { getExtensionSpec } from './fileCatalog.ts';

export interface FileTypeInfo {
  ext: string;
  mimeType: string;
  mediaKind: MediaKind;
}

const IMAGE_EXTS: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  avif: 'image/avif',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  svg: 'image/svg+xml',
};

const AUDIO_EXTS: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  opus: 'audio/opus',
  weba: 'audio/webm',
  mid: 'audio/midi',
  midi: 'audio/midi',
};

const VIDEO_EXTS: Record<string, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  m4v: 'video/mp4',
  wmv: 'video/x-ms-wmv',
  flv: 'video/x-flv',
  ogv: 'video/ogg',
};

const TEXT_PROSE_EXTS: Record<string, string> = {
  md: 'text/markdown',
  markdown: 'text/markdown',
  mdx: 'text/markdown',
  txt: 'text/plain',
  fountain: 'text/plain',
  tex: 'text/x-tex',
  rtf: 'application/rtf',
  log: 'text/plain',
  srt: 'text/plain',
  vtt: 'text/vtt',
  ass: 'text/plain',
};

const CODE_DATA_EXTS: Record<string, string> = {
  json: 'application/json',
  canvas: 'application/json',
  geojson: 'application/geo+json',
  csv: 'text/csv',
  tsv: 'text/tab-separated-values',
  xml: 'application/xml',
  html: 'text/html',
  htm: 'text/html',
  xhtml: 'application/xhtml+xml',
  css: 'text/css',
  scss: 'text/x-scss',
  sass: 'text/x-sass',
  less: 'text/x-less',
  js: 'text/javascript',
  mjs: 'text/javascript',
  cjs: 'text/javascript',
  jsx: 'text/jsx',
  ts: 'text/typescript',
  mts: 'text/typescript',
  tsx: 'text/tsx',
  py: 'text/x-python',
  rs: 'text/x-rust',
  c: 'text/x-c',
  h: 'text/x-c',
  cc: 'text/x-c++',
  cpp: 'text/x-c++',
  cxx: 'text/x-c++',
  hpp: 'text/x-c++',
  java: 'text/x-java',
  kt: 'text/x-kotlin',
  kts: 'text/x-kotlin',
  go: 'text/x-go',
  rb: 'text/x-ruby',
  php: 'text/x-php',
  cs: 'text/x-csharp',
  swift: 'text/x-swift',
  lua: 'text/x-lua',
  sql: 'application/sql',
  sh: 'text/x-shellscript',
  bash: 'text/x-shellscript',
  zsh: 'text/x-shellscript',
  ps1: 'text/plain',
  bat: 'text/plain',
  cmd: 'text/plain',
  yaml: 'application/yaml',
  yml: 'application/yaml',
  toml: 'application/toml',
  ini: 'text/plain',
  cfg: 'text/plain',
  conf: 'text/plain',
  env: 'text/plain',
  properties: 'text/plain',
  gradle: 'text/plain',
  vue: 'text/plain',
  svelte: 'text/plain',
  graphql: 'text/plain',
  gql: 'text/plain',
  proto: 'text/plain',
  diff: 'text/x-diff',
  patch: 'text/x-diff',
  bib: 'text/x-bibtex',
  opml: 'text/xml',
  kml: 'application/vnd.google-earth.kml+xml',
};

const BINARY_EXT_MIMES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation',
  epub: 'application/epub+zip',
  fb2: 'application/x-fictionbook+xml',
  mobi: 'application/x-mobipocket-ebook',
  zip: 'application/zip',
  '7z': 'application/x-7z-compressed',
  rar: 'application/vnd.rar',
  tar: 'application/x-tar',
  gz: 'application/gzip',
  xz: 'application/x-xz',
  bz2: 'application/x-bzip2',
  sqlite: 'application/vnd.sqlite3',
  db: 'application/vnd.sqlite3',
  wasm: 'application/wasm',
  ttf: 'font/ttf',
  otf: 'font/otf',
  woff: 'font/woff',
  woff2: 'font/woff2',
  psd: 'application/octet-stream',
  ai: 'application/postscript',
  blend: 'application/octet-stream',
  obj: 'text/plain',
  fbx: 'application/octet-stream',
  glb: 'model/gltf-binary',
  gltf: 'model/gltf+json',
  stl: 'model/stl',
};

export const ARCHIVE_EXTS = new Set(['zip', '7z', 'rar', 'tar', 'gz', 'tgz', 'xz', 'bz2', 'zst', 'jar', 'war', 'apk', 'aab', 'ipa', 'deb', 'rpm', 'scriv', 'keth', 'cbz', 'cbr']);
export const SPREADSHEET_EXTS = new Set(['csv', 'tsv', 'xls', 'xlsx', 'xlsm', 'xlsb', 'xltx', 'ods', 'ots', 'numbers', 'dif', 'sylk']);
export const OFFICE_DOC_EXTS = new Set(['doc', 'docx', 'docm', 'dotx', 'dot', 'odt', 'ott', 'rtf', 'pptx', 'ppt', 'pptm', 'ppsx', 'odp', 'epub', 'fb2']);
export const DATABASE_EXTS = new Set(['sqlite', 'sqlite3', 'db', 'db3', 's3db', 'duckdb', 'accdb', 'mdb']);
export const FONT_EXTS = new Set(['ttf', 'otf', 'woff', 'woff2', 'eot', 'fon']);
export const MODEL3D_EXTS = new Set(['obj', 'mtl', 'gltf', 'glb', 'stl', 'fbx', 'dae', 'ply', '3ds', 'blend', 'usd', 'usdz', '3mf', 'step']);

export function normalizeExt(ext: string | undefined | null): string {
  if (!ext) return '';
  return ext.trim().replace(/^\.+/, '').toLowerCase();
}

export function extractExtFromFileName(name: string): string {
  const clean = name.trim();
  const base = clean.split(/[\\/]/).pop() ?? clean;
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return '';
  const ext = base.slice(dot + 1).toLowerCase();
  if (!/^[a-z0-9_+-]{1,16}$/.test(ext)) return '';
  return ext;
}

export function classifyExtension(rawExt: string): FileTypeInfo {
  const ext = normalizeExt(rawExt);
  if (!ext) {
    return { ext: '', mimeType: 'application/octet-stream', mediaKind: 'binary' };
  }
  if (ext === 'pdf') {
    return { ext, mimeType: 'application/pdf', mediaKind: 'pdf' };
  }
  if (ext in IMAGE_EXTS) {
    return { ext, mimeType: IMAGE_EXTS[ext], mediaKind: 'image' };
  }
  if (ext in AUDIO_EXTS) {
    return { ext, mimeType: AUDIO_EXTS[ext], mediaKind: 'audio' };
  }
  if (ext in VIDEO_EXTS) {
    return { ext, mimeType: VIDEO_EXTS[ext], mediaKind: 'video' };
  }
  if (ext in TEXT_PROSE_EXTS) {
    return { ext, mimeType: TEXT_PROSE_EXTS[ext], mediaKind: 'text' };
  }
  if (ext in CODE_DATA_EXTS) {
    return { ext, mimeType: CODE_DATA_EXTS[ext], mediaKind: 'code' };
  }
  if (ext in BINARY_EXT_MIMES) {
    return { ext, mimeType: BINARY_EXT_MIMES[ext], mediaKind: 'binary' };
  }
  const cat = getExtensionSpec(ext);
  if (cat) {
    return { ext, mimeType: cat.mime, mediaKind: cat.mediaKind };
  }
  return { ext, mimeType: 'application/octet-stream', mediaKind: 'binary' };
}

export function getNodeFileExt(node: Node): string {
  if (node.kind === 'folder') return '';
  if (node.mediaKind === 'artboard') return '';
  const explicit = normalizeExt(node.fileExt);
  if (explicit) return explicit;
  const fromTitle = extractExtFromFileName(node.title);
  if (
    fromTitle &&
    (fromTitle in { ...IMAGE_EXTS, ...AUDIO_EXTS, ...VIDEO_EXTS, ...CODE_DATA_EXTS, ...TEXT_PROSE_EXTS, ...BINARY_EXT_MIMES } ||
      Boolean(getExtensionSpec(fromTitle)))
  ) {
    return fromTitle;
  }
  if (node.docType === 'screenplay') return 'fountain';
  if (node.docType === 'markdown') return 'md';
  return 'md';
}

export function getNodeMediaKind(node: Node): MediaKind {
  if (node.mediaKind) return node.mediaKind;
  if (node.assetPath) {
    return classifyExtension(getNodeFileExt(node)).mediaKind;
  }
  const ext = getNodeFileExt(node);
  if (ext in CODE_DATA_EXTS) return 'code';
  if (ext === 'svg') return 'image';
  return 'text';
}

export function splitDisplayFileNameParts(node: Node, lang: Language): { stem: string; ext: string } {
  const title = displayTitle(node, lang);
  if (node.kind === 'folder') return { stem: title, ext: '' };
  const ext = getNodeFileExt(node);
  if (!ext) return { stem: title, ext: '' };
  const suffix = `.${ext}`;
  if (title.toLowerCase().endsWith(suffix)) {
    return { stem: title.slice(0, title.length - suffix.length), ext };
  }
  return { stem: title, ext };
}

export function displayFileName(node: Node, lang: Language): string {
  const { stem, ext } = splitDisplayFileNameParts(node, lang);
  if (!ext) return stem;
  return `${stem}.${ext}`;
}

export function splitTitleAndExt(input: string, fallbackExt: string): { title: string; fileExt: string } {
  const trimmed = input.trim();
  const found = extractExtFromFileName(trimmed);
  if (found) {
    return {
      title: trimmed.slice(0, trimmed.length - found.length - 1).trim() || trimmed,
      fileExt: found,
    };
  }
  return {
    title: trimmed,
    fileExt: normalizeExt(fallbackExt),
  };
}

export function isBinaryMediaNode(node: Node): boolean {
  if (node.kind !== 'document') return false;
  if (!node.assetPath) return false;
  const mk = getNodeMediaKind(node);
  return mk === 'image' || mk === 'audio' || mk === 'video' || mk === 'pdf' || mk === 'binary';
}

export function isRawCodeOrDataNode(node: Node): boolean {
  if (node.kind !== 'document') return false;
  if (isBinaryMediaNode(node)) return false;
  const ext = getNodeFileExt(node);
  if (node.mediaKind === 'code') return true;
  if (ext === 'svg') return true;
  return ext in CODE_DATA_EXTS;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function isTextCodeExtension(ext: string): boolean {
  const n = normalizeExt(ext);
  if (n in TEXT_PROSE_EXTS || n in CODE_DATA_EXTS || n === 'svg') return true;
  const cat = getExtensionSpec(n);
  return Boolean(cat?.isText);
}

export interface DescribedFileType {
  /** True for human-authored prose/text/script documents whose literary genre dropdown makes sense */
  isProseDoc: boolean;
  /** Accurate human-readable file type label (e.g. "Canvas", "JSON", "Изображение") */
  badge: string;
  /** Normalized file extension without leading dot */
  ext: string;
}

export function describeNodeFileType(node: Node): DescribedFileType {
  const ext = getNodeFileExt(node);
  const mk = getNodeMediaKind(node);
  if (mk === 'artboard') return { isProseDoc: false, badge: 'Графический холст', ext: '' };
  if (ext === 'canvas') return { isProseDoc: false, badge: 'Canvas', ext };
  if (ext === 'json' || ext === 'geojson') return { isProseDoc: false, badge: 'JSON', ext };
  if (ext === 'csv' || ext === 'tsv') return { isProseDoc: false, badge: ext.toUpperCase(), ext };
  if (ext === 'pdf') return { isProseDoc: false, badge: 'PDF', ext };
  if (mk === 'image' || ext === 'svg') return { isProseDoc: false, badge: 'Изображение', ext };
  if (mk === 'audio') return { isProseDoc: false, badge: 'Аудио', ext };
  if (mk === 'video') return { isProseDoc: false, badge: 'Видео', ext };
  if (ARCHIVE_EXTS.has(ext)) return { isProseDoc: false, badge: 'Архив', ext };
  if (SPREADSHEET_EXTS.has(ext)) return { isProseDoc: false, badge: 'Таблица', ext };
  if (FONT_EXTS.has(ext)) return { isProseDoc: false, badge: 'Шрифт', ext };
  if (ext === 'sqlite' || ext === 'db') return { isProseDoc: false, badge: 'База данных', ext };
  if (ext === 'docx' || ext === 'doc' || ext === 'odt' || ext === 'rtf' || ext === 'epub' || ext === 'fb2') {
    return { isProseDoc: false, badge: ext.toUpperCase(), ext };
  }
  if (mk === 'code' || (ext in CODE_DATA_EXTS)) return { isProseDoc: false, badge: ext ? ext.toUpperCase() : 'Код', ext };
  if (mk === 'binary') return { isProseDoc: false, badge: ext ? ext.toUpperCase() : 'Бинарный', ext };
  return { isProseDoc: true, badge: ext ? ext.toUpperCase() : 'MD', ext };
}

export const COMMON_DOC_EXTENSIONS = [
  'md', 'txt', 'canvas', 'fountain', 'tex', 'json', 'csv', 'tsv', 'html', 'xml', 'yaml', 'sql', 'js', 'ts', 'py', 'rs', 'css',
] as const;

export function base64ToUint8Array(base64: string): Uint8Array {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  const chunk = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, Math.min(i + chunk, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}
