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
          const cleanId = normId.split("?")[0];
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
          if (cleanId.endsWith("/src/wiki/wikiLinks.ts")) return "wiki-links";
          if (
            cleanId.endsWith("/src/net/accountClient.ts") ||
            cleanId.endsWith("/src/net/cloudSaveClient.ts")
          ) {
            return "game-account";
          }
          if (cleanId.includes("/src/net/")) return "game-net";
          if (cleanId.endsWith("/src/game.ts")) return "game-engine";
          if (
            cleanId.endsWith("/src/ui/HUD.ts") ||
            cleanId.endsWith("/src/ui/MobileTouchUI.ts") ||
            cleanId.endsWith("/src/ui/ChatPanel.ts") ||
            cleanId.endsWith("/src/ui/ItemReviewTooltip.ts")
          ) {
            return "game-hud";
          }
          if (
            cleanId.includes("/src/i18n/") ||
            cleanId.endsWith("/src/ui/pixelUiKit.ts") ||
            cleanId.endsWith("/src/ui/pixelCoreKit.ts") ||
            cleanId.endsWith("/src/ui/pixelLogo.ts") ||
            cleanId.endsWith("/src/ui/LoadingScreen.ts") ||
            cleanId.endsWith("/src/ui/flow.ts")
          ) {
            return "game-ui-kit";
          }
          if (
            cleanId.endsWith("/src/utils/randomHeroNames.ts") ||
            cleanId.endsWith("/src/data/nameBank.ts")
          ) {
            return undefined;
          }
          if (cleanId.includes("/src/config/") || cleanId.includes("/src/utils/")) {
            return "game-data";
          }
          if (
            cleanId.endsWith("/src/data/grandArmory.ts") ||
            cleanId.endsWith("/src/data/rangerPresets.ts")
          ) {
            return "game-armory";
          }
          if (cleanId.includes("/src/data/")) return "game-data";
          if (
            cleanId.endsWith("/src/vfx/uiRarityFx.ts") ||
            cleanId.endsWith("/src/ui/theme/palette.ts") ||
            cleanId.includes("/src/graphics/")
          ) {
            return "game-graphics";
          }
          if (cleanId.endsWith("/src/systems/mobTactics.ts") || cleanId.includes("/src/world/")) {
            return "game-world";
          }
          if (cleanId.includes("/src/systems/")) return "game-systems";
          if (cleanId.includes("/src/vfx/")) return "game-vfx";
          if (cleanId.includes("/src/audio/")) return "game-audio";
        },
      },
    },
  },
});
