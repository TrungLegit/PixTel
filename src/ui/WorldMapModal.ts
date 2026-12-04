import { BIOME_CONFIGS, TILE_SIZE, WAYPOINTS, WORLD_CAMPS, WORLD_COLS, WORLD_ROWS } from "../data/worldConfig";
import { canEnterMap, EXPANSION_MAPS, MAP_CATALOG } from "../data/maps";
import type { MapId } from "../data/types";
import type { PixTelOpenWorldGame } from "../game";
import { drawOutlinedCanvasText, FONT_STACK_SANS } from "../utils/typography";
import { sfx } from "../audio/chiptuneSynth";

/**
 * Interactive Open-World Map Modal [M]:
 * - Live Bleached / Restored 160x160 world canvas
 * - Biome & Boss arena markers + live Player position
 * - Clickable unlocked Chroma Waypoints for instant Fast Travel!
 */
export class WorldMapModalUI {
  private game: PixTelOpenWorldGame;
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private listEl: HTMLElement;
  private statsEl: HTMLElement;

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
    this.root = document.getElementById("modal-world-map")!;
    this.canvas = document.getElementById("world-map-canvas") as HTMLCanvasElement;
    this.ctx = this.canvas.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = false;
    this.listEl = document.getElementById("waypoint-fast-list")!;
    this.statsEl = document.getElementById("world-map-stats")!;

    document.getElementById("btn-close-map")!.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal(null);
    });

    // Click directly on the current map to fast travel to a nearby unlocked waypoint.
    this.canvas.addEventListener("click", (ev) => {
      const rect = this.canvas.getBoundingClientRect();
      const tx = ((ev.clientX - rect.left) / rect.width) * WORLD_COLS;
      const ty = ((ev.clientY - rect.top) / rect.height) * WORLD_ROWS;
      const currentMap = MAP_CATALOG[this.game.currentMapId];
      if ("spawnPoint" in currentMap) {
        for (const waypoint of currentMap.waypoints) {
          if (!this.game.isMapWaypointUnlocked(currentMap.id, waypoint.id)) continue;
          if (Math.hypot(tx - waypoint.tx, ty - waypoint.ty) <= 10) {
            this.game.fastTravelToMapWaypoint(currentMap.id, waypoint.id);
            return;
          }
        }
        return;
      }
      for (const wp of WAYPOINTS) {
        if (!this.game.colorSys.unlockedWaypoints.has(wp.id)) continue;
        if (Math.hypot(tx - wp.tx, ty - wp.ty) <= 10) {
          this.game.fastTravelTo(wp.id);
          return;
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

  render() {
    this.game.tileRenderer.syncOverviewMap(this.game.world, this.game.colorSys);

    const ctx = this.ctx;
    const w = this.canvas.width; // 320
    const h = this.canvas.height; // 320
    const scale = w / WORLD_COLS; // 2x crisp pixel zoom

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.game.tileRenderer.overviewCanvas, 0, 0, w, h);

    const drawLbl = (text: string, tx: number, ty: number, col: string) => {
      const x = Math.round(tx * scale);
      const y = Math.round(ty * scale);
      ctx.fillStyle = "rgba(14, 12, 24, 0.92)";
      ctx.fillRect(x - 56, y - 10, 112, 16);
      drawOutlinedCanvasText(ctx, text, x, y + 2, {
        sizePx: 12,
        weight: 700,
        family: FONT_STACK_SANS,
        fillStyle: col,
        strokeStyle: "#07060d",
        lineWidth: 3,
      });
    };
    if (!this.game.world.mapId) {
      drawLbl("ĐỒNG CỎ (LV1-5)", 34, 16, "#7ef098");
      drawLbl("THẠCH ANH (LV5-10)", 126, 12, "#66f2ff");
      drawLbl("THỊ TRẤN", 80, 72, "#ffe066");
      drawLbl("HỔ PHÁCH (LV10-15)", 34, 152, "#ffaa44");
      drawLbl("PHẾ TÍCH (LV15-20)", 124, 152, "#e088ff");

      for (const camp of WORLD_CAMPS) {
        const x = Math.round(camp.tx * scale);
        const y = Math.round(camp.ty * scale);
        if (camp.id.includes("boss")) {
          ctx.fillStyle = "#100c18";
          ctx.fillRect(x - 5, y - 5, 10, 10);
          ctx.fillStyle = "#ff2e55";
          ctx.fillRect(x - 4, y - 4, 8, 8);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(x - 2, y - 2, 1, 1);
          ctx.fillRect(x + 1, y - 2, 1, 1);
          ctx.fillRect(x - 2, y + 1, 4, 1);
        } else {
          ctx.fillStyle = "#100c18";
          ctx.fillRect(x - 3, y - 3, 6, 6);
          ctx.fillStyle = camp.hasLockedChest ? "#ffaa33" : "#ff7744";
          ctx.fillRect(x - 2, y - 2, 4, 4);
          ctx.fillStyle = "#fff4cc";
          ctx.fillRect(x - 1, y - 1, 1, 1);
        }
      }

      for (const wp of WAYPOINTS) {
        const x = Math.round(wp.tx * scale);
        const y = Math.round(wp.ty * scale);
        const on = this.game.colorSys.unlockedWaypoints.has(wp.id);
        ctx.fillStyle = "#0e0c18";
        ctx.fillRect(x - 5, y - 5, 10, 10);
        ctx.fillStyle = on ? "#38f2ff" : "#7c8291";
        ctx.fillRect(x - 4, y - 4, 8, 8);
        ctx.fillStyle = on ? "#ffffff" : "#3a3d45";
        ctx.fillRect(x - 2, y - 2, 4, 4);
      }
    } else {
      const map = EXPANSION_MAPS[this.game.world.mapId];
      drawLbl(`${map.name} · LV${map.minLevel}-${map.recommendedLevel}`, 80, 8, map.difficultyTier.color);
      for (const mine of map.mines) {
        const x = Math.round(mine.tx * scale);
        const y = Math.round(mine.ty * scale);
        ctx.fillStyle = "#ffb347";
        ctx.fillRect(x - 2, y - 2, 5, 5);
      }
      for (const chest of map.chests) {
        const x = Math.round(chest.tx * scale);
        const y = Math.round(chest.ty * scale);
        ctx.fillStyle = "#ffe066";
        ctx.fillRect(x - 3, y - 3, 6, 6);
      }
      for (const portal of map.portals) {
        const x = Math.round((portal.x / TILE_SIZE) * scale);
        const y = Math.round((portal.y / TILE_SIZE) * scale);
        ctx.fillStyle = "#100c18";
        ctx.fillRect(x - 3, y - 3, 6, 6);
        ctx.fillStyle = "#b266ff";
        ctx.fillRect(x - 2, y - 2, 4, 4);
      }
      for (const waypoint of map.waypoints) {
        const x = Math.round(waypoint.tx * scale);
        const y = Math.round(waypoint.ty * scale);
        const on = this.game.isMapWaypointUnlocked(map.id, waypoint.id);
        ctx.fillStyle = "#0e0c18";
        ctx.fillRect(x - 5, y - 5, 10, 10);
        ctx.fillStyle = on ? "#38f2ff" : "#7c8291";
        ctx.fillRect(x - 4, y - 4, 8, 8);
        ctx.fillStyle = on ? "#ffffff" : "#3a3d45";
        ctx.fillRect(x - 2, y - 2, 4, 4);
      }
      const bossPoint = map.waypoints[map.waypoints.length - 1];
      if (map.bossIds.length && bossPoint) {
        const x = Math.round(bossPoint.tx * scale);
        const y = Math.round(bossPoint.ty * scale);
        ctx.fillStyle = "#ff2e55";
        ctx.fillRect(x - 2, y - 2, 5, 5);
      }
    }

    // Player Marker
    const px = Math.round((this.game.player.x / TILE_SIZE) * scale);
    const py = Math.round((this.game.player.y / TILE_SIZE) * scale);
    ctx.fillStyle = "#100c18";
    ctx.fillRect(px - 4, py - 4, 9, 9);
    ctx.fillStyle = "#ffe066";
    ctx.fillRect(px - 3, py - 3, 7, 7);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(px - 1, py - 1, 3, 3);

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
