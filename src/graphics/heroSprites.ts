import type { ClassId, GearVisualTier, HeroVisualLoadout } from "../data/types";
import type { CompiledSprite } from "./pixelSprites";
import { PixelBuf, hexToU32, hueRamp } from "./pixelCraft";
import { buildPa1NpcCompiledMap } from "./npcModels";

export type { HeroVisualLoadout };

/**
 * Dynamic Equipment-Driven 24x24 pixel character models for PIXTEL's 4 playable classes
 * (x4 walk frames) plus 3 Origin Town NPCs.
 *
 * Visually reflects every equipped slot:
 * - Unarmored (`armorTier === "none"`): humble novice linen tunic & bare head with class-styled hair/eyes
 * - Armored (`common..legendary`): full class armor/helmet/hat/hood/goggles evolving through 5 rarity palettes
 * - Unarmed (`weaponTier === "none"`): bare fists raised in a martial punch guard
 * - Armed (`common..legendary`): class signature weapon + shield/staff/daggers/carbine with tier & +5/+8 gleam
 * - Ring (`ringTier !== "none"`): luminous hand/cuff accent
 * - Pix-Chip (`chipTier !== "none"`): orbiting floating pixel rune core behind the hero's shoulder
 */

function finalizeCharacter(
  buf: PixelBuf,
  litOutlineHex: string,
  shadeOutlineHex: string,
  rimHighlightHex = "#fff8e8"
): CompiledSprite {
  buf.smoothEdge();
  buf.applyRimLight(hexToU32(rimHighlightHex), 0.28, 0.22);
  buf.applySelout(hexToU32(litOutlineHex), hexToU32(shadeOutlineHex), 0.36);

  // Lazy-bake secondary canvases (left/white/bleached) only on first demand to cut upfront VRAM ~6x!
  const right = buf.toCanvas();
  const actor = buf.toActor();
  let flippedBuf: PixelBuf | null = null;
  let leftCache: HTMLCanvasElement | null = null;
  let whiteRightCache: HTMLCanvasElement | null = null;
  let whiteLeftCache: HTMLCanvasElement | null = null;
  let bleachedRightCache: HTMLCanvasElement | null = null;
  let bleachedLeftCache: HTMLCanvasElement | null = null;
  const ensureFlipped = () => {
    if (!flippedBuf) flippedBuf = buf.flipH();
    return flippedBuf;
  };

  return {
    w: buf.w,
    h: buf.h,
    right,
    get left() {
      if (!leftCache) leftCache = ensureFlipped().toCanvas();
      return leftCache;
    },
    get whiteRight() {
      if (!whiteRightCache) whiteRightCache = buf.toWhiteCanvas();
      return whiteRightCache;
    },
    get whiteLeft() {
      if (!whiteLeftCache) whiteLeftCache = ensureFlipped().toWhiteCanvas();
      return whiteLeftCache;
    },
    get bleachedRight() {
      if (!bleachedRightCache) bleachedRightCache = buf.toBleachedCanvas();
      return bleachedRightCache;
    },
    get bleachedLeft() {
      if (!bleachedLeftCache) bleachedLeftCache = ensureFlipped().toBleachedCanvas();
      return bleachedLeftCache;
    },
    actor,
  };
}

function tierAccentRamp(tier: GearVisualTier, fallbackHue: number): Uint32Array {
  switch (tier) {
    case "common":
      return hueRamp(4, { hue: 214, sat: 0.28, lightMin: 0.3, lightMax: 0.86, shift: 18 });
    case "uncommon":
      return hueRamp(4, { hue: 146, sat: 0.84, lightMin: 0.3, lightMax: 0.88, shift: 22 });
    case "rare":
      return hueRamp(4, { hue: 192, sat: 0.92, lightMin: 0.32, lightMax: 0.92, shift: 20 });
    case "epic":
      return hueRamp(4, { hue: 282, sat: 0.88, lightMin: 0.3, lightMax: 0.88, shift: 26 });
    case "legendary":
      return hueRamp(4, { hue: 42, sat: 0.96, lightMin: 0.38, lightMax: 0.94, shift: 24 });
    default:
      return hueRamp(4, { hue: fallbackHue, sat: 0.55, lightMin: 0.3, lightMax: 0.85, shift: 18 });
  }
}

function tierMetalRamp(tier: GearVisualTier, defaultHue: number, defaultSat: number): Uint32Array {
  switch (tier) {
    case "common":
      return hueRamp(5, { hue: defaultHue, sat: Math.max(0.18, defaultSat * 0.65), lightMin: 0.22, lightMax: 0.78, shift: 18 });
    case "uncommon":
      return hueRamp(5, { hue: 150, sat: 0.52, lightMin: 0.2, lightMax: 0.78, shift: 22 });
    case "rare":
      return hueRamp(5, { hue: defaultHue, sat: defaultSat, lightMin: 0.24, lightMax: 0.88, shift: 26 });
    case "epic":
      return hueRamp(5, { hue: 278, sat: 0.68, lightMin: 0.2, lightMax: 0.84, shift: 28 });
    case "legendary":
      return hueRamp(5, { hue: 42, sat: 0.84, lightMin: 0.28, lightMax: 0.92, shift: 26 });
    default:
      return hueRamp(5, { hue: defaultHue, sat: defaultSat, lightMin: 0.24, lightMax: 0.86, shift: 24 });
  }
}

function drawFloatingChipMote(b: PixelBuf, tier: GearVisualTier, frame: number, bob: number) {
  if (tier === "none") return;
  const r = tierAccentRamp(tier, 190);
  const my = 4 + bob + (frame === 1 ? -1 : frame === 3 ? 1 : 0);
  const mx = 4;
  b.pset(mx, my, r[3]);
  b.pset(mx + 1, my, hexToU32("#ffffff"));
  b.pset(mx, my + 1, r[2]);
  b.pset(mx + 1, my + 1, r[1]);
  if (tier === "epic" || tier === "legendary") {
    b.pset(mx - 1, my, r[1]);
    b.pset(mx + 1, my - 1, r[3]);
  }
}

function drawRingGlint(b: PixelBuf, tier: GearVisualTier, x: number, y: number) {
  if (tier === "none") return;
  const r = tierAccentRamp(tier, 44);
  b.pset(x, y, r[3]);
  b.pset(x, y - 1, tier === "legendary" || tier === "epic" ? hexToU32("#ffffff") : r[2]);
}

function drawBareFists(
  b: PixelBuf,
  skin: Uint32Array,
  bob: number,
  stride: number,
  ringTier: GearVisualTier
) {
  const fOff = stride;
  // Back/left raised guard fist
  b.rect(5, 13 + bob - fOff, 3, 3, skin[2]);
  b.pset(5, 13 + bob - fOff, skin[3]);
  // Front/right lead punch fist
  b.rect(16, 12 + bob + fOff, 3, 3, skin[2]);
  b.rect(16, 12 + bob + fOff, 2, 1, skin[3]);
  drawRingGlint(b, ringTier, 17, 13 + bob + fOff);
}

/**
 * Novice unarmored body with unmistakable per-class head & back signature silhouettes
 * so Level 1 characters remain immediately distinct while still transforming dramatically when geared!
 */
function drawUnarmoredNovice(
  b: PixelBuf,
  classId: ClassId,
  frame: number,
  loadout: HeroVisualLoadout
) {
  const skin = hueRamp(4, { hue: 24, sat: 0.56, satDrop: 0.12, lightMin: 0.42, lightMax: 0.86, shift: 16 });
  const linen = hueRamp(4, { hue: 34, sat: 0.24, satDrop: 0.08, lightMin: 0.28, lightMax: 0.72, shift: 14 });
  const leather = hueRamp(4, { hue: 26, sat: 0.46, satDrop: 0.12, lightMin: 0.18, lightMax: 0.48, shift: 16 });

  const hairHue =
    classId === "prism_knight"
      ? 216
      : classId === "chroma_mage"
        ? 280
        : classId === "bit_rogue"
          ? 344
          : classId === "chroma_ranger"
            ? 148
            : 34;
  const hair = hueRamp(4, { hue: hairHue, sat: 0.62, lightMin: 0.22, lightMax: 0.74, shift: 22 });
  const eyeCol =
    classId === "prism_knight"
      ? hexToU32("#5ef2ff")
      : classId === "chroma_mage"
        ? hexToU32("#ffee66")
        : classId === "bit_rogue"
          ? hexToU32("#ff4477")
          : classId === "chroma_ranger"
            ? hexToU32("#6effa8")
            : hexToU32("#ffe066");

  const bob = frame === 1 || frame === 3 ? -1 : 0;
  const stride = frame === 1 ? 1 : frame === 3 ? -1 : 0;
  const wave = frame === 1 ? -1 : frame === 3 ? 1 : 0;

  // 1) Signature Level-1 BACK silhouette accent (drawn behind torso)
  if (classId === "prism_knight") {
    // Short novice squire shoulder cape
    b.rect(5, 10 + bob, 3, 7, hexToU32("#2563eb"));
    b.rect(4, 14 + bob + Math.max(0, wave), 2, 4, hexToU32("#1d4ed8"));
  } else if (classId === "chroma_mage") {
    // 3 tiny orbiting elemental back motes (Fire / Ice / Volt) — zero cape!
    b.pset(5, 9 + bob + wave, hexToU32("#ff5a36"));
    b.pset(4, 13 + bob - wave, hexToU32("#5ef2ff"));
    b.pset(6, 16 + bob + wave, hexToU32("#ffe066"));
  } else if (classId === "bit_rogue") {
    // Twin fluttering crimson ninja scarf tails
    b.line(8, 10 + bob, 3, 9 + bob + wave, hexToU32("#ff2e63"));
    b.line(8, 11 + bob, 4, 12 + bob - wave, hexToU32("#c81d4e"));
  } else if (classId === "pixel_tinker") {
    // Compact novice volt battery pack + antenna rod
    b.rect(5, 10 + bob, 3, 5, hexToU32("#4b5563"));
    b.rect(6, 11 + bob, 1, 3, hexToU32("#44ee88"));
    b.line(6, 10 + bob, 5 + wave, 6 + bob, hexToU32("#d49144"));
    b.pset(5 + wave, 5 + bob, hexToU32("#ffe066"));
  } else if (classId === "chroma_ranger") {
    // Diagonal novice arrow quiver + fletched arrows behind shoulder
    b.line(6, 9 + bob, 9, 15 + bob, leather[2]);
    b.line(7, 9 + bob, 10, 15 + bob, leather[1]);
    b.pset(5, 8 + bob, hexToU32("#6effa8"));
    b.pset(7, 8 + bob, hexToU32("#ffe066"));
  }

  // Cloth trousers & simple leather boots
  b.rect(8 - stride, 17 + bob, 3, 3, leather[0]);
  b.rect(8 - stride - 1, 20, 4, 2, leather[0]);
  b.rect(12 + stride, 17 + bob, 3, 3, leather[1]);
  b.rect(12 + stride, 20, 4, 2, leather[1]);

  // Humble sleeveless linen tunic & rope belt
  b.rect(8, 10 + bob, 7, 7, linen[1]);
  b.rect(8, 10 + bob, 4, 6, linen[2]);
  b.rect(9, 11 + bob, 2, 2, linen[3]);
  b.rect(8, 15 + bob, 7, 1, leather[1]);
  // Bare arms
  b.rect(6, 11 + bob, 2, 3, skin[2]);
  b.rect(15, 11 + bob, 2, 3, skin[1]);

  // Bare Head + Distinct Class Hair Style, Eyes & Level-1 Headgear Signature
  b.litEllipse(11.5, 6.8 + bob, 3.6, 3.3, skin);
  b.rect(8, 3 + bob, 7, 3, hair[2]);
  b.rect(8, 3 + bob, 4, 2, hair[3]);
  b.pset(8, 6 + bob, hair[1]);
  if (classId === "prism_knight") {
    // Apprentice knight brow band + small plume tuft
    b.rect(8, 4 + bob, 7, 1, hexToU32("#5ef2ff"));
    b.pset(10, 2 + bob, hexToU32("#a8fbff"));
    b.pset(9, 2 + bob, hexToU32("#30a6e8"));
  } else if (classId === "chroma_mage") {
    // Pointed novice wizard cap tip + long locks
    b.rect(7, 5 + bob, 2, 4, hair[1]);
    b.rect(7, 3 + bob, 9, 1, hexToU32("#8e248a"));
    b.rect(9, 1 + bob, 4, 2, hexToU32("#ab66cf"));
    b.pset(10, 0 + bob, hexToU32("#ffe066"));
  } else if (classId === "bit_rogue") {
    // Swept spiky bangs + lower crimson face mask
    b.pset(14, 4 + bob, hair[3]);
    b.pset(15, 5 + bob, hair[2]);
    b.rect(9, 8 + bob, 6, 2, hexToU32("#e62458"));
  } else if (classId === "pixel_tinker") {
    // Forehead glowing brass tinker goggles
    b.rect(8, 4 + bob, 7, 2, hexToU32("#b47824"));
    b.pset(10, 4 + bob, hexToU32("#ffe066"));
    b.pset(13, 4 + bob, hexToU32("#ffe066"));
  } else if (classId === "chroma_ranger") {
    // Emerald ranger circlet + sweeping wind feather!
    b.rect(8, 4 + bob, 7, 1, hexToU32("#1d9462"));
    b.line(8, 4 + bob, 4, 2 + bob + wave, hexToU32("#6effa8"));
    b.pset(4, 2 + bob + wave, hexToU32("#ffe066"));
  }
  b.pset(10, 7 + bob, eyeCol);
  b.pset(13, 7 + bob, eyeCol);

  drawFloatingChipMote(b, loadout.chipTier, frame, bob);
}

// =========================================================================
// 1. PRISM KNIGHT
// =========================================================================

function drawKnightWeaponAndShield(
  b: PixelBuf,
  loadout: HeroVisualLoadout,
  bob: number,
  swordLift: number,
  skin: Uint32Array,
  stride: number
) {
  if (loadout.weaponTier === "none") {
    drawBareFists(b, skin, bob, stride, loadout.ringTier);
    return;
  }

  const blade = tierMetalRamp(loadout.weaponTier, 214, 0.34);
  const wGlow = tierAccentRamp(loadout.weaponTier, 190);
  const gold = hueRamp(4, { hue: 44, sat: 0.9, lightMin: 0.3, lightMax: 0.88, shift: 22 });
  const white = hexToU32("#ffffff");
  const sy = 12 + bob + swordLift;

  // Crossguard & pommel
  b.rect(16, sy + 1, 3, 1, gold[2]);
  b.pset(17, sy + 2, gold[1]);
  b.pset(16, sy + 2, gold[3]);
  drawRingGlint(b, loadout.ringTier, 16, sy + 1);

  // Angled Broadsword (extra radiant edge at Rare+ or +5 enhance!)
  const extraGleam = loadout.weaponEnhance >= 5 || loadout.weaponTier === "legendary";
  for (let i = 0; i < 7; i++) {
    const bx = 18 + Math.floor(i * 0.55);
    const by = sy - i;
    b.pset(bx, by, i > 4 || extraGleam ? white : blade[4]);
    b.pset(bx + 1, by, i % 2 === 0 ? wGlow[2] : wGlow[3]);
    if (i < 5) b.pset(bx + 1, by + 1, blade[2]);
  }

  // Prism Heater Shield on front-left arm
  const shY = 11 + bob - Math.floor(swordLift * 0.5);
  b.rect(4, shY, 5, 6, blade[1]);
  b.rect(5, shY + 6, 3, 1, blade[0]);
  b.rect(4, shY, 5, 1, gold[3]);
  b.rect(4, shY, 1, 5, gold[2]);
  b.rect(8, shY + 1, 1, 5, gold[1]);
  b.rect(5, shY + 1, 3, 4, wGlow[1]);
  b.rect(5, shY + 1, 2, 2, wGlow[3]);
  b.pset(6, shY + 2, white);
}

function buildPrismKnightFrame(frame: number, loadout: HeroVisualLoadout): CompiledSprite {
  const b = new PixelBuf(24, 24);
  const skin = hueRamp(4, { hue: 24, sat: 0.56, lightMin: 0.42, lightMax: 0.86, shift: 16 });
  const bob = frame === 1 || frame === 3 ? -1 : 0;
  const stride = frame === 1 ? 1 : frame === 3 ? -1 : 0;
  const swordLift = frame === 1 ? -1 : frame === 3 ? 1 : 0;

  if (loadout.armorTier === "none") {
    drawUnarmoredNovice(b, "prism_knight", frame, loadout);
    drawKnightWeaponAndShield(b, loadout, bob, swordLift, skin, stride);
    return finalizeCharacter(b, "#394d78", "#111629", "#eef8ff");
  }

  const steel = tierMetalRamp(loadout.armorTier, 214, 0.34);
  const cape =
    loadout.armorTier === "legendary"
      ? hueRamp(4, { hue: 344, sat: 0.86, lightMin: 0.24, lightMax: 0.72, shift: 22 })
      : hueRamp(4, { hue: 226, sat: 0.72, satDrop: 0.16, lightMin: 0.18, lightMax: 0.62, shift: 24 });
  const gold = hueRamp(4, { hue: 44, sat: 0.88, satDrop: 0.14, lightMin: 0.28, lightMax: 0.84, shift: 24 });
  const cyan = tierAccentRamp(loadout.armorTier, 190);
  const white = hexToU32("#ffffff");
  const visorDark = hexToU32("#0f1b33");
  const capeWave = frame === 1 ? -1 : frame === 3 ? 1 : 0;

  // Flowing royal cape behind knight (visible from Uncommon+)
  if (loadout.armorTier !== "common") {
    for (let row = 0; row < 9; row++) {
      const cy = 10 + bob + row;
      const flutter = Math.round(Math.sin(row * 0.45 + frame * 1.57) * 0.8) + (row > 5 ? capeWave : 0);
      const x0 = Math.max(2, 6 - Math.floor(row * 0.28) + flutter);
      const w = 4 + Math.floor(row * 0.22);
      for (let dx = 0; dx < w; dx++) {
        b.pset(x0 + dx, cy, dx === 0 ? cape[2] : dx === w - 1 ? cape[0] : cape[1]);
      }
    }
    b.rect(5 + capeWave, 18 + bob, 4, 1, gold[2]);
  }

  // Armored Greaves & Boots
  const leftLegX = 8 - stride;
  const rightLegX = 12 + stride;
  b.rect(leftLegX, 17 + bob, 3, 4 - (stride < 0 ? 1 : 0), steel[0]);
  b.rect(leftLegX, 17 + bob, 1, 3, steel[2]);
  b.rect(leftLegX - 1, 20 + (stride < 0 ? -1 : 0), 4, 2, steel[0]);
  b.rect(leftLegX, 20 + (stride < 0 ? -1 : 0), 2, 1, steel[2]);
  b.rect(rightLegX, 17 + bob, 3, 4 - (stride > 0 ? 1 : 0), steel[1]);
  b.rect(rightLegX, 17 + bob, 2, 2, steel[3]);
  b.rect(rightLegX, 20 + (stride > 0 ? -1 : 0), 4, 2, steel[1]);
  b.rect(rightLegX + 1, 20 + (stride > 0 ? -1 : 0), 2, 1, steel[3]);

  // Armored Cuirass & Tabard
  b.rect(8, 10 + bob, 7, 7, steel[1]);
  b.rect(8, 10 + bob, 4, 5, steel[3]);
  b.rect(9, 11 + bob, 2, 2, steel[4]);
  b.rect(10, 12 + bob, 3, 5, cape[2]);
  b.rect(11, 12 + bob, 1, 4, cape[3]);
  b.rect(8, 15 + bob, 7, 1, gold[2]);
  b.pset(11, 15 + bob, cyan[3]);

  // Shoulder Pauldrons
  b.litEllipse(7.5, 11.5 + bob, 2.6, 2.2, steel);
  b.pset(6, 12 + bob, gold[2]);
  b.litEllipse(15.5, 11.5 + bob, 2.5, 2.1, steel);
  b.pset(16, 12 + bob, gold[2]);

  // Helmet Plume (grows grander at Rare+)
  const plumePts =
    loadout.armorTier === "common"
      ? [[10, 2 + bob], [9, 3 + bob]]
      : [
          [9, 2 + bob], [8, 2 + bob], [7, 3 + bob], [6, 4 + bob],
          [5 + capeWave, 5 + bob], [5 + capeWave, 6 + bob],
        ];
  for (let i = 0; i < plumePts.length; i++) {
    const [px, py] = plumePts[i];
    b.pset(px, py, i < 2 ? cyan[3] : i < 4 ? cyan[2] : cape[3]);
    b.pset(px, py + 1, i < 3 ? cyan[1] : cape[2]);
  }

  // Crested Greathelm
  b.litEllipse(11.5, 6.8 + bob, 4.2, 3.8, steel);
  b.rect(11, 3 + bob, 2, 3, gold[2]);
  b.pset(11, 3 + bob, gold[3]);
  b.rect(9, 6 + bob, 6, 2, visorDark);
  b.rect(10, 6 + bob, 5, 1, cyan[2]);
  b.pset(11, 6 + bob, white);
  b.pset(14, 6 + bob, cyan[3]);
  b.rect(9, 8 + bob, 5, 2, steel[2]);
  b.rect(9, 8 + bob, 2, 1, steel[4]);

  drawFloatingChipMote(b, loadout.chipTier, frame, bob);
  drawKnightWeaponAndShield(b, loadout, bob, swordLift, skin, stride);

  return finalizeCharacter(b, "#394d78", "#111629", "#eef8ff");
}

// =========================================================================
// 2. CHROMA MAGE
// =========================================================================

function drawMageStaff(
  b: PixelBuf,
  loadout: HeroVisualLoadout,
  bob: number,
  orbBob: number,
  skin: Uint32Array,
  stride: number
) {
  if (loadout.weaponTier === "none") {
    drawBareFists(b, skin, bob, stride, loadout.ringTier);
    return;
  }
  const wood = hueRamp(4, { hue: 28, sat: 0.52, lightMin: 0.2, lightMax: 0.56, shift: 18 });
  const gold = hueRamp(4, { hue: 45, sat: 0.9, lightMin: 0.32, lightMax: 0.86, shift: 22 });
  const orb = tierAccentRamp(loadout.weaponTier, 192);
  const white = hexToU32("#ffffff");

  const sx = 18;
  for (let y = 8 + bob; y <= 21; y++) {
    b.pset(sx, y, y % 3 === 0 ? wood[3] : wood[2]);
    b.pset(sx + 1, y, wood[0]);
  }
  drawRingGlint(b, loadout.ringTier, 17, 13 + bob);

  // Golden staff cradle + levitating crystal orb
  b.pset(sx - 1, 7 + bob, gold[2]);
  b.pset(sx, 8 + bob, gold[3]);
  b.pset(sx + 1, 8 + bob, gold[1]);
  b.pset(sx + 2, 7 + bob, gold[2]);
  const oy = 4 + bob + orbBob;
  b.litEllipse(sx + 0.5, oy + 0.5, 2.3, 2.3, orb);
  b.pset(sx, oy, white);
  if (loadout.weaponEnhance >= 5 || loadout.weaponTier === "legendary") {
    b.pset(sx + 1, oy - 1, white);
  }
}

function buildChromaMageFrame(frame: number, loadout: HeroVisualLoadout): CompiledSprite {
  const b = new PixelBuf(24, 24);
  const skin = hueRamp(4, { hue: 24, sat: 0.58, lightMin: 0.42, lightMax: 0.86, shift: 18 });
  const bob = frame === 1 || frame === 3 ? -1 : 0;
  const stride = frame === 1 ? 1 : frame === 3 ? -1 : 0;
  const tipSway = frame === 1 ? -1 : frame === 3 ? 1 : 0;
  const orbBob = frame === 1 ? -1 : frame === 3 ? 1 : 0;

  if (loadout.armorTier === "none") {
    drawUnarmoredNovice(b, "chroma_mage", frame, loadout);
    drawMageStaff(b, loadout, bob, orbBob, skin, stride);
    return finalizeCharacter(b, "#5c348f", "#140a24", "#ffe8ff");
  }

  const robeHue =
    loadout.armorTier === "uncommon"
      ? 156
      : loadout.armorTier === "rare"
        ? 222
        : loadout.armorTier === "legendary"
          ? 290
          : 268;
  const robe = hueRamp(5, { hue: robeHue, sat: 0.68, satDrop: 0.16, lightMin: 0.16, lightMax: 0.78, shift: 30 });
  const trim = tierAccentRamp(loadout.armorTier, 325);
  const gold = hueRamp(4, { hue: 45, sat: 0.9, satDrop: 0.12, lightMin: 0.32, lightMax: 0.86, shift: 22 });
  const orb = tierAccentRamp(loadout.armorTier, 190);
  const white = hexToU32("#ffffff");

  // Boots peeking under robe
  b.rect(8 - stride, 20, 3, 2, robe[0]);
  b.rect(12 + stride, 20, 3, 2, robe[1]);
  b.pset(12 + stride, 20, gold[2]);

  // Pleated Arcane Robe
  for (let row = 0; row < 10; row++) {
    const ry = 11 + bob + row;
    const half = 3.2 + row * 0.24;
    const sway = row > 5 ? stride * 0.5 : 0;
    const x0 = Math.round(10.5 - half + sway);
    const x1 = Math.round(11.5 + half + sway);
    for (let x = x0; x <= x1; x++) {
      const u = (x - x0) / Math.max(1, x1 - x0);
      const fold = Math.sin(u * Math.PI * 3) * 0.14;
      const shade = 0.72 - u * 0.55 - row * 0.03 + fold;
      const idx = shade > 0.62 ? 3 : shade > 0.4 ? 2 : shade > 0.22 ? 1 : 0;
      b.pset(x, ry, robe[idx]);
    }
  }
  b.rect(9, 11 + bob, 4, 9, trim[1]);
  b.rect(9, 11 + bob, 2, 8, trim[2]);
  b.rect(10, 12 + bob, 1, 6, trim[3]);
  b.rect(7, 19 + bob, 8, 1, gold[2]);
  b.rect(8, 15 + bob, 6, 1, gold[2]);
  b.pset(10, 15 + bob, orb[3]);

  // Layered Shoulder Mantle
  b.litEllipse(10.5, 11.8 + bob, 5.2, 2.2, trim);
  b.rect(7, 13 + bob, 7, 1, gold[2]);

  // Face under hat brim with bright glowing arcane eyes
  b.rect(8, 8 + bob, 6, 3, skin[2]);
  b.rect(8, 8 + bob, 3, 2, skin[3]);
  b.rect(8, 8 + bob, 6, 1, robe[0]);
  b.rect(10, 9 + bob, 2, 1, orb[3]);
  b.pset(10, 9 + bob, white);
  b.pset(13, 9 + bob, white);
  b.pset(12, 9 + bob, orb[2]);

  // Wide-Brimmed Wizard Hat
  b.litEllipse(10.5, 7.6 + bob, 6.8, 1.8, robe);
  b.rect(6, 7 + bob, 9, 1, robe[3]);
  b.rect(7, 6 + bob, 7, 1, gold[2]);
  b.rect(11, 6 + bob, 2, 1, gold[3]);
  b.pset(11, 6 + bob, trim[3]);
  for (let row = 0; row < 5; row++) {
    const cy = 5 + bob - row;
    const hw = Math.max(1, 3.2 - row * 0.62);
    const cx = 10.5 - row * 0.8 + (row >= 3 ? tipSway * 0.7 : 0);
    for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) {
      b.pset(x, cy, x < cx ? (row > 2 ? robe[4] : robe[3]) : robe[1]);
    }
  }
  b.pset(Math.round(7 + tipSway), 1 + bob, gold[3]);

  drawFloatingChipMote(b, loadout.chipTier, frame, bob);
  drawMageStaff(b, loadout, bob, orbBob, skin, stride);

  return finalizeCharacter(b, "#5c348f", "#140a24", "#ffe8ff");
}

// =========================================================================
// 3. BIT ROGUE
// =========================================================================

function drawRogueDaggers(
  b: PixelBuf,
  loadout: HeroVisualLoadout,
  bob: number,
  wave: number,
  skin: Uint32Array,
  stride: number
) {
  if (loadout.weaponTier === "none") {
    drawBareFists(b, skin, bob, stride, loadout.ringTier);
    return;
  }

  const cloth = hueRamp(4, { hue: 245, sat: 0.38, lightMin: 0.16, lightMax: 0.66 });
  const mainBlade = tierAccentRamp(loadout.weaponTier, 186);
  const offBlade =
    loadout.weaponTier === "legendary"
      ? hueRamp(4, { hue: 42, sat: 0.96, lightMin: 0.36, lightMax: 0.94 })
      : hueRamp(4, { hue: 328, sat: 0.92, lightMin: 0.3, lightMax: 0.88 });
  const white = hexToU32("#ffffff");

  // Off-hand dagger
  const offY = 14 + bob - wave;
  b.pset(6, offY, cloth[3]);
  b.line(5, offY + 1, 2, offY + 4, offBlade[2]);
  b.line(5, offY, 2, offY + 3, offBlade[3]);
  b.pset(2, offY + 3, white);

  // Main-hand dagger
  const mainY = 13 + bob + wave;
  b.rect(15, mainY, 2, 2, cloth[2]);
  drawRingGlint(b, loadout.ringTier, 15, mainY);
  b.line(17, mainY, 21, mainY - 3, mainBlade[2]);
  b.line(17, mainY - 1, 21, mainY - 4, mainBlade[3]);
  b.pset(21, mainY - 4, white);
  if (loadout.weaponEnhance >= 5 || loadout.weaponTier === "legendary") {
    b.pset(20, mainY - 3, white);
  }
}

function buildBitRogueFrame(frame: number, loadout: HeroVisualLoadout): CompiledSprite {
  const b = new PixelBuf(24, 24);
  const skin = hueRamp(4, { hue: 24, sat: 0.56, lightMin: 0.42, lightMax: 0.86, shift: 16 });
  const bob = frame === 1 || frame === 3 ? -1 : 0;
  const stride = frame === 1 ? 2 : frame === 3 ? -2 : 0;
  const wave = frame === 1 ? -1 : frame === 3 ? 1 : 0;

  if (loadout.armorTier === "none") {
    drawUnarmoredNovice(b, "bit_rogue", frame, loadout);
    drawRogueDaggers(b, loadout, bob, wave, skin, stride);
    return finalizeCharacter(b, "#4a3869", "#0f0b1c", "#d8f8ff");
  }

  const cloth = tierMetalRamp(loadout.armorTier, 245, 0.42);
  const scarf =
    loadout.armorTier === "uncommon"
      ? hueRamp(4, { hue: 146, sat: 0.88, lightMin: 0.24, lightMax: 0.78 })
      : loadout.armorTier === "rare"
        ? hueRamp(4, { hue: 192, sat: 0.92, lightMin: 0.26, lightMax: 0.84 })
        : loadout.armorTier === "legendary"
          ? hueRamp(4, { hue: 42, sat: 0.96, lightMin: 0.34, lightMax: 0.92 })
          : hueRamp(4, { hue: 344, sat: 0.9, satDrop: 0.12, lightMin: 0.24, lightMax: 0.78, shift: 20 });
  const cyan = tierAccentRamp(loadout.armorTier, 186);
  const white = hexToU32("#ffffff");
  const darkMask = hexToU32("#0f0d1c");

  // Streaming Glitch Scarf behind Rogue
  for (let i = 0; i < 7; i++) {
    const sx = 8 - i;
    const sy1 = 10 + bob + Math.round(Math.sin(i * 0.75 + frame * 1.6) * 1.3);
    const sy2 = 12 + bob + Math.round(Math.cos(i * 0.7 + frame * 1.6) * 1.1);
    b.pset(sx, sy1, i < 3 ? scarf[3] : scarf[2]);
    b.pset(sx, sy1 + 1, scarf[1]);
    if (i < 5) {
      b.pset(sx + 1, sy2, scarf[1]);
      if (i % 2 === 0) b.pset(sx, sy2 + 1, scarf[0]);
    }
  }

  // Agile Ninja Legs
  const backX = 9 - stride;
  const frontX = 13 + stride;
  b.litCapsule(10, 16 + bob, backX, 20, 1.5, 1.2, cloth);
  b.rect(backX - 1, 20, 3, 2, cloth[0]);
  b.litCapsule(12, 16 + bob, frontX, 20, 1.6, 1.3, cloth);
  b.rect(frontX - 1, 20, 4, 2, cloth[1]);
  b.pset(frontX, 20, scarf[2]);

  // Stealth Tunic & Harness
  b.litEllipse(11.5, 13.5 + bob, 3.6, 3.6, cloth);
  b.line(9, 11 + bob, 14, 15 + bob, cloth[4]);
  b.pset(12, 13 + bob, cyan[2]);
  b.rect(9, 15 + bob, 6, 1, scarf[1]);

  // High Scarf Collar
  b.rect(8, 9 + bob, 7, 2, scarf[2]);
  b.rect(8, 9 + bob, 4, 1, scarf[3]);
  b.rect(12, 10 + bob, 3, 1, scarf[1]);

  // Assassin Hood & Piercing Eyes
  b.litEllipse(11.5, 6.5 + bob, 3.8, 3.4, cloth);
  b.pset(7, 5 + bob, cloth[2]);
  b.pset(6, 6 + bob, cloth[1]);
  b.rect(10, 6 + bob, 5, 3, darkMask);
  b.rect(11, 7 + bob, 2, 1, white);
  b.pset(11, 6 + bob, cyan[2]);
  b.pset(14, 7 + bob, white);
  b.pset(14, 6 + bob, cyan[3]);

  drawFloatingChipMote(b, loadout.chipTier, frame, bob);
  drawRogueDaggers(b, loadout, bob, wave, skin, stride);

  return finalizeCharacter(b, "#4a3869", "#0f0b1c", "#d8f8ff");
}

// =========================================================================
// 4. PIXEL TINKER
// =========================================================================

function drawTinkerCarbine(
  b: PixelBuf,
  loadout: HeroVisualLoadout,
  bob: number,
  skin: Uint32Array,
  stride: number
) {
  if (loadout.weaponTier === "none") {
    drawBareFists(b, skin, bob, stride, loadout.ringTier);
    return;
  }

  const steel = tierMetalRamp(loadout.weaponTier, 208, 0.28);
  const em = tierAccentRamp(loadout.weaponTier, 146);
  const brass = hueRamp(4, { hue: 36, sat: 0.74, lightMin: 0.24, lightMax: 0.84 });
  const white = hexToU32("#ffffff");

  const gy = 13 + bob;
  b.rect(12, gy, 9, 3, steel[1]);
  b.rect(12, gy, 8, 1, steel[3]);
  b.rect(11, gy + 1, 2, 2, brass[2]);
  drawRingGlint(b, loadout.ringTier, 11, gy + 1);
  b.rect(15, gy + 1, 4, 1, em[2]);
  b.pset(16, gy + 1, em[3]);
  b.pset(18, gy + 1, white);
  b.rect(20, gy - 1, 2, 5, brass[2]);
  b.rect(20, gy - 1, 1, 3, brass[3]);
  b.pset(21, gy + 1, em[3]);
  b.pset(22, gy + 1, white);
}

function buildPixelTinkerFrame(frame: number, loadout: HeroVisualLoadout): CompiledSprite {
  const b = new PixelBuf(24, 24);
  const skin = hueRamp(4, { hue: 24, sat: 0.54, satDrop: 0.12, lightMin: 0.42, lightMax: 0.84, shift: 16 });
  const bob = frame === 1 || frame === 3 ? -1 : 0;
  const stride = frame === 1 ? 1 : frame === 3 ? -1 : 0;
  const antSway = frame === 1 ? -1 : frame === 3 ? 1 : 0;

  if (loadout.armorTier === "none") {
    drawUnarmoredNovice(b, "pixel_tinker", frame, loadout);
    drawTinkerCarbine(b, loadout, bob, skin, stride);
    return finalizeCharacter(b, "#2e544c", "#0c1718", "#e8fff5");
  }

  const brass = tierMetalRamp(loadout.armorTier, 36, 0.72);
  const coat =
    loadout.armorTier === "rare"
      ? hueRamp(5, { hue: 196, sat: 0.62, lightMin: 0.18, lightMax: 0.72, shift: 22 })
      : loadout.armorTier === "epic"
        ? hueRamp(5, { hue: 274, sat: 0.6, lightMin: 0.16, lightMax: 0.7, shift: 24 })
        : loadout.armorTier === "legendary"
          ? hueRamp(5, { hue: 40, sat: 0.75, lightMin: 0.22, lightMax: 0.82, shift: 20 })
          : hueRamp(5, { hue: 168, sat: 0.56, satDrop: 0.14, lightMin: 0.16, lightMax: 0.68, shift: 24 });
  const em = tierAccentRamp(loadout.armorTier, 146);
  const steel = hueRamp(4, { hue: 208, sat: 0.26, satDrop: 0.1, lightMin: 0.24, lightMax: 0.86, shift: 20 });
  const white = hexToU32("#ffffff");

  // Power-Cell Backpack
  b.rect(4, 10 + bob, 4, 7, brass[1]);
  b.rect(4, 10 + bob, 2, 5, brass[3]);
  b.rect(5, 11 + bob, 2, 4, em[2]);
  b.pset(5, 11 + bob + (frame & 1), em[3]);
  b.pset(5, 12 + bob, white);

  // Work Boots & Legs
  const leftX = 8 - stride;
  const rightX = 12 + stride;
  b.rect(leftX, 17 + bob, 3, 3, brass[0]);
  b.rect(leftX - 1, 20, 4, 2, brass[1]);
  b.rect(rightX, 17 + bob, 3, 3, brass[1]);
  b.rect(rightX, 20, 4, 2, brass[2]);
  b.pset(rightX + 1, 20, brass[3]);

  // Tech Coat & Belt
  b.rect(7, 10 + bob, 8, 7, coat[1]);
  b.rect(7, 10 + bob, 4, 6, coat[3]);
  b.rect(8, 11 + bob, 2, 2, coat[4]);
  b.rect(10, 11 + bob, 3, 2, em[2]);
  b.pset(11, 11 + bob, white);
  b.rect(7, 15 + bob, 8, 2, brass[1]);
  b.rect(10, 15 + bob, 3, 2, brass[3]);

  // Bobbing Radio Antenna
  const ax = 8 + antSway;
  b.line(9, 4 + bob, ax, 1 + bob, steel[2]);
  b.pset(ax, 1 + bob, frame % 2 === 0 ? em[3] : white);

  // Aviator Helmet & Glowing Goggles
  b.rect(8, 8 + bob, 6, 2, skin[2]);
  b.rect(8, 8 + bob, 2, 2, skin[3]);
  b.litEllipse(11, 6 + bob, 4.2, 3.2, brass);
  b.rect(7, 6 + bob, 8, 2, steel[0]);
  b.rect(9, 5 + bob, 3, 3, steel[2]);
  b.rect(13, 5 + bob, 3, 3, steel[2]);
  b.rect(10, 6 + bob, 2, 2, em[2]);
  b.pset(10, 6 + bob, white);
  b.rect(13, 6 + bob, 2, 2, em[3]);
  b.pset(13, 6 + bob, white);

  drawFloatingChipMote(b, loadout.chipTier, frame, bob);
  drawTinkerCarbine(b, loadout, bob, skin, stride);

  return finalizeCharacter(b, "#2e544c", "#0c1718", "#e8fff5");
}

// =========================================================================
// 5. CHROMA RANGER (Dedicated 24x24 Wind-Circlet + Quiver Cloak + Recurve Bow)
// =========================================================================

function drawRangerBow(
  b: PixelBuf,
  loadout: HeroVisualLoadout,
  bob: number,
  skin: Uint32Array,
  stride: number
) {
  if (loadout.weaponTier === "none") {
    drawBareFists(b, skin, bob, stride, loadout.ringTier);
    return;
  }

  const limb = tierMetalRamp(loadout.weaponTier, 148, 0.62);
  const wind = tierAccentRamp(loadout.weaponTier, 152);
  const gold = hueRamp(4, { hue: 44, sat: 0.9, lightMin: 0.34, lightMax: 0.9, shift: 18 });
  const white = hexToU32("#ffffff");
  const extraGleam = loadout.weaponEnhance >= 5 || loadout.weaponTier === "legendary";

  const cy = 12 + bob;
  // Curved Recurve Bow limbs held forward on right side
  b.pset(17, cy - 5, extraGleam ? white : wind[3]);
  b.pset(18, cy - 4, limb[3]);
  b.pset(19, cy - 3, limb[3]);
  b.rect(19, cy - 2, 2, 5, limb[2]);
  b.pset(20, cy, gold[3]);
  b.pset(19, cy + 3, limb[2]);
  b.pset(18, cy + 4, limb[1]);
  b.pset(17, cy + 5, extraGleam ? white : wind[3]);
  // Taut bowstring + nocked glowing arrow
  b.line(17, cy - 4, 15, cy, hexToU32("#e6fff5"));
  b.line(15, cy, 17, cy + 4, hexToU32("#e6fff5"));
  b.line(15, cy, 22, cy, extraGleam ? white : wind[3]);
  b.pset(22, cy, white);
  b.pset(21, cy - 1, wind[2]);
  b.pset(21, cy + 1, wind[2]);
  // Bow grip hand & ring glint
  b.rect(15, cy - 1, 2, 2, skin[2]);
  drawRingGlint(b, loadout.ringTier, 15, cy - 1);
}

function buildChromaRangerFrame(frame: number, loadout: HeroVisualLoadout): CompiledSprite {
  const b = new PixelBuf(24, 24);
  const skin = hueRamp(4, { hue: 24, sat: 0.56, satDrop: 0.12, lightMin: 0.42, lightMax: 0.86, shift: 16 });
  const bob = frame === 1 || frame === 3 ? -1 : 0;
  const stride = frame === 1 ? 2 : frame === 3 ? -1 : 0;
  const wave = frame === 1 ? -1 : frame === 3 ? 1 : 0;

  if (loadout.armorTier === "none") {
    drawUnarmoredNovice(b, "chroma_ranger", frame, loadout);
    drawRangerBow(b, loadout, bob, skin, stride);
    return finalizeCharacter(b, "#1f6b4b", "#091b13", "#d8fff0");
  }

  const tunic = tierMetalRamp(loadout.armorTier, 150, 0.62);
  const leather = hueRamp(4, { hue: 28, sat: 0.58, satDrop: 0.1, lightMin: 0.2, lightMax: 0.6, shift: 16 });
  const wind = tierAccentRamp(loadout.armorTier, 154);
  const gold = hueRamp(4, { hue: 44, sat: 0.92, lightMin: 0.34, lightMax: 0.9, shift: 18 });
  const hair = hueRamp(4, { hue: 142, sat: 0.54, lightMin: 0.24, lightMax: 0.78, shift: 20 });
  const white = hexToU32("#ffffff");

  // 1) Quiver Cloak: Diagonal leather quiver with 3 protruding fletched arrows + half-shoulder emerald mantle
  b.line(6, 8 + bob, 9, 15 + bob, leather[2]);
  b.line(7, 8 + bob, 10, 15 + bob, leather[1]);
  b.pset(5, 7 + bob, wind[3]);
  b.pset(6, 6 + bob, white);
  b.pset(7, 7 + bob, gold[3]);
  // Lightweight asymmetric half-shoulder hunter cloak
  b.rect(5, 10 + bob, 4, 5, tunic[1]);
  b.rect(4, 13 + bob + Math.max(0, wave), 3, 4, tunic[2]);
  b.pset(4, 16 + bob + Math.max(0, wave), wind[2]);

  // 2) Nimble Spring-Step Boots & Hunter Legs
  const leftX = 9 - stride;
  const rightX = 13 + stride;
  b.litCapsule(10, 16 + bob, leftX, 20, 1.5, 1.2, leather);
  b.rect(leftX - 1, 20, 3, 2, leather[1]);
  b.litCapsule(12, 16 + bob, rightX, 20, 1.6, 1.3, leather);
  b.rect(rightX - 1, 20, 4, 2, leather[2]);
  b.pset(rightX, 20, wind[3]);

  // 3) Fitted Ranger Jerkin & Cross-Chest Quiver Strap
  b.rect(8, 10 + bob, 7, 7, tunic[1]);
  b.rect(8, 10 + bob, 4, 6, tunic[3]);
  b.line(9, 10 + bob, 14, 15 + bob, leather[2]);
  b.rect(8, 15 + bob, 7, 1, gold[2]);
  b.pset(11, 15 + bob, wind[3]);

  // 4) Head + Ranger Circlet Beret + Sweeping [Wind] Feather
  b.litEllipse(11.5, 6.8 + bob, 3.5, 3.2, skin);
  b.rect(8, 4 + bob, 6, 2, hair[2]);
  b.pset(10, 7 + bob, gold[3]);
  b.pset(13, 7 + bob, gold[3]);
  // Asymmetric tilted ranger beret + gold circlet band
  b.rect(7, 3 + bob, 8, 2, tunic[2]);
  b.rect(8, 2 + bob, 6, 1, tunic[4]);
  b.rect(8, 4 + bob, 7, 1, gold[2]);
  // Sweeping luminous Wind Feather arching back opposite run direction
  b.line(7, 3 + bob, 3, 1 + bob + wave, wind[3]);
  b.line(7, 4 + bob, 4, 2 + bob + wave, wind[2]);
  b.pset(3, 1 + bob + wave, white);

  drawFloatingChipMote(b, loadout.chipTier, frame, bob);
  drawRangerBow(b, loadout, bob, skin, stride);

  return finalizeCharacter(b, "#1f6b4b", "#091b13", "#d8fff0");
}

// =========================================================================
// 6. REGIONAL & SANCTUM SPECIALIST NPCs (24x24 High-Craft)
// =========================================================================

function buildGatekeeperNpc(): CompiledSprite {
  const b = new PixelBuf(24, 24);
  const plate = hueRamp(5, { hue: 212, sat: 0.28, satDrop: 0.08, lightMin: 0.24, lightMax: 0.88, shift: 18 });
  const cyan = hueRamp(4, { hue: 188, sat: 0.92, satDrop: 0.1, lightMin: 0.38, lightMax: 0.92, shift: 18 });
  const cape = hueRamp(4, { hue: 224, sat: 0.68, satDrop: 0.14, lightMin: 0.2, lightMax: 0.62, shift: 22 });
  const skin = hueRamp(4, { hue: 24, sat: 0.48, satDrop: 0.12, lightMin: 0.44, lightMax: 0.84, shift: 16 });

  // Flowing astral cape + boots
  b.rect(5, 11, 3, 9, cape[1]);
  b.rect(8, 19, 3, 3, plate[0]);
  b.rect(12, 19, 3, 3, plate[1]);
  // Armored torso + cyan sanctum crest
  b.rect(7, 11, 9, 8, plate[1]);
  b.rect(7, 11, 4, 7, plate[3]);
  b.rect(10, 12, 3, 4, cyan[2]);
  b.pset(11, 13, hexToU32("#ffffff"));
  b.rect(7, 16, 9, 1, cyan[1]);
  // Left shield rim
  b.rect(4, 12, 3, 6, plate[2]);
  b.pset(5, 14, cyan[3]);
  // Crested sentinel helmet
  b.litEllipse(11, 7, 3.6, 3.2, plate);
  b.rect(9, 7, 5, 2, skin[2]);
  b.pset(10, 8, cyan[3]);
  b.pset(13, 8, cyan[3]);
  b.rect(8, 4, 7, 2, plate[3]);
  b.rect(10, 2, 3, 2, cyan[2]);
  b.pset(11, 2, hexToU32("#ffffff"));
  // Sanctum halberd on right
  b.rect(18, 6, 2, 15, plate[2]);
  b.rect(17, 2, 4, 4, cyan[2]);
  b.rect(18, 2, 2, 2, hexToU32("#ffffff"));

  return finalizeCharacter(b, "#397299", "#0f1526", "#dcfbff");
}

function buildScoutMeadowNpc(): CompiledSprite {
  const b = new PixelBuf(24, 24);
  const cloak = hueRamp(5, { hue: 138, sat: 0.66, satDrop: 0.14, lightMin: 0.18, lightMax: 0.72, shift: 24 });
  const leather = hueRamp(4, { hue: 26, sat: 0.56, satDrop: 0.12, lightMin: 0.22, lightMax: 0.58, shift: 16 });
  const feather = hueRamp(4, { hue: 40, sat: 0.9, satDrop: 0.1, lightMin: 0.42, lightMax: 0.88, shift: 18 });
  const skin = hueRamp(4, { hue: 24, sat: 0.52, satDrop: 0.12, lightMin: 0.44, lightMax: 0.84, shift: 16 });

  // Quiver on back
  b.rect(5, 9, 3, 7, leather[1]);
  b.pset(5, 8, feather[3]);
  b.pset(7, 8, feather[2]);
  // Boots + ranger tunic
  b.rect(8, 19, 3, 3, leather[0]);
  b.rect(12, 19, 3, 3, leather[1]);
  b.rect(7, 11, 8, 8, cloak[1]);
  b.rect(7, 11, 4, 7, cloak[3]);
  b.rect(7, 15, 8, 1, leather[2]);
  b.pset(11, 15, feather[3]);
  // Hooded head + feather
  b.litEllipse(11, 7.2, 3.4, 3, skin);
  b.pset(10, 8, hexToU32("#122416"));
  b.pset(13, 8, hexToU32("#122416"));
  b.litEllipse(10.8, 5, 4.2, 2.2, cloak);
  b.line(13, 4, 16, 2, feather[3]);
  // Recurve bow on right
  b.line(17, 7, 19, 10, leather[3]);
  b.rect(19, 10, 1, 5, leather[2]);
  b.line(19, 15, 17, 18, leather[3]);
  b.line(17, 8, 17, 17, hexToU32("#dce8d6"));

  return finalizeCharacter(b, "#2b6e44", "#0c1c12", "#e4ffe8");
}

function buildAnglerBeachNpc(): CompiledSprite {
  const b = new PixelBuf(24, 24);
  const straw = hueRamp(4, { hue: 44, sat: 0.78, satDrop: 0.12, lightMin: 0.34, lightMax: 0.86, shift: 18 });
  const sea = hueRamp(5, { hue: 196, sat: 0.72, satDrop: 0.12, lightMin: 0.22, lightMax: 0.78, shift: 20 });
  const coral = hueRamp(4, { hue: 342, sat: 0.85, satDrop: 0.1, lightMin: 0.36, lightMax: 0.86, shift: 16 });
  const skin = hueRamp(4, { hue: 22, sat: 0.58, satDrop: 0.12, lightMin: 0.38, lightMax: 0.78, shift: 16 });

  b.rect(8, 19, 3, 3, skin[1]);
  b.rect(12, 19, 3, 3, skin[1]);
  b.rect(7, 16, 8, 3, sea[0]);
  b.rect(7, 11, 8, 5, sea[2]);
  b.rect(7, 11, 4, 5, sea[3]);
  b.rect(6, 11, 2, 2, coral[2]); // Coral shoulder charm
  b.litEllipse(11, 8, 3.2, 2.6, skin);
  b.pset(10, 8, hexToU32("#10222e"));
  b.pset(13, 8, hexToU32("#10222e"));
  // Wide straw sunhat
  b.rect(5, 5, 13, 2, straw[2]);
  b.rect(6, 5, 6, 1, straw[3]);
  b.litEllipse(11, 4, 3.6, 1.6, straw);
  b.rect(8, 5, 6, 1, coral[2]);
  // Fishing rod & pearl bobber
  b.line(16, 14, 21, 3, straw[1]);
  b.line(21, 4, 21, 12, hexToU32("#d8f6ff"));
  b.litEllipse(21, 13, 1.5, 1.5, coral);
  b.pset(21, 12, hexToU32("#ffffff"));

  return finalizeCharacter(b, "#247699", "#0c1d2b", "#fff7d6");
}

function buildScholarQuartzNpc(): CompiledSprite {
  const b = new PixelBuf(24, 24);
  const coat = hueRamp(5, { hue: 204, sat: 0.66, satDrop: 0.12, lightMin: 0.2, lightMax: 0.78, shift: 20 });
  const quartz = hueRamp(4, { hue: 186, sat: 0.94, satDrop: 0.08, lightMin: 0.42, lightMax: 0.95, shift: 16 });
  const silver = hueRamp(4, { hue: 215, sat: 0.16, satDrop: 0.08, lightMin: 0.52, lightMax: 0.94, shift: 14 });
  const skin = hueRamp(4, { hue: 24, sat: 0.46, satDrop: 0.1, lightMin: 0.48, lightMax: 0.88, shift: 14 });

  b.rect(8, 19, 3, 3, coat[0]);
  b.rect(12, 19, 3, 3, coat[1]);
  for (let row = 0; row < 9; row++) {
    const hw = 3.3 + row * 0.18;
    for (let x = Math.round(11 - hw); x <= Math.round(11 + hw); x++) {
      b.pset(x, 11 + row, x < 11 ? coat[3] : coat[1]);
    }
  }
  b.rect(9, 11, 4, 8, silver[2]);
  b.pset(11, 13, quartz[3]);
  // Hair & glowing quartz monocle
  b.litEllipse(11, 6.8, 3.6, 3.2, silver);
  b.rect(9, 6, 5, 3, skin[2]);
  b.pset(10, 7, hexToU32("#182b44"));
  b.rect(12, 7, 2, 1, quartz[3]);
  b.rect(8, 4, 6, 2, silver[3]);
  // Open crystal tome
  b.rect(16, 11, 5, 5, coat[2]);
  b.rect(17, 12, 3, 3, quartz[3]);
  b.pset(18, 13, hexToU32("#ffffff"));
  b.pset(19, 7, quartz[3]);
  b.pset(19, 8, quartz[2]);

  return finalizeCharacter(b, "#2e7e99", "#0f192b", "#e6fdff");
}

function buildHerbalistMarshNpc(): CompiledSprite {
  const b = new PixelBuf(24, 24);
  const robe = hueRamp(5, { hue: 146, sat: 0.54, satDrop: 0.14, lightMin: 0.16, lightMax: 0.66, shift: 24 });
  const lotus = hueRamp(4, { hue: 300, sat: 0.72, satDrop: 0.12, lightMin: 0.36, lightMax: 0.86, shift: 20 });
  const potion = hueRamp(4, { hue: 118, sat: 0.9, satDrop: 0.1, lightMin: 0.38, lightMax: 0.9, shift: 16 });
  const skin = hueRamp(4, { hue: 26, sat: 0.44, satDrop: 0.1, lightMin: 0.44, lightMax: 0.84, shift: 14 });

  for (let row = 0; row < 10; row++) {
    const hw = 3.5 + row * 0.2;
    for (let x = Math.round(11 - hw); x <= Math.round(11 + hw); x++) {
      b.pset(x, 11 + row, x < 11 ? robe[3] : robe[1]);
    }
  }
  b.rect(9, 12, 4, 2, lotus[2]);
  b.pset(11, 12, hexToU32("#ffe885"));
  // Apothecary hood
  b.litEllipse(11, 6.6, 4, 3.4, lotus);
  b.rect(9, 6, 5, 3, skin[2]);
  b.pset(10, 7, hexToU32("#19291e"));
  b.pset(13, 7, hexToU32("#19291e"));
  b.pset(11, 3, robe[4]);
  // Bubbling herbal flask
  b.rect(17, 11, 2, 2, lotus[2]);
  b.litEllipse(18, 15, 2.2, 2.2, potion);
  b.pset(17, 14, hexToU32("#ffffff"));

  return finalizeCharacter(b, "#396b4d", "#111b15", "#e8ffdc");
}

function buildSmelterAmberNpc(): CompiledSprite {
  const b = new PixelBuf(24, 24);
  const apron = hueRamp(4, { hue: 24, sat: 0.44, satDrop: 0.1, lightMin: 0.18, lightMax: 0.52, shift: 16 });
  const amber = hueRamp(4, { hue: 36, sat: 0.94, satDrop: 0.1, lightMin: 0.38, lightMax: 0.92, shift: 20 });
  const brass = hueRamp(4, { hue: 46, sat: 0.78, satDrop: 0.12, lightMin: 0.3, lightMax: 0.82, shift: 16 });
  const skin = hueRamp(4, { hue: 20, sat: 0.56, satDrop: 0.12, lightMin: 0.38, lightMax: 0.78, shift: 16 });

  b.rect(7, 19, 4, 3, apron[0]);
  b.rect(12, 19, 4, 3, apron[1]);
  b.rect(6, 10, 11, 9, apron[1]);
  b.rect(7, 11, 9, 7, apron[2]);
  b.rect(7, 15, 9, 1, brass[2]);
  b.rect(10, 12, 3, 3, amber[2]);
  b.litEllipse(6, 12.5, 2, 2.6, skin);
  b.litEllipse(16.5, 12.5, 2, 2.6, skin);
  // Head + brass forge goggles
  b.litEllipse(11, 6.8, 3.8, 3.1, skin);
  b.rect(7, 4, 8, 2, brass[2]);
  b.rect(8, 4, 2, 2, amber[3]);
  b.rect(12, 4, 2, 2, amber[3]);
  b.pset(10, 7, hexToU32("#201208"));
  b.pset(13, 7, hexToU32("#201208"));
  b.rect(8, 8, 6, 3, apron[0]);
  // Molten amber crucible hammer
  b.rect(18, 9, 2, 11, apron[2]);
  b.rect(16, 5, 6, 4, amber[2]);
  b.rect(17, 6, 4, 2, amber[3]);
  b.pset(20, 6, hexToU32("#ffffff"));

  return finalizeCharacter(b, "#80491f", "#1d0f0a", "#ffebb8");
}

function buildPyromancerVolcanoNpc(): CompiledSprite {
  const b = new PixelBuf(24, 24);
  const mantle = hueRamp(5, { hue: 10, sat: 0.82, satDrop: 0.14, lightMin: 0.18, lightMax: 0.72, shift: 24 });
  const magma = hueRamp(4, { hue: 30, sat: 0.96, satDrop: 0.08, lightMin: 0.44, lightMax: 0.94, shift: 22 });
  const obsidian = hueRamp(4, { hue: 260, sat: 0.18, satDrop: 0.08, lightMin: 0.14, lightMax: 0.46, shift: 16 });
  const skin = hueRamp(4, { hue: 22, sat: 0.5, satDrop: 0.12, lightMin: 0.42, lightMax: 0.82, shift: 16 });

  for (let row = 0; row < 10; row++) {
    const hw = 3.6 + row * 0.22;
    for (let x = Math.round(11 - hw); x <= Math.round(11 + hw); x++) {
      b.pset(x, 11 + row, x < 11 ? mantle[3] : mantle[1]);
    }
  }
  b.rect(10, 12, 2, 8, magma[2]);
  b.litEllipse(11, 12, 5.2, 2, obsidian);
  b.rect(8, 12, 6, 1, magma[3]);
  // Flame crown head
  b.litEllipse(11, 7, 3.4, 3, skin);
  b.pset(10, 7, magma[3]);
  b.pset(13, 7, magma[3]);
  b.rect(7, 4, 8, 2, obsidian[2]);
  b.pset(8, 2, magma[3]);
  b.pset(11, 1, magma[3]);
  b.pset(14, 2, magma[3]);
  // Blazing volcano staff
  b.rect(18, 8, 2, 13, obsidian[2]);
  b.litEllipse(19, 5.5, 2.3, 2.5, magma);
  b.pset(19, 5, hexToU32("#ffffff"));

  return finalizeCharacter(b, "#962e1e", "#1d090a", "#ffdcb8");
}

function buildCryomancerIceNpc(): CompiledSprite {
  const b = new PixelBuf(24, 24);
  const robe = hueRamp(5, { hue: 198, sat: 0.64, satDrop: 0.14, lightMin: 0.24, lightMax: 0.84, shift: 18 });
  const ice = hueRamp(4, { hue: 188, sat: 0.9, satDrop: 0.08, lightMin: 0.48, lightMax: 0.96, shift: 16 });
  const hair = hueRamp(4, { hue: 205, sat: 0.32, satDrop: 0.08, lightMin: 0.64, lightMax: 0.96, shift: 12 });
  const skin = hueRamp(4, { hue: 215, sat: 0.24, satDrop: 0.08, lightMin: 0.6, lightMax: 0.92, shift: 10 });

  for (let row = 0; row < 10; row++) {
    const hw = 3.4 + row * 0.22;
    for (let x = Math.round(11 - hw); x <= Math.round(11 + hw); x++) {
      b.pset(x, 11 + row, x < 11 ? robe[3] : robe[1]);
    }
  }
  b.rect(10, 12, 2, 8, ice[3]);
  b.litEllipse(11, 12, 5.1, 2, hair);
  // Frost-pale face & crystalline tiara
  b.litEllipse(11, 6.8, 3.5, 3, hair);
  b.rect(9, 6, 5, 3, skin[2]);
  b.pset(10, 7, hexToU32("#184570"));
  b.pset(13, 7, hexToU32("#184570"));
  b.rect(8, 3, 7, 2, ice[2]);
  b.pset(11, 1, hexToU32("#ffffff"));
  b.pset(9, 2, ice[3]);
  b.pset(13, 2, ice[3]);
  // Permafrost scepter
  b.rect(18, 8, 2, 13, robe[2]);
  b.rect(17, 3, 4, 4, ice[2]);
  b.pset(19, 4, hexToU32("#ffffff"));
  b.pset(18, 2, ice[3]);

  return finalizeCharacter(b, "#3982b0", "#101e33", "#e6fbff");
}

function buildChronicleRuinsNpc(): CompiledSprite {
  const b = new PixelBuf(24, 24);
  const armor = hueRamp(5, { hue: 256, sat: 0.34, satDrop: 0.1, lightMin: 0.18, lightMax: 0.74, shift: 22 });
  const cloak = hueRamp(4, { hue: 280, sat: 0.66, satDrop: 0.12, lightMin: 0.2, lightMax: 0.66, shift: 22 });
  const rune = hueRamp(4, { hue: 288, sat: 0.9, satDrop: 0.08, lightMin: 0.44, lightMax: 0.92, shift: 18 });

  b.rect(5, 11, 3, 9, cloak[1]);
  b.rect(8, 19, 3, 3, armor[0]);
  b.rect(12, 19, 3, 3, armor[1]);
  b.rect(7, 11, 9, 8, armor[2]);
  b.rect(7, 11, 4, 7, armor[3]);
  b.rect(10, 12, 3, 4, rune[2]);
  // Plumed ruins knight helm
  b.litEllipse(11, 7, 3.6, 3.2, armor);
  b.rect(9, 7, 5, 1, rune[3]);
  b.rect(8, 3, 6, 2, cloak[2]);
  b.pset(7, 2, rune[3]);
  // Chronicle greatsword
  b.rect(18, 4, 2, 14, armor[4]);
  b.rect(16, 15, 6, 2, rune[2]);
  b.rect(18, 17, 2, 4, cloak[1]);
  b.pset(19, 6, rune[3]);

  return finalizeCharacter(b, "#5c3e8c", "#140d24", "#eedcff");
}

function buildCuratorDungeonNpc(): CompiledSprite {
  const b = new PixelBuf(24, 24);
  const robe = hueRamp(5, { hue: 244, sat: 0.62, satDrop: 0.14, lightMin: 0.18, lightMax: 0.7, shift: 24 });
  const gold = hueRamp(4, { hue: 46, sat: 0.92, satDrop: 0.1, lightMin: 0.36, lightMax: 0.9, shift: 20 });
  const prism = hueRamp(4, { hue: 186, sat: 0.9, satDrop: 0.08, lightMin: 0.44, lightMax: 0.94, shift: 18 });
  const skin = hueRamp(4, { hue: 24, sat: 0.48, satDrop: 0.12, lightMin: 0.44, lightMax: 0.84, shift: 16 });

  for (let row = 0; row < 10; row++) {
    const hw = 3.5 + row * 0.22;
    for (let x = Math.round(11 - hw); x <= Math.round(11 + hw); x++) {
      b.pset(x, 11 + row, x < 11 ? robe[3] : robe[1]);
    }
  }
  b.rect(10, 12, 2, 8, gold[2]);
  b.rect(7, 20, 9, 1, gold[3]);
  b.litEllipse(11, 12, 5.2, 2, gold);
  // Arbiter crown + face
  b.litEllipse(11, 7, 3.4, 3, skin);
  b.pset(10, 7, hexToU32("#191438"));
  b.pset(13, 7, hexToU32("#191438"));
  b.rect(8, 3, 7, 2, gold[2]);
  b.rect(10, 1, 3, 2, gold[3]);
  b.pset(11, 2, prism[3]);
  // Tri-prism sanctum scepter
  b.rect(18, 8, 2, 13, gold[2]);
  b.rect(17, 4, 4, 4, prism[2]);
  b.pset(18, 5, hexToU32("#ffffff"));
  b.pset(19, 3, gold[3]);

  return finalizeCharacter(b, "#5c4d99", "#130f26", "#fff6d8");
}


// =========================================================================
// PUBLIC BUILDER EXPORTS
// =========================================================================

const NPC_ID_TO_SPRITE_KEY: Record<string, string> = {
  npc_elder: "elder",
  elder: "elder",
  npc_blacksmith: "blacksmith",
  blacksmith: "blacksmith",
  npc_merchant: "merchant",
  merchant: "merchant",
  npc_gatekeeper: "gatekeeper",
  gatekeeper: "gatekeeper",
  npc_scout_meadow: "scout_meadow",
  scout_meadow: "scout_meadow",
  scout: "scout_meadow",
  npc_angler_beach: "angler_beach",
  angler_beach: "angler_beach",
  artisan: "angler_beach",
  npc_scholar_quartz: "scholar_quartz",
  scholar_quartz: "scholar_quartz",
  scholar: "scholar_quartz",
  npc_herbalist_marsh: "herbalist_marsh",
  herbalist_marsh: "herbalist_marsh",
  herbalist: "herbalist_marsh",
  npc_smelter_amber: "smelter_amber",
  smelter_amber: "smelter_amber",
  smelter: "smelter_amber",
  npc_pyromancer_volcano: "pyromancer_volcano",
  pyromancer_volcano: "pyromancer_volcano",
  pyromancer: "pyromancer_volcano",
  npc_cryomancer_ice: "cryomancer_ice",
  cryomancer_ice: "cryomancer_ice",
  cryomancer: "cryomancer_ice",
  npc_chronicle_ruins: "chronicle_ruins",
  chronicle_ruins: "chronicle_ruins",
  chronicle: "chronicle_ruins",
  npc_curator_dungeon: "curator_dungeon",
  curator_dungeon: "curator_dungeon",
  curator: "curator_dungeon",
};

/** Resolves any NPC id or kind to its canonical sprite key in `buildAllNpcSprites()`. */
export function getNpcSpriteKey(npcId: string): string {
  return NPC_ID_TO_SPRITE_KEY[npcId] ?? "elder";
}


const PREVIEW_LOADOUT: HeroVisualLoadout = {
  weaponTier: "rare",
  armorTier: "rare",
  ringTier: "rare",
  chipTier: "rare",
  weaponEnhance: 5,
};

export function buildDynamicHeroFrames(
  classId: ClassId,
  loadout: HeroVisualLoadout
): CompiledSprite[] {
  const frames = [0, 1, 2, 3];
  if (classId === "prism_knight") return frames.map((f) => buildPrismKnightFrame(f, loadout));
  if (classId === "chroma_mage") return frames.map((f) => buildChromaMageFrame(f, loadout));
  if (classId === "bit_rogue") return frames.map((f) => buildBitRogueFrame(f, loadout));
  if (classId === "chroma_ranger") return frames.map((f) => buildChromaRangerFrame(f, loadout));
  return frames.map((f) => buildPixelTinkerFrame(f, loadout));
}

export function buildAllHeroSprites(): Record<ClassId, CompiledSprite[]> {
  return {
    prism_knight: buildDynamicHeroFrames("prism_knight", PREVIEW_LOADOUT),
    chroma_mage: buildDynamicHeroFrames("chroma_mage", PREVIEW_LOADOUT),
    bit_rogue: buildDynamicHeroFrames("bit_rogue", PREVIEW_LOADOUT),
    pixel_tinker: buildDynamicHeroFrames("pixel_tinker", PREVIEW_LOADOUT),
    chroma_ranger: buildDynamicHeroFrames("chroma_ranger", PREVIEW_LOADOUT),
  };
}

export function buildAllNpcSprites(): Record<string, CompiledSprite> {
  const pa1 = buildPa1NpcCompiledMap();
  const elder = pa1.elder;
  const blacksmith = pa1.blacksmith;
  const merchant = pa1.merchant;
  const gatekeeper = buildGatekeeperNpc();
  const scout = buildScoutMeadowNpc();
  const angler = buildAnglerBeachNpc();
  const scholar = buildScholarQuartzNpc();
  const herbalist = buildHerbalistMarshNpc();
  const smelter = buildSmelterAmberNpc();
  const pyromancer = buildPyromancerVolcanoNpc();
  const cryomancer = buildCryomancerIceNpc();
  const chronicle = buildChronicleRuinsNpc();
  const curator = buildCuratorDungeonNpc();

  return {
    // Existing Origin Town PA1 keys (spread preserves any extra PA1 entries + canonical/full-id aliases)
    ...pa1,
    elder,
    blacksmith,
    merchant,
    npc_elder: elder,
    npc_blacksmith: blacksmith,
    npc_merchant: merchant,
    // 10 Regional & Sanctum Specialists (suffix + kind + full id)
    gatekeeper,
    npc_gatekeeper: gatekeeper,
    scout_meadow: scout,
    scout,
    npc_scout_meadow: scout,
    angler_beach: angler,
    artisan: angler,
    npc_angler_beach: angler,
    scholar_quartz: scholar,
    scholar,
    npc_scholar_quartz: scholar,
    herbalist_marsh: herbalist,
    herbalist,
    npc_herbalist_marsh: herbalist,
    smelter_amber: smelter,
    smelter,
    npc_smelter_amber: smelter,
    pyromancer_volcano: pyromancer,
    pyromancer,
    npc_pyromancer_volcano: pyromancer,
    cryomancer_ice: cryomancer,
    cryomancer,
    npc_cryomancer_ice: cryomancer,
    chronicle_ruins: chronicle,
    chronicle,
    npc_chronicle_ruins: chronicle,
    curator_dungeon: curator,
    curator,
    npc_curator_dungeon: curator,
  };
}
