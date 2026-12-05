import { BIOME_CONFIGS, TILE_SIZE, WAYPOINTS, WORLD_CAMPS, WORLD_COLS, WORLD_ROWS } from "../data/worldConfig";
import { canEnterMap, EXPANSION_MAPS, MAP_CATALOG } from "../data/maps";
import type { MapId } from "../data/types";
import type { PixTelOpenWorldGame } from "../game";
import { drawOutlinedCanvasText, FONT_STACK_SANS } from "../utils/typography";
import { sfx } from "../audio/chiptuneSynth";

/**
 * Interactive Open-World Map Modal [M]:
 * - Vintage 16-bit parchment continent artwork + live Waypoint / Boss / Player markers
 * - Clickable Chroma Waypoints on canvas or inside the 10-Map Fast-Travel Drawer!
 */
interface CanvasWaypointHit {
  mapId: MapId;
  wpId: string;
  x: number;
  y: number;
  unlocked: boolean;
}

export class WorldMapModalUI {
  private game: PixTelOpenWorldGame;
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private listEl: HTMLElement;
  private statsEl: HTMLElement;
  private drawerEl: HTMLElement | null;
  private drawerToggleBtn: HTMLButtonElement | null;
  private canvasHits: CanvasWaypointHit[] = [];

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
    this.root = document.getElementById("modal-world-map")!;
    this.canvas = document.getElementById("world-map-canvas") as HTMLCanvasElement;
    this.ctx = this.canvas.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = false;
    this.listEl = document.getElementById("waypoint-fast-list")!;
    this.statsEl = document.getElementById("world-map-stats")!;
    this.drawerEl = document.getElementById("wmap-drawer");
    this.drawerToggleBtn = document.getElementById("btn-wmap-drawer-toggle") as HTMLButtonElement | null;

    document.getElementById("btn-close-map")!.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal(null);
    });

    this.drawerToggleBtn?.addEventListener("click", () => {
      sfx.playUiClick();
      if (!this.drawerEl || !this.drawerToggleBtn) return;
      const open = this.drawerEl.classList.toggle("hidden") === false;
      this.drawerToggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
      this.drawerToggleBtn.textContent = open
        ? "🗺 Danh sách 10 Vùng & Dịch chuyển ▴"
        : "🗺 Danh sách 10 Vùng & Dịch chuyển ▾";
    });

    // Click directly on a rendered waypoint/pillar icon on the parchment canvas to fast travel.
    this.canvas.addEventListener("click", (ev) => {
      const rect = this.canvas.getBoundingClientRect();
      const cx = ((ev.clientX - rect.left) / rect.width) * this.canvas.width;
      const cy = ((ev.clientY - rect.top) / rect.height) * this.canvas.height;
      for (const hit of this.canvasHits) {
        if (!hit.unlocked) continue;
        if (Math.hypot(cx - hit.x, cy - hit.y) <= 22) {
          this.game.fastTravelToMapWaypoint(hit.mapId, hit.wpId);
          return;
        }
      }
      const scaleX = this.canvas.width / WORLD_COLS;
      const scaleY = this.canvas.height / WORLD_ROWS;
      const tx = cx / scaleX;
      const ty = cy / scaleY;
      const currentMap = MAP_CATALOG[this.game.currentMapId];
      if ("spawnPoint" in currentMap) {
        for (const waypoint of currentMap.waypoints) {
          if (!this.game.isMapWaypointUnlocked(currentMap.id, waypoint.id)) continue;
          if (Math.hypot(tx - waypoint.tx, ty - waypoint.ty) <= 12) {
            this.game.fastTravelToMapWaypoint(currentMap.id, waypoint.id);
            return;
          }
        }
      }
    });
  }

  show() {
    this.root.classList.remove("hidden");
    this.render();
  }

  hide() {
    this.root.classList.add("hidden");
  }

  private _drawRainbowPillar(ctx: CanvasRenderingContext2D, x: number, y: number, unlocked: boolean) {
    const px = Math.round(x);
    const py = Math.round(y);
    // Pedestal shadow & base
    ctx.fillStyle = "#2b1d10";
    ctx.fillRect(px - 7, py - 9, 14, 18);
    ctx.fillStyle = unlocked ? "#e8c468" : "#6c7280";
    ctx.fillRect(px - 6, py - 8, 12, 16);
    if (unlocked) {
      // Vivid rainbow crystal core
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

  private _drawPixelSkull(ctx: CanvasRenderingContext2D, x: number, y: number, light = true) {
    const px = Math.round(x);
    const py = Math.round(y);
    ctx.fillStyle = "#140e0a";
    ctx.fillRect(px - 7, py - 7, 14, 13);
    ctx.fillStyle = light ? "#f2f4f8" : "#c7cbd4";
    ctx.fillRect(px - 6, py - 6, 12, 9);
    ctx.fillRect(px - 4, py + 3, 8, 2);
    ctx.fillStyle = "#18141a";
    ctx.fillRect(px - 4, py - 3, 3, 3);
    ctx.fillRect(px + 1, py - 3, 3, 3);
    ctx.fillRect(px - 1, py + 1, 2, 2);
  }

  private _drawVintageParchmentOverworld(ctx: CanvasRenderingContext2D, w: number, h: number) {
    ctx.imageSmoothingEnabled = false;
    // Warm aged parchment base + subtle pixel grain speckles (no boxy seams)
    ctx.fillStyle = "#d4ad73";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#c89e62";
    for (let gx = 16; gx < w - 16; gx += 14) {
      for (let gy = 18; gy < h - 18; gy += 16) {
        if ((gx * 7 + gy * 13) % 5 === 0) ctx.fillRect(gx, gy, 4, 2);
      }
    }

    // Organic top-right Rừng Thạch Anh faded mineral wash
    ctx.fillStyle = "#c6b7a0";
    ctx.beginPath();
    ctx.moveTo(w - 16, 16);
    ctx.lineTo(318, 16);
    ctx.lineTo(334, 64);
    ctx.lineTo(342, 118);
    ctx.lineTo(366, 166);
    ctx.lineTo(426, 174);
    ctx.lineTo(w - 16, 162);
    ctx.closePath();
    ctx.fill();

    // Bottom-right Phế Tích Vô Sắc corrupted dark charcoal territory
    ctx.fillStyle = "#2b2d33";
    ctx.beginPath();
    ctx.moveTo(w - 16, 160);
    ctx.lineTo(w - 94, 164);
    ctx.lineTo(w - 152, 188);
    ctx.lineTo(w - 192, 224);
    ctx.lineTo(w - 216, 272);
    ctx.lineTo(w - 242, h - 16);
    ctx.lineTo(w - 16, h - 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#373a42";
    ctx.fillRect(w - 180, 210, 120, 70);
    ctx.strokeStyle = "#17181c";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Central organic olive-sage island plateau: Đồng Cỏ Xám
    ctx.fillStyle = "#8ea364";
    ctx.beginPath();
    ctx.moveTo(278, 44);
    ctx.lineTo(318, 62);
    ctx.lineTo(348, 102);
    ctx.lineTo(360, 146);
    ctx.lineTo(346, 192);
    ctx.lineTo(304, 222);
    ctx.lineTo(246, 228);
    ctx.lineTo(202, 196);
    ctx.lineTo(176, 158);
    ctx.lineTo(198, 112);
    ctx.lineTo(234, 78);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#5c4a2e";
    ctx.stroke();
    // Stepped soft green meadow contour inside island
    ctx.fillStyle = "#9cb270";
    ctx.beginPath();
    ctx.ellipse(272, 134, 52, 40, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#778c4e";
    ctx.fillRect(216, 174, 20, 8);
    ctx.fillRect(298, 190, 24, 8);
    ctx.fillRect(284, 72, 16, 6);

    // Hand-drawn sepia pixel mountain peaks with shaded right slopes
    const drawPeak = (px: number, py: number, pw: number, ph: number, ink = "#7d5932") => {
      const half = Math.round(pw / 2);
      for (let row = 0; row < ph; row += 2) {
        const span = Math.max(2, Math.round((row / ph) * half));
        ctx.fillStyle = "#bfa06c";
        ctx.fillRect(px - span, py + row, span, 2);
        ctx.fillStyle = "#a8814d";
        ctx.fillRect(px, py + row, span, 2);
        ctx.fillStyle = ink;
        ctx.fillRect(px - span, py + row, 2, 2);
        ctx.fillRect(px + span - 2, py + row, 2, 2);
      }
    };
    drawPeak(54, 154, 56, 28);
    drawPeak(102, 138, 66, 34);
    drawPeak(150, 162, 46, 24);
    drawPeak(214, 276, 68, 34);
    drawPeak(266, 290, 56, 28);
    drawPeak(392, 26, 48, 22, "#756a5c");
    drawPeak(492, 44, 52, 24, "#756a5c");

    // 1. Thị Trấn Khởi Nguyên (Top-Left Pixel Village)
    const tx0 = 96;
    const ty0 = 84;
    const drawHouse = (hx: number, hy: number, hw: number, hh: number, roofCol = "#9c3b32") => {
      ctx.fillStyle = "#2b1d12";
      ctx.fillRect(hx - 2, hy - 2, hw + 4, hh + 4);
      ctx.fillStyle = "#dfc6a0";
      ctx.fillRect(hx, hy + Math.round(hh * 0.42), hw, Math.round(hh * 0.58));
      ctx.fillStyle = roofCol;
      ctx.fillRect(hx - 2, hy + 2, hw + 4, Math.round(hh * 0.4));
      ctx.fillRect(hx + 2, hy, hw - 4, 4);
      ctx.fillStyle = "#f2d68a";
      ctx.fillRect(hx + 4, hy + Math.round(hh * 0.62), 4, 5);
      ctx.fillStyle = "#5c3b22";
      ctx.fillRect(hx + hw - 10, hy + Math.round(hh * 0.6), 5, 7);
    };
    drawHouse(tx0 + 36, ty0 - 16, 20, 26, "#a83d33");
    ctx.fillStyle = "#e64a3b";
    ctx.fillRect(tx0 + 44, ty0 - 24, 8, 6);
    drawHouse(tx0, ty0 + 4, 38, 28, "#94372f");
    drawHouse(tx0 + 48, ty0 + 18, 28, 22, "#a84438");
    drawHouse(tx0 + 22, ty0 + 32, 22, 18, "#8c422e");

    // 2. Rừng Thạch Anh (Top-Right Pixel Rounded Foliage Canopies)
    const drawTree = (cx: number, cy: number) => {
      ctx.fillStyle = "#3f3830";
      ctx.fillRect(cx - 3, cy + 6, 6, 8);
      ctx.fillStyle = "#484540";
      ctx.fillRect(cx - 14, cy - 8, 28, 16);
      ctx.fillRect(cx - 10, cy - 12, 20, 20);
      ctx.fillStyle = "#7a7670";
      ctx.fillRect(cx - 12, cy - 8, 24, 12);
      ctx.fillRect(cx - 8, cy - 12, 16, 14);
      ctx.fillStyle = "#9c9790";
      ctx.fillRect(cx - 6, cy - 10, 12, 6);
    };
    drawTree(398, 98);
    drawTree(436, 92);
    drawTree(474, 108);
    drawTree(412, 130);
    drawTree(454, 134);
    drawTree(494, 130);

    // 3. Hầm Mỏ Hổ Phách (Bottom-Left Jagged Rocky Cavern + Glowing Amber Crystal)
    const mx = 96;
    const my = 218;
    ctx.fillStyle = "#3a2510";
    ctx.fillRect(mx - 4, my + 8, 108, 46);
    ctx.fillRect(mx + 12, my - 8, 76, 20);
    ctx.fillStyle = "#a67638";
    ctx.fillRect(mx + 2, my + 4, 96, 46);
    ctx.fillStyle = "#c9964c";
    ctx.fillRect(mx + 14, my - 8, 72, 28);
    ctx.fillStyle = "#e0b05e";
    ctx.fillRect(mx + 28, my - 12, 40, 14);
    ctx.fillStyle = "#17100a";
    ctx.fillRect(mx + 32, my + 12, 36, 36);
    ctx.fillStyle = "#2b1d12";
    ctx.fillRect(mx + 28, my + 10, 44, 4);
    // Glowing amber gem in front of cavern
    ctx.fillStyle = "#3a2409";
    ctx.fillRect(mx + 39, my + 40, 20, 20);
    ctx.fillStyle = "#f29d2e";
    ctx.fillRect(mx + 41, my + 42, 16, 16);
    ctx.fillStyle = "#ffe066";
    ctx.fillRect(mx + 45, my + 44, 6, 8);

    // 4. Phế Tích Vô Sắc (Bottom-Right Crenellated Ruined Fortress + Skull)
    const rx = 382;
    const ry = 224;
    ctx.fillStyle = "#101114";
    ctx.fillRect(rx - 4, ry + 6, 112, 54);
    ctx.fillStyle = "#52565e";
    ctx.fillRect(rx, ry + 8, 48, 48);
    // Broken battlements
    ctx.fillRect(rx, ry, 12, 8);
    ctx.fillRect(rx + 18, ry + 2, 12, 6);
    ctx.fillRect(rx + 36, ry, 12, 8);
    ctx.fillStyle = "#6c717a";
    ctx.fillRect(rx + 6, ry + 12, 36, 10);
    ctx.fillStyle = "#1a1b1f";
    ctx.fillRect(rx + 14, ry + 28, 20, 26);
    ctx.fillStyle = "#383b42";
    ctx.fillRect(rx + 48, ry + 14, 54, 42);
    ctx.fillRect(rx + 56, ry + 8, 12, 6);
    ctx.fillRect(rx + 80, ry + 10, 14, 4);
    ctx.fillStyle = "#16171b";
    ctx.fillRect(rx + 58, ry + 26, 18, 26);
    ctx.fillRect(rx + 84, ry + 26, 14, 26);
    this._drawPixelSkull(ctx, rx + 30, ry + 8, true);

    // Double-ruled vintage ink map border inside parchment edge
    ctx.strokeStyle = "#4d351c";
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.strokeStyle = "#825d36";
    ctx.lineWidth = 1;
    ctx.strokeRect(18, 18, w - 36, h - 36);

    // Crisp region titles (accurate Vietnamese diacritics!)
    const drawTitle = (txt: string, x: number, y: number, fill = "#2b1d0e", stroke = "#ebd2a2") => {
      drawOutlinedCanvasText(ctx, txt, x, y, {
        sizePx: 14,
        weight: 800,
        family: FONT_STACK_SANS,
        fillStyle: fill,
        strokeStyle: stroke,
        lineWidth: 3,
      });
    };
    drawTitle("Thị Trấn Khởi Nguyên", 130, 44);
    drawTitle("Rừng Thạch Anh", 438, 60);
    drawTitle("Đồng Cỏ Xám", 272, 144, "#1f180b", "#b6cc84");
    drawTitle("Hầm Mỏ Hổ Phách", 146, 314);
    drawTitle("Phế Tích Vô Sắc", 438, 314, "#f4f6fa", "#14151a");

    // Plot ALL real WAYPOINTS in clear non-overlapping landmark positions!
    const wpCoords: [number, number][] = [
      [162, 114], // Town center
      [298, 84],  // Meadow north
      [246, 186], // Meadow west
      [322, 178], // Meadow south-east
      [444, 114], // Forest north
      [496, 152], // Forest east
      [182, 232], // Amber mine east ridge (clear of text!)
      [372, 248], // Ruins west gate
      [458, 264], // Ruins citadel
    ];
    this.canvasHits = [];
    WAYPOINTS.forEach((wp, idx) => {
      const pos = wpCoords[idx] ?? [272, 160];
      const on = this.game.colorSys.unlockedWaypoints.has(wp.id);
      this._drawRainbowPillar(ctx, pos[0], pos[1], on);
      this.canvasHits.push({ mapId: wp.biome, wpId: wp.id, x: pos[0], y: pos[1], unlocked: on });
    });
    this._drawPixelSkull(ctx, 444, 130, true);

    // Live Player marker mapped to current region zone
    const ptx = this.game.player.x / TILE_SIZE;
    const pty = this.game.player.y / TILE_SIZE;
    let pPos: [number, number];
    if (Math.hypot(ptx - 80, pty - 80) < 22) {
      pPos = [142, 108];
    } else if (ptx < 80 && pty < 80) {
      pPos = [268, 170];
    } else if (ptx >= 80 && pty < 80) {
      pPos = [422, 126];
    } else if (ptx < 80 && pty >= 80) {
      pPos = [144, 248];
    } else {
      pPos = [416, 254];
    }
    ctx.fillStyle = "#100c08";
    ctx.fillRect(pPos[0] - 6, pPos[1] - 6, 12, 12);
    ctx.fillStyle = "#ffe066";
    ctx.fillRect(pPos[0] - 5, pPos[1] - 5, 10, 10);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(pPos[0] - 2, pPos[1] - 2, 4, 4);
  }

  render() {
    this.game.tileRenderer.syncOverviewMap(this.game.world, this.game.colorSys);

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.canvasHits = [];

    const wmapBox = this.root.querySelector(".wmap-mockup-box");
    const regionLabelsEl = document.getElementById("wmap-region-labels");
    wmapBox?.classList.toggle("is-expansion-map", Boolean(this.game.world.mapId));
    regionLabelsEl?.classList.toggle("hidden", Boolean(this.game.world.mapId));

    if (!this.game.world.mapId) {
      this._drawVintageParchmentOverworld(ctx, w, h);
    } else {
      const scaleX = w / WORLD_COLS;
      const scaleY = h / WORLD_ROWS;
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = "#d4ad73";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(this.game.tileRenderer.overviewCanvas, 18, 18, w - 36, h - 36);
      ctx.strokeStyle = "#4d351c";
      ctx.lineWidth = 2;
      ctx.strokeRect(14, 14, w - 28, h - 28);

      const map = EXPANSION_MAPS[this.game.world.mapId];
      drawOutlinedCanvasText(ctx, `${map.name} · LV ${map.minLevel}-${map.recommendedLevel}`, w / 2, 34, {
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
        this._drawRainbowPillar(ctx, x, y, on);
        this.canvasHits.push({ mapId: map.id, wpId: waypoint.id, x, y, unlocked: on });
      }
      const px = Math.round((this.game.player.x / TILE_SIZE) * scaleX);
      const py = Math.round((this.game.player.y / TILE_SIZE) * scaleY);
      ctx.fillStyle = "#100c08";
      ctx.fillRect(px - 6, py - 6, 12, 12);
      ctx.fillStyle = "#ffe066";
      ctx.fillRect(px - 5, py - 5, 10, 10);
    }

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

    const mapRows = mapCatalog.map((map) => {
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
    }).join("");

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
      `<div class="map-list-section"><div class="section-hdr">BẢN ĐỒ · KHÁM PHÁ VÀ DỊ CHUYỂN</div>${mapRows}</div>` +
      `<div class="map-list-section"><div class="section-hdr">ĐIỂM DỊCH CHUYỂN ĐÃ MỞ</div>${legacyWaypointRows}${expansionWaypointRows}</div>`;

    this.listEl.querySelectorAll<HTMLButtonElement>("[data-map-tp]").forEach((el) => {
      el.addEventListener("click", () => {
        const mapId = el.dataset.mapTp;
        if (!mapId || !Object.prototype.hasOwnProperty.call(MAP_CATALOG, mapId)) return;
        this.game.fastTravelToMap(mapId as MapId);
      });
    });

    this.listEl.querySelectorAll<HTMLButtonElement>("[data-tp]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = el.dataset.tp;
        const mapId = el.dataset.mapId;
        if (!id || !mapId || !Object.prototype.hasOwnProperty.call(MAP_CATALOG, mapId)) return;
        if (this.game.isMapWaypointUnlocked(mapId as MapId, id)) {
          this.game.fastTravelToMapWaypoint(mapId as MapId, id);
        } else {
          sfx.playForgeFail();
        }
      });
    });
  }
}
