import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { BOSS_RIG_SPECS, type BossPoseKind, type RiggedBossSpec } from "../src/graphics/bossRigDefs";
import { MOB_RIG_SPECS, type RiggedEnemySpec, type RigPoseKind } from "../src/graphics/mobRigDefs";
import type { PixelBuf } from "../src/graphics/pixelCraft";
import type { RigFacingDir } from "../src/graphics/skeletalRig";

const ROOT = process.cwd();
const OUT_PNG = path.join(ROOT, "src", "assets", "codixel-enemies.png");
const OUT_JSON = path.join(ROOT, "src", "assets", "codixel-enemies.json");

const DIRS: readonly RigFacingDir[] = ["front", "right", "left", "back"];

const BASE_MOB_IDS: readonly string[] = [
  "null_slime",
  "ash_hopper",
  "thorn_archer",
  "root_golem",
  "static_imp",
  "bleach_hound",
  "quartz_stalker",
  "quartz_knight",
  "amber_beetle",
  "cinder_imp",
  "amber_warrior",
  "prism_golem",
  "void_wraith",
  "null_knight",
  "void_gatekeeper",
  "zephyr_moth",
  "prism_arachnid",
  "amber_crucible",
  "chrono_arbiter",
];

const MAIN_BOSS_IDS: readonly string[] = [
  "boss_xing_warden",
  "boss_blight_root",
  "boss_gilded_null",
  "boss_the_eraser",
];

const EXPANSION_BOSS_IDS: readonly string[] = [
  "boss_beach_warden",
  "boss_marsh_blight",
  "boss_volcano_null",
  "boss_ice_cave_null",
];

type AnySpec = RiggedEnemySpec | RiggedBossSpec;

interface AtlasRect {
  x: number;
  y: number;
  w: number;
  h: number;
  anchorY: number;
}

interface MonsterMeta {
  w: number;
  h: number;
  floating: boolean;
}

interface PendingFrame {
  key: string;
  speciesId: string;
  pose: string;
  target: "frames" | "rigFrames";
  buf: PixelBuf;
}

function makeCrc32Table(): Uint32Array {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
}

const CRC_TABLE = makeCrc32Table();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBuf, Buffer.from(data)]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([lenBuf, body, crcBuf]);
}

function encodeRgbaPng(w: number, h: number, pixels: Uint32Array): Buffer {
  const stride = w * 4 + 1;
  const raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter type None
    for (let x = 0; x < w; x++) {
      const c = pixels[y * w + x];
      const o = rowStart + 1 + x * 4;
      raw[o] = c & 0xff;
      raw[o + 1] = (c >>> 8) & 0xff;
      raw[o + 2] = (c >>> 16) & 0xff;
      raw[o + 3] = (c >>> 24) & 0xff;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", compressed), pngChunk("IEND", Buffer.alloc(0))]);
}

function validateSpriteBuf(key: string, spec: AnySpec, pose: string, buf: PixelBuf): void {
  if (spec.w < 28 || spec.h < 26) {
    throw new Error(`Spec ${spec.id} dimensions ${spec.w}x${spec.h} violate minimum 28x26`);
  }
  if (buf.w !== spec.w || buf.h !== spec.h) {
    throw new Error(`Frame ${key} size ${buf.w}x${buf.h} mismatches spec ${spec.w}x${spec.h}`);
  }

  let opaqueCount = 0;
  let minX = buf.w;
  let maxX = -1;
  let minY = buf.h;
  let maxY = -1;

  for (let y = 0; y < buf.h; y++) {
    for (let x = 0; x < buf.w; x++) {
      const a = (buf.px[y * buf.w + x] >>> 24) & 0xff;
      if (a > 0) {
        opaqueCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (opaqueCount < 40) {
    throw new Error(`Frame ${key} is empty or too sparse (opaqueCount=${opaqueCount})`);
  }
  if (minX < 0 || maxX >= spec.w || minY < 0 || maxY >= spec.h) {
    throw new Error(`Frame ${key} pixels out of bounds [${minX}..${maxX}, ${minY}..${maxY}]`);
  }

  const botGap = spec.h - 1 - maxY;
  if (!spec.floating) {
    if (botGap < 0 || botGap > 3) {
      throw new Error(`Grounded frame ${key} (${pose}) has invalid bottom gap=${botGap} (expected 0..3)`);
    }
  } else {
    if (botGap < 1) {
      throw new Error(`Floating frame ${key} (${pose}) touches bottom edge (botGap=${botGap})`);
    }
  }
}

function getAllSpecs(): {
  baseSpecs: AnySpec[];
  expansionSpecs: AnySpec[];
  allSpecsById: Map<string, AnySpec>;
} {
  const mobKeys = Object.keys(MOB_RIG_SPECS);
  const bossKeys = Object.keys(BOSS_RIG_SPECS);
  if (mobKeys.length !== 19) {
    throw new Error(`Expected 19 MOB_RIG_SPECS, found ${mobKeys.length}`);
  }
  if (bossKeys.length !== 8) {
    throw new Error(`Expected 8 BOSS_RIG_SPECS, found ${bossKeys.length}`);
  }

  const allSpecsById = new Map<string, AnySpec>();
  for (const id of BASE_MOB_IDS) {
    const spec = MOB_RIG_SPECS[id];
    if (!spec) throw new Error(`Missing MOB_RIG_SPECS['${id}']`);
    allSpecsById.set(id, spec);
  }
  for (const id of [...MAIN_BOSS_IDS, ...EXPANSION_BOSS_IDS]) {
    const spec = BOSS_RIG_SPECS[id];
    if (!spec) throw new Error(`Missing BOSS_RIG_SPECS['${id}']`);
    allSpecsById.set(id, spec);
  }

  if (allSpecsById.size !== 27) {
    throw new Error(`Expected 27 total species, got ${allSpecsById.size}`);
  }

  const baseIds = [...BASE_MOB_IDS, ...MAIN_BOSS_IDS];
  return {
    baseSpecs: baseIds.map((id) => allSpecsById.get(id)!),
    expansionSpecs: EXPANSION_BOSS_IDS.map((id) => allSpecsById.get(id)!),
    allSpecsById,
  };
}

function main() {
  const { baseSpecs, expansionSpecs } = getAllSpecs();
  const pending: PendingFrame[] = [];

  const monsters: Record<string, MonsterMeta> = {};
  const rigMonsters: Record<string, MonsterMeta> = {};

  const renderSpecPose = (spec: AnySpec, dir: RigFacingDir, pose: RigPoseKind): PixelBuf => {
    if (spec.id in BOSS_RIG_SPECS) {
      return (spec as RiggedBossSpec).renderPose(dir, pose as BossPoseKind);
    }
    return (spec as RiggedEnemySpec).renderPose(dir, pose);
  };

  // 1. Collect all 23 base species:
  //    - frames: dir, dir:1, dir:2, dir:atk (+ null_slime:slam, ash_hopper:roll) -> 370 keys
  //    - rigFrames: dir:windup, dir:recover -> 184 keys
  for (const spec of baseSpecs) {
    const meta: MonsterMeta = { w: spec.w, h: spec.h, floating: spec.floating };
    monsters[spec.id] = meta;
    rigMonsters[spec.id] = meta;

    const basePoses: readonly { suffix: string; pose: RigPoseKind }[] = [
      { suffix: "", pose: "idle" },
      { suffix: ":1", pose: "walk1" },
      { suffix: ":2", pose: "walk2" },
      { suffix: ":atk", pose: "atk" },
    ];

    for (const dir of DIRS) {
      for (const p of basePoses) {
        const key = `${spec.id}:${dir}${p.suffix}`;
        const buf = renderSpecPose(spec, dir, p.pose);
        validateSpriteBuf(key, spec, p.pose, buf);
        pending.push({ key, speciesId: spec.id, pose: p.pose, target: "frames", buf });
      }
      for (const rigPose of ["windup", "recover"] as const) {
        const key = `${spec.id}:${dir}:${rigPose}`;
        const buf = renderSpecPose(spec, dir, rigPose);
        validateSpriteBuf(key, spec, rigPose, buf);
        pending.push({ key, speciesId: spec.id, pose: rigPose, target: "rigFrames", buf });
      }
    }

    if (spec.id === "null_slime") {
      const buf = renderSpecPose(spec, "front", "slam");
      validateSpriteBuf("null_slime:slam", spec, "slam", buf);
      pending.push({ key: "null_slime:slam", speciesId: spec.id, pose: "slam", target: "frames", buf });
    }
    if (spec.id === "ash_hopper") {
      const buf = renderSpecPose(spec, "front", "roll");
      validateSpriteBuf("ash_hopper:roll", spec, "roll", buf);
      pending.push({ key: "ash_hopper:roll", speciesId: spec.id, pose: "roll", target: "frames", buf });
    }
  }

  // 2. Collect all 4 expansion bosses into rigMonsters + rigFrames
  for (const spec of expansionSpecs) {
    rigMonsters[spec.id] = { w: spec.w, h: spec.h, floating: spec.floating };
    const expPoses: readonly { suffix: string; pose: RigPoseKind }[] = [
      { suffix: "", pose: "idle" },
      { suffix: ":1", pose: "walk1" },
      { suffix: ":2", pose: "walk2" },
      { suffix: ":windup", pose: "windup" },
      { suffix: ":atk", pose: "atk" },
      { suffix: ":recover", pose: "recover" },
    ];
    for (const dir of DIRS) {
      for (const p of expPoses) {
        const key = `${spec.id}:${dir}${p.suffix}`;
        const buf = renderSpecPose(spec, dir, p.pose);
        validateSpriteBuf(key, spec, p.pose, buf);
        pending.push({ key, speciesId: spec.id, pose: p.pose, target: "rigFrames", buf });
      }
    }
  }

  // 3. Shelf-pack cleanly by species rows with 2px padding (zero texture bleed)
  const PAD = 2;
  const MAX_ATLAS_W = 860;
  let curX = PAD;
  let curY = PAD;
  let rowH = 0;
  let atlasW = 0;
  let lastSpecies = "";

  const placements: { item: PendingFrame; rect: AtlasRect }[] = [];
  for (const item of pending) {
    const fw = item.buf.w;
    const fh = item.buf.h;
    if (lastSpecies && lastSpecies !== item.speciesId && curX > PAD) {
      curX = PAD;
      curY += rowH + PAD;
      rowH = 0;
    } else if (curX + fw + PAD > MAX_ATLAS_W) {
      curX = PAD;
      curY += rowH + PAD;
      rowH = 0;
    }
    placements.push({
      item,
      rect: { x: curX, y: curY, w: fw, h: fh, anchorY: fh },
    });
    atlasW = Math.max(atlasW, curX + fw + PAD);
    curX += fw + PAD;
    rowH = Math.max(rowH, fh);
    lastSpecies = item.speciesId;
  }
  const atlasH = curY + rowH + PAD;

  // 4. Composite all pixels into RGBA atlas buffer and populate JSON dicts
  const atlasPx = new Uint32Array(atlasW * atlasH);
  const frames: Record<string, AtlasRect> = {};
  const rigFrames: Record<string, AtlasRect> = {};

  for (const { item, rect } of placements) {
    for (let y = 0; y < rect.h; y++) {
      for (let x = 0; x < rect.w; x++) {
        const c = item.buf.px[y * rect.w + x];
        if ((c >>> 24) > 0) {
          atlasPx[(rect.y + y) * atlasW + (rect.x + x)] = c;
        }
      }
    }
    if (item.target === "frames") {
      frames[item.key] = rect;
    } else {
      rigFrames[item.key] = rect;
    }
  }

  // 5. Verify exact key counts & zero rect overlap
  const frameCount = Object.keys(frames).length;
  const rigFrameCount = Object.keys(rigFrames).length;
  const monsterCount = Object.keys(monsters).length;
  const rigMonsterCount = Object.keys(rigMonsters).length;

  if (frameCount !== 370) {
    throw new Error(`Expected exactly 370 legacy frames, got ${frameCount}`);
  }
  if (monsterCount !== 23) {
    throw new Error(`Expected exactly 23 monsters, got ${monsterCount}`);
  }
  if (rigFrameCount !== 23 * 4 * 2 + 4 * 4 * 6) {
    throw new Error(`Expected exactly 280 rigFrames, got ${rigFrameCount}`);
  }
  if (rigMonsterCount !== 27) {
    throw new Error(`Expected exactly 27 rigMonsters, got ${rigMonsterCount}`);
  }

  for (let i = 0; i < placements.length; i++) {
    const a = placements[i].rect;
    for (let j = i + 1; j < placements.length; j++) {
      const b = placements[j].rect;
      const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
      if (overlap) {
        throw new Error(`Atlas rect overlap between ${placements[i].item.key} and ${placements[j].item.key}`);
      }
    }
  }

  const pngBuf = encodeRgbaPng(atlasW, atlasH, atlasPx);
  fs.mkdirSync(path.dirname(OUT_PNG), { recursive: true });
  fs.writeFileSync(OUT_PNG, pngBuf);

  const metaJson = {
    frames,
    monsters,
    rigFrames,
    rigMonsters,
  };
  fs.writeFileSync(OUT_JSON, JSON.stringify(metaJson, null, 2));

  console.log(
    `BUILT codixel-enemies atlas: ${atlasW}x${atlasH} PNG (${(pngBuf.length / 1024).toFixed(1)} KB) | ` +
      `frames=${frameCount}, monsters=${monsterCount}, rigFrames=${rigFrameCount}, rigMonsters=${rigMonsterCount}, totalSprites=${placements.length}`
  );
}

main();
