import type { DevPreviewPlugin, DevWorkbenchHost } from "../previewTypes";
import type { EquipSlot, ItemInstance } from "../../data/types";
import { ITEMS, RARITY_INFO } from "../../data/items";
import { drawPaperDollHero, type HeroAnimState } from "../../graphics/paperDoll";
import { sprites } from "../../graphics/pixelSprites";
import {
  HERO_4_DIRECTIONS,
  PRISM_KNIGHT_EQUIPMENT_PRESETS,
  PRISM_KNIGHT_HITBOX_RADIUS,
  PRISM_KNIGHT_STATE_IDS,
  PRISM_KNIGHT_STATE_META,
  PrismKnightSliceController,
  buildPrismKnightEquipment,
  getPrismKnightCacheSize,
  type PrismKnightEnhanceTier,
  type PrismKnightEquipPresetId,
  type PrismKnightStateId,
} from "../../graphics/heroes/prismKnightSlice";
import type { HeroFacingDir } from "../../graphics/paperDoll";
import { vnCanvasFont } from "../../vfx/vnCanvasFont";

const VIEW_W = 480;
const VIEW_H = 270;

const SLOT_CHOICES: Readonly<Record<EquipSlot, readonly { id: string | null; label: string }[]>> = {
  helmet: [
    { id: null, label: "Không mũ" },
    { id: "hlm_meadow_crest", label: "Mũ Đồng Cỏ (T2)" },
    { id: "hlm_quartz_visor", label: "Mũ Thạch Anh (T3)" },
    { id: "hlm_amber_crown", label: "Vương Miện Hổ Phách (T4)" },
    { id: "hlm_prism_halo", label: "Hào Quang Lăng Kính (T5)" },
  ],
  armor: [
    { id: null, label: "Áo vải tân thủ" },
    { id: "arm_meadow_mail", label: "Giáp Đồng Cỏ (T2)" },
    { id: "arm_quartz_plate", label: "Giáp Thạch Anh (T3)" },
    { id: "arm_amber_aegis", label: "Khiên Giáp Hổ Phách (T4)" },
    { id: "arm_prism_mantle", label: "Áo Choàng Lăng Kính (T5)" },
  ],
  weapon: [
    { id: null, label: "Tay không" },
    { id: "wpn_meadow_edge", label: "Kiếm Đồng Cỏ (T2)" },
    { id: "wpn_quartz_reaver", label: "Đại Kiếm Thạch Anh (T3)" },
    { id: "wpn_prism_halberd", label: "Kích Lăng Kính (T3)" },
    { id: "wpn_chroma_sovereign", label: "Thánh Kiếm Cầu Vồng (T5)" },
  ],
  boots: [
    { id: null, label: "Giày tân thủ" },
    { id: "bts_meadow_strider", label: "Giày Đồng Cỏ (T2)" },
    { id: "bts_quartz_greaves", label: "Ủng Thạch Anh (T3)" },
    { id: "bts_amber_treads", label: "Ủng Hổ Phách (T4)" },
    { id: "bts_void_walkers", label: "Giày Bước Hư Vô (T5)" },
  ],
  accessory: [
    { id: null, label: "Không phụ kiện" },
    { id: "rng_breeze", label: "Nhẫn Gió Nhẹ (Ring)" },
    { id: "rng_quartz_eye", label: "Nhẫn Mắt Thạch Anh (Ring)" },
    { id: "chp_prism_core", label: "Lõi Chip Lăng Kính (Chip)" },
    { id: "rng_spectrum", label: "Vòng Quang Phổ (Halo)" },
    { id: "acc_grimoire_arcane", label: "Cổ Thư Bí Thuật (Book)" },
  ],
};

function mapStateToG0Legacy(state: PrismKnightStateId): HeroAnimState {
  switch (state) {
    case "walk":
    case "sprint":
      return "run";
    case "attack":
    case "skill_e":
    case "ult_q":
      return "attack";
    case "charge":
      return "charge";
    case "dash":
      return "dash";
    default:
      return "idle";
  }
}

function drawCampfireProp(ctx: CanvasRenderingContext2D, x: number, y: number, elapsed: number, bleached: boolean) {
  const px = Math.round(x);
  const py = Math.round(y);
  // Ground shadow & charred stone ring
  ctx.fillStyle = "rgba(8, 10, 20, 0.4)";
  ctx.fillRect(px - 7, py - 1, 14, 4);
  ctx.fillStyle = "#3f4458";
  ctx.fillRect(px - 5, py - 2, 10, 3);
  ctx.fillStyle = "#5a3820";
  ctx.fillRect(px - 4, py - 3, 8, 2);
  if (bleached) {
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(px - 2, py - 5, 4, 2);
    return;
  }
  const f = Math.floor(elapsed * 8) & 1;
  ctx.fillStyle = "#ff5533";
  ctx.fillRect(px - 3, py - 6 - f, 6, 4 + f);
  ctx.fillStyle = "#ffe066";
  ctx.fillRect(px - 2, py - 7 + f, 4, 4);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(px - 1, py - 5, 2, 2);
}

function drawMiniBadge(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  topY: number,
  color = "#edf2ff",
  bg = "rgba(8, 10, 20, 0.86)"
) {
  const m = vnCanvasFont.measure(text, "mini", 1);
  const bx = Math.round(cx - m.width / 2 - 4);
  const by = Math.round(topY);
  ctx.fillStyle = bg;
  ctx.fillRect(bx, by, m.width + 8, 9);
  vnCanvasFont.draw(ctx, text, Math.round(cx), by + 2, {
    font: "mini",
    color,
    outline: "#100c18",
    scale: 1,
    align: "center",
  });
}

// =========================================================================
// PLUGIN STATE
// =========================================================================

const controller = new PrismKnightSliceController("quartz_t3", 5);
let activeState: PrismKnightStateId = "idle";
let activeDir: HeroFacingDir = "down";
let activePreset: PrismKnightEquipPresetId = "quartz_t3";
let activeEnhance: PrismKnightEnhanceTier = 5;
let slotOverrides: Partial<Record<EquipSlot, string | null>> = {};

let autoCycle = false;
let autoCycleTimer = 0;
let autoCycleIdx = 0;
let showAllDirs = false;
let compareG0 = true;
let localShowHitbox = true;
let lastHitUiSeq = -1;
let warmedOnce = false;

function rebuildEquipment() {
  const eq = buildPrismKnightEquipment(activePreset, activeEnhance, slotOverrides);
  controller.setEquipment(eq, activeEnhance);
  controller.warmup([activeDir]);
}

function selectState(nextState: PrismKnightStateId, host?: DevWorkbenchHost) {
  activeState = nextState;
  controller.setState(nextState, true);
  host?.requestRedraw?.();
}

export const plugin: DevPreviewPlugin = {
  id: "g4-entities-prism-knight",
  phase: "G4",
  title: "G4 Prism Knight (12 States)",
  description:
    "Prototype Vertical Slice lớp Prism Knight: đủ 12 trạng thái Animation theo AnimStateMachine (0 GC), 4 hướng down/up/left/right, 5 ô Paper-Doll (gồm accessory), bậc +0/+5/+10, hitbox 5.5px & đối chiếu G0 vs G4.",
  order: 20,

  mount(container: HTMLElement, host: DevWorkbenchHost) {
    let mounted = true;
    if (!warmedOnce) {
      controller.warmup(HERO_4_DIRECTIONS);
      warmedOnce = true;
    }

    const renderPanel = () => {
      if (!mounted) return;
      const snap = controller.fsm.getSnapshot();
      const meta = PRISM_KNIGHT_STATE_META[activeState];
      const eq = controller.equipment;
      const ev = controller.lastEvent;

      container.innerHTML = `
        <div class="dvw-card">
          <div class="dvw-card-title">1. Trạng Thái Animation (12 States · HERO_ANIM_CLIPS)</div>
          <div class="dvw-row" style="margin-bottom:6px">
            <button class="dvw-btn ${autoCycle ? "good" : ""}" id="g4p-autocycle">
              ${autoCycle ? "⟳ Auto Cycle: ON" : "⟳ Auto Cycle (12 States)"}
            </button>
            <button class="dvw-btn ${compareG0 ? "active" : ""}" id="g4p-cmp-g0">
              ${compareG0 ? "⇄ So sánh G0 vs G4: ON" : "⇄ So sánh G0 vs G4"}
            </button>
            <button class="dvw-btn ${showAllDirs ? "active" : ""}" id="g4p-all-dirs">
              ${showAllDirs ? "✥ Hiện đủ 4 hướng: ON" : "✥ Hiện 4 hướng"}
            </button>
            <button class="dvw-btn ${localShowHitbox ? "gold" : ""}" id="g4p-hitbox">
              ◎ Hitbox 5.5px: ${localShowHitbox ? "ON" : "OFF"}
            </button>
            <button class="dvw-btn warn" id="g4p-freeze" title="Mô phỏng Co-op Visual Target Micro-Freeze không đóng băng dt">
              ❄ Micro-Freeze 80ms
            </button>
          </div>
          <div class="dvw-row">
            ${PRISM_KNIGHT_STATE_IDS.map((st) => {
              const m = PRISM_KNIGHT_STATE_META[st];
              const isActive = activeState === st;
              return `<button class="dvw-btn ${isActive ? "active" : m.isNewInG4 ? "gold" : ""}" data-g4-st="${st}">
                ${m.label}${m.isNewInG4 ? " ★" : ""}
              </button>`;
            }).join("")}
          </div>
          <div class="dvw-stat" id="g4p-fsm-bar" style="margin-top:6px; white-space:normal">
            Clip: <strong>${snap.currentClipId}</strong> · Frame: <strong>${snap.frameIndex}</strong> ·
            Phase: <strong>${snap.phase}</strong> · Squash: <strong>${snap.squashX.toFixed(2)}×${snap.squashY.toFixed(2)}</strong> ·
            Last Event: <strong style="color:${controller.hitFramePulseActive ? "#ffe066" : "#4be8ff"}">${ev.kind}(${ev.tag})</strong>
            ${snap.frozen ? ` · <strong style="color:#5ef2ff">FROZEN</strong>` : ""}
          </div>
          <div class="dvw-drawer-desc" style="margin-top:4px">
            <strong>${meta.vnLabel}</strong> — ${meta.timingSummary} · ${meta.eventSummary}
          </div>
        </div>

        <div class="dvw-card">
          <div class="dvw-card-title">2. Hướng Nhìn (4 Directions) & Cường Hóa (+0 / +5 / +10)</div>
          <div class="dvw-row" style="margin-bottom:6px">
            ${HERO_4_DIRECTIONS.map(
              (d) =>
                `<button class="dvw-btn ${activeDir === d ? "active" : ""}" data-g4-dir="${d}">${d.toUpperCase()}</button>`
            ).join("")}
            <span class="dvw-tabs-sep" aria-hidden="true"></span>
            ${([0, 5, 10] as const)
              .map(
                (tier) =>
                  `<button class="dvw-btn ${activeEnhance === tier ? "gold" : ""}" data-g4-enh="${tier}">+${tier} (PA-C)</button>`
              )
              .join("")}
          </div>
          <div class="dvw-stat">
            Cache Baked Frames: <strong>${getPrismKnightCacheSize()}</strong> ·
            Afterimages (PA-B): <strong>${controller.afterimageActiveCount}</strong> ·
            Hitbox Invariant: <strong>r = ${PRISM_KNIGHT_HITBOX_RADIUS} px</strong>
          </div>
        </div>

        <div class="dvw-card">
          <div class="dvw-card-title">3. 5 Ô Paper-Doll (Gồm Accessory!)</div>
          <div class="dvw-row" style="margin-bottom:6px">
            ${(Object.keys(PRISM_KNIGHT_EQUIPMENT_PRESETS) as PrismKnightEquipPresetId[])
              .map(
                (pid) =>
                  `<button class="dvw-btn ${activePreset === pid ? "active" : ""}" data-g4-pre="${pid}">${PRISM_KNIGHT_EQUIPMENT_PRESETS[pid].label}</button>`
              )
              .join("")}
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px">
            ${(["helmet", "armor", "weapon", "boots", "accessory"] as const)
              .map((slot) => {
                const curId = eq[slot]?.defId ?? "";
                const curDef = curId ? ITEMS[curId] : undefined;
                const rarCol = curDef ? RARITY_INFO[curDef.rarity].color : "#9aa7cc";
                return `
                  <label style="display:flex; flex-direction:column; gap:2px; font-size:11px; color:#aab4cf">
                    <span>${slot.toUpperCase()}: <strong style="color:${rarCol}">${curDef?.name ?? "Trống"}</strong></span>
                    <select data-g4-slot="${slot}" style="background:#0d101c; color:#edf2ff; border:1px solid #303a5e; padding:3px 5px; border-radius:3px; font-size:11.5px">
                      ${SLOT_CHOICES[slot]
                        .map(
                          (ch) =>
                            `<option value="${ch.id ?? "__none__"}" ${(curId || "__none__") === (ch.id ?? "__none__") ? "selected" : ""}>${ch.label}</option>`
                        )
                        .join("")}
                    </select>
                  </label>
                `;
              })
              .join("")}
          </div>
        </div>
      `;

      container.querySelector("#g4p-autocycle")?.addEventListener("click", () => {
        autoCycle = !autoCycle;
        autoCycleTimer = 0;
        if (autoCycle) {
          autoCycleIdx = PRISM_KNIGHT_STATE_IDS.indexOf(activeState);
          if (autoCycleIdx < 0) autoCycleIdx = 0;
        }
        renderPanel();
        host.requestRedraw?.();
      });

      container.querySelector("#g4p-cmp-g0")?.addEventListener("click", () => {
        compareG0 = !compareG0;
        if (compareG0) showAllDirs = false;
        renderPanel();
        host.requestRedraw?.();
      });

      container.querySelector("#g4p-all-dirs")?.addEventListener("click", () => {
        showAllDirs = !showAllDirs;
        if (showAllDirs) compareG0 = false;
        renderPanel();
        host.requestRedraw?.();
      });

      container.querySelector("#g4p-hitbox")?.addEventListener("click", () => {
        localShowHitbox = !localShowHitbox;
        renderPanel();
        host.requestRedraw?.();
      });

      container.querySelector("#g4p-freeze")?.addEventListener("click", () => {
        controller.applyTargetMicroFreeze(80);
        host.setStatusNote?.("G4: Đã kích hoạt Co-op Target Micro-Freeze 80ms trên Prism Knight.");
        renderPanel();
        host.requestRedraw?.();
      });

      container.querySelectorAll<HTMLButtonElement>("[data-g4-st]").forEach((btn) => {
        btn.addEventListener("click", () => {
          autoCycle = false;
          selectState(btn.dataset.g4St as PrismKnightStateId, host);
          renderPanel();
        });
      });

      container.querySelectorAll<HTMLButtonElement>("[data-g4-dir]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeDir = btn.dataset.g4Dir as HeroFacingDir;
          controller.setDirection(activeDir);
          controller.warmup([activeDir]);
          renderPanel();
          host.requestRedraw?.();
        });
      });

      container.querySelectorAll<HTMLButtonElement>("[data-g4-enh]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeEnhance = Number(btn.dataset.g4Enh) as PrismKnightEnhanceTier;
          rebuildEquipment();
          renderPanel();
          host.requestRedraw?.();
        });
      });

      container.querySelectorAll<HTMLButtonElement>("[data-g4-pre]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activePreset = btn.dataset.g4Pre as PrismKnightEquipPresetId;
          slotOverrides = {};
          rebuildEquipment();
          renderPanel();
          host.requestRedraw?.();
        });
      });

      container.querySelectorAll<HTMLSelectElement>("[data-g4-slot]").forEach((sel) => {
        sel.addEventListener("change", () => {
          const slot = sel.dataset.g4Slot as EquipSlot;
          slotOverrides[slot] = sel.value === "__none__" ? null : sel.value;
          rebuildEquipment();
          renderPanel();
          host.requestRedraw?.();
        });
      });
    };

    renderPanel();

    const syncTimer = window.setInterval(() => {
      if (!mounted) return;
      const bar = container.querySelector<HTMLElement>("#g4p-fsm-bar");
      if (!bar) return;
      const snap = controller.fsm.getSnapshot();
      const ev = controller.lastEvent;
      if (ev.seq !== lastHitUiSeq || autoCycle) {
        lastHitUiSeq = ev.seq;
        if (autoCycle) {
          // Keep active button highlight synced during Auto Cycle
          container.querySelectorAll<HTMLButtonElement>("[data-g4-st]").forEach((b) => {
            const st = b.dataset.g4St as PrismKnightStateId;
            const m = PRISM_KNIGHT_STATE_META[st];
            b.className = `dvw-btn ${activeState === st ? "active" : m.isNewInG4 ? "gold" : ""}`;
          });
        }
      }
      bar.innerHTML = `
        Clip: <strong>${snap.currentClipId}</strong> · Frame: <strong>${snap.frameIndex}</strong> ·
        Phase: <strong>${snap.phase}</strong> · Squash: <strong>${snap.squashX.toFixed(2)}×${snap.squashY.toFixed(2)}</strong> ·
        Last Event: <strong style="color:${controller.hitFramePulseActive ? "#ffe066" : "#4be8ff"}">${ev.kind}(${ev.tag})</strong>
        ${snap.frozen ? ` · <strong style="color:#5ef2ff">FROZEN</strong>` : ""}
      `;
    }, 90);

    return () => {
      mounted = false;
      window.clearInterval(syncTimer);
    };
  },

  renderCanvas(
    ctx: CanvasRenderingContext2D,
    dt: number,
    elapsed: number,
    host: DevWorkbenchHost
  ) {
    if (!warmedOnce) {
      controller.warmup(HERO_4_DIRECTIONS);
      warmedOnce = true;
    }

    if (dt > 0 && autoCycle) {
      autoCycleTimer += dt;
      const cycleDur = activeState === "attack" ? 1.55 : activeState === "downed" ? 1.6 : 1.15;
      if (autoCycleTimer >= cycleDur) {
        autoCycleTimer = 0;
        autoCycleIdx = (autoCycleIdx + 1) % PRISM_KNIGHT_STATE_IDS.length;
        activeState = PRISM_KNIGHT_STATE_IDS[autoCycleIdx];
        controller.setState(activeState, true);
      }
    }

    // Meadow floor patch matching world scale (TILE_SIZE = 16 px)
    const tileSet = host.restoredZone ? sprites.tilesRestored.meadow : sprites.tilesBleached.meadow;
    if (tileSet?.grounds?.length) {
      for (let ty = 4; ty <= 13; ty++) {
        for (let tx = 2; tx <= 27; tx++) {
          const variant = (tx * 5 + ty * 3) & 3;
          ctx.drawImage(tileSet.grounds[variant], tx * 16, ty * 16);
        }
      }
    }

    const showHb = localShowHitbox || Boolean(host.showHitbox);
    const snap = controller.step(
      dt,
      host.vfx,
      host.qualityTier,
      host.reducedMotion,
      !host.restoredZone,
      compareG0 ? 320 : 240,
      152
    );

    if (showAllDirs) {
      // Render all 4 directions simultaneously at 2x scale
      const baseX = 96;
      const gapX = 96;
      const footY = 178;
      HERO_4_DIRECTIONS.forEach((dir, idx) => {
        const dx = baseX + idx * gapX;
        if (activeState === "sit_rest") {
          drawCampfireProp(ctx, dx + 24, footY - 4, elapsed, !host.restoredZone);
        }
        const savedDir = controller.facingDir;
        controller.setDirection(dir);
        controller.render(ctx, dx, footY, 2, showHb, idx === 0, host.reducedFlash);
        controller.setDirection(savedDir);
        drawMiniBadge(ctx, dir.toUpperCase(), dx, footY + 12, "#ffe066");
      });
    } else if (compareG0) {
      // Side-by-side G0 Legacy (5 poses, no downed/sit_rest/hurt/revive/sprint) vs G4 Slice (12 states)
      ctx.fillStyle = "rgba(8, 10, 20, 0.52)";
      ctx.fillRect(36, 46, 176, 178);
      ctx.fillRect(236, 46, 208, 178);
      ctx.strokeStyle = "#4b5578";
      ctx.strokeRect(36.5, 46.5, 175, 177);
      ctx.strokeStyle = "#4be8ff";
      ctx.strokeRect(236.5, 46.5, 207, 177);

      drawMiniBadge(ctx, "G0 LEGACY (5 POSE)", 124, 52, "#ff99aa");
      drawMiniBadge(ctx, `G4 SLICE · +${activeEnhance}`, 340, 52, "#4be8ff");

      // Left: G0 drawPaperDollHero (1x + 2x)
      const g0State = mapStateToG0Legacy(activeState);
      const g0Walk = Math.floor(elapsed * 5) & 3;
      const g0Facing = activeDir === "left" ? -1 : 1;
      drawPaperDollHero(ctx, {
        classId: "prism_knight",
        equipment: controller.equipment,
        x: 78,
        y: 162,
        scale: 1,
        walkFrame: g0Walk,
        facing: g0Facing,
        facingDir: activeDir,
        animState: g0State,
        attackProgress: (elapsed * 1.4) % 1,
        bleached: !host.restoredZone,
        time: elapsed,
      });
      drawMiniBadge(ctx, "1x", 78, 174, "#aab4cf");

      drawPaperDollHero(ctx, {
        classId: "prism_knight",
        equipment: controller.equipment,
        x: 154,
        y: 170,
        scale: 2,
        walkFrame: g0Walk,
        facing: g0Facing,
        facingDir: activeDir,
        animState: g0State,
        attackProgress: (elapsed * 1.4) % 1,
        bleached: !host.restoredZone,
        time: elapsed,
      });
      drawMiniBadge(ctx, `2x (${g0State})`, 154, 182, "#cbd5e1");
      if (PRISM_KNIGHT_STATE_META[activeState].isNewInG4) {
        drawMiniBadge(ctx, `THIEU '${activeState.toUpperCase()}'`, 124, 204, "#ff5268");
      } else {
        drawMiniBadge(ctx, "KHONG CACHE ACCESSORY", 124, 204, "#aab4cf");
      }

      // Right: G4 PrismKnightSlice (1x true + 2x hero inspection)
      if (activeState === "sit_rest") {
        drawCampfireProp(ctx, 412, 168, elapsed, !host.restoredZone);
      }
      controller.render(ctx, 282, 162, 1, showHb, false, host.reducedFlash);
      drawMiniBadge(ctx, "1x", 282, 174, "#44ee88");

      controller.render(ctx, 368, 170, 2, showHb, true, host.reducedFlash);
      drawMiniBadge(ctx, `2x (${snap.currentClipId})`, 368, 182, "#ffe066");

      if (showHb) {
        drawMiniBadge(ctx, `HITBOX R=${PRISM_KNIGHT_HITBOX_RADIUS}PX`, 340, 204, "#5ef2ff");
      }
    } else {
      // Focused G4 stage (1x + 2x close-up)
      if (activeState === "sit_rest") {
        drawCampfireProp(ctx, 355, 175, elapsed, !host.restoredZone);
      }
      controller.render(ctx, 160, 168, 1, showHb, false, host.reducedFlash);
      drawMiniBadge(ctx, "1x GAMEPLAY", 160, 182, "#4be8ff");

      controller.render(ctx, 310, 178, 2, showHb, true, host.reducedFlash);
      drawMiniBadge(
        ctx,
        `2x ${snap.currentClipId.toUpperCase()} [${snap.phase}]`,
        310,
        192,
        "#ffe066"
      );
    }

    // Live Frame Event indicator banner (bottom stage)
    const ev = controller.lastEvent;
    const hitPulse = controller.hitFramePulseActive;
    ctx.fillStyle = "rgba(8, 10, 20, 0.88)";
    ctx.fillRect(36, VIEW_H - 36, VIEW_W - 72, 22);
    ctx.strokeStyle = hitPulse ? "#ffe066" : "#2f3b62";
    ctx.strokeRect(36.5, VIEW_H - 35.5, VIEW_W - 73, 21);

    const statusLine = `G4 PRISM KNIGHT · ${activeState.toUpperCase()} (${activeDir.toUpperCase()}) · +${activeEnhance}`;
    vnCanvasFont.draw(ctx, statusLine, 44, VIEW_H - 30, {
      font: "mini",
      color: "#edf2ff",
      outline: "#100c18",
      scale: 1,
      align: "left",
    });

    const evText = hitPulse ? `⚡ onHitFrame (${ev.tag})` : `${ev.kind}: ${ev.tag}`;
    vnCanvasFont.draw(ctx, evText, VIEW_W - 44, VIEW_H - 30, {
      font: "mini",
      color: hitPulse ? "#ffe066" : "#5ef2ff",
      outline: "#100c18",
      scale: 1,
      align: "right",
    });
  },
};

export default plugin;
