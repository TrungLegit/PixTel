# G6 Prototype Slice — Items, 6-Rarity Frames & Loot VFX (`feat/g6-items-loot`)

> **Phase:** G6 · Prototype Gate (01 vertical slice) · Base `f54c6ef` (`origin/feat/g2-core-vfx-platform`)
> **Scope:** client-visual only — never touches inventory, loot tables, forge rolls or server authority.
> **License:** 100% original procedural code (MIT, same as the repo). No third-party sprites, fonts or PNGs were added.

## 1. Files (isolated, no G2 core file touched)

| File | Role |
|---|---|
| `src/graphics/items/prismItemIcons.ts` | 6 procedural item painters authored once in a 48×48 design space and baked lazily to **16 / 24 / 48 px** (`getSliceIcon`), plus the **6-rarity slot frames** 32 / 56 px (`getRarityFrame`) with Tier badge + per-rarity corner ornaments. Pure TS (no DOM). |
| `src/graphics/items/lootVerticalSlice.ts` | `LootVerticalSlice` scene: `+0/+5/+9/+10` hybrid enhancement, 2-bounce drop + fixed 6×2 shadow + tiered loot beam, magnet pickup + collect burst + name label, Forge success/fail + Pity, bag-full banner. Renders into a reused 480×270 `PixelBuf`; browser blit = 1 `putImageData` + 1 `drawImage`. |
| `src/dev/previews/g6-items-loot.preview.ts` | `/dev/vfx` plugin (auto-discovered): Drop Loot · Magnet Collect · Forge Success / Fail · Bag Full Warning · Auto Demo 13 s · 6 rarities · `+0/+5/+9/+10` · 6 sample items · live G0 `drawItemIcon` comparison strip · optional real `pixelfx` bursts via `host.vfx.spawnPooled`. |
| `docs/media/g6-proto/g6-items-loot-before-after.png` | 4× NEAREST board: G0 live icons (16×16 `ICON_MATRICES` fallback / 24×24 codixel) vs G6 24×24 + 48×48 in native rarity frames, beam ladder, enhance row. |
| `docs/media/g6-proto/g6-loot-drop-forge.gif` | 2× NEAREST, 15 fps, 202 frames (13.4 s loop, delta-encoded 2.1 MB): drop → magnet → forge ✓ → forge ✗ (Pity) → bag full. |

## 2. Sample item family (5 groups → 6 icons)

| # | Group | Item id | Live G0 icon | G6 slice |
|---|---|---|---|---|
| 1 | Kiếm/Thương Lăng Kính | `wpn_prism_halberd` | 24×24 codixel `halberd_t3` | 45° crescent crystal blade + long spear tip, gold collar, leather grip, prism refraction pixels |
| 2 | Giáp/Khiên Lăng Kính | `arm_prism_mantle` | 24×24 codixel `armor_t5` | Violet plate + ember pauldrons + **prism heater-shield crest** (cyan/magenta/plum facets) |
| 3 | Phụ kiện | `acc_amulet_wind` | **16×16 fallback** (no `spriteKey`) | Silver chain + bezel, jade teardrop with wind-swirl glyph, ribbon wisps |
| 3 | Phụ kiện / Lõi Boss | `mat_origin_star` | **16×16 fallback** | 8-point faceted gold star, per-facet top-left lighting, cyan core |
| 4 | Sắc tố Pigment | `mat_pigment_cyan` | **16×16 fallback** | Stone mortar bowl + glowing ice-cyan powder heap + 3 ice shards |
| 5 | Chìa khóa Dungeon/Mùa | `key_season_winter` | 24×24 codixel `key_winter` | Snowflake-gem bow ring, 45° shaft, 2 bits on the shadow side, ice finial |

Every icon: hue-shifted ramps (shadows → violet/blue, highlights → warm cream), banded Bayer seams only,
light from `[-1,-1]`, `smoothEdge` (no nubs/pinholes) → `applyRimLight` → closed **`#100c18` selout** (lit side uses the material's own darkest tone).

## 3. Rarity frames (ART_STYLE §2.3A / §6.2)

2 px inner ring (outer = Lit, inner = Mid) + top-left Glint, Bayer-dithered rarity glow, bevel, **Tier badge `T1–T5`** top-left, **`+N` badge** bottom-right.
Ornaments: common iron rivets · uncommon brass rivets · rare silver L-ticks · epic gold/violet rivets · cursed thorns + blood vignette · legendary gold double rim + prism corner gems.

## 4. Enhancement `+0 / +5 / +9 / +10` (Hybrid PA-A + PA-C)

| Level | Icon (PA-A) | Aura (PA-C) | `high` | `medium` | `low` | `off` | `reducedMotion` |
|---|---|---|---|---|---|---|---|
| `+0` | base ramp | — | — | — | — | — | — |
| `+5` | diagonal **sheen sweep 2.4 s** | element-coloured halo + 2 rising motes, 12×2 floor bar | full | 1 mote | 0 motes | static, no sheen | static sheen band, frozen motes |
| `+9` | sheen 1.6 s | **hot rim `#ff9922` breathing 2 Hz** + 2-tier orbit (4), 14×2 bar | 4 | 2 | 1 | static rim | static rim 0.7 |
| `+10` | sheen 1.2 s + **white core** | **CHROMA rainbow rim**, 6 prism rays, 4-petal star every 1.2 s, 16×2 double bar | 6 rays | 4 | 2 | static | 2 rays, static star |

`reducedFlash` caps halo alpha at 0.5, sheen mix 0.4, star alpha 0.6, forge flash 0.25.

## 5. Loot feedback chain (VFX_STYLE §3.4)

1. **Drop:** `vx 58`, `vz 128 px/s`, `g = 340 px/s²`, restitution **0.42**, **2 bounces**, then settle; **fixed 6×2 contact shadow** `rgba(8,10,20,0.38)` stays on the floor. Beam grows in 0.35 s. **Beam heights 12 / 20 / 28 / 38 / 42 / 54 px** (common alpha 0.35 → legendary 1.0), white core → glint → lit → dithered fringe, shimmer, glint racing up (rare+), motes (0/2/3/4/4/6 × quality), legendary crown star. `off` keeps only the legendary beam (same rule as `game.ts`).
2. **Magnet:** hero walks in; inside **44 px** the item accelerates **145 → 260 px/s**, beam collapses, collect burst (white flash ≤ 70 ms, snapping ring, 8 star sparks) + rarity-coloured `+1 <tên món>` label. Plugin also fires the real `collect-burst-*` atlas through `host.vfx`.
3. **Forge:** 1.25 s channel (4 rune rays converge, rune circle accelerates, inward sparks) → 0.15 s flash (0.65 / 0.25) → **success** gold star burst + popping `+N` (`+8..+10` adds CHROMA ring) or **fail** purple-grey `#6c6488` glass crack (300 ms bright) → smoke + golden Bézier stream into the **Pity (Cộng Hưởng) bar** (+20%, glow).
4. **Bag full:** dimmed backdrop + banner `TÚI ĐỒ ĐÃ ĐẦY 40/40!` (big ×2) + hint `BẬT AUTO-BÁN [I] · CẤT VÀO RƯƠNG CÁ NHÂN`; ±1 px shake only when motion allowed; border blink ≤ 2 Hz (static with reduced flash). Optional "Túi đầy khi nhặt" mode bounces the item back instead of collecting.

**WCAG (measured):** headline `#ffffff` on `#1a0a12` **19.16:1**, hint `#ffe066` on `#1a0a12` **14.69:1**, border `#ff6b85` **7.02:1**, panel labels `#ffe066` / `#aab4cf` on `#151424` **13.92 / 8.76:1**. All canvas text carries a 1 px `#100c18` outline (cursed `#f43f5e` reads ≥ 5:1 against its outline).

## 6. Performance & memory (Node headless, 480×270, autoplay 202 frames)

- `update + render`: **mean ≈ 1.2–2.0 ms, P95 ≈ 2.1–6.3 ms** in Node software path (includes PNG-agnostic stage fill; first frames include lazy glyph caching). Browser adds 1 `putImageData` + 1 `drawImage`.
- **0 allocations per frame once warm** (`warmup()` pre-bakes 18 icons + 12 frames + floor/hero/crack and all glyph strings; state objects mutated in place, labels pre-built).
- Cache: 18 icons + 12 frames = **176 KB**; stage 506 KB; static layer + floor 665 KB (dev workbench only).

## 7. Bundle delta (`npm run build`, vs base `f54c6ef`)

| Chunk | Before | After | Δ |
|---|---:|---:|---:|
| `game-graphics-*.js` | 220.04 kB / 62.68 kB gz | 254.32 kB / 76.59 kB gz | **+34.28 kB / +13.91 kB gz** |
| `vfxWorkbench-*.js` (lazy `/dev/vfx`) | 80.80 kB / 23.38 kB gz | 86.93 kB / 25.32 kB gz | +6.13 kB / +1.94 kB gz |
| `index-*.js` | 242.87 kB / 72.59 kB gz | 242.87 kB / 72.60 kB gz | ≈ 0 |
| Total `dist/` | 2,600,248 B | 2,640,652 B | +40,404 B |

> [!NOTE] `vite.config.ts` `manualChunks` forces every `/src/graphics/` module into `game-graphics`, so the slice lands there even though only `/dev/vfx` imports it today. The icon painters are meant to ship in-game (they replace the 19 fallbacks), but the showcase scene (`lootVerticalSlice.ts`) is dev-only — the integration shepherd can either add a `/src/graphics/items/lootVerticalSlice` exception to `manualChunks` or keep it once G6 is wired into Inventory/ground loot.

## 8. Handoff / next steps

- Integration (out of this slice's file scope): route `drawItemIcon` to `getSliceIcon()` for items without `spriteKey`, swap the ground-loot 16×16 pedestal in `game.ts` for the 16 px G6 icon + `_drawBeam`, and plug `getRarityFrame` into `uiRarityFx` slots. `DEV_LOG.md` / `.brain/` / `CREDITS.md` were intentionally not edited (G2 lock) — shepherd should log this slice.
- Scale the painter set to the remaining 16 fallbacks (`pot_coating`, `charm_undying`, 7 more pigments, 3 boss cores, 4 accessories).
- The mini 3×5 canvas font (G2 `font.js`) renders `Đ` close to `B` at 1×; G3 typography pass should give `Đ/đ` a clearer crossbar.
