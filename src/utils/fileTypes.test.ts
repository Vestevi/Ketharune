import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyExtension,
  displayFileName,
  extractExtFromFileName,
  formatFileSize,
  getNodeFileExt,
  isBinaryMediaNode,
  isRawCodeOrDataNode,
  splitTitleAndExt,
} from './fileTypes.ts';
import type { Node } from '../types/index.ts';

function makeDoc(overrides: Partial<Node>): Node {
  return {
    id: 'n1',
    title: 'Глава 1',
    kind: 'document',
    docType: 'prose',
    status: 'idea',
    label: 'none',
    synopsis: '',
    notes: '',
    content: '',
    tags: [],
    comments: [],
    snapshots: [],
    children: [],
    wordTarget: 0,
    include: true,
    origin: '',
    ...overrides,
  };
}

describe('fileTypes utilities', () => {
  it('classifies images, audio, video, pdf, code, prose, and arbitrary binaries', () => {
    assert.equal(classifyExtension('PNG').mediaKind, 'image');
    assert.equal(classifyExtension('.mp3').mimeType, 'audio/mpeg');
    assert.equal(classifyExtension('mp4').mediaKind, 'video');
    assert.equal(classifyExtension('pdf').mediaKind, 'pdf');
    assert.equal(classifyExtension('json').mediaKind, 'code');
    assert.equal(classifyExtension('csv').mediaKind, 'code');
    assert.equal(classifyExtension('md').mediaKind, 'text');
    assert.equal(classifyExtension('xyzcustom').mediaKind, 'binary');
  });

  it('displays extensions cleanly without duplicating .md.md', () => {
    const legacy = makeDoc({ title: 'Scene 1' });
    assert.equal(getNodeFileExt(legacy), 'md');
    assert.equal(displayFileName(legacy, 'en'), 'Scene 1.md');

    const withExtInTitle = makeDoc({ title: 'photo.png', fileExt: 'png', assetPath: 'a1.png', mediaKind: 'image' });
    assert.equal(displayFileName(withExtInTitle, 'en'), 'photo.png');

    const folder = makeDoc({ title: 'Chapters', kind: 'folder' });
    assert.equal(displayFileName(folder, 'en'), 'Chapters');

    const script = makeDoc({ title: 'Pilot', docType: 'screenplay' });
    assert.equal(displayFileName(script, 'en'), 'Pilot.fountain');
  });

  it('splits renamed filename and extension properly', () => {
    assert.deepEqual(splitTitleAndExt('notes.txt', 'md'), { title: 'notes', fileExt: 'txt' });
    assert.deepEqual(splitTitleAndExt('draft_v2', 'md'), { title: 'draft_v2', fileExt: 'md' });
    assert.equal(extractExtFromFileName('archive.tar.gz'), 'gz');
    assert.equal(extractExtFromFileName('README'), '');
  });

  it('distinguishes binary media nodes from raw code/data nodes', () => {
    const img = makeDoc({ title: 'map', fileExt: 'png', assetPath: 'asset_1.png', mediaKind: 'image' });
    assert.equal(isBinaryMediaNode(img), true);
    assert.equal(isRawCodeOrDataNode(img), false);

    const json = makeDoc({ title: 'config', fileExt: 'json', mediaKind: 'code', content: '{"a":1}' });
    assert.equal(isBinaryMediaNode(json), false);
    assert.equal(isRawCodeOrDataNode(json), true);

    const md = makeDoc({ title: 'note', fileExt: 'md', mediaKind: 'text', content: 'Hello' });
    assert.equal(isBinaryMediaNode(md), false);
    assert.equal(isRawCodeOrDataNode(md), false);
  });

  it('formats file sizes cleanly', () => {
    assert.equal(formatFileSize(0), '0 B');
    assert.equal(formatFileSize(512), '512 B');
    assert.equal(formatFileSize(1536), '1.5 KB');
    assert.equal(formatFileSize(5 * 1024 * 1024), '5.0 MB');
  });
});
