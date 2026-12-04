# Hướng Dẫn Đóng Góp Vào PIXTEL (`CONTRIBUTING.md`)

Tài liệu này quy định quy trình thiết lập môi trường local, nguyên tắc phối hợp nhóm (Team Vibe-Code), kiểm tra bắt buộc trước khi tạo PR/commit và chuẩn đóng góp nội dung Wiki cho dự án **PIXTEL**.

---

## 1. Cài Đặt Môi Trường Local

Yêu cầu **Node.js >= 20.0.0** (khuyến nghị v22+) và `npm` (tùy chọn `python3` nếu chạy lại pipeline âm thanh `npm run sfx` hoặc Project Brain).

```bash
# 1. Clone repository và di chuyển vào thư mục dự án
git clone https://github.com/TrungLegit/PixTel.git
cd PixTel

# 2. Cài đặt toàn bộ dependencies (Vite, TypeScript, tsx, PeerJS, ws, Pixelify Sans...)
npm install

# 3. Tạo file biến môi trường local từ mẫu (.env được gitignore, KHÔNG bao giờ commit)
# Windows PowerShell:
Copy-Item .env.example .env
# macOS / Linux:
cp .env.example .env
```

### Lưu Ý Cấu Hình `.env` (Từ `.env.example`)

- **Frontend (`VITE_*`):** `VITE_API_URL`, `VITE_WS_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. Có thể để trống cấu hình Supabase khi chỉ chạy chế độ Guest / offline local.
- **Backend Only (Tuyệt đối KHÔNG đưa vào `VITE_*` hay code frontend):** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, `MAINTENANCE_TOKEN`, `ALLOWED_ORIGINS`, `PORT`.
- Chạy phát triển hàng ngày:
  - `npm run dev` — khởi chạy Vite client tại `http://127.0.0.1:5173/`
  - `npm run server` — đóng gói và chạy máy chủ REST + Dedicated WebSocket tại `127.0.0.1:8787`

---

## 2. Quy Trình Làm Việc & Bảo Toàn Lịch Sử

### 2.1. Phân Nhánh Theo Hạng Mục Checklist

- Thực hiện **1 nhánh / 1 PR cho mỗi hạng mục trong `docs/PROGRESS.md`** (hoặc mỗi task rõ ràng, ví dụ `feat/phase6-guides`, `fix/trade-timeout`).
- Không gộp nhiều thay đổi không liên quan vào cùng một nhánh; luôn kiểm tra `git status` và `git diff --check` trước khi commit.

### 2.2. Quy Tắc Bắt Buộc Với `DEV_LOG.md`

1. **Đọc trước khi code:** Luôn đọc mục **Trạng Thái Hiện Tại** và **3–5 bản ghi mới nhất** trong [DEV_LOG.md](DEV_LOG.md) cùng [docs/PROGRESS.md](docs/PROGRESS.md) để nắm đúng giai đoạn hiện tại và tránh xung đột.
2. **Ghi ngay sau khi xong:** Sau mỗi tính năng, bản sửa lỗi hoặc refactor đáng kể, chèn **1 bản ghi mới lên ĐẦU** mục `## Nhật Ký Cập Nhật` theo đúng **Template Chuẩn** trong `DEV_LOG.md` (nêu rõ thời gian, tác giả, nhánh/commit, việc đã làm, file đã sửa, kết quả kiểm tra, lưu ý handoff và bước tiếp theo).
3. **Không xóa lịch sử:** Không bao giờ xóa hoặc ghi đè các bản ghi cũ (luôn sắp xếp *newest-first*) và luôn commit `DEV_LOG.md` cùng thay đổi code.

### 2.3. Quy Tắc Bộ Nhớ Đồ Thị Project Brain (`.brain/`)

Dự án sử dụng **Project Brain** tại `.brain/`. Mọi thao tác đều chạy qua CLI (tuyệt đối **không tự sửa tay** `.brain/nodes.jsonl` hoặc `.brain/edges.jsonl`):

```bash
# 1. Đầu phiên làm việc: đồng bộ trạng thái & đọc .brain/INDEX.md
python .agents/skills/project-brain/scripts/brain.py sync

# 2. Tìm ngữ cảnh theo từ khóa trước khi mở nhiều file
python .agents/skills/project-brain/scripts/brain.py query "<keywords>" --depth 0 --budget 2000

# 3. Sau khi tạo/sửa/xóa file: cập nhật tóm tắt và liên kết
python .agents/skills/project-brain/scripts/brain.py touch <path> --summary "<1-2 câu>" --link <node_id>[:edge_type]

# 4. Sau quyết định thiết kế / phát hiện bug: ghi note
python .agents/skills/project-brain/scripts/brain.py note --type decision|bug|thought|task --title "..." --summary "..." --link <node_id>[:edge_type]

# 5. Cuối phiên làm việc: kiểm tra và tạo digest
python .agents/skills/project-brain/scripts/brain.py lint
python .agents/skills/project-brain/scripts/brain.py digest
```

---

## 3. Checklist Kiểm Tra Bắt Buộc Trước Khi Commit / Mở PR

Mọi PR chạm tới dữ liệu game, logic gameplay, server hoặc Wiki phải vượt qua toàn bộ bộ lệnh sau (exit code `0`):

| Thứ Tự | Lệnh Kiểm Tra | Mục Đích |
| :---: | :--- | :--- |
| `1` | `npm run export:map-drops` | Xuất & kiểm tra ma trận rơi đồ 9×4 ra `public/data/map-drops.json` & `.csv` (`0` gaps). |
| `2` | `npm run build:wiki` | Chạy `npm run export:wiki` + `npm run export:wiki-seo` sinh `wiki-catalog.json`, `wiki-changelog.json`, `sitemap.xml` & `robots.txt` không lệch nguồn. |
| `3` | `npm run typecheck` | Kiểm tra kiểu TypeScript nghiêm ngặt cho cả client (`tsconfig.json`) và server (`tsconfig.server.json`). |
| `4` | `npm test` | Chạy toàn bộ feature test tự động (kèm `npx tsx tests/phase6WikiTests.ts`, `phase6ShellTests`, `phase6AutogenTests`, `phase6GuidesTests`, `phase6LiveSeoTests`). |
| `5` | `npm run build` | Build production Vite + PWA ra `dist/` (bao gồm entry `/wiki`). |
| `6` | `npm run build:server` | Đóng gói server Node REST + WebSocket ra `dist-server/coopServer.mjs`. |
| `7` | `node scripts/check-secrets.mjs` | Quét toàn bộ file theo dõi để chắc chắn không rò rỉ private key / token / `service_role` JWT. |
| `8` | `git diff --check` | Kiểm tra không có trailing whitespace hoặc dấu conflict bị sót. |

> [!IMPORTANT]
> Không sửa tay các file JSON sinh tự động (`public/data/map-drops.json`, `public/data/wiki-catalog.json`) nếu không chạy lại đúng script sinh (`npm run export:map-drops` / `npm run build:wiki`), vì bộ test sẽ từ chối khi phát hiện sai lệch (drift).

---

## 4. Chuẩn Đóng Góp Hướng Dẫn Wiki (`docs/wiki-guides/*.md`)

Các bài hướng dẫn người chơi bằng tiếng Việt được lưu bản gốc tại `docs/wiki-guides/*.md` và nạp an toàn vào Wiki thông qua `src/wiki/guidesData.ts` + bộ render chống XSS `src/wiki/markdownRenderer.ts`.

### 4.1. Quy Chuẩn Nội Dung & Đối Chiếu Mã Nguồn

- **100% đúng thực tế game:** Mọi phím tắt (`[WASD]`, `LMB`, `Space`, `[E]`, `[Q]`, `[F]`, `[M]`, `[I]`, `[P]`, `[G]`, `[K]`), tên Class (`Prism Knight`, `Chroma Mage`, `Bit Rogue`, `Pixel Tinker`), tên 9 Nguyên tố, chỉ số, cấp mở cổng và quy tắc Trade/Guild/Chat phải đối chiếu trực tiếp từ `src/data/*`, `src/systems/*`, `docs/BALANCE.md` và `docs/TRADE_AND_GUILD_DESIGN.md`.
- **Trình bày rõ ràng:** Mỗi bài có đúng 1 tiêu đề `#` đầu bài, phần `## Mục Lục Nhanh` có link neo `#...`, các mục `##` / `###` không được bỏ trống nội dung, và ưu tiên bảng/danh sách ngắn gọn dễ đọc trên cả PC lẫn Mobile.

### 4.2. Cú Pháp Markdown An Toàn Được Hỗ Trợ

`src/wiki/markdownRenderer.ts` render không phụ thuộc thư viện ngoài và **tự động escape mọi HTML thô** (`<script>`, `<img>`, thuộc tính `on*=`) cũng như chặn URL nguy hiểm (`javascript:`, `data:`):

- **Tiêu đề:** `#` đến `####` (tự sinh `id` không dấu chuẩn hóa để neo `#...` hoạt động nhất quán).
- **Đoạn & Nhấn mạnh:** `**đậm**`, `*nghiêng*`, `` `mã inline` ``, `~~gạch ngang~~`.
- **Danh sách & Bảng:** `-` / `*` / `1.` (hỗ trợ lồng nhau), bảng Markdown (`| Cột |` kèm căn lề `:---` / `:---:` / `---:`).
- **Callout & Trích dẫn:** `> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]`, `> [!CAUTION]`.
- **Liên kết an toàn:** Chỉ dùng neo nội bộ (`#slug-muc-luc`) hoặc liên kết ngoài `https://...`.

### 4.3. Quy Trình Thêm Hoặc Sửa Một Bài Hướng Dẫn

1. Chỉnh sửa hoặc tạo file Markdown chuẩn tại `docs/wiki-guides/<slug>.md`.
2. Đồng bộ nội dung và metadata tương ứng trong `src/wiki/guidesData.ts`.
3. Chạy kiểm tra tự động:
   ```bash
   npx tsx tests/phase6GuidesTests.ts
   npx tsx tests/phase6WikiTests.ts
   npm run typecheck
   ```
   Bộ test sẽ xác minh: không có lỗi XSS, đủ toàn bộ file `.md` khớp 100% với `WIKI_GUIDES`, không có mục rỗng, không có link neo `#...` gãy, build `/wiki` đa entry hoạt động và endpoint công khai không rò rỉ dữ liệu nhạy cảm.
