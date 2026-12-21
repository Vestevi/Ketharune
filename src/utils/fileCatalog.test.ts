import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FILE_EXTENSION_CATALOG,
  FILE_FORMATS,
  buildFallbackTextStarter,
  getExtensionSpec,
  getFormatForExtension,
  getOptimalExtensionForFormat,
  searchExtensions,
} from './fileCatalog.ts';

test('catalog includes 20 formats and 300+ unique extensions', () => {
  assert.equal(FILE_FORMATS.length, 20);
  assert.ok(FILE_EXTENSION_CATALOG.length >= 300, `expected >= 300 extensions, got ${FILE_EXTENSION_CATALOG.length}`);
  const seen = new Set<string>();
  for (const item of FILE_EXTENSION_CATALOG) {
    assert.ok(!seen.has(item.ext), `duplicate extension in catalog: ${item.ext}`);
    seen.add(item.ext);
  }
});

test('auto-maps extension -> format bidirectionally and picks optimal default extensions', () => {
  assert.equal(getFormatForExtension('.mp4'), 'video');
  assert.equal(getFormatForExtension('DOCX'), 'document');
  assert.equal(getFormatForExtension('png'), 'image');
  assert.equal(getFormatForExtension('svg'), 'vector');
  assert.equal(getFormatForExtension('wav'), 'audio');
  assert.equal(getFormatForExtension('sqlite'), 'database');
  assert.equal(getFormatForExtension('totally_unknown_ext'), 'other');

  assert.equal(getOptimalExtensionForFormat('video'), 'mp4');
  assert.equal(getOptimalExtensionForFormat('image'), 'png');
  assert.equal(getOptimalExtensionForFormat('document'), 'docx');
  assert.equal(getOptimalExtensionForFormat('spreadsheet'), 'xlsx');
  assert.equal(getOptimalExtensionForFormat('audio'), 'wav');
  assert.equal(getOptimalExtensionForFormat('markdown'), 'md');
  assert.equal(getOptimalExtensionForFormat('text'), 'txt');
  assert.equal(getOptimalExtensionForFormat('ebook'), 'epub');
});

test('searchExtensions prioritizes exact match and builds clean starter text', () => {
  const res = searchExtensions('png', 'all');
  assert.equal(res[0]?.ext, 'png');
  assert.ok(getExtensionSpec('ts')?.format === 'code');
  assert.ok(buildFallbackTextStarter('md', 'Test').includes('# Test'));
  assert.ok(buildFallbackTextStarter('html', 'Hi').includes('<title>Hi</title>'));
  assert.ok(buildFallbackTextStarter('svg', 'Vec').includes('<svg'));
});
