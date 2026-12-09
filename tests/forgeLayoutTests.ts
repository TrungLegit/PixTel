import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { renderPixelIcon, type PixelIconName } from "../src/ui/pixelUiKit";

export function runForgeLayoutTests(): string {
  // 1. Verify expanded crisp pixel SVG icon kit (13 new icons + core icons)
  const newIcons: PixelIconName[] = [
    "hammer",
    "dice",
    "flame",
    "potion",
    "hand",
    "target",
    "reload",
    "mic",
    "mic_off",
    "crystal",
    "profile",
    "arrow_right",
    "check",
  ];
  for (const name of newIcons) {
    const svg = renderPixelIcon(name, 14);
    assert.ok(svg.includes("<svg"), `Icon "${name}" renders <svg>`);
    assert.ok(svg.includes('shape-rendering="crispEdges"'), `Icon "${name}" uses crispEdges`);
    assert.ok(svg.includes("<rect "), `Icon "${name}" has pixel <rect> geometry`);
  }

  // 2. Verify ForgeModal visual animation & icon-first mechanics
  const forgeSrc = fs.readFileSync(path.resolve("src/ui/ForgeModal.ts"), "utf8");
  assert.ok(forgeSrc.includes("drawItemIcon"), "ForgeModal renders actual pixel item sprites on anvil");
  assert.ok(forgeSrc.includes("renderPixelIcon"), "ForgeModal uses crisp pixel SVG icons");
  assert.ok(forgeSrc.includes("_drawPixelHammer"), "ForgeModal draws animated 16-bit pixel blacksmith hammer");
  assert.ok(forgeSrc.includes("_drawRateMeter"), "ForgeModal draws live probability/pity/catalyst visual meter");
  assert.ok(forgeSrc.includes("forge-flow-strip"), "ForgeModal Enhance tab renders Before -> After visual flow");
  assert.ok(forgeSrc.includes("forge-sac-altar"), "ForgeModal 3->1 tab renders visual 3-slot sacrifice altar");
  const durMatch = forgeSrc.match(/const CHANNEL_DURATION = ([0-9.]+);/);
  assert.ok(durMatch && Number(durMatch[1]) <= 0.9, "Forge hammering duration is snappy (<= 0.9s)");

  // Required Forge DOM IDs preserved in index.html
  const html = fs.readFileSync(path.resolve("index.html"), "utf8");
  for (const id of [
    "modal-forge",
    "forge-gold-val",
    "btn-close-forge",
    "forge-tab-enhance",
    "forge-tab-craft",
    "forge-tab-random",
    "forge-principle-strip",
    "forge-vfx-canvas",
    "forge-matrix-legend",
    "forge-content",
  ]) {
    assert.ok(html.includes(`id="${id}"`), `index.html preserves Forge DOM id="${id}"`);
  }

  // 3. Verify MobileTouchUI & HUD replaced Unicode combat/gold emojis with crisp pixel SVG icons
  const touchSrc = fs.readFileSync(path.resolve("src/ui/MobileTouchUI.ts"), "utf8");
  assert.ok(touchSrc.includes("renderPixelIcon"), "MobileTouchUI imports & renders crisp pixel SVG icons");
  for (const bannedEmoji of ["⚔", "💨", "🔥", "🧪", "🖐", "🎯", "🎙", "🔇", "🗣"]) {
    assert.ok(!touchSrc.includes(bannedEmoji), `MobileTouchUI avoids raw Unicode emoji "${bannedEmoji}"`);
  }
  const hudSrc = fs.readFileSync(path.resolve("src/ui/HUD.ts"), "utf8");
  assert.ok(hudSrc.includes('renderPixelIcon("profile"'), "HUD decorates profile buttons with pixel SVG icon");
  assert.ok(hudSrc.includes('renderPixelIcon("anvil"'), "HUD gold guide uses pixel anvil icon");
  assert.ok(!html.includes('id="hud-plate-profile-btn"') || !html.includes('🪪 HỒ SƠ [C]'), "index.html removes raw Unicode ID card emoji from hero plate");
  assert.ok(!html.includes("🪪 Hồ sơ [C]"), "index.html removes raw Unicode ID card emoji from inventory profile button");

  // 4. Verify Expanded Layout & Zero-Obstruction Mobile CSS invariants
  const styleCss = fs.readFileSync(path.resolve("style.css"), "utf8");
  const hudCss = fs.readFileSync(path.resolve("src/ui/hudPreGameRedesign.css"), "utf8");

  assert.ok(styleCss.includes(".modal-xl { width: min(1160px"), "Desktop .modal-xl expanded to 1160px");
  assert.ok(
    styleCss.includes("position: fixed;") && styleCss.includes("#hud-layer .hud-gold-guide"),
    "Mobile #hud-gold-guide uses fixed overlay so it never clips inside .hud-top-left"
  );
  assert.ok(
    styleCss.includes("grid-template-columns: 162px 1fr;"),
    "Mobile Landscape Forge keeps side-by-side anvil canvas + scrollable controls"
  );

  // Mobile touch hides redundant PC combat slots inside #hud-bottom-bar
  for (const slotId of ["#slot-skill-e", "#slot-skill-q", "#slot-dash", "#slot-c1"]) {
    assert.ok(
      hudCss.includes(`body.is-mobile-touch #hud-layer ${slotId}`),
      `Mobile touch hides redundant bottom-bar PC slot ${slotId}`
    );
  }
  // Portrait mobile boss bar lifted out of center playfield and strictly below top plates (top: max(126px))
  assert.ok(!hudCss.includes("top: 288px;"), "Portrait mobile #hud-boss-bar no longer sits in center playfield at top: 288px");
  assert.ok(!hudCss.includes("top: max(82px"), "Portrait mobile #hud-boss-bar no longer overlaps .hud-top-left/.hud-top-right at 82px");
  assert.ok(!hudCss.includes("bottom: max(204px"), "Portrait mobile #hud-bottom-bar lowered from 204px");
  assert.ok(hudCss.includes("top: max(126px"), "Portrait mobile #hud-boss-bar cleanly anchored below top plates");
  assert.ok(hudCss.includes("bottom: max(152px"), "Portrait mobile #hud-bottom-bar cleanly anchored above thumb zones");
  assert.ok(
    hudCss.includes("body.is-mobile-touch.mobile-menu-open #hud-layer #hud-toolbar"),
    "Mobile ☰ drawer uses #hud-toolbar ID specificity to override collapsed state"
  );
  assert.ok(
    hudCss.includes("body.has-boss-bar #hud-layer #hud-objective-guide"),
    "Mobile #hud-objective-guide is suppressed while Boss Bar / Co-op activity banner is visible"
  );

  // Zero backdrop-filter rule preserved in v4.4.5 CSS sections
  const v445StyleSection = styleCss.slice(styleCss.indexOf("v4.4.5:"));
  const v445HudSection = hudCss.slice(hudCss.indexOf("v4.4.5:"));
  assert.ok(!v445StyleSection.includes("backdrop-filter"), "Zero backdrop-filter in v4.4.5 style.css rules");
  assert.ok(!v445HudSection.includes("backdrop-filter"), "Zero backdrop-filter in v4.4.5 hudPreGameRedesign.css rules");

  // Even integer font-size >= 12px check in v4.4.5 CSS sections
  for (const [label, chunk] of [
    ["style.css v4.4.5", v445StyleSection],
    ["hudPreGameRedesign.css v4.4.5", v445HudSection],
  ]) {
    for (const m of chunk.matchAll(/font-size:\s*(\d+)px/g)) {
      const px = Number(m[1]);
      assert.ok(px >= 12 && px % 2 === 0, `${label} font-size ${px}px must be even integer >= 12px`);
    }
  }

  return "PASS · Suite 51: v4.4.5 Pixel-Icon Forge Animation, Expanded Layout & Zero-Obstruction Mobile HUD";
}
