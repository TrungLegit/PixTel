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
          const normId = id.replace(/\\/g, "/");
          if (normId.includes("/node_modules/")) {
            if (
              normId.includes("/node_modules/@supabase/") ||
              normId.includes("/node_modules/tslib/")
            ) {
              return "vendor-supabase";
            }
            if (
              normId.includes("/node_modules/peerjs") ||
              normId.includes("/node_modules/webrtc-adapter/") ||
              normId.includes("/node_modules/sdp/") ||
              normId.includes("/node_modules/peerjs-js-binarypack/") ||
              normId.includes("/node_modules/@msgpack/") ||
              normId.includes("/node_modules/eventemitter3/")
            ) {
              return "vendor-peerjs";
            }
            return "vendor";
          }
          if (normId.includes("/src/admin/")) return "admin-app";
          if (
            normId.endsWith("/src/net/accountClient.ts") ||
            normId.endsWith("/src/net/cloudSaveClient.ts")
          ) {
            return "game-account";
          }
          if (normId.includes("/src/config/") || normId.includes("/src/utils/")) {
            return "game-data";
          }
          if (normId.includes("/src/data/")) return "game-data";
          if (normId.endsWith("/src/vfx/uiRarityFx.ts")) return "game-graphics";
          if (normId.includes("/src/graphics/")) return "game-graphics";
          if (normId.includes("/src/systems/")) return "game-systems";
          if (normId.includes("/src/vfx/")) return "game-vfx";
          if (normId.includes("/src/world/")) return "game-world";
          if (normId.includes("/src/audio/")) return "game-audio";
        },
      },
    },
  },
});
