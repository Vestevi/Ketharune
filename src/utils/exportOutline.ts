import type { MindNode, Node, Project } from '../types/index.ts';

function wordCount(text: string): number {
  const trimmed = (text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function xmlEscape(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function csvCell(v: string | number | boolean): string {
  const s = String(v ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function exportBinderToMarkdown(nodes: Node[], title = 'Структура проекта'): string {
  const lines: string[] = [`# ${title}`, ''];
  const walk = (list: Node[], depth: number) => {
    for (const n of list) {
      const indent = '  '.repeat(depth);
      const wc = n.kind === 'document' ? wordCount(n.content) : 0;
      const meta: string[] = [];
      if (n.kind === 'folder') meta.push('папка');
      else {
        meta.push(n.status);
        if (wc > 0) meta.push(`${wc} слов`);
      }
      lines.push(`${indent}- **${n.title.replace(/^\u200B/, '')}** (${meta.join(' · ')})`);
      if (n.synopsis?.trim()) {
        lines.push(`${indent}  > ${n.synopsis.trim().replace(/\n+/g, ' ')}`);
      }
      if (n.children.length) walk(n.children, depth + 1);
    }
  };
  walk(nodes, 0);
  return lines.join('\n');
}

export function exportBinderToCsv(nodes: Node[]): string {
  const rows: string[] = ['ID,Title,Kind,DocType,Status,Label,Words,WordTarget,Include,Tags,Synopsis'];
  const walk = (list: Node[], path: string) => {
    for (const n of list) {
      const cleanTitle = n.title.replace(/^\u200B/, '');
      const fullTitle = path ? `${path} / ${cleanTitle}` : cleanTitle;
      rows.push(
        [
          n.id,
          fullTitle,
          n.kind,
          n.docType,
          n.status,
          n.label,
          n.kind === 'document' ? wordCount(n.content) : 0,
          n.wordTarget,
          n.include,
          n.tags.join('; '),
          n.synopsis,
        ]
          .map(csvCell)
          .join(','),
      );
      if (n.children.length) walk(n.children, fullTitle);
    }
  };
  walk(nodes, '');
  return rows.join('\n');
}

export function exportBinderToOpml(nodes: Node[], title = 'Ketharune Outline'): string {
  const renderNodes = (list: Node[], indent: string): string =>
    list
      .map((n) => {
        const text = xmlEscape(n.title.replace(/^\u200B/, ''));
        const note = n.synopsis ? ` _note="${xmlEscape(n.synopsis)}"` : '';
        if (n.children.length) {
          return `${indent}<outline text="${text}"${note}>\n${renderNodes(n.children, indent + '  ')}\n${indent}</outline>`;
        }
        return `${indent}<outline text="${text}"${note} />`;
      })
      .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head>\n    <title>${xmlEscape(title)}</title>\n  </head>\n  <body>\n${renderNodes(nodes, '    ')}\n  </body>\n</opml>`;
}

export function exportMindMapToOpml(nodes: MindNode[], title = 'Ketharune MindMap'): string {
  const byParent = new Map<string, MindNode[]>();
  for (const n of nodes) {
    const p = n.parentId || '';
    const arr = byParent.get(p) ?? [];
    arr.push(n);
    byParent.set(p, arr);
  }
  const render = (parentId: string, indent: string, visited = new Set<string>()): string => {
    const children = byParent.get(parentId) ?? [];
    return children
      .map((n) => {
        if (visited.has(n.id)) return '';
        visited.add(n.id);
        const kids = byParent.get(n.id) ?? [];
        const text = xmlEscape(n.text || 'Узел');
        if (kids.length) {
          return `${indent}<outline text="${text}">\n${render(n.id, indent + '  ', visited)}\n${indent}</outline>`;
        }
        return `${indent}<outline text="${text}" />`;
      })
      .filter(Boolean)
      .join('\n');
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head>\n    <title>${xmlEscape(title)}</title>\n  </head>\n  <body>\n${render('', '    ')}\n  </body>\n</opml>`;
}

export function exportMindMapToSvg(nodes: MindNode[]): string {
  if (nodes.length === 0) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"></svg>';
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x - 40);
    minY = Math.min(minY, n.y - 30);
    maxX = Math.max(maxX, n.x + 220);
    maxY = Math.max(maxY, n.y + 80);
  }
  const w = Math.max(400, Math.round(maxX - minX));
  const h = Math.max(240, Math.round(maxY - minY));
  const byId = new Map(nodes.map((n) => [n.id, n]));

  const edges = nodes
    .filter((n) => n.parentId && byId.has(n.parentId))
    .map((n) => {
      const p = byId.get(n.parentId)!;
      const x1 = p.x + 70 - minX;
      const y1 = p.y + 20 - minY;
      const x2 = n.x + 70 - minX;
      const y2 = n.y + 20 - minY;
      const mx = (x1 + x2) / 2;
      return `<path d="M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}" fill="none" stroke="${xmlEscape(n.color || '#8b7355')}" stroke-width="2" stroke-opacity="0.7" />`;
    })
    .join('\n  ');

  const boxes = nodes
    .map((n) => {
      const x = n.x - minX;
      const y = n.y - minY;
      const color = xmlEscape(n.color || '#8b7355');
      const label = xmlEscape((n.text || 'Узел').slice(0, 32));
      return `<g transform="translate(${x}, ${y})"><rect width="150" height="40" rx="10" fill="#ffffff" stroke="${color}" stroke-width="2"/><text x="75" y="25" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#222222">${label}</text></g>`;
    })
    .join('\n  ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n  <rect width="100%" height="100%" fill="#faf8f5" />\n  ${edges}\n  ${boxes}\n</svg>`;
}

export function exportStoryBibleToMarkdown(project: Project): string {
  const lines: string[] = [`# Библия мира: ${project.title}`, ''];
  if (project.premise) lines.push(`**Замысел:** ${project.premise}`, '');
  if (project.theme) lines.push(`**Тема:** ${project.theme}`, '');
  if (project.conflict) lines.push(`**Конфликт:** ${project.conflict}`, '');

  if (project.characters.length) {
    lines.push('## Персонажи', '');
    for (const c of project.characters) {
      lines.push(`### ${c.name || 'Безымянный'}${c.role ? ` — ${c.role}` : ''}`);
      if (c.goal) lines.push(`- **Цель:** ${c.goal}`);
      if (c.need) lines.push(`- **Потребность:** ${c.need}`);
      if (c.flaw) lines.push(`- **Изъян:** ${c.flaw}`);
      if (c.fear) lines.push(`- **Страх:** ${c.fear}`);
      if (c.arc) lines.push(`- **Арка:** ${c.arc}`);
      if (c.appearance) lines.push(`- **Внешность:** ${c.appearance}`);
      if (c.voice) lines.push(`- **Голос:** ${c.voice}`);
      if (c.relations) lines.push(`- **Отношения:** ${c.relations}`);
      if (c.backstory) lines.push(`- **Предыстория:** ${c.backstory}`);
      if (c.notes) lines.push(`- **Заметки:** ${c.notes}`);
      lines.push('');
    }
  }

  if (project.places.length) {
    lines.push('## Локации', '');
    for (const p of project.places) {
      lines.push(`### ${p.name || 'Без названия'}`);
      if (p.atmosphere) lines.push(`- **Атмосфера:** ${p.atmosphere}`);
      if (p.purpose) lines.push(`- **Назначение:** ${p.purpose}`);
      if (p.description) lines.push(`- **Описание:** ${p.description}`);
      if (p.notes) lines.push(`- **Заметки:** ${p.notes}`);
      lines.push('');
    }
  }

  if (project.artifacts.length) {
    lines.push('## Артефакты и предметы', '');
    for (const a of project.artifacts) {
      lines.push(`### ${a.name || 'Без названия'}${a.kind ? ` (${a.kind})` : ''}`);
      if (a.significance) lines.push(`- **Значимость:** ${a.significance}`);
      if (a.description) lines.push(`- **Описание:** ${a.description}`);
      lines.push('');
    }
  }

  return lines.join('\n');
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
