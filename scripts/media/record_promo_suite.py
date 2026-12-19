#!/usr/bin/env python3
"""
PIXTEL v4.7.2 — Full Live 4-Beat Intro + 4-Player Co-op + Mobile Playwright Recording Suite.

Spawns real local Node WebSocket/REST server (dist-server/coopServer.mjs on PORT=8787)
and Vite dev server (127.0.0.1:5173), records the live 4-Beat 60fps Cinematic Intro,
connects 4 REAL browser players (1 Host + 3 Guests) plus a 5th Mobile Twin-Stick touch
player, choreographs all acts in 100% genuine in-engine real-time, and compiles:
  - 15 crisp screenshots in docs/media/*.png (including intro-boss-clash.png)
  - docs/media/intro-cinematic.mp4 & intro-cinematic.gif (4-Beat 60fps Intro)
  - docs/media/gameplay-demo.mp4 (1280x720, h264, aac, <= 11 MB)
  - marketing/videos/pixtel-trailer-youtube-16x9.mp4 (1280x720, h264, aac, <= 12 MB)
  - marketing/videos/pixtel-short-coop-puzzles-9x16.mp4 (720x1280, h264, aac, <= 12 MB)
  - marketing/videos/pixtel-short-community-vibe-9x16.mp4 (720x1280, h264, aac, <= 12 MB)
  - 5 palette-optimized 640x360 GIFs (gameplay-demo.gif, intro-cinematic.gif, 3 chapter GIFs)
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import time
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Optional

from PIL import Image
from playwright.sync_api import Browser, BrowserContext, CDPSession, Page, sync_playwright

REPO_ROOT = Path(__file__).resolve().parents[2]
DOCS_MEDIA = REPO_ROOT / "docs" / "media"
MKT_VIDEOS = REPO_ROOT / "marketing" / "videos"
SCRIPTS_MEDIA = REPO_ROOT / "scripts" / "media"

WS_PORT = 8787
VITE_PORT = 5173
BASE_URL = f"http://127.0.0.1:{VITE_PORT}"
API_URL = f"http://127.0.0.1:{WS_PORT}"
WS_URL = f"ws://127.0.0.1:{WS_PORT}"


def wait_port(host: str, port: int, timeout: float = 30.0) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            with socket.create_connection((host, port), timeout=1.0):
                return
        except OSError:
            time.sleep(0.2)
    raise TimeoutError(f"Timed out waiting for {host}:{port}")


def wait_http(url: str, timeout: float = 35.0) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.5) as resp:
                if resp.status < 500:
                    return
        except Exception:
            time.sleep(0.25)
    raise TimeoutError(f"Timed out waiting for HTTP {url}")


def start_servers() -> tuple[subprocess.Popen[bytes], subprocess.Popen[bytes]]:
    env_srv = os.environ.copy()
    env_srv["PORT"] = str(WS_PORT)
    env_srv["HOST"] = "127.0.0.1"
    srv = subprocess.Popen(
        ["node", "--max-old-space-size=384", "dist-server/coopServer.mjs"],
        cwd=str(REPO_ROOT),
        env=env_srv,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        start_new_session=True,
    )
    wait_port("127.0.0.1", WS_PORT, timeout=25.0)
    print(f"[server] coopServer listening on :{WS_PORT}")

    vite = subprocess.Popen(
        ["npx", "vite", "--host", "127.0.0.1", "--port", str(VITE_PORT), "--strictPort"],
        cwd=str(REPO_ROOT),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        start_new_session=True,
    )
    wait_http(f"{BASE_URL}/", timeout=35.0)
    print(f"[server] Vite dev server ready on :{VITE_PORT}")
    return srv, vite


@dataclass
class RecordedSegment:
    name: str
    frame_dir: Path
    frames: list[tuple[Path, float]]
    duration: float
    width: int
    height: int


class FrameRecorder:
    """Lossless ~25 FPS real-time wall-clock PNG frame recorder using CDP Page.startScreencast."""

    def __init__(self, page: Page, base_dir: Path) -> None:
        self.page = page
        self.base_dir = base_dir
        self.base_dir.mkdir(parents=True, exist_ok=True)
        self.cdp: CDPSession = page.context.new_cdp_session(page)

    def record(
        self,
        name: str,
        duration_sec: float,
        target_fps: float = 25.0,
        step_fn: Optional[Callable[[float], None]] = None,
        shot_at: Optional[tuple[float, Path]] = None,
    ) -> RecordedSegment:
        seg_dir = self.base_dir / name
        if seg_dir.exists():
            shutil.rmtree(seg_dir)
        seg_dir.mkdir(parents=True, exist_ok=True)

        frames: list[tuple[Path, float]] = []
        state = {"idx": 0, "shot_saved": False}

        def on_frame(ev: dict[str, Any]) -> None:
            idx = state["idx"]
            state["idx"] += 1
            fp = seg_dir / f"f_{idx:05d}.png"
            fp.write_bytes(base64.b64decode(ev["data"]))
            meta_ts = float(ev.get("metadata", {}).get("timestamp") or time.monotonic())
            frames.append((fp, meta_ts))
            try:
                self.cdp.send("Page.screencastFrameAck", {"sessionId": ev["sessionId"]})
            except Exception:
                pass

        self.cdp.on("Page.screencastFrame", on_frame)
        self.cdp.send("Page.startScreencast", {"format": "png", "everyNthFrame": 1})

        t0 = time.monotonic()
        try:
            while True:
                elapsed = time.monotonic() - t0
                if elapsed >= duration_sec and len(frames) >= 2:
                    break
                if step_fn is not None:
                    step_fn(elapsed)
                if shot_at and not state["shot_saved"] and elapsed >= shot_at[0] and frames:
                    state["shot_saved"] = True
                    shot_at[1].parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(frames[-1][0], shot_at[1])
                    print(f"[shot] {shot_at[1].relative_to(REPO_ROOT)}")
                self.page.wait_for_timeout(45)
        finally:
            try:
                self.cdp.send("Page.stopScreencast")
            except Exception:
                pass
            try:
                self.cdp.remove_listener("Page.screencastFrame", on_frame)
            except Exception:
                pass

        total_dur = max(0.2, time.monotonic() - t0)
        if not frames:
            snap_png(self.page, seg_dir / "f_00000.png")
            frames.append((seg_dir / "f_00000.png", time.monotonic()))
        if shot_at and not state["shot_saved"]:
            shot_at[1].parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(frames[-1][0], shot_at[1])
            print(f"[shot] {shot_at[1].relative_to(REPO_ROOT)}")

        eff_fps = len(frames) / total_dur
        print(f"[rec] {name}: {len(frames)} frames in {total_dur:.2f}s ({eff_fps:.1f} real fps)")

        with Image.open(frames[0][0]) as im:
            w, h = im.size
        return RecordedSegment(name=name, frame_dir=seg_dir, frames=frames, duration=total_dur, width=w, height=h)

    def close(self) -> None:
        try:
            self.cdp.detach()
        except Exception:
            pass


def write_concat_file(seg: RecordedSegment, out_txt: Path) -> None:
    lines: list[str] = []
    n = len(seg.frames)
    for i, (fp, ts) in enumerate(seg.frames):
        if i < n - 1:
            dt = max(0.016, min(0.25, seg.frames[i + 1][1] - ts))
        else:
            dt = 1.0 / 25.0
        lines.append(f"file '{fp.as_posix()}'")
        lines.append(f"duration {dt:.5f}")
    lines.append(f"file '{seg.frames[-1][0].as_posix()}'")
    out_txt.write_text("\n".join(lines) + "\n", encoding="utf-8")


def compile_segment_mp4(seg: RecordedSegment, out_mp4: Path, vf: str = "fps=30,format=yuv420p") -> None:
    concat_txt = seg.frame_dir / "concat.txt"
    write_concat_file(seg, concat_txt)
    cmd = [
        "ffmpeg", "-y",
        "-f", "concat", "-safe", "0", "-i", str(concat_txt),
        "-vf", vf,
        "-c:v", "libx264", "-preset", "medium", "-crf", "16",
        "-r", "30", "-pix_fmt", "yuv420p",
        str(out_mp4),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)


def snap_png(page: Page, out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cdp = page.context.new_cdp_session(page)
    try:
        res = cdp.send("Page.captureScreenshot", {"format": "png", "fromSurface": True})
        out_path.write_bytes(base64.b64decode(res["data"]))
    finally:
        try:
            cdp.detach()
        except Exception:
            pass


def capture_pregame_screens(browser: Browser, frames_root: Path) -> RecordedSegment:
    DOCS_MEDIA.mkdir(parents=True, exist_ok=True)
    print("[pregame] Recording live 4-Beat 60fps Cinematic Intro & capturing login / auth / character-create / class-select...")

    # 1. Record full live 7.6s 4-Beat 60fps Cinematic Intro (?cinema=1), capturing Beat 3 THE ERASER clash + Beat 4 -> Login!
    ctx = browser.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
    page = ctx.new_page()
    page.goto(f"{BASE_URL}/?cinema=1", wait_until="domcontentloaded")
    page.wait_for_selector("#screen-login:not(.hidden)", timeout=20000)
    intro_rec = FrameRecorder(page, frames_root)
    seg_intro = intro_rec.record(
        "act0_intro",
        duration_sec=7.8,
        target_fps=25.0,
        shot_at=(5.5, DOCS_MEDIA / "intro-boss-clash.png"),
    )
    intro_rec.close()
    skip_btn = page.locator("#btn-login-skip-intro")
    if skip_btn.is_visible():
        skip_btn.click()
    page.wait_for_timeout(600)
    snap_png(page, DOCS_MEDIA / "login-screen.png")
    print("[shot] docs/media/login-screen.png")

    # 2. Auth modal
    page.click("#btn-login-register")
    page.wait_for_selector("#modal-auth:not(.hidden)", timeout=10000)
    page.fill("#auth-inp-email", "minhprism16@gmail.com")
    page.fill("#auth-inp-username", "MinhPrism16")
    page.fill("#auth-inp-password", "PixTel2026!Secure")
    page.wait_for_timeout(350)
    snap_png(page, DOCS_MEDIA / "auth-modal.png")
    print("[shot] docs/media/auth-modal.png")

    # 3. 3-Region Character Creation with Chroma Ranger & [Q] VFX preview
    page.click("#tab-auth-guest")
    page.wait_for_selector("#btn-auth-guest-submit:visible", timeout=10000)
    page.click("#btn-auth-guest-submit")
    page.wait_for_selector("#create-char-shell:not(.hidden)", timeout=15000)
    page.wait_for_timeout(450)
    ranger_btn = page.locator('.ob-hex-btn[data-class-id="chroma_ranger"]')
    if ranger_btn.count() > 0:
        ranger_btn.click()
    page.fill("#create-name-input", "KhoaRanger")
    page.click("#btn-preview-q")
    page.wait_for_timeout(650)
    snap_png(page, DOCS_MEDIA / "character-create.png")
    print("[shot] docs/media/character-create.png")
    ctx.close()

    # 4. 5-Class Selection Showcase (?onboarding=0&cinema=1)
    ctx2 = browser.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
    p2 = ctx2.new_page()
    p2.goto(f"{BASE_URL}/?onboarding=0&cinema=1", wait_until="domcontentloaded")
    p2.wait_for_selector("#screen-home:not(.hidden)", timeout=20000)
    p2.fill("#home-name-input", "MinhPrism")
    p2.click("#btn-home-next-class")
    p2.wait_for_selector("#legacy-class-select-box:not(.hidden)", timeout=10000)
    card_ranger = p2.locator('.class-card[data-class-id="chroma_ranger"]')
    if card_ranger.count() > 0:
        card_ranger.click()
    p2.wait_for_timeout(1000)
    snap_png(p2, DOCS_MEDIA / "class-select.png")
    print("[shot] docs/media/class-select.png")
    ctx2.close()
    return seg_intro


HERO_SPECS = [
    {
        "key": "p1",
        "username": "minhprism",
        "hero_name": "MinhPrism",
        "class_id": "prism_knight",
        "gender": "male",
        "level": 16,
        "viewport": {"width": 1280, "height": 720},
        "gear": [
            ("wpn_amber_fury", 6, "fire"),
            ("hlm_amber_crown", 5, None),
            ("arm_amber_aegis", 5, None),
            ("rng_amber_heart", 5, None),
        ],
        "bag_extras": [
            ("ars_wpn_knight_void_bastion", 1, 5),
            ("hlm_prism_halo", 1, 4),
            ("ars_wpn_stormfeather_bow", 1, 5),
            ("pot_hp_greater", 6, 0),
            ("pot_stamina", 4, 0),
            ("mat_prism_shard", 18, 0),
            ("mat_amber_gem", 10, 0),
            ("key_season_eclipse", 3, 0),
        ],
        "profile": {
            "avatarId": "avr_boss_crown",
            "tagname": "Tanker",
            "aboutMe": "Tiên phong mở giao tranh · Cứu đồng đội không bỏ sót ai!",
            "bannerId": "theme_prism",
            "nameplateFx": "crimson_monarch",
            "trailFx": "prism_ribbon",
            "finisherFx": "crest_prism_firework",
            "showOwnOverheadName": True,
            "pinnedAchievements": ["ach_boss_slayer", "ach_guardian_angel", "ach_clutch_heart"],
        },
        "title": "color_savior",
    },
    {
        "key": "p2",
        "username": "linhchroma",
        "hero_name": "LinhChroma",
        "class_id": "chroma_mage",
        "gender": "female",
        "level": 15,
        "viewport": {"width": 320, "height": 180},
        "gear": [
            ("ars_wpn_mage_tidal_orb", 5, "ice"),
            ("hlm_quartz_visor", 4, None),
            ("arm_quartz_plate", 4, None),
            ("ars_rng_cyclone_band", 4, None),
        ],
        "bag_extras": [("pot_hp_greater", 4, 0)],
        "profile": {
            "avatarId": "avr_mage",
            "tagname": "PhápSư",
            "aboutMe": "Thổi bùng 28+1 Phản Ứng Nguyên Tố!",
            "bannerId": "theme_sakura_night",
            "nameplateFx": "chroma_wave",
            "trailFx": "sakura_petals",
            "finisherFx": "crest_guardian_halo",
            "showOwnOverheadName": True,
            "pinnedAchievements": ["ach_overclock_alchemist", "ach_color_awakener", "ach_puzzle_synapse"],
        },
        "title": "elemental_sage",
    },
    {
        "key": "p3",
        "username": "khoaranger",
        "hero_name": "KhoaRanger",
        "class_id": "chroma_ranger",
        "gender": "male",
        "level": 15,
        "viewport": {"width": 320, "height": 180},
        "gear": [
            ("ars_wpn_stormfeather_bow", 5, "volt"),
            ("ars_hlm_crystal_hawkeye", 4, None),
            ("ars_arm_windrunner_jerkin", 4, None),
            ("rng_quartz_eye", 4, None),
        ],
        "bag_extras": [("pot_hp_greater", 4, 0)],
        "profile": {
            "avatarId": "avr_ranger",
            "tagname": "XạThủ",
            "aboutMe": "Thả diều mượt · Bắn xuyên điểm yếu Boss!",
            "bannerId": "theme_cyber_aurora",
            "nameplateFx": "glitch_neon",
            "trailFx": "pixel_lightning",
            "finisherFx": "crest_prism_firework",
            "showOwnOverheadName": True,
            "pinnedAchievements": ["ach_signal_maestro", "ach_phantom_dasher", "ach_first_spark"],
        },
        "title": "prism_blade",
    },
    {
        "key": "p4",
        "username": "anrogue",
        "hero_name": "AnRogue",
        "class_id": "pixel_tinker",  # Starts Act 1 as Pixel Tinker cameo, switches to Bit Rogue for Acts 2-4
        "gender": "male",
        "level": 15,
        "viewport": {"width": 320, "height": 180},
        "gear": [
            ("wpn_pulse_carbine", 5, "volt"),
            ("hlm_quartz_visor", 4, None),
            ("arm_quartz_plate", 4, None),
            ("chp_prism_core", 4, None),
        ],
        "bag_extras": [("ars_wpn_rogue_volt_fangs", 1, 5), ("pot_hp_greater", 4, 0)],
        "profile": {
            "avatarId": "avr_rogue",
            "tagname": "ẢnhSát",
            "aboutMe": "Lướt bóng đêm & phá tia Laser Obby!",
            "bannerId": "theme_eclipse",
            "nameplateFx": "void_eclipse",
            "trailFx": "void_butterflies",
            "finisherFx": "crest_solar_sword",
            "showOwnOverheadName": True,
            "pinnedAchievements": ["ach_void_walker", "ach_boss_slayer", "ach_puzzle_synapse"],
        },
        "title": "prism_blade",
    },
]


SETUP_HERO_JS = """async (spec) => {
  const g = window.__pixtel;
  g.setModal(null);
  g.tutorialCompleted = true;
  g.tutorialActive = false;

  // Set crisp high-level stats without spamming level-up bursts
  g.player.level = spec.level;
  g.player.xp = 420;
  g.player.xpNext = 2400;
  g.player.statPoints = 0;
  g.player.allocatedStats = { str: 16, vit: 11, agi: 8, crt: 6 };
  g.inv.gold = 3850;
  g.inv.equipment = {};
  g.inv.bag = [];

  for (const [defId, enh, elem] of spec.gear) {
    if (g.inv.addItem(defId, 1, enh)) {
      const added = g.inv.bag[g.inv.bag.length - 1];
      if (added) {
        if (elem) added.infusedElement = elem;
        g.inv.equipFromBag(added.uid, g.player.classId, g.player.level);
      }
    }
  }
  for (const [defId, qty, enh] of spec.bag_extras) {
    g.inv.addItem(defId, qty, enh);
  }
  g.recalcPlayerStats(false);
  g.player.hp = g.player.maxHp;
  g.player.stamina = g.player.maxStamina;
  g.player.overdrive = 100;

  // Unlock achievements cleanly so Calling Card + all 8 Nameplate FX + 9 Trails work natively
  const achs = [
    "ach_fashion_manifesto", "ach_color_awakener", "ach_overclock_alchemist",
    "ach_anvil_gambler", "ach_lore_chronicler", "ach_void_walker",
    "ach_coop_pact", "ach_guardian_angel", "ach_generous_soul",
    "ach_signal_maestro", "ach_puzzle_synapse", "ach_boss_slayer",
    "ach_clutch_heart", "ach_phantom_dasher", "ach_first_spark", "ach_legend_of_aethel"
  ];
  for (const a of achs) g.unlockedAchievements.add(a);
  g.stats.kills = 64;
  g.stats.bossesDefeated = 4;
  g.stats.reactionsTriggered = 42;
  g.completedTrials.add("trial_meadow");
  g.completedTrials.add("trial_quartz");
  g.discoveredLore.add("lore_1");
  g.discoveredLore.add("lore_2");
  g.discoveredLore.add("lore_3");
  g.defeatedBossIds.add("boss_xing_warden");
  g.selectedTitle = spec.title;
  g.updatePlayerProfile(spec.profile, false);

  // Give P1 rich active quests for Journal showcase
  g.quests.recordEvent("kill_any", undefined, 1);
  g.ui?.onHudUpdate?.();
  return true;
}"""


def spawn_player_page(browser: Browser, spec: dict[str, Any], is_mobile: bool = False) -> tuple[BrowserContext, Page]:
    ctx_kwargs: dict[str, Any] = {
        "viewport": spec["viewport"],
        "device_scale_factor": 1,
    }
    if is_mobile:
        ctx_kwargs["has_touch"] = True
        ctx_kwargs["is_mobile"] = True

    ctx = browser.new_context(**ctx_kwargs)
    page = ctx.new_page()
    url = f"{BASE_URL}/?api={API_URL}&ws={WS_URL}&onboarding=0&cinema=1"
    page.goto(url, wait_until="domcontentloaded")
    page.wait_for_selector("#screen-home:not(.hidden)", timeout=20000)

    # Fill hero name first, then register real account & connect server (which transitions straight to class select!)
    page.fill("#home-name-input", spec["hero_name"])
    page.fill("#home-account-username", spec["username"])
    page.fill("#home-account-email", f"{spec['username']}@pixtel.local")
    page.fill("#home-account-password", "PixTelCinema2026!")
    page.click("#btn-account-register")
    page.wait_for_selector("#home-server-panel:not(.hidden)", timeout=15000)
    page.wait_for_function(
        "() => document.querySelectorAll('#home-server-select option').length > 0",
        timeout=10000,
    )
    connect_btn = page.locator("#btn-home-server-connect")
    if connect_btn.is_visible():
        connect_btn.click()
        page.wait_for_timeout(600)

    if not page.locator("#legacy-class-select-box:not(.hidden)").is_visible():
        if page.locator("#btn-home-next-class").is_visible():
            page.fill("#home-name-input", spec["hero_name"])
            page.click("#btn-home-next-class")

    page.wait_for_selector("#legacy-class-select-box:not(.hidden)", timeout=12000)
    page.click(f'.class-card[data-class-id="{spec["class_id"]}"]')
    guide_chk = page.locator("#chk-newbie-guide")
    if guide_chk.is_checked():
        guide_chk.uncheck()
    page.click("#btn-start-adventure")
    page.wait_for_function("() => Boolean(window.__pixtel && window.__pixtel.running)", timeout=15000)
    page.evaluate(SETUP_HERO_JS, spec)
    return ctx, page


def setup_guild_for_party(pages: list[Page]) -> None:
    p1 = pages[0]
    guild_id = p1.evaluate(
        """async () => {
          const g = window.__pixtel;
          if (!g.guildClient.hasAccount) return null;
          try {
            const res = await g.guildClient.createGuild({
              name: "Aethel Vanguard",
              tag: "PRISM",
              joinMode: "open",
              minLevel: 1,
              motd: "Tổ đội tiên phong thắp sáng Aethel-16!"
            });
            g.currentGuildId = res.guild.id;
            g.currentGuildTag = res.guild.tag;
            g.broadcastGatewayPresenceNow();
            return res.guild.id;
          } catch (e) {
            return null;
          }
        }"""
    )
    if not guild_id:
        print("[guild] Skipped server guild creation (continuing cleanly)")
        return
    print(f"[guild] Created real Guild [PRISM] Aethel Vanguard ({guild_id})")
    for p in pages[1:]:
        p.evaluate(
            """async (gid) => {
              const g = window.__pixtel;
              if (!g.guildClient.hasAccount) return;
              try {
                await g.guildClient.applyToGuild(gid);
                g.currentGuildId = gid;
                g.currentGuildTag = "PRISM";
                g.broadcastGatewayPresenceNow();
              } catch {}
            }""",
            guild_id,
        )


def install_guest_ai_helper(page: Page) -> None:
    page.evaluate(
        """() => {
          if (window.__cinemaAi) return;
          const ai = {
            mode: "idle",
            targetX: 0,
            targetY: 0,
            enemyDefId: null,
            lastSkillAt: 0,
            lastAtkAt: 0,
            orbitAngle: Math.random() * Math.PI * 2,
          };
          window.__cinemaAi = ai;
          setInterval(() => {
            const g = window.__pixtel;
            if (!g || !g.running || g.activeModal !== null || g.player.downed) {
              if (g) { g.touchMoveX = 0; g.touchMoveY = 0; }
              return;
            }
            const p = g.player;
            const now = performance.now();
            if (ai.mode === "idle") {
              g.touchMoveX = 0; g.touchMoveY = 0; g.touchSprint = false;
              return;
            }
            if (ai.mode === "goto") {
              const dx = ai.targetX - p.x;
              const dy = ai.targetY - p.y;
              const d = Math.hypot(dx, dy);
              if (d > 8) {
                g.touchMoveX = dx / d;
                g.touchMoveY = dy / d;
                g.touchSprint = d > 36;
                const sc = g.worldToScreen(ai.targetX, ai.targetY);
                g.mouseScreenX = sc.x; g.mouseScreenY = sc.y;
              } else {
                g.touchMoveX = 0; g.touchMoveY = 0; g.touchSprint = false;
              }
              return;
            }
            if (ai.mode === "orbit_town") {
              ai.orbitAngle += 0.11;
              const tx = ai.targetX + Math.cos(ai.orbitAngle) * 68;
              const ty = ai.targetY + Math.sin(ai.orbitAngle) * 42;
              const dx = tx - p.x;
              const dy = ty - p.y;
              const d = Math.hypot(dx, dy) || 1;
              g.touchMoveX = dx / d;
              g.touchMoveY = dy / d;
              g.touchSprint = true;
              const sc = g.worldToScreen(tx, ty);
              g.mouseScreenX = sc.x; g.mouseScreenY = sc.y;
              return;
            }
            if (ai.mode === "combat") {
              let tgt = null;
              let bestD = 320;
              for (const e of g.spawner.enemies) {
                if (e.hp <= 0) continue;
                if (ai.enemyDefId && e.defId !== ai.enemyDefId) continue;
                const d = Math.hypot(e.x - p.x, e.y - p.y);
                if (d < bestD) { bestD = d; tgt = e; }
              }
              if (!tgt) {
                const dx = ai.targetX - p.x;
                const dy = ai.targetY - p.y;
                const d = Math.hypot(dx, dy);
                g.touchMoveX = d > 18 ? dx / d : 0;
                g.touchMoveY = d > 18 ? dy / d : 0;
                return;
              }
              const sc = g.worldToScreen(tgt.x, tgt.y);
              g.mouseScreenX = sc.x; g.mouseScreenY = sc.y;
              p.aimAngle = Math.atan2(tgt.y - p.y, tgt.x - p.x);

              const prefRange = (p.classId === "chroma_mage" || p.classId === "chroma_ranger" || p.classId === "pixel_tinker") ? 78 : 30;
              ai.orbitAngle += 0.11;
              const goalX = tgt.x + Math.cos(ai.orbitAngle) * prefRange;
              const goalY = tgt.y + Math.sin(ai.orbitAngle) * prefRange;
              const dx = goalX - p.x;
              const dy = goalY - p.y;
              const d = Math.hypot(dx, dy);
              if (d > 10) {
                g.touchMoveX = dx / d;
                g.touchMoveY = dy / d;
                g.touchSprint = d > 35;
              } else {
                g.touchMoveX = 0; g.touchMoveY = 0;
              }

              if (now - ai.lastSkillAt > 1800 && p.skillCd <= 0) {
                ai.lastSkillAt = now;
                g.mobileSkillE(p.aimAngle, tgt.x, tgt.y);
              } else if (now - ai.lastAtkAt > 240) {
                ai.lastAtkAt = now;
                g.mobileStartAttack(p.aimAngle);
                g.mobileEndAttack();
              }
            }
          }, 110);
        }"""
    )


def teleport_all(pages: list[Page], coords: list[tuple[float, float]]) -> None:
    for page, (wx, wy) in zip(pages, coords):
        page.evaluate(
            """([wx, wy]) => {
              const g = window.__pixtel;
              g.touchMoveX = 0; g.touchMoveY = 0; g.touchSprint = false;
              const spot = g._findSafeWalkableSpot(wx, wy, wx, wy);
              g.player.x = spot.x; g.player.y = spot.y;
              g.player.hp = g.player.maxHp;
              g.player.stamina = g.player.maxStamina;
              g.player.downed = false;
              g._syncMapState(false);
              g._snapCamera();
              g.trailSys.clear();
              if (g.coop.isConnected) {
                g.coop.send({ type: "player_state", mapId: g.currentMapId, player: g._buildLocalPlayerSnapshot() });
              }
            }""",
            [wx, wy],
        )


def set_guest_ai(
    page: Page,
    mode: str,
    tx: float = 0,
    ty: float = 0,
    enemy_def_id: Optional[str] = None,
    orbit_angle: Optional[float] = None,
) -> None:
    page.evaluate(
        """([m, x, y, eid, oa]) => {
          if (window.__cinemaAi) {
            window.__cinemaAi.mode = m;
            window.__cinemaAi.targetX = x;
            window.__cinemaAi.targetY = y;
            window.__cinemaAi.enemyDefId = eid;
            if (typeof oa === "number") window.__cinemaAi.orbitAngle = oa;
          }
        }""",
        [mode, tx, ty, enemy_def_id, orbit_angle],
    )


def ensure_overlay_assets(overlay_dir: Path) -> None:
    subprocess.run(
        [
            sys.executable,
            str(SCRIPTS_MEDIA / "compose_cards.py"),
            "--mode", "trailer-overlays",
            "--overlay-dir", str(overlay_dir),
        ],
        check=True,
    )


def capture_live_clips(work_dir: Path, skip_pregame: bool = False) -> dict[str, Path]:
    frames_root = work_dir / "frames"
    clips_dir = work_dir / "clips"
    clips_dir.mkdir(parents=True, exist_ok=True)
    seg_mp4s: dict[str, Path] = {}

    srv, vite = start_servers()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                headless=True,
                args=[
                    "--autoplay-policy=no-user-gesture-required",
                ],
            )
            try:
                seg_act0: Optional[RecordedSegment] = None
                if not skip_pregame:
                    seg_act0 = capture_pregame_screens(browser, frames_root)

                # Spawn 4 REAL browser players + connect to real WS Co-op room
                ctxs: list[BrowserContext] = []
                pages: list[Page] = []
                for spec in HERO_SPECS:
                    c, pg = spawn_player_page(browser, spec, is_mobile=False)
                    ctxs.append(c)
                    pages.append(pg)

                setup_guild_for_party(pages)
                p1, p2, p3, p4 = pages

                room_code: str = p1.evaluate(
                    """async (wsUrl) => await window.__pixtel.hostCoopSession({ mode: "ws", wsUrl })""",
                    WS_URL,
                )
                print(f"[coop] P1 hosted real WS room [{room_code}]")
                for pg in (p2, p3, p4):
                    pg.evaluate(
                        """async ([code, wsUrl]) => await window.__pixtel.joinCoopSession(code, { mode: "ws", wsUrl })""",
                        [room_code, WS_URL],
                    )
                p1.wait_for_function("() => window.__pixtel.remotePlayers.size >= 3", timeout=15000)
                print("[coop] All 4 real Chromium players synced in Co-op room!")

                for pg in (p2, p3, p4):
                    install_guest_ai_helper(pg)

                p1.mouse.move(10, 10)
                p1.evaluate("() => { window.__pixtel.setCameraZoom(0.76); }")
                recorder = FrameRecorder(p1, frames_root)

                # ============================================================
                # ACT 1: Bleached World Awakening + Color Wave + Ranger & Tinker
                # ============================================================
                print("[act1] Bleached border -> Rainbow Color Pillar -> Ranger & Tinker combat")
                p1.evaluate(
                    """() => {
                      const g = window.__pixtel;
                      g.setModal(null);
                      g.colorSys.loadUnlocked(["wp_town"]);
                      g.tileRenderer.syncOverviewMap(g.world, g.colorSys);
                      // Bring meadow slimes/hoppers cleanly to left of wp_meadow_east (840, 904)
                      const near = g.spawner.enemies.filter(e => e.biome === "meadow" && !e.isBoss).slice(0, 3);
                      near.forEach((e, idx) => {
                        e.x = 776 + idx * 22;
                        e.y = 892 + (idx % 2) * 26;
                        e.homeX = e.x; e.homeY = e.y;
                        e.hp = e.maxHp = 480;
                      });
                    }"""
                )
                # Start P1 at (850, 924) so walking to (838, 904) stays well away from NPC Rowan at (872, 904)!
                teleport_all(
                    [p1, p2, p3, p4],
                    [(850, 924), (860, 886), (836, 926), (854, 884)],
                )
                p1.wait_for_timeout(350)

                act1_state = {"wp": False, "skill": False}

                def act1_step(elapsed: float) -> None:
                    if elapsed < 2.0:
                        p1.evaluate(
                            """() => {
                              const g = window.__pixtel;
                              const dx = 838 - g.player.x, dy = 904 - g.player.y;
                              const d = Math.hypot(dx, dy);
                              g.touchMoveX = d > 6 ? dx / d : 0;
                              g.touchMoveY = d > 6 ? dy / d : 0;
                              g.touchSprint = true;
                            }"""
                        )
                        set_guest_ai(p3, "goto", 806, 922)
                        set_guest_ai(p4, "goto", 812, 884)
                        set_guest_ai(p2, "goto", 848, 892)
                    elif not act1_state["wp"]:
                        act1_state["wp"] = True
                        p1.evaluate(
                            """() => {
                              const g = window.__pixtel;
                              g.touchMoveX = 0; g.touchMoveY = 0; g.touchSprint = false;
                              g.player.x = 840; g.player.y = 904;
                              g.interactNearest();
                              if (g.activeModal !== null) g.setModal(null);
                              if (!g.colorSys.unlockedWaypoints.has("wp_meadow_east")) {
                                g.colorSys.unlockedWaypoints.add("wp_meadow_east");
                                g.colorSys.triggerWave(840, 904, 36 * 16, 320);
                                g.vfx.spawnPooled("waypoint-pillar", { x: 840, y: 904 });
                              }
                            }"""
                        )
                        set_guest_ai(p3, "combat", 796, 914)
                        set_guest_ai(p4, "combat", 808, 886)
                        set_guest_ai(p2, "combat", 832, 900)
                    elif elapsed >= 3.8:
                        if not act1_state["skill"]:
                            act1_state["skill"] = True
                            p1.evaluate(
                                """() => {
                                  const g = window.__pixtel;
                                  if (g.activeModal !== null) g.setModal(null);
                                  g.mobileSkillE(Math.PI, g.player.x - 40, g.player.y);
                                }"""
                            )
                        else:
                            p1.evaluate(
                                """() => {
                                  const g = window.__pixtel;
                                  const tgt = g.spawner.enemies.find(e => e.hp > 0 && Math.hypot(e.x - g.player.x, e.y - g.player.y) < 160);
                                  if (tgt) {
                                    g.player.aimAngle = Math.atan2(tgt.y - g.player.y, tgt.x - g.player.x);
                                    const sc = g.worldToScreen(tgt.x, tgt.y);
                                    g.mouseScreenX = sc.x; g.mouseScreenY = sc.y;
                                    g.mobileStartAttack(g.player.aimAngle);
                                    g.mobileEndAttack();
                                  }
                                }"""
                            )

                seg_act1 = recorder.record(
                    "act1_awakening",
                    duration_sec=7.6,
                    target_fps=25.0,
                    step_fn=act1_step,
                    shot_at=(3.3, DOCS_MEDIA / "combat-color-wave.png"),
                )
                set_guest_ai(p2, "idle")
                set_guest_ai(p3, "idle")
                set_guest_ai(p4, "idle")

                # ============================================================
                # ACT 2: 4P Co-op Boss Raid + Reactions + Downed & Revive [F]
                # ============================================================
                print("[act2] Switching P4 to Bit Rogue -> Quartz Forest Boss Raid + Revive [F]")
                p4.evaluate(
                    """() => {
                      const g = window.__pixtel;
                      g.switchClassInTown("bit_rogue");
                      const fangs = g.inv.bag.find(b => b.defId === "ars_wpn_rogue_volt_fangs");
                      if (fangs) {
                        fangs.infusedElement = "volt";
                        g.inv.equipFromBag(fangs.uid, "bit_rogue", g.player.level);
                      }
                      g.recalcPlayerStats(false);
                      g.coop.send({ type: "player_state", mapId: g.currentMapId, player: g._buildLocalPlayerSnapshot() });
                    }"""
                )
                p1.evaluate(
                    """() => {
                      const g = window.__pixtel;
                      g.setCameraZoom(0.84);
                      g.colorSys.loadUnlocked(["wp_town", "wp_meadow_east", "wp_quartz_north"]);
                      g.tileRenderer.syncOverviewMap(g.world, g.colorSys);
                      // Ensure boss_blight_root is alive and in Quartz arena (2216, 328)
                      let boss = g.spawner.enemies.find(e => e.defId === "boss_blight_root");
                      if (!boss) {
                        boss = g.spawner.spawnScriptedEnemy("boss_blight_root", 2216, 328, 2216, 328, "quartz", g.vfx);
                      }
                      if (boss) {
                        boss.x = 2216; boss.y = 328; boss.homeX = 2216; boss.homeY = 328;
                        boss.hp = Math.max(boss.hp, boss.maxHp);
                        boss.bleachShield = boss.maxBleachShield;
                        boss.state = "aggro";
                        g.triggerBossLock(boss);
                      }
                    }"""
                )
                boss_pos = p1.evaluate(
                    """() => {
                      const b = window.__pixtel.spawner.enemies.find(e => e.defId === "boss_blight_root");
                      return b ? [b.x, b.y] : [2216, 328];
                    }"""
                )
                bx, by = float(boss_pos[0]), float(boss_pos[1])
                teleport_all(
                    [p1, p2, p3, p4],
                    [(bx - 56, by + 18), (bx + 54, by + 28), (bx + 70, by - 46), (bx - 42, by - 48)],
                )
                p1.wait_for_timeout(450)
                set_guest_ai(p2, "combat", bx, by, "boss_blight_root")
                set_guest_ai(p3, "combat", bx, by, "boss_blight_root")
                set_guest_ai(p4, "combat", bx, by, "boss_blight_root")

                act2_state = {
                    "dash": False,
                    "downed": False,
                    "revived": False,
                    "ults": False,
                    "finish": False,
                    "roar_t": None,
                    "revive_t": None,
                    "loot_t": None,
                }

                def act2_step(elapsed: float) -> None:
                    # P1 stays near boss fighting smoothly
                    if elapsed < 1.2:
                        if act2_state["roar_t"] is None:
                            act2_state["roar_t"] = elapsed
                        p1.evaluate(
                            """([bx, by]) => {
                              const g = window.__pixtel;
                              if (g.activeModal !== null) g.setModal(null);
                              const b = g.spawner.enemies.find(e => e.defId === "boss_blight_root");
                              if (b && !g.activeBossLock) g.triggerBossLock(b);
                              const sc = g.worldToScreen(bx, by);
                              g.mouseScreenX = sc.x; g.mouseScreenY = sc.y;
                              g.player.aimAngle = Math.atan2(by - g.player.y, bx - g.player.x);
                              g.mobileSkillE(g.player.aimAngle, bx, by);
                            }""",
                            [bx, by],
                        )
                    elif elapsed < 3.6:
                        if elapsed >= 2.2 and not act2_state["dash"]:
                            act2_state["dash"] = True
                            p1.evaluate("() => { window.__pixtel.mobileDash(); }")
                        p1.evaluate(
                            """([bx, by]) => {
                              const g = window.__pixtel;
                              const dx = (bx - 34) - g.player.x, dy = (by + 8) - g.player.y;
                              const d = Math.hypot(dx, dy);
                              g.touchMoveX = d > 12 ? dx / d : 0;
                              g.touchMoveY = d > 12 ? dy / d : 0;
                              g.player.aimAngle = Math.atan2(by - g.player.y, bx - g.player.x);
                              g.mobileStartAttack(g.player.aimAngle);
                              g.mobileEndAttack();
                            }""",
                            [bx, by],
                        )
                    elif elapsed < 6.2:
                        if not act2_state["downed"]:
                            act2_state["downed"] = True
                            p2.evaluate(
                                """() => {
                                  const g = window.__pixtel;
                                  window.__cinemaAi.mode = "idle";
                                  g.touchMoveX = 0; g.touchMoveY = 0;
                                  g.player.hp = 0;
                                  g.player.downed = true;
                                  g.downedTimer = 20;
                                  g.coop.send({ type: "player_state", mapId: g.currentMapId, player: g._buildLocalPlayerSnapshot() });
                                  g.sendCoopPing("Cứu mình với!", "help");
                                }"""
                            )
                        # P1 moves directly next to downed P2 and revives via [F]!
                        rev_done = p1.evaluate(
                            """() => {
                              const g = window.__pixtel;
                              const ally = Array.from(g.remotePlayers.values()).find(r => r.snap.downed);
                              if (!ally) return true;
                              const dx = ally.snap.x - g.player.x, dy = ally.snap.y - g.player.y;
                              const d = Math.hypot(dx, dy);
                              if (d > 24) {
                                g.touchMoveX = dx / d; g.touchMoveY = dy / d; g.touchSprint = true;
                                return false;
                              }
                              g.touchMoveX = 0; g.touchMoveY = 0; g.touchSprint = false;
                              g.interactNearest();
                              return true;
                            }"""
                        )
                        if rev_done and not act2_state["revived"]:
                            act2_state["revived"] = True
                            act2_state["revive_t"] = elapsed
                            set_guest_ai(p2, "combat", bx, by, "boss_blight_root")
                    else:
                        if not act2_state["ults"]:
                            act2_state["ults"] = True
                            for pg in (p1, p2, p3, p4):
                                pg.evaluate(
                                    """() => {
                                      const g = window.__pixtel;
                                      g.player.overdrive = 100;
                                      g.mobileUltQ(g.player.aimAngle);
                                    }"""
                                )
                        if elapsed >= 8.4 and not act2_state["finish"]:
                            act2_state["finish"] = True
                            act2_state["loot_t"] = elapsed
                            p1.evaluate(
                                """() => {
                                  const g = window.__pixtel;
                                  const b = g.spawner.enemies.find(e => e.defId === "boss_blight_root");
                                  if (b && b.hp > 400) {
                                    b.bleachShield = 0;
                                    b.hp = 180;
                                  }
                                }"""
                            )
                        p1.evaluate(
                            """([bx, by]) => {
                              const g = window.__pixtel;
                              const b = g.spawner.enemies.find(e => e.defId === "boss_blight_root" && e.hp > 0);
                              if (b) {
                                const dx = b.x - g.player.x, dy = b.y - g.player.y;
                                const d = Math.hypot(dx, dy);
                                g.touchMoveX = d > 22 ? dx / d : 0;
                                g.touchMoveY = d > 22 ? dy / d : 0;
                                g.player.aimAngle = Math.atan2(dy, dx);
                                g.mobileStartAttack(g.player.aimAngle);
                                g.mobileEndAttack();
                              } else {
                                const gl = g.spawner.groundLoot[0];
                                if (gl) {
                                  const dx = gl.x - g.player.x, dy = gl.y - g.player.y;
                                  const d = Math.hypot(dx, dy) || 1;
                                  g.touchMoveX = dx / d; g.touchMoveY = dy / d;
                                } else {
                                  g.touchMoveX = 0; g.touchMoveY = 0;
                                }
                              }
                            }""",
                            [bx, by],
                        )

                seg_act2 = recorder.record(
                    "act2_coop_boss",
                    duration_sec=11.4,
                    target_fps=25.0,
                    step_fn=act2_step,
                    shot_at=(6.9, DOCS_MEDIA / "coop-boss-raid.png"),
                )
                set_guest_ai(p2, "idle")
                set_guest_ai(p3, "idle")
                set_guest_ai(p4, "idle")

                # ============================================================
                # ACT 3: 6 Co-op Activity Puzzles (elemental_pads + obby_gauntlet)
                # ============================================================
                print("[act3] Co-op Puzzles: Elemental Pads + Obby Laser Gauntlet")
                p1.evaluate(
                    """() => {
                      const g = window.__pixtel;
                      g.setCameraZoom(0.74);
                      g.activeBossLock = null;
                      // Move nearby regular mobs far away so puzzle showcase stays crisp
                      for (const e of g.spawner.enemies) {
                        if (Math.hypot(e.x - 608, e.y - 792) < 380) {
                          e.x = 240; e.y = 240; e.homeX = 240; e.homeY = 240;
                        }
                      }
                    }"""
                )
                ox, oy = 608.0, 792.0
                teleport_all(
                    [p1, p2, p3, p4],
                    [(ox - 24, oy - 16), (ox + 28, oy - 16), (ox - 24, oy + 20), (ox + 28, oy + 20)],
                )
                p1.wait_for_timeout(350)

                # Part 3A: elemental_pads
                nodes = p1.evaluate(
                    """() => {
                      const g = window.__pixtel;
                      g.startCoopActivity("elemental_pads");
                      g.sendCoopPing("Dẫm 4 ô mở phong ấn!", "puzzle");
                      g.sendCoopEmote("puzzle");
                      const st = g.coopActivities.state;
                      return st ? st.nodes.map(n => [n.x, n.y]) : [];
                    }"""
                )
                if len(nodes) >= 4:
                    set_guest_ai(p2, "goto", nodes[1][0], nodes[1][1])
                    set_guest_ai(p3, "goto", nodes[2][0], nodes[2][1])
                    set_guest_ai(p4, "goto", nodes[3][0], nodes[3][1])

                act3a_state = {"clear_t": None}

                def act3a_step(elapsed: float) -> None:
                    if len(nodes) >= 4:
                        p1.evaluate(
                            """([nx, ny]) => {
                              const g = window.__pixtel;
                              const dx = nx - g.player.x, dy = ny - g.player.y;
                              const d = Math.hypot(dx, dy);
                              g.touchMoveX = d > 4 ? dx / d : 0;
                              g.touchMoveY = d > 4 ? dy / d : 0;
                              g.touchSprint = d > 18;
                            }""",
                            nodes[0],
                        )
                    if act3a_state["clear_t"] is None:
                        st = p1.evaluate("() => window.__pixtel.coopActivities.state?.status ?? null")
                        if st != "active":
                            act3a_state["clear_t"] = elapsed

                seg_act3a = recorder.record(
                    "act3a_pads",
                    duration_sec=6.0,
                    target_fps=25.0,
                    step_fn=act3a_step,
                    shot_at=(4.1, DOCS_MEDIA / "coop-puzzles.png"),
                )

                # Part 3B: obby_gauntlet
                set_guest_ai(p2, "idle")
                set_guest_ai(p3, "idle")
                set_guest_ai(p4, "idle")
                teleport_all(
                    [p1, p2, p3, p4],
                    [(ox - 20, oy), (ox + 16, oy - 36), (ox + 64, oy - 36), (ox + 112, oy - 36)],
                )
                p1.wait_for_timeout(250)
                obby_info = p1.evaluate(
                    """() => {
                      const g = window.__pixtel;
                      g.startCoopActivity("obby_gauntlet");
                      g.sendCoopPing("Ngắt laser để vượt Obby!", "attack");
                      const st = g.coopActivities.state;
                      return {
                        origin: [st.originX, st.originY],
                        goal: [st.goalX, st.goalY],
                        nodes: st.nodes.map(n => [n.x, n.y]),
                      };
                    }"""
                )
                onodes = obby_info["nodes"]
                for idx, gp in enumerate((p2, p3, p4)):
                    nxy = onodes[idx % max(1, len(onodes))]
                    set_guest_ai(gp, "goto", nxy[0], nxy[1])

                act3b_state = {"dash": False}

                def act3b_step(elapsed: float) -> None:
                    if elapsed < 1.6:
                        # P1 holds at Obby start while teammates step onto relay pads
                        p1.evaluate(
                            """([ox0, oy0]) => {
                              const g = window.__pixtel;
                              const dx = ox0 - g.player.x, dy = oy0 - g.player.y;
                              const d = Math.hypot(dx, dy);
                              g.touchMoveX = d > 6 ? dx / d : 0;
                              g.touchMoveY = d > 6 ? dy / d : 0;
                            }""",
                            obby_info["origin"],
                        )
                    else:
                        if elapsed >= 2.4 and not act3b_state["dash"]:
                            act3b_state["dash"] = True
                            p1.evaluate("() => window.__pixtel.mobileDash()")
                        p1.evaluate(
                            """([gx, gy]) => {
                              const g = window.__pixtel;
                              const dx = gx - g.player.x, dy = gy - g.player.y;
                              const d = Math.hypot(dx, dy);
                              g.touchMoveX = d > 5 ? dx / d : 0;
                              g.touchMoveY = d > 5 ? dy / d : 0;
                              g.touchSprint = true;
                            }""",
                            obby_info["goal"],
                        )

                seg_act3b = recorder.record("act3b_obby", duration_sec=5.8, target_fps=24.0, step_fn=act3b_step)
                set_guest_ai(p2, "idle")
                set_guest_ai(p3, "idle")
                set_guest_ai(p4, "idle")

                # ============================================================
                # ACT 4: Living Community Town Square + UI Showcases
                # ============================================================
                print("[act4] Town Square ribbons/emotes/chat/shared parcel + UI showcases")
                p1.evaluate(
                    """() => {
                      const g = window.__pixtel;
                      g.coopActivities.cancelActivity();
                      g.setCameraZoom(0.86);
                    }"""
                )
                # Start 4 heroes cleanly spaced in a wide diamond around Town Square (1288, 1296)
                tx_c, ty_c = 1288.0, 1296.0
                teleport_all(
                    [p1, p2, p3, p4],
                    [(tx_c + 68, ty_c), (tx_c, ty_c + 42), (tx_c - 68, ty_c), (tx_c, ty_c - 42)],
                )
                p1.wait_for_timeout(350)

                # Expand chat panel & send real party chat messages
                p1.evaluate(
                    """() => {
                      const chat = window.__pixtelUi?.chatPanel;
                      if (chat) {
                        const hdr = document.getElementById("game-chat-header");
                        if (document.getElementById("game-chat")?.classList.contains("collapsed")) {
                          hdr?.click();
                        }
                        const partyTab = document.querySelector('#game-chat [data-chat-tab="party"]');
                        if (partyTab) partyTab.click();
                      }
                      const g = window.__pixtel;
                      const parcelItem = g.inv.bag.find(b => b.defId === "ars_wpn_stormfeather_bow") || g.inv.bag.find(b => b.defId === "pot_hp_greater");
                      if (parcelItem) g.shareBagItemToCoop(parcelItem.uid, 1);
                      g.sendCoopEmote("wave");
                    }"""
                )
                p2.evaluate(
                    """() => {
                      const g = window.__pixtel;
                      g.sendCoopEmote("love");
                      g.coop.send({ type: "chat_message", channel: "party", senderName: g.player.name, text: "Hội [PRISM] tụ họp Quảng Trường nhận quà nào!", sentAt: Date.now() });
                    }"""
                )
                p3.evaluate(
                    """() => {
                      const g = window.__pixtel;
                      g.sendCoopEmote("gg");
                      g.coop.send({ type: "chat_message", channel: "party", senderName: g.player.name, text: "Dải lụa 7 sắc & Danh Thiếp cháy quá ae 🔥", sentAt: Date.now() });
                    }"""
                )
                p4.evaluate("() => window.__pixtel.sendCoopEmote('cheer')")

                set_guest_ai(p2, "orbit_town", tx_c, ty_c, None, 1.57)
                set_guest_ai(p3, "orbit_town", tx_c, ty_c, None, 3.14)
                set_guest_ai(p4, "orbit_town", tx_c, ty_c, None, 4.71)

                act4a_state = {"claim": False, "angle": 0.0}

                def act4a_step(elapsed: float) -> None:
                    act4a_state["angle"] += 0.11
                    ang = act4a_state["angle"]
                    p1.evaluate(
                        """([cx, cy, a]) => {
                          const g = window.__pixtel;
                          const gx = cx + Math.cos(a) * 68;
                          const gy = cy + Math.sin(a) * 42;
                          const dx = gx - g.player.x, dy = gy - g.player.y;
                          const d = Math.hypot(dx, dy) || 1;
                          g.touchMoveX = dx / d; g.touchMoveY = dy / d; g.touchSprint = true;
                        }""",
                        [tx_c, ty_c, ang],
                    )
                    if elapsed >= 3.4 and not act4a_state["claim"]:
                        act4a_state["claim"] = True
                        p3.evaluate(
                            """() => {
                              const g = window.__pixtel;
                              const pcl = g.coopSharedLoot.getParcelsForMap(g.currentMapId)[0];
                              if (pcl) {
                                g.player.x = pcl.x; g.player.y = pcl.y;
                                g.tryClaimNearestSharedParcel(true);
                              }
                            }"""
                        )

                seg_act4a = recorder.record(
                    "act4a_town",
                    duration_sec=5.8,
                    target_fps=25.0,
                    step_fn=act4a_step,
                    shot_at=(2.4, DOCS_MEDIA / "community-town.png"),
                )
                set_guest_ai(p2, "idle")
                set_guest_ai(p3, "idle")
                set_guest_ai(p4, "idle")
                p1.mouse.move(10, 10)
                p1.evaluate(
                    """() => {
                      window.__pixtel.touchMoveX = 0; window.__pixtel.touchMoveY = 0;
                      const col = document.getElementById("game-chat-collapse");
                      if (!document.getElementById("game-chat")?.classList.contains("collapsed")) {
                        col?.click();
                      }
                    }"""
                )

                # Part 4B: Crisp UI Showcases (Calling Card Studio, Inventory 4-slot, Forge, World Map, Journal)
                p1.evaluate(
                    """() => {
                      window.__pixtel.setModal('hero_profile', { tab: 'card' });
                      setTimeout(() => { document.querySelector('#hero-profile-body [data-prf-tab="card"]')?.click(); }, 100);
                    }"""
                )
                p1.wait_for_selector("#modal-hero-profile:not(.hidden)", timeout=10000)
                p1.wait_for_timeout(550)
                snap_png(p1, DOCS_MEDIA / "calling-card-studio.png")
                print("[shot] docs/media/calling-card-studio.png")
                seg_act4b_card = recorder.record("act4b_card", duration_sec=1.6, target_fps=25.0)

                # Switch to FX Sandbox tab for live running preview in video
                p1.evaluate(
                    """() => {
                      const fxTab = document.querySelector('#hero-profile-body [data-prf-tab="fx"]');
                      if (fxTab) fxTab.click();
                      setTimeout(() => { document.getElementById('btn-prf-test-burst')?.click(); }, 250);
                    }"""
                )
                seg_act4b_fx = recorder.record("act4b_fx", duration_sec=1.6, target_fps=25.0)

                p1.evaluate("() => window.__pixtel.setModal('inventory')")
                p1.wait_for_selector("#modal-inventory:not(.hidden)", timeout=10000)
                p1.wait_for_timeout(600)
                snap_png(p1, DOCS_MEDIA / "inventory.png")
                print("[shot] docs/media/inventory.png")
                seg_act4b_inv = recorder.record("act4b_inv", duration_sec=1.4, target_fps=25.0)

                p1.evaluate(
                    """() => {
                      const g = window.__pixtel;
                      g.setModal('forge');
                      setTimeout(() => {
                        const pick = document.querySelector('#forge-content .forge-list-item[data-pick]');
                        if (pick) pick.click();
                      }, 150);
                    }"""
                )
                p1.wait_for_selector("#modal-forge:not(.hidden)", timeout=10000)
                p1.wait_for_timeout(650)
                snap_png(p1, DOCS_MEDIA / "prism-forge.png")
                print("[shot] docs/media/prism-forge.png")
                seg_act4b_forge = recorder.record("act4b_forge", duration_sec=1.5, target_fps=25.0)

                p1.evaluate("() => window.__pixtel.setModal('world_map')")
                p1.wait_for_selector("#modal-world-map:not(.hidden)", timeout=10000)
                p1.wait_for_timeout(600)
                snap_png(p1, DOCS_MEDIA / "world-map.png")
                print("[shot] docs/media/world-map.png")
                seg_act4b_map = recorder.record("act4b_map", duration_sec=1.4, target_fps=25.0)

                p1.evaluate("() => window.__pixtel.setModal('journal')")
                p1.wait_for_selector("#modal-journal:not(.hidden)", timeout=10000)
                p1.wait_for_timeout(750)
                snap_png(p1, DOCS_MEDIA / "quest-journal.png")
                print("[shot] docs/media/quest-journal.png")
                p1.evaluate("() => window.__pixtel.setModal(null)")

                # ============================================================
                # ACT 5: Mobile PWA Twin-Stick + Skill Drag-to-Aim
                # ============================================================
                print("[act5] Mobile Twin-Stick 844x390 + Touch Drag Aim [E]")
                recorder.close()
                # Explicitly leave co-op room on P2/P3/P4 before closing contexts so 25s rejoin grace does not hold seats
                for gp in pages[1:]:
                    try:
                        gp.evaluate("() => window.__pixtel?.leaveCoopSession?.()")
                    except Exception:
                        pass
                p1.wait_for_timeout(250)
                for c in ctxs[1:]:
                    c.close()
                p1.evaluate(
                    """() => {
                      const g = window.__pixtel;
                      const spot = g._findSafeWalkableSpot(836, 904, 836, 904);
                      g.player.x = spot.x; g.player.y = spot.y;
                      g._syncMapState(false); g._snapCamera();
                      g.coop.send({ type: "player_state", mapId: g.currentMapId, player: g._buildLocalPlayerSnapshot() });
                    }"""
                )
                mob_spec = {
                    "key": "mob",
                    "username": "khoamobile",
                    "hero_name": "KhoaMobile",
                    "class_id": "chroma_ranger",
                    "gender": "male",
                    "level": 15,
                    "viewport": {"width": 844, "height": 390},
                    "gear": [
                        ("ars_wpn_stormfeather_bow", 5, "volt"),
                        ("ars_hlm_crystal_hawkeye", 4, None),
                        ("ars_arm_windrunner_jerkin", 4, None),
                        ("rng_quartz_eye", 4, None),
                    ],
                    "bag_extras": [("pot_hp_greater", 5, 0)],
                    "profile": {
                        "avatarId": "avr_ranger",
                        "tagname": "Mobile",
                        "aboutMe": "Chơi mượt bằng Twin-Stick cảm ứng!",
                        "bannerId": "theme_cyber_aurora",
                        "nameplateFx": "glitch_neon",
                        "trailFx": "pixel_lightning",
                        "finisherFx": "crest_prism_firework",
                        "showOwnOverheadName": True,
                        "pinnedAchievements": ["ach_signal_maestro"],
                    },
                    "title": "prism_blade",
                }
                mob_ctx, mob_page = spawn_player_page(browser, mob_spec, is_mobile=True)
                mob_page.evaluate(
                    """async ([code, wsUrl]) => {
                      const g = window.__pixtel;
                      g.mobileMode = true;
                      g.colorSys.loadUnlocked(["wp_town", "wp_meadow_east"]);
                      g.tileRenderer.syncOverviewMap(g.world, g.colorSys);
                      await g.joinCoopSession(code, { mode: "ws", wsUrl });
                      // Place Mobile Ranger & Meadow Slimes cleanly AFTER Co-op join sync
                      const near = g.spawner.enemies.filter(e => e.biome === "meadow" && !e.isBoss).slice(0, 3);
                      near.forEach((e, idx) => {
                        e.x = 758 + idx * 22; e.y = 890 + (idx % 2) * 22;
                        e.homeX = e.x; e.homeY = e.y;
                        e.hp = e.maxHp = 450;
                      });
                      const spot = g._findSafeWalkableSpot(814, 904, 814, 904);
                      g.player.x = spot.x; g.player.y = spot.y;
                      g._syncMapState(false); g._snapCamera();
                      g.refreshHud();
                    }""",
                    [room_code, WS_URL],
                )
                mob_page.wait_for_timeout(450)

                mob_recorder = FrameRecorder(mob_page, frames_root)
                mob_state = {"walk": False, "sprint": False, "aim": False, "fire": False}

                def mob_step(elapsed: float) -> None:
                    if not mob_state["walk"]:
                        mob_state["walk"] = True
                        mob_page.evaluate(
                            """() => {
                              const g = window.__pixtel;
                              // v4.7.2: Normal joystick walk uses 0 energy!
                              g.touchMoveX = -0.88; g.touchMoveY = -0.14; g.touchSprint = false;
                              const jb = document.getElementById("touch-joy-base");
                              const jk = document.getElementById("touch-joy-knob");
                              if (jb) jb.classList.add("active");
                              if (jk) jk.style.transform = "translate(-26px, -4px)";
                            }"""
                        )
                    elif elapsed >= 0.85 and not mob_state["sprint"]:
                        mob_state["sprint"] = True
                        mob_page.evaluate(
                            """() => {
                              const g = window.__pixtel;
                              // Explicitly toggle CHẠY sprint pill on
                              g.touchSprint = true;
                              document.getElementById("touch-btn-sprint")?.classList.add("on");
                              document.getElementById("touch-joy-base")?.classList.add("sprinting");
                            }"""
                        )
                    elif elapsed >= 1.4 and not mob_state["aim"]:
                        mob_state["aim"] = True
                        mob_page.evaluate(
                            """() => {
                              const g = window.__pixtel;
                              const sk = document.getElementById("touch-btn-skill");
                              sk?.classList.add("aiming");
                              g.updateMobileSkillAim(-0.95, -0.15, false);
                            }"""
                        )
                    elif elapsed >= 2.7 and not mob_state["fire"]:
                        mob_state["fire"] = True
                        mob_page.evaluate(
                            """() => {
                              const g = window.__pixtel;
                              const sk = document.getElementById("touch-btn-skill");
                              sk?.classList.remove("aiming", "cancel-aim");
                              g.commitMobileSkillAim();
                              g.touchMoveX = 0; g.touchMoveY = 0; g.touchSprint = false;
                              document.getElementById("touch-btn-sprint")?.classList.remove("on");
                              document.getElementById("touch-joy-base")?.classList.remove("active", "sprinting");
                              const jk = document.getElementById("touch-joy-knob");
                              if (jk) jk.style.transform = "translate(0px, 0px)";
                              g.mobileStartAttack(Math.PI);
                              g.mobileEndAttack();
                            }"""
                        )
                    elif elapsed >= 3.4:
                        mob_page.evaluate(
                            """() => {
                              const g = window.__pixtel;
                              g.mobileStartAttack();
                              g.mobileEndAttack();
                            }"""
                        )

                seg_act5 = mob_recorder.record(
                    "act5_mobile",
                    duration_sec=4.8,
                    target_fps=25.0,
                    step_fn=mob_step,
                    shot_at=(2.1, DOCS_MEDIA / "mobile-twin-stick.png"),
                )
                mob_recorder.close()
                mob_ctx.close()
                ctxs[0].close()

            finally:
                browser.close()
    finally:
        for proc in (vite, srv):
            if proc.poll() is None:
                try:
                    os.killpg(os.getpgid(proc.pid), signal.SIGTERM)
                except Exception:
                    proc.terminate()
                try:
                    proc.wait(timeout=4.0)
                except subprocess.TimeoutExpired:
                    try:
                        os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
                    except Exception:
                        proc.kill()

    # ========================================================================
    # COMPOSE OVERLAYS, AUDIO, MP4s, SHORTS & GIFs
    # ========================================================================
    # Compile intermediate 1280x720 30fps silent video clips for each segment
    seg_mp4s: dict[str, Path] = {}
    all_segs: list[tuple[RecordedSegment, str]] = []
    if seg_act0 is not None:
        all_segs.append((seg_act0, "fps=30,scale=1280:720:flags=neighbor,format=yuv420p"))
    all_segs.extend([
        (seg_act1, "fps=30,scale=1280:720:flags=neighbor,format=yuv420p"),
        (seg_act2, "fps=30,scale=1280:720:flags=neighbor,format=yuv420p"),
        (seg_act3a, "fps=30,scale=1280:720:flags=neighbor,format=yuv420p"),
        (seg_act3b, "fps=30,scale=1280:720:flags=neighbor,format=yuv420p"),
        (seg_act4a, "fps=30,scale=1280:720:flags=neighbor,format=yuv420p"),
        (seg_act4b_card, "fps=30,scale=1280:720:flags=neighbor,format=yuv420p"),
        (seg_act4b_fx, "fps=30,scale=1280:720:flags=neighbor,format=yuv420p"),
        (seg_act4b_inv, "fps=30,scale=1280:720:flags=neighbor,format=yuv420p"),
        (seg_act4b_forge, "fps=30,scale=1280:720:flags=neighbor,format=yuv420p"),
        (seg_act4b_map, "fps=30,scale=1280:720:flags=neighbor,format=yuv420p"),
        (seg_act5, "fps=30,scale=1266:585:flags=neighbor,pad=1280:720:7:67:color=#090712,format=yuv420p"),
    ])
    for seg, vf in all_segs:
        mp4_p = clips_dir / f"{seg.name}.mp4"
        compile_segment_mp4(seg, mp4_p, vf=vf)
        seg_mp4s[seg.name] = mp4_p
    return seg_mp4s


def package_media(work_dir: Path, seg_mp4s: dict[str, Path]) -> None:
    clips_dir = work_dir / "clips"
    overlay_dir = work_dir / "overlays"
    audio_dir = work_dir / "audio"
    DOCS_MEDIA.mkdir(parents=True, exist_ok=True)
    MKT_VIDEOS.mkdir(parents=True, exist_ok=True)

    print("[post] Rendering v4.7.2 trailer overlays & outro end card...")
    ensure_overlay_assets(overlay_dir)

    # Outro 4.0s clip from Chromium-rendered outro_16x9.png
    outro_mp4 = clips_dir / "act6_outro.mp4"
    subprocess.run(
        [
            "ffmpeg", "-y", "-loop", "1", "-t", "4.0", "-i", str(overlay_dir / "outro_16x9.png"),
            "-vf", "fps=30,fade=t=in:st=0:d=0.35,fade=t=out:st=3.4:d=0.60,format=yuv420p",
            "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-r", "30",
            str(outro_mp4),
        ],
        check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )

    def probe_dur(p: Path) -> float:
        r = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(p)],
            check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
        )
        return float(r.stdout.strip())

    has_intro = "act0_intro" in seg_mp4s and seg_mp4s["act0_intro"].is_file()
    intro_cut_mp4 = clips_dir / "act0_intro_cut.mp4"
    d0_full = 0.0
    d0 = 0.0
    if has_intro:
        d0_full = probe_dur(seg_mp4s["act0_intro"])
        # Punchy Beat 2 -> Beat 3 THE ERASER Clash -> Beat 4 reveal (4.6s) to open trailer/demo!
        ss_intro = max(0.0, min(2.6, d0_full - 4.6))
        subprocess.run(
            [
                "ffmpeg", "-y", "-ss", f"{ss_intro:.2f}", "-t", "4.6", "-i", str(seg_mp4s["act0_intro"]),
                "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-r", "30", "-pix_fmt", "yuv420p",
                str(intro_cut_mp4),
            ],
            check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        )
        d0 = probe_dur(intro_cut_mp4)

    d1 = probe_dur(seg_mp4s["act1_awakening"])
    d2 = probe_dur(seg_mp4s["act2_coop_boss"])
    d3a = probe_dur(seg_mp4s["act3a_pads"])
    d3b = probe_dur(seg_mp4s["act3b_obby"])
    d4a = probe_dur(seg_mp4s["act4a_town"])
    d4_ui = sum(probe_dur(seg_mp4s[k]) for k in ("act4b_card", "act4b_fx", "act4b_inv", "act4b_forge", "act4b_map"))
    d5 = probe_dur(seg_mp4s["act5_mobile"])
    d6 = probe_dur(outro_mp4)

    t_act1 = d0
    t_act2 = t_act1 + d1
    t_act3 = t_act2 + d2
    t_act4 = t_act3 + d3a + d3b
    t_act5 = t_act4 + d4a + d4_ui
    t_act6 = t_act5 + d5
    total_trailer = t_act6 + d6

    cues_json = audio_dir / "cues.json"
    audio_dir.mkdir(parents=True, exist_ok=True)
    trailer_bgm: list[dict[str, Any]] = []
    if has_intro:
        trailer_bgm.append({"track": "login", "duration": d0})
    trailer_bgm.extend([
        {"track": "meadow", "duration": d1},
        {"track": "boss", "duration": d2},
        {"track": "quartz", "duration": d3a + d3b},
        {"track": "town", "duration": d4a + d4_ui + d5 + d6 + 1.0},
    ])
    cues_data: dict[str, Any] = {
        "trailer_16x9": {
            "duration": total_trailer,
            "bgm_segments": trailer_bgm,
            "sfx": [
                *([{"file": "boss_roar_warden.ogg", "at": 2.1, "vol": 0.85}, {"file": "waypoint_chime.ogg", "at": max(0.5, d0 - 0.8), "vol": 0.90}] if has_intro else []),
                {"file": "waypoint_chime.ogg", "at": t_act1 + 2.25, "vol": 0.95},
                {"file": "boss_roar_warden.ogg", "at": t_act2 + 0.4, "vol": 1.00},
                {"file": "coop_ping.ogg", "at": t_act2 + 3.8, "vol": 0.85},
                {"file": "waypoint_chime.ogg", "at": t_act2 + 5.6, "vol": 0.90},
                {"file": "chest_open.ogg", "at": t_act2 + 9.2, "vol": 0.95},
                {"file": "coop_ping.ogg", "at": t_act3 + 0.4, "vol": 0.90},
                {"file": "waypoint_chime.ogg", "at": t_act3 + 4.4, "vol": 0.95},
                {"file": "coop_ping.ogg", "at": t_act3 + d3a + 0.5, "vol": 0.85},
                {"file": "chest_open.ogg", "at": t_act3 + d3a + 4.5, "vol": 0.95},
                {"file": "coop_ping.ogg", "at": t_act4 + 0.6, "vol": 0.88},
                {"file": "chest_open.ogg", "at": t_act4 + 3.5, "vol": 0.95},
                {"file": "forge_anvil.ogg", "at": t_act4 + d4a + 3.3, "vol": 0.95},
                {"file": "waypoint_chime.ogg", "at": t_act6 + 0.3, "vol": 0.92},
            ],
        },
        "demo_16x9": {
            "duration": total_trailer,
            "bgm_segments": trailer_bgm,
            "sfx": [
                *([{"file": "waypoint_chime.ogg", "at": max(0.5, d0 - 0.8), "vol": 0.88}] if has_intro else []),
                {"file": "waypoint_chime.ogg", "at": t_act1 + 2.25, "vol": 0.95},
                {"file": "boss_roar_warden.ogg", "at": t_act2 + 0.4, "vol": 1.00},
                {"file": "chest_open.ogg", "at": t_act2 + 9.2, "vol": 0.95},
                {"file": "coop_ping.ogg", "at": t_act3 + 0.4, "vol": 0.90},
                {"file": "waypoint_chime.ogg", "at": t_act3 + 4.4, "vol": 0.95},
                {"file": "chest_open.ogg", "at": t_act3 + d3a + 4.5, "vol": 0.95},
                {"file": "forge_anvil.ogg", "at": t_act4 + d4a + 3.3, "vol": 0.95},
                {"file": "waypoint_chime.ogg", "at": t_act6 + 0.3, "vol": 0.92},
            ],
        },
        "short_puzzles_9x16": {
            "duration": d3a + d3b + 2.2,
            "bgm_segments": [
                {"track": "quartz", "duration": d3a + 0.8},
                {"track": "meadow", "duration": d3b + 2.5},
            ],
            "sfx": [
                {"file": "coop_ping.ogg", "at": 0.5, "vol": 0.95},
                {"file": "waypoint_chime.ogg", "at": 4.4, "vol": 0.95},
                {"file": "coop_ping.ogg", "at": d3a + 0.5, "vol": 0.88},
                {"file": "chest_open.ogg", "at": d3a + 4.5, "vol": 1.00},
                {"file": "waypoint_chime.ogg", "at": d3a + d3b + 0.2, "vol": 0.92},
            ],
        },
        "short_community_9x16": {
            "duration": d4a + d4_ui + 2.0,
            "bgm_segments": [
                {"track": "town", "duration": d4a + d4_ui + 3.0},
            ],
            "sfx": [
                {"file": "coop_ping.ogg", "at": 0.6, "vol": 0.92},
                {"file": "chest_open.ogg", "at": 3.5, "vol": 0.95},
                {"file": "forge_anvil.ogg", "at": d4a + 3.3, "vol": 0.95},
                {"file": "waypoint_chime.ogg", "at": d4a + d4_ui + 0.2, "vol": 0.92},
            ],
        },
    }
    if has_intro:
        cues_data["intro_16x9"] = {
            "duration": d0_full,
            "bgm_segments": [{"track": "login", "duration": d0_full + 1.0}],
            "sfx": [
                {"file": "boss_roar_warden.ogg", "at": min(4.8, max(0.5, d0_full - 2.6)), "vol": 0.82},
                {"file": "waypoint_chime.ogg", "at": min(6.6, max(1.0, d0_full - 1.0)), "vol": 0.92},
            ],
        }
    cues_json.write_text(json.dumps(cues_data, indent=2), encoding="utf-8")
    subprocess.run(
        [sys.executable, str(SCRIPTS_MEDIA / "synth_pixtel_audio.py"), "--cues", str(cues_json), "--out-dir", str(audio_dir)],
        check=True,
    )

    ordered_clips: list[Path] = []
    if has_intro:
        ordered_clips.append(intro_cut_mp4)
    ordered_clips.extend([
        seg_mp4s["act1_awakening"],
        seg_mp4s["act2_coop_boss"],
        seg_mp4s["act3a_pads"],
        seg_mp4s["act3b_obby"],
        seg_mp4s["act4a_town"],
        seg_mp4s["act4b_card"],
        seg_mp4s["act4b_fx"],
        seg_mp4s["act4b_inv"],
        seg_mp4s["act4b_forge"],
        seg_mp4s["act4b_map"],
        seg_mp4s["act5_mobile"],
        outro_mp4,
    ])
    full_concat = clips_dir / "full_16x9.txt"
    full_concat.write_text("\n".join(f"file '{p.as_posix()}'" for p in ordered_clips) + "\n", encoding="utf-8")
    raw_16x9 = clips_dir / "raw_16x9.mp4"
    subprocess.run(
        ["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(full_concat), "-c", "copy", str(raw_16x9)],
        check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )

    def encode_final_mp4(
        in_video: Path,
        in_audio: Path,
        out_mp4: Path,
        vf_filter: Optional[str] = None,
        extra_inputs: Optional[list[str]] = None,
        max_mb: float = 11.2,
    ) -> None:
        for crf in (22, 24, 26, 28):
            cmd = ["ffmpeg", "-y", "-i", str(in_video), "-i", str(in_audio)]
            if extra_inputs:
                cmd.extend(extra_inputs)
            if vf_filter:
                cmd.extend(["-filter_complex", vf_filter, "-map", "[vout]", "-map", "1:a"])
            else:
                cmd.extend(["-map", "0:v", "-map", "1:a"])
            cmd.extend([
                "-c:v", "libx264", "-preset", "medium", "-crf", str(crf),
                "-r", "30", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-b:a", "128k", "-ar", "44100",
                "-shortest", "-movflags", "+faststart",
                str(out_mp4),
            ])
            subprocess.run(cmd, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            if out_mp4.stat().st_size <= int(max_mb * 1024 * 1024):
                break
        print(f"[mp4] {out_mp4.relative_to(REPO_ROOT)}: {out_mp4.stat().st_size / (1024*1024):.2f} MB")

    # 0. docs/media/intro-cinematic.mp4 (full 4-Beat 60fps Cinematic Intro with 64-step orchestral login overture)
    if has_intro:
        encode_final_mp4(
            seg_mp4s["act0_intro"],
            audio_dir / "intro_16x9.wav",
            DOCS_MEDIA / "intro-cinematic.mp4",
            max_mb=4.2,
        )

    # 1. docs/media/gameplay-demo.mp4 (under 10.5 MB for README/press portability)
    encode_final_mp4(raw_16x9, audio_dir / "demo_16x9.wav", DOCS_MEDIA / "gameplay-demo.mp4", max_mb=10.5)

    # 2. marketing/videos/pixtel-trailer-youtube-16x9.mp4
    if has_intro:
        ov_inputs = [
            "-i", str(overlay_dir / "overlay_act0.png"),
            "-i", str(overlay_dir / "overlay_act1.png"),
            "-i", str(overlay_dir / "overlay_act2.png"),
            "-i", str(overlay_dir / "overlay_act3.png"),
            "-i", str(overlay_dir / "overlay_act4.png"),
            "-i", str(overlay_dir / "overlay_act5.png"),
        ]
        fc_trailer = (
            f"[0:v][2:v]overlay=0:0:enable='between(t,0.2,{min(t_act1-0.3, 3.2):.2f})'[v0];"
            f"[v0][3:v]overlay=0:0:enable='between(t,{t_act1+0.3:.2f},{t_act1+3.6:.2f})'[v1];"
            f"[v1][4:v]overlay=0:0:enable='between(t,{t_act2+0.3:.2f},{t_act2+3.6:.2f})'[v2];"
            f"[v2][5:v]overlay=0:0:enable='between(t,{t_act3+0.3:.2f},{t_act3+3.6:.2f})'[v3];"
            f"[v3][6:v]overlay=0:0:enable='between(t,{t_act4+0.3:.2f},{t_act4+3.6:.2f})'[v4];"
            f"[v4][7:v]overlay=0:0:enable='between(t,{t_act5+0.2:.2f},{t_act5+3.4:.2f})'[vout]"
        )
    else:
        ov_inputs = [
            "-i", str(overlay_dir / "overlay_act1.png"),
            "-i", str(overlay_dir / "overlay_act2.png"),
            "-i", str(overlay_dir / "overlay_act3.png"),
            "-i", str(overlay_dir / "overlay_act4.png"),
            "-i", str(overlay_dir / "overlay_act5.png"),
        ]
        fc_trailer = (
            f"[0:v][2:v]overlay=0:0:enable='between(t,0.3,{min(t_act2-0.4, 3.6):.2f})'[v1];"
            f"[v1][3:v]overlay=0:0:enable='between(t,{t_act2+0.3:.2f},{t_act2+3.6:.2f})'[v2];"
            f"[v2][4:v]overlay=0:0:enable='between(t,{t_act3+0.3:.2f},{t_act3+3.6:.2f})'[v3];"
            f"[v3][5:v]overlay=0:0:enable='between(t,{t_act4+0.3:.2f},{t_act4+3.6:.2f})'[v4];"
            f"[v4][6:v]overlay=0:0:enable='between(t,{t_act5+0.2:.2f},{t_act5+3.4:.2f})'[vout]"
        )
    encode_final_mp4(
        raw_16x9,
        audio_dir / "trailer_16x9.wav",
        MKT_VIDEOS / "pixtel-trailer-youtube-16x9.mp4",
        vf_filter=fc_trailer,
        extra_inputs=ov_inputs,
        max_mb=11.8,
    )

    # 3. 9:16 Vertical Short 1: Co-op Puzzles + Obby Laser (720x1280)
    short1_concat = clips_dir / "short1.txt"
    short1_outro = clips_dir / "short1_outro.mp4"
    subprocess.run(
        ["ffmpeg", "-y", "-t", "2.2", "-i", str(outro_mp4), "-c", "copy", str(short1_outro)],
        check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    short1_concat.write_text(
        f"file '{seg_mp4s['act3a_pads'].as_posix()}'\n"
        f"file '{seg_mp4s['act3b_obby'].as_posix()}'\n"
        f"file '{short1_outro.as_posix()}'\n",
        encoding="utf-8",
    )
    short1_raw = clips_dir / "short1_raw.mp4"
    subprocess.run(
        ["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(short1_concat), "-c", "copy", str(short1_raw)],
        check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    fc_short1 = (
        "[0:v]crop=960:720:160:0,scale=720:540:flags=lanczos,pad=720:1280:0:358:color=#090712[base];"
        "[base][2:v]overlay=0:0[vout]"
    )
    encode_final_mp4(
        short1_raw,
        audio_dir / "short_puzzles_9x16.wav",
        MKT_VIDEOS / "pixtel-short-coop-puzzles-9x16.mp4",
        vf_filter=fc_short1,
        extra_inputs=["-i", str(overlay_dir / "short_puzzles_frame.png")],
    )

    # 4. 9:16 Vertical Short 2: Town Square Community + Calling Card + Forge (720x1280)
    short2_world_concat = clips_dir / "short2_world.txt"
    short2_ui_concat = clips_dir / "short2_ui.txt"
    short2_world = clips_dir / "short2_world.mp4"
    short2_ui = clips_dir / "short2_ui.mp4"
    short2_outro = clips_dir / "short2_outro.mp4"
    subprocess.run(
        ["ffmpeg", "-y", "-t", "2.0", "-i", str(outro_mp4), "-c", "copy", str(short2_outro)],
        check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    short2_world_concat.write_text(f"file '{seg_mp4s['act4a_town'].as_posix()}'\n", encoding="utf-8")
    short2_ui_concat.write_text(
        "\n".join(
            f"file '{seg_mp4s[k].as_posix()}'"
            for k in ("act4b_card", "act4b_fx", "act4b_inv", "act4b_forge", "act4b_map")
        ) + f"\nfile '{short2_outro.as_posix()}'\n",
        encoding="utf-8",
    )
    subprocess.run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(short2_world_concat), "-vf", "crop=720:720:280:0,pad=720:1280:0:268:color=#090712", "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", str(short2_world)], check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    subprocess.run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(short2_ui_concat), "-vf", "crop=960:720:160:0,scale=720:540:flags=lanczos,pad=720:1280:0:358:color=#090712", "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", str(short2_ui)], check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    short2_full_txt = clips_dir / "short2_full.txt"
    short2_full_txt.write_text(f"file '{short2_world.as_posix()}'\nfile '{short2_ui.as_posix()}'\n", encoding="utf-8")
    short2_raw = clips_dir / "short2_raw.mp4"
    subprocess.run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(short2_full_txt), "-c", "copy", str(short2_raw)], check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    encode_final_mp4(
        short2_raw,
        audio_dir / "short_community_9x16.wav",
        MKT_VIDEOS / "pixtel-short-community-vibe-9x16.mp4",
        vf_filter="[0:v][2:v]overlay=0:0[vout]",
        extra_inputs=["-i", str(overlay_dir / "short_community_frame.png")],
    )

    # 5. Encode 5 Crisp 640x360 GIFs (dither=none keeps pixel edges sharp & shrinks LZW size!)
    def encode_gif(in_mp4: Path, out_gif: Path, max_mb: float, max_dur: Optional[float] = None) -> None:
        pal = clips_dir / f"{out_gif.stem}_pal.png"
        for fps_val, colors in ((10, 96), (9, 64), (7, 48), (6, 32)):
            trim_args = ["-t", f"{max_dur:.1f}"] if max_dur else []
            subprocess.run(
                ["ffmpeg", "-y", *trim_args, "-i", str(in_mp4), "-vf", f"fps={fps_val},scale=640:360:flags=neighbor,palettegen=max_colors={colors}:stats_mode=diff", str(pal)],
                check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            )
            subprocess.run(
                ["ffmpeg", "-y", *trim_args, "-i", str(in_mp4), "-i", str(pal), "-lavfi", f"fps={fps_val},scale=640:360:flags=neighbor[x];[x][1:v]paletteuse=dither=none", str(out_gif)],
                check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            )
            if out_gif.stat().st_size <= int(max_mb * 1024 * 1024):
                break
        print(f"[gif] {out_gif.relative_to(REPO_ROOT)}: {out_gif.stat().st_size / (1024*1024):.2f} MB")

    # Dedicated 4-Beat 60fps Intro GIF
    if has_intro:
        encode_gif(seg_mp4s["act0_intro"], DOCS_MEDIA / "intro-cinematic.gif", max_mb=3.1)

    # Build a crisp ~16.5s highlight reel for gameplay-demo.gif covering Intro Clash + ALL 5 gameplay acts!
    hl_segs: list[tuple[str, Path, float, float]] = []
    if has_intro:
        hl_segs.append(("hl_0.mp4", seg_mp4s["act0_intro"], max(0.0, d0_full - 3.2), 2.8))
    hl_segs.extend([
        ("hl_1.mp4", seg_mp4s["act1_awakening"], 1.8, 2.8),
        ("hl_2.mp4", seg_mp4s["act2_coop_boss"], 4.2, 3.6),
        ("hl_3.mp4", seg_mp4s["act3a_pads"], 1.8, 2.8),
        ("hl_4.mp4", seg_mp4s["act4a_town"], 1.2, 2.6),
        ("hl_5.mp4", seg_mp4s["act5_mobile"], 0.8, 2.2),
    ])
    hl_paths: list[Path] = []
    for hname, src_mp4, ss_t, dur_t in hl_segs:
        hp = clips_dir / hname
        subprocess.run(
            ["ffmpeg", "-y", "-ss", f"{ss_t:.2f}", "-t", f"{dur_t:.2f}", "-i", str(src_mp4), "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p", str(hp)],
            check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        )
        hl_paths.append(hp)
    hl_txt = clips_dir / "hl_demo.txt"
    hl_txt.write_text("\n".join(f"file '{p.as_posix()}'" for p in hl_paths) + "\n", encoding="utf-8")
    hl_mp4 = clips_dir / "hl_demo.mp4"
    subprocess.run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(hl_txt), "-c", "copy", str(hl_mp4)], check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    encode_gif(hl_mp4, DOCS_MEDIA / "gameplay-demo.gif", max_mb=4.3)

    # Focused 6.5s Boss action clip for coop-combat-boss.gif
    boss_hl = clips_dir / "hl_boss.mp4"
    subprocess.run(
        ["ffmpeg", "-y", "-ss", "3.8", "-t", "6.8", "-i", str(seg_mp4s["act2_coop_boss"]), "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p", str(boss_hl)],
        check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    encode_gif(boss_hl, DOCS_MEDIA / "coop-combat-boss.gif", max_mb=2.85)

    puz_concat = clips_dir / "gif_puzzles.txt"
    puz_concat.write_text(f"file '{seg_mp4s['act3a_pads'].as_posix()}'\nfile '{seg_mp4s['act3b_obby'].as_posix()}'\n", encoding="utf-8")
    puz_mp4 = clips_dir / "gif_puzzles.mp4"
    subprocess.run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(puz_concat), "-c", "copy", str(puz_mp4)], check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    encode_gif(puz_mp4, DOCS_MEDIA / "coop-puzzles.gif", max_mb=2.85)

    comm_concat = clips_dir / "gif_comm.txt"
    comm_concat.write_text(f"file '{seg_mp4s['act4a_town'].as_posix()}'\nfile '{seg_mp4s['act4b_card'].as_posix()}'\nfile '{seg_mp4s['act4b_fx'].as_posix()}'\n", encoding="utf-8")
    comm_mp4 = clips_dir / "gif_comm.mp4"
    subprocess.run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(comm_concat), "-c", "copy", str(comm_mp4)], check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    encode_gif(comm_mp4, DOCS_MEDIA / "community-hub.gif", max_mb=2.85)

    # 6. Compose all 4 Key Art & Marketing PNGs using newly captured live screenshots!
    print("[cards] Composing v4.7.2 Key Art & Marketing PNGs from real captured screenshots...")
    subprocess.run([sys.executable, str(SCRIPTS_MEDIA / "compose_cards.py"), "--mode", "cards"], check=True)
    print("[done] Complete PIXTEL v4.7.2 promo suite built successfully!")


def run_suite(skip_pregame: bool = False, repack_only: bool = False) -> None:
    work_dir = Path("/tmp/pixtel_promo_work")
    clips_dir = work_dir / "clips"
    seg_names = (
        "act1_awakening",
        "act2_coop_boss",
        "act3a_pads",
        "act3b_obby",
        "act4a_town",
        "act4b_card",
        "act4b_fx",
        "act4b_inv",
        "act4b_forge",
        "act4b_map",
        "act5_mobile",
    )
    if repack_only:
        seg_mp4s = {name: clips_dir / f"{name}.mp4" for name in seg_names}
        intro_p = clips_dir / "act0_intro.mp4"
        if intro_p.is_file():
            seg_mp4s["act0_intro"] = intro_p
        for name, p in seg_mp4s.items():
            if not p.is_file():
                raise FileNotFoundError(f"Missing clip for --repack-only ({name}): {p}")
    else:
        if work_dir.exists():
            shutil.rmtree(work_dir)
        work_dir.mkdir(parents=True, exist_ok=True)
        seg_mp4s = capture_live_clips(work_dir, skip_pregame=skip_pregame)

    package_media(work_dir, seg_mp4s)


def main() -> None:
    parser = argparse.ArgumentParser(description="Record full PIXTEL v4.7.2 4-Beat Intro + 4P Co-op + Mobile promo suite.")
    parser.add_argument("--skip-pregame", action="store_true")
    parser.add_argument("--repack-only", action="store_true")
    args = parser.parse_args()
    run_suite(skip_pregame=args.skip_pregame, repack_only=args.repack_only)


if __name__ == "__main__":
    main()
