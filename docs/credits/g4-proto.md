# PIXTEL — Phase G4 Prototype Vertical Slice (`docs/credits/g4-proto.md`)

> **Module:** `src/graphics/heroes/prismKnightSlice.ts`, `src/dev/previews/g4-entities.preview.ts`  
> **Media Kiểm Duyệt:** `docs/media/g4-proto/g4-prism-knight-before-after.png`, `docs/media/g4-proto/g4-prism-knight-12states.gif`  
> **Nhánh cô lập:** `feat/g4-entities-anim` (tách từ `f54c6ef` `origin/feat/g2-core-vfx-platform`)  
> **Giấy phép:** MIT License (mã TypeScript & pixel procedural nội bộ PixTel)

---

## 1. Phạm Vi Bản Mẫu Tiêu Biểu (`Prism Knight` — `prism_knight`)

Bản mẫu Vertical Slice Phase G4 chứng minh mô hình nhân vật đi đôi hoàn chỉnh với toàn bộ 12 trạng thái animation theo chuẩn Hybrid **`PA-A` (xương sống Chroma Sculpted 16-Bit+) + `PA-B` (afterimage cyan khi lướt & smear sắc nét) + `PA-C` (hào quang cường hóa `+0 / +5 / +10`)** trong [docs/ART_STYLE.md](../ART_STYLE.md) và [docs/VFX_STYLE.md](../VFX_STYLE.md).

| Thành phần | Triển khai | Bất biến & Chuẩn |
|---|---|---|
| **Vận hành FSM 0-GC** | `AnimStateMachine<HeroAnimClipId>` + `HERO_ANIM_CLIPS` (`src/graphics/animData.ts`, `animStateMachine.ts`) | Pre-allocated `_afterimages[10]`, `_motes[24]`, `_renderOpts`, `_boundOnEvent`; `0` allocation trong `step()`/`render()`; hỗ trợ `applyTargetMicroFreeze()` |
| **12 Trạng thái Animation** | `idle`, `walk`, `sprint`, `attack` (`attack_1/2/3`), `charge`, `skill_e`, `ult_q`, `dash`, `hurt` (flash 2 pha trắng → đỏ), `downed` (quỳ/ngã gục + `"GỤC!"`), `revive` (cột sáng lăng kính), `sit_rest` (ngồi nghỉ thu kiếm) | Đầy đủ `onHitFrame`, `onVfxFrame`, `onFootstep`, `onAfterimage`, `onAudioCue`, `onIFrameEnd` |
| **4 Hướng & Paper-Doll 5 Ô** | `down / up / left / right` (giữ hướng sáng trên-trái `[-1, -1]` đồng nhất, fix lỗi lật quay lưng của G0 `left`); đủ 5 ô `helmet`, `armor`, `weapon`, `boots`, **`accessory`** (vào thẳng cache key & depth-sort phía trước khi quay hướng `up`) | Neo đúng tâm chân `(footX, footY)` và `PRISM_KNIGHT_HITBOX_RADIUS = 5.5 px` |
| **Chữ Canvas Tiếng Việt** | `vnCanvasFont.draw(..., "GỤC!")` (`src/vfx/vnCanvasFont.ts`) | Hiển thị sắc nét đầy đủ dấu `'Ụ'` (khắc phục lỗi `"G C"` ở G0) |
| **Plugin `/dev/vfx`** | `src/dev/previews/g4-entities.preview.ts` (auto-discovery qua `import.meta.glob`) | Chọn 12 state / Auto Cycle, 4 hướng / All 4 Dirs, bậc `+0/+5/+10`, 5 ô Paper-Doll, vòng Hitbox `5.5 px`, Event indicator `onHitFrame`, đối chiếu G0 vs G4 |

---

## 2. Nguồn Tham Chiếu & Giấy Phép

1. **Core 3D-Rigged Pixel Renderer & Palette (`src/vfx/pixelfx/core/rig.js`, `pixelfxHeroModels.ts`):**  
   - **MIT License** — Pixelfx procedural rig (Patch & Hugo Duprez) & PixTel Hero Preset System (`CLASS_VISUAL_PRESETS`).
2. **Procedural Pixel Buffer, Rim Light & Selout (`src/graphics/pixelCraft.ts`):**  
   - **MIT License** — Bộ dựng `PixelBuf` nội bộ PixTel (`litEllipse`, `litCapsule`, `smoothEdge`, `applyRimLight`, `applySelout`) dùng cho các pose điêu khắc mặt đất `downed` (`4f`), `sit_rest` (`4f`), `accessory` sprites và vệt chém `smear` (`115°–165°`).
3. **Vietnamese Canvas Pixel Font (`src/vfx/vnCanvasFont.ts`, `src/vfx/pixelfx/core/font.js`):**  
   - **MIT License** — Hệ thống glyph cache tiếng Việt nội bộ PixTel (134 ký tự có dấu).
4. **Dữ liệu Class & Trang bị (`src/data/classes.ts`, `src/data/items.ts`, `src/data/elements.ts`):**  
   - **MIT License** — Nội bộ PixTel (`prism_knight`, 5 ô Paper-Doll & bảng màu 8/9 nguyên tố).
