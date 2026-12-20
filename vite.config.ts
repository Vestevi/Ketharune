import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      // 3. tell vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
  // 3. to make use of `TAURI_DEBUG` and other env variables
  // https://tauri.studio/v1/api/config#buildconfig.beforedevcommand
  envPrefix: ["VITE_", "TAURI_"],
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
          if (id.includes("templateLocalize") || id.includes("ltResources")) return "resources";
        },
      },
    },
  },
});
