# PIXTEL v4.5.3 — Non-Circular PixelFX VFX Overhaul (Zero Concentric Rings)

Bản đại tu toàn bộ **12 hiệu ứng `pixelfx`** từng dùng nhiều vòng tròn đồng tâm (`p.ring` / `p.glowRing`) thành **12 khối hình học & điêu khắc pixel-art khác biệt hoàn toàn** (cột lốc xoáy, đồng hồ cát vỡ X-rift, vương miện nanh huyết ngọc, khe nứt hư không, măng nham hổ phách, cánh bướm 4 cánh, lưới nhện lục giác, lưỡi sóng V-chevron, sao 6 cánh lăng kính...).

- **Hiệu năng:** 100% module đạt chuẩn `pixelfx/scripts/check.mjs` (**12/12 PASS · 0 warning · `< 2ms/frame`**).
- **Kỹ thuật:** Dual-buffer (`color` + `light`), 100% deterministic (`Rng` có seed, zero `Math.random`), one-shot kết thúc rỗng sạch hoàn toàn tại `t = duration`, `chroma-vortex` loop liền mạch 100%.

---

## 1. Bảng Tổng Hợp 12 Hình Khối Phi-Tròn (Peak Silhouettes)

![12 Non-Circular PixelFX Silhouettes](./assets/v453_non_circular_vfx_gallery.png)

---

## 2. Batch 1 — 4 Trang Bị Độc Bản (Refreshed Contact Sheet)

So với bản cũ (3/4 hiệu ứng là vòng tròn lan tỏa), toàn bộ 4 hiệu ứng trang bị Batch 1 nay đều có hình khối đặc trưng riêng:

| Module | Hình Khối Cũ (Tròn) | Hình Khối Mới (Phi-Tròn · Zero Ring) |
|---|---|---|
| `pixtel/b1_item_refract_lance` | Lăng kính tách 3 tia | Giữ nguyên lăng kính tách 3 tia khúc xạ |
| `pixtel/b1_item_tempest_astrolabe` | Vòng chấm thu lại → vòng xung kích vàng | **Khung la bàn chữ thập kim cương nén vào → Cột lốc xoáy đứng + sét 3 nhánh chẻ trời** |
| `pixtel/b1_item_chrono_disruptor` | Mìn tròn + vòng cảnh báo chấm + vòng bát giác | **Lõi đồng hồ cát pha lê + 4 ngoặc vuông `[ ]` khóa mục tiêu → Vết nứt kính chữ X + tinh thể băng thời gian + thanh glitch RGB ngang** |
| `pixtel/b1_item_crimson_ward` | Vòng máu đôi kèm 8 tia | **Vương miện 7 nanh huyết ngọc Gothic mọc từ khe đất nứt + cặp nhát chém chéo chữ X đỏ-tím** |

![Batch 1 Item VFX Contact Sheet — Non-Circular](./assets/batch1_items_vfx_sheet.png)

### Ảnh Động GIF Trực Tiếp (Batch 1 Items)

| Refract Lance | Tempest Astrolabe | Chrono Disruptor | Crimson Ward |
|---|---|---|---|
| ![Refract Lance](./assets/batch1_item_b1_wpn_refract_lance_fx.gif) | ![Tempest Astrolabe](./assets/batch1_item_b1_wpn_tempest_astrolabe_fx.gif) | ![Chrono Disruptor](./assets/batch1_item_b1_wpn_chrono_disruptor_fx.gif) | ![Crimson Ward](./assets/batch1_item_b1_arm_crimson_ward_fx.gif) |

---

## 3. 8 Hiệu Ứng Quái Batch 1 & Chiến Đấu Cốt Lõi (8-Frame Contact Sheet)

| Module | Hình Khối Mới (Zero `p.ring` / `p.glowRing`) |
|---|---|
| `pixtel/b1_mob_chrono_arbiter` | Khe nứt dọc thời-không + cặp lưỡi hái kim đồng hồ chém chéo + khung kim cương (chế độ `implosion`: 4 kìm chevron ép tâm → sao 8 cánh) |
| `pixtel/b1_mob_amber_crucible` | Cột phun nham thạch đứng + 5 măng pha lê hổ phách + vết nứt dung nham dưới sàn (`slag_cone`: 3 đợt sóng chữ V + cặp măng hổ phách) |
| `pixtel/b1_mob_zephyr_moth` | Đôi cánh bướm 4 cánh đuôi én khép tụ rồi bung mở thành bão gió phát quang kèm vảy sáng |
| `pixtel/b1_mob_prism_arachnid` | Mạng nhện lăng kính lục giác kèm tia sét vàng giật dọc nan lưới (xóa nốt `glowRing` ở chế độ `pulse`) |
| `pixtel/ember-nova` | Vương miện 5 lưỡi lửa lò rèn cuộn trào + khe nứt dung nham + mảnh đá cháy nảy vật lý |
| `pixtel/chroma-vortex` | Lõi bát diện pha lê xoay (loop 100%) + 4 ngoặc góc kim cương xoay ngược + 4 nhánh chong chóng gấp khúc |
| `pixtel/sonic-wave` | 4 lưỡi sóng âm chữ V sắc lẹm (`>>>>`) bay nối tiếp kèm vệt kim tốc độ Mach |
| `pixtel/prism-storm` | 4 phi tiêu shuriken cầu vồng xoay quanh 4 tháp pha lê → vỡ bung thành lưới sao 6 cánh lăng kính |
| `pixtel/leaf-storm` | Đôi dải lốc ngọc bích xoắn + 4 vệt gió tiếp tuyến sắc + lá dao tam giác (xóa `glowRing`) |

![8 Redesigned Mob and Combat Non-Circular VFX Contact Sheet](./assets/v453_mob_combat_non_circular_vfx_sheet.png)
