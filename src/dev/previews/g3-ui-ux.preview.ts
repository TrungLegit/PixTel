import type { DevPreviewPlugin, DevWorkbenchHost } from "../previewTypes";
import { drawCodixelIcon } from "../../graphics/codixelAtlas";
import { drawPaperDollHero } from "../../graphics/paperDoll";
import { getClassShowcaseEquipment } from "../../graphics/pixelfxHeroModels";
import { sprites } from "../../graphics/pixelSprites";
import {
  PA1_CONTRAST_AUDIT,
  PA1_FONT_SPEC,
  PA1_THEME_TOKENS,
} from "../../ui/theme/pa1Theme";
import {
  mountHudVerticalSlice,
  type HudVerticalSliceHandle,
  type HudVerticalSliceState,
} from "../../ui/prototypes/hudVerticalSlice";

const CANVAS_SKILL_ICONS: readonly { key: string; cap: string; badge: string }[] = [
  { key: "skill_knight_lmb", cap: "LMB", badge: "2/3" },
  { key: "ws_starfall", cap: "E", badge: "3.2s" },
  { key: "skill_knight_q", cap: "Q", badge: "100%" },
  { key: "skill_dash", cap: "SPC", badge: "Sẵn" },
  { key: "pot_hp_t4", cap: "1", badge: "x5" },
];

function drawPa1PixelBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  borderColor: string = PA1_THEME_TOKENS.frame.bronzeMid
): void {
  ctx.fillStyle = PA1_THEME_TOKENS.surface.inkDark;
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = borderColor;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = PA1_THEME_TOKENS.surface.woodMid;
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = PA1_THEME_TOKENS.surface.stoneBg;
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  // Brass corner rivets
  ctx.fillStyle = PA1_THEME_TOKENS.frame.bronzeHi;
  ctx.fillRect(x + 2, y + 2, 2, 2);
  ctx.fillRect(x + w - 4, y + 2, 2, 2);
  ctx.fillRect(x + 2, y + h - 4, 2, 2);
  ctx.fillRect(x + w - 4, y + h - 4, 2, 2);
}

let sharedTouchMode = false;

/**
 * G3 UI/UX & Typography Vertical Slice Plugin for `/dev/vfx`.
 * Demonstrates PA-A Warm Wood-Bronze-Stone theme, VT323 + Be Vietnam Pro SIL OFL fonts,
 * WCAG AA/AAA contrast (`#6d78a0 -> #8492c4`), `--ui-font-scale`, and Mobile Touch `>= 44x44px`.
 */
export const plugin: DevPreviewPlugin = {
  id: "g3-ui-ux",
  phase: "G3",
  title: "G3 UI/UX & Font",
  description:
    "Prototype Gate G3: Bộ Theme PA-A (Gỗ–Đồng–Đá Lăng Kính), Font Tiếng Việt SIL OFL 1.1 (VT323 + Be Vietnam Pro), WCAG AA (>=4.5:1) & Mobile Touch >=44×44px.",
  order: 20,

  mount(container: HTMLElement, host: DevWorkbenchHost) {
    let mounted = true;
    let drawerSlice: HudVerticalSliceHandle | null = null;
    let wideSlice: HudVerticalSliceHandle | null = null;
    let wideOverlayEl: HTMLElement | null = null;
    let lastReducedMotion = host.reducedMotion;
    let lastRestoredZone = host.restoredZone;

    const closeWideModal = () => {
      wideSlice?.destroy();
      wideSlice = null;
      wideOverlayEl?.remove();
      wideOverlayEl = null;
    };

    const syncStateFromSlice = (next: Readonly<HudVerticalSliceState>) => {
      sharedTouchMode = next.touchMode;
      drawerSlice?.setScale(next.scale);
      drawerSlice?.setTouchMode(next.touchMode);
      drawerSlice?.setSelectedItem(next.selectedItemId);
      drawerSlice?.setHoveredSkill(next.hoveredSkillIndex);
      wideSlice?.setScale(next.scale);
      wideSlice?.setTouchMode(next.touchMode);
      wideSlice?.setSelectedItem(next.selectedItemId);
      wideSlice?.setHoveredSkill(next.hoveredSkillIndex);
      host.requestRedraw?.();
    };

    const openWideModal = () => {
      if (wideOverlayEl) return;
      const mountParent =
        document.querySelector<HTMLElement>("#dev-vfx-workbench") ?? document.body;

      wideOverlayEl = document.createElement("div");
      wideOverlayEl.id = "g3-wide-compare-overlay";
      wideOverlayEl.style.cssText = [
        "position:fixed",
        "inset:0",
        "z-index:100100",
        "background:rgba(7,6,13,0.92)",
        "overflow:auto",
        "padding:18px",
        "display:flex",
        "justify-content:center",
        "align-items:flex-start",
      ].join(";");

      const dialog = document.createElement("div");
      dialog.className = "pa1-panel pa1-theme";
      dialog.style.cssText = [
        "width:min(1320px, 100%)",
        "padding:14px",
        "display:flex",
        "flex-direction:column",
        "gap:12px",
      ].join(";");

      dialog.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:2px solid #784d22;padding-bottom:8px">
          <div>
            <div class="pa1-font-pixel" style="font-size:24px;color:#ffe066">PIXTEL G3 — ĐỐI CHIẾU SONG SONG TRƯỚC (G0) ↔ SAU (G3 PA-A)</div>
            <div style="font-size:12.5px;color:#aab4cf">Kiểm định bộ đôi Font SIL OFL 1.1 (VT323 + Be Vietnam Pro), Tương phản WCAG AA (>=4.5:1), Scale 100/112/125% &amp; Mobile Touch >=44×44px</div>
          </div>
          <button type="button" id="g3-close-wide-btn" class="pa1-mini-btn" style="border-color:#ff6b85;color:#ffb8c6">✕ Đóng Bảng Đối Chiếu</button>
        </div>
        <div id="g3-wide-slice-host"></div>
      `;

      wideOverlayEl.appendChild(dialog);
      mountParent.appendChild(wideOverlayEl);

      dialog.querySelector("#g3-close-wide-btn")?.addEventListener("click", closeWideModal);
      wideOverlayEl.addEventListener("click", (ev) => {
        if (ev.target === wideOverlayEl) closeWideModal();
      });

      const currentState = drawerSlice?.getState();
      const wideHost = dialog.querySelector<HTMLElement>("#g3-wide-slice-host")!;
      wideSlice = mountHudVerticalSlice(wideHost, {
        layout: "side-by-side",
        initialScale: currentState?.scale ?? 1,
        initialTouchMode: currentState?.touchMode ?? sharedTouchMode,
        initialItemId: currentState?.selectedItemId,
        reducedMotion: host.reducedMotion,
        restoredZone: host.restoredZone,
        onStateChange: syncStateFromSlice,
      });
    };

    const onEsc = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && wideOverlayEl) {
        closeWideModal();
      }
    };
    window.addEventListener("keydown", onEsc);

    container.innerHTML = `
      <div class="dvw-card">
        <div class="dvw-card-title">G3 Vertical Slice · PA-A Theme &amp; Font Tiếng Việt</div>
        <div class="dvw-drawer-desc">
          Font: <code>${PA1_FONT_SPEC.pixel.packageName}</code> + <code>${PA1_FONT_SPEC.ui.packageName}</code> (SIL OFL 1.1).
          Màu mờ nâng từ <code>#6d78a0</code> (4.19:1 FAIL) → <code>#8492c4</code> (5.95:1 PASS AA).
        </div>
        <div class="dvw-row">
          <button type="button" class="dvw-btn gold" id="g3-open-wide-btn">⛶ Mở Bảng Đối Chiếu Song Song (1:1 DOM)</button>
          <button type="button" class="dvw-btn" id="g3-toggle-canvas-touch">📱 Bật/Tắt Touch trên Canvas</button>
        </div>
      </div>

      <div class="dvw-card">
        <div class="dvw-card-title">Kiểm Toán Tương Phản WCAG 2.1 (PA-A)</div>
        <table class="dvw-table">
          <thead>
            <tr>
              <th>Token</th>
              <th>Tỉ Lệ</th>
              <th>Chuẩn</th>
            </tr>
          </thead>
          <tbody>
            ${PA1_CONTRAST_AUDIT.slice(0, 6)
              .map(
                (entry) => `
              <tr>
                <td>
                  <span style="display:inline-block;width:9px;height:9px;background:${entry.fg};border:1px solid #fff;vertical-align:middle;margin-right:4px"></span>
                  ${entry.label.split("(")[0].trim()}
                </td>
                <td>${entry.ratio.toFixed(2)}:1</td>
                <td style="color:${entry.passesAA ? "#44ee88" : "#ff6b85"};font-weight:700">
                  ${entry.passesAAA ? "AAA" : entry.passesAA ? "AA" : "FAIL"}
                </td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>

      <div id="g3-drawer-slice-host"></div>
    `;

    container.querySelector("#g3-open-wide-btn")?.addEventListener("click", openWideModal);
    container.querySelector("#g3-toggle-canvas-touch")?.addEventListener("click", () => {
      sharedTouchMode = !sharedTouchMode;
      drawerSlice?.setTouchMode(sharedTouchMode);
      wideSlice?.setTouchMode(sharedTouchMode);
      host.requestRedraw?.();
      host.setStatusNote?.(
        sharedTouchMode
          ? "G3: Đã bật chế độ Mobile Touch (>= 44×44px) trên Canvas & DOM."
          : "G3: Đã chuyển về chế độ PC Desktop."
      );
    });

    const drawerSliceHost = container.querySelector<HTMLElement>("#g3-drawer-slice-host")!;
    drawerSlice = mountHudVerticalSlice(drawerSliceHost, {
      layout: "compact",
      initialTouchMode: sharedTouchMode,
      reducedMotion: host.reducedMotion,
      restoredZone: host.restoredZone,
      onStateChange: syncStateFromSlice,
    });

    const syncInterval = window.setInterval(() => {
      if (!mounted) return;
      if (host.reducedMotion !== lastReducedMotion) {
        lastReducedMotion = host.reducedMotion;
        drawerSlice?.setReducedMotion(lastReducedMotion);
        wideSlice?.setReducedMotion(lastReducedMotion);
      }
      if (host.restoredZone !== lastRestoredZone) {
        lastRestoredZone = host.restoredZone;
        drawerSlice?.setRestoredZone(lastRestoredZone);
        wideSlice?.setRestoredZone(lastRestoredZone);
      }
    }, 250);

    return () => {
      mounted = false;
      window.clearInterval(syncInterval);
      window.removeEventListener("keydown", onEsc);
      closeWideModal();
      drawerSlice?.destroy();
      drawerSlice = null;
    };
  },

  renderCanvas(ctx: CanvasRenderingContext2D, _dt: number, elapsed: number, host: DevWorkbenchHost) {
    ctx.imageSmoothingEnabled = false;

    const tileSet = host.restoredZone ? sprites.tilesRestored.meadow : sprites.tilesBleached.meadow;
    if (tileSet?.grounds?.length) {
      for (let ty = 3; ty <= 14; ty++) {
        for (let tx = 2; tx <= 27; tx++) {
          const variant = (tx * 3 + ty * 5) & 3;
          ctx.drawImage(tileSet.grounds[variant], tx * 16, ty * 16);
        }
      }
    }

    const animFrame = host.reducedMotion ? 0 : Math.floor(elapsed * 5) & 3;
    drawPaperDollHero(ctx, {
      classId: "prism_knight",
      equipment: getClassShowcaseEquipment("prism_knight"),
      x: 240,
      y: 152,
      scale: 1,
      walkFrame: animFrame,
      facing: 1,
      facingDir: "down",
      animState: host.reducedMotion ? "idle" : "run",
      bleached: !host.restoredZone,
      time: host.reducedMotion ? 0 : elapsed,
    });

    // Top-left PA-A Hero Panel (480x270 canvas preview)
    drawPa1PixelBox(ctx, 8, 22, 214, 54);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = '13px "VT323", monospace';
    ctx.fillStyle = PA1_THEME_TOKENS.frame.prismCyan;
    ctx.fillText("Lữ Khách · Vệ Binh · LV.12", 14, 25);
    ctx.fillStyle = PA1_THEME_TOKENS.frame.prismGold;
    ctx.textAlign = "right";
    ctx.fillText("1,280G", 216, 25);

    // Stepped HP & XP bars
    ctx.fillStyle = PA1_THEME_TOKENS.surface.bgDeep;
    ctx.fillRect(14, 41, 202, 9);
    ctx.fillStyle = "#dc2f54";
    ctx.fillRect(15, 42, 178, 7);
    ctx.fillStyle = PA1_THEME_TOKENS.surface.bgDeep;
    ctx.fillRect(14, 52, 202, 6);
    ctx.fillStyle = "#27a8e0";
    ctx.fillRect(15, 53, 150, 4);

    ctx.textAlign = "left";
    ctx.font = '600 9.5px "Be Vietnam Pro", sans-serif';
    ctx.fillStyle = PA1_THEME_TOKENS.text.main;
    ctx.fillText("Đồng Cỏ Xám", 14, 62);
    ctx.fillStyle = PA1_THEME_TOKENS.text.muted; // #8492c4 AA
    ctx.fillText(" · ", 84, 62);
    ctx.fillStyle = PA1_THEME_TOKENS.frame.prismCyan;
    ctx.fillText("Màu 72% · Trụ 6/9", 96, 62);

    // Top-right 4-Tier Item Tooltip Preview
    drawPa1PixelBox(ctx, 286, 22, 186, 72, PA1_THEME_TOKENS.frame.bronzeHi);
    ctx.textAlign = "left";
    ctx.font = '14px "VT323", monospace';
    ctx.fillStyle = PA1_THEME_TOKENS.frame.prismGold;
    ctx.fillText("Thánh Kiếm Sao Rơi +7", 292, 26);
    ctx.font = '600 9.5px "Be Vietnam Pro", sans-serif';
    ctx.fillStyle = PA1_THEME_TOKENS.frame.prismCyan;
    ctx.fillText("CÔNG +68 (▲+18) · CHÍ MẠNG +15%", 292, 44);
    ctx.fillStyle = PA1_THEME_TOKENS.text.dim;
    ctx.fillText("Sao Rơi Phán Quyết · Hệ Lăng Kính", 292, 58);
    ctx.fillStyle = PA1_THEME_TOKENS.text.muted;
    ctx.fillText("Phân rã: +23 Mảnh LK · 544G", 292, 74);

    // Bottom-center 5-Slot PA-A Skill Bar
    const barW = 166;
    const barX = Math.round((480 - barW) / 2);
    const barY = 224;
    drawPa1PixelBox(ctx, barX, barY, barW, 38);
    CANVAS_SKILL_ICONS.forEach((slot, idx) => {
      const sx = barX + 6 + idx * 31;
      const sy = barY + 4;
      const isActive = idx === 2 && !host.reducedMotion && (Math.floor(elapsed * 2) & 1) === 0;
      ctx.fillStyle = isActive ? PA1_THEME_TOKENS.frame.prismGold : PA1_THEME_TOKENS.frame.bronzeMid;
      ctx.fillRect(sx, sy, 26, 30);
      ctx.fillStyle = PA1_THEME_TOKENS.surface.woodDark;
      ctx.fillRect(sx + 1, sy + 1, 24, 28);
      ctx.fillStyle = PA1_THEME_TOKENS.surface.bgDeep;
      ctx.fillRect(sx + 1, sy + 1, 24, 8);
      ctx.fillStyle = PA1_THEME_TOKENS.frame.prismGold;
      ctx.font = '9px "VT323", monospace';
      ctx.textAlign = "left";
      ctx.fillText(slot.cap, sx + 3, sy);
      drawCodixelIcon(ctx, slot.key, sx + 5, sy + 11, 16);
    });

    // Optional Mobile Touch preview overlay on bottom-right of canvas
    if (sharedTouchMode) {
      drawPa1PixelBox(ctx, 434, 218, 38, 38, PA1_THEME_TOKENS.frame.prismCyan);
      ctx.textAlign = "center";
      ctx.font = '11px "VT323", monospace';
      ctx.fillStyle = PA1_THEME_TOKENS.frame.prismGold;
      ctx.fillText("88x88", 453, 232);
    }
  },
};

export default plugin;
