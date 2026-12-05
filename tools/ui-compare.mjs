import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Users/ADMIN/AppData/Local/npm-cache/_npx/e41f203b7505f1fb/node_modules/playwright"
);

const ROOT = process.cwd();
const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:5173";
const OUT_DIR =
  "C:/Users/ADMIN/.gemini/antigravity/brain/c00cccb2-8246-4434-9cc9-7a258e45c360/ui-hd-final";
const BASELINE_JSON = path.join(ROOT, "tools", "round1_baseline.json");

const rawArgs = process.argv.slice(2);
const enforce = rawArgs.includes("--enforce");
const targetArg = rawArgs.find((a) => !a.startsWith("--")) || "all";
const TARGETS = targetArg.split(",").map((s) => s.trim()).filter(Boolean);
const want = (k) => TARGETS.includes("all") || TARGETS.includes(k);

fs.mkdirSync(OUT_DIR, { recursive: true });

const SCREENS = [
  { key: "login", id: "1_login", ref: "docs/ui-reference/1_login.png" },
  { key: "loading", id: "2_loading", ref: "docs/ui-reference/2_load_map.png" },
  { key: "class_select", id: "3_class_select", ref: "docs/ui-reference/3_chon_nhan_vat.png" },
  { key: "hud", id: "4_hud", ref: "docs/ui-reference/4_hud.png" },
  { key: "inventory", id: "5_inventory", ref: "docs/ui-reference/5_kho_do.png" },
  { key: "quest", id: "6_quest", ref: "docs/ui-reference/6_nhiem_vu.png" },
  { key: "world_map", id: "8_world_map", ref: "docs/ui-reference/8_ban_do.png" },
];

// Copy all 7 HD reference PNGs into OUT_DIR as ref_*.png
for (const s of SCREENS) {
  const srcRef = path.join(ROOT, s.ref);
  const dstRef = path.join(OUT_DIR, `ref_${s.id}.png`);
  if (fs.existsSync(srcRef)) {
    fs.copyFileSync(srcRef, dstRef);
  }
}

function evalSsim(refRel, actualAbs, diffAbs, screenId) {
  const out = execFileSync(
    "python",
    [
      path.join(ROOT, "tools", "ssim_eval.py"),
      "--ref",
      path.join(ROOT, refRel),
      "--actual",
      actualAbs,
      "--diff",
      diffAbs,
      "--screen",
      screenId,
    ],
    { encoding: "utf8" }
  ).trim();
  return JSON.parse(out);
}

let round1Scores = {};
if (fs.existsSync(BASELINE_JSON)) {
  round1Scores = JSON.parse(fs.readFileSync(BASELINE_JSON, "utf8"));
}

const browser = await chromium.launch({
  headless: true,
  executablePath:
    "C:\\Users\\ADMIN\\AppData\\Local\\ms-playwright\\chromium-1223\\chrome-win64\\chrome.exe",
});

const results = [];
const pageErrors = [];
const consoleErrors = [];

try {
  const ctx = await browser.newContext({
    viewport: { width: 1024, height: 571 },
    deviceScaleFactor: 1,
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => pageErrors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const txt = msg.text();
      if (!txt.includes("ERR_CONNECTION_REFUSED") && !txt.includes("Failed to load resource")) {
        consoleErrors.push(txt);
      }
    }
  });

  async function gotoFresh(w, h) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${BASE_URL}/?nc=${Date.now()}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(350);
  }

  async function enterClassSelect() {
    const already = await page.evaluate(
      () => !document.getElementById("screen-class-select")?.classList.contains("hidden")
    );
    if (already) return;
    await page.click("#btn-login-play");
    await page.waitForTimeout(250);
    const authOpen = await page.evaluate(
      () => !document.getElementById("modal-auth")?.classList.contains("hidden")
    );
    if (authOpen) {
      await page.click("#tab-auth-guest");
      await page.waitForTimeout(120);
      await page.click("#btn-auth-guest-submit");
    }
    await page.waitForSelector("#screen-class-select:not(.hidden)", { timeout: 12000 });
    await page.waitForTimeout(450);
  }

  async function enterWorldAndSeed() {
    await enterClassSelect();
    const nameVal = await page.inputValue("#create-name-input").catch(() => "");
    if (!nameVal || nameVal.trim().length < 2) {
      await page.fill("#create-name-input", "TrungLegit");
    }
    await page.waitForSelector("#btn-create-confirm:not([disabled])", { timeout: 6000 });
    await page.click("#btn-create-confirm");
    const confirmVisible = await page
      .waitForSelector("#modal-confirm-dialog:not(.hidden)", { timeout: 1500 })
      .then(() => true)
      .catch(() => false);
    if (confirmVisible) await page.click("#btn-confirm-yes");

    const cutVisible = await page
      .waitForSelector("#modal-cutscene:not(.hidden)", { timeout: 4000 })
      .then(() => true)
      .catch(() => false);
    if (cutVisible) {
      await page.click("#btn-cutscene-skip");
      await page.waitForSelector("#modal-cutscene", { state: "hidden", timeout: 4000 }).catch(() => {});
    }
    await page.waitForSelector("#hud-layer:not(.hidden)", { timeout: 8000 });
    await page.evaluate(() => {
      const g = window.__pixtel;
      if (!g) return;
      g.tutorialActive = false;
      g.player.hp = 100;
      g.player.maxHp = 100;
      g.player.stamina = 100;
      g.player.maxStamina = 100;
      g.player.xp = 55;
      g.player.xpNext = 90;
      if (g.inv.bag.length < 18) {
        g.inv.addItem("wpn_meadow_edge", 1, 3);
        g.inv.addItem("arm_meadow_mail", 1, 2);
        g.inv.addItem("helm_starter", 1, 0);
        g.inv.addItem("boot_wind_strider", 1, 1);
        g.inv.addItem("pot_hp", 10, 0);
        g.inv.addItem("pot_stamina_minor", 10, 0);
        g.inv.addItem("pot_might_brew", 10, 0);
        g.inv.addItem("pot_aegis_flask", 5, 0);
        g.inv.addItem("mat_iron_ore", 12, 0);
        g.inv.addItem("mat_prism_shard", 15, 0);
        g.inv.addItem("mat_glitch_core", 10, 0);
        g.inv.addItem("mat_quartz_shard", 8, 0);
        const wpn = g.inv.bag.find((it) => it.defId === "wpn_meadow_edge");
        if (wpn && !g.inv.equipment.weapon) g.inv.equipFromBag(wpn.uid, "prism_knight");
        const helm = g.inv.bag.find((it) => it.defId === "helm_starter");
        if (helm && !g.inv.equipment.helmet) g.inv.equipFromBag(helm.uid, "prism_knight");
      }
      g.refreshHud();
    });
    await page.waitForTimeout(250);
  }

  // 1. Login (1024x571 HD)
  if (want("login")) {
    await gotoFresh(1024, 571);
    await page.waitForSelector("#screen-login:not(.hidden)", { timeout: 10000 });
    await page.waitForTimeout(250);
    const shot = path.join(OUT_DIR, "shot_1_login.png");
    const diff = path.join(OUT_DIR, "diff_1_login.png");
    await page.screenshot({ path: shot });
    results.push(evalSsim("docs/ui-reference/1_login.png", shot, diff, "1_login"));
  }

  // 2. Loading (1024x571 HD)
  if (want("loading")) {
    await gotoFresh(1024, 571);
    await page.evaluate(() => {
      if (typeof window.__pixtelShowLoading === "function") {
        window.__pixtelShowLoading(
          67,
          "ĐỒNG CỎ XÁM — LV 1–5",
          "Mẹo: Nhấn [F] để tương tác với Trụ Sắc Màu..."
        );
      }
    });
    await page.waitForTimeout(250);
    const shot = path.join(OUT_DIR, "shot_2_loading.png");
    const diff = path.join(OUT_DIR, "diff_2_loading.png");
    await page.screenshot({ path: shot });
    results.push(evalSsim("docs/ui-reference/2_load_map.png", shot, diff, "2_loading"));
  }

  // 3. Class Select (1024x571 HD)
  if (want("class_select")) {
    await gotoFresh(1024, 571);
    await enterClassSelect();
    const shot = path.join(OUT_DIR, "shot_3_class_select.png");
    const diff = path.join(OUT_DIR, "diff_3_class_select.png");
    await page.screenshot({ path: shot });
    results.push(evalSsim("docs/ui-reference/3_chon_nhan_vat.png", shot, diff, "3_class_select"));
  }

  const needWorld = want("hud") || want("inventory") || want("quest") || want("world_map");
  if (needWorld) {
    await gotoFresh(1024, 571);
    await enterWorldAndSeed();

    // 4. HUD (1024x571 HD)
    if (want("hud")) {
      await page.evaluate(() => {
        const g = window.__pixtel;
        if (!g) return;
        g.player.atkBuffTime = 24;
        g.player.atkBuffPct = 0.3;
        g.player.aegisTime = 18;
        g.player.speedBuffTime = 15;
        g.player.chromaGustTime = 12;
        if (!g.coop.isConnected && g.remotePlayers.size === 0) {
          const makeSnap = (id, name, classId, hp, maxHp, level, dx, dy) => ({
            id,
            name,
            classId,
            hp,
            maxHp,
            level,
            x: g.player.x + dx,
            y: g.player.y + dy,
            vx: 0,
            vy: 0,
            facing: 1,
            facingDir: "down",
            animState: "idle",
            isHost: false,
            downed: false,
            mapId: g.currentMapId,
            equip: {},
          });
          g.__mockHudParty = true;
          g.coop.status = "connected";
          g.coop.roomCode = "PX16";
          g.remotePlayers.set("p1", {
            renderX: g.player.x + 40,
            renderY: g.player.y + 10,
            cachedEquip: {},
            equipSig: "",
            snap: makeSnap("p1", "FALCON", "chroma_mage", 92, 110, 4, 40, 10),
          });
          g.remotePlayers.set("p2", {
            renderX: g.player.x - 30,
            renderY: g.player.y + 20,
            cachedEquip: {},
            equipSig: "",
            snap: makeSnap("p2", "GIA_BAO", "bit_rogue", 105, 120, 4, -30, 20),
          });
          g.remotePlayers.set("p3", {
            renderX: g.player.x + 20,
            renderY: g.player.y - 35,
            cachedEquip: {},
            equipSig: "",
            snap: makeSnap("p3", "ANH_TU", "pixel_tinker", 88, 115, 3, 20, -35),
          });
        }
        g.refreshHud();
      });
      await page.waitForTimeout(220);
      const shot = path.join(OUT_DIR, "shot_4_hud.png");
      const diff = path.join(OUT_DIR, "diff_4_hud.png");
      await page.screenshot({ path: shot });
      results.push(evalSsim("docs/ui-reference/4_hud.png", shot, diff, "4_hud"));
      await page.evaluate(() => {
        const g = window.__pixtel;
        if (g && g.__mockHudParty) {
          g.coop.status = "disconnected";
          g.coop.roomCode = "";
          g.remotePlayers.clear();
          delete g.__mockHudParty;
          g.refreshHud();
        }
      });
    }

    if (want("inventory") || want("quest") || want("world_map")) {
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.waitForTimeout(180);
    }

    // 5. Inventory (1280x720 desktop modal + hover tooltip)
    if (want("inventory")) {
      await page.keyboard.press("KeyI");
      await page.waitForSelector("#modal-inventory:not(.hidden)", { timeout: 4000 });
      await page.waitForTimeout(220);
      const cells = await page.$$("#inv-bag-grid .bag-cell:not(.empty)");
      const cell = cells[1] ?? cells[0];
      if (cell) {
        const box = await cell.boundingBox();
        if (box) {
          await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
          await page.waitForTimeout(220);
        }
      }
      const box = await page.locator("#modal-inventory .inv-modal-box").boundingBox();
      const shot = path.join(OUT_DIR, "shot_5_inventory.png");
      const diff = path.join(OUT_DIR, "diff_5_inventory.png");
      await page.screenshot({ path: shot, clip: box ?? undefined });
      results.push(evalSsim("docs/ui-reference/5_kho_do.png", shot, diff, "5_inventory"));
      await page.keyboard.press("Escape");
      await page.waitForSelector("#modal-inventory", { state: "hidden", timeout: 3000 }).catch(() => {});
    }

    // 6. Quest Dialogue (1280x720 -> 1024x571 exact .dlg-mockup-box)
    if (want("quest")) {
      await page.evaluate(() => {
        const g = window.__pixtel;
        g?.setModal("dialogue", { npcId: "npc_elder" });
      });
      await page.waitForSelector("#modal-dialogue:not(.hidden)", { timeout: 4000 });
      await page.waitForTimeout(160);
      await page.click("#dialogue-speech-box").catch(() => {});
      await page.waitForTimeout(220);
      const box = await page.locator("#modal-dialogue .dlg-mockup-box").boundingBox();
      const shot = path.join(OUT_DIR, "shot_6_quest.png");
      const diff = path.join(OUT_DIR, "diff_6_quest.png");
      await page.screenshot({ path: shot, clip: box ?? undefined });
      results.push(evalSsim("docs/ui-reference/6_nhiem_vu.png", shot, diff, "6_quest"));
      await page.keyboard.press("Escape");
      await page.waitForSelector("#modal-dialogue", { state: "hidden", timeout: 3000 }).catch(() => {});
    }

    // 7. World Map 2-Panel (1280x720 -> 1024x571 exact .wmap-mockup-box with Phế Tích Vô Sắc sidebar)
    if (want("world_map")) {
      await page.keyboard.press("KeyM");
      await page.waitForSelector("#modal-world-map:not(.hidden)", { timeout: 4000 });
      await page.waitForTimeout(200);
      await page.click('#wmap-region-labels [data-wmap-region="ruins"]').catch(() => {});
      await page.waitForTimeout(240);
      const box = await page.locator("#modal-world-map .wmap-mockup-box").boundingBox();
      const shot = path.join(OUT_DIR, "shot_8_world_map.png");
      const diff = path.join(OUT_DIR, "diff_8_world_map.png");
      await page.screenshot({ path: shot, clip: box ?? undefined });
      results.push(evalSsim("docs/ui-reference/8_ban_do.png", shot, diff, "8_world_map"));
      await page.keyboard.press("Escape");
      await page.waitForSelector("#modal-world-map", { state: "hidden", timeout: 3000 }).catch(() => {});
    }
  }
} finally {
  await browser.close();
}

console.log("\n=== PIXTEL UI SSIM COMPARISON (HD 1024x571 FINAL) ===");
let belowThreshold = false;
for (const r of results) {
  const b = round1Scores[r.screen];
  const beforeStr = b ? `${b.uiSsim.toFixed(4)} (raw ${b.rawSsim.toFixed(4)})` : "n/a";
  const pass = r.uiSsim >= 0.85 ? "PASS" : "FAIL";
  if (r.uiSsim < 0.85) belowThreshold = true;
  console.log(
    `${r.screen.padEnd(15)} | Before UI-SSIM: ${beforeStr.padEnd(22)} | Now Raw: ${r.rawSsim.toFixed(4)} | Now UI-SSIM: ${r.uiSsim.toFixed(4)} (${r.uiSimPct.toFixed(2)}%) [${pass}]`
  );
}
console.log("Page errors:", pageErrors.length, pageErrors);
console.log("Console errors (non-API):", consoleErrors.length, consoleErrors);
if (enforce && belowThreshold) {
  console.error("ERROR: One or more screens are below the 0.85 UI-SSIM threshold.");
  process.exitCode = 1;
}
