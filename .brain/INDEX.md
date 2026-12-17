# Project Brain Index
*Generated: 2026-12-17T13:50:31.420709+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile Twin-Stick PWA · Co-op Online 2–4 Người)** — Khởi hành cùng **5 Hệ Phái** với vũ khí khởi đầu đặc trưng và kỹ năng định hướng `[E]` kiểu

## Main Modules
- **src/** (307 files)
- **tests/** (53 files)
- **public/** (48 files)
- **.agents/** (38 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 153 links): Integrated 13-NPC PA1, landmark lightBatch, expansion prop tilesets, WorldAtmosphereSystem, 2-step shadows, bossPhase, footstep dust, 3-tier quality governor, NaN/contextlost recovery, and pre-game VRAM release (100% CRLF).
- `file:src/vfx/vfxManager.ts` (file, 115 links): Fixed poison-cloud spread multiplier 36->0.48 (~400x faster, eliminates 5.64s Beat 2 freeze) and paused warmup idle baking while pre-game intro plays.
- `file:tests/featureTests.ts` (file, 114 links): Registered Suite 64 (runUltraHdGraphicsAndStabilityTests) bringing automated test suite total to 152/152 PASS.
- `file:src/systems/combat.ts` (file, 75 links): Wired 0-GC spawnGroundDecal (scorch/frost/volt/quake/void) and directional spawnImpactSparks across N3 finishers, skills, elemental reactions, shield breaks, and Boss slams.
- `file:DEV_LOG.md` (file, 74 links): Logged PIXTEL v4.7.1 Zero-Stall 60 FPS Cinematic Intro Overhaul newest-first entry and updated Current Project Stage Snapshot.
- `file:src/main.ts` (file, 56 links): Routed ?ws= through validateWsOverrideUrl, wired remoteTokenProvider for dedicated ?api= onboarding sessions, and broadened visualViewport keyboard scroll-into-view to legacy screens and modals.
- `file:src/ui/HUD.ts` (file, 55 links): Fixed skillCdPct/100 in [E] veil & tooltip, guarded ?cinema=1 Dojo banner, auto-closed #hud-gold-guide on modal open, and removed redundant PHÒNG prefix on compact/touch HUD.
- `decision:20261209105613-pixtel-v462-live-player` (decision, 55 links): Merged Player Feedback Wave (Dojo isolation, 5x Class Altar, Ctrl/Select guard, Co-op rejoinToken 25s grace + Public Browser + Team Resonance, dynamic ?api=/?ws=, zero-overlap PC/Mobile/Admin HUD) cleanly onto v4.6.1 + v4.6.0 (420 items) as Suite 62 (150/150 PASS).
- `decision:20261217122116-pixtel-v470-ultrahd-pixel` (decision, 51 links): Upgraded entire graphics stack to HD pixel art with 3D rim-light/specular/selout in rig.js, 196 weapons (all 8 Ranger specs, innateElement & cursed glow), 7 armor shapes, 4-phase idle/blink & stepped pixel smears, all 13/13 NPCs unified on animated 2.5D PA1 + live Dialogue portra
- `file:server/coopServer.ts` (file, 51 links): Enforced host-only relay checks, made duplicate join_room idempotent, preserved hostName during 25s grace in list_rooms, added /api/health alias (fallback 4.6.3), and bridged onboarding user tokens to playerContext/Gateway.

## Recent Decisions
- **PIXTEL v4.7.1 Zero-Stall 60 FPS Cinematic Intro Overhaul** (`decision:20261217134907-pixtel-v471-zerostall-60`): Eliminated 5.64s Beat 2 freeze (poison-cloud spread 36->0.48), ~3s boot/onload stalls (isPreGameIntroActive guard across VfxManager, enemyAtlas source-in, codixelAtlas, ropeFrame, pixelSprites lazy init, LoginScreen), and upgraded all 4 intro beats with 1px cached Bayer ellipses,
- **PIXTEL v4.7.0 Ultra-HD Pixel Art, Animation, 196 Weapons, 13-NPC PA1, Skills VFX & Crash-Proof VRAM Overhaul** (`decision:20261217122116-pixtel-v470-ultrahd-pixel`): Upgraded entire graphics stack to HD pixel art with 3D rim-light/specular/selout in rig.js, 196 weapons (all 8 Ranger specs, innateElement & cursed glow), 7 armor shapes, 4-phase idle/blink & stepped pixel smears, all 13/13 NPCs unified on animated 2.5D PA1 + live Dialogue portra
- **PIXTEL v4.6.3 Multi-Device QA & Critical Security/Mobile/Tablet/Co-op/Wiki Hardening** (`decision:20261216164246-pixtel-v463-multidevice-qa`): Audited 17 live Chromium device viewports + 3-device live Co-op + 74 server probes; locked ?api=/?ws= host allowlist, restored Mobile/Tablet right-thumb combat arc & Landscape Auth scroll, eliminated 721-960px Tablet dead zone & 360px touch overlap, protected Gacha/Class Altar fu
- **PIXTEL v4.6.2 Live Player Playtest Fixes Merged with v4.6.1** (`decision:20261209105613-pixtel-v462-live-player`): Merged Player Feedback Wave (Dojo isolation, 5x Class Altar, Ctrl/Select guard, Co-op rejoinToken 25s grace + Public Browser + Team Resonance, dynamic ?api=/?ws=, zero-overlap PC/Mobile/Admin HUD) cleanly onto v4.6.1 + v4.6.0 (420 items) as Suite 62 (150/150 PASS).
- **PIXTEL v4.6.1 — Non-Circular PixelFX VFX Overhaul (12 Sculptural Silhouettes, Zero Concentric Rings)** (`decision:20261209083131-pixtel-v461-noncircular`): Replaced circular ring primitives (p.ring/p.glowRing) across 12 PixTel pixelfx VFX modules with distinct sculptural pixel silhouettes verified < 2ms/frame via pixelfx/scripts/check.mjs and guarded by Suite 61 (149/149 PASS) merged atop v4.6.0 Grand Armory.

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.agents/skills/codixel/LICENSE` (.agents/skills/codixel/LICENSE)
- `file:.agents/skills/codixel/SKILL.md` (.agents/skills/codixel/SKILL.md)
- `file:.agents/skills/codixel/core/pixel.js` (.agents/skills/codixel/core/pixel.js)
- `file:.agents/skills/codixel/package.json` (.agents/skills/codixel/package.json)
- `file:.agents/skills/pixelfx/LICENSE` (.agents/skills/pixelfx/LICENSE)
- `file:.agents/skills/pixelfx/SKILL.md` (.agents/skills/pixelfx/SKILL.md)
- `file:.agents/skills/pixelfx/references/AUTHORING.md` (.agents/skills/pixelfx/references/AUTHORING.md)
- `file:.agents/skills/pixelfx/references/CATALOG.md` (.agents/skills/pixelfx/references/CATALOG.md)
- `file:.agents/skills/pixelfx/scripts/act.mjs` (.agents/skills/pixelfx/scripts/act.mjs)
- `file:.agents/skills/pixelfx/scripts/check.mjs` (.agents/skills/pixelfx/scripts/check.mjs)
- `file:.agents/skills/pixelfx/scripts/compare.mjs` (.agents/skills/pixelfx/scripts/compare.mjs)
- `file:.agents/skills/pixelfx/scripts/lib/fxlib.mjs` (.agents/skills/pixelfx/scripts/lib/fxlib.mjs)
- `file:.agents/skills/pixelfx/scripts/lib/png.mjs` (.agents/skills/pixelfx/scripts/lib/png.mjs)
- `file:.agents/skills/pixelfx/scripts/list.mjs` (.agents/skills/pixelfx/scripts/list.mjs)
- `file:.agents/skills/pixelfx/scripts/new.mjs` (.agents/skills/pixelfx/scripts/new.mjs)
- `file:.agents/skills/pixelfx/scripts/render.mjs` (.agents/skills/pixelfx/scripts/render.mjs)
- `file:.agents/skills/pixelfx/scripts/sheets.mjs` (.agents/skills/pixelfx/scripts/sheets.mjs)
- `file:.agents/skills/project-brain/SKILL.md` (.agents/skills/project-brain/SKILL.md)
- `file:.agents/skills/project-brain/assets/agent-block.md` (.agents/skills/project-brain/assets/agent-block.md)
- `file:.agents/skills/project-brain/assets/viewer.html` (.agents/skills/project-brain/assets/viewer.html)
- `file:.agents/skills/project-brain/scripts/brain.py` (.agents/skills/project-brain/scripts/brain.py)
- `file:.agents/skills/spritecook-animate-assets/SKILL.md` (.agents/skills/spritecook-animate-assets/SKILL.md)
- `file:.agents/skills/spritecook-build-ui-kits/SKILL.md` (.agents/skills/spritecook-build-ui-kits/SKILL.md)
- `file:.agents/skills/spritecook-build-ui-kits/agents/openai.yaml` (.agents/skills/spritecook-build-ui-kits/agents/openai.yaml)
- `file:.agents/skills/spritecook-generate-sprites/SKILL.md` (.agents/skills/spritecook-generate-sprites/SKILL.md)
- `file:.agents/skills/spritecook-generate-sprites/references/character-workflows.md` (.agents/skills/spritecook-generate-sprites/references/character-workflows.md)
- `file:.agents/skills/spritecook-generate-tilesets/SKILL.md` (.agents/skills/spritecook-generate-tilesets/SKILL.md)
- `file:.agents/skills/spritecook-polish-sprites/.gitignore` (.agents/skills/spritecook-polish-sprites/.gitignore)
