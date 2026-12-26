import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BG_PATTERN_OPTIONS, generateHarmoniousPalette, isHexColor, isValidDesign,
  repairLegacyAppearance, sanitizeAppearance, STUDIO_THEME_PRESETS, UI_DESIGNS,
} from './theme.ts';

test('isHexColor accepts 3- and 6-digit hex only', () => {
  assert.equal(isHexColor('#fff'), true);
  assert.equal(isHexColor('#1a2b3c'), true);
  assert.equal(isHexColor('red'), false);
  assert.equal(isHexColor('#12345'), false);
  assert.equal(isHexColor(null), false);
});

test('sanitizeAppearance drops invalid colors and clamps scale', () => {
  const a = sanitizeAppearance({ accent: 'nope', customBg: '#ff0000', customFg: 42 as unknown as string, uiScale: 9 });
  assert.equal(a.accent, '#d97706');
  assert.equal(a.customBg, '#ff0000');
  assert.equal(a.customFg, undefined);
  assert.equal(a.uiScale, 1.4);
});

test('sanitizeAppearance keeps valid custom colors and defaults scale', () => {
  const a = sanitizeAppearance({ accent: '#111827', customBg: '#101010', customFg: '#e0e0e0', uiScale: 1 });
  assert.equal(a.accent, '#111827');
  assert.equal(a.customBg, '#101010');
  assert.equal(a.customFg, '#e0e0e0');
  assert.equal(a.uiScale, 1);
});

test('repairLegacyAppearance clears broken red background and gray text', () => {
  const a = repairLegacyAppearance({ accent: '#111827', customBg: '#ff0000', customFg: '#c9c9c9', uiScale: 1 });
  assert.equal(a.customBg, undefined);
  assert.equal(a.customFg, undefined);
});

test('supports all 5 distinct UI designs and 20 valid studio presets', () => {
  assert.deepEqual(UI_DESIGNS, ['current', 'new', 'studio', 'zen', 'cyber']);
  for (const d of UI_DESIGNS) assert.equal(isValidDesign(d), true);
  assert.equal(isValidDesign('unknown'), false);
  assert.equal(STUDIO_THEME_PRESETS.length, 20);
  for (const p of STUDIO_THEME_PRESETS) {
    assert.equal(isHexColor(p.accent), true, `invalid accent in preset ${p.id}`);
    if (p.customBg) assert.equal(isHexColor(p.customBg), true, `invalid customBg in ${p.id}`);
    if (p.customSurface) assert.equal(isHexColor(p.customSurface), true, `invalid customSurface in ${p.id}`);
    if (p.customBorder) assert.equal(isHexColor(p.customBorder), true, `invalid customBorder in ${p.id}`);
    if (p.customFg) assert.equal(isHexColor(p.customFg), true, `invalid customFg in ${p.id}`);
    if (p.bgPattern) assert.ok(BG_PATTERN_OPTIONS.includes(p.bgPattern));
  }
  const darkPal = generateHarmoniousPalette(true);
  assert.equal(isHexColor(darkPal.accent), true);
  assert.equal(isHexColor(darkPal.customBg), true);
  const lightPal = generateHarmoniousPalette(false);
  assert.equal(isHexColor(lightPal.accent), true);
  assert.equal(isHexColor(lightPal.customBg), true);
});

test('sanitizeAppearance clamps deep customization fields safely', () => {
  const a = sanitizeAppearance({
    accent: '#6366f1',
    customSurface: '#131a30',
    customBorder: 'invalid',
    appBgOpacity: 5,
    appBgBlur: 99,
    uiRadius: 'pill',
    uiShadow: 'elevated',
    uiBorderStyle: 'accent',
    scrollbarStyle: 'thin',
    editorPageStyle: 'paper',
    editorParagraphIndent: true,
    uiFont: 'Fira Sans',
  });
  assert.equal(a.customSurface, '#131a30');
  assert.equal(a.customBorder, undefined);
  assert.equal(a.appBgOpacity, 0.95);
  assert.equal(a.appBgBlur, 24);
  assert.equal(a.uiRadius, 'pill');
  assert.equal(a.uiShadow, 'elevated');
  assert.equal(a.uiBorderStyle, 'accent');
  assert.equal(a.scrollbarStyle, 'thin');
  assert.equal(a.editorPageStyle, 'paper');
  assert.equal(a.editorParagraphIndent, true);
  assert.equal(a.uiFont, 'Fira Sans');

  const cg = sanitizeAppearance({ crystalGlass: true, crystalGlassStrength: 2, crystalGlassTint: 'aurora' });
  assert.equal(cg.crystalGlass, true);
  assert.equal(cg.crystalGlassStrength, 1);
  assert.equal(cg.crystalGlassTint, 'aurora');

  const cgDef = sanitizeAppearance({ crystalGlassStrength: -5, crystalGlassTint: 'bogus' as 'auto' });
  assert.equal(cgDef.crystalGlass, false);
  assert.equal(cgDef.crystalGlassStrength, 0.25);
  assert.equal(cgDef.crystalGlassTint, 'auto');
  assert.equal(cgDef.cursorGlow, true);

  const glowOff = sanitizeAppearance({ cursorGlow: false });
  assert.equal(glowOff.cursorGlow, false);
});
