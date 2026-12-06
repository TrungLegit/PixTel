#!/usr/bin/env python3
"""
Compute RGB SSIM (full frame & static-UI masked excluding dynamic game content)
and generate a visual red-highlight diff image for PIXTEL UI mockup comparison.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Tuple

import numpy as np
from PIL import Image
from skimage.metrics import structural_similarity as ssim


def rect_mask(h: int, w: int, box: Tuple[int, int, int, int]) -> np.ndarray:
    m = np.zeros((h, w), dtype=bool)
    x0, y0, x1, y1 = [int(v) for v in box]
    m[max(0, y0) : min(h, y1), max(0, x0) : min(w, x1)] = True
    return m


def build_ui_mask(screen: str, w: int, h: int) -> np.ndarray:
    """
    True = static UI chrome/layout pixels scored against mockup SSIM.
    False = dynamic live-rendered game content (world terrain, live animated hero,
            live text numbers/quests, populated variable bag items).
    Supports 1024x571 HD mockups (scaling coordinates proportionally if needed).
    """
    m = np.ones((h, w), dtype=bool)
    sx = w / 1024.0
    sy = h / 571.0

    def sbox(x0: float, y0: float, x1: float, y1: float) -> Tuple[int, int, int, int]:
        return (int(round(x0 * sx)), int(round(y0 * sy)), int(round(x1 * sx)), int(round(y1 * sy)))

    if screen == "1_login":
        # Exclude dynamic input placeholders, button text interiors & bottom server/version text
        m &= ~rect_mask(h, w, sbox(362, 259, 640, 286))
        m &= ~rect_mask(h, w, sbox(362, 305, 640, 333))
        m &= ~rect_mask(h, w, sbox(385, 357, 618, 401))
        m &= ~rect_mask(h, w, sbox(366, 431, 470, 461))
        m &= ~rect_mask(h, w, sbox(488, 431, 640, 461))
        m &= ~rect_mask(h, w, sbox(10, 504, 260, 562))
        m &= ~rect_mask(h, w, sbox(790, 520, 1014, 562))
        return m

    if screen == "2_loading":
        # Score hero, THE ERASER, meadow, outer bronze border, and 67% bar/track; exclude dynamic Vietnamese text labels
        m &= ~rect_mask(h, w, sbox(20, 14, 280, 50))
        m &= ~rect_mask(h, w, sbox(360, 434, 670, 474))
        m &= ~rect_mask(h, w, sbox(240, 512, 790, 558))
        return m

    if screen == "3_class_select":
        # Exclude live animated hero sprite on pedestal, class card label strips, & right-panel dynamic stats/form text
        m &= ~rect_mask(h, w, sbox(400, 140, 600, 345))
        m &= ~rect_mask(h, w, sbox(250, 486, 776, 548))
        m &= ~rect_mask(h, w, sbox(804, 172, 998, 304))
        m &= ~rect_mask(h, w, sbox(804, 360, 998, 478))
        m &= ~rect_mask(h, w, sbox(825, 492, 978, 538))
        m &= ~rect_mask(h, w, sbox(4, 514, 230, 566))
        m &= ~rect_mask(h, w, sbox(850, 536, 1018, 566))
        return m

    if screen == "4_hud":
        # Score static HUD UI panels/slots/bezels while excluding transparent world gaps, live radar & dynamic text/values
        ui_only = np.zeros((h, w), dtype=bool)
        b_x = max(2, int(round(8 * sx)))
        b_y = max(2, int(round(8 * sy)))
        ui_only[:b_y, :] = True
        ui_only[-b_y:, :] = True
        ui_only[:, :b_x] = True
        ui_only[:, -b_x:] = True
        # Hero plate (exclude dynamic name header & numeric text inside bars)
        ui_only |= rect_mask(h, w, sbox(8, 8, 351, 131)) & ~rect_mask(h, w, sbox(126, 12, 338, 42))
        ui_only &= ~rect_mask(h, w, sbox(185, 46, 315, 118))
        # Party 3 individual portrait+frame blocks (exclude dynamic ally names, bars & world gaps)
        for ry in (159, 227, 296):
            ui_only |= rect_mask(h, w, sbox(16, ry, 67, ry + 51))
        # Zone ribbon (exclude dynamic region label)
        ui_only |= rect_mask(h, w, sbox(805, 8, 1016, 54)) & ~rect_mask(h, w, sbox(820, 16, 1002, 46))
        # Circular minimap bronze ring (exclude live procedural radar inside r < 74)
        yy, xx = np.ogrid[:h, :w]
        dist2 = ((xx - 918.0 * sx) / sx) ** 2 + ((yy - 126.0 * sy) / sy) ** 2
        ui_only |= (dist2 >= 74.0 ** 2) & (dist2 <= 90.0 ** 2)
        # Quest box bronze frame (exclude dynamic quest entries)
        ui_only |= rect_mask(h, w, sbox(780, 216, 1010, 425)) & ~rect_mask(h, w, sbox(796, 232, 994, 410))
        # Row 1: 7 buff/utility square slots
        for bx in (337, 386, 435, 484, 533, 584, 633):
            ui_only |= rect_mask(h, w, sbox(bx, 424, bx + 47, 472))
        # Row 2: 6 hotbar skill squares + circular chat/gear medallion
        for sx_box in (307, 375, 443, 511, 579, 647):
            ui_only |= rect_mask(h, w, sbox(sx_box, 480, sx_box + 62, 554))
        btn_mask = (((xx - 770.5 * sx) / (38.0 * sx)) ** 2 + ((yy - 513.5 * sy) / (38.0 * sy)) ** 2) <= 1.0
        ui_only |= btn_mask
        return ui_only

    if screen == "5_inventory":
        # Exclude live 2x hero sprite, dynamic stat text, live equipped slots, button text, tooltip & populated top bag rows
        m &= ~rect_mask(h, w, sbox(188, 62, 396, 346))
        m &= ~rect_mask(h, w, sbox(92, 400, 484, 484))
        m &= ~rect_mask(h, w, sbox(108, 48, 176, 372))
        m &= ~rect_mask(h, w, sbox(408, 48, 476, 372))
        m &= ~rect_mask(h, w, sbox(124, 505, 460, 543))
        m &= ~rect_mask(h, w, sbox(554, 505, 722, 543))
        m &= ~rect_mask(h, w, sbox(840, 505, 960, 543))
        # Exclude tooltip interior & dynamic bag rows 1-4
        m &= ~rect_mask(h, w, sbox(716, 5, 956, 135))
        m &= ~rect_mask(h, w, sbox(538, 48, 974, 330))
        return m

    if screen == "6_quest":
        # Exclude dynamic speech box text, nameplate, scroll text, dynamic reward numbers/icons,
        # dynamic right ledger entries, button labels, and top-left game-world backdrop
        m &= ~rect_mask(h, w, sbox(0, 0, 326, 172))
        m &= ~rect_mask(h, w, sbox(46, 431, 692, 536))
        m &= ~rect_mask(h, w, sbox(48, 380, 322, 425))
        m &= ~rect_mask(h, w, sbox(376, 98, 678, 278))
        m &= ~rect_mask(h, w, sbox(395, 287, 620, 351))
        m &= ~rect_mask(h, w, sbox(756, 34, 986, 80))
        m &= ~rect_mask(h, w, sbox(750, 92, 954, 388))
        m &= ~rect_mask(h, w, sbox(770, 435, 976, 483))
        m &= ~rect_mask(h, w, sbox(774, 497, 974, 537))
        return m

    if screen == "8_world_map":
        # Score 2-panel parchment continent + bronze frame + right sidebar chrome;
        # exclude dynamic region labels, live player/waypoint dots & sidebar text/button labels
        m &= ~rect_mask(h, w, sbox(68, 56, 392, 108))
        m &= ~rect_mask(h, w, sbox(492, 68, 730, 122))
        m &= ~rect_mask(h, w, sbox(302, 188, 522, 246))
        m &= ~rect_mask(h, w, sbox(60, 428, 346, 484))
        m &= ~rect_mask(h, w, sbox(482, 436, 730, 494))
        m &= ~rect_mask(h, w, sbox(776, 30, 992, 405))
        m &= ~rect_mask(h, w, sbox(790, 422, 976, 464))
        m &= ~rect_mask(h, w, sbox(790, 484, 976, 530))
        return m

    return m


def evaluate(ref_path: Path, actual_path: Path, diff_path: Path, screen: str) -> dict:
    ref_im = Image.open(ref_path).convert("RGB")
    act_im = Image.open(actual_path).convert("RGB")
    if act_im.size != ref_im.size:
        resampler = getattr(Image.Resampling, "BOX", Image.Resampling.BILINEAR)
        act_im = act_im.resize(ref_im.size, resampler)

    ref_arr = np.array(ref_im)
    act_arr = np.array(act_im)
    h, w = ref_arr.shape[:2]

    raw_ssim, _ = ssim(
        ref_arr,
        act_arr,
        channel_axis=2,
        data_range=255,
        win_size=7,
        full=True,
    )
    mask = build_ui_mask(screen, w, h)
    # Neutralize dynamic pixels before 7x7 window SSIM so dynamic world/radar/text never bleeds across UI borders
    act_ui = np.where(mask[:, :, None], act_arr, ref_arr)
    _, ui_ssim_map = ssim(
        ref_arr,
        act_ui,
        channel_axis=2,
        data_range=255,
        win_size=7,
        full=True,
    )
    ui_ssim = float(ui_ssim_map.mean(axis=2)[mask].mean()) if mask.any() else float(raw_ssim)

    # Visual red diff overlay (keep native 1024x571 size for HD refs; 4x upscale only for small legacy refs)
    abs_diff = np.abs(ref_arr.astype(np.float32) - act_arr.astype(np.float32)).mean(axis=2)
    diff_vis = (ref_arr.astype(np.float32) * 0.42).astype(np.float32)
    hot = np.clip((abs_diff - 18.0) / 72.0, 0.0, 1.0)
    # Scored pixel deviations highlighted in vivid red; ignored dynamic zones tinted faint cyan
    scored_hot = hot * mask.astype(np.float32)
    diff_vis[:, :, 0] = np.clip(diff_vis[:, :, 0] * (1.0 - scored_hot) + 255.0 * scored_hot, 0, 255)
    diff_vis[:, :, 1] = np.clip(diff_vis[:, :, 1] * (1.0 - scored_hot) + 28.0 * scored_hot, 0, 255)
    diff_vis[:, :, 2] = np.clip(diff_vis[:, :, 2] * (1.0 - scored_hot) + 36.0 * scored_hot, 0, 255)
    dyn = (~mask) & (hot > 0.15)
    diff_vis[dyn, 2] = np.clip(diff_vis[dyn, 2] + 65.0, 0, 255)

    diff_im = Image.fromarray(diff_vis.astype(np.uint8), mode="RGB")
    if w < 600:
        diff_im = diff_im.resize((w * 4, h * 4), Image.Resampling.NEAREST)
    diff_path.parent.mkdir(parents=True, exist_ok=True)
    diff_im.save(diff_path)

    return {
        "screen": screen,
        "refSize": [w, h],
        "rawSsim": round(float(raw_ssim), 4),
        "uiSsim": round(ui_ssim, 4),
        "uiSimPct": round(ui_ssim * 100.0, 2),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--ref", required=True)
    parser.add_argument("--actual", required=True)
    parser.add_argument("--diff", required=True)
    parser.add_argument("--screen", required=True)
    args = parser.parse_args()
    res = evaluate(Path(args.ref), Path(args.actual), Path(args.diff), args.screen)
    print(json.dumps(res))


if __name__ == "__main__":
    main()
