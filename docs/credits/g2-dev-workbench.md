# PIXTEL — Ghi Chú Kiến Trúc & Bản Quyền `/dev/vfx` Workbench (`docs/credits/g2-dev-workbench.md`)

> **Phase:** `G2` (Wave 2 — Dev Workbench)  
> **Nhánh:** `feat/g2-dev-workbench` (tách từ `004378b`)

---

## 1. Thành Phần Đã Xây Dựng

| File | Vai trò | Giấy phép |
|---|---|---|
| [src/dev/previewTypes.ts](../../src/dev/previewTypes.ts) | Định nghĩa hợp đồng Plug-in mở rộng không xung đột `DevPreviewPlugin`, `DevWorkbenchHost`, `WorkbenchDrawStats` và hàm `extractPreviewPlugins()` cho Wave 3 & Wave 4. | **MIT License** *(Nội bộ PixTel)* |
| [src/dev/vfxWorkbench.ts](../../src/dev/vfxWorkbench.ts) | Trang công cụ nội bộ `/dev/vfx` (`mountVfxWorkbench()`, `isVfxWorkbenchRoute()`): Top Telemetry Bar (`FPS`, `Frame Time Mean/P95`, proxy đếm `drawImage`/`fillRect`/`lighter`, đếm slot VFX), thanh điều khiển chất lượng/trợ năng/zoom/pause/step/speed/Export PNG, 4 tab tích hợp (`Models & Entities`, `VFX & Presets`, `Juice & Telegraph Lab`, `Stress Benchmark`) + tự nạp `src/dev/previews/*.preview.ts` qua `import.meta.glob`. | **MIT License** *(Nội bộ PixTel)* |
| [src/dev/previews/g2-foundation.preview.ts](../../src/dev/previews/g2-foundation.preview.ts) | Tab plugin mẫu đầu tiên xác minh cơ chế auto-discovery, đồng bộ trạng thái `Bleached ↔ Restored`, Quality Tier, 4 Class Hero + Tilemap `16×16` và vòng đời `mount` / `unmount` / `renderCanvas`. | **MIT License** *(Nội bộ PixTel)* |

---

## 2. Cơ Chế Mở Rộng Không Xung Đột Cho Wave 3 & Wave 4

1. Sub-agent Wave 3 & Wave 4 chỉ cần tạo mới một file theo mẫu `src/dev/previews/gX-<ten>.preview.ts` và export mặc định hoặc `export const plugin: DevPreviewPlugin`.
2. `vfxWorkbench.ts` tự động thu thập qua `import.meta.glob<DevPreviewModuleShape>("./previews/*.preview.ts", { eager: true })`, kiểm tra tính hợp lệ bằng `extractPreviewPlugins()`, sắp xếp theo `order` / `phase` / `title` và hiển thị tab kèm huy hiệu `[phase]` mà **không cần chỉnh sửa** bất kỳ file lõi nào của G2.
3. Để đảm bảo nhánh `feat/g2-dev-workbench` tự build/typecheck độc lập và `0` tăng dung lượng cho bundle người chơi thường (`+0.00 KB` khi nối bằng dynamic `import("./dev/vfxWorkbench")` ở `g2-shepherd`), `vfxWorkbench.ts` chỉ dùng các API sẵn có ở `004378b` và giao tiếp linh hoạt qua optional chaining `?.` với các mở rộng của `VfxManager` (`setQualityTier`, `setReducedMotion`, `setReducedFlash`, `setAccessibility`, `getStats`) cũng như đọc an toàn `pixtel_gfx_settings_v1` trên `localStorage`.

---

## 3. Tài Sản & Thư Viện Tham Chiếu Được Nạp Trong Workbench

- **Engine VFX & Core (`pixelfx`):** `src/vfx/vfxManager.ts`, `src/vfx/pixelfx/core/*`, `74` `PIXELFX_MODS`, `74` `ATLAS_PRESETS` — **MIT License** (tác giả Patch & Hugo Duprez, giữ nguyên copyright notice trong `.agents/skills/pixelfx/LICENSE`).
- **Asset & Renderer Nội Bộ (`PixTel`):** `src/graphics/*` (`pixelSprites`, `paperDoll`, `pixelfxHeroModels`, `npcModels`, `enemyAtlas`, `chestModels`, `pillarModels`, `portalModels`, `envInteractableModels`) và `codixel-enemies.png` / `codixel-icons.png` — **MIT License**.
