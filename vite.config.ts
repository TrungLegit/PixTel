import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

const pkg = JSON.parse(readFileSync(resolve(__dirname, "package.json"), "utf-8")) as {
  version?: string;
};

export default defineConfig({
  base: process.env.VITE_BASE_PATH || "./",
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version ?? "2.0.0"),
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:8787",
    },
  },
  build: {
    target: "es2022",
    sourcemap: false,
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        admin: resolve(__dirname, "admin.html"),
        wiki: resolve(__dirname, "wiki/index.html"),
      },
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/")) return "vendor";
          if (id.includes("/src/admin/")) return "admin-app";
          if (id.includes("/src/data/")) return "game-data";
          if (id.endsWith("/src/vfx/uiRarityFx.ts")) return "game-graphics";
          if (id.includes("/src/graphics/")) return "game-graphics";
          if (id.includes("/src/systems/")) return "game-systems";
          if (id.includes("/src/vfx/")) return "game-vfx";
          if (id.includes("/src/world/")) return "game-world";
          if (id.includes("/src/audio/")) return "game-audio";
        },
      },
    },
  },
});
