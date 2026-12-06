import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ENEMIES } from "../src/data/enemies";
import { BOSS_RIG_SPECS, type BossPoseKind } from "../src/graphics/bossRigDefs";
import { MOB_RIG_SPECS, type RigPoseKind } from "../src/graphics/mobRigDefs";
import { hueRamp, rgba } from "../src/graphics/pixelCraft";
import { PartBuf, SkeletonRig, type RigFacingDir } from "../src/graphics/skeletalRig";
import { getCodixelEnemySize, hasCodixelEnemy } from "../src/graphics/enemyAtlas";
import {
  compactBossTitle,
  escapeHtml,
  renderKeycap,
  renderPixelIcon,
  renderPixelProgressBar,
} from "../src/ui/pixelUiKit";
import { FONTS, rasterText, textWidth } from "../src/vfx/pixelfx/core/font.js";

interface AtlasFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
  anchorY: number;
}

interface AtlasMonsterMeta {
  w: number;
  h: number;
  floating: boolean;
}

interface CodixelEnemiesAtlasJson {
  frames: Record<string, AtlasFrameRect>;
  monsters: Record<string, AtlasMonsterMeta>;
  rigFrames?: Record<string, AtlasFrameRect>;
  rigMonsters?: Record<string, AtlasMonsterMeta>;
}

const RIG_DIRS: readonly RigFacingDir[] = ["front", "right", "left", "back"];
const RIG_POSES: readonly RigPoseKind[] = ["idle", "walk1", "walk2", "windup", "atk", "recover"];
const BOSS_POSES: readonly BossPoseKind[] = ["idle", "walk1", "walk2", "windup", "atk", "recover"];

const EXPECTED_MOB_IDS = [
  "null_slime",
  "ash_hopper",
  "thorn_archer",
  "zephyr_moth",
  "root_golem",
  "static_imp",
  "bleach_hound",
  "quartz_stalker",
  "prism_arachnid",
  "quartz_knight",
  "amber_beetle",
  "cinder_imp",
  "amber_crucible",
  "amber_warrior",
  "prism_golem",
  "void_wraith",
  "null_knight",
  "void_gatekeeper",
  "chrono_arbiter",
] as const;

const EXPECTED_BOSS_IDS = [
  "boss_xing_warden",
  "boss_beach_warden",
  "boss_blight_root",
  "boss_marsh_blight",
  "boss_gilded_null",
  "boss_volcano_null",
  "boss_ice_cave_null",
  "boss_the_eraser",
] as const;

const EXPANSION_BOSS_IDS = [
  "boss_beach_warden",
  "boss_marsh_blight",
  "boss_volcano_null",
  "boss_ice_cave_null",
] as const;

function countOpaqueComponents(px: Uint32Array, w: number, h: number): { opaque: number; components: number } {
  const visited = new Uint8Array(w * h);
  let opaque = 0;
  let components = 0;
  const queue = new Int32Array(w * h);

  const isOpaque = (idx: number) => ((px[idx] >>> 24) & 255) > 128;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const start = y * w + x;
      if (!isOpaque(start)) continue;
      opaque++;
      if (visited[start]) continue;

      components++;
      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;
      while (head < tail) {
        const cur = queue[head++];
        const cx = cur % w;
        const cy = (cur / w) | 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const nIdx = ny * w + nx;
            if (!visited[nIdx] && isOpaque(nIdx)) {
              visited[nIdx] = 1;
              queue[tail++] = nIdx;
            }
          }
        }
      }
    }
  }
  return { opaque, components };
}

function measurePixelBufBounds(px: Uint32Array, w: number, h: number): {
  opaqueCount: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  let opaqueCount = 0;
  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = (px[y * w + x] >>> 24) & 255;
      if (a > 0) {
        opaqueCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { opaqueCount, minX, maxX, minY, maxY };
}

function countDiffPixels(a: Uint32Array, b: Uint32Array): number {
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) diff++;
  }
  return diff;
}

function testSkeletonRigTransformsAndJointContinuity(): void {
  const bodyRamp = hueRamp(5, { hue: 205, sat: 0.6, lightMin: 0.2, lightMax: 0.8 });

  const rootBuf = new PartBuf(11, 11);
  rootBuf.litEll(5.5, 5.5, 4.0, 4.0, bodyRamp);

  // Arm & forearm extend 1.5px past their pivot originY=10 so rotated sockets never split
  const armBuf = new PartBuf(9, 13);
  armBuf.litCap(4.5, 11.5, 4.5, 2.0, 2.2, 1.8, bodyRamp);

  const forearmBuf = new PartBuf(9, 13);
  forearmBuf.litCap(4.5, 11.5, 4.5, 2.0, 2.0, 1.5, bodyRamp);

  const rig = new SkeletonRig()
    .addBone({ id: "root", parent: null, attachX: 0, attachY: 0, originX: 5.5, originY: 5.5, z: 1, buf: rootBuf })
    .addBone({ id: "arm", parent: "root", attachX: 0, attachY: -2, originX: 4.5, originY: 10, z: 2, buf: armBuf })
    .addBone({
      id: "forearm",
      parent: "arm",
      attachX: 0,
      attachY: -8,
      originX: 4.5,
      originY: 10,
      z: 3,
      buf: forearmBuf,
    });

  const rootAngle = 0.28;
  const armLocal = 0.52;
  const forearmLocal = -0.74;
  const solved = rig.solvePose(24, 34, {
    root: { angle: rootAngle, scaleX: 1.1, scaleY: 1.0 },
    arm: { angle: armLocal },
    forearm: { angle: forearmLocal },
  });

  const rootW = solved.get("root")!;
  const armW = solved.get("arm")!;
  const forearmW = solved.get("forearm")!;

  assert.ok(Math.abs(rootW.x - 24) < 1e-6 && Math.abs(rootW.y - 34) < 1e-6, "Root bone placed at root anchor");
  assert.ok(Math.abs(armW.angle - (rootAngle + armLocal)) < 1e-6, "Child inherits parent rotation");
  assert.ok(
    Math.abs(forearmW.angle - (rootAngle + armLocal + forearmLocal)) < 1e-6,
    "Grandchild accumulates full chain rotation"
  );

  const expArmX = rootW.x + (0 * 1.1 * Math.cos(rootAngle) - -2 * 1.0 * Math.sin(rootAngle));
  const expArmY = rootW.y + (0 * 1.1 * Math.sin(rootAngle) + -2 * 1.0 * Math.cos(rootAngle));
  assert.ok(
    Math.abs(armW.x - expArmX) < 1e-6 && Math.abs(armW.y - expArmY) < 1e-6,
    "Child world position reflects rotated parent attach offset"
  );

  const jointTestAngles = [
    { arm: 0, forearm: 0 },
    { arm: 0.55, forearm: 0.65 },
    { arm: -0.68, forearm: -0.75 },
    { arm: 1.05, forearm: -0.58 },
  ];
  for (const ang of jointTestAngles) {
    const rendered = rig.render(
      48,
      48,
      24,
      34,
      {
        arm: { angle: ang.arm },
        forearm: { angle: ang.forearm },
      },
      {
        litOutline: rgba(20, 22, 42, 255),
        shadeOutline: rgba(8, 9, 18, 255),
        keepFloating: true,
      }
    );
    const { opaque, components } = countOpaqueComponents(rendered.px, rendered.w, rendered.h);
    assert.ok(opaque >= 80, `Sample rig renders solid pixel mass (${opaque}px) at (${ang.arm}, ${ang.forearm})`);
    assert.equal(
      components,
      1,
      `Joint overlap preserves single connected silhouette at angles (${ang.arm}, ${ang.forearm})`
    );
  }
}

function testMobAndBossRigSpecs(): void {
  assert.deepEqual(
    Object.keys(MOB_RIG_SPECS).sort(),
    [...EXPECTED_MOB_IDS].sort(),
    "MOB_RIG_SPECS defines all 19 regular & elite mob species"
  );
  assert.deepEqual(
    Object.keys(BOSS_RIG_SPECS).sort(),
    [...EXPECTED_BOSS_IDS].sort(),
    "BOSS_RIG_SPECS defines all 8 main & expansion bosses"
  );

  for (const id of EXPECTED_BOSS_IDS) {
    assert.equal(ENEMIES[id]?.isBoss, true, `Boss ${id} registered in ENEMIES`);
  }

  for (const id of EXPECTED_MOB_IDS) {
    const spec = MOB_RIG_SPECS[id];
    assert.ok(ENEMIES[id], `Mob ${id} exists in ENEMIES`);
    assert.ok(spec.w >= 28 && spec.h >= 26, `Mob ${id} dimensions ${spec.w}x${spec.h} meet HD minimum`);

    let windupChangedInSomeDir = false;
    for (const dir of RIG_DIRS) {
      const idleBuf = spec.renderPose(dir, "idle");
      const posesToCheck: RigPoseKind[] = [...RIG_POSES];
      if (id === "null_slime") posesToCheck.push("slam");
      if (id === "ash_hopper") posesToCheck.push("roll");

      for (const pose of posesToCheck) {
        const pb = spec.renderPose(dir, pose);
        assert.equal(pb.w, spec.w, `${id}:${dir}:${pose} width matches spec`);
        assert.equal(pb.h, spec.h, `${id}:${dir}:${pose} height matches spec`);
        const bounds = measurePixelBufBounds(pb.px, pb.w, pb.h);
        assert.ok(
          bounds.opaqueCount >= 200,
          `${id}:${dir}:${pose} renders strong pixel mass (${bounds.opaqueCount}px)`
        );
        assert.ok(bounds.maxX - bounds.minX >= 8 && bounds.maxY - bounds.minY >= 8, `${id}:${dir}:${pose} non-degenerate`);
        if (!spec.floating) {
          const maxAllowedGap = pose === "walk1" || pose === "windup" || pose === "roll" ? 3 : 2;
          assert.ok(
            bounds.maxY >= spec.h - 1 - maxAllowedGap && bounds.maxY <= spec.h - 1,
            `${id}:${dir}:${pose} grounded bottom pixel at y=${bounds.maxY} inside [${spec.h - 1 - maxAllowedGap}..${spec.h - 1}]`
          );
        }
        if (pose === "atk") {
          assert.ok(
            countDiffPixels(pb.px, idleBuf.px) > 0,
            `${id}:${dir}:atk differs visually from idle`
          );
        }
        if (pose === "windup" && countDiffPixels(pb.px, idleBuf.px) > 0) {
          windupChangedInSomeDir = true;
        }
      }
    }
    assert.ok(windupChangedInSomeDir, `${id} has distinct windup silhouette`);
  }

  for (const id of EXPECTED_BOSS_IDS) {
    const spec = BOSS_RIG_SPECS[id];
    assert.ok(spec.w >= 54 && spec.h >= 52, `Boss ${id} dimensions ${spec.w}x${spec.h} match monumental boss scale`);
    let windupChangedInSomeDir = false;
    for (const dir of RIG_DIRS) {
      const idleBuf = spec.renderPose(dir, "idle");
      for (const pose of BOSS_POSES) {
        const pb = spec.renderPose(dir, pose);
        assert.equal(pb.w, spec.w, `${id}:${dir}:${pose} width matches spec`);
        assert.equal(pb.h, spec.h, `${id}:${dir}:${pose} height matches spec`);
        const bounds = measurePixelBufBounds(pb.px, pb.w, pb.h);
        assert.ok(
          bounds.opaqueCount >= 550,
          `${id}:${dir}:${pose} renders strong boss pixel mass (${bounds.opaqueCount}px)`
        );
        if (!spec.floating) {
          const maxAllowedGap = pose === "walk1" || pose === "windup" ? 3 : 2;
          assert.ok(
            bounds.maxY >= spec.h - 1 - maxAllowedGap && bounds.maxY <= spec.h - 1,
            `${id}:${dir}:${pose} grounded boss bottom pixel at y=${bounds.maxY} inside [${spec.h - 1 - maxAllowedGap}..${spec.h - 1}]`
          );
        }
        if (pose === "atk") {
          assert.ok(
            countDiffPixels(pb.px, idleBuf.px) > 0,
            `${id}:${dir}:atk differs visually from idle`
          );
        }
        if (pose === "windup" && countDiffPixels(pb.px, idleBuf.px) > 0) {
          windupChangedInSomeDir = true;
        }
      }
    }
    assert.ok(windupChangedInSomeDir, `${id} has distinct windup silhouette`);
  }
}

function stripVietnameseToAscii(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/Đ/g, "D")
    .replace(/đ/g, "d");
}

function collectRasterPixels(str: string, font: "mini" | "big"): {
  coords: Set<string>;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  const coords = new Set<string>();
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  rasterText(str, font, (x: number, y: number) => {
    coords.add(`${x},${y}`);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  });
  return { coords, minX, maxX, minY, maxY };
}

function testVietnameseFontRendering(): void {
  const samples = [
    { text: "GỤC", expectDotBelow: true, expectUpperMark: false, expectStrictlyWider: false },
    { text: "THỰC THỂ XÓA SẮC", expectDotBelow: true, expectUpperMark: true, expectStrictlyWider: true },
    { text: "Ấ Ể Ữ Ộ Đ", expectDotBelow: true, expectUpperMark: true, expectStrictlyWider: true },
    { text: "GIÁP NHIỄU TRẮNG", expectDotBelow: false, expectUpperMark: true, expectStrictlyWider: false },
  ] as const;

  for (const font of ["mini", "big"] as const) {
    assert.ok(textWidth("Đ", font) > textWidth("D", font), `${font}: Đ glyph is wider than ASCII D`);
    assert.ok(textWidth("Ư", font) > textWidth("U", font), `${font}: Ư horn adds +1px width`);
    assert.ok(textWidth("Ơ", font) > textWidth("O", font), `${font}: Ơ horn adds +1px width`);

    for (const s of samples) {
      const nfc = s.text.normalize("NFC");
      const nfd = s.text.normalize("NFD");
      const ascii = stripVietnameseToAscii(nfc);

      const wNfc = textWidth(nfc, font);
      const wNfd = textWidth(nfd, font);
      const wAscii = textWidth(ascii, font);

      assert.equal(wNfc, wNfd, `${font}: NFC and NFD widths match for "${s.text}"`);
      assert.ok(wNfc >= wAscii, `${font}: Vietnamese width (${wNfc}) >= ASCII (${wAscii}) for "${s.text}"`);
      if (s.expectStrictlyWider) {
        assert.ok(wNfc > wAscii, `${font}: "${s.text}" width (${wNfc}) > ASCII (${wAscii})`);
      }

      const rNfc = collectRasterPixels(nfc, font);
      const rNfd = collectRasterPixels(nfd, font);
      const rAscii = collectRasterPixels(ascii, font);

      assert.equal(rNfc.coords.size, rNfd.coords.size, `${font}: NFC/NFD pixel count matches for "${s.text}"`);
      for (const k of rNfc.coords) {
        assert.ok(rNfd.coords.has(k), `${font}: NFD matches NFC pixel ${k} for "${s.text}"`);
      }

      assert.ok(
        rNfc.coords.size > rAscii.coords.size,
        `${font}: "${s.text}" plots diacritic pixels (${rNfc.coords.size} > ${rAscii.coords.size})`
      );
      assert.ok(rNfc.minX >= 0 && rNfc.maxX < wNfc, `${font}: "${s.text}" fits cleanly inside [0, ${wNfc - 1}]`);
      if (s.expectUpperMark) {
        assert.ok(rNfc.minY <= -2, `${font}: "${s.text}" plots upper diacritics cleanly (minY=${rNfc.minY})`);
      }
      if (s.expectDotBelow) {
        assert.equal(
          rNfc.maxY,
          FONTS[font].h + 1,
          `${font}: "${s.text}" plots dot-below cleanly with 1px gap (maxY=${rNfc.maxY})`
        );
      }
    }
  }
}

function testNineRedesignedUiHooksAndKit(): void {
  const root = process.cwd();
  const readUtf8 = (rel: string) => fs.readFileSync(path.resolve(root, rel), "utf8");

  const indexHtml = readUtf8("index.html");
  const mainTs = readUtf8("src/main.ts");
  const uiKitCss = readUtf8("src/ui/pixelUiKit.css");
  const hudCss = readUtf8("src/ui/hudPreGameRedesign.css");
  const modalsCss = readUtf8("src/ui/modalsRedesign.css");
  const homeTs = readUtf8("src/ui/HomeScreen.ts");
  const classTs = readUtf8("src/ui/ClassSelect.ts");
  const hudTs = readUtf8("src/ui/HUD.ts");
  const journalTs = readUtf8("src/ui/QuestJournalModal.ts");
  const dialogueTs = readUtf8("src/ui/DialogueModal.ts");

  // 1. Unique ID integrity + all preserved IDs across Areas 1-9 & modals
  const idMatches = [...indexHtml.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(idMatches.length, new Set(idMatches).size, "index.html has zero duplicate element IDs");
  const idSet = new Set(idMatches);

  const requiredIds = [
    "game-canvas",
    "screen-home",
    "home-bg-canvas",
    "pixtel-home-logo",
    "home-name-input",
    "btn-home-random-name",
    "home-account-status",
    "home-account-form",
    "home-account-username",
    "home-account-email",
    "home-account-password",
    "btn-account-login",
    "btn-account-register",
    "home-server-panel",
    "home-server-select",
    "btn-home-continue",
    "btn-home-next-class",
    "btn-home-watch-story",
    "btn-home-select-server",
    "btn-home-tutorial",
    "screen-class-select",
    "pixtel-logo",
    "class-grid",
    "btn-back-home",
    "btn-continue-save",
    "btn-start-adventure",
    "btn-open-tutorial",
    "hud-layer",
    "hud-hero-avatar",
    "hud-level-pill",
    "hud-class-badge",
    "hud-weapon-mini",
    "hud-weapon-mini-cv",
    "hud-gold",
    "hud-hp-fill",
    "hud-hp-text",
    "hud-xp-fill",
    "hud-xp-text",
    "hud-session-badge",
    "hud-biome",
    "hud-restore",
    "hud-goal-line",
    "hud-status-line",
    "hud-stat-pts-btn",
    "hud-party-box",
    "hud-tutorial-banner",
    "hud-trial-banner",
    "hud-boss-bar",
    "hud-boss-name",
    "hud-boss-fill",
    "hud-boss-hp",
    "hud-boss-shield-wrap",
    "hud-boss-shield-fill",
    "hud-boss-shield-lbl",
    "hud-btn-bag",
    "hud-btn-map",
    "hud-btn-quest",
    "hud-btn-mail",
    "hud-mail-badge",
    "hud-btn-gacha",
    "hud-btn-coop",
    "hud-btn-hud",
    "hud-btn-fs",
    "hud-btn-touch",
    "hud-save-sync-state",
    "hud-btn-save",
    "hud-btn-mute",
    "hud-btn-help",
    "hud-btn-pause",
    "hud-minimap-wrap",
    "minimap-canvas",
    "hud-minimap-tag",
    "hud-objective-guide",
    "hud-quest-list",
    "toast-stack",
    "game-chat",
    "interact-prompt",
    "slot-bag",
    "slot-gacha",
    "slot-skill-lmb",
    "slot-skill-e",
    "slot-skill-q",
    "slot-dash",
    "slot-c1",
    "slot-c2",
    "slot-c3",
    "slot-c4",
    "mobile-touch-layer",
    "modal-cutscene",
    "modal-dialogue",
    "dialogue-npc-title",
    "btn-close-dialogue",
    "dialogue-body",
    "modal-inventory",
    "modal-stash",
    "modal-forge",
    "modal-gacha",
    "modal-world-map",
    "modal-journal",
    "btn-close-journal",
    "journal-body",
    "modal-tutorial",
    "modal-coop",
    "modal-mailbox",
    "modal-pause",
    "modal-victory",
    "item-review-tooltip",
  ];
  for (const id of requiredIds) {
    assert.ok(idSet.has(id), `Preserved DOM ID #${id} exists in index.html`);
  }

  // 1a. Streamlined Pause Menu & Hero Profile Modal DOM contract
  for (const id of [
    "btn-pause-resume",
    "btn-pause-save",
    "btn-pause-link-email",
    "btn-pause-title",
    "modal-hero-profile",
    "hero-profile-body",
    "btn-close-hero-profile",
  ]) {
    assert.ok(idSet.has(id), `Streamlined pause / hero profile ID #${id} exists in index.html`);
  }
  for (const removedId of [
    "btn-pause-mailbox",
    "btn-pause-coop",
    "btn-pause-help",
    "btn-pause-wiki",
    "btn-pause-rename",
    "btn-pause-reset",
  ]) {
    assert.ok(!idSet.has(removedId), `Removed clutter button #${removedId} must not exist in #modal-pause`);
  }
  const heroProfileTs = fs.readFileSync(path.join(root, "src/ui/HeroProfileModal.ts"), "utf8");
  assert.ok(
    heroProfileTs.includes("btn-hero-profile-rename") &&
      heroProfileTs.includes("hero-profile-name") &&
      heroProfileTs.includes("hero-profile-guild-card") &&
      heroProfileTs.includes("hero-profile-stat-grid") &&
      heroProfileTs.includes("hero-profile-equip-grid"),
    "HeroProfileModal renders name, rename pencil button, guild card, stats grid, and equipped gear"
  );
  assert.ok(hudTs.includes('"hero_profile"'), "HUD opens hero_profile modal on avatar click");
  assert.ok(renderPixelIcon("pencil", 14).includes('shape-rendering="crispEdges"'), "pixelUiKit renders crisp pencil icon");

  // 2. Entry CSS imports
  for (const cssImport of [
    "./ui/pixelUiKit.css",
    "./ui/hudPreGameRedesign.css",
    "./ui/modalsRedesign.css",
  ]) {
    assert.ok(mainTs.includes(cssImport), `src/main.ts imports ${cssImport}`);
  }

  // 3. Dark custom 16-bit scrollbar rules (no default white scrollbar)
  assert.ok(uiKitCss.includes(".pixel-scrollbar::-webkit-scrollbar"), "pixelUiKit.css defines .pixel-scrollbar webkit rules");
  assert.ok(uiKitCss.includes("*::-webkit-scrollbar"), "pixelUiKit.css defines global *::-webkit-scrollbar rules");
  assert.ok(uiKitCss.includes("scrollbar-width: thin") && uiKitCss.includes("scrollbar-color:"), "pixelUiKit.css sets Firefox scrollbar-color");
  assert.ok(modalsCss.includes("#journal-body::-webkit-scrollbar") && modalsCss.includes("#dialogue-body::-webkit-scrollbar"), "modalsRedesign.css defines dark modal scrollbars");
  assert.ok(journalTs.includes('"pixel-scrollbar"') && dialogueTs.includes('"pixel-scrollbar"'), "Journal & Dialogue bodies attach .pixel-scrollbar");

  // 4. Design system primitives & required HUD/modal hooks
  for (const cls of [".pixel-window", ".pixel-btn", ".pixel-keycap", ".pixel-book-tab", ".item-well", "cta-start"]) {
    assert.ok(uiKitCss.includes(cls), `pixelUiKit.css defines ${cls}`);
  }
  assert.ok(indexHtml.includes("home-card pixel-window") && indexHtml.includes("class-select-box pixel-window"), "Pre-game windows use .pixel-window");
  assert.ok(indexHtml.includes("cta-start"), "Pre-game CTAs use .cta-start");
  assert.ok(indexHtml.includes('class="item-well hud-weapon-mini"'), "#hud-weapon-mini uses .item-well");
  assert.ok(indexHtml.includes('class="minimap-wrap pixel-panel"'), "Minimap wrapper uses .minimap-wrap");
  assert.ok(
    hudCss.includes("#hud-hero-avatar") &&
      hudCss.includes("#hud-weapon-mini") &&
      (hudCss.includes("#hud-boss-bar") || hudCss.includes(".hud-boss-bar")) &&
      hudCss.includes(".minimap-wrap"),
    "hudPreGameRedesign.css styles Areas 3 & 6 HUD hooks"
  );

  // 5. Strict 16-bit no-blur rule & DOM HP Bar text overflow fix + Mobile 44x44 touch targets
  for (const [fname, css] of [
    ["pixelUiKit.css", uiKitCss],
    ["hudPreGameRedesign.css", hudCss],
    ["modalsRedesign.css", modalsCss],
  ] as const) {
    const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
    assert.ok(!/backdrop-filter\s*:/i.test(stripped), `${fname} avoids blurred backdrop-filter`);
  }
  assert.ok(
    hudCss.includes("box-sizing: border-box") &&
      hudCss.includes("font-variant-numeric: tabular-nums") &&
      hudCss.includes("text-overflow: ellipsis"),
    "hudPreGameRedesign.css applies HP/XP/Boss bar text overflow & alignment lock"
  );
  assert.ok(
    hudCss.includes("min-width: 44px") && hudCss.includes("min-height: 44px") && modalsCss.includes("min-height: 44px"),
    "Responsive CSS enforces >= 44x44px touch targets on mobile/coarse pointers"
  );
  assert.ok(hudCss.includes("font-size: 16px !important"), "Home/Login inputs lock 16px font-size on mobile to prevent iOS zoom");

  // 6. UI module integration checks
  assert.ok(homeTs.includes("renderPixelIcon"), "HomeScreen integrates pixelUiKit icons");
  assert.ok(classTs.includes("renderKeycap") && classTs.includes("pixel-keycap") || classTs.includes("renderKeycap"), "ClassSelect integrates pixelUiKit keycaps");
  assert.ok(hudTs.includes("compactBossTitle") && hudTs.includes("renderPixelProgressBar"), "HUD integrates compactBossTitle and segmented progress bars");
  assert.ok(journalTs.includes("pixel-book-tab") && journalTs.includes("pixel-chip"), "QuestJournalModal integrates .pixel-book-tab & .pixel-chip");
  assert.ok(dialogueTs.includes("pixel-nameplate") && dialogueTs.includes("is-affordable") && dialogueTs.includes("is-unaffordable"), "DialogueModal integrates .pixel-nameplate and affordable/unaffordable states");

  // 7. pixelUiKit helper unit tests
  const shortTitle = compactBossTitle("XING WARDEN", 28);
  assert.equal(shortTitle.text, "XING WARDEN");
  assert.equal(shortTitle.compact, false);

  const longTitle = compactBossTitle("THE ERASER — THỰC THỂ XÓA SẮC TỐI THƯỢNG", 28);
  assert.equal(longTitle.compact, true);
  assert.ok(longTitle.text.endsWith("…") && Array.from(longTitle.text).length <= 28, "compactBossTitle truncates safely by codepoints");

  const svg = renderPixelIcon("coin", 14);
  assert.ok(svg.includes('shape-rendering="crispEdges"') && svg.includes("<rect"), "renderPixelIcon outputs crisp pixel SVG");
  assert.equal(renderKeycap("SPACE"), '<kbd class="pixel-keycap">SPACE</kbd>');
  assert.ok(renderPixelProgressBar(3, 6).includes('aria-hidden="true"'), "renderPixelProgressBar builds segmented bar");
  assert.equal(escapeHtml(`<a "b" & 'c'>`), "&lt;a &quot;b&quot; &amp; &#39;c&#39;&gt;");
}

function testWave4CodixelAtlasMetadata(): void {
  const atlasPath = path.resolve(process.cwd(), "src/assets/codixel-enemies.json");
  const meta = JSON.parse(fs.readFileSync(atlasPath, "utf8")) as CodixelEnemiesAtlasJson;

  assert.equal(Object.keys(meta.frames).length, 370, "codixel-enemies.json preserves exact 370 legacy frames");
  assert.equal(Object.keys(meta.monsters).length, 23, "codixel-enemies.json preserves 23 base species metadata");

  assert.ok(meta.rigMonsters, "codixel-enemies.json exposes rigMonsters");
  assert.ok(meta.rigFrames, "codixel-enemies.json exposes rigFrames");

  const all27Ids = [...EXPECTED_MOB_IDS, ...EXPECTED_BOSS_IDS];
  assert.equal(
    Object.keys(meta.rigMonsters).length,
    27,
    "rigMonsters covers all 27 species (19 mobs + 4 main bosses + 4 expansion bosses)"
  );
  for (const id of all27Ids) {
    const rm = meta.rigMonsters[id];
    const spec = MOB_RIG_SPECS[id] ?? BOSS_RIG_SPECS[id];
    assert.ok(rm && spec, `rigMonsters includes ${id}`);
    assert.equal(rm.w, spec.w, `rigMonsters[${id}].w matches rig spec`);
    assert.equal(rm.h, spec.h, `rigMonsters[${id}].h matches rig spec`);
    assert.equal(rm.floating, spec.floating, `rigMonsters[${id}].floating matches rig spec`);
    assert.equal(hasCodixelEnemy(id), true, `hasCodixelEnemy(${id}) returns true`);
    const sz = getCodixelEnemySize(id);
    assert.deepEqual(sz, { w: spec.w, h: spec.h }, `getCodixelEnemySize(${id}) returns exact bespoke dimensions`);
  }

  for (const baseId of Object.keys(meta.monsters)) {
    for (const dir of RIG_DIRS) {
      for (const beat of ["windup", "recover"] as const) {
        const key = `${baseId}:${dir}:${beat}`;
        const rect = meta.rigFrames[key];
        assert.ok(rect && rect.w >= 28 && rect.h >= 26 && rect.anchorY === rect.h, `rigFrames contains valid ${key}`);
      }
    }
  }

  for (const expBossId of EXPANSION_BOSS_IDS) {
    for (const dir of RIG_DIRS) {
      for (const suffix of ["", ":1", ":2", ":windup", ":atk", ":recover"] as const) {
        const key = `${expBossId}:${dir}${suffix}`;
        const rect = meta.rigFrames[key];
        assert.ok(
          rect && rect.w >= 54 && rect.h >= 52 && rect.anchorY === rect.h,
          `rigFrames contains expansion boss frame ${key}`
        );
      }
    }
  }
}

export function runWave4UiAndRigTests(results: string[]): void {
  testSkeletonRigTransformsAndJointContinuity();
  testMobAndBossRigSpecs();
  testVietnameseFontRendering();
  testNineRedesignedUiHooksAndKit();
  testWave4CodixelAtlasMetadata();

  results.push(
    "PASS · Wave 4 16-Bit UI/HUD Overhaul & Rigged Mobs/Bosses Suite (27 Hierarchical Rigs, Vietnamese font.js, 9 UI Areas DOM/CSS & 27-Species Atlas)"
  );
}
