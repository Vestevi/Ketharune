import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const pkg = JSON.parse(fs.readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

/**
 * Compresses JSON locale bundles (`src/data/academy/locales/*.json` and `src/locales/ui/*.json`)
 * once as level-9 `.json.gz` static assets (`dist/{prefix}/{lang}.json.gz`).
 * Inside Tauri, native Rust `flate2` (`academy_store.rs` & `i18n_store.rs`) decompresses ONLY the
 * single active language on demand — eliminating ~43 MB of raw JS locale chunks from WebView RAM!
 * In browser preview, frontend decodes them via built-in `DecompressionStream('gzip')`.
 */
function gzipLocaleAssetsPlugin(name: string, srcRelDir: string, urlPrefix: string): Plugin {
  const localesDir = path.resolve(process.cwd(), srcRelDir);
  const devCache = new Map<string, Buffer>();
  const urlRe = new RegExp(`^/${urlPrefix}/([a-z]{2})\\.json\\.gz(?:\\?.*)?$`);

  return {
    name,
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = req.url?.match(urlRe);
        if (!m) {
          next();
          return;
        }
        const lang = m[1];
        try {
          let gz = devCache.get(lang);
          if (!gz) {
            const raw = fs.readFileSync(path.join(localesDir, `${lang}.json`));
            gz = zlib.gzipSync(raw, { level: 6 });
            devCache.set(lang, gz);
          }
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/octet-stream");
          res.setHeader("Cache-Control", "public, max-age=3600");
          res.end(gz);
        } catch {
          res.statusCode = 404;
          res.end("Not found");
        }
      });
    },
    generateBundle() {
      if (!fs.existsSync(localesDir)) return;
      for (const file of fs.readdirSync(localesDir)) {
        if (!/^[a-z]{2}\.json$/.test(file)) continue;
        const raw = fs.readFileSync(path.join(localesDir, file));
        const gz = zlib.gzipSync(raw, { level: 9 });
        this.emitFile({
          type: "asset",
          fileName: `${urlPrefix}/${file}.gz`,
          source: gz,
        });
      }
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    gzipLocaleAssetsPlugin("ketharune-academy-locale-gzip", "src/data/academy/locales", "academy-locales"),
    gzipLocaleAssetsPlugin("ketharune-ui-locale-gzip", "src/locales/ui", "ui-locales"),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  envPrefix: ["VITE_", "TAURI_"],
  optimizeDeps: {
    esbuildOptions: {
      target: "esnext",
    },
  },
  build: {
    target: "esnext",
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (id.includes("lucide-react")) return "vendor-icons";
            if (id.includes("@tauri-apps")) return "vendor-tauri";
            if (
              id.includes("/react/") || id.includes("\\react\\") ||
              id.includes("/react-dom/") || id.includes("\\react-dom\\") ||
              id.includes("/scheduler/") || id.includes("\\scheduler\\") ||
              id.includes("/zustand/") || id.includes("\\zustand\\") ||
              id.includes("use-sync-external-store")
            ) {
              return "vendor-react";
            }
            return undefined;
          }
          if (
            (id.includes("/src/data/academy/") || id.includes("\\src\\data\\academy\\")) &&
            !id.includes("locales")
          ) {
            return "academy-data";
          }
          if (id.includes("templateLocalize")) return "resources";
        },
      },
    },
  },
});
