# Nội Quy Cộng Đồng, Chống Gian Lận & Xử Phạt

Để **Aethel-16** luôn là sân chơi công bằng, thân thiện cho cả người chơi solo lẫn tổ đội Co-op & Bang Hội, mọi tài khoản tham gia máy chủ công cộng phải tuân thủ bộ nội quy dưới đây.

## Mục Lục Nhanh

- [1. Quy Tắc Ứng Xử & Định Danh Tài Khoản / Bang Hội](#1-quy-tac-ung-xu-dinh-danh-tai-khoan-bang-hoi)
- [2. Chống Gian Lận Trade Escrow & Kinh Tế Công Bằng](#2-chong-gian-lan-trade-escrow-kinh-te-cong-bang)
- [3. Quy Định 5 Kênh Chat & Ngôn Ngữ](#3-quy-dinh-5-kenh-chat-ngon-ngu)
- [4. Tự Bảo Vệ Với /block & Báo Cáo Vi Phạm Với /report](#4-tu-bao-ve-voi-block-bao-cao-vi-pham-voi-report)
- [5. Khung Hình Phạt: Mute (30 Giây – 7 Ngày), Thu Hồi & Khóa Tài Khoản](#5-khung-hinh-phat-mute-30-giay-7-ngay-thu-hoi-khoa-tai-khoan)

---

## 1. Quy Tắc Ứng Xử & Định Danh Tài Khoản / Bang Hội

- **Tôn trọng cộng đồng:** Giữ thái độ văn minh khi phối hợp Co-op `[P]`, giao lưu ở Thị Trấn, thảo luận Bang Hội `[G]` hoặc cạnh tranh Bảng Xếp Hạng.
- **Đặt tên hợp lệ:**
  - `Username` (`3–20` ký tự `A-Z0-9_`), **Tên Bang** (`3–24` ký tự) và **Tag Bang** (`[2–5]` ký tự) không được:
    1. Mạo danh Admin, Moderator, GM hoặc thông báo `HỆ THỐNG`.
    2. Chứa từ ngữ thô tục, thù ghét, phân biệt đối xử hoặc quảng cáo trang web độc hại.
    3. Cố tình giả tên gần giống thành viên/Bang Chủ khác nhằm trục lợi.

---

## 2. Chống Gian Lận Trade Escrow & Kinh Tế Công Bằng

Hệ thống kinh tế trong **PIXTEL** được bảo vệ bởi **Escrow giao dịch (`trade_audit_logs`)**, **Nhật ký Kho Bang (`guild_vault_logs`)** và **Server-Authoritative Loot/Event/GiftCode**. Nghiêm cấm các hành vi sau:

- **Lừa đảo giao dịch (Scam / Bait-and-Switch):**
  - Cố tình nhấp sửa đề nghị liên tục hòng đánh lừa đối phương bấm xác nhận nhầm, mạo danh bạn bè/Bang Chủ để vay đồ hoặc dụ người chơi mới chuyển trang bị giá trị cao với thông tin sai lệch.
  - Tự ý rao bán hoặc giao dịch vật phẩm/Vàng/tài khoản bằng tiền thật (RMT) hay hứa hẹn giao dịch ngoài game.
- **Khai thác lỗi & Can thiệp kỹ thuật (Exploit / Dupe / Cheat):**
  - Lợi dụng lỗi nhân bản vật phẩm (dupe), rút Kho Bang hoặc nhận thưởng sự kiện/Gift Code nhiều lần trái phép.
  - Dùng script spam API/WebSocket, giả mạo gói tin Co-op/tiến độ nhiệm vụ sự kiện hoặc can thiệp bộ nhớ client.

> [!IMPORTANT]
> Mọi giao dịch Trade Escrow, rút/gửi Kho Bang, roll Loot/Pity, đổi Gift Code và nhận thưởng Điểm Danh đều có **nhật ký kiểm toán vĩnh viễn phía server** và khóa `Idempotency-Key` chống race condition. Mọi dấu hiệu bất thường đều có thể được đối chiếu chính xác tới từng `uid` vật phẩm.

---

## 3. Quy Định 5 Kênh Chat & Ngôn Ngữ

Máy chủ Gateway áp dụng giới hạn tốc độ **`1.000ms / tin nhắn`** (`CHAT_RATE_LIMIT_MS`), bộ lọc nội dung và cơ chế kiểm duyệt xuyên suốt `Thế Giới`, `Khu Vực`, `Tổ Đội`, `Bang Hội` và `Thì Thầm`:

- **Không Spam / Flood:** Không gửi lặp một nội dung liên tiếp trên kênh `Thế Giới` hoặc `Khu Vực` làm trôi thông báo của người chơi khác.
- **Không Link Độc Hại / Phishing:** Cấm phát tán đường dẫn lừa đảo chiếm đoạt tài khoản Supabase, mã độc hoặc nội dung lôi kéo nạp tiền trái phép.
- **Không Quấy Rối / Doxxing:** Cấm tiết lộ thông tin cá nhân của người khác, đe dọa hoặc liên tục gửi Thì Thầm (`whisper`) quấy rối sau khi đã bị yêu cầu dừng lại.

---

## 4. Tự Bảo Vệ Với /block & Báo Cáo Vi Phạm Với /report

Nếu gặp người chơi có hành vi quấy rối, spam hoặc nghi ngờ lừa đảo, hãy xử lý theo 2 bước ngay trong khung Chat:

1. **Chặn ngay lập tức để tránh phiền nhiễu:**
   ```text
   /block <username>
   ```
   Người bị chặn sẽ không thể gửi tin nhắn tới bạn và bị ẩn `presence` trên bản đồ (gỡ chặn bằng `/unblock <username>`, xem danh sách bằng `/blocked`).
2. **Gửi báo cáo chính thức kèm lý do rõ ràng:**
   ```text
   /report <username> <lý do chi tiết tối thiểu 5 ký tự>
   ```
   - Mô tả ngắn gọn hành vi vi phạm, thời điểm, kênh chat hoặc chi tiết giao dịch nghi vấn.
   - Server giới hạn tối đa **`5 báo cáo / giờ / tài khoản`** để tránh spam báo cáo sai sự thật. Cố tình lạm dụng `/report` quấy phá người vô tội cũng sẽ bị xử phạt.

---

## 5. Khung Hình Phạt: Mute (30 Giây – 7 Ngày), Thu Hồi & Khóa Tài Khoản

Moderator xử lý vi phạm dựa trên nhật ký báo cáo (`chat_reports`) và lịch sử kiểm toán server theo khung bậc tăng nặng:

| Mức Độ | Hành Vi Điển Hình | Hình Thức Xử Lý |
| :--- | :--- | :--- |
| **Mức 1 — Nhẹ** | Spam nhẹ kênh Thế Giới/Khu Vực, từ ngữ thiếu chuẩn mực lần đầu | **Mute Chat ngắn hạn (`30 giây` – `30 phút`)** + nhắc nhở |
| **Mức 2 — Trung Bình** | Tái phạm spam, chửi bới/quấy rối người chơi, đặt tên/Bang không phù hợp | **Mute Chat có thời hạn (`1 giờ` – `7 ngày`)**, buộc đổi tên/Tag |
| **Mức 3 — Nghiêm Trọng** | Dụ dỗ scam Trade, mạo danh BQT/Bang Chủ, lạm dụng bug sự kiện/Gift Code | **Mute tối đa `7 ngày`** + **thu hồi tài sản/điểm sai phạm** hoặc **khóa tài khoản** |
| **Mức 4 — Đặc Biệt Nghiêm Trọng** | Tấn công hạ tầng, hack/exploit dupe đồ có hệ thống, phát tán link phishing | **Khóa tài khoản vĩnh viễn** và chặn quyền truy cập Gateway |

> [!NOTE]
> Trong thời gian bị **Mute**, bạn vẫn có thể chơi và làm nhiệm vụ bình thường, nhưng mọi nỗ lực gửi tin nhắn sẽ bị Gateway từ chối kèm thông báo rõ thời hạn hết Mute.
