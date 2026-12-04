# PIXTEL — Nghiên Cứu Tham Chiếu Cơ Chế RPG & Vòng Lặp Giữ Chân (`docs/DESIGN_RESEARCH.md`)

> **Mục tiêu tài liệu:** Phân tích có hệ thống các cơ chế giữ chân người chơi, phân bổ nội dung theo cấp độ, thiết kế dungeon và vòng lặp kinh tế từ **MU Online**, **Soul Knight**, **Sea of Stars** và các RPG pixel tiêu biểu để **chuyển hóa thành thiết kế nguyên bản riêng cho PIXTEL (Aethel-16)**.
>
> **Cam kết bản quyền & nguyên bản tuyệt đối:** Chỉ học **cơ chế trừu tượng, nhịp độ và cấu trúc tiến trình**. Tuyệt đối **KHÔNG** sao chép bản đồ, tên riêng, nhân vật, lore, công thức số liệu độc quyền hay tài nguyên nghệ thuật có bản quyền. Toàn bộ hệ thống đề xuất dùng hoàn toàn bối cảnh nguyên bản của **PIXTEL** (*Nhiễu Trắng / Bleach, Lăng Kính Aethel-16, 9 Nguyên Tố & 28+1 Phản Ứng*).

---

## 1. Chẩn Đoán Hiện Trạng PIXTEL Trước Khi Tái Thiết Kế

Dựa trên cấu trúc hiện tại của PIXTEL (`v3.9-alpha`):

- **Điểm mạnh sẵn có đã vững:**
  - Hệ chiến đấu Action-RPG 2D sắc nét: *Just-Charge*, *Chroma Dodge*, *Bleach Shield*, `9` Nguyên Tố + `28+1` Phản Ứng, `41` Kỹ Năng Vũ Khí `[E]`, `16` Trang Bị Độc Lạ (`exoticItems.ts`) đổi cơ chế chiêu thức.
  - Hạ tầng server/live đầy đủ bất thường đối với một game indie web: Auth + Cloud Save (`64KB`), Gateway Shard + Instance (`<= 20` người/`instanceId`), Escrow Trade, Guild 4 cấp + Kho Bang + Nhiệm Vụ Tuần `UTC+7`, Hòm Thư an toàn, Điểm Danh `UTC+7`, Sự Kiện Live, Gift Code và `/wiki/`.
- **Khoảng trống cốt lõi khiến người chơi hết nội dung sớm:**
  1. **Cấu trúc tiến trình tuyến tính ngắn (20 cấp, 4 Boss):** Khi hạ xong `boss_xing_warden` (`meadow`), `boss_blight_root` (`quartz`), `boss_gilded_null` (`amber`/`ice_cave`) và `boss_the_eraser` (`ruins`, `recommendedLevel: 20`), người chơi không còn lý do quay lại bãi quái hay săn Boss nữa.
  2. **Thiếu dungeon có nhịp lặp & độ biến thiên:** Thế giới mở tĩnh 9 map chưa có phiên chơi nhanh dạng phòng ngẫu nhiên hay hầm ngục sự kiện theo khung giờ có đồng hồ đếm ngược, vé vào và bảng xếp hạng clear.
  3. **Thiếu bể hút kinh tế (Economy Sinks) dài hạn:** Vàng sau khi cường hóa `+7..+10` dễ bị tồn đọng; rớt đồ hiếm chỉ phụ thuộc bãi mở tĩnh nên thiếu động cơ quay lại mỗi ngày ngoài điểm danh.
  4. **Chưa có danh mục mục tiêu đa tầng (Daily / Weekly / Secret / Codex):** Khung LiveOps `[N]` mới có khung sự kiện mẫu, chưa gắn chặt với nhịp nhiệm vụ hằng ngày, bãi farm chuyên biệt và dungeon theo mùa.

---

## 2. Phân Tích Tham Chiếu Từng Tựa Game & Bài Học Rút Ra

### 2.1. MU Online — Cấu Trúc Bãi Săn, Sự Kiện Theo Giờ/Vé & Đuổi Set/Cường Hóa

| Khía Cạnh Cơ Chế | Cách MU Online Vận Hành | Lý Do Giữ Chân Người Chơi Lâu Dài | Cách Chuyển Hóa Nguyên Bản Vào PIXTEL |
| :--- | :--- | :--- | :--- |
| **Phân khu săn theo cấp & mục đích** | Bản đồ chia dải cấp hẹp; cùng 1 vùng có bãi quái mật độ dày để cày XP (*spot*), bãi quái trung bình rơi ngọc/vật liệu, và góc Boss mini/tinh anh. | Người chơi luôn biết chính xác **Lv X nên đứng đâu**, tạo cạnh tranh & hợp tác tổ đội trên bãi đẹp mà không phải đi lạc vô định. | Chia mỗi vùng chiến đấu PIXTEL thành **3 Phân Khu Săn Rõ Ràng** (Bãi Luyện Cấp dày quái, Mỏ/Khu Nguyên Liệu Rèn & Khảm, Lãnh Địa Tinh Anh rơi Chìa/Phôi Set), hiển thị dải cấp ngay trên World Map `[M]`. |
| **Sự kiện theo khung giờ / Vé vào** (*Kiểu Blood Castle / Devil Square / Chaos Castle*) | Cửa mở theo lịch cố định hoặc tiêu hao **Vé ghép từ nguyên liệu rơi ngoài bãi**. Có giới hạn thời gian căng thẳng (`10–15 phút`), mục tiêu rõ (vượt cầu phá cổng / sinh tồn theo sóng / loại trừ lẫn nhau), thưởng XP cực đại + trang bị hiếm. | Biến việc farm nguyên liệu ngoài map thành **"săn vé dự sự kiện"**, đồng thời tạo **"giờ hẹn cộng đồng"** để cả bang/server tập trung online cùng lúc. | Tự thiết kế 2 Dungeon Chu Kỳ của Aethel-16: **Pháo Đài Phai Sắc** (vượt ải phá phong ấn & bảo vệ Lõi Sắc Quang trong 10 phút) và **Quảng Trường Hỗn Sắc** (sinh tồn nhiều đợt quái đua điểm), vào theo khung giờ `UTC+7` hoặc tiêu hao **Ấn Tín / Vé Rèn**. |
| **Rủi ro & Phấn khích Cường Hóa / Set Đồ** | Ngọc cường hóa (`Bless/Soul`), độ lấp lánh tăng dần theo mốc (`+7`, `+9`, `+11`, `+13`), cộng với **Set Đồ kích hoạt nhiều dòng ẩn**. | Mỗi lần nâng mốc cao mang lại cảm xúc vỡ òa và giá trị kinh tế lâu dài cho nguyên liệu cấp thấp (người mạnh vẫn cần nguyên liệu rèn). | Kết hợp Lò Rèn Kael hiện có với mốc **Thức Tỉnh Trang Bị (`+10` hiện tại → mở `+11..+15` dùng Tinh Chất World Boss + Pity bảo hiểm chống tụt đồ)** và nâng hệ **Set 3/4/6 món** (không xóa đồ, dùng pity & tiêu hao Vàng + Tinh Thể làm bể hút). |

---

### 2.2. Soul Knight — Nhịp Dungeon Ngẫu Nhiên Nhanh & Phối Đòn Đã Tay

| Khía Cạnh Cơ Chế | Cách Soul Knight Vận Hành | Lý Do Giữ Chân Người Chơi Lâu Dài | Cách Chuyển Hóa Nguyên Bản Vào PIXTEL |
| :--- | :--- | :--- | :--- |
| **Dungeon theo phòng/tầng gọn (Run-based)** | Mỗi lượt gồm vài tầng, mỗi tầng ~5–7 phòng nối bằng hành lang (Phòng Chiến Đấu, Phòng Kho Báu, Tượng Buff/Rèn, Boss Tầng). Mỗi run kéo dài 8–15 phút. | Vừa khít thời gian nghỉ trên web/mobile; mỗi lượt đều khác biệt nhờ bố cục phòng & chuỗi buff, tránh cảm giác cày lặp nhàm chán ở 1 tọa độ cố định. | Xây dựng **Khe Nứt Lăng Kính (Chroma Rift)** gồm 5 tầng/lượt dùng các *room template* 16-bit ghép có kiểm soát trên `WorldMap`, khóa cửa khi giao chiến từng phòng và mở cổng tầng tiếp theo khi dọn sạch quái. |
| **Lựa chọn Phước Lành (Buff) giữa các tầng** | Sau khi vượt tầng, người chơi chọn **1 trong 3 nâng cấp ngẫu nhiên** cộng hưởng trực tiếp với vũ khí/kỹ năng đang cầm (tăng đạn, nổ nguyên tố, giảm hồi chiêu, hút máu...). | Tạo câu chuyện ngắn **"lượt này build dị thế nào?"**, khiến ngay cả vũ khí tầm trung cũng trở nên bá đạo khi gặp đúng combo buff. | Bổ sung **3 Thẻ Sắc Quang (Prism Blessings)** cuối mỗi tầng Rift (cộng hưởng trực tiếp 9 Nguyên Tố, *Just-Charge*, *Chroma Dodge*, hoặc hiệu ứng *Exotic*), chỉ có hiệu lực trong lượt Dungeon đó. |
| **Biến số Phòng & Mutator Hằng Ngày** | Thêm phòng đặc biệt (Bệ hiến tế đổi máu lấy buff, Mỏ quặng, Rương bí mật) và điều kiện thử thách xoay vòng. | Giữ nhịp tim luôn cao: người chơi cân nhắc rủi ro giữa việc rẽ nhánh tìm Phòng Kho Báu hay đi thẳng gặp Boss khi máu đã cạn. | Thêm Phòng Tinh Anh, Bệ Tế Đổi Buff, Lò Rèn Mini Kael trong Rift, và **Điều Kiện Biến Dị Hằng Ngày** (VD: *Phản Ứng Khuếch Đại +40%, nhưng quái có Giáp Trắng*). |

---

### 2.3. Sea of Stars & Classic 16-Bit Pixel RPGs — Khám Phá Thế Giới, Bí Mật & Nhịp Combat Chủ Động

| Khía Cạnh Cơ Chế | Cách Sea of Stars / Pixel RPGs Vận Hành | Lý Do Giữ Chân Người Chơi Lâu Dài | Cách Chuyển Hóa Nguyên Bản Vào PIXTEL |
| :--- | :--- | :--- | :--- |
| **Phá Khóa Nguyên Tố Chủ Động & Canh Nhịp Đánh** | Quái chuẩn bị tung chiêu mạnh sẽ hiện chuỗi biểu tượng yếu điểm (*Locks*); người chơi phải phối kỹ năng đúng nguyên tố để **phá thế** trước khi đồng hồ đếm về 0. | Biến từng pha giao chiến với Tinh Anh & Boss thành bài toán chiến thuật thay vì bấm nút đánh thường vô thức (*spam LMB*). | PIXTEL v3.8 đã có sẵn *Counter Telegraph* & *Bleach Shield* phá bằng nguyên tố! Mở rộng cơ chế **Khóa Sắc Quang** lên Boss Dungeon & Tinh Anh: hiện 2–3 icon Nguyên Tố trên đầu Boss trước đòn tối thượng — kích hoạt đúng Phản Ứng Kép sẽ gây choáng nặng & rơi thêm nguyên liệu. |
| **Bí mật môi trường & Động lực quay lại map cũ** | Map chứa lối đi ẩn, bệ giải đố theo nguyên tố, bia cổ & nhiệm vụ phụ giải thích quá khứ của từng NPC/vùng đất; chỉ mở được hoàn toàn khi có kỹ năng/vật phẩm ở vùng sau. | Thế giới nhỏ nhưng có chiều sâu sống động; người chơi cấp 15 quay lại Đồng Cỏ Xám hoặc Bãi Biển San Hô vẫn thấy rương ẩn & bí mật mới để giải mã. | Gắn **Bệ Phong Ấn Nguyên Tố Ẩn** & **Nhiệm Vụ Bí Mật Đa Vùng** trên 9 map sẵn có (VD: cần khảm Hư Không hoặc Hỏa từ vùng Lv 10+ để mở Hầm Bí Mật dưới Thác Khởi Nguyên tại `meadow`). |
| **Nhiệm vụ phụ có nhân vật & cốt truyện dẫn vùng** | NPC thị trấn và trạm tiền tiêu không chỉ giao `"giết 5 Slime"`, mà có tuyến truyện nối tiếp, mở công thức Lò Rèn riêng hoặc mở điểm dịch chuyển tắt. | Tạo gắn kết cảm xúc với thế giới Aethel-16, biến phần thưởng nhiệm vụ thành công cụ mở khóa nội dung chứ không chỉ là `+100 Gold`. | Tái cấu trúc Quest thành **4 tầng**: Chính Tuyến mở vùng → Phụ Tuyến mở công thức/dịch chuyển → Ngày/Tuần giữ nhịp → Bí Mật giải mã lore Bia Ký & mở rương ẩn. |

---

## 3. Ma Trận Tổng Hợp Chuyển Hóa Vào PIXTEL

| Vấn Đề PIXTEL Cần Giải Quyết | Cơ Chế Tham Chiếu Học Tập | Tên Hệ Thống Nguyên Bản Trong PIXTEL | Vai Trò Trong Vòng Lặp |
| :--- | :--- | :--- | :--- |
| Hết nội dung sau Boss map 4 | Bãi spot theo cấp + Boss thế giới hồi sinh | **Phân Khu Săn + Boss Thế Giới Theo Lịch (`UTC+7`)** | Tạo nhu cầu quay lại thế giới mở & tụ họp tổ đội theo giờ cố định. |
| Thiếu phiên chơi ngắn có độ biến đổi | Dungeon phòng ngẫu nhiên + lựa buff | **Khe Nứt Lăng Kính (`Chroma Rift`, 5 tầng)** | Phiên chơi 8–12 phút Solo/Party mỗi ngày, build Thẻ Sắc Quang ngẫu nhiên. |
| Thiếu hoạt động sự kiện kịch tính có đồng hồ | Sự kiện vé hẹn giờ kiểu cổ điển | **Pháo Đài Phai Sắc & Quảng Trường Hỗn Sắc** | Tiêu hao Vé farm được từ bãi quái; đua thời gian/điểm trên BXH Dungeon. |
| Combat cần chiều sâu thay vì đứng im spam đánh | Canh nhịp + phá biểu tượng yếu điểm | **Khóa Phản Ứng Nguyên Tố & Phản Đòn** | Nâng giá trị của 9 Nguyên Tố + 16 Exotic + Co-op phối hệ trong Dungeon. |
| Nhiệm vụ & thế giới mở thiếu liên kết | Truyện phụ vùng + bí mật cần quay lại giải | **4 Tuyến Nhiệm Vụ (Chính / Phụ / Ngày-Tuần / Bí Mật)** | Dẫn đường mượt qua các vùng Lv 1→50+ & tăng khám phá môi trường. |
| Giữ chân dài hạn & Doanh thu sạch | Bộ Set đồ + Bộ sưu tập + Thẻ/Pass công bằng | **Bộ Set 4–6 Món · Bách Khoa Sưu Tầm · Cửa Hàng Sắc Quang (Non-P2W)** | Giữ người chơi nhiều tháng bằng sưu tập, thử nghiệm build & ngoại trang sạch. |

---

## 4. Ranh Giới Chống Sao Chép (Originality Checklist)

Khi chuyển từ nghiên cứu sang thiết kế (`docs/GAME_DESIGN.md`) và triển khai code ở Step 5, đội ngũ **PIXTEL** tuân thủ tuyệt đối 4 ranh giới sau:

1. **Không sao chép tên riêng:** Tuyệt đối không dùng tên *Lorencia, Devias, Blood Castle, Devil Square, Bless, Knight/Elf (MU)*, *Soul Knight biomes/heroes*, hay nhân vật/vùng của *Sea of Stars*. Toàn bộ tên gọi dùng hệ thống *Aethel-16, Thị Trấn Khởi Nguyên, Khe Nứt Lăng Kính, Pháo Đài Phai Sắc, Quảng Trường Hỗn Sắc, Mảnh Thất Sắc*.
2. **Không sao chép bố cục bản đồ & hình ảnh:** Dungeon sinh phòng dùng engine `TileRenderer` & palette 16-bit nội bộ của PIXTEL (`pixelCraft.ts`, `codixel-*`).
3. **Tôn trọng bản sắc cơ chế gốc của PIXTEL:** Mọi thiết kế mới đều phải xoay quanh **9 Nguyên Tố**, **28+1 Phản Ứng**, **4 Class** (`Prism Knight`, `Chroma Mage`, `Bit Rogue`, `Pixel Tinker`), và hệ thống co-op `instanceId` + server loot đang chạy ổn định ở Phase 2/3/4/7.
4. **Cân bằng thân thiện web/mobile (F2P Fair):** Mọi ngưỡng khó và kinh tế phải đảm bảo người chơi không nạp tiền vẫn tiếp cận được **100% map, boss, dungeon, trang bị set và thứ hạng kỹ năng**.
