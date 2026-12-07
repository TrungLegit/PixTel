# PIXTEL — Team Development Log (`DEV_LOG.md`)

> **Quy tắc bắt buộc cho mọi thành viên & AI hỗ trợ (Vibe-Code Rule):**
> 1. **Đọc trước khi code:** Luôn đọc mục **Trạng Thái Hiện Tại** và **3–5 bản ghi mới nhất** bên dưới trước khi sửa bất kỳ file nào, để biết dự án đang ở giai đoạn nào và tránh đụng độ / phá vỡ code của người khác.
> 2. **Ghi ngay sau khi xong:** Sau mỗi lần cập nhật tính năng, sửa bug, hoặc refactor, **bắt buộc** thêm một bản ghi mới vào **đầu** mục `## Nhật Ký Cập Nhật` (mới nhất ở trên cùng) theo đúng **Template Chuẩn** và cập nhật lại `## Trạng Thái Hiện Tại` nếu giai đoạn thay đổi.
> 3. **Commit cùng code:** Luôn stage & commit `DEV_LOG.md` chung với các file code bạn vừa thay đổi. **Không xóa lịch sử log cũ.**

---

## Trạng Thái Hiện Tại (Current Project Stage Snapshot)

- **Giai đoạn / Phiên bản hiện tại:** `PIXTEL v4.4.8+ (Performance Optimization Swarm: Bundle, Render, HUD/Audio & Net/Server)` — Nối tiếp nền `PIXTEL v4.4.8` (Hero Model Rendering Perf Overhaul & 5-Class Distinct Silhouette / Soul Details), nhánh `perf/swarm-optimizations` tối ưu đồng bộ 4 tầng: **Bundle & PWA Cache** (lazy-load `peerjs`, tách `vendor-supabase`/`vendor-peerjs`/`game-account`, xóa 100% cảnh báo `Circular chunk`, cắt tỉa 49 `--ui-*` CSS vars thừa, `sw.js` `v4.4-perf` cache-first `/assets/*` và bỏ pre-fetch 32 SFX lúc install), **Render Pipeline** (bỏ `_render()` khi `!running || document.hidden`, tái sử dụng `_drawList` & `worldMouse`, cache offscreen nền tĩnh `LoginScreen`, rút gọn `VfxManager.warmup()` `eager` còn 8 preset, bỏ closure & fast-skip Pass 2 trong `TileRenderer`), **HUD & Audio** (cache DOM `_el(id)` + signature guards chống DOM mutation thừa ở `HUD.ts`/`MobileTouchUI.ts`, skip `_drawMinimap()` khi mở modal, throttle `preloadHybridBank()` tối đa 3 luồng ưu tiên `step_*`/UI trước `boss_roar_*`), và **Net/Server/Edge** (`Map` O(1) `gatewayPeerByUserId` + `broadcastJson` pre-serialize + cache `3s` `/api/items/overrides` trong `coopServer.ts`, visibility-gated & `25s` fallback cloud polling trong `GameGatewayClient`, cache TTL `5s/15s` cho shard/leaderboard/giftcodes/events trong `pixtel-api`).
- **Mốc code trên `main`:** Combat Rhythm `3692b71`, Phase 4/Gateway (`43c5e18`), Render hardening (`af10020`), Mailbox + Admin Dashboard (`0a23bab`), PA 1 Graphics (`f300c1c`), Cloud Auth/Chat (`90b74fc`, `5819dcf`), Stabilization `v3.9.5` (`96cecf6`), Wave 4 UI/Rigs (`ea4c28c`), **Phase 4/3/7/6 + Redesign Stack (`db12afc`, `110ddc7`)**, **PR #5 (`7982338`)**, **PR #6 (`4817819`)**, `v4.0.1` (`ab12168`), `v4.0.2` (`ce6ca61`), 220 IGN (`5ef4140`), `v4.1` (`f6d1403`), **Chroma Ranger `v4.1.0+` (`6edff4f`, `c183350`)**, **Onboarding (`v4.2.0`–`v4.2.1`)**, **UI Mockup Overhaul (`v4.3.0`, `2f1ba8d`)**, **Crash Resilience (`v4.3.1`, `82dd876`)**, **Mobile/Intro/Camera (`3d18052`)**, **Dash & Skill VFX Overhaul (`v4.2.3`, `063a83d`)**, **Cloud Parity + Auto-Sync (`v4.3.2`, `ec11866`)**, **Live Zero-Error Parity (`4079813`)**, **Hợp nhất `v4.3.3` (`6ade84e`)**, **Cloud Admin Auth `v4.3.4` (`2b8f5c1`)**, **Hero Profile + Pause UX `v4.3.5` (`d22cbd7`)**, **4-Slot / 5-Class / LoL `[E]` Overhaul `v4.3.6` (`454cb77`)**, **Hybrid Co-op + Minimal Co-op UI `v4.3.7` (`4eccca4`)**, **Profile Studio & 20 Achievements `v4.4.0` (`d02a755`)**, **Cloud Auth & Presence `v4.4.1–v4.4.2` (`0924633`, `f588ae9`)**, **Elemental Arsenal `v4.4.3` (`87da07a`)**, **Clean Monster Loot & Gold Economy `v4.4.4` (`b5bec79`)**, **Pixel-Icon Forge & Zero-Obstruction Layout `v4.4.5` (`920c9d0`)**, **Crisp 60FPS Intro/Loading & Tutorial Dojo `v4.4.6` (`bf45fb9`)**, **Epic Title & Hero-Select BGM `v4.4.7` (`dce4683`)**, **Hero Model Perf & 5-Class Silhouette/Soul Details `v4.4.8` (`a6d88ef`)**, và **Performance Optimization Swarm `v4.4.8+` (`perf/swarm-optimizations`)**.
- **Thành viên / AI đóng góp gần đây:** `chu0n6-iot`, `TrungLegit`, `lukhachyaros`, `Antigravity`, `Yaros`
- **Các hệ thống chính đã hoàn thiện:**
  - **Tối Ưu Kiến Trúc Render Model Nhân Vật & Nét Độc Bản 5 Class (`PIXTEL v4.4.8`):**
    - **Hiệu năng & Bộ nhớ VRAM (`src/graphics/pixelfxHeroModels.ts`, `src/graphics/heroSprites.ts`, `src/graphics/pixelSprites.ts`):** Loại bỏ hoàn toàn vẽ lại `silCv` 2 lần/frame khi dash bằng `baked.getTintedCanvas(colorHex)` cache trực tiếp theo từng frame; Lazy-Bake `whiteCanvas` & `bleachedCanvas` (và lazy `left/white/bleached` trong `finalizeCharacter()`) kết hợp trần **LRU thực thụ** (`420` key `FRAME_CACHE`, `320` key `dynamicHeroCache`); bake sẵn sprite `7×7` cho phụ kiện quay (`ACCESSORY_SPRITE_CACHE`) vẽ bằng 1 `drawImage`; gom các lớp `globalCompositeOperation = "lighter"` (setAura back/front + `lightCanvas` + chi tiết phát sáng Class) vào **1 pass duy nhất**; tách riêng **`buildChromaRangerFrame()`** và giữ phụ kiện đầu/lưng đặc trưng cho cả 5 Class ở Lv.1 (`drawUnarmoredNovice`).
    - **Chuẩn Silhouette Test & Chi Tiết Có Hồn 5 Class (`src/vfx/pixelfxTypes.ts`, `src/vfx/pixelfx/core/rig.js`, `src/graphics/pixelfxHeroModels.ts`, `src/graphics/paperDoll.ts`, `src/game.ts`):** Tách bạch 5 bộ `headgear` (`plume_helm`, `wizard_hat`, `assassin_hood`, `tinker_goggles`, `ranger_circlet` có lông gió) và 5 bộ `backAccessory` (`cape`, `chroma_halo` 3 cầu nguyên tố xoay, `scarf` 2 đuôi ngang, `volt_pack` hộp cơ khí + ăng-ten rung, `quiver_cloak` ống tên chéo lưng + choàng nửa vai); nâng cấp Idle & Run riêng từng Class (Knight cầu vai khiên to bất đối xứng + 5 hạt Quang Năng viền khiên + ánh cầu vồng lướt khiên lúc idle; Mage bay lơ lửng khi chạy & idle + 3 cầu Hỏa-Băng-Lôi & đầu trượng đổi màu theo nguyên tố kế tiếp; Rogue cúi nhẫn giả cầm 1 dao ngược + micro-glitch 1px RGB + viền dao `[Void]` khi cường hóa chí mạng + rụng hạt pixel vuông khi chạy; Tinker cầm súng 2 tay nghiêng vai + dây tia điện nối từ ba lô tới Pháo Tháp khi đứng gần trụ; Ranger đứng nghiêng 45° kéo nhẹ dây cung, bước chạy bật nhẹ + dải gió xanh ngọc & lông mũ sáng rực khi đủ chuỗi Điểm Yếu).
  - **Nhạc Nền Giao Hưởng 16-Bit Epic Cho Đầu Game & Chọn Nhân Vật (`PIXTEL v4.4.7`):**
    - **Bộ Tổng Hợp Giao Hưởng 6 Lớp (`src/audio/bgmSequencer.ts`):** Nâng cấp `BgmSequencer` với 6 lớp âm thanh đồng thời (Lead song thanh detune kiểu kèn đồng/dàn dây SNES, Harmony bè 3/5, Arpeggio đàn hạc tinh thể, Pad hợp âm dài, Bass quãng 8 và Bộ gõ Timpani/Kick/Snare/Hi-Hat/Cymbal tổng hợp `0 GC`), chạy qua bộ lọc lowpass ấm + `DynamicsCompressorNode`, sáng tác 2 bản nhạc **64 bước** hoàn chỉnh cho **`login` (*Khúc Khải Hoàn Aethel-16*, 126 BPM)** & **`create` (*Triệu Hồi Anh Hùng*, 132 BPM)** (đồng thời bổ sung bộ gõ trống trận cho `boss`).
    - **Sửa Triệt Để Lỗi Im Lặng Đầu Game & Tự Mở Khóa Âm Thanh (`src/game.ts`, `src/ui/LoginScreen.ts`, `src/ui/HomeScreen.ts`, `src/ui/ClassSelect.ts`, `src/main.ts`, `index.html`):** Vá lỗi `game._loop` gọi `bgm.stop()` mỗi khung hình khi `!this.running` (bảo toàn nhạc `login`/`create` qua `isPreGameBgmTrack` và phát `create` ngay cả khi mở Đài Đổi Class trong Thị Trấn), tự động mở khóa WebAudio ở cú chạm/click/nhấn phím đầu tiên toàn trang (`bindGlobalAutoUnlock`), giữ nhạc epic khi quay về màn hình chính từ Pause, và thêm nút bật/tắt nhạc icon pixel `#btn-create-audio` trên thanh tiêu đề Chọn Nhân Vật.
  - **Intro & Màn Hình Tải 2× 60FPS, Sạch Vòng Tròn Vàng & Bản Đồ Sân Tập Khởi Nguyên (`PIXTEL v4.4.6`):**
    - **Intro & Loading sắc nét 60FPS (`src/graphics/loginScene.ts`, `src/ui/LoadingScreen.ts`, `style.css`):** Nâng bộ đệm 2× (`960×540` Intro & `1024×572` Loading), nướng sẵn toàn bộ nền Bayer Beat 1–3, thay vòng lặp 32,400 `fillRect` Bayer flash bằng `CanvasPattern`, prewarm 5 hero intro, xóa 7 lần `getBoundingClientRect()` mỗi frame trên LoadingScreen, cache offscreen cảnh tĩnh & hào quang Eraser, gỡ bỏ `transition: steps(24)` để thanh tải chạy mượt 60FPS bằng `requestAnimationFrame`.
    - **Giảm vòng tròn vàng khi dùng chiêu / diệt quái (`src/vfx/pixelfx/fx/impacts/crit-hit.js`, `src/vfx/pixelfx/fx/spawn/poof.js`, `src/vfx/pixelfx/fx/pickups/collect-burst.js`, `src/vfx/vfxManager.ts`, `src/systems/combat.ts`):** Gỡ bỏ vòng `brokenRing`/`glowRing` vàng lớn ở `crit-hit.js`, bỏ vòng `p.ring` ở `poof.js` và `collect-burst.js`, siết scale `crit-gold` (`0.40`), và chỉ phát sóng tròn `pixtel/color-wave` khi hạ Boss (quái thường vẫn khôi phục màu ô đất nhưng chỉ bắn tia hạt sắc nét).
    - **Map Tutorial riêng — Sân Tập Khởi Nguyên (`src/world/tutorialDojoMap.ts`, `src/world/worldMap.ts`, `src/game.ts`, `src/ui/HUD.ts`, `src/ui/hudPreGameRedesign.css`, `src/data/tutorialSteps.ts`, `src/main.ts`, `src/ui/ClassSelect.ts`, `src/ui/TutorialModal.ts`):** Đấu trường biệt lập 6 bước hành động thuần túy (ép bấm đúng nút từng bước + làm mờ nút khóa + nhấp nháy sáng nút mục tiêu trên PC & Mobile + mũi tên dẫn đường trực tiếp trên mặt đất): Di chuyển vào vòng xanh → Đánh Mộc Nhân ×3 → Giữ Tụ Lực phá Giáp Trắng → Lướt `[SPACE]` né vòng đỏ → Chiêu `[E]` vào 3 mục tiêu → Uống Bình Máu `[1]` → Hạ Slime Tập Sự → Bước vào Cổng Cầu Vồng về Thị Trấn (`+80G` & `+1 Dầu Phủ Quang Phổ`), có nút `Bỏ qua ⏭` và nút `⚔ VÀO SÂN TẬP KHỞI NGUYÊN` trong `[H]` để tập lại bất cứ lúc nào.
  - **Lò Rèn Trực Quan 16-Bit, Mở Rộng Layout & HUD Mobile Không Che Màn Hình (`PIXTEL v4.4.5`):**
    - **Animation & Nguyên Lý Lò Rèn Tinh Gọn (`src/ui/ForgeModal.ts`, `index.html`, `style.css`):** Nâng cấp sân khấu `#forge-vfx-canvas` (`240×176`) với lò rèn phát sáng, đe sắt 16-bit, vẽ **sprite pixel thực của trang bị/nguyên liệu** (`drawItemIcon`), **búa thợ rèn 16-bit gõ 3 nhịp dứt khoát (`0.85s`)** kèm tia lửa/rung nhẹ, **thanh tỉ lệ Thành Công / Pity / Xúc Tác trực tiếp dưới chân đe**, khiên vàng **`AN TOÀN +5%`** khi rèn hụt để người chơi hiểu ngay nguyên lý bảo toàn + tích Pity; rút gọn toàn bộ 3 tab (`+1..+10`, `CHẾ TẠO`, `3→1`) theo hướng **icon pixel trước, ít chữ** với dải `Before → After`, chip nguyên liệu `18×18` kèm `có/cần`, chip chỉ số gọn, và **bệ hiến tế 3 ô trực quan** cho Rèn `3→1`.
    - **Mở Rộng Layout & Kiểm Định Mobile Không Che Màn Hình (`style.css`, `src/ui/hudPreGameRedesign.css`):** Mở rộng `.modal-xl` trên PC lên `1160px / 92dvh` và làm mảnh khung HUD desktop; ở chế độ cảm ứng Mobile (`body.is-mobile-touch`), ẩn 5 ô chiến đấu PC trùng lặp (`#slot-skill-e`, `#slot-skill-q`, `#slot-skill-lmb`, `#slot-dash`, `#slot-c1`) trong `#hud-bottom-bar` để gom gọn còn **1 hàng tiện ích duy nhất**, kéo `#hud-boss-bar` màn hình dọc từ `top: 288px` (từng chắn giữa nhân vật) lên `top: 82px` và hạ `#hud-bottom-bar` xuống `bottom: 152px`, chuyển `#hud-gold-guide` thành overlay `position: fixed` không bị cắt chữ trên điện thoại, và giữ bố cục 2 cột song song cho Lò Rèn trên điện thoại xoay ngang (`<= 540px` cao) để vừa xem búa gõ vừa bấm `RÈN`.
    - **Hệ Thống Icon Pixel SVG Thay Emoji & Giảm Chữ (`src/ui/pixelUiKit.ts`, `src/ui/MobileTouchUI.ts`, `src/ui/HUD.ts`):** Bổ sung 13 icon pixel SVG `12×12` `crispEdges` (`hammer`, `dice`, `flame`, `potion`, `hand`, `target`, `reload`, `mic`, `mic_off`, `crystal`, `profile`, `arrow_right`, `check`) thay sạch emoji Unicode trên cụm nút cảm ứng Mobile (ẩn chữ `"SẴN SÀNG"` thừa khi kỹ năng hồi xong), bảng Công Dụng Của Vàng và các nút Hồ Sơ `[C]`.
  - **Tinh Gọn Bộ Loot Hạ Quái & Làm Rõ Hệ Kinh Tế Vàng (`PIXTEL v4.4.4`):**
    - **Bộ Drop Gọn, Đúng Class & Tự Quy Đổi Rác Thành Vàng (`src/data/lootTables.ts`, `src/systems/combat.ts`, `src/game.ts`):** Rút gọn bảng rơi của toàn bộ quái thường (`4–7` mục trọng tâm) và Boss (`2–3` món bảo đảm biểu tượng, giữ đủ `16` Exotic, `26` Elemental Arsenal & `220/220` item trên `/wiki`, `0` lỗi ma trận); bổ sung `curateMonsterKillDrops()` gộp chồng trùng, tự chuyển vũ khí thường khác hệ sang vũ khí cùng bậc của Class đang chơi (hoặc quy đổi thành Vàng), giới hạn gọn tối đa `2` món/quái thường, `3` món/Mini-Boss, `5` món/Boss và biến phần dư thành Vàng thưởng; thay dòng chữ `LOOT!`/`+2 ITEM` bằng tên vật phẩm thực tế kèm cụm đồng xu vàng nổi bật khi rơi nhiều Vàng.
    - **Làm Rõ Lợi Ích & Mở Rộng Nguồn Tiêu Vàng (`src/data/enemies.ts`, `src/data/items.ts`, `src/systems/gachaSystem.ts`, `src/ui/HUD.ts`, `src/ui/DialogueModal.ts`, `src/ui/GachaModal.ts`):** Tăng Vàng rơi từ quái/Boss thêm `+35–45%`; thêm 4 nguyên liệu rèn cơ bản (`Quặng Sắt`, `Lõi Glitch`, `Mảnh Lăng Kính`, `Mảnh Thạch Anh`) vào Shop Mira; bổ sung **2 Chúc Phúc Chiến Đấu 5 phút** tại Mira (*Săn Báu* `120G`: `+15% ATK, +10% SPD, +10% Crit, +25% Vàng rơi` & *Pháo Đài* `100G`: `+25% DEF, Khiên 12s, Hồi 100% HP`) và bộ lọc mặc định `✓ Đúng hệ` tại quầy trang bị Mira; thêm nút **`💰 MUA CHÌA`** trực tiếp bằng Vàng (`180G–780G`) ngay trong Đài Rương Gacha `[K]`; biến `#hud-gold` thành nút bấm mở bảng **Công Dụng Của Vàng (`#hud-gold-guide`)** hiển thị đủ 5 cách tiêu Vàng kèm trạng thái đủ/thiếu theo thời gian thực.
  - **Kho Trang Bị Đa Nguyên Tố, Lộ Trình Cung/Nỏ Xạ Thủ Tier 2–5, Nguyên Tố Gốc `+0` & 15 Nội Tại Chiến Đấu (`PIXTEL v4.4.3`):**
    - **Khắc phục triệt để khoảng trống Cung/Nỏ & Giáp Xạ Thủ Tier 2, 3, 4 (`src/data/elementalArsenal.ts`, `src/data/rangerItems.ts`, `src/data/lootTables.ts`, `src/data/recipes.ts`, `src/data/items.ts`):** Vá toàn bộ `10` trang bị Xạ Thủ gốc trước đây bị thiếu 100% khỏi `ENEMY_DROP_TABLES`, nâng cấp ATK/nguyên tố/nội tại của Cung & Nỏ T2–T5 ngang bằng `EXPANSION_WEAPONS`, bổ sung **8 Cung & Nỏ Nguyên Tố theo cấp (`Lv.4 -> Lv.24`)** phủ đủ 8 phân nhánh (`Shortbow`, `Recurve`, `Longbow`, `Elemental Bow`, `Light`, `Repeating`, `Heavy`, `Precision Crossbow`) cùng **Mũ & Giáp Xạ Thủ Tier 3** (`Mũ Lăng Kính Ưng Nhãn`, `Giáp Nhẹ Phong Hành Giả`), mở bán T2–T3 tại Shop Mira và thêm đủ bản vẽ Lò Rèn Kael.
    - **Đa dạng hóa toàn bộ kho trang bị 5 Class × 9 Nguyên Tố × 15 Nội Tại × 2 Bộ Set Mới (`src/systems/ItemEffectSystem.ts`, `src/systems/combat.ts`, `src/data/sets.ts`, `src/assets/codixel-icons.{png,json}`):** Thêm **8 Vũ Khí Nguyên Tố theo cấp** cho `prism_knight`, `chroma_mage`, `bit_rogue`, `pixel_tinker` và **8 Mũ/Giáp/Nhẫn Đa Hệ** tạo thành 2 bộ 3 món có Hào Quang chiến đấu (`Bộ Hải Triều Phong Lôi` & `Bộ Cực Hàn Chân Không`); hỗ trợ `innateElement` trên `ItemDef` để vũ khí kích hoạt Phản Ứng 9 Hệ ngay từ `+0` (và cho phép khảm Sắc Tố `+5` ghi đè hoặc phối hợp phản ứng kép), kèm 26 icon pixel `24×24` Codixel mới (`218 -> 244` frame) và hiển thị rõ **Nguyên tố gốc**, **Phân nhánh Cung/Nỏ** & **Cấp yêu cầu (`LV.X`)** trên Tooltip/Túi đồ.
  - **Hồ Sơ Nhân Vật & Danh Thiếp Co-op `[C]`, Bảng Tên Trên Đầu, Dải Lụa Chạy & 20 Ấn Ký Vinh Danh (`PIXTEL v4.4.0`):**
    - **Studio Hồ Sơ 4 Tab & Soi Hồ Sơ Đồng Đội (`src/ui/HeroProfileModal.ts`, `#modal-hero-profile`):** Mở qua phím `[C]`, chạm Avatar HUD, nút `HỒ SƠ [C]` trên thanh công cụ/Túi đồ/Sổ tay hoặc bấm `🪪` cạnh đồng đội trong Co-op; gồm **Tab 1 Chỉ Số & 4 Ô Trang Bị** (giữ nguyên nút cây bút Đổi tên `500G` & thẻ Bang Hội), **Tab 2 Danh Thiếp & 16 Avatar Pixel** (`#Tagname`, `About Me`, `🎲 Gợi ý` / `🎲 Câu chất`, 6 Phông nền, Danh hiệu), **Tab 3 Sân Khấu 60FPS Xem Trước Hiệu Ứng Tên (`8` kiểu), Dải Lụa/Vệt Chân (`9` kiểu) & Ấn Nổ Vinh Danh (`4` kiểu)** kể cả khi chưa mở khóa, và **Tab 4 Đài Vinh Danh (`20` Ấn Ký, ghim tối đa `3` huy hiệu lên Danh Thiếp)**.
    - **Bảng Tên Co-op 2 Tầng Rõ Nét & Vệt Lụa Chạy Không Gian Thế Giới (`src/graphics/profileCosmeticsRenderer.ts`, `src/game.ts`, `src/net/protocol.ts`):** Hiển thị rõ tên tiếng Việt có dấu, `[BANG]`, `#Tagname`/`«Danh Hiệu»`, `👑` Host, `🔊` đang nói Voice, `🆘` gục, thanh HP phân màu (`#5ef2ff` bản thân / `#44ee88` đồng đội) và 8 hiệu ứng khung tên động trên đầu **cả bản thân lẫn đồng đội** khi chơi Co-op; đồng bộ `trailFx` & `honor_burst` qua WebRTC/Cloud Relay/WS để vẽ dải lụa cầu vồng 7 sắc, tàn ảnh, nốt nhạc, bước chân dung nham, hoa anh đào, tia chớp pixel & bướm hư không phía sau khi chạy/lướt.
    - **20 Ấn Ký Vinh Danh Sáng Tạo & Bí Mật (`src/data/achievements.ts`, `src/systems/saveSystem.ts`):** Phá lối mòn farm quái nhàm chán với 4 chòm sao (*Chiến Kỹ Đỉnh Cao*, *Giả Kim & Thời Trang*, *Tình Đồng Đội Co-op*, *Ấn Ký Dị Nhân Bí Ẩn* như *Bắt Chuyện Với Không Khí*, *Đi Chợ Ngắm Đồ*, *Đo Độ Cứng Mặt Đất*, *Thợ Săn Khô Gà Shisa*, *Tuyên Ngôn Cá Tính*), tích lũy `★ Điểm Vinh Danh` mở khóa hiệu ứng và lưu an toàn tương thích ngược 100% trong `SaveDataV3.progression`.
  - **Đại Tu Chiến Đấu 5 Class Kiểu LMHT/Tốc Chiến, 4 Ô Trang Bị + Potions, Xóa Vòng Thể Lực & Tối Ưu HUD Điện Thoại (`PIXTEL v4.3.6`):**
    - **Xóa vòng xanh thể lực & đi chậm kiệt sức:** Gỡ bỏ hoàn toàn `_drawStaminaWheel()` trên Canvas, tắt tiêu hao thể lực khi chạy & bỏ phạt `exhaustSlow`, chuyển `performDash` sang thuần hồi chiêu (`dashCooldown`), nâng cấp thuốc **Tốc Hành** (`pot_stamina_minor` / `pot_stamina` / `pot_wind_surge`) thành hồi ngay Lướt (`dashCd = 0`) + giảm hồi chiêu `[E]` (`1.0s–2.0s`).
    - **Gọn HUD di động khi tạo phòng / nhận nhiệm vụ:** Tự động thu gọn `#hud-party-box` và `.quest-tracker` trên Mobile/Touch, chuyển `#hud-objective-guide` thành dải 1 dòng (`28px`) ở cạnh trên giữa, ẩn `.st-bar`, `#hud-stat-pts-btn` (đưa `+N★` vào `#hud-level-pill`) và `#touch-btn-sprint`, thu gọn `#touch-btn-ptt` thành nút tròn icon `44×44` và làm gọn `#modal-coop` trên mobile.
    - **Rút gọn trang bị còn 4 ô (`Vũ Khí`, `Mũ`, `Giáp`, `Nhẫn`) + Potions (`194` vật phẩm):** Gỡ bỏ slot `boots` và 7 đôi giày thường khỏi `ITEMS`, `MERCHANT_STOCK`, `LOOT_TABLES`, `GACHA`, `FORGE_RECIPES`, `QUESTS` và `edge/itemCatalog.ts`; chuyển 3 món Exotic/Boss (`exo_boots_blink_treads`, `exo_boots_quake_stompers`, `hid_boss_null_treads`) sang ô `accessory` (`Nhẫn`); lưới Paper-Doll trong `InventoryModal.ts` còn 4 ô rõ ràng; save cũ có ô `boots` tự làm sạch an toàn khi migrate.
    - **Tái cân bằng 5 Class, mặc sẵn vũ khí khởi đầu & chiêu `[E]` định hướng/chọn vùng/Hit & Run kiểu LMHT:** Tự động mặc vũ khí đặc trưng (`Kiếm Khiên Khởi Nguyên`, `Trượng Tinh Thể Khởi Nguyên`, `Song Đao Ảnh Tốc`, `Pháo Hạt Khởi Nguyên`, `Cung Gió Tinh Linh`) + bộ bình thuốc khởi đầu khi tạo nhân vật; cân chỉnh HP/ATK/DEF/SPD/CRIT/AtkCD/SkillCD/DashCD cho 5 Class (`classes.ts` + `attackSpeed.ts`); thêm `_resolveZoneTarget` & `_drawSkillAimIndicator` (ngắm vùng/đường đạn trực tiếp theo con trỏ PC hoặc giữ-kéo nút `[E]` kiểu Tốc Chiến trên Mobile, kéo góc trên-phải để hủy) cùng cơ chế đặc trưng (Húc Khiên + Sóng Lăng Kính, Bão Vòng Tinh Thể hút & trói + tăng tốc thả diều, Ảnh Bộ Hit & Run + dấu ấn nổ trễ, Ném Bom EMP chọn vùng + nhảy bật kiểu Ziggs khi đặt sát chân, Bắn Tỉa/Bật Nhảy Xạ Thủ).
  - **Class Mới Xạ Thủ Tinh Linh (`chroma_ranger`) & Nhịp Tốc Đánh Độc Lập FPS (`PIXTEL v4.1.0`):**
    - Tách hoàn toàn nhịp đánh khỏi Render FPS (`30 / 60 / 120 FPS`) qua `src/systems/attackSpeed.ts` (`computeAttackSpeedSnapshot`, `combatTime`, `nextAttackTime`, `effectiveAttackInterval`, `remainingAttackCooldown`) với profile tốc đánh riêng cho từng Class (`HERO_ATTACK_CADENCE_PROFILES`), đồng bộ thời lượng hoạt ảnh, sinh đạn, SFX và kiểm định chống spam tốc đánh theo Token Bucket (`remoteHitBuckets`) trên Co-op Host.
    - Triển khai đủ **4 dòng Cung Tên (`Shortbow`, `Longbow`, `Recurve Bow`, `Elemental Bow`) & 4 dòng Nỏ (`Light`, `Heavy`, `Repeating`, `Precision Crossbow`)** trong `src/data/rangerItems.ts` + `src/data/rangerPresets.ts`, bộ trang bị chuyên biệt (`projDmgPct`, `projSpeedPct`, `rangePct`, `armorPenPct`), 10 kỹ năng vũ khí `[E]` (`src/data/weaponSkills.ts`), kỹ năng thay đạn `[R]`, `Quickstep` kết hợp đòn cường hóa, `Precision Combo (0..6)`, `Chromatic Hunt [Q]` tích hợp Overdrive, Điểm Yếu Boss xoay góc kèm hiệu ứng kim cương & âm thanh riêng, 29 icon pixel Codixel 24×24 mới (`173 -> 202`), nút `🎯 TỰ NGẮM / 🎯 NGẮM TAY` + `⟳ NẠP [R]` trên Mobile và đồng bộ đầy đủ Inventory, Attendance Day 3/7, Gacha, Forge, Loot, Wiki (`184` vật phẩm) & 41 `HeroAttackKind` qua WebSocket Co-op.
  - **Vá Lỗi Đăng Nhập, Nâng Cấp Giao Tiếp Co-op (Chat Tổng, Emotes, Pings, Voice Chat), 6 Cơ Chế Phối Hợp `1..4P`, Chia Sẻ Loot & Tái Thiết Kế Gọn Túi Đồ `[I]` (`PIXTEL v4.1`):**
    - **Sửa lỗi đăng nhập / đăng ký (`AccountClient`, `CloudSaveClient`, `GameGatewayClient`, `pixtel-api`, `coopServer.ts`):** Bổ sung whitelist động cho `trunglegit.github.io`, `*.pixtel.pages.dev`, `localhost`/`127.0.0.1` trong `supabase/functions/pixtel-api/index.ts`; tự động fallback trực tiếp sang Supabase Auth/PostgREST/Realtime khi Edge Function bị chặn CORS/mạng (giữ nguyên chặn tài khoản bị khóa `403`), nhớ cặp `username -> email` cục bộ + RPC `resolve_login_email_by_username`, hỗ trợ `POST /api/auth/register` trên `InMemoryPlayerDataRepository` khi chạy độc lập `npm run server` không cần `.env`, và chống cắt đáy nút `ĐĂNG NHẬP` / `TẠO TÀI KHOẢN` trên màn hình `<= 860px`.
    - **Chat Tổng + Emotes `[Y]` + 6 Tactical Pings `[T]` + WebRTC Voice Chat `[Z]` (`ChatPanel.ts`, `voiceChatManager.ts`, `CoopModal.ts`, `HUD.ts`):** Tab **Tổng (`all`)** gộp mọi kênh có gắn nhãn màu & phím tắt `/p /a /g /w`, khay bật nhanh **8 Emotes (`😊`)** hiện bóng thoại trên đầu nhân vật và **6 Tín Hiệu Chiến Thuật (`📍` Tập hợp, `⚔` Tấn công, `🛡` Giữ trụ, `🆘` Cần cứu, `🎁` Chia đồ, `🧩` Cơ quan)**, cùng **WebRTC Voice Chat** đa nền tảng (hoạt động trên cả PeerJS `webrtc` và `ws` `coopServer.ts`, hỗ trợ Tắt Mic, Tắt Loa, Push-to-Talk `[Z]`, chỉnh âm lượng từng người, vòng sáng VAD khi nói và chế độ Chỉ Nghe khi không có mic).
    - **6 Cơ Chế Co-op Tự Cân Chỉnh Quân Số `1..4P` & Chia Sẻ Loot Chống Nhân Bản (`src/systems/coopActivities.ts`, `src/game.ts`, `src/world/spawner.ts`):** Triển khai Host-authoritative **Ô Nguyên Tố Mở Phong Ấn** (`elemental_pads`), **Giải Đố Mạch Cổ Ngữ XOR** (`logic_circuit`), **Xếp Hình Ma Trận `3×3`** (`pattern_puzzle`), **Vượt Chướng Ngại Vật Laser Pha** (`obby_gauntlet`), **Giữ Căn Cứ Lăng Kính 3 Đợt** (`hold_base`) và **Cướp & Chuyền Cờ `[F]`** (`capture_flag`) tự co giãn độ khó/số ô/máu trụ theo quân số `1..4`; kèm cơ chế **Thả Quà Cho Đội (`🎁 THẢ CHO ĐỘI` / `🎁 THẢ NỬA`)** rơi gói vật phẩm phát sáng xuống đất, Host phân xử 1 người nhặt duy nhất chống dupe 100% (hoàn toàn tách biệt, không chạm hệ thống Giao Dịch Escrow của Khoa).
    - **Tái Thiết Kế Gọn Túi Đồ & Trang Bị `[I]` (`src/ui/InventoryModal.ts`, `style.css`):** Tăng mật độ lưới túi từ `4` cột lớn lên **`7–9` cột gọn** (`48px`), thêm thanh lọc danh mục (`Tất cả`, `⚔ Vũ khí`, `🛡 Giáp/PK`, `🧪 Thuốc`, `💎 N.Liệu`), tìm kiếm tức thì, sắp xếp (`Phẩm chất`, `Cấp cường hóa`, `Giá bán`, `Loại`), lọc nhanh `✔ Đúng Class` / `▲ Mạnh hơn` / `Ẩn ô trống`, huy hiệu `▲` báo đồ mạnh hơn ngay trên ô túi, nháy đúp mặc/dùng nhanh, thu gọn thanh Tự bán thành 1 dòng gập mở, lưới Tiềm Năng `2×2`, và ghim cố định cụm nút thao tác lên đầu khung chi tiết vật phẩm.
  - **Kiểm Thử Co-op `[P]` Đa Thiết Bị PC / iOS / Android Trên 4 Expansion Maps (`PIXTEL v4.0.2`):**
    - Hỗ trợ đăng nhập / khôi phục phiên Backend API độc lập trong `AccountClient` (`src/net/accountClient.ts`) và `HomeScreen.ts` khi thiếu biến môi trường Vite Supabase (`!isConfigured && hasBackendApi()`).
    - Cô lập toàn bộ bãi quái thường ngoài Đấu Trường Boss (`>= 12 * TILE_SIZE` = `192px` khỏi `bossArenas`) trên `marsh`, `beach`, `ice_cave`, `volcano` (`src/world/spawner.ts`, giữ nguyên 5 phòng `dungeon_sanctum`) và đồng bộ tên track `BGM_TRACKS` (`src/audio/bgmSequencer.ts`) với `EXPANSION_MAPS`.
    - Sửa triệt để nút dịch chuyển đồng đội `⚡` trên `#hud-party-box` bằng 1 listener ủy quyền + cập nhật DOM tại chỗ (`src/ui/HUD.ts`), tự ẩn `#mobile-rotate-banner` khi mở modal & hạ `z-index: 18` (`src/ui/MobileTouchUI.ts`, `style.css`), và tối ưu tọa độ HUD Wave 4 (`src/ui/hudPreGameRedesign.css`) đạt **`0px` chồng lấn** trên Desktop `1280×720`, iOS `844×390`, Android `667×375` và Portrait `390×844`.
  - **Camera Zoom Đa Độ Phân Giải & Cân Bằng Nhịp Chiến Đấu/Boss (`PR #5 & #6`, `PIXTEL v4.0+`):** Tách `viewW`/`viewH` theo độ phân giải & OS DPI (`cameraSettings.ts`, live preview trong Pause, FOV Minimap cyan) kết hợp tái cân bằng HP/ATK/DEF/BleachShield của quái & Boss, phase armor (`1.25×`/`1.45×`), `reactionIcd = 0.85s` và giới hạn single-hit Boss (`clampBossSingleHitDamage`).
  - **Kiểm Định Thực Chiến 4 Class Co-op (`/swarm`), Cân Bằng Tỉ Lệ & Vá 9 Lỗi Đồng Bộ Mạng (`PIXTEL v4.0.1`):**
    - **Cân Bằng Class, Kinh Tế & Co-op Scaling:** Chỉnh `Bit Rogue` (`crit: 22 -> 16`, `critMult: 2.1 -> 1.95`, `ws_frame_skip` `2.25x -> 1.85x`), tăng nhịp `Pixel Tinker` (`atk: 10 -> 12`, `atkCooldown: 0.25 -> 0.22`), bổ sung Co-op Enemy Scaling trong `WorldSpawner` (`HP +65%`, `Giáp Trắng +50%`, `ATK +12%` mỗi đồng đội cùng world instance), giảm XP (`max(0.65, 1 - 0.10*(N-1))`) và Vàng quái thường (`0.8x` khi tổ đội `>= 2`), nâng giá `Balo T1` (`250G -> 380G`) và vũ khí T2 Mira (`90/92G -> 160G`).
    - **9 Bản Vá Đồng Bộ Multiplayer:** Cô lập đòn đánh Guest bằng `RemoteAttackerOverride` + `damage_ack` (giữ nguyên level-up Host và chặn hút máu/overdrive Host), đồng bộ đạn/AoE hazard (`enemyProjectiles`, `hazards`) + đòn trực diện (`enemy_direct_strike`), broadcast toàn phòng (`ROOM_WIDE_PACKET_TYPES` & WebRTC relay), khóa nhảy cóc Portal/Thánh Điện + `_isSameWorldInstance`, đồng bộ hiển thị Clone/Drone/Turret đồng đội, bảo toàn trạng thái Host Migration (`wsIntent`, `homeX/homeY/atk/def`, camp respawn), khóa aggro `1.2s`, và mở bảng chọn máy chủ chỉ-đọc cho Khách.
  - **Tái Thiết Kế Thế Giới 10 Bản Đồ Tuyến Tính, 8 Cổng Niêm Phong, Thánh Điện & 10 NPC Vùng (`PIXTEL v3.9.5-redesign` → `v4.0`):**
    - Bao kín `town` bằng tường đá kèm **Ngoại Vi Rừng Khởi Nguyên** (6 `null_slime` Lv 1 + 2 `iron_vein`), **8 cổng niêm phong leo thang** (`town_to_meadow` Lv 2 .. `ice_cave_to_ruins` Lv 17, không nhảy cóc), **Cổng Thánh Điện Quảng Trường** `town_to_dungeon` (`Lv >= 10, ATK+MAG >= 75, DEF >= 35, MaxHP >= 480`) dẫn vào **5 phòng thử thách `dungeon_sanctum`** (*Bí Cảnh Đền Thờ Vô Sắc*, hỗ trợ Tier `1/2/3`), Anti-Snowball Boss 1–3 + Soft Gear Sync + trần 18% MaxHP, **10 NPC Chuyên Trách Vùng** (`Veyra`..`Orin`), và đại tu font tiếng Việt `Be Vietnam Pro` SIL OFL + chỉnh cỡ chữ `Nhỏ/Vừa/Lớn`.
  - **PIXTEL v4.0 (Wave 4) — Đại Tu UI/HUD 16-Bit (9 Khu Vực), Thanh Máu Tiếng Việt & 27 Quái/Boss Khung Xương Phân Cấp:**
    - **Hệ Thống Pixel UI Primitives & 9 Khu Vực UI/HUD (`src/ui/pixelUiKit.{ts,css}`, `hudPreGameRedesign.css`, `modalsRedesign.css`):** Đồng bộ khung đôi vát góc 9-slice + móc góc `.rune-clasp`, rãnh `.pixel-inset`, phím cơ `.pixel-keycap`, icon SVG `12×12` `crispEdges`, tab sách `.pixel-book-tab`, ô chứa phẩm chất `.item-well` (`tier-1..5`), và thanh cuộn tối `.pixel-scrollbar` (xóa hoàn toàn scrollbar trắng mặc định & `backdrop-filter`) cho Đăng Nhập (`Bước 1/3`), Chọn Class (`Bước 3/3`), RPG Status Plate, Banner Tân Thủ, Action Dock, Prism Compass Minimap, Sổ Nhiệm Vụ `[J]`, Hội Thoại JRPG Elian và Shop Mira; đạt **`0px` chồng lấn** trên PC `1440×900`, Mobile Landscape `844×390` và Portrait `390×844` kèm mục tiêu chạm `>= 44×44px` và gate `pointer: coarse` trong `MobileTouchUI.ts` để giữ thanh skill PC trên laptop màn hình cảm ứng.
    - **Khóa Tràn Chữ Thanh Máu & Font Tiếng Việt `font.js`:** Bảo toàn nguyên màu sắc/hiệu ứng bevel của thanh máu, khóa `box-sizing: border-box` + `tabular-nums` + `compactBossTitle(..., 36)` + thay thế `{PLAYER_NAME}` ở tab Phim Cốt Truyện, và mở rộng `MINI`/`BIG` trong `src/vfx/pixelfx/core/font.js` + `src/game.ts` vẽ đủ dấu tiếng Việt NFC/NFD (`Đ`, `Ư`, `Ơ`, `Ấ`, `Ể`, `Ữ`, `Ộ`, `"GỤC"`, `"THỰC THỂ XÓA SẮC"`, `"GIÁP NHIỄU TRẮNG"`).
    - **Wave 4 — 19 Quái & 8 Boss Khung Xương Phân Cấp (`SkeletonRig`):** Tái thiết kế toàn bộ `19` loài quái/tinh anh (`mobRigDefs.ts`) và `8` Boss gồm `4` Boss chính + `4` Expansion Boss (`boss_beach_warden`, `boss_marsh_blight`, `boss_volcano_null`, `boss_ice_cave_null`) bỏ hoàn toàn alias (`bossRigDefs.ts`), nướng vào `src/assets/codixel-enemies.{png,json}` (`860×2382`, `370` legacy `frames` + `280` `rigFrames`, `27` `rigMonsters`) với 4 hướng thật & hoạt ảnh 3 nhịp `:windup` → `:atk` → `:recover` tắt ép cao su khi phát rig, giữ nguyên 100% `ENEMIES[id].radius`.
  - **PIXTEL v3.9.5 — Full Game Stabilization (BUG 01–16) & PC / Mobile / Co-op QA:**
    - **Expansion Maps, Boss Lock & Loot (`BUG 01, 02, 12`):** Tách 4 ID Boss riêng (`boss_marsh_blight`, `boss_beach_warden`, `boss_ice_cave_null`, `boss_volcano_null`) kèm `bossArenas` theo từng map (`getBossArenaForMap()`), `defeatedBossIds` độc lập theo map, `MAP_ENEMY_DROP_TABLES` phủ đủ 10 map (`public/data/map-drops.json`), đồng bộ `#hud-biome` & `_drawMinimap()` theo Expansion Map và tháo vòng lặp lồng `TRIAL_SHRINES`.
    - **Cross-Device Co-op & Gateway Resilience (`BUG 04, 09, 11, 13`):** Đồng bộ `mapId` trong `PlayerNetSnapshot` + `welcome`/`player_state`/`world_state` (`_syncCoopGuestMap()` tự chuyển map cho Guest giữ nguyên hành trang/chỉ số), cho phép reconnect Gateway tiếp quản phiên cũ (`4001` session takeover), đồng bộ đủ 31 `HeroAttackKind`, và sửa animation di chuyển/xoay hướng 4 chiều/reset chạm khi mở modal/double-tap guard/nút cứu đồng đội `[F]` trên Mobile.
    - **UI/UX PC & Mobile + Mailbox + Combat + Admin (`BUG 03, 05, 06, 07, 08, 10, 14, 15, 16`):** Sửa sập chiều cao Forge `#forge-content` trên mobile, thu gọn Chat mặc định + hotkey `Enter` + input `16px` + `visualViewport`, đạt `0px` chồng lấn HUD trên `960×540`..`390×844` + hướng dẫn chạm riêng, tự mở khóa BGM trên thao tác chạm/chuột, đồng bộ flush save `"pending"` trước khi nhận quà Mailbox, bù `+6` Stamina N3 & `hitStyle: "heavy"` cho chiêu tầm xa, sửa Shop 1-tap không bị Tooltip che & đồng bộ `/api/items/overrides`, tối ưu Admin Mobile & mở đủ 151 item gửi quà, và bảo vệ rơi thưởng Quest vào Rương Cá Nhân khi túi đầy.
  - **PIXTEL v3.9.4 — Cloud Supabase Realtime Chat & Presence (`pixtel-api` v3 + `public.chat_messages`):**
    - Bổ sung bảng `public.chat_messages` (`supabase/migrations/20261204093000_cloud_chat_messages.sql`) bật RLS + chặn người bị block + xuất bản `supabase_realtime`, cùng cặp API `GET /api/chat/history` & `POST /api/chat/send` trên cả `pixtel-api` (deploy v3 live) và `server/coopServer.ts`.
    - Nâng cấp `GameGatewayClient` (`src/net/gameGatewayClient.ts`) chạy song song **Cloud Gateway Mode** (Supabase Realtime `postgres_changes` + `broadcast` + `presence` kèm HTTP polling fallback 6s và lọc thô tục/chống spam 1s & 5s kênh Thế Giới/`X-Session-Lease`) khi không có Dedicated WebSocket, tự động kết nối ngay trong `HomeScreen.ts` sau khi đăng nhập và cập nhật trạng thái chính xác trong `ChatPanel.ts`.
  - **PIXTEL v4.1.0 & v3.9.3 — Cloud Supabase Auth (`pixtel-api` v4 Edge Function), Username/Email Login, Password Recovery & Session Leases:**
    - Đã áp dụng đồng bộ tất cả migrations (`20261204010000_mailbox_and_admin_system`, `20261204020000_github_super_admin_oauth`, `20261204030000_oauth_profile_trigger_compat`, `20261204083000_account_session_leases`) lên Supabase project `PixTel Database` (`evdjkyqvohdisonvhfmv`, 18/18 bảng `public.*` bật RLS sạch).
    - Deploy sống **Supabase Edge Function `pixtel-api` v4** (`supabase/functions/pixtel-api/index.ts`, `verify_jwt = false`) cập nhật CORS allowlist cho `https://pixtel.pages.dev`, preview `https://*.pixtel.pages.dev`, `https://pixtel.gitlab.io` và `https://pixtel.codeberg.page`, và tự động fallback `API_BASE` → `${VITE_SUPABASE_URL}/functions/v1/pixtel-api` trong `src/config/api.ts`, giữ nguyên runtime Backend URL override cho Admin (`getDedicatedServerApiBase` / `hasDedicatedServerApi`) và `isGatewayWsConfigured()` cho chế độ Cloud-only trên Static Pages.
    - Hỗ trợ đầy đủ đăng ký bắt buộc **Username + Password + Email khôi phục** (`/api/auth/precheck` + `identities: []`), đăng nhập **Username hoặc Email** (`/api/auth/login`), Quên/Đặt lại mật khẩu (`/api/auth/forgot-password` + `PASSWORD_RECOVERY`), `localStorage` persistence + làm mới token 60s, `X-Session-Lease` fencing chống đăng nhập trùng (`409 SESSION_SUPERSEDED` + `session_kicked`), và nâng cấp Guest save lên Cloud Account (`promoteGuestToAccount`).
  - **PIXTEL v4.1.0 & v3.9.1 — Super Admin OAuth2 (`GitLab` / `Forgejo`) & Cross-Device Sessions:**
    - Chuyển đổi hệ thống xác thực Super Admin (`server/superAdminAuth.ts`, `server/coopServer.ts`, `/admin.html`) từ GitHub OAuth sang **OAuth2 độc lập (`ADMIN_OAUTH_PROVIDER=gitlab|forgejo`)** đối chiếu **Numeric User ID** bất biến (mặc định 3 tài khoản: `152249507`, `353653686`, `78089650`, tùy biến qua `ADMIN_SUPER_ADMIN_WHITELIST`) và tương thích backward-compatible với schema DB hiện tại.
    - Hỗ trợ luồng xác nhận tường minh khi username đổi (`/api/admin/auth/confirm-username`), phiên độc lập đa thiết bị lưu SHA-256 hash trong `public.admin_sessions` (RLS chỉ cấp cho `service_role`), tab **Super Admins & Sessions** trên `/admin.html`, và ghi đầy đủ Audit Log (`admin_oauth_*`).
  - **PIXTEL v3.9 — Phase A (Mailbox & Reward System), Phase B (Admin Dashboard & RBAC), Phase C (Optimization, Security, BGM & QA):**
    - **Mailbox & Reward Delivery (`[L]`):** Hòm thư server-authoritative hỗ trợ thư Hệ Thống, Admin, Phần Thưởng, Sự Kiện, Gift Code, Điểm Danh và Khôi Phục; lưu giữ 14 ngày / tối đa 200 thư; nhận từng món, Nhận & Xóa, Nhận Tất Cả và Xóa thư đã đọc; bảo toàn 100% vật phẩm khi túi đầy (`partial_inventory_full`), giao dịch nguyên tử PostgreSQL `claim_mailbox_reward_tx`, chống dupe bằng `Idempotency-Key` + mutex, đẩy thông báo realtime qua Gateway (`gateway_mail_notify`) và ghi lịch sử nhận thưởng.
    - **Admin Dashboard (`/admin.html`):** Giao diện quản trị Dark Mode tách riêng bundle (`admin-app`), phân quyền RBAC hoàn toàn phía máy chủ (`Super Admin` / `Admin` / `Moderator`), quản lý người chơi (tìm kiếm tên/ID, xem chỉ số/tiến trình/túi đồ/vàng, Ban tạm/vĩnh viễn + kick online tức thì, Unban, Mute, đổi quyền), quản lý vật phẩm & tra cứu người sở hữu/lịch sử biến động, gửi quà Mailbox đơn lẻ/nhóm/online/toàn server, quản lý phiên đa thiết bị, giám sát dịch vụ/DB/shard/anomaly, và Audit Log bất biến.
    - **Optimization, Security & Audio/Visual QA:** Tối ưu cache DOM trên HUD, WebSocket ping/pong heartbeat 30s chống zombie socket leak, rate limiting theo IP/User, HTTP security headers, phát hiện save anomaly, đo hiệu năng `[F3]` (`PerfMonitor` — benchmark 300 frame đạt trung bình `0.46ms`), và bộ phát nhạc nền 16-bit BGM cho toàn bộ 10 map + Boss với thanh trượt SFX/BGM độc lập trong `[ESC]`.
  - **Phase 6 — Bách Khoa Toàn Thư `/wiki` (`8/8` HOÀN TẤT):**
    - Responsive `/wiki/` SPA hỗ trợ tìm kiếm không dấu toàn văn (`/` / `Ctrl+K`), nút `🛡 Ẩn Spoiler: BẬT`, PWA offline fallback, sinh dữ liệu tự động từ mã nguồn (`scripts/buildWikiData.ts`, `scripts/buildWikiSeo.ts`, `public/data/wiki-catalog.json`, `public/sitemap.xml`, `public/robots.txt`), 6 Cẩm Nang tiếng Việt + bộ render chống XSS (`docs/wiki-guides/*.md`, `src/wiki/markdownRenderer.ts`), API Live công khai (`GET /api/leaderboard`, `GET /api/events/active`, `GET /api/giftcodes/public`) và deep-links ngữ cảnh trong game.
  - **Phase 7 — LiveOps: Hòm Thư, Điểm Danh 7 Ngày `UTC+7`, Sự Kiện Live & Gift Code (HOÀN TẤT `10/10`):**
    - Hòm Thư an toàn túi đầy `40..80` ô (`/api/mail/*` & `/api/mailbox*`), Điểm Danh 7 Ngày theo đồng hồ máy chủ `Asia/Ho_Chi_Minh` (`UTC+7`) kèm Điểm danh bù (`[O]`), Sự Kiện Live & Cửa Hàng Sự Kiện (`ev_chroma_festival_2026`, đếm tiến độ server-authoritative, `[N]`), Gift Code rate-limited + quản trị hàng loạt (`/logs`, `/export.csv`).
  - **Phase Đồ Họa (PA 1 · 5 Stacked PRs `gfx/01-npcs` → `gfx/05-mines-env`):**
    - Hoàn thiện `docs/ART_STYLE.md`, `docs/CREDITS.md` & ảnh Before/After ở `docs/media/graphics-baseline/` & `docs/media/graphics-after/`, nâng cấp đồng bộ 2.5D PA 1 cho NPC, Chests, Waypoints/Totems (10 map), Đĩa Portal 2.5D, Mỏ khoáng, Bia ký, Bệ Thử Thách, Đài Class, Notice Board `[F]` & Tượng Guardian.
  - **PIXTEL v3.8 — Nhịp Chiến Đấu & Khắc Chế Spam LMB:**
    - Một nhóm tinh anh/Boss có ngưỡng áp lực đòn thường, báo trước phản đòn rồi để lộ điểm yếu; Tụ Lực, kỹ năng vũ khí `[E]` hoặc phản ứng nguyên tố có thể ngắt nhịp và mở cơ hội dồn sát thương.
    - Đòn LMB thường không còn hoàn Stamina theo từng hit; finisher vẫn có thưởng, trong khi Tụ Lực và Dash có chi phí/hồi Stamina rõ ràng. Guard và Trụ Eraser Phase 3 yêu cầu nhịp/Nguyên tố phù hợp; Void Gatekeeper hỗ trợ cường hóa đồng minh gần đó.
    - Đồng bộ marker phản đòn và kiểu hit giữa các máy Co-op bằng trường runtime/packet tùy chọn; không đổi schema item, enemy definition hay save.
  - **Phase 1 — Supabase Auth, Cloud Save & nền tảng triển khai (đã áp dụng migration trên Supabase, chưa nghiệm thu đầy đủ):**
    - Thay luồng tài khoản tự host bằng Supabase Auth email; profile có username duy nhất, guest/offline vẫn dùng được và save local cũ được người chơi chủ động nhập.
    - Thêm SaveDataV3, cloud-save repository adapter, version check, idempotency, giới hạn 64 KB, migration SQL và RLS; client chỉ đọc dữ liệu của chính mình, ghi save qua server.
    - Mở rộng Node server thành REST + WebSocket, có health/status, giới hạn tài nguyên, reconnect/graceful shutdown và cleanup idempotency; cấu hình Render, Pages, keepalive, secret scan và backup age mã hóa.
    - Đã kết nối project Supabase `PixTel Database`, áp dụng migration profile/cloud-save, social/moderation và quyền đọc backend; secret key có thể đọc profile, anon client bị RLS chặn. Chưa chạy pgTAP RLS suite trên Supabase; đã xác nhận hai quyền qua REST. Chưa cấu hình Render; Supabase CLI/Docker không có trong môi trường hiện tại.
  - **Phase 2 — Gateway & Chat (đang triển khai, chưa nghiệm thu):**
    - Có 5 shard tên riêng, tối đa 50 người/shard; sau đăng nhập, người chơi chọn shard rồi mới đến chọn Class/bắt đầu. Danh sách server hiển thị online/capacity và tự làm mới mỗi 15 giây.
    - Đã thêm protocol version, xác thực access token khi vào Gateway, presence theo server/map/instance, chat Thế Giới/Khu Vực/Thì Thầm, lọc nội dung cơ bản và reconnect có jitter.
    - Chat panel hiện trong gameplay cả khi Guest/offline; public channels cần tài khoản + Gateway, còn chat Tổ Đội khả dụng qua phòng Co-op. Gửi khi chưa kết nối được báo lý do.
    - Đã bổ sung danh sách bạn bè/chặn, report có rate-limit và mute có thời hạn; kênh chat Bang Hội (`guild`) thời gian thực đã hoạt động đầy đủ qua `GuildChatRouter` của Phase 3. Migration social/RLS và dịch vụ Render/Supabase vẫn cần nghiệm thu thật.
  - **Phase 3 — Giao Dịch Escrow 2 Chiều & Bang Hội Toàn Diện (HOÀN TẤT `10/10`):**
    - **Giao dịch Escrow Server-Authoritative (`src/systems/tradeRules.ts`, `server/tradeService.ts`, `src/net/tradeClient.ts`):** Kiến trúc escrow chống nhân bản & chống mất đồ (`trade_sessions`, `trade_escrow_holdings`, `trade_idempotency_keys`, `trade_audit_logs`), khóa phiên bản `offerRevision` (đối phương sửa đề nghị lập tức gỡ khóa + cảnh báo), kiểm tra điều kiện (`Level >= 3`, tài khoản thật không phải Guest/bị chặn, cùng `serverId`/`mapId`/`instanceId`, khoảng cách `<= 96px`, không chiến đấu / không gục / không dính Boss lock, giữ tối thiểu 1 vũ khí đúng Class và đủ ô túi `40..80`), ân hạn rớt mạng `30s` + tự động hoàn trả kho tạm khi server khởi động lại (`recoverIncompleteTrades()`), và đồng bộ save tức thì qua `SaveSystem.applyAuthoritativeSave()` (`0` lỗi `409 Conflict`).
    - **Bang Hội, Phân Quyền 4 Cấp, Kho Bang, Nhiệm Vụ Tuần UTC+7, BXH & Chat Bang (`src/data/guildConfig.ts`, `server/guildService.ts`, `server/guildVaultAndMissions.ts`, `src/net/guildClient.ts`):** Tạo bang (`Level >= 10`, `5,000G`, tên/tag `[TAG]` duy nhất), 3 chế độ gia nhập (`open`/`approval`/`invite_only`), 4 vai trò (`leader`/`officer`/`veteran`/`member`) có ma trận phân quyền chặt chẽ, cấp bang `1..10` (`20..50` thành viên + buff XP/Vàng), Kho Bang dùng chung (`guild_vault_items` + hạn mức rút vật phẩm/vàng mỗi ngày theo vai trò + chống đua tranh đồng thời), 3 Nhiệm Vụ Tuần xoay vòng theo tuần ISO `Asia/Ho_Chi_Minh` (`UTC+7`) tự cộng tiến độ từ hạ quái/Boss/khai khoáng/góp kho, BXH Bang Hội (`GET /api/guilds/rankings`), bảng tên `[TAG]` trên đầu nhân vật và kênh chat Bang Hội cô lập tuyệt đối giữa các bang.
    - **Giao Diện 16-Bit Pixel-Art & Tách Phím `[G]` / `[K]` (`src/ui/TradeModal.ts`, `src/ui/GuildModal.ts`, `src/ui/tradeGuildController.ts`):** Lazy-load chunk riêng (`86.55 kB`), hỗ trợ cảm ứng & màn hình ngang di động (`480×270+`), soi chi tiết đầy đủ trang bị đối phương (`+enhance`, nguyên tố, `bonusStats`), tách phím `[G]` mở Bang Hội (`G·BANG`) và chuyển Rương Gacha sang `[K]` (`K·GACHA`, vẫn giữ `[F]` tại `GACHA ALTAR`), mời giao dịch bằng `[F]` cạnh người chơi gần đó, nút `🤝` trong Chat hoặc lệnh `/trade <username>`.
  - **Phase 4 — MapRegistry, Map × Nguồn Loot, Server Pity, Drop Export & Save Migration (HOÀN TẤT `15/15`):**
    - Đã hoàn thiện catalog **10 map** (`town` safeZone + 8 combat maps `meadow`, `beach`, `quartz`, `marsh`, `amber`, `volcano`, `ruins`, `ice_cave` + `dungeon_sanctum`), portal 2 chiều có kiểm tra `minLevel`/`recommendedLevel`/niêm phong, terrain generator/palette/renderer cho expansion maps, bản đồ `[M]` có discovery + fast travel + khóa phong ấn Boss, và Gateway v2 chia instance (`<= 20` người/instance), cô lập presence/chat Khu Vực/loot theo instance.
    - Đã hoàn tất ma trận **10×4 `MAP_SOURCE_LOOT_MATRIX`** (`95` bảng nguồn quái/boss/rương/mỏ, `0` ô trống), đồ độc quyền theo map, điều kiện (`minPlayerLevel`, `firstClearOnly`, `requiresRestoredBiome`, `preferredClassBonus`), `qualityWeights`, công thức `luck` `[0..1]`, soft+hard `pity` bền qua reconnect phía server (`POST /api/loot/roll`, `GET /api/loot/pity`, WS `loot_roll_request`/`loot_awarded`, SQL migration + `18` pgTAP RLS assertions).
    - Đã nâng cấp `scripts/exportMapDrops.ts` xuất `public/data/map-drops.json` + `public/data/map-drops.csv` (`95` bảng, `1140` dòng, `130` item duy nhất, `0` lỗi) kèm tài liệu cân bằng `docs/BALANCE.md` (Tier 0–6).
    - Đã hoàn thiện `migrateSaveData()` idempotent 100%, backup không ghi đè & `rollbackMigration()` kèm 6 bộ save mẫu (`fresh_starter`, `midgame_adventurer`, `endgame_veteran`, `full_bag_hoarder` 40/80, `dangerous_map_stranded`, `corrupted_partial_save`) và bộ test hợp nhất `tests/phase4Tests.ts`.
  - **PIXTEL v3.7 — Thử Thách Chơi Đơn, Nhật Ký Vui Nhộn, Cá Nhân Hóa & Cứu Đồng Đội:**
    - Thêm 3 Bệ Thử Thách 35–45 giây (sống sót trong vòng co hẹp không trúng đòn, hạ quái, kích hoạt phản ứng) và một thử thách Boss hậu kỳ; phần thưởng chỉ nhận một lần, thất bại không mất vật phẩm cốt lõi.
    - Thêm mục tiêu nhỏ theo tiến trình, ghi chép dí dỏm mở khóa theo sự kiện, danh hiệu/hào quang chọn được và lưu mở rộng tương thích ngược qua `progression` tùy chọn.
    - Co-op thêm trạng thái gục 20 giây, yêu cầu cứu ở gần do host xác thực, hồi sinh 35% HP và cooldown 60 giây/người cứu; HUD chỉ rõ đồng đội cần cứu.
  - **PIXTEL v3.5 — Dẫn Đường Nhiệm Vụ & Cân Bằng Co-op:**
    - Tự nhận nhiệm vụ chính đầu tiên và tự mở nhiệm vụ kế tiếp sau khi trả nhiệm vụ trước; HUD hiển thị la bàn hướng, tên mục tiêu, khoảng cách và mở bản đồ thế giới khi nhấn.
    - Quái tăng HP/ATK/DEF theo biome, Boss có thêm độ bền; sát thương giảm dần khi người chơi vượt cấp quái để hạn chế gánh đội bằng chênh lệch cấp.
    - Host Co-op lấy cấp người đánh từ trạng thái người chơi đã đồng bộ và kiểm tra định danh người gửi thay vì tin trường cấp trong hit-packet.
  - **PIXTEL v3.6 — Bảo Vệ Save Guest & Điều Hướng Co-op:**
    - Guest chỉ lưu tiến trình tạm trong `sessionStorage`/RAM, không đọc/ghi save Guest cũ ở `localStorage`; tài khoản dùng key `pixtel_save_<normalized_username>` và tự di trú save tài khoản cũ theo cách không phá hủy.
    - Thêm `sanitizeSaveData()` kiểm tra class, item/equipment, quest, chỉ số, túi đồ, stats và các danh sách mở khóa; giới hạn giá trị bất thường trước khi đưa vào gameplay.
    - Username đăng ký được giới hạn đồng bộ 3–20 ký tự; HUD hiện tài khoản hoặc nhãn `GUEST · KHÔNG LƯU VĨNH VIỄN`, vô hiệu nút lưu thủ công ở Guest.
    - Co-op có ping nhanh `[T]` và chỉ hướng đồng đội nằm ngoài vùng nhìn; giữ nguyên renderer pixel-art 480×270, smoothing tắt, các hệ reaction/paper-doll/VFX/object pool và giới hạn `dt` sẵn có.
  - **PIXTEL v3.4 — Tài Khoản Riêng Tư, Hiến Tế Rèn RNG & Bước Chân Êm Hơn:**
    - **Đăng ký / đăng nhập người chơi (`server/accountAuth.ts`, `server/coopServer.ts`, `src/net/accountClient.ts`):** Username 3–20 ký tự không phân biệt hoa/thường và duy nhất trên máy chủ; mật khẩu 10–128 ký tự được băm `scrypt` với salt riêng, không lưu hoặc trả lại dạng rõ; token phiên ngẫu nhiên 256-bit hết hạn sau 12 giờ, có thể thu hồi, giới hạn thử đăng nhập và kiểm tra HTTPS/CORS.
    - **Riêng tư tiến trình & title screen:** Thêm giao diện đăng ký/đăng nhập/đăng xuất nhưng vẫn cho phép chơi Khách; token chỉ ở `sessionStorage`; Save và mở khóa bí mật được namespace theo username, không trộn lẫn với Save Khách hoặc tài khoản khác. Tệp tài khoản máy chủ mặc định `.data/accounts.json` bị git-ignore, thư mục `0700`, tệp `0600`; dữ liệu hiện lưu cục bộ theo trình duyệt, chưa phải cloud save.
    - **Âm thanh bước chân:** Giảm gain đi bộ/chạy từ `0.26/0.34` xuống `0.11/0.16`, lọc noise meadow/nước mềm hơn, giãn nhịp local lên `390/285 ms` và Co-op lên `300 ms` để giảm tiếng xào xạt lặp dày.
    - **Lò Rèn Vận Mệnh:** Thêm tab hiến tế đúng 3 trang bị trong túi + `150G`; phẩm chất nhận được cao hơn phẩm chất trung bình của 3 món, hiển thị tỉ lệ RNG trước khi rèn và có cơ hội nhận dòng phụ ngẫu nhiên. Trang bị Độc Lạ, Bí Ẩn/Theo Mùa và đồ đang mặc không thể bị chọn làm nguyên liệu.
  - **PIXTEL v3.3 — Hệ Thống Âm Thanh Hiệu Ứng (SFX) Lai Retro 16-Bit JRPG Tối Ưu Mobile, Co-op & Offline PWA:**
    - **Pipeline chuẩn hóa âm thanh (`scripts/convert_sfx.py`, `npm run sfx`):** Xử lý nguồn `.wav/.ogg/.mp3` từ `raw_sfx/` (kèm `--seed-cc0` tự tổng hợp 16 clip CC0 sạch bản quyền khi thư mục trống) sang `public/sfx/` theo chuẩn Retro 16-bit (`22050 Hz`, `Mono`, chuẩn hóa đỉnh `-3.0 dBFS`), xuất đồng thời `.ogg` (`105.8 KB` cho Chrome/Android) & `.mp3` (`57.6 KB` `64kbps` cho Safari iOS PWA) cùng `public/sfx/manifest.json`.
    - **Bộ máy âm thanh lai (`src/audio/chiptuneSynth.ts`):** Kết hợp tổng hợp Web Audio API độ trễ `0 ms` (đòn đánh/tụ lực/tuyệt kỹ `[Q]` riêng cho 4 Class, 41 kỹ năng vũ khí `[E]`, toàn bộ 9 nguyên tố & 28+1 phản ứng nguyên tố, giọng bíp máy chữ riêng từng NPC/Boss/Class, âm thanh Lò Rèn/Đổi Mệnh/Khảm Sắc/Kiểm tra vật phẩm) với bộ nạp `AudioBuffer` bất đồng bộ (tự động fallback tức thì sang Web Audio API nếu file thiếu/chưa nạp, tự thử chéo `.ogg` ↔ `.mp3`, tự mở khóa `AudioContext` cảm ứng iOS/Android, giới hạn đa âm di động & dùng chung bộ đệm nhiễu LFSR `0 GC`).
    - **Âm thanh không gian 2D Co-op (`playSpatialSfx` + `src/net/coopClient.ts`) & Lưu cấu hình (`localStorage`):** Tự động suy giảm âm lượng, lọc thông thấp theo khoảng cách và đảo kênh trái/phải (`StereoPannerNode`) khi đồng đội tung chiêu, lướt, bước chạy, kích nổ phản ứng, mở trụ hoặc phát tín hiệu tập hợp; thêm thanh trượt âm lượng `0–100%` trong `[ESC]` đồng bộ với nút `SFX`/`MUTE` trên HUD qua `pixtel_audio_settings_v1` và pre-cache toàn bộ `/sfx/*` trong `public/sw.js`.
  - **PIXTEL v3.2.6 — Đại Tu Bố Cục HUD `0 px²` Chồng Chéo, Tương Phản 16-Bit, `[F11]` / `[V]`, Bộ Lọc Tên Sạch & Luồng FTUE:** Tách cột trái `.hud-left-stack` (xếp gọn Hero Panel, Party Box, Tutorial Banner sang mép trái không bao giờ che trung tâm), neo `#toast-stack` mảnh sát mép trên (tối đa `2` toast, tự gộp trùng, `2.5s`), đồng bộ `currentBiome` khi hồi sinh/dịch chuyển dập tắt bắn kép toast, nâng tương phản `.hud-meta-row` / `Bia Ký 0/8` / `✊ TAY KHÔNG` / biển hiệu thế giới có viền sáng + glyph `[` `]`, sửa sạch thanh đáy (`58×56px`, `.key-cap` nền đặc xóa lỗi `LMB...`, `SPACE`, `0 CHÌA`, `CẦN VK`), gom Toolbar 2 hàng chuẩn, thêm `⛶ F11` + Thu gọn HUD chiến đấu `👁 HUD [V]`, bộ lọc `sanitizePlayerName` (`"Lữ Khách"`) tự dọn sạch `localStorage`/Save cũ, và đặt sẵn Vũ Khí Khởi Đầu vào `STARTER STASH [F]` kèm nút **`⚡ LẤY & TRANG BỊ NGAY`**.
  - **Web / Mobile PWA & Triển khai GitHub Pages:** Tự động test (`npm test`), build & deploy qua GitHub Actions lên `https://trunglegit.github.io/PixTel/`, kèm `manifest.webmanifest`, `sw.js`, `icon.svg`, chế độ màn hình ngang fullscreen, font Pixelify Sans tiếng Việt tự lưu trữ cục bộ (không phụ thuộc CDN).
  - **Giai đoạn 1 — Mobile Twin-Stick & Smart Auto-Aim:** Cần xoay Analog đa điểm (đẩy sát viền tự động Chạy Nhanh + nút khóa Sprint), cụm phím chiến đấu bên phải (`⚔ ĐÁNH / GIỮ TỤ LỰC` phát sáng vàng ở khung Just-Charge, `💨 LƯỚT`, `✦ [E]`, `🔥 [Q]`, `🖐 [F]`), Tự Ngắm Mục Tiêu Thông Minh (ưu tiên Trụ Đấu Trường -> Boss/Quái -> Mỏ quặng) hoặc kéo 360°, chạm xem chi tiết trang bị (Tap-to-Inspect).
  - **Giai đoạn 2 — Multiplayer Co-op 2–4 Người (`[P]` / Mã Phòng 6 Ký Tự):** Kiến trúc mạng kép hỗ trợ cả **Online WebRTC P2P (`PeerJS`)** chạy trực tiếp trên GitHub Pages / 4G điện thoại và **Dedicated WebSocket Room Server (`server/coopServer.ts`, `npm run server`)**; đồng bộ Paper-Doll 5 ô thời gian thực (kiểm tra đúng Class), kích nổ **Phản Ứng Nguyên Tố Kép 9 Hệ** chéo giữa các người chơi, chia sẻ mở khóa Trụ Sắc Màu / Trụ Đấu Trường Eraser, ưu tiên Aggro cho Khiên `Prism Knight`, và **100% XP + Instanced Loot** riêng cho từng thành viên.
  - **PIXTEL v3.0–v3.2 — Kỹ Năng Theo Vũ Khí (`41` skills), 16 Trang Bị Độc Lạ (`dropOnly`), 16 Core Items & 3 Set Bonus, Rương Gacha Mùa `[G]` & 16 Cảnh Phim Cốt Truyện:**
    - **Hệ Thống Kỹ Năng Theo Vũ Khí (`41` Weapon Skills `[E]`):** Nhân vật giữ **1 Đánh Thường (`LMB` + Tụ Lực)** và **1 Tuyệt Kỹ Cố Định của Class (`[Q]`, mở khóa sẵn không còn khóa theo Phụ kiện)**; mỗi vũ khí mang **1 Kỹ Năng `[E]` riêng biệt** (tự động đổi icon pixel trên HUD, viền màu nguyên tố, hồi chiêu, tooltip, hoạt ảnh & `pixelfx` VFX ngay khi đổi vũ khí!).
    - **16 Trang Bị Độc Lạ Biến Đổi Chiêu Thức (`dropOnly: true`):** Gồm 8 Vũ Khí Độc Lạ + 8 Mũ/Giáp/Giày/Phụ Kiện kích hoạt `12` Biến Thể Chiêu Thức có ICD cân bằng (sét dây chuyền, sóng băng/chấn động khi Lướt, phản nổ dung nham, hố đen khi dùng `[Q]`, thiên thạch chí mạng, phân đôi tia `[E]`...); chỉ rơi từ quái & Boss (tuyệt đối không bán shop / không rèn / không rò rỉ random chest).
    - **Rương Gacha Theo Mùa (`[G]` + Đài `GACHA ALTAR` Thị Trấn) & 4 Chìa Khóa Quần Xã:** Gỡ sạch toàn bộ rương bãi farm & Trụ Sắc Màu, **chỉ giữ lại đúng 4 Rương Chính tại 4 Đấu Trường Boss**; bổ sung 4 Chìa Mùa (*Xuân / Đông / Hạ / Nhật Thực*) rơi tỉ lệ thấp từ quái đúng quần xã hoặc rèn tại Kael + 8 trang bị Độc Quyền Mùa cân bằng theo Tier; sân khấu mở rương 60FPS có hoạt ảnh tra chìa, rung lắc nhịp tim chiptune, hiệu ứng **"★ LẬT KÈO NÂNG PHẨM! ★"** sét xé màn hình đổi màu phẩm chất, mưa sao confetti, Quay ×1/×5, Bảo hiểm Pity 10/25 & tự quy đổi đồ trùng thành Mảnh Lăng Kính + Vàng.
    - **Quái & Boss Sắc Nét HD (`306` frame) & Cân Bằng Hardcore Grind-to-Boss:** Tăng độ phân giải & làm nét toàn bộ 19 model quái/boss kèm frame đánh **`:atk`** 4 hướng, tia cảnh báo đòn (Danger Glint), gọi bầy đàn `"!"` (`125px`), bật lùi trúng đòn, xuất hiện cổng màu; tăng mạnh HP/ATK/DEF/Giáp Trắng của quái & Boss + hồi chiêu Bình Máu `2.5s` để buộc người chơi farm bãi quái, làm nhiệm vụ & cường hóa trang bị trước khi thách đấu Boss.
- **Trọng tâm tiếp theo (Active / Next Focus Areas):**
  - Nếu cần kích hoạt thêm 5 hàm PL/pgSQL có chứa câu lệnh `DELETE` (`disband_guild_atomic`, `guild_vault_transfer_atomic`, `rollback_event_claim_atomic`, `rollback_event_shop_buy_atomic`, `cleanup_expired_*`), đẩy bằng `supabase db push` hoặc SQL Editor trực tiếp trên Supabase Dashboard.
  - Bổ sung `CLOUDFLARE_API_TOKEN` vào GitHub Repository Secrets nếu muốn GitHub Actions chủ động đẩy trực tiếp sang Cloudflare Pages ngoài cơ chế tự đồng bộ edge `_worker.js`.
  - Tiếp tục triển khai các pha mở rộng từ `docs/GAME_DESIGN.md` (Hầm Ngục Sự Kiện Theo Giờ/Vé `UTC+7` & Kinh Tế 3 Đơn Vị).

---

## Template Chuẩn (Copy khi thêm bản ghi mới)

```markdown
### [YYYY-MM-DD HH:mm] — <Tên / Author (hoặc AI)> — <Tiêu đề ngắn gọn>
- **Commit / Branch:** `<hash hoặc nhánh>`
- **Giai đoạn / Version:** `<ví dụ: PIXTEL v2.6+ / Combat Polish>`
- **Đã làm (Done):**
  - <Mô tả ngắn gọn từng thay đổi chính>
- **File chính đã sửa / thêm:** `path/to/file1.ts`, `path/to/file2.ts`
- **Kiểm tra (Verified):** `<ví dụ: npm run typecheck, npm run build, test headless / manual>`
- **Lưu ý / Handoff (Breaking changes / Đang dở):** <Nếu không có thì ghi "Không có">
- **Gợi ý bước tiếp theo (Next Steps):** <Việc nên làm tiếp cho người sau>
```

---

## Nhật Ký Cập Nhật (Newest First)

### [2026-12-07 21:50] — Antigravity (Performance Optimization Swarm) — Tối Ưu Toàn Diện Bundle, Render Pipeline, HUD/Audio & Net/Server (`PIXTEL v4.4.8+`)
- **Commit / Branch:** `perf/swarm-optimizations` (cherry-pick 4 commits `9fdaf36`, `fc48613`, `550d679`, `8b1d5e3` trên nền `a6d88ef` `v4.4.8`)
- **Giai đoạn / Version:** `PIXTEL v4.4.8+` — Bundle Splitting, Render Loop/Tile/VFX Perf, Zero-Mutation HUD/Touch & O(1) Server/Gateway Caching
- **Đã làm (Done):**
  - **1. Bundle Splitting, Lazy PeerJS & PWA Cache (`vite.config.ts`, `src/net/coopClient.ts`, `src/ui/pixelCoreKit.ts`, `public/sw.js` — `9fdaf36`):**
    - Thay import `peerjs` eager trong `CoopClient` bằng `import type` + `loadPeerConstructor()` (`await import("peerjs")`) tại `_hostOnline`, `_hostWebRtcOnly`, `_tryGuestPeerJsRace`, `_joinWebRtcOnly`, giữ nguyên cơ chế `disablePeerJs` & hủy theo `sessionEpoch`.
    - Tinh chỉnh `manualChunks` trong `vite.config.ts`: tách `vendor-supabase` (`223.26 kB`, gzip `59.06 kB`), lazy `vendor-peerjs` (`117.15 kB`, gzip `31.65 kB`), `game-account` (`27.54 kB`, gzip `7.79 kB`), và gom `src/config/` + `src/utils/` về `game-data` (`488.56 kB`); giảm `vendor` từ `317.97 kB` xuống **`5.89 kB`**, giảm `admin-app` từ `110.80 kB` xuống **`78.68 kB`**, xóa hoàn toàn cảnh báo **`Circular chunk: game-data -> admin-app -> game-data` (`1 -> 0`)**, và không còn preload `admin-app` hay `vendor-peerjs` trong `dist/index.html`.
    - Cắt tỉa **49** biến `--ui-*` chưa sử dụng khỏi `UI_ASSET_CSS_VARS` (`79 -> 30` biến, giữ nguyên file PNG trong `public/ui/`).
    - Nâng `CACHE_NAME` lên `"pixtel-pwa-v4.4-perf"` trong `public/sw.js`, bỏ pre-fetch 32 file `.ogg`/`.mp3` trong sự kiện `install` (giữ cache-first `/sfx/` theo codec sử dụng) và bổ sung cache-first cho `/assets/*` đã hash.
  - **2. Tối ưu Vòng Lặp Render, Login Backdrop, VFX Warmup & TileRenderer (`src/game.ts`, `src/ui/LoginScreen.ts`, `src/vfx/vfxManager.ts`, `src/graphics/tileRenderer.ts` — `fc48613`):**
    - `Game`: bỏ qua `_render()` trong `startLoop()` khi `!this.running || document.hidden` (vẫn bảo toàn `_update`/`tickNetwork`); tái sử dụng mảng `this._drawList` và tính `worldMouse` 1 lần/frame trong `_render()` cho `_getInteractFocusMode`.
    - `LoginScreen`: cache các lớp nền tĩnh của `paintLoginMockupScene`/`paintLoginResponsiveScene` lên offscreen canvas theo khóa `${w}x${h}:${portraitMode ? 1 : 0}`, mỗi frame chỉ blit nền + vẽ hạt/shimmer động.
    - `VfxManager.warmup()`: thu gọn danh sách `eager` đồng bộ còn 8 preset khởi đầu (`hit-cyan`, `hit-gold`, `crit-gold`, `death-poof`, `collect-burst`, `waypoint-pad`, `coin-spin`, `crystal-shard`) và chuyển phần còn lại sang hàng đợi `requestIdleCallback` (`prioritySkillPresets`), giữ nguyên `getAtlas()` on-demand.
    - `TileRenderer.drawVisibleGround()`: thay các closure cấp phát mỗi frame bằng method `_isRestoredCell`/`_isFullyRestored`/`_isBridgeOver` truy cập trực tiếp `restoredGrid`/`tiles`, kèm fast-skip Pass 2a/2b/2c/2d khi không có ô đủ điều kiện.
  - **3. Cache DOM HUD/MobileTouch & Throttle Hybrid SFX (`src/ui/HUD.ts`, `src/ui/MobileTouchUI.ts`, `src/audio/chiptuneSynth.ts` — `550d679`):**
    - `HudUI`: thêm `_el(id)` cache tham chiếu phần tử DOM (tự re-query khi detached/mock DOM, `0` lần `getElementById` ở steady-state), thêm signature guards chống ghi trùng cho `goalEl`/`statPtsBtn` `innerHTML` và các thanh HP/XP/Stamina/DamageTrail/Biome/Session/LiveOps/Perf/Dojo/Boss/Quest/Bag/Gacha/Cooldown/Hotbar/Chat/Interact/Party, và bỏ qua `_drawMinimap()` khi `!this.game.running || this.game.activeModal !== null`.
    - `MobileTouchUI`: lưu cache trạng thái trước đó cho `_checkOrientation()`, `root`, các nút tấn công/auto-aim/reload/PTT, vòng hồi chiêu `--cd-deg`/`--ult-deg`, thuốc và nút tương tác (`0` DOM/style mutation khi idle).
    - `ChiptuneSynth.preloadHybridBank()`: sắp xếp ưu tiên `step_*` -> UI/common SFX -> `boss_roar_*` và giới hạn đồng thời tối đa **3** worker, giữ nguyên chữ ký và giá trị trả về `Promise<number>`.
  - **4. Mạng Gateway O(1), Pre-Serialize Broadcast, Visibility Polling & Edge TTL Cache (`server/coopServer.ts`, `src/net/gameGatewayClient.ts`, `supabase/functions/pixtel-api/index.ts`, `supabase/functions/pixtel-api/liveRoutes.ts` — `8b1d5e3`):**
    - `coopServer.ts`: duy trì `gatewayPeerByUserId` (`Map`) O(1) đồng bộ khi join/leave/takeover; thêm `sendRaw` & `broadcastJson` serialize JSON 1 lần trước vòng lặp gửi trong `broadcastGateway`, world/area chat, `removePeerFromRoom`, `gateway_mail_notify` và Co-op room relay; thêm cache TTL `3s` cho `GET /api/items/overrides` (hủy cache khi `PATCH /api/admin/items/:id`).
    - `GameGatewayClient`: bỏ qua `pollCloudHistory(false)` khi `document.hidden`, gắn listener `visibilitychange` (dọn dẹp trong `teardownCloudTransport()`) để poll bù 1 lần khi quay lại tab, và giãn chu kỳ polling dự phòng từ `6_000 ms` lên `25_000 ms` khi `cloudChannelSubscribed` đang hoạt động (`6_000 ms` khi mất Realtime).
    - `pixtel-api` (`index.ts`, `liveRoutes.ts`): bổ sung cache TTL trong bộ nhớ cho `loadLiveShardCounts()` (`5_000 ms`), `GET /api/leaderboard` (`15_000 ms` theo `limit`), `GET /api/giftcodes/public` (`15_000 ms`, hủy khi redeem), và truy vấn `live_events` trong `GET /api/events/active` (`15_000 ms`, giữ `player_event_progress` theo từng user luôn tươi).
- **File chính đã sửa / thêm:** `vite.config.ts`, `src/net/coopClient.ts`, `src/ui/pixelCoreKit.ts`, `public/sw.js`, `src/game.ts`, `src/ui/LoginScreen.ts`, `src/vfx/vfxManager.ts`, `src/graphics/tileRenderer.ts`, `src/ui/HUD.ts`, `src/ui/MobileTouchUI.ts`, `src/audio/chiptuneSynth.ts`, `server/coopServer.ts`, `src/net/gameGatewayClient.ts`, `supabase/functions/pixtel-api/index.ts`, `supabase/functions/pixtel-api/liveRoutes.ts`, `DEV_LOG.md`, `public/data/wiki-changelog.json`, `public/sitemap.xml`, `public/robots.txt`, `.brain/`.
- **Kiểm tra (Verified):** `npm run typecheck`, `npm run build:wiki`, `npm test`, `npm run build` (`360` modules, **`0` Circular chunk**, `main` `684.74 kB`, `vendor` `5.89 kB`, `vendor-supabase` `223.26 kB`, `vendor-peerjs` `117.15 kB` lazy, `admin-app` `78.68 kB` unpreloaded), `npm run build:server` (`dist-server/coopServer.mjs`), `npx esbuild` cho `pixtel-api`, `node scripts/check-secrets.mjs`, và Project Brain `lint/digest`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có breaking change; toàn bộ API/protocol/DOM ID/save format giữ nguyên tương thích 100%.
- **Gợi ý bước tiếp theo (Next Steps):** Review & merge nhánh `perf/swarm-optimizations` vào `main` sau khi xác nhận kết quả test/build cuối cùng.

### [2026-12-07 22:25] — chu0n6-iot (Antigravity) — Tối Ưu Kiến Trúc Render Model Nhân Vật (Cached Dash Tints, Lazy-Bake LRU, 7×7 Accessory Bake, Merged Lighter) & Nét Độc Bản Chuẩn Silhouette Test Cho 5 Class (`PIXTEL v4.4.8`)
- **Commit / Branch:** `main` (nối tiếp `dce4683` `v4.4.7`, push dưới tên `chu0n6-iot`)
- **Giai đoạn / Version:** `PIXTEL v4.4.8` — Hero Model Rendering Perf Overhaul & 5-Class Distinct Silhouette / Soul Details
- **Đã làm (Done):**
  - **1. Tối ưu hiệu năng & kiến trúc bộ nhớ model nhân vật (`src/graphics/pixelfxHeroModels.ts`, `src/graphics/heroSprites.ts`, `src/graphics/pixelSprites.ts`):**
    - **Loại bỏ hoàn toàn vẽ lại `silCv` 2 lần/frame khi Dash:** Bỏ `SILHOUETTE_SCRATCH` và toàn bộ chu trình `clearRect -> drawImage -> source-in -> fillRect` chạy lặp 2 lần mỗi frame dash; thay bằng `baked.getTintedCanvas(colorHex)` cache trực tiếp từng bản tint dư ảnh (`echoPrimary`, `echoSecondary`, `silhouetteColor`, RGB glitch) theo từng key frame — tạo đúng 1 lần duy nhất rồi tái sử dụng qua `drawImage` ở mọi frame dash & Co-op/phân thân tiếp theo.
    - **Lazy-Bake + LRU Cache Cap thực thụ:** `bakeFrame()` trong `pixelfxHeroModels.ts` chỉ cấp phát `colorCanvas` & `lightCanvas` ban đầu; `whiteCanvas` (khi dính đòn) và `bleachedCanvas` (khi bị tẩy trắng) chỉ được tạo lười qua getter khi thực sự kích hoạt, kèm LRU cap **`MAX_CACHE_SIZE = 420`** (refresh độ mới khi hit, đẩy key cũ nhất khi đầy). Tương tự, `finalizeCharacter()` trong `heroSprites.ts` tạo lười `left/white/bleached` (giảm ~6× canvas khởi tạo) và `PixelSpriteAtlas.getHeroDynamic()` giới hạn LRU **`320` key**.
    - **Bake sẵn sprite `7×7` phụ kiện quay & gom pass `lighter`:** Cache sẵn offscreen canvas `7×7` cho `ring_orb`/`halo_orb`/`chip_orb` (`ACCESSORY_SPRITE_CACHE`, 1 `drawImage` thay cho vòng lặp tới 49 `fillRect`/frame); đồng thời tách `setAura` thành pha màu & pha sáng để **gom toàn bộ lớp `globalCompositeOperation = "lighter"`** (`setAura back/front light` + `baked.lightCanvas` + chi tiết phát sáng Class) vào **1 khối `save()/restore()` duy nhất** mỗi nhân vật.
    - **Tách riêng sprite 2D `buildChromaRangerFrame()` & phân biệt rõ Lv.1 (`src/graphics/heroSprites.ts`):** Viết riêng `buildChromaRangerFrame()` (băng đô lông gió, ống tên chéo lưng + choàng nửa vai, cung recurve) thay vì trỏ sang `buildBitRogueFrame`; cập nhật `drawUnarmoredNovice()` giữ nguyên phụ kiện đầu/lưng đặc trưng của cả 5 Class ngay ở Lv.1.
  - **2. Nét độc bản chuẩn Silhouette Test & chi tiết "có hồn" cho 5 Class (`src/vfx/pixelfxTypes.ts`, `src/vfx/pixelfx/core/rig.js`, `src/graphics/pixelfxHeroModels.ts`, `src/graphics/paperDoll.ts`, `src/game.ts`):**
    - **5/5 `headgear` & `backAccessory` hoàn toàn tách biệt (không trùng áo choàng/mũ trùm):**
      - **Prism Knight:** `plume_helm` + `cape` chiến binh rộng vai, **cầu vai bên cầm khiên to & góc cạnh bất đối xứng**, dáng đứng rộng/chạy nặng đầm, **5 hạt pha lê Quang Năng sáng dần trên viền khiên**, và **vệt sáng cầu vồng lướt chéo mặt khiên** mỗi `2.6s` lúc đứng yên.
      - **Chroma Mage:** `wizard_hat` rộng vành + **`chroma_halo`** (đổi từ `cape` thành vòng 3 ngọc Hỏa–Băng–Lôi xoay quỹ đạo nghiêng), **bay lơ lửng cách đất 2–3px khi chạy lẫn idle**, đầu trượng & ngọc chủ đạo đổi màu khớp nguyên tố đòn đánh kế tiếp (`MAGE_ELEMENT_CYCLE`).
      - **Bit Rogue:** `assassin_hood` + **`scarf` 2 đuôi dài bay ngang**, cúi gập nhẫn giả cầm 1 dao ngược, **hiệu ứng micro-glitch 1px + tách màu RGB 2 frame** khi idle hoặc vừa hết dash, **viền song đao bừng sáng `[Void]`** khi đòn kế được cường hóa chí mạng, và **rụng hạt pixel vuông** khi chạy.
      - **Pixel Tinker:** `tinker_goggles` + **`volt_pack` khối hộp 2 bình tụ công nghiệp + cần ăng-ten rung quét**, cầm súng 2 tay nghiêng vai, và **dây tia sét mảnh nối trực tiếp từ ba lô tới Pháo Tháp** khi đứng trong tầm Quá Tải (`<= 128px`).
      - **Chroma Ranger:** **`ranger_circlet`** (đổi từ `assassin_hood` thành mũ lệch/băng đô có chiếc lông gió phất ngược chiều) + **`quiver_cloak`** (đổi từ `cape` thành ống tên chéo lưng 3 mũi tên + choàng nửa vai), dáng đứng nghiêng hông 45° kéo nhẹ dây cung, bước chạy nhẹ & bật, kèm **dải gió xanh ngọc xoáy quanh chân** và **lông mũ sáng rực** khi đủ chuỗi Điểm Yếu / Chromatic Hunt.
- **File chính đã sửa / thêm:** `src/vfx/pixelfxTypes.ts`, `src/vfx/pixelfx/core/rig.js`, `src/graphics/pixelfxHeroModels.ts`, `src/graphics/paperDoll.ts`, `src/graphics/heroSprites.ts`, `src/graphics/pixelSprites.ts`, `src/game.ts`, `tests/heroModelPerfAndSilhouetteTests.ts` (**Suite 54**), `tests/featureTests.ts`, `DEV_LOG.md`, `public/data/wiki-changelog.json`, `.brain/`.
- **Kiểm tra (Verified):** `npm run typecheck`, `npm run build:wiki`, `npm test` (**142/142 suites PASS** gồm **Suite 53** Epic BGM & **Suite 54** Hero Model Perf/Silhouettes), `npm run build`, `npm run build:server`, `node scripts/check-secrets.mjs --strict`, và Project Brain `compact/lint/digest`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có breaking change; tất cả field nội tại mới trên `PixelfxHeroDrawOptions`/`PaperDollOptions` đều optional và getter lười giữ nguyên 100% tương thích interface `BakedPixelfxHero` / `CompiledSprite`.
- **Gợi ý bước tiếp theo (Next Steps):** Kiểm tra trực quan 5 Class ở màn hình Chọn Class, màn hình Tạo Nhân Vật và trong trận Co-op đông người để cảm nhận độ mượt dash & silhouette riêng biệt.

### [2026-12-07 22:05] — chu0n6-iot — Thêm Nhạc Nền Giao Hưởng 16-Bit Epic Cho Đầu Game & Chọn Nhân Vật + Vá Lỗi Im Lặng Pre-Game (`PIXTEL v4.4.7`)
- **Commit / Branch:** `main` (hợp nhất sạch trên nền `bf45fb9` `v4.4.6`)
- **Giai đoạn / Version:** `PIXTEL v4.4.7` — Epic 6-Layer Orchestral Title & Hero-Select BGM, Global First-Gesture Unlock & Pre-Game Loop Protection
- **Đã làm (Done):**
  - **1. Vá triệt để lỗi khiến đầu game & màn chọn nhân vật bị im lặng hoàn toàn (`src/game.ts`, `src/main.ts`):**
    - Phát hiện `game._loop` (chạy ngay khi mở trang ở trạng thái `this.running === false`) trước đây gọi `bgm.stop()` liên tục 60 lần/giây, dập tắt tức thì `bgm.setTrack("login")` và `bgm.setTrack("create")` chỉ sau 16ms.
    - Bổ sung `PRE_GAME_BGM_TRACKS` / `isPreGameBgmTrack()` để vòng lặp chính bảo toàn nhạc `login` & `create` khi chưa vào thế giới, tự phát nhạc `create` khi mở Đài Đổi Class (`activeModal === "class_select"`), và chuyển mượt về `login` khi quay ra màn hình chính từ Pause / đăng xuất thay vì cắt im lặng.
  - **2. Nâng cấp `BgmSequencer` lên bộ tổng hợp giao hưởng 16-bit 6 lớp & sáng tác 2 bản nhạc Epic 64 bước (`src/audio/bgmSequencer.ts`):**
    - Mở rộng kiến trúc phát nhạc lên 6 lớp đồng thời: **Lead song thanh detune** (kiểu kèn đồng/dàn dây SNES), **Harmony bè 3/5**, **Arpeggio đàn hạc tinh thể**, **Pad hợp âm dài**, **Bass quãng 8** và **Bộ gõ Trống trận/Timpani/Snare/Hi-Hat/Cymbal** dùng bộ đệm nhiễu cached `0 GC`, định tuyến qua bộ lọc lowpass ấm + `DynamicsCompressorNode`.
    - Sáng tác 2 bản nhạc anh hùng **64 bước** (4 trường đoạn A-A'-B-C): **`login` (*Khúc Khải Hoàn Aethel-16*, 126 BPM, Rê thứ → Fa trưởng)** cho Màn hình Đầu game / Intro / Trang chủ và **`create` (*Triệu Hồi Anh Hùng*, 132 BPM, Mi thứ → Son trưởng)** cho màn Chọn Nhân Vật & Đài Đổi Class (kèm bộ gõ trống trận tăng cường cho `boss`).
    - Bổ sung `bindGlobalAutoUnlock()` tự động mở khóa WebAudio ngay ở cú chạm, click chuột hoặc nhấn phím đầu tiên trên trang để vượt rào cản autoplay trình duyệt một cách mượt mà.
  - **3. Đồng bộ âm nhạc toàn bộ màn Pre-Game & thêm nút bật/tắt nhạc Chọn Nhân Vật (`src/ui/LoginScreen.ts`, `src/ui/HomeScreen.ts`, `src/ui/ClassSelect.ts`, `index.html`, `style.css`):**
    - Tự động khởi chạy & mở khóa nhạc epic ở `LoginScreen.show()`, `HomeScreen.show()` và cả 2 chế độ Chọn Nhân Vật / Đổi Class trong `ClassSelect.show()` + khi bấm chọn từng thẻ Class.
    - Thêm nút bật/tắt nhạc nền icon pixel **`#btn-create-audio`** đồng bộ thời gian thực trên thanh tiêu đề màn hình Chọn Nhân Vật.
- **File chính đã sửa / thêm:** `src/audio/bgmSequencer.ts`, `src/game.ts`, `src/main.ts`, `src/ui/LoginScreen.ts`, `src/ui/HomeScreen.ts`, `src/ui/ClassSelect.ts`, `index.html`, `style.css`, `tests/epicBgmTests.ts` (**Suite 53**), `tests/featureTests.ts`, `public/data/wiki-changelog.json`, `DEV_LOG.md`, `.brain/`.
- **Kiểm tra (Verified):** `npm run typecheck`, `npm test` (**141/141 feature suites PASS**, bao gồm **Suite 52** Tutorial Dojo/60FPS & **Suite 53** Epic BGM), `npm run build`, `npm run build:server`, và `npm run deploy:check` (`0` secrets, `15/15` dist artifacts PASS).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có breaking change; vẫn tương thích 100% với các cài đặt âm lượng `pixtel_bgm_settings_v1` đã lưu của người chơi và chế độ tắt tiếng `[ESC]`.
- **Gợi ý bước tiếp theo (Next Steps):** Mở thử `https://pixtel.pages.dev/` sau khi Cloudflare Pages tự deploy từ `main` để thưởng thức trực tiếp bản nhạc mở đầu & chọn nhân vật.

### [2026-12-07 21:55] — chu0n6-iot (Antigravity) — Intro & Khung Tải Sắc Nét 60FPS, Giảm Vòng Tròn Vàng Khi Diệt Quái & Bản Đồ Sân Tập Khởi Nguyên Tương Tác (`PIXTEL v4.4.6`)
- **Commit / Branch:** `main` (nối tiếp `920c9d0` `v4.4.5`, push dưới tên `chu0n6-iot`)
- **Giai đoạn / Version:** `PIXTEL v4.4.6` — Crisp 2× 60FPS Intro & Loading, Clean Kill/Skill VFX & Action-Gated Interactive Tutorial Map
- **Đã làm (Done):**
  - **1. Làm nét 2× & khóa mượt 60FPS cho Intro GBA và Màn Hình Đang Tải (`src/graphics/loginScene.ts`, `src/ui/LoadingScreen.ts`, `style.css`):**
    - **`LoginSceneRenderer` (`src/graphics/loginScene.ts`):** Nâng bộ đệm đồ họa lên **2× (`960×540`)** sắc nét; nướng sẵn một lần toàn bộ lớp nền Bayer cho Beat 1–3 (`introBeat1SkyBake`, `introBeat2SkyBake`, `introBeat2GroundBake`, `introBeat3SkyBake`) thay vì chạy ~50.000 `fillRect` mỗi khung hình; thay vòng lặp 32.400 `fillRect` của `drawBayerFlashWipe` bằng **1 lần tô `CanvasPattern` đã cache**; prewarm sẵn sprite của cả 5 Class trước khi chạy Beat 2/3; bỏ `ctx.save()/restore()` lặp lại trên từng hạt để giữ cứng 60FPS không khựng.
    - **`LoadingScreen` (`src/ui/LoadingScreen.ts`, `style.css`):** Nâng bộ đệm 2× sắc nét (`1024×572` ngang / 2× dọc); nướng sẵn cảnh tĩnh vào canvas đệm (`getStaticSceneBake`) và hào quang The Eraser (`getEraserAuraCanvas`); cache tọa độ DOM (`refreshLoadingLayoutCache`) loại bỏ toàn bộ 7 lần reflow `getBoundingClientRect()` mỗi khung hình; gỡ bỏ `transition: width 120ms steps(24, end)` gây giật cục và chuyển thanh tải sang nội suy liên tục 60FPS qua `requestAnimationFrame`.
  - **2. Hạn chế tối đa vòng tròn vàng phát ra khi dùng chiêu & diệt quái (`src/vfx/pixelfx/fx/impacts/crit-hit.js`, `src/vfx/pixelfx/fx/spawn/poof.js`, `src/vfx/pixelfx/fx/pickups/collect-burst.js`, `src/vfx/vfxManager.ts`, `src/systems/combat.ts`):**
    - Gỡ bỏ vòng `brokenRing` + `glowRing` vàng lớn khỏi `crit-hit.js` (giữ trọn starburst sắc nét, tia lửa và mảnh vỡ pixel), bỏ vòng tròn mở rộng `p.ring` ở `poof.js` và `collect-burst.js`, đồng thời giảm scale `crit-gold` (`0.52 -> 0.40`) & `collect-burst-legendary` (`0.72 -> 0.56`).
    - Trong `combat.ts`, chỉ phát sóng tròn lớn `pixtel/color-wave` khi hạ **Boss**; quái thường vẫn khôi phục màu ô đất (`colorSys.triggerWave`) nhưng thay vòng tròn bằng chùm hạt pixel sắc gọn theo màu vùng đất.
  - **3. Tạo riêng Bản Đồ Hướng Dẫn Tương Tác — Sân Tập Khởi Nguyên (`src/world/tutorialDojoMap.ts`, `src/world/worldMap.ts`, `src/data/tutorialSteps.ts`, `src/game.ts`, `src/ui/HUD.ts`, `src/ui/hudPreGameRedesign.css`, `src/main.ts`, `src/ui/ClassSelect.ts`, `src/ui/TutorialModal.ts`):**
    - Xây dựng đấu trường riêng biệt **`Sân Tập Khởi Nguyên`** (`WorldMap.createTutorialDojo()`) không dài dòng chữ nghĩa: người chơi mới tạo nhân vật tự động vào thẳng Sân Tập với **khóa hành động theo từng bước** (`isTutorialActionUnlocked`) ép bấm thực tế từng nút, kèm làm mờ các nút đang khóa và hiệu ứng nhấp nháy sáng đúng nút cần bấm (`data-tut-focus` trên cả PC và Mobile) cùng mũi tên dẫn đường trực tiếp trên mặt đất:
      1. **Di chuyển (`W A S D` / Joystick):** Đi vào vòng sáng xanh phía trước.
      2. **Đánh thường (`LMB ×3` / ⚔):** Đánh trúng Mộc Nhân 3 nhịp.
      3. **Tụ lực (`Giữ LMB` / Giữ ⚔):** Phá lớp Giáp Nhiễu Trắng của Mộc Nhân.
      4. **Lướt né (`SPACE` / 💨):** Né vòng cảnh báo đỏ khóa dưới chân.
      5. **Kỹ năng (`E` / `RMB` / Kéo nút ⚡):** Tung chiêu vào cụm 3 Mộc Nhân trong vòng mục tiêu.
      6. **Hồi máu (`[1]` / 🧪) → Hạ Slime Tập Sự → Bước vào Cổng Cầu Vồng (`[F]`):** Hoàn tất về Thị Trấn Sắc Màu với đầy máu/thuốc + thưởng **`+80 Vàng & +1 Dầu Phủ Quang Phổ`**.
    - Hỗ trợ nút **`Bỏ qua ⏭`** gọn ở thanh trên cho người chơi cũ, và nút **`⚔ VÀO SÂN TẬP KHỞI NGUYÊN`** trong Cẩm Nang `[H]` để vào tập lại bất kỳ lúc nào.
- **File chính đã sửa / thêm:** `src/graphics/loginScene.ts`, `src/ui/LoadingScreen.ts`, `style.css`, `src/vfx/pixelfx/fx/impacts/crit-hit.js`, `src/vfx/pixelfx/fx/spawn/poof.js`, `src/vfx/pixelfx/fx/pickups/collect-burst.js`, `src/vfx/vfxManager.ts`, `src/systems/combat.ts`, `src/world/tutorialDojoMap.ts`, `src/world/worldMap.ts`, `src/data/tutorialSteps.ts`, `src/game.ts`, `src/ui/HUD.ts`, `src/ui/hudPreGameRedesign.css`, `src/main.ts`, `src/ui/ClassSelect.ts`, `src/ui/TutorialModal.ts`, `tests/tutorialDojoAndPerfTests.ts` (**Suite 52**), `tests/featureTests.ts`, `DEV_LOG.md`, `public/data/wiki-changelog.json`, `.brain/`.
- **Kiểm tra (Verified):** `npm run typecheck`, `npm run build:wiki`, `npm test` (**140/140 suites PASS** gồm **Suite 51** Forge/Mobile & **Suite 52** Tutorial Dojo/60FPS), `npm run build`, `npm run build:server`, `node scripts/check-secrets.mjs --strict`, và Project Brain `compact/lint/digest`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có — bảo toàn 100% 10 bản đồ `MAP_CATALOG` / `220` vật phẩm Wiki / Save V2-V3 / Lò Rèn & Mobile HUD `v4.4.5`; người chơi cũ có thể vào tập lại Sân Tập bất cứ lúc nào từ `[H]` → `⚔ VÀO SÂN TẬP KHỞI NGUYÊN`.
- **Gợi ý bước tiếp theo (Next Steps):** Trải nghiệm trực tiếp trên điện thoại và PC các cảnh Intro GBA, màn hình Đang Tải và toàn bộ 6 bước trong Sân Tập Khởi Nguyên.

### [2026-12-07 21:45] — chu0n6-iot — Nâng Cấp Lò Rèn Trực Quan 16-Bit, Mở Rộng Layout, Icon Pixel SVG & Fix Che Màn Hình Mobile (`PIXTEL v4.4.5`)
- **Commit / Branch:** `main` (xây dựng trên nền `b5bec79` `v4.4.4`)
- **Giai đoạn / Version:** `PIXTEL v4.4.5` — Streamlined Pixel-Icon Forge Animation, Expanded Layout, Pixel SVG Icon Kit & Zero-Obstruction Mobile HUD Audit
- **Đã làm (Done):**
  - **1. Nâng cấp tinh gọn, dễ hiểu hệ thống animation & nguyên lý Lò Rèn (`src/ui/ForgeModal.ts`, `index.html`, `style.css`):**
    - Tái thiết kế sân khấu `#forge-vfx-canvas` (`240×176`): vẽ lò rèn 16-bit có lửa bập bùng, đe sắt 16-bit, **sprite pixel thật của vật phẩm đang chọn (`drawItemIcon`)**, 2 nút nguyên liệu hai bên + tinh thể xúc tác phía trên truyền tia năng lượng khi rèn, **búa thợ rèn 16-bit vung gõ 3 nhịp dứt khoát (`CHANNEL_DURATION = 0.85s`)** kèm tia lửa `pixelfx`, chớp sáng & micro-shake.
    - Thêm **thanh đo trực quan Tỉ lệ Thành công / Pity / Xúc tác (`_drawRateMeter`)** ngay đáy sân khấu (Xanh lá = tỉ lệ gốc, Vàng = `+Pity`, Xanh lam = `+15% Xúc tác`) và hiệu ứng **khiên vàng `AN TOÀN +5%`** khi rèn hụt để người chơi hiểu tức thì nguyên lý *"không vỡ đồ · hụt tích +5% Pity"* mà không cần đọc đoạn giải thích dài.
    - Rút gọn 3 tab Lò Rèn (`+1..+10`, `CHẾ TẠO`, `3→1`) theo phong cách **icon pixel trước, tối thiểu hóa chữ**: dải nguyên lý bằng chip icon (`#forge-principle-strip`), dải nâng cấp trực quan `Before → After` (`.forge-flow-strip`), chip chỉ số gọn (`.forge-stat-chips`), chip nguyên liệu có icon pixel `18×18` + `có/cần` (`.forge-mat-chip`), thẻ Chế Tạo gọn (hover vẫn hiện mô tả đầy đủ), và **bệ hiến tế 3 ô trực quan** (`.forge-sac-altar` + 3 sprite món hiến tế bay tụ vào quả cầu `?` trên canvas) cho tab Rèn `3→1`.
  - **2. Mở rộng bộ 13 Icon Pixel SVG `12×12` `crispEdges` & giảm chữ thừa toàn HUD/Touch (`src/ui/pixelUiKit.ts`, `src/ui/MobileTouchUI.ts`, `src/ui/HUD.ts`, `index.html`):**
    - Bổ sung 13 icon pixel sắc nét (`hammer`, `dice`, `flame`, `potion`, `hand`, `target`, `reload`, `mic`, `mic_off`, `crystal`, `profile`, `arrow_right`, `check`) vào `PIXEL_ICON_RECTS`.
    - Thay toàn bộ emoji Unicode (`⚔`, `💨`, `🔥`, `🧪`, `🖐`, `🎯`, `⟳`, `🎙`, `🔇`, `🪪`) trên nút cảm ứng Mobile (`MobileTouchUI.ts`), bảng Công Dụng Của Vàng (`HUD._renderGoldGuide`) và các nút Hồ Sơ (`#hud-btn-profile`, `#hud-plate-profile-btn`, `#btn-inv-open-profile`) bằng icon pixel SVG sắc nét; bỏ dòng chữ `"SẴN SÀNG"` thừa trên nút Lướt & Chiêu Mobile (chỉ hiện số giây khi đang hồi chiêu), rút gọn `NHỊP 1/3` → `1/3`, `🎯 TỰ NGẮM` → `[target] AUTO/TAY`.
  - **3. Mở rộng không gian layout PC & sửa triệt để 4 lỗi che màn hình trên điện thoại (`style.css`, `src/ui/hudPreGameRedesign.css`):**
    - Mở rộng `.modal-xl` trên máy tính lên `min(1160px, 96vw) / 92dvh`, lưới Chế Tạo tự giãn `auto-fill minmax(230px, 1fr)` và làm gọn khung HUD desktop để chừa thêm không gian chiến đấu.
    - **Sửa che màn hình Mobile Touch (`body.is-mobile-touch`):** Ẩn 5 ô chiến đấu PC bị trùng lặp với cụm nút ngón cái phải (`#slot-skill-e`, `#slot-skill-q`, `#slot-skill-lmb`, `#slot-dash`, `#slot-c1`) bên trong `#hud-bottom-bar` và ẩn các ô buff rỗng, biến `#hud-bottom-bar` thành **1 hàng tiện ích nhỏ gọn duy nhất** (`flex-direction: row`).
    - **Sửa che trung tâm màn hình Dọc (Portrait `390×844`):** Đưa `#hud-boss-bar` từ `top: 288px` (trước đây đè thẳng giữa màn hình nhân vật) lên `top: max(82px, ...)` dưới thanh trạng thái, chuyển `.toast-stack` lên `top: 134px`, hạ `#hud-bottom-bar` xuống `bottom: 152px` và `#interact-prompt`/`#mobile-rotate-banner` xuống `bottom: 206px` — giải phóng hoàn toàn vùng chiến đấu giữa màn hình.
    - **Sửa cắt khung `#hud-gold-guide` & Lò Rèn ngang trên điện thoại:** Chuyển `#hud-gold-guide` sang `position: fixed` (`z-index: 68`) trên màn hình `<= 960px` / cao `<= 540px`; và giữ bố cục 2 cột song song (`162px 1fr`) cho `#modal-forge` trên điện thoại xoay ngang để người chơi thấy ngay hoạt ảnh búa gõ lẫn nút `RÈN` mà không cần cuộn, vẫn bảo toàn `0` `backdrop-filter`, chữ chẵn `>= 12px` và mục tiêu chạm `>= 44×44px`.
- **File chính đã sửa / thêm:** `src/ui/pixelUiKit.ts`, `src/ui/ForgeModal.ts`, `src/ui/MobileTouchUI.ts`, `src/ui/HUD.ts`, `index.html`, `style.css`, `src/ui/hudPreGameRedesign.css`, `tests/forgeLayoutTests.ts` (**Suite 51**), `tests/featureTests.ts`, `public/data/wiki-changelog.json`, `DEV_LOG.md`, `.brain/`.
- **Kiểm tra (Verified):** `npm run typecheck`, `npm test` (**139/139 feature suites PASS**, bao gồm **Suite 51** kiểm định 13 icon pixel SVG mới, animation/nguyên lý Lò Rèn, loại bỏ emoji thừa và các luật CSS chống che màn hình điện thoại + `0` `backdrop-filter` + cỡ chữ chẵn `>= 12px`), `npm run build`, `npm run build:server`, và `npm run deploy:check` (`0` secrets, `15/15` dist artifacts PASS).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có breaking change; toàn bộ DOM ID của Lò Rèn, HUD, Mobile Touch và các hệ thống lưu trữ/Co-op giữ nguyên 100%.
- **Gợi ý bước tiếp theo (Next Steps):** Kiểm thử trực quan thêm trên thiết bị iOS Safari / Android Chrome thực tế sau khi Cloudflare Pages tự deploy từ `main`.

### [2026-12-07 20:10] — chu0n6-iot — Tinh Gọn Bộ Loot Rơi Từ Quái & Làm Rõ Lợi Ích Của Vàng (`PIXTEL v4.4.4`)
- **Commit / Branch:** `main` (hợp nhất sạch trên nền `87da07a` `v4.4.3`)
- **Giai đoạn / Version:** `PIXTEL v4.4.4` — Clean Monster-Kill Loot Curation, Focused Drop Tables, Gold Economy Sinks & Interactive Gold Utility Guide
- **Đã làm (Done):**
  - **1. Tinh gọn bảng rơi đồ quái & Boss trên nền kho `220` vật phẩm — hết nổ rác ngập màn hình (`src/data/lootTables.ts`, `public/data/map-drops.{json,csv}`, `public/data/wiki-catalog.json`):**
    - Rút gọn toàn bộ `ENEMY_DROP_TABLES` cho quái thường xuống còn `4–7` mục trọng tâm (1 nguyên liệu vùng chính + thuốc hồi phục + 1–2 món hiếm, dọn sạch rác bột sắc tố và vũ khí khác hệ trên quái rác); gom gọn toàn bộ `26` Elemental Arsenal (`v4.4.3`), `16` Exotic `dropOnly` và vũ khí T2–T5 lên **8 Boss vùng/mở rộng** ở tỷ lệ hợp lý `12–16%` với chỉ `2–3` món bảo đảm biểu tượng (`0` trang bị T2–T5 bị mồ côi, `0` lỗi ma trận trên `95` bảng).
    - Bổ sung bộ lọc chiến lợi phẩm hạ quái **`curateMonsterKillDrops()`** kết nối cho cả chơi đơn (`src/systems/combat.ts`) lẫn Khách Co-op (`src/game.ts`): (a) tự động ánh xạ vũ khí thường khác hệ sang vũ khí cùng bậc của Class đang chơi (hoặc quy đổi thẳng đồ khác hệ thành Vàng), (b) gộp gọn các chồng nguyên liệu/thuốc trùng nhau, và (c) giới hạn trần sạch mỗi lần hạ quái (`<= 2` món quái thường, `<= 3` món Mini-Boss, `<= 5` món Boss — luôn ưu tiên giữ Cổ Vật Ẩn / Exotic / Huy hiệu Boss trước, toàn bộ phần dư tự động quy đổi trực tiếp thành Vàng thưởng).
    - Nâng cấp phản hồi nhặt đồ (`src/game.ts`): thay dòng chữ mơ hồ `LOOT!` / `+2 ITEM` bằng **tên vật phẩm thực tế** (`★ Kiếm Cỏ Xám`, `+2 Lõi Glitch`, `🗝 Chìa Mùa Xuân`), kèm cụm đồng xu vàng xếp tầng nổi bật cho các đống Vàng lớn (`>= 50G` / `>= 120G`).
  - **2. Làm rõ công dụng & mở rộng nguồn tiêu Vàng (`G`) đáng giá (`src/data/enemies.ts`, `src/data/items.ts`, `src/systems/gachaSystem.ts`, `src/ui/HUD.ts`, `src/ui/DialogueModal.ts`, `src/ui/GachaModal.ts`, `index.html`, `style.css`):**
    - Tăng lượng **Vàng (`G`)** rơi từ toàn bộ 27 quái & Boss thêm `+35–45%` để Vàng trở thành phần thưởng chủ lực, dễ hiểu nhất mỗi khi hạ quái.
    - **Shop Mira (`DialogueModal.ts`, `MERCHANT_STOCK`):** Bổ sung 4 nguyên liệu rèn cơ bản (`Quặng Sắt Xám` `20G`, `Lõi Glitch` `22G`, `Mảnh Lăng Kính` `38G`, `Mảnh Thạch Anh` `40G`, giữ trọn các món `v4.4.3` & không rò rỉ item bị hạn chế), dải tóm tắt **Lợi ích của Vàng**, nút lọc mặc định **`✓ Đúng hệ`** cho mục Vũ Khí & Trang Bị, và **2 Chúc Phúc Chiến Đấu 5 phút bằng Vàng** (`buyGoldBlessing`): *Chúc Phúc Săn Báu* (`120G`: `+15% ATK, +10% SPD, +10% Crit, +25% Vàng rơi` + hồi 100% HP/Thể lực, hiển thị icon buff đồng xu vàng trên HUD) và *Chúc Phúc Pháo Đài* (`100G`: `+25% DEF, Khiên 12s, Hồi 100% HP/Thể lực`).
    - **Đài Rương Gacha `[K]` (`GachaSystem.buyKeyWithGold`, `GachaModal.ts`):** Thêm nút **`💰 MUA CHÌA`** trực tiếp bằng Vàng (`180G` Xuân / `320G` Đông / `520G` Hạ / `780G` Nhật Thực) tạo điểm tiêu Vàng hấp dẫn ở mọi giai đoạn.
    - **Hướng dẫn Công Dụng Của Vàng ngay trên HUD (`#hud-gold` → `#hud-gold-guide`):** Biến ô Vàng trên HUD thành nút bấm mở bảng tóm tắt **5 công dụng chính của Vàng** kèm trạng thái `Đủ (XG)` / `XG` cập nhật theo thời gian thực và lối tắt mở nhanh Rương Gacha / Balo `[I]` (chuẩn 16-bit: chữ chẵn `>= 12px`, `0` `backdrop-filter`, nút chạm `>= 44×44px` trên di động).
- **File chính đã sửa / thêm:** `src/data/lootTables.ts`, `src/data/enemies.ts`, `src/data/items.ts`, `src/world/entities.ts`, `src/systems/combat.ts`, `src/systems/gachaSystem.ts`, `src/game.ts`, `src/ui/HUD.ts`, `src/ui/DialogueModal.ts`, `src/ui/GachaModal.ts`, `index.html`, `style.css`, `tests/lootEconomyTests.ts` (**Suite 50**), `tests/featureTests.ts`, `public/data/map-drops.{json,csv}`, `public/data/wiki-catalog.json`, `public/data/wiki-changelog.json`, `DEV_LOG.md`, `.brain/`.
- **Kiểm tra (Verified):** `npm run export:map-drops` (`95` bảng, `0` gaps), `npm run build:wiki` (`220` items, `27` enemies), `npm run typecheck`, `npm test` (**138/138 feature suites PASS** gồm 100k Drop Simulation, Phase 6 Wiki Autogen, Batch Production, Co-op Balance, Elemental Arsenal Suite 49 và **Loot & Gold Economy Suite 50**), `npm run build`, `npm run build:server`, và `npm run deploy:check` (`0` secrets, `15/15` dist artifacts PASS).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có — hoàn toàn tương thích ngược với Save V2/V3 và 100% trang bị `v4.4.3`; `rollEnemyDropTable` / `rollMapSourceLoot` giữ nguyên xác suất chuẩn, chỉ áp dụng `curateMonsterKillDrops()` tại tầng sinh loot chiến đấu.
- **Gợi ý bước tiếp theo (Next Steps):** Theo dõi phản hồi người chơi thực tế về tốc độ tích Vàng giai đoạn Lv 1–6 và cân nhắc mở rộng thêm tiện ích tiêu Vàng ở hậu kỳ (như đổi dòng phụ / chọn mục tiêu Rèn Vận Mệnh).

### [2026-12-07 19:50] — chu0n6-iot — Kho Trang Bị Đa Nguyên Tố, Lộ Trình Cung/Nỏ Xạ Thủ Tier 2–5, Nguyên Tố Gốc `+0` & 15 Nội Tại Chiến Đấu (`PIXTEL v4.4.3`)
- **Commit / Branch:** `main` (nối tiếp `f588ae9`)
- **Giai đoạn / Version:** `PIXTEL v4.4.3` — Elemental Arsenal, Complete Ranger Tier 2–5 Bow/Crossbow/T3 Gear Progression, Zero Orphaned Drops & 15 Live Passives
- **Đã làm (Done):**
  - **1. Chẩn đoán & sửa tận gốc nguyên nhân Xạ Thủ (`chroma_ranger`) thiếu hoàn toàn Cung & Nỏ ở Tier 2, 3, 4 trong thực chiến (`src/data/lootTables.ts`, `src/data/rangerItems.ts`, `src/data/recipes.ts`, `src/data/items.ts`):**
    - Kiểm toán toàn bộ `140` trang bị trước đó cho thấy **duy nhất `10` trang bị T2–T5 (không ẩn/không mùa/không sự kiện) bị bỏ sót 100% khỏi `ENEMY_DROP_TABLES` đều là trang bị cốt lõi của Xạ Thủ** (`wpn_emerald_recurve`, `wpn_scout_light_crossbow`, `hlm_ranger_hood`, `arm_ranger_mantle`, `wpn_frost_longbow`, `wpn_volt_repeating_crossbow`, `wpn_blaze_elem_bow`, `wpn_amber_heavy_crossbow`, `wpn_prism_wind_bow`, `wpn_deadeye_crossbow`); đồng thời Xạ Thủ thiếu hẳn **Mũ Tier 3**, **Giáp Tier 3**, không có vũ khí theo cấp độ (`EXPANSION_WEAPONS` chỉ có cho 4 Class cũ), chỉ số ATK T2–T5 cũ bị tụt hậu và không có nội tại chiến đấu ở T1–T4.
    - Đưa toàn bộ `10` trang bị Xạ Thủ gốc + `26` trang bị mới vào `ENEMY_DROP_TABLES` trên cả `9` bản đồ chiến đấu & `8` Boss vùng/mở rộng (`0` trang bị T2–T5 bị mồ côi), nâng cấp ATK + nguyên tố gốc + nội tại cho toàn bộ Cung/Nỏ T2–T5, mở bán đủ Cung/Nỏ/Mũ/Giáp/Nhẫn T2–T3 tại Shop Mira (`MERCHANT_STOCK`) và bổ sung đầy đủ bản vẽ Lò Rèn Kael (`FORGE_RECIPES`) + Rương Gacha 4 mùa (`GACHA_BANNERS`).
  - **2. Bổ sung `26` Trang Bị Đa Nguyên Tố theo cấp độ `Lv.4 -> Lv.24` & `2` Bộ Trang Bị 3 Món Mới (`src/data/elementalArsenal.ts`, `src/data/sets.ts`, `src/data/equipments.ts`, `src/data/expansionWeapons.ts`):**
    - **`10` Trang bị Xạ Thủ mới (`RANGER_ARSENAL_ITEMS`):** Phủ đủ **8 phân nhánh Cung & Nỏ** từ Tier 2 đến Tier 5 (`ars_wpn_verdant_thornbow` T2 Lv.4 Hệ Mộc, `ars_wpn_tidal_bolter` T2 Lv.6 Hệ Phong, `ars_wpn_stormfeather_bow` T3 Lv.10 Hệ Lôi, `ars_wpn_venom_repeater` T3 Lv.12 Hệ Mộc, `ars_wpn_magma_siegebow` T4 Lv.16 Hệ Hỏa, `ars_wpn_void_arbalest` T4 Lv.18 Hệ Hư Không, `ars_wpn_glacial_starbow` T5 Lv.22 Hệ Băng, `ars_wpn_spectrum_ballista` T5 Lv.24 Hệ Prism rơi Boss) kèm cặp **Mũ & Giáp Xạ Thủ Tier 3** (`ars_hlm_crystal_hawkeye` Hệ Băng & `ars_arm_windrunner_jerkin` Hệ Phong).
    - **`16` Vũ khí & Bộ Trang bị Đa Nguyên Tố cho cả 5 Hệ Phái (`MULTI_CLASS_ARSENAL_ITEMS`):** 8 vũ khí nguyên tố theo cấp cho `prism_knight`, `chroma_mage`, `bit_rogue`, `pixel_tinker` (`ars_wpn_knight_stormblade`, `ars_wpn_knight_void_bastion`, `ars_wpn_mage_tidal_orb`, `ars_wpn_mage_quake_codex`, `ars_wpn_rogue_volt_fangs`, `ars_wpn_rogue_frost_stiletto`, `ars_wpn_tinker_nature_sprayer`, `ars_wpn_tinker_magma_mortar`) + 2 Bộ 3 món đa hệ có Hào Quang (`set_tempest_tide` — *Bộ Hải Triều Phong Lôi* T2–T3 & `set_frost_void` — *Bộ Cực Hàn Chân Không* T4–T5) + 2 nhẫn hiệu ứng đặc biệt (`ars_rng_tectonic_sigil` Hệ Địa Chấn, `ars_rng_prismatic_resonator` Hệ Sắc Độ).
  - **3. Cơ chế Nguyên Tố Vũ Khí Gốc (`innateElement`) ngay từ `+0`, `15` Nội Tại Chiến Đấu & `26` Icon Codixel `24×24` (`src/data/types.ts`, `src/systems/combat.ts`, `src/systems/ItemEffectSystem.ts`, `scripts/production/generate_elemental_arsenal_icons.mjs`, `src/ui/ItemReviewTooltip.ts`, `src/ui/InventoryModal.ts`):**
    - Hỗ trợ `innateElement?: CanonicalElement` trên `ItemDef` để vũ khí nguyên tố gắn ấn phản ứng 9 hệ ngay từ `+0` (trên đòn N2/N3/Tụ Lực của Class cận chiến/phép/súng và toàn bộ đạn Cung/Nỏ), trong khi khảm Sắc Tố `+5` (`infusedElement`) cho phép ghi đè hoặc tự phối hợp phản ứng nguyên tố kép ngay trên cùng 1 cây Cung/Nỏ.
    - Triển khai 15 hiệu ứng chiến đấu trực tiếp trong `ItemEffectSystem.ts` (`gale_volley`, `venom_corrosion`, `hawkeye_focus`, `gale_stride`, `magma_detonation`, `void_implosion`, `frost_starfall`, `prism_split_shot`, `void_aegis_strike`, `volt_cd_refund`, `shatter_ambush`, `static_retaliation`, `permafrost_aura`, `tectonic_pulse`, `chromatic_resonance`) cùng hào quang tự động của `set_tempest_tide` và `set_frost_void`.
    - Vẽ mới 26 icon pixel `24×24` chuẩn Codixel (`P.Buf` + `P.selout`) đóng gói vào `src/assets/codixel-icons.{png,json}` (`218 -> 244` frame, `0` sai lệch pixel ở `0..217`), nâng cấp Tooltip & Khung chi tiết Túi đồ hiển thị **Nguyên tố gốc**, **Phân nhánh Cung/Nỏ + Băng đạn** và **Cấp yêu cầu (`LV.X`)**, đồng bộ `EDGE_ITEM_CATALOG` (`220` item), `map-drops.{json,csv}` (`1525` dòng, `0` gap) và `wiki-catalog.json`.
- **File chính đã sửa / thêm:** `src/data/elementalArsenal.ts`, `src/data/types.ts`, `src/data/sets.ts`, `src/data/rangerItems.ts`, `src/data/equipments.ts`, `src/data/expansionWeapons.ts`, `src/data/lootTables.ts`, `src/data/items.ts`, `src/data/recipes.ts`, `src/data/gacha.ts`, `src/systems/ItemEffectSystem.ts`, `src/systems/combat.ts`, `src/ui/ItemReviewTooltip.ts`, `src/ui/InventoryModal.ts`, `scripts/production/generate_elemental_arsenal_icons.mjs`, `src/assets/codixel-icons.png`, `src/assets/codixel-icons.json`, `supabase/functions/pixtel-api/itemCatalog.ts`, `public/data/map-drops.json`, `public/data/map-drops.csv`, `public/data/wiki-catalog.json`, `public/data/wiki-changelog.json`, `tests/elementalArsenalTests.ts`, `tests/featureTests.ts`, `DEV_LOG.md`, `.brain/`.
- **Kiểm tra (Verified):** `npm run export:map-drops`, `npm run build:wiki`, `npm run typecheck`, `npm test` (`137/137` suites PASS gồm Suite 49 Elemental Arsenal), `npm run build`, `npm run build:server`, `node scripts/check-secrets.mjs --strict` và `git -c core.whitespace=cr-at-eol diff --check`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có breaking change; giữ nguyên bất biến số lượng `EXOTIC_ITEMS` (`16`), `SEASONAL_ITEMS` (`8`), `EXPANSION_WEAPONS` (`16`), `CORE_16_ITEMS` (`16`), không đụng module Giao Dịch / Bang Hội / Sự Kiện / Điểm Danh / Gift Code của Khoa, và không thêm lại slot `boots` (`4` ô trang bị chuẩn `weapon`, `helmet`, `armor`, `accessory`).
- **Gợi ý bước tiếp theo (Next Steps):** Có thể bổ sung thêm Thử Thách Săn Boss Nguyên Tố hoặc bản vẽ nâng cấp tiến hóa Cung/Nỏ T4 -> T5 tại Bí Cảnh Đền Thờ Vô Sắc (`dungeon_sanctum`).

### [2026-12-07 00:05] — Antigravity — Sửa Đồng Bộ Multiplayer Liên Trình Duyệt & Thống Kê Online Thực Tế Cho Admin/Shard
- **Commit / Branch:** `main` (nối tiếp `0924633`)
- **Giai đoạn / Version:** `PIXTEL v4.4.2` — Cloud Gateway Presence Sync, Live Shard Player Counts & Admin Auto-Refresh
- **Đã làm (Done):**
  - **1. Chẩn đoán DB thực tế & toàn bộ nguyên nhân khiến 2 cửa sổ Edge không gặp nhau và Admin sai số lượng online (`evdjkyqvohdisonvhfmv`):**
    - Truy vấn DB Supabase (`auth.users`, `profiles`, `account_session_leases`) xác nhận trong phiên người dùng test chỉ có tài khoản `lukhachyaros` đăng nhập và từng đổi `lease_id` (`16:35:54Z` → `16:36:55Z`): nếu mở 2 cửa sổ bằng cùng 1 tài khoản sẽ đá lease cũ, còn nếu cửa sổ ẩn danh chơi Guest sẽ tắt `cloudActive` và không kết nối Cloud Gateway.
    - Đồng thời tìm ra 4 lỗi kỹ thuật chặn hiển thị người chơi cùng shard trên Cloud: (a) `src/main.ts` khóa `game.gateway.connect` sau `!isGatewayWsConfigured()` (trả về `true` trên `localhost` dù không bật WS server), chồng chéo `connect()` khi đồng bộ session và thiếu `onSessionChange` cập nhật token; (b) `GameGatewayClient` lọc `presence` theo `mapId === this.mapId` thay vì world instance (`town`/`meadow`/`quartz`/`amber`/`ruins` dùng chung Overworld), không chuẩn hóa `snap.id = p.userId`, thiếu gói `presence_request` khi vừa `SUBSCRIBED` để người đứng yên hiện hình ngay, và thiếu tự động kết nối lại channel Realtime khi lỗi; (c) `src/game.ts` chưa gắn `accountId` / khử trùng người chơi giữa Co-op party & Cloud public players hay dọn ghost `> 12s`; (d) `pixtel-api` trả `onlinePlayers: 0` cứng ở `/status` + `/api/servers` còn `adminRoutes.ts` đếm `account_session_leases` TTL 10 phút rồi đổ 100% vào `aethel-1`, đồng thời `/admin.html` không tự polling làm mới.
  - **2. Bảng `public.player_online_presence`, Edge Function `pixtel-api` v9 & đồng bộ Admin (`supabase/migrations/20261206170000_cloud_player_presence.sql`, `supabase/functions/pixtel-api/index.ts`, `supabase/functions/pixtel-api/adminRoutes.ts`, `src/admin/main.ts`):**
    - Áp dụng live bảng `public.player_online_presence` (RLS chỉ cấp `service_role`, index theo `last_seen_at` & `server_id`) kèm các endpoint `/api/presence/heartbeat` (TTL `45s`, cập nhật đồng thời `account_session_leases.updated_at` theo lease) và `/api/presence/leave` (`keepalive: true`, dọn cùng `/api/session/logout`).
    - Nâng cấp & deploy live `pixtel-api` v9: `/status`, `/api/servers`, `/api/v1/servers`, `/api/chat/history`, `GET /api/admin/overview`, `GET /api/admin/players`, `GET /api/admin/players/:id` và gửi quà online đều đọc số người chơi thật theo từng shard `aethel-1..5`, đúng `mapId` và đếm `activeCoopRooms`; thêm `livePollTimer` 10 giây tự làm mới âm thầm cho tab Overview/Players trên `/admin.html`.
  - **3. Đồng bộ Cloud Gateway Realtime & chống trùng/ghost trên client (`src/net/protocol.ts`, `src/net/gameGatewayClient.ts`, `src/game.ts`, `src/main.ts`, `tests/authTests.ts`):**
    - Hỗ trợ `areSameGatewayWorld()` gom nhóm Overworld (`town`/`meadow`/`quartz`/`amber`/`ruins`), chuẩn hóa `id`/`accountId` về Supabase UUID, thêm `connectEpoch` + `isActiveFor()`, `presence_request` bắt tay tức thì khi `SUBSCRIBED`, exponential backoff reconnect channel Realtime, heartbeat 15s + `pagehide` leave, gắn `accountId` + `_iterVisibleOtherPlayers()` loại trùng Co-op/Cloud & xóa ghost `> 12s`, và phát presence ngay khi `startNewGame`/`loadSavedGame`/`enterGameWithProfile`.
- **File chính đã sửa / thêm:** `supabase/migrations/20261206170000_cloud_player_presence.sql`, `supabase/functions/pixtel-api/index.ts`, `supabase/functions/pixtel-api/adminRoutes.ts`, `src/net/protocol.ts`, `src/net/gameGatewayClient.ts`, `src/game.ts`, `src/main.ts`, `src/admin/main.ts`, `tests/authTests.ts`, `DEV_LOG.md`, `public/data/wiki-catalog.json`, `public/data/wiki-changelog.json`, `.brain/`.
- **Kiểm tra (Verified):** Áp dụng migration live `cloud_player_presence`, deploy live `pixtel-api` v9 + probe `/status`, `/api/v1/servers` (HTTP `200`) & Realtime 2 client (`gotReqOn1: true, gotPresOn2: true`), `npm run build:wiki`, `npm run typecheck`, `npm test`, `npm run build`, `npm run build:server` và `node scripts/check-secrets.mjs --strict`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Để 2 trình duyệt Edge (thường + InPrivate) nhìn thấy nhau trên cùng máy chủ, bắt buộc đăng nhập **2 tài khoản Cloud khác nhau** trên cùng shard (ví dụ `Aethel-1`) — không dùng chế độ Khách (`Guest`) và không đăng nhập cùng 1 tài khoản ở cả 2 cửa sổ vì cơ chế chống đăng nhập trùng (`X-Session-Lease`) sẽ thay thế phiên cũ.
- **Gợi ý bước tiếp theo (Next Steps):** Thử đăng nhập 2 tài khoản Cloud khác nhau trên `https://pixtel.pages.dev/` cùng shard `Aethel-1` và mở `/admin.html` tab Overview/Players để quan sát bộ đếm online & tên người chơi cập nhật theo thời gian thực.

### [2026-12-06 23:32] — Antigravity — Vá Lỗi Đồng Bộ Tài Khoản Cloud Đa Trình Duyệt & Tái Thiết Kế Màn Hình Chính Khi Đã Đăng Nhập
- **Commit / Branch:** `main` (nối tiếp `d02a755`)
- **Giai đoạn / Version:** `PIXTEL v4.4.1` — Cloud Auth Cross-Browser Consistency & Logged-In Title Screen UX
- **Đã làm (Done):**
  - **1. Chẩn đoán & sửa triệt để nguyên nhân tài khoản tạo trên một trình duyệt (`LocalAuthApi` / `local_offline`) không đăng nhập được trên trình duyệt khác và vẫn cho đăng ký trùng tên (`src/systems/sessionStore.ts`, `src/ui/LoginScreen.ts`, `src/main.ts`, `src/net/supabaseCloudAuthApi.ts`):**
    - Khắc phục điều kiện đua lúc khởi động của `LoginScreenUI`: khởi tạo ngay `servers = getDefaultServers()` (các shard Cloud Supabase `aethel-1..5`) thay vì `[]`, và gọi `refreshState()` ngay khi `show()` trước khi `loadServers()` hoàn tất — loại bỏ hoàn toàn cửa sổ rơi âm thầm vào `local_offline` (`localStorage["pixtel_local_auth_db_v1"]`).
    - Bổ sung theo dõi lựa chọn tường minh (`pixtel_selected_server_explicit_v1`) trong `SessionStore`: các trình duyệt từng bị kẹt `pixtel_selected_server_v1 = "local_offline"` từ bản cũ (khi không có phiên `loc_*` hợp lệ đang hoạt động) tự động nâng cấp lên `aethel-1` Cloud; nếu người chơi chủ động chọn `local_offline`, giữ nguyên lựa chọn và hiển thị cảnh báo rõ trong `#modal-auth` kèm nút chuyển nhanh 1 chạm `☁ Chuyển sang Cloud (Aethel-1)`.
    - Đồng bộ phiên Supabase Cloud sẵn có (`onboardingAccountClient.restore()`) ngược lại `SessionStore` kèm email người dùng, và sửa thứ tự phân loại lỗi trong `SupabaseCloudAuthApi.mapAccountError()` để `"Tên người chơi này đã có người sử dụng..."` từ `pixtel-api` ánh xạ đúng sang `USERNAME_TAKEN` (không nhầm sang `NETWORK_ERROR` hoặc `WEAK_PASSWORD`).
  - **2. Giao diện màn hình chính `#screen-login` gọn gàng khi đã đăng nhập & luồng Quên mật khẩu thật (`index.html`, `src/ui/LoginScreen.ts`, `src/ui/AuthModal.ts`, `src/net/authApi.ts`, `src/net/accountClient.ts`, `src/i18n/vi.ts`, `style.css`):**
    - Khi đã đăng nhập hợp lệ (`resolveLoginCardVisibility("valid")`, lớp `.is-authenticated`), ẩn hoàn toàn 2 ô nhập Tài khoản/Mật khẩu (`#login-inp-account`, `#login-inp-password`) và nút `ĐĂNG KÝ` (`#btn-login-register`); dời `#login-account-pill` vào ngay phía trên nút **`CHƠI NGAY`** (`#btn-login-play`) dưới dạng thẻ nhận diện tài khoản nổi bật (hiển thị trạng thái `☁ Cloud` / `⚠ Cục bộ`, tên tài khoản và email), đồng thời chỉ giữ lại 3 thao tác: **`CHƠI NGAY`**, **`QUÊN MẬT KHẨU`** và **`Đổi tài khoản`** cân xứng trên cả Desktop, Mobile Landscape và Mobile Portrait (tuân thủ cỡ chữ chẵn `>= 12px`).
    - Mở rộng `AuthModalUI` hỗ trợ đầy đủ chế độ **`forgot`** (gửi email khôi phục mật khẩu qua `SupabaseCloudAuthApi.requestPasswordReset`) và **`recovery`** (`completePasswordReset` khi bấm link `PASSWORD_RECOVERY` từ email), prefill sẵn email/username của phiên đang đăng nhập khi bấm `QUÊN MẬT KHẨU`.
  - **3. Kiểm thử tự động bổ sung (`tests/onboardingTests.ts` Suite 12):** Kiểm chứng tự động nâng cấp `local_offline` cũ, giữ nguyên lựa chọn `local_offline` tường minh/phiên đang hoạt động, ánh xạ `USERNAME_TAKEN` & `INVALID_EMAIL` trên `SupabaseCloudAuthApi`, `requestPasswordReset`, `resolveLoginCardVisibility`, và vị trí `#login-account-pill` / `#auth-local-warning` / `#auth-field-password` trong `index.html`.
- **File chính đã sửa / thêm:** `src/systems/sessionStore.ts`, `src/net/authApi.ts`, `src/net/accountClient.ts`, `src/net/supabaseCloudAuthApi.ts`, `src/ui/AuthModal.ts`, `src/ui/LoginScreen.ts`, `src/main.ts`, `src/i18n/vi.ts`, `index.html`, `style.css`, `tests/onboardingTests.ts`, `DEV_LOG.md`, `.brain/`.
- **Kiểm tra (Verified):** `npm run typecheck`, `npm test` (toàn bộ suite PASS gồm Onboarding Suite 12 & Redesign Font `>= 12px` even px), `npm run build`, `npm run build:server`, và `node scripts/check-secrets.mjs --strict` (729 files, 0 secrets).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Kiểm tra DB live Supabase (`evdjkyqvohdisonvhfmv`) xác nhận hiện có 4 tài khoản Cloud (`lukhachyaros` với nhân vật tên `Atel`, `lukhachyaros1`, `chu0n6`, `TrungLegit`) và chưa có tài khoản nào tên `atel`. Nếu người chơi đã lỡ tạo tài khoản `atel` ở chế độ Cục bộ trên trình duyệt cũ, cần chuyển sang máy chủ `Aethel-1` và đăng ký/đăng nhập bằng tài khoản Cloud để dùng đồng bộ trên mọi trình duyệt.
- **Gợi ý bước tiếp theo (Next Steps):** Kiểm tra trực tiếp trên `https://pixtel.pages.dev/` sau khi GitHub Actions + `_worker.js` đồng bộ bản build mới, thử đăng nhập & `QUÊN MẬT KHẨU` trên cả PC và trình duyệt khác.

### [2026-12-06 19:45] — chu0n6-iot — Hồ Sơ & Danh Thiếp Nhân Vật `[C]`, 16 Avatar Pixel, Bảng Tên Co-op Trên Đầu, Dải Lụa Chạy & 20 Ấn Ký Vinh Danh Sáng Tạo (`PIXTEL v4.4.0`)
- **Commit / Branch:** `main` (nối tiếp `4eccca4`)
- **Giai đoạn / Version:** `PIXTEL v4.4.0` — Character Profile & Calling Card Studio, Overhead Co-op Nameplates, Running Color Ribbons & Creative Achievements
- **Đã làm (Done):**
  - **1. Hợp nhất & Nâng cấp Hồ Sơ Nhân Vật thành Studio 4 Tab + Soi Danh Thiếp Đồng Đội (`src/ui/HeroProfileModal.ts`, `index.html`, `src/ui/modalsRedesign.css`, `src/main.ts`):**
    - Mở nhanh qua phím **`[C]`**, chạm **Avatar HUD**, nút **`🪪 HỒ SƠ [C]`** trên HUD / Túi đồ `[I]` / Sổ tay `[J]`, hoặc bấm **`🪪`** cạnh bất kỳ thành viên nào trong `#hud-party-box` và phòng Co-op `[P]`.
    - Bảo toàn 100% tính năng `v4.3.5–v4.3.6` ở **Tab 1 (`⚔ Chỉ Số & Trang Bị`)**: nút cây bút Đổi tên qua Thẻ Đổi Tên `500G` (`#btn-hero-profile-rename`), thẻ Bang Hội (`#hero-profile-guild-card`), lưới chỉ số đầy đủ và **4 ô Trang Bị** (`helmet`, `armor`, `weapon`, `accessory`).
    - **Tab 2 (`🪪 Danh Thiếp & Avatar`):** Chọn **16 Avatar Pixel 16-bit** (`"auto"` Paper-Doll đang mặc + 15 biểu tượng/linh vật pixel vẽ riêng như *Mèo Lăng Kính*, *Slime Thất Sắc*, *Khô Gà Shisa*, *Thiên Sứ Hộ Mệnh*...), đặt **`#Tagname`** (`<= 16` ký tự + `🎲 Gợi ý`), viết **`About Me`** (`<= 120` ký tự + `🎲 Câu chất`), chọn **6 Phông nền Danh thiếp**, chọn Danh hiệu và tùy chọn hiện Bảng Tên trên đầu cả khi Chơi Đơn.
    - **Tab 3 (`✨ Hiệu Ứng Tên & Vệt Chạy`):** Tích hợp **Sân Khấu Xem Trước 60FPS (`#prf-sandbox-cv`)** cho nhân vật chạy vòng số 8 thử trực tiếp mọi **Hiệu ứng Bảng Tên (`8` kiểu)**, **Dải Màu / Vệt Chân khi chạy (`9` kiểu)** và **Ấn Hiệu Nổ Vinh Danh (`4` kiểu)** ngay cả trước khi mở khóa.
    - **Tab 4 (`🏆 Thành Tựu`):** Theo dõi tiến độ **20 Ấn Ký Vinh Danh**, bậc `★ Điểm Vinh Danh` (*Tân Tinh Lăng Kính* → *Thần Thoại Thất Sắc*) và **`📌 Ghim` tối đa 3 huy hiệu** lên Danh Thiếp Co-op.
  - **2. Bảng Tên 2 Tầng Trên Đầu Nhân Vật Trong Co-op & 8 Hiệu Ứng Khung Tên Động (`src/graphics/profileCosmeticsRenderer.ts`, `src/game.ts`):**
    - Tự động hiển thị bảng tên tiếng Việt sắc nét trên đầu **cả nhân vật của bạn lẫn mọi đồng đội** trong Co-op (kèm `[BANG]`, `#Tagname`/`«Danh Hiệu»`, `👑` Chủ phòng, `🔊` đang nói Voice, `🆘` gục và thanh máu tách màu `#5ef2ff` bản thân / `#44ee88` đồng đội).
    - Hỗ trợ 8 phong cách khung tên động: *Khung Đồng Cổ Điển*, *Lá Phong Ngọc Lục*, * Dải Sóng Thất Sắc*, *Quang Phổ Hoàng Kim*, *Tia Chớp Cyberpunk*, *Đài Sen Anh Đào*, *Thực Thể Glitch Hư Không* và *Vương Miện Thần Thoại*.
  - **3. Dải Lụa Màu & Vệt Bước Chân Khi Chạy/Lướt Đồng Bộ Mạng (`HeroTrailSystem`, `src/net/protocol.ts`, `src/net/coopClient.ts`, `server/coopServer.ts`):**
    - Đồng bộ `avatarId`, `tagname`, `aboutMe`, `bannerId`, `nameplateFx`, `trailFx`, `finisherFx`, `pinnedAchievements`, `honorPoints` trong `PlayerNetSnapshot` và gói `honor_burst` trên cả PeerJS WebRTC, Hybrid Cloud Relay và Dedicated WS Server (có lọc sạch ở `sanitizeGatewayPlayer`).
    - Vẽ mượt dưới chân nhân vật đang chạy/lướt: *Bụi Sao Lăng Kính*, **Dải Lụa Cầu Vồng 7 Sắc** (`prism_ribbon` — mở ngay khi lưu Danh thiếp lần đầu!), *Tàn Ảnh Ảo Mộng*, *Bản Nhạc Tinh Tú*, *Bước Chân Dung Nham*, *Cánh Hoa Anh Đào*, *Tia Chớp Pixel 8-Bit* và * Đàn Bướm Hư Không*.
  - **4. Hệ Thống 20 Ấn Ký Vinh Danh Sáng Tạo & Bí Mật (`src/data/achievements.ts`, `src/systems/combat.ts`, `src/systems/saveSystem.ts`):**
    - Thiết kế 20 thành tựu phi lối mòn qua 4 chòm sao (*Chiến Kỹ*, *Giả Kim & Thời Trang*, *Đồng Đội Co-op*, *Dị Nhân Bí Ẩn* — gồm `Just-Charge!`, hạ quái khi `<15% HP`, cứu đồng đội gục, thả quà cho đội, săn Khô Gà Shisa, bấm `[F]` vào không khí 7 lần, ghé shop khi `<25G`, đo độ cứng mặt đất...), tự đánh giá ngầm cho cả save cũ khi nạp game mà không phá vỡ bất kỳ trường `SaveDataV3` hay module Trade/Guild nào.
- **File chính đã sửa / thêm:** `src/data/achievements.ts`, `src/graphics/profileCosmeticsRenderer.ts`, `src/ui/HeroProfileModal.ts`, `src/data/types.ts`, `src/systems/saveSystem.ts`, `src/systems/combat.ts`, `src/net/protocol.ts`, `src/net/coopClient.ts`, `server/coopServer.ts`, `src/game.ts`, `src/main.ts`, `src/ui/HUD.ts`, `src/ui/CoopModal.ts`, `src/ui/InventoryModal.ts`, `src/ui/QuestJournalModal.ts`, `src/ui/modalsRedesign.css`, `index.html`, `tests/profileAchievementsCoopTests.ts` (**Suite 48**), `tests/featureTests.ts`, `DEV_LOG.md`, `public/data/wiki-changelog.json`, `.brain/`.
- **Kiểm tra (Verified):** `npm run build:wiki`, `npm run typecheck`, `npm test` (**136/136 feature suites PASS**, gồm **Suite 48** mới + Redesign Font & Wave 4 UI assertions), `npm run build`, `npm run build:server`, `node scripts/check-secrets.mjs --strict`, Project Brain `lint` (`0` issues) + `digest`, và Playwright E2E trực tiếp trên Desktop `1280×720` + Mobile `844×390` (`>= 44×44px` toàn bộ 4 tab, `0` `backdrop-filter`) + Co-op 2 người qua WS.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có — hoàn toàn tương thích ngược với Save V2/V3 cũ, 4 ô trang bị `v4.3.6` và Hybrid Co-op `v4.3.7`; không chạm vào các module Trade/Guild/Events/Attendance/GiftCode của Khoa.
- **Gợi ý bước tiếp theo (Next Steps):** Có thể mở rộng thêm bảng Vinh Danh Top `★ Điểm Vinh Danh` trên `/wiki` hoặc gắn thêm Ấn Ký sự kiện theo mùa ở các bản cập nhật LiveOps tiếp theo.

### [2026-12-06 18:55] — chu0n6-iot — Sửa Lỗi Tạo/Vào Phòng Co-op (`Hybrid PeerJS + Cloud Relay`) & Làm Gọn Giao Diện Co-op `[P]`
- **Commit / Branch:** `main` (nối tiếp `454cb77`)
- **Giai đoạn / Version:** `PIXTEL v4.3.7` — Hybrid Co-op Connectivity Fix & Minimal 16-Bit Co-op Room UI
- **Đã làm (Done):**
  - **Sửa lỗi treo/không tìm thấy phòng Co-op qua Internet/4G CG-NAT (`src/net/coopClient.ts`, `src/net/voiceChatManager.ts`, `src/main.ts`):**
    - Triển khai chế độ **Hybrid Online** kết hợp PeerJS WebRTC P2P (`stun:stun.cloudflare.com:3478` + Google STUN) với **Supabase Realtime Cloud Room Relay (`pixtel-coop-room:<code>`)**: Host giữ kết nối mở đồng thời trên PeerJS + Broadcast/Presence Cloud Relay; Guest thử bắt tay P2P nhanh (`2.2s`) và tự động chuyển mượt sang Cloud Relay nếu bị CG-NAT/tường lửa chặn (gộp gói tần suất cao `player_state`/`world_state` theo nhịp `95ms`).
    - Bổ sung timeout an toàn (`7.5s` Cloud / `8s` WebRTC-only), tự reconnect PeerJS khi rớt signaling, tự đổi mã ngẫu nhiên khi trùng ID phòng (`unavailable-id`), dọn lỗi `setErrorStatus()` / `clearErrorStatus()`, và chặn sớm URL `?ws=ws://...` loopback/mixed-content trên HTTPS (`src/main.ts`, `getInviteUrl()`).
  - **Tái thiết kế giao diện `#modal-coop` đơn giản, ít chữ hơn (`src/ui/CoopModal.ts`, `index.html`, `style.css`):**
    - Gỡ bỏ khung chữ dài `.tut-hero-callout`, `.tut-note-strip`, hộp URL `.coop-invite-url-box`; đưa **Tên nhân vật** + 2 thẻ **TẠO PHÒNG** & **VÀO PHÒNG** lên đầu, nhấn `Enter` ở `#coop-inp-code` để vào phòng ngay và kiểm tra mã `4–8` ký tự trước khi gọi `startNewGame()`.
    - Gập gọn chọn chế độ mạng (`#coop-adv-net`, tự mở sẵn khi dùng `?ws=`), **Hầm ngục/Bạn bè/Sảnh giao dịch** (`#coop-sec-lobby-extras`), **Ping/Biểu cảm** (`#coop-sec-comm`) và **Thử thách tổ đội** (`#coop-sec-conn-act`) vào `<details>` giữ nguyên mọi ID, `data-*` và lưu trạng thái đóng/mở khi re-render.
    - Sửa triệt để lỗi tràn ngang `<select>` trên màn hình `390px` (`min-width: 0; max-width: 100%; grid-template-columns: minmax(0, 1fr)`) và mở rộng vùng chạm `>= 44×44px` + input `>= 16px` cho cả tablet/iPad `1024×768` (`screen and (max-width: 1180px) and (any-pointer: coarse)`).
  - **Bổ sung kiểm thử hồi quy (`tests/v41CoopAndAuthTests.ts`):** Thêm test Suite 40 mục 5 cho Hybrid Cloud Relay create/join/relay, giới hạn `MAX_COOP_PLAYERS = 4` (`join_reject`), rời/đóng phòng, `setErrorStatus`/`clearErrorStatus`, và chặn `ws://` mixed-content trên `https://pixtel.pages.dev/`.
- **File chính đã sửa / thêm:** `src/net/coopClient.ts`, `src/net/voiceChatManager.ts`, `src/main.ts`, `src/ui/CoopModal.ts`, `index.html`, `style.css`, `tests/v41CoopAndAuthTests.ts`, `DEV_LOG.md`, `.brain/`.
- **Kiểm tra (Verified):** Đã kiểm chứng toàn diện trên nền `454cb77`: `npm run export:map-drops`, `npm run build:wiki`, `npm run typecheck`, `npm test`, `npm run build`, `npm run build:server`, `npm run deploy:check` cùng Playwright đa nền tảng (`PC 1280×720`, `Android 390×844 / 667×375`, `iPhone 844×390`, `iPad 1024×768`) kiểm tra tạo/vào phòng Online Hybrid Cloud Relay & WS.
- **Lưu ý / Handoff:** Cloud Relay sử dụng kênh Supabase Realtime ẩn danh (`anon`/`publishable` key công khai); nếu thay đổi project Supabase trên môi trường build cần đồng bộ `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY`.
- **Gợi ý bước tiếp theo:** Kiểm tra tạo/vào phòng Co-op trực tiếp giữa 2 máy thật (4G điện thoại + PC) trên `https://pixtel.pages.dev/` sau khi Cloudflare Pages deploy commit mới.

### [2026-12-06 18:45] — chu0n6-iot (Antigravity) — PIXTEL v4.3.6: Gọn HUD Mobile (Phòng Co-op/Quest), Xóa Vòng Thể Lực, 4 Ô Trang Bị + Potions, Tái Cân Bằng 5 Class & Chiêu `[E]` Kiểu LMHT/Tốc Chiến
- **Commit / Branch:** `main` (nối tiếp `d22cbd7`, push dưới tên `chu0n6-iot`)
- **Giai đoạn / Version:** `PIXTEL v4.3.6` — Mobile HUD De-Clutter, Cooldown-Only Dash, 4-Slot Streamlined Gear, 5-Class Overhaul & LoL-Style `[E]` Skills
- **Đã làm:**
  - **Xóa vòng tròn xanh lá thể lực & đi chậm kiệt sức (`src/game.ts`, `src/systems/combat.ts`, `src/ui/HUD.ts`, `src/ui/MobileTouchUI.ts`):**
    - Gỡ bỏ hoàn toàn `_drawStaminaWheel()` cạnh nhân vật, bỏ trừ thể lực khi chạy, bỏ hệ số chậm rùa `exhaustSlow = 0.84` (`player.exhausted = false` vĩnh viễn) và làm mượt thả diều (`chargeSlow = 0.82`).
    - Chuyển Lướt `[Space]` (`performDash`) sang hoàn toàn dựa trên hồi chiêu (`dashCooldown`: `0.95s–1.30s` theo Class), ẩn nút `#touch-btn-sprint` và thanh `.st-bar` trên Mobile, nâng cấp thuốc **Tốc Hành** (`pot_stamina_minor` / `pot_stamina` / `pot_wind_surge`) thành hồi ngay `dashCd = 0` và rút ngắn hồi chiêu `[E]` (`1.0s–2.0s`).
  - **Chống che màn hình trên điện thoại khi tạo phòng Co-op & nhận Quest (`src/ui/HUD.ts`, `src/ui/hudPreGameRedesign.css`, `src/ui/MobileTouchUI.ts`):**
    - Tự động thu gọn `#hud-party-box` và `.quest-tracker` trên mọi màn hình Mobile/Touch (chạm header hoặc nút gọn để mở khi cần), chuyển `#hud-objective-guide` thành dải 1 dòng (`28px`) trên cùng chính giữa, tự ẩn `#hud-tutorial-banner` khi đang trong phòng Co-op, dời báo điểm tiềm năng `+N★` vào `#hud-level-pill` thay cho `#hud-stat-pts-btn`, thu `#touch-btn-ptt` thành nút tròn icon `44×44` và làm gọn `#modal-coop`.
  - **Rút gọn trang bị còn đúng 4 ô (`Vũ Khí`, `Mũ`, `Giáp`, `Nhẫn`) + Potions (`src/data/types.ts`, `src/data/equipments.ts`, `src/data/rangerItems.ts`, `src/data/exoticItems.ts`, `src/data/hiddenItems.ts`, `src/data/items.ts`, `src/data/lootTables.ts`, `src/data/gacha.ts`, `src/data/recipes.ts`, `src/data/quests.ts`, `src/ui/InventoryModal.ts`, `src/ui/HeroProfileModal.ts`, `src/systems/saveSystem.ts`, `src/graphics/pixelfxHeroModels.ts`, `supabase/functions/pixtel-api/itemCatalog.ts`):**
    - Gỡ bỏ slot `"boots"` khỏi `EQUIP_SLOTS` và xóa 7 đôi giày thường khỏi catalog, shop `MERCHANT_STOCK`, loot table, gacha, lò rèn và thưởng nhiệm vụ; chuyển 3 giày Exotic/Boss (`exo_boots_blink_treads`, `exo_boots_quake_stompers`, `hid_boss_null_treads`) sang slot `accessory` (`Nhẫn`) để bảo toàn toàn bộ build endgame; tinh giản Paper-Doll trong `InventoryModal.ts` và `HeroProfileModal.ts` còn 4 ô rõ ràng (`Vũ Khí`, `Mũ`, `Giáp`, `Nhẫn`); migration save cũ tự loại bỏ ô `boots` an toàn không lỗi; đồng bộ đủ **194 vật phẩm** sang Wiki & Supabase Edge `itemCatalog.ts`.
  - **Tái cân bằng lớn 5 Class + trang bị sẵn vũ khí khởi đầu đặc trưng (`src/data/classes.ts`, `src/systems/attackSpeed.ts`, `src/systems/inventorySystem.ts`):**
    - Cân chỉnh toàn diện HP / ATK / DEF / SPD / CRIT / CritMult / AtkCD / SkillCD / DashCD cho cả 5 Class (`prism_knight`, `chroma_mage`, `bit_rogue`, `pixel_tinker`, `chroma_ranger`) và đồng bộ `HERO_ATTACK_CADENCE_PROFILES`.
    - `resetStarterKit(classId)` tự động trang bị ngay vũ khí đặc trưng mới (`Kiếm Khiên Khởi Nguyên`, `Trượng Tinh Thể Khởi Nguyên`, `Song Đao Ảnh Tốc`, `Pháo Hạt Khởi Nguyên`, `Cung Gió Tinh Linh`) cùng `3× Bình Máu Nhỏ`, `2× Thuốc Tốc Hành`, `1× Dược Lực Khởi Nguyên`.
  - **Chiêu `[E]` định hướng, chọn vùng & Hit & Run kiểu Liên Minh Huyền Thoại / Tốc Chiến (`src/data/weaponSkills.ts`, `src/systems/combat.ts`, `src/game.ts`, `src/ui/MobileTouchUI.ts`):**
    - Phân loại targeting (`line`, `zone`, `cone`, `dash_strike`, `self_dash`) cho toàn bộ 41 kỹ năng vũ khí (`getWeaponSkillTargeting`), thêm `_resolveZoneTarget` cho chiêu chọn vùng chuẩn xác theo con trỏ chuột (PC) hoặc vòng ngắm kéo-thả (Mobile), và vẽ vòng ngắm trực quan dưới chân/mặt đất (`_drawSkillAimIndicator`).
    - Nâng cấp bộ `[E]` khởi đầu & đại diện: **Kỵ Sĩ** (`ws_shield_bash`: húc khiên định hướng + tạo khiên + tia lăng kính), **Pháp Sư** (`ws_arcane_nova` & zone: đặt vòng tinh thể theo tọa độ ngắm + hút tâm + trói + tăng tốc thả diều), **Sát Thủ** (`ws_shadow_step`: lướt chém Hit & Run + để lại dấu ấn nổ trễ + tăng tốc `28%`), **Kỹ Sư** (`ws_pulse_grenade` / `ws_compile_turret`: ném bom EMP / thả trụ chuẩn điểm ngắm + nhảy bật kiểu Ziggs khi ném sát chân để thoát thân), **Xạ Thủ** (giữ trọn bộ skillshot & bật nhảy linh hoạt).
    - Nút `[E]` trên Mobile (`MobileTouchUI.ts`) hỗ trợ **chạm nhanh Smart-Cast** lẫn **giữ & kéo ngắm hướng/vùng kiểu Tốc Chiến** (kéo lên góc trên-phải `> 110px` để hủy chiêu).
- **File chính đã sửa / thêm:** `src/data/types.ts`, `src/data/classes.ts`, `src/systems/attackSpeed.ts`, `src/data/equipments.ts`, `src/data/rangerItems.ts`, `src/data/exoticItems.ts`, `src/data/hiddenItems.ts`, `src/data/items.ts`, `src/data/lootTables.ts`, `src/data/gacha.ts`, `src/data/recipes.ts`, `src/data/quests.ts`, `src/data/weaponSkills.ts`, `src/systems/combat.ts`, `src/systems/inventorySystem.ts`, `src/systems/saveSystem.ts`, `src/graphics/pixelfxHeroModels.ts`, `src/graphics/itemIcons.ts`, `src/ui/ItemReviewTooltip.ts`, `src/ui/InventoryModal.ts`, `src/ui/HeroProfileModal.ts`, `src/ui/HUD.ts`, `src/ui/MobileTouchUI.ts`, `src/ui/hudPreGameRedesign.css`, `src/game.ts`, `server/coopServer.ts`, `supabase/functions/pixtel-api/itemCatalog.ts`, `public/data/*`, `tests/*` (+ **Suite 47**), `DEV_LOG.md`, `.brain/`.
- **Kiểm tra:** `npm run export:map-drops`, `npm run build:wiki` (`194` items, `1244` drop rows, `0` gaps), `npm run typecheck`, `npm test` (**135/135 suites PASS**, bao gồm **Suite 47** mới), `npm run build`, `npm run build:server`, `node scripts/check-secrets.mjs --strict`, và Project Brain `compact/lint/digest`.
- **Lưu ý / Handoff:** Các bản lưu cũ (V2/V3) có trang bị ô `boots` sẽ tự động được làm sạch an toàn khi nạp game mà không mất vật phẩm trong túi/rương hay lỗi crash. Nếu sau này redeploy Supabase Edge Function `pixtel-api`, `supabase/functions/pixtel-api/itemCatalog.ts` đã được đồng bộ sẵn `194` vật phẩm.
- **Bước tiếp theo:** Thử nghiệm thực tế cảm giác kéo-ngắm `[E]` Tốc Chiến trên điện thoại (iOS/Android) và tinh chỉnh thêm độ nhạy góc hủy chiêu nếu cần.

### [2026-12-06 18:30] — Antigravity — Tối Ưu Menu Tạm Dừng `[ESC]`, Mở Bảng Thông Tin Nhân Vật Từ Avatar HUD & Đổi Tên Qua Icon Cây Bút + Thẻ Đổi Tên NPC Shop
- **Commit / Branch:** `main` (nối tiếp `2b8f5c1`)
- **Giai đoạn / Version:** `PIXTEL v4.3.5` — Pause Menu Declutter + Hero Profile Modal & Rename Flow
- **Đã làm:**
  - **Tối ưu gọn `#modal-pause` (`index.html`, `style.css`, `src/main.ts`):** Loại bỏ 6 nút thừa gây tràn màn hình (`#btn-pause-mailbox`, `#btn-pause-coop`, `#btn-pause-help`, `#btn-pause-wiki`, `#btn-pause-rename`, `#btn-pause-reset`); giữ trọn vẹn nút `▶ TIẾP TỤC CHƠI` và các cụm cài đặt tự lưu ở trên (gộp SFX + BGM thành lưới 2 cột `.pause-audio-grid` kèm Cỡ chữ & Tầm nhìn Camera, khóa `max-height: min(92dvh, 720px)` + cuộn nội bộ dự phòng); ở đáy **chỉ giữ lại**: `💾 LƯU TIẾN TRÌNH`, `📧 Liên kết Email bảo vệ tiến trình` (chỉ hiện với tài khoản Khách/Guest) và `🏠 QUAY LẠI MÀN HÌNH CHÍNH`.
  - **Bảng Thông Tin Nhân Vật khi bấm Avatar HUD (`src/ui/HeroProfileModal.ts`, `src/ui/HUD.ts`, `src/ui/hudPreGameRedesign.css`, `src/ui/modalsRedesign.css`, `src/game.ts`):** Bấm `.hud-avatar-frame` / `#hud-hero-avatar` (hoặc nhấn `Enter`/`Space`) mở modal `#modal-hero-profile` hiển thị ảnh nhân vật + trang bị đang mặc (`getOrBakePixelfxHero`), Tên hiện tại kèm nút **icon cây bút `#btn-hero-profile-rename` (`pixelUiKit` `"pencil"`)**, Class/Level/XP/Vàng/Thẻ Đổi Tên, **Clan / Bang Hội đang gia nhập** (`GuildClient.getMyGuild()` + `[TAG]`), **Bảng Chỉ Số** đầy đủ (HP, ST, ATK, MAG, DEF, CRIT, SPD, Tốc đánh, Nguyên tố, Tiềm năng) và **5 ô Trang Bị Đang Sử Dụng** hỗ trợ soi Tooltip chi tiết; dùng `refreshIfChanged()` để không làm gián đoạn thao tác hay hover theo nhịp tick HUD 0.08s.
  - **Luồng Đổi Tên qua NPC Shop (`src/data/items.ts`, `src/ui/DialogueModal.ts`, `src/i18n/vi.ts`, `src/net/supabaseCloudAuthApi.ts`, `src/main.ts`, `src/ui/modalsRedesign.css`, `supabase/functions/pixtel-api/itemCatalog.ts`):** Đặt tên vật phẩm thành **Thẻ Đổi Tên (`500G`)** với nhóm riêng `Thẻ Dịch Vụ & Đổi Tên Nhân Vật` ngay đầu Cửa hàng NPC Thương Nhân Mira; bấm icon cây bút cạnh tên mở `#modal-rename-char`, kiểm tra sở hữu ít nhất 1 `Thẻ Đổi Tên` (nếu thiếu hướng dẫn mua tại NPC Shop), hỗ trợ đầy đủ cả tài khoản Cloud, Guest (`localFallback`) và chế độ fallback; khôi phục `position: static` cho `#modal-rename-char .ob-name-box` tránh lỗi ô nhập đè lên nút `Quay lại` / `Xác nhận` (từng bị `.ob-name-box { position: absolute }` của ClassSelect ảnh hưởng); đồng thời cập nhật `tests/wave4UiAndRigTests.ts`.
- **File chính đã sửa / thêm:** `src/ui/HeroProfileModal.ts`, `src/ui/pixelUiKit.ts`, `src/ui/HUD.ts`, `src/ui/DialogueModal.ts`, `src/ui/hudPreGameRedesign.css`, `src/ui/modalsRedesign.css`, `src/data/items.ts`, `src/i18n/vi.ts`, `src/net/supabaseCloudAuthApi.ts`, `src/game.ts`, `src/main.ts`, `index.html`, `style.css`, `supabase/functions/pixtel-api/itemCatalog.ts`, `tests/wave4UiAndRigTests.ts`, `DEV_LOG.md`, `public/data/wiki-catalog.json`, `public/data/wiki-changelog.json`.
- **Kiểm tra:** `npm run typecheck`, `npm run build:wiki`, `npm run build:server`, `npm test` (toàn bộ test suites + Redesign Typography + Wave 4 DOM assertions), `node scripts/check-secrets.mjs --strict`, triển khai Pages `pixtel.pages.dev` & nghiệm thu Playwright PC/Mobile.
- **Lưu ý / Handoff:** Đã đồng bộ tên `"Thẻ Đổi Tên"` trong `supabase/functions/pixtel-api/itemCatalog.ts` — triển khai lại Edge Function `pixtel-api` nếu muốn label JSON phản hồi trên Edge API khớp 100% chuỗi mới.
- **Bước tiếp theo:** Tiếp tục kiểm định in-game Co-op / Bang hội nếu bổ sung tính năng mới.

### [2026-12-06 17:58] — Antigravity — Sửa Vòng Lặp `308` Tại `/admin` Trong `_worker.js` Trên Cloudflare Pages
- **Commit / Branch:** `main` (nối tiếp `a1263be`)
- **Giai đoạn / Version:** `PIXTEL v4.3.4` — Hotfix Edge Routing (`/admin`)
- **Đã làm:** Giữ `mapPathToUpstream()` (`/admin` → `/admin.html`) riêng cho nhánh auto-sync GitHub Pages và khôi phục `localUrl.pathname = normalizedPath` trước `env.ASSETS.fetch(...)` trong `public/_worker.js`, tránh Pretty URLs của Cloudflare Pages chuyển hướng vòng lặp `/admin.html` → `308 /admin`.
- **File chính đã sửa / thêm:** `public/_worker.js`, `DEV_LOG.md`, `public/data/wiki-changelog.json`, `.brain/`.
- **Kiểm tra:** Chạy lại `build:wiki`, `brain lint`, `check-secrets --strict`, `npm test` và kiểm tra HTTP `/admin` → `200`, `/admin.html` → `308 → /admin → 200` trên `pixtel.pages.dev`.
- **Lưu ý / Handoff:** Không có.
- **Bước tiếp theo:** Nghiệm thu Playwright trực tiếp `/admin` + 6 tab Dashboard trên `https://pixtel.pages.dev/admin`.

### [2026-12-06 17:42] — Antigravity — Sửa Cổng Đăng Nhập GameMaster Admin (`/admin`) Trực Tiếp Trên Cloud (`pixtel-api` v8 · 201 Vật Phẩm)
- **Commit / Branch:** `main` (nối tiếp `6ade84e`, đồng bộ GitHub Pages + Cloudflare Pages `pixtel.pages.dev`)
- **Giai đoạn / Version:** `PIXTEL v4.3.4` — Cloud-Native GameMaster Admin Auth & Operations
- **Đã làm:**
  - **Bootstrap quyền Super Admin trên Postgres (`supabase/migrations/20261206101500_bootstrap_super_admin_user_roles.sql`):** Tạo và áp dụng migration gán `super_admin` trong `public.user_roles` cho `trunglegit`, `lukhachyaros`, `chu0n6` và `chu0n6-iot` (đã xác nhận `TrungLegit`, `lukhachyaros`, `chu0n6` đều có `role = 'super_admin'`).
  - **Edge Function `/api/admin/*` (`supabase/functions/pixtel-api/adminRoutes.ts`, `itemCatalog.ts`, `index.ts`):** Triển khai `pixtel-api` v8 (`ACTIVE`, `verify_jwt: false`) hỗ trợ đầy đủ `GET /api/admin/auth/providers`, luồng HMAC OAuth2 (`github`/`gitlab`/`forgejo`), xác thực Bearer `pxadm_*` hoặc Supabase JWT kèm đối chiếu `user_roles`/`super_admin_identities`, và toàn bộ dashboard endpoints (`/api/admin/me`, `/sessions`, `/overview`, `/players`, `/players/:id`, `/ban`, `/unban`, `/mute`, `/role`, `/items` đủ **201** vật phẩm gồm 16 vũ khí mở rộng mới từ `6ade84e`, `/items/:id/holders`, `PATCH /items/:id`, `/rewards/send`, `/rewards/history`, `/audit-logs`, `/monitoring/anomalies`).
  - **Chuyển `AdminApiClient` sang Cloud API mặc định (`src/admin/adminClient.ts`, `src/net/mailboxTypes.ts`, `src/net/accountClient.ts`):** Thay `hasDedicatedServerApi` / `getDedicatedServerApiBase` (`VITE_API_URL`) bằng `hasBackendApi` / `getApiBase` trỏ `pixtel-api`, bổ sung `"github"` vào `AdminOAuthProviderKind`, mở rộng `AccountClient` hỗ trợ OAuth `github | gitlab` nhưng vẫn giữ tương thích `loginWithGitLab()` và test `server/superAdminAuth.ts`.
  - **Làm mới màn hình đăng nhập Admin & Routing (`src/admin/main.ts`, `src/admin/admin.css`, `public/_worker.js`):** Hiển thị trạng thái `● CLOUD ONLINE`, gỡ thông báo lỗi đỏ `VITE_API_URL`, đưa form đăng nhập **Tên tài khoản hoặc Email + Mật khẩu** lên làm luồng chính kèm nút hiện/ẩn mật khẩu (`👁`) và đầy đủ luồng **Quên mật khẩu? / Đặt lại mật khẩu mới** (`requestPasswordReset`, `completePasswordReset`), đưa OAuth & URL Backend tùy chỉnh vào mục `Tùy chọn nâng cao`, và bổ sung map `/admin` → `/admin.html` trong `public/_worker.js`.
- **File chính đã sửa / thêm:** `supabase/migrations/20261206101500_bootstrap_super_admin_user_roles.sql`, `supabase/functions/pixtel-api/adminRoutes.ts`, `supabase/functions/pixtel-api/itemCatalog.ts`, `supabase/functions/pixtel-api/index.ts`, `src/net/mailboxTypes.ts`, `src/net/accountClient.ts`, `src/admin/adminClient.ts`, `src/admin/main.ts`, `src/admin/admin.css`, `public/_worker.js`, `DEV_LOG.md`, `.brain/`.
- **Kiểm tra:** Kiểm tra `pixtel-api` v8 (`GET /api/admin/auth/providers` → HTTP `200`, `approvedSuperAdminCount: 3`), `build:wiki` (`201` items), `brain sync/compact/lint/digest`, `check-secrets --strict`, `typecheck`, `npm test` (tất cả feature suites trên nền `6ade84e`), `build:server`, deploy Cloudflare Pages và Playwright live `/admin`.
- **Lưu ý / Handoff:** Muốn bật thêm nút `Đăng nhập Super Admin (GitHub/GitLab OAuth)` mà không cần gõ mật khẩu, cần cấu hình cặp secret `ADMIN_OAUTH_CLIENT_ID` & `ADMIN_OAUTH_CLIENT_SECRET` trên Supabase Edge Functions (và/hoặc bật Provider trong Supabase Auth). Hiện tại các Admin (`TrungLegit`, `lukhachyaros`, `chu0n6`) đăng nhập trực tiếp bằng Tên tài khoản hoặc Email + mật khẩu (hoặc `Quên mật khẩu?`).
- **Bước tiếp theo:** Deploy lên `https://pixtel.pages.dev/` và nghiệm thu trực tiếp cổng `/admin` + 6 tab Dashboard.

### [2026-12-06 02:02] — chu0n6-iot — PIXTEL v4.3.3: Hợp Nhất `v4.3.2`–`v4.3.3` (`pixtel-api` v6 / Mockups / VFX) Với 5 Danh Mục Trang Bị, 16 Vũ Khí Mở Rộng, Hầm Ngục Dungeon Quest & Sửa Lỗi Đa Nền Tảng
- **Commit / Branch:** `main` (hợp nhất `eb702e7` + `origin/main` `ec11866..4079813`)
- **Giai đoạn / Version:** `PIXTEL v4.3.3` — Merged Cloud & Carved-Bronze UI Parity (`--ui-*` / `pixtel-api` v6), Expansion Arsenal & Dungeon Quest Rooms
- **Đã làm (Done):**
  - **Hợp nhất an toàn `v4.3.2` / `4079813` / `v4.3.1` / `v4.3.0` / `v4.2.3` + `v4.2.1` Onboarding (`src/main.ts`, `src/ui/{HomeScreen,pixelCoreKit}.ts`, `src/net/supabaseCloudAuthApi.ts`, `supabase/functions/pixtel-api/liveRoutes.ts`, `server/coopServer.ts`, `public/{_headers,_worker.js}`):** Giữ trọn bộ `--ui-*` runtime resolver & worker `/assets/ui/*` rewrite + `pixtel-api` v6 public routes (`4079813`), UI Carved-Bronze `v4.3.0`, rAF/WebAudio crash resilience `v4.3.1`, hoạt ảnh Lướt `[Space]` & Kỹ năng `[E]` định hướng 5 Class (`v4.2.3`), `SupabaseCloudAuthApi` & Cloudflare auto-sync `v4.3.2`; chặn xung đột async `_restoreAccount()` của `HomeScreenUI` khi Onboarding bật, mở guard `/api/admin/*` độc lập không cần Supabase `accountVerifier`, và giữ quyền `microphone=(self)` trong `public/_headers`.
  - **16 Vũ Khí Mở Rộng Tier 2–5 & Đồng Bộ Atlas/Loot (`src/data/expansionWeapons.ts`, `scripts/production/generate_expansion_weapon_icons.mjs`, `src/assets/codixel-icons.{png,json}`, `src/data/equipments.ts`, `src/data/lootTables.ts`):** Bổ sung 4 vũ khí/Class cho `prism_knight`, `chroma_mage`, `bit_rogue`, `pixel_tinker` (Lv.6/12/18/24, `tradable: true`), giữ `EXOTIC_ITEMS` = 16 món, pack thêm 16 icon 24×24 vào `codixel-icons` (`202 -> 218` frames, 0 pixel lệch ở 202 frame cũ) và nối drop table cho 16 vũ khí mới cùng 6 món Ranger T3–T5.
  - **5 Danh Mục Trang Bị Dungeon Quest & Khóa Cấp (`src/data/types.ts`, `src/systems/inventorySystem.ts`, `src/systems/saveSystem.ts`, `src/ui/InventoryModal.ts`, `index.html`, `src/ui/modalsRedesign.css`):** Lớp UX 5 danh mục (`Weapons`, `Armors`, `Rings`, `Abilities`, `Cosmetics` kèm `Tiêu hao & N.Liệu` / `Tất cả`) tích hợp trực tiếp qua `#inv-quest-catbar` trên khung Carved-Bronze `v4.3.0` lẫn bố cục mobile, bảo toàn `EQUIP_SLOTS` + PaperDoll 4+4; khóa trang bị bằng `🔒 Cần LV.X` khi chưa đủ cấp (`canEquipItem`) nhưng vẫn cho Giao Dịch tự do; chọn/gắn Kỹ Năng `[E]` và Danh Hiệu/Hào Quang trong tab `Abilities` & `Cosmetics`.
  - **Phòng Tổ Đội, Phòng Giao Dịch & Phòng Hầm Ngục Dungeon Quest (`src/systems/dungeonRooms.ts`, `src/systems/combat.ts`, `src/game.ts`, `src/net/{protocol,coopClient}.ts`, `server/coopServer.ts`, `src/ui/CoopModal.ts`, `src/ui/HUD.ts`):**
    - 5 độ khó (`Easy..Nightmare`), **Hardcore (1 mạng chung · +35% EXP & Drop)** kèm cảnh báo người cấp thấp đứng sau, khóa cấp cứng theo `(dungeonId, difficulty)` trên cả client & server, và nút **`🎯 Chọn Hầm Ngục Kéo Cấp Tối Ưu`** (`getHighestUnlockedRunForLevel`).
    - Giữ **100% sức mạnh (`1.0×`)** cho người cấp cao kéo phụ bản trong Dungeon Rooms (giữ nguyên giảm sát thương `overLevelGap` ở map thường thế giới mở), chia **EXP & Vàng không chia đôi**, cộng **`+3%` EXP mỗi bạn bè trong phòng (tối đa `+30%`)**, rơi trang bị gắn `requiredLevel` theo cấp Dungeon, tách **3 bậc Phòng Giao Dịch (`Lv1/Lv12/Lv22`)**.
    - Triển khai **`Desert Temple (Legacy)`** sinh ngẫu nhiên **`3/4/5/6/7` phòng quái** + phòng Spawn & Boss cố định, kèm sự kiện **`Khô Gà Shisa`** tỷ lệ **`1/3` (~33.33%)** tối đa 1 lần mỗi lượt tại vị trí quái cuối cùng khi dọn phòng.
  - **Vá Lỗi Thực Chiến Voice Chat, Co-op Activities, Class Switch & Mobile/iPad (`src/net/voiceChatManager.ts`, `src/systems/coopActivities.ts`, `src/game.ts`, `src/ui/{CoopModal,InventoryModal,MobileTouchUI,ChatPanel,HUD}.ts`, `src/ui/{hudPreGameRedesign,modalsRedesign,pixelUiKit}.css`, `style.css`):** Sửa offer deadlock WebRTC Voice Chat (`BUG-V41-02`), sửa `this.gainXp` (`BUG-V41-01`), đảm bảo tọa độ đi được cho `elemental_pads`/`obby_gauntlet` & scale quái theo map (`BUG-V41-04`), sửa `switchClassInTown` (`!isFtueUnarmedStashMode`), thêm `lastRenderSig` chống reset DOM 10Hz (`BUG-V41-03`), thêm `#touch-btn-ptt` Push-To-Talk & `#touch-interact-sub`, xóa nút `THẢ 1` trùng ở `qty=2` (`BUG-V41-10`), giữ khoảng cách an toàn cho `#hud-dungeon-pill` / `#game-chat` / `#touch-joy-zone` trên Mobile Landscape, và sửa xung đột CSS ẩn `.inv-compact-detail:not(.inv-mobile-sheet)` trên tablet/iPad `1024×768` để `#inv-sheet-scrim` không chặn `#inv-sheet-close`.
- **File chính đã sửa / thêm:** `src/data/{types,expansionWeapons,equipments,lootTables}.ts`, `scripts/production/generate_expansion_weapon_icons.mjs`, `src/assets/codixel-icons.{png,json}`, `src/systems/{dungeonRooms,inventorySystem,combat,saveSystem,coopActivities}.ts`, `src/net/{protocol,coopClient,voiceChatManager,supabaseCloudAuthApi}.ts`, `server/coopServer.ts`, `supabase/functions/pixtel-api/liveRoutes.ts`, `src/game.ts`, `src/main.ts`, `src/ui/{InventoryModal,CoopModal,HUD,MobileTouchUI,ChatPanel,HomeScreen,pixelCoreKit}.ts`, `src/ui/{hudPreGameRedesign,modalsRedesign,pixelUiKit}.css`, `style.css`, `index.html`, `public/{_headers,_worker.js}`, `tests/{dungeonRoomsAndSlotsTests,featureTests}.ts`, `DEV_LOG.md`.
- **Kiểm tra (Verified):** Đã chạy đầy đủ sau hợp nhất `4079813`: `npm run typecheck`, `npm run export:map-drops` (`95` bảng, `1293` dòng, `155` item, `0` gaps), `npm run build:wiki` (`201` items, `27` enemies, `10` maps), `npm test` (**ALL 134/134 FEATURE SUITES PASSED CLEANLY!**), `npm run build`, `npm run build:server` (`dist-server/coopServer.mjs`), `npm run deploy:check` (`Verified 15/15 production artifacts inside dist/.`, `Secret scan passed`), và Playwright 3 nền tảng (`PC 1280×720 / 1920×1080 + 2P WS Co-op`, `Android 390×844 / 667×375`, `iPhone/iPad 844×390 / 1024×768`) đều thoát `0` với `errors: []`, `overlaps: []`, `oob: []`, `docOverflowX: 0`, `smallTouchTargets: []`, `smallIosInputs: []`.
- **Lưu ý / Handoff:** Push `main` sẽ kích hoạt đồng bộ tự động GitHub Actions / `_worker.js` sang `https://pixtel.pages.dev/`. Trên VM cục bộ `npm run deploy:check` xác nhận đủ artifacts sẵn sàng; để chạy `wrangler pages deploy` trực tiếp ngoài CI cần có `CLOUDFLARE_API_TOKEN` & `CLOUDFLARE_ACCOUNT_ID`.
- **Gợi ý bước tiếp theo:** Kiểm tra runtime trực tiếp trên `https://pixtel.pages.dev/` sau khi pipeline Pages hoàn tất deploy commit `v4.3.3`.

### [2026-12-06 16:05] — Antigravity — Sửa Lỗi Live `--ui-*` Asset 404, Public Item Overrides & `check-name` Khách/Cloud (`pixtel-api` v6)
- **Commit / Branch:** `main` (`4079813`, nối tiếp `ec11866`)
- **Giai đoạn / Version:** `PIXTEL v4.3.3` — Zero-Error Production Parity Hotfix
- **Đã làm (Done):**
  - **1. Sửa 20× `404` biến CSS `--ui-*` trên production (`index.html`, `src/ui/pixelCoreKit.ts`, `public/_worker.js`):** Loại bỏ 79 khai báo `--ui-*: url("./ui/*.png")` khỏi inline `<style>` trong `index.html` (tránh Vite tách vào `dist/assets/main-*.css` khiến trình duyệt tìm sai đường dẫn `/assets/ui/*.png`); chuyển sang mảng `UI_ASSET_CSS_VARS` phân giải qua `new URL("ui/...", document.baseURI)` trong `initPixelUiCore()`, kèm quy tắc rewrite `/assets/ui/* -> /ui/*` trên Cloudflare Pages Worker `_worker.js`.
  - **2. Sửa `401` kiểm tra tên nhân vật khi chơi Khách & chế độ công khai (`src/net/supabaseCloudAuthApi.ts`, `supabase/functions/pixtel-api/liveRoutes.ts`):** Cho `SupabaseCloudAuthApi.checkName()` bỏ qua gọi mạng khi `sess?.kind === "guest"` (validate cục bộ) và đưa `POST /api/auth/check-name` vào `handlePublicLiveRoutes` kèm đọc Bearer tùy chọn để kiểm tra trùng tên ngay cả khi người dùng tạo nhân vật trước khi đăng nhập.
  - **3. Mở public route `GET /api/items/overrides` và deploy `pixtel-api` v6 (`supabase/functions/pixtel-api/liveRoutes.ts`):** Đưa `GET /api/items/overrides` vào `handlePublicLiveRoutes` đọc `item_catalog_overrides` không cần phiên đăng nhập, loại bỏ lỗi `401` khi khởi động game; đã deploy `pixtel-api` v6 (`ACTIVE`) lên Supabase `evdjkyqvohdisonvhfmv` và xác minh HTTP `200` + CORS `https://pixtel.pages.dev`.
- **File chính đã sửa / thêm:** `index.html`, `src/ui/pixelCoreKit.ts`, `public/_worker.js`, `src/net/supabaseCloudAuthApi.ts`, `supabase/functions/pixtel-api/liveRoutes.ts`, `DEV_LOG.md`, `public/data/wiki-changelog.json`, `.brain/*`
- **Kiểm tra (Verified):** `npm run export:map-drops` (95 tables, 1148 rows, 0 gaps), `npm run build:wiki` (185 items, 117 changelog entries, 32 sitemap URLs), `npm run typecheck`, `npm test` (**ALL 132/132 suites PASS**), `npm run build:server` (`dist-server/coopServer.mjs`), và curl live `pixtel-api` v6 (`GET /api/items/overrides` `200`, `POST /api/auth/check-name` `200`).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** 5 hàm PL/pgSQL có chứa `DELETE` (`disband_guild_atomic`, `guild_vault_transfer_atomic`, `rollback_event_claim_atomic`, `rollback_event_shop_buy_atomic`, `cleanup_expired_*`) giữ nguyên trong file migration gốc cho `supabase db push`/Dashboard SQL Editor.
- **Gợi ý bước tiếp theo (Next Steps):** Đẩy commit lên `origin/main` và triển khai bản `dist/` mới nhất lên `https://pixtel.pages.dev/`, kiểm tra Playwright headless `0` console error / `0` HTTP >= 400.

### [2026-12-06 15:30] — Antigravity — Đồng Bộ GitHub ↔ Cloudflare Pages (`pixtel.pages.dev`), Supabase DB & Edge Function `pixtel-api` v5
- **Commit / Branch:** `main` (nối tiếp `54430bc` & hợp nhất `063a83d`)
- **Giai đoạn / Version:** `PIXTEL v4.3.2` — Full Production Cloud Parity, Database Sync & GitHub Auto-Sync
- **Đã làm (Done):**
  - **1. Áp dụng đủ 17 migrations & dữ liệu khởi tạo trên Supabase (`evdjkyqvohdisonvhfmv`):** Áp dụng tuần tự 9 migrations còn thiếu (`20261206075302` → `20261206080943`: loot pity/logs, trade escrow, guild core/vault/missions, mailbox, attendance, events, giftcodes, cloud auth fallback) và seed sẵn sự kiện `ev_chroma_festival_2026` cùng 2 giftcode công khai `AETHEL16`, `PIXTEL2026`.
  - **2. Nâng cấp & deploy live Edge Function `pixtel-api` v5 (`supabase/functions/pixtel-api/liveRoutes.ts`, `index.ts`):** Bổ sung origin `https://trunglegit.github.io`, `/api/v1/servers` song song `/api/servers`, các route công khai (`/api/leaderboard`, `/api/guilds/rankings`, `/api/guilds`, `/api/events/active`, `/api/giftcodes/public`) và các route xác thực (check-name, gộp `/api/mailbox*` + `/api/mail*`, điểm danh `/api/attendance*`, nhận nhiệm vụ/mốc/shop sự kiện `/api/events/:id/*`, `/api/giftcodes/redeem`, `/api/loot/*`, `/api/guilds/me`).
  - **3. Kết nối Cloud Shards & `SupabaseCloudAuthApi` trong luồng Onboarding (`src/data/servers.ts`, `src/net/supabaseCloudAuthApi.ts`, `src/main.ts`, `src/systems/sessionStore.ts`):** Expose 5 server trực tuyến `aethel-1..aethel-5` dùng Supabase Cloud mặc định khi không chạy Dedicated Server (`VITE_SERVER_URL`), chuyển `SessionStore` mặc định sang shard đầu tiên (`aethel-1`) khi có Cloud URL, nối `HttpCloudSaveProvider`, `MailboxClient`, `configureSocialAccount`, `syncServerLootState` và Cloud Gateway chat khi đăng nhập tài khoản thật, hỗ trợ Guest nâng cấp `linkEmail`, và chuẩn hóa đọc `VITE_SUPABASE_ANON_KEY || VITE_SUPABASE_PUBLISHABLE_KEY`.
  - **4. Cấu hình Cloudflare Pages & cơ chế tự đồng bộ mọi commit GitHub sang `pixtel.pages.dev` (`public/_worker.js`, `.github/workflows/deploy-pages.yml`, `scripts/deploy.mjs`, `public/_headers`):**
    - Sửa `public/_headers` cho phép `Permissions-Policy: camera=(), microphone=(self), geolocation=()` tương thích Voice Chat Co-op.
    - Tạo `public/_worker.js` chuẩn hóa route `/PixTel/` & `/wiki`, kiểm tra `/version.json` của `https://trunglegit.github.io/PixTel/version.json` theo cache edge 60 giây và tự đồng bộ asset mới nhất mỗi khi GitHub đẩy commit mới lên `main`.
    - Khôi phục `.github/workflows/{deploy-pages,deploy-server,keepalive,backup}.yml`, cập nhật `scripts/deploy.mjs` xuất `dist/version.json`, cấu hình `build_config` & env Supabase công khai trên Cloudflare Pages project `pixtel`, và cập nhật `tests/onboardingTests.ts` + `tests/phase6WikiTests.ts`.
- **File chính đã sửa / thêm:** `supabase/functions/pixtel-api/index.ts`, `supabase/functions/pixtel-api/liveRoutes.ts`, `src/net/authApi.ts`, `src/net/accountClient.ts`, `src/data/servers.ts`, `src/systems/sessionStore.ts`, `src/net/supabaseCloudAuthApi.ts`, `src/main.ts`, `public/_headers`, `public/_worker.js`, `package.json`, `scripts/check-secrets.mjs`, `scripts/deploy.mjs`, `.github/workflows/deploy-pages.yml`, `.github/workflows/deploy-server.yml`, `.github/workflows/keepalive.yml`, `.github/workflows/backup.yml`, `tests/onboardingTests.ts`, `tests/phase6WikiTests.ts`, `DEV_LOG.md`, `public/data/wiki-changelog.json`
- **Kiểm tra (Verified):** `node scripts/check-secrets.mjs --strict` (714 files clean), `npm run export:map-drops`, `npm run build:wiki`, `npm run typecheck`, `npm test` (`131/131` suites passed cleanly), `npm run build:server` (`dist-server/coopServer.mjs`).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** 5 hàm PL/pgSQL có chứa `DELETE` (`disband_guild_atomic`, `guild_vault_transfer_atomic`, `rollback_event_claim_atomic`, `rollback_event_shop_buy_atomic`, `cleanup_expired_*`) bị bỏ qua khi áp dụng qua MCP do hạn chế `DELETE` elicitation; file migration gốc trong repo giữ nguyên để chạy qua `supabase db push` hoặc Dashboard SQL Editor khi cần.
- **Gợi ý bước tiếp theo (Next Steps):** Thêm `CLOUDFLARE_API_TOKEN` vào GitHub Secrets nếu muốn CI deploy trực tiếp Cloudflare Pages, và kiểm tra runtime trên `https://pixtel.pages.dev/`.

### [2026-12-06 00:41] — Antigravity — Khắc Phục Lỗi Đứng Hình / Crash Giữa Trận (rAF Error Boundary, WebAudio, Pixelfx & Modal Recovery)
- **Commit / Branch:** `main` (nối tiếp `2f1ba8d`)
- **Giai đoạn / Version:** `PIXTEL v4.3.1` — Runtime Crash & Mid-Combat Freeze Resilience Hotfix
- **Đã làm (Done):**
  - **1. Cách ly lỗi vòng lặp game & phục hồi trạng thái (`src/game.ts`, `src/systems/combat.ts`):** Bọc `bgm` sync, `_update(dt)` và `_render()` trong 3 khối `try/catch` độc lập tại `PixTelOpenWorldGame.startLoop()` (kèm `_loopStarted` idempotency guard) để `requestAnimationFrame(tick)` luôn được lên lịch tiếp ngay cả khi có ngoại lệ đột xuất; thêm `recoverFromFrameError()` tự khôi phục tọa độ/HP/Stamina `NaN`, dọn entity lỗi, đồng bộ `activeBossLock`, reset transform/composite của canvas 2D và gọi `vfx.clearLive()`; đồng thời chặn `NaN` sát thương/HP trong `CombatSystem.damageEnemy` và `_executePairReaction` để quái không bao giờ kẹt trạng thái bất tử `NaN`.
  - **2. Gia cố WebAudio (`src/audio/chiptuneSynth.ts`, `src/audio/bgmSequencer.ts`):** Thêm kiểm tra `Number.isFinite(...)`, kẹp dải an toàn cho tần số/âm lượng/thời lượng (`tone`, `noise`, `_playBuffer`, `playVoice`) và bọc `try/catch` quanh lệnh lên lịch `AudioContext`/`OscillatorNode` tránh sập vòng lặp khi đổi track `boss -> meadow` hoặc phát dồn hiệu ứng lúc diệt Boss + lên cấp; bổ sung guard `typeof window.addEventListener === "function"` / `typeof document.addEventListener === "function"` trong `_bindMobileAutoUnlock()`.
  - **3. Chặn vòng lặp vô hạn & `NaN` trong `pixelfx` / `VfxManager` (`src/vfx/pixelfx/core/painter.js`, `src/vfx/pixelfx/fx/ui/level-up.js`, `fx/lightning/_lib.js`, `fx/melee/_lib.js`, `fx/impacts/_lib.js`, `fx/scifi/_lib.js`, `src/vfx/vfxManager.ts`):** Chặn tọa độ `NaN`/`±Infinity`, kẹp vùng vẽ & giới hạn `maxSteps` cho `for (;;)` trong `Painter.line()`, `Painter.each()`, `Painter.place()`; chặn chia `0` (`sp > 1e-6`) trong `drawRush` của `ui/level-up.js`; thêm cận lặp an toàn cho `zigzag`, `smear` (chuyển sang công thức modulo `O(1)`), `cracks`, `walk`, `Ghosts.state`; và thêm `clearLive()` + `try/catch` từng effect ở `VfxManager.update()`/`drawLayer()` để loại bỏ effect lỗi mà không giết chết renderer.
  - **4. Phục hồi tải dynamic modal (`src/utils/modalErrorRecovery.ts`, `src/main.ts`):** Bổ sung `isChunkLoadError()` và `handleAsyncModalLoadFailure()` trong `onModalChange` để khi lỗi tải chunk (`[I]`, `[M]`, `[J]`...) xảy ra, game tự đặt lại `game.setModal(null)` và hiện toast cảnh báo thay vì kẹt `activeModal !== null` khóa cứng toàn bộ điều khiển.
  - **5. Bộ test hồi quy (`tests/crashResilienceTests.ts`, `tests/featureTests.ts`):** Thêm Suite 43 (`runCrashResilienceTests`) kiểm chứng `Painter` `NaN`/`Infinity`, `zigzag`/`smear`/`ui/level-up`, `VfxManager` cô lập lỗi, WebAudio ném ngoại lệ, kịch bản giết Boss + lên cấp `Lv.6 -> Lv.7` + khôi phục `NaN`, và khôi phục lỗi tải chunk modal.
- **File chính đã sửa / thêm:** `src/game.ts`, `src/main.ts`, `src/utils/modalErrorRecovery.ts`, `src/systems/combat.ts`, `src/vfx/vfxManager.ts`, `src/vfx/pixelfx/core/painter.js`, `src/vfx/pixelfx/fx/ui/level-up.js`, `src/vfx/pixelfx/fx/lightning/_lib.js`, `src/vfx/pixelfx/fx/melee/_lib.js`, `src/vfx/pixelfx/fx/impacts/_lib.js`, `src/vfx/pixelfx/fx/scifi/_lib.js`, `src/audio/chiptuneSynth.ts`, `src/audio/bgmSequencer.ts`, `tests/crashResilienceTests.ts`, `tests/featureTests.ts`, `DEV_LOG.md`, `.brain/*`.
- **Kiểm tra (Verified):** `npm run typecheck` (thoát `0`), `npm test` (**ALL 131/131 suites PASS**, gồm Suite 43 `Crash Resilience`), `npm run build` (`vite build` thành công sau `7.07s`), `node scripts/check-secrets.mjs --strict` (`707` files, thoát `0`), và kiểm thử trình duyệt trực tiếp Playwright trên `http://127.0.0.1:5173/?demo=v31&open=none` (hạ `boss_xing_warden` + `thorn_archer`, lên `Lv.7`, `activeBossLock: null`, mở/đóng `[I]/[M]/[J]/[ESC]`, `45` frame `requestAnimationFrame` tiếp nối, `0` `pageerror` / `0` `consoleErrors`).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có breaking change về dữ liệu save, cân bằng chỉ số hay giao diện UI.
- **Gợi ý bước tiếp theo (Next Steps):** Theo dõi log console người chơi hoặc chạy `npm run deploy:pages` nếu muốn cập nhật bản vá này lên môi trường production Cloudflare Pages.

### [2026-12-05 23:02] — Antigravity — Đại Tu UI 16-Bit Adaptive PC/Mobile & Pixel VFX Khớp 7 Mockup HD (1024×571)
- **Commit / Branch:** `main` (nối tiếp `6e96105` trên nền `2d527a5`)
- **Giai đoạn / Version:** `PIXTEL v4.3.0` — 16-Bit Adaptive PC/Mobile UI & Pixel VFX Overhaul (Zero Gameplay/Data/Net/Test Edits)
- **Đã làm:**
  - **1. Hệ thống Core Pixel UI & Pixel VFX (`src/ui/pixelCoreKit.ts`, `src/ui/pixelCoreKit.css`, `src/main.ts`, `public/ui/`, `style.css`):** Trích xuất `79` texture/icon PNG (`public/ui/*.png`) và bảng màu chuẩn (`tools/extracted_palette.json`) từ `7` mockup HD `1024×571` (`docs/ui-reference/*.png`); triển khai bộ khung đồng chạm khắc 9-slice, rãnh nhập liệu tối, 4 nhóm nút (`btn_gold`, `btn_dark`, `btn_crimson`, `btn_blue_travel`), hiệu ứng Pixel VFX qua `initPixelUiCore()`, khóa font `Pixelify Sans` / `Be Vietnam Pro`, loại bỏ hoàn toàn `backdrop-filter` và bật `image-rendering: pixelated`.
  - **2. Pre-Game & Loading (`LoginScreen.ts`, `LoadingScreen.ts`, `ClassSelect.ts`, `hudPreGameRedesign.css`):** Đồng bộ `?room=CODE` trên Login & bỏ fallback canvas xẻ đôi tại `1024×571`, hoàn thiện cảnh đồng cỏ phục hồi + `THE ERASER` + chiến binh tiền cảnh cùng chuỗi `Mẹo:` phân biệt PC/Mobile ở `#screen-loading`, tinh chỉnh hướng dẫn giới tính và tooltip kỹ năng không che nhân vật ở `#screen-class-select`.
  - **3. HUD & Mobile Ergonomics (`HUD.ts`, `MobileTouchUI.ts`, `pixelUiKit.css`):** Sửa `MobileTouchUI.ts` yêu cầu `"ontouchstart" in window` kèm ngưỡng cạnh ngắn/rộng để giữ thanh kỹ năng PC trên laptop màn hình cảm ứng; bổ sung vùng chạm `>= 44×44px` (`::after`) cho `#hud-plate-toggle` & `#hud-btn-menu-toggle`, cơ chế gập mở `#hud-party-box` & tracker tránh đè lấn trên `844×390` / `390×844` và ẩn huy hiệu phím tắt `[I]`/`[M]`/`[F]` trên Mobile.
  - **4. Inventory, Quest & World Map (`InventoryModal.ts`, `ItemReviewTooltip.ts`, `DialogueModal.ts`, `QuestJournalModal.ts`, `WorldMapModal.ts`, `modalsRedesign.css`):** Đóng khung 2 cột kho đồ + chống cắt nút `TRANG BỊ TỐT NHẤT` / footer trên landscape & portrait, bổ sung chuột phải trang bị nhanh, tooltip bám mép thông minh (`ItemReviewTooltip.ts`) và bottom sheet khi chạm Mobile; cuộn giấy nhiệm vụ/cửa hàng 4 tab sổ; và bản đồ thế giới tích hợp sidebar 2 panel bên trái cho 10 bản đồ (`WorldMapModal.ts`) + kéo/thu phóng cảm ứng.
  - **5. Bộ Kiểm Định HD & 4 Viewport (`tools/ssim_eval.py`, `tools/ui-compare.mjs`, `tools/verify-viewports.mjs`):** Cập nhật mặt nạ `1024×571` và đánh giá SSIM/diff trực quan qua `ui-compare.mjs` (`1_login` `96.34%`, `2_loading` `98.15%`, `3_class_select` `81.98%` UI-SSIM; kèm diff trực quan 4 màn hình live) và kiểm định Playwright 4 viewport (`1920×1080`, `1280×720`, `844×390`, `390×844`).
- **File chính đã sửa / thêm:** `index.html`, `src/main.ts`, `style.css`, `src/ui/pixelCoreKit.ts`, `src/ui/pixelCoreKit.css`, `src/ui/pixelUiKit.css`, `src/ui/hudPreGameRedesign.css`, `src/ui/modalsRedesign.css`, `src/ui/LoginScreen.ts`, `src/ui/LoadingScreen.ts`, `src/ui/ClassSelect.ts`, `src/ui/HUD.ts`, `src/ui/MobileTouchUI.ts`, `src/ui/InventoryModal.ts`, `src/ui/ItemReviewTooltip.ts`, `src/ui/DialogueModal.ts`, `src/ui/QuestJournalModal.ts`, `src/ui/WorldMapModal.ts`, `public/ui/*` (`79` PNG), `docs/ui-reference/*`, `tools/*`, `DEV_LOG.md`, `public/data/wiki-changelog.json`, `.brain/*`. (**0 file** trong `src/systems/*`, `src/data/*`, `tests/*`, `server/*` bị sửa).
- **Kiểm tra:** `npm run typecheck` (exit 0), `npm test` (ALL 130/130 suites PASS), `npm run build` (`347` modules, exit 0), `node scripts/check-secrets.mjs --strict` (`705` files, exit 0), `node tools/ui-compare.mjs` (`1024×571`, 0 page/console errors) và `node tools/verify-viewports.mjs` (`1920×1080`, `1280×720`, `844×390`, `390×844` — PASS, `0` issues).
- **Lưu ý / Handoff:** Chỉ thay đổi lớp trình bày UI, tài nguyên ảnh, công cụ kiểm định và tài liệu; chưa `git push` lên remote.
- **Gợi ý bước tiếp theo:** Kiểm tra tổng quan diff & screenshot kiểm định trước khi `git push origin main`.

### [2026-12-05 19:45] — Antigravity — Đại Tu Thuần Lớp Trình Bày UI Khớp 7 Ảnh Mockup (Carved-Bronze 16-Bit)
- **Commit / Branch:** `d20c191`, `c6c424d`, `0d1d8af`, `0f77ac3`, `9392877`, `56f16d5`, `66f8e3f` (`main`, từ nền `2d527a5`)
- **Giai đoạn / Version:** `PIXTEL v4.2.2` — UI Presentation Overhaul (Zero Logic/Data/Net/Test Edits)
- **Đã làm:**
  - **1. ClassSelect (`d20c191` — `ui: class-select match mockup`):** Sân khấu bệ đá + hào quang cyan, khay chọn nhân vật ngang cuộn được (giữ đủ 5 Class gồm `Chroma Ranger`) kèm thẻ vàng đồng bên phải hiển thị chỉ số thật, 4 ô skill pixel + chi tiết, nút vàng `VÀO THẾ GIỚI`, giữ trọn giới tính Nam/Nữ, xem `[E]/[Q]` và kiểm tra tên realtime.
  - **2. HUD (`c6c424d` — `ui: hud match mockup`):** Bảng anh hùng viền vàng đồng góc trên-trái (`52×52` chân dung bán thân `_drawBustPortrait`, `[Lv.X]`, 3 thanh `HP`/`ST`/`XP`, nút gập `#hud-plate-extra`), hộp Co-op tổ đội bên trái (`#hud-party-box`), cụm minimap tròn đồng + `☰` ngăn công cụ gọn `#hud-toolbar` + khung `NHIỆM VỤ [J]` góc phải, và thanh hotbar 2 hàng phía dưới (`[1]..[4]`, `[E]`, `[Q]`, nút tròn `AUTO` + `I`/`K`/`SPACE`).
  - **3. Inventory & Tooltip (`0d1d8af` — `ui: inventory match mockup`):** Khố đồ 2 cột viền đồng: nhân vật 2x đứng trên bệ đá giữa 4+4 ô trang bị (`#modal-inventory`), bảng chỉ số + `✨ TIỀM NĂNG` gập gọn + nút vàng `TRANG BỊ TỐT NHẤT`, lưới túi 6 cột, thanh lọc gập `⚙ Bộ lọc & Mở túi`, mở lại hover/tap `ItemReviewTooltip` khung đồng tối trên thẻ túi, và thanh chân `Bán nhanh` / `ĐÓNG [I]`.
  - **4. Quest / Dialogue (`0f77ac3` — `ui: quest-dialogue match mockup`):** Chân dung NPC `96×96` chi tiết (`paintDetailedNpcBust`), hộp thoại đồng ở đáy, cuộn giấy **Parchment Scroll** ở giữa (Tiêu đề, mục tiêu thật, `Quà:` + 3 giếng thưởng `EXP`/`Vàng`/`Trang bị`), tab sổ phải (`Nhiệm vụ`/`Cửa hàng`/`Dịch vụ`/`Hồi ký`), nút vàng `NHẬN NHIỆM VỤ`/`TRẢ NHIỆM VỤ` + đỏ `TỪ CHỐI` (giữ nguyên toàn bộ `[data-buy]`, `.is-affordable`), đồng bộ phong cách đồng-giấy cho `#modal-journal`.
  - **5. WorldMap (`9392877` — `ui: world-map match mockup`):** Vẽ bản đồ lục địa da cừu cổ `560×360` pixelated (`Thị Trấn Khởi Nguyên`, đảo `Đồng Cỏ Xám`, `Rừng Thạch Anh`, `Hầm Mỏ Hổ Phách`, `Phế Tích Vô Sắc`, đinh ghim Điểm Tham Chiếu thật và vị trí người chơi live) kèm ngăn kéo gập `#wmap-drawer` giữ đủ cả 10 bản đồ.
  - **6. Login (`56f16d5` — `ui: login match mockup`):** Cảnh nền bầu trời xám đổ nát + tháp cổ + cây khô bên trái đối lập cột cầu vồng 7 sắc đâm nát mặt đất bên phải, logo `PIXTEL 16-BIT`, thẻ đồng nhập `Tài khoản`/`Mật khẩu` trực tiếp + nút vàng `ĐĂNG NHẬP`, nút `ĐĂNG KÝ`/`QUÊN MẬT KHẨU` (tự rơi về `#modal-auth`/Guest nếu trống), nút `Phòng Co-op` gập gọn đồng bộ `?room=CODE`, nhãn `Máy chủ:` + `Phiên bản`.
  - **7. Loading (`66f8e3f` — `ui: loading match mockup`):** Thêm màn hình thuần trình bày `#screen-loading` (`src/ui/LoadingScreen.ts`), vẽ bóng khổng lồ `THE ERASER` giữa đồng cỏ xanh phục hồi + chiến binh quay lưng trong đám cỏ tiền cảnh, huy hiệu vùng trên-trái, thanh tiến độ vàng đồng + `Mẹo:` phía dưới, gắn mượt trước khi vào game (no-op ở Node).
- **File chính đã sửa/thêm:** `index.html`, `style.css`, `src/ui/hudPreGameRedesign.css`, `src/ui/modalsRedesign.css`, `src/ui/ClassSelect.ts`, `src/ui/HUD.ts`, `src/ui/InventoryModal.ts`, `src/ui/ItemReviewTooltip.ts`, `src/ui/DialogueModal.ts`, `src/ui/WorldMapModal.ts`, `src/ui/LoginScreen.ts`, `src/ui/pixelLogo.ts`, `src/ui/LoadingScreen.ts` (tổng 13 file chỉ thuộc lớp UI; **0 file** logic/combat/data/net/server/tests bị thay đổi).
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `npm test` (**ALL 130/130 suites PASS**, bao gồm `redesignFontTests` & `wave4UiAndRigTests`), `npm run build` (`344 modules`, exit 0), `node scripts/check-secrets.mjs --strict` (604 files, 0 findings), và Playwright E2E full flow qua cả 7 màn hình + `?room=PX99` + mobile `844×390` & `390×844` (`0` console/page errors).
- **Lưu ý / Handoff:** Giữ nguyên font offline `Pixelify Sans` / `Be Vietnam Pro`, sửa toàn bộ chữ tiếng Việt chuẩn có dấu thay cho chữ AI méo trong ảnh tham chiếu, giữ nguyên canvas `480×270`, tất cả ID/hotkey và tính năng gốc (5 Class, 10 bản đồ, 25 nhiệm vụ, cửa hàng/dịch vụ, mobile Twin-Stick). Chưa push remote theo yêu cầu kiểm tra trước khi push.
- **Gợi ý bước tiếp theo:** Rà soát trực quan trong artifact `ui_mockup_comparison.md` hoặc chạy `npm run dev` kiểm tra trực tiếp trước khi push lên remote.

### [2026-12-06 08:15 UTC] — `chu0n6-iot` — Đại Tu Hoạt Ảnh Lướt `[Space]` & Kỹ Năng Vũ Khí `[E]` Trực Quan, Sinh Động (Xóa Bỏ Hoàn Toàn Hiệu Ứng Vòng Xanh Chung Chung)
- **Commit / Branch:** `main` (nối tiếp `3d18052` · `PIXTEL v4.2.3`)
- **Giai đoạn / Version:** `PIXTEL v4.2.3 (Visceral [Space] Dash & [E] Skill Animation & VFX Overhaul)`
- **Đã làm (Done):**
  - **Loại bỏ triệt để mọi hiệu ứng "vòng xanh" (`PAL.cyber` ring/dome) lặp lại khi nhấn `[Space]` hoặc `[E]` (`src/systems/combat.ts`, `src/game.ts`, `src/graphics/createScene.ts`, `src/vfx/pixelfx/fx/pixtel/*.js`):**
    - Gỡ bỏ `death-poof` (`poofMod` bung vòng khói + sao xanh cyan) khỏi `performDash()` và gói đồng bộ Co-op `_broadcastHeroFx("dash")`; gỡ bỏ vòm xanh tĩnh `impacts/shield-block` trên `ws_shield_bash` / `ws_prism_judgment`; gỡ bỏ vòng nổ xanh `explode-plasma` trên `ws_arcane_nova`, `ws_pulse_grenade` & dư ảnh `afterimage`; gỡ bỏ vòng đếm ngược cyan `p.arc` + `p.ring` trong `pixtel/frame-skip.js` và vòng tụ `p.ring` + ghi đè `PAL.cyber` trên `firePrismBeam()`.
  - **Làm lại toàn diện hoạt ảnh Lướt `[Space]` theo cá tính riêng từng Class + Chuỗi Tàn Ảnh Không Gian Thực (`src/graphics/pixelfxHeroModels.ts`, `src/graphics/paperDoll.ts`, `src/game.ts`, `src/vfx/pixelfx/fx/pixtel/dash-burst.js`):**
    - Thiết kế **4 nhịp pose xương 3D (`wf = 0..3`) riêng cho cả 5 Class** khi Lướt: **Prism Knight** tỳ khiên huých vai lao tới, **Chroma Mage** bay lơ lửng kiểu sao chổi nhấc chân khỏi đất, **Bit Rogue** cúi rạp sát đất vạt đôi dao găm ra sau như cánh én, **Chroma Ranger** bật nhảy co gối lướt gió cầm cung sẵn sàng, **Pixel Tinker** trượt giày phản lực ghìm súng phía trước.
    - Bổ sung bộ đệm **`dashEchoes` không gian thế giới (`src/game.ts`)** kết hợp bóng kép phân sắc trong `drawPixelfxHero()`, vẽ các bóng tàn ảnh pixel đổi màu theo đúng Class lưu lại dọc quỹ đạo di chuyển thực tế.
    - Chế tác module `pixelfx` định hướng mới **`pixtel/dash-burst.js`** (lưỡi gió cánh én xé không khí + dải xoắn ốc + 4 vệt xé gió sắc lẹm + bụi đất bắn ngược phía sau, nướng sẵn 5 preset `dash-knight/mage/rogue/tinker/ranger` vào `FxAtlas` không tốn CPU trên Mobile).
  - **Đại tu hoạt ảnh & hiệu ứng Kỹ Năng Vũ Khí `[E]` cho cả 5 Class + Màn hình Xem Trước `[E]` (`src/vfx/pixelfx/fx/pixtel/{shield-slam,arcane-burst,ranger-shot,frame-skip,compile-turret,prism-beam}.js`, `src/vfx/vfxManager.ts`, `src/systems/combat.ts`, `src/graphics/createScene.ts`):**
    - **Prism Knight:** Tách riêng pose `"beam"` cận chiến để Hiệp Sĩ thực sự dậm chân tỳ khiên đâm kiếm thay vì giật lùi như bắn súng; chế tác **`pixtel/shield-slam.js`** phóng huy hiệu khiên hoàng kim + 2 sóng xung kích hình nón vàng-lửa hướng thẳng về phía trước kèm 3 vết nứt đất và tia `prism-beam` 7 sắc cầu vồng thật.
    - **Chroma Mage:** Chế tác **`pixtel/arcane-burst.js`** bung trận đồ Lục Giác Tinh xoay trên mặt đất + cột ma lực vút thẳng lên trời thu mảnh mượt mà + 6 trụ pha lê 2.5D trồi lên quanh pháp sư.
    - **Bit Rogue:** Thiết kế lại **`pixtel/frame-skip.js`** với phân thân Shinobi cầm song đao bị nhiễu sóng đỏ-tím, 4 phi tiêu khóa mục tiêu chụm vào tâm rồi chém toạc chữ **`X` song kiếm** 2 nhịp vát nhọn hai đầu, kết hợp lướt chém `iaido_draw` / `dual_cross_slash`.
    - **Pixel Tinker:** Thiết kế lại **`pixtel/compile-turret.js`** với tia laser thả quỹ đạo vàng-đồng đóng sập xuống 4 ngàm kẹp cơ khí xanh ngọc, quét tia hàn lộ dần bản vẽ tháp pháo 3 chân giữa mưa tia lửa hàn nảy trên sàn; đổi `ws_pulse_grenade` sang nổ xung điện từ vàng-lửa `emp-blast` + lửa đầu nòng & khói phản lực cho tên lửa / mìn.
    - **Chroma Ranger:** Chế tác **`pixtel/ranger-shot.js`** (dây cung vàng rung bật, cánh chim ưng xé gió, dải lốc xoáy quanh thân tên, chùm 1/3/5 tia quỹ đạo & tâm ngắm kim cương cho phát bắn hạng nặng) phủ đầy toàn bộ **10 kỹ năng `[E]` Cung & Nỏ** vốn trước đây chưa có hiệu ứng đầu nòng; đồng bộ toàn bộ lên màn hình tạo nhân vật `Xem [E]` (`createScene.ts`).
- **File chính đã sửa / thêm:** `src/vfx/pixelfx/fx/pixtel/dash-burst.js`, `src/vfx/pixelfx/fx/pixtel/shield-slam.js`, `src/vfx/pixelfx/fx/pixtel/arcane-burst.js`, `src/vfx/pixelfx/fx/pixtel/ranger-shot.js`, `src/vfx/pixelfx/fx/pixtel/frame-skip.js`, `src/vfx/pixelfx/fx/pixtel/compile-turret.js`, `src/vfx/pixelfx/fx/pixtel/prism-beam.js`, `src/vfx/vfxManager.ts`, `src/graphics/pixelfxHeroModels.ts`, `src/graphics/paperDoll.ts`, `src/graphics/createScene.ts`, `src/systems/combat.ts`, `src/game.ts`, `tests/featureTests.ts`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `node .agents/skills/pixelfx/scripts/check.mjs` (7/7 PASS, 0 warnings), `npm run build:wiki`, `npm run typecheck`, `npm test` (129/129 suites PASS), `npm run build`, `npm run build:server`, `node scripts/check-secrets.mjs --strict`, `git diff --check`
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có — giữ nguyên 41 giá trị `HeroAttackKind` tương thích 100% với `coopServer.ts`, các preset mới được nướng sẵn qua `FxAtlas` + idle warmup đảm bảo `0ms` khựng hình trên điện thoại.
- **Gợi ý bước tiếp theo (Next Steps):** Chơi thử cảm giác Lướt `[Space]` & tung chiêu `[E]` của cả 5 Class trên PC và điện thoại (`https://pixtel.pages.dev/`).

### [2026-12-06 06:58 UTC] — `chu0n6-iot` — Tối Ưu Toàn Diện Bố Cục Mobile (`100dvh` + Khay `☰`), Triệt Tiêu Lag `~2s` Khi Dùng `[E]`, Thêm Intro Điện Ảnh PIXTEL Phong Cách Pokémon GBA & Mở Rộng Góc Nhìn Camera
- **Commit / Branch:** `main` (nối tiếp `2d527a5` · `PIXTEL v4.2.2`)
- **Giai đoạn / Version:** `PIXTEL v4.2.2 (Mobile UX Overhaul, Zero-Lag [E] VFX, GBA Cinematic Intro & Panoramic Camera FOV)`
- **Đã làm (Done):**
  - **Triệt tiêu hoàn toàn hiện tượng khựng/lag màn hình ~2 giây khi nhấn `[E]` trên điện thoại (`src/vfx/pixelfx/core/{painter,fx,index}.js`, `src/vfx/pixelfxTypes.ts`, `src/vfx/fxAtlas.ts`, `src/vfx/vfxManager.ts`, `src/graphics/pixelfxHeroModels.ts`):**
    - Tách riêng 2 cặp bộ đệm canvas/ImageData độc lập (`backSurface` vs `frontSurface`) trong `VfxManager`, loại bỏ hoàn toàn xung đột `putImageData` lên cùng 1 canvas đang chờ `drawImage` khiến GPU Mobile Chrome (Skia) / Safari (Metal) bị pipeline stall suốt `1.5–2.0s` thời gian hiệu ứng `livePool` chạy.
    - Bổ sung cờ `hasBack` trên `createFx()` để bỏ qua 100% lượt xóa/upload lớp `"back"` với 95% hiệu ứng `[E]` không có `drawBack`; ghi nhận khung bao pixel bẩn chính xác `[cx0..cx1, cy0..cy1]` & `[lx0..lx1, ly0..ly1]` ngay trong `Painter`, xóa vùng bẩn bằng `clearFrameDirty()` và chỉ upload đúng hình chữ nhật con (`putImageData(..., rx, ry, rw, rh)` + `drawImage` cắt vùng, bỏ qua `lightCanvas` khi không có pixel phát sáng — giảm >95% băng thông CPU→GPU).
    - Mở rộng `VfxManager.warmup()` cho toàn bộ preset nổ/va chạm của kỹ năng `[E]` kèm cơ chế nướng nền rảnh rỗi (`requestIdleCallback`), tăng tốc `FxAtlas._bake()` nhờ khung bẩn, và đổi `FRAME_CACHE` của `pixelfxHeroModels.ts` sang trục xuất FIFO từng phần tử thay vì xóa trắng cả 600 pose.
  - **Tối ưu lại toàn bộ Layout Mobile (`index.html`, `src/ui/MobileTouchUI.ts`, `src/ui/HUD.ts`, `style.css`, `src/ui/hudPreGameRedesign.css`):**
    - Chuyển `#app-shell`, `#game-canvas` và `.ob-stage-shell` sang đơn vị khung nhìn động `100dvh` / `--app-dvh` (`visualViewport`) để thanh địa chỉ trình duyệt di động không bao giờ cắt mất nút **Chơi ngay** ở màn hình Login hay cụm nút chiến đấu ở đáy màn hình.
    - Gom gọn bức tường 17 nút trên góc phải Mobile thành **4 nút nhanh thiết yếu (`Túi`, `Co-op`, `Tạm dừng`, `☰ Menu` kèm chấm báo thư/điểm danh/sự kiện)** cạnh Minimap gọn `46×46px`; 13 nút phụ mở ra trong **ngăn kéo `☰` 3 cột có nhãn chữ rõ ràng** và tự đóng khi chạm ra ngoài hoặc mở modal.
    - Thu gọn bảng trạng thái góc trái (chạm để mở rộng/thu gọn thông tin quần xã), đưa `Chat` thu gọn và la bàn nhiệm vụ `#hud-objective-guide` lên dải sát mép trên, ẩn thanh phím tắt PC ở đáy màn hình ngang Mobile, tự ẩn nút `[F]` khi không có vật thể tương tác, bổ sung nút **Bình Máu nhanh `🧪 MÁU` (`#touch-btn-potion`)** ngay cụm nút phải và căn chỉnh lại Twin-Stick để vừa khít cả màn hình trình duyệt ngang `~780×295px`.
  - **Intro Điện Ảnh PIXTEL Mở Đầu Phong Cách Pokémon Game Boy Advance (`src/graphics/loginScene.ts`, `src/ui/LoginScreen.ts`, `index.html`, `style.css`):**
    - Xây dựng đoạn phim mở đầu 16-bit 4 nhịp (`7.4s`, khung widescreen letterbox + chuyển cảnh Bayer dither chuẩn GBA): **Nhịp 1** Sao băng lăng kính 9 nguyên tố & Huy hiệu `PIXTEL 16-BIT · AETHEL-16 CHRONICLES` → **Nhịp 2** Camera lướt tốc độ cao qua Thảo Nguyên Khởi Nguyên cùng đội hình **5 Class Anh Hùng** bứt tốc dưới 9 Trụ Sắc Màu → **Nhịp 3** Bão chớp Phế Tích Vô Sắc, **THE ERASER** trỗi dậy đối đầu nhát chém Lăng Kính 9 hệ bùng nổ chớp trắng-vàng → **Nhịp 4** Thu dải letterbox mở ra toàn cảnh Hoàng Hôn 5 lớp & giao diện Title.
    - Hỗ trợ chạm bất kỳ / nhấn `Space`/`Enter`/`Esc` hoặc nút `Chạm để bỏ qua ⏩` để vào thẳng menu tức thì, nút **`🎬 Intro`** trên góc phải màn hình Login để xem lại bất cứ lúc nào kèm hiệu ứng âm thanh chiptune, và tự tôn trọng `prefers-reduced-motion`.
  - **Mở rộng góc nhìn Camera cao & xa hơn (`src/systems/cameraSettings.ts`, `src/game.ts`, `src/ui/HUD.ts`, `index.html`, `tests/featureTests.ts`):**
    - Mở rộng `MIN_CAMERA_ZOOM = 0.56` (`856×482`, `53.5×30.1` ô), nâng tầm nhìn tự động theo thiết bị (Mobile `0.84`, HD `0.74`, FHD `0.68`, 2K `0.62`, 4K/UW `0.64`), hỗ trợ lăn chuột & phím `[-]`/`[=]`/`[0]` thu phóng trực tiếp, nâng bán kính đồng bộ quái Co-op lên `560px` và co giãn khung Minimap động.
- **File chính đã sửa / thêm:** `src/vfx/pixelfx/core/painter.js`, `src/vfx/pixelfx/core/fx.js`, `src/vfx/pixelfx/core/index.js`, `src/vfx/pixelfxTypes.ts`, `src/vfx/fxAtlas.ts`, `src/vfx/vfxManager.ts`, `src/graphics/pixelfxHeroModels.ts`, `src/graphics/loginScene.ts`, `src/ui/LoginScreen.ts`, `src/ui/MobileTouchUI.ts`, `src/ui/HUD.ts`, `src/systems/cameraSettings.ts`, `src/game.ts`, `index.html`, `style.css`, `src/ui/hudPreGameRedesign.css`, `tests/featureTests.ts`, `tests/onboardingTests.ts`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run build:wiki`, `npm run typecheck`, `npm test` (128/128 suites PASS), `npm run build`, `npm run build:server`, `node scripts/check-secrets.mjs --strict`, `git diff --check`
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có — toàn bộ DOM IDs cũ được bảo toàn 100% trong khay `☰` Mobile và nút `Chơi ngay` không bị chặn khi click tự động trong lúc chạy Intro.
- **Gợi ý bước tiếp theo (Next Steps):** Trải nghiệm thực tế bố cục Mobile mới & đoạn Intro GBA trên điện thoại (`https://pixtel.pages.dev/`) và thu thập thêm phản hồi cảm giác bấm phím.

### [2026-12-05 15:10] — Antigravity — Hoàn Thiện Tích Hợp Onboarding `v4.2.1`, Vá Lỗi SaveSystem/HUD/Hotkeys & Phát Hành Live `https://pixtel.pages.dev/`
- **Commit / Branch:** `main` (nối tiếp `b438caf` + `v4.2.0`)
- **Giai đoạn / Version:** `PIXTEL v4.2.1` — Onboarding Integration Hardening & Live Production Deploy
- **Đã làm:**
  - **Sửa `SaveSystem` & Test Suite 40 (`src/systems/saveSystem.ts`, `tests/onboardingTests.ts`):** Thêm `SaveSystemOptions` (`localStorage` / `sessionStorage` injection) cùng `resolveLocalStorage()` / `resolveSessionStorage()`, chuẩn hóa `migrateAccountScopeData(fromScope, toScope, canonicalAccountId)` không phụ thuộc global trần, khắc phục lỗi `lastCorruptBackupKey` ở Suite 40 và bổ sung test nâng cấp `guest_<deviceId>` → tài khoản + phát hiện save cũ chưa khóa tên (`hasUnlockedLegacyName`).
  - **Hoàn thiện đấu nối & vá lỗi UI/UX (`src/main.ts`, `src/game.ts`, `src/ui/HUD.ts`, `src/ui/ClassSelect.ts`, `src/ui/RenameModal.ts`):**
    - Sửa lỗi thiếu import (`LOCAL_OFFLINE_SERVER_ID`, `toCharacterNameUniqueKey`) và thay `createItemInstance` bằng `game.inv.addItem` cho `refundTicket`.
    - Đồng bộ `activeAccountLabel` lên `#hud-session-badge` (`TÀI KHOẢN · <username>`), hiển thị số lượng Vé Đổi Tên trực tiếp trên nút `#btn-pause-rename`, tự ẩn `#btn-pause-reset` khi onboarding bật và hiện lại khi `?onboarding=0`, dùng chung `pixtel_legacy_save_claimed_v3` tránh nhân bản nhầm save cũ sang tài khoản khác.
    - Xử lý trọn vẹn save Local legacy (`resolveLocalLegacyFallbackProfile` backfill + chế độ `oneTimeName` giữ đúng Class/Giới tính), xóa token chéo máy chủ khi chuyển giữa Local ↔ Online trong `onServerChanged`, đồng bộ `game.coop.wsServerUrl`, khóa phím tắt `game.ts` khi các `.ob-modal-backdrop` / `.ob-confirm-backdrop` đang mở, bảo toàn `oneTimeName` khi `CHARACTER_EXISTS`, và định tuyến `boot` / `Pause → Trang chủ` qua `game.setModal("home")`.
  - **Chống rò rỉ `VITE_SERVER_URL` loopback (`src/data/servers.ts`, `scripts/deploy.mjs`):** Chặn địa chỉ `127.0.0.1` / `localhost` trên trang HTTPS công khai ở runtime và khi đóng gói `dist/`.
- **File chính đã sửa/thêm:** `src/main.ts`, `src/systems/saveSystem.ts`, `src/data/servers.ts`, `scripts/deploy.mjs`, `src/game.ts`, `src/ui/HUD.ts`, `src/ui/ClassSelect.ts`, `src/ui/RenameModal.ts`, `tests/onboardingTests.ts`, `DEV_LOG.md`.
- **Kiểm tra:** `npm run export:map-drops` (95 tables / 1140 rows), `npm run build:wiki` (164 items), `npm run typecheck` (0 lỗi), `npm test` (**128/128 suites PASS**), `npm run build` (`338` modules), `npm run build:server`, `node scripts/check-secrets.mjs --strict` (592 files, 0 issues), và Playwright headless Chromium E2E trên `dist/` (`1280×720` Login canvas 32 màu + Rainbow Logo + Guest + Tạo Nhân Vật 3 vùng + Link Email giữ nguyên `"Ánh Sao"` + Đổi tài khoản + re-entry trực tiếp + `390×844` mobile portrait guard + `?onboarding=0` fallback, `0` console/page/HTTP errors).
- **Lưu ý / Handoff:** Đã đóng gói & phát hành lại bản sửa hoàn chỉnh lên `https://pixtel.pages.dev/`.
- **Gợi ý bước tiếp theo:** Kiểm tra thêm máy chủ online dedicated (`VITE_SERVER_URL`) nếu triển khai Node `coopServer.ts` riêng cho chế độ nhiều người chơi ngoài Cloudflare Pages.

### [2026-12-05 15:00] — Antigravity — Hoàn Tất Luồng Mở Đầu 16-Bit Onboarding (Login → Auth Modal → Tạo Nhân Vật 3 Vùng → Game & Save V3)
- **Commit / Branch:** `main` (từ nền `v4.1.1`)
- **Giai đoạn / Version:** `PIXTEL v4.2.0` (`ONBOARDING_ENABLED = true`, cache PWA `pixtel-pwa-v4.2-onboarding`)
- **Đã làm:**
  - **Nền tảng & Bảo mật (`B1–B3`):** Thiết kế bảng màu hoàng hôn <= 32 màu + dithering Bayer 4×4 (`src/ui/theme/palette.ts`), từ điển tiếng Việt (`src/i18n/vi.ts`), danh sách từ cấm/tên dành riêng (`src/data/bannedWords.ts`), validator chung client/server kèm blocklist `>= 110` mật khẩu phổ biến & chuẩn hóa tiếng Việt NFC/homoglyph/leetspeak (`src/systems/validators.ts`), kho > 200 tên ngẫu nhiên mỗi giới tính (`src/data/nameBank.ts`), máy trạng thái FSM (`src/ui/flow.ts`), `SessionStore` đa tab & auto-refresh (`src/systems/sessionStore.ts`), `LocalAuthApi` WebCrypto PBKDF2-SHA256 210k vòng (`src/net/localAuthApi.ts`), `AuthModalUI` (`src/ui/AuthModal.ts`), `RemoteAuthApi` (`src/net/remoteAuthApi.ts`), và REST backend `/api/v1/auth/*` + `/api/v1/characters/*` + `/api/v1/servers` trên `server/authServer.ts` & `server/coopServer.ts` (scrypt N=16384, rotating refresh token phát hiện reuse, lockout cấp số nhân, mutex chống race trùng tên, kiểm tra `SAVE_TAMPERED` & sổ cân đối `Vé Đổi Tên`).
  - **Màn hình Login & Âm thanh 8-bit (`B2`):** Nền procedural 5 lớp parallax (`src/graphics/loginScene.ts` — trời dither, 9 Trụ Sắc Màu, Phế Tích & bóng THE ERASER, thị trấn Bleached/Restored, sương & silhouette người hùng tay không bay áo choàng, tự hạ particle sau 2s < 50 FPS, `prefers-reduced-motion`, pause khi ẩn tab), logo "PIXTEL" 16-bit cầu vồng khuyết (`src/ui/pixelLogo.ts`), `LoginScreenUI` (`src/ui/LoginScreen.ts`) với ma trận trạng thái 4 hàng, Thông báo (`src/data/notices.ts`), Chọn Server (`src/data/servers.ts`), nút Đổi tài khoản giữ nguyên save, cùng SFX/BGM `login` & `create` cross-fade (`chiptuneSynth.ts`, `bgmSequencer.ts`).
  - **Tạo Nhân Vật 3 Vùng, Giới Tính & Save V3 (`B4–B5`):** Mở rộng `ClassDef` (`primaryElement`, `blurb`, `traits`, `difficulty`) & thêm `Vé Đổi Tên` (`rename_ticket`, `500G` tại Mira) vào `ITEMS` + `MERCHANT_STOCK`; thêm ngoại hình `Nam`/`Nữ` giữ nguyên hitbox/chỉ số qua `rig.js` + `pixelfxHeroModels.ts` + `paperDoll.ts` + Co-op snapshot; nâng cấp `ClassSelectUI` sang bố cục ngang 3 vùng (`createScene.ts`, 4 nút Class lục giác, xem trước tay không 12fps + `[E]`/`[Q]` nhãn `"Chỉ xem trước"`, check tên realtime 400ms + `AbortController`, hộp xác nhận tên 1 lần, chế độ `"oneTimeName"` & Đài Chuyển Chức, khóa xoay ngang mobile portrait), `RenameModalUI`, khóa/phân tách trùng tên `#<4-ký-tự>` trong `CoopModal.ts`, di trú `SaveSystem` V2→V3 kèm sao lưu save lỗi (`pixtel_corrupt_save_backup_*`) & cảnh báo đầy bộ nhớ; đấu nối `src/main.ts` (`?room=CODE`, `?onboarding=0` fallback, Link Email giữ tiến trình Guest, `visualViewport` cuộn ô nhập trên mobile) và sửa vòng lặp phụ thuộc chéo chunk `game-data <-> game-systems`.
- **File chính đã sửa/thêm:** `src/config/onboarding.ts`, `src/ui/theme/palette.ts`, `src/i18n/vi.ts`, `src/data/{bannedWords,nameBank,notices,servers,classes,items,types}.ts`, `src/systems/{validators,sessionStore,saveSystem}.ts`, `src/net/{authApi,localAuthApi,remoteAuthApi}.ts`, `server/{authServer,coopServer}.ts`, `src/graphics/{loginScene,createScene,pixelfxHeroModels,paperDoll}.ts`, `src/vfx/{pixelfxTypes.ts,pixelfx/core/rig.js}`, `src/ui/{flow,pixelLogo,LoginScreen,AuthModal,ClassSelect,RenameModal,CoopModal,InventoryModal,HUD}.ts`, `src/audio/{chiptuneSynth,bgmSequencer}.ts`, `src/main.ts`, `index.html`, `style.css`, `public/sw.js`, `tests/{onboardingTests,phase6WikiTests}.ts`, `docs/media/{login-screen,auth-modal,character-create}.png`, `.env.example`, `README.md`.
- **Kiểm tra:**
  - `npm run build:wiki` & `npm run export:map-drops`: PASS (`164 items`, `27 enemies`, `10 maps`, `1140 drop rows`, SEO/sitemap đồng bộ).
  - `npm run typecheck`: PASS (client + server `0` lỗi).
  - `npm test`: **ALL 128/128 FEATURE SUITES PASSED CLEANLY!** (gồm full live Auth Server / RemoteAuthApi / Save V3 / Race / Rename / Anti-Tamper / CORS tests trong Suite 40).
  - `npm run build`: PASS (`338` modules); nhóm core: `index.html` `15.34 kB`, `main.css` `32.78 kB`, `main.js` `118.41 kB`, `game-data` `94.18 kB`, `game-graphics` `66.12 kB`, `game-systems` `61.03 kB`, `game-audio` `12.30 kB` → tổng **`400.16 kB` gzip** (tăng **`+42.22 kB` gzip** so với mốc `357.94 kB`, trong hạn mức `<= +60 kB` gzip).
  - `npm run build:server`: PASS (`dist-server/coopServer.mjs 1.1mb`); `node scripts/check-secrets.mjs --strict`: PASS (`592` files, `0` findings).
  - **Live Browser QA (`vite preview` `127.0.0.1:4173`):** Kiểm tra trực tiếp Login Screen (`1280×720`, Thông báo & Chọn Server), Auth Modal (Account Login/Register, thanh đo độ mạnh mật khẩu, eye toggle, Guest), Tạo Nhân Vật 3 vùng (đổi Class, Nam/Nữ, xem `[E]/[Q]` `"Chỉ xem trước"`, validate `"Hỏa Long"`), Mobile portrait (`390×844` guard xoay ngang) & landscape (`844×390`), vào Thị Trấn Khởi Nguyên (`#hud-class-badge` `"Hỏa Long · Pháp Sư Sắc Độ"`), Pause menu (`#btn-pause-rename`, về Login hiện `"Đổi tài khoản"`), và fallback `?onboarding=0` (`#screen-home`) — **0 console errors, 0 uncaught page errors**.
- **Lưu ý / Handoff:** Có thể bật/tắt luồng mới qua `ONBOARDING_ENABLED` (`VITE_ONBOARDING_ENABLED=false` hoặc `?onboarding=0`); máy chủ REST online tùy chọn qua `VITE_SERVER_URL`.
- **Gợi ý bước tiếp theo:** Rà soát diff & commit toàn bộ thay đổi kèm `DEV_LOG.md`, `preview`, hoặc push lên remote khi sẵn sàng phát hành.

### [2026-12-05 10:35 UTC] — `chu0n6-iot` + Antigravity (`/swarm`: `ranger-bow`, `ranger-crossbow`, `ranger-fixer`) — Chơi Thử 2-Bot Co-op Xạ Thủ Tinh Linh & Vá Toàn Diện Cơ Chế Chiến Đấu, Đồng Bộ Co-op, Cân Bằng & UI (`chroma_ranger`)
- **Commit / Branch:** `main` (nối tiếp `d096551` & `PIXTEL v4.1.0`)
- **Giai đoạn / Version:** `PIXTEL v4.1.0+` — Chroma Ranger Combat, Co-op Sync, Balance & UI Polish
- **Đã làm (Done):**
  - **Đồng Bộ Co-op Cho Xạ Thủ (`src/net/protocol.ts`, `src/systems/combat.ts`, `src/game.ts`):**
    - Bổ sung `armorPenPct`, `poiseBreakPct`, `hitWeakPoint` vào `HitEnemyPacket` / `RemoteAttackerOverride` / `onCoopClientHitEnemy`: Guest truyền đúng Xuyên Giáp, Phá Giáp Trắng & Điểm Yếu lên Host (`armorPenPct` giới hạn `[0, 85]`, `poiseBreakPct` giới hạn `[0, 80]`), Host xoay góc `weakPointAngle` +`135°` với `0.28s` ICD và hiện `"WEAK POINT!"`.
    - Mở rộng `remoteHitBuckets.maxBurst` (`6 -> 16`) không rớt đạn khi xả combo nhiều mũi/nỏ liên hoàn, đồng bộ `buffActive` cho `chromaticHuntTime > 0`, và nâng cấp `_syncCoopGuestMap()` giúp Guest tự theo Host khi Fast Travel qua lại các quần xã Overworld (`town/meadow/quartz/amber/ruins`) mà vẫn giữ nguyên toàn bộ cổng kiểm tra chống nhảy cóc & Expansion Maps.
  - **Sửa Lỗi Điểm Yếu Boss, Băng Đạn Nỏ, Tụ Lực & Muzzle Wall (`src/world/entities.ts`, `src/systems/inventorySystem.ts`, `src/systems/combat.ts`, `src/game.ts`, `src/ui/MobileTouchUI.ts`):**
    - Thêm `EnemyEntity.weakPointIcd` (`0.28s`), xoay góc Điểm Yếu `+135°` sau mỗi lần kích nổ tạo lối đánh chéo góc Co-op, cộng `critDmgBonus` của Nỏ vào `player.critDmgPct`, áp dụng đúng `player.critMult` khi Điểm Yếu nâng đòn không chí mạng thành Chí Mạng kèm nhân `(1 + critDmgPct / 180)`, và reset nạp đạn / đầy băng khi đổi sang Nỏ khác `defId` cùng cỡ băng (`rangerWeaponDefId`).
    - Khóa triệt để tụ lực & `performChargedAttack` khi Nỏ đang nạp hoặc hết đạn (`0` đạn); trừ đạn trên Tụ Lực Nỏ + tự động nạp ngay khi hết băng; điều chỉnh thời gian nạp theo `aspdPct`; dùng `chargeMaxSec` (`clamp(0.28, 0.48, chargeMaxSec * 0.56)` / `0.24s` Quick-Charge) cho `reqCharge` trên HUD, Hold-LMB & Mobile.
    - Liên kết bắn đa mũi (`recurve_bow` N3 / `repeating_crossbow`) qua `_comboShotTokens` để không phạt nhầm `precisionCombo` khi có ít nhất 1 mũi trúng; lùi nòng `_weaponOrigin()` khỏi tường `TileKind.Wall` liền kề và kẹp tầm khi địch ở cự ly cận chiến `< 18px`; thêm nổ AoE `34px` (`0.72×`) cho `ws_elemental_arrow` & kế thừa `spec.element` trong `performSkillE` (`wpn_frost_longbow` `[E]` bắn băng).
  - **Cân Bằng Sức Mạnh & Giao Diện / Wiki (`src/data/classes.ts`, `src/data/rangerItems.ts`, `src/data/weaponSkills.ts`, `src/ui/HUD.ts`, `src/ui/InventoryModal.ts`, `src/ui/ItemReviewTooltip.ts`, `src/ui/tradeGuildStyles.ts`, `src/wiki/renderCatalogPages.ts`, `src/wiki/guidesData.ts`, `docs/wiki-guides/class-builds.md`):**
    - Điều chỉnh `wpn_prism_wind_bow` (`damageMult: 0.92`, `attackSpeedMult: 1.18`), đồng bộ `chroma_ranger` `baseStats` (`92 / 11 / 1`) khớp cẩm nang, giảm nhẹ quá tải T5 (`chp_piercing_sight`), sửa `ws_prism_quiver` cấp đúng `+30% ASPD` (`quiverHasteTime`) + mũi tên truy kích `0.88×` thay cho buff ATK ngầm, đồng bộ `player.vx/vy` khi di chuyển để `ws_quickstep_shot` lướt đúng hướng WASD/Joystick, và bổ sung nhịp nổ Phá Giáp Trắng trễ (`shatterMult`) cho Nỏ Nặng / Nỏ Chính Xác trước `clampBossSingleHitDamage` (Boss DPS Lv18+5: `wpn_prism_wind_bow` `3827`, `wpn_deadeye_crossbow` `4618`, `wpn_amber_heavy_crossbow` `2516`, `chroma_mage` `4000`).
    - Nâng trần Mobile Smart Auto-Aim tôn trọng `range * (1 + rangePct/100)` (`<= 460px`), bổ sung `armorPenPct` / `projDmgPct` / `projSpeedPct` / `rangePct` / `critDmgPct` / `aspdPct` vào `computeEquipScore()`, `[I]` Inventory, Tooltip, Trade Inspector & Wiki, đồng thời đồng bộ cẩm nang `[E] / RMB`, `9.0s` và tên vũ khí.
- **File chính đã sửa / thêm:** `src/net/protocol.ts`, `src/world/entities.ts`, `src/data/classes.ts`, `src/data/rangerItems.ts`, `src/data/weaponSkills.ts`, `src/systems/inventorySystem.ts`, `src/systems/combat.ts`, `src/game.ts`, `src/ui/HUD.ts`, `src/ui/MobileTouchUI.ts`, `src/ui/InventoryModal.ts`, `src/ui/ItemReviewTooltip.ts`, `src/ui/tradeGuildStyles.ts`, `src/wiki/renderCatalogPages.ts`, `src/wiki/guidesData.ts`, `docs/wiki-guides/class-builds.md`, `tests/rangerClassTests.ts`, `public/data/wiki-catalog.json`, `DEV_LOG.md`, `.brain/*`
- **Kiểm tra (Verified):** `npm run build:wiki`, `npm run typecheck`, `npm test` (tất cả `129/129` bộ test + bộ kiểm thử hồi quy `tests/rangerClassTests.ts` gồm Co-op 2 Ranger qua WebSocket), `npm run build`, `npm run build:server`, `node scripts/check-secrets.mjs`, Playwright Chrome thật (`PC 960×540 / 1280×720 / 1920×1080`, `Mobile 844×390 / 667×375 / 390×844` + Live Co-op WS `8ULXZ3`), `git -c core.whitespace=cr-at-eol diff --check`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có breaking change với save hoặc class cũ.
- **Gợi ý bước tiếp theo (Next Steps):** Kiểm thử trực quan ngắn trên trình duyệt nếu cần kiểm tra cảm giác kiting Nỏ/Cung trực tiếp.

### [2026-12-05 10:06 UTC] — `chu0n6-iot` + Antigravity (`/swarm`: `pc_tester`, `mobile_tester`, `ux_analyst`) — Kiểm Định Thực Chiến Đa Thiết Bị PC (`1280×720`/`1366×768`) ↔ Mobile (`844×390`/`667×375`/`390×844`), Tổng Hợp 17 Lỗi UX/Gameplay & Lộ Trình Giữ Chân Người Chơi
- **Commit / Branch:** `main` (đánh giá trực tiếp trên bản dựng `f6d1403`)
- **Giai đoạn / Version:** `PIXTEL v4.1+ QA` — 3-Agent Live Swarm Playtest (Solo PC + Solo Mobile + Live Cross-Device Co-op) & Retention Roadmap
- **Đã làm (Done):**
  - **Chạy chiến dịch `/swarm` 3 agent song song trên trình duyệt Playwright thực tế + WebSocket Server sống (`18788` / `14174`):**
    - **`@pc_tester` (`1366×768` & `1280×720`):** Chơi Solo từ Home (`220` tên ngẫu nhiên, Đăng ký/Đăng xuất/Đăng nhập + nhớ email, Starter Stash `[F]`, NPC `Elian`/`Mira`/`Kael`, chiến đấu `null_slime` lên `LV.2`, Túi `[I]` `9` cột + lọc tìm không dấu, `[J]`/`[M]`/`[L]`, Solo `elemental_pads`), sau đó làm **Host phòng Co-op `94H2W9`** thử nghiệm đủ **Chat Tổng + 8 Emotes + 6 Pings + WebRTC Voice Chat `[Z]` + Shared Loot + 6/6 Cơ Chế Co-op `N=2` + Teleport `⚡` + Revive `[F]`** (`0` lỗi JS, `0 px²` chồng lấn HUD Desktop).
    - **`@mobile_tester` (`844×390`, `667×375`, `390×844` chạm cảm ứng):** Kiểm thử màn hình dọc/ngang, Twin-Stick (`autoSprint >= 84%`, giữ tụ lực `.just-window`, xoay 360°), tham gia phòng Co-op `94H2W9` với tư cách Khách, kiểm chứng cả **Fake Mic** lẫn **Listen-Only (`listenOnly: true`)** khi chặn micro, nhặt & thả Shared Loot chống Dupe, hoàn thành live **6/6 cơ chế Co-op `N=2`** và đo chi tiết vùng chồng lấn / kích thước nút chạm (`>= 44px`).
    - **`@ux_analyst` (`docs/PLAYTEST_REPORT_V41_PC_MOBILE_COOP.md`):** Kiểm toán trực tiếp mã nguồn `src/` đối chiếu 15 ảnh chụp & 5 file số liệu JSON, tổng hợp **17 lỗi/điểm nghẽn (`2 P0 · 8 P1 · 4 P2 · 3 P3`)**:
      - **`P0 Critical`:** (1) `src/game.ts:2453` cộng `this.player.xp += xp` không gọi `this.gainXp(xp)` khiến Guest Mobile kẹt **`LV.1 · XP 243/90`** sau Co-op Activity; (2) `src/net/voiceChatManager.ts:125-130,285,298` có thể gây deadlock WebRTC signaling khi peer có ID nhỏ hơn bật Voice trước đối phương.
      - **`P1 High`:** (3) `CoopModal.render()` bị `main.ts:76` wipe toàn bộ `#coop-body.innerHTML` `9–10 lần/s` làm đứt slider/scroll; (4) Co-op Activity cho phép kích hoạt đè lên NPC giữa Thị Trấn, không check tường Đích/Cờ & quái `hold_base` luôn Lv 1–3 chưa scale theo map; (5) `#game-chat.collapsed` đè `#hud-objective-guide` (`5,368 px²` trên `844×390`/`667×375`); (6) `#hud-tutorial-banner` đè `#toast-stack` (`5,488 px²` trên `390×844`) + bị cắt `max-height: 82px` trên landscape + chữ `"SẴN SÀNG"` tràn nút `LƯỚT`/`[E]`; (7) `#hud-party-box` (`max-height: 84px`) cắt mất nút `⚡` & banner Activity; (8) Chat mở rộng trên landscape đè `#touch-joy-zone` (`5,920 px²`) + Sprint (`1,643 px²`); (9) Home Portrait `390×844` cắt nút `🎲 NGẪU NHIÊN` do `.home-name-input` thiếu `min-width: 0`; (10) Túi `[I]` có khoảng đen ~100px trước `.detail-actions.pinned-top` (`margin-top: auto` + `min-height: 320px`), `.bag-up-badge` (`▲`) đè `.bag-tier` (`T2`), trùng 2 nút `[🎁 THẢ 1]` khi `qty=2..3`, và input Mobile `12px` + cuộn `1285px`.
      - **`P2/P3`:** Thiếu nút cảm ứng Push-to-Talk cho `[Z]`, thiếu `#interact-prompt` / sáng nút `#touch-btn-interact` cho Shared Loot & trụ Co-op, Quest 1 mâu thuẫn Rương Tân Thủ, cắt `HP 129/1` trong `[I]`, nút `ESC` rớt hàng 3 ở `1280×720`, nameplate cắt 8 ký tự (`MOBMAGE4 LV.5`).
    - **Đề xuất Lộ Trình Nâng Cấp & Giữ Chân (`Giai đoạn A Quick Wins 1–2 ngày` + `Giai đoạn B Feature Upgrades 1 tuần`):** Đưa thử thách Co-op ra Bệ Cộng Hưởng ngoài bản đồ + Ready-Check 10s + Cộng Hưởng Nguyên Tố thật; nút nổi `🎙 GIỮ NÓI` + Radial Ping/Emote Wheel 1 tay trên Mobile; **Party Synergy Buffs** 4 Class, **Co-op Mastery Rank (`progression.ts`)**, **Khóa vật phẩm `🔒` & Preset Loadout `[I]`** (hoàn toàn không chạm module Trade/Guild/Event/Attendance/GiftCode của Khoa).
- **File chính đã sửa / thêm:** `docs/PLAYTEST_REPORT_V41_PC_MOBILE_COOP.md`, `DEV_LOG.md`, `public/data/wiki-changelog.json`, `.brain/*`
- **Kiểm tra (Verified):** Playtest live Chromium Playwright PC (`1366×768`, `1280×720`) ↔ Mobile Touch (`844×390`, `667×375`, `390×844`) + dedicated WS Co-op (`0` JS `pageErrors`, `15` screenshots & `5` JSON metrics đã đối chiếu), `npm run build:wiki`, `npm run typecheck`, `npm test` (`ALL 129/129 FEATURE SUITES PASSED CLEANLY!`), `node scripts/check-secrets.mjs`, `git diff --check`, `brain.py lint` (`0` issues).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Báo cáo tài liệu QA thuần túy, chưa chỉnh sửa code gameplay/CSS — sẵn sàng làm backlog chính thức cho Sprint sửa nóng `v4.1.1` (Quick Wins P0/P1) và `v4.2` (Retention Upgrades).
- **Gợi ý bước tiếp theo (Next Steps):** Thực hiện ngay Giai đoạn A (`v4.1.1`) theo checklist mục `4.4` trong `docs/PLAYTEST_REPORT_V41_PC_MOBILE_COOP.md` để dọn sạch 2 lỗi `P0` và 8 lỗi `P1`.

### [2026-12-05 09:35 UTC] — `chu0n6-iot` + Antigravity — Class Xạ Thủ Tinh Linh (`chroma_ranger`), Hệ Thống 8 Nhánh Cung/Nỏ & Tốc Đánh Độc Lập FPS
- **Commit / Branch:** `main` (hợp nhất sạch trên nền `f6d1403`)
- **Giai đoạn / Version:** `PIXTEL v4.1.0` — New Ranger / Marksman Class, FPS-Independent Attack Cadence & Full Ecosystem Integration
- **Đã làm (Done):**
  - **Kiến Trúc Tốc Đánh Độc Lập Render FPS ([src/systems/attackSpeed.ts](src/systems/attackSpeed.ts), [src/data/rangerPresets.ts](src/data/rangerPresets.ts), [src/systems/combat.ts](src/systems/combat.ts)):**
    - Tách biệt hoàn toàn nhịp tấn công khỏi tần số quét màn hình (`30 / 60 / 120 FPS`) bằng đồng hồ mô phỏng `combatTime`, `nextAttackTime`, `effectiveAttackInterval = clamp(baseAttackInterval / totalAttackSpeedMultiplier, minInterval, maxInterval)` và `remainingAttackCooldown()`. Bổ sung `HERO_ATTACK_CADENCE_PROFILES` cho cả 5 class, giữ nguyên cân bằng các class cũ đồng thời đồng bộ chính xác animation duration (`attackAnimDuration`), phát đạn, SFX và kiểm định chống spam tốc đánh theo **Token Bucket (`remoteHitBuckets`, burst=6)** trên Co-op Host ([src/game.ts](src/game.ts)).
  - **Class Thứ 5 — Xạ Thủ Tinh Linh / Chroma Ranger ([src/data/classes.ts](src/data/classes.ts), [src/data/types.ts](src/data/types.ts)):**
    - Bổ sung class `chroma_ranger` (vai trò DPS tầm xa cơ động, Hit-and-Run, Chí Mạng & Xuyên Giáp: `atkCooldown: 0.42`, `crit: 14`, `critMult: 1.9`, `spd: 108`).
    - Mở rộng 10 tư thế `HeroAttackKind` (`bow_quick_shot`, `bow_long_pierce`, `bow_recurve_volley`, `bow_elem_shot`, `crossbow_snap`, `crossbow_heavy_bolt`, `crossbow_repeater`, `crossbow_deadeye`, `ranger_quickstep`, `ranger_chromatic_hunt` — nâng tổng lên `41` kind đồng bộ qua Co-op & Server), rigor 4 loại vũ khí trên `pixelfx/core/rig.js`, hiệu ứng âm thanh bắn cung/nỏ/nạp đạn/trúng Điểm Yếu trên `chiptuneSynth.ts`, và sprite/showcase avatar riêng (`heroSprites.ts`, `pixelfxHeroModels.ts`, `pixelSprites.ts`).
  - **Kho Trang Bị Cung & Nỏ (`12` vũ khí + `8` trang bị chuyên biệt + `1` Cổ Vật Ẩn `hid_craft_eclipse_crossbow`):**
    - Thiết kế đủ **4 nhánh Cung Tên** (`Shortbow`, `Longbow`, `Recurve Bow`, `Elemental Bow`) và **4 nhánh Nỏ** (`Light`, `Heavy`, `Repeating`, `Precision Crossbow`) với T1–T5 + 3 vũ khí chase boss-drop (`exo_chroma_gale_bow`, `exo_piercing_arbalest`, `b1_wpn_chrono_bow` trên `prism_arachnid`, `amber_crucible`, `chrono_arbiter`).
    - Bổ sung bộ chỉ số mới (`projDmgPct`, `projSpeedPct`, `rangePct`, `armorPenPct`), 10 kỹ năng vũ khí `[E]` (`ws_quickstep_shot`..`ws_eclipse_ballista`), công thức rèn, Gacha, shop, phần thưởng Điểm Danh Ngày 3 (`wpn_emerald_recurve`) & Ngày 7 (`wpn_blaze_elem_bow`), cùng **29 Codixel Pixel Icons 24×24** mới trong `codixel-icons.{png,json}` (`173 -> 202`).
  - **Cơ Chế Chiến Đấu Độc Quyền Hit-and-Run, Điểm Yếu Boss & Đa Nền Tảng ([src/ui/HUD.ts](src/ui/HUD.ts), [src/ui/MobileTouchUI.ts](src/ui/MobileTouchUI.ts), [src/wiki/guidesData.ts](src/wiki/guidesData.ts)):**
    - Thêm băng đạn & thay đạn Nỏ (`[R]` / `#touch-btn-reload`), cơ chế `Quickstep` (`Shift`/`[E]`) cường hóa đòn bắn kế tiếp, tích **Chuỗi Chuẩn Xác (`0..6`)** phạt khi bắn trượt, đánh dấu & xoay góc **Điểm Yếu Boss** kèm vạch kim cương + hệ số thưởng giới hạn an toàn, tuyệt kỹ `[Q]` **Chromatic Hunt** tích hợp hệ `Overdrive`, nút `🎯 TỰ NGẮM / 🎯 NGẮM TAY` trên Mobile, bố cục 5 thẻ Class Select (`#class-grid`), và hướng dẫn Build Class 5 trên `/wiki/`.
  - **Phát Hiện & Khắc Phục Lỗi Production ESM (`src/data/rangerPresets.ts`):**
    - Tách bảng preset tĩnh ra khỏi `src/systems/attackSpeed.ts` sang `src/data/rangerPresets.ts` để triệt tiêu vòng lặp chunk `game-data ↔ game-systems` gây lỗi `ReferenceError: Cannot access 'gt' before initialization` trên bản Vite production khi kiểm thử Chrome thật.
- **File chính đã sửa / thêm:** `src/systems/attackSpeed.ts`, `src/data/rangerPresets.ts`, `src/data/rangerItems.ts`, `src/data/types.ts`, `src/data/classes.ts`, `src/data/weaponSkills.ts`, `src/data/items.ts`, `src/data/equipments.ts`, `src/data/attendanceRewards.ts`, `src/data/gacha.ts`, `src/data/hiddenItems.ts`, `src/data/lootTables.ts`, `src/data/recipes.ts`, `src/vfx/pixelfx/core/rig.js`, `src/graphics/itemIcons.ts`, `src/graphics/heroSprites.ts`, `src/graphics/pixelSprites.ts`, `src/graphics/pixelfxHeroModels.ts`, `src/audio/chiptuneSynth.ts`, `src/world/entities.ts`, `src/systems/inventorySystem.ts`, `src/systems/saveSystem.ts`, `src/systems/combat.ts`, `src/net/protocol.ts`, `server/coopServer.ts`, `src/game.ts`, `src/ui/HUD.ts`, `src/ui/MobileTouchUI.ts`, `src/ui/ClassSelect.ts`, `src/ui/HomeScreen.ts`, `src/ui/TutorialModal.ts`, `src/ui/CutsceneModal.ts`, `src/wiki/renderCatalogPages.ts`, `src/wiki/guidesData.ts`, `docs/wiki-guides/class-builds.md`, `index.html`, `style.css`, `scripts/production/generate_ranger_icons.mjs`, `src/assets/codixel-icons.png`, `src/assets/codixel-icons.json`, `tests/rangerClassTests.ts`, `tests/featureTests.ts`, `tests/coopBalancePatchTests.ts`, `tests/phase6WikiTests.ts`, `tests/phase7AttendanceTests.ts`, `DEV_LOG.md`, `.brain/*`
- **Kiểm tra (Verified):** `npm run export:map-drops` (`95 tables, 1148 rows, 133 unique items`), `npm run build:wiki` (`184 items`), `npm run typecheck`, `npm test` (**ALL 129/129 FEATURE SUITES PASSED CLEANLY!** — hợp nhất cả Suite 40 v4.1 Co-op/Auth lẫn Suite 41 Chroma Ranger 30/60/120 FPS), `npm run build` (`dist/`), `npm run build:server` (`dist-server/coopServer.mjs`), `node scripts/check-secrets.mjs`, và Playwright Chrome thật trên **6 kích thước (`PC 960×540 / 1280×720 / 1920×1080`, `Mobile 844×390 / 667×375 / 390×844`) + Live Co-op WS (`HostRanger ↔ GuestKnight`)** đều PASS `0` lỗi.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không gây breaking change cho save/class cũ; save không chỉ định `smartAutoAim` mặc định `true` trên Mobile và `false` trên PC.
- **Gợi ý bước tiếp theo (Next Steps):** Tiếp tục bổ sung thêm skin/mùa theo chủ đề Ranger cho các kỳ sự kiện Gacha tiếp theo nếu cần.

### [2026-12-05 09:08 UTC] — `chu0n6-iot` + Antigravity — Vá Triệt Để Lỗi Đăng Nhập Cloud/Standalone, Nâng Cấp Chat Tổng + Emotes/Pings/Voice Chat, 6 Cơ Chế Co-op `1..4P`, Chia Sẻ Loot Chống Dupe & Làm Gọn Kho Đồ `[I]`
- **Commit / Branch:** `main` (tiếp nối trực tiếp trên `5ef4140`)
- **Giai đoạn / Version:** `PIXTEL v4.1` — Resilient Cloud/Standalone Auth, Total Chat + Emotes/Pings + WebRTC Voice Chat, 6 Party-Scaled Co-op Mechanics, Shared Loot & Compact `[I]` Inventory
- **Đã làm (Done):**
  - **Sửa Lỗi Đăng Nhập / Đăng Ký Trên Mọi Môi Trường (`supabase/functions/pixtel-api/index.ts`, `supabase/migrations/20261205080000_cloud_auth_direct_fallback.sql`, `src/net/accountClient.ts`, `src/net/cloudSaveClient.ts`, `src/net/gameGatewayClient.ts`, `server/coopServer.ts`, `server/inMemoryRepository.ts`, `src/ui/HomeScreen.ts`, `src/ui/hudPreGameRedesign.css`):**
    - Mở rộng `isTrustedDynamicOrigin()` trong `pixtel-api` cho phép `trunglegit.github.io`, `pixtel.pages.dev`, `*.pixtel.pages.dev` và `localhost`/`127.0.0.1` mọi cổng.
    - Bổ sung cơ chế **Direct Supabase Fallback** trong `AccountClient`, `HttpCloudSaveProvider` và `GameGatewayClient`: khi `pixtel-api` bị chặn CORS (`403 Origin is not allowed`) hoặc lỗi mạng tạm thời, tự động chuyển sang Supabase Auth / PostgREST (`profiles`, RPC `resolve_login_email_by_username`, `save_own_player_save`) / Realtime trực tiếp mà vẫn giữ nguyên chặn tài khoản bị khóa thật (`403` ban); lưu nhớ `username -> email` cục bộ để tự điền lại và gợi mở ô Email nếu đăng nhập bằng tên tài khoản trên thiết bị mới.
    - Bổ sung `POST /api/auth/register` + `registerAccount()` băm `scrypt` trong `InMemoryPlayerDataRepository` & tự khởi tạo kho dev khi chạy `npm run server` không có `.env`, kèm fallback tài khoản trình duyệt WebCrypto SHA-256 khi chạy `npm run dev` thuần client.
    - Sửa lỗi cắt đáy nút `ĐĂNG NHẬP` & `TẠO TÀI KHOẢN` trên `#screen-home .home-card.pixel-window` (`overflow-y: auto; max-height: calc(100dvh - 20px)` + `@media (max-height: 860px)`).
  - **Chat Tổng (`Tổng`), 8 Emotes `[Y]`, 6 Tín Hiệu Chiến Thuật `[T]` & WebRTC Voice Chat `[Z]` (`index.html`, `src/ui/ChatPanel.ts`, `src/net/voiceChatManager.ts`, `src/net/coopClient.ts`, `server/coopServer.ts`, `src/ui/CoopModal.ts`, `src/ui/HUD.ts`):**
    - Thêm tab mặc định **`Tổng` (`all`)** hợp nhất mọi kênh chat với huy hiệu màu kênh (`[TG]`, `[KV]`, `[ĐỘI]`, `[BANG]`, `[MẬT]`), đếm tin chưa đọc, lệnh gõ nhanh `/p`, `/a`, `/g`, `/w`, khay **8 Biểu cảm Emote (`😊` / `[Y]`)** vẽ bóng thoại trực tiếp trên đầu nhân vật, và **6 Tín Hiệu Chiến Thuật (`📍` Tập hợp, `⚔` Tấn công, `🛡` Giữ trụ, `🆘` Cần cứu, `🎁` Chia đồ, `🧩` Cơ quan)**.
    - Xây dựng **`VoiceChatManager`** (`src/net/voiceChatManager.ts`) truyền tín hiệu SDP/ICE (`voice_signal`, `voice_state`) qua cả WebRTC PeerJS (`webrtc`) lẫn Dedicated Server (`ws`), hỗ trợ Tắt Mic, Tắt Loa, **Push-to-Talk giữ phím `[Z]`**, vòng sáng xanh khi đang nói (`AnalyserNode` VAD) trên `#hud-party-box` & `CoopModal`, thanh trượt âm lượng/tắt tiếng riêng từng đồng đội và tự chuyển sang chế độ **Chỉ Nghe** nếu thiếu micro.
  - **6 Cơ Chế Phối Hợp Co-op Tự Cân Chỉnh Quân Số (`1..4P`) & Chia Sẻ Loot Chống Nhân Bản (`src/systems/coopActivities.ts`, `src/world/spawner.ts`, `src/game.ts`, `src/net/protocol.ts`):**
    - Thiết kế động cơ Host-authoritative **`CoopActivitySystem`** tự động co giãn số ô, số laser, lượng máu trụ và chỉ tiêu theo quân số thực tế `partySize = 1..4`: (1) **🔮 Ô Nguyên Tố Mở Phong Ấn** (`elemental_pads`), (2) **⚡ Giải Đố Mạch Cổ Ngữ XOR** (`logic_circuit`), (3) **🧩 Xếp Hình Ma Trận Lăng Kính `3×3`** (`pattern_puzzle`), (4) **🏃 Vượt Chướng Ngại Vật Tia Laser Pha** (`obby_gauntlet`), (5) **🏰 Giữ Căn Cứ Lăng Kính 3 Đợt** (`hold_base` dùng `WorldSpawner.spawnScriptedEnemy`), và (6) **🚩 Cướp & Chuyền Cờ Tinh Thể `[F]`** (`capture_flag`).
    - Bổ sung **`CoopSharedLootSystem`** & nút **`🎁 THẢ CHO ĐỘI` / `🎁 THẢ NỬA`** trong túi `[I]`: trừ vật phẩm khỏi túi người thả trước khi sinh gói quà phát sáng ngoài bản đồ, khóa tự nhặt nhầm `1.4s`, và để Host phân xử nguyên tử **1 người thắng duy nhất** (`0%` nhân bản vật phẩm; tràn túi tự cất an toàn vào Rương Cá Nhân; không can thiệp hệ thống Giao Dịch Escrow của Khoa).
  - **Tái Thiết Kế Gọn Gàng Kho Đồ & Trang Bị `[I]` (`src/ui/InventoryModal.ts`, `style.css`):**
    - Nâng lưới túi từ `4` cột thưa lên **`7–9` cột gọn (`48px`)**, bổ sung tab lọc danh mục (`Tất cả`, `⚔ Vũ khí`, `🛡 Giáp/PK`, `🧪 Thuốc`, `💎 N.Liệu`), ô tìm kiếm tức thì, bộ sắp xếp (`Phẩm chất`, `Cấp +`, `Giá bán`, `Loại`), 3 nút lọc nhanh (`✔ Đúng Class`, `▲ Mạnh hơn`, `Ẩn ô trống`), nhãn `▲` xanh trên ô đồ mạnh hơn trang bị đang mặc, nháy đúp mặc/dùng nhanh, thu gọn thanh Tự bán thành 1 dòng gập mở, bảng Tiềm Năng `2×2`, và ghim cố định thanh nút thao tác lên đầu khung chi tiết.
  - **Kiểm Thử Tự Động (`tests/v41CoopAndAuthTests.ts`, `tests/featureTests.ts`):** Thêm **Suite 40** kiểm chứng đăng ký/đăng nhập Backend + Cloud CORS Fallback + chặn Ban `403`, đua tranh nhặt quà chống dupe, cả 6 cơ chế Co-op `1..4P`, Emotes/Pings và `VoiceChatManager`.
- **File chính đã sửa / thêm:** `supabase/functions/pixtel-api/index.ts`, `supabase/migrations/20261205080000_cloud_auth_direct_fallback.sql`, `server/playerDataRepository.ts`, `server/inMemoryRepository.ts`, `server/coopServer.ts`, `src/net/accountClient.ts`, `src/net/cloudSaveClient.ts`, `src/net/gameGatewayClient.ts`, `src/net/protocol.ts`, `src/net/coopClient.ts`, `src/net/voiceChatManager.ts`, `src/systems/coopActivities.ts`, `src/world/spawner.ts`, `src/game.ts`, `index.html`, `src/ui/HomeScreen.ts`, `src/ui/ChatPanel.ts`, `src/ui/CoopModal.ts`, `src/ui/HUD.ts`, `src/ui/InventoryModal.ts`, `src/ui/hudPreGameRedesign.css`, `style.css`, `tests/v41CoopAndAuthTests.ts`, `tests/featureTests.ts`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run typecheck` (`0` lỗi), `npm test` (**ALL 128/128 FEATURE SUITES PASSED CLEANLY!**), `npm run build` (`322` modules + `/admin` + `/wiki`), `npm run build:server`, `node scripts/check-secrets.mjs` (`569` files), `git -c core.whitespace=cr-at-eol diff --check`, và Playwright đa trình duyệt thực tế (`Desktop 1280×720` Host ↔ `Mobile 844×390` Guest: `status: "PASS"`, `pageErrors: []`, `consoleErrors: []`, Đăng ký/Đăng xuất/Đăng nhập thành công, Chat Tổng + 8 Emotes + 6 Pings + WebRTC Voice Chat kết nối sống, lưới túi `9` cột + Thả quà đội `0` dupe, hoàn thành 2P Elemental Pads, `0px` chồng lấn HUD).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không gây breaking change; không sửa đổi các module Khoa phụ trách (`Trade`, `Guild`, `Event`, `Attendance`, `GiftCode`). Để áp dụng bản vá CORS `pixtel-api` và RPC `20261205080000_cloud_auth_direct_fallback.sql` lên Supabase Cloud, chạy `supabase db push` & `supabase functions deploy pixtel-api` (trong lúc chờ deploy, Direct Supabase Fallback trên client đã tự động hoạt động trơn tru).
- **Gợi ý bước tiếp theo (Next Steps):** Deploy `pixtel-api` mới lên Supabase project `evdjkyqvohdisonvhfmv` và thử nghiệm thêm các bản đồ giải đố Co-op riêng theo mùa sự kiện.

### [2026-12-05 08:30 UTC] — `chu0n6-iot` — Mở Rộng Kho Tên Ngẫu Nhiên Tự Nhiên (`220` Biệt Danh Đời Thường/Lobby Lầy Lội, Xáo Bài Không Lặp & Tối Đa `24` Ký Tự)
- **Commit / Branch:** `main`
- **Giai đoạn / Version:** `PIXTEL v4.0.2+` — Character Naming UX & Natural Random IGN Pool
- **Đã làm (Done):**
  - **Kho `220` tên ngẫu nhiên tự nhiên & xáo bài Fisher-Yates (`src/utils/randomHeroNames.ts`):** Thay thế 12 tên xoay vòng tuần tự cũ bằng `RandomHeroNameRoller` xáo bài không lặp qua `220` tên mang văn phong game thủ đời thực (thoại tỉnh bơ kiểu *`Ơ Kìa Đừng Đánh`*, *`Đang Họp Tắt Mic`*, *`Tay Đang Bưng Bát`*, tâm trạng *`Tên Này Đã Tồn Tại`*, *`Còn Thở Còn Gỡ`*, nhân vật đời thường *`Chú Bảo Vệ Ca Đêm`*, *`Ông Chú Viettel`*, quán xá *`Cho Xin Ít Hành`*, kiếm hiệp tỉnh rụi *`Tại Hạ Xin Kiếu`*, *`Giang Hồ Mõm`*, nick lobby quốc tế *`my cat stepped on q`*, *`who pulled the boss`* và nhóm tên RPG cổ điển).
  - **Nâng giới hạn độ dài tên lên `24` ký tự & Tinh chỉnh lọc dấu tiếng Việt (`src/utils/playerName.ts`, `index.html`, `src/ui/HomeScreen.ts`, `src/ui/CoopModal.ts`, `src/systems/saveSystem.ts`, `server/coopServer.ts`):** Nâng `MAX_PLAYER_NAME_LENGTH` từ `16 -> 24`, cho phép các từ tiếng Việt có dấu hợp lệ (*`ngủ`*, *`lớn`*, *`lợn`*, *`lộn`*, *`buổi`*, *`bưởi`*, *`đeo`*, *`các`*) không bị nhận nhầm thành từ cấm không dấu trong khi vẫn chặn chặt từ tục/leetspeak, và thêm nút `🎲 NGẪU NHIÊN` trong sảnh Co-op `[P]`.
  - **Kiểm thử hồi quy (`tests/featureTests.ts`):** Kiểm tra toàn bộ `220` tên ngẫu nhiên (`<= 24` ký tự, không trùng, sạch bộ lọc), kiểm chứng từ tiếng Việt có dấu hợp lệ và cơ chế xáo bài không lặp `200` lượt liên tiếp.
- **File chính đã sửa / thêm:** `src/utils/randomHeroNames.ts`, `src/utils/playerName.ts`, `src/ui/HomeScreen.ts`, `src/ui/CoopModal.ts`, `index.html`, `src/systems/saveSystem.ts`, `server/coopServer.ts`, `tests/featureTests.ts`, `DEV_LOG.md`, `public/data/wiki-changelog.json`, `.brain/*`
- **Kiểm tra (Verified):** `npm run build:wiki`, `npm run typecheck`, `npm test` (`ALL 127/127 FEATURE SUITES PASSED CLEANLY!`), `npm run build`, `npm run build:server`, `node scripts/check-secrets.mjs`, `brain.py lint` (`0` issues).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không gây breaking change; bảo toàn trọn vẹn 12 tên cổ điển ban đầu và tương thích ngược 100% với SaveData cũ.
- **Gợi ý bước tiếp theo (Next Steps):** Có thể bổ sung thêm biệt danh theo sự kiện mùa hoặc hội thoại phản ứng nhẹ từ NPC khi gặp một số tên đặc biệt.

### [2026-12-05 07:30 UTC] — `chu0n6-iot` + Antigravity (`/swarm`) — Kiểm Thử Trực Tiếp PC / iOS / Android Co-op `[P]` Trên 4 Expansion Maps & Vá Toàn Diện Auth / Spawner / Mobile Wave-4 HUD
- **Commit / Branch:** `main` (port & tích hợp trực tiếp trên `ab12168`)
- **Giai đoạn / Version:** `PIXTEL v4.0.2` — Multi-Device PC (`1280×720`, `1920×1080`) + iOS Safari (`844×390`) + Android Chrome (`667×375`, `390×844`) Co-op & Mobile Expansion Stabilization
- **Đã làm (Done):**
  - **Chiến dịch Playwright Live Multi-Device Co-op `[P]` (`/swarm`):** Chạy trình duyệt thật ghép **PC Host (`1280×720`, `1920×1080`) ↔ Mobile Guest (`iOS Safari 844×390`, `Android Chrome 667×375` & `390×844`)** trên cả **4 Expansion Maps** (`beach`, `marsh`, `volcano`, `ice_cave`), kiểm tra đăng nhập tài khoản trên `dist/`, đồng bộ `mapId`/tọa độ/túi đồ, Joystick & 4-hướng đánh tay, Boss Lock từng map (`boss_beach_warden` `(1896,1928)`, `boss_marsh_blight` `(2024,2024)`, `boss_volcano_null` `(1960,1960)`, `boss_ice_cave_null` `(1992,1992)`), hạ Boss kích hoạt Host lên cấp + độc lập tiến trình giữa `volcano` & `ice_cave`, hồi sinh `[F]`, Teleport-to-Ally `⚡`, Chat Tổ Đội `16px`, Forge Mobile & `[F3]` Perf Overlay.
  - **Backend Auth Standalone Fallback (`src/config/api.ts`, `src/net/accountClient.ts`, `src/ui/HomeScreen.ts`):**
    - Cho phép `AccountClient` (`login`, `restore`, `accessToken`, `requestPasswordReset`, `logout`, `claimAccountSession`) và `HomeScreen._restoreAccount()` dùng Backend API (`/api/auth/login`, `/api/session/claim`, `/api/me`) khi thiếu biến Supabase (`!isConfigured && hasBackendApi()`).
    - Nâng cấp `API_BASE = readRuntimeApiOverride() || EXPLICIT_API_BASE || SUPABASE_FUNCTIONS_API_BASE` trong `src/config/api.ts` để toàn bộ client Phase 3/4/7 (`GuildClient`, `AttendanceClient`, `EventClient`, `LootClient`, `TradeClient`, `GiftCodeClient`) tôn trọng `pixtel_api_url_override_v1` khi tải trang — xóa sạch 26 lỗi HTTP `500` trên Vite Preview.
  - **Cô lập Bãi Quái Khỏi Đấu Trường Boss & Đồng Bộ BGM (`src/world/spawner.ts`, `src/audio/bgmSequencer.ts`):**
    - Trong `_resetExpansionMap()`, lọc `candidatePoints` cho 4 Expansion Maps (`!isSanctum`) cách tâm `bossArenas` tối thiểu `>= 12 * TILE_SIZE` (`192px`) kèm tọa độ dự phòng, giữ nguyên 5 phòng `dungeon_sanctum`; đồng bộ nhãn `BGM_TRACKS` (`Đầm Lầy Mù Sương`, `Bãi Biển San Hô`, `Hang Băng Lam`, `Núi Lửa Tro Đỏ`).
  - **Ổn Định HUD Tổ Đội & Giao Diện Mobile + Desktop Wave 4 (`src/ui/HUD.ts`, `src/ui/MobileTouchUI.ts`, `style.css`, `src/ui/hudPreGameRedesign.css`):**
    - Gắn 1 listener ủy quyền trên `this.partyBoxEl` và dùng `structSig` cập nhật tại chỗ `.hud-party-lv` / `.hud-party-hp > div` / `.hud-party-direction` để không hủy nút `⚡` (`[data-hud-tp]`) giữa nhịp chạm.
    - Ẩn `#mobile-rotate-banner` khi chưa vào trận hoặc đang mở modal (`z-index: 18`), căn chỉnh `#hud-layer` trên `src/ui/hudPreGameRedesign.css` cho Desktop `1280×720` (`.hud-boss-bar` lệch trái `-115px` nhường `.hud-toolbar`, `.toast-stack.boss-up { top: 144px; }`), Landscape `667×375`/`844×390` (cột trái `170px`, cột giữa `left: 179px; width: 154px`), và Portrait `390×844` (`#hud-party-box` `306px`, `#hud-boss-bar` `400px`, `.toast-stack` `475px`, `#hud-perf-overlay` `526px`).
  - **Kiểm Thử Hồi Quy (`tests/featureTests.ts`):** Bổ sung kiểm tra `RemoteAttackerOverride` unit scaling + bảo toàn `gainXp()`, cô lập bãi quái ngoài Boss Arena, khớp tên `BGM_TRACKS`, và vòng đời đăng nhập/khôi phục/đăng xuất `AccountClient` khi `!isConfigured`.
- **File chính đã sửa / thêm:** `src/config/api.ts`, `src/net/accountClient.ts`, `src/ui/HomeScreen.ts`, `src/world/spawner.ts`, `src/audio/bgmSequencer.ts`, `src/ui/HUD.ts`, `src/ui/MobileTouchUI.ts`, `style.css`, `src/ui/hudPreGameRedesign.css`, `tests/featureTests.ts`, `DEV_LOG.md`, `.brain/*`
- **Kiểm tra (Verified):** `npm run typecheck`, `npm test` (**ALL 127/127 FEATURE SUITES PASSED CLEANLY!**), `npm run build` (`320` modules + `/admin` + `/wiki`), `npm run build:server`, `node scripts/check-secrets.mjs` (`564` files), và Playwright `run_reverify.py` trên `dist/` (`status: "PASS"`, `consoleErrors: []`, `pageErrors: []`, `bossHudOverlaps` = `[]` trên cả `1280×720`, `844×390`, `667×375`, `390×844`, `rotateOverlaps: []`, Host lên cấp `10 -> 11` trên `#hud-level-pill`, `boss_ice_cave_null` còn sống `38614 HP` sau khi hạ `boss_volcano_null`), `brain.py lint` (`0` issues).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không gây breaking change; bảo toàn nguyên vẹn `v4.0.1` (`RemoteAttackerOverride`, `PR #5/#6`, `dungeon_sanctum`, Phase 3/4/6/7).
- **Gợi ý bước tiếp theo (Next Steps):** Chạy kiểm tra tương tự trên Safari iPhone thật / Chrome Android thật khi cấu hình `VITE_API_URL` production.

### [2026-12-05 13:55] — Antigravity — Khảo Sát Codebase, Chốt Convention & Đo Baseline Trước Khi Triển Khai Luồng Mở Đầu (Onboarding)
- **Commit / Branch:** `main` (trên nền `bd9243a` + `v4.1.1`)
- **Giai đoạn / Version:** `PIXTEL v4.2-onboarding` (Bước 0 — Survey & Baseline)
- **Đã làm (Done):**
  - **Tóm tắt Convention phát hiện qua khảo sát (`AGENTS.md`, `vite.config.ts`, `tsconfig.json`, `index.html`, `style.css`, `src/main.ts`, `src/game.ts`, `src/ui/*`, `src/systems/*`, `src/graphics/*`, `src/audio/*`, `src/net/*`, `server/coopServer.ts`, `tests/featureTests.ts`, `public/sw.js`):**
    - **Ngôn ngữ & Build:** TypeScript 5 (`strict: true`, `ES2022`, `bundler`), Vite 6 multi-entry (`main`, `admin`, `wiki`), chunking thủ công (`game-data`, `game-graphics`, `game-systems`, `game-vfx`, `game-world`, `game-audio`), zero external CDN, font `@fontsource-variable/pixelify-sans` + `@fontsource/be-vietnam-pro` đóng gói offline, tuân thủ `scripts/check-secrets.mjs --strict` (tuyệt đối không xuất hiện host cũ).
    - **Canvas & UI 16-bit:** Canvas 2D logic `480×270` (`BASE_VIEW_W/H`), tắt anti-alias (`imageSmoothingEnabled = false`), `image-rendering: pixelated`. Modal dùng DOM `.modal-backdrop` + `.pixel-window`/`.pixel-panel`/`.pixel-inset`/`.px-btn` (`src/ui/pixelUiKit.css`), điều phối qua `PixTelOpenWorldGame.setModal()`, ẩn/hiện bằng `.hidden`.
    - **Hệ thống Dữ liệu, Âm thanh, Mạng & Save:** `ChiptuneSynth` + `BgmSequencer` (`localStorage`, tự mở khóa sau cử chỉ đầu tiên); `SaveSystem` hỗ trợ `SaveDataV2`/`SaveDataV3` + `sanitizeSaveData()` + backup + scope `pixtel_save_<scope>`; Co-op `CoopClient` dùng `PlayerNetSnapshot` (`WS_PROTOCOL_VERSION = 3`); test tích hợp qua `esbuild` + Node ESM (`tests/featureTests.ts`). Ngoài ra `tests/phase6AutogenTests.ts` kiểm tra parity giữa `Object.keys(ITEMS)`/`CLASSES` với `public/data/wiki-catalog.json` → cần chạy `npm run build:wiki` mỗi khi thêm item/class field.
  - **Quyết định thiết kế cho các điểm mở (cẩn trọng & tương thích ngược `127/127` suite cũ):**
    - Đặt cờ cấu hình `ONBOARDING_ENABLED` (mặc định `true`, tắt qua `?onboarding=0` hoặc `VITE_ONBOARDING_ENABLED=false`) trong `src/config/onboarding.ts` để giữ trọn đường fallback về `HomeScreenUI` + `ClassSelectUI` cũ.
    - Giữ nguyên `/api/auth/*` của Supabase trên `server/coopServer.ts`; gắn API Onboarding mới dưới `/api/v1/auth/*`, `/api/v1/characters/*`, `/api/v1/servers` ủy quyền cho `server/authServer.ts`.
    - Ở chế độ Offline (`LocalAuthApi`), tài khoản cục bộ chỉ bảo vệ ở mức thiết bị (`WebCrypto PBKDF2-SHA256`, salt 16B, ≥ 210.000 vòng, lưu tách khỏi save tại `pixtel_local_auth_db_v1`) và kiểm tra trùng tên nhân vật theo phạm vi thiết bị; khi vào Co-op sẽ đính kèm hậu tố `#<4 ký tự accountId>` nếu trùng tên hiển thị cục bộ. Tài khoản Guest offline gắn `accountScope = "guest_<deviceId>"` để bảo toàn save bền vững theo `deviceId`, vẫn giữ nguyên `setAccountScope(null)` tạm thời cho tương thích v3.6.
- **File chính đã sửa / thêm:** `DEV_LOG.md`
- **Kiểm tra (Verified) — Mốc Baseline:**
  - `npm run typecheck`: PASS (`0` lỗi client + server).
  - `npm test`: PASS (**127/127** Feature Suites).
  - `npm run build`: PASS (`320` modules): `index.html` `12.12 kB` gzip, `main.css` `29.93 kB` gzip, `main.js` `99.19 kB` gzip, `game-data` `91.44 kB` gzip, `game-graphics` `60.18 kB` gzip, `game-systems` `53.31 kB` gzip, `game-audio` `11.77 kB` gzip (tổng nhóm core: **`357.94 kB` gzip**).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Bắt đầu bước B1 triển khai nền tảng Onboarding.
- **Gợi ý bước tiếp theo (Next Steps):** Thực hiện B1 (`flow.ts`, `palette.ts`, `vi.ts`, `validators.ts`, `sessionStore.ts`, `localAuthApi.ts`, test nền).

### [2026-12-05 14:15] — Antigravity — Khắc phục vòng lặp redirect `/admin` trên Cloudflare Pretty URLs & Phát hành Live `https://pixtel.pages.dev/`
- **Commit / Branch:** `main` (nối tiếp `6fca689`)
- **Giai đoạn / Version:** `PIXTEL v4.1.1` — Production Live Cutover & Loopback/Redirect Hardening
- **Đã làm (Done):**
  - **Bảo vệ runtime trên HTTPS (`src/config/api.ts`):** Bổ sung `isLoopbackEndpointUrl()` & `isHttpsPublicPage()` để `getApiBase()`, `getDedicatedServerApiBase()`, `getWsBase()`, `isGatewayWsConfigured()`, và `resolveApiBase({ prod: true })` tự động bỏ qua các địa chỉ loopback/http/ws thường (`127.0.0.1`/`localhost`) khi trang chạy trên HTTPS công khai, rơi sạch về Supabase Edge Function `pixtel-api`.
  - **Khử biến loopback khi đóng gói (`scripts/deploy.mjs`):** Thêm `sanitizeProdPublicUrl()` ghi đè `VITE_API_URL` & `VITE_WS_URL` thành rỗng nếu đang trỏ loopback/`http://`/`ws://` từ `.env` máy local trước khi gọi `npm run build`.
  - **Sửa vòng lặp redirect `/admin` trên Cloudflare Pages (`public/_redirects`, `public/_headers`):** Gỡ rule `/admin /admin.html 301` xung đột với Pretty URLs (`308 /admin.html -> /admin`) của Cloudflare Pages và bổ sung `Cache-Control: public, max-age=0, must-revalidate` cho cả `/admin` lẫn `/admin.html`.
  - **Kiểm thử (`tests/authTests.ts`):** Bổ sung assertion kiểm tra `resolveApiBase` & `isGatewayWsConfigured` chống rò rỉ `http://127.0.0.1:8787` / `ws://127.0.0.1:8787` trên `https://pixtel.pages.dev`.
- **File chính đã sửa / thêm:** `src/config/api.ts`, `scripts/deploy.mjs`, `public/_redirects`, `public/_headers`, `tests/authTests.ts`, `DEV_LOG.md`
- **Kiểm tra (Verified):** Chạy `npm run deploy:check`, `npm test` (`127/127`), kiểm tra HTTP live `pixtel.pages.dev` (`/`, `/wiki/`, `/admin`, `/PixTel/wiki/`, `/sitemap.xml`, `/robots.txt`).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Đã tạo dự án Cloudflare Pages `pixtel` và phát hành live tại `https://pixtel.pages.dev/`.
- **Gợi ý bước tiếp theo (Next Steps):** Đẩy mã nguồn sang repo GitLab/Forgejo bằng `npm run git:migrate` khi bạn sẵn sàng sử dụng CI/CD tự động.

### [2026-12-05 13:45] — Antigravity — Di cư PIXTEL hoàn toàn khỏi GitHub sang Cloudflare Pages (`pixtel.pages.dev`) & GitLab CI/CD
- **Commit / Branch:** `main` (migration trên nền `ab12168`)
- **Giai đoạn / Version:** `PIXTEL v4.1.0` — Independent Hosting, Zero-GitHub OAuth2 & CLI/CI Deploy
- **Đã làm (Done):**
  - **Tên miền miễn phí & Static Hosting (`https://pixtel.pages.dev/` + mirror `https://pixtel.gitlab.io/pixtel/`):** Cập nhật `vite.config.ts` (`base: process.env.VITE_BASE_PATH || "./"`), `index.html`, `wiki/index.html`, `scripts/buildWikiSeo.ts`, `src/wiki/*`, `public/sw.js` (`pixtel-pwa-v4.1-pages`), `docs/wiki-guides/faq.md`, và bổ sung `public/_headers`, `public/_redirects`, `public/404.html` tự khử prefix `/PixTel` cũ.
  - **Di chuyển Save người chơi không mất dữ liệu:** Thêm `exportPortableSaveBundle` / `importPortableSaveBundle` vào `src/systems/saveSystem.ts` kèm trang chuyển hướng + trích xuất JSON 1 chạm `scripts/legacy-gh-pages-redirect.html`.
  - **Gỡ bỏ phụ thuộc GitHub tại Backend, Admin OAuth2 & Supabase Live:** Tái cấu trúc `SuperAdminOAuthService` (`ADMIN_OAUTH_PROVIDER=gitlab|forgejo`, `/api/admin/auth/oauth/start|callback`, `ADMIN_SUPER_ADMIN_WHITELIST`), cập nhật `coopServer.ts`, `playerDataRepository.ts`, `inMemoryRepository.ts`, `adminService.ts`, `src/admin/*`, `accountClient.ts`, `render.yaml`, `.env.example`, `supabase/config.toml`; deploy sống Supabase Edge Function `pixtel-api` **v4** và xác nhận CORS preflight (`pixtel.pages.dev` & `*.pixtel.pages.dev` -> `204`, legacy origin -> `403`).
  - **CI/CD, CLI Deploy 1 Lệnh & Tài Liệu Cộng Tác:** Xóa toàn bộ `.github/`, thêm `.gitlab-ci.yml`, `.gitlab/*`, `.forgejo/workflows/ci.yml`, `scripts/deploy.mjs` (`npm run deploy` / `deploy:preview` / `deploy:check`), `scripts/migrate-git-remote.mjs`, chế độ `--strict` zero-GitHub cho `scripts/check-secrets.mjs`, cập nhật `tests/*` và viết lại `CONTRIBUTING.md`, `README.md`, `docs/*`, `scripts/restore.md`, `AGENTS.md`, `GEMINI.md`.
- **File chính đã sửa / thêm:** `vite.config.ts`, `package.json`, `render.yaml`, `.env.example`, `.gitlab-ci.yml`, `.forgejo/workflows/ci.yml`, `public/{_headers,_redirects,404.html,sw.js}`, `scripts/{deploy.mjs,migrate-git-remote.mjs,check-secrets.mjs,buildWikiSeo.ts,legacy-gh-pages-redirect.html}`, `server/{superAdminAuth.ts,coopServer.ts,playerDataRepository.ts,inMemoryRepository.ts,adminService.ts}`, `src/{admin/*,net/accountClient.ts,net/mailboxTypes.ts,systems/saveSystem.ts,wiki/*}`, `supabase/{config.toml,functions/pixtel-api/index.ts}`, `tests/{superAdminOAuthTests.ts,authTests.ts,phase6WikiTests.ts,phase6LiveSeoTests.ts,phase6GuidesTests.ts,batchProductionTests.ts,featureTests.ts}`, `CONTRIBUTING.md`, `README.md`, `docs/*`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run deploy:check` PASS (`check-secrets --strict`, `export:map-drops`, `build:wiki`, `typecheck`, `vite build`), `npm test` PASS (`127/127` feature suites), `npm run build:server` PASS (`dist-server/coopServer.mjs` 1.1mb), smoke-test live `vite preview` (`200 OK` toàn bộ route + 0 broken/external refs) + `dist-server/coopServer.mjs` (`prod=200`, `*.pixtel.pages.dev=200`, legacy origin=`403`, `oauthProvider=gitlab`), và Supabase Edge Function `pixtel-api` v4 `ACTIVE` (`204` CORS preflight cho `pixtel.pages.dev` / `*.pixtel.pages.dev`, `403` cho legacy origin).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Còn các thao tác tài khoản ngoài máy local cần người dùng hoàn tất 1 lần (tạo repo `gitlab.com/pixtel/pixtel`, liên kết Cloudflare Pages `pixtel` & cấu hình GitLab CI/CD / GitLab OAuth App theo hướng dẫn kèm theo) trước khi chạy `npm run git:migrate` và `npm run deploy`.
- **Gợi ý bước tiếp theo (Next Steps):** Hoàn tất checklist tạo tài khoản Cloudflare Pages & GitLab ở báo cáo bàn giao, chạy `npm run git:migrate -- https://gitlab.com/pixtel/pixtel.git --keep-legacy` và `npm run deploy`.

### [2026-12-05 12:55] — Antigravity + Swarm (`Bot_Knight`, `Bot_Mage`, `Bot_Rogue`, `Bot_Tinker`) — Kiểm Định Stress-Test 4 Class Co-op, Cân Bằng Sức Mạnh/Kinh Tế & Vá 9 Lỗi Đồng Bộ Mạng
- **Commit / Branch:** `main` (hợp nhất PR #5/#6 trên `4817819`)
- **Giai đoạn / Version:** `PIXTEL v4.0.1` — 4-Player Co-op Sync & Balance Patch
- **Đã làm (Done):**
  - **Chiến dịch Stress-Test `/swarm` 4 Class đồng thời:** Chạy thực chiến 4 bot đại diện 4 hệ phái (`Prism Knight`, `Chroma Mage`, `Bit Rogue`, `Pixel Tinker`) cùng 1 phòng WebSocket Co-op qua 4 bài test (Town/Shop/Quest -> Quái thường Solo vs 4p -> Tinh Anh & Boss + Chaos Reconnect/Host Migration) và gỡ bỏ toàn bộ script tạm `tests/multiplayer-swarm/`.
  - **Patch Cân Bằng & Kinh Tế ([src/data/classes.ts](src/data/classes.ts), [src/data/equipments.ts](src/data/equipments.ts), [src/systems/inventorySystem.ts](src/systems/inventorySystem.ts), [src/world/spawner.ts](src/world/spawner.ts), [src/systems/combat.ts](src/systems/combat.ts)):**
    - Điều chỉnh `bit_rogue` (`crit: 22 -> 16`, `critMult: 2.1 -> 1.95`, nổ ảo ảnh `ws_frame_skip`: `2.25x -> 1.85x`) và `pixel_tinker` (`atk: 10 -> 12`, `atkCooldown: 0.25 -> 0.22`).
    - Thêm `computeCoopEnemyScale(N)` (`HP *= 1 + 0.65*(N-1)`, `BleachShield *= 1 + 0.50*(N-1)`, `ATK *= 1 + 0.12*(N-1)`), `WorldSpawner.setCoopPartySize()`, `computeCoopXpMultiplier(N)` (`max(0.65, 1 - 0.10*(N-1))`) và nhân `0.8x` Vàng quái thường khi `partySize >= 2` (giữ `1.0x` Vàng Boss), hợp nhất sạch với cân bằng nhịp Boss/Armor PR #6 và hệ Camera Zoom/Auto-Res PR #5.
    - Nâng giá `bp_upgrade_1` (`250 -> 380`G) và vũ khí Meadow Tier 2 (`90/92 -> 160`G).
  - **Vá 9 Lỗi Đồng Bộ Multiplayer ([src/game.ts](src/game.ts), [src/net/protocol.ts](src/net/protocol.ts), [src/net/coopClient.ts](src/net/coopClient.ts), [src/world/entities.ts](src/world/entities.ts), [src/ui/HomeScreen.ts](src/ui/HomeScreen.ts)):**
    - **Bug #1 & #5 (`hit_enemy` + `RemoteAttackerOverride` + `damage_ack`):** Gỡ bỏ đoạn ghi đè `this.player.level` trên Host khiến mất cấp khi Guest kết liễu; đánh giá sát thương/nguyên tố theo chỉ số thật của Guest và trả gói `damage_ack` để Guest hiện số sát thương chuẩn mà không kích hoạt hồi máu/Overdrive giùm Host.
    - **Bug #2 (`enemyProjectiles` + `hazards` + `enemy_direct_strike`):** Đồng bộ đạn quái, vùng AoE/telegraph và đòn quét hình nón/đường thẳng của Quái/Boss sang Guest kèm khả năng Chroma Dodge / Parry cục bộ; bật sync đủ quái tuần tra mỗi 16 nhịp.
    - **Bug #3 & #6 (Broadcast 4 người & Summon Render):** Gửi `ROOM_WIDE_PACKET_TYPES` trực tiếp qua relay WS (và forward cho WebRTC Host) để mọi Guest thấy chuyển động nhau tức thì; đồng bộ + vẽ `turrets`, `droneActive`, `cloneActive` của đồng đội trong phạm vi `_isSameWorldInstance`.
    - **Bug #4 (Chống nhảy cóc Portal/Thánh Điện):** Ràng buộc `_canCoopFollowOrTeleportToMap` kiểm tra `minLevel`, chỉ số `dungeon_sanctum` và phong ấn cổng trên `teleportToCoopPeer` / `_syncCoopGuestMap`, truyền `markDiscovered = false` để Co-op follow không mở vĩnh viễn Fast Travel chơi đơn.
    - **Bug #7 & #9 (Host Migration, Aggro Lock & Guest Server Viewer):** Bảo toàn `wsIntent`, `homeX/homeY/atk/def` của quái và trạng thái hồi sinh camp sau khi chuyển Host; thêm khóa aggro `1.2s` tránh boss xoay chong chóng; cho phép Khách mở bảng `#home-server-panel` xem sức chứa shard công cộng kèm hướng dẫn Co-op `[P]`.
- **File chính đã sửa / thêm:** `src/data/classes.ts`, `src/data/equipments.ts`, `src/systems/inventorySystem.ts`, `src/world/entities.ts`, `src/net/protocol.ts`, `src/net/coopClient.ts`, `src/world/spawner.ts`, `src/systems/combat.ts`, `src/game.ts`, `src/ui/HomeScreen.ts`, `tests/coopBalancePatchTests.ts`, `tests/featureTests.ts`, `DEV_LOG.md`, `public/data/wiki-catalog.json`, `public/data/wiki-changelog.json`, `public/sitemap.xml`
- **Kiểm tra (Verified):** `npm run export:map-drops`, `npm run build:wiki`, `npm run typecheck`, `npm test` (`ALL 127/127 FEATURE SUITES PASSED CLEANLY!`), `npm run build`, `npm run build:server`, `node scripts/check-secrets.mjs`, `brain.py lint` (`0` issues).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không gây breaking change; test hồi quy Backpack T1 trong `tests/featureTests.ts` đã cập nhật khớp ngưỡng `380G` mới và giữ trọn vẹn Suite 38 (Camera Zoom) + Suite 39 (Co-op Balance/Sync).
- **Gợi ý bước tiếp theo (Next Steps):** Thực hiện di chuyển toàn bộ PIXTEL khỏi GitHub sang tên miền miễn phí `pixtel.pages.dev` & GitLab CI/CD.

### [2026-12-05 09:36] — Antigravity + Swarm (`tuner`, `playtester`, `verifier`) — Đại Tu Độ Khó Quái/Boss, Cân Bằng 4 Class & Co-op Scaling (Nhánh `feat/difficulty-overhaul`)
- **Commit / Branch:** `feat/difficulty-overhaul` (tách từ `7982338`)
- **Giai đoạn / Version:** `PIXTEL v4.0+` — Difficulty Overhaul & 4-Player Co-op Combat Balance
- **Đã làm (Done):**
  - **Tái cân bằng chỉ số Quái, Boss Phụ & 8 Boss (`src/data/enemies.ts`, `src/world/spawner.ts`, `docs/BALANCE.md`):** Giữ nguyên `null_slime` Lv.1 (`74 HP / 14 ATK / 3 DEF`) công bằng cho tân thủ thị trấn; nâng mạnh HP/ATK/DEF/BleachShield từ giữa đến cuối game (Xing Warden `4.400→5.060`, Blight Prism `9.400→11.891`, Gilded Null `15.800→22.167`, The Eraser `21.500→33.379 HP` & `611 ATK`) và rút ngắn độ trễ khởi chiến của Boss (`aiTimer` `0.45–0.8s`, `specialTimer` `1.6–2.3s`).
  - **Nhịp chiến đấu, Giáp Trắng & Chống sốc sát thương (`src/systems/combat.ts`):** Tăng hấp thụ BleachShield lên `55%`, siết `invuln` trúng đòn còn `0.28s` và Chroma Dodge còn `0.32s` (`1.35×` counter), đẩy tốc độ ra đòn quái/Boss (`cdRate = 1.30`; Boss `aiTimer` `2.15/1.65/1.35s`, `specialTimer` `3.10/2.45/2.00s`), bổ sung giáp Phase 2/3 (`1.25×`/`1.45×`) & Lv>=12 (`1.15×`), khóa trần single-hit Boss theo bậc (`<= 4.5%` / `1.250` Solo ở `Lv >= 16`), và sửa lỗi out-of-bounds trong `_linePierceHit` / `_meleeArcHit` khi splash tiêu diệt nhiều quái cùng lúc.
  - **Cân bằng dồn sát thương 4 Class & Co-op Multi-Player Scaling (`src/systems/combat.ts`):** Điều chỉnh AoE/burst của `prism_knight` (`N1-N3: 0.92/1.05/1.40`, Charged `1.75×`, `[E] Shield 0.80–0.85s`, `[Q] Storm 0.56×/0.30s`) và `chroma_mage` (`N1-N3: 0.84/0.84/1.10`, Charged `0.56×`, `[Q] Meteor 1.65×`, `reactionIcd = 0.85s`, splash `0.45×` tối đa 3 mục tiêu phụ, tia Prism `0.35×`); bổ sung Co-op Host scaling (`HP ×3.70`, `Shield ×2.95`, `ATK ×1.60`, `DEF ×1.54`, `partyMitMult 0.735×`, `cdRate ×1.30`, Boss hit cap `850` ở 4P) kèm đòn đe dọa cục bộ trên Guest (`isCoopGuest`).
- **File chính đã sửa / thêm:** `src/data/enemies.ts`, `src/systems/combat.ts`, `src/world/spawner.ts`, `docs/BALANCE.md`, `DEV_LOG.md`, `public/data/wiki-catalog.json`, `public/data/wiki-changelog.json`, `public/sitemap.xml`, `public/robots.txt`
- **Kiểm tra (Verified):** Headless playtest Before/After trên `tests/difficulty-sim/runPlaytest.ts` (Solo TTK Boss +65%..+102%, Eraser 4P Co-op `1.50s→11.03s` với `123.502 HP`), `npm run typecheck`, `npm run build:wiki`, `npm test` (126/126 feature suites), `npm run build`, `npm run build:server`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không đụng các file multiplayer net/server protocol hay camera. Tạm thời có script mô phỏng tại `tests/difficulty-sim/runPlaytest.ts` (tách riêng khỏi `src/`).
- **Gợi ý bước tiếp theo (Next Steps):** Kiểm thử thực tế trên trình duyệt Solo & Co-op 4 người và quyết định giữ hoặc dọn `tests/difficulty-sim/runPlaytest.ts` trước khi merge PR.

### [2026-12-05 08:57] — Antigravity — Port Sạch Tính Năng Camera Zoom & Auto-Resolution Lên `origin/main` (Nhánh `feat/camera-zoom-auto-res`)
- **Commit / Branch:** `feat/camera-zoom-auto-res` (tách trực tiếp từ `origin/main` `110ddc7`)
- **Giai đoạn / Version:** `PIXTEL v4.0+` — Camera Tầm Nhìn Đa Độ Phân Giải & Live Preview (Không đụng Multiplayer/Combat/Server)
- **Đã làm (Done):**
  - **Tách World Camera Scale khỏi HUD Scale & Auto-Resolution (`src/systems/cameraSettings.ts`, `src/game.ts`, `src/vfx/vfxManager.ts`):** Tự phát hiện độ phân giải màn hình kết hợp OS DPI scaling (`HD ≤1366×768 → 1.30x`, `FHD 1920×1080 → 1.10x`, `2K/QHD 2560×1440 → 0.90x ~18.75 ô dọc`, `4K/Ultrawide → 0.95x`), áp dụng Min/Max FOV Clamp an toàn (`0.75x..1.35x` / `356×200..640×360`), tự lắng nghe `resize` (debounce 120ms) ở chế độ `auto`, khóa `ctx.imageSmoothingEnabled = false` và đồng bộ `VfxManager.resize()`.
  - **Điều khiển Cài đặt Camera & Live Preview (`index.html`, `style.css`, `src/main.ts`):** Bổ sung khung **Tầm nhìn Camera** ngay trong Pause Modal (`4` preset `Tự động` / `Gần` / `Cân bằng` / `Xa & Rộng`, thanh trượt slider mượt live-preview qua nền mờ, hiển thị profile độ phân giải + số ô tile + nút reset mặc định theo màn hình, lưu bền vào `localStorage`), giữ font `>= 12px` chuẩn `Be Vietnam Pro`.
  - **Đồng bộ Coordinate Mapping, Viewport Culling & Minimap FOV (`src/game.ts`, `src/ui/HUD.ts`, `tests/featureTests.ts`):** Cập nhật toàn bộ `_clampCamX`/`_clampCamY`, culling map/entity/overlay/mouse sang `viewW`/`viewH`, bổ sung `screenToWorld`/`worldToScreen`, khung FOV cyan live trên Minimap, và **Suite 38** kiểm tra profile HD/FHD/DPI-125%/2K/Ultrawide/4K, FOV clamps và round-trip chuột.
- **File chính đã sửa / thêm:** `src/systems/cameraSettings.ts`, `src/game.ts`, `src/vfx/vfxManager.ts`, `src/ui/HUD.ts`, `src/main.ts`, `index.html`, `style.css`, `tests/featureTests.ts`, `DEV_LOG.md`, `public/data/wiki-changelog.json`, `public/sitemap.xml`, `public/robots.txt`
- **Kiểm tra (Verified):** `npm run typecheck`, `npm run build:wiki`, `npm test` (tất cả suite bao gồm Suite 38 Camera Zoom & Auto-Resolution), `npm run build`, `npm run build:server`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Nhánh tách sạch trên `origin/main` (`110ddc7`), **0 file** thuộc Multiplayer/Co-op/Combat/Balance/Backend bị thay đổi nên merge/PR vào `main` không gây xung đột với code Multiplayer đã hoàn thiện.
- **Gợi ý bước tiếp theo (Next Steps):** Kiểm tra trực quan nhanh trên màn hình thật hoặc mở PR merge `feat/camera-zoom-auto-res` vào `main`.

### [2026-12-04 22:55] — Antigravity + Swarm (`m-server-db`, `m-world-systems`, `m-ui-modals`, `m-game-tests`) — Hợp Nhất Toàn Diện Nhánh Redesign 10-Map/Portal/NPC & Phase 3/4/6/7 Vào `main` (`Wave 4 UI/Rigs` + `Cloud Auth/Chat` + `Super Admin`)
- **Commit / Branch:** `main` (merge `feat/redesign-map-npc-tests-and-data-sync` `db12afc` vào `main` `ea4c28c`)
- **Giai đoạn / Version:** `PIXTEL v4.0 (Unified Main)` — Hợp Nhất Toàn Bộ Gameplay, UI/UX 16-Bit, Backend & Kiến Trúc Tiến Trình Mới
- **Đã làm (Done):**
  - **Hợp nhất `33` file xung đột chéo bằng `4` Swarm workers (`m-server-db`, `m-world-systems`, `m-ui-modals`, `m-game-tests`):** Bảo toàn nguyên vẹn **Wave 4 16-Bit UI/HUD Overhaul (9 Khu Vực)** + `27` quái/boss khung xương phân cấp (`SkeletonRig`, `codixel-enemies`) + **Phase Đồ Họa PA 1** + **Cloud Supabase Auth & Session Leases (`pixtel-api`)** + **Cloud Realtime Chat** + **Final Super Admin GitHub OAuth & `/admin.html`** + **Stabilization `BUG 01–16`** CÙNG **Thế Giới 10 Map Tuyến Tính (`town` Ngoại Vi Rừng Khởi Nguyên + `dungeon_sanctum`), 8 Cổng Niêm Phong Leo Thang, Cổng Thánh Điện Kiểm Định Chỉ Số, Anti-Snowball Boss 1–3, 10 NPC Chuyên Trách Vùng, Font Tiếng Việt `Be Vietnam Pro` SIL OFL + Tùy Chỉnh Cỡ Chữ, Phase 3 Trade Escrow & Bang Hội, Phase 4 Loot Pity & Save Migration, Phase 6 `/wiki`, và Phase 7 LiveOps `UTC+7`**.
  - **Đồng bộ giao diện & Seam đa hệ:** Hợp nhất `game.ts`, `coopServer.ts`, `MailboxClient`/`MailboxModal` hỗ trợ song song cả luồng `/api/mailbox*` (Admin/Phase A) lẫn `/api/mail*` (LiveOps Phase 7); đồng bộ 4 Expansion Boss ID (`boss_beach_warden`, `boss_marsh_blight`, `boss_volcano_null`, `boss_ice_cave_null`) + `boss_gilded_null` qua `WorldSpawner`, `lootTables.ts`, `phase4ExportTests.ts` và `phase4LootServerTests.ts`; bổ sung `"dungeon_sanctum"` cho `BGM_TRACKS` (`src/audio/bgmSequencer.ts`), `WAYPOINT_THEMES` (`src/graphics/pillarModels.ts`), `PORTAL_SHORT_LABEL` (`src/graphics/portalModels.ts`); cập nhật `package.json` (`--external:@fontsource/be-vietnam-pro`) và sửa DOM/timing seam cho `tests/progressiveMapNpcTests.ts` + Suite `20c` trong `tests/featureTests.ts`.
- **File chính đã sửa / thêm:** `DEV_LOG.md`, `README.md`, `index.html`, `vite.config.ts`, `style.css`, `package.json`, `docs/BALANCE.md`, `docs/CREDITS.md`, `server/coopServer.ts`, `server/mailboxService.ts`, `server/playerDataRepository.ts`, `server/inMemoryRepository.ts`, `src/net/protocol.ts`, `src/net/mailboxClient.ts`, `src/net/gameGatewayClient.ts`, `src/data/maps.ts`, `src/data/lootTables.ts`, `src/systems/combat.ts`, `src/systems/saveSystem.ts`, `src/world/interactables.ts`, `src/world/spawner.ts`, `src/graphics/heroSprites.ts`, `src/graphics/pillarModels.ts`, `src/graphics/portalModels.ts`, `src/audio/bgmSequencer.ts`, `src/ui/HUD.ts`, `src/ui/HomeScreen.ts`, `src/ui/DialogueModal.ts`, `src/ui/MailboxModal.ts`, `src/ui/ChatPanel.ts`, `src/ui/QuestJournalModal.ts`, `src/game.ts`, `src/main.ts`, `supabase/tests/rls.test.sql`, `tests/featureTests.ts`, `tests/phase4Tests.ts`, `tests/phase4ExportTests.ts`, `tests/phase4LootServerTests.ts`, `tests/progressiveMapNpcTests.ts`, `.brain/*`, `public/data/*`, `public/sitemap.xml`, `public/robots.txt`
- **Kiểm tra (Verified):** `npm run export:map-drops` (`95 tables, 1140 rows, 130 unique items, 0 gaps`), `npm run build:wiki` (`163 items, 27 enemies, 10 maps, 97 changelog entries, 32 sitemap URLs`), `npm run typecheck`, `npm run build` (`dist/index.html`, `dist/admin.html`, `dist/wiki/index.html`), `npm run build:server`, `npm test` (`ALL 125/125 FEATURE SUITES PASSED CLEANLY!`), `node scripts/check-secrets.mjs`, `brain.py lint` (`0` issues).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không gây breaking change; trước khi bật production server cần áp dụng bổ sung các migrations `20261204090000`–`20261204113000` lên Supabase và cấu hình `GITHUB_OAUTH_*`, `MAINTENANCE_TOKEN` trên Render.
- **Gợi ý bước tiếp theo (Next Steps):** Phát hành bản hợp nhất trên GitHub Pages & Render và tiếp tục triển khai các pha Hầm Ngục Sự Kiện / Kinh tế từ `docs/GAME_DESIGN.md`.

### [2026-12-04 19:55] — Antigravity + Swarm (`r-docs-balance`, `r-maps-portals`, `r-npcs-ui`, `r-verifier`) — Tái Thiết Kế Map Khởi Đầu Khép Kín, 8 Cổng Niêm Phong Leo Thang, Cổng Thánh Điện Kiểm Định Chỉ Số, Chống Snowball Boss & 10 NPC Vùng
- **Commit / Branch:** Stacked 4 nhánh trên `docs/redesign-2-3-research-and-game-design` (`0dbd57b`): `docs/redesign-portal-npc-anti-snowball` → `feat/redesign-progressive-maps-and-portals` → `feat/redesign-dungeon-map-and-regional-npcs` → `feat/redesign-map-npc-tests-and-data-sync` (`db12afc`)
- **Giai đoạn / Version:** `PIXTEL v3.9.5-redesign` — Phê duyệt Lộ Trình Kết Hợp `A + B + C` & Triển Khai Kiến Trúc Tiến Trình Mới
- **Đã làm (Done):**
  - **Nghiên cứu & Chốt thiết kế ([docs/DESIGN_RESEARCH.md](docs/DESIGN_RESEARCH.md), [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md), [docs/BALANCE.md](docs/BALANCE.md)):** Bổ sung phân tích tham chiếu Valheim/Terraria/PoE/CrossCode (Mục `2.4`), chốt lộ trình `A + B + C Hybrid`, cập nhật bảng 10 bản đồ & Cẩm nang [docs/wiki-guides/first-7-days.md](docs/wiki-guides/first-7-days.md) + [src/wiki/guidesData.ts](src/wiki/guidesData.ts).
  - **Thế giới khép kín & Chuỗi 10 Bản Đồ ([src/world/worldMap.ts](src/world/worldMap.ts), [src/world/spawner.ts](src/world/spawner.ts), [src/data/maps.ts](src/data/maps.ts), [src/data/worldConfig.ts](src/data/worldConfig.ts)):** Xây tường đá bao kín `town` (`[54..92, 68..92]`) kèm **Ngoại Vi Rừng Khởi Nguyên** (6 `null_slime` Lv 1 + 2 `iron_vein`), cô lập spawn theo `mapId`, thêm bản đồ **5 phòng thử thách `dungeon_sanctum`** (*Bí Cảnh Đền Thờ Vô Sắc*, [src/world/mapInstanceLayout.ts](src/world/mapInstanceLayout.ts)) hỗ trợ `dungeonChallengeTier` `1 / 2 / 3` (`1.0× / 1.35× / 1.75×`).
  - **8 Cổng Niêm Phong Leo Thang & Cổng Thánh Điện Quảng Trường ([src/data/portalRules.ts](src/data/portalRules.ts), [src/game.ts](src/game.ts), [src/world/interactables.ts](src/world/interactables.ts), [src/systems/saveSystem.ts](src/systems/saveSystem.ts)):** Gỡ bỏ mọi lối tắt nhảy cóc từ `town`; thiết kế 8 ấn niêm phong tăng tiến từ `town_to_meadow` (Lv 2 + 3 Lõi Glitch + 2 Quặng Sắt) tới `ice_cave_to_ruins` (Lv 17 + 3 Boss + 2 Lõi Băng Vĩnh Cửu + 4 Tinh Thể Băng + 1 Lăng Kính Hư Vô + 1500G); bổ sung Cổng Thánh Điện `town_to_dungeon` `(86, 82)` kiểm tra lặp lại **Lv >= 10, ATK+MAG >= 75, DEF >= 35, MaxHP >= 480**; lưu bền `unlockedPortalIds` + di trú save cũ qua `inferUnlockedPortalsFromDiscoveredMaps`.
  - **Cân Bằng Anti-Snowball Boss 1–3 ([src/data/hiddenItems.ts](src/data/hiddenItems.ts), [src/data/lootTables.ts](src/data/lootTables.ts), [src/systems/inventorySystem.ts](src/systems/inventorySystem.ts), [src/systems/combat.ts](src/systems/combat.ts)):** Hạ tier rơi Boss 1 (`hid_boss_warden_mantle` T2, `boss_xing_warden` capped Tier <= 2 `+0`), chuyển `exo_wpn_venom_claws` sang giữa game (`quartz_stalker`), thêm **Soft Level-Tier Gear Sync**, **Regional Weapon Tier Multiplier**, và trần sát thương đơn `18% MaxHP` chống one-shot Boss.
  - **10 NPC Chuyên Trách Vùng Thực Chiến ([src/data/regionalNpcs.ts](src/data/regionalNpcs.ts), [src/graphics/heroSprites.ts](src/graphics/heroSprites.ts), [src/audio/chiptuneSynth.ts](src/audio/chiptuneSynth.ts), [src/ui/DialogueModal.ts](src/ui/DialogueModal.ts), [src/ui/HUD.ts](src/ui/HUD.ts), [src/ui/QuestJournalModal.ts](src/ui/QuestJournalModal.ts)):** Veyra (`town`), Rowan (`meadow`), Corin (`beach`), Lyra (`quartz`), Vesper (`marsh`), Durgan (`amber`), Ignis (`volcano`), Glacia (`ice_cave`), Kaelen (`ruins`, tái triệu hồi Boss) và Orin (`dungeon_sanctum`, chọn Tier & Phước Lành Thánh Điện) kèm sprite 16-bit, giọng bíp & marker minimap riêng từng vùng.
- **File chính đã sửa / thêm:** `src/data/portalRules.ts`, `src/data/regionalNpcs.ts`, `src/data/maps.ts`, `src/data/worldConfig.ts`, `src/data/hiddenItems.ts`, `src/data/lootTables.ts`, `src/systems/inventorySystem.ts`, `src/systems/combat.ts`, `src/systems/saveSystem.ts`, `src/world/worldMap.ts`, `src/world/mapInstanceLayout.ts`, `src/world/spawner.ts`, `src/world/interactables.ts`, `src/game.ts`, `src/graphics/heroSprites.ts`, `src/audio/chiptuneSynth.ts`, `src/ui/DialogueModal.ts`, `src/ui/HUD.ts`, `src/ui/QuestJournalModal.ts`, `tests/progressiveMapNpcTests.ts`, `docs/DESIGN_RESEARCH.md`, `docs/GAME_DESIGN.md`, `docs/BALANCE.md`, `docs/wiki-guides/first-7-days.md`, `src/wiki/guidesData.ts`
- **Kiểm tra (Verified):** `npm run export:map-drops`, `npm run build:wiki`, `npm run typecheck`, `npm run build`, `npm run build:server`, `npm test` (`ALL 115/115 FEATURE SUITES PASSED CLEANLY!`), `node scripts/check-secrets.mjs`, `brain.py lint`, `git diff --check` và chụp kiểm chứng trực quan Chrome CDP.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có; save cũ tự suy luận cổng đã mở qua `inferUnlockedPortalsFromDiscoveredMaps`.
- **Gợi ý bước tiếp theo (Next Steps):** Tiếp tục triển khai Hầm Ngục Sự Kiện Theo Giờ/Vé (`UTC+7`) & Kinh Tế 3 Đơn Vị từ `docs/GAME_DESIGN.md`.

### [2026-12-04 19:36] — Antigravity (Swarm Orchestrator) — Đại Tu UI/HUD 16-Bit (9 Khu Vực), Font Tiếng Việt `font.js`, Thanh Máu & Wave 4 Rework 27 Quái/Boss Khung Xương Phân Cấp
- **Commit / Branch:** `main` (trên nền `96cecf6` PIXTEL v3.9.5)
- **Giai đoạn / Version:** `PIXTEL v4.0 (Wave 4)` — UI/HUD 16-Bit Overhaul & Hierarchical Rigged Mobs/Bosses
- **Đã làm (Done):**
  - **UI Design System 16-bit & Đại Tu 9 Khu Vực UI/HUD:** Xây dựng bộ nguyên thủy dùng chung (`src/ui/pixelUiKit.css`, `src/ui/pixelUiKit.ts`: `.pixel-window`, `.pixel-inset`, `.pixel-card`, `.pixel-slot`/`.item-well` theo phẩm chất T1–T5, `.pixel-btn`, `.pixel-book-tab`, `.pixel-chip`, `.pixel-keycap`, `.pixel-scrollbar` tối) và thiết kế lại toàn bộ 9 khu vực (`HomeScreen.ts`, `ClassSelect.ts`, `HUD.ts`, `QuestJournalModal.ts`, `DialogueModal.ts`, `hudPreGameRedesign.css`, `modalsRedesign.css`, `index.html`, `style.css`).
  - **Responsive & Desktop Touch Gating:** Cập nhật `src/ui/MobileTouchUI.ts` chỉ tự kích hoạt `is-mobile-touch` khi `(pointer: coarse)` hoặc màn hình nhỏ (`<= 1024px` / `min <= 640px`), đồng bộ `body.has-rotate-banner`, hạ `.mobile-rotate-banner` xuống `z-index: 26` dưới modal (`z-index: 40`), chỉnh `hud-btn-help` thành `HDẪN [H]`, nâng `compactBossTitle(..., 36)` hiện trọn tiêu đề `"THE ERASER — THỰC THỂ XÓA SẮC"`, và thế `{PLAYER_NAME}` trong tab Phim Cốt Truyện.
  - **Khóa Tràn Chữ Thanh Máu & Tiếng Việt `font.js`:** Bảo toàn nguyên thiết kế/màu/bevel thanh máu DOM & Canvas; mở rộng `MINI` (`3×5`) và `BIG` (`5×7`) trong `src/vfx/pixelfx/core/font.js` + `src/game.ts` vẽ chuẩn đủ dấu NFC/NFD (`Đ`, `Ư`, `Ơ`, `Ấ`, `Ể`, `Ữ`, `Ộ`, `"GỤC"`, `"GIÁP NHIỄU TRẮNG"`, Co-op nameplate, `mapLoadingName`).
  - **Wave 4 Rework 19 Quái & 8 Boss (`SkeletonRig`):** Xây dựng bộ khung xương phân cấp (`src/graphics/skeletalRig.ts` với `PartBuf`, `SkeletonRig.solvePose`, nối khớp chống hở seam, đổ bóng `hueRamp` & `applySelout`) cho toàn bộ 19 quái/elite (`src/graphics/mobRigDefs.ts`) và 8 Boss gồm cả 4 Boss Expansion không còn alias (`src/graphics/bossRigDefs.ts`); viết `scripts/build_rigged_enemies.ts` xuất `src/assets/codixel-enemies.{png,json}` (`860×2382`, `370` legacy `frames` + `280` `rigFrames`, `27` `rigMonsters`) và cập nhật `src/graphics/enemyAtlas.ts` phát 3 nhịp `:windup` → `:atk` → `:recover` mà vẫn giữ 100% `ENEMIES[id].radius`.
  - **Kiểm Thử & Bản Preview:** Bổ sung `tests/wave4UiAndRigTests.ts` vào `tests/featureTests.ts`; xuất bản preview trực quan + ảnh/GIF 4× kèm bảng mục lục tại `preview for devs/2026-12-04-ui-hud-overhaul-and-wave4-mobs-bosses-preview.md` và `preview for devs/README.md`.
- **File chính đã sửa / thêm:** `src/ui/pixelUiKit.css`, `src/ui/pixelUiKit.ts`, `src/ui/hudPreGameRedesign.css`, `src/ui/modalsRedesign.css`, `src/ui/HomeScreen.ts`, `src/ui/ClassSelect.ts`, `src/ui/HUD.ts`, `src/ui/QuestJournalModal.ts`, `src/ui/DialogueModal.ts`, `src/ui/MobileTouchUI.ts`, `src/graphics/skeletalRig.ts`, `src/graphics/mobRigDefs.ts`, `src/graphics/bossRigDefs.ts`, `src/graphics/enemyAtlas.ts`, `src/assets/codixel-enemies.png`, `src/assets/codixel-enemies.json`, `scripts/build_rigged_enemies.ts`, `src/vfx/pixelfx/core/font.js`, `src/game.ts`, `src/main.ts`, `index.html`, `style.css`, `tests/wave4UiAndRigTests.ts`, `tests/featureTests.ts`, `preview for devs/2026-12-04-ui-hud-overhaul-and-wave4-mobs-bosses-preview.md`, `preview for devs/README.md`
- **Kiểm tra (Verified):**
  - `npm run typecheck`: PASS (`tsc --noEmit` & `tsconfig.server.json`, exit `0`).
  - `npm test`: PASS (`ALL 42/42 FEATURE SUITES PASSED CLEANLY!`, bao gồm `Wave 4 16-Bit UI/HUD Overhaul & Rigged Mobs/Bosses Suite`).
  - `npm run build`: PASS (Vite production build `3.52s`, exit `0`).
  - `npm run build:server`: PASS (`dist-server/coopServer.mjs` `421.8kb`, exit `0`).
  - `node scripts/check-secrets.mjs`: PASS (`458` files checked, exit `0`).
  - Live Playwright Visual QA (`1440×900` PC, `844×390` Landscape & `390×844` Portrait): `overlaps: []` across all states, `toolbarClippedBtns: []`, `barIssues: []`, `touchTargetFailures: []`, `docOverflowX: false`, `0` console/page errors.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có; giữ nguyên 100% logic combat, `ENEMIES[id].radius`, phím tắt, và luồng đăng nhập Supabase Auth (`package.json` & `package-lock.json` không thay đổi).
- **Gợi ý bước tiếp theo (Next Steps):** Tiếp tục kiểm thử thực chiến Co-op & Boss Expansion với team hoặc triển khai các pha polish VFX/âm thanh tiếp theo.

### [2026-12-04 09:54 UTC] — chu0n6-iot — Đợt Ổn Định Toàn Hệ Thống: Sửa Đủ 16 Lỗi P0–P3 (PC · Mobile · Cross-Device Co-op · Admin Dashboard)
- **Commit / Branch:** `main`
- **Giai đoạn / Version:** `PIXTEL v3.9.5` — Full Game Stabilization & Multi-Device QA Swarm
- **Đã làm (Done):**
  - **Phase 1 — P0 Critical Gameplay & Network:**
    - **BUG 01 (Expansion Boss Lock & Boss ID Độc Lập):** Tách 4 Boss ID riêng cho Expansion Maps (`boss_marsh_blight`, `boss_beach_warden`, `boss_ice_cave_null`, `boss_volcano_null` trong `src/data/enemies.ts`, ánh xạ HD sprite qua `resolveCodixelEnemyId()` trong `src/graphics/enemyAtlas.ts` và procedural fallback `src/graphics/pixelSprites.ts`); bổ sung metadata `bossArenas` trên `EXPANSION_MAPS` (`src/data/maps.ts`) và helper `getBossArenaForMap()` dùng trong `triggerBossLock()` / `getQuestGuideTarget()` (`src/game.ts`), cô lập `defeatedBossIds` theo từng map (`<mapId>:<bossDefId>`) và giữ nguyên 4 Boss cũ trong `MAP_REGISTRY`.
    - **BUG 02 (Drop Tables Expansion Maps):** Mở rộng `MAP_ENEMY_DROP_TABLES` theo `MapId` phủ đủ cả `MAP_REGISTRY` và `EXPANSION_MAPS` (`marsh`, `beach`, `ice_cave`, `volcano`), bổ sung drop table cho 4 Boss mới (`src/data/lootTables.ts`), sửa `rollEnemyDropTable(enemyId, mapId)` nhận `mapId` tại `CombatSystem._killEnemy()` (`src/systems/combat.ts`) và Co-op `enemy_killed` (`src/game.ts`), và đồng bộ lại `public/data/map-drops.json` (`npm run export:map-drops`).
    - **BUG 03 (Mobile Forge `#forge-content`):** Sửa `.forge-matrix-shell` trong `style.css` trên mobile/compact viewports sang flex dọc cuộn được (`min-height: 220px` cho `#forge-content`, `#forge-vfx-canvas` 110px) trên `844×390`, `667×375`, `390×844` mà vẫn giữ grid 2 cột trên Desktop `1280×720`.
    - **BUG 04 (Co-op `mapId` Sync):** Thêm `mapId?: MapId` vào `PlayerNetSnapshot` + các gói `welcome`, `player_state`, `world_state` (`src/net/protocol.ts`, lọc an toàn trong `server/coopServer.ts`), gửi `this.currentMapId` từ Host và thêm `_syncCoopGuestMap()` trong `src/game.ts` tự chuyển `WorldMap` + `WorldSpawner` cho Guest khi Host ở hoặc chuyển sang Expansion Map mà không mất túi đồ/chỉ số/nhiệm vụ.
  - **Phase 2 — P1 High UX, Audio, Cloud Save & Gateway:**
    - **BUG 05 (Chat Panel):** Thu gọn mặc định `collapsed = true` (`src/ui/ChatPanel.ts`), bổ sung phím tắt `Enter` mở/focus khung chat trong gameplay (chặn hotkey game bằng `stopPropagation()` khi đang gõ, `Escape` đóng trên mobile), hỗ trợ `window.visualViewport` đẩy chat lên trên bàn phím ảo, đặt `font-size: 16px` chống Safari auto-zoom và neo `0px` chồng lấn joystick/HUD (`style.css`).
    - **BUG 06 (HUD & Tutorial Mobile):** Căn giữa `.toast-stack` mảnh (`max-width: min(340px, 40vw)`), sắp xếp lại `#hud-tutorial-banner`, `#hud-party-box`, `.hud-bottom-bar`, `#hud-objective-guide` và `#interact-prompt` đạt **0px chồng lấn** trên `960×540`, `844×390`, `667×375`, `390×844`; thêm `touchInstruction` / `touchGoalText` trong `src/data/tutorialSteps.ts` hiển thị tự động khi bật Touch UI (`src/ui/HUD.ts`).
    - **BUG 07 (Auto-Unlock BGM):** Gắn `bgm.unlock()` cùng `sfx.unlock()` trên `pointerdown`, `touchstart`, `mousedown`, `keydown` (`src/main.ts`, `src/ui/MobileTouchUI.ts`) và đảm bảo `BgmSequencer.unlock()` (`src/audio/bgmSequencer.ts`) idempotent không nhân đôi `AudioContext` hay reset bài đang phát.
    - **BUG 08 (Save Debounce vs Mailbox Claim):** Thêm trạng thái `"pending"` vào `CloudSaveStatus` (`src/systems/saveSystem.ts`, cập nhật label trong `src/ui/HomeScreen.ts`), `hasPendingCloudSave()`, `flushCloudSave()` đồng bộ tuần tự cả gói debounce lẫn `cloudNextPending`, và ép `ensureCloudSaveFlushed()` trước cả `handleClaimSelected()` lẫn `handleClaimAll()` (`src/ui/MailboxModal.ts`).
    - **BUG 09 (Gateway Reconnect Takeover):** Nâng cấp `handleGatewayJoin` (`server/coopServer.ts`) thực hiện tiếp quản phiên có kiểm soát (`close(4001)` socket cũ cùng `userId` thay vì chặn người chơi reconnect 30s) và cập nhật `GameGatewayClient` (`src/net/gameGatewayClient.ts`) reconnect backoff sau khi mất mạng mà không tự khóa sau `4001`.
  - **Phase 3 & 4 — P2 Medium & P3 Low Polish:**
    - **BUG 10 (Ranged N3 Stamina & `hitStyle`):** Theo dõi token từng phát N3 tầm xa (`Chroma Mage`, `Pixel Tinker`, `Bit Rogue`) trong `src/systems/combat.ts` hoàn `+6` Thể Lực đúng 1 lần/cast khi trúng đích và truyền `p.hitStyle ?? "skill"` vào `damageEnemy()` để `cast_heavy` / `chakram_throw` / `shoot_heavy` ngắt đòn phản công đúng chuẩn.
    - **BUG 11 (`VALID_ATTACK_KINDS`):** Đồng bộ đủ **31** giá trị `HeroAttackKind` trong `server/coopServer.ts` khớp 1:1 với `pixelfxHeroModels.ts`.
    - **BUG 12 (`#hud-biome` & Minimap Expansion):** Hiển thị tên + dải cấp `EXPANSION_MAPS` trên `#hud-biome`, gỡ vòng lặp `TRIAL_SHRINES` bị lồng trong `LORE_TABLETS`, và vẽ minimap đúng dữ liệu bản đồ mở rộng (`src/ui/HUD.ts`).
    - **BUG 13 (Mobile Touch & Co-op Revive `[F]`):** Đồng bộ animation chạy khi kéo joystick, cập nhật 4-way `facingDir` trong `mobileUpdateAttackAim()`, reset chạm khi mở modal (`_resetAllTouches()`), chống bấm đúp `500ms` trong `bindInstantBtn()`, và hợp nhất `getNearestDownedAlly(48)` làm sáng `#touch-btn-interact` + hiện prompt `🤝 [F] CỨU <Tên>`.
    - **BUG 14 (Hitbox ≥44px, Inventory Scroll, Shop 1-Tap, Gacha & Admin Mobile):** Đảm bảo nút chạm `>=44px`, tự cuộn `#inv-item-detail` vào vùng nhìn trên mobile (`src/ui/InventoryModal.ts`), bỏ qua tap nút hành động (`[data-buy]`...) trong `src/ui/ItemReviewTooltip.ts` giúp mua đồ Shop mượt 1 chạm, cho phép cuộn Gacha trên màn hình ngang, và khóa grid Admin Mobile (`minmax(0, 1fr)` / `min-width: 0` trong `src/admin/admin.css`) để `.sidebar` gọn 113–189px & `.nav-list` cuộn ngang không tràn `390×844` / `760×390`.
    - **BUG 15 (`item_catalog_overrides` & Bỏ Giới Hạn 250 Item):** Thêm `GET /api/items/overrides` (`server/coopServer.ts`), đồng bộ `syncItemCatalogOverrides()` vào Shop/Sell/Inventory (`src/ui/DialogueModal.ts`, `src/ui/InventoryModal.ts`, `src/ui/ItemReviewTooltip.ts`), và bỏ `.slice(0, 250)` trên Admin Reward Composer kèm ô lọc `#rw-att-item-filter` cho đủ 151 vật phẩm (`src/admin/main.ts`).
    - **BUG 16 (Quest Stash Overflow & Auto-Save & Dynamic Bag Label):** Kiểm tra trước tổng sức chứa Túi + Rương Cá Nhân trước `turnInQuest()`, tự chuyển phần thưởng dư sang Rương Cá Nhân nếu túi đầy + tự lưu sau trả Quest/mua Shop/nâng cấp túi (`src/ui/DialogueModal.ts`), và thay nhãn cứng `40/40` bằng `${inv.bag.length}/${inv.bagCapacity}` (`src/ui/InventoryModal.ts`).
- **File chính đã sửa / thêm:** `src/data/enemies.ts`, `src/data/worldConfig.ts`, `src/data/maps.ts`, `src/data/lootTables.ts`, `src/world/spawner.ts`, `src/graphics/enemyAtlas.ts`, `src/graphics/pixelSprites.ts`, `public/data/map-drops.json`, `src/net/protocol.ts`, `server/coopServer.ts`, `src/net/gameGatewayClient.ts`, `src/admin/main.ts`, `src/admin/admin.css`, `style.css`, `src/ui/ChatPanel.ts`, `src/data/tutorialSteps.ts`, `src/audio/bgmSequencer.ts`, `src/main.ts`, `src/systems/saveSystem.ts`, `src/ui/MailboxModal.ts`, `src/systems/combat.ts`, `src/ui/DialogueModal.ts`, `src/ui/InventoryModal.ts`, `src/ui/ItemReviewTooltip.ts`, `src/game.ts`, `src/ui/HUD.ts`, `src/ui/MobileTouchUI.ts`, `src/ui/HomeScreen.ts`, `tests/featureTests.ts`, `DEV_LOG.md`
- **Kiểm tra (Verified):**
  - `npm run typecheck`: PASS (`0` lỗi client + server).
  - `npm test`: PASS (**41/41** feature suites, bao gồm Suite 35 BUG 01–16 + Suite 36 Cloud Supabase Auth & Realtime Chat).
  - `npm run build` (`279` modules, `dist/index.html` + `dist/admin.html`) & `npm run build:server` (`dist-server/coopServer.mjs`): PASS.
  - `node scripts/check-secrets.mjs` & `git diff --check` & `npm run export:map-drops`: PASS.
  - Live Headless Chromium Playwright (Vite preview + live `coopServer`): PASS across PC (`960×540`, `1280×720`, `1920×1080`), Mobile (`844×390`, `667×375`, `390×844`), Cross-Device Co-op (`PC Host ↔ Mobile Guest` room `3HKL7K` sync `beach` → `marsh` + instanced drop + revive `[F]`), và `/admin.html` (`1280×800`, `390×844`, `760×390`, đủ `151` options ở Reward tab), `0` console/page errors.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không gây breaking change cho dữ liệu save cũ, `MAP_REGISTRY` hay các module của Khoa (Trade, Guild, Event, Attendance, Gift Code). Tất cả server QA tạm đã được tắt sạch.
- **Gợi ý bước tiếp theo (Next Steps):** Kiểm tra bản deploy GitHub Pages sau khi Actions hoàn tất và cấu hình Render service nếu cần Dedicated Admin/Gateway WebSocket.

### [2026-12-04 16:07] — Antigravity — Sửa Lỗi "Cần đăng nhập để chat" Sau Khi Đăng Nhập: Cloud Supabase Realtime Chat & Presence (`PIXTEL v3.9.4`)
- **Commit / Branch:** `main`
- **Giai đoạn / Version:** `PIXTEL v3.9.4` — Cloud Supabase Chat (`pixtel-api` v3 + Realtime `public.chat_messages`)
- **Đã làm (Done):**
  - **Nguyên nhân gốc:** Dù Auth & Cloud Save đã chạy trên Supabase Edge Function `pixtel-api`, `GameGatewayClient` chỉ kết nối qua WebSocket `VITE_WS_URL` nên khi mở trên GitHub Pages (`!isGatewayWsConfigured()`), `HomeScreen.ts` bỏ qua bước `gateway.connect(...)` khiến `gateway.status === "offline"`, làm `ChatPanel.ts` báo *"Chat công cộng cần đăng nhập và kết nối máy chủ."* ngay cả khi đã đăng nhập.
  - **Database & Backend (`20261204093000_cloud_chat_messages.sql`, `pixtel-api` v3, `server/coopServer.ts`):**
    - Tạo & áp dụng migration `public.chat_messages` bật RLS + policy chỉ đọc tin nhắn hợp lệ và ẩn người bị chặn, kích hoạt `supabase_realtime`, Security Advisor đạt 0 lỗi RLS.
    - Thêm `GET /api/chat/history` (tải `world` + `area` theo map + `whisper` kèm lọc `player_relationships` block) và `POST /api/chat/send` (hỗ trợ `/w`, `/r`, kiểm tra `chat_mutes`, lọc từ thô tục bảo toàn dấu tiếng Việt, chống spam 5 giây Thế Giới / 1 giây chung trả `429 Retry-After`, và `X-Session-Lease` `409 SESSION_SUPERSEDED`) trên cả `pixtel-api` (đã deploy v3 live) lẫn `server/coopServer.ts`.
  - **Client (`src/game.ts`, `src/net/gameGatewayClient.ts`, `src/ui/ChatPanel.ts`, `src/ui/HomeScreen.ts`):**
    - Bổ sung **Cloud Gateway Mode** cho `GameGatewayClient`: tự chạy qua `pixtel-api` + Supabase Realtime (`postgres_changes`, `broadcast` chat & presence, 6s polling fallback) khi không có Dedicated WebSocket hoặc khi local WS chưa bật; hỗ trợ chuyển map `selectMap()` và đá phiên cũ nếu `409 SESSION_SUPERSEDED`.
    - `HomeScreen.ts` tự động kết nối `GameGatewayClient` ngay khi đăng nhập / khôi phục phiên để `ChatPanel` sẵn sàng ngay khi vào game; `ChatPanel.ts` nhận biết `accountLoggedIn` + `gatewayConnecting` và tự gọi `reconnectIfConfigured()` khi cần.
  - **Kiểm thử (`tests/authTests.ts`):** Mở rộng Suite 35 kiểm chứng `ChatPanel` status/unavailable messages và 3 client Cloud `GameGatewayClient` nói chuyện World/Area/Whisper, lọc thô tục, cooldown 5s Thế Giới, cô lập kênh Khu Vực khi đổi map và `onKicked` khi lease cũ gửi tin.
- **File chính đã sửa / thêm:** `supabase/migrations/20261204093000_cloud_chat_messages.sql`, `supabase/functions/pixtel-api/index.ts`, `server/coopServer.ts`, `src/game.ts`, `src/net/gameGatewayClient.ts`, `src/ui/ChatPanel.ts`, `src/ui/HomeScreen.ts`, `tests/authTests.ts`, `DEV_LOG.md`
- **Kiểm tra (Verified):**
  - `npm run typecheck` — PASS (`0` lỗi client + server).
  - `npm test` — **ALL 40/40 FEATURE SUITES PASSED CLEANLY!**
  - `npm run build` — PASS (`279` modules, `dist/index.html` `main 252.25 kB / gzip 74.17 kB`).
  - `npm run build:server` — PASS (`dist-server/coopServer.mjs 415.1kb`).
  - `node scripts/check-secrets.mjs` — PASS (`437` files checked, `0` findings).
  - Supabase `pixtel-api` v3 live `ACTIVE` (`verify_jwt = false`), `cloud_chat_messages` migration applied (`0` RLS lints).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không gây breaking change; hoàn toàn tương thích ngược với WebSocket Gateway server riêng (`VITE_WS_URL`) và chữ ký 3 tham số cũ của `getChatUnavailableMessage` / `getChatConnectionLabel`.
- **Gợi ý bước tiếp theo (Next Steps):** Truy cập bản deploy GitHub Pages sau khi Actions build xong, đăng nhập rồi gửi tin nhắn ở các tab **Thế Giới / Khu Vực / Thì Thầm**.

### [2026-12-04 15:45] — Antigravity — Hoàn Thiện Cloud Supabase Auth (`pixtel-api` Edge Function), Đăng Ký Username+Email+Password, Khôi Phục Mật Khẩu & Session Lease (`PIXTEL v3.9.3`)
- **Commit / Branch:** `main` (hợp nhất từ `5b3e1a1` cùng `bb8b587`)
- **Giai đoạn / Version:** `PIXTEL v3.9.3` — Cloud Supabase Edge Function `pixtel-api` & End-to-End Auth/Cloud Save
- **Đã làm (Done):**
  - **Đồng bộ Migrations & Deploy Edge Function `pixtel-api` lên Supabase (`evdjkyqvohdisonvhfmv`):**
    - Áp dụng đồng bộ `mailbox_and_admin_system`, `github_super_admin_oauth`, `oauth_profile_trigger_compat` (`20261204030000`), và tạo + áp dụng `supabase/migrations/20261204083000_account_session_leases.sql` (`public.account_session_leases` bật RLS + policy khóa cho `service_role`; 18/18 bảng `public.*` có RLS).
    - Tạo & deploy sống `supabase/functions/pixtel-api/index.ts` (`supabase/config.toml` `verify_jwt = false`) phục vụ `/healthz`, `/status`, `/api/servers`, `/api/auth/precheck`, `/api/auth/login`, `/api/auth/forgot-password`, `/api/me`, `/api/session/claim`, `/api/session/logout`, `/api/save`, `/api/save/import-local`, `/api/mailbox*`, `/api/social`, `/api/chat/report`.
  - **Hợp nhất sạch với `5b3e1a1` (`src/config/api.ts`, `src/admin/adminClient.ts`, `src/net/*`, `src/ui/HomeScreen.ts`):**
    - Tự fallback `API_BASE` → `${VITE_SUPABASE_URL}/functions/v1/pixtel-api` (giải quyết dứt điểm lỗi thiếu `VITE_API_URL` khi build GitHub Pages), đồng thời giữ nguyên `setRuntimeApiOverride` + `getDedicatedServerApiBase()` / `hasDedicatedServerApi()` cho màn hình Admin (`/admin.html`) và `isSupabaseGitHubProviderEnabled()` / `loadAccountFromSupabaseDirect()`.
    - Bổ sung `isGatewayWsConfigured()` để GitHub Pages (chưa có `VITE_WS_URL`) chạy mượt chế độ Cloud Save Supabase + Co-op PeerJS `[P]` mà không thử kết nối `ws://127.0.0.1:8787`.
    - Hoàn thiện đăng ký bắt buộc **Tên tài khoản (3–20 ký tự) + Password (10–128 ký tự) + Email khôi phục**, đăng nhập **Username hoặc Email**, **Quên mật khẩu? / Đặt lại mật khẩu (`PASSWORD_RECOVERY`)**, **Gửi lại email xác nhận**, persistence `localStorage` + auto-refresh 60s, tự động nâng cấp Guest save lên tài khoản (`promoteGuestToAccount`), và `X-Session-Lease` fencing (`409 SESSION_SUPERSEDED` / `session_expired`) kèm parity trên `server/coopServer.ts`.
  - **Kiểm thử tự động (`tests/authTests.ts`, `tests/featureTests.ts`):** Thêm Suite 35 kiểm chứng `resolveApiBase`, `isGatewayWsConfigured`, đăng ký username+email+password, đăng nhập email & username, quên/đặt lại mật khẩu, auto-refresh, Guest upgrade, lease fencing `409`/`401`, kick session trùng trên WebSocket và `429 Retry-After`.
- **File chính đã sửa / thêm:** `supabase/config.toml`, `supabase/migrations/20261204083000_account_session_leases.sql`, `supabase/functions/pixtel-api/index.ts`, `src/config/api.ts`, `src/net/protocol.ts`, `src/net/accountClient.ts`, `src/net/cloudSaveClient.ts`, `src/net/mailboxClient.ts`, `src/net/gameGatewayClient.ts`, `src/admin/adminClient.ts`, `src/systems/saveSystem.ts`, `src/ui/HomeScreen.ts`, `index.html`, `style.css`, `server/playerDataRepository.ts`, `server/inMemoryRepository.ts`, `server/coopServer.ts`, `tests/authTests.ts`, `tests/featureTests.ts`, `DEV_LOG.md`
- **Kiểm tra (Verified):**
  - `npm run typecheck` — PASS (`0` lỗi client + server).
  - `npm test` — **ALL 40/40 FEATURE SUITES PASSED CLEANLY!**
  - `npm run build` — PASS (`279` modules, `dist/index.html` + `dist/admin.html`).
  - `npm run build:server` — PASS (`dist-server/coopServer.mjs` `405.8kb`).
  - `node scripts/check-secrets.mjs` — PASS (`436` files, `0` findings).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không gây breaking change; bảo toàn toàn bộ thay đổi trong `5b3e1a1`. Hiện trong `public.profiles` trên Supabase đã tồn tại tài khoản `lukhachyaros` (`lukhachyaros@gmail.com`).
- **Gợi ý bước tiếp theo (Next Steps):** Kiểm tra bản deploy GitHub Pages sau khi Actions hoàn tất; tùy chọn bật Leaked Password Protection trên Supabase Auth Settings nếu muốn xóa 1 cảnh báo WARN không chặn.

### [2026-12-04 08:29 UTC] — chu0n6-iot — Sửa Lỗi Đăng Nhập Tài Khoản & GitHub OAuth Admin Khi Chưa Cấu Hình `VITE_API_URL` Trên Production
- **Commit / Branch:** `main`
- **Giai đoạn / Version:** `PIXTEL v3.9.2` — Production Auth Fallback, Admin Backend Connector & OAuth Profile Trigger
- **Đã làm (Done):**
  - **Sửa lỗi Tạo Tài Khoản / Đăng Nhập Người Chơi khi thiếu `VITE_API_URL` trên GitHub Pages:** Bổ sung `hasBackendApi()`, `getApiBase()`, `getWsBase()` và runtime override `pixtel_api_url_override_v1` trong `src/config/api.ts`; cập nhật `AccountClient.loadAccount()` (`src/net/accountClient.ts`) và `HomeScreen` (`src/ui/HomeScreen.ts`) tự động đọc hồ sơ trực tiếp từ `public.profiles` qua Supabase RLS và mở thẳng vào màn chọn Class khi backend Render chưa được cấu hình, đồng thời bổ sung nhận diện `role === "super_admin"` cho nút Admin ở màn hình chính.
  - **Sửa lỗi màn hình JSON đen `Unsupported provider: provider is not enabled` khi đăng nhập Admin bằng GitHub:** Kiểm tra trước `/auth/v1/settings` (`external.github === true`) trước khi gọi `signInWithOAuth`, kiểm tra `backendReachable` trên `/admin.html` (`src/admin/adminClient.ts`, `src/admin/main.ts`), và bổ sung khung nhập & kết nối trực tiếp URL máy chủ Backend (`Render` hoặc `http://127.0.0.1:8787`) ngay tại màn hình đăng nhập Admin kèm thu gọn thanh `.sidebar` trên màn hình `<900px` (`src/admin/admin.css`).
  - **Tương thích trigger tạo profile cho OAuth & CI/Render:** Tạo migration `supabase/migrations/20261204030000_oauth_profile_trigger_compat.sql` để `public.create_player_profile()` tự chuẩn hóa username OAuth (ví dụ `chu0n6-iot` → `chu0n6_iot`) khi không truyền `username` tường minh (vẫn giữ kiểm tra nghiêm ngặt cho đăng ký email); cập nhật `.github/workflows/deploy-pages.yml` đọc cả `secrets.VITE_* || vars.VITE_*` và bổ sung `GITHUB_OAUTH_*` vào `render.yaml`.
- **File chính đã sửa / thêm:** `src/config/api.ts`, `src/net/accountClient.ts`, `src/net/cloudSaveClient.ts`, `src/net/mailboxClient.ts`, `src/net/gameGatewayClient.ts`, `src/net/mailboxTypes.ts`, `src/ui/HomeScreen.ts`, `src/admin/adminClient.ts`, `src/admin/main.ts`, `src/admin/admin.css`, `.github/workflows/deploy-pages.yml`, `render.yaml`, `supabase/migrations/20261204030000_oauth_profile_trigger_compat.sql`, `DEV_LOG.md`
- **Kiểm tra (Verified):**
  - `npm run typecheck`: PASS (`0` lỗi client + server).
  - `npm test`: PASS (**39/39** feature suites).
  - `npm run build`: PASS (`279` modules; `dist/index.html` + `dist/admin.html`).
  - `npm run build:server`: PASS (`dist-server/coopServer.mjs 389.0 kb`).
  - `node scripts/check-secrets.mjs`: PASS (`0` findings); `git diff --check`: PASS.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không gây breaking change. Sau khi deploy lên GitHub Pages, người chơi tạo tài khoản/đăng nhập email hoạt động ngay lập tức mà không còn bị chặn bởi `VITE_API_URL`; với Admin Dashboard, chỉ cần triển khai `server/coopServer.ts` lên Render (hoặc chạy `npm run server` local) và cấu hình `GITHUB_OAUTH_CLIENT_ID` / `GITHUB_OAUTH_CLIENT_SECRET` (hoặc bật GitHub Provider trong Supabase).
- **Gợi ý bước tiếp theo (Next Steps):** Triển khai service `pixtel-game-server` trên Render từ `render.yaml`, thêm `VITE_API_URL` vào GitHub Secrets/Variables, và chạy `supabase db push` để cập nhật đầy đủ migrations mới.

### [2026-12-04 14:52] — Antigravity — Gộp & Đồng Bộ Toàn Bộ Phase Đồ Họa PA 1 (`gfx/01-npcs` → `gfx/05-mines-env`) Lên `main` (`PIXTEL v3.9.1`)
- **Commit / Branch:** `main` (merge `--no-ff` từ `gfx/05-mines-env` @ `f4935af` và đồng bộ `origin/main` @ `04dad0a`)
- **Giai đoạn / Version:** `PIXTEL v3.9.1` + Phase Đồ Họa PA 1
- **Đã làm (Done):**
  - Hợp nhất sạch toàn bộ 5 nhóm nâng cấp đồ họa PA 1 (NPC + Portraits + Summons, Rương 6 Rarity + Stash + Gacha Altar, 9-Theme Waypoints + Arena Totems, Đĩa Dịch Chuyển Portal 2.5D đa hướng không nhảy cổng thành, Mỏ khoáng có hố cạn tái sinh + Bia Ký + Bệ Thử Thách + Đài Class + Notice Board + Tượng Guardian), `docs/ART_STYLE.md`, `docs/CREDITS.md` và thư viện ảnh Before/After (`docs/media/graphics-baseline/` & `docs/media/graphics-after/`) vào `main` cùng `PIXTEL v3.9.1` (GitHub OAuth Super Admin + Mailbox + Admin Dashboard + QA).
  - Bảo toàn toàn bộ lịch sử `DEV_LOG.md` và hợp nhất `.brain/` sạch sẽ (giữ riêng nhóm 7 file WIP multiplayer/auth bên ngoài).
- **File chính đã sửa / thêm:** `DEV_LOG.md`, `.brain/INDEX.md`, `.brain/nodes.jsonl`, `.brain/edges.jsonl` (hợp nhất từ `gfx/05-mines-env` @ `f4935af` & `origin/main` @ `04dad0a`)
- **Kiểm tra (Verified):**
  - `npm run typecheck` — PASS (`0` lỗi client + server).
  - `npm test` — **39/39** Feature Suites PASS cleanly (gồm toàn bộ Graphics Phase PR 1–5 + Phase A/B/C Mailbox/Admin/QA + Final Super Admin GitHub OAuth).
  - `npm run build` — PASS (`279` modules; `game-graphics: 193.03 kB / gzip 55.39 kB`, `main: 235.55 kB / gzip 70.15 kB`, `admin-app: 68.52 kB / gzip 16.77 kB`).
  - `npm run build:server` — PASS (`dist-server/coopServer.mjs 389.0 kb`); `node scripts/check-secrets.mjs` — PASS (`440` files, 0 findings).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không gây breaking change; không đụng vào 7 file WIP multiplayer/auth bên ngoài.
- **Gợi ý bước tiếp theo (Next Steps):** Áp dụng `supabase db push` và cấu hình GitHub OAuth App trên Render theo hướng dẫn của `v3.9.1`, sau đó tiếp tục phát triển/merge phần WIP multiplayer/auth khi sẵn sàng.

### [2026-12-04 07:44 UTC] — chu0n6-iot — Cấu Hình Final Super Admin GitHub OAuth (3 Numeric GitHub ID Bất Biến & Phiên Đa Thiết Bị Độc Lập)
- **Commit / Branch:** `main`
- **Giai đoạn / Version:** `PIXTEL v3.9.1` — Final Super Admin GitHub OAuth
- **Đã làm (Done):**
  - Xác minh trực tiếp qua GitHub REST API (`gh api`) đúng 3 Numeric GitHub User ID bất biến cho 3 Super Administrator duy nhất:
    - **Trung** (`TrungLegit`) → `152249507`
    - **Chương** (`chu0n6-iot`) → `353653686`
    - **BKhoa** (`lukhachyaros`) → `78089650`
  - Tạo `server/superAdminAuth.ts` (`APPROVED_SUPER_ADMINS`, `verifyGitHubSuperAdminIdentity`, `GitHubSuperAdminOAuthService`): triển khai toàn bộ luồng GitHub OAuth 2.0 phía máy chủ, đối chiếu nghiêm ngặt theo Numeric GitHub User ID (không dựa vào username hay thống kê commit, không tự cấp quyền contributor khác, không thêm `DKhoa`), bắt buộc xác nhận tường minh nếu username GitHub thay đổi, cấp phiên độc lập `pxadm_*` (lưu SHA-256 hash), và ghi Audit Log đầy đủ.
  - Tạo migration `supabase/migrations/20261204020000_github_super_admin_oauth.sql` bổ sung bảng `public.super_admin_identities` (seed đúng 3 ID) và `public.admin_sessions` với RLS khóa chặt cho `service_role`, hàm dọn phiên `cleanup_expired_admin_sessions()`, và mở rộng `supabase/tests/rls.test.sql` lên `24` assertions.
  - Cập nhật `server/playerDataRepository.ts`, `server/inMemoryRepository.ts`, `server/adminService.ts`, và `server/coopServer.ts`: bổ sung 7 endpoint `/api/admin/auth/*` + `/api/admin/sessions*`, hỗ trợ song song GitHub OAuth trực tiếp (`pxadm_*`) và Supabase GitHub OAuth fallback, bảo vệ `super_admin` không thể bị Ban/hạ quyền hoặc gán trái phép qua `/api/admin/players/:id/role`.
  - Nâng cấp Admin Dashboard (`src/admin/adminClient.ts`, `src/admin/main.ts`, `src/admin/admin.css`, `src/net/accountClient.ts`) với nút đăng nhập chính **GitHub OAuth**, màn hình **Xác Nhận Đổi Tên GitHub**, quản lý phiên độc lập từng thiết bị, và tab **Super Admins & Sessions**.
  - Bổ sung bộ test tích hợp `tests/superAdminOAuthTests.ts` kiểm chứng cả 3 Super Admin, quyền ngang nhau, từ chối `DKhoa` & tấn công giả mạo username, xác nhận đổi tên, đa thiết bị + thu hồi phiên độc lập, và Audit Logs.
- **File chính đã sửa / thêm:** `server/superAdminAuth.ts`, `supabase/migrations/20261204020000_github_super_admin_oauth.sql`, `supabase/tests/rls.test.sql`, `src/net/mailboxTypes.ts`, `src/net/accountClient.ts`, `server/playerDataRepository.ts`, `server/inMemoryRepository.ts`, `server/adminService.ts`, `server/coopServer.ts`, `src/admin/adminClient.ts`, `src/admin/main.ts`, `src/admin/admin.css`, `tests/superAdminOAuthTests.ts`, `tests/featureTests.ts`, `.env.example`, `docs/MAILBOX_AND_ADMIN.md`, `docs/DEPLOYMENT.md`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):**
  - `npm run typecheck`: PASS (client + server, 0 errors).
  - `npm test`: PASS (**34/34** suites — Suite 34 xác nhận cả `TrungLegit` #152249507, `chu0n6-iot` #353653686, `lukhachyaros` #78089650 có quyền `super_admin` ngang nhau; `DKhoa` & spoof username bị từ chối; xác nhận đổi tên hoạt động; 4 phiên đa thiết bị chạy song song và thu hồi độc lập; đầy đủ Audit Log).
  - `npm run build`: PASS (`273` modules; `dist/admin.html`, `admin-app 68.52 kB`).
  - `npm run build:server`: PASS (`dist-server/coopServer.mjs 389.0 kb`).
  - `node scripts/check-secrets.mjs`: PASS (`413` files checked, 0 findings).
  - `git diff --check`: PASS.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không gây breaking change; không chỉnh sửa bất kỳ module nào của Khoa. Để bật đăng nhập GitHub OAuth trên production Render, cần tạo GitHub OAuth App và điền 3 biến `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET`, `GITHUB_OAUTH_CALLBACK_URL` kèm chạy `supabase db push`.
- **Gợi ý bước tiếp theo (Next Steps):** Chạy `supabase db push` + `supabase test db` (24 pgTAP assertions) và cấu hình GitHub OAuth App trên Render để kích hoạt live login cho 3 Super Admin trên nhiều thiết bị.

### [2026-12-04 07:16 UTC] — chu0n6-iot — Hoàn Thiện Phase A (Mailbox & Reward), Phase B (Admin Dashboard & RBAC), và Phase C (Optimization, Security, BGM & Final QA)
- **Commit / Branch:** `main` (tách commit sạch theo Phase A / B / C & Docs)
- **Giai đoạn / Version:** `PIXTEL v3.9` — Mailbox, Admin Operations, Security & QA Completion
- **Đã làm (Done):**
  - **Phase A — Mailbox & Reward Delivery:**
    - Tạo schema PostgreSQL + RLS + RPC giao dịch nguyên tử `claim_mailbox_reward_tx` & `cleanup_expired_mailbox_messages` (`supabase/migrations/20261204010000_mailbox_and_admin_system.sql`) cùng 20 assertions trong `supabase/tests/rls.test.sql`.
    - Xây dựng engine server-authoritative `server/mailboxService.ts`, mở rộng `server/playerDataRepository.ts` + `server/inMemoryRepository.ts` và 8 REST endpoint `/api/mailbox*` + `/api/internal/mailbox/deliver`, bảo toàn 100% vật phẩm khi túi đầy, chống dupe bằng `Idempotency-Key` + per-user lock, và thông báo realtime `gateway_mail_notify`.
    - Xây dựng `src/net/mailboxClient.ts` (giữ khóa idempotency khi retry/reconnect), đồng bộ `SaveSystem.acceptServerSave()`, và giao diện 16-bit responsive `src/ui/MailboxModal.ts` (`[L]` + badge HUD) với đầy đủ tab Hòm Thư / Lịch Sử Nhận Thưởng, nhận từng món, Nhận & Xóa, Nhận Tất Cả, Xóa Thư Đã Đọc, trạng thái Loading/Empty/Error/Success/Túi Đầy.
  - **Phase B — Admin Dashboard & Game Management:**
    - Triển khai `server/adminService.ts` với phân quyền RBAC phía máy chủ (`Admin` / `Moderator`), 15 REST endpoint `/api/admin/*`, kiểm tra Ban trên REST & Gateway kèm kick session realtime (`gateway_kicked`), tra cứu người sở hữu vật phẩm + item overrides + item audit logs, phát quà Mailbox đơn lẻ/nhóm/online/all, phát hiện save anomaly và Audit Log bất biến.
    - Xây dựng trang quản trị độc lập `admin.html` (`src/admin/main.ts`, `src/admin/adminClient.ts`, `src/admin/admin.css`) tách bundle qua `vite.config.ts`, gồm 5 module: Dashboard/System Monitoring (KPI + biểu đồ SVG Shard + Health DB/RAM), Player Management + Drawer, Item Management + Holders/Override Drawer, Mailbox Reward Composer + History, và Audit Logs.
  - **Phase C — Optimization, Security, Per-Map BGM & Final QA:**
    - Bổ sung `src/audio/bgmSequencer.ts` (10 bản BGM 16-bit cho 9 map + Boss, thanh trượt SFX & BGM độc lập trong `[ESC]`), SFX `playRewardClaim()` & `playMailNotify()`, và `src/systems/perfMonitor.ts` (`[F3]` overlay).
    - Tối ưu DOM caching trong `src/ui/HUD.ts`, thêm WebSocket heartbeat ping/pong 30s chống zombie socket leak, `SlidingWindowRateLimiter`, và HTTP security headers (`X-Frame-Options`, `Referrer-Policy`, `X-Content-Type-Options`).
    - Bổ sung bộ test tích hợp `tests/mailboxAdminQaTests.ts` và tài liệu `docs/MAILBOX_AND_ADMIN.md` (kèm báo cáo tích hợp & khoảng trống các module Khoa đang làm) + `docs/QA_PERFORMANCE_SECURITY_REPORT.md`.
- **File chính đã sửa / thêm:** `supabase/migrations/20261204010000_mailbox_and_admin_system.sql`, `supabase/tests/rls.test.sql`, `src/net/mailboxTypes.ts`, `src/net/mailboxClient.ts`, `src/net/accountClient.ts`, `src/net/gameGatewayClient.ts`, `src/net/protocol.ts`, `server/mailboxService.ts`, `server/adminService.ts`, `server/playerDataRepository.ts`, `server/inMemoryRepository.ts`, `server/coopServer.ts`, `src/ui/MailboxModal.ts`, `src/ui/HUD.ts`, `src/ui/HomeScreen.ts`, `src/audio/bgmSequencer.ts`, `src/audio/chiptuneSynth.ts`, `src/systems/perfMonitor.ts`, `src/systems/saveSystem.ts`, `src/vfx/vfxManager.ts`, `src/game.ts`, `src/main.ts`, `index.html`, `style.css`, `admin.html`, `src/admin/main.ts`, `src/admin/adminClient.ts`, `src/admin/admin.css`, `vite.config.ts`, `tests/mailboxAdminQaTests.ts`, `tests/featureTests.ts`, `docs/MAILBOX_AND_ADMIN.md`, `docs/QA_PERFORMANCE_SECURITY_REPORT.md`, `docs/DEPLOYMENT.md`, `.env.example`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):**
  - `npm run typecheck`: PASS (client + server, 0 errors).
  - `npm test`: PASS (**33/33** suites — bao gồm Full-Inventory Retention, Idempotency Replay, 5x Concurrent Claim Race, Live WS Push, Admin RBAC/Ban Kick/Items/Anomalies/Audit, 300-Frame Perf Benchmark `avg 0.35ms / p95 0.51ms`, 10-Map BGM & Rate Limiter).
  - `npm run build`: PASS (`273` modules; `dist/index.html` + `dist/admin.html` tách bundle `admin-app 55.86 kB` và lazy `MailboxModal 18.12 kB`).
  - `npm run build:server`: PASS (`dist-server/coopServer.mjs 354.2 kb`).
  - `node scripts/check-secrets.mjs`: PASS (`408` files checked, 0 findings).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không gây breaking change cho API cũ (`/api/me` giữ nguyên schema cho player thường, `WS_PROTOCOL_VERSION` giữ nguyên v2 với các op mới dạng additive) và không đụng vào bất kỳ module nào Khoa phụ trách. Cần chạy `supabase db push` và `supabase test db` trên Supabase thật để áp dụng migration mới.
- **Gợi ý bước tiếp theo (Next Steps):** Áp dụng migration `20261204010000_mailbox_and_admin_system.sql` lên Supabase production, gán tài khoản Admin đầu tiên trong `public.user_roles`, và nối các module Event / Gift Code / Daily Check-in / Trade của Khoa vào `deliverMailToPlayer(...)`.

### [2026-12-04 14:15] — Antigravity — Fix PR 4→PR 5 (`gfx/05-mines-env`): Đồng Bộ Đĩa Dịch Chuyển Portal 2.5D Đa Hướng & Kiểm Tra Live Không Nhảy Cổng Thành
- **Branch / Commit:** `gfx/05-mines-env` (đồng bộ fix từ `gfx/04-portals` @ `9db637d`)
- **Đã làm:**
  - Đồng bộ thiết kế mới từ [src/graphics/portalModels.ts](src/graphics/portalModels.ts) (`36×28` 2.5D Ground Arcane Teleporter Pad + 4 cọc rune góc thấp + `drawPa1PortalPlaque` + `getRenderablePortalsForWorld`), [src/game.ts](src/game.ts), Suite `20e` trong [tests/featureTests.ts](tests/featureTests.ts), và [pr4-portals-before-after.png](docs/media/graphics-after/pr4-portals-before-after.png) vào nhánh PR 5 (`gfx/05-mines-env`).
  - Xác nhận qua live gameplay (`http://localhost:5173`): cả cổng Tây (`meadow` mở) và cổng Đông (`ruins` khóa đỏ) nằm cân đối ngay giữa đường cổng thành, đi qua từ mọi hướng Bắc/Nam/Đông/Tây không chắn đường, bước qua ranh giới Town ↔ Ash Meadow giữ nguyên vị trí & màu đá **0px nhảy**, biển `[F]` nổi lớp trước (`y + 28`) rõ nét, **0 lỗi console** ([after-live-town.png](docs/media/graphics-after/after-live-town.png), [after-live-outskirts.png](docs/media/graphics-after/after-live-outskirts.png), [live-world-before-vs-after.png](docs/media/graphics-after/live-world-before-vs-after.png)).
- **Kiểm tra:**
  - `npm run typecheck` — PASS.
  - `npm test` — **37/37** feature suites PASS cleanly.
  - `npm run build` — PASS (`game-graphics`: `193.03 kB / gzip: 55.39 kB`, tổng `+12.38 kB` gzip so với baseline `43.01 kB`; `index.js`: `234.85 kB / gzip: 70.12 kB`).

### [2026-12-04 13:52] — Antigravity — Graphics Phase PR 5 (`gfx/05-mines-env`): Nâng Cấp Mỏ Khoáng (Cạn Tái Sinh), Bia Ký, Bệ Thử Thách, Đài Class, Notice Board & Tượng Môi Trường (PA 1)
- **Branch / Commit:** `gfx/05-mines-env` (stacked trên `gfx/04-portals` @ `e1f1bec`)
- **Phạm vi:** PR 5/5 (hoàn tất Phase Đồ Họa theo phương án **PA 1 · 2.5D Posed & Sculpted Chroma**).
- **Đã làm:**
  - Tạo [src/graphics/envInteractableModels.ts](src/graphics/envInteractableModels.ts):
    - **4 Mỏ Khoáng (`28×26`):** `iron_vein` (khung gỗ mỏ + cúp rèn + quặng kim loại), `quartz_cluster` (tinh thể lục lam 2 tầng + rãnh rune), `amber_crystal` (hổ phách + cúp + mạch nhựa nóng), `void_crystal` (khe nứt tím lơ lửng); bổ sung **3 giai đoạn cạn mỏ tái sinh (`regen_low/mid/high`)** theo `1 - respawnTimer/respawnSec` thay vì ẩn biến mất khi `!res.alive`, kèm hover rim & thanh HP.
    - **8 Bia Ký Lăng Kính (`24×32`):** trạng thái chưa đọc (cổ ngữ tím-vàng + huy hiệu nổi), Hover `[F]` (`rimCanvas` + reticle), đã đọc (`#44ee88`).
    - **4 Bệ Thử Thách (`30×34`):** đài bát giác ngọn lửa chiến đấu (`ready`, Hover/`active` rực lửa + giữ nguyên vòng tròn thu hẹp, `completed` `#44ee88`).
    - **Đài Đổi Class (`40×46`):** gắn 4 viên ngọc Class ở 4 góc + pha lê lơ lửng 4-frame + Hover `[F]`.
    - **Bảng Thông Báo Làng (`30×30`, `TOWN_NOTICE_BOARD_POS = { tx: 83, ty: 79 }`):** mái ngói xanh + cuộn giấy + đèn lồng (`unread` dấu `!` + nháy đèn, Hover `[F]` mở Nhật Ký `[J]`, `read`) kèm `drawPa1Plaque` viền đinh tán 16-bit.
  - Cập nhật [src/data/worldConfig.ts](src/data/worldConfig.ts), [src/world/interactables.ts](src/world/interactables.ts) (thêm target `notice_board` với `priorityBias: 6`), [src/graphics/worldSprites.ts](src/graphics/worldSprites.ts) (nâng cấp `buildBiomePillar` `22×36` thành Tượng Guardian Cổ & Cột Phế Tích Rêu), [src/graphics/pixelSprites.ts](src/graphics/pixelSprites.ts), [src/game.ts](src/game.ts).
  - Thêm Suite `20f` trong [tests/featureTests.ts](tests/featureTests.ts), xuất ảnh so sánh [docs/media/graphics-after/pr5-mines-env-before-after.png](docs/media/graphics-after/pr5-mines-env-before-after.png), chụp live [after-live-town.png](docs/media/graphics-after/after-live-town.png) & [after-live-outskirts.png](docs/media/graphics-after/after-live-outskirts.png), và ghép [live-world-before-vs-after.png](docs/media/graphics-after/live-world-before-vs-after.png).
- **Kiểm tra & Hiệu Năng:**
  - `npm run typecheck` — PASS (`tsc --noEmit && tsc --noEmit -p tsconfig.server.json`).
  - `npm test` — **37/37** feature suites PASS cleanly.
  - `npm run build` — PASS. Bảng so sánh Bundle Production (`vite build`, từ Baseline `main` @ `af10020` đến PR 5):
    - `game-graphics`: Baseline `154.47 kB (gzip 43.01 kB)` → PR1 `162.60 kB (45.74 kB)` → PR2 `171.86 kB (48.85 kB)` → PR3 `178.18 kB (50.59 kB)` → PR4 `182.35 kB (52.45 kB)` → **PR5 `191.69 kB (gzip 54.88 kB)`** (`+11.87 kB` gzip tổng cả 5 PR).
    - `index.js`: Baseline `234.84 kB (gzip 70.10 kB)` → **PR5 `234.67 kB (gzip 70.05 kB)`** (`-0.05 kB` gzip).
    - `CutsceneModal.js`: Baseline `19.87 kB (gzip 6.95 kB)` → **PR5 `19.42 kB (gzip 6.86 kB)`** (`-0.09 kB` gzip).
  - **Live Browser & Profiler Hiệu Năng:**
    - Chạy live `http://localhost:5173` (Origin Town & Ash Meadow Outskirts) qua `webview_browser`: hiển thị đúng bố cục, **0 console errors** (`webview_browser` chặn `page.evaluate`/`requestAnimationFrame` nên đo frame budget bằng profiler Node chính xác).
    - Profiler `PixTelOpenWorldGame.step() + _render()` (`bench_graphics_perf.mjs`): Origin Town steady 300 frame đạt **`0.957 ms/frame`** với **`0` canvas tạo mới sau warmup** (~`1019.8 drawImage`, ~`1388.6 fillRect` mỗi frame); Ash Meadow Outskirts 180 frame đạt **`1.087 ms/frame`** (`4` frame quái lazy-bake thêm), tổng bộ nhớ cache offscreen toàn game ~`23.49 MB` (trên 1,091 surface nhỏ, dư >`93%` ngân sách `16.67 ms` của 60 FPS).
- **Lưu ý / Handoff:** Chuỗi 5 PR đồ họa (`gfx/01-npcs` .. `gfx/05-mines-env`) sẵn sàng review và merge tuần tự vào `main`. Ghi nhận ngoài phạm vi PR đồ họa: khi kiểm thử thủ công ở rìa nam tiếp giáp Amber Mine (Step 32 trong phiên duyệt), `combat.ts:3333` từng phát sinh lỗi TypeError độc lập trong một frame; đã kiểm tra lại tuyến Ash Meadow Outskirts sau reload với 0 lỗi console.

### [2026-12-04 13:36] — Antigravity — Graphics Phase PR 4 (`gfx/04-portals`): Nâng Cấp Cổng Dịch Chuyển Biome Thành Vòm Đá Cổ Ngữ Xoáy Năng Lượng (PA 1)
- **Branch / Commit:** `gfx/04-portals` (stacked trên `gfx/03-waypoints-totems` @ `8cfdc44`)
- **Phạm vi:** PR 4/5 thuộc Phase Đồ Họa theo phương án **PA 1 (2.5D Posed & Sculpted Chroma)**.
- **Đã làm:**
  - Tạo [src/graphics/portalModels.ts](src/graphics/portalModels.ts): nâng cấp toàn bộ Portal từ `fillRect 14×8` lên vòm đá cổ ngữ chạm khắc `36×42` dùng chung bảng đá `WAYPOINT_THEMES` cho 9 `MapId` + gem đỉnh `drawFacetedGem` + ánh sáng additive `lightCanvas`; hỗ trợ 3 trạng thái:
    - `locked` (`!canEnterMap(toMapId, player.level)`): dây phong ấn đỏ + ấn khóa trung tâm + biển `LOCKED LV <minLevel>`.
    - `open`: xoáy không gian 4-frame theo màu `difficultyTier` của map đích + hạt sao bay lên.
    - Hover `[F]`: `rimCanvas` sáng cạnh + reticle 4 góc + biển tên map đích ASCII rõ nét không rỗng glyph (`ORIGIN TOWN`, `ASH MEADOW`, `QUARTZ FOREST`, ...).
  - Cập nhật [src/game.ts](src/game.ts): thay khối `fillRect` portal bằng `drawPa1Portal` kèm `_getInteractFocusMode`.
  - Thêm Suite `20e` trong [tests/featureTests.ts](tests/featureTests.ts) và xuất/kiểm duyệt [docs/media/graphics-after/pr4-portals-before-after.png](docs/media/graphics-after/pr4-portals-before-after.png).
- **Kiểm tra:**
  - `npm run typecheck` — PASS.
  - `npm test` — **36/36** feature suites PASS (gồm Suite `20e` kiểm tra đủ 9 map đích với trạng thái locked / 4-frame open / hover).
  - `npm run build` — PASS (`game-graphics`: `182.35 kB / gzip: 52.45 kB`, `+1.86 kB` gzip so với PR 3; `index.js`: `234.74 kB / gzip: 70.12 kB`).
- **Lưu ý / Handoff:** PR 5 (`gfx/05-mines-env`) sẽ fork từ `gfx/04-portals` để nâng cấp 4 mỏ khoáng (gồm trạng thái cạn mỏ tái sinh), 8 Bia Ký, 4 Bệ Thử Thách, Đài Đổi Class, thêm Bảng Thông Báo Làng `[F]`, nâng cấp tượng phế tích môi trường & đo FPS thực tế trên trình duyệt.

### [2026-12-04 13:32] — Antigravity — Graphics Phase PR 3 (`gfx/03-waypoints-totems`): Nâng Cấp 9 Theme Trụ Waypoint / Hồi Máu & 9 Totem Nguyên Tố Đấu Trường (PA 1)
- **Branch / Commit:** `gfx/03-waypoints-totems` (stacked trên `gfx/02-chests` @ `35bf772`)
- **Phạm vi:** PR 3/5 thuộc Phase Đồ Họa theo phương án **PA 1 (2.5D Posed & Sculpted Chroma)**.
- **Đã làm:**
  - Tạo [src/graphics/pillarModels.ts](src/graphics/pillarModels.ts):
    - **9-Theme Chroma Waypoints / Trụ Hồi Máu (`32×48`):** kiến trúc cột đá cổ ngữ + họa tiết đế/thân đặc thù cho đủ 9 `MapId` (`town` vàng kim, `meadow` rêu xanh, `quartz` tinh thể lục lam, `amber` hổ phách đồng thau, `ruins` cổ ngữ tím, `marsh` đầm lầy bào tử, `beach` san hô cát trắng, `ice_cave` băng giá, `volcano` dung nham obsidian); hỗ trợ 3 trạng thái: `dormant` (nứt xám nhấp nháy yếu), Hover `[F]` (`rimCanvas` + reticle + hạt hồi máu `+` xanh ngọc), và `activated` (tinh thể lơ lửng 4-frame + quỹ đạo shard + vương miện Respawn vàng khi là `player.respawnWaypointId`).
    - **9 Elemental Arena Totems (`22×30`):** trụ đấu trường World Boss The Eraser cho đủ 9 nguyên tố (`fire`, `ice`, `nature`, `volt`, `prism`, `void`, `chroma`, `wind`, `quake`), có lõi ngọc màu nhận diện ngay khi `unlit` + badge `HIT!`, `rimCanvas`/chớp trắng khi `hitFlash > 0`, và cột năng lượng 4-frame khi `lit`.
  - Cập nhật [src/graphics/worldSprites.ts](src/graphics/worldSprites.ts), [src/graphics/pixelSprites.ts](src/graphics/pixelSprites.ts), và [src/game.ts](src/game.ts): giữ tương thích atlas `waypointOff/On` & `totemOff/totem_<el>`, giữ magic circle back-layer `waypoint-pad`, và nối `drawPa1Waypoint` + `drawPa1ArenaTotem` cho cả map legacy & 4 expansion maps.
  - Thêm Suite `20d` trong [tests/featureTests.ts](tests/featureTests.ts) và xuất/kiểm duyệt [docs/media/graphics-after/pr3-waypoints-totems-before-after.png](docs/media/graphics-after/pr3-waypoints-totems-before-after.png).
- **Kiểm tra:**
  - `npm run typecheck` — PASS.
  - `npm test` — **35/35** feature suites PASS (gồm Suite `20d` kiểm tra đủ 9 theme Waypoint & 9 Totem Nguyên Tố).
  - `npm run build` — PASS (`game-graphics`: `178.18 kB / gzip: 50.59 kB`, `+1.74 kB` gzip so với PR 2; `index.js`: `234.72 kB / gzip: 70.09 kB`).
- **Lưu ý / Handoff:** PR 4 (`gfx/04-portals`) sẽ fork từ `gfx/03-waypoints-totems` để thay toàn bộ cổng `fillRect 14×8` bằng vòm đá cổ ngữ xoáy năng lượng theo biome đích.

### [2026-12-04 13:27] — Antigravity — Graphics Phase PR 2 (`gfx/02-chests`): Nâng Cấp Rương 6 Phẩm Chất, Rương Cá Nhân & Đài Gacha Mùa (PA 1)
- **Branch / Commit:** `gfx/02-chests` (stacked trên `gfx/01-npcs` @ `fc2fe22`)
- **Phạm vi:** PR 2/5 thuộc Phase Đồ Họa theo phương án **PA 1 (2.5D Posed & Sculpted Chroma)**.
- **Đã làm:**
  - Tạo [src/graphics/chestModels.ts](src/graphics/chestModels.ts): nâng cấp toàn bộ rương trong game thành sprite `PixelBuf` có chiều sâu, faceted gem & additive `lightCanvas`:
    - **6 Rarity Camp/Boss Chests (`26×24`):** phân biệt hoàn toàn màu gỗ/kim loại + phụ kiện riêng (`common` sắt mộc, `uncommon` viền ngọc lục bảo, `rare` tai cánh sapphire, `epic` sừng tím + vàng, `cursed` gai huyết ngọc, `legendary` vương miện vàng + cánh phụng), hỗ trợ đầy đủ trạng thái `locked` (xích sắt + ổ khóa đỏ), `unlocked` + Hover `[F]` (`rimCanvas` + reticle), chuyển cảnh 2-frame **`opening_0`/`opening_1` (`0.28s`)**, và **`opened`** (hầm châu báu & đồng vàng).
    - **Personal Stash Chest (`30×30`):** bệ đá-gỗ vát cạnh + cuộn giấy hành trang + khóa ngọc (`starter` nháy vàng `!`, `normal`, `open` khi mở modal `stash`).
    - **Seasonal Gacha Altar (`38×42`):** bệ đá bát giác chạm khắc + 4 trụ obelisk góc + rương Gacha bay lơ lửng + ngọc lăng kính quỹ đạo (`normal`, Hover `[F]`, `open` khi mở modal `gacha`).
  - Cập nhật [src/world/entities.ts](src/world/entities.ts): thêm `openedAt?: number` cho `ChestEntity`.
  - Cập nhật [src/graphics/worldSprites.ts](src/graphics/worldSprites.ts) & [src/game.ts](src/game.ts): giữ tương thích `chestLocked/Unlocked/Opened` trên `sprites.interactables`, ghi `t.chest.openedAt = this.time` khi mở rương trại, và kết nối `drawPa1CampChest`, `drawPa1StashChest`, `drawPa1GachaAltar` kèm `_getInteractFocusMode`.
  - Thêm Suite `20c` trong [tests/featureTests.ts](tests/featureTests.ts) và xuất/kiểm duyệt [docs/media/graphics-after/pr2-chests-before-after.png](docs/media/graphics-after/pr2-chests-before-after.png).
- **Kiểm tra:**
  - `npm run typecheck` — PASS.
  - `npm test` — **34/34** feature suites PASS (gồm Suite `20c` kiểm tra đủ 6 rarity, transition `openedAt`, Stash & Gacha Altar).
  - `npm run build` — PASS (`game-graphics`: `171.86 kB / gzip: 48.85 kB`, `+3.11 kB` gzip so với PR 1; `index.js`: `234.59 kB / gzip: 70.00 kB`, `-0.34 kB` gzip).
- **Lưu ý / Handoff:** PR 3 (`gfx/03-waypoints-totems`) sẽ fork từ `gfx/02-chests` để nâng cấp 9 theme Trụ Sắc Màu / Hồi Máu và 8 Trụ Totem Nguyên Tố Đấu Trường.

### [2026-12-04 13:18] — Antigravity — Graphics Phase PR 1 (`gfx/01-npcs`): Nâng Cấp NPC, Portrait, Cutscene Elian & Summons (PA 1)
- **Branch / Commit:** `gfx/01-npcs` (stacked trên `main` @ `af10020`, kèm `docs/ART_STYLE.md`, `docs/CREDITS.md`, `docs/media/graphics-baseline/`)
- **Phạm vi:** PR 1/5 thuộc Phase Đồ Họa theo phương án **PA 1 (2.5D Posed & Sculpted Chroma)**.
- **Đã làm:**
  - Tạo [src/graphics/interactHighlight.ts](src/graphics/interactHighlight.ts): helper dùng chung `drawGroundedShadow`, `drawInteractFocusReticle`, `drawFacetedGem`, `buildHoverRimCanvasFromPixels`, và type `InteractFocusMode`.
  - Tạo [src/graphics/npcModels.ts](src/graphics/npcModels.ts): nâng cấp **Trưởng Làng Elian**, **Thợ Rèn Kael**, **Thương Nhân Mira** lên sprite 2.5D `40×40` qua `pixelfx/posedStyled` (`rigScale: 0.62`, idle 2-frame, talk 2-frame, facing left/right theo player, anchor joint cho râu/trượng pha lê/búa rèn/ba lô/đèn lồng/áo choàng), **Overload Drone** (`20×16`, 4-frame rotor + lens glow), và **Turret** (`24×24`, base + overclock amber core), hỗ trợ lazy-bake cached & hover rim.
  - Cập nhật [src/graphics/heroSprites.ts](src/graphics/heroSprites.ts) & [src/graphics/pixelSprites.ts](src/graphics/pixelSprites.ts): trỏ `buildAllNpcSprites()` & `this.summons` sang PA 1 while keeping backwards-compatible `sprites.npcs` / `sprites.summons`.
  - Cập nhật [src/game.ts](src/game.ts): thêm `_getInteractFocusMode()`, vẽ NPC có proximity facing + hover rim + reticle `[F]` + grounded shadow, và dùng PA 1 frame cho Turret & Drone.
  - Cập nhật [src/ui/DialogueModal.ts](src/ui/DialogueModal.ts), [style.css](style.css), [src/ui/CutsceneModal.ts](src/ui/CutsceneModal.ts): thêm chân dung `68×68` trong hộp thoại NPC và nâng cấp Elder Elian trong cutscene từ hình khối `fillRect` lên `drawPa1Npc(..., { rigScale: 0.95 })`.
  - Xuất & kiểm duyệt ảnh so sánh [docs/media/graphics-after/pr1-npcs-before-after.png](docs/media/graphics-after/pr1-npcs-before-after.png).
- **Kiểm tra:**
  - `npm run typecheck` — PASS.
  - `npm test` — **33/33** feature suites PASS (gồm Suite mới `Graphics Phase PR 1: PA1 2.5D Posed NPCs, Dialogue Portraits & Animated Summons`).
  - `npm run build` — PASS. Bundle delta so với baseline `main` (`af10020`):
    - `game-graphics`: `154.47 kB` (`gzip: 43.01 kB`) → `162.60 kB` (`gzip: 45.74 kB`, `+2.73 kB` gzip)
    - `index.js`: `234.84 kB` (`gzip: 70.10 kB`) → `235.37 kB` (`gzip: 70.34 kB`, `+0.24 kB` gzip)
    - `DialogueModal.js`: `9.97 kB` (`gzip: 3.79 kB`) → `10.31 kB` (`gzip: 3.88 kB`, `+0.09 kB` gzip)
    - `CutsceneModal.js`: `19.87 kB` (`gzip: 6.95 kB`) → `19.42 kB` (`gzip: 6.86 kB`, `-0.09 kB` gzip)
    - `index.css`: `79.29 kB` (`gzip: 17.61 kB`) → `79.52 kB` (`gzip: 17.67 kB`, `+0.06 kB` gzip)
- **Lưu ý / Handoff:** PR 2 (`gfx/02-chests`) sẽ fork từ `gfx/01-npcs` để nâng cấp Camp Chests (6 rarity + mở nắp), Starter Stash Chest, và Gacha Altar.

### [2026-12-04 18:38] — Antigravity — Thiết Kế Lại Gameplay Mục 2–3: Nghiên Cứu Cơ Chế RPG & Đề Xuất Thiết Kế Toàn Diện (`DESIGN_RESEARCH` + `GAME_DESIGN`)
- **Commit / Branch:** `docs/redesign-2-3-research-and-game-design` (trên `feat/redesign-1-font-readability` `b2de500`)
- **Giai đoạn / Version:** `PIXTEL v3.9-alpha` — Redesign Steps 2–3 (Documentation Only, Paused at Step 4 Approval Gate)
- **Đã làm (Done):**
  - Hoàn thiện [docs/DESIGN_RESEARCH.md](docs/DESIGN_RESEARCH.md): Phân tích cơ chế giữ chân, phân khu bãi săn, sự kiện theo giờ/vé, dungeon phòng ngẫu nhiên, khám phá bí mật & phá khóa yếu điểm của **MU Online**, **Soul Knight**, **Sea of Stars**; tổng hợp thành thiết kế trừu tượng 100% nguyên bản cho **PIXTEL / Aethel-16** (tuyệt đối không sao chép tên riêng/bản đồ/lore/art).
  - Hoàn thiện [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) đầy đủ 6 mục `a–f`:
    - `a)` Phân vùng bãi farm `XP / Craft / Elite` Lv 1–50 & **Boss Thế Giới hồi sinh theo lịch UTC+7** làm mắt xích tài nguyên chứ không kết thúc game.
    - `b)` **Khe Nứt Lăng Kính** (`Chroma Rift` phòng ngẫu nhiên + 3 Thẻ Sắc Quang + Biến Dị ngày) & **Hầm Ngục Sự Kiện Theo Giờ/Vé** (*Pháo Đài Phai Sắc* & *Quảng Trường Hỗn Sắc*) hỗ trợ Solo/Party 2–4p trên `instanceId` sẵn có.
    - `c–d)` Nhiệm vụ 4 tuyến (Chính / Phụ / Ngày-Tuần `UTC+7` / Bí Mật) và vòng lặp giữ chân ngắn-trung-dài hạn (Set 4/6 món + 16 Exotic + Codex + Thăng Hoa).
    - `e)` Kinh tế 3 đơn vị (**Vàng / Tinh Thể Khóa / Ngọc Sắc Quang**), bể hút chống lạm phát & Shop **Non-P2W** (Skin/Thẻ Tháng/Chroma Pass/Tiện ích; **chưa nối cổng thanh toán thật**).
    - `f)` Ma trận tác động codebase và **3 Phương Án (`A: Lean Core Loop`, `B: Live-RPG Chuẩn — Khuyến nghị`, `C: Full Endgame Expansion`)** kèm ưu/nhược điểm rõ ràng.
- **File chính đã sửa / thêm:** `docs/DESIGN_RESEARCH.md`, `docs/GAME_DESIGN.md`, `DEV_LOG.md`, `public/data/wiki-changelog.json`, `public/sitemap.xml`, `public/robots.txt`, `.brain/*`
- **Kiểm tra (Verified):** Đã chạy `npm run build:wiki`, `npm run typecheck`, `npm run build`, `npm test`, `node scripts/check-secrets.mjs`, `python .agents/skills/project-brain/scripts/brain.py lint` và `git diff --check b2de500` (không thay đổi bất kỳ dòng code gameplay nào).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** **Đang dừng tại Mục 4** chờ người dùng duyệt lựa chọn Phương án (`A` / `B` / `C`) trước khi triển khai Mục 5 (`vùng/bãi farm → nhiệm vụ → dungeon → vòng lặp → kinh tế/gói nạp`).
- **Gợi ý bước tiếp theo (Next Steps):** Chờ duyệt Phương án tại Mục 4 rồi tạo các nhánh PR nối tiếp theo đúng thứ tự Mục 5.

### [2026-12-04 18:30] — Antigravity — Thiết Kế Lại Gameplay Mục 1: Đại Tu Font Tiếng Việt, Tương Phản WCAG AA, Cỡ Chữ Tùy Chỉnh & Before/After
- **Commit / Branch:** `feat/redesign-1-font-readability` (trên `feat/phase6-7-wiki-tests-contributing` `c286b6e`)
- **Giai đoạn / Version:** `PIXTEL v3.9-alpha` — Redesign Step 1 (Font & Readability Overhaul)
- **Đã làm (Done):**
  - Cài đặt và đóng gói cục bộ `@fontsource/be-vietnam-pro@5.3.0` (giấy phép **SIL OFL-1.1**, hỗ trợ đầy đủ mọi dấu tiếng Việt `ư, ơ, ễ, ặ, ẫ, ậ, đ/Đ`); tách rõ `--font-sans` (`Be Vietnam Pro`) cho toàn bộ văn bản dài, chat, tooltip soi trang bị, nhiệm vụ, nút bấm, modal và `/wiki/`, đồng thời giữ `--font-pixel` (`PixTel Digits`, `Pixelify Sans Variable`) cho số liệu HUD/chỉ số/huy hiệu `16-BIT`.
  - Tạo [src/utils/typography.ts](src/utils/typography.ts) chuẩn hóa `snapEvenPx()` (chỉ dùng số px chẵn `>= 12px` nhãn và `>= 14px` thân bài), kiểm tra tương phản WCAG AA (`>= 4.5:1`), `drawOutlinedCanvasText()` thêm viền tối `#07060d` cho chữ vẽ trên Canvas (`src/game.ts`, `WorldMapModal.ts`, `GachaModal.ts`) và bổ sung fallback chữ tiếng Việt không dấu cho font bitmap `3x5/5x7` (`src/vfx/pixelfx/core/font.js` + outline `3×3` tại `src/vfx/vfxManager.ts`).
  - Chuẩn hóa toàn bộ `299` quy tắc `font-size` lẻ/nhỏ trong `style.css`, `wikiStyles.ts`, `liveOpsStyles.ts`, `tradeGuildStyles.ts` và `src/ui/*.ts`; sửa `z-index` khung chat (`45 -> 34`) tránh che modal; tích hợp bộ chọn cỡ chữ **`Nhỏ 100%` / `Vừa 115%` / `Lớn 130%`** trong `[ESC] TẠM DỪNG` và thanh topbar `/wiki/` (`pixtel_ui_font_scale_v1`).
  - Soạn [docs/CREDITS.md](docs/CREDITS.md) ghi nhận đầy đủ bản quyền SIL OFL-1.1, chụp bộ ảnh đối chiếu Before/After vào `docs/media/font-readability/*.png` và viết bộ kiểm thử `tests/redesignFontTests.ts`.
- **File chính đã sửa / thêm:** `package.json`, `src/utils/typography.ts`, `src/main.ts`, `index.html`, `style.css`, `wiki/index.html`, `src/wiki/wikiApp.ts`, `src/wiki/wikiStyles.ts`, `src/ui/liveOpsStyles.ts`, `src/ui/tradeGuildStyles.ts`, `src/ui/*Modal.ts`, `src/game.ts`, `src/vfx/vfxManager.ts`, `src/vfx/pixelfx/core/font.js`, `docs/CREDITS.md`, `docs/media/font-readability/*.png`, `tests/redesignFontTests.ts`, `tests/featureTests.ts`, `DEV_LOG.md`, `.brain/*`
- **Kiểm tra (Verified):** Đã chạy kiểm chứng đầy đủ `npm run build:wiki`, `npm run typecheck`, `npm run build`, `npm run build:server`, `npm test` (2 lần liên tiếp), `node scripts/check-secrets.mjs`, `python .agents/skills/project-brain/scripts/brain.py lint` và kiểm tra trực quan 10 ảnh Before/After (`1280×720`).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Cần chạy `npm run build:wiki` sau khi sửa `DEV_LOG.md` để `public/data/wiki-changelog.json` khớp 100% trước khi chạy `npm test`.
- **Gợi ý bước tiếp theo (Next Steps):** Thực hiện Mục 2 (`docs/DESIGN_RESEARCH.md`) và Mục 3 (`docs/GAME_DESIGN.md` kèm 3 phương án A/B/C), rồi dừng tại Mục 4 chờ duyệt trước khi code hệ thống mới.

### [2026-12-04 18:15] — Antigravity — Hoàn Tất Phase 6 (8/8): PIXTEL `/wiki` 16-Bit, Auto-Catalog, Cẩm Nang, Live Pages, SEO & E2E Tests
- **Commit / Branch:** Stacked 7 Phase 6 branches trên `docs/phase7-10-ops-docs-readme` (`4409f1f`):
  - `docs/phase6-1-wiki-audit` (`3d5becf`): Khảo sát kiến trúc nguồn dữ liệu, multi-entry Vite & API routes (`docs/WIKI_ARCHITECTURE.md`).
  - `feat/phase6-2-wiki-shell` (`7898b9c`): Shell `/wiki/` responsive 16-bit, router hash, tìm kiếm tiếng Việt không dấu, ẩn Spoiler mặc định, `vite.config.ts` multi-entry, `public/sw.js` fallback & `tests/phase6ShellTests.ts`.
  - `feat/phase6-3-wiki-auto-catalog` (`6b1fc4d`): `scripts/buildWikiData.ts`, `src/wiki/renderCatalogPages.ts`, `public/data/wiki-catalog.json` (163 items gồm 4 món sự kiện `ev_*`, 23 quái/Boss, 9 bản đồ, 966 drop, 59 công thức rèn, 25 quest, 8 bia ký) & `tests/phase6AutogenTests.ts`.
  - `docs/phase6-4-wiki-guides` (`515ad0a`): 6 bài hướng dẫn tiếng Việt `docs/wiki-guides/*.md`, `src/wiki/guidesData.ts`, bộ render chống XSS `src/wiki/markdownRenderer.ts`, `CONTRIBUTING.md` & `tests/phase6GuidesTests.ts`.
  - `feat/phase6-5-wiki-live-pages` (`6ecbc25`): `scripts/buildWikiSeo.ts`, `src/wiki/livePages.ts`, `src/wiki/wikiLinks.ts`, route công khai không cần đăng nhập `GET /api/leaderboard`, `GET /api/giftcodes/public`, `GET /api/events/active` & `public/data/wiki-changelog.json`.
  - `feat/phase6-6-wiki-ingame-seo-deploy` (`a3beb7b`): Deep-links mở Wiki theo ngữ cảnh từ Home/HUD/Pause/Tutorial/Túi đồ/Tooltip, OpenGraph + Twitter + canonical trên `wiki/index.html`, `public/sitemap.xml` + `robots.txt`, cập nhật `.github/workflows/deploy-pages.yml` & `tests/phase6LiveSeoTests.ts`.
  - `feat/phase6-7-wiki-tests-contributing` (nhánh hiện tại): Hoàn thiện `tests/phase6WikiTests.ts` (E2E endpoint công khai không rò rỉ PII/code mật + mount full-catalog 163 món + kiểm tra build/SW/multi-entry), tinh chỉnh `CONTRIBUTING.md`, đánh dấu `8/8` trong `docs/PROGRESS.md` & đồng bộ `DEV_LOG.md` / `.brain/`.
- **Giai đoạn / Version:** `PIXTEL v3.8+` — Phase 6 Complete (`8/8`)
- **Đã làm (Done):**
  - Hợp nhất và hoàn tất toàn bộ hệ thống `/wiki` độc lập cho PIXTEL chạy mượt cả offline/PWA (GitHub Pages subpath) lẫn live server, đồng bộ tự động từ dữ liệu nguồn (`build:wiki`).
  - Bảo đảm endpoint công khai (`GET /api/leaderboard`, `GET /api/events/active`, `GET /api/giftcodes/public`) chỉ trả dữ liệu công cộng, ẩn hoàn toàn `vip_private` campaign codes, UID thật, email hay token; đồng thời bảo vệ an toàn `createDefaultLiveAdapters(targetDoc)` khi chạy trong môi trường test độc lập.
- **File chính đã sửa / thêm:** `wiki/index.html`, `src/wiki/*`, `scripts/buildWikiData.ts`, `scripts/buildWikiSeo.ts`, `docs/WIKI_ARCHITECTURE.md`, `docs/wiki-guides/*.md`, `docs/PROGRESS.md`, `CONTRIBUTING.md`, `DEV_LOG.md`, `public/data/wiki-catalog.json`, `public/data/wiki-changelog.json`, `public/sitemap.xml`, `public/robots.txt`, `public/sw.js`, `vite.config.ts`, `.github/workflows/deploy-pages.yml`, `server/coopServer.ts`, `server/eventService.ts`, `server/playerDataRepository.ts`, `src/ui/*`, `tests/phase6*Tests.ts`, `tests/featureTests.ts`, `.brain/*`
- **Kiểm tra (Verified):** Đã kiểm chứng toàn bộ: `npm run export:map-drops`, `npm run build:wiki`, `npm run typecheck`, `npm test` (2 lần liên tiếp toàn bộ suite), `npm run build`, `npm run build:server`, `node scripts/check-secrets.mjs`, `python .agents/skills/project-brain/scripts/brain.py lint`, và `git diff --check 4409f1f..HEAD`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Luôn chạy `npm run build:wiki` ngay sau khi cập nhật `DEV_LOG.md` hoặc `src/data/*` để `wiki-changelog.json` / `wiki-catalog.json` / `sitemap.xml` khớp nguồn trước khi chạy `npm test`.
- **Gợi ý bước tiếp theo (Next Steps):** Bước sang giai đoạn thiết kế lại gameplay: Mục 1 (Font chữ & khả năng đọc tiếng Việt), Mục 2 (`docs/DESIGN_RESEARCH.md`), Mục 3 (`docs/GAME_DESIGN.md`) rồi dừng chờ duyệt tại Mục 4.

### [2026-12-04 17:25] — Antigravity — Hoàn Tất Phase 7 (10/10): Hòm Thư An Toàn, Điểm Danh UTC+7, Sự Kiện Live, Gift Code & Sổ Tay Vận Hành
- **Commit / Branch:** Stacked 10 Phase 7 branches trên `feat/phase3-10-trade-guild-tests` (`767a5dc`):
  - `docs/phase7-1-liveops-audit` (`b5d3123`): Đặc tả kiến trúc LiveOps (`docs/LIVEOPS_DESIGN.md`) đối soát `profiles.created_at`, sức chứa túi đồ `40..80`, múi giờ `UTC+7` và mô hình `MAINTENANCE_TOKEN`.
  - `feat/phase7-2-mailbox-safe-claim` (`492f47a`): `server/playerDataError.ts`, `server/mailboxService.ts`, `src/net/mailboxClient.ts`, `20261204110000_phase7_mailbox.sql`, pgTAP RLS `plan(56)`, API `/api/mail/*` + WS `save_sync` & `tests/phase7MailboxTests.ts`.
  - `feat/phase7-3-utc7-attendance` (`42f7a08`): `src/data/attendanceRewards.ts`, `server/attendanceService.ts`, `src/net/attendanceClient.ts`, `20261204111000_phase7_attendance.sql`, pgTAP RLS `plan(66)`, `GET /api/attendance` + `POST /api/attendance/claim` giao qua `MailboxService.sendMail`, WS `save_sync` (`attendance_catchup`) & `tests/phase7AttendanceTests.ts`.
  - `feat/phase7-4-attendance-mailbox-ui` (`2ec3b55`): `src/ui/liveOpsStyles.ts`, `src/ui/MailboxModal.ts`, `src/ui/AttendanceModal.ts`, lazy controller `src/ui/liveOpsController.ts`, HUD badges (`[L]`/`[O]`), Guest notice, WS hydration & `tests/phase7UiTests.ts`.
  - `feat/phase7-5-event-framework` (`3ca9fb9`): `src/data/eventItemCatalog.ts` + `src/data/eventItems.ts` + `src/data/eventDefinitions.ts`, `server/eventService.ts`, `src/net/eventClient.ts`, `20261204112000_phase7_events.sql`, pgTAP RLS `plan(78)`, server gameplay hooks (`kill_enemies`/`defeat_boss`/`mine_resources`/`complete_coop`/`trigger_reactions`), bag→Mailbox fallback, khóa giao dịch vật phẩm sự kiện (`tradeRules.ts` + `guildVaultMissionTypes.ts`), cập nhật `public/data/map-drops.json` (`npm run export:map-drops`) & `tests/phase7EventsTests.ts`.
  - `feat/phase7-6-event-admin-sample` (`4b0095c`): API quản trị sự kiện (`MAINTENANCE_TOKEN` CRUD, toggle, logs cả `/events/logs?eventId=` và `/events/:id/logs`), nạp sẵn `SAMPLE_FESTIVAL_EVENT` (`ev_chroma_festival_2026`), lazy `EventModalUI` (`[N]` `N·S.KIỆN`, badge HUD, nối nút Gift Code từ Điểm Danh).
  - `feat/phase7-7-giftcode-redemption` (`95bdee8`): `server/giftCodeService.ts`, `src/net/giftCodeClient.ts`, `20261204113000_phase7_giftcodes.sql`, pgTAP RLS `plan(86)`, `POST /api/giftcodes/redeem` (rate limit `429 Retry-After`, giao quà qua `MailboxService.sendMail`), gắn UI đổi mã trên Event/Attendance modals & `tests/phase7GiftCodeTests.ts`.
  - `feat/phase7-8-giftcode-admin` (`fac661e`): Cụm API quản trị Gift Code (`GET/POST /api/internal/giftcodes`, `/bulk`, `/disable`, hỗ trợ cả `/export` & `/export.csv` và `/logs` & `/history`).
  - `feat/phase7-9-liveops-tests` (`87d7901`): `getAccountCreatedAt` trong `server/playerDataRepository.ts`, `tests/phase7Tests.ts` kiểm thử E2E trên `startCoopServer` thật (chống nhận trùng lặp, chống chỉnh giờ client `16:59Z -> 17:01Z`, đua tranh `Promise.all` code 1 lượt & offer tồn kho 1, toàn bộ mã hết hạn/hết lượt/cấp/tuổi tài khoản/`429`, và an toàn đầy túi `40/80` + đồng bộ version `save_sync`).
  - `docs/phase7-10-ops-docs-readme` (nhánh hiện tại): Đối soát & hoàn thiện `docs/OPERATIONS.md` (sửa cột `public.event_logs`, bổ sung backup/rollback & toàn bộ alias endpoint), cập nhật `README.md`, đánh dấu `10/10` `[x]` trong `docs/PROGRESS.md`, cập nhật `DEV_LOG.md` & đồng bộ `.brain/`.
- **Giai đoạn / Version:** `PIXTEL v3.8+` — Phase 7 Complete (`10/10`)
- **Đã làm (Done):**
  - Hợp nhất, hoàn thiện server/client/UI wiring và kiểm thử toàn bộ 10 nhánh Phase 7 (Hòm Thư `[L]`, Điểm Danh `UTC+7` `[O]`, Sự Kiện Live & Cửa Hàng `[N]`, Gift Code & Admin Runbook) chồng gọn trên nền Phase 3.10 (`767a5dc`).
  - Khắc phục các vấn đề tích hợp thực tế trong quá trình ghép module:
    1. Tách `server/playerDataError.ts` để cắt vòng lặp runtime giữa `playerDataRepository.ts` và `mailboxService.ts`, và tách `src/data/eventItemCatalog.ts` để cắt vòng lặp ESM giữa `items.ts` và `eventItems.ts`.
    2. Ánh xạ `spriteKey` của 4 vật phẩm độc quyền sự kiện sang frame có sẵn trong `src/assets/codixel-icons.json` và chạy `npm run export:map-drops` cập nhật `catalogItemCount` trong `public/data/map-drops.json` (0 drift).
    3. Gắn `GatewaySession.lastSaveSyncVersion` trong `server/coopServer.ts` để replay idempotent không phát thừa gói `save_sync`, và bổ sung `getAccountCreatedAt()` đọc `profiles.created_at` phục vụ kiểm tra tuổi tài khoản Gift Code.
    4. Bảo vệ toàn bộ test standalone `tests/phase7*Tests.ts` bằng kiểm tra `process.argv` (tương thích bundle `esbuild`) và khôi phục `globalThis.document` trong `phase7UiTests.ts`.
- **File chính đã sửa / thêm:** `docs/LIVEOPS_DESIGN.md`, `docs/OPERATIONS.md`, `docs/PROGRESS.md`, `README.md`, `DEV_LOG.md`, `index.html`, `public/data/map-drops.json`, `server/playerDataError.ts`, `server/playerDataRepository.ts`, `server/mailboxService.ts`, `server/attendanceService.ts`, `server/eventService.ts`, `server/giftCodeService.ts`, `server/coopServer.ts`, `src/data/attendanceRewards.ts`, `src/data/eventItemCatalog.ts`, `src/data/eventItems.ts`, `src/data/eventDefinitions.ts`, `src/data/guildVaultMissionTypes.ts`, `src/data/items.ts`, `src/data/types.ts`, `src/systems/tradeRules.ts`, `src/net/mailboxClient.ts`, `src/net/attendanceClient.ts`, `src/net/eventClient.ts`, `src/net/giftCodeClient.ts`, `src/ui/liveOpsStyles.ts`, `src/ui/MailboxModal.ts`, `src/ui/AttendanceModal.ts`, `src/ui/EventModal.ts`, `src/ui/liveOpsController.ts`, `src/ui/HUD.ts`, `src/game.ts`, `src/main.ts`, `style.css`, `supabase/migrations/20261204110000_phase7_mailbox.sql`..`20261204113000_phase7_giftcodes.sql`, `supabase/tests/rls.test.sql`, `tests/phase7MailboxTests.ts`, `tests/phase7AttendanceTests.ts`, `tests/phase7UiTests.ts`, `tests/phase7EventsTests.ts`, `tests/phase7GiftCodeTests.ts`, `tests/phase7Tests.ts`, `tests/featureTests.ts`, `.brain/*`
- **Kiểm tra (Verified):** Đã xác minh trên `docs/phase7-10-ops-docs-readme`: `npm run typecheck`, strict `tsc --noEmit` trên `tests/phase7*Tests.ts`, `npm test` (2 lần liên tiếp `106/106` suites PASS, `0` flake), `npm run build`, `npm run build:server`, `node scripts/check-secrets.mjs`, `python .agents/skills/project-brain/scripts/brain.py lint`, và `git diff --check 767a5dc..HEAD`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):**
  - Phím tắt mới trên HUD: **`[L]`** Hòm Thư, **`[O]`** Điểm Danh 7 Ngày `UTC+7`, **`[N]`** Sự Kiện & Gift Code (lazy-loaded qua `liveOpsController.ts`).
  - Trước khi bật server Phase 7 trên production, cần áp dụng tuần tự 4 migration SQL (`20261204110000` → `20261204113000`) lên Supabase và chạy `supabase test db` (`plan(86)`).
- **Gợi ý bước tiếp theo (Next Steps):** Nghiệm thu toàn bộ migration + pgTAP RLS suite (`plan(86)`) trên Supabase thật, triển khai Render + GitHub Actions secrets (`MAINTENANCE_TOKEN`), rồi bắt đầu **Phase 6 — Wiki**.

### [2026-12-04 15:30] — Antigravity — Hoàn Tất Phase 3 (10/10): Giao Dịch Escrow 2 Chiều, Bang Hội, Kho Bang, Nhiệm Vụ UTC+7, Chat Bang & UI 16-Bit
- **Commit / Branch:** Stacked 10 Phase 3 branches trên `feat/phase4-4-tests-checklist-15of15`:
  - `docs/phase3-1-trade-guild-design` (`d9655ec`): Đặc tả kiến trúc giao dịch escrow chống nhân bản, phân quyền bang hội, kho bang, nhiệm vụ tuần UTC+7 & giao thức `docs/TRADE_AND_GUILD_DESIGN.md`.
  - `feat/phase3-2-escrow-schema-storage` (`4844a57`): `src/systems/tradeRules.ts`, SQL migration escrow (`20261204100000_phase3_trade_escrow.sql`) + pgTAP RLS `plan(28)`, `server/tradeService.ts`, `SaveSystem.applyAuthoritativeSave()`.
  - `feat/phase3-3-trade-lifecycle-recovery` (`a92f3f8`): `WS_PROTOCOL_VERSION = 3`, `src/net/tradeClient.ts`, luồng WS/HTTP giao dịch trực tuyến, ân hạn rớt mạng `30s` & `recoverIncompleteTrades()` khi khởi động server.
  - `feat/phase3-4-trade-rules-race-audit` (`9b02e2d`): Đồng bộ `inCombat`/`bossActive` tự động hủy & hoàn kho tạm, khóa `offerRevision` chống tráo đồ phút chót, nhật ký kiểm toán & `tests/phase3TradeTests.ts`.
  - `feat/phase3-5-guild-core-roles` (`3a0f79d`): `src/data/guildConfig.ts`, SQL migration bang hội (`20261204101000_phase3_guilds_core.sql`) + pgTAP RLS `plan(37)`, `server/guildService.ts` (kèm dọn lời mời/đơn hết hạn) & route tạo/xem bang.
  - `feat/phase3-6-guild-membership-progression` (`828d9d5`): `src/net/guildClient.ts`, đầy đủ API tìm kiếm/mời/xin vào/duyệt/trục xuất/thăng giáng chức/nhường Bang Chủ/rời/giải tán/nhật ký, sự kiện WS `guild_event` & `tests/phase3GuildCoreTests.ts`.
  - `feat/phase3-7-guild-vault` (`d140579`): `src/data/guildVaultMissionTypes.ts` (đồng bộ `VAULT_ROLE_DAILY_LIMITS` từ `DAILY_VAULT_LIMITS`), SQL migration kho bang & nhiệm vụ (`20261204102000_phase3_guild_vault_missions.sql`) + pgTAP RLS `plan(46)`, `server/guildVaultAndMissions.ts`, API `GET/POST /api/guilds/:id/vault` + `save_sync`.
  - `feat/phase3-8-guild-missions-ranking-chat` (`d10fdb7`): `GuildMissionService` xoay vòng tuần ISO `UTC+7` + trigger tiến độ từ hạ quái/Boss/đào mỏ/góp kho, `GET /api/guilds/rankings`, `GuildChatRouter` cho kênh chat Bang Hội, hiển thị `[TAG]` trên bảng tên nhân vật & `tests/phase3GuildVaultMissionsTests.ts`.
  - `feat/phase3-9-trade-guild-ui` (`9070072`): `src/ui/tradeGuildStyles.ts`, `src/ui/TradeModal.ts`, `src/ui/GuildModal.ts`, lazy controller `src/ui/tradeGuildController.ts`, tách phím `[G]` Bang Hội (`G·BANG`) / `[K]` Gacha (`K·GACHA`, giữ `[F]` tại `GACHA ALTAR`), mời giao dịch `[F]` gần người chơi / `/trade` / nút `🤝` trong Chat & `tests/phase3UiTests.ts`.
  - `feat/phase3-10-trade-guild-tests` (nhánh hiện tại): Bộ kiểm thử tích hợp đầu-cuối `tests/phase3Tests.ts` trên `startCoopServer` thật (HTTP + WS v3), sửa 2 lỗi race/rollback thực tế phát hiện qua E2E, hoàn tất checklist `10/10` trong `docs/PROGRESS.md` & đồng bộ `DEV_LOG.md` / `.brain/`.
- **Giai đoạn / Version:** `PIXTEL v3.8` — Phase 3 Complete (`10/10`)
- **Đã làm (Done):**
  - Xây dựng và tích hợp trọn vẹn 9 nhánh thực thi (`3.2` → `3.10`) trên nền thiết kế `3.1` (`d9655ec`) cho toàn bộ hệ thống **Giao Dịch Escrow 2 Chiều** và **Bang Hội (Guilds)**.
  - Tạo bộ kiểm thử E2E hợp nhất [tests/phase3Tests.ts](tests/phase3Tests.ts) (`runPhase3E2ESuite()`) chạy trực tiếp trên `startCoopServer` thật với `GameGatewayClient` + `TradeClient` + `GuildClient` + `SaveSystem`:
    - Kiểm chứng giao dịch thành công + phát đồng thời `Promise.all` cùng/khác `Idempotency-Key` không nhân bản vàng/vật phẩm, và `SaveSystem.flushCloudSave()` kế tiếp không bao giờ gặp `409 Conflict` nhờ `applyAuthoritativeSave()`.
    - Kiểm chứng lỗi ghi DB giữa chừng ở bước tất toán (`failOnPutSaveUserId`) hoàn tác nguyên tử cả hai ví/túi đồ (`1600G === 1600G`, `0` nhân bản, `0` thất thoát), đua tranh sửa đề nghị (`offerRevision`) tự mở khóa & chặn xác nhận cũ, rớt mạng trong `< 30s` khôi phục phiên và quá `30s` tự hủy hoàn kho tạm.
    - Kiểm chứng phân quyền 4 cấp Bang Hội (`member`/`veteran`/`officer`/`leader`), chống vượt hạn mức rút vàng/vật phẩm ngày khi bắn đồng thời `Promise.all`, cô lập tuyệt đối kênh chat `guild` giữa 2 bang hội khác nhau, và phím tắt `[G]` Bang Hội / `[K]` & `[F]` Gacha.
  - Phát hiện và sửa triệt để 2 lỗi thực tế nhờ E2E suite:
    1. Bổ sung rollback bù trừ qua `saveBridge.putSave` trong `MemoryTradeStore.runSnapshotTx` ([server/tradeService.ts](server/tradeService.ts)) khi kho lưu ngoài chưa cung cấp `restoreSave`, bảo toàn tuyệt đối tổng vàng/vật phẩm khi lỗi ghi giữa chừng.
    2. Nâng `pendingWsTradeRequests` trong [server/coopServer.ts](server/coopServer.ts) từ map đơn sang hàng đợi FIFO theo từng người chơi (`Map<string, Array<{ requestId; consumed }>>`), ngăn ghi đè `requestId` gây timeout `408` khi một client gửi nhiều gói WS giao dịch đồng thời.
  - Đánh dấu hoàn tất `10/10` `[x]` cho Phase 3 trong [docs/PROGRESS.md](docs/PROGRESS.md) và đồng bộ Project Brain.
- **File chính đã sửa / thêm:** `docs/TRADE_AND_GUILD_DESIGN.md`, `docs/PROGRESS.md`, `src/systems/tradeRules.ts`, `src/systems/saveSystem.ts`, `src/data/guildConfig.ts`, `src/data/guildVaultMissionTypes.ts`, `src/net/protocol.ts`, `src/net/gameGatewayClient.ts`, `src/net/tradeClient.ts`, `src/net/guildClient.ts`, `src/ui/tradeGuildStyles.ts`, `src/ui/TradeModal.ts`, `src/ui/GuildModal.ts`, `src/ui/tradeGuildController.ts`, `src/ui/ChatPanel.ts`, `src/ui/HUD.ts`, `src/ui/HomeScreen.ts`, `src/world/interactables.ts`, `src/game.ts`, `src/main.ts`, `index.html`, `style.css`, `server/tradeService.ts`, `server/guildService.ts`, `server/guildVaultAndMissions.ts`, `server/playerDataRepository.ts`, `server/coopServer.ts`, `supabase/migrations/20261204100000_phase3_trade_escrow.sql`, `supabase/migrations/20261204101000_phase3_guilds_core.sql`, `supabase/migrations/20261204102000_phase3_guild_vault_missions.sql`, `supabase/tests/rls.test.sql`, `tests/phase3TradeTests.ts`, `tests/phase3GuildCoreTests.ts`, `tests/phase3GuildVaultMissionsTests.ts`, `tests/phase3UiTests.ts`, `tests/phase3Tests.ts`, `tests/featureTests.ts`, `DEV_LOG.md`, `.brain/*`
- **Kiểm tra (Verified):**
  - `npm run typecheck` & standalone strict `tsc --noEmit` cho cả 5 file test Phase 3: PASS (`0` lỗi).
  - `npm test` (chạy 2 lần liên tiếp): PASS **74/74** feature suites cả 2 lần, `0` flake.
  - `npm run build`: PASS (`274` modules trong `5.31s`, lazy chunk `tradeGuildController-DZVHj_Wp.js 86.55 kB`, chunk lớn nhất `game-vfx-uei9nFmr.js 367.99 kB`).
  - `npm run build:server`: PASS (`dist-server\coopServer.mjs 700.2kb`).
  - `node scripts/check-secrets.mjs` & `python .agents/skills/project-brain/scripts/brain.py lint`: PASS.
- **Lưu ý / Handoff (Breaking changes / Đang dở):**
  - Phím tắt Rương Gacha đổi từ `[G]` sang **`[K]`** (`[G]` nay mở Bang Hội; đứng cạnh `GACHA ALTAR` tại Thị Trấn vẫn bấm `[F]` mở bình thường).
  - `WS_PROTOCOL_VERSION` nâng từ `2` lên **`3`** để đồng bộ gói giao dịch escrow, `save_sync` và `guild_event`; khi deploy cần áp dụng tuần tự 3 migration SQL Phase 3 (`20261204100000`, `20261204101000`, `20261204102000`) lên Supabase trước khi bật bản server mới.
- **Gợi ý bước tiếp theo (Next Steps):** Merge tuần tự các PR Phase 4 (`4.1`..`4.4`) và Phase 3 (`3.1`..`3.10`), áp dụng toàn bộ migration SQL lên Supabase, chạy `supabase test db` (`plan(46)`) và nghiệm thu live trên Render + GitHub Pages.

### [2026-12-04 13:35] — Antigravity — Hoàn Tất Phase 4 (15/15): Map × Nguồn Loot, Server Pity, Export/Balance, Migration & 100k Simulation
- **Commit / Branch:** Stacked 4 Phase 4 branches trên `main` (`af10020`):
  - `feat/phase4-1-server-loot-pity` (`405e05f`): Ma trận loot 9×4, điều kiện/phẩm chất/độc quyền/luck/pity, SQL migration + RLS (`18` pgTAP), server-authoritative `GET /api/loot/pity`, `POST /api/loot/roll` & WS `loot_roll_request`/`loot_awarded` bền qua reconnect.
  - `feat/phase4-2-drop-export-balance` (`e826490`): `scripts/exportMapDrops.ts`, `public/data/map-drops.json` & `.csv` (`84` bảng, `966` dòng, `133` item, `0` gaps), `docs/BALANCE.md` (Tier 0–6 & kỳ vọng thu nhập), `tests/phase4ExportTests.ts`.
  - `feat/phase4-3-save-migration-town` (`78f6b59`): `migrateSaveData()` idempotent tuyệt đối, backup có scope không ghi đè & `rollbackMigration()`, 6 save mẫu `tests/fixtures/legacySaves.ts`, `tests/phase4MigrationTests.ts`.
  - `feat/phase4-4-tests-checklist-15of15` (nhánh hiện tại): Bộ test hợp nhất `tests/phase4Tests.ts` (`runPhase4Suite`), sửa lỗi reset `pityLegend` ở `GachaSystem._isJackpot()`, đánh dấu checklist `15/15` trong `docs/PROGRESS.md` & cập nhật `DEV_LOG.md` / `.brain/`.
- **Giai đoạn / Version:** `PIXTEL v3.8` — Phase 4 Complete (`15/15`)
- **Đã làm (Done):**
  - Tạo [tests/phase4Tests.ts](tests/phase4Tests.ts) (`runPhase4Suite()`) hợp nhất `runPhase4LootServerTests`, `runPhase4ExportTests`, `runPhase4MigrationTests` và bổ sung 4 suite tập trung:
    - **Migration Integration:** kiểm chứng 6 save mẫu (`fresh_starter`, `midgame_adventurer`, `endgame_veteran`, `full_bag_hoarder` 40/80, `dangerous_map_stranded`, `corrupted_partial_save`), idempotency 3 lần, backup/rollback/re-migration và nạp trực tiếp vào `PixTelOpenWorldGame.loadSavedGame()`.
    - **Portal & Level-Gate Suite:** kiểm tra toàn bộ **9 map** trong `MAP_CATALOG` và toàn bộ **16 cổng portal** (`canEnterMap`, `getMapEntryWarning`, chặn dưới `minLevel`, dịch chuyển đúng tọa độ đích) cùng `[M]` discovery, mở khóa waypoint từng map và chặn fast-travel khi dính `activeBossLock`.
    - **Map Instances & Server-Authoritative Loot/Pity:** kiểm chứng chia **50 người** trên map mở rộng `"beach"` thành `>= 3` instance (`<= 20` người/instance, người thứ 51 bị từ chối), cô lập presence/area chat/loot giữa các instance, roll độc lập từng người qua `POST /api/loot/roll` & WS `instance_party`, replay `Idempotency-Key` không đổi pity, và pity server bền qua ngắt kết nối WebSocket + kết nối lại.
    - **Mô phỏng Monte Carlo 100.000 lượt (`rollMapSourceLoot`):** chạy **100,000 lượt thực/nguồn** trên cả 4 nguồn `enemy` (`null_slime`), `boss` (`boss_gilded_null`), `chest` (`marsh_sunken_cache`), `mine` (`volcano_obsidian`) — toàn bộ **39/39** mục roll nằm trong ngưỡng `5σ` (`maxZ = 2.13σ`), kiểm tra `luckRating` `0 → 0.5 → 1.0` tăng đơn điệu cả tỷ lệ rơi lẫn tỷ trọng phẩm chất `rare+` (`36.0% → 45.7% → 54.3%`), và mô phỏng **100,000 lượt pity liên tục** (`preSoft 7.72% → soft 30.09%`, `0` chuỗi trượt vượt `hardPity=15`, `maxMissStreak=14/15`, mọi lần trúng mục tiêu đều reset counter về `0`).
  - Điều tra và sửa lỗi `GachaSystem._isJackpot()` trong [src/systems/gachaSystem.ts](src/systems/gachaSystem.ts) (nguyên nhân gây flake ~`0.5%` ở test `Hard Pity 25` trên `banner_winter` do item `epic` không phải `featured` như `acc_grimoire_arcane` tự reset `pityLegend`); giữ nguyên 100% assertion test (`0/10,000` lỗi).
  - Đánh dấu hoàn tất `4/4` mục còn lại trong [docs/PROGRESS.md](docs/PROGRESS.md) (Phase 4 đạt **15/15** `[x]`) và đồng bộ Project Brain.
- **File chính đã sửa / thêm:** `tests/phase4Tests.ts`, `tests/phase4MigrationTests.ts`, `tests/featureTests.ts`, `src/systems/gachaSystem.ts`, `docs/PROGRESS.md`, `DEV_LOG.md`, `.brain/*`
- **Kiểm tra (Verified):**
  - `npm run export:map-drops`: PASS (`84 tables, 966 rows, 133 unique items, 0 gaps`).
  - `npm run typecheck`: PASS (`tsc --noEmit && tsc --noEmit -p tsconfig.server.json`).
  - `npm test` (chạy 2 lần liên tiếp): PASS **40/40** feature suites cả 2 lần, `0` flake.
  - `npm run build`: PASS (`266` modules trong `4.49s`, chunk lớn nhất `game-vfx-uei9nFmr.js 367.99 kB`).
  - `npm run build:server`: PASS (`dist-server\coopServer.mjs 346.7kb`).
  - `node scripts/check-secrets.mjs`: PASS (`403` files checked).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Toàn bộ 4 nhánh Phase 4 (`4.1` → `4.2` → `4.3` → `4.4`) đã stack sạch trên `main` (`af10020`). Cần đẩy/merge tuần tự 4 nhánh lên `main` và áp migration `20261204090000_player_loot_pity_and_logs.sql` lên Supabase production khi nghiệm thu live.
- **Gợi ý bước tiếp theo (Next Steps):** Bắt đầu **Phase 3 — Trading and Guilds** theo kiến trúc escrow & bang hội đã khảo sát.

### [2026-12-04 13:03] — Antigravity — Khảo Sát Phase Đồ Họa, Style Guide, Credits & 3 Phương Án Mẫu
- **Commit / Branch:** `main` (dựa trên `af10020`, chưa sửa `src/`)
- **Giai đoạn / Version:** `PIXTEL v3.8` — PHASE ĐỒ HỌA (Bước 1–3: Khảo sát, Tài liệu mỹ thuật & Chọn hướng phong cách)
- **Đã làm (Done):**
  - Kiểm kê toàn bộ 15 hạng mục NPC và vật thể tương tác hiện có trong game (tệp định nghĩa, cách render, kích thước, hitbox/tầm tương tác `32px`), giữ nguyên `src/`.
  - Chụp ảnh trạng thái thực tế hiện tại trong game (`before-live-town.png`, `before-live-outskirts.png`) và trích xuất bảng sprite baseline toàn game 4× (`before-models-catalog.png`) vào `docs/media/graphics-baseline/`.
  - Nghiên cứu các gói tham khảo giấy phép CC0 1.0 (*Kenney Tiny Dungeon*, *0x72 DungeonTileset II*, *Ninja Adventure*, *Coins & Gems & Chests & More*), biên soạn quy chuẩn mỹ thuật `docs/ART_STYLE.md` và bảng ghi công `docs/CREDITS.md`.
  - Dựng và kiểm tra trực quan 3 phương án phong cách mẫu (ảnh so sánh tĩnh 4× + frame sheet 4 frame + GIF động) cho NPC Kael, Rương Epic 3 trạng thái, Trụ Sắc Màu và Cổng Portal.
- **File chính đã sửa / thêm:** `docs/ART_STYLE.md`, `docs/CREDITS.md`, `docs/media/graphics-baseline/before-live-town.png`, `docs/media/graphics-baseline/before-live-outskirts.png`, `docs/media/graphics-baseline/before-models-catalog.png`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run typecheck` pass (`exit 0`); `npm test` pass (**32/32** feature suites); kiểm tra trực quan toàn bộ ảnh chụp và sheet mẫu.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Chưa sửa code trong `src/`. Đang chờ người dùng chọn giữa 3 phương án phong cách (PA 1 / PA 2 / PA 3) trước khi triển khai tuần tự 5 PR riêng theo từng nhóm vật thể.
- **Gợi ý bước tiếp theo (Next Steps):** Sau khi người dùng chọn phong cách, tạo nhánh và triển khai lần lượt 5 PR: `NPC` → `Rương (theo phẩm chất/Stash/Gacha)` → `Trụ Sắc Màu & Totem` → `Portal` → `Mỏ & Vật thể môi trường`.

### [2026-12-04 12:37] — Antigravity — BƯỚC 0: Đồng Bộ Main & Baseline Verification
- **Commit / Branch:** `6e404e1`, `c1125eb`, `9423297` trên `main` (đồng bộ từ `43c5e18` lên `c533da3`)
- **Giai đoạn / Version:** `PIXTEL v3.8` — Step 0 Main Sync, Render/Pages Wiring & Baseline Verification
- **Đã làm (Done):**
  - Sao lưu toàn bộ thay đổi chưa commit của worktree trước đó, khôi phục sạch và fast-forward `main` từ `43c5e18` lên `origin/main` (`c533da3`), bảo toàn đầy đủ các commit CI/playtest/DB từ remote.
  - Tách lại các thay đổi Render/API hardening thành 3 commit gọn trên `c533da3`: `6e404e1` (`src/config/api.ts` và 4 client `src/net/*`), `c1125eb` (`server/coopServer.ts` CORS methods + WebSocket `verifyClient`), `9423297` (sửa `"start": "tsx server/coopServer.ts"`, chuyển `ws` sang `dependencies`, đặt `engines.node >= 20.0.0`, cập nhật `render.yaml`, đồng bộ `package-lock.json` qua `npm install --package-lock-only` và khôi phục `VITE_API_URL: ${{ secrets.VITE_API_URL }}` trong `.github/workflows/deploy-pages.yml` sau khi xác nhận `c533da3` bị thiếu biến này).
  - Kiểm chứng `npm ci` (`added 39 packages, and audited 40 packages in 3s`, `0 vulnerabilities`) và chạy lại toàn bộ baseline checks trước khi cập nhật `DEV_LOG.md` & `.brain/`.
- **File chính đã sửa / thêm:** `src/config/api.ts`, `src/net/accountClient.ts`, `src/net/cloudSaveClient.ts`, `src/net/coopClient.ts`, `src/net/gameGatewayClient.ts`, `server/coopServer.ts`, `package.json`, `package-lock.json`, `render.yaml`, `.github/workflows/deploy-pages.yml`, `DEV_LOG.md`, `.brain/*`
- **Kiểm tra (Verified):**
  - `npm ci`: PASS (`added 39 packages, and audited 40 packages in 3s`, `0 vulnerabilities`).
  - `npm run typecheck`: PASS (`tsc --noEmit && tsc --noEmit -p tsconfig.server.json`).
  - `npm test`: PASS (**32/32** feature suites, bundle `node_modules\.cache\featureTests.mjs 2.3mb` trong `95ms`).
  - `npm run build`: PASS (`265` modules transformed trong `4.89s`; chunk JS lớn nhất `game-vfx-uei9nFmr.js 367.99 kB`).
  - `npm run build:server`: PASS (`dist-server\coopServer.mjs 260.0kb` trong `22ms`).
  - `node scripts/check-secrets.mjs`: PASS (`394` tracked and non-ignored untracked files checked).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Bảo toàn toàn bộ lịch sử `DEV_LOG.md` từ `c533da3`. Cần thiết lập `VITE_API_URL` trong GitHub Repository Secrets cùng các biến Render/Supabase thật trước khi nghiệm thu live.
- **Gợi ý bước tiếp theo (Next Steps):** Để `step0-verifier` kiểm duyệt 4 commit trên `main`, đẩy lên `origin/main` rồi triển khai Phase 4 phần Loot & Export còn lại.

### [2026-12-01 16:58] — Antigravity — Render Deployment Hardening & GitHub Pages API Wiring
- **Commit / Branch:** `main` (re-applied on top of `c533da3` in `6e404e1`, `c1125eb`, `9423297`)
- **Giai đoạn / Version:** `PIXTEL v3.8` — Render Web Service & GitHub Pages Deployment
- **Đã làm (Done):**
  - Cập nhật `package.json`: chuyển `ws` sang `dependencies`, giữ `tsx` (`^4.19.0`) ở `dependencies`, sửa script `"start": "tsx server/coopServer.ts"`, đặt `engines.node >= 20.0.0`.
  - Cập nhật `render.yaml`: cấu hình `numInstances: 1`, `buildCommand: npm ci || npm install`, `startCommand: npm start`, `healthCheckPath: /healthz`, các secret dùng `sync: false`.
  - Gia cố `server/coopServer.ts`: mở rộng `Access-Control-Allow-Methods` (`GET, POST, PUT, PATCH, DELETE, OPTIONS`) và thêm `verifyClient` trên `WebSocketServer` dùng chung `allowedOrigins`.
  - Tạo `src/config/api.ts` chuẩn hóa `API_BASE` (xóa dấu `/` và `/api` cuối) và `WS_BASE` (`https` -> `wss`, `http` -> `ws`), báo lỗi rõ ràng ở production nếu thiếu `VITE_API_URL`.
  - Cập nhật `src/net/accountClient.ts`, `src/net/cloudSaveClient.ts`, `src/net/coopClient.ts`, `src/net/gameGatewayClient.ts` dùng `src/config/api.ts`; thêm `emailRedirectTo: window.location.origin + import.meta.env.BASE_URL` khi đăng ký Supabase.
  - Cập nhật `.github/workflows/deploy-pages.yml` để truyền `VITE_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` từ `secrets.*`.
- **File chính đã sửa / thêm:** `package.json`, `render.yaml`, `server/coopServer.ts`, `src/config/api.ts`, `src/net/accountClient.ts`, `src/net/cloudSaveClient.ts`, `src/net/coopClient.ts`, `src/net/gameGatewayClient.ts`, `.github/workflows/deploy-pages.yml`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm install`, `npm run typecheck`, `npm run build` đều pass; kiểm thử local server với env giả lập: `GET /healthz` -> `200` JSON, `GET /api/me` -> `401` JSON, `OPTIONS /api/me` từ `https://trunglegit.github.io` -> `204`, từ origin lạ -> `403` JSON.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Cần cấu hình các secret trên Render và GitHub Actions trước khi deploy thật.
- **Gợi ý bước tiếp theo (Next Steps):** Thiết lập env vars trên Render và `VITE_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` trong GitHub Repository Secrets rồi kích hoạt deploy.

### [2026-12-01 17:33 UTC] — GitHub Copilot — Sửa Build CI Do Npm Lockfile Lệch
- **Commit / Branch:** `copilot/fix-github-actions-build-job`
- **Giai đoạn / Version:** Hạ tầng CI — GitHub Pages build
- **Đã làm (Done):**
  - Phân tích Actions run `46622109220`: `npm ci` thất bại vì `package-lock.json` chưa khóa dependency `tsx` đã khai báo trong `package.json` cùng dependency `esbuild` tương ứng.
  - Đồng bộ lockfile với manifest hiện tại để cài sạch có thể lặp lại trong GitHub Actions.
- **File chính đã sửa / thêm:** `package-lock.json`, `DEV_LOG.md`, `.brain/nodes.jsonl`, `.brain/edges.jsonl`
- **Kiểm tra (Verified):** `npm ci`; `node scripts/check-secrets.mjs`; `npm run typecheck`; `npm test` (**32/32**); `npm run build`; npm audit báo **0 vulnerabilities**.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có; không thêm dependency mới vào `package.json`.
- **Gợi ý bước tiếp theo (Next Steps):** Xác nhận workflow GitHub Pages chạy thành công sau khi thay đổi được đẩy lên.

### [2026-12-01 16:08 UTC+7] — GitHub Copilot — Playtest Co-op Trên Main Mới Nhất
- **Commit / Branch:** `main` sau `43c5e18`; combat source `3692b71`
- **Giai đoạn / Version:** `PIXTEL v3.8` — Co-op Gameplay QA
- **Đã làm (Done):**
  - Khởi động hai client Guest độc lập, hoàn thành title flow và xác nhận nhiệm vụ mở đầu/đích Slime Rêu hiển thị trên HUD.
  - Dùng dedicated WebSocket room; Chroma Mage Guest giữ LMB để tụ lực, tiêu 20 Stamina, gây sát thương lên Quartz Stalker và đồng bộ ngắt counter windup về Host.
  - Hạ Guest vào trạng thái downed rồi nhấn `[F]` tại Host ở cự ly gần; Host nhận trạng thái hồi sinh với 31/90 HP (~34%), Guest thoát downed.
  - Xác nhận canvas vẫn 480×270, `imageSmoothingEnabled = false`; không có lỗi console trong hai client.
- **File chính đã sửa / thêm:** `DEV_LOG.md`, `package-lock.json`, `.brain/nodes.jsonl`
- **Kiểm tra (Verified):** `npm run typecheck` (client + server); `npm test` (**32/32**); `npm run build` (chunk JS lớn nhất `367.99 kB`, không cảnh báo giới hạn); `git diff --check`; gameplay thật trên hai browser context qua WebSocket.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Test runner in Node `ExperimentalWarning` về `localStorage`, nhưng toàn bộ suite pass. Co-op được thử qua loopback hai browser context, chưa thay thế test trên máy/mạng có độ trễ thực tế. Lockfile được đồng bộ lại theo `package.json` khi cài dependency đã khai báo.
- **Gợi ý bước tiếp theo (Next Steps):** Nghiệm thu server/Supabase triển khai thật, thử Co-op qua mạng có độ trễ cao, và tiếp tục cân bằng counter profile cùng phần thưởng Shrine.

### [2026-12-01 15:49] — GitHub Copilot — Gateway Instance Theo Map Và Cô Lập Presence
- **Commit / Branch:** `main`
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 4 multiplayer map instances
- **Đã làm (Done):**
  - Gateway v2 dùng catalog MapId đầy đủ và tự phân người chơi vào instance do server cấp, giới hạn 20 người/instance trong shard 50 người.
  - Khi đổi map, server chuyển session sang instance đích và gửi snapshot người chơi/lịch sử chat; presence, chat Khu Vực và lịch sử Khu Vực bị cô lập theo server/map/instance.
  - Client truyền MapId runtime thay vì BiomeId, cập nhật danh sách người trong instance khi chuyển map và bỏ qua presence từ instance khác.
  - Thêm kiểm thử tích hợp cho map expansion, instance split 50 người, giới hạn 20 người, presence và chat không rò giữa hai instance.
- **File chính đã sửa / thêm:** `server/coopServer.ts`, `src/net/protocol.ts`, `src/net/gameGatewayClient.ts`, `src/game.ts`, `src/ui/HomeScreen.ts`, `tests/featureTests.ts`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run typecheck`; `npm test` (**31/31**). Test hiện có cảnh báo Supabase GoTrue nhiều client trong cùng browser context, không làm suite thất bại.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** WebSocket protocol được bump lên v2; client/server cũ cần deploy đồng bộ. Đây chỉ là phân luồng presence/chat, chưa phải authoritative world simulation. Phase 4 loot map/source/pity vẫn chưa hoàn thành.
- **Gợi ý bước tiếp theo (Next Steps):** Tiếp tục mục đầu tiên còn mở trong `docs/PROGRESS.md`: hoàn thiện loot tables theo map và nguồn rơi.

### [2026-12-01 15:42] — GitHub Copilot — Bản Đồ [M] Và Fast Travel Theo Map Đã Khám Phá
- **Commit / Branch:** `main` (worktree chứa các thay đổi chưa commit có từ trước; lát cắt này chưa commit riêng)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 4 exploration and travel
- **Đã làm (Done):**
  - Lưu MapId đã khám phá theo save, tự ghi nhận khi người chơi bước vào map và tương thích save cũ.
  - Mở rộng [M] thành catalog có cấp độ/tier, trạng thái khám phá, danh sách waypoint và nút fast travel; travel bị chặn với map chưa khám phá, thiếu cấp hoặc đang trong boss lock.
  - Bản đồ hiển thị marker theo map hiện tại; expansion waypoint có thể dùng làm điểm đến, và layout/targets được điều chỉnh cho cảm ứng.
  - Đưa map modal lên trên panel chat để không che bản đồ khi mở.
- **File chính đã sửa / thêm:** `src/data/types.ts`, `src/systems/saveSystem.ts`, `src/game.ts`, `src/ui/WorldMapModal.ts`, `index.html`, `style.css`, `tests/featureTests.ts`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run typecheck`; `npm test` (**31/31**); mở app cục bộ và kiểm tra trực quan modal [M], trạng thái khóa/đã khám phá, marker, và bố cục cảm ứng.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Gateway chưa có map-instance IDs/visibility; fast travel ở multiplayer chưa được coi là instance-safe.
- **Gợi ý bước tiếp theo (Next Steps):** Thêm instance ID authoritative và lọc presence/visibility theo map trước khi bật map expansion trong Gateway.

### [2026-12-01 15:33] — GitHub Copilot — Boss, Safe-Zone Và Waypoint Theo Map
- **Commit / Branch:** `main` (worktree chứa các thay đổi chưa commit có từ trước; lát cắt này chưa commit riêng)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 4 map runtime
- **Đã làm (Done):**
  - Khai báo boss cho 4 map mở rộng, spawn boss theo cấp map và không hồi sinh boss đã hạ; các map dùng boss archetype/sprite đã có.
  - Áp dụng Town safe-zone theo cả metadata MapCatalog và vùng Town thực tế, tránh biến toàn bộ world cũ thành khu an toàn.
  - Thêm waypoint riêng cho map mở rộng, tương tác hồi phục, đặt điểm hồi sinh, hiển thị trạng thái đã kích hoạt và lưu unlock theo MapId.
- **File chính đã sửa / thêm:** `src/data/maps.ts`, `src/data/types.ts`, `src/game.ts`, `src/systems/combat.ts`, `src/systems/saveSystem.ts`, `src/world/interactables.ts`, `src/world/spawner.ts`, `tests/featureTests.ts`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run typecheck`; `npm test` (**31/31**). Ban đầu một test Co-op bắt được lỗi scope safe-zone bị áp dụng theo toàn map; đã đổi sang kiểm tra biome Town thực tế và chạy lại toàn bộ đạt.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Gateway vẫn chưa hỗ trợ map-instance visibility; các boss mới dùng archetype hiện hữu thay vì model/bộ kỹ năng độc quyền.
- **Gợi ý bước tiếp theo (Next Steps):** Xây dựng catalog [M] với map đã khám phá và fast travel, đồng thời giữ thao tác cảm ứng dễ dùng.

### [2026-12-01 15:25] — GitHub Copilot — Kết Nối Solo Portal Travel Và Runtime Content Theo Map
- **Commit / Branch:** `main` (working tree có sẵn thay đổi chưa commit; lát cắt này chưa commit riêng)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 4 map instances (single-player)
- **Đã làm (Done):**
  - Thêm cổng vào Đầm Lầy, Bãi Biển, Hang Băng và Núi Lửa từ vùng legacy tương ứng; portal expansion có đường quay lại map legacy.
  - Chuyển `WorldMap` đang chạy theo MapId, lưu MapId trong save, dựng màn chuyển bản đồ, giữ level gate/cảnh báo khuyến nghị và hỗ trợ hồi sinh tại entry waypoint expansion.
  - Khởi tạo camp quái theo dải cấp của map, tài nguyên mỏ và rương; lưu trạng thái rương tách theo map để không mất khi đổi khu.
  - Ẩn NPC/waypoint/lore/altar legacy khỏi instance mở rộng và vẽ portal theo tier màu.
- **File chính đã sửa / thêm:** `src/data/maps.ts`, `src/world/interactables.ts`, `src/world/spawner.ts`, `src/game.ts`, `src/data/types.ts`, `src/systems/saveSystem.ts`, `tests/featureTests.ts`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, `docs/ASSET_SOURCES.md`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run typecheck`; `npm test` (**30/30**), gồm portal level gate, vào/ra map instance, map loading, local enemy/mine/chest spawn và save MapId.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Gateway vẫn chỉ nhận 5 MapId legacy; chưa bật expansion travel cho multiplayer. Mỗi map chưa có boss encounter/waypoint activation riêng hoặc safe-zone enforcement đầy đủ.
- **Gợi ý bước tiếp theo (Next Steps):** Hoàn tất boss/waypoint/safe-zone trong runtime, sau đó làm catalog [M] và fast travel theo map đã khám phá.

### [2026-12-01 15:10] — GitHub Copilot — Lưu MapId Và Giữ Tương Thích Save Cũ
- **Commit / Branch:** `main` (working tree có sẵn thay đổi chưa commit; lát cắt này chưa commit riêng)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 4 save compatibility
- **Đã làm (Done):**
  - Bổ sung trường `mapId` tùy chọn cho save envelope và chỉ nhận map ID có trong catalog.
  - Save V2 luôn migrate về Town; Save V3 cũ chưa có mapId suy map theo tọa độ; mapId không hợp lệ được sửa về Town.
  - Khi lưu game, ghi map ID của vùng legacy hiện tại hoặc ID của map instance nếu có.
- **File chính đã sửa / thêm:** `src/data/types.ts`, `src/systems/saveSystem.ts`, `src/game.ts`, `tests/featureTests.ts`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run typecheck`; `npm test` (**29/29**), thêm kiểm tra migration Town, MapId không hợp lệ và suy vùng từ tọa độ Save V3 cũ.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Trường mapId hiện là nền tương thích; runtime travel sang map mới chưa được nối, không nên mở catalog map mới cho gameplay trước khi chuyển WorldMap/spawner đồng bộ.
- **Gợi ý bước tiếp theo (Next Steps):** Hoàn tất thay WorldMap theo MapId trong portal travel và bind runtime spawn/content theo map.

### [2026-12-01 15:00] — GitHub Copilot — Palette Riêng Và Renderer Cho Map Mở Rộng
- **Commit / Branch:** `main` (working tree có sẵn các thay đổi chưa commit; lát cắt này chưa commit riêng)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 4 procedural tilesets
- **Đã làm (Done):**
  - Thêm palette đã khôi phục/chưa khôi phục riêng cho Đầm Lầy, Bãi Biển, Hang Băng và Núi Lửa; atlas được tạo bởi pipeline pixel-art hiện có.
  - Cho phép tạo `WorldMap(mapId)` để tải layout mở rộng, dùng cùng renderer hiện tại nhưng atlas/palette riêng; giữ constructor không tham số và đường render thế giới cũ.
  - Bóc `TileKind` thành module dùng chung để layout generator và `WorldMap` không tạo import cycle.
- **File chính đã sửa / thêm:** `src/data/maps.ts`, `src/world/tileKind.ts`, `src/world/worldMap.ts`, `src/world/mapInstanceLayout.ts`, `src/graphics/pixelSprites.ts`, `src/graphics/tileRenderer.ts`, `tests/featureTests.ts`, `docs/ASSET_SOURCES.md`, `docs/PROGRESS.md`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run typecheck`; `npm test` (**29/29**), bao gồm tải layout vào `WorldMap` và xác nhận atlas palette riêng được renderer dùng.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** `PixTelOpenWorldGame` vẫn khởi tạo seamless world mặc định; chưa có travel/loading/fast travel, spawn/mỏ/rương trong runtime, hoặc lưu mapId. Map mới chưa mở cho người chơi.
- **Gợi ý bước tiếp theo (Next Steps):** Tích hợp MapId/save và quản lý runtime content trước khi bật chuyển map từ portal/UI.

### [2026-12-01 14:57] — GitHub Copilot — Tạo Terrain Map Mở Rộng Xác Định
- **Commit / Branch:** `main` (working tree có sẵn các thay đổi chưa commit; lát cắt này chưa commit riêng)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 4 procedural map layout
- **Đã làm (Done):**
  - Thêm generator thuần, xác định cho bốn layout 160×160: đầm lầy có kênh nước, bãi biển có bờ biển, hang băng có vách hang và núi lửa có hồ/kênh dung nham.
  - Tạo spawn point và dọn đường tới portal, waypoint, mỏ, rương; kiểm tra terrain từng map khác nhau và mọi điểm nội dung không nằm trên vật cản.
  - Giữ generator tách khỏi `WorldMap` liền mạch hiện tại để không đổi va chạm/rendering gameplay trước khi chuyển save/runtime có kiểm thử.
- **File chính đã sửa / thêm:** `src/world/mapInstanceLayout.ts`, `src/data/maps.ts`, `src/data/types.ts`, `tests/featureTests.ts`, `docs/ASSET_SOURCES.md`, `docs/DECISIONS.md`, `docs/PROGRESS.md`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run typecheck`; `npm test` (**29/29**), bao gồm deterministic layouts, terrain hazard theo map và đường tiếp cận POI.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Generator hiện là dữ liệu layout chưa được `WorldMap`/`TileRenderer` tiêu thụ; chưa có palette riêng, mob/chest/mine runtime hoặc portal/loading/UI cho các map này.
- **Gợi ý bước tiếp theo (Next Steps):** Thêm palette procedural riêng và nối layout vào renderer/map-state, sau đó mới bật portal/fast travel.

### [2026-12-01 14:47] — GitHub Copilot — Mở Rộng Catalog Metadata Map Phase 4
- **Commit / Branch:** `main` (working tree có sẵn các thay đổi chưa commit; lát cắt này chưa commit riêng)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 4 expansion map catalog
- **Đã làm (Done):**
  - Tách `MapId` khỏi `BiomeId` và thêm catalog dữ liệu Đầm Lầy, Bãi Biển, Hang Băng, Núi Lửa với kích thước, tileset key, biome, nhạc, cấp vào/khuyến nghị, tier, spawn density/dải cấp/quái, mỏ, rương, waypoint hồi sinh và portal.
  - Giữ nguyên registry runtime 5 vùng để không mở nhầm map chưa có layout; xuất catalog 9 map cùng 5 bảng drop scope cũ ra JSON.
  - Ghi nguồn asset hiện hữu và yêu cầu thay tileset tại `docs/ASSET_SOURCES.md`; cập nhật checklist và hướng dẫn người chơi.
- **File chính đã sửa / thêm:** `src/data/types.ts`, `src/data/maps.ts`, `scripts/exportMapDrops.ts`, `public/data/map-drops.json`, `tests/featureTests.ts`, `docs/ASSET_SOURCES.md`, `docs/DECISIONS.md`, `docs/PROGRESS.md`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run typecheck`, `npm test` (**28/28**), `npm run export:map-drops`; JSON parse hợp lệ với 9 map catalog và 5 drop scope hiện có.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Bốn map mới mới có metadata; tileset key chưa được nối vào renderer, không có map layout/spawn runtime hoặc boss riêng nên chưa thể vào chơi. Loot export vẫn chưa có bảng boss/rương/mỏ, điều kiện, quality weights, luck, pity hay server authority.
- **Gợi ý bước tiếp theo (Next Steps):** Tiếp tục lát cắt Phase 4 kế tiếp: map layout/renderer/loading/portal/fast travel; chỉ đưa map mới vào Gateway sau khi runtime instance sẵn sàng.

### [2026-12-01 14:32] — GitHub Copilot — Kiểm Chứng & Xuất Bảng Drop Theo Map
- **Commit / Branch:** `main` (working tree dựa trên `add7e96`, chưa commit)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 4 loot verification/export
- **Đã làm (Done):**
  - Thêm kiểm thử Monte Carlo 100.000 lượt cho bảng rơi Null Slime; mỗi xác suất được so với kỳ vọng bằng biên 6 độ lệch chuẩn.
  - Thêm lệnh `npm run export:map-drops`, tạo JSON ổn định từ dữ liệu drop map hiện có để dùng cho Wiki.
  - Xuất dữ liệu hiện tại gồm 5 map/biome và 23 bảng quái vào `public/data/map-drops.json`.
- **File chính đã sửa / thêm:** `tests/featureTests.ts`, `scripts/exportMapDrops.ts`, `package.json`, `public/data/map-drops.json`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm test` (**27/27**), `npm run typecheck`, `npm run build`, `npm run export:map-drops` pass; JSON parse hợp lệ (5 map, 23 bảng).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Mô phỏng kiểm tra xác suất phía client/test, không làm quyết định loot thành server-authoritative. Phase 4 vẫn thiếu map instance/map mới, boss/chest/mine drop tables, loot conditions/quality/pity, và gameplay migration theo map.
- **Gợi ý bước tiếp theo (Next Steps):** Hoàn tất các hạng mục Phase 4 còn thiếu trước Phase 3; chưa tạo preview tổng kết hoặc push khi các phase người dùng yêu cầu còn dang dở.

### [2026-12-01 14:36] — GitHub Copilot — Mở Rộng Metadata Map Registry
- **Commit / Branch:** `main` (working tree dựa trên `add7e96`, chưa commit)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 4 registry metadata
- **Đã làm (Done):**
  - Bổ sung spawn count, dải cấp quái, chest IDs và các waypoint hồi sinh vào metadata registry, suy ra từ dữ liệu camp/quái/waypoint hiện có.
  - Tăng test đảm bảo metadata đồng bộ với định nghĩa world data; cập nhật dữ liệu JSON đã xuất.
- **File chính đã sửa / thêm:** `src/data/maps.ts`, `tests/featureTests.ts`, `scripts/exportMapDrops.ts`, `public/data/map-drops.json`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm test` (**27/27**), `npm run typecheck`, `npm run export:map-drops` pass.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Đây chỉ làm registry mô tả dữ liệu hiện có tốt hơn; gameplay vẫn ở WorldMap 160×160 và chưa thêm map mới/instances hoặc loot server-authoritative.
- **Gợi ý bước tiếp theo (Next Steps):** Hoàn thiện runtime map instances và các nhóm nguồn loot còn thiếu; tiếp tục tuần tự Phase 4 → 3 → 5 → 7 → 6.

### [2026-12-01 14:43] — GitHub Copilot — Cho Phép Tương Tác Với Ô Chat
- **Commit / Branch:** `main` (working tree dựa trên `add7e96`, chưa commit)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 2 chat usability
- **Đã làm (Done):**
  - Tìm ra `#hud-layer` đặt `pointer-events: none`; khung chat không ghi đè nên click bị xuyên qua tới canvas.
  - Đặt `pointer-events: auto` và nâng `.game-chat` lên trên modal thường để tab, ô nhập và nút gửi nhận thao tác bình thường cả khi đang mở Túi Đồ.
- **File chính đã sửa / thêm:** `style.css`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** Trên browser đang mở: mở Túi Đồ, click tab chat, focus và nhập/xóa nội dung thành công trong khi modal vẫn mở; không gửi tin nhắn thử ra kênh công cộng. `npm run build` pass.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Cutscene toàn màn hình vẫn nằm trên chat; đây là chủ ý để không che nội dung phim.
- **Gợi ý bước tiếp theo (Next Steps):** Thử gửi tin nhắn thật sau khi chọn kênh phù hợp; kênh public cần tài khoản/server, Tổ Đội cần Co-op.

### [2026-12-01 14:37] — GitHub Copilot — Đưa MapRegistry Vào Bản Xuất JSON
- **Commit / Branch:** `main` (working tree dựa trên `add7e96`, chưa commit)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 4 map data export
- **Đã làm (Done):** Bản xuất `map-drops.json` nay kèm registry metadata cùng bảng enemy drops để Wiki có thể đọc định nghĩa map mà không cần tái tạo logic.
- **File chính đã sửa / thêm:** `scripts/exportMapDrops.ts`, `public/data/map-drops.json`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm test` (**27/27**), `npm run typecheck`, `npm run build:server`, `npm run build`, `npm run export:map-drops`, secret scan và `git diff --check` pass; JSON có 5 map metadata và 23 enemy tables.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Các map vẫn dùng cùng WorldMap 160×160; thay đổi này chỉ thêm dữ liệu xuất, chưa hoàn tất Phase 4.
- **Gợi ý bước tiếp theo (Next Steps):** Hoàn thiện Phase 4 runtime/drop authority trước khi chuyển sang Phase 3.

### [2026-12-01 14:29] — GitHub Copilot — Sửa Khả Năng Dùng Chat & Di Trú Save Bản Đồ
- **Commit / Branch:** `main` (working tree dựa trên `add7e96`, chưa commit)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 2 chat usability / Phase 4 legacy-save migration
- **Đã làm (Done):**
  - Sửa nguyên nhân chat bị ẩn: panel hiện khi gameplay đang chạy, hiển thị điều kiện rõ ràng cho Guest/offline và vẫn cho phép dùng kênh Tổ Đội khi đang ở phòng Co-op.
  - Không còn bỏ im lặng tin nhắn public khi Gateway chưa sẵn sàng; hiện thông báo và giữ nội dung nhập để thử lại. Kênh Bang Hội được báo rõ là chưa khả dụng.
  - Save phiên bản 2 được đưa về waypoint Town và respawn tại Town, giữ các dữ liệu tiến trình còn lại.
- **File chính đã sửa / thêm:** `src/ui/ChatPanel.ts`, `src/net/gameGatewayClient.ts`, `src/main.ts`, `src/systems/saveSystem.ts`, `tests/featureTests.ts`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm test` (**26/26**), `npm run typecheck`, `npm run build` pass; browser smoke test Guest xác nhận chat hiện trong game và khi gửi offline sẽ báo cần kết nối Gateway.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Chưa xác minh gửi chat public bằng tài khoản thật trong browser; Guest không thể dùng chat công cộng nếu chưa đăng nhập/chọn server. Còn warning GoTrue về nhiều client trong test harness, không làm test fail.
- **Gợi ý bước tiếp theo (Next Steps):** Hoàn tất các hạng mục Phase 4 còn thiếu (map instance mới, loot theo map), rồi triển khai Phase 3 → 5 → 7 → 6 trước khi tạo preview và push.

### [2026-12-01 14:19] — GitHub Copilot — Kích Hoạt Cổng Bản Đồ Phase 4
- **Commit / Branch:** `main` (working tree dựa trên `add7e96`, chưa commit)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 4 runtime portals and map-scoped drops
- **Đã làm (Done):**
  - Đặt portal tại các lối Town tương ứng với biome nguồn; thêm prompt tương tác `[F]`, chặn nếu chưa đạt cấp tối thiểu và cảnh báo cấp khuyến nghị khi chuyển tới map khó.
  - Khi dùng cổng, chuyển nhân vật tới waypoint đích, cập nhật camera/hiệu ứng, Gateway map presence và save ngay.
  - Tạo lookup drop theo `BiomeId` từ MapRegistry; combat truyền biome của quái, giữ tương thích cho chỗ gọi legacy.
  - Thêm kiểm thử vị trí/khả năng tương tác portal, gate cấp, chuyển map và ngăn rơi loot quái sai biome.
- **File chính đã sửa / thêm:** `src/data/maps.ts`, `src/world/interactables.ts`, `src/game.ts`, `src/data/lootTables.ts`, `src/systems/combat.ts`, `tests/featureTests.ts`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm test` (**25/25**), `npm run typecheck`, `npm run build` pass.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Đây là chuyển vùng trong WorldMap 160×160 hiện có, chưa phải map instance tải riêng; chưa thêm map mới hoặc drop độc quyền/pity và mô phỏng 100k lần. Save giữ tọa độ legacy nên chưa cần migrate schema.
- **Gợi ý bước tiếp theo (Next Steps):** Tách runtime thành map instance độc lập mà không phá quest, spawn, rendering và save cũ; sau khi hoàn tất Phase 4 mới tiếp tục Phase 3 theo thứ tự đã yêu cầu.

### [2026-12-01 13:57] — GitHub Copilot — Sửa Quyền Đọc Supabase Cho Backend
- **Commit / Branch:** `main` (working tree dựa trên `add7e96`, chưa commit)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 1 Supabase integration verification
- **Đã làm (Done):**
  - Xác nhận key mới là Supabase secret API key hợp lệ cho `service_role`; tìm ra backend role thiếu SQL `SELECT` grants dù RLS đã bypass.
  - Thêm migration giới hạn cấp `SELECT` trên profiles, saves, idempotency và settings cho `service_role`; không cấp quyền cho anon/authenticated. Bổ sung hai assertion pgTAP cho truy cập backend.
  - Áp migration lên Supabase thật, restart server local; xác nhận service role query được profiles (0 tài khoản hiện có), anon client bị từ chối, Auth endpoint hoạt động, `/healthz` trả `ok`, danh sách có 5 server và `/api/me` không token vẫn trả `401`.
- **File chính đã sửa / thêm:** `supabase/migrations/20261201080000_service_role_player_data_grants.sql`, `supabase/tests/rls.test.sql`, `DEV_LOG.md`; remote migration `20261201065855_service_role_player_data_grants`
- **Kiểm tra (Verified):** `npm test` (**23/23**), `npm run typecheck`, secret scan và `git diff --check` pass. REST test thật: service role đọc được profiles; anon không đọc được. Server đang chạy port `8787`, Vite `5174`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Chưa tạo tài khoản test để tránh đăng ký hộ bằng email không do người dùng cung cấp; chưa chạy pgTAP do máy thiếu Supabase CLI/Docker; Render chưa cấu hình. Không in key ra log.
- **Gợi ý bước tiếp theo (Next Steps):** Người dùng thử tạo tài khoản trong browser đang mở; nếu bật xác nhận email thì xác nhận email rồi đăng nhập, chọn server và Class.

### [2026-12-01 13:51] — GitHub Copilot — Kết Nối Supabase & Áp Dụng Migration
- **Commit / Branch:** `main` (working tree dựa trên `add7e96`, chưa commit)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 1 Supabase provisioning
- **Đã làm (Done):**
  - Kết nối project `PixTel Database` (`evdjkyqvohdisonvhfmv`) trạng thái healthy; áp dụng migration profile/cloud saves và migration social/moderation.
  - Xác nhận Supabase Auth endpoint hoạt động, cấu hình Email provider bật; backend local chạy tại port `8787`, Vite tại `5174`; `/healthz` trả `ok`, `/api/servers` trả đủ 5 server và `/api/me` không token trả `401`.
- **File chính đã sửa / thêm:** `DEV_LOG.md`; remote Supabase migrations `20261201065339_player_profiles_and_cloud_saves`, `20261201065343_gateway_social_moderation`
- **Kiểm tra (Verified):** Supabase project healthy; migration list xác nhận hai migration đã áp dụng; REST/Auth probes phản hồi. Không ghi lại hay in key ra output.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Query PostgREST bằng giá trị hiện tại của `SUPABASE_SERVICE_ROLE_KEY` bị áp role `anon` và không đọc được `profiles`; cần tự thay bằng service-role/secret key tại Supabase Project Settings → API Keys, rồi restart server. RLS SQL tests chưa chạy; Render chưa cấu hình. Không cấp quyền database cho anon để lách lỗi.
- **Gợi ý bước tiếp theo (Next Steps):** Cập nhật đúng server-only key trong `.env`, restart `npm run server`, kiểm tra truy vấn profile; sau đó thử đăng ký email và xác nhận luồng đăng nhập Gateway.

### [2026-12-01 13:26] — GitHub Copilot — Chọn 5 Server Trước Khi Vào Game
- **Commit / Branch:** `main` (working tree dựa trên `add7e96`, chưa commit)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 2 server selection/account entry
- **Đã làm (Done):**
  - Cấu hình 5 server tên riêng, mỗi server tối đa 50 người; API và Gateway tính online count, đánh dấu đầy và từ chối người chơi thứ 51.
  - Đổi nút Tổ Đội ở màn hình đầu thành Chọn Máy Chủ; đăng nhập xong chọn server/kết nối mới mở chọn Class. Với tài khoản đã đăng nhập, các đường vào chọn Class/tiếp tục save cũng bị chặn tới khi kết nối server thành công.
  - Danh sách server tự cập nhật online count mỗi 15 giây; bỏ nút Tổ Đội khỏi màn chọn Class, giữ nguyên xử lý room invite và các phần Co-op còn lại.
- **File chính đã sửa / thêm:** `server/serverConfig.ts`, `server/coopServer.ts`, `src/ui/HomeScreen.ts`, `src/ui/ClassSelect.ts`, `index.html`, `tests/featureTests.ts`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm test` (**23/23**, gồm kiểm tra API server list, online count, nhận đủ 50 và từ chối người thứ 51); `npm run typecheck`, `npm run build`, `npm run build:server`, secret scan và `git diff --check` pass. Browser smoke test xác nhận menu Chọn Máy Chủ và yêu cầu đăng nhập khi tài khoản chưa cấu hình. Chưa xác thực Supabase thật vì môi trường không có cấu hình dịch vụ.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Màn hình vẫn hỗ trợ Guest/offline; Guest không bị bắt buộc kết nối server. Danh sách capacity được kiểm tra lại phía Gateway để xử lý trường hợp server đầy sau khi tải danh sách.
- **Gợi ý bước tiếp theo (Next Steps):** Chạy thử đăng nhập Supabase thật trên cấu hình triển khai, xác nhận Gateway join và chọn Class; tiếp tục Phase 4 runtime sau khi nghiệm thu Phase 2.

### [2026-12-01 13:22] — GitHub Copilot — MapRegistry & Level Gates Phase 4 (khởi đầu)
- **Commit / Branch:** `main` (working tree dựa trên `add7e96`, chưa commit)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 4 map-data foundation
- **Đã làm (Done):**
  - Thêm `MAP_REGISTRY` cho 5 vùng hiện hữu, derive camp/enemy/boss/resource/waypoint từ cấu hình hiện tại; khai báo tileset/music key, vùng an toàn, min/recommended level, độ khó và portal destinations.
  - Thêm helper kiểm tra yêu cầu cấp/cảnh báo map khó, kiểm thử graph tham chiếu và dùng registry để whitelist map IDs trên Gateway.
- **File chính đã sửa / thêm:** `src/data/maps.ts`, `server/coopServer.ts`, `tests/featureTests.ts`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm test` (**23/23**), `npm run typecheck`, `npm run build`, `npm run build:server`, `node scripts/check-secrets.mjs` và `git diff --check` đều pass.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Đây chỉ là metadata scaffold. World runtime vẫn là một bản đồ 160×160 liền mạch; chưa có map instances, portal interaction/loading, map mới, loot theo map hoặc migration save.
- **Gợi ý bước tiếp theo (Next Steps):** Tiếp tục Phase 4 với runtime map transition/instance, map mới, drop registry và save migration; chưa chuyển sang Phase 3.

### [2026-12-01 13:19] — GitHub Copilot — Bạn bè, Chặn & Kiểm duyệt Chat Phase 2
- **Commit / Branch:** `main` (working tree dựa trên `add7e96`, chưa commit)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 2 social/moderation
- **Đã làm (Done):**
  - Thêm migration Supabase cho quan hệ bạn bè/chặn, báo cáo và mute có hạn; mọi bảng bật RLS và client không được đọc trực tiếp.
  - Thêm API xã hội xác thực, trạng thái bạn bè online, lệnh chat quản lý danh sách, server-side lọc chat khi một trong hai bên chặn nhau, report rate-limit 5 lần/giờ và endpoint admin mute dùng `MAINTENANCE_TOKEN`.
  - Chat Tổ Đội qua dedicated WebSocket được server sanitize, gắn tên thành viên room và rate-limit; thêm test social, chặn whisper, mute, party chat, Gateway handshake/reconnect/race.
- **File chính đã sửa / thêm:** `server/playerDataRepository.ts`, `server/coopServer.ts`, `src/net/gameGatewayClient.ts`, `src/ui/ChatPanel.ts`, `supabase/migrations/20261201070000_gateway_social_moderation.sql`, `supabase/tests/rls.test.sql`, `tests/featureTests.ts`, `README.md`, `docs/DEPLOYMENT.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm test` (**22/22**) và `npm run typecheck` pass. RLS SQL đã bổ sung assertion nhưng chưa chạy được do môi trường chưa có Supabase CLI/Docker.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Guild chat tích hợp ở Phase 3; migration mới cần được chạy trên project Supabase trước khi phát hành. Chưa cấu hình hoặc deploy dịch vụ thật.
- **Gợi ý bước tiếp theo (Next Steps):** Chạy migration/RLS test trên Supabase local/remote, sau đó tiếp tục Guild chat khi triển khai Phase 3 theo thứ tự.

### [2026-12-01 13:13] — GitHub Copilot — Gateway công cộng & Chat Phase 2 (đang triển khai)
- **Commit / Branch:** `main` (working tree dựa trên `add7e96`, chưa commit)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 2 Gateway/Chat foundation
- **Đã làm (Done):**
  - Thêm danh sách shard Aethel-1/2/3 và handshake Gateway versioned, xác thực Supabase token, giới hạn map theo biome hiện có, presence được ràng buộc với danh tính tài khoản và tách theo map.
  - Thêm chat Thế Giới/Khu Vực/Thì Thầm, lọc độ dài/ký tự/từ cấm, giới hạn tốc độ, whisper `/w`/`/r`, lịch sử chat giới hạn và giao diện năm tab; chọn tên người gửi để mở whisper.
  - Bảo vệ kết nối đồng thời bằng reservation tài khoản/sức chứa; thêm kiểm thử handshake, auth, presence isolation, sanitization, whisper và reconnect khi máy chủ khởi động lại.
- **File chính đã sửa / thêm:** `server/coopServer.ts`, `server/serverConfig.ts`, `src/net/protocol.ts`, `src/net/gameGatewayClient.ts`, `src/game.ts`, `src/ui/ChatPanel.ts`, `src/ui/HomeScreen.ts`, `src/main.ts`, `src/net/coopClient.ts`, `index.html`, `style.css`, `tests/featureTests.ts`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm test` (**22/22**), `npm run typecheck`, `npm run build`, `npm run build:server`, `git diff --check` đều pass.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Phase 2 chưa hoàn tất: bạn bè, chặn/báo cáo/kiểm duyệt bền vững; Party chat hiện dùng relay phòng Co-op, Guild chat chờ Phase 3. Chưa triển khai hoặc kiểm thử trên Render/Supabase thật.
- **Gợi ý bước tiếp theo (Next Steps):** Hoàn thiện social/moderation và nghiệm thu Phase 2 trước khi chuyển Phase 4 theo thứ tự đã thống nhất.

### [2026-12-01 12:56 UTC] — GitHub Copilot — Supabase Auth, Cloud Save & Hạ Tầng Phase 1
- **Commit / Branch:** `main` (working tree dựa trên `add7e96`, chưa commit)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Phase 1 account/cloud-save foundation
- **Đã làm (Done):**
  - Chuyển xác thực sang Supabase Auth email, tạo profile username duy nhất, giữ Guest/offline và hỗ trợ import save local; server kiểm tra access token và lưu save qua repository adapter/Supabase RPC.
  - Thêm migration, RLS, seed và kiểm thử RLS; save versioning/idempotency, giới hạn 64 KB, V2→V3, autosave cloud và retry/reconnect.
  - Thêm Render Blueprint, GitHub Pages variables, keepalive/cleanup, server deploy, backup mã hóa age, secret scanner và hướng dẫn setup/restore tiếng Việt.
  - Giới hạn server ở 25 phòng × 4 người, payload 64 KB, V8 heap 384 MB; kiểm tra health/status endpoint chạy được khi không cấu hình Supabase.
- **File chính đã sửa / thêm:** `server/coopServer.ts`, `server/playerDataRepository.ts`, `src/net/accountClient.ts`, `src/net/cloudSaveClient.ts`, `src/net/coopClient.ts`, `src/net/protocol.ts`, `src/systems/saveSystem.ts`, `src/ui/HomeScreen.ts`, `src/data/types.ts`, `supabase/`, `.github/workflows/`, `render.yaml`, `.env.example`, `docs/DEPLOYMENT.md`, `scripts/restore.md`, `scripts/check-secrets.mjs`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm test` (**22/22**), `npm run typecheck`, `npm run build`, `npm run build:server`, `node scripts/check-secrets.mjs` và `git diff --check` đều pass; smoke test `/healthz` và `/status` trả HTTP 200.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Supabase CLI/Docker không có sẵn nên migration/RLS chưa được chạy local; chưa cấu hình credentials hoặc deploy lên Supabase/Render. Cần tạo project và secrets theo `docs/DEPLOYMENT.md`. `JWT_SECRET` hiện được giữ trong mẫu cấu hình nhưng chưa dùng vì Supabase Auth quản lý token.
- **Gợi ý bước tiếp theo (Next Steps):** Cấu hình Supabase và Render, chạy migration/RLS tests, điền GitHub Variables/Secrets, sau đó nghiệm thu đăng ký, import/cloud save, reconnect và thử restore backup. Dừng tại Phase 1, chờ duyệt trước phase kế.
### [2026-12-01 08:45 UTC] — GitHub Copilot — Nhịp Chiến Đấu & Khắc Chế Spam LMB
- **Commit / Branch:** `main` (Combat Rhythm update)
- **Giai đoạn / Version:** `PIXTEL v3.8` — Combat Rhythm & Counterplay
- **Đã làm (Done):**
  - Thêm pressure counter có telegraph cho nhóm tinh anh/Boss; người chơi có thể né bằng Dash hoặc ngắt bằng Tụ Lực, `[E]` và phản ứng nguyên tố, sau đó khai thác weakpoint.
  - Phân loại đòn `light` / `heavy` / `skill` cho guard, poise và đồng bộ Co-op; LMB thường không còn hoàn Stamina mỗi hit, chỉ finisher có hồi, Tụ Lực cần thêm Stamina.
  - Làm rõ nguyên tố bắt buộc cho Trụ Eraser Phase 3 và thêm hành vi Void Gatekeeper cường hóa đồng minh; giữ nguyên schema items/enemies/save.
- **File chính đã sửa / thêm:** `src/systems/combat.ts`, `src/world/entities.ts`, `src/net/protocol.ts`, `src/game.ts`, `src/ui/HUD.ts`, `tests/featureTests.ts`, `.brain/*`
- **Kiểm tra (Verified):** `npm run typecheck`; `npm test` (**23/23**); `npm run build` (chunk lớn nhất `367.99 kB`, không có cảnh báo); `git diff --check`; gameplay Playwright trên canvas `480×270`: LMB đủ nhịp kích hoạt telegraph, counter trúng gây sát thương, Dash canh nhịp né và hoàn Stamina, Tụ Lực/[E] ngắt counter, `[Q]` gây sát thương theo tick; console không lỗi/cảnh báo.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Gameplay kiểm tra trực tiếp trên Prism Knight ở local; profile counter và đồng bộ cần được cân bằng thêm khi co-op nhiều người / các Class khác.
- **Gợi ý bước tiếp theo (Next Steps):** Playtest co-op nhiều máy, rà soát mức áp lực từng profile và cân bằng phần thưởng theo cấp/trang bị.
### [2026-12-01 01:35 UTC] — GitHub Copilot — Tối Ưu Bundle & Làm Sạch Project Brain
- **Commit / Branch:** `main` (bản cập nhật hiện tại)
- **Giai đoạn / Version:** `PIXTEL v3.7` — Production Bundle & Project Brain Maintenance
- **Đã làm (Done):**
  - Chuyển các modal ít dùng sang `import()` theo nhu cầu, tách dữ liệu hướng dẫn tân thủ khỏi module UI để không kéo TutorialModal vào bundle khởi động.
  - Chia chunk eager theo miền dữ liệu/đồ họa/hệ thống/VFX/thế giới/âm thanh/vendor; sửa cạnh chunk đồ họa–VFX, chunk JS lớn nhất còn `367.99 kB` (`143.04 kB` gzip), không còn cảnh báo kích thước hoặc vòng chunk.
  - Sửa đủ 25 lỗi Project Brain: bổ sung mô tả/liên kết cho node mồ côi, thay cạnh trỏ `proj_pixtel` không tồn tại bằng liên kết preview hợp lệ, compact bản ghi trùng; lint hiện sạch.
- **File chính đã sửa / thêm:** `vite.config.ts`, `src/main.ts`, `src/data/tutorialSteps.ts`, `src/game.ts`, `src/ui/HUD.ts`, `src/ui/TutorialModal.ts`, `tests/featureTests.ts`, `DEV_LOG.md`, `.brain/*`
- **Kiểm tra (Verified):** `npm run build` (TypeScript + Vite, không còn warning bundle/chunk cycle), `npm test` (**22/22**), `git diff --check`, Project Brain lint sạch; Playwright mở production preview, thử tải đủ 10 modal động và không có lỗi console.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có; logic gameplay, kích thước canvas 480×270 và làm nét pixel không đổi.
- **Gợi ý bước tiếp theo (Next Steps):** Theo dõi dung lượng các chunk khi thêm nội dung lớn và giữ node graph sạch qua `brain lint`.

### [2026-12-01 01:09 UTC] — GitHub Copilot — Thử Thách Hậu Kỳ, Biên Niên Sử & Cứu Đồng Đội
- **Commit / Branch:** `main`
- **Giai đoạn / Version:** `PIXTEL v3.7` — Solo Trials, Chronicle, Cosmetics & Co-op Revive
- **Đã làm (Done):**
  - Thêm shrine challenge giới hạn thời gian cho sống sót không trúng đòn, tiêu diệt quái, phản ứng nguyên tố và đấu Boss hậu kỳ; thất bại không làm mất vật phẩm, thưởng hoàn thành một lần.
  - Bổ sung micro-goal HUD, mục Biên Niên Sử vui nhộn, danh hiệu/hào quang, shrine pixel vẽ bằng hình chữ nhật nguyên tọa độ và dữ liệu progression tùy chọn đã sanitize để tương thích save cũ.
  - Thêm trạng thái downed/revive co-op: 20 giây chờ cứu, phạm vi 42px được host xác thực, hồi 35% HP, cooldown 60 giây; snapshots/HUD hiển thị người chơi đang gục và packet revive chỉ được nhận từ host.
  - Ghi nhận mốc Biên Niên Sử khi đồng đội mở Trụ Sắc Màu trong co-op; xác nhận bằng `npm test` (22/22), `npm run build` và `git diff --check`.
- **File chính đã sửa / thêm:** `src/data/progression.ts`, `src/data/types.ts`, `src/systems/saveSystem.ts`, `src/world/interactables.ts`, `src/world/entities.ts`, `src/net/protocol.ts`, `src/game.ts`, `src/ui/HUD.ts`, `src/ui/QuestJournalModal.ts`, `index.html`, `style.css`, `tests/featureTests.ts`, `.brain/*`
- **Kiểm tra (Verified):** `npm test` (**22/22**), `npm run build` (TypeScript + Vite), `git diff --check`; Playwright mở game Guest, vào gameplay, kiểm tra HUD mới, mở tab Hành Trình/Biên Niên Sử và xác nhận console không có lỗi.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Các shrine challenge hiện dùng kill/reaction thật của thế giới, chỉ cho bắt đầu ở Chơi Đơn; thử thách Boss hậu kỳ mở khi đã đánh bại 4 Boss và kích hoạt ít nhất 8 Trụ. Co-op revive đã test qua Dedicated WebSocket cục bộ; cần playtest thêm với người chơi/độ trễ thực tế.
- **Gợi ý bước tiếp theo (Next Steps):** Cân bằng thời lượng/thưởng challenge theo playtest và kiểm tra cứu đồng đội trên nhiều thiết bị/mạng yếu.

### [2026-12-01 00:47 UTC] — GitHub Copilot — Bảo Vệ Save Guest, Chuẩn Hóa Dữ Liệu & Điều Hướng Co-op
- **Commit / Branch:** `main` (bản cập nhật hiện tại)
- **Giai đoạn / Version:** `PIXTEL v3.6` — Session-Only Guest Save, Save Sanitization & Co-op Navigation
- **Đã làm (Done):**
  - Chuyển save và hidden unlocks Guest sang `sessionStorage`/RAM, ngừng đọc/ghi legacy Guest save trong `localStorage`; giữ riêng namespace account và hỗ trợ di trú save tài khoản cũ không phá hủy.
  - Thêm `sanitizeSaveData()` để kiểm tra cấu trúc và kẹp chỉ số, vật phẩm, trang bị, quest, stats, kho đồ, tỉ lệ mở khóa trước khi game tiêu thụ dữ liệu.
  - Chuẩn hóa username thành 3–20 ký tự; hiện trạng thái Guest/tài khoản trên HUD và khóa nút lưu vĩnh viễn khi chơi Guest.
  - Thêm ping tổ đội bằng `[T]` và chỉ báo mũi tên trong danh sách nhóm khi đồng đội ngoài vùng nhìn.
- **File chính đã sửa / thêm:** `src/systems/saveSystem.ts`, `server/accountAuth.ts`, `src/ui/HomeScreen.ts`, `src/ui/HUD.ts`, `src/ui/CoopModal.ts`, `src/game.ts`, `index.html`, `style.css`, `tests/featureTests.ts`, `.brain/*`
- **Kiểm tra (Verified):** `npm run typecheck`, `npm test` (**21/21**), `npm run build`, `git diff --check`; Chrome headless tải trang local và tìm thấy account form/session badge.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Các hạng mục nền 2–4 (HUD/FTUE, 9 hệ/paper-doll/VFX, `dt` clamp/object pools) đã có sẵn và được giữ nguyên. Các yêu cầu mở rộng shrine/trial, nhật ký dí dỏm, revive/downed, cosmetic và hậu game chưa được triển khai trong bản cập nhật này.
- **Gợi ý bước tiếp theo (Next Steps):** Thiết kế một vòng shrine challenge giới hạn thời gian; sau đó bổ sung trạng thái downed/revive có đồng bộ mạng và phần thưởng hậu game/cosmetic.

### [2026-11-29 14:42 UTC] — GitHub Copilot — Dẫn Đường Nhiệm Vụ, Tăng Độ Khó & Cân Bằng Co-op
- **Commit / Branch:** `main` (dựa trên `de817bc`)
- **Giai đoạn / Version:** `PIXTEL v3.5` — Guided Main Quests, Regional Challenge & Fair Co-op Damage
- **Đã làm (Done):**
  - Tự nhận nhiệm vụ cốt truyện đầu tiên khi bắt đầu game/tiếp tục save cũ; sau khi trả nhiệm vụ chính, tự nhận nhiệm vụ kế tiếp.
  - Thêm la bàn mục tiêu trên HUD: tên đích, hướng, khoảng cách; mục tiêu hoàn thành dẫn về NPC để trả thưởng, nhấn la bàn mở bản đồ.
  - Tăng dần HP/ATK/DEF/Giáp Trắng quái theo biome và thêm hệ số riêng cho Boss; sát thương người chơi vượt cấp quái giảm dần đến mức sàn.
  - Host Co-op xác minh ID người gửi, dùng cấp từ snapshot của đúng người chơi thay vì tin cấp trong packet; bổ sung kiểm thử WebSocket hai cấp người đánh thực tế.
- **File chính đã sửa / thêm:** `src/game.ts`, `src/systems/questSystem.ts`, `src/systems/combat.ts`, `src/world/spawner.ts`, `src/net/protocol.ts`, `src/ui/HUD.ts`, `src/ui/DialogueModal.ts`, `index.html`, `style.css`, `tests/featureTests.ts`, `.brain/*`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run typecheck`, `npm test` (**21/21**), `npm run build`, `git diff --check`; Playwright gameplay: tạo nhân vật mới, xác nhận quest đầu tự active/la bàn hiện mục tiêu, hạ 5 Slime qua combat runtime, trả quest trong hội thoại và xác nhận quest kế tiếp tự active/được dẫn tới Bia Ký.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có. Build thành công nhưng vẫn hiện cảnh báo bundle JavaScript lớn hơn `500 kB`.
- **Gợi ý bước tiếp theo (Next Steps):** Thử nghiệm co-op nhiều người ở các cấp khác nhau và điều chỉnh HP/ATK Boss theo thời gian hạ thực tế.

### [2026-11-29 14:17 UTC] — GitHub Copilot — Tài Khoản Riêng Tư, Bước Chân Êm Hơn & Lò Rèn Vận Mệnh RNG
- **Commit / Branch:** `main` (working tree; chưa commit)
- **Giai đoạn / Version:** `PIXTEL v3.4` — Player Accounts, Footstep Polish & Randomized Forge
- **Đã làm (Done):**
  - Tạo API đăng ký/đăng nhập/khôi phục/thu hồi phiên trên Co-op server; username duy nhất không phân biệt hoa/thường, hash `scrypt`+salt, token 256-bit hết hạn 12 giờ, giới hạn thử, CORS allowlist và từ chối HTTP không an toàn ngoài loopback.
  - Thêm form tài khoản tại title screen; chỉ lưu token phiên trong `sessionStorage`, namespace Save/mở khóa bí mật theo account và giữ nguyên chế độ Khách.
  - Giảm độ lớn, tần suất và dải noise của bước chân local lẫn âm thanh bước chân không gian Co-op.
  - Thêm lò rèn RNG hiến tế 3 trang bị + `150G`, hiển thị odds, bảo vệ đồ drop-only/ẩn/theo mùa và sinh phần thưởng từ pool trang bị hợp lệ.
- **File chính đã sửa / thêm:** `server/accountAuth.ts`, `server/coopServer.ts`, `src/net/accountClient.ts`, `src/systems/saveSystem.ts`, `src/ui/HomeScreen.ts`, `index.html`, `style.css`, `vite.config.ts`, `.gitignore`, `src/audio/chiptuneSynth.ts`, `src/systems/forgeSystem.ts`, `src/ui/ForgeModal.ts`, `tests/featureTests.ts`, `DEV_LOG.md`, `.brain/*`
- **Kiểm tra (Verified):** `npm run typecheck`, `npm test` (**20/20**), `npm run build`, TypeScript kiểm tra server riêng và `git diff --check` đều đạt.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Chạy `npm run server` cùng `npm run dev` để dùng API cục bộ (Vite proxy `/api`). GitHub Pages không cung cấp backend tài khoản; production cần deploy Co-op server qua TLS reverse proxy tin cậy, đặt `PIXTEL_TRUST_PROXY=1`, `PIXTEL_ACCOUNT_STORE`, `PIXTEL_ALLOWED_ORIGINS` và build frontend với `VITE_ACCOUNT_API_URL=https://<account-api-origin>`. Save account chỉ namespace riêng trên trình duyệt, chưa đồng bộ cloud; Save Khách cũ vẫn nguyên trạng và không tự nhập vào account.
- **Gợi ý bước tiếp theo (Next Steps):** Cấu hình/deploy API HTTPS cho môi trường production rồi kiểm thử tạo tài khoản và khôi phục phiên từ GitHub Pages.

### [2026-11-26 16:08 UTC] — chu0n6-iot (Antigravity) — Xây Dựng & Tích Hợp Hệ Thống SFX Lai Retro 16-Bit JRPG (Mobile · Co-op Không Gian 2D · Offline PWA)
- **Commit / Branch:** `main`
- **Giai đoạn / Version:** `PIXTEL v3.3` — Hybrid Retro 16-Bit JRPG SFX Engine & Pipeline
- **Đã làm (Done):**
  - **Giai đoạn 1 — Pipeline xử lý & chuẩn hóa âm thanh (`scripts/convert_sfx.py`, `raw_sfx/README.md`, `public/sfx/*`):**
    - Viết `scripts/convert_sfx.py` hỗ trợ cả `ffmpeg` và `pydub`, chuẩn hóa mọi file `.wav/.ogg/.mp3` trong `raw_sfx/` về đúng chuẩn Retro 16-bit (`22050 Hz`, `Mono`, `-3.00 dBFS`) và xuất đồng thời 2 định dạng `64kbps` `.ogg` (`105.8 KB` cho Chrome/Android) & `.mp3` (`57.6 KB` cho Safari iOS PWA) cùng `public/sfx/manifest.json` (tích hợp `--seed-cc0` tự tổng hợp 16 clip gốc CC0 sạch bản quyền).
  - **Giai đoạn 2 — Nâng cấp bộ máy âm thanh lai (`src/audio/chiptuneSynth.ts`):**
    - **Procedural Chiptune (`0 KB`, độ trễ `0 ms`):** Tổng hợp trực tiếp đòn thường/combo, tụ lực Just-Charge, 41 kỹ năng vũ khí `[E]`, tuyệt kỹ `[Q]` riêng cho 4 Class, đầy đủ 9 nguyên tố (`fire`, `ice`, `nature`, `volt`, `prism`, `void`, `chroma`, `wind`, `quake`) & 28+1 phản ứng nguyên tố, giọng nói máy chữ tần số riêng cho từng NPC (`Elian`, `Kael`, `Mira`) / Boss / Class, cùng hiệu ứng Lò Rèn, Xúc Xắc Đổi Mệnh, Khảm Sắc Tố & kiểm tra túi đồ.
    - **Hybrid `AudioBuffer` Loader & Tối ưu Mobile:** Nạp bất đồng bộ 16 clip `/sfx/*` (bước chân 5 quần xã + lội nước, 4 tiếng gầm Boss, mở rương, thắp trụ, đào/vỡ mỏ, búa đe lò rèn, tín hiệu Co-op), tự động fallback sang Web Audio API nếu file chưa nạp hoặc lỗi mạng, tự thử chéo `.ogg` ↔ `.mp3`, tự mở khóa/resume `AudioContext` trên iOS/Android, giới hạn đa âm (`14` mobile / `24` desktop) và tái sử dụng bộ đệm nhiễu LFSR 15-bit không tạo rác bộ nhớ.
    - **Co-op 2D Spatial Audio & Lưu cấu hình:** Hiện thực `computeSpatialParams` & `playSpatialSfx` (suy giảm âm lượng theo khoảng cách, lọc thông thấp không khí & `StereoPannerNode` trái/phải) và lưu trạng thái tắt tiếng / âm lượng vào `localStorage` (`pixtel_audio_settings_v1`).
  - **Giai đoạn 3 — Tích hợp toàn diện Gameplay, Thế giới mở, UI, Co-op & Offline PWA:**
    - Gắn SFX chiến đấu Class, 9 nguyên tố/phản ứng, tiếng gầm chuyển Phase 1/2/3 theo từng Boss & cảnh báo đòn Boss trong `src/systems/combat.ts`.
    - Gắn tiếng bước chân theo quần xã & mép nước, giải mã Bia Ký, dùng dược phẩm và phát tín hiệu Co-op trong `src/game.ts`.
    - Gắn hiệu ứng chạy chữ kèm tiếng bíp giọng riêng trong `src/ui/DialogueModal.ts` & `src/ui/CutsceneModal.ts`, tiếng búa rèn/đổi mệnh/khảm sắc trong `src/ui/ForgeModal.ts`, tiếng xem trang bị theo độ hiếm trong `src/ui/InventoryModal.ts` & `src/ui/ItemReviewTooltip.ts`, đồng bộ nút `SFX`/`MUTE` trên `src/ui/HUD.ts` và thêm thanh trượt Âm lượng SFX `0–100%` trong menu `[ESC]` (`index.html`, `src/main.ts`, `style.css`).
    - Tự động phát âm thanh không gian 2D khi nhận gói tin đồng đội trong `src/net/coopClient.ts` (`src/net/protocol.ts`) và cập nhật `public/sw.js` (`pixtel-pwa-v3.3-sfx`) để pre-cache & phục vụ offline toàn bộ file `.ogg/.mp3`.
- **File chính đã sửa / thêm:** `scripts/convert_sfx.py`, `raw_sfx/README.md`, `public/sfx/*` (`16 .ogg` + `16 .mp3` + `manifest.json`), `public/sw.js`, `src/audio/chiptuneSynth.ts`, `src/systems/combat.ts`, `src/game.ts`, `src/net/protocol.ts`, `src/net/coopClient.ts`, `src/ui/DialogueModal.ts`, `src/ui/CutsceneModal.ts`, `src/ui/ForgeModal.ts`, `src/ui/InventoryModal.ts`, `src/ui/ItemReviewTooltip.ts`, `src/ui/HUD.ts`, `index.html`, `src/main.ts`, `style.css`, `package.json`, `.gitignore`, `tests/featureTests.ts`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run typecheck` (`0` lỗi), `npm test` (**20/20** feature suites PASS sạch — bổ sung **Suite 20** kiểm thử chuẩn hóa `22050 Hz`/`-3 dBFS`, `ChiptuneSynth` procedural + fallback, tần số giọng NPC, Co-op Spatial Audio qua WebSocket thật & PWA `sw.js`), `npm run build` (`vite build` sạch, xuất đầy đủ `dist/sfx/`).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có breaking change; để thêm/thay thế gói âm thanh CC0 tùy chỉnh, chỉ cần chép `.wav/.ogg/.mp3` vào `raw_sfx/` và chạy `npm run sfx` (`python3 scripts/convert_sfx.py`).
- **Gợi ý bước tiếp theo (Next Steps):** Có thể mở rộng thêm nhạc nền BGM Chiptune 16-bit chuyển tiếp mượt theo từng Quần xã & Boss Arena.

### [2026-11-26 15:25 UTC] — chu0n6-iot (Antigravity Multi-Agent: `qa_playtester` + `ui_ux_dev`) — Đại Tu Bố Cục HUD `0 px²` Chồng Chéo, Độ Tương Phản 16-Bit, `[F11]` / `[V]`, Bộ Lọc Tên Sạch & Luồng FTUE Tân Thủ
- **Commit / Branch:** `main`
- **Giai đoạn / Version:** `PIXTEL v3.2.6` — QA Playtester ↔ Dev UI/UX & FTUE Overhaul
- **Đã làm (Done):**
  - **Tách lớp hiển thị HUD & Toast (`0 px²` chồng chéo trung tâm):** Bọc `.hud-top-left`, `#hud-party-box` và `#hud-tutorial-banner` vào cột trái `.hud-left-stack` (`width: 282px`); quy hoạch `#toast-stack` mảnh sát mép trên (`top: 6px`, tối đa `2` toast, tự gộp trùng, tự ẩn `2.5s`); đồng bộ `currentBiome` ngay trong `onPlayerDefeated()`, `fastTravelTo()`, `teleportToCoopPeer()` để dập tắt hoàn toàn lỗi bắn kép toast hồi sinh + toast vùng; thu gọn `#interact-prompt` (`bottom: 86px`) và `.class-select-box` vừa khít màn `1366×640`.
  - **Nâng cấp độ tương phản & nhãn thế giới:** `.hud-meta-row` lên `13px weight 600` có nền tối mờ & bóng pixel `1px` (`15.9:1`); đổi `"Bia 0/8"` dễ nhầm thành **`"Bia Ký 0/8"`**; đóng pill cảnh báo đỏ **`✊ TAY KHÔNG`**; bổ sung glyph `[` `]` vào `pixelfx/core/font.js` và vẽ biển hiệu có viền sáng (`STARTER STASH [F]`, `GACHA ALTAR [F]`, `CLASS ALTAR [F]`).
  - **Thanh phím tắt đáy (`#hud-bottom-bar`):** Mở rộng ô `58×56px` (icon `32×32px`), thêm nền đặc `#0b0a16` cho `.key-cap` xóa sạch lỗi lộ pixel nắm đấm thành `LMB...`; đổi `SPC` → **`SPACE`**, `🗝0` → **`0 CHÌA`**; ô `[E]` khi tay không hiện rõ ổ khóa đỏ + chữ **`CẦN VK`**.
  - **Toàn màn hình (`⛶ F11`), Thu gọn HUD chiến đấu (`👁 HUD [V]`) & Toolbar 2 hàng chuẩn:** Chia `.hud-toolbar` thành đúng **2 hàng phẳng phiu** (6 nút Thao tác chính + 6 nút Hiển thị/Hệ thống, xóa hàng 3 lẻ); bắt phím `F11` đồng bộ `fullscreenchange` và phím `V` bật/tắt `body.hud-compact`.
  - **Bộ lọc tên sạch (`src/utils/playerName.ts`):** Chuẩn hóa tên mặc định **`"Lữ Khách"`**, lọc từ nhạy cảm Anh/Việt & leetspeak, tự động quét dọn `localStorage` (`pixtel_last_player_name`, `pixtel_coop_nickname_v1`) và file Save cũ có tên xấu (như `"nigge"`).
  - **Luồng FTUE Tân Thủ không kẹt Bước 5/6 `[E]`:** Giữ nguyên contract `resetStarterKit()` & 6 bước Tutorial; đặt sẵn Vũ Khí Khởi Đầu đúng Class vào `STARTER STASH [F]` trong `startNewGame()` (tự đổi theo Class nếu đổi ở Đài Đổi Class trước khi rút), thêm nút **`⚡ LẤY & TRANG BỊ NGAY`** trong `StorageChestModal.ts` và hướng dẫn động trên `#hud-tutorial-banner`.
  - Xuất bản báo cáo trực quan Trước/Sau vào `preview for devs/2026-11-26-v3.2.6-hud-ux-ftue-qa-overhaul-preview.md`.
- **File chính đã sửa / thêm:** `src/utils/playerName.ts`, `index.html`, `style.css`, `src/game.ts`, `src/main.ts`, `src/ui/HUD.ts`, `src/ui/HomeScreen.ts`, `src/ui/ClassSelect.ts`, `src/ui/StorageChestModal.ts`, `src/ui/TutorialModal.ts`, `src/ui/CoopModal.ts`, `src/ui/DialogueModal.ts`, `src/ui/CutsceneModal.ts`, `src/net/coopClient.ts`, `src/data/cutscenes.ts`, `src/world/interactables.ts`, `src/vfx/pixelfx/core/font.js`, `tests/featureTests.ts`, `preview for devs/*`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run typecheck` (`0` lỗi), `npm test` (**19/19** feature suites pass, thêm Suite 19), `npm run build` (`vite build` sạch), và kiểm thử nghiệm thu tự động Vòng 2 của `qa_playtester` bằng Playwright trên `1366×640`, `1280×680`, `1280×720` (**`0 px²` overlap, `0` console/page errors**).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có breaking change; dữ liệu Save và `localStorage` cũ hoàn toàn tương thích và tự động được làm sạch tên nếu chứa từ ngữ nhạy cảm.
- **Gợi ý bước tiếp theo (Next Steps):** Kiểm thử thực tế Co-op & Mobile trên bản GitHub Pages mới nhất.

### [2026-11-26 07:35 UTC] — GitHub Copilot — Hợp nhất `main` mới nhất và xử lý xung đột
- **Commit / Branch:** Merge `origin/main` vào `feat/vietnamese-pixel-game-font`
- **Giai đoạn / Version:** `PIXTEL v3.2` — Merge & Paper-Doll Visuals
- **Đã làm (Done):**
  - Hợp nhất các cập nhật mới nhất từ `main`, giữ lại lịch sử và các mục nhật ký của cả hai nhánh.
  - Kết hợp animation/weapon/gear mới của `main` với ánh xạ hình dáng trang bị, palette và dư ảnh dash; giữ đúng aim hướng ngược của clone khi tấn công.
- **File chính đã sửa / thêm:** `DEV_LOG.md`, `.brain/`, `src/game.ts`, `src/graphics/pixelfxHeroModels.ts`, `src/vfx/pixelfx/core/rig.js`, `src/vfx/pixelfxTypes.ts`
- **Kiểm tra (Verified):** `npm run build` (pass; cảnh báo bundle JS > 500 kB), `npm run test` (18/18 suites pass).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có; không thay đổi cân bằng hoặc schema lưu.
- **Gợi ý bước tiếp theo (Next Steps):** Tiếp tục review PR và kiểm tra trực quan các bộ trang bị trong gameplay.

### [2026-11-26 06:54 UTC] — GitHub Copilot — Đồng bộ hình dáng trang bị & dư ảnh Dash
- **Commit / Branch:** `feat/vietnamese-pixel-game-font`
- **Giai đoạn / Version:** `PIXTEL v2.6+` — Paper-Doll & Combat VFX Polish
- **Đã làm (Done):**
  - Ánh xạ `visualStyle.shape` của mũ, giáp, giày và phụ kiện vào rig/palette nhân vật; thêm các hình mũ, vai giáp, giày và icon phụ kiện pixel có viền rõ. Renderer tiếp tục dùng class và loadout hiện tại của người chơi.
  - Thêm một bóng dư ảnh nhân vật theo hướng Dash bằng sprite đã cache, giữ Canvas pixel-sharp; tái sử dụng VFX manager và hook combat hiện có, không đổi damage/cooldown/drop/AI.
- **File chính đã sửa / thêm:** `src/graphics/pixelfxHeroModels.ts`, `src/graphics/paperDoll.ts`, `src/vfx/pixelfx/core/rig.js`, `src/vfx/pixelfxTypes.ts`, `src/game.ts`, `tests/featureTests.ts`
- **Kiểm tra (Verified):** `npm run build`, `npm run test` (11/11 feature suites after syncing the latest main changes), `git diff --check`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có thay đổi schema trang bị hoặc cân bằng. VFX combo/[E]/[Q]/hitstop tiếp tục dùng pipeline hiện có.
- **Gợi ý bước tiếp theo (Next Steps):** Push nhánh đã đồng bộ và mở draft PR cho phần render/VFX.
### [2026-11-27 00:20] — Antigravity — Teamwork Wave 1: 4 Trang Bị Exotic + 4 Quái Vật + 8 Module VFX & Preview Tổng Hợp
- **Commit / Branch:** `main` (Teamwork Production Wave 1 Completed)
- **Giai đoạn / Version:** `PIXTEL v3.2` — Teamwork Continuous Production Wave 1
- **Đã làm (Done):**
  - **Hệ thống Teamwork tự động (2 đội song song) hoàn tất Wave 1:**
    - **Team 1 — 4 Trang bị Exotic mới** đã tích hợp hoàn chỉnh vào game:
      - `Thương Lăng Kính Khúc Xạ` (Prism lance, skill [E] phóng thương khúc xạ 3 nhánh)
      - `Tinh Bàn Bão Tố` (Volt staff, skill [E] xoáy hút quái + nổ sét AoE)
      - `Pháo Phá Vỡ Thời Không` (Quake cannon, skill [E] rải mìn lượng tử)
      - `Huyết Giáp Cuồng Huyết` (Cursed armor, passive phản công huyết + tăng ATK khi trúng đòn)
    - **Team 2 — 4 Quái vật mới** đã tích hợp hoàn chỉnh:
      - `Bướm Gió Bào Tử` (zephyr_moth) — mob thường Gió, Thảo Nguyên
      - `Nhện Tinh Thể Tụ Điện` (prism_arachnid) — mob trung bình Lôi, Núi Thạch Anh
      - `Lư Hỏa Hổ Phách` (amber_crucible) — mob nặng Chấn Động, Hỏa Ngục
      - `Phán Quan Thời Không` (chrono_arbiter) — Boss Phụ Hư Vô, Vết Nứt
    - **8 module pixelfx VFX mới** (4 cho items + 4 cho mobs)
    - **4 bảng loot drops** với tỉ lệ cân bằng + rơi trang bị Exotic hiếm
    - **3 Weapon Skills mới** tích hợp vào hệ thống [E] vũ khí
    - **Combat AI** cho cả 4 quái (hành vi, kỹ năng, spawn zones)
  - **Tạo file preview tổng hợp** `2026-11-27-teamwork-wave1-items-mobs-preview.md` với bảng chi tiết toàn bộ sản phẩm.
  - **Wave 2 bị gián đoạn** do hết quota API (429 RESOURCE_EXHAUSTED) — cần đợi reset để tiếp tục.
- **File chính đã sửa / thêm:** `src/data/equipments.ts`, `src/data/weaponSkills.ts`, `src/data/enemies.ts`, `src/data/lootTables.ts`, `src/data/recipes.ts`, `src/data/worldConfig.ts`, `src/data/types.ts`, `src/systems/combat.ts` (+317 lines), `src/systems/ItemEffectSystem.ts`, `src/graphics/pixelfxHeroModels.ts`, `src/vfx/vfxManager.ts`, `src/vfx/pixelfx/core/rig.js`, `src/world/entities.ts`, `src/assets/codixel-enemies.json/png`, `src/assets/codixel-icons.json/png`, 8 module VFX mới tại `src/vfx/pixelfx/fx/pixtel/b1_*`, `tests/batchProductionTests.ts`, `scripts/production/generate_batch1_icons.mjs`, `preview for devs/2026-11-27-teamwork-wave1-items-mobs-preview.md`.
- **Kiểm tra (Verified):** `npm run build` (**0 lỗi TS**), `tests/featureTests.ts` (**18/18 suites PASS**), tổng cộng **+1,573 dòng code / 22 files thay đổi / 10 files mới**.
- **Lưu ý / Handoff:** Teamwork bị gián đoạn ở đầu Wave 2. Wave 1 hoàn chỉnh & sẵn sàng chơi.
- **Gợi ý bước tiếp theo:** Khôi phục Teamwork Wave 2 khi quota reset; playtest 4 quái mới ở 4 vùng; cân bằng loot drop rate.

### [2026-11-26 11:28] — Antigravity — Xuất Bản Preview Tổng Hợp `PIXTEL v3.2` Vào `preview for devs/` & Push Lên GitHub
- **Commit / Branch:** `main` (commit toàn bộ cụm `PIXTEL v3.2` + `preview for devs/`)
- **Giai đoạn / Version:** `PIXTEL v3.2` — Preview Publication & GitHub Push
- **Đã làm (Done):**
  - Tạo báo cáo Preview chuẩn GitHub [2026-11-26-v3.2-home-16scene-story-class-skills-preview.md](preview%20for%20devs/2026-11-26-v3.2-home-16scene-story-class-skills-preview.md) kèm **12 ảnh chụp kiểm duyệt trực tiếp trên Chrome** lưu tại `preview for devs/assets/v3.2-01..12-*.png` (Trang Chủ đặt tên, Chọn Class vừa khít 1 màn hình với 4 sân khấu nhân vật thi triển Skill `[Q]`, cận cảnh Bit Rogue 3-Clone, các cảnh mở đầu 01/06/08/11/16, Tab Phim Cốt Truyện `[J]`, Knight Thánh Kiếm Phá Địa vàng & Bit Rogue `[Q]` thực chiến).
  - Cập nhật bảng mục lục mới nhất lên đầu tại `preview for devs/README.md`.
- **File chính đã sửa / thêm:** `preview for devs/2026-11-26-v3.2-home-16scene-story-class-skills-preview.md`, `preview for devs/README.md`, `preview for devs/assets/v3.2-*.png` (12 ảnh).
- **Kiểm tra (Verified):** `npm run build` (**0 lỗi TS**), `tests/featureTests.ts` (**18/18 suites PASS**), `brain.py lint` (**0 lỗi**), commit & push sạch lên `origin/main`.
- **Lưu ý / Handoff:** Không có.
- **Gợi ý bước tiếp theo:** Toàn bộ thành viên có thể mở trực tiếp thư mục `preview for devs/` trên GitHub để xem toàn bộ thành quả `v3.2` và pull `main` để chơi ngay.

### [2026-11-26 11:19] — Antigravity — Sửa Lỗi Đứng Phim Cốt Truyện Từ Cảnh 8 (`pixtel/prism-beam` `palette: undefined`)
- **Commit / Branch:** `main` (working tree `v3.2`)
- **Giai đoạn / Version:** `PIXTEL v3.2.5` — Cutscene Crash Fix & All-31-Beat Render Verification
- **Đã làm (Done):**
  - **Sửa lỗi treo vòng lặp hoạt ảnh từ Cảnh 08 trở đi (`src/data/cutscenes.ts`, `src/ui/CutsceneModal.ts`):**
    - Nguyên nhân: `pixtel/prism-beam` ở Cảnh 08 (`scene_intro`) và Cảnh 02 (`scene_boss_eraser`) truyền `options: { palette: undefined }`, làm ghi đè `palette` mặc định của module khiến `fit(o.palette)` báo `TypeError` và dừng `requestAnimationFrame` của rạp phim.
    - Khắc phục: thay bằng `palette: "bone"` (tia tẩy trắng ma quái cực nét), lọc sạch mọi key `undefined` khỏi `cue.options` + bọc `try/catch` an toàn quanh `createFx` trong `CutsceneModal.ts`.
  - **Mở rộng Suite 17 (`tests/featureTests.ts`):** Tự động khởi tạo, chạy `update()` và `draw()` cho toàn bộ 31 phân cảnh của cả 6 phim cốt truyện để đảm bảo không còn lỗi runtime ẩn ở bất kỳ cảnh nào.
- **File chính đã sửa / thêm:** `src/data/cutscenes.ts`, `src/ui/CutsceneModal.ts`, `tests/featureTests.ts`.
- **Kiểm tra (Verified):** `npm run build` (**0 lỗi TS**), `tests/featureTests.ts` (**18/18 suites PASS**), chạy tuần tự 01 → 16 trên Chrome thật (**0 console/page errors**), kiểm duyệt ảnh Cảnh 08 & Cảnh 09 hiển thị sắc nét.
- **Lưu ý / Handoff:** Không có breaking change.
- **Gợi ý bước tiếp theo:** F5 trang `http://127.0.0.1:5173/` để xem trọn vẹn từ Cảnh 01 đến 16!

### [2026-11-26 11:15] — Antigravity — Nâng Cấp Toàn Diện Hoạt Ảnh Tuyệt Kỹ `[Q]` Phân Thân Ảo Ảnh Của `Bit Rogue` (In-Game & Preview)
- **Commit / Branch:** `main` (working tree `v3.2`)
- **Giai đoạn / Version:** `PIXTEL v3.2.4` — Bit Rogue `[Q]` Phantom Clone Overhaul (Shadow-Split Burst, Pincer-Blink Mirror Slashes & 3-Clone Class Preview)
- **Đã làm (Done):**
  - **Hiệu ứng kích hoạt `[Q]` & Đòn chém đồng bộ trong trận (`src/systems/combat.ts`):**
    - Khi bấm `[Q]` (*Phân Thân Ảo Ảnh*), Bit Rogue kích nổ bùng khói phân thân `spawn/poof` (`PAL.neon` + `PAL.cyber`), sóng âm `pixtel/sonic-wave`, vòng xoay song đao `melee/spin-slash` (`PAL.neon`), hào quang tốc độ `status/haste`, 0.35s i-frames cùng 14 tia điểm ảnh xanh–hồng nổ tỏa ra.
    - Mỗi đòn đánh thường khi `cloneTime > 0` kích hoạt **vệt chém gương xanh holographic (`melee/double-slash` / `melee/spin-slash` `PAL.cyber`)** đối ứng từ phía bên kia mục tiêu kèm tia chí mạng vàng `crit-gold` và chuỗi hạt liên kết xanh–hồng.
  - **Hiển thị Phân Thân Ảo Ảnh động trên bản đồ (`src/game.ts`):**
    - Thay bóng mờ tĩnh cũ bằng **Phân Thân kẹp sườn thông minh**: nối dây năng lượng xanh–hồng với bản thể, vẽ tàn ảnh tốc độ (`+100% ASPD`) phía sau khi di chuyển/đánh, và **tự động tốc biến sang phía đối diện mục tiêu ngay khi vung đao** để chém đồng bộ 2 hướng (`dual_cross_slash`) cùng tia quỹ đạo xanh–hồng xoay quanh nhân vật.
  - **Làm lại hoàn toàn `SKILL [Q] PREVIEW` của Bit Rogue trên màn Chọn Class (`src/ui/ClassSelect.ts`):**
    - Diễn hoạt 3 pha siêu tốc: nổ khói tách thân → bản thể & phân thân xanh tốc biến đổi vị trí liên tục 2 bên tinh thể kèm tàn ảnh thứ 3 lao từ trên xuống, chém chồng `dagger-flurry` + `double-slash` + `spin-slash` xanh/hồng + nổ sao chí mạng `impacts/crit-hit` vàng rực!
- **File chính đã sửa / thêm:** `src/systems/combat.ts`, `src/game.ts`, `src/ui/ClassSelect.ts`.
- **Kiểm tra (Verified):** `npm run build` (**0 lỗi TS**), `tests/featureTests.ts` (**18/18 suites PASS**), kiểm duyệt ảnh chụp trực tiếp trên Chrome cả thẻ `Bit Rogue` ở Chọn Class lẫn bấm `[Q]` & đánh đồng bộ trong game (**0 console/page errors**).
- **Lưu ý / Handoff:** Không có breaking change.
- **Gợi ý bước tiếp theo:** Làm mới tab `http://127.0.0.1:5173/` để xem trực tiếp hoặc yêu cầu xuất preview / commit & push lên GitHub.

### [2026-11-26 11:10] — Antigravity — Bỏ Bùng Nổ Cầu Vồng Ở Thánh Kiếm Phá Địa & Nâng Cấp Đoạn Mở Đầu Lên 16 Cảnh Sử Thi Điện Ảnh
- **Commit / Branch:** `main` (working tree `v3.2`)
- **Giai đoạn / Version:** `PIXTEL v3.2.3` — Golden Paladin Hold Slam & 16-Scene Cinematic Aethel-16 Opening Prologue
- **Đã làm (Done):**
  - **Tinh chỉnh hiệu ứng `Thánh Kiếm Phá Địa` của `Prism Knight` (`src/systems/combat.ts`, `tests/featureTests.ts`):**
    - Gỡ bỏ `pixtel/rainbow-burst` khỏi đòn Hold Charge Just-Charge; thay bằng luồng thánh quang vàng thuần khiết **`holy/smite` (`PAL.gold`)** kết hợp chém bổ **`melee/heavy-cleave` (`PAL.gold`/`PAL.holy`)** và sóng chấn địa **`ground-slam`** (`scale: 1.25`).
  - **Nâng cấp Động Cơ Phim Cốt Truyện 16-bit (`src/ui/CutsceneModal.ts`, `index.html`, `style.css`):**
    - Bổ sung chuyển động nhân vật mượt (`moveFromX`/`moveFromY` ease-out cubic), hỗ trợ diễn xuất đồng thời cả 4 Class (`classIdOverride`), 8 bối cảnh tiền cảnh pixel-art thủ công (`origin_town`, `four_pillars`, `ancient_canopy`, `ice_spires`, `magma_fissure`, `sky_rift`, `shattered_prism`, `horizon_biomes`), 5 hiệu ứng thời tiết (`petals`, `ash`, `snow`, `glitch_rain`, `prism_sparks`), trượt camera (`camPanX`), bảng tiêu đề chương JRPG (`titleCard`), nhãn số cảnh, thanh tiến độ `01/16`, 16 chấm chọn cảnh trực tiếp, nút **◀ Cảnh Trước** và chế độ **⏯ Tự Phát**.
  - **Mở rộng Đoạn Mở Đầu (`scene_intro`) từ 4 lên 16 Phân Cảnh Sử Thi (`src/data/cutscenes.ts`):**
    - Kể trọn mạch truyện Aethel-16: Kỷ Nguyên 9 Trụ Sắc Màu (C01) → Thị Trấn Khởi Nguyên & Tứ Đại Tiền Bối (C02) → Thảo Nguyên Cổ Thụ (C03) → Đỉnh Thạch Anh & Lò Rèn Nam (C04) → Bầu Trời Nứt Toác (C05) → The Eraser Giáng Lâm từ vết nứt (C06) → Quân Đoàn Hư Vô (C07) → Tia Tẩy Trắng quét ngang vương quốc (C08) → Xing Warden & Blight Prism sa ngã (C09) → Hỏa Ngục Hổ Phách nổi loạn (C10) → Tứ Đại Chiến Binh Quyết Tử hợp kích (C11) → Đại Lăng Kính vỡ thành 8 Bia Ký (C12) → Ngọn Đèn Cuối Cùng tại Quảng Trường (C13) → Lời Hiệu Triệu gửi `{PLAYER_NAME}` (C14) → `{PLAYER_NAME}` chém toạc màn sương Tẩy Trắng (C15) → Bình Minh 4 Quần Xã & Khởi Hành Hồi I (C16).
- **File chính đã sửa / thêm:** `src/systems/combat.ts`, `src/data/cutscenes.ts`, `src/ui/CutsceneModal.ts`, `index.html`, `style.css`, `tests/featureTests.ts`.
- **Kiểm tra (Verified):** `npm run build` (**0 lỗi TS**), `tests/featureTests.ts` (**18/18 suites PASS**, xác nhận `scene_intro >= 16` cảnh & `Thánh Kiếm Phá Địa` không còn `rainbow-burst`), kiểm duyệt ảnh chụp Chrome trực tiếp các cảnh C01, C02, C06, C11, C16 & đòn Hold Slam vàng của Knight (**0 console/page errors**).
- **Lưu ý / Handoff:** Không có breaking change.
- **Gợi ý bước tiếp theo:** Làm mới tab `http://127.0.0.1:5173/` để thưởng thức 16 cảnh mở đầu (có thể bật **⏯ Tự Phát** xem như phim JRPG); yêu cầu tạo preview / commit & push khi sẵn sàng.

### [2026-11-26 11:01] — Antigravity — Gỡ Bỏ Hình Nhân Giả (`stockActor`) Trên `The Eraser` & Hiệu Ứng `scifi/glitch` / `spawn/disintegrate`
- **Commit / Branch:** `main` (working tree `v3.2`)
- **Giai đoạn / Version:** `PIXTEL v3.2.2` — VFX Bugfix (`scifi/glitch` & `spawn/disintegrate` stock dummy removal + The Eraser front-facing cutscene framing)
- **Đã làm (Done):**
  - **Sửa triệt để lỗi xuất hiện hình nhân giả trên model Boss `The Eraser` và quái vật (`src/vfx/pixelfx/fx/scifi/glitch.js`, `src/vfx/pixelfx/fx/spawn/disintegrate.js`):**
    - Nguyên nhân: hai module gốc của `pixelfx` tự động vẽ hình nhân mặc định `stockActor()` đè lên vị trí hiệu ứng mỗi khi kích hoạt `scifi/glitch` hoặc `spawn/disintegrate` (ảnh hưởng cả trong Phim Cốt Truyện lẫn giao tranh Boss/quái trực tiếp).
    - Khắc phục: thêm tùy chọn `drawActor: false` làm mặc định — `scifi/glitch` chỉ vẽ dải nhiễu RGB, vết xé ngang và dead-pixel thuần túy; `spawn/disintegrate` chỉ vẽ luồng sáng tan rã, vòng nền và hạt pixel bay theo gió, tuyệt đối không vẽ hình nhân mặc định.
  - **Căn chỉnh hiển thị `The Eraser` trong Phim Cốt Truyện (`src/data/cutscenes.ts`):** Chuyển `boss_the_eraser` sang góc chính diện (xòe đều đôi cánh tinh thể trắng–tím và con mắt hư vô) và căn giữa vòng khiên lục giác `pixtel/hex-shield` đúng lõi pha lê.
- **File chính đã sửa / thêm:** `src/vfx/pixelfx/fx/scifi/glitch.js`, `src/vfx/pixelfx/fx/spawn/disintegrate.js`, `src/data/cutscenes.ts`.
- **Kiểm tra (Verified):** `npm run build` (**0 lỗi TS**), `tests/featureTests.ts` (**18/18 suites PASS**), kiểm duyệt ảnh chụp Chrome trực tiếp các cảnh `scene_intro`, `scene_boss_eraser`, `scene_ending` (**0 console/page errors**).
- **Lưu ý / Handoff:** Không có breaking change.
- **Gợi ý bước tiếp theo:** Làm mới trang `http://127.0.0.1:5173/` để kiểm chứng trực tiếp; commit/push khi người dùng yêu cầu.

### [2026-11-26 10:53] — Antigravity — Chuẩn Hóa Bộ Kỹ Năng Thẻ Class & Sân Khấu Preview Nhân Vật Dùng Skill Cố Định `[Q]`
- **Commit / Branch:** `main` (working tree `v3.2`)
- **Giai đoạn / Version:** `PIXTEL v3.2.1` — Class Select & Handbook Skill Kit Sync + Live Hero `[Q]` Stage Preview
- **Đã làm (Done):**
  - **Đồng bộ đúng bộ chiêu hiện hành của 4 Class (`src/data/classes.ts`, `src/ui/ClassSelect.ts`, `src/ui/TutorialModal.ts`):**
    - Gỡ bỏ các chiêu `[E]` cố định cũ (*Khiên Phản Đòn, Xoáy Hư Sắc, Frame-Skip, Trụ Lôi Quang*) khỏi 4 thẻ Chọn Class và Cẩm Nang Tân Thủ `[H]`.
    - Mỗi thẻ Class hiển thị chuẩn 3 kỹ năng cố định của nhân vật: **Đánh thường (`LMB`)**, **Giữ (`Hold LMB`)**, **Skill cố định (`[Q]`)**, kèm ghi chú gọn `✦ [E]: Kỹ năng riêng theo từng Vũ Khí`.
  - **Nâng cấp ô `SKILL [Q] PREVIEW` (`168×80`) có nhân vật 3D trực tiếp thi triển Skill cố định (`src/ui/ClassSelect.ts`, `style.css`):**
    - **Prism Knight:** Nhân vật đứng giữa đấu trường xoay **Bão Kiếm Ánh Sáng (`[Q]`)** (`cast_ult` → `storm`) giữa lốc `pixtel/prism-storm` & `pixtel/rainbow-burst`.
    - **Chroma Mage:** Pháp sư lơ lửng giơ trượng (`cast_ult` → `orb_levitate`) triệu hồi **Mưa Thiên Thạch Thất Sắc (`[Q]`)** (`arcane/star-fall` + `explosions/plasma-explosion` `PAL.candy` + `pixtel/rainbow-burst`).
    - **Bit Rogue:** Sát thủ thật bên trái + **Phân Thân Ảo Ảnh (`[Q]`)** bán trong suốt bên phải cùng lao vào chém song đao đồng bộ (`dual_cross_slash` / `spin`) với `melee/spin-slash` (`PAL.neon`/`PAL.cyber`) quanh mục tiêu tinh thể.
    - **Pixel Tinker:** Kỹ sư giương súng (`cast_ult` → `recoil_barrage`) điều khiển **Drone Sắc Độ Quá Tải (`[Q]`)** bay xoay trên vai bắn chùm tia laser Lôi-Sắc Độ kèm `lightning/zap-hit` & `pixtel/rainbow-burst`.
    - Khắc phục hoàn toàn tình trạng khung preview trống đen ở giữa chu kỳ — luôn chạy mượt 60FPS liên tục trên cả 4 thẻ.
- **File chính đã sửa / thêm:** `src/ui/ClassSelect.ts`, `src/data/classes.ts`, `src/ui/TutorialModal.ts`, `style.css`.
- **Kiểm tra (Verified):** `npm run build` (**0 lỗi TS**), `tests/featureTests.ts` (**18/18 suites PASS**), kiểm duyệt ảnh chụp Chrome trực tiếp (`1280×720`, **0 console/page errors**).
- **Lưu ý / Handoff:** Không có breaking change.
- **Gợi ý bước tiếp theo:** Xem trực tiếp trên `http://127.0.0.1:5173/` hoặc yêu cầu tạo preview & commit/push lên GitHub.

### [2026-11-26 10:45] — Antigravity — Màn Hình Trang Chủ Đặt Tên, 6 Phim Cốt Truyện (`pixelfx`+`codixel`), Sửa Hold Charge Knight & 8 Hoạt Ảnh Vũ Khí Mới
- **Commit / Branch:** `main` (chưa commit — sẵn sàng commit/push khi yêu cầu)
- **Giai đoạn / Version:** `PIXTEL v3.2` — Home Screen Naming Flow, 6 Story Cutscenes, Knight Paladin Overhead Slam & 8 Weapon-Family Animations
- **Đã làm (Done):**
  - **Màn Hình Trang Chủ & Quy trình Đặt Tên → Chọn Class → Bắt Đầu (`src/ui/HomeScreen.ts`, `src/ui/pixelLogo.ts`, `src/ui/ClassSelect.ts`, `src/ui/HUD.ts`, `src/ui/DialogueModal.ts`, `index.html`, `style.css`):**
    - Thêm màn hình trang chủ `#screen-home` chạy nền 16-bit sống động 60FPS (bầu trời sao Aethel-16, dãy núi 4 Quần Xã, Trụ Lăng Kính phát xung `pixtel/color-wave` & `pixtel/rainbow-burst`, 4 Class đứng gác hai bên).
    - Người chơi nhập tên nhân vật (1–16 ký tự tiếng Việt, có nút `🎲 NGẪU NHIÊN`, nhớ tên gần nhất qua `localStorage`, đồng bộ vào HUD, Lời thoại NPC, Phim cốt truyện, Bảng chiến thắng, Co-op & `SaveDataV2.player.name`), sau đó chuyển sang Bước 2 `#screen-class-select` (hiển thị banner tên + nút `← ĐỔI TÊN / TRANG CHỦ`) rồi mới bấm **BẮT ĐẦU PHIÊU LƯU**.
  - **6 Phân Cảnh Phim Cốt Truyện 16-bit Tận Dụng `pixelfx` & `codixel` (`src/data/cutscenes.ts`, `src/ui/CutsceneModal.ts`, `src/ui/QuestJournalModal.ts`, `src/game.ts`, `src/main.ts`):**
    - Tạo 6 phim cốt truyện nhiều hồi với sân khấu màn ảnh rộng `480×200`, hiệu ứng `pixelfx` hai bộ đệm (`color` + ánh sáng cộng `light`), quái/Boss HD từ `codixel-enemies.png`, nhân vật 3D `pixelfx`, hiệu ứng quét Tẩy Trắng / Hồi Phục Sắc Màu, rung máy, âm thanh chiptune và chữ đánh máy gọi trực tiếp `{PLAYER_NAME}` & `{CLASS_NAME}`:
      1. `scene_intro` (*Hồi I — Thảm Họa Tẩy Trắng Aethel-16*, 4 cảnh — tự phát khi Bắt đầu mới & xem được ngay từ Trang Chủ)
      2. `scene_boss_warden` (*Hồi II — Hộ Vệ Cổ Thụ Xing Warden*, 3 cảnh)
      3. `scene_boss_blight` (*Hồi III — Rồng Lăng Kính Blight Prism*, 3 cảnh)
      4. `scene_boss_gilded` (*Hồi IV — Chúa Tể Hổ Phách Gilded Null*, 3 cảnh)
      5. `scene_boss_eraser` (*Hồi V — Đối Mặt The Eraser*, 3 cảnh)
      6. `scene_ending` (*Hồi Kết — Bình Minh Trở Lại Aethel-16*, 3 cảnh)
    - Tự động kích hoạt khi lần đầu chạm trán từng Boss / hạ Boss cuối, lưu tiến độ `seenCutscenes` vào Save, và mở thêm Tab thứ 3 **`🎬 PHIM CỐT TRUYỆN`** trong Sổ Nhiệm Vụ `[J]` để xem lại bất kỳ lúc nào.
  - **Thiết Kế Lại Hoàn Toàn Hoạt Ảnh Hold Charge cho `Prism Knight` (`src/graphics/pixelfxHeroModels.ts`, `src/systems/combat.ts`, `src/data/classes.ts`, `src/game.ts`, `src/ui/ClassSelect.ts`):**
    - Sửa triệt để lỗi Hold Charge của Knight giống tia ngang của `Pixel Tinker`: khi giữ LMB (`charge`), Knight giơ kiếm bằng hai tay thẳng lên đỉnh đầu cùng vương miện ánh sáng vàng; khi thả ra, nhảy bổ dọc **Thánh Kiếm Phá Địa (`overhead_slam`)** kèm vệt chém vàng `melee/heavy-cleave` (`PAL.holy`/`PAL.gold`) + sóng chấn địa `impacts/ground-slam` + bùng nổ cầu vồng `pixtel/rainbow-burst` khi Just-Charge!
    - Cập nhật luôn khung xem trước của Knight ở màn Chọn Class sang `overhead_slam` + `melee/heavy-cleave` (`PAL.holy`).
  - **Bổ Sung 8 Hoạt Ảnh Đánh Theo Dòng Vũ Khí (`src/graphics/pixelfxHeroModels.ts`, `src/systems/combat.ts`):**
    - Thêm 8 dáng vung vũ khí 3D mới: `overhead_slam` (Đại kiếm/Búa), `halberd_sweep` (Kích/Lưỡi hái), `iaido_draw` (Katana rút kiếm tốc độ), `dual_cross_slash` (Song đao/Vuốt chữ X), `chakram_throw` (Phi luân boomerang), `orb_levitate` (Cầu Hư Không/Tinh Vân lơ lửng), `staff_whirl` (Xoay trượng phượng hoàng), và `recoil_barrage` (Giật nòng pháo hạng nặng) — nối đồng bộ vào đòn đánh thường vũ khí đặc biệt và chiêu `[E]` riêng từng vũ khí.
- **File chính đã sửa / thêm:** `src/data/cutscenes.ts` (mới), `src/ui/HomeScreen.ts` (mới), `src/ui/CutsceneModal.ts` (mới), `src/ui/pixelLogo.ts` (mới), `src/graphics/pixelfxHeroModels.ts`, `src/systems/combat.ts`, `src/data/classes.ts`, `src/data/types.ts`, `src/world/entities.ts`, `src/game.ts`, `src/main.ts`, `src/ui/ClassSelect.ts`, `src/ui/HUD.ts`, `src/ui/DialogueModal.ts`, `src/ui/QuestJournalModal.ts`, `index.html`, `style.css`, `tests/featureTests.ts`.
- **Kiểm tra (Verified):**
  - `npm run build` (`tsc --noEmit && vite build`): **0 lỗi TS**, build thành công trong `3.67s`.
  - Bộ test tự động (`tests/featureTests.ts`): **18/18 suites PASS** (thêm Suite 17 kiểm tra Home Screen Naming, Save v3, 6 Story Cutscenes + `PIXELFX_MODS`, Knight `overhead_slam`, và cả 8 hoạt ảnh vũ khí mới).
  - Kiểm thử trực quan trên Chrome thật (Playwright `1280×720`): chụp & kiểm duyệt ảnh màn Home Screen, Class Select (vừa khít 1 màn hình không cuộn), Phim Cốt Truyện mở đầu & Boss Gilded Null, Tab Phim Cốt Truyện `[J]`, HUD `Quang Khải` & đòn Hold Slam vàng rực của Prism Knight — **0 console/page errors**.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có breaking change với Save cũ (Save không có `player.name` hoặc `seenCutscenes` tự động fallback về `"Chroma-Walker"` & `["scene_intro"]`).
- **Gợi ý bước tiếp theo (Next Steps):** Nếu muốn tạo bản Preview kèm ảnh chụp vào `preview for devs/` và commit/push toàn bộ cụm `v3.1 + v3.2` lên GitHub `origin/main`, chỉ cần yêu cầu AI xuất preview & push.

### [2026-11-26 10:40] — Antigravity — Gộp toàn bộ Popup Info vào cột `INFO` cố định bên phải trong Túi đồ
- **Commit / Branch:** `main` (tiếp nối `5228950`)
- **Giai đoạn / Version:** `PIXTEL v3.1.1+` — Fixed Right-Column `INFO` Panel Consolidation
- **Đã làm (Done):**
  - Tắt popup nổi `#item-review-tooltip` khi hover/touch các ô bên trong `#modal-inventory` (`src/ui/ItemReviewTooltip.ts`) để không còn che lưới túi đồ `BAG`, trong khi vẫn giữ nguyên tooltip nổi cho Shop, Lò Rèn, Rương Cá Nhân, Nhiệm Vụ và thanh Hotbar HUD (đồng bộ thêm `pixtel/cursed-aura` cho tooltip đồ `cursed`).
  - Gộp đầy đủ toàn bộ dữ liệu từ `ItemReviewTooltip` sang cột `INFO` cố định bên phải trong `src/ui/InventoryModal.ts` & `style.css`:
    - Dòng phụ đầy đủ `Tier · Biome · Loại`, khóa bảo vệ Cổ Vật Ẩn chưa mở khóa.
    - Bảng chỉ số 1 cột căn thẳng hàng giá trị & chênh lệch `(+X ▲)` / `(-X ▼)` (thêm `PHÁ GIÁP`, `GIẢM CD [E]`).
    - Nhóm tag & pill hiệu lực chi tiết cho Tiêu Thụ (`Phím nhanh`, `Trong túi`, `✦ Hồi HP / Tàng hình / Tốc chạy...`) và Nguyên Liệu / Chìa Gacha `[G]`.
    - Ghi chú `+5` Khảm Sắc Tố, `+10` Thức Tỉnh Prism, Nguồn Độc Lạ/Gacha/Ẩn, mô tả Paper-Doll và thanh chân `Phân rã +LK / Đang giữ · Mua / Bán Gold`.
- **File chính đã sửa / thêm:** `src/ui/ItemReviewTooltip.ts`, `src/ui/InventoryModal.ts`, `style.css`, `preview for devs/2026-11-26-v3.1.1-pixelfx-hd-graphics-overhaul.md`, `preview for devs/assets/v311_inventory_ornate.png`, `preview for devs/assets/v311_inventory_info_merged.png`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm.cmd run build` exit `0`, `tests/featureTests.ts` **17/17** PASS, kiểm duyệt hover trực tiếp trong Chrome (`1280×800`, 0 console errors): `#item-review-tooltip` ẩn hoàn toàn khi rê qua `Lọ Sương Mù Ảo Ảnh` và `Thánh Kiếm Sao Rơi +7`, toàn bộ dữ liệu hiển thị gọn trong cột `INFO`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có.
- **Gợi ý bước tiếp theo (Next Steps):** Pull `origin/main` và mở Túi đồ `[I]` để trải nghiệm bảng `INFO` hợp nhất.

### [2026-11-26 10:33] — Antigravity — Trùng tu đồ họa HD 48×48, 5 hiệu ứng `pixelfx` dual-buffer mới & UI Túi đồ 16-bit chuẩn Mockup
- **Commit / Branch:** `main` (tiếp nối `50f6d4f`)
- **Giai đoạn / Version:** `PIXTEL v3.1.1` — Graphics Overhaul (`core16-items` HD + `pixelfx` VFX + Ornate 16-Bit UI + `?demo=v31` Showcase)
- **Đã làm (Done):**
  - **Trích xuất Sprite HD `48×48` (`scripts/extract_core16_sprites.py`, `src/assets/core16-items.png` & `.json`, `src/graphics/codixelAtlas.ts`):**
    - Trích xuất trực tiếp 16 Vật phẩm Cốt lõi từ Spritesheet 4×4 gốc bằng BFS flood-fill tách nền indigo có chọn lọc (bảo toàn 100% viền `#1a1625`, cán búa và hốc tối `hm_moss_hood`) kèm 6 icon nguyên liệu `48×48` đồng bộ (tổng 22 frames `288×192`), ưu tiên render HD trong `drawCodixelIcon`.
    - Sửa script xuất poster `preview for devs/assets/v31_core16_items_sheet.png` dùng font hệ thống `Tahoma` để hiển thị trọn vẹn tiếng Việt có dấu.
  - **5 Hiệu ứng `pixelfx` Dual-Buffer Mới (từ skill `patch-gg/pixelfx` tại `.agents/skills/pixelfx/`):**
    - Sáng tác, render contact sheet & kiểm duyệt: `pixtel/set-aura.js` (3 chủ đề `forest` / `forge` / `eclipse`), `pixtel/cursed-aura.js`, `pixtel/eclipse-reap.js`, `pixtel/ember-nova.js`, `pixtel/bleed-slash.js` (`check.mjs` **5/5 PASS, 0 lỗi, 0 cảnh báo**).
    - Nối vào `src/vfx/vfxManager.ts`, `src/vfx/uiRarityFx.ts` (bỏ giới hạn 24px để render nét `44px`/`64px` kèm `cursed-aura`), `src/systems/ItemEffectSystem.ts`, `src/graphics/itemIcons.ts` & `src/graphics/pixelfxHeroModels.ts` (thay hình vuông phẳng bằng Set Aura dual-buffer thật + map model 3D riêng cho từng món Core-16).
  - **Đại tu UI Túi đồ 3 Cột 16-Bit (`index.html`, `src/ui/InventoryModal.ts`, `style.css`):**
    - Nâng cấp ruy-băng đuôi én `EQUIP / BAG / INFO`, khung viền đôi bo góc chạm khắc `❖`, sân khấu Paper-Doll `144×168` có spotlight & bệ đá, ô túi đồ `60×60` với icon HD `44×44` + hào quang `pixelfx`, khung `INFO` `72×72` cùng **biển hiệu vàng `✦ PASSIVE`** và **biển hiệu huyết dụ `☠ CURSE`**.
  - **Chế độ Showcase không ghi đè Save (`src/game.ts`, `src/main.ts`):**
    - Thêm `?demo=v31&open=inventory|forge` (`startV31DemoShowcase`, `demoMode = true`) giúp thành viên & QA kiểm tra nhanh đủ 16 vật phẩm, 3/3 Set Aura và Lò rèn Ẩn chỉ bằng 1 đường link.
- **File chính đã sửa / thêm:** `scripts/extract_core16_sprites.py`, `src/assets/core16-items.png`, `src/assets/core16-items.json`, `src/graphics/codixelAtlas.ts`, `src/vfx/pixelfx/fx/pixtel/set-aura.js`, `src/vfx/pixelfx/fx/pixtel/cursed-aura.js`, `src/vfx/pixelfx/fx/pixtel/eclipse-reap.js`, `src/vfx/pixelfx/fx/pixtel/ember-nova.js`, `src/vfx/pixelfx/fx/pixtel/bleed-slash.js`, `src/vfx/vfxManager.ts`, `src/vfx/uiRarityFx.ts`, `src/systems/ItemEffectSystem.ts`, `src/data/items.ts`, `src/graphics/pixelfxHeroModels.ts`, `src/graphics/itemIcons.ts`, `src/ui/InventoryModal.ts`, `index.html`, `style.css`, `src/game.ts`, `src/main.ts`, `preview for devs/2026-11-26-v3.1.1-pixelfx-hd-graphics-overhaul.md`, `preview for devs/assets/*`, `preview for devs/README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `check.mjs` (`5/5` PASS, `0` warnings), `npm.cmd run build` exit `0`, `tests/featureTests.ts` (**17/17** suites PASS), kiểm duyệt trực quan 6 ảnh PNG (`v31_core16_items_sheet`, `v31_pixelfx_showcase`, `v311_inventory_ornate`, `v311_inventory_cursed`, `v311_forge_fate_die`, `v311_forge_hidden`) qua Chrome & `read_file` (`0` console errors).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có (tương thích 100% Save cũ).
- **Gợi ý bước tiếp theo (Next Steps):** Mở [preview for devs/2026-11-26-v3.1.1-pixelfx-hd-graphics-overhaul.md](preview%20for%20devs/2026-11-26-v3.1.1-pixelfx-hd-graphics-overhaul.md) trên GitHub hoặc chạy `npm run dev` và truy cập `/?demo=v31` để trải nghiệm ngay.

### [2026-11-26 09:32] — Antigravity — Hệ thống 16 Vật phẩm cốt lõi, Nội tại (`ItemEffectSystem`), 3 Set Bonus `(x/3)`, Lò rèn Ẩn & UI Túi đồ 3 cột 16-bit
- **Commit / Branch:** `main` (tiếp nối `6a12963`)
- **Giai đoạn / Version:** `PIXTEL v3.1` — Core 16 Items, Event-Driven Passives, 3-Piece Set Auras, Hidden Forge, 3-Column 16-Bit Inventory UI & `preview for devs` Report
- **Đã làm (Done):**
  - **Tách biệt Data & Type (`src/types/item.ts`, `src/data/types.ts`, `src/data/sets.ts`, `src/data/items.ts`):**
    - Tạo `src/types/item.ts` định nghĩa `ItemSlot`, `ItemRarity` (thêm phẩm chất `cursed: #f43f5e`), `ItemStats` (`mag`, `aspdPct`, `moveSpeedPct`, `critDmgPct`, `lifestealPct`, `fireResPct`), `ItemPassive` (`onHit`, `onCrit`, `onTakeDamage`, `onKill`, `onLowHp`, `onDash`, `onUse`, `passive`), `ForgeRecipe`, `SetBonusDefinition`.
    - Bổ sung đủ **16 vật phẩm cốt lõi** (`CORE_16_ITEMS`: 6 Vũ khí, 6 Mũ/Giáp, 2 Trang sức, 2 Tiêu hao kèm lore tiếng Việt) + **6 nguyên liệu Boss/Zone** (`CORE_MATERIALS`: `mat_ancient_sap`, `mat_elder_core`, `mat_blood_shard`, `mat_eclipse_coal`, `mat_meteor_shard`, `mat_eclipse_heart`).
    - Vẽ bổ sung **22 icon pixel 24×24** viền tối `#1a1625` theo đúng lưới 4×4 Ảnh 1 vào `scripts/generate_codixel_assets.mjs` -> `src/assets/codixel-icons.png` & `.json` (`165` icon).
    - Tạo `src/data/sets.ts` với **3 Bộ Trang Bị 3 món** (`set_forest`, `set_forge`, `set_eclipse`) có mốc kích hoạt `(2/3)` & `(3/3)` kèm hào quang Layer 0 (`Aura -> Cloak -> Body -> Armor -> Helmet -> Weapon`).
  - **Lò Rèn Ẩn, Đổi Mệnh & Tỉ lệ Boss (`src/data/recipes.ts`, `src/data/hiddenItems.ts`, `src/data/lootTables.ts`, `src/systems/forgeSystem.ts`):**
    - Thêm 2 công thức ẩn (`isHidden: true`) hoàn toàn không lộ trước khi mở khóa: `rec_wp_starfall_blade` (*Thánh Kiếm Sao Rơi*, mở khi mang `wp_vanguard_chipped` hạ Boss Vùng 2 `boss_blight_root`) và `rec_ar_aegis_mantle` (*Chiến Giáp Vệ Binh Bất Diệt*, mở khi sở hữu đồng thời `ar_bloodstone_plate` và `ar_briar_cloak`).
    - Thêm cơ chế `rerollSubstatsWithFateDie()` cho `cs_fate_die` tại Lò Rèn và drop `hm_eclipse_crown` tỉ lệ 5% từ World Boss `boss_the_eraser`.
  - **Hệ thống Nội tại Event-Driven (`src/systems/ItemEffectSystem.ts`, `src/systems/combat.ts`, `src/systems/inventorySystem.ts`, `src/game.ts`):**
    - Quản lý cooldown, stack chảy máu `bleed_crit`, sét nảy `chain_lightning`, chém bán nguyệt + hút máu `eclipse_lifesteal`, đập choáng `quake_stun`, sao rơi `starfall_crit` (CD 6s), phản sát thương & đứng yên hồi máu `thorns_regen`, khiên cộng dồn `blood_shield`, giảm tầm aggro `stealth_range`, miễn nhiễm thiêu đốt `burn_immune`, làm chậm HP thấp `eclipse_slow` (CD 25s), nổ khiên `ember_nova` (CD 30s), chặn đòn tử vong `undying_wall` (CD 45s), lời nguyền `pact_drain`, tàng hình cắt aggro `cs_mirage_vial` và bảo vệ đồ `cursed` khỏi Auto-Sell.
  - **UI Túi đồ 3 Cột 16-bit (`index.html`, `src/ui/InventoryModal.ts`, `src/ui/ItemReviewTooltip.ts`, `src/ui/ForgeModal.ts`, `style.css`):**
    - Cột trái `EQUIP` (Paper-doll Z-order đủ lớp + 5 ô trang bị + 2 ô tiêu hao nhanh), Cột giữa `BAG` (lưới 4×4 viền màu theo 6 độ hiếm kèm `cursed` nhấp nháy `#f43f5e`), Cột phải `INFO` (Icon + tên theo màu độ hiếm, so sánh chỉ số xanh/đỏ, khối Passive vàng cam kèm CD, Set Bonus `(x/3)`, vạch pixel và Lore chữ nghiêng `#cbd5e1`).
- **File chính đã sửa / thêm:** `src/types/item.ts`, `src/data/sets.ts`, `src/systems/ItemEffectSystem.ts`, `src/data/types.ts`, `src/data/items.ts`, `src/data/equipments.ts`, `src/data/recipes.ts`, `src/data/hiddenItems.ts`, `src/data/lootTables.ts`, `src/world/entities.ts`, `src/systems/inventorySystem.ts`, `src/systems/forgeSystem.ts`, `src/systems/combat.ts`, `src/game.ts`, `src/graphics/pixelfxHeroModels.ts`, `src/graphics/paperDoll.ts`, `src/graphics/itemIcons.ts`, `src/vfx/uiRarityFx.ts`, `src/audio/chiptuneSynth.ts`, `src/ui/InventoryModal.ts`, `src/ui/ItemReviewTooltip.ts`, `src/ui/ForgeModal.ts`, `src/ui/GachaModal.ts`, `scripts/generate_codixel_assets.mjs`, `src/assets/codixel-icons.png`, `src/assets/codixel-icons.json`, `index.html`, `style.css`, `tests/featureTests.ts`, `preview for devs/2026-11-26-v3.1-core16-items-inventory-ui-preview.md`, `preview for devs/assets/v31_*.png`, `preview for devs/README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `node scripts/generate_codixel_assets.mjs` (`165` icons), `npm.cmd run build` (`tsc --noEmit && vite build`) exit `0`, toàn bộ **17/17** feature test suites (`tests/featureTests.ts`) PASS; kiểm duyệt trực quan 3 ảnh PNG (`v31_core16_items_sheet.png`, `v31_inventory_3col_ui.png`, `v31_forge_fate_hidden.png`) & xuất bản vào `preview for devs/`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Tương thích ngược hoàn toàn với Save cũ (`unlockedHiddenRecipes` tùy chọn).
- **Gợi ý bước tiếp theo (Next Steps):** Các thành viên xem báo cáo trực quan trong [preview for devs/](preview%20for%20devs/README.md) trên GitHub và pull `origin/main` để tiếp tục phát triển.

### [2026-11-26 02:19] — Antigravity — Bổ sung đủ bản Preview 97 vật phẩm cơ bản & Cổ Vật Ẩn (5 ảnh) vào `preview for devs/`
- **Commit / Branch:** `main` (tiếp nối `c463689`)
- **Giai đoạn / Version:** `PIXTEL v3.0+` — Complete Team Preview Hub (`3` báo cáo · `14` ảnh PNG)
- **Đã làm (Done):**
  - Chuyển đổi bản preview 97 vật phẩm cơ bản + 11 Cổ Vật Ẩn + Model 3D 4 Class sang chuẩn GitHub Markdown (`preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md`) và copy đủ 5 ảnh PNG (`preview_1..5`) vào `preview for devs/assets/`.
  - Cập nhật mục lục [preview for devs/README.md](preview%20for%20devs/README.md) để toàn bộ 3 bản preview (14 ảnh) đều xem được trực tiếp trên GitHub.
- **File chính đã sửa / thêm:** `preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md`, `preview for devs/assets/preview_1..5*.png`, `preview for devs/README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** Đủ `14` ảnh PNG trong `preview for devs/assets/`, Project Brain `lint` & `digest` sạch, commit & push lên `origin/main`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có.
- **Gợi ý bước tiếp theo (Next Steps):** Các dev mở `preview for devs/` trên GitHub để xem toàn bộ báo cáo trực quan.

### [2026-11-26 02:16] — Antigravity — Tạo thư mục `preview for devs/` trên GitHub & ghi nhớ quy tắc tự động commit/push mọi bản preview
- **Commit / Branch:** `main` (tiếp nối `8931ded`)
- **Giai đoạn / Version:** `PIXTEL v3.0+` — Team Preview Hub & Persistent Dev Workflow Rule
- **Đã làm (Done):**
  - Tạo thư mục **`preview for devs/`** kèm mục lục [preview for devs/README.md](preview%20for%20devs/README.md) (newest-first) và đăng tải 2 bộ báo cáo trực quan đầu tiên chuẩn GitHub Markdown (ảnh lưu tại `preview for devs/assets/` với đường dẫn tương đối):
    - [2026-11-26-v3.0-gameplay-ui-preview.md](preview%20for%20devs/2026-11-26-v3.0-gameplay-ui-preview.md) (6 ảnh live Chrome: Spawn Stash Chest + Gacha Altar + HUD Weapon Skills, Auto-Bán, Quầy Balo Mira, Rương Cá Nhân 80 ô, Sân khấu Gacha ×5, Quái HD 306 frame & Font số mới).
    - [2026-11-26-v3.0-new-items-preview.md](preview%20for%20devs/2026-11-26-v3.0-new-items-preview.md) (3 bảng ảnh độ phân giải cao giới thiệu toàn bộ 33 vật phẩm/nâng cấp mới của v3.0+).
  - Ghi nhớ vĩnh viễn quy tắc **`PREVIEW_FOR_DEVS_RULE`** vào cả [AGENTS.md](AGENTS.md), [GEMINI.md](GEMINI.md) và Project Brain: từ nay về sau, mỗi khi người dùng yêu cầu tạo bản preview sẽ tự động xuất Markdown + ảnh vào `preview for devs/`, cập nhật mục lục, ghi `DEV_LOG.md`, commit và push lên `origin/main` để các dev khác nắm tình hình ngay trên GitHub.
- **File chính đã sửa / thêm:** `preview for devs/README.md`, `preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md`, `preview for devs/2026-11-26-v3.0-new-items-preview.md`, `preview for devs/assets/*.png` (9 ảnh), `AGENTS.md`, `GEMINI.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** Kiểm tra đủ 9 ảnh PNG + đường dẫn tương đối chuẩn GitHub, Project Brain `lint` & `digest` sạch, commit & push thẳng lên `origin/main`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có thay đổi code runtime.
- **Gợi ý bước tiếp theo (Next Steps):** Các thành viên mở trực tiếp thư mục `preview for devs` trên GitHub để xem tình hình bản `PIXTEL v3.0+`.

### [2026-11-26 02:06] — Antigravity — Sửa font chữ số `5` (và bộ số `0–9`) sắc nét không còn nhầm với số `8`
- **Commit / Branch:** `main` (working tree trên `2297954`)
- **Giai đoạn / Version:** `PIXTEL v3.0+` — Typography & Pixel Digit Readability Fix
- **Đã làm (Done):**
  - Tạo script `scripts/build_digits_font.py` sinh font pixel số tự lưu trữ siêu nhẹ `src/assets/pixtel-digits.woff2` (`540 bytes`, lưới `5×7` khớp đúng baseline & cap-height `Pixelify Sans Variable`), thiết kế lại số **`5`** đầu ngang phẳng và mở rộng khe dưới trái (cùng bộ số `0–9` tách bạch tuyệt đối `5` vs `8` vs `6` vs `3` ở mọi cỡ chữ và cả khi in đậm).
  - Nhúng `@font-face "PixTel Digits"` với `unicode-range: U+0030-0039; font-weight: 100 900` đặt trước `"Pixelify Sans Variable"` trong `style.css` (giữ nguyên 100% tiếng Việt có dấu của `Pixelify Sans`, chỉ thay thế gọn bộ chữ số `0–9` và tự inline vào bundle CSS khi build).
  - Đồng bộ lại nét số `5` trong bitmap canvas font `BIG["5"]` tại `src/vfx/pixelfx/core/font.js`.
- **File chính đã sửa / thêm:** `scripts/build_digits_font.py`, `src/assets/pixtel-digits.woff2`, `style.css`, `src/vfx/pixelfx/core/font.js`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run build` exit `0` (font `540B` inline sạch vào CSS); chụp & kiểm duyệt lại trực tiếp 6 ảnh trên Chrome (`5/80 Ô`, `8/60 Ô`, `T5`, `x25`, `5.8s`, `175G`, `+1.5% Crit`) rõ nét tuyệt đối, `0` lỗi console/page.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có.
- **Gợi ý bước tiếp theo (Next Steps):** Reload tab `http://127.0.0.1:5173/` để kiểm tra độ rõ chữ số và commit/push toàn bộ `PIXTEL v3.0` khi sẵn sàng.

### [2026-11-26 01:58] — Antigravity — Auto-Bán phẩm chất thấp, 4 cấp Balo mở rộng kho đồ (`40 → 80` ô) & Rương Cá Nhân (`80` ô) ngay tại Spawn
- **Commit / Branch:** `main` (working tree trên `2297954`)
- **Giai đoạn / Version:** `PIXTEL v3.0+` — Inventory QoL (Auto-Sell, Backpack Expansions & Spawn Personal Stash)
- **Đã làm (Done):**
  - **Cơ chế Auto-Bán Vật Phẩm Phẩm Chất Thấp (`AutoSellSettings`):**
    - Bổ sung bộ lọc `autoSell` (`TẮT` / `TRẮNG` / `≤ LỤC` / `≤ LAM` + tùy chọn `Khác Class`) trong `src/systems/inventorySystem.ts` và thanh điều khiển ngay trên Túi Đồ `[I]` (`src/ui/InventoryModal.ts`) kèm nút `🧹 QUÉT` dọn đồ hiện có.
    - Tích hợp vào vòng lặp hút & nhặt đồ rơi (`src/game.ts`): khi đi ngang đồ đủ điều kiện sẽ tự chuyển thẳng thành Vàng (`AUTO +XG`) kể cả khi túi đang đầy; **bảo vệ tuyệt đối** không bao giờ tự bán Cổ Vật Ẩn (`isHidden`), Đồ Độc Lạ (`dropOnly`), Đồ Rương Mùa (`seasonalBannerId`) và trang bị đã cường hóa (`+1` trở lên).
  - **Mua Thêm Balo Mở Rộng Kho Đồ (`40 → 50 → 60 → 70 → 80` ô):**
    - Thay thế giới hạn cứng `MAX_BAG_SLOTS` bằng `inv.bagCapacity` linh hoạt kèm 4 cấp `BACKPACK_UPGRADES` (*Balo Du Mục 250G*, *Thạch Anh 650G*, *Hổ Phách 1400G*, *Không Gian Lăng Kính 2800G*) bán tại Thương Nhân Mira (`src/ui/DialogueModal.ts`) và nút nâng cấp nhanh trên góc Túi Đồ (`src/ui/InventoryModal.ts`).
    - Vẽ 4 icon pixel `codixel` riêng biệt (`ui_backpack_t1..t4`) trong `scripts/generate_codixel_assets.mjs` (143 icon) và tự đổi biểu tượng Balo trên thanh HUD `[I]` (`src/ui/HUD.ts`) theo cấp Balo đang dùng.
  - **Rương Cá Nhân (`STASH CHEST`, 80 ô) đặt ngay cạnh Spawn (`tx: 77, ty: 82`):**
    - Bổ sung `STORAGE_CHEST_POS` (`src/data/worldConfig.ts`), icon `ui_stash_chest`, dựng Rương gỗ viền ngọc lam kèm nhãn `STASH CHEST` ngay cạnh Trụ Khởi Nguyên (`src/game.ts`) và tương tác `[F]` (`src/world/interactables.ts`).
    - Tạo mới màn hình `src/ui/StorageChestModal.ts` (`#modal-stash`, nối vào `src/main.ts`, `index.html`, `style.css`) 2 cột Túi ↔ Rương (click 1 chạm cất/lấy, nút `📦 CẤT NHANH NGUYÊN LIỆU` giữ lại Chìa Mùa, hỗ trợ đầy đủ `ItemReviewTooltip` khi rê chuột vào đồ trong Rương, lưu bền trong `SaveDataV2`).
- **File chính đã sửa / thêm:** `src/data/types.ts`, `src/data/worldConfig.ts`, `src/systems/inventorySystem.ts`, `src/world/interactables.ts`, `src/game.ts`, `src/main.ts`, `src/ui/StorageChestModal.ts`, `src/ui/InventoryModal.ts`, `src/ui/DialogueModal.ts`, `src/ui/HUD.ts`, `src/ui/ItemReviewTooltip.ts`, `scripts/generate_codixel_assets.mjs`, `src/assets/codixel-icons.png`, `src/assets/codixel-icons.json`, `index.html`, `style.css`, `tests/featureTests.ts`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run build` (`tsc --noEmit && vite build`) exit `0`; **16/16** feature suites (`tests/featureTests.ts`, thêm Suite 16 kiểm thử Auto-Bán + bảo vệ đồ quý, 4 cấp Balo `40 → 80` ô & Rương Cá Nhân + Save persistence) PASS; kiểm duyệt trực quan toàn bộ 6 ảnh chụp live Chrome (`v3_preview_1..6`, `0` lỗi console/page) và xuất bản artifact preview `pixtel_v3_preview.md`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Hoàn toàn tương thích ngược với file Save cũ (`bagCapacity`, `backpackTier`, `stash`, `autoSell` đều tùy chọn với giá trị mặc định sạch).
- **Gợi ý bước tiếp theo (Next Steps):** Xem bản preview `pixtel_v3_preview.md`, chơi thử tại `http://127.0.0.1:5173/` và commit/push toàn bộ cụm `PIXTEL v3.0` lên `origin/main` khi người dùng xác nhận.

### [2026-11-26 01:38] — Antigravity — PIXTEL v3.0: Kỹ năng riêng theo từng vũ khí (`41` Weapon Skills), `16` Trang Bị Độc Lạ rơi quái/Boss, Cân bằng độ khó Hardcore, Quái HD (`306` frame) & Rương Gacha Mùa `[G]`
- **Commit / Branch:** `main` (working tree trên `2297954`)
- **Giai đoạn / Version:** `PIXTEL v3.0` — Weapon-Driven Skills, Exotic Drop-Only Gear, Hardcore Balance, HD Monster Animations & Seasonal Gacha System
- **Đã làm (Done):**
  - **Kiến trúc Kỹ Năng Theo Vũ Khí (`41` Weapon Skills `[E]` + `1` Đánh Thường + `1` Tuyệt Kỹ Cố Định Class `[Q]`):**
    - Tạo mới `src/data/weaponSkills.ts` ánh xạ toàn bộ vũ khí (41 bộ kỹ năng `[E]` riêng biệt với icon `codixel`, nguyên tố, hồi chiêu & mô tả chi tiết).
    - Viết lại `performSkillE()` trong `src/systems/combat.ts` để thi triển chiêu theo đúng vũ khí đang cầm; mở khóa cố định `performUltimateQ()` cho nhân vật (chỉ cần 100% Nộ, không còn khóa sau ô Phụ Kiện).
    - Nâng cấp `src/ui/HUD.ts`, `src/ui/ItemReviewTooltip.ts` và `src/ui/InventoryModal.ts`: đổi vũ khí sẽ lập tức đổi icon pixel ô `[E]`, màu viền nguyên tố, thanh hồi chiêu & tooltip chi tiết kỹ năng vũ khí.
  - **16 Trang Bị Độc Lạ Biến Đổi Chiêu Thức (Chỉ rơi từ Quái & Boss — `dropOnly: true`):**
    - Tạo mới `src/data/exoticItems.ts` (8 Vũ Khí Độc Lạ cho 4 Class + 8 Mũ/Giáp/Giày/Phụ Kiện kích hoạt 12 biến thể chiêu thức cân bằng có ICD trong `src/systems/combat.ts` & `src/systems/inventorySystem.ts`), ánh xạ đầy đủ vào model 3D `pixelfx` (`src/graphics/pixelfxHeroModels.ts`), bảng rơi đồ quái/boss (`src/data/lootTables.ts`) và khóa hoàn toàn không rò rỉ vào Shop, Lò Rèn hay Rương ngẫu nhiên.
  - **Cân Bằng Độ Khó Hardcore & Vòng Lặp Farm Quái -> Nâng Cấp -> Đánh Boss:**
    - Nâng chỉ số toàn bộ 19 quái & Boss (`src/data/enemies.ts`, HP ~1.7–2.0×, ATK ~1.45×, DEF & Giáp Trắng dày hơn, +20% XP); thêm cơ chế gọi bầy đàn trong trại (`_alertCampPack` bán kính 125px kèm biểu tượng `"!"`), rút ngắn `invuln = 0.38s`, siết phạt chênh cấp (`gap > 1`), tăng nhịp đòn quái (`cdRate = 1.18`) và thêm hồi chiêu `2.5s` cho Bình Máu `[1]` (`potCd`) chống spam hồi máu.
  - **Làm Nét 19 Model Quái & Nâng Cấp Hoạt Ảnh Chiến Đấu (`306` frame):**
    - Nâng cấp `scripts/extract_enemy_sprites.py`: tăng độ phân giải toàn bộ 19 model quái/boss +22%, lọc `LANCZOS` + tăng độ sắc nét/tương phản 38 màu, tổng hợp thêm frame đánh **`:atk`** cho cả 4 hướng -> `src/assets/codixel-enemies.png` (`994×790`, `306` frame).
    - Nâng cấp `src/graphics/enemyAtlas.ts` & `src/game.ts`: tự động bật sprite `:atk` ở pha tung đòn, tia chớp cảnh báo 4 cánh (Danger Glint) ở pha tụ đòn, chấm than `"!"` gọi bầy, độ nghiêng giật lùi trúng đòn (`hurtTilt`) và hoạt ảnh xuất hiện cổng màu (`spawnAnimTime`).
    - Nâng cấp `scripts/generate_codixel_assets.mjs`: thêm `41` icon pixel `24×24` mới (`ui_gacha_chest`, 4 chìa mùa, 16 đồ Độc Lạ, 8 đồ Mùa, 12 icon skill vũ khí -> `138` icon trong `src/assets/codixel-icons.png`).
  - **Rương Gacha Theo Mùa (`[G]` + Đài `GACHA ALTAR`), 4 Chìa Khóa Biome & Dọn Sạch Rương Bản Đồ:**
    - Xóa toàn bộ 25 rương trại farm & rương tự sinh cạnh Trụ Sắc Màu (`src/data/worldConfig.ts`, `src/game.ts`) — chỉ giữ lại **duy nhất 4 Rương Chính tại 4 Đấu Trường Boss** (kèm rơi chắc chắn Chìa Mùa tương ứng).
    - Tạo mới `src/data/gacha.ts` (4 Chìa Mùa `key_season_spring/winter/summer/eclipse`, 8 trang bị Độc Quyền Mùa cân bằng theo Tier, 4 Banner, 4 công thức rèn chìa gắn vào `src/data/recipes.ts`) và `src/systems/gachaSystem.ts` (Pity mềm từ lần 7, Pity cứng 10/25, tự chuyển đồ trùng thành Mảnh Lăng Kính + Vàng, kích hoạt `fakeOutFrom` Lật Kèo Đổi Màu, lưu vào `SaveDataV2.gachaState`).
    - Tạo mới `src/ui/GachaModal.ts` + âm thanh `playGachaKeyTurn/Tick/FakeoutCrack/Reveal` (`src/audio/chiptuneSynth.ts`) + nút Rương Mùa `[G]` trên HUD & Đài `GACHA ALTAR` tại Thị Trấn (`src/world/interactables.ts`, `index.html`, `style.css`, `src/main.ts`) với sân khấu Canvas 60FPS tra chìa, rung lắc, sét lật kèo đổi màu, mưa sao confetti, Quay ×1/×5 & nút Mặc Ngay.
- **File chính đã sửa / thêm:** `scripts/extract_enemy_sprites.py`, `scripts/generate_codixel_assets.mjs`, `src/assets/codixel-enemies.png`, `src/assets/codixel-enemies.json`, `src/assets/codixel-icons.png`, `src/assets/codixel-icons.json`, `src/data/types.ts`, `src/data/weaponSkills.ts`, `src/data/exoticItems.ts`, `src/data/gacha.ts`, `src/data/items.ts`, `src/data/recipes.ts`, `src/data/enemies.ts`, `src/data/lootTables.ts`, `src/data/worldConfig.ts`, `src/world/entities.ts`, `src/world/spawner.ts`, `src/world/interactables.ts`, `src/systems/gachaSystem.ts`, `src/systems/inventorySystem.ts`, `src/systems/combat.ts`, `src/graphics/enemyAtlas.ts`, `src/graphics/pixelfxHeroModels.ts`, `src/audio/chiptuneSynth.ts`, `src/game.ts`, `src/main.ts`, `src/ui/HUD.ts`, `src/ui/GachaModal.ts`, `src/ui/ItemReviewTooltip.ts`, `src/ui/InventoryModal.ts`, `index.html`, `style.css`, `tests/featureTests.ts`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run build` (`tsc --noEmit && vite build`) exit `0`; **15/15** feature suites (`tests/featureTests.ts`, thêm Suite 15 kiểm thử đầy đủ kỹ năng vũ khí động, 16 đồ Độc Lạ chỉ rơi quái/boss, 4 Rương Boss duy nhất, 4 Chìa Mùa rơi & rèn, Pity 10/25 & đổi đồ trùng Gacha) PASS; kiểm thử trực quan live trên Chrome Playwright (`qa_1_town_hud_swap.png`, `qa_2_gacha_anim.png`, `qa_3_gacha_5x_reveal.png`, `qa_4_hd_mobs_combat.png`) đạt `0` lỗi console/pageerror.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có breaking change đối với file Save cũ (`gachaState` tùy chọn, tự khởi tạo sạch nếu tải save v2/v3 cũ). Các thay đổi đang ở working tree chưa commit/push theo nguyên tắc đợi xác nhận từ người dùng.
- **Gợi ý bước tiếp theo (Next Steps):** Trải nghiệm thử vòng lặp farm quái -> nhặt đồ Độc Lạ -> mở Rương Gacha Mùa `[G]` tại `http://127.0.0.1:5173/`, sau đó yêu cầu commit & push toàn bộ cụm bản nâng cấp `PIXTEL v3.0` lên `origin/main`.

### [2026-11-26 00:24] — Antigravity — Hoàn thiện trọn bộ 19 model quái & boss 4 hướng (+9 model Mỏ Hổ Phách & Phế Tích Vô Sắc + 3 quái mới & bộ chiêu `pixelfx`)
- **Commit / Branch:** `main` (working tree trên `2297954`)
- **Giai đoạn / Version:** `PIXTEL v2.7+` — Complete 4-Biome 19-Monster Sprite Atlas & Synchronized Combat Skills
- **Đã làm (Done):**
  - **Trích xuất 9 Sheet Model Quái & Boss Mới (Phủ 100% cả 4 quần xã — 19 quái/boss, 230 frame):**
    - Cập nhật `scripts/extract_enemy_sprites.py` với hộp crop chuẩn từng pixel (`CUSTOM_DIR_BOXES`), xóa sạch chữ `FRONT/RIGHT/LEFT/BACK` nằm trong khung (`cinder_imp`, `amber_beetle`, `boss_gilded_null`, `null_knight`), tăng độ bảo vệ sắc tím đậm trong `is_navy_bg` để giữ nguyên viền tối của các thực thể Hư Vô, và bổ sung `make_flame_frames()` (chuyển động ngọn lửa & bóng nhiễu mượt không rách đường cắt ngang).
    - Đóng gói trọn bộ **19 quái & boss** (`230` frame 4 hướng + 2 tư thế đặc biệt) vào `src/assets/codixel-enemies.png` (`626×658`) & `.json`:
      - **Mỏ Hổ Phách (4):** `Hỏa Hồn Nhựa Cây` (`cinder_imp`), `Thằn Lằn Dung Nham` (`amber_beetle`), **MỚI** `Chiến Binh Hổ Phách (Boss Phụ)` (`amber_warrior`), `CHÚA TỂ HỔ PHÁCH — GILDED NULL` (`boss_gilded_null`).
      - **Phế Tích Vô Sắc (5):** `Bóng Nhiễu` (`void_wraith`), `Khối Lỗi Cổ Đại` (`prism_golem`), **MỚI** `Hiệp Sĩ Vô Sắc` (`null_knight`), **MỚI** `Kẻ Gác Cổng Hư Vô (Boss Phụ)` (`void_gatekeeper`), `THE ERASER — THỰC THỂ XÓA SẮC` (`boss_the_eraser`).
  - **Đăng ký 3 Quái Mới, Bảng Rơi Đồ & 29 Bãi Spawn Đúng Quần Xã:**
    - Thêm kiểu AI `"mini_amber_warrior"` & `"mini_void_gatekeeper"` vào `src/data/types.ts`; đăng ký 3 quái mới + cập nhật tên tiếng Việt chuẩn trong `src/data/enemies.ts`; thêm drop table riêng cho cả 3 trong `src/data/lootTables.ts` (đảm bảo không rò rỉ Cổ Vật Ẩn); thay thế quái mượn ở `WORLD_CAMPS` (`src/data/worldConfig.ts`) để cả 19 loài quái & boss đều xuất hiện tự nhiên đúng quần xã (mỗi vùng có đủ 3 Boss Phụ + 1 Boss chính).
  - **Hoạt Ảnh 4 Hướng & Bộ Kỹ Năng `pixelfx` Đồng Bộ Chuẩn Theo Bản Vẽ:**
    - Nâng cấp `src/graphics/enemyAtlas.ts`: thêm nhịp vỗ cánh cho `boss_the_eraser`, đồng bộ pose keyframe & charge flare cho `amber_roll`, `molten_slam`, `ember_cast`, `ember_volley`, `void_slam`, `void_blink`, `void_barrage`, `erase_cast`, cùng viền lục giác *Khiên Nhiễu Trắng* tím trắng cho `void_gatekeeper` và hào quang lửa cho `amber_warrior`.
    - Nâng cấp `src/systems/combat.ts` triển khai đầy đủ chiêu thức theo đúng 9 bản thiết kế: *Lao Nổ Nhựa Lửa / Vụ Nổ Tự Hủy* (`cinder_imp`), *Phun Vệt Dung Nham / Quật Đuôi Gai Lửa* (`amber_beetle`), *Đập Búa Chấn Động / Sóng Nham Thạch / Cuồng Nộ Hổ Phách* (`amber_warrior`), *Kẹp Càng Dung Nham / Mưa Mảnh Hổ Phách / Vùng Trói Nhựa Sôi* (`boss_gilded_null`), *Dịch Chuyển Glitch / Cào Nhiễu Trắng* (`void_wraith`), *Bắn Đạn Dấu Cộng 8 hướng / Xung Điện Lỗi* (`prism_golem`), *Liên Trảm Vô Sắc / Lướt Chém Nhiễu* (`null_knight`), *Vòng Cổ Ngữ Đa Hướng / Khiên Nhiễu Trắng / Tia Hư Vô* (`void_gatekeeper`), *Quét Xóa Sắc Màu / Tia Tẩy Trắng / Bão Nhiễu Toàn Sàn* (`boss_the_eraser`).
- **File chính đã sửa / thêm:** `scripts/extract_enemy_sprites.py`, `src/assets/codixel-enemies.png`, `src/assets/codixel-enemies.json`, `src/data/types.ts`, `src/data/enemies.ts`, `src/data/lootTables.ts`, `src/data/worldConfig.ts`, `src/graphics/enemyAtlas.ts`, `src/systems/combat.ts`, `tests/featureTests.ts`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run build` (`tsc --noEmit && vite build`) exit 0; **14/14** feature suites (`tests/featureTests.ts`, mở rộng Suite 10 kiểm tra đủ `19` loài / `230` frame / `WORLD_CAMPS` / toàn bộ chu kỳ chiêu) PASS; kiểm duyệt trực quan cả contact sheet `enemies_new9_preview.png` và 4 ảnh live trên Chrome (`amber4_lineup`, `amber4_combat_vfx`, `ruins5_lineup`, `ruins5_combat_vfx`) với `0` lỗi console/pageerror.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có breaking change; giữ nguyên toàn bộ ID quái cũ nên 25 nhiệm vụ, Boss Hidden Drops và file Save v2 tương thích 100%.
- **Gợi ý bước tiếp theo (Next Steps):** Chơi thử tại `http://127.0.0.1:5173/` và commit/push toàn bộ cụm nâng cấp (UI balo/skill icon + 29 khu farm + model trang bị 3D + 19 model quái/boss) lên `origin/main` khi người dùng yêu cầu.

### [2026-11-26 00:02] — Antigravity — Thanh kỹ năng & Balo pixel có tooltip rê chuột, 25 khu farm quái & model trang bị đặc biệt 3D `pixelfx`/`codixel`
- **Commit / Branch:** `main` (working tree trên `2297954`)
- **Giai đoạn / Version:** `PIXTEL v2.7+` — UI/UX Icon Hotbar, Open-World Farming Expansion & Special 3D Gear Models
- **Đã làm (Done):**
  - **UI/UX Thanh Dưới Cùng Dạng Icon Pixel + Tooltip Rê Chuột:**
    - Dùng skill **`codixel`** (`scripts/generate_codixel_assets.mjs`) dựng 16 icon pixel `24×24` mới (`ui_backpack`, `ui_lock`, `skill_unarmed`, `skill_dash` và trọn bộ `12` icon chiêu `LMB`/`E`/`Q` riêng biệt cho cả 4 Class) đóng gói vào `src/assets/codixel-icons.png` & `.json`.
    - Thêm nút **Balo Pixel (`#slot-bag`, `[I]`)** vào vị trí đầu tiên phía trước các skill trên `.hud-bottom-bar` (hiển thị số ô `bag/40`, huy hiệu `+Điểm Tiềm Năng` và bấm mở Túi đồ nhanh; giữ hiển thị cả trên Mobile).
    - Chuyển toàn bộ 4 ô kỹ năng (`LMB`, `E`, `Q`, `SPC`) sang dạng **icon pixel gọn gàng** (bỏ tên chữ dài trong ô, thêm màn che hồi chiêu, thanh nạp Nộ `[Q]`, biểu tượng khóa pixel khi thiếu vũ khí/phụ kiện), và bổ sung **Tooltip 16-bit (`#hud-skill-tooltip`)** chỉ hiển thị chi tiết chiêu thức, đòn Tụ Lực, trạng thái & hướng dẫn khi rê chuột vào từng ô.
  - **Mở rộng 16 Khu Spawn Quái Farm Cấp & Trang Bị (`29` trại tổng cộng):**
    - Bổ sung 16 bãi quái farm (4 bãi mới mỗi quần xã *Đồng Cỏ*, *Thạch Anh*, *Hổ Phách*, *Phế Tích* — nâng từ 13 lên **29 trại**: 25 khu farm quái hồi sinh nhanh `18–26s` gồm cả Tinh Anh/Mini-Boss + Rương + 4 Đấu trường Boss), hiển thị marker cam trên Bản Đồ Thế Giới `[M]` (kèm chú thích `Khu Farm Quái`) và Minimap.
  - **Model Trang Bị Đặc Biệt Hơn Bằng `codixel` + `pixelfx` 3D:**
    - Thiết kế 17 icon trang bị đặc biệt mới trong `codixel-icons.png` (`wpn_prism_blade`, `wpn_eraser_edge`, `wpn_void_scythe`, `wpn_quake_maul`, `wpn_warden_cleaver`, `wpn_astral_scepter`, `wpn_quantum_blades`, `wpn_singularity_cannon`, `wpn_nebula_staff`, `wpn_eclipse_fangs`, `wpn_nova_railgun`, `helm_aethel_crown`, `helm_dragon_visor`, `armor_warden_mantle`, `armor_chroma_aegis`, `boots_null_treads`, `acc_siphon_sigil`), đồng thời sửa lỗi khóa `helm_t4` cũ trên đồ ẩn.
    - Bổ sung **3 vũ khí Cổ Vật Ẩn Huyền Thoại mới** (`hid_craft_nebula_staff` cho Pháp Sư, `hid_craft_eclipse_fangs` cho Sát Thủ, `hid_craft_nova_railgun` cho Kỹ Sư — khóa chặt từng Class, nâng tổng đồ ẩn lên **11 món**).
    - Nâng cấp khung xương 3D `pixelfx` ([src/vfx/pixelfx/core/rig.js](src/vfx/pixelfx/core/rig.js) & [src/graphics/pixelfxHeroModels.ts](src/graphics/pixelfxHeroModels.ts)) với **6 mẫu vũ khí 3D mới** (`prism_blade`, `null_sever`, `greataxe`, `astral_staff`, `twin_quantum`, `rail_cannon`), **3 mũ 3D mới** (`dragon_helm`, `royal_crown`, `antler_crest`), **3 phụ kiện lưng 3D mới** (`prism_wings`, `warden_roots`, `amber_thrusters`), vệ tinh phụ kiện tùy biến (Sách phép / Ấn lăng kính đôi) và tia lửa gót giày Huyền Thoại.
- **File chính đã sửa / thêm:** `scripts/generate_codixel_assets.mjs`, `src/assets/codixel-icons.png`, `src/assets/codixel-icons.json`, `src/assets/codixel-paperdoll.png`, `src/assets/codixel-paperdoll.json`, `src/vfx/pixelfx/core/rig.js`, `src/vfx/pixelfxTypes.ts`, `src/graphics/pixelfxHeroModels.ts`, `src/data/hiddenItems.ts`, `src/data/equipments.ts`, `src/data/worldConfig.ts`, `src/ui/HUD.ts`, `src/ui/WorldMapModal.ts`, `index.html`, `style.css`, `tests/featureTests.ts`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run build` (`tsc --noEmit && vite build`) exit 0; **14/14** feature suites (`tests/featureTests.ts`) PASS; kiểm tra trực quan contact sheet `codixel` & 4 ảnh chụp trực tiếp trên Chrome (`#slot-bag` + hover tooltip, `#slot-skill-e` hover tooltip, 3D Hero Preview `prism_wings` + `dragon_helm` + `prism_blade`, World Map 25 khu farm); Project Brain `lint` & `digest` sạch.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có breaking change; toàn bộ save cũ giữ tương thích 100%, đồng thời vũ khí mới đều khóa chặt theo Class.
- **Gợi ý bước tiếp theo (Next Steps):** Chơi thử nghiệm thực tế tại `http://127.0.0.1:5173/` và commit/push lên `main` khi hài lòng (nhớ làm mới ảnh `README.md` nếu muốn trưng bày thanh hotbar icon pixel mới).

### [2026-11-25 23:41] — TrungLegit (AI) — Tạo Báo Cáo Hình Ảnh Item & Model Sprite (`docs/ITEM_VISUAL_REPORT.md`)
- **Commit / Branch:** `main`
- **Giai đoạn / Version:** `PIXTEL v2.7` — Item Visual Reference & Model Handoff
- **Đã làm (Done):**
  - Xuất 3 bảng ảnh đối chiếu sprite `24×24 → 4× Nearest` trong `docs/media/items/`: [sheet-icons-atlas.png](docs/media/items/sheet-icons-atlas.png) (64 icon), [sheet-paperdoll-atlas.png](docs/media/items/sheet-paperdoll-atlas.png) (77 frame Paper-Doll), và [sheet-items-todo-models.png](docs/media/items/sheet-items-todo-models.png) (30 item ưu tiên vẽ/sửa model gồm 8 Cổ vật ẩn, 8 trang bị Archetype & 14 tiêu thụ/nguyên liệu).
  - Tạo báo cáo [docs/ITEM_VISUAL_REPORT.md](docs/ITEM_VISUAL_REPORT.md) kèm bảng tổng hợp 94 item, danh sách file code/atlas và prompt mẫu để gửi cho Artist/AI chỉnh model.
- **File chính đã sửa / thêm:** `docs/ITEM_VISUAL_REPORT.md`, `docs/media/items/sheet-icons-atlas.png`, `docs/media/items/sheet-paperdoll-atlas.png`, `docs/media/items/sheet-items-todo-models.png`, `DEV_LOG.md`
- **Kiểm tra (Verified):** Kiểm tra trực quan cả 3 file PNG đã xuất (`read_file`) đảm bảo sắc nét, không đè chữ, khớp 100% metadata atlas.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không thay đổi code runtime.
- **Gợi ý bước tiếp theo (Next Steps):** Gửi `docs/ITEM_VISUAL_REPORT.md` cho bạn/AI để vẽ model riêng cho 8 Cổ vật ẩn & các item chưa có frame atlas.

### [2026-11-25 23:31] — TrungLegit (AI) — Sửa lỗi deploy GitHub Pages (`Found 0 artifact(s)`)
- **Commit / Branch:** `main`
- **Giai đoạn / Version:** `PIXTEL v2.7` — CI/CD GitHub Pages Fix
- **Đã làm (Done):**
  - Tách workflow [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml) thành 2 job riêng (`build` và `deploy` với `needs: build`) và đặt `cancel-in-progress: false` để tránh race condition khi tra cứu artifact ngay sau khi upload trong cùng 1 job.
  - Nâng cấp bộ Pages Actions lên bản mới tương thích Node 24 (`actions/configure-pages@v6`, `actions/upload-pages-artifact@v5`, `actions/deploy-pages@v5`) để khắc phục lỗi `No artifacts named "github-pages" were found`.
- **File chính đã sửa / thêm:** `.github/workflows/deploy-pages.yml`, `DEV_LOG.md`
- **Kiểm tra (Verified):** Chuẩn bị chạy CI `npm test` + `npm run build` + `deploy-pages@v5` và kiểm tra trực tiếp `https://trunglegit.github.io/PixTel/`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có.
- **Gợi ý bước tiếp theo (Next Steps):** Xác nhận job `Deploy PIXTEL to GitHub Pages` xanh hoàn toàn và mở `https://trunglegit.github.io/PixTel/`.

### [2026-11-25 23:10] — Antigravity — Quay lại Video/GIF demo `PIXTEL v2.7` & làm mới ảnh bìa README
- **Commit / Branch:** `main` (tiếp nối `bc4923c`)
- **Giai đoạn / Version:** `PIXTEL v2.7` — Video/GIF Demo & Media Refresh
- **Đã làm (Done):**
  - Quay mới toàn bộ chuỗi gameplay demo (`docs/media/gameplay-demo.gif` `640×360` `4.04 MB`, `docs/media/gameplay-demo.mp4` `960×540` `17.4s` `1.56 MB` @ 12fps) từ bản chạy thực tế `PIXTEL v2.7`: mở đầu bằng màn chọn Class `PIXTEL 16-BIT` pixel-grid mới + `pixelfx`, chuyển sang chiến đấu thời gian thực + Tuyệt Kỹ `[Q] Bão Kiếm Ánh Sáng`, thắp sáng Trụ Sắc Màu & sóng khôi phục màu, Túi đồ 5 ô / khóa Class (`✕`), Ma Trận Luyện Khí, Tổ Đội Co-op `[P]` và Bản đồ thế giới `[M]`.
  - Làm mới thêm `docs/media/class-select.png` & `docs/media/combat-color-wave.png` phản ánh đầy đủ nút Co-op `[P]` / Mobile `📱` / `⛶` và cập nhật thời lượng `17.4s` trong [README.md](README.md).
- **File chính đã sửa / thêm:** `docs/media/gameplay-demo.gif`, `docs/media/gameplay-demo.mp4`, `docs/media/class-select.png`, `docs/media/combat-color-wave.png`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** Kiểm tra trực quan từng phân cảnh keyframe, file size GIF/MP4 (`4.04 MB` / `1.56 MB`), `git diff --check` và Project Brain `lint`/`digest`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có thay đổi code runtime; GitHub Actions không cần chạy lại build code nhưng push sẽ cập nhật trang Pages & README.
- **Gợi ý bước tiếp theo (Next Steps):** Kiểm tra hiển thị ảnh GIF động trực tiếp trên GitHub repository `https://github.com/TrungLegit/PixTel`.

### [2026-11-25 23:00] — Antigravity — Cập nhật `README.md` theo giao diện `PIXTEL v2.7`, 6 ảnh mới & link chơi GitHub Pages
- **Commit / Branch:** `main` (hợp nhất sạch trên `946eddb`)
- **Giai đoạn / Version:** `PIXTEL v2.7` — Documentation & Live Web Polish
- **Đã làm (Done):**
  - Chụp mới 6 ảnh giao diện `1280×720` trực tiếp từ bản chạy hiện tại (`docs/media/class-select.png`, `combat-color-wave.png`, `inventory.png`, `prism-forge.png`, `world-map.png`, `quest-journal.png`) phản ánh đúng Pixelify Sans offline, Logo `PIXTEL 16-BIT`, Ma Trận Luyện Khí, Túi đồ 40 ô / 5 ô trang bị & khóa Class (`✕`).
  - Viết lại [README.md](README.md) đồng bộ đầy đủ tính năng `PIXTEL v2.7`: **Mobile Twin-Stick + Smart Auto-Aim + PWA Fullscreen**, **Co-op Online 2–4 Người (`[P]` / WebRTC P2P / `npm run server`)**, **khóa vũ khí chặt theo Class**, `Bit Rogue` cận chiến LMB, 9 Nguyên Tố (29 phản ứng), 8 Cổ Vật Ẩn, 25 Nhiệm Vụ, 122-frame quái, bảng điều khiển PC + Mobile, cây thư mục đầy đủ và gắn link chơi trực tuyến **`https://trunglegit.github.io/PixTel/`**.
  - Hợp nhất sạch với workflow GitHub Pages CI/CD của `origin/main` ([.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml)) và lọc `getValidEquippedWeapon` trong `_buildLocalCoopSnapshot()` (`src/game.ts`) để đồng bộ Co-op cũng tuân thủ khóa Class.
- **File chính đã sửa / thêm:** `README.md`, `src/game.ts`, `docs/media/class-select.png`, `docs/media/combat-color-wave.png`, `docs/media/inventory.png`, `docs/media/prism-forge.png`, `docs/media/world-map.png`, `docs/media/quest-journal.png`, `DEV_LOG.md`
- **Kiểm tra (Verified):** Kiểm tra trực quan cả 6 file PNG, chạy `npm run build` (`tsc --noEmit && vite build`), **13/13** feature suites (`tests/featureTests.ts`), `git diff --check` và Project Brain `lint`/`digest`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Trong repo Settings trên GitHub, cần đảm bảo `Pages -> Source` đang chọn `GitHub Actions` để workflow `deploy-pages.yml` tự xuất bản `https://trunglegit.github.io/PixTel/`.
- **Gợi ý bước tiếp theo (Next Steps):** Kiểm tra GitHub Actions & truy cập trực tiếp `https://trunglegit.github.io/PixTel/` trên cả PC lẫn điện thoại sau khi push.

### [2026-11-25 22:30] — Antigravity — Khóa chặt vũ khí theo từng Class & chặn Pháp Sư cầm kiếm thi triển kỹ năng
- **Commit / Branch:** `main` (local → hợp nhất cùng `PIXTEL v2.7`)
- **Giai đoạn / Version:** `PIXTEL v2.6+` — Class Equipment Locks & Combat Defense-in-Depth
- **Đã làm (Done):**
  - Chuyển toàn bộ 10 vũ khí từng đặt `requiredClass: "all"` sang đúng Class: `wpn_starter`, `wpn_meadow_edge`, `wpn_quartz_reaver`, `wpn_amber_fury`, `wpn_chroma_sovereign`, `wpn_warden_cleaver`, `wpn_quake_maul`, `hid_craft_prism_blade`, `hid_boss_eraser_edge` → `prism_knight`; `wpn_void_scythe` → `bit_rogue` (bảo đảm 0 vũ khí nào còn dùng chung `"all"`).
  - Bổ sung fallback khóa cứng theo `slot === "weapon"` trong `canClassEquip()` và thêm phần thưởng `ruins_weapon` cho các nhiệm vụ boss (`q_amber_boss`, `q_final_eraser`) trong `quests.ts` & `items.ts`.
  - Bổ sung kiểm tra `getValidEquippedWeapon()` / `hasValidEquippedWeapon()` trong `InventorySystem`, `recalculatePlayerStats()`, `CombatSystem`, `HUD.ts`, `game.ts` (`loadSavedGame()` tự tháo đồ sai Class về túi an toàn), cùng nhãn hệ Class trong shop Mira (`DialogueModal.ts`).
  - Mở rộng Suite 7 & 8 trong `tests/featureTests.ts` kiểm tra khóa kiếm với `chroma_mage`, chặn cast `[E]`/đòn đánh khi ép vũ khí sai Class trong save cũ và thưởng `ruins_weapon` đủ 4 Class.
- **File chính đã sửa / thêm:** `src/data/equipments.ts`, `src/data/hiddenItems.ts`, `src/data/items.ts`, `src/data/types.ts`, `src/data/quests.ts`, `src/systems/inventorySystem.ts`, `src/systems/combat.ts`, `src/game.ts`, `src/ui/HUD.ts`, `src/ui/DialogueModal.ts`, `src/graphics/pixelfxHeroModels.ts`, `tests/featureTests.ts`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm run build` (`tsc --noEmit && vite build`) exit 0; toàn bộ feature test suites trong `tests/featureTests.ts` PASS.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Các bản lưu cũ mà Pháp Sư/Sát Thủ/Kỹ Sư từng mang kiếm sẽ tự động được tháo về túi đồ khi tải game (`loadSavedGame`) kèm thông báo toast; cần trang bị Trượng/Song Đao/Súng đúng Class để thi triển kỹ năng `[E]`.
- **Gợi ý bước tiếp theo (Next Steps):** Kiểm thử đa người chơi kết hợp kiểm tra đồng bộ hiển thị Paper-Doll theo Class khi đổi Class tại thị trấn.

### [2026-11-25 22:35] — chu0n6-iot (Antigravity) — Triển khai Web/Mobile PWA (GitHub Pages), Giai đoạn 1 Mobile Twin-Stick & Giai đoạn 2 Co-op 2–4 Người
- **Commit / Branch:** `main` (merge `origin/main` `ebca8f8` + Phase 1 & 2)
- **Giai đoạn / Version:** `PIXTEL v2.7` — Web/Mobile PWA & Online Co-op (Phase 1 + Phase 2)
- **Đã làm (Done):**
  - **Web & Mobile PWA không cần `npm run dev`:** Thêm GitHub Actions workflow `.github/workflows/deploy-pages.yml` tự động test, build và phát hành lên GitHub Pages (`https://trunglegit.github.io/PixTel/`); thêm `public/manifest.webmanifest`, `public/icon.svg`, `public/sw.js` hỗ trợ cài ra Màn hình chính điện thoại (fullscreen ngang).
  - **Giai đoạn 1 — Mobile Twin-Stick Touch & Smart Auto-Aim:** Tạo `src/ui/MobileTouchUI.ts` (Analog Joystick trái tự chạy nhanh khi đẩy `>= 84%` + cụm nút đa điểm phải hỗ trợ Tap Combo, Giữ Just-Charge, Kéo ngắm 360°), `computeAutoAimAngle()` trong `src/game.ts`, nhắc xoay ngang màn hình, nút `📱` / `⛶` trên HUD và Tap-to-Inspect trong `src/ui/ItemReviewTooltip.ts`.
  - **Giai đoạn 2 — Multiplayer Co-op 2–4 Người (`[P]`):** Tạo `src/net/protocol.ts`, `src/net/coopClient.ts` (hỗ trợ kép **WebRTC P2P qua PeerJS** dùng ngay trên web/điện thoại và **Dedicated WebSocket Server** `server/coopServer.ts` chạy qua `npm run server`), giao diện phòng đội `src/ui/CoopModal.ts`, khung đội hình `#hud-party-box` kèm Dịch chuyển nhanh tới đồng đội, link mời 1 chạm `?room=CODE` trên màn chọn Class, kích nổ phản ứng 9 nguyên tố chéo giữa các người chơi, đồng bộ Trụ Sắc Màu và rơi đồ riêng (Instanced Loot).
  - Hợp nhất sạch với 2 PR mới trên `origin/main` (màn hình khởi đầu pixel-grid, font Pixelify Sans Việt hóa cục bộ và hệ thống 8 Vật phẩm ẩn), nâng tổng số bộ test tự động lên **13/13 suites**.
- **File chính đã sửa / thêm:** `.github/workflows/deploy-pages.yml`, `public/manifest.webmanifest`, `public/icon.svg`, `public/sw.js`, `src/net/protocol.ts`, `src/net/coopClient.ts`, `server/coopServer.ts`, `src/ui/MobileTouchUI.ts`, `src/ui/CoopModal.ts`, `src/game.ts`, `src/systems/combat.ts`, `src/ui/HUD.ts`, `src/ui/ClassSelect.ts`, `src/ui/ItemReviewTooltip.ts`, `src/main.ts`, `index.html`, `style.css`, `tests/featureTests.ts`, `README.md`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm test` (**13/13** feature suites pass, bao gồm Hidden Relics + Mobile Twin-Stick + Dedicated WebSocket Co-op Server end-to-end), `npm run build` (`tsc --noEmit && vite build`), `git diff --check`, `brain.py lint` & `digest`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có breaking change; chế độ Solo hoạt động y hệt cũ, chế độ Co-op mặc định dùng `webrtc` (chơi ngay trên GitHub Pages/4G không cần backend) và có thể chuyển sang `ws` khi chạy `npm run server`.
- **Gợi ý bước tiếp theo (Next Steps):** Trải nghiệm thực tế Co-op 2–4 máy trên điện thoại qua link GitHub Pages; có thể bổ sung hiển thị biểu tượng Cổ vật ẩn trên nhân vật đồng đội nếu thêm hiệu ứng đặc biệt mới.

### [2026-11-25 15:02] — GitHub Copilot — Đồng bộ nhánh font với main
- **Commit / Branch:** `feat/vietnamese-pixel-game-font` (merge `origin/main`)
- **Giai đoạn / Version:** `PIXTEL v2.6+` — Merge & Hidden Relics
- **Đã làm (Done):**
  - Tích hợp các cập nhật mới từ `main`, bao gồm hệ thống Vật phẩm ẩn và 11 bộ kiểm thử tính năng.
  - Hợp nhất đồ thị Project Brain từ hai nhánh, compact các node trùng và tạo lại index.
- **File chính đã sửa / thêm:** `.brain/INDEX.md`, `.brain/nodes.jsonl`, `.brain/edges.jsonl`, `DEV_LOG.md`
- **Kiểm tra (Verified):** `npm ci`, `npm run build`, `npm run test` (11/11 suites), `brain.py lint`; build còn cảnh báo bundle JS lớn hơn 500 kB.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có xung đột mã nguồn; font Pixelify cục bộ và hệ thống Vật phẩm ẩn cùng tồn tại.
- **Gợi ý bước tiếp theo (Next Steps):** Tiếp tục kiểm thử gameplay cho Vật phẩm ẩn đã được tích hợp.

### [2026-11-25 14:50] — GitHub Copilot — Tự lưu trữ font Pixelify hỗ trợ tiếng Việt
- **Commit / Branch:** `feat/vietnamese-pixel-game-font`
- **Giai đoạn / Version:** `PIXTEL v2.6+` — Font & Typography
- **Đã làm (Done):**
  - Chuyển toàn bộ giao diện và nhãn canvas Bản Đồ sang Pixelify Sans Variable theo phong cách pixel/Minecraft, hỗ trợ dấu tiếng Việt qua Latin Extended.
  - Đóng gói font từ npm theo SIL OFL 1.1, bỏ phụ thuộc Google Fonts bên ngoài và thêm bản quyền/giấy phép vào tài nguyên public.
- **File chính đã sửa / thêm:** `package.json`, `package-lock.json`, `index.html`, `src/main.ts`, `style.css`, `src/ui/WorldMapModal.ts`, `public/licenses/Pixelify-Sans-OFL.txt`
- **Kiểm tra (Verified):** `npm ci`, `npm run build`, `npm run test` (10/10 suites), `git diff --check`; Playwright xác nhận font Vietnamese Latin Extended tải từ local và giao diện hiển thị trên desktop/mobile.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không còn yêu cầu mạng Google Fonts để hiển thị chữ.
- **Gợi ý bước tiếp theo (Next Steps):** Mở draft PR riêng cho phần font; PR màn hình khởi đầu đã được merge.

### [2026-11-25 14:38] — GitHub Copilot — Tinh chỉnh chữ PIXTEL theo font pixel khối
- **Commit / Branch:** `feat/epic-pixel-grid-title-screen`
- **Giai đoạn / Version:** `PIXTEL v2.6+` — Title Screen Polish
- **Đã làm (Done):**
  - Dựa trên mẫu font Minecraft Việt hóa được cung cấp, chuyển chữ PIXTEL và huy hiệu `16-BIT` sang bitmap khối 7×7 tự dựng, nét dày và rõ hơn.
  - Tăng chiều cao canvas để tách wordmark khỏi huy hiệu, giữ nguyên huy hiệu lăng kính và hiệu ứng pixel-grid.
- **File chính đã sửa / thêm:** `src/ui/ClassSelect.ts`, `index.html`
- **Kiểm tra (Verified):** `npm run build`, `npm run test` (10/10 suites), `git diff --check`; kiểm tra trực quan màn hình mobile bằng Playwright.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Dùng glyph bitmap tự dựng theo phong cách khối, không thêm font hoặc tài nguyên bên ngoài.
- **Gợi ý bước tiếp theo (Next Steps):** Cập nhật draft PR hiện có bằng commit mới.

### [2026-11-25 14:30] — GitHub Copilot — Huy hiệu PIXTEL & màn hình khởi đầu pixel-grid
- **Commit / Branch:** `feat/epic-pixel-grid-title-screen`
- **Giai đoạn / Version:** `PIXTEL v2.6+` — Title Screen Polish
- **Đã làm (Done):**
  - Thay wordmark chữ bằng canvas logo PIXTEL 16-bit: huy hiệu lăng kính nhiều sắc độ, bitmap lettering, lưới pixel và spark chuyển động.
  - Đồng bộ màn chọn Class thành màn mở đầu sử thi với nền pixel-grid, khung màu vàng/cyan và bố cục một cột dễ đọc trên điện thoại; giữ nguyên Continue, Start và Hướng dẫn.
- **File chính đã sửa / thêm:** `index.html`, `src/ui/ClassSelect.ts`, `style.css`
- **Kiểm tra (Verified):** `npm run build`, `npm run test` (10/10 suites), `git diff --check`; kiểm tra trực quan màn hình desktop và mobile bằng Playwright.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không thay đổi gameplay hoặc luồng lưu game.
- **Gợi ý bước tiếp theo (Next Steps):** Review và merge draft PR.

### [2026-11-25 21:30] — TrungLegit (AI) — Hệ thống Vật phẩm ẩn (`Craft-Only` & `Boss-Drop Only`)
- **Commit / Branch:** `main`
- **Giai đoạn / Version:** `PIXTEL v2.6+` — Hidden Relics System
- **Đã làm (Done):**
  - Tạo [src/data/hiddenItems.ts](src/data/hiddenItems.ts) gồm **8 Vật phẩm ẩn** (`isHidden: true`, Epic/Legendary trải đều 5 ô): 4 món `craft_only` (*Kiếm Thất Sắc Nguyên Thủy*, *Vương Miện Aethel-16*, *Thánh Giáp Hồi Sắc*, *Ấn Hút Mạch Lăng Kính*) và 4 món `boss_only` (*Áo Giáp Cổ Thụ Bất Diệt*, *Mũ Nhãn Rồng Lăng Kính*, *Hài Hổ Phách Vô Ảnh*, *Thần Kiếm Xóa Sắc — Null Sever*).
  - Bổ sung 3 nội tại mới (`restored_prism_surge`, `energy_siphon_magnet`, `set_resonance_echo`) tích hợp vào `recalculatePlayerStats()`, `CombatSystem`, tầm hút loot (`+60px`) và hồi phục sau hạ quái.
  - Bảo đảm tuyệt đối không rò rỉ vào Shop thường, `pickRandomEquipByRarity()` (rương/rơi ngẫu nhiên) hay bảng drop quái thường; lần đầu hạ mỗi Boss đảm bảo rơi cổ vật ẩn kèm `pixtel/rainbow-burst` + `waypoint-pillar` + `playHiddenDrop()`.
  - Ẩn danh tính & chỉ số (`??? — Bản Thiết Kế Bí Ẩn` / `??? — Cổ Vật Chưa Mở Khóa`) trên tab `✦ Bản Vẽ Ẩn` của `ForgeModal` và `ItemReviewTooltip` trước khi mở khóa; lưu mở khóa vĩnh viễn trong `localStorage` (`pixtel_hidden_unlocks_v1` + `SaveDataV2.unlockedHiddenItems`).
  - Thêm bộ test thứ 11 vào `tests/featureTests.ts` kiểm tra toàn bộ điều kiện ẩn, `craft_only`, `boss_only`, save/load và chỉ số.
- **File chính đã sửa / thêm:** `src/data/hiddenItems.ts`, `src/data/types.ts`, `src/data/items.ts`, `src/data/recipes.ts`, `src/world/entities.ts`, `src/systems/saveSystem.ts`, `src/systems/inventorySystem.ts`, `src/systems/forgeSystem.ts`, `src/systems/combat.ts`, `src/audio/chiptuneSynth.ts`, `src/game.ts`, `src/ui/ForgeModal.ts`, `src/ui/ItemReviewTooltip.ts`, `tests/featureTests.ts`
- **Kiểm tra (Verified):** `npm run typecheck`, `npm run build`, `11/11` feature test suites pass, và kiểm thử headless Chrome UI (`✦ Bản Vẽ Ẩn` masked `???` -> giải mã -> chế tạo -> lưu `localStorage`).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có breaking change; các save cũ v2/v3 tự tương thích và tự đồng bộ mở khóa khi nhặt/chế tạo đồ ẩn.
- **Gợi ý bước tiếp theo (Next Steps):** Commit & push lên `main`; có thể thêm mục tra cứu Bộ Sưu Tập Cổ Vật Ẩn vào Cẩm Nang `[H]` nếu muốn.

### [2026-11-25 20:48] — TrungLegit (AI) — Thiết lập Team Vibe-Code Rule & `DEV_LOG.md`
- **Commit / Branch:** `main`
- **Giai đoạn / Version:** `PIXTEL v2.6+` — Quy trình cộng tác & Handoff AI
- **Đã làm (Done):**
  - Tạo [DEV_LOG.md](DEV_LOG.md) tổng hợp trạng thái hiện tại, template chuẩn và lịch sử phát triển từ các commit thực tế trên `main`.
  - Thêm mục **Team Vibe-Code Rule** bắt buộc đọc `DEV_LOG.md` trước khi code và ghi log sau khi xong vào [AGENTS.md](AGENTS.md), [GEMINI.md](GEMINI.md), [.github/copilot-instructions.md](.github/copilot-instructions.md) và tạo [CLAUDE.md](CLAUDE.md).
- **File chính đã sửa / thêm:** `DEV_LOG.md`, `AGENTS.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `CLAUDE.md`
- **Kiểm tra (Verified):** Đồng bộ Project Brain (`sync`, `lint`, `digest`) và đối chiếu nội dung rule đồng nhất giữa các file cấu hình AI.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không thay đổi code gameplay; chỉ bổ sung quy ước làm việc cho cả team và các AI agent.
- **Gợi ý bước tiếp theo (Next Steps):** Commit `DEV_LOG.md` và các file rule lên `main` để toàn bộ team áp dụng từ phiên vibe-code tiếp theo.

### [2026-11-25] — chu0n6-iot — Compact and clean Project Brain graph after v2.6 merge
- **Commit / Branch:** `a9b1410` (`main`)
- **Giai đoạn / Version:** `PIXTEL v2.6+` (Project Brain Maintenance)
- **Đã làm (Done):**
  - Dọn dẹp, compact và đồng bộ lại đồ thị Project Brain (`.brain/`) sau đợt merge v2.6.
- **File chính đã sửa / thêm:** `.brain/INDEX.md`, `.brain/edges.jsonl`, `.brain/nodes.jsonl`
- **Kiểm tra (Verified):** Đã commit lên `main`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có.
- **Gợi ý bước tiếp theo (Next Steps):** Chạy `brain.py sync` đầu mỗi phiên trước khi code.

### [2026-11-25] — Yaros — Upgrade pixelfx animations, 122-frame monster atlas & UI/quest overhaul
- **Commit / Branch:** `4df9348` (`main`)
- **Giai đoạn / Version:** `PIXTEL v2.6+`
- **Đã làm (Done):**
  - Nâng cấp animation hero/quái bằng `pixelfx`, tích hợp atlas quái 122 frame.
  - Đồng bộ hiệu ứng kỹ năng VFX, làm mới UI/Quest và điều chỉnh `Bit Rogue` đánh cận chiến LMB.
- **File chính đã sửa / thêm:** Các module animation/VFX, UI, quest và combat của `Bit Rogue` (theo commit `4df9348`).
- **Kiểm tra (Verified):** Đã merge/commit lên `main`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Đọc kỹ code combat & UI mới nhất trước khi chỉnh sửa `Bit Rogue` hoặc modal Quest/UI.
- **Gợi ý bước tiếp theo (Next Steps):** Kiểm thử cân bằng gameplay thực chiến với atlas mới và phản hồi UI.

### [2026-11-25] — Yaros — Hardcore RPG progression, Rune Matrix Forge, stat allocation & boss seals
- **Commit / Branch:** `4c4bcd2`, `44b721f` (`main`)
- **Giai đoạn / Version:** `PIXTEL v2.6+`
- **Đã làm (Done):**
  - Tích hợp tiến trình RPG hardcore với hệ thống phân bổ điểm chỉ số (stat allocation).
  - Bổ sung **Rune Matrix Forge**, trang bị khóa Class, phong ấn Boss (boss seals) và nâng cấp hiển thị **Dual-Grid visuals**.
- **File chính đã sửa / thêm:** Các hệ thống progression, forge, boss seals và tile/grid rendering (theo commit `44b721f`, `4c4bcd2`).
- **Kiểm tra (Verified):** Đã merge hoàn chỉnh với nhánh `PIXTEL v2.6` trên `main`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Lưu ý tương thích save/công thức giữa Rune Matrix Forge và Prism Forge khi thêm trang bị mới.
- **Gợi ý bước tiếp theo (Next Steps):** Tinh chỉnh cân bằng kinh tế/nguyên liệu giữa các mốc Boss.

### [2026-11-25] — Antigravity — PIXTEL v2.6: 9-element reaction matrix, Eraser totems & 5-tab handbook
- **Commit / Branch:** `1ffc570` (`main`)
- **Giai đoạn / Version:** `PIXTEL v2.6`
- **Đã làm (Done):**
  - Xây dựng ma trận phản ứng **9 nguyên tố theo cặp** (pairwise reaction matrix).
  - Thêm cơ chế trụ (totems) Phase 2/3 cho Boss **The Eraser**, lò rèn 8-pigment `+5` và **Cẩm nang tân thủ 5 tab** (5-tab beginner handbook).
- **File chính đã sửa / thêm:** Hệ thống nguyên tố/combat, Boss Eraser AI, Forge và UI Handbook (theo commit `1ffc570`).
- **Kiểm tra (Verified):** Đã commit lên `main`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có.
- **Gợi ý bước tiếp theo (Next Steps):** Tích hợp thêm hướng dẫn cho các tính năng v2.6+ vào cẩm nang nếu mở rộng thêm.

### [2026-11-25] — Antigravity — PIXTEL v2.5: Aethel-16 storyline, lore codex, 7 chroma reactions & 4 bosses
- **Commit / Branch:** `beb2d5a`, `dd4b3d6` (`main`)
- **Giai đoạn / Version:** `PIXTEL v2.5`
- **Đã làm (Done):**
  - Thêm cốt truyện **Aethel-16** & **Lore Codex**, 7 phản ứng sắc độ, 4 Boss và tích hợp Prism Forge `+5/+10` với 5-tier codixel UI/VFX.
- **File chính đã sửa / thêm:** Dữ liệu lore/codex, phản ứng sắc độ, boss và UI/VFX codixel (theo commit `dd4b3d6`, `beb2d5a`).
- **Kiểm tra (Verified):** Đã merge vào `main`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có.
- **Gợi ý bước tiếp theo (Next Steps):** Liên kết các mốc cốt truyện Aethel-16 với hệ thống quest & codex.

### [2026-11-25] — TrungLegit — 5-tier codixel items, pixelfx rarity auras & vintage rope hover frame
- **Commit / Branch:** `94a4dad` (`main`)
- **Giai đoạn / Version:** `PIXTEL v2.1`
- **Đã làm (Done):**
  - Nâng cấp item 5 bậc phong cách `codixel`, thêm hào quang phẩm chất `pixelfx` và khung xem chi tiết vật phẩm kiểu vintage rope hover.
- **File chính đã sửa / thêm:** Hệ thống item, VFX hào quang phẩm chất và UI tooltip/hover frame (theo commit `94a4dad`).
- **Kiểm tra (Verified):** Đã commit lên `main`.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có.
- **Gợi ý bước tiếp theo (Next Steps):** Đồng bộ visual giữa khung item mới và màn hình Lò Rèn / Shop.

### [2026-11-25] — TrungLegit — 5-slot equipment, 16-bit Inventory `[I/B]`, Paper-Doll & Loot/Forge loop
- **Commit / Branch:** `2789940` (`main`)
- **Giai đoạn / Version:** `PIXTEL v2.0 (RPG Core)`
- **Đã làm (Done):**
  - Mở rộng trang bị thành 5 ô (`helmet`, `armor`, `weapon`, `boots`, `accessory`) với 25+ món theo 4 quần xã, `recalculatePlayerStats()`, phân rã ra Mảnh Lăng Kính và migrate save cũ.
  - Xây dựng giao diện Túi đồ 16-bit `[I/B]` có nhân vật 4× mặc đồ động, Paper-Doll pixel rendering trực tiếp trên bản đồ (hỗ trợ Bleached + hào quang vũ khí `+7`/Epic/Legendary), Loot Table nảy/tự hút, Rương Sắc Màu tại Trụ Sắc Màu và 15 bản vẽ Lò Rèn.
- **File chính đã sửa / thêm:** `src/data/types.ts`, `src/data/equipments.ts`, `src/data/items.ts`, `src/data/lootTables.ts`, `src/data/recipes.ts`, `src/graphics/itemIcons.ts`, `src/graphics/paperDoll.ts`, `src/graphics/pixelSprites.ts`, `src/systems/inventorySystem.ts`, `src/systems/combat.ts`, `src/ui/InventoryModal.ts`, `src/ui/ForgeModal.ts`, `src/world/spawner.ts`, `src/world/entities.ts`, `src/game.ts`, `src/audio/chiptuneSynth.ts`, `index.html`, `style.css`
- **Kiểm tra (Verified):** `npm run typecheck`, `npm run build` và kiểm thử headless Chrome (`[B]`, Paper-Doll restored/bleached, Boss loot magnet, Waypoint chest, Forge craft).
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Đã có cơ chế migrate save cũ (`ring`/`chip` → `accessory`).
- **Gợi ý bước tiếp theo (Next Steps):** Tiếp tục mở rộng nội dung trang bị/công thức theo hệ thống mới.

### [2026-11-25] — TrungLegit — README tiếng Việt kèm video MP4, GIF & screenshots
- **Commit / Branch:** `a9d0cfb` (`main`)
- **Giai đoạn / Version:** `PIXTEL v2.0 (Docs)`
- **Đã làm (Done):**
  - Viết `README.md` chi tiết (4 Class, 4 quần xã, Boss, trang bị, điều khiển, cấu trúc `src/`) và ghi gameplay demo thực tế (`gameplay-demo.mp4`, `gameplay-demo.gif`, 4 ảnh PNG).
- **File chính đã sửa / thêm:** `README.md`, `docs/media/*`
- **Kiểm tra (Verified):** `npm run build` pass và kiểm tra trực quan toàn bộ ảnh/video.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Cần cập nhật lại `README.md` nếu đổi phím tắt hoặc thêm cơ chế lớn ở v2.6+.
- **Gợi ý bước tiếp theo (Next Steps):** Làm mới screenshots/GIF khi chốt milestone lớn tiếp theo.

### [2026-11-25] — TrungLegit — Khởi tạo PIXTEL v2 Open-World Action RPG
- **Commit / Branch:** `aae8e1a` (`main`)
- **Giai đoạn / Version:** `PIXTEL v2.0`
- **Đã làm (Done):**
  - Kiến trúc Vite + TypeScript + `pixelfx`, thế giới mở `160×160` tile, 4 Class, 9 Trụ Sắc Màu, 12 Trại Quái, 20 Mỏ khoáng sản, 10 Nhiệm vụ, Web Audio Chiptune và Project Brain (`.brain/`).
- **File chính đã sửa / thêm:** Toàn bộ khung dự án `src/`, `index.html`, `style.css`, `package.json`, `.brain/`
- **Kiểm tra (Verified):** Build Vite + TypeScript thành công.
- **Lưu ý / Handoff (Breaking changes / Đang dở):** Không có.
- **Gợi ý bước tiếp theo (Next Steps):** Mở rộng hệ thống trang bị RPG và vòng lặp gameplay.
