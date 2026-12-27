import fs from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const pkg = JSON.parse(fs.readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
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
            if (id.includes("@valueerror/ltjs")) return "vendor-spellcheck";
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
          if (id.includes("/src/data/academy/") || id.includes("\\src\\data\\academy\\")) return "academy-data";
          if (id.includes("templateLocalize") || id.includes("ltResources")) return "resources";
        },
      },
    },
  },
});
