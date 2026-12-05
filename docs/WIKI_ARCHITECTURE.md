# Kiến Trúc Hệ Thống PIXTEL Wiki (`/wiki`)

Tài liệu kiểm toán kỹ thuật (Phase 6 — Item 1) cho **PIXTEL Wiki**, bao gồm kiểm toán nguồn dữ liệu game, cấu hình Vite multi-entry build, các điểm cuối API máy chủ, chiến lược điều hướng không lỗi 404 trên Cloudflare Pages / GitLab Pages, và kiến trúc module mở rộng của ứng dụng `/wiki`.

---

## 1. Kiểm Toán Nguồn Dữ Liệu Game (`src/data/*` & `public/data/*`)

Mọi thông số vật phẩm, quái, tỷ lệ rơi đồ, kỹ năng và công thức trên Wiki **không được viết tay**, mà phải trích xuất trực tiếp từ nguồn chân lý duy nhất (Single Source of Truth) trong codebase để tránh lệch cân bằng khi cập nhật phiên bản mới.

| Module Nguồn | Exports Chính | Quy Mô Đã Kiểm Toán | Vai Trò Trên Wiki & Gắn Cờ Spoiler |
| :--- | :--- | :--- | :--- |
| `src/data/types.ts` | `ClassId`, `BiomeId`, `MapId`, `ItemDef`, `EnemyDef`, `QuestDef`, `LoreTabletDef`, `RecipeDef`, `WeaponSkillId`, `CanonicalElement` | Kiểu dữ liệu lõi cho toàn bộ RPG | Khung kiểu chuẩn hóa khi build catalog & UI detail |
| `src/data/items.ts` | `ITEMS`, `RARITY_INFO`, `CLASS_DISPLAY_NAMES`, `canClassEquip`, `getItemEffectiveStats` | **163** vật phẩm tổng hợp (159 gốc + 4 độc quyền sự kiện: trang bị, tiêu hao, nguyên liệu, chìa mùa, cổ vật ẩn) | Nguồn chính cho mục `#items` và `#item/<id>`; phân loại phẩm chất `common → legendary` |
| `src/data/equipments.ts` | `EQUIPMENT_ITEMS`, `SET_BONUSES`, `TIER_INFO`, `STARTER_WEAPON_BY_CLASS`, `RARITY_ENHANCE_MULT` | **58** trang bị cơ bản (Tier I–V), **4** bộ Set Bonus, **4** vũ khí khởi đầu | Thông số trang bị 5 ô (`helmet`, `armor`, `weapon`, `boots`, `accessory`) & hiệu ứng bộ |
| `src/data/exoticItems.ts` | `EXOTIC_ITEMS` | **16** trang bị Độc Lạ (`dropOnly: true`, 8 vũ khí + 8 giáp/phụ kiện biến đổi chiêu) | Hiển thị thẻ `[Độc Lạ · Rơi Quái/Boss]` & liên kết kỹ năng biến thể |
| `src/data/eventItemCatalog.ts`, `src/data/eventItems.ts` & `src/data/eventDefinitions.ts` | `EVENT_EXCLUSIVE_ITEMS`, `EVENT_CURRENCIES`, `SAMPLE_FESTIVAL_EVENT` | **4** vật phẩm Độc Quyền Sự Kiện (`eventOnly: true`, `tradable: false`: `ev_prism_lantern`, `ev_starlight_crest`, `ev_festival_elixir`, `ev_chroma_banner_blade`) + tiền tệ `chroma_petals` | Hợp nhất vào `ITEMS` (163 items); gắn nhãn `[Độc Quyền Sự Kiện · Không Giao Dịch]` & liên kết `#events` |
| `src/data/hiddenItems.ts` | `HIDDEN_ITEMS`, `HIDDEN_CRAFT_RECIPES`, `rollBossHiddenDrops` | **11** cổ vật `isHidden: true` (`craft_only` & `boss_only`), tổng **14** item gắn `isHidden: true` (kèm `wp_starfall_blade`, `hm_eclipse_crown`, `ar_aegis_mantle`) | **Bắt buộc gắn cờ Spoiler**; ẩn chi tiết & gợi ý mở khóa khi bật `Ẩn Spoiler` |
| `src/data/gacha.ts` | `GACHA_KEY_ITEMS`, `SEASONAL_ITEMS`, `GACHA_BANNERS`, `GACHA_KEY_RECIPES` | **4** chìa khóa mùa & **8** trang bị độc quyền mùa | Nguồn dữ liệu Rương Gacha `[K]` (`GACHA_ALTAR [F]`) & công thức rèn chìa |
| `src/data/enemies.ts` | `ENEMIES` | **23** loài quái/tinh anh/boss (gồm **4** Boss chính: `boss_xing_warden`, `boss_blight_root`, `boss_gilded_null`, `boss_the_eraser`) | Mục `#enemies` & `#enemy/<id>`; `boss_the_eraser` (`isWorldBoss`) gắn cờ **Spoiler** |
| `src/data/maps.ts` & `src/data/worldConfig.ts` | `MAP_CATALOG`, `MAP_REGISTRY`, `EXPANSION_MAPS`, `BIOME_CONFIGS`, `WAYPOINTS` | **9** bản đồ (`town` safeZone + 4 vùng chính + 4 vùng mở rộng `marsh`, `beach`, `ice_cave`, `volcano`) | Mục `#maps` & `#map/<id>` kèm cấp đề xuất, portal 2 chiều, waypoint, mỏ & rương |
| `src/data/classes.ts` | `CLASSES` | **4** Class (`prism_knight`, `chroma_mage`, `bit_rogue`, `pixel_tinker`) | Mục `#classes` hiển thị chỉ số gốc, LMB, Tụ Lực, `[E]`, và Tuyệt Kỹ `[Q]` |
| `src/data/weaponSkills.ts` | `WEAPON_SKILLS` | **44** kỹ năng vũ khí `[E]` | Liên kết 2 chiều giữa vũ khí và kỹ năng `[E]` trên `#classes` & `#item/<id>` |
| `src/data/elements.ts` | `ALL_ELEMENTS`, `INFUSABLE_ELEMENTS`, `ELEMENT_META`, `REACTION_SPECS`, `REACTIONS` | **9** nguyên tố (8 hệ khảm + `prism`) và **29** phản ứng (**6** gốc + **22** mở rộng + **1** khúc xạ `any+prism`) | Mục `#elements` hiển thị ma trận phản ứng, hệ số ATK, bán kính AoE & bột sắc tố |
| `src/data/recipes.ts` & `src/systems/forgeSystem.ts` | `FORGE_RECIPES`, `ForgeSystem`, `PIGMENT_IDS`, `MAX_ENHANCE_LEVEL` | **59** công thức rèn (bao gồm **9** công thức ẩn `isHidden`), cường hóa `+0 → +10`, Lò Rèn Vận Mệnh (`3` đồ + `150G`) | Mục `#forge`; công thức `isHidden` / `isHiddenRecipe` gắn cờ **Spoiler** |
| `src/data/quests.ts` | `QUESTS`, `getQuestDef` | **25** nhiệm vụ (chính tuyến Hồi I–V, phụ tuyến Thợ Săn Tinh Anh, nhiệm vụ lặp Truy Nã) | Mục `#quests`; nhiệm vụ Hồi V (`q_final_eraser`, cấp ≥ 18) gắn cờ **Spoiler** |
| `src/data/lore.ts` & `src/data/progression.ts` | `WORLD_PROLOGUE`, `LORE_TABLETS`, `BOSS_CODEX`, `TRIAL_SHRINES`, `CHRONICLE_ENTRIES`, `COSMETIC_TITLES`, `COSMETIC_AURAS` | **8** Bia Ký (`LORE_TABLETS`), **4** Boss Codex, **4** Bệ Thử Thách (`TRIAL_SHRINES`) | Mục `#lore`; Bia Ký Hồi V (`lore_ruins_vaelor`, `lore_ruins_sanctum`) & `trial_eraser_echo` gắn cờ **Spoiler** |
| `public/data/map-drops.json` | JSON xuất từ `scripts/exportMapDrops.ts` | `schemaVersion: 2`, **84** bảng loot (`enemy`, `boss`, `chest`, `mine`), **966** dòng, **133** item rơi duy nhất, `catalogItemCount: 163`, `0` gaps | Nguồn chính xác 100% cho bảng drop theo bản đồ, Pity & công thức `luckConfig` |

### Quy Ước Pipeline Tạo Dữ Liệu Tĩnh (`wiki-catalog.json` & `wiki-changelog.json`)

1. **`scripts/buildWikiData.ts` → `public/data/wiki-catalog.json`**:
   - Tổng hợp 8 miền dữ liệu (`items`, `enemies`, `maps`, `classes`/`weaponSkills`, `elements`/`reactions`, `forge`, `quests`, `lore`) kèm liên kết chéo hai chiều (vật phẩm ↔ nơi rơi từ `map-drops.json` ↔ công thức rèn; quái ↔ bản đồ ↔ drop).
   - Xác thực toàn vẹn khóa ngoại (`itemId`, `enemyId`, `mapId`, `weaponSkillId`) trước khi ghi file.
2. **`scripts/buildWikiSeo.ts` → `public/data/wiki-changelog.json`, `public/sitemap.xml`, `public/robots.txt`**:
   - Trích xuất lịch sử phiên bản từ `DEV_LOG.md` cho trang `#changelog`, đồng thời phát sinh `sitemap.xml` và `robots.txt` cho domain `https://pixtel.pages.dev/`.

---

## 2. Kiểm Toán Vite Multi-Entry Build (`vite.config.ts` & `wiki/index.html`)

### Hiện trạng `vite.config.ts`, `scripts/deploy.mjs` & `.gitlab-ci.yml`
- `base: "./"`: dùng đường dẫn tương đối (`process.env.VITE_BASE_PATH || "./"`) cho toàn bộ asset được Vite đóng gói, tương thích cả root domain (`https://pixtel.pages.dev/`) lẫn subpath mirror (`https://pixtel.gitlab.io/pixtel/`).
- `build.target: "es2022"`, `sourcemap: false`.
- `manualChunks` tách rõ: `vendor`, `game-data`, `game-graphics`, `game-systems`, `game-vfx`, `game-world`, `game-audio`.
- Multi-entry `build.rollupOptions.input`: `main` (`index.html`), `wiki` (`wiki/index.html`), `admin` (`admin.html`).
- Pipeline [.gitlab-ci.yml](../.gitlab-ci.yml) và script CLI [scripts/deploy.mjs](../scripts/deploy.mjs) chạy `node scripts/check-secrets.mjs --strict`, `npm run export:map-drops`, `npm run build:wiki`, `npm run typecheck`, `npm run build` (kèm `VITE_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) và deploy toàn bộ `./dist` lên Cloudflare Pages (`pixtel.pages.dev`) + mirror GitLab Pages.

### Yêu cầu khi tích hợp Multi-Entry (`6.2` & `6.6`)
- Cấu hình rõ `build.rollupOptions.input` trong `vite.config.ts` gồm `main` (`index.html`), `wiki` (`wiki/index.html`), và `admin` (`admin.html`).
- Khi Vite đóng gói, `wiki/index.html` được xuất ra `dist/wiki/index.html`, còn tài nguyên JS/CSS chung được đặt ở `dist/assets/`.
- Đảm bảo `tsconfig.json` kiểm tra toàn bộ `src/**/*` (gồm `src/wiki/**/*`), và pipeline CI / CLI deploy giữ nguyên bước check secrets/export/build để xuất đủ `dist/wiki/index.html`, `dist/data/wiki-catalog.json`, `dist/data/wiki-changelog.json`, `dist/sitemap.xml`, `dist/robots.txt`, `dist/_headers`, `dist/_redirects`, `dist/404.html`.

### Quy tắc đường dẫn tương đối tương thích `base: "./"`
Vì `dist/wiki/index.html` nằm sâu hơn `dist/index.html` **1 cấp thư mục** (`/wiki/`):

| Tài nguyên | Đường dẫn đúng từ `wiki/index.html` | Lý do tránh 404 trên Cloudflare Pages (`/wiki/`) & Mirror (`/pixtel/wiki/`) |
| :--- | :--- | :--- |
| Script entry | `../src/wiki/wikiApp.ts` | Vite dev (`/wiki/`) và Vite multi-entry build đều resolve về `<root>/src/wiki/wikiApp.ts` → `../assets/wiki-*.js` |
| Icon / Favicon | `../icon.svg` | Copy từ `public/icon.svg` sang `dist/icon.svg`; dùng đường dẫn tương đối hoạt động ở cả root `/` lẫn subpath `/pixtel/` |
| Quay lại Game | `../` | Trỏ đúng về `dist/index.html` ở cả localhost (`http://127.0.0.1:5173/`), Cloudflare Pages (`https://pixtel.pages.dev/`), và GitLab Pages (`https://pixtel.gitlab.io/pixtel/`) |
| Dữ liệu JSON tĩnh | `../data/wiki-catalog.json`, `../data/wiki-changelog.json` | Fetch tương đối từ `/wiki/` về `/data/*.json` mà không phụ thuộc prefix subpath |
| Font Pixelify Sans | Import `@fontsource-variable/pixelify-sans` có guard trình duyệt | Tương thích Vite CSS/WOFF2 bundling mà không gây lỗi `.css` extension khi chạy test bằng `npx tsx` trên Node.js |

### Lưu ý PWA Service Worker (`public/sw.js`)
- `public/sw.js` hiện dùng chiến lược `network-first` cho HTML và fallback về `./index.html` khi mất mạng.
- Cần giữ nguyên tương thích PWA offline cho game (`CORE_ASSETS`, `SFX_ASSETS`) đồng thời đảm bảo request tới `/wiki/` không bị ép fallback nhầm sang canvas game `./index.html` khi người dùng truy cập `/wiki/` lúc mất mạng.

---

## 3. Kiểm Toán API & Cơ Chế Offline Graceful Fallback

### Điểm cuối API trên `server/coopServer.ts` (`4409f1f`)
| Endpoint | Trạng thái trên `4409f1f` | Dữ liệu trả về & Mục đích Wiki |
| :--- | :--- | :--- |
| `GET /healthz`, `GET /status` | Đã có | Kiểm tra tình trạng máy chủ Node (`service`, `status`, `version`, `onlinePlayers`) |
| `GET /api/servers` | Đã có | Danh sách shard công cộng (`id`, `name`, `capacity`, `onlinePlayers`, `status`) |
| `GET /api/events/active` | **Đã có (Phase 7.5)** | Trả sự kiện LiveOps đang bật (`tasks`, `milestones`, `shopItems`, `currencyName`, `startsAt`, `endsAt`) cho `#events` |
| `GET /api/guilds/rankings` | **Đã có (Phase 3.8)** | Bảng xếp hạng Bang Hội cho `#leaderboard` |
| `GET /api/me`, `GET /api/save`, `GET/POST /api/social`, `GET /api/loot/pity`, `POST /api/loot/roll`, `GET/POST /api/mail*`, `GET/POST /api/attendance*`, `POST /api/giftcodes/redeem`, `/api/internal/*` | Đã có (cần Bearer token hoặc `MAINTENANCE_TOKEN`) | **Không gọi ẩn danh** từ Wiki công khai; hướng dẫn người chơi mở trong game (`[L]` Hòm Thư, `[O]` Điểm danh, `[N]` Sự kiện/Gift Code, `[G]` Bang Hội, `[K]` Gacha) |
| `GET /api/leaderboard` | Bổ sung ở Phase 6.5 (hoặc fallback về `/api/guilds/rankings`) | Bảng xếp hạng người chơi công khai cho `#leaderboard` |
| `GET /api/giftcodes/public` | Bổ sung tùy chọn ở Phase 6.5 | Trang `#codes` hiển thị mã công khai đang hoạt động hoặc fallback hướng dẫn nhập mã trong game (`[N]` / `[O]`) |

### Nguyên tắc hoạt động khi Offline / Chưa cấu hình `VITE_API_URL`
- `src/config/api.ts` xuất `API_BASE` và `requireApiBase()`. Tuy nhiên `requireApiBase()` ném lỗi ở chế độ `PROD` nếu thiếu `VITE_API_URL`.
- **Quy tắc bắt buộc cho Wiki:** Wiki là tài liệu tham khảo tĩnh ưu tiên khả dụng 100%, do đó chỉ đọc `API_BASE` an toàn (không gọi `requireApiBase()`).
- Khi `API_BASE === ""`, mất kết nối mạng, timeout, CORS chặn, hoặc server trả `503`/`404`:
  - Các trang `#events`, `#leaderboard`, `#codes` **bắt mọi Promise rejection** và hiển thị khung thông báo trạng thái ngoại tuyến rõ ràng bằng tiếng Việt.
  - Toàn bộ 11 mục tĩnh (trang chủ, vật phẩm, quái/boss, bản đồ, class, nguyên tố, lò rèn, nhiệm vụ, bia ký, hướng dẫn, changelog) vẫn hoạt động bình thường không cần backend.

---

## 4. Kiểm Toán Static Pages Routing (`/wiki/`)

- Pipeline CI (`deploy_pages`) và CLI `npm run deploy` phát hành thư mục `./dist` lên `https://pixtel.pages.dev/` (kèm mirror `https://pixtel.gitlab.io/pixtel/`).
- Hệ thống dùng `public/_redirects` (`/PixTel/* -> /:splat 301`, `/wiki -> /wiki/ 301`) + `public/404.html` tự khử prefix `/PixTel` cũ, kết hợp Hash Routing `#section` & `#section/<id>`:
  - Mọi đường dẫn Wiki đều có dạng `.../wiki/#<route>`, ví dụ:
    - `https://pixtel.pages.dev/wiki/#home`
    - `https://pixtel.pages.dev/wiki/#item/wpn_starter`
    - `https://pixtel.pages.dev/wiki/#enemy/boss_the_eraser`
    - `https://pixtel.pages.dev/wiki/#map/beach`
    - `https://pixtel.pages.dev/wiki/#guide/first-7-days`
  - **Lợi ích:** Khi reload trang, bấm Back/Forward của trình duyệt, hoặc nhấn deep-link từ trong game (`ItemReviewTooltip`, `HomeScreen`, `HUD`, `TutorialModal`), trình duyệt luôn request `dist/wiki/index.html` với HTTP `200 OK` — **đảm bảo 0 HTTP 404** trên mọi static host độc lập.

### Bảng Route Chuẩn (`WikiRoute`)
- **Trang tổng quan & danh mục chính (14 mục Sidebar):**
  - `#home` — Trang Chủ
  - `#items` — Vật Phẩm (`#item/<id>` — Chi tiết vật phẩm)
  - `#enemies` — Quái & Boss (`#enemy/<id>` — Chi tiết quái/boss)
  - `#maps` — Bản Đồ & Drop (`#map/<id>` — Chi tiết bản đồ & drop)
  - `#classes` — Class & Kỹ Năng
  - `#elements` — Nguyên Tố & Phản Ứng
  - `#forge` — Ma Trận Lò Rèn
  - `#quests` — Nhiệm Vụ
  - `#lore` — Bia Ký (Lore)
  - `#guides` — Hướng Dẫn (`#guide/<slug>` — Chi tiết bài hướng dẫn)
  - `#codes` — Gift Code
  - `#events` — Sự Kiện
  - `#leaderboard` — Bảng Xếp Hạng
  - `#changelog` — Changelog

---

## 5. Kiến Trúc Module `/src/wiki/` & Điều Khiển UX

```mermaid
flowchart LR
  Data["src/data/* + map-drops.json"] --> BuildData["scripts/buildWikiData.ts"]
  BuildData --> CatalogJson["public/data/wiki-catalog.json"]
  DevLog["DEV_LOG.md"] --> BuildSeo["scripts/buildWikiSeo.ts"]
  BuildSeo --> ChangelogJson["public/data/wiki-changelog.json"]
  GuidesMd["docs/wiki-guides/*.md"] --> GuidesData["src/wiki/guidesData.ts"]

  CatalogJson --> WikiApp["src/wiki/wikiApp.ts"]
  ChangelogJson --> LivePages["src/wiki/livePages.ts"]
  Api["/api/* (Server)"] --> LivePages

  RenderCatalog["src/wiki/renderCatalogPages.ts"] --> WikiApp
  GuidesData --> WikiApp
  LivePages --> WikiApp
  WikiTypes["src/wiki/wikiTypes.ts"] --> WikiApp
  WikiStyles["src/wiki/wikiStyles.ts"] --> WikiApp
  WikiRouter["src/wiki/wikiRouter.ts"] --> WikiApp
  WikiSearch["src/wiki/wikiSearch.ts"] --> WikiApp
```

### Trách nhiệm từng module trong Shell (Phase 6 Items 1–2)
1. **`src/wiki/wikiTypes.ts`**: Định nghĩa interface mở rộng (`WikiCatalogData`, `WikiEntryRef`, `WikiRoute`, `WikiGuideDoc`, `WikiLiveSectionAdapters`, `WikiCatalogRendererAdapter`, `WikiAppConfig`) để `renderCatalogPages`, `guidesData`, và `livePages` gắn vào `wikiApp` qua Dependency Injection hoặc dynamic fetch, đồng thời có placeholder rõ ràng nếu một module chưa được nạp.
2. **`src/wiki/wikiStyles.ts`**: Bộ style 16-bit PIXTEL (`#0e1320`, viền pixel bậc thang không blur, điểm nhấn `#ffe066` / `#4be8ff`), hàm `ensureWikiStyles()` chèn idempotent `<style id="pixtel-wiki-styles">`, sidebar cố định trên desktop (`>= 960px`) và drawer thu gọn trên mobile với vùng chạm tối thiểu `40px`.
3. **`src/wiki/wikiRouter.ts`**: Parse & build hash URL an toàn (`parseWikiHash`, `buildWikiHash`), chuẩn hóa alias/slug, tránh lỗi khi hash có ký tự lạ hoặc rỗng (`""` → `#home`).
4. **`src/wiki/wikiSearch.ts`**: Chỉ mục tìm kiếm client-side tức thì (hỗ trợ bỏ dấu tiếng Việt & khớp theo tên/ID/loại/vùng), lọc theo danh mục, phím tắt `/` và `Ctrl+K`, cùng cơ chế **che thông tin spoiler** khi `showSpoilers === false`.
5. **`src/wiki/wikiApp.ts`**: Controller chính dựng khung Wiki (topbar tìm kiếm, công tắc `Ẩn Spoiler` lưu `localStorage` key `pixtel_wiki_show_spoilers`, sidebar 14 mục + nút `← Quay lại Game` trỏ `../`, drawer di động, click-to-reveal từng thẻ spoiler, cơ chế nạp `wiki-catalog.json` và gắn adapter).

### Quy tắc Spoiler & Bảo mật hiển thị
- **Mặc định an toàn:** `Ẩn Spoiler` luôn **BẬT** (`showSpoilers = false` khi `localStorage.getItem("pixtel_wiki_show_spoilers")` chưa đặt hoặc khác `"true"`).
- **Đối tượng Spoiler:** vật phẩm `isHidden`, công thức rèn `isHidden` / `isHiddenRecipe`, Boss & Thử Thách Hồi V / hậu kỳ (`boss_the_eraser`, `trial_eraser_echo`), nhiệm vụ Hồi V (`q_final_eraser`), và Bia Ký Hồi V (`lore_ruins_vaelor`, `lore_ruins_sanctum`).
- **Tương tác người dùng:** Có thể bật/tắt toàn cục ở thanh trên cùng hoặc nhấn trực tiếp nút `[Hiện Spoiler]` trên từng thẻ bị che.
- **Chống XSS:** Mọi chuỗi render từ catalog, tìm kiếm, route, hoặc API đều đi qua hàm `escapeHtml()`.
