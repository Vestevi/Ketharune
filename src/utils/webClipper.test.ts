import assert from 'node:assert/strict';
import test from 'node:test';
import { clipHtmlToMarkdown } from './webClipper.ts';

test('clipHtmlToMarkdown converts HTML markup to clean Markdown with YAML frontmatter', () => {
  const html = `
    <article>
      <script>alert("x")</script>
      <style>body{color:red}</style>
      <h1>Orbital Mechanics</h1>
      <p>Use <strong>delta-v</strong> and <em>transfer</em> orbits with <code>Hohmann</code>.</p>
      <ul><li>Periapsis</li><li>Apoapsis</li></ul>
      <blockquote>Velocity matters &amp; fuel is finite.</blockquote>
      <p>Read <a href="https://example.org/orbits">full paper</a>.</p>
    </article>
  `;
  const md = clipHtmlToMarkdown(html, {
    title: 'Orbital Mechanics',
    sourceUrl: 'https://example.org/orbits',
    tags: ['space', 'physics'],
  });
  assert.ok(md.startsWith('---\n'));
  assert.ok(md.includes('title: "Orbital Mechanics"'));
  assert.ok(md.includes('source: "https://example.org/orbits"'));
  assert.ok(md.includes('tags: [space, physics]'));
  assert.ok(!md.includes('alert("x")'));
  assert.ok(!md.includes('color:red'));
  assert.ok(md.includes('# Orbital Mechanics'));
  assert.ok(md.includes('**delta-v**'));
  assert.ok(md.includes('*transfer*'));
  assert.ok(md.includes('`Hohmann`'));
  assert.ok(md.includes('- Periapsis'));
  assert.ok(md.includes('> Velocity matters & fuel is finite.'));
  assert.ok(md.includes('[full paper](https://example.org/orbits)'));
});

test('clipHtmlToMarkdown preserves plain text cleanly', () => {
  const md = clipHtmlToMarkdown('First paragraph.\n\n\n\nSecond paragraph.', { title: 'Note' });
  assert.ok(md.includes('First paragraph.\n\nSecond paragraph.'));
});
