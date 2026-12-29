import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const pkg = JSON.parse(fs.readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

/**
 * Compresses the 25 Writing Academy locale JSON files once as `.json.gz` static assets
 * (`dist/academy-locales/{lang}.json.gz`, ~7.5 MB total instead of a 31.15 MB JS chunk!).
 * Inside Tauri, Rust `academy_store.rs` decompresses ONLY the single active language via `flate2`.
 * In browser preview, `localize.ts` decodes it via built-in `DecompressionStream('gzip')`.
 */
function academyLocaleGzipPlugin(): Plugin {
  const localesDir = path.resolve(process.cwd(), "src/data/academy/locales");
  const devCache = new Map<string, Buffer>();

  return {
    name: "ketharune-academy-locale-gzip",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = req.url?.match(/^\/academy-locales\/([a-z]{2})\.json\.gz(?:\?.*)?$/);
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
          fileName: `academy-locales/${file}.gz`,
          source: gz,
        });
      }
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), academyLocaleGzipPlugin()],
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
          if (id.includes("/src/i18n.ts") || id.includes("\\src\\i18n.ts")) return "i18n";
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
