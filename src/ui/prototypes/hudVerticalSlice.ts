import {
  applyPa1FontScale,
  PA1_FONT_SCALES,
  PA1_THEME_TOKENS,
  VN_DIACRITIC_TEST_STRING,
  type Pa1FontScale,
} from "../theme/pa1Theme";
import "../theme/pa1Theme.css";
import "./hudVerticalSlice.css";
import { getClassDef } from "../../data/classes";
import { ELEMENT_META } from "../../data/elements";
import {
  ITEMS,
  RARITY_INFO,
  SLOT_LABELS,
  getDismantleShardYield,
  getItemEffectiveStats,
  getTierBadge,
} from "../../data/items";
import { ALL_SET_BONUSES } from "../../data/sets";
import type { ItemInstance } from "../../data/types";
import { getWeaponSkillForItem } from "../../data/weaponSkills";
import { drawCodixelIcon, onCodixelReady } from "../../graphics/codixelAtlas";
import { drawItemIcon } from "../../graphics/itemIcons";
import { drawPaperDollHero } from "../../graphics/paperDoll";
import { getClassShowcaseEquipment } from "../../graphics/pixelfxHeroModels";

export type HudSliceLayoutMode = "auto" | "side-by-side" | "compact";

export interface HudVerticalSliceOptions {
  layout?: HudSliceLayoutMode;
  initialScale?: Pa1FontScale;
  initialTouchMode?: boolean;
  initialItemId?: string;
  reducedMotion?: boolean;
  restoredZone?: boolean;
  showAfterOnly?: boolean;
  onStateChange?: (state: Readonly<HudVerticalSliceState>) => void;
}

export interface HudVerticalSliceState {
  scale: Pa1FontScale;
  touchMode: boolean;
  reducedMotion: boolean;
  restoredZone: boolean;
  hoveredSkillIndex: number;
  selectedItemId: string;
  showAfterOnly: boolean;
}

export interface HudVerticalSliceHandle {
  setReducedMotion(enabled: boolean): void;
  setRestoredZone(restored: boolean): void;
  setScale(scale: Pa1FontScale): void;
  setTouchMode(touch: boolean): void;
  setHoveredSkill(index: number): void;
  setSelectedItem(itemId: string): void;
  getState(): Readonly<HudVerticalSliceState>;
  destroy(): void;
}

interface SkillSlotSpec {
  keyCap: string;
  title: string;
  iconKey: string;
  badge: string;
  detail: string;
  ultReady?: boolean;
}

const SHOWCASE_ITEMS: readonly { id: string; enh: number; label: string }[] = [
  { id: "wp_starfall_blade", enh: 7, label: "Thánh Kiếm Sao Rơi +7" },
  { id: "wp_eclipse_reaver", enh: 5, label: "Lưỡi Hái Nhật Thực +5" },
  { id: "wp_forge_hammer", enh: 8, label: "Búa Tạ Lò Nung +8" },
];

const SKILL_SLOTS: readonly SkillSlotSpec[] = [
  {
    keyCap: "LMB",
    title: "Kiếm Lăng Kính · Nhịp 2/3",
    iconKey: "skill_knight_lmb",
    badge: "2/3",
    detail: "Combo 3 nhịp (LMB) · Giữ để Tụ Lực Just-Charge phá Giáp Trắng.",
  },
  {
    keyCap: "E",
    title: "Thất Tinh Lăng Kính",
    iconKey: "ws_starfall",
    badge: "3.2s",
    detail: "Kỹ năng vũ khí [E] · Phóng 7 tia khúc xạ & gây ấn Lăng Kính.",
  },
  {
    keyCap: "Q",
    title: "Quang Phổ Phán Quyết",
    iconKey: "skill_knight_q",
    badge: "★",
    ultReady: true,
    detail: "Tuyệt Kỹ Class [Q] đã tích đủ 100% Nộ — Xung kích diện rộng!",
  },
  {
    keyCap: "SPACE",
    title: "Lướt Sắc Độ",
    iconKey: "skill_dash",
    badge: "Sẵn",
    detail: "Miễn nhiễm sát thương ngắn (I-frame) + để lại dư ảnh sắc độ.",
  },
  {
    keyCap: "1",
    title: "Lọ Máu Tinh Khiết",
    iconKey: "pot_hp_t4",
    badge: "x5",
    detail: "Hồi ngay +45% HP tối đa · Phím tắt tiêu thụ thông minh [1].",
  },
];

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildTooltipModel(itemId: string) {
  const entry = SHOWCASE_ITEMS.find((s) => s.id === itemId) ?? SHOWCASE_ITEMS[0];
  const def = ITEMS[entry.id] ?? ITEMS.wp_starfall_blade;
  const inst: ItemInstance = {
    uid: `proto_${def.id}`,
    defId: def.id,
    qty: 1,
    enhanceLevel: entry.enh,
    infusedElement: def.id === "wp_forge_hammer" ? "fire" : def.id === "wp_eclipse_reaver" ? "chroma" : "volt",
  };
  const stats = getItemEffectiveStats(inst);
  const rInfo = RARITY_INFO[def.rarity];
  const tInfo = getTierBadge(def);
  const ws = getWeaponSkillForItem(def.id);
  const clsName =
    def.requiredClass && def.requiredClass !== "all"
      ? getClassDef(def.requiredClass).vnName
      : "Tất cả Class";
  const slotLabel = def.slot ? SLOT_LABELS[def.slot] : "Trang Bị";
  const setDef = def.setId ? ALL_SET_BONUSES[def.setId] : undefined;
  const infMeta = inst.infusedElement ? ELEMENT_META[inst.infusedElement] : undefined;
  const shards = getDismantleShardYield(inst);
  const sellVal = def.sellPrice + inst.enhanceLevel * 12;

  const statRows: { label: string; value: string; diff: string }[] = [
    { label: "CÔNG (ATK)", value: `+${stats.atk}`, diff: "▲ +18" },
    {
      label: stats.crit > 0 ? "CHÍ MẠNG" : "HÚT MÁU",
      value: stats.crit > 0 ? `+${stats.crit}%` : `+${stats.lifestealPct}%`,
      diff: stats.crit > 0 ? "▲ +5%" : "▲ +4%",
    },
  ];
  if (stats.def !== 0) {
    statRows.push({ label: "THỦ (DEF)", value: `${stats.def > 0 ? "+" : ""}${stats.def}`, diff: "" });
  }
  if (stats.moveSpeedPct !== 0) {
    statRows.push({
      label: "TỐC CHẠY",
      value: `${stats.moveSpeedPct}%`,
      diff: "",
    });
  }

  return { def, inst, rInfo, tInfo, ws, clsName, slotLabel, setDef, infMeta, shards, sellVal, statRows };
}

/**
 * Mounts the G3 HUD + 5-Slot Skill Bar + 4-Tier Tooltip + Mobile Touch Vertical Slice.
 * Contrasts G0 Legacy (`Pixelify Sans` fallback & `#6d78a0` contrast fail) against
 * G3 PA-A (`VT323` + `Be Vietnam Pro`, WCAG AA/AAA tokens, `--ui-font-scale`, `>= 44x44px` touch).
 */
export function mountHudVerticalSlice(
  container: HTMLElement,
  options: HudVerticalSliceOptions = {}
): HudVerticalSliceHandle {
  const state: HudVerticalSliceState = {
    scale: options.initialScale ?? 1,
    touchMode: options.initialTouchMode ?? false,
    reducedMotion: options.reducedMotion ?? false,
    restoredZone: options.restoredZone ?? true,
    hoveredSkillIndex: 2,
    selectedItemId: options.initialItemId ?? SHOWCASE_ITEMS[0].id,
    showAfterOnly: options.showAfterOnly ?? false,
  };

  let destroyed = false;
  let rafMeasureId = 0;

  const root = document.createElement("div");
  container.appendChild(root);

  const resolveLayoutClass = (): string => {
    const mode = options.layout ?? "auto";
    if (mode === "side-by-side") return "layout-wide";
    if (mode === "compact") return "layout-compact";
    return container.clientWidth >= 880 ? "layout-wide" : "layout-compact";
  };

  const paintAllCanvases = () => {
    if (destroyed) return;
    const heroCanvas = root.querySelector<HTMLCanvasElement>("#g3-hero-avatar-cv");
    if (heroCanvas) {
      const hctx = heroCanvas.getContext("2d");
      if (hctx) {
        hctx.imageSmoothingEnabled = false;
        hctx.clearRect(0, 0, heroCanvas.width, heroCanvas.height);
        drawPaperDollHero(hctx, {
          classId: "prism_knight",
          equipment: getClassShowcaseEquipment("prism_knight"),
          x: 24,
          y: 41,
          scale: 1,
          walkFrame: state.reducedMotion ? 0 : 1,
          facing: 1,
          facingDir: "down",
          animState: "idle",
          bleached: !state.restoredZone,
          time: 0.4,
        });
      }
    }

    root.querySelectorAll<HTMLCanvasElement>("[data-codixel-icon]").forEach((cv) => {
      const iconKey = cv.dataset.codixelIcon;
      const cctx = cv.getContext("2d");
      if (!cctx || !iconKey) return;
      cctx.imageSmoothingEnabled = false;
      cctx.clearRect(0, 0, cv.width, cv.height);
      drawCodixelIcon(cctx, iconKey, 0, 0, cv.width);
    });

    const tipModel = buildTooltipModel(state.selectedItemId);
    root.querySelectorAll<HTMLCanvasElement>("[data-item-pedestal]").forEach((cv) => {
      const pctx = cv.getContext("2d");
      if (!pctx) return;
      const s = cv.width;
      pctx.imageSmoothingEnabled = false;
      pctx.fillStyle = "#16101c";
      pctx.fillRect(0, 0, s, s);
      pctx.fillStyle = "#2b1d12";
      pctx.fillRect(2, 2, s - 4, s - 4);
      pctx.fillStyle = "#120e1a";
      pctx.fillRect(4, 4, s - 8, s - 8);
      pctx.fillStyle = "#e8c86a";
      pctx.fillRect(4, 4, 2, 2);
      pctx.fillRect(s - 6, 4, 2, 2);
      pctx.fillRect(4, s - 6, 2, 2);
      pctx.fillRect(s - 6, s - 6, 2, 2);
      drawItemIcon(pctx, tipModel.def, 48, Math.round((s - 48) / 2), Math.round((s - 48) / 2));
    });
  };

  const measureHitboxes = () => {
    if (destroyed) return;
    const metricsEl = root.querySelector<HTMLElement>("#g3-live-metrics");
    if (!metricsEl) return;

    const g0Btn = root.querySelector<HTMLElement>("#g0-mini-btn-bag");
    const g3Btn = root.querySelector<HTMLElement>("#g3-mini-btn-bag");
    const g3Atk = root.querySelector<HTMLElement>("#g3-touch-btn-atk");

    const g0Rect = g0Btn?.getBoundingClientRect();
    const g3Rect = g3Btn?.getBoundingClientRect();
    const atkRect = g3Atk?.getBoundingClientRect();

    const g0Size = g0Rect ? `${Math.round(g0Rect.width)}×${Math.round(g0Rect.height)}px` : "—";
    const g3Size = g3Rect ? `${Math.round(g3Rect.width)}×${Math.round(g3Rect.height)}px` : "—";
    const atkSize = atkRect ? `${Math.round(atkRect.width)}×${Math.round(atkRect.height)}px` : "—";

    metricsEl.innerHTML = `
      <span class="g3-metric-pill">Scale: <strong>${Math.round(state.scale * 100)}%</strong> (<code>--ui-font-scale: ${state.scale}</code>)</span>
      <span class="g3-metric-pill">G0 Nút Toolbar: <strong style="color:#ff8099">${g0Size}</strong></span>
      <span class="g3-metric-pill">G3 Nút Toolbar: <strong>${g3Size}</strong> ${state.touchMode ? "(>= 44×44 PASS)" : "(PC)"}</span>
      ${
        state.touchMode
          ? `<span class="g3-metric-pill">Mobile Đánh/Tụ: <strong>${atkSize}</strong> (PASS WCAG 2.5.5)</span>`
          : ""
      }
      <span class="g3-metric-pill">Muted Sep: <strong>#6d78a0 (4.19:1) → #8492c4 (5.95:1 AA)</strong></span>
    `;
  };

  const render = () => {
    if (destroyed) return;
    const tip = buildTooltipModel(state.selectedItemId);
    const activeSkill = SKILL_SLOTS[state.hoveredSkillIndex] ?? SKILL_SLOTS[2];
    const layoutClass = resolveLayoutClass();

    root.className = `pa1-theme g3-proto-root ${layoutClass} ${state.showAfterOnly ? "view-after-only" : ""}`;
    root.dataset.reducedMotion = String(state.reducedMotion);
    applyPa1FontScale(root, state.scale);

    root.innerHTML = `
      <div class="g3-proto-controls">
        <div class="g3-ctrl-group">
          <span class="g3-ctrl-lbl">CỠ CHỮ:</span>
          ${PA1_FONT_SCALES.map(
            (sc) =>
              `<button type="button" class="g3-ctrl-btn ${state.scale === sc ? "is-active" : ""}" data-g3-scale="${sc}">${Math.round(sc * 100)}%</button>`
          ).join("")}
        </div>
        <div class="g3-ctrl-group">
          <span class="g3-ctrl-lbl">CHẾ ĐỘ:</span>
          <button type="button" class="g3-ctrl-btn ${!state.touchMode ? "is-active" : ""}" data-g3-touch="0">🖥 PC Desktop</button>
          <button type="button" class="g3-ctrl-btn is-gold ${state.touchMode ? "is-active" : ""}" data-g3-touch="1">📱 Mobile Touch (&gt;= 44px)</button>
        </div>
        <div class="g3-ctrl-group">
          <span class="g3-ctrl-lbl">VẬT PHẨM:</span>
          ${SHOWCASE_ITEMS.map(
            (it) =>
              `<button type="button" class="g3-ctrl-btn ${state.selectedItemId === it.id ? "is-active" : ""}" data-g3-item="${it.id}">${escapeHtml(it.label)}</button>`
          ).join("")}
        </div>
        <div class="g3-ctrl-group">
          <button type="button" class="g3-ctrl-btn ${!state.showAfterOnly ? "is-active" : ""}" data-g3-view="both">Đối chiếu Trước ↔ Sau</button>
          <button type="button" class="g3-ctrl-btn ${state.showAfterOnly ? "is-active" : ""}" data-g3-view="after">Chỉ G3 PA-A</button>
          <span class="g3-status-chip ${state.reducedMotion ? "is-rm" : ""}">
            ${state.reducedMotion ? "⏸ Reduced Motion: ON" : "✦ Hover/Sheen: ACTIVE"}
          </span>
        </div>
      </div>

      <div class="g3-compare-grid">
        <!-- ==================== TRƯỚC (G0 LEGACY) ==================== -->
        <section class="g3-col g3-col-before g0-legacy-scope" aria-label="Giao diện G0 cũ trước nâng cấp">
          <div class="g3-col-banner">
            <span class="g3-col-title">TRƯỚC · G0 Legacy (Lỗi Font &amp; Tương Phản)</span>
            <div class="g3-audit-pills">
              <span class="g3-pill-fail">Pixelify Sans nhảy dấu</span>
              <span class="g3-pill-fail">#6d78a0 (4.19:1 FAIL)</span>
              <span class="g3-pill-fail">Chữ 9–10px</span>
            </div>
          </div>

          <div>
            <div class="g3-section-tag">1. HUD Hero Panel (G0 Cũ)</div>
            <div class="g0-hud-panel">
              <div class="g0-hero-row">
                <div class="g0-class-badge">Lữ Khách · Vệ Binh Lăng Kính · LV.12</div>
                <div class="g0-gold">1,280 G</div>
              </div>
              <div class="g0-session-badge">TÀI KHOẢN · lu_khach (9px)</div>
              <div class="g0-bar">
                <div class="g0-bar-hp-fill"></div>
                <span class="g0-bar-lbl">HP 410/460</span>
              </div>
              <div class="g0-bar" style="height:13px">
                <div class="g0-bar-xp-fill"></div>
                <span class="g0-bar-lbl">XP 680/900</span>
              </div>
              <div class="g0-meta-row">Đồng Cỏ Xám (LV 1–5) · Màu: 72% · Trụ 6/9</div>
              <div class="g0-status-line">
                <span style="color:#ff88f2">Hệ: Lăng Kính</span>
                <span class="g0-legacy-sep">·</span>
                <span style="color:#ffe066">VK +7 [LĂNG KÍNH]</span>
                <span class="g0-legacy-sep">·</span>
                <span style="color:#5ef2d6">GIÓ +18% (4s)</span>
              </div>
              <div class="g0-toolbar-row">
                <button id="g0-mini-btn-bag" type="button" class="g0-mini-btn">I·TÚI</button>
                <button type="button" class="g0-mini-btn">M·MAP</button>
                <button type="button" class="g0-mini-btn">J·SỔ</button>
                <button type="button" class="g0-mini-btn">H·HDẪN</button>
              </div>
            </div>
          </div>

          <div>
            <div class="g3-section-tag">2. Thanh Kỹ Năng 5 Ô (G0 Cũ — chữ 9–10px)</div>
            <div class="g0-skill-bar">
              ${SKILL_SLOTS.map(
                (sl) => `
                <div class="g0-skill-slot">
                  <span class="g0-key-cap">${sl.keyCap}</span>
                  <canvas class="g3-slot-icon" width="32" height="32" data-codixel-icon="${sl.iconKey}"></canvas>
                  <span class="g0-skill-badge">${sl.badge}</span>
                </div>`
              ).join("")}
            </div>
          </div>

          <div>
            <div class="g3-section-tag">3. Tooltip Vật Phẩm (G0 Cũ — vỡ font tiếng Việt)</div>
            <div class="g0-tooltip">
              <div class="g0-tooltip-head">
                <canvas style="width:56px;height:56px;border:2px solid #b88437;background:#120e1a" width="56" height="56" data-item-pedestal="g0"></canvas>
                <div>
                  <div style="display:flex;gap:4px;align-items:center">
                    <span class="g0-tooltip-wax">${escapeHtml(tip.tInfo.badge)}</span>
                    <span style="font-size:10px;color:${tip.rInfo.color};font-weight:700">[${escapeHtml(tip.rInfo.label)}]</span>
                  </div>
                  <div class="g0-tooltip-name">${escapeHtml(tip.def.name)} +${tip.inst.enhanceLevel}</div>
                  <div style="font-size:10.5px;color:#d8c29d">${escapeHtml(tip.tInfo.label)} · ${escapeHtml(tip.slotLabel)} · ${escapeHtml(tip.clsName)}</div>
                </div>
              </div>
              <div class="g0-tooltip-body">
                <div>${tip.statRows.map((r) => `${escapeHtml(r.label)}: <b>${escapeHtml(r.value)}</b>`).join(" · ")}</div>
                ${
                  tip.ws
                    ? `<div style="margin-top:4px;color:#ffe066">⚔ Kỹ Năng Vũ Khí [E]: ${escapeHtml(tip.ws.name)} (${tip.ws.cooldown}s)</div>`
                    : ""
                }
                <div style="margin-top:4px;color:#aab4cf">“${escapeHtml(tip.def.lore ?? tip.def.desc)}”</div>
                <div style="margin-top:4px;color:#6d78a0">Phân rã: +${tip.shards} Mảnh LK · Bán ${tip.sellVal}G</div>
              </div>
            </div>
          </div>
        </section>

        <!-- ==================== SAU (G3 PA-A) ==================== -->
        <section class="g3-col g3-col-after" aria-label="Giao diện G3 PA-A sau nâng cấp">
          <div class="g3-col-banner">
            <span class="g3-col-title">SAU · G3 PA-A (VT323 + Be Vietnam Pro · WCAG AA)</span>
            <div class="g3-audit-pills">
              <span class="g3-pill-pass">100% Dấu SIL OFL 1.1</span>
              <span class="g3-pill-pass">#8492c4 (5.95:1 AA)</span>
              <span class="g3-pill-pass">${state.touchMode ? "Touch >= 44×44px" : "Scale " + Math.round(state.scale * 100) + "%"}</span>
            </div>
          </div>

          <div>
            <div class="g3-section-tag">1. Cụm HUD Hero Panel (Khung Gỗ–Đồng–Đá Lăng Kính PA-A)</div>
            <div class="pa1-panel g3-hero-panel">
              <div class="g3-hero-top">
                <canvas id="g3-hero-avatar-cv" class="g3-hero-avatar" width="48" height="48"></canvas>
                <div class="g3-hero-info">
                  <div class="g3-hero-name-row">
                    <div class="g3-hero-title">Lữ Khách · Vệ Binh Lăng Kính · LV.12</div>
                    <div class="g3-gold-pill">1,280 G</div>
                  </div>
                  <div class="g3-hero-sub-badges">
                    <span class="g3-session-badge">TÀI KHOẢN · Lữ Khách Sắc Độ</span>
                    <span style="font-size:var(--pa1-text-badge);color:var(--pa1-text-muted);font-weight:700">Bậc Thầy Lăng Kính</span>
                  </div>
                </div>
              </div>

              <div class="g3-bars-wrap">
                <div class="pa1-bar pa1-bar-hp">
                  <div class="pa1-bar-fill" style="width:89%"></div>
                  <span class="pa1-bar-lbl">HP 410 / 460</span>
                </div>
                <div class="pa1-bar pa1-bar-xp">
                  <div class="pa1-bar-fill" style="width:75%"></div>
                  <span class="pa1-bar-lbl">XP 680 / 900</span>
                </div>
              </div>

              <div class="g3-meta-box">
                <span>Đồng Cỏ Xám (LV 1–5)</span>
                <span class="g3-aa-sep"> · </span>
                <span class="g3-meta-restore">Màu: 72% · Trụ 6/9 · Bia Ký 5/8</span>
              </div>

              <div class="g3-status-line">
                <span style="color:#ff88f2">Hệ: Lăng Kính</span>
                <span class="g3-aa-sep">·</span>
                <span style="color:var(--pa1-accent-gold)">VK +7 [LĂNG KÍNH]</span>
                <span class="g3-aa-sep">·</span>
                <span style="color:var(--pa1-accent-gold)">★ PHẢN KÍCH!</span>
                <span class="g3-aa-sep">·</span>
                <span style="color:#5ef2d6">GIÓ +18% (4s)</span>
              </div>

              <div class="g3-toolbar-row">
                <button id="g3-mini-btn-bag" type="button" class="pa1-mini-btn ${state.touchMode ? "touch-mode" : ""}">I·TÚI</button>
                <button type="button" class="pa1-mini-btn ${state.touchMode ? "touch-mode" : ""}">M·MAP</button>
                <button type="button" class="pa1-mini-btn ${state.touchMode ? "touch-mode" : ""}">J·SỔ</button>
                <button type="button" class="pa1-mini-btn ${state.touchMode ? "touch-mode" : ""}">H·HDẪN</button>
              </div>
            </div>
          </div>

          <div>
            <div class="g3-section-tag">2. Thanh Kỹ Năng 5 Ô (Hover / Micro-Animation · Click để xem)</div>
            <div class="pa1-panel g3-skill-bar-wrap">
              <div class="g3-skill-slots-row">
                ${SKILL_SLOTS.map(
                  (sl, idx) => `
                  <button
                    type="button"
                    class="pa1-skill-slot ${sl.ultReady ? "is-ult-ready" : ""} ${state.hoveredSkillIndex === idx ? "is-hovered" : ""}"
                    data-g3-skill-idx="${idx}"
                    aria-label="${escapeHtml(sl.title)}"
                  >
                    <span class="pa1-keycap">${sl.keyCap}</span>
                    <canvas class="g3-slot-icon" width="32" height="32" data-codixel-icon="${sl.iconKey}"></canvas>
                    <span class="pa1-slot-badge">${sl.badge}</span>
                  </button>`
                ).join("")}
              </div>
              <div class="g3-skill-detail-ribbon">
                <strong style="color:var(--pa1-accent-gold)">[${activeSkill.keyCap}] ${escapeHtml(activeSkill.title)}:</strong>
                <span style="color:var(--pa1-text-dim)">${escapeHtml(activeSkill.detail)}</span>
              </div>
            </div>
          </div>

          <div>
            <div class="g3-section-tag">3. Tooltip Vật Phẩm 4 Tầng (Be Vietnam Pro &gt;= 13px + VT323)</div>
            <div class="pa1-tooltip-card">
              <div class="g3-t1-head">
                <canvas class="g3-t1-pedestal" width="72" height="72" data-item-pedestal="g3"></canvas>
                <div class="g3-t1-meta">
                  <div class="g3-t1-badges">
                    <span class="g3-tier-seal" style="color:${tip.tInfo.color};background:${tip.tInfo.bg}">${escapeHtml(tip.tInfo.badge)}</span>
                    <span style="color:${tip.rInfo.color}">[${escapeHtml(tip.rInfo.label)}]</span>
                    <span style="margin-left:auto;color:var(--pa1-accent-gold)">★ ĐANG MẶC</span>
                  </div>
                  <div class="g3-t1-name" style="color:${tip.rInfo.color}">
                    ${escapeHtml(tip.def.name)} <span style="color:var(--pa1-accent-cyan)">+${tip.inst.enhanceLevel}</span>
                  </div>
                  <div class="g3-t1-sub">${escapeHtml(tip.tInfo.label)} · ${escapeHtml(tip.slotLabel)} · Yêu cầu: ${escapeHtml(tip.clsName)}</div>
                </div>
              </div>

              <div class="pa1-rope-sep"></div>

              <div class="g3-t2-stats">
                ${tip.statRows
                  .map(
                    (row) => `
                  <div class="g3-stat-cell">
                    <span class="g3-stat-lbl">${escapeHtml(row.label)}</span>
                    <span class="g3-stat-val">${escapeHtml(row.value)}</span>
                    ${row.diff ? `<span class="g3-stat-diff">${escapeHtml(row.diff)}</span>` : ""}
                  </div>`
                  )
                  .join("")}
              </div>

              ${
                tip.infMeta
                  ? `<div class="g3-t3-block" style="border-left-color:${tip.infMeta.color}">
                      ★ Khảm Sắc Tố [+5]: <b>Hệ ${escapeHtml(tip.infMeta.name)}</b> (${escapeHtml(tip.infMeta.infuseBonusDesc ?? "+8% ELEM")})
                    </div>`
                  : ""
              }

              ${
                tip.ws
                  ? `<div class="g3-t3-block" style="border-left-color:${tip.ws.accent}">
                      ⚔ <b>Kỹ Năng Vũ Khí [E]: ${escapeHtml(tip.ws.name)}</b> (${tip.ws.cooldown}s · ${escapeHtml(ELEMENT_META[tip.ws.element].name)})<br/>
                      <span style="color:var(--pa1-text-dim)">${escapeHtml(tip.ws.detailDesc)}</span>
                    </div>`
                  : ""
              }

              ${
                tip.def.passive
                  ? `<div class="g3-t3-block" style="border-left-color:var(--pa1-accent-gold)">
                      ✦ <b>${escapeHtml(tip.def.passive.name)}:</b> ${escapeHtml(tip.def.passive.description)}
                    </div>`
                  : ""
              }

              ${
                tip.setDef
                  ? `<div class="g3-t3-set">
                      <div><strong>✦ BỘ: ${escapeHtml(tip.setDef.name)} (2/${tip.setDef.maxPieces})</strong></div>
                      <div style="color:var(--pa1-text-main)">${escapeHtml(tip.setDef.twoPieceLabel)}</div>
                    </div>`
                  : ""
              }

              <div class="pa1-rope-sep"></div>

              <div class="g3-t4-lore">“${escapeHtml(tip.def.lore ?? tip.def.desc)}”</div>
              <div class="g3-t4-footer" style="margin-top:6px">
                <span>Phân rã: <b>+${tip.shards} Mảnh LK</b></span>
                <span>Bán: <b>${tip.sellVal}G</b></span>
              </div>
            </div>
          </div>

          ${
            state.touchMode
              ? `<div>
                  <div class="g3-section-tag">4. Chế Độ Mobile Touch (&gt;= 44×44 CSS px · WCAG 2.5.5)</div>
                  <div class="pa1-panel g3-touch-panel">
                    <div class="g3-touch-cluster">
                      <button id="g3-touch-btn-atk" type="button" class="pa1-touch-btn g3-touch-atk">
                        <strong style="font-size:14px">⚔ ĐÁNH</strong>
                        <span class="g3-touch-dim-tag">88×88px</span>
                      </button>
                      <button type="button" class="pa1-touch-btn g3-touch-arc" style="border-color:var(--pa1-accent-cyan)">
                        <strong style="font-size:12.5px">💨 LƯỚT</strong>
                        <span class="g3-touch-dim-tag">62×54px</span>
                      </button>
                      <button type="button" class="pa1-touch-btn g3-touch-arc" style="border-color:var(--pa1-accent-green)">
                        <strong style="font-size:12.5px">✦ [E]</strong>
                        <span class="g3-touch-dim-tag">62×54px</span>
                      </button>
                      <button type="button" class="pa1-touch-btn g3-touch-arc" style="border-color:var(--pa1-accent-purple)">
                        <strong style="font-size:12.5px">🔥 [Q]</strong>
                        <span class="g3-touch-dim-tag">62×54px</span>
                      </button>
                      <button type="button" class="pa1-touch-btn g3-touch-interact">
                        <strong style="font-size:12px">🖐 [F]</strong>
                        <span class="g3-touch-dim-tag">54×48px</span>
                      </button>
                      <button type="button" class="pa1-touch-btn g3-touch-sprint">
                        <strong style="font-size:12px">🔒 KHÓA CHẠY</strong>
                        <span class="g3-touch-dim-tag">108×44px</span>
                      </button>
                    </div>
                  </div>
                </div>`
              : ""
          }
        </section>
      </div>

      <!-- Chuỗi Kiểm Định 100% Dấu Tiếng Việt (ART_STYLE.md §3.1) -->
      <div class="pa1-panel g3-diacritic-card">
        <div class="g3-dia-box is-legacy">
          <div class="g3-dia-label" style="color:#ff8099">❌ TRƯỚC — Pixelify Sans (nhảy font ở ư, ơ, ễ, ặ, ữ, ợ, ẫ, ệ)</div>
          <div class="g3-dia-sample-legacy">${escapeHtml(VN_DIACRITIC_TEST_STRING)}</div>
        </div>
        <div class="g3-dia-box">
          <div class="g3-dia-label" style="color:var(--pa1-accent-green)">✅ SAU — VT323 (Tiêu đề) + Be Vietnam Pro (Văn bản) · 100% SIL OFL 1.1</div>
          <div class="g3-dia-sample-vt323">${escapeHtml(VN_DIACRITIC_TEST_STRING)}</div>
          <div class="g3-dia-sample-vietnam">${escapeHtml(VN_DIACRITIC_TEST_STRING)}</div>
        </div>
      </div>

      <!-- Live Computed Metrics -->
      <div id="g3-live-metrics" class="g3-metrics-bar">
        <span>Đang đo kích thước DOM &amp; tỉ lệ tương phản WCAG...</span>
      </div>
    `;

    root.querySelectorAll<HTMLButtonElement>("[data-g3-scale]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = Number(btn.dataset.g3Scale) as Pa1FontScale;
        state.scale = next === 1.25 ? 1.25 : next === 1.12 ? 1.12 : 1;
        render();
        options.onStateChange?.({ ...state });
      });
    });

    root.querySelectorAll<HTMLButtonElement>("[data-g3-touch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.touchMode = btn.dataset.g3Touch === "1";
        render();
        options.onStateChange?.({ ...state });
      });
    });

    root.querySelectorAll<HTMLButtonElement>("[data-g3-item]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedItemId = btn.dataset.g3Item || SHOWCASE_ITEMS[0].id;
        render();
        options.onStateChange?.({ ...state });
      });
    });

    root.querySelectorAll<HTMLButtonElement>("[data-g3-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.showAfterOnly = btn.dataset.g3View === "after";
        render();
        options.onStateChange?.({ ...state });
      });
    });

    root.querySelectorAll<HTMLButtonElement>("[data-g3-skill-idx]").forEach((btn) => {
      const idx = Number(btn.dataset.g3SkillIdx);
      const selectSkill = () => {
        if (state.hoveredSkillIndex === idx) return;
        state.hoveredSkillIndex = idx;
        render();
        options.onStateChange?.({ ...state });
      };
      btn.addEventListener("mouseenter", selectSkill);
      btn.addEventListener("click", selectSkill);
    });

    paintAllCanvases();
    if (rafMeasureId) cancelAnimationFrame(rafMeasureId);
    rafMeasureId = requestAnimationFrame(measureHitboxes);
  };

  const unsubscribeCodixel = onCodixelReady(() => {
    paintAllCanvases();
  });

  render();

  return {
    setReducedMotion(enabled: boolean) {
      if (state.reducedMotion === enabled) return;
      state.reducedMotion = enabled;
      render();
    },
    setRestoredZone(restored: boolean) {
      if (state.restoredZone === restored) return;
      state.restoredZone = restored;
      paintAllCanvases();
    },
    setScale(scale: Pa1FontScale) {
      if (state.scale === scale) return;
      state.scale = scale;
      render();
    },
    setTouchMode(touch: boolean) {
      if (state.touchMode === touch) return;
      state.touchMode = touch;
      render();
    },
    setHoveredSkill(index: number) {
      const clamped = Math.max(0, Math.min(SKILL_SLOTS.length - 1, index));
      if (state.hoveredSkillIndex === clamped) return;
      state.hoveredSkillIndex = clamped;
      render();
    },
    setSelectedItem(itemId: string) {
      if (state.selectedItemId === itemId) return;
      state.selectedItemId = itemId;
      render();
    },
    getState() {
      return { ...state };
    },
    destroy() {
      destroyed = true;
      if (rafMeasureId) cancelAnimationFrame(rafMeasureId);
      unsubscribeCodixel();
      root.remove();
    },
  };
}

export { PA1_THEME_TOKENS };
