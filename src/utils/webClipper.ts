/**
 * Converts pasted HTML or plain web article text into clean, portable Markdown
 * with YAML frontmatter (source URL, clipped date, tags).
 */
export function clipHtmlToMarkdown(input: string, options: { title?: string; sourceUrl?: string; tags?: string[] } = {}): string {
  const raw = (input || '').trim();
  let body = raw;

  if (/<[a-z][\s\S]*>/i.test(raw)) {
    body = raw
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '\n# $1\n\n')
      .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n## $1\n\n')
      .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n### $1\n\n')
      .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
      .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
      .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
      .replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
      .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
      .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, '\n> $1\n\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'");
  }

  body = body.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

  const fmLines: string[] = ['---'];
  if (options.title?.trim()) fmLines.push(`title: "${options.title.trim().replace(/"/g, '\\"')}"`);
  if (options.sourceUrl?.trim()) fmLines.push(`source: "${options.sourceUrl.trim()}"`);
  fmLines.push(`clipped: ${new Date().toISOString().slice(0, 10)}`);
  if (options.tags && options.tags.length > 0) {
    fmLines.push(`tags: [${options.tags.map((t) => t.trim()).filter(Boolean).join(', ')}]`);
  }
  fmLines.push('---', '');

  return `${fmLines.join('\n')}\n${body}\n`;
}
