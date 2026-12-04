# PIXTEL — Quy Chuẩn VFX, Game Feel, Hiệu Năng & Trợ Năng (`docs/VFX_STYLE.md`)

> **Phạm vi áp dụng:** Phase **G2 → G9** trên toàn bộ hệ thống VFX, Chiến đấu, Trang bị/Cường hóa, Boss/Quái, UI/Sự kiện, Tối ưu đa người chơi và Trợ năng của **PixTel**.
>
> **Tài liệu nền tảng & Tham chiếu kỹ thuật (Read-only baseline):**
> - Nguyên lý 7 tựa game & định lượng gốc: [docs/DESIGN_RESEARCH.md](./DESIGN_RESEARCH.md)
> - Quy chuẩn mỹ thuật 16-bit & bảng màu nền: [docs/ART_STYLE.md](./ART_STYLE.md)
> - Engine VFX & Atlas hiện hữu: [src/vfx/vfxManager.ts](../src/vfx/vfxManager.ts), [src/vfx/fxAtlas.ts](../src/vfx/fxAtlas.ts), [src/vfx/uiRarityFx.ts](../src/vfx/uiRarityFx.ts), [src/vfx/pixelfx/core/index.js](../src/vfx/pixelfx/core/index.js)
> - Engine chiến đấu & Dữ liệu gốc: [src/systems/combat.ts](../src/systems/combat.ts), [src/data/elements.ts](../src/data/elements.ts), [src/data/enemies.ts](../src/data/enemies.ts), [src/data/sets.ts](../src/data/sets.ts), [src/game.ts](../src/game.ts)

---

## 0. Bất Biến Kỹ Thuật & Ngân Sách Toàn Cục

1. **Khung hình & Tỷ lệ gốc:** Viewport nội bộ `VIEW_W = 480 px`, `VIEW_H = 270 px`, lưới `TILE_SIZE = 16 px`, `ctx.imageSmoothingEnabled = false`. Mọi tọa độ shake, particle, vệt chém, telegraph và chữ số nhảy đều làm tròn theo pixel nguyên (`Math.round`) khi blit lên canvas chính để giữ độ sắc 16-bit.
2. **Ngân sách CPU 60 FPS (PC yếu & Mobile PWA):** Theo đo đạc Baseline G0 (`feat/g0-asset-inventory @ f694560`), kịch bản Stress 20+ quái & VFX hiện tốn trung bình `7.706 ms` (P95 `29.51 ms`, tối đa `67.87 ms` với `2,733 fillRect` & `73` lệnh `lighter` → tụt còn `32.4 FPS` ở `4× CPU` và `21.6 FPS` ở `6× CPU`), kèm spike `57.17 ms` khi lazy-bake `FxAtlas` ở Ash Meadow. Từ Phase G2→G9, tổng thời gian `vfx.update(dt) + vfx.drawLayer("back") + vfx.drawLayer("front")` phải giảm xuống **`<= 0.90 ms/frame`** trung bình và **`<= 1.60 ms/frame`** ở P95 trong giao tranh 4 người Co-op, nhằm giữ tổng `step() + _render()` toàn game trong ngưỡng `<= 2.50 ms/frame` (`>= 60 FPS` ở mức `Vừa/Thấp` ngay cả trên CPU chậm 4×–6×).
3. **Bất biến Co-op & Authority:** Server/Host giữ toàn quyền quyết định sát thương, trạng thái, loot và nhịp AI. **Không bao giờ** dùng Hitstop đóng băng mô phỏng toàn cục khi phòng Co-op đang kết nối (`if (!this.coop.isConnected)` trong [src/game.ts](../src/game.ts#L3255)); mọi hiệu ứng Hitstop trong Co-op chuyển sang **Visual Target Micro-Freeze** trên thực thể mục tiêu.
4. **Hợp đồng Thế Giới Vô Sắc ↔ Khôi Phục (`Bleached ↔ Restored`):** Hiệu ứng trang trí, hào quang vũ khí `+5..+10`, hạt Cổ Vật Ẩn (`isHidden`) và môi trường phải kiểm tra `colorSys.isWorldPosRestored(x, y)`. Tại vùng `Bleached`, hạt phát sáng chuyển sang sắc tro lam lạnh (`#adb4c2`–`#cfd6e3`) và giảm `50%` mật độ; **ngoại lệ bắt buộc:** VFX chiến đấu cốt lõi (đòn đánh người chơi, phản ứng nguyên tố, đạn địch, Boss Telegraph và vòng cứu đồng đội) **luôn giữ 100% độ rực và độ rõ** để không bao giờ đánh đổi khả năng đọc giao tranh.
5. **Đọc hình không phụ thuộc màu đơn lẻ (Colorblind-Safe):** Mọi nguyên tố, mức độ nguy hiểm của Telegraph và loại số sát thương đều phải mã hóa kép bằng **Hình học + Nhịp chuyển động + Nhãn/Ký hiệu** song song với màu sắc.

---

## 1. Kiến Trúc Particle & VFX Data-Driven (`Phase G2`)

### 1.1. Kiểm toán hiện trạng & Điểm nghẽn GC cần triệt tiêu

Hiện tại [src/vfx/vfxManager.ts](../src/vfx/vfxManager.ts) quản lý `74` module động `PIXELFX_MODS` và `74` preset bake tĩnh `ATLAS_PRESETS` với các hằng số tĩnh `MAX_LIVE_FX = 26`, `MAX_POOLED_FX = 200`, `MAX_TEXTS = 64`, `MAX_DOTS = 180`, `CULL_MARGIN = 96`. Tuy đã có nền pool cho `pooledFx`, `textPool`, `dotPool`, vẫn còn **5 nguồn tạo rác bộ nhớ (GC allocations)** trong vòng lặp chiến đấu nặng cần loại bỏ triệt để ở Phase G2:

| Nguồn tạo rác hiện tại | Vị trí trong mã nguồn | Tác động ở giao tranh Co-op 4 người | Giải pháp `0 GC` bắt buộc từ Phase G2 |
|---|---|---|---|
| `this.livePool.push / splice` + gọi `createFx()` mỗi lần đánh | [vfxManager.ts](../src/vfx/vfxManager.ts#L467-L511), [fx.js](../src/vfx/pixelfx/core/fx.js#L51-L93) | Tạo object closure `createFx`, `resolveOptions`, mảng `Particles/Bits/Lights` mới 10–25 lần/giây | Chuyển `livePool` sang mảng slot cố định `LiveFxSlot[MAX_LIVE_FX]` + **Instance/Sim Reuse** hoặc pre-bake các hiệu ứng lặp/ngắn vào `FxAtlas` |
| `Particles.list.push / splice` & `Bits.list.push / splice` bên trong `pixelfx/core/sim.js` | [sim.js](../src/vfx/pixelfx/core/sim.js#L42-L64), [sim.js](../src/vfx/pixelfx/core/sim.js#L285-L303) | Mỗi hạt lửa/mảnh vỡ cấp phát object `{ k, x, y, vx, vy... }` rồi thu gom liên tục | Bổ sung `FixedParticlePool` (`Struct-of-Arrays` hoặc `slot.active` swap-back không `splice`, cấp phát sẵn `64` hạt/live-sim) |
| Gọi `ctx.save() / ctx.restore()` cho từng hạt/đạn và tìm kiếm tuyến tính `.find()` | [vfxManager.ts](../src/vfx/vfxManager.ts#L586-L601), [vfxManager.ts](../src/vfx/vfxManager.ts#L720-L729) | Hàng trăm state push/pop khi nhiều `pooledFx` không xoay (`angle === 0, !flip, alpha === 1`) | Bỏ `save/restore` ở nhánh nhanh (`angle === 0 && !flip && alpha === 1`), thay `find` bằng **O(1) Ring/Freelist Index** |
| Cấp phát mảng `[...this.remotePlayers.values(), ...this.publicPlayers.values()]`, `drawList.push({ draw: () => ... })` mỗi frame | [game.ts](../src/game.ts#L3822-L4860) | Tạo 50–120 closure hàm & object mỗi frame (`3,000–7,200` closure/giây) | Tái sử dụng `drawList` pre-allocated slots (reset `drawListCount = 0`), không tạo closure mới trong `_render()` cho VFX/particles |
| `this.atlas.get(...)` chưa warmup đầy đủ (`74` `PIXELFX_MODS` đăng ký / `79` file trên đĩa, `74` `ATLAS_PRESETS`) | [vfxManager.ts](../src/vfx/vfxManager.ts#L417-L431) | Gây spike lazy-bake lên tới **`57.17 ms`** (đo ở G0) khi gặp quái/phản ứng mới trên thiết bị yếu | Warm-up phân lô khi tải bản đồ (`mapLoadingTimer` `200–450 ms`) theo danh sách preset của biome hiện tại + boss tương ứng |

### 1.2. Kiến trúc Object Pooling `0 GC` trong vòng lặp Update & Render

Mọi hạt, hiệu ứng chuỗi, chữ số nhảy, vệt dư ảnh và telegraph đều phải vận hành trên **bộ đệm cấp phát sẵn một lần lúc khởi tạo (`VfxManager.constructor`)** — tuyệt đối **0 phép toán `new`, `{}`, `[]`, `.slice()`, `.filter()`, `.map()`, hay `document.createElement("canvas")` bên trong `update()` và `drawLayer()`**:

```ts
// Hợp đồng Pool 0-GC chuẩn hóa cho G2 (src/vfx/vfxManager.ts)
export interface VfxPoolBudgets {
  readonly maxLiveFx: number;       // Cao: 26 | Vừa: 16 | Thấp: 8 | Tắt: 4
  readonly maxPooledFx: number;     // Cao: 200 | Vừa: 120 | Thấp: 64 | Tắt: 32
  readonly maxDots: number;         // Cao: 180 | Vừa: 90 | Thấp: 32 | Tắt: 0
  readonly maxTexts: number;        // Cao: 64 | Vừa: 40 | Thấp: 24 | Tắt: 20
  readonly maxTelegraphs: number;   // Cố định 24 (tách khỏi livePool để không bao giờ bị đè!)
  readonly maxAfterimages: number;  // Cao: 24 | Vừa: 12 | Thấp: 6 | Tắt: 0
}
```

**Quy tắc bộ nhớ và vòng đời Pool:**
1. **Hai bộ đệm khung hình tái sử dụng của `pixelfx`:** Giữ cố định đúng `frameBack` và `frameFront` kích thước `480 × 270` (`color: Uint32Array(129600)`, `light: Uint32Array(129600)` — tổng `~1.04 MB` cho cả 2 frame). Trước khi vẽ mỗi frame chỉ gọi `clearFrame(frame)` (`TypedArray.fill(0)`) và blit sang `colorCanvas` / `lightCanvas` qua `ImageData` view dùng lại (`this.colorU32.set(frame.color)`).
2. **Tách riêng `TelegraphPool` khỏi `livePool`:** Hiện tại `pixtel/boss-telegraph` đang dùng chung `livePool` (`MAX_LIVE_FX = 26`), tiềm ẩn rủi ro bị hiệu ứng khác đẩy mất nếu priority tính sai. G2 bắt buộc tách `TelegraphSlot[24]` dùng **Priority P0 bất khả xâm phạm** (hoặc đảm bảo slot `P0` không bao giờ bị evict bởi VFX thường).
3. **Chính sách Eviction khi đầy pool:**
   - Với `pooledFx` và `livePool`: chuẩn hóa thứ tự `P0 (0) > P1 (1) > P2 (2) > P3 (3) > P4 (4)` (thay thế thang cũ `1..6` trong `vfxManager.ts`); khi đầy chỉ evict slot có giá trị số `priority` lớn hơn (ưu tiên thấp hơn); nếu cùng `priority`, chọn slot có `age / maxLife` lớn nhất (gần tắt nhất). **Không bao giờ** evict slot `P0` (`priority === 0`: Boss Telegraph, Safe Zone, Vòng cứu Co-op).
   - Với `textPool`: ưu tiên giữ `Crit`, `Reaction`, `Guard Break`, `Downed/LevelUp`; chỉ tái chế slot `normal` cũ nhất.
4. **Cắt tỉa ngoài khung nhìn (Viewport Culling) trước khi blit:**
   - `pooledFx`: bỏ qua nếu `sx < -CULL_MARGIN || sy < -CULL_MARGIN || sx > VIEW_W + CULL_MARGIN || sy > VIEW_H + CULL_MARGIN` (`CULL_MARGIN = 96 px`).
   - `livePool`: bỏ qua nếu tâm ngoài biên `200 px` (cho tia `prism-beam` dài `175 px` & sóng `color-wave`).
   - `dotPool`: bỏ qua ngoài biên `4 px`; `textPool`: bỏ qua ngoài biên `12 px`.
5. **Thử nghiệm xác nhận `0 GC`:** Trong bài kiểm tra stress test (`15` quái + `4` Hero dùng `[Q]` đồng thời trong `300` frame), tổng số `Array` / `Object` phát sinh mới trong `vfx.update() + vfx.drawLayer()` phải bằng `0` (có thể kiểm tra bằng `performance.measureUserAgentSpecificMemory` / Chrome DevTools Allocation Timeline hoặc hook đếm cấp phát ở `/dev/vfx`).

### 1.3. Kiến trúc VFX Data-Driven (`VfxCueRegistry`)

Thay vì viết rải rác `vfx.spawnLive(...)`, `vfx.spawnPooled(...)`, `addShake(...)`, `addHitstop(...)` trực tiếp trong hàng chục nhánh `if/else` của [src/systems/combat.ts](../src/systems/combat.ts), Phase G2 chuẩn hóa một **bảng đăng ký dữ liệu tập trung (`src/data/vfxCues.ts`)**:

```ts
export type VfxLayerKind = "back-ground" | "y-sorted-back" | "y-sorted-front" | "front-additive";
export type VfxPriority = 0 | 1 | 2 | 3 | 4; // 0 = P0 Critical (Telegraph), 4 = P4 Ambient

export interface VfxCueSpec {
  id: string;                            // Ví dụ: "cue_slash_knight_n3", "cue_rx_fire_ice"
  kind: "atlas" | "live" | "composite";
  atlasPreset?: string;                  // Khóa trong ATLAS_PRESETS
  liveModId?: string;                    // Khóa trong PIXELFX_MODS
  layer: VfxLayerKind;
  priority: VfxPriority;
  palette?: readonly string[];           // Override bảng màu (khớp PAL hoặc ELEMENT_META)
  scale?: number;                        // Mặc định 1.0
  durationMs: number;
  lightK: number;                        // 0.0..1.25 (nhân thêm theo Quality Tier)
  juice?: {
    hitstopMs: number;
    coopTargetFreezeMs: number;
    shakePx: number;
    shakeDecay: "linear_fast" | "linear_med" | "exp_12" | "exp_10" | "exp_7";
    hitFlashWhiteFrames: number;         // Chuẩn: 1..2 frame (17..34 ms)
    hitFlashTintFrames: number;          // Chuẩn: 2..4 frame (33..67 ms)
    hitFlashTintHex?: string;
  };
  coopRule: {
    scaleMult: number;                   // Đồng đội: 0.80 (Vừa), 0.65 (Thấp)
    alphaMult: number;                   // Đồng đội: 0.85 (Cao), 0.60 (Vừa), 0.40 (Thấp)
    hideInMinimal: boolean;              // True với đòn thường/hạt trang trí của đồng đội
  };
  reducedMotion: {
    disableShake: boolean;
    capLightK: number;                   // Trần <= 0.45 khi giảm chớp sáng
    staticFallback?: string;             // Atlas tĩnh hoặc vòng nét mảnh thay hiệu ứng chớp
  };
  subCues?: readonly string[];           // Cho phép ghép chuỗi cue (vd: Slash + HitSpark + Dots)
}
```

### 1.4. Phân Lớp Vẽ (`Render Layer Stack`) & Dual-Buffer `pixelfx` (`color` + `light`)

Vòng lặp `_render()` trên canvas `480 × 270` tuân thủ nghiêm ngặt **6 lớp vẽ từ sau ra trước**, giữ vững tính chân thực 2.5D top-down và hiệu năng `putImageData`:

| Thứ tự | Tên lớp (`Layer`) | Thành phần được vẽ trong lớp | Cơ chế `pixelfx` & Chế độ hòa trộn | Quy tắc Tối ưu & Quality Tier |
|---|---|---|---|---|
| **L0** | `ground-tilemap` | Mặt đất tile `16×16` (`Bleached`/`Restored`), nước gợn sóng, mặt sàn địa hình | `tileRenderer.drawVisibleGround()` | Cache chunk tĩnh, chỉ re-bake khi sóng `colorSys` đi qua |
| **L1** | `ground-fields` | Vùng hiệu ứng mặt đất dài hạn (`acid_pool`, `moss_pool`, `flame_trail`, `bleach_zone`, `null_frost`, `chroma_bloom`) | Pixel rect/oval dither mềm có viền 1px | Tắt bong bóng động ở mức `Tắt` |
| **L2** | `back-ground` | **Telegraph báo đòn Boss/Quái** (`circle/cone/line/cross/safe_zone`), vòng phong ấn Arena, `vfx.drawLayer("back")`, `waypoint-pad`, `spawn-portal`, `color-wave`, **bóng tiếp đất (`rgba(8,10,20,0.34–0.40)`)**, nửa sau của `lootBeam` (`drawBack`), vòng chân Set & cường hóa | Vẽ từ `frameBack` (`color` Bayer 4×4 dither + `light` `lighter`) và `TelegraphPool` | Ở mức `Tắt`, bỏ `lighter` cho ground wave, chỉ giữ khung viền 1px của Telegraph & Safe-Zone |
| **L3** | `y-sorted` | Tất cả thực thể 2.5D sắp xếp tăng dần theo `footY`: Portal, Công trình, Cây/Đá, Waypoint, Bia Ký, Bệ Thử Thách, Totem, Rương, Mỏ, NPC, Turret, Quái/Boss, Hero cục bộ & đồng đội Co-op. **Thứ tự nội bộ 1 Hero:** *(1) Bóng chân → (2) `set-aura` `drawBack` → (3) Dư ảnh Dash/Clone → (4) Sprite Paper-Doll (có `hitFlash` 1–2f trắng / tint) → (5) `set-aura` `drawFront` + vệt vũ khí* | Kết hợp Sprite 2D + `BakedAtlas` 2 lớp (`drawBack` trước hero, `draw` sau hero) + `whiteCanvas` cho Hit Flash | Đồng đội Co-op ở mức `Thấp/Tắt` ẩn `set-aura` & dư ảnh để giữ rõ silhouette bản thân |
| **L4** | `front-additive` | Đạn bay (`projectiles`), `vfx.drawLayer("front")` (vệt chém smear, tia `prism-beam`, nổ phản ứng, `rarity-aura` rơi đất, `heal`, `level-up` cột sáng), `dotPool` hạt pixel rời, thanh Stamina & khóa mục tiêu | **Chuẩn Dual Buffer `pixelfx`:** *(1)* Blit `colorCanvas` (pixel đục/dither Bayer 4×4) ở chế độ `source-over`; *(2)* Chuyển `globalCompositeOperation = "lighter"` blit `lightCanvas` | Mức `Cao`: bật toàn bộ `lighter`. Mức `Vừa`: giữ cho Hero, Boss, Reaction. Mức `Thấp`: chỉ giữ Boss Telegraph & Loot Legendary. Mức `Tắt` / `Giảm chớp sáng`: tắt hoàn toàn `lighter`, vẽ fallback alpha phẳng `0.72` từ `color` |
| **L5** | `world-text-overlay` | Chữ số sát thương nhảy (`textPool`), nhãn trạng thái (`CHÍ MẠNG!`, `GUARD BREAK!`, `CHROMA DODGE!`, `GỤC`, `LEVEL UP!`), thanh máu/giáp trắng mini trên đầu quái | Vẽ trực tiếp pixel raster `1×1` với viền tối `1 px` `#100c18` (4-neighbor cross outline) | Luôn đặt trên lớp additive để số không bao giờ bị ánh sáng chói che mất |
| **L6** | `screen-transition-post` | Chuyển cảnh Portal (`Iris/Diamond Pixel Wipe` hoặc `Crossfade`), viền cảnh báo HP thấp (tối đa `alpha 0.18` dịu mắt) | Mask hình học pixel sắc cạnh (không Gaussian blur CSS) | `prefers-reduced-motion` bắt buộc dùng Crossfade tĩnh `200 ms` |

**Cơ chế Dual Buffer `color` + `light` của `pixelfx`:**
- Bộ đệm `color` (`Uint32Array`) ghi bằng `Painter.put()` sử dụng **ngưỡng Bayer `4×4`** (`BAYER[((sy & 3) << 2) | (sx & 3)]`) thay vì mờ bán trong suốt, giữ cạnh pixel luôn sắc gãy gọn dù chuyển động nhanh.
- Bộ đệm `light` (`Uint32Array`) cộng dồn kênh RGB (`Math.min(255, dst + src * k)`) qua `Painter.add()`, chỉ chịu ảnh hưởng của hệ số `p.lightK` (`opts.light`). Khi xuất ra canvas chính, `_blitFrame()` chỉ tốn **đúng `2` lần gọi `putImageData` + `2` lần `drawImage`** cho toàn bộ các hiệu ứng `livePool` trong một lớp (`back` hoặc `front`), giữ chi phí vẽ cực thấp ở 60 FPS.

### 1.5. Sự Kiện Frame (`Frame Events`) & Chuẩn Khớp Nhịp 3 Pha Động Học

**Vấn đề cần khắc phục:** Trong [src/systems/combat.ts](../src/systems/combat.ts#L525-L561), nhiều đòn đánh hiện gọi `_meleeArcHit()` hoặc `_spawnPlayerProj()` ngay tại thời điểm nhấn nút (`u = 0.0`), trong khi hoạt ảnh lấy đà (`Anticipation`) kéo dài đến `u = 0.22–0.30`. Điều này làm quái bị giật lùi trước khi kiếm vung tới.

Từ Phase G2, mọi đòn đánh, kỹ năng và hành động đều phát sự kiện theo **tiến độ chuẩn hóa `u ∈ [0, 1]`** tuân theo tỷ lệ 3 pha của *Dead Cells* (**20–25% Lấy đà · 15–22% Ra đòn + Vệt chém Smear · 55–60% Thu đòn**):

```ts
export type FrameEventType =
  | "onFootstep"       // Kích hoạt hạt bụi chân + sfx.playFootstep(surface, sprinting)
  | "onVfxFrame"       // Sinh vệt chém smear / muzzle flash / aura / telegraph tại offset vũ khí
  | "onHitFrame"       // Mở khung gây sát thương & áp dụng Hitstop / Shake / Hit Flash
  | "onAfterimage"     // Lưu bóng dư ảnh (Dash / Clone / Enemy charge)
  | "onAudioCue"       // Phát âm thanh lấy đà, tụ lực, gầm boss, cảnh báo
  | "onIFrameEnd";     // Kết thúc khung bất tử (Dash / Revive)

export interface AnimationFrameEvent {
  atProgress: number;  // u trong [0, 1] (hoặc mảng mốc lặp cho walk/sprint)
  event: FrameEventType;
  tag: string;         // Ví dụ: "slash_smear", "footstep_l", "hit_primary", "telegraph_snap"
  cancelableFrom?: number; // Mốc u cho phép hủy pha thu đòn sang Dash/Combo (mặc định 0.65)
}
```

| Hành động / Trạng thái | Thời lượng chuẩn (`ms`) | Keyframes (`60 FPS` step) | Pha Ant / Act+Smear / Rec | Chuẩn các mốc `Frame Events` theo tiến độ `u` |
|---|---|---|---|---|
| **Hero: Đi bộ (`walk`)** | `500 ms` (lặp `8 FPS`) | `4` frame | Đối xứng `25/25/25/25%` | `u = 0.25, 0.75` → `onFootstep` (khóa nhịp âm `390 ms`), `onVfxFrame("walk-dust-tiny")` trên cát/bùn |
| **Hero: Chạy nhanh (`sprint`)** | `440 ms` (lặp `13.6 FPS`) | `6` frame nghiêng `12°` | Bước sải rộng + bụi gót | `u = 0.16, 0.66` → `onFootstep` (khóa nhịp `285 ms`) + `onVfxFrame("dirt-puff", scale: 0.34)` |
| **Hero: Lướt (`dash`)** | `160–200 ms` | `3` frame (`co → lướt → đáp`) | `20% / 55% / 25%` | `u = 0.00` → `onVfxFrame("dash-trail")` + `onAudioCue("dash")`; `u = 0.18, 0.42, 0.65` → `onAfterimage`; `u = 0.85` → `onIFrameEnd` *(Chroma Dodge window = `0..140 ms` đầu)* |
| **Hero: Đánh thường `N1 / N2`** | `220–320 ms` | `4–5` frame (`18–22 FPS`) | `22% / 18% / 60%` | `u = 0.00` → `onAudioCue("windup")`; `u = 0.22` → `onVfxFrame("smear")` (vẽ cung `110°–140°` trong `1–2f`); `u = 0.26` → `onHitFrame`; `u >= 0.65` → mở cancel sang `Dash`/`N2` |
| **Hero: Finisher `N3`** | `340–420 ms` | `6` frame (`18 FPS`) | `26% / 22% / 52%` | `u = 0.26` → `onVfxFrame("heavy-smear")` (`150°–180°`); `u = 0.32` → `onHitFrame`; `u = 0.68` → mở `quickChargeTimer` (`1.3s`) |
| **Hero: Tụ Lực (`Charge / Just`)** | `360–440 ms` *(sau khi thả)* | `6` frame | `28% / 20% / 52%` | `chargeTime >= reqCharge` → `onVfxFrame("charge-ready")`; `Just-Window (+120..+340 ms)` → `onVfxFrame("just-flash")` trắng-vàng; Khi thả `u = 0.24` → `onVfxFrame("release")`, `u = 0.30` → `onHitFrame` |
| **Hero: Kỹ năng Vũ khí `[E]`** | `340–520 ms` | `6` frame | `26% / 22% / 52%` | `u = 0.05` → `onAudioCue("skill_cast")`; `u = 0.26` → `onVfxFrame(weaponFx)`; `u = 0.32` → `onHitFrame` *(ngắt được Counter Windup → `SKILL BREAK!`)* |
| **Hero: Tuyệt kỹ Class `[Q]`** | `550–800 ms` | `8` frame | `28% / 32% / 40%` | `u = 0.00` → `onAudioCue("ult")` + `overdrive-aura`; `u = 0.28` → `onVfxFrame(ultFx)` + `colorSys.triggerWave(110)`; `u = 0.32` → `onHitFrame` |
| **Hero: Nhận đòn (`hurt`)** | `200 ms` | `2–3` frame | `30% / 70%` | `u = 0.00` → `onVfxFrame("hit-spark")` + Hit Flash trắng `1–2f`; `u = 0.17` (`34 ms`) → tắt flash trắng sang tint đỏ `110 ms` |
| **Hero: Gục / Hồi sinh** | `500 ms` gục / `600 ms` dậy | `4f` gục / `5f` dậy | — | Gục `u = 0.30` → `onAudioCue("downed")`, `u = 1.00` → `onVfxFrame("downed-ring")`; Hồi sinh `u = 0.20` → `onVfxFrame("heal-burst")`, `u = 1.00` → `onIFrameEnd` |
| **Quái & Boss: Đòn đánh** | `420–1400 ms` | `4–8` frame | `30–40% / 20% / 40–50%` | `u = 0.00` → `onVfxFrame("telegraph")` + `onAudioCue("telegraph")`; `u = 0.15..0.28` → `Danger Glint`; `u = 0.85` của Telegraph → Snap Flash; `u = 0.35..0.42` của anim → `onHitFrame` |

---

## 2. Bảng Thông Số Combat Juice Chuẩn (`Phase G7`)

### 2.1. Bảng Thông Số Hitstop, Screen Shake, Hit Flash & Squash/Knockback (`60 FPS`, `1f ≈ 16.67 ms`)

> **Quy tắc hiệu chỉnh từ code hiện tại:** [src/game.ts](../src/game.ts#L3260) đang dùng chung `shake -= 18 * dt` và [src/systems/combat.ts](../src/systems/combat.ts#L2779) đặt `e.hitFlash = 0.13s` (`~8 frame` trắng đặc), `player.hitFlash = 0.22s` (`~13 frame`). G7 tách Hit Flash thành **pha Trắng tinh `1–2f` sắc nét** + **pha Tint màu hệ/đỏ `2–4f`**, đồng thời áp trần chống rung quá mức và chế độ Co-op không đóng băng giả lập.

| Tình huống chiến đấu | Hitstop Solo (`ms` / `frames`) | Hitstop Co-op *(Micro-Freeze mục tiêu)* | Shake Biên độ (`px` trên `480×270`) | Tần số & Hàm tắt dần Shake (`Decay`) | Hit Flash *(Pha 1 Trắng + Pha 2 Tint)* | Knockback & Squash/Stretch (`sX × sY ≈ 1`) |
|---|---|---|---|---|---|---|
| **Đòn thường LMB (`N1`, `N2`)** | `0 – 17 ms` (`0–1f`) | `0 ms` | `0.8 – 1.2 px` | `32 Hz` · Tuyến tính nhanh `24 px/s` (`~45 ms`) | `1f` (`17 ms`) `#ffffff` + `2f` (`33 ms`) tint `40%` màu đòn | Lùi `2–3 px` trong `90 ms` · `sX: 1.08, sY: 0.92` |
| **Combo Finisher (`N3`)** | `33 – 45 ms` (`2–3f`) | `33 ms` *(target-only)* | `2.2 – 2.8 px` | `36 Hz` · Tuyến tính `20 px/s` (`~125 ms`) | `1–2f` (`25 ms`) `#ffffff` + `3f` (`50 ms`) tint màu hệ | Lùi `6–8 px` (`110 ms`) · `sX: 1.16, sY: 0.86` |
| **Tụ Lực thường (`Charge`)** | `42 – 50 ms` (`2.5–3f`) | `40 ms` *(target-only)* | `3.2 – 3.8 px` | `38 Hz` · Tuyến tính `18 px/s` (`~190 ms`) | `2f` (`33 ms`) `#ffffff` + `3f` (`50 ms`) vàng nhạt `#fff09a` | Lùi `10–14 px` (`120 ms`) · `sX: 1.20, sY: 0.84` |
| **Tụ Lực Chuẩn (`Just-Charge`)** | `55 – 67 ms` (`3–4f`) | `48 ms` *(target-only)* | `4.2 – 4.8 px` | `40 Hz` · Hàm mũ `amp * e^(-12t)` (`~230 ms`) | `2f` (`33 ms`) `#ffffff` + `4f` (`67 ms`) vàng `#ffe066` | Lùi `14–18 px` (`130 ms`) · `sX: 1.24, sY: 0.81` |
| **Chí mạng (`Crit`) *(Cộng thêm)*** | `+16 ms` (`+1f`) | `+16 ms` *(target-only)* | `+1.0 px` *(kẹp trần 7 px)* | Gộp vào hàm tắt dần hiện tại | Đổi viền Pha 2 sang vàng `#ffe25a` | Kèm `crit-gold` spark + rung số sát thương `±1 px` |
| **Kỹ năng Vũ khí `[E]`** | `35 – 55 ms` (`2–3f`) | `35 ms` *(target-only)* | `3.0 – 4.0 px` | `38 Hz` · Tuyến tính `18 px/s` (`~200 ms`) | `2f` (`33 ms`) `#ffffff` + `3f` (`50 ms`) màu nguyên tố `[E]` | Theo vector `[E]` (`0–16 px`) · `sX: 1.15, sY: 0.87` |
| **Tuyệt kỹ `[Q]` / Phản ứng Nguyên tố** | `55 – 80 ms` (`3–5f`) | `50 ms` *(target-only)* | `4.0 – 5.5 px` | `42 Hz` · Hàm mũ `amp * e^(-12t)` (`~260 ms`) | `2f` (`33 ms`) `#ffffff` + `4f` (`67 ms`) màu `REACTION_SPECS` | Đẩy/Hút `14–26 px` (`Boss ×0.35`) · nảy `sX: 1.22, sY: 0.82` |
| **Chroma Dodge / Just-Parry** | `45 – 60 ms` (`3–4f`) | `35 ms` *(local visual)* | `2.2 – 2.8 px` | `42 Hz` · Hàm mũ `amp * e^(-14t)` (`~160 ms`) | Hero viền sáng `3f` vàng-cyan `#ffe066` / `#5ef2ff` | Bật `2` dư ảnh lăng kính + hồi tài nguyên |
| **Phá Giáp Trắng / Ngắt Phản Đòn (`GUARD / PARRY BREAK`)** | `75 – 95 ms` (`4.5–6f`) | `60 ms` *(target-only)* | `5.0 – 6.2 px` | `45 Hz` · Hàm mũ `amp * e^(-10t)` (`~320 ms`) | `2f` (`34 ms`) `#ffffff` + `4f` (`67 ms`) cyan `#5ef2ff` / vàng `#ffe066` | Mục tiêu rung ngang `±1.5 px` trong `150 ms` + Choáng |
| **Player bị đánh trúng** | `35 – 50 ms` (`2–3f`) | `0 ms` *(chỉ flash/shake)* | `3.8 – 4.5 px` | `36 Hz` · Tuyến tính `18 px/s` (`~220 ms`) | `1–2f` (`25 ms`) `#ffffff` + `100 ms` tint đỏ `#ff4466` + nháy I-frame `24 Hz` | Giật lùi `4–6 px` ngược hướng đòn |
| **Hạ Boss Vùng / World Boss** | `110 ms` (`~6.5f`) | `80 ms` *(target-only)* | `6.5 – 7.0 px` *(Trần)* | `30 Hz` · Hàm mũ `amp * e^(-7t)` (`~450 ms`) | `2f` trắng + `4f` chớp tím/vàng (`<= 3 Hz` nếu Reduce Flash) | `disintegrate` + Sóng `ColorRestoration` bùng màu |

### 2.2. Quy Luật Toán Học & Giới Hạn Trần Cho Hitstop, Shake, Knockback

1. **Quy tắc cộng dồn & Khoảng nghỉ Hitstop (`Anti-Stutter Gate`):**
   - Không cộng nối tiếp các hitstop nhỏ thành đóng băng kéo dài; dùng `hitstop = Math.min(0.150, Math.max(hitstop, incomingSec))` (**trần tuyệt đối `150 ms`**).
   - Các đòn đa hit nhanh (như `bit_rogue` flurry hoặc `prism_storm` tick `0.22s`) dùng **Refractory Gate `80 ms`**: bỏ qua micro-hitstop `< 25 ms` nếu vừa có hitstop kết thúc trong vòng `80 ms` trước đó, trừ khi phát sinh **Crit / Reaction / Guard Break**.
   - **Co-op Visual Target Micro-Freeze:** Trong Co-op, `e.freezeVisualTimer = targetFreezeSec` chỉ giữ nguyên frame animation & rung ngang `±1 px` trên riêng sprite `e` mà không làm chậm `dt` của chuyển động/AI/mạng.
2. **Quy tắc Screen Shake chống chóng mặt (`Pixel-Locked Trauma`):**
   - Dùng biên độ tối đa **trần cứng `MAX_SHAKE_PX = 7.0 px`** trên lưới `480×270` (`~2.6%` chiều cao màn hình) để giữ chữ và mục tiêu luôn đọc được.
   - Offset mỗi frame tính theo bước lượng tử hóa tần số `freq ∈ [28, 45] Hz` và dịch theo vector hướng đánh `0.65` + vuông góc `0.35`:
     $$\text{shakeX} = \text{round}\big(\text{amp} \cdot (0.65 \cdot \cos\theta \cdot \sin(\omega t) + 0.35 \cdot n_x)\big)$$
     $$\text{shakeY} = \text{round}\big(\text{amp} \cdot (0.65 \cdot \sin\theta \cdot \sin(\omega t) + 0.35 \cdot n_y)\big)$$
   - Tự động đặt `shake = 0` khi mở Modal (`activeModal !== null`), đang ở màn hình Home, hoặc người chơi bật công tắc tắt rung / `prefers-reduced-motion`.
3. **Hit Flash 2 Pha & Đường cong Knockback:**
   - **Hit Flash:** Rút ngắn `e.hitFlash` đặc trắng từ `130 ms` xuống **`1–2 frame` (`17–34 ms`)** qua `whiteCanvas`, nối tiếp bằng **`34–67 ms`** tint màu nguyên tố (mức pha trộn `50%` giữ nguyên chi tiết đường nét bên trong sprite). Điều này khắc phục hiện tượng quái nháy thành cục trắng kéo dài khi bị đánh liên tục.
   - **Knockback mượt (`outCubic`):** Thay vì dịch chuyển tức thời 1 frame `moveWithCollision(e, kbX * kb, kbY * kb)` gây "giật teleport", áp xung lực `kbVel` phân rã trong `90–130 ms` (`Boss ×0.35`, bằng `0` khi Boss đang gồng pha chuyển đổi hoặc `Bleach Shield > 0` nếu là đòn nhẹ `light`).

### 2.3. Quy Chuẩn Chữ Số Sát Thương Nhảy & Nhãn Trạng Thái (`Damage Numbers`)

> **Lỗi kỹ thuật bắt buộc sửa ở G2/G3:** [src/vfx/pixelfx/core/font.js](../src/vfx/pixelfx/core/font.js) hiện chỉ hỗ trợ `A–Z`, `0–9` và một số dấu câu cơ bản, khiến hàm `rasterText("GỤC", "mini")` trong [src/game.ts](../src/game.ts#L4739) bị mất chữ `Ụ` và không thể vẽ `SỐC NHIỆT!`, `BÙNG ĐỘC VIÊM!`, `KHÚC XẠ CẦU VỒNG!`. G2/G7 **bắt buộc bổ sung đủ bảng glyph bitmap `5×7` / `6×9` cho toàn bộ 134 ký tự tiếng Việt có dấu** (`À-Ỹ, Ă, Â, Đ, Ê, Ô, Ơ, Ư` cùng thanh sắc, huyền, hỏi, ngã, nặng) hoặc dùng atlas bitmap chuyên dụng.

| Loại chữ nổi | Kiểu chữ & Chiều cao (`1×` px) | Màu `0–34 ms` đầu (`1–2f`) | Màu chính & Viền (`1 px` outline `#100c18`) | Quỹ đạo (`vx`, `vy`, `gravity`) | Thời lượng sống & Biến mất (`ms`) | Ví dụ hiển thị chuẩn |
|---|---|---|---|---|---|---|
| **1. Sát thương Thường** | `mini` (`5 px` cao, số đậm) | `#ffffff` (Trắng tinh) | `#f8fafc` (Sát thương vật lý) hoặc `#ffd8b8` (Địch đánh trúng Player: `#ff4466`) | `vx ∈ [-8, +8] px/s`, `vy = -34 px/s`, `g = +65 px/s²` | `650 ms` (nháy tắt `130 ms` cuối tại `24 Hz`) | `142`, `-28` |
| **2. Chí mạng (`Crit`)** | `big` (`7 px` cao, nảy `scale 1.15× → 1.0×` trong `80 ms`) | `#ffffff` (Trắng tinh) | Lõi `#ffe25a` (Vàng rực) · Kẹp biểu tượng `✦` hoặc `!` | `vx ∈ [-7, +7] px/s`, `vy = -48 px/s`, `g = +65 px/s²`, rung ngang `±1 px` (`180 ms` đầu, tắt khi Reduced Motion) | `850 ms` (nháy tắt `170 ms` cuối) | `✦ 486!`, `CRIT 1,280!` |
| **3. Phản ứng Nguyên tố** | `big` (`7 px`) hoặc `1.25×` cho `KHÚC XẠ CẦU VỒNG!` | `#ffffff` (Trắng tinh) | Màu chuẩn của từng Reaction trong `REACTION_SPECS` (ví dụ `#ff9944` Sốc Nhiệt, `#ff88f2` Khúc Xạ) | `vx = 0`, `vy = -52 px/s`, giảm tốc `drag 3.2/s` (lơ lửng dễ đọc giữa giao tranh) | `950 ms` (`fade` 2 bước dither ở `200 ms` cuối) | `SỐC NHIỆT 640!`, `QUÁ TẢI 520!` |
| **4. Hồi máu / Tài nguyên** | `mini` (`5 px` cho hồi nhỏ `<= 15`) / `big` (`7 px` cho Bình máu / `Chroma Ignis`) | `#e6fff0` | HP: `#44ee88` · Stamina: `#62c8f4` · Overdrive `[Q]`: `#ff88f2` · Vàng: `#ffe066` | Bay thẳng lên êm `vx = ±2 px/s`, `vy = -26 px/s`, `g = +18 px/s²` (không rung) | `750 ms` | `+65 HP`, `+18 STAM`, `+12% [Q]`, `+35G` |
| **5. Né / Chroma Dodge** | `big` (`7 px`) cho `CHROMA DODGE!` / `mini` (`5 px`) cho `NÉ!` | `#ffffff` | `CHROMA DODGE!`: `#ffe066` (viền `#3b114a`) · `NÉ!`: `#5ef2ff` · `JUST PARRY!`: `#ffe066` | Nảy chéo lên `vy = -42 px/s`, `g = +45 px/s²` | `800 ms` | `CHROMA DODGE!`, `NÉ!`, `JUST PARRY!` |
| **6. Miễn nhiễm / Giáp / Kháng** | `mini` (`5 px`) | `#cbd5e1` | Miễn nhiễm: `#cbd5e1` (kèm ký hiệu `🛡`) · Hấp thụ Giáp Trắng: `#b8d0eb` · Giảm sát thương Bleached: `#94a3b8` | Trượt ngang nhẹ `vx = ±14 px/s`, `vy = -18 px/s`, `g = +40 px/s²` | `600 ms` | `MIỄN NHIỆM`, `KHÁNG -45%`, `GIÁP 80` |
| **7. Phá Giáp / Ngắt Đòn / Thăng Cấp** | `big` (`7 px`, `scale 1.2×`) | `#ffffff` | `GUARD BREAK!`: `#5ef2ff` · `PARRY BREAK! / SKILL BREAK!`: `#ffe066` · `GỤC`: `#ff5268` · `LEVEL UP!`: `#ffe066` | `vy = -44 px/s`, neo trên đầu mục tiêu `250 ms` rồi trôi lên | `1050 ms` (`1400 ms` cho `LEVEL UP!`) | `PHÁ GIÁP!`, `NGẮT ĐÒN!`, `GỤC`, `CẤP 12! +3 PT` |

**Chống chồng chữ (Anti-Overlap Stagger):** Khi một thực thể nhận nhiều số trong cùng cửa sổ `120 ms` (ví dụ Crit + Phản ứng + Hồi máu từ hút máu), slot mới tự động dịch `y -= activeSameTargetCount * 7 px` và đảo dấu `vx` xen kẽ (`-7 px/s`, `+7 px/s`) để không đè lên nhau.

---

## 3. Ngôn Ngữ Thị Giác: 9 Nguyên Tố, 28+1 Phản Ứng, Buff/Debuff & Sự Kiện Lớn

### 3.1. Bảng Quy Chuẩn 9 Nguyên Tố ([src/data/elements.ts](../src/data/elements.ts))

| ID (`CanonicalElement`) | Nhãn | Màu Lõi & Sáng (`color / accent`) | Ramp 4 Nấc (`Dark → Mid → Hot → Core`) | Hình học đặc trưng *(Đọc không cần màu)* | `hitPreset` / `projPreset` | Dấu ấn trên đầu địch (`status pip`) | Biến thể khi ở vùng `Bleached` |
|---|---|---|---|---|---|---|---|
| `fire` | **HỎA** | `#ff5533` / `#ffaa66` | `#4d0c08 → #cc2614 → #ff5533 → #ffd89b` | Ngọn lửa răng cưa hướng lên + tàn tro bay chéo | `hit-fire` / `proj-fireball` | Giọt lửa 3 đỉnh bập bùng | Giữ nguyên cho combat (`100%` sắc) |
| `ice` | **BĂNG** | `#38e8ff` / `#c8fbff` | `#0b2c4d → #1488cc → #38e8ff → #f0feff` | Hình thoi/lục giác nhọn vát `45°` + mảnh vỡ sắc | `hit-ice` / `proj-icelance` | Viên tinh thể thoi góc cạnh | Giữ nguyên cho combat |
| `nature` | **MỘC** | `#44ee88` / `#b8ffd8` | `#0b331b → #1b994b → #44ee88 → #e6fff0` | Bào tử tròn nở bọt + dây leo gai zíc-zắc | `hit-poison` / `proj-poison` | Đốm lá/giọt độc 2 hạt | Giữ nguyên cho combat |
| `volt` | **LÔI** | `#ffee44` / `#ffffff` | `#3d3006 → #c49b0a → #ffee44 → #ffffff` | Tia gấp khúc `45°/90°` nét `1–2 px` chớp nhanh | `zap-hit` / `proj-laser` | Tia sét Z mảnh `3×5 px` | Giữ nguyên cho combat |
| `prism` | **LĂNG KÍNH** | `#ff88f2` / `#78f9ff` | `#3b114a → #c438b8 → #ff88f2 → #ffffff` | Tam giác/kim cương tán sắc 3 tia Cyan-Magenta-Gold | `crit-gold` / `proj-amber` | Hoa thị 4 cánh xoay | Giữ nguyên cho combat |
| `void` | **HƯ KHÔNG** | `#b266ff` / `#f0ccff` | `#1c0933 → #6721b8 → #b266ff → #f5e6ff` | Lõi tối `#10081c` bọc vòng xoáy hút vào tâm | `explode-plasma` / `proj-void` | Vòng xoáy đen viền tím | Giữ nguyên cho combat |
| `chroma` | **SẮC ĐỘ** | `#ff66c4` / `#ffe066` | `#3d0e36 → #c42989 → #ff66c4 → #fff3b0` | Sóng tròn đồng tâm luân chuyển 6 màu `CHROMA_RAINBOW` | `crit-gold` / `proj-amber` | Dấu hoa thị cầu vồng | Bừng màu hồi phục đất ngay khi chạm |
| `wind` | **GIÓ** | `#5ef2d6` / `#e0fff9` | `#0a3633 → #1aa38b → #5ef2d6 → #f2fffd` | Vòng cung xoáy hở (`ribbon trail`) quét rộng | `hit-cyan` / `proj-shuriken` | Đường cong xoáy `C` kép | Giữ nguyên cho combat |
| `quake` | **CHẤN ĐỘNG** | `#ff9933` / `#ffe28a` | `#3d1b06 → #b85314 → #ff9933 → #fff0bd` | Đường nứt đa giác tỏa tia + mảnh đá hình thang | `ground-slam` / `proj-amber` | Khối đá nứt tam giác | Giữ nguyên cho combat |

### 3.2. Ma Trận Thị Giác 28+1 Phản Ứng Nguyên Tố (`REACTION_SPECS`)

Mọi phản ứng kích hoạt đồng thời: *(1)* Sóng khôi phục màu cục bộ `colorSys.triggerWave(e.x, e.y, 48..80 px)`, *(2)* Nhãn tên phản ứng màu riêng, *(3)* Tổ hợp hiệu ứng `pixelfx` phân biệt được ngay bằng hình học mà không bị lẫn lộn khi 4 người Co-op cùng kích nổ.

#### A. Nhóm Phản Ứng Gốc (6 cặp)

| Key | Tên Phản Ứng | Màu & Tag | Bán kính (`px`) | Tổ hợp VFX (`pixelfx` / Hạt) | Ngôn ngữ hình học & Cảm giác va chạm |
|---|---|---|---|---|---|
| `fire+ice` | **Sốc Nhiệt** (`Thermal Shatter`) | `#ff9944` · `SỐC NHIỆT` | `36` | `explode-fire` + `ice-shatter` (1.0×) | Lõi lửa nổ tròn rồi bắn `6–8` mảnh băng góc nhọn ra biên `36 px` · Shake `3.2 px` |
| `fire+nature` | **Bùng Độc Viêm** (`Toxic Eruption`) | `#66ff66` · `BÙNG ĐỘC VIÊM` | `56` | `explode-plasma` (tint độc-hỏa) + `acid_pool` (`3.5s`) | Khói lục-cam cuộn bùng + vũng bọt sôi dưới sàn `r = 36 px` · Shake `2.8 px` |
| `ice+nature` | **Kết Tinh Bào Tử** (`Cryo-Root`) | `#55f2ff` · `KẾT TINH BÀO TỬ` | `42` | `ice-nova` + `acid-splash` + dây leo chân `rootTime` | Vòng tinh thể gai băng mọc khóa chặt chân địch kèm sương lục ăn mòn |
| `ice+volt` | **Siêu Dẫn Lăng Kính** (`Superconduct`) | `#78f9ff` · `SIÊU DẪN` | `72` | `zap-hit` liên hoàn tối đa 4 đích + vệt tia nối 1px cyan-vàng | Tia điện trắng-cyan zíc-zắc nối thẳng giữa tối đa 4 mục tiêu trong `72 px` |
| `fire+volt` | **Quá Tải Xung Kích** (`Overload Blast`) | `#ffee44` · `QUÁ TẢI` | `48` | `explode-fire` + `zap-hit` + sóng xung kích đẩy lùi `26 px` | Vòng sóng xung kích vàng-đỏ xé vòng ngoài kèm tia sét tung ra, lóe mạnh khi phá `40%` Giáp Trắng · Shake `3.6 px` |
| `nature+volt` | **Xúc Tác Mạch Sáng** (`Catalyze`) | `#44ee88` · `XÚC TÁC` | `40` | `heal-burst` + `2` hạt sáng dẫn hướng bay cong về Hero | 2 đốm sáng lục-vàng vẽ quỹ đạo Bezier lao vào Hero báo hiệu hồi `+16` Stamina & `+10` `[Q]` |

#### B. Nhóm Phản Ứng Mở Rộng (22 cặp — `void, chroma, wind, quake`)

| Key | Tên Phản Ứng | Màu & Tag | Bán kính (`px`) | Tổ hợp VFX & Ngôn ngữ hình học đặc trưng |
|---|---|---|---|---|
| `fire+void` | **Phản Vật Chất Hỏa** | `#d466ff` · `PHẢN VẬT CHẤT` | `52` | `explode-plasma` + `explode-fire` · Lõi đen hút vào `100 ms` rồi nổ viền tím-cam · Shake `3.2 px` |
| `ice+void` | **Đóng Băng Hư Vô** | `#88c8ff` · `HÀN KHÍ HƯ VÔ` | `48` | `ice-nova` + vùng sương `null_frost` (`2.5s`) có đốm tím `#b266ff` & tinh thể lam |
| `void+volt` | **Đoản Mạch Hư Không** | `#c288ff` · `ĐOẢN MẠCH` | `76` | `zap-hit` tím-trắng nảy 4 mục tiêu + nhiễu hạt `disruptTime` (`2.2s`) rung trên đầu địch |
| `nature+void` | **Thối Rữa Hư Không** | `#8ce673` · `THỐI RỮA` | `50` | `acid-splash` + đốm bào tử tím-lục bám quanh mục tiêu bị `blightDecayTime` (`3.0s`) |
| `chroma+fire` | **Nhật Thực Sắc Lửa** | `#ff7799` · `NHẬT THỰC LỬA` | `58` | `explode-fire` + `heal-burst` trên Hero + sóng `colorSys.triggerWave(72)` + bôi lại Ấn `chroma` |
| `chroma+volt` | **Cực Quang Xung Điện** | `#ffe875` · `CỰC QUANG ĐIỆN` | `74` | `zap-hit` đa sắc nảy 4 mục tiêu + tia sáng dội về thanh `[E]` báo giảm `-0.8s` CD |
| `chroma+nature` | **Nở Rộ Sắc Màu** | `#78ffae` · `NỞ RỘ SẮC MÀU` | `54` | `heal-aoe` + vùng thánh địa `chroma_bloom` (`3.5s`) viền hồng-lục hoa nở & `triggerWave(76)` |
| `chroma+ice` | **Lăng Kính Băng Sắc** | `#78f9ff` · `BĂNG SẮC` | `50` | `ice-shatter` ánh cầu vồng tán sắc + dấu hiệu thưởng tài nguyên trên địch bị làm chậm |
| `fire+wind` | **Bão Lửa Cuốn** | `#ff7744` · `BÃO LỬA CUỐN` | `54` | `explode-fire` + lốc tròn cuốn quái vào tâm `14 px` và lan Ấn Hỏa sang vùng lân cận |
| `ice+wind` | **Gió Tuyết Cắt** | `#66f2ff` · `GIÓ TUYẾT CẮT` | `52` | `ice-nova` + vệt gió cắt ngang đẩy lùi `12 px` và phủ sương chậm |
| `volt+wind` | **Lốc Sét Cộng Hưởng** | `#99ffdd` · `LỐC SÉT` | `68` | `zap-hit` + vòng xoáy xanh-vàng phóng điện diện rộng `68 px` |
| `nature+wind` | **Lốc Bào Tử Rừng** | `#5ef2a8` · `LỐC BÀO TỬ` | `56` | `acid-splash` + vòng xoáy bào tử gom quái về tâm `14 px` |
| `void+wind` | **Xoáy Hư Không** | `#b58cff` · `XOÁY HƯ KHÔNG` | `58` | `explode-plasma` + vòng hút mạnh `22 px` kèm nhiễu `disruptTime` · Shake `3.2 px` |
| `chroma+wind` | **Lốc Sắc Cầu Vồng** | `#88ffea` · `LỐC CẦU VỒNG` | `56` | `crit-gold` + sóng gió 6 màu `triggerWave(70)` + vệt tốc độ dưới chân Hero (`3.0s`) |
| `fire+quake` | **Địa Nhiệt Bùng Nổ** | `#ff8822` · `ĐỊA NHIỆT` | `60` | `ground-slam` + `explode-fire` + mảnh dung nham văng `24 px` phá `35%` Giáp Trắng · Shake `4.0 px` |
| `quake+volt` | **Sét Chấn Động** | `#ffd944` · `SÉT CHẤN ĐỘNG` | `56` | `ground-slam` + `zap-hit` xung kích phá `42%` Giáp Trắng & làm choáng · Shake `3.8 px` |
| `ice+quake` | **Băng Nứt Địa Chấn** | `#78e8ff` · `BĂNG ĐỊA CHẤN` | `54` | `ground-slam` + `ice-shatter` tách khe băng + vòng sáng tụ lực sẵn trên Hero (`+35%` Charge) · Shake `3.6 px` |
| `nature+quake` | **Động Đất Rừng Sâu** | `#7ee868` · `ĐỘNG ĐẤT RỪNG` | `56` | `ground-slam` + `boss-thorns` trồi gai rễ cây trói `1.2s` |
| `quake+wind` | **Chấn Phong Địa Chấn** | `#ffd078` · `CHẤN PHONG` | `60` | `ground-slam` + vòng sóng khí nén đẩy lùi mạnh `24 px` & bào `38%` Giáp Trắng · Shake `3.8 px` |
| `chroma+void` | **Nhật Thực Hư Sắc** | `#f288ff` · `HƯ SẮC` | `56` | `explode-plasma` + sóng nhật thực xóa buff địch + `triggerWave(80)` |
| `quake+void` | **Sụp Đổ Trọng Trường** | `#c888ff` · `SỤP ĐỔ TRỌNG LỰC` | `58` | `ground-slam` nghịch đảo (hút vào tâm `18 px` rồi dội nứt đất) phá `35%` Giáp Trắng · Shake `3.8 px` |
| `chroma+quake` | **Địa Mạch Thất Sắc** | `#ffbb55` · `ĐỊA MẠCH SẮC` | `58` | `ground-slam` phát quang khe nứt 6 sắc `CHROMA_RAINBOW` + `triggerWave(74)` |

#### C. Quy Tắc Đặc Biệt Lăng Kính (+1 Phản Ứng Phổ Quát)

| Key | Tên Phản Ứng | Màu & Tag | Bán kính (`px`) | Ngôn ngữ hình học bắt buộc |
|---|---|---|---|---|
| `any+prism` | **Khúc Xạ Cầu Vồng** (`Prismatic Refraction`) | `#ff88f2` · `KHÚC XẠ CẦU VỒNG` | `88` | Kích hoạt hiệu ứng của phản ứng đỉnh (`PRISM_PEAK_PARTNER`) **mà không xóa Ấn gốc trên đầu địch** (giữ nguyên pip màu), đồng thời từ tâm địch bắn ra **3 tia lăng kính truy kích (`proj-amber` + vệt cyan/hồng/vàng)** bay vòng cung tìm mục tiêu lân cận + Flash viền lăng kính `2f` |

### 3.3. Ngôn Ngữ Thị Giác Trạng Thái Buff / Debuff

| Đối tượng | Trạng thái | Tín hiệu thị giác chuẩn (`480×270`) | Lớp vẽ | Ghi chú tối ưu & Trợ năng |
|---|---|---|---|---|
| **Player Buff** | `atkBuff` / `chromaCounter` | `2` hạt cam-vàng bay chéo quanh vai / tia điện tụ ở mũi vũ khí | `y-sorted` | Không che mặt/áo giáp Hero |
| **Player Buff** | `defBuff` / `aegis` / `shieldTime` | Khung khiên lục giác cyan (`pixtel/hex-shield`, alpha `0.55`) ôm phía trước/thân | `y-sorted-front` | Rõ ranh giới Just-Parry (`0..250 ms` viền sáng trắng) |
| **Player Buff** | `cloneTime` *(Bit Rogue `[Q]`)* | Dây nối cyan-magenta `#2ef2ff` ↔ `#ff2e63` + Bản thể Clone + `2–3` dư ảnh tốc độ | `y-sorted` | Giảm còn `1` dư ảnh ở mức `Thấp` |
| **Player Buff** | `stormTime` / `droneTime` | `pixtel/prism-storm` (mỗi `0.95s`) / Drone PA1 bay quỹ đạo `(cos 5.5t × 16, sin 5.5t × 7)` | `y-sorted` + `front` | Giảm alpha đồng đội còn `0.40–0.60` |
| **Player Buff** | `justCharge` *(Đang giữ)* | Thanh sạc `16×3 px` dưới chân + vương miện/tia tụ; khi vào cửa sổ Just chớp trắng `#ffffff` `12 Hz` | `front` | Giữ cố định ở mức Tắt VFX (không tắt thanh sạc!) |
| **Player Debuff** | `invuln` *(Sau trúng đòn/Dash)* | Nhấp nháy sprite ở `24 Hz` (chỉ bật/tắt alpha `0.35 ↔ 1.0`, **không** tắt hẳn biến mất) | `y-sorted` | Giữ alpha tối thiểu `0.35` thay vì ẩn `0` để không mất dấu nhân vật |
| **Player Debuff** | `exhausted` *(Cạn Stamina)* | `2` cụm khói xám `5×4 px` (`rgba(190,198,214,0.78)`) bốc nhẹ ngang vai + Vòng Stamina nháy đỏ | `y-sorted` + `front` | Tắt khói ở mức `Tắt VFX`, giữ vòng Stamina đỏ |
| **Player Debuff** | `bleachDebuff` *(-25% DMG hệ)* | Viền khử bão hòa trắng-xám `#d8e0ef` dọc thân (`1 px`) + đốm tro rơi xuống đất | `y-sorted` | Rõ ngay khi dính vùng `bleach_zone` |
| **Enemy Debuff** | `burn` / `poison` / `blightDecay` | Đốm lửa cam bay lên / bọt độc lục rơi / đốm tím ăn mòn nhấp nháy quanh thân | `y-sorted-front` | Giới hạn `<= 1` dot mỗi `180 ms`/quái ở bãi đông |
| **Enemy Debuff** | `slow` / `nullFrost` | Tint lam lạnh `25%` ở chân + viền băng trắng mỏng; `null_frost` thêm vòng rune tím dưới chân | `y-sorted` | Đọc được ngay cả khi ở vùng `Bleached` |
| **Enemy Debuff** | `root` | Dây leo gai xanh ngọc (`#22a855` / `#78ffae`) quấn cố định tại chân đế (`sy - 3`) | `y-sorted-front` | Rõ ràng trạng thái không di chuyển |
| **Enemy Debuff** | `stun` | `2` ngôi sao vàng `3×2 px` quay quỹ đạo hình elip phía trên đầu (`10 rad/s`) | `y-sorted-front` | Dễ nhận biết cửa sổ dồn sát thương |
| **Enemy Debuff** | `vuln / critVuln` | Biểu tượng thanh kiếm gãy/đâm xuống màu `#5ef2ff` + chuôi vàng `#ffe066` trên đầu | `y-sorted-front` | Báo hiệu `+38% DMG` / `+15% CRIT` |
| **Enemy Debuff** | `disrupt` | Hạt tĩnh nhiễu tím `#b266ff` nhảy zíc-zắc ngang đầu (`sin 18t × 4`) | `y-sorted-front` | Báo hiệu địch mất chính xác đòn đánh |
| **Enemy State** | `guardTime` / `bleachShield` | Khiên lục giác (`root_golem`, `amber_warrior`, `void_gatekeeper`) hoặc tinh thể thoi cyan; thanh Giáp Trắng `#b8d0eb` viền `#100c18` trên thanh HP | `y-sorted-front` | Phản hồi ánh sáng trắng khi bị đòn `Quake`/`Heavy` bào giáp |

### 3.4. Chuẩn VFX Các Sự Kiện Lớn (Major Progression & World Events)

1. **Lên Cấp (`Level Up`):**
   - Dùng `ui/level-up` (cột sáng hoàng kim từ chân vươn lên + nhẫn ánh sáng leo dọc + chữ rơi `LEVEL UP!`), **nhưng trong gameplay thực chiến phải truyền `durationScale = 1.8` / cắt gọn cột sáng trong `1.4s`** (giữ bản `3.2s` đầy đủ chỉ cho `/dev/vfx` hoặc Cutscene) để cột sáng không che khuất đòn đánh quái xung quanh.
   - Kèm `LEVEL X! +3 PT` màu `#ffe066`, hồi Stamina lóe thanh xanh-vàng, và vòng sáng chân lan `36 px`.
2. **Gục & Hồi Sinh (`Downed & Co-op Revive`):**
   - **Gục (`20s` countdown):** Hero chuyển sang pose `downed` (`4f` khụy → nằm), hiển thị **vòng tròn tiến độ 20s đứt đoạn màu `#ff5268`** quanh chân (`r = 14 px`, bán kính tương tác cứu `42 px`), tia sáng dẫn hướng mảnh từ đồng đội gần nhất và chữ `"GỤC"` đủ dấu sắc nét (đã sửa font).
   - **Hồi sinh (`Revive`):** Pose `revive` (`5f` chống tay đứng lên trong `550–700 ms`) + `holy/heal` (hoa ánh sáng nở dưới chân + vòng sáng quét dọc thân trả lại sắc màu) + `waypoint-pillar` nhạt + `3.0s` `invuln` nhấp nháy `24 Hz`.
3. **Dịch Chuyển & Chuyển Cảnh Bản Đồ (`Teleport / Portal Transition — 650 ms`):**
   - *Pha 1 (`0 – 200 ms`):* Tại vị trí cũ phát `portal-void` (`spawn/spawn-portal`) + khóa di chuyển an toàn + hiệu ứng **Iris / Diamond Pixel Wipe** khép vào tâm Hero theo bảng màu biome nguồn.
   - *Pha 2 (`200 – 450 ms`):* Nền tối `#080a16`, **warm-up trước atlas VFX & tileset của bản đồ đích** (`0` allocation sau khi mở màn hình), hiển thị **Banner tên Bản Đồ 2 tầng** (Pixel `VT323`/`Tiny5` + Sans `Be Vietnam Pro` đủ 100% dấu tiếng Việt, badge `LV Khuyến Nghị` & nhãn `SAFE / NGUY HIỂM`).
   - *Pha 3 (`450 – 650 ms`):* Wipe mở ra từ Waypoint/Portal đích kèm `portal-void` dưới chân và `0.8s` `invuln`. *(Chế độ `prefers-reduced-motion` / `Giảm chớp sáng`: thay Iris Wipe bằng **Crossfade tĩnh `200 ms`**).*
4. **Mở Rương (`Camp/Boss Chest` 6 Rarity) & Sân Khấu Gacha Mùa (`380×128 px`):**
   - **Rương thế giới (`0.28s` open transition):**
     - `0–120 ms`: Rương rung ngang `±1 px` (`24 Hz`), khe nắp rò sáng màu `RARITY_INFO[rarity].color` + `chest-open` sparkle.
     - `120–280 ms`: Nắp bật `opening_0 → opening_1`, bung `4–12` tia sáng + `collect-burst-<rarity>`.
     - Vật phẩm rơi tuân theo quỹ đạo parabol (`vz = 85–135 px/s`, `g = 340 px/s²`, nảy `2` lần hệ số `0.42`, giữ bóng đất `6×2 px`), cắm cột sáng `lootBeam` (`beam-common` `12 px` → `beam-uncommon` `20 px` → `beam-rare` `28 px` → `beam-epic` `38 px` → `beam-cursed` `42 px` → `beam-legendary` `54 px` + `item-aura-*`), rồi hút nam châm (`44 px` trang bị / `58 px` vàng & nguyên liệu, `+60 px` Energy Siphon).
   - **Gacha Altar (`GachaModal` 60 FPS):**
     - Pha tra chìa Mùa (`key_spring / winter / summer / eclipse`) → Pha rung nhịp tim (`stageShake <= 3.5 px`) → **Pha Lật Kèo (`"★ LẬT KÈO NÂNG PHẨM! ★"`):** `1–2f` sét xé màu phẩm chất mới (`<= 0.35` flash alpha nếu bật Giảm chớp sáng) → Bung nắp cột sáng vút lên + mưa confetti/sao (`Cao`: `130` hạt · `Vừa`: `65` hạt · `Thấp`: `25` hạt · `Tắt/Reduced Motion`: `12` sao tĩnh nhẹ).
5. **Đập Đồ Lò Rèn Ma Trận (`ForgeModal` `240×176 px`, `1.25s`):**
   - **Channeling (`0 – 1250 ms`):** 4 tia rune từ 4 góc hội tụ về tâm búa/trang bị, vòng tròn rune quay tăng tốc dần + tia lửa nhỏ bay vào trong.
   - **Flash chốt (`1250 – 1400 ms`):** Lóe trắng dịu (`alpha 0.65` ở chuẩn thường, `0.25` khi Giảm chớp sáng).
   - **Thành công:** Nổ `forge-sparks` vàng (`+1` lóe ngôi sao mở dòng phụ · `+5` bùng vòng nguyên tố khi khảm sắc tố · `+8..+10` phát tia `rarity-aura` Hoàng Kim).
   - **Thất bại (An toàn — không vỡ đồ):** Đường nứt thạch anh tím-xám `#6c6488` lóe nhanh `300 ms` rồi tan thành khói nhẹ, đồng thời **luồng sáng vàng chảy thẳng vào thanh Pity Resonance** (`+20% / +25%`) để nhấn mạnh phần thưởng bảo hiểm cho người chơi.
6. **Hào Quang Set Đồ & Phân Tầng Cường Hóa (`+0..+10` PixTel ↔ `+5 / +9 / +13` MU Online):**

| Mốc Cường Hóa PixTel | Tương đương MU Online | Hiệu ứng trên Icon UI (`uiRarityFx`) & Paper-Doll | Quầng sáng mặt đất (`lightCanvas` & chân đế) | Hạt quỹ đạo & Tần suất sinh hạt |
|---|---|---|---|---|
| **`+0`** | `+0` | Màu gốc theo Rarity, không quét sáng | Không | Không |
| **`+1 .. +3`** | `+3` | Bật `specular` cạnh chéo sáng `+18%`; dấu chốt vàng khi mở dòng phụ tại `+1` | Vòng `light` mảnh `r = 6 px` (`alpha 0.14`) | `0` hạt bay (chỉ lóe sáng khi vừa nâng cấp) |
| **`+4 .. +5`** *(Mốc Khảm Hệ)* | **`+5`** | **Sheen Sweep** quét sáng chéo mỗi `2.4s`; nếu đã khảm `infusedElement` toàn bộ viền lưỡi đổi sang màu hệ đó; `uiRarityFx` kích hoạt khung `rare` | Đế sáng `12×2 px` (`#ffe066` hoặc màu nguyên tố) + `lightCanvas` `r = 10 px` (`alpha 0.28`) | `1` hạt mỗi `0.13s` (tối đa `2` hạt sống đồng thời) theo màu nguyên tố |
| **`+6 .. +7`** | `+7` | Sheen Sweep `1.6s`; lõi vũ khí bật dải trắng nóng `1 px` ở giữa lưỡi | Đế sáng `14×2 px` + `lightCanvas` `r = 12 px` (`alpha 0.42`) | `3–4` đốm hạt quay nghiêng quanh vũ khí + `hit-cyan/poison` nhỏ mỗi `0.85s` |
| **`+8 .. +9`** *(Mốc Sử Thi)* | **`+9`** | Bật **Rim Light nóng toàn thân** theo Rarity hoặc Hoàng Kim `#ff9922`; `uiRarityFx` nâng cấp lên vòng **`legendary` (Tier 5)** | Đế sáng `14×2 px` + `lightCanvas` `r = 14 px` (`alpha 0.56`) + nhịp thở `2 Hz` | `1` hạt mỗi `0.08s`, vòng quỹ đạo 2 tầng + vệt tàn sáng ngắn sau mũi vũ khí khi chạy |
| **`+10`** *(Cực Đỉnh / Độc Lạ)* | **`+13`** | Lõi trắng tinh khiết + dải viền `CHROMA_RAINBOW` (hoặc nguyên tố thức tỉnh Prism `#ff88f2`) chạy dọc mép vũ khí; áo choàng/cánh bùng sáng khi gồng Tụ Lực & `[Q]` | Đế kép `16×2 px` + `lightCanvas` `r = 16 px` (`alpha 0.72`, đỉnh `0.85`) | `6` tia lăng kính + hoa thị 4 cánh chớp mỗi `1.2s` + `crit-gold` mỗi `0.55s` *(giảm còn `2` tia ở mức `Thấp`)* |

- **Hào quang Set Đồ (`pixtel/set-aura` `drawBack` + `draw`):**
  - **Core 3 món:** `set_forest` (*Bộ Rừng Sương Mù* — `#4ade80`, bào tử lá bay lên), `set_forge` (*Bộ Tâm Lò Tro Tàn* — `#fb923c`, tàn lửa lò rèn + nhẫn vàng), `set_eclipse` (*Bộ Nhật Thực Hư Không* — `#c084fc`, 2 dải trăng khuyết quay ngược chiều + sao máu).
  - **World 4 món:** `set_meadow` (`#44ee88`), `set_quartz` (`#38b6ff`), `set_amber` (`#c266ff`), `set_sovereign` (`#ff9922` cầu vồng lăng kính).
  - Vẽ trên elip mặt đất dẹt `rx = 0.92 * R, ry = 0.28 * R` (`R = 22 px`), tự động tách 2 lớp trước/sau Hero và tắt bớt đốm sáng nền ở vùng `Bleached` hoặc mức chất lượng `Thấp`.

---

## 4. Chuẩn Hóa Telegraph Báo Hiệu Đòn Boss & Quái Theo 4 Tier

### 4.1. Nguyên Tắc Mã Hóa Kép 3 Kênh (Không bao giờ chỉ dựa vào màu đỏ)

1. **Kênh 1 — Hình học sắc nét trên sàn (`back-ground` Layer):** Viền ngoài nét đứt quay/tĩnh đánh dấu ranh giới **chính xác 100% bán kính hitbox** (chú ý: hiệu ứng thị giác có thể nén trục dọc nhẹ `sy = 0.85` theo góc nhìn 3/4 ở vùng rìa, nhưng vùng sát thương vẫn báo rõ vòng chân thật hoặc chiếu thẳng `sy = 1.0` đối với đòn vòng tròn chuẩn xác của Boss).
2. **Kênh 2 — Nhịp Fill khóa mục tiêu (`0% → 65% → 82% → 100%`):**
   - `u ∈ [0.00, 0.65]` *(Theo dõi & Đổ đầy)*: Vòng/nón/tia bên trong dâng lên tuyến tính theo tiến độ `u / 0.85`. Với đòn đuổi góc, góc bắn chỉ bám nhẹ trong giai đoạn này.
   - `u ∈ [0.65, 0.82]` *(**Lock-On · Khóa Mục Tiêu**)*: Tọa độ và góc đánh **đóng băng hoàn toàn** — đường viền ngoài chuyển từ nét đứt sang nét liền đậm để người chơi chắc chắn hướng né an toàn.
   - `u ∈ [0.82, 1.00]` *(**Snap Flash · Chớp Cảnh Báo Cuối**, `80–160 ms` cuối)*: Toàn bộ khung Telegraph chớp sáng `#ffffff` trong `1–2f` + `sparkle` ở tâm (nếu không bật Giảm chớp sáng) ngay trước khi hazard nổ.
3. **Kênh 3 — Tín hiệu trên thân địch & Âm thanh:** `Danger Glint` 4 cánh (`enemyAtlas.ts:493`) tại mắt/mũi vũ khí + dấu `!` / `⚔` trên đầu + âm `sfx.playBossSkill("telegraph")` (`chiptuneSynth.ts:988`).

### 4.2. Bảng Thông Số Telegraph Theo 4 Tier Nguy Hiểm

| Tier Nguy Hiểm | Đại diện tiêu biểu ([src/data/enemies.ts](../src/data/enemies.ts)) | Thời lượng chuẩn (`ms`) | Pha Lock-On (`%`) & Snap Flash cuối (`ms`) | Hình học được phép dùng | Màu sắc & Họa tiết viền kép | Khắc chế & Phản công (`v3.8`) |
|---|---|---|---|---|---|---|
| **Tier 1 — Quái Thường** | `null_slime`, `ash_hopper`, `thorn_archer`, `static_imp`, `bleach_hound`, `cinder_imp`, `zephyr_moth` | `320 – 480 ms` | Khóa ở `60%` · Snap Flash `80 ms` cuối | - Vòng tròn nhỏ (`r = 16–24 px`)<br>- Đường ngắm mảnh nét đứt `1 px` (quái bắn xa)<br>- Nén squat trên thân `150 ms` | Cam Hổ Phách `#ffaa33` viền `#100c18`; **nét đứt `2 px / 2 px`** + `Danger Glint` cam-trắng ở mắt/vũ khí | Đòn thường / kỹ năng gây choáng nhẹ hoặc đẩy lùi ngắt trực tiếp |
| **Tier 2 — Tinh Anh / Chủ Trại** | `quartz_stalker`, `amber_beetle`, `prism_golem`, `void_wraith`, `null_knight`, `prism_arachnid`, `amber_crucible` | `550 – 750 ms` *(Counter Windup v3.8: `600–820 ms`)* | Khóa ở `65%` · Snap Flash `100–120 ms` cuối | - Vòng tròn có vạch chia (`r = 26–44 px`)<br>- Hình nón `60°–90°` (`claw_clamp`, `halberd_sweep`)<br>- Vệt lao chữ nhật (`w = 18–26 px`, `l = 60–90 px`) | Đỏ San Hô `#ff5533` + đường chéo/chia múi; kèm dấu **`!` đỏ-vàng `6×8 px`** trên đầu khi gồng Counter | Tụ Lực (`PARRY BREAK!`) hoặc `[E]` (`SKILL BREAK!`) ngắt tức thì → Lộ Điểm Yếu `2.4s` |
| **Tier 3 — Mini-Boss & Boss Vùng / Dungeon** | `root_golem`, `quartz_knight`, `amber_warrior`, `void_gatekeeper`, `chrono_arbiter`, `boss_xing_warden`, `boss_blight_root`, `boss_gilded_null` | `750 – 1100 ms` | Khóa ở `68%` · Snap Flash `120–140 ms` cuối | - Vòng đôi quay đồng tâm (`r = 28–56 px`)<br>- Nón quét rộng `90°–120°`<br>- Tia laser dự báo (`2 px` mảnh → nổ dày `10–14 px`, `len = 120–175 px`)<br>- Chuỗi 3–4 vòng nối tiếp (`delay + 140 ms` mỗi vòng) | Đỏ Thẫm `#ff3044` + lõi `#ff7766` (hoặc `#b266ff` cho Void, `#38e8ff` cho Ice, `#44ee88` cho Mộc); **viền kép 2 vòng + tâm chữ thập** | Đủ cửa sổ tích `Just-Charge` (`500–720 ms`); Phản ứng `Quá Tải` / `Chấn Động` phá Giáp Trắng → Choáng `2.6s`, `+38% DMG` |
| **Tier 4 — World Boss (`The Eraser` & Đấu Trường Đa Pha)** | `boss_the_eraser` (Pha 1 / Pha 2 / Pha 3) | Pha 1: `1000 – 1450 ms`<br>Pha 2–3: `900 – 1200 ms` | Khóa ở `72%` · Snap Flash `140–160 ms` cuối | - **Chữ thập & Chữ thập chéo 45° (`cross / rot_cross`)** bán kính nhánh `95 px` (tổng sải `190 px`, bề rộng vùng đánh `±18 px`)<br>- **Mưa xóa sắc đa điểm (`boss_erase`)** `r = 32–62 px` để lại `bleach_zone`<br>- **Vòng Toàn Sân + Safe-Zone** (`r_safe = 34–44 px` xanh lục `#44ee88` có ký hiệu khiên `🛡`) | Viền kép `#ff3044` + chữ thập hồng-trắng `#ff88f2` đặc thù Eraser; Safe-Zone tô viền xanh lục `#44ee88` có glyph khiên (phân biệt 100% cho người mù màu đỏ-lục!) | Phân tán Co-op, kích hoạt tối thiểu `2/4` Totem Nguyên Tố Đấu Trường trong `12s` để phá Khiên Vô Sắc |

### 4.3. Đặc Tả Nâng Cấp Module `pixtel/boss-telegraph` (`src/vfx/pixelfx/fx/pixtel/boss-telegraph.js`)

> **Khoảng trống hiện hữu cần vá ở Phase G2/G5:** Hiện tại [combat.ts](../src/systems/combat.ts#L6462) đã truyền `options: { radius: 38, shape: "cross", palette: PAL.neon }`, nhưng [boss-telegraph.js](../src/vfx/pixelfx/fx/pixtel/boss-telegraph.js#L20-L45) mới chỉ vẽ duy nhất hình tròn `circle`! Phase G2 phải mở rộng `boss-telegraph.js` (và/hoặc `TelegraphPool` trực tiếp trên canvas) để hỗ trợ đủ **5 biến thể hình học**:

1. `shape: "circle"` — Vòng ngoài nét đứt quay + vòng fill dâng từ tâm + chữ thập tâm + Flash `u >= 0.82`.
2. `shape: "cone"` (`angle`, `halfCone`, `radius`) — Hai cạnh tia biên `1 px` + cung ngoài nét đứt + mảng tô dither tiến dọc bán kính `0 → radius * u`.
3. `shape: "line"` (`angle`, `length`, `halfWidth`) — Hai đường ray song song cách `±halfWidth` + tia tâm dự báo `1 px` mảnh dần sáng lên + thanh quét từ gốc ra đầu tia.
4. `shape: "cross"` (`angle`: `0` hoặc `Math.PI / 4`, `length`, `halfWidth`) — Hai dải chữ thập vuông góc giao nhau tại Boss, tô dither trong lòng trước khi bắn `pixtel/prism-beam`.
5. `shape: "safe_zone"` (`radius`, `palette: PAL.heal`) — Vòng tròn an toàn xanh lục `#44ee88` viền kép dày `2 px` + biểu tượng khiên `🛡` ở tâm để tách biệt hoàn toàn với vùng nguy hiểm cho người mù màu.

---

## 5. Chất Lượng, Trợ Năng, Giản Lược Đa Người Chơi & `/dev/vfx`

### 5.1. 4 Mức Chất Lượng VFX (`Cao / Vừa / Thấp / Tắt`) & Lưu Trữ Cấu Hình

Cấu hình đồ họa được lưu cục bộ vào `localStorage` dưới khóa **`pixtel_gfx_settings_v1`** (đồng bộ phong cách với `pixtel_audio_settings_v1`), với mặc định thông minh theo thiết bị (`Cao` trên Desktop `devicePixelRatio <= 2 && hardwareConcurrency >= 4`; `Vừa` trên Mobile cảm ứng / Safari PWA):

```ts
export type VfxQualityTier = "high" | "medium" | "low" | "off";
export type CoopVfxClarity = "full" | "compact" | "minimal";

export interface PixtelGfxSettings {
  vfxQuality: VfxQualityTier;        // "high" | "medium" | "low" | "off"
  screenShakeScale: 0 | 0.5 | 1.0;   // Công tắc: Tắt (0 px) / Giảm 50% / Đầy đủ 100%
  reduceFlash: boolean;              // Giảm chớp sáng & giới hạn strobe <= 3 Hz
  respectReducedMotion: boolean;     // Mặc định true: bám theo prefers-reduced-motion của OS
  coopVfxClarity: CoopVfxClarity;    // Mức giản lược chiêu đồng đội Co-op / Public
  autoAdaptFps: boolean;             // Tự gợi ý hạ 1 bậc nếu FPS trung bình < 48 trong 90 frame
}
```

| Tham số ngân sách / Tính năng | **Cao** *(Mặc định PC)* | **Vừa** *(Mặc định Mobile / Cân bằng)* | **Thấp** *(Máy yếu / Tiết kiệm pin)* | **Tắt** *(Tối giản thuần chiến đấu)* | Ghi đè khi `prefers-reduced-motion: reduce` |
|---|---|---|---|---|---|
| `MAX_LIVE_FX` (`livePool`) | `26` | `16` | `8` | `4` *(chỉ giữ `[Q]`, `prism-beam`, hazard lõi)* | Tối đa `6` *(tắt rung/glitch nhấp nháy)* |
| `MAX_POOLED_FX` (`pooledFx`) | `200` | `120` | `64` | `32` *(chỉ giữ đạn & cảnh báo)* | Tối đa `48` |
| `MAX_DOTS` (`dotPool`) | `180` | `90` | `32` | `0` *(tắt hạt pixel rời)* | Tối đa `16` *(không nháy chớp)* |
| `MAX_TEXTS` (`textPool`) | `64` | `40` | `24` | `20` *(chỉ giữ số bản thân + Crit + Break)* | `24` *(tắt jitter rung ngang số Crit)* |
| **Mật độ hạt mỗi lần nổ** | `100%` | `60%` | `30%` | `0%` *(chỉ giữ 1 vòng/vệt đánh chính)* | `35%` · tốc độ bay chậm hơn `30%` |
| **`globalCompositeOperation = "lighter"`** | Bật đầy đủ | Bật cho Hero, Boss, Reaction & Loot Hiếm | Chỉ bật cho **Boss Telegraph & Loot Legendary** | **Tắt hoàn toàn** *(vẽ alpha phẳng, giảm tải GPU fillrate Mobile)* | Giảm `lightK <= 0.45`, cấm nháy trắng toàn màn |
| **Dư ảnh Dash / Phantom Clone** | `3` bóng (`0.35→0.20→0.10`) | `2` bóng (`0.28→0.14`) | `1` bóng (`0.22`) | `0` bóng | `1` bóng mờ tĩnh (`alpha 0.20`) |
| **Hạt môi trường & Thời tiết** | `100%` (lá, đom đóm, bọt, tuyết, muội) | `50%` | `20%` | `0%` *(tắt hoàn toàn)* | `0%` *(chỉ giữ mặt nước đổi pha tĩnh)* |
| **UI Slot Aura (`uiRarityFx`)** | `20 FPS` toàn bộ ô hiện | `15 FPS` toàn bộ ô hiện | `10 FPS` · chỉ trang bị đang mặc & kết quả Gacha | Tĩnh (`1 frame` viền sắc nét, không xoay) | Tĩnh (`1 frame` viền + icon sắc nét) |
| **Gacha Confetti & Hào quang `+10`** | `130` hạt / `6` tia + hoa thị | `65` hạt / `4` tia | `25` hạt / `2` tia | `0` confetti (giữ thẻ kết quả) / chỉ đế chân `16×2` | `12` sao rơi chậm / đế chân tĩnh |

**Cơ chế Tự Hạ Bậc Thông Minh (`Auto-Adaptive Guard`):** Nếu `autoAdaptFps === true` và bộ đo thời gian khung hình ghi nhận trung bình `> 20.8 ms/frame` (`< 48 FPS`) liên tục trong `90` frame đang chiến đấu, game tự hạ 1 bậc chất lượng (hoặc hiển thị 1 toast duy nhất mời hạ bậc trên bản PC) để không tụt khung hình giữa trận Boss.

### 5.2. Quy Chuẩn Trợ Năng & Chống Nhạy Cảm Ánh Sáng (Photosensitivity & Motion Safety)

Hệ thống lắng nghe trực tiếp cờ hệ điều hành qua `window.matchMedia("(prefers-reduced-motion: reduce)")` (cập nhật realtime qua sự kiện `change`) kết hợp với **3 công tắc độc lập** trong Menu Tạm Dừng `[ESC]` & Màn Hình Chính:

1. **Công tắc Tắt/Giảm Rung Màn Hình (`0% / 50% / 100%`):**
   - Khi chọn `0%` hoặc `prefers-reduced-motion: reduce` hoạt động: ép `shake = 0` tuyệt đối, thay phản hồi lực đòn bằng **Squash & Stretch nhẹ tại chỗ + Hit Flash màu hệ + thanh chỉ hướng va chạm**.
2. **Công tắc Giảm Chớp Sáng (`reduceFlash: true`):**
   - **Ngưỡng an toàn động kinh ánh sáng (WCAG 2.3.1 Three Flashes):** Tuyệt đối **không bao giờ** nhấp nháy `> 3 Hz` trên vùng diện tích `> 15%` màn hình.
   - Hit Flash `whiteCanvas` đổi từ `#ffffff` chói toàn thân sang **lớp phủ bán trong suốt tối đa `35%` độ sáng** (ví dụ `#cbd5e1` alpha `0.45`) trong `2f`, không làm lóa cả màn hình.
   - Tắt hiệu ứng sét trắng `2f` toàn màn hình khi Gacha *"★ LẬT KÈO NÂNG PHẨM! ★"*, thay bằng tia viền khung nâng cấp dần trong `320 ms`.
   - `boss-telegraph` pha `82–100%` (Snap Flash) đổi từ nháy nhấp nháy sang **viền ngoài đậm gấp đôi `2 px` + tâm khóa tĩnh** để không gây lóa mà vẫn báo chính xác thời điểm ra đòn.
   - `invuln` blink (`24 Hz`) đổi thành **bóng mờ ổn định `alpha = 0.55` + viền cyan nhạt tĩnh** trong suốt thời gian bất tử.
3. **Chuyển cảnh Portal an toàn:** Mọi `Iris / Diamond Pixel Wipe` và chuyển động xoay camera lớn tự động chuyển thành **Crossfade tĩnh `200 ms`**.

### 5.3. Thuật Toán Giản Lược VFX Đa Người Chơi (Co-op 2–4 Người / Public Instance / Bãi Đông Quái)

Khi phòng Co-op có 2–4 người hoặc Public Instance có nhiều người chơi + 12–25 quái cùng giao tranh trong khung nhìn `480×270`, áp dụng **Thuật toán Phân Tầng Ưu Tiên & Gom Nhóm Không Gian (Deterministic Priority & Spatial Coalescing)**:

```ts
// Thuật toán giản lược VFX đa người chơi chạy O(1) mỗi lời gọi spawn
export const VFX_PRIORITY = {
  CRITICAL_TELEGRAPH: 0, // Boss Telegraph, Safe Zone, Vòng cứu đồng đội, Arena Seal -> KHÔNG BAO GIỜ BỎ
  LOCAL_CORE: 1,         // Đòn [E], [Q], Phản ứng, Crit, Just-Charge, Chroma Dodge của chính bạn
  ENEMY_COMBAT: 2,       // Đòn đánh/đạn quái & Boss, Loot Legendary/Hidden
  COOP_ALLY: 3,          // Chiêu thức, tia đạn, aura của đồng đội Co-op / người chơi Public
  DECORATIVE: 4,         // Hạt pixel dot, bụi chân, lửa trại trang trí, sương mù
} as const;

export function shouldSpawnWithCoopThrottle(
  source: "local" | "ally" | "enemy" | "system",
  priority: number,
  x: number,
  y: number,
  quality: VfxQualityTier,
  allyActiveCount: number,   // Số VFX đồng đội đang sống trong khung nhìn
  enemiesInView: number      // Số quái đang nằm trong viewport
): { allow: boolean; scaleMult: number; alphaMult: number; allowDots: boolean } {
  // 1. P0 (Telegraph / Safe Zone / Downed) luôn được bảo vệ 100%
  if (priority === VFX_PRIORITY.CRITICAL_TELEGRAPH) {
    return { allow: true, scaleMult: 1, alphaMult: 1, allowDots: quality === "high" };
  }

  // 2. Nén VFX của đồng đội Co-op / Public theo mức Chất lượng
  if (source === "ally") {
    if (quality === "off") return { allow: false, scaleMult: 0, alphaMult: 0, allowDots: false };
    const allyCap = quality === "high" ? 10 : quality === "medium" ? 5 : 2;
    if (allyActiveCount >= allyCap && priority >= VFX_PRIORITY.COOP_ALLY) {
      return { allow: false, scaleMult: 0, alphaMult: 0, allowDots: false };
    }
    return {
      allow: true,
      scaleMult: quality === "high" ? 0.90 : quality === "medium" ? 0.80 : 0.65,
      alphaMult: quality === "high" ? 0.78 : quality === "medium" ? 0.58 : 0.38,
      allowDots: false, // Luôn tắt pixel dot rời của đồng đội để giữ sạch tầm nhìn
    };
  }

  // 3. Bãi đông quái (> 12 quái trong khung hình): giới hạn hạt hit-spark dư thừa
  if (enemiesInView > 12 && priority >= VFX_PRIORITY.DECORATIVE) {
    return { allow: false, scaleMult: 1, alphaMult: 1, allowDots: false };
  }
  return { allow: true, scaleMult: 1, alphaMult: 1, allowDots: quality !== "off" };
}
```

**4 quy tắc bổ sung trong thực chiến Co-op & Bãi đông quái:**
1. **Gom nhóm va chạm không gian (`Spatial Coalescing 16 px / 60 ms`):** Chia viewport thành lưới hash `16×16 px` (`col = (x >> 4)`, `row = (y >> 4)`). Nếu một đòn AoE đánh trúng `10` quái sát nhau trong cùng `60 ms`, mỗi ô `16×16 px` chỉ sinh tối đa **`1` hit-spark** (tối đa **`4` hit-spark/cú vung**) + `1` hiệu ứng phản ứng trung tâm, nhưng **vẫn giữ riêng số sát thương** (gộp/dịch tọa độ dọc) để người chơi thấy đủ hit feedback.
2. **Ẩn toàn bộ chữ số thường của đồng đội:** Chữ số sát thương của đồng đội chỉ hiển thị khi là **Phản ứng Nguyên tố** hoặc **Phá Giáp Trắng** (với kích thước `mini 5 px` và `alpha 0.75`), giúp số của chính người chơi luôn nổi bật.
3. **Bảo toàn 100% Vòng Cứu & Reaction Mồi:** Ngay cả ở mức `Tắt`, các vòng `chroma_bloom`, `null_frost`, **Ấn Nguyên Tố đang bám trên đầu quái** và **vòng tròn cứu đồng đội bị gục** không bao giờ bị ẩn vì đây là tín hiệu phối hợp chiến thuật cốt lõi của Co-op.
4. **Giảm tải `lighter` theo ngân sách:** Khi tổng số slot có `lightCanvas` vượt quá `14` (ở mức `Vừa`) hoặc `6` (ở mức `Thấp`), tự động bỏ bước vẽ `lightCanvas` cho các hiệu ứng `P3/P4` và chỉ giữ `lighter` cho `P0/P1/P2`.

---

### 5.4. Đặc Tả Trang Preview Nội Bộ `/dev/vfx` (`VFX & Game Feel Workbench`)

Để đội ngũ phát triển và họa sĩ kỹ thuật kiểm tra, cân chỉnh thông số Hitstop, Shake, Telegraph, Palette và Test `0 GC` nhanh chóng mà không phải cày lại từ Town đến Boss, Phase G2/G7 bổ sung trang preview nội bộ **`/dev/vfx`**.

#### 1. Đường dẫn & Cô lập Bundle Production
- **Truy cập:** `http://127.0.0.1:5173/dev/vfx` (trong Vite dev server) hoặc `index.html?dev=vfx` (dự phòng tương thích GitHub Pages static SPA).
- **Cô lập dung lượng:** Mount qua dynamic import có điều kiện (`if (import.meta.env.DEV || params.get("dev") === "vfx") { await import("./dev/vfxWorkbench"); }`), đảm bảo **`+0.00 KB` gzip** cho chunk gameplay chính của người chơi bình thường.

#### 2. Bố cục 5 Phân Khu Chức Năng của `/dev/vfx`

| Phân khu Workbench | Chức năng & Điều khiển tương tác bắt buộc |
|---|---|
| **A. Sân khấu Viewport (`480 × 270`, phóng `1× / 2× / 3× / 4×` NEAREST)** | - Chọn nền kiểm tra: `Dark (#0b0d1a)`, `Town Restored`, `Ruins Bleached`, `Grid 16×16 px`.<br>- Đặt sẵn **Hero 4 Class** (tùy chọn trang bị `+0..+10` & Set Bonus) và **Bù nhìn Lò xo (`Target` từ `act.js`)** hoặc **Boss Dummy** (có Giáp Trắng & thanh máu để test `Hit Flash`, `Knockback`, `Guard Break`). |
| **B. Thư viện Danh mục (`Catalogue Browser`)** | - Duyệt & lọc tìm kiếm toàn bộ: `74` `PIXELFX_MODS`, `74` `ATLAS_PRESETS`, `9` Nguyên tố, `28+1` Phản ứng Nguyên tố, `4` Tier Boss Telegraph (`circle / cone / line / cross / safe_zone`), `Major Events` (`LevelUp`, `Chest Open 6 Rarity`, `ForgeMatrix`, `Gacha Lật Kèo`, `Portal Wipe`, `Revive`, `SetAura`, `+5/+9/+13`).<br>- Bộ chọn bảng màu nhanh (`PAL.*`, `ELEMENT_META.*`, `Bleached` toggle). |
| **C. Timeline & Frame-by-Frame Scrubber (`60 FPS`)** | - Nút `Play / Pause`, `Loop`, `Step -1f / +1f` (`16.67 ms`), tốc độ chậm `0.1× / 0.25× / 0.5× / 1× / 2×`.<br>- Thanh timeline hiển thị ranh giới **Ant / Act+Smear / Rec** và chấm marker đỏ/vàng/xanh tại đúng frame kích hoạt **`onVfxFrame`**, **`onHitFrame`**, **`onFootstep`**, **`Telegraph Lock-On`**, **`Snap Flash`**. |
| **D. Thanh tra Buffer & Hitbox (`Inspector`)** | - Công tắc tách lớp xem độc lập: `Composite (Color + Light)` \| `Color Buffer Only (Bayer 4×4)` \| `Light Buffer Only (Additive)` \| `Back Layer` \| `Front Layer`.<br>- Overlay kỹ thuật: dấu thập tâm neo `(ox, oy)`, khung bounding box `cropW × cropH`, lưới `16 px`, và **vòng tròn hitbox thật (`radius`)** đối chiếu trực tiếp với hình học Telegraph. |
| **E. Phòng Thí Nghiệm Juice, Trợ Năng & Stress Test** | - Thanh trượt realtime: `Hitstop (0–150 ms)`, `Shake (0–7 px)`, `HitFlash White Frames (0–4f)`, `HitFlash Tint Frames (0–6f)`, chuyển đổi tức thì `Cao / Vừa / Thấp / Tắt`, công tắc `prefers-reduced-motion`, `Giảm chớp sáng`, `Co-op Clarity`.<br>- Nút **`🔥 Stress Test Co-op 4 Người + 15 Quái`**: chạy mô phỏng 300 frame, hiển thị **Telemetry HUD**: `CPU ms/frame (avg / P95)`, số lần gọi `drawImage / putImageData`, tỷ lệ lấp đầy `livePool/26`, `pooledFx/200`, `dots/180`, `texts/64`, và cảnh báo nếu phát hiện cấp phát rác GC hoặc vượt trần `2.50 ms/frame`. |

---

## 6. Lộ Trình Thực Thi Theo Phase (`G2 → G9`) & Tiêu Chí Nghiệm Thu

| Phase | Đầu việc bám sát tài liệu `docs/VFX_STYLE.md` | Tiêu chí kiểm tra hoàn tất (Definition of Done) |
|---|---|---|
| **G2 — Kiến trúc VFX, Pool `0 GC` & `/dev/vfx`** | Tái cấu trúc `VfxManager` & `pixelfx/core/sim.js` sang slot cố định `0 GC`; dựng `vfxCues.ts`, nâng cấp `boss-telegraph.js` đủ 5 hình học, sửa `font.js` đủ 100% dấu tiếng Việt; triển khai `pixtel_gfx_settings_v1` (4 mức + Reduced Motion + Reduce Flash) và trang `/dev/vfx` | `0` cấp phát mảng/object trong `_render()` & `vfx.update()`, stress test 4 người + 15 quái `< 1.6 ms/frame` cho VFX, tiếng Việt `"GỤC"`, `"SỐC NHIỆT"` sắc nét |
| **G3 — UI/UX, Gacha, Forge & Settings** | Nối 4 công tắc Chất lượng/Trợ năng vào `[ESC]` & Home; áp trần confetti & flash Gacha *"Lật Kèo"*; đồng bộ hiệu ứng Pity Lò Rèn & `uiRarityFx` throttled theo tier | Kiểm tra `prefers-reduced-motion: reduce` tự tắt rung & strobe `> 3 Hz`; `Crossfade 200 ms` hoạt động mượt |
| **G4 — Hero 4 Class, Paper-Doll & Hào Quang** | Bổ sung pose `sprint`, `hurt`, `downed`, `revive`, `rest`; gắn Frame Events `onHitFrame`/`onVfxFrame`/`onFootstep`; hoàn thiện bậc phát sáng `+1..+10` (`+5/+9/+13` tương đương) & `set-aura` | Đòn đánh khớp `onHitFrame` chính xác `100%` (không hit trước khi vung vũ khí); không che khuất hitbox dưới chân |
| **G5 — Quái & Boss 4 Tier + Telegraph** | Áp dụng bảng Telegraph 4 Tier cho đủ `23` loài quái/boss (đặc biệt `cross/rot_cross` & `safe_zone` của `The Eraser`); đồng bộ `Danger Glint` & `Counter Windup` | Test trên `480×270` ở zoom Mobile: phân biệt được Safe Zone vs Vùng nguy hiểm ngay cả khi tắt màu (grayscale) |
| **G6 — Loot Beam, Rương & Set Aura** | Đồng bộ `lootBeam` 6 Rarity, độ cao cột sáng `12–54 px`, bóng đất bật nảy + nam châm hút, và nâng cấp `rarity-aura` / `cursed-aura` theo Quality Tier | Đạt rõ phân cấp thị giác giữa đồ `common`..`legendary` và `isHidden` mà không làm rớt FPS khi rơi nhiều đồ |
| **G7 — Cân chỉnh Combat Juice Toàn Diện** | Áp bảng Hitstop, Visual Target Micro-Freeze Co-op, Shake `<= 7.0 px` định hướng, Hit Flash 2 pha (`1–2f` trắng + tint hệ), Knockback `outCubic` và 7 loại số sát thương | Playtest solo & Co-op 2–4 người: cảm giác đòn N3 / Just-Charge / Guard Break đanh lực, không mờ đục quái, không desync Co-op |
| **G8 & G9 — Môi trường, Chuyển cảnh & Nghiệm thu tổng** | Nâng cấp chuyển cảnh Portal 3 pha (`Iris/Diamond Pixel Wipe` / `Crossfade`), tối ưu hạt môi trường 9 biome theo 4 mức chất lượng & chạy kiểm thử hiệu năng tổng thể trước khi chốt phát hành | Chạy lại benchmark `4× / 6×` CPU throttling ở 3 kịch bản (Town, Combat, 4P Stress): đạt `>= 60 FPS` (mức `Vừa/Thấp`) và `0` lỗi console |
