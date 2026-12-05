# PIXTEL — Tài Liệu Cân Bằng Độ Khó & Kinh Tế Rơi Đồ (`docs/BALANCE.md`)

> Tài liệu chuẩn hóa các thông số cân bằng thực tế từ mã nguồn **PIXTEL** ([`src/data/maps.ts`](../src/data/maps.ts), [`src/data/portalRules.ts`](../src/data/portalRules.ts), [`src/data/enemies.ts`](../src/data/enemies.ts), [`src/world/spawner.ts`](../src/world/spawner.ts), [`src/systems/combat.ts`](../src/systems/combat.ts), [`src/systems/forgeSystem.ts`](../src/systems/forgeSystem.ts), [`src/systems/inventorySystem.ts`](../src/systems/inventorySystem.ts), [`src/data/items.ts`](../src/data/items.ts), [`src/data/hiddenItems.ts`](../src/data/hiddenItems.ts), [`src/data/lootTables.ts`](../src/data/lootTables.ts)) và khớp 100% với dữ liệu xuất bản cho Wiki tại [`public/data/map-drops.json`](../public/data/map-drops.json) và [`public/data/map-drops.csv`](../public/data/map-drops.csv).

---

## 1. Tổng Quan 10 Bản Đồ Theo Tuyến Leo Thang, Tier & Khuyến Nghị Chuẩn Bị

Hệ thống bản đồ mở rộng thành **10 bản đồ** vận hành theo **chuỗi tiến trình tuyến tính 9 vùng (`town → meadow → beach → quartz → marsh → amber → volcano → ice_cave → ruins`)** kết hợp **Thánh Điện Khảo Nghiệm (`dungeon_sanctum`)** mở tại Quảng Trường Thị Trấn:

| Tier | `mapId` | Tên Bản Đồ | Loại & Thứ Tự Tuyến | `minLevel` | `recommendedLevel` | `enemyLevelRange` | Trại / Mỏ / Rương | Khuyến Nghị Chỉ Số, Trang Bị & Điều Kiện Vào |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **Tier 0 — An Toàn** | `town` | **THỊ TRẤN KHỞI NGUYÊN** | Hub + Ngoại Vi Khép Kín (`safeZone: true`) | 0 | 1 | `1–1` *(Ngoại Vi)* | 2 trại `null_slime` (6 con) / 2 mỏ `iron_vein` / 0 | Cấp `1–2`, lấy Vũ Khí Khởi Đầu tại Rương Tân Thủ (`+0`), farm Ngoại Vi phá Ấn `town_to_meadow`. |
| **Tier 1 — Khởi Đầu** | `meadow` | **ĐỒNG CỎ XÁM** | Quần xã gốc · Mốc 1 (từ `town`) | 1 | 4 | `1–6` | 9 (8 farm + 1 boss) / 6 / 3 | **Lv.2–5**, trang bị Tier 1–2 **+1..+2** (`~370 HP, 62 ATK, 30 DEF`). Boss `boss_xing_warden` capped Tier 2. |
| **Tier 1 — Khởi Đầu** | `beach` | **Bãi Biển San Hô** | Mở rộng · Mốc 2 (từ `meadow`) | 3 | 6 | `3–6` | 4 (3 farm + 1 boss) / 2 / 1 | **Lv.4–7**, Bộ Thảo Nguyên Tier 2 **+2..+3** (`~540 HP, 97 ATK, 48 DEF`). Cần Ấn `meadow_to_beach` (`Lv 4 + Xing Warden`); Boss `boss_beach_warden` capped Tier 2. |
| **Tier 2 — Thử Thách** | `quartz` | **RỪNG THẠCH ANH** | Quần xã gốc · Mốc 3 (từ `beach`) | 5 | 9 | `6–10` | 8 (7 farm + 1 boss) / 5 / 3 | **Lv.6–10**, Bộ Thạch Anh Tier 3 **+3..+4** (`~880 HP, 141 ATK, 92 DEF`), chuẩn bị Hỏa/Chấn Động phá khiên. |
| **Tier 2 — Thử Thách** | `marsh` | **Đầm Lầy Mù Sương** | Mở rộng · Mốc 4 (từ `quartz`) | 6 | 9 | `6–9` | 4 (3 farm + 1 boss) / 2 / 1 | **Lv.8–12**, Trang bị Tier 3 **+3..+5** (`~850+ HP, 130+ ATK, 80+ DEF`). Cần Ấn `quartz_to_marsh` (`Lv 8 + Blight Root`); Boss `boss_marsh_blight` capped Tier 3. |
| **Tier 3 — Nguy Hiểm** | `amber` | **HẦM MỎ HỔ PHÁCH** | Quần xã gốc · Mốc 5 (từ `marsh`) | 10 | 14 | `12–15` | 8 (7 farm + 1 boss) / 5 / 3 | **Lv.11–14**, Bộ Hổ Phách Tier 4 **+5..+6** (đã mở **khảm Sắc Tố +5** Băng/Hư Không; `~1.580 HP, 257 ATK, 147 DEF`). |
| **Tier 6 — Tận Diệt** | `volcano` | **Núi Lửa Tro Đỏ** | Mở rộng · Mốc 6 (từ `amber`) | 12 | 14 | `12–14` | 5 (4 farm + 1 boss) / 2 / 1 | **Lv.13–16**, Bộ Hổ Phách Tier 4 **+5..+6**, ưu tiên kháng Hỏa / khảm **Băng** hoặc **Hư Không**. |
| **Tier 5 — Ác Liệt** | `ice_cave` | **Hang Băng Lam** | Mở rộng · Mốc 7 (từ `volcano`) | 15 | 18 | `16–18` | 4 (3 farm + 1 boss) / 2 / 1 | **Lv.15–18**, Bộ Tier 4–5 **+6..+7** (`~2.300+ HP, 320+ ATK, 210+ DEF`), tinh luyện `mat_permafrost_core` tại Glacia. |
| **Tier 4 — Tối Thượng** | `ruins` | **PHẾ TÍCH VÔ SẮC** | Quần xã gốc · Mốc 8 (từ `ice_cave`) | 15 | 20 | `16–19` | 8 (7 farm + 1 boss) / 4 / 3 | **Lv.17–20+**, Bộ Vô Sắc/Lăng Kính Tier 5 **+7..+8** (`~2.825 HP, 425 ATK, 256 DEF`), hạ 3 Boss trước + Ấn `ice_cave_to_ruins`. |
| **Tier 5 — Bí Cảnh** | `dungeon_sanctum` | **Bí Cảnh Đền Thờ Vô Sắc** *(Thánh Điện Khảo Nghiệm)* | Phụ Bản 5 Phòng (từ Đông Quảng Trường `town`) | 10 | 15 | `12–18` | 5 phòng thử thách + Sảnh Orin / 2 Mỏ / 1 Rương | Kiểm tra lặp lại mỗi lần vào: **`Lv >= 10` · `ATK + MAG >= 75` · `DEF >= 35` · `MaxHP >= 480`**; hỗ trợ Challenge Tier `1 / 2 / 3`. |

> **Lưu ý thiết kế trong mã nguồn (`src/data/maps.ts` & `src/data/portalRules.ts`):**
> - **Gỡ bỏ lối tắt từ Thị Trấn:** `town` chỉ mở đúng 2 cổng ra là `town_to_meadow` (`(56, 80)`) và `town_to_dungeon` (`(86, 82)`). Các lối tắt trực tiếp `town_to_quartz` / `town_to_amber` / `town_to_ruins` đã bị loại bỏ; `canEnterMap` giữ `minLevel` tương thích ngược (`town: 0, meadow: 1, beach: 3, quartz: 5, marsh: 6, amber: 10, volcano: 12, ice_cave: 15, ruins: 15, dungeon_sanctum: 10`), đồng thời `evaluatePortalAccess` khóa thêm **Ấn Niêm Phong Leo Thang** theo chuỗi 8 cổng bên dưới.
> - `volcano` mang nhãn **Tier 6 — Tận Diệt** do mật độ trại dày (`spawnDensity: 0.88`, 4 trại thường + 2 Chiến Binh Hổ Phách + Boss), mở sau `amber` ở **`minLevel: 12` / Ấn Lv 13**. `ice_cave` (**Tier 5**, Lv.15–18) nằm trước `ruins` (**Tier 4**, Lv.15–20) trong chuỗi 8 cổng để cung cấp `mat_permafrost_core` mở khóa Phế Tích.

### 1.1. Bảng 8 Cơ Chế Mở Khóa Cổng Leo Thang (`PORTAL_UNLOCK_RULES`) & Cổng Thánh Điện

| STT | `portalId` | Tuyến Đường | Cấp (`minLevel`) | Boss Yêu Cầu Hạ | Vật Liệu & Vàng Yêu Cầu | Cơ Chế Tiêu Hao |
| :---: | :--- | :--- | :---: | :--- | :--- | :---: |
| **1** | `town_to_meadow` | `town → meadow` | **2** | `—` | `3× mat_glitch_core` + `2× mat_iron_ore` *(Ghép Ấn Khởi Hành)* | Tiêu hao 1 lần (`true`) |
| **2** | `meadow_to_beach` | `meadow → beach` | **4** | `boss_xing_warden` | `1× mat_warden_crest` + `2× mat_ancient_sap` | Tiêu hao 1 lần (`true`) |
| **3** | `beach_to_quartz` | `beach → quartz` | **6** | `—` | `2× mat_coral_pearl` + `3× mat_tide_salt` + **`150 Gold`** | Tiêu hao 1 lần (`true`) |
| **4** | `quartz_to_marsh` | `quartz → marsh` | **8** | `boss_blight_root` | `1× mat_elder_core` + `4× mat_quartz_shard` + `2× mat_prism_shard` | Tiêu hao 1 lần (`true`) |
| **5** | `marsh_to_amber` | `marsh → amber` | **11** | `—` | `2× mat_marsh_lotus` + `4× mat_marsh_peat` + `1× mat_crystal_heart` + **`400 Gold`** | Tiêu hao 1 lần (`true`) |
| **6** | `amber_to_volcano` | `amber → volcano` | **13** | `boss_gilded_null` | `1× mat_amber_fang` + `3× mat_eclipse_coal` + `4× mat_amber_gem` | Tiêu hao 1 lần (`true`) |
| **7** | `volcano_to_ice_cave` | `volcano → ice_cave` | **15** | `—` | `3× mat_magma_core` + `3× mat_obsidian_shard` + `2× mat_blood_shard` + **`900 Gold`** | Tiêu hao 1 lần (`true`) |
| **8** | `ice_cave_to_ruins` | `ice_cave → ruins` | **17** | `boss_xing_warden` + `boss_blight_root` + `boss_gilded_null` | `2× mat_permafrost_core` + `4× mat_frost_crystal` + `1× mat_void_prism` + **`1500 Gold`** | Tiêu hao 1 lần (`true`) |
| **Gate** | `town_to_dungeon` | `town → dungeon_sanctum` | **10** | `—` | **Kiểm tra chỉ số thực chiến:** `ATK + MAG >= 75`, `DEF >= 35`, `MaxHP >= 480` | **Không tiêu hao (`false`), kiểm tra mỗi lần vào** |

---

## 2. Cơ Chế Scaling Quái Vật & Công Thức Chiến Đấu

### 2.1. Công thức scaling chỉ số khi spawn (`src/world/spawner.ts`)

1. **Hệ số vùng gốc (`regionScale`) & Boss (`bossScale`) trong `_spawnCampEnemies`:**
   - `regionScale`: `town = 1.00`, `meadow = 1.00`, `quartz = 1.10`, `amber = 1.22`, `ruins = 1.35`.
   - `bossScale`: HP nhân **`1.15`**, ATK nhân **`1.10`**, DEF nhân **`1.08`**, BleachShield nhân **`1.10`** (riêng quái thường/boss phụ hệ số Boss = `1.00`).
   - Công thức áp dụng:
     - `HP = round(baseMaxHp * regionScale * (isBoss ? 1.15 : 1))`
     - `ATK = round(baseAtk * (1 + (regionScale - 1) * 0.45) * (isBoss ? 1.10 : 1))`
     - `DEF = round(baseDef * (1 + (regionScale - 1) * 0.35) * (isBoss ? 1.08 : 1))`
     - `MaxBleachShield = round((baseShield ?? 0) * (1 + (regionScale - 1) * 0.50) * (isBoss ? 1.10 : 1))`
     - Khi mới spawn, **Boss bắt đầu với `40%` `MaxBleachShield`** (`initShield = round(MaxBleachShield * 0.4)`) và tái tạo/kích hoạt đầy khi chuyển Phase.
2. **Hệ số hiệu chỉnh cấp ở 4 bản đồ mở rộng (`_resetExpansionMap`):**
   - Trước hết vẫn spawn qua `_spawnCampEnemies` dùng `map.biome` (`beach`/`marsh` → `meadow` `1.00`; `ice_cave` → `quartz` `1.10`; `volcano` → `amber` `1.22`).
   - Sau đó gán `targetLevel` theo dải `enemyLevelRange`: trại thường thứ `i` dùng `enemyLevelRange[0] + (i % (max - min + 1))` (mỗi trại **2 quái**, `respawnSec = 45s`), Boss dùng `enemyLevelRange[1]`.
   - Hệ số cấp: `statScale = clamp(1 + (targetLevel - baseEnemy.level) * 0.07, 0.60, 2.20)` nhân lên `HP`, `ATK`, `DEF` (giữ nguyên `MaxBleachShield` từ bước 1).

### 2.2. Công thức giảm sát thương, chênh lệch cấp & Giáp Trắng (`src/systems/combat.ts`)

- **Sát thương người chơi gây lên quái (`damageEnemy`):**
  - Giảm theo giáp quái: `defMult = 100 / (100 + effDef * 2.8)` (khi bị phá giáp `vulnTime > 0`, `effDef = def * 0.45` và sát thương nhân thêm `1.38×`, hoặc `1.38 × 1.2 = 1.656×` với đòn tụ lực/kỹ năng).
  - **Hệ số chênh lệch cấp (`gapMult`):**
    - Nếu **thấp cấp hơn quái > 2 cấp** (`levelGap = enemy.level - player.level > 2`):
      `gapMult = max(0.25, 1 - (levelGap - 2) * 0.13)` *(giảm `-13%` mỗi cấp thiếu thêm, tối đa còn `25%`)*.
    - Nếu **vượt cấp quái > 2 cấp** (`overLevelGap = player.level - enemy.level > 2`):
      `gapMult = max(0.25, 1 - (overLevelGap - 2) * 0.07)` *(giảm `-7%` mỗi cấp vượt thêm để chống kéo cấp/farm quá nhàn, sàn `25%`)*.
  - **Giáp Trắng (`bleachShield > 0`):** Hấp thụ **`55%`** sát thương HP (HP chỉ nhận `45%`), đồng thời nhận sát thương phá giáp (`×1.30` nếu đánh đúng `elementWeakness`, `quake` hoặc `prism`; `×1.55` với đòn nặng, `×1.30` với kỹ năng, `×0.72` với đánh thường).
- **Sát thương quái gây lên người chơi (`damagePlayer`):**
  - `threatMult = (enemy.level - player.level > 1) ? 1 + min(1.10, (gap - 1) * 0.14) : 1.0` *(quái hơn ≥ 9 cấp gây tới `2.10×` sát thương)*.
  - `defMult = 100 / (100 + max(0, player.def) * 2.0)` · `invuln = 0.28s` sau trúng đòn *(Chroma Dodge `0.32s`, `counterMult = 1.35×`)*.
  - **Phòng thủ Giai đoạn & Trùm cuối (`CombatSystem.damageEnemy`):** Khi Boss bước vào Phase 2 / Phase 3 (chưa bị phá giáp `vulnTime <= 0`), giáp hiệu dụng tăng thêm **`1.25×` / `1.45×`**; quái/Boss `Lv >= 12` nhận thêm **`1.15×`** giáp thực chiến; đòn đơn lên Boss bị khóa trần chặt theo bậc (`<= 14%` ở `< Lv.10`, `<= 8%` ở `Lv.10–15`, `<= 4.5%` và tối đa `1.250` Solo / `850` Co-op ở `>= Lv.16`).
- **Cân Bằng Nhịp Chiến Đấu & Co-op Scaling (`CombatSystem`):**
  - **Co-op Multi-Player Scaling (`partySize = 1 + coopTargets.length`, Host-authoritative):** Khi có `N` người chơi (`N = 2..4`), quái/Boss tự động nhân chỉ số theo đội hình: `HP × (1 + (N-1)×0.90)` (`1.90× / 2.80× / 3.70×`), `BleachShield × (1 + (N-1)×0.65)` (`1.65× / 2.30× / 2.95×`), `ATK × (1 + (N-1)×0.20)` (`1.20× / 1.40× / 1.60×`), `DEF × (1 + (N-1)×0.18)` (`1.18× / 1.36× / 1.54×`), giảm sát thương dồn đội hình `partyMitMult = 1 / (1 + (N-1)×0.12)`, nhịp tung chiêu `cdRate × (1 + (N-1)×0.10)`, và mô phỏng đòn tấn công cục bộ trên Guest (`isCoopGuest`) để toàn đội phải né chiêu.
  - **Tốc độ hành động quái/Boss:** `cdRate` cơ bản `1.30` (`0.78` khi bị Disrupt); Boss `aiTimer` rút gọn còn `2.15s / 1.65s / 1.35s` (Phase 1/2/3) và `specialTimer` còn `3.10s / 2.45s / 2.00s`.
  - **Cân bằng 4 Class chống dồn sát thương quá nhanh:** Chuẩn hóa hệ số `Prism Knight` (`N1-N3: 0.92/1.05/1.40`, Charged `1.75×`, `[E] Shield 0.80–0.85s`, `[Q] Storm 0.56×/0.30s`) và `Chroma Mage` (`N1-N3: 0.84/0.84/1.10`, Charged `0.56×`/tia, `[Q] Meteor 1.65×`, `reactionIcd = 0.85s`, `reactScale` giảm bão hòa + splash `0.45×` tối đa 3 mục tiêu phụ, tia khúc xạ Prism `0.35×`), giữ `null_slime` Lv.1 nguyên gốc để tân thủ khởi đầu công bằng.

### 2.3. Đường cong XP & Chi phí Cường Hóa Lò Rèn

- **Đường cong lên cấp (`gainXp`, `src/game.ts`):** `xpNext` khởi đầu **`90`** ở Lv.1, mỗi cấp tiếp theo tăng theo `round(xpNext * 1.32 + 35)` và thưởng **`+3 điểm tiềm năng`** (`+14 HP, +2 ATK, +1 DEF` cơ bản mỗi cấp trước điểm cộng):
  - Lv.1 → 2: `90 XP` | Lv.4 (T1 Meadow): tích lũy `482 XP` | Lv.6 (T1 Beach / Boss Meadow): `1.327 XP`
  - Lv.9 (T2 Quartz/Marsh): tích lũy `4.247 XP` | Lv.10 (mở Amber): `5.977 XP`
  - Lv.14 (T3 Amber / T6 Volcano): tích lũy `20.990 XP` | Lv.15 (mở Ruins/Ice Cave): `28.253 XP`
  - Lv.18 (T5 Ice Cave): tích lũy `67.458 XP` | Lv.20 (T4 Ruins Endgame): tích lũy `119.166 XP`.
- **Chi phí & Tỷ lệ Cường Hóa An Toàn (`ForgeSystem`, `src/systems/forgeSystem.ts`):**
  - Trang bị không bao giờ vỡ/rớt cấp; thất bại tích tụ Pity (+failstack), có thể dùng `2 Mảnh Lăng Kính` để cộng `+15%` từ `+4` trở lên.
  - Công thức vàng: `30 + nextLevel * 28` (`+1: 58G` → `+5: 170G` → `+10: 310G`), tỷ lệ cơ bản: `+1/+2/+3: 100%`, `+4: 90%`, `+5: 80%`, `+6: 70%`, `+7: 60%`, `+8: 50%`, `+9: 42%`, `+10: 35%`.
  - Hệ số tăng chỉ số theo phẩm chất (`RARITY_ENHANCE_MULT`): `mult = 1 + lv * 0.14 * enhanceMult` với `common 1.00`, `uncommon 1.15`, `rare 1.30`, `epic 1.55`, `cursed 1.65`, `legendary 1.85`.

### 2.4. Công Thức Anti-Snowball Boss 1–3, Soft Level-Tier Gear Sync & Thánh Điện Khảo Nghiệm

1. **Soft Level-Tier Gear Sync (`src/systems/inventorySystem.ts`):**
   - Hàm `maxAllowedEquipTierForLevel(playerLevel)` ánh xạ dải cấp sang trần Tier đồng bộ:
     - `Lv <= 2 → Tier 1` · `Lv 3–5 → Tier 2` · `Lv 6–10 → Tier 3` · `Lv 11–14 → Tier 4` · `Lv >= 15 → Tier 5`.
   - Hệ số đồng bộ `computeEquipLevelSyncFactor(equipTier, playerLevel)`:
     $$\text{syncFactor} = \begin{cases} 1.00 & \text{nếu } \text{equipTier} \le \text{maxTier} \\ \max\Big(0.45,\; \text{round}_2\big(1 - (\text{equipTier} - \text{maxTier}) \times 0.22\big)\Big) & \text{nếu } \text{equipTier} > \text{maxTier} \end{cases}$$
   - Áp dụng trong `recalculatePlayerStats` lên phần thưởng chỉ số trang bị: trang bị đúng bậc cấp luôn giữ **`1.00×`** (0% hao hụt), trong khi đồ vượt 1 Tier bị nén về **`0.78×`**, vượt 2 Tier về **`0.56×`**, và chạm sàn **`0.45×`**.

2. **Hệ Số Vũ Khí Vùng Khi Đánh Boss (`computeRegionalWeaponTierMultiplier` · `src/systems/combat.ts`):**
   - Áp dụng khi tấn công Boss (`isBossTarget === true`) bằng vũ khí thấp hơn Tier khuyến nghị của bản đồ (`weaponTier < mapRecommendedTier`):
     $$\text{regionalWeaponMult} = \begin{cases} 1.00 & \text{nếu không phải Boss hoặc } \text{weaponTier} \ge \text{mapRecommendedTier} \\ 0.92 & \text{nếu } \text{mapRecommendedTier} - \text{weaponTier} = 1 \\ 0.82 & \text{nếu } \text{mapRecommendedTier} - \text{weaponTier} \ge 2 \end{cases}$$

3. **Trần Sát Thương 1 Đòn Lên Boss (`Boss Single-Hit Cap` · `src/systems/combat.ts`):**
   - Mọi đòn đánh đơn lẻ gây lên mục tiêu `enemy.def.isBoss` bị chặn trần tại **`18% MaxHP`** của Boss:
     $$\text{finalBossHit} = \min\!\Big(\text{mitigatedDamage},\; \max\big(28,\; \text{round}(\text{enemy.maxHp} \times 0.18)\big)\Big)$$

4. **Điều Chỉnh Cổ Vật & Loot Boss 1–3 Chống Snowball (`src/data/hiddenItems.ts`, `src/data/lootTables.ts`):**
   - `hid_boss_warden_mantle` (*Áo Giáp Cổ Thụ Bất Diệt*, Boss 1 `boss_xing_warden`): Hạ từ Tier 4 Epic xuống **Tier 2 · `uncommon`**, `baseStats = { def: 9, maxHp: 65, hpRegen: 1.0 }`; bảng rơi `boss_xing_warden` giới hạn tối đa **Tier 2 (`uncommon`/`rare`)** với `enhanceRange: [0, 0]`, loại bỏ drop Tier 4 sớm tại `meadow`.
   - `hid_boss_prism_visor` (*Mũ Nhãn Rồng Lăng Kính*, Boss 2 `boss_blight_root`): Chuẩn hóa về **Tier 3 · `rare`**, `baseStats = { def: 11, maxHp: 85, mag: 8 }`; pool `boss_blight_root` giữ chuẩn **Tier 3**.
   - `hid_boss_null_treads` (*Hài Hổ Phách Vô Ảnh*, Boss 3 `boss_gilded_null`): Chuẩn hóa về **Tier 4 · `epic`**, `baseStats = { def: 14, spd: 12, crit: 5 }`; pool `boss_gilded_null` giữ chuẩn **Tier 4**.
   - `hid_boss_eraser_edge` (*Thần Kiếm Xóa Sắc — Null Sever*, Boss 4 `boss_the_eraser`): Giữ nguyên **Tier 5 · `legendary`**.

5. **Thánh Điện Khảo Nghiệm (`dungeon_sanctum`) & 10 NPC Chuyên Trách Vùng (`src/world/spawner.ts`, `src/data/regionalNpcs.ts`):**
   - Cổng `town_to_dungeon` kiểm tra lặp lại 4 ngưỡng: **`Lv >= 10`**, **`ATK + MAG >= 75`**, **`DEF >= 35`**, **`MaxHP >= 480`** (không tiêu hao vật phẩm).
   - Bên trong `dungeon_sanctum` (`Lv 10–25`, 5 phòng khảo nghiệm), Quan Giám Khảo Orin (`npc_curator_dungeon`) cho phép chọn Bậc Thử Thách (`dungeonChallengeTier`): **Tier 1 (`1.00×`)**, **Tier 2 (`1.35×`)**, **Tier 3 (`1.75×`)** chỉ số quái, đi kèm 3 Phước Lành Thánh Điện (`fury` / `bastion` / `swiftness`).
   - Chuỗi 10 NPC Vùng tạo van xả tài nguyên bản địa (Durgan `npc_smelter_amber` cường hóa dã chiến `+1..+7`; Glacia `npc_cryomancer_ice` tinh luyện `4 mat_frost_crystal + 250G → 1 mat_permafrost_core` mở khóa `ruins`; Kaelen `npc_chronicle_ruins` bán `charm_undying` `160G` / `pot_coating` `60G` & triệu hồi lại Boss `500G`).

---

## 3. Bảng Cân Bằng Độ Khó Quái & Boss Theo Tier (Chỉ Số Sau Scaling)

> Ký hiệu: **Cơ bản** là giá trị trong `ENEMIES` (`src/data/enemies.ts`); **Thực tế** là giá trị sau `regionScale` / `bossScale` / `statScale` của `WorldSpawner`. Với Boss, cột Shield ghi `Tối đa (Khởi đầu 40%)`.

### 3.1. Tier 1 — `meadow` (ĐỒNG CỎ XÁM, `regionScale = 1.00`) & `beach` (Bãi Biển San Hô, `regionScale = 1.00`)

| Map | ID Loài | Tên Quái / Vai Trò | Cấp | HP Thực Tế (Gốc) | ATK Thực Tế (Gốc) | DEF Thực Tế (Gốc) | BleachShield | XP | Gold Cơ Bản |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `meadow` | `null_slime` | Slime Rêu *(Thường)* | 1 | **74** *(74)* | **14** *(14)* | **3** *(3)* | 0 | 32 | 12–20 |
| `meadow` | `ash_hopper` | Bọ Diệp Lục *(Thường)* | 3 | **225** *(225)* | **32** *(32)* | **8** *(8)* | 0 | 45 | 16–26 |
| `meadow` | `thorn_archer` | Xạ Thủ Gai *(Tầm xa)* | 4 | **245** *(245)* | **36** *(36)* | **7** *(7)* | 0 | 52 | 18–30 |
| `meadow` | `zephyr_moth` | Bướm Gió Bào Tử *(Áp sát)* | 4 | **260** *(260)* | **38** *(38)* | **8** *(8)* | 0 | 56 | 20–32 |
| `meadow` | `root_golem` | Golem Rễ Cây *(Boss Phụ)* | 5 | **1.500** *(1.500)* | **54** *(54)* | **18** *(18)* | **310** | 155 | 62–95 |
| `meadow` | `boss_xing_warden` | **XING WARDEN** *(Boss Vùng)* | 6 | **5.060** *(4.400)* | **86** *(78)* | **25** *(23)* | **594** *(238)* | 420 | 190–270 |
| `beach` | `ash_hopper` | Bọ Diệp Lục *(Trại 1)* | 3 | **225** *(225)* | **32** *(32)* | **8** *(8)* | 0 | 45 | 16–26 |
| `beach` | `zephyr_moth` | Bướm Gió Bào Tử *(Trại 2)* | 4 | **260** *(260)* | **38** *(38)* | **8** *(8)* | 0 | 56 | 20–32 |
| `beach` | `static_imp` | Lăng Kính Trôi *(Trại 3, scale Lv.5)* | 5 | **484** *(520)* | **60** *(64)* | **12** *(13)* | 0 | 66 | 24–38 |
| `beach` | `boss_beach_warden` | **HỘ VỆ SAN HÔ — BEACH WARDEN** *(Boss Mở Rộng)* | 6 | **4.485** *(3.900)* | **79** *(72)* | **24** *(22)* | **539** *(216)* | 400 | 180–255 |

### 3.2. Tier 2 — `quartz` (RỪNG THẠCH ANH, `regionScale = 1.10`) & `marsh` (Đầm Lầy Mù Sương, `regionScale = 1.00`)

| Map | ID Loài | Tên Quái / Vai Trò | Cấp | HP Thực Tế (Gốc) | ATK Thực Tế (Gốc) | DEF Thực Tế (Gốc) | BleachShield | XP | Gold Cơ Bản |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `quartz` | `static_imp` | Lăng Kính Trôi *(Tầm xa)* | 6 | **572** *(520)* | **67** *(64)* | **13** *(13)* | 0 | 66 | 24–38 |
| `quartz` | `bleach_hound` | Dơi Pha Lê *(Áp sát)* | 8 | **836** *(760)* | **86** *(82)* | **18** *(17)* | 0 | 84 | 30–48 |
| `quartz` | `prism_arachnid` | Nhện Tinh Thể Tụ Điện *(Tầm xa)* | 8 | **990** *(900)* | **96** *(92)* | **22** *(21)* | **273** *(260)* | 98 | 34–52 |
| `quartz` | `quartz_stalker` | Cua Thạch Anh *(Giáp Trắng)* | 9 | **1.155** *(1.050)* | **102** *(98)* | **26** *(25)* | **294** *(280)* | 105 | 36–56 |
| `quartz` | `quartz_knight` | Kỵ Sĩ Thạch Anh *(Boss Phụ)* | 9 | **3.410** *(3.100)* | **127** *(122)* | **32** *(31)* | **651** *(620)* | 260 | 105–155 |
| `quartz` | `boss_blight_root` | **BLIGHT PRISM** *(Boss Vùng)* | 10 | **11.891** *(9.400)* | **224** *(195)* | **40** *(36)* | **1.213** *(485)* | 720 | 310–430 |
| `marsh` | `static_imp` | Lăng Kính Trôi *(Trại 1)* | 6 | **520** *(520)* | **64** *(64)* | **13** *(13)* | 0 | 66 | 24–38 |
| `marsh` | `bleach_hound` | Dơi Pha Lê *(Trại 2, scale Lv.7)* | 7 | **707** *(760)* | **76** *(82)* | **16** *(17)* | 0 | 84 | 30–48 |
| `marsh` | `quartz_stalker` | Cua Thạch Anh *(Trại 3, scale Lv.8)* | 8 | **976** *(1.050)* | **91** *(98)* | **23** *(25)* | **280** *(280)* | 105 | 36–56 |
| `marsh` | `boss_marsh_blight` | **CỔ THỤ ĐẦM LẦY — MARSH BLIGHT** *(Boss Mở Rộng)* | 9 | **8.970** *(7.800)* | **182** *(165)* | **35** *(32)* | **1.012** *(405)* | 620 | 265–375 |

### 3.3. Tier 3 — `amber` (HẦM MỎ HỔ PHÁCH, `regionScale = 1.22`) & Tier 6 — `volcano` (Núi Lửa Tro Đỏ, `regionScale = 1.22`)

| Map | ID Loài | Tên Quái / Vai Trò | Cấp | HP Thực Tế (Gốc) | ATK Thực Tế (Gốc) | DEF Thực Tế (Gốc) | BleachShield | XP | Gold Cơ Bản |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `amber` | `amber_beetle` | Thằn Lằn Dung Nham *(Giáp Trắng)* | 12 | **1.830** *(1.500)* | **163** *(148)* | **34** *(32)* | **422** *(380)* | 138 | 48–74 |
| `amber` | `cinder_imp` | Hỏa Hồn Nhựa Cây *(Tầm xa)* | 13 | **1.586** *(1.300)* | **178** *(162)* | **27** *(25)* | 0 | 146 | 52–78 |
| `amber` | `amber_crucible` | Lư Hỏa Hổ Phách *(Giáp Trắng)* | 13 | **2.013** *(1.650)* | **189** *(172)* | **34** *(32)* | **466** *(420)* | 162 | 56–86 |
| `amber` | `amber_warrior` | Chiến Binh Hổ Phách *(Boss Phụ)* | 14 | **5.856** *(4.800)* | **236** *(215)* | **45** *(42)* | **1.021** *(920)* | 380 | 140–210 |
| `amber` | `boss_gilded_null` | **GILDED NULL** *(Boss Vùng)* | 15 | **22.167** *(15.800)* | **411** *(340)* | **49** *(42)* | **1.893** *(757)* | 1.150 | 500–680 |
| `volcano` | `amber_beetle` | Thằn Lằn Dung Nham *(Trại 1 & 4)* | 12 | **1.830** *(1.500)* | **163** *(148)* | **34** *(32)* | **422** *(380)* | 138 | 48–74 |
| `volcano` | `cinder_imp` | Hỏa Hồn Nhựa Cây *(Trại 2)* | 13 | **1.586** *(1.300)* | **178** *(162)* | **27** *(25)* | 0 | 146 | 52–78 |
| `volcano` | `amber_warrior` | Chiến Binh Hổ Phách *(Trại 3, 2 con!)* | 14 | **5.856** *(4.800)* | **236** *(215)* | **45** *(42)* | **1.021** *(920)* | 380 | 140–210 |
| `volcano` | `boss_volcano_null` | **CHÚA TỂ TRO ĐỎ — VOLCANO NULL** *(Boss Mở Rộng)* | 14 | **19.642** *(14.000)* | **375** *(310)* | **44** *(38)* | **1.685** *(674)* | 1.020 | 440–600 |

### 3.4. Tier 4 — `ruins` (PHẾ TÍCH VÔ SẮC, `regionScale = 1.35`) & Tier 5 — `ice_cave` (Hang Băng Lam, `regionScale = 1.10`)

| Map | ID Loài | Tên Quái / Vai Trò | Cấp | HP Thực Tế (Gốc) | ATK Thực Tế (Gốc) | DEF Thực Tế (Gốc) | BleachShield | XP | Gold Cơ Bản |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `ruins` | `prism_golem` | Khối Lỗi Cổ Đại *(Giáp Trắng)* | 16 | **3.240** *(2.400)* | **249** *(215)* | **38** *(34)* | **611** *(520)* | 205 | 70–108 |
| `ruins` | `void_wraith` | Bóng Nhiễu *(Tầm xa)* | 17 | **2.633** *(1.950)* | **272** *(235)* | **31** *(28)* | 0 | 215 | 74–112 |
| `ruins` | `null_knight` | Hiệp Sĩ Vô Sắc *(Áp sát + Giáp)* | 17 | **3.578** *(2.650)* | **301** *(260)* | **40** *(36)* | **682** *(580)* | 255 | 88–130 |
| `ruins` | `void_gatekeeper` | Kẻ Gác Cổng Hư Vô *(Boss Phụ)* | 18 | **7.560** *(5.600)* | **341** *(295)* | **47** *(42)* | **1.234** *(1.050)* | 540 | 190–280 |
| `ruins` | `chrono_arbiter` | Phán Quan Thời Không *(Boss Phụ)* | 18 | **7.965** *(5.900)* | **359** *(310)* | **49** *(44)* | **1.293** *(1.100)* | 560 | 200–295 |
| `ruins` | `boss_the_eraser` | **THE ERASER** *(World Boss)* | 19 | **33.379** *(21.500)* | **611** *(480)* | **56** *(46)* | **2.844** *(1.138)* | 2.400 | 1.100–1.550 |
| `ice_cave` | `prism_golem` | Khối Lỗi Cổ Đại *(Trại 1)* | 16 | **2.640** *(2.400)* | **225** *(215)* | **35** *(34)* | **546** *(520)* | 205 | 70–108 |
| `ice_cave` | `void_wraith` | Bóng Nhiễu *(Trại 2)* | 17 | **2.145** *(1.950)* | **246** *(235)* | **29** *(28)* | 0 | 215 | 74–112 |
| `ice_cave` | `null_knight` | Hiệp Sĩ Vô Sắc *(Trại 3, scale Lv.18)* | 18 | **3.119** *(2.650)* | **291** *(260)* | **40** *(36)* | **609** *(580)* | 255 | 88–130 |
| `ice_cave` | `boss_ice_cave_null` | **CHÚA TỂ BĂNG LAM — FROST NULL** *(Boss Mở Rộng)* | 18 | **23.403** *(18.500)* | **460** *(400)* | **49** *(44)* | **2.079** *(832)* | 1.650 | 720–980 |
| `dungeon_sanctum` | `boss_gilded_null` | **GILDED NULL** *(Thánh Điện Tầng 1, scale Lv.18)* | 18 | **29.680** *(15.800)* | **524** *(340)* | **62** *(42)* | **2.003** *(801)* | 1.150 | 500–680 |

---

## 4. Hệ Thống Tỷ Lệ Rơi, `qualityWeights`, Đồ Độc Quyền, `Luck` & `Pity`

Toàn bộ 8 bản đồ chiến đấu × 4 nguồn rơi (`enemy`, `boss`, `chest`, `mine`) có tổng cộng **84 bảng loot** (**966 dòng rơi** xác thực qua `findLootMatrixGaps() === []`), trong khi `town` là `safeZone: true` (**0 bảng**, chặn toàn bộ roll). Bổ sung thêm `dungeon_sanctum` (*Thánh Điện Khảo Nghiệm*) có đầy đủ bảng rơi quái/Boss/rương/mỏ trong `MAP_ENEMY_DROP_TABLES`; riêng `boss_xing_warden` tại `meadow` bị khóa trần tối đa Tier 2 (`enhanceRange: [0, 0]`) theo quy tắc Anti-Snowball ở Mục 2.4.

### 4.1. Trọng số phẩm chất (`qualityWeights`) & Hệ số nguồn rơi

Trọng số gốc theo từng map (`MAP_QUALITY_WEIGHTS`) dùng để chọn phẩm chất cho **lượt rơi trang bị thưởng** (`bonusEquipmentRolls: 1` ở mọi Boss và Rương):

| `mapId` | `common` | `uncommon` | `rare` | `epic` | `legendary` | Tỉ lệ `Epic+Legendary` (Enemy, `luck=0`) | Tỉ lệ `Epic+Legendary` (Boss, `luck=0`) | Tỉ lệ `Epic+Legendary` (Boss, `luck=1.0`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `meadow` | 48 | 34 | 15 | 2.5 | 0.5 | 3.00% | 12.22% | 22.18% |
| `beach` | 40 | 36 | 19 | 4 | 1 | 5.00% | 17.40% | 29.45% |
| `quartz` | 22 | 38 | 29 | 9 | 2 | 11.00% | 27.44% | 40.74% |
| `marsh` | 18 | 36 | 32 | 11.5 | 2.5 | 14.00% | 31.79% | 45.26% |
| `amber` | 8 | 24 | 38 | 23 | 7 | 30.00% | 50.76% | 63.47% |
| `volcano` | 6 | 20 | 39 | 26 | 9 | 35.00% | 55.32% | 67.36% |
| `ruins` | 2 | 12 | 34 | 36 | 16 | 52.00% | 69.66% | 79.06% |
| `ice_cave` | 2 | 11 | 33 | 37 | 17 | 54.00% | 71.27% | 80.29% |

**Hệ số nhân theo loại nguồn (`SOURCE_QUALITY_MULT`):**
- `enemy`: `common ×1.00, uncommon ×1.00, rare ×1.00, epic ×1.00, cursed ×1.00, legendary ×1.00`
- `mine`: `common ×1.10, uncommon ×1.15, rare ×1.05, epic ×0.90, cursed ×0.50, legendary ×0.85`
- `chest`: `common ×0.35, uncommon ×0.90, rare ×1.45, epic ×1.65, cursed ×1.10, legendary ×1.55`
- `boss`: `common ×0.15, uncommon ×0.65, rare ×1.35, epic ×2.20, cursed ×1.40, legendary ×2.80`

### 4.2. Công thức `Luck` (`[0..1]`)

- **Tính điểm may mắn của nhân vật (`derivePlayerLuckRating`):**
  $$\text{luck} = \text{clamp}\Big(0,\; 1,\; \max(0, \text{crit} - 5)\times 0.008 + \max(0, \text{elementBonus})\times 0.002 + \max(0, \text{level} - 1)\times 0.005 + (\text{buffActive} ? 0.10 : 0) + \text{luckBonus}\Big)$$
  - *Ví dụ thực tế:* Tân thủ Lv.1 (`crit 10%`): `0.040`; Meadow Lv.4 (`crit 15%, elem 5%`): `0.105`; Quartz Lv.9 (`crit 24%, elem 20%`): `0.232`; Amber Lv.14 có buff (`crit 34%, elem 45%`): `0.487`; Endgame Lv.20 có buff (`crit 50%, elem 80%`): `0.715`.
  - Phía server cũng tự động `clampLuckRating` về `[0, 1]` để chống giả mạo.
- **Ảnh hưởng của `luck` lên rơi đồ & vàng:**
  1. **Tỷ lệ rơi từng dòng (`scaleDropChanceWithLuck`):** `chance_eff = min(0.995, base * (1 + 0.65 * luck * luckScale))` *(với đồ trang bị đúng Class đang chơi, `preferredClassBonus` cộng trước `+25%` ở quái/rương hoặc `+30%` ở Boss, giới hạn trước luck là `0.99`)*.
  2. **Dịch chuyển `qualityWeights` (`computeEffectiveQualityWeights`):** mỗi phẩm chất nhân thêm `max(0.10, 1 + shift * luck)` với hệ số `LUCK_QUALITY_SHIFT`:
     - `common: -0.45`, `uncommon: -0.10`, `rare: +0.55`, `epic: +1.15`, `cursed: +0.85`, `legendary: +1.80`.
  3. **Thưởng Vàng (`goldBonus`):** `round(baseGold * (1 + 0.25 * luck))` *(tối đa `+25%` Gold khi `luck = 1.0`)*.

### 4.3. Cơ chế Bảo Hiểm `Pity` (Soft + Hard Cap) & Điều Kiện Phụ

Mỗi cặp `(mapId, sourceKind)` có một `poolId` riêng (`32` pool cho 8 map × 4 nguồn), lưu bền vững theo tài khoản trên server/DB (`player_loot_pity_and_logs`):

| Nguồn (`sourceKind`) | Pool ID mẫu | `softPityStart` | `softPityStep` | `hardPity` | Cơ chế hoạt động |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `enemy` | `pity_<mapId>_enemy` | **8** | **+5%/lần** | **15** | Từ lần roll thứ 8–14 cộng dần `+5%..+35%` vào vật phẩm mục tiêu; lần 15 chắc chắn nổ mục tiêu (`pityTriggered: true`). |
| `boss` | `pity_<mapId>_boss` | **2** | **+15%/lần** | **5** | Từ lần hạ Boss thứ 2–4 cộng `+15%..+45%`; lần 5 bảo đảm rơi trang bị/vật phẩm mục tiêu. |
| `chest` | `pity_<mapId>_chest` | **2** | **+16%/lần** | **4** | Từ lần mở Rương thứ 2–3 cộng `+16%..+32%`; lần 4 bảo đảm nổ mục tiêu. |
| `mine` | `pity_<mapId>_mine` | **5** | **+10%/lần** | **10** | Từ lần đào Mỏ thứ 5–9 cộng `+10%..+50%`; lần 10 bảo đảm rơi nguyên liệu hiếm mục tiêu của mỏ. |

- **Reset Pity:** Ngay khi rơi tự nhiên trúng vật phẩm/phẩm chất mục tiêu (`targetRarityOrItemIds`) **hoặc** khi chạm ngưỡng `hardPity`, bộ đếm `pityCounters[poolId]` lập tức reset về **`0`**.
- **Điều kiện phụ (`LootConditions`):**
  - `minPlayerLevel`: Chặn roll ở cấp server (`403`) và client nếu dưới `map.minLevel`.
  - `firstClearOnly`: Cổ vật Boss ẩn ở 4 map gốc (`hid_boss_warden_mantle`, `hid_boss_prism_visor`, `hid_boss_null_treads`, `hid_boss_eraser_edge`) rơi **100%** ở lần hạ đầu (`alreadyCleared === false`) và chuyển sang `40%` (`45%` cho The Eraser) ở các lần sau.
  - `requiresRestoredBiome`: Rương & một số mỏ thưởng thêm Bột Sắc Tố / Xúc Xắc / Mảnh Lăng Kính khi vùng đã kích hoạt tối thiểu 1 Trụ Sắc Màu (`unlockedWaypoints.size > 0`).

### 4.4. Danh Sách 19 Vật Phẩm Độc Quyền Theo Bản Đồ (`MAP_EXCLUSIVE_ITEM_IDS`)

Hệ thống cách ly nghiêm ngặt đảm bảo đồ độc quyền của map nào **chỉ rơi duy nhất tại map đó** (bao gồm cả 4 Boss mở rộng độc lập: `boss_beach_warden` tại `beach`, `boss_marsh_blight` tại `marsh`, `boss_volcano_null` tại `volcano`, và `boss_ice_cave_null` tại `ice_cave`):

| `mapId` | Vật Phẩm Độc Quyền (`exclusiveToMaps`) |
| :--- | :--- |
| `meadow` | `mat_warden_crest` *(Ấn Chiến Thần Vệ Thạch)*, `hid_boss_warden_mantle` *(Áo Giáp Cổ Thụ Bất Diệt)* |
| `beach` | `mat_coral_pearl` *(Ngọc Trai San Hô)*, `mat_tide_salt` *(Muối Thủy Triều)* |
| `quartz` | `mat_crystal_heart` *(Trái Tim Pha Lê)*, `mat_elder_core` *(Lõi Cổ Thụ Đá)*, `hid_boss_prism_visor` *(Mũ Nhãn Rồng Lăng Kính)* |
| `marsh` | `mat_marsh_peat` *(Than Bùn Đầm Sương)*, `mat_marsh_lotus` *(Sen Phát Sáng Đầm Lầy)* |
| `amber` | `mat_amber_fang` *(Nanh Hổ Phách Cổ)*, `hid_boss_null_treads` *(Hài Hổ Phách Vô Ảnh)* |
| `volcano` | `mat_magma_core` *(Lõi Dung Nham Tro Đỏ)*, `mat_obsidian_shard` *(Mảnh Hắc Diệu Thạch)* |
| `ruins` | `mat_origin_star` *(Ngôi Sao Khởi Nguyên)*, `mat_eclipse_heart` *(Tim Nhật Thực Vô Cực)*, `hid_boss_eraser_edge` *(Kiếm Vô Sắc The Eraser)*, `hm_eclipse_crown` *(Vương Miện Nhật Thực)* |
| `ice_cave` | `mat_frost_crystal` *(Tinh Thể Băng Giá)*, `mat_permafrost_core` *(Lõi Băng Vĩnh Cửu)* |

*(Ghi chú: 26/159 vật phẩm trong `ITEMS` không nằm trong bảng drop tự nhiên gồm vũ khí khởi đầu, cổ vật chỉ chế tạo `craft_only`, đồ Gacha mùa và vật phẩm chỉ bán ở Shop Mira; 133 vật phẩm còn lại đều có trong export `map-drops.json/csv`.)*

---

## 5. Kỳ Vọng Thu Nhập (Expected Income) Theo Nguồn & 10 Phút Farm

### 5.1. Phương pháp tính kỳ vọng (`EV`)

Với mỗi bảng nguồn trong `MAP_SOURCE_LOOT_MATRIX` (trạng thái vùng đã khôi phục màu, Boss tính cho lượt farm lặp `repeat` và ghi chú thêm lượt `1st Clear` nếu khác biệt):
- **Gold trực tiếp:** $\text{EV}_{\text{gold}} = \frac{g_{\min} + g_{\max}}{2} \times (1 + 0.25 \times \text{luck})$
- **Giá trị quy đổi vật phẩm (`sellPrice`):** $\text{EV}_{\text{items}} = \sum \big(p_{\text{eff}} \times \frac{q_{\min} + q_{\max}}{2} \times \text{sellPrice}\big) + \text{bonusEquipmentRolls} \times \sum_{r} P(r \mid \text{weights}, \text{luck}) \times \overline{\text{sellPrice}}_r$
- **Tổng giá trị quy đổi (`Total EV`):** $\text{EV}_{\text{gold}} + \text{EV}_{\text{items}}$ *(chưa tính thêm giá trị **rã trang bị** thành Mảnh Lăng Kính: `1/2/4/8/10/15` mảnh cho `Common..Legendary`)*.
- **1 Camp Clear:** Trung bình cộng toàn bộ trại không phải Boss của map đó (`WORLD_CAMPS` cho 4 map gốc; các trại 2-quái trong `_resetExpansionMap` cho 4 map mở rộng).

### 5.2. Bảng Kỳ Vọng Thu Nhập Theo Từng Nguồn (`luck = 0` / trong ngoặc là `luck = 0.5`)

| `mapId` | 1 Camp Clear *(XP · Gold · Giá trị đồ · Tổng EV)* | 1 Boss Kill *(Repeat — Gold · Giá trị đồ · Tổng EV)* | 1 Rương *(Gold · Giá trị đồ · Tổng EV)* | 1 Mỏ *(Gold · Giá trị đồ · Tổng EV)* | Vật Phẩm Chiến Lược / Lượt *(Mảnh · Chìa · Đồ)* |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `town` | `0` *(An toàn)* | `0` | `0` | `0` | `—` |
| `meadow` | **284.5 XP** · `136.3G` + `257.0G` = **393.3G** *(`492.3G`)* | `230.0G` + `653.6G` = **883.6G** *(`1.023.6G`; 1st: `1.113.6G`)* | `90.0G` + `191.4G` = **281.4G** *(`327.8G`)* | `9.0G` + `32.1G` = **41.1G** *(`46.2G`)* | Camp: `0.34 Mảnh · 0.344 Chìa · 2.32 Đ`<br>Boss: `3.0 Mảnh · 1.08 Chìa · 5.57 Đ` |
| `beach` | **111.3 XP** · `52.0G` + `130.9G` = **182.9G** *(`232.0G`)* | `230.0G` + `773.2G` = **1.003.2G** *(`1.157.8G`)* | `90.0G` + `239.5G` = **329.5G** *(`387.6G`)* | `9.0G` + `86.4G` = **95.4G** *(`102.5G`)* | Camp: `0.143 Chìa · 0.77 Đ`<br>Boss: `3.5 Mảnh · 1.08 Chìa · 5.57 Đ` |
| `quartz` | **539.1 XP** · `249.9G` + `489.3G` = **739.2G** *(`917.5G`)* | `370.0G` + `1.295.0G` = **1.665.0G** *(`1.938.5G`; 1st: `1.910.0G`)* | `90.0G` + `322.1G` = **412.1G** *(`476.8G`)* | `9.0G` + `49.8G` = **58.8G** *(`64.3G`)* | Camp: `1.27 Mảnh · 0.354 Chìa · 2.73 Đ`<br>Boss: `4.0 Mảnh · 1.125 Chìa · 5.69 Đ` |
| `marsh` | **170.0 XP** · `77.3G` + `187.8G` = **265.2G** *(`333.1G`)* | `370.0G` + `1.323.7G` = **1.693.7G** *(`1.982.5G`)* | `90.0G` + `331.8G` = **421.8G** *(`490.2G`)* | `9.0G` + `92.2G` = **101.2G** *(`109.8G`)* | Camp: `0.23 Mảnh · 0.110 Chìa · 0.79 Đ`<br>Boss: `4.0 Mảnh · 1.125 Chìa · 5.69 Đ` |
| `amber` | **903.4 XP** · `403.3G` + `1.034.5G` = **1.437.8G** *(`1.812.3G`)* | `590.0G` + `2.450.5G` = **3.040.5G** *(`3.623.5G`; 1st: `3.430.5G`)* | `165.0G` + `432.2G` = **597.2G** *(`687.4G`)* | `9.0G` + `88.3G` = **97.3G** *(`107.4G`)* | Camp: `0.80 Mảnh · 0.364 Chìa · 3.37 Đ`<br>Boss: `1.17 Chìa · 9.00 Đ · 14.15 NL` |
| `volcano` | **401.0 XP** · `181.0G` + `609.3G` = **790.3G** *(`1.000.9G`)* | `590.0G` + `2.500.7G` = **3.090.7G** *(`3.703.7G`)* | `280.0G` + `553.9G` = **833.9G** *(`976.7G`)* | `9.0G` + `257.0G` = **266.0G** *(`292.2G`)* | Camp: `0.94 Mảnh · 0.172 Chìa · 1.92 Đ`<br>Boss: `1.17 Chìa · 9.00 Đ · 15.12 NL` |
| `ruins` | **1.315.0 XP** · `568.5G` + `1.944.6G` = **2.513.1G** *(`3.181.2G`)* | `1.325.0G` + `5.306.4G` = **6.631.4G** *(`7.743.0G`; 1st: `7.111.4G`)* | `165.0G` + `674.9G` = **839.9G** *(`970.8G`)* | `9.0G` + `151.9G` = **160.9G** *(`177.8G`)* | Camp: `4.62 Mảnh · 0.404 Chìa · 3.92 Đ`<br>Boss: `10.0 Mảnh · 1.50 Chìa · 10.25 Đ` |
| `ice_cave` | **450.0 XP** · `194.0G` + `649.3G` = **843.3G** *(`1.075.9G`)* | `590.0G` + `2.724.4G` = **3.314.4G** *(`4.016.1G`)* | `280.0G` + `748.7G` = **1.028.7G** *(`1.205.9G`)* | `9.0G` + `358.1G` = **367.1G** *(`390.7G`)* | Camp: `1.51 Mảnh · 0.130 Chìa · 1.15 Đ`<br>Boss: `1.17 Chìa · 8.70 Đ · 14.97 NL` |

> **Chú thích:** *`Mảnh` = Mảnh Lăng Kính (`mat_prism_shard`); `Chìa` = Chìa Rương Mùa tương ứng; `Đ` = Số trang bị kỳ vọng (chưa gồm bonus Pity khi chạm ngưỡng); `NL` = Tổng số nguyên liệu rơi.* Với **Rương (`chest`)**, đây là phần thưởng mở một lần theo tiến độ Trụ/Boss, không tính vào vòng lặp farm vô hạn 10 phút.

### 5.3. Ước Tính Thu Nhập / 10 Phút Farm Theo Map

Nhịp farm solo thực tế trong **10 phút (600 giây)** được tính từ chu kỳ hồi sinh thực tế (`WORLD_CAMPS`: `18–42s`, `EXPANSION_MAPS`: `45s` với 2 quái/trại, `WORLD_RESOURCES`: `26–38s`) theo công thức:
$$\text{Thu nhập 10p} = N_{\text{camp}} \times \text{EV}_{\text{camp}} + N_{\text{mine}} \times \text{EV}_{\text{mine}} \quad (+ \text{EV}_{\text{boss}} \text{ nếu kèm 1 lượt Boss})$$

| `mapId` | Nhịp Chuẩn / 10 Phút (`N_camp + N_mine`) | XP / 10p | Gold Trực Tiếp (`L=0` / `L=0.5`) | Tổng EV Farm Trại+Mỏ (`L=0` / `L=0.5`) | Tổng EV Kèm 1 Boss (`L=0` / `L=0.5`) | Điểm Nhấn Farm |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `meadow` | `15 Camp + 10 Mỏ` | **4.268 XP** | `2.135G` / `2.402G` | **6.311G** / **7.847G** | **7.195G** / **8.871G** | Farm Quặng Sắt + Lõi Glitch + Chìa Xuân, nâng đồ `+1..+3`. |
| `beach` | `24 Camp + 12 Mỏ` | **2.671 XP** | `1.356G` / `1.525G` | **5.534G** / **6.798G** | **6.537G** / **7.956G** | Mỏ San Hô/Muối Triều cho EV mỏ rất cao (`95.4G/mỏ`), dễ dọn trại. |
| `quartz` | `14 Camp + 10 Mỏ` | **7.547 XP** | `3.589G` / `4.036G` | **10.937G** / **13.488G** | **12.602G** / **15.427G** | Nguồn Mảnh Thạch Anh + Mảnh Lăng Kính (`~20.8–27.7 mảnh/10p`). |
| `marsh` | `22 Camp + 12 Mỏ` | **3.740 XP** | `1.809G` / `2.035G` | **7.049G** / **8.646G** | **8.743G** / **10.629G** | Săn `mat_marsh_lotus` & `mat_marsh_peat` + mỏ Nhựa Cổ (`101.2G/mỏ`). |
| `amber` | `13 Camp + 10 Mỏ` | **11.744 XP** | `5.333G` / `5.999G` | **19.664G** / **24.634G** | **22.705G** / **28.258G** | Bước nhảy thu nhập lớn: `1.438G/camp`, nguồn Mảnh Hổ Phách & đồ T4. |
| `volcano` | `22 Camp + 10 Mỏ` | **8.822 XP** | `4.072G` / `4.580G` | **20.047G** / **24.942G** | **23.138G** / **28.646G** | Mỏ Hắc Diệu Thạch (`266G/mỏ`) + trại Chiến Binh Hổ Phách rất giàu đồ T4. |
| `ruins` | `11 Camp + 8 Mỏ` | **14.465 XP** | `6.326G` / `7.116G` | **28.931G** / **36.416G** | **35.562G** / **44.159G** | Map kiếm Gold & XP nhanh nhất game (`~50–65 Mảnh Lăng Kính/10p`), rơi đồ T5. |
| `ice_cave` | `20 Camp + 10 Mỏ` | **9.000 XP** | `3.970G` / `4.467G` | **20.537G** / **25.425G** | **23.851G** / **29.441G** | Tỉ lệ `Epic+Legendary` cao nhất (`54%` ở quái, `71.3%` ở Boss) & mỏ Băng Lam (`367.1G/mỏ`). |

---

## 6. Kiểm Chứng & Đồng Bộ Wiki

Mọi thay đổi về thông số drop hoặc cân bằng đều phải chạy lại:

```bash
npm run export:map-drops
npm test
```

- [`scripts/exportMapDrops.ts`](../scripts/exportMapDrops.ts) tự kiểm tra `findLootMatrixGaps() === []`, mọi `itemId` tồn tại trong `ITEMS`, mọi `chance ∈ [0, 1]`, mọi `pity` có `1 <= softPityStart <= hardPity`, và không rò rỉ đồ độc quyền giữa các map trước khi ghi [`public/data/map-drops.json`](../public/data/map-drops.json) và [`public/data/map-drops.csv`](../public/data/map-drops.csv).
- [`tests/phase4ExportTests.ts`](../tests/phase4ExportTests.ts) kiểm tra không trôi lệch giữa dữ liệu xuất trên đĩa, `MAP_SOURCE_LOOT_MATRIX`, `MAP_CATALOG` và các bảng số liệu cốt lõi trong tài liệu này.
