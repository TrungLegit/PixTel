import type { DevPreviewPlugin, DevWorkbenchHost } from "../previewTypes";
import { CLASSES } from "../../data/classes";
import { drawPaperDollHero } from "../../graphics/paperDoll";
import { getClassShowcaseEquipment } from "../../graphics/pixelfxHeroModels";
import { sprites } from "../../graphics/pixelSprites";

let waveRadius = 0;
let waveActive = false;

/**
 * Sample G2 Foundation preview plugin proving zero-conflict discovery via
 * `import.meta.glob('./previews/*.preview.ts', { eager: true })` for Wave 3 & Wave 4.
 */
export const plugin: DevPreviewPlugin = {
  id: "g2-foundation",
  phase: "G2",
  title: "G2 Foundation",
  description:
    "Plugin mẫu đầu tiên kiểm chứng hệ mở rộng /dev/vfx, trạng thái Bleached ↔ Restored, Quality Tier và bộ 4 Hero + Tilemap.",
  order: 10,

  mount(container: HTMLElement, host: DevWorkbenchHost) {
    let mounted = true;
    const renderPanel = () => {
      if (!mounted) return;
      container.innerHTML = `
        <div class="dvw-card">
          <div class="dvw-card-title">Xác Minh Hệ Plugin Tự Nạp (G2 Foundation)</div>
          <div class="dvw-drawer-desc">
            File <code>src/dev/previews/g2-foundation.preview.ts</code> được nạp tự động qua
            <code>import.meta.glob('./previews/*.preview.ts', { eager: true })</code> mà không cần sửa lõi Workbench.
          </div>
          <div class="dvw-stat">
            Quality: <strong>${host.qualityTier}</strong> ·
            Zone: <strong>${host.restoredZone ? "Restored" : "Bleached"}</strong> ·
            Zoom: <strong>${host.zoom}×</strong> ·
            TimeScale: <strong>${host.timeScale}×</strong>
          </div>
          <div class="dvw-stat">
            ReducedMotion: <strong>${host.reducedMotion ? "ON" : "OFF"}</strong> ·
            Shake: <strong>${host.screenShake ? "ON" : "OFF"}</strong> ·
            ReducedFlash: <strong>${host.reducedFlash ? "ON" : "OFF"}</strong>
          </div>
          <div class="dvw-row">
            <button class="dvw-btn gold" id="g2p-wave">🌊 Bắn Sóng Khôi Phục + VFX</button>
            <button class="dvw-btn active" id="g2p-vntext">🔤 Thử Text Tiếng Việt</button>
            <button class="dvw-btn" id="g2p-refresh">↻ Đồng Bộ Trạng Thái</button>
          </div>
        </div>
      `;

      container.querySelector("#g2p-wave")?.addEventListener("click", () => {
        waveRadius = 4;
        waveActive = true;
        host.vfx.spawnLive("pixtel/color-wave", {
          x: 240,
          y: 155,
          priority: 1,
          options: { light: host.reducedFlash ? 0.4 : 1 },
        });
        host.vfx.spawnPooled("explode-fire", { x: 170, y: 150 });
        host.vfx.spawnPooled("ice-shatter", { x: 240, y: 150 });
        host.vfx.spawnPooled("zap-hit", { x: 310, y: 150 });
        host.requestRedraw?.();
        host.setStatusNote?.("G2 Foundation: Đã kích hoạt sóng khôi phục + chuỗi VFX mẫu.");
      });

      container.querySelector("#g2p-vntext")?.addEventListener("click", () => {
        host.vfx.spawnDamageText(180, 125, "GỤC!", { crit: true, color: "#ff5268" });
        host.vfx.spawnDamageText(260, 118, "SỐC NHIỆT!", { crit: true, color: "#ff9944" });
        host.vfx.spawnDamageText(330, 128, "Ư Ơ Ễ Ặ", { crit: false, color: "#5ef2ff" });
        host.requestRedraw?.();
      });

      container.querySelector("#g2p-refresh")?.addEventListener("click", () => {
        renderPanel();
      });
    };

    renderPanel();
    const interval = window.setInterval(renderPanel, 500);
    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  },

  renderCanvas(ctx: CanvasRenderingContext2D, dt: number, elapsed: number, host: DevWorkbenchHost) {
    if (dt > 0 && waveActive) {
      waveRadius += dt * 220;
      if (waveRadius > 260) {
        waveActive = false;
        waveRadius = 0;
      }
    }

    const tileSet = host.restoredZone ? sprites.tilesRestored.meadow : sprites.tilesBleached.meadow;
    if (tileSet?.grounds?.length) {
      for (let ty = 6; ty <= 11; ty++) {
        for (let tx = 4; tx <= 25; tx++) {
          const variant = (tx + ty * 3) & 3;
          ctx.drawImage(tileSet.grounds[variant], tx * 16, ty * 16);
        }
      }
    }

    const walkFrame = Math.floor(elapsed * 5) & 3;
    CLASSES.forEach((cls, idx) => {
      const hx = 120 + idx * 80;
      const hy = 164;
      drawPaperDollHero(ctx, {
        classId: cls.id,
        equipment: getClassShowcaseEquipment(cls.id),
        x: hx,
        y: hy,
        scale: 1,
        walkFrame,
        facing: idx < 2 ? 1 : -1,
        facingDir: "down",
        animState: "run",
        bleached: !host.restoredZone,
        time: elapsed,
      });
      ctx.font = "bold 8px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillStyle = "rgba(8, 10, 20, 0.84)";
      ctx.fillRect(hx - 34, hy + 6, 68, 10);
      ctx.fillStyle = host.restoredZone ? cls.accent : "#b8c0d0";
      ctx.fillText(cls.name, hx, hy + 7);
    });

    if (waveActive && waveRadius > 0) {
      ctx.save();
      ctx.strokeStyle = host.reducedFlash ? "rgba(94, 242, 255, 0.55)" : "#ffe066";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(240, 155, Math.round(waveRadius), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  },
};

export default plugin;
