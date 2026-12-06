import {
  ITEMS,
  RARITY_INFO,
  getItemTier,
  getTierBadge,
  resolveClassReward,
} from "../data/items";
import { STORY_CUTSCENES, type StoryCutsceneId } from "../data/cutscenes";
import { BOSS_CODEX, LORE_TABLETS, WORLD_PROLOGUE } from "../data/lore";
import { QUESTS } from "../data/quests";
import {
  CHRONICLE_ENTRIES,
  COSMETIC_AURAS,
  COSMETIC_TITLES,
  TRIAL_SHRINES,
} from "../data/progression";
import { findNpcById } from "../data/regionalNpcs";
import { BIOME_CONFIGS } from "../data/worldConfig";
import type { PixTelOpenWorldGame } from "../game";
import { sfx } from "../audio/chiptuneSynth";
import { DEFAULT_HERO_NAME, sanitizePlayerName } from "../utils/playerName";
import {
  escapeHtml,
  renderKeycap,
  renderPixelIcon,
  renderPixelProgressBar,
} from "./pixelUiKit";

function toBarSteps(cur: number, max: number, cap = 10): { current: number; total: number } {
  const safeMax = Math.max(1, max);
  const clamped = Math.max(0, Math.min(safeMax, cur));
  if (safeMax <= cap) {
    return { current: clamped, total: safeMax };
  }
  const scaled = clamped === 0 ? 0 : Math.max(1, Math.round((clamped / safeMax) * cap));
  return { current: Math.min(cap, scaled), total: cap };
}

/**
 * RPG Quest Journal & Lore Codex Modal [J]:
 * - Tab 1: Active, Available & Completed Story Quests (with Act chapters & lore quotes)
 * - Tab 2: Biên Niên Sử Aethel-16 (World Prologue, 8 Ancient Lore Tablets & 4 Boss Codex Profiles)
 * - Tab 3: Phim Cốt Truyện (Replay any unlocked pixelfx + codixel Story Cutscene)
 * - Tab 4: Hành Trình, Bệ Thử Thách, Danh Hiệu & Hào Quang
 */
export class QuestJournalModalUI {
  private game: PixTelOpenWorldGame;
  private root: HTMLElement;
  private bodyEl: HTMLElement;
  private tab: "quests" | "lore" | "cutscenes" | "chronicle" = "quests";
  private questFilter: "all" | "main" | "side" | "bounty" = "all";
  private focusedLoreId: string | null = null;

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
    this.root = document.getElementById("modal-journal")!;
    this.bodyEl = document.getElementById("journal-body")!;
    this.bodyEl.classList?.add("pixel-scrollbar");

    const hdrTitle = this.root.querySelector?.(".modal-header > div");
    if (hdrTitle) {
      hdrTitle.innerHTML = `<span class="j-tome-title">${renderPixelIcon("book", 16)} <span>SỔ NHIỆM VỤ &amp; BIÊN NIÊN SỬ AETHEL-16</span> ${renderKeycap("J")}</span>`;
    }

    document.getElementById("btn-close-journal")!.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal(null);
    });
  }

  show(payload?: { tab?: "quests" | "lore" | "cutscenes" | "chronicle"; loreId?: string }) {
    if (payload?.tab) this.tab = payload.tab;
    this.focusedLoreId = payload?.loreId ?? null;
    this.root.classList.remove("hidden");
    this.render();
  }

  hide() {
    this.root.classList.add("hidden");
  }

  render() {
    const loreCount = this.game.discoveredLore.size;
    const seenCount = STORY_CUTSCENES.filter(
      (s) => s.alwaysUnlocked || this.game.seenCutscenes.has(s.id)
    ).length;
    const activeQuestCount = QUESTS.filter((q) => {
      const st = this.game.quests.getState(q.id);
      return st === "active" || st === "completable";
    }).length;

    const navHtml = `
      <div class="j-book-tabs" role="tablist">
        <button type="button" class="pixel-book-tab ${this.tab === "quests" ? "active" : ""}" id="j-tab-quests">
          ${renderPixelIcon("quest", 14)}
          <span>NHIỆM VỤ &amp; HỒI TRUYỆN</span>
          <span class="j-tab-count">${activeQuestCount}</span>
        </button>
        <button type="button" class="pixel-book-tab ${this.tab === "lore" ? "active" : ""}" id="j-tab-lore">
          ${renderPixelIcon("book", 14)}
          <span>BIÊN NIÊN SỬ</span>
          <span class="j-tab-count">${loreCount}/${LORE_TABLETS.length}</span>
        </button>
        <button type="button" class="pixel-book-tab ${this.tab === "cutscenes" ? "active" : ""}" id="j-tab-cutscenes">
          ${renderPixelIcon("film", 14)}
          <span>PHIM CỐT TRUYỆN</span>
          <span class="j-tab-count">${seenCount}/${STORY_CUTSCENES.length}</span>
        </button>
        <button type="button" class="pixel-book-tab ${this.tab === "chronicle" ? "active" : ""}" id="j-tab-chronicle">
          ${renderPixelIcon("compass", 14)}
          <span>HÀNH TRÌNH &amp; THỬ THÁCH</span>
        </button>
      </div>
    `;

    const contentHtml =
      this.tab === "quests"
        ? this._buildQuestsHtml()
        : this.tab === "lore"
          ? this._buildLoreHtml()
          : this.tab === "cutscenes"
            ? this._buildCutscenesHtml()
            : this._buildChronicleHtml();

    this.bodyEl.innerHTML = `${navHtml}<div class="j-ledger-page j-scroll-unroll">${contentHtml}</div>`;

    this.bodyEl.querySelector("#j-tab-quests")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.tab = "quests";
      this.focusedLoreId = null;
      this.render();
    });
    this.bodyEl.querySelector("#j-tab-lore")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.tab = "lore";
      this.render();
    });
    this.bodyEl.querySelector("#j-tab-cutscenes")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.tab = "cutscenes";
      this.render();
    });
    this.bodyEl.querySelector("#j-tab-chronicle")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.tab = "chronicle";
      this.render();
    });
    this.bodyEl.querySelector("#btn-j-open-profile")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal("hero_profile", { tab: "fx" });
    });
    this.bodyEl.querySelectorAll("[data-select-title]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = (el as HTMLElement).dataset.selectTitle;
        if (id) this.game.selectCosmeticTitle(id);
        this.render();
      });
    });
    this.bodyEl.querySelectorAll("[data-select-aura]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = (el as HTMLElement).dataset.selectAura;
        if (id) this.game.selectCosmeticAura(id);
        this.render();
      });
    });
    this.bodyEl.querySelectorAll("[data-replay-scene]").forEach((el) => {
      el.addEventListener("click", () => {
        const sid = (el as HTMLElement).dataset.replayScene as StoryCutsceneId;
        if (!sid) return;
        sfx.playUiClick();
        this.game.playCutscene(sid, "journal");
      });
    });
    this.bodyEl.querySelectorAll("[data-jfilter]").forEach((el) => {
      el.addEventListener("click", () => {
        sfx.playUiClick();
        this.questFilter =
          ((el as HTMLElement).dataset.jfilter as "all" | "main" | "side" | "bounty") ?? "all";
        this.render();
      });
    });

    if (this.focusedLoreId) {
      const targetEl = this.bodyEl.querySelector(`[data-lore-card="${this.focusedLoreId}"]`);
      targetEl?.scrollIntoView({ behavior: "instant", block: "center" });
    }
  }

  private _renderRewardBadges(
    gold: number,
    xp: number,
    allRewards: readonly { defId: string; qty: number }[],
    label = "Thưởng"
  ): string {
    const itemPills = allRewards
      .map((r) => {
        const def = ITEMS[r.defId];
        const tier = getItemTier(def);
        const tInfo = getTierBadge(def);
        const rColor = def ? RARITY_INFO[def.rarity].color : "#44ee88";
        return `<span class="reward-item-pill tier-${tier}" data-review-def="${escapeHtml(r.defId)}" style="--tier-color:${rColor}"><span class="reward-tier-tag" style="color:${tInfo.color}">${escapeHtml(tInfo.badge)}</span><span>${escapeHtml(def?.name ?? r.defId)}</span><b>×${r.qty}</b></span>`;
      })
      .join("");

    return `
      <div class="j-rewards-row">
        <span class="j-rewards-lbl">${escapeHtml(label)}:</span>
        <span class="j-reward-badge reward-gold">${renderPixelIcon("coin", 12)} <b>${gold} G</b></span>
        <span class="j-reward-badge reward-xp">${renderPixelIcon("spark", 12)} <b>${xp} XP</b></span>
        ${itemPills}
      </div>
    `;
  }

  private _buildQuestsHtml(): string {
    const sections = {
      active: [] as string[],
      available: [] as string[],
      completed: [] as string[],
      locked: [] as string[],
    };

    let countMain = 0;
    let countSide = 0;
    let countBounty = 0;
    for (const q of QUESTS) {
      const cat = q.category ?? (q.isMain ? "main" : "bounty");
      if (cat === "main") countMain += 1;
      else if (cat === "side") countSide += 1;
      else countBounty += 1;
    }

    const filterBtns = [
      { id: "all", label: "Tất cả", count: QUESTS.length },
      { id: "main", label: "Chính Tuyến", count: countMain },
      { id: "side", label: "Chuỗi Phụ", count: countSide },
      { id: "bounty", label: "Truy Nã", count: countBounty },
    ]
      .map(
        (b) => `
          <button type="button" class="pixel-chip jfilter-${b.id} ${this.questFilter === b.id ? "active" : ""}" data-jfilter="${b.id}">
            <span>${b.label}</span>
            <span class="j-chip-count">${b.count}</span>
          </button>
        `
      )
      .join("");

    for (const q of QUESTS) {
      const qCat = q.category ?? (q.isMain ? "main" : "bounty");
      if (this.questFilter !== "all" && qCat !== this.questFilter) continue;

      const st = this.game.quests.getState(q.id);
      const p = this.game.quests.progress[q.id];
      const giver = findNpcById(q.giverNpcId)?.name ?? "NPC";
      const allRewards = [
        ...(q.rewards.items ?? []),
        ...(q.rewards.classRewards ?? []).map((key) => ({
          defId: resolveClassReward(this.game.player.classId, key),
          qty: 1,
        })),
      ];

      const qTagClass = qCat === "main" ? "main" : qCat === "side" ? "side-chain" : "side";
      const qTagLabel = qCat === "main" ? "CHÍNH TUYẾN" : qCat === "side" ? "NHIỆM VỤ PHỤ" : "TRUY NÃ";
      const qAccent = qCat === "main" ? "#ffe066" : qCat === "side" ? "#4be8ff" : "#c266ff";

      if (st === "locked") {
        const prereqTitle =
          QUESTS.find((pq) => pq.id === q.prereqQuestId)?.title ?? q.prereqQuestId ?? "Nhiệm vụ trước";
        sections.locked.push(`
          <div class="pixel-card quest-card j-quest-card state-locked qcat-${qCat}">
            <div class="quest-meta-strip">
              <div class="quest-meta-left">
                ${q.chapter ? `<span>${escapeHtml(q.chapter)}</span>` : ""}
                ${q.chainName ? `<span>· ${escapeHtml(q.chainName)}</span>` : ""}
                ${q.recommendedLevel ? `<span class="quest-lvl-pill">LV.${q.recommendedLevel}</span>` : ""}
              </div>
              <span class="j-giver-pill">${escapeHtml(giver)}</span>
            </div>
            <div class="quest-card-top">
              <div class="j-quest-title-wrap">
                <span class="quest-tag ${qTagClass}">${qTagLabel}</span>
                <b class="j-quest-title" style="color:#b8c2e0">${renderPixelIcon("lock", 12)} ${escapeHtml(q.title)}</b>
              </div>
            </div>
            <div class="j-summary" style="color:#9ba4bf">Yêu cầu hoàn thành trước: <b style="color:#ffe066">${escapeHtml(prereqTitle)}</b></div>
            ${this._renderRewardBadges(q.rewards.gold, q.rewards.xp, allRewards, "Thưởng dự kiến")}
          </div>
        `);
        continue;
      }

      const objs = q.objectives
        .map((o) => {
          const cur = p?.counts[o.id] ?? 0;
          const displayCur = st === "completed" ? o.required : Math.min(o.required, cur);
          const done = st === "completed" || cur >= o.required;
          const steps = toBarSteps(displayCur, o.required, 10);
          const barHtml =
            o.required > 1
              ? renderPixelProgressBar(steps.current, steps.total, done ? "#44ee88" : qAccent)
              : "";
          return `
            <div class="j-obj ${done ? "done" : ""}">
              <div class="j-obj-row">
                <span class="j-obj-left">
                  <span class="j-obj-check" aria-hidden="true">${done ? "✓" : " "}</span>
                  <span>${escapeHtml(o.label)}</span>
                </span>
                <span class="j-obj-count">${displayCur}/${o.required}</span>
              </div>
              ${barHtml}
            </div>
          `;
        })
        .join("");

      const loreQuote = q.loreNote
        ? `<div class="quest-lore-quote">"${escapeHtml(q.loreNote)}"</div>`
        : "";

      const statePill =
        st === "completable"
          ? `<span class="j-state-pill ready">★ SẴN SÀNG TRẢ</span>`
          : st === "active"
            ? `<span class="j-state-pill active">ĐANG LÀM</span>`
            : st === "completed"
              ? `<span class="j-state-pill done">✓ HOÀN THÀNH</span>`
              : "";

      const card = `
        <div class="pixel-card quest-card j-quest-card state-${st} qcat-${qCat}">
          ${
            q.chapter || q.chainName || q.recommendedLevel
              ? `
            <div class="quest-meta-strip">
              <div class="quest-meta-left">
                ${q.chapter ? `<span>${escapeHtml(q.chapter)}</span>` : ""}
                ${q.chainName ? `<span>· ${escapeHtml(q.chainName)}</span>` : ""}
                ${q.recommendedLevel ? `<span class="quest-lvl-pill">ĐỀ XUẤT LV.${q.recommendedLevel}</span>` : ""}
              </div>
              <span class="j-giver-pill">${escapeHtml(giver)}</span>
            </div>
          `
              : `<div class="quest-meta-strip"><div class="quest-meta-left"><span>${qTagLabel}</span></div><span class="j-giver-pill">${escapeHtml(giver)}</span></div>`
          }
          <div class="quest-card-top">
            <div class="j-quest-title-wrap">
              <span class="quest-tag ${qTagClass}">${qTagLabel}</span>
              <b class="j-quest-title">${escapeHtml(q.title)}</b>
            </div>
            ${statePill}
          </div>
          <div class="j-summary">${escapeHtml(q.summary)}</div>
          ${loreQuote}
          ${st === "active" || st === "completable" ? `<div class="j-obj-list">${objs}</div>` : ""}
          ${this._renderRewardBadges(q.rewards.gold, q.rewards.xp, allRewards)}
        </div>
      `;

      if (st === "active" || st === "completable") sections.active.push(card);
      else if (st === "available") sections.available.push(card);
      else sections.completed.push(card);
    }

    return `
      <div class="j-filter-bar">${filterBtns}</div>
      <div class="section-hdr">${renderPixelIcon("sword", 14)} ĐANG THỰC HIỆN (${sections.active.length})</div>
      ${sections.active.join("") || `<div class="detail-empty">Chưa có nhiệm vụ đang làm. Gặp Trưởng Làng Elian, Thợ Rèn Kael hoặc Thương Nhân Mira ở Thị Trấn!</div>`}
      <div class="section-hdr">${renderPixelIcon("quest", 14)} CÓ THỂ NHẬN NGAY (${sections.available.length})</div>
      ${sections.available.join("") || `<div class="detail-empty">Không có nhiệm vụ mới khả dụng lúc này.</div>`}
      <div class="section-hdr">${renderPixelIcon("lock", 14)} CHUỖI SẮP MỞ KHÓA (${sections.locked.length})</div>
      ${sections.locked.join("") || `<div class="detail-empty">Mọi chuỗi nhiệm vụ đều đã được mở khóa!</div>`}
      <div class="section-hdr">${renderPixelIcon("trophy", 14)} ĐÃ HOÀN THÀNH (${sections.completed.length})</div>
      ${sections.completed.join("") || `<div class="detail-empty">Chưa hoàn thành nhiệm vụ nào.</div>`}
    `;
  }

  private _buildLoreHtml(): string {
    const discovered = this.game.discoveredLore.size;
    const prologueHtml = `
      <div class="pixel-card lore-prologue-card">
        <div class="lore-prologue-hdr">
          ${renderPixelIcon("book", 16)}
          <span>${escapeHtml(WORLD_PROLOGUE.worldName)} — ${escapeHtml(WORLD_PROLOGUE.headline)}</span>
        </div>
        ${WORLD_PROLOGUE.paragraphs
          .map((p) => `<p class="lore-p">${escapeHtml(p)}</p>`)
          .join("")}
      </div>
    `;

    const progressHtml = `
      <div class="j-progress-banner">
        <div class="j-progress-hdr">
          <span>${renderPixelIcon("spark", 14)} TIẾN ĐỘ GIẢI MÃ BIA KÝ LĂNG KÍNH</span>
          <span style="color:#c266ff">${discovered}/${LORE_TABLETS.length} BIA KÝ</span>
        </div>
        ${renderPixelProgressBar(discovered, LORE_TABLETS.length, "#c266ff")}
      </div>
    `;

    const tabletsHtml = LORE_TABLETS.map((t, idx) => {
      const unlocked = this.game.discoveredLore.has(t.id);
      const isFocused = this.focusedLoreId === t.id;
      const biomeName = BIOME_CONFIGS[t.biome].name;
      if (!unlocked) {
        return `
          <div class="pixel-card lore-tablet-card is-locked">
            <div class="lore-tablet-top">
              <b style="color:#9aa4c4;font-size:14px">${renderPixelIcon("lock", 12)} Bia Ký #${idx + 1}: ??? (${escapeHtml(t.chapter)})</b>
              <span style="color:#5ef2ff;font-size:12px;font-weight:700">Vị trí: ${escapeHtml(biomeName)} (${t.tx}, ${t.ty})</span>
            </div>
            <div class="j-summary" style="color:#8f97b5;font-size:12px">
              Hãy tìm Bia Đá Cổ phát sáng trên bản đồ (chấm tím trên Minimap) và nhấn ${renderKeycap("F")} để giải mã ký ức này!
            </div>
          </div>
        `;
      }
      const tabletRewardItems = t.rewardItem ? [t.rewardItem] : [];
      return `
        <div class="pixel-card lore-tablet-card ${isFocused ? "is-focused" : ""}" data-lore-card="${t.id}" style="border-color:${isFocused ? "#ffe066" : t.accent}">
          <div class="lore-tablet-top">
            <span class="lore-chapter" style="color:${t.accent}">${escapeHtml(t.chapter)} · ${escapeHtml(biomeName)}</span>
            <span class="lore-author">— ${escapeHtml(t.author)}</span>
          </div>
          <div style="font-size:14px;font-weight:800;color:#ffffff">
            ${renderPixelIcon("spark", 12)} Bia Ký #${idx + 1}: ${escapeHtml(t.title)}
          </div>
          ${t.body
            .map((para) => `<p class="lore-p">${escapeHtml(para)}</p>`)
            .join("")}
          ${this._renderRewardBadges(t.rewardGold, t.rewardXp, tabletRewardItems, "Phần thưởng giải mã")}
        </div>
      `;
    }).join("");

    const bossesHtml = BOSS_CODEX.map((b) => {
      return `
        <div class="pixel-card boss-codex-card">
          <div style="font-size:12px;color:#ff8ea3;font-weight:800">${escapeHtml(b.chapter)} · ${escapeHtml(b.biomeLabel)}</div>
          <div style="font-size:14px;font-weight:800;color:#ffe066">${renderPixelIcon("skull", 14)} ${escapeHtml(b.name)}</div>
          <div style="font-size:12px;color:#b2bddb"><i>${escapeHtml(b.title)}</i></div>
          <div class="j-summary" style="font-size:12px">${escapeHtml(b.lore)}</div>
          <div class="boss-codex-hint"><b>💡 Chiến thuật khắc chế:</b> ${escapeHtml(b.weaknessHint)}</div>
        </div>
      `;
    }).join("");

    return `
      ${prologueHtml}
      ${progressHtml}
      <div class="section-hdr">${renderPixelIcon("book", 14)} 8 BIA KÝ LĂNG KÍNH CỔ XƯA (${discovered}/${LORE_TABLETS.length})</div>
      ${tabletsHtml}
      <div class="section-hdr">${renderPixelIcon("skull", 14)} HỒ SƠ 4 THỦ LĨNH &amp; THE ERASER</div>
      <div class="boss-codex-grid">${bossesHtml}</div>
    `;
  }

  private _buildCutscenesHtml(): string {
    const seenCount = STORY_CUTSCENES.filter(
      (s) => s.alwaysUnlocked || this.game.seenCutscenes.has(s.id)
    ).length;

    const cards = STORY_CUTSCENES.map((sc) => {
      const unlocked = Boolean(sc.alwaysUnlocked || this.game.seenCutscenes.has(sc.id));
      return `
        <div class="pixel-card quest-card cs-journal-card ${unlocked ? "" : "is-locked"}" style="border-color:${unlocked ? sc.accent : "#353954"}">
          <div class="quest-card-top">
            <div style="min-width:0">
              <div style="font-size:12px;font-weight:800;color:${unlocked ? sc.accent : "#7e86a4"}">${escapeHtml(sc.chapter)} · ${sc.beats.length} PHÂN CẢNH</div>
              <div style="font-size:14px;font-weight:800;color:${unlocked ? "#ffe066" : "#9ba4bf"};margin-top:2px">
                ${unlocked ? renderPixelIcon("film", 14) : renderPixelIcon("lock", 14)} ${escapeHtml(sc.title)}
              </div>
            </div>
            ${
              unlocked
                ? `<button type="button" class="px-btn sm primary" data-replay-scene="${sc.id}">▶ XEM LẠI PHIM</button>`
                : `<span class="quest-tag side">CHƯA MỞ KHÓA</span>`
            }
          </div>
          <div class="j-summary" style="color:${unlocked ? "#dbe4ff" : "#8e96b4"}">
            ${escapeHtml(
              (unlocked ? sc.subtitle : `Cách mở khóa: ${sc.unlockHint}`).replaceAll(
                "{PLAYER_NAME}",
                sanitizePlayerName(this.game.player.name || this.game.pendingPlayerName, DEFAULT_HERO_NAME)
              )
            )}
          </div>
        </div>
      `;
    }).join("");

    return `
      <div class="pixel-card cs-cinema-banner">
        <div class="j-progress-hdr">
          <span style="color:#5ef2ff">${renderPixelIcon("film", 16)} RẠP CHIẾU BIÊN NIÊN SỬ AETHEL-16</span>
          <span style="color:#ffe066">${seenCount}/${STORY_CUTSCENES.length} ĐÃ MỞ</span>
        </div>
        <div style="color:#cbd5e1;font-size:12px">Xem lại toàn bộ các phân cảnh cốt truyện 16-bit sống động kết hợp hiệu ứng <b>pixelfx</b> &amp; nhân vật <b>codixel</b> mà bạn đã mở khóa trong hành trình!</div>
        ${renderPixelProgressBar(seenCount, STORY_CUTSCENES.length, "#c266ff")}
      </div>
      ${cards}
    `;
  }

  private _buildChronicleHtml(): string {
    const goal = this.game.getMicroGoal();
    const goalSteps = toBarSteps(goal.current, goal.target, 10);

    const chronicle = CHRONICLE_ENTRIES.map((entry) => {
      const unlocked = this.game.chronicleEntries.has(entry.id);
      return `
        <div class="pixel-card quest-card ${unlocked ? "" : "is-locked"}" style="border-color:${unlocked ? "#ffe066" : "#353954"};opacity:${unlocked ? 1 : 0.7}">
          <div style="font-size:14px;font-weight:800;color:${unlocked ? "#ffe066" : "#8e96b4"}">
            ${unlocked ? renderPixelIcon("trophy", 12) : renderPixelIcon("lock", 12)} ${escapeHtml(unlocked ? entry.title : "Ký ức chưa được ghi")}
          </div>
          <div class="j-summary">${escapeHtml(unlocked ? entry.text : "Hãy tiếp tục khám phá để mở khóa ghi chép này.")}</div>
        </div>
      `;
    }).join("");

    const titles = COSMETIC_TITLES.map((title) => {
      const unlocked = this.game.isCosmeticTitleUnlocked(title.id);
      const selected = this.game.selectedTitle === title.id;
      return `
        <button type="button" class="px-btn sm ${selected ? "primary" : ""}" data-select-title="${title.id}" ${unlocked ? "" : "disabled"}>
          ${selected ? "✓ " : unlocked ? "" : `${renderPixelIcon("lock", 12)} `}${escapeHtml(title.label)} · ${escapeHtml(title.requirement)}
        </button>
      `;
    }).join("");

    const auras = COSMETIC_AURAS.map((aura) => {
      const unlocked = this.game.isCosmeticAuraUnlocked(aura.id);
      const selected = this.game.selectedAura === aura.id;
      const swatch = aura.color
        ? `<span class="aura-swatch" style="background:${aura.color}"></span>`
        : "";
      return `
        <button type="button" class="px-btn sm ${selected ? "primary" : ""}" data-select-aura="${aura.id}" ${unlocked ? "" : "disabled"}>
          ${swatch}${selected ? "✓ " : unlocked ? "" : `${renderPixelIcon("lock", 12)} `}${escapeHtml(aura.label)} · ${escapeHtml(aura.requirement)}
        </button>
      `;
    }).join("");

    const trials = TRIAL_SHRINES.map((trial) => {
      const postgameLocked = trial.id === "trial_eraser_echo" && !this.game.getPostgameUnlocked();
      const complete = this.game.completedTrials.has(trial.id);
      return `
        <div class="pixel-card trial-card" style="border-color:${complete ? "#44ee88" : postgameLocked ? "#353954" : "#5ef2ff"}">
          <div style="font-size:14px;font-weight:800;color:${complete ? "#44ee88" : postgameLocked ? "#8e96b4" : "#5ef2ff"}">
            ${complete ? "✓" : postgameLocked ? renderPixelIcon("lock", 12) : "✦"} ${escapeHtml(trial.title)}
          </div>
          <div class="j-summary">${escapeHtml(postgameLocked ? "Mở khóa khi gần khôi phục toàn bộ màu sắc và đánh bại 4 Boss." : trial.description)}</div>
          ${this._renderRewardBadges(trial.rewardGold, trial.rewardXp, [])}
        </div>
      `;
    }).join("");

    return `
      <div class="pixel-card chronicle-goal-card">
        <div class="quest-card-top">
          <b style="color:#5ef2ff;display:inline-flex;align-items:center;gap:6px">${renderPixelIcon("compass", 14)} MỤC TIÊU NHỎ TIẾP THEO</b>
          <span style="font-weight:800;color:#ffe066;font-variant-numeric:tabular-nums">${goal.current}/${goal.target}</span>
        </div>
        <div class="j-summary">${escapeHtml(goal.text)}</div>
        ${renderPixelProgressBar(goalSteps.current, goalSteps.total, "#5ef2ff")}
      </div>
      <div class="section-hdr">${renderPixelIcon("spark", 14)} BỆ THỬ THÁCH (${this.game.completedTrials.size}/${TRIAL_SHRINES.length})</div>
      <div class="j-progress-banner">
        <div class="j-progress-hdr">
          <span style="font-weight:600;color:#c7d2f0">Tìm các bệ đá phát sáng trên bản đồ rồi nhấn ${renderKeycap("F")}. Thử thách diễn ra trong 35–60 giây; thất bại không làm mất vật phẩm.</span>
          <span style="color:#44ee88;white-space:nowrap">${this.game.completedTrials.size}/${TRIAL_SHRINES.length}</span>
        </div>
        ${renderPixelProgressBar(this.game.completedTrials.size, TRIAL_SHRINES.length, "#44ee88")}
      </div>
      <div class="trial-grid">${trials}</div>
      <div class="pixel-card" style="padding:10px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;border-color:#ffd166">
        <div style="font-size:12px;color:#e6eefc">
          <b style="color:#ffd166">🪪 HỒ SƠ, DANH THIẾP &amp; VỆT LỤA CHẠY [C]:</b> Chọn Avatar, #Tagname, About Me, Bảng Tên phát sáng, Dải lụa màu khi chạy &amp; 20 Ấn Ký Vinh Danh!
        </div>
        <button id="btn-j-open-profile" type="button" class="px-btn sm good" data-touch-target>🪪 MỞ STUDIO HIỆU ỨNG [C]</button>
      </div>
      <div class="section-hdr">${renderPixelIcon("trophy", 14)} DANH HIỆU</div>
      <div class="pixel-card" style="padding:8px"><div class="j-filter-bar">${titles}</div></div>
      <div class="section-hdr">${renderPixelIcon("event", 14)} HÀO QUANG</div>
      <div class="pixel-card" style="padding:8px"><div class="j-filter-bar">${auras}</div></div>
      <div class="section-hdr">${renderPixelIcon("book", 14)} BIÊN NIÊN SỬ VUI NHỘN (${this.game.chronicleEntries.size}/${CHRONICLE_ENTRIES.length})</div>
      <div class="chronicle-grid">${chronicle}</div>
    `;
  }
}
