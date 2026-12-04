# PIXTEL — Ghi Công & Nguồn Tham Khảo Mỹ Thuật (`docs/CREDITS.md`)

## 1. Chính Sách Bản Quyền Bắt Buộc

1. **Tài sản trực tiếp trong game:** Mọi sprite NPC, rương, trụ sắc màu, portal, mỏ khoáng sản, bia ký, bệ thử thách, nhà cửa và tileset của **PixTel** đều được **tự dựng mới 100% bằng mã nguồn procedural trong repository** (`src/graphics/pixelCraft.ts`, `src/graphics/worldSprites.ts`, `src/graphics/heroSprites.ts`, `src/graphics/pixelfxHeroModels.ts`, `scripts/generate_codixel_assets.mjs`), thuộc quyền sở hữu của dự án PixTel (giấy phép `MIT`).
2. **Không sao chép tài sản độc quyền:** Tuyệt đối không trích xuất, đồ lại từng pixel (trace), hay tái sử dụng sprite/model từ game thương mại hoặc nguồn không rõ giấy phép.
3. **Chỉ học phong cách từ nguồn tự do (CC0):** Các bộ asset bên dưới chỉ được sử dụng làm **tài liệu nghiên cứu tỷ lệ, bố cục bóng đổ, bảng màu và khả năng đọc ở độ phân giải 16×16 / 24×24**, hoàn toàn nằm trong phạm vi **CC0 1.0 Universal (Public Domain)**.

---

## 2. Nguồn Tham Khảo Học Phong Cách (CC0 — Không Sao Chép Trực Tiếp)

| Tên Asset Pack | Tác giả | Link gốc | Giấy phép | Nội dung học hỏi cho PixTel |
|---|---|---|---|---|
| **Tiny Dungeon** | Kenney | https://kenney.nl/assets/tiny-dungeon | **CC0 1.0 Universal** (Public Domain, dùng thương mại không bắt buộc ghi công) | Tỷ lệ vật thể 16×16 tối giản, khoảng trống đọc hình (silhouette) giữa rương, tường, cửa và nhân vật trên lưới ô vuông |
| **16x16 DungeonTileset II** | 0x72 | https://0x72.itch.io/dungeontileset-ii | **CC0 1.0 Universal** (Public Domain, dùng thương mại không bắt buộc ghi công) | Độ tương phản ánh sáng góc 3/4, cách phối rêu/nứt trên cột đá, tỷ lệ nhân vật mảnh cao và hoạt ảnh nhún nhịp 4 frame |
| **Ninja Adventure Asset Pack** | Pixel-Boy | https://pixel-boy.itch.io/ninja-adventure-asset-pack | **CC0 1.0 Universal** (Public Domain, dùng thương mại không bắt buộc ghi công) | Phối màu RPG top-down ấm áp, thiết kế nhà cửa/bảng thông báo/cổng đá và trạng thái đóng–mở của rương báu |
| **Coins & Gems & Chests & More** | greatdocbrown | https://greatdocbrown.itch.io/ | **CC0 1.0 Universal** (Public Domain, dùng thương mại không bắt buộc ghi công) | Cách cắt khối ánh sáng trên ngọc đa diện nhỏ, phân tầng kim loại rương gỗ và vật phẩm rơi lấp lánh |

---

## 3. Thư Viện, Engine & Font Mã Nguồn Mở Đang Dùng Trong PixTel

| Thành phần | Tác giả / Nguồn | Link / Vị trí trong repo | Giấy phép & Điều kiện ghi công | Vai trò trong game |
|---|---|---|---|---|
| **pixelfx** (2D/2.5D VFX & Skeletal Rig Engine) | Patch & Hugo Duprez | https://github.com/patch-gg/pixelfx · `.agents/skills/pixelfx/LICENSE` · `src/vfx/pixelfx/core/` | **MIT License** (giữ nguyên thông báo bản quyền & giấy phép) | Bộ khung xương 2.5D (`rig.js`), hai lớp màu + sáng cộng tính (`color` + `light`) cho nhân vật, NPC và hiệu ứng kỹ năng |
| **codixel** (Procedural Pixel Art Engine) | mankidev | `.agents/skills/codixel/LICENSE` · `src/graphics/pixelCraft.ts` | **MIT License** (giữ nguyên thông báo bản quyền & giấy phép) | Công cụ dựng `hueRamp`, `P.Gem` dò tia đá quý, `smoothEdge`, `rimLight`, `selout` cho icon, rương, tinh thể và quái |
| **Pixelify Sans (Variable Font)** | The Pixelify Sans Project Authors | https://github.com/eifetx/Pixelify-Sans · `public/licenses/Pixelify-Sans-OFL.txt` | **SIL Open Font License 1.1** (giữ nguyên file `OFL.txt` khi phân phối) | Font chữ pixel hỗ trợ đầy đủ tiếng Việt có dấu cho HUD, UI và biển hiệu thế giới |
| **SFX 16-bit Procedural Seeds** | Tự tổng hợp cho PixTel | `scripts/convert_sfx.py` · `public/sfx/` | **CC0 / Tự sinh trong dự án** | 16 âm thanh 16-bit chuẩn 22050 Hz Mono không vướng bản quyền ngoài |

---

*Cập nhật lần cuối: 2026-12-04 — Khởi tạo cho PHASE ĐỒ HỌA PixTel. Mọi nguồn tham khảo hoặc asset bổ sung ở các PR tiếp theo phải được ghi đầy đủ vào bảng trên trước khi merge.*
