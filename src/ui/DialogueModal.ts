import { ENEMIES } from "../data/enemies";
import {
  CLASS_DISPLAY_NAMES,
  ITEMS,
  MERCHANT_STOCK,
  RARITY_INFO,
  canClassEquip,
  getTierBadge,
  resolveClassReward,
} from "../data/items";
import { ALL_NPCS, findNpcById, type RegionalNpcDef } from "../data/regionalNpcs";
import type { EquipSlot, StatBonus } from "../data/types";
import { drawCodixelIcon, onCodixelReady } from "../graphics/codixelAtlas";
import { BACKPACK_UPGRADES } from "../systems/inventorySystem";
import { uiRarityFx } from "../vfx/uiRarityFx";
import type { PixTelOpenWorldGame } from "../game";
import { sfx } from "../audio/chiptuneSynth";
import { DEFAULT_HERO_NAME, sanitizePlayerName } from "../utils/playerName";

export interface RegionalBuffPayload {
  id: string;
  label: string;
  durationSec: number;
  speedPct?: number;
  atkPct?: number;
  critBonus?: number;
  defPct?: number;
  shieldSec?: number;
  healPct?: number;
}

/**
 * Optional typed bridge for host game methods wired on `PixTelOpenWorldGame`.
 * Keeps `DialogueModalUI` standalone type-safe while progressive map/dungeon hooks evolve.
 */
export interface DialogueGameBridge {
  applyRegionalBuff?: (buff: RegionalBuffPayload) => void;
  respawnDefeatedBosses?: () => number | boolean | void;
  setDungeonChallengeTier?: (tier: 1 | 2 | 3) => void;
  applyDungeonBlessing?: (kind: "fury" | "bastion" | "swiftness") => void;
  getCurrentMapId?: () => string;
  getDefeatedBossIds?: () => ReadonlySet<string> | readonly string[];
  getDungeonChallengeTier?: () => number;
  openStatsPanel?: () => void;
}

interface BarterOffer {
  id: string;
  title: string;
  desc: string;
  goldCost: number;
  inputs: { defId: string; qty: number }[];
  outputs: { defId: string; qty: number }[];
  accent: string;
  actionLabel: string;
}

interface BuffOffer {
  id: string;
  title: string;
  desc: string;
  goldCost: number;
  durationSec: number;
  accent: string;
  actionLabel: string;
  speedPct?: number;
  atkPct?: number;
  critBonus?: number;
  defPct?: number;
  shieldSec?: number;
  healPct?: number;
  cleanse?: boolean;
}

const WORLD_BOSS_IDS = [
  "boss_xing_warden",
  "boss_blight_root",
  "boss_gilded_null",
  "boss_the_eraser",
] as const;

const VEYRA_PACK_ITEMS: readonly { defId: string; qty: number }[] = [
  { defId: "pot_hp", qty: 2 },
  { defId: "pot_stamina_minor", qty: 2 },
];

const DUNGEON_TIERS: readonly { tier: 1 | 2 | 3; label: string; mult: string; desc: string; color: string }[] = [
  { tier: 1, label: "Tầng 1 · Chuẩn", mult: "x1.00", desc: "Sức mạnh quái & Boss tiêu chuẩn Thánh Điện (Lv 10+).", color: "#44ee88" },
  { tier: 2, label: "Tầng 2 · Khắc Nghiệt", mult: "x1.35", desc: "Quái +35% HP & sát thương, thử thách khả năng sinh tồn.", color: "#ffae42" },
  { tier: 3, label: "Tầng 3 · Cực Hạn", mult: "x1.75", desc: "Quái +75% chỉ số, dành cho tổ đội & trang bị tối đa.", color: "#ff5c7a" },
];

const SANCTUARY_BLESSINGS: readonly {
  kind: "fury" | "bastion" | "swiftness";
  title: string;
  desc: string;
  accent: string;
}[] = [
  {
    kind: "fury",
    title: "Chúc Phúc Cuồng Chiến",
    desc: "+20% ATK và +12% Tỉ lệ Crit trong 90 giây.",
    accent: "#ff6655",
  },
  {
    kind: "bastion",
    title: "Chúc Phúc Pháo Đài",
    desc: "+35% DEF và Khiên Aegis bảo hộ trong 90 giây.",
    accent: "#5ef2ff",
  },
  {
    kind: "swiftness",
    title: "Chúc Phúc Thần Tốc",
    desc: "+20% SPD trong 90 giây và hồi đầy 100% Thể Lực.",
    accent: "#44ee88",
  },
];

const BARTER_OFFERS_BY_KIND: Record<string, BarterOffer[]> = {
  scout: [
    {
      id: "rowan_hp_small",
      title: "Đổi Tiếp Tế Đồng Cỏ",
      desc: "2 Quặng Sắt Xám + 15G → 2 Ống Máu Sơ Khai",
      goldCost: 15,
      inputs: [{ defId: "mat_iron_ore", qty: 2 }],
      outputs: [{ defId: "pot_hp_small", qty: 2 }],
      accent: "#6ee787",
      actionLabel: "Đổi · 15G",
    },
  ],
  artisan: [
    {
      id: "corin_stamina",
      title: "Nước Khoáng Bờ Biển",
      desc: "2 Muối Triều Tinh Khiết + 15G → 1 Nước Khoáng Bạc Hà",
      goldCost: 15,
      inputs: [{ defId: "mat_tide_salt", qty: 2 }],
      outputs: [{ defId: "pot_stamina_minor", qty: 1 }],
      accent: "#38d8ff",
      actionLabel: "Đổi · 15G",
    },
    {
      id: "corin_hp_med",
      title: "Tinh Dược San Hô",
      desc: "1 Ngọc Trai San Hô + 45G → 1 Bình Máu Sắc Độ",
      goldCost: 45,
      inputs: [{ defId: "mat_coral_pearl", qty: 1 }],
      outputs: [{ defId: "pot_hp", qty: 1 }],
      accent: "#ff78a8",
      actionLabel: "Đổi · 45G",
    },
  ],
  scholar: [
    {
      id: "lyra_pigment_cyan",
      title: "Chiết Xuất Bột Lam Băng Tinh",
      desc: "3 Mảnh Thạch Anh + 30G → 1 Bột Lam Băng Tinh",
      goldCost: 30,
      inputs: [{ defId: "mat_quartz_shard", qty: 3 }],
      outputs: [{ defId: "mat_pigment_cyan", qty: 1 }],
      accent: "#38e8ff",
      actionLabel: "Chiết Xuất · 30G",
    },
    {
      id: "lyra_pigment_gold",
      title: "Chiết Xuất Bột Hoàng Quang Điện",
      desc: "3 Mảnh Thạch Anh + 30G → 1 Bột Hoàng Quang Điện",
      goldCost: 30,
      inputs: [{ defId: "mat_quartz_shard", qty: 3 }],
      outputs: [{ defId: "mat_pigment_gold", qty: 1 }],
      accent: "#ffee44",
      actionLabel: "Chiết Xuất · 30G",
    },
  ],
  herbalist: [
    {
      id: "vesper_hp_greater",
      title: "Chưng Cất Lọ Máu Tinh Khiết",
      desc: "2 Than Bùn Đầm Sương + 1 Bạch Liên + 40G → 1 Lọ Máu Tinh Khiết",
      goldCost: 40,
      inputs: [
        { defId: "mat_marsh_peat", qty: 2 },
        { defId: "mat_marsh_lotus", qty: 1 },
      ],
      outputs: [{ defId: "pot_hp_greater", qty: 1 }],
      accent: "#8ee67b",
      actionLabel: "Pha Chế · 40G",
    },
    {
      id: "vesper_aegis_flask",
      title: "Bào Chế Bình Hộ Thuẫn Pha Lê",
      desc: "1 Bạch Liên Đầm Lầy + 60G → 1 Bình Hộ Thuẫn Pha Lê",
      goldCost: 60,
      inputs: [{ defId: "mat_marsh_lotus", qty: 1 }],
      outputs: [{ defId: "pot_aegis_flask", qty: 1 }],
      accent: "#5ef2ff",
      actionLabel: "Pha Chế · 60G",
    },
  ],
  smelter: [
    {
      id: "durgan_refine_prism",
      title: "Tinh Luyện Mảnh Lăng Kính",
      desc: "2 Than Lò Nhật Thực + 2 Mảnh Hổ Phách → 2 Mảnh Lăng Kính",
      goldCost: 0,
      inputs: [
        { defId: "mat_eclipse_coal", qty: 2 },
        { defId: "mat_amber_gem", qty: 2 },
      ],
      outputs: [{ defId: "mat_prism_shard", qty: 2 }],
      accent: "#5ef2ff",
      actionLabel: "Tinh Luyện (Miễn phí)",
    },
  ],
  pyromancer: [
    {
      id: "ignis_atk_tonic",
      title: "Luyện Dược Phẩm Quang Phổ",
      desc: "2 Lõi Dung Nham Tro Đỏ + 1 Hắc Diệu Thạch + 75G → 1 Dược Phẩm Quang Phổ",
      goldCost: 75,
      inputs: [
        { defId: "mat_magma_core", qty: 2 },
        { defId: "mat_obsidian_shard", qty: 1 },
      ],
      outputs: [{ defId: "pot_tonic", qty: 1 }],
      accent: "#ff9933",
      actionLabel: "Luyện Chế · 75G",
    },
  ],
  cryomancer: [
    {
      id: "glacia_permafrost_core",
      title: "Kết Tinh Lõi Băng Vĩnh Cửu",
      desc: "4 Tinh Thể Băng Lam + 250G → 1 Lõi Băng Vĩnh Cửu (Mở khóa Phế Tích!)",
      goldCost: 250,
      inputs: [{ defId: "mat_frost_crystal", qty: 4 }],
      outputs: [{ defId: "mat_permafrost_core", qty: 1 }],
      accent: "#8be7fa",
      actionLabel: "Kết Tinh · 250G",
    },
  ],
  chronicle: [
    {
      id: "kaelen_undying_charm",
      title: "Mua Bùa Hộ Mệnh Bất Diệt",
      desc: "160G → 1 Bùa Hộ Mệnh Bất Diệt (tự cứu sinh khi chịu đòn chí tử)",
      goldCost: 160,
      inputs: [],
      outputs: [{ defId: "charm_undying", qty: 1 }],
      accent: "#ffe066",
      actionLabel: "Mua · 160G",
    },
    {
      id: "kaelen_pot_coating",
      title: "Mua Dầu Phủ Quang Phổ",
      desc: "60G → 1 Dầu Phủ Quang Phổ (phủ nguyên tố xoay vòng 25s)",
      goldCost: 60,
      inputs: [],
      outputs: [{ defId: "pot_coating", qty: 1 }],
      accent: "#ff66d8",
      actionLabel: "Mua · 60G",
    },
  ],
};

const BUFF_OFFERS_BY_KIND: Record<string, BuffOffer[]> = {
  scout: [
    {
      id: "scout_sight",
      title: "Thị Giác Trinh Sát",
      desc: "Ban +12% Tốc Độ Chạy (SPD) trong 45 giây.",
      goldCost: 0,
      durationSec: 45,
      speedPct: 0.12,
      accent: "#6ee787",
      actionLabel: "Nhận Buff (Miễn phí)",
    },
  ],
  artisan: [
    {
      id: "tide_haste",
      title: "Ngọn Gió Thủy Triều",
      desc: "Ban +15% Tốc Độ Chạy (SPD) trong 60 giây.",
      goldCost: 0,
      durationSec: 60,
      speedPct: 0.15,
      accent: "#38d8ff",
      actionLabel: "Nhận Buff (Miễn phí)",
    },
  ],
  scholar: [
    {
      id: "elemental_resonance",
      title: "Cộng Hưởng Nguyên Tố",
      desc: "Truyền +15% ATK & +15% Tỉ lệ Crit trong 45 giây.",
      goldCost: 60,
      durationSec: 45,
      atkPct: 0.15,
      critBonus: 15,
      accent: "#72f5ff",
      actionLabel: "Kích Hoạt · 60G",
    },
  ],
  herbalist: [
    {
      id: "full_recovery_cleanse",
      title: "Thanh Tẩy Toàn Phần",
      desc: "Hồi đầy 100% HP, 100% Thể Lực và xóa hiệu ứng Phai Sắc.",
      goldCost: 35,
      durationSec: 0,
      healPct: 1,
      cleanse: true,
      accent: "#8ee67b",
      actionLabel: "Thanh Tẩy · 35G",
    },
  ],
  pyromancer: [
    {
      id: "molten_fury",
      title: "Cuồng Nộ Dung Nham",
      desc: "Thi triển +20% ATK & +10% Tỉ lệ Crit trong 60 giây.",
      goldCost: 120,
      durationSec: 60,
      atkPct: 0.2,
      critBonus: 10,
      accent: "#ff5c38",
      actionLabel: "Thi Triển · 120G",
    },
  ],
  cryomancer: [
    {
      id: "glacial_aegis",
      title: "Băng Khiên Hộ Mệnh",
      desc: "Ban +30% DEF trong 60 giây và hồi đầy 100% HP.",
      goldCost: 120,
      durationSec: 60,
      defPct: 0.3,
      shieldSec: 60,
      healPct: 1,
      accent: "#8be7fa",
      actionLabel: "Thi Triển · 120G",
    },
  ],
};

function getFieldEnhanceSpec(enhanceLevel: number): {
  canEnhance: boolean;
  nextLevel: number;
  goldCost: number;
  materials: { defId: string; qty: number }[];
  reason?: string;
} {
  if (enhanceLevel >= 7) {
    return {
      canEnhance: false,
      nextLevel: 7,
      goldCost: 0,
      materials: [],
      reason: "Đã đạt giới hạn Rèn Dã Chiến (+7). Về Thị Trấn gặp Kael để lên +8..+10.",
    };
  }
  const nextLevel = enhanceLevel + 1;
  const goldCost = 35 + nextLevel * 30;
  const materials: { defId: string; qty: number }[] = [
    { defId: "mat_iron_ore", qty: 1 + Math.floor(nextLevel / 2) },
  ];
  if (nextLevel >= 4) {
    materials.push({ defId: "mat_prism_shard", qty: nextLevel - 3 });
  }
  return { canEnhance: true, nextLevel, goldCost, materials };
}

function renderProgressBar(label: string, cur: number, target: number, unit = ""): string {
  const ok = cur >= target;
  const pct = Math.min(100, Math.max(0, Math.round((cur / Math.max(1, target)) * 100)));
  const color = ok ? "#44ee88" : "#ff9b42";
  return `
    <div style="display:flex;flex-direction:column;gap:4px">
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px">
        <span style="color:#dce4ff">${label}</span>
        <span style="color:${color};font-weight:700">${ok ? "✓ ĐẠT" : "✕ THIẾU"} (${cur}${unit} / ${target}${unit})</span>
      </div>
      <div style="height:8px;background:#101224;border:1px solid #353b5e;overflow:hidden">
        <div style="height:100%;width:${pct}%;background:${color}"></div>
      </div>
    </div>
  `;
}

/**
 * RPG NPC Dialogue Modal:
 * - Origin Town NPCs (Elder Elian, Blacksmith Kael, Merchant Mira)
 * - 10 Functional Regional & Dungeon Sanctum Specialist NPCs
 */
export class DialogueModalUI {
  private game: PixTelOpenWorldGame;
  private root: HTMLElement;
  private bodyEl: HTMLElement;
  private titleEl: HTMLElement;
  private currentNpcId = "npc_elder";
  private typeTimer = 0;
  private animateGreetingOnce = false;
  private claimedPackKeys = new Set<string>();
  private selectedDungeonTier: 1 | 2 | 3 = 1;
  private activeSanctuaryBlessing: "fury" | "bastion" | "swiftness" | null = null;

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
    this.root = document.getElementById("modal-dialogue")!;
    this.titleEl = document.getElementById("dialogue-npc-title")!;
    this.bodyEl = document.getElementById("dialogue-body")!;

    document.getElementById("btn-close-dialogue")!.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal(null);
    });

    onCodixelReady(() => {
      if (!this.root.classList.contains("hidden")) {
        this.render();
      }
    });
  }

  private _bridge(): DialogueGameBridge {
    return this.game as unknown as DialogueGameBridge;
  }

  private _stopTypewriter() {
    if (this.typeTimer) {
      window.clearInterval(this.typeTimer);
      this.typeTimer = 0;
    }
  }

  private _getPackScopeKey(): string {
    const scope = this.game.saveSys?.getAccountScope?.() || "guest";
    return `${scope}:${this.game.player.classId}`;
  }

  private _hasClaimedVeyraPack(): boolean {
    const key = this._getPackScopeKey();
    if (this.claimedPackKeys.has(key)) return true;
    try {
      if (!this.game.saveSys?.isGuestMode && typeof localStorage !== "undefined") {
        const stored = localStorage.getItem(`pixtel_veyra_pack_v1_${key}`);
        if (stored === "1") {
          this.claimedPackKeys.add(key);
          return true;
        }
      }
    } catch {
      // Ignore storage access errors in restricted environments
    }
    return false;
  }

  private _markVeyraPackClaimed() {
    const key = this._getPackScopeKey();
    this.claimedPackKeys.add(key);
    try {
      if (!this.game.saveSys?.isGuestMode && typeof localStorage !== "undefined") {
        localStorage.setItem(`pixtel_veyra_pack_v1_${key}`, "1");
      }
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }

  private _hasBagSpaceForOutputs(outputs: readonly { defId: string; qty: number }[]): boolean {
    let neededSlots = 0;
    const projectedStackIds = new Set<string>();
    for (const out of outputs) {
      const def = ITEMS[out.defId];
      if (!def) return false;
      if (def.category === "equipment") {
        neededSlots += out.qty;
      } else {
        const exists = this.game.inv.bag.some((b) => b.defId === out.defId) || projectedStackIds.has(out.defId);
        if (!exists) {
          neededSlots += 1;
          projectedStackIds.add(out.defId);
        }
      }
    }
    return this.game.inv.bag.length + neededSlots <= this.game.inv.bagCapacity;
  }

  private _applyBuffFallback(offer: {
    durationSec: number;
    speedPct?: number;
    atkPct?: number;
    critBonus?: number;
    defPct?: number;
    shieldSec?: number;
    healPct?: number;
    cleanse?: boolean;
    fullStamina?: boolean;
  }) {
    const p = this.game.player;
    if (offer.speedPct && offer.durationSec > 0) {
      p.speedBuffTime = Math.max(p.speedBuffTime, offer.durationSec);
      p.speedBuffPct = Math.max(p.speedBuffPct, offer.speedPct);
    }
    if ((offer.atkPct || offer.critBonus) && offer.durationSec > 0) {
      p.atkBuffTime = Math.max(p.atkBuffTime, offer.durationSec);
      p.atkBuffPct = Math.max(p.atkBuffPct, offer.atkPct ?? 0);
      p.atkBuffCrit = Math.max(p.atkBuffCrit, offer.critBonus ?? 0);
    }
    if (offer.defPct && offer.durationSec > 0) {
      p.defBuffTime = Math.max(p.defBuffTime, offer.durationSec);
      p.defBuffPct = Math.max(p.defBuffPct, offer.defPct);
      p.aegisTime = Math.max(p.aegisTime, offer.shieldSec ?? offer.durationSec);
    }
    if (offer.healPct && offer.healPct > 0) {
      const heal = Math.round(p.maxHp * offer.healPct);
      p.hp = Math.min(p.maxHp, p.hp + heal);
    }
    if (offer.cleanse || offer.fullStamina) {
      p.stamina = p.maxStamina;
      p.exhausted = false;
      if (offer.cleanse) p.bleachDebuffTime = 0;
    }
  }

  show(npcId: string) {
    this._stopTypewriter();
    this.currentNpcId = npcId;
    this.animateGreetingOnce = true;
    this.root.classList.remove("hidden");
    sfx.playNpcVoice(npcId, "a", this.game.player.classId);
    this.render();
  }

  hide() {
    this._stopTypewriter();
    this.root.classList.add("hidden");
  }

  private _renderBarterOffersHtml(offers: BarterOffer[]): string {
    if (offers.length === 0) return "";
    let html = `<div class="shop-grid">`;
    for (const offer of offers) {
      const primaryOut = offer.outputs[0];
      const outDef = ITEMS[primaryOut.defId];
      const inv = this.game.inv;
      const hasGold = inv.gold >= offer.goldCost;
      const hasInputs = offer.inputs.every((inp) => inv.countItem(inp.defId) >= inp.qty);
      const canCraft = hasGold && hasInputs;
      const inputChips = offer.inputs
        .map((inp) => {
          const cur = inv.countItem(inp.defId);
          const ok = cur >= inp.qty;
          const name = ITEMS[inp.defId]?.name ?? inp.defId;
          return `<span style="color:${ok ? "#44ee88" : "#ff8899"}">${name}: ${cur}/${inp.qty}</span>`;
        })
        .join(" · ");
      const ownedOut = inv.countItem(primaryOut.defId);

      html += `
        <div class="shop-item" ${outDef ? `data-review-def="${outDef.id}"` : ""} style="border-color:${offer.accent}">
          <div class="shop-item-top">
            ${
              outDef
                ? `<canvas class="px-item-icon" width="32" height="32" data-icon-def="${outDef.id}" data-icon-enh="0"></canvas>`
                : ""
            }
            <div>
              <div style="color:${offer.accent};font-weight:700;font-size:14px">${offer.title}</div>
              <div class="shop-desc">${offer.desc}</div>
              ${inputChips ? `<div style="font-size:12px;margin-top:4px">${inputChips}</div>` : ""}
            </div>
          </div>
          <div class="shop-item-foot">
            <span class="shop-owned">Đang có: ${ownedOut}</span>
            <button class="px-btn sm ${canCraft ? "good" : "disabled"}" data-barter-id="${offer.id}">${offer.actionLabel}</button>
          </div>
        </div>
      `;
    }
    html += `</div>`;
    return html;
  }

  private _renderBuffOffersHtml(offers: BuffOffer[]): string {
    if (offers.length === 0) return "";
    let html = `<div class="shop-grid">`;
    for (const offer of offers) {
      const canPay = this.game.inv.gold >= offer.goldCost;
      html += `
        <div class="quest-card" style="border-color:${offer.accent}">
          <div class="quest-card-top">
            <b style="color:${offer.accent};font-size:14px">✦ ${offer.title}</b>
            <button class="px-btn sm ${canPay ? "primary" : "disabled"}" data-buff-id="${offer.id}">${offer.actionLabel}</button>
          </div>
          <div class="shop-desc">${offer.desc}</div>
        </div>
      `;
    }
    html += `</div>`;
    return html;
  }

  private _renderGatekeeperHtml(): string {
    const p = this.game.player;
    const combatPower = p.atk + (p.mag ?? 0);
    const checks = [
      { label: "Cấp độ nhân vật", cur: p.level, target: 10 },
      { label: "Tổng công kích (ATK + MAG)", cur: combatPower, target: 75 },
      { label: "Phòng thủ (DEF)", cur: p.def, target: 35 },
      { label: "Sinh lực tối đa (MaxHP)", cur: p.maxHp, target: 480 },
    ];
    const allPass = checks.every((c) => c.cur >= c.target);
    const packClaimed = this._hasClaimedVeyraPack();
    const canClaimPack = p.level >= 10 && !packClaimed;

    return `
      <div class="section-hdr">KIỂM ĐỊNH THÁNH ĐIỆN KHẢO NGHIỆM</div>
      <div class="quest-card" style="border-color:${allPass ? "#44ee88" : "#ff9b42"}">
        <div class="quest-card-top">
          <b style="color:${allPass ? "#44ee88" : "#ffe066"};font-size:14px">
            ${allPass ? "✓ ĐỦ CHUẨN BƯỚC VÀO THÁNH ĐIỆN" : "🔒 CHƯA ĐẠT NGƯỠNG KHẢO NGHIỆM"}
          </b>
          <button class="px-btn sm primary" data-action="open-stats">📊 MỞ CHỈ SỐ [I]</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:6px">
          ${checks.map((c) => renderProgressBar(c.label, c.cur, c.target)).join("")}
        </div>
      </div>
      <div class="section-hdr">QUÀ TIẾP TẾ CHIẾN DỊCH (NHẬN 1 LẦN Ở LV >= 10)</div>
      <div class="quest-card" style="border-color:${canClaimPack ? "#5ef2ff" : "#383e5e"}">
        <div class="quest-card-top">
          <div>
            <b style="color:#5ef2ff;font-size:14px">🎒 Túi Tiếp Tế Thủ Vệ Veyra</b>
            <div class="shop-desc">Gồm 2 Bình Máu Sắc Độ (T2) + 2 Nước Khoáng Bạc Hà (T1) để sẵn sàng tiến vào Thánh Điện.</div>
          </div>
          ${
            packClaimed
              ? `<span class="bp-owned-tag">✓ ĐÃ NHẬN</span>`
              : `<button class="px-btn sm ${canClaimPack ? "good" : "disabled"}" data-action="claim-veyra-pack">${
                  p.level >= 10 ? "★ NHẬN TÚI TIẾP TẾ" : "🔒 Cần Lv 10"
                }</button>`
          }
        </div>
      </div>
    `;
  }

  private _renderScoutMeadowHtml(): string {
    const p = this.game.player;
    const inv = this.game.inv;
    const glitchCnt = inv.countItem("mat_glitch_core");
    const ironCnt = inv.countItem("mat_iron_ore");
    const meadowVisited = this.game.discoveredMapIds?.has("meadow") ?? false;
    const sealReady = p.level >= 2 && glitchCnt >= 3 && ironCnt >= 2;
    const defeated = this._getDefeatedBossSet();

    return `
      <div class="section-hdr">TIẾN ĐỘ ẤN KHỞI HÀNH (town_to_meadow)</div>
      <div class="quest-card" style="border-color:${meadowVisited || sealReady ? "#44ee88" : "#6ee787"}">
        <div class="quest-card-top">
          <b style="color:#6ee787;font-size:14px">🧭 Ấn Khởi Hành: Thị Trấn → Đồng Cỏ Xám</b>
          <span class="badge-active">${meadowVisited ? "✓ ĐÃ KHAI MỞ" : sealReady ? "★ SẴN SÀNG" : "ĐANG THU THẬP"}</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:6px">
          ${renderProgressBar("Cấp độ yêu cầu", p.level, 2)}
          ${renderProgressBar("Lõi Glitch (mat_glitch_core)", glitchCnt, 3)}
          ${renderProgressBar("Quặng Sắt Xám (mat_iron_ore)", ironCnt, 2)}
        </div>
        <div class="shop-desc" style="margin-top:6px">
          Chặng tiếp theo (Đồng Cỏ → Bãi Biển): Lv 4 · Boss Cổ Thụ (${defeated.has("boss_xing_warden") ? "✓ Đã hạ" : "Chưa hạ"}) · Ấn Vệ Thạch x1 · Nhựa Cổ Thụ x2.
        </div>
      </div>
    `;
  }

  private _renderSmelterFieldForgeHtml(): string {
    const slots: { slot: EquipSlot; label: string }[] = [
      { slot: "weapon", label: "Vũ Khí Đang Mặc" },
      { slot: "armor", label: "Giáp Đang Mặc" },
    ];
    let html = `<div class="section-hdr">RÈN DÃ CHIẾN (+1 ĐẾN +7 · VÀNG + QUẶNG SẮT / MẢNH LĂNG KÍNH)</div><div class="shop-grid">`;
    for (const s of slots) {
      const item = this.game.inv.equipment[s.slot];
      const def = item ? ITEMS[item.defId] : undefined;
      if (!item || !def) {
        html += `
          <div class="shop-item" style="border-color:#383e5e;opacity:0.75">
            <div style="color:#ffae42;font-weight:700;font-size:14px">${s.label}</div>
            <div class="shop-desc">Chưa trang bị vật phẩm ở ô này.</div>
          </div>
        `;
        continue;
      }
      const spec = getFieldEnhanceSpec(item.enhanceLevel);
      const hasGold = this.game.inv.gold >= spec.goldCost;
      const hasMats = spec.materials.every((m) => this.game.inv.countItem(m.defId) >= m.qty);
      const canDo = spec.canEnhance && hasGold && hasMats;
      const matText = spec.materials
        .map((m) => {
          const cur = this.game.inv.countItem(m.defId);
          return `<span style="color:${cur >= m.qty ? "#44ee88" : "#ff8899"}">${ITEMS[m.defId]?.name ?? m.defId} ${cur}/${m.qty}</span>`;
        })
        .join(" · ");

      html += `
        <div class="shop-item rarity-${def.rarity}" data-review-def="${def.id}" style="border-color:${RARITY_INFO[def.rarity].color}">
          <div class="shop-item-top">
            <canvas class="px-item-icon" width="32" height="32" data-icon-def="${def.id}" data-icon-enh="${item.enhanceLevel}"></canvas>
            <div>
              <div style="color:${RARITY_INFO[def.rarity].color};font-weight:700;font-size:14px">
                ${def.name} <span style="color:#ffe066">+${item.enhanceLevel}</span>
              </div>
              <div class="shop-desc">
                ${spec.canEnhance ? `Nâng lên +${spec.nextLevel} · Cần ${spec.goldCost}G` : spec.reason}
              </div>
              ${matText ? `<div style="font-size:12px;margin-top:3px">${matText}</div>` : ""}
            </div>
          </div>
          <div class="shop-item-foot">
            <span class="shop-owned">${s.label}</span>
            ${
              spec.canEnhance
                ? `<button class="px-btn sm ${canDo ? "good" : "disabled"}" data-field-enhance="${s.slot}">🔨 +${spec.nextLevel} · ${spec.goldCost}G</button>`
                : `<span class="bp-owned-tag">✓ TỐI ĐA +7</span>`
            }
          </div>
        </div>
      `;
    }
    html += `</div>`;
    return html;
  }

  private _getDefeatedBossSet(): Set<string> {
    const bridged = this._bridge().getDefeatedBossIds?.();
    if (bridged) return new Set(bridged);
    return new Set(this.game.defeatedBossIds ?? []);
  }

  private _renderChronicleBossHtml(): string {
    const defeated = this._getDefeatedBossSet();
    const defeatedCount = WORLD_BOSS_IDS.filter((id) => defeated.has(id)).length;
    const canResummon = defeatedCount > 0 && this.game.inv.gold >= 500;

    const rows = WORLD_BOSS_IDS.map((bossId) => {
      const done = defeated.has(bossId);
      const name = ENEMIES[bossId]?.name ?? bossId;
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:5px 8px;background:#101224;border:1px solid ${done ? "#44ee88" : "#3a3f62"};font-size:12px">
          <span style="color:#eef3ff;font-weight:700">${name}</span>
          <span style="color:${done ? "#44ee88" : "#ff9b42"};font-weight:700">${done ? "✓ ĐÃ HẠ GỤC" : "⚔ CHƯA HẠ GỤC"}</span>
        </div>
      `;
    }).join("");

    return `
      <div class="section-hdr">SỬ KÝ THỦ LĨNH THẾ GIỚI (${defeatedCount}/${WORLD_BOSS_IDS.length})</div>
      <div class="quest-card" style="border-color:#c985ff">
        <div style="display:flex;flex-direction:column;gap:6px">${rows}</div>
        <div class="npc-action-row" style="margin-top:8px;justify-content:space-between;align-items:center">
          <span class="shop-desc">Tái triệu hồi toàn bộ Boss đã hạ gục để tiếp tục săn chiến lợi phẩm.</span>
          <button class="px-btn sm ${canResummon ? "warn" : "disabled"}" data-action="respawn-bosses">
            ${defeatedCount > 0 ? "⚡ Tái Triệu Hồi Boss · 500G" : "Chưa có Boss cần triệu hồi"}
          </button>
        </div>
      </div>
    `;
  }

  private _renderCuratorDungeonHtml(): string {
    const activeTier = Number(this._bridge().getDungeonChallengeTier?.() ?? this.selectedDungeonTier) || 1;
    const tierCards = DUNGEON_TIERS.map((t) => {
      const active = activeTier === t.tier;
      return `
        <div class="quest-card" style="border-color:${active ? t.color : "#383e5e"}">
          <div class="quest-card-top">
            <b style="color:${t.color};font-size:14px">${t.label} (${t.mult})</b>
            <button class="px-btn sm ${active ? "good" : "primary"}" data-dungeon-tier="${t.tier}">
              ${active ? "✓ ĐANG CHỌN" : `Chọn Tầng ${t.tier}`}
            </button>
          </div>
          <div class="shop-desc">${t.desc}</div>
        </div>
      `;
    }).join("");

    const blessingCards = SANCTUARY_BLESSINGS.map((b) => {
      const active = this.activeSanctuaryBlessing === b.kind;
      return `
        <div class="quest-card" style="border-color:${active ? b.accent : "#383e5e"}">
          <div class="quest-card-top">
            <b style="color:${b.accent};font-size:14px">✦ ${b.title}</b>
            <button class="px-btn sm ${active ? "good" : "primary"}" data-dungeon-blessing="${b.kind}">
              ${active ? "★ ĐÃ BAN" : "Nhận Chúc Phúc"}
            </button>
          </div>
          <div class="shop-desc">${b.desc}</div>
        </div>
      `;
    }).join("");

    return `
      <div class="section-hdr">TẦNG ĐỘ KHÓ THÁNH ĐIỆN (HIỆN TẠI: TẦNG ${activeTier})</div>
      <div style="display:flex;flex-direction:column;gap:8px">${tierCards}</div>
      <div class="section-hdr">CHÚC PHÚC THÁNH ĐIỆN (CHỌN 1 HIỆU ỨNG)</div>
      <div style="display:flex;flex-direction:column;gap:8px">${blessingCards}</div>
    `;
  }

  private _renderSpecialistServices(npc: RegionalNpcDef): string {
    const barterOffers = BARTER_OFFERS_BY_KIND[npc.kind] ?? [];
    const buffOffers = BUFF_OFFERS_BY_KIND[npc.kind] ?? [];
    let html = "";

    if (
      npc.kind !== "elder" &&
      npc.kind !== "blacksmith" &&
      npc.kind !== "merchant"
    ) {
      html += `<div class="section-hdr">DỊCH VỤ CHUYÊN TRÁCH (Vàng: <b style="color:#ffe066">${this.game.inv.gold} G</b> · Túi: <b style="color:#5ef2ff">${this.game.inv.bag.length}/${this.game.inv.bagCapacity}</b>)</div>`;
    }

    if (npc.kind === "gatekeeper") html += this._renderGatekeeperHtml();
    if (npc.kind === "scout") html += this._renderScoutMeadowHtml();
    if (npc.kind === "smelter") html += this._renderSmelterFieldForgeHtml();
    if (npc.kind === "chronicle") html += this._renderChronicleBossHtml();
    if (npc.kind === "curator") html += this._renderCuratorDungeonHtml();

    if (barterOffers.length > 0) {
      html += `<div class="shop-cat-hdr">⚗ Trao Đổi & Tinh Luyện</div>${this._renderBarterOffersHtml(barterOffers)}`;
    }
    if (buffOffers.length > 0) {
      html += `<div class="shop-cat-hdr">✨ Chúc Phúc & Hỗ Trợ Chiến Đấu</div>${this._renderBuffOffersHtml(buffOffers)}`;
    }
    return html;
  }

  render() {
    this._stopTypewriter();
    const npc = findNpcById(this.currentNpcId) ?? findNpcById("npc_elder") ?? ALL_NPCS[0];
    this.titleEl.innerHTML = `<span style="color:${npc.accent}">${npc.name}</span> <small>— ${npc.role}</small>`;

    const heroName = sanitizePlayerName(this.game.player.name || this.game.pendingPlayerName, DEFAULT_HERO_NAME);
    const shouldType = this.animateGreetingOnce;
    this.animateGreetingOnce = false;
    let html = `<div class="npc-speech" id="dialogue-speech-box" title="Nhấn để hiện nhanh lời thoại">Chào <b style="color:#ffe066">${heroName}</b>! "<span id="dialogue-greeting-text">${shouldType ? "" : npc.greeting}</span>"</div>`;
    if (npc.functionSummary && npc.functionSummary !== npc.role) {
      html += `<div class="shop-desc" style="padding:2px 4px;color:#b8c4e8">✦ ${npc.functionSummary}</div>`;
    }

    // Blacksmith Forge launch button
    if (npc.kind === "blacksmith") {
      html += `
        <div class="npc-action-row">
          <button class="px-btn primary" data-action="open-forge">✡ MỞ MA TRẬN LUYỆN KHÍ (Luyện Trận, Khảm Sắc & Chế Tạo)</button>
        </div>
      `;
    }

    // Merchant Shop
    if (npc.kind === "merchant") {
      html += `<div class="section-hdr">CỬA HÀNG VẬT PHẨM (Vàng hiện có: <b style="color:#ffe066">${this.game.inv.gold} G</b> · Kho đồ: <b style="color:#5ef2ff">${this.game.inv.bag.length}/${this.game.inv.bagCapacity} Ô</b>)</div>`;

      // Backpack Expansion Upgrades (40 -> 50 -> 60 -> 70 -> 80 slots)
      html += `<div class="shop-cat-hdr">🎒 Mở Rộng Balo Hành Trang (Tối đa 80 Ô)</div><div class="backpack-shop-grid">`;
      for (const bp of BACKPACK_UPGRADES) {
        const owned = this.game.inv.backpackTier >= bp.tier;
        const isNext = this.game.inv.backpackTier + 1 === bp.tier;
        const canBuy = isNext && this.game.inv.gold >= bp.price;
        const btn = owned
          ? `<span class="bp-owned-tag">✓ ĐÃ SỞ HỮU</span>`
          : isNext
            ? `<button class="px-btn sm ${canBuy ? "good" : "disabled"}" data-buy-backpack="${bp.tier}">Mua · ${bp.price}G</button>`
            : `<span class="bp-lock-tag">🔒 Cần Balo cấp ${bp.tier - 1}</span>`;
        html += `
          <div class="backpack-card ${owned ? "owned" : isNext ? "next" : "locked"}" style="border-color:${owned ? "#44ee88" : bp.color}">
            <canvas class="bp-icon-cv" data-bp-icon="${bp.iconKey}" width="32" height="32"></canvas>
            <div class="bp-info">
              <div class="bp-name" style="color:${bp.color}">${bp.name}</div>
              <div class="bp-desc">${bp.desc}</div>
            </div>
            <div class="bp-act">${btn}</div>
          </div>
        `;
      }
      html += `</div>`;
      const groups: { title: string; ids: string[] }[] = [
        {
          title: "Dược Phẩm Tiêu Thụ (Đa Tier)",
          ids: MERCHANT_STOCK.filter((id) => ITEMS[id]?.category === "consumable"),
        },
        {
          title: "Vũ Khí & Trang Bị",
          ids: MERCHANT_STOCK.filter((id) => ITEMS[id]?.category === "equipment"),
        },
        {
          title: "Nguyên Liệu Rèn",
          ids: MERCHANT_STOCK.filter((id) => ITEMS[id]?.category === "material"),
        },
      ];

      for (const g of groups) {
        if (g.ids.length === 0) continue;
        html += `<div class="shop-cat-hdr">${g.title}</div><div class="shop-grid">`;
        for (const id of g.ids) {
          const def = ITEMS[id];
          if (!def || !def.buyPrice) continue;
          const owned = this.game.inv.countItem(id);
          const canAfford = this.game.inv.gold >= def.buyPrice;
          const tInfo = getTierBadge(def);
          const usable = def.category !== "equipment" || canClassEquip(def, this.game.player.classId);
          const classBadge =
            def.category === "equipment" && def.requiredClass && def.requiredClass !== "all"
              ? `<span class="${usable ? "class-req-ok" : "class-req-bad"}">Hệ: ${CLASS_DISPLAY_NAMES[def.requiredClass]}</span>`
              : "";
          html += `
            <div class="shop-item rarity-${def.rarity}" data-review-def="${def.id}" style="border-color:${RARITY_INFO[def.rarity].color}">
              <div class="shop-item-top">
                <canvas class="px-item-icon" width="32" height="32" data-icon-def="${def.id}" data-icon-enh="0"></canvas>
                <div>
                  <div style="color:${RARITY_INFO[def.rarity].color};font-weight:700">
                    <span class="tier-pill" style="color:${tInfo.color};background:${tInfo.bg}">${tInfo.badge}</span>
                    ${def.name}
                  </div>
                  ${classBadge ? `<div class="forge-meta">${classBadge}</div>` : ""}
                  <div class="shop-desc">${def.desc}</div>
                </div>
              </div>
              <div class="shop-item-foot">
                <span class="shop-owned">Đang có: ${owned}</span>
                <button class="px-btn ${canAfford ? "good" : "disabled"}" data-buy="${def.id}">Mua · ${def.buyPrice}G</button>
              </div>
            </div>
          `;
        }
        html += `</div>`;
      }
      html += `
        <div class="npc-action-row">
          <button class="px-btn warn" data-action="open-quicksell">💰 MỞ BÁN NHANH (CHỌN ĐỒ KHÁC CLASS &amp; ĐỒ DƯ)</button>
        </div>
      `;
    }

    // 10 Regional & Dungeon Sanctum Specialist NPC services
    html += this._renderSpecialistServices(npc);

    // Quests offered by this NPC
    const quests = this.game.quests.getQuestsForNpc(npc.id);
    if (quests.length > 0) {
      html += `<div class="section-hdr">NHIỆM VỤ TỪ ${npc.name.toUpperCase()}</div>`;
      for (const { def, state } of quests) {
        const allRewards = [
          ...(def.rewards.items ?? []),
          ...(def.rewards.classRewards ?? []).map((key) => ({
            defId: resolveClassReward(this.game.player.classId, key),
            qty: 1,
          })),
        ];
        const rewardItems = allRewards
          .map(
            (ri) =>
              `<span class="reward-item-pill" data-review-def="${ri.defId}">${ITEMS[ri.defId]?.name ?? ri.defId} x${ri.qty}</span>`
          )
          .join(", ");
        const speech =
          state === "completable"
            ? def.dialogueComplete
            : state === "active"
              ? def.dialogueActive
              : def.dialogueStart;

        const qCat = def.category ?? (def.isMain ? "main" : "bounty");
        const qTagClass = qCat === "main" ? "main" : qCat === "side" ? "side-chain" : "side";
        const qTagLabel = qCat === "main" ? "CHÍNH TUYẾN" : qCat === "side" ? "NHIỆM VỤ PHỤ" : "TRUY NÃ";
        const metaHint = [
          def.chainName,
          def.recommendedLevel ? `LV.${def.recommendedLevel}` : "",
        ]
          .filter(Boolean)
          .join(" · ");

        const btnHtml =
          state === "completable"
            ? `<button class="px-btn good" data-turnin="${def.id}">★ TRẢ NHIỆM VỤ & NHẬN THƯỞNG</button>`
            : state === "available"
              ? `<button class="px-btn primary" data-accept="${def.id}">! NHẬN NHIỆM VỤ</button>`
              : `<span class="badge-active">ĐANG THỰC HIỆN</span>`;

        html += `
          <div class="quest-card state-${state}">
            ${metaHint ? `<div class="quest-chain-hint">${metaHint}</div>` : ""}
            <div class="quest-card-top">
              <div>
                <span class="quest-tag ${qTagClass}">${qTagLabel}</span>
                <b>${def.title}</b>
              </div>
              ${btnHtml}
            </div>
            <div class="quest-speech">"${speech}"</div>
            <div class="quest-reward">Thưởng: <b style="color:#ffe066">${def.rewards.gold}G</b> · <b style="color:#5ef2ff">${def.rewards.xp} XP</b>${rewardItems ? ` · <b style="color:#44ee88">${rewardItems}</b>` : ""}</div>
          </div>
        `;
      }
    } else if (npc.kind === "elder") {
      html += `<div class="quest-done-note">Tất cả nhiệm vụ cốt truyện đã hoàn tất! Bạn đã trở thành Huyền Thoại của PIXTEL!</div>`;
    }

    this.bodyEl.innerHTML = html;

    if (shouldType) {
      const greetEl = this.bodyEl.querySelector<HTMLElement>("#dialogue-greeting-text");
      const speechBox = this.bodyEl.querySelector<HTMLElement>("#dialogue-speech-box");
      if (greetEl) {
        const full = npc.greeting;
        let idx = 0;
        const finishNow = () => {
          this._stopTypewriter();
          greetEl.textContent = full;
        };
        speechBox?.addEventListener("click", finishNow, { once: true });
        this.typeTimer = window.setInterval(() => {
          if (this.root.classList.contains("hidden")) {
            this._stopTypewriter();
            return;
          }
          idx = Math.min(full.length, idx + 2);
          greetEl.textContent = full.slice(0, idx);
          const ch = full[idx - 1] ?? "a";
          sfx.playNpcVoice(npc.id, ch, this.game.player.classId);
          if (idx >= full.length) {
            this._stopTypewriter();
          }
        }, 28);
      }
    }

    // Paint codixel icons & attach live pixelfx high-rarity slot auras
    uiRarityFx.syncContainer(this.bodyEl);
    this.bodyEl.querySelectorAll<HTMLCanvasElement>("[data-bp-icon]").forEach((cv) => {
      const ctx = cv.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, cv.width, cv.height);
        drawCodixelIcon(ctx, cv.dataset.bpIcon, 0, 0, cv.width);
      }
    });

    this._bindCommonHandlers(npc);
    this._bindSpecialistHandlers(npc);
  }

  private _bindCommonHandlers(_npc: RegionalNpcDef) {
    this.bodyEl.querySelectorAll("[data-buy-backpack]").forEach((el) => {
      el.addEventListener("click", () => {
        const res = this.game.inv.buyNextBackpackUpgrade();
        if (!res.ok) {
          sfx.playForgeFail();
          this.game.uiToast(res.reason ?? "Không thể mua Balo!", "warn");
          return;
        }
        sfx.playHiddenUnlock();
        this.game.saveGame(false);
        this.game.refreshHud();
        this.game.uiToast(
          `🎒 Đã mua ${res.upgrade!.name}! Kho đồ mở rộng lên ${res.upgrade!.totalSlots} ô!`,
          "epic"
        );
        this.render();
      });
    });

    this.bodyEl.querySelectorAll("[data-action='open-forge']").forEach((el) => {
      el.addEventListener("click", () => {
        sfx.playUiClick();
        this.game.setModal("forge");
      });
    });

    this.bodyEl.querySelectorAll("[data-buy]").forEach((el) => {
      el.addEventListener("click", () => {
        const defId = (el as HTMLElement).dataset.buy!;
        const def = ITEMS[defId];
        if (!def || !def.buyPrice) return;
        if (this.game.inv.gold < def.buyPrice) {
          sfx.playForgeFail();
          this.game.uiToast("Không đủ Vàng!", "warn");
          return;
        }
        if (!this.game.inv.addItem(defId, 1, 0)) {
          this.game.uiToast(
            `Túi đồ đã đầy (${this.game.inv.bag.length}/${this.game.inv.bagCapacity})! Hãy mua Balo lớn hơn hoặc cất vào Rương Cá Nhân!`,
            "warn"
          );
          return;
        }
        this.game.inv.gold -= def.buyPrice;
        sfx.playBuy();
        this.game.uiToast(`Đã mua ${def.name}!`, "good");
        this.game.refreshHud();
        this.render();
      });
    });

    this.bodyEl.querySelectorAll("[data-action='open-quicksell']").forEach((el) => {
      el.addEventListener("click", () => {
        sfx.playUiClick();
        this.game.setModal("inventory", { quickSell: true });
      });
    });

    this.bodyEl.querySelectorAll("[data-accept]").forEach((el) => {
      el.addEventListener("click", () => {
        const qid = (el as HTMLElement).dataset.accept!;
        if (this.game.quests.acceptQuest(qid)) {
          sfx.playQuestComplete();
          this.game.uiToast("Đã nhận nhiệm vụ mới! Xem tiến độ ở góc phải hoặc nhấn [J].", "good");
          this.game.saveGame(false);
          this.game.refreshHud();
          this.render();
        }
      });
    });

    this.bodyEl.querySelectorAll("[data-turnin]").forEach((el) => {
      el.addEventListener("click", () => {
        const qid = (el as HTMLElement).dataset.turnin!;
        const reward = this.game.quests.turnInQuest(qid, this.game.player.classId);
        if (!reward) return;
        this.game.inv.gold += reward.gold;
        for (const ri of reward.items) {
          this.game.inv.addItem(ri.defId, ri.qty, 0);
        }
        this.game.gainXp(reward.xp);
        sfx.playLevelUp();
        this.game.uiToast(`Hoàn thành "${reward.quest.title}"! +${reward.gold}G, +${reward.xp} XP!`, "epic");
        const nextMainQuest = this.game.quests.acceptNextMainQuest(reward.quest.id);
        if (nextMainQuest) {
          this.game.uiToast(`Nhiệm vụ tiếp theo: ${nextMainQuest.title}. La bàn góc phải đang dẫn đường!`, "good");
        }
        this.game.saveGame(false);
        this.game.refreshHud();
        this.render();
      });
    });
  }

  private _bindSpecialistHandlers(npc: RegionalNpcDef) {
    const barterOffers = BARTER_OFFERS_BY_KIND[npc.kind] ?? [];
    const buffOffers = BUFF_OFFERS_BY_KIND[npc.kind] ?? [];

    // Jump to Stats [I] (or openStatsPanel bridge)
    this.bodyEl.querySelectorAll("[data-action='open-stats']").forEach((el) => {
      el.addEventListener("click", () => {
        sfx.playUiClick();
        const bridge = this._bridge();
        if (bridge.openStatsPanel) {
          bridge.openStatsPanel();
        } else {
          this.game.setModal("inventory");
        }
      });
    });

    // Veyra one-time Lv>=10 Preparedness Pack
    this.bodyEl.querySelectorAll("[data-action='claim-veyra-pack']").forEach((el) => {
      el.addEventListener("click", () => {
        if (this.game.player.level < 10) {
          sfx.playForgeFail();
          this.game.uiToast("Cần đạt tối thiểu Lv 10 để nhận Túi Tiếp Tế Thủ Vệ!", "warn");
          return;
        }
        if (this._hasClaimedVeyraPack()) {
          this.game.uiToast("Bạn đã nhận Túi Tiếp Tế Thủ Vệ rồi!", "info");
          return;
        }
        if (!this._hasBagSpaceForOutputs(VEYRA_PACK_ITEMS)) {
          sfx.playForgeFail();
          this.game.uiToast("Túi đồ không đủ chỗ trống cho Túi Tiếp Tế!", "warn");
          return;
        }
        for (const item of VEYRA_PACK_ITEMS) {
          this.game.inv.addItem(item.defId, item.qty, 0);
        }
        this._markVeyraPackClaimed();
        sfx.playHiddenUnlock();
        this.game.uiToast("🎒 Đã nhận Túi Tiếp Tế Thủ Vệ (2 Bình Máu + 2 Nước Khoáng)!", "epic");
        this.game.saveGame(false);
        this.game.refreshHud();
        this.render();
      });
    });

    // Barter / Craft / Refine / Chronicle Shop buttons
    this.bodyEl.querySelectorAll("[data-barter-id]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = (el as HTMLElement).dataset.barterId;
        const offer = barterOffers.find((o) => o.id === id);
        if (!offer) return;
        const inv = this.game.inv;
        if (inv.gold < offer.goldCost) {
          sfx.playForgeFail();
          this.game.uiToast(`Cần ${offer.goldCost}G để thực hiện!`, "warn");
          return;
        }
        for (const inp of offer.inputs) {
          if (inv.countItem(inp.defId) < inp.qty) {
            sfx.playForgeFail();
            this.game.uiToast(`Thiếu ${ITEMS[inp.defId]?.name ?? inp.defId} (${inv.countItem(inp.defId)}/${inp.qty})!`, "warn");
            return;
          }
        }
        if (!this._hasBagSpaceForOutputs(offer.outputs)) {
          sfx.playForgeFail();
          this.game.uiToast(`Túi đồ đã đầy (${inv.bag.length}/${inv.bagCapacity})!`, "warn");
          return;
        }
        inv.gold -= offer.goldCost;
        for (const inp of offer.inputs) {
          inv.consumeItem(inp.defId, inp.qty);
        }
        for (const out of offer.outputs) {
          inv.addItem(out.defId, out.qty, 0);
        }
        const outText = offer.outputs
          .map((o) => `${ITEMS[o.defId]?.name ?? o.defId} x${o.qty}`)
          .join(", ");
        sfx.playBuy();
        this.game.uiToast(`✓ Thành công: Nhận ${outText}!`, "good");
        this.game.saveGame(false);
        this.game.refreshHud();
        this.render();
      });
    });

    // Regional Buff / Recovery Cleanse buttons
    this.bodyEl.querySelectorAll("[data-buff-id]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = (el as HTMLElement).dataset.buffId;
        const offer = buffOffers.find((o) => o.id === id);
        if (!offer) return;
        if (this.game.inv.gold < offer.goldCost) {
          sfx.playForgeFail();
          this.game.uiToast(`Cần ${offer.goldCost}G!`, "warn");
          return;
        }
        this.game.inv.gold -= offer.goldCost;
        const bridge = this._bridge();
        if (offer.cleanse) {
          this._applyBuffFallback({
            durationSec: 0,
            healPct: 1,
            cleanse: true,
          });
          sfx.playConsumable("hp");
        } else if (bridge.applyRegionalBuff) {
          bridge.applyRegionalBuff({
            id: offer.id,
            label: offer.title,
            durationSec: offer.durationSec,
            speedPct: offer.speedPct,
            atkPct: offer.atkPct,
            critBonus: offer.critBonus,
            defPct: offer.defPct,
            shieldSec: offer.shieldSec,
            healPct: offer.healPct,
          });
          sfx.playOverdrive();
        } else {
          this._applyBuffFallback({
            durationSec: offer.durationSec,
            speedPct: offer.speedPct,
            atkPct: offer.atkPct,
            critBonus: offer.critBonus,
            defPct: offer.defPct,
            shieldSec: offer.shieldSec,
            healPct: offer.healPct,
          });
          sfx.playOverdrive();
        }
        this.game.uiToast(`✦ ${offer.title}: ${offer.desc}`, "epic");
        this.game.saveGame(false);
        this.game.refreshHud();
        this.render();
      });
    });

    // Durgan Field Enhance equipped Weapon / Armor (+1..+7)
    this.bodyEl.querySelectorAll("[data-field-enhance]").forEach((el) => {
      el.addEventListener("click", () => {
        const slot = (el as HTMLElement).dataset.fieldEnhance as EquipSlot;
        const item = this.game.inv.equipment[slot];
        if (!item) return;
        const spec = getFieldEnhanceSpec(item.enhanceLevel);
        if (!spec.canEnhance) {
          sfx.playForgeFail();
          this.game.uiToast(spec.reason ?? "Không thể cường hóa thêm tại đây!", "warn");
          return;
        }
        if (this.game.inv.gold < spec.goldCost) {
          sfx.playForgeFail();
          this.game.uiToast(`Cần ${spec.goldCost}G để rèn dã chiến!`, "warn");
          return;
        }
        for (const m of spec.materials) {
          if (this.game.inv.countItem(m.defId) < m.qty) {
            sfx.playForgeFail();
            this.game.uiToast(`Thiếu ${ITEMS[m.defId]?.name ?? m.defId}!`, "warn");
            return;
          }
        }
        this.game.inv.gold -= spec.goldCost;
        for (const m of spec.materials) {
          this.game.inv.consumeItem(m.defId, m.qty);
        }
        item.enhanceLevel = spec.nextLevel;
        item.pityBonus = 0;

        const pool: { key: keyof StatBonus; add: number; label: string }[] = [
          { key: "atk", add: 2, label: "ATK" },
          { key: "def", add: 2, label: "DEF" },
          { key: "maxHp", add: 14, label: "HP" },
          { key: "spd", add: 2, label: "SPD" },
          { key: "crit", add: 1, label: "CRIT%" },
        ];
        const rolled = pool[Math.floor(Math.random() * pool.length)];
        item.bonusStats = { ...(item.bonusStats ?? {}) };
        item.bonusStats[rolled.key] = (item.bonusStats[rolled.key] ?? 0) + rolled.add;

        this.game.quests.recordEvent("enhance_item", undefined, 1);
        this.game.recalcPlayerStats(true);
        sfx.playForgeSuccess();
        const def = ITEMS[item.defId];
        this.game.uiToast(
          `🔨 Rèn Dã Chiến thành công! ${def?.name ?? slot} đạt +${item.enhanceLevel} (+${rolled.add} ${rolled.label})!`,
          "epic"
        );
        this.game.saveGame(false);
        this.game.refreshHud();
        this.render();
      });
    });

    // Kaelen Re-Summon Defeated World Bosses (500G)
    this.bodyEl.querySelectorAll("[data-action='respawn-bosses']").forEach((el) => {
      el.addEventListener("click", () => {
        const defeated = this._getDefeatedBossSet();
        if (defeated.size === 0) {
          this.game.uiToast("Hiện chưa có Thủ Lĩnh nào bị hạ gục cần triệu hồi lại!", "info");
          return;
        }
        if (this.game.inv.gold < 500) {
          sfx.playForgeFail();
          this.game.uiToast("Cần 500G để thi triển Nghi Thức Tái Triệu Hồi!", "warn");
          return;
        }
        this.game.inv.gold -= 500;
        const bridge = this._bridge();
        if (bridge.respawnDefeatedBosses) {
          bridge.respawnDefeatedBosses();
        } else {
          this.game.defeatedBossIds.clear();
        }
        sfx.playOverdrive();
        this.game.uiToast("⚡ Đã tái triệu hồi toàn bộ Thủ Lĩnh đã hạ gục trên thế giới!", "epic");
        this.game.saveGame(false);
        this.game.refreshHud();
        this.render();
      });
    });

    // Orin Dungeon Challenge Tier (1 / 2 / 3)
    this.bodyEl.querySelectorAll("[data-dungeon-tier]").forEach((el) => {
      el.addEventListener("click", () => {
        const rawTier = Number((el as HTMLElement).dataset.dungeonTier);
        const tier: 1 | 2 | 3 = rawTier === 3 ? 3 : rawTier === 2 ? 2 : 1;
        this.selectedDungeonTier = tier;
        this._bridge().setDungeonChallengeTier?.(tier);
        sfx.playUiClick();
        this.game.uiToast(`🏛 Đã chọn Thánh Điện Tầng ${tier}!`, "good");
        this.game.saveGame(false);
        this.game.refreshHud();
        this.render();
      });
    });

    // Orin Sanctuary Blessing ("fury" | "bastion" | "swiftness")
    this.bodyEl.querySelectorAll("[data-dungeon-blessing]").forEach((el) => {
      el.addEventListener("click", () => {
        const kind = (el as HTMLElement).dataset.dungeonBlessing as "fury" | "bastion" | "swiftness";
        if (kind !== "fury" && kind !== "bastion" && kind !== "swiftness") return;
        this.activeSanctuaryBlessing = kind;
        const bridge = this._bridge();
        if (bridge.applyDungeonBlessing) {
          bridge.applyDungeonBlessing(kind);
        } else if (kind === "fury") {
          this._applyBuffFallback({ durationSec: 90, atkPct: 0.2, critBonus: 12 });
        } else if (kind === "bastion") {
          this._applyBuffFallback({ durationSec: 90, defPct: 0.35, shieldSec: 90 });
        } else {
          this._applyBuffFallback({ durationSec: 90, speedPct: 0.2, fullStamina: true });
        }
        const label = SANCTUARY_BLESSINGS.find((b) => b.kind === kind)?.title ?? kind;
        sfx.playHiddenUnlock();
        this.game.uiToast(`✦ Đã nhận ${label}!`, "epic");
        this.game.saveGame(false);
        this.game.refreshHud();
        this.render();
      });
    });
  }
}
