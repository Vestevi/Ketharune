import type { Source } from '../types/index.ts';

export type CitationFormat = 'gost' | 'apa' | 'mla' | 'chicago' | 'bibtex';

function clean(s?: string): string {
  return (s ?? '').trim();
}

export function formatCitation(source: Source, format: CitationFormat): string {
  const authors = clean(source.authors) || 'Автор не указан';
  const year = clean(source.year) || 'б. г.';
  const title = clean(source.title) || 'Без названия';
  const container = clean(source.container);
  const publisher = clean(source.publisher);
  const place = clean(source.place);
  const url = clean(source.url);
  const accessed = clean(source.accessed);
  const key = clean(source.citekey) || `src_${source.id.slice(-6)}`;

  if (format === 'gost') {
    const parts: string[] = [`${authors} ${title}`];
    if (container) parts.push(`// ${container}.`);
    else parts[0] += '.';
    const pubPart = [place, publisher].filter(Boolean).join(': ');
    if (pubPart) parts.push(`— ${pubPart}, ${year}.`);
    else parts.push(`— ${year}.`);
    if (url) {
      parts.push(`URL: ${url}${accessed ? ` (дата обращения: ${accessed})` : ''}.`);
    }
    return parts.join(' ');
  }

  if (format === 'apa') {
    const parts: string[] = [`${authors} (${year}). ${title}.`];
    if (container) parts.push(`${container}.`);
    if (publisher) parts.push(`${publisher}.`);
    if (url) parts.push(url);
    return parts.join(' ');
  }

  if (format === 'mla') {
    const parts: string[] = [`${authors}. "${title}."`];
    if (container) parts.push(`${container},`);
    if (publisher) parts.push(`${publisher},`);
    parts.push(`${year}.`);
    if (url) parts.push(`${url}.`);
    if (accessed) parts.push(`Accessed ${accessed}.`);
    return parts.join(' ');
  }

  if (format === 'chicago') {
    const parts: string[] = [`${authors}. ${year}. "${title}."`];
    if (container) parts.push(`${container}.`);
    const pubPart = [place, publisher].filter(Boolean).join(': ');
    if (pubPart) parts.push(`${pubPart}.`);
    if (url) parts.push(`${url}.`);
    return parts.join(' ');
  }

  // bibtex
  const bibType =
    source.kind === 'article' || container
      ? 'article'
      : source.kind === 'web' || (!publisher && url)
        ? 'misc'
        : 'book';
  const fields: Array<[string, string]> = [
    ['author', clean(source.authors)],
    ['title', title],
    ['year', clean(source.year)],
    ['journal', container],
    ['publisher', publisher],
    ['address', place],
    ['url', url],
    ['urldate', accessed],
  ].filter(([, v]) => Boolean(v)) as Array<[string, string]>;

  return `@${bibType}{${key},\n${fields.map(([k, v]) => `  ${k} = {${v}}`).join(',\n')}\n}`;
}

export function formatBibliography(sources: Source[], format: CitationFormat): string {
  const sorted = [...sources].sort((a, b) =>
    (a.authors || a.title).localeCompare(b.authors || b.title, 'ru'),
  );
  if (format === 'bibtex') {
    return sorted.map((s) => formatCitation(s, 'bibtex')).join('\n\n');
  }
  return sorted.map((s, idx) => `${idx + 1}. ${formatCitation(s, format)}`).join('\n');
}
