import {
  extractPreviewPlugins,
  type DevPreviewModuleShape,
  type DevPreviewPlugin,
  type DevWorkbenchHost,
  type QualityTier,
  type WorkbenchBackdrop,
  type WorkbenchDrawStats,
  type WorkbenchLayerView,
  type WorkbenchZoom,
} from "./previewTypes";
import { ATLAS_PRESETS, PIXELFX_MODS, VfxManager, type VfxManagerStats } from "../vfx/vfxManager";
import { JuiceController } from "../vfx/juiceController";
import {
  applyUiFontScaleToDocument,
  gfxSettings,
  type GfxSettings,
} from "../data/gfxSettings";
import { getAssetPipelineStats } from "../graphics/assetManifest";
import {
  BOSS_ANIM_CLIPS,
  HERO_ANIM_CLIPS,
  type BossAnimClipId,
  type HeroAnimClipId,
} from "../graphics/animData";
import { AnimStateMachine } from "../graphics/animStateMachine";
import { PAL } from "../vfx/pixelfx/core/index.js";
import { sprites } from "../graphics/pixelSprites";
import {
  drawPaperDollHero,
  type HeroAnimState,
  type HeroAttackKind,
  type HeroFacingDir,
} from "../graphics/paperDoll";
import { getClassShowcaseEquipment } from "../graphics/pixelfxHeroModels";
import {
  drawPa1Drone,
  drawPa1Npc,
  drawPa1NpcPortrait,
  drawPa1Turret,
  type NpcKind,
} from "../graphics/npcModels";
import { drawCodixelEnemy, getCodixelEnemySize } from "../graphics/enemyAtlas";
import { drawPa1CampChest, drawPa1GachaAltar, drawPa1StashChest } from "../graphics/chestModels";
import {
  drawPa1ArenaTotem,
  drawPa1Waypoint,
  type PillarElementId,
} from "../graphics/pillarModels";
import { drawPa1Portal, drawPa1PortalPlaque } from "../graphics/portalModels";
import {
  drawPa1ClassAltar,
  drawPa1LoreTablet,
  drawPa1MineNode,
  drawPa1NoticeBoard,
  drawPa1TrialShrine,
  type MineKind,
} from "../graphics/envInteractableModels";
import type { InteractFocusMode } from "../graphics/interactHighlight";
import { CLASSES } from "../data/classes";
import { ENEMIES } from "../data/enemies";
import { ALL_ELEMENTS, ELEMENT_META, REACTION_SPECS } from "../data/elements";
import { canClassEquip, ITEMS, RARITY_INFO } from "../data/items";
import { MAP_CATALOG } from "../data/maps";
import type { EnemyAnimKind, EnemyFacingDir } from "../world/entities";
import type {
  ClassId,
  EquipSlot,
  InfusableElement,
  ItemInstance,
  MapId,
  Rarity,
} from "../data/types";

const VIEW_W = 480;
const VIEW_H = 270;
const TILE_SIZE = 16;

const DISCOVERED_PREVIEW_MODULES: Record<string, DevPreviewModuleShape> =
  import.meta.glob<DevPreviewModuleShape>("./previews/*.preview.ts", { eager: true });

interface BuiltinTabEntry extends DevPreviewPlugin {
  builtin: true;
  onCanvasClick?: (wx: number, wy: number, host: DevWorkbenchHost) => void;
}

type AnyTabEntry = BuiltinTabEntry | (DevPreviewPlugin & { builtin?: false });

interface DrawCounters {
  drawImageCalls: number;
  fillRectCalls: number;
  lighterCalls: number;
}

let activeWorkbenchCleanup: (() => void) | null = null;

/** Checks whether the current URL targets the internal `/dev/vfx` workbench. */
export function isVfxWorkbenchRoute(loc: Location = window.location): boolean {
  const path = loc.pathname.toLowerCase();
  const hash = loc.hash.toLowerCase();
  const params = new URLSearchParams(loc.search);
  return (
    path === "/dev/vfx" ||
    path.endsWith("/dev/vfx") ||
    params.get("dev") === "vfx" ||
    hash === "#/dev/vfx" ||
    hash.startsWith("#/dev/vfx?")
  );
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function syncVfxManagerOptions(vfx: VfxManager, settings: Readonly<GfxSettings>): void {
  vfx.applyGfxSettings(settings);
}

function readVfxPoolCounts(vfx: VfxManager): {
  activeLiveFx: number;
  activePooledFx: number;
  activeDots: number;
  activeTexts: number;
  activeTelegraphs: number;
  droppedByBudget: number;
  vfxBakedAtlases: number;
  lighterSkipped: number;
  warmedMapsCount: number;
} {
  const stats: VfxManagerStats = vfx.getStats();
  return {
    activeLiveFx: stats.liveCount,
    activePooledFx: stats.pooledCount,
    activeDots: stats.dotCount,
    activeTexts: stats.textCount,
    activeTelegraphs: stats.telegraphCount,
    droppedByBudget: stats.culledByBudget,
    vfxBakedAtlases: stats.bakedAtlasCount,
    lighterSkipped: stats.lighterSkipped,
    warmedMapsCount: stats.warmedMaps.length,
  };
}

/**
 * Creates a zero-per-frame-allocation Proxy around `CanvasRenderingContext2D`
 * that counts `drawImage`, `fillRect`, and `globalCompositeOperation = "lighter"`.
 */
function createInstrumentedContext(
  realCtx: CanvasRenderingContext2D,
  counters: DrawCounters
): CanvasRenderingContext2D {
  const boundMethodCache = new Map<PropertyKey, unknown>();
  const origDrawImage = realCtx.drawImage.bind(realCtx);
  const origFillRect = realCtx.fillRect.bind(realCtx);

  boundMethodCache.set("drawImage", (...args: Parameters<CanvasRenderingContext2D["drawImage"]>) => {
    counters.drawImageCalls++;
    return origDrawImage(...args);
  });
  boundMethodCache.set("fillRect", (x: number, y: number, w: number, h: number) => {
    counters.fillRectCalls++;
    return origFillRect(x, y, w, h);
  });

  return new Proxy(realCtx, {
    get(target, prop) {
      if (boundMethodCache.has(prop)) {
        return boundMethodCache.get(prop);
      }
      const val = Reflect.get(target, prop, target);
      if (typeof val === "function") {
        const bound = (val as (...args: unknown[]) => unknown).bind(target);
        boundMethodCache.set(prop, bound);
        return bound;
      }
      return val;
    },
    set(target, prop, value) {
      if (prop === "globalCompositeOperation" && value === "lighter") {
        counters.lighterCalls++;
      }
      return Reflect.set(target, prop, value, target);
    },
  });
}

function drawWorkbenchBackdrop(
  ctx: CanvasRenderingContext2D,
  backdrop: WorkbenchBackdrop,
  restoredZone: boolean,
  showGrid: boolean,
  elapsed: number
): void {
  ctx.imageSmoothingEnabled = false;
  if (backdrop === "town_restored" || backdrop === "ruins_bleached") {
    const biomeId = backdrop === "town_restored" ? "town" : "ruins";
    const set = restoredZone ? sprites.tilesRestored[biomeId] : sprites.tilesBleached[biomeId];
    const grounds = set?.grounds;
    if (grounds && grounds.length > 0) {
      for (let ty = 0; ty < Math.ceil(VIEW_H / TILE_SIZE); ty++) {
        for (let tx = 0; tx < Math.ceil(VIEW_W / TILE_SIZE); tx++) {
          const variant = ((tx * 7 + ty * 13) & 3) % grounds.length;
          ctx.drawImage(grounds[variant], tx * TILE_SIZE, ty * TILE_SIZE);
        }
      }
      ctx.fillStyle = restoredZone ? "rgba(8, 10, 22, 0.22)" : "rgba(8, 10, 18, 0.34)";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    } else {
      ctx.fillStyle = restoredZone ? "#121728" : "#181a24";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  } else {
    ctx.fillStyle = backdrop === "dark" ? "#0b0d1a" : "#0e1222";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  if (showGrid || backdrop === "grid16") {
    for (let x = 0; x <= VIEW_W; x += TILE_SIZE) {
      ctx.fillStyle = x % 64 === 0 ? "rgba(110, 145, 220, 0.22)" : "rgba(80, 102, 160, 0.11)";
      ctx.fillRect(x, 0, 1, VIEW_H);
    }
    for (let y = 0; y <= VIEW_H; y += TILE_SIZE) {
      ctx.fillStyle = y % 64 === 0 ? "rgba(110, 145, 220, 0.22)" : "rgba(80, 102, 160, 0.11)";
      ctx.fillRect(0, y, VIEW_W, 1);
    }
    ctx.fillStyle = "rgba(75, 232, 255, 0.25)";
    ctx.fillRect(VIEW_W / 2 - 6, VIEW_H / 2, 13, 1);
    ctx.fillRect(VIEW_W / 2, VIEW_H / 2 - 6, 1, 13);
  }

  // Subtle top-right state watermark on canvas
  const pulse = restoredZone ? "#44ee88" : "#94a3b8";
  ctx.fillStyle = "rgba(8, 10, 20, 0.72)";
  ctx.fillRect(4, 4, 152, 13);
  ctx.fillStyle = pulse;
  ctx.fillRect(7, 8, 5, 5);
  ctx.fillStyle = "#edf2ff";
  ctx.font = "bold 9px monospace";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const tickDot = Math.floor(elapsed * 2) & 1 ? "·" : " ";
  ctx.fillText(
    `${restoredZone ? "RESTORED" : "BLEACHED"} ${tickDot} 480x270`,
    16,
    6
  );
}

function drawHitboxCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color = "#4be8ff"
): void {
  const cx = Math.round(x);
  const cy = Math.round(y);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(2, Math.round(radius)), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#ffe066";
  ctx.fillRect(cx - 2, cy, 5, 1);
  ctx.fillRect(cx, cy - 2, 1, 5);
  ctx.restore();
}

function drawCanvasLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color = "#edf2ff"
): void {
  ctx.font = "bold 8px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const tw = Math.ceil(ctx.measureText(text).width);
  const rx = Math.round(x - tw / 2 - 3);
  const ry = Math.round(y);
  ctx.fillStyle = "rgba(8, 10, 20, 0.85)";
  ctx.fillRect(rx, ry, tw + 6, 10);
  ctx.fillStyle = color;
  ctx.fillText(text, Math.round(x), ry + 1);
}

function getQualityDotScale(tier: QualityTier): number {
  if (tier === "high") return 1;
  if (tier === "medium") return 0.6;
  if (tier === "low") return 0.3;
  return 0;
}

function allowLighterPass(host: DevWorkbenchHost, isCritical = false): boolean {
  if (host.qualityTier === "off" || host.reducedFlash) return false;
  if (host.qualityTier === "low") return isCritical;
  return true;
}

function injectWorkbenchStyles(): void {
  const existing = document.getElementById("dev-vfx-workbench-styles");
  if (existing) existing.remove();
  const style = document.createElement("style");
  style.id = "dev-vfx-workbench-styles";
  style.textContent = `
    html, body {
      overflow: hidden !important;
      background: #0b0c15 !important;
    }
    #dev-vfx-workbench {
      position: fixed;
      inset: 0;
      z-index: 99999;
      display: flex;
      flex-direction: column;
      background: #0b0c15;
      color: #edf2ff;
      font-family: "Be Vietnam Pro", system-ui, -apple-system, sans-serif;
      font-size: 13px;
      line-height: 1.4;
      cursor: auto;
      user-select: text;
    }
    #dev-vfx-workbench * {
      box-sizing: border-box;
      user-select: text;
    }
    #dev-vfx-workbench button,
    #dev-vfx-workbench select,
    #dev-vfx-workbench input[type="range"],
    #dev-vfx-workbench input[type="checkbox"] {
      cursor: pointer;
      user-select: none;
    }
    .dvw-topbar {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 8px 12px;
      background: #131625;
      border-bottom: 2px solid #2e385c;
    }
    .dvw-top-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .dvw-brand {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 800;
      letter-spacing: 0.4px;
      color: #ffe066;
      font-size: 14px;
    }
    .dvw-badge {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 3px;
      background: #1e2845;
      border: 1px solid #4be8ff;
      color: #4be8ff;
      font-size: 11px;
      font-weight: 700;
    }
    .dvw-telemetry {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }
    .dvw-stat {
      background: #0d101c;
      border: 1px solid #303a5e;
      padding: 2px 7px;
      border-radius: 3px;
      font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
      font-size: 11.5px;
      color: #d6e0f5;
      white-space: nowrap;
    }
    .dvw-stat strong {
      color: #4be8ff;
      font-weight: 700;
    }
    .dvw-stat.warn strong {
      color: #ff6b85;
    }
    .dvw-stat.good strong {
      color: #44ee88;
    }
    .dvw-controls-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    .dvw-group {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      background: #0d101c;
      border: 1px solid #2e3759;
      padding: 2px 4px;
      border-radius: 4px;
    }
    .dvw-group-lbl {
      font-size: 11px;
      color: #9aa7cc;
      padding: 0 4px;
      font-weight: 600;
    }
    .dvw-btn {
      background: #1d233a;
      color: #edf2ff;
      border: 1px solid #3e4b78;
      border-radius: 3px;
      padding: 3px 8px;
      font-size: 12px;
      font-weight: 600;
      transition: background 0.1s ease, border-color 0.1s ease;
    }
    .dvw-btn:hover {
      background: #293254;
      border-color: #7c93d6;
    }
    .dvw-btn.active {
      background: #174966;
      border-color: #4be8ff;
      color: #ffffff;
    }
    .dvw-btn.gold {
      background: #3d3012;
      border-color: #ffe066;
      color: #ffe066;
    }
    .dvw-btn.warn {
      background: #3b1724;
      border-color: #ff5c7c;
      color: #ffdbe3;
    }
    .dvw-btn.good {
      background: #143d2a;
      border-color: #44ee88;
      color: #d6ffe6;
    }
    .dvw-tabs {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      background: #0f1220;
      border-bottom: 1px solid #283152;
    }
    .dvw-tab-btn {
      background: #181c30;
      color: #c2cde8;
      border: 1px solid #333e66;
      border-radius: 4px;
      padding: 5px 10px;
      font-size: 12.5px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .dvw-tab-btn:hover {
      background: #232a46;
      color: #ffffff;
    }
    .dvw-tab-btn.active {
      background: #184e6e;
      border-color: #4be8ff;
      color: #ffffff;
      box-shadow: inset 0 -2px 0 #ffe066;
    }
    .dvw-tab-phase {
      font-size: 10.5px;
      padding: 0 4px;
      border-radius: 2px;
      background: #262e4f;
      color: #ffe066;
    }
    .dvw-tabs-sep {
      width: 1px;
      height: 20px;
      background: #333e66;
      margin: 0 2px;
    }
    .dvw-main {
      flex: 1;
      min-height: 0;
      display: flex;
      overflow: hidden;
    }
    .dvw-stage-col {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      background: #090a12;
      overflow: hidden;
    }
    .dvw-stage-scroll {
      flex: 1;
      overflow: auto;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      background-image:
        linear-gradient(45deg, #101322 25%, transparent 25%),
        linear-gradient(-45deg, #101322 25%, transparent 25%),
        linear-gradient(45deg, transparent 75%, #101322 75%),
        linear-gradient(-45deg, transparent 75%, #101322 75%);
      background-size: 24px 24px;
      background-position: 0 0, 0 12px, 12px -12px, -12px 0;
    }
    .dvw-canvas {
      display: block;
      image-rendering: pixelated;
      image-rendering: crisp-edges;
      border: 2px solid #4be8ff;
      box-shadow: 0 0 0 2px #07080f, 0 12px 32px rgba(0, 0, 0, 0.55);
      background: #0b0d1a;
      cursor: crosshair;
      flex-shrink: 0;
    }
    .dvw-stage-footer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 12px;
      background: #121524;
      border-top: 1px solid #283152;
      font-size: 12px;
      color: #b8c4e0;
    }
    .dvw-drawer {
      width: 410px;
      max-width: 46vw;
      background: #131625;
      border-left: 2px solid #2e385c;
      display: flex;
      flex-direction: column;
      min-height: 0;
    }
    .dvw-drawer-hdr {
      padding: 10px 12px;
      border-bottom: 1px solid #283152;
      background: #171b2e;
    }
    .dvw-drawer-title {
      font-weight: 800;
      font-size: 14px;
      color: #ffe066;
    }
    .dvw-drawer-desc {
      font-size: 12px;
      color: #b8c4e0;
      margin-top: 2px;
    }
    .dvw-drawer-body {
      flex: 1;
      overflow-y: auto;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .dvw-card {
      background: #191e33;
      border: 1px solid #313c63;
      border-radius: 4px;
      padding: 9px 10px;
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .dvw-card-title {
      font-size: 12px;
      font-weight: 800;
      color: #4be8ff;
      text-transform: uppercase;
      letter-spacing: 0.4px;
    }
    .dvw-row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }
    .dvw-field {
      display: flex;
      flex-direction: column;
      gap: 3px;
      flex: 1;
      min-width: 120px;
    }
    .dvw-field label {
      font-size: 11.5px;
      color: #c2cde8;
      font-weight: 600;
    }
    .dvw-input, .dvw-select {
      background: #0d101c;
      color: #edf2ff;
      border: 1px solid #3d4a75;
      border-radius: 3px;
      padding: 4px 7px;
      font-size: 12.5px;
      width: 100%;
    }
    .dvw-list {
      max-height: 240px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 3px;
      background: #0d101c;
      border: 1px solid #2b3557;
      padding: 4px;
      border-radius: 3px;
    }
    .dvw-list-item {
      text-align: left;
      background: #151a2e;
      color: #dde5fa;
      border: 1px solid #2a3354;
      border-radius: 3px;
      padding: 4px 7px;
      font-size: 12px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
    }
    .dvw-list-item:hover {
      background: #202847;
    }
    .dvw-list-item.active {
      background: #174966;
      border-color: #4be8ff;
      color: #ffffff;
    }
    .dvw-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11.5px;
      font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    }
    .dvw-table th, .dvw-table td {
      border: 1px solid #2c3659;
      padding: 3px 5px;
      text-align: right;
    }
    .dvw-table th:first-child, .dvw-table td:first-child {
      text-align: left;
    }
    .dvw-table th {
      background: #121728;
      color: #ffe066;
    }
    .dvw-portrait-strip {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .dvw-portrait-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
      background: #0f1322;
      border: 1px solid #303a5e;
      padding: 4px;
      border-radius: 4px;
      font-size: 11px;
    }
    @media (max-width: 980px) {
      .dvw-main {
        flex-direction: column;
      }
      .dvw-drawer {
        width: 100%;
        max-width: none;
        height: 45vh;
        border-left: none;
        border-top: 2px solid #2e385c;
      }
    }
  `;
  document.head.appendChild(style);
}

function hideNormalGameDom(): void {
  const hideIds = [
    "game-canvas",
    "hud-layer",
    "mobile-touch-layer",
    "mobile-rotate-banner",
    "screen-home",
    "screen-class-select",
    "item-review-tooltip",
  ];
  for (const id of hideIds) {
    document.getElementById(id)?.classList.add("hidden");
  }
  document.querySelectorAll(".modal-backdrop").forEach((el) => {
    el.classList.add("hidden");
  });
}

// =========================================================================
// TAB 1: MODELS & ENTITIES
// =========================================================================

function createModelsTab(): BuiltinTabEntry {
  type ModelSection = "hero" | "npc" | "enemy" | "chest" | "pillar" | "portal_mine";

  let section: ModelSection = "hero";
  let heroClass: ClassId = "prism_knight";
  let heroDir: HeroFacingDir = "down";
  let heroAnim: HeroAnimState = "idle";
  let heroAttackKind: HeroAttackKind = "slash_1";
  let heroEnhance = 6;
  let heroInfused: InfusableElement | "" = "";
  let heroSetAura = "";
  let heroHitFlash = false;
  let heroShieldGuard = false;
  let heroAegis = false;
  let heroBuff = false;
  let heroShow4Dirs = false;
  let heroShowAllClasses = false;
  let heroFsmClipId: HeroAnimClipId = "idle";
  let lastHeroEvent = "none";
  const heroFsm = new AnimStateMachine<HeroAnimClipId>(HERO_ANIM_CLIPS, "idle");
  const bossFsm = new AnimStateMachine<BossAnimClipId>(BOSS_ANIM_CLIPS, "idle");
  let enemyFsmClipId: BossAnimClipId = "idle";
  let lastEnemyEvent = "none";
  let customEquip: Partial<Record<EquipSlot, ItemInstance>> = {
    ...getClassShowcaseEquipment(heroClass),
  };

  let npcFocusMode: InteractFocusMode = "hover";
  let npcFacing = 1;
  let turretOverclock = false;
  let summonHitFlash = false;

  const enemyIds = Object.keys(ENEMIES);
  let selectedEnemyId = enemyIds[0] ?? "null_slime";
  let enemyAllGrid = false;
  let enemyDir: EnemyFacingDir = "down";
  let enemyAnim: EnemyAnimKind = "idle";
  let enemyMoving = true;
  let enemyHitFlash = false;
  let enemyGuard = false;
  let enemyAlert = false;

  let chestState: "locked" | "unlocked" | "opened" = "unlocked";
  let chestFocus: InteractFocusMode = "hover";
  let chestOpenedAt = -10;
  let stashNeedsStarter = true;
  let gachaOpen = false;

  let waypointUnlocked = true;
  let waypointRespawn = true;
  let waypointFocus: InteractFocusMode = "hover";
  let totemLit = true;
  let totemHitFlash = false;

  let portalLocked = false;
  let portalFocus: InteractFocusMode = "hover";
  let selectedMine: MineKind = "quartz_cluster";
  let loreRead = false;
  let trialPhase: "ready" | "active" | "completed" = "active";
  let noticeRead = false;

  const portraitCanvas = document.createElement("canvas");
  portraitCanvas.width = 68;
  portraitCanvas.height = 68;
  const portraitCtx = portraitCanvas.getContext("2d")!;

  const attackKinds: HeroAttackKind[] = [
    "slash_1",
    "slash_2",
    "cleave",
    "thrust",
    "overhead_slam",
    "halberd_sweep",
    "flurry_1",
    "spin",
    "dual_cross_slash",
    "cast_1",
    "cast_heavy",
    "cast_ult",
    "shoot",
    "shoot_heavy",
    "beam",
    "storm",
  ];

  const enemyAnimKinds: EnemyAnimKind[] = [
    "idle",
    "leap_slam",
    "roll_charge",
    "spit_moss",
    "thorn_shot",
    "root_whip",
    "quake_slam",
    "bark_shield",
    "dive_slash",
    "sonic_wave",
    "claw_clamp",
    "quartz_shield",
    "thin_laser",
    "halberd_sweep",
    "crystal_lunge",
    "rainbow_storm",
    "molten_slam",
    "ember_volley",
    "void_slam",
    "void_barrage",
    "erase_cast",
  ];

  const rarities: Rarity[] = ["common", "uncommon", "rare", "epic", "cursed", "legendary"];
  const mapIds = Object.keys(MAP_CATALOG) as MapId[];
  const elements = ALL_ELEMENTS as readonly PillarElementId[];
  const mineKinds: MineKind[] = ["iron_vein", "quartz_cluster", "amber_crystal", "void_crystal"];

  function syncHeroEquipmentMeta(): void {
    const next: Partial<Record<EquipSlot, ItemInstance>> = {};
    for (const slot of ["helmet", "armor", "weapon", "boots", "accessory"] as const) {
      const cur = customEquip[slot];
      if (!cur) continue;
      next[slot] = {
        ...cur,
        enhanceLevel: heroEnhance,
        infusedElement: slot === "weapon" && heroInfused ? heroInfused : undefined,
      };
    }
    customEquip = next;
  }

  return {
    id: "models-entities",
    phase: "G2",
    title: "Models & Entities",
    description:
      "Xem toàn bộ 4 Class Hero, 3 NPC PA1 + Summons, 23 Quái & Boss, Rương 6 Rarity, Trụ 9 Biome, Portal & Mỏ 3 pha.",
    builtin: true,
    order: 1,
    mount(container, host) {
      const renderUi = () => {
        const compatibleBySlot = (slot: EquipSlot) =>
          Object.values(ITEMS).filter(
            (it) => it.category === "equipment" && it.slot === slot && canClassEquip(it, heroClass)
          );

        container.innerHTML = `
          <div class="dvw-card">
            <div class="dvw-card-title">Nhóm Thực Thể (6 Danh Mục)</div>
            <div class="dvw-row">
              <button class="dvw-btn ${section === "hero" ? "active" : ""}" data-sec="hero">4 Hero</button>
              <button class="dvw-btn ${section === "npc" ? "active" : ""}" data-sec="npc">NPC + Summon</button>
              <button class="dvw-btn ${section === "enemy" ? "active" : ""}" data-sec="enemy">23 Quái & Boss</button>
              <button class="dvw-btn ${section === "chest" ? "active" : ""}" data-sec="chest">Rương 6 Rarity</button>
              <button class="dvw-btn ${section === "pillar" ? "active" : ""}" data-sec="pillar">Trụ 9 Biome</button>
              <button class="dvw-btn ${section === "portal_mine" ? "active" : ""}" data-sec="portal_mine">Portal & Mỏ 3 Pha</button>
            </div>
          </div>
          <div id="dvw-models-body"></div>
        `;

        container.querySelectorAll<HTMLButtonElement>("[data-sec]").forEach((btn) => {
          btn.addEventListener("click", () => {
            section = btn.dataset.sec as ModelSection;
            renderUi();
            host.requestRedraw?.();
          });
        });

        const body = container.querySelector<HTMLElement>("#dvw-models-body")!;
        if (section === "hero") {
          const slotSelect = (slot: EquipSlot, label: string) => {
            const list = compatibleBySlot(slot);
            const curId = customEquip[slot]?.defId ?? "";
            return `
              <div class="dvw-field">
                <label>${label}</label>
                <select class="dvw-select" data-slot="${slot}">
                  <option value="">(Trống / Novice)</option>
                  ${list
                    .map(
                      (it) =>
                        `<option value="${it.id}" ${it.id === curId ? "selected" : ""}>[${it.rarity}] ${escapeHtml(it.name)}</option>`
                    )
                    .join("")}
                </select>
              </div>
            `;
          };

          body.innerHTML = `
            <div class="dvw-card">
              <div class="dvw-card-title">Class & Bố Cục</div>
              <div class="dvw-row">
                ${CLASSES.map(
                  (c) =>
                    `<button class="dvw-btn ${heroClass === c.id && !heroShowAllClasses ? "active" : ""}" data-cls="${c.id}">${escapeHtml(c.name)}</button>`
                ).join("")}
                <button class="dvw-btn ${heroShowAllClasses ? "gold" : ""}" id="dvw-hero-all4">Hiện Cả 4 Class</button>
              </div>
              <div class="dvw-row">
                <button class="dvw-btn" id="dvw-preset-showcase">Showcase (+6)</button>
                <button class="dvw-btn" id="dvw-preset-novice">Tay Không</button>
                <button class="dvw-btn ${heroShow4Dirs ? "active" : ""}" id="dvw-hero-dirs4">So 4 Hướng</button>
              </div>
            </div>
            <div class="dvw-card">
              <div class="dvw-card-title">Trang Bị 5 Ô & Cường Hóa</div>
              <div class="dvw-row">
                ${slotSelect("weapon", "Vũ Khí")}
                ${slotSelect("helmet", "Mũ")}
              </div>
              <div class="dvw-row">
                ${slotSelect("armor", "Giáp")}
                ${slotSelect("boots", "Giày")}
              </div>
              <div class="dvw-row">
                ${slotSelect("accessory", "Phụ Kiện")}
                <div class="dvw-field">
                  <label>Cường Hóa (+${heroEnhance})</label>
                  <input id="dvw-hero-enh" type="range" min="0" max="10" value="${heroEnhance}" />
                </div>
              </div>
              <div class="dvw-row">
                <div class="dvw-field">
                  <label>Khảm Nguyên Tố (+5)</label>
                  <select class="dvw-select" id="dvw-hero-infuse">
                    <option value="">Không khảm</option>
                    ${ALL_ELEMENTS.filter((e) => e !== "prism")
                      .map(
                        (e) =>
                          `<option value="${e}" ${heroInfused === e ? "selected" : ""}>${ELEMENT_META[e].name}</option>`
                      )
                      .join("")}
                  </select>
                </div>
                <div class="dvw-field">
                  <label>Hào Quang Set</label>
                  <select class="dvw-select" id="dvw-hero-aura">
                    <option value="">Tắt</option>
                    <option value="#4ade80" ${heroSetAura === "#4ade80" ? "selected" : ""}>Rừng (#4ade80)</option>
                    <option value="#fb923c" ${heroSetAura === "#fb923c" ? "selected" : ""}>Lò Rèn (#fb923c)</option>
                    <option value="#c084fc" ${heroSetAura === "#c084fc" ? "selected" : ""}>Nhật Thực (#c084fc)</option>
                  </select>
                </div>
              </div>
            </div>
            <div class="dvw-card">
              <div class="dvw-card-title">Tư Thế, FSM (0-GC) & Hướng</div>
              <div class="dvw-row">
                ${([
                  "idle",
                  "walk",
                  "run",
                  "sprint",
                  "attack",
                  "charge",
                  "dash",
                  "skill_e",
                  "ult_q",
                  "hurt",
                  "downed",
                  "revive",
                  "sit_rest",
                ] as HeroAnimState[])
                  .map(
                    (st) =>
                      `<button class="dvw-btn ${heroAnim === st ? "active" : ""}" data-pose="${st}">${st}</button>`
                  )
                  .join("")}
              </div>
              <div class="dvw-row">
                <div class="dvw-field">
                  <label>Declarative FSM Clip (${Object.keys(HERO_ANIM_CLIPS).length} clips)</label>
                  <select class="dvw-select" id="dvw-hero-fsm">
                    ${(Object.keys(HERO_ANIM_CLIPS) as HeroAnimClipId[])
                      .map(
                        (cid) =>
                          `<option value="${cid}" ${heroFsmClipId === cid ? "selected" : ""}>${cid} (${HERO_ANIM_CLIPS[cid].frames}f@${HERO_ANIM_CLIPS[cid].fps}fps)</option>`
                      )
                      .join("")}
                  </select>
                </div>
                <button class="dvw-btn gold" id="dvw-hero-fsm-fire">▶ Force Clip</button>
                <button class="dvw-btn" id="dvw-hero-fsm-freeze">❄ Freeze 80ms</button>
              </div>
              <div class="dvw-stat" id="dvw-hero-fsm-stat">
                FSM: <strong>${heroFsm.currentClipId}</strong> · Phase: <strong>${heroFsm.getSnapshot().phase}</strong> · Frame: <strong>${heroFsm.getSnapshot().frameIndex}</strong> · Event: <strong>${escapeHtml(lastHeroEvent)}</strong>
              </div>
              <div class="dvw-row">
                ${(["down", "up", "left", "right"] as HeroFacingDir[])
                  .map(
                    (dir) =>
                      `<button class="dvw-btn ${heroDir === dir ? "active" : ""}" data-hdir="${dir}">${dir}</button>`
                  )
                  .join("")}
              </div>
              <div class="dvw-row">
                <div class="dvw-field">
                  <label>Attack Kind</label>
                  <select class="dvw-select" id="dvw-hero-ak">
                    ${attackKinds
                      .map(
                        (ak) =>
                          `<option value="${ak}" ${heroAttackKind === ak ? "selected" : ""}>${ak}</option>`
                      )
                      .join("")}
                  </select>
                </div>
              </div>
              <div class="dvw-row">
                <button class="dvw-btn ${heroHitFlash ? "warn" : ""}" id="dvw-h-flash">Hit Flash</button>
                <button class="dvw-btn ${heroShieldGuard ? "active" : ""}" id="dvw-h-guard">Shield Guard</button>
                <button class="dvw-btn ${heroAegis ? "active" : ""}" id="dvw-h-aegis">Aegis</button>
                <button class="dvw-btn ${heroBuff ? "gold" : ""}" id="dvw-h-buff">ATK Buff</button>
              </div>
            </div>
          `;

          body.querySelectorAll<HTMLButtonElement>("[data-cls]").forEach((b) => {
            b.addEventListener("click", () => {
              heroClass = b.dataset.cls as ClassId;
              heroShowAllClasses = false;
              customEquip = { ...getClassShowcaseEquipment(heroClass) };
              syncHeroEquipmentMeta();
              renderUi();
            });
          });
          body.querySelector("#dvw-hero-all4")?.addEventListener("click", () => {
            heroShowAllClasses = !heroShowAllClasses;
            renderUi();
          });
          body.querySelector("#dvw-preset-showcase")?.addEventListener("click", () => {
            customEquip = { ...getClassShowcaseEquipment(heroClass) };
            syncHeroEquipmentMeta();
            renderUi();
          });
          body.querySelector("#dvw-preset-novice")?.addEventListener("click", () => {
            customEquip = {};
            renderUi();
          });
          body.querySelector("#dvw-hero-dirs4")?.addEventListener("click", () => {
            heroShow4Dirs = !heroShow4Dirs;
            renderUi();
          });
          body.querySelectorAll<HTMLSelectElement>("[data-slot]").forEach((sel) => {
            sel.addEventListener("change", () => {
              const slot = sel.dataset.slot as EquipSlot;
              if (!sel.value) {
                delete customEquip[slot];
              } else {
                customEquip[slot] = {
                  uid: `dev_${slot}`,
                  defId: sel.value,
                  qty: 1,
                  enhanceLevel: heroEnhance,
                  infusedElement: slot === "weapon" && heroInfused ? heroInfused : undefined,
                };
              }
              host.requestRedraw?.();
            });
          });
          body.querySelector<HTMLInputElement>("#dvw-hero-enh")?.addEventListener("input", (e) => {
            heroEnhance = Number((e.target as HTMLInputElement).value);
            syncHeroEquipmentMeta();
            renderUi();
          });
          body.querySelector<HTMLSelectElement>("#dvw-hero-infuse")?.addEventListener("change", (e) => {
            heroInfused = (e.target as HTMLSelectElement).value as InfusableElement | "";
            syncHeroEquipmentMeta();
            host.requestRedraw?.();
          });
          body.querySelector<HTMLSelectElement>("#dvw-hero-aura")?.addEventListener("change", (e) => {
            heroSetAura = (e.target as HTMLSelectElement).value;
            host.requestRedraw?.();
          });
          body.querySelectorAll<HTMLButtonElement>("[data-pose]").forEach((b) => {
            b.addEventListener("click", () => {
              heroAnim = b.dataset.pose as HeroAnimState;
              heroFsmClipId =
                heroAnim === "run"
                  ? "run"
                  : heroAnim === "attack"
                    ? "attack_1"
                    : heroAnim === "charge"
                      ? "charge"
                      : heroAnim === "dash"
                        ? "dash"
                        : "idle";
              heroFsm.request(heroFsmClipId, { force: true, restart: true });
              renderUi();
            });
          });
          body.querySelector<HTMLSelectElement>("#dvw-hero-fsm")?.addEventListener("change", (e) => {
            heroFsmClipId = (e.target as HTMLSelectElement).value as HeroAnimClipId;
            heroFsm.request(heroFsmClipId, { force: true, restart: true });
            if (heroFsmClipId === "walk" || heroFsmClipId === "run" || heroFsmClipId === "sprint") heroAnim = "run";
            else if (heroFsmClipId === "charge") heroAnim = "charge";
            else if (heroFsmClipId === "dash") heroAnim = "dash";
            else if (heroFsmClipId.startsWith("attack_") || heroFsmClipId === "skill_e" || heroFsmClipId === "ult_q") heroAnim = "attack";
            else heroAnim = "idle";
            renderUi();
          });
          body.querySelector("#dvw-hero-fsm-fire")?.addEventListener("click", () => {
            heroFsm.request(heroFsmClipId, { force: true, restart: true });
            host.requestRedraw?.();
          });
          body.querySelector("#dvw-hero-fsm-freeze")?.addEventListener("click", () => {
            heroFsm.applyTargetMicroFreeze(80);
            host.requestRedraw?.();
          });
          body.querySelectorAll<HTMLButtonElement>("[data-hdir]").forEach((b) => {
            b.addEventListener("click", () => {
              heroDir = b.dataset.hdir as HeroFacingDir;
              renderUi();
            });
          });
          body.querySelector<HTMLSelectElement>("#dvw-hero-ak")?.addEventListener("change", (e) => {
            heroAttackKind = (e.target as HTMLSelectElement).value as HeroAttackKind;
            host.requestRedraw?.();
          });
          body.querySelector("#dvw-h-flash")?.addEventListener("click", () => {
            heroHitFlash = !heroHitFlash;
            renderUi();
          });
          body.querySelector("#dvw-h-guard")?.addEventListener("click", () => {
            heroShieldGuard = !heroShieldGuard;
            renderUi();
          });
          body.querySelector("#dvw-h-aegis")?.addEventListener("click", () => {
            heroAegis = !heroAegis;
            renderUi();
          });
          body.querySelector("#dvw-h-buff")?.addEventListener("click", () => {
            heroBuff = !heroBuff;
            renderUi();
          });
        } else if (section === "npc") {
          body.innerHTML = `
            <div class="dvw-card">
              <div class="dvw-card-title">3 NPC PA1 + Summons (Turret & Drone)</div>
              <div class="dvw-row">
                ${(["none", "hover", "active"] as InteractFocusMode[])
                  .map(
                    (fm) =>
                      `<button class="dvw-btn ${npcFocusMode === fm ? "active" : ""}" data-nfocus="${fm}">Focus: ${fm}</button>`
                  )
                  .join("")}
                <button class="dvw-btn" id="dvw-npc-flip">Facing: ${npcFacing > 0 ? "Right" : "Left"}</button>
              </div>
              <div class="dvw-row">
                <button class="dvw-btn ${turretOverclock ? "gold" : ""}" id="dvw-turret-oc">Turret Overclock</button>
                <button class="dvw-btn ${summonHitFlash ? "warn" : ""}" id="dvw-summon-flash">Turret Hit Flash</button>
              </div>
              <div class="dvw-card-title" style="margin-top:6px">Chân Dung Hội Thoại (68×68)</div>
              <div class="dvw-portrait-strip">
                <div class="dvw-portrait-card"><canvas id="dvw-port-elder" width="68" height="68"></canvas><span>Elian</span></div>
                <div class="dvw-portrait-card"><canvas id="dvw-port-blacksmith" width="68" height="68"></canvas><span>Kael</span></div>
                <div class="dvw-portrait-card"><canvas id="dvw-port-merchant" width="68" height="68"></canvas><span>Mira</span></div>
              </div>
            </div>
          `;
          (["elder", "blacksmith", "merchant"] as NpcKind[]).forEach((k) => {
            const cv = body.querySelector<HTMLCanvasElement>(`#dvw-port-${k}`);
            const pctx = cv?.getContext("2d");
            if (pctx) {
              const accent = k === "elder" ? "#5ef2ff" : k === "blacksmith" ? "#ffaa44" : "#ffe066";
              drawPa1NpcPortrait(pctx, k, 68, 0.5, accent);
            }
          });
          body.querySelectorAll<HTMLButtonElement>("[data-nfocus]").forEach((b) => {
            b.addEventListener("click", () => {
              npcFocusMode = b.dataset.nfocus as InteractFocusMode;
              renderUi();
            });
          });
          body.querySelector("#dvw-npc-flip")?.addEventListener("click", () => {
            npcFacing = -npcFacing;
            renderUi();
          });
          body.querySelector("#dvw-turret-oc")?.addEventListener("click", () => {
            turretOverclock = !turretOverclock;
            renderUi();
          });
          body.querySelector("#dvw-summon-flash")?.addEventListener("click", () => {
            summonHitFlash = !summonHitFlash;
            renderUi();
          });
        } else if (section === "enemy") {
          const def = ENEMIES[selectedEnemyId];
          const size = getCodixelEnemySize(selectedEnemyId);
          body.innerHTML = `
            <div class="dvw-card">
              <div class="dvw-card-title">23 Quái & Boss (${enemyIds.length} Loài)</div>
              <div class="dvw-row">
                <button class="dvw-btn ${enemyAllGrid ? "gold" : ""}" id="dvw-e-grid">Xem Tất Cả 23 Quái</button>
                <button class="dvw-btn ${enemyMoving ? "active" : ""}" id="dvw-e-move">Moving</button>
                <button class="dvw-btn ${enemyHitFlash ? "warn" : ""}" id="dvw-e-flash">Hit Flash</button>
                <button class="dvw-btn ${enemyGuard ? "active" : ""}" id="dvw-e-guard">Guard</button>
                <button class="dvw-btn ${enemyAlert ? "gold" : ""}" id="dvw-e-alert">Alert !</button>
              </div>
              <div class="dvw-row">
                ${(["down", "up", "left", "right"] as EnemyFacingDir[])
                  .map(
                    (d) =>
                      `<button class="dvw-btn ${enemyDir === d ? "active" : ""}" data-edir="${d}">${d}</button>`
                  )
                  .join("")}
              </div>
              <div class="dvw-row">
                <div class="dvw-field">
                  <label>Animation Kind</label>
                  <select class="dvw-select" id="dvw-e-anim">
                    ${enemyAnimKinds
                      .map((ak) => `<option value="${ak}" ${enemyAnim === ak ? "selected" : ""}>${ak}</option>`)
                      .join("")}
                  </select>
                </div>
                <div class="dvw-field">
                  <label>Enemy/Boss FSM (${Object.keys(BOSS_ANIM_CLIPS).length} clips)</label>
                  <select class="dvw-select" id="dvw-e-fsm">
                    ${(Object.keys(BOSS_ANIM_CLIPS) as BossAnimClipId[])
                      .map(
                        (cid) =>
                          `<option value="${cid}" ${enemyFsmClipId === cid ? "selected" : ""}>${cid}</option>`
                      )
                      .join("")}
                  </select>
                </div>
              </div>
              <div class="dvw-stat" id="dvw-e-fsm-stat">
                FSM: <strong>${bossFsm.currentClipId}</strong> · Phase: <strong>${bossFsm.getSnapshot().phase}</strong> · Event: <strong>${escapeHtml(lastEnemyEvent)}</strong>
              </div>
              <div class="dvw-stat">
                <strong>${escapeHtml(def.name)}</strong> · LV.${def.level} · HP ${def.maxHp} · Radius ${def.radius}px · Sprite ${size ? `${size.w}×${size.h}` : "fallback"}
              </div>
              <div class="dvw-list">
                ${enemyIds
                  .map((id) => {
                    const e = ENEMIES[id];
                    return `<button class="dvw-list-item ${id === selectedEnemyId && !enemyAllGrid ? "active" : ""}" data-eid="${id}">
                      <span>${escapeHtml(e.name)}</span>
                      <span style="color:#9aa7cc">${e.biome} · LV.${e.level}</span>
                    </button>`;
                  })
                  .join("")}
              </div>
            </div>
          `;
          body.querySelector("#dvw-e-grid")?.addEventListener("click", () => {
            enemyAllGrid = !enemyAllGrid;
            renderUi();
          });
          body.querySelector("#dvw-e-move")?.addEventListener("click", () => {
            enemyMoving = !enemyMoving;
            renderUi();
          });
          body.querySelector("#dvw-e-flash")?.addEventListener("click", () => {
            enemyHitFlash = !enemyHitFlash;
            renderUi();
          });
          body.querySelector("#dvw-e-guard")?.addEventListener("click", () => {
            enemyGuard = !enemyGuard;
            renderUi();
          });
          body.querySelector("#dvw-e-alert")?.addEventListener("click", () => {
            enemyAlert = !enemyAlert;
            renderUi();
          });
          body.querySelectorAll<HTMLButtonElement>("[data-edir]").forEach((b) => {
            b.addEventListener("click", () => {
              enemyDir = b.dataset.edir as EnemyFacingDir;
              renderUi();
            });
          });
          body.querySelector<HTMLSelectElement>("#dvw-e-anim")?.addEventListener("change", (e) => {
            enemyAnim = (e.target as HTMLSelectElement).value as EnemyAnimKind;
            host.requestRedraw?.();
          });
          body.querySelector<HTMLSelectElement>("#dvw-e-fsm")?.addEventListener("change", (e) => {
            enemyFsmClipId = (e.target as HTMLSelectElement).value as BossAnimClipId;
            bossFsm.request(enemyFsmClipId, { force: true, restart: true });
            renderUi();
          });
          body.querySelectorAll<HTMLButtonElement>("[data-eid]").forEach((b) => {
            b.addEventListener("click", () => {
              selectedEnemyId = b.dataset.eid!;
              enemyAllGrid = false;
              renderUi();
            });
          });
        } else if (section === "chest") {
          body.innerHTML = `
            <div class="dvw-card">
              <div class="dvw-card-title">Rương 6 Rarity + Stash + Gacha Altar</div>
              <div class="dvw-row">
                ${(["locked", "unlocked", "opened"] as const)
                  .map(
                    (st) =>
                      `<button class="dvw-btn ${chestState === st ? "active" : ""}" data-cst="${st}">${st}</button>`
                  )
                  .join("")}
                <button class="dvw-btn gold" id="dvw-chest-pop">▶ Hiệu Ứng Bật Nắp (0.28s)</button>
              </div>
              <div class="dvw-row">
                ${(["none", "hover", "active"] as InteractFocusMode[])
                  .map(
                    (fm) =>
                      `<button class="dvw-btn ${chestFocus === fm ? "active" : ""}" data-cfoc="${fm}">Focus: ${fm}</button>`
                  )
                  .join("")}
              </div>
              <div class="dvw-row">
                <button class="dvw-btn ${stashNeedsStarter ? "gold" : ""}" id="dvw-stash-tog">Stash: ${stashNeedsStarter ? "Starter" : "Normal"}</button>
                <button class="dvw-btn ${gachaOpen ? "active" : ""}" id="dvw-gacha-tog">Gacha Altar: ${gachaOpen ? "Open" : "Idle"}</button>
              </div>
            </div>
          `;
          body.querySelectorAll<HTMLButtonElement>("[data-cst]").forEach((b) => {
            b.addEventListener("click", () => {
              chestState = b.dataset.cst as "locked" | "unlocked" | "opened";
              chestOpenedAt = -10;
              renderUi();
            });
          });
          body.querySelector("#dvw-chest-pop")?.addEventListener("click", () => {
            chestState = "opened";
            chestOpenedAt = performance.now() / 1000;
            renderUi();
          });
          body.querySelectorAll<HTMLButtonElement>("[data-cfoc]").forEach((b) => {
            b.addEventListener("click", () => {
              chestFocus = b.dataset.cfoc as InteractFocusMode;
              renderUi();
            });
          });
          body.querySelector("#dvw-stash-tog")?.addEventListener("click", () => {
            stashNeedsStarter = !stashNeedsStarter;
            renderUi();
          });
          body.querySelector("#dvw-gacha-tog")?.addEventListener("click", () => {
            gachaOpen = !gachaOpen;
            renderUi();
          });
        } else if (section === "pillar") {
          body.innerHTML = `
            <div class="dvw-card">
              <div class="dvw-card-title">Trụ Sắc Màu 9 Biome + 9 Arena Totem</div>
              <div class="dvw-row">
                <button class="dvw-btn ${waypointUnlocked ? "good" : ""}" id="dvw-wp-ul">Waypoint: ${waypointUnlocked ? "Activated" : "Dormant"}</button>
                <button class="dvw-btn ${waypointRespawn ? "gold" : ""}" id="dvw-wp-rp">Respawn Crown</button>
              </div>
              <div class="dvw-row">
                ${(["none", "hover", "active"] as InteractFocusMode[])
                  .map(
                    (fm) =>
                      `<button class="dvw-btn ${waypointFocus === fm ? "active" : ""}" data-wfoc="${fm}">Focus: ${fm}</button>`
                  )
                  .join("")}
              </div>
              <div class="dvw-row">
                <button class="dvw-btn ${totemLit ? "good" : ""}" id="dvw-totem-lit">Totem: ${totemLit ? "Lit (4f)" : "Unlit"}</button>
                <button class="dvw-btn ${totemHitFlash ? "warn" : ""}" id="dvw-totem-flash">Totem Hit Flash</button>
              </div>
            </div>
          `;
          body.querySelector("#dvw-wp-ul")?.addEventListener("click", () => {
            waypointUnlocked = !waypointUnlocked;
            renderUi();
          });
          body.querySelector("#dvw-wp-rp")?.addEventListener("click", () => {
            waypointRespawn = !waypointRespawn;
            renderUi();
          });
          body.querySelectorAll<HTMLButtonElement>("[data-wfoc]").forEach((b) => {
            b.addEventListener("click", () => {
              waypointFocus = b.dataset.wfoc as InteractFocusMode;
              renderUi();
            });
          });
          body.querySelector("#dvw-totem-lit")?.addEventListener("click", () => {
            totemLit = !totemLit;
            renderUi();
          });
          body.querySelector("#dvw-totem-flash")?.addEventListener("click", () => {
            totemHitFlash = !totemHitFlash;
            renderUi();
          });
        } else {
          body.innerHTML = `
            <div class="dvw-card">
              <div class="dvw-card-title">Portal 9 Map + Mỏ Khoáng 3 Pha Tái Sinh</div>
              <div class="dvw-row">
                <button class="dvw-btn ${portalLocked ? "warn" : "good"}" id="dvw-pt-lock">Portal: ${portalLocked ? "Locked" : "Open"}</button>
                ${(["none", "hover", "active"] as InteractFocusMode[])
                  .map(
                    (fm) =>
                      `<button class="dvw-btn ${portalFocus === fm ? "active" : ""}" data-pfoc="${fm}">${fm}</button>`
                  )
                  .join("")}
              </div>
              <div class="dvw-row">
                ${mineKinds
                  .map(
                    (mk) =>
                      `<button class="dvw-btn ${selectedMine === mk ? "active" : ""}" data-mine="${mk}">${mk.replace("_", " ")}</button>`
                  )
                  .join("")}
              </div>
              <div class="dvw-row">
                <button class="dvw-btn ${loreRead ? "good" : ""}" id="dvw-lore-tog">Bia Ký: ${loreRead ? "Đã Đọc" : "Chưa Đọc"}</button>
                <button class="dvw-btn ${noticeRead ? "good" : ""}" id="dvw-notice-tog">Bảng Tin: ${noticeRead ? "Read" : "Unread"}</button>
              </div>
              <div class="dvw-row">
                ${(["ready", "active", "completed"] as const)
                  .map(
                    (tp) =>
                      `<button class="dvw-btn ${trialPhase === tp ? "active" : ""}" data-trial="${tp}">Bệ: ${tp}</button>`
                  )
                  .join("")}
              </div>
            </div>
          `;
          body.querySelector("#dvw-pt-lock")?.addEventListener("click", () => {
            portalLocked = !portalLocked;
            renderUi();
          });
          body.querySelectorAll<HTMLButtonElement>("[data-pfoc]").forEach((b) => {
            b.addEventListener("click", () => {
              portalFocus = b.dataset.pfoc as InteractFocusMode;
              renderUi();
            });
          });
          body.querySelectorAll<HTMLButtonElement>("[data-mine]").forEach((b) => {
            b.addEventListener("click", () => {
              selectedMine = b.dataset.mine as MineKind;
              renderUi();
            });
          });
          body.querySelector("#dvw-lore-tog")?.addEventListener("click", () => {
            loreRead = !loreRead;
            renderUi();
          });
          body.querySelector("#dvw-notice-tog")?.addEventListener("click", () => {
            noticeRead = !noticeRead;
            renderUi();
          });
          body.querySelectorAll<HTMLButtonElement>("[data-trial]").forEach((b) => {
            b.addEventListener("click", () => {
              trialPhase = b.dataset.trial as "ready" | "active" | "completed";
              renderUi();
            });
          });
        }
        host.requestRedraw?.();
      };

      renderUi();
    },
    renderCanvas(ctx, dt, elapsed, host) {
      const bleached = !host.restoredZone;
      const heroSnap = heroFsm.step(dt, (ev) => {
        lastHeroEvent = `${ev.kind}@f${ev.frame}`;
        if (ev.kind === "onVfxFrame" && !host.paused) {
          host.vfx.spawnPooled("hit-cyan", { x: 325, y: 175 });
        }
      });
      const enemySnap = bossFsm.step(dt, (ev) => {
        lastEnemyEvent = `${ev.kind}@f${ev.frame}`;
      });
      const fsmStatEl = document.querySelector<HTMLElement>("#dvw-hero-fsm-stat");
      if (fsmStatEl) {
        fsmStatEl.innerHTML = `FSM: <strong>${heroSnap.currentClipId}</strong> · Phase: <strong>${heroSnap.phase}</strong> · F: <strong>${heroSnap.frameIndex}</strong> · Sq: <strong>${heroSnap.squashX.toFixed(2)}×${heroSnap.squashY.toFixed(2)}</strong> · Ev: <strong>${escapeHtml(lastHeroEvent)}</strong>`;
      }
      const walkFrame =
        heroAnim === "run" || heroAnim === "idle"
          ? heroSnap.frameIndex & 3
          : Math.floor(elapsed * 4.5) & 3;
      const attackProg =
        heroAnim === "attack" && !HERO_ANIM_CLIPS[heroSnap.currentClipId]?.loop
          ? heroSnap.normalizedTime
          : (elapsed * 1.4) % 1;

      if (section === "hero") {
        if (heroShowAllClasses) {
          CLASSES.forEach((c, idx) => {
            const x = 90 + idx * 100;
            const y = 175;
            const eq = getClassShowcaseEquipment(c.id);
            drawPaperDollHero(ctx, {
              classId: c.id,
              equipment: eq,
              x,
              y,
              scale: 2,
              walkFrame,
              facing: heroDir === "left" ? -1 : 1,
              facingDir: heroDir,
              animState: heroAnim,
              attackKind: heroAttackKind,
              attackProgress: attackProg,
              hitFlash: heroHitFlash,
              bleached,
              time: elapsed,
              aegisActive: heroAegis,
              buffActive: heroBuff,
              shieldGuard: heroShieldGuard,
              setAuraColor: heroSetAura || null,
            });
            drawCanvasLabel(ctx, c.name, x, y + 12, c.accent);
            if (host.showHitbox) drawHitboxCircle(ctx, x, y, 5.5);
          });
        } else if (heroShow4Dirs) {
          const dirs: HeroFacingDir[] = ["down", "up", "left", "right"];
          dirs.forEach((dir, idx) => {
            const x = 96 + idx * 96;
            const y = 175;
            drawPaperDollHero(ctx, {
              classId: heroClass,
              equipment: customEquip,
              x,
              y,
              scale: 2,
              walkFrame,
              facing: dir === "left" ? -1 : 1,
              facingDir: dir,
              animState: heroAnim,
              attackKind: heroAttackKind,
              attackProgress: attackProg,
              hitFlash: heroHitFlash,
              bleached,
              time: elapsed,
              aegisActive: heroAegis,
              buffActive: heroBuff,
              shieldGuard: heroShieldGuard,
              setAuraColor: heroSetAura || null,
            });
            drawCanvasLabel(ctx, dir.toUpperCase(), x, y + 12);
            if (host.showHitbox) drawHitboxCircle(ctx, x, y, 5.5);
          });
        } else {
          // 1x gameplay true scale + 2x close-up inspection
          drawPaperDollHero(ctx, {
            classId: heroClass,
            equipment: customEquip,
            x: 160,
            y: 165,
            scale: 1,
            walkFrame,
            facing: heroDir === "left" ? -1 : 1,
            facingDir: heroDir,
            animState: heroAnim,
            attackKind: heroAttackKind,
            attackProgress: attackProg,
            hitFlash: heroHitFlash,
            bleached,
            time: elapsed,
            aegisActive: heroAegis,
            buffActive: heroBuff,
            shieldGuard: heroShieldGuard,
            setAuraColor: heroSetAura || null,
          });
          drawCanvasLabel(ctx, "1x GAMEPLAY", 160, 178, "#4be8ff");
          if (host.showHitbox) drawHitboxCircle(ctx, 160, 165, 5.5);

          ctx.save();
          ctx.translate(310, 185);
          ctx.scale(heroSnap.squashX, heroSnap.squashY);
          drawPaperDollHero(ctx, {
            classId: heroClass,
            equipment: customEquip,
            x: 0,
            y: 0,
            scale: 2,
            walkFrame,
            facing: heroDir === "left" ? -1 : 1,
            facingDir: heroDir,
            animState: heroAnim,
            attackKind: heroAttackKind,
            attackProgress: attackProg,
            hitFlash: heroHitFlash,
            bleached,
            time: elapsed,
            aegisActive: heroAegis,
            buffActive: heroBuff,
            shieldGuard: heroShieldGuard,
            setAuraColor: heroSetAura || null,
          });
          ctx.restore();
          drawCanvasLabel(
            ctx,
            `2x ${heroClass.toUpperCase()} +${heroEnhance} · ${heroSnap.currentClipId}[${heroSnap.phase}]`,
            310,
            198,
            "#ffe066"
          );
          if (host.showHitbox) drawHitboxCircle(ctx, 310, 185, 11);
        }
      } else if (section === "npc") {
        const npcs: { kind: NpcKind; label: string; accent: string; x: number }[] = [
          { kind: "elder", label: "ELIAN", accent: "#5ef2ff", x: 90 },
          { kind: "blacksmith", label: "KAEL", accent: "#ffaa44", x: 200 },
          { kind: "merchant", label: "MIRA", accent: "#ffe066", x: 310 },
        ];
        for (const n of npcs) {
          drawPa1Npc(ctx, n.kind, {
            x: n.x,
            y: 130,
            facing: npcFacing,
            drawScale: 2,
            time: elapsed,
            bleached,
            focusMode: npcFocusMode,
            accentHex: n.accent,
          });
          drawPa1NpcPortrait(portraitCtx, n.kind, 68, elapsed, n.accent);
          ctx.drawImage(portraitCanvas, n.x - 34, 154);
          drawCanvasLabel(ctx, n.label, n.x, 136, n.accent);
          if (host.showHitbox) drawHitboxCircle(ctx, n.x, 130, 8);
        }
        drawPa1Turret(ctx, 415, 118, {
          time: elapsed,
          overclocked: turretOverclock,
          hitFlash: summonHitFlash,
          bleached,
        });
        drawCanvasLabel(ctx, turretOverclock ? "TURRET (OC)" : "TURRET", 415, 126, "#44ee88");
        drawPa1Drone(ctx, 415, 185 + Math.round(Math.sin(elapsed * 5.5) * 4), {
          time: elapsed,
          bleached,
        });
        drawCanvasLabel(ctx, "DRONE", 415, 200, "#5ef2ff");
      } else if (section === "enemy") {
        if (enemyAllGrid) {
          const cols = 6;
          enemyIds.forEach((id, idx) => {
            const def = ENEMIES[id];
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const x = 44 + col * 78;
            const y = 62 + row * 62;
            const drew = drawCodixelEnemy(ctx, {
              defId: id,
              uid: idx + 1,
              x,
              y,
              facingDir: enemyDir,
              animKind: enemyAnim,
              animProgress: (elapsed * 1.1) % 1,
              animAngle: 0,
              walkTime: elapsed,
              isMoving: enemyMoving,
              isBoss: id.startsWith("boss_"),
              hitFlash: enemyHitFlash,
              guardTime: enemyGuard ? 1 : 0,
              dashTime: 0,
              dashVx: 0,
              dashVy: 0,
              time: elapsed,
              alertTimer: enemyAlert ? 0.5 : 0,
            });
            if (!drew) {
              const spr = sprites.getEnemy(id, Math.floor(elapsed * 4));
              ctx.drawImage(spr.right, Math.round(x - spr.w / 2), Math.round(y - spr.h));
            }
            drawCanvasLabel(ctx, id.replace(/^boss_/, "B:"), x, y + 3, id.startsWith("boss_") ? "#ff5c7c" : "#cbd5e1");
            if (host.showHitbox) drawHitboxCircle(ctx, x, y, def.radius);
          });
        } else {
          const def = ENEMIES[selectedEnemyId];
          const enemyStatEl = document.querySelector<HTMLElement>("#dvw-e-fsm-stat");
          if (enemyStatEl) {
            enemyStatEl.innerHTML = `FSM: <strong>${enemySnap.currentClipId}</strong> · Phase: <strong>${enemySnap.phase}</strong> · F: <strong>${enemySnap.frameIndex}</strong> · Ev: <strong>${escapeHtml(lastEnemyEvent)}</strong>`;
          }
          const dirs: EnemyFacingDir[] = ["down", "up", "left", "right"];
          dirs.forEach((d, idx) => {
            const x = 96 + idx * 96;
            const y = 165;
            ctx.save();
            ctx.translate(x, y);
            ctx.scale(enemySnap.squashX, enemySnap.squashY);
            const drew = drawCodixelEnemy(ctx, {
              defId: selectedEnemyId,
              uid: idx + 10,
              x: 0,
              y: 0,
              facingDir: d,
              animKind: enemyAnim,
              animProgress: !BOSS_ANIM_CLIPS[enemySnap.currentClipId]?.loop ? enemySnap.normalizedTime : (elapsed * 0.9) % 1,
              animAngle: d === "left" ? Math.PI : d === "up" ? -Math.PI / 2 : d === "down" ? Math.PI / 2 : 0,
              walkTime: elapsed,
              isMoving: enemyMoving,
              isBoss: selectedEnemyId.startsWith("boss_"),
              hitFlash: enemyHitFlash,
              guardTime: enemyGuard ? 1 : 0,
              dashTime: 0,
              dashVx: 0,
              dashVy: 0,
              time: elapsed,
              alertTimer: enemyAlert ? 0.45 : 0,
            });
            if (!drew) {
              const spr = sprites.getEnemy(selectedEnemyId, enemySnap.frameIndex);
              ctx.drawImage(spr.right, Math.round(-spr.w / 2), Math.round(-spr.h));
            }
            ctx.restore();
            drawCanvasLabel(ctx, d.toUpperCase(), x, y + 10, "#ffe066");
            if (host.showHitbox) drawHitboxCircle(ctx, x, y, def.radius);
          });
          drawCanvasLabel(
            ctx,
            `${selectedEnemyId} (LV.${def.level} · R=${def.radius}px) · ${enemySnap.currentClipId}[${enemySnap.phase}]`,
            240,
            224,
            "#4be8ff"
          );
        }
      } else if (section === "chest") {
        const fakeTime =
          chestState === "opened" && chestOpenedAt > 0
            ? chestOpenedAt + Math.min(0.4, (performance.now() / 1000) - chestOpenedAt)
            : elapsed;
        rarities.forEach((rar, idx) => {
          const x = 58 + idx * 72;
          const y = 104;
          drawPa1CampChest(ctx, {
            x,
            y,
            rarity: rar,
            state: chestState,
            openedAt: chestOpenedAt > 0 ? chestOpenedAt : undefined,
            time: fakeTime,
            focusMode: chestFocus,
          });
          drawCanvasLabel(ctx, rar.toUpperCase(), x, y + 10, RARITY_INFO[rar].color);
          if (host.showHitbox) drawHitboxCircle(ctx, x, y, 12);
        });
        drawPa1StashChest(ctx, {
          x: 165,
          y: 215,
          needsStarterStash: stashNeedsStarter,
          modalOpen: false,
          time: elapsed,
          focusMode: chestFocus,
        });
        drawCanvasLabel(ctx, "PERSONAL STASH", 165, 226, "#5ef2ff");
        drawPa1GachaAltar(ctx, {
          x: 315,
          y: 215,
          modalOpen: gachaOpen,
          time: elapsed,
          focusMode: chestFocus,
        });
        drawCanvasLabel(ctx, "GACHA ALTAR", 315, 226, "#ff99cc");
      } else if (section === "pillar") {
        mapIds.forEach((m, idx) => {
          const x = 40 + idx * 50;
          const y = 112;
          drawPa1Waypoint(ctx, {
            x,
            y,
            theme: m,
            unlocked: waypointUnlocked,
            isRespawnPoint: waypointRespawn && idx === 0,
            time: elapsed,
            focusMode: waypointFocus,
          });
          drawCanvasLabel(ctx, m, x, y + 8, "#4be8ff");
        });
        elements.forEach((el, idx) => {
          const x = 40 + idx * 50;
          const y = 218;
          drawPa1ArenaTotem(ctx, {
            x,
            y,
            element: el,
            lit: totemLit,
            hitFlash: totemHitFlash,
            time: elapsed,
          });
          drawCanvasLabel(ctx, el.toUpperCase(), x, y + 8, ELEMENT_META[el].color);
        });
      } else {
        mapIds.forEach((m, idx) => {
          const x = 42 + idx * 49;
          const y = 96;
          drawPa1Portal(ctx, {
            x,
            y,
            toMapId: m,
            locked: portalLocked,
            time: elapsed,
            focusMode: portalFocus,
          });
          if (idx % 2 === 0 || portalFocus !== "none") {
            drawPa1PortalPlaque(ctx, x, y + 26, m, portalLocked);
          }
        });

        const mineTimers = [
          { label: "INTACT", alive: true, timer: 0 },
          { label: "REGEN 1", alive: false, timer: 25 },
          { label: "REGEN 2", alive: false, timer: 15 },
          { label: "REGEN 3", alive: false, timer: 5 },
        ];
        mineTimers.forEach((st, idx) => {
          const x = 58 + idx * 62;
          const y = 212;
          drawPa1MineNode(ctx, {
            x,
            y,
            kind: selectedMine,
            alive: st.alive,
            hp: st.alive ? 100 : 0,
            maxHp: 100,
            respawnTimer: st.timer,
            respawnSec: 30,
            time: elapsed,
          });
          drawCanvasLabel(ctx, st.label, x, y + 10, "#ffe066");
        });

        drawPa1LoreTablet(ctx, { x: 312, y: 212, read: loreRead, time: elapsed });
        drawCanvasLabel(ctx, "LORE", 312, 222);
        drawPa1TrialShrine(ctx, {
          x: 362,
          y: 212,
          completed: trialPhase === "completed",
          active: trialPhase === "active",
          time: elapsed,
        });
        drawCanvasLabel(ctx, "TRIAL", 362, 222);
        drawPa1ClassAltar(ctx, { x: 412, y: 212, time: elapsed });
        drawCanvasLabel(ctx, "CLASS", 412, 222);
        drawPa1NoticeBoard(ctx, { x: 454, y: 212, read: noticeRead, time: elapsed });
        drawCanvasLabel(ctx, "BOARD", 454, 222);
      }
    },
  };
}

// =========================================================================
// TAB 2: VFX & PRESETS (74 PIXELFX_MODS & 74 ATLAS_PRESETS)
// =========================================================================

function createVfxBrowserTab(): BuiltinTabEntry {
  const modIds = Object.keys(PIXELFX_MODS);
  const presetIds = Object.keys(ATLAS_PRESETS);
  const palNames = Object.keys(PAL) as (keyof typeof PAL)[];

  let sourceKind: "all" | "live" | "atlas" = "all";
  let search = "";
  let selectedType: "live" | "atlas" = "live";
  let selectedKey = modIds[0] ?? "pixtel/color-wave";
  let selectedPal: string = "default";
  let angleDeg = 0;
  let scale = 1;
  let layer: "front" | "back" = "front";
  let autoLoop = false;
  let autoTimer = 0;
  let showDummy = true;
  let selectedReactionKey = REACTION_SPECS[0]?.key ?? "fire+ice";

  const fireAt = (host: DevWorkbenchHost, x: number, y: number) => {
    const angle = (angleDeg * Math.PI) / 180;
    const palette = selectedPal !== "default" ? PAL[selectedPal as keyof typeof PAL] : undefined;
    if (selectedType === "live") {
      host.vfx.spawnLive(selectedKey, {
        x,
        y,
        angle,
        options: {
          ...(palette ? { palette } : {}),
          light: host.reducedFlash ? 0.45 : host.qualityTier === "low" ? 0.5 : 1,
        },
      });
    } else {
      host.vfx.spawnPooled(selectedKey, {
        x,
        y,
        angle,
        scale,
        layer,
        alpha: host.reducedFlash ? 0.8 : 1,
      });
    }
  };

  return {
    id: "vfx-presets",
    phase: "G2",
    title: "VFX & Presets",
    description: `Duyệt & bắn thử toàn bộ ${modIds.length} PIXELFX_MODS và ${presetIds.length} ATLAS_PRESETS trên sàn lưới 16px.`,
    builtin: true,
    order: 2,
    onCanvasClick(wx, wy, host) {
      fireAt(host, wx, wy);
    },
    mount(container, host) {
      const renderUi = () => {
        const q = search.trim().toLowerCase();
        const items: { type: "live" | "atlas"; key: string }[] = [];
        if (sourceKind !== "atlas") {
          for (const k of modIds) {
            if (!q || k.toLowerCase().includes(q)) items.push({ type: "live", key: k });
          }
        }
        if (sourceKind !== "live") {
          for (const k of presetIds) {
            if (!q || k.toLowerCase().includes(q)) items.push({ type: "atlas", key: k });
          }
        }

        const modMeta = selectedType === "live" ? PIXELFX_MODS[selectedKey]?.meta : undefined;
        const presetMeta = selectedType === "atlas" ? ATLAS_PRESETS[selectedKey] : undefined;

        container.innerHTML = `
          <div class="dvw-card">
            <div class="dvw-card-title">Thư Viện VFX (${modIds.length} Live · ${presetIds.length} Atlas)</div>
            <div class="dvw-row">
              <button class="dvw-btn ${sourceKind === "all" ? "active" : ""}" data-sk="all">Tất cả (${modIds.length + presetIds.length})</button>
              <button class="dvw-btn ${sourceKind === "live" ? "active" : ""}" data-sk="live">PIXELFX_MODS (${modIds.length})</button>
              <button class="dvw-btn ${sourceKind === "atlas" ? "active" : ""}" data-sk="atlas">ATLAS_PRESETS (${presetIds.length})</button>
            </div>
            <input id="dvw-vfx-search" class="dvw-input" placeholder="Tìm theo tên hiệu ứng (vd: slash, frost, beam, loot)..." value="${escapeHtml(search)}" />
            <div class="dvw-list" id="dvw-vfx-list">
              ${items
                .map(
                  (it) => `<button class="dvw-list-item ${it.type === selectedType && it.key === selectedKey ? "active" : ""}" data-vt="${it.type}" data-vk="${escapeHtml(it.key)}">
                    <span>${escapeHtml(it.key)}</span>
                    <span style="color:${it.type === "live" ? "#4be8ff" : "#ffe066"}">${it.type.toUpperCase()}</span>
                  </button>`
                )
                .join("")}
            </div>
          </div>
          <div class="dvw-card">
            <div class="dvw-card-title">Tham Số Bắn Thử (Click lên Canvas hoặc bấm nút)</div>
            <div class="dvw-stat">
              Đang chọn: <strong>${escapeHtml(selectedKey)}</strong>
              ${modMeta ? `· ${modMeta.duration ?? 1}s · ${modMeta.loop ? "Loop" : "One-shot"}` : ""}
              ${presetMeta ? `· ${presetMeta.opts.fps ?? 18} FPS · scale ${presetMeta.opts.downscale ?? 1}` : ""}
            </div>
            <div class="dvw-row">
              <div class="dvw-field">
                <label>Palette Override</label>
                <select class="dvw-select" id="dvw-vfx-pal">
                  <option value="default" ${selectedPal === "default" ? "selected" : ""}>Default</option>
                  ${palNames
                    .map((p) => `<option value="${p}" ${selectedPal === p ? "selected" : ""}>PAL.${p}</option>`)
                    .join("")}
                </select>
              </div>
              <div class="dvw-field">
                <label>Layer (Atlas)</label>
                <select class="dvw-select" id="dvw-vfx-layer">
                  <option value="front" ${layer === "front" ? "selected" : ""}>front</option>
                  <option value="back" ${layer === "back" ? "selected" : ""}>back</option>
                </select>
              </div>
            </div>
            <div class="dvw-row">
              <div class="dvw-field">
                <label>Góc: ${angleDeg}°</label>
                <input id="dvw-vfx-ang" type="range" min="0" max="360" step="15" value="${angleDeg}" />
              </div>
              <div class="dvw-field">
                <label>Scale: ${scale.toFixed(2)}x</label>
                <input id="dvw-vfx-scl" type="range" min="0.5" max="2" step="0.1" value="${scale}" />
              </div>
            </div>
            <div class="dvw-row">
              <button class="dvw-btn gold" id="dvw-vfx-fire">⚡ Bắn tại Tâm (240, 145)</button>
              <button class="dvw-btn ${autoLoop ? "active" : ""}" id="dvw-vfx-loop">Auto-Fire: ${autoLoop ? "ON" : "OFF"}</button>
              <button class="dvw-btn ${showDummy ? "active" : ""}" id="dvw-vfx-dummy">Hero/Dummy</button>
              <button class="dvw-btn warn" id="dvw-vfx-clear">Xóa VFX</button>
            </div>
          </div>
          <div class="dvw-card">
            <div class="dvw-card-title">Kiểm Tra Chữ Nổi & ${REACTION_SPECS.length} Phản Ứng Nguyên Tố</div>
            <div class="dvw-row">
              <button class="dvw-btn" data-txt="GỤC!">GỤC!</button>
              <button class="dvw-btn" data-txt="SỐC NHIỆT 640!">SỐC NHIỆT</button>
              <button class="dvw-btn" data-txt="PHÁ GIÁP!">PHÁ GIÁP!</button>
              <button class="dvw-btn" data-txt="Ư Ơ Ễ Ặ">Ư Ơ Ễ Ặ</button>
            </div>
            <div class="dvw-row">
              <div class="dvw-field">
                <label>Phản Ứng (${REACTION_SPECS.length} cặp)</label>
                <select class="dvw-select" id="dvw-vfx-rx-sel">
                  ${REACTION_SPECS.map(
                    (r) =>
                      `<option value="${escapeHtml(r.key)}" ${r.key === selectedReactionKey ? "selected" : ""}>[${r.key}] ${escapeHtml(r.vnName)} (${r.radiusPx}px)</option>`
                  ).join("")}
                </select>
              </div>
              <button class="dvw-btn gold" id="dvw-vfx-rx">⚡ Kích Nổ Phản Ứng</button>
            </div>
          </div>
        `;

        container.querySelectorAll<HTMLButtonElement>("[data-sk]").forEach((b) => {
          b.addEventListener("click", () => {
            sourceKind = b.dataset.sk as "all" | "live" | "atlas";
            renderUi();
          });
        });
        container.querySelector<HTMLInputElement>("#dvw-vfx-search")?.addEventListener("input", (e) => {
          search = (e.target as HTMLInputElement).value;
          renderUi();
        });
        container.querySelectorAll<HTMLButtonElement>("[data-vk]").forEach((b) => {
          b.addEventListener("click", () => {
            selectedType = b.dataset.vt as "live" | "atlas";
            selectedKey = b.dataset.vk!;
            fireAt(host, 240, 145);
            host.requestRedraw?.();
            renderUi();
          });
        });
        container.querySelector<HTMLSelectElement>("#dvw-vfx-pal")?.addEventListener("change", (e) => {
          selectedPal = (e.target as HTMLSelectElement).value;
          host.requestRedraw?.();
        });
        container.querySelector<HTMLSelectElement>("#dvw-vfx-layer")?.addEventListener("change", (e) => {
          layer = (e.target as HTMLSelectElement).value as "front" | "back";
          host.requestRedraw?.();
        });
        container.querySelector<HTMLInputElement>("#dvw-vfx-ang")?.addEventListener("input", (e) => {
          angleDeg = Number((e.target as HTMLInputElement).value);
          renderUi();
        });
        container.querySelector<HTMLInputElement>("#dvw-vfx-scl")?.addEventListener("input", (e) => {
          scale = Number((e.target as HTMLInputElement).value);
          renderUi();
        });
        container.querySelector("#dvw-vfx-fire")?.addEventListener("click", () => {
          fireAt(host, 240, 145);
          host.requestRedraw?.();
        });
        container.querySelector("#dvw-vfx-loop")?.addEventListener("click", () => {
          autoLoop = !autoLoop;
          autoTimer = 0;
          renderUi();
        });
        container.querySelector("#dvw-vfx-dummy")?.addEventListener("click", () => {
          showDummy = !showDummy;
          renderUi();
        });
        container.querySelector("#dvw-vfx-clear")?.addEventListener("click", () => {
          host.vfx.clearAll();
          host.requestRedraw?.();
        });
        container.querySelectorAll<HTMLButtonElement>("[data-txt]").forEach((b) => {
          b.addEventListener("click", () => {
            host.vfx.spawnDamageText(240, 125, b.dataset.txt!, { crit: true, color: "#ffe066" });
            host.requestRedraw?.();
          });
        });
        container.querySelector<HTMLSelectElement>("#dvw-vfx-rx-sel")?.addEventListener("change", (e) => {
          selectedReactionKey = (e.target as HTMLSelectElement).value;
        });
        container.querySelector("#dvw-vfx-rx")?.addEventListener("click", () => {
          const rx = REACTION_SPECS.find((r) => r.key === selectedReactionKey) ?? REACTION_SPECS[0];
          const elems = rx.elements;
          const fxForEl = (el: string) =>
            el === "fire"
              ? "explode-fire"
              : el === "ice"
                ? "ice-shatter"
                : el === "volt"
                  ? "zap-hit"
                  : el === "nature"
                    ? "acid-splash"
                    : el === "void"
                      ? "explode-void"
                      : el === "quake"
                        ? "ground-slam"
                        : "crit-gold";
          host.vfx.spawnPooled(fxForEl(elems[0]), { x: 228, y: 145 });
          host.vfx.spawnPooled(fxForEl(elems[1]), { x: 252, y: 145 });
          host.vfx.spawnDamageText(240, 118, `${rx.shortTag}!`, { crit: true, color: rx.color });
          host.requestRedraw?.();
          host.setStatusNote?.(`${rx.vnName} (${rx.key}): ${rx.summary}`);
        });
        host.requestRedraw?.();
      };

      renderUi();
    },
    renderCanvas(ctx, dt, elapsed, host) {
      if (autoLoop && dt > 0) {
        autoTimer += dt;
        if (autoTimer >= 0.85) {
          autoTimer = 0;
          fireAt(host, 240, 145);
        }
      }
      if (showDummy) {
        drawPaperDollHero(ctx, {
          classId: "prism_knight",
          equipment: getClassShowcaseEquipment("prism_knight"),
          x: 240,
          y: 145,
          scale: 1,
          walkFrame: Math.floor(elapsed * 4) & 3,
          facing: 1,
          facingDir: "down",
          animState: "idle",
          bleached: !host.restoredZone,
          time: elapsed,
        });
      }
      if (host.showHitbox) {
        drawHitboxCircle(ctx, 240, 145, 5.5);
      }
    },
  };
}

// =========================================================================
// TAB 3: JUICE & TELEGRAPH LAB
// =========================================================================

type TelegraphShape = "circle" | "cone" | "line" | "cross" | "safe_zone";

interface ActiveTelegraphPreview {
  x: number;
  y: number;
  shape: TelegraphShape;
  angle: number;
  radius: number;
  length: number;
  halfWidth: number;
  halfCone: number;
  duration: number;
  elapsed: number;
  color: string;
}

function createJuiceTelegraphTab(juice: JuiceController): BuiltinTabEntry {
  let hitstopMs = 55;
  let coopMicroFreeze = false;
  let shakePx = 4.5;
  let shakeFreq = 38;
  let flashWhiteFrames = 2;
  let flashTintFrames = 4;
  let flashTintHex = "#38e8ff";

  let kbVelX = 0;
  let dummyX = 285;
  const dummyHomeX = 285;
  const dummyY = 150;
  let squashX = 1;
  let squashY = 1;
  const dummyTargetId = "workbench_boss_dummy";

  let teleShape: TelegraphShape = "cross";
  let teleDurationMs = 950;
  let teleRadius = 46;
  let teleLength = 95;
  let teleHalfWidth = 18;
  let teleHalfConeDeg = 35;
  let teleAngleDeg = 45;
  let teleAutoRepeat = false;
  let teleRepeatClock = 0;
  const telegraphs: ActiveTelegraphPreview[] = [];

  const bossTeleMod = PIXELFX_MODS["pixtel/boss-telegraph"]?.meta as
    | { options?: Record<string, unknown> }
    | undefined;
  const nativeModSupportsShapes = Boolean(
    bossTeleMod?.options && "shape" in bossTeleMod.options
  );

  const triggerStrike = (
    host: DevWorkbenchHost,
    preset: {
      hsMs: number;
      shk: number;
      tint: string;
      label: string;
      presetFx: string;
      crit?: boolean;
    }
  ) => {
    hitstopMs = preset.hsMs;
    shakePx = preset.shk;
    flashTintHex = preset.tint;
    juice.triggerHitstop({
      durationMs: hitstopMs,
      coopConnected: coopMicroFreeze,
      targetId: dummyTargetId,
      crit: preset.crit ?? true,
      bypassRefractory: true,
    });
    juice.triggerShake({
      ampPx: shakePx,
      angleRad: 0,
      freqHz: shakeFreq,
      decay: "linear_med",
    });
    juice.triggerHitFlash(dummyTargetId, {
      whiteFrames: flashWhiteFrames,
      tintFrames: flashTintFrames,
      tintColor: flashTintHex,
    });
    kbVelX = 120;
    squashX = 1.24;
    squashY = 0.8;

    host.vfx.spawnPooled(preset.presetFx, { x: dummyX, y: dummyY - 12 });
    if (getQualityDotScale(host.qualityTier) > 0) {
      const nDots = Math.max(2, Math.round(8 * getQualityDotScale(host.qualityTier)));
      for (let i = 0; i < nDots; i++) {
        const a = (i / nDots) * Math.PI * 2;
        host.vfx.spawnPixelDot(
          dummyX,
          dummyY - 10,
          Math.cos(a) * 65,
          Math.sin(a) * 45,
          preset.tint,
          0.32,
          2
        );
      }
    }
    host.vfx.spawnDamageText(dummyX, dummyY - 22, preset.label, {
      crit: preset.crit ?? true,
      color: preset.tint,
    });
  };

  const spawnTelegraphPreview = (host: DevWorkbenchHost, x: number, y: number) => {
    const angle = (teleAngleDeg * Math.PI) / 180;
    const halfCone = (teleHalfConeDeg * Math.PI) / 180;
    const palette = teleShape === "safe_zone" ? PAL.heal : PAL.blood;
    if (nativeModSupportsShapes || teleShape === "circle") {
      host.vfx.spawnTelegraph({
        x,
        y,
        priority: 0,
        options: {
          shape: teleShape,
          radius: teleRadius,
          length: teleLength,
          halfWidth: teleHalfWidth,
          halfCone,
          angle,
          palette,
          reducedFlash: host.reducedFlash,
          light: host.reducedFlash ? 0.45 : 1,
        },
        maxLife: teleDurationMs / 1000,
      });
    }
    if (!nativeModSupportsShapes) {
      telegraphs.push({
        x,
        y,
        shape: teleShape,
        angle,
        radius: teleRadius,
        length: teleLength,
        halfWidth: teleHalfWidth,
        halfCone,
        duration: teleDurationMs / 1000,
        elapsed: 0,
        color: teleShape === "safe_zone" ? "#44ee88" : "#ff3044",
      });
    }
  };

  function drawFallbackTelegraph(
    ctx: CanvasRenderingContext2D,
    t: ActiveTelegraphPreview,
    host: DevWorkbenchHost
  ): void {
    const u = clamp(t.elapsed / t.duration, 0, 1);
    const lockOn = u >= 0.68;
    const snapFlash = u >= 0.84 && u < 0.96 && !host.reducedFlash;
    const strokeCol = snapFlash ? "#ffffff" : t.color;
    const fillAlpha = t.shape === "safe_zone" ? 0.22 : 0.14 + 0.18 * u;

    ctx.save();
    ctx.strokeStyle = strokeCol;
    ctx.fillStyle = t.shape === "safe_zone"
      ? `rgba(68, 238, 136, ${fillAlpha})`
      : `rgba(255, 48, 68, ${fillAlpha})`;
    ctx.lineWidth = snapFlash || t.shape === "safe_zone" ? 2 : 1;
    if (!lockOn && t.shape !== "safe_zone") {
      ctx.setLineDash([4, 3]);
    }

    const cx = Math.round(t.x);
    const cy = Math.round(t.y);
    if (t.shape === "circle" || t.shape === "safe_zone") {
      ctx.beginPath();
      ctx.arc(cx, cy, t.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2, t.radius * u), 0, Math.PI * 2);
      ctx.fill();
      if (t.shape === "safe_zone") {
        // Shield glyph for colorblind distinction
        ctx.setLineDash([]);
        ctx.fillStyle = "#44ee88";
        ctx.fillRect(cx - 4, cy - 5, 8, 6);
        ctx.fillRect(cx - 3, cy + 1, 6, 2);
        ctx.fillRect(cx - 1, cy + 3, 2, 2);
        ctx.fillStyle = "#100c18";
        ctx.fillRect(cx - 2, cy - 3, 4, 3);
      }
    } else if (t.shape === "cone") {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, t.radius, t.angle - t.halfCone, t.angle + t.halfCone);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, Math.max(2, t.radius * u), t.angle - t.halfCone, t.angle + t.halfCone);
      ctx.closePath();
      ctx.fill();
    } else if (t.shape === "line" || t.shape === "cross") {
      const arms = t.shape === "cross" ? [t.angle, t.angle + Math.PI / 2] : [t.angle];
      for (const ang of arms) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        const startX = t.shape === "cross" ? -t.length : 0;
        const span = t.shape === "cross" ? t.length * 2 : t.length;
        ctx.strokeRect(startX, -t.halfWidth, span, t.halfWidth * 2);
        ctx.fillRect(startX, -t.halfWidth * u, span, t.halfWidth * 2 * u);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  return {
    id: "juice-telegraph",
    phase: "G2",
    title: "Juice & Telegraph Lab",
    description:
      "Thử Hitstop (Solo & Co-op Micro-Freeze), Screen Shake, 2-Phase Hit Flash và 5 hình Boss Telegraph.",
    builtin: true,
    order: 3,
    onCanvasClick(wx, wy, host) {
      spawnTelegraphPreview(host, wx, wy);
    },
    mount(container, host) {
      const renderUi = () => {
        container.innerHTML = `
          <div class="dvw-card">
            <div class="dvw-card-title">Combat Juice Lab (Hitstop · Shake · 2-Phase Flash)</div>
            <div class="dvw-row">
              <button class="dvw-btn" data-jp="n1">LMB N1</button>
              <button class="dvw-btn" data-jp="n3">Finisher N3</button>
              <button class="dvw-btn gold" data-jp="just">Just-Charge</button>
              <button class="dvw-btn active" data-jp="skill">Skill [E]</button>
              <button class="dvw-btn warn" data-jp="break">GUARD BREAK!</button>
            </div>
            <div class="dvw-row">
              <div class="dvw-field">
                <label>Hitstop: ${hitstopMs} ms</label>
                <input id="dvw-j-hs" type="range" min="0" max="150" step="5" value="${hitstopMs}" />
              </div>
              <div class="dvw-field">
                <label>Shake: ${shakePx.toFixed(1)} px (${shakeFreq} Hz)</label>
                <input id="dvw-j-shk" type="range" min="0" max="7" step="0.5" value="${shakePx}" />
              </div>
            </div>
            <div class="dvw-row">
              <div class="dvw-field">
                <label>Flash White: ${flashWhiteFrames}f</label>
                <input id="dvw-j-fw" type="range" min="0" max="4" value="${flashWhiteFrames}" />
              </div>
              <div class="dvw-field">
                <label>Flash Tint: ${flashTintFrames}f</label>
                <input id="dvw-j-ft" type="range" min="0" max="6" value="${flashTintFrames}" />
              </div>
            </div>
            <div class="dvw-row">
              <button class="dvw-btn ${coopMicroFreeze ? "good" : ""}" id="dvw-j-coop">
                Co-op Micro-Freeze: ${coopMicroFreeze ? "ON (0ms World)" : "OFF (Solo Hitstop)"}
              </button>
            </div>
          </div>

          <div class="dvw-card">
            <div class="dvw-card-title">Boss Telegraph Lab (5 Hình Học)</div>
            <div class="dvw-row">
              ${(["circle", "cone", "line", "cross", "safe_zone"] as TelegraphShape[])
                .map(
                  (sh) =>
                    `<button class="dvw-btn ${teleShape === sh ? "active" : ""}" data-tsh="${sh}">${sh}</button>`
                )
                .join("")}
            </div>
            <div class="dvw-row">
              <div class="dvw-field">
                <label>Thời lượng: ${teleDurationMs} ms</label>
                <input id="dvw-t-dur" type="range" min="320" max="1450" step="50" value="${teleDurationMs}" />
              </div>
              <div class="dvw-field">
                <label>Radius / Len: ${teleShape === "line" || teleShape === "cross" ? teleLength : teleRadius} px</label>
                <input id="dvw-t-rad" type="range" min="24" max="110" step="2" value="${teleShape === "line" || teleShape === "cross" ? teleLength : teleRadius}" />
              </div>
            </div>
            <div class="dvw-row">
              <div class="dvw-field">
                <label>Góc: ${teleAngleDeg}°</label>
                <input id="dvw-t-ang" type="range" min="0" max="360" step="15" value="${teleAngleDeg}" />
              </div>
              <div class="dvw-field">
                <label>${teleShape === "cone" ? `Nửa Góc: ${teleHalfConeDeg}°` : `Bán Rộng: ${teleHalfWidth} px`}</label>
                <input id="dvw-t-w" type="range" min="8" max="60" step="2" value="${teleShape === "cone" ? teleHalfConeDeg : teleHalfWidth}" />
              </div>
            </div>
            <div class="dvw-row">
              <button class="dvw-btn gold" id="dvw-t-spawn">⚠ Spawn Telegraph</button>
              <button class="dvw-btn ${teleAutoRepeat ? "active" : ""}" id="dvw-t-loop">Lặp Tự Động: ${teleAutoRepeat ? "ON" : "OFF"}</button>
              <button class="dvw-btn good" id="dvw-t-eraser">Eraser Cross + Safe-Zone</button>
            </div>
          </div>
        `;

        container.querySelectorAll<HTMLButtonElement>("[data-jp]").forEach((b) => {
          b.addEventListener("click", () => {
            const p = b.dataset.jp;
            if (p === "n1") {
              triggerStrike(host, { hsMs: 17, shk: 1.0, tint: "#cbd5e1", label: "142", presetFx: "hit-cyan", crit: false });
            } else if (p === "n3") {
              triggerStrike(host, { hsMs: 42, shk: 2.6, tint: "#ff9933", label: "320!", presetFx: "ground-slam", crit: true });
            } else if (p === "just") {
              triggerStrike(host, { hsMs: 65, shk: 4.5, tint: "#ffe066", label: "✦ JUST 640!", presetFx: "crit-gold", crit: true });
            } else if (p === "skill") {
              triggerStrike(host, { hsMs: 50, shk: 3.6, tint: "#38e8ff", label: "SỐC NHIỆT 512!", presetFx: "ice-shatter", crit: true });
            } else {
              triggerStrike(host, { hsMs: 90, shk: 6.2, tint: "#5ef2ff", label: "PHÁ GIÁP!", presetFx: "explode-plasma", crit: true });
            }
            renderUi();
          });
        });

        container.querySelector<HTMLInputElement>("#dvw-j-hs")?.addEventListener("input", (e) => {
          hitstopMs = Number((e.target as HTMLInputElement).value);
          renderUi();
        });
        container.querySelector<HTMLInputElement>("#dvw-j-shk")?.addEventListener("input", (e) => {
          shakePx = Number((e.target as HTMLInputElement).value);
          renderUi();
        });
        container.querySelector<HTMLInputElement>("#dvw-j-fw")?.addEventListener("input", (e) => {
          flashWhiteFrames = Number((e.target as HTMLInputElement).value);
          renderUi();
        });
        container.querySelector<HTMLInputElement>("#dvw-j-ft")?.addEventListener("input", (e) => {
          flashTintFrames = Number((e.target as HTMLInputElement).value);
          renderUi();
        });
        container.querySelector("#dvw-j-coop")?.addEventListener("click", () => {
          coopMicroFreeze = !coopMicroFreeze;
          renderUi();
        });
        container.querySelectorAll<HTMLButtonElement>("[data-tsh]").forEach((b) => {
          b.addEventListener("click", () => {
            teleShape = b.dataset.tsh as TelegraphShape;
            renderUi();
          });
        });
        container.querySelector<HTMLInputElement>("#dvw-t-dur")?.addEventListener("input", (e) => {
          teleDurationMs = Number((e.target as HTMLInputElement).value);
          renderUi();
        });
        container.querySelector<HTMLInputElement>("#dvw-t-rad")?.addEventListener("input", (e) => {
          const val = Number((e.target as HTMLInputElement).value);
          if (teleShape === "line" || teleShape === "cross") teleLength = val;
          else teleRadius = val;
          renderUi();
        });
        container.querySelector<HTMLInputElement>("#dvw-t-ang")?.addEventListener("input", (e) => {
          teleAngleDeg = Number((e.target as HTMLInputElement).value);
          renderUi();
        });
        container.querySelector<HTMLInputElement>("#dvw-t-w")?.addEventListener("input", (e) => {
          const val = Number((e.target as HTMLInputElement).value);
          if (teleShape === "cone") teleHalfConeDeg = val;
          else teleHalfWidth = val;
          renderUi();
        });
        container.querySelector("#dvw-t-spawn")?.addEventListener("click", () => {
          spawnTelegraphPreview(host, 240, 145);
        });
        container.querySelector("#dvw-t-loop")?.addEventListener("click", () => {
          teleAutoRepeat = !teleAutoRepeat;
          teleRepeatClock = 0;
          renderUi();
        });
        container.querySelector("#dvw-t-eraser")?.addEventListener("click", () => {
          const prevShape = teleShape;
          teleShape = "cross";
          spawnTelegraphPreview(host, 240, 140);
          teleShape = "safe_zone";
          spawnTelegraphPreview(host, 150, 195);
          teleShape = prevShape;
          host.requestRedraw?.();
        });
        host.requestRedraw?.();
      };

      renderUi();
    },
    renderCanvas(ctx, dt, elapsed, host) {
      if (dt > 0) {
        juice.update(dt);
        if (juice.getWorldHitstopSec() <= 0) {
          dummyX += kbVelX * dt;
          kbVelX *= Math.max(0, 1 - 12 * dt);
          dummyX += (dummyHomeX - dummyX) * Math.min(1, 10 * dt);
          squashX += (1 - squashX) * Math.min(1, 14 * dt);
          squashY += (1 - squashY) * Math.min(1, 14 * dt);

          for (let i = telegraphs.length - 1; i >= 0; i--) {
            telegraphs[i].elapsed += dt;
            if (telegraphs[i].elapsed >= telegraphs[i].duration) {
              telegraphs.splice(i, 1);
            }
          }
          if (teleAutoRepeat) {
            teleRepeatClock += dt;
            if (teleRepeatClock >= (teleDurationMs / 1000) + 0.2) {
              teleRepeatClock = 0;
              spawnTelegraphPreview(host, 240, 145);
            }
          }
        }
      }

      const worldHitstopActive = juice.getWorldHitstopSec() > 0;
      const targetFreezeActive = juice.getTargetMicroFreezeSec(dummyTargetId) > 0;
      const shakeOffset = juice.getShakeOffset();
      const hitFlash = juice.getHitFlash(dummyTargetId);

      ctx.save();
      if (shakeOffset.x !== 0 || shakeOffset.y !== 0) ctx.translate(shakeOffset.x, shakeOffset.y);

      for (let i = 0; i < telegraphs.length; i++) {
        drawFallbackTelegraph(ctx, telegraphs[i], host);
      }

      // Hero on left
      drawPaperDollHero(ctx, {
        classId: "prism_knight",
        equipment: getClassShowcaseEquipment("prism_knight"),
        x: 165,
        y: dummyY,
        scale: 1,
        walkFrame: Math.floor(elapsed * 4) & 3,
        facing: 1,
        facingDir: "right",
        animState: worldHitstopActive ? "attack" : "idle",
        attackKind: "cleave",
        attackProgress: 0.35,
        bleached: !host.restoredZone,
        time: elapsed,
      });

      // Target Boss Dummy on right
      const inWhitePhase = hitFlash.active && hitFlash.phase === "white";
      const inTintPhase = hitFlash.active && hitFlash.phase === "tint";
      const freezeJitter = targetFreezeActive ? ((Math.floor(elapsed * 60) & 1) ? 1 : -1) : 0;

      ctx.save();
      ctx.translate(Math.round(dummyX + freezeJitter), dummyY);
      ctx.scale(squashX, squashY);
      const drew = drawCodixelEnemy(ctx, {
        defId: "boss_the_eraser",
        uid: 777,
        x: 0,
        y: 0,
        facingDir: "left",
        animKind: "idle",
        animProgress: 0,
        animAngle: Math.PI,
        walkTime: targetFreezeActive ? 0 : elapsed,
        isMoving: false,
        isBoss: true,
        hitFlash: inWhitePhase && !juice.isReducedFlashActive(),
        guardTime: 0,
        dashTime: 0,
        dashVx: 0,
        dashVy: 0,
        time: targetFreezeActive ? 0 : elapsed,
      });
      if (!drew) {
        const spr = sprites.getEnemy("boss_the_eraser", 0);
        ctx.drawImage(inWhitePhase && !juice.isReducedFlashActive() ? spr.whiteLeft : spr.left, -spr.w / 2, -spr.h);
      }
      if (inTintPhase || (inWhitePhase && juice.isReducedFlashActive())) {
        ctx.globalAlpha = hitFlash.alpha;
        ctx.fillStyle = hitFlash.color;
        ctx.fillRect(-16, -38, 32, 38);
      }
      ctx.restore();

      if (host.showHitbox) {
        drawHitboxCircle(ctx, 165, dummyY, 5.5);
        drawHitboxCircle(ctx, dummyX, dummyY, 17, "#ff5c7c");
      }

      drawCanvasLabel(
        ctx,
        worldHitstopActive ? "HITSTOP FREEZE" : targetFreezeActive ? "CO-OP TARGET FREEZE" : "BOSS DUMMY",
        dummyX,
        dummyY + 8,
        "#ffe066"
      );
      ctx.restore();
    },
  };
}

// =========================================================================
// TAB 4: STRESS BENCHMARK (20+ MOBS + MULTI-ELEMENT VFX)
// =========================================================================

interface StressMob {
  defId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  uid: number;
  facingDir: EnemyFacingDir;
  hitTimer: number;
}

interface TierBenchmarkRow {
  tier: QualityTier;
  meanMs: number;
  p95Ms: number;
  maxMs: number;
  estFps: number;
  drawImage: number;
  fillRect: number;
  lighter: number;
}

function createStressBenchmarkTab(): BuiltinTabEntry {
  const stressTypes = [
    "null_slime",
    "ash_hopper",
    "thorn_archer",
    "quartz_stalker",
    "static_imp",
    "bleach_hound",
    "amber_beetle",
    "cinder_imp",
    "void_wraith",
    "prism_golem",
    "null_knight",
    "root_golem",
    "boss_the_eraser",
  ];

  let mobCount = 24;
  let stormEnabled = true;
  let stormAccum = 0;
  let benchRunning = false;
  let benchRows: TierBenchmarkRow[] = [];
  const mobs: StressMob[] = [];

  const rebuildMobs = (count: number) => {
    mobs.length = 0;
    for (let i = 0; i < count; i++) {
      const angle = (i * 2.39996) % (Math.PI * 2);
      const speed = 18 + (i % 5) * 7;
      mobs.push({
        defId: i === 0 ? "boss_the_eraser" : stressTypes[i % (stressTypes.length - 1)],
        x: 56 + ((i * 61) % (VIEW_W - 112)),
        y: 52 + ((i * 47) % (VIEW_H - 92)),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        uid: i + 1,
        facingDir: Math.cos(angle) >= 0 ? "right" : "left",
        hitTimer: 0,
      });
    }
  };
  rebuildMobs(mobCount);

  const fxPresets = [
    "explode-fire",
    "ice-shatter",
    "zap-hit",
    "acid-splash",
    "explode-void",
    "crit-gold",
    "ground-slam",
  ];
  const elemColors = ALL_ELEMENTS.map((e) => ELEMENT_META[e].color);

  const stepAndRenderStress = (
    ctx: CanvasRenderingContext2D,
    dt: number,
    elapsed: number,
    host: DevWorkbenchHost,
    updateVfxExternally: boolean
  ) => {
    if (dt > 0) {
      for (let i = 0; i < mobs.length; i++) {
        const m = mobs[i];
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.x < 32 || m.x > VIEW_W - 32) m.vx = -m.vx;
        if (m.y < 42 || m.y > VIEW_H - 26) m.vy = -m.vy;
        m.x = clamp(m.x, 32, VIEW_W - 32);
        m.y = clamp(m.y, 42, VIEW_H - 26);
        m.facingDir = m.vx >= 0 ? "right" : "left";
        if (m.hitTimer > 0) m.hitTimer = Math.max(0, m.hitTimer - dt);
      }

      if (stormEnabled) {
        stormAccum += dt;
        const interval = host.qualityTier === "off" ? 0.45 : host.qualityTier === "low" ? 0.22 : 0.11;
        if (stormAccum >= interval && mobs.length > 0) {
          stormAccum = 0;
          const idx = Math.floor(elapsed * 19) % mobs.length;
          const m = mobs[idx];
          m.hitTimer = 0.08;
          const fxKey = fxPresets[idx % fxPresets.length];
          host.vfx.spawnPooled(fxKey, {
            x: m.x,
            y: m.y - 8,
            alpha: host.reducedFlash ? 0.72 : 1,
          });
          if (idx % 4 === 0 && allowLighterPass(host, false)) {
            host.vfx.spawnLive("pixtel/color-wave", {
              x: m.x,
              y: m.y,
              priority: 2,
              options: { light: host.reducedFlash ? 0.4 : 1 },
            });
          }
          const dotBudget = Math.round(4 * getQualityDotScale(host.qualityTier));
          for (let d = 0; d < dotBudget; d++) {
            const a = (d / Math.max(1, dotBudget)) * Math.PI * 2;
            host.vfx.spawnPixelDot(
              m.x,
              m.y - 8,
              Math.cos(a) * 55,
              Math.sin(a) * 40,
              elemColors[(idx + d) % elemColors.length],
              0.25,
              2
            );
          }
          host.vfx.spawnDamageText(m.x, m.y - 16, String(180 + ((idx * 37) % 420)), {
            crit: idx % 3 === 0,
            color: elemColors[idx % elemColors.length],
          });
        }
      }
      if (updateVfxExternally) {
        host.vfx.update(dt);
      }
    }

    // 4 Heroes positioned around center
    for (let h = 0; h < CLASSES.length; h++) {
      const cls = CLASSES[h];
      const hx = 140 + h * 66;
      const hy = 136 + (h & 1 ? 14 : -14);
      drawPaperDollHero(ctx, {
        classId: cls.id,
        equipment: getClassShowcaseEquipment(cls.id),
        x: hx,
        y: hy,
        scale: 1,
        walkFrame: Math.floor(elapsed * 7 + h) & 3,
        facing: h < 2 ? 1 : -1,
        facingDir: h < 2 ? "right" : "left",
        animState: "attack",
        attackKind: h === 0 ? "cleave" : h === 1 ? "cast_1" : h === 2 ? "flurry_1" : "shoot",
        attackProgress: (elapsed * 1.8 + h * 0.25) % 1,
        bleached: !host.restoredZone,
        time: elapsed,
      });
    }

    // Draw 20+ mobs
    for (let i = 0; i < mobs.length; i++) {
      const m = mobs[i];
      const drew = drawCodixelEnemy(ctx, {
        defId: m.defId,
        uid: m.uid,
        x: m.x,
        y: m.y,
        facingDir: m.facingDir,
        animKind: i % 5 === 0 ? "leap_slam" : "idle",
        animProgress: (elapsed + i * 0.13) % 1,
        animAngle: 0,
        walkTime: elapsed,
        isMoving: true,
        isBoss: m.defId.startsWith("boss_"),
        hitFlash: m.hitTimer > 0 && !host.reducedFlash,
        guardTime: 0,
        dashTime: 0,
        dashVx: 0,
        dashVy: 0,
        time: elapsed,
      });
      if (!drew) {
        const spr = sprites.getEnemy(m.defId, Math.floor(elapsed * 4));
        ctx.drawImage(spr.right, Math.round(m.x - spr.w / 2), Math.round(m.y - spr.h));
      }
      if (host.showHitbox) {
        drawHitboxCircle(ctx, m.x, m.y, ENEMIES[m.defId]?.radius ?? 8);
      }
    }
  };

  return {
    id: "stress-benchmark",
    phase: "G2",
    title: "Stress Benchmark (20+ Mobs)",
    description:
      "Bài tải nặng 20+ quái, 4 Hero và đa hiệu ứng nguyên tố ngay trên trình duyệt để đối chiếu FPS theo Quality Tier.",
    builtin: true,
    order: 4,
    onCanvasClick(wx, wy, host) {
      host.vfx.spawnPooled("explode-fire", { x: wx, y: wy });
      host.vfx.spawnPooled("zap-hit", { x: wx + 12, y: wy - 6 });
      host.vfx.spawnDamageText(wx, wy - 14, "QUÁ TẢI 720!", { crit: true, color: "#ffee44" });
    },
    mount(container, host) {
      const runMatrixBenchmark = async () => {
        if (benchRunning) return;
        benchRunning = true;
        benchRows = [];
        renderUi();

        const offCanvas = document.createElement("canvas");
        offCanvas.width = VIEW_W;
        offCanvas.height = VIEW_H;
        const offRealCtx = offCanvas.getContext("2d")!;
        const ctrs: DrawCounters = { drawImageCalls: 0, fillRectCalls: 0, lighterCalls: 0 };
        const proxyCtx = createInstrumentedContext(offRealCtx, ctrs);
        const origTier = host.qualityTier;
        const tiers: QualityTier[] = ["high", "medium", "low", "off"];
        const framesPerTier = 120;

        for (const tier of tiers) {
          host.qualityTier = tier;
          host.vfx.setQualityTier(tier);
          host.vfx.clearAll();
          const durations: number[] = [];
          let sumDraw = 0;
          let sumRect = 0;
          let sumLight = 0;

          for (let f = 0; f < framesPerTier; f++) {
            ctrs.drawImageCalls = 0;
            ctrs.fillRectCalls = 0;
            ctrs.lighterCalls = 0;
            const t0 = performance.now();
            drawWorkbenchBackdrop(proxyCtx, "grid16", host.restoredZone, false, f * 0.0167);
            host.vfx.drawLayer(proxyCtx, 0, 0, "back");
            stepAndRenderStress(proxyCtx, 1 / 60, f / 60, host, true);
            host.vfx.drawLayer(proxyCtx, 0, 0, "front");
            const elapsedMs = performance.now() - t0;
            durations.push(elapsedMs);
            sumDraw += ctrs.drawImageCalls;
            sumRect += ctrs.fillRectCalls;
            sumLight += ctrs.lighterCalls;
          }

          durations.sort((a, b) => a - b);
          const meanMs = durations.reduce((a, b) => a + b, 0) / durations.length;
          const p95Ms = durations[Math.min(durations.length - 1, Math.floor(durations.length * 0.95))];
          const maxMs = durations[durations.length - 1];
          benchRows.push({
            tier,
            meanMs,
            p95Ms,
            maxMs,
            estFps: meanMs > 0.01 ? Math.min(999, Math.round(1000 / meanMs)) : 999,
            drawImage: Math.round(sumDraw / framesPerTier),
            fillRect: Math.round(sumRect / framesPerTier),
            lighter: Math.round(sumLight / framesPerTier),
          });
          // Yield to browser between tiers so UI stays responsive
          await new Promise<void>((resolve) => setTimeout(resolve, 16));
        }

        host.qualityTier = origTier;
        syncVfxManagerOptions(host.vfx, gfxSettings.get());
        benchRunning = false;
        renderUi();
      };

      const renderUi = () => {
        const atlasStats = sprites.getAtlasStats();
        const pipeStats = getAssetPipelineStats();
        const vfxStats = host.vfx.getStats();
        container.innerHTML = `
          <div class="dvw-card">
            <div class="dvw-card-title">Asset Pipeline &amp; Lazy TileSet Telemetry</div>
            <div class="dvw-stat">
              Boot Init: <strong>${atlasStats.initDurationMs}ms</strong> · TileSets: <strong>${atlasStats.bakedTileSetCount}/${atlasStats.totalTileSetCount}</strong> · Saved: <strong>${pipeStats.offscreen.savedTileSetCanvases}</strong> cv
            </div>
            <div class="dvw-stat">
              Offscreen Mem: <strong>${pipeStats.offscreen.totalCanvases}</strong> cv (<strong>${pipeStats.offscreen.estimatedMB} MB</strong>) · VFX Atlases: <strong>${vfxStats.bakedAtlasCount}</strong> · Warmed Maps: <strong>${vfxStats.warmedMaps.length}</strong>
            </div>
            <div class="dvw-row">
              ${(["quartz", "amber", "ruins", "marsh", "beach", "ice_cave", "volcano"] as MapId[])
                .map((m) => {
                  const baked = sprites.isMapBaked(m);
                  return `<button class="dvw-btn ${baked ? "good" : ""}" data-warm-map="${m}">${m}${baked ? " ✓" : ""}</button>`;
                })
                .join("")}
            </div>
          </div>
          <div class="dvw-card">
            <div class="dvw-card-title">Cấu Hình Bài Tải Nặng (4 Hero + ${mobCount} Quái)</div>
            <div class="dvw-row">
              ${[20, 24, 30, 40]
                .map(
                  (cnt) =>
                    `<button class="dvw-btn ${mobCount === cnt ? "active" : ""}" data-mc="${cnt}">${cnt} Mobs</button>`
                )
                .join("")}
              <button class="dvw-btn ${stormEnabled ? "good" : ""}" id="dvw-st-storm">VFX Storm: ${stormEnabled ? "ON" : "OFF"}</button>
            </div>
            <div class="dvw-row">
              <button class="dvw-btn gold" id="dvw-st-run" ${benchRunning ? "disabled" : ""}>
                ${benchRunning ? "⏳ Đang đo 4 mức..." : "▶ Chạy So Sánh 4 Mức (120f/tier)"}
              </button>
              <button class="dvw-btn warn" id="dvw-st-clear">Reset Pool</button>
            </div>
          </div>
          <div class="dvw-card">
            <div class="dvw-card-title">Bảng Đối Chiếu FPS & Draw Calls Theo Chất Lượng</div>
            ${
              benchRows.length === 0
                ? `<div class="dvw-drawer-desc">Nhấn nút phía trên để đo đồng thời cả 4 mức <b>Cao / Vừa / Thấp / Tắt</b>, hoặc chuyển trực tiếp mức Chất Lượng trên thanh Top Bar để xem FPS live.</div>`
                : `<table class="dvw-table">
                    <thead>
                      <tr>
                        <th>Tier</th>
                        <th>Mean</th>
                        <th>P95</th>
                        <th>Est FPS</th>
                        <th>drawImg</th>
                        <th>fillRect</th>
                        <th>lighter</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${benchRows
                        .map(
                          (r) => `<tr>
                            <td><strong>${r.tier.toUpperCase()}</strong></td>
                            <td>${r.meanMs.toFixed(2)}ms</td>
                            <td>${r.p95Ms.toFixed(2)}ms</td>
                            <td>${r.estFps}</td>
                            <td>${r.drawImage}</td>
                            <td>${r.fillRect}</td>
                            <td>${r.lighter}</td>
                          </tr>`
                        )
                        .join("")}
                    </tbody>
                  </table>`
            }
          </div>
        `;

        container.querySelectorAll<HTMLButtonElement>("[data-warm-map]").forEach((b) => {
          b.addEventListener("click", () => {
            const mapId = b.dataset.warmMap as MapId;
            sprites.warmupMap(mapId);
            host.vfx.warmupForMap(mapId);
            renderUi();
            host.setStatusNote?.(`Đã pre-warm map "${mapId}" vào atlas & VFX cache.`);
          });
        });
        container.querySelectorAll<HTMLButtonElement>("[data-mc]").forEach((b) => {
          b.addEventListener("click", () => {
            mobCount = Number(b.dataset.mc);
            rebuildMobs(mobCount);
            renderUi();
          });
        });
        container.querySelector("#dvw-st-storm")?.addEventListener("click", () => {
          stormEnabled = !stormEnabled;
          renderUi();
        });
        container.querySelector("#dvw-st-run")?.addEventListener("click", () => {
          void runMatrixBenchmark();
        });
        container.querySelector("#dvw-st-clear")?.addEventListener("click", () => {
          host.vfx.clearAll();
          host.requestRedraw?.();
        });
        host.requestRedraw?.();
      };

      renderUi();
    },
    renderCanvas(ctx, dt, elapsed, host) {
      stepAndRenderStress(ctx, dt, elapsed, host, false);
    },
  };
}

// =========================================================================
// MAIN WORKBENCH ENTRYPOINT
// =========================================================================

/**
 * Mounts the isolated `/dev/vfx` Developer Workbench UI onto the document,
 * hiding normal game HUD/modals and auto-loading `src/dev/previews/*.preview.ts`.
 */
export async function mountVfxWorkbench(): Promise<void> {
  if (activeWorkbenchCleanup) {
    activeWorkbenchCleanup();
    activeWorkbenchCleanup = null;
  }

  hideNormalGameDom();
  injectWorkbenchStyles();
  sprites.init();

  const vfx = new VfxManager(VIEW_W, VIEW_H);
  vfx.warmup();

  const initialGfx = gfxSettings.get();
  const juice = new JuiceController(initialGfx, false);
  applyUiFontScaleToDocument(initialGfx.uiFontScale);
  const counters: DrawCounters = { drawImageCalls: 0, fillRectCalls: 0, lighterCalls: 0 };
  const initAtlasStats = sprites.getAtlasStats();
  const initPipeStats = getAssetPipelineStats();
  const initVfxStats = vfx.getStats();
  const telemetry: WorkbenchDrawStats = {
    fps: 60,
    meanMs: 0,
    p95Ms: 0,
    drawImageCalls: 0,
    fillRectCalls: 0,
    lighterCalls: 0,
    activeLiveFx: initVfxStats.liveCount,
    activePooledFx: initVfxStats.pooledCount,
    activeDots: initVfxStats.dotCount,
    activeTexts: initVfxStats.textCount,
    activeTelegraphs: initVfxStats.telegraphCount,
    droppedByBudget: initVfxStats.culledByBudget,
    bakedTileSets: initAtlasStats.bakedTileSetCount,
    totalTileSets: initAtlasStats.totalTileSetCount,
    offscreenCanvases: initPipeStats.offscreen.totalCanvases,
    offscreenMB: initPipeStats.offscreen.estimatedMB,
    vfxBakedAtlases: initVfxStats.bakedAtlasCount,
    lighterSkipped: initVfxStats.lighterSkipped,
    warmedMapsCount: initVfxStats.warmedMaps.length,
  };

  let backdrop: WorkbenchBackdrop = "grid16";
  let layerView: WorkbenchLayerView = "composite";
  let showGrid = true;
  let showHitbox = false;
  let statusNote = "Sẵn sàng · Click lên canvas để tương tác hoặc đổi tab bên trên.";

  const root = document.createElement("div");
  root.id = "dev-vfx-workbench";
  document.body.appendChild(root);

  const externalPlugins = extractPreviewPlugins(DISCOVERED_PREVIEW_MODULES);
  const builtinTabs: BuiltinTabEntry[] = [
    createModelsTab(),
    createVfxBrowserTab(),
    createJuiceTelegraphTab(juice),
    createStressBenchmarkTab(),
  ];
  const allTabs: AnyTabEntry[] = [...builtinTabs, ...externalPlugins];

  let activeTab: AnyTabEntry = allTabs[0];
  let activeUnmount: (() => void) | null = null;
  let rafId = 0;
  let elapsed = 0;
  let lastNow = performance.now();
  let fpsEma = 60;
  const frameTimesMs: number[] = [];
  let dirtyStaticDraw = true;

  const host: DevWorkbenchHost = {
    qualityTier: initialGfx.quality,
    reducedMotion: initialGfx.reducedMotion,
    screenShake: initialGfx.screenShakeEnabled,
    reducedFlash: initialGfx.reducedFlashEnabled,
    restoredZone: true,
    zoom: 2,
    paused: false,
    stepFrames: 0,
    timeScale: 1,
    vfx,
    get viewportWidth() {
      return VIEW_W;
    },
    get viewportHeight() {
      return VIEW_H;
    },
    get backdrop() {
      return backdrop;
    },
    get layerView() {
      return layerView;
    },
    get showGrid() {
      return showGrid;
    },
    get showHitbox() {
      return showHitbox;
    },
    get telemetry() {
      return telemetry;
    },
    requestRedraw() {
      dirtyStaticDraw = true;
    },
    setStatusNote(note: string) {
      statusNote = note;
      const el = root.querySelector<HTMLElement>("#dvw-status-note");
      if (el) el.textContent = note;
    },
  };
  syncVfxManagerOptions(vfx, initialGfx);

  root.innerHTML = `
    <header class="dvw-topbar">
      <div class="dvw-top-row">
        <div class="dvw-brand">
          <span>⚙ PIXTEL /dev/vfx WORKBENCH</span>
          <span class="dvw-badge">${externalPlugins.length} Plugin(s)</span>
        </div>
        <div class="dvw-telemetry" id="dvw-telemetry"></div>
        <div class="dvw-row">
          <button class="dvw-btn gold" id="dvw-btn-export">📸 Export PNG</button>
          <button class="dvw-btn" id="dvw-btn-exit" title="Thoát về chế độ game thường">↩ Về Game</button>
        </div>
      </div>
      <div class="dvw-controls-row" id="dvw-toolbar"></div>
    </header>
    <nav class="dvw-tabs" id="dvw-tabs"></nav>
    <main class="dvw-main">
      <section class="dvw-stage-col">
        <div class="dvw-stage-scroll">
          <canvas id="dvw-canvas" class="dvw-canvas" width="${VIEW_W}" height="${VIEW_H}"></canvas>
        </div>
        <footer class="dvw-stage-footer">
          <span id="dvw-status-note">${escapeHtml(statusNote)}</span>
          <span id="dvw-cursor-coord">480×270 · Zoom 2×</span>
        </footer>
      </section>
      <aside class="dvw-drawer">
        <div class="dvw-drawer-hdr">
          <div class="dvw-drawer-title" id="dvw-drawer-title"></div>
          <div class="dvw-drawer-desc" id="dvw-drawer-desc"></div>
        </div>
        <div class="dvw-drawer-body" id="dvw-drawer-body"></div>
      </aside>
    </main>
  `;

  const canvas = root.querySelector<HTMLCanvasElement>("#dvw-canvas")!;
  const realCtx = canvas.getContext("2d")!;
  const proxyCtx = createInstrumentedContext(realCtx, counters);
  const telemetryEl = root.querySelector<HTMLElement>("#dvw-telemetry")!;
  const toolbarEl = root.querySelector<HTMLElement>("#dvw-toolbar")!;
  const tabsEl = root.querySelector<HTMLElement>("#dvw-tabs")!;
  const drawerTitleEl = root.querySelector<HTMLElement>("#dvw-drawer-title")!;
  const drawerDescEl = root.querySelector<HTMLElement>("#dvw-drawer-desc")!;
  const drawerBodyEl = root.querySelector<HTMLElement>("#dvw-drawer-body")!;
  const coordEl = root.querySelector<HTMLElement>("#dvw-cursor-coord")!;

  const applyCanvasZoomCss = () => {
    canvas.style.width = `${VIEW_W * host.zoom}px`;
    canvas.style.height = `${VIEW_H * host.zoom}px`;
    coordEl.textContent = `${VIEW_W}×${VIEW_H} · Zoom ${host.zoom}× · Speed ${host.timeScale}×`;
  };

  const renderToolbar = () => {
    const tiers: { id: QualityTier; label: string }[] = [
      { id: "high", label: "Cao" },
      { id: "medium", label: "Vừa" },
      { id: "low", label: "Thấp" },
      { id: "off", label: "Tắt" },
    ];
    const zooms: WorkbenchZoom[] = [1, 2, 4];
    const speeds = [0.25, 0.5, 1];
    const backdrops: { id: WorkbenchBackdrop; label: string }[] = [
      { id: "grid16", label: "Grid 16px" },
      { id: "dark", label: "Dark" },
      { id: "town_restored", label: "Town" },
      { id: "ruins_bleached", label: "Ruins" },
    ];
    const layers: { id: WorkbenchLayerView; label: string }[] = [
      { id: "composite", label: "All" },
      { id: "back", label: "Back" },
      { id: "front", label: "Front" },
    ];

    toolbarEl.innerHTML = `
      <div class="dvw-group">
        <span class="dvw-group-lbl">Chất lượng</span>
        ${tiers
          .map(
            (t) =>
              `<button class="dvw-btn ${host.qualityTier === t.id ? "active" : ""}" data-tier="${t.id}">${t.label}</button>`
          )
          .join("")}
      </div>
      <div class="dvw-group">
        <button class="dvw-btn ${host.restoredZone ? "good" : ""}" id="dvw-tog-zone">
          ${host.restoredZone ? "Restored" : "Bleached"}
        </button>
        <button class="dvw-btn ${host.reducedMotion ? "warn" : ""}" id="dvw-tog-rm">Reduced Motion</button>
        <button class="dvw-btn ${!host.screenShake ? "warn" : ""}" id="dvw-tog-shk">Tắt Rung</button>
        <button class="dvw-btn ${host.reducedFlash ? "warn" : ""}" id="dvw-tog-fl">Giảm Chớp</button>
      </div>
      <div class="dvw-group">
        <span class="dvw-group-lbl">Zoom</span>
        ${zooms
          .map(
            (z) =>
              `<button class="dvw-btn ${host.zoom === z ? "active" : ""}" data-zoom="${z}">${z}×</button>`
          )
          .join("")}
      </div>
      <div class="dvw-group">
        <button class="dvw-btn ${host.paused ? "gold" : "good"}" id="dvw-tog-play">
          ${host.paused ? "▶ Play" : "⏸ Pause"}
        </button>
        <button class="dvw-btn" id="dvw-btn-step">Step +1f</button>
        ${speeds
          .map(
            (sp) =>
              `<button class="dvw-btn ${host.timeScale === sp ? "active" : ""}" data-spd="${sp}">${sp}×</button>`
          )
          .join("")}
      </div>
      <div class="dvw-group">
        <span class="dvw-group-lbl">Nền</span>
        ${backdrops
          .map(
            (bd) =>
              `<button class="dvw-btn ${backdrop === bd.id ? "active" : ""}" data-bd="${bd.id}">${bd.label}</button>`
          )
          .join("")}
      </div>
      <div class="dvw-group">
        <span class="dvw-group-lbl">Layer</span>
        ${layers
          .map(
            (ly) =>
              `<button class="dvw-btn ${layerView === ly.id ? "active" : ""}" data-ly="${ly.id}">${ly.label}</button>`
          )
          .join("")}
        <button class="dvw-btn ${showGrid ? "active" : ""}" id="dvw-tog-grid">Grid</button>
        <button class="dvw-btn ${showHitbox ? "gold" : ""}" id="dvw-tog-hb">Hitbox</button>
      </div>
    `;

    toolbarEl.querySelectorAll<HTMLButtonElement>("[data-tier]").forEach((b) => {
      b.addEventListener("click", () => {
        const nextTier = b.dataset.tier as QualityTier;
        gfxSettings.set({ quality: nextTier });
      });
    });
    toolbarEl.querySelector("#dvw-tog-zone")?.addEventListener("click", () => {
      host.restoredZone = !host.restoredZone;
      dirtyStaticDraw = true;
      renderToolbar();
    });
    toolbarEl.querySelector("#dvw-tog-rm")?.addEventListener("click", () => {
      gfxSettings.set({ reducedMotion: !gfxSettings.get().reducedMotion });
    });
    toolbarEl.querySelector("#dvw-tog-shk")?.addEventListener("click", () => {
      gfxSettings.set({ screenShakeEnabled: !gfxSettings.get().screenShakeEnabled });
    });
    toolbarEl.querySelector("#dvw-tog-fl")?.addEventListener("click", () => {
      gfxSettings.set({ reducedFlashEnabled: !gfxSettings.get().reducedFlashEnabled });
    });
    toolbarEl.querySelectorAll<HTMLButtonElement>("[data-zoom]").forEach((b) => {
      b.addEventListener("click", () => {
        host.zoom = Number(b.dataset.zoom) as WorkbenchZoom;
        applyCanvasZoomCss();
        renderToolbar();
      });
    });
    toolbarEl.querySelector("#dvw-tog-play")?.addEventListener("click", () => {
      host.paused = !host.paused;
      renderToolbar();
    });
    toolbarEl.querySelector("#dvw-btn-step")?.addEventListener("click", () => {
      host.paused = true;
      host.stepFrames += 1;
      dirtyStaticDraw = true;
      renderToolbar();
    });
    toolbarEl.querySelectorAll<HTMLButtonElement>("[data-spd]").forEach((b) => {
      b.addEventListener("click", () => {
        host.timeScale = Number(b.dataset.spd);
        applyCanvasZoomCss();
        renderToolbar();
      });
    });
    toolbarEl.querySelectorAll<HTMLButtonElement>("[data-bd]").forEach((b) => {
      b.addEventListener("click", () => {
        backdrop = b.dataset.bd as WorkbenchBackdrop;
        dirtyStaticDraw = true;
        renderToolbar();
      });
    });
    toolbarEl.querySelectorAll<HTMLButtonElement>("[data-ly]").forEach((b) => {
      b.addEventListener("click", () => {
        layerView = b.dataset.ly as WorkbenchLayerView;
        dirtyStaticDraw = true;
        renderToolbar();
      });
    });
    toolbarEl.querySelector("#dvw-tog-grid")?.addEventListener("click", () => {
      showGrid = !showGrid;
      dirtyStaticDraw = true;
      renderToolbar();
    });
    toolbarEl.querySelector("#dvw-tog-hb")?.addEventListener("click", () => {
      showHitbox = !showHitbox;
      dirtyStaticDraw = true;
      renderToolbar();
    });
  };

  const selectTab = (tab: AnyTabEntry) => {
    if (activeUnmount) {
      try {
        activeUnmount();
      } catch {
        // Ignore cleanup errors from external plugins.
      }
      activeUnmount = null;
    }
    activeTab = tab;
    vfx.clearAll();
    drawerBodyEl.innerHTML = "";
    drawerTitleEl.textContent = `[${tab.phase}] ${tab.title}`;
    drawerDescEl.textContent = tab.description;
    if (tab.mount) {
      const maybeCleanup = tab.mount(drawerBodyEl, host);
      if (typeof maybeCleanup === "function") activeUnmount = maybeCleanup;
    } else {
      drawerBodyEl.innerHTML = `<div class="dvw-card"><div class="dvw-drawer-desc">Plugin chỉ định <code>renderCanvas</code> không cần bảng điều khiển phụ.</div></div>`;
    }
    dirtyStaticDraw = true;
    renderTabs();
  };

  const renderTabs = () => {
    tabsEl.innerHTML = `
      ${builtinTabs
        .map(
          (t) =>
            `<button class="dvw-tab-btn ${activeTab.id === t.id ? "active" : ""}" data-tabid="${escapeHtml(t.id)}">
              <span>${escapeHtml(t.title)}</span>
            </button>`
        )
        .join("")}
      <div class="dvw-tabs-sep" aria-hidden="true"></div>
      <span class="dvw-group-lbl">Plugins (*.preview.ts):</span>
      ${
        externalPlugins.length === 0
          ? `<span class="dvw-group-lbl">Chưa có plugin</span>`
          : externalPlugins
              .map(
                (t) =>
                  `<button class="dvw-tab-btn ${activeTab.id === t.id ? "active" : ""}" data-tabid="${escapeHtml(t.id)}">
                    <span class="dvw-tab-phase">${escapeHtml(t.phase)}</span>
                    <span>${escapeHtml(t.title)}</span>
                  </button>`
              )
              .join("")
      }
    `;

    tabsEl.querySelectorAll<HTMLButtonElement>("[data-tabid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const found = allTabs.find((t) => t.id === btn.dataset.tabid);
        if (found) selectTab(found);
      });
    });
  };

  const renderTelemetryBar = () => {
    const fpsClass = telemetry.fps < 45 ? "warn" : telemetry.fps >= 55 ? "good" : "";
    const msClass = telemetry.meanMs > 16.67 ? "warn" : telemetry.meanMs <= 2.5 ? "good" : "";
    telemetryEl.innerHTML = `
      <span class="dvw-stat ${fpsClass}">FPS: <strong>${telemetry.fps}</strong></span>
      <span class="dvw-stat ${msClass}">Frame: <strong>${telemetry.meanMs.toFixed(2)}ms</strong> · P95 <strong>${telemetry.p95Ms.toFixed(2)}ms</strong></span>
      <span class="dvw-stat">drawImg: <strong>${telemetry.drawImageCalls}</strong> · fillRect: <strong>${telemetry.fillRectCalls}</strong> · lighter: <strong>${telemetry.lighterCalls}</strong></span>
      <span class="dvw-stat">Live: <strong>${telemetry.activeLiveFx}</strong> · Pool: <strong>${telemetry.activePooledFx}</strong> · Dots: <strong>${telemetry.activeDots}</strong> · Txt: <strong>${telemetry.activeTexts}</strong>${telemetry.activeTelegraphs > 0 ? ` · Tele: <strong>${telemetry.activeTelegraphs}</strong>` : ""}${telemetry.droppedByBudget > 0 ? ` · Cut: <strong>${telemetry.droppedByBudget}</strong>` : ""}</span>
      <span class="dvw-stat">Atlas: <strong>${telemetry.bakedTileSets ?? 0}/${telemetry.totalTileSets ?? 18}</strong> · Mem: <strong>${telemetry.offscreenCanvases ?? 0}cv (${(telemetry.offscreenMB ?? 0).toFixed(2)}MB)</strong> · VFX: <strong>${telemetry.vfxBakedAtlases ?? 0}</strong></span>
    `;
  };

  canvas.addEventListener("click", (ev) => {
    const rect = canvas.getBoundingClientRect();
    const wx = Math.round(((ev.clientX - rect.left) / Math.max(1, rect.width)) * VIEW_W);
    const wy = Math.round(((ev.clientY - rect.top) / Math.max(1, rect.height)) * VIEW_H);
    const builtin = activeTab as BuiltinTabEntry;
    builtin.onCanvasClick?.(clamp(wx, 0, VIEW_W - 1), clamp(wy, 0, VIEW_H - 1), host);
    dirtyStaticDraw = true;
    host.setStatusNote?.(`Đã click tại (${wx}, ${wy}) trên tab ${activeTab.title}`);
  });

  canvas.addEventListener("mousemove", (ev) => {
    const rect = canvas.getBoundingClientRect();
    const wx = Math.round(((ev.clientX - rect.left) / Math.max(1, rect.width)) * VIEW_W);
    const wy = Math.round(((ev.clientY - rect.top) / Math.max(1, rect.height)) * VIEW_H);
    coordEl.textContent = `(${clamp(wx, 0, VIEW_W - 1)}, ${clamp(wy, 0, VIEW_H - 1)}) · Tile (${Math.floor(wx / 16)}, ${Math.floor(wy / 16)}) · Zoom ${host.zoom}×`;
  });

  root.querySelector("#dvw-btn-export")?.addEventListener("click", () => {
    const outCanvas = document.createElement("canvas");
    outCanvas.width = VIEW_W * host.zoom;
    outCanvas.height = VIEW_H * host.zoom;
    const octx = outCanvas.getContext("2d")!;
    octx.imageSmoothingEnabled = false;
    octx.drawImage(canvas, 0, 0, outCanvas.width, outCanvas.height);
    const link = document.createElement("a");
    link.download = `pixtel-vfx-${activeTab.id}-${host.zoom}x.png`;
    link.href = outCanvas.toDataURL("image/png");
    link.click();
    host.setStatusNote?.(`Đã xuất ảnh ${link.download} (${outCanvas.width}×${outCanvas.height}px)`);
  });

  root.querySelector("#dvw-btn-exit")?.addEventListener("click", () => {
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.delete("dev");
    if (nextUrl.pathname.toLowerCase().endsWith("/dev/vfx")) {
      nextUrl.pathname = nextUrl.pathname.replace(/\/dev\/vfx$/i, "/") || "/";
    }
    if (nextUrl.hash.toLowerCase().startsWith("#/dev/vfx")) {
      nextUrl.hash = "";
    }
    window.location.href = nextUrl.toString();
  });

  const onKeyDown = (ev: KeyboardEvent) => {
    const target = ev.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA")) {
      return;
    }
    if (ev.code === "Space") {
      ev.preventDefault();
      host.paused = !host.paused;
      renderToolbar();
    } else if (ev.key === "." || ev.key === ">") {
      host.paused = true;
      host.stepFrames += 1;
      dirtyStaticDraw = true;
      renderToolbar();
    } else if (ev.key === "1" || ev.key === "2" || ev.key === "4") {
      host.zoom = Number(ev.key) as WorkbenchZoom;
      applyCanvasZoomCss();
      renderToolbar();
    }
  };
  window.addEventListener("keydown", onKeyDown);

  const unsubscribeGfx = gfxSettings.onChange((next) => {
    host.qualityTier = next.quality;
    host.reducedMotion = next.reducedMotion;
    host.screenShake = next.screenShakeEnabled;
    host.reducedFlash = next.reducedFlashEnabled;
    syncVfxManagerOptions(vfx, next);
    juice.applySettings(next);
    applyUiFontScaleToDocument(next.uiFontScale);
    dirtyStaticDraw = true;
    renderToolbar();
  });

  applyCanvasZoomCss();
  renderToolbar();
  selectTab(allTabs[0]);

  let telemetryTick = 0;

  const tick = (now: number) => {
    const rawDt = Math.min(0.1, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    const instantFps = 1 / rawDt;
    fpsEma = fpsEma * 0.9 + instantFps * 0.1;

    let simDt = 0;
    if (!host.paused) {
      simDt = rawDt * host.timeScale;
    } else if (host.stepFrames > 0) {
      simDt = (1 / 60) * host.timeScale;
      host.stepFrames -= 1;
    }

    if (simDt > 0 || dirtyStaticDraw) {
      dirtyStaticDraw = false;
      elapsed += simDt;
      counters.drawImageCalls = 0;
      counters.fillRectCalls = 0;
      counters.lighterCalls = 0;

      const tStart = performance.now();
      if (simDt > 0) {
        vfx.update(simDt);
      }
      drawWorkbenchBackdrop(proxyCtx, backdrop, host.restoredZone, showGrid, elapsed);
      if (layerView !== "front") {
        vfx.drawLayer(proxyCtx, 0, 0, "back");
      }
      activeTab.renderCanvas?.(proxyCtx, simDt, elapsed, host);
      if (layerView !== "back") {
        vfx.drawLayer(proxyCtx, 0, 0, "front");
      }
      const frameCpuMs = performance.now() - tStart;

      frameTimesMs.push(frameCpuMs);
      if (frameTimesMs.length > 120) frameTimesMs.shift();
      const sorted = [...frameTimesMs].sort((a, b) => a - b);
      const meanMs = frameTimesMs.reduce((a, b) => a + b, 0) / frameTimesMs.length;
      const p95Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];

      const counts = readVfxPoolCounts(vfx);
      const atlasStats = sprites.getAtlasStats();
      const pipeStats = getAssetPipelineStats();
      telemetry.fps = Math.round(fpsEma);
      telemetry.meanMs = meanMs;
      telemetry.p95Ms = p95Ms;
      telemetry.drawImageCalls = counters.drawImageCalls;
      telemetry.fillRectCalls = counters.fillRectCalls;
      telemetry.lighterCalls = counters.lighterCalls;
      telemetry.activeLiveFx = counts.activeLiveFx;
      telemetry.activePooledFx = counts.activePooledFx;
      telemetry.activeDots = counts.activeDots;
      telemetry.activeTexts = counts.activeTexts;
      telemetry.activeTelegraphs = counts.activeTelegraphs;
      telemetry.droppedByBudget = counts.droppedByBudget;
      telemetry.bakedTileSets = atlasStats.bakedTileSetCount;
      telemetry.totalTileSets = atlasStats.totalTileSetCount;
      telemetry.offscreenCanvases = pipeStats.offscreen.totalCanvases;
      telemetry.offscreenMB = pipeStats.offscreen.estimatedMB;
      telemetry.vfxBakedAtlases = counts.vfxBakedAtlases;
      telemetry.lighterSkipped = counts.lighterSkipped;
      telemetry.warmedMapsCount = counts.warmedMapsCount;
    }

    telemetryTick++;
    if (telemetryTick >= 6) {
      telemetryTick = 0;
      telemetry.fps = Math.round(fpsEma);
      renderTelemetryBar();
    }

    rafId = window.requestAnimationFrame(tick);
  };

  renderTelemetryBar();
  rafId = window.requestAnimationFrame(tick);

  activeWorkbenchCleanup = () => {
    window.cancelAnimationFrame(rafId);
    window.removeEventListener("keydown", onKeyDown);
    unsubscribeGfx();
    if (activeUnmount) {
      try {
        activeUnmount();
      } catch {
        // Ignore cleanup errors on unmount.
      }
      activeUnmount = null;
    }
    juice.dispose();
    vfx.clearAll();
    vfx.dispose();
    root.remove();
    document.getElementById("dev-vfx-workbench-styles")?.remove();
  };
}
