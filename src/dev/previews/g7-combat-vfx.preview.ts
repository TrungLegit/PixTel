import { drawPaperDollHero } from "../../graphics/paperDoll";
import { getClassShowcaseEquipment } from "../../graphics/pixelfxHeroModels";
import { sprites } from "../../graphics/pixelSprites";
import {
  G7CombatProtoController,
  G7_STRIKE_PRESETS,
  type G7DamageTextKind,
  type G7StatusKind,
  type G7StrikeWeight,
} from "../../vfx/combat/g7CombatProto";
import { vnCanvasFont } from "../../vfx/vnCanvasFont";
import type { DevPreviewPlugin, DevWorkbenchHost } from "../previewTypes";

const VIEW_W = 480;
const VIEW_H = 270;

const ctrl = new G7CombatProtoController();
let compareMode = true;
let statEl: HTMLElement | null = null;
let lastStatUpdate = 0;

function drawMiniBadge(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) {
  const m = vnCanvasFont.measure(text, "mini", 1);
  const w = m.width + 8;
  const rx = Math.round(x - w / 2);
  ctx.fillStyle = "rgba(8, 10, 20, 0.85)";
  ctx.fillRect(rx, y, w, 11);
  vnCanvasFont.draw(ctx, text, rx + 4, y + 2, { font: "mini", color, outline: "#100c18" });
}

function syncStats(host: DevWorkbenchHost) {
  if (!statEl) return;
  const st = ctrl.getStats(host.qualityTier);
  statEl.innerHTML =
    `Quality: <strong>${host.qualityTier.toUpperCase()}</strong> · Active Sparks: <strong>${st.activeParticles}</strong> · ` +
    `Ally P3: <strong>${st.allyActiveCount}/${st.budgetCap}</strong> · ` +
    `Coalesced: <strong>${st.coalescedCount}</strong> · Culled: <strong>${st.culledCount}</strong> · ` +
    `Mode: <strong>${ctrl.coopConnected ? "CO-OP (No World Pause)" : "SOLO (World Hitstop)"}</strong>`;
}

export const plugin: DevPreviewPlugin = {
  id: "g7-combat-vfx",
  phase: "G7 · Combat VFX & Co-op Throttle (Prototype)",
  title: "G7 Vertical Slice: Hitstop, 7 Kiểu Số Bay Tiếng Việt & Giản Lược Co-op 4P",
  description:
    "Số sát thương 7 kiểu có dấu tiếng Việt, Hitstop (Solo vs Co-op Micro-Freeze), 2-phase Hit Flash, 4 Trạng thái, Lên Cấp / Hồi Sinh & Giản lược 4 Người Co-op.",
  order: 40,

  mount(container, host) {
    container.innerHTML = `
      <div class="dvw-card">
        <div class="dvw-card-title">1. Lực Đánh (Hitstop / Shake / Hit Flash) & Chế Độ Mạng</div>
        <div class="dvw-row">
          ${(Object.keys(G7_STRIKE_PRESETS) as G7StrikeWeight[])
            .map((w) => `<button class="dvw-btn" data-weight="${w}">${G7_STRIKE_PRESETS[w].label}</button>`)
            .join("")}
          <button class="dvw-btn ${ctrl.coopConnected ? "active" : ""}" id="g7-coop-mode">
            Chế độ: ${ctrl.coopConnected ? "Co-op (Micro-Freeze)" : "Solo (World Hitstop)"}
          </button>
          <button class="dvw-btn ${compareMode ? "active" : ""}" id="g7-cmp">So sánh Trước/Sau</button>
        </div>
      </div>
      <div class="dvw-card">
        <div class="dvw-card-title">2. 7 Kiểu Số Bay & Trạng Thái / Sự Kiện Lớn</div>
        <div class="dvw-row">
          ${(["normal", "crit", "weakness", "heal", "dodge", "immune", "shield_break"] as G7DamageTextKind[])
            .map((k) => `<button class="dvw-btn" data-dmg="${k}">${k}</button>`)
            .join("")}
        </div>
        <div class="dvw-row">
          ${(["poison", "stun", "slow", "buff"] as G7StatusKind[])
            .map(
              (s) =>
                `<button class="dvw-btn ${ctrl.activeStatuses.has(s) ? "active" : ""}" data-st="${s}">Status: ${s}</button>`
            )
            .join("")}
          <button class="dvw-btn gold" id="g7-lvl">✦ Lên Cấp</button>
          <button class="dvw-btn" id="g7-rev">✦ Hồi Sinh</button>
        </div>
      </div>
      <div class="dvw-card">
        <div class="dvw-card-title">3. Giả Lập 4 Người Co-op (Spatial Coalescing + Ally P3 Cap)</div>
        <div class="dvw-row">
          <button class="dvw-btn gold" id="g7-4p">⚡ Kích Hoạt 4P Co-op Ult Burst</button>
          <button class="dvw-btn" id="g7-reset-stat">Reset Bộ Đếm</button>
        </div>
        <div class="dvw-stat" id="g7-stat"></div>
      </div>
    `;
    statEl = container.querySelector("#g7-stat");
    syncStats(host);
    const tx = () => (compareMode ? 350 : 250);
    const redraw = () => host.requestRedraw?.();

    container.querySelectorAll<HTMLButtonElement>("[data-weight]").forEach((btn) => {
      btn.onclick = () => {
        ctrl.triggerStrike(btn.dataset.weight as G7StrikeWeight, tx(), 162, host.qualityTier);
        syncStats(host);
        redraw();
      };
    });

    container.querySelector("#g7-coop-mode")?.addEventListener("click", (e) => {
      ctrl.coopConnected = !ctrl.coopConnected;
      (e.currentTarget as HTMLElement).textContent = `Chế độ: ${
        ctrl.coopConnected ? "Co-op (Micro-Freeze)" : "Solo (World Hitstop)"
      }`;
      (e.currentTarget as HTMLElement).classList.toggle("active", ctrl.coopConnected);
      syncStats(host);
      redraw();
    });

    container.querySelector("#g7-cmp")?.addEventListener("click", (e) => {
      compareMode = !compareMode;
      (e.currentTarget as HTMLElement).classList.toggle("active", compareMode);
      redraw();
    });

    container.querySelectorAll<HTMLButtonElement>("[data-dmg]").forEach((btn) => {
      btn.onclick = () => {
        ctrl.spawnDamageStyle(btn.dataset.dmg as G7DamageTextKind, tx(), 140);
        syncStats(host);
        redraw();
      };
    });

    container.querySelectorAll<HTMLButtonElement>("[data-st]").forEach((btn) => {
      btn.onclick = () => {
        const s = btn.dataset.st as G7StatusKind;
        if (ctrl.activeStatuses.has(s)) ctrl.activeStatuses.delete(s);
        else ctrl.activeStatuses.add(s);
        btn.classList.toggle("active", ctrl.activeStatuses.has(s));
        redraw();
      };
    });

    container.querySelector("#g7-lvl")?.addEventListener("click", () => {
      ctrl.triggerMilestone("level_up", tx(), 162, host.qualityTier);
      syncStats(host);
      redraw();
    });

    container.querySelector("#g7-rev")?.addEventListener("click", () => {
      ctrl.triggerMilestone("revive", tx(), 162, host.qualityTier);
      syncStats(host);
      redraw();
    });

    container.querySelector("#g7-4p")?.addEventListener("click", () => {
      ctrl.triggerFourPlayerCoopBurst(tx(), 162, host.qualityTier);
      syncStats(host);
      redraw();
    });

    container.querySelector("#g7-reset-stat")?.addEventListener("click", () => {
      ctrl.culledCount = 0;
      ctrl.coalescedCount = 0;
      ctrl.particles.length = 0;
      ctrl.texts.length = 0;
      syncStats(host);
      redraw();
    });

    // Seed an initial showcase hit so the screenshot/first open shows rich action immediately
    ctrl.triggerFourPlayerCoopBurst(350, 162, host.qualityTier);
    ctrl.spawnDamageStyle("shield_break", 350, 118);

    return () => {
      statEl = null;
    };
  },

  renderCanvas(ctx, dt, elapsed, host: DevWorkbenchHost) {
    ctrl.update(dt);
    if (elapsed - lastStatUpdate > 0.14) {
      lastStatUpdate = elapsed;
      syncStats(host);
    }

    const shake = host.screenShake ? ctrl.juice.getShakeOffset() : { x: 0, y: 0 };
    ctx.save();
    ctx.translate(shake.x, shake.y);
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = host.restoredZone ? "#121a2d" : "#161722";
    ctx.fillRect(-8, -8, VIEW_W + 16, VIEW_H + 16);

    const g0Target = sprites.getEnemy("quartz_knight", Math.floor(elapsed * 4) & 1);
    if (compareMode) {
      ctx.fillStyle = "#2b3252";
      ctx.fillRect(240, 26, 1, VIEW_H - 46);
      drawMiniBadge(ctx, "TRƯỚC (G0 · KHÔNG THROTTLE)", 120, 14, "#cbd5e1");
      drawMiniBadge(ctx, "SAU (G7 JUICE + CO-OP THROTTLE)", 360, 14, "#5ef2ff");

      // Legacy flat overlapping damage numbers on left
      ctx.drawImage(g0Target.right, 112, 144, 32, 32);
      ctx.fillStyle = "#ffe066";
      ctx.font = "bold 9px monospace";
      ctx.fillText("-120", 112, 134);
      ctx.fillText("-120", 115, 132);
      ctx.fillText("-120", 110, 136);
      drawMiniBadge(ctx, "CHỮ CHỒNG CHÉO / SPAM PARTICLE", 120, 200, "#ff6678");
    }

    const heroX = compareMode ? 286 : 168;
    const tgtX = compareMode ? 350 : 250;
    const tgtY = 166;
    const tgtFrozen = ctrl.juice.getTargetMicroFreezeSec("proto_target") > 0;
    const flashWhite = ctrl.targetHitFlash > 0.05 && !host.reducedFlash;

    // Local hero
    drawPaperDollHero(ctx, {
      classId: "prism_knight",
      equipment: getClassShowcaseEquipment("prism_knight"),
      x: heroX,
      y: tgtY,
      scale: 1,
      walkFrame: Math.floor(elapsed * 5) % 4,
      facing: 1,
      facingDir: "right",
      animState: "attack",
      attackKind: "cleave",
      attackProgress: (elapsed * 1.3) % 1,
      time: elapsed,
    });

    // Target sprite with 2-phase hit flash & Co-op micro-freeze jitter
    const jx = tgtFrozen && !host.reducedMotion ? ((Math.floor(elapsed * 55) & 1) === 0 ? -1 : 1) : 0;
    ctx.drawImage(flashWhite ? g0Target.whiteRight : g0Target.right, tgtX - 18 + jx, tgtY - 36, 36, 36);
    ctrl.renderTargetStatuses(ctx, tgtX, tgtY, elapsed, host.reducedMotion);
    ctrl.renderFx(ctx, host.qualityTier, host.reducedFlash);

    const stats = ctrl.getStats(host.qualityTier);
    vnCanvasFont.draw(
      ctx,
      `G7 PROTO · ${host.qualityTier.toUpperCase()} · ALLY:${stats.allyActiveCount}/${stats.budgetCap} · COALESCE:${stats.coalescedCount} · CULLED:${stats.culledCount}`,
      14,
      VIEW_H - 16,
      { font: "mini", color: "#edf2ff", outline: "#100c18" }
    );
    ctx.restore();
  },
};

export default plugin;
