import { BOSS_ANIM_CLIPS, type BossAnimClipId } from "../../graphics/animData";
import {
  G5BossProtoController,
  G5_ACTOR_META,
  G5_TELEGRAPH_TIERS,
  type G5ProtoActorId,
  type G5TelegraphShape,
  type G5TelegraphTier,
} from "../../graphics/enemies/g5BossProto";
import { sprites } from "../../graphics/pixelSprites";
import { vnCanvasFont } from "../../vfx/vnCanvasFont";
import type { DevPreviewPlugin, DevWorkbenchHost } from "../previewTypes";

const VIEW_W = 480;
const VIEW_H = 270;

const BOSS_CLIP_LIST: readonly BossAnimClipId[] = [
  "idle",
  "move",
  "windup",
  "attack",
  "counter_windup",
  "hurt",
  "death",
  "boss_intro",
  "phase_shift",
  "signature",
];

const SHAPES: readonly G5TelegraphShape[] = ["circle", "ring", "line", "cone", "cross"];

const ctrl = new G5BossProtoController();
let compareMode = true;
let showHitbox = true;
let activeTier: G5TelegraphTier = "t3_boss";
let activeShape: G5TelegraphShape = "cross";
let statusEl: HTMLElement | null = null;
let lastUiTick = 0;

function drawMiniTag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, col: string) {
  const m = vnCanvasFont.measure(text, "mini", 1);
  const w = m.width + 8;
  const rx = Math.round(x - w / 2);
  ctx.fillStyle = "rgba(8, 10, 20, 0.85)";
  ctx.fillRect(rx, y, w, 11);
  vnCanvasFont.draw(ctx, text, rx + 4, y + 2, {
    font: "mini",
    color: col,
    outline: "#100c18",
  });
}

function updateStatPanel() {
  if (!statusEl) return;
  const fsm = ctrl.actorId === "boss_the_eraser" ? ctrl.bossFsm : ctrl.eliteFsm;
  const tierSpec = G5_TELEGRAPH_TIERS.find((t) => t.id === activeTier) ?? G5_TELEGRAPH_TIERS[2];
  statusEl.innerHTML =
    `Actor: <strong>${G5_ACTOR_META[ctrl.actorId].id}</strong> (Hitbox R=<strong>${G5_ACTOR_META[ctrl.actorId].hitboxRadius}px</strong>) · ` +
    `FSM: <strong>${fsm.currentClipId}</strong> [${fsm.phase}] · HP: <strong>${ctrl.hp}/${ctrl.maxHp}</strong> · ` +
    `Khiên Sắc: <strong>${ctrl.shield}/${ctrl.maxShield}</strong><br>` +
    `Telegraph: <strong>${activeShape}</strong> (${tierSpec.durationMs}ms) · Event: <strong>${ctrl.lastEventLabel}</strong>`;
}

export const plugin: DevPreviewPlugin = {
  id: "g5-mobs-bosses",
  phase: "G5 · Boss & Quái (Prototype)",
  title: "G5 Vertical Slice: World Boss & Elite Counter + 4-Tier Telegraph",
  description:
    "01 Boss (The Eraser) + 01 Tinh Anh (Quartz Knight) đi kèm trọn bộ FSM (idle..signature/counter), Phase 2 Cuồng Nộ, Khiên Sắc & 5 hình dạng Telegraph 320–1450ms.",
  order: 35,

  mount(container, host) {
    container.innerHTML = `
      <div class="dvw-card">
        <div class="dvw-card-title">1. Đối Tượng Prototype & Chế Độ</div>
        <div class="dvw-row">
          <button class="dvw-btn ${ctrl.actorId === "boss_the_eraser" ? "active" : ""}" data-actor="boss_the_eraser">Boss: The Eraser</button>
          <button class="dvw-btn ${ctrl.actorId === "quartz_knight" ? "active" : ""}" data-actor="quartz_knight">Tinh Anh: Quartz Knight</button>
          <button class="dvw-btn ${compareMode ? "active" : ""}" id="g5-cmp">So sánh Trước/Sau</button>
          <button class="dvw-btn ${showHitbox ? "active" : ""}" id="g5-hb">Hitbox Đúng Chuẩn</button>
          <button class="dvw-btn gold" id="g5-hit">Đánh Trúng / Phá Khiên</button>
        </div>
      </div>
      <div class="dvw-card">
        <div class="dvw-card-title">2. Animation State Machine (${BOSS_CLIP_LIST.length} Clips · Model + Anim đồng bộ)</div>
        <div class="dvw-row" id="g5-clips">
          ${BOSS_CLIP_LIST.map((cid) => `<button class="dvw-btn" data-clip="${cid}">${cid}</button>`).join("")}
        </div>
      </div>
      <div class="dvw-card">
        <div class="dvw-card-title">3. Chuẩn Telegraph 4 Cấp (320–1450ms) × 5 Hình Dạng</div>
        <div class="dvw-row">
          ${G5_TELEGRAPH_TIERS.map(
            (t) =>
              `<button class="dvw-btn ${activeTier === t.id ? "active" : ""}" data-tier="${t.id}">${t.durationMs}ms</button>`
          ).join("")}
          ${SHAPES.map(
            (sh) => `<button class="dvw-btn ${activeShape === sh ? "active" : ""}" data-shape="${sh}">${sh}</button>`
          ).join("")}
        </div>
        <div class="dvw-stat" id="g5-stat"></div>
      </div>
    `;
    statusEl = container.querySelector("#g5-stat");
    updateStatPanel();

    const redraw = () => host.requestRedraw?.();

    container.querySelectorAll<HTMLButtonElement>("[data-actor]").forEach((btn) => {
      btn.onclick = () => {
        ctrl.selectActor(btn.dataset.actor as G5ProtoActorId);
        container.querySelectorAll("[data-actor]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        updateStatPanel();
        redraw();
      };
    });

    container.querySelector("#g5-cmp")?.addEventListener("click", (e) => {
      compareMode = !compareMode;
      (e.currentTarget as HTMLElement).classList.toggle("active", compareMode);
      redraw();
    });

    container.querySelector("#g5-hb")?.addEventListener("click", (e) => {
      showHitbox = !showHitbox;
      (e.currentTarget as HTMLElement).classList.toggle("active", showHitbox);
      redraw();
    });

    container.querySelector("#g5-hit")?.addEventListener("click", () => {
      ctrl.applyHit();
      updateStatPanel();
      redraw();
    });

    container.querySelectorAll<HTMLButtonElement>("[data-clip]").forEach((btn) => {
      btn.onclick = () => {
        const cid = btn.dataset.clip as BossAnimClipId;
        ctrl.triggerClip(cid, activeShape, activeTier);
        updateStatPanel();
        redraw();
      };
    });

    container.querySelectorAll<HTMLButtonElement>("[data-tier]").forEach((btn) => {
      btn.onclick = () => {
        activeTier = btn.dataset.tier as G5TelegraphTier;
        container.querySelectorAll("[data-tier]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        ctrl.triggerClip(ctrl.actorId === "boss_the_eraser" ? "signature" : "counter_windup", activeShape, activeTier);
        updateStatPanel();
        redraw();
      };
    });

    container.querySelectorAll<HTMLButtonElement>("[data-shape]").forEach((btn) => {
      btn.onclick = () => {
        activeShape = btn.dataset.shape as G5TelegraphShape;
        container.querySelectorAll("[data-shape]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        ctrl.triggerClip("windup", activeShape, activeTier);
        updateStatPanel();
        redraw();
      };
    });

    return () => {
      statusEl = null;
    };
  },

  renderCanvas(ctx, dt, elapsed, host: DevWorkbenchHost) {
    ctrl.update(dt);
    if (elapsed - lastUiTick > 0.12) {
      lastUiTick = elapsed;
      updateStatPanel();
    }

    ctx.imageSmoothingEnabled = false;
    // Ruinous Void Arena backdrop
    ctx.fillStyle = host.restoredZone ? "#13172b" : "#181922";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Subtle stone tiles
    ctx.fillStyle = "rgba(255,255,255,0.03)";
    for (let x = 0; x < VIEW_W; x += 16) ctx.fillRect(x, 0, 1, VIEW_H);
    for (let y = 0; y < VIEW_H; y += 16) ctx.fillRect(0, y, VIEW_W, 1);

    if (compareMode) {
      // Divider
      ctx.fillStyle = "#2b3252";
      ctx.fillRect(Math.floor(VIEW_W / 2), 26, 1, VIEW_H - 46);
      drawMiniTag(ctx, "TRƯỚC (G0 · TĨNH 2 FRAME)", 120, 14, "#cbd5e1");
      drawMiniTag(ctx, "SAU (G5 PROTOTYPE · PA-A/C + TELEGRAPH)", 360, 14, "#ffe066");

      // Legacy 2-frame G0 enemy on left
      const g0Frame = Math.floor(elapsed * 4) & 1;
      const g0Sp = sprites.getEnemy(ctrl.actorId, g0Frame);
      const scale = ctrl.actorId === "boss_the_eraser" ? 2 : 2;
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      ctx.fillRect(102, 166, 36, 5);
      ctx.drawImage(
        g0Sp.right,
        120 - Math.round((g0Sp.w * scale) / 2),
        168 - g0Sp.h * scale,
        g0Sp.w * scale,
        g0Sp.h * scale
      );
      if (showHitbox) {
        const r = G5_ACTOR_META[ctrl.actorId].hitboxRadius * scale;
        ctx.save();
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(120, 152, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      drawMiniTag(ctx, "KHÔNG TELEGRAPH / KHÔNG PHASE SEAL", 120, 198, "#ff6678");

      // G5 Prototype on right
      if (ctrl.activeTelegraph) {
        ctrl.drawTelegraph(ctx, ctrl.activeTelegraph, host.reducedFlash, host.qualityTier);
      }
      ctrl.renderActor(ctx, 356, 176, 1.5, {
        elapsed,
        showHitbox,
        quality: host.qualityTier,
        reducedFlash: host.reducedFlash,
        reducedMotion: host.reducedMotion,
      });
      ctrl.drawBossHudBar(ctx, 260, 32, 200);
    } else {
      if (ctrl.activeTelegraph) {
        ctrl.drawTelegraph(ctx, { ...ctrl.activeTelegraph, x: 240, y: 170 }, host.reducedFlash, host.qualityTier);
      }
      ctrl.renderActor(ctx, 240, 176, 2, {
        elapsed,
        showHitbox,
        quality: host.qualityTier,
        reducedFlash: host.reducedFlash,
        reducedMotion: host.reducedMotion,
      });
      ctrl.drawBossHudBar(ctx, 110, 16, 260);
    }

    const fsm = ctrl.actorId === "boss_the_eraser" ? ctrl.bossFsm : ctrl.eliteFsm;
    const footText = `G5 PROTO · ${ctrl.actorId.toUpperCase()} · ${fsm.currentClipId.toUpperCase()} [${fsm.phase}] · R=${G5_ACTOR_META[ctrl.actorId].hitboxRadius}PX`;
    vnCanvasFont.draw(ctx, footText, 14, VIEW_H - 16, {
      font: "mini",
      color: "#edf2ff",
      outline: "#100c18",
    });
  },
};

export default plugin;
