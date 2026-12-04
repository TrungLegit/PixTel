# PIXTEL — Quy Chuẩn Mỹ Thuật 16-Bit (`docs/ART_STYLE.md`)

Tài liệu quy chuẩn đồ họa thống nhất cho toàn bộ **PHASE ĐỒ HỌA** (NPC, rương, trụ sắc màu, portal, mỏ khoáng sản, bia ký, bệ thử thách, bảng thông báo và vật thể môi trường) trong **PixTel**.

---

## 1. Khung Hình, Tỷ Lệ & Ràng Buộc Kỹ Thuật Bất Biến

- **Độ phân giải Canvas gốc:** `480 × 270` (`imageSmoothingEnabled = false`), lưới ô `TILE_SIZE = 16 px`.
- **Góc nhìn:** Top-down 3/4 cổ điển JRPG (thấy mặt trên và mặt trước vật thể theo tỷ lệ `~0.65:0.35`).
- **Ràng buộc Hitbox & API:**
  - **Không thay đổi** tâm tọa độ thế giới `(tx * 16 + 8, ty * 16 + 8)`, bán kính tương tác `INTERACT_RANGE = 32 px` (`src/world/interactables.ts`), va chạm `WorldBuilding.halfW / halfH` và `WorldProp.radius` (`src/world/worldMap.ts`), hay chữ ký hàm công khai hiện có.
  - Mọi sprite mới neo theo **điểm chân (bottom-center pivot)** trên đường sàn mặt đất (`drawList` sort theo trục `y`).

---

## 2. Quy Tắc Ánh Sáng, Đường Nét & Bóng Đổ

1. **Nguồn sáng duy nhất:** Chiếu từ góc **trên-trái (`dir = [-1, -1]`)**. Mặt trái và đỉnh vật thể luôn sáng hơn mặt phải và đáy.
2. **Dải màu dịch sắc độ (`Hue-Shifted Ramp`):**
   - Không dùng dải đơn sắc tăng/giảm độ sáng thuần túy.
   - Bậc tối dịch pha lạnh về lam/tím (`~240°`); bậc sáng dịch pha ấm về vàng kem (`~56°`), bão hòa cao nhất ở bậc trung tính (`4–5` nấc màu cho mỗi chất liệu).
3. **Đổ bóng mảng gọn & Dither tiết chế (`Band + Bayer 4×4`):**
   - Dùng các mảng màu phẳng rõ khối; chỉ chèn dither Bayer `4×4` trên một dải mảnh (`strip = 0.16–0.22`) tại đường giao giữa hai mảng lớn trên bề mặt cong/đá/lá. Không rắc nhiễu ngẫu nhiên từng pixel.
4. **Viền chọn lọc & Viền bắt sáng (`Rim Light + Selout`):**
   - Áp `applyRimLight` (`1 px` sáng dọc mép hướng về `[-1, -1]`) **trước** khi bọc `applySelout`.
   - Tuyệt đối không dùng đen tuyền `#000000` để viền toàn bộ; màu viền lấy từ bậc tối của chính chất liệu ở phía sáng (`litOutline`) và mực tím/lam trầm (`#100c18` – `#181426`) ở phía khuất sáng (`shadeOutline`).
5. **Bóng tiếp đất (Ground Contact Shadow):**
   - Elip dẹt tối mờ `rgba(8, 10, 20, 0.34–0.40)` nằm đúng dưới chân vật thể, chiều rộng bằng `75–90%` chân đế để gắn chặt vật thể xuống nền gạch/cỏ.
6. **Đồng bộ Trạng Thái Thế Giới Vô Sắc ↔ Khôi Phục (`Bleached ↔ Restored`):**
   - Vật thể nằm ngoài vùng đã khôi phục tự động dùng biến thể **Bleached** (khử bão hòa ngả tro lam lạnh, tắt hạt phát sáng ma thuật), và rực sáng trở lại khi Trụ Sắc Màu gần đó được đánh thức.

---

## 3. Bảng Màu Chuẩn Theo 6 Phẩm Chất (`Rarity`)

Áp dụng thống nhất cho **Rương Kho Báu**, **Rương Trụ Sắc Màu**, **Đài Gacha**, **Đế Trang Bị Rơi** và hiệu ứng **Hover/Phát Sáng** (khớp `RARITY_INFO` trong `src/data/items.ts`):

| Phẩm chất (`Rarity`) | Màu chuẩn (`HEX`) | Chất liệu thân & khung viền | Đá / Ấn tâm & Hiệu ứng |
|---|---|---|---|
| `common` (Thường) | `#cbd5e1` | Gỗ sồi sáng + đai sắt rèn xám thép | Khóa sắt trơn, ánh lóe trắng nhẹ khi hover |
| `uncommon` (Hiếm Nhẹ) | `#4ade80` | Gỗ xanh rêu trầm + đai đồng thau ngả lục | Ngọc lục bảo mài vát, đom đóm xanh lục nhẹ |
| `rare` (Quý Hiếm) | `#60a5fa` | Gỗ tuyết tùng lam đậm + đai bạc sáng | Tinh thể lam `P.Gem`, tia sáng xanh dương |
| `epic` (Sử Thi) | `#c084fc` | Gỗ mun tím hoàng gia + nẹp vàng ròng | Đá thạch anh tím đa diện, quầng tím lơ lửng |
| `cursed` (Nguyền Rủa) | `#f43f5e` | Gỗ cháy than đen + thép gai đỏ thẫm | Mắt hồng ngọc rực, khói đỏ/tím bốc nhẹ |
| `legendary` (Huyền Thoại) | `#facc15` | Gỗ sơn mài đỏ/vàng + giáp kim cương vàng | Lăng kính cầu vồng đa sắc, hào quang sao xoay |

---

## 4. Bảng Màu Theo 9 Bản Đồ / Quần Xã & 8 Nguyên Tố

Áp dụng cho **17 Trụ Sắc Màu / Hồi Máu**, **16 Cổng Dịch Chuyển (Portal)**, **Mỏ Khoáng Sản**, và **8 Trụ Totem Đấu Trường** (khớp `src/data/worldConfig.ts`, `src/data/maps.ts`, `src/data/elements.ts`):

### 4.1. Theo 9 Bản Đồ (Trụ Sắc Màu & Cổng Portal)
| Bản đồ (`MapId`) | Màu tinh thể / cổng | Họa tiết & Hiệu ứng đặc trưng |
|---|---|---|
| `town` (Thị Trấn Khởi Nguyên) | Lục lam + Vàng (`#5ef2ff` / `#ffe066`) | Đá hoa cương sáng, nhẫn lăng kính quay + hào quang cầu vồng dịu |
| `meadow` (Đồng Cỏ Xám) | Xanh ngọc (`#70f0b4`) | Đá rêu xanh, lá cỏ & đốm hoa vàng bay lên |
| `quartz` (Rừng Thạch Anh) | Lục lam pha lê (`#5ef2ff`) | Bệ thạch anh nhiều cạnh, tia khúc xạ băng lam |
| `amber` (Hầm Mỏ Hổ Phách) | Hổ phách rực (`#ffb347`) | Đá bazan nứt, tàn lửa cam bay chậm |
| `ruins` (Phế Tích Vô Sắc) | Đỏ tím hư vô (`#ff6688` / `#b266ff`) | Khối phù văn cổ xoay lệch pha, tia glitch tím |
| `marsh` (Đầm Lầy Mù Sương) | Ngọc bích rêu (`#45a08a`) | Cọc gỗ mục phủ rêu, bọt khí sương mù xanh |
| `beach` (Bãi Biển San Hô) | Xanh biển (`#64d9e8`) | San hô hồng/ngọc, hạt bọt sóng lấp lánh |
| `ice_cave` (Hang Băng Lam) | Băng tuyết (`#72bfff`) | Nhũ băng trong suốt, tinh thể tuyết xoay chậm |
| `volcano` (Núi Lửa Tro Đỏ) | Dung nham (`#ff6347`) | Đá obsidian nung đỏ, mạch dung nham cuộn |

### 4.2. Theo 8 Nguyên Tố (Trụ Totem Đấu Trường The Eraser)
- `fire` `#ff5533` (ngọn lửa bập bùng) · `ice` `#38e8ff` (mũi băng sắc) · `nature` `#44ee88` (dây leo phát sáng) · `volt` `#ffee44` (vòng cung sét nhỏ) · `void` `#b266ff` (lõi hút tối viền tím) · `chroma` `#ff66c4` (dải sắc độ đổi màu) · `wind` `#5ef2d6` (vòng xoáy khí xanh) · `quake` `#ff9933` (đĩa đá nứt phát sáng).

---

## 5. Hợp Đồng 3 Trạng Thái Bắt Buộc Cho Vật Thể Tương Tác

Mọi vật thể tương tác được (`NPC`, `Rương`, `Trụ`, `Portal`, `Mỏ`, `Bia Ký`, `Bệ Thử Thách`, `Bảng Thông Báo`, `Đài Class`) phải thể hiện rõ **3 trạng thái thị giác** mà không cần đọc chữ:

1. **Bình thường / Đang khóa (`Normal / Locked`):**
   - Hiển thị đầy đủ khối, bóng đổ và nhịp chuyển động nền nhẹ (idle breath, tinh thể nhấp nhô nhẹ).
   - Nếu **đang khóa** (ví dụ rương có xích khóa đỏ/tím, portal chưa đủ cấp `minLevel`), hiển thị dấu ấn khóa rõ ràng và giảm độ chói.
2. **Hover / Sẵn sàng tương tác `[F]` (`Active Target`):**
   - Kích hoạt khi vật thể là mục tiêu `nearestInteractable` (trong bán kính `32 px`) hoặc đang được trỏ chuột/khóa ngắm Mobile.
   - Bật **viền rim sáng vàng/lam (`1 px`)**, **4 góc ngắm pixel** đặt sát bóng chân đế, và tăng nhẹ cường độ ánh sáng lõi; NPC đồng thời **quay hướng nhìn về phía người chơi**.
3. **Đã dùng / Đã mở / Đã khai thác (`Used / Activated / Depleted`):**
   - **Rương:** Nắp mở ra sau, để lộ khoang tối bên trong còn ánh vàng/ngọc nhẹ.
   - **Trụ Sắc Màu / Totem:** Tinh thể bừng sáng màu bản đồ/nguyên tố, bay lơ lửng + xoay mảnh vệ tinh + vòng pad sáng dưới chân.
   - **Bia Ký / Bệ Thử Thách:** Ký tự cổ chuyển từ vàng cảnh báo sang **xanh ngọc bình yên (`#44ee88`)**, tắt dấu `!` nhảy.
   - **Mỏ Khoáng Sản (`!res.alive`):** Không biến mất vô hình mà để lại **gốc đá nứt vỡ** với vòng tiến độ hồi mọc mầm tinh thể ở gốc.

---

## 6. Chuẩn Kích Thước & Nguyên Tắc Animation / Hiệu Năng

### 6.1. Kích thước Canvas chuẩn theo nhóm
| Nhóm đối tượng | Kích thước chuẩn (1× pixel) | Số frame lặp |
|---|---|---|
| NPC Thị Trấn (Elian, Kael, Mira) | `30 × 34 px` (khớp Hero `rigScale: 0.62`) | `4` frame idle (`~2–3 Hz`) |
| Rương Kho Báu / Stash / Gacha | `24 × 22 px` (`Gacha: 32 × 34 px`) | `2–4` frame ánh sáng + trạng thái mở |
| Trụ Sắc Màu / Trụ Hồi Máu | `32 × 48 px` | `4` frame bob + mảnh quay |
| Trụ Totem Đấu Trường | `20 × 28 px` | `4` frame xung nguyên tố |
| Cổng Dịch Chuyển (Portal) | `34 × 38 px` | `4` frame xoáy không gian + hạt |
| Mỏ Khoáng Sản (Còn & Gốc vỡ) | `26 × 26 px` | `2` frame lấp lánh tinh thể |
| Bia Ký / Bệ Thử Thách / Bảng Tin | `20 × 28 px` – `28 × 30 px` | `2–4` frame xung rune |

### 6.2. Nguyên tắc Animation & Ngân sách Hiệu năng (PC yếu & Mobile PWA)
- **Nhịp điệu tự nhiên:** Chuyển động môi trường giữ nhịp chậm thanh lịch (`1.5–4 Hz`), dùng `Math.sin` / `P.ease` mượt theo pha, tránh nhấp nháy gắt.
- **Zero Per-Frame Allocation:** Toàn bộ sprite tĩnh và frame animation được **pre-bake vào offscreen `HTMLCanvasElement` (hoặc cache có giới hạn `Map`)** lúc khởi tạo bản đồ; vòng lặp `_render()` chỉ gọi `ctx.drawImage` và `globalCompositeOperation = "lighter"` (tắt `lighter` hoặc giảm mật độ hạt nếu phát hiện thiết bị yếu / toggle Compact).
- **Viewport Culling bắt buộc:** Bỏ qua vẽ mọi thực thể nằm ngoài khung nhìn `[camX - margin .. camX + VIEW_W + margin]`.
- **Giới hạn dung lượng Bundle:** Ưu tiên tổng hợp bằng mã nguồn procedural (`pixelCraft.ts` + `pixelfx/core`) như pipeline hiện có của PixTel; tổng tăng dung lượng bundle JS/CSS sau nén `< 25 KB` gzip, không đưa vào file PNG/3D thô chưa nén hàng MB.
