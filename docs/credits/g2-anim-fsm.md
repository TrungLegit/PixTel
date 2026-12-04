# PIXTEL — Phase G2: Declarative Animation & 0-GC FSM (`docs/credits/g2-anim-fsm.md`)

> **Module:** `src/graphics/animData.ts`, `src/graphics/animStateMachine.ts`, `tests/g2AnimSuite.ts`
> **Nhánh cô lập:** `feat/g2-anim-fsm` (tách từ `004378b` `feat/g0-g1-wave1-foundation`)
> **Giấy phép:** MIT License (mã TypeScript tự phát triển nội bộ dự án PixTel, không phụ thuộc asset bên thứ ba)

---

## 1. Kiến Trúc & Quy Chuẩn Tham Chiếu

- Bám sát quy chuẩn chuyển động 3 pha (`Anticipation / Active+Smear / Recovery`) và hợp đồng `Frame Events` tại:
  - [docs/ART_STYLE.md](../ART_STYLE.md) — Mục 4 (Hero 4 Class, 12+ trạng thái animation, NPC 3 trạng thái) & Mục 5 (Quái & Boss 2f `:atk`, `counter_windup`, `boss_intro`, `phase_shift`, `signature`).
  - [docs/VFX_STYLE.md](../VFX_STYLE.md) — Mục 1.5 (`Frame Events`: `onHitFrame`, `onVfxFrame`, `onFootstep`, `onAfterimage`, `onAudioCue`, `onIFrameEnd`) & Mục 2.2 (`Co-op Visual Target Micro-Freeze`).
- **Tách Chunk An Toàn:** `animData.ts` và `animStateMachine.ts` chỉ dùng TypeScript thuần, không import DOM hay `src/vfx/*` / `src/data/*`, tránh hoàn toàn circular chunk trong `vite.config.ts`.

---

## 2. Thành Phần Đã Triển Khai

1. **`src/graphics/animData.ts`:**
   - Khai báo kiểu chuẩn: `AnimPhase`, `AnimEventKind`, `AnimFrameEvent`, `AnimClipSpec` (`id`, `frames`, `fps`, `loop`, `speedScale`, `cancelableFromFrame`, `events`, `squashStretch`, kèm metadata tùy chọn `priority`, `interruptPriority`, `activeFrame`, `recoveryFrame`, `holdOnEnd`, `canExitTo`).
   - Định nghĩa đầy đủ dữ liệu clip:
     - `HERO_ANIM_CLIPS` (`15` trạng thái): `idle`, `walk`, `run`, `sprint`, `attack_1`, `attack_2`, `attack_3`, `charge`, `skill_e`, `ult_q`, `dash`, `hurt`, `downed`, `revive`, `sit_rest`.
     - `NPC_ANIM_CLIPS` (`3` trạng thái): `idle`, `talk`, `quest_alert`.
     - `ENEMY_ANIM_CLIPS` (`7` trạng thái): `idle`, `move`, `windup`, `attack` (`2f` Ant+Act), `counter_windup`, `hurt`, `death`.
     - `BOSS_ANIM_CLIPS` (`10` trạng thái): kế thừa toàn bộ `ENEMY_ANIM_CLIPS` + `boss_intro`, `phase_shift`, `signature`.
2. **`src/graphics/animStateMachine.ts`:**
   - Lớp `AnimStateMachine<TClipId extends string = string>` vận hành **0 GC trong `step(dt)`** (pre-compile clip, sắp xếp event và cấp phát sẵn `_snapshot` + `_firedSlots` từ `constructor`).
   - Chống ngắt sai nhịp (`walk`/`attack_2` không ngắt `attack_1` trước `cancelableFromFrame`), hỗ trợ super-armor (`ult_q`, `dash`, `phase_shift`), khóa trạng thái `downed`/`death` (`holdOnEnd`) và mở lối thoát hợp lệ sang `revive`.
   - Bắn từng `AnimFrameEvent` chính xác 1 lần khi con trỏ vượt qua frame (kể cả khi `dt` nhỏ `1/120`, lớn nhảy nhiều frame, hoặc quay nhiều vòng `loop`).
   - Hỗ trợ `applyTargetMicroFreeze(durationMs)` cho hiệu ứng Co-op không làm dừng mô phỏng toàn cục.
3. **`tests/g2AnimSuite.ts`:**
   - Export `runG2AnimSuite(): string[]` dùng `node:assert/strict` để `g2-shepherd` gắn vào `tests/featureTests.ts`.
