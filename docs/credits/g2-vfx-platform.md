# PIXTEL — Báo Cáo Kỹ Thuật & Nguồn Gốc Phase G2 (`docs/credits/g2-vfx-platform.md`)

> **Nhánh thực thi:** `feat/g2-vfx-platform` (tách từ mốc Wave 1 `004378b`)
> **Phạm vi:** Nền tảng VFX 0-GC, `JuiceController`, Cài đặt Đồ họa & Trợ năng (`pixtel_gfx_settings_v1`), Bộ đăng ký `VFX_CUES`, Font tiếng Việt Canvas `134` ký tự và `pixtel/boss-telegraph` 5 hình học.

---

## 1. Kiến Trúc & Thành Phần Đã Xây Dựng

| Tệp mã nguồn | Vai trò chính | Ràng buộc Chunk / Môi trường |
|---|---|---|
| `src/data/gfxSettings.ts` | Lưu/đọc `localStorage["pixtel_gfx_settings_v1"]`, 4 mức `QualityTier` (`Cao / Vừa / Thấp / Tắt`), công tắc `screenShakeEnabled`, `reducedFlashEnabled`, tự đọc `prefers-reduced-motion: reduce` + ghi đè người chơi, `uiFontScale` (`1 \| 1.12 \| 1.25`), `onChange` listener và `evaluateAutoQualityFallback(avgFps)` | Thuần dữ liệu trong `game-data`; an toàn `100%` trong Node headless không có `window`/`localStorage` |
| `src/data/vfxCues.ts` | Bảng ngân sách `VFX_QUALITY_BUDGETS` cho 4 mức (`maxLiveFx: 26/16/8/4`, `maxPooledFx: 200/120/64/32`, `maxDots: 180/90/32/0`, `maxTexts: 64/40/24/20`, `maxTelegraphs: 24`), `shouldSpawnWithCoopThrottle()`, và `VFX_CUES` cho đòn cơ bản, chí mạng, 9 nguyên tố, phản ứng, 4 Tier Telegraph, rương 6 rarity, loot beam, lò rèn, lên cấp, gục/hồi sinh | Thuần dữ liệu trong `game-data`; **0 import** từ `src/vfx/*` hay `src/graphics/*` → **0 circular chunk warning** |
| `src/vfx/juiceController.ts` | Hitstop (`<= 150 ms`, refractory gate `80 ms`, tự ép `worldHitstopSec = 0` khi `coopConnected = true` sang `targetMicroFreezeMs`), Screen Shake (`28–45 Hz`, định hướng đòn đánh, `Math.round` pixel nguyên, trần `7 px`, tắt khi `!screenShakeEnabled \| reducedMotion \| quality === 'off'`), và 2-Phase Hit Flash (`1–2f` trắng + `2–4f` màu nguyên tố, `alpha <= 0.4` & khóa `<= 3 Hz` khi `reducedFlashEnabled \| reducedMotion`) | Hoạt động độc lập ở cả client browser & Node headless |
| `src/vfx/pixelfx/core/font.js` | Nâng cấp bảng glyph bitmap `mini` (`3×5` base) & `big` (`5×7` base) phủ đầy đủ **134 ký tự tiếng Việt có dấu** (`À-Ỹ, Ă, Â, Đ, Ê, Ô, Ơ, Ư` hoa & thường, hỗ trợ cả NFC và NFD), sửa triệt để lỗi mất ký tự `'Ụ'` trong `"GỤC"` mà vẫn giữ nguyên vẹn 100% pixel ASCII hiện hữu | Kế thừa trực tiếp bộ `font.js` (MIT `pixelfx`) |
| `src/vfx/vnCanvasFont.ts` | Bộ đệm `VnCanvasFontCache` (`Int16Array` coordinate cache `0-GC` + offscreen `<canvas>` stamp LRU trên trình duyệt, tự fallback `fillRect` trên Node mock canvas) | Tương thích 100% với `tests/featureTests.ts` và `480×270` canvas |
| `src/vfx/pixelfx/fx/pixtel/boss-telegraph.js` | Nâng cấp đủ 5 hình học (`circle`, `cone`, `line`, `cross`, `safe_zone`), pha theo dõi → Lock-On viền liền (`u >= 0.65`) → Snap Flash (`u >= 0.82`, tự dịu khi `reducedFlash`), và biểu tượng khiên xanh `#44ee88` chống mù màu cho `safe_zone` | Tự chế tạo procedural 100% theo MIT `pixelfx` |
| `src/vfx/vfxManager.ts` | Tái cấu trúc pool không `.splice()` (swap-pop + ring freelist), tách riêng `telegraphPool` (**24 slot P0 bất khả xâm phạm**), đồng bộ ngân sách từ `gfxSettings`, giản lược đồng đội Co-op (`isRemoteAlly`), fast-path bỏ `ctx.save()/restore()` khi `angle === 0 && !flip && alpha === 1`, bỏ `lighter` ở `low`/`off`, bổ sung `spawnCue()`, `warmupForMap()`, `getStats()` | Giữ nguyên 100% chữ ký API cũ cho `game.ts` / `combat.ts` / `tests` |
| `tests/g2VfxSuite.ts` | Bộ kiểm thử tự động `runG2VfxSuite()` xác minh toàn bộ tiêu chí G2 VFX Platform | Chạy qua `npx tsx tests/g2VfxSuite.ts` |

---

## 2. Nguồn Tham Khảo & Bản Quyền

- **pixelfx (`src/vfx/pixelfx/core/` & `fx/`):** MIT License — Copyright © 2026 Patch & Hugo Duprez (`https://github.com/patch-gg/pixelfx`). Đã giữ nguyên thông báo bản quyền và mở rộng thuần procedural `font.js` + `boss-telegraph.js`.
- **Thiết kế thông số & trợ năng (`docs/VFX_STYLE.md`, `docs/DESIGN_RESEARCH.md`):** Tuân thủ chuẩn WCAG 2.3.1 Three Flashes (`<= 3 Hz`, `alpha <= 0.4` khi bật `reducedFlash`/`reducedMotion`), `prefers-reduced-motion`, và ngân sách hiệu năng `480×270` 60 FPS.
- **Tài sản bên ngoài:** Không nhúng bất kỳ sprite/font thương mại hay copyleft (`GPL`/`CC-BY-SA`) nào; toàn bộ glyph tiếng Việt & hình học Telegraph được dựng 100% bằng mã nguồn TypeScript/JavaScript thuộc dự án PixTel (`MIT`).
