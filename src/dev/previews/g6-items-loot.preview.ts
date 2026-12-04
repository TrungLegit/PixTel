import type { DevPreviewPlugin, DevWorkbenchHost } from "../previewTypes";
import type { Rarity } from "../../data/types";
import { ITEMS } from "../../data/items";
import { drawItemIcon } from "../../graphics/itemIcons";
import {
  BAG_FULL_TEXT,
  ENHANCE_STEPS,
  LOOT_RARITY_ORDER,
  LootVerticalSlice,
  RARITY_SPECS,
  SLICE_ITEMS,
  type EnhanceStep,
  type LootSliceEventKind,
  type SliceItemId,
} from "../../graphics/items/lootVerticalSlice";

/**
 * G6 Items & Loot — Prototype Gate vertical slice plugin for `/dev/vfx`.
 * Auto-discovered by `import.meta.glob('./previews/*.preview.ts', { eager: true })`; no G2 core file is touched.
 * Client-visual only: it never calls inventory, loot tables or server authority code.
 */

let slice: LootVerticalSlice | null = null;
let activeHost: DevWorkbenchHost | null = null;
let showLegacy = false;
let spawnRealVfx = true;

const BURST_BY_RARITY: Record<Rarity, string> = {
  common: "collect-burst",
  uncommon: "collect-burst",
  rare: "collect-burst-rare",
  epic: "collect-burst-epic",
  cursed: "collect-burst-epic",
  legendary: "collect-burst-legendary",
};

function onSliceEvent(kind: LootSliceEventKind, x: number, y: number, rarity: Rarity) {
  const host = activeHost;
  if (!host || !spawnRealVfx) return;
  switch (kind) {
    case "collect":
      host.vfx.spawnPooled(BURST_BY_RARITY[rarity], { x, y });
      break;
    case "drop-land":
      if (rarity === "legendary") host.vfx.spawnPooled("crit-gold", { x, y, scale: 0.8 });
      break;
    case "forge-success":
      host.vfx.spawnPooled("forge-sparks", { x, y });
      break;
    case "forge-fail":
      host.vfx.spawnPooled("death-poof", { x, y, scale: 0.9 });
      break;
    case "bag-full":
      host.setStatusNote?.(`G6: ${BAG_FULL_TEXT}`);
      break;
  }
}

function getSlice(): LootVerticalSlice {
  if (!slice) {
    slice = new LootVerticalSlice();
    slice.warmup();
    slice.onEvent = onSliceEvent;
  }
  return slice;
}

function syncSettings(s: LootVerticalSlice, host: DevWorkbenchHost) {
  s.settings.qualityTier = host.qualityTier;
  s.settings.reducedMotion = host.reducedMotion;
  s.settings.reducedFlash = host.reducedFlash;
  s.settings.screenShake = host.screenShake;
}

function btn(id: string, label: string, cls = "") {
  return `<button class="dvw-btn ${cls}" id="${id}">${label}</button>`;
}

export const plugin: DevPreviewPlugin = {
  id: "g6-items-loot",
  phase: "G6",
  title: "G6 Items & Loot",
  description:
    "Vertical slice G6: icon Prism 24×24/48×48 thủ tục, khung 6 phẩm chất, cường hóa +0/+5/+9/+10, rơi đồ nảy 2 nhịp + cột sáng 12→54px, nam châm nhặt đồ, đập đồ Lò Rèn (thành công/thất bại + Pity) và cảnh báo túi đầy.",
  order: 60,

  mount(container: HTMLElement, host: DevWorkbenchHost) {
    activeHost = host;
    const s = getSlice();
    syncSettings(s, host);

    const rarityBtns = LOOT_RARITY_ORDER.map((r) => {
      const spec = RARITY_SPECS[r];
      return `<button class="dvw-btn" data-g6-rarity="${r}" style="border-color:${spec.color};color:${spec.color}">${spec.label}</button>`;
    }).join("");
    const enhBtns = ENHANCE_STEPS.map((lv) => `<button class="dvw-btn" data-g6-enh="${lv}">+${lv}</button>`).join("");
    const itemBtns = SLICE_ITEMS.map(
      (it) => `<button class="dvw-btn" data-g6-item="${it.id}" title="${it.groupLabel}">${it.group} · ${it.name}</button>`
    ).join("");

    container.innerHTML = `
      <div class="dvw-card">
        <div class="dvw-card-title">G6 — Vật Phẩm, Khung Phẩm Chất &amp; Loot (Vertical Slice)</div>
        <div class="dvw-drawer-desc">
          Chỉ hiển thị phía client (không chạm logic loot server). Toàn bộ icon/khung bake thủ tục bằng
          <code>pixelCraft</code> vào cache offscreen, render 0-GC qua 1 <code>putImageData</code> + 1 <code>drawImage</code>.
        </div>
        <div class="dvw-row">
          ${btn("g6-drop", "🎁 Drop Loot", "gold")}
          ${btn("g6-magnet", "🧲 Magnet Collect")}
          ${btn("g6-forge-ok", "⚒ Forge Success", "active")}
          ${btn("g6-forge-fail", "💥 Forge Fail")}
          ${btn("g6-bag", "🎒 Bag Full Warning")}
        </div>
        <div class="dvw-row">
          ${btn("g6-auto", "▶ Auto Demo (13s)")}
          ${btn("g6-bagmode", "Túi đầy khi nhặt: TẮT")}
          ${btn("g6-legacy", "So sánh icon G0: TẮT")}
          ${btn("g6-realvfx", "VFX pixelfx thật: BẬT", "active")}
        </div>
        <div class="dvw-card-title">Phẩm chất</div>
        <div class="dvw-row">${rarityBtns}</div>
        <div class="dvw-card-title">Cường hóa</div>
        <div class="dvw-row">${enhBtns}</div>
        <div class="dvw-card-title">Vật phẩm mẫu (5 nhóm)</div>
        <div class="dvw-row">${itemBtns}</div>
        <div class="dvw-stat" id="g6-status"></div>
      </div>
    `;

    const q = <T extends HTMLElement>(sel: string) => container.querySelector<T>(sel);
    const statusEl = q<HTMLDivElement>("#g6-status");

    const refreshActive = () => {
      container.querySelectorAll<HTMLButtonElement>("[data-g6-rarity]").forEach((b) => {
        b.classList.toggle("active", b.dataset.g6Rarity === s.rarity);
      });
      container.querySelectorAll<HTMLButtonElement>("[data-g6-enh]").forEach((b) => {
        b.classList.toggle("active", Number(b.dataset.g6Enh) === s.enhance);
      });
      container.querySelectorAll<HTMLButtonElement>("[data-g6-item]").forEach((b) => {
        b.classList.toggle("active", b.dataset.g6Item === s.selectedItem);
      });
      const bm = q<HTMLButtonElement>("#g6-bagmode");
      if (bm) bm.textContent = `Túi đầy khi nhặt: ${s.bagFullMode ? "BẬT" : "TẮT"}`;
      const lg = q<HTMLButtonElement>("#g6-legacy");
      if (lg) lg.textContent = `So sánh icon G0: ${showLegacy ? "BẬT" : "TẮT"}`;
      const rv = q<HTMLButtonElement>("#g6-realvfx");
      if (rv) {
        rv.textContent = `VFX pixelfx thật: ${spawnRealVfx ? "BẬT" : "TẮT"}`;
        rv.classList.toggle("active", spawnRealVfx);
      }
      const au = q<HTMLButtonElement>("#g6-auto");
      if (au) au.classList.toggle("active", s.autoplay);
    };

    const refreshStatus = () => {
      if (!statusEl) return;
      const st = s.getStats();
      const spec = RARITY_SPECS[s.rarity];
      statusEl.innerHTML =
        `Rarity: <strong style="color:${spec.color}">${spec.label}</strong> · Beam ${spec.beamPx}px · ` +
        `+${s.enhance} · Lò rèn: <strong>+${s.forgeLevel}</strong> · Pity <strong>${s.pity}%</strong> · ` +
        `Quality <strong>${host.qualityTier}</strong>${host.reducedMotion ? " · ReducedMotion" : ""}` +
        `<br>Cache: ${st.icons} icon + ${st.frames} khung (${(st.iconBytes / 1024).toFixed(1)} KB) · ` +
        `Stage ${(st.stageBytes / 1024).toFixed(0)} KB · Static ${(st.staticBytes / 1024).toFixed(0)} KB`;
    };

    q("#g6-drop")?.addEventListener("click", () => {
      s.autoplay = false;
      s.triggerDrop();
    });
    q("#g6-magnet")?.addEventListener("click", () => {
      s.autoplay = false;
      s.triggerMagnetCollect();
    });
    q("#g6-forge-ok")?.addEventListener("click", () => {
      s.autoplay = false;
      s.triggerForge(true);
    });
    q("#g6-forge-fail")?.addEventListener("click", () => {
      s.autoplay = false;
      s.triggerForge(false);
    });
    q("#g6-bag")?.addEventListener("click", () => {
      s.autoplay = false;
      s.triggerBagFull();
    });
    q("#g6-auto")?.addEventListener("click", () => {
      if (s.autoplay) s.autoplay = false;
      else s.restartAutoplay();
      refreshActive();
    });
    q("#g6-bagmode")?.addEventListener("click", () => {
      s.bagFullMode = !s.bagFullMode;
      refreshActive();
    });
    q("#g6-legacy")?.addEventListener("click", () => {
      showLegacy = !showLegacy;
      refreshActive();
    });
    q("#g6-realvfx")?.addEventListener("click", () => {
      spawnRealVfx = !spawnRealVfx;
      refreshActive();
    });
    container.querySelectorAll<HTMLButtonElement>("[data-g6-rarity]").forEach((b) =>
      b.addEventListener("click", () => {
        s.rarity = b.dataset.g6Rarity as Rarity;
        refreshActive();
      })
    );
    container.querySelectorAll<HTMLButtonElement>("[data-g6-enh]").forEach((b) =>
      b.addEventListener("click", () => {
        s.setEnhance(Number(b.dataset.g6Enh) as EnhanceStep);
        refreshActive();
      })
    );
    container.querySelectorAll<HTMLButtonElement>("[data-g6-item]").forEach((b) =>
      b.addEventListener("click", () => {
        s.selectedItem = b.dataset.g6Item as SliceItemId;
        refreshActive();
      })
    );

    refreshActive();
    refreshStatus();
    host.requestRedraw?.();
    const interval = window.setInterval(refreshStatus, 500);
    return () => {
      window.clearInterval(interval);
      if (activeHost === host) activeHost = null;
    };
  },

  renderCanvas(ctx: CanvasRenderingContext2D, dt: number, elapsed: number, host: DevWorkbenchHost) {
    activeHost = host;
    const s = getSlice();
    syncSettings(s, host);
    s.update(dt);
    s.render(elapsed);
    s.blitTo(ctx);

    if (showLegacy) {
      // Live "before" strip: the real G0 drawItemIcon at 16 px (fallback matrices for items without spriteKey).
      ctx.fillStyle = "rgba(11, 10, 20, 0.92)";
      ctx.fillRect(6, 196, 228, 24);
      ctx.fillStyle = "#ffb3c1";
      ctx.font = "bold 7px monospace";
      ctx.textBaseline = "top";
      ctx.fillText("G0", 9, 204);
      for (let i = 0; i < SLICE_ITEMS.length; i++) {
        const def = ITEMS[SLICE_ITEMS[i].id];
        if (def) drawItemIcon(ctx, def, 16, 26 + i * 34, 200);
      }
    }
  },
};

export default plugin;
