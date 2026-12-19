#!/usr/bin/env python3
"""
PIXTEL v4.4.4 — Authentic 16-Bit Key Art, Marketing Cards & Video Frame Composer.

Uses headless Chromium + Playwright with PIXTEL's real bundled fonts
(@fontsource-variable/pixelify-sans, @fontsource/be-vietnam-pro), real Carved-Bronze
UI assets (public/ui/*), and real captured screenshots (docs/media/*) to render:
  1. Key Art / Marketing PNGs (--mode cards):
     - public/og-banner.png (1200x630)
     - marketing/assets/youtube-thumbnail-1280x720.png (1280x720)
     - marketing/assets/itch-cover-630x500.png (630x500)
     - marketing/assets/social-square-1080x1080.png (1080x1080)
  2. Video Overlays & Vertical 9:16 Frames (--mode trailer-overlays):
     - Transparent 1280x720 act callout badges
     - Full-screen 1280x720 Act 6 Outro End Card
     - Transparent-window 720x1280 Carved-Bronze Vertical Short frames

ZERO AI-generated imagery is ever invoked.
"""

from __future__ import annotations

import argparse
import base64
from collections import deque
import io
from pathlib import Path
from typing import Optional

from PIL import Image
from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parents[2]
UI_DIR = REPO_ROOT / "public" / "ui"
MEDIA_DIR = REPO_ROOT / "docs" / "media"
MKT_ASSETS_DIR = REPO_ROOT / "marketing" / "assets"


def _b64_uri(path: Path, mime: str) -> str:
    data = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{data}"


def _img_uri(path: Path, fallback: Optional[Path] = None) -> str:
    chosen = path if path.is_file() else fallback
    if not chosen or not chosen.is_file():
        return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
    return _b64_uri(chosen, "image/png")


def _cutout_logo_uri(path: Path) -> str:
    """Flood-fills outer grey backdrop of login_logo.png to clean RGBA alpha=0 and crops tightly."""
    if not path.is_file():
        return _img_uri(path)
    im = Image.open(path).convert("RGBA")
    w, h = im.size
    px = im.load()
    vis = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        q.append((x, 0))
        q.append((x, h - 1))
    for y in range(h):
        q.append((0, y))
        q.append((w - 1, y))
    while q:
        x, y = q.popleft()
        if x < 0 or y < 0 or x >= w or y >= h:
            continue
        idx = y * w + x
        if vis[idx]:
            continue
        vis[idx] = 1
        r, g, b, a = px[x, y]
        if a < 40 or (max(r, g, b) - min(r, g, b) <= 22 and 75 <= r <= 198):
            px[x, y] = (0, 0, 0, 0)
            q.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    buf = io.BytesIO()
    im.save(buf, format="PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def _build_font_css() -> str:
    """Embeds PIXTEL's local @fontsource fonts via data URIs (falls back safely if pre-install)."""
    rules: list[str] = []
    px_dir = REPO_ROOT / "node_modules" / "@fontsource-variable" / "pixelify-sans" / "files"
    if px_dir.is_dir():
        for wf in sorted(px_dir.glob("*-latin-wght-normal.woff2")):
            rules.append(
                f"""@font-face {{
  font-family: 'Pixelify Sans';
  font-style: normal;
  font-weight: 400 700;
  src: url('{_b64_uri(wf, "font/woff2")}') format('woff2');
}}"""
            )
    bvp_dir = REPO_ROOT / "node_modules" / "@fontsource" / "be-vietnam-pro" / "files"
    if bvp_dir.is_dir():
        for weight in (400, 500, 600, 700):
            for subset in ("vietnamese", "latin"):
                wf = bvp_dir / f"be-vietnam-pro-{subset}-{weight}-normal.woff2"
                if wf.is_file():
                    rules.append(
                        f"""@font-face {{
  font-family: 'Be Vietnam Pro';
  font-style: normal;
  font-weight: {weight};
  src: url('{_b64_uri(wf, "font/woff2")}') format('woff2');
}}"""
                    )
    return "\n".join(rules)


def _shared_base_css() -> str:
    return (
        _build_font_css()
        + """
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body {
  width: 100%; height: 100%; overflow: hidden;
  font-family: 'Be Vietnam Pro', system-ui, sans-serif;
  color: #f6eedb;
  -webkit-font-smoothing: antialiased;
}
.px-font {
  font-family: 'Pixelify Sans', 'Be Vietnam Pro', monospace;
  letter-spacing: 0.03em;
}
.pixel-img { image-rendering: pixelated; }
.carved-frame {
  border: 4px solid #81604d;
  box-shadow:
    inset 0 0 0 2px #23170d,
    inset 0 2px 0 2px #a78c6f,
    0 0 0 3px #090712,
    0 10px 28px rgba(0, 0, 0, 0.72);
  position: relative;
}
.rivet {
  position: absolute; width: 8px; height: 8px;
  background: #faca10; border: 1px solid #23170d;
  box-shadow: inset -1px -1px 0 #b87b08;
  z-index: 20;
}
.rivet.tl { top: 4px; left: 4px; }
.rivet.tr { top: 4px; right: 4px; }
.rivet.bl { bottom: 4px; left: 4px; }
.rivet.br { bottom: 4px; right: 4px; }
.gold-pill {
  display: inline-flex; align-items: center; gap: 8px;
  padding: 6px 14px;
  background: linear-gradient(180deg, #faca10 0%, #e5a308 100%);
  color: #1c1207; font-weight: 800;
  border: 2px solid #23170d;
  box-shadow: inset 0 2px 0 #fff2a6, 0 3px 0 #090712;
  text-transform: uppercase;
}
.dark-chip {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 6px 12px;
  background: rgba(10, 10, 34, 0.90);
  border: 2px solid #81604d;
  box-shadow: inset 0 1px 0 rgba(167, 140, 111, 0.4), 0 3px 0 #05040c;
  color: #f6eedb; font-weight: 600; font-size: 14px;
}
.inset-shot {
  border: 3px solid #81604d;
  box-shadow: inset 0 0 0 1px #faca10, 0 6px 16px rgba(0, 0, 0, 0.7);
  overflow: hidden; background: #090712;
  position: relative;
}
.inset-shot img { width: 100%; height: 100%; object-fit: cover; display: block; }
.inset-tag {
  position: absolute; bottom: 0; left: 0; right: 0;
  background: rgba(9, 7, 18, 0.88);
  border-top: 2px solid #81604d;
  padding: 4px 8px; font-size: 12px; font-weight: 700; color: #ffe066;
  text-align: center;
}
"""
    )


def _optimize_png(path: Path, max_bytes: Optional[int] = None) -> None:
    im = Image.open(path)
    im.save(path, format="PNG", optimize=True)
    if max_bytes and path.stat().st_size > max_bytes and im.mode in ("RGB", "RGBA"):
        # Clean adaptive quantization preserving crisp pixel edges if over social cap
        q = im.convert("RGBA").quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
        q.save(path, format="PNG", optimize=True)


def _render_html_png(
    browser,
    html: str,
    width: int,
    height: int,
    out_path: Path,
    transparent: bool = False,
    max_bytes: Optional[int] = None,
) -> None:
    ctx = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=1)
    page = ctx.new_page()
    page.set_content(html, wait_until="load")
    page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(out_path), omit_background=transparent)
    ctx.close()
    if not transparent:
        _optimize_png(out_path, max_bytes=max_bytes)
    disp = out_path.relative_to(REPO_ROOT) if out_path.is_relative_to(REPO_ROOT) else out_path
    print(f"[cards] Wrote {disp} ({width}x{height}, {out_path.stat().st_size // 1024} KB)")


def generate_cards() -> None:
    logo_uri = _cutout_logo_uri(UI_DIR / "login_logo.png")
    boss_uri = _img_uri(MEDIA_DIR / "coop-boss-raid.png", MEDIA_DIR / "combat-color-wave.png")
    intro_uri = _img_uri(MEDIA_DIR / "intro-boss-clash.png", MEDIA_DIR / "login-screen.png")
    puzzles_uri = _img_uri(MEDIA_DIR / "coop-puzzles.png", MEDIA_DIR / "combat-color-wave.png")
    town_uri = _img_uri(MEDIA_DIR / "community-town.png", MEDIA_DIR / "combat-color-wave.png")
    card_uri = _img_uri(MEDIA_DIR / "calling-card-studio.png", MEDIA_DIR / "inventory.png")
    wave_uri = _img_uri(MEDIA_DIR / "combat-color-wave.png")

    class_cards = [
        _img_uri(UI_DIR / "card_prism_knight.png"),
        _img_uri(UI_DIR / "card_chroma_mage.png"),
        _img_uri(UI_DIR / "card_chroma_ranger.png"),
        _img_uri(UI_DIR / "card_bit_rogue.png"),
        _img_uri(UI_DIR / "card_pixel_tinker.png"),
    ]
    base_css = _shared_base_css()

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        try:
            # 1. public/og-banner.png (1200x630)
            og_html = f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
{base_css}
body {{
  background: #0a0a22;
  display: flex; align-items: stretch;
}}
.root {{
  width: 1200px; height: 630px; position: relative; overflow: hidden;
  background: #0a0a22;
}}
.bg-right {{
  position: absolute; top: 0; right: 0; width: 840px; height: 630px;
  object-fit: cover; object-position: center;
}}
.scrim {{
  position: absolute; inset: 0;
  background:
    linear-gradient(90deg, #0a0a22 0%, #0a0a22 33%, rgba(10, 10, 34, 0.86) 49%, rgba(10, 10, 34, 0.16) 76%, rgba(10, 10, 34, 0.42) 100%),
    linear-gradient(180deg, rgba(10,10,34,0.45) 0%, transparent 25%, transparent 72%, rgba(9,7,18,0.88) 100%);
}}
.content {{
  position: relative; z-index: 10; width: 100%; height: 100%;
  padding: 36px 42px; display: flex; justify-content: space-between; align-items: stretch;
}}
.left {{
  width: 560px; display: flex; flex-direction: column; justify-content: space-between;
}}
.logo {{ height: 104px; width: auto; align-self: flex-start; filter: drop-shadow(0 6px 0 #090712); }}
.title {{
  font-size: 35px; line-height: 1.2; font-weight: 700; color: #f6eedb;
  text-shadow: 0 3px 0 #090712, 0 0 18px rgba(94, 242, 255, 0.25);
  margin-top: 8px;
}}
.title b {{ color: #ffe066; }}
.sub {{
  font-size: 17px; line-height: 1.45; color: #c7d6f5; margin-top: 8px;
}}
.chips {{
  display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px;
}}
.cta-row {{
  display: flex; align-items: center; gap: 14px;
}}
.url-pill {{
  padding: 8px 14px; background: rgba(10, 10, 34, 0.92);
  border: 2px solid #5ef2ff; color: #7cf5ff; font-weight: 700; font-size: 16px;
  box-shadow: 0 3px 0 #05040c;
}}
.right {{
  width: 490px; display: flex; flex-direction: column; justify-content: flex-end; align-items: flex-end; gap: 14px;
}}
.live-tag {{
  background: rgba(9, 7, 18, 0.9); border: 2px solid #44ee88; color: #70f0b4;
  padding: 5px 12px; font-size: 13px; font-weight: 700;
  box-shadow: 0 3px 0 #05040c;
}}
.inset-pair {{
  display: flex; gap: 14px;
}}
.inset-card {{ width: 230px; height: 132px; }}
</style></head><body>
<div class="root carved-frame">
  <span class="rivet tl"></span><span class="rivet tr"></span><span class="rivet bl"></span><span class="rivet br"></span>
  <img class="bg-right pixel-img" src="{boss_uri}" />
  <div class="scrim"></div>
  <div class="content">
    <div class="left">
      <div>
        <img class="logo pixel-img" src="{logo_uri}" />
        <div class="gold-pill px-font" style="margin-top:12px;font-size:14px;">★ PIXTEL v4.7.2 · ULTRA-HD 16-BIT CO-OP 2–4P</div>
        <h1 class="title">5 Hệ Phái · <b>9 Nguyên Tố</b><br/>420 Vật Phẩm &amp; Raid Boss 4P</h1>
        <p class="sub">Intro 60 FPS 4 Beat · 13 NPC PA1 · 27 Quái/Boss 3 Phase · 6 Cơ Chế Co-op · Đi bộ = 0 năng lượng!</p>
        <div class="chips">
          <span class="dark-chip">⚔ 366 Trang Bị · 196 Vũ Khí</span>
          <span class="dark-chip">🧩 6 Giải Đố Co-op</span>
          <span class="dark-chip">📱 PC &amp; Mobile PWA</span>
        </div>
      </div>
      <div class="cta-row">
        <span class="gold-pill" style="font-size:16px;padding:9px 18px;">▶ CHƠI MIỄN PHÍ</span>
        <span class="url-pill px-font">pixtel.pages.dev</span>
      </div>
    </div>
    <div class="right">
      <div class="live-tag px-font">● 100% REAL IN-ENGINE PIXEL GAMEPLAY · v4.7.2</div>
      <div class="inset-pair">
        <div class="inset-shot inset-card"><img src="{intro_uri}" /><div class="inset-tag">⚡ Intro 60 FPS · THE ERASER</div></div>
        <div class="inset-shot inset-card"><img src="{town_uri}" /><div class="inset-tag">🌈 13 NPC PA1 &amp; Quảng Trường</div></div>
      </div>
    </div>
  </div>
</div></body></html>"""
            _render_html_png(
                browser, og_html, 1200, 630, REPO_ROOT / "public" / "og-banner.png", max_bytes=950_000
            )
            MKT_ASSETS_DIR.mkdir(parents=True, exist_ok=True)
            (MKT_ASSETS_DIR / "og-banner-1200x630.png").write_bytes((REPO_ROOT / "public" / "og-banner.png").read_bytes())

            # 2. marketing/assets/youtube-thumbnail-1280x720.png (1280x720)
            yt_html = f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
{base_css}
.root {{
  width: 1280px; height: 720px; position: relative; overflow: hidden; background: #090712;
}}
.bg {{
  position: absolute; inset: 0; width: 1280px; height: 720px; object-fit: cover;
  transform: scale(1.06); transform-origin: 64% 48%;
}}
.scrim {{
  position: absolute; inset: 0;
  background:
    linear-gradient(96deg, rgba(9, 7, 18, 0.92) 0%, rgba(10, 10, 34, 0.72) 34%, rgba(10, 10, 34, 0.10) 64%, rgba(9, 7, 18, 0.25) 100%),
    linear-gradient(180deg, rgba(9, 7, 18, 0.45) 0%, transparent 25%, transparent 72%, rgba(9, 7, 18, 0.75) 100%);
}}
.panel {{
  position: relative; z-index: 10; width: 100%; height: 100%; padding: 40px 48px;
  display: flex; flex-direction: column; justify-content: space-between;
}}
.top-row {{ display: flex; align-items: center; gap: 18px; }}
.logo {{ height: 88px; filter: drop-shadow(0 6px 0 #090712); }}
.hook {{
  max-width: 560px;
}}
.hook-big {{
  font-size: 62px; line-height: 1.08; font-weight: 800; color: #ffe066;
  text-shadow: 0 5px 0 #090712, -3px -3px 0 #090712, 3px -3px 0 #090712, -3px 3px 0 #090712, 3px 3px 0 #090712;
}}
.hook-sub {{
  margin-top: 14px; font-size: 32px; line-height: 1.22; font-weight: 700; color: #f6eedb;
  text-shadow: 0 4px 0 #090712;
}}
.hook-sub span {{ color: #5ef2ff; }}
.bot-row {{ display: flex; align-items: center; gap: 12px; }}
.inset-sm {{
  position: absolute; top: 36px; right: 42px; width: 256px; height: 144px; z-index: 12;
}}
</style></head><body>
<div class="root carved-frame">
  <span class="rivet tl"></span><span class="rivet tr"></span><span class="rivet bl"></span><span class="rivet br"></span>
  <img class="bg pixel-img" src="{boss_uri}" />
  <div class="scrim"></div>
  <div class="inset-shot inset-sm"><img src="{intro_uri}" /><div class="inset-tag">INTRO 60 FPS · THE ERASER</div></div>
  <div class="panel">
    <div class="top-row">
      <img class="logo pixel-img" src="{logo_uri}" />
      <span class="gold-pill px-font" style="font-size:18px;padding:8px 16px;">v4.7.2 ULTRA-HD · 4P CO-OP!</span>
    </div>
    <div class="hook">
      <div class="hook-big">ULTRA-HD<br/>RAID BOSS 4P!</div>
      <div class="hook-sub">5 Hệ Phái · <span>420 Vật Phẩm</span><br/>Chơi Free Ngay Trên Web</div>
    </div>
    <div class="bot-row">
      <span class="dark-chip" style="font-size:17px;border-color:#5ef2ff;color:#5ef2ff;">⚔ 28+1 Phản Ứng · 3 Phase Boss</span>
      <span class="dark-chip" style="font-size:17px;border-color:#44ee88;color:#70f0b4;">📱 PC &amp; Mobile PWA</span>
    </div>
  </div>
</div></body></html>"""
            _render_html_png(
                browser, yt_html, 1280, 720, MKT_ASSETS_DIR / "youtube-thumbnail-1280x720.png", max_bytes=1_500_000
            )

            # 3. marketing/assets/itch-cover-630x500.png (630x500)
            cards_html = "".join(
                f'<img class="cls-card pixel-img" src="{u}" />' for u in class_cards
            )
            itch_html = f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
{base_css}
.root {{
  width: 630px; height: 500px; position: relative; overflow: hidden; background: #0a0a22;
  display: flex; flex-direction: column; align-items: center; justify-content: space-between;
  padding: 18px 20px 16px;
}}
.bg {{
  position: absolute; inset: 0; width: 630px; height: 500px; object-fit: cover; opacity: 0.35;
}}
.scrim {{
  position: absolute; inset: 0;
  background: radial-gradient(circle at 50% 44%, rgba(16, 20, 48, 0.45) 0%, rgba(9, 7, 18, 0.94) 86%);
}}
.top {{ position: relative; z-index: 10; display: flex; flex-direction: column; align-items: center; gap: 6px; }}
.logo {{ height: 76px; filter: drop-shadow(0 4px 0 #090712); }}
.sub {{ font-size: 14px; font-weight: 700; color: #ffe066; text-shadow: 0 2px 0 #090712; }}
.mid-shot {{ position: relative; z-index: 10; width: 420px; height: 212px; }}
.cards-row {{
  position: relative; z-index: 10; display: flex; gap: 8px; align-items: flex-end; justify-content: center;
}}
.cls-card {{
  width: 68px; height: 68px; object-fit: cover; object-position: 50% 18%;
  border: 2px solid #81604d;
  box-shadow: 0 4px 0 #090712; background: #121024;
}}
.foot {{
  position: relative; z-index: 10;
  font-size: 12px; padding: 5px 14px;
}}
</style></head><body>
<div class="root carved-frame">
  <span class="rivet tl"></span><span class="rivet tr"></span><span class="rivet bl"></span><span class="rivet br"></span>
  <img class="bg pixel-img" src="{wave_uri}" />
  <div class="scrim"></div>
  <div class="top">
    <img class="logo pixel-img" src="{logo_uri}" />
    <div class="sub">PIXTEL v4.7.2 · Ultra-HD 16-Bit Co-op 2–4P Action RPG</div>
  </div>
  <div class="inset-shot mid-shot">
    <img src="{boss_uri}" style="object-position: center top;" />
    <div class="inset-tag">420 VẬT PHẨM · 10 BẢN ĐỒ · 8 BOSS · 6 GIẢI ĐỐ CO-OP</div>
  </div>
  <div class="cards-row">{cards_html}</div>
  <div class="gold-pill px-font foot">FREE IN BROWSER · PC &amp; MOBILE PWA</div>
</div></body></html>"""
            _render_html_png(
                browser, itch_html, 630, 500, MKT_ASSETS_DIR / "itch-cover-630x500.png", max_bytes=900_000
            )

            # 4. marketing/assets/social-square-1080x1080.png (1080x1080)
            sq_html = f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
{base_css}
.root {{
  width: 1080px; height: 1080px; position: relative; overflow: hidden;
  background: linear-gradient(180deg, #10122a 0%, #090712 100%);
  padding: 28px; display: flex; flex-direction: column; justify-content: space-between;
}}
.hdr {{
  display: flex; align-items: center; justify-content: space-between; gap: 18px;
  padding: 16px 22px; background: rgba(24, 18, 38, 0.92);
  border: 3px solid #81604d; box-shadow: inset 0 2px 0 #a78c6f, 0 5px 0 #05040c;
}}
.logo {{ height: 84px; }}
.hdr-copy {{ flex: 1; text-align: right; }}
.hdr-title {{ font-size: 26px; font-weight: 800; color: #ffe066; text-shadow: 0 3px 0 #090712; }}
.hdr-sub {{ font-size: 16px; color: #d8e5ff; margin-top: 4px; }}
.hero-shot {{ width: 100%; height: 470px; }}
.hero-shot img {{ object-position: center top; }}
.hero-shot .inset-tag {{ font-size: 16px; padding: 8px 14px; color: #ffe066; }}
.grid3 {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }}
.mini-shot {{ height: 224px; }}
.mini-shot .inset-tag {{ font-size: 14px; padding: 6px 8px; }}
.footer {{
  display: flex; align-items: center; justify-content: space-between;
  padding: 12px 20px; background: #141126; border: 3px solid #81604d;
}}
</style></head><body>
<div class="root carved-frame">
  <span class="rivet tl"></span><span class="rivet tr"></span><span class="rivet bl"></span><span class="rivet br"></span>
  <div class="hdr">
    <img class="logo pixel-img" src="{logo_uri}" />
    <div class="hdr-copy">
      <div class="hdr-title">PIXTEL v4.7.2 · ULTRA-HD AETHEL-16</div>
      <div class="hdr-sub">5 Hệ Phái · 420 Vật Phẩm · 9 Nguyên Tố · Co-op 2–4P</div>
    </div>
  </div>
  <div class="inset-shot hero-shot">
    <img src="{boss_uri}" />
    <div class="inset-tag">⚔ RAID BOSS 3 PHASE CO-OP 4P · CỘNG HƯỞNG TỔ ĐỘI · CỨU ĐỒNG ĐỘI [F]</div>
  </div>
  <div class="grid3">
    <div class="inset-shot mini-shot"><img src="{intro_uri}" /><div class="inset-tag">⚡ Intro 60 FPS · THE ERASER</div></div>
    <div class="inset-shot mini-shot"><img src="{puzzles_uri}" /><div class="inset-tag">🧩 6 Cơ Chế Giải Đố Co-op</div></div>
    <div class="inset-shot mini-shot"><img src="{card_uri}" /><div class="inset-tag">🪪 Danh Thiếp [C] &amp; 20 Ấn Ký</div></div>
  </div>
  <div class="footer">
    <span class="gold-pill" style="font-size:18px;padding:8px 18px;">▶ CHƠI MIỄN PHÍ KHÔNG CẦN CÀI ĐẶT</span>
    <span class="px-font" style="font-size:20px;color:#5ef2ff;font-weight:700;">pixtel.pages.dev · PC &amp; Mobile PWA</span>
  </div>
</div></body></html>"""
            _render_html_png(
                browser, sq_html, 1080, 1080, MKT_ASSETS_DIR / "social-square-1080x1080.png", max_bytes=1_500_000
            )
        finally:
            browser.close()


def generate_trailer_overlays(out_dir: Path, backdrop_path: Optional[Path] = None) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    logo_uri = _cutout_logo_uri(UI_DIR / "login_logo.png")
    backdrop_uri = _img_uri(
        backdrop_path if backdrop_path else MEDIA_DIR / "community-town.png",
        MEDIA_DIR / "combat-color-wave.png",
    )
    base_css = _shared_base_css()

    act_banners = [
        ("overlay_act0.png", "INTRO ĐIỆN ẢNH 16-BIT · 60 FPS", "4 Beat mượt tuyệt đối · 5 Anh Hùng đối chưởng THE ERASER"),
        ("overlay_act1.png", "HỒI I · THẾ GIỚI ULTRA-HD & 5 TÀI NGUYÊN", "Thắp sáng Trụ Sắc Màu · 196 Vũ Khí · Đi bộ = 0 năng lượng"),
        ("overlay_act2.png", "HỒI II · RAID BOSS 3 PHASE CO-OP 2–4P", "28+1 Phản Ứng · Cộng Hưởng Tổ Đội · Cứu đồng đội [F]"),
        ("overlay_act3.png", "HỒI III · 6 CƠ CHẾ GIẢI ĐỐ TỔ ĐỘI", "Ô Nguyên Tố · Mạch Cổ Ngữ · Vượt Laser Obby 1–4P"),
        ("overlay_act4.png", "HỒI IV · 13 NPC PA1 · 420 VẬT PHẨM · DANH THIẾP [C]", "Chạy miễn phí Làng An Toàn · Đại Kho Trang Bị & Lò Rèn"),
        ("overlay_act5.png", "HỒI V · MOBILE PWA TWIN-STICK", "Đi bộ = 0 năng lượng · Nút CHẠY riêng & Kéo ngắm [E]"),
    ]

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        try:
            # 1. Transparent 1280x720 lower-left chapter callout overlays
            for fname, title, sub in act_banners:
                html = f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
{base_css}
html, body {{ background: transparent !important; }}
.stage {{ width: 1280px; height: 720px; position: relative; background: transparent; }}
.pill {{
  position: absolute; left: 24px; bottom: 92px;
  display: inline-flex; flex-direction: column; gap: 3px;
  padding: 10px 18px;
  background: rgba(10, 10, 34, 0.90);
  border: 3px solid #81604d;
  box-shadow: inset 0 0 0 1px #faca10, 0 5px 0 #05040c;
}}
.t {{ font-size: 19px; font-weight: 800; color: #ffe066; text-shadow: 0 2px 0 #090712; }}
.s {{ font-size: 14px; font-weight: 600; color: #d8e6ff; }}
</style></head><body>
<div class="stage">
  <div class="pill">
    <div class="t">{title}</div>
    <div class="s">{sub}</div>
  </div>
</div></body></html>"""
                _render_html_png(browser, html, 1280, 720, out_dir / fname, transparent=True)

            # 2. Full-screen 1280x720 Act 6 Outro End Card
            outro_html = f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
{base_css}
.root {{
  width: 1280px; height: 720px; position: relative; overflow: hidden; background: #090712;
  display: flex; align-items: center; justify-content: center;
}}
.bg {{ position: absolute; inset: 0; width: 1280px; height: 720px; object-fit: cover; filter: brightness(0.34) contrast(1.1); }}
.scrim {{
  position: absolute; inset: 0;
  background: radial-gradient(circle at 50% 45%, rgba(28, 22, 54, 0.45) 0%, rgba(9, 7, 18, 0.92) 80%);
}}
.card {{
  position: relative; z-index: 10; width: 880px; padding: 38px 46px;
  background: rgba(12, 11, 32, 0.94); text-align: center;
  display: flex; flex-direction: column; align-items: center; gap: 16px;
}}
.logo {{ height: 112px; filter: drop-shadow(0 6px 0 #090712); }}
.ver {{ font-size: 18px; padding: 6px 18px; }}
.feats {{ font-size: 22px; font-weight: 700; color: #f6eedb; line-height: 1.45; }}
.feats b {{ color: #5ef2ff; }}
.cta-row {{ display: flex; gap: 16px; align-items: center; margin-top: 6px; }}
.url {{
  padding: 12px 24px; background: #0a0a22; border: 3px solid #5ef2ff;
  color: #7cf5ff; font-size: 24px; font-weight: 700;
  box-shadow: 0 4px 0 #05040c;
}}
</style></head><body>
<div class="root">
  <img class="bg pixel-img" src="{backdrop_uri}" />
  <div class="scrim"></div>
  <div class="card carved-frame">
    <span class="rivet tl"></span><span class="rivet tr"></span><span class="rivet bl"></span><span class="rivet br"></span>
    <img class="logo pixel-img" src="{logo_uri}" />
    <div class="gold-pill px-font ver">PIXTEL v4.7.2 · ULTRA-HD 16-BIT · CHƠI MIỄN PHÍ</div>
    <div class="feats">5 Hệ Phái · <b>420 Vật Phẩm (366 Trang Bị)</b> · 6 Cơ Chế Co-op 2–4P<br/>Intro 60 FPS · 13 NPC PA1 · 27 Quái/Boss 3 Phase &amp; Mobile PWA</div>
    <div class="cta-row">
      <span class="gold-pill" style="font-size:22px;padding:12px 26px;">▶ CHƠI NGAY</span>
      <span class="url px-font">pixtel.pages.dev</span>
    </div>
  </div>
</div></body></html>"""
            _render_html_png(browser, outro_html, 1280, 720, out_dir / "outro_16x9.png")

            # 3. Vertical 9:16 (720x1280) Carved-Bronze Transparent-Cutout Frames
            shorts_specs = [
                (
                    "short_puzzles_frame.png",
                    "PIXTEL v4.7.2 · CO-OP 2–4 NGƯỜI!",
                    "Đừng đi Co-op nếu chưa biết<br/><span>2 cơ chế giải đố này!</span>",
                    [("🔮 Ô Nguyên Tố Mở Ấn", "#5ef2ff"), ("⚡ Mạch Cổ Ngữ", "#ffe066"), ("🏃 Vượt Laser Obby", "#70f0b4")],
                    "Chơi Free cùng hội bạn ngay trên trình duyệt",
                ),
                (
                    "short_community_frame.png",
                    "PIXTEL v4.7.2 · QUẢNG TRƯỜNG & 420 VẬT PHẨM",
                    "Khi quảng trường PIXTEL<br/><span>có hội bạn chất!</span>",
                    [("🌈 13 NPC PA1 & Vệt Chạy", "#ff85d8"), ("🪪 8 Bảng Tên", "#ffe066"), ("⚔ 366 Trang Bị & Quà Đội", "#70f0b4")],
                    "Tạo Danh Thiếp & Vào Hội tại pixtel.pages.dev",
                ),
            ]
            for fname, badge, hook_html, chips, foot_sub in shorts_specs:
                chips_html = "".join(
                    f'<span class="dark-chip" style="border-color:{c};color:{c};font-size:15px;">{lbl}</span>'
                    for lbl, c in chips
                )
                s_html = f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
{base_css}
html, body {{ background: transparent !important; }}
.shell {{ width: 720px; height: 1280px; position: relative; background: transparent; }}
.top-band {{
  position: absolute; top: 0; left: 0; right: 0; height: 268px;
  background: linear-gradient(180deg, #0b091c 0%, #14112c 88%, #221822 100%);
  border-bottom: 5px solid #81604d;
  box-shadow: inset 0 -2px 0 #faca10;
  padding: 24px 28px 18px;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
  text-align: center;
}}
.top-meta {{ display: flex; align-items: center; gap: 14px; }}
.logo {{ height: 48px; }}
.hook {{
  font-size: 32px; line-height: 1.22; font-weight: 800; color: #f6eedb;
  text-shadow: 0 3px 0 #090712;
}}
.hook span {{ color: #ffe066; }}
.window-border {{
  position: absolute; top: 268px; left: 0; width: 720px; height: 720px;
  border-left: 6px solid #81604d; border-right: 6px solid #81604d;
  box-shadow: inset 0 0 0 2px #23170d;
  pointer-events: none;
}}
.bot-band {{
  position: absolute; top: 988px; left: 0; right: 0; bottom: 0;
  background: linear-gradient(180deg, #1b1420 0%, #0d0a1c 22%, #080712 100%);
  border-top: 5px solid #81604d;
  box-shadow: inset 0 2px 0 #faca10;
  padding: 22px 26px 26px;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px;
  text-align: center;
}}
.chips {{ display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }}
.foot-sub {{ font-size: 17px; color: #c8d7f5; font-weight: 600; }}
.cta-row {{ display: flex; align-items: center; gap: 14px; }}
.url {{
  padding: 10px 18px; background: #0a0a22; border: 2px solid #5ef2ff;
  color: #7cf5ff; font-size: 20px; font-weight: 700;
}}
</style></head><body>
<div class="shell">
  <div class="top-band">
    <div class="top-meta">
      <img class="logo pixel-img" src="{logo_uri}" />
      <span class="gold-pill px-font" style="font-size:14px;">{badge}</span>
    </div>
    <div class="hook">{hook_html}</div>
  </div>
  <div class="window-border">
    <span class="rivet tl"></span><span class="rivet tr"></span><span class="rivet bl"></span><span class="rivet br"></span>
  </div>
  <div class="bot-band">
    <div class="chips">{chips_html}</div>
    <div class="foot-sub">{foot_sub}</div>
    <div class="cta-row">
      <span class="gold-pill" style="font-size:18px;padding:10px 20px;">▶ CHƠI NGAY</span>
      <span class="url px-font">pixtel.pages.dev</span>
    </div>
  </div>
</div></body></html>"""
                _render_html_png(browser, s_html, 720, 1280, out_dir / fname, transparent=True)
        finally:
            browser.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Compose PIXTEL Key Art PNGs and Video Overlays.")
    parser.add_argument("--mode", choices=("cards", "trailer-overlays", "all"), default="cards")
    parser.add_argument("--overlay-dir", type=Path, default=Path("/tmp/pixtel_overlays"))
    parser.add_argument("--backdrop", type=Path, default=None)
    args = parser.parse_args()

    if args.mode in ("cards", "all"):
        generate_cards()
    if args.mode in ("trailer-overlays", "all"):
        generate_trailer_overlays(args.overlay_dir, args.backdrop)


if __name__ == "__main__":
    main()
