# PIXTEL v4.4.4 — Reddit & Hacker News Launch Copy (`r/*` + `Show HN`)

> **Core Authenticity Rule:** Every screenshot, GIF, and video attached below is **100% live-captured PIXTEL v4.4.4 gameplay** (`480×270` pure TypeScript + Canvas 2D, synthesized in-game Web Audio chiptune, **Zero AI Art / Zero AI Video**).  
> **Subreddit Etiquette Reminder:** Do **not** blast all 7 posts on the same day. Follow the [14-Day Rollout Calendar](../CAMPAIGN_PLAYBOOK.md#4-14-day-launch-rollout-calendar), match each community's required flair, and stick around for 2+ hours to reply thoughtfully to feedback.

---

## 1. `r/webgames`

- **Recommended Flair:** `HTML5` / `Action` / `RPG` (or `OC` / `Multiplayer` per current sub flair list)
- **Media to Upload Directly to Reddit Post:** [`../../docs/media/gameplay-demo.mp4`](../../docs/media/gameplay-demo.mp4) *(fallback GIF: [`../../docs/media/gameplay-demo.gif`](../../docs/media/gameplay-demo.gif))*
- **Guardrails:** `r/webgames` users bounce immediately if forced to register, wait on a 100 MB WebGL download, or watch an ad before playing. Lead with **0 MB install + Guest play works immediately + direct link**.

### Post Title
```text
[OC] PIXTEL v4.4.4 — Zero-install 16-bit Open-World Action RPG (PC & Mobile PWA, 2–4P Co-op via ?room= link, Pure Canvas 2D)
```

### Post Body
```markdown
**Play free in your browser (PC & Mobile PWA, 0 MB install):** https://pixtel.pages.dev/?utm_source=reddit&utm_medium=r_webgames&utm_campaign=v444_launch  
**Built-in Wiki:** https://pixtel.pages.dev/wiki/  
**Source (MIT):** https://github.com/TrungLegit/PixTel

*(Footage note: 100% live-captured v4.4.4 gameplay — pure TypeScript + 480×270 Canvas 2D, zero AI-generated art or video.)*

I built **PIXTEL** because I wanted a browser action RPG my friends could actually play together over lunch without installing 4 GB on Steam or hitting an ad wall. You can jump straight in as a **Guest** immediately (no email required), or link an account for Cloud Save.

### What's in v4.4.4:
- **5 Playable Classes (starter weapons equipped):** *Prism Knight* (sword/shield rush), *Chroma Mage* (zone traps), *Bit Rogue* (hit-and-run twin daggers), *Pixel Tinker* (turrets & self-bouncing EMP bombs), and *Chroma Ranger* (8 Bow & Crossbow branches with `[R]` magazine reload, Quickstep evade, and rotating Boss Weak-Point shots).
- **Zero Stamina Wheel:** Dash (`[Space]`) is strictly cooldown-based so dodging never locks your movement. Skills (`[E]`) use LoL-style directional/zone aiming on PC mouse or drag-to-aim on mobile touch.
- **9 Elements (`28+1` Reactions):** Combine elements solo or across co-op teammates (*Thermal Shatter*, *Overload Blast*, *Void Maelstrom*, *Prism* Rainbow Refraction).
- **Drop-In 2–4P Co-op (`[P]`):** Uses PeerJS WebRTC P2P + automatic Supabase Realtime Cloud Relay fallback (works across 4G and CG-NAT without port forwarding). Share a `?room=CODE` URL, revive downed teammates with `[F]`, drop spare gear (`🎁`) with host anti-dupe locking, and tackle **6 party-scaled Co-op puzzles** (Elemental Pads, XOR Rune Circuits, 3×3 Matrix, Laser Obby, Hold Base, Capture the Flag).
- **Clean Loot & Economy:** 10 maps, 8 bosses, 5-room Dungeon Sanctum, 220 items across 4 streamlined equipment slots (`Weapon`, `Helmet`, `Armor`, `Accessory`) + potions. Regular mobs cap at 2 drops and convert clutter straight into Gold you can spend on Mira's 5-minute combat blessings or Gacha Gold Keys (`[K]`).

*Note on language:* The in-game UI and Wiki are primarily in Vietnamese (built with my local squad in mind), though keycaps (`WASD`, `Space`, `E`, `Q`, `F`, `I`, `M`, `P`), HUD bars, and gameplay icons are visual and easy to pick up. Feedback on controls, mobile twin-stick responsiveness, and class balance is super welcome!
```

---

## 2. `r/indiegaming`

- **Recommended Flair:** `Showcase` / `Feedback` / `Trailer`
- **Media to Upload Directly to Reddit Post:** [`../videos/pixtel-trailer-youtube-16x9.mp4`](../videos/pixtel-trailer-youtube-16x9.mp4) *(or [`../../docs/media/coop-combat-boss.gif`](../../docs/media/coop-combat-boss.gif))*
- **Guardrails:** `r/indiegaming` hates vague marketing adjectives and loves seeing honest design iteration + real gameplay footage. Highlight specific `v4.4.4` fixes (removing the stamina wheel, capping mob drops, building real co-op puzzles).

### Post Title
```text
We deleted the stamina wheel, capped mob loot clutter, and built 6 party-scaled co-op puzzles in our pure-Canvas 16-bit ARPG (PIXTEL v4.4.4 — Zero AI footage)
```

### Post Body
```markdown
Hey r/indiegaming — sharing a real-time gameplay cut from **PIXTEL v4.4.4**, a free, zero-install 16-bit open-world Action RPG running in TypeScript + `480×270` Canvas 2D (PC & Mobile PWA).

**Live build (free, guest mode works instantly):** https://pixtel.pages.dev/?utm_source=reddit&utm_medium=r_indiegaming&utm_campaign=v444_launch  
**MIT GitHub repo:** https://github.com/TrungLegit/PixTel

Every frame in the video is live 4-browser gameplay — **zero AI-generated art, zero AI video**, and all audio comes from our built-in Web Audio 16-bit chiptune synthesizer + CC0 SFX.

### Three lessons that reshaped v4.4.4:
1. **Deleting the stamina wheel felt 10× better:** Early builds drained a stamina wheel on sprint and dash, which punished aggressive dodging during boss telegraphs. Moving Dash (`[Space]`) to a pure cooldown and giving all 5 classes LoL-style directional/zone `[E]` skillshots made combat snappy immediately.
2. **Monster loot explosions look fun until your bag fills with junk:** In v4.4.4 we capped ground drops (`<= 2` on regular mobs, `3` mini-boss, `5` boss), remapped off-class weapons or auto-converted excess drops into Gold, and gave Gold clear sinks (5-minute combat blessings and Gacha Gold Keys).
3. **Co-op needed more than 4 people hitting one boss:** Beyond `28+1` cross-player Elemental Reactions (`9` elements) and `[F]` revives, we built **6 party-scaled activities (`1..4P`)** — simultaneous Elemental Pads, XOR Lights-Out circuits, 3×3 matrix matching, a Laser Obby where teammates hold wind relays, 3-wave Core defense, and Capture the Flag (`[F]` baton passes).

If you give it a 5-minute run (solo or with a friend via `?room=CODE`), I'd love honest feedback on **Chroma Ranger's** bow/crossbow `[R]` reload flow and Boss readability!
```

---

## 3. `r/CoOpGaming`

- **Recommended Flair:** `Free` / `PC` / `Mobile` / `Online Co-op` (match active sub flair)
- **Media to Upload Directly to Reddit Post:** [`../../docs/media/coop-puzzles.gif`](../../docs/media/coop-puzzles.gif) + [`../../docs/media/coop-boss-raid.png`](../../docs/media/coop-boss-raid.png)
- **Guardrails:** `r/CoOpGaming` players specifically look for **how many players**, **how joining works**, **whether NAT/port-forwarding ruins it**, and **what mechanics actually require teamwork**.

### Post Title
```text
PIXTEL v4.4.4 — Free 2–4P Browser Co-op ARPG with 1-link ?room= invites, 6 party-scaled puzzles, 28+1 cross-player reactions, and zero-dupe gear sharing
```

### Post Body
```markdown
If you're looking for a zero-install co-op game you can drop into with 1–3 friends across PC, iPhone, or Android without convincing anyone to download 10 GB:

**Play free (0 MB install):** https://pixtel.pages.dev/?utm_source=reddit&utm_medium=r_coopgaming&utm_campaign=v444_launch  
**Co-op Showcase Screenshots & GIFs (100% Real Gameplay · Zero AI):** [`coop-puzzles.gif`](../../docs/media/coop-puzzles.gif) · [`coop-boss-raid.png`](../../docs/media/coop-boss-raid.png)

### How the 2–4P Co-op actually works:
- **1-Tap Room Link (`[P]`):** Create a room and paste `?room=CODE` into Discord/chat. Networking runs **PeerJS WebRTC P2P + automatic Supabase Realtime Cloud Relay fallback**, so mobile 4G and symmetric NATs connect without port forwarding (plus optional self-hosted Node.js WS).
- **6 Party-Scaled Co-op Activities (`1..4P`):**
  1. `elemental_pads` — Stand simultaneously on elemental seals until conduits lock and open the chest.
  2. `logic_circuit` — Toggle linked XOR / Lights-Out rune pillars together until all light up.
  3. `pattern_puzzle` — Synchronize a 3×3 crystal matrix against the target gold outline.
  4. `obby_gauntlet` — Half the squad holds wind relays to kill crimson lasers while runners sprint to the Prism Goal.
  5. `hold_base` — Defend the central Prism Core against 3 scaled waves.
  6. `capture_flag` — Grab the crystal banner, pass it to a teammate with `[F]`, and escort it home.
- **Cross-Player Combat & Recovery:** Combine **9 elements (`28+1` reactions)** across builds (e.g., *Chroma Mage* primes Ice + *Prism Knight* triggers Thermal Shatter or *Prism* Refraction without wiping the primer). Downed allies get a 20s rescue window (`🆘`) with **`[F]` Co-op Revive**.
- **Fair Loot & Communication:** Everyone gets **Instanced Loot**, and if you pick up something a friend needs, hit **`🎁 THẢ CHO ĐỘI`** to toss a host-locked shared parcel on the ground (zero duplication bugs). Also includes built-in WebRTC Voice PTT (`[Z]`), 6 Tactical Pings (`[T]`), 8 Emotes (`[Y]`), 2-Way Escrow Trade, Guilds (`[G]`), and customizable Calling Cards (`[C]`).

*(Note: Primary UI text is Vietnamese, though HUD numbers, pings, and keycaps are visual and intuitive. Full source is MIT on GitHub: `TrungLegit/PixTel`.)*
```

---

## 4. `r/pixelart`

- **Recommended Flair:** `OC` / `Game Dev` / `Pixel Art`
- **Media to Upload Directly to Reddit Post:** [`../../docs/media/combat-color-wave.png`](../../docs/media/combat-color-wave.png) *(or carousel with [`../../docs/media/community-town.png`](../../docs/media/community-town.png) + [`../../docs/media/gameplay-demo.gif`](../../docs/media/gameplay-demo.gif))*
- **Guardrails:** `r/pixelart` strictly bans AI art and hates blurry/mismatched pixel scaling (mixels). Emphasize **strict `480×270` integer scaling (`imageSmoothingEnabled = false`)**, **16px tile grid**, **Hue-shifted Bleached vs Restored palettes**, and **`24×24` item icons + 4-direction `SkeletonRig` monsters/bosses**.

### Post Title
```text
[OC] Real-time Bleached-to-Restored 16-bit color wave in PIXTEL (Pure 480×270 Canvas 2D, 24×24 icons, 4-dir SkeletonRig bosses — 0% AI art)
```

### Post Body
```markdown
This is a live screenshot from **PIXTEL v4.4.4** showing the boundary between a **Bleached** desaturated zone and a **Restored** biome after activating a Color Pillar in our `480×270` Canvas 2D engine.

**Technical art specs (strictly zero AI art or upscaling):**
- **Base Canvas:** `480×270` integer-scaled (`imageSmoothingEnabled = false`) on a `16×16` dual-grid tilemap across 10 maps.
- **Dual-State Palettes:** Every biome, prop, NPC, crystal vein, and portal switches cleanly between cold desaturated **Bleached** ramps and hue-shifted **Restored** ramps in real time as the color wave expands.
- **Characters & Creatures:** 5 playable classes rendered with 3D-rigged `pixelfx` paper-doll layers (showing real equipped Helmet, Armor, and Weapons in 4 slots) + **27 monsters/bosses** baked into a 4-direction `SkeletonRig` atlas (`windup → atk → recover` frames) + **24×24** item icons (`220` items) and 9 world-space running ribbons/trails.

If you want to walk around the town square or inspect the palettes live in your browser (no install): https://pixtel.pages.dev/?utm_source=reddit&utm_medium=r_pixelart&utm_campaign=v444_launch  
Source & art style doc (`docs/ART_STYLE.md`): https://github.com/TrungLegit/PixTel
```

---

## 5. `r/PlayMyGame`

- **Recommended Flair:** `Playable Browser` / `Multiplayer` / `Action RPG`
- **Media to Upload Directly to Reddit Post:** [`../../docs/media/gameplay-demo.gif`](../../docs/media/gameplay-demo.gif) *(plus link to [`../../docs/media/mobile-twin-stick.png`](../../docs/media/mobile-twin-stick.png))*
- **Guardrails:** `r/PlayMyGame` requires a clear playable link, clear instructions on how to test, and specific questions you want testers to answer.

### Post Title
```text
[Browser / Mobile PWA] PIXTEL v4.4.4 — Looking for playtest feedback on our 5-class 16-bit Co-op ARPG (Loot curation, Ranger reload & Mobile Twin-Stick)
```

### Post Body
```markdown
**Playable Link (0 MB install, Guest play works immediately):** https://pixtel.pages.dev/?utm_source=reddit&utm_medium=r_playmygame&utm_campaign=v444_launch  
**Wiki & Item Database:** https://pixtel.pages.dev/wiki/

**PIXTEL v4.4.4** is a pure TypeScript + `480×270` Canvas 2D open-world Action RPG with 5 classes, 9 elements (`28+1` reactions), 10 maps, 8 bosses, and 2–4P hybrid WebRTC/Cloud Relay co-op. All trailers and screenshots are 100% live in-game footage (zero AI).

### What I specifically need your brutal feedback on in v4.4.4:
1. **Combat feel without a stamina wheel:** Does cooldown-only Dash (`[Space]`) + LoL-style directional/zone `[E]` aiming feel responsive enough during the first 10 minutes?
2. **Chroma Ranger (`Xạ Thủ Tinh Linh`):** Crossbow branches use a magazine + `[R]` reload alongside Quickstep `[E]` and rotating Boss Weak-Points. Does the cadence feel rewarding or clunky?
3. **v4.4.4 Clean Loot Curation:** Regular mobs now cap at 2 drops (auto-converting excess or off-class clutter directly into Gold). Do drops feel cleaner, and are Mira's 5-minute Blessings (`100G–120G`) worth buying early?
4. **Mobile Landscape PWA:** If you try it on a phone, how does the Twin-Stick + drag-to-aim `[E]` gesture feel?

Controls quick-card: `WASD` Move · `Space` Dash · `LMB` Attack / Hold for Just-Charge · `E` Skillshot · `Q` Ultimate · `F` Interact / Revive · `P` Create/Join 2–4P Co-op.

Thank you to anyone who tests for 10 minutes — drop bugs or harsh critiques below and I'll respond to every single one!
```

---

## 6. `r/gamedev`

- **Recommended Flair:** `Postmortem` / `Technical` / `Showcase`
- **Media to Upload Directly to Reddit Post:** [`../../docs/media/gameplay-demo.mp4`](../../docs/media/gameplay-demo.mp4) *(or [`../../docs/media/world-map.png`](../../docs/media/world-map.png))*
- **Guardrails:** `r/gamedev` removes self-promotion unless the post delivers **genuine engineering lessons**. Put the technical breakdowns front-and-center; keep the play/repo link concise at the bottom as a reference.

### Post Title
```text
Lessons from shipping a 2–4P 16-bit Co-op ARPG in pure TypeScript + 480×270 Canvas 2D (decoupling attack cadence from FPS, Web Audio BGM, and zero-dupe dropped loot)
```

### Post Body
```markdown
We just wrapped **v4.4.4** of **PIXTEL**, a zero-install browser/PWA 16-bit Action RPG built in TypeScript + Vite + raw HTML5 Canvas 2D (no Unity/Phaser/Godot runtime, zero AI-generated assets). Because we wanted instant load on mobile 4G and cross-device 2–4P co-op, we ran into four concrete engineering problems worth sharing:

### 1. Decoupling Combat Cadence from Render FPS (`30 / 60 / 120 Hz`)
Originally, cooldown timers and animation ticks drifted on 120 Hz displays vs 30 Hz mobile battery-saver. We isolated combat rhythm into a deterministic accumulator (`attackSpeed.ts` with `combatTime` / `nextAttackTime` + class cadence profiles) and backed it with per-peer token-bucket rate validation (`remoteHitBuckets`) on the Co-op Host so high-refresh clients don't silently gain DPS.

### 2. Zero-Bandwidth 16-Bit BGM & Spatial Co-op Audio in Web Audio API
Shipping MP3 loops for 10 maps + Boss arenas destroys instant PWA cold-start. Instead, `bgmSequencer.ts` drives real-time `triangle`/`square`/`sawtooth`/`sine` Web Audio oscillators directly from MIDI note arrays + BPM specs per biome, layered with `StereoPannerNode` + distance low-pass filtering (`playSpatialSfx`) for incoming Co-op teammate skills.

### 3. Hybrid WebRTC P2P + Cloud Relay Fallback for 4G/CG-NAT
Pure PeerJS WebRTC fails silently behind many mobile carrier symmetric NATs. Our `CoopClient` pairs PeerJS data channels with an automatic Supabase Realtime broadcast relay fallback (and an optional Node.js WebSocket server), letting mobile users join desktop hosts in one `?room=CODE` tap.

### 4. Zero-Duplication Shared Loot Without Escrow Locks
We already had a strict server-authoritative 2-way Escrow Trade modal (`[F]` / `offerRevision` locks), but mid-dungeon players just want to toss a friend a spare potion or bow. `CoopSharedLootSystem` lets a player drop a glowing parcel (`🎁`), removes it from their inventory immediately, imposes a `1.4s` self-pickup guard, and lets the Host atomically record `claimedIds` so two guests clicking simultaneously can never dupe an item.

**Other design lessons:** Deleting the stamina wheel completely in v4.3.6 fixed 80% of early player churn, and capping monster ground drops (`2/3/5` max + auto-gold conversion) stopped mid-fight bag micro-management.

If anyone wants to inspect the TypeScript implementation (MIT License) or test the `480×270` canvas renderer live:
- Repo: https://github.com/TrungLegit/PixTel
- Live build: https://pixtel.pages.dev/?utm_source=reddit&utm_medium=r_gamedev&utm_campaign=v444_launch
```

---

## 7. `Show HN` (Hacker News)

- **Recommended Format:** URL submission pointing to `https://pixtel.pages.dev/?utm_source=hackernews&utm_medium=show_hn&utm_campaign=v444_launch` *(or GitHub repo `https://github.com/TrungLegit/PixTel` — HN readers love direct playable demos with an MIT repo linked right in the Maker comment!)*
- **Guardrails:** Strictly neutral, factual, zero marketing hype, zero emojis in title. Post a transparent first comment detailing architecture, honest caveats (Vietnamese UI), and what feedback you're looking for.

### Submission Title (`<= 80` chars)
```text
Show HN: PIXTEL – 16-bit 4P co-op ARPG in pure TypeScript and 480x270 Canvas 2D
```

### Author First Comment (Post immediately after submitting)
```text
Hi HN, I'm sharing PIXTEL (v4.4.4), an open-source (MIT) 16-bit open-world action RPG built from scratch in TypeScript, Vite, and pure HTML5 Canvas 2D — playable with zero install on desktop browsers and mobile PWA.

Live demo (Guest mode starts immediately, no signup required): https://pixtel.pages.dev/
Wiki / item catalog: https://pixtel.pages.dev/wiki/
Source code: https://github.com/TrungLegit/PixTel

A few engineering notes on how it's built:

1. Rendering & Audio: Everything draws onto an integer-scaled 480x270 Canvas 2D (`imageSmoothingEnabled = false`) on a 16px dual-grid tilemap across 10 maps. Character rigs use procedural pixel sprites (`pixelfx`), 27 monsters/bosses use 4-directional skeletal frames, and all 10 biome BGM loops + boss music synthesize in real time via Web Audio oscillators (no external audio loop downloads). Zero AI-generated art or video was used anywhere.

2. Co-op across mobile 4G/CG-NAT: Rooms (`[P]`, 2–4 players, 1-tap `?room=CODE` invite URLs) run PeerJS WebRTC P2P with an automatic Supabase Realtime Cloud Relay fallback when carrier NATs block direct ICE, plus an optional self-hosted Node.js WebSocket server (`coopServer.ts`). Host arbitrates 6 party-scaled co-op activities (simultaneous elemental pads, XOR Lights-Out circuits, 3x3 pattern matrix, laser relay obby, 3-wave core defense, capture the flag) and enforces atomic parcel claiming for dropped item sharing (`CoopSharedLootSystem`) to prevent duping.

3. Combat & Loot Design: 5 classes with LoL-style directional/zone `[E]` skills, cooldown-based dashing (we removed the stamina wheel after playtests showed it hurt dodging flow), 9 elements with 28+1 cross-player reactions, and v4.4.4 monster-kill drop curation (capping ground clutter at 2/3/5 items and converting excess or off-class gear into gold).

Honest caveats: The in-game dialogue, UI labels, and Wiki are primarily in Vietnamese (built first for local friends and Discord groups), though HUD bars, keycaps (`WASD`, `Space`, `E`, `Q`, `F`, `I`, `M`, `P`), and pixel indicators are straightforward to navigate. On desktop Firefox/Chrome you can also press `[F3]` to inspect the live frame-time telemetry overlay.

Happy to answer questions about the Canvas 2D pipeline, FPS-independent attack cadence, or WebRTC/Cloud Relay fallback!
```
