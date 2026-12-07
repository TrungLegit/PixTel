import type { BiomeId } from "../data/types";
import { TILE_SIZE, WORLD_COLS, WORLD_ROWS } from "../data/worldConfig";
import { TileKind } from "./tileKind";

export type TutorialDojoAction = "move" | "attack" | "charge" | "dash" | "skill_e" | "potion" | "interact";
export type TutorialDojoSubPhase = "potion" | "sparring" | "portal";
export type TutorialFocusTarget =
  | "none"
  | "move"
  | "attack"
  | "charge"
  | "dash"
  | "skill_e"
  | "potion"
  | "combat"
  | "portal";

export interface TutorialDojoLayout {
  tiles: Uint8Array;
  variants: Uint8Array;
  biome: BiomeId;
}

/**
 * Compact, vivid 36x20 tile Training Sanctuary centered at (80, 80) inside the 160x160 grid.
 * Keeps every training station within a short crisp sightline so newbies act immediately.
 */
export const TUTORIAL_DOJO_BOUNDS = {
  minTx: 62,
  maxTx: 98,
  minTy: 70,
  maxTy: 90,
  centerTx: 80,
  centerTy: 80,
} as const;

const tileCenter = (tx: number, ty: number) => ({
  tx,
  ty,
  x: tx * TILE_SIZE + TILE_SIZE * 0.5,
  y: ty * TILE_SIZE + TILE_SIZE * 0.5,
});

export const TUTORIAL_DOJO_SPOTS = {
  spawn: tileCenter(68, 80),
  movePad: tileCenter(75, 80),
  dummy: tileCenter(81, 80),
  skillClusterCenter: tileCenter(86, 80),
  skillClusterDummies: [
    tileCenter(86, 78),
    tileCenter(88, 80),
    tileCenter(86, 82),
  ],
  sparringSlime: tileCenter(84, 80),
  exitPortal: tileCenter(93, 80),
} as const;

function hash2(x: number, y: number, seed: number): number {
  let value = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  value = (value ^ (value >> 13)) * 1274126177;
  return ((value ^ (value >> 16)) >>> 0) / 4294967296;
}

export function generateTutorialDojoLayout(): TutorialDojoLayout {
  const tiles = new Uint8Array(WORLD_COLS * WORLD_ROWS);
  const variants = new Uint8Array(tiles.length);
  const { minTx, maxTx, minTy, maxTy } = TUTORIAL_DOJO_BOUNDS;

  tiles.fill(TileKind.Wall);

  for (let ty = 0; ty < WORLD_ROWS; ty++) {
    for (let tx = 0; tx < WORLD_COLS; tx++) {
      const idx = ty * WORLD_COLS + tx;
      variants[idx] = Math.floor(hash2(tx, ty, 7717) * 3);
      if (tx > minTx && tx < maxTx && ty > minTy && ty < maxTy) {
        tiles[idx] = TileKind.Ground;
      }
    }
  }

  const carve = (x0: number, y0: number, x1: number, y1: number, kind: TileKind) => {
    for (let ty = Math.max(minTy + 1, y0); ty <= Math.min(maxTy - 1, y1); ty++) {
      for (let tx = Math.max(minTx + 1, x0); tx <= Math.min(maxTx - 1, x1); tx++) {
        tiles[ty * WORLD_COLS + tx] = kind;
      }
    }
  };

  // Main cobbled training avenue linking Spawn -> Move Pad -> Dummy -> Skill Zone -> Exit Portal
  carve(66, 78, 95, 82, TileKind.Road);
  // Central sparring arena diamond/square
  carve(74, 74, 88, 86, TileKind.Road);
  // Corner decorative crystal reflection ponds (strictly clear of walk/combat lanes)
  carve(64, 72, 66, 74, TileKind.Water);
  carve(94, 72, 96, 74, TileKind.Water);
  carve(64, 86, 66, 88, TileKind.Water);
  carve(94, 86, 96, 88, TileKind.Water);

  return { tiles, variants, biome: "town" };
}

/**
 * Enforces strict step-by-step action gating inside Sân Tập Khởi Nguyên so new players
 * physically press each core button in sequence instead of mashing blindly.
 *
 * Step 0 (move):    ONLY movement unlocked
 * Step 1 (combo3):  + basic attack unlocked
 * Step 2 (charge):  + charged attack unlocked
 * Step 3 (dash):    + [SPACE] Dash unlocked
 * Step 4 (skill_e): + [E] Weapon Skill unlocked
 * Step 5 (world_ui):
 *   - subPhase "potion":   + [1] Potion unlocked (combat locked until healed!)
 *   - subPhase "sparring": ALL combat controls unlocked to defeat Sparring Slime
 *   - subPhase "portal":   ALL controls + [F] Exit Portal unlocked
 */
export function isTutorialActionUnlocked(
  stepIndex: number,
  subPhase: TutorialDojoSubPhase,
  action: TutorialDojoAction
): boolean {
  if (action === "move") return true;
  if (stepIndex <= 0) return false;
  if (action === "attack") {
    if (stepIndex === 5 && subPhase === "potion") return false;
    return stepIndex >= 1;
  }
  if (action === "charge") {
    if (stepIndex === 5 && subPhase === "potion") return false;
    return stepIndex >= 2;
  }
  if (action === "dash") {
    if (stepIndex === 5 && subPhase === "potion") return false;
    return stepIndex >= 3;
  }
  if (action === "skill_e") {
    if (stepIndex === 5 && subPhase === "potion") return false;
    return stepIndex >= 4;
  }
  if (action === "potion") {
    return stepIndex >= 5;
  }
  if (action === "interact") {
    return stepIndex >= 5 && subPhase === "portal";
  }
  return true;
}

export function getTutorialFocusTarget(
  stepIndex: number,
  subPhase: TutorialDojoSubPhase
): TutorialFocusTarget {
  switch (stepIndex) {
    case 0:
      return "move";
    case 1:
      return "attack";
    case 2:
      return "charge";
    case 3:
      return "dash";
    case 4:
      return "skill_e";
    case 5:
      if (subPhase === "potion") return "potion";
      if (subPhase === "sparring") return "combat";
      return "portal";
    default:
      return "none";
  }
}

export function getTutorialGateHint(
  stepIndex: number,
  subPhase: TutorialDojoSubPhase,
  isTouch: boolean
): string {
  switch (stepIndex) {
    case 0:
      return isTouch ? "Kéo Joystick tới vòng sáng trước!" : "Dùng [W A S D] tới vòng sáng trước!";
    case 1:
      return isTouch ? "Chạm ⚔ Đánh Mộc Nhân ×3 trước!" : "Nhấp Chuột Trái ×3 vào Mộc Nhân!";
    case 2:
      return isTouch ? "Giữ nút ⚔ rồi thả để Phá Giáp!" : "Giữ Chuột Trái rồi thả để Phá Giáp!";
    case 3:
      return isTouch ? "Chạm 💨 LƯỚT né vòng đỏ!" : "Nhấn [SPACE] lướt né vòng đỏ!";
    case 4:
      return isTouch ? "Chạm / Kéo nút ⚡ [E] vào 3 mục tiêu!" : "Nhấn [E] (hoặc Chuột Phải) vào 3 mục tiêu!";
    case 5:
      if (subPhase === "potion") {
        return isTouch ? "Chạm 🧪 Bình Máu để hồi HP!" : "Nhấn phím [1] uống Bình Máu trước!";
      }
      if (subPhase === "sparring") {
        return "Hạ Slime Tập Sự để mở Cổng!";
      }
      return isTouch ? "Đi vào Cổng hoặc chạm 🖐 [F]!" : "Đi vào Cổng hoặc nhấn [F] về Thị Trấn!";
    default:
      return "";
  }
}
