export interface NoteTemplate {
  id: string;
  name: string;
  description: string;
  body: string;
  builtin?: boolean;
}

export const BUILTIN_NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: 'tpl-scene',
    name: 'Сцена / Глава',
    description: 'Цель героя, конфликт, исход и заметки сцены',
    builtin: true,
    body: `# {{title}}

> Дата: {{date}} · Проект: {{project}}

## Цель сцены
- **Кто ведёт сцену (POV):** 
- **Чего хочет герой:** 
- **Препятствие / конфликт:** 
- **Исход («Да, но…» / «Нет, и хуже…»):** 

---

`,
  },
  {
    id: 'tpl-character',
    name: 'Карточка персонажа',
    description: 'Внешняя цель, внутренний конфликт, голос и связи',
    builtin: true,
    body: `---
type: character
created: {{date}}
tags: [персонаж]
---

# {{title}}

- **Роль в истории:** 
- **Внешняя цель (Want):** 
- **Внутренняя потребность (Need):** 
- **Ложное убеждение / изъян:** 
- **Речевые привычки и жесты:** 
- **Связи:** [[]]

## Биография и ключевые повороты
`,
  },
  {
    id: 'tpl-research',
    name: 'Заметка-исследование',
    description: 'Тезис, первоисточники, цитаты и выводы',
    builtin: true,
    body: `---
type: research
created: {{date}}
tags: [исследование]
---

# {{title}}

## Главный тезис


## Факты и первоисточники
- 

## Полезные детали для текста
- 
`,
  },
  {
    id: 'tpl-daily',
    name: 'Дневник писателя',
    description: 'План на день, объём слов и идеи',
    builtin: true,
    body: `# {{date}} ({{weekday}})

## Главная цель сессии
- [ ] Написать сцену: 
- [ ] Проверить правки: 

## Идеи и наблюдения
- 

## Итоги дня
`,
  },
];

export function renderTemplateVariables(
  templateBody: string,
  vars: { title?: string; project?: string; now?: Date; locale?: string } = {},
): string {
  const now = vars.now ?? new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const weekday = now.toLocaleDateString(vars.locale || 'ru-RU', { weekday: 'long' });

  const map: Record<string, string> = {
    date: dateStr,
    time: timeStr,
    datetime: `${dateStr} ${timeStr}`,
    weekday,
    title: vars.title?.trim() || 'Новый документ',
    project: vars.project?.trim() || 'Ketharune',
  };

  return templateBody.replace(/\{\{\s*(date|time|datetime|weekday|title|project)\s*\}\}/gi, (_, key: string) => {
    return map[key.toLowerCase()] ?? '';
  });
}

const TPL_KEY = 'ketharune.noteTemplates.v1';

export function loadCustomNoteTemplates(): NoteTemplate[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(TPL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (t): t is NoteTemplate =>
        Boolean(t && typeof t.id === 'string' && typeof t.name === 'string' && typeof t.body === 'string'),
    );
  } catch {
    return [];
  }
}

export function saveCustomNoteTemplates(list: NoteTemplate[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(TPL_KEY, JSON.stringify(list.filter((t) => !t.builtin).slice(0, 40)));
  } catch {
    // ignore storage quota
  }
}
