import { sfx } from "../audio/chiptuneSynth";
import { RENAME_TICKET_ITEM_ID, RENAME_TICKET_PRICE } from "../config/onboarding";
import { getClassDef } from "../data/classes";
import { ELEMENT_META } from "../data/elements";
import {
  GUILD_CREATE_MIN_LEVEL,
  GUILD_ROLE_LABELS,
  getGuildMaxMembers,
} from "../data/guildConfig";
import {
  ITEMS,
  RARITY_INFO,
  SLOT_LABELS,
  getItemEffectiveStats,
  getItemTier,
  getTierBadge,
} from "../data/items";
import { EQUIP_SLOTS, type EquipSlot, type ItemInstance } from "../data/types";
import type { PixTelOpenWorldGame } from "../game";
import { drawItemIcon } from "../graphics/itemIcons";
import { getOrBakePixelfxHero } from "../graphics/pixelfxHeroModels";
import type { MyGuildResponse } from "../net/guildClient";
import { computeAttackSpeedSnapshot } from "../systems/attackSpeed";
import { DEFAULT_HERO_NAME, sanitizePlayerName } from "../utils/playerName";
import { uiRarityFx } from "../vfx/uiRarityFx";
import { escapeHtml, renderPixelIcon } from "./pixelUiKit";

const SLOT_EMPTY_SVG: Record<EquipSlot, string> = {
  helmet:
    `<rect x="4" y="2" width="8" height="2" fill="#8b7355"/><rect x="3" y="4" width="10" height="6" fill="#705a40"/><rect x="5" y="7" width="6" height="3" fill="#231911"/>`,
  armor:
    `<rect x="3" y="2" width="3" height="3" fill="#705a40"/><rect x="10" y="2" width="3" height="3" fill="#705a40"/><rect x="4" y="4" width="8" height="9" fill="#8b7355"/><rect x="6" y="4" width="4" height="3" fill="#3a2c1e"/>`,
  weapon:
    `<rect x="10" y="2" width="3" height="3" fill="#9ea7b8"/><rect x="8" y="4" width="3" height="3" fill="#848d9e"/><rect x="6" y="6" width="3" height="3" fill="#70788a"/><rect x="3" y="8" width="5" height="2" fill="#a88c55"/>`,
  boots:
    `<rect x="3" y="3" width="4" height="7" fill="#705a40"/><rect x="9" y="3" width="4" height="7" fill="#705a40"/><rect x="3" y="10" width="5" height="3" fill="#8b7355"/><rect x="8" y="10" width="5" height="3" fill="#8b7355"/>`,
  accessory:
    `<rect x="5" y="2" width="6" height="2" fill="#8fa87e"/><rect x="6" y="3" width="4" height="2" fill="#52b870"/><rect x="3" y="5" width="3" height="6" fill="#8b7355"/><rect x="10" y="5" width="3" height="6" fill="#8b7355"/>`,
};

function summarizeItemStats(inst: ItemInstance): string {
  const st = getItemEffectiveStats(inst);
  const parts: string[] = [];
  if (st.atk) parts.push(`ATK +${st.atk}`);
  if (st.mag) parts.push(`MAG +${st.mag}`);
  if (st.def) parts.push(`DEF +${st.def}`);
  if (st.maxHp) parts.push(`HP +${st.maxHp}`);
  if (st.spd) parts.push(`SPD +${st.spd}`);
  if (st.aspdPct) parts.push(`ASPD +${st.aspdPct}%`);
  if (st.crit) parts.push(`CRIT +${st.crit}%`);
  if (st.elementBonus) parts.push(`ELEM +${st.elementBonus}%`);
  if (st.lifestealPct) parts.push(`Hút máu +${st.lifestealPct}%`);
  if (st.armorPenPct) parts.push(`Xuyên giáp +${st.armorPenPct}%`);
  if (parts.length === 0) {
    const def = ITEMS[inst.defId];
    return def?.passive?.name ? `Nội tại: ${def.passive.name}` : "Trang bị đồng hành";
  }
  return parts.slice(0, 4).join(" · ");
}

export interface HeroProfileModalOptions {
  onOpenRename: () => void;
  isGuestAccount: () => boolean;
}

/**
 * Character Profile Modal opened by clicking the top-left HUD Avatar.
 * Displays hero identity + rename pencil action, stats, active clan/guild,
 * and currently equipped gear across all 5 equipment slots.
 */
export class HeroProfileModalUI {
  private readonly game: PixTelOpenWorldGame;
  private readonly root: HTMLElement | null;
  private readonly bodyEl: HTMLElement | null;
  private readonly closeBtn: HTMLButtonElement | null;
  private readonly opts: HeroProfileModalOptions;

  private openState = false;
  private guildLoading = false;
  private guildSnapshot: MyGuildResponse | null = null;
  private guildFetchSeq = 0;
  private lastRenderSig = "";

  constructor(game: PixTelOpenWorldGame, opts: HeroProfileModalOptions) {
    this.game = game;
    this.opts = opts;
    this.root = document.getElementById("modal-hero-profile");
    this.bodyEl = document.getElementById("hero-profile-body");
    this.closeBtn = document.getElementById("btn-close-hero-profile") as HTMLButtonElement | null;

    this.closeBtn?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal(null);
    });
    this.root?.addEventListener("click", (ev) => {
      if (ev.target === this.root) {
        sfx.playUiClick();
        this.game.setModal(null);
      }
    });
  }

  get isOpen(): boolean {
    return this.openState;
  }

  show(): void {
    this.openState = true;
    this.lastRenderSig = "";
    this.root?.classList?.remove("hidden");
    this.render();
    void this.syncGuildMembership();
  }

  hide(): void {
    this.openState = false;
    this.root?.classList?.add("hidden");
  }

  private computeRenderSig(): string {
    const p = this.game.player;
    const inv = this.game.inv;
    if (!p) return "";
    const eqSig = EQUIP_SLOTS.map((s) => {
      const it = inv.equipment[s];
      return it ? `${it.uid}:${it.defId}:${it.enhanceLevel}:${it.infusedElement ?? ""}` : "-";
    }).join(",");
    return [
      p.name,
      this.game.pendingPlayerName,
      p.classId,
      p.gender ?? "male",
      p.level,
      p.xp,
      Math.ceil(p.hp),
      p.maxHp,
      Math.round(p.stamina),
      p.maxStamina,
      p.atk,
      p.mag,
      p.def,
      p.crit,
      p.spd,
      p.elementBonus,
      p.statPoints,
      inv.gold,
      inv.countItem(RENAME_TICKET_ITEM_ID),
      this.game.currentGuildId ?? "",
      this.game.currentGuildTag ?? "",
      this.opts.isGuestAccount() ? "1" : "0",
      eqSig,
    ].join("|");
  }

  refreshIfChanged(): void {
    if (!this.openState) return;
    const nextSig = this.computeRenderSig();
    if (nextSig !== this.lastRenderSig) {
      this.render();
    }
  }

  async syncGuildMembership(): Promise<void> {
    const isGuest = this.opts.isGuestAccount() || this.game.saveSys.isGuestMode || !this.game.guildClient.hasAccount;
    if (isGuest) {
      this.guildLoading = false;
      this.guildSnapshot = null;
      if (this.openState) this.renderGuildCardOnly();
      return;
    }

    const seq = ++this.guildFetchSeq;
    this.guildLoading = true;
    if (this.openState) this.renderGuildCardOnly();

    try {
      const me = await this.game.guildClient.getMyGuild();
      if (seq !== this.guildFetchSeq) return;
      this.guildSnapshot = me;
      this.game.currentGuildId = me.guild?.id ?? null;
      this.game.currentGuildTag = me.guild?.tag ?? null;
    } catch {
      if (seq !== this.guildFetchSeq) return;
    } finally {
      if (seq === this.guildFetchSeq) {
        this.guildLoading = false;
        if (this.openState) this.renderGuildCardOnly();
      }
    }
  }

  private renderGuildCardHtml(): string {
    const isGuest = this.opts.isGuestAccount() || this.game.saveSys.isGuestMode;
    const g = this.guildSnapshot?.guild ?? null;
    const m = this.guildSnapshot?.member ?? null;
    const buffs = this.guildSnapshot?.buffs ?? null;
    const fallbackTag = this.game.currentGuildTag;
    const hasGuildByTag = Boolean(this.game.currentGuildId && fallbackTag);

    let contentHtml = "";
    if (g && m) {
      const maxMembers = getGuildMaxMembers(g.level);
      const roleLabel = GUILD_ROLE_LABELS[m.role] ?? m.role;
      const buffText = buffs
        ? `+${buffs.xpBonusPct}% XP · +${buffs.goldBonusPct}% Vàng · +${buffs.luckBonusPct}% May mắn`
        : "";
      contentHtml = `
        <div class="hero-profile-guild-active">
          <div class="hero-profile-guild-title-row">
            <span class="hero-profile-guild-tag">[${escapeHtml(g.tag)}]</span>
            <span class="hero-profile-guild-name">${escapeHtml(g.name)}</span>
            <span class="hero-profile-guild-lv">Cấp ${g.level}</span>
          </div>
          <div class="hero-profile-guild-meta">
            <span>Vai trò: <b>${escapeHtml(roleLabel)}</b></span>
            <span>Quân số: <b>${g.memberCount}/${maxMembers}</b></span>
            <span>Cống hiến: <b>${m.contributionXp} XP</b></span>
          </div>
          ${buffText ? `<div class="hero-profile-guild-buffs">✦ Buff Bang: ${escapeHtml(buffText)}</div>` : ""}
        </div>
      `;
    } else if (this.guildLoading && (hasGuildByTag || !isGuest)) {
      contentHtml = `
        <div class="hero-profile-guild-empty">
          ${hasGuildByTag ? `<span>Đang tải thông tin bang hội <b>[${escapeHtml(fallbackTag!)}]</b>...</span>` : "<span>Đang đồng bộ thông tin Bang Hội...</span>"}
        </div>
      `;
    } else if (hasGuildByTag && fallbackTag) {
      contentHtml = `
        <div class="hero-profile-guild-active">
          <div class="hero-profile-guild-title-row">
            <span class="hero-profile-guild-tag">[${escapeHtml(fallbackTag)}]</span>
            <span class="hero-profile-guild-name">Thành viên Bang Hội</span>
          </div>
          <div class="hero-profile-guild-meta">
            <span>Nhấn <b>Mở Bang Hội [G]</b> để xem danh sách &amp; kho bang.</span>
          </div>
        </div>
      `;
    } else {
      contentHtml = `
        <div class="hero-profile-guild-empty">
          <b>Chưa gia nhập Clan / Bang Hội</b>
          <span>${
            isGuest
              ? "Liên kết Email ở menu [ESC] để mở khóa lập hoặc gia nhập Bang Hội."
              : `Nhấn [G] để tìm Bang Hội hoặc thành lập bang mới (từ LV.${GUILD_CREATE_MIN_LEVEL}).`
          }</span>
        </div>
      `;
    }

    return `
      <div class="hero-profile-section-hdr">
        <span>🏰 CLAN / BANG HỘI ĐANG GIA NHẬP</span>
        <button id="btn-hero-profile-open-guild" class="px-btn sm" type="button">🏰 Bang Hội [G]</button>
      </div>
      ${contentHtml}
    `;
  }

  private renderGuildCardOnly(): void {
    const el = this.bodyEl?.querySelector<HTMLElement>("#hero-profile-guild-card");
    if (!el) return;
    el.innerHTML = this.renderGuildCardHtml();
    el.querySelector("#btn-hero-profile-open-guild")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal("guild");
    });
  }

  render(): void {
    if (!this.bodyEl || !this.game.player) return;
    this.lastRenderSig = this.computeRenderSig();
    const p = this.game.player;
    const inv = this.game.inv;
    const cdef = getClassDef(p.classId);
    const heroName = sanitizePlayerName(p.name || this.game.pendingPlayerName, DEFAULT_HERO_NAME);
    const isGuest = this.opts.isGuestAccount() || this.game.saveSys.isGuestMode;
    const tickets = inv.countItem(RENAME_TICKET_ITEM_ID);
    const eqWeapon = inv.getValidEquippedWeapon(p.classId);
    const eqWeaponDef = eqWeapon ? ITEMS[eqWeapon.defId] : null;
    const atkSnap = computeAttackSpeedSnapshot({
      classId: p.classId,
      weaponDef: eqWeaponDef,
      equipmentAttackSpeedBonusPct: p.aspdPct ?? 0,
      cloneActive: (p.cloneTime ?? 0) > 0,
    });
    const alloc = p.allocatedStats ?? { str: 0, vit: 0, agi: 0, crt: 0 };
    const totalAlloc = alloc.str + alloc.vit + alloc.agi + alloc.crt;

    const equippedCount = EQUIP_SLOTS.filter((slot) => Boolean(inv.equipment[slot])).length;
    const activeSets = inv.getActiveSetBonuses(p.classId);
    const setChipsHtml = activeSets
      .map((s) => {
        const badge = `<span class="hero-profile-set-chip" style="border-color:${s.def.color};color:${s.def.color}">★ ${escapeHtml(s.def.name)} (${s.count}/${s.def.maxPieces})</span>`;
        return badge;
      })
      .join("");

    const equipRowsHtml = EQUIP_SLOTS.map((slot) => {
      const slotLabel = SLOT_LABELS[slot];
      const item = inv.equipment[slot];
      const def = item ? ITEMS[item.defId] : undefined;
      if (!item || !def) {
        return `
          <div class="hero-profile-eq-row is-empty pixel-card">
            <div class="item-well hero-profile-eq-well is-empty">
              <svg class="pd-slot-svg" viewBox="0 0 16 16" width="24" height="24" aria-hidden="true" shape-rendering="crispEdges">${SLOT_EMPTY_SVG[slot]}</svg>
            </div>
            <div class="hero-profile-eq-info">
              <div class="hero-profile-eq-top">
                <span class="hero-profile-eq-slot">${escapeHtml(slotLabel)}</span>
                <span class="hero-profile-eq-empty-lbl">Chưa trang bị</span>
              </div>
              <div class="hero-profile-eq-stats">Mở Kho Đồ [I] để trang bị</div>
            </div>
          </div>
        `;
      }

      const tier = getItemTier(def);
      const tInfo = getTierBadge(def);
      const rInfo = RARITY_INFO[def.rarity];
      const enhTag = item.enhanceLevel > 0 ? ` +${item.enhanceLevel}` : "";
      const infuseTag =
        item.enhanceLevel >= 5 && item.infusedElement
          ? ` <span class="hero-profile-infuse-pill" style="color:${ELEMENT_META[item.infusedElement].color}">${escapeHtml(ELEMENT_META[item.infusedElement].name)}</span>`
          : "";

      return `
        <div class="hero-profile-eq-row pixel-card tier-${tier} rarity-${def.rarity}" data-review-uid="${escapeHtml(item.uid)}">
          <div class="item-well hero-profile-eq-well tier-${tier} rarity-${def.rarity}">
            <canvas class="px-item-icon" width="32" height="32" data-icon-def="${escapeHtml(def.id)}" data-icon-enh="${item.enhanceLevel}"></canvas>
          </div>
          <div class="hero-profile-eq-info">
            <div class="hero-profile-eq-top">
              <span class="tier-pill" style="color:${tInfo.color};background:${tInfo.bg}">${tInfo.badge}</span>
              <span class="hero-profile-eq-slot">${escapeHtml(slotLabel)}</span>
            </div>
            <div class="hero-profile-eq-name" style="color:${rInfo.color}">${escapeHtml(def.name)}${escapeHtml(enhTag)}${infuseTag}</div>
            <div class="hero-profile-eq-stats">${escapeHtml(summarizeItemStats(item))}</div>
          </div>
        </div>
      `;
    }).join("");

    const statCells: { label: string; value: string; accent?: string }[] = [
      { label: "Sinh Lực (HP)", value: `${Math.ceil(p.hp)} / ${p.maxHp}`, accent: "#ff7a8a" },
      { label: "Thể Lực (ST)", value: `${Math.round(p.stamina)} / ${p.maxStamina}`, accent: "#5ef2ff" },
      { label: "Tấn Công (ATK)", value: `${p.atk}`, accent: "#ffe066" },
      { label: "Phép Thuật (MAG)", value: `${p.mag}`, accent: "#c88cff" },
      { label: "Phòng Thủ (DEF)", value: `${p.def}`, accent: "#7ae59b" },
      { label: "Chí Mạng (CRIT)", value: `${p.crit}% (×${(p.critMult ?? 1.5).toFixed(2)})`, accent: "#ffb84d" },
      { label: "Tốc Chạy (SPD)", value: `${p.spd}${p.moveSpeedPct ? ` (+${p.moveSpeedPct}%)` : ""}`, accent: "#9be8ff" },
      { label: "Tốc Đánh", value: `${atkSnap.attacksPerSecond.toFixed(2)} đòn/s`, accent: "#ffe066" },
      { label: "Nguyên Tố", value: `+${p.elementBonus}%`, accent: "#7ef5ff" },
    ];
    if ((p.lifestealPct ?? 0) > 0) statCells.push({ label: "Hút Máu", value: `+${p.lifestealPct}%`, accent: "#ff668a" });
    if ((p.armorPenPct ?? 0) > 0) statCells.push({ label: "Xuyên Giáp", value: `+${p.armorPenPct}%`, accent: "#ffd078" });
    if ((p.fireResPct ?? 0) > 0) statCells.push({ label: "Kháng Lửa", value: `+${p.fireResPct}%`, accent: "#ff944d" });

    const statsGridHtml = statCells
      .map(
        (s) => `
          <div class="hero-profile-stat-cell">
            <span class="hero-profile-stat-lbl">${escapeHtml(s.label)}</span>
            <b class="hero-profile-stat-val" style="color:${s.accent ?? "#f4f7ff"}">${escapeHtml(s.value)}</b>
          </div>
        `
      )
      .join("");

    const ticketPillText =
      tickets > 0 ? `🎫 Thẻ Đổi Tên: x${tickets}` : `🎫 Thẻ Đổi Tên: 0 (Shop ${RENAME_TICKET_PRICE}G)`;

    this.bodyEl.innerHTML = `
      <div class="hero-profile-identity pixel-card">
        <div class="hero-profile-portrait-well" style="border-color:${cdef.accent}">
          <canvas id="hero-profile-avatar-cv" width="68" height="72" aria-label="Nhân vật ${escapeHtml(heroName)}"></canvas>
        </div>
        <div class="hero-profile-id-meta">
          <div class="hero-profile-name-row">
            <span id="hero-profile-name" class="hero-profile-name">${escapeHtml(heroName)}</span>
            <button
              id="btn-hero-profile-rename"
              class="px-btn sm hero-profile-edit-name-btn"
              type="button"
              title="Đổi tên nhân vật (Cần mua Thẻ Đổi Tên ở NPC Shop)"
              aria-label="Đổi tên nhân vật"
            >
              ${renderPixelIcon("pencil", 14)}
            </button>
            <span class="hero-profile-ticket-pill ${tickets > 0 ? "has-ticket" : "no-ticket"}" title="Mua Thẻ Đổi Tên tại Cửa hàng NPC Thương Nhân Mira (${RENAME_TICKET_PRICE} Vàng)">${escapeHtml(ticketPillText)}</span>
          </div>
          <div class="hero-profile-badges">
            <span class="hero-profile-pill" style="border-color:${cdef.accent};color:${cdef.accent}">${escapeHtml(cdef.vnName)}</span>
            <span class="hero-profile-pill lv">LV.${p.level} · XP ${p.xp}/${p.xpNext}</span>
            <span class="hero-profile-pill acct">${isGuest ? "Khách (Guest)" : "Tài khoản bảo vệ"}</span>
            <span class="hero-profile-pill gold">🪙 ${inv.gold}G</span>
          </div>
          <div class="hero-profile-rename-hint">
            ${
              tickets > 0
                ? "Nhấn biểu tượng cây bút bên cạnh tên để đổi tên nhân vật ngay (tiêu hao 1 Thẻ Đổi Tên)."
                : `Cần <b>Thẻ Đổi Tên (${RENAME_TICKET_PRICE} Vàng)</b> mua tại <b>NPC Thương Nhân Mira</b> để đổi tên.`
            }
          </div>
        </div>
      </div>

      <div id="hero-profile-guild-card" class="hero-profile-section pixel-card">
        ${this.renderGuildCardHtml()}
      </div>

      <div class="hero-profile-section pixel-card">
        <div class="hero-profile-section-hdr">
          <span>⚔ CHỈ SỐ NHÂN VẬT</span>
          <span class="hero-profile-alloc-summary">
            ${
              p.statPoints > 0
                ? `<button id="btn-hero-profile-stat-pts" class="px-btn sm good" type="button">✨ +${p.statPoints} Điểm Tiềm Năng [I]</button>`
                : totalAlloc > 0
                  ? `Tiềm năng: STR ${alloc.str} · VIT ${alloc.vit} · AGI ${alloc.agi} · CRT ${alloc.crt}`
                  : "Tiềm năng: Chưa phân bổ"
            }
          </span>
        </div>
        <div class="hero-profile-stat-grid">${statsGridHtml}</div>
      </div>

      <div class="hero-profile-section pixel-card">
        <div class="hero-profile-section-hdr">
          <span>🛡 TRANG BỊ ĐANG SỬ DỤNG (${equippedCount}/${EQUIP_SLOTS.length})</span>
          <button id="btn-hero-profile-open-inv" class="px-btn sm" type="button">🎒 Kho Đồ [I]</button>
        </div>
        ${setChipsHtml ? `<div class="hero-profile-sets-row">${setChipsHtml}</div>` : ""}
        <div class="hero-profile-equip-grid">${equipRowsHtml}</div>
      </div>
    `;

    this.paintHeroPreview();
    this.paintItemIcons();

    this.bodyEl.querySelector("#btn-hero-profile-rename")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.opts.onOpenRename();
    });
    this.bodyEl.querySelector("#btn-hero-profile-open-guild")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal("guild");
    });
    this.bodyEl.querySelector("#btn-hero-profile-open-inv")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal("inventory");
    });
    this.bodyEl.querySelector("#btn-hero-profile-stat-pts")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal("inventory");
    });
  }

  private paintHeroPreview(): void {
    const cv = this.bodyEl?.querySelector<HTMLCanvasElement>("#hero-profile-avatar-cv");
    const ctx = cv?.getContext?.("2d");
    if (!cv || !ctx || !this.game.player) return;

    const p = this.game.player;
    const w = cv.width;
    const h = cv.height;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);

    // Dark recessed pixel stage with subtle ground highlight
    ctx.fillStyle = "#0e0c1a";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1b1d36";
    ctx.fillRect(6, h - 14, w - 12, 6);
    ctx.fillStyle = "#3c4b7a";
    ctx.fillRect(10, h - 15, w - 20, 2);

    try {
      const baked = getOrBakePixelfxHero(p.classId, this.game.inv.equipment, "idle", 0, 1, "down", 1.5, {
        gender: p.gender,
      });
      const dw = baked.colorCanvas.width;
      const dh = baked.colorCanvas.height;
      const dx = Math.round(w / 2 - baked.anchorX);
      const dy = Math.round(h - 12 - baked.anchorY);
      ctx.drawImage(baked.colorCanvas, dx, dy, dw, dh);
    } catch {
      const cdef = getClassDef(p.classId);
      ctx.fillStyle = cdef.accent;
      ctx.fillRect(Math.round(w / 2 - 10), Math.round(h / 2 - 14), 20, 28);
    }
  }

  private paintItemIcons(): void {
    if (!this.bodyEl) return;
    try {
      uiRarityFx.syncContainer(this.bodyEl);
    } catch {
      // Safe fallback in headless mock DOMs
    }
    this.bodyEl.querySelectorAll<HTMLCanvasElement>("canvas.px-item-icon[data-icon-def]").forEach((cv) => {
      const defId = cv.dataset.iconDef;
      const def = defId ? ITEMS[defId] : undefined;
      const ctx = cv.getContext?.("2d");
      if (!def || !ctx) return;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, cv.width, cv.height);
      drawItemIcon(ctx, def, Math.min(cv.width, cv.height) - 4, 2, 2);
    });
  }
}
