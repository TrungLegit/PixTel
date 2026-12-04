import {
  CLASS_ALTAR_POS,
  GACHA_ALTAR_POS,
  STORAGE_CHEST_POS,
  TILE_SIZE,
  TOWN_NOTICE_BOARD_POS,
  WAYPOINTS,
} from "../data/worldConfig";
import { ITEMS } from "../data/items";
import { LORE_TABLETS } from "../data/lore";
import { EXPANSION_MAPS, MAP_CATALOG, type MapPortalDefinition, type MapWaypointDefinition } from "../data/maps";
import { getPortalUnlockRule } from "../data/portalRules";
import { TRIAL_SHRINES } from "../data/progression";
import { getNpcsForMap } from "../data/regionalNpcs";
import type { MapId, LoreTabletDef, NpcDef, WaypointDef } from "../data/types";
import type { ChestEntity, GroundLootEntity } from "./entities";
import type { ColorRestorationSystem } from "../graphics/colorRestoration";

export type InteractableTarget =
  | { kind: "npc"; npc: NpcDef; x: number; y: number; prompt: string; dist: number }
  | { kind: "altar"; x: number; y: number; prompt: string; dist: number }
  | { kind: "stash_chest"; x: number; y: number; prompt: string; dist: number }
  | { kind: "gacha_altar"; x: number; y: number; prompt: string; dist: number }
  | { kind: "notice_board"; read: boolean; x: number; y: number; prompt: string; dist: number }
  | { kind: "portal"; portal: MapPortalDefinition; x: number; y: number; prompt: string; dist: number }
  | { kind: "waypoint"; wp: WaypointDef; unlocked: boolean; x: number; y: number; prompt: string; dist: number }
  | { kind: "map_waypoint"; mapId: MapId; waypoint: MapWaypointDefinition; unlocked: boolean; x: number; y: number; prompt: string; dist: number }
  | { kind: "lore"; lore: LoreTabletDef; read: boolean; x: number; y: number; prompt: string; dist: number }
  | { kind: "trial"; challengeId: string; title: string; completed: boolean; x: number; y: number; prompt: string; dist: number }
  | { kind: "chest"; chest: ChestEntity; x: number; y: number; prompt: string; dist: number }
  | { kind: "loot"; loot: GroundLootEntity; x: number; y: number; prompt: string; dist: number };

const INTERACT_RANGE = 32;

/**
 * Finds the highest-priority nearby [F] interactable around the player.
 */
export function findNearestInteractable(
  px: number,
  py: number,
  colorSys: ColorRestorationSystem,
  chests: ChestEntity[],
  groundLoot: GroundLootEntity[],
  discoveredLore?: ReadonlySet<string>,
  needsStarterStash = false,
  completedTrials: ReadonlySet<string> = new Set(),
  postgameUnlocked = false,
  activeMapId?: MapId,
  unlockedMapWaypoints: ReadonlySet<string> = new Set(),
  unlockedPortalIdsOrNoticeRead: ReadonlySet<string> | boolean = new Set(),
  noticeBoardReadOrPortals: boolean | ReadonlySet<string> = false
): InteractableTarget | null {
  const unlockedPortalIds: ReadonlySet<string> =
    typeof unlockedPortalIdsOrNoticeRead !== "boolean"
      ? unlockedPortalIdsOrNoticeRead
      : typeof noticeBoardReadOrPortals !== "boolean"
        ? noticeBoardReadOrPortals
        : new Set();
  const noticeBoardRead =
    typeof noticeBoardReadOrPortals === "boolean"
      ? noticeBoardReadOrPortals
      : typeof unlockedPortalIdsOrNoticeRead === "boolean"
        ? unlockedPortalIdsOrNoticeRead
        : false;
  let best: InteractableTarget | null = null;
  let bestScore = Infinity;

  const consider = (cand: InteractableTarget, priorityBias: number) => {
    const score = cand.dist + priorityBias;
    if (cand.dist <= INTERACT_RANGE && score < bestScore) {
      bestScore = score;
      best = cand;
    }
  };

  if (activeMapId) {
    for (const portal of MAP_CATALOG[activeMapId].portals) {
      const x = portal.x;
      const y = portal.y;
      const dist = Math.hypot(px - x, py - y);
      const destination = MAP_CATALOG[portal.toMapId];
      const rule = getPortalUnlockRule(portal.id);
      const isGateSealed = Boolean(
        rule && (rule.alwaysCheckRequirements || !unlockedPortalIds.has(portal.id))
      );
      const prompt = !isGateSealed || !rule
        ? `[F] Đi đến ${destination.name}`
        : rule.alwaysCheckRequirements
          ? `[F] ⚔️ Thẩm Định & Vào ${destination.name} (Lv${rule.minLevel}+)`
          : `[F] 🔒 Mở ${rule.title} → ${destination.name}`;
      consider(
        {
          kind: "portal",
          portal,
          x,
          y,
          prompt,
          dist,
        },
        -8
      );
    }
  }

  const isExpansionMap = Boolean(activeMapId && Object.prototype.hasOwnProperty.call(EXPANSION_MAPS, activeMapId));
  if (activeMapId && "spawnPoint" in MAP_CATALOG[activeMapId]) {
    for (const waypoint of MAP_CATALOG[activeMapId].waypoints) {
      const x = waypoint.tx * TILE_SIZE + 8;
      const y = waypoint.ty * TILE_SIZE + 8;
      const dist = Math.hypot(px - x, py - y);
      const unlocked = unlockedMapWaypoints.has(waypoint.id);
      consider(
        {
          kind: "map_waypoint",
          mapId: activeMapId,
          waypoint,
          unlocked,
          x,
          y,
          prompt: unlocked ? `[F] Hồi phục & Hồi sinh (${waypoint.name})` : `[F] KÍCH HOẠT ${waypoint.name}`,
          dist,
        },
        unlocked ? 5 : -4
      );
    }
  }
  // 1. Active-map NPCs (Origin Town + 10 Functional Regional Specialists)
  for (const npc of getNpcsForMap(activeMapId ?? "town")) {
    const x = npc.tx * TILE_SIZE + 8;
    const y = npc.ty * TILE_SIZE + 8;
    const dist = Math.hypot(px - x, py - y);
    consider(
      { kind: "npc", npc: npc as unknown as NpcDef, x, y, prompt: `[F] Nói chuyện: ${npc.name}`, dist },
      0
    );
  }

  const isTownMap = !activeMapId || activeMapId === "town";
  if (isTownMap) {
  // 2. Class Altar
  {
    const x = CLASS_ALTAR_POS.tx * TILE_SIZE + 8;
    const y = CLASS_ALTAR_POS.ty * TILE_SIZE + 8;
    const dist = Math.hypot(px - x, py - y);
    consider(
      { kind: "altar", x, y, prompt: `[F] Đài Đổi Class`, dist },
      2
    );
  }

  // 2b. Personal Storage Chest right beside Spawn (Rương Cá Nhân / Rương Tân Thủ)
  {
    const x = STORAGE_CHEST_POS.tx * TILE_SIZE + 8;
    const y = STORAGE_CHEST_POS.ty * TILE_SIZE + 8;
    const dist = Math.hypot(px - x, py - y);
    consider(
      {
        kind: "stash_chest",
        x,
        y,
        prompt: needsStarterStash
          ? `[F] 📦 Mở Rương Tân Thủ — Nhận & Trang Bị Vũ Khí!`
          : `[F] 📦 Mở Rương Cá Nhân (Cất / Lấy Đồ)`,
        dist,
      },
      needsStarterStash ? -2 : 0
    );
  }

  // 2c. Seasonal Gacha Altar (Đài Rương Gacha Mùa)
  {
    const x = GACHA_ALTAR_POS.tx * TILE_SIZE + 8;
    const y = GACHA_ALTAR_POS.ty * TILE_SIZE + 8;
    const dist = Math.hypot(px - x, py - y);
    consider(
      { kind: "gacha_altar", x, y, prompt: `[F] ★ Đài Rương Gacha Mùa [K]`, dist },
      1
    );
  }

  // 2d. Origin Town Notice Board (Bảng Thông Báo Làng — Nhật Ký Hành Trình [J])
  {
    const x = TOWN_NOTICE_BOARD_POS.tx * TILE_SIZE + 8;
    const y = TOWN_NOTICE_BOARD_POS.ty * TILE_SIZE + 8;
    const dist = Math.hypot(px - x, py - y);
    consider(
      {
        kind: "notice_board",
        read: noticeBoardRead,
        x,
        y,
        prompt: noticeBoardRead
          ? `[F] Bảng Thông Báo Làng (Nhật Ký [J])`
          : `[F] ★ Đọc Bảng Thông Báo Làng Mới!`,
        dist,
      },
      6
    );
  }
  }

  if (!isExpansionMap) {
  // 3. Chroma Waypoints
  for (const wp of WAYPOINTS) {
    if (activeMapId && wp.biome !== activeMapId) continue;
    const x = wp.tx * TILE_SIZE + 8;
    const y = wp.ty * TILE_SIZE + 8;
    const dist = Math.hypot(px - x, py - y);
    const unlocked = colorSys.unlockedWaypoints.has(wp.id);
    consider(
      {
        kind: "waypoint",
        wp,
        unlocked,
        x,
        y,
        prompt: unlocked ? `[F] Hồi phục & Bản đồ (${wp.name})` : `[F] KÍCH HOẠT ${wp.name}`,
        dist,
      },
      unlocked ? 5 : -4
    );
  }

  // 3b. Ancient Lore Tablets (Bia Ký Lăng Kính)
  for (const lore of LORE_TABLETS) {
    if (activeMapId && lore.biome !== activeMapId) continue;
    const x = lore.tx * TILE_SIZE + 8;
    const y = lore.ty * TILE_SIZE + 8;
    const dist = Math.hypot(px - x, py - y);
    const read = discoveredLore ? discoveredLore.has(lore.id) : false;
    consider(
      {
        kind: "lore",
        lore,
        read,
        x,
        y,
        prompt: read ? `[F] Đọc lại Bia Ký: ${lore.title}` : `[F] ★ GIẢI MÃ BIA KÝ: ${lore.title}`,
        dist,
      },
      read ? 4 : -5
    );
  }

  // 3c. Risk-reward shrine trials and the postgame rematch altar.
  for (const trial of TRIAL_SHRINES) {
    if (trial.id === "trial_eraser_echo" && !postgameUnlocked) continue;
    const x = trial.tx * TILE_SIZE + 8;
    const y = trial.ty * TILE_SIZE + 8;
    const dist = Math.hypot(px - x, py - y);
    const completed = completedTrials.has(trial.id);
    consider(
      {
        kind: "trial",
        challengeId: trial.id,
        title: trial.title,
        completed,
        x,
        y,
        prompt: completed
          ? `[F] ${trial.title} — ĐÃ VƯỢT QUA`
          : `[F] ${trial.title} — ${trial.description}`,
        dist,
      },
      completed ? 4 : -3
    );
  }
  }

  // 4. Unlocked or Locked Chests
  for (const chest of chests) {
    if (chest.state === "opened") continue;
    const dist = Math.hypot(px - chest.x, py - chest.y);
    consider(
      {
        kind: "chest",
        chest,
        x: chest.x,
        y: chest.y,
        prompt:
          chest.state === "unlocked"
            ? `[F] Mở Rương Kho Báu`
            : `Rương đang bị khóa (Diệt hết quái trong trại!)`,
        dist,
      },
      chest.state === "unlocked" ? -3 : 8
    );
  }

  // 5. Ground Equipment Loot
  for (const loot of groundLoot) {
    if (loot.kind !== "item" || !loot.item) continue;
    const def = ITEMS[loot.item.defId];
    if (!def || def.category !== "equipment") continue;
    const dist = Math.hypot(px - loot.x, py - loot.y);
    consider(
      {
        kind: "loot",
        loot,
        x: loot.x,
        y: loot.y,
        prompt: `[F] Nhặt ${def.name}`,
        dist,
      },
      3
    );
  }

  return best;
}
