import type { Node } from '../types/index.ts';

// Object Types & Typed Custom Properties
export type ObjectTypeId =
  | 'scene'
  | 'chapter'
  | 'character_sheet'
  | 'location'
  | 'research'
  | 'article'
  | 'idea'
  | 'note'
  | 'daily';

export interface ObjectTypeMeta {
  id: ObjectTypeId;
  label: string;
  color: string;
}

export const OBJECT_TYPES: ObjectTypeMeta[] = [
  { id: 'scene', label: 'Сцена', color: '#f59e0b' },
  { id: 'chapter', label: 'Глава', color: '#3b82f6' },
  { id: 'character_sheet', label: 'Персонаж', color: '#ec4899' },
  { id: 'location', label: 'Локация', color: '#10b981' },
  { id: 'research', label: 'Исследование', color: '#8b5cf6' },
  { id: 'article', label: 'Статья', color: '#06b6d4' },
  { id: 'idea', label: 'Идея', color: '#eab308' },
  { id: 'note', label: 'Заметка', color: '#64748b' },
  { id: 'daily', label: 'Дневник', color: '#14b8a6' },
];

export type PropertyKind =
  | 'text'
  | 'number'
  | 'select'
  | 'checkbox'
  | 'date'
  | 'rating'
  | 'relation';

export interface PropertyDef {
  id: string;
  name: string;
  kind: PropertyKind;
  options?: string[];
}

export type PropertyValue = string | number | boolean | null;

export interface DocumentMetaRecord {
  objectType?: ObjectTypeId;
  values: Record<string, PropertyValue>;
}

export interface ProjectPropertiesStore {
  schema: PropertyDef[];
  docs: Record<string, DocumentMetaRecord>;
}

export interface PropertyPresetPack {
  id: 'scene_pack' | 'article_pack' | 'research_pack';
  label: string;
  description: string;
  defs: PropertyDef[];
}

export const PROPERTY_PRESET_PACKS: PropertyPresetPack[] = [
  {
    id: 'scene_pack',
    label: 'Сцена и сюжет',
    description: 'POV, локация, напряжение (1–5), время, черновик готов',
    defs: [
      { id: 'prop-pov', name: 'POV', kind: 'text' },
      { id: 'prop-loc', name: 'Место действия', kind: 'text' },
      { id: 'prop-tension', name: 'Напряжение', kind: 'rating' },
      { id: 'prop-time', name: 'Время', kind: 'date' },
      { id: 'prop-done', name: 'Готово к вычитке', kind: 'checkbox' },
    ],
  },
  {
    id: 'article_pack',
    label: 'Статья и медиа',
    description: 'Канал, дедлайн, фактчекинг, приоритет, объём',
    defs: [
      { id: 'prop-channel', name: 'Публикация', kind: 'select', options: ['Журнал', 'Блог', 'Рассылка', 'Подкаст', 'Книга'] },
      { id: 'prop-deadline', name: 'Дедлайн', kind: 'date' },
      { id: 'prop-factcheck', name: 'Фактчек пройден', kind: 'checkbox' },
      { id: 'prop-priority', name: 'Приоритет', kind: 'rating' },
    ],
  },
  {
    id: 'research_pack',
    label: 'Исследование и база',
    description: 'Надёжность, источник, связь, дата проверки',
    defs: [
      { id: 'prop-reliability', name: 'Надёжность', kind: 'select', options: ['Первичный', 'Вторичный', 'Гипотеза'] },
      { id: 'prop-source-url', name: 'Источник', kind: 'text' },
      { id: 'prop-verified', name: 'Проверено', kind: 'checkbox' },
      { id: 'prop-rel', name: 'Связь', kind: 'relation' },
    ],
  },
];

const PROPS_KEY_PREFIX = 'ketharune.props.v1.';

export function emptyPropertiesStore(): ProjectPropertiesStore {
  return { schema: [], docs: {} };
}

export function loadProjectProperties(projectId: string | null | undefined): ProjectPropertiesStore {
  if (!projectId) return emptyPropertiesStore();
  try {
    if (typeof window === 'undefined' || !window.localStorage) return emptyPropertiesStore();
    const raw = window.localStorage.getItem(PROPS_KEY_PREFIX + projectId);
    if (!raw) return emptyPropertiesStore();
    const parsed = JSON.parse(raw) as Partial<ProjectPropertiesStore>;
    return {
      schema: Array.isArray(parsed.schema) ? parsed.schema : [],
      docs: parsed.docs && typeof parsed.docs === 'object' ? parsed.docs : {},
    };
  } catch {
    return emptyPropertiesStore();
  }
}

export function saveProjectProperties(projectId: string | null | undefined, store: ProjectPropertiesStore): void {
  if (!projectId) return;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(PROPS_KEY_PREFIX + projectId, JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

export function applyPresetPack(
  store: ProjectPropertiesStore,
  packId: PropertyPresetPack['id'],
): ProjectPropertiesStore {
  const pack = PROPERTY_PRESET_PACKS.find((p) => p.id === packId);
  if (!pack) return store;
  const existingIds = new Set(store.schema.map((d) => d.id));
  const added = pack.defs.filter((d) => !existingIds.has(d.id));
  if (added.length === 0) return store;
  return { ...store, schema: [...store.schema, ...added] };
}

export function setDocObjectType(
  store: ProjectPropertiesStore,
  docId: string,
  objectType: ObjectTypeId | undefined,
): ProjectPropertiesStore {
  const prev = store.docs[docId] ?? { values: {} };
  return {
    ...store,
    docs: {
      ...store.docs,
      [docId]: { ...prev, objectType },
    },
  };
}

export function setDocPropertyValue(
  store: ProjectPropertiesStore,
  docId: string,
  propId: string,
  value: PropertyValue,
): ProjectPropertiesStore {
  const prev = store.docs[docId] ?? { values: {} };
  return {
    ...store,
    docs: {
      ...store.docs,
      [docId]: {
        ...prev,
        values: { ...prev.values, [propId]: value },
      },
    },
  };
}

export function addPropertyDef(
  store: ProjectPropertiesStore,
  def: PropertyDef,
): ProjectPropertiesStore {
  if (store.schema.some((d) => d.id === def.id || d.name.toLowerCase() === def.name.trim().toLowerCase())) {
    return store;
  }
  return { ...store, schema: [...store.schema, def] };
}

export function removePropertyDef(
  store: ProjectPropertiesStore,
  propId: string,
): ProjectPropertiesStore {
  const nextDocs: Record<string, DocumentMetaRecord> = {};
  for (const [docId, rec] of Object.entries(store.docs)) {
    const nextVals = { ...rec.values };
    delete nextVals[propId];
    nextDocs[docId] = { ...rec, values: nextVals };
  }
  return {
    schema: store.schema.filter((d) => d.id !== propId),
    docs: nextDocs,
  };
}

export function inferDefaultObjectType(node: Node): ObjectTypeId {
  if (node.tags.some((tg) => tg === 'дневник' || tg === 'daily')) return 'daily';
  if (node.docType === 'essay' || node.docType === 'podcast') return 'article';
  if (node.docType === 'markdown') return 'note';
  return 'scene';
}

// Smart Collections
export interface SmartCollection {
  id: string;
  name: string;
  builtin?: boolean;
  statuses?: string[];
  query?: string;
  hasComments?: boolean;
  untaggedOnly?: boolean;
  minWords?: number;
}

export const BUILTIN_COLLECTIONS: SmartCollection[] = [
  { id: 'all', name: 'Все', builtin: true },
  { id: 'in_progress', name: 'В работе', builtin: true, statuses: ['draft', 'revision'] },
  { id: 'comments', name: 'Комментарии', builtin: true, hasComments: true },
  { id: 'untagged', name: 'Без тегов', builtin: true, untaggedOnly: true },
];

const COLL_KEY_PREFIX = 'ketharune.collections.v1.';

export function loadSmartCollections(projectId: string | null | undefined): SmartCollection[] {
  if (!projectId) return [];
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(COLL_KEY_PREFIX + projectId);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveSmartCollections(projectId: string | null | undefined, items: SmartCollection[]): void {
  if (!projectId) return;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(COLL_KEY_PREFIX + projectId, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function matchesCollection(node: Node, col: SmartCollection, titleText = node.title): boolean {
  if (col.id === 'all') return true;
  if (node.kind !== 'document') return false;
  if (col.statuses && col.statuses.length > 0 && !col.statuses.includes(node.status)) return false;
  if (col.hasComments && !(node.comments || []).some((c) => !c.resolved)) return false;
  if (col.untaggedOnly && (node.tags || []).length > 0) return false;
  if (col.minWords && col.minWords > 0) {
    const words = node.mediaKind !== 'artboard' && node.content.trim() ? node.content.trim().split(/\s+/).length : 0;
    if (words < col.minWords) return false;
  }
  if (col.query && col.query.trim()) {
    const q = col.query.trim().toLowerCase();
    const contentHit = node.mediaKind !== 'artboard' && node.content.toLowerCase().includes(q);
    if (!titleText.toLowerCase().includes(q) && !contentHit) return false;
  }
  return true;
}

// Creative Character & Place Name Generator
export type NameStyle = 'slavic' | 'european' | 'fantasy' | 'scifi' | 'places';

const NAME_POOLS: Record<NameStyle, { first: string[]; last: string[] }> = {
  slavic: {
    first: ['Алексей', 'Дарья', 'Игорь', 'Кира', 'Мирон', 'Полина', 'Ярослав', 'София', 'Глеб', 'Вера', 'Артемий', 'Нина'],
    last: ['Морозов', 'Соколова', 'Волков', 'Орлова', 'Крылов', 'Северский', 'Белова', 'Громов', 'Сорина', 'Ветров'],
  },
  european: {
    first: ['Clara', 'Julian', 'Elena', 'Marcus', 'Nora', 'Henrik', 'Camille', 'Tomas', 'Freya', 'Lukas', 'Iris', 'Matteo'],
    last: ['Vance', 'Lindqvist', 'Moreau', 'Keller', 'Rossi', 'Ashford', 'Mercer', 'Novak', 'Sinclair', 'Halvorsen'],
  },
  fantasy: {
    first: ['Аэл', 'Тарин', 'Лиара', 'Кэйд', 'Серин', 'Ваэл', 'Орион', 'Мирэя', 'Доран', 'Элис', 'Каэл', 'Нира'],
    last: ['из Серого Брода', 'Светлокрыл', 'Каменный Щит', 'Пепельный', 'Ветролом', 'Хранитель Золы', 'Черновод', 'Рассвет'],
  },
  scifi: {
    first: ['Касси', 'Зоран', 'Рен', 'Тайя', 'Векс', 'Лейла', 'Декс', 'Айра', 'Нова', 'Корвин', 'Эва', 'Саймон'],
    last: ['К-14', 'Орбита', 'Варн', 'Кросс', 'Соларис', 'Кейн', 'Дельта', 'Норд', 'Келлер', 'Зет'],
  },
  places: {
    first: ['Северный', 'Тихий', 'Медный', 'Туманный', 'Серый', 'Солёный', 'Дальний', 'Янтарный', 'Хрустальный', 'Ветреный'],
    last: ['Мост', 'Маяк', 'Перевал', 'Порт', 'Причал', 'Двор', 'Каньон', 'Округ', 'Рынок', 'Ключ'],
  },
};

export function generateCreativeNames(style: NameStyle, count = 6): string[] {
  const pool = NAME_POOLS[style] ?? NAME_POOLS.slavic;
  const out = new Set<string>();
  let guard = 0;
  while (out.size < count && guard < count * 10) {
    guard += 1;
    const f = pool.first[Math.floor(Math.random() * pool.first.length)];
    const l = pool.last[Math.floor(Math.random() * pool.last.length)];
    out.add(`${f} ${l}`);
  }
  return Array.from(out);
}
