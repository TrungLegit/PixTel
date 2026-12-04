import { EXPANSION_MAPS } from "../src/data/maps";
import type { ExpansionMapId, MapId } from "../src/data/types";
import { TILE_SIZE, WORLD_H, WORLD_W } from "../src/data/worldConfig";
import { WorldMap } from "../src/world/worldMap";

export interface AntiCheatPeerState {
  mapId: string;
  lastValidX: number | null;
  lastValidY: number | null;
  lastMoveAt: number;
  teleportGraceUntil: number;
  speedViolations: number;
  lastCombatIntentAt: number;
  packetWindowStartAt: number;
  packetCountInWindow: number;
}

export interface MovementValidationResult {
  x: number;
  y: number;
  vx: number;
  vy: number;
  corrected: boolean;
  reason?: string;
}

const MIN_COORD = 24;
const MAX_X = WORLD_W - 24;
const MAX_Y = WORLD_H - 24;
const MAX_VALID_SPEED_PX_PER_SEC = 520;
const HARD_TELEPORT_DIST_PX = 280;
const MAX_PACKETS_PER_SEC = 65;
const MIN_COMBAT_INTERVAL_MS = 100;

let cachedLegacyWorld: WorldMap | null = null;
const cachedExpansionWorlds = new Map<ExpansionMapId, WorldMap>();

export function getServerWorldMap(mapId: MapId): WorldMap {
  if (Object.prototype.hasOwnProperty.call(EXPANSION_MAPS, mapId)) {
    const expId = mapId as ExpansionMapId;
    let world = cachedExpansionWorlds.get(expId);
    if (!world) {
      world = new WorldMap(expId);
      cachedExpansionWorlds.set(expId, world);
    }
    return world;
  }
  if (!cachedLegacyWorld) {
    cachedLegacyWorld = new WorldMap();
  }
  return cachedLegacyWorld;
}

export function createAntiCheatState(mapId: string, now = Date.now()): AntiCheatPeerState {
  return {
    mapId,
    lastValidX: null,
    lastValidY: null,
    lastMoveAt: now,
    teleportGraceUntil: now + 1_500,
    speedViolations: 0,
    lastCombatIntentAt: 0,
    packetWindowStartAt: now,
    packetCountInWindow: 0,
  };
}

export function grantTeleportGrace(state: AntiCheatPeerState, nextMapId: string, now = Date.now(), durationMs = 1_500): void {
  if (state.mapId !== nextMapId) {
    state.mapId = nextMapId;
    state.lastValidX = null;
    state.lastValidY = null;
  }
  state.teleportGraceUntil = now + durationMs;
  state.speedViolations = 0;
}

export function consumePacketBudget(state: AntiCheatPeerState, now = Date.now()): boolean {
  if (now - state.packetWindowStartAt >= 1_000) {
    state.packetWindowStartAt = now;
    state.packetCountInWindow = 0;
  }
  state.packetCountInWindow += 1;
  return state.packetCountInWindow <= MAX_PACKETS_PER_SEC;
}

export function checkCombatRateLimit(state: AntiCheatPeerState, now = Date.now()): boolean {
  if (now - state.lastCombatIntentAt < MIN_COMBAT_INTERVAL_MS) {
    return false;
  }
  state.lastCombatIntentAt = now;
  return true;
}

function clampCoord(value: number, min: number, max: number): number {
  return Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : min;
}

function findNearestWalkable(world: WorldMap, originX: number, originY: number): { x: number; y: number } {
  const cx = clampCoord(originX, MIN_COORD, MAX_X);
  const cy = clampCoord(originY, MIN_COORD, MAX_Y);
  if (!world.isBlocked(cx, cy, 3)) {
    return { x: cx, y: cy };
  }
  for (let radius = TILE_SIZE; radius <= TILE_SIZE * 8; radius += TILE_SIZE) {
    for (let angleIdx = 0; angleIdx < 12; angleIdx++) {
      const ang = (Math.PI * 2 * angleIdx) / 12;
      const nx = clampCoord(cx + Math.cos(ang) * radius, MIN_COORD, MAX_X);
      const ny = clampCoord(cy + Math.sin(ang) * radius, MIN_COORD, MAX_Y);
      if (!world.isBlocked(nx, ny, 3)) {
        return { x: Math.round(nx * 10) / 10, y: Math.round(ny * 10) / 10 };
      }
    }
  }
  return { x: Math.round(WORLD_W / 2), y: Math.round(WORLD_H / 2) };
}

export function validatePlayerMovement(
  state: AntiCheatPeerState,
  mapId: MapId,
  rawX: number,
  rawY: number,
  now = Date.now()
): MovementValidationResult {
  const world = getServerWorldMap(mapId);
  const outOfBounds =
    !Number.isFinite(rawX) ||
    !Number.isFinite(rawY) ||
    rawX < MIN_COORD ||
    rawY < MIN_COORD ||
    rawX > MAX_X ||
    rawY > MAX_Y;

  const clampedX = clampCoord(rawX, MIN_COORD, MAX_X);
  const clampedY = clampCoord(rawY, MIN_COORD, MAX_Y);
  const blocked = world.isBlocked(clampedX, clampedY, 3);

  if (outOfBounds || blocked) {
    if (state.mapId === mapId && state.lastValidX !== null && state.lastValidY !== null) {
      return {
        x: state.lastValidX,
        y: state.lastValidY,
        vx: 0,
        vy: 0,
        corrected: true,
        reason: outOfBounds
          ? "Tọa độ vượt quá biên giới bản đồ."
          : "Không thể đi xuyên qua tường hoặc vật cản.",
      };
    }
    const safe = findNearestWalkable(world, clampedX, clampedY);
    state.mapId = mapId;
    state.lastValidX = safe.x;
    state.lastValidY = safe.y;
    state.lastMoveAt = now;
    const shifted = outOfBounds || Math.hypot(safe.x - clampedX, safe.y - clampedY) > 12;
    return {
      x: safe.x,
      y: safe.y,
      vx: 0,
      vy: 0,
      corrected: shifted,
      ...(shifted ? { reason: "Vị trí xuất phát đã được đưa về ô hợp lệ gần nhất." } : {}),
    };
  }

  let vx = 0;
  let vy = 0;
  if (state.mapId === mapId && state.lastValidX !== null && state.lastValidY !== null) {
    const dtSec = Math.max(0.02, (now - state.lastMoveAt) / 1_000);
    const dx = clampedX - state.lastValidX;
    const dy = clampedY - state.lastValidY;
    const dist = Math.hypot(dx, dy);
    const speed = dist / dtSec;

    if (now > state.teleportGraceUntil && dist > 48 && speed > MAX_VALID_SPEED_PX_PER_SEC) {
      state.speedViolations += 1;
      if (state.speedViolations >= 2 || dist > HARD_TELEPORT_DIST_PX) {
        return {
          x: state.lastValidX,
          y: state.lastValidY,
          vx: 0,
          vy: 0,
          corrected: true,
          reason: "Tốc độ di chuyển bất thường — đã đồng bộ lại vị trí hợp lệ.",
        };
      }
    } else {
      state.speedViolations = 0;
    }

    vx = Math.round(Math.max(-360, Math.min(360, dx / dtSec)));
    vy = Math.round(Math.max(-360, Math.min(360, dy / dtSec)));
  }

  state.mapId = mapId;
  state.lastValidX = Math.round(clampedX * 10) / 10;
  state.lastValidY = Math.round(clampedY * 10) / 10;
  state.lastMoveAt = now;
  return {
    x: state.lastValidX,
    y: state.lastValidY,
    vx,
    vy,
    corrected: false,
  };
}
