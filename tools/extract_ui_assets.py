#!/usr/bin/env python3
"""
Extract authentic 16-bit HD pixel assets from docs/ui-reference/ (1024x571 mockups):
1. Ensure docs/ui-reference/*.png exist (lossless PNGs converted from HD mockups) and generate
   2x nearest-neighbor upscales (2048x1142) in docs/ui-reference/upscaled/.
2. Cleanly inpaint AI-garbled Vietnamese text & static overlays while preserving crisp
   carved-bronze / dark-wood borders, parchment textures, and pixel gradients.
3. Export ALL 67 existing public/ui/*.png filenames PLUS the new HD 9-slice, icon, halo,
   loading pill, and 2-panel world map assets using Image.Resampling.NEAREST only.
4. Export sampled HD hex color palette into tools/extracted_palette.json.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Iterable, Tuple

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
REF_DIR = ROOT / "docs" / "ui-reference"
UPSCALED_DIR = REF_DIR / "upscaled"
PUBLIC_UI = ROOT / "public" / "ui"
TOOLS_DIR = ROOT / "tools"
UPLOAD_SRC_DIR = Path(
    r"C:/Users/ADMIN/.gemini/antigravity/brain/c00cccb2-8246-4434-9cc9-7a258e45c360/.user_uploaded"
)

UPSCALED_REF_SCALE = 2

MOCKUP_FILES = {
    "1_login.png": "media_1796480094354_d9b67150.jpg",
    "2_load_map.png": "media_1796480128359_d19fa37f.jpg",
    "3_chon_nhan_vat.png": "media_1796480194250_64ce4150.jpg",
    "4_hud.png": "media_1796480227090_d2bbada8.jpg",
    "5_kho_do.png": "media_1796480278621_da84b778.jpg",
    "6_nhiem_vu.png": "media_1796480309291_503d8c05.jpg",
    "8_ban_do.png": "media_1796480322789_3b753d23.jpg",
}


def to_hex(rgb: Iterable[int]) -> str:
    r, g, b = [int(v) for v in rgb][:3]
    return f"#{r:02x}{g:02x}{b:02x}"


def save_nearest(arr: np.ndarray, out_path: Path, scale: int = 1) -> None:
    """Save RGBA/RGB ndarray as PNG, scaling strictly with Image.Resampling.NEAREST."""
    mode = "RGBA" if arr.ndim == 3 and arr.shape[2] == 4 else "RGB"
    im = Image.fromarray(arr.astype(np.uint8), mode=mode)
    if scale > 1:
        im = im.resize(
            (im.width * scale, im.height * scale), Image.Resampling.NEAREST
        )
    out_path.parent.mkdir(parents=True, exist_ok=True)
    im.save(out_path, format="PNG")


def row_median_inpaint(
    arr: np.ndarray,
    box: Tuple[int, int, int, int],
    margin: int = 6,
    mode: str = "horiz",
    pad_top: int = 0,
    pad_bot: int = 0,
) -> None:
    """Replace box [x0,y0,x1,y1) using row-wise, col-wise, or ring median of clean margins."""
    h, w = arr.shape[:2]
    x0, y0, x1, y1 = [int(v) for v in box]
    x0, y0, x1, y1 = max(0, x0), max(0, y0), min(w, x1), min(h, y1)
    if x1 <= x0 or y1 <= y0:
        return
    if mode == "horiz":
        lx0 = max(0, x0 - margin)
        rx1 = min(w, x1 + margin)
        for y in range(y0, y1):
            samples = []
            if x0 > lx0:
                samples.append(arr[y, lx0:x0])
            if rx1 > x1:
                samples.append(arr[y, x1:rx1])
            if not samples:
                continue
            ref_px = np.concatenate(samples, axis=0)
            arr[y, x0:x1] = np.median(ref_px, axis=0).astype(arr.dtype)
    elif mode == "vert":
        ty0 = max(0, y0 - margin - pad_top)
        ty1 = max(0, y0 - pad_top)
        by0 = min(h, y1 + pad_bot)
        by1 = min(h, y1 + margin + pad_bot)
        for x in range(x0, x1):
            samples = []
            if ty1 > ty0:
                samples.append(arr[ty0:ty1, x])
            if by1 > by0:
                samples.append(arr[by0:by1, x])
            if not samples:
                continue
            ref_px = np.concatenate(samples, axis=0)
            arr[y0:y1, x] = np.median(ref_px, axis=0).astype(arr.dtype)
    elif mode == "ring":
        ring_parts = []
        if y0 > 0:
            ring_parts.append(arr[max(0, y0 - margin) : y0, x0:x1].reshape(-1, arr.shape[2]))
        if y1 < h:
            ring_parts.append(arr[y1 : min(h, y1 + margin), x0:x1].reshape(-1, arr.shape[2]))
        if x0 > 0:
            ring_parts.append(arr[y0:y1, max(0, x0 - margin) : x0].reshape(-1, arr.shape[2]))
        if x1 < w:
            ring_parts.append(arr[y0:y1, x1 : min(w, x1 + margin)].reshape(-1, arr.shape[2]))
        if ring_parts:
            ring = np.concatenate(ring_parts, axis=0)
            if len(ring):
                arr[y0:y1, x0:x1] = np.median(ring, axis=0).astype(arr.dtype)


def quantized_telea_inpaint(
    arr: np.ndarray,
    box: Tuple[int, int, int, int],
    mask_mode: str = "dark_or_bright",
    ring_pad: int = 8,
    luma_lo: int = 92,
    luma_hi: int = 198,
    dilate_iter: int = 2,
    median_ref: float | None = None,
    median_tol: float = 18.0,
) -> None:
    """Inpaint high-contrast text on textured backgrounds and snap to nearby palette colors."""
    h, w = arr.shape[:2]
    x0, y0, x1, y1 = [int(v) for v in box]
    x0, y0, x1, y1 = max(0, x0), max(0, y0), min(w, x1), min(h, y1)
    if x1 <= x0 or y1 <= y0:
        return
    rgb = arr[:, :, :3].copy()
    mask = np.zeros((h, w), dtype=np.uint8)
    sub = rgb[y0:y1, x0:x1].astype(np.float32)
    luma = sub.mean(axis=2)

    if mask_mode == "bright":
        local_mask = luma > luma_hi
    elif mask_mode == "dark":
        local_mask = luma < luma_lo
    elif mask_mode == "away_from_median":
        ref_luma = float(np.median(luma)) if median_ref is None else median_ref
        local_mask = np.abs(luma - ref_luma) > median_tol
    elif mask_mode == "all":
        local_mask = np.ones((y1 - y0, x1 - x0), dtype=bool)
    else:
        local_mask = (luma < luma_lo) | (luma > luma_hi)

    local_u8 = local_mask.astype(np.uint8) * 255
    if dilate_iter > 0:
        local_u8 = cv2.dilate(
            local_u8, np.ones((3, 3), dtype=np.uint8), iterations=dilate_iter
        )
    mask[y0:y1, x0:x1] = local_u8

    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    repaired_bgr = cv2.inpaint(bgr, mask, 5, cv2.INPAINT_TELEA)
    repaired_rgb = cv2.cvtColor(repaired_bgr, cv2.COLOR_BGR2RGB)

    px0, py0 = max(0, x0 - ring_pad), max(0, y0 - ring_pad)
    px1, py1 = min(w, x1 + ring_pad), min(h, y1 + ring_pad)
    patch = arr[py0:py1, px0:px1, :3]
    patch_mask = mask[py0:py1, px0:px1] == 0
    palette = patch[patch_mask]
    if len(palette) > 0:
        if len(palette) > 2048:
            step = max(1, len(palette) // 2048)
            palette = palette[::step]
        pal_f = palette.astype(np.float32)
        ys, xs = np.where(mask[y0:y1, x0:x1] > 0)
        if len(ys) > 0:
            cands = repaired_rgb[y0 + ys, x0 + xs].astype(np.float32)
            for start in range(0, len(cands), 512):
                chunk = cands[start : start + 512]
                d2 = np.sum((chunk[:, None, :] - pal_f[None, :, :]) ** 2, axis=2)
                idxs = np.argmin(d2, axis=1)
                arr[
                    y0 + ys[start : start + 512], x0 + xs[start : start + 512], :3
                ] = palette[idxs]
    else:
        arr[y0:y1, x0:x1, :3] = repaired_rgb[y0:y1, x0:x1]


def copy_patch(dst: np.ndarray, src: np.ndarray, dx: int, dy: int) -> None:
    sh, sw = src.shape[:2]
    dst[dy : dy + sh, dx : dx + sw, :3] = src[:, :, :3]


def build_9slice_frame(
    src: np.ndarray,
    box: Tuple[int, int, int, int],
    corner: int = 16,
    out_size: int = 96,
    interior_rgba: Tuple[int, int, int, int] | None = None,
    trim_outer_corner: int = 2,
) -> np.ndarray:
    """
    Assemble a crisp symmetric 9-slice frame of size out_size x out_size
    from a clean rectangular panel/frame region [x0, y0, x1, y1) in src.
    """
    x0, y0, x1, y1 = box
    panel = src[y0:y1, x0:x1].copy()
    ph, pw = panel.shape[:2]
    c = min(corner, pw // 3, ph // 3)
    out = np.zeros((out_size, out_size, 4), dtype=np.uint8)

    # 4 corners
    out[0:c, 0:c] = panel[0:c, 0:c]
    out[0:c, out_size - c : out_size] = panel[0:c, pw - c : pw]
    out[out_size - c : out_size, 0:c] = panel[ph - c : ph, 0:c]
    out[out_size - c : out_size, out_size - c : out_size] = panel[
        ph - c : ph, pw - c : pw
    ]

    # Top & bottom horizontal edge strips (sampled cleanly from center span)
    h_span_w = max(8, min(32, pw - 2 * c))
    h_sx = c + max(0, (pw - 2 * c - h_span_w) // 2)
    for x in range(c, out_size - c):
        sx = h_sx + ((x - c) % h_span_w)
        out[0:c, x] = panel[0:c, sx]
        out[out_size - c : out_size, x] = panel[ph - c : ph, sx]

    # Left & right vertical edge strips (sampled cleanly from center span)
    v_span_h = max(8, min(32, ph - 2 * c))
    v_sy = c + max(0, (ph - 2 * c - v_span_h) // 2)
    for y in range(c, out_size - c):
        sy = v_sy + ((y - c) % v_span_h)
        out[y, 0:c] = panel[sy, 0:c]
        out[y, out_size - c : out_size] = panel[sy, pw - c : pw]

    # Interior fill (transparent or solid panel fill)
    if interior_rgba is None:
        out[c : out_size - c, c : out_size - c] = 0
    else:
        out[c : out_size - c, c : out_size - c] = np.array(
            interior_rgba, dtype=np.uint8
        )

    # Trim tiny stepped outer corner pixels outside rounded/beveled frame
    if trim_outer_corner > 0:
        t = trim_outer_corner
        for dy in range(t):
            for dx in range(t - dy):
                out[dy, dx, 3] = 0
                out[dy, out_size - 1 - dx, 3] = 0
                out[out_size - 1 - dy, dx, 3] = 0
                out[out_size - 1 - dy, out_size - 1 - dx, 3] = 0
    return out


def extract_circular_button(
    arr: np.ndarray, box: Tuple[int, int, int, int], inset_trim: int = 2
) -> np.ndarray:
    """Crop a square region containing a circular medallion and mask outer corners to alpha=0."""
    x0, y0, x1, y1 = box
    crop = arr[y0:y1, x0:x1].copy()
    ch, cw = crop.shape[:2]
    cy, cx = (ch - 1) / 2.0, (cw - 1) / 2.0
    r = min(ch, cw) / 2.0 - inset_trim
    yy, xx = np.ogrid[:ch, :cw]
    dist = np.sqrt((yy - cy) ** 2 + (xx - cx) ** 2)
    crop[dist > r, 3] = 0
    return crop


def clean_icon_alpha(
    arr: np.ndarray,
    box: Tuple[int, int, int, int],
    bg_rgb: np.ndarray,
    dist_thresh: int = 44,
    pad: int = 1,
) -> np.ndarray:
    """Extract small HUD icon with clean alpha mask and remove tiny stray isolated pixels."""
    x0, y0, x1, y1 = box
    ico = arr[y0:y1, x0:x1].copy()
    dist_bg = np.abs(ico[:, :, :3].astype(np.int16) - bg_rgb.astype(np.int16)).sum(axis=2)
    fg = (dist_bg >= dist_thresh).astype(np.uint8)
    # Keep only significant connected components (>= 6 pixels) so stray border specks vanish
    num_lbl, labels, stats, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
    clean_fg = np.zeros_like(fg)
    for lbl in range(1, num_lbl):
        if stats[lbl, cv2.CC_STAT_AREA] >= 6:
            clean_fg[labels == lbl] = 1
    ico[clean_fg == 0, 3] = 0
    ys, xs = np.where(clean_fg > 0)
    if len(ys) > 0:
        cy0 = max(0, int(ys.min()) - pad)
        cy1 = min(ico.shape[0], int(ys.max()) + 1 + pad)
        cx0 = max(0, int(xs.min()) - pad)
        cx1 = min(ico.shape[1], int(xs.max()) + 1 + pad)
        ico = ico[cy0:cy1, cx0:cx1]
    return ico


def main() -> None:
    REF_DIR.mkdir(parents=True, exist_ok=True)
    UPSCALED_DIR.mkdir(parents=True, exist_ok=True)
    PUBLIC_UI.mkdir(parents=True, exist_ok=True)
    TOOLS_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Load 1024x571 HD mockups from docs/ui-reference/ (convert from upload only if missing)
    loaded: dict[str, np.ndarray] = {}
    for target_name, src_name in MOCKUP_FILES.items():
        dst = REF_DIR / target_name
        if not dst.exists():
            src = UPLOAD_SRC_DIR / src_name
            if src.exists():
                Image.open(src).convert("RGBA").save(dst, format="PNG")
        im = Image.open(dst).convert("RGBA")
        up = im.resize(
            (im.width * UPSCALED_REF_SCALE, im.height * UPSCALED_REF_SCALE),
            Image.Resampling.NEAREST,
        )
        up.save(UPSCALED_DIR / target_name, format="PNG")
        loaded[target_name] = np.array(im)

    im1 = loaded["1_login.png"]          # 1024x571
    im2 = loaded["2_load_map.png"]       # 1024x571
    im3 = loaded["3_chon_nhan_vat.png"]  # 1024x571
    im4 = loaded["4_hud.png"]            # 1024x571
    im5 = loaded["5_kho_do.png"]         # 1024x571
    im6 = loaded["6_nhiem_vu.png"]       # 1024x571
    im8 = loaded["8_ban_do.png"]         # 1024x571

    # =========================================================================
    # SHARED 9-SLICE FRAMES, BUTTONS, WELLS & BARS
    # =========================================================================
    # Carved-bronze hollow outer 9-slice frame (clean 16px border corners from 5_kho_do.png)
    inv_frame_src = im5[25:565, 68:994].copy()
    frame_outer = build_9slice_frame(
        inv_frame_src,
        (0, 0, inv_frame_src.shape[1], inv_frame_src.shape[0]),
        corner=20,
        out_size=96,
        interior_rgba=None,
        trim_outer_corner=3,
    )
    save_nearest(frame_outer, PUBLIC_UI / "frame_outer_bronze.png")

    # NEW: frame_bronze_9slice.png (clean 14px bronze border + rich dark-walnut interior)
    bronze_interior = np.median(
        im1[247:252, 380:620].reshape(-1, 4), axis=0
    ).astype(int)
    bronze_src = im1[237:430, 326:678].copy()
    bronze_src[15 : bronze_src.shape[0] - 15, 16 : bronze_src.shape[1] - 16] = np.array(
        [bronze_interior[0], bronze_interior[1], bronze_interior[2], 255], dtype=np.uint8
    )
    frame_bronze_9 = build_9slice_frame(
        bronze_src,
        (0, 0, bronze_src.shape[1], bronze_src.shape[0]),
        corner=18,
        out_size=96,
        interior_rgba=(bronze_interior[0], bronze_interior[1], bronze_interior[2], 248),
        trim_outer_corner=3,
    )
    save_nearest(frame_bronze_9, PUBLIC_UI / "frame_bronze_9slice.png")

    # NEW: frame_wood_9slice.png (clean dark-wood & ornate corner brackets from 3_chon_nhan_vat)
    wood_interior = np.median(
        im3[172:188, 820:980].reshape(-1, 4), axis=0
    ).astype(int)
    wood_src = im3[160:559, 796:1007].copy()
    # Replace bottom CTA area with clean top wood border mirrored before slicing
    wood_src[wood_src.shape[0] - 24 : wood_src.shape[0], :] = np.flipud(wood_src[0:24, :])
    wood_src[18 : wood_src.shape[0] - 18, 16 : wood_src.shape[1] - 16] = np.array(
        [wood_interior[0], wood_interior[1], wood_interior[2], 255], dtype=np.uint8
    )
    frame_wood_9 = build_9slice_frame(
        wood_src,
        (0, 0, wood_src.shape[1], wood_src.shape[0]),
        corner=18,
        out_size=96,
        interior_rgba=(wood_interior[0], wood_interior[1], wood_interior[2], 248),
        trim_outer_corner=2,
    )
    save_nearest(frame_wood_9, PUBLIC_UI / "frame_wood_9slice.png")

    # 4_hud exact 8px outer carved-bronze border (1024x571 with transparent interior)
    frame_hud = im4.copy()
    frame_hud[8:563, 8:1016, 3] = 0
    save_nearest(frame_hud, PUBLIC_UI / "frame_hud_outer.png")

    # Dark navy sky interior tile from 3_chon_nhan_vat.png
    save_nearest(im3[18:160, 18:170], PUBLIC_UI / "panel_navy_bg.png")

    # Ornate bronze card filigree (from 1_login.png center card 326..678, 237..430)
    card_fil = im1[237:430, 326:678].copy()
    row_median_inpaint(
        card_fil,
        (22, 16, card_fil.shape[1] - 22, card_fil.shape[0] - 16),
        mode="ring",
        margin=6,
    )
    save_nearest(card_fil, PUBLIC_UI / "frame_card_filigree.png")

    # Buttons & input wells
    btn_gold = im1[350:409, 355:649].copy()
    row_median_inpaint(btn_gold, (30, 6, 264, 52), margin=18, mode="horiz")
    save_nearest(btn_gold, PUBLIC_UI / "btn_gold.png")

    btn_dark = im5[502:546, 540:737].copy()
    row_median_inpaint(btn_dark, (16, 5, 181, 39), margin=12, mode="horiz")
    save_nearest(btn_dark, PUBLIC_UI / "btn_dark.png")

    btn_crimson = im6[490:544, 761:987].copy()
    crimson_col = btn_crimson[5:47, 13, :].copy()
    for bx in range(14, 213):
        btn_crimson[5:47, bx] = crimson_col
    save_nearest(btn_crimson, PUBLIC_UI / "btn_crimson.png")

    # NEW: btn_blue_travel.png (8_ban_do.png blue fast-travel CTA button — clean full text width)
    btn_blue = im8[415:470, 782:985].copy()
    row_median_inpaint(btn_blue, (6, 6, 197, 49), margin=5, mode="horiz")
    save_nearest(btn_blue, PUBLIC_UI / "btn_blue_travel.png")

    input_well = im1[254:291, 355:649].copy()
    row_median_inpaint(input_well, (10, 5, 160, 32), margin=18, mode="horiz")
    save_nearest(input_well, PUBLIC_UI / "input_well.png")

    # Clean empty slot well (68x68 from empty bag slot row 5 col 0 in 5_kho_do.png)
    slot_well = im5[337:405, 539:607].copy()
    save_nearest(slot_well, PUBLIC_UI / "slot_well.png")

    # Golden selected slot well (top-left bag slot in 5_kho_do.png with dark center)
    slot_gold = im5[48:116, 539:607].copy()
    slot_gold[9:59, 9:59] = slot_well[9:59, 9:59]
    save_nearest(slot_gold, PUBLIC_UI / "slot_well_gold.png")

    # Tooltip carved bronze plaque (exact outer box 718..953, 5..132 in 5_kho_do.png)
    tooltip = im5[5:132, 718:953].copy()
    tt_dark = np.median(tooltip[20:110, 20:215].reshape(-1, 4), axis=0).astype(np.uint8)
    tooltip[10 : tooltip.shape[0] - 10, 10 : tooltip.shape[1] - 10] = tt_dark
    save_nearest(tooltip, PUBLIC_UI / "tooltip_frame.png")

    # Quest tabs (6_nhiem_vu.png)
    tab_act = im6[25:85, 745:871].copy()
    row_median_inpaint(tab_act, (10, 10, 116, 52), margin=6, mode="horiz")
    save_nearest(tab_act, PUBLIC_UI / "tab_active.png")

    tab_inact = im6[27:84, 871:998].copy()
    row_median_inpaint(tab_inact, (10, 10, 116, 48), margin=6, mode="horiz")
    save_nearest(tab_inact, PUBLIC_UI / "tab_inactive.png")

    # Bars (clean interior of mockup text "1000" while keeping 1px dark rim)
    bar_hp = im4[50:69, 166:336].copy()
    hp_tile = bar_hp[:, 6:36]
    bar_hp[:, 4:166] = np.tile(hp_tile, (1, 6, 1))[:, :162]
    save_nearest(bar_hp, PUBLIC_UI / "bar_hp.png")

    bar_st = im4[76:95, 166:336].copy()
    st_tile = bar_st[:, 6:36]
    bar_st[:, 4:166] = np.tile(st_tile, (1, 6, 1))[:, :162]
    save_nearest(bar_st, PUBLIC_UI / "bar_stamina.png")

    bar_xp = im4[103:122, 166:336].copy()
    xp_fill_src = bar_xp[:, 4:108]
    xp_stretched = np.array(
        Image.fromarray(xp_fill_src).resize((162, bar_xp.shape[0]), Image.Resampling.NEAREST)
    )
    bar_xp[:, 4:166] = xp_stretched
    save_nearest(bar_xp, PUBLIC_UI / "bar_xp.png")

    # =========================================================================
    # SCREEN 1: LOGIN (1024x571)
    # =========================================================================
    login_bg = im1.copy()
    row_median_inpaint(login_bg, (362, 259, 510, 286), margin=24, mode="horiz")   # Tài khoản
    row_median_inpaint(login_bg, (362, 305, 510, 333), margin=24, mode="horiz")   # Mật khẩu
    row_median_inpaint(login_bg, (385, 357, 618, 401), margin=20, mode="horiz")   # ĐĂNG NHẬP
    row_median_inpaint(login_bg, (366, 431, 470, 461), margin=6, mode="horiz")    # ĐĂNG KÝ
    row_median_inpaint(login_bg, (488, 431, 640, 461), margin=6, mode="horiz")    # QUÊN MẬT KHẨU
    quantized_telea_inpaint(login_bg, (10, 504, 212, 560), mask_mode="bright", luma_hi=125)
    quantized_telea_inpaint(login_bg, (846, 524, 1012, 560), mask_mode="bright", luma_hi=125)
    save_nearest(login_bg, PUBLIC_UI / "login_bg.png")
    save_nearest(im1[66:226, 298:694], PUBLIC_UI / "login_logo.png")

    # =========================================================================
    # SCREEN 2: LOADING (1024x571)
    # =========================================================================
    # NEW: loading_zone_pill.png (top-left bronze badge with clean dark slate interior)
    zone_pill = im2[10:55, 13:287].copy()
    pill_fill = np.median(zone_pill[14:30, 240:262].reshape(-1, 4), axis=0).astype(np.uint8)
    zone_pill[6 : zone_pill.shape[0] - 7, 10 : zone_pill.shape[1] - 10] = pill_fill
    save_nearest(zone_pill, PUBLIC_UI / "loading_zone_pill.png")

    loading_bg = im2.copy()
    loading_bg[10:55, 13:287] = zone_pill
    quantized_telea_inpaint(loading_bg, (388, 436, 646, 474), mask_mode="bright", luma_hi=110)
    clean_track_tile = loading_bg[475:506, 640:790].copy()
    for tx in range(224, 640, 150):
        seg_w = min(150, 640 - tx)
        loading_bg[475:506, tx : tx + seg_w] = clean_track_tile[:, :seg_w]
    quantized_telea_inpaint(loading_bg, (272, 512, 772, 554), mask_mode="bright", luma_hi=88)
    save_nearest(loading_bg, PUBLIC_UI / "loading_bg.png")

    # =========================================================================
    # SCREEN 3: CLASS SELECT (1024x571)
    # =========================================================================
    cs_bg = im3.copy()
    # Clean static AI hero knight & sword tip off the glowing cyan pedestal
    hero_mask = np.zeros(cs_bg.shape[:2], dtype=np.uint8)
    hero_mask[174:336, 420:584] = 255
    cs_rgb = cv2.inpaint(
        cv2.cvtColor(cs_bg[:, :, :3], cv2.COLOR_RGB2BGR), hero_mask, 11, cv2.INPAINT_TELEA
    )
    cs_bg[:, :, :3] = cv2.cvtColor(cs_rgb, cv2.COLOR_BGR2RGB)
    # Clean bottom cards dock using ONLY clean text-free floor region (y=402..516, x=80..228)
    floor_upper = im3[402:514, 80:228].copy()
    floor_lower = im3[480:524, 152:232].copy()
    for tx in range(236, 776, floor_upper.shape[1]):
        seg_w = min(floor_upper.shape[1], 776 - tx)
        cs_bg[402:514, tx : tx + seg_w] = floor_upper[:, :seg_w]
    for tx in range(236, 776, floor_lower.shape[1]):
        seg_w = min(floor_lower.shape[1], 776 - tx)
        cs_bg[514:558, tx : tx + seg_w] = floor_lower[:, :seg_w]
    # Clean right panel dynamic stats, skill text & gold CTA text
    row_median_inpaint(cs_bg, (810, 182, 992, 300), margin=6, mode="horiz")
    row_median_inpaint(cs_bg, (810, 366, 992, 470), margin=6, mode="horiz")
    row_median_inpaint(cs_bg, (830, 496, 974, 536), margin=10, mode="horiz")
    # Clean bottom-left / bottom-right server/version text thoroughly
    quantized_telea_inpaint(cs_bg, (4, 514, 164, 571), mask_mode="bright", luma_hi=88, dilate_iter=2)
    quantized_telea_inpaint(cs_bg, (900, 540, 1024, 571), mask_mode="bright", luma_hi=88, dilate_iter=2)
    save_nearest(cs_bg, PUBLIC_UI / "class_select_bg.png")

    # Extract 4 front class cards with exact left/right borders + spotless lower text area
    cards = [
        ("card_prism_knight.png", (245, 401, 374, 550), 86),
        ("card_chroma_mage.png", (381, 403, 507, 549), 84),
        ("card_bit_rogue.png", (517, 403, 643, 549), 84),
        ("card_pixel_tinker.png", (654, 403, 780, 549), 84),
    ]
    for fname, (x0, y0, x1, y1), txt_y in cards:
        card = im3[y0:y1, x0:x1].copy()
        lower_fill = np.median(
            card[txt_y - 2 : txt_y + 2, 14 : card.shape[1] - 14].reshape(-1, 4),
            axis=0,
        ).astype(np.uint8)
        card[txt_y : card.shape[0] - 9, 9 : card.shape[1] - 9] = lower_fill
        save_nearest(card, PUBLIC_UI / fname)

    # Create matching 5th card for Chroma Ranger (emerald forest palette + crisp pixel bow emblem)
    ranger = im3[403:549, 381:507].copy()
    card_inner_top = np.median(ranger[12:24, 14:-14].reshape(-1, 4), axis=0).astype(np.uint8)
    card_inner_bot = np.median(ranger[80:86, 14:-14].reshape(-1, 4), axis=0).astype(np.uint8)
    ranger[8:84, 9 : ranger.shape[1] - 9] = card_inner_top
    ranger[84 : ranger.shape[0] - 9, 9 : ranger.shape[1] - 9] = card_inner_bot
    r_f = ranger.astype(np.float32)
    r_f[:, :, 0] *= 0.65
    r_f[:, :, 1] = np.clip(r_f[:, :, 1] * 1.48, 0, 255)
    r_f[:, :, 2] *= 0.45
    ranger_clean = r_f.astype(np.uint8)
    bow_canvas = np.zeros((24, 24, 4), dtype=np.uint8)
    bow_wood = np.array([156, 114, 68, 255], dtype=np.uint8)
    bow_hi = np.array([218, 252, 174, 255], dtype=np.uint8)
    bow_rim = np.array([22, 34, 24, 255], dtype=np.uint8)
    bow_str = np.array([214, 242, 230, 255], dtype=np.uint8)
    for dy, dx in [
        (-8, -3), (-7, -2), (-6, -1), (-5, 0), (-4, 1), (-3, 1), (-2, 2), (-1, 2),
        (0, 2), (1, 2), (2, 2), (3, 1), (4, 1), (5, 0), (6, -1), (7, -2), (8, -3),
    ]:
        py, px = 12 + dy, 12 + dx
        bow_canvas[py, px] = bow_wood
        bow_canvas[py, px + 1] = bow_rim
    for py in range(5, 20):
        bow_canvas[py, 9] = bow_str
    for px in range(6, 20):
        bow_canvas[12, px] = bow_hi
    bow_canvas[11, 18] = bow_hi
    bow_canvas[13, 18] = bow_hi
    bow_big = np.array(
        Image.fromarray(bow_canvas, mode="RGBA").resize((72, 72), Image.Resampling.NEAREST)
    )
    alpha = bow_big[:, :, 3] > 0
    ox, oy = (ranger_clean.shape[1] - 72) // 2, 12
    sub = ranger_clean[oy : oy + 72, ox : ox + 72]
    sub[alpha] = bow_big[alpha]
    save_nearest(ranger_clean, PUBLIC_UI / "card_chroma_ranger.png")

    # Right panel 4 skill icons + pedestal passive icon
    save_nearest(im3[312:354, 813:855], PUBLIC_UI / "skill_cs_1.png")
    save_nearest(im3[312:354, 857:899], PUBLIC_UI / "skill_cs_2.png")
    save_nearest(im3[312:354, 901:943], PUBLIC_UI / "skill_cs_3.png")
    save_nearest(im3[312:354, 945:987], PUBLIC_UI / "skill_cs_4.png")
    save_nearest(im3[312:354, 857:899], PUBLIC_UI / "skill_pedestal_passive.png")

    # =========================================================================
    # SCREEN 4: HUD (1024x571)
    # =========================================================================
    hero_plate = im4[8:131, 8:351].copy()
    plate_hdr_dark = np.median(hero_plate[12:38, 130:142].reshape(-1, 4), axis=0).astype(np.uint8)
    hero_plate[8:38, 126:336] = plate_hdr_dark
    # Replace baked "1000" / split XP bars inside hero_plate with clean dark tracks so live bars pop cleanly
    bar_track_dark = np.array([28, 18, 14, 255], dtype=np.uint8)
    hero_plate[44:59, 162:324] = bar_track_dark
    hero_plate[70:85, 162:324] = bar_track_dark
    hero_plate[97:112, 162:324] = bar_track_dark
    save_nearest(hero_plate, PUBLIC_UI / "hud_hero_plate.png")
    save_nearest(im4[15:119, 18:122], PUBLIC_UI / "hud_hero_portrait.png")

    # NEW: hud_ico_heart.png, hud_ico_mana.png, hud_ico_xp.png (crisp alpha + connected component cleanup)
    plate_bg_col = im4[58, 135, :3]
    for icon_name, (ix0, iy0, ix1, iy1) in [
        ("hud_ico_heart.png", (141, 49, 165, 70)),
        ("hud_ico_mana.png", (141, 73, 165, 97)),
        ("hud_ico_xp.png", (140, 100, 164, 124)),
    ]:
        ico = clean_icon_alpha(im4, (ix0, iy0, ix1, iy1), plate_bg_col, dist_thresh=42, pad=1)
        save_nearest(ico, PUBLIC_UI / icon_name, scale=2)

    # Ally party portraits
    save_nearest(im4[159:210, 16:67], PUBLIC_UI / "hud_ally_1.png")
    save_nearest(im4[227:278, 16:67], PUBLIC_UI / "hud_ally_2.png")
    save_nearest(im4[296:347, 16:67], PUBLIC_UI / "hud_ally_3.png")

    # Top-right region ribbon ("Đồng Cỏ Xám" cleaned)
    zone_ribbon = im4[8:54, 805:1016].copy()
    row_median_inpaint(zone_ribbon, (14, 10, zone_ribbon.shape[1] - 14, zone_ribbon.shape[0] - 10), margin=8, mode="horiz")
    save_nearest(zone_ribbon, PUBLIC_UI / "hud_zone_ribbon.png")

    # Circular bronze minimap ring centered around (918, 126) — mirror clean bottom arc onto top so zero ribbon seam!
    ring = im4[37:216, 828:1008].copy()
    rh, rw = ring.shape[:2]
    ring[0:18, :] = np.flipud(ring[rh - 18 : rh, :])
    yy, xx = np.ogrid[:rh, :rw]
    dist = np.sqrt((yy - (rh - 1) / 2.0) ** 2 + (xx - (rw - 1) / 2.0) ** 2)
    ring[dist < 74.0, 3] = 0
    ring[dist > 89.5, 3] = 0
    save_nearest(ring, PUBLIC_UI / "hud_minimap_ring.png")

    # Right Quest Box (clean interior + clean mirrored top-right corner aligned cleanly)
    quest_box = im4[216:425, 780:1010].copy()
    qw = quest_box.shape[1]
    q_dark = np.median(quest_box[90:120, 40:180].reshape(-1, 4), axis=0).astype(np.uint8)
    quest_box[0:48, qw - 48 : qw] = np.fliplr(quest_box[0:48, 0:48])
    quest_box[48:92, qw - 14 : qw] = np.fliplr(quest_box[48:92, 0:14])
    quest_box[0:14, 48 : qw - 48] = np.tile(quest_box[0:14, 30:48], (1, 12, 1))[:, : qw - 96]
    quest_box[12 : quest_box.shape[0] - 12, 12 : qw - 12] = q_dark
    save_nearest(quest_box, PUBLIC_UI / "hud_quest_box.png")

    # Bottom 7 buff/item wells
    buff_xs = [337, 386, 435, 484, 533]
    for i, bx in enumerate(buff_xs, start=1):
        save_nearest(im4[424:472, bx : bx + 47], PUBLIC_UI / f"hud_buff_{i}.png")
    save_nearest(im4[424:472, 584:631], PUBLIC_UI / "hud_buff_empty.png")

    # Bottom 6 skill slots
    skill_boxes = [
        (307, 480, 369, 554),
        (375, 480, 437, 554),
        (443, 480, 505, 554),
        (511, 480, 573, 554),
        (579, 480, 641, 554),
        (647, 480, 709, 554),
    ]
    for i, (sx0, sy0, sx1, sy1) in enumerate(skill_boxes, start=1):
        save_nearest(im4[sy0:sy1, sx0:sx1], PUBLIC_UI / f"hud_skill_{i}.png")

    # NEW: hud_chat_gear_btn.png (circular chat + gear button at 733..808, 476..551)
    chat_gear_btn = extract_circular_button(im4, (733, 476, 808, 551), inset_trim=2)
    save_nearest(chat_gear_btn, PUBLIC_UI / "hud_chat_gear_btn.png")

    # Preserve hud_auto_btn.png cleanly
    auto_btn = chat_gear_btn.copy()
    ah, aw = auto_btn.shape[:2]
    ay, ax = np.ogrid[:ah, :aw]
    adist = np.sqrt((ay - (ah - 1) / 2.0) ** 2 + (ax - (aw - 1) / 2.0) ** 2)
    auto_dark = np.median(im4[502:524, 742:750].reshape(-1, 4), axis=0).astype(np.uint8)
    auto_btn[adist < 26.0] = auto_dark
    save_nearest(auto_btn, PUBLIC_UI / "hud_auto_btn.png")

    # =========================================================================
    # SCREEN 5: INVENTORY (1024x571 -> carved bronze chest 67..995, 24..566)
    # =========================================================================
    inv_full = im5.copy()
    # 1. Remove overlaid tooltip at top-right (716..956, 5..135) using clean top border (535..715)
    clean_border_tile = im5[24:50, 535:715].copy()
    for bx in range(715, 975, clean_border_tile.shape[1]):
        seg_w = min(clean_border_tile.shape[1], 975 - bx)
        inv_full[24:50, bx : bx + seg_w] = clean_border_tile[:, :seg_w]
    # Re-stamp clean 6x6 bag grid across all cells
    bag_cols = [539, 612, 685, 758, 831, 904]
    bag_rows = [48, 119, 190, 261, 337, 408]
    clean_bag_bg = np.median(im5[332:336, 540:960].reshape(-1, 4), axis=0).astype(np.uint8)
    inv_full[47:484, 535:974] = clean_bag_bg
    for ry in bag_rows:
        for cx_b in bag_cols:
            copy_patch(inv_full, slot_well, cx_b, ry)

    # 2. Clear 8 equip slots cleanly (export icons first, then replace inner well interiors with clean walnut)
    equip_coords = [
        ("equip_helm.png", 108, 48),
        ("equip_armor.png", 108, 134),
        ("equip_weapon.png", 108, 219),
        ("equip_boots.png", 108, 304),
        ("equip_earring.png", 408, 48),
        ("equip_offhand.png", 408, 134),
        ("equip_ring.png", 408, 219),
        ("equip_neck.png", 408, 304),
    ]
    well_dark_fill = np.median(slot_well[18:50, 18:50].reshape(-1, 4), axis=0).astype(np.uint8)
    for ename, ex, ey in equip_coords:
        save_nearest(im5[ey : ey + 68, ex : ex + 68], PUBLIC_UI / ename)
        # Keep authentic outer bronze equip-slot border intact while clearing full interior icon cleanly
        inv_full[ey + 4 : ey + 70, ex + 5 : ex + 66] = well_dark_fill

    # 3. Clear center static AI hero sprite while keeping oval stone pedestal (y=344..388)
    row_median_inpaint(inv_full, (196, 68, 392, 344), margin=12, mode="horiz")
    row_median_inpaint(inv_full, (232, 344, 350, 364), margin=12, mode="horiz")

    # 4. Clean static numbers & button labels
    row_median_inpaint(inv_full, (96, 404, 480, 482), margin=8, mode="horiz")   # STR/VIT stats
    row_median_inpaint(inv_full, (124, 505, 460, 543), margin=12, mode="horiz") # Trang bị tốt nhất
    row_median_inpaint(inv_full, (554, 505, 722, 543), margin=12, mode="horiz") # Bán nhanh
    row_median_inpaint(inv_full, (840, 505, 960, 543), margin=10, mode="horiz") # ĐÓNG [I]

    inv_bg = inv_full[24:566, 67:995].copy()
    save_nearest(inv_bg, PUBLIC_UI / "inventory_panel_bg.png")

    # =========================================================================
    # SCREEN 6: QUEST / DIALOGUE (1024x571)
    # =========================================================================
    dlg_bg = im6.copy()
    # Clean bottom speech box text lines while keeping golden triangle at (692..715, 512..534)
    speech_fill = np.median(im6[440:470, 580:670].reshape(-1, 4), axis=0).astype(np.uint8)
    dlg_bg[431:536, 46:686] = speech_fill
    dlg_bg[431:506, 686:720] = speech_fill
    # Clean NPC nameplate interior ("Trưởng Làng Elian")
    dlg_bg[380:425, 48:322] = speech_fill
    # Clean scroll title, objectives & "Quà:" label
    row_median_inpaint(dlg_bg, (376, 98, 678, 278), margin=10, mode="horiz")
    # Clean dark reward well interiors by cloning clean well 1 across wells 2 & 3
    well_dark_true = np.median(im6[305:328, 412:432].reshape(-1, 4), axis=0).astype(np.uint8)
    dlg_bg[287:351, 395:458] = well_dark_true
    clean_well = dlg_bg[283:355, 391:462].copy()
    dlg_bg[283:355, 471:542] = clean_well
    dlg_bg[283:355, 552:623] = clean_well
    # Clean right tabs & ledger up to scrollbar (x=750..954)
    ledger_parchment = np.median(im6[200:340, 770:920].reshape(-1, 4), axis=0).astype(np.uint8)
    tab_inact_fill = np.median(im6[68:80, 910:960].reshape(-1, 4), axis=0).astype(np.uint8)
    dlg_bg[34:84, 756:860] = ledger_parchment
    dlg_bg[36:76, 882:986] = tab_inact_fill
    dlg_bg[92:388, 750:954] = ledger_parchment
    # Clean gold & crimson button interiors cleanly using edge columns
    gold_col = im6[435:483, 976, :].copy()
    for bx in range(770, 976):
        dlg_bg[435:483, bx] = gold_col
    crimson_col = im6[497:537, 774, :].copy()
    for bx in range(774, 974):
        dlg_bg[497:537, bx] = crimson_col
    save_nearest(dlg_bg, PUBLIC_UI / "dialogue_panel_bg.png")

    # Elian portrait + NEW pure golden circular halo medallion (zero Elian/scene bleed!)
    save_nearest(im6[168:374, 90:296], PUBLIC_UI / "npc_elian_portrait.png")

    halo_size = 200
    halo_bg = np.zeros((halo_size, halo_size, 4), dtype=np.uint8)
    hcy = hcx = (halo_size - 1) / 2.0
    yy_h, xx_h = np.ogrid[:halo_size, :halo_size]
    hdist = np.sqrt((yy_h - hcy) ** 2 + (xx_h - hcx) ** 2)
    halo_bg[hdist <= 94.0] = np.array([58, 42, 16, 255], dtype=np.uint8)
    halo_bg[hdist <= 92.0] = np.array([178, 144, 54, 255], dtype=np.uint8)
    halo_bg[hdist <= 89.0] = np.array([242, 206, 98, 255], dtype=np.uint8)
    halo_bg[hdist <= 85.0] = np.array([154, 120, 44, 255], dtype=np.uint8)
    halo_bg[hdist <= 82.0] = np.array([78, 60, 28, 236], dtype=np.uint8)
    halo_bg[hdist <= 72.0] = np.array([48, 36, 22, 228], dtype=np.uint8)
    save_nearest(halo_bg, PUBLIC_UI / "dialogue_elian_halo_bg.png")

    save_nearest(im6[28:388, 330:734], PUBLIC_UI / "parchment_scroll.png")
    save_nearest(im6[280:356, 386:464], PUBLIC_UI / "reward_exp.png")
    save_nearest(im6[280:356, 464:540], PUBLIC_UI / "reward_gold.png")
    save_nearest(im6[280:356, 540:618], PUBLIC_UI / "reward_sword.png")

    # =========================================================================
    # SCREEN 7: WORLD MAP (1024x571 — 2-PANEL PARCHMENT + RIGHT SIDEBAR)
    # =========================================================================
    wmap_full = im8.copy()
    # Clean all 5 baked AI Vietnamese region labels while preserving parchment & ash texture
    quantized_telea_inpaint(
        wmap_full, (68, 56, 392, 108), mask_mode="dark", luma_lo=132, dilate_iter=2
    )  # Thị Trấn Khởi Nguyên
    quantized_telea_inpaint(
        wmap_full, (492, 68, 730, 122), mask_mode="dark", luma_lo=132, dilate_iter=2
    )  # Rừng Thạch Anh
    quantized_telea_inpaint(
        wmap_full, (302, 188, 522, 246), mask_mode="dark", luma_lo=116, dilate_iter=2
    )  # Đồng Cỏ Xám
    quantized_telea_inpaint(
        wmap_full, (60, 428, 346, 484), mask_mode="dark", luma_lo=128, dilate_iter=2
    )  # Hầm Mỏ Hổ Phách
    quantized_telea_inpaint(
        wmap_full,
        (482, 436, 730, 494),
        mask_mode="away_from_median",
        median_ref=69.0,
        median_tol=14.0,
        dilate_iter=2,
    )  # Phế Tích Vô Sắc (white fill + black stroke over ~69 ash)

    # Clean baked AI text & buttons inside right sidebar thoroughly
    sidebar_bg_fill = np.median(im8[200:340, 810:960].reshape(-1, 4), axis=0).astype(np.uint8)
    wmap_full[30:72, 776:992] = sidebar_bg_fill
    wmap_full[84:542, 776:992] = sidebar_bg_fill

    save_nearest(wmap_full, PUBLIC_UI / "wmap_full_frame.png")
    save_nearest(wmap_full, PUBLIC_UI / "world_map_bg.png")
    save_nearest(wmap_full[16:555, 16:760], PUBLIC_UI / "wmap_parchment_clean.png")
    save_nearest(wmap_full[24:547, 766:1002], PUBLIC_UI / "wmap_sidebar_panel.png")

    # =========================================================================
    # SAMPLED HD COLOR PALETTE EXPORT
    # =========================================================================
    palette = {
        "frameBronzeOuter": to_hex(im5[30, 500]),
        "frameBronzeHighlight": to_hex(im5[28, 300]),
        "bgNavyDark": to_hex(im3[80, 80]),
        "bgWalnutDark": to_hex(im1[248, 512]),
        "bgBronzePanel": to_hex(im5[450, 200]),
        "goldButtonTop": to_hex(im1[360, 512]),
        "goldButtonBot": to_hex(im1[396, 512]),
        "goldText": "#f4ce64",
        "crimsonTop": to_hex(im6[506, 780]),
        "blueTravelTop": to_hex(im8[424, 880]),
        "parchmentBase": to_hex(im6[180, 500]),
        "parchmentScrollEdge": to_hex(im6[65, 500]),
        "hpRed": to_hex(im4[59, 200]),
        "staminaBlue": to_hex(im4[85, 200]),
        "xpGreen": to_hex(im4[111, 250]),
        "textCream": "#f6eedb",
        "textDarkInk": "#23170d",
    }
    (TOOLS_DIR / "extracted_palette.json").write_text(
        json.dumps(palette, indent=2), encoding="utf-8"
    )
    print(
        "OK: upscaled 7 HD mockups + extracted",
        len(list(PUBLIC_UI.glob("*.png"))),
        "PNGs into public/ui/",
    )
    print("Palette:", json.dumps(palette))


if __name__ == "__main__":
    main()
