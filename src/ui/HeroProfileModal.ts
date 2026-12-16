import { sfx } from "../audio/chiptuneSynth";
import { RENAME_TICKET_ITEM_ID, RENAME_TICKET_PRICE } from "../config/onboarding";
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_CATEGORIES,
  FINISHER_FX_CATALOG,
  MAX_PINNED_ACHIEVEMENTS,
  MAX_PROFILE_ABOUT_ME_LENGTH,
  MAX_PROFILE_TAGNAME_LENGTH,
  NAMEPLATE_FX_CATALOG,
  PROFILE_AVATARS,
  PROFILE_BANNERS,
  RANDOM_ABOUT_ME_QUOTES,
  RANDOM_PROFILE_TAGNAMES,
  TRAIL_FX_CATALOG,
  getAchievementById,
  getHonorRankInfo,
  isAvatarUnlocked,
  isBannerUnlocked,
  isFinisherFxUnlocked,
  isNameplateFxUnlocked,
  isTrailFxUnlocked,
  sanitizeProfileAboutMe,
  sanitizeProfileTagname,
  type AchievementCategory,
  type FinisherFxId,
  type NameplateFxId,
  type ProfileAvatarId,
  type ProfileBannerId,
  type TrailFxId,
} from "../data/achievements";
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
import { COSMETIC_AURAS, COSMETIC_TITLES } from "../data/progression";
import { EQUIP_SLOTS, type ClassId, type EquipSlot, type ItemInstance } from "../data/types";
import type { PixTelOpenWorldGame } from "../game";
import { drawItemIcon } from "../graphics/itemIcons";
import { drawPaperDollHero } from "../graphics/paperDoll";
import { getOrBakePixelfxHero } from "../graphics/pixelfxHeroModels";
import {
  HeroTrailSystem,
  drawHeroOverheadNameplate,
  drawProfileAvatar,
} from "../graphics/profileCosmeticsRenderer";
import type { MyGuildResponse } from "../net/guildClient";
import type { PlayerNetSnapshot } from "../net/protocol";
import { computeAttackSpeedSnapshot } from "../systems/attackSpeed";
import { DEFAULT_HERO_NAME, sanitizePlayerName } from "../utils/playerName";
import { uiRarityFx } from "../vfx/uiRarityFx";
import { escapeHtml, renderPixelIcon } from "./pixelUiKit";

export type HeroProfileTabId = "overview" | "card" | "fx" | "achievements";

export interface HeroProfileShowPayload {
  tab?: HeroProfileTabId;
  peer?: PlayerNetSnapshot;
}

const SLOT_EMPTY_SVG: Record<EquipSlot, string> = {
  helmet:
    `<rect x="4" y="2" width="8" height="2" fill="#8b7355"/><rect x="3" y="4" width="10" height="6" fill="#705a40"/><rect x="5" y="7" width="6" height="3" fill="#231911"/>`,
  armor:
    `<rect x="3" y="2" width="3" height="3" fill="#705a40"/><rect x="10" y="2" width="3" height="3" fill="#705a40"/><rect x="4" y="4" width="8" height="9" fill="#8b7355"/><rect x="6" y="4" width="4" height="3" fill="#3a2c1e"/>`,
  weapon:
    `<rect x="10" y="2" width="3" height="3" fill="#9ea7b8"/><rect x="8" y="4" width="3" height="3" fill="#848d9e"/><rect x="6" y="6" width="3" height="3" fill="#70788a"/><rect x="3" y="8" width="5" height="2" fill="#a88c55"/>`,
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
 * Unified Character Profile, Calling Card Studio, Live Cosmetics Sandbox & Hall of Honor (`[C]` / HUD Avatar / Co-op Inspect):
 * 1. Overview & Gear (`overview`): Rename Pencil (`✏`), Stats, Clan/Guild, and 4-slot Equipment.
 * 2. Calling Card & Avatars (`card`): 16 Pixel Avatars, `#Tagname`, `About Me`, 6 Banners, Titles & Solo Nameplate Toggle.
 * 3. Nameplate FX & Running Trails (`fx`): 60FPS Sandbox Stage previewing 8 Nameplate FX, 9 Running Ribbon/Footstep Trails & 4 Honor Bursts.
 * 4. Creative Achievements (`achievements`): 20 Feats across 4 Constellations + 3 Medal Pin Slots (`📌`).
 * 5. Co-op Teammate Inspector (`peer`): View any teammate's live synced Calling Card, Honor Score & Pinned Medals.
 */
export class HeroProfileModalUI {
  private readonly game: PixTelOpenWorldGame;
  private readonly root: HTMLElement | null;
  private readonly bodyEl: HTMLElement | null;
  private readonly closeBtn: HTMLButtonElement | null;
  private readonly opts: HeroProfileModalOptions;

  private openState = false;
  private activeTab: HeroProfileTabId = "overview";
  private achFilter: "all" | AchievementCategory = "all";
  private inspectedPeer: PlayerNetSnapshot | null = null;
  private guildLoading = false;
  private guildSnapshot: MyGuildResponse | null = null;
  private guildFetchSeq = 0;
  private lastRenderSig = "";

  // Draft bio inputs
  private draftTagname = "";
  private draftAboutMe = "";

  // Sandbox FX preview state
  private previewNameplateFx: NameplateFxId = "classic";
  private previewTrailFx: TrailFxId = "prism_ribbon";
  private previewFinisherFx: FinisherFxId = "none";
  private previewTrailSys = new HeroTrailSystem();
  private previewRafId: number | null = null;
  private previewLastTs = 0;
  private previewTime = 0;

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

  show(payload?: HeroProfileShowPayload): void {
    this.openState = true;
    this.game.evaluateAchievements(true);
    this.inspectedPeer = payload?.peer ?? this.game.inspectedPeerProfile ?? null;
    if (payload?.tab) {
      this.activeTab = payload.tab;
    } else if (this.inspectedPeer) {
      this.activeTab = "card";
    }
    this.draftTagname = this.game.profile.tagname;
    this.draftAboutMe = this.game.profile.aboutMe;
    this.previewNameplateFx = this.game.profile.nameplateFx;
    this.previewTrailFx =
      this.game.profile.trailFx !== "none" ? this.game.profile.trailFx : "prism_ribbon";
    this.previewFinisherFx = this.game.profile.finisherFx;
    this.previewTrailSys.clear();

    this.lastRenderSig = "";
    this.root?.classList?.remove("hidden");
    this.render();
    this._syncSandboxLoop();
    if (!this.inspectedPeer) {
      void this.syncGuildMembership();
    }
  }

  hide(): void {
    this._stopSandboxLoop();
    this.openState = false;
    this.inspectedPeer = null;
    this.root?.classList?.add("hidden");
  }

  private _hasFocusedInput(): boolean {
    if (typeof document === "undefined" || !this.bodyEl) return false;
    const active = document.activeElement as HTMLElement | null;
    if (!active || !this.bodyEl.contains(active)) return false;
    return active.tagName === "INPUT" || active.tagName === "TEXTAREA";
  }

  private computeRenderSig(): string {
    const p = this.game.player;
    const inv = this.game.inv;
    if (!p) return "";
    const eqSig = EQUIP_SLOTS.map((s) => {
      const it = inv.equipment[s];
      return it ? `${it.uid}:${it.defId}:${it.enhanceLevel}:${it.infusedElement ?? ""}` : "-";
    }).join(",");
    const prof = this.game.profile;
    return [
      this.activeTab,
      this.achFilter,
      this.inspectedPeer?.id ?? "self",
      p.name,
      this.game.pendingPlayerName,
      p.classId,
      p.gender ?? "male",
      p.level,
      p.xp,
      p.maxHp,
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
      prof.avatarId,
      prof.tagname,
      prof.aboutMe,
      prof.bannerId,
      prof.nameplateFx,
      prof.trailFx,
      prof.finisherFx,
      prof.pinnedAchievements.join(","),
      this.game.unlockedAchievements.size,
      eqSig,
    ].join("|");
  }

  private _patchLiveVitalFields(): void {
    if (!this.bodyEl || this.activeTab !== "overview" || this.inspectedPeer) return;
    const p = this.game.player;
    if (!p) return;
    const hpEl = this.bodyEl.querySelector<HTMLElement>('[data-live-stat="hp"]');
    if (hpEl) {
      const nextHp = `${Math.ceil(p.hp)} / ${p.maxHp}`;
      if (hpEl.textContent !== nextHp) hpEl.textContent = nextHp;
    }
    const stEl = this.bodyEl.querySelector<HTMLElement>('[data-live-stat="stamina"]');
    if (stEl) {
      const nextSt = `${Math.round(p.stamina)} / ${p.maxStamina}`;
      if (stEl.textContent !== nextSt) stEl.textContent = nextSt;
    }
  }

  refreshIfChanged(): void {
    if (!this.openState) return;
    if (this.inspectedPeer || this.activeTab === "fx" || this._hasFocusedInput()) return;
    const nextSig = this.computeRenderSig();
    if (nextSig !== this.lastRenderSig) {
      this.render();
    } else {
      this._patchLiveVitalFields();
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
        <button id="btn-hero-profile-open-guild" class="px-btn sm" type="button" data-touch-target>🏰 Bang Hội [G]</button>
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

  private _renderCallingCardHeader(isPeer: boolean): string {
    const p = this.game.player;
    const inv = this.game.inv;
    const isGuest = this.opts.isGuestAccount() || this.game.saveSys.isGuestMode;
    const tickets = inv.countItem(RENAME_TICKET_ITEM_ID);
    const ticketPillText =
      tickets > 0 ? `🎫 Thẻ Đổi Tên: x${tickets}` : `🎫 Thẻ Đổi Tên: 0 (Shop ${RENAME_TICKET_PRICE}G)`;

    const cardName = isPeer
      ? sanitizePlayerName(this.inspectedPeer!.name, DEFAULT_HERO_NAME)
      : sanitizePlayerName(
          (this.game.coop.isConnected ? this.game.coop.playerName : p.name) || this.game.pendingPlayerName,
          DEFAULT_HERO_NAME
        );
    const classId = isPeer ? this.inspectedPeer!.classId : p.classId;
    const level = isPeer ? this.inspectedPeer!.level : p.level;
    const cdef = getClassDef(classId);
    const guildTag = isPeer ? this.inspectedPeer!.guildTag : this.game.currentGuildTag;
    const titleId = isPeer ? (this.inspectedPeer!.title ?? "wanderer") : this.game.selectedTitle;
    const titleLabel = COSMETIC_TITLES.find((t) => t.id === titleId)?.label ?? "Lữ Khách";

    const tagname = isPeer
      ? (this.inspectedPeer!.tagname ?? "")
      : (this.draftTagname || this.game.profile.tagname);
    const aboutMe = isPeer
      ? (this.inspectedPeer!.aboutMe ?? "")
      : (this.draftAboutMe || this.game.profile.aboutMe);
    const bannerId: ProfileBannerId = isPeer
      ? (this.inspectedPeer!.bannerId ?? "theme_bronze")
      : this.game.profile.bannerId;
    const bannerDef = PROFILE_BANNERS.find((b) => b.id === bannerId) ?? PROFILE_BANNERS[0]!;
    const nameplateFx: NameplateFxId = isPeer
      ? (this.inspectedPeer!.nameplateFx ?? "classic")
      : this.game.profile.nameplateFx;
    const npDef = NAMEPLATE_FX_CATALOG.find((n) => n.id === nameplateFx) ?? NAMEPLATE_FX_CATALOG[0]!;
    const trailFx: TrailFxId = isPeer
      ? (this.inspectedPeer!.trailFx ?? "none")
      : this.game.profile.trailFx;
    const trDef = TRAIL_FX_CATALOG.find((t) => t.id === trailFx) ?? TRAIL_FX_CATALOG[0]!;
    const honorPts = isPeer ? (this.inspectedPeer!.honorPoints ?? 0) : this.game.getHonorPoints();
    const rankInfo = getHonorRankInfo(honorPts);
    const pinnedIds = isPeer
      ? (this.inspectedPeer!.pinnedAchievements ?? [])
      : this.game.profile.pinnedAchievements;

    const pinnedChips = Array.from({ length: MAX_PINNED_ACHIEVEMENTS }, (_, i) => {
      const achId = pinnedIds[i];
      const def = achId ? getAchievementById(achId) : undefined;
      if (!def) {
        return `<span class="prf-medal-chip empty">${isPeer ? "○ Trống" : "○ Chưa ghim ấn ký"}</span>`;
      }
      return `<span class="prf-medal-chip" title="${escapeHtml(def.subtitle)}">${def.icon} ${escapeHtml(def.title)}</span>`;
    }).join("");

    return `
      <div class="hero-profile-identity prf-calling-card pixel-card" style="background:${bannerDef.gradientCss};border-color:${bannerDef.borderColor}">
        <div class="prf-card-main">
          <div class="hero-profile-portrait-well prf-avatar-box" style="border-color:${bannerDef.accentColor}">
            <canvas id="hero-profile-avatar-cv" class="pixel-canvas" width="68" height="72" aria-label="Nhân vật ${escapeHtml(cardName)}"></canvas>
          </div>
          <div class="hero-profile-id-meta prf-identity-col">
            <div class="hero-profile-name-row prf-name-row">
              ${guildTag ? `<span class="prf-guild-pill">[${escapeHtml(guildTag)}]</span>` : ""}
              <span id="hero-profile-name" class="hero-profile-name prf-hero-name prf-np-${nameplateFx}" style="color:${npDef.previewColor}">${npDef.badgeIcon !== "▪" ? `${npDef.badgeIcon} ` : ""}${escapeHtml(cardName)}</span>
              ${tagname ? `<span class="prf-tagname-pill">#${escapeHtml(sanitizeProfileTagname(tagname))}</span>` : ""}
              ${
                !isPeer
                  ? `
                    <button
                      id="btn-hero-profile-rename"
                      class="px-btn sm hero-profile-edit-name-btn"
                      type="button"
                      data-touch-target
                      title="Đổi tên nhân vật (Cần mua Thẻ Đổi Tên ở NPC Shop)"
                      aria-label="Đổi tên nhân vật"
                    >
                      ${renderPixelIcon("pencil", 14)}
                    </button>
                    <span class="hero-profile-ticket-pill ${tickets > 0 ? "has-ticket" : "no-ticket"}" title="Mua Thẻ Đổi Tên tại Cửa hàng NPC Thương Nhân Mira (${RENAME_TICKET_PRICE} Vàng)">${escapeHtml(ticketPillText)}</span>
                  `
                  : ""
              }
            </div>
            <div class="hero-profile-badges prf-sub-row">
              <span class="hero-profile-pill" style="border-color:${cdef.accent};color:${cdef.accent}">${escapeHtml(cdef.vnName)}</span>
              <span class="hero-profile-pill lv">LV.${level}${!isPeer ? ` · XP ${p.xp}/${p.xpNext}` : ""}</span>
              <span class="hero-profile-pill" style="border-color:${bannerDef.accentColor};color:${bannerDef.accentColor}">«${escapeHtml(titleLabel)}»</span>
              <span class="hero-profile-pill">${trDef.badgeIcon} ${escapeHtml(trDef.name)}</span>
              ${!isPeer ? `<span class="hero-profile-pill acct">${isGuest ? "Khách (Guest)" : "Tài khoản bảo vệ"}</span>` : ""}
              ${!isPeer ? `<span class="hero-profile-pill gold">🪙 ${inv.gold}G</span>` : ""}
            </div>
            <div class="prf-about-box">
              ${
                aboutMe
                  ? `“${escapeHtml(aboutMe)}”`
                  : `<span class="prf-about-placeholder">${isPeer ? "Lữ khách này chưa viết lời giới thiệu." : "Chưa có lời giới thiệu — sang tab «🪪 Danh Thiếp & Avatar» để đặt #Tagname, viết About Me & nhận ngay Dải Lụa Cầu Vồng!"}</span>`
              }
            </div>
          </div>
          <div class="prf-honor-col">
            <div class="prf-honor-score" style="border-color:${rankInfo.accentColor};color:${rankInfo.accentColor}">
              <div class="prf-honor-pts">★ ${honorPts}</div>
              <div class="prf-honor-rank">${escapeHtml(rankInfo.rankTitle)}</div>
            </div>
            ${
              !isPeer
                ? `<div class="prf-ach-mini-cnt">Ấn Ký: <b>${this.game.unlockedAchievements.size}/${ACHIEVEMENTS.length}</b></div>`
                : ""
            }
          </div>
        </div>
        <div class="prf-medals-strip">
          <span class="prf-medals-lbl">📌 ẤN KÝ VINH DANH:</span>
          <div class="prf-medals-list">${pinnedChips}</div>
        </div>
      </div>
    `;
  }

  private _renderOverviewTab(): string {
    const p = this.game.player;
    const inv = this.game.inv;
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
      .map(
        (s) =>
          `<span class="hero-profile-set-chip" style="border-color:${s.def.color};color:${s.def.color}">★ ${escapeHtml(s.def.name)} (${s.count}/${s.def.maxPieces})</span>`
      )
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

    const statCells: { label: string; value: string; accent?: string; liveKey?: "hp" | "stamina" }[] = [
      { label: "Sinh Lực (HP)", value: `${Math.ceil(p.hp)} / ${p.maxHp}`, accent: "#ff7a8a", liveKey: "hp" },
      { label: "Thể Lực (ST)", value: `${Math.round(p.stamina)} / ${p.maxStamina}`, accent: "#5ef2ff", liveKey: "stamina" },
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
            <b class="hero-profile-stat-val"${s.liveKey ? ` data-live-stat="${s.liveKey}"` : ""} style="color:${s.accent ?? "#f4f7ff"}">${escapeHtml(s.value)}</b>
          </div>
        `
      )
      .join("");

    return `
      <div id="hero-profile-guild-card" class="hero-profile-section pixel-card">
        ${this.renderGuildCardHtml()}
      </div>

      <div class="hero-profile-section pixel-card">
        <div class="hero-profile-section-hdr">
          <span>⚔ CHỈ SỐ NHÂN VẬT</span>
          <span class="hero-profile-alloc-summary">
            ${
              p.statPoints > 0
                ? `<button id="btn-hero-profile-stat-pts" class="px-btn sm good" type="button" data-touch-target>✨ +${p.statPoints} Điểm Tiềm Năng [I]</button>`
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
          <button id="btn-hero-profile-open-inv" class="px-btn sm" type="button" data-touch-target>🎒 Kho Đồ [I]</button>
        </div>
        ${setChipsHtml ? `<div class="hero-profile-sets-row">${setChipsHtml}</div>` : ""}
        <div class="hero-profile-equip-grid">${equipRowsHtml}</div>
      </div>
    `;
  }

  private _renderCardStudioTab(): string {
    const prof = this.game.profile;
    const unlocked = this.game.unlockedAchievements;

    const avatarCards = PROFILE_AVATARS.map((av) => {
      const isOpen = isAvatarUnlocked(av.id, unlocked);
      const isSelected = prof.avatarId === av.id;
      const reqAch = av.requiredAchievementId ? getAchievementById(av.requiredAchievementId) : undefined;
      return `
        <button type="button" class="prf-avatar-choice ${isSelected ? "selected" : ""} ${isOpen ? "" : "locked"}" data-pick-avatar="${av.id}" data-touch-target title="${escapeHtml(isOpen ? `${av.name} — ${av.subtitle}` : `Khóa: Cần mở Thành Tựu «${reqAch?.title ?? ""}»`)}">
          <canvas class="pixel-canvas prf-choice-cv" width="44" height="44" data-avatar-cv="${av.id}"></canvas>
          <span class="prf-choice-name">${escapeHtml(av.name)}</span>
          <span class="prf-choice-tag">${isSelected ? "✓ Đang chọn" : isOpen ? "Mở sẵn" : `🔒 ${escapeHtml(reqAch?.title ?? "Thành tựu")}`}</span>
        </button>
      `;
    }).join("");

    const bannerCards = PROFILE_BANNERS.map((bn) => {
      const isOpen = isBannerUnlocked(bn.id, unlocked);
      const isSelected = prof.bannerId === bn.id;
      const reqAch = bn.requiredAchievementId ? getAchievementById(bn.requiredAchievementId) : undefined;
      return `
        <button type="button" class="prf-banner-choice ${isSelected ? "selected" : ""} ${isOpen ? "" : "locked"}" data-pick-banner="${bn.id}" data-touch-target style="background:${bn.gradientCss};border-color:${isSelected ? "#ffe066" : bn.borderColor}">
          <b>${escapeHtml(bn.name)}</b>
          <span>${isSelected ? "✓ Đang dùng" : isOpen ? "Nhấn để dùng" : `🔒 ${escapeHtml(reqAch?.title ?? "")}`}</span>
        </button>
      `;
    }).join("");

    const titlePills = COSMETIC_TITLES.map((t) => {
      const open = this.game.isCosmeticTitleUnlocked(t.id);
      const active = this.game.selectedTitle === t.id;
      return `
        <button type="button" class="px-btn sm ${active ? "good" : open ? "" : "disabled"}" data-pick-title="${t.id}" data-touch-target ${open ? "" : "disabled"}>
          ${active ? "✓ " : open ? "" : "🔒 "}«${escapeHtml(t.label)}»
        </button>
      `;
    }).join("");

    return `
      <div class="prf-two-col">
        <div class="prf-panel">
          <div class="section-hdr" style="margin-top:0">✍️ TAGNAME &amp; GIỚI THIỆU BẢN THÂN (ABOUT ME)</div>
          <div class="prf-form-group">
            <label for="prf-inp-tagname">Tagname cá nhân (Hiện dạng <b>#Tagname</b> trên đầu nhân vật &amp; Co-op):</label>
            <div class="prf-input-row">
              <input id="prf-inp-tagname" class="px-input" type="text" maxlength="${MAX_PROFILE_TAGNAME_LENGTH}" value="${escapeHtml(this.draftTagname)}" placeholder="VD: ThợSănSắcMàu, CứuBồSố1..." />
              <button type="button" id="btn-prf-rand-tag" class="px-btn sm" data-touch-target title="Gợi ý Tagname ngẫu nhiên">🎲 Gợi ý</button>
            </div>
            <div class="prf-char-hint"><span id="prf-tag-cnt">${this.draftTagname.length}/${MAX_PROFILE_TAGNAME_LENGTH}</span> ký tự · Mở khóa ngay <b>Dải Lụa Cầu Vồng 7 Sắc</b> khi lưu lần đầu!</div>
          </div>

          <div class="prf-form-group">
            <label for="prf-inp-about">Giới thiệu / Châm ngôn (About Me):</label>
            <textarea id="prf-inp-about" class="px-input prf-textarea" rows="3" maxlength="${MAX_PROFILE_ABOUT_ME_LENGTH}" placeholder="Viết vài dòng giới thiệu phong cách chơi, tìm bạn Co-op hoặc câu nói thương hiệu...">${escapeHtml(this.draftAboutMe)}</textarea>
            <div class="prf-about-foot">
              <span id="prf-about-cnt" class="prf-char-hint">${this.draftAboutMe.length}/${MAX_PROFILE_ABOUT_ME_LENGTH} ký tự</span>
              <div class="prf-about-btns">
                <button type="button" id="btn-prf-rand-about" class="px-btn sm" data-touch-target>🎲 Câu chất</button>
                <button type="button" id="btn-prf-save-bio" class="px-btn sm good" data-touch-target>💾 LƯU DANH THIẾP</button>
              </div>
            </div>
          </div>

          <label class="prf-toggle-row" data-touch-target>
            <input type="checkbox" id="chk-prf-own-name" ${prof.showOwnOverheadName ? "checked" : ""} />
            <span>👁 <b>Luôn hiện Bảng Tên trên đầu nhân vật của bạn cả khi Chơi Đơn</b> <em>(Khi vào Co-op sẽ luôn tự động hiện tên cả đội!)</em></span>
          </label>

          <div class="section-hdr">🎨 PHÔNG NỀN DANH THIẾP (${PROFILE_BANNERS.length})</div>
          <div class="prf-banner-grid">${bannerCards}</div>

          <div class="section-hdr">👑 DANH HIỆU HÀNH TRÌNH</div>
          <div class="prf-pill-wrap">${titlePills}</div>
        </div>

        <div class="prf-panel">
          <div class="section-hdr" style="margin-top:0">🖼 BỘ SƯU TẬP AVATAR PIXEL 16-BIT (${PROFILE_AVATARS.length})</div>
          <div class="prf-avatar-grid">${avatarCards}</div>
        </div>
      </div>
    `;
  }

  private _renderCosmeticsSandboxTab(): string {
    const prof = this.game.profile;
    const unlocked = this.game.unlockedAchievements;

    const nameplateCards = NAMEPLATE_FX_CATALOG.map((np) => {
      const open = isNameplateFxUnlocked(np.id, unlocked);
      const equipped = prof.nameplateFx === np.id;
      const previewing = this.previewNameplateFx === np.id;
      const reqAch = np.requiredAchievementId ? getAchievementById(np.requiredAchievementId) : undefined;
      return `
        <button type="button" class="prf-fx-card ${equipped ? "equipped" : ""} ${previewing ? "previewing" : ""} ${open ? "" : "locked"}" data-fx-nameplate="${np.id}" data-touch-target>
          <div class="prf-fx-top">
            <span class="prf-fx-title" style="color:${np.previewColor}">${np.badgeIcon} ${escapeHtml(np.name)}</span>
            <span class="prf-fx-state ${equipped ? "on" : open ? "" : "lock"}">${equipped ? "✓ Đang đeo" : open ? "Trang bị" : "👁 Xem thử"}</span>
          </div>
          <div class="prf-fx-desc">${escapeHtml(np.shortDesc)}</div>
          ${!open && reqAch ? `<div class="prf-fx-req">🔒 Mở từ: «${escapeHtml(reqAch.title)}»</div>` : ""}
        </button>
      `;
    }).join("");

    const trailCards = TRAIL_FX_CATALOG.map((tr) => {
      const open = isTrailFxUnlocked(tr.id, unlocked);
      const equipped = prof.trailFx === tr.id;
      const previewing = this.previewTrailFx === tr.id;
      const reqAch = tr.requiredAchievementId ? getAchievementById(tr.requiredAchievementId) : undefined;
      const swatches = tr.previewColors
        .map((c) => `<span class="prf-color-dot" style="background:${c}"></span>`)
        .join("");
      return `
        <button type="button" class="prf-fx-card ${equipped ? "equipped" : ""} ${previewing ? "previewing" : ""} ${open ? "" : "locked"}" data-fx-trail="${tr.id}" data-touch-target>
          <div class="prf-fx-top">
            <span class="prf-fx-title">${tr.badgeIcon} ${escapeHtml(tr.name)} ${swatches}</span>
            <span class="prf-fx-state ${equipped ? "on" : open ? "" : "lock"}">${equipped ? "✓ Đang đeo" : open ? "Trang bị" : "👁 Xem thử"}</span>
          </div>
          <div class="prf-fx-desc">${escapeHtml(tr.shortDesc)}</div>
          ${!open && reqAch ? `<div class="prf-fx-req">🔒 Mở từ: «${escapeHtml(reqAch.title)}»</div>` : ""}
        </button>
      `;
    }).join("");

    const finisherCards = FINISHER_FX_CATALOG.map((fn) => {
      const open = isFinisherFxUnlocked(fn.id, unlocked);
      const equipped = prof.finisherFx === fn.id;
      const reqAch = fn.requiredAchievementId ? getAchievementById(fn.requiredAchievementId) : undefined;
      return `
        <button type="button" class="prf-fx-card compact ${equipped ? "equipped" : ""} ${open ? "" : "locked"}" data-fx-finisher="${fn.id}" data-touch-target>
          <div class="prf-fx-top">
            <span class="prf-fx-title" style="color:${fn.accentColor}">${fn.badgeIcon} ${escapeHtml(fn.name)}</span>
            <span class="prf-fx-state ${equipped ? "on" : open ? "" : "lock"}">${equipped ? "✓ Đang đeo" : open ? "Trang bị" : "👁 Thử nổ"}</span>
          </div>
          <div class="prf-fx-desc">${escapeHtml(fn.shortDesc)}</div>
          ${!open && reqAch ? `<div class="prf-fx-req">🔒 Mở từ: «${escapeHtml(reqAch.title)}»</div>` : ""}
        </button>
      `;
    }).join("");

    const auraPills = COSMETIC_AURAS.map((a) => {
      const open = this.game.isCosmeticAuraUnlocked(a.id);
      const active = this.game.selectedAura === a.id;
      return `
        <button type="button" class="px-btn sm ${active ? "good" : open ? "" : "disabled"}" data-pick-aura="${a.id}" data-touch-target ${open ? "" : "disabled"}>
          ${active ? "✓ " : open ? "" : "🔒 "}${escapeHtml(a.label)}
        </button>
      `;
    }).join("");

    return `
      <div class="prf-sandbox-wrap">
        <div class="prf-sandbox-info">
          <div>
            <div class="prf-sandbox-hdr">🏃 SÂN KHẤU XEM TRƯỚC HIỆU ỨNG TRỰC TIẾP (60 FPS)</div>
            <div class="prf-sandbox-sub">Nhấn vào <b>bất kỳ Bảng Tên hoặc Vệt Chạy nào</b> (kể cả đang khóa 🔒) để xem nhân vật của bạn chạy thử ngay trên sân khấu!</div>
          </div>
          <button type="button" id="btn-prf-test-burst" class="px-btn sm mockup-gold-btn" data-touch-target>🎆 Bắn Thử Ấn Nổ</button>
        </div>
        <canvas id="prf-sandbox-cv" class="pixel-canvas prf-sandbox-cv" width="360" height="128" style="width:min(100%,460px);height:auto;aspect-ratio:360 / 128;margin:0 auto"></canvas>
      </div>

      <div class="prf-two-col">
        <div class="prf-panel">
          <div class="section-hdr" style="margin-top:0">✨ HIỆU ỨNG BẢNG TÊN TRÊN ĐẦU (${NAMEPLATE_FX_CATALOG.length})</div>
          <div class="prf-fx-list">${nameplateCards}</div>

          <div class="section-hdr">🎆 ẤN HIỆU NỔ VINH DANH &amp; HÀO QUANG CHÂN</div>
          <div class="prf-fx-list">${finisherCards}</div>
          <div class="prf-pill-wrap" style="margin-top:8px">${auraPills}</div>
        </div>

        <div class="prf-panel">
          <div class="section-hdr" style="margin-top:0">🌈 DẢI MÀU &amp; VỆT CHÂN KHI CHẠY (${TRAIL_FX_CATALOG.length})</div>
          <div class="prf-fx-list">${trailCards}</div>
        </div>
      </div>
    `;
  }

  private _renderAchievementsTab(): string {
    const unlocked = this.game.unlockedAchievements;
    const evalCtx = this.game.getAchievementEvalContext();
    const honorPts = this.game.getHonorPoints();
    const rankInfo = getHonorRankInfo(honorPts);
    const pinnedSet = new Set(this.game.profile.pinnedAchievements);

    const catButtons = ACHIEVEMENT_CATEGORIES.map((cat) => {
      const active = this.achFilter === cat.id;
      const totalInCat =
        cat.id === "all"
          ? ACHIEVEMENTS.length
          : ACHIEVEMENTS.filter((a) => a.category === cat.id).length;
      const doneInCat =
        cat.id === "all"
          ? unlocked.size
          : ACHIEVEMENTS.filter((a) => a.category === cat.id && unlocked.has(a.id)).length;
      return `
        <button type="button" class="px-btn sm ${active ? "primary" : ""}" data-ach-cat="${cat.id}" data-touch-target style="${active ? `border-color:${cat.accent};color:${cat.accent}` : ""}">
          ${cat.icon} ${escapeHtml(cat.label)} (${doneInCat}/${totalInCat})
        </button>
      `;
    }).join("");

    const filtered = ACHIEVEMENTS.filter(
      (a) => this.achFilter === "all" || a.category === this.achFilter
    );

    const cards = filtered
      .map((ach) => {
        const isDone = unlocked.has(ach.id);
        const isPinned = pinnedSet.has(ach.id);
        const prog = ach.evaluate(evalCtx);
        const pct = Math.max(0, Math.min(100, Math.round((prog.current / Math.max(1, prog.target)) * 100)));
        const maskedSecret = Boolean(ach.secret) && !isDone;

        return `
          <div class="prf-ach-card ${isDone ? "unlocked" : "locked"}">
            <div class="prf-ach-ico">${maskedSecret ? "❓" : ach.icon}</div>
            <div class="prf-ach-body">
              <div class="prf-ach-top">
                <b class="prf-ach-title">${escapeHtml(maskedSecret ? "Ấn Ký Dị Nhân Bí Ẩn" : ach.title)}</b>
                <span class="prf-ach-pts">+${ach.honorPoints} ★</span>
              </div>
              <div class="prf-ach-desc">${escapeHtml(maskedSecret ? (ach.secretHint ?? "Khám phá hành động bất ngờ trên thế giới để giải mã!") : ach.subtitle)}</div>
              <div class="prf-ach-howto">🎯 ${escapeHtml(maskedSecret ? "Điều kiện ẩn — hãy thử nghiệm điều khác biệt!" : ach.howToUnlock)}</div>
              <div class="prf-ach-reward">🎁 Thưởng: <b>${escapeHtml(ach.rewardSummary)}</b></div>
              <div class="prf-ach-prog-row">
                <div class="prf-ach-bar"><div style="width:${isDone ? 100 : pct}%"></div></div>
                <span class="prf-ach-prog-txt">${isDone ? "✔ ĐÃ ĐẠT" : `${prog.current}/${prog.target}`}</span>
              </div>
            </div>
            <div class="prf-ach-side">
              ${
                isDone
                  ? `<button type="button" class="px-btn sm ${isPinned ? "good" : ""}" data-pin-ach="${ach.id}" data-touch-target title="Ghim tối đa 3 Ấn Ký lên Danh Thiếp Co-op">${isPinned ? "📌 Đã ghim" : "📌 Ghim"}</button>`
                  : `<span class="prf-ach-lock-tag">Chưa mở</span>`
              }
            </div>
          </div>
        `;
      })
      .join("");

    const pctTotal = Math.round((unlocked.size / ACHIEVEMENTS.length) * 100);

    return `
      <div class="prf-ach-summary">
        <div class="prf-ach-sum-left">
          <div class="prf-ach-sum-title">🏆 ĐÀI VINH DANH AETHEL-16 — <span style="color:${rankInfo.accentColor}">${escapeHtml(rankInfo.rankTitle)}</span></div>
          <div class="prf-ach-sum-sub">Đã chinh phục <b>${unlocked.size}/${ACHIEVEMENTS.length} Ấn Ký</b> (${pctTotal}%) · Tổng điểm: <b style="color:#ffe066">★ ${honorPts}</b>${rankInfo.nextThreshold ? ` · Bậc kế tiếp: ★ ${rankInfo.nextThreshold}` : " · Đã đạt bậc tối thượng!"}</div>
        </div>
        <div class="prf-cat-strip">${catButtons}</div>
      </div>
      <div class="prf-ach-grid">${cards}</div>
    `;
  }

  private _renderPeerInspectView(): string {
    const peer = this.inspectedPeer!;
    const isFriend = this.game.getFriendIds().includes(peer.id);
    const inCoopRoom = this.game.remotePlayers.has(peer.id);

    return `
      <div class="prf-peer-banner">
        <div>
          <b>🔎 ĐANG XEM DANH THIẾP ĐỒNG ĐỘI</b>
          <span> — Thông tin đồng bộ trực tiếp trong phiên Co-op</span>
        </div>
        <div class="prf-peer-actions">
          ${
            peer.id !== this.game.coop.localId
              ? `<button type="button" id="btn-prf-peer-friend" class="px-btn sm ${isFriend ? "good" : "primary"}" data-touch-target>${isFriend ? "✓ Đã Kết Bạn (+3% EXP)" : "⭐ Kết Bạn (+3% EXP)"}</button>`
              : ""
          }
          ${
            inCoopRoom
              ? `<button type="button" id="btn-prf-peer-tp" class="px-btn sm" data-touch-target style="border-color:#5ef2ff;color:#5ef2ff">⚡ Dịch Chuyển Tới</button>`
              : ""
          }
          <button type="button" id="btn-prf-back-self" class="px-btn sm mockup-gold-btn" data-touch-target>↩ Về Hồ Sơ Của Tôi</button>
        </div>
      </div>
      ${this._renderCallingCardHeader(true)}
    `;
  }

  render(): void {
    if (!this.bodyEl || !this.game.player) return;
    this.lastRenderSig = this.computeRenderSig();

    if (this.inspectedPeer) {
      this.bodyEl.innerHTML = this._renderPeerInspectView();
      this.paintHeroPreview(true);
      this._bindPeerInspectEvents();
      this._syncSandboxLoop();
      return;
    }

    const tabBody =
      this.activeTab === "overview"
        ? this._renderOverviewTab()
        : this.activeTab === "card"
          ? this._renderCardStudioTab()
          : this.activeTab === "fx"
            ? this._renderCosmeticsSandboxTab()
            : this._renderAchievementsTab();

    const unlockedCnt = this.game.unlockedAchievements.size;

    this.bodyEl.innerHTML = `
      ${this._renderCallingCardHeader(false)}
      <div class="prf-tabs" role="tablist">
        <button type="button" role="tab" aria-selected="${this.activeTab === "overview" ? "true" : "false"}" class="prf-tab-btn ${this.activeTab === "overview" ? "active" : ""}" data-prf-tab="overview" data-touch-target>⚔ Chỉ Số &amp; Trang Bị</button>
        <button type="button" role="tab" aria-selected="${this.activeTab === "card" ? "true" : "false"}" class="prf-tab-btn ${this.activeTab === "card" ? "active" : ""}" data-prf-tab="card" data-touch-target>🪪 Danh Thiếp &amp; Avatar</button>
        <button type="button" role="tab" aria-selected="${this.activeTab === "fx" ? "true" : "false"}" class="prf-tab-btn ${this.activeTab === "fx" ? "active" : ""}" data-prf-tab="fx" data-touch-target>✨ Hiệu Ứng Tên &amp; Vệt Chạy</button>
        <button type="button" role="tab" aria-selected="${this.activeTab === "achievements" ? "true" : "false"}" class="prf-tab-btn ${this.activeTab === "achievements" ? "active" : ""}" data-prf-tab="achievements" data-touch-target>🏆 Thành Tựu (${unlockedCnt}/${ACHIEVEMENTS.length})</button>
      </div>
      <div class="prf-tab-content">${tabBody}</div>
    `;

    this.paintHeroPreview(false);
    this.paintItemIcons();
    this._bindAllEvents();
    this._syncSandboxLoop();
  }

  private _drawBustStage(
    cv: HTMLCanvasElement,
    classId: ClassId,
    eq: Partial<Record<EquipSlot, ItemInstance>>,
    gender?: "male" | "female"
  ) {
    const ctx = cv.getContext?.("2d");
    if (!ctx) return;
    const w = cv.width;
    const h = cv.height;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = "#0e0c1a";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1b1d36";
    ctx.fillRect(4, h - 12, w - 8, 5);
    ctx.fillStyle = "#3c4b7a";
    ctx.fillRect(8, h - 13, w - 16, 2);

    try {
      const scale = w >= 56 ? 1.5 : 1.15;
      const baked = getOrBakePixelfxHero(classId, eq, "idle", 0, 1, "down", scale, {
        gender: gender ?? "male",
      });
      const dw = baked.colorCanvas.width;
      const dh = baked.colorCanvas.height;
      const dx = Math.round(w / 2 - baked.anchorX);
      const dy = Math.round(h - 10 - baked.anchorY);
      ctx.drawImage(baked.colorCanvas, dx, dy, dw, dh);
    } catch {
      const cdef = getClassDef(classId);
      ctx.fillStyle = cdef.accent;
      ctx.fillRect(Math.round(w / 2 - 8), Math.round(h / 2 - 10), 16, 20);
    }
  }

  private paintHeroPreview(isPeer = false): void {
    const cv = this.bodyEl?.querySelector<HTMLCanvasElement>("#hero-profile-avatar-cv");
    if (cv && this.game.player) {
      if (isPeer && this.inspectedPeer) {
        const peer = this.inspectedPeer;
        const peerRemote = this.game.remotePlayers.get(peer.id);
        drawProfileAvatar(cv, peer.avatarId ?? "auto", (targetCv) => {
          this._drawBustStage(targetCv, peer.classId, peerRemote?.cachedEquip ?? {}, peer.gender);
        });
      } else {
        drawProfileAvatar(cv, this.game.profile.avatarId, (targetCv) => {
          this._drawBustStage(
            targetCv,
            this.game.player.classId,
            this.game.inv.equipment,
            this.game.player.gender
          );
        });
      }
    }

    this.bodyEl?.querySelectorAll<HTMLCanvasElement>("[data-avatar-cv]").forEach((choiceCv) => {
      const avId = (choiceCv.dataset.avatarCv as ProfileAvatarId) || "auto";
      drawProfileAvatar(choiceCv, avId, (targetCv) => {
        this._drawBustStage(
          targetCv,
          this.game.player.classId,
          this.game.inv.equipment,
          this.game.player.gender
        );
      });
    });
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

  private _bindPeerInspectEvents(): void {
    if (!this.bodyEl) return;
    this.bodyEl.querySelector("#btn-prf-back-self")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.inspectedPeer = null;
      this.game.inspectedPeerProfile = null;
      this.render();
    });

    this.bodyEl.querySelector("#btn-prf-peer-friend")?.addEventListener("click", () => {
      if (!this.inspectedPeer) return;
      sfx.playUiClick();
      const pid = this.inspectedPeer.id;
      if (this.game.getFriendIds().includes(pid)) {
        this.game.removeFriend(pid);
        this.game.uiToast("Đã xóa khỏi danh sách bạn bè.", "info");
      } else {
        this.game.addFriend(pid);
        this.game.uiToast("⭐ Đã kết bạn! (+3% EXP khi đi Hầm Ngục chung)", "good");
      }
      this.render();
    });

    this.bodyEl.querySelector("#btn-prf-peer-tp")?.addEventListener("click", () => {
      if (!this.inspectedPeer) return;
      const pid = this.inspectedPeer.id;
      this.game.setModal(null);
      this.game.teleportToCoopPeer(pid);
    });
  }

  private _bindAllEvents(): void {
    if (!this.bodyEl) return;

    // Header & Overview actions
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

    // Tab switching
    this.bodyEl.querySelectorAll<HTMLElement>("[data-prf-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playUiClick();
        this.activeTab = (btn.dataset.prfTab as HeroProfileTabId) || "overview";
        this.render();
        if (this.activeTab === "overview") {
          void this.syncGuildMembership();
        }
      });
    });

    // Calling Card Studio actions
    const tagInp = this.bodyEl.querySelector<HTMLInputElement>("#prf-inp-tagname");
    const aboutInp = this.bodyEl.querySelector<HTMLTextAreaElement>("#prf-inp-about");

    tagInp?.addEventListener("input", () => {
      this.draftTagname = tagInp.value;
      const cnt = this.bodyEl?.querySelector("#prf-tag-cnt");
      if (cnt) cnt.textContent = `${tagInp.value.length}/${MAX_PROFILE_TAGNAME_LENGTH}`;
    });

    aboutInp?.addEventListener("input", () => {
      this.draftAboutMe = aboutInp.value;
      const cnt = this.bodyEl?.querySelector("#prf-about-cnt");
      if (cnt) cnt.textContent = `${aboutInp.value.length}/${MAX_PROFILE_ABOUT_ME_LENGTH}`;
    });

    this.bodyEl.querySelector("#btn-prf-rand-tag")?.addEventListener("click", () => {
      sfx.playUiClick();
      const pick =
        RANDOM_PROFILE_TAGNAMES[Math.floor(Math.random() * RANDOM_PROFILE_TAGNAMES.length)]!;
      this.draftTagname = pick;
      if (tagInp) tagInp.value = pick;
      const cnt = this.bodyEl?.querySelector("#prf-tag-cnt");
      if (cnt) cnt.textContent = `${pick.length}/${MAX_PROFILE_TAGNAME_LENGTH}`;
    });

    this.bodyEl.querySelector("#btn-prf-rand-about")?.addEventListener("click", () => {
      sfx.playUiClick();
      const pick =
        RANDOM_ABOUT_ME_QUOTES[Math.floor(Math.random() * RANDOM_ABOUT_ME_QUOTES.length)]!;
      this.draftAboutMe = pick;
      if (aboutInp) aboutInp.value = pick;
      const cnt = this.bodyEl?.querySelector("#prf-about-cnt");
      if (cnt) cnt.textContent = `${pick.length}/${MAX_PROFILE_ABOUT_ME_LENGTH}`;
    });

    this.bodyEl.querySelector("#btn-prf-save-bio")?.addEventListener("click", () => {
      sfx.playUiClick();
      const cleanTag = sanitizeProfileTagname(this.draftTagname);
      const cleanAbout = sanitizeProfileAboutMe(this.draftAboutMe);
      this.draftTagname = cleanTag;
      this.draftAboutMe = cleanAbout;
      this.game.updatePlayerProfile({
        tagname: cleanTag,
        aboutMe: cleanAbout,
      });
      this.render();
    });

    this.bodyEl.querySelector<HTMLInputElement>("#chk-prf-own-name")?.addEventListener("change", (ev) => {
      sfx.playUiClick();
      const checked = (ev.currentTarget as HTMLInputElement).checked;
      this.game.updatePlayerProfile({ showOwnOverheadName: checked }, false);
      this.game.uiToast(
        checked
          ? "👁 Đã bật hiển thị Bảng Tên trên đầu nhân vật cả khi Chơi Đơn!"
          : "Đã chuyển Bảng Tên về chế độ tự động (luôn hiện khi Co-op).",
        "info"
      );
      this.render();
    });

    this.bodyEl.querySelectorAll<HTMLElement>("[data-pick-avatar]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const avId = btn.dataset.pickAvatar as ProfileAvatarId;
        if (!isAvatarUnlocked(avId, this.game.unlockedAchievements)) {
          sfx.playForgeFail();
          const avDef = PROFILE_AVATARS.find((a) => a.id === avId);
          const req = avDef?.requiredAchievementId
            ? getAchievementById(avDef.requiredAchievementId)
            : undefined;
          this.game.uiToast(
            `🔒 Avatar này mở khóa từ Thành Tựu «${req?.title ?? "Ẩn"}»!`,
            "warn"
          );
          return;
        }
        sfx.playUiClick();
        this.game.updatePlayerProfile({ avatarId: avId });
        this.render();
      });
    });

    this.bodyEl.querySelectorAll<HTMLElement>("[data-pick-banner]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const bnId = btn.dataset.pickBanner as ProfileBannerId;
        if (!isBannerUnlocked(bnId, this.game.unlockedAchievements)) {
          sfx.playForgeFail();
          const bnDef = PROFILE_BANNERS.find((b) => b.id === bnId);
          const req = bnDef?.requiredAchievementId
            ? getAchievementById(bnDef.requiredAchievementId)
            : undefined;
          this.game.uiToast(
            `🔒 Phông nền này mở khóa từ Thành Tựu «${req?.title ?? "Ẩn"}»!`,
            "warn"
          );
          return;
        }
        sfx.playUiClick();
        this.game.updatePlayerProfile({ bannerId: bnId });
        this.render();
      });
    });

    this.bodyEl.querySelectorAll<HTMLElement>("[data-pick-title]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tid = btn.dataset.pickTitle!;
        if (this.game.selectCosmeticTitle(tid)) {
          sfx.playUiClick();
          this.render();
        }
      });
    });

    // Sandbox FX Studio actions
    this.bodyEl.querySelector("#btn-prf-test-burst")?.addEventListener("click", () => {
      sfx.playHiddenUnlock();
      const cv = this.bodyEl?.querySelector<HTMLCanvasElement>("#prf-sandbox-cv");
      this.previewTrailSys.spawnHonorBurst(
        (cv?.width ?? 360) * 0.5,
        (cv?.height ?? 128) * 0.6,
        this.previewFinisherFx !== "none" ? this.previewFinisherFx : "crest_prism_firework",
        "🏆 VINH DANH!"
      );
    });

    this.bodyEl.querySelectorAll<HTMLElement>("[data-fx-nameplate]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const fxId = btn.dataset.fxNameplate as NameplateFxId;
        this.previewNameplateFx = fxId;
        sfx.playUiClick();
        if (isNameplateFxUnlocked(fxId, this.game.unlockedAchievements)) {
          this.game.updatePlayerProfile({ nameplateFx: fxId }, false);
          const npDef = NAMEPLATE_FX_CATALOG.find((n) => n.id === fxId);
          this.game.uiToast(`✨ Đã đeo Bảng Tên «${npDef?.name ?? fxId}»!`, "good");
        } else {
          const npDef = NAMEPLATE_FX_CATALOG.find((n) => n.id === fxId);
          const req = npDef?.requiredAchievementId
            ? getAchievementById(npDef.requiredAchievementId)
            : undefined;
          this.game.uiToast(
            `👁 Đang xem thử «${npDef?.name}» trên sân khấu — mở khóa từ Thành Tựu «${req?.title ?? ""}»!`,
            "info"
          );
        }
        this.render();
      });
    });

    this.bodyEl.querySelectorAll<HTMLElement>("[data-fx-trail]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const trId = btn.dataset.fxTrail as TrailFxId;
        this.previewTrailFx = trId;
        this.previewTrailSys.clear();
        sfx.playUiClick();
        if (isTrailFxUnlocked(trId, this.game.unlockedAchievements)) {
          this.game.updatePlayerProfile({ trailFx: trId }, false);
          const trDef = TRAIL_FX_CATALOG.find((t) => t.id === trId);
          this.game.uiToast(`🌈 Đã trang bị Vệt Chạy «${trDef?.name ?? trId}»!`, "good");
        } else {
          const trDef = TRAIL_FX_CATALOG.find((t) => t.id === trId);
          const req = trDef?.requiredAchievementId
            ? getAchievementById(trDef.requiredAchievementId)
            : undefined;
          this.game.uiToast(
            `👁 Đang chạy thử «${trDef?.name}» trên sân khấu — mở khóa từ Thành Tựu «${req?.title ?? ""}»!`,
            "info"
          );
        }
        this.render();
      });
    });

    this.bodyEl.querySelectorAll<HTMLElement>("[data-fx-finisher]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const fnId = btn.dataset.fxFinisher as FinisherFxId;
        this.previewFinisherFx = fnId;
        const cv = this.bodyEl?.querySelector<HTMLCanvasElement>("#prf-sandbox-cv");
        this.previewTrailSys.spawnHonorBurst(
          (cv?.width ?? 360) * 0.5,
          (cv?.height ?? 104) * 0.68,
          fnId !== "none" ? fnId : "crest_prism_firework",
          "★ ẤN KÝ!"
        );
        sfx.playUiClick();
        if (isFinisherFxUnlocked(fnId, this.game.unlockedAchievements)) {
          this.game.updatePlayerProfile({ finisherFx: fnId }, false);
          const fnDef = FINISHER_FX_CATALOG.find((f) => f.id === fnId);
          this.game.uiToast(`🎆 Đã chọn Ấn Nổ «${fnDef?.name ?? fnId}»!`, "good");
        } else {
          const fnDef = FINISHER_FX_CATALOG.find((f) => f.id === fnId);
          const req = fnDef?.requiredAchievementId
            ? getAchievementById(fnDef.requiredAchievementId)
            : undefined;
          this.game.uiToast(
            `👁 Đang bắn thử «${fnDef?.name}» — mở khóa từ Thành Tựu «${req?.title ?? ""}»!`,
            "info"
          );
        }
        this.render();
      });
    });

    this.bodyEl.querySelectorAll<HTMLElement>("[data-pick-aura]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const aid = btn.dataset.pickAura!;
        if (this.game.selectCosmeticAura(aid)) {
          sfx.playUiClick();
          this.render();
        }
      });
    });

    // Achievements Hall actions
    this.bodyEl.querySelectorAll<HTMLElement>("[data-ach-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playUiClick();
        this.achFilter = (btn.dataset.achCat as "all" | AchievementCategory) || "all";
        this.render();
      });
    });

    this.bodyEl.querySelectorAll<HTMLElement>("[data-pin-ach]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playUiClick();
        const achId = btn.dataset.pinAch!;
        const nowPinned = this.game.togglePinAchievement(achId);
        this.game.uiToast(
          nowPinned
            ? "📌 Đã ghim Ấn Ký lên Danh Thiếp Co-op!"
            : "Đã gỡ Ấn Ký khỏi Danh Thiếp.",
          "info"
        );
        this.render();
      });
    });
  }

  private _syncSandboxLoop() {
    const shouldRun =
      this.openState &&
      !this.inspectedPeer &&
      this.activeTab === "fx" &&
      typeof requestAnimationFrame === "function";

    if (!shouldRun) {
      this._stopSandboxLoop();
      return;
    }
    if (this.previewRafId !== null) return;
    this.previewLastTs = performance.now();
    const step = (ts: number) => {
      if (!this.openState || this.activeTab !== "fx" || this.inspectedPeer) {
        this.previewRafId = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.004, (ts - this.previewLastTs) / 1000));
      this.previewLastTs = ts;
      this._renderSandboxFrame(dt);
      this.previewRafId = requestAnimationFrame(step);
    };
    this.previewRafId = requestAnimationFrame(step);
  }

  private _stopSandboxLoop() {
    if (this.previewRafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this.previewRafId);
      this.previewRafId = null;
    }
  }

  private _renderSandboxFrame(dt: number) {
    const cv = this.bodyEl?.querySelector<HTMLCanvasElement>("#prf-sandbox-cv");
    const ctx = cv?.getContext?.("2d");
    if (!cv || !ctx || !this.game.player) return;

    this.previewTime += dt;
    const cw = cv.width;
    const ch = cv.height;
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = "#0e0c18";
    ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = "#171427";
    const horizonY = Math.floor(ch * 0.5);
    ctx.fillRect(0, horizonY, cw, ch);
    ctx.fillStyle = "#292242";
    for (let gx = 0; gx < cw; gx += 24) {
      ctx.fillRect(gx, horizonY, 1, ch);
    }
    ctx.fillRect(0, horizonY, cw, 1);

    const phase = this.previewTime * 1.65;
    const hx = Math.round(cw * 0.5 + Math.sin(phase) * (cw * 0.33));
    const hy = Math.round(ch * 0.64 + Math.sin(phase * 2) * 5);
    const vx = Math.cos(phase);
    const facing: 1 | -1 = vx >= 0 ? 1 : -1;
    const p = this.game.player;
    const cls = getClassDef(p.classId);

    this.previewTrailSys.recordActorPosition("preview_hero", hx, hy, this.previewTrailFx, {
      facing,
      dashing: Math.abs(vx) > 0.86,
      classAccent: cls.accent,
    });
    this.previewTrailSys.update(dt);
    this.previewTrailSys.drawWorldTrails(ctx, 0, 0, cw, ch, this.previewTime);

    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(hx - 6, hy - 1, 12, 3);
    try {
      drawPaperDollHero(ctx, {
        classId: p.classId,
        gender: p.gender ?? "male",
        equipment: this.game.inv.equipment,
        x: hx,
        y: hy,
        scale: 1,
        walkFrame: Math.floor(this.previewTime * 9) % 4,
        facing,
        facingDir: facing > 0 ? "right" : "left",
        animState: "run",
        attackKind: "punch_1",
        attackProgress: 0,
        aimAngle: facing > 0 ? 0 : Math.PI,
        time: this.previewTime,
      });
    } catch {
      ctx.fillStyle = cls.accent;
      ctx.fillRect(hx - 4, hy - 14, 8, 14);
    }

    const heroName = sanitizePlayerName(
      (this.game.coop.isConnected ? this.game.coop.playerName : p.name) || this.game.pendingPlayerName,
      DEFAULT_HERO_NAME
    );
    drawHeroOverheadNameplate(ctx, {
      sx: hx,
      sy: hy,
      viewW: cw,
      viewH: ch,
      time: this.previewTime,
      name: heroName,
      level: p.level,
      hp: p.hp,
      maxHp: p.maxHp,
      classAccent: cls.accent,
      isSelf: true,
      isHost: this.game.coop.isConnected && this.game.coop.isHost,
      guildTag: this.game.currentGuildTag ?? undefined,
      tagname: this.draftTagname || this.game.profile.tagname || undefined,
      titleLabel: this.game.getSelectedTitleLabel(),
      nameplateFx: this.previewNameplateFx,
      showHpBar: true,
    });

    this.previewTrailSys.drawHonorBursts(ctx, 0, 0, cw, ch);
  }
}
