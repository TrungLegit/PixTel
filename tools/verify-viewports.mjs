import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Users/ADMIN/AppData/Local/npm-cache/_npx/e41f203b7505f1fb/node_modules/playwright"
);

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:5173";
const SHOT_DIR =
  process.env.VERIFY_SHOT_DIR ||
  "C:/Users/ADMIN/.gemini/antigravity/brain/c5839953-c874-4bbb-ac99-44cd06d9e322/verify-viewports";
const CHROME_PATH =
  "C:\\Users\\ADMIN\\AppData\\Local\\ms-playwright\\chromium-1223\\chrome-win64\\chrome.exe";

fs.mkdirSync(SHOT_DIR, { recursive: true });

const VIEWPORTS = [
  { name: "desktop_1920x1080", width: 1920, height: 1080, hasTouch: false, isMobile: false },
  { name: "laptop_1280x720", width: 1280, height: 720, hasTouch: false, isMobile: false },
  { name: "mobile_landscape_844x390", width: 844, height: 390, hasTouch: true, isMobile: true },
  { name: "mobile_portrait_390x844", width: 390, height: 844, hasTouch: true, isMobile: true },
];

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function auditCommon(page, label) {
  return page.evaluate((lbl) => {
    const issues = [];
    const sw = document.documentElement.scrollWidth;
    const iw = window.innerWidth;
    if (sw > iw + 2) {
      issues.push(`${lbl}: horizontal overflow scrollWidth=${sw} > innerWidth=${iw}`);
    }

    // Verify zero backdrop-filter on visible elements
    const allEls = document.querySelectorAll("*");
    for (const el of allEls) {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const bf = style.backdropFilter || style.webkitBackdropFilter || "none";
      if (bf !== "none" && bf !== "") {
        issues.push(`${lbl}: unexpected backdrop-filter '${bf}' on ${el.tagName}#${el.id}.${el.className}`);
        break;
      }
    }

    // Verify pixelated image-rendering on visible canvases
    const canvases = document.querySelectorAll("canvas");
    for (const cv of canvases) {
      const rect = cv.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const ir = getComputedStyle(cv).imageRendering;
      if (ir !== "pixelated" && ir !== "crisp-edges" && ir !== "-webkit-optimize-contrast") {
        issues.push(`${lbl}: canvas #${cv.id} image-rendering='${ir}' (expected pixelated/crisp-edges)`);
      }
    }

    return {
      inputMode: document.documentElement.dataset.inputMode || "",
      viewportTier: document.documentElement.dataset.viewportTier || "",
      scrollWidth: sw,
      innerWidth: iw,
      issues,
    };
  }, label);
}

async function auditTouchTargets(page, containerSelector, label) {
  return page.evaluate(
    ({ sel, lbl }) => {
      const root = document.querySelector(sel);
      if (!root) return { checked: 0, tiny: [`${lbl}: missing container ${sel}`] };
      const tiny = [];
      let checked = 0;
      const nodes = root.querySelectorAll(
        'button, [role="button"], input:not([type="hidden"]), select, [data-touch-target], .bag-cell:not(.empty), .pd-slot, .ob-skill-well, .hud-collapse-toggle'
      );
      for (const el of nodes) {
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") continue;
        // Skip elements inside a hidden ancestor
        if (el.closest(".hidden")) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        checked++;
        // Check ::after expanded hit box if element has one
        const after = getComputedStyle(el, "::after");
        let effW = rect.width;
        let effH = rect.height;
        if (after && after.content && after.content !== "none") {
          const aw = parseFloat(after.minWidth || after.width || "0") || 0;
          const ah = parseFloat(after.minHeight || after.height || "0") || 0;
          effW = Math.max(effW, aw);
          effH = Math.max(effH, ah);
        }
        if (effW < 43.5 || effH < 43.5) {
          tiny.push(
            `${lbl}: tiny touch target ${el.tagName}#${el.id || ""}.${String(el.className).replace(/\s+/g, ".")} (${Math.round(effW)}x${Math.round(effH)})`
          );
        }
      }
      return { checked, tiny };
    },
    { sel: containerSelector, lbl: label }
  );
}

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME_PATH,
});

const report = [];
let hasFailure = false;

try {
  for (const vp of VIEWPORTS) {
    console.log(`\n=== VERIFYING VIEWPORT: ${vp.name} (${vp.width}x${vp.height}, touch=${vp.hasTouch}) ===`);
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      hasTouch: vp.hasTouch,
      isMobile: vp.isMobile,
      deviceScaleFactor: 1,
    });
    const page = await ctx.newPage();
    const pageErrors = [];
    const consoleErrors = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const txt = msg.text();
        if (!txt.includes("ERR_CONNECTION_REFUSED") && !txt.includes("Failed to load resource")) {
          consoleErrors.push(txt);
        }
      }
    });

    const vpResult = {
      viewport: vp.name,
      checks: {},
      screenshots: [],
      issues: [],
    };

    try {
      await page.goto(`${BASE_URL}/?nc=${Date.now()}`, { waitUntil: "networkidle" });
      await page.waitForSelector("#screen-login:not(.hidden)", { timeout: 10000 });
      await page.waitForTimeout(300);

      // 1. LOGIN SCREEN
      const loginCommon = await auditCommon(page, `${vp.name}:login`);
      vpResult.issues.push(...loginCommon.issues);
      if (vp.hasTouch) {
        const loginTouch = await auditTouchTargets(page, "#screen-login", `${vp.name}:login`);
        vpResult.issues.push(...loginTouch.tiny);
      }
      const loginShot = path.join(SHOT_DIR, `01_login_${vp.name}.png`);
      await page.screenshot({ path: loginShot });
      vpResult.screenshots.push(loginShot);
      vpResult.checks.login = {
        inputMode: loginCommon.inputMode,
        tier: loginCommon.viewportTier,
        overflow: loginCommon.scrollWidth > loginCommon.innerWidth + 2,
      };

      // 2. LOAD MAP SCREEN (test contextual PC vs Mobile Mẹo tip!)
      await page.evaluate(() => {
        window.__pixtelShowLoading?.(67, "ĐỒNG CỎ XÁM — LV 1–5");
      });
      await page.waitForSelector("#screen-loading:not(.hidden)", { timeout: 4000 });
      await page.waitForTimeout(250);
      const loadTip = await page.textContent("#loading-tip-text");
      const loadBadge = await page.textContent("#loading-zone-badge");
      if (vp.hasTouch) {
        if (!loadTip || (!loadTip.includes("Chạm") && !loadTip.includes("chạm"))) {
          vpResult.issues.push(`${vp.name}:loading expected mobile touch tip, got "${loadTip}"`);
        }
      } else {
        if (!loadTip || !loadTip.includes("[F]")) {
          vpResult.issues.push(`${vp.name}:loading expected PC [F] tip, got "${loadTip}"`);
        }
      }
      const loadCommon = await auditCommon(page, `${vp.name}:loading`);
      vpResult.issues.push(...loadCommon.issues);
      const loadShot = path.join(SHOT_DIR, `02_loading_${vp.name}.png`);
      await page.screenshot({ path: loadShot });
      vpResult.screenshots.push(loadShot);
      vpResult.checks.loading = { badge: loadBadge?.trim(), tip: loadTip?.trim() };

      // Hide loading overlay before clicking Play
      await page.evaluate(() => {
        document.getElementById("screen-loading")?.classList.add("hidden");
      });

      // 3. CLASS SELECT (including 5th class & skill popover)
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
      await page.waitForSelector("#screen-class-select:not(.hidden)", { timeout: 10000 });
      await page.waitForTimeout(400);

      // Select 5th class Xạ Thủ Tinh Linh
      const rangerCard = page.locator('.ob-class-card[data-class-id="chroma_ranger"]');
      await rangerCard.scrollIntoViewIfNeeded().catch(() => {});
      await rangerCard.click();
      await page.waitForTimeout(250);

      // Check skill tooltip (hover on PC, tap on Mobile)
      const skillBtn = page.locator('#create-skill-icons-row [data-skill-slot="e"]');
      if (vp.hasTouch) {
        await skillBtn.tap();
      } else {
        await skillBtn.hover();
      }
      await page.waitForTimeout(220);
      const skillPopoverVisible = await page.evaluate(() => {
        const pop = document.getElementById("create-skill-popover");
        if (!pop || pop.classList.contains("hidden")) return false;
        const r = pop.getBoundingClientRect();
        return r.width > 20 && r.height > 20;
      });
      if (!skillPopoverVisible) {
        vpResult.issues.push(`${vp.name}:class_select #create-skill-popover did not open on skill [E] hover/tap`);
      }

      const csCommon = await auditCommon(page, `${vp.name}:class_select`);
      vpResult.issues.push(...csCommon.issues);
      if (vp.hasTouch) {
        const csTouch = await auditTouchTargets(page, "#screen-class-select", `${vp.name}:class_select`);
        vpResult.issues.push(...csTouch.tiny);
      }
      const csShot = path.join(SHOT_DIR, `03_class_select_${vp.name}.png`);
      await page.screenshot({ path: csShot });
      vpResult.screenshots.push(csShot);
      vpResult.checks.classSelect = {
        skillPopoverVisible,
        selectedClass: await page.textContent("#create-cls-vn"),
      };

      // Close popover so CTA is unobstructed
      if (vp.hasTouch) {
        await page.click("#create-skill-popover .ob-skill-pop-close").catch(() => {});
      } else {
        await page.mouse.move(10, 10);
      }

      // 4. ENTER GAME & VERIFY HUD + MOBILE TOGGLES + HOTKEYS
      const curName = await page.inputValue("#create-name-input").catch(() => "");
      if (!curName || curName.trim().length < 2) {
        await page.fill("#create-name-input", "Hòa Bình");
      }
      await page.waitForSelector("#btn-create-confirm:not([disabled])", { timeout: 6000 });
      await page.click("#btn-create-confirm");
      const confirmOpen = await page
        .waitForSelector("#modal-confirm-dialog:not(.hidden)", { timeout: 1500 })
        .then(() => true)
        .catch(() => false);
      if (confirmOpen) await page.click("#btn-confirm-yes");
      const cutOpen = await page
        .waitForSelector("#modal-cutscene:not(.hidden)", { timeout: 4000 })
        .then(() => true)
        .catch(() => false);
      if (cutOpen) {
        await page.click("#btn-cutscene-skip");
        await page.waitForSelector("#modal-cutscene", { state: "hidden", timeout: 4000 }).catch(() => {});
      }
      await page.waitForSelector("#hud-layer:not(.hidden)", { timeout: 8000 });

      // Seed party, buffs & rich inventory for testing tooltips, deltas & equip
      await page.evaluate(() => {
        const g = window.__pixtel;
        if (!g) return;
        g.player.hp = 68;
        g.player.maxHp = 100;
        g.player.stamina = 75;
        g.player.maxStamina = 100;
        g.player.xp = 45;
        g.player.xpNext = 90;
        g.inv.addItem("wpn_meadow_edge", 1, 0);
        g.inv.addItem("wpn_prism_greatsword", 1, 5);
        g.inv.addItem("wpn_chroma_sovereign", 1, 8);
        g.inv.addItem("wpn_arcana_wand", 1, 2); // wrong class item for shake test
        g.inv.addItem("arm_meadow_mail", 1, 2);
        g.inv.addItem("pot_hp", 8, 0);
        // Switch player back to prism_knight temporarily OR equip ranger bow? Wait: let's add ranger bows too!
        g.inv.addItem("wpn_meadow_shortbow", 1, 0);
        g.inv.addItem("wpn_prism_wind_bow", 1, 4);
        const bow1 = g.inv.bag.find((it) => it.defId === "wpn_meadow_shortbow");
        if (bow1 && !g.inv.equipment.weapon) g.inv.equipFromBag(bow1.uid, g.player.classId);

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
        g.coop.status = "connected";
        g.coop.roomCode = "QA99";
        g.remotePlayers.set("p1", {
          renderX: g.player.x + 30,
          renderY: g.player.y + 10,
          cachedEquip: {},
          equipSig: "",
          snap: makeSnap("p1", "FALCON", "chroma_mage", 92, 110, 4, 30, 10),
        });
        g.remotePlayers.set("p2", {
          renderX: g.player.x - 30,
          renderY: g.player.y + 20,
          cachedEquip: {},
          equipSig: "",
          snap: makeSnap("p2", "MINH", "bit_rogue", 105, 120, 4, -30, 20),
        });
        g.refreshHud();
      });
      await page.waitForTimeout(300);

      const hudCommon = await auditCommon(page, `${vp.name}:hud`);
      vpResult.issues.push(...hudCommon.issues);

      // Verify keycaps visibility & mobile toggles
      const hudStats = await page.evaluate((isMob) => {
        const keycaps = Array.from(
          document.querySelectorAll("#hud-layer .key-cap, #hud-layer .pixel-keycap, #hud-layer .pc-keybind-hint")
        );
        const visibleKeycaps = keycaps.filter((el) => {
          if (el.closest(".hidden")) return false;
          const cs = getComputedStyle(el);
          if (cs.display === "none" || cs.visibility === "hidden") return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        });
        const bodyMob = document.body.classList.contains("is-mobile-touch");
        const touchVisible = !document.getElementById("mobile-touch-layer")?.classList.contains("hidden");
        const partyBtn = document.getElementById("hud-party-collapse-btn");
        const questBtn = document.getElementById("hud-quest-collapse-btn");
        return {
          bodyMob,
          touchVisible,
          visibleKeycapCount: visibleKeycaps.length,
          hasPartyToggle: Boolean(partyBtn),
          hasQuestToggle: Boolean(questBtn),
          partyExpanded: partyBtn?.getAttribute("aria-expanded") ?? null,
          questExpanded: questBtn?.getAttribute("aria-expanded") ?? null,
        };
      }, vp.hasTouch);

      if (vp.hasTouch) {
        if (!hudStats.bodyMob || !hudStats.touchVisible) {
          vpResult.issues.push(`${vp.name}:hud mobile touch layer not active (bodyMob=${hudStats.bodyMob}, touchVisible=${hudStats.touchVisible})`);
        }
        if (hudStats.visibleKeycapCount > 0) {
          vpResult.issues.push(`${vp.name}:hud expected 0 visible PC keycaps on mobile, found ${hudStats.visibleKeycapCount}`);
        }
        if (!hudStats.hasPartyToggle || !hudStats.hasQuestToggle) {
          vpResult.issues.push(`${vp.name}:hud missing collapsible toggles (party=${hudStats.hasPartyToggle}, quest=${hudStats.hasQuestToggle})`);
        }
        // Test toggling Party & Quest trackers
        if (hudStats.hasPartyToggle) {
          await page.click("#hud-party-collapse-btn");
          await page.waitForTimeout(100);
          const afterParty = await page.getAttribute("#hud-party-collapse-btn", "aria-expanded");
          if (afterParty === hudStats.partyExpanded) {
            vpResult.issues.push(`${vp.name}:hud #hud-party-collapse-btn did not toggle aria-expanded`);
          }
          await page.click("#hud-party-collapse-btn"); // restore
        }
        if (hudStats.hasQuestToggle) {
          await page.click("#hud-quest-collapse-btn");
          await page.waitForTimeout(100);
          const afterQuest = await page.getAttribute("#hud-quest-collapse-btn", "aria-expanded");
          if (afterQuest === hudStats.questExpanded) {
            vpResult.issues.push(`${vp.name}:hud #hud-quest-collapse-btn did not toggle aria-expanded`);
          }
          await page.click("#hud-quest-collapse-btn"); // restore
        }
        const hudTouch = await auditTouchTargets(page, "#hud-layer", `${vp.name}:hud`);
        const padTouch = await auditTouchTargets(page, "#mobile-touch-layer", `${vp.name}:touchpad`);
        vpResult.issues.push(...hudTouch.tiny, ...padTouch.tiny);
      } else {
        if (hudStats.visibleKeycapCount === 0) {
          vpResult.issues.push(`${vp.name}:hud expected PC keycap badges visible on desktop`);
        }
      }

      const hudShot = path.join(SHOT_DIR, `04_hud_${vp.name}.png`);
      await page.screenshot({ path: hudShot });
      vpResult.screenshots.push(hudShot);
      vpResult.checks.hud = hudStats;

      // 5. INVENTORY UX
      if (vp.hasTouch) {
        await page.tap("#slot-bag");
      } else {
        await page.keyboard.press("KeyI");
      }
      await page.waitForSelector("#modal-inventory:not(.hidden)", { timeout: 4000 });
      await page.waitForTimeout(250);

      if (!vp.hasTouch) {
        // Test hover tooltip edge clamp & stat deltas
        const upgradeCell = page.locator('#inv-bag-grid .bag-cell[data-def-id="wpn_prism_wind_bow"], #inv-bag-grid .bag-cell:has(.bag-up-badge)').first();
        const targetCell = (await upgradeCell.count()) > 0 ? upgradeCell : page.locator("#inv-bag-grid .bag-cell:not(.empty)").first();
        const box = await targetCell.boundingBox();
        if (box) {
          await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
          await page.waitForTimeout(250);
        }
        const ttCheck = await page.evaluate(() => {
          const tt = document.getElementById("item-review-tooltip");
          if (!tt || tt.classList.contains("hidden")) return { visible: false };
          const r = tt.getBoundingClientRect();
          const txt = tt.textContent || "";
          const hasDelta = txt.includes("▲") || txt.includes("▼") || tt.querySelector(".delta-pos, .delta-neg, .review-delta-pos, .review-delta-neg") !== null;
          const clamped = r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1;
          return { visible: true, clamped, hasDelta, rect: { l: r.left, t: r.top, r: r.right, b: r.bottom } };
        });
        if (!ttCheck.visible || !ttCheck.clamped) {
          vpResult.issues.push(`${vp.name}:inventory tooltip check failed: ${JSON.stringify(ttCheck)}`);
        }
        const invShot = path.join(SHOT_DIR, `05_inventory_${vp.name}.png`);
        await page.screenshot({ path: invShot });
        vpResult.screenshots.push(invShot);

        // Test right-click equip (on the hovered upgrade item — weapon or armor!)
        const beforeEquipSig = await page.evaluate(() => JSON.stringify(window.__pixtel?.inv?.equipment ?? {}));
        if (box) {
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: "right" });
          await page.waitForTimeout(240);
        }
        const afterEquipSig = await page.evaluate(() => JSON.stringify(window.__pixtel?.inv?.equipment ?? {}));
        if (beforeEquipSig === afterEquipSig) {
          vpResult.issues.push(`${vp.name}:inventory right-click did not change equipped gear`);
        }
        vpResult.checks.inventory = { tooltip: ttCheck, rightClickEquipped: beforeEquipSig !== afterEquipSig };

        await page.keyboard.press("Escape");
        await page.waitForSelector("#modal-inventory", { state: "hidden", timeout: 3000 });
      } else {
        // Mobile: check hidden [I] badge, tap bag item for bottom sheet
        const invMobMeta = await page.evaluate(() => {
          const closeTxt = document.getElementById("btn-close-inventory-bottom")?.innerText?.trim() || "";
          return { closeTxt, hasIKeycap: closeTxt.includes("[I]") };
        });
        const invShot = path.join(SHOT_DIR, `05_inventory_${vp.name}.png`);
        await page.screenshot({ path: invShot });
        vpResult.screenshots.push(invShot);

        const firstCell = page.locator("#inv-bag-grid .bag-cell:not(.empty)").first();
        await firstCell.tap();
        await page.waitForTimeout(260);
        const sheetCheck = await page.evaluate(() => {
          const sheet = document.querySelector("#inv-mobile-sheet:not(.hidden), .inv-mobile-sheet:not(.hidden)");
          if (!sheet) return { visible: false };
          const btns = Array.from(sheet.querySelectorAll("button")).filter((b) => {
            const r = b.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          });
          const minH = btns.reduce((m, b) => Math.min(m, b.getBoundingClientRect().height), 999);
          return { visible: true, btnCount: btns.length, minBtnHeight: Math.round(minH) };
        });
        if (!sheetCheck.visible || sheetCheck.minBtnHeight < 43) {
          vpResult.issues.push(`${vp.name}:inventory mobile bottom sheet failed: ${JSON.stringify(sheetCheck)}`);
        }
        const sheetShot = path.join(SHOT_DIR, `05b_inventory_sheet_${vp.name}.png`);
        await page.screenshot({ path: sheetShot });
        vpResult.screenshots.push(sheetShot);
        vpResult.checks.inventory = { ...invMobMeta, sheetCheck };

        await page.click("#inv-sheet-close, .inv-sheet-close-btn").catch(() => {});
        await page.waitForTimeout(150);
        await page.click("#btn-close-inventory-bottom, #btn-close-inventory").catch(() => {});
        await page.waitForSelector("#modal-inventory", { state: "hidden", timeout: 4000 });
      }

      // 6. QUEST DIALOGUE
      await page.evaluate(() => {
        window.__pixtel?.setModal("dialogue", { npcId: "npc_elder" });
      });
      await page.waitForSelector("#modal-dialogue:not(.hidden)", { timeout: 4000 });
      await page.waitForTimeout(160);
      await page.click("#dialogue-speech-box").catch(() => {});
      await page.waitForTimeout(200);
      const qCommon = await auditCommon(page, `${vp.name}:quest`);
      vpResult.issues.push(...qCommon.issues);
      const questShot = path.join(SHOT_DIR, `06_quest_${vp.name}.png`);
      await page.screenshot({ path: questShot });
      vpResult.screenshots.push(questShot);
      if (vp.hasTouch) {
        await page.click("#btn-close-dialogue");
      } else {
        await page.keyboard.press("Escape");
      }
      await page.waitForSelector("#modal-dialogue", { state: "hidden", timeout: 3000 });

      // 7. WORLD MAP 2-PANEL SIDEBAR + PAN/ZOOM
      if (vp.hasTouch) {
        await page.click("#hud-minimap-wrap").catch(async () => {
          await page.evaluate(() => window.__pixtel?.setModal("world_map"));
        });
      } else {
        await page.keyboard.press("KeyM");
      }
      await page.waitForSelector("#modal-world-map:not(.hidden)", { timeout: 4000 });
      await page.waitForTimeout(240);

      // Select Đồng Cỏ Xám region & test zoom
      await page.click('#wmap-region-labels [data-wmap-region="meadow"]').catch(() => {});
      await page.waitForTimeout(220);
      await page.click('[data-wmap-zoom="in"]').catch(() => {});
      await page.waitForTimeout(200);
      const wmapInfo = await page.evaluate(() => {
        const sb = document.getElementById("wmap-sidebar");
        const box = document.querySelector("#modal-world-map .wmap-mockup-box");
        const panLayer = document.querySelector("#wmap-parchment-stage .wmap-pan-layer") || document.getElementById("world-map-canvas");
        const closeTxt = document.getElementById("btn-close-map-sidebar")?.innerText?.trim() || document.getElementById("btn-close-map")?.innerText?.trim() || "";
        const zoomBadge = document.querySelector("#modal-world-map .wmap-zoom-reset")?.textContent?.trim() || "";
        return {
          sidebarVisible: Boolean(sb && sb.textContent && sb.textContent.trim().length > 10),
          sidebarOpenClass: box?.classList.contains("is-sidebar-open") ?? false,
          sidebarTitle: sb?.querySelector("h2, h3, .wmap-sb-title")?.textContent?.trim() || "",
          panTransform: panLayer ? getComputedStyle(panLayer).transform : "none",
          zoomBadge,
          closeTxt,
        };
      });
      if (!wmapInfo.sidebarVisible || (wmapInfo.panTransform === "none" && !wmapInfo.zoomBadge.includes("1.4"))) {
        vpResult.issues.push(`${vp.name}:worldmap check unexpected: ${JSON.stringify(wmapInfo)}`);
      }
      const wmapCommon = await auditCommon(page, `${vp.name}:worldmap`);
      vpResult.issues.push(...wmapCommon.issues);
      const wmapShot = path.join(SHOT_DIR, `07_worldmap_${vp.name}.png`);
      await page.screenshot({ path: wmapShot });
      vpResult.screenshots.push(wmapShot);
      vpResult.checks.worldMap = wmapInfo;

      if (!vp.hasTouch) {
        await page.keyboard.press("Escape");
        await page.waitForSelector("#modal-world-map", { state: "hidden", timeout: 3000 });
      }
    } finally {
      await ctx.close();
    }

    if (pageErrors.length > 0 || consoleErrors.length > 0) {
      vpResult.issues.push(`Runtime errors: page=${JSON.stringify(pageErrors)}, console=${JSON.stringify(consoleErrors)}`);
    }
    if (vpResult.issues.length > 0) hasFailure = true;
    report.push(vpResult);
  }
} finally {
  await browser.close();
}

console.log("\n=== PIXTEL 4-VIEWPORT QA REPORT ===");
console.log(JSON.stringify(report, null, 2));
if (hasFailure) {
  console.error("FAIL: Viewport verification detected issues above.");
  process.exitCode = 1;
} else {
  console.log("PASS: All 4 viewports verified cleanly with 0 issues!");
}
