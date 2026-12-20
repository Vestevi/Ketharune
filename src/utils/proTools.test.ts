import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeWordDiff } from './wordDiff.ts';
import { formatCitation, formatBibliography } from './citations.ts';
import {
  exportBinderToCsv,
  exportBinderToMarkdown,
  exportBinderToOpml,
  exportMindMapToOpml,
  exportMindMapToSvg,
} from './exportOutline.ts';
import type { MindNode, Node, Source } from '../types/index.ts';

describe('Writer Utilities (WordDiff, Citations, Exporters)', () => {
  it('computeWordDiff highlights additions, deletions, and unchanged words accurately', () => {
    const res = computeWordDiff('Герой медленно вошёл в тёмную комнату.', 'Герой быстро вошёл в светлую просторную комнату.');
    assert.ok(res.addedWords >= 2);
    assert.ok(res.removedWords >= 2);
    assert.ok(res.unchangedWords >= 3);
    assert.equal(
      res.segments.filter((s) => s.type !== 'del').map((s) => s.text).join(''),
      'Герой быстро вошёл в светлую просторную комнату.',
    );
    assert.equal(
      res.segments.filter((s) => s.type !== 'add').map((s) => s.text).join(''),
      'Герой медленно вошёл в тёмную комнату.',
    );
  });

  it('formatCitation formats GOST, APA, MLA, Chicago, and BibTeX cleanly', () => {
    const src: Source = {
      id: 's1',
      citekey: 'eco2020',
      kind: 'book',
      authors: 'Эко У.',
      year: '2020',
      title: 'Как написать дипломную работу',
      container: '',
      publisher: 'Альпина',
      place: 'Москва',
      url: 'https://example.com',
      accessed: '2026-12-16',
      abstractText: '',
      excerpt: '',
      tags: ['методика'],
    };

    assert.match(formatCitation(src, 'gost'), /Эко У\..*Москва: Альпина, 2020/);
    assert.match(formatCitation(src, 'apa'), /Эко У\. \(2020\)\. Как написать/);
    assert.match(formatCitation(src, 'mla'), /"Как написать дипломную работу\."/);
    assert.match(formatCitation(src, 'chicago'), /Москва: Альпина/);
    assert.match(formatCitation(src, 'bibtex'), /@book\{eco2020,/);

    const bib = formatBibliography([src], 'gost');
    assert.match(bib, /^1\. Эко У\./);
  });

  it('exports Binder and MindMap to Markdown, CSV, OPML 2.0, and valid SVG', () => {
    const doc: Node = {
      id: 'd1',
      title: 'Глава 1',
      kind: 'document',
      docType: 'prose',
      status: 'draft',
      label: 'blue',
      synopsis: 'Завязка & встреча',
      notes: '',
      content: 'Раз два три четыре',
      tags: ['акт1'],
      comments: [],
      snapshots: [],
      children: [],
      wordTarget: 1000,
      include: true,
      origin: '',
    };

    const md = exportBinderToMarkdown([doc], 'Книга');
    assert.match(md, /# Книга/);
    assert.match(md, /\*\*Глава 1\*\* \(draft · 4 слов\)/);

    const csv = exportBinderToCsv([doc]);
    assert.match(csv, /Глава 1,document,prose,draft,blue,4,1000,true/);

    const opml = exportBinderToOpml([doc], 'Книга');
    assert.match(opml, /<opml version="2\.0">/);
    assert.match(opml, /Завязка &amp; встреча/);

    const mind: MindNode[] = [
      { id: 'm1', parentId: '', text: 'Корень', x: 100, y: 100, color: '#8b7355' },
      { id: 'm2', parentId: 'm1', text: 'Ветка', x: 300, y: 140, color: '#2b6cb0' },
    ];
    assert.match(exportMindMapToOpml(mind), /<outline text="Корень">/);
    const svg = exportMindMapToSvg(mind);
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.match(svg, /<path d="M /);
  });
});
