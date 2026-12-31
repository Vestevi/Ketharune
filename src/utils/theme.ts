import {
  buildCursorCssValue,
  CURSOR_EFFECT_OPTIONS,
  CURSOR_MAX_PX,
  type CursorEffectType,
} from './cursorLibrary.ts';

export type UiDesign = 'current' | 'new' | 'studio' | 'zen' | 'cyber';
export const UI_DESIGNS: UiDesign[] = ['current', 'new', 'studio', 'zen', 'cyber'];

export type UiRadius = 'sharp' | 'soft' | 'rounded' | 'pill';
export type UiShadow = 'none' | 'subtle' | 'elevated';
export type UiBorderStyle = 'subtle' | 'crisp' | 'accent';
export type ScrollbarStyle = 'thin' | 'normal' | 'hidden';
export type EditorPageStyle = 'seamless' | 'paper' | 'framed';
export type SidebarPosition = 'left' | 'right';
export type UiDensity = 'compact' | 'comfortable' | 'spacious';
export type BgPattern = 'none' | 'dots' | 'grid' | 'lined' | 'parchment' | 'aurora' | 'diagonal' | 'stars';
export type EditorTextAlign = 'left' | 'justify';
export type AnimationSpeed = 'off' | 'fast' | 'normal' | 'smooth';
export type CrystalGlassTint = 'auto' | 'crystal' | 'aurora' | 'warm' | 'prism';
export const CRYSTAL_GLASS_TINTS: CrystalGlassTint[] = ['auto', 'crystal', 'aurora', 'warm', 'prism'];

export const BG_PATTERN_OPTIONS: BgPattern[] = [
  'none', 'dots', 'grid', 'lined', 'parchment', 'aurora', 'diagonal', 'stars',
];

export const UI_FONT_OPTIONS = [
  'auto',
  'Wix Madefor Text',
  'Fira Sans',
  'Source Sans Pro',
  'PT Sans',
  'Ubuntu',
  'IBM Plex Sans',
  'Inter',
  'Manrope',
  'Onest',
  'Geist',
  'Nunito',
  'JetBrains Mono',
  'system',
] as const;

export interface Appearance {
  accent: string;
  customBg?: string;
  customFg?: string;
  customSurface?: string;
  customBorder?: string;
  customEditorBg?: string;
  customSelection?: string;
  customCaret?: string;
  customHeadingColor?: string;
  uiScale: number;
  appBg?: string;
  appBgOpacity?: number;
  appBgBlur?: number;
  bgPattern?: BgPattern;
  bgPatternOpacity?: number;
  glassOpacity?: number;
  uiFont?: string;
  headingFont?: string;
  monoFont?: string;
  uiRadius?: UiRadius;
  uiShadow?: UiShadow;
  uiBorderStyle?: UiBorderStyle;
  scrollbarStyle?: ScrollbarStyle;
  editorPageStyle?: EditorPageStyle;
  editorParagraphIndent?: boolean;
  editorLetterSpacing?: number;
  editorParagraphSpacing?: number;
  editorTextAlign?: EditorTextAlign;
  editorPaddingX?: number;
  animationSpeed?: AnimationSpeed;
  contrastBoost?: boolean;
  crystalGlass?: boolean;
  crystalGlassStrength?: number;
  crystalGlassTint?: CrystalGlassTint;
  cursorGlow?: boolean;
  cursorGlowIntensity?: number;
  cursorEffect?: CursorEffectType;
  cursorSkin?: string;
  customCursorDataUrl?: string;
  customCursorHotspotX?: number;
  customCursorHotspotY?: number;
  customCursorWidth?: number;
  customCursorHeight?: number;
  customCursorAnimated?: boolean;
  customCss?: string;
}

export interface SavedCustomizationProfile {
  id: string;
  name: string;
  createdAt: number;
  design: UiDesign;
  theme: 'light' | 'dark' | 'sepia';
  settings: Partial<Appearance> & {
    density?: UiDensity;
    sidebarPosition?: SidebarPosition;
    editorFont?: string;
    editorFontSize?: number;
    lineHeight?: number;
    contentWidth?: number;
  };
}

export const CUSTOM_PROFILES_KEY = 'ketharune.customProfiles.v1';

export function loadCustomizationProfiles(): SavedCustomizationProfile[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(CUSTOM_PROFILES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomizationProfiles(profiles: SavedCustomizationProfile[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(CUSTOM_PROFILES_KEY, JSON.stringify(profiles.slice(0, 24)));
  } catch {
    // ignore storage quota errors
  }
}

export interface StudioThemePreset {
  id: string;
  label: string;
  swatch: [string, string, string]; // [bg, surface, accent]
  theme: 'light' | 'dark' | 'sepia';
  accent: string;
  customBg: string;
  customSurface: string;
  customBorder: string;
  customFg: string;
  uiRadius: UiRadius;
  uiShadow: UiShadow;
  uiBorderStyle: UiBorderStyle;
  bgPattern?: BgPattern;
}

export const STUDIO_THEME_PRESETS: StudioThemePreset[] = [
  {
    id: 'amber-parchment',
    label: 'Янтарный пергамент',
    swatch: ['#fbf7f0', '#ffffff', '#d97706'],
    theme: 'light',
    accent: '#d97706',
    customBg: '',
    customSurface: '',
    customBorder: '',
    customFg: '',
    uiRadius: 'soft',
    uiShadow: 'subtle',
    uiBorderStyle: 'subtle',
  },
  {
    id: 'nordic-slate',
    label: 'Скандинавский лёд',
    swatch: ['#f1f5f9', '#ffffff', '#2563eb'],
    theme: 'light',
    accent: '#2563eb',
    customBg: '#f3f6fb',
    customSurface: '#ffffff',
    customBorder: '#d9e2ec',
    customFg: '#102033',
    uiRadius: 'rounded',
    uiShadow: 'subtle',
    uiBorderStyle: 'subtle',
  },
  {
    id: 'emerald-botanical',
    label: 'Изумрудный сад',
    swatch: ['#f1f6f3', '#ffffff', '#059669'],
    theme: 'light',
    accent: '#059669',
    customBg: '#f2f7f4',
    customSurface: '#fbfdfc',
    customBorder: '#d2e3d9',
    customFg: '#13261d',
    uiRadius: 'rounded',
    uiShadow: 'subtle',
    uiBorderStyle: 'subtle',
  },
  {
    id: 'rose-editorial',
    label: 'Розовый кварц',
    swatch: ['#fdf4f6', '#ffffff', '#db2777'],
    theme: 'light',
    accent: '#db2777',
    customBg: '#fcf4f6',
    customSurface: '#ffffff',
    customBorder: '#f0d7df',
    customFg: '#2c1620',
    uiRadius: 'pill',
    uiShadow: 'elevated',
    uiBorderStyle: 'subtle',
  },
  {
    id: 'sakura-blossom',
    label: 'Цветущая сакура',
    swatch: ['#fff5f7', '#ffffff', '#e11d48'],
    theme: 'light',
    accent: '#e11d48',
    customBg: '#fff5f7',
    customSurface: '#ffffff',
    customBorder: '#f7d6df',
    customFg: '#2d1520',
    uiRadius: 'rounded',
    uiShadow: 'subtle',
    uiBorderStyle: 'subtle',
    bgPattern: 'dots',
  },
  {
    id: 'matcha-zen',
    label: 'Матча-дзен',
    swatch: ['#f3f5ec', '#fbfcf7', '#4d7c0f'],
    theme: 'light',
    accent: '#4d7c0f',
    customBg: '#f3f5ec',
    customSurface: '#fbfcf7',
    customBorder: '#dae2c8',
    customFg: '#1f2916',
    uiRadius: 'soft',
    uiShadow: 'subtle',
    uiBorderStyle: 'subtle',
    bgPattern: 'parchment',
  },
  {
    id: 'solarized-amber',
    label: 'Тёплый песок',
    swatch: ['#fdf6e3', '#eee8d5', '#b58900'],
    theme: 'sepia',
    accent: '#b58900',
    customBg: '#fdf6e3',
    customSurface: '#eee8d5',
    customBorder: '#dfd6be',
    customFg: '#3a4649',
    uiRadius: 'soft',
    uiShadow: 'none',
    uiBorderStyle: 'crisp',
  },
  {
    id: 'antique-library',
    label: 'Старинная библиотека',
    swatch: ['#f4ecd8', '#faf6e9', '#9a5b25'],
    theme: 'sepia',
    accent: '#9a5b25',
    customBg: '',
    customSurface: '',
    customBorder: '',
    customFg: '',
    uiRadius: 'soft',
    uiShadow: 'subtle',
    uiBorderStyle: 'crisp',
  },
  {
    id: 'espresso-noir',
    label: 'Тёмный эспрессо',
    swatch: ['#1a1816', '#2a2622', '#f59e0b'],
    theme: 'dark',
    accent: '#d97706',
    customBg: '',
    customSurface: '',
    customBorder: '',
    customFg: '',
    uiRadius: 'soft',
    uiShadow: 'subtle',
    uiBorderStyle: 'subtle',
  },
  {
    id: 'oled-midnight',
    label: 'OLED Полночь',
    swatch: ['#000000', '#0c0c0e', '#f59e0b'],
    theme: 'dark',
    accent: '#f59e0b',
    customBg: '#000000',
    customSurface: '#0b0b0e',
    customBorder: '#1f1f26',
    customFg: '#f4f4f5',
    uiRadius: 'soft',
    uiShadow: 'none',
    uiBorderStyle: 'crisp',
  },
  {
    id: 'catppuccin-mocha',
    label: 'Мокко Пастель',
    swatch: ['#1e1e2e', '#181825', '#cba6f7'],
    theme: 'dark',
    accent: '#8b5cf6',
    customBg: '#1e1e2e',
    customSurface: '#181825',
    customBorder: '#313244',
    customFg: '#cdd6f4',
    uiRadius: 'rounded',
    uiShadow: 'subtle',
    uiBorderStyle: 'subtle',
  },
  {
    id: 'nord-aurora',
    label: 'Северное сияние',
    swatch: ['#2e3440', '#3b4252', '#88c0d0'],
    theme: 'dark',
    accent: '#38bdf8',
    customBg: '#242933',
    customSurface: '#2e3440',
    customBorder: '#434c5e',
    customFg: '#eceff4',
    uiRadius: 'soft',
    uiShadow: 'subtle',
    uiBorderStyle: 'subtle',
  },
  {
    id: 'dracula-gothic',
    label: 'Готический сумрак',
    swatch: ['#1e1f29', '#282a36', '#ff79c6'],
    theme: 'dark',
    accent: '#ec4899',
    customBg: '#1e1f29',
    customSurface: '#282a36',
    customBorder: '#44475a',
    customFg: '#f8f8f2',
    uiRadius: 'rounded',
    uiShadow: 'elevated',
    uiBorderStyle: 'crisp',
  },
  {
    id: 'midnight-indigo',
    label: 'Ночной индиго',
    swatch: ['#0b1020', '#131b31', '#6366f1'],
    theme: 'dark',
    accent: '#6366f1',
    customBg: '#0c1121',
    customSurface: '#131a30',
    customBorder: '#232e4f',
    customFg: '#e6ecff',
    uiRadius: 'rounded',
    uiShadow: 'elevated',
    uiBorderStyle: 'crisp',
  },
  {
    id: 'cyber-violet',
    label: 'Неоновый фиолет',
    swatch: ['#0c0a18', '#151228', '#a855f7'],
    theme: 'dark',
    accent: '#9333ea',
    customBg: '#0c0a18',
    customSurface: '#141126',
    customBorder: '#2d2552',
    customFg: '#f0ebff',
    uiRadius: 'sharp',
    uiShadow: 'elevated',
    uiBorderStyle: 'accent',
  },
  {
    id: 'cyber-matrix',
    label: 'Кибер-матрица',
    swatch: ['#060d0a', '#0c1712', '#10b981'],
    theme: 'dark',
    accent: '#10b981',
    customBg: '#060d0a',
    customSurface: '#0c1712',
    customBorder: '#1a3829',
    customFg: '#dcfce7',
    uiRadius: 'sharp',
    uiShadow: 'elevated',
    uiBorderStyle: 'accent',
    bgPattern: 'grid',
  },
  {
    id: 'pine-night',
    label: 'Хвойная полночь',
    swatch: ['#0c1512', '#13211c', '#10b981'],
    theme: 'dark',
    accent: '#10b981',
    customBg: '#0c1512',
    customSurface: '#13201b',
    customBorder: '#223830',
    customFg: '#e4f3ec',
    uiRadius: 'rounded',
    uiShadow: 'subtle',
    uiBorderStyle: 'subtle',
  },
  {
    id: 'crimson-velvet',
    label: 'Алый бархат',
    swatch: ['#170e11', '#24161b', '#e11d48'],
    theme: 'dark',
    accent: '#e11d48',
    customBg: '#160d10',
    customSurface: '#22151a',
    customBorder: '#3c242d',
    customFg: '#f9e9ed',
    uiRadius: 'soft',
    uiShadow: 'elevated',
    uiBorderStyle: 'crisp',
  },
  {
    id: 'ocean-abyss',
    label: 'Морская глубина',
    swatch: ['#09161d', '#10242f', '#06b6d4'],
    theme: 'dark',
    accent: '#0891b2',
    customBg: '#09161d',
    customSurface: '#10232e',
    customBorder: '#1e3c4d',
    customFg: '#e2f4f8',
    uiRadius: 'rounded',
    uiShadow: 'subtle',
    uiBorderStyle: 'crisp',
  },
  {
    id: 'graphite-mono',
    label: 'Монохром графит',
    swatch: ['#111113', '#1c1c20', '#71717a'],
    theme: 'dark',
    accent: '#52525b',
    customBg: '#111113',
    customSurface: '#1a1a1e',
    customBorder: '#2c2c33',
    customFg: '#ededf0',
    uiRadius: 'sharp',
    uiShadow: 'none',
    uiBorderStyle: 'crisp',
  },
];

function clamp(n: number, min = 0, max = 255): number {
  return Math.min(max, Math.max(min, n));
}

export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const num = parseInt(h || '000000', 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const to = (v: number) => clamp(Math.round(v)).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

export function shade(hex: string, percent: number): string {
  const [r, g, b] = hexToRgb(hex);
  const t = percent < 0 ? 0 : 255;
  const p = Math.abs(percent) / 100;
  return rgbToHex((t - r) * p + r, (t - g) * p + g, (t - b) * p + b);
}

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim());
}

export function isValidDesign(value: unknown): value is UiDesign {
  return typeof value === 'string' && (UI_DESIGNS as readonly string[]).includes(value);
}

export function sanitizeAppearance(a: Partial<Appearance> | null | undefined): Appearance {
  const accent = isHexColor(a?.accent) ? a!.accent! : '#d97706';
  const uiScale = typeof a?.uiScale === 'number' && Number.isFinite(a.uiScale) ? Math.min(1.4, Math.max(0.8, a.uiScale)) : 1;
  const appBgOpacity = typeof a?.appBgOpacity === 'number' && Number.isFinite(a.appBgOpacity)
    ? Math.min(0.95, Math.max(0.15, a.appBgOpacity))
    : 0.86;
  const appBgBlur = typeof a?.appBgBlur === 'number' && Number.isFinite(a.appBgBlur)
    ? Math.min(24, Math.max(0, Math.round(a.appBgBlur)))
    : 0;
  const bgPattern: BgPattern = a?.bgPattern && BG_PATTERN_OPTIONS.includes(a.bgPattern) ? a.bgPattern : 'none';
  const bgPatternOpacity = typeof a?.bgPatternOpacity === 'number' && Number.isFinite(a.bgPatternOpacity)
    ? Math.min(0.45, Math.max(0.03, a.bgPatternOpacity))
    : 0.12;
  const glassOpacity = typeof a?.glassOpacity === 'number' && Number.isFinite(a.glassOpacity)
    ? Math.min(1, Math.max(0.65, a.glassOpacity))
    : 1;
  const uiRadius: UiRadius = a?.uiRadius && ['sharp', 'soft', 'rounded', 'pill'].includes(a.uiRadius) ? a.uiRadius : 'soft';
  const uiShadow: UiShadow = a?.uiShadow && ['none', 'subtle', 'elevated'].includes(a.uiShadow) ? a.uiShadow : 'subtle';
  const uiBorderStyle: UiBorderStyle = a?.uiBorderStyle && ['subtle', 'crisp', 'accent'].includes(a.uiBorderStyle) ? a.uiBorderStyle : 'subtle';
  const scrollbarStyle: ScrollbarStyle = a?.scrollbarStyle && ['thin', 'normal', 'hidden'].includes(a.scrollbarStyle) ? a.scrollbarStyle : 'normal';
  const editorPageStyle: EditorPageStyle = a?.editorPageStyle && ['seamless', 'paper', 'framed'].includes(a.editorPageStyle) ? a.editorPageStyle : 'seamless';
  const editorTextAlign: EditorTextAlign = a?.editorTextAlign === 'justify' ? 'justify' : 'left';
  const editorLetterSpacing = typeof a?.editorLetterSpacing === 'number' && Number.isFinite(a.editorLetterSpacing)
    ? Math.min(0.12, Math.max(-0.02, a.editorLetterSpacing))
    : 0;
  const editorParagraphSpacing = typeof a?.editorParagraphSpacing === 'number' && Number.isFinite(a.editorParagraphSpacing)
    ? Math.min(2.2, Math.max(0.4, a.editorParagraphSpacing))
    : 1.0;
  const editorPaddingX = typeof a?.editorPaddingX === 'number' && Number.isFinite(a.editorPaddingX)
    ? Math.min(96, Math.max(12, Math.round(a.editorPaddingX)))
    : 32;
  const animationSpeed: AnimationSpeed = a?.animationSpeed && ['off', 'fast', 'normal', 'smooth'].includes(a.animationSpeed)
    ? a.animationSpeed
    : 'normal';
  const legacy = a as Record<string, unknown> | undefined;
  const rawCgStrength = typeof a?.crystalGlassStrength === 'number'
    ? a.crystalGlassStrength
    : typeof legacy?.liquidGlassStrength === 'number'
      ? (legacy.liquidGlassStrength as number)
      : undefined;
  const crystalGlassStrength = typeof rawCgStrength === 'number' && Number.isFinite(rawCgStrength)
    ? Math.min(1, Math.max(0.25, rawCgStrength))
    : 0.72;
  const rawCgTint = (a?.crystalGlassTint ?? legacy?.liquidGlassTint) as CrystalGlassTint | undefined;
  const crystalGlassTint: CrystalGlassTint = rawCgTint && CRYSTAL_GLASS_TINTS.includes(rawCgTint)
    ? rawCgTint
    : 'auto';
  const crystalGlass = Boolean(a?.crystalGlass ?? legacy?.liquidGlass);
  const uiFont = typeof a?.uiFont === 'string' && a.uiFont.trim() ? a.uiFont.trim().slice(0, 80) : 'auto';
  const headingFont = typeof a?.headingFont === 'string' && a.headingFont.trim() ? a.headingFont.trim().slice(0, 80) : 'auto';
  const monoFont = typeof a?.monoFont === 'string' && a.monoFont.trim() ? a.monoFont.trim().slice(0, 80) : 'auto';
  const cursorGlowIntensity = typeof a?.cursorGlowIntensity === 'number' && Number.isFinite(a.cursorGlowIntensity)
    ? Math.max(0, Math.min(100, Math.round(a.cursorGlowIntensity)))
    : (a?.cursorGlow === false ? 0 : 28);
  const validEffects = CURSOR_EFFECT_OPTIONS.map((o) => o.id);
  const cursorEffect: CursorEffectType = a?.cursorEffect && validEffects.includes(a.cursorEffect)
    ? a.cursorEffect
    : (cursorGlowIntensity > 0 ? 'glow' : 'none');
  const cursorSkin = typeof a?.cursorSkin === 'string' && a.cursorSkin.trim() ? a.cursorSkin.trim().slice(0, 64) : 'system';
  const customCursorDataUrl = typeof a?.customCursorDataUrl === 'string' && a.customCursorDataUrl.startsWith('data:image/') && a.customCursorDataUrl.length < 900_000
    ? a.customCursorDataUrl
    : '';
  const customCursorHotspotX = typeof a?.customCursorHotspotX === 'number' && Number.isFinite(a.customCursorHotspotX)
    ? Math.max(0, Math.min(CURSOR_MAX_PX, Math.round(a.customCursorHotspotX)))
    : 0;
  const customCursorHotspotY = typeof a?.customCursorHotspotY === 'number' && Number.isFinite(a.customCursorHotspotY)
    ? Math.max(0, Math.min(CURSOR_MAX_PX, Math.round(a.customCursorHotspotY)))
    : 0;
  const customCursorWidth = typeof a?.customCursorWidth === 'number' && Number.isFinite(a.customCursorWidth)
    ? Math.max(0, Math.min(CURSOR_MAX_PX, Math.round(a.customCursorWidth)))
    : 32;
  const customCursorHeight = typeof a?.customCursorHeight === 'number' && Number.isFinite(a.customCursorHeight)
    ? Math.max(0, Math.min(CURSOR_MAX_PX, Math.round(a.customCursorHeight)))
    : 32;
  return {
    accent,
    uiScale,
    customBg: isHexColor(a?.customBg) ? a!.customBg! : undefined,
    customFg: isHexColor(a?.customFg) ? a!.customFg! : undefined,
    customSurface: isHexColor(a?.customSurface) ? a!.customSurface! : undefined,
    customBorder: isHexColor(a?.customBorder) ? a!.customBorder! : undefined,
    customEditorBg: isHexColor(a?.customEditorBg) ? a!.customEditorBg! : undefined,
    customSelection: isHexColor(a?.customSelection) ? a!.customSelection! : undefined,
    customCaret: isHexColor(a?.customCaret) ? a!.customCaret! : undefined,
    customHeadingColor: isHexColor(a?.customHeadingColor) ? a!.customHeadingColor! : undefined,
    appBgOpacity,
    appBgBlur,
    bgPattern,
    bgPatternOpacity,
    glassOpacity,
    uiFont,
    headingFont,
    monoFont,
    uiRadius,
    uiShadow,
    uiBorderStyle,
    scrollbarStyle,
    editorPageStyle,
    editorParagraphIndent: Boolean(a?.editorParagraphIndent),
    editorLetterSpacing,
    editorParagraphSpacing,
    editorTextAlign,
    editorPaddingX,
    animationSpeed,
    contrastBoost: Boolean(a?.contrastBoost),
    crystalGlass,
    crystalGlassStrength,
    crystalGlassTint,
    cursorGlow: a?.cursorGlow !== false && cursorGlowIntensity > 0,
    cursorGlowIntensity,
    cursorEffect,
    cursorSkin,
    customCursorDataUrl,
    customCursorHotspotX,
    customCursorHotspotY,
    customCursorWidth,
    customCursorHeight,
    customCursorAnimated: Boolean(a?.customCursorAnimated && customCursorDataUrl),
    customCss: typeof a?.customCss === 'string' ? a.customCss.slice(0, 12000) : '',
  };
}

function rgbLuminance([r, g, b]: [number, number, number]): number {
  const s = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * s(r) + 0.7152 * s(g) + 0.0722 * s(b);
}

export function contrastRatio(fg: string, bg: string): number {
  const l1 = rgbLuminance(hexToRgb(fg));
  const l2 = rgbLuminance(hexToRgb(bg));
  const light = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (light + 0.05) / (dark + 0.05);
}

export function contrastFgForBg(bg: string): string {
  const lum = rgbLuminance(hexToRgb(bg));
  return lum > 0.5 ? '#111827' : '#ffffff';
}

export function ensureFgContrast(a: Appearance): Appearance {
  if (!a.customBg) return a;
  const fg = a.customFg || contrastFgForBg(a.customBg);
  if (!a.customFg || a.customFg.toLowerCase() === a.customBg.toLowerCase() || contrastRatio(fg, a.customBg) < 2) {
    a.customFg = contrastFgForBg(a.customBg);
  }
  return a;
}

export function repairLegacyAppearance(a: Partial<Appearance> | null | undefined): Appearance {
  const s = sanitizeAppearance(a);
  if ((s.customBg || '').toLowerCase() === '#ff0000') { s.customBg = undefined; (s as Appearance & { theme?: string }).theme = 'light'; }
  if ((s.customFg || '').toLowerCase() === '#c9c9c9') s.customFg = undefined;
  return s;
}

/**
 * Generates an accessible harmonious random palette for the active dark/light mode.
 */
export function generateHarmoniousPalette(dark: boolean): {
  accent: string;
  customBg: string;
  customSurface: string;
  customBorder: string;
  customFg: string;
} {
  const hue = Math.floor(Math.random() * 360);
  const hslToHex = (h: number, s: number, l: number) => {
    const s1 = s / 100;
    const l1 = l / 100;
    const c = (1 - Math.abs(2 * l1 - 1)) * s1;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l1 - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
  };

  if (dark) {
    return {
      accent: hslToHex(hue, 72, 56),
      customBg: hslToHex(hue, 22, 8),
      customSurface: hslToHex(hue, 20, 12),
      customBorder: hslToHex(hue, 20, 21),
      customFg: hslToHex(hue, 18, 92),
    };
  }
  return {
    accent: hslToHex(hue, 70, 44),
    customBg: hslToHex(hue, 28, 96),
    customSurface: '#ffffff',
    customBorder: hslToHex(hue, 20, 86),
    customFg: hslToHex(hue, 24, 14),
  };
}

const RADIUS_TOKENS: Record<UiRadius, { sm: string; md: string; lg: string }> = {
  sharp: { sm: '2px', md: '4px', lg: '6px' },
  soft: { sm: '6px', md: '10px', lg: '14px' },
  rounded: { sm: '10px', md: '14px', lg: '20px' },
  pill: { sm: '14px', md: '20px', lg: '26px' },
};

export function applyAppearance(a: Appearance): void {
  const safe = sanitizeAppearance(a);
  const root = document.documentElement;
  const rootEl = document.getElementById('root');
  const dark = root.classList.contains('dark');
  const sepia = root.classList.contains('sepia');

  // Wallpaper background with custom overlay opacity & blur
  if (a?.appBg && /^data:image\//.test(a.appBg)) {
    root.dataset.appbg = '1';
    const c = dark ? '16,18,22' : sepia ? '244,236,216' : '251,247,240';
    const op = safe.appBgOpacity ?? 0.86;
    const op2 = Math.min(0.97, op + 0.06);
    const url = a.appBg.replace(/"/g, '%22');
    rootEl?.style.setProperty('background-image', `linear-gradient(rgba(${c},${op}),rgba(${c},${op2})), url("${url}")`);
    root.style.setProperty('--app-bg-blur', `${safe.appBgBlur ?? 0}px`);
  } else {
    delete root.dataset.appbg;
    rootEl?.style.removeProperty('background-image');
    root.style.removeProperty('--app-bg-blur');
  }

  // Procedural canvas pattern & glassmorphism
  root.dataset.pattern = safe.bgPattern || 'none';
  root.style.setProperty('--pattern-opacity', String(safe.bgPatternOpacity ?? 0.12));
  root.style.setProperty('--glass-opacity', `${Math.round((safe.glassOpacity ?? 1) * 100)}%`);
  root.dataset.animSpeed = safe.animationSpeed || 'normal';
  root.dataset.contrastBoost = safe.contrastBoost ? '1' : '0';

  // Ketharune Crystal Glass mode tokens (frosted depth, diamond edge highlight, translucent panels)
  const cgOn = Boolean(safe.crystalGlass);
  const cgStrength = safe.crystalGlassStrength ?? 0.72;
  root.dataset.crystalGlass = cgOn ? '1' : '0';
  root.dataset.crystalTint = safe.crystalGlassTint || 'auto';
  const glowPct = safe.cursorGlow === false ? 0 : (safe.cursorGlowIntensity ?? 28);
  const glowActive = glowPct > 0 && safe.cursorEffect !== 'none';
  root.dataset.cursorGlow = glowActive ? '1' : '0';
  root.style.setProperty('--keth-cursor-glow-alpha', (glowActive ? glowPct / 100 : 0).toFixed(2));

  // Managed cursor skin style tag (zero broken cursors, preserves artboard drawing & text carets)
  const cursorStyleId = 'ketharune-cursor-skin';
  let cursorStyleEl = document.getElementById(cursorStyleId) as HTMLStyleElement | null;
  const isCustomAnimated = safe.cursorSkin === 'custom' && Boolean(safe.customCursorAnimated) && Boolean(safe.customCursorDataUrl);
  const cursorCssVal = buildCursorCssValue(
    safe.cursorSkin,
    safe.accent,
    safe.customCursorDataUrl
      ? {
          dataUrl: safe.customCursorDataUrl,
          hotspotX: safe.customCursorHotspotX ?? 0,
          hotspotY: safe.customCursorHotspotY ?? 0,
          width: safe.customCursorWidth ?? 32,
          height: safe.customCursorHeight ?? 32,
          animated: Boolean(safe.customCursorAnimated),
        }
      : null,
  );
  if (isCustomAnimated) {
    root.dataset.cursorSkin = 'custom-gif';
    if (!cursorStyleEl) {
      cursorStyleEl = document.createElement('style');
      cursorStyleEl.id = cursorStyleId;
      document.head.appendChild(cursorStyleEl);
    }
    cursorStyleEl.textContent = `
      html[data-cursor-skin="custom-gif"]:not([data-keth-dragging="1"]),
      html[data-cursor-skin="custom-gif"]:not([data-keth-dragging="1"]) *:not([data-artboard-stage="true"]):not([data-artboard-stage="true"] *) {
        cursor: none !important;
      }
    `;
  } else if (cursorCssVal) {
    root.dataset.cursorSkin = safe.cursorSkin || 'custom';
    if (!cursorStyleEl) {
      cursorStyleEl = document.createElement('style');
      cursorStyleEl.id = cursorStyleId;
      document.head.appendChild(cursorStyleEl);
    }
    cursorStyleEl.textContent = `
      html[data-cursor-skin]:not([data-keth-dragging="1"]),
      html[data-cursor-skin]:not([data-keth-dragging="1"]) body,
      html[data-cursor-skin]:not([data-keth-dragging="1"]) button,
      html[data-cursor-skin]:not([data-keth-dragging="1"]) a,
      html[data-cursor-skin]:not([data-keth-dragging="1"]) select,
      html[data-cursor-skin]:not([data-keth-dragging="1"]) label,
      html[data-cursor-skin]:not([data-keth-dragging="1"]) [role="button"],
      html[data-cursor-skin]:not([data-keth-dragging="1"]) .cursor-pointer {
        cursor: ${cursorCssVal} !important;
      }
    `;
  } else {
    delete root.dataset.cursorSkin;
    if (cursorStyleEl) cursorStyleEl.remove();
  }
  if (cgOn) {
    root.style.setProperty('--cg-strength', String(cgStrength));
    root.style.setProperty('--cg-blur', `${Math.round(14 + cgStrength * 22)}px`);
    root.style.setProperty('--cg-sat', `${Math.round(140 + cgStrength * 65)}%`);
    const surfAlpha = dark
      ? Math.max(0.32, 0.72 - cgStrength * 0.34)
      : sepia
        ? Math.max(0.42, 0.80 - cgStrength * 0.32)
        : Math.max(0.36, 0.76 - cgStrength * 0.34);
    const sheetAlpha = Math.min(0.92, surfAlpha + 0.16);
    const chromeAlpha = Math.max(0.28, surfAlpha - 0.06);
    root.style.setProperty('--cg-surface-alpha', surfAlpha.toFixed(2));
    root.style.setProperty('--cg-sheet-alpha', sheetAlpha.toFixed(2));
    root.style.setProperty('--cg-chrome-alpha', chromeAlpha.toFixed(2));
  } else {
    root.style.removeProperty('--cg-strength');
    root.style.removeProperty('--cg-blur');
    root.style.removeProperty('--cg-sat');
    root.style.removeProperty('--cg-surface-alpha');
    root.style.removeProperty('--cg-sheet-alpha');
    root.style.removeProperty('--cg-chrome-alpha');
  }

  const setRgb = (name: string, hex: string) => {
    const [r, g, b] = hexToRgb(hex);
    root.style.setProperty(name, `${r} ${g} ${b}`);
  };
  setRgb('--accent-rgb', safe.accent);
  setRgb('--accent-hover-rgb', shade(safe.accent, -18));
  setRgb('--dark-accent-rgb', shade(safe.accent, 22));
  setRgb('--dark-accent-hover-rgb', shade(safe.accent, 38));
  root.style.setProperty('--ui-scale', String(safe.uiScale));

  // Radius / Shadow / Border / Scrollbar / Editor Page tokens
  const rad = RADIUS_TOKENS[safe.uiRadius || 'soft'];
  root.style.setProperty('--ui-radius-sm', rad.sm);
  root.style.setProperty('--ui-radius', rad.md);
  root.style.setProperty('--ui-radius-lg', rad.lg);
  root.dataset.radius = safe.uiRadius || 'soft';
  root.dataset.shadow = safe.uiShadow || 'subtle';
  root.dataset.borderStyle = safe.uiBorderStyle || 'subtle';
  root.dataset.scrollbar = safe.scrollbarStyle || 'normal';
  root.dataset.editorPage = safe.editorPageStyle || 'seamless';
  root.dataset.paraIndent = safe.editorParagraphIndent ? '1' : '0';
  root.dataset.editorAlign = safe.editorTextAlign || 'left';
  root.style.setProperty('--editor-letter-spacing', `${safe.editorLetterSpacing ?? 0}em`);
  root.style.setProperty('--editor-paragraph-spacing', `${safe.editorParagraphSpacing ?? 1}em`);
  root.style.setProperty('--editor-padding-x', `${safe.editorPaddingX ?? 32}px`);

  // Custom UI Font
  if (safe.uiFont && safe.uiFont !== 'auto') {
    const fontStack = safe.uiFont === 'system'
      ? "-apple-system, BlinkMacSystemFont, 'Segoe UI Variable', 'Segoe UI', Roboto, sans-serif"
      : `'${safe.uiFont.replace(/'/g, '')}', 'Segoe UI Variable', 'Segoe UI', -apple-system, BlinkMacSystemFont, 'Noto Sans JP', 'Noto Sans SC', 'Noto Sans KR', sans-serif`;
    root.style.setProperty('--ui-font-override', fontStack);
    root.dataset.uifont = 'custom';
  } else {
    root.style.removeProperty('--ui-font-override');
    delete root.dataset.uifont;
  }

  // Custom Heading Font
  if (safe.headingFont && safe.headingFont !== 'auto') {
    const hStack = safe.headingFont === 'system'
      ? "-apple-system, BlinkMacSystemFont, 'Segoe UI Variable', 'Segoe UI', Roboto, sans-serif"
      : `'${safe.headingFont.replace(/'/g, '')}', Georgia, serif`;
    root.style.setProperty('--heading-font-override', hStack);
    root.dataset.headingfont = 'custom';
  } else {
    root.style.removeProperty('--heading-font-override');
    delete root.dataset.headingfont;
  }

  // Custom Monospace / Code / Numbers Font
  if (safe.monoFont && safe.monoFont !== 'auto') {
    const mStack = safe.monoFont === 'system'
      ? "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace"
      : `'${safe.monoFont.replace(/'/g, '')}', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    root.style.setProperty('--mono-font-override', mStack);
    root.dataset.monofont = 'custom';
  } else {
    root.style.removeProperty('--mono-font-override');
    delete root.dataset.monofont;
  }

  // Granular Editor & Selection & Caret & Heading colors
  if (safe.customEditorBg) {
    root.style.setProperty('--custom-editor-bg', safe.customEditorBg);
    root.dataset.customEditorBg = '1';
  } else {
    root.style.removeProperty('--custom-editor-bg');
    delete root.dataset.customEditorBg;
  }
  if (safe.customSelection) {
    const [sr, sg, sb] = hexToRgb(safe.customSelection);
    root.style.setProperty('--custom-selection-bg', `rgba(${sr}, ${sg}, ${sb}, 0.34)`);
  } else {
    root.style.removeProperty('--custom-selection-bg');
  }
  if (safe.customCaret) {
    root.style.setProperty('--custom-caret-color', safe.customCaret);
  } else {
    root.style.removeProperty('--custom-caret-color');
  }
  if (safe.customHeadingColor) {
    root.style.setProperty('--custom-heading-color', safe.customHeadingColor);
  } else {
    root.style.removeProperty('--custom-heading-color');
  }

  // Custom Background
  if (safe.customBg) {
    setRgb('--paper-rgb', safe.customBg);
    document.body.style.backgroundColor = safe.customBg;
    root.style.setProperty('--custom-bg', safe.customBg);
    root.style.setProperty('--nd-sheet', safe.customBg);
    root.style.setProperty('--nd-chrome', shade(safe.customBg, dark ? -8 : -4));
    root.dataset.custombg = '1';
  } else {
    root.style.removeProperty('--paper-rgb');
    document.body.style.removeProperty('background-color');
    root.style.removeProperty('--custom-bg');
    root.style.removeProperty('--nd-sheet');
    root.style.removeProperty('--nd-chrome');
    delete root.dataset.custombg;
  }

  // Custom Surface (panels & cards)
  if (safe.customSurface) {
    root.style.setProperty('--custom-surface', safe.customSurface);
    root.style.setProperty('--custom-elevated', shade(safe.customSurface, dark ? 10 : -5));
    root.style.setProperty('--nd-surface', safe.customSurface);
    root.style.setProperty('--nd-elevated', shade(safe.customSurface, dark ? 10 : -5));
    root.dataset.customsurface = '1';
  } else {
    root.style.removeProperty('--custom-surface');
    root.style.removeProperty('--custom-elevated');
    root.style.removeProperty('--nd-surface');
    root.style.removeProperty('--nd-elevated');
    delete root.dataset.customsurface;
  }

  // Custom Border
  if (safe.customBorder) {
    root.style.setProperty('--custom-border', safe.customBorder);
    root.style.setProperty('--nd-border', safe.customBorder);
    root.style.setProperty('--nd-border-strong', shade(safe.customBorder, dark ? 15 : -12));
    root.dataset.customborder = '1';
  } else {
    root.style.removeProperty('--custom-border');
    root.style.removeProperty('--nd-border');
    root.style.removeProperty('--nd-border-strong');
    delete root.dataset.customborder;
  }

  // Custom Text Color
  root.style.removeProperty('--ink-rgb');
  root.style.removeProperty('--dark-text-rgb');
  root.style.removeProperty('--sepia-text-rgb');
  root.style.removeProperty('--nd-ink');
  if (safe.customFg) {
    const activeBg = safe.customBg || (dark ? '#1a1816' : sepia ? '#f4ecd8' : '#fbf7f0');
    if (safe.customBg || contrastRatio(safe.customFg, activeBg) >= 2.2) {
      if (dark) setRgb('--dark-text-rgb', safe.customFg);
      else if (sepia) setRgb('--sepia-text-rgb', safe.customFg);
      else setRgb('--ink-rgb', safe.customFg);
      root.style.setProperty('--nd-ink', safe.customFg);
    }
  }

  // Custom User CSS (scoped safely in dedicated style tag)
  const styleId = 'ketharune-custom-css';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  if (safe.customCss && safe.customCss.trim()) {
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = safe.customCss;
  } else if (styleEl) {
    styleEl.remove();
  }
}

export const ACCENT_PRESETS = [
  '#dc2626', '#ea580c', '#d97706', '#ca8a04', '#16a34a', '#059669',
  '#0891b2', '#2563eb', '#4f46e5', '#7c3aed', '#db2777', '#0d9488',
  '#e11d48', '#111827',
];

export const SEPIA_ACCENT_PRESETS = [
  '#7c2d12', '#9a5b25', '#b45309', '#a16207', '#4d7c0f', '#0f766e',
  '#1d4ed8', '#6d28d9', '#9d174d', '#b91c1c', '#3f3f46',
];
