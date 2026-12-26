export interface VectorAsset {
  id: string;
  label: string;
  category: 'ornament' | 'map';
  unicode?: string;
  viewBox: string;
  aspect: number; // width / height
  svgInner: string;
}

/**
 * 100% original / public-domain geometric typographic ornaments & chapter dividers
 * inspired by classical bookbinding and editorial typography.
 */
export const BOOK_ORNAMENTS: VectorAsset[] = [
  {
    id: 'aldus',
    label: 'Лист Альда',
    category: 'ornament',
    unicode: '❦',
    viewBox: '0 0 240 40',
    aspect: 6,
    svgInner: `
      <line x1="16" y1="20" x2="92" y2="20" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" opacity="0.65"/>
      <line x1="148" y1="20" x2="224" y2="20" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" opacity="0.65"/>
      <path d="M120 7 C112 7 107 14 111 20 C114 24 118 27 120 33 C122 27 126 24 129 20 C133 14 128 7 120 7 Z" fill="currentColor"/>
      <path d="M120 11 C116 14 116 19 120 24" fill="none" stroke="#ffffff" stroke-width="1" opacity="0.35"/>
      <circle cx="98" cy="20" r="2.2" fill="currentColor" opacity="0.8"/>
      <circle cx="142" cy="20" r="2.2" fill="currentColor" opacity="0.8"/>
    `,
  },
  {
    id: 'asterism',
    label: 'Астеризм',
    category: 'ornament',
    unicode: '⁂',
    viewBox: '0 0 240 40',
    aspect: 6,
    svgInner: `
      <line x1="24" y1="22" x2="94" y2="22" stroke="currentColor" stroke-width="1" opacity="0.45"/>
      <line x1="146" y1="22" x2="216" y2="22" stroke="currentColor" stroke-width="1" opacity="0.45"/>
      <path d="M120 7 L122 13 L128 13 L123 16 L125 22 L120 18 L115 22 L117 16 L112 13 L118 13 Z" fill="currentColor"/>
      <path d="M106 20 L107.6 24.5 L112 24.5 L108.5 27 L109.8 31.5 L106 28.8 L102.2 31.5 L103.5 27 L100 24.5 L104.4 24.5 Z" fill="currentColor" opacity="0.9"/>
      <path d="M134 20 L135.6 24.5 L140 24.5 L136.5 27 L137.8 31.5 L134 28.8 L130.2 31.5 L131.5 27 L128 24.5 L132.4 24.5 Z" fill="currentColor" opacity="0.9"/>
    `,
  },
  {
    id: 'celestial',
    label: 'Звёздный узор',
    category: 'ornament',
    unicode: '✦ ✧ ✦',
    viewBox: '0 0 240 40',
    aspect: 6,
    svgInner: `
      <line x1="18" y1="20" x2="88" y2="20" stroke="currentColor" stroke-width="1.2" opacity="0.55"/>
      <line x1="152" y1="20" x2="222" y2="20" stroke="currentColor" stroke-width="1.2" opacity="0.55"/>
      <path d="M120 5 L123.5 16.5 L135 20 L123.5 23.5 L120 35 L116.5 23.5 L105 20 L116.5 16.5 Z" fill="currentColor"/>
      <path d="M98 13 L99.8 18.2 L105 20 L99.8 21.8 L98 27 L96.2 21.8 L91 20 L96.2 18.2 Z" fill="currentColor" opacity="0.75"/>
      <path d="M142 13 L143.8 18.2 L149 20 L143.8 21.8 L142 27 L140.2 21.8 L135 20 L140.2 18.2 Z" fill="currentColor" opacity="0.75"/>
    `,
  },
  {
    id: 'diamond',
    label: 'Ромбовый вензель',
    category: 'ornament',
    unicode: '◆ ◇ ◆',
    viewBox: '0 0 240 40',
    aspect: 6,
    svgInner: `
      <line x1="20" y1="20" x2="86" y2="20" stroke="currentColor" stroke-width="1.4" opacity="0.6"/>
      <line x1="154" y1="20" x2="220" y2="20" stroke="currentColor" stroke-width="1.4" opacity="0.6"/>
      <polygon points="120,8 132,20 120,32 108,20" fill="none" stroke="currentColor" stroke-width="2"/>
      <polygon points="120,14 126,20 120,26 114,20" fill="currentColor"/>
      <polygon points="98,15 103,20 98,25 93,20" fill="currentColor" opacity="0.8"/>
      <polygon points="142,15 147,20 142,25 137,20" fill="currentColor" opacity="0.8"/>
    `,
  },
  {
    id: 'quill',
    label: 'Перо писателя',
    category: 'ornament',
    unicode: '— ✒ —',
    viewBox: '0 0 240 40',
    aspect: 6,
    svgInner: `
      <line x1="16" y1="21" x2="92" y2="21" stroke="currentColor" stroke-width="1.2" opacity="0.55"/>
      <line x1="148" y1="21" x2="224" y2="21" stroke="currentColor" stroke-width="1.2" opacity="0.55"/>
      <path d="M102 31 C107 19 119 10 137 8 C134 19 124 27 110 27 L102 31 Z" fill="currentColor"/>
      <path d="M104 29 C114 21 124 15 134 11" fill="none" stroke="#ffffff" stroke-width="1.2" opacity="0.45"/>
    `,
  },
  {
    id: 'botanical',
    label: 'Лавровая ветвь',
    category: 'ornament',
    unicode: '❧ ❦ ☙',
    viewBox: '0 0 240 40',
    aspect: 6,
    svgInner: `
      <path d="M26 20 Q72 20 120 20 Q168 20 214 20" fill="none" stroke="currentColor" stroke-width="1.3" opacity="0.7"/>
      <path d="M104 20 C98 11 88 10 82 14 C88 18 96 20 104 20 Z" fill="currentColor" opacity="0.85"/>
      <path d="M104 20 C98 29 88 30 82 26 C88 22 96 20 104 20 Z" fill="currentColor" opacity="0.85"/>
      <path d="M136 20 C142 11 152 10 158 14 C152 18 144 20 136 20 Z" fill="currentColor" opacity="0.85"/>
      <path d="M136 20 C142 29 152 30 158 26 C152 22 144 20 136 20 Z" fill="currentColor" opacity="0.85"/>
      <circle cx="120" cy="20" r="4.2" fill="currentColor"/>
      <circle cx="68" cy="20" r="2" fill="currentColor" opacity="0.6"/>
      <circle cx="172" cy="20" r="2" fill="currentColor" opacity="0.6"/>
    `,
  },
  {
    id: 'crescent',
    label: 'Полумесяц',
    category: 'ornament',
    unicode: '☽ ✦ ☾',
    viewBox: '0 0 240 40',
    aspect: 6,
    svgInner: `
      <line x1="20" y1="20" x2="88" y2="20" stroke="currentColor" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.65"/>
      <line x1="152" y1="20" x2="220" y2="20" stroke="currentColor" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.65"/>
      <path d="M123 9 A11 11 0 1 0 123 31 A8.5 8.5 0 1 1 123 9 Z" fill="currentColor"/>
      <circle cx="132" cy="20" r="2.2" fill="currentColor"/>
      <circle cx="102" cy="20" r="1.8" fill="currentColor" opacity="0.75"/>
      <circle cx="142" cy="20" r="1.8" fill="currentColor" opacity="0.75"/>
    `,
  },
  {
    id: 'crown',
    label: 'Королевский герб',
    category: 'ornament',
    unicode: '— ♛ —',
    viewBox: '0 0 240 40',
    aspect: 6,
    svgInner: `
      <line x1="18" y1="23" x2="90" y2="23" stroke="currentColor" stroke-width="1.3" opacity="0.6"/>
      <line x1="150" y1="23" x2="222" y2="23" stroke="currentColor" stroke-width="1.3" opacity="0.6"/>
      <path d="M104 28 L101 14 L111 20 L120 9 L129 20 L139 14 L136 28 Z" fill="currentColor"/>
      <rect x="104" y="30" width="32" height="2.4" rx="1.2" fill="currentColor" opacity="0.85"/>
    `,
  },
  {
    id: 'wave',
    label: 'Классическая волна',
    category: 'ornament',
    unicode: '∿ ∿ ∿',
    viewBox: '0 0 240 40',
    aspect: 6,
    svgInner: `
      <path d="M24 20 C42 8 60 32 78 20 C96 8 114 32 132 20 C150 8 168 32 186 20 C198 12 208 16 216 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <circle cx="120" cy="20" r="3" fill="currentColor"/>
    `,
  },
  {
    id: 'runic',
    label: 'Рунический узел',
    category: 'ornament',
    unicode: '❖ ◈ ❖',
    viewBox: '0 0 240 40',
    aspect: 6,
    svgInner: `
      <line x1="18" y1="20" x2="92" y2="20" stroke="currentColor" stroke-width="1.2" opacity="0.55"/>
      <line x1="148" y1="20" x2="222" y2="20" stroke="currentColor" stroke-width="1.2" opacity="0.55"/>
      <path d="M102 20 L114 9 L126 20 L114 31 Z" fill="none" stroke="currentColor" stroke-width="2"/>
      <path d="M114 20 L126 9 L138 20 L126 31 Z" fill="none" stroke="currentColor" stroke-width="2"/>
      <circle cx="120" cy="20" r="2.2" fill="currentColor"/>
    `,
  },
  {
    id: 'compass',
    label: 'Звезда компаса',
    category: 'ornament',
    unicode: '— ✧ —',
    viewBox: '0 0 240 40',
    aspect: 6,
    svgInner: `
      <line x1="18" y1="20" x2="94" y2="20" stroke="currentColor" stroke-width="1.2" opacity="0.55"/>
      <line x1="146" y1="20" x2="222" y2="20" stroke="currentColor" stroke-width="1.2" opacity="0.55"/>
      <circle cx="120" cy="20" r="10" fill="none" stroke="currentColor" stroke-width="1.4" opacity="0.7"/>
      <polygon points="120,5 123,17 135,20 123,23 120,35 117,23 105,20 117,17" fill="currentColor"/>
    `,
  },
  {
    id: 'classic',
    label: 'Типографская черта',
    category: 'ornament',
    unicode: '* * *',
    viewBox: '0 0 240 40',
    aspect: 6,
    svgInner: `
      <path d="M22 20 L112 18.4 L120 14 L128 18.4 L218 20 L128 21.6 L120 26 L112 21.6 Z" fill="currentColor" opacity="0.9"/>
    `,
  },
];

/**
 * 14 crisp cartography & worldbuilding vector stamps for Artboard Studio maps & covers.
 */
export const MAP_STAMPS: VectorAsset[] = [
  {
    id: 'map_castle',
    label: 'Замок',
    category: 'map',
    viewBox: '0 0 120 120',
    aspect: 1,
    svgInner: `
      <path d="M18 100 L18 46 L26 46 L26 54 L34 54 L34 46 L42 46 L42 62 L50 62 L50 32 L58 32 L58 40 L62 40 L62 32 L70 32 L70 62 L78 62 L78 46 L86 46 L86 54 L94 54 L94 46 L102 46 L102 100 Z" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
      <path d="M48 100 L48 80 A12 12 0 0 1 72 80 L72 100" fill="currentColor" opacity="0.22" stroke="currentColor" stroke-width="3.5"/>
      <path d="M60 32 L60 14 L76 20 L60 26" fill="currentColor"/>
      <line x1="12" y1="100" x2="108" y2="100" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
    `,
  },
  {
    id: 'map_mountains',
    label: 'Горы',
    category: 'map',
    viewBox: '0 0 120 120',
    aspect: 1,
    svgInner: `
      <path d="M12 96 L44 38 L70 96" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
      <path d="M52 96 L80 28 L108 96" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
      <path d="M44 38 L37 56 L45 52 L52 57" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
      <path d="M80 28 L72 48 L81 44 L89 50" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
      <line x1="44" y1="38" x2="54" y2="96" stroke="currentColor" stroke-width="2" opacity="0.45"/>
      <line x1="80" y1="28" x2="92" y2="96" stroke="currentColor" stroke-width="2" opacity="0.45"/>
      <line x1="8" y1="96" x2="112" y2="96" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>
    `,
  },
  {
    id: 'map_forest',
    label: 'Лес',
    category: 'map',
    viewBox: '0 0 120 120',
    aspect: 1,
    svgInner: `
      <path d="M36 96 L36 82 M20 82 L36 48 L52 82 Z M24 64 L36 36 L48 64 Z" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linejoin="round"/>
      <path d="M68 96 L68 78 M48 78 L68 34 L88 78 Z M54 56 L68 22 L82 56 Z" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="3.8" stroke-linejoin="round"/>
      <path d="M92 96 L92 84 M80 84 L92 56 L104 84 Z" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linejoin="round"/>
      <line x1="14" y1="96" x2="106" y2="96" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>
    `,
  },
  {
    id: 'map_compass',
    label: 'Роза ветров',
    category: 'map',
    viewBox: '0 0 120 120',
    aspect: 1,
    svgInner: `
      <circle cx="60" cy="60" r="36" fill="none" stroke="currentColor" stroke-width="2.5" opacity="0.7"/>
      <circle cx="60" cy="60" r="28" fill="none" stroke="currentColor" stroke-width="1.4" stroke-dasharray="4 4" opacity="0.5"/>
      <polygon points="60,12 68,52 108,60 68,68 60,108 52,68 12,60 52,52" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
      <polygon points="60,12 68,52 60,60" fill="currentColor"/>
      <polygon points="108,60 68,68 60,60" fill="currentColor"/>
      <polygon points="60,108 52,68 60,60" fill="currentColor"/>
      <polygon points="12,60 52,52 60,60" fill="currentColor"/>
      <circle cx="60" cy="60" r="5" fill="currentColor"/>
    `,
  },
  {
    id: 'map_lighthouse',
    label: 'Маяк',
    category: 'map',
    viewBox: '0 0 120 120',
    aspect: 1,
    svgInner: `
      <path d="M44 100 L50 42 L70 42 L76 100 Z" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
      <rect x="46" y="34" width="28" height="8" rx="2" fill="currentColor"/>
      <path d="M50 34 L50 22 L60 12 L70 22 L70 34" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round"/>
      <line x1="47" y1="60" x2="73" y2="60" stroke="currentColor" stroke-width="3"/>
      <line x1="45" y1="78" x2="75" y2="78" stroke="currentColor" stroke-width="3"/>
      <path d="M78 24 L106 14 M78 28 L108 28 M78 32 L106 42" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity="0.7"/>
      <path d="M42 24 L14 14 M42 28 L12 28 M42 32 L14 42" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity="0.7"/>
      <path d="M18 102 Q38 94 60 102 T102 102" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>
    `,
  },
  {
    id: 'map_ship',
    label: 'Корабль',
    category: 'map',
    viewBox: '0 0 120 120',
    aspect: 1,
    svgInner: `
      <path d="M20 78 L100 78 L88 96 L32 96 Z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
      <line x1="58" y1="78" x2="58" y2="20" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
      <path d="M58 26 C82 32 90 52 84 68 L58 68 Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M54 34 C38 40 32 54 34 68 L54 68 Z" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M14 102 Q30 96 46 102 T78 102 T106 102" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
    `,
  },
  {
    id: 'map_ruins',
    label: 'Руины',
    category: 'map',
    viewBox: '0 0 120 120',
    aspect: 1,
    svgInner: `
      <path d="M26 98 L26 36 L38 36 L38 98" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
      <path d="M54 98 L54 48 L66 42 L66 98" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
      <path d="M82 98 L82 64 L94 70 L94 98" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
      <path d="M18 36 L68 36 L62 24 L22 24 Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round"/>
      <line x1="14" y1="98" x2="106" y2="98" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
    `,
  },
  {
    id: 'map_tower',
    label: 'Башня',
    category: 'map',
    viewBox: '0 0 120 120',
    aspect: 1,
    svgInner: `
      <path d="M44 100 L48 42 L72 42 L76 100 Z" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
      <path d="M38 42 L60 14 L82 42 Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
      <rect x="56" y="54" width="8" height="14" rx="4" fill="currentColor"/>
      <path d="M52 100 L52 84 A8 8 0 0 1 68 84 L68 100" fill="none" stroke="currentColor" stroke-width="3.5"/>
      <line x1="26" y1="100" x2="94" y2="100" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
    `,
  },
  {
    id: 'map_village',
    label: 'Поселение',
    category: 'map',
    viewBox: '0 0 120 120',
    aspect: 1,
    svgInner: `
      <path d="M16 96 L16 66 L36 48 L56 66 L56 96 Z" fill="none" stroke="currentColor" stroke-width="3.8" stroke-linejoin="round"/>
      <path d="M52 96 L52 56 L78 34 L104 56 L104 96 Z" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="3.8" stroke-linejoin="round"/>
      <rect x="72" y="72" width="12" height="24" fill="none" stroke="currentColor" stroke-width="3.2"/>
      <rect x="28" y="74" width="12" height="12" fill="currentColor" opacity="0.55"/>
      <line x1="10" y1="96" x2="110" y2="96" stroke="currentColor" stroke-width="3.8" stroke-linecap="round"/>
    `,
  },
  {
    id: 'map_bridge',
    label: 'Мост',
    category: 'map',
    viewBox: '0 0 120 120',
    aspect: 1,
    svgInner: `
      <path d="M12 60 Q60 36 108 60" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M16 88 L16 60 M104 88 L104 60" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
      <path d="M16 88 A22 22 0 0 1 60 88 A22 22 0 0 1 104 88" fill="none" stroke="currentColor" stroke-width="4"/>
      <line x1="60" y1="50" x2="60" y2="88" stroke="currentColor" stroke-width="4"/>
      <path d="M12 96 Q36 90 60 96 T108 96" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity="0.7"/>
    `,
  },
  {
    id: 'map_volcano',
    label: 'Вулкан',
    category: 'map',
    viewBox: '0 0 120 120',
    aspect: 1,
    svgInner: `
      <path d="M16 98 L46 42 L74 42 L104 98 Z" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
      <path d="M46 42 L53 56 L60 48 L67 58 L74 42" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round"/>
      <path d="M52 34 C46 22 58 14 66 20 C74 12 88 20 82 32" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
      <line x1="10" y1="98" x2="110" y2="98" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
    `,
  },
  {
    id: 'map_shrine',
    label: 'Святилище',
    category: 'map',
    viewBox: '0 0 120 120',
    aspect: 1,
    svgInner: `
      <path d="M18 38 Q60 16 102 38" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="26" y1="50" x2="94" y2="50" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
      <line x1="38" y1="36" x2="34" y2="98" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="82" y1="36" x2="86" y2="98" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>
      <circle cx="60" cy="43" r="4" fill="currentColor"/>
      <line x1="20" y1="98" x2="100" y2="98" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
    `,
  },
  {
    id: 'map_oasis',
    label: 'Оазис',
    category: 'map',
    viewBox: '0 0 120 120',
    aspect: 1,
    svgInner: `
      <ellipse cx="62" cy="92" rx="38" ry="11" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="3.5"/>
      <path d="M44 86 Q40 58 56 34" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
      <path d="M56 34 C40 24 26 30 22 40 M56 34 C48 16 64 14 74 22 M56 34 C72 28 84 36 86 48 M56 34 C40 36 32 46 32 54" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/>
    `,
  },
  {
    id: 'map_banner',
    label: 'Знамя',
    category: 'map',
    viewBox: '0 0 120 120',
    aspect: 1,
    svgInner: `
      <line x1="32" y1="18" x2="32" y2="102" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M32 24 L94 24 L80 46 L94 68 L32 68 Z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="3.8" stroke-linejoin="round"/>
      <polygon points="56,36 60,44 68,46 60,48 56,56 52,48 44,46 52,44" fill="currentColor"/>
      <line x1="22" y1="102" x2="42" y2="102" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
    `,
  },
];

export const ALL_VECTOR_ASSETS: VectorAsset[] = [...BOOK_ORNAMENTS, ...MAP_STAMPS];

export function findVectorAsset(id: string): VectorAsset | undefined {
  return ALL_VECTOR_ASSETS.find((a) => a.id === id);
}

export function buildVectorSvgString(
  asset: VectorAsset,
  color = '#1c1917',
  width = 360,
  height = Math.round(360 / asset.aspect),
): string {
  const safeColor = /^#[0-9a-fA-F]{3,8}$|^rgb|^hsl|^currentColor$/.test(color.trim())
    ? color.trim()
    : '#1c1917';
  const body = asset.svgInner.replace(/currentColor/g, safeColor);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${asset.viewBox}" width="${width}" height="${height}">${body}</svg>`;
}

export function buildVectorDataUrl(
  asset: VectorAsset,
  color = '#1c1917',
  width = 360,
  height = Math.round(360 / asset.aspect),
): string {
  const svg = buildVectorSvgString(asset, color, width, height);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
