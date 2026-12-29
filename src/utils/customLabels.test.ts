import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAllProjectLabels,
  getLabelColorHex,
  hexToRgba,
  resolveLabel,
  sanitizeHexColor,
} from './customLabels.ts';
import { safeLabel } from './nodes.ts';

test('customLabels resolves built-in and user-defined labels cleanly', () => {
  const custom = [
    { id: 'lbl_plot_a', name: 'Линия А', color: '#ec4899' },
    { id: 'lbl_clue', name: 'Улика', color: '#06b6d4' },
  ];

  const all = getAllProjectLabels(custom, 'ru', true);
  assert.equal(all.length, 9);
  assert.equal(all[7].id, 'lbl_plot_a');
  assert.equal(all[7].name, 'Линия А');
  assert.equal(all[7].color, '#ec4899');
  assert.equal(all[7].builtin, false);

  const resolved = resolveLabel('lbl_clue', custom, 'ru');
  assert.equal(resolved.name, 'Улика');
  assert.equal(resolved.color, '#06b6d4');
  assert.equal(resolved.builtin, false);

  assert.equal(getLabelColorHex('red', custom), '#ef4444');
  assert.equal(getLabelColorHex('lbl_plot_a', custom), '#ec4899');
  assert.equal(getLabelColorHex('none', custom), null);
  assert.equal(getLabelColorHex('deleted_id', custom), null);

  assert.equal(sanitizeHexColor('#abc'), '#aabbcc');
  assert.equal(sanitizeHexColor('bad', '#123456'), '#123456');
  assert.equal(hexToRgba('#ff0080', 0.25), 'rgba(255, 0, 128, 0.25)');
});

test('safeLabel preserves custom label IDs while sanitizing empty values to none', () => {
  assert.equal(safeLabel('red'), 'red');
  assert.equal(safeLabel('lbl_hero_arc'), 'lbl_hero_arc');
  assert.equal(safeLabel(''), 'none');
  assert.equal(safeLabel('none'), 'none');
});
