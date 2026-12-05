import {
  BIOME_CONFIGS,
  TILE_SIZE,
  WAYPOINTS,
  WORLD_COLS,
  WORLD_ROWS,
  getBiomeAtTile,
} from "../data/worldConfig";
import { ENEMIES } from "../data/enemies";
import { canEnterMap, EXPANSION_MAPS, MAP_CATALOG } from "../data/maps";
import type { BiomeId, MapId } from "../data/types";
import type { PixTelOpenWorldGame } from "../game";
import { drawOutlinedCanvasText, FONT_STACK_SANS } from "../utils/typography";
import { sfx } from "../audio/chiptuneSynth";
import { escapeHtml, renderPixelIcon } from "./pixelUiKit";
import { isMobileTouchMode, spawnGoldBurst } from "./pixelCoreKit";

interface CanvasWaypointHit {
  mapId: MapId;
  wpId: string;
  x: number;
  y: number;
  unlocked: boolean;
}

interface ContinentRegionMeta {
  id: BiomeId;
  title: string;
  bullet: string;
  bossId: string | null;
  center: [number, number];
  bloomColor: string;
  wpCoords: Record<string, [number, number]>;
}

const CANVAS_W = 744;
const CANVAS_H = 539;
const MIN_ZOOM = 1;
const MAX_ZOOM = 2.5;

const CONTINENT_REGIONS: Record<BiomeId, ContinentRegionMeta> = {
  town: {
    id: "town",
    title: "Thị Trấn Khởi Nguyên",
    bullet: "Thành trì an toàn, nơi hội tụ thợ rèn, thương hội và Bia Ký cổ",
    bossId: null,
    center: [194, 152],
    bloomColor: "rgba(255, 224, 102, 0.34)",
    wpCoords: {
      wp_town: [222, 198],
    },
  },
  meadow: {
    id: "meadow",
    title: "Đồng Cỏ Xám",
    bullet: "Thảo nguyên đang phai màu, ẩn chứa bầy Slime Rêu & Cổ Thụ",
    bossId: "boss_xing_warden",
    center: [370, 186],
    bloomColor: "rgba(94, 224, 128, 0.32)",
    wpCoords: {
      wp_meadow_east: [305, 268],
      wp_meadow_west: [412, 118],
    },
  },
  quartz: {
    id: "quartz",
    title: "Rừng Thạch Anh",
    bullet: "Khu rừng tinh thể khúc xạ đầy quái pha lê & Rồng Lăng Kính",
    bossId: "boss_blight_root",
    center: [590, 182],
    bloomColor: "rgba(94, 242, 255, 0.32)",
    wpCoords: {
      wp_quartz_south: [552, 236],
      wp_quartz_north: [664, 160],
    },
  },
  amber: {
    id: "amber",
    title: "Hầm Mỏ Hổ Phách",
    bullet: "Hầm mỏ dung nham rực lửa và tinh thể hổ phách cổ xưa",
    bossId: "boss_gilded_null",
    center: [192, 355],
    bloomColor: "rgba(255, 166, 66, 0.36)",
    wpCoords: {
      wp_amber_north: [262, 336],
      wp_amber_deep: [182, 398],
    },
  },
  ruins: {
    id: "ruins",
    title: "Phế Tích Vô Sắc",
    bullet: "Nơi tối tăm chứa nhiều mối nguy",
    bossId: "boss_the_eraser",
    center: [568, 358],
    bloomColor: "rgba(186, 108, 255, 0.34)",
    wpCoords: {
      wp_ruins_gate: [454, 344],
      wp_ruins_sanctum: [646, 366],
    },
  },
};

const CONTINENT_BIOMES: readonly BiomeId[] = ["town", "meadow", "quartz", "amber", "ruins"];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function isReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Interactive Open-World Map Modal [M] — 2-Panel HD Parchment & Region Inspector:
 * - Left (~73%): HD Parchment continent map + live Waypoints, pulsing Player/Quest pins,
 *   radial color-bloom glow, and 1-finger pan / 2-finger pinch-zoom on mobile.
 * - Right (~27%, #wmap-sidebar): Live region title, danger bullet, Color Restoration bar,
 *   blue 3D CTA "Dịch chuyển nhanh" (with iris/fade flash), and dark "ĐÓNG [M]" button.
 */
export class WorldMapModalUI {
  private game: PixTelOpenWorldGame;
  private root: HTMLElement;
  private wmapBox: HTMLElement | null;
  private stageEl: HTMLElement | null;
  private panLayerEl: HTMLElement | null = null;
  private zoomHudEl: HTMLElement | null = null;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sidebarEl: HTMLElement | null;
  private listEl: HTMLElement;
  private statsEl: HTMLElement;
  private drawerEl: HTMLElement | null;
  private drawerToggleBtn: HTMLButtonElement | null;
  private canvasHits: CanvasWaypointHit[] = [];

  private selectedMapId: MapId = "ruins";
  private viewContinent = true;
  private mobileSidebarOpen = false;
  private animRafId = 0;
  private animTime = 0;
  private lastTickMs = 0;

  // Pan & Pinch-Zoom state
  private zoom = 1;
  private panX = 0;
  private panY = 0;
  private activePointers = new Map<number, { x: number; y: number }>();
  private panStartPointer = { x: 0, y: 0 };
  private panStartOffset = { x: 0, y: 0 };
  private pinchStartDist = 0;
  private pinchStartZoom = 1;
  private dragMovedPx = 0;

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
    this.root = document.getElementById("modal-world-map")!;
    this.wmapBox = this.root.querySelector(".wmap-mockup-box");
    this.stageEl = document.getElementById("wmap-parchment-stage");
    this.canvas = document.getElementById("world-map-canvas") as HTMLCanvasElement;
    this.canvas.width = CANVAS_W;
    this.canvas.height = CANVAS_H;
    this.ctx = this.canvas.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = false;
    this.sidebarEl = document.getElementById("wmap-sidebar");
    if (!this.sidebarEl && this.wmapBox) {
      const aside = document.createElement("aside");
      aside.id = "wmap-sidebar";
      aside.className = "wmap-sidebar-panel";
      aside.setAttribute("aria-label", "Chi tiết khu vực");
      this.wmapBox.appendChild(aside);
      this.sidebarEl = aside;
    }

    this.listEl = document.getElementById("waypoint-fast-list")!;
    this.statsEl = document.getElementById("world-map-stats")!;
    this.drawerEl = document.getElementById("wmap-drawer");
    this.drawerToggleBtn = document.getElementById("btn-wmap-drawer-toggle") as HTMLButtonElement | null;

    this._setupPanLayer();
    this._bindEvents();
  }

  private _setupPanLayer() {
    if (!this.stageEl || typeof document === "undefined") return;
    let panLayer = this.stageEl.querySelector<HTMLElement>(".wmap-pan-layer");
    if (!panLayer) {
      panLayer = document.createElement("div");
      panLayer.className = "wmap-pan-layer";
      const labelsEl = document.getElementById("wmap-region-labels");
      panLayer.appendChild(this.canvas);
      if (labelsEl) panLayer.appendChild(labelsEl);
      this.stageEl.appendChild(panLayer);
    }
    this.panLayerEl = panLayer;

    // Make the 5 region labels clickable buttons inside #wmap-region-labels
    const labelsEl = document.getElementById("wmap-region-labels");
    if (labelsEl) {
      const configs: { id: BiomeId; cls: string; text: string }[] = [
        { id: "town", cls: "wmap-lbl-town", text: "Thị Trấn Khởi Nguyên" },
        { id: "quartz", cls: "wmap-lbl-forest", text: "Rừng Thạch Anh" },
        { id: "meadow", cls: "wmap-lbl-meadow", text: "Đồng Cỏ Xám" },
        { id: "amber", cls: "wmap-lbl-mine", text: "Hầm Mỏ Hổ Phách" },
        { id: "ruins", cls: "wmap-lbl-ruins", text: "Phế Tích Vô Sắc" },
      ];
      labelsEl.removeAttribute("aria-hidden");
      labelsEl.innerHTML = configs
        .map(
          (c) =>
            `<button type="button" class="wmap-region-btn wmap-region-lbl ${c.cls}" data-wmap-region="${c.id}">${escapeHtml(c.text)}</button>`
        )
        .join("");
    }

    // Compact zoom controls & continent toggle overlay inside stage
    let zoomHud = this.stageEl.querySelector<HTMLElement>(".wmap-stage-controls");
    if (!zoomHud) {
      zoomHud = document.createElement("div");
      zoomHud.className = "wmap-stage-controls";
      zoomHud.innerHTML = `
        <button type="button" class="px-btn sm mockup-dark-btn wmap-mode-btn hidden" id="btn-wmap-view-toggle">🗺 Lục Địa</button>
        <div class="wmap-zoom-group">
          <button type="button" class="px-btn sm mockup-dark-btn wmap-zoom-btn" data-wmap-zoom="out" aria-label="Thu nhỏ bản đồ">−</button>
          <button type="button" class="px-btn sm mockup-dark-btn wmap-zoom-reset" data-wmap-zoom="reset" title="Đặt lại thu phóng">1.0x</button>
          <button type="button" class="px-btn sm mockup-dark-btn wmap-zoom-btn" data-wmap-zoom="in" aria-label="Phóng to bản đồ">+</button>
        </div>
      `;
      this.stageEl.appendChild(zoomHud);
    }
    this.zoomHudEl = zoomHud;
  }

  private _bindEvents() {
    document.getElementById("btn-close-map")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal(null);
    });

    this.drawerToggleBtn?.addEventListener("click", () => {
      sfx.playUiClick();
      if (!this.drawerEl || !this.drawerToggleBtn) return;
      const open = this.drawerEl.classList.toggle("hidden") === false;
      this.drawerToggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
      this.drawerToggleBtn.textContent = open
        ? "🗺 10 Vùng & Dịch chuyển ▴"
        : "🗺 10 Vùng & Dịch chuyển ▾";
    });

    document.getElementById("btn-wmap-view-toggle")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      sfx.playUiClick();
      this.viewContinent = !this.viewContinent;
      this._resetZoom();
      this.render();
    });

    this.zoomHudEl?.querySelectorAll<HTMLButtonElement>("[data-wmap-zoom]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        sfx.playUiClick();
        const op = btn.dataset.wmapZoom;
        if (op === "in") this._setZoom(this.zoom + 0.35);
        else if (op === "out") this._setZoom(this.zoom - 0.35);
        else this._resetZoom();
      });
    });

    // Region label buttons
    document.getElementById("wmap-region-labels")?.addEventListener("click", (ev) => {
      if (this.dragMovedPx >= 8) return;
      const btn = (ev.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-wmap-region]");
      if (!btn) return;
      ev.stopPropagation();
      const regionId = btn.dataset.wmapRegion as BiomeId | undefined;
      if (regionId) this._selectRegion(regionId, true);
    });

    // Pointer-based 1-finger pan, 2-finger pinch zoom & tap-to-select/travel inside stage
    const stage = this.stageEl ?? this.canvas;
    stage.addEventListener("pointerdown", (ev) => {
      if ((ev.target as HTMLElement | null)?.closest?.(".wmap-stage-controls")) return;
      this.activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (this.activePointers.size === 1) {
        this.dragMovedPx = 0;
        this.panStartPointer = { x: ev.clientX, y: ev.clientY };
        this.panStartOffset = { x: this.panX, y: this.panY };
      } else if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        this.pinchStartDist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        this.pinchStartZoom = this.zoom;
        this.dragMovedPx = 12; // Do not treat pinch release as region tap
      }
      stage.setPointerCapture?.(ev.pointerId);
    });

    stage.addEventListener("pointermove", (ev) => {
      if (!this.activePointers.has(ev.pointerId)) return;
      this.activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

      if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        this._setZoom(this.pinchStartZoom * (dist / this.pinchStartDist));
        return;
      }

      if (this.activePointers.size === 1) {
        const dx = ev.clientX - this.panStartPointer.x;
        const dy = ev.clientY - this.panStartPointer.y;
        this.dragMovedPx = Math.max(this.dragMovedPx, Math.hypot(dx, dy));
        if (this.zoom > 1.02) {
          this.panX = this.panStartOffset.x + dx;
          this.panY = this.panStartOffset.y + dy;
          this._applyPanZoom();
        }
      }
    });

    const onPointerEnd = (ev: PointerEvent) => {
      const wasTracked = this.activePointers.has(ev.pointerId);
      this.activePointers.delete(ev.pointerId);
      if (!wasTracked) return;
      if ((ev.target as HTMLElement | null)?.closest?.(".wmap-stage-controls")) return;
      if ((ev.target as HTMLElement | null)?.closest?.("[data-wmap-region]")) return;

      if (this.activePointers.size === 0 && this.dragMovedPx < 8) {
        this._handleStageTap(ev.clientX, ev.clientY);
      }
    };
    stage.addEventListener("pointerup", onPointerEnd);
    stage.addEventListener("pointercancel", onPointerEnd);

    // Wheel zoom on desktop inside map stage
    stage.addEventListener(
      "wheel",
      (ev) => {
        ev.preventDefault();
        const delta = ev.deltaY < 0 ? 0.2 : -0.2;
        this._setZoom(this.zoom + delta);
      },
      { passive: false }
    );
  }

  private _resetZoom() {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this._applyPanZoom();
  }

  private _setZoom(nextZoom: number) {
    this.zoom = clamp(Math.round(nextZoom * 100) / 100, MIN_ZOOM, MAX_ZOOM);
    if (this.zoom <= 1.01) {
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
    }
    this._applyPanZoom();
  }

  private _applyPanZoom() {
    if (this.stageEl && this.panLayerEl) {
      const rect = this.stageEl.getBoundingClientRect();
      const maxX = Math.max(0, (rect.width * (this.zoom - 1)) / 2);
      const maxY = Math.max(0, (rect.height * (this.zoom - 1)) / 2);
      this.panX = clamp(this.panX, -maxX, maxX);
      this.panY = clamp(this.panY, -maxY, maxY);
      this.panLayerEl.style.transform = `translate3d(${Math.round(this.panX)}px, ${Math.round(this.panY)}px, 0) scale(${this.zoom})`;
      this.stageEl.classList.toggle("is-zoomed", this.zoom > 1.01);
    }
    const resetBtn = this.zoomHudEl?.querySelector<HTMLElement>(".wmap-zoom-reset");
    if (resetBtn) {
      resetBtn.textContent = `${this.zoom.toFixed(1)}x`;
    }
  }

  private _selectRegion(mapId: MapId, openMobileSidebar = false) {
    sfx.playUiClick();
    this.selectedMapId = mapId;
    if (openMobileSidebar) {
      this.mobileSidebarOpen = true;
    }
    this._syncSelectionUi();
    this._renderSidebar();
    this._drawLiveCanvas(this.animTime);
  }

  private _syncSelectionUi() {
    this.wmapBox?.classList.toggle("is-sidebar-open", this.mobileSidebarOpen);
    document.querySelectorAll<HTMLElement>("#wmap-region-labels [data-wmap-region]").forEach((el) => {
      el.classList.toggle("is-selected", el.dataset.wmapRegion === this.selectedMapId);
    });
  }

  private _handleStageTap(clientX: number, clientY: number) {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const cx = ((clientX - rect.left) / rect.width) * this.canvas.width;
    const cy = ((clientY - rect.top) / rect.height) * this.canvas.height;

    // 1. Check direct waypoint pillar click/tap
    for (const hit of this.canvasHits) {
      if (!hit.unlocked) continue;
      if (Math.hypot(cx - hit.x, cy - hit.y) <= 24) {
        this._triggerFastTravelWaypoint(hit.mapId, hit.wpId, { x: clientX, y: clientY });
        return;
      }
    }

    // 2. Expansion map tile-space waypoint fallback
    if (this.game.world.mapId && !this.viewContinent) {
      const scaleX = this.canvas.width / WORLD_COLS;
      const scaleY = this.canvas.height / WORLD_ROWS;
      const tx = cx / scaleX;
      const ty = cy / scaleY;
      const currentMap = MAP_CATALOG[this.game.currentMapId];
      if ("spawnPoint" in currentMap) {
        for (const waypoint of currentMap.waypoints) {
          if (!this.game.isMapWaypointUnlocked(currentMap.id, waypoint.id)) continue;
          if (Math.hypot(tx - waypoint.tx, ty - waypoint.ty) <= 12) {
            this._triggerFastTravelWaypoint(currentMap.id, waypoint.id, { x: clientX, y: clientY });
            return;
          }
        }
      }
      this._selectRegion(this.game.currentMapId, true);
      return;
    }

    // 3. Otherwise identify which of the 5 continent regions was tapped
    const picked = this._hitTestContinentRegion(cx, cy);
    this._selectRegion(picked, true);
  }

  private _hitTestContinentRegion(cx: number, cy: number): BiomeId {
    // Check central Meadow olive island oval first
    const meadowDist = ((cx - 368) / 145) ** 2 + ((cy - 182) / 138) ** 2;
    if (meadowDist <= 1.0 && cx < 495 && cy < 326) {
      return "meadow";
    }
    if (cx < 320 && cy < 260) return "town";
    if (cx >= 400 && cy < 285) return "quartz";
    if (cx < 400 && cy >= 255) return "amber";
    return "ruins";
  }

  private _playFastTravelFlash() {
    if (typeof document === "undefined" || isReducedMotion()) return;
    let flash = document.getElementById("wmap-travel-flash");
    if (!flash) {
      flash = document.createElement("div");
      flash.id = "wmap-travel-flash";
      flash.className = "wmap-travel-flash";
      flash.setAttribute("aria-hidden", "true");
      document.body.appendChild(flash);
    }
    flash.classList.remove("is-active");
    void flash.offsetWidth;
    flash.classList.add("is-active");
    window.setTimeout(() => {
      flash?.classList.remove("is-active");
    }, 360);
  }

  private _triggerFastTravelWaypoint(
    mapId: MapId,
    wpId: string,
    burstOrigin?: Element | { x: number; y: number }
  ) {
    if (this.game.activeBossLock) {
      sfx.playForgeFail();
      this.game.uiToast(
        `🔒 Không thể dịch chuyển khi đang bị phong ấn trong lãnh địa ${this.game.activeBossLock.bossName}!`,
        "warn"
      );
      return;
    }
    if (burstOrigin) {
      try {
        spawnGoldBurst(burstOrigin, 20);
      } catch {
        // Ignore in headless tests
      }
    }
    this._playFastTravelFlash();
    this.game.fastTravelToMapWaypoint(mapId, wpId);
  }

  private _triggerFastTravelMap(mapId: MapId, burstOrigin?: Element | { x: number; y: number }) {
    if (this.game.activeBossLock) {
      sfx.playForgeFail();
      this.game.uiToast(
        `🔒 Không thể dịch chuyển khi đang bị phong ấn trong lãnh địa ${this.game.activeBossLock.bossName}!`,
        "warn"
      );
      return;
    }
    if (burstOrigin) {
      try {
        spawnGoldBurst(burstOrigin, 20);
      } catch {
        // Ignore in headless tests
      }
    }
    this._playFastTravelFlash();
    this.game.fastTravelToMap(mapId);
  }

  show() {
    this.selectedMapId = this.game.currentMapId;
    this.viewContinent = !this.game.world.mapId;
    this.mobileSidebarOpen = !isMobileTouchMode();
    this._resetZoom();
    this.root.classList.remove("hidden");
    this.render();
    this._startAnimLoop();
  }

  hide() {
    this._stopAnimLoop();
    this.activePointers.clear();
    this.root.classList.add("hidden");
  }

  private _startAnimLoop() {
    this._stopAnimLoop();
    if (
      isReducedMotion() ||
      typeof window === "undefined" ||
      typeof window.requestAnimationFrame !== "function"
    ) {
      return;
    }
    this.lastTickMs = 0;
    const step = (ts: number) => {
      if (this.root.classList.contains("hidden")) {
        this._stopAnimLoop();
        return;
      }
      const dt = this.lastTickMs > 0 ? Math.min(0.05, Math.max(0.008, (ts - this.lastTickMs) / 1000)) : 0.016;
      this.lastTickMs = ts;
      this.animTime += dt;
      this._drawLiveCanvas(this.animTime);
      this.animRafId = window.requestAnimationFrame(step);
    };
    this.animRafId = window.requestAnimationFrame(step);
  }

  private _stopAnimLoop() {
    if (this.animRafId && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
      window.cancelAnimationFrame(this.animRafId);
      this.animRafId = 0;
    }
  }

  private _computeBiomeRestoration(biomeId: BiomeId): { restored: number; total: number; pct: number } {
    const grid = this.game.colorSys.restoredGrid;
    let restored = 0;
    let total = 0;
    for (let ty = 0; ty < WORLD_ROWS; ty++) {
      const rowOffset = ty * WORLD_COLS;
      for (let tx = 0; tx < WORLD_COLS; tx++) {
        if (getBiomeAtTile(tx, ty) !== biomeId) continue;
        total++;
        if (grid[rowOffset + tx] === 1) restored++;
      }
    }
    const pct = total > 0 ? Math.min(100, Math.round((restored / total) * 100)) : 0;
    return { restored, total, pct };
  }

  private _worldTileToContinentPos(tx: number, ty: number): [number, number] {
    if (Math.hypot(tx - 80, ty - 80) < 22) {
      return [214, 180];
    }
    if (tx < 80 && ty < 80) {
      // Meadow NW island
      const nx = clamp(tx / 80, 0, 1);
      const ny = clamp(ty / 80, 0, 1);
      return [Math.round(256 + nx * 198), Math.round(78 + ny * 212)];
    }
    if (tx >= 80 && ty < 80) {
      // Quartz NE
      const nx = clamp((tx - 80) / 80, 0, 1);
      const ny = clamp(ty / 80, 0, 1);
      return [Math.round(500 + nx * 210), Math.round(98 + ny * 155)];
    }
    if (tx < 80 && ty >= 80) {
      // Amber SW
      const nx = clamp(tx / 80, 0, 1);
      const ny = clamp((ty - 80) / 80, 0, 1);
      return [Math.round(86 + nx * 224), Math.round(288 + ny * 134)];
    }
    // Ruins SE
    const nx = clamp((tx - 80) / 80, 0, 1);
    const ny = clamp((ty - 80) / 80, 0, 1);
    return [Math.round(446 + nx * 240), Math.round(290 + ny * 130)];
  }

  private _drawRainbowPillar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    unlocked: boolean,
    t: number
  ) {
    const px = Math.round(x);
    const py = Math.round(y);
    if (unlocked) {
      const pulse = 0.25 + 0.14 * Math.sin(t * 3.4);
      ctx.save();
      ctx.fillStyle = `rgba(94, 242, 255, ${pulse.toFixed(2)})`;
      ctx.fillRect(px - 10, py - 12, 20, 24);
      ctx.restore();
    }
    ctx.fillStyle = "#2b1d10";
    ctx.fillRect(px - 7, py - 9, 14, 18);
    ctx.fillStyle = unlocked ? "#e8c468" : "#6c7280";
    ctx.fillRect(px - 6, py - 8, 12, 16);
    if (unlocked) {
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(px - 4, py - 7, 8, 3);
      ctx.fillStyle = "#facc15";
      ctx.fillRect(px - 4, py - 4, 8, 3);
      ctx.fillStyle = "#4ade80";
      ctx.fillRect(px - 4, py - 1, 8, 3);
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(px - 4, py + 2, 8, 4);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(px - 1, py - 5, 2, 10);
    } else {
      ctx.fillStyle = "#3a404c";
      ctx.fillRect(px - 4, py - 6, 8, 12);
    }
  }

  private _drawPulsingPin(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string,
    inner: string,
    t: number,
    ringColor: string
  ) {
    const px = Math.round(x);
    const py = Math.round(y);
    const phase = (t * 1.4) % 1;
    const r = Math.round(8 + phase * 12);
    const alpha = Math.max(0, 0.72 * (1 - phase));

    ctx.save();
    ctx.strokeStyle = ringColor;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 2;
    ctx.strokeRect(px - r, py - r, r * 2, r * 2);
    ctx.restore();

    ctx.fillStyle = "#100c08";
    ctx.fillRect(px - 7, py - 7, 14, 14);
    ctx.fillStyle = color;
    ctx.fillRect(px - 5, py - 5, 10, 10);
    ctx.fillStyle = inner;
    ctx.fillRect(px - 2, py - 2, 4, 4);
  }

  private _drawLiveCanvas(t: number) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.canvasHits = [];
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);

    if (!this.game.world.mapId || this.viewContinent) {
      // 1. Soft radial color-bloom glow on restored continent regions
      for (const biomeId of CONTINENT_BIOMES) {
        const meta = CONTINENT_REGIONS[biomeId];
        const unlockedWps = WAYPOINTS.filter(
          (wp) => wp.biome === biomeId && this.game.colorSys.unlockedWaypoints.has(wp.id)
        );
        if (unlockedWps.length === 0) continue;
        const [cx, cy] = meta.center;
        const rad = Math.round(108 + Math.sin(t * 2.1 + cx * 0.02) * 8);
        try {
          const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, rad);
          grad.addColorStop(0, meta.bloomColor);
          grad.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = grad;
          ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
        } catch {
          // Graceful fallback in mocked canvas tests
        }
      }

      // 2. Selected region focus glow halo
      if (this.selectedMapId in CONTINENT_REGIONS) {
        const selMeta = CONTINENT_REGIONS[this.selectedMapId as BiomeId];
        const [sx, sy] = selMeta.center;
        ctx.save();
        ctx.strokeStyle = "rgba(255, 224, 102, 0.52)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(sx - 92, sy - 64, 184, 128);
        ctx.restore();
      }

      // 3. Plot ALL 9 real WAYPOINTS with clean click targets
      for (const wp of WAYPOINTS) {
        const meta = CONTINENT_REGIONS[wp.biome];
        const pos = meta?.wpCoords[wp.id] ?? [Math.round(w / 2), Math.round(h / 2)];
        const on = this.game.colorSys.unlockedWaypoints.has(wp.id);
        this._drawRainbowPillar(ctx, pos[0], pos[1], on, t);
        this.canvasHits.push({
          mapId: wp.biome,
          wpId: wp.id,
          x: pos[0],
          y: pos[1],
          unlocked: on,
        });
      }

      // 4. Pulsing Main-Quest objective beacon
      const guide = this.game.getQuestGuideTarget?.();
      if (guide) {
        const [qx, qy] = this._worldTileToContinentPos(guide.x / TILE_SIZE, guide.y / TILE_SIZE);
        this._drawPulsingPin(ctx, qx, qy - 10, "#38f2ff", "#ffffff", t + 0.35, "#5ef2ff");
      }

      // 5. Pulsing Live Player beacon (when in base continent world)
      if (!this.game.world.mapId) {
        const [px, py] = this._worldTileToContinentPos(
          this.game.player.x / TILE_SIZE,
          this.game.player.y / TILE_SIZE
        );
        this._drawPulsingPin(ctx, px, py, "#ffe066", "#ffffff", t, "#ffe066");
      }
      return;
    }

    // Expansion Map Live Overview Canvas
    const scaleX = w / WORLD_COLS;
    const scaleY = h / WORLD_ROWS;
    ctx.fillStyle = "#2b1d12";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(this.game.tileRenderer.overviewCanvas, 12, 12, w - 24, h - 24);
    ctx.strokeStyle = "#8a683a";
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    const map = EXPANSION_MAPS[this.game.world.mapId];
    drawOutlinedCanvasText(ctx, `${map.name} · LV ${map.minLevel}-${map.recommendedLevel}`, w / 2, 32, {
      sizePx: 14,
      weight: 800,
      family: FONT_STACK_SANS,
      fillStyle: "#ffe999",
      strokeStyle: "#1f140a",
      lineWidth: 3,
    });
    for (const waypoint of map.waypoints) {
      const x = Math.round(waypoint.tx * scaleX);
      const y = Math.round(waypoint.ty * scaleY);
      const on = this.game.isMapWaypointUnlocked(map.id, waypoint.id);
      this._drawRainbowPillar(ctx, x, y, on, t);
      this.canvasHits.push({ mapId: map.id, wpId: waypoint.id, x, y, unlocked: on });
    }
    const px = Math.round((this.game.player.x / TILE_SIZE) * scaleX);
    const py = Math.round((this.game.player.y / TILE_SIZE) * scaleY);
    this._drawPulsingPin(ctx, px, py, "#ffe066", "#ffffff", t, "#ffe066");
  }

  private _renderSidebar() {
    if (!this.sidebarEl) return;
    const mapId = this.selectedMapId;
    const mapEntry = MAP_CATALOG[mapId];
    const isContinent = mapId in CONTINENT_REGIONS;
    const regionMeta = isContinent ? CONTINENT_REGIONS[mapId as BiomeId] : null;

    const title = regionMeta?.title ?? mapEntry.name;
    const bullet = regionMeta?.bullet ?? mapEntry.subtitle;
    const lvRange =
      mapEntry.safeZone ? "An toàn" : `Lv ${mapEntry.minLevel}–${mapEntry.recommendedLevel}`;

    // Waypoint availability for selected region
    let unlockedCount = 0;
    let totalWps = 0;
    let firstUnlockedWpId: string | null = null;
    if ("spawnPoint" in mapEntry) {
      totalWps = mapEntry.waypoints.length;
      for (const wp of mapEntry.waypoints) {
        if (this.game.isMapWaypointUnlocked(mapEntry.id, wp.id)) {
          unlockedCount++;
          if (!firstUnlockedWpId) firstUnlockedWpId = wp.id;
        }
      }
    } else {
      const wps = WAYPOINTS.filter((wp) => wp.biome === mapEntry.biome);
      totalWps = wps.length;
      for (const wp of wps) {
        if (this.game.colorSys.unlockedWaypoints.has(wp.id)) {
          unlockedCount++;
          if (!firstUnlockedWpId) firstUnlockedWpId = wp.id;
        }
      }
    }

    // Restoration metric
    let restoreDisplay = `${this.game.colorSys.restoredCount}`;
    let restorePct = this.game.colorSys.getProgressPct();
    if (isContinent) {
      const stats = this._computeBiomeRestoration(mapId as BiomeId);
      restoreDisplay = `${stats.restored}`;
      restorePct = stats.pct;
    }

    // Boss status line
    const bossId = regionMeta?.bossId ?? (mapEntry.bossIds[0] ?? null);
    const bossName = bossId ? ENEMIES[bossId]?.name ?? bossId : null;
    const bossDefeated = bossId ? this.game.defeatedBossIds.has(bossId) : false;

    const lock = this.game.activeBossLock;
    const discovered = this.game.discoveredMapIds.has(mapId) || mapId === "town";
    const levelAllowed = canEnterMap(mapId, this.game.player.level);
    const canTravel =
      !lock && discovered && levelAllowed && firstUnlockedWpId !== null;

    let travelHint = "";
    if (lock) {
      travelHint = `🔒 Phong ấn bởi ${lock.bossName}`;
    } else if (!discovered) {
      travelHint = "Chưa khám phá vùng này";
    } else if (!levelAllowed) {
      travelHint = `Cần đạt cấp ${mapEntry.minLevel}`;
    } else if (!firstUnlockedWpId) {
      travelHint = "Chưa mở Trụ dịch chuyển";
    } else if (this.game.currentMapId === mapId) {
      travelHint = "Bạn đang ở khu vực này";
    }

    this.sidebarEl.innerHTML = `
      <div class="wmap-sb-inner">
        <div class="wmap-sb-card">
          <div class="wmap-sb-hdr-row">
            <h3 class="wmap-sb-title">${escapeHtml(title)}</h3>
            <button type="button" class="px-btn sm mockup-dark-btn wmap-sb-mobile-hide" id="btn-wmap-sb-collapse" aria-label="Thu gọn chi tiết">✕</button>
          </div>
          <div class="wmap-sb-divider"></div>
          <div class="wmap-sb-bullet">
            <span class="wmap-sb-square" aria-hidden="true">▫</span>
            <span>${escapeHtml(bullet)}</span>
          </div>
          <div class="wmap-sb-meta">
            <div class="wmap-sb-meta-line"><span>Cấp độ:</span> <b>${escapeHtml(lvRange)}</b></div>
            <div class="wmap-sb-meta-line"><span>Trụ dịch chuyển:</span> <b>${unlockedCount}/${totalWps}</b></div>
            ${
              bossName
                ? `<div class="wmap-sb-meta-line"><span>Thủ lĩnh:</span> <b class="${bossDefeated ? "is-done" : "is-active"}">${escapeHtml(bossName)} ${bossDefeated ? "✓" : "⚔"}</b></div>`
                : ""
            }
          </div>
        </div>

        <div class="wmap-sb-footer">
          <div class="wmap-sb-restore-row">
            <span>Khôi phục màu:</span>
            <b class="wmap-sb-restore-val">${escapeHtml(restoreDisplay)}</b>
          </div>
          <div class="wmap-sb-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${restorePct}" title="Khôi phục ${restorePct}%">
            <div class="wmap-sb-progress-fill" style="width:${restorePct}%"></div>
          </div>
          ${travelHint ? `<div class="wmap-sb-hint">${escapeHtml(travelHint)}</div>` : ""}
          <button
            type="button"
            id="btn-wmap-fast-travel"
            class="px-btn mockup-blue-btn wmap-travel-btn ${canTravel ? "" : "is-locked"}"
            ${canTravel ? "" : "disabled"}
          >${renderPixelIcon("compass", 14)} <span>Dịch chuyển nhanh</span></button>
          <button type="button" id="btn-wmap-sidebar-close" class="px-btn mockup-dark-btn wmap-close-sidebar-btn">
            <span>ĐÓNG</span> <span class="pc-keybind-hint">[M]</span>
          </button>
        </div>
      </div>
    `;

    this.sidebarEl.querySelector("#btn-wmap-sb-collapse")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.mobileSidebarOpen = false;
      this._syncSelectionUi();
    });

    this.sidebarEl.querySelector("#btn-wmap-sidebar-close")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal(null);
    });

    this.sidebarEl.querySelector("#btn-wmap-fast-travel")?.addEventListener("click", (ev) => {
      if (!canTravel) {
        sfx.playForgeFail();
        if (travelHint) this.game.uiToast(travelHint, "warn");
        return;
      }
      const btn = ev.currentTarget as Element;
      if (firstUnlockedWpId) {
        this._triggerFastTravelWaypoint(mapId, firstUnlockedWpId, btn);
      } else {
        this._triggerFastTravelMap(mapId, btn);
      }
    });
  }

  render() {
    this.game.tileRenderer.syncOverviewMap(this.game.world, this.game.colorSys);

    const showingExpansion = Boolean(this.game.world.mapId) && !this.viewContinent;
    const regionLabelsEl = document.getElementById("wmap-region-labels");
    const viewToggleBtn = document.getElementById("btn-wmap-view-toggle");
    this.wmapBox?.classList.toggle("is-expansion-map", showingExpansion);
    regionLabelsEl?.classList.toggle("hidden", showingExpansion);
    if (viewToggleBtn) {
      viewToggleBtn.classList.toggle("hidden", !this.game.world.mapId);
      viewToggleBtn.textContent = showingExpansion ? "🗺 Lục Địa" : "📍 Khu Hiện Tại";
    }

    this._syncSelectionUi();
    this._drawLiveCanvas(this.animTime);
    this._renderSidebar();

    const mapCatalog = Object.values(MAP_CATALOG);
    const lock = this.game.activeBossLock;
    if (lock) {
      this.statsEl.textContent =
        `🔒 ĐANG PHONG ẤN TRONG LÃNH ĐỊA ${lock.bossName} — KHÔNG THỂ DỊCH CHUYỂN! · ` +
        `Map đã khám phá: ${this.game.discoveredMapIds.size}/${mapCatalog.length}`;
    } else {
      this.statsEl.textContent =
        `Đang ở: ${MAP_CATALOG[this.game.currentMapId].name} · ` +
        `Map đã khám phá: ${this.game.discoveredMapIds.size}/${mapCatalog.length} · ` +
        `Cấp ${this.game.player.level}`;
    }

    const mapRows = mapCatalog
      .map((map) => {
        const discovered = this.game.discoveredMapIds.has(map.id);
        const current = this.game.currentMapId === map.id;
        const levelAllowed = canEnterMap(map.id, this.game.player.level);
        const canTravel = discovered && !current && levelAllowed && !lock;
        const status = current
          ? "ĐANG Ở ĐÂY"
          : !discovered
            ? "CHƯA KHÁM PHÁ"
            : !levelAllowed
              ? `CẦN CẤP ${map.minLevel}`
              : lock
                ? "ĐANG BỊ KHÓA"
                : "DỊCH CHUYỂN";
        return `
          <div class="map-catalog-row ${discovered ? "on" : "off"}">
            <div>
              <div class="wp-name" style="color:${map.difficultyTier.color}">${discovered ? "◆ " : "◇ "}${map.name}</div>
              <div class="wp-biome">${map.difficultyTier.label} · Lv ${map.minLevel} / ${map.recommendedLevel}</div>
            </div>
            <button class="px-btn ${canTravel ? "primary" : "disabled"}" data-map-tp="${map.id}" ${canTravel ? "" : "disabled"}>
              ${status}
            </button>
          </div>
        `;
      })
      .join("");

    const legacyWaypointRows = WAYPOINTS.map((waypoint) => {
      const on = this.game.isMapWaypointUnlocked(waypoint.biome, waypoint.id);
      const biome = BIOME_CONFIGS[waypoint.biome];
      return `
        <div class="wp-row ${on ? "on" : "off"}">
          <div>
            <div class="wp-name">${on ? "◆ " : "◇ "}${waypoint.name}</div>
            <div class="wp-biome">${biome.name} (${biome.levelRange})</div>
          </div>
          <button class="px-btn ${on && !lock ? "primary" : "disabled"}" data-tp="${waypoint.id}" data-map-id="${waypoint.biome}" ${on && !lock ? "" : "disabled"}>
            ${lock ? "🔒 BỊ KHÓA" : on ? "DỊCH CHUYỂN" : "CHƯA MỞ"}
          </button>
        </div>
      `;
    }).join("");

    const expansionWaypointRows = Object.values(EXPANSION_MAPS)
      .filter((map) => this.game.discoveredMapIds.has(map.id))
      .flatMap((map) =>
        map.waypoints.map((waypoint) => {
          const on = this.game.isMapWaypointUnlocked(map.id, waypoint.id);
          return `
            <div class="wp-row ${on ? "on" : "off"}">
              <div>
                <div class="wp-name">${on ? "◆ " : "◇ "}${waypoint.name}</div>
                <div class="wp-biome">${map.name} · Lv ${map.minLevel}</div>
              </div>
              <button class="px-btn ${on && !lock ? "primary" : "disabled"}" data-tp="${waypoint.id}" data-map-id="${map.id}" ${on && !lock ? "" : "disabled"}>
                ${lock ? "🔒 BỊ KHÓA" : on ? "DỊCH CHUYỂN" : "CHƯA MỞ"}
              </button>
            </div>
          `;
        })
      )
      .join("");

    this.listEl.innerHTML =
      `<div class="map-list-section"><div class="section-hdr">BẢN ĐỒ · KHÁM PHÁ VÀ DỊCH CHUYỂN</div>${mapRows}</div>` +
      `<div class="map-list-section"><div class="section-hdr">ĐIỂM DỊCH CHUYỂN ĐÃ MỞ</div>${legacyWaypointRows}${expansionWaypointRows}</div>`;

    this.listEl.querySelectorAll<HTMLButtonElement>("[data-map-tp]").forEach((el) => {
      el.addEventListener("click", () => {
        const mapId = el.dataset.mapTp;
        if (!mapId || !Object.prototype.hasOwnProperty.call(MAP_CATALOG, mapId)) return;
        this._triggerFastTravelMap(mapId as MapId, el);
      });
    });

    this.listEl.querySelectorAll<HTMLButtonElement>("[data-tp]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = el.dataset.tp;
        const mapId = el.dataset.mapId;
        if (!id || !mapId || !Object.prototype.hasOwnProperty.call(MAP_CATALOG, mapId)) return;
        if (this.game.isMapWaypointUnlocked(mapId as MapId, id)) {
          this._triggerFastTravelWaypoint(mapId as MapId, id, el);
        } else {
          sfx.playForgeFail();
        }
      });
    });
  }
}
