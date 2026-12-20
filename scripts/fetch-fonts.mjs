import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const FONT_DIR = path.join(ROOT, 'src/assets/fonts');
const CSS_PATH = path.join(ROOT, 'src/styles/fonts.css');
const TS_PATH = path.join(ROOT, 'src/utils/bundledFonts.ts');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const TARGET = 200;

await mkdir(FONT_DIR, { recursive: true });
await mkdir(path.dirname(CSS_PATH), { recursive: true });
await mkdir(path.dirname(TS_PATH), { recursive: true });

const source = await readFile(TS_PATH, 'utf8');
const match = source.match(/=\s*(\[[\s\S]*?\])\s*;/);
const families = match ? JSON.parse(match[1]).filter((s) => typeof s === 'string' && s.trim() && !s.includes('?')) : [];

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const css = [];
const bundled = [];
const seenUrls = new Set();

async function download(url, file) {
  if (existsSync(file)) return;
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  await writeFile(file, Buffer.from(await r.arrayBuffer()));
}

async function withLimit(items, limit, fn) {
  let i = 0;
  const workers = Array.from({ length: limit }, async () => {
    while (i < items.length) {
      const idx = i++;
      await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
}

let done = 0;
for (const family of families) {
  if (done >= TARGET) break;
  const fam = family.replace(/\s+/g, '+');
  let cssText = '';
  try {
    const r = await fetch(`https://fonts.googleapis.com/css2?family=${fam}:wght@400;700&display=swap`, { headers: { 'User-Agent': UA } });
    if (!r.ok) continue;
    cssText = await r.text();
  } catch { continue; }
  if (!cssText.includes('@font-face')) continue;

  const blocks = [];
  const re = /\/\*\s*([^*]+?)\s*\*\/\s*@font-face\s*\{([^}]+)\}/g;
  let m;
  while ((m = re.exec(cssText))) {
    const subset = m[1].trim();
    if (subset !== 'cyrillic' && subset !== 'latin') continue;
    const body = m[2];
    const url = /url\((https:[^)]+\.woff2)\)/.exec(body)?.[1];
    const weight = /font-weight:\s*([^;]+);/.exec(body)?.[1]?.trim() || '400';
    const style = /font-style:\s*([^;]+);/.exec(body)?.[1]?.trim() || 'normal';
    const range = /unicode-range:\s*([^;]+);/.exec(body)?.[1]?.trim();
    if (!url || seenUrls.has(url)) continue;
    seenUrls.add(url);
    blocks.push({ subset, weight, style, range, url });
  }
  if (blocks.length === 0) continue;

  const base = slug(family) || `font-${done}`;
  const jobs = blocks.map((b) => async () => {
    const file = path.join(FONT_DIR, `${base}-${b.subset}-${slug(b.weight)}.woff2`);
    try {
      await download(b.url, file);
    } catch (e) {
      console.warn('skip', family, b.subset, e.message);
      return;
    }
    const rel = `../assets/fonts/${path.basename(file)}`;
    css.push(`@font-face {\n  font-family: '${family}';\n  font-style: ${b.style};\n  font-weight: ${b.weight};\n  font-display: swap;\n  src: url('${rel}') format('woff2');${b.range ? `\n  unicode-range: ${b.range};` : ''}\n}`);
  });
  await withLimit(jobs, 4, (fn) => fn());
  bundled.push(family);
  done++;
  console.log(`[${done}/${TARGET}] ${family}`);
}

await writeFile(CSS_PATH, css.join('\n\n') + '\n', 'utf8');
await writeFile(TS_PATH, `export const BUNDLED_FONTS: string[] = ${JSON.stringify(bundled, null, 2)};\n`, 'utf8');
console.log(`bundled ${bundled.length} families, ${css.length} faces`);