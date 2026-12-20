import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8');

test('sepia theme is applied to the documentElement, not the body', () => {
  assert.match(css, /html\.sepia\s+body\s*\{/);
  assert.doesNotMatch(css, /body\.sepia\s*\{/);
});

test('theme color-scheme is declared for light and dark', () => {
  assert.match(css, /:root\s*\{[^}]*color-scheme:\s*light/);
  assert.match(css, /html\.dark\s*\{[^}]*color-scheme:\s*dark/);
});

test('scrollbar track is opaque so the page background cannot leak as a bar', () => {
  assert.match(css, /\*::-webkit-scrollbar-track\s*\{\s*background:\s*#f5f5f5/);
  assert.doesNotMatch(css, /\*::-webkit-scrollbar-track\s*\{\s*background:\s*transparent/);
});

test('root and body cannot overflow horizontally', () => {
  assert.match(css, /#root\s*\{[^}]*overflow-x:\s*hidden/);
  assert.match(css, /body\s*\{[^}]*overflow-x:\s*hidden/);
});