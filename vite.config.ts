import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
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
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/")) return "vendor";
          if (id.includes("/src/dev/")) return "vfx-workbench";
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
