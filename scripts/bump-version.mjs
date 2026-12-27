#!/usr/bin/env node
/**
 * Ketharune Single-Command Version Bumper (OOP CLI Utility)
 * Usage: npm run version:bump -- 0.2.1
 *
 * Updates version consistently across:
 * - package.json & package-lock.json
 * - src-tauri/Cargo.toml & src-tauri/tauri.conf.json
 * - src-tauri/gen/android/app/build.gradle.kts & tauri.properties (incl. versionCode)
 * - src/core/AppConfig.ts (fallback for Node tests)
 * - src/i18n.ts & all 21 src/locales/ui/*.json
 * - README.md, README.ru.md & all 24 docs/readme/README.*.md
 */
import fs from 'node:fs';
import path from 'node:path';

class VersionBumper {
  constructor(rootDir) {
    this.rootDir = rootDir;
  }

  static parseSemver(raw) {
    const clean = String(raw || '').trim().replace(/^v/i, '');
    const m = clean.match(/^(\d+)\.(\d+)\.(\d+)$/);
    if (!m) {
      throw new Error(`Invalid semantic version "${raw}". Expected X.Y.Z (e.g. 0.2.1).`);
    }
    const major = Number(m[1]);
    const minor = Number(m[2]);
    const patch = Number(m[3]);
    return {
      version: `${major}.${minor}.${patch}`,
      androidCode: major * 1_000_000 + minor * 1_000 + patch,
    };
  }

  readCurrentVersion() {
    const pkg = JSON.parse(fs.readFileSync(path.join(this.rootDir, 'package.json'), 'utf8'));
    return pkg.version;
  }

  replaceInFile(relPath, replacer) {
    const fullPath = path.join(this.rootDir, relPath);
    if (!fs.existsSync(fullPath)) return false;
    const before = fs.readFileSync(fullPath, 'utf8');
    const after = replacer(before);
    if (after !== before) {
      fs.writeFileSync(fullPath, after, 'utf8');
      return true;
    }
    return false;
  }

  bump(nextRaw, dryRun = false) {
    const prev = this.readCurrentVersion();
    const { version: next, androidCode } = VersionBumper.parseSemver(nextRaw);
    const prevEsc = prev.replace(/\./g, '\\.');
    const prevRe = new RegExp(prevEsc, 'g');
    const changed = [];

    const apply = (relPath, fn) => {
      const fullPath = path.join(this.rootDir, relPath);
      if (!fs.existsSync(fullPath)) return;
      const before = fs.readFileSync(fullPath, 'utf8');
      const after = fn(before);
      if (after !== before) {
        if (!dryRun) fs.writeFileSync(fullPath, after, 'utf8');
        changed.push(relPath);
      }
    };

    // 1. package.json & package-lock.json
    apply('package.json', (s) => s.replace(`"version": "${prev}"`, `"version": "${next}"`));
    apply('package-lock.json', (s) => {
      let idx = 0;
      return s.replace(new RegExp(`"version": "${prevEsc}"`, 'g'), (match) => {
        idx++;
        return idx <= 2 ? `"version": "${next}"` : match;
      });
    });

    // 2. Rust & Tauri configs
    apply('src-tauri/Cargo.toml', (s) => s.replace(`version = "${prev}"`, `version = "${next}"`));
    apply('src-tauri/tauri.conf.json', (s) => s.replace(`"version": "${prev}"`, `"version": "${next}"`));

    // 3. Android Gradle & tauri.properties
    apply('src-tauri/gen/android/app/build.gradle.kts', (s) =>
      s
        .replace(/versionCode = tauriProperties\.getProperty\("tauri\.android\.versionCode", "\d+"\)\.toInt\(\)/, `versionCode = tauriProperties.getProperty("tauri.android.versionCode", "${androidCode}").toInt()`)
        .replace(/versionName = tauriProperties\.getProperty\("tauri\.android\.versionName", "[^"]+"\)/, `versionName = tauriProperties.getProperty("tauri.android.versionName", "${next}")`),
    );
    apply('src-tauri/gen/android/app/tauri.properties', (s) =>
      s
        .replace(/tauri\.android\.versionName=.+/, `tauri.android.versionName=${next}`)
        .replace(/tauri\.android\.versionCode=\d+/, `tauri.android.versionCode=${androidCode}`),
    );

    // 4. AppConfig Node fallback
    apply('src/core/AppConfig.ts', (s) => s.replace(`: '${prev}'`, `: '${next}'`));

    // 5. i18n version footer strings across all 26 languages
    apply('src/i18n.ts', (s) =>
      s.replace(
        new RegExp(`("Версия ${prevEsc}[^"]*":\\s*"[^"]*?)${prevEsc}([^"]*")`, 'g'),
        (_m, p1, p2) => `${p1.replace(prev, next)}${next}${p2}`,
      ),
    );
    const uiDir = path.join(this.rootDir, 'src/locales/ui');
    if (fs.existsSync(uiDir)) {
      for (const f of fs.readdirSync(uiDir)) {
        if (!f.endsWith('.json')) continue;
        apply(path.join('src/locales/ui', f), (s) => s.replace(prevRe, next));
      }
    }

    // 6. All 26 README files
    apply('README.md', (s) => s.replace(prevRe, next));
    apply('README.ru.md', (s) => s.replace(prevRe, next));
    const docsDir = path.join(this.rootDir, 'docs/readme');
    if (fs.existsSync(docsDir)) {
      for (const f of fs.readdirSync(docsDir)) {
        if (f.endsWith('.md')) apply(path.join('docs/readme', f), (s) => s.replace(prevRe, next));
      }
    }

    return { prev, next, androidCode, changed, dryRun };
  }
}

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const target = args.find((a) => !a.startsWith('--'));
if (!target) {
  console.error('Usage: node scripts/bump-version.mjs <X.Y.Z> [--dry-run]');
  process.exit(1);
}

const bumper = new VersionBumper(process.cwd());
const res = bumper.bump(target, dryRun);
console.log(
  `[${res.dryRun ? 'DRY RUN' : 'UPDATED'}] Ketharune ${res.prev} -> ${res.next} (Android versionCode=${res.androidCode}) across ${res.changed.length} files.`,
);
for (const f of res.changed) console.log(`  - ${f}`);
