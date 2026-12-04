# PIXTEL v4.0 (Wave 4) — Đại Tu Giao Diện 16-Bit (9 Khu Vực UI/HUD), Font Tiếng Việt `font.js`, Thanh Máu & 27 Quái/Boss Khung Xương Phân Cấp

> **Ngày:** `2026-12-04` | **Mốc tích hợp:** Wave 4 UI/HUD Overhaul + Hierarchical Rigged Mobs & Bosses (`27` loài)  
> **Typecheck:** `npm run typecheck` & `npx tsc --noEmit` ✅ `0` lỗi | **Tests:** `npm test` ✅ `42/42` suites PASS (`tests/wave4UiAndRigTests.ts` wired)  
> **Atlas:** `src/assets/codixel-enemies.png` (`860×2382`, `318.1 KB`) · `370` legacy `frames` + `280` `rigFrames` (`650` sprites) · `27` `rigMonsters`

---

## 📋 Tổng Quan Nâng Cấp Wave 4

Đợt đại tu Wave 4 giải quyết đồng thời hai mảng cốt lõi:
1. **Hệ thống UI/HUD 16-bit đồng bộ (`Areas 1–9`):** Thay thế nền/viền/scrollbar mặc định bằng bộ nguyên thủy 16-bit (`src/ui/pixelUiKit.ts`, `pixelUiKit.css`, `hudPreGameRedesign.css`, `modalsRedesign.css`) — viền vát đôi có đinh tán góc, rãnh nhập `.pixel-inset`, phím cơ `.pixel-keycap`, icon SVG pixel 12×12 sắc nét, thanh cuộn tối `.pixel-scrollbar`, zero `backdrop-filter` mờ nhòe, khóa căn chữ thanh HP/XP/Boss không tràn dấu tiếng Việt.
2. **Dựng mới toàn bộ 19 Quái & 8 Boss bằng Khung Xương Phân Cấp (`SkeletonRig`):** Tạm biệt hình khối tĩnh hay copy lật gương, toàn bộ `27` thực thể (`19` quái/elite + `4` Boss chính + `4` Expansion Boss nay có sprite độc lập, bỏ hoàn toàn alias) đều có giải phẫu `parent -> child`, 4 hướng nhìn thật (`front` / `right` / `left` / `back`), đổ bóng phân tầng 4–5 nấc hue-shift (`hueRamp`), `selout` 1px, và chu kỳ ra đòn 3 nhịp (`:windup` → `:atk` → `:recover`) mà vẫn giữ nguyên 100% vòng va chạm `ENEMIES[id].radius`.

---

## 🎨 Phần 1 — Đại Tu 9 Khu Vực UI/HUD 16-Bit & Sửa Tràn Chữ Tiếng Việt

### 1.1 Bảng Tổng Hợp 9 Khu Vực UI/HUD

| Khu vực | File chính | Nâng cấp 16-bit đã triển khai | ID / Class neo giữ nguyên |
|---|---|---|---|
| **Area 1: Home / Login (`Bước 1/3`)** | `index.html`, `HomeScreen.ts`, `hudPreGameRedesign.css` | Biến `.home-card` thành **Aethel-16 Ancient Rune Terminal** (`.pixel-window` + 4 móc góc `.rune-clasp` + huy hiệu `BƯỚC 1/3`), ô nhập tên/tài khoản/máy chủ dùng `.pixel-inset` (`16px` mobile chống zoom iOS), CTA `.cta-start`, dock phụ 3 nút kèm `renderPixelIcon`. | `#screen-home`, `#home-name-input`, `#home-account-form`, `#home-server-select`, `#btn-home-next-class`, `#btn-home-continue` |
| **Area 2: Class Select (`Bước 3/3`)** | `index.html`, `ClassSelect.ts`, `hudPreGameRedesign.css` | Nâng cấp 4 thẻ `.class-card` theo `--accent` từng Class + ruy-băng `.class-selected-ribbon`, bệ đá/lăng kính trên `.class-sprite-cv`, viền CRT `.class-fx-box` cho `SKILL [Q] PREVIEW`, thanh chỉ số dạng ngọc cắt giác `.stat-pip`, phím cơ `.pixel-keycap` (`LMB`, `HOLD`, `Q`, `E`). | `#screen-class-select`, `#class-grid`, `#btn-start-adventure`, `#btn-continue-save`, `#btn-back-home` |
| **Area 3: Top-Left Status Plate & Boss Bar** | `index.html`, `HUD.ts`, `hudPreGameRedesign.css` | Bảng trạng thái RPG gọn góc trái với avatar anh hùng `#hud-hero-avatar` (`36×36` cache 0-GC qua `getOrBakePixelfxHero`), `#hud-level-pill`, ô vũ khí mini `#hud-weapon-mini` (`24×24` theo tier `.item-well`), biểu tượng vàng `coin`; thanh máu Boss trên-giữa tách `#hud-boss-name` (`compactBossTitle`) + pill `LV.` & `PHASE`. | `#hud-hero-avatar`, `#hud-weapon-mini`, `#hud-hp-fill`, `#hud-xp-fill`, `#hud-boss-bar`, `#hud-boss-shield-wrap` |
| **Area 4: Guided Beginner Banner** | `HUD.ts`, `hudPreGameRedesign.css` | Thẻ tân thủ `#hud-tutorial-banner` tích hợp thanh tiến trình 6 đốt `renderPixelProgressBar`, phím cơ `.pixel-keycap`, nút đầu thẻ đạt chuẩn chạm `>= 44×44px` trên mobile. | `#hud-tutorial-banner`, `#hud-tut-open-book`, `#hud-tut-skip` |
| **Area 5: Action Dock & System Micro-Bar** | `index.html`, `HUD.ts`, `hudPreGameRedesign.css` | Cụm 2 hàng `.hud-toolbar-row-primary` (`TÚI`, `MAP`, `SỔ`, `THƯ` + badge, `GACHA`, `COOP`) & `.hud-toolbar-row-system` (`HUD [V]`, `F11`, chạm, trạng thái save `#hud-save-sync-state` + `LƯU`, `SFX`/`MUTE`, `HDẪN [H]`, `ESC`), gắn `renderPixelIcon` + `renderKeycap` + `[data-touch-target]`. | `#hud-btn-bag` .. `#hud-btn-pause`, `#hud-save-sync-state` |
| **Area 6: Prism Compass Minimap** | `index.html`, `HUD.ts`, `hudPreGameRedesign.css` | Khung `.minimap-wrap` kiểu **Prism Compass Bezel** 2 lớp vát cạnh, đánh dấu 4 hướng `N/E/S/W` quanh `#minimap-canvas` (`108×108`), bảng nhãn `#hud-minimap-tag` tách xuống mép dưới không che bản đồ. | `#hud-minimap-wrap`, `#minimap-canvas`, `#hud-minimap-tag` |
| **Area 7: Chronicle Tome (`[J]`)** | `QuestJournalModal.ts`, `modalsRedesign.css` | `#modal-journal .modal-box` dạng sách biên niên sử viền đinh tán vàng + `.pixel-scrollbar` trên `#journal-body`, 4 tab gáy sách `.pixel-book-tab`, chip lọc `.pixel-chip`, ruy-băng `CHÍNH TUYẾN`/`NHIỆM VỤ PHỤ`/`TRUY NÃ`, trích dẫn `.quest-lore-quote`, mục tiêu kèm `✓` + `renderPixelProgressBar`, pill thưởng `data-review-def`. | `#modal-journal`, `#journal-body`, `#j-tab-quests`..`#j-tab-chronicle`, `[data-jfilter]` |
| **Area 8: JRPG NPC Dialogue Box** | `DialogueModal.ts`, `modalsRedesign.css` | Khung hội thoại JRPG với bệ chân dung `84×84` `.pixel-slot` (`#dialogue-npc-portrait` vẽ `drawPa1NpcPortrait`), bảng tên `.pixel-nameplate` nổi mép trên `#dialogue-speech-box`, con trỏ tam giác `▼` nhấp nháy 2 nhịp, thẻ nhiệm vụ Guild Commission kèm con dấu (`★`/`!`/`⏳`). | `#modal-dialogue`, `#dialogue-npc-portrait`, `#dialogue-speech-box`, `[data-accept]`, `[data-turnin]` |
| **Area 9: Merchant Mira Shop & Upgrades** | `DialogueModal.ts`, `modalsRedesign.css` | Dải trạng thái `VÀNG HIỆN CÓ` + `KHO ĐỒ: X/Y Ô` (`SẮP ĐẦY`/`ĐẦY!`) + Bán Nhanh & Quầy Bán Lẻ; nâng cấp Balo `T1..T4` và các nhóm hàng hóa bọc icon trong `.item-well` `44×44` theo độ hiếm (`tier-1..5`), tách rõ nút `.is-affordable` (đủ vàng) vs `.is-unaffordable` (thiếu vàng). | `#modal-dialogue`, `[data-buy]`, `[data-buy-backpack]`, `[data-sell-uid]` |

---

### 1.2 Ảnh Chụp Thực Tế 9 Khu Vực (PC `1440×900` & Mobile `844×390` / `390×844`)

#### Area 1 — Home / Login (`Bước 1/3 · Ancient Rune Terminal`)
![Area 1 Home Screen](./assets/ui-01-home-login-pc.png)

#### Area 2 — Class Select (`Bước 3/3 · 4 RPG Hero Cards + CRT Skill [Q] Preview`)
![Area 2 Class Select](./assets/ui-02-class-select-pc.png)

#### Areas 3–6 — In-Game HUD, Action Dock, Prism Compass Minimap & Boss Bar Tiếng Việt
![Areas 3-6 In-Game HUD & Boss Bar](./assets/ui-03-hud-bars-minimap-pc.png)

#### Area 7 — Sổ Nhiệm Vụ & Biên Niên Sử (`[J] Chronicle Tome`)
![Area 7 Quest Journal](./assets/ui-04-quest-journal.png)

#### Area 8 — Hội Thoại NPC Elian (`JRPG Dialogue Box & Guild Commission Cards`)
![Area 8 NPC Dialogue Elian](./assets/ui-05-npc-dialogue-elian.png)

#### Area 9 — Cửa Hàng Thương Nhân Mira (`Backpack T1–T4, .item-well & Affordable/Disabled States`)
![Area 9 NPC Shop Mira](./assets/ui-06-npc-shop-mira.png)

#### Mobile & Responsive (`844×390` Landscape · `390×844` Portrait · Dark `.pixel-scrollbar`)
![Mobile Responsive Composite](./assets/ui-07-mobile-responsive.png)

---

### 1.3 Khắc Phục Lỗi Thanh Máu (HP Bar) & Font Tiếng Việt `font.js`

1. **Sửa căn chỉnh chữ thanh HP/XP/Boss (bảo toàn màu sắc & bevel gốc trong `style.css`):**
   - Khóa `box-sizing: border-box` trên `#hud-layer .px-bar`, nâng chiều cao gọn `.hp-bar` (`18px`), `.xp-bar` (`16px`), `.boss-hp` (`20px`), `.boss-shield` (`18px`).
   - Đặt `#hud-layer .px-bar .px-bar-lbl` căn giữa tuyệt đối (`inset: 0`, `display: flex`, `align-items: center`, `justify-content: center`, `line-height: 1`, `padding: 0 6px`, `font-variant-numeric: tabular-nums`, `overflow: hidden`, `text-overflow: ellipsis`).
   - Tách tiêu đề Boss qua `compactBossTitle(...)` (đếm theo codepoint Unicode `Array.from(...)` để không bao giờ cắt hỏng dấu tiếng Việt) kèm `.boss-lv-pill` / `.boss-phase-pill`, và rút gọn nhãn thanh chắn thành `GIÁP NHIỄU TRẮNG X/Y`.
   - Khóa cắt gọn `.hud-party-peer-label` (`text-overflow: ellipsis`) tách khỏi `.hud-party-lv` (`flex-shrink: 0`) trong Co-op Party Box.
2. **Mở rộng `src/vfx/pixelfx/core/font.js` (`MINI` `3×5` & `BIG` `5×7`) cho đủ dấu tiếng Việt NFC & NFD:**
   - Hỗ trợ `parseClusters(str)` chuẩn hóa NFD, phân tách dấu mũ/trăng/móc (`\u0302`, `\u0306`, `\u031B`) và 5 thanh điệu (`\u0300`, `\u0301`, `\u0303`, `\u0309`, `\u0323`).
   - Bổ sung glyph `Đ` có gạch ngang rõ (`4px` ở `MINI`, `6px` ở `BIG` — rộng hơn `D`), cộng `+1px` độ rộng cho ký tự có dấu móc `\u031B` (`Ư`, `Ơ`), vẽ dấu nặng dưới chân cách `1px` (`F.h + 1`), và xếp chồng thanh điệu phía trên dấu mũ/trăng ở `-3..-4` không tràn ra ngoài cluster.
   - Đã kiểm chứng tự động cả hai font `mini` và `big` (NFC lẫn NFD) trên `"GỤC"`, `"THỰC THỂ XÓA SẮC"`, `"Ấ Ể Ữ Ộ Đ"`, `"GIÁP NHIỄU TRẮNG"` cùng căn lề canvas trong `src/game.ts` (`barOff`, kẹp biên `VIEW_W`/`VIEW_H` cho nhãn `LV.X`, `GỤC`, Co-op nameplate và `textBaseline = "middle"` + `maxWidth = VIEW_W - 24` cho `mapLoadingName`).

---

## 🦴 Phần 2 — Wave 4: Dựng Mới 19 Quái & 8 Boss Bằng Khung Xương Phân Cấp

### 2.1 Kiến Trúc `SkeletonRig` & Quy Trình Đóng Atlas

- **`src/graphics/skeletalRig.ts` (`PartBuf`, `SkeletonRig`):**
  - Mỗi bộ phận vẽ trên `PartBuf` độc lập với ánh sáng hướng trên-trái (`litRect`, `litEll`, `litCap`, `litPoly`), khắc rãnh phát sáng (`crackEtch`), xé nhiễu sắc (`glitchTear`), và kéo dài gốc khớp `1.5–3px` ra sau tâm xoay `(originX, originY)` để khi xoay cánh tay/chân/cánh **không bao giờ tách rời khớp**.
  - `SkeletonRig.solvePose(...)` giải tọa độ thế giới phân cấp `root -> torso -> head / limb -> forearm / weapon` (kế thừa tịnh tiến, góc xoay và tỉ lệ `scaleX`/`scaleY`), sau đó ghép painter-order theo từng hướng nhìn (`front`/`right`/`left`/`back`), thêm `applyRimLight(...)`, giữ nguyên pixel `emitLayer`, rồi chạy `applySelout(...)` 1px viền tối hậu kỳ (`outlinePairFromRamp`).
- **`src/graphics/mobRigDefs.ts` (`MOB_RIG_SPECS` — 19 loài):**
  - **Meadow (5):** `null_slime` (`30×28`, `+slam`), `ash_hopper` (`34×30`, `+roll`), `thorn_archer` (`36×32`), `zephyr_moth` (`38×34`, float), `root_golem` (`50×46`, Elite *Hình Thiên Vệ Thạch*).
  - **Quartz (5):** `static_imp` (`32×32`, float), `bleach_hound` (`38×32`, float *Dơi Pha Lê*), `quartz_stalker` (`38×32`, *Cua Thạch Anh*), `prism_arachnid` (`40×34`), `quartz_knight` (`52×48`, Elite).
  - **Amber (4):** `amber_beetle` (`44×32`, *Thằn Lằn Dung Nham*), `cinder_imp` (`34×34`, float), `amber_crucible` (`40×40`), `amber_warrior` (`52×48`, Elite).
  - **Ruins (5):** `prism_golem` (`38×36`, float), `void_wraith` (`38×36`, float), `null_knight` (`48×46`), `void_gatekeeper` (`54×50`, Elite float), `chrono_arbiter` (`52×48`, Elite float).
- **`src/graphics/bossRigDefs.ts` (`BOSS_RIG_SPECS` — 8 Boss, 0 Alias):**
  - **4 Boss Vùng Chính:** `boss_xing_warden` (`56×54`), `boss_blight_root` (`58×56`, float), `boss_gilded_null` (`58×56`), `boss_the_eraser` (`64×62`, float, 6 cánh + kiếm phán xét).
  - **4 Boss Expansion (đã có sprite & bảng pose riêng):** `boss_beach_warden` (`56×54`, San Hô & Lò Ngọc Trai), `boss_marsh_blight` (`58×56`, float, Bào Tử Đầm Lầy), `boss_volcano_null` (`58×56`, Basalt & Dung Nham), `boss_ice_cave_null` (`58×56`, Giáp Băng & Cánh Băng Nhọn).
- **`scripts/build_rigged_enemies.ts` & `src/graphics/enemyAtlas.ts`:**
  - Bảo toàn `frames` (`370` key) & `monsters` (`23` loài gốc) để giữ tương thích ngược tuyệt đối; bổ sung `rigFrames` (`280` key gồm `:windup`/`:recover` cho 23 loài gốc + đủ 6 pose × 4 hướng cho 4 Expansion Boss) và `rigMonsters` (`27` loài).
  - `selectMonsterFrame` tự động chọn 3 nhịp vật lý `:windup` (`0.02 < u < 0.28`), `:atk` (`0.28 <= u <= 0.72`), `:recover` (`u > 0.72`), và đặt cờ `usedRigAttackPose = true` trong `drawCodixelEnemy` để **tắt biến dạng cao su `scaleX/scaleY`** khi đang phát frame khung xương sắc nét.

### 2.2 Đối Chiếu Trước & Sau (4× Pixel-Locked) & Hoạt Ảnh 3 Nhịp

#### 19 Quái Thường & Tinh Anh (Before vs After 4×)
![Wave 4 19 Mobs Before vs After 4x](./assets/w4-mobs-before-after-4x.png)

#### 8 Boss Chính & Expansion (Before vs After 4×)
![Wave 4 8 Bosses Before vs After 4x](./assets/w4-bosses-before-after-4x.png)

#### Minh Họa Chu Kỳ Chiến Đấu 3 Nhịp (`idle -> walk -> windup -> atk -> recover`)
![Wave 4 3-Beat Attack Demo](./assets/w4-rig-3beat-attack-demo.gif)

---

## 🎯 Phần 3 — Hitbox Parity & Grounding Alignment

![Wave 4 Hitbox Alignment Sheet](./assets/w4-hitbox-alignment-sheet.png)

- **Giữ nguyên 100% bán kính va chạm (`ENEMIES[id].radius`):** Từ `8px` (`null_slime`, `ash_hopper`, `thorn_archer`, `static_imp`, `bleach_hound`, `cinder_imp`) tới `13–14px` (Elite mini-bosses) và `16–18px` (8 Bosses).
- **Neo chân chính xác (`anchorY === frame.h`):** Toàn bộ `19` thực thể tiếp đất đặt đế chân sát đáy khung (`botGap = 0..2px` ở `idle/walk2/atk/recover`, tối đa `3px` khi nhấc bước `walk1`/`windup`), trong khi `8` thực thể bay lơ lửng (`floating: true`) giữ khoảng hở bóng đổ `botGap >= 1px`.
- **Bảo toàn toàn bộ tín hiệu chiến đấu:** `hitFlash` trắng, Danger Glint 4 cánh lúc `:windup`, khiên lục giác/pha lê (`guardTime > 0`), và bóng ma `dashTime` không thay đổi hành vi.

---

## ✅ Phần 4 — Danh Sách Kiểm Định & QA

### Kiểm Định Tự Động (`typecheck` & `npm test`)
- [x] `npx tsc --noEmit` — **PASS** (`0` lỗi TypeScript client)
- [x] `npm run typecheck` — **PASS** (`0` lỗi cả `tsconfig.json` & `tsconfig.server.json`)
- [x] `npm test` — **PASS (`42/42` Feature Suites)**, bao gồm suite mới [`tests/wave4UiAndRigTests.ts`](../tests/wave4UiAndRigTests.ts):
  - [x] `SkeletonRig.solvePose` & tính liên thông khớp (`components === 1` qua các góc xoay).
  - [x] Toàn bộ `19` `MOB_RIG_SPECS` + `8` `BOSS_RIG_SPECS` × `4` hướng × `6` pose (+ `slam`/`roll`) render sạch, mật độ pixel cao, chân chạm đáy đúng chuẩn.
  - [x] `font.js` (`mini` & `big`, NFC & NFD) cho `"GỤC"`, `"THỰC THỂ XÓA SẮC"`, `"Ấ Ể Ữ Ộ Đ"`, `"GIÁP NHIỄU TRẮNG"` vẽ đủ dấu trên/dưới không tràn khung.
  - [x] Kiểm tra toàn bộ DOM ID (`index.html`), CSS 16-bit (`pixelUiKit.css`, `hudPreGameRedesign.css`, `modalsRedesign.css`), `.pixel-scrollbar`, zero `backdrop-filter:`, nút chạm mobile `>= 44×44px`.
  - [x] Kiểm tra `src/assets/codixel-enemies.json` (`370` `frames`, `23` `monsters`, `280` `rigFrames`, `27` `rigMonsters`) và `hasCodixelEnemy`/`getCodixelEnemySize` trực tiếp cho cả `4` Expansion Boss.

### Live Playwright Visual QA (`w3-ui-qa` trên `1440×900` PC, `844×390` Landscape & `390×844` Portrait)
- [x] **PC `1440×900` (`ui-01`..`ui-06`):** `0` lỗi console/page; PC giữ nguyên thanh kỹ năng đáy (`[LMB]`/`[SPACE]`/`[Q]`/`[E]`) ngay cả khi thiết bị có `maxTouchPoints > 0` (`pointer: coarse` / small-viewport gating trong `MobileTouchUI.ts`); `#hud-btn-help` hiển thị chuẩn `HDẪN [H]`; tiêu đề `#hud-boss-name` hiển thị đầy đủ `"THE ERASER — THỰC THỂ XÓA SẮC"` (không bị cắt ngắn) với `9.5px` khoảng hở tới `.toast-stack.boss-up`; tab Phim Cốt Truyện thay thế đúng `{PLAYER_NAME}` bằng tên người chơi; thanh HP/XP/Boss & chữ tiếng Việt không tràn/cắt dấu (`barIssues: []`); `.pixel-scrollbar` tối chuẩn ở Journal/Mira Shop; `overlaps: []`.
- [x] **Mobile `844×390` Landscape & `390×844` Portrait (`ui-07-mobile-responsive.png`):** **PASS `0px` chồng lấn (`overlaps: []`)** qua toàn bộ `6` trạng thái (`boss-and-toast`, `tutorial-no-boss`, Shop, Journal); đủ `13` nút `.hud-toolbar` hiển thị rõ không cuộn ngang (`toolbarClippedBtns: []`); `100%` mục tiêu chạm `>= 44×44px` (`touchTargetFailures: []`, `docOverflowX: false`, `barIssues: []`); `#mobile-rotate-banner` (`z-index: 26`) nằm gọn dưới modal `.modal-backdrop` (`z-index: 40`) trên portrait.
