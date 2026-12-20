import { BUNDLED_FONTS } from './bundledFonts.ts';

export type FontCategory =
  | 'serif'
  | 'sans'
  | 'slab'
  | 'mono'
  | 'handwriting'
  | 'display'
  | 'system';

export interface FontMeta {
  name: string;
  category: FontCategory;
  source: 'bundled' | 'system';
}

export const SYSTEM_WRITING_FONTS: string[] = [
  // Classic literary & book serifs
  'Georgia',
  'Garamond',
  'Palatino Linotype',
  'Book Antiqua',
  'Bookman Old Style',
  'Cambria',
  'Constantia',
  'Times New Roman',
  'Century Schoolbook',
  'Sitka Text',
  'Sitka Display',
  'Baskerville',
  'Big Caslon',
  'Charter',
  'Didot',
  'Hoefler Text',
  'Iowan Old Style',
  'Minion Pro',
  'Sabon',
  'Cochin',
  'Sylfaen',
  'DejaVu Serif',
  'Liberation Serif',
  // Typewriter & monospace
  'American Typewriter',
  'Courier New',
  'Consolas',
  'Lucida Console',
  'Monaco',
  'Menlo',
  'Andale Mono',
  'DejaVu Sans Mono',
  'Liberation Mono',
  // Clean editorial & system sans
  'Segoe UI',
  'Segoe UI Variable',
  'Calibri',
  'Candara',
  'Corbel',
  'Verdana',
  'Tahoma',
  'Trebuchet MS',
  'Gill Sans',
  'Optima',
  'Avenir Next',
  'Helvetica Neue',
  'Arial',
  'Franklin Gothic Medium',
  'Century Gothic',
  'Lucida Sans',
  'DejaVu Sans',
  'Liberation Sans',
  // Calligraphic, script & expressive system
  'Segoe Print',
  'Segoe Script',
  'Gabriola',
  'Brush Script MT',
  'Comic Sans MS',
  'Rockwell',
  'Copperplate',
  'Papyrus',
];

const SYSTEM_SET = new Set(SYSTEM_WRITING_FONTS);

const HANDWRITING_HINTS = [
  'caveat', 'kalam', 'indie flower', 'shadows into light', 'handlee', 'patrick hand',
  'schoolbell', 'coming soon', 'just another hand', 'reenie beanie', 'la belle aurore',
  'neucha', 'pangolin', 'yomogi', 'yusei magic', 'amatic', 'comic', 'segoe print',
  'segoe script', 'gabriola', 'brush script',
];

const MONO_HINTS = [
  'mono', 'code', 'courier', 'console', 'consolas', 'monaco', 'menlo', 'inconsolata',
  'anonymous pro', 'special elite', 'cutive', 'typewriter',
];

const SLAB_HINTS = [
  'slab', 'arvo', 'bitter', 'bevan', 'patua', 'ultra', 'rye', 'smokum', 'kreon', 'rockwell',
];

const DISPLAY_HINTS = [
  'rubik ', 'bungee', 'monoton', 'faster one', 'fascinate', 'kavoon', 'knewave', 'kranky',
  'lalezar', 'lemon', 'lilita', 'lobster', 'cinzel', 'almendra', 'medieval', 'metamorphous',
  'nosifer', 'uncial', 'barcode', 'dots', 'subrayada', 'sketch', 'anton', 'archivo black',
  'copperplate', 'papyrus', 'arapey', 'kurale',
];

const SERIF_HINTS = [
  'serif', 'literata', 'lora', 'garamond', 'baskerville', 'caslon', 'crimson', 'spectral',
  'newsreader', 'frank ruhl', 'amiri', 'vollkorn', 'alegreya', 'playfair', 'cormorant',
  'merriweather', 'georgia', 'palatino', 'antiqua', 'bookman', 'cambria', 'constantia',
  'times', 'schoolbook', 'sitka', 'charter', 'didot', 'hoefler', 'iowan', 'minion',
  'sabon', 'cochin', 'sylfaen',
];

export function getFontCategory(name: string): FontCategory {
  const lower = name.toLowerCase();
  // Keep "Alegreya Sans" in sans rather than serif
  if (lower.includes('mono') || MONO_HINTS.some((h) => lower.includes(h))) return 'mono';
  if (HANDWRITING_HINTS.some((h) => lower.includes(h))) return 'handwriting';
  if (SLAB_HINTS.some((h) => lower.includes(h))) return 'slab';
  if (DISPLAY_HINTS.some((h) => lower.includes(h))) return 'display';
  if (lower.includes('sans')) return 'sans';
  if (SERIF_HINTS.some((h) => lower.includes(h))) return 'serif';
  return 'sans';
}

export const FONT_OPTIONS: string[] = Array.from(new Set([...BUNDLED_FONTS, ...SYSTEM_WRITING_FONTS]));

export const FONT_CATALOG: FontMeta[] = FONT_OPTIONS.map((name) => ({
  name,
  category: getFontCategory(name),
  source: SYSTEM_SET.has(name) ? 'system' : 'bundled',
}));

export const MONO_FONT_OPTIONS: string[] = FONT_OPTIONS.filter(
  (name) => getFontCategory(name) === 'mono',
);

export const RECOMMENDED_UI_FONTS: string[] = [
  'Wix Madefor Text',
  'Inter',
  'Manrope',
  'Onest',
  'Geist',
  'Fira Sans',
  'Source Sans 3',
  'Source Sans Pro',
  'PT Sans',
  'IBM Plex Sans',
  'Nunito',
  'Nunito Sans',
  'Ubuntu',
  'Work Sans',
  'Plus Jakarta Sans',
  'Instrument Sans',
  'Figtree',
  'Outfit',
  'Sora',
  'Urbanist',
  'Geologica',
  'Commissioner',
  'Noto Sans',
  'Segoe UI Variable',
  'Segoe UI',
];

export const RECOMMENDED_HEADING_FONTS: string[] = [
  'Cormorant Garamond',
  'Playfair Display SC',
  'EB Garamond',
  'Literata',
  'Lora',
  'Spectral',
  'Newsreader',
  'Libre Baskerville',
  'Crimson Pro',
  'Vollkorn',
  'Alegreya',
  'Cinzel',
  'Cinzel Decorative',
  'PT Serif',
  'IBM Plex Serif',
  'Source Serif 4',
  'Wix Madefor Display',
  'Manrope',
  'Sora',
  'Geist',
  'Unbounded',
  'Georgia',
  'Palatino Linotype',
  'Cambria',
].filter((f, i, arr) => arr.indexOf(f) === i && (FONT_OPTIONS.includes(f) || f === 'Unbounded'));

export function getFontFamilyCss(fontName: string): string {
  const clean = (fontName || '').trim();
  if (!clean || clean === 'serif') return "Georgia, 'Times New Roman', serif";
  if (clean === 'sans') return "'Segoe UI Variable', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif";
  if (clean === 'mono') return "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  const escaped = clean.replace(/["'\\]/g, '');
  const cat = getFontCategory(escaped);
  if (cat === 'mono') return `"${escaped}", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  if (cat === 'handwriting') return `"${escaped}", 'Segoe Print', cursive`;
  if (cat === 'serif' || cat === 'slab') return `"${escaped}", Georgia, 'Times New Roman', serif`;
  if (cat === 'display') return `"${escaped}", Georgia, serif`;
  return `"${escaped}", 'Segoe UI Variable', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif`;
}
