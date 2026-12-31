/**
 * Ketharune Cursor Customization Library & Strict Custom Cursor Validator.
 *
 * - 28 original, legally clean (GNU GPLv3 / Ketharune original vector art) cursor skins
 *   engineered specifically for crisp rendering on both light and dark UI surfaces.
 * - Strict validator for user-uploaded images & GIFs (16×16 to 64×64 px, <= 512 KB,
 *   safe aspect ratio <= 2.5:1) so oversized files like 1920×1080 can NEVER break the UI.
 */

export type CursorEffectType =
  | 'none'
  | 'glow'
  | 'ring'
  | 'spotlight'
  | 'comet'
  | 'sparkles'
  | 'ripple'
  | 'aura';

export const CURSOR_EFFECT_OPTIONS: ReadonlyArray<{
  id: CursorEffectType;
  label: string;
  desc: string;
}> = [
  { id: 'none', label: 'Без эффекта', desc: 'Чистый курсор без подсветки и следа' },
  { id: 'glow', label: 'Мягкое свечение', desc: 'Деликатный ореол света вокруг курсора' },
  { id: 'ring', label: 'Плавное кольцо', desc: 'Тонкое следящее кольцо с откликом на клик' },
  { id: 'spotlight', label: 'Фокус-прожектор', desc: 'Чёткий световой круг для чтения и фокуса' },
  { id: 'comet', label: 'Чернильная комета', desc: 'Шёлковый затухающий след при движении' },
  { id: 'sparkles', label: 'Искры вдохновения', desc: 'Лёгкие светящиеся частицы за курсором' },
  { id: 'ripple', label: 'Волны при клике', desc: 'Тактильные расходящиеся круги при нажатии' },
  { id: 'aura', label: 'Двойная аура', desc: 'Сочетание мягкого ядра и дышащего кольца' },
];

export type CursorSkinCategory = 'writer' | 'minimal' | 'gem' | 'creative';

export interface CursorSkinDef {
  readonly id: string;
  readonly name: string;
  readonly category: CursorSkinCategory;
  readonly hotspotX: number;
  readonly hotspotY: number;
  readonly width: number;
  readonly height: number;
  readonly buildSvg: (accent: string) => string;
}

export interface CustomCursorConfig {
  dataUrl: string;
  hotspotX: number;
  hotspotY: number;
  width: number;
  height: number;
  animated?: boolean;
}

export const CURSOR_MIN_PX = 16;
export const CURSOR_MAX_PX = 64;
export const CURSOR_MAX_BYTES = 512 * 1024; // 512 KB
export const CURSOR_MAX_ASPECT = 2.5;

export const ALLOWED_CURSOR_EXTS = ['png', 'svg', 'webp', 'gif', 'ico', 'cur'] as const;
export const ALLOWED_CURSOR_MIMES = new Set([
  'image/png',
  'image/svg+xml',
  'image/webp',
  'image/gif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'application/octet-stream', // some Windows systems report .cur as octet-stream
]);

function safeHex(hex: string, fallback = '#d97706'): string {
  return /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : fallback;
}

function arrowSvg(fill: string, stroke: string, innerGloss?: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
    <path d="M4 2.5L23.5 14.2L14.4 15.8L10.2 24.5L4 2.5Z" fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>
    ${innerGloss ? `<path d="M6.2 5.4L19.4 13.4L13.1 14.5L6.2 5.4Z" fill="${innerGloss}" opacity="0.45"/>` : ''}
  </svg>`;
}

export const CURSOR_SKINS: ReadonlyArray<CursorSkinDef> = [
  // ---- WRITER & EDITORIAL (8) ----
  {
    id: 'quill-gold',
    name: 'Золотое перо',
    category: 'writer',
    hotspotX: 3,
    hotspotY: 25,
    width: 28,
    height: 28,
    buildSvg: () => `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
      <path d="M24 3C16.5 3.5 10.5 8.5 7 16.5L3 25L11.5 21C19.5 17.5 24.5 11.5 24 3Z" fill="#f59e0b" stroke="#1c1917" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M4.5 23.5L20 8" stroke="#fef3c7" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M12.5 12L17 11.5M10 16L14.5 15.5" stroke="#78350f" stroke-width="1.1" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'quill-ivory',
    name: 'Белое перо',
    category: 'writer',
    hotspotX: 3,
    hotspotY: 25,
    width: 28,
    height: 28,
    buildSvg: () => `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
      <path d="M24 3C16.5 3.5 10.5 8.5 7 16.5L3 25L11.5 21C19.5 17.5 24.5 11.5 24 3Z" fill="#fafaf9" stroke="#27272a" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M4.5 23.5L20.5 7.5" stroke="#a1a1aa" stroke-width="1.3" stroke-linecap="round"/>
      <circle cx="3.5" cy="24.5" r="1.4" fill="#18181b"/>
    </svg>`,
  },
  {
    id: 'fountain-pen',
    name: 'Перьевая ручка',
    category: 'writer',
    hotspotX: 3,
    hotspotY: 3,
    width: 28,
    height: 28,
    buildSvg: (a) => {
      const c = safeHex(a);
      return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
        <path d="M3 3L14.5 7.2L24.5 17.2L17.2 24.5L7.2 14.5L3 3Z" fill="#27272a" stroke="#fafafa" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M3 3L13 13" stroke="${c}" stroke-width="1.5" stroke-linecap="round"/>
        <circle cx="13.2" cy="13.2" r="2.1" fill="${c}" stroke="#fafafa" stroke-width="1"/>
        <path d="M16 19.5L19.5 16" stroke="#fbbf24" stroke-width="2" stroke-linecap="round"/>
      </svg>`;
    },
  },
  {
    id: 'ink-nib',
    name: 'Стальное перо',
    category: 'writer',
    hotspotX: 3,
    hotspotY: 3,
    width: 28,
    height: 28,
    buildSvg: () => `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
      <path d="M3 3L17 8.5L21 15L15 21L8.5 17L3 3Z" fill="#e4e4e7" stroke="#18181b" stroke-width="1.7" stroke-linejoin="round"/>
      <path d="M3.5 3.5L12.2 12.2" stroke="#18181b" stroke-width="1.5" stroke-linecap="round"/>
      <circle cx="12.5" cy="12.5" r="2" fill="#18181b"/>
      <rect x="16.5" y="13.8" width="8" height="3.6" rx="1.2" transform="rotate(45 16.5 13.8)" fill="#f59e0b" stroke="#18181b" stroke-width="1.2"/>
    </svg>`,
  },
  {
    id: 'calligraphy-brush',
    name: 'Каллиграфия',
    category: 'writer',
    hotspotX: 3,
    hotspotY: 25,
    width: 28,
    height: 28,
    buildSvg: (a) => {
      const c = safeHex(a);
      return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
        <path d="M23.5 3.5L24.5 4.5C25.2 5.2 25.2 6.3 24.5 7L12.8 18.7L9.3 15.2L21 3.5C21.7 2.8 22.8 2.8 23.5 3.5Z" fill="#27272a" stroke="#ffffff" stroke-width="1.4"/>
        <path d="M9.3 15.2C6.4 16 4.8 18.3 4.5 21C4.3 22.8 3.2 24.1 2.8 25.2C5.2 25 8.1 24.1 10.2 22C11.4 20.8 12.2 19.6 12.8 18.7L9.3 15.2Z" fill="${c}" stroke="#18181b" stroke-width="1.4" stroke-linejoin="round"/>
      </svg>`;
    },
  },
  {
    id: 'pencil-graphite',
    name: 'Карандаш',
    category: 'writer',
    hotspotX: 3,
    hotspotY: 25,
    width: 28,
    height: 28,
    buildSvg: () => `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
      <path d="M19.5 4L24 8.5L10.5 22L4 24L6 17.5L19.5 4Z" fill="#fbbf24" stroke="#18181b" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M17.5 6L22 10.5" stroke="#ef4444" stroke-width="3.2" stroke-linecap="butt"/>
      <path d="M6 17.5L10.5 22L4 24L6 17.5Z" fill="#fde68a" stroke="#18181b" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M4.6 21.8L6.2 23.4L4 24L4.6 21.8Z" fill="#18181b"/>
    </svg>`,
  },
  {
    id: 'book-bookmark',
    name: 'Книжная закладка',
    category: 'writer',
    hotspotX: 4,
    hotspotY: 3,
    width: 28,
    height: 28,
    buildSvg: (a) => {
      const c = safeHex(a);
      return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
        <path d="M4 3L21 11.5L14.5 14.5L18.5 24L12.5 19.5L8.5 24L4 3Z" fill="${c}" stroke="#ffffff" stroke-width="1.7" stroke-linejoin="round"/>
        <path d="M4 3L21 11.5L14.5 14.5L18.5 24L12.5 19.5L8.5 24L4 3Z" stroke="#18181b" stroke-width="0.7" stroke-linejoin="round"/>
      </svg>`;
    },
  },
  {
    id: 'editorial-caret',
    name: 'Редактор',
    category: 'writer',
    hotspotX: 14,
    hotspotY: 14,
    width: 28,
    height: 28,
    buildSvg: (a) => {
      const c = safeHex(a);
      return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
        <path d="M10 4H18M10 24H18M14 4V24" stroke="#ffffff" stroke-width="4.2" stroke-linecap="round"/>
        <path d="M10 4H18M10 24H18M14 4V24" stroke="#18181b" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="14" cy="14" r="2.6" fill="${c}" stroke="#ffffff" stroke-width="1.2"/>
      </svg>`;
    },
  },

  // ---- MINIMAL & CRYSTAL GLASS (7) ----
  {
    id: 'crystal-glass',
    name: 'Кристальное стекло',
    category: 'minimal',
    hotspotX: 4,
    hotspotY: 3,
    width: 28,
    height: 28,
    buildSvg: (a) => {
      const c = safeHex(a);
      return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
        <path d="M4 2.5L23.5 14L14.3 15.7L10.3 24.5L4 2.5Z" fill="#ffffff" fill-opacity="0.72" stroke="${c}" stroke-width="1.9" stroke-linejoin="round"/>
        <path d="M5.8 5.2L19.6 13.3L13.3 14.4L5.8 5.2Z" fill="#ffffff" fill-opacity="0.85"/>
        <path d="M4 2.5L14.3 15.7" stroke="#ffffff" stroke-width="1" stroke-opacity="0.9"/>
      </svg>`;
    },
  },
  {
    id: 'minimal-dark',
    name: 'Графит',
    category: 'minimal',
    hotspotX: 4,
    hotspotY: 3,
    width: 28,
    height: 28,
    buildSvg: () => arrowSvg('#18181b', '#ffffff', '#52525b'),
  },
  {
    id: 'minimal-light',
    name: 'Снежный минимал',
    category: 'minimal',
    hotspotX: 4,
    hotspotY: 3,
    width: 28,
    height: 28,
    buildSvg: () => arrowSvg('#ffffff', '#18181b', '#e4e4e7'),
  },
  {
    id: 'accent-arrow',
    name: 'В цвет темы',
    category: 'minimal',
    hotspotX: 4,
    hotspotY: 3,
    width: 28,
    height: 28,
    buildSvg: (a) => arrowSvg(safeHex(a), '#ffffff', '#ffffff'),
  },
  {
    id: 'soft-orb',
    name: 'Мягкая сфера',
    category: 'minimal',
    hotspotX: 12,
    hotspotY: 12,
    width: 24,
    height: 24,
    buildSvg: (a) => {
      const c = safeHex(a);
      return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="8.5" fill="${c}" fill-opacity="0.28" stroke="#ffffff" stroke-width="2"/>
        <circle cx="12" cy="12" r="7.5" stroke="${c}" stroke-width="1.5"/>
        <circle cx="12" cy="12" r="2.6" fill="#ffffff" stroke="#18181b" stroke-width="1"/>
      </svg>`;
    },
  },
  {
    id: 'halo-ring',
    name: 'Кольцо-ореол',
    category: 'minimal',
    hotspotX: 13,
    hotspotY: 13,
    width: 26,
    height: 26,
    buildSvg: (a) => {
      const c = safeHex(a);
      return `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26" fill="none">
        <circle cx="13" cy="13" r="9" stroke="#18181b" stroke-width="3.2" stroke-opacity="0.6"/>
        <circle cx="13" cy="13" r="9" stroke="#ffffff" stroke-width="1.6"/>
        <circle cx="13" cy="13" r="3" fill="${c}" stroke="#ffffff" stroke-width="1.2"/>
      </svg>`;
    },
  },
  {
    id: 'chevron-sleek',
    name: 'Тонкий шеврон',
    category: 'minimal',
    hotspotX: 4,
    hotspotY: 4,
    width: 28,
    height: 28,
    buildSvg: (a) => {
      const c = safeHex(a);
      return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
        <path d="M4 4L23 11.5L15 15L11.5 23L4 4Z" fill="#18181b" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>
        <circle cx="13.5" cy="13.5" r="1.8" fill="#ffffff"/>
      </svg>`;
    },
  },

  // ---- GEMSTONE PALETTE (6) ----
  {
    id: 'ruby-arrow',
    name: 'Рубин',
    category: 'gem',
    hotspotX: 4,
    hotspotY: 3,
    width: 28,
    height: 28,
    buildSvg: () => arrowSvg('#e11d48', '#ffffff', '#fda4af'),
  },
  {
    id: 'emerald-arrow',
    name: 'Изумруд',
    category: 'gem',
    hotspotX: 4,
    hotspotY: 3,
    width: 28,
    height: 28,
    buildSvg: () => arrowSvg('#059669', '#ffffff', '#6ee7b7'),
  },
  {
    id: 'sapphire-arrow',
    name: 'Сапфир',
    category: 'gem',
    hotspotX: 4,
    hotspotY: 3,
    width: 28,
    height: 28,
    buildSvg: () => arrowSvg('#2563eb', '#ffffff', '#93c5fd'),
  },
  {
    id: 'amber-arrow',
    name: 'Янтарь',
    category: 'gem',
    hotspotX: 4,
    hotspotY: 3,
    width: 28,
    height: 28,
    buildSvg: () => arrowSvg('#d97706', '#ffffff', '#fde68a'),
  },
  {
    id: 'amethyst-arrow',
    name: 'Аметист',
    category: 'gem',
    hotspotX: 4,
    hotspotY: 3,
    width: 28,
    height: 28,
    buildSvg: () => arrowSvg('#7c3aed', '#ffffff', '#c4b5fd'),
  },
  {
    id: 'rose-quartz',
    name: 'Розовый кварц',
    category: 'gem',
    hotspotX: 4,
    hotspotY: 3,
    width: 28,
    height: 28,
    buildSvg: () => arrowSvg('#ec4899', '#ffffff', '#fbcfe8'),
  },

  // ---- PRECISION, CYBER, RETRO & RUNE (7) ----
  {
    id: 'precision-crosshair',
    name: 'Точный прицел',
    category: 'creative',
    hotspotX: 14,
    hotspotY: 14,
    width: 28,
    height: 28,
    buildSvg: (a) => {
      const c = safeHex(a);
      return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
        <path d="M14 2V9M14 19V26M2 14H9M19 14H26" stroke="#18181b" stroke-width="3.6" stroke-linecap="round"/>
        <path d="M14 2V9M14 19V26M2 14H9M19 14H26" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/>
        <circle cx="14" cy="14" r="5" stroke="${c}" stroke-width="1.6"/>
        <circle cx="14" cy="14" r="1.5" fill="${c}"/>
      </svg>`;
    },
  },
  {
    id: 'architect-compass',
    name: 'Архитектор',
    category: 'creative',
    hotspotX: 4,
    hotspotY: 4,
    width: 28,
    height: 28,
    buildSvg: () => `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
      <path d="M4 4L22 10L15 15L10 22L4 4Z" fill="#0f172a" stroke="#38bdf8" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M15 15L23 23" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/>
      <circle cx="4" cy="4" r="1.6" fill="#ffffff"/>
    </svg>`,
  },
  {
    id: 'cyber-neon',
    name: 'Неон-кибер',
    category: 'creative',
    hotspotX: 4,
    hotspotY: 3,
    width: 28,
    height: 28,
    buildSvg: () => `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
      <path d="M4 3L23.5 13.5L14.5 15.5L10.5 24.5L4 3Z" fill="#090d16" stroke="#00e5ff" stroke-width="2" stroke-linejoin="round"/>
      <path d="M6.8 6.8L17.5 12.6L12.6 13.8L6.8 6.8Z" fill="#00e5ff" opacity="0.65"/>
    </svg>`,
  },
  {
    id: 'cyber-magenta',
    name: 'Неон-маджента',
    category: 'creative',
    hotspotX: 4,
    hotspotY: 3,
    width: 28,
    height: 28,
    buildSvg: () => `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
      <path d="M4 3L23.5 13.5L14.5 15.5L10.5 24.5L4 3Z" fill="#13081a" stroke="#f43f5e" stroke-width="2" stroke-linejoin="round"/>
      <path d="M6.8 6.8L17.5 12.6L12.6 13.8L6.8 6.8Z" fill="#e879f9" opacity="0.72"/>
    </svg>`,
  },
  {
    id: 'pixel-classic',
    name: 'Пиксель-ретро',
    category: 'creative',
    hotspotX: 2,
    hotspotY: 2,
    width: 24,
    height: 24,
    buildSvg: () => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" shape-rendering="crispEdges">
      <path d="M2 2h2v2h2v2h2v2h2v2h2v2h2v2h-4v4h-2v-4H8v-2H6v-2H4v-2H2V2z" fill="#ffffff" stroke="#18181b" stroke-width="2"/>
    </svg>`,
  },
  {
    id: 'pixel-sword',
    name: 'Пиксельный клинок',
    category: 'creative',
    hotspotX: 3,
    hotspotY: 3,
    width: 28,
    height: 28,
    buildSvg: () => `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" shape-rendering="crispEdges">
      <rect x="2" y="2" width="4" height="4" fill="#38bdf8" stroke="#18181b" stroke-width="1"/>
      <rect x="5" y="5" width="4" height="4" fill="#7dd3fc" stroke="#18181b" stroke-width="1"/>
      <rect x="8" y="8" width="4" height="4" fill="#bae6fd" stroke="#18181b" stroke-width="1"/>
      <rect x="11" y="11" width="4" height="4" fill="#e0f2fe" stroke="#18181b" stroke-width="1"/>
      <rect x="14" y="14" width="4" height="4" fill="#f59e0b" stroke="#18181b" stroke-width="1"/>
      <rect x="10" y="18" width="4" height="4" fill="#f59e0b" stroke="#18181b" stroke-width="1"/>
      <rect x="18" y="10" width="4" height="4" fill="#f59e0b" stroke="#18181b" stroke-width="1"/>
      <rect x="18" y="18" width="4" height="4" fill="#78350f" stroke="#18181b" stroke-width="1"/>
      <rect x="21" y="21" width="4" height="4" fill="#fbbf24" stroke="#18181b" stroke-width="1"/>
    </svg>`,
  },
  {
    id: 'rune-spark',
    name: 'Руна Ketharune',
    category: 'creative',
    hotspotX: 5,
    hotspotY: 4,
    width: 28,
    height: 28,
    buildSvg: (a) => {
      const c = safeHex(a);
      return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
        <path d="M5 4L22 10.5L14.5 14.5L10.5 22L5 4Z" fill="${c}" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M19.5 16.5L21 20L24.5 21.5L21 23L19.5 26.5L18 23L14.5 21.5L18 20L19.5 16.5Z" fill="#fde68a" stroke="#18181b" stroke-width="0.9" stroke-linejoin="round"/>
      </svg>`;
    },
  },
];

export function getCursorSkinById(id: string): CursorSkinDef | null {
  return CURSOR_SKINS.find((s) => s.id === id) ?? null;
}

export function svgToCursorDataUrl(svg: string): string {
  const compact = svg.replace(/\s+/g, ' ').trim();
  return `data:image/svg+xml;utf8,${encodeURIComponent(compact)}`;
}

/**
 * Returns a valid CSS `cursor:` value for the chosen built-in or static custom cursor,
 * or `''` when using the OS default cursor (or an animated custom GIF overlay).
 */
export function buildCursorCssValue(
  skinId: string | undefined,
  accentHex: string,
  custom?: CustomCursorConfig | null,
): string {
  if (!skinId || skinId === 'system') return '';
  if (skinId === 'custom') {
    if (!custom?.dataUrl || custom.animated) return '';
    const hx = Math.max(0, Math.min(CURSOR_MAX_PX, Math.round(custom.hotspotX || 0)));
    const hy = Math.max(0, Math.min(CURSOR_MAX_PX, Math.round(custom.hotspotY || 0)));
    const safeUrl = custom.dataUrl.replace(/"/g, '%22');
    return `url("${safeUrl}") ${hx} ${hy}, auto`;
  }
  const skin = getCursorSkinById(skinId);
  if (!skin) return '';
  const dataUrl = svgToCursorDataUrl(skin.buildSvg(accentHex));
  return `url("${dataUrl}") ${skin.hotspotX} ${skin.hotspotY}, auto`;
}

export interface CustomCursorValidationInput {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
}

export type CustomCursorValidationResult =
  | { ok: true; isAnimatedGif: boolean; ext: string }
  | {
      ok: false;
      code: 'format' | 'size' | 'too_small' | 'too_large' | 'aspect' | 'corrupt';
      message: string;
      params?: Record<string, string | number>;
    };

export function validateCustomCursorMeta(input: CustomCursorValidationInput): CustomCursorValidationResult {
  const ext = (input.fileName.split('.').pop() || '').toLowerCase();
  const mime = (input.mimeType || '').toLowerCase();
  const extOk = (ALLOWED_CURSOR_EXTS as readonly string[]).includes(ext);
  const mimeOk = !mime || ALLOWED_CURSOR_MIMES.has(mime);

  if (!extOk || !mimeOk) {
    return {
      ok: false,
      code: 'format',
      message: 'Неподдерживаемый формат файла. Используйте PNG, SVG, WebP, GIF, ICO или CUR.',
    };
  }

  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return {
      ok: false,
      code: 'corrupt',
      message: 'Файл пустой или повреждён и не может использоваться как курсор.',
    };
  }

  if (input.sizeBytes > CURSOR_MAX_BYTES) {
    return {
      ok: false,
      code: 'size',
      message: 'Файл слишком большой ({kb} КБ). Максимальный вес курсора — {maxKb} КБ.',
      params: { kb: Math.round(input.sizeBytes / 1024), maxKb: Math.round(CURSOR_MAX_BYTES / 1024) },
    };
  }

  const w = Math.round(input.width);
  const h = Math.round(input.height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return {
      ok: false,
      code: 'corrupt',
      message: 'Не удалось определить размеры изображения. Выберите корректный файл курсора.',
    };
  }

  if (w < CURSOR_MIN_PX || h < CURSOR_MIN_PX) {
    return {
      ok: false,
      code: 'too_small',
      message: 'Изображение слишком маленькое ({w}×{h} px). Минимальный размер курсора — {min}×{min} px.',
      params: { w, h, min: CURSOR_MIN_PX },
    };
  }

  if (w > CURSOR_MAX_PX || h > CURSOR_MAX_PX) {
    return {
      ok: false,
      code: 'too_large',
      message: 'Изображение слишком большое ({w}×{h} px). Максимальный размер курсора — {max}×{max} px, чтобы курсор не перекрывал интерфейс.',
      params: { w, h, max: CURSOR_MAX_PX },
    };
  }

  const aspect = Math.max(w / h, h / w);
  if (aspect > CURSOR_MAX_ASPECT) {
    return {
      ok: false,
      code: 'aspect',
      message: 'Неподходящие пропорции изображения ({w}×{h} px). Курсор должен быть близким к квадрату.',
      params: { w, h },
    };
  }

  const isAnimatedGif = ext === 'gif' || mime === 'image/gif';
  return { ok: true, isAnimatedGif, ext };
}

/**
 * Strips potentially unsafe script/event constructs from uploaded SVG cursors.
 * Returns null if the string is not a valid SVG document.
 */
export function sanitizeCustomSvgCursor(rawSvg: string): string | null {
  if (!/<svg[\s>]/i.test(rawSvg)) return null;
  if (/<script\b|<foreignObject\b|javascript:/i.test(rawSvg)) return null;
  const cleaned = rawSvg.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  return cleaned;
}

export interface InspectedCustomCursor {
  dataUrl: string;
  width: number;
  height: number;
  isAnimatedGif: boolean;
}

/**
 * Reads, strictly validates, and prepares a user-uploaded custom cursor file in the browser.
 */
export async function inspectCustomCursorFile(
  file: File,
): Promise<{ ok: true; cursor: InspectedCustomCursor } | { ok: false; message: string; params?: Record<string, string | number> }> {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const preCheck = validateCustomCursorMeta({
    fileName: file.name,
    mimeType: file.type,
    sizeBytes: file.size,
    width: 32,
    height: 32,
  });
  if (!preCheck.ok && (preCheck.code === 'format' || preCheck.code === 'size' || preCheck.code === 'corrupt')) {
    return { ok: false, message: preCheck.message, params: preCheck.params };
  }

  // SVG security validation
  if (ext === 'svg' || file.type === 'image/svg+xml') {
    const text = await file.text();
    const safeSvg = sanitizeCustomSvgCursor(text);
    if (!safeSvg) {
      return {
        ok: false,
        message: 'SVG-файл повреждён или содержит небезопасные скрипты и не может быть загружен.',
      };
    }
    const dataUrl = svgToCursorDataUrl(safeSvg);
    const dims = await probeImageDimensions(dataUrl);
    if (!dims) {
      return {
        ok: false,
        message: 'Не удалось прочитать SVG как изображение курсора. Проверьте атрибуты width/height/viewBox.',
      };
    }
    const fullCheck = validateCustomCursorMeta({
      fileName: file.name,
      mimeType: file.type || 'image/svg+xml',
      sizeBytes: file.size,
      width: dims.width,
      height: dims.height,
    });
    if (!fullCheck.ok) {
      return { ok: false, message: fullCheck.message, params: fullCheck.params };
    }
    return {
      ok: true,
      cursor: { dataUrl, width: dims.width, height: dims.height, isAnimatedGif: false },
    };
  }

  // Binary raster images (PNG / WebP / GIF / ICO / CUR)
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('read failed'));
    reader.readAsDataURL(file);
  });

  if (!dataUrl) {
    return { ok: false, message: 'Не удалось прочитать файл курсора.' };
  }

  const dims = await probeImageDimensions(dataUrl);
  if (!dims) {
    return {
      ok: false,
      message: 'Файл не является корректным изображением курсора или не поддерживается браузером.',
    };
  }

  const fullCheck = validateCustomCursorMeta({
    fileName: file.name,
    mimeType: file.type,
    sizeBytes: file.size,
    width: dims.width,
    height: dims.height,
  });
  if (!fullCheck.ok) {
    return { ok: false, message: fullCheck.message, params: fullCheck.params };
  }

  return {
    ok: true,
    cursor: {
      dataUrl,
      width: dims.width,
      height: dims.height,
      isAnimatedGif: fullCheck.isAnimatedGif,
    },
  };
}

function probeImageDimensions(src: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      resolve(w > 0 && h > 0 ? { width: w, height: h } : null);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
